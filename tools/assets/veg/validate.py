"""Quality report of the shipped plants.  python validate.py [id ...] [--sheet out.jpg id id ...]
Per species -> assets_src/veg/build/report/<id>.json: every LOD and the octahedral picture against a supersampled LOD0 (match.py) at the distance where the level takes over, and the depth complexity
(layers of alpha tested triangles behind a covered pixel, no depth test = upper bound of the overdraw).  Strip <id>.jpg: both sides of every LOD change at the true distance and pixel size (1080 lines, 60 degrees,
8 jittered frames like TAA), enlarged to one height: left = finer level, right = the level that replaces it.  doc.py puts the numbers into docs/formats/veg.md, --sheet joins strips."""
import os, sys, json, math, numpy as np
from gpu import *; import gpu, facts, grade; from match import crown, R, total, _shot, Y; from PIL import Image, ImageDraw
OUT=os.path.join(ROOT,'assets_src/veg/build/report'); PX=935.3      # pixels per radian-metre: 1080/(2 tan 30)
SKY=dict(up=(.42,.60,.95),hor=(.80,.86,.92),gnd=(.20,.18,.155)); _K=None; NV=int(os.environ.get('VEG_NV','2'))      # variants measured per tree; one for the small plants
def tone(c):
    """display colour as in the game on a clear day: sunlit concrete (albedo .35) = 200"""
    global _K
    if _K is None:
        w=np.array([3.6,3.25,2.75])*math.sin(math.radians(45))/math.pi+np.array(SKY['up'])*.5+np.array(SKY['hor'])*.5; wb=(w[1]/w)**.35; lo,hi=.01,100.
        for _ in range(50): m=math.sqrt(lo*hi); lo,hi=(m,hi) if float(grade.disp(w*wb*.35*m)@grade.LW)<200/255 else (lo,m)
        _K=wb*lo
    return (grade.disp(np.maximum(c,0)*_K)*255+.5).astype(np.uint8)
def picture(pv,id,m,lod,ppm,q,el,sun,size,n=8):
    b=m['bounds']; H=b['max'][1]; E=size; px=max(8,int(E*ppm)); px+=px%2; d=PX/ppm; e=math.radians(el); at=np.array([0,H/2,0]); eye=at+np.array([math.sin(q)*math.cos(e),math.sin(e),math.cos(q)*math.cos(e)])*d; pv.clear(); pv.imps=[]
    pv.imp(id,m['name'],(0,0,0)) if lod=='i' else pv.add(m['name'],lod); a,h=q+math.radians(sun[0]),math.radians(sun[1]); return _shot(pv,eye,at,E,px,d,q,n,taa=lod=='i',sun=(math.sin(a)*math.cos(h),math.sin(h),math.cos(a)*math.cos(h)),**SKY)
def levels(id,m): L=[l['maxDist'] for l in m['lods']]; s=[(0,1,L[0]),(1,2,L[1])]; return s+([(2,'i',min(L[2],230.))] if id in facts.IMP else [])
def strip(pv,id,m,H=300,q=.35,el=4):
    b=m['bounds']; size=max(b['max'][1],b['max'][0]-b['min'][0],b['max'][2]-b['min'][2])*1.04; rows=[]
    for sun in((40,48),(160,34)):
        r=[]
        for a,c,d in levels(id,m):
            for l in(a,c): im=Image.fromarray(tone(picture(pv,id,m,l,PX/d,q if m['meta'].get('form')!='wall' else .2,el,sun,size))); im=im.resize((H,H),Image.LANCZOS if im.width>H else Image.BICUBIC); ImageDraw.Draw(im).text((4,2),f"{'pic' if l=='i' else 'LOD%d'%l} {d:.0f} m",fill=(0,0,0)); r.append(np.asarray(im))
            r.append(np.full((H,6,3),255,np.uint8))
        rows.append(np.concatenate(r[:-1],1))
    return np.concatenate(rows,0)
def layers(pv,id,m,lod,ppm):
    b=m['bounds']; H=b['max'][1]; E=max(H,b['max'][0]-b['min'][0],b['max'][2]-b['min'][2])*1.04; px=int(np.clip(E*ppm,64,900)); d=PX/ppm; at=np.array([0,H/2,0]); x=[]
    for q,el in((.35,2),(2.5,10)):
        e=math.radians(el); pv.clear(); pv.imps=[]; pv.add(m['name'],lod); a=pv.render(at+np.array([math.sin(q)*math.cos(e),math.sin(e),math.cos(q)*math.cos(e)])*d,at,(px,px),fov=math.degrees(2*math.atan(E/2/d)),ss=1,mode=1,extent=E,centre=at); x.append(a[a>.5])
    x=np.concatenate(x); return [round(float(x.mean()),1),round(float(np.percentile(x,95)),1)]
def one(id,pv):
    f=os.path.join(ROOT,'public/models/veg',id+'.gmdl'); meta,_=read_gbin(f); pv.load(f); M=meta['models']; M=[M[i] for i in np.unique(np.linspace(0,len(M)-1,min(len(M),NV if id in facts.IMP else 1)).round().astype(int))]; wall=lambda m:m['meta'].get('form')=='wall' or facts.F(id)['kind']=='wall'; rep=dict(id=id,levels=[],layers=[]); num=lambda r:dict(opacity=round(r.opacity,2),sun=[round(float(x),2) for x in r.sun],by=[round(float(x),2) for x in r.by],sky=round(r.sky,2),contrast=round(r.contrast,2),err=round(r.err,2))
    for k in range(2+(id in facts.IMP)):
        q=[]
        for m in M: a,c,d=levels(id,m)[k]; ppm=PX/d; ref=crown(pv,id,m['name'],m['bounds'],'ref',ppm,wall=wall(m)); q.append([R(crown(pv,id,m['name'],m['bounds'],l,ppm,wall=wall(m)),ref) for l in(a,c)])
        rep['levels'].append(dict(at=round(float(np.mean([levels(id,m)[k][2] for m in M]))),of=[a,c],a=num(total([x[0] for x in q])),b=num(total([x[1] for x in q]))))
    for l in range(3): rep['layers'].append(layers(pv,id,M[0],l,PX/(max(6.,M[0]['bounds']['max'][1]*1.2) if l==0 else M[0]['lods'][l-1]['maxDist'])))
    os.makedirs(OUT,exist_ok=True); json.dump(rep,open(f'{OUT}/{id}.json','w')); Image.fromarray(strip(pv,id,M[0])).save(f'{OUT}/{id}.jpg',quality=92)
    print(id,*[f"{x['at']} m {x['of'][0]}->{x['of'][1]}: opacity {x['a']['opacity']}->{x['b']['opacity']} sun {x['a']['sun']}->{x['b']['sun']} sky {x['a']['sky']}->{x['b']['sky']} |" for x in rep['levels']],'layers',rep['layers'],flush=True)
def sheet(out,ids):
    I=[Image.open(f'{OUT}/{i}.jpg') for i in ids]; W=max(i.width for i in I); s=Image.new('RGB',(W,sum(i.height+16 for i in I)),(255,255,255)); y=0
    for i,n in zip(I,ids): ImageDraw.Draw(s).text((4,y+2),n,fill=(0,0,0)); s.paste(i,(0,y+16)); y+=i.height+16
    s.save(out,quality=90); print(out,s.size)
if __name__=='__main__':
    a=sys.argv[1:]
    if a and a[0]=='--sheet': sheet(a[1],a[2:])
    else:
        from imp_test import PV; st=[]; gpu.guard([x for x in a if x[0]!='-'] or [i for i in facts.FACTS],lambda i:one(i,(st or st.append(PV()) or st)[0]))
