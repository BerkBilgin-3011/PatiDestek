"""Bildirim merkezi, başarımlar, yuvalar ve herkese yayınlanan görevler."""
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import current_user, get_permissions, optional_user, require_roles, verified_volunteer
from app.core.database import get_db
from app.models.entities import FeedingPoint, PointStatus, Role, User
from app.models.extra import AssignedTask, Nest, Notification, TaskCampaign, VolunteerPointTransaction
from app.services.avatars import avatar_for
from app.services.achievements import overview, rank_for, stars_by_user, sync_achievements
from app.services.audit import audit
from app.services.media import save_image
from app.services.notify import active_user_ids, notify

router = APIRouter(tags=['Topluluk'])


# --- Bildirimler ---

@router.get('/notifications')
def my_notifications(unread_only: bool = False, db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(Notification).filter(Notification.user_id == user.id)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    items = query.order_by(Notification.created_at.desc(), Notification.id.desc()).limit(100).all()
    return [{'id': n.id, 'title': n.title, 'message': n.message, 'kind': n.kind, 'is_read': n.is_read,
             'link_type': n.link_type, 'link_id': n.link_id, 'created_at': n.created_at} for n in items]


@router.get('/notifications/summary')
def notification_summary(db: Session = Depends(get_db), user: User = Depends(current_user)):
    unread = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False))
    latest = unread.order_by(Notification.id.desc()).first()
    return {'unread': unread.count(),
            'latest': {'id': latest.id, 'title': latest.title, 'message': latest.message} if latest else None}


@router.post('/notifications/read-all')
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(current_user)):
    updated = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).update(
        {'is_read': True}, synchronize_session=False)
    db.commit()
    return {'updated': updated}


@router.post('/notifications/{notification_id}/read')
def mark_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = db.query(Notification).filter_by(id=notification_id, user_id=user.id).first()
    if not item:
        raise HTTPException(404, 'Bildirim bulunamadı')
    item.is_read = True
    db.commit()
    return {'status': 'read'}


# --- Başarımlar ---

@router.get('/achievements')
def my_achievements(db: Session = Depends(get_db), user: User = Depends(current_user)):
    sync_achievements(db, user.id)
    db.commit()
    result = overview(db, user.id)
    stars = stars_by_user(db)
    active = active_user_ids(db)
    ahead = sum(stars.get(uid, 0) > result['stars'] for uid in active)
    result['position'] = ahead + 1
    result['players'] = len(active)
    return result


@router.get('/leaderboard')
def leaderboard(limit: int = 10, db: Session = Depends(get_db), user: User = Depends(current_user)):
    stars = stars_by_user(db)
    points = dict(db.query(VolunteerPointTransaction.user_id, func.sum(VolunteerPointTransaction.points)).group_by(
        VolunteerPointTransaction.user_id).all())
    users = db.query(User.id, User.full_name, User.role, User.avatar).filter(User.is_active.is_(True)).all()
    rows = sorted(users, key=lambda u: (-stars.get(u.id, 0), -points.get(u.id, 0), u.id))[:max(1, min(limit, 50))]
    return [{'rank': index, 'user_id': row.id, 'full_name': row.full_name,
             'avatar': avatar_for(row.id, row.role, row.avatar), 'stars': stars.get(row.id, 0),
             'points': points.get(row.id, 0), 'title': rank_for(stars.get(row.id, 0))['name'], 'is_me': row.id == user.id}
            for index, row in enumerate(rows, start=1)]


# --- Yuvalar ---

def _visible_point(db: Session, point_id: int) -> FeedingPoint:
    point = db.get(FeedingPoint, point_id)
    if not point or point.status in (PointStatus.hidden, PointStatus.expired):
        raise HTTPException(404, 'İlan bulunamadı')
    return point


@router.get('/feeding-points/{point_id}/nests')
def list_nests(point_id: int, db: Session = Depends(get_db), viewer: User | None = Depends(optional_user)):
    _visible_point(db, point_id)
    can_manage = bool(viewer and get_permissions(db, viewer)['can_manage_feeding_points'])
    rows = db.query(Nest, User.full_name).join(User, User.id == Nest.user_id).filter(
        Nest.point_id == point_id, Nest.is_active.is_(True)).order_by(Nest.created_at.desc()).all()
    return [{'id': nest.id, 'note': nest.note, 'photo_url': '/media/' + nest.photo_path if nest.photo_path else None,
             # Ziyaretçiler tam adı görmez.
             'placed_by': name if viewer else name.split(' ')[0], 'created_at': nest.created_at,
             'can_remove': bool(viewer and (viewer.id == nest.user_id or can_manage))} for nest, name in rows]


@router.post('/feeding-points/{point_id}/nests', status_code=201)
async def place_nest(point_id: int, background: BackgroundTasks, file: UploadFile = File(...), note: str | None = None,
                     db: Session = Depends(get_db), user: User = Depends(verified_volunteer)):
    point = _visible_point(db, point_id)
    if db.query(Nest).filter_by(point_id=point_id, user_id=user.id, is_active=True).first():
        raise HTTPException(409, 'Bu noktada zaten bir yuvan var')
    if note and len(note) > 500:
        raise HTTPException(422, 'Not en fazla 500 karakter olabilir')
    nest = Nest(point_id=point_id, user_id=user.id, note=note, photo_path=await save_image(file, 'nests'))
    db.add(nest)
    db.flush()
    audit(db, user.id, 'nest.placed', 'nest', nest.id, {'point_id': point_id})
    if point.creator_id != user.id:
        notify(db, [point.creator_id], '🏠 Noktana yuva kondu', f'{user.full_name}, eklediğin noktaya bir yuva koydu.',
               'nest', 'point', point_id, background)
    badges = sync_achievements(db, user.id, background)
    db.commit()
    return {'id': nest.id, 'new_badges': badges}


@router.post('/nests/{nest_id}/remove')
def remove_nest(nest_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    nest = db.get(Nest, nest_id)
    if not nest or not nest.is_active:
        raise HTTPException(404, 'Yuva bulunamadı')
    if nest.user_id != user.id and not get_permissions(db, user)['can_manage_feeding_points']:
        raise HTTPException(403, 'Bu yuvayı kaldırma yetkiniz yok')
    nest.is_active = False
    audit(db, user.id, 'nest.removed', 'nest', nest.id)
    db.commit()
    return {'status': 'removed'}


# --- Herkese yayınlanan görevler ---

TYPE_NAMES = {'food': ('🥣', 'mama'), 'water': ('💧', 'su'), 'nest': ('🏠', 'yuva'), 'health': ('🩺', 'sağlık'),
              'transport': ('🚗', 'nakil'), 'shelter': ('🏥', 'barınak'), 'cleaning': ('🧹', 'temizlik'), 'other': ('📋', 'gönüllü')}
admin_only = require_roles(Role.admin, Role.super_admin)


class CampaignIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=3, max_length=2000)
    task_type: str = Field(pattern=f"^({'|'.join(TYPE_NAMES)})$")
    location_name: str | None = Field(default=None, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    priority: str = Field(default='normal', pattern='^(low|normal|high|urgent)$')
    due_date: datetime | None = None
    capacity: int | None = Field(default=None, ge=1, le=1000)

    @model_validator(mode='after')
    def check_location(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError('Enlem ve boylam birlikte gönderilmeli')
        if not self.location_name and self.latitude is None:
            raise ValueError('Görev konumu gerekli')
        return self


def _is_past(value: datetime | None) -> bool:
    if value is None:
        return False
    return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)) < datetime.now(timezone.utc)


def _campaigns_out(db: Session, items: list[TaskCampaign], user: User) -> list[dict]:
    ids = [c.id for c in items]
    joined = dict(db.query(AssignedTask.campaign_id, func.count(AssignedTask.id)).filter(
        AssignedTask.campaign_id.in_(ids)).group_by(AssignedTask.campaign_id).all()) if ids else {}
    mine = dict(db.query(AssignedTask.campaign_id, AssignedTask.status).filter(
        AssignedTask.campaign_id.in_(ids), AssignedTask.assigned_to == user.id).all()) if ids else {}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_({c.created_by for c in items})).all()) if items else {}
    result = []
    for c in items:
        count = joined.get(c.id, 0)
        full = c.capacity is not None and count >= c.capacity
        expired = _is_past(c.due_date)
        result.append({
            'id': c.id, 'title': c.title, 'description': c.description, 'task_type': c.task_type,
            'location_name': c.location_name, 'latitude': c.latitude, 'longitude': c.longitude, 'priority': c.priority,
            'due_date': c.due_date, 'capacity': c.capacity, 'status': c.status, 'created_by_name': names.get(c.created_by),
            'created_at': c.created_at, 'published_at': c.published_at, 'participants': count, 'is_full': full,
            'is_expired': expired, 'my_status': mine.get(c.id),
            'can_join': c.status == 'published' and not full and not expired and c.id not in mine,
        })
    return result


def _campaign(db: Session, campaign_id: int) -> TaskCampaign:
    item = db.get(TaskCampaign, campaign_id)
    if not item:
        raise HTTPException(404, 'Görev bulunamadı')
    return item


@router.get('/campaigns')
def open_campaigns(db: Session = Depends(get_db), user: User = Depends(current_user)):
    items = db.query(TaskCampaign).filter(TaskCampaign.status == 'published').order_by(TaskCampaign.published_at.desc()).limit(100).all()
    return [c for c in _campaigns_out(db, items, user) if not c['is_expired'] or c['my_status']]


@router.get('/campaigns/{campaign_id}')
def campaign_detail(campaign_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _campaign(db, campaign_id)
    if item.status == 'draft' and user.role not in (Role.admin, Role.super_admin):
        raise HTTPException(404, 'Görev bulunamadı')
    return _campaigns_out(db, [item], user)[0]


@router.post('/campaigns/{campaign_id}/join', status_code=201)
def join_campaign(campaign_id: int, db: Session = Depends(get_db), user: User = Depends(verified_volunteer)):
    # Önce yazma kilidi alınır; aynı anda gelen istekler kontenjanı aşamaz.
    locked = db.query(TaskCampaign).filter(TaskCampaign.id == campaign_id, TaskCampaign.status == 'published').update(
        {'status': 'published'}, synchronize_session=False)
    if not locked:
        raise HTTPException(404, 'Bu görev artık açık değil')
    item = _campaign(db, campaign_id)
    state = _campaigns_out(db, [item], user)[0]
    if state['my_status']:
        raise HTTPException(409, 'Bu göreve zaten katıldın')
    if state['is_expired']:
        raise HTTPException(409, 'Görevin süresi doldu')
    if state['is_full']:
        raise HTTPException(409, 'Görevin kontenjanı doldu')
    task = AssignedTask(assigned_to=user.id, assigned_by=item.created_by, campaign_id=item.id, title=item.title,
                        description=item.description, task_type=item.task_type, location_name=item.location_name,
                        latitude=item.latitude, longitude=item.longitude, priority=item.priority, due_date=item.due_date)
    db.add(task)
    db.commit()
    return {'task_id': task.id, 'campaign_id': item.id}


@router.get('/admin/campaigns')
def list_campaigns(db: Session = Depends(get_db), user: User = Depends(admin_only)):
    return {'audience': len(active_user_ids(db, exclude=user.id)),
            'campaigns': _campaigns_out(db, db.query(TaskCampaign).order_by(TaskCampaign.created_at.desc()).limit(200).all(), user)}


@router.post('/admin/campaigns', status_code=201)
def create_campaign(data: CampaignIn, db: Session = Depends(get_db), user: User = Depends(admin_only)):
    item = TaskCampaign(created_by=user.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, user.id, 'campaign.created', 'campaign', item.id)
    db.commit()
    return _campaigns_out(db, [item], user)[0]


@router.put('/admin/campaigns/{campaign_id}')
def update_campaign(campaign_id: int, data: CampaignIn, db: Session = Depends(get_db), user: User = Depends(admin_only)):
    item = _campaign(db, campaign_id)
    if item.status != 'draft':
        raise HTTPException(409, 'Yayınlanan görev değiştirilemez')
    for name, value in data.model_dump().items():
        setattr(item, name, value)
    db.commit()
    return _campaigns_out(db, [item], user)[0]


@router.post('/admin/campaigns/{campaign_id}/publish')
def publish_campaign(campaign_id: int, background: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(admin_only)):
    item = _campaign(db, campaign_id)
    if _is_past(item.due_date):
        raise HTTPException(409, 'Son tarihi geçmiş görev yayınlanamaz')
    # Koşullu güncelleme: iki kez basılsa da bildirim bir kez gider.
    updated = db.query(TaskCampaign).filter(TaskCampaign.id == campaign_id, TaskCampaign.status == 'draft').update(
        {'status': 'published', 'published_at': datetime.now(timezone.utc)}, synchronize_session=False)
    if not updated:
        raise HTTPException(409, 'Bu görev daha önce yayınlanmış')
    icon, name = TYPE_NAMES[item.task_type]
    place = f' · {item.location_name}' if item.location_name else ''
    sent = notify(db, active_user_ids(db, exclude=user.id), f'{icon} Yeni {name} görevi var!', f'{item.title}{place}',
                  'campaign', 'campaign', item.id, background)
    audit(db, user.id, 'campaign.published', 'campaign', item.id, {'notified': sent})
    db.commit()
    return {'id': campaign_id, 'status': 'published', 'notified': sent}


@router.post('/admin/campaigns/{campaign_id}/close')
def close_campaign(campaign_id: int, db: Session = Depends(get_db), user: User = Depends(admin_only)):
    item = _campaign(db, campaign_id)
    if item.status != 'published':
        raise HTTPException(409, 'Yalnızca yayındaki görev kapatılabilir')
    item.status = 'closed'
    audit(db, user.id, 'campaign.closed', 'campaign', item.id)
    db.commit()
    return {'id': item.id, 'status': item.status}


@router.delete('/admin/campaigns/{campaign_id}')
def delete_draft(campaign_id: int, db: Session = Depends(get_db), user: User = Depends(admin_only)):
    item = _campaign(db, campaign_id)
    if item.status != 'draft':
        raise HTTPException(409, 'Yalnızca taslak silinebilir')
    db.delete(item)
    audit(db, user.id, 'campaign.deleted', 'campaign', campaign_id)
    db.commit()
    return {'status': 'deleted'}
