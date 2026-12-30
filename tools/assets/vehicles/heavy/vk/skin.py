"""vk.skin - dense class-A style skins (implicit or lofted) cut into panels along exact level-set curves.
A Cut is a 2-D outline in a projection (side/front/rear/top/wrapped) turned into a surface distance field; panels get real gaps,
rounded edges and returned flanges.  Normals always come from the implicit gradient, so reflections stay smooth whatever the tessellation."""
import numpy as np, math
from numba import njit, prange
import shapely, shapely.geometry as sg
from .mesh import *
from .mesh import _uniq_rows

@njit(parallel=True,cache=True)
def _sdf(U,A,B,R):
    n=len(U); m=len(A); d=np.empty(n); q=np.empty((n,2)); rr=np.empty(n)
    for i in prange(n):
        best=1e30; ins=False; bx=by=0.0; bj=0; x=U[i,0]; y=U[i,1]
        for j in range(m):
            ax=A[j,0]; ay=A[j,1]; ex=B[j,0]-ax; ey=B[j,1]-ay; l=ex*ex+ey*ey; t=((x-ax)*ex+(y-ay)*ey)/l if l>0 else 0.0
            t=0.0 if t<0 else 1.0 if t>1 else t; px=ax+t*ex; py=ay+t*ey; dd=(x-px)**2+(y-py)**2
            if dd<best: best=dd; bx=px; by=py; bj=j
            if (ay>y)!=(ay+ey>y) and x<ex*(y-ay)/ey+ax: ins=not ins
        s=math.sqrt(best); d[i]=s if ins else -s; q[i,0]=bx; q[i,1]=by; rr[i]=R[bj]
    return d,q,rr

class Shape:
    """2-D region; sd>0 inside"""
    def __init__(s,poly):
        s.poly=poly if isinstance(poly,sg.base.BaseGeometry) else sg.Polygon(np.asarray(poly)).buffer(0)
        A_,B_,R_=[],[],[]
        for p in ([s.poly] if s.poly.geom_type=='Polygon' else s.poly.geoms):
            for r in [p.exterior]+list(p.interiors):
                c=np.asarray(r.coords)[:-1,:2]; a=c; b=np.roll(c,-1,0); e=b-a; l=np.linalg.norm(e,axis=1); u=e/np.maximum(l,1e-12)[:,None]
                t0=np.arccos(np.clip((u*np.roll(u,1,0)).sum(1),-1,1)); t1=np.roll(t0,-1); rad=np.minimum(np.maximum(l,np.roll(l,1))/np.maximum(t0,1e-6),np.maximum(l,np.roll(l,-1))/np.maximum(t1,1e-6)); A_.append(a); B_.append(b); R_.append(rad)
        s.A,s.B,s.R=np.concatenate(A_),np.concatenate(B_),np.concatenate(R_)
    def sd(s,U): return _sdf(np.ascontiguousarray(U),s.A,s.B,s.R)
    def off(s,d): return Shape(s.poly.buffer(d,quad_segs=8))
    def __sub__(s,o): return Shape(s.poly.difference(o.poly))
    def __or__(s,o): return Shape(s.poly.union(o.poly))
    def __and__(s,o): return Shape(s.poly.intersection(o.poly))
    def mirror(s): 
        from shapely import affinity; return Shape(affinity.scale(s.poly,-1,1,origin=(0,0)))
def SH(*pts,seg=6): return Shape(rpoly(pts,seg))
def srect(x0,y0,x1,y1,r=0.0,seg=6): return Shape(rect(x0,y0,x1,y1,r,seg))
def scirc(x,y,r,n=96): return Shape(circ(r,n)+np.array([x,y]))

# projections: P -> uv (n,2), J (n,2,3), valid
def _const(P,a,b): J=np.zeros((len(P),2,3)); J[:,0,a]=1; J[:,1,b]=1; return J
def side(sgn,x0=0.45): return lambda P,N: (P[:,[2,1]],_const(P,2,1),sgn*P[:,0]>x0)
def both_sides(x0=0.45): return lambda P,N: (P[:,[2,1]],_const(P,2,1),np.abs(P[:,0])>x0)
def front(z0=0.0): return lambda P,N: (P[:,[0,1]],_const(P,0,1),(P[:,2]>z0))
def rear(z0=0.0): return lambda P,N: (P[:,[0,1]],_const(P,0,1),(P[:,2]<z0))
def top(y0=0.0): return lambda P,N: (P[:,[0,2]],_const(P,0,2),(P[:,1]>y0))
def wrap(zc,R,sgn=1,y=True,xc=0.0):
    """unrolled around a vertical axis at (xc,zc); u=R*angle from the +/-Z direction (signed like x), v=y"""
    def f(P,N):
        dx,dz=P[:,0]-xc,(P[:,2]-zc)*sgn; r2=np.maximum(dx*dx+dz*dz,1e-9); u=R*np.arctan2(dx,dz); J=np.zeros((len(P),2,3)); J[:,0,0]=R*dz/r2; J[:,0,2]=-R*dx/r2*sgn; J[:,1,1]=1
        return np.stack([u,P[:,1]],1),J,dz>0
    return f

class Cut:
    def __init__(s,shape,proj,gap=0.004,r=0.003,r_in=None,r_out=None,seg=2,kind='gap'):
        s.shape,s.proj,s.kind=shape,proj,kind; s.g=(gap/2 if kind=='gap' else 0.0); s.ri=0 if kind=='mark' else (r if r_in is None else r_in); s.ro=0 if kind=='mark' else (r if r_out is None else r_out); s.seg=seg
    def eval(s,P,N):
        """surface signed distance (+inside), unit in-surface direction of increasing distance, curve radius, valid"""
        if callable(s.shape):
            e=5e-4; v=s.shape(P,N); G=np.stack([(s.shape(P+np.eye(3)[k]*e,N)-s.shape(P-np.eye(3)[k]*e,N))/(2*e) for k in range(3)],1); rr=np.full(len(P),1.0); ok=np.ones(len(P),bool); d=v
        else:
            uv,J,ok=s.proj(P,N); d,q,rr=s.shape.sd(uv); g=uv-q; l=np.linalg.norm(g,axis=1); sm=l<1e-7; g=g/np.maximum(l,1e-12)[:,None]*np.sign(d)[:,None]
            if sm.any():   # on the curve: use a nudged sample for the direction
                h=1e-5; 
                for k,dv in enumerate(([h,0],[0,h])): dd,_,_=s.shape.sd(uv[sm]+np.array(dv)); g[sm,k]=(dd-d[sm])/h
                g[sm]=unit(g[sm])
            G=np.einsum('nij,ni->nj',J,g)
        T=G-(G*N).sum(1)[:,None]*N; m=np.linalg.norm(T,axis=1); mm=np.maximum(m,.2); phi=np.where(ok,d/mm,-1.0); return phi,T/np.maximum(m,1e-9)[:,None],rr,ok
    def levels(s): return [0.0] if s.kind=='mark' else sorted({round(-(s.g+s.ro),7),round(s.g+s.ri,7)})

class Skin:
    def __init__(s,P,F,f=None,N=None): s.f=f; s.P=np.asarray(P,float); s.F=np.asarray(F,np.int64); s.N=s.normals(s.P) if N is None else np.asarray(N,float); s.cuts={}; s.phi={}; s.dir={}; s.lock=np.zeros(len(s.P),bool)
    @staticmethod
    def from_mesh(m): m=m.weld(); return Skin(m.V,m.F,None,m.N)
    @staticmethod
    def implicit(f,lo,hi,R,h=0.10,tmax=1.5,faces='xXyYzZ',back=(.3,.3,.3),zf=None,zr=None,ang=.35,pos=6e-4,lmax=.16,lmin=.008,passes=7):
        """sample f=0 (f<0 inside) along rays leaving the core of the rounded box lo..hi with corner radius R (scalar or per axis)"""
        lo,hi=np.asarray(lo,float),np.asarray(hi,float); c=(lo+hi)/2; e=(hi-lo)/2; k=3; bk=np.broadcast_to(np.asarray(back,float),(3,)); q=np.tan(np.linspace(0,np.pi/4,k+1))
        def line(L): n=max(2,int(round(2*(L-R)/h))+1); fl=np.linspace(-(L-R),L-R,n); return np.r_[np.full(k,-(L-R)),fl,np.full(k,L-R)],np.r_[-q[:0:-1],np.zeros(n),q[1:]]
        Vs,Fs,o=[],[],0
        for ax in range(3):
            i,j=(ax+1)%3,(ax+2)%3; bi,ki=line(e[i]); bj,kj=line(e[j]); BI,BJ=np.meshgrid(bi,bj,indexing='ij'); KI,KJ=np.meshgrid(ki,kj,indexing='ij'); n1,n2=BI.shape
            for sgn in (1,-1):
                if 'xyzXYZ'[ax+(3 if sgn>0 else 0)] not in faces: continue
                D=np.zeros((n1,n2,3)); D[...,i]=KI; D[...,j]=KJ; D[...,ax]=sgn; D=unit(D); C=np.zeros((n1,n2,3)); C[...,i]=BI; C[...,j]=BJ; C[...,ax]=sgn*(e[ax]-R); C+=c
                C,D=C.reshape(-1,3),D.reshape(-1,3)
                if zf is not None or zr is not None:   # core follows the side silhouette: zf(y)/zr(y) approximate front/rear z
                    t=np.clip((C[:,2]-(lo[2]+R))/(hi[2]-lo[2]-2*R),0,1); z0=lo[2]+R if zr is None else zr(C[:,1])+R; z1=hi[2]-R if zf is None else zf(C[:,1])-R; C[:,2]=z0*(1-t)+z1*t
                a=-np.abs(D)@bk; bad=f(C+a[:,None]*D)>=0
                if bad.any(): a=np.where(bad,0,a); bad=f(C+a[:,None]*D)>=0; bad.any() and print('  skin: core outside body at',np.round(C[bad].min(0),2),np.round(C[bad].max(0),2),bad.sum())
                b=np.full(len(C),tmax)
                for _ in range(26): t=(a+b)/2; neg=f(C+t[:,None]*D)<0; a=np.where(neg,t,a); b=np.where(neg,b,t)
                Vs.append(C+((a+b)/2)[:,None]*D); I=np.arange(n1-1)[:,None]*n2+np.arange(n2-1)[None]; A_,B_,C_,D_=I.ravel(),(I+n2).ravel(),(I+n2+1).ravel(),(I+1).ravel(); Fq=np.concatenate([np.stack([A_,B_,C_],1),np.stack([A_,C_,D_],1)]); Fs.append((Fq if sgn>0 else Fq[:,[0,2,1]])+o); o+=len(C)
        V=np.concatenate(Vs); F=np.concatenate(Fs); i,inv=_uniq_rows(np.round(V*2e5).astype(np.int64)); F=inv[F]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])]; S=Skin(V[i],F,f); S.adapt(ang,pos,lmax,lmin,passes); return S
    def normals(s,P):
        e=4e-4; G=np.zeros_like(P)
        for k in range(3): d=np.zeros(3); d[k]=e; G[:,k]=s.f(P+d)-s.f(P-d)
        return unit(G)
    def project(s,P,it=2):
        if s.f is None: return P
        for _ in range(it):
            e=3e-4; v=s.f(P); G=np.zeros_like(P)
            for k in range(3): d=np.zeros(3); d[k]=e; G[:,k]=(s.f(P+d)-s.f(P-d))/(2*e)
            st=v/np.maximum((G*G).sum(1),1e-9); st=np.clip(st*np.linalg.norm(G,axis=1),-.01,.01)/np.maximum(np.linalg.norm(G,axis=1),1e-9); P=P-st[:,None]*G
        return P
    def _add(s,Pn,Nn):
        """append vertices, evaluating every stored cut field"""
        o=len(s.P); s.P=np.concatenate([s.P,Pn]); s.N=np.concatenate([s.N,Nn]); s.lock=np.concatenate([s.lock,np.zeros(len(Pn),bool)])
        for k,c in s.cuts.items():
            if k in s.phi: ph,d,_,_=c.eval(Pn,Nn); s.phi[k]=np.concatenate([s.phi[k],ph]); s.dir[k]=np.concatenate([s.dir[k],d])
        return o
    def _edges(s):
        E=np.concatenate([s.F[:,[0,1]],s.F[:,[1,2]],s.F[:,[2,0]]]); lo,hi=E.min(1),E.max(1); k=lo*(len(s.P)+1)+hi; u,ix,inv=np.unique(k,return_index=True,return_inverse=True); return np.stack([lo[ix],hi[ix]],1),inv.reshape(3,-1).T
    def _split_edges(s,mask,E,T2E,t=None,lock=False,evalphi=None):
        """split the marked unique edges at parameter t (from E[:,0]); conforming"""
        ids=np.nonzero(mask)[0]
        if not len(ids): return
        t=np.full(len(ids),.5) if t is None else t; a,b=E[ids,0],E[ids,1]
        def pt(t):
            P=s.P[a]*(1-t)[:,None]+s.P[b]*t[:,None]
            if s.f is not None: P=s.project(P,1); return P,s.normals(P)
            return P,unit(s.N[a]*(1-t)[:,None]+s.N[b]*t[:,None])
        if evalphi is not None:   # secant refinement so the point lies on the iso curve
            cut,iso,pa,pb=evalphi; ta,tb=np.zeros(len(ids)),np.ones(len(ids)); fa,fb=pa-iso,pb-iso
            for _ in range(4):
                P,N=pt(t); ph=cut.eval(P,N)[0]-iso; sa=np.sign(ph)==np.sign(fa); ta=np.where(sa,t,ta); fa=np.where(sa,ph,fa); tb=np.where(sa,tb,t); fb=np.where(sa,fb,ph); den=fb-fa; t=np.clip(np.where(np.abs(den)>1e-12,ta-(tb-ta)*fa/np.where(np.abs(den)>1e-12,den,1),(ta+tb)/2),ta+.02*(tb-ta),tb-.02*(tb-ta)); 
                if np.abs(ph).max()<2e-6: break
        P,N=pt(t); o=s._add(P,N); vid=np.full(len(E),-1,np.int64); vid[ids]=o+np.arange(len(ids))
        if lock: s.lock[o:]=True
        M=vid[T2E]; cnt=(M>=0).sum(1); out=[s.F[cnt==0]]
        for rot in range(3):   # rotate so patterns are canonical
            r=[(rot+k)%3 for k in range(3)]; f=s.F[:,r]; m=M[:,r]
            q=(cnt==1)&(m[:,0]>=0); x=m[q,0]; g=f[q]; out+= [np.stack([g[:,0],x,g[:,2]],1),np.stack([x,g[:,1],g[:,2]],1)]
            q=(cnt==2)&(m[:,2]<0); x,y=m[q,0],m[q,1]; g=f[q]     # edges 01 and 12 split, 20 whole -> corner tri at 1 + quad 0,x,y,2
            d1=np.linalg.norm(s.P[g[:,0]]-s.P[y],axis=1); d2=np.linalg.norm(s.P[x]-s.P[g[:,2]],axis=1); c=(d1<d2)[:,None]
            out+= [np.stack([x,g[:,1],y],1),np.where(c,np.stack([g[:,0],x,y],1),np.stack([g[:,0],x,g[:,2]],1)),np.where(c,np.stack([g[:,0],y,g[:,2]],1),np.stack([x,y,g[:,2]],1))]
        q=cnt==3; g,m=s.F[q],M[q]; out+= [np.stack([g[:,0],m[:,0],m[:,2]],1),np.stack([m[:,0],g[:,1],m[:,1]],1),np.stack([m[:,2],m[:,1],g[:,2]],1),np.stack([m[:,0],m[:,1],m[:,2]],1)]
        s.F=np.concatenate(out)
    def adapt(s,ang=.35,pos=6e-4,lmax=.16,lmin=.008,passes=7,where=None):
        """error driven refinement: split edges whose interpolated normal/position misses the true surface at the midpoint"""
        for _ in range(passes):
            E,T=s._edges(); a,b=s.P[E[:,0]],s.P[E[:,1]]; L=np.linalg.norm(a-b,axis=1); mid=(a+b)/2; q=s.project(mid,2); n=s.normals(q); na=unit(s.N[E[:,0]]+s.N[E[:,1]])
            ea=np.degrees(np.arccos(np.clip((n*na).sum(1),-1,1))); ep=np.abs(((q-mid)*n).sum(1)); m=((ea>ang)|(ep>pos)|(L>lmax))&(L>lmin*2)
            if where is not None: m&=where(mid)
            if not m.any(): break
            # Rivara closure: a triangle with any split edge also splits its longest edge
            for _ in range(4):
                Lt=L[T]; lo=T[np.arange(len(T)),np.argmax(Lt,1)]; anym=m[T].any(1); new=lo[anym&~m[lo]]
                if not len(new): break
                m[new]=True
            s._split_edges(m,E,T)
        return s
    def refine(s,where,lmax,passes=3):
        """split edges longer than lmax(P) where mask(P,N) at the midpoint"""
        for _ in range(passes):
            E,T=s._edges(); mid=(s.P[E[:,0]]+s.P[E[:,1]])/2; L=np.linalg.norm(s.P[E[:,0]]-s.P[E[:,1]],axis=1); m=where(mid)&(L>(lmax(mid) if callable(lmax) else lmax))
            if not m.any(): break
            s._split_edges(m,E,T)
    def cut(s,name,shape,proj=None,gap=0.004,r=0.003,kind='gap',refine=True,tol=1.5e-4,lmin=0.005,**k):
        c=Cut(shape,proj,gap,r,kind=kind,**k); 
        if refine and not callable(shape):
            for _ in range(4):
                E,T=s._edges(); a,b=E[:,0],E[:,1]; L=np.linalg.norm(s.P[a]-s.P[b],axis=1); mid=(s.P[a]+s.P[b])/2; ph,_,rr,ok=c.eval(mid,unit(s.N[a]+s.N[b])); want=np.clip(np.sqrt(8*np.clip(rr,1e-3,5)*tol),lmin,.05)
                m=ok&(np.abs(ph)<L*.9+.004)&(L>want*1.25)
                if not m.any(): break
                s._split_edges(m,E,T)
        ph,d,_,_=c.eval(s.P,s.N); s.cuts[name]=c; s.phi[name]=ph; s.dir[name]=d
        for iso in c.levels(): s._iso(name,iso)
        return s
    def _iso(s,name,iso):
        c=s.cuts[name]; ph=s.phi[name]-iso; E,T=s._edges(); a,b=E[:,0],E[:,1]; L=np.linalg.norm(s.P[a]-s.P[b],axis=1)
        # snap free vertices that are very close to the curve
        hmin=np.full(len(s.P),1e9); np.minimum.at(hmin,a,L); np.minimum.at(hmin,b,L); mv=(~s.lock)&(np.abs(ph)<.18*hmin)&(s.phi[name]>-.9)
        if mv.any():
            P=s.project(s.P[mv]-s.dir[name][mv]*ph[mv][:,None]); N=s.normals(P) if s.f is not None else s.N[mv]; s.P[mv]=P; s.N[mv]=N
            for k,cc in s.cuts.items(): p_,d_,_,_=cc.eval(P,N); s.phi[k][mv]=p_; s.dir[k][mv]=d_
            ph=s.phi[name]-iso
        on=np.abs(ph)<2.5e-5; s.lock|=on&(s.phi[name]>-.9); sg_=np.where(on,0,np.sign(ph)); val=(s.phi[name]>-.95); x=(sg_[a]*sg_[b]<0)&val[a]&val[b]
        if not x.any(): return
        t=ph[a[x]]/(ph[a[x]]-ph[b[x]]); s._split_edges(x,E,T,np.clip(t,.02,.98),True,(c,iso,s.phi[name][a[x]],s.phi[name][b[x]]))
    # ---- pieces
    def mask(s,inside=(),outside=()):
        m=np.ones(len(s.F),bool)
        for k in inside: c=s.cuts[k]; m&=s.phi[k][s.F].mean(1)>(c.g+c.ri)*.999
        for k in outside: c=s.cuts[k]; m&=s.phi[k][s.F].mean(1)<-(c.g+c.ro)*.999
        return m
    def take(s,inside=(),outside=(),depth=0.012,offset=0.0,where=None,ang=0.08,pos=0.0015,maxang=4.0,seg=2,rim=True,parts=False,r=None,flush=()):
        """panel = inside all / outside all given cuts. Edges on gap cuts get an r-fillet (seg steps) and a flange of `depth` (scalar or {cut:depth}).
        flush: cuts whose edge stays sharp and open.  offset moves the whole panel along the normal (+out)."""
        inside=[inside] if isinstance(inside,str) else list(inside); outside=[outside] if isinstance(outside,str) else list(outside)
        m=s.mask(inside,outside)
        if where is not None: ce=s.P[s.F].mean(1); m&=where(ce,s.N[s.F].mean(1))
        if not m.any(): raise ValueError(f'empty panel {inside} -{outside}')
        F=s.F[m]; M_=simplify2(Mesh(s.P,F,s.N).compact(),pos,ang,maxang) if pos>0 else Mesh(s.P,F,s.N).compact()
        V,N=M_.V,M_.N; out=Mesh(V+N*offset,M_.F,N); res=[out]
        if rim:
            O,_,_=boundary_edges(M_); n=len(V); E=np.zeros((n,3)); on=np.zeros(n,bool); R=np.zeros(n); D=np.zeros(n); cid=np.full(n,-1); ncut=np.zeros(n,int); names=[(k,1) for k in inside]+[(k,-1) for k in outside]
            bv=np.unique(O)
            for i,(k,sg_) in enumerate(names):
                c=s.cuts[k]
                if c.kind=='mark' or k in flush: continue
                rad=c.ri if sg_>0 else c.ro; ph,d,_,_=c.eval(V[bv],N[bv]); h=np.abs(sg_*ph-(c.g+rad))<6e-4; q=bv[h]; dd=depth.get(k,depth.get('*',.012)) if isinstance(depth,dict) else depth
                E[q]+=-sg_*d[h]; D[q]=np.where(on[q],np.maximum(D[q],dd),dd); R[q]=np.maximum(R[q],rad if r is None else r); on[q]=True; ncut[q]+=1
            l=np.linalg.norm(E,axis=1); two=ncut>1; E=unit(E); fac=np.where(two,1/np.maximum(l/np.maximum(ncut,1),.5),1.0)   # mitred where two cuts meet
            O=O[on[O[:,0]]&on[O[:,1]]]
            if len(O):
                lv=[]; th=np.linspace(0,np.pi/2,seg+1); u=np.unique(O); r_=np.full(n,-1,np.int64); r_[u]=np.arange(len(u)); Vb,Nb,Eb,Rb,Db,fb=V[u]+N[u]*offset,N[u],E[u],R[u][:,None],D[u][:,None],fac[u][:,None]
                for t in th: lv.append((Vb+Eb*Rb*fb*math.sin(t)-Nb*Rb*(1-math.cos(t)),unit(Nb*math.cos(t)+Eb*math.sin(t))))
                if (Db>0).any(): lv.append((lv[-1][0]-Nb*np.maximum(Db-Rb,0),Eb))
                a,b=r_[O[:,0]],r_[O[:,1]]; k=len(u); Fs=[]
                for j in range(len(lv)-1): o,p=j*k,(j+1)*k; Fs+= [np.stack([o+a,p+a,p+b],1),np.stack([o+a,p+b,o+b],1)]
                f=np.concatenate(Fs); VV=np.concatenate([x[0] for x in lv]); NN=np.concatenate([x[1] for x in lv]); T=VV[f]; ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1); res.append(Mesh(VV,f[ar>1e-12],NN)); bn=np.tile(Nb,(len(lv),1))
        if parts=='base': return [(q,q.N if i==0 else bn) for i,q in enumerate(res)]
        return res if parts else merge(res)
