from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.config import settings
from app.api.deps import current_user, require_roles, require_moderator_permission
from app.models.entities import User, Role
from app.models.extra import EmergencyReport, Notification
from app.models.emergency_extension import EmergencyIntervention
from app.services.media import save_image
from app.services.push_notifications import send_push_to_user

router = APIRouter(tags=["Acil Hayvan MÃ¼dahale YÃ¶netimi"])
STAFF = (Role.moderator, Role.admin, Role.super_admin)
VALID_URGENCY = {"low", "medium", "high", "critical"}
VALID_STATUS = {"open", "in_progress", "resolved"}

class StatusIn(BaseModel):
    status: str = Field(pattern="^(open|in_progress|resolved)$")
    note: str = Field(default="", max_length=1000)

class AssignIn(BaseModel):
    volunteer_id: int
    note: str = Field(default="GÃ¶rev atandÄ±.", max_length=1000)

class InterventionIn(BaseModel):
    note: str = Field(min_length=3, max_length=2000)


def _get_emergency(db: Session, emergency_id: int):
    item = db.get(EmergencyReport, emergency_id)
    if not item:
        raise HTTPException(404, "Acil bildirim bulunamadÄ±")
    return item


def _record(db: Session, item: EmergencyReport, actor: User, action: str, note: str):
    db.add(EmergencyIntervention(emergency_id=item.id, actor_id=actor.id, action=action, note=note))


@router.get("/emergencies/management")
def management_list(status: str | None = None, urgency: str | None = None,
                   db: Session = Depends(get_db), user: User = Depends(require_moderator_permission('can_review_reports'))):
    q = db.query(EmergencyReport)
    if status:
        if status not in VALID_STATUS: raise HTTPException(422, "GeÃ§ersiz durum")
        q = q.filter(EmergencyReport.status == status)
    if urgency:
        if urgency not in VALID_URGENCY: raise HTTPException(422, "GeÃ§ersiz aciliyet")
        q = q.filter(EmergencyReport.urgency == urgency)
    rows = q.order_by(EmergencyReport.created_at.desc()).limit(200).all()
    return [{"id": x.id, "user_id": x.user_id, "animal_type": x.animal_type,
             "description": x.description, "urgency": x.urgency,
             "status": x.status, "assigned_to": x.assigned_to,
             "has_photo": bool(x.photo_path),
             "approximate_latitude": round(x.latitude, 2),
             "approximate_longitude": round(x.longitude, 2), "created_at": x.created_at} for x in rows]


@router.post("/emergencies/{emergency_id}/assign")
def assign_emergency(emergency_id: int, data: AssignIn, db: Session = Depends(get_db),
                     user: User = Depends(require_moderator_permission('can_assign_tasks'))):
    item = _get_emergency(db, emergency_id)
    volunteer = db.get(User, data.volunteer_id)
    if not volunteer or not volunteer.is_active or volunteer.role not in (Role.volunteer,):
        raise HTTPException(404, "Aktif gÃ¶nÃ¼llÃ¼ bulunamadÄ±")
    item.assigned_to = volunteer.id
    if item.status == "open": item.status = "in_progress"
    _record(db, item, user, "assigned", data.note)
    db.add(Notification(user_id=volunteer.id, title="Acil gÃ¶rev atandÄ±",
                        message=f"Acil bildirim #{item.id} size atandÄ±.", kind="emergency"))
    db.add(Notification(user_id=item.user_id, title="Acil bildiriminiz iÅŸleme alÄ±ndÄ±",
                        message=f"Acil bildirim #{item.id} iÃ§in gÃ¶nÃ¼llÃ¼ gÃ¶revlendirildi.", kind="emergency"))
    db.commit()
    send_push_to_user(
        db, volunteer.id,
        "Acil görev atandı",
        f"Acil bildirim #{item.id} size atandı.",
        {"type": "emergency", "emergency_id": item.id}
    )
    send_push_to_user(
        db, item.user_id,
        "Acil bildiriminiz işleme alındı",
        f"Acil bildirim #{item.id} için gönüllü görevlendirildi.",
        {"type": "emergency", "emergency_id": item.id}
    )
    return {"id": item.id, "status": item.status, "assigned_to": item.assigned_to}


@router.patch("/emergencies/{emergency_id}/status")
def update_emergency_status(emergency_id: int, data: StatusIn, db: Session = Depends(get_db),
                            user: User = Depends(require_moderator_permission('can_review_reports'))):
    item = _get_emergency(db, emergency_id)
    item.status = data.status
    _record(db, item, user, "status_changed", data.note or f"Durum: {data.status}")
    db.add(Notification(user_id=item.user_id, title="Acil bildiriminiz gÃ¼ncellendi",
                        message=f"Acil bildirim #{item.id} durumu: {data.status}", kind="emergency"))
    db.commit()
    send_push_to_user(
        db, item.user_id,
        "Acil bildiriminiz güncellendi",
        f"Acil bildirim #{item.id} durumu: {data.status}",
        {"type": "emergency", "emergency_id": item.id}
    )
    return {"id": item.id, "status": item.status}


@router.post("/emergencies/{emergency_id}/interventions")
def add_intervention(emergency_id: int, data: InterventionIn, db: Session = Depends(get_db),
                     user: User = Depends(require_moderator_permission('can_review_reports'))):
    item = _get_emergency(db, emergency_id)
    _record(db, item, user, "note", data.note)
    db.commit()
    return {"status": "recorded", "emergency_id": item.id}


@router.get("/emergencies/{emergency_id}/history")
def intervention_history(emergency_id: int, db: Session = Depends(get_db),
                         user: User = Depends(require_moderator_permission('can_review_reports'))):
    _get_emergency(db, emergency_id)
    rows = db.query(EmergencyIntervention).filter_by(emergency_id=emergency_id).order_by(EmergencyIntervention.created_at.asc()).all()
    return [{"id": x.id, "actor_id": x.actor_id, "action": x.action, "note": x.note, "created_at": x.created_at} for x in rows]


@router.post("/emergencies/{emergency_id}/photo")
async def upload_emergency_photo(emergency_id: int, photo: UploadFile = File(...),
                                 db: Session = Depends(get_db), user: User = Depends(current_user)):
    item = _get_emergency(db, emergency_id)
    if user.id != item.user_id and user.role not in STAFF:
        raise HTTPException(403, "Bu fotoÄŸrafÄ± yÃ¼kleme yetkiniz yok")
    relative = await save_image(photo, folder="emergencies", private=True)
    item.photo_path = relative
    _record(db, item, user, "photo_added", "Acil durum fotoÄŸrafÄ± eklendi.")
    db.commit()
    return {"status": "uploaded", "emergency_id": item.id, "has_photo": True}


@router.get("/emergencies/{emergency_id}/photo")
def get_emergency_photo(emergency_id: int, db: Session = Depends(get_db),
                        user: User = Depends(require_moderator_permission('can_review_reports'))):
    item = _get_emergency(db, emergency_id)
    if not item.photo_path: raise HTTPException(404, "FotoÄŸraf bulunamadÄ±")
    path = Path(settings.upload_dir).parent / "private_uploads" / item.photo_path
    if not path.is_file(): raise HTTPException(404, "FotoÄŸraf dosyasÄ± bulunamadÄ±")
    return FileResponse(path)



