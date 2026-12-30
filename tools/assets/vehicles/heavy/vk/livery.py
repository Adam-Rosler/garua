"""vk.livery - per-vehicle paint atlas: decals + baked dirt/wear over the runtime paint colour.
Atlas faces (metres -> px): l = left side (+X), r = right side, f = front, b = rear, t = roof.   albedo.a = coverage over the runtime paint, orm = (ao, roughness, metal, 1)"""
import sys, os, math, numpy as np, cv2
from .draw import *
from .mesh import *
from .mesh import _uniq_rows
sys.path.insert(0,os.path.join(ROOT,'tools/common')); import gtex
TEXD='tex/vehicles'
def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16)/255 for i in(0,2,4))
def spray(n,seed):
    """dried spatter of road water: droplets of 1-5 px, 0..1, periodic"""
    r=np.random.default_rng(seed+977); o=np.zeros((n,n),np.float32)
    for sg,dn in((.62,.013),(1.0,.0050),(1.6,.0012),(2.6,.00022)):
        k=int(dn*n*n); m=np.zeros((n,n),np.float32); m[r.integers(0,n,k),r.integers(0,n,k)]=r.uniform(.35,1.,k); q=int(sg*4)+2; m=cv2.GaussianBlur(np.pad(m,q,mode='wrap'),(0,0),sg)[q:-q,q:-q]; o+=np.clip(m*(2*math.pi*sg*sg)*1.9-.55,0,1)
    return np.clip(o,0,1)
class Livery:
    def __init__(s,id,lo,hi,size=(2048,2048),front=.75,pad=.03,axis_long=2,ppm=1e9,pk=None,rows=None):
        s.id=id; s.lo,s.hi=np.asarray(lo,float)-pad,np.asarray(hi,float)+pad; W,H=size; s.W,s.H=W,H; L=s.hi-s.lo; Lx,Ly,Lz=L; G=8
        if pk:   # explicit pixel densities (sides, front/rear, top) for bodies that are mostly seen from above
            ps,pf,pt=pk; hs=int(Ly*ps)+1; yt=3*G+2*hs; xc=2*G+int(Lz*max(ps,pt))+1; xb=xc+G+int(Lx*pf)+1; yf=2*G+int(Ly*pf)+1; assert yt+Lx*pt<H-G and (pf==0 or xb+Lx*pf<=W-G),('atlas too small',yt+Lx*pt,H,xb+Lx*pf,W)
            s.F=dict(l=(G,G,ps),r=(G,2*G+hs,ps),f=(xc,G,pf),b=(xb,G,pf),t=(G,yt,pt)); s.R=dict(l=(G,G,G+Lz*ps,G+hs),r=(G,2*G+hs,G+Lz*ps,2*G+2*hs),f=(xc,G,xc+Lx*pf,G+Ly*pf),b=(xb,G,xb+Lx*pf,G+Ly*pf),t=(G,yt,G+Lz*pt,yt+Lx*pt)); s.bl=((W-G)/W,(H-G)/H); s.A={}; yb=int(yt+Lx*pt)+G; fr=[[xc,yf,W-G,H-3*G],[G,yb,W-G,H-3*G]]; s._free=max(fr,key=lambda q:(q[2]-q[0])*(q[3]-q[1])); s._cur=[s._free[0],s._free[1],0]; return
        if rows:   # long bodies: both sides over the full width, the roof strip below them, front, rear and the spare corner in the last row; rows=(front/rear, roof) densities
            pf,pt=rows; ps=(W-2*G)/Lz; hs=int(Ly*ps)+1; yt=3*G+2*hs; yf=yt+int(Lx*pt)+1+G; xb=2*G+int(Lx*pf)+1; xa=xb+int(Lx*pf)+1+G; assert yf+Ly*pf<H-G and xa<W-G,('atlas too small',yf+Ly*pf,H,xa,W)
            s.F=dict(l=(G,G,ps),r=(G,2*G+hs,ps),t=(G,yt,pt),f=(G,yf,pf),b=(xb,yf,pf)); s.R=dict(l=(G,G,G+Lz*ps,G+hs),r=(G,2*G+hs,G+Lz*ps,2*G+2*hs),t=(G,yt,G+Lz*pt,yt+Lx*pt),f=(G,yf,G+Lx*pf,yf+Ly*pf),b=(xb,yf,xb+Lx*pf,yf+Ly*pf)); s.bl=((W-G)/W,(H-G)/H); s.A={}; s._free=[xa,yf,W-G,H-3*G]; s._cur=[xa,yf,0]; return
        p=min((W-2*G)/Lz,(H-5*G)/(Ly*(2+front)),ppm); hs=int(Ly*p)+1; y=3*G+2*hs; R=H-G-y; q=min(R/Ly,(W*.25)/Lx,ppm); x2=2*G+int(Lx*q)+1; x3=x2+G+int(Lx*q)+1; t=min(R*.55/Lx,(W-x3-4*G)/Lz,ppm)
        s.F=dict(l=(G,G,p),r=(G,2*G+hs,p),f=(G,y,q),b=(x2,y,q),t=(x3,y,t)); s.R=dict(l=(G,G,G+Lz*p,G+hs),r=(G,2*G+hs,G+Lz*p,2*G+2*hs),f=(G,y,G+Lx*q,y+Ly*q),b=(x2,y,x2+Lx*q,y+Ly*q),t=(x3,y,x3+Lz*t,y+Lx*t)); s.bl=((W-G)/W,(H-G)/H); s.A={}; s._free=[x3,int(y+Lx*t+G),W-3*G,H-G]; s._cur=[x3,int(y+Lx*t+G),0]
    def aux(s,k,w,h,ppm):
        """reserve a w x h metre patch (sign boards, stickers) in the free corner under the roof strip"""
        x0,y0,x1,y1=s._free; cx,cy,rh=s._cur; W,H=int(w*ppm)+6,int(h*ppm)+6
        if cx+W>x1: cx,cy,rh=x0,cy+rh,0
        assert cy+H<=y1,('aux atlas full',k,cy+H,y1); s.F[k]=(cx+3,cy+3,ppm); s.R[k]=(cx+3,cy+3,cx+3+w*ppm,cy+3+h*ppm); s.A[k]=(w,h); s._cur=[cx+W,cy,max(rh,H)]
    def quad(s,k):
        w,h=s.A[k]; V=np.array([[0,0,0],[w,0,0],[w,h,0],[0,h,0.]]); uv=s.px(k,V)/np.array([s.W,s.H]); return Mesh(V-np.array([w/2,h/2,0]),[[0,1,2],[0,2,3]],[[0,0,1.]]*4,uv)
    # ---- mapping
    def px(s,k,P):
        x0,y0,p=s.F[k]; x,y,z=P[...,0],P[...,1],P[...,2]; lo,hi=s.lo,s.hi
        if k in s.A: return np.stack([x0+x*p,y0+(s.A[k][1]-y)*p],-1)
        a,b=dict(l=lambda:(hi[2]-z,hi[1]-y),r=lambda:(z-lo[2],hi[1]-y),f=lambda:(x-lo[0],hi[1]-y),b=lambda:(hi[0]-x,hi[1]-y),t=lambda:(hi[2]-z,x-lo[0]))[k](); return np.stack([x0+a*p,y0+b*p],-1)
    def uv(s,m,base=None,force=None):
        """projected atlas uv; base = normals deciding the face (defaults to the mesh normals)"""
        m=m.norm(); nb=m.N if base is None else base; fn=unit(nb[m.F].mean(1)); ax=np.argmax(np.abs(fn)*np.array([1.25,1.05,1.0]),1); sg=fn[np.arange(len(fn)),ax]>0; c=m.F.ravel(); a=np.repeat(ax*2+(~sg),3); uv=np.zeros((len(c),2)); P=m.V[c]
        for i,k in((0,'l'),(1,'r'),(2,'t'),(4,'f'),(5,'b')):
            q=a==i if force is None else np.full(len(c),k==force)
            if q.any(): uv[q]=s.px(k,P[q])/np.array([s.W,s.H])
        q=a==3
        if force is None:
            uv[q]=s.bl
            if getattr(s,'belly',False):   # undersides continue the colour of the side they belong to
                cx=np.repeat(m.V[m.F].mean(1)[:,0]>0,3)
                for k,h in(('l',cx),('r',~cx)): uv[q&h]=s.px(k,P[q&h])/np.array([s.W,s.H])
        key=np.concatenate([c[:,None],np.round(uv*1e5).astype(np.int64)],1); i,inv=_uniq_rows(key); return Mesh(m.V[c[i]],inv.reshape(-1,3),m.N[c[i]],uv[i])
    def uv_aux(s,m,k,o=(0,0)):
        """map (x-o0, y-o1) of the mesh on to an aux patch"""
        m=m.norm().copy(); P=m.V-np.array([o[0],o[1],0]); m.UV=s.px(k,P)/np.array([s.W,s.H]); return m
    def uv_map(s,m,k,fn):
        """aux patch coordinates from fn(P) -> (a,b) metres"""
        m=m.norm().copy(); a,b=fn(m.V); m.UV=s.px(k,np.stack([a,b,0*a],1))/np.array([s.W,s.H]); return m
    def blank(s,m): m=m.norm(); return m.set_uv(*s.bl)
    # ---- drawing
    def begin(s): s.cv=Cv(s.W,s.H); return s
    def face(s,k): return Face(s,k)
    def sides(s): return [Face(s,'l'),Face(s,'r')]
    def coords(s,k):
        """metre coordinates (z or x, y or x) and slices of the pixels of a face"""
        x0,y0,x1,y1=[int(round(v)) for v in s.R[k]]; x1=min(x1,s.W); y1=min(y1,s.H); u=(np.arange(x0,x1)+.5-s.F[k][0])/s.F[k][2]; v=(np.arange(y0,y1)+.5-s.F[k][1])/s.F[k][2]; lo,hi=s.lo,s.hi
        A=dict(l=hi[2]-u,r=lo[2]+u,f=lo[0]+u,b=hi[0]-u,t=hi[2]-u)[k]; B=hi[1]-v if k!='t' else lo[0]+v; return A[None],B[:,None],(slice(y0,y1),slice(x0,x1))
    # ---- where the painted skin lies behind every texel: lets the dirt be a function of the position in space, continuous across the faces of the atlas
    def _skin_scene(s):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from gbin import read_gbin; from scipy.spatial.transform import Rotation as Ro
        f=os.path.join(ROOT,'public/models/vehicles',s.id+'.gmdl')
        if getattr(s,'_sc',None) is None and os.path.exists(f):
            meta,ar=read_gbin(f); mo=meta['models'][0]; W=[]; V=[]; N=[]; pos,nr=ar['pos'].reshape(-1,3),ar['nrm'].reshape(-1,4)[:,:3].astype(float)
            for nd in mo['nodes']: L=np.eye(4); L[:3,:3]=Ro.from_quat(nd['r']).as_matrix(); L[:3,3]=nd['t']; W.append(W[nd['parent']]@L if nd['parent']>=0 else L)
            for p in mo['lods'][0]['prims']:
                if meta['materials'][p['mat']]['name']!='paint': continue
                F=ar['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int64)+p['baseVertex']; M=W[p['node']]; V.append(pos[F]@M[:3,:3].T+M[:3,3]); N.append(unit(nr[F])@M[:3,:3].T)
            if V: s._V=np.concatenate(V).astype(np.float32); s._N=np.concatenate(N).astype(np.float32); s._sc=rs.EmbreeScene(); s._tm=TriangleMesh(s._sc,s._V)
        return getattr(s,'_sc',None)
    def _surface(s,k,a,b,sc,st=2):
        """position and normal of the outermost painted surface behind the pixels of face k (a, b = metre coordinates of its columns and rows)"""
        ax,sg,ia,ib=dict(l=(0,1,2,1),r=(0,-1,2,1),f=(2,1,0,1),b=(2,-1,0,1),t=(1,1,2,0))[k]; h,w=b.shape[0],a.shape[1]; A,B=np.meshgrid(a[0,::st],b[::st,0]); n=A.size; P=np.zeros((n,3),np.float32); N=np.zeros((n,3),np.float32); e=(s.hi if sg>0 else s.lo)[ax]; P[:,ia]=A.ravel(); P[:,ib]=B.ravel(); P[:,ax]=e; N[:,ax]=sg
        if sc is not None:
            O=P.copy(); O[:,ax]=e+sg*.2; d=np.zeros((n,3),np.float32); d[:,ax]=-sg; r=sc.run(O,d,query='INTERSECT',output=True); t=np.asarray(r['primID']); hit=t>=0
            if hit.any():
                q=t[hit]; u,v=np.asarray(r['u'])[hit][:,None],np.asarray(r['v'])[hit][:,None]; P[hit,ax]=e+sg*.2-sg*np.asarray(r['tfar'])[hit]; m=unit(s._N[q,0]*(1-u-v)+s._N[q,1]*u+s._N[q,2]*v); m=np.where(m[:,[ax]]*sg<0,-m,m); N[hit]=m
                if not hit.all():   # openings take the values of the nearest skin
                    _,lb=cv2.distanceTransformWithLabels((~hit).reshape(A.shape).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lk=np.zeros(lb.max()+1,np.int64); H_=hit.reshape(A.shape); lk[lb[H_]]=np.nonzero(hit)[0]; j=lk[lb.ravel()]; mi=~hit; P[mi,ax]=P[j[mi],ax]; N[mi]=N[j[mi]]
        up=lambda q: cv2.resize(cv2.GaussianBlur(q.reshape(*A.shape,3),(0,0),2.0),(w,h),interpolation=cv2.INTER_LINEAR); P,N=up(P),up(N); return P,N/np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-6)
    def finish(s,name,dirt=1.0,wear=.3,chips=.3,wheels=(),paint_rough=.34,decal_rough=.42,dust=(.185,.155,.118),seed=1,rust=True,streaks=(),film=.05,normal=None,metal_decal=0.0,rough_map=None,chip=(.105,.042,.018)):
        W,H=s.W,s.H; q=s.cv.arr(); A_=q[...,3].copy(); C=lin(q[...,:3]); n=min(W,2048); tile=lambda a: np.tile(a,(max(1,(H+a.shape[0]-1)//a.shape[0]),max(1,(W+a.shape[1]-1)//a.shape[1])))[:H,:W]
        T1,T2,T3,TS,TR=noise(n,2,14,seed),noise(n,20,120,seed+1),noise(n,150,700,seed+2),spray(n,seed),noise(n,6,260,seed+3,ax=1,ay=14); n1,n2,n3=tile(T1).copy(),tile(T2).copy(),tile(T3).copy()
        if wear>0:   # sun-cracked / peeling decals
            A_=A_*np.clip(1-np.clip((n2*.35+n3*.85+n1*.55)-(3.0-1.2*wear+6*max(0,.25-wear)),0,1)*3,0,1); C=C*(1+.05*n1[...,None])
            for k,_ in s.A.items(): x0,y0,x1,y1=[int(q) for q in s.R[k]]; A_[y0-3:y1+3,x0-3:x1+3]=q[y0-3:y1+3,x0-3:x1+3,3]
        D=np.zeros((H,W),np.float32); K=np.zeros((H,W),np.float32); sc=s._skin_scene() if dirt>0 else None; dens=s.F['l'][2]; g=lambda z: np.clip(z,0,1); ss=lambda a,b,x: (lambda t: t*t*(3-2*t))(g((x-a)/(b-a)))
        for k in 'lrfbt':
            a,b,sl=s.coords(k)
            if a.size<2 or b.size<2 or dirt<=0: continue
            P,N=s._surface(k,a,b,sc); x,y,z=P[...,0],P[...,1],P[...,2]; w=np.abs(N)**6; w/=w.sum(2,keepdims=True); of=np.where(N[...,0]>0,0,.37*n).astype(np.float32); f=lambda T: sum(w[...,i]*cv2.remap(T,((p_*dens+of)%n).astype(np.float32),((q_*dens)%n).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP) for i,(p_,q_) in enumerate(((z,y),(z,x),(x,y))))
            N1,N2,N3,Sp,S_=map(f,(T1,T2,T3,TS,TR)); n1[sl],n2[sl],n3[sl]=N1,N2,N3; sT,sB,sS=ss(.45,.96,N[...,1]),ss(.35,.92,-N[...,2]),ss(.30,.88,np.abs(N[...,0])); low=g((.95-y-.085*N1-.012*N2)/.75)**1.7; run=np.clip(S_*.5+.1,0,1)
            d=low*.56*(.86+.13*N1+.025*N2)*(1-.30*run*g(1-low*.8))+low**.7*.34*Sp+(1-sT)*(film*(1+.5*N1)+.05*np.clip(S_,0,3)*g((y-.3)/.5))+sT*.30*(.85+.24*N1+.030*N2+.20*Sp)+sB*(.085*(1+.4*N1)+.20*Sp*g((1.6-y)/1.1))
            for (wz,wy,wr) in wheels:   # spray fans thrown backwards from the wheels
                dx,dy=wz-z,y-wy; r=np.hypot(dx,dy); an=np.arctan2(dy,np.maximum(dx,1e-3)); d+=sS*np.exp(-np.maximum(r-wr,0)/.30)*ss(-.12,.06,dx)*np.exp(-((an-.15)/.75)**2)*(.27+.09*N1+.02*N2+.52*Sp)
            for (z0,z1,yb) in streaks: d+=sS*((z>z0)&(z<z1)&(y<yb))*.16*np.clip(S_*.6+.25,0,1)*np.exp(-np.maximum(yb-y,0)/.22)   # water marks under window sills
            D[sl]=np.clip(d*dirt,0,.86)
            if chips>0: q_=g((.75-y)/.45); c=(N3*.8+N2*.9+N1*.5)-(3.4-1.1*chips*q_-.35*chips); K[sl]=np.clip(c*4,0,1)*np.clip(q_+.25,0,1)*(1-sT)
        dc=np.asarray(dust,np.float32)[None,None]*(1+.10*n1+.05*n2)[...,None]; rc=np.asarray(chip,np.float32)[None,None]*(1+.3*n3)[...,None]
        a0=A_; c0=C*1.0; rough=np.where(a0>.5,decal_rough,paint_rough).astype(np.float32); 
        if rough_map is not None: rough=rough_map(s,rough)
        # chips over decals, dust over everything
        def over(c0,a0,c1,a1): a=a1+a0*(1-a1); return (c1*a1[...,None]+c0*(a0*(1-a1))[...,None])/np.maximum(a,1e-4)[...,None],a
        if rust: c0,a0=over(c0,a0,rc,K); rough=rough*(1-K)+.85*K
        c0,a0=over(c0,a0,dc,D); rough=np.clip(rough+(.92-rough)*np.clip(D*1.25,0,1)+.03*n1+.02*n2,.12,1)
        # colour bleed around decals, neutral white where nothing covers the paint
        m=(a0>.02).astype(np.float32); pm=cv2.GaussianBlur(c0*m[...,None],(0,0),3); pw=cv2.GaussianBlur(m,(0,0),3); fill=pm/np.maximum(pw,1e-4)[...,None]; w=np.clip(pw*8,0,1)[...,None]; c0=np.where(a0[...,None]>.02,c0,fill*w+(1-w)*.9)
        x,y=int(s.bl[0]*W),int(s.bl[1]*H); c0[y-8:,x-8:]=.9; a0[y-8:,x-8:]=0; rough[y-8:,x-8:]=paint_rough
        alb=np.concatenate([srgb(c0),u8(a0)[...,None]],2); o=np.stack([np.ones((H,W)),rough,np.full((H,W),metal_decal),np.ones((H,W))],-1); o=u8(cv2.resize(o.astype(np.float32),(W//2,H//2),interpolation=cv2.INTER_AREA)); nm=(normal if normal is not None else np.full((8,8,3),(128,128,255),np.uint8))
        if W!=H:   # the runtime pool only takes square layers: resample, the normalised uv stay valid
            Q=min(2048,max(W,H))
            def fit(a,q):
                h,w=a.shape[:2]; a=cv2.resize(a,(min(w,q),min(h,q)),interpolation=cv2.INTER_AREA) if w>q or h>q else a; return a if a.shape[:2]==(q,q) else cv2.resize(a,(q,q),interpolation=cv2.INTER_CUBIC)
            al=alb.astype(np.float32); al[...,:3]=lin(al[...,:3]/255); al=fit(al,Q); alb=np.concatenate([srgb(np.clip(al[...,:3],0,1)),np.clip(al[...,3:]+.5,0,255).astype(np.uint8)],2); o=fit(o,Q//2)
        path=f'{ROOT}/public/{TEXD}/{name}.gtex'; b=gtex.save_map(path,{'albedo':(alb,'srgb'),'normal':(nm,'normal'),'orm':(o,'linear')},{'paintMask':True,'avgAlbedo':[float(v) for v in c0.reshape(-1,3).mean(0)],'avgRough':float(rough.mean())}); print(' livery',name,*alb.shape[1::-1],f'(drawn {W}x{H})',round(b/1e6,2),'MB',flush=True); s.last=alb; return f'{TEXD}/{name}.gtex'
class Face:
    """drawing in metres; horizontal coordinate = z on l/r/t, x on f/b"""
    def __init__(s,lv,k): s.lv,s.k,s.cv=lv,k,lv.cv; s.p=lv.F[k][2]; s.sgn=dict(l=-1,r=1,f=1,b=-1,t=-1).get(k,1)
    def XY(s,a,y): 
        P=np.zeros(3); 
        if s.k in 'lr': P[2],P[1]=a,y
        elif s.k in 'fb' or s.k in s.lv.A: P[0],P[1]=a,y
        else: P[2],P[0]=a,y
        return s.lv.px(s.k,P)
    def __enter__(s):
        x0,y0,x1,y1=s.lv.R[s.k]; s.cv.c.save(); s.cv.c.clipRect(skia.Rect.MakeLTRB(x0-4,y0-4,x1+4,y1+4)); return s
    def __exit__(s,*a): s.cv.c.restore()
    def poly(s,pts,col,a=1.0,stroke=0,smooth=False,close=True,cap=True): s.cv.poly([s.XY(*p) for p in pts],col,a,stroke*s.p,close,smooth,cap)
    def band(s,top_,bot,col,a=1.0,n=60):
        """region between two curves given as [(z,y)...] (smoothed through the points)"""
        t=spline_path(top_,n) if len(top_)>2 else np.array(top_,float); b=spline_path(bot,n) if len(bot)>2 else np.array(bot,float); s.poly(np.vstack([t,b[::-1]]),col,a)
    def rect(s,a0,y0,a1,y1,col,a=1.0,r=0,stroke=0): p,q=s.XY(a0,y0),s.XY(a1,y1); s.cv.rect(min(p[0],q[0]),min(p[1],q[1]),max(p[0],q[0]),max(p[1],q[1]),col,a,r*s.p,stroke*s.p)
    def circle(s,a,y,r,col,al=1.0,stroke=0): x,Y=s.XY(a,y); s.cv.circle(x,Y,r*s.p,col,al,stroke*s.p)
    def line(s,p,q,col,w=.01,a=1.0,cap=True): a0,b0=s.XY(*p),s.XY(*q); s.cv.line(*a0,*b0,col,w*s.p,a,cap)
    def text(s,t,a,y,cap,font='Barlow-Bold',col=(1,1,1),al=1.0,align='c',stroke=0,outline=None,ow=.012,sx=1.0,skew=0,track=0,shadow=None,sd=(.012,-.012),rot=0):
        """cap = cap height in metres; baseline at y; align relative to the reading direction"""
        F=s.cv.font(font,100); m=F.getMetrics(); ch=abs(m.fCapHeight) or 70; size=cap*s.p/ch*100; x,Y=s.XY(a,y); c=s.cv.c; c.save(); c.translate(x,Y)
        if rot: c.rotate(-rot)
        k=dict(align=align,sx=sx,skew=skew,track=track*s.p)
        if shadow: s.cv.text(t,sd[0]*s.p,-sd[1]*s.p,font,size,shadow,al,stroke=0,**k)
        if outline: s.cv.text(t,0,0,font,size,outline,al,stroke=ow*2*s.p,**k)
        s.cv.text(t,0,0,font,size,col,al,stroke=stroke*s.p,**k); c.restore()
    def width(s,t,cap,font,sx=1.0,track=0): F=s.cv.font(font,100); ch=abs(F.getMetrics().fCapHeight) or 70; F=s.cv.font(font,cap*s.p/ch*100); F.setScaleX(sx); return F.measureText(t)/s.p+track*(len(t)-1)
def star(cx,cy,r,n=5,k=.42,ph=90): a=np.radians(ph+np.arange(2*n)*180/n); q=np.where(np.arange(2*n)%2==0,r,r*k); return list(zip(cx+np.cos(a)*q,cy+np.sin(a)*q))
