from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_token
from app.models.entities import User, Role

bearer=HTTPBearer(auto_error=False)
def optional_user(credentials: HTTPAuthorizationCredentials|None=Depends(bearer), db: Session=Depends(get_db)):
    if not credentials: return None
    payload=decode_token(credentials.credentials)
    if not payload or payload.get('type')!='access': raise HTTPException(status_code=401, detail='Geçersiz oturum')
    user=db.get(User, int(payload['sub']))
    if not user or not user.is_active: raise HTTPException(status_code=401, detail='Hesap bulunamadı veya pasif')
    if payload.get('v',0)!=user.session_version: raise HTTPException(status_code=401, detail='Oturumun sona erdi')
    return user

def current_user(user: User|None=Depends(optional_user)):
    if user is None: raise HTTPException(status_code=401, detail='Oturum gerekli')
    return user

def require_roles(*roles: Role):
    def checker(user: User=Depends(current_user)):
        if user.role not in roles: raise HTTPException(status_code=403, detail='Bu işlem için yetkiniz yok')
        return user
    return checker

def verified_volunteer(user: User=Depends(current_user)):
    if not user.is_verified or user.trust_level < 2:
        raise HTTPException(status_code=403, detail='Bu işlem için e-posta doğrulaması ve L2 güven seviyesi gerekir')
    return user

from app.models.extra import ModeratorPermission

PERMISSION_NAMES = (
    'can_view_users',
    'can_assign_tasks',
    'can_review_tasks',
    'can_manage_levels',
    'can_manage_users',
    'can_manage_feeding_points',
    'can_review_reports',
)
# İzinleri henüz düzenlenmemiş moderatör, kayıtlı kullanıcıları görebilir; gerisini süper yönetici açar.
MODERATOR_DEFAULTS = {'can_view_users'}
# Bu izinler kullanıcı ekranında kullanılır, tek başına işe yaramaz.
NEEDS_USER_VIEW = ('can_manage_levels', 'can_manage_users')
ROLE_RANK = {Role.volunteer: 0, Role.moderator: 1, Role.admin: 2, Role.super_admin: 3}


def get_permissions(db: Session, user: User) -> dict[str, bool]:
    if user.role in (Role.super_admin, Role.admin):
        return {name: True for name in PERMISSION_NAMES}
    if user.role != Role.moderator:
        return {name: False for name in PERMISSION_NAMES}
    row = db.query(ModeratorPermission).filter(ModeratorPermission.moderator_id == user.id).first()
    if row is None:
        return {name: name in MODERATOR_DEFAULTS for name in PERMISSION_NAMES}
    permissions = {name: bool(getattr(row, name)) for name in PERMISSION_NAMES}
    if any(permissions[name] for name in NEEDS_USER_VIEW):
        permissions['can_view_users'] = True
    return permissions


def ensure_can_manage(actor: User, target: User):
    """Kimse kendi hesabını veya kendisiyle aynı ya da üst roldeki bir hesabı yönetemez."""
    if target.deleted_at:
        raise HTTPException(status_code=404, detail='Bu hesap silinmiş')
    if actor.id == target.id:
        raise HTTPException(status_code=400, detail='Kendi hesabınızda bu işlemi yapamazsınız')
    if actor.role != Role.super_admin and ROLE_RANK[target.role] >= ROLE_RANK[actor.role]:
        raise HTTPException(status_code=403, detail='Bu hesabı yönetme yetkiniz yok')


def require_moderator_permission(permission_name: str):
    if permission_name not in PERMISSION_NAMES:
        raise ValueError('Invalid moderator permission')

    def checker(
        user: User = Depends(current_user),
        db: Session = Depends(get_db)
    ):
        if get_permissions(db, user)[permission_name]:
            return user
        if user.role == Role.moderator:
            raise HTTPException(status_code=403, detail='Bu işlem için moderatör izniniz yok')
        raise HTTPException(status_code=403, detail='Bu işlem için yetkiniz yok')

    return checker
