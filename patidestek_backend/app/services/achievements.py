"""Başarımlar: her birinin beş kademesi vardır. Kazanılan kademe kalıcıdır."""
from dataclasses import dataclass

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import AnimalType, FeedingLog, FeedingPoint, NeedType, PointStatus
from app.models.extra import AssignedTask, EmergencyReport, Nest, UserBadge
from app.services.notify import notify

ROMAN = ('I', 'II', 'III', 'IV', 'V')
TIER_STARS = (5, 10, 15, 25, 40)
RANKS = [(0, 'Minik Pati'), (50, 'Çevik Pati'), (120, 'Cesur Pati'), (250, 'Altın Pati'), (500, 'Efsane Pati')]
CATEGORIES = [('feeding', 'Besleyici'), ('explorer', 'Kaşif'), ('builder', 'Yuvacı'), ('mission', 'Görevci'), ('guardian', 'Koruyucu')]


@dataclass(frozen=True)
class Achievement:
    key: str
    category: str
    title: str
    icon: str
    description: str
    tiers: tuple[int, int, int, int, int]
    codes: tuple[str, ...] | None = None

    def code(self, tier: int) -> str:
        return self.codes[tier - 1] if self.codes else f'{self.key}_{tier}'


ACHIEVEMENTS = [
    Achievement('feedings', 'feeding', 'Besleme Ustası', '🐾', 'Başkalarının noktalarını tamamla', (1, 5, 10, 25, 50),
                ('first_feeding', 'five_feedings', 'ten_feedings', 'twentyfive_feedings', 'fifty_feedings')),
    Achievement('food', 'feeding', 'Mama Kahramanı', '🥣', 'Mama ihtiyacı olan noktaları tamamla', (1, 5, 10, 25, 50)),
    Achievement('water', 'feeding', 'Su Elçisi', '💧', 'Su ihtiyacı olan noktaları tamamla', (1, 5, 10, 25, 50)),
    Achievement('days', 'feeding', 'Düzenli Dost', '📅', 'Farklı günlerde noktaları tamamla', (2, 5, 10, 20, 40)),
    Achievement('points', 'explorer', 'Mahalle Kâşifi', '🧭', 'Haritaya nokta ekle', (1, 3, 10, 25, 50)),
    Achievement('cats', 'explorer', 'Kedi Dostu', '🐱', 'Kediler için noktaları tamamla', (1, 5, 10, 25, 50)),
    Achievement('dogs', 'explorer', 'Köpek Dostu', '🐶', 'Köpekler için noktaları tamamla', (1, 5, 10, 25, 50)),
    Achievement('nests', 'builder', 'Yuva Mimarı', '🏠', 'Başkalarının noktalarına yuva koy', (1, 3, 5, 10, 20)),
    Achievement('winter', 'builder', 'Kış Bekçisi', '❄️', 'Kasım-mart arasında yuva koy', (1, 3, 5, 10, 20)),
    Achievement('tasks', 'mission', 'Görev Ustası', '📋', 'Ekibin verdiği görevleri onaylat', (1, 5, 10, 25, 50)),
    Achievement('campaigns', 'mission', 'Birlik Ruhu', '🤝', 'Herkese açık görevleri onaylat', (1, 3, 5, 10, 20)),
    Achievement('urgent', 'mission', 'Hızlı Pati', '⚡', 'Yüksek öncelikli veya acil görevleri onaylat', (1, 3, 5, 10, 20)),
    Achievement('rescues', 'guardian', 'Can Dostu', '🚑', 'Üstlendiğin acil çağrıları çöz', (1, 3, 5, 10, 20)),
    Achievement('alerts', 'guardian', 'Sokağın Gözü', '👁️', 'Bildirdiğin acil durumlar çözülsün', (1, 3, 5, 10, 20)),
]
BY_CODE = {item.code(tier): (item, tier) for item in ACHIEVEMENTS for tier in range(1, 6)}


def _metrics(db: Session, user_id: int) -> dict[str, int]:
    # Kişinin kendi eklediği noktada yaptığı işler rozet kazandırmaz.
    feedings = db.query(FeedingPoint.need_type, FeedingPoint.animal_type, FeedingLog.created_at).join(
        FeedingLog, FeedingLog.point_id == FeedingPoint.id).filter(
        FeedingLog.volunteer_id == user_id, FeedingPoint.creator_id != user_id).all()
    nests = [row[0] for row in db.query(Nest.created_at).join(FeedingPoint, FeedingPoint.id == Nest.point_id).filter(
        Nest.user_id == user_id, Nest.is_active.is_(True), FeedingPoint.creator_id != user_id)]
    tasks = db.query(AssignedTask.priority, AssignedTask.campaign_id).filter(
        AssignedTask.assigned_to == user_id, AssignedTask.status == 'approved').all()
    emergencies = db.query(func.count(EmergencyReport.id)).filter(EmergencyReport.status == 'resolved')
    return {
        'feedings': len(feedings),
        'food': sum(f.need_type in (NeedType.food, NeedType.both) for f in feedings),
        'water': sum(f.need_type in (NeedType.water, NeedType.both) for f in feedings),
        'days': len({f.created_at.date() for f in feedings}),
        'cats': sum(f.animal_type in (AnimalType.cat, AnimalType.mixed) for f in feedings),
        'dogs': sum(f.animal_type in (AnimalType.dog, AnimalType.mixed) for f in feedings),
        'points': db.query(FeedingPoint).filter(
            FeedingPoint.creator_id == user_id, FeedingPoint.status != PointStatus.expired).count(),
        'nests': len(nests),
        'winter': sum(created.month in (11, 12, 1, 2, 3) for created in nests),
        'tasks': len(tasks),
        'campaigns': sum(t.campaign_id is not None for t in tasks),
        'urgent': sum(t.priority in ('high', 'urgent') for t in tasks),
        'rescues': emergencies.filter(EmergencyReport.assigned_to == user_id).scalar(),
        'alerts': emergencies.filter(EmergencyReport.user_id == user_id).scalar(),
    }


def _earned(db: Session, user_id: int) -> dict[str, UserBadge]:
    rows = db.query(UserBadge).filter(UserBadge.user_id == user_id).order_by(UserBadge.id.desc())
    return {badge.code: badge for badge in rows if badge.code in BY_CODE}


def sync_achievements(db: Session, user_id: int, background=None) -> list[str]:
    """Hak edilen kademeleri kaydeder ve bildirir (commit çağırana aittir)."""
    db.flush()
    metrics, earned, new = _metrics(db, user_id), _earned(db, user_id), []
    for item in ACHIEVEMENTS:
        for tier, target in enumerate(item.tiers, start=1):
            if metrics[item.key] >= target and item.code(tier) not in earned:
                title = f'{item.title} {ROMAN[tier - 1]}'
                db.add(UserBadge(user_id=user_id, code=item.code(tier), title=title))
                notify(db, [user_id], 'Yeni rozet kazandın!', f'{item.icon} {title} rozeti profiline eklendi.',
                       'reward', 'rewards', background=background)
                new.append(title)
    db.flush()
    return new


def _stars(codes) -> int:
    return sum(TIER_STARS[BY_CODE[code][1] - 1] for code in set(codes) if code in BY_CODE)


def stars_by_user(db: Session) -> dict[int, int]:
    codes: dict[int, set[str]] = {}
    for user_id, code in db.query(UserBadge.user_id, UserBadge.code):
        codes.setdefault(user_id, set()).add(code)
    return {user_id: _stars(items) for user_id, items in codes.items()}


def rank_for(stars: int) -> dict:
    index = max(i for i, (minimum, _) in enumerate(RANKS) if stars >= minimum)
    following = RANKS[index + 1] if index + 1 < len(RANKS) else None
    return {'name': RANKS[index][1], 'level': index + 1, 'min_stars': RANKS[index][0],
            'next_name': following[1] if following else None, 'next_stars': following[0] if following else None}


def showcase(db: Session, user_id: int) -> list[dict]:
    """Profil vitrini: her başarımın kazanılan en yüksek kademesi."""
    earned, result = _earned(db, user_id), []
    for item in ACHIEVEMENTS:
        tier = max((t for t in range(1, 6) if item.code(t) in earned), default=0)
        if tier:
            result.append({'code': item.code(tier), 'title': item.title, 'icon': item.icon, 'tier': tier,
                           'earned_at': earned[item.code(tier)].created_at})
    return sorted(result, key=lambda x: -x['tier'])


def overview(db: Session, user_id: int) -> dict:
    metrics, earned = _metrics(db, user_id), _earned(db, user_id)
    items = []
    for item in ACHIEVEMENTS:
        tier = max((t for t in range(1, 6) if item.code(t) in earned), default=0)
        items.append({
            'key': item.key, 'category': item.category, 'title': item.title, 'icon': item.icon,
            'description': item.description, 'tier': tier, 'progress': metrics[item.key],
            'target': item.tiers[min(tier, 4)], 'reward': TIER_STARS[min(tier, 4)], 'completed': tier == 5,
            'tiers': [{'tier': t, 'target': item.tiers[t - 1], 'stars': TIER_STARS[t - 1],
                       'earned_at': earned[item.code(t)].created_at if item.code(t) in earned else None} for t in range(1, 6)],
        })
    return {
        'stars': _stars(earned),
        'max_stars': len(ACHIEVEMENTS) * sum(TIER_STARS),
        'rank': rank_for(_stars(earned)),
        'badge_count': len(earned),
        'badge_total': len(BY_CODE),
        'categories': [{'key': key, 'title': title} for key, title in CATEGORIES],
        'achievements': items,
    }
