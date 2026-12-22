from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.core.security import hash_password, verify_password, decode_token, is_too_long, new_session
from app.models.entities import User, Role, FeedingPoint, FeedingLog, NeedType, PointStatus, UserReport, SupportFAQ
from app.models.extra import ModeratorPermission, Nest, VolunteerPointTransaction
from app.schemas.dto import RegisterIn, LoginIn, EmailIn, VerifyEmailIn, ResetPasswordIn, AvatarIn, TokenOut, UserOut, PointCreate, PointOut, PointUpdate, ReportIn, TrustUpdate, RoleUpdate, FAQIn, RefreshIn
from app.api.deps import current_user, optional_user, verified_volunteer, require_roles, require_moderator_permission, ensure_can_manage, get_permissions, MODERATOR_DEFAULTS
from app.services.media import save_image
from app.services.achievements import sync_achievements
from app.services.location import public_coordinates
from app.services.notify import notify
from app.services.audit import audit
from app.services import email_codes
from app.services.throttle import wrong_passwords
from app.services.avatars import avatar_for, can_use, catalog
from app.core.config import settings

router=APIRouter()
BAD_CODE='Kod hatalı veya süresi dolmuş. Yeni kod isteyebilirsin.'
LONG_PASSWORD='Şifren çok uzun. Daha kısa bir şifre seç.'
POINTS_PER_FEEDING=10
REOPEN_AFTER=timedelta(hours=12)
ROLE_NAMES={Role.volunteer:'Gönüllü',Role.moderator:'Moderatör',Role.admin:'Yönetici',Role.super_admin:'Süper Yönetici'}

def nest_counts(db:Session)->dict[int,int]:
    return dict(db.query(Nest.point_id,func.count(Nest.id)).filter(Nest.is_active.is_(True)).group_by(Nest.point_id).all())

@router.post('/auth/register', response_model=UserOut, status_code=201)
def register(data:RegisterIn, db:Session=Depends(get_db)):
    if is_too_long(data.password): raise HTTPException(400,LONG_PASSWORD)
    if db.query(User).filter(func.lower(User.email)==data.email.lower()).first(): raise HTTPException(409,'Bu e-posta zaten kayıtlı')
    user=User(full_name=data.full_name, email=data.email.lower(), password_hash=hash_password(data.password), role=Role.volunteer, trust_level=1)
    db.add(user); db.commit(); db.refresh(user)
    return user

def find_user(db:Session,email:str)->User|None:
    return db.query(User).filter(func.lower(User.email)==email.lower()).first()

def code_answer(code:str|None=None)->dict:
    # Yanıt, hesabın var olup olmadığını belli etmez.
    answer={'message':'Adres kayıtlıysa kod gönderildi.','delivery':email_codes.delivery(),'expires_minutes':email_codes.MINUTES}
    if code: answer['development_code']=code
    return answer

@router.post('/auth/request-verification')
def request_verification(data:EmailIn, background:BackgroundTasks, db:Session=Depends(get_db)):
    user=find_user(db,data.email)
    if not user or user.is_verified or not user.is_active: return code_answer()
    return code_answer(email_codes.issue(db,user,email_codes.VERIFY,background))

@router.post('/auth/verify-email')
def verify_email(data:VerifyEmailIn, db:Session=Depends(get_db)):
    user=find_user(db,data.email)
    if not email_codes.check(db,user,email_codes.VERIFY,data.code): raise HTTPException(400,BAD_CODE)
    user.is_verified=True
    user.trust_level=max(user.trust_level,2)
    db.commit()
    return {'message':'E-posta doğrulandı','trust_level':user.trust_level}

@router.post('/auth/request-password-reset')
def request_password_reset(data:EmailIn, background:BackgroundTasks, db:Session=Depends(get_db)):
    user=find_user(db,data.email)
    if user and user.is_active: email_codes.issue(db,user,email_codes.RESET,background)
    return code_answer()

@router.post('/auth/reset-password')
def reset_password(data:ResetPasswordIn, db:Session=Depends(get_db)):
    if is_too_long(data.new_password): raise HTTPException(400,LONG_PASSWORD)
    user=find_user(db,data.email)
    if not email_codes.check(db,user if user and user.is_active else None,email_codes.RESET,data.code): raise HTTPException(400,BAD_CODE)
    user.password_hash=hash_password(data.new_password)
    user.session_version+=1  # Açık kalmış bütün oturumlar kapanır.
    audit(db,user.id,'user.password_reset','user',user.id)
    notify(db,[user.id],'🔒 Şifren değiştirildi','Bu işlemi sen yapmadıysan hemen bir yetkiliye haber ver.','account','profile')
    db.commit()
    return {'message':'Şifren değiştirildi'}

@router.post('/auth/login', response_model=TokenOut)
def login(data:LoginIn, request:Request, db:Session=Depends(get_db)):
    key=(request.client.host if request.client else '-',data.email.lower())
    if wrong_passwords.blocked(key): raise HTTPException(429,'Çok fazla yanlış deneme yaptın. 15 dakika sonra tekrar dene veya şifreni sıfırla.')
    user=db.query(User).filter(func.lower(User.email)==data.email.lower()).first()
    if not user or not verify_password(data.password,user.password_hash):
        wrong_passwords.hit(key)
        raise HTTPException(401,'E-posta veya parola hatalı')
    wrong_passwords.clear(key)
    if not user.is_active: raise HTTPException(403,'Hesabınız devre dışı')
    return new_session(user)

@router.post('/auth/refresh', response_model=TokenOut)
def refresh_token(data:RefreshIn, db:Session=Depends(get_db)):
    payload=decode_token(data.refresh_token)
    if not payload or payload.get('type')!='refresh': raise HTTPException(401,'Geçersiz yenileme tokenı')
    user=db.get(User,int(payload['sub']))
    if not user or not user.is_active: raise HTTPException(401,'Hesap geçersiz')
    if payload.get('v',0)!=user.session_version: raise HTTPException(401,'Oturumun sona erdi')
    return new_session(user)

@router.get('/users/me',response_model=UserOut)
def me(user:User=Depends(current_user)): return user

@router.get('/avatars')
def avatars(user:User=Depends(current_user)): return catalog(user)

@router.put('/users/me/avatar')
def choose_avatar(data:AvatarIn,db:Session=Depends(get_db),user:User=Depends(current_user)):
    if not can_use(user.role,data.avatar): raise HTTPException(403,'Bu profil resmini kullanamazsın')
    user.avatar=data.avatar;db.commit()
    return {'avatar':avatar_for(user.id,user.role,user.avatar)}

@router.post('/feeding-points',response_model=PointOut,status_code=201)
def create_point(data:PointCreate, db:Session=Depends(get_db), user:User=Depends(verified_volunteer)):
    today=datetime.now(timezone.utc).date()
    count=db.query(FeedingPoint).filter(FeedingPoint.creator_id==user.id,func.date(FeedingPoint.created_at)==str(today)).count()
    limit=settings.daily_verified_listing_limit if user.trust_level>=3 else settings.daily_new_user_listing_limit
    if count>=limit: raise HTTPException(429,f'Günlük ilan limitiniz ({limit}) doldu')
    point=FeedingPoint(creator_id=user.id,animal_type=data.animal_type,need_type=data.need_type,latitude=data.latitude,longitude=data.longitude,description=data.description)
    db.add(point); db.commit(); db.refresh(point)
    audit(db,user.id,'feeding_point.created','feeding_point',point.id); sync_achievements(db,user.id); db.commit()
    lat,lon=public_coordinates(point.latitude,point.longitude,point.id)
    return PointOut(id=point.id,animal_type=point.animal_type,need_type=point.need_type,status=point.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=point.latitude,exact_longitude=point.longitude,description=point.description)

@router.post('/feeding-points/{point_id}/photo',response_model=PointOut)
async def add_point_photo(point_id:int,file:UploadFile=File(...),db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    point=db.get(FeedingPoint,point_id)
    if not point: raise HTTPException(404,'İlan bulunamadı')
    if point.creator_id!=user.id and not get_permissions(db,user)['can_manage_feeding_points']: raise HTTPException(403,'Bu ilana fotoğraf ekleyemezsiniz')
    point.photo_path=await save_image(file,'points'); db.commit()
    lat,lon=public_coordinates(point.latitude,point.longitude,point.id)
    return PointOut(id=point.id,animal_type=point.animal_type,need_type=point.need_type,status=point.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=point.latitude,exact_longitude=point.longitude,description=point.description,photo_url='/media/'+point.photo_path)

@router.get('/feeding-points',response_model=list[PointOut])
def list_points(db:Session=Depends(get_db),viewer:User|None=Depends(optional_user)):
    # Public listing always returns coarse coordinates only.
    points=db.query(FeedingPoint).filter(FeedingPoint.status.in_([PointStatus.needed,PointStatus.claimed,PointStatus.fed])).order_by(FeedingPoint.created_at.desc()).limit(200).all()
    nests=nest_counts(db)
    return [PointOut(id=p.id,animal_type=p.animal_type,need_type=p.need_type,status=p.status,approximate_latitude=public_coordinates(p.latitude,p.longitude,p.id)[0],approximate_longitude=public_coordinates(p.latitude,p.longitude,p.id)[1],description=p.description,photo_url=('/media/'+p.photo_path if p.photo_path else None),claimed_by_me=bool(viewer and p.status==PointStatus.claimed and p.claimed_by==viewer.id),is_mine=bool(viewer and p.creator_id==viewer.id),nest_count=nests.get(p.id,0)) for p in points]

def reopens_at(db:Session,point:FeedingPoint)->datetime|None:
    # Mama ve su biter; tamamlanan nokta bir süre sonra yeniden yardıma açılabilir. Yuva ihtiyacı bir kez karşılanır.
    if point.status!=PointStatus.fed or point.need_type==NeedType.nest: return None
    last=db.query(func.max(FeedingLog.created_at)).filter(FeedingLog.point_id==point.id).scalar()
    if last is None: return None
    return (last if last.tzinfo else last.replace(tzinfo=timezone.utc))+REOPEN_AFTER

def own_point(db:Session,point_id:int,user:User)->FeedingPoint:
    point=db.get(FeedingPoint,point_id)
    if not point or point.status in (PointStatus.hidden,PointStatus.expired): raise HTTPException(404,'İlan bulunamadı')
    if point.creator_id!=user.id: raise HTTPException(403,'Yalnızca kendi eklediğin noktayı değiştirebilirsin')
    if point.status==PointStatus.claimed: raise HTTPException(409,'Bu nokta şu anda üstlenilmiş. Önce tamamlanmasını veya bırakılmasını bekle.')
    return point

@router.patch('/feeding-points/{point_id}')
def update_point(point_id:int,data:PointUpdate,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    point=own_point(db,point_id,user)
    if (data.latitude is None)!=(data.longitude is None): raise HTTPException(422,'Enlem ve boylam birlikte gönderilmeli')
    point.animal_type,point.need_type,point.description=data.animal_type,data.need_type,data.description
    if data.latitude is not None: point.latitude,point.longitude=data.latitude,data.longitude
    audit(db,user.id,'feeding_point.updated','feeding_point',point.id);db.commit()
    return {'id':point.id,'status':point.status.value}

@router.delete('/feeding-points/{point_id}')
def remove_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(current_user)):
    # Geçmiş beslemeler bozulmasın diye kayıt silinmez, haritadan kaldırılır.
    point=own_point(db,point_id,user)
    point.status=PointStatus.expired
    audit(db,user.id,'feeding_point.removed','feeding_point',point.id);db.commit()
    return {'id':point.id,'status':'removed'}

@router.post('/feeding-points/{point_id}/reopen')
def reopen_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    point=db.get(FeedingPoint,point_id)
    opens=reopens_at(db,point) if point else None
    if opens is None: raise HTTPException(409,'Bu nokta yeniden açılamaz')
    if opens>datetime.now(timezone.utc): raise HTTPException(409,'Bu noktaya kısa süre önce yardım edildi. Son yardımdan 12 saat sonra yeniden açılabilir.')
    point.status,point.claimed_by=PointStatus.needed,None
    audit(db,user.id,'feeding_point.reopened','feeding_point',point.id);db.commit()
    return {'id':point.id,'status':point.status.value}

@router.get('/feeding-points/{point_id}',response_model=PointOut)
def get_point(point_id:int, db:Session=Depends(get_db), credentials=Depends(optional_user)):
    p=db.get(FeedingPoint,point_id)
    if not p or p.status in (PointStatus.hidden,PointStatus.expired): raise HTTPException(404,'İlan bulunamadı')
    lat,lon=public_coordinates(p.latitude,p.longitude,p.id)
    privileged=bool(credentials and ((credentials.is_verified and credentials.trust_level>=2) or get_permissions(db,credentials)['can_manage_feeding_points']))
    return PointOut(id=p.id,animal_type=p.animal_type,need_type=p.need_type,status=p.status,approximate_latitude=lat,approximate_longitude=lon,exact_latitude=p.latitude if privileged else None,exact_longitude=p.longitude if privileged else None,description=p.description,photo_url=('/media/'+p.photo_path if p.photo_path else None),claimed_by_me=bool(credentials and p.status==PointStatus.claimed and p.claimed_by==credentials.id),is_mine=bool(credentials and p.creator_id==credentials.id),can_reopen=bool(credentials and credentials.is_verified and credentials.trust_level>=2 and reopens_at(db,p) is not None and reopens_at(db,p)<=datetime.now(timezone.utc)),nest_count=nest_counts(db).get(p.id,0),created_at=p.created_at)

@router.post('/feeding-points/{point_id}/claim')
def claim_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    # Tek sorguda güncellenir; iki kişi aynı anda aynı noktayı üstlenemez.
    updated=db.query(FeedingPoint).filter(FeedingPoint.id==point_id,FeedingPoint.status==PointStatus.needed).update({'status':PointStatus.claimed,'claimed_by':user.id},synchronize_session=False)
    db.commit()
    if not updated: raise HTTPException(409,'İlan artık uygun değil')
    return {'message':'Besleme üstlenildi','point_id':point_id,'status':PointStatus.claimed.value}

@router.post('/feeding-points/{point_id}/unclaim')
def unclaim_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(current_user)):
    updated=db.query(FeedingPoint).filter(FeedingPoint.id==point_id,FeedingPoint.status==PointStatus.claimed,FeedingPoint.claimed_by==user.id).update({'status':PointStatus.needed,'claimed_by':None},synchronize_session=False)
    db.commit()
    if not updated: raise HTTPException(409,'Bu nokta şu anda sende değil')
    return {'message':'Nokta yeniden yardıma açıldı','point_id':point_id,'status':PointStatus.needed.value}

@router.post('/feeding-points/{point_id}/complete')
async def complete_point(point_id:int,background:BackgroundTasks,file:UploadFile=File(...),note:str|None=None,db:Session=Depends(get_db),user:User=Depends(verified_volunteer)):
    p=db.get(FeedingPoint,point_id)
    if not p or p.status!=PointStatus.claimed or p.claimed_by!=user.id: raise HTTPException(403,'Bu ilanı tamamlama yetkiniz yok')
    proof=await save_image(file,'feeding-proofs',private=True)
    log = FeedingLog(point_id=p.id,volunteer_id=user.id,proof_photo=proof,note=note)
    db.add(log)
    p.status=PointStatus.fed
    db.flush()
    # Her tamamlama için tek ödül kaydı. Kişinin kendi eklediği nokta puan kazandırmaz.
    awarded = 0 if p.creator_id == user.id else POINTS_PER_FEEDING
    if awarded: db.add(VolunteerPointTransaction(user_id=user.id, feeding_log_id=log.id, points=awarded))
    db.flush()
    total_points = db.query(func.coalesce(func.sum(VolunteerPointTransaction.points), 0)).filter(
        VolunteerPointTransaction.user_id == user.id
    ).scalar()
    completed = db.query(FeedingLog).filter(FeedingLog.volunteer_id == user.id).count()
    if p.need_type == NeedType.nest and not db.query(Nest).filter_by(point_id=p.id, user_id=user.id, is_active=True).first():
        db.add(Nest(point_id=p.id, user_id=user.id, note=note))
    if awarded: notify(db, [user.id], 'Puan kazandın!', f'Tamamladığın nokta için {awarded} puan kazandın.', 'reward', 'rewards', background=background)
    if p.creator_id != user.id:
        notify(db, [p.creator_id], '💚 Noktana yardım ulaştı', f'{user.full_name}, eklediğin noktayı tamamladı.', 'point', 'point', p.id, background)
    new_badges = sync_achievements(db, user.id, background)
    db.commit()
    return {'message':'Besleme kanıtı kaydedildi','status':'fed','points_awarded':awarded,'total_points':total_points,'completed_feedings':completed,'new_badges':new_badges}

@router.post('/reports',status_code=201)
def report(data:ReportIn,db:Session=Depends(get_db),user:User=Depends(current_user)):
    if data.point_id is None and data.reported_user_id is None: raise HTTPException(422,'Şikâyet edilecek noktayı veya kullanıcıyı belirtin')
    if data.point_id is not None and not db.get(FeedingPoint,data.point_id): raise HTTPException(404,'İlan bulunamadı')
    if data.reported_user_id is not None and not db.get(User,data.reported_user_id): raise HTTPException(404,'Kullanıcı bulunamadı')
    item=UserReport(reporter_id=user.id,point_id=data.point_id,reported_user_id=data.reported_user_id,reason=data.reason,details=data.details)
    db.add(item);db.commit();db.refresh(item);return {'report_id':item.id,'status':item.status}

@router.post('/moderation/points/{point_id}/hide')
def hide_point(point_id:int,db:Session=Depends(get_db),user:User=Depends(require_moderator_permission('can_manage_feeding_points'))):
    p=db.get(FeedingPoint,point_id)
    if not p: raise HTTPException(404,'İlan bulunamadı')
    p.status=PointStatus.hidden;audit(db,user.id,'feeding_point.hidden','feeding_point',p.id);db.commit();return {'status':'hidden'}

@router.patch('/admin/users/{user_id}/trust')
def update_trust(user_id:int,data:TrustUpdate,db:Session=Depends(get_db),user:User=Depends(require_moderator_permission('can_manage_users'))):
    target=db.get(User,user_id)
    if not target: raise HTTPException(404,'Kullanıcı bulunamadı')
    ensure_can_manage(user,target)
    target.trust_level=data.trust_level;audit(db,user.id,'user.trust_updated','user',target.id,{'trust_level':data.trust_level});db.commit();return {'user_id':target.id,'trust_level':target.trust_level}

@router.patch('/admin/users/{user_id}/role')
def update_role(user_id: int, data: RoleUpdate, db: Session = Depends(get_db), user: User = Depends(require_roles(Role.super_admin))):
    target = db.get(User, user_id)
    if not target or target.deleted_at:
        raise HTTPException(404, "Kullanıcı bulunamadı")
    if target.id == user.id:
        raise HTTPException(400, "Kendi rolünüzü değiştiremezsiniz")
    try:
        new_role = Role(data.role)
    except ValueError:
        raise HTTPException(422, "Geçersiz rol")

    changed = target.role != new_role
    target.role = new_role

    if new_role == Role.moderator:
        if not db.query(ModeratorPermission).filter(ModeratorPermission.moderator_id == target.id).first():
            db.add(ModeratorPermission(moderator_id=target.id, **{name: True for name in MODERATOR_DEFAULTS}))
    else:
        db.query(ModeratorPermission).filter(
            ModeratorPermission.moderator_id == target.id
        ).delete(synchronize_session=False)

    audit(db, user.id, 'user.role_updated', 'user', target.id, {'role': data.role})
    if changed:
        notify(db, [target.id], 'Rolün değişti', f'Yeni rolün: {ROLE_NAMES[new_role]}', 'account', 'profile')
    db.commit()
    return {'user_id': target.id, 'role': target.role.value}
@router.post('/admin/faq',status_code=201)
def create_faq(data:FAQIn,db:Session=Depends(get_db),user:User=Depends(require_roles(Role.admin,Role.super_admin))):
    faq=SupportFAQ(**data.model_dump());db.add(faq);db.commit();db.refresh(faq);audit(db,user.id,'faq.created','faq',faq.id);db.commit();return {'faq_id':faq.id}

@router.get('/admin/stats')
def stats(db:Session=Depends(get_db),user:User=Depends(require_roles(Role.admin,Role.super_admin))):
    return {'users':db.query(User).count(),'feeding_points':db.query(FeedingPoint).count(),'open_reports':db.query(UserReport).filter(UserReport.status=='open').count(),'completed_feedings':db.query(FeedingLog).count()}
