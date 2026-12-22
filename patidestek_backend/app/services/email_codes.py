"""E-posta doğrulama ve şifre sıfırlama için 6 haneli, tek kullanımlık kodlar."""
import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import BackgroundTasks
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import User
from app.models.extra import EmailCode
from app.services import mailer

logger = logging.getLogger('uvicorn.error')
VERIFY, RESET = 'verify', 'reset'
MINUTES = 15
MAX_ATTEMPTS = 5
HOURLY_LIMIT = 5
COOLDOWN = timedelta(seconds=60)
TEXTS = {
    VERIFY: ('PatiDestek doğrulama kodun', 'E-posta adresini doğrulamak için bu kodu uygulamaya yaz:'),
    RESET: ('PatiDestek şifre sıfırlama kodun', 'Yeni şifre belirlemek için bu kodu uygulamaya yaz:'),
}


def delivery() -> str:
    """Kodun nasıl ulaştığı. Hesabın var olup olmadığını belli etmez."""
    if mailer.is_configured():
        return 'email'
    return 'development' if settings.environment == 'development' else 'unavailable'


def _hash(user_id: int, purpose: str, code: str) -> str:
    return hmac.new(settings.secret_key.encode(), f'{user_id}:{purpose}:{code}'.encode(), hashlib.sha256).hexdigest()


def issue(db: Session, user: User, purpose: str, background: BackgroundTasks) -> str | None:
    """Kod üretir ve gönderir. Yalnızca geliştirme ortamındaki e-posta doğrulamasında kodu geri döner."""
    how = delivery()
    if how == 'unavailable':
        return None
    shown = how == 'development' and purpose == VERIFY
    now = datetime.now(timezone.utc)
    if not shown:
        recent = db.query(EmailCode).filter(EmailCode.user_id == user.id, EmailCode.purpose == purpose)
        if recent.filter(EmailCode.created_at > now - COOLDOWN).first():
            return None
        if recent.filter(EmailCode.created_at > now - timedelta(hours=1)).count() >= HOURLY_LIMIT:
            return None
    code = f'{secrets.randbelow(1_000_000):06d}'
    db.add(EmailCode(user_id=user.id, purpose=purpose, code_hash=_hash(user.id, purpose, code),
                     created_at=now, expires_at=now + timedelta(minutes=MINUTES)))
    db.commit()
    if how == 'email':
        subject, intro = TEXTS[purpose]
        background.add_task(mailer.send_code, user.email, user.full_name.split(' ')[0], subject, intro, code, MINUTES)
        return None
    if not shown:
        # E-posta kurulu değilken sıfırlama kodu yanıtta dönmez; yalnızca sunucuyu çalıştıran kişi görür.
        logger.info('Şifre sıfırlama kodu (%s): %s', user.email, code)
        return None
    return code


def check(db: Session, user: User | None, purpose: str, code: str) -> bool:
    """Son kodu dener. Her deneme sayılır, doğru kod bir kez kullanılır."""
    if user is None:
        return False
    latest = db.query(func.max(EmailCode.id)).filter(EmailCode.user_id == user.id, EmailCode.purpose == purpose).scalar()
    if latest is None:
        return False
    usable = db.query(EmailCode).filter(EmailCode.id == latest, EmailCode.used_at.is_(None), EmailCode.attempts < MAX_ATTEMPTS,
                                        EmailCode.expires_at > datetime.now(timezone.utc))
    counted = usable.update({'attempts': EmailCode.attempts + 1}, synchronize_session=False)
    db.commit()
    if not counted or not hmac.compare_digest(db.get(EmailCode, latest).code_hash, _hash(user.id, purpose, code)):
        return False
    used = db.query(EmailCode).filter(EmailCode.id == latest, EmailCode.used_at.is_(None)).update(
        {'used_at': datetime.now(timezone.utc)}, synchronize_session=False)
    db.commit()
    return bool(used)
