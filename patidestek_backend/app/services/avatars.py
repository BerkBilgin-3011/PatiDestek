"""Profil resimleri. Özel resimleri yalnızca belirtilen rol ve üstü kullanabilir."""
from app.models.entities import Role, User

RANK = {Role.volunteer: 0, Role.moderator: 1, Role.admin: 2, Role.super_admin: 3}
GROUPS = [
    ('Hayvan Dostlarımız', Role.volunteer, {
        'tekir': 'Tekir', 'van': 'Van Kedisi', 'smokin': 'Smokin Kedi', 'kupeli': 'Küpeli Dost', 'kangal': 'Kangal', 'golden': 'Golden',
        'tavsan': 'Tavşan', 'kirpi': 'Kirpi', 'kaplumbaga': 'Kaplumbağa', 'serce': 'Serçe', 'tilki': 'Tilki', 'sincap': 'Sincap'}),
    ('Moderatörlere Özel', Role.moderator, {'baykus': 'Bilge Baykuş', 'kurt': 'Kurt', 'aslan': 'Aslan'}),
    ('Yöneticilere Özel', Role.admin, {'anka': 'Anka Kuşu', 'ejderha': 'Ejderha', 'grifon': 'Grifon', 'tulpar': 'Tulpar'}),
    ('Süper Yöneticiye Özel', Role.super_admin, {'gece_ejderhasi': 'Gece Ejderhası', 'buz_ankasi': 'Buz Ankası'}),
]
REQUIRED = {key: role for _, role, items in GROUPS for key in items}
DEFAULTS = list(GROUPS[0][2])


def can_use(role: Role, key: str) -> bool:
    return key in REQUIRED and RANK[role] >= RANK[REQUIRED[key]]


def avatar_for(user_id: int, role: Role, chosen: str | None) -> str:
    """Seçim yoksa veya rol artık yetmiyorsa kişiye hep aynı hayvan verilir."""
    return chosen if chosen and can_use(role, chosen) else DEFAULTS[user_id % len(DEFAULTS)]


def catalog(user: User) -> list[dict]:
    return [{'title': title, 'locked': RANK[user.role] < RANK[role],
             'avatars': [{'key': key, 'name': name} for key, name in items.items()]} for title, role, items in GROUPS]
