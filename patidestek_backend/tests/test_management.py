import io

import pytest
from PIL import Image
from sqlalchemy import create_engine, inspect, text

from app.core.migrations import add_missing_columns
from app.core.security import create_token
from app.models.entities import Role

API = '/api/v1'


def task(user_id, **extra):
    return {'assigned_to': user_id, 'title': 'Parktaki kediler', 'description': 'Mama ve su bırak',
            'task_type': 'feeding', 'location_name': 'Merkez Park', **extra}


def new_point(client, headers, **extra):
    r = client.post(f'{API}/feeding-points', headers=headers, json={
        'animal_type': 'cat', 'need_type': 'both', 'latitude': 41.635, 'longitude': 32.337, 'description': 'Üç yavru', **extra})
    assert r.status_code == 201, r.text
    return r.json()['id']


def photo():
    data = io.BytesIO()
    Image.new('RGB', (80, 80), 'green').save(data, 'JPEG')
    return {'file': ('a.jpg', data.getvalue(), 'image/jpeg')}


@pytest.mark.parametrize('role,permissions,expected', [
    (Role.volunteer, {}, 403), (Role.moderator, {}, 403), (Role.moderator, {'can_review_tasks': True}, 403),
    (Role.moderator, {'can_assign_tasks': True}, 201), (Role.admin, {}, 201), (Role.super_admin, {}, 201)])
def test_who_can_assign_tasks(client, make_user, role, permissions, expected):
    volunteer, _ = make_user('ayse')
    _, headers = make_user('yetkili', role, **permissions)
    assert client.post(f'{API}/moderator/tasks', headers=headers, json=task(volunteer)).status_code == expected


def test_task_flow_reject_then_approve(client, make_user):
    volunteer, vh = make_user('ayse')
    _, other = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_assign_tasks=True, can_review_tasks=True)
    r = client.post(f'{API}/moderator/tasks', headers=mh, json=task(volunteer, latitude=41.6, longitude=32.3))
    tid = r.json()['id']
    mine = client.get(f'{API}/users/me/assigned-tasks', headers=vh).json()
    assert mine[0]['location_name'] == 'Merkez Park' and mine[0]['task_type'] == 'feeding'
    assert mine[0]['assigned_by_name'] == 'mod'
    assert client.get(f'{API}/users/me/assigned-tasks', headers=other).json() == []
    submit = f'{API}/users/me/assigned-tasks/{tid}/submit'
    review = f'{API}/moderator/tasks/{tid}/review'
    assert client.patch(submit, headers=other, json={'completion_note': 'Yaptım'}).status_code == 404
    assert client.patch(review, headers=mh, json={'approved': True}).status_code == 400
    assert client.patch(submit, headers=vh, json={'completion_note': '   '}).status_code == 422
    assert client.patch(submit, headers=vh, json={'completion_note': 'Yaptım'}).status_code == 200
    assert client.patch(review, headers=vh, json={'approved': True}).status_code == 403
    assert client.patch(review, headers=mh, json={'approved': False}).status_code == 422
    r = client.patch(review, headers=mh, json={'approved': False, 'review_note': 'Su eksik'})
    assert r.json()['status'] == 'rejected' and r.json()['review_note'] == 'Su eksik'
    assert client.patch(submit, headers=vh, json={'completion_note': 'Su da bıraktım'}).status_code == 200
    assert client.patch(review, headers=mh, json={'approved': True}).json()['status'] == 'approved'
    assert client.patch(submit, headers=vh, json={'completion_note': 'Tekrar'}).status_code == 400


def test_task_needs_location_and_active_volunteer(client, make_user):
    volunteer, _ = make_user('ayse')
    admin, ah = make_user('admin', Role.admin)
    url = f'{API}/moderator/tasks'
    assert client.post(url, headers=ah, json=task(volunteer, location_name=' ')).status_code == 422
    assert client.post(url, headers=ah, json=task(volunteer, latitude=41)).status_code == 422
    assert client.post(url, headers=ah, json=task(volunteer, task_type='x')).status_code == 422
    assert client.post(url, headers=ah, json=task(admin)).status_code == 404
    client.patch(f'{API}/admin/users/{volunteer}/active', headers=ah, json={'is_active': False})
    assert client.post(url, headers=ah, json=task(volunteer)).status_code == 404


def test_volunteer_list_hides_email(client, make_user):
    make_user('ayse')
    _, mh = make_user('mod', Role.moderator, can_assign_tasks=True)
    rows = client.get(f'{API}/moderator/volunteers', headers=mh).json()
    assert [r['full_name'] for r in rows] == ['ayse'] and 'email' not in rows[0]
    assert client.get(f'{API}/moderator/users', headers=mh).status_code == 403


def test_user_management_respects_rank(client, make_user):
    volunteer, vh = make_user('ayse')
    admin, ah = make_user('admin', Role.admin)
    boss, sh = make_user('boss', Role.super_admin)
    mod, mh = make_user('mod', Role.moderator, can_manage_users=True, can_manage_levels=True, can_view_users=True)
    active = lambda uid, h, v: client.patch(f'{API}/admin/users/{uid}/active', headers=h, json={'is_active': v}).status_code
    assert active(admin, mh, False) == 403
    assert active(boss, ah, False) == 403
    assert active(mod, mh, False) == 400
    assert active(boss, sh, False) == 400
    assert client.patch(f'{API}/admin/users/{mod}/trust', headers=mh, json={'trust_level': 4}).status_code == 400
    pid = new_point(client, sh)
    client.post(f'{API}/feeding-points/{pid}/claim', headers=vh)
    assert active(volunteer, mh, False) == 200
    assert client.get(f'{API}/users/me', headers=vh).status_code == 401
    assert client.get(f'{API}/feeding-points/{pid}').json()['status'] == 'needed'
    assert active(volunteer, mh, True) == 200
    assert client.get(f'{API}/users/me', headers=vh).status_code == 200
    level = f'{API}/moderator/users/{volunteer}/level'
    assert client.patch(level, headers=mh, json={'level': 'Kahraman'}).status_code == 200
    assert client.get(f'{API}/users/me/profile', headers=vh).json()['volunteer_level'] == 'Kahraman'
    assert client.get(f'{API}/moderator/users/{volunteer}', headers=mh).json()['volunteer_level'] == 'Kahraman'
    role = f'{API}/admin/users/{volunteer}/role'
    assert client.patch(role, headers=ah, json={'role': 'moderator'}).status_code == 403
    assert client.patch(role, headers=sh, json={'role': 'moderator'}).status_code == 200
    assert client.patch(f'{API}/admin/users/{boss}/role', headers=sh, json={'role': 'volunteer'}).status_code == 400


def test_permissions_endpoint(client, make_user):
    get = lambda h: client.get(f'{API}/users/me/permissions', headers=h).json()['permissions']
    assert not any(get(make_user('v')[1]).values())
    assert all(get(make_user('a', Role.admin)[1]).values())
    mine = get(make_user('m', Role.moderator, can_review_reports=True)[1])
    assert mine['can_review_reports'] and not mine['can_assign_tasks']


def test_reports(client, make_user):
    _, vh = make_user('ayse')
    _, mh = make_user('mod', Role.moderator, can_review_reports=True)
    pid = new_point(client, vh)
    url = f'{API}/moderation/reports'
    assert client.post(f'{API}/reports', headers=vh, json={'reason': 'Yanlış konum'}).status_code == 422
    assert client.post(f'{API}/reports', headers=vh, json={'reason': 'Yanlış konum', 'point_id': 999}).status_code == 404
    rid = client.post(f'{API}/reports', headers=vh, json={'reason': 'Yanlış konum', 'point_id': pid}).json()['report_id']
    assert client.get(url, headers=vh).status_code == 403
    assert client.get(url, headers=mh).json()[0]['reporter_name'] == 'ayse'
    assert client.patch(f'{url}/{rid}', headers=mh, json={'status': 'resolved'}).status_code == 200
    assert client.patch(f'{url}/{rid}', headers=mh, json={'status': 'dismissed'}).status_code == 409
    assert client.get(url, headers=mh).json() == []
    assert len(client.get(f'{url}?status=resolved', headers=mh).json()) == 1


def test_feeding_points(client, make_user):
    _, vh = make_user('ayse')
    _, other = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_manage_feeding_points=True)
    pid = new_point(client, vh)
    point = f'{API}/feeding-points/{pid}'
    assert client.post(f'{point}/claim', headers=vh).status_code == 200
    assert client.post(f'{point}/claim', headers=other).status_code == 409
    assert client.get(f'{API}/feeding-points', headers=vh).json()[0]['claimed_by_me'] is True
    assert client.get(f'{API}/feeding-points', headers=other).json()[0]['claimed_by_me'] is False
    assert client.get(point).json()['exact_latitude'] is None
    near = client.get(f'{API}/feeding-points/nearby?latitude=41.635&longitude=32.337', headers=vh).json()
    assert near[0]['claimed_by_me'] and near[0]['distance_km'] < 2
    assert client.get(f'{API}/feeding-points/nearby?latitude=39&longitude=32').json() == []
    manage = f'{API}/moderation/points'
    assert client.get(manage, headers=vh).status_code == 403
    assert client.post(f'{manage}/{pid}/release', headers=mh).json()['status'] == 'needed'
    assert client.post(f'{point}/claim', headers=other).status_code == 200
    assert client.post(f'{point}/complete', headers=vh, files=photo()).status_code == 403
    assert client.post(f'{point}/complete', headers=other, files=photo()).status_code == 200
    assert client.post(f'{manage}/{pid}/hide', headers=mh).status_code == 200
    assert client.get(f'{API}/feeding-points').json() == []
    assert client.get(manage, headers=mh).json()[0]['status'] == 'hidden'
    assert client.post(f'{manage}/{pid}/restore', headers=mh).json()['status'] == 'fed'


def test_analytics(client, make_user):
    _, vh = make_user('ayse')
    _, ah = make_user('admin', Role.admin)
    new_point(client, vh)
    data = client.get(f'{API}/admin/analytics', headers=ah).json()
    assert data['users'] == 2 and data['feeding_points_by_status']['needed'] == 1
    assert data['users_by_role']['admin'] == 1
    assert client.get(f'{API}/admin/analytics', headers=vh).status_code == 403


def test_refresh_token(client, make_user):
    uid, _ = make_user('ayse')
    url = f'{API}/auth/refresh'
    assert client.post(url, json={'refresh_token': create_token(str(uid), 'refresh')}).status_code == 200
    assert client.post(url, json={'refresh_token': create_token(str(uid))}).status_code == 401


def test_register_and_login(client):
    data = {'full_name': 'Yeni Üye', 'email': 'yeni@example.com', 'password': 'uzun-bir-parola'}
    assert client.post(f'{API}/auth/register', json=data).status_code == 201
    assert client.post(f'{API}/auth/login', json=data).status_code == 200


def test_migration_keeps_existing_tasks(tmp_path):
    engine = create_engine(f'sqlite:///{tmp_path}/eski.db')
    with engine.begin() as c:
        c.execute(text('CREATE TABLE assigned_tasks (id INTEGER PRIMARY KEY, title VARCHAR(150))'))
        c.execute(text("INSERT INTO assigned_tasks VALUES (1, 'Eski görev')"))
    assert len(add_missing_columns(engine)) == 6
    assert add_missing_columns(engine) == []
    with engine.connect() as c:
        assert tuple(c.execute(text('SELECT title, task_type FROM assigned_tasks')).one()) == ('Eski görev', 'other')
    assert 'location_name' in {x['name'] for x in inspect(engine).get_columns('assigned_tasks')}
