from pydantic import BaseModel, EmailStr, Field, ConfigDict
from app.models.entities import AnimalType, NeedType, PointStatus

class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
class VerifyEmailIn(BaseModel):
    token: str
class LoginIn(BaseModel):
    email: EmailStr
    password: str
class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str='bearer'
class UserOut(BaseModel):
    model_config=ConfigDict(from_attributes=True)
    id: int; full_name: str; email: EmailStr; is_verified: bool; role: str; trust_level: int; is_active: bool
class PointCreate(BaseModel):
    animal_type: AnimalType
    need_type: NeedType
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    description: str|None = Field(default=None, max_length=500)
class PointOut(BaseModel):
    id: int; animal_type: AnimalType; need_type: NeedType; status: PointStatus
    approximate_latitude: float; approximate_longitude: float
    exact_latitude: float|None=None; exact_longitude: float|None=None
    description: str|None=None; photo_url: str|None=None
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
