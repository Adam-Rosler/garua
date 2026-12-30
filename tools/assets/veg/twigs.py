"""Parametric 3-D twigs, compound leaves, fronds and flowers used to bake the leaf atlases.
Local frame of every builder: grows along +Y, upper side faces +Z (towards the baking camera), X to the right."""
import math, numpy as np
from geom import norm, orth, rotv, ribbons, tube, curve, merge, xform, interp_path, rot, frames
from leaves import LIB
Z=np.array([0,0,1.]); Y=np.array([0,1.,0]); 
def rnd(rng,a,b,n=None): return rng.uniform(a,b,n)
def pick(rng,names,n,p=None): return np.array([LIB(x) for x in names])[rng.choice(len(names),n,p=p)]
def tint(rng,n,v=.14,h=.06,base=(1,1,1)): l=np.exp(rng.normal(0,v,(n,1))); return np.asarray(base)*l*np.exp(rng.normal(0,h,(n,3))*np.array([1.2,.3,.8]))
STEM=(.10,.075,.045); GREEN=(.085,.12,.035)
def leafy(rng,P,names,L,W,step,ang=(45,70),pitch=(-25,25),phyl='alt',r=(.003,.0012),stem=STEM,curl=(.1,.6),fold=(.1,.35),t0=.06,shrink=.75,tipn=2,p=None,up=.75,roll=25,trans=1.,rough=.5,under=1.35,tv=.14,petiole=.0,nu=2,nv=4,stemsides=5,nrm=None,droop=0.,wave=.0,th=.06,id=0):
    """leaves along the polyline P (n,3)"""
    P=np.asarray(P,float); T=np.linalg.norm(np.diff(P,axis=0),axis=1).sum(); m=[tube(P,np.linspace(*r,len(P)),stemsides,tint=stem)] if r[0]>0 else []
    n=max(1,int(T*(1-t0)/step)); t=t0+(1-t0)*(np.arange(n)+.5)/n; k=2 if phyl=='opp' else 1; t=np.repeat(t,k); N=len(t); X,D=interp_path(P,np.clip(t+rng.normal(0,.006,N),0,1)); z=np.broadcast_to(Z if nrm is None else nrm,(N,3)); s=norm(np.cross(D,z))
    i=np.arange(N); side=np.where(i%2==0,1.,-1.); 
    if phyl=='spiral': az=i*2.39996+rng.normal(0,.2,N); s=np.cos(az)[:,None]*s+np.sin(az)[:,None]*orth(z,D); side=np.ones(N)
    if phyl=='opp': az=(i//2%2)*np.pi/2*.55; s=np.cos(az)[:,None]*s+np.sin(az)[:,None]*orth(z,D)
    a=np.radians(rnd(rng,*ang,N))*(1-.45*np.clip((t-.8)/.2,0,1)); d=np.cos(a)[:,None]*D+np.sin(a)[:,None]*s*side[:,None]; pi=np.radians(rnd(rng,*pitch,N)); d=norm(np.cos(pi)[:,None]*d+np.sin(pi)[:,None]*z-np.array([0,0,1])*droop)
    nn=norm(orth(z*up+rng.normal(0,math.radians(roll),(N,3)),d)); sz=1-(1-shrink)*np.clip((t-.6)/.4,0,1); l=rnd(rng,*L,N)*sz; w=rnd(rng,*W,N)*l; nm=pick(rng,names,N,p)
    if petiole: b=X+d*petiole*l[:,None]; m.append(ribbons(X,d,nn,petiole*l,.0016,layer=-1,tint=stem,trans=.2,nu=1,nv=1,id=1))
    else: b=X
    m.append(ribbons(b,d,nn,l,w,layer=nm,tint=tint(rng,N,tv,th),trans=trans,rough=rough,under=under,nu=nu,nv=nv,curl=rnd(rng,*curl,N),fold=rnd(rng,*fold,N),wave=wave*w,phase=rnd(rng,0,6,N),id=id))
    if tipn: # terminal leaves
        q=tipn; az=np.linspace(-.5,.5,q)+rng.normal(0,.12,q); d=norm(np.cos(az)[:,None]*D[-1]+np.sin(az)[:,None]*s[-1]*1.0+rng.normal(0,.1,(q,3))); l=rnd(rng,*L,q)*shrink; m.append(ribbons(np.repeat(P[-1:],q,0),d,norm(Z+rng.normal(0,.3,(q,3))),l,rnd(rng,*W,q)*l,layer=pick(rng,names,q,p),tint=tint(rng,q,tv,th),trans=trans,rough=rough,under=under,nu=nu,nv=nv,curl=rnd(rng,*curl,q),fold=rnd(rng,*fold,q),id=id))
    return merge(m)
def branched(rng,L,nside,fn,side_len=(.35,.6),ang=(28,48),t=(.12,.75),wob=.10,droop=0.,zspread=.35,r=(.005,.0018),stem=STEM):
    """main axis with alternating side twigs; fn(P,k) -> mesh of one leafy axis"""
    A=curve((0,0,0),(rng.normal(0,.04),1,rng.normal(0,.03)),L,10,droop=droop,wob=wob,rng=rng,up=Z); m=[tube(A,np.linspace(*r,len(A)),6,tint=stem),fn(A,0)]; ts=np.linspace(*t,nside)+rng.normal(0,.02,nside) if nside else []
    for k,q in enumerate(ts):
        X,D=interp_path(A,[q]); sd=1 if k%2==0 else -1; a=math.radians(rnd(rng,*ang)); d=math.cos(a)*D[0]+math.sin(a)*np.array([sd,0,0])+Z*rng.normal(0,zspread); m.append(fn(curve(X[0],d,L*rnd(rng,*side_len)*(1.05-q*.5),7,droop=droop,wob=wob*1.2,rng=rng,up=Z),k+1))
    return merge(m)
# ---------------------------------------------------------------- compound leaves
def pinnate(rng,base,d,n,L,pairs,names,ll,lw,ang=62,droop=.5,terminal=True,r=.0014,stem=GREEN,t0=.16,prof=None,vee=.18,tv=.10,trans=1.,rough=.5,under=1.3,nu=2,nv=3,opp=True,jit=6,curl=(.05,.4),fold=(.05,.3),sweep=.15,tm=(1,1,1),lsweep=0.,wave=0.,stemsides=4,th=.05):
    """one pinnate leaf: rachis + leaflet pairs. ll leaflet length (m), lw width/length"""
    d=norm(d); n=orth(np.asarray(n,float),d); P=curve(base,d,L,9,droop=droop,wob=.03,rng=rng,up=n); m=[tube(P,np.linspace(r,r*.35,len(P)),stemsides,tint=stem,trans=.25,rough=.6)]
    t=np.linspace(t0,.985 if not terminal else .93,pairs); prof=prof or (lambda q:.72+.42*np.sin(np.pi*np.clip(q*.92+.08,0,1))); T=np.repeat(t,2)+(0 if opp else np.tile([0,.5/pairs*(1-t0)],pairs)); X,D=interp_path(P,np.clip(T,0,1)); N=len(T); sd=np.tile([1.,-1.],pairs)
    nn=orth(np.broadcast_to(n,(N,3)),D); s=np.cross(D,nn)*sd[:,None]; a=np.radians(ang*(1-.35*T)+rng.normal(0,jit,N)); dd=norm(np.cos(a)[:,None]*D+np.sin(a)[:,None]*s+nn*(vee+rng.normal(0,.10,N))[:,None]); l=ll*prof(T)*rnd(rng,.9,1.1,N); w=l*lw*rnd(rng,.9,1.1,N)
    ln=norm(nn+rng.normal(0,.12,(N,3))-s*vee); m.append(ribbons(X,dd,ln,l,w,layer=pick(rng,names,N),tint=tint(rng,N,tv,th,tm),trans=trans,rough=rough,under=under,nu=nu,nv=nv,curl=rnd(rng,*curl,N),fold=rnd(rng,*fold,N),sweep=lsweep*sd,wave=wave*w))
    if terminal: m.append(ribbons(P[-1:],norm(P[-1]-P[-2])[None],nn[-1:],ll*prof(1.)*1.05,ll*lw,layer=pick(rng,names,1),tint=tint(rng,1,tv,th,tm),trans=trans,rough=rough,under=under,nu=nu,nv=nv,curl=.2,fold=.1))
    return merge(m)
def bipinnate(rng,base,d,n,L,pairs,plen,pl_pairs,name,ll,lw,ang=58,droop=.55,tm=(1,1,1),r=.0018,tv=.09,vee=.1,pang=70,t0=.2,prof=None):
    """fern-like leaf (jacaranda, delonix): pinnae carry tiny leaflets"""
    d=norm(d); n=orth(np.asarray(n,float),d); P=curve(base,d,L,10,droop=droop,wob=.03,rng=rng,up=n); m=[tube(P,np.linspace(r,r*.4,len(P)),4,tint=GREEN,trans=.2)]; t=np.linspace(t0,.97,pairs); X,D=interp_path(P,t); prof=prof or (lambda q:.55+.55*np.sin(np.pi*np.clip(q*.85+.12,0,1)))
    for i in range(pairs):
        nn=orth(n[None],D[i][None])[0]; s=np.cross(D[i],nn)
        for sd in(1,-1):
            a=math.radians(ang*(1-.35*t[i])+rng.normal(0,4)); dd=norm(math.cos(a)*D[i]+math.sin(a)*s*sd+nn*(vee+rng.normal(0,.08))); m.append(pinnate(rng,X[i],dd,norm(nn+rng.normal(0,.1,3)),plen*float(prof(t[i])),pl_pairs,[name],ll,lw,ang=pang,droop=.25,terminal=True,r=.0007,t0=.05,prof=lambda q:.75+.3*np.sin(np.pi*np.clip(q,0,1)),vee=.05,tv=tv,nu=1,nv=1,curl=(0,0),fold=(0,0),tm=np.asarray(tm)*np.exp(rng.normal(0,.05)),jit=3,stemsides=3))
    return merge(m)
def rosette(rng,k,fn,L=.12,spread=(35,85),stem=STEM,r=(.006,.004),z=.55):
    """k compound leaves spreading from a stubby twig end; fn(base,dir,normal,i)"""
    A=curve((0,0,0),(0,1,0),L,4,wob=.05,rng=rng); m=[tube(A,np.linspace(*r,len(A)),6,tint=stem)]
    for i in range(k):
        az=2*np.pi*(i/k)+rng.normal(0,.25); q=rnd(rng,.35,1.); X,_=interp_path(A,[q]); el=math.radians(rnd(rng,*spread)); d=np.array([math.sin(az)*math.sin(el),math.cos(el)*.8+.25*math.cos(az),math.cos(az)*math.sin(el)*z]); m.append(fn(X[0],norm(d),norm(np.array([0,.35,1.])+rng.normal(0,.15,3)),i))
    return merge(m)
# ---------------------------------------------------------------- flowers
def corolla(rng,c,axis,R,names,n=5,open=70,wl=.75,curl=.7,fold=.1,tb=None,trans=.95,rough=.6,tv=.05,wave=.05,nu=3,nv=5,up=None,tilt=0,under=1.05,sweep=0.,t=(1,1,1)):
    """n petals around axis; open = angle from the axis (deg)"""
    axis=norm(axis); u=orth(np.array([[.3,.2,.9]]),axis[None])[0]; v=np.cross(axis,u); az=2*np.pi*np.arange(n)/n+rng.normal(0,.06,n)+rng.uniform(0,6); o=math.radians(open)+rng.normal(0,.05,n); r=np.cos(az)[:,None]*u+np.sin(az)[:,None]*v; d=np.cos(o)[:,None]*axis+np.sin(o)[:,None]*r; nn=np.sin(o)[:,None]*axis-np.cos(o)[:,None]*r
    return ribbons(np.repeat(np.asarray(c,float)[None],n,0),d,nn,R*rnd(rng,.93,1.06,n),R*wl,layer=pick(rng,names,n),tint=tint(rng,n,tv,.03,t),trans=trans,rough=rough,under=under,nu=nu,nv=nv,curl=curl,fold=fold,wave=wave*R*wl,phase=rnd(rng,0,6,n),sweep=sweep,id=2)
def trumpet(rng,c,axis,L,R,tubecol,names,curl=1.4,n=5,wl=1.05,bell=.45,tubet=.8,inside=None,t=(1,1,1)):
    """tubular flower: flaring tube + lobes"""
    axis=norm(axis); s=np.linspace(0,1,6); P=np.asarray(c)[None]+axis[None]*(s*L)[:,None]+np.array([0,0,-1.])*(.10*L*s**2)[:,None]; rr=R*(.12+bell*s**1.6); m=[tube(P,rr,8,tint=tubecol,trans=tubet,rough=.55,id=2)]
    if inside is not None: m.append(tube(P[3:]+axis*.001,rr[3:]*.93,8,tint=inside,trans=.4,id=2))
    u=orth(np.array([[.3,.2,.9]]),axis[None])[0]; v=np.cross(axis,u); az=2*np.pi*np.arange(n)/n+rng.uniform(0,6); r=np.cos(az)[:,None]*u+np.sin(az)[:,None]*v; b=P[-1]+r*rr[-1]*.92; d=norm(axis*.75+r*.65); nn=norm(axis*.65-r*.75)
    m.append(ribbons(b,d,-nn*-1,R*rnd(rng,.75,.95,n),R*wl,layer=pick(rng,names,n),tint=tint(rng,n,.05,.03,t),trans=.95,rough=.6,under=1.05,nu=2,nv=4,curl=curl*-1*-1,fold=-.15,wave=.05*R,phase=rnd(rng,0,6,n),id=2)); return merge(m)
def sphere(c,r,col,seg=7,rough=.4,trans=.1,id=3):
    a=np.linspace(0,np.pi,seg); P=np.asarray(c)[None]+np.stack([np.zeros(seg),-np.cos(a)*r,np.zeros(seg)],1); m=tube(P,np.maximum(np.sin(a)*r,1e-5),max(5,seg),tint=col,rough=rough,trans=trans,id=id); q=m['v'][:,:3]-np.asarray(c); m['v'][:,3:6]=q/np.maximum(np.linalg.norm(q,axis=1,keepdims=True),1e-9); return m
def cluster_points(rng,n,r,flat=1.): p=rng.normal(0,1,(n,3)); p/=np.linalg.norm(p,axis=1,keepdims=True); return p*(rng.random((n,1))**(1/3))*r*np.array([1,1,flat])
