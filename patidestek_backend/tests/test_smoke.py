from app.services.location import public_coordinates

def test_public_coordinates_are_rounded_and_not_exact():
    lat,lon=public_coordinates(41.6,32.3,1)
    assert isinstance(lat,float) and isinstance(lon,float)
    assert lat != 41.6 or lon != 32.3
