"""Environment textures -> public/tex/env/*.gbin (raw, uncompressed texels in a GBIN; layout in docs/formats/textures.md).  env.py [name...]   previews: assets_src/textures/build/env/*.jpg
meta = {kind:'raw', name, format, dimension:'2d'|'2d-array'|'3d', width, height, layers, mips, ...}; array 'mip.<i>' = uint8 texels, order [layer or z][row, v down][column][channel], tightly packed."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
import runpy, time
OUT=f'{ROOT}/public/tex/env'; BE=f'{BUILD}/env'; ENV={}
def env(f): ENV[f.__name__]=f; return f
def u8(x): return np.clip(np.asarray(x,F)*255+.5,0,255).astype(np.uint8)
def half3(x): return (x[0::2]+x[1::2])*.5
def pack(name,x,fmt,dim='2d',mips=1,preview_=None,mipf=None,**meta):
    """x float 0..1: 2d (h,w[,c]), 2d-array (n,h,w[,c]), 3d (d,h,w[,c])"""
    from gbin import write_gbin
    lv=[x]
    while len(lv)<mips:
        q=lv[-1]
        if dim=='2d': q=_h(q)
        elif dim=='2d-array': q=np.stack([_h(a) for a in q])
        else: q=np.stack([_h(a) for a in half3(q)])
        lv.append(q)
    if mipf: lv=[mipf(q,i) for i,q in enumerate(lv)]
    h,w=x.shape[0 if dim=='2d' else 1],x.shape[1 if dim=='2d' else 2]; m={'kind':'raw','name':name,'format':fmt,'dimension':dim,'width':w,'height':h,'layers':1 if dim=='2d' else x.shape[0],'mips':len(lv),**meta}
    n=write_gbin(f'{OUT}/{name}.gbin',m,{f'mip.{i}':u8(q) for i,q in enumerate(lv)}); print(f'{name}: {dim} {w}x{h}x{m["layers"]} {fmt} mips {len(lv)} {n/1e6:.2f} MB',flush=True)
    if preview_ is not None: jpg(f'{BE}/{name}.jpg',u8(preview_) if preview_.dtype!=np.uint8 else preview_,92)
    return m
def _h(q): return ((q[0::2,0::2]+q[1::2,0::2]+q[0::2,1::2]+q[1::2,1::2])*.25).astype(F)
def g3(x): return np.repeat(np.clip(x,0,1)[...,None],3,-1)
def norm01(x,a=.3,b=99.7): lo,hi=np.percentile(x,[a,b]); return np.clip((x-lo)/(hi-lo),0,1).astype(F)
# ------------------------------------------------------------------ blue noise
def void_cluster(n,seed,sigma=1.9):
    """Ulichney's void-and-cluster ranking on the torus -> uniform 0..1 values with a blue spectrum"""
    N=n*n; rng=np.random.default_rng(seed); d=np.minimum(np.arange(n),n-np.arange(n)); K=np.exp(-(d[:,None]**2+d[None]**2)/(2*sigma**2)).astype(np.float64); T=np.tile(K,(2,2)); k=lambda i: T[n-i//n:2*n-i//n,n-i%n:2*n-i%n]
    B=np.zeros(N,bool); B[rng.choice(N,N//10,replace=False)]=True; E=np.zeros((n,n))
    for i in np.flatnonzero(B): E+=k(i)
    inf=np.inf
    while True:
        c=int(np.where(B,E.ravel(),-inf).argmax()); B[c]=False; E-=k(c); v=int(np.where(B,inf,E.ravel()).argmin()); B[v]=True; E+=k(v)
        if v==c: break
    R=np.zeros(N,np.int32); B0=B.copy(); E0=E.copy(); m=int(B.sum())
    for r in range(m-1,-1,-1): c=int(np.where(B,E.ravel(),-inf).argmax()); B[c]=False; E-=k(c); R[c]=r
    B,E=B0,E0; r=m
    while r<N//2: v=int(np.where(B,inf,E.ravel()).argmin()); B[v]=True; E+=k(v); R[v]=r; r+=1
    E=np.zeros((n,n)); 
    for i in np.flatnonzero(~B): E+=k(i)
    while r<N: v=int(np.where(B,-inf,E.ravel()).argmax()); B[v]=True; E-=k(v); R[v]=r; r+=1
    return ((R+.5)/N).reshape(n,n).astype(F)
@env
def noise_blue_128():
    x=np.stack([void_cluster(128,s) for s in(11,22,33,44)],-1); q=np.floor(x*256)/255; f=np.abs(np.fft.fft2(x[...,0]-.5))**2; fy=np.fft.fftfreq(128)*128; r=np.hypot(fy[:,None],fy[None]); lo=float(f[(r>0)&(r<16)].mean()/f[r>40].mean()); print('low/high power',round(lo,5))
    return pack('noise_blue_128',q.astype(F),'rgba8unorm',preview_=g3(cv2.resize(x[...,0],None,fx=5,fy=5,interpolation=cv2.INTER_NEAREST)),channels='4 independent void-and-cluster blue noises, uniform histogram',lowHighPower=round(lo,5))
# ------------------------------------------------------------------ 3d clouds
def perlin3(n,f,seed):
    rng=np.random.default_rng(seed); g=rng.standard_normal((f,f,f,3)); g/=np.linalg.norm(g,axis=-1,keepdims=True); g=g.astype(F); p=(np.arange(n)+.5)/n*f; i=np.floor(p).astype(int); t=(p-i).astype(F); s=t*t*t*(t*(t*6-15)+10); o=np.zeros((n,n,n),F)
    for a in(0,1):
        for b in(0,1):
            for c in(0,1):
                G=g[np.ix_((i+a)%f,(i+b)%f,(i+c)%f)]; d=G[...,0]*(t-a)[:,None,None]+G[...,1]*(t-b)[None,:,None]+G[...,2]*(t-c)[None,None,:]; wz=s if a else 1-s; wy=s if b else 1-s; wx=s if c else 1-s; o+=d*wz[:,None,None]*wy[None,:,None]*wx[None,None,:]
    return o
def worley3(n,f,seed):
    """inverted cellular noise, 1 at a feature point, ~0 far away. f cells per side"""
    from scipy.spatial import cKDTree
    rng=np.random.default_rng(seed); g=np.stack(np.meshgrid(*[np.arange(f)]*3,indexing='ij'),-1).reshape(-1,3); P=np.mod((g+rng.random(g.shape))/f,1); c=(np.arange(n)+.5)/n; q=np.stack(np.meshgrid(c,c,c,indexing='ij'),-1).reshape(-1,3); d,_=cKDTree(P,boxsize=1.0).query(q,workers=4); return np.clip(1-(d*f).reshape(n,n,n),0,1).astype(F)
def fb(ws): k=np.array([.625,.25,.125])[:len(ws)]; return sum(a*w for a,w in zip(k/k.sum(),ws)).astype(F)
@env
def noise_perlin_worley_128_3d():
    n=128; W_={f:worley3(n,f,900+f) for f in(4,8,16,32,64)}; p=sum(perlin3(n,8*2**k if k<3 else 64,700+k)*.5**k for k in range(4))+perlin3(n,4,699)*1.2; p=norm01(p,.2,99.8); wl=fb([W_[4],W_[8],W_[16]]); pw=(p+wl*(1-p))      # remap(p,0,1,wl,1)
    ch=[norm01(pw,.2,99.9),norm01(fb([W_[8],W_[16],W_[32]]),.2,99.9),norm01(fb([W_[16],W_[32],W_[64]]),.2,99.9),norm01(fb([W_[32],W_[64]]),.2,99.9)]; x=np.stack(ch,-1); A=np.concatenate([x[0,...,k] for k in range(4)],1); cv=np.clip((x[...,0]-(1-(x[...,1]*.625+x[...,2]*.25+x[...,3]*.125))*.55)/.62,0,1); B=np.concatenate([cv[z] for z in(0,32,64,96)],1); C_=np.concatenate([smooth(.45,.75,cv[z]) for z in(0,32,64,96)],1)
    pack('noise_perlin_worley_128_3d',x,'rgba8unorm','3d',4,preview_=g3(cv2.resize(np.concatenate([A,B,C_],0),None,fx=3,fy=3)),channels='r Perlin-Worley (4 cells), g Worley fbm 8/16/32, b Worley fbm 16/32/64, a Worley fbm 32/64 cells per tile',mean=[round(float(v),3) for v in x.mean((0,1,2))])
    m=32; w={f:worley3(m,f,950+f) for f in(2,4,8,16)}; y=np.stack([norm01(fb([w[2],w[4],w[8]]),.2,99.9),norm01(fb([w[4],w[8],w[16]]),.2,99.9),norm01(fb([w[8],w[16]]),.2,99.9),norm01(perlin3(m,4,961)+.5*perlin3(m,8,962),.2,99.8)],-1); return pack('noise_worley_32_3d',y,'rgba8unorm','3d',3,preview_=g3(cv2.resize(np.concatenate([y[0,...,k] for k in range(4)],1),None,fx=6,fy=6)),channels='r,g,b Worley fbm of rising frequency (cloud edge erosion, smoke detail), a Perlin fbm')
# ------------------------------------------------------------------ curl
@env
def noise_curl():
    n=256; pot=lambda s,lo,hi: noise(n,s,3.6,lo,hi); o=[]
    for s,lo,hi in((51,2,14),(52,7,44)):
        p=pot(s,lo,hi); gx,gy=grad(p,1.0); v=np.stack([gy,-gx],-1); v/=np.percentile(np.hypot(v[...,0],v[...,1]),99.7); o.append(np.clip(v,-1,1)); 
    div=np.abs(grad(o[0][...,0],1.)[0]+grad(o[0][...,1],1.)[1]).mean()/np.abs(grad(o[0][...,0],1.)[0]).mean(); x=np.concatenate(o,-1)*.5+.5; print('relative divergence',round(float(div),4)); pr=np.concatenate([np.dstack([x[...,0],x[...,1],np.full((n,n),.5,F)]),np.dstack([x[...,2],x[...,3],np.full((n,n),.5,F)])],1); pack('noise_curl',x,'rgba8unorm','2d',5,preview_=cv2.resize(pr,None,fx=2,fy=2),channels='rg = divergence-free flow (x right, y down), 2-14 cycles per tile; ba = same, 7-44 cycles; value*2-1, |v|=1 at the 99.7th percentile',decode='v = t*2-1')
    m=64; rng=np.random.default_rng(55); f=np.fft.fftfreq(m)*m; fz=np.fft.rfftfreq(m)*m; K=np.stack(np.meshgrid(f,f,fz,indexing='ij'),-1); k=np.linalg.norm(K,axis=-1); k[0,0,0]=1e9; amp=k**-2.6*(k>=1)*np.exp(-(k/14)**4); A=np.stack([np.fft.rfftn(rng.standard_normal((m,m,m)))*amp for _ in range(3)],-1); V=np.cross(1j*K,A); v=np.stack([np.fft.irfftn(V[...,i],s=(m,m,m),axes=(0,1,2)) for i in range(3)],-1); v/=np.percentile(np.linalg.norm(v,axis=-1),99.7); v=np.clip(v[...,::-1],-1,1); pn=norm01(np.fft.irfftn(np.fft.rfftn(rng.standard_normal((m,m,m)))*k**-1.9*np.exp(-(k/20)**4),s=(m,m,m),axes=(0,1,2)),.2,99.8); y=np.concatenate([v*.5+.5,pn[...,None]],-1).astype(F); return pack('noise_curl_3d',y,'rgba8unorm','3d',4,preview_=cv2.resize(np.concatenate([y[z,...,:3] for z in(0,16,32,48)],1),None,fx=4,fy=4),channels='rgb = divergence-free flow along (x,y,z)=(column,row,slice), value*2-1; a = scalar turbulence 0..1',decode='v = t*2-1')
# ------------------------------------------------------------------ water
def sea(n,m,seed,rms,wind=0.0,peak=.9,lo=.02,spread=4,iso=.25):
    """random periodic surface: k^-4 style tail with a soft peak, cos^s spreading. returns height (m) scaled to rms slope"""
    rng=np.random.default_rng(seed); kx=np.fft.fftfreq(n)*n*2*math.pi/m; ky=kx[:,None]; kx=kx[None]; k=np.hypot(kx,ky); k[0,0]=1e9; th=np.arctan2(ky,kx)-wind; kp=2*math.pi/peak; kh=2*math.pi/lo; S=k**-4.6*np.exp(-1.1*(kp/k)**2)*np.exp(-(k/kh)**2)*(iso+(1-iso)*np.maximum(np.cos(th),0)**spread); A=np.sqrt(S)*(rng.standard_normal((n,n))+1j*rng.standard_normal((n,n))); H=A; sx=np.fft.ifft2(1j*kx*H).real; sy=np.fft.ifft2(1j*ky*H).real; s=rms/math.sqrt(float((sx**2+sy**2).mean())); return H*s,kx,ky,k
@env
def water_normal():
    n=1024; m=3.0; H,kx,ky,k=sea(n,m,61,.17,wind=.35,peak=.62,lo=.055,spread=3,iso=.30); H=H+sea(n,m,62,.035,wind=.2,peak=.06,lo=.012,iso=.5)[0]*np.clip(1+0*k,0,1); h=np.fft.ifft2(H).real; c=.8; k[0,0]=1; dx=np.fft.ifft2(-1j*kx/k*H).real*c; dy=np.fft.ifft2(-1j*ky/k*H).real*c; px=n/m
    h=warp(h.astype(F),(-dx*px).astype(F),(-dy*px).astype(F),cv2.INTER_CUBIC); sx,sy=grad(h,m); N3=nvec(sx,sy); hs=float(np.percentile(np.abs(h),99.8)); q=np.dstack([N3,(h/hs*.5+.5)]).astype(F); lv=[_h(q)]
    while lv[-1].shape[0]>8: lv.append(_h(lv[-1]))
    vs=.12; out=[]
    for x in lv: r=np.linalg.norm(x[...,:3],axis=-1); v=np.clip((1-r)/np.maximum(r,1e-3)*2,0,None); u=x[...,:3]/r[...,None]; out.append(np.dstack([u[...,0]*.5+.5,u[...,1]*.5+.5,np.clip(x[...,3],0,1),np.clip(np.sqrt(v/vs),0,1)]).astype(F))
    from gbin import write_gbin
    b=write_gbin(f'{OUT}/water_normal.gbin',{'kind':'raw','name':'water_normal','format':'rgba8unorm','dimension':'2d','width':512,'height':512,'layers':1,'mips':len(out),'metres':m,'heightScale':round(2*hs,4),'varianceScale':vs,'channels':'rg = normal xy (OpenGL, +x right, +y towards v=0; n = t*2-1), b = height ((b-0.5)*heightScale m), a = sqrt of the slope variance lost in this mip (variance = a*a*varianceScale, add to roughness^2 lobe)'},{f'mip.{i}':u8(x) for i,x in enumerate(out)}); print(f'water_normal {b/1e6:.2f} MB rms slope {math.sqrt(float((sx**2+sy**2).mean())):.3f} height +-{hs*1000:.0f} mm')
    l=np.array([-.4,.5,.76]); l/=np.linalg.norm(l); u=out[0]; nx=u[...,0]*2-1; ny=u[...,1]*2-1; nz=np.sqrt(np.clip(1-nx*nx-ny*ny,0,1)); vv=np.array([0,.0,1.]); vx=np.array([0,-.80,.60]); rz=2*(ny*vx[1]+nz*vx[2])*nz-vx[2]; ry=2*(ny*vx[1]+nz*vx[2])*ny-vx[1]; rx=2*(ny*vx[1]+nz*vx[2])*nx; F_=.02+.98*(1-np.clip(ny*vx[1]+nz*vx[2],0,1))**5; sky=np.clip(.35+.65*(1-np.clip(rz,0,1)),0,1); sun=np.clip((rx*.3+ry*.62+rz*.72),0,1)**400*18; im=np.dstack([F_*(sky*.75+sun)*2.2+.010,F_*(sky*.85+sun)*2.2+.035,F_*(sky*1.0+sun*.9)*2.2+.045]); im=l2s(np.clip(im,0,1)); jpg(f'{BE}/water_normal.jpg',u8(np.concatenate([np.tile(im,(2,2,1))[:512*2:2,:512*2:2],np.dstack([u[...,0],u[...,1],nz]),g3(u[...,2])],1)),92)
@env
def foam():
    """threshold field: sea-foam lace. Bubbles of all sizes push the foam into the lines where they meet, so little foam = thin filaments, more foam = thicker walls around round holes, much foam = closed sheet"""
    n=1024; m=2.0; px=n/m
    def cellsf(cnt,r0,r1,pw,seed,sq=.78):
        r=np.random.default_rng(seed); f1=np.full((n,n),3.,F); f2=f1.copy(); R=np.sort((r0**-pw+r.random(cnt)*(r1**-pw-r0**-pw))**(-1/pw))[::-1]; C=[]
        for q in R:      # loose packing: reject centres well inside a bigger bubble
            for _ in range(12):
                c=r.random(2)
                if all(np.hypot(*(np.abs((c-b[:2]+.5)%1-.5)*m))>.62*(b[2]+q) for b in C[-400:]): break
            C.append((c[0],c[1],q))
        for cy,cx,q in C:
            e=r.uniform(sq,1.0); a=r.uniform(0,math.pi); k=min(int(q*px*3.2)+4,n//2-1); d=np.arange(-k,k+1); ix=np.ix_((int(cy*n)+d)%n,(int(cx*n)+d)%n); yy,xx=np.meshgrid(d/px,d/px,indexing='ij'); u=(math.cos(a)*xx+math.sin(a)*yy)/e; v=(-math.sin(a)*xx+math.cos(a)*yy)*e; t=np.hypot(u,v)/q; A,B_=f1[ix],f2[ix]; f2[ix]=np.where(t<A,A,np.minimum(B_,t)); f1[ix]=np.minimum(A,t)
        return np.clip(f2-f1,0,1.4),f1
    big,b1=cellsf(420,.035,.150,1.3,72); mid,m1=cellsf(2600,.012,.040,1.7,73); r=np.random.default_rng(74); s1,s2,_,_=voronoi(n,170,74,.5); sml=np.clip((s2-s1)*170,0,1)
    qx,qy=grad(noise(n,76,3.6,2,14),1.); s=.010*px/np.std(qx); jx=noise(n,75,2.6,3,60)*.0045*px; jy=noise(n,175,2.6,3,60)*.0045*px; w=lambda x: warp(warp(x,(qy*s).astype(F),(-qx*s).astype(F)),jx,jy); big,mid=w(big),w(mid)
    cl=noise(n,77,2.8,1.5,9); e=-1.0*big**.8-.42*mid**.8*smooth(.0,.5,big+.25)-.10*sml+.30*cl+.05*noise(n,177,1.2,40,300); R=uni(e.astype(F)); e2=-.8*np.roll(mid,(311,97),(0,1))**.8-.35*sml+.35*noise(n,78,2.2,2,24); G_=uni(e2.astype(F)); bub=norm01(sml**.5*.7+.25*noise(n,79,.8,60,400)); hgt=norm01(gauss(R,1.2)+.12*bub)
    x=np.dstack([R,G_,bub,hgt]); x=_h(x); wd=.09; pv=np.concatenate([mix(np.full((512,512,3),1,F)*np.array([.03,.10,.12],F),np.array([.86,.89,.88],F)*np.ones((512,512,3),F)*(.74+.26*x[...,2:3]),smooth(1-a-wd,1-a+wd,x[...,0])*min(1,.45+a)) for a in(.12,.3,.6)],1); return pack('foam',x,'rgba8unorm','2d',8,preview_=l2s(pv),metres=m,channels='r = lace threshold field (uniform histogram: coverage a <- smoothstep(1-a-w,1-a+w,r), w~0.09), g = second finer field for churned foam, b = bubble brightness, a = height for normals')
@env
def caustics():
    """photons through an animated, time-periodic ripple field onto the floor; brightness normalised to mean 1"""
    n=256; Lm=2.4; T=6.4; K=64; pn=1280; g=9.81; rng=np.random.default_rng(81); mm=np.arange(-14,15); A=[]
    for i in mm:
        for j in mm:
            q=math.hypot(i,j)
            if 1.8<=q<=14: k=2*math.pi*q/Lm; w=math.sqrt(g*k+7.4e-5*k**3); w=round(w*T/(2*math.pi))*2*math.pi/T; A.append((i*2*math.pi/Lm,j*2*math.pi/Lm,w,k**-2.7*rng.rayleigh(),rng.uniform(0,2*math.pi)))
    A=np.array(A); s=math.sqrt(float((.5*A[:,3]**2*(A[:,0]**2+A[:,1]**2)).sum())); A[:,3]*=.150/s; c=(np.arange(pn)+.5)/pn; S=pn; fr=[]
    ii=np.round(A[:,0]*Lm/(2*math.pi)).astype(int); jj=np.round(A[:,1]*Lm/(2*math.pi)).astype(int); depth=.80; eta=1/1.333
    for f in range(K):
        t=f/K*T; ph_=A[:,4]-A[:,2]*t; Sx=np.zeros((S,S),complex); Sy=np.zeros((S,S),complex); a=A[:,3]*np.exp(1j*ph_); np.add.at(Sx,(jj%S,ii%S),1j*A[:,0]*a); np.add.at(Sy,(jj%S,ii%S),1j*A[:,1]*a); sx=(np.fft.ifft2(Sx)*S*S).real; sy=(np.fft.ifft2(Sy)*S*S).real
        nz=1/np.sqrt(1+sx*sx+sy*sy); ci=nz; ct=np.sqrt(1-eta**2*(1-ci**2)); q=(ct-eta*ci)*nz; dz=eta+q; dx=(q*sx)/dz*depth/Lm; dy=(q*sy)/dz*depth/Lm      # direction of the refracted vertical ray
        X=((c[None]-dx)%1)*n-.5; Y=((c[:,None]-dy)%1)*n-.5; x0=np.floor(X).astype(int); y0=np.floor(Y).astype(int); u=X-x0; v=Y-y0; I=np.zeros(n*n)
        for a_,b_,wt in((0,0,(1-u)*(1-v)),(1,0,u*(1-v)),(0,1,(1-u)*v),(1,1,u*v)): I+=np.bincount((((y0+b_)%n)*n+(x0+a_)%n).ravel(),wt.ravel(),n*n)
        fr.append((I.reshape(n,n)*n*n/(S*S)).astype(F))
    x=np.stack(fr); x=np.stack([gauss(a,.55) for a in x]); x/=x.mean((1,2),keepdims=True); mx=6.0; enc=lambda q: np.sqrt(np.clip(q/mx,0,1)); print('caustics p1/p50/p99/max',np.round(np.percentile(x,[1,50,99,100]),2))
    lv=[x]
    while lv[-1].shape[1]>16: lv.append(np.stack([_h(a) for a in lv[-1]]))
    from gbin import write_gbin
    b=write_gbin(f'{OUT}/caustics.gbin',{'kind':'raw','name':'caustics','format':'r8unorm','dimension':'2d-array','width':n,'height':n,'layers':K,'mips':len(lv),'metres':Lm,'fps':K/T,'seconds':T,'maxValue':mx,'channels':'r: light multiplier = r*r*maxValue, mean 1; frames loop, blend frame f and f+1 (mod layers)'},{f'mip.{i}':u8(enc(q)) for i,q in enumerate(lv)}); print(f'caustics {b/1e6:.2f} MB'); jpg(f'{BE}/caustics.jpg',u8(l2s(np.clip(np.concatenate([np.concatenate([np.tile(x[f],(2,2)) for f in(0,2,4)],1)],0)[...,None]*np.array([.10,.24,.25],F),0,1))),92)
@env
def noise_macro():
    """large-scale variation masks for breaking up tiled ground and walls (use over 8-40 m)"""
    n=512; a=n01(noise(n,91,2.4,1.5,14),.55); b=uni(noise(n,92,1.9,3,70)); c=n01(noise(n,93,1.9,3,90,ax=1,ay=9),.6); d=uni(noise(n,94,1.3,16,256)); x=np.dstack([a,b,c,d]); return pack('noise_macro',x,'rgba8unorm','2d',8,preview_=np.concatenate([g3(x[...,k]) for k in range(4)],1),channels='r soft blotches, g dirt clouds (uniform histogram), b vertical run-off streaks (v = down), a fine grain (uniform)')
@env
def stars():
    """Use the same CC0 measurements and colour conversion as the offline sky build."""
    build_env = runpy.run_path(f'{ROOT}/tools/gfx-atmos/stars.py')['build_env']
    a, d, c = build_env()
    ra = np.deg2rad(a[:, 0])
    # preview: sky over Lima, southern half, equal-area
    im=np.zeros((900,900,3),F); z=-d[:,2]; ok=z>0; rr=np.sqrt(np.clip(1-z,0,1)); an=ra; X=(450+440*rr*np.cos(an))[ok]; Y=(450+440*rr*np.sin(an))[ok]; E=10**(-.4*(a[ok,2]-1.0))
    for x_,y_,e_,q in zip(X,Y,E,c[ok]): cv2.circle(im,(int(x_*16),int(y_*16)),int(16*max(.5,1.0+1.1*math.log10(e_*30+1e-3))),tuple(float(v) for v in np.clip(q*min(1,e_*6+.12),0,1)),-1,cv2.LINE_AA,4)
    jpg(f'{BE}/stars.jpg',u8(l2s(im)),92)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); os.makedirs(BE,exist_ok=True)
    for n in (sys.argv[1:] or list(ENV)): t=time.time(); ENV[n](); print(f'  {n} {time.time()-t:.1f}s',flush=True)
