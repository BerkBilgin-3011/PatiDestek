from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.extra import VolunteerLevelAssignment, VolunteerPointTransaction

LEVELS = [(500, 'Öncü'), (250, 'Kahraman'), (100, 'Destekçi'), (50, 'Aktif'), (0, 'Yeni Gönüllü')]
LEVEL_NAMES = [name for _, name in reversed(LEVELS)]


def total_points(db: Session, user_id: int) -> int:
    return db.query(func.coalesce(func.sum(VolunteerPointTransaction.points), 0)).filter(
        VolunteerPointTransaction.user_id == user_id
    ).scalar()


def volunteer_level(db: Session, user_id: int, points: int) -> str:
    """Yöneticinin verdiği seviye varsa onu, yoksa puana göre seviyeyi döndürür."""
    override = db.query(VolunteerLevelAssignment).filter(
        VolunteerLevelAssignment.user_id == user_id
    ).order_by(VolunteerLevelAssignment.created_at.desc(), VolunteerLevelAssignment.id.desc()).first()
    if override:
        return override.level
    return next(name for threshold, name in LEVELS if points >= threshold)
