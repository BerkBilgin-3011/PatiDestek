"""Testler geçici bir veritabanı kullanır; gerçek patidestek.db dosyasına dokunmaz."""
import os
import tempfile

_folder = tempfile.mkdtemp(prefix='patidestek_test_')
os.environ['DATABASE_URL'] = f"sqlite:///{_folder.replace(os.sep, '/')}/test.db"
os.environ['UPLOAD_DIR'] = f'{_folder}/uploads'
os.environ['SECRET_KEY'] = 'yalnizca-test-icin-kullanilan-anahtar'
os.environ['FIREBASE_CREDENTIALS_PATH'] = ''

import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.core.security import create_token
from app.main import app
from app.models.entities import Role, User
from app.models.extra import ModeratorPermission
from app.services.throttle import support_questions, wrong_passwords


@pytest.fixture
def client():
    wrong_passwords.clear()
    support_questions.clear()
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    return TestClient(app)


@pytest.fixture
def make_user(client):
    def create(name, role=Role.volunteer, trust=2, **permissions):
        with SessionLocal() as db:
            user = User(full_name=name, email=f'{name}@example.com', password_hash='x', role=role,
                        trust_level=trust, is_verified=True)
            db.add(user)
            db.flush()
            if permissions:
                db.add(ModeratorPermission(moderator_id=user.id, **permissions))
            db.commit()
            return user.id, {'Authorization': f'Bearer {create_token(str(user.id))}'}
    return create
