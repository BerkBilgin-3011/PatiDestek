"""Kullanıcı, şikâyet ve besleme noktası yönetimi."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import current_user, ensure_can_manage, get_permissions, require_moderator_permission, require_roles
from app.core.database import get_db
from app.models.entities import FeedingLog, FeedingPoint, PointStatus, Role, User, UserReport
from app.models.extra import AssignedTask, EmergencyReport
from app.services.achievements import showcase
from app.services.audit import audit
from app.services.avatars import avatar_for
from app.services.levels import total_points, volunteer_level
from app.services.notify import notify

router = APIRouter(tags=['Yönetim'])

REPORT_STATUSES = ('open', 'resolved', 'dismissed')


@router.get('/users/me/permissions')
def my_permissions(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return {'role': user.role.value, 'trust_level': user.trust_level, 'is_verified': user.is_verified,
            'avatar': avatar_for(user.id, user.role, user.avatar), 'full_name': user.full_name, 'permissions': get_permissions(db, user)}


def user_summary(db: Session, item: User) -> dict:
    points = total_points(db, item.id)
    tasks = dict(db.query(AssignedTask.status, func.count(AssignedTask.id)).filter(
        AssignedTask.assigned_to == item.id
    ).group_by(AssignedTask.status).all())
    return {
        'id': item.id,
        'full_name': item.full_name,
        'avatar': avatar_for(item.id, item.role, item.avatar),
        'email': item.email,
        'role': item.role.value,
        'trust_level': item.trust_level,
        'is_verified': item.is_verified,
        'is_active': item.is_active,
        'created_at': item.created_at,
        'completed_feedings': db.query(FeedingLog).filter(FeedingLog.volunteer_id == item.id).count(),
        'points': points,
        'volunteer_level': volunteer_level(db, item.id, points),
        'badges': showcase(db, item.id),
        'pending_assigned_tasks': sum(tasks.get(s, 0) for s in ('pending', 'in_progress', 'rejected')),
        'completed_assigned_tasks': tasks.get('approved', 0),
    }


@router.get('/moderator/users')
def list_users(db: Session = Depends(get_db),
               user: User = Depends(require_moderator_permission('can_view_users'))):
    return [user_summary(db, item) for item in db.query(User).filter(User.deleted_at.is_(None)).order_by(User.created_at.desc()).all()]


@router.get('/moderator/users/{user_id}')
def user_detail(user_id: int, db: Session = Depends(get_db),
                user: User = Depends(require_moderator_permission('can_view_users'))):
    item = db.get(User, user_id)
    if not item or item.deleted_at:
        raise HTTPException(404, 'Kullanıcı bulunamadı')
    tasks = db.query(AssignedTask).filter(AssignedTask.assigned_to == item.id).order_by(
        AssignedTask.created_at.desc()).limit(5).all()
    return {
        **user_summary(db, item),
        'created_points': db.query(FeedingPoint).filter(FeedingPoint.creator_id == item.id).count(),
        'reports_against': db.query(UserReport).filter(UserReport.reported_user_id == item.id).count(),
        'recent_tasks': [{'id': t.id, 'title': t.title, 'status': t.status, 'created_at': t.created_at} for t in tasks],
    }


class ActiveUpdate(BaseModel):
    is_active: bool


@router.patch('/admin/users/{user_id}/active')
def update_active(user_id: int, data: ActiveUpdate, db: Session = Depends(get_db),
                  user: User = Depends(require_moderator_permission('can_manage_users'))):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, 'Kullanıcı bulunamadı')
    ensure_can_manage(user, target)
    target.is_active = data.is_active
    released = 0
    if not data.is_active:
        # Pasif hesabın üstlendiği noktalar başka gönüllülere açılır.
        released = db.query(FeedingPoint).filter(
            FeedingPoint.claimed_by == target.id, FeedingPoint.status == PointStatus.claimed
        ).update({'status': PointStatus.needed, 'claimed_by': None}, synchronize_session=False)
    audit(db, user.id, 'user.active_updated', 'user', target.id, {'is_active': data.is_active, 'released_points': released})
    db.commit()
    return {'user_id': target.id, 'is_active': target.is_active, 'released_points': released}


@router.post('/admin/users/{user_id}/verify')
def verify_user(user_id: int, db: Session = Depends(get_db),
                user: User = Depends(require_moderator_permission('can_manage_users'))):
    """Doğrulama e-postası ulaşmayan hesabı yetkili elle onaylar."""
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, 'Kullanıcı bulunamadı')
    ensure_can_manage(user, target)
    if target.is_verified:
        raise HTTPException(409, 'Bu hesap zaten doğrulanmış')
    target.is_verified = True
    target.trust_level = max(target.trust_level, 2)
    audit(db, user.id, 'user.verified', 'user', target.id)
    notify(db, [target.id], '✅ Hesabın onaylandı', 'Artık besleme noktası ekleyebilir ve üstlenebilirsin.', 'account', 'profile')
    db.commit()
    return {'user_id': target.id, 'is_verified': True, 'trust_level': target.trust_level}


@router.get('/moderation/reports')
def list_reports(status: str = 'open', db: Session = Depends(get_db),
                 user: User = Depends(require_moderator_permission('can_review_reports'))):
    query = db.query(UserReport)
    if status != 'all':
        if status not in REPORT_STATUSES:
            raise HTTPException(422, 'Geçersiz şikâyet durumu')
        query = query.filter(UserReport.status == status)
    reports = query.order_by(UserReport.created_at.desc()).limit(200).all()
    user_ids = {r.reporter_id for r in reports} | {r.reported_user_id for r in reports if r.reported_user_id}
    point_ids = {r.point_id for r in reports if r.point_id}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_(user_ids)).all()) if user_ids else {}
    points = {p.id: p for p in db.query(FeedingPoint).filter(FeedingPoint.id.in_(point_ids)).all()} if point_ids else {}
    return [{
        'id': r.id,
        'reason': r.reason,
        'details': r.details,
        'status': r.status,
        'created_at': r.created_at,
        'reporter_name': names.get(r.reporter_id),
        'reported_user_id': r.reported_user_id,
        'reported_user_name': names.get(r.reported_user_id),
        'point_id': r.point_id,
        'point_description': points[r.point_id].description if r.point_id in points else None,
        'point_status': points[r.point_id].status.value if r.point_id in points else None,
    } for r in reports]


class ReportReview(BaseModel):
    status: str = Field(pattern='^(resolved|dismissed)$')
    note: str | None = Field(default=None, max_length=1000)


@router.patch('/moderation/reports/{report_id}')
def review_report(report_id: int, data: ReportReview, db: Session = Depends(get_db),
                  user: User = Depends(require_moderator_permission('can_review_reports'))):
    item = db.get(UserReport, report_id)
    if not item:
        raise HTTPException(404, 'Şikâyet bulunamadı')
    if item.status != 'open':
        raise HTTPException(409, 'Bu şikâyet daha önce sonuçlandırılmış')
    item.status = data.status
    audit(db, user.id, 'report.reviewed', 'report', item.id, {'status': data.status, 'note': data.note})
    db.commit()
    return {'id': item.id, 'status': item.status}


@router.get('/moderation/points')
def list_managed_points(status: str = 'all', db: Session = Depends(get_db),
                        user: User = Depends(require_moderator_permission('can_manage_feeding_points'))):
    query = db.query(FeedingPoint)
    if status != 'all':
        try:
            query = query.filter(FeedingPoint.status == PointStatus(status))
        except ValueError:
            raise HTTPException(422, 'Geçersiz besleme noktası durumu')
    points = query.order_by(FeedingPoint.created_at.desc()).limit(300).all()
    ids = {p.creator_id for p in points} | {p.claimed_by for p in points if p.claimed_by}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_(ids)).all()) if ids else {}
    return [{
        'id': p.id,
        'animal_type': p.animal_type.value,
        'need_type': p.need_type.value,
        'status': p.status.value,
        'description': p.description,
        'photo_url': '/media/' + p.photo_path if p.photo_path else None,
        'latitude': p.latitude,
        'longitude': p.longitude,
        'creator_name': names.get(p.creator_id),
        'claimed_by_name': names.get(p.claimed_by),
        'created_at': p.created_at,
    } for p in points]


def _managed_point(db: Session, point_id: int) -> FeedingPoint:
    point = db.get(FeedingPoint, point_id)
    if not point:
        raise HTTPException(404, 'İlan bulunamadı')
    return point


@router.post('/moderation/points/{point_id}/restore')
def restore_point(point_id: int, db: Session = Depends(get_db),
                  user: User = Depends(require_moderator_permission('can_manage_feeding_points'))):
    point = _managed_point(db, point_id)
    if point.status != PointStatus.hidden:
        raise HTTPException(409, 'Bu nokta gizli değil')
    if db.query(FeedingLog).filter(FeedingLog.point_id == point.id).first():
        point.status = PointStatus.fed
    else:
        point.status = PointStatus.claimed if point.claimed_by else PointStatus.needed
    audit(db, user.id, 'feeding_point.restored', 'feeding_point', point.id)
    db.commit()
    return {'id': point.id, 'status': point.status.value}


@router.post('/moderation/points/{point_id}/release')
def release_point(point_id: int, db: Session = Depends(get_db),
                  user: User = Depends(require_moderator_permission('can_manage_feeding_points'))):
    point = _managed_point(db, point_id)
    if point.status != PointStatus.claimed:
        raise HTTPException(409, 'Bu nokta üstlenilmiş durumda değil')
    audit(db, user.id, 'feeding_point.released', 'feeding_point', point.id, {'claimed_by': point.claimed_by})
    point.status = PointStatus.needed
    point.claimed_by = None
    db.commit()
    return {'id': point.id, 'status': point.status.value}


@router.get('/admin/analytics')
def admin_analytics(db: Session = Depends(get_db),
                    user: User = Depends(require_roles(Role.admin, Role.super_admin))):
    week_ago = datetime.now(timezone.utc) - timedelta(days=7)
    roles = dict(db.query(User.role, func.count(User.id)).filter(User.deleted_at.is_(None)).group_by(User.role).all())
    points = dict(db.query(FeedingPoint.status, func.count(FeedingPoint.id)).group_by(FeedingPoint.status).all())
    tasks = dict(db.query(AssignedTask.status, func.count(AssignedTask.id)).group_by(AssignedTask.status).all())
    return {
        'users': sum(roles.values()),
        'active_users': db.query(User).filter(User.is_active.is_(True)).count(),
        'users_by_role': {role.value: roles.get(role, 0) for role in Role},
        'feeding_points_by_status': {status.value: points.get(status, 0) for status in PointStatus},
        'completed_feedings': db.query(FeedingLog).count(),
        'feedings_last_7_days': db.query(FeedingLog).filter(FeedingLog.created_at >= week_ago).count(),
        'tasks_by_status': {s: tasks.get(s, 0) for s in ('pending', 'in_progress', 'submitted', 'approved', 'rejected')},
        'open_reports': db.query(UserReport).filter(UserReport.status == 'open').count(),
        'open_emergencies': db.query(EmergencyReport).filter(EmergencyReport.status == 'open').count(),
    }
