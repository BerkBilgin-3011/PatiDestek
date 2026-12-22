from datetime import datetime, timezone
from pathlib import Path
from fastapi.responses import FileResponse
from math import radians, sin, cos, asin, sqrt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.models.extra import DeviceToken
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.api.deps import NEEDS_USER_VIEW, current_user, ensure_can_manage, get_permissions, optional_user, require_roles, require_moderator_permission
from app.models.entities import User, Role, FeedingLog, FeedingPoint, PointStatus
from app.models.extra import AssignedTask, Nest, VolunteerLevelAssignment, VolunteerPointTransaction
from app.services.achievements import showcase, sync_achievements
from app.services.notify import notify, staff_ids
from app.core.config import settings
from app.schemas.dto import PointOut
from app.services.audit import audit
from app.services.avatars import avatar_for
from app.services.levels import LEVEL_NAMES, total_points as points_total, volunteer_level
from app.services.location import public_coordinates

router = APIRouter()

@router.get('/users/me/profile')
def volunteer_profile(db: Session = Depends(get_db), user: User = Depends(current_user)):
    completed = db.query(FeedingLog).filter(FeedingLog.volunteer_id == user.id).count()
    created = db.query(FeedingPoint).filter(FeedingPoint.creator_id == user.id).count()
    total_points = db.query(func.coalesce(func.sum(VolunteerPointTransaction.points), 0)).filter(
        VolunteerPointTransaction.user_id == user.id
    ).scalar()
    sync_achievements(db, user.id)
    db.commit()
    level = volunteer_level(db, user.id, total_points)
    return {'user_id': user.id, 'full_name': user.full_name, 'trust_level': user.trust_level,
            'completed_feedings': completed, 'created_points': created, 'points': total_points,
            'volunteer_level': level, 'badges': showcase(db, user.id)}

@router.get('/users/me/points/history')
def points_history(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = (db.query(VolunteerPointTransaction)
            .filter(VolunteerPointTransaction.user_id == user.id)
            .order_by(VolunteerPointTransaction.created_at.desc()).limit(100).all())
    return [{'id': x.id, 'points': x.points, 'reason': x.reason,
             'feeding_log_id': x.feeding_log_id, 'created_at': x.created_at} for x in rows]

@router.get('/feeding-points/nearby', response_model=list[PointOut])
def nearby_points(latitude: float, longitude: float, radius_km: float = 10, db: Session = Depends(get_db), viewer: User | None = Depends(optional_user)):
    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180: raise HTTPException(422, 'Geçersiz koordinat')
    radius_km = max(1, min(radius_km, 100))
    points = db.query(FeedingPoint).filter(FeedingPoint.status.in_([PointStatus.needed, PointStatus.claimed, PointStatus.fed])).all()
    result = []
    nests = dict(db.query(Nest.point_id, func.count(Nest.id)).filter(Nest.is_active.is_(True)).group_by(Nest.point_id).all())
    for p in points:
        # Uzaklık da yaklaşık konumdan hesaplanır; kesin konum buradan çıkarılamaz.
        lat, lon = public_coordinates(p.latitude, p.longitude, p.id)
        dlat, dlon = radians(lat-latitude), radians(lon-longitude)
        a = sin(dlat/2)**2 + cos(radians(latitude))*cos(radians(lat))*sin(dlon/2)**2
        distance = 6371 * 2 * asin(sqrt(a))
        if distance <= radius_km:
            result.append(PointOut(id=p.id, animal_type=p.animal_type, need_type=p.need_type, status=p.status,
                                   approximate_latitude=lat, approximate_longitude=lon, description=p.description,
                                   photo_url='/media/' + p.photo_path if p.photo_path else None,
                                   claimed_by_me=bool(viewer and p.status == PointStatus.claimed and p.claimed_by == viewer.id),
                                   nest_count=nests.get(p.id, 0), distance_km=round(distance, 1)))
    return sorted(result, key=lambda x: x.distance_km)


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



TASK_TYPES = "^(feeding|food|water|nest|health|transport|shelter|cleaning|other)$"

class AssignedTaskCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    assigned_to: int = Field(gt=0)
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=3, max_length=2000)
    task_type: str = Field(default="other", pattern=TASK_TYPES)
    location_name: str | None = Field(default=None, max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    priority: str = Field(default="normal", pattern="^(low|normal|high|urgent)$")
    due_date: datetime | None = None

    @model_validator(mode="after")
    def check_location(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Enlem ve boylam birlikte gönderilmeli")
        if not self.location_name and self.latitude is None:
            raise ValueError("Görev konumu gerekli")
        return self


def _task_out(task: AssignedTask, names: dict[int, str]) -> dict:
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "task_type": task.task_type,
        "location_name": task.location_name,
        "latitude": task.latitude,
        "longitude": task.longitude,
        "priority": task.priority,
        "status": task.status,
        "due_date": task.due_date,
        "campaign_id": task.campaign_id,
        "assigned_to": task.assigned_to,
        "assigned_to_name": names.get(task.assigned_to),
        "assigned_by": task.assigned_by,
        "assigned_by_name": names.get(task.assigned_by),
        "completion_note": task.completion_note,
        "review_note": task.review_note,
        "created_at": task.created_at,
        "completed_at": task.completed_at,
        "reviewed_at": task.reviewed_at,
    }


def _tasks_out(db: Session, tasks: list[AssignedTask]) -> list[dict]:
    ids = {task.assigned_to for task in tasks} | {task.assigned_by for task in tasks}
    names = dict(db.query(User.id, User.full_name).filter(User.id.in_(ids)).all()) if ids else {}
    return [_task_out(task, names) for task in tasks]


@router.get("/moderator/volunteers")
def list_assignable_volunteers(
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_assign_tasks"))
):
    """Görev atanabilecek aktif gönüllüler. E-posta gibi kişisel bilgiler dönmez."""
    pending = dict(db.query(AssignedTask.assigned_to, func.count(AssignedTask.id)).filter(
        AssignedTask.status.in_(["pending", "in_progress", "rejected"])
    ).group_by(AssignedTask.assigned_to).all())
    volunteers = db.query(User).filter(
        User.role == Role.volunteer, User.is_active.is_(True)
    ).order_by(User.full_name).all()
    return [{
        "id": item.id,
        "full_name": item.full_name,
        "avatar": avatar_for(item.id, item.role, item.avatar),
        "trust_level": item.trust_level,
        "volunteer_level": volunteer_level(db, item.id, points_total(db, item.id)),
        "pending_tasks": pending.get(item.id, 0),
    } for item in volunteers]


@router.post("/moderator/tasks", status_code=201)
def moderator_assign_task(
    payload: AssignedTaskCreate,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_assign_tasks"))
):
    target = db.query(User).filter(
        User.id == payload.assigned_to,
        User.role == Role.volunteer,
        User.is_active.is_(True)
    ).first()

    if not target:
        raise HTTPException(404, "Aktif gönüllü bulunamadı")

    task = AssignedTask(assigned_by=user.id, **payload.model_dump())
    db.add(task)
    db.flush()
    audit(db, user.id, "task.assigned", "assigned_task", task.id, {"assigned_to": target.id})
    notify(db, [target.id], "📋 Sana yeni bir görev atandı", task.title, "task", "task", task.id, background)
    db.commit()
    db.refresh(task)
    return _tasks_out(db, [task])[0]


@router.get("/moderator/tasks")
def moderator_list_tasks(
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    permissions = get_permissions(db, user)
    if not (permissions["can_assign_tasks"] or permissions["can_review_tasks"]):
        raise HTTPException(403, "Bu işlem için yetkiniz yok")
    return _tasks_out(db, db.query(AssignedTask).order_by(AssignedTask.created_at.desc()).limit(300).all())


@router.get("/users/me/assigned-tasks")
def get_my_assigned_tasks(
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    tasks = db.query(AssignedTask).filter(
        AssignedTask.assigned_to == user.id
    ).order_by(AssignedTask.created_at.desc()).all()
    return _tasks_out(db, tasks)


class AssignedTaskSubmit(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    completion_note: str = Field(min_length=3, max_length=1000)

@router.patch("/users/me/assigned-tasks/{task_id}/submit")
def submit_assigned_task(
    task_id: int,
    payload: AssignedTaskSubmit,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    task = db.query(AssignedTask).filter(
        AssignedTask.id == task_id,
        AssignedTask.assigned_to == user.id
    ).first()

    if not task:
        raise HTTPException(404, "Görev bulunamadı")

    # Reddedilen görev düzeltilip yeniden teslim edilebilir.
    if task.status not in ("pending", "in_progress", "rejected"):
        raise HTTPException(400, "Bu görev teslim edilemez")

    task.status = "submitted"
    task.completion_note = payload.completion_note
    task.completed_at = datetime.now(timezone.utc)
    reviewers = set(staff_ids(db, "can_review_tasks")) - {user.id}
    notify(db, sorted(reviewers), "Görev incelemeni bekliyor", f"{user.full_name}: {task.title}", "task", "review", task.id, background)
    db.commit()
    db.refresh(task)
    return _tasks_out(db, [task])[0]


class AssignedTaskReview(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    approved: bool
    review_note: str | None = Field(default=None, max_length=1000)

@router.patch("/moderator/tasks/{task_id}/review")
def review_assigned_task(
    task_id: int,
    payload: AssignedTaskReview,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_review_tasks"))
):
    task = db.get(AssignedTask, task_id)

    if not task:
        raise HTTPException(404, "Görev bulunamadı")

    if task.assigned_to == user.id:
        raise HTTPException(403, "Kendi görevini onaylayamazsın, başka bir yetkili incelemeli")

    if task.status != "submitted":
        raise HTTPException(400, "Görev henüz incelemeye gönderilmedi")

    if not payload.approved and not payload.review_note:
        raise HTTPException(422, "Reddetme nedenini yazın")

    task.status = "approved" if payload.approved else "rejected"
    task.reviewed_by = user.id
    task.reviewed_at = datetime.now(timezone.utc)
    task.review_note = payload.review_note
    result = "onaylandı 🎉" if payload.approved else "düzeltme bekliyor"
    notify(db, [task.assigned_to], f"Görevin {result}", task.title, "task", "task", task.id, background)
    if payload.approved:
        sync_achievements(db, task.assigned_to, background)
    db.commit()
    db.refresh(task)
    return _tasks_out(db, [task])[0]


class VolunteerLevelUpdate(BaseModel):
    level: str = Field(min_length=2, max_length=50)
    reason: str | None = Field(default=None, max_length=500)

@router.patch("/moderator/users/{user_id}/level")
def moderator_update_volunteer_level(
    user_id: int,
    payload: VolunteerLevelUpdate,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_moderator_permission("can_manage_levels"))
):
    if payload.level not in LEVEL_NAMES:
        raise HTTPException(400, "Geçersiz gönüllü seviyesi")

    target = db.query(User).filter(User.id == user_id).first()

    if not target:
        raise HTTPException(404, "Kullanıcı bulunamadı")

    ensure_can_manage(user, target)

    assignment = VolunteerLevelAssignment(
        user_id=target.id,
        assigned_by=user.id,
        level=payload.level,
        reason=payload.reason
    )

    db.add(assignment)
    notify(db, [target.id], "Gönüllü seviyen güncellendi", f"Yeni seviyen: {payload.level}", "level", "profile", background=background)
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
    return [{
        "id": moderator.id,
        "full_name": moderator.full_name,
        "avatar": avatar_for(moderator.id, moderator.role, moderator.avatar),
        "email": moderator.email,
        "permissions": get_permissions(db, moderator),
    } for moderator in moderators]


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

    # Kullanıcı yönetimi izinleri, kullanıcı listesini görmeyi de gerektirir.
    values = data.model_dump()
    if any(values[name] for name in NEEDS_USER_VIEW):
        values["can_view_users"] = True
    for field, value in values.items():
        setattr(permission, field, value)

    audit(db, user.id, "moderator.permissions_updated", "user", moderator_id, values)
    notify(db, [moderator_id], "Yetkilerin güncellendi", "Yönetim bölümünden yeni yetkilerini görebilirsin.", "account", "profile")
    db.commit()
    db.refresh(permission)

    return {
        "moderator_id": moderator_id,
        "message": "Moderatör yetkileri güncellendi",
        "permissions": values
    }
