"""Fetch the open fonts used on posters (SIL OFL 1.1 / Apache-2.0, from the google/fonts repository) into assets_src/textures/fonts/<name>/. They are only rasterised into art, never shipped as files."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import _get,SRC
FONTS={'Anton':'ofl/anton/Anton-Regular.ttf','BebasNeue':'ofl/bebasneue/BebasNeue-Regular.ttf','Bungee':'ofl/bungee/Bungee-Regular.ttf','BungeeShade':'ofl/bungeeshade/BungeeShade-Regular.ttf','Shrikhand':'ofl/shrikhand/Shrikhand-Regular.ttf','ArchivoBlack':'ofl/archivoblack/ArchivoBlack-Regular.ttf','Bangers':'ofl/bangers/Bangers-Regular.ttf','Knewave':'ofl/knewave/Knewave-Regular.ttf','Lobster':'ofl/lobster/Lobster-Regular.ttf','PermanentMarker':'apache/permanentmarker/PermanentMarker-Regular.ttf','SpecialElite':'apache/specialelite/SpecialElite-Regular.ttf','Oswald':'ofl/oswald/Oswald%5Bwght%5D.ttf','CourierPrime':'ofl/courierprime/CourierPrime-Bold.ttf'}
def font(n):
    p=f'{SRC}/fonts/{n}/{n}.ttf'; return _get(f'https://raw.githubusercontent.com/google/fonts/main/{FONTS[n]}',p)
if __name__=='__main__':
    for n in FONTS:
        try: print(n,font(n))
        except Exception as e: print('FAIL',n,e)
