"""vk.body - implicit bodies from class-A profile curves (cubic B-splines) blended with G2 superelliptic corners"""
import numpy as np
from scipy.interpolate import BSpline, CubicSpline
from .mesh import *

def bs(pts,n=500):
    """function v(t) from control polygon [(t,v[,mult])] -> C2 cubic B-spline; mult>1 tightens a corner"""
    P=[]
    for p in pts: P+= [p[:2]]*(int(p[2]) if len(p)>2 else 1)
    P=np.asarray(P,float); k=min(3,len(P)-1); kn=np.r_[np.zeros(k),np.linspace(0,1,len(P)-k+1),np.ones(k)]; c=BSpline(kn,P,k)(np.linspace(0,1,n*4))
    t,i=np.unique(np.round(c[:,0],7),return_index=True); c=c[i]; keep=np.r_[True,np.diff(c[:,0])>1e-6]; c=c[keep]; g=np.linspace(c[0,0],c[-1,0],n); v=np.interp(g,c[:,0],c[:,1]); 
    # light gaussian to remove resampling noise, then C2 interpolation
    from scipy.ndimage import gaussian_filter1d
    v2=gaussian_filter1d(v,1.5,mode='nearest'); v2[0],v2[-1]=v[0],v[-1]; f=CubicSpline(g,v2); d0,d1=f(g[0],1),f(g[-1],1); a,b=g[0],g[-1]; va,vb=v2[0],v2[-1]
    def q(x):
        x=np.asarray(x,float); y=f(np.clip(x,a,b)); return y+np.where(x<a,(x-a)*d0,0)+np.where(x>b,(x-b)*d1,0)
    q.a,q.b=a,b; return q
class Body:
    """W(y,z) half width, H(x,z) roof, Ff(x,y) front z, Fr(x,y) rear z; r* blend extents; p exponent.  zc = a z inside the body (start of the front/rear queries)"""
    zc=0.0
    def __init__(s,W,H,Ff,Fr,rs=.14,rt=.12,rf=.25,rr=.15,p=2.35,bottom=None,rb=.05): s.W,s.H,s.Ff,s.Fr,s.rs,s.rt,s.rf,s.rr,s.p,s.bot,s.rb=W,H,Ff,Fr,rs,rt,rf,rr,p,bottom,rb
    def __call__(s,P):
        x,y,z=np.abs(P[:,0]),P[:,1],P[:,2]; ev=lambda r: r(x,y,z) if callable(r) else r
        rs,rt,rf,rr=ev(s.rs),ev(s.rt),ev(s.rf),ev(s.rr); u=[np.maximum(1+(x-s.W(y,z))/rs,0),np.maximum(1+(y-s.H(x,z))/rt,0),np.maximum(1+(z-s.Ff(x,y))/rf,0),np.maximum(1+(s.Fr(x,y)-z)/rr,0)]
        if s.bot is not None: u.append(np.maximum(1+(s.bot(x,z)-y)/s.rb,0))
        p=s.p; return (sum(q**p for q in u)**(1/p)-1)*.12

def surf_z(f,x,y,sgn=1,z0=None,z1=9.0):
    """z of the front (+1) or rear (-1) surface at (x,y) by bisection from z0 (inside) to sgn*z1"""
    z0=getattr(f,'zc',0.0) if z0 is None else z0; x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); s=x.shape; x,y=x.ravel(),y.ravel(); a=np.full(len(x),z0); b=np.full(len(x),z1*sgn)
    for _ in range(40): t=(a+b)/2; n=f(np.stack([x,y,t],1))<0; a=np.where(n,t,a); b=np.where(n,b,t)
    return ((a+b)/2).reshape(s)
def surf_x(f,y,z,x1=2.0):
    y,z=np.broadcast_arrays(np.asarray(y,float),np.asarray(z,float)); s=y.shape; y,z=y.ravel(),z.ravel(); a=np.zeros(len(y)); b=np.full(len(y),x1)
    for _ in range(40): t=(a+b)/2; n=f(np.stack([t,y,z],1))<0; a=np.where(n,t,a); b=np.where(n,b,t)
    return ((a+b)/2).reshape(s)
def surf_y(f,x,z,y0=1.0,y1=5.0):
    x,z=np.broadcast_arrays(np.asarray(x,float),np.asarray(z,float)); s=x.shape; x,z=x.ravel(),z.ravel(); a=np.full(len(x),y0); b=np.full(len(x),y1)
    for _ in range(40): t=(a+b)/2; n=f(np.stack([x,t,z],1))<0; a=np.where(n,t,a); b=np.where(n,b,t)
    return ((a+b)/2).reshape(s)
def fgrad(f,P,e=4e-4):
    G=np.stack([f(P+np.eye(3)[k]*e)-f(P-np.eye(3)[k]*e) for k in range(3)],1); return unit(G)
def pillar(f,ys,nx=.42,sgn=1,xmax=1.4,deg=3):
    """edge of the front/rear glass: x(y) where the surface normal turns by nx; returns callables x(y), z(y) smoothed by a polynomial"""
    xs=[]
    for y in ys:
        x=np.linspace(.2,xmax,400); W=surf_x(f,y,surf_z(f,.2,y,sgn)*.6); x=x[x<float(W)-.002]; z=surf_z(f,x,np.full(len(x),y),sgn); n=np.abs(fgrad(f,np.stack([x,np.full(len(x),y),z],1))[:,0]); i=np.argmax(n>nx) if (n>nx).any() else len(x)-1; xs.append(x[i])
    px=np.polyfit(ys,xs,deg); X=lambda y: np.polyval(px,y); return X,lambda y: surf_z(f,X(y),y,sgn)
