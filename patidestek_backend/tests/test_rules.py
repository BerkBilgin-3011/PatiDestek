"""Ödül kuralları, nokta sahibinin işlemleri, hesap silme ve destek."""
from datetime import timedelta

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.entities import FeedingLog, Role, User
from tests.test_community import API, CAMPAIGN, SOS, add_point, inbox, item, photo

POINT = {'animal_type': 'dog', 'need_type': 'water'}


def finish(client, headers, pid):
    assert client.post(f'{API}/feeding-points/{pid}/claim', headers=headers).status_code == 200
    return client.post(f'{API}/feeding-points/{pid}/complete', headers=headers, files=photo()).json()


def profile(client, headers):
    return client.get(f'{API}/users/me/profile', headers=headers).json()


def test_own_point_gives_no_reward_but_others_do(client, make_user):
    _, ah = make_user('ayse')
    _, bh = make_user('can')
    own = finish(client, ah, add_point(client, ah))
    assert (own['points_awarded'], own['total_points'], own['completed_feedings'], own['new_badges']) == (0, 0, 1, [])
    assert [b['code'] for b in profile(client, ah)['badges']] == ['points_1'] and profile(client, ah)['points'] == 0
    assert not any('Puan' in n['title'] for n in inbox(client, ah))
    other = finish(client, ah, add_point(client, bh))
    assert (other['points_awarded'], other['total_points']) == (10, 10) and 'Besleme Ustası I' in other['new_badges']
    assert item(client, ah, 'feedings')[0]['progress'] == 1


def test_own_nest_gives_no_badge(client, make_user):
    _, ah = make_user('ayse')
    pid = add_point(client, ah)
    assert client.post(f'{API}/feeding-points/{pid}/nests', headers=ah, files=photo()).json()['new_badges'] == []
    finish(client, ah, add_point(client, ah, 'nest'))
    assert item(client, ah, 'nests')[0]['progress'] == 0


def test_given_task_earns_badge_and_nobody_approves_own_task(client, make_user):
    uid, vh = make_user('ayse')
    _, ah = make_user('admin', Role.admin)
    _, sh = make_user('boss', Role.super_admin)
    cid = client.post(f'{API}/admin/campaigns', headers=ah, json=CAMPAIGN).json()['id']
    client.post(f'{API}/admin/campaigns/{cid}/publish', headers=ah)
    review = lambda tid, h: client.patch(f'{API}/moderator/tasks/{tid}/review', headers=h, json={'approved': True}).status_code
    for headers, reviewer in ((vh, ah), (ah, sh)):
        client.post(f'{API}/campaigns/{cid}/join', headers=headers)
        tid = client.get(f'{API}/users/me/assigned-tasks', headers=headers).json()[0]['id']
        client.patch(f'{API}/users/me/assigned-tasks/{tid}/submit', headers=headers, json={'completion_note': 'Bitti'})
        assert review(tid, headers) == 403
        assert review(tid, reviewer) == 200
    assert {'tasks_1', 'campaigns_1'} <= {b['code'] for b in profile(client, vh)['badges']}


def test_owner_edits_and_removes_point(client, make_user):
    _, ah = make_user('ayse')
    _, bh = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_manage_feeding_points=True)
    pid = add_point(client, ah)
    url = f'{API}/feeding-points/{pid}'
    edit = lambda h, **extra: client.patch(url, headers=h, json={**POINT, 'description': 'Yeni', **extra}).status_code
    assert edit(bh) == edit(mh) == 403
    assert edit(ah, latitude=41.7) == 422 and edit(ah, latitude=41.7, longitude=32.4) == 200
    now = client.get(url, headers=ah).json()
    assert (now['animal_type'], now['description'], now['exact_latitude'], now['is_mine']) == ('dog', 'Yeni', 41.7, True)
    assert client.get(url, headers=bh).json()['is_mine'] is False
    client.post(url + '/claim', headers=bh)
    assert edit(ah) == 409 and client.delete(url, headers=ah).status_code == 409
    client.post(url + '/unclaim', headers=bh)
    assert client.delete(url, headers=bh).status_code == 403 and client.delete(url, headers=ah).status_code == 200
    assert client.get(url, headers=ah).status_code == 404 and client.get(f'{API}/feeding-points').json() == []
    assert client.post(url + '/claim', headers=bh).status_code == 409
    assert client.get(url + '/nests').status_code == 404
    assert item(client, ah, 'points')[0]['progress'] == 0


def test_fed_point_reopens_after_a_while(client, make_user):
    _, ah = make_user('ayse')
    _, bh = make_user('can')
    pid = add_point(client, ah)
    url = f'{API}/feeding-points/{pid}'
    reopen = lambda i=pid: client.post(f'{API}/feeding-points/{i}/reopen', headers=bh).status_code
    assert reopen() == 409
    finish(client, bh, pid)
    assert reopen() == 409 and client.get(url, headers=ah).json()['can_reopen'] is False
    nest = add_point(client, ah, 'nest')
    finish(client, bh, nest)
    with SessionLocal() as db:
        for log in db.query(FeedingLog):
            log.created_at -= timedelta(hours=13)
        db.commit()
    assert reopen(nest) == 409
    assert client.get(url, headers=ah).json()['can_reopen'] is True and client.get(url).json()['can_reopen'] is False
    assert reopen() == 200 and client.get(url).json()['status'] == 'needed'
    assert finish(client, bh, pid)['total_points'] == 30


def set_password(uid, password):
    with SessionLocal() as db:
        db.get(User, uid).password_hash = hash_password(password)
        db.commit()


def test_name_and_password_change(client, make_user):
    uid, h = make_user('ayse')
    set_password(uid, 'eski-parola-1')
    assert client.patch(f'{API}/users/me', headers=h, json={'full_name': '  '}).status_code == 422
    assert client.patch(f'{API}/users/me', headers=h, json={'full_name': ' Ayşe Kaya '}).json()['full_name'] == 'Ayşe Kaya'
    assert client.get(f'{API}/users/me/permissions', headers=h).json()['full_name'] == 'Ayşe Kaya'
    change = lambda old, new: client.post(f'{API}/users/me/password', headers=h, json={'current_password': old, 'new_password': new})
    assert change('yanlis', 'yeni-parola-1').status_code == 400
    assert change('eski-parola-1', 'eski-parola-1').status_code == 400
    session = change('eski-parola-1', 'yeni-parola-1').json()
    assert client.get(f'{API}/users/me', headers=h).status_code == 401
    assert client.get(f'{API}/users/me', headers={'Authorization': f"Bearer {session['access_token']}"}).status_code == 200
    assert client.post(f'{API}/auth/refresh', json={'refresh_token': session['refresh_token']}).status_code == 200


def test_delete_account(client, make_user):
    uid, h = make_user('ayse')
    _, bh = make_user('can')
    boss, sh = make_user('boss', Role.super_admin)
    set_password(uid, 'eski-parola-1')
    set_password(boss, 'eski-parola-1')
    mine, claimed = add_point(client, h), add_point(client, bh)
    client.post(f'{API}/feeding-points/{claimed}/claim', headers=h)
    sos = client.post(f'{API}/emergencies', headers=bh, json=SOS).json()['id']
    client.post(f'{API}/emergencies/{sos}/respond', headers=h)
    client.post(f'{API}/support/requests', headers=h, json={'message': 'Bir sorum olacaktı'})
    delete = lambda head, pw='eski-parola-1': client.post(f'{API}/users/me/delete', headers=head, json={'password': pw}).status_code
    assert delete(sh) == 409 and delete(h, 'yanlis') == 400 and delete(h) == 200
    assert client.get(f'{API}/users/me', headers=h).status_code == 401
    assert client.post(f'{API}/auth/login', json={'email': 'ayse@example.com', 'password': 'eski-parola-1'}).status_code == 401
    assert client.get(f'{API}/feeding-points/{claimed}').json()['status'] == 'needed'
    assert client.get(f'{API}/feeding-points/{mine}').status_code == 200
    assert client.get(f'{API}/emergencies/{sos}', headers=bh).json()['status'] == 'open'
    users = client.get(f'{API}/moderator/users', headers=sh)
    assert 'ayse' not in users.text and len(users.json()) == 2
    assert client.get(f'{API}/moderator/users/{uid}', headers=sh).status_code == 404
    for path, body in (('active', {'is_active': True}), ('role', {'role': 'admin'}), ('trust', {'trust_level': 4})):
        assert client.patch(f'{API}/admin/users/{uid}/{path}', headers=sh, json=body).status_code == 404
    assert client.get(f'{API}/moderation/support', headers=sh).json() == []
    assert client.post(f'{API}/auth/register', json={'full_name': 'Ayşe', 'email': 'ayse@example.com', 'password': 'uzun-parola-1'}).status_code == 201


def test_support(client, make_user):
    _, h = make_user('ayse')
    _, other = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_review_reports=True)
    ask = lambda text: client.post(f'{API}/support/chat', headers=h, json={'message': text}).json()
    assert 'puan ve rozet kazandırmaz' in ask('rozetleri nasıl kazanıyorum')['answer']
    assert ask('bugün hava nasıl')['needs_human'] is True
    assert len(client.get(f'{API}/support/faq', headers=h).json()) >= 12
    send = lambda: client.post(f'{API}/support/requests', headers=h, json={'message': 'Hesabımı onaylar mısınız?'})
    rid = send().json()['id']
    assert inbox(client, mh)[0]['link_type'] == 'support_admin'
    assert client.get(f'{API}/support/requests/mine', headers=other).json() == []
    reply = lambda: client.post(f'{API}/moderation/support/{rid}/reply', headers=mh, json={'reply': 'Onayladık.'}).status_code
    assert client.get(f'{API}/moderation/support', headers=mh).json()[0]['user_name'] == 'ayse'
    assert reply() == 200 and reply() == 409
    assert client.get(f'{API}/support/requests/mine', headers=h).json()[0]['reply'] == 'Onayladık.'
    assert inbox(client, h)[0]['title'] == '💬 Destek ekibi yanıtladı'
    assert [send().status_code for _ in range(6)] == [201] * 5 + [429]
