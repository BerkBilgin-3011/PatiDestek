import base64
import json
import re
from io import BytesIO

from openai import OpenAI
from PIL import Image, UnidentifiedImageError

from app.core.config import settings

ALLOWED_MIME = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
MAX_IMAGE_BYTES = min(settings.max_upload_bytes, 5 * 1024 * 1024)


def validate_image(data: bytes, content_type: str | None) -> tuple[str, int, int]:
    if not content_type or content_type.lower() not in ALLOWED_MIME:
        raise ValueError("Yalnızca JPG, PNG veya WEBP fotoğraf yükleyebilirsiniz.")
    if not data:
        raise ValueError("Fotoğraf dosyası boş.")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError(f"Fotoğraf en fazla {MAX_IMAGE_BYTES // (1024 * 1024)} MB olabilir.")
    try:
        with Image.open(BytesIO(data)) as img:
            img.verify()
        with Image.open(BytesIO(data)) as img:
            width, height = img.size
            if width < 64 or height < 64:
                raise ValueError("Fotoğraf çözünürlüğü çok düşük.")
    except (UnidentifiedImageError, OSError):
        raise ValueError("Yüklenen dosya geçerli bir fotoğraf değil.")
    return content_type.lower(), width, height


def recognize_animal(data: bytes, mime_type: str) -> dict:
    if not settings.openai_api_key:
        raise RuntimeError("Yapay zekâ servisi yapılandırılmamış. Sunucu yöneticisi OPENAI_API_KEY ayarlamalı.")

    encoded = base64.b64encode(data).decode("ascii")
    client = OpenAI(api_key=settings.openai_api_key)
    response = client.responses.create(
        model=settings.openai_model,
        instructions=(
            "You are an image classifier for a volunteer animal support app. "
            "Inspect only visible evidence in the image. Do not infer an animal if none is visible. "
            "Return exactly one JSON object with keys: animal_type, confidence, description. "
            "animal_type must be one of cat, dog, other, unknown. "
            "confidence must be a number from 0 to 1 and represent your estimated confidence. "
            "Use unknown and confidence at most 0.49 if the image is unclear or no animal is visible. "
            "description must be a short Turkish sentence. Do not provide medical diagnoses."
        ),
        input=[{
            "role": "user",
            "content": [
                {"type": "input_text", "text": "Bu fotoğraftaki hayvanı sınıflandır."},
                {"type": "input_image", "image_url": f"data:{mime_type};base64,{encoded}", "detail": "high"},
            ],
        }],
        max_output_tokens=180,
    )
    raw = (response.output_text or "").strip()
    raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE)
    try:
        result = json.loads(raw)
        animal_type = result.get("animal_type")
        confidence = float(result.get("confidence"))
        description = str(result.get("description", ""))[:300]
        if animal_type not in {"cat", "dog", "other", "unknown"}:
            raise ValueError("Invalid animal type")
        if not 0 <= confidence <= 1:
            raise ValueError("Invalid confidence")
        if animal_type == "unknown":
            confidence = min(confidence, 0.49)
        return {
            "animal_type": animal_type,
            "animal_type_tr": {"cat": "Kedi", "dog": "Köpek", "other": "Diğer", "unknown": "Belirsiz"}[animal_type],
            "confidence": round(confidence, 4),
            "confidence_percent": round(confidence * 100, 1),
            "description": description or "Fotoğraf analiz edildi.",
            "disclaimer": "Bu sonuç yapay zekâ tahminidir; gönüllü tarafından kontrol edilmelidir.",
        }
    except (json.JSONDecodeError, TypeError, ValueError, AttributeError) as exc:
        raise RuntimeError("Yapay zekâ geçerli bir sınıflandırma sonucu döndürmedi.") from exc
