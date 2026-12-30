"""GTEX: GBIN with meta {"kind":"gtex","maps":{map:{"format","width","height","mips"}}} and arrays "<map>.<mip>".
make_set(out, albedo=, normal=, rough=, metal=, ao=, height=, orm=, opacity=, size=1024, orm_size=None)  -- inputs: path | np.uint8 array | float scalar 0..1
  albedo -> bc7-rgba-unorm-srgb (a = opacity if given else 1), normal (OpenGL +Y) -> bc5-rg-unorm, orm -> bc7-rgba-unorm (r=ao g=rough b=metal a=height)
save_map(out, {name:(array HxWx4 uint8, 'srgb'|'linear'|'normal'|'mask')})  -- generic.  CLI: python gtex.py out.gtex --albedo a.jpg --normal n.png ... --size 1024"""
import sys, os, numpy as np, cv2, etcpak
sys.path.insert(0,os.path.dirname(__file__)); from gbin import write_gbin, read_gbin
def load(x,size=None,ch=3):
    if isinstance(x,(int,float)): s=size or 4; return np.full((s,s,ch),int(round(np.clip(x,0,1)*255)),np.uint8)
    if isinstance(x,str):
        a=cv2.imread(x,cv2.IMREAD_UNCHANGED)
        if a is None:
            from PIL import Image; a=np.asarray(Image.open(x)); a=a if a.ndim==2 else a[...,[2,1,0]+([3] if a.shape[2]==4 else [])]
        if a.dtype==np.uint16: a=(a/257).astype(np.uint8)
        elif a.dtype in(np.float32,np.float64): a=(np.clip(a,0,1)*255).astype(np.uint8)
        if a.ndim==3: a=cv2.cvtColor(a,cv2.COLOR_BGRA2RGBA if a.shape[2]==4 else cv2.COLOR_BGR2RGB)
    else: a=np.asarray(x)
    if a.ndim==2: a=a[...,None]
    if ch==1: a=a[...,:1]
    elif a.shape[2]==1: a=np.repeat(a,ch,2)
    elif a.shape[2]>ch: a=a[...,:ch]
    if size and (a.shape[0]!=size or a.shape[1]!=size):
        a=cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA if a.shape[0]>size else cv2.INTER_CUBIC)
        if a.ndim==2: a=a[...,None]
    return a
_S=np.where(np.arange(256)/255<=0.04045,np.arange(256)/255/12.92,((np.arange(256)/255+0.055)/1.055)**2.4).astype(np.float32)
def _enc(l): return np.clip(np.where(l<=0.0031308,l*12.92,1.055*np.power(np.maximum(l,1e-9),1/2.4)-0.055)*255+0.5,0,255).astype(np.uint8)
def mips(a,kind,cut=None):
    """yield mip chain down to 4x4 (block size). srgb filtered linearly, normals renormalised, mask coverage preserved"""
    h,w=a.shape[:2]; out=[a]
    f=a.astype(np.float32)
    if kind in('srgb','mask'): f=np.concatenate([_S[a[...,:3]],a[...,3:4]/255.0],2).astype(np.float32); cov=(f[...,3]>(cut or .5)).mean()
    elif kind=='normal': f=f[...,:3]/127.5-1
    while h>4 and w>4:
        if kind=='mask':
            al=np.maximum(f[...,3:4],1e-3); f=np.concatenate([f[...,:3]*al,al],2)
        f=(f[0::2,0::2]+f[1::2,0::2]+f[0::2,1::2]+f[1::2,1::2])*0.25; h//=2; w//=2
        if kind=='mask': f=np.concatenate([f[...,:3]/np.maximum(f[...,3:4],1e-3),f[...,3:4]],2)
        if kind=='srgb': out.append(np.concatenate([_enc(f[...,:3]),(f[...,3:4]*255+.5).astype(np.uint8)],2))
        elif kind=='mask':
            lo,hi=0.2,4.0
            for _ in range(12):
                m=(lo+hi)/2
                if (np.clip(f[...,3]*m,0,1)>(cut or .5)).mean()<cov: lo=m
                else: hi=m
            out.append(np.concatenate([_enc(f[...,:3]),(np.clip(f[...,3:4]*hi,0,1)*255+.5).astype(np.uint8)],2))
        elif kind=='normal':
            n=f/np.maximum(np.linalg.norm(f,axis=2,keepdims=True),1e-6); out.append(np.clip((n+1)*127.5+.5,0,255).astype(np.uint8))
        else: out.append(np.clip(f+.5,0,255).astype(np.uint8))
    return out
FMT={'srgb':'bc7-rgba-unorm-srgb','mask':'bc7-rgba-unorm-srgb','linear':'bc7-rgba-unorm','normal':'bc5-rg-unorm'}
def _rgba(a): return a if a.shape[2]==4 else np.concatenate([a,np.full(a.shape[:2]+(4-a.shape[2],),255,np.uint8)],2)
def encode(a,kind,cut=None):
    r=[]
    for m in mips(a if kind=='normal' else _rgba(a),kind,cut):
        b=np.ascontiguousarray(_rgba(m)); h,w=b.shape[:2]
        # etcpak reads RGBA; bc5 takes R,G
        r.append(np.frombuffer(etcpak.compress_bc5(b.tobytes(),w,h) if kind=='normal' else etcpak.compress_bc7(b.tobytes(),w,h),np.uint8))
    return r
def save_map(out,maps,extra=None,cut=None):
    meta={'kind':'gtex','maps':{}, **(extra or {})}; arr={}
    for n,(a,k) in maps.items():
        lv=encode(a,k,cut); meta['maps'][n]={'format':FMT[k],'width':int(a.shape[1]),'height':int(a.shape[0]),'mips':len(lv)}
        for i,b in enumerate(lv): arr[f'{n}.{i}']=b
    # small mips first: the game fetches the first 64 KB (whole mip tail of all maps) and streams the big mips only when needed
    return write_gbin(out,meta,dict(sorted(arr.items(),key=lambda e:e[1].size)))
def make_set(out,albedo=0.5,normal=None,rough=0.8,metal=0.0,ao=1.0,height=0.5,orm=None,opacity=None,size=1024,orm_size=None,extra=None,cut=0.5):
    os_=orm_size or size; al=load(albedo,size,3)
    has_a=opacity is not None
    a=np.concatenate([al,load(opacity,size,1) if has_a else np.full((size,size,1),255,np.uint8)],2)
    maps={'albedo':(a,'mask' if has_a else 'srgb')}
    maps['normal']=(load(normal,size,3) if normal is not None else np.full((8,8,3),(128,128,255),np.uint8),'normal')
    if orm is not None: o=np.concatenate([load(orm,os_,3),load(height,os_,1)],2)
    else: o=np.concatenate([load(ao,os_,1),load(rough,os_,1),load(metal,os_,1),load(height,os_,1)],2)
    maps['orm']=(o,'linear'); lin=_S[al].reshape(-1,3).mean(0)
    return save_map(out,maps,{'avgAlbedo':[float(x) for x in lin],'avgRough':float(o[...,1].mean()/255),**(extra or {})},cut)
if __name__=='__main__':
    import argparse; p=argparse.ArgumentParser(); p.add_argument('out')
    for k in('albedo','normal','rough','metal','ao','height','orm','opacity'): p.add_argument('--'+k)
    p.add_argument('--size',type=int,default=1024); p.add_argument('--orm_size',type=int); a=vars(p.parse_args()); out=a.pop('out')
    a={k:(float(v) if isinstance(v,str) and v.replace('.','',1).isdigit() else v) for k,v in a.items() if v is not None}; print(out,make_set(out,**a))
