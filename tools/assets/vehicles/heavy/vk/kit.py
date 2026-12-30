"""vk.kit - body kit: a cut skin + helpers shared by vans, buses and truck cabs"""
import numpy as np, math
from .mesh import *; from .skin import *; from .body import *; from .parts import *; from .vehicle import Vehicle, MATS
from . import info
Z3=np.array([0,0,1.]); 
class Kit:
    def __init__(s,id,f,lo,hi,R=.25,zf=None,zr=None,faces='xXYzZ',ang=.6,pos=.001,**k):
        s.v=Vehicle(id); s.f=f; s.S=Skin.implicit(f,lo,hi,R,faces=faces,zf=zf,zr=zr,ang=ang,pos=pos,**k); s.out=[]; s.low=[]; s.lv=None
    def livery(s,lo,hi,size=(2048,2048),**k):
        from .livery import Livery
        s.lv=s.v.lv=Livery(s.v.id,lo,hi,size,**k); s.v.mats['paint']['set']=f'tex/vehicles/{s.v.id}_a.gtex'; s.v.mats['paint']['roughness']=1.0; s.v.mats['paint']['metalness']=1.0; return s.lv
    # ---- surface queries
    def on_side(s,sgn,y,z): x=surf_x(s.f,y,z)*sgn; P=np.stack(np.broadcast_arrays(x,np.asarray(y,float),np.asarray(z,float)),-1).reshape(-1,3); return P,fgrad(s.f,P)
    def on_front(s,x,y,sgn=1): z=surf_z(s.f,x,y,sgn); P=np.stack(np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float),z),-1).reshape(-1,3); return P,fgrad(s.f,P)
    def on_top(s,x,z): y=surf_y(s.f,x,z); P=np.stack(np.broadcast_arrays(np.asarray(x,float),y,np.asarray(z,float)),-1).reshape(-1,3); return P,fgrad(s.f,P)
    # ---- cuts
    def cut(s,name,shape,proj,body=True,**k): s.S.cut(name,shape,proj,**k); (s.out.append(name) if body else None); return name
    def window(s,name,shape,proj,frit=.026,body=True,gap=.005,r=.0025,**k):
        s.cut(name,shape,proj,body,gap=gap,r=r,**k); s.S.cut(name+'_c',shape.off(-frit),proj,kind='mark')
    def glaze(s,name,node,mat='glass_tint',recess=.002,out=(),frit_mat='plastic_gloss',back=True,seal=False,lod=3):
        S=s.S; v=s.v; g=S.take([name+'_c'],out,rim=False,offset=-recess); v.add(g,mat,node,lod=lod); fr=S.take([name],[name+'_c',*out],depth=.005,offset=-recess,ang=.15,pos=.0016,maxang=6); v.add(fr,frit_mat,node,lod=min(lod,2))
        if back: v.add(S.take([name],[name+'_c',*out],rim=False,offset=-recess-.004,ang=.4,pos=.003,maxang=0).flip(),'plastic_black',node,lod=1)
        return g
    def panel(s,inside,node,mat='paint',out=(),depth=.018,lod=3,aux=None,**k):
        if aux is not None: m=merge([s.lv.uv_map(q,*aux) for q,b in s.S.take(inside,out,depth=depth,parts='base',**k)]); s.v.add(m,mat,node,lod=lod,uvok=True)
        elif s.lv is not None and mat=='paint': m=merge([s.lv.uv(q,b) for q,b in s.S.take(inside,out,depth=depth,parts='base',**k)]); s.v.add(m,mat,node,lod=lod,uvok=True)
        else:
            if not mat.startswith('paint'): k={**dict(ang=.15,pos=.0016,maxang=6),**k}
            m=s.S.take(inside,out,depth=depth,**k); s.v.add(m,mat,node,lod=lod)
        return m
    def seal(s,names,depth=.017,wi=.010,wo=.018,node='body',mat='plastic_black',lod=1,out=(),keep=None,back=None):
        """black backing ribbon behind a panel gap (closes the see-through slit, doubles as door rubber); back: also seen from the inside (default for doors and windows)"""
        for nm in ([names] if isinstance(names,str) else names):
            bk=back if back is not None else nm.startswith(('door','ws','win','boot','tailgate','rw','dw','drv','sky','chin','pw','glass'))
            L=s.S.take([nm],out,rim=False,pos=.002,ang=.3,maxang=0)
            for l in loops(L):
                P,N=L.V[l],L.N[l]; T=unit(np.roll(P,-1,0)-np.roll(P,1,0)); E=unit(np.cross(T,N)); g=grid(np.array([P-E*wi-N*depth,P+E*wo-N*depth]),False,True,smooth=None)
                if keep is not None:
                    k=keep(P); k=np.r_[k,k[:1]]; k=np.r_[k,k]; g=g.select(k[g.F].all(1))
                    if not len(g.F): continue
                    N0=N; N=N[:1]; o=1 if (g.fnormals()*fgrad(s.f,g.centroids())).sum()>0 else -1; s.v.add(g if o>0 else g.flip(),mat,node,lod=lod)
                    if bk: s._sealback(P,N0,E,depth,wi,wo,mat,node,lod,keep)
                    continue
                o=(g.N*np.tile(np.concatenate([N,N[:1]]),(2,1))).sum(); s.v.add(g if o>0 else g.flip(),mat,node,lod=lod)
                if bk: s._sealback(P,N,E,depth,wi,wo,mat,node,lod)
    def _sealback(s,P,N,E,depth,wi,wo,mat,node,lod,keep=None):
        """coarser inner face of a seal ribbon, facing the cabin"""
        n=len(P); k=[0]
        while k[-1]<n-1:   # longest chord within 1.2 mm / 30 cm
            a=k[-1]; b=a+1
            while b+1<n:
                c=P[(b+1)%n]-P[a]; L=np.linalg.norm(c)
                if L>.30: break
                q=P[a+1:b+1]-P[a]; d=np.linalg.norm(q-np.outer(q@c/max(L*L,1e-12),c),axis=1).max()
                if d>.0012: break
                b+=1
            k.append(b)
        k=np.array(k[:-1] if k[-1]>=n-1 and len(k)>4 else k); Q,M,B=P[k],N[k],E[k]; g=grid(np.array([Q-B*wi-M*(depth+.0012),Q+B*wo-M*(depth+.0012)]),False,True,smooth=None)
        if keep is not None:
            z=keep(Q); z=np.r_[z,z[:1]]; z=np.r_[z,z]; g=g.select(z[g.F].all(1))
            if not len(g.F): return
        s.v.add(g if (g.fnormals()*fgrad(s.f,g.centroids())).sum()<0 else g.flip(),mat,node,lod=lod)
    def lining(s,inside,out,t,mat='plastic_grey',node='body',rim_d=.03,where=None,lod=1,uv=.15,r=.006): 
        m=s.S.take(inside,out,rim=False,offset=-t,where=where,ang=.6,pos=.004,maxang=0).flip(); m=rimmed(m,rim_d,r,1) if rim_d else m; s.v.add(m.box_uv(uv),mat,node,lod=lod); return m
    # ---- doors
    def door_cuts(s,node,sgn,door,win=None,frit=.022,inset=.020,winset=.012,gap=.0045):
        pj=side(sgn,.4); s.cut(node,door,pj,gap=gap,r=.0035); s.S.cut(node+'_in',door.off(-inset),pj,kind='mark')
        if win is not None: s.window(node+'_w',win,pj,frit,body=False); s.S.cut(node+'_wi',win.off(winset),pj,kind='mark')
    def door_build(s,node,sgn,hinge,win=True,parent=None,card=.055,jamb=.075,out=(),trim='plastic_black',glass='glass_tint',gnode=None,jmat='paint',axis=None):
        """outer skin + inner card + glass; pivot at hinge (x,y,z)"""
        S,v=s.S,s.v; v.node(node,hinge,parent); w=[node+'_w'] if win else []; s.panel([node],node,'paint',w+list(out),depth={node:.024,node+'_w':.012,**{o:.012 for o in out}})
        s.lining([node+'_in'],([node+'_wi'] if win else [])+list(out),card,trim,node,rim_d=card-.007)
        # returned frame between skin flange and card
        if win: gnode=gnode or node.replace('door','glass'); v.node(gnode,hinge,node); s.glaze(node+'_w',gnode,glass)
    def handle(s,node,sgn,y,z,L=.17,mat='plastic_black',flip=False,**k):
        P,N=s.on_side(sgn,y,z); M=frame(P[0],N[0]); h=handle_pull(L,mat=mat,**k); h=[(m.rot('z',180),t) for m,t in h] if flip else h; pieces(s.v,xfp(h,M),node,lod=1)
    def strip_y(s,y,z0,z1,sgn,h=.05,proud=.007,node='body',mat='plastic_black',name=None,out=(),inside=()):
        pass
    # ---- lamp unit from a lens cut
    def lamp(s,name,node,lens='lens_clear',depth=.07,dirn=(0,0,-1),mat='plastic_gloss',inset=.003,taper=.9,out=(),recess=.0005,steps=1):
        S,v=s.S,s.v; L=S.take([name],out,rim=False,offset=-recess); v.node(node,L.V.mean(0)); pc=S.take([name],out,depth=.005,offset=-recess); v.add(pc,lens,node); pieces(v,bowl(L,depth,inset,taper,dirn,mat,steps=steps),node,lod=1); return L
    # ---- LOD3 body from the skin: groups [(mat,[cut names])]
    def lowpoly(s,groups,ybot=None,budget=460,default='paint',err=.035):
        S=s.S; lab=np.full(len(S.F),-1); C=S.P[S.F].mean(1)
        for i,(m,names) in enumerate(groups):
            for n in names: c=S.cuts[n]; q=S.phi[n][S.F].mean(1)>-(c.g+c.ro)-1e-6; lab[(lab<0)&q]=i
        keep=np.ones(len(S.F),bool) if ybot is None else C[:,1]>ybot; tot=0; res=[]
        for i,(m,_) in enumerate(list(groups)+[(default,None)]):
            k=(lab==(i if i<len(groups) else -1))&keep
            if m is None or not k.any(): continue
            M_=Mesh(S.P,S.F[k],S.N).compact(); res.append((M_,m,M_.area()))
        A_=sum(r[2]**.6 for r in res)
        for M_,m,a in res:
            t=max(8,int(budget*a**.6/A_)); q=simplify(M_,0,err,14,target=t); 
            if len(q.F)>t*1.3: q=simplify(M_,0,err*3,60,target=t)
            s.v.add_low(s.lv.uv(q) if s.lv is not None and m=='paint' else q,m,'body')
    def low_wheel(s,node,c,R,w,Rr,n=9,mat='alu'):
        q=[(lathe([(R,-w/2),(R,w/2),(Rr,w/2)],n,'x',smooth=30),'tyre'),(orient_x(lathe([(0,w*.45),(Rr,w*.45)],n,'x')),mat),(orient_x(lathe([(0,-w/2),(R,-w/2)],n,'x')).flip(),'tyre')]   # the inner side is closed too
        for i,(m,mt) in enumerate(q):
            if i==0: m=m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
            if mt=='tyre': m.UV=m.UV*0+np.array([.1,.12])
            if c[0]<0: m=m.mirror()
            s.v.add_low(m.tr(*c),mt,node)
def drape(ps,P,N,zf,off=.0008,sgn=1):
    """bend parts built on the tangent plane (P,N) so that they lie on the curved front z=zf(x,y)"""
    def f(V,_): V[:,2]+= sgn*off+np.asarray(zf(V[:,0],V[:,1]))-(P[2]-(N[0]*(V[:,0]-P[0])+N[1]*(V[:,1]-P[1]))/N[2]); return V
    return [(deform(m,f,40),t) for m,t in ps]
def backplate(x0,x1,y0,y1,zf,off,sgn=1,nx=7):
    """dark plate behind a front (+1) / rear (-1) opening"""
    g=grid(np.array([[[x,y,float(zf(x,y))-sgn*off] for x in np.linspace(x0,x1,nx)] for y in(y0,y1)]),smooth=None); return g if g.N[:,2].mean()*sgn>0 else g.flip()
def wiper_on(K,node,p,nn,tx,bc,L,sgn=1,sweep=80):
    """wiper with pivot p (normal nn), arm tip / blade centre given as (x,y) on the windscreen.  The hinge axis (local +Z of the node) is fitted so that the blade follows the curved glass from 0 to -sweep degrees"""
    from scipy.optimize import least_squares
    T,_=K.on_front(tx[0],tx[1],sgn); B,BN=K.on_front(bc[0],bc[1],sgn); Bd=K.on_front(bc[0]-.2,bc[1]-.012,sgn)[0][0]-K.on_front(bc[0]+.2,bc[1]+.012,sgn)[0][0]; p=np.asarray(p,float); d=unit(Bd); Q=B[0]+d*np.linspace(-.42,.42,5)[:,None]*L-p; an=np.radians(np.linspace(0,-sweep*sgn,7)); f0=frame(p,unit(nn))[:3,:3]
    def rotv(ax,V,a): c,s_=np.cos(a),np.sin(a); return V*c+np.cross(ax,V)*s_+np.outer(V@ax,ax)*(1-c)
    def res(u): ax=unit(f0@np.array([u[0],u[1],1.])); P=np.concatenate([rotv(ax,Q,a) for a in an])+p; G,N=K.on_front(P[:,0],P[:,1],sgn); e=(P[:,2]-G[:,2])*N[:,2]*sgn; return np.where(np.isfinite(e),np.where(e<0,e*1.6,e),.2)
    r=least_squares(res,[0,0],diff_step=1e-3,x_scale=.1); ax=unit(f0@np.array([r.x[0],r.x[1],1.])); e=res(r.x); print(f'  {node}: axis {np.round(ax,3)} blade to glass {e.min()*1e3:.0f}..{e.max()*1e3:.0f} mm over the sweep'); M=frame(p,ax); K.v.node(node,p,R=M[:3,:3]); pieces(K.v,wiper(p,T[0],B[0],Bd,L,BN[0]),node,lod=1)
def hull_skin(K,cond,n=26): P=K.S.P; return info.hull(P[cond(P)],n)
def put(v,ps,M,node='body',lod=1,mirror=False,**k): pieces(v,ps,node,lod,M=M,mirror=mirror,**k)
def at(x,y,z,ry=0,rx=0,rz=0): M=rotm('y',ry)@rotm('x',rx)@rotm('z',rz); M=M.copy(); M[:3,3]=(x,y,z); return M

# ---------------------------------------------------------------- shared assemblies
def wheel_node(v,node,c,ps,sgn,lod_rim=3):
    """ps built outboard=+X at the origin"""
    v.node(node,c); M=np.eye(4); M[:3,3]=(abs(c[0]),c[1],c[2])
    for m,mt in ps: q=m.xf(M); v.add(q if sgn>0 else q.mirror(),mt,node,lod=3 if mt=='tyre' else 2 if m.tris>300 else 1)
def mirror_van(h=.27,w=.17,d=.095,arm=.10,mat='plastic_black',cap=None,blind=True):
    """left door mirror, origin at the mount on the door skin, facing +Z; glass looks to -Z"""
    cx,cy=arm+w/2,.10; out=[]
    b=rbox_div(w,h,d,.034,3,(4,6,2)); b=deform(b,lambda V,N: np.stack([V[:,0]*(1-.10*(V[:,1]/h)),V[:,1],V[:,2]*(1+.0*V[:,1])+np.where(V[:,2]>0,.030*(1-(2*V[:,0]/w)**2)*(1-(2*V[:,1]/h)**2),0)],1),60)
    S=Skin.from_mesh(b); gl=srect(-w/2+.012,-h/2+.012,w/2-.012,h/2-.012,.028); S.cut('g',gl,lambda P,N:(P[:,[0,1]],_c01(P),N[:,2]<-.5),kind='edge',r_in=0,r_out=.004); T=np.array(at(cx,cy,0,ry=-8)); out.append((S.take([],['g'],depth=.012,pos=.0006,ang=1.5,maxang=3).xf(T),cap or mat))
    y0=-h/2+h*.27
    def pane(poly): q=poly_mesh(poly).xf(np.array([[-1,0,0,0],[0,1,0,0],[0,0,-1,-d/2+.010],[0,0,0,1.]])); return q
    G=gl.poly.buffer(-.001); up=G.intersection(sg.box(-1,y0+.003,1,1)); lo=G.intersection(sg.box(-1,-1,1,y0-.003)); from shapely import affinity
    out.append((pane(affinity.scale(up,-1,1,origin=(0,0))).xf(T),'mirror')); out.append((pane(affinity.scale(lo,-1,1,origin=(0,0))).xf(T),'mirror')) if blind else None
    out.append((poly_mesh(G).xf(np.array([[-1,0,0,0],[0,1,0,0],[0,0,-1,-d/2+.013],[0,0,0,1.]])).xf(T),'plastic_black'))
    for yy in((cy+.02),(cy-h*.30)) if h>.24 else (cy-.06,): out.append((sweep([(-.012,yy-.06,.0),(arm*.45,yy-.02,.012),(arm+.035,yy,.004)],rect(-.022,-.016,.022,.016,.012,3),up=(0,1,0),scale=[1.35,1,.9],smooth=50),mat))
    return out
def _c01(P): J=np.zeros((len(P),2,3)); J[:,0,0]=1; J[:,1,1]=1; return J
def wheel_house(z,y,r,xi,xo,mat='under',n=16,a0=-3):
    """inner arch liner: half cylinder from xi to xo + inboard wall (left side)"""
    a=np.linspace(a0,180-a0,n); a=np.radians(a); P=[]; 
    for x in(xo,xi): P.append(np.stack([np.full(n,x),y+np.sin(a)*r,z+np.cos(a)*r],1))
    g=grid(np.array(P),smooth=None); c=np.array([0,y,z]); s=(g.N*(c-g.V)*np.array([0,1,1])).sum(); g=g if s>0 else g.flip(); p=sg.Polygon(np.stack([z+np.cos(a)*r,y+np.sin(a)*r],1)); w=poly_mesh(p).xf(np.array([[0,0,1,xi],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])); w=w if w.N[:,0].mean()>0 else w.flip(); 
    q=merge([g,w]); return [(q,mat),(Mesh(q.V-q.N*.004,q.F,q.N,q.UV).flip(),mat)]
def tube_seat_rail(p0,p1,r=.016,mat='plastic_yellow',n=8): return [(tube([p0,p1],r,n),mat)]
def underframe(z0,z1,y=.42,xr=.40,h=.12,w=.06,cross=(),mat='under'):
    out=[]
    for sx in(1,-1): out.append(rbox(w,h,z1-z0,.008,1,(sx*xr,y,(z0+z1)/2)))
    for z in cross: out.append(rbox(2*xr,h*.7,.055,.006,1,(0,y,z)))
    return [(merge(out),mat)]
def rear_axle(z,y,xw,r=.045,diff=.13,spring=True,ls=1.15,ysp=None):
    out=[cyl((-xw,y,z),(xw,y,z),r,14),ellipsoid(diff*1.05,diff,diff*.95,18,12,(.02,y,z)),cyl((.02,y,z+diff*.6),(.02,y+.01,z+diff*1.8),.045,12)]
    if spring:
        for sx in(1,-1):
            x=sx*(xw-.20)
            for i in range(4): L=ls*(1-.16*i); s=np.linspace(-L/2,L/2,9); out.append(sweep(np.stack([np.full(9,x),y+.075+.11*(2*s/ls)**2-.012*i,z+s],1),rect(-.032,-.0045,.032,.0045,.002,1),up=(0,1,0)))
            out+= [cyl((x*.93,y-.02,z-.10),(x*.80,y+.32,z-.16),.028,10)]
    return [(merge(out),'under')]
def exhaust(path,r=.026,muffler=None,tip=True):
    out=[(tube(fillet_path(path,.06,4),r,10),'rust_pipe')]; 
    if muffler: a,b,R=muffler; out.append((cyl(a,b,R,18,.02,2),'rust_pipe'))
    return out
