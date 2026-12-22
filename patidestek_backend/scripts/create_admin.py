import getpass
from app.core.database import Base,engine,SessionLocal
from app.core.security import hash_password
from app.models.entities import User,Role
Base.metadata.create_all(bind=engine)
db=SessionLocal()
try:
    name=input('Ad soyad: ').strip(); email=input('E-posta: ').strip().lower(); password=getpass.getpass('Parola (en az 12 karakter): ')
    if len(password)<12: raise SystemExit('Parola en az 12 karakter olmalı')
    if db.query(User).filter_by(email=email).first(): raise SystemExit('Bu e-posta zaten kayıtlı')
    db.add(User(full_name=name,email=email,password_hash=hash_password(password),is_verified=True,trust_level=4,role=Role.super_admin));db.commit()
    print('Super admin oluşturuldu.')
finally: db.close()
