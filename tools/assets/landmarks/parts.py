"""Architectural components built on kit.Mesh (all in local/facade space, metres)."""
import math,numpy as np
from kit import *
from kit import _P
from shapely.geometry import Polygon,LineString,box as sbox
from shapely.ops import unary_union
# --- mouldings: (out, up) profiles, unit = metres, scaled by size -------------------------------------------------------------------------------
def prof(kind,h=1.,p=1.):
    """h = height, p = projection scale"""
    P={'cornice':[(0,0),(.10,.03),(.10,.12),(.18,.16),(.24,.24),(.30,.36),(.30,.42),(.62,.46),(.66,.50),(.66,.66),(.72,.70),(.80,.78),(.90,.92),(.92,1.),(0,1.)],
       'crown':[(0,0),(.12,.06),(.16,.22),(.34,.46),(.60,.62),(.66,.70),(.66,.88),(.72,1.),(0,1.)],
       'string':[(0,0),(.55,.12),(.70,.30),(.70,.62),(.55,.80),(.30,1.),(0,1.)],
       'base':[(1.,0),(1.,.62),(.86,.70),(.60,.78),(.52,.90),(.18,1.),(0,1.)],
       'plinth':[(1.,0),(1.,.86),(.55,1.),(0,1.)],
       'sill':[(0,0),(.55,.12),(1.,.30),(1.,.82),(.80,.94),(0,1.)],
       'coping':[(0,0),(.35,0),(.35,.18),(1.,.30),(1.,.70),(.60,.92),(0,1.)],
       'slab':[(1.,0),(1.,1.),(0,1.)],
       'arch':[(0,0),(.25,0),(.25,.25),(.6,.25),(.6,.6),(1.,.6),(1.,1.),(0,1.)]}[kind]
    return [(a*p,b*h) for a,b in P]
def ring_xz(P):
    """shapely plan polygon -> open ring, outside on the right hand (for closed sweeps)"""
    return [tuple(q) for q in np.asarray(orient(P,-1.0).exterior.coords)[:-1,:2]]
# --- walls ------------------------------------------------------------------------------------------------------------------------------------
def opening(x0,x1,y0,y1,rise=0.,kind='void',**k):
    """rise>0: arched head (y1 = spring line, top = y1+rise)"""
    return dict(x0=x0,x1=x1,y0=y0,y1=y1,rise=rise,kind=kind,ring=arch_ring(x0,x1,y0,y1,rise,k.pop('n',12)) if rise else [(x0,y0),(x1,y0),(x1,y1),(x0,y1)],**k)
def wall(m,L,H,t,mat,ops=(),mi=None,mat_in=None,reveal=None,grid=1.3,y0=0.,outline=None,top=True,gin=1.3,c=None,uo=0.,smooth=0):
    """wall in facade space: x 0..L, y y0..H, outer face z=0, inner face z=-t. ops from opening(). inner face goes to mesh mi (interior model) or m"""
    P=_P(outline) if outline is not None else sbox(0,y0,L,H); holes=[Polygon(o['ring']) for o in ops]; Q=P.difference(unary_union(holes)) if holes else P
    m.panel(Q,mat,0,grid,uo=uo,c=c); 
    if t>0:
        m.prism(Q,-t,0,reveal or mat,face=False,smooth=25)
        if mat_in: (mi or m)._M.append(m.M) if mi is not None and mi is not m else None; (mi or m).panel(Q,mat_in,-t,gin,back=True); (mi or m)._M.pop() if mi is not None and mi is not m else None
def window(m,x0,x1,y0,y1,z,rise=0.,nx=2,ny=3,fw=.06,fd=.06,bar=.028,frame='wood_paint#white',glass='glass_dark',sill=None,sillp=.10,top_split=None,n=12,barmask=MID,ring=None):
    """frame + glazing bars + pane set at depth z (front of frame)"""
    r=Polygon(ring) if ring is not None else Polygon(arch_ring(x0,x1,y0,y1,rise,n) if rise else [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]); inn=r.buffer(-fw,join_style=2); X0,Y0,X1,Y1=r.bounds
    with m.lod(MID): m.prism(r.difference(inn),z-fd,z,frame,solid=False,smooth=30)
    m.panel(inn if not inn.is_empty else r,glass,z-fd*.55,solid=True)
    if inn.is_empty: return
    ix0,iy0,ix1,iy1=inn.bounds
    with m.lod(barmask),m.nosolid():
        V=[]
        for k in range(1,nx): x=ix0+(ix1-ix0)*k/nx; V.append(sbox(x-bar/2,iy0,x+bar/2,iy1))
        ys=[iy0+(iy1-iy0)*k/ny for k in range(1,ny)] if top_split is None else [top_split]
        for y in ys: V.append(sbox(ix0,y-bar/2,ix1,y+bar/2))
        if V: m.prism(unary_union(V).intersection(inn),z-fd*.9,z-.006,frame,solid=False)
    if sill:
        with m.lod(MID): m.box(x0-.06,x1+.06,y0-.07,y0,z-fd,sillp,sill,bevel=.012,solid=False)
def architrave(m,x0,x1,y0,y1,w,d,mat,rise=0.,foot=True,key=None,n=14,mask=MID):
    """raised surround of an opening at z=0..d"""
    o=Polygon(arch_ring(x0-w,x1+w,y0,y1+(0 if rise else w),rise+w if rise else 0,n) if rise else [(x0-w,y0),(x1+w,y0),(x1+w,y1+w),(x0-w,y1+w)]); i=Polygon(arch_ring(x0,x1,y0-1,y1,rise,n) if rise else [(x0,y0-1),(x1,y0-1),(x1,y1),(x0,y1)])
    with m.lod(mask),m.nosolid():
        m.prism(o.difference(i),0,d,mat,bevel=min(.015,d*.3),smooth=30)
        if key: yk=y1+rise if rise else y1; m.prism([(-key*.35+(x0+x1)/2,yk-.02),(key*.35+(x0+x1)/2,yk-.02),(key*.55+(x0+x1)/2,yk+w*1.25),(-key*.55+(x0+x1)/2,yk+w*1.25)],0,d*1.7,mat,bevel=.01)
def pediment(m,x0,x1,y,h,d,mat,seg=False,mask=ALL):
    with m.lod(mask),m.nosolid():
        m.box(x0,x1,y,y+.09,0,d,mat,bevel=.015); cx=(x0+x1)/2
        if seg: o=arch_ring(x0,x1,y+.09,y+.09,h,14)
        else: o=[(x0,y+.09),(x1,y+.09),(cx,y+.09+h)]
        P=Polygon(o); I=P.buffer(-.10,join_style=2); m.prism(P,0,d*.45,mat); m.prism(P.difference(I),d*.45,d,mat,bevel=.012,smooth=30)
# --- columns ----------------------------------------------------------------------------------------------------------------------------------
def column(m,x,z,y0,h,r,mat,order='tuscan',cap=None,base=True,n=24,square=False,solid=True):
    """classical column incl. base and capital, total height h"""
    cap=cap or mat
    if order=='lite':
        with m.at(x,y0,z):
            with m.nosolid(): m.box(-r*1.4,r*1.4,0,r*.5,-r*1.4,r*1.4,mat); m.box(-r*1.45,r*1.45,h-r*.35,h,-r*1.45,r*1.45,cap,bevel=r*.05); m.lathe([(r*1.25,r*.5),(r*1.02,r*.95),(r,r*1.1),(r*.88,h-r*2.4),(r*1.05,h-r*2.3),(r*.92,h-r*2.15),(r*1.08,h-r*1.2),(r*1.42,h-r*.35)],n,mat,smooth=50)
            if solid and m._solid: m.wbox(-r,r,0,h,-r,r)
        return
    with m.at(x,y0,z):
        bh=r*.95 if base else 0; ch={'tuscan':r*.95,'ionic':r*1.0,'corinthian':r*2.3}[order]
        if base:
            with m.nosolid():
                m.box(-r*1.42,r*1.42,0,r*.36,-r*1.42,r*1.42,mat,bevel=r*.05)
                with m.lod(MID): m.lathe([(r*1.36,r*.36),(r*1.42,r*.45),(r*1.36,r*.56),(r*1.20,r*.60),(r*1.16,r*.68),(r*1.24,r*.76),(r*1.22,r*.84),(r*1.06,r*.90),(r*1.0,r*.95)],n,mat)
        H=h-ch; ent=[(r*(1-.14*(t**2.2)),bh+(H-bh)*t) for t in np.linspace(0,1,6)]; m.lathe(ent,n,mat,solid=solid)
        rt=ent[-1][0]
        with m.nosolid():
            if order=='tuscan':
                with m.lod(MID): m.lathe([(rt,H),(rt*1.12,H+r*.05),(rt*1.12,H+r*.12),(rt,H+r*.16),(rt,H+r*.36),(rt*1.1,H+r*.40),(rt*1.32,H+r*.56),(rt*1.36,H+r*.62)],n,cap)
                m.box(-r*1.28,r*1.28,H+r*.62,h,-r*1.28,r*1.28,cap,bevel=r*.03)
            elif order=='ionic':
                with m.lod(MID):
                    m.lathe([(rt,H),(rt*1.12,H+r*.05),(rt,H+r*.14),(rt*1.05,H+r*.34),(rt*1.25,H+r*.5)],n,cap)
                    for s in(-1,1):
                        for zz in(-1,1):
                            with m.at(s*r*1.08,H+r*.42,zz*r*.86): m.tube([(0,0,-r*.12),(0,0,r*.12)],r*.36,mat,n=12); m.tube([(math.cos(a)*r*.30*(1-a/14),math.sin(a)*r*.30*(1-a/14),zz*r*.13) for a in np.linspace(0,11,26)],r*.045,cap,n=5)
                m.box(-r*1.25,r*1.25,H+r*.78,h,-r*1.2,r*1.2,cap,bevel=r*.04)
            else:
                m.lathe([(rt,H),(rt*1.12,H+r*.06),(rt*1.12,H+r*.12),(rt*.98,H+r*.16),(rt*1.0,H+r*1.1),(rt*1.18,H+r*1.65),(rt*1.45,H+r*2.0)],n,cap)
                with m.lod(L0): acanthus(m,rt*.99,H+r*.16,r,cap)
                with m.lod(MID):
                    for k in range(4):
                        a=PI/4+k*PI/2; d=np.array([math.sin(a),0,math.cos(a)]); c=d*rt*1.5+np.array([0,H+r*1.72,0]); m.tube([c+d*(-r*.35)+[0,-r*.55,0],c+d*(-r*.05)+[0,-r*.18,0],c+d*r*.16+[0,r*.06,0],c+d*r*.30+[0,-r*.06,0],c+d*r*.22+[0,-r*.20,0],c+d*r*.10+[0,-r*.12,0]],[r*.10,r*.11,r*.12,r*.12,r*.10,r*.05],cap,n=6)
                q=[]; a=r*1.42
                for k in range(4): 
                    c1=np.array([math.sin(PI/4+k*PI/2),math.cos(PI/4+k*PI/2)])*a*1.28; c2=np.array([math.sin(PI/4+(k+1)*PI/2),math.cos(PI/4+(k+1)*PI/2)])*a*1.28; mm=(c1+c2)/2*.80
                    for t in np.linspace(0,1,7)[:-1]: q.append(tuple((1-t)**2*c1+2*t*(1-t)*mm+t*t*c2))
                m.extrude(Polygon(q),H+r*2.02,h,cap,bevel=r*.04,solid=False)
def acanthus(m,r,y,R,mat,rows=((8,0,.95,0.),(8,.5,1.55,.5))):
    small=R<.21; rows=((6,0,.95,0.),(6,.5,1.55,.5)) if small else rows; nu,nv=(3,5) if small else (5,7)
    for n,ph,h,_ in rows:
        for k in range(n):
            a=(k+ph)/n*2*PI; u=np.linspace(-1,1,nu); v=np.linspace(0,1,nv); G=np.zeros((nv,nu,3))
            for i,t in enumerate(v):
                w=R*.34*math.sin(PI*min(1,.18+t*.86))**.7; out=r+R*(.05+.10*t+(.42*max(0,t-.72)**1.0)*1.6); yy=y+R*h*(t if t<.86 else .86-(t-.86)*1.1)
                for j,s in enumerate(u): aa=a+s*w/max(r,.01); o=out-R*.10*(abs(s)**2)+R*.05*(1 if j%2==0 else 0); G[i,j]=(o*math.sin(aa),yy,o*math.cos(aa))
            m.loft(G,mat)
def pilaster(m,x0,x1,y0,y1,d,mat,cap=True,base=True,mask=ALL,solid=True):
    w=x1-x0
    with m.lod(mask): m.box(x0,x1,y0,y1,0,d,mat,bevel=.012,skip='z',solid=solid)
    with m.lod(MID),m.nosolid():
        if base: m.box(x0-.05,x1+.05,y0,y0+w*.45,0,d+.05,mat,bevel=.015,skip='z'); m.box(x0-.025,x1+.025,y0+w*.45,y0+w*.58,0,d+.025,mat,bevel=.01,skip='z')
        if cap: m.box(x0-.03,x1+.03,y1-w*.62,y1-w*.52,0,d+.03,mat,bevel=.01,skip='z'); m.box(x0-.04,x1+.04,y1-w*.26,y1-w*.14,0,d+.04,mat,bevel=.012,skip='z'); m.box(x0-.08,x1+.08,y1-w*.14,y1,0,d+.08,mat,bevel=.015,skip='z')
# --- railings ----------------------------------------------------------------------------------------------------------------------------------
def _resample(path,every,closed):
    q=np.asarray(path,float); out=[]; n=len(q)
    for k in range(n if closed else n-1):
        a,b=q[k],q[(k+1)%n]; c=max(1,round(np.linalg.norm(b-a)/every)); out+= [a+(b-a)*t/c for t in range(c)]
    if not closed: out.append(q[-1])
    return np.array(out)
def railing(m,path,h=1.05,every=1.6,post=.022,rails=(.5,),rail=.012,top=.024,bal=None,balr=.008,mat='steel',topmat=None,closed=False,glass=None,panel=None,walk=True,flat=False,n=8,toe=0.):
    """path: [(x,y,z)] foot line. rails: heights fraction; bal: vertical bar spacing; glass: material for infill panes; panel: mesh infill material"""
    q=np.asarray([(p[0],0 if len(p)==2 else p[1],p[-1]) for p in path],float); P=_resample(q,every,closed); up=np.array([0,h,0]); N=len(P)
    with m.nosolid():
        T_=np.concatenate([q,q[:1]]) if closed else q
        if flat: m.sweep([(-top,h-.03),(top,h-.03),(top,h),(-top,h),(-top,h-.03)],q,topmat or mat,closed=closed)
        else: m.tube(q+up,top,topmat or mat,n=n,closed=closed)
        with m.lod(MID):
            for f in rails: m.tube(q+up*f,rail,mat,n=max(4,n-3),closed=closed)
            post_=Mesh('p'); post_.cyl(0,0,post,0,h-(.02),mat,n=n,cap=False); 
            with post_.lod(L0): post_.cyl(0,0,post*2.4,0,.012,mat,n=n)
            m.inst(post_,[T(*p) for p in P],solid=False)
        if bal:
            B=_resample(q,bal,closed); f0=rails[0] if rails else 0; b=Mesh('b'); b.cyl(0,0,balr,h*(f0 if f0<.3 else .04),h-.02,mat,n=5,cap=False)
            with m.lod(L0|L1): m.inst(b,[T(*p) for p in B],solid=False)
        if glass or panel:
            for k in range(N if closed else N-1):
                a,b=P[k],P[(k+1)%N]; d=(b-a); L=np.linalg.norm(d); d/=L; g=.03; m.quad(a+d*g+[0,.08,0],b-d*g+[0,.08,0],b-d*g+up-[0,.06,0],a+d*g+up-[0,.06,0],glass or panel,solid=False)
        if toe: m.sweep([(-.008,0),(.008,0),(.008,toe),(-.008,toe)],q,mat,closed=closed)
    if walk and m._solid:
        for k in range(len(q) if closed else len(q)-1):
            a,b=q[k],q[(k+1)%len(q)]; m.wtri([a,b,b+up,a+up],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
def balustrade(m,path,h=.95,mat='concrete_smooth',closed=False,r=.07,gap=.24,pier=None,pw=.30,walk=True,simple=False):
    """classical stone balustrade with turned balusters"""
    q=np.asarray([(p[0],0 if len(p)==2 else p[1],p[-1]) for p in path],float); b=Mesh('b'); hb=h-.30
    b.lathe([(r*.9,.14),(r*.6,.20),(r*1.0,.14+hb*.32),(r*.5,.14+hb*.72),(r*.9,.14+hb)],6,mat,solid=False) if simple else b.lathe([(r*.9,.14),(r*.9,.18),(r*.55,.20),(r*.75,.14+hb*.18),(r*1.0,.14+hb*.32),(r*.92,.14+hb*.45),(r*.5,.14+hb*.68),(r*.42,.14+hb*.82),(r*.62,.14+hb*.88),(r*.62,.14+hb*.92),(r*.9,.14+hb*.95),(r*.9,.14+hb)],10,mat,solid=False)
    with m.nosolid():
        with m.lod(MID): m.inst(b,[T(*p) for p in _off(q,gap,closed)],solid=False)
        m.sweep([(.13,0),(.13,.10),(.10,.14),(-.10,.14),(-.13,.10),(-.13,0)],q,mat,closed=closed); m.sweep([(.10,h-.16),(.14,h-.12),(.15,h-.03),(.12,h),(-.12,h),(-.15,h-.03),(-.14,h-.12),(-.10,h-.16),(.10,h-.16)],q,mat,closed=closed)
        if pier:
            for p in _resample(q,pier,closed): m.box(p[0]-pw/2,p[0]+pw/2,p[1],p[1]+h+.06,p[2]-pw/2,p[2]+pw/2,mat,bevel=.02)
    if walk and m._solid:
        for k in range(len(q) if closed else len(q)-1): a,c=q[k],q[(k+1)%len(q)]; d=c-a; d/=max(np.linalg.norm(d),1e-9); n=np.array([-d[2],0,d[0]])*.13; u=np.array([0,h,0]); v=[a+n,c+n,c+n+u,a+n+u,a-n,c-n,c-n+u,a-n+u]; m.wtri(v,[(0,1,2),(0,2,3),(5,4,7),(5,7,6),(3,2,6),(3,6,7)])
def _off(q,gap,closed):
    out=[]; n=len(q)
    for k in range(n if closed else n-1):
        a,b=q[k],q[(k+1)%n]; L=np.linalg.norm(b-a); c=max(1,int(L/gap)); out+=[a+(b-a)*(t+.5)/c for t in range(c)]
    return out
# --- doors --------------------------------------------------------------------------------------------------------------------------------------
def leaf(name,w,h,mat='wood_dark',t=.045,style='panel',hinge='left',handle='brass',rows=(.38,.62),glass=None,fr=.11,arch=None,cols=1):
    """door leaf mesh, hinge line at x=0 (spans +x for hinge left else -x)"""
    m=Mesh(name); s=1 if hinge=='left' else -1; x=lambda a:a if s>0 else a-w; X0,X1=x(0),x(w)
    with m.at(0,0,0):
        if style in('panel','glass'):
            R=sbox(X0,.004,X1,h) if arch is None else _P(arch); cuts=[]; y=fr*1.4; tot=h-fr*2.4-fr*(len(rows)-1)
            for r_ in rows:
                hh=tot*r_/sum(rows); cw=(w-fr*(cols+1))/cols
                for c in range(cols): cuts.append(sbox(X0+fr+c*(cw+fr),y,X0+fr+c*(cw+fr)+cw,y+hh))
                y+=hh+fr
            cuts=[c.intersection(R.buffer(-fr)) for c in cuts]; F=R.difference(unary_union(cuts)); m.prism(F,-t/2,t/2,mat,back=mat,bevel=.004)
            for i,c in enumerate(cuts):
                if c.is_empty: continue
                if style=='glass' or (glass and i>=len(cuts)-cols): m.panel(c,glass or 'glass',0,solid=False); 
                else:
                    m.prism(c,-t*.18,t*.18,mat,back=mat)
                    with m.lod(L0): k=c.buffer(-.045,join_style=2); m.prism(k,0,t*.42,mat,bevel=.012); 
                    with m.lod(L0),m.at(M=np.diag([-1.,1,-1,1])): k2=sbox(*[-k.bounds[2],k.bounds[1],-k.bounds[0],k.bounds[3]]); m.prism(k2,0,t*.42,mat,bevel=.012)
        elif style=='plank':
            n=max(3,int(w/.16)); 
            for k in range(n): m.box(X0+w*k/n+.002,X0+w*(k+1)/n-.002,.004,h,-t/2,t/2,mat,bevel=.004,uo=k*.37,rot=True)
            for y in(.25,h*.5,h-.25): m.box(X0+.02,X1-.02,y-.05,y+.05,t/2,t/2+.012,'iron',bevel=.003); m.box(X0+.02,X1-.02,y-.05,y+.05,-t/2-.012,-t/2,'iron',bevel=.003)
        elif style=='flush': m.box(X0,X1,.004,h,-t/2,t/2,mat,bevel=.003,rot=True)
        elif style=='bars':
            m.box(X0,X0+.04,0,h,-.02,.02,mat); m.box(X1-.04,X1,0,h,-.02,.02,mat); m.box(X0,X1,.08,.12,-.02,.02,mat); m.box(X0,X1,h-.04,h,-.02,.02,mat); m.box(X0,X1,h*.5,h*.5+.04,-.02,.02,mat)
            for k in range(1,int(w/.12)): m.cyl(X0+w*k/int(w/.12),0,.008,.1,h-.02,mat,n=6,cap=False)
        if handle:
            hx=X1-.07 if s>0 else X0+.07
            for z in(1,-1): m.tube([(hx,1.02,z*t/2),(hx,1.02,z*(t/2+.05)),(hx-s*.11,1.02,z*(t/2+.05))],.009,handle,n=6); m.box(hx-.022,hx+.022,.93,1.13,z*t/2-.003,z*t/2+.005,handle)
    return m
# --- roofs ---------------------------------------------------------------------------------------------------------------------------------------
def gable_roof(m,x0,x1,z0,z1,y,rise,mat='roof_clay',over=.35,axis='z',t=.10,soffit=None,ridge=True,grid=2.):
    """pitched roof over a rectangle, ridge along axis"""
    M=np.eye(4) if axis=='z' else np.array([[0,0,1,0],[0,1,0,0],[-1,0,0,0],[0,0,0,1.]])
    if axis=='x': x0,x1,z0,z1=-z1,-z0,x0,x1
    with m.at(M=M):
        cx=(x0+x1)/2; w=(x1-x0)/2; k=rise/w; X0,X1,Z0,Z1=x0-over,x1+over,z0-over,z1+over; ye=y-over*k; L=math.hypot(w+over,rise+over*k); nv=max(1,round(L/grid)); nu=max(1,round((Z1-Z0)/grid))
        m.quad((X1,ye+t,Z1),(X1,ye+t,Z0),(cx,y+rise+t,Z0),(cx,y+rise+t,Z1),mat,nu=nu,nv=nv); m.quad((X0,ye+t,Z0),(X0,ye+t,Z1),(cx,y+rise+t,Z1),(cx,y+rise+t,Z0),mat,nu=nu,nv=nv)
        sf=soffit or 'wood_brown'; m.quad((X1,ye,Z0),(X1,ye,Z1),(cx,y+rise,Z1),(cx,y+rise,Z0),sf); m.quad((X0,ye,Z1),(X0,ye,Z0),(cx,y+rise,Z0),(cx,y+rise,Z1),sf)
        for a,b in(((X0,ye,Z0),(X0,ye,Z1)),((X1,ye,Z1),(X1,ye,Z0))): m.quad(a,b,(b[0],b[1]+t,b[2]),(a[0],a[1]+t,a[2]),sf)
        for z,sg in((Z1,1),(Z0,-1)):
            for a,b in(((X0,ye),(cx,y+rise)),((cx,y+rise),(X1,ye))): q=[(a[0],a[1],z),(b[0],b[1],z),(b[0],b[1]+t,z),(a[0],a[1]+t,z)]; m.quad(*(q if sg>0 else [q[1],q[0],q[3],q[2]]),sf)
        if ridge:
            with m.lod(MID),m.nosolid(): m.tube([(cx,y+rise+t-.02,Z0-.02),(cx,y+rise+t-.02,Z1+.02)],.11,mat,n=10)
# --- misc -----------------------------------------------------------------------------------------------------------------------------------------
def steps_round(m,r,n,rise,run,mat,y0=0,seg=40,a0=0,a1=2*PI):
    """concentric steps rising to the centre: outer radius r"""
    for k in range(n): R=r-k*run; m.lathe([(R,y0+k*rise),(R,y0+(k+1)*rise-.012),(R-.012,y0+(k+1)*rise)],seg,mat,a0,a1,solid=False); m.floor(Polygon(circle(0,0,R-.012,seg)).difference(Polygon(circle(0,0,max(.01,R-run-.02),seg))) if k<n-1 else Polygon(circle(0,0,R-.012,seg)),y0+(k+1)*rise,mat,grid=1.,solid=False)
    if m._solid: A=np.linspace(a0,a1,25); o=np.column_stack([(r+run*.5)*np.sin(A),np.full(25,y0),(r+run*.5)*np.cos(A)]); i=np.column_stack([(r-(n-1)*run)*np.sin(A),np.full(25,y0+n*rise),(r-(n-1)*run)*np.cos(A)]); k=np.arange(24); m.wtri(np.concatenate([o,i,[[0,y0+n*rise,0]]]),np.concatenate([np.stack([k,k+1,k+26],1),np.stack([k,k+26,k+25],1),np.stack([np.full(24,50),k+25,k+26],1)]))
def rope(m,a,b,sag,r,mat,n=10,k=12): a,b=np.array(a,float),np.array(b,float); t=np.linspace(0,1,k)[:,None]; m.tube(a+(b-a)*t-np.array([0,1,0])*(4*sag*t*(1-t)),r,mat,n=n)
def ellipsoid(m,x,y,z,rx,ry,rz,mat,n=16,k=10,c=None,solid=False):
    with m.at(x,y,z,sc=(rx,ry,rz)): m.lathe([(max(1e-6,math.sin(t)),-math.cos(t)) for t in np.linspace(0,PI,k+1)],n,mat,smooth=80,c=c,solid=solid)
def cyl_map(r,x=0,z=0,ref=None,taper=None):
    """param (arc length at radius ref, y) -> cylinder/cone about (x,z). r scalar or function of y"""
    R=r if callable(r) else (lambda v:np.full(np.shape(v),float(r))); q=ref or (r if not callable(r) else 1.)
    return lambda u,v:np.column_stack([x+R(v)*np.sin(np.asarray(u)/q),np.asarray(v,float),z+R(v)*np.cos(np.asarray(u)/q)])
def spiral_stair(m,x,z,r0,r1,y0,y1,rise=.19,per_turn=18,a0=0.,mat='metal_plate',col='metal_paint#white',rail='steel_dark',t=.035,cw=1,riser=False,rail_h=.95,walk_radii=()):
    """steps winding up (cw=1: angle grows). returns end angle"""
    n=max(1,round((y1-y0)/rise)); rise=(y1-y0)/n; da=2*PI/per_turn*cw; pt=lambda r,a,y:(x+r*math.sin(a),y,z+r*math.cos(a))
    with m.nosolid():
        m.cyl(x,z,r0,y0,y1+.95,col,n=14)
        for k in range(n):
            a=a0+k*da; b=a+da*1.08; y=y0+(k+1)*rise; aa=np.linspace(a,b,4); ring=[(x+r0*.7*math.sin(a),z+r0*.7*math.cos(a))]+[(x+r1*math.sin(v),z+r1*math.cos(v)) for v in aa]+[(x+r0*.7*math.sin(b),z+r0*.7*math.cos(b))]; P=Polygon(ring); m.extrude(P if P.is_valid else P.buffer(0),y-t,y,mat,bot=mat)
            with m.lod(L0): m.cyl(x+(r1-.03)*math.sin(a+da/2),z+(r1-.03)*math.cos(a+da/2),.009,y,y+rail_h,rail,n=5,cap=False)
        A=np.linspace(0,n,n*2+1); m.tube([pt(r1-.03,a0+k*da+da/2,y0+(k+1)*rise+rail_h) for k in A if k<=n-1],.02,rail,n=7)
    if m._solid:
        # The pitch of a helix changes with radius. Subdivide wide treads
        # so the steep face at the post does not run through the walking line.
        K=n; P=[]; I=[]; radii=(r0*.8,*walk_radii,r1); stride=len(radii)
        for k in range(K+1):
            a=a0+k*da; y=min(y1,y0+(k+.5)*rise)
            P.extend(pt(r,a,y) for r in radii)
        for k in range(K):
            for j in range(stride-1):
                a=k*stride+j; b=a+stride
                I.extend([(a,a+1,b+1),(a,b+1,b)] if cw>0 else [(a,b+1,a+1),(a,b,b+1)])
        m.wtri(P,I,'metal'); m.wtri(P,[(a,c,b) for a,b,c in I],'metal')
        W=[]; J=[]
        for k in range(K+1): a=a0+k*da; y=y0+k*rise; W+=[pt(r1,a,y),pt(r1,a,y+1.25)]
        for k in range(K): i=2*k; J+=[(i,i+2,i+3),(i,i+3,i+1),(i,i+3,i+2),(i,i+1,i+3)]
        m.wtri(W,J,'metal'); m.wtri([pt(r0,a0+q*PI/3,y) for q in range(6) for y in(y0,y1+.95)],[t_ for q in range(6) for t_ in((2*q,(2*q+2)%12,(2*q+3)%12),(2*q,(2*q+3)%12,2*q+1))],'metal')
    return a0+n*da
# --- signs and lettering --------------------------------------------------------------------------------------------------------------------------
import os,json,functools
_HERE=os.path.dirname(os.path.abspath(__file__))
@functools.lru_cache(None)
def _atlas(): return json.load(open(f'{_HERE}/../../../public/tex/landmarks/atlas.json'))
def art(m,name,x,y,z=0,w=None,h=None,em=False,frame=None,fw=.05,fd=.03,back=False,ring=None,box_=0.,boxmat='metal_paint#dgrey',anchor='c',lod=ALL):
    """atlas picture/sign in facade space centred at (x,y), front at z (box_ = thickness behind, frame = moulding material). size defaults to the atlas entry"""
    e=_atlas()[name]; w0,h0=e['w'],e['h']
    if w is None and h is None: w,h=w0,h0
    elif w is None: w=h*w0/h0
    elif h is None: h=w*h0/w0
    if anchor=='b': y=y+h/2
    u=e['uv']; mt=e['set']+('#!' if em else '')
    with m.lod(lod),m.nosolid():
        m.panel(ring or (x-w/2,y-h/2,x+w/2,y+h/2),mt,z,uv01=u)
        if back: 
            with m.at(M=np.array([[-1,0,0,2*x],[0,1,0,0],[0,0,-1,2*z-box_-.004],[0,0,0,1.]])): m.panel((x-w/2,y-h/2,x+w/2,y+h/2),mt,z,uv01=u)
        if box_: m.box(x-w/2,x+w/2,y-h/2,y+h/2,z-box_,z-.002,boxmat,skip='Z')
        if frame:
            o=sbox(x-w/2-fw,y-h/2-fw,x+w/2+fw,y+h/2+fw); m.prism(o.difference(sbox(x-w/2,y-h/2,x+w/2,y+h/2)),z-.012,z+fd,frame,bevel=min(fw,fd)*.4)
    return w,h
@functools.lru_cache(None)
def _font(name):
    from fontTools.ttLib import TTFont
    d=f'{_HERE}/../../../assets_src/landmarks/fonts'; f=sorted(x for x in os.listdir(d) if x.lower().startswith(name.lower()))[0]; t=TTFont(f'{d}/{f}'); return t,t.getGlyphSet(),t.getBestCmap(),t['head'].unitsPerEm,getattr(t['OS/2'],'sCapHeight',0) or t['head'].unitsPerEm*.7
@functools.lru_cache(None)
def glyph(name,ch,seg=5):
    """font outline -> (shapely polygon in cap-height units, advance)"""
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    t,gs,cm,upm,cap=_font(name); g=cm.get(ord(ch)); 
    if g is None: return Polygon(),.3
    p=DecomposingRecordingPen(gs); gs[g].draw(p); C=[]; c=[]
    for op,a in p.value:
        if op=='moveTo': c=[a[0]]
        elif op=='lineTo': c.append(a[0])
        elif op=='qCurveTo':
            if a[-1] is None: q0=list(a[:-1]); st=((q0[-1][0]+q0[0][0])/2,(q0[-1][1]+q0[0][1])/2); c=[st]; a=q0+[st]       # contour without on-curve points
            q=[c[-1]]+list(a); pts=[q[0]]
            for i in range(1,len(q)-1):
                e=q[i+1] if i==len(q)-2 else ((q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2); s0=pts[-1]
                for k in range(1,seg+1): u=k/seg; pts.append(((1-u)**2*s0[0]+2*u*(1-u)*q[i][0]+u*u*e[0],(1-u)**2*s0[1]+2*u*(1-u)*q[i][1]+u*u*e[1]))
            c+=pts[1:]
        elif op=='curveTo':
            s0=c[-1]
            for k in range(1,seg+1): u=k/seg; c.append(tuple((1-u)**3*s0[j]+3*u*(1-u)**2*a[0][j]+3*u*u*(1-u)*a[1][j]+u**3*a[2][j] for j in(0,1)))
        elif op in('closePath','endPath'):
            if len(c)>2: C.append(Polygon(c).buffer(0))
    P=Polygon()
    for q in sorted(C,key=lambda q:-q.area): P=P.symmetric_difference(q) if not P.is_empty else q
    from shapely.affinity import scale
    return scale(P,1/cap,1/cap,origin=(0,0)).simplify(.006),gs[g].width/cap
def text3d(m,t,font,x,y,h,depth,mat,z=0,align='m',track=0.,face=None,seg=4,bevel=0.,lod=MID,maxw=None,flat_lod=True):
    """solid lettering: cap height h, baseline y, front at z+depth. align m|l|r. returns width"""
    from shapely.affinity import affine_transform
    A=[glyph(font,ch,seg) for ch in t]; W=(sum(a for _,a in A)+track*(len(A)-1))*h
    if maxw and W>maxw: h*=maxw/W; W=maxw
    X=x-(W/2 if align=='m' else W if align=='r' else 0); P=[]
    for g,a in A:
        if not g.is_empty: P.append(affine_transform(g,[h,0,0,h,X,y]))
        X+=(a+track)*h
    U=unary_union(P) if P else None
    if U is None: return 0
    with m.nosolid():
        with m.lod(lod): m.prism(U,z,z+depth,mat,front=face,bevel=bevel)
        if flat_lod and not lod&L2:
            with m.lod(L2): m.panel(U.simplify(h*.05),face or mat,z+depth)
    return W
# --- facades --------------------------------------------------------------------------------------------------------------------------------------
import random as _random
def W_(x,w,y0,y1,rise=0.,**k):
    """window/door opening record for facade(): centre x, width w"""
    return opening(x-w/2,x+w/2,y0,y1,rise,'win',**k)
def grille(m,x0,x1,y0,y1,z,mat='iron',gap=.13,r=.007,belly=0.):
    """wrought iron window guard"""
    with m.nosolid(),m.lod(L0|L1):
        n=max(2,round((x1-x0)/gap)); b=Mesh('b')
        for k in range(n+1): x=x0+(x1-x0)*k/n; m.tube([(x,y0,z),(x,y0+(y1-y0)*.12,z+belly),(x,y0+(y1-y0)*.35,z+belly*.6),(x,y1,z)] if belly else [(x,y0,z),(x,y1,z)],r,mat,n=4,cap=False)
        for y in(y0+.05,(y0+y1)/2,y1-.05): m.box(x0-.02,x1+.02,y-.012,y+.012,z-.008+(belly*.3 if belly else 0),z+.008+(belly*.3 if belly else 0),mat)
def facade(m,L,H,mat,ops,y0=0.,t=.40,depth=.24,trim='plaster#white',frame='wood_paint#white',glass='glass_win',mi=None,mat_in=None,reveal=None,grid=1.3,outline=None,lit=.18,seed=1,arw=.16,ard=.05,sill='same',c=None):
    """wall + windows in facade space. per-opening keys: nx,ny,surround(bool),key(w),hood('ped'|'seg'|'flat'),grille(bool),balcony(d),shutter(bool),void(no window),sill(bool),fr(frame mat),gl(glass)"""
    wall(m,L,H,t,mat,ops,mi,mat_in,reveal,grid,y0,outline,c=c); R_=_random.Random(seed)
    for o in ops:
        x0,x1,a,b,r=o['x0'],o['x1'],o['y0'],o['y1'],o['rise']
        if not o.get('void'):
            g=o.get('gl') or ('em_win' if glass=='glass_win' and R_.random()<lit else glass); window(m,x0,x1,a,b,-depth,r,o.get('nx',2),o.get('ny',3),frame=o.get('fr') or frame,glass=g,fw=o.get('fw',.06),top_split=o.get('split'))
        if o.get('surround',True): architrave(m,x0,x1,a,b,o.get('arw',arw),o.get('ard',ard),trim,r,key=o.get('key'))
        if o.get('sill',True) and not o.get('void'):
            with m.lod(MID),m.nosolid(): m.box(x0-arw-.05,x1+arw+.05,a-.12,a,-.02,.12,trim if sill=='same' else sill,bevel=.02)
        h=o.get('hood'); top=b+r+(o.get('arw',arw) if o.get('surround',True) else 0)
        if h=='flat':
            with m.nosolid(): m.sweep(prof('cornice',.20,.16),[(x0-arw-.10,0),(x1+arw+.10,0)],trim,y=top+.02)
        elif h: pediment(m,x0-arw-.10,x1+arw+.10,top+.03,.42 if h=='ped' else .36,.20,trim,seg=h=='seg')
        if o.get('grille'): grille(m,x0,x1,a+.03,b+r*.5-.02,-.06)
        if o.get('balcony'):
            d=o['balcony']; e=.35; m.box(x0-e,x1+e,a-.16,a,0,d,trim,bevel=.02)
            with m.nosolid(),m.lod(MID): 
                for x in(x0-e+.15,x1+e-.15): m.box(x-.07,x+.07,a-.50,a-.16,0,d*.55,trim,bevel=.02)
            with m.at(0,0,0): railing(m,[(x0-e+.04,a,.02),(x0-e+.04,a,d-.05),(x1+e-.04,a,d-.05),(x1+e-.04,a,.02)],h=.98,every=3,bal=.115,balr=.007,post=.014,rails=(.10,),mat='iron',top=.016)
        if o.get('shutter'):
            w=(x1-x0)/2
            for s,x in((-1,x0),(1,x1)):
                with m.lod(MID),m.at(x,0,0,yaw=0): 
                    p=sbox(-w if s<0 else 0,a,0 if s<0 else w,b); m.prism(p.difference(p.buffer(-.07,join_style=2)),.0,.045,o['shutter'],solid=False)
                    for k in range(int((b-a)/.07)-2):
                        y=a+.09+k*.07
                        with m.lod(L0): m.quad((p.bounds[0]+.07,y,.012),(p.bounds[2]-.07,y,.012),(p.bounds[2]-.07,y+.055,.034),(p.bounds[0]+.07,y+.055,.034),o['shutter'],solid=False)
                    with m.lod(L1): m.panel(p.buffer(-.07,join_style=2),o['shutter'],.02,solid=False)
def edges(ring): n=len(ring); return [(ring[k],ring[(k+1)%n],math.dist(ring[k],ring[(k+1)%n])) for k in range(n)]
# --- ornaments ------------------------------------------------------------------------------------------------------------------------------------
def urn(m,x,y,z,h,mat,n=14,flame=False,lod=MID,lite=False):
    k=h
    if lite:
        with m.lod(lod),m.nosolid(),m.at(x,y,z): m.box(-.20*k,.20*k,0,.10*k,-.20*k,.20*k,mat); m.lathe([(.15*k,.10*k),(.07*k,.24*k),(.24*k,.42*k),(.29*k,.60*k),(.20*k,.74*k),(.12*k,.90*k),(0,1.03*k)],min(n,7),mat)
        return
    with m.lod(lod),m.nosolid(),m.at(x,y,z):
        m.box(-.20*k,.20*k,0,.10*k,-.20*k,.20*k,mat,bevel=.01); m.lathe([(.15*k,.10*k),(.16*k,.13*k),(.08*k,.18*k),(.07*k,.26*k),(.12*k,.30*k),(.24*k,.42*k),(.29*k,.58*k),(.28*k,.68*k),(.20*k,.74*k),(.22*k,.77*k),(.22*k,.80*k),(.14*k,.84*k)]+([(.10*k,.88*k),(.13*k,.96*k),(.07*k,1.08*k),(0,1.18*k)] if flame else [(.10*k,.90*k),(.05*k,.95*k),(.06*k,.98*k),(0,1.03*k)]),n,mat)
def obelisk(m,x,y,z,h,w,mat,ball=True,lod=ALL):
    with m.lod(lod),m.nosolid(),m.at(x,y,z):
        m.box(-w/2,w/2,0,h*.20,-w/2,w/2,mat,bevel=w*.05); m.box(-w*.58,w*.58,h*.20,h*.25,-w*.58,w*.58,mat,bevel=w*.04)
        with m.at(yaw=PI/4): m.lathe([(w*.55,h*.25),(w*.16,h*.86)],4,mat,flat=True,solid=False)
        if ball: ellipsoid(m,0,h*.92,0,w*.17,w*.17,w*.17,mat,n=10,k=6)
def spiral_poly(r=.3,turns=1.6,w=.09,taper=.5,n=40,hand=1,a0=PI/2):
    """volute outline (polygon) centred on the eye"""
    t=np.linspace(0,1,n); a=a0+hand*turns*2*PI*t; R=r*(1-t*.86); p=np.column_stack([R*np.cos(a),R*np.sin(a)]); return unary_union([LineString(p[i:i+2]).buffer(w/2*(1-taper*t[i]),quad_segs=3) for i in range(n-1)]+[Point(0,0).buffer(r*.17,quad_segs=4)]).simplify(max(.004,r*.022))
def volute(m,x,y,z,r,d,mat,hand=1,a0=PI/2,turns=1.6,w=None,lod=MID):
    with m.lod(lod),m.nosolid(),m.at(x,y,0): m.prism(spiral_poly(r,turns,w or r*.30,n=40 if r>=.28 else 26,hand=hand,a0=a0),z,z+d,mat,bevel=min(.012,d*.2) if r>=.28 else 0,smooth=40)
def shield(m,x,y,z,w,h,d,mat,inner=None):
    q=[(-.5,1),(-.3,.95),(0,1),(.3,.95),(.5,1),(.5,.45),(.42,.22),(.24,.07),(0,0),(-.24,.07),(-.42,.22),(-.5,.45)]; P=Polygon([(x+a*w,y+b*h) for a,b in q])
    with m.lod(MID),m.nosolid():
        m.prism(P,z,z+d*.6,mat); m.prism(P.difference(P.buffer(-w*.09)),z+d*.6,z+d,mat,bevel=.008); 
        if inner: m.panel(P.buffer(-w*.09),inner,z+d*.61)
def rosette(m,x,y,z,r,d,mat,n=8):
    with m.lod(L0|L1),m.nosolid(),m.at(x,y,z,pitch=PI/2): m.lathe([(r,0),(r*1.02,d*.5),(r*.86,d),(r*.78,d*.5),(r*.30,d*.45),(r*.26,d*1.1),(0,d*1.3)],12,mat)
    with m.lod(L0 if r>=.2 else 0),m.nosolid():
        for k in range(n): a=k/n*2*PI; ellipsoid(m,x+r*.53*math.cos(a),y+r*.53*math.sin(a),z+d*.45,r*.18,r*.18,d*.5,mat,n=6,k=4)
def swag(m,x0,x1,y,z,mat,drop=.25,r=.05):
    with m.lod(L0|L1),m.nosolid(): t=np.linspace(0,1,12); m.tube(np.column_stack([x0+(x1-x0)*t,y-drop*4*t*(1-t),np.full(12,z)]),r*(.6+.8*np.sin(PI*t)),mat,n=6)
def statue(m,x,y,z,h,mat,yaw=0.,pose='pray',hood=True,seed=1,base=True,book=None,res=1.):
    """robed standing figure, original, height h (without plinth); draped by folds"""
    rs=np.random.RandomState(seed); H=np.linspace(0,1,34) if res>=1 else np.array([0,.03,.12,.25,.38,.5,.6,.68,.735,.77,.80,.83,.845]); nu=40 if res>=1 else max(12,int(40*res)); th=np.linspace(0,2*PI,nu+1); s=h
    prof_=np.interp(H,[0,.02,.10,.30,.50,.60,.70,.765,.80,.83,.845],[.155,.165,.150,.128,.108,.100,.118,.128,.105,.055,.045]); dz=np.interp(H,[0,.1,.5,.72,.80,.845],[.80,.82,.80,.62,.60,.9]); ph=rs.rand(4)*6; lean=.012*np.sin(H*5+ph[0])
    G=np.zeros((len(H),nu+1,3))
    for i,t in enumerate(H):
        f=np.interp(t,[0,.25,.55,.72,.8],[1,.9,.55,.15,0]); tw=.35*math.sin(t*3+ph[1]); w9=np.sin(th*9+tw*2+ph[2]); r=prof_[i]*(1+f*(.11*np.sign(w9)*np.abs(w9)**.7+.07*np.sin(th*5-tw*3+ph[3])+.03*np.sin(th*17+t*8))); G[i,:,0]=(r*np.sin(th)+lean[i])*s; G[i,:,1]=t*s; G[i,:,2]=r*np.cos(th)*dz[i]*s
    with m.nosolid(),m.at(x,y,z,yaw=yaw):
        m.loft(G,mat,flip=False,cu=True); m.at_=None
        if base:
            with m.lod(MID): m.lathe([(.19*s,-.045*s),(.20*s,-.035*s),(.185*s,0),(0,.004*s)],16,mat)
        hx,hy,hz=lean[-1]*s,.905*s,.012*s; ellipsoid(m,hx,hy,hz,.046*s,.064*s,.055*s,mat,n=16 if res>=1 else 9,k=12 if res>=1 else 7); 
        with m.lod(L0 if res>=.6 else 0): ellipsoid(m,hx,hy-.008*s,hz+.052*s,.008*s,.016*s,.012*s,mat,n=8,k=6); ellipsoid(m,hx,hy-.048*s,hz+.034*s,.022*s,.016*s,.018*s,mat,n=8,k=6)
        if hood:
            nk,na=(14,22) if res>=1 else (6,10); K=np.linspace(0,1,nk); A=np.linspace(.62,2*PI-.62,na); Q=np.zeros((nk,na,3))
            for i,t in enumerate(K): yy=np.interp(t,[0,.35,.7,1],[.70,.83,.945,.985]); rr=np.interp(t,[0,.3,.62,.88,1],[.150,.085,.072,.042,.004]); Q[i,:,0]=hx+rr*s*np.sin(A)*(1+.05*np.sin(A*7+t*4)*(1-t)); Q[i,:,1]=yy*s; Q[i,:,2]=hz*.6+rr*s*np.cos(A)*.95-.006*s
            m.loft(Q,mat,cu=False); 
        P=dict(pray=[((.118,.755,.0),(.150,.62,.045),(.055,.655,.125),(.010,.70,.135))]*2,bless=[((.118,.755,.0),(.165,.63,.04),(.185,.735,.115),(.180,.80,.125)),((.118,.755,.0),(.150,.62,.045),(.080,.62,.125),(.030,.63,.140))],open=[((.118,.755,.0),(.165,.62,.035),(.200,.545,.105),(.215,.515,.13))]*2,hold=[((.118,.755,.0),(.150,.62,.045),(.070,.59,.125),(.015,.585,.135)),((.118,.755,.0),(.150,.62,.045),(.075,.66,.125),(.02,.68,.135))])[pose]
        for sg,arm in zip((1,-1),P):
            q=smooth_path([(hx*0+sg*a*s,b*s,c*s) for a,b,c in arm],(.03 if res>=1 else .06)*s); n=len(q); t=np.linspace(0,1,n); m.tube(q[:int(n*.92)],np.interp(t[:int(n*.92)],[0,.3,.6,.85,.92],[.042,.040,.043,.050,.046])*s,mat,n=10 if res>=1 else 6); e=q[-1]; ellipsoid(m,*e,.017*s,.026*s,.014*s,mat,n=6,k=4)
        if book: 
            with m.at(0,.60*s,.150*s,pitch=-.5): m.box(-.055*s,.055*s,-.035*s,.045*s,-.012*s,.012*s,book)
def lantern(m,x,y,z,h=.55,mat='iron',arm=None,glow='em_soft'):
    """wall/hanging lantern body, top at y"""
    with m.nosolid(),m.at(x,y,z):
        w=h*.26; m.lathe([(.001,-h),(w*.35,-h*.96),(w*.75,-h*.86),(w*.80,-h*.83)],6,mat,flat=True); m.lathe([(w*.72,-h*.83),(w*1.0,-h*.30)],6,glow,flat=True); m.lathe([(w*1.15,-h*.30),(w*1.18,-h*.26),(w*.55,-h*.10),(w*.14,-h*.04),(.001,0)],6,mat,flat=True)
        with m.lod(L0):
            for k in range(6): a=k*PI/3; m.tube([(w*.76*math.sin(a),-h*.84,w*.76*math.cos(a)),(w*1.04*math.sin(a),-h*.28,w*1.04*math.cos(a))],h*.014,mat,n=4)
        if arm: m.tube([(0,0,0),(0,.10,0),(0,.14,-arm*.4),(0,.02,-arm)],.013,mat,n=5); m.box(-.06,.06,-.16,.12,-arm-.01,-arm+.02,mat)
def flag(m,x,y,z,yaw,L=1.5,h=1.0,cols=('A81E2A','F3F0E8','A81E2A'),droop=.35,mast=None,seed=0):
    """cloth hanging off a pole at x,y(top); vertical bands"""
    nb=len(cols); nu=6; nv=8
    with m.nosolid(),m.at(x,y,z,yaw=yaw):
        for b in range(nb):
            G=np.zeros((nv+1,nu+1,3))
            for j in range(nv+1):
                for i in range(nu+1):
                    u=(b+i/nu)/nb; v=j/nv; X=L*u*(1-droop*.45); G[j,i]=(X*(1-.10*v),-h*(1-v)-droop*L*.55*u**1.5,.09*L*math.sin(u*7+v*1.8+seed)*u**.6)
            m.loft(G,'fabric#'+cols[b]); m.loft(G+[0,0,-.004],'fabric#'+cols[b],flip=True)
