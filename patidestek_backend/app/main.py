from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.database import Base, engine
from app.models import entities  # noqa: F401
from app.models import extra  # noqa: F401
from app.api.extra_routes import router as extra_router
from app.api.animal_ai_routes import router as animal_ai_router
from app.api.emergency_management_routes import router as emergency_management_router
from app.models import emergency_extension  # noqa: F401
from app.api.account_routes import router as account_router
from app.api.community_routes import router as community_router
from app.api.management_routes import router as management_router
from app.api.routes import router
from app.core.migrations import add_missing_columns

Base.metadata.create_all(bind=engine)
add_missing_columns(engine)
Path(settings.upload_dir).mkdir(parents=True,exist_ok=True)
app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="PatiDestek güvenli gönüllü besleme platformu API"
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_origin_regex=r'https?://(localhost|127\.0\.0\.1)(:\d+)?$', allow_credentials=True, allow_methods=['*'], allow_headers=['*'])
app.include_router(account_router, prefix=settings.api_v1_prefix)
app.include_router(animal_ai_router, prefix=settings.api_v1_prefix)
app.include_router(community_router, prefix=settings.api_v1_prefix)
app.include_router(management_router, prefix=settings.api_v1_prefix)
app.include_router(extra_router, prefix=settings.api_v1_prefix)
app.include_router(emergency_management_router, prefix=settings.api_v1_prefix)
app.include_router(router, prefix=settings.api_v1_prefix)
app.mount('/media',StaticFiles(directory=settings.upload_dir),name='media')

@app.get('/health')
def health(): return {'status':'ok','service':'patidestek-api'}




