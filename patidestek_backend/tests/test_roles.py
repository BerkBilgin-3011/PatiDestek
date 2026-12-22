"""Hangi rol neye erişebilir: her API ucu tek tek denenir."""
import pytest

from app.main import app
from app.models.entities import Role

API = '/api/v1'
PERMISSIONS = ('can_view_users', 'can_assign_tasks', 'can_review_tasks', 'can_manage_levels', 'can_manage_users',
               'can_manage_feeding_points', 'can_review_reports')
ADMIN, SUPER = 'admin', 'super_admin'

# Yönetim uçları: (yöntem, yol) -> yeterli olan izinler veya en düşük rol
STAFF = {
    ('GET', '/moderator/users'): ('can_view_users', 'can_manage_levels', 'can_manage_users'),
    ('GET', '/moderator/users/{user_id}'): ('can_view_users', 'can_manage_levels', 'can_manage_users'),
    ('PATCH', '/moderator/users/{user_id}/level'): ('can_manage_levels',),
    ('PATCH', '/admin/users/{user_id}/active'): ('can_manage_users',),
    ('PATCH', '/admin/users/{user_id}/trust'): ('can_manage_users',),
    ('POST', '/admin/users/{user_id}/verify'): ('can_manage_users',),
    ('GET', '/moderator/volunteers'): ('can_assign_tasks',),
    ('POST', '/moderator/tasks'): ('can_assign_tasks',),
    ('GET', '/moderator/tasks'): ('can_assign_tasks', 'can_review_tasks'),
    ('PATCH', '/moderator/tasks/{task_id}/review'): ('can_review_tasks',),
    ('GET', '/moderation/reports'): ('can_review_reports',),
    ('PATCH', '/moderation/reports/{report_id}'): ('can_review_reports',),
    ('GET', '/moderation/support'): ('can_review_reports',),
    ('POST', '/moderation/support/{request_id}/reply'): ('can_review_reports',),
    ('GET', '/emergencies/management'): ('can_review_reports',),
    ('POST', '/emergencies/{emergency_id}/assign'): ('can_assign_tasks',),
    ('PATCH', '/emergencies/{emergency_id}/status'): ('can_review_reports',),
    ('GET', '/moderation/points'): ('can_manage_feeding_points',),
    ('POST', '/moderation/points/{point_id}/hide'): ('can_manage_feeding_points',),
    ('POST', '/moderation/points/{point_id}/restore'): ('can_manage_feeding_points',),
    ('POST', '/moderation/points/{point_id}/release'): ('can_manage_feeding_points',),
    ('GET', '/admin/analytics'): ADMIN,
    ('GET', '/admin/stats'): ADMIN,
    ('POST', '/admin/faq'): ADMIN,
    ('GET', '/admin/campaigns'): ADMIN,
    ('POST', '/admin/campaigns'): ADMIN,
    ('PUT', '/admin/campaigns/{campaign_id}'): ADMIN,
    ('POST', '/admin/campaigns/{campaign_id}/publish'): ADMIN,
    ('POST', '/admin/campaigns/{campaign_id}/close'): ADMIN,
    ('DELETE', '/admin/campaigns/{campaign_id}'): ADMIN,
    ('PATCH', '/admin/users/{user_id}/role'): SUPER,
    ('GET', '/super-admin/moderators'): SUPER,
    ('PUT', '/super-admin/moderators/{moderator_id}/permissions'): SUPER,
}
# Oturum açmadan kullanılabilenler
PUBLIC = {
    ('POST', '/auth/register'), ('POST', '/auth/request-verification'), ('POST', '/auth/verify-email'),
    ('POST', '/auth/request-password-reset'), ('POST', '/auth/reset-password'),
    ('POST', '/auth/login'), ('POST', '/auth/refresh'), ('GET', '/feeding-points'), ('GET', '/feeding-points/nearby'),
    ('GET', '/feeding-points/{point_id}'), ('GET', '/feeding-points/{point_id}/nests'), ('GET', '/leaderboard'),
}


def all_routes():
    paths = app.openapi()['paths']
    return {(method.upper(), path.removeprefix(API)) for path, item in paths.items() if path.startswith(API)
            for method in item}


def allowed(client, method, path, headers):
    """Olmayan kayıt ve boş gövde gönderilir; yetki geçilirse yanıt 401/403 dışında bir şeydir."""
    for name in ('user_id', 'moderator_id', 'task_id', 'report_id', 'emergency_id', 'point_id', 'campaign_id', 'nest_id', 'notification_id', 'request_id'):
        path = path.replace('{%s}' % name, '99999')
    return client.request(method, API + path, headers=headers).status_code not in (401, 403)


def test_every_management_route_is_listed():
    management = {r for r in all_routes() if r[1].startswith(('/admin', '/moderator', '/moderation', '/super-admin'))}
    assert management <= set(STAFF)
    assert set(STAFF) | PUBLIC <= all_routes()


def test_signed_out_visitor_only_reaches_public_routes(client):
    reachable = {r for r in all_routes() if allowed(client, *r, headers={})}
    assert reachable - {('POST', '/auth/refresh')} <= PUBLIC


@pytest.mark.parametrize('role', [Role.volunteer, Role.admin, Role.super_admin])
def test_role_matrix(client, make_user, role):
    _, headers = make_user('kisi', role)
    level = {Role.volunteer: set(), Role.admin: {ADMIN}, Role.super_admin: {ADMIN, SUPER}}[role]
    for (method, path), rule in STAFF.items():
        expected = rule in level if isinstance(rule, str) else role != Role.volunteer
        assert allowed(client, method, path, headers) == expected, (role, method, path)


@pytest.mark.parametrize('permission', PERMISSIONS)
def test_moderator_only_gets_the_given_permission(client, make_user, permission):
    _, headers = make_user('mod', Role.moderator, **{permission: True})
    for (method, path), rule in STAFF.items():
        expected = not isinstance(rule, str) and permission in rule
        assert allowed(client, method, path, headers) == expected, (permission, method, path)


def test_new_moderator_sees_registered_users_but_cannot_change_them(client, make_user):
    client.post(f'{API}/auth/register', json={'full_name': 'Yeni Üye', 'email': 'yeni@example.com', 'password': 'uzun-bir-parola'})
    _, sh = make_user('boss', Role.super_admin)
    mod, mh = make_user('ayse')
    users = lambda: client.get(f'{API}/moderator/users', headers=mh)
    mine = lambda: client.get(f'{API}/users/me/permissions', headers=mh).json()
    assert users().status_code == 403
    client.patch(f'{API}/admin/users/{mod}/role', headers=sh, json={'role': 'moderator'})
    assert mine()['role'] == 'moderator' and [k for k, v in mine()['permissions'].items() if v] == ['can_view_users']
    new = next(u for u in users().json() if u['email'] == 'yeni@example.com')
    assert new['is_verified'] is False and new['created_at']
    for method, path, body in (('PATCH', 'trust', {'trust_level': 4}), ('PATCH', 'active', {'is_active': False}),
                               ('PATCH', 'role', {'role': 'admin'}), ('POST', 'verify', None)):
        assert client.request(method, f"{API}/admin/users/{new['id']}/{path}", headers=mh, json=body).status_code == 403
    assert client.get(f'{API}/notifications', headers=mh).json()
    client.patch(f'{API}/admin/users/{mod}/role', headers=sh, json={'role': 'volunteer'})
    assert users().status_code == 403 and not any(mine()['permissions'].values())


def test_moderator_without_saved_permissions_and_closed_list(client, make_user):
    mod, mh = make_user('mod', Role.moderator)
    _, sh = make_user('boss', Role.super_admin)
    url = f'{API}/super-admin/moderators/{mod}/permissions'
    assert client.get(f'{API}/moderator/users', headers=mh).status_code == 200
    assert client.get(f'{API}/super-admin/moderators', headers=sh).json()[0]['permissions']['can_view_users'] is True
    client.put(url, headers=sh, json={'can_review_reports': True})
    assert client.get(f'{API}/moderator/users', headers=mh).status_code == 403
    saved = client.put(url, headers=sh, json={'can_manage_users': True}).json()['permissions']
    assert saved['can_view_users'] and client.get(f'{API}/moderator/users', headers=mh).status_code == 200


def test_registration_to_first_point(client, make_user):
    data = {'full_name': 'Yeni Üye', 'email': 'yeni@example.com', 'password': 'uzun-bir-parola'}
    user = client.post(f'{API}/auth/register', json=data).json()
    assert client.post(f'{API}/auth/register', json=data).status_code == 409
    headers = {'Authorization': 'Bearer ' + client.post(f'{API}/auth/login', json=data).json()['access_token']}
    point = {'animal_type': 'cat', 'need_type': 'food', 'latitude': 41.6, 'longitude': 32.3}
    add = lambda: client.post(f'{API}/feeding-points', headers=headers, json=point).status_code
    assert add() == 403
    code = client.post(f'{API}/auth/request-verification', json={'email': data['email']}).json()['development_code']
    assert client.post(f'{API}/auth/verify-email', json={'email': data['email'], 'code': code}).status_code == 200
    assert add() == 201
    assert user['role'] == 'volunteer' and user['trust_level'] == 1


def test_staff_can_approve_account_by_hand(client, make_user):
    new = client.post(f'{API}/auth/register', json={'full_name': 'Yeni', 'email': 'y@example.com', 'password': 'uzun-bir-parola'}).json()['id']
    _, mh = make_user('mod', Role.moderator, can_manage_users=True)
    url = f'{API}/admin/users/{new}/verify'
    assert client.post(url, headers=mh).json()['trust_level'] == 2
    assert client.post(url, headers=mh).status_code == 409


def test_only_point_managers_touch_other_peoples_points(client, make_user):
    _, vh = make_user('ayse')
    pid = client.post(f'{API}/feeding-points', headers=vh, json={'animal_type': 'cat', 'need_type': 'food', 'latitude': 41.6, 'longitude': 32.3}).json()['id']
    photo = lambda h: client.post(f'{API}/feeding-points/{pid}/photo', headers=h, files={'file': ('a.jpg', b'x', 'image/jpeg')}).status_code
    assert photo(make_user('mod', Role.moderator)[1]) == 403
    assert photo(make_user('mod2', Role.moderator, can_manage_feeding_points=True)[1]) != 403
