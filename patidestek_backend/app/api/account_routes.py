"""Hesap ayarları ve destek."""
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.deps import current_user, require_moderator_permission
from app.core.database import get_db
from app.core.security import hash_password, is_too_long, new_session, verify_password
from app.models.emergency_extension import EmergencyIntervention
from app.models.entities import FeedingPoint, PointStatus, Role, SupportFAQ, User
from app.models.extra import (AssignedTask, DeviceToken, EmailCode, EmergencyReport, ModeratorPermission, Notification,
                              SupportRequest, UserBadge)
from app.schemas.dto import SupportIn, TokenOut
from app.services.audit import audit
from app.services.help_topics import TOPICS
from app.services.notify import notify, staff_ids
from app.services.support_ai import assistant
from app.services.throttle import support_questions, wrong_passwords

router = APIRouter(tags=['Hesap ve Destek'])
MAX_OPEN_REQUESTS = 5
staff = require_moderator_permission('can_review_reports')


class Text(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class NameIn(Text):
    full_name: str = Field(min_length=2, max_length=100)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=128)


class DeleteIn(BaseModel):
    password: str


class RequestIn(Text):
    message: str = Field(min_length=10, max_length=1500)


class ReplyIn(Text):
    reply: str = Field(min_length=2, max_length=1500)


def _confirm_password(user: User, password: str):
    key = ('account', user.id)
    if wrong_passwords.blocked(key):
        raise HTTPException(429, 'Çok fazla yanlış deneme yaptın. 15 dakika sonra tekrar dene.')
    if not verify_password(password, user.password_hash):
        wrong_passwords.hit(key)
        raise HTTPException(400, 'Şu anki şifren yanlış')
    wrong_passwords.clear(key)


@router.patch('/users/me')
def change_name(data: NameIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    user.full_name = data.full_name
    db.commit()
    return {'full_name': user.full_name}


@router.post('/users/me/password', response_model=TokenOut)
def change_password(data: PasswordIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    _confirm_password(user, data.current_password)
    if is_too_long(data.new_password):
        raise HTTPException(400, 'Şifren çok uzun. Daha kısa bir şifre seç.')
    if data.new_password == data.current_password:
        raise HTTPException(400, 'Yeni şifren eskisinden farklı olmalı')
    user.password_hash = hash_password(data.new_password)
    user.session_version += 1  # Diğer cihazlardaki oturumlar kapanır, bu cihaz yeni oturumla devam eder.
    audit(db, user.id, 'user.password_changed', 'user', user.id)
    db.commit()
    return new_session(user)


@router.post('/users/me/delete')
def delete_account(data: DeleteIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Kişisel bilgileri siler. Topluluğa ait kayıtlar (noktalar, beslemeler) isimsiz kalır."""
    _confirm_password(user, data.password)
    if user.role == Role.super_admin and not db.query(User).filter(
            User.role == Role.super_admin, User.is_active.is_(True), User.id != user.id).first():
        raise HTTPException(409, 'Tek süper yönetici sensin. Önce başka birini süper yönetici yap.')

    db.query(FeedingPoint).filter(FeedingPoint.claimed_by == user.id, FeedingPoint.status == PointStatus.claimed).update(
        {'status': PointStatus.needed, 'claimed_by': None}, synchronize_session=False)
    for item in db.query(EmergencyReport).filter(EmergencyReport.assigned_to == user.id, EmergencyReport.status == 'in_progress'):
        item.status, item.assigned_to = 'open', None
        db.add(EmergencyIntervention(emergency_id=item.id, actor_id=user.id, action='withdrawn', note='Gidemiyor, çağrı yeniden açıldı.'))
        notify(db, set(staff_ids(db, 'can_review_reports')) - {user.id}, '🚨 Çağrı yeniden yardım bekliyor', item.description[:140],
               'emergency', 'emergency', item.id, background)
    db.query(EmergencyReport).filter(EmergencyReport.user_id == user.id, EmergencyReport.status == 'open').update(
        {'status': 'cancelled'}, synchronize_session=False)
    db.query(AssignedTask).filter(AssignedTask.assigned_to == user.id, AssignedTask.status != 'approved').delete(synchronize_session=False)
    for model, column in ((Notification, Notification.user_id), (DeviceToken, DeviceToken.user_id), (EmailCode, EmailCode.user_id),
                          (UserBadge, UserBadge.user_id), (SupportRequest, SupportRequest.user_id),
                          (ModeratorPermission, ModeratorPermission.moderator_id)):
        db.query(model).filter(column == user.id).delete(synchronize_session=False)

    user.full_name = 'Silinen Kullanıcı'
    user.email = f'silinen-{user.id}@silinen.invalid'
    user.password_hash = hash_password(secrets.token_urlsafe(32))
    user.role, user.avatar, user.is_active, user.is_verified = Role.volunteer, None, False, False
    user.session_version += 1
    user.deleted_at = datetime.now(timezone.utc)
    audit(db, user.id, 'user.deleted', 'user', user.id)
    db.commit()
    return {'status': 'deleted'}


# --- Destek ---

@router.get('/support/faq')
def faq(db: Session = Depends(get_db), user: User = Depends(current_user)):
    added = db.query(SupportFAQ).filter(SupportFAQ.is_published.is_(True)).order_by(SupportFAQ.id).all()
    return [{'question': item.question, 'answer': item.answer} for item in [*TOPICS, *added]]


@router.post('/support/chat')
def ask(data: SupportIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if support_questions.blocked(user.id):
        raise HTTPException(429, 'Çok fazla soru sordun. Biraz sonra tekrar dene veya ekibe yaz.')
    support_questions.hit(user.id)
    return assistant.answer(db, data.message)


def _request_out(item: SupportRequest, names: dict[int, str], for_staff: bool) -> dict:
    result = {'id': item.id, 'message': item.message, 'reply': item.reply, 'status': item.status,
              'created_at': item.created_at, 'replied_at': item.replied_at}
    if for_staff:
        result.update(user_id=item.user_id, user_name=names.get(item.user_id), replied_by_name=names.get(item.replied_by))
    return result


@router.post('/support/requests', status_code=201)
def write_to_team(data: RequestIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if db.query(SupportRequest).filter_by(user_id=user.id, status='open').count() >= MAX_OPEN_REQUESTS:
        raise HTTPException(429, 'Yanıt bekleyen çok fazla mesajın var. Önce onların yanıtlanmasını bekle.')
    item = SupportRequest(user_id=user.id, message=data.message)
    db.add(item)
    db.flush()
    notify(db, sorted(set(staff_ids(db, 'can_review_reports')) - {user.id}), '💬 Yeni destek mesajı', f'{user.full_name}: {data.message[:140]}',
           'support', 'support_admin', item.id, background)
    db.commit()
    return _request_out(item, {}, False)


@router.get('/support/requests/mine')
def my_requests(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.query(SupportRequest).filter_by(user_id=user.id).order_by(SupportRequest.id.desc()).limit(50)
    return [_request_out(item, {}, False) for item in rows]


@router.get('/moderation/support')
def list_requests(status: str = 'open', db: Session = Depends(get_db), user: User = Depends(staff)):
    query = db.query(SupportRequest)
    if status != 'all':
        if status not in ('open', 'answered'):
            raise HTTPException(422, 'Geçersiz destek durumu')
        query = query.filter(SupportRequest.status == status)
    rows = query.order_by(SupportRequest.id.desc()).limit(200).all()
    ids = {r.user_id for r in rows} | {r.replied_by for r in rows if r.replied_by}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_(ids)).all()) if ids else {}
    return [_request_out(item, names, True) for item in rows]


@router.post('/moderation/support/{request_id}/reply')
def reply(request_id: int, data: ReplyIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(staff)):
    # Tek sorguda güncellenir; aynı mesajı iki yetkili birden yanıtlayamaz.
    updated = db.query(SupportRequest).filter(SupportRequest.id == request_id, SupportRequest.status == 'open').update(
        {'reply': data.reply, 'replied_by': user.id, 'replied_at': datetime.now(timezone.utc), 'status': 'answered'},
        synchronize_session=False)
    if not updated:
        raise HTTPException(404 if not db.get(SupportRequest, request_id) else 409,
                            'Mesaj bulunamadı' if not db.get(SupportRequest, request_id) else 'Bu mesaj daha önce yanıtlanmış')
    item = db.get(SupportRequest, request_id)
    audit(db, user.id, 'support.replied', 'support_request', request_id)
    notify(db, [item.user_id], '💬 Destek ekibi yanıtladı', data.reply[:140], 'support', 'support', request_id, background)
    db.commit()
    return {'id': request_id, 'status': 'answered'}
