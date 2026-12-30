"""How a distant plant looks compared with the truth: LOD0 rendered several times finer and averaged.  Calibrates impostor.py and far.py and reports the quality of every LOD.
python match.py id[:variant] ... [--ppm 36,15,8] [--lods 0,1,2,3,i]      i = octahedral picture, drawn like the game does (one frame per pixel, temporal average), without a shadow on itself
Every line: opacity (1 = as dense as the truth) | sunlight reflected, r g b | the same for front, side and back light | sky light | contrast inside the crown | rms error of the opacity image"""
import sys, os, math, numpy as np
from gpu import *; import gpu
SUNS=((35,50),(100,62),(165,38)); VIEWS=((.35,2),(2.5,10),(4.6,24)); Y=np.array([0,1.,0])      # sun: degrees from the viewer, elevation
def _shot(pv,eye,at,E,px,d,q,n,taa=False,**k):
    a=0; r=np.array([math.cos(q),0,-math.sin(q)])
    for f in range(n): j=(((f*.754877666)%1-.5)/px*E,((f*.569840296)%1-.5)/px*E) if n>1 else (0,0); a=a+np.minimum(pv.render(eye,at+r*j[0]+Y*j[1],(px,px),fov=math.degrees(2*math.atan(E/2/d)),ss=1,extent=E,centre=at,fog=0,linear=True,time=f+1 if taa else 0,**k),3.)   # 3: single stray samples
    return a/n
def crown(pv,id,name,b,lod,ppm,views=VIEWS,wall=False,n=8,light=True,shadow=True,**x):
    """per view (opacity, [sun radiance front side back], sky radiance), premultiplied, ppm pixels per metre.  lod 'ref' = supersampled LOD0, 'i' = octahedral picture"""
    H=b['max'][1]; E=max(H,b['max'][0]-b['min'][0],b['max'][2]-b['min'][2])*1.06; px=max(8,int(E*ppm)); px+=px%2; d=1080/(2*math.tan(math.radians(30))*ppm); at=np.array([0,H/2,0]); out=[]
    for q,el in views:
        if wall: q=(q-2.5)*.25
        e=math.radians(el); eye=at+np.array([math.sin(q)*math.cos(e),math.sin(e),math.cos(q)*math.cos(e)])*d; k=max(2,int(math.ceil(44/ppm))) if lod=='ref' else 1; kw=dict(n=1 if lod=='ref' else n,taa=lod=='i',shadow=shadow,**x); rs=lambda a:a.reshape(px,k,px,k,-1).mean((1,3)) if k>1 else a.reshape(px,px,-1); go=lambda **a:rs(_shot(pv,eye,at,E,px*k,d,q,**kw,**a)); pv.clear(); pv.imps=[]; no=(0,0,0)
        if light: bg=_shot(pv,eye,at,E,px,d,q,1,sun_c=no)
        if lod=='i': pv.imp(id,name,(0,0,0))
        else: pv.add(name,0 if lod=='ref' else lod)
        o=go(mode=5)[...,0]
        if not light: out.append((o,[],None)); continue
        A=go(sun_c=no); S=[]
        for a,h in SUNS: a,h=q+math.radians(a),math.radians(h); S.append(go(sun=(math.sin(a)*math.cos(h),math.sin(h),math.cos(a)*math.cos(h)))-A)
        out.append((o,S,A-bg*(1-o[...,None])))
    pv.clear(); pv.imps=[]; return out
class R:
    """a against the reference r, both from crown()"""
    def __init__(s,a=(),r=()):
        c=lambda x,o:np.maximum(x.sum((0,1))/max(o.sum(),1e-6),1e-5); s.o=[float(x[0].sum()/max(y[0].sum(),1e-6)) for x,y in zip(a,r)]; s.e=[float(np.sqrt(((x[0]-y[0])**2).mean()/max((y[0]**2).mean(),1e-9))) for x,y in zip(a,r)]; s.s=[];s.a=[];s.c=[]
        def sd(l,o): m=o>.5; m=m if m.sum()>20 else o>.15; v=l.mean(-1)[m]/o[m]; return v.std()/max(v.mean(),1e-6)
        for x,y in zip(a,r):
            if len(x[1]): s.s.append([np.log(c(u,x[0])/c(v,y[0])) for u,v in zip(x[1],y[1])]); s.a.append(np.log(c(x[2],x[0])/c(y[2],y[0]))); s.c.append(np.mean([sd(u+x[2],x[0])/max(sd(v+y[2],y[0]),1e-6) for u,v in zip(x[1],y[1])]))
    def __add__(s,t): q=R(); [setattr(q,k,getattr(s,k)+getattr(t,k)) for k in 'oesac']; return q
    opacity=property(lambda s:float(np.mean(s.o))); err=property(lambda s:float(np.mean(s.e))); sun=property(lambda s:np.exp(np.mean(s.s,(0,1)))); by=property(lambda s:np.exp(np.mean(s.s,(0,2)))); sky=property(lambda s:float(np.exp(np.mean(s.a)))); contrast=property(lambda s:float(np.mean(s.c)))
    def __str__(s): f=lambda v:'/'.join(f'{q:.2f}' for q in v); return f'{s.opacity:.2f} sun {f(s.sun)} ({f(s.by)}) sky {s.sky:.2f} c{s.contrast:.2f} e{s.err:.2f}' if s.s else f'{s.opacity:.2f} e{s.err:.2f}'
def total(l): t=R(); [t:=t+q for q in l]; return t
if __name__=='__main__':
    import argparse, facts; from imp_test import PV
    p=argparse.ArgumentParser(); p.add_argument('ids',nargs='*'); p.add_argument('--ppm',default='36,15,8'); p.add_argument('--lods',default='0,1,2,3,i'); p.add_argument('--dark',action='store_true'); a=p.parse_args(); pv=PV()
    def one(s):
        id,_,v=s.partition(':'); f=os.path.join(ROOT,'public/models/veg',id+'.gmdl'); m=read_gbin(f)[0]; pv.load(f); ms=[x for x in m['models'] if not v or x['name'].endswith('_v'+v)]; w=lambda x:x['meta'].get('form')=='wall'
        for ppm in [float(q) for q in a.ppm.split(',')]:
            L=[]; r=[crown(pv,id,x['name'],x['bounds'],'ref',ppm,wall=w(x),light=not a.dark) for x in ms]
            for l in a.lods.split(','):
                if l=='i' and id not in facts.IMP or l!='i' and int(l)>=len(ms[0]['lods']): continue
                L.append(f"{l}: {total([R(crown(pv,id,x['name'],x['bounds'],l if l=='i' else int(l),ppm,wall=w(x),light=not a.dark),y) for x,y in zip(ms,r)])}")
            print(f'{s} {ppm:g} px/m ({1080/(2*math.tan(math.radians(30))*ppm):.0f} m)',*L,sep='\n   ',flush=True)
    gpu.guard(a.ids or facts.IMP,one)
