from datetime import datetime
from typing import Annotated
from pydantic import BaseModel, EmailStr, Field, ConfigDict, StringConstraints, model_validator
from app.services.avatars import avatar_for
from app.models.entities import AnimalType, NeedType, PointStatus

class RegisterIn(BaseModel):
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
class EmailIn(BaseModel):
    email: EmailStr
class VerifyEmailIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r'^\d{6}$')
class ResetPasswordIn(VerifyEmailIn):
    new_password: str = Field(min_length=10, max_length=128)
class AvatarIn(BaseModel):
    avatar: str = Field(max_length=30)
class LoginIn(BaseModel):
    email: EmailStr
    password: str
class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str='bearer'
class RefreshIn(BaseModel):
    refresh_token: str
class UserOut(BaseModel):
    model_config=ConfigDict(from_attributes=True)
    id: int; full_name: str; email: EmailStr; is_verified: bool; role: str; trust_level: int; is_active: bool; avatar: str
    @model_validator(mode='before')
    @classmethod
    def _shown_avatar(cls, user):
        # Seçim yapılmamışsa varsayılan hayvan gösterilir.
        return {**{name: getattr(user, name) for name in cls.model_fields}, 'role': user.role.value, 'avatar': avatar_for(user.id, user.role, user.avatar)}
class PointCreate(BaseModel):
    animal_type: AnimalType
    need_type: NeedType
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    description: str|None = Field(default=None, max_length=500)
class PointUpdate(PointCreate):
    latitude: float|None = Field(default=None, ge=-90, le=90)
    longitude: float|None = Field(default=None, ge=-180, le=180)
class PointOut(BaseModel):
    id: int; animal_type: AnimalType; need_type: NeedType; status: PointStatus
    approximate_latitude: float; approximate_longitude: float
    exact_latitude: float|None=None; exact_longitude: float|None=None
    description: str|None=None; photo_url: str|None=None
    claimed_by_me: bool=False; is_mine: bool=False; can_reopen: bool=False; nest_count: int=0; distance_km: float|None=None; created_at: datetime|None=None
class ReportIn(BaseModel):
    point_id: int|None=None
    reported_user_id: int|None=None
    reason: str = Field(min_length=3, max_length=80)
    details: str|None=Field(default=None, max_length=1000)
class SupportIn(BaseModel):
    message: str=Field(min_length=2, max_length=1500)
class TrustUpdate(BaseModel):
    trust_level: int=Field(ge=1, le=4)
class RoleUpdate(BaseModel):
    role: str
class FAQIn(BaseModel):
    keywords: str
    question: str
    answer: str
    is_published: bool=False
