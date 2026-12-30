"""Cached CC0 downloads for props_custom.  acg(id) -> {map:path}   ph(id) -> {map:path}   font(family,wght)->path
Run directly to pre-fetch every source named in texlib.SRC and every font in FONTS."""
import os, json, io, zipfile, urllib.request, urllib.parse, re, sys, time
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../../..')); SRC=ROOT+'/assets_src/props_custom'
UA={'User-Agent':'Mozilla/5.0 (generic asset fetcher)'}
def get(u,tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=90).read()
        except Exception as e:
            if i==tries-1: raise
            time.sleep(2+3*i)
def acg(i,res='1K'):
    d=f'{SRC}/acg/{i}'; m={}
    if not os.path.isdir(d) or not os.listdir(d):
        os.makedirs(d,exist_ok=True); z=zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={i}_{res}-JPG.zip')))
        for n in z.namelist():
            b=os.path.basename(n)
            if b.lower().endswith('.jpg') and b==os.path.basename(b): open(f'{d}/{b}','wb').write(z.read(n))
    for f in os.listdir(d):
        for k,s in (('albedo','_Color'),('normal','_NormalGL'),('rough','_Roughness'),('metal','_Metalness'),('ao','_AmbientOcclusion'),('height','_Displacement'),('opacity','_Opacity')):
            if s+'.' in f: m[k]=f'{d}/{f}'
    return m
def ph(i,res='1k'):
    d=f'{SRC}/ph/{i}'; os.makedirs(d,exist_ok=True); ix=f'{d}/files.json'
    if not os.path.exists(ix): open(ix,'wb').write(get(f'https://api.polyhaven.com/files/{i}'))
    j=json.load(open(ix)); m={}
    for k,ks in (('albedo',('Diffuse','diff_png','col_01','col_1','Color')),('normal',('nor_gl',)),('rough',('Rough',)),('ao',('AO',)),('height',('Displacement',)),('metal',('Metal',)),('opacity',('Mask','Alpha'))):
        for q in ks:
            if q in j:
                r=j[q].get(res) or j[q].get('2k'); f=r.get('jpg') or r.get('png'); p=f'{d}/{k}.{"jpg" if "jpg" in r else "png"}'
                if not os.path.exists(p): open(p,'wb').write(get(f['url']))
                m[k]=p; break
    return m
FONTS={'Oswald':(400,600,700),'Bebas Neue':(400,),'Anton':(400,),'Barlow Condensed':(400,500,600,700,800),'Barlow':(400,600,700),'Archivo Black':(400,),'Archivo Narrow':(400,700),'Lobster':(400,),'Pacifico':(400,),
 'Fredoka':(400,600,700),'Baloo 2':(500,700,800),'Bangers':(400,),'Titan One':(400,),'Luckiest Guy':(400,),'Righteous':(400,),'Playfair Display':(400,700,900),'Abril Fatface':(400,),'Alfa Slab One':(400,),
 'Permanent Marker':(400,),'Caveat Brush':(400,),'Caveat':(400,700),'Roboto Condensed':(400,700),'Inter':(400,500,600,700,800),'DM Serif Display':(400,),'Shrikhand':(400,),'Ultra':(400,),'Sigmar One':(400,),'Chewy':(400,),
 'Yellowtail':(400,),'Kaushan Script':(400,),'Monoton':(400,),'Overpass':(400,600,700,800),'Overpass Mono':(400,700),'Share Tech Mono':(400,),'Libre Barcode 128':(400,),'Merriweather':(400,700),'Lora':(400,700),'Rubik':(400,500,700,900),
 'Bungee':(400,),'Passion One':(400,700),'Rye':(400,),'Limelight':(400,),'Black Ops One':(400,),'Press Start 2P':(400,),'Orbitron':(500,800),'Great Vibes':(400,),'UnifrakturCook':(700,),'Old Standard TT':(400,700),'Teko':(500,700),'Saira Condensed':(500,700,900)}
def fonts():
    d=f'{SRC}/fonts'; css=[]; lic={}
    for fam,ws in FONTS.items():
        for w in ws:
            p=f'{d}/{fam.replace(" ","")}-{w}.ttf'
            if not os.path.exists(p):
                c=get('https://fonts.googleapis.com/css2?family=%s:wght@%d'%(urllib.parse.quote_plus(fam),w)).decode(); u=re.findall(r'url\((https:[^)]+\.ttf)\)',c)
                open(p,'wb').write(get(u[-1]))
            css.append("@font-face{font-family:'%s';font-weight:%d;src:url('%s')}"%(fam,w,p))
    open(f'{d}/fonts.css','w').write('\n'.join(css)); return f'{d}/fonts.css'
def font(fam,w=400): return f'{SRC}/fonts/{fam.replace(" ","")}-{w}.ttf'
if __name__=='__main__':
    print(fonts()); sys.path.insert(0,os.path.dirname(__file__)); import concurrent.futures as cf, texlib
    ids=sorted(texlib.sources())
    def one(s):
        k,i=s.split(':')
        try: r=(acg if k=='acg' else ph)(i); return s,sorted(r)
        except Exception as e: return s,'FAIL '+repr(e)
    with cf.ThreadPoolExecutor(5) as ex:
        for s,r in ex.map(one,ids):
            if isinstance(r,str) or 'albedo' not in r: print(s,r)
    print('sources',len(ids))
