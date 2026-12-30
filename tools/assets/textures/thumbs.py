"""Preview thumbnails for choosing sources (never shipped). -> assets_src/textures/thumbs/{ph,acg}/<id>.jpg ; then sheets by category.
usage: thumbs.py fetch | thumbs.py sheet <out.jpg> <ph|acg> <regex on category or id> [cols] [px]"""
import sys, os, json, re, concurrent.futures as cf, requests, io
from PIL import Image, ImageDraw, ImageFont
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..')); T=os.path.join(ROOT,'assets_src/textures/thumbs')
H={'User-Agent':'garua-asset-build/1.0'}
def ph(): return json.load(open(os.path.join(ROOT,'geo/raw/ph_textures.json')))
def acg(): return json.load(open(os.path.join(ROOT,'assets_src/textures/index/acg.json')))
def get(job):
    url,out=job
    if os.path.exists(out) and os.path.getsize(out)>500: return 1
    for _ in range(3):
        try:
            r=requests.get(url,headers=H,timeout=30)
            if r.status_code==200:
                im=Image.open(io.BytesIO(r.content)).convert('RGBA'); bg=Image.new('RGBA',im.size,(255,255,255,255)); bg.alpha_composite(im); bg.convert('RGB').save(out,quality=88); return 1
            if r.status_code==404: return 0
        except Exception: pass
    return 0
def fetch():
    os.makedirs(T+'/ph',exist_ok=True); os.makedirs(T+'/acg',exist_ok=True)
    J=[(v['thumbnail_url'],f'{T}/ph/{k}.jpg') for k,v in ph().items()]
    J+=[(f'https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-JPG-FFFFFF/{k}.jpg',f'{T}/acg/{k}.jpg') for k,v in acg().items() if v['type'] in('Material','Decal','Atlas')]
    with cf.ThreadPoolExecutor(24) as ex: r=list(ex.map(get,J))
    print(len(J),sum(r))
def sheet(out,lib,pat,cols=10,px=190):
    d=ph() if lib=='ph' else acg(); rx=re.compile(pat,re.I)
    ids=[k for k,v in d.items() if rx.search(k) or rx.search((v.get('category') or '') if lib=='ph' else (v['type']+'/'+(v.get('cat') or '')))]
    ids.sort(key=lambda k:(d[k].get('category') or d[k].get('cat') or '',k)); f=ImageFont.truetype('/usr/share/fonts/TTF/DejaVuSans.ttf',11) if os.path.exists('/usr/share/fonts/TTF/DejaVuSans.ttf') else ImageFont.load_default()
    ids=[i for i in ids if os.path.exists(f'{T}/{lib}/{i}.jpg')]; rows=(len(ids)+cols-1)//cols; S=Image.new('RGB',(cols*px,rows*(px+26)),(30,30,30)); D=ImageDraw.Draw(S)
    for n,i in enumerate(ids):
        im=Image.open(f'{T}/{lib}/{i}.jpg').resize((px-4,px-4),Image.LANCZOS); x,y=(n%cols)*px,(n//cols)*(px+26); S.paste(im,(x+2,y+2))
        dm=d[i].get('dimensions') if lib=='ph' else d[i].get('dim'); s=(f'{dm[0]/1000:.1f}m' if lib=='ph' else f'{(dm[0] or 0)/100:.2f}x{(dm[1] or 0)/100:.2f}m'); D.text((x+3,y+px-2),i[:27],font=f,fill=(255,255,255)); D.text((x+3,y+px+10),s,font=f,fill=(255,200,80))
    S.save(out,quality=85); print(out,len(ids),S.size)
if __name__=='__main__':
    if sys.argv[1]=='fetch': fetch()
    else: sheet(sys.argv[2],sys.argv[3],sys.argv[4],*(int(x) for x in sys.argv[5:]))
