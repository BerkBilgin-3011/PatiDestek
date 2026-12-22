"""Uygulama içi bildirimler ve telefona gönderilen anlık bildirimler."""
from collections.abc import Iterable

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.entities import User
from app.models.extra import DeviceToken, ModeratorPermission, Notification
from app.models.entities import Role
from app.services.push_notifications import send_push_to_user


def _push(user_ids: list[int], title: str, message: str, data: dict):
    with SessionLocal() as db:
        with_device = {row[0] for row in db.query(DeviceToken.user_id).filter(DeviceToken.is_active.is_(True)).distinct()}
        for user_id in user_ids:
            if user_id in with_device:
                send_push_to_user(db, user_id, title, message, data)


def notify(db: Session, user_ids: Iterable[int], title: str, message: str, kind: str = 'general',
           link_type: str | None = None, link_id: int | None = None, background: BackgroundTasks | None = None) -> int:
    """Bildirimleri oturuma ekler (commit çağırana aittir). Anlık bildirim yanıt döndükten sonra gider."""
    ids = list(dict.fromkeys(user_ids))
    db.add_all([Notification(user_id=user_id, title=title, message=message[:500], kind=kind,
                             link_type=link_type, link_id=link_id) for user_id in ids])
    if background is not None and ids:
        background.add_task(_push, ids, title, message, {'type': link_type or kind, 'id': link_id or ''})
    return len(ids)


def active_user_ids(db: Session, *, min_trust: int = 0, exclude: int | None = None) -> list[int]:
    query = db.query(User.id).filter(User.is_active.is_(True), User.trust_level >= min_trust)
    if exclude is not None:
        query = query.filter(User.id != exclude)
    return [row[0] for row in query]


def staff_ids(db: Session, permission: str) -> list[int]:
    """İlgili izni olan moderatörler ile tüm yöneticiler."""
    admins = db.query(User.id).filter(User.is_active.is_(True), User.role.in_([Role.admin, Role.super_admin]))
    moderators = db.query(User.id).join(ModeratorPermission, ModeratorPermission.moderator_id == User.id).filter(
        User.is_active.is_(True), User.role == Role.moderator, getattr(ModeratorPermission, permission).is_(True))
    return [row[0] for row in admins] + [row[0] for row in moderators]
