import logging

from sqlalchemy.orm import Session

from app.models.extra import DeviceToken
from app.services.firebase import send_push

logger = logging.getLogger(__name__)


def send_push_to_user(
    db: Session,
    user_id: int,
    title: str,
    body: str,
    data: dict | None = None,
) -> int:
    try:
        devices = (
            db.query(DeviceToken)
            .filter(
                DeviceToken.user_id == user_id,
                DeviceToken.is_active.is_(True),
            )
            .all()
        )
    except Exception:
        logger.exception("Kullanıcının cihaz tokenları alınamadı. user_id=%s", user_id)
        return 0

    sent = 0

    for device in devices:
        try:
            if send_push(device.token, title, body, data):
                sent += 1
        except Exception:
            logger.exception(
                "Push bildirimi gönderilemedi. user_id=%s device_id=%s",
                user_id,
                device.id,
            )

    return sent
