"""Texture-space tools for the avatar builder: UV rasteriser, AO bake (embree), cavity from normals, island fill, linear colour transfer, region-aware mips."""
import os, sys, numpy as np, cv2, numba as nb
from scipy import ndimage as ndi
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'../../common')); import gtex
S2L=gtex._S
def to_lin(a): return S2L[a[...,:3]]
def to_srgb(l): return gtex._enc(np.asarray(l,np.float32))
def lum(l): return l[...,0]*.2126+l[...,1]*.7152+l[...,2]*.0722
def sm(a,b,x): t=np.clip((np.asarray(x,np.float32)-a)/(b-a),0,1); return t*t*(3-2*t)
@nb.njit(cache=True)
def _rast(uv,S,tid,bw):
    for t in range(uv.shape[0]):
        x0,y0=uv[t,0,0]*S-.5,uv[t,0,1]*S-.5; x1,y1=uv[t,1,0]*S-.5,uv[t,1,1]*S-.5; x2,y2=uv[t,2,0]*S-.5,uv[t,2,1]*S-.5
        d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(d)<1e-9: continue
        for y in range(max(0,int(np.floor(min(y0,y1,y2)))),min(S-1,int(np.ceil(max(y0,y1,y2))))+1):
            for x in range(max(0,int(np.floor(min(x0,x1,x2)))),min(S-1,int(np.ceil(max(x0,x1,x2))))+1):
                a=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/d; b=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/d; c=1-a-b
                m=min(a,b,c)
                if m>=-1e-4 or (m>-.35 and tid[y,x]<0 and min(a*abs(d),b*abs(d),c*abs(d))>-0.75*max(abs(x0-x1)+abs(y0-y1),abs(x1-x2)+abs(y1-y2),abs(x2-x0)+abs(y2-y0))):
                    a=max(a,0.);b=max(b,0.);c=max(c,0.);s=a+b+c; tid[y,x]=t; bw[y,x,0]=a/s; bw[y,x,1]=b/s; bw[y,x,2]=c/s
def rast(uv,S):
    """uv (T,3,2) -> tri id (S,S) (-1 empty), barycentrics (S,S,3)"""
    tid=np.full((S,S),-1,np.int32); bw=np.zeros((S,S,3),np.float32); _rast(np.asarray(uv,np.float64),S,tid,bw); return tid,bw
def interp(tid,bw,val):
    """val (T,3,...) per corner -> image"""
    s=tid>=0; v=np.asarray(val,np.float32); o=np.zeros(tid.shape+v.shape[2:],np.float32); w=bw[s]; q=v[tid[s]]; o[s]=(q*w.reshape(w.shape+(1,)*(q.ndim-2))).sum(1); return o
def fill(img,cov):
    """nearest-valid fill outside the islands"""
    if cov.all(): return img
    i=ndi.distance_transform_edt(~cov,return_distances=False,return_indices=True); return img[i[0],i[1]]
_scene={}
def vertex_ao(V,F,N,rays=96,dist=.35,seed=1):
    """cosine-weighted ambient occlusion per (vertex,normal). V verts, F tris of the occluder; N (n,3) normals for V"""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    sc=rs.EmbreeScene(); TriangleMesh(sc,V[F].astype(np.float32)); r=np.random.default_rng(seed); u=(np.arange(rays)+.5)/rays; ph=np.arange(rays)*2.399963; ct=np.sqrt(1-u*.96); st=np.sqrt(1-ct*ct); L=np.stack([st*np.cos(ph),st*np.sin(ph),ct],1)
    a=np.where(np.abs(N[:,:1])<.9,[[1.,0,0]],[[0,1.,0]]); T=np.cross(N,a); T/=np.linalg.norm(T,axis=1,keepdims=True); B=np.cross(N,T)
    D=(L[None,:,0:1]*T[:,None]+L[None,:,1:2]*B[:,None]+L[None,:,2:3]*N[:,None]).reshape(-1,3).astype(np.float32); O=np.repeat(V+N*.0025,rays,0).astype(np.float32)
    t=np.empty(len(O),np.float32); bs=400000
    for i in range(0,len(O),bs): q=sc.run(O[i:i+bs],D[i:i+bs],query='DISTANCE'); t[i:i+bs]=q
    h=np.clip(1-t/dist,0,1); h=np.where(t<dist,h**.6,0); return 1-h.reshape(-1,rays).mean(1)
def cavity(nrm,sig=6.):
    """nrm uint8 (S,S,3) OpenGL -> cavity factor (S,S) ~ .55..1.1 : integrates the normal map (Frankot-Chellappa) and compares with its blur"""
    S=nrm.shape[0]; n=nrm.astype(np.float32)/127.5-1; z=np.maximum(n[...,2],.25); p=-n[...,0]/z; q=n[...,1]/z   # dh/dx, dh/dy(down)
    fx=np.fft.rfftfreq(S)*2*np.pi; fy=np.fft.fftfreq(S)*2*np.pi; X,Y=np.meshgrid(fx,fy); P,Q=np.fft.rfft2(p),np.fft.rfft2(q); d=X*X+Y*Y; d[0,0]=1; H=(-1j*X*P-1j*Y*Q)/d; H[0,0]=0; h=np.fft.irfft2(H,s=(S,S)).astype(np.float32)
    k=S/1024; lo=cv2.GaussianBlur(h,(0,0),sig*k); c=(h-lo)/k; return c
def nrm_down(n,S):
    f=n[...,:3].astype(np.float32)/127.5-1
    if f.shape[0]!=S: f=cv2.resize(f,(S,S),interpolation=cv2.INTER_AREA if f.shape[0]>S else cv2.INTER_CUBIC)
    f/=np.maximum(np.linalg.norm(f,axis=2,keepdims=True),1e-6); return np.clip((f+1)*127.5+.5,0,255).astype(np.uint8)
def lin_down(a,S):
    """srgb u8 -> srgb u8 resized in linear light"""
    if a.shape[0]==S: return a
    return to_srgb(cv2.resize(to_lin(a),(S,S),interpolation=cv2.INTER_AREA if a.shape[0]>S else cv2.INTER_CUBIC))
def mode_down(r):
    """2x2 majority of a label image"""
    q=np.stack([r[0::2,0::2],r[0::2,1::2],r[1::2,0::2],r[1::2,1::2]],-1); c=(q[...,None]==q[...,None,:]).sum(-1); return np.take_along_axis(q,c.argmax(-1)[...,None],-1)[...,0]
def encode_orm(rgb,reg,avg=False):
    """bc7 linear mips; rgb averaged, region (alpha) by majority vote"""
    import etcpak; out=[]; f=rgb.astype(np.float32); r=reg
    while True:
        b=np.ascontiguousarray(np.concatenate([np.clip(f+.5,0,255).astype(np.uint8),r[...,None]],2)); out.append(np.frombuffer(etcpak.compress_bc7(b.tobytes(),b.shape[1],b.shape[0]),np.uint8))
        if b.shape[0]<=4: return out
        f=(f[0::2,0::2]+f[1::2,0::2]+f[0::2,1::2]+f[1::2,1::2])*.25; r=((r[0::2,0::2].astype(np.uint16)+r[1::2,0::2]+r[0::2,1::2]+r[1::2,1::2]+2)//4).astype(np.uint8) if avg else mode_down(r)
def save_set(out,albedo,normal,orm,region,mask=False,cut=.4,extra=None,avg=False):
    """albedo (S,S,3|4) u8 srgb, normal (S,S,3) u8, orm (s,s,3) u8, region (s,s) u8"""
    from gbin import write_gbin
    meta={'kind':'gtex','maps':{},**(extra or {})}; arr={}
    a=albedo if albedo.shape[2]==4 else np.concatenate([albedo,np.full(albedo.shape[:2]+(1,),255,np.uint8)],2)
    M={'albedo':(gtex.encode(a,'mask' if mask else 'srgb',cut),gtex.FMT['srgb'],a.shape[0]),'normal':(gtex.encode(normal,'normal'),gtex.FMT['normal'],normal.shape[0]),'orm':(encode_orm(orm,region,avg),gtex.FMT['linear'],orm.shape[0])}
    for n,(lv,f,s) in M.items(): meta['maps'][n]={'format':f,'width':s,'height':s,'mips':len(lv)}
    # small mips first so a range request / early parse can show something
    for i in range(max(len(v[0]) for v in M.values())-1,-1,-1):
        for n,(lv,f,s) in M.items():
            j=i-(max(len(v[0]) for v in M.values())-len(lv))
            if 0<=j: arr[f'{n}.{j}']=lv[j]
    return write_gbin(out,meta,arr)
def tint(lin,w,ratio): return lin*(1+(np.asarray(ratio,np.float32)-1)*w[...,None])
def lab_of(lin): return cv2.cvtColor(np.clip(np.where(lin<=.0031308,lin*12.92,1.055*np.maximum(lin,1e-9)**(1/2.4)-.055),0,1).astype(np.float32),cv2.COLOR_RGB2LAB)
def lab2lin(L):
    s=cv2.cvtColor(np.asarray(L,np.float32).reshape(1,1,3),cv2.COLOR_LAB2RGB)[0,0]; s=np.clip(s,0,1); return np.where(s<=.04045,s/12.92,((s+.055)/1.055)**2.4)
@nb.njit(cache=True)
def _lic(n,dx,dy,L):
    H,W=n.shape; o=np.zeros((H,W),np.float32); wt=np.array([.5+.5*np.cos(np.pi*i/L) for i in range(L)])
    for y in range(H):
        for x in range(W):
            t=n[y,x]; w=1.
            for sg in (1.,-1.):
                px,py=float(x),float(y); ux,uy=dx[y,x]*sg,dy[y,x]*sg
                for i in range(L):
                    px+=ux; py+=uy; ix,iy=int(px+.5),int(py+.5)
                    if ix<0 or iy<0 or ix>=W or iy>=H: break
                    t+=n[iy,ix]*wt[i]; w+=wt[i]; vx,vy=dx[iy,ix],dy[iy,ix]
                    if vx*ux+vy*uy<0: vx,vy=-vx,-vy
                    ux,uy=vx,vy
            o[y,x]=t/w
    return o
def strands(l,seed=7,ln=16,s0=1.6,s1=11.,fine=1.):
    """hair strand pattern (S,S) ~ -1..1 that follows the combing direction painted in the luminance l (structure tensor + line integral convolution)"""
    S=l.shape[0]; k=S/1024; g=cv2.GaussianBlur(np.log(np.maximum(l,2e-3)).astype(np.float32),(0,0),s0*k); gx=cv2.Sobel(g,cv2.CV_32F,1,0); gy=cv2.Sobel(g,cv2.CV_32F,0,1); f=lambda a: cv2.GaussianBlur(a,(0,0),s1*k); xx,yy,xy=f(gx*gx),f(gy*gy),f(gx*gy)
    th=.5*np.arctan2(2*xy,xx-yy)+np.pi/2; dx,dy=np.cos(th).astype(np.float32),np.sin(th).astype(np.float32); r=np.random.default_rng(seed); n=cv2.GaussianBlur(r.normal(0,1,(S,S)).astype(np.float32),(0,0),max(.4,.55*k*fine)); n2=cv2.GaussianBlur(r.normal(0,1,(S,S)).astype(np.float32),(0,0),1.6*k*fine)*2.6; n=n/n.std()+.4*n2/n2.std(); o=_lic(n,dx,dy,int(ln*k))
    o-=cv2.GaussianBlur(o,(0,0),7*k); return np.clip(o/np.maximum(o.std()*2.2,1e-6),-1.2,1.2)
def bump(nrm,h,amp):
    """perturb an OpenGL normal map (u8) by a height field in pixels*amp"""
    n=nrm.astype(np.float32)/127.5-1; gx=cv2.Sobel(h.astype(np.float32),cv2.CV_32F,1,0)/8; gy=cv2.Sobel(h.astype(np.float32),cv2.CV_32F,0,1)/8; a=amp if np.isscalar(amp) else amp; n[...,0]-=gx*a; n[...,1]+=gy*a; n/=np.linalg.norm(n,axis=-1,keepdims=True); return np.clip((n+1)*127.5+.5,0,255).astype(np.uint8)
