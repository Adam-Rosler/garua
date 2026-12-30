"""Build the shared tiling sets (texlib.T) -> public/tex/props_custom/t_<name>.gtex + PNG masters in assets_src/props_custom/png (used by painter and previews).
usage: maketex.py [names...] [--force]"""
import sys, os, numpy as np, cv2, json, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE,HERE+'/../../common']
import texlib, fetch, gtex; cv2.setNumThreads(1)
ROOT=fetch.ROOT; OUT=ROOT+'/public/tex/props_custom'; PNG=fetch.SRC+'/png'; os.makedirs(OUT,exist_ok=True); os.makedirs(PNG,exist_ok=True)
S2L=gtex._S; L2S=gtex._enc
def lum(a): return a@np.array([.2126,.7152,.0722],np.float32)
def blur(a,s): 
    """toroidal gaussian"""
    p=int(s*3)+1; h,w=a.shape[:2]; p=min(p,h); b=np.pad(a,((p,p),(p,p))+((0,0),)*(a.ndim-2),mode='wrap'); return cv2.GaussianBlur(b,(0,0),s)[p:p+h,p:p+w]
def noise(n,lo,hi,seed,ax=1.,ay=1.):
    """band-passed tileable noise, wavelengths lo..hi px, unit std"""
    r=np.random.default_rng(seed); f=np.fft.fft2(r.normal(size=(n,n))); fx=np.fft.fftfreq(n)*ax; fy=np.fft.fftfreq(n)*ay; k=np.hypot(*np.meshgrid(fx,fy)); k[0,0]=1e-9
    m=np.exp(-(k*lo)**2)*(1-np.exp(-(k*hi)**2)); z=np.fft.ifft2(f*m).real; return ((z-z.mean())/z.std()).astype(np.float32)
def fbm(n,hi,seed,oct=5,g=.55): 
    z=0; a=1
    for i in range(oct): z=z+a*noise(n,hi/2**(i+1),hi/2**i,seed+i*13); a*=g
    return z/np.std(z)
def nrm_from_h(h,s):
    """height (px units * s) -> OpenGL normal uint8"""
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*s; n=np.stack([-dx,dy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=2,keepdims=True); return n
def nadd(a,b): n=np.stack([a[...,0]/a[...,2]+b[...,0]/b[...,2],a[...,1]/a[...,2]+b[...,1]/b[...,2],np.ones(a.shape[:2])],-1); return n/np.linalg.norm(n,axis=2,keepdims=True)
def u8(x): return np.clip(np.asarray(x)*255+.5,0,255).astype(np.uint8)
def img(p,n,ch=3,gray=False):
    a=gtex.load(p,n,1 if gray else ch); return a
def acgmap(i,k,n): m=fetch.acg(i); return img(m.get(k) or m['opacity'],n,gray=True)[...,0].astype(np.float32)/255
def save(name,alb,nor,rough,metal,ao,height,opacity=None,orm_div=2,extra=None):
    """alb linear float HxWx3, nor float normal, others float HxW"""
    n=alb.shape[0]; a=np.concatenate([L2S(alb.astype(np.float32)),u8(np.ones((n,n,1)) if opacity is None else opacity[...,None])],2)
    N=u8((nor+1)/2); f=lambda x: np.broadcast_to(np.asarray(x,np.float32),(n,n)); o=u8(np.stack([f(ao),f(rough),f(metal),f(height)],-1)); os_=n//orm_div
    if orm_div>1: o=cv2.resize(o,(os_,os_),interpolation=cv2.INTER_AREA)
    lin=alb.reshape(-1,3).mean(0); gtex.save_map(f'{OUT}/t_{name}.gtex',{'albedo':(a,'mask' if opacity is not None else 'srgb'),'normal':(N,'normal'),'orm':(o,'linear')},{'avgAlbedo':[round(float(x),4) for x in lin],'avgRough':round(float(o[...,1].mean()/255),3),**(extra or {})})
    cv2.imwrite(f'{PNG}/t_{name}_a.png',a[...,[2,1,0,3]]); cv2.imwrite(f'{PNG}/t_{name}_n.png',N[...,::-1]); cv2.imwrite(f'{PNG}/t_{name}_o.png',o[...,[2,1,0,3]])
    return name,[round(float(x),3) for x in lin],round(float(o[...,1].mean()/255),3),os.path.getsize(f'{OUT}/t_{name}.gtex')//1024
def remap(x,lo,hi): a,b=np.percentile(x,(2,98)); return np.clip((x-a)/max(b-a,1e-4),-.15,1.15)*(hi-lo)+lo
def scan(name,src,n,met,o):
    k,i=src.split(':'); m=(fetch.acg if k=='acg' else fetch.ph)(i); L=max(n,1024) if n==1024 else n
    A=S2L[img(m['albedo'],n)]; Nr=(img(m['normal'],n).astype(np.float32)/127.5-1) if 'normal' in m else np.dstack([np.zeros((n,n,2)),np.ones((n,n))]); R=img(m['rough'],n,gray=True)[...,0].astype(np.float32)/255 if 'rough' in m else np.full((n,n),.6,np.float32)
    H=img(m['height'],n,gray=True)[...,0].astype(np.float32)/255 if 'height' in m else np.full((n,n),.5,np.float32); AO=img(m['ao'],n,gray=True)[...,0].astype(np.float32)/255 if 'ao' in m else np.ones((n,n),np.float32); Me=img(m['metal'],n,gray=True)[...,0].astype(np.float32)/255 if 'metal' in m else np.zeros((n,n),np.float32)
    if o.get('rot'): 
        A,R,H,AO,Me=[np.rot90(x).copy() for x in(A,R,H,AO,Me)]; Nr=np.rot90(Nr).copy(); Nr=np.stack([-Nr[...,1],Nr[...,0],Nr[...,2]],-1)
    Y=lum(A)
    if o.get('flat'):
        b=blur(Y,n/7); g=(Y.mean()/np.maximum(b,1e-3))**o['flat']; A=A*g[...,None]; Y=Y*g
    if 'neutral' in o: g=(np.maximum(Y,1e-4)/Y.mean())**o.get('con',1.); g=g/g.mean()*o['neutral']; A=np.repeat(g[...,None],3,2)
    elif 'tone' in o:
        t=np.array(o['tone'],np.float32); mc=A.reshape(-1,3).mean(0); c=o.get('con',1.); A=np.stack([(np.maximum(Y,1e-4)/Y.mean())**(c*e) for e in(.85,1.,1.22)],-1) if o.get('mono') else (np.maximum(A,1e-4)/mc)**c; A=A/A.reshape(-1,3).mean(0)*t
    elif 'mean' in o:
        s=o.get('sat',1.); A=Y[...,None]+(A-Y[...,None])*s; A=np.maximum(A,0); A=A*o['mean']/max(lum(A).mean(),1e-4)
    A=np.clip(A,0.004,.92)
    if 'rough' in o: R=np.clip(remap(R,*o['rough']),.04,1)
    if o.get('metal') is not None: Me=np.full((n,n),o['metal'],np.float32)
    s=o.get('nrm',1.); Nr=np.stack([Nr[...,0]*s,Nr[...,1]*s,np.maximum(Nr[...,2],.05)],-1); Nr/=np.linalg.norm(Nr,axis=2,keepdims=True)
    return save(name,A,Nr,R,Me,.35+.65*AO if AO.min()<.99 else AO,H,extra={'metres':met,'source':src})
def chips(n,cover,seed,big=90): z=fbm(n,big,seed,6,.75); t=np.quantile(z,1-cover); return np.clip((z-t)*6,0,1),np.clip((z-np.quantile(z,1-cover*3.2))/(t-np.quantile(z,1-cover*3.2)+1e-6),0,1)
def proc(name,kind,n,met):
    r=np.random.default_rng(5); one=np.ones((n,n),np.float32); ex={'metres':met,'source':'procedural + CC0 imperfection maps'}
    if kind in('paint','paint_aged'):
        aged=kind=='paint_aged'; scr=acgmap('Scratches004','rough',n); scr=np.clip((scr-np.median(scr))/(np.percentile(scr,99.5)-np.median(scr)+1e-4),0,1); smg=acgmap('SurfaceImperfections013','rough',n); smg=(smg-smg.mean())/smg.std()
        peel=noise(n,5,14,3); h=peel*.09; mott=fbm(n,420,9,3,.45); A=.80*(1+mott*(.030 if aged else .014)+noise(n,1.5,4,8)*.006)
        st=noise(n,3,60,41,ax=1.,ay=.07)*.6+noise(n,8,200,42,ax=1.,ay=.05)*.7; st=np.clip(st*.5-.25,0,1.2)*np.clip(.55+.6*fbm(n,500,43,2),0,1.4)   # vertical run-off streaks
        dirt=st*(.17 if aged else .035)+np.clip(fbm(n,260,21,4,.5)*.5-.35,0,1)*(.10 if aged else .03); A=A*(1-dirt); A=np.repeat(A[...,None],3,2)*np.array([1,.992,.975])*(1-dirt[...,None]*np.array([0,.10,.22])); R=.38+smg*.045+dirt*.5+scr*.10
        A=A*(1-scr[...,None]*(.10 if aged else .05)); h=h-scr*.35; Me=one*0
        if aged:
            cl=np.clip(fbm(n,520,77,2)*1.4-1.15,0,1); z=fbm(n,46,33,5,.8); t=np.quantile(z,.955); c=np.clip((z-t)*5,0,1)*(cl>0.02)*np.clip(cl*4,0,1); c=np.clip(c*1.5,0,1); halo=np.clip(blur(c.astype(np.float32),5)*2.2,0,1); run=c.copy(); 
            for i in range(1,60,3): run=np.maximum(run,np.roll(c,i,0)*(1-i/60)*.35)
            rust=S2L[img(fetch.acg('Metal053C')['albedo'],n)]; rust=rust*.15/lum(rust).mean(); w=np.maximum(halo*.5,blur(run.astype(np.float32),1.2)*.8)[...,None]
            A=A*(1-w*np.array([.20,.36,.50])); A=A*(1-c[...,None])+rust*c[...,None]*1.5; R=R*(1-c)+.86*c; h=h-blur(c.astype(np.float32),.8)*2.0
        return save(name,A,nrm_from_h(h.astype(np.float32),.55),np.clip(R,.2,1),Me,1-.0*one,.5+h*.05,extra=ex)
    if kind=='gloss':
        f=acgmap('Fingerprints001','rough',n); f=(f-f.min())/(f.max()-f.min()); s=acgmap('SurfaceImperfections007','rough',n); s=(s-s.min())/(s.max()-s.min()); A=np.repeat((.80*(1-.03*f))[...,None],3,2); return save(name,A,nrm_from_h(noise(n,6,40,2)*.03,.5),np.clip(.13+.13*f+.10*s,.05,1),0,1,.5,extra=ex)
    if kind=='ripstop':
        y,x=np.mgrid[0:n,0:n]/n; c=20; gx=np.exp(-((x*c%1-.5)/.10)**2); gy=np.exp(-((y*c%1-.5)/.10)**2); g=np.maximum(gx,gy); w=np.sin(x*2*np.pi*c*7)*np.sin(y*2*np.pi*c*7); h=g*1.2+w*.25; A=.74*(1-.06*g+.02*w); wr=fbm(n,220,4,4)*1.6; return save(name,np.repeat(A[...,None],3,2),nrm_from_h((h+wr*1.0).astype(np.float32),.30),np.clip(.52-.05*w+.04*g,0,1),0,1,.5,extra=ex)
    if kind.startswith('grid'):      # welded wire mesh: 8 cells, alpha
        y,x=np.mgrid[0:n,0:n]/n; c=8; r=.055 if kind=='grid' else .035; dx=np.abs(x*c%1-.5)/r; dy=np.abs(y*c%1-.5)/r; hx=np.sqrt(np.clip(1-dx**2,0,1)); hy=np.sqrt(np.clip(1-dy**2,0,1)); h=np.maximum(hx,hy*.98); op=np.clip((np.maximum(1-dx,1-dy))*r*n/c+.5,0,1); return save(name,np.repeat((one*.6*(.75+.25*h))[...,None],3,2),nrm_from_h((h*r*n/c).astype(np.float32),.9),.36,1.,.6+.4*h,h,opacity=op,orm_div=1,extra=ex)
    if kind=='net':                 # knotted diamond net, alpha
        y,x=np.mgrid[0:n,0:n]/n; c=6; u=(x+y)*c; v=(x-y)*c; r=.045; du=np.abs((u%1)-.5)/r; dv=np.abs((v%1)-.5)/r; h=np.maximum(np.sqrt(np.clip(1-du**2,0,1)),np.sqrt(np.clip(1-dv**2,0,1))); k=np.hypot((u%1)-.5,(v%1)-.5)/r/1.9; h=np.maximum(h,1.3*np.sqrt(np.clip(1-k**2,0,1))); op=np.clip(np.maximum(np.maximum(1-du,1-dv)*r,(1-k)*r*1.9)*n/c+.5,0,1); tw=.85+.15*np.sin((x*1.0+y*.35)*2*np.pi*90); return save(name,np.repeat((one*.72*tw)[...,None],3,2),nrm_from_h((h*r*n/c).astype(np.float32),.6),.8,0,.7+.3*np.clip(h,0,1),np.clip(h*.7,0,1),opacity=op,orm_div=1,extra=ex)
    if kind=='perf':                # perforated sheet, alpha
        y,x=np.mgrid[0:n,0:n]/n; c=16; X=x*c; Y=y*c; best=np.full((n,n),9.)
        for ox,oy in((0,0),(.5,.5)): best=np.minimum(best,np.hypot((X+ox)%1-.5,(Y+oy)%1-.5))
        op=np.clip((best-.27)*n/c+.5,0,1); rim=np.exp(-((best-.29)/.05)**2); return save(name,np.repeat((one*.60*(1-.3*rim))[...,None],3,2),nrm_from_h((-rim*1.2).astype(np.float32),.8),.34,1.,1-.3*rim,.5,opacity=op,orm_div=1,extra=ex)
    if kind=='mosaic':              # broken-tile mosaic, original wave pattern, toroidal voronoi
        from scipy.spatial import cKDTree
        m=34; g=(np.stack(np.meshgrid(np.arange(m),np.arange(m)),-1).reshape(-1,2)+.5+r.uniform(-.40,.40,(m*m,2)))/m; t=cKDTree(g,boxsize=1.0); y,x=np.mgrid[0:n,0:n]/n; q=np.c_[x.ravel(),y.ravel()]; d,i=t.query(q,k=2); a=i[:,0]; pa=g[i[:,0]];pb=g[i[:,1]]
        df=(pb-pa+.5)%1-.5; mid=pa+df/2; w=(q-mid+.5)%1-.5; e=np.abs((w*df).sum(1))/np.linalg.norm(df,axis=1)*met*1000/1.0  # mm to the joint (metres*1000)
        gx,gy=g[:,0],g[:,1]; ph=(gy*3+.11*np.sin(2*np.pi*(gx*2))+.05*np.sin(2*np.pi*(gx*5+.3)))%1; pal=[(.02,.16,.22),(.03,.30,.36),(.10,.46,.46),(.74,.72,.64),(.80,.52,.10),(.62,.16,.07)]; bd=[.18,.36,.50,.62,.80,1.0]; c=np.array([pal[next(k for k,b in enumerate(bd) if v<=b)] for v in ph])
        c=c*r.uniform(.72,1.28,(len(g),1)); acc=r.random(len(g))<.05; c[acc]=(.75,.73,.66); A=c[a].reshape(n,n,3); e=e.reshape(n,n); grout=np.clip((e-1.5)/1.0,0,1); gr=np.array([.42,.39,.34])*(1+.10*noise(n,1.5,6,3)[...,None]); A=gr*(1-grout[...,None])+A*grout[...,None]*(1+.03*noise(n,2,30,8)[...,None]); til=r.normal(0,.035,(len(g),2))[a].reshape(n,n,2)
        h=np.clip(e/4.5,0,1); N=nrm_from_h((np.sqrt(h)*4.0).astype(np.float32),.45); N=nadd(N,np.dstack([til*grout[...,None],np.ones((n,n))])); return save(name,A,N,.86*(1-grout)+grout*(.16+.05*np.clip(fbm(n,120,2),-1,2)),0,.62+.38*np.clip(e/5,0,1),h*.6,extra=ex)
    if kind=='leaf':
        y,x=np.mgrid[0:n,0:n]/n; v=noise(n,1.5,400,3,ax=1.,ay=14.); m2=fbm(n,140,5,4); A=np.repeat((.58*(1+.10*v+.10*m2))[...,None],3,2)*np.array([.94,1.0,.80]); return save(name,np.clip(A,.05,.9),nrm_from_h((v*.5).astype(np.float32),.4),np.clip(.46+.05*m2,.3,.8),0,1,.5,extra=ex)
    if kind in('crust','meat','greens'):
        a=fbm(n,150,3,5,.6); b=fbm(n,40,9,4,.6); f=noise(n,1.5,6,4)
        if kind=='crust':
            t=np.clip(.5+.30*a+.12*b,0,1)[...,None]; A=np.array([.60,.33,.11])*(1-t)+np.array([.27,.095,.022])*t; bl=np.clip(b-1.25,0,1)[...,None]; A=A*(1-.5*bl)+np.array([.10,.035,.012])*.5*bl; h=b*1.1+a*1.2+f*.18; R=np.clip(.42+.10*b+.05*f,.2,.8)
        elif kind=='meat':
            fi=noise(n,2,26,5,ax=1.,ay=.18); t=np.clip(.55+.28*a+.18*fi,0,1)[...,None]; A=np.array([.34,.135,.055])*(1-t)+np.array([.085,.030,.016])*t; ch=np.clip(b-.7,0,1)[...,None]; A=A*(1-ch)+np.array([.018,.013,.011])*ch; h=fi*1.6+b*1.5+a; R=np.clip(.40+.12*b,.18,.85)
        else:
            rg=1-np.abs(fbm(n,90,5,4,.6)); vn=np.clip(rg,0,1)**6; t=np.clip(.5+.35*a,0,1)[...,None]; A=np.array([.13,.30,.045])*(1-t)+np.array([.33,.47,.13])*t; A=A*(1-.30*np.clip(-b,0,1)[...,None])+np.array([.10,.10,.06])*vn[...,None]; h=rg*4+b*1.6; R=np.clip(.40+.08*b,.2,.8)
        return save(name,np.clip(A,.005,.9),nrm_from_h(h.astype(np.float32),.45),R,0,np.clip(.80+.10*b,.4,1),.5+.1*b,extra=ex)
    raise KeyError(kind)
def one(nm):
    s,n,met,o=texlib.T[nm]
    return proc(nm,s[5:],n,met) if s.startswith('proc:') else scan(nm,s,n,met,o)
if __name__=='__main__':
    a=[x for x in sys.argv[1:] if not x.startswith('--')] or list(texlib.T); force='--force' in sys.argv or len(sys.argv)>1
    todo=[x for x in a if force or not os.path.exists(f'{OUT}/t_{x}.gtex')]
    with cf.ProcessPoolExecutor(5) as ex:
        for r in ex.map(one,todo): print(*r,flush=True)
