from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
from passlib.context import CryptContext
from app.core.config import settings

pwd_context = CryptContext(schemes=['bcrypt'], deprecated='auto')
ALGORITHM = 'HS256'

# bcrypt daha uzun şifreleri işleyemez.
MAX_PASSWORD_BYTES = 72

def is_too_long(password: str) -> bool:
    return len(password.encode()) > MAX_PASSWORD_BYTES

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(password: str, hashed: str) -> bool:
    return not is_too_long(password) and pwd_context.verify(password, hashed)

def create_token(subject: str, token_type: str = 'access', expires_delta: timedelta | None = None, version: int = 0) -> str:
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.access_token_expire_minutes))
    return jwt.encode({'sub': subject, 'type': token_type, 'exp': expire, 'v': version}, settings.secret_key, algorithm=ALGORITHM)

def new_session(user) -> dict:
    """Kullanıcı için yeni erişim ve yenileme anahtarı üretir."""
    return {'access_token': create_token(str(user.id), version=user.session_version),
            'refresh_token': create_token(str(user.id), 'refresh', timedelta(days=settings.refresh_token_expire_days), user.session_version)}

def decode_token(token: str):
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError:
        return None
