"""Acil durum yardım çağrıları: bildir, üstlen, takip et, sonuçlandır."""
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.deps import current_user, get_permissions, require_moderator_permission, verified_volunteer
from app.core.config import settings
from app.core.database import get_db
from app.models.emergency_extension import EmergencyIntervention
from app.models.entities import Role, User
from app.models.extra import EmergencyReport
from app.services.achievements import sync_achievements
from app.services.location import public_coordinates
from app.services.media import save_image
from app.services.notify import active_user_ids, notify, staff_ids

router = APIRouter(tags=['Acil Durum'])
VALID_URGENCY = {'low', 'medium', 'high', 'critical'}
VALID_STATUS = {'open', 'in_progress', 'resolved', 'cancelled'}
ACTIVE = ('open', 'in_progress')
STATUS_NAMES = {'open': 'yardım bekliyor', 'in_progress': 'yardım yolda', 'resolved': 'çözüldü', 'cancelled': 'iptal edildi'}
INCIDENT_NAMES = {'injured': 'Yaralı hayvan', 'accident': 'Trafik kazası', 'sick': 'Hasta hayvan', 'trapped': 'Mahsur kalmış hayvan',
                  'orphan': 'Annesiz yavru', 'abuse': 'Kötü muamele', 'other': 'Acil durum'}
DAILY_LIMIT = 5
staff = require_moderator_permission('can_review_reports')


class EmergencyIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    incident_type: str = Field(default='other', pattern=f"^({'|'.join(INCIDENT_NAMES)})$")
    animal_type: str = Field(pattern='^(cat|dog|mixed|unknown)$')
    description: str = Field(min_length=10, max_length=1000)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    location_name: str | None = Field(default=None, max_length=200)
    urgency: str = Field(default='medium', pattern='^(low|medium|high|critical)$')


class StatusIn(BaseModel):
    status: str = Field(pattern='^(open|in_progress|resolved|cancelled)$')
    note: str = Field(default='', max_length=1000)


class AssignIn(BaseModel):
    volunteer_id: int
    note: str = Field(default='', max_length=1000)


class NoteIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    note: str = Field(min_length=3, max_length=1000)


def _get(db: Session, emergency_id: int) -> EmergencyReport:
    item = db.get(EmergencyReport, emergency_id)
    if not item:
        raise HTTPException(404, 'Acil bildirim bulunamadı')
    return item


def _record(db: Session, item: EmergencyReport, actor: User, action: str, note: str):
    db.add(EmergencyIntervention(emergency_id=item.id, actor_id=actor.id, action=action, note=note))


def _can_view(db: Session, item: EmergencyReport, user: User) -> bool:
    return (user.id in (item.user_id, item.assigned_to) or get_permissions(db, user)['can_review_reports']
            or (user.is_verified and user.trust_level >= 2))


def _out(db: Session, items: list[EmergencyReport], user: User) -> list[dict]:
    ids = {x.user_id for x in items} | {x.assigned_to for x in items if x.assigned_to}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_(ids)).all()) if ids else {}
    is_staff = get_permissions(db, user)['can_review_reports']
    result = []
    for x in items:
        # Kesin konumu yalnızca bildiren, yardıma giden ve yetkililer görür.
        exact = is_staff or user.id in (x.user_id, x.assigned_to)
        lat, lon = (x.latitude, x.longitude) if exact else public_coordinates(x.latitude, x.longitude, x.id)
        result.append({
            'id': x.id, 'incident_type': x.incident_type, 'animal_type': x.animal_type, 'description': x.description,
            'urgency': x.urgency, 'status': x.status, 'location_name': x.location_name if exact else None,
            'latitude': lat, 'longitude': lon, 'is_exact': exact, 'has_photo': bool(x.photo_path),
            'reporter_name': names.get(x.user_id) if exact else None, 'responder_id': x.assigned_to,
            'responder_name': names.get(x.assigned_to), 'is_mine': x.user_id == user.id,
            'is_responder': x.assigned_to == user.id, 'created_at': x.created_at,
        })
    return result


@router.post('/emergencies', status_code=201)
def create_emergency(data: EmergencyIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(verified_volunteer)):
    since = datetime.now(timezone.utc) - timedelta(days=1)
    if db.query(EmergencyReport).filter(EmergencyReport.user_id == user.id, EmergencyReport.created_at >= since).count() >= DAILY_LIMIT:
        raise HTTPException(429, f'Bir günde en fazla {DAILY_LIMIT} acil durum bildirebilirsin')
    item = EmergencyReport(user_id=user.id, **data.model_dump())
    db.add(item)
    db.flush()
    _record(db, item, user, 'created', 'Yardım çağrısı oluşturuldu.')
    recipients = set(active_user_ids(db, min_trust=2, exclude=user.id)) | set(staff_ids(db, 'can_review_reports'))
    sent = notify(db, sorted(recipients - {user.id}), f'🚨 {INCIDENT_NAMES[item.incident_type]}: yardım gerekiyor',
                  data.description[:140], 'emergency', 'emergency', item.id, background)
    db.commit()
    return {'id': item.id, 'status': item.status, 'notified': sent}


@router.get('/emergencies/active')
def active_emergencies(db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(EmergencyReport).filter(EmergencyReport.status.in_(ACTIVE))
    if not (user.is_verified and user.trust_level >= 2) and not get_permissions(db, user)['can_review_reports']:
        query = query.filter(EmergencyReport.user_id == user.id)
    rank = {'critical': 0, 'high': 1, 'medium': 2, 'low': 3}
    items = sorted(query.order_by(EmergencyReport.created_at.desc()).limit(200).all(),
                   key=lambda x: (x.status != 'open', rank.get(x.urgency, 9)))
    return _out(db, items, user)


@router.get('/emergencies/mine')
def my_emergencies(db: Session = Depends(get_db), user: User = Depends(current_user)):
    items = db.query(EmergencyReport).filter(
        (EmergencyReport.user_id == user.id) | (EmergencyReport.assigned_to == user.id)
    ).order_by(EmergencyReport.created_at.desc()).limit(50).all()
    return _out(db, items, user)


@router.get('/emergencies/management')
def management_list(status: str | None = None, urgency: str | None = None, db: Session = Depends(get_db), user: User = Depends(staff)):
    query = db.query(EmergencyReport)
    if status:
        if status not in VALID_STATUS:
            raise HTTPException(422, 'Geçersiz durum')
        query = query.filter(EmergencyReport.status == status)
    if urgency:
        if urgency not in VALID_URGENCY:
            raise HTTPException(422, 'Geçersiz aciliyet')
        query = query.filter(EmergencyReport.urgency == urgency)
    return _out(db, query.order_by(EmergencyReport.created_at.desc()).limit(200).all(), user)


@router.get('/emergencies/{emergency_id}')
def emergency_detail(emergency_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    if not _can_view(db, item, user):
        raise HTTPException(403, 'Bu işlem için yetkiniz yok')
    rows = db.query(EmergencyIntervention, User.full_name).join(User, User.id == EmergencyIntervention.actor_id).filter(
        EmergencyIntervention.emergency_id == item.id).order_by(EmergencyIntervention.id).all()
    return {**_out(db, [item], user)[0],
            'can_manage': get_permissions(db, user)['can_review_reports'],
            'history': [{'id': x.id, 'action': x.action, 'note': x.note, 'actor_name': name.split(' ')[0], 'created_at': x.created_at}
                        for x, name in rows]}


@router.post('/emergencies/{emergency_id}/respond')
def respond(emergency_id: int, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(verified_volunteer)):
    item = _get(db, emergency_id)
    if item.user_id == user.id:
        raise HTTPException(409, 'Kendi çağrını üstlenemezsin')
    # Tek sorguda güncellenir; aynı çağrıyı iki kişi üstlenemez.
    updated = db.query(EmergencyReport).filter(EmergencyReport.id == emergency_id, EmergencyReport.status == 'open').update(
        {'status': 'in_progress', 'assigned_to': user.id}, synchronize_session=False)
    if not updated:
        raise HTTPException(409, 'Bu çağrıya başka biri gidiyor veya çağrı kapandı')
    _record(db, item, user, 'responding', 'Yardım yola çıktı.')
    notify(db, [item.user_id], '🚑 Yardım yolda', f'{user.full_name} çağrın için yola çıktı.', 'emergency', 'emergency', item.id, background)
    db.commit()
    return {'id': emergency_id, 'status': 'in_progress'}


def _require_responder(item: EmergencyReport, user: User):
    if item.assigned_to != user.id or item.status != 'in_progress':
        raise HTTPException(403, 'Bu çağrıyı şu anda sen yürütmüyorsun')


@router.post('/emergencies/{emergency_id}/withdraw')
def withdraw(emergency_id: int, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    _require_responder(item, user)
    item.status, item.assigned_to = 'open', None
    _record(db, item, user, 'withdrawn', 'Gidemiyor, çağrı yeniden açıldı.')
    recipients = set(active_user_ids(db, min_trust=2, exclude=user.id)) | {item.user_id}
    notify(db, sorted(recipients), '🚨 Çağrı yeniden yardım bekliyor', item.description[:140], 'emergency', 'emergency', item.id, background)
    db.commit()
    return {'id': item.id, 'status': item.status}


@router.post('/emergencies/{emergency_id}/complete')
def complete(emergency_id: int, data: NoteIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    _require_responder(item, user)
    _finish(db, item, user, 'resolved', data.note, background)
    db.commit()
    return {'id': item.id, 'status': item.status}


@router.post('/emergencies/{emergency_id}/cancel')
def cancel(emergency_id: int, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    if item.user_id != user.id:
        raise HTTPException(403, 'Yalnızca kendi çağrını iptal edebilirsin')
    if item.status not in ACTIVE:
        raise HTTPException(409, 'Bu çağrı zaten kapanmış')
    _finish(db, item, user, 'cancelled', 'Bildiren kişi çağrıyı iptal etti.', background)
    db.commit()
    return {'id': item.id, 'status': item.status}


def _finish(db: Session, item: EmergencyReport, actor: User, status: str, note: str, background: BackgroundTasks):
    item.status = status
    _record(db, item, actor, status, note)
    people = {item.user_id, item.assigned_to} - {actor.id, None}
    notify(db, sorted(people), f'Acil çağrı {STATUS_NAMES[status]}', note, 'emergency', 'emergency', item.id, background)
    if status == 'resolved':
        for user_id in {item.user_id, item.assigned_to} - {None}:
            sync_achievements(db, user_id, background)


@router.post('/emergencies/{emergency_id}/assign')
def assign_emergency(emergency_id: int, data: AssignIn, background: BackgroundTasks, db: Session = Depends(get_db),
                     user: User = Depends(require_moderator_permission('can_assign_tasks'))):
    item = _get(db, emergency_id)
    if item.status not in ACTIVE:
        raise HTTPException(409, 'Kapanmış çağrıya gönüllü atanamaz')
    volunteer = db.get(User, data.volunteer_id)
    if not volunteer or not volunteer.is_active or volunteer.role != Role.volunteer:
        raise HTTPException(404, 'Aktif gönüllü bulunamadı')
    if volunteer.id == item.user_id:
        raise HTTPException(409, 'Çağrı, onu bildiren kişiye atanamaz')
    item.assigned_to, item.status = volunteer.id, 'in_progress'
    _record(db, item, user, 'assigned', data.note or f'{volunteer.full_name} görevlendirildi.')
    notify(db, [volunteer.id], '🚨 Acil görev atandı', item.description[:140], 'emergency', 'emergency', item.id, background)
    notify(db, [item.user_id], '🚑 Yardım yolda', f'{volunteer.full_name} çağrın için görevlendirildi.', 'emergency', 'emergency', item.id, background)
    db.commit()
    return {'id': item.id, 'status': item.status, 'assigned_to': item.assigned_to}


@router.patch('/emergencies/{emergency_id}/status')
def update_emergency_status(emergency_id: int, data: StatusIn, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(staff)):
    item = _get(db, emergency_id)
    if data.status == item.status:
        raise HTTPException(409, 'Çağrı zaten bu durumda')
    if data.status == 'in_progress' and not item.assigned_to:
        raise HTTPException(409, 'Önce bir gönüllü ata')
    if data.status == 'open':
        item.assigned_to = None
    _finish(db, item, user, data.status, data.note or f'Durum: {STATUS_NAMES[data.status]}', background)
    db.commit()
    return {'id': item.id, 'status': item.status}


@router.post('/emergencies/{emergency_id}/interventions')
def add_note(emergency_id: int, data: NoteIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    if user.id not in (item.user_id, item.assigned_to) and not get_permissions(db, user)['can_review_reports']:
        raise HTTPException(403, 'Bu çağrıya not ekleme yetkiniz yok')
    _record(db, item, user, 'note', data.note)
    db.commit()
    return {'status': 'recorded', 'emergency_id': item.id}


@router.post('/emergencies/{emergency_id}/photo')
async def upload_emergency_photo(emergency_id: int, file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    if user.id != item.user_id and not get_permissions(db, user)['can_review_reports']:
        raise HTTPException(403, 'Bu fotoğrafı yükleme yetkiniz yok')
    item.photo_path = await save_image(file, folder='emergencies', private=True)
    db.commit()
    return {'status': 'uploaded', 'emergency_id': item.id, 'has_photo': True}


@router.get('/emergencies/{emergency_id}/photo')
def get_emergency_photo(emergency_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get(db, emergency_id)
    if not _can_view(db, item, user):
        raise HTTPException(403, 'Bu işlem için yetkiniz yok')
    path = Path(settings.upload_dir).parent / 'private_uploads' / (item.photo_path or '-')
    if not item.photo_path or not path.is_file():
        raise HTTPException(404, 'Fotoğraf bulunamadı')
    return FileResponse(path)
