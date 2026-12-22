import io
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from app.models.entities import Role

API = '/api/v1'
SOS = {'incident_type': 'injured', 'animal_type': 'cat', 'description': 'Arka ayağı yaralı bir kedi', 'latitude': 41.6351,
       'longitude': 32.3374, 'location_name': 'Merkez Park', 'urgency': 'critical'}
CAMPAIGN = {'title': 'Sahile mama bırak', 'description': 'Kaplara mama koy', 'task_type': 'food', 'location_name': 'Sahil'}


def photo():
    data = io.BytesIO()
    Image.new('RGB', (80, 80), 'green').save(data, 'JPEG')
    return {'file': ('a.jpg', data.getvalue(), 'image/jpeg')}


def inbox(client, headers):
    return client.get(f'{API}/notifications', headers=headers).json()


def add_point(client, headers, need='food'):
    return client.post(f'{API}/feeding-points', headers=headers, json={
        'animal_type': 'cat', 'need_type': need, 'latitude': 41.6, 'longitude': 32.3}).json()['id']


def item(client, headers, key):
    data = client.get(f'{API}/achievements', headers=headers).json()
    return next(a for a in data['achievements'] if a['key'] == key), data


def test_campaign_notifies_everyone_once(client, make_user):
    _, ah = make_user('admin', Role.admin)
    _, vh = make_user('ayse')
    _, new = make_user('yeni', trust=1)
    _, mh = make_user('mod', Role.moderator, can_assign_tasks=True, can_review_tasks=True)
    url = f'{API}/admin/campaigns'
    assert client.post(url, headers=mh, json=CAMPAIGN).status_code == 403
    assert client.post(url, headers=ah, json={**CAMPAIGN, 'task_type': 'x'}).status_code == 422
    cid = client.post(url, headers=ah, json=CAMPAIGN).json()['id']
    assert client.get(f'{API}/campaigns', headers=vh).json() == [] and inbox(client, vh) == []
    assert client.get(f'{API}/campaigns/{cid}', headers=vh).status_code == 404
    assert client.post(f'{API}/campaigns/{cid}/join', headers=vh).status_code == 404
    client.put(f'{url}/{cid}', headers=ah, json={**CAMPAIGN, 'capacity': 1})
    assert client.post(f'{url}/{cid}/publish', headers=ah).json()['notified'] == 3
    assert client.post(f'{url}/{cid}/publish', headers=ah).status_code == 409
    assert client.put(f'{url}/{cid}', headers=ah, json=CAMPAIGN).status_code == 409
    for h in (vh, new, mh):
        note = inbox(client, h)
        assert len(note) == 1 and note[0]['title'] == '🥣 Yeni mama görevi var!' and note[0]['link_id'] == cid
    assert inbox(client, ah) == []
    assert client.post(f'{API}/campaigns/{cid}/join', headers=new).status_code == 403
    tid = client.post(f'{API}/campaigns/{cid}/join', headers=vh).json()['task_id']
    assert client.post(f'{API}/campaigns/{cid}/join', headers=vh).status_code == 409
    assert client.post(f'{API}/campaigns/{cid}/join', headers=mh).status_code == 409
    client.patch(f'{API}/users/me/assigned-tasks/{tid}/submit', headers=vh, json={'completion_note': 'Bıraktım'})
    assert client.patch(f'{API}/moderator/tasks/{tid}/review', headers=mh, json={'approved': True}).status_code == 200
    assert item(client, vh, 'campaigns')[0]['tier'] == 1
    assert client.post(f'{url}/{cid}/close', headers=ah).status_code == 200
    assert client.delete(f'{url}/{cid}', headers=ah).status_code == 409


def test_campaign_capacity_under_concurrency(client, make_user):
    _, ah = make_user('admin', Role.admin)
    users = [make_user(f'u{i}')[1] for i in range(8)]
    cid = client.post(f'{API}/admin/campaigns', headers=ah, json={**CAMPAIGN, 'capacity': 3}).json()['id']
    client.post(f'{API}/admin/campaigns/{cid}/publish', headers=ah)
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda h: client.post(f'{API}/campaigns/{cid}/join', headers=h).status_code, users))
    assert codes.count(201) == 3 and codes.count(409) == 5


def test_expired_campaign_cannot_be_published(client, make_user):
    _, ah = make_user('admin', Role.admin)
    cid = client.post(f'{API}/admin/campaigns', headers=ah, json={**CAMPAIGN, 'due_date': '2020-01-01T00:00:00Z'}).json()['id']
    assert client.post(f'{API}/admin/campaigns/{cid}/publish', headers=ah).status_code == 409
    assert client.delete(f'{API}/admin/campaigns/{cid}', headers=ah).status_code == 200


def test_notifications_read(client, make_user):
    uid, vh = make_user('ayse')
    _, ah = make_user('admin', Role.admin)
    for title in ('Birinci iş', 'İkinci iş'):
        client.post(f'{API}/moderator/tasks', headers=ah, json={'assigned_to': uid, 'title': title, 'description': 'abc', 'location_name': 'Park'})
    summary = lambda: client.get(f'{API}/notifications/summary', headers=vh).json()
    assert summary()['unread'] == 2 and summary()['latest']['message'] == 'İkinci iş'
    nid = inbox(client, vh)[0]['id']
    assert client.post(f'{API}/notifications/{nid}/read', headers=ah).status_code == 404
    client.post(f'{API}/notifications/{nid}/read', headers=vh)
    assert summary()['unread'] == 1
    client.post(f'{API}/notifications/read-all', headers=vh)
    assert summary() == {'unread': 0, 'latest': None}


def test_emergency_flow(client, make_user):
    _, reporter = make_user('ayse')
    _, helper = make_user('can')
    _, late = make_user('ece')
    _, new = make_user('yeni', trust=1)
    _, mh = make_user('mod', Role.moderator, can_review_reports=True)
    assert client.post(f'{API}/emergencies', headers=new, json=SOS).status_code == 403
    r = client.post(f'{API}/emergencies', headers=reporter, json=SOS).json()
    eid, url = r['id'], f"{API}/emergencies/{r['id']}"
    assert r['notified'] == 3 and inbox(client, new) == []
    seen = client.get(f'{API}/emergencies/active', headers=helper).json()[0]
    assert not seen['is_exact'] and seen['latitude'] != SOS['latitude'] and seen['location_name'] is None and seen['reporter_name'] is None
    assert client.get(f'{API}/emergencies/active', headers=new).json() == [] and client.get(url, headers=new).status_code == 403
    assert client.post(f'{url}/respond', headers=reporter).status_code == 409
    assert client.post(f'{url}/respond', headers=helper).status_code == 200
    assert client.post(f'{url}/respond', headers=late).status_code == 409
    detail = client.get(url, headers=helper).json()
    assert detail['is_exact'] and detail['latitude'] == SOS['latitude'] and detail['is_responder']
    assert inbox(client, reporter)[0]['title'] == '🚑 Yardım yolda'
    assert client.post(f'{url}/complete', headers=late, json={'note': 'Çözdüm'}).status_code == 403
    client.post(f'{url}/withdraw', headers=helper)
    assert client.get(url, headers=helper).json()['status'] == 'open'
    assert client.post(f'{url}/respond', headers=late).status_code == 200
    assert client.post(f'{url}/photo', headers=helper, files=photo()).status_code == 403
    assert client.post(f'{url}/photo', headers=reporter, files=photo()).status_code == 200
    assert client.get(f'{url}/photo', headers=helper).status_code == 200 and client.get(f'{url}/photo', headers=new).status_code == 403
    assert client.post(f'{url}/complete', headers=late, json={'note': 'Veterinere götürdüm'}).status_code == 200
    assert client.post(f'{url}/cancel', headers=reporter).status_code == 409
    assert item(client, late, 'rescues')[0]['tier'] == 1 and item(client, reporter, 'alerts')[0]['tier'] == 1
    assert item(client, helper, 'rescues')[0]['tier'] == 0
    assert [h['action'] for h in client.get(url, headers=mh).json()['history']] == ['created', 'responding', 'withdrawn', 'responding', 'resolved']


def test_emergency_management(client, make_user):
    _, reporter = make_user('ayse')
    helper, _ = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_review_reports=True, can_assign_tasks=True)
    eid = client.post(f'{API}/emergencies', headers=reporter, json=SOS).json()['id']
    url = f'{API}/emergencies/{eid}'
    assert client.get(f'{API}/emergencies/management', headers=reporter).status_code == 403
    assert client.patch(f'{url}/status', headers=mh, json={'status': 'in_progress'}).status_code == 409
    assert client.post(f'{url}/assign', headers=mh, json={'volunteer_id': helper}).status_code == 200
    assert client.patch(f'{url}/status', headers=mh, json={'status': 'cancelled', 'note': 'Asılsız'}).status_code == 200
    assert client.post(f'{url}/assign', headers=mh, json={'volunteer_id': helper}).status_code == 409
    for _ in range(4):
        assert client.post(f'{API}/emergencies', headers=reporter, json=SOS).status_code == 201
    assert client.post(f'{API}/emergencies', headers=reporter, json=SOS).status_code == 429


def test_nests(client, make_user):
    _, owner = make_user('ayse')
    _, vh = make_user('can')
    _, mh = make_user('mod', Role.moderator, can_manage_feeding_points=True)
    pid = add_point(client, owner)
    url = f'{API}/feeding-points/{pid}/nests'
    assert client.post(url, files=photo()).status_code == 401
    assert client.post(url, headers=vh, files=photo()).json()['new_badges'][0] == 'Yuva Mimarı I'
    assert client.post(url, headers=vh, files=photo()).status_code == 409
    assert client.get(f'{API}/feeding-points').json()[0]['nest_count'] == 1
    assert client.get(url).json()[0]['can_remove'] is False
    assert inbox(client, owner)[0]['title'] == '🏠 Noktana yuva kondu'
    nid = client.get(url, headers=vh).json()[0]['id']
    assert client.post(f'{API}/nests/{nid}/remove', headers=owner).status_code == 403
    assert client.post(f'{API}/nests/{nid}/remove', headers=mh).status_code == 200
    assert client.get(url).json() == []


def test_completing_nest_point_adds_nest(client, make_user):
    _, vh = make_user('ayse')
    pid = add_point(client, make_user('can')[1], 'nest')
    client.post(f'{API}/feeding-points/{pid}/claim', headers=vh)
    badges = client.post(f'{API}/feeding-points/{pid}/complete', headers=vh, files=photo()).json()['new_badges']
    assert 'Besleme Ustası I' in badges and 'Yuva Mimarı I' in badges
    assert item(client, vh, 'food')[0]['progress'] == 0
    assert client.get(f'{API}/feeding-points/{pid}').json()['nest_count'] == 1


def test_achievements_progress_and_leaderboard(client, make_user):
    _, vh = make_user('ayse')
    _, other = make_user('can')
    for _ in range(3):
        add_point(client, vh)
    explorer, data = item(client, vh, 'points')
    assert (explorer['tier'], explorer['progress'], explorer['target'], data['stars'], data['position']) == (2, 3, 10, 15, 1)
    before = len(inbox(client, vh))
    client.get(f'{API}/achievements', headers=vh)
    assert len(inbox(client, vh)) == before == 2
    assert item(client, other, 'points')[1]['position'] == 2
    assert client.get(f'{API}/users/me/profile', headers=vh).json()['badges'][0]['tier'] == 2
    board = client.get(f'{API}/leaderboard', headers=other).json()
    assert board[0]['full_name'] == 'ayse' and board[1]['is_me']
    assert client.get(f'{API}/leaderboard').status_code == 401
