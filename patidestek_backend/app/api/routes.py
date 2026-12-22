from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_token, decode_token
from app.models.entities import User, Role, FeedingPoint, FeedingLog, PointStatus, UserReport, SupportFAQ, TrustLevel
from app.models.extra import VolunteerPointTransaction, UserBadge, Notification, ModeratorPermission
from app.schemas.dto import RegisterIn, LoginIn, VerifyEmailIn, TokenOut, UserOut, PointCreate, PointOut, ReportIn, SupportIn, TrustUpdate, RoleUpdate, FAQIn
from app.api.deps import current_user, optional_user, verified_volunteer, require_roles, require_moderator_permission
from app.services.media import save_image
from app.services.location import public_coordinates
from app.services.audit import audit
from app.services.push_notifications import send_push_to_user
from app.services.support_ai import assistant
from app.core.config import settings

router=APIRouter()

@router.post('/auth/register', response_model=UserOut, status_code=201)
def register(data:RegisterIn, db:Session=Depends(get_db)):
    if db.query(User).filter(func.lower(User.email)==data.email.lower()).first(): raise HTTPException(409,'Bu e-posta zaten kayÄ±tlÄ±')
    user=User(full_name=data.full_name, email=data.email.lower(), password_hash=hash_password(data.password), role=Role.volunteer, trust_level=1)
    db.add(user); db.commit(); db.refresh(user)
    # Production: send a one-time email verification token via a mail provider.
    return user

@router.post('/auth/request-verification')
def request_verification(email:str, db:Session=Depends(get_db)):
    user=db.query(User).filter(func.lower(User.email)==email.lower()).first()
    # Do not reveal whether an account exists. In development, return the token for local testing.
    if not user or user.is_verified: return {'message':'Adres kayÄ±tlÄ±ysa doÄŸrulama baÄŸlantÄ±sÄ± gÃ¶nderildi.'}
    token=create_token(str(user.id),'email_verification',timedelta(hours=24))
    result={'message':'Adres kayÄ±tlÄ±ysa doÄŸrulama baÄŸlantÄ±sÄ± gÃ¶nderildi.'}
    if settings.environment=='development': result['development_token']=token
    return result

@router.post('/auth/verify-email')
def verify_email(data:VerifyEmailIn, db:Session=Depends(get_db)):
    payload=decode_token(data.token)
    if not payload or payload.get('type')!='email_verification': raise HTTPException(400,'DoÄŸrulama baÄŸlantÄ±sÄ± geÃ§ersiz veya sÃ¼resi dolmuÅŸ')
    user=db.get(User,int(payload['sub']))
    if not user: raise HTTPException(404,'KullanÄ±cÄ± bulunamadÄ±')
    user.is_verified=True
    user.trust_level=max(user.trust_level,2)
    db.commit()
    return {'message':'E-posta doÄŸrulandÄ±','trust_level':user.trust_level}

@router.post('/auth/login', response_model=TokenOut)
def login(data:LoginIn, db:Session=Depends(get_db)):
    user=db.query(User).filter(func.lower(User.email)==data.email.lower()).first()
    if not user or not verify_password(data.password,user.password_hash): raise HTTPException(401,'E-posta veya parola hatalÄ±')
    if not user.is_active: raise HTTPException(403,'HesabÄ±nÄ±z devre dÄ±ÅŸÄ±')
    access=create_token(str(user.id),'access')
    refresh=create_token(str(user.id),'refresh',timedelta(days=settings.refresh_token_expire_days))
    return TokenOut(access_token=access,refresh_token=refresh)

@router.post('/auth/refresh', response_model=TokenOut)
def refresh_token(refresh_token:str, db:Session=Depends(get_db)):
    payload=decode_token(refresh_token)
    if not payload or payload.get('type')!='refresh': raise HTTPException(401,'GeÃ§ersiz yenileme tokenÄ±')
    user=db.get(User,int(payload['sub']))
    if not user or not user.is_active: raise HTTPException(401,'Hesap geÃ§ersiz')
    return TokenOut(access_token=create_token(str(user.id)),refresh_token=create_token(str(user.id),'refresh',timedelta(days=settings.refresh_token_expire_days)))

@router.get('/users/me',response_model=UserOut)
def me(user:User=Depends(current_user)): return user

@router.post('/feeding-points',response_model=PointOut,status_code=201)
def create_point(data:PointCreate, db:Session=Depends(get_db), user:User=Depends(verified_volunteer)):
    today=datetime.now(timezone.utc).date()
    count=db.query(FeedingPoint).filter(FeedingPoint.creator_id==user.id,func.date(FeedingPoint.created_at)==str(today)).count()
    limit=settings.daily_verified_listing_limit if user.trust_level>=3 else settings.daily_new_user_listing_limit
    if count>=limit: raise HTTPException(429,f'GÃ¼nlÃ¼k ilan limitiniz ({limit}) doldu')
    point=FeedingPoint(creator_id=user.id,animal_type=data.animal_type,need_type=data.need_type,latitude=data.latitude,longitude=data.longitude,description=data.description)
    db.add(point); db.commit(); db.refresh(point)
    audit(db,user.id,'feeding_point.created','feeding_point',point.id); db.commit()
    lat,lon=public_coordinates(point.latitude,point.longitude,point.id)
    return PointOut(id=point.id,animal_type=point.animal_type,need_type=point.need_type,status=point.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=point.latitude,exact_longitude=point.longitude,description=point.description)

@router.post('/feeding-points/{point_id}/photo',response_model=PointOut)
async def add_point_photo(point_id:int,file:UploadFile=File(...),db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    point=db.get(FeedingPoint,point_id)
    if not point: raise HTTPException(404,'Ä°lan bulunamadÄ±')
    if point.creator_id!=user.id and user.role not in [Role.moderator,Role.admin,Role.super_admin]: raise HTTPException(403,'Bu ilana fotoÄŸraf ekleyemezsiniz')
    point.photo_path=await save_image(file,'points'); db.commit()
    lat,lon=public_coordinates(point.latitude,point.longitude,point.id)
    return PointOut(id=point.id,animal_type=point.animal_type,need_type=point.need_type,status=point.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=point.latitude,exact_longitude=point.longitude,description=point.description,photo_url='/media/'+point.photo_path)

@router.get('/feeding-points',response_model=list[PointOut])
def list_points(db:Session=Depends(get_db)):
    # Public listing always returns coarse coordinates only.
    points=db.query(FeedingPoint).filter(FeedingPoint.status.in_([PointStatus.needed,PointStatus.claimed,PointStatus.fed])).order_by(FeedingPoint.created_at.desc()).limit(200).all()
    return [PointOut(id=p.id,animal_type=p.animal_type,need_type=p.need_type,status=p.status,approximate_latitude=public_coordinates(p.latitude,p.longitude,p.id)[0],approximate_longitude=public_coordinates(p.latitude,p.longitude,p.id)[1],description=p.description,photo_url=('/media/'+p.photo_path if p.photo_path else None)) for p in points]

@router.get('/feeding-points/{point_id}',response_model=PointOut)
def get_point(point_id:int, db:Session=Depends(get_db), credentials=Depends(optional_user)):
    p=db.get(FeedingPoint,point_id)
    if not p or p.status==PointStatus.hidden: raise HTTPException(404,'Ä°lan bulunamadÄ±')
    lat,lon=public_coordinates(p.latitude,p.longitude,p.id)
    privileged=bool(credentials and ((credentials.is_verified and credentials.trust_level>=2) or credentials.role in [Role.moderator,Role.admin,Role.super_admin]))
    return PointOut(id=p.id,animal_type=p.animal_type,need_type=p.need_type,status=p.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=p.latitude if privileged else None,exact_longitude=p.longitude if privileged else None,description=p.description,photo_url=('/media/'+p.photo_path if p.photo_path else None))

@router.post('/feeding-points/{point_id}/claim')
def claim_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    p=db.get(FeedingPoint,point_id)
    if not p or p.status!=PointStatus.needed: raise HTTPException(409,'Ä°lan artÄ±k uygun deÄŸil')
    p.status=PointStatus.claimed;p.claimed_by=user.id;db.commit()
    return {'message':'Besleme Ã¼stlenildi','point_id':p.id,'status':p.status.value}

@router.post('/feeding-points/{point_id}/complete')
async def complete_point(point_id:int,file:UploadFile=File(...),note:str|None=None,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    p=db.get(FeedingPoint,point_id)
    if not p or p.status!=PointStatus.claimed or p.claimed_by!=user.id: raise HTTPException(403,'Bu ilanÄ± tamamlama yetkiniz yok')
    proof=await save_image(file,'feeding-proofs',private=True)
    log = FeedingLog(point_id=p.id,volunteer_id=user.id,proof_photo=proof,note=note)
    db.add(log)
    p.status=PointStatus.fed
    db.flush()
    # One auditable reward entry per feeding log; never award twice for one completion.
    db.add(VolunteerPointTransaction(user_id=user.id, feeding_log_id=log.id, points=10))
    total_points = db.query(func.coalesce(func.sum(VolunteerPointTransaction.points), 0)).filter(
        VolunteerPointTransaction.user_id == user.id
    ).scalar() + 10
    badge_defs = [
        (1, 'first_feeding', 'Ä°lk YardÄ±m'),
        (5, 'five_feedings', '5 Besleme'),
        (10, 'ten_feedings', '10 Besleme'),
        (25, 'twentyfive_feedings', '25 Besleme'),
        (50, 'fifty_feedings', '50 Besleme'),
    ]
    completed = db.query(FeedingLog).filter(FeedingLog.volunteer_id == user.id).count()
    newly_earned_badges = []
    for threshold, code, title in badge_defs:
        if completed >= threshold and not db.query(UserBadge).filter_by(user_id=user.id, code=code).first():
            db.add(UserBadge(user_id=user.id, code=code, title=title))
            newly_earned_badges.append((code, title))
            db.add(Notification(user_id=user.id, title='Yeni rozet kazandÄ±nÄ±z!', message=f'{title} rozeti profilinize eklendi.', kind='reward'))
    db.add(Notification(user_id=user.id, title='Puan kazandÄ±nÄ±z!', message='TamamladÄ±ÄŸÄ±nÄ±z besleme iÃ§in 10 puan kazandÄ±nÄ±z.', kind='reward'))
    db.commit()
    send_push_to_user(
        db, user.id,
        "Puan kazandınız!",
        "Tamamladığınız besleme için 10 puan kazandınız.",
        {"type": "reward", "points": 10}
    )
    for code, title in newly_earned_badges:
        send_push_to_user(
            db, user.id,
            "Yeni rozet kazandınız!",
            f"{title} rozeti profilinize eklendi.",
            {"type": "reward", "badge": code}
        )
    return {'message':'Besleme kanÄ±tÄ± kaydedildi','status':'fed','points_awarded':10,'total_points':total_points,'completed_feedings':completed}

@router.post('/reports',status_code=201)
def report(data:ReportIn,db:Session=Depends(get_db),user:User=Depends(current_user)):
    item=UserReport(reporter_id=user.id,point_id=data.point_id,reported_user_id=data.reported_user_id,reason=data.reason,details=data.details)
    db.add(item);db.commit();db.refresh(item);return {'report_id':item.id,'status':item.status}

@router.post('/support/chat')
def support(data:SupportIn,db:Session=Depends(get_db)):
    return assistant.answer(db,data.message)

@router.get('/moderation/reports')
def moderation_queue(db:Session=Depends(get_db),user:User=Depends(require_moderator_permission('can_review_reports'))):
    return [{'id':r.id,'point_id':r.point_id,'reported_user_id':r.reported_user_id,'reason':r.reason,'details':r.details,'status':r.status,'created_at':r.created_at} for r in db.query(UserReport).filter(UserReport.status=='open').order_by(UserReport.created_at.asc()).all()]

@router.post('/moderation/points/{point_id}/hide')
def hide_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(require_moderator_permission('can_manage_feeding_points'))):
    p=db.get(FeedingPoint,point_id)
    if not p: raise HTTPException(404,'Ä°lan bulunamadÄ±')
    p.status=PointStatus.hidden;audit(db,user.id,'feeding_point.hidden','feeding_point',p.id);db.commit();return {'status':'hidden'}

@router.patch('/admin/users/{user_id}/trust')
def update_trust(user_id:int,data:TrustUpdate,db:Session=Depends(get_db),user:User=Depends(require_moderator_permission('can_manage_users'))):
    target=db.get(User,user_id)
    if not target: raise HTTPException(404,'KullanÄ±cÄ± bulunamadÄ±')
    target.trust_level=data.trust_level;audit(db,user.id,'user.trust_updated','user',target.id,{'trust_level':data.trust_level});db.commit();return {'user_id':target.id,'trust_level':target.trust_level}

@router.patch('/admin/users/{user_id}/role')
def update_role(user_id: int, data: RoleUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles(Role.super_admin))):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own role")
    try:
        new_role = Role(data.role)
    except ValueError:
        raise HTTPException(422, "Invalid role")

    target.role = new_role

    if new_role != Role.moderator:
        db.query(ModeratorPermission).filter(
            ModeratorPermission.moderator_id == target.id
        ).delete(synchronize_session=False)

    audit(db, user.id, 'user.role_updated', 'user', target.id, {'role': data.role})
    db.commit()
    return {'user_id': target.id, 'role': target.role.value}
@router.post('/admin/faq',status_code=201)
def create_faq(data:FAQIn,db:Session=Depends(get_db),user:User=Depends(require_roles(Role.admin,Role.super_admin))):
    faq=SupportFAQ(**data.model_dump());db.add(faq);db.commit();db.refresh(faq);audit(db,user.id,'faq.created','faq',faq.id);db.commit();return {'faq_id':faq.id}

@router.get('/admin/stats')
def stats(db:Session=Depends(get_db),user:User=Depends(require_roles(Role.admin,Role.super_admin))):
    return {'users':db.query(User).count(),'feeding_points':db.query(FeedingPoint).count(),'open_reports':db.query(UserReport).filter(UserReport.status=='open').count(),'completed_feedings':db.query(FeedingLog).count()}





