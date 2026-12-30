"""Four CC0 Poly Haven skies, 1k, for lighting the validation sheets and as a colour reference. Never shipped (the game sky is procedural).  -> assets_src/textures/hdri/<id>_1k.hdr"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import _get,SRC,json
SKIES={'kloofendal_48d_partly_cloudy_puresky':'clear summer day with small cumulus','kloofendal_overcast_puresky':'closed grey ceiling (panza de burro)','belfast_sunset_puresky':'low sun over the sea','qwantani_moon_noon_puresky':'moonlit night'}
def sky(i,res='1k'):
    f=json.load(open(_get(f'https://api.polyhaven.com/files/{i}',f'{SRC}/hdri/{i}.json'))); return _get(f['hdri'][res]['hdr']['url'],f'{SRC}/hdri/{i}_{res}.hdr')
if __name__=='__main__':
    for i in SKIES:
        try: print(i,sky(i))
        except Exception as e: print('FAIL',i,e)
