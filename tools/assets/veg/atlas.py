"""Leaf-cluster atlases: every region is a 3-D twig / frond / flower mesh rendered orthographically (gpu.Baker) -> public/tex/veg/<id>.gtex
plus the card templates (silhouette-trimmed, depth-displaced grids) used by the model builders."""
import os, sys, math, json, numpy as np, cv2
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import gtex; from geom import norm, orth, grid_idx; from leafscan import enc
from leaves import LIB
CACHE=os.path.join(ROOT,'assets_src/veg/build'); os.makedirs(CACHE,exist_ok=True)
def _pack(sz,S,pad,tries=60):
    """skyline packing of [(w,h)] into S x S -> positions or None (several insertion orders)"""
    n=len(sz); r=np.random.default_rng(5); K=[lambda i:(-sz[i][1],-sz[i][0]),lambda i:(-sz[i][0],-sz[i][1]),lambda i:-sz[i][0]*sz[i][1],lambda i:-max(sz[i])]
    if sum((w+pad)*(h+pad) for w,h in sz)>(S+pad)**2: return None
    for t in range(tries):
        if t<4: o=sorted(range(n),key=K[t])
        else: j=r.uniform(.6,1.4,n); o=sorted(range(n),key=lambda i:-sz[i][t%2]*j[i])
        p=_sky(sz,S,pad,o)
        if p: return p
    return None
def _sky(sz,S,pad,o):
    sky=[(0,0,S)]; pos=[None]*len(sz)
    for i in o:
        w,h=sz[i][0]+pad,sz[i][1]+pad; best=None
        for k in range(len(sky)):
            x=sky[k][0]
            if x+w>S+pad: continue
            y=0;r=w;j=k
            while r>0 and j<len(sky): y=max(y,sky[j][1]); r-=sky[j][2]; j+=1
            if y+h<=S+pad and (best is None or (y+h,x)<best[:2]): best=(y+h,x,y)
        if best is None: return None
        _,x,y=best; pos[i]=(x,y); new=[]; 
        for a,b,c in sky:
            if a+c<=x or a>=x+w: new.append((a,b,c)); continue
            if a<x: new.append((a,b,x-a))
            if a+c>x+w: new.append((x+w,b,a+c-x-w))
        new.append((x,y+h,w)); sky=sorted(new)
    return pos
class Atlas:
    CAP=1024   # the runtime texture pool has few 2048 layers: one 1024 layer per species
    def __init__(s,id,size=1024,nsize=None,osize=None): s.id=id; s.size=min(size,s.CAP); s.nsize=min(nsize or s.size,s.size); s.osize=min(osize or s.size//2,s.size//2); s.reg=[]; s.names={}
    def add(s,name,mesh,res=1.0,R=None,ao=96,aomin=.25,box=None,nscale=1.0):
        """res: relative texel density; R: view rotation applied to the mesh before looking down -Z; box: force (x0,x1,y0,y1)"""
        s.names[name]=len(s.reg); s.reg.append(dict(name=name,mesh=mesh,res=res,R=R,ao=ao,aomin=aomin,box=box,nscale=nscale)); return s.names[name]
    def add_image(s,name,rgb,a,nrm,rough,trans,org,z=None,ao=None):
        """painted region. org=(x of left edge from the pivot.. , width metres); height follows the pixel aspect"""
        h,w=a.shape; W=org[1]; H=W*h/w; s.names[name]=len(s.reg); s.reg.append(dict(name=name,img=(rgb,a,nrm,rough,trans,z,ao),res=1.0,box=(-W/2,W/2,0.,H))); return s.names[name]
    def build(s,pad=8,ss=4,verbose=True):
        from gpu import Baker
        for r in s.reg:
            if 'img' in r: continue
            P=r['mesh']['v'][:,:3]; P=P if r['R'] is None else P@np.asarray(r['R']).T
            if r['box'] is None: a,b=P.min(0),P.max(0); m=.012*max(b[0]-a[0],b[1]-a[1])+.001; r['box']=(a[0]-m,b[0]+m,a[1]-m,b[1]+m)
        lo,hi=20.,60000.
        for _ in range(26):
            k=math.sqrt(lo*hi); sz=[(max(8,int(round((r['box'][1]-r['box'][0])*r['res']*k))),max(8,int(round((r['box'][3]-r['box'][2])*r['res']*k)))) for r in s.reg]; p=_pack(sz,s.size-pad,pad)
            if p: lo=k; best=(p,sz,k)
            else: hi=k
        pos,sz,k=best; S=s.size; A=np.zeros((S,S,3),np.float32); al=np.zeros((S,S),np.float32); N=np.zeros((S,S,3),np.float32); N[...,2]=1; O=np.ones((S,S,4),np.float32); O[...,1]=.6; O[...,2]=0; O[...,3]=.5
        alb,nrm=LIB.layers(); bk=Baker(alb,nrm); meta=[]
        for r,(x,y),(w,h) in zip(s.reg,pos,sz):
            x+=pad//2; y+=pad//2; b=bk.bake(r['mesh'],*r['box'],w,h,R=r['R'],ss=ss,ao=r['ao'],nscale=r['nscale']) if 'img' not in r else s._img(r,w,h); q=(slice(y,y+h),slice(x,x+w)); a=b['alpha']; m=a>.02
            zz=b['z']; zr=max(float(np.abs(zz[m]).max()) if m.any() else 1e-3,1e-3); A[q]=b['albedo']; al[q]=a; N[q]=b['normal']; O[q]=np.stack([r.get('aomin',.25)+(1-r.get('aomin',.25))*np.clip(b['ao'],0,1)**.8,b['rough'],b['trans'],.5+.5*np.clip(zz/zr,-1,1)],-1)
            z=zz.copy(); 
            if m.any(): i=ndi.distance_transform_edt(~m,return_distances=False,return_indices=True); z=z[i[0],i[1]]
            f=max(1,max(w,h)//160); meta.append(dict(name=r['name'],uv=[x/S,y/S,(x+w)/S,(y+h)/S],box=[float(v) for v in r['box']],a=cv2.resize(a,(max(4,w//f),max(4,h//f)),interpolation=cv2.INTER_AREA),z=cv2.resize(cv2.GaussianBlur(z,(0,0),max(1.,min(w,h)/18)),(max(4,w//f),max(4,h//f)),interpolation=cv2.INTER_AREA),cov=float(a.mean()),px=[w,h]))
        i=ndi.distance_transform_edt(al<.35,return_distances=False,return_indices=True); A=A[i[0],i[1]]; N=N[i[0],i[1]]; O=O[i[0],i[1]]
        # keep far-from-leaf texels at the region mean so that low mips do not smear one colour
        alb8=np.concatenate([(enc(A)*255+.5).clip(0,255).astype(np.uint8),(al[...,None]*255+.5).clip(0,255).astype(np.uint8)],-1)
        n=N/np.maximum(np.linalg.norm(N,axis=-1,keepdims=True),1e-6); n8=((n*.5+.5)*255+.5).clip(0,255).astype(np.uint8); o8=(O*255+.5).clip(0,255).astype(np.uint8)
        rs=lambda im,q:im if im.shape[0]==q else cv2.resize(im,(q,q),interpolation=cv2.INTER_AREA)
        path=os.path.join(ROOT,'public/tex/veg',s.id+'.gtex'); vis=al>.5; extra={'avgAlbedo':[float(v) for v in A[vis].mean(0)],'avgRough':float(O[...,1][vis].mean()),'kind':'gtex','pxPerMetre':float(k),'regions':{m['name']:{'uv':[round(v,5) for v in m['uv']],'size':[round(m['box'][1]-m['box'][0],4),round(m['box'][3]-m['box'][2],4)]} for m in meta}}
        by=gtex.save_map(path,{'albedo':(alb8,'mask'),'normal':(rs(n8,s.nsize),'normal'),'orm':(rs(o8,s.osize),'linear')},extra,.5)
        cv2.imwrite(os.path.join(CACHE,s.id+'_albedo.png'),alb8[...,[2,1,0,3]]); np.save(os.path.join(CACHE,s.id+'_regions.npy'),np.array(meta,dtype=object),allow_pickle=True)
        if verbose: print(f'atlas {s.id} {S}px {k:.0f}px/m {len(meta)} regions packed {sum(w*h for w,h in sz)/S/S:.2f} cov {al.mean():.2f} avg {np.round(extra["avgAlbedo"],3)} {by/1e6:.1f}MB',flush=True)
        return Cards(s.id,meta)
def _img(r,w,h):
    c,a,n,ro,tr,z,ao=r['img']; f=lambda x:cv2.resize(np.ascontiguousarray(x).astype(np.float32),(w,h),interpolation=cv2.INTER_AREA if x.shape[1]>w else cv2.INTER_CUBIC); xy=f(n[...,:2]); nz=np.sqrt(np.clip(1-(xy**2).sum(-1),.05,1)) if np.abs(xy).max()<=1 else 1/np.sqrt(1+(xy**2).sum(-1)); xy=xy if np.abs(xy).max()<=1 else xy*nz[...,None]
    one=np.ones((h,w),np.float32); return dict(albedo=np.clip(f(c),0,1),alpha=np.clip(f(a),0,1),normal=np.concatenate([xy,nz[...,None]],-1),ao=one if ao is None else f(ao),trans=f(tr),rough=f(ro),z=one*1e-4 if z is None else f(z))
Atlas._img=staticmethod(_img)
def load_cards(id): return Cards(id,list(np.load(os.path.join(CACHE,id+'_regions.npy'),allow_pickle=True)))
class Cards:
    def __init__(s,id,meta): s.id=id; s.m=meta; s.names={m['name']:i for i,m in enumerate(meta)}; s._t={}
    def ids(s,prefix): return [i for i,m in enumerate(s.m) if m['name'].startswith(prefix)]
    def template(s,r,nu,nv,thr=.12):
        """trimmed grid: x (nv+1,nu+1), y, z, u, v in metres / atlas uv"""
        k=(r,nu,nv)
        if k in s._t: return s._t[k]
        m=s.m[r]; a=m['a']; H,W=a.shape; x0,x1,y0,y1=m['box']; rows=np.any(a>thr,1); ys=np.nonzero(rows)[0]; top,bot=(ys[0],ys[-1]+1) if len(ys) else (0,H); yb=bot+(top-bot)*np.linspace(0,1,nv+1)
        L=np.zeros(nv);R=np.zeros(nv)
        for j in range(nv):
            q=a[int(math.floor(min(yb[j],yb[j+1]))):int(math.ceil(max(yb[j],yb[j+1])))]; c=np.nonzero(np.any(q>thr,0))[0]; L[j],R[j]=(c[0],c[-1]+1) if len(c) else (W*.45,W*.55)
        Lb=np.array([L[max(0,j-1):j+1].min() if j<nv else L[-1] for j in range(nv+1)]); Rb=np.array([R[max(0,j-1):j+1].max() if j<nv else R[-1] for j in range(nv+1)])
        u=np.linspace(0,1,nu+1); px=Lb[:,None]+(Rb-Lb)[:,None]*u; py=np.repeat(yb[:,None],nu+1,1); z=ndi.map_coordinates(m['z'],[np.clip(py,0,H-1),np.clip(px,0,W-1)],order=1)
        U0,V0,U1,V1=m['uv']; t=dict(x=x0+(x1-x0)*px/W,y=y1+(y0-y1)*py/H,z=z,u=U0+(U1-U0)*px/W,v=V0+(V1-V0)*py/H); s._t[k]=t; return t
    def area(s,r): m=s.m[r]; return (m['box'][1]-m['box'][0])*(m['box'][3]-m['box'][2])*m['cov']
    def cards(s,rid,base,d,n,scale=1.,nu=2,nv=2,curl=0.,fold=0.,zamp=1.,mirror=None,wx=1.):
        """instances of regions rid (N,). returns pos (N,K,3) nrm (N,K,3) uv (N,K,2) t (N,K) 0..1 along the card, idx"""
        rid=np.atleast_1d(rid); N=len(rid); K=(nu+1)*(nv+1); base,d,n=[np.broadcast_to(np.asarray(a,float),(N,3)) for a in(base,d,n)]; d=norm(d); n=orth(n,d); sd=np.cross(d,n); b=lambda a:np.broadcast_to(np.asarray(a,float),(N,))
        scale,curl,fold,zamp,wx=b(scale),b(curl),b(fold),b(zamp),b(wx); T=[s.template(int(r),nu,nv) for r in rid] if N<64 else None
        if T is None: uq,iv=np.unique(rid,return_inverse=True); TT=[s.template(int(r),nu,nv) for r in uq]; g=lambda k:np.stack([t[k] for t in TT])[iv]
        else: g=lambda k:np.stack([t[k] for t in T])
        x,y,z,u,v=[g(k) for k in 'xyzuv']; sc=scale[:,None,None]; x=x*sc*wx[:,None,None]; h=np.array([max(1e-4,m['box'][3]) for m in s.m])[rid][:,None,None]*sc; y=y*sc; z=z*sc*zamp[:,None,None]+np.abs(x)*np.tan(fold)[:,None,None]
        mi=np.zeros(N,bool) if mirror is None else np.asarray(mirror,bool); x=np.where(mi[:,None,None],-x,x); c=np.where(np.abs(curl)<1e-3,1e-3,curl)[:,None,None]; th=c*y/h; Y=h*np.sin(th)/c+z*np.sin(th); Z=-h*(1-np.cos(th))/c+z*np.cos(th)
        P=base[:,None,None]+x[...,None]*sd[:,None,None]+Y[...,None]*d[:,None,None]+Z[...,None]*n[:,None,None]
        du=np.gradient(P,axis=2); dv=np.gradient(P,axis=1); nr=norm(np.cross(du,dv))*np.where(mi,-1,1)[:,None,None,None]; I=grid_idx(N,nu,nv).reshape(N,-1,3); I=np.where(mi[:,None,None],I[:,:,[0,2,1]],I)
        t=np.clip(y/h,0,1); return P.reshape(N,K,3),nr.reshape(N,K,3),np.stack([u,v],-1).reshape(N,K,2),t.reshape(N,K),I.reshape(-1,3)
def sheet(id,out,size=1100):
    im=cv2.imread(os.path.join(CACHE,id+'_albedo.png'),-1).astype(np.float32); a=im[...,3:]/255; o=im[...,:3]*a+np.array([95,80,75])*(1-a); cv2.imwrite(out,cv2.resize(o,(size,size),interpolation=cv2.INTER_AREA))
