"""Public street scenes. All positions refer to public plazas and major streets."""
from pathlib import Path
import sys
here=Path(__file__).resolve().parent
app=here.parents[1]
work=app/'assets_src/trips'
out=app/'public/mobile/trips'
# longitude, latitude, half-width/height in metres; origins are local UTM
# metres so even a detailed façade retains high precision on phones.
places={
 'callao':(-77.1538,-12.0667,2110,1470),
 'centro':(-77.032,-12.04905,1130,1240),
 'olivos':(-77.0732,-11.9915,1040,1020),
 'sur':(-77.0244,-12.1689,1250,985),
 'ate':(-76.9189,-12.02618,1050,948),
 'chaclacayo':(-76.7614,-11.9744,1850,900),
 'sjl':(-77.0041,-12.0086,1180,1280),
 'carabayllo':(-77.0242,-11.8924,1190,1040),
 'trujillo':(-79.02868,-8.1117,1080,935),
 'barranco':(-77.0297,-12.1331,1640,1100),
 'prado':(-77.0098,-12.0889,1590,905),
}
