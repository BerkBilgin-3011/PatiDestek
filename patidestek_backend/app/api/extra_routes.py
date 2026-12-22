from datetime import datetime, timezone
from pathlib import Path
from fastapi.responses import FileResponse
from math import radians, sin, cos, asin, sqrt
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel, Field
from app.models.extra import DeviceToken
from app.services.firebase import send_push
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.api.deps import current_user, verified_volunteer, require_roles, require_moderator_permission
from app.models.entities import User, Role, FeedingLog, FeedingPoint, PointStatus, UserReport
from app.models.extra import Notification, EmergencyReport, UserBadge, VolunteerPointTransaction, AssignedTask, VolunteerLevelAssignment
from app.services.media import save_image
from app.services.push_notifications import send_push_to_user
from app.core.config import settings

router = APIRouter()

class EmergencyIn(BaseModel):
    animal_type: str = Field(pattern="^(cat|dog|mixed|unknown)$")
    description: str = Field(min_length=10, max_length=1000)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    urgency: str = Field(default="medium", pattern="^(low|medium|high|critical)$")

@router.get('/users/me/profile')
def volunteer_profile(db: Session = Depends(get_db), user: User = Depends(current_user)):
    completed = db.query(FeedingLog).filter(FeedingLog.volunteer_id == user.id).count()
    created = db.query(FeedingPoint).filter(FeedingPoint.creator_id == user.id).count()
    total_points = db.query(func.coalesce(func.sum(VolunteerPointTransaction.points), 0)).filter(
        VolunteerPointTransaction.user_id == user.id
    ).scalar()
    badge_defs = [(1, 'first_feeding', '\u0130lk Yard\u0131m'), (5, 'five_feedings', '5 Besleme'),
                  (10, 'ten_feedings', '10 Besleme'), (25, 'twentyfive_feedings', '25 Besleme'),
                  (50, 'fifty_feedings', '50 Besleme')]
    earned = []
    for threshold, code, title in badge_defs:
        if completed >= threshold:
            badge = db.query(UserBadge).filter_by(user_id=user.id, code=code).first()
            if not badge:
                badge = UserBadge(user_id=user.id, code=code, title=title)
                db.add(badge)
                db.commit()
            earned.append({'code': code, 'title': title})
    level = 'Yeni G\u00f6n\u00fcll\u00fc'
    for threshold, name in [(500, '\u00d6nc\u00fc'), (250, 'Kahraman'), (100, 'Destek\u00e7i'), (50, 'Aktif'), (0, 'Yeni G\u00f6n\u00fcll\u00fc')]:
        if total_points >= threshold:
            level = name
            break
    return {'user_id': user.id, 'full_name': user.full_name, 'trust_level': user.trust_level,
            'completed_feedings': completed, 'created_points': created, 'points': total_points,
            'volunteer_level': level, 'badges': earned}

@router.get('/leaderboard')
def leaderboard(limit: int = 10, db: Session = Depends(get_db)):
    limit = max(1, min(limit, 50))
    feedings = (db.query(FeedingLog.volunteer_id.label('user_id'),
                         func.count(FeedingLog.id).label('completed'))
                .group_by(FeedingLog.volunteer_id).subquery())
    points = (db.query(VolunteerPointTransaction.user_id.label('user_id'),
                       func.sum(VolunteerPointTransaction.points).label('points'))
              .group_by(VolunteerPointTransaction.user_id).subquery())
    rows = (db.query(User.id, User.full_name,
                     func.coalesce(feedings.c.completed, 0).label('completed'),
                     func.coalesce(points.c.points, 0).label('points'))
            .outerjoin(feedings, feedings.c.user_id == User.id)
            .outerjoin(points, points.c.user_id == User.id)
            .filter(User.is_active.is_(True))
            .order_by(func.coalesce(points.c.points, 0).desc(),
                      func.coalesce(feedings.c.completed, 0).desc(), User.id.asc())
            .limit(limit).all())
    return [{'rank': i + 1, 'user_id': r.id, 'full_name': r.full_name,
             'completed_feedings': r.completed, 'points': r.points}
            for i, r in enumerate(rows)]

@router.get('/users/me/points/history')
def points_history(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(VolunteerPointTransaction)
            .filter(VolunteerPointTransaction.user_id == user.id)
            .order_by(VolunteerPointTransaction.created_at.desc()).limit(100).all())
    return [{'id': x.id, 'points': x.points, 'reason': x.reason,
             'feeding_log_id': x.feeding_log_id, 'created_at': x.created_at} for x in rows]

@router.get('/notifications')
def my_notifications(unread_only: bool = False, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = db.query(Notification).filter(Notification.user_id == user.id)
    if unread_only: q = q.filter(Notification.is_read.is_(False))
    items = q.order_by(Notification.created_at.desc()).limit(100).all()
    return [{'id': n.id, 'title': n.title, 'message': n.message, 'kind': n.kind, 'is_read': n.is_read, 'created_at': n.created_at} for n in items]

@router.post('/notifications/{notification_id}/read')
def mark_notification_read(notification_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = db.query(Notification).filter_by(id=notification_id, user_id=user.id).first()
    if not item: raise HTTPException(404, 'Bildirim bulunamadÄ±')
    item.is_read = True
    db.commit()
    return {'status': 'read'}

@router.post('/emergencies', status_code=201)
def create_emergency(data: EmergencyIn, db: Session = Depends(get_db), user: User = Depends(verified_volunteer)):
    item = EmergencyReport(user_id=user.id, animal_type=data.animal_type, description=data.description, latitude=data.latitude, longitude=data.longitude, urgency=data.urgency)
    db.add(item); db.flush()
    moderators = db.query(User).filter(User.is_active.is_(True), User.role.in_([Role.moderator, Role.admin, Role.super_admin])).all()
    for moderator in moderators:
        db.add(Notification(user_id=moderator.id, title='Yeni acil hayvan bildirimi', message=f'Acil bildirim #{item.id} inceleme bekliyor.', kind='emergency'))
    db.commit(); db.refresh(item)
    for moderator in moderators:
        send_push_to_user(
            db, moderator.id,
            "Yeni acil hayvan bildirimi",
            f"Acil bildirim #{item.id} inceleme bekliyor.",
            {"type": "emergency", "emergency_id": item.id}
        )
    return {'id': item.id, 'status': item.status, 'message': 'Acil yardÄ±m bildirimi oluÅŸturuldu.'}

@router.get('/emergencies')
def list_emergencies(db: Session = Depends(get_db), user: User = Depends(require_roles(Role.moderator, Role.admin, Role.super_admin))):
    items = db.query(EmergencyReport).filter(EmergencyReport.status == 'open').order_by(EmergencyReport.created_at.asc()).limit(200).all()
    return [{'id': x.id, 'animal_type': x.animal_type, 'description': x.description, 'urgency': x.urgency, 'assigned_to': x.assigned_to, 'approximate_latitude': round(x.latitude, 2), 'approximate_longitude': round(x.longitude, 2), 'status': x.status, 'created_at': x.created_at} for x in items]

@router.post('/emergencies/{emergency_id}/resolve')
def resolve_emergency(emergency_id: int, db: Session = Depends(get_db), user: User = Depends(require_roles(Role.moderator, Role.admin, Role.super_admin))):
    item = db.get(EmergencyReport, emergency_id)
    if not item: raise HTTPException(404, 'Acil bildirim bulunamadÄ±')
    item.status = 'resolved'
    db.add(Notification(user_id=item.user_id, title='Acil bildiriminiz gÃ¼ncellendi', message=f'Acil bildirim #{item.id} Ã§Ã¶zÃ¼ldÃ¼ olarak iÅŸaretlendi.', kind='emergency'))
    db.commit()
    send_push_to_user(
        db, item.user_id,
        "Acil bildiriminiz güncellendi",
        f"Acil bildirim #{item.id} çözüldü olarak işaretlendi.",
        {"type": "emergency", "emergency_id": item.id}
    )
    return {'id': item.id, 'status': item.status}

@router.get('/feeding-points/nearby')
def nearby_points(latitude: float, longitude: float, radius_km: float = 10, db: Session = Depends(get_db)):
    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180: raise HTTPException(422, 'GeÃ§ersiz koordinat')
    radius_km = max(1, min(radius_km, 100))
    points = db.query(FeedingPoint).filter(FeedingPoint.status.in_([PointStatus.needed, PointStatus.claimed])).all()
    result = []
    for p in points:
        dlat, dlon = radians(p.latitude-latitude), radians(p.longitude-longitude)
        a = sin(dlat/2)**2 + cos(radians(latitude))*cos(radians(p.latitude))*sin(dlon/2)**2
        distance = 6371 * 2 * asin(sqrt(a))
        if distance <= radius_km:
            # Never return exact coordinates from this public endpoint.
            result.append({'id': p.id, 'animal_type': p.animal_type.value, 'need_type': p.need_type.value, 'status': p.status.value, 'latitude': round(p.latitude, 2), 'longitude': round(p.longitude, 2), 'distance_km': round(distance, 1), 'description': p.description})
    return sorted(result, key=lambda x: x['distance_km'])

@router.get('/admin/analytics')
def admin_analytics(db: Session = Depends(get_db), user: User = Depends(require_roles(Role.admin, Role.super_admin))):
    from app.models.extra import EmergencyReport
    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active.is_(True)).count()
    points_by_status = {status.value: db.query(FeedingPoint).filter(FeedingPoint.status == status).count() for status in PointStatus}
    return {'users': total_users, 'active_users': active_users, 'feeding_points_by_status': points_by_status, 'completed_feedings': db.query(FeedingLog).count(), 'open_reports': db.query(UserReport).filter(UserReport.status == 'open').count(), 'open_emergencies': db.query(EmergencyReport).filter(EmergencyReport.status == 'open').count()}


class DeviceTokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=512)
    platform: str | None = Field(default=None, pattern="^(android|ios|web)$")


@router.post("/devices/register")
def register_device(
    data: DeviceTokenIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    item = db.query(DeviceToken).filter(DeviceToken.token == data.token).first()

    if item:
        item.user_id = user.id
        item.platform = data.platform
        item.is_active = True
    else:
        item = DeviceToken(
            user_id=user.id,
            token=data.token,
            platform=data.platform
        )
        db.add(item)

    db.commit()
    return {"status": "registered"}


@router.delete("/devices/unregister")
def unregister_device(
    data: DeviceTokenIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    item = db.query(DeviceToken).filter(
        DeviceToken.token == data.token,
        DeviceToken.user_id == user.id
    ).first()

    if item:
        db.delete(item)
        db.commit()

    return {"status": "unregistered"}





@router.get('/users/me/tasks')
def my_tasks(db: Session = Depends(get_db), user: User = Depends(current_user)):
    claimed_rows = (
        db.query(FeedingPoint)
        .filter(
            FeedingPoint.claimed_by == user.id,
            FeedingPoint.status == PointStatus.claimed
        )
        .order_by(FeedingPoint.updated_at.desc())
        .all()
    )

    completed_rows = (
        db.query(FeedingLog, FeedingPoint)
        .join(FeedingPoint, FeedingLog.point_id == FeedingPoint.id)
        .filter(FeedingLog.volunteer_id == user.id)
        .order_by(FeedingLog.created_at.desc())
        .limit(100)
        .all()
    )

    claimed = [{
        'id': p.id,
        'animal_type': p.animal_type.value,
        'need_type': p.need_type.value,
        'status': p.status.value,
        'description': p.description,
        'photo_url': '/media/' + p.photo_path if p.photo_path else None,
        'claimed_at': p.updated_at
    } for p in claimed_rows]

    completed = [{
        'id': log.id,
        'point_id': p.id,
        'animal_type': p.animal_type.value,
        'need_type': p.need_type.value,
        'status': p.status.value,
        'description': p.description,
        'photo_url': '/media/' + p.photo_path if p.photo_path else None,
        'note': log.note,
        'completed_at': log.created_at
    } for log, p in completed_rows]

    return {
        'claimed': claimed,
        'completed': completed
    }



@router.get('/users/me/tasks/{task_id}/photo')
def get_my_task_photo(
    task_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    log = db.query(FeedingLog).filter(
        FeedingLog.id == task_id,
        FeedingLog.volunteer_id == user.id
    ).first()

    if not log:
        raise HTTPException(404, "Besleme kaydı bulunamadı")

    path = Path(settings.upload_dir).parent / "private_uploads" / log.proof_photo

    if not path.is_file():
        raise HTTPException(404, "Fotoğraf dosyası bulunamadı")

    return FileResponse(path)



class AssignedTaskCreate(BaseModel):
    assigned_to: int = Field(gt=0)
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=3, max_length=2000)
    priority: str = Field(default="normal", pattern="^(low|normal|high|urgent)$")
    due_date: datetime | None = None

@router.post("/moderator/tasks", status_code=201)
def moderator_assign_task(
    payload: AssignedTaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_assign_tasks"))
):
    target = db.query(User).filter(
        User.id == payload.assigned_to,
        User.is_active.is_(True)
    ).first()

    if not target:
        raise HTTPException(404, "Aktif kullanıcı bulunamadı")

    task = AssignedTask(
        assigned_to=target.id,
        assigned_by=user.id,
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        due_date=payload.due_date
    )

    db.add(task)
    db.commit()
    db.refresh(task)

    return {"id": task.id, "title": task.title, "status": task.status}

@router.get("/users/me/assigned-tasks")
def get_my_assigned_tasks(
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    tasks = db.query(AssignedTask).filter(
        AssignedTask.assigned_to == user.id
    ).order_by(AssignedTask.created_at.desc()).all()

    return [
        {
            "id": task.id,
            "title": task.title,
            "description": task.description,
            "priority": task.priority,
            "status": task.status,
            "due_date": task.due_date,
            "completion_note": task.completion_note,
            "created_at": task.created_at
        }
        for task in tasks
    ]

class AssignedTaskSubmit(BaseModel):
    completion_note: str = Field(min_length=3, max_length=1000)

@router.patch("/users/me/assigned-tasks/{task_id}/submit")
def submit_assigned_task(
    task_id: int,
    payload: AssignedTaskSubmit,
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    task = db.query(AssignedTask).filter(
        AssignedTask.id == task_id,
        AssignedTask.assigned_to == user.id
    ).first()

    if not task:
        raise HTTPException(404, "Görev bulunamadı")

    if task.status not in ("pending", "in_progress"):
        raise HTTPException(400, "Bu görev teslim edilemez")

    task.status = "submitted"
    task.completion_note = payload.completion_note
    task.completed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(task)

    return {
        "id": task.id,
        "status": task.status,
        "completion_note": task.completion_note,
        "completed_at": task.completed_at
    }

class AssignedTaskReview(BaseModel):
    approved: bool
    review_note: str | None = Field(default=None, max_length=1000)

@router.patch("/moderator/tasks/{task_id}/review")
def review_assigned_task(
    task_id: int,
    payload: AssignedTaskReview,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_review_tasks"))
):
    task = db.query(AssignedTask).filter(
        AssignedTask.id == task_id
    ).first()

    if not task:
        raise HTTPException(404, "Görev bulunamadı")

    if task.status != "submitted":
        raise HTTPException(400, "Görev henüz incelemeye gönderilmedi")

    task.status = "approved" if payload.approved else "rejected"
    task.reviewed_by = user.id
    task.reviewed_at = datetime.now(timezone.utc)

    if payload.review_note:
        task.completion_note = (
            (task.completion_note or "") +
            "\nModeratör notu: " + payload.review_note
        )

    db.add(Notification(
        user_id=task.assigned_to,
        title="Görev inceleme sonucu",
        message="Göreviniz onaylandı." if payload.approved else "Göreviniz reddedildi.",
        kind="task"
    ))

    db.commit()
    db.refresh(task)

    return {
        "id": task.id,
        "status": task.status,
        "reviewed_by": task.reviewed_by,
        "reviewed_at": task.reviewed_at
    }

@router.get("/moderator/tasks")
def moderator_list_tasks(
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_assign_tasks"))
):
    tasks = db.query(AssignedTask).order_by(
        AssignedTask.created_at.desc()
    ).all()

    return [
        {
            "id": task.id,
            "title": task.title,
            "description": task.description,
            "assigned_to": task.assigned_to,
            "assigned_to_name": db.query(User.full_name).filter(
                User.id == task.assigned_to
            ).scalar(),
            "assigned_by": task.assigned_by,
            "priority": task.priority,
            "status": task.status,
            "due_date": task.due_date,
            "completion_note": task.completion_note,
            "created_at": task.created_at,
            "completed_at": task.completed_at,
            "reviewed_at": task.reviewed_at
        }
        for task in tasks
    ]


class VolunteerLevelUpdate(BaseModel):
    level: str = Field(min_length=2, max_length=50)
    reason: str | None = Field(default=None, max_length=500)

@router.patch("/moderator/users/{user_id}/level")
def moderator_update_volunteer_level(
    user_id: int,
    payload: VolunteerLevelUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_manage_levels"))
):
    allowed_levels = [
        "Yeni Gönüllü",
        "Aktif",
        "Destekçi",
        "Kahraman",
        "Öncü"
    ]

    if payload.level not in allowed_levels:
        raise HTTPException(400, "Geçersiz gönüllü seviyesi")

    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(404, "Kullanıcı bulunamadı")

    assignment = VolunteerLevelAssignment(
        user_id=target.id,
        assigned_by=user.id,
        level=payload.level,
        reason=payload.reason
    )

    db.add(assignment)
    db.add(Notification(
        user_id=target.id,
        title="Gönüllü seviyeniz güncellendi",
        message=f"Yeni seviyeniz: {payload.level}",
        kind="level"
    ))

    db.commit()
    db.refresh(assignment)

    return {
        "id": assignment.id,
        "user_id": assignment.user_id,
        "level": assignment.level,
        "reason": assignment.reason,
        "assigned_by": assignment.assigned_by,
        "created_at": assignment.created_at
    }

@router.get("/moderator/users")
def moderator_list_users(
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_view_users"))
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    results = []

    for item in users:
        completed = db.query(FeedingLog).filter(
            FeedingLog.volunteer_id == item.id
        ).count()
        points = db.query(func.coalesce(func.sum(
            VolunteerPointTransaction.points
        ), 0)).filter(
            VolunteerPointTransaction.user_id == item.id
        ).scalar()
        pending = db.query(AssignedTask).filter(
            AssignedTask.assigned_to == item.id,
            AssignedTask.status.in_(["pending", "in_progress"])
        ).count()
        approved = db.query(AssignedTask).filter(
            AssignedTask.assigned_to == item.id,
            AssignedTask.status == "approved"
        ).count()
        level = "Yeni Gönüllü"
        for threshold, name in [
            (500, "Öncü"), (250, "Kahraman"),
            (100, "Destekçi"), (50, "Aktif"), (0, "Yeni Gönüllü")
        ]:
            if points >= threshold:
                level = name
                break

        override = db.query(VolunteerLevelAssignment).filter(
            VolunteerLevelAssignment.user_id == item.id
        ).order_by(VolunteerLevelAssignment.created_at.desc()).first()

        results.append({
            "id": item.id,
            "full_name": item.full_name,
            "email": item.email,
            "role": item.role.value,
            "trust_level": item.trust_level,
            "is_verified": item.is_verified,
            "is_active": item.is_active,
            "created_at": item.created_at,
            "completed_feedings": completed,
            "points": points,
            "volunteer_level": override.level if override else level,
            "pending_assigned_tasks": pending,
            "completed_assigned_tasks": approved
        })

    return results

from app.models.extra import ModeratorPermission

class ModeratorPermissionUpdate(BaseModel):
    can_view_users: bool = False
    can_assign_tasks: bool = False
    can_review_tasks: bool = False
    can_manage_levels: bool = False
    can_manage_users: bool = False
    can_manage_feeding_points: bool = False
    can_review_reports: bool = False


@router.get("/super-admin/moderators")
def list_moderator_permissions(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(Role.super_admin))
):
    moderators = db.query(User).filter(User.role == Role.moderator).all()
    results = []

    for moderator in moderators:
        permission = db.query(ModeratorPermission).filter(
            ModeratorPermission.moderator_id == moderator.id
        ).first()

        results.append({
            "id": moderator.id,
            "full_name": moderator.full_name,
            "email": moderator.email,
            "permissions": {
                "can_view_users": permission.can_view_users if permission else False,
                "can_assign_tasks": permission.can_assign_tasks if permission else False,
                "can_review_tasks": permission.can_review_tasks if permission else False,
                "can_manage_levels": permission.can_manage_levels if permission else False,
                "can_manage_users": permission.can_manage_users if permission else False,
                "can_manage_feeding_points": permission.can_manage_feeding_points if permission else False,
                "can_review_reports": permission.can_review_reports if permission else False,
            }
        })

    return results


@router.put("/super-admin/moderators/{moderator_id}/permissions")
def update_moderator_permissions(
    moderator_id: int,
    data: ModeratorPermissionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(Role.super_admin))
):
    moderator = db.query(User).filter(
        User.id == moderator_id,
        User.role == Role.moderator
    ).first()

    if not moderator:
        raise HTTPException(status_code=404, detail="Moderatör bulunamadı")

    permission = db.query(ModeratorPermission).filter(
        ModeratorPermission.moderator_id == moderator_id
    ).first()

    if not permission:
        permission = ModeratorPermission(moderator_id=moderator_id)
        db.add(permission)

    for field, value in data.model_dump().items():
        setattr(permission, field, value)

    db.commit()
    db.refresh(permission)

    return {
        "moderator_id": moderator_id,
        "message": "Moderatör yetkileri güncellendi",
        "permissions": data.model_dump()
    }
