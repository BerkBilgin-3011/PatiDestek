from app.core.config import settings

def public_coordinates(lat: float, lon: float, point_id: int):
    # Deterministic coarse offset per point; never exposes stored exact coordinates.
    seed=(point_id*7919)%1000
    offset=(seed/1000.0-0.5)*settings.public_location_jitter_degrees
    return round(lat+offset, 3), round(lon-offset, 3)
