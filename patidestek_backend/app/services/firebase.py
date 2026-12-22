import logging
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, messaging

from app.core.config import settings

logger = logging.getLogger(__name__)


def get_firebase_app():
    """Return the Firebase app, initializing it when credentials are available."""
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    credential_path = settings.firebase_credentials_path
    if not credential_path:
        logger.warning("Firebase credentials path is not configured.")
        return None

    project_root = Path(__file__).resolve().parents[2]
    path = Path(credential_path)
    if not path.is_absolute():
        path = (project_root / path).resolve()

    if not path.is_file():
        logger.warning("Firebase credentials file was not found.")
        return None

    try:
        cred = credentials.Certificate(str(path))
        return firebase_admin.initialize_app(cred)
    except Exception:
        logger.exception("Firebase initialization failed.")
        return None


def send_push(token: str, title: str, body: str, data: dict | None = None):
    """Send one push notification. Returns True only when Firebase accepts it."""
    app = get_firebase_app()
    if app is None:
        return False

    message = messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data={str(k): str(v) for k, v in (data or {}).items()},
        token=token,
    )

    try:
        messaging.send(message, app=app)
        return True
    except Exception:
        logger.exception("Firebase push notification failed.")
        return False
