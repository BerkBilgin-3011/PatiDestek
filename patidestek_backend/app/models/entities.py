from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import enum

def utcnow(): return datetime.now(timezone.utc)

class Role(str, enum.Enum):
    volunteer='volunteer'; moderator='moderator'; admin='admin'; super_admin='super_admin'
class TrustLevel(int, enum.Enum):
    L1=1; L2=2; L3=3; L4=4
class PointStatus(str, enum.Enum):
    needed='needed'; claimed='claimed'; fed='fed'; hidden='hidden'; expired='expired'
class AnimalType(str, enum.Enum):
    cat='cat'; dog='dog'; mixed='mixed'
class NeedType(str, enum.Enum):
    food='food'; water='water'; both='both'; nest='nest'

class User(Base):
    __tablename__='users'
    id: Mapped[int]=mapped_column(primary_key=True)
    full_name: Mapped[str]=mapped_column(String(100))
    email: Mapped[str]=mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str]=mapped_column(String(255))
    is_verified: Mapped[bool]=mapped_column(Boolean, default=False)
    role: Mapped[Role]=mapped_column(SAEnum(Role), default=Role.volunteer)
    trust_level: Mapped[int]=mapped_column(Integer, default=1)
    is_active: Mapped[bool]=mapped_column(Boolean, default=True)
    avatar: Mapped[str|None]=mapped_column(String(30), nullable=True)
    # Artırıldığında kişinin eski oturumlarının tümü geçersiz olur.
    session_version: Mapped[int]=mapped_column(Integer, default=0, server_default='0')
    deleted_at: Mapped[datetime|None]=mapped_column(DateTime(timezone=True), nullable=True)
    violation_count: Mapped[int]=mapped_column(Integer, default=0)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow)
    points: Mapped[list['FeedingPoint']] = relationship(
    back_populates='creator',
    foreign_keys='FeedingPoint.creator_id'
)

class FeedingPoint(Base):
    __tablename__='feeding_points'
    id: Mapped[int]=mapped_column(primary_key=True)
    creator_id: Mapped[int]=mapped_column(ForeignKey('users.id'), index=True)
    animal_type: Mapped[AnimalType]=mapped_column(SAEnum(AnimalType))
    need_type: Mapped[NeedType]=mapped_column(SAEnum(NeedType))
    latitude: Mapped[float]=mapped_column(Float)
    longitude: Mapped[float]=mapped_column(Float)
    description: Mapped[str|None]=mapped_column(String(500), nullable=True)
    photo_path: Mapped[str|None]=mapped_column(String(500), nullable=True)
    status: Mapped[PointStatus]=mapped_column(SAEnum(PointStatus), default=PointStatus.needed, index=True)
    claimed_by: Mapped[int|None]=mapped_column(ForeignKey('users.id'), nullable=True)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    creator: Mapped[User]=relationship(back_populates='points', foreign_keys=[creator_id])

class FeedingLog(Base):
    __tablename__='feeding_logs'
    id: Mapped[int]=mapped_column(primary_key=True)
    point_id: Mapped[int]=mapped_column(ForeignKey('feeding_points.id'), index=True)
    volunteer_id: Mapped[int]=mapped_column(ForeignKey('users.id'))
    proof_photo: Mapped[str]=mapped_column(String(500))
    note: Mapped[str|None]=mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow)

class SupportFAQ(Base):
    __tablename__='support_faq'
    id: Mapped[int]=mapped_column(primary_key=True)
    keywords: Mapped[str]=mapped_column(String(300))
    question: Mapped[str]=mapped_column(String(500))
    answer: Mapped[str]=mapped_column(Text)
    is_published: Mapped[bool]=mapped_column(Boolean, default=False)

class UserReport(Base):
    __tablename__='user_reports'
    id: Mapped[int]=mapped_column(primary_key=True)
    reporter_id: Mapped[int]=mapped_column(ForeignKey('users.id'))
    point_id: Mapped[int|None]=mapped_column(ForeignKey('feeding_points.id'), nullable=True)
    reported_user_id: Mapped[int|None]=mapped_column(ForeignKey('users.id'), nullable=True)
    reason: Mapped[str]=mapped_column(String(80))
    details: Mapped[str|None]=mapped_column(String(1000), nullable=True)
    status: Mapped[str]=mapped_column(String(20), default='open')
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow)

class AuditLog(Base):
    __tablename__='audit_logs'
    id: Mapped[int]=mapped_column(primary_key=True)
    actor_id: Mapped[int|None]=mapped_column(ForeignKey('users.id'), nullable=True)
    action: Mapped[str]=mapped_column(String(100))
    target_type: Mapped[str]=mapped_column(String(80))
    target_id: Mapped[str]=mapped_column(String(80))
    metadata_json: Mapped[str|None]=mapped_column(Text, nullable=True)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True), default=utcnow)
