"""mkit - registry + recurring recipes (paint, masonry, cracks, streaks, scatter) on top of txlib. Every recipe returns a Lay at W=2048."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
W=2048
REG={}
FOOT={'plaster':'concrete','concrete':'concrete','brick':'concrete','stone':'tile','tile':'tile','wood':'wood','metal':'metal','asphalt':'asphalt','grass':'grass','sand':'sand','pebble':'pebble','dirt':'grass','carpet':'carpet','fabric':'carpet','leather':'carpet','rubber':'asphalt','plastic':'tile','glass':'tile','ceramic':'tile'}
def mat(name,group,phys,wet=(.6,.7),tint=False,alpha=None,stoch=True,cells=None,desc='',**kw):
    """decorator. wet=(wetMul,porosity). tint: neutral albedo; alpha 'tint' stores a paint mask, 'opacity' a real alpha. cells=(nx,ny) structural units per repeat."""
    def d(f): REG[name]=dict(fn=f,group=group,phys=phys,wetMul=wet[0],porosity=wet[1],tintable=bool(tint),alpha=alpha or 'none',stochastic=bool(stoch and not cells),cells=cells,desc=desc,**kw); return f
    return d
def fit(L,m,W_=W):
    """cover an m-metre tile with whole repeats of L (size error absorbed by a small rescale)"""
    r=max(1,int(round(m/L.m))); return relay(L,W_,m,reps=r)
def Q(L,reps=2,n=10,seed=1,m=None,**k):
    q=quilt(L,reps,n,seed=seed,**k); return relay(q,m=m) if m else q
def finish(L,ao=1.0,base=0.35):
    """AO consistent with the final relief (keeps the finer scan AO)"""
    a=ao_from_h(L.h,L.m,ao); L.ao=np.minimum(a,1-(1-L.ao)*base if base<1 else L.ao).astype(F); return L
def streaks(seed,lo=3,hi=60,ay=7.0,beta=2.0): return noise(W,seed,beta,lo,hi,1.0,ay)
def aged(L,k=.04,seed=1,ay=7.0):
    """run-off streaks and soft blotches, multiplicative, mean preserving"""
    n=np.clip(streaks(seed,12,160,ay),-1.2,2.5); b=noise(L.W,seed+1,1.8,6,40); f=np.exp(-k*(.7*n+.5*b)); L.alb=L.alb*(f/f.mean())[...,None]; L.rough=np.clip(L.rough+.03*k/.04*.5*b*.5,.03,1); return L
def runs(L,ny,k=.10,seed=1,spots=.05):
    """dust washed down by drizzle on smooth painted panels: thin lines that start under each of the ny joints (v = down) and die out after 5-60 cm, and faint dried drops"""
    W_=L.W; a=noise(W_,seed,1.1,20,420); ln=uni(noise(W_,seed+1,1.2,20,300)); wob=(noise(W_,seed+2,2.4,2,20)*.0012/L.m*W_).astype(F); f=np.zeros((W_,W_),F); r=np.random.default_rng(seed)
    for j in range(ny):
        y0,y1=round(j*W_/ny),round((j+1)*W_/ny); d=((np.arange(y1-y0)+.5)/W_*L.m)[:,None].astype(F); q=r.integers(0,W_); le=.05+.55*ln[q]**2; f[y0:y1]=np.clip(a[(q*7)%W_]-.55,0,2.2)*np.exp(-(d/le)**1.3)
    f=warp(f,wob,np.zeros_like(wob)); g=noise(W_,seed+3,.6,140,520); s=smooth(2.3,2.9,g)*uni(noise(W_,seed+4,1.8,3,20)); L.alb=L.alb*(np.exp(-k*f)*(1+spots*s))[...,None]; L.rough=np.clip(L.rough+.10*np.clip(f,0,1)*(k/.1)+.12*s,.03,1).astype(F); L.alb=np.clip(L.alb,0,1).astype(F); return L
def even_grain(src,m,seed,target,contrast=.95,sat=.3,rough=.87,rk=.8,cut=.22,win=.20,k=.9,z=3.4,rot=True,uk=.8,lo=.014,hi=.07,**kw):
    """a scan turned into pure grain: resynthesised at true scale, flattened, equally strong everywhere, and without the few spots that would come back with every repeat"""
    L=synth(src,m,seed=seed,rot=rot,**kw); flatten(L,cut,k); uniformise(L,win,uk); landmarks(L,lo,hi,z,seed=seed+77); uniformise(L,win,uk*.6); calib(L,target,contrast,sat); return rlev(L,rough,rk)
def unjoint(L,rows,ends,r=3):
    """lift the joint lines out of a plank scan, so that repairs between them cannot tear them. rows: v pixel of every long joint, ends: u pixel of the butt joint in the plank below it. returns the function that lays the joints back"""
    n=L.W; pitch=n//len(rows); B=[(slice(0,n),0,y) for y in rows]+[(np.arange(y+r+1,y+pitch-r)%n,1,x) for y,x in zip(rows,ends)]; old=L.copy(); t=(np.arange(-r,r+1)+r+1)/(2*r+2)
    for k in L.maps():
        x=getattr(L,k)
        for along,ax,c in B:
            q=(c+np.arange(-r,r+1))%n; a,b=(c-r-1)%n,(c+r+1)%n
            if ax==0: x[q]=(x[a][None]*(1-t).reshape(-1,*[1]*(x.ndim-1))+x[b][None]*t.reshape(-1,*[1]*(x.ndim-1))).astype(F)
            else: x[np.ix_(along,q)]=(x[along,a][:,None]*(1-t).reshape(1,-1,*[1]*(x.ndim-2))+x[along,b][:,None]*t.reshape(1,-1,*[1]*(x.ndim-2))).astype(F)
    J=np.zeros((n,n),bool)
    for along,ax,c in B:
        q=(c+np.arange(-r,r+1))%n
        if ax==0: J[q]=True
        else: J[np.ix_(along,q)]=True
    flat={k:getattr(L,k)[J].copy() for k in L.maps()}
    def back(M):
        for k in M.maps():
            x=getattr(M,k); x[J]=x[J]*(getattr(old,k)[J]/np.maximum(flat[k],1e-4)) if k=='alb' else x[J]+getattr(old,k)[J]-flat[k]
        return M
    return back
def mottle(L,k,seed,lo=.45,hi=.03,beta=1.3,r=.0):
    """tone between `lo` and `hi` metres that belongs to the material (dense and lean mix, polish): what is left of a grain once it is too far away to be resolved"""
    n=noise(L.W,seed,beta,L.m/lo,L.m/hi); f=np.exp(k*n); L.alb=(L.alb*(f/f.mean())[...,None]).astype(F)
    if r: L.rough=np.clip(L.rough-r*n,.03,1).astype(F)
    return L
def undul(L,amp,lo=2,hi=12,seed=9): return L.addh(noise(L.W,seed,2.4,lo,hi)*amp)
def paint(L,alb=.62,contrast=.8,rough=.8,rk=.8,cut=.5,k=.95): flatten(L,cut,k); neutral(L); calib(L,alb,contrast); return rlev(L,rough,rk)
def plain(col,rough=.5,m=1.0,seed=1,mott=.03,grain=.0,rvar=.04,W_=W):
    """uniform manufactured surface with faint mottling (glaze, paint, plastic, cement)"""
    c=np.asarray(col,F)*np.ones(3,F); n=.6*noise(W_,seed,2.0,3,40)+.4*noise(W_,seed+1,1.0,40,500); a=c[None,None]*np.exp(mott*n)[...,None]; L=Lay(W_,m,a,0,np.clip(rough+rvar*noise(W_,seed+2,1.8,2,60),.03,1))
    if grain: L.addh(noise(W_,seed+3,.6,W_/12,W_/2.2)*grain)
    return L
def glaze(col,rough=.12,m=1.0,seed=1,wav=.00012,peel=.000012,mott=.03):
    """glazed ceramic: gentle undulation + orange peel"""
    L=plain(col,rough,m,seed,mott,rvar=.02); L.addh(noise(W,seed+5,2.5,max(3,m/.12),m/.025)*wav); L.addh(noise(W,seed+6,1.0,m/.012,m/.004)*peel); return L
def loosen(U,v,k=9,it=3):
    """deal random per-unit values out so that light, dark or oddly coloured units never gather (a cluster is what betrays the repeat): the same values, in an order whose neighbours differ"""
    from scipy.spatial import cKDTree
    v=np.asarray(v,float); c=np.minimum(np.mod(U.r[:,:2],U.m),U.m*(1-1e-9)); _,j=cKDTree(c,boxsize=U.m).query(c,k=min(k,U.n)); o=(v-v.mean())/(v.std()+1e-12)
    for _ in range(it): o=o-.8*o[j[:,1:]].mean(1); o/=o.std()+1e-12
    return np.sort(v)[np.argsort(np.argsort(o))]
def deal(U,n,probs,rng):
    """category 0..n-1 per unit with the given shares, spread evenly over the wall or floor"""
    q=loosen(U,(rng.permutation(U.n)+.5)/U.n); return np.minimum(np.searchsorted(np.cumsum(probs)/np.sum(probs),q),n-1)
def edgy(m,seed,lo=.6,hi=.022,beta=1.7):
    """wobble of a real arris: long bends and a few chips; wavelengths in metres (a fixed number of cycles per tile gave a zip fastener on large tiles)"""
    return noise(W,seed,beta,m/lo,m/hi)
def masonry(m,rects,face,mortar,seed=1,rad=.003,bevel=.004,depth=.006,edge=.0006,efreq=(.6,.022),tone=.05,hue=.015,tilt=0.0,lift=0.0,rvar=.03,scale=1.0,rots=(0,2),flip=True,pk=2.0,aa=1.2,mdet=1.0,ao=1.0,U=None,ret=False,contour=None,fbase=.35,evn=.6):
    """lay units (rects from bond()/lists) with faces cut from a scan and joints filled from another. Returns a finished Lay (and the unit raster)."""
    rng=np.random.default_rng(seed*7+3)
    if U is None: U=raster_units(W,m,rects,rad,edge=edgy(m,seed+1,*efreq) if edge else None,edge_amp=edge)
    B=even(U,unit_tex(U,face,seed+2,scale,rots,flip),evn); n=U.n
    t=np.exp(loosen(U,rng.normal(0,tone,n))); h=np.exp(rng.normal(0,hue,(n,3))); B.alb=B.alb*per(U,t[:,None]*h,1.0); B.rough=np.clip(B.rough+per(U,rng.normal(0,rvar,n)),.03,1)
    I=np.maximum(U.id,0); ca,sa=np.cos(U.r[:,4])[I].astype(F),np.sin(U.r[:,4])[I].astype(F); gx=ca*U.lx-sa*U.ly; gy=sa*U.lx+ca*U.ly; tx,ty=per(U,rng.normal(0,tilt,n)),per(U,rng.normal(0,tilt,n)); B.sx=B.sx+tx; B.sy=B.sy+ty; B.h=B.h+tx*gx+ty*gy+per(U,rng.normal(0,lift,n))
    B.addh(profile(U.sd,bevel,depth*.85,pk)); M=fit(mortar,m) if mortar.m!=m or mortar.W!=W else mortar.copy(); M.h=M.h*mdet-depth; M.sx*=mdet; M.sy*=mdet; px=m/W
    sd=U.sd if contour is None else U.sd+contour; t=np.clip(.5-sd/(2*aa*px),0,1); R=blend(M,B,t); finish(R,ao,fbase); R.m=m; return (R,U,B,t) if ret else R
def cracks(m,n,seed,step=.012,length=(.4,1.6),wander=.35,branch=.03,W_=W,mask=None):
    """random-walk crack network on the torus. returns distance (metres) to the nearest crack centreline and a per-pixel strength 0..1"""
    rng=np.random.default_rng(seed); C=np.zeros((W_,W_),np.uint8); S=np.zeros((W_,W_),F); todo=[]
    for _ in range(n): todo.append((rng.uniform(0,m),rng.uniform(0,m),rng.uniform(0,2*math.pi),rng.uniform(*length),1.0))
    while todo:
        x,y,a,l,s=todo.pop(); d=0; a0=a
        while d<l:
            a=a0+.72*(a-a0)+rng.normal(0,wander); x2,y2=x+math.cos(a)*step,y+math.sin(a)*step; k=W_/m; w=s*(1-.75*(d/l))
            for ox in (-1,0,1):
                for oy in (-1,0,1):
                    p=(int((x+ox*m)*k*16),int((y+oy*m)*k*16)); q=(int((x2+ox*m)*k*16),int((y2+oy*m)*k*16))
                    if max(p[0],q[0])<-64 or min(p[0],q[0])>W_*16+64 or max(p[1],q[1])<-64 or min(p[1],q[1])>W_*16+64: continue
                    cv2.line(C,p,q,255,1,cv2.LINE_8,4); cv2.line(S,p,q,float(w),7,cv2.LINE_8,4)
            if rng.random()<branch and l-d>.15: todo.append((x2,y2,a+rng.choice([-1,1])*rng.uniform(.6,1.4),(l-d)*rng.uniform(.3,.8),w*.8))
            x,y=x2%m,y2%m; d+=step
    jx=noise(W_,seed+5,1.6,30,400)*.0016*W_/m; jy=noise(W_,seed+6,1.6,30,400)*.0016*W_/m; D=dist(C==0)*m/W_; return warp(D,jx,jy),warp(gauss(S,2),jx,jy)
def crackle(L,D,S,width=.0015,depth=.004,dark=.35,seed=3,spall=.004):
    """cut a crack field into a layer: opened core, dirty lip, slight spalling"""
    w=width*np.clip(.55+.45*noise(L.W,seed,1.4,8,120),.12,2)*np.clip(S*1.4,0,1.2); core=smooth(w+.0006,w*.35,D)*(S>.02); lip=smooth(spall,0,D)*np.clip(S*1.5,0,1)*n01(noise(L.W,seed+1,1.5,20,300)-.4,.9)
    L.addh(-(core*depth+lip*depth*.12)); L.alb=L.alb*(1-core*(1-dark))[...,None]*(1-.12*lip)[...,None]; L.ao=L.ao*(1-.55*core); L.rough=np.clip(L.rough+.1*core,0,1); return L
def recolour(L,cols,seed,k=1.0,scale=(3,20)):
    """blend towards several colours by smooth noise (luminance kept)"""
    for i,c in enumerate(cols): t=np.clip(noise(L.W,seed+i,2.0,*scale)*.5+.1,0,1)*k; tone(L,c,t)
    return L
def edges1(m,n,seed=0,wob=0.0,axis=1,W_=W):
    """distance (metres) to n evenly spaced straight joints per tile; joints sit on u (axis=1) or v (axis=0) = k/n, slightly wandering"""
    x=(np.arange(W_)+.5)/W_*m; X=np.broadcast_to(x[None] if axis==1 else x[:,None],(W_,W_)).astype(F); p=m/n; X=X+(noise(W_,seed,2.0,2,40)*wob if wob else 0); return np.abs(X-np.round(X/p)*p).astype(F)
def cells(m,nx,ny,W_=W):
    x=(np.arange(W_)+.5)/W_; return (np.floor(x*ny).astype(int)[:,None]%ny)*nx+(np.floor(x*nx).astype(int)[None]%nx)
def scored(L,nx,ny,w=.008,depth=.005,band=0.0,tone=.04,hue=.005,rvar=.02,seed=1,lift=0.0,tilt=0.0,wob=.0006,dirt=.5,dirtcol=(.13,.112,.092),lip=.003,chip=0.0):
    """tool joints into a cast slab: rounded lips, dirty groove, optional smooth trowelled border, per-bay tone. joints at u=k/nx, v=k/ny"""
    m=L.m; W_=L.W; rng=np.random.default_rng(seed); d=np.minimum(edges1(m,nx,seed+1,wob,1,W_) if nx else np.full((W_,W_),9,F),edges1(m,ny,seed+2,wob,0,W_) if ny else np.full((W_,W_),9,F)); c=cells(m,max(nx,1),max(ny,1),W_); n=max(nx,1)*max(ny,1)
    if band: b=smooth(band+.004,band-.004,d); L.sx=L.sx*(1-.8*b); L.sy=L.sy*(1-.8*b); L.h=mix(L.h,gauss(L.h,6),b*.8); L.rough=L.rough-.08*b; L.alb=L.alb*(1+.05*b)[...,None]
    t=np.exp(rng.normal(0,tone,n)); hu=np.exp(rng.normal(0,hue,(n,3))); L.alb=L.alb*((t[:,None]*hu)[c]).astype(F); L.rough=np.clip(L.rough+rng.normal(0,rvar,n)[c],.03,1).astype(F)
    if lift or tilt:
        x=(np.arange(W_)+.5)/W_; lx=((x*max(nx,1))%1-.5)*m/max(nx,1)*(nx>0); ly=((x*max(ny,1))%1-.5)*m/max(ny,1)*(ny>0); tx,ty,z=rng.normal(0,tilt,n)[c]*(nx>0),rng.normal(0,tilt,n)[c]*(ny>0),rng.normal(0,lift,n)[c]; L.h=(L.h+tx*lx[None]+ty*ly[:,None]+z).astype(F); L.sx=L.sx+tx.astype(F); L.sy=L.sy+ty.astype(F)
    if chip: d=d-np.clip(noise(W_,seed+5,1.4,10,160)-1.25,0,2)*chip
    g=smooth(w/2+lip,w/2-.0008,d); L.addh(-depth*g); q=smooth(w/2+.0012,w/2-.0012,d); k=np.clip(q*(dirt+.25*noise(W_,seed+3,1.5,8,120)),0,1); L.alb=mix(L.alb,np.broadcast_to(np.asarray(dirtcol,F),L.alb.shape),k); L.rough=mix(L.rough,np.full_like(L.rough,.95),q); return L,d
def sprites(i,size,res='2K',minpx=900,W_=2048):
    """cut an ambientCG cut-out atlas into single sprites (connected components of the opacity). size = metres across the atlas"""
    f=acg_fetch(i,res); USED[('acg',i)]=1; a=s2l(imread(f['diff'])); op=imread(f['op'],True) if 'op' in f else imread(f['diff'],True)*0+1; H,Wd=op.shape; n=imread(f['nor'])*2-1 if 'nor' in f else np.zeros((H,Wd,3),F)+np.array([0,0,1],F); r=imread(f['rough'],True) if 'rough' in f else np.full((H,Wd),.6,F); z=np.sqrt(np.clip(1-n[...,0]**2-n[...,1]**2,.05,1)); sx,sy=-n[...,0]/z,n[...,1]/z
    k,lab,st,_=cv2.connectedComponentsWithStats((op>.4).astype(np.uint8),connectivity=8); out=[]
    for j in range(1,k):
        x,y,w,h,ar=st[j]
        if ar<minpx: continue
        x0,y0,x1,y1=max(x-3,0),max(y-3,0),min(x+w+3,Wd),min(y+h+3,H); q=np.s_[y0:y1,x0:x1]; o=op[q]*(cv2.dilate((lab[q]==j).astype(np.uint8),np.ones((3,3),np.uint8))>0); col=a[q].copy(); m_=o>.9
        if m_.sum()<50: continue
        fill=col[m_].mean(0); col=np.where((o>.6)[...,None],col,fill); out.append(dict(alb=col.astype(F),op=o.astype(F),sx=sx[q].astype(F),sy=sy[q].astype(F),rough=r[q].astype(F),mpp=size/Wd,id=f'{i}#{j}'))
    return out
def mipped(s,sc):
    """sprite pre-shrunk by powers of two so that the remaining scale is 0.5..1 (cached on the sprite)"""
    lv=0
    while sc<.5 and min(s['op'].shape)>>(lv+1)>=6: sc*=2; lv+=1
    M=s.setdefault('mip',{0:s})
    for k in range(1,lv+1):
        if k not in M: q=M[k-1]; h,w=q['op'].shape; M[k]={a:cv2.resize(q[a],(max(w//2,2),max(h//2,2)),interpolation=cv2.INTER_AREA) for a in('alb','op','sx','sy','rough')}
    return M[lv]
def scatter(L,spr,n,size,seed=1,tilt=.3,rise=.0,bend=.0,tone=.12,hue=.05,cols=None,pos=None,shade=.35,blur=.35,rough=None,mask=None,nk=1.0,zbase=None,ang=None,persp=True):
    """drop n sprites on the torus, painter's order. size=(min,max) long side in metres; rise = metres of pile height gained from first to last; cols = list of (rgb target, probability) to recolour; shade = contact shadow under each"""
    rng=np.random.default_rng(seed); W_=L.W; ppm=W_/L.m; cov=np.zeros((W_,W_),F); P=pos if pos is not None else rng.random((n,2))
    if cols: cc=np.array([c for c,_ in cols],F); pr=np.array([p for _,p in cols]); pr=pr/pr.sum()
    for k in range(len(P)):
        s=spr[int(rng.integers(len(spr)))]; sz=math.exp(rng.uniform(math.log(size[0]),math.log(size[1]))); s=mipped(s,sz*ppm/max(s['op'].shape)); h,w=s['op'].shape; sc=sz*ppm/max(h,w); th=rng.uniform(0,2*math.pi) if ang is None else ang(rng); fl=-1 if rng.random()<.5 else 1
        tx,ty=rng.normal(0,tilt,2); sq=np.array([[1/math.sqrt(1+tx*tx),0],[0,1/math.sqrt(1+ty*ty)]]) if persp else np.eye(2); R=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]]); M=sq@R@np.diag([fl*sc,sc]); r=int(math.ceil(sc*math.hypot(h,w)/2))+3
        if mask is not None and mask[int(P[k][0]*W_)%W_,int(P[k][1]*W_)%W_]<rng.random(): continue
        T=np.concatenate([M,(np.array([r,r])-M@np.array([w/2,h/2]))[:,None]],1)
        g=lambda x: cv2.warpAffine(x,T,(2*r,2*r),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE if x.ndim==3 else cv2.BORDER_CONSTANT)
        o=np.clip(g(s['op'])*1.15-.08,0,1); al=g(s['alb']); sx,sy=g(s['sx'])*nk,g(s['sy'])*nk; J=np.linalg.inv(R@np.diag([fl,1])).T; gx=J[0,0]*sx+J[0,1]*sy+tx; gy=J[1,0]*sx+J[1,1]*sy+ty
        cy,cx=int(P[k][0]*W_),int(P[k][1]*W_); d=np.arange(-r,r); ix=np.ix_((cy+d)%W_,(cx+d)%W_); yy,xx=np.meshgrid(d/ppm,d/ppm,indexing='ij')
        if cols: Y=lum(al); c=cc[rng.choice(len(cc),p=pr)]; m_=max(float((Y*o).sum()/max(o.sum(),1e-3)),1e-3); al=mix(al/m_*float(lum(c[None])[0]),(Y/m_)[...,None]*c,.65)
        al=al*np.exp(rng.normal(0,tone))*np.exp(rng.normal(0,hue,3)).astype(F); z=(rise*k/len(P) if zbase is None else zbase(k,rng))+gauss_np(L.h[ix],2)*(.0 if rise else 1)+(tx*xx+ty*yy)+.0015
        if shade: sh=cv2.GaussianBlur(o,(0,0),max(blur*.02*ppm,1.0)); L.ao[ix]*=(1-shade*sh*(1-o)); L.alb[ix]*=(1-.5*shade*sh*(1-o))[...,None]
        b=bend*(1-((xx*xx+yy*yy)/(max(r/ppm,1e-3)**2))); L.alb[ix]=mix(L.alb[ix],al,o); L.h[ix]=mix(L.h[ix],(z+b).astype(F),o); L.sx[ix]=mix(L.sx[ix],gx.astype(F),o); L.sy[ix]=mix(L.sy[ix],gy.astype(F),o); L.rough[ix]=mix(L.rough[ix],g(s['rough']) if rough is None else np.full_like(o,rough+rng.normal(0,.04)),o); L.metal[ix]*=(1-o); L.ao[ix]=mix(L.ao[ix],np.ones_like(o),o); cov[ix]=np.maximum(cov[ix],o)
        if L.op is not None: L.op[ix]=np.maximum(L.op[ix],o)
    return L,cov
def gauss_np(x,s): return cv2.GaussianBlur(np.asarray(x,F),(0,0),s)
