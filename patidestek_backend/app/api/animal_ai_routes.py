from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from openai import APIConnectionError, APIStatusError, RateLimitError

from app.api.deps import current_user
from app.models.entities import User
from app.services.animal_recognition import recognize_animal, validate_image

router = APIRouter(tags=["AI Hayvan Tanıma"])


@router.post("/ai/recognize-animal", status_code=status.HTTP_200_OK)
async def recognize_animal_from_photo(
    photo: UploadFile = File(..., description="JPG, PNG veya WEBP hayvan fotoğrafı"),
    user: User = Depends(current_user),
):
    # Login is required; the uploaded image is analyzed in memory and is not saved.
    data = await photo.read()
    try:
        mime_type, _, _ = validate_image(data, photo.content_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        result = recognize_animal(data, mime_type)
        result["requested_by"] = user.id
        return result
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (APIConnectionError, RateLimitError, APIStatusError) as exc:
        print(
            f"OPENAI ERROR: type={type(exc).__name__}, "
            f"status={getattr(exc, 'status_code', None)}, "
            f"code={getattr(exc, 'code', None)}, "
            f"message={str(exc)[:1000]}"
        )
        raise HTTPException(status_code=502, detail="Yapay zekâ servisine şu anda ulaşılamıyor.") from exc
    finally:
        await photo.close()
