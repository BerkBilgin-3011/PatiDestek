"""E-posta kodları, şifre sıfırlama, oturumlar ve profil resimleri."""
import logging
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.entities import Role
from app.models.extra import EmailCode
from app.services import mailer
from app.services.throttle import wrong_passwords
from app.services.avatars import GROUPS

API = '/api/v1'
MAIL, PASSWORD, NEW = 'yeni@example.com', 'uzun-bir-parola', 'yepyeni-parola-1'


@pytest.fixture
def outbox(monkeypatch):
    """E-posta kurulmuş gibi davranır; gönderilenleri listede toplar."""
    sent = []
    monkeypatch.setattr(settings, 'smtp_host', 'smtp.test')
    monkeypatch.setattr(settings, 'smtp_user', 'pati@example.com')
    monkeypatch.setattr(mailer, 'send_code', lambda to, name, subject, intro, code, minutes: sent.append((to, subject, code)))
    return sent


@pytest.fixture
def member(client):
    data = {'full_name': 'Yeni Üye', 'email': MAIL, 'password': PASSWORD}
    return client.post(f'{API}/auth/register', json=data).json()


def login(client, password=PASSWORD):
    return client.post(f'{API}/auth/login', json={'email': MAIL, 'password': password})


def post(client, path, **body):
    return client.post(f'{API}/auth/{path}', json={'email': MAIL, **body})


def age_codes(minutes):
    with SessionLocal() as db:
        for row in db.query(EmailCode):
            row.created_at -= timedelta(minutes=minutes)
            row.expires_at -= timedelta(minutes=minutes)
        db.commit()


def test_verification_code_is_mailed_and_never_returned(client, member, outbox):
    answer = post(client, 'request-verification').json()
    assert answer['delivery'] == 'email' and 'development_code' not in answer
    to, _, code = outbox[0]
    assert to == MAIL and len(code) == 6
    with SessionLocal() as db:
        assert code not in db.query(EmailCode).one().code_hash
    assert post(client, 'verify-email', code=code).status_code == 200
    assert post(client, 'verify-email', code=code).status_code == 400


def test_answer_does_not_reveal_accounts(client, member, outbox):
    unknown = {'email': 'yok@example.com'}
    for path in ('request-verification', 'request-password-reset'):
        assert client.post(f'{API}/auth/{path}', json=unknown).json() == post(client, path).json()
    assert {to for to, _, _ in outbox} == {MAIL}


def test_code_limits(client, member, outbox):
    post(client, 'request-password-reset')
    post(client, 'request-password-reset')
    assert len(outbox) == 1
    code = outbox[0][2]
    wrong = f'{(int(code) + 1) % 1_000_000:06d}'
    for _ in range(5):
        assert post(client, 'reset-password', code=wrong, new_password=NEW).status_code == 400
    assert post(client, 'reset-password', code=code, new_password=NEW).status_code == 400
    for _ in range(8):
        age_codes(2)
        post(client, 'request-password-reset')
    assert len(outbox) == 5


def test_expired_and_replaced_codes(client, member, outbox):
    post(client, 'request-password-reset')
    age_codes(2)
    post(client, 'request-password-reset')
    assert post(client, 'reset-password', code=outbox[0][2], new_password=NEW).status_code == 400 or outbox[0][2] == outbox[1][2]
    age_codes(16)
    assert post(client, 'reset-password', code=outbox[1][2], new_password=NEW).status_code == 400


def test_codes_only_work_for_their_purpose(client, member, outbox):
    post(client, 'request-verification')
    assert post(client, 'reset-password', code=outbox[0][2], new_password=NEW).status_code == 400


def test_password_reset_closes_old_sessions(client, member, outbox):
    old = login(client).json()
    headers = {'Authorization': f"Bearer {old['access_token']}"}
    assert client.get(f'{API}/users/me', headers=headers).status_code == 200
    post(client, 'request-password-reset')
    assert post(client, 'reset-password', code=outbox[0][2], new_password='kisa').status_code == 422
    assert post(client, 'reset-password', code=outbox[0][2], new_password=NEW).status_code == 200
    assert client.get(f'{API}/users/me', headers=headers).status_code == 401
    assert client.post(f'{API}/auth/refresh', json={'refresh_token': old['refresh_token']}).status_code == 401
    assert login(client).status_code == 401
    fresh = login(client, NEW).json()
    assert client.post(f'{API}/auth/refresh', json={'refresh_token': fresh['refresh_token']}).status_code == 200


def test_without_mail_the_reset_code_only_reaches_the_server_window(client, member, caplog):
    logger = logging.getLogger('uvicorn.error')
    logger.addHandler(caplog.handler)
    logger.setLevel(logging.INFO)
    answer = post(client, 'request-password-reset').json()
    logger.removeHandler(caplog.handler)
    assert answer['delivery'] == 'development' and 'development_code' not in answer
    code = caplog.messages[-1][-6:]
    assert code not in str(answer) and post(client, 'reset-password', code=code, new_password=NEW).status_code == 200


def test_production_without_mail_creates_no_code(client, member, monkeypatch):
    monkeypatch.setattr(settings, 'environment', 'production')
    assert post(client, 'request-verification').json() == {'message': 'Adres kayıtlıysa kod gönderildi.', 'delivery': 'unavailable', 'expires_minutes': 15}
    with SessionLocal() as db:
        assert db.query(EmailCode).count() == 0


@pytest.mark.parametrize('role,open_groups', [(Role.volunteer, 1), (Role.moderator, 2), (Role.admin, 3), (Role.super_admin, 4)])
def test_special_avatars_follow_the_role(client, make_user, role, open_groups):
    _, headers = make_user('kisi', role)
    assert [g['locked'] for g in client.get(f'{API}/avatars', headers=headers).json()] == [i >= open_groups for i in range(4)]
    for index, (_, _, items) in enumerate(GROUPS):
        for key in items:
            code = client.put(f'{API}/users/me/avatar', headers=headers, json={'avatar': key}).status_code
            assert code == (200 if index < open_groups else 403), (role, key)
    assert client.put(f'{API}/users/me/avatar', headers=headers, json={'avatar': '../gizli'}).status_code == 403


def test_special_avatar_is_lost_with_the_role(client, make_user):
    uid, headers = make_user('kisi', Role.admin)
    _, boss = make_user('boss', Role.super_admin)
    mine = lambda: client.get(f'{API}/users/me', headers=headers).json()['avatar']
    assert mine() in GROUPS[0][2]
    client.put(f'{API}/users/me/avatar', headers=headers, json={'avatar': 'anka'})
    listed = {u['id']: u['avatar'] for u in client.get(f'{API}/moderator/users', headers=boss).json()}
    assert mine() == listed[uid] == 'anka'
    assert 'anka' in [row['avatar'] for row in client.get(f'{API}/leaderboard', headers=boss).json()]
    client.patch(f'{API}/admin/users/{uid}/role', headers=boss, json={'role': 'volunteer'})
    assert mine() in GROUPS[0][2]


def test_login_is_slowed_after_many_wrong_passwords(client, member):
    wrong_passwords.clear()
    assert [login(client, 'yanlis').status_code for _ in range(11)] == [401] * 10 + [429]
    assert login(client).status_code == 429
    wrong_passwords.clear()
    for _ in range(9):
        login(client, 'yanlis')
    assert login(client).status_code == 200 and login(client, 'yanlis').status_code == 401
    wrong_passwords.clear()


def test_odd_registration_input(client):
    send = lambda name, password: client.post(f'{API}/auth/register', json={'full_name': name, 'email': MAIL, 'password': password}).status_code
    assert send('     ', PASSWORD) == 422
    assert send('Yeni', 'ş' * 60) == 400
    assert send('Yeni', 'ş' * 36) == 201
    assert login(client, 'ş' * 60).status_code == 401 and login(client, 'ş' * 36).status_code == 200


def test_giving_up_a_claimed_point(client, make_user):
    _, ah = make_user('ayse')
    _, bh = make_user('can')
    pid = client.post(f'{API}/feeding-points', headers=ah, json={'animal_type': 'cat', 'need_type': 'food', 'latitude': 41.6, 'longitude': 32.3}).json()['id']
    act = lambda what, h: client.post(f'{API}/feeding-points/{pid}/{what}', headers=h).status_code
    assert act('unclaim', bh) == 409
    assert act('claim', bh) == 200 and act('unclaim', ah) == 409 and act('unclaim', bh) == 200
    assert act('claim', ah) == 200
