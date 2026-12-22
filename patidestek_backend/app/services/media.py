from pathlib import Path
from uuid import uuid4
from fastapi import UploadFile, HTTPException
from PIL import Image
from app.core.config import settings
import io

ALLOWED={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}
async def save_image(file: UploadFile, folder: str='evidence', private: bool=False) -> str:
    data=await file.read(settings.max_upload_bytes+1)
    if len(data)>settings.max_upload_bytes: raise HTTPException(413, 'Fotoğraf en fazla 3 MB olabilir')
    if file.content_type not in ALLOWED: raise HTTPException(415, 'Yalnızca JPEG, PNG veya WEBP görsel yüklenebilir')
    try:
        img=Image.open(io.BytesIO(data))
        img.load()
        if img.width > 8000 or img.height > 8000: raise ValueError('image dimensions too large')
        # Re-encode to strip EXIF/GPS metadata from uploaded photographs.
        if img.mode not in ('RGB', 'RGBA'): img=img.convert('RGB')
        output=io.BytesIO()
        fmt={'image/jpeg':'JPEG','image/png':'PNG','image/webp':'WEBP'}[file.content_type]
        img.save(output, format=fmt)
        clean=output.getvalue()
    except Exception: raise HTTPException(415, 'Dosya geçerli veya desteklenen boyutta bir görsel değil')
    root=Path(settings.upload_dir) if not private else Path(settings.upload_dir).parent/'private_uploads'
    path=root/folder
    path.mkdir(parents=True, exist_ok=True)
    name=f'{uuid4().hex}{ALLOWED[file.content_type]}'
    (path/name).write_bytes(clean)
    return f'{folder}/{name}'
