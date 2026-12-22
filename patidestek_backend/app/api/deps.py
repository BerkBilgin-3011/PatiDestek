from fastapi import Depends, HTTPException, status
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


def require_moderator_permission(permission_name: str):
    allowed_permissions = {
        'can_view_users',
        'can_assign_tasks',
        'can_review_tasks',
        'can_manage_levels',
        'can_manage_users',
        'can_manage_feeding_points',
        'can_review_reports',
    }

    if permission_name not in allowed_permissions:
        raise ValueError('Invalid moderator permission')

    def checker(
        user: User = Depends(current_user),
        db: Session = Depends(get_db)
    ):
        if user.role in (Role.super_admin, Role.admin):
            return user

        if user.role != Role.moderator:
            raise HTTPException(status_code=403, detail='Permission denied')

        permission = db.query(ModeratorPermission).filter(
            ModeratorPermission.moderator_id == user.id
        ).first()

        if not permission or not getattr(permission, permission_name):
            raise HTTPException(status_code=403, detail='Moderator permission denied')

        return user

    return checker
