"""Quick look at shipped files with the WebGPU preview.  python shot.py out.jpg id[:variant,...][@lod] ... [--w 1400] [--h 800] [--dist auto] [--elev 1.7] [--sun x,y,z] [--fig] [--overcast] [--close]"""
import sys, os, math, argparse, numpy as np
from gpu import Preview, save, ROOT
from gbin import read_gbin
def figure(pv):
    """1.75 m grey lathe figure (scale reference only)"""
    prof=[(0,.0),(.10,.02),(.105,.10),(.085,.45),(.115,.52),(.15,.85),(.16,.98),(.155,1.15),(.20,1.38),(.17,1.45),(.06,1.50),(.062,1.55),(.095,1.60),(.10,1.68),(.06,1.74),(0,1.75)]; a=np.linspace(0,2*np.pi,17); P=[];I=[]
    for r,y in prof: P+= [[r*math.cos(t)*1.0,y,r*math.sin(t)*.62] for t in a]
    P=np.array(P); n=17
    for j in range(len(prof)-1):
        for i in range(16): q=j*n+i; I+=[[q,q+n,q+1],[q+1,q+n,q+n+1]]
    I=np.array(I); fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); N=np.zeros_like(P)
    for k in range(3): np.add.at(N,I[:,k],fn)
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); pv.mesh('_fig',P,N,np.zeros((len(P),2)),I,{'baseColor':[.32,.30,.29,1],'roughness':.8})
def main():
    p=argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('ids',nargs='+'); p.add_argument('--w',type=int,default=1400); p.add_argument('--h',type=int,default=800); p.add_argument('--elev',type=float,default=1.7); p.add_argument('--sun',default='.5,.8,.55'); p.add_argument('--mode',type=int,default=0); p.add_argument('--fov',type=float,default=32); p.add_argument('--dist',type=float,default=0); p.add_argument('--gap',type=float,default=1.0); p.add_argument('--at',type=float,default=-1); p.add_argument('--yaw',type=float,default=0.); p.add_argument('--overcast',action='store_true'); p.add_argument('--ss',type=int,default=2); p.add_argument('--wind',type=float,default=0); p.add_argument('--ground',default='.33,.32,.30'); p.add_argument('--exp',type=float,default=1.0); a=p.parse_args()
    pv=Preview(); figure(pv); pv.ground(color=[float(x) for x in a.ground.split(',')]+[1]); x=0; items=[]; hmax=0
    for s in a.ids:
        s,_,l=s.partition('@'); i,_,v=s.partition(':'); ns=pv.load(os.path.join(ROOT,'public/models/veg',i+'.gmdl')); ns=[n for n in ns if not v or n.rsplit('_v',1)[1] in v.split(',')]
        for n in ns:
            b=pv.models[n][0]['bounds']; w=max(-b['min'][0],b['max'][0]); hmax=max(hmax,b['max'][1])
            for L in ([int(q) for q in l.split(',')] if l else [0]): x+=w; items.append((n,L,x)); x+=w+a.gap
    c=x/2; pv.add('_ground')
    for n,L,q in items: pv.add(n,L,(q-c,0,0),a.yaw)
    pv.add('_fig',0,(-c-.6,0,.8)); hmax=max(hmax,1.9); asp=a.w/a.h; t=math.tan(math.radians(a.fov/2)); d=a.dist or max((x/2+.8)/(t*asp),hmax/2/t)*1.10+ (2 if hmax>4 else .5); at=a.at if a.at>=0 else hmax*.48
    kw=dict(sun_c=(.35,.35,.36),up=(.95,1.0,1.08),hor=(.92,.94,.96),gnd=(.22,.21,.19)) if a.overcast else {}
    im=pv.render((0,a.elev,d),(0,at,0),(a.w,a.h),fov=a.fov,ss=a.ss,sun=[float(q) for q in a.sun.split(',')],mode=a.mode,extent=x/2+hmax,centre=(0,hmax/2,0),wind=a.wind,exposure=a.exp,**kw)
    if a.mode==1: m=im>.5; print('overdraw mean over covered px',round(float(im[m].mean()),2),'p95',np.percentile(im[m],95)); im=(np.clip(im/16,0,1)[...,None]*255).astype(np.uint8).repeat(3,2)
    save(im,a.out)
if __name__=='__main__': main()
