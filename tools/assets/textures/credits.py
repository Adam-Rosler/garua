"""credits.py -> docs/credits/textures.json, built from the source lists every bake wrote (assets_src/textures/build/{world,decals}/*.json 'used') and the Poly Haven author records."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
from txlib import _get
import glob, collections
FONTS={'Anton':('Vernon Adams / The Anton Project Authors','OFL-1.1','anton'),'BebasNeue':('Ryoichi Tsunekawa (Dharma Type)','OFL-1.1','bebasneue'),'Bungee':('David Jonathan Ross','OFL-1.1','bungee'),'Shrikhand':('Jonny Pinhorn','OFL-1.1','shrikhand'),'ArchivoBlack':('Hector Gatti, Omnibus-Type','OFL-1.1','archivoblack'),'Bangers':('Vernon Adams','OFL-1.1','bangers'),'CourierPrime':('Alan Dague-Greene for Quote-Unquote Apps','OFL-1.1','courierprime'),'PermanentMarker':('Font Diner','Apache-2.0','permanentmarker'),'SpecialElite':('Brian J. Bonislawsky, Astigmatic (AOETI)','Apache-2.0','specialelite'),'BungeeShade':('David Jonathan Ross','OFL-1.1','bungeeshade'),'Knewave':('Tyler Finck','OFL-1.1','knewave'),'Lobster':('Pablo Impallari','OFL-1.1','lobster'),'Oswald':('Vernon Adams, Kalapi Gajjar, Cyreal','OFL-1.1','oswald')}
if __name__=='__main__':
    use=collections.defaultdict(lambda: collections.defaultdict(list))
    for k in('world','decals'):
        live={x['name'] for x in json.load(open(f'{ROOT}/public/tex/{k}/manifest.json'))}
        for f in sorted(glob.glob(f'{BUILD}/{k}/*.json')):
            r=json.load(open(f))
            if r['name'] in live:
                for u in r['used']: use[u][k].append(r['name'])
    C=[]
    for u in sorted(use):
        src,i=u.split(':'); w='textures: '+'; '.join(f'{k} {", ".join(v)}' for k,v in use[u].items())
        if src=='ph':
            j=json.load(open(_get(f'https://api.polyhaven.com/info/{i}',f'{SRC}/ph/{i}/info.json'))); C.append(dict(name=j['name'],author=', '.join(j['authors']),license='CC0-1.0',url=f'https://polyhaven.com/a/{i}',use=w))
        else: C.append(dict(name=i,author='ambientCG (Lennart Demes)',license='CC0-1.0',url=f'https://ambientcg.com/a/{i}',use=w))
    code=''.join(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),f)).read() for f in('decals_a.py','decals_b.py'))
    for n,(a,l,p) in FONTS.items():
        if f"'{n}'" in code: C.append(dict(name=f'{n} (font)',author=a,license=l,url=f'https://github.com/google/fonts/tree/main/{"ofl" if l.startswith("OFL") else "apache"}/{p}',use='textures: lettering rasterised into the invented poster and pavement-lid art (public/tex/decals); the font file itself is not shipped'))
    C.append(dict(name='Bright stars from Wikidata', author='Wikidata contributors', license='CC0-1.0', url='https://www.wikidata.org/wiki/Wikidata:Licensing', use='Equatorial positions, visual magnitudes and colours for public/tex/env/stars.gbin, selected and converted by GARÚA'))
    for i in sorted(os.path.basename(p)[:-5] for p in glob.glob(f'{SRC}/hdri/*.json')):
        j=json.load(open(_get(f'https://api.polyhaven.com/info/{i}',f'{SRC}/hdri/info/{i}.json'))); C.append(dict(name=j['name'],author=', '.join(j['authors']),license='CC0-1.0',url=f'https://polyhaven.com/a/{i}',use='textures: reference sky for the lit contact sheets only, not shipped'))
    o=f'{ROOT}/docs/credits/textures.json'; os.makedirs(os.path.dirname(o),exist_ok=True); open(o,'w').write(json.dumps(C,indent=1,ensure_ascii=False)+'\n'); print(o,len(C),collections.Counter(x['license'] for x in C))
