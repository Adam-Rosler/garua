#!/usr/bin/env python
"""Credits that pack.py cannot derive from the catalog: fonts printed into the labels/pictures, panoramas the photographs were cropped from, map data.
Licence and designer of every font family are read from the METADATA.pb of the google/fonts repository.   credits_extra.py -> credits_extra.json (cached, merged by pack.py)"""
import os, re, json, urllib.request, urllib.error
import art
HERE=os.path.dirname(os.path.abspath(__file__)); PANO=art.ROOT+'/assets_src/props_ph/_pano'; OUT=HERE+'/credits_extra.json'
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-pipeline/1.0'}),timeout=60).read().decode()
def font(f):
    d=f.lower().replace(' ','')
    for l in('ofl','apache','ufl'):
        try: t=get(f'https://raw.githubusercontent.com/google/fonts/main/{l}/{d}/METADATA.pb')
        except urllib.error.HTTPError: continue
        lic=re.search(r'license:\s*"(\w+)"',t)[1]; return dict(name=f'{f} (font)',author=re.search(r'designer:\s*"([^"]+)"',t)[1],license={'OFL':'OFL-1.1','APACHE2':'Apache-2.0'}[lic],url=f'https://fonts.google.com/specimen/{f.replace(" ","+")}',use='props_ph: lettering printed into label, book and picture textures')
    raise SystemExit('no licence found for '+f)
def pano(n):
    i=json.loads(get(f'https://api.polyhaven.com/info/{n}')); return dict(name=i['name']+' (HDRI)',author=', '.join(i['authors']),license='CC0-1.0',url=f'https://polyhaven.com/a/{n}',use='props_ph: photographs and paintings of the picture library are crops of this panorama')
if __name__=='__main__':
    old={c['name']:c for c in json.load(open(OUT))} if os.path.exists(OUT) else {}; out=[]
    for f in art.FAMS: out.append(old.get(f'{f} (font)') or font(f))
    have={c['url'].split('/')[-1]:c for c in old.values()}
    for n in sorted(q[:-4] for q in os.listdir(PANO) if q.endswith('.jpg')): out.append(have.get(n) or pano(n))
    out.append(dict(name='OpenStreetMap',author='OpenStreetMap contributors',license='ODbL-1.0',url='https://www.openstreetmap.org/copyright',use='props_ph: streets and coastline of the printed map mapa_miraflores'))
    json.dump(out,open(OUT,'w'),indent=1,ensure_ascii=False); L={}; [L.setdefault(c['license'],[]).append(c['name']) for c in out]; print({k:len(v) for k,v in L.items()}); print(L.get('Apache-2.0'))
