"""Cliff-top lovers' park as it lies on the ground (official outlines + 2022 survey photo): sunken round stage with seven river-stone terraces, esplanade with
undulating broken-tile walls, black-tiled basin and plinth, north square with kiosk.  The walls' patterns and verses and the terracotta group on the plinth are original designs.
The terrain model is flat here, so the park brings its own relief (stage 3.2 m below the ring)."""
import json
import pathlib
import os
from yard import *; from stalls import pot; from relief import *
from scipy.ndimage import gaussian_filter1d as g1
OX,OZ=sites.S['parque_marea']['origin']; W=lambda *q:[(x-OX,z-OZ) for x,z in q]; WP=lambda *q:Polygon(W(*q)).buffer(0)
S0=67.70; RG=3.20; H=RG/7; R=[8.30,9.08,9.86,10.64,11.42,12.20,12.95]; RK=14.47                             # level of the stage floor (m a.s.l.), riser height, riser radii, outer kerb
TW=[-39.6,-39.6,-39.6,-46.5,-44.,-37.,-25.1]; TE=[133.2,133.,132.6,116.,104.,90.6,83.7]          # ends of the seven terraces (degrees, north = 0, east +)
NAVY,BLUE,AQUA,SKYB,ORA,YEL,RED,GRN,LIME,WINE,CREAM,SAND='2B4560','4A8DB4','74B4BA','B2D2D8','D98650','E3B75A','A9564A','4E7A3A','8FAE4A','7A2436','F6EFDC','D9B98C'
CONC,BAND,STAGE,WHC,PLZ,TER,DUST,NP='concrete_smooth~BDBDB7','pavers~C5C0B8','concrete_smooth~E0C4B2','concrete_smooth~DED6CB','stone_slab~D0C9BC','concrete_smooth~C2BEB3','w:lot_concrete~B8B0A3','w:pavers_grey~97807A'
EDGE,TREAD,KERB,STONE='granite_dark~3C3E42','pavers~C5AFA2','concrete_smooth~D6D0C6','river_stone'
CE=[(-856.6,543.2),(-855.9,546.0),(-854.6,550.5),(-853.0,552.7),(-852.8,555.3),(-848.5,565.3),(-846.0,570.9),(-847.9,577),(-850,582),(-851.8,588),(-852.8,589.8),(-855.6,598),(-858.3,606),(-859.3,611),(-859.25,615.8),(-858.1,619.2),(-855.4,624.9),(-850,630.6),(-846.2,634.8),(-841,640.8),(-836,645.3),(-834.3,646),(-829,642.2),(-823.8,637.4),(-821.4,635.1),(-816.6,634.8),(-805,636.7),(-801.5,637.5)]
HOOK=[(-842.97,568.03),(-841.72,568.03),(-840.47,568.86),(-839.69,569.97),(-839.56,571.08),(-840.06,572.19),(-841.03,573.03),(-842.56,573.72)]
WALL1=[(-842.2,573.45),(-843.61,574.42),(-844.17,575.25),(-844.22,576.36),(-843.94,577.61),(-844.22,578.86),(-845.06,579.83),(-846.44,580.67),(-847.33,581.78),(-847.42,582.89),(-847.06,584.0),(-846.86,585.25),(-847.28,586.36),(-848.39,587.33),(-849.78,588.31),(-850.39,589.28),(-850.56,590.25),(-850.06,591.36),(-849.78,592.61),(-850.06,593.86),(-851.03,594.83),(-852.56,595.53),(-853.53,596.36),(-853.81,597.33),(-853.67,598.31),(-852.97,599.56),(-852.28,600.94),(-853.11,602.19),(-854.5,602.61),(-855.75,603.58),(-856.08,604.83),(-855.47,606.08),(-854.36,607.33),(-853.89,608.58),(-854.22,609.69),(-854.92,610.81),(-855.5,612.0),(-855.4,613.4),(-854.3,614.9),(-853.1,616.0),(-852.6,617.0),(-853.0,617.9),(-854.35,618.95),(-854.95,620.0),(-855.04,621.05)]
WALL2=[(-842.5,633.35),(-841.3,633.5),(-840.25,634.25),(-839.35,635.3),(-838.9,636.5),(-838.75,637.7),(-838.84,639.2),(-838.45,640.4),(-837.7,641.45),(-836.65,641.75),(-835.3,641.15),(-834.1,640.94),(-833.05,641.15),(-832.0,641.75),(-830.8,642.05),(-829.75,641.6),(-829.3,640.55),(-829.45,639.35),(-829.9,638.15),(-830.14,636.95),(-829.75,635.9),(-828.7,635.45),(-827.65,635.75),(-826.45,635.45),(-825.7,634.55),(-825.76,633.5),(-826.3,632.45),(-826.54,631.55),(-826.15,630.65),(-825.1,630.2),(-823.9,630.26),(-822.7,630.65),(-821.8,631.25),(-821.5,631.85)]
RIM=[(-850.3,584.6),(-852.5,590.9),(-855.2,597.6),(-857.5,604.0),(-858.2,610.8),(-857.6,617.6),(-854.4,624.3),(-848.6,630.6),(-841.7,638.6)]          # p0..p8: strip between wall and cliff edge
def YE(z): return np.interp(z+OZ,[558,566,590,604,612,616,620,623.5],[2.75,2.75,2.45,2.12,1.80,1.15,.50,.08])       # esplanade, north to south
def YS(x): return np.interp(x+OX,[-843.5,-840,-836,-829,-822],[.03,.03,.03,.55,1.30])                            # south-east terrace, west to east
def pt(r,t): t=math.radians(t); return (r*math.sin(t),-r*math.cos(t))
def arc(r,t0,t1,st=3.): return [pt(r,t) for t in np.linspace(t0,t1,max(3,int(abs(t1-t0)/st)+2))]
def sec(r0,r1,t0,t1): return Polygon(arc(r1,t0,t1)+arc(r0,t0,t1)[::-1]).buffer(0)
# ---------------------------------------------------------------- broken-tile pictures (original): lists of (polygon, sRGB), later entries lie on top
def _el(cx,cy,a,b,rot=0.,n=18): t=np.arange(n)*2*PI/n; c,s=math.cos(rot),math.sin(rot); return Polygon([(cx+a*math.cos(q)*c-b*math.sin(q)*s,cy+a*math.cos(q)*s+b*math.sin(q)*c) for q in t])
def motif(kind,x,y,r,rs):
    o=[]; ds=lambda q,c:o.append((_el(x,y,q*r,q*r),c))
    if kind=='sol':
        for k in range(14): a=k*PI/7; o.append((Polygon([(x+r*.52*math.cos(a-.20),y+r*.52*math.sin(a-.20)),(x+r*(1. if k%2 else .84)*math.cos(a+.10),y+r*(1. if k%2 else .84)*math.sin(a+.10)),(x+r*.52*math.cos(a+.20),y+r*.52*math.sin(a+.20))]),(ORA,RED)[k%2]))
        ds(.54,CREAM); ds(.44,YEL); ds(.20,RED); ds(.09,NAVY)
    elif kind=='caracola':
        ds(1.,BLUE); t=np.linspace(0,2.35*2*PI,70); q=.90*(1-t/t[-1])**.85+.03; o.append((LineString(np.column_stack([x+r*q*np.cos(t),y+r*q*np.sin(t)])).buffer(.085*r,quad_segs=2).intersection(_el(x,y,r*.98,r*.98)),CREAM)); ds(.13,YEL)
    elif kind=='pez':
        f=1 if rs.rand()<.5 else -1; T_=np.linspace(-1,1,12); up=[(x+f*r*q,y+r*.46*(1-abs(q)**1.8)) for q in T_]; dn=[(x+f*r*q,y-r*.40*(1-abs(q)**1.8)) for q in T_[::-1]]; b=Polygon(up+dn).buffer(0); o+=[(Polygon([(x-f*r*.78,y),(x-f*r*1.34,y+r*.50),(x-f*r*1.20,y),(x-f*r*1.34,y-r*.46)]),ORA),(b,AQUA)]
        for q in(-.45,-.12,.20): o.append((b.intersection(_el(x+f*r*(q-.30),y,r*.44,r*.62).difference(_el(x+f*r*(q-.42),y,r*.44,r*.62))),NAVY))
        o+=[(_el(x+f*r*.62,y+r*.08,r*.13,r*.13,n=10),CREAM),(_el(x+f*r*.64,y+r*.08,r*.06,r*.06,n=8),NAVY)]
    elif kind=='ola':
        for q,c in((1.,NAVY),(.76,BLUE),(.52,AQUA),(.28,CREAM)):
            a=np.linspace(PI,.05*PI,16); P=[(x+r*q*math.cos(t)*1.05,y-r*.55+r*q*1.35*math.sin(t)) for t in a]+[(x+r*q*.55,y-r*.55+r*q*.25),(x+r*q*.30,y-r*.55+r*q*.62),(x-r*q*.05,y-r*.55+r*q*.55),(x-r*q*.10,y-r*.55+r*q*.15),(x+r*q*.35,y-r*.55)]; o.append((Polygon(P).buffer(0),c))
        o+=[(_el(x+r*(.72+.24*k),y+r*(.62-.13*k),r*.07,r*.07,n=8),SKYB) for k in range(3)]
    elif kind=='flor':
        c1,c2=((WINE,ORA),(BLUE,AQUA),(RED,YEL))[rs.randint(3)]
        for k in range(6): a=k*PI/3+.3; o.append((_el(x+r*.58*math.cos(a),y+r*.58*math.sin(a),r*.40,r*.25,a),c1)); o.append((_el(x+r*.55*math.cos(a),y+r*.55*math.sin(a),r*.22,r*.11,a,n=10),c2))
        ds(.24,YEL); ds(.10,NAVY)
    elif kind=='rama':
        a=np.linspace(-.9,.9,20); C=np.column_stack([x+r*a,y-r*.55+r*.9*(1-a**2)*.8]); o.append((LineString(C).buffer(.035*r,quad_segs=1),GRN))
        for k in range(1,9): q=C[int(k*19/9)]; s_=1 if k%2 else -1; o.append((_el(q[0]+r*.10*s_*.3,q[1]+r*.24*s_,r*.27,r*.11,s_*(1.2-.1*k),n=10),(GRN,LIME,ORA)[k%3]))
    elif kind=='gaviota':
        o.append((_el(x+r*.45,y+r*.42,r*.30,r*.30),YEL))
        for s_,q in((1,0),(-1,.12)): o.append((_el(x-r*.42*s_,y-r*.05-q*r,r*.60,r*.42).difference(_el(x-r*.42*s_,y-r*.22-q*r,r*.62,r*.42)),NAVY))
    elif kind=='luna':
        ds(1.,NAVY); o.append((_el(x,y,r*.68,r*.68).difference(_el(x+r*.30,y+r*.12,r*.58,r*.58)),YEL)); o+=[(_el(x+r*a,y+r*b,r*.07,r*.07,n=6),CREAM) for a,b in((.32,.40),(.62,.05),(.30,-.30),(.05,.10),(-.1,.80))]
    elif kind=='rombo':
        for q,c in((1.,RED),(.76,CREAM),(.60,ORA),(.38,NAVY),(.18,YEL)): o.append((Polygon([(x-r*q,y),(x,y-r*q),(x+r*q,y),(x,y+r*q)]),c))
    elif kind=='vela':
        o+=[(Polygon([(x-r*.9,y-r*.35),(x+r*.9,y-r*.35),(x+r*.55,y-r*.72),(x-r*.62,y-r*.72)]),WINE),(Polygon([(x-r*.06,y-r*.25),(x-r*.06,y+r*.95),(x-r*.78,y-r*.25)]),ORA),(Polygon([(x+r*.06,y-r*.25),(x+r*.06,y+r*.80),(x+r*.72,y-r*.25)]),YEL)]
    return o
KINDS=('sol','ola','pez','flor','caracola','rama','gaviota','rombo','luna','vela')
def paint(m,face,f,art,base,flip,grid=(.34,.34)):
    """lay the pictures into the face polygon (u,v), map everything with f; base = [(polygon,colour)] that fills the rest"""
    used=[]; U=Polygon()
    for P,c in reversed(art):
        q=P.intersection(face).difference(U)
        if q.area>.0008: used.append((q,c)); U=U.union(P)
    for P,c in base:
        q=P.intersection(face).difference(U)
        if not q.is_empty: used.append((q,c))
    D={}
    for q,c in used: D.setdefault(c,[]).append(q)
    for c,L in D.items(): m.mapped(unary_union(L).buffer(0),f,'mosaic_white~'+(c if c!='W' else 'EFEBE2'),grid,flip=flip)
class Path:
    """smoothed centre line with position, seat-side normal and ground level by arc length"""
    def __init__(s,B,pts,side,step=.2):
        P=smooth_path(np.array(W(*pts)),step); P=np.column_stack([g1(P[:,0],1.2,mode='nearest'),g1(P[:,1],1.2,mode='nearest')]); s.p=P; s.s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(P,axis=0).T))]); s.L=s.s[-1]; d=np.gradient(P,axis=0); d/=np.hypot(*d.T)[:,None]; n=np.column_stack([-d[:,1],d[:,0]])*side; s.n=np.column_stack([g1(n[:,0],1.5,mode='nearest'),g1(n[:,1],1.5,mode='nearest')]); s.n/=np.hypot(*s.n.T)[:,None]; s.d=d; s.g=g1(B.gh(P[:,0],P[:,1]),3,mode='nearest'); s.side=side
    def pos(s,t): return np.column_stack([np.interp(t,s.s,s.p[:,0]),np.interp(t,s.s,s.p[:,1])])
    def nor(s,t): q=np.column_stack([np.interp(t,s.s,s.n[:,0]),np.interp(t,s.s,s.n[:,1])]); return q/np.hypot(*q.T)[:,None]
    def gy(s,t): return np.interp(t,s.s,s.g)
    def at(s,off): 
        def f(u,v): t=np.asarray(u,float); p=s.pos(t)+s.nor(t)*off; return np.column_stack([p[:,0],s.gy(t)+np.asarray(v,float),p[:,1]])
        return f
def lobes(L,seed,tall=()):
    """crest line of the wall: (start,width,height,skew) of every swell"""
    rs=np.random.RandomState(seed); o=[]; x=0.
    while x<L-.9:
        w=rs.uniform(1.75,3.2); w=L-x if L-x-w<1.3 else w; o.append([x,w,rs.uniform(1.12,1.42) if rs.rand()<.62 else rs.uniform(1.5,1.88),rs.uniform(.72,1.42)]); x+=w
    return o
def tilewall(B,pts,side,seed,verses=(),taper=(.55,.55),TH=.36,OW=-.26,SW=.44,seat=True):
    """broken-tile wall on the measured centre line (overall width .90 m incl. the bench on side `side`: +1 right of the path, -1 left)"""
    m=B.m; Q=Path(B,pts,side); L=Q.L; rs=np.random.RandomState(seed); LB=lobes(L,seed); HV=.93; flip=side>0
    def crest(t):
        t=np.asarray(t,float); h=np.full(t.shape,HV)
        for a,w,hh,sk in LB: q=np.clip((t-a)/w,0,1); h=np.maximum(h,HV+(hh-HV)*np.sin(PI*q**sk)**.85)
        e=np.clip(np.minimum((t+.02)/taper[0],(L+.02-t)/taper[1]),0,1)**.55; return .52+(h-.52)*e
    fi,fo=Q.at(OW+TH/2),Q.at(OW-TH/2); T_=np.linspace(0,L,int(L/.14)+1); C=crest(T_)
    art,hol,base,bbase=[],[],[],[]; k=rs.randint(10); V={}
    for j,vs in enumerate(verses): V[int((j+.5)*len(LB)/max(1,len(verses)))]=vs
    for i,(a,w,h,sk) in enumerate(LB):
        c=a+w*.5**(1/sk); bg=('W','W','W',CREAM,'W','W','W',CREAM,'W','W')[rs.randint(10)]; base.append((sbox(a-.01 if i else -1,-1,a+w if i<len(LB)-1 else L+1,4),bg)); bbase.append((base[-1][0],('W','W','W',CREAM)[i%4]))
        if i in V: continue
        if h>1.5 and rs.rand()<.62:                                           # window with a rayed or ringed border
            rx=rs.uniform(.15,.21); ry=rx*rs.uniform(1.15,1.5); y=h-.24-ry; W_=_el(c,y,rx,ry); hol.append(W_); b=(BLUE,ORA,NAVY,RED)[rs.randint(4)]
            for q in range(12): a_=q*PI/6; art.append((Polygon([(c+(rx+.08)*math.cos(a_-.2),y+(ry+.08)*math.sin(a_-.2)),(c+(rx+.21)*math.cos(a_),y+(ry+.21)*math.sin(a_)),(c+(rx+.08)*math.cos(a_+.2),y+(ry+.08)*math.sin(a_+.2))]),(YEL,ORA)[q%2]))
            art.append((_el(c,y,rx+.10,ry+.10),b)); art+=motif(KINDS[k%10],a+w*.22,.76,.21,rs)+motif(KINDS[(k+4)%10],a+w*.79,.76,.21,rs) if w>1.7 else []; k+=3
        else: r=min(w*.34,(h-.50)*.56); art+=motif(KINDS[k%10],c,.50+(h-.55)*.50,r,rs); k+=1; art+=[q for g_ in(.17,.83) for q in motif(KINDS[(k+(3 if g_<.5 else 6))%10],a+w*g_,.74,min(.20,w*.10),rs)] if w>1.5 else []
        if i: art.append((_el(a,.66,.085,.085,n=8),(YEL,RED,BLUE,GRN)[i%4]))
    if seed==3: art=[]; base=[(sbox(-1,-1,L+1,4),'4FA3CC')]; bbase=[(sbox(-1,-1,L+1,4),'W')]; hol=[]; art=[(Polygon([(c+.30*math.sin(q)*(1-.0*q),.46+.86*math.cos(q)**.8) for q in np.linspace(-PI/2+.01,PI/2-.01,15)]),'F07432') for c in np.arange(.75,L-.5,.98)]
    s_=0. if seed!=3 else L; j=rs.randint(4)
    while s_<L:                                                                # coloured swell along the seat
        w=rs.uniform(3.2,6.); t=np.linspace(s_,min(L,s_+w),int(w/.16)); art.insert(0,(Polygon([(s_,.2)]+[(q,.57+.055*math.sin(q*3.1+j)) for q in t]+[(t[-1],.2)]),(BLUE,ORA,GRN,RED,NAVY,YEL)[j%6])); j+=1; s_+=w
    top=[(t,c-.02) for t,c in zip(T_,C)]; HO=unary_union(hol) if hol else Polygon(); F0=Polygon([(0,.38 if seat else -.35),(L,.38 if seat else -.35)]+top[::-1]).buffer(0); F1=Polygon([(0,-.35),(L,-.35)]+top[::-1]).buffer(0)
    n0=len(m.parts)
    with m.nosolid():
        paint(m,F0.difference(HO),fi,art,base,flip); lo=Polygon([(0,-.35)]+[(t,.34+.05*math.sin(t*2.7+seed)) for t in T_]+[(L,-.35)]); m.mapped(F1.difference(HO).intersection(lo),fo,'mosaic_brown',(.34,.4),flip=not flip); paint(m,F1.difference(HO).difference(lo),fo,[],bbase,not flip)
        for w in hol:
            k0=len(m.parts); r=np.array(w.exterior.coords)[:-1]; A=fi(r[:,0],r[:,1]); A2=fo(r[:,0],r[:,1]); G=np.stack([np.concatenate([A,A[:1]]),np.concatenate([A2,A2[:1]])]); m.loft(G,'mosaic_white~'+(ORA,BLUE,YEL)[len(m.parts)%3],cu=True); g=m.parts[-1]; ce=A.mean(0)/2+A2.mean(0)/2
            if (g['n']*(ce-g['p'])).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        ph=np.linspace(0,PI,7); G=np.zeros((len(T_),7,3)); p,n=Q.pos(T_),Q.nor(T_); g_=Q.gy(T_)
        for q,f_ in enumerate(ph): o=OW+math.cos(f_)*(TH/2+.035); G[:,q]=np.column_stack([p[:,0]+n[:,0]*o,g_+C-.05+math.sin(f_)*.115,p[:,1]+n[:,1]*o])
        m.loft(G,'mosaic_white~EADFD0'); g=m.parts[-1]
        if g['n'][:,1].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        T2=np.linspace(0,L,int(L/.22)+1); p,n=Q.pos(T2),Q.nor(T2); g_=Q.gy(T2)
        if seat:
            pf=[(SW-.02,-.35),(SW-.02,.0),(SW,.34),(SW+.005,.385),(SW-.02,.425),(SW-.07,.44),(OW+TH/2-.02,.46)]; G=np.stack([np.column_stack([p[:,0]+n[:,0]*o,g_+y,p[:,1]+n[:,1]*o]) for o,y in pf],1); sg=[0]+sorted(rs.choice(np.arange(8,len(T2)-8,6),max(0,int(L/6)-1),replace=False).tolist() if len(T2)>30 else [])+[len(T2)-1]
            m.loft(G[:,:4],'mosaic_brown'); q=[m.parts[-1]]
            for i,(a,b) in enumerate(zip(sg[:-1],sg[1:])): m.loft(G[a:b+1,3:],('mosaic_white~F0E6D8','mosaic_white~E6D3C0','mosaic_sun','mosaic_white~F0E6D8','mosaic_field','mosaic_white~EBDDCB')[(i+seed)%6]); q.append(m.parts[-1])
            nn=np.array([Q.nor(np.array([L/2]))[0]]); 
            for i,g in enumerate(q):
                w_=Q.n[np.argmin(((g['p'][:,None,[0,2]]-Q.p[None,::3])**2).sum(2),1)*3]; 
                if ((g['n'][:,[0,2]]*w_).sum(1)+g['n'][:,1]).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        for t,sg_,k_ in((0.,-1,0),(L,1,-1)):                                    # closed ends (tiles)
            d=Q.d[k_]*sg_; o=Q.pos(np.array([t]))[0]; n_=Q.nor(np.array([t]))[0]; y=float(Q.gy(t)); h=float(crest(np.array([t]))[0]); prf=[(OW-TH/2,-.35),(OW+TH/2,-.35),(OW+TH/2,h),(OW-TH/2,h)] if not seat else [(OW-TH/2,-.35),(SW-.02,-.35),(SW,.36),(SW-.05,.44),(OW+TH/2,.46),(OW+TH/2,h),(OW,h+.05),(OW-TH/2,h)]; V_,I=tess(Polygon(prf)); P=np.column_stack([o[0]+n_[0]*V_[:,0],y+V_[:,1],o[1]+n_[1]*V_[:,0]]); e=np.cross(P[I[0][1]]-P[I[0][0]],P[I[0][2]]-P[I[0][0]]); I=I if e[0]*d[0]+e[2]*d[1]>0 else I[:,[0,2,1]]; m.add(P,np.tile([d[0],0,d[1]],(len(P),1)),np.column_stack([V_[:,0],-V_[:,1]]),I,'mosaic_brown')
        for i,vs in V.items():                                                  # verse: tile lettering that follows the wall
            a,w=LB[i][0],LB[i][1]; v=_A()[vs]; hh=min(.30,(w-.1)*v['h']/v['w']); ww=v['w']/v['h']*hh; t0=a+w/2-ww/2; u0,v0,u1,v1=v['uv']; f=Q.at(OW+TH/2+.007); U=np.linspace(0,1,26); G=np.stack([f(t0+U*ww,np.full(26,.64+hh*z)) for z in(0,1)]); rev=side>0; uv=np.zeros((2,26,2)); uv[...,0]=u0+(u1-u0)*(1-U if not rev else U); uv[0,:,1]=v1; uv[1,:,1]=v0; m.loft(G,'signs',uv=uv); g=m.parts[-1]; nn=Q.nor(np.array([a+w/2]))[0]
            if (g['n'][:,[0,2]]*nn).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
    # collision: wall as slabs, bench as a step
    t=np.linspace(0,L,int(L/.7)+2); c=crest(t); a,b=Q.at(OW+TH/2),Q.at(OW-TH/2); z=np.zeros(len(t)); PA=[b(t,z-.3),b(t,c),a(t,c),a(t,z+(.44 if seat else -.3))]+([Q.at(SW)(t,z+.44),Q.at(SW)(t,z-.3)] if seat else []); n=len(t); k=np.arange(n-1); P=np.concatenate(PA); I=[]
    for j in range(len(PA)-1): u=j*n; I+=[np.stack([k+u,k+1+u,k+1+u+n],1),np.stack([k+u,k+1+u+n,k+u+n],1)]
    I=np.concatenate(I); m.wtri(P,np.concatenate([I,I[:,[0,2,1]]]),'ceramic')
    for t0 in((0.,),(L,)): t0=np.array(t0); q=np.concatenate([b(t0,[-.3]),b(t0,crest(t0)),a(t0,crest(t0)),Q.at(SW if seat else OW+TH/2)(t0,[.44]),Q.at(SW if seat else OW+TH/2)(t0,[-.3])]); m.wtri(q,[(0,1,2),(0,2,3),(0,3,4),(0,2,1),(0,3,2),(0,4,3)],'ceramic')
    for t in np.arange(1.,L-.8,1.7) if seat else []: p=Q.pos(np.array([t]))[0]+Q.nor(np.array([t]))[0]*.18; n_=Q.nor(np.array([t]))[0]; B.np(f'banco{len(B.nav)}',p[0],float(Q.gy(t))+.44,p[1],'sit',yaw=math.atan2(n_[0],n_[1]))
    for t in np.arange(1.6,L-1,4.4): p=Q.pos(np.array([t]))[0]+Q.nor(np.array([t]))[0]*1.25; n_=-Q.nor(np.array([t]))[0]; B.light(p[0],float(Q.gy(t))+.10,p[1],380,(1,.80,.55),5,'spot',dir=[round(float(n_[0]),3),.45,round(float(n_[1]),3)],cone=105,note='wall washer in the paving')
    return Q
def _A(): from parts import _atlas; return _atlas()
def swell(m,pts,th,wd,z0,z1,seed,mat,twist=0.,N=110,K=36):
    """one terracotta wave: ribbed body along a spine in the XY plane that drifts from z0 to z1"""
    c=smooth_path(np.array(pts,float),.04); s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(c,axis=0).T))]); t=np.linspace(0,1,N); X,Y=np.interp(t*s[-1],s,c[:,0]),np.interp(t*s[-1],s,c[:,1]); X,Y=g1(X,2,mode='nearest'),g1(Y,2,mode='nearest'); Z=z0+(z1-z0)*(3*t**2-2*t**3); C_=np.column_stack([X,Y,Z]); d=np.gradient(C_,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); sd=np.cross(d,[0,0,1.]); sd/=np.linalg.norm(sd,axis=1,keepdims=True); up=np.cross(sd,d); T1=np.interp(t,*zip(*th)); W1=np.interp(t,*zip(*wd)); a=np.linspace(0,2*PI,K+1); ca,sa=np.cos(a),np.sin(a); sx=np.sign(ca)*np.abs(ca)**.62; sy=np.sign(sa)*np.abs(sa)**.85; G=np.zeros((N,K+1,3))
    for i in range(N): rb=1+.12*np.cos(sy*PI*4.+t[i]*2.4)*np.abs(ca)**.5*(1-.4*t[i]); G[i]=C_[i]+sd[i]*(T1[i]*sx*rb)[:,None]+up[i]*(W1[i]*sy)[:,None]
    m.loft(G,mat,cu=True,c=lambda p:(.84+.24*kit.noise(p,1.5,seed,3)[:,None])*np.array([1.,.965,.93])); g=m.parts[-1]; o=g['p'].reshape(N,K+1,3); cc=o.mean(1,keepdims=True)
    if (g['n'].reshape(N,K+1,3)*(o-cc)).sum(2).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
    for ring,dd in((G[0],-d[0]),(G[-1],d[-1])): V=np.concatenate([[ring.mean(0)+dd*.05],ring]); I=np.array([(0,i,i+1) for i in range(1,K+1)]); nn=np.cross(V[I[3][1]]-V[0],V[I[3][2]]-V[0]); I=I if np.dot(nn,dd)>0 else I[:,[0,2,1]]; m.add(V,np.tile(dd,(len(V),1)),V[:,:2],I,mat)
def marea(m,y):
    """'Marea', original: two breaking waves of terracotta that run into each other, 8.9 m long, 2.6 m high like the real group, in its direction"""
    kx,ky_=1.02,.78; A=[(-4.15,.30),(-3.1,.30),(-1.9,.44),(-.7,.92),(.35,1.78),(1.35,2.62),(2.5,2.98),(3.55,2.78),(4.12,2.12),(3.92,1.45),(3.30,1.20),(2.78,1.50),(2.86,1.98),(3.24,2.08)]; th=[(0,.10),(.08,.28),(.30,.36),(.55,.27),(.80,.17),(1,.05)]; wd=[(0,.30),(.10,.62),(.32,.66),(.55,.50),(.78,.36),(1,.08)]
    A=[(x*kx,h*ky_) for x,h in A]; th=[(t,q*.86) for t,q in th]; wd=[(t,q*.95) for t,q in wd]
    with m.nosolid():
        swell(m,A,th,wd,-.55,.45,3,'plaster_worn~D2946E'); swell(m,[(-x,h*.86+.02) for x,h in A],th,wd,.58,-.42,8,'plaster_worn~DAA07A')
    for x0,x1,h in((-4.3,-1.6,.6),(-1.6,1.6,1.4),(1.6,4.3,2.3)): m.wbox(x0,x1,y*0,h,-.9,.9,'ceramic')
def umbrella():
    """café parasol 2.1 m with white and blue rings"""
    s=Mesh('sombrilla'); n=8; r=[.0,.16,.30,.44,.58,.72,.86,1.0]; yy=lambda q:2.42-.34*q-.06*q*q
    with s.nosolid():
        for k in range(7):
            for e in(0,1):
                P=[]; 
                for i in range(n): a0,a1=i*2*PI/n,(i+1)*2*PI/n; P.append([(r[k+1]*1.06*math.sin(a0),yy(r[k+1])-.012*e,r[k+1]*1.06*math.cos(a0)),(r[k+1]*1.06*math.sin(a1),yy(r[k+1])-.012*e,r[k+1]*1.06*math.cos(a1)),(r[k]*1.06*math.sin(a1),yy(r[k])-.012*e,r[k]*1.06*math.cos(a1)),(r[k]*1.06*math.sin(a0),yy(r[k])-.012*e,r[k]*1.06*math.cos(a0))])
                for q in P: s.quad(*(q if not e else [q[1],q[0],q[3],q[2]]),'fabric~F1F1EE' if k%2 else 'fabric~3C4F8A')
        for i in range(n): a0,a1=i*2*PI/n,(i+1)*2*PI/n; q=[(1.06*math.sin(a0),yy(1)-.15,1.06*math.cos(a0)),(1.06*math.sin(a1),yy(1)-.15,1.06*math.cos(a1)),(1.06*math.sin(a1),yy(1),1.06*math.cos(a1)),(1.06*math.sin(a0),yy(1),1.06*math.cos(a0))]; s.quad(*q,'fabric~F1F1EE'); s.quad(q[1],q[0],q[3],q[2],'fabric~F1F1EE')
        s.cyl(0,0,.028,0,2.46,'wood_oak~A9825A',n=8); s.cyl(0,0,.22,0,.07,'concrete_worn',n=12)
        for i in range(n):
            with s.lod(NEAR): a=i*2*PI/n; s.tube([(0,1.98,0),(.62*math.sin(a),yy(.6)-.03,.62*math.cos(a))],.007,'plastic_white',n=4)
    return s
def close_bank(m, outside):
    """Join the hand-built bank to the steeper ground mesh underneath it.

    Use the tessellated perimeter of the lawn so even bends between survey
    points share their top vertices exactly. Only the seaward rim needs
    backing; the paths and steps on the park side must stay open.
    """
    part=m.parts[-1]
    p,tri=part['p'],part['i']
    a,b=tri.ravel(),np.roll(tri,-1,axis=1).ravel()
    edge=shapely.distance(outside.boundary,shapely.points(p[:,[0,2]])) < 1e-6
    keep=edge[a]&edge[b]
    a,b=p[a[keep]],p[b[keep]]
    mid=(a+b)/2
    valid=shapely.distance(outside.boundary,shapely.points(mid[:,[0,2]])) < 1e-6
    # Extra overlap below the cliff absorbs height differences between the
    # 2 m elevation grid and the triangulated cut. No horizontal cap.
    down=np.array([0,6.,0])
    for u,v in zip(a[valid],b[valid]):
        if np.linalg.norm(v-u)<.001: continue
        m.quad(u-down,v-down,v,u,'w:cliff_dirt~987E62',uo=u[0]+u[2],vo=u[1])

def build():
    B=LM('parque_marea',y0=S0); m=B.m; G0=B.gh; st=B.site; bx=(-862,540,-798,648)
    P=lambda **k:[p for p,_ in official('tg_area_rec',bx,st,cod_catastral=os.environ['GARUA_PARK_SOURCE'],**k)]
    PISO=max(P(tipo_uso='PISO'),key=lambda g:g.area); J=sorted(P(tipo_uso='JARDIN'),key=lambda g:-g.area); LE,LN,_sh,MED,LC=J[:5]; Ebox=sbox(-70,-90,-801.5-OX,40)
    disc=Point(0,0).buffer(RK,48); ST_f,ST_t=W((-831.4,615.0),(-827.9,612.15)); u=np.subtract(ST_t,ST_f); LS=np.hypot(*u); u/=LS; v=np.array([-u[1],u[0]]); ST=Polygon([tuple(np.add(a,v*b)) for a,b in((ST_f,.68),(ST_t,.68),(ST_t,-.68),(ST_f,-.68))])
    PL=WP((-829.21,614.36),(-827.93,615.64),(-829.86,617.29),(-830.93,616.0)); BLK=WP((-830.93,616.0),(-827.44,612.64),(-826.12,614.04),(-829.86,617.29)); BSE=WP((-832.0,625.4),(-829.3,627.65),(-830.5,629.0),(-831.7,631.7),(-833.5,633.65),(-834.7,633.8),(-837.25,630.65))
    RN=WP((-844.15,614.0),(-841.3,617.15),(-847.0,623.45),(-849.85,623.45),(-851.2,621.95)); RS=WP((-835.4,622.45),(-832.0,625.4),(-834.1,627.5),(-837.25,630.65),(-841.3,629.0)); RECT=WP((-841.07,617.07),(-835.29,622.29),(-841.29,629.0),(-846.93,623.5)); STRIP=WP((-845.95,612.5),(-844.15,614.0),(-851.2,621.8),(-851.8,620.75),(-851.2,619.25),(-848.8,616.4)); PSW=WP((-849.85,623.45),(-847.0,623.45),(-846.93,623.5),(-841.29,629.0),(-842.8,633.55),(-851.65,625.35),(-851.0,624.3))
    NEP=WP((-830.3,607.65),(-812.8,588.0),(-810,586),(-808,590),(-811.0,590.6),(-827.8,609.8),(-828.6,610.6),(-831.2,608.2)).difference(disc); LES=LE.intersection(WP((-824.05,618.2),(-819.5,618.6),(-812,621),(-805,625.5),(-801.5,629),(-801.5,640),(-830,640),(-830,618.2)))
    KI=next(p for p,_ in official('tg_construccion',(-848,556,-843.6,560.3),st)); CB=WP((-847.1,545.4),(-842.7,550.25),(-845.4,552.6),(-849.7,547.8))
    pave=PISO.intersection(Ebox).difference(NEP).buffer(0); pave=max(polys(pave),key=lambda g:g.area)
    # ================================================================ curved steps of the north square
    L1=smooth_path(np.array(W((-841.8,558.2),(-841.75,559.5),(-841.4,561.5),(-840.5,563.4),(-839.0,564.5),(-837.0,566.25),(-835.75,568.0))),.3); L5=smooth_path(np.array(W((-838.5,558.05),(-838.25,559.25),(-837.0,561.0),(-835.25,562.75),(-834.0,564.25),(-833.3,565.4))),.3); rsz=lambda q,n=26:(lambda s:np.column_stack([np.interp(np.linspace(0,s[-1],n),s,q[:,k]) for k in(0,1)]))(np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))])); L1,L5=rsz(L1),rsz(L5); NE_=np.array(W((-841.8,558.2),(-840.95,558.2),(-840.1,558.2),(-839.4,558.1),(-838.5,558.05))); SE_=np.array(W((-835.75,568.0),(-835.0,567.4),(-834.25,567.0),(-833.75,566.6),(-833.3,565.4))); LK=[]
    for k in range(5):
        q=L1*(1-k/4)+L5*(k/4); w=np.linspace(0,1,26)[:,None]; q=q+(NE_[k]-q[0])*(1-w)+(SE_[k]-q[-1])*w; LK.append(q)
    TR=[Polygon(np.concatenate([LK[k],LK[k+1][::-1]])).buffer(0) for k in range(4)]; YN=2.75; HN=.155; pw=np.array(W((-836.9,556.0),(-829.95,565.9))); RAMP=WP((-842.0,556.7),(-836.85,555.95),(-836.75,556.25),(-838.4,558.12),(-841.95,558.25)).intersection(pave); SLAB=Polygon(np.concatenate([LK[4],W((-835.0,569.1),(-829.95,565.9),(-836.75,556.25),(-838.4,558.1))])).buffer(0).intersection(pave).difference(unary_union(TR)); SQ=unary_union(TR+[SLAB,RAMP])
    # ================================================================ relief: levels inside, terrain outside
    T_s=[sec(R[k],R[k+1] if k<6 else RK+.02,TW[k],TE[k]) for k in range(7)]; WST=sec(8.22,10.64,-46.2,-39.6); U=unary_union([pave,LN,LC,MED.intersection(Ebox),LES,BSE,RECT,STRIP,RN,RS,CB.buffer(.02)]).buffer(.02).buffer(-.02); U=max(polys(U),key=lambda g:g.area); U=Polygon(U.exterior)
    lev=lambda x,z:np.where((np.asarray(z)<3.72)&(np.asarray(x)<-4.),YE(np.asarray(z)),YS(np.asarray(x))); ypath=lambda x:np.interp(np.asarray(x)+OX,[-822,-801.5],[1.30,float(G0(np.array([-801.5-OX]),np.array([632-OZ]))[0])])
    # The terrain tiles already have this polygon cut out of them. Recomputing
    # it with bank() on the post-cut elevation grid moves the rim by up to 1.7 m.
    ground_cut=Polygon(B.l(json.loads(pathlib.Path(__file__).with_name('marea_bank.json').read_text())))
    # south-east side: the height grid keeps a rounded hump in front of the rail; the bank falls away right behind it (photograph 89543280, aerial 2022), so the cut reaches 11 m further down the slope there
    ground_cut=max(polys(ground_cut.union(LineString([(2.6,26.6),(9.,21.8),(16.,16.6),(22.,15.8)]).buffer(11.5,quad_segs=6).difference(pave.buffer(.05)).intersection(Polygon([(-1.8,25.2),(3.,26.1),(16.,16.4),(22.,15.6),(40.,17.),(40.,45.),(-1.8,45.)])))),key=lambda q:q.area); ground_cut=Polygon(ground_cut.exterior).simplify(.05)
    D=ground_cut.buffer(.04,join_style='mitre')
    WS=Polygon(W((-844.0,574.9))+[tuple(q) for q in np.array(W(*WALL1))[2:]]+W((-851.65,625.4),(-842.8,633.55))+[tuple(q) for q in np.array(W(*WALL2))]+W((-821.4,635.1))+W(*CE)[::-1][4:-5]).buffer(0).intersection(pave)          # strip between walls and cliff
    esp=pave.intersection(unary_union([sbox(-60,-90,-10.15,-6.6),sbox(-60,-90,40,-13.8),sbox(-60,-90,-11.9,4.2)])).difference(unary_union([SQ,disc]))
    ter=pave.intersection(sbox(-4.6,4.8,-822-OX,30)).difference(unary_union([disc.intersection(sbox(-20,-20,20,5.6)),RS,RECT,BSE,PSW,RN])); land=pave.intersection(sec(10.66,16,118,133)); pth=pave.intersection(sbox(-822-OX,8,40,30))
    fixed=[(esp,lambda x,z:YE(z)),(ter,lambda x,z:YS(x)),(land,lambda x,z:YS(x)),(pth,lambda x,z:ypath(x)),(Point(0,0).buffer(8.3),0.),(RN,0.),(RS,0.),(PSW.buffer(-1.),.05)]+[(T_s[k],H*(k+1)) for k in range(7)]+[(unary_union([ST,BLK]),RG),(RAMP,lambda x,z:np.interp(x+OX,[-841.8,-836.9],[YN,3.65]))]+[(TR[k],YN+HN*(k+1)) for k in range(4)]+[(LineString(LK[4]+np.array([.35,-.2])).buffer(.3),YN+5*HN),(CB,2.85)]
    rail=LineString([(3.3,26.9),(9.6,22.3),(16.2,17.6),(21.,16.6)]).buffer(.35).difference(pave.buffer(.3)); fixed.append((rail,lambda x,z:np.interp(np.asarray(x),[3.3,8.,16.,21.],[-.75,-.2,.75,.8])))
    f=field(D,G0,fixed,.5); B.gh=lambda x,z:(lambda x,z:np.where(shapely.contains_xy(D,x,z),f(x,z),G0(x,z)))(np.asarray(x,float),np.asarray(z,float)); gs=lambda x,z:float(B.gh(np.array([x]),np.array([z]))[0]); B.cut(ground_cut); UU=unary_union
    # ================================================================ lawns, banks
    outside=D.buffer(.45); skirt=outside.difference(UU([U])); edge=D.exterior
    def yb(x,z): d=shapely.distance(edge,shapely.points(np.column_stack([np.ravel(x),np.ravel(z)]))).reshape(np.shape(x)); o=~shapely.contains_xy(D,x,z); return np.where(o,G0(x,z)-.10-.5*d,f(x,z)-.06*np.clip(1-d/.6,0,1))
    skirt=skirt.intersection(LineString(W(*CE)).buffer(24.)); wv=lambda P:P.buffer(0)
    bare=unary_union([sbox(-60,-41.,-8.,4.),Polygon([(-9,4),(-9,40),(1.5,40),(-1.5,25)])])                      # bare soil west and at the south-west corner, green ground cover elsewhere (aerial 2022)
    with m.solid('dirt'):
        for P_,mt in((wv(skirt.intersection(bare)),'w:grass_wild~7C7359'),(wv(skirt.difference(bare)),'w:grass_wild~66783A')): m.floor(P_,yb,mt,grid=1.4,c=lambda p:np.clip((.70+.62*kit.noise(p[:,[0,2]],2.6,4,4))[:,None]*np.array([1.,.98,.92]),0,1))
    with m.solid('dirt'): close_bank(m,outside)
    with m.solid('grass'):
        m.floor(LN.buffer(.03),lambda x,z:f(x,z)+.07,'w:grass_lawn~64803F',grid=1.1,c=lambda p:np.clip(1.02-.55*np.clip((kit.noise(p[:,[0,2]],5.5,9,3)-.56)*4,0,1),0,1)[:,None]*np.ones(3)); m.floor(LES,lambda x,z:f(x,z)+.06,'w:grass_dry~7F8557',grid=1.); [m.floor(q,lambda x,z:f(x,z)+.07,'w:grass_lawn~5C7A42',grid=.9) for q in(LC.difference(CB.buffer(.05)),STRIP)]; m.floor(BSE,lambda x,z:f(x,z)+.05,'w:grass_dry~777A55',grid=1.)
    # white kerbs of the lawns towards paving
    pav2=pave.buffer(.12)
    for L_,w_ in((LN,.17),(LC,.15),(LES,.15),(STRIP,.15),(BSE,.15)):
        for q in lines(shapely.line_merge(L_.exterior.intersection(pav2.difference(disc.buffer(-.1).intersection(UU(T_s)).buffer(-.2)).difference(sbox(-20,-90,40,-64.) if L_ is LN else Polygon())))):
            if q.length<.5: continue
            c=np.asarray(shapely.segmentize(q.simplify(.03),1.).coords); hh=.11
            with m.nosolid(): m.sweep([(-w_/2,-.25),(-w_/2,hh-.015),(-w_/2+.015,hh),(w_/2-.015,hh),(w_/2,hh-.015),(w_/2,-.25)][::-1],np.column_stack([c[:,0],f(c[:,0],c[:,1]),c[:,1]]),KERB,smooth=20)
    # ================================================================ paving
    used=UU([disc.intersection(UU(T_s+[Point(0,0).buffer(8.32,48),WST,ST,BLK])),RN,RS,RECT,STRIP,PSW,SQ,BSE]); rest=pave.difference(used).buffer(-.003).buffer(.003); band=LN.exterior.intersection(sbox(-60,-52,-3.2,-6.)).buffer(1.15).intersection(rest).difference(WS); nsq=rest.intersection(WP((-862,540),(-835,540),(-835,557.5),(-841.9,558.3),(-841.4,561.5),(-837.0,566.3),(-835.6,569.5),(-840.5,574.3),(-847.5,575.6),(-862,575.6))); south=rest.intersection(sbox(-6.6,5.,60,40)).difference(WS); main=rest.difference(UU([band,nsq,south,WS]))
    g_=lambda o=0.:(lambda x,z:f(x,z)+o); wear=lambda a,b,sd,sc=3.:(lambda p:(a+b*kit.noise(p[:,[0,2]],sc,sd,4))[:,None]*np.ones(3))
    with m.solid('stone'):
        m.floor(main,g_(),CONC,grid=1.1,c=wear(.84,.18,2)); m.floor(band,g_(),BAND,grid=1.,c=wear(.86,.16,3)); m.floor(nsq,g_(),NP,grid=1.6,uvrot=.72,c=wear(.80,.22,5)); m.floor(south,g_(),TER,grid=1.1,c=wear(.82,.20,6)); m.floor(WS,g_(-.01),DUST,grid=1.,c=wear(.66,.42,7,1.8)); m.floor(Point(0,0).buffer(8.32,48).difference(UU([WST,ST,BLK,RN,RS])),0.,STAGE,grid=.7,uvrot=PI/4,c=lambda p:(.80+.24*kit.noise(p[:,[0,2]],2.4,8,4))[:,None]*(1-np.clip((kit.noise(p[:,[0,2]],3.1,21,4)-.5)*2.6,0,.55)[:,None]*np.array([.0,.26,.42]))); m.floor(UU([RN]),0.,WHC,grid=1.5,uvrot=.84,c=wear(.80,.22,9,1.6)); m.floor(RS.difference(UU([ST,BLK])),0.,WHC,grid=1.5,uvrot=.84,c=wear(.76,.24,10,1.4)); m.floor(PSW,g_(),PLZ,grid=1.2,uvrot=.80,c=wear(.84,.18,11))
        m.floor(SLAB,g_(),'concrete_smooth~B3B0A8',grid=1.2,c=wear(.86,.15,12)); m.floor(RAMP,g_(),'concrete_smooth~B3ACA6',grid=1.); [m.floor(TR[k],YN+HN*(k+1),'pavers~B5ABA6',uvrot=.7) for k in range(4)]
    with m.nosolid(),m.lod(MID):                                                # joints: large panels of the stage, slabs of white concrete, esplanade
        J_=[]
        for k in np.arange(-3,4)*2.55: J_+=[LineString([(k-12,k+12-.6),(k+12,k-12-.6)]),LineString([(k-12,k-12+.9),(k+12,k+12+.9)])]
        def joint(P,L,y,w=.012,col='5E5852'): q=UU([l.intersection(P) for l in L]).buffer(w/2,cap_style=2); m.floor(q,y,'plaster_hole',c=np.array(mats.hexlin(col))/.021 if False else (1,1,1),solid=False,grid=1.2)
        joint(Point(0,0).buffer(8.25).difference(UU([WST,ST,BLK])),J_,.003); C2=np.array(W((-845.6,619.0)))[0]; dr=np.array([.671,-.741]); nr=np.array([.741,.671]); J2=[LineString([tuple(C2+dr*q-nr*9),tuple(C2+dr*q+nr*20)]) for q in np.arange(-6,7)*1.55]+[LineString([tuple(C2-dr*14+nr*q),tuple(C2+dr*14+nr*q)]) for q in(-.05,9.3)]; joint(RN.buffer(-.03),J2,.0035); joint(RS.buffer(-.03),J2,.0075)
        J3=[]
        q=np.asarray(LN.exterior.coords); lp=Path(B,[tuple(np.add(a,(OX,OZ))) for a in smooth_path(np.array(W((-835.6,570.5),(-836.6,575.5),(-840.3,578.6),(-842.6,583.8),(-843.6,589.),(-845.6,594.),(-847.6,599.),(-849.8,605.5),(-849.1,611.))),.5)],-1)
        for t in np.arange(1.,lp.L,2.9): a=lp.pos(np.array([t]))[0]; n_=lp.nor(np.array([t]))[0]; J3.append(LineString([tuple(a-n_*13),tuple(a+n_*4)]))
        joint(main.buffer(-.02),J3,g_(.004)); joint(UU([band.boundary.intersection(main.buffer(.02))]).buffer(.02),[LineString(lp.pos(np.linspace(0,lp.L,60)))],g_(.004)) if False else None
        for k in np.arange(0,24,2.2): J3=[LineString(W((-845+k*.0+k*.6,632-k*0-12),(-845+k*.6+k,656)))]
    q=WP((-821.65,632.0),(-821.15,631.95),(-820.65,634.95),(-821.15,635.05)); m.floor(q,g_(.006),'pavers~D3B5AC',solid=False)
    # ================================================================ terraces: river-stone risers, paved treads with a dark edge slab
    CUT=UU([ST.buffer(.01),BLK.buffer(.01),BSE]); m._solid='stone'
    for k in range(7):
        r0=R[k]; r1=R[k+1] if k<6 else RK-.30; y1=H*(k+1); t0,t1=TW[k],TE[k]
        for q in lines(LineString(arc(r0,t0,t1,2.4)).difference(CUT)):
            c=np.asarray(q.coords); 
            if q.length>.2: strip(m,c,y1-H-.02,y1-.045,STONE,toward=(0,0),uo=k*1.37,vo=k*.41); e=c*(1-.02/r0); m._solid=None; strip(m,e,y1-.05,y1,EDGE,toward=(0,0)); m._solid='stone'
        polar(m,sec(r0-.02,r0+.085,t0,t1).difference(CUT),y1+.001,EDGE,r0,solid=True,grid=1.)
        polar(m,sec(r0+.075,r1+.02,t0,t1).difference(CUT),y1,TREAD if k<6 else 'pavers~C0AC9E',(r0+r1)/2,solid=True,grid=1.1,uo=k*.7,c=(1.,.95,.92) if k<2 else (.95,.95,.96) if k%2 else None)
        for t,s_ in((t0,-1),(t1,1)):                                            # open ends of the terraces
            a,b=pt(r0-.02,t),pt(r1,t); yb_=min(gs(*np.add(a,np.multiply(pt(1,t+90*s_),.4))),y1)-.25
            if CUT.contains(Point(np.add(a,b)/2)): continue
            o=[(a[0],yb_,a[1]),(b[0],yb_,b[1]),(b[0],y1,b[1]),(a[0],y1,a[1])]; m.quad(*(o if s_>0 else [o[1],o[0],o[3],o[2]]),STONE)
    for t0,t1 in((TW[6],32.9),(46.,TE[6])):                                     # wide pale kerb around the ring
        P3=np.array([(x,RG,z) for x,z in arc(RK-.15,t0,t1,2.4)]); m.sweep([(-.15,-.4),(-.15,.10),(-.13,.12),(.13,.12),(.15,.10),(.15,-.4)][::-1],P3,'concrete_smooth~D9D2C4',smooth=20,caps=True)
    for j in range(10):                                                         # small flight at the west end, half steps
        a,b=8.22+j*(10.64-8.22)/10,8.22+(j+1)*(10.64-8.22)/10; m.extrude(sec(a,b,-46.2,-39.6),-.1,.4*H*(j+1),'concrete_smooth~C6BBAE',solid=False,bevel=.008)
    p=[pt(8.0,-46.2),pt(8.0,-39.6),pt(10.64,-39.6),pt(10.64,-46.2)]; m.wtri([(p[0][0],0,p[0][1]),(p[1][0],0,p[1][1]),(p[2][0],4*H,p[2][1]),(p[3][0],4*H,p[3][1])],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # ================================================================ side flight, planter with mosaic front
    flight(m,ST_f,ST_t,1.36,0.,RG,'concrete_smooth~CFCAC0',n=18)
    a,b=np.subtract(ST_f,v*.62)-u*.1,np.subtract(ST_t,v*.62)
    with m.face(tuple(b),tuple(a),0.): LL=float(np.hypot(*(b-a))); m.prism([(0,2.85),(0,3.35),(LL-.02,.16),(LL-.02,-.1)],-.07,.07,KERB)
    c=np.array(shapely.get_coordinates(orient(BLK,-1.).exterior))[:-1]; top=3.05
    for k in range(4):
        p,q=c[k],c[(k+1)%4]; LL=float(np.hypot(*(q-p))); mid=(p+q)/2; out=np.array([-(q-p)[1],(q-p)[0]])/LL
        if BLK.contains(Point(*(mid+out*.1))): p,q=q,p; out=-out
        with m.face(tuple(p),tuple(q),0.):
            F=Polygon([(0,-.1),(LL,-.1),(LL,top-.20),(0,top-.20)]); s2=np.random.RandomState(5+k); sw=out[0]<0 and out[1]>0
            if sw: art=[(Polygon([(0,.1)]+[(x,.42+.09*math.sin(x*5)) for x in np.linspace(0,LL,14)]+[(LL,.1)]),BLUE),(Polygon([(0,1.62)]+[(x,1.62+.07*math.sin(x*7+1)) for x in np.linspace(0,LL,14)]+[(LL,2.2),(0,2.2)]),YEL),(Polygon([(0,1.80)]+[(x,1.80+.05*math.sin(x*8)) for x in np.linspace(0,LL,14)]+[(LL,2.2),(0,2.2)]),ORA)]+motif('sol',LL*.5,1.03,.50,s2)+motif('pez',LL*.30,.30,.17,s2)+motif('pez',LL*.74,.22,.15,s2)
            else: art=motif(('ola','caracola','rama','vela')[k],LL*.5,1.2,min(.42,LL*.3),s2)
            paint(m,F,lambda x,y:np.column_stack([x,y,np.zeros(len(np.atleast_1d(x)))]),art,[(sbox(-1,-1,9,4),'W')],False,grid=(2.,2.)); m.panel((0,top-.20,LL,top-.06),'tile_blue~2F4FA0',.004); m.box(-.02,LL+.02,top-.06,top+.02,-.14,.03,KERB,bevel=.01); m.wtri([(0,-.1,0),(LL,-.1,0),(LL,top,0),(0,top,0)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'ceramic')
    SLW=BLK.difference(PL.buffer(.05)); m.floor(SLW.buffer(-.02),3.22,WHC,c=(.98,.98,.97)); q=PL.buffer(-.13); keep=B.gh; B.gh=lambda x,z:np.full(np.shape(x),top-.05); bed(B,q,'7C3340',cut=False,seed=2,dens=1.6); B.gh=keep
    h_=WP((-828.42,613.62),(-827.94,613.14),(-827.46,613.58),(-827.94,614.06)); m.floor(h_,3.232,'metal_plate#lgrey',solid=False)
    # ================================================================ black-tiled basin, plinth and 'Marea'
    C0=np.array(RECT.centroid.coords[0]); yaw=math.atan2(.667,-.745); BT='tile_black'
    with m.at(C0[0],0,C0[1],yaw=yaw):
        hx,z1,z0=1.94,4.43,-1.60; wt=.30; rt=.95; XX={-1:3.58,1:4.22}; ZB=-3.95
        for s_ in(-1,1):                                                        # sloping lawns beside the basin, black kerb slabs at their edges
            X=XX[s_]
            m.quad(*((s_*hx,.44,z1-.05),(s_*X,.12,z1-.05),(s_*X,.12,ZB+.07),(s_*hx,.44,ZB+.07))[::(1 if s_>0 else -1)],'w:grass_lawn~5F7D3A',nu=3,nv=6,solid='grass')
            m.prism([(s_*hx,-.1),(s_*X,-.1),(s_*X,.15),(s_*hx,.50)] if s_>0 else [(s_*X,-.1),(s_*hx,-.1),(s_*hx,.50),(s_*X,.15)],z1-.12,z1,BT); m.box(min(s_*X,s_*(X-.14)),max(s_*X,s_*(X-.14)),-.1,.15,ZB,z1,KERB,bevel=.01)
            for z in np.arange(z1-1.,z0-.2,-.32):                                # lattice stones along the basin
                with m.lod(NEAR),m.nosolid(): m.box(min(s_*(hx+.05),s_*(hx+.55)),max(s_*(hx+.05),s_*(hx+.55)),.36,.445,z-.03,z+.03,KERB)
        m.floor((-hx,ZB+.07,hx,z0),lambda x,z:.44+0*x,'w:grass_lawn~5F7D3A',grid=1.2,solid='grass'); m.box(-XX[-1],XX[1],-.1,.15,ZB,ZB+.14,KERB,bevel=.01)
        for a0,a1,b0,b1 in((-hx,hx,z1-wt,z1),(-hx,hx,z0,z0+wt),(-hx,-hx+wt,z0+wt,z1-wt),(hx-wt,hx,z0+wt,z1-wt)): m.box(a0,a1,-.1,rt,b0,b1,BT)
        m.floor((-hx+wt,z0+wt,hx-wt,z1-wt),.42,BT)
        with m.nosolid(): m.floor((-hx+wt,z0+wt,hx-wt,z1-wt),.80,'water_clear',grid=.8); m.cyl(0,2.9,.05,.42,.86,'steel_dark',n=8)
        B_=.72; m.box(-B_,B_,.3,2.95,-B_,B_,BT)
        for q in range(4):                                                      # flared neck
            with m.at(yaw=q*PI/2): m.quad((-B_,2.95,B_),(B_,2.95,B_),(B_+.07,3.30,B_+.07),(-B_-.07,3.30,B_+.07),BT)
        for x0,x1 in((-1.62,-.62),(-.56,-.02),(.04,.56),(.62,1.66)):                  # four tablets of broken gold tiles at the front (photo Dec 2022); their verses are not copied
            m.box(x0,x1,.30,.86,z1,z1+.035,'mosaic_white~D9A25E'); 
            with m.nosolid(),m.lod(NEAR):
                for q in range(4):
                    y_=.77-.12*q; w_=(x1-x0)*(.42-.05*((q*3+int(x0*10))%3)); 
                    for u_ in np.arange((x0+x1)/2-w_,(x0+x1)/2+w_-.05,.075): m.box(u_,u_+.045,y_-.03,y_+.03,z1+.035,z1+.039,'mosaic_white~4A3020',skip='z')
        for y0_,y1_ in((1.55,2.10),(2.22,2.78)): m.box(-.33,.33,y0_,y1_,B_,B_+.025,'marble_white',bevel=.004)
        RL_='metal_paint~7E3526'                                                 # brown-red steel rail round the beds: two bars
        XA,XB=-XX[-1]+.02,XX[1]-.02; rp=[(-hx-.02,z1+.10),(XA,z1+.10),(XA,ZB+.06),(XB,ZB+.06),(XB,z1+.10),(hx+.02,z1+.10)]; rq=shapely.get_coordinates(shapely.segmentize(LineString(rp),1.75))
        for h_ in(.52,.92): m.tube([(x,h_,z) for x,z in rp],.028,RL_,n=4,solid=False)
        for x,z in rq: m.box(x-.025,x+.025,-.1,.92,z-.025,z+.025,RL_,solid=False)
        for (xa,za_),(xb,zb_) in zip(rp[:-1],rp[1:]): m.wbox(min(xa,xb)-.03,max(xa,xb)+.03,0,.95,min(za_,zb_)-.03,max(za_,zb_)+.03,'metal')
        # inscription desk at the back: two black cheeks and an inclined bronze plate
        for s_ in(-1,1): m.prism([(-.02,-.1),(1.75,-.1),(1.75,.12),(-.02,.98)] if False else [(0,-.1),(1.7,-.1),(1.7,.12),(0,.95)],s_*1.05-.10,s_*1.05+.10,BT) if False else None
        with m.at(0,0,-3.45,yaw=PI): m.box(-.42,.42,-.1,1.02,0,.40,BT); m.prism([(-1.25,-.1),(-1.0,-.1),(-1.0,.9),(-1.25,.9)],0,.1,BT) if False else None; m.box(-.38,.38,.52,.92,.395,.422,'bronze',bevel=.008); text3d(m,'PARQUE DEL AMOR','DMSerifText',0,.72,.12,.008,'brass',z=.422,track=.06,maxw=.68); text3d(m,'14 de febrero de 1993','DMSerifText',0,.60,.036,.006,'brass',z=.422,track=.04)
        for s_,z,w in((-1,-3.0,2.0),(1,-3.0,2.0)): B_l=None
    m.floor(RECT.buffer(.06),-.004,PLZ,grid=1.2,solid='stone')                    # paving round the bed, whose outline is a little smaller than the plot of the survey
    # slab of black tiles and the group on it: both lie north-south, across the basin (aerial photo 2022, 5 cm; ends checked on the photo of Dec 2022)
    SLB=Polygon([(-3.76,-.42),(-1.98,-.42),(-1.98,1.42),(-.45,2.95),(-.45,3.65),(-1.98,5.18),(-1.98,6.70),(-3.76,6.70),(-3.76,5.18),(-5.32,3.65),(-5.32,2.95),(-3.76,1.42)]); m.extrude(SLB,3.34,3.90,BT,bot=BT); m.floor(SLB.buffer(-.01),3.904,'concrete_worn~A59C92',grid=1.2)
    with m.at(-2.90,3.90,3.36,yaw=math.radians(101)): marea(m,3.9)
    cy=lambda x,z:(C0[0]+math.cos(yaw)*x+math.sin(yaw)*z,C0[1]-math.sin(yaw)*x+math.cos(yaw)*z)
    for x,z,a in[(s_*2.35,q,yaw+PI/2) for s_ in(-1,1) for q in np.arange(-3.3,3.9,1.)]: p=cy(x,z); B.plant('hedge',p[0],p[1],.34,a,.95,variant=4)
    for x,z in((-1.45,-2.55),(1.45,-2.55),(0,-3.1),(-1.9,-3.4),(1.9,-3.4),(-2.6,-3.3),(2.6,-3.3)): p=cy(x,z); B.plant('shrub_a',p[0],p[1],.40,x*3.,.62,variant=1)
    for x,z in((-3.1,3.7),(3.1,3.7),(-3.1,-3.6),(3.1,-3.6)): p=cy(x,z); d_=np.array([-math.copysign(.40,x),0,-math.copysign(.35,z)]); q=(math.cos(yaw)*d_[0]+math.sin(yaw)*d_[2],-math.sin(yaw)*d_[0]+math.cos(yaw)*d_[2]); B.light(p[0],.35,p[1],2600,(1,.76,.48),13,'spot',dir=[round(q[0],3),.84,round(q[1],3)],cone=48,note='sculpture flood'); m.cyl(p[0],p[1],.10,.1,.34,'iron',n=10,solid=False)
    p=cy(0,2.9); B.fx.append(dict(type='fountain_jet',pos=[round(p[0],2),.86,round(p[1],2)],height=.35,radius=.05,water=.80))
    # ================================================================ walls, railings
    m._solid=None; Q0=tilewall(B,HOOK,1,3,taper=(.45,.45)); Q1=tilewall(B,WALL1,-1,11,verses=('verso_0','verso_1','verso_2')); Q2=tilewall(B,WALL2,-1,23,verses=('verso_3',))
    a=np.array(W((-854.85,621.55),(-851.75,625.25))); wallp(B,[tuple(q) for q in a],.42,.35,'mosaic_white~F2ECDD',cap='mosaic_brown',deep=.4)
    rl=lambda *q,h=1.05,o=0.:fan_rail(m,[(x,gs(x,z)+o,z) for x,z in shapely.get_coordinates(shapely.segmentize(LineString(W(*q)),1.))],h=h); rl((-851.6,625.45),(-847.2,629.6),(-842.85,633.5))
    ed=LineString(W(*CE[6:])).offset_curve(-.35) if False else LineString(W(*CE[6:])); co=[]
    for x,z in shapely.get_coordinates(shapely.segmentize(ed,1.)): q=np.array([x,z]); n_=q-np.array(shapely.get_coordinates(shapely.ops.nearest_points(pave.buffer(-.4),Point(*q))[0])[0]); co.append(tuple(q-n_*(.28/max(.05,np.hypot(*n_)))))
    fan_rail(m,[(x,gs(x,z),z) for x,z in co],h=1.02)
    # ================================================================ north square: steps, stairs, café, kiosk, parasols
    m._solid='stone'
    for k in range(5):
        y=YN+HN*(k+1); strip(m,LK[k],y-HN-.02,y-.03,'concrete_smooth~A39A95',toward=LK[0].mean(0)+np.array([-6,3.])); e=LK[k]; m._solid=None; strip(m,e,y-.035,y+.002,EDGE,toward=LK[0].mean(0)+np.array([-6,3.])); m._solid='stone'; m.floor(LineString(e).buffer(.10).intersection(TR[k] if k<4 else SLAB),y+.003 if k<4 else (lambda x,z:np.maximum(f(x,z),YN+5*HN-.0)+.004),EDGE,solid=False)
    p0,p1=W((-853.0,546.65),(-854.2,543.75)); flight(m,p0,p1,2.62,YN,gs(p1[0]-.2,p1[1]-.5),'concrete_smooth~CFC9BC',n=6)
    d=np.subtract(p1,p0); LL=np.hypot(*d); n_=np.array([-d[1],d[0]])/LL; y1=gs(p1[0]-.2,p1[1]-.5); m.floor(WP((-855.7,543.2),(-853.4,542.2),(-852.9,543.1),(-855.35,544.2)),y1,'concrete_smooth~C6C2BA')
    for k in range(6):
        a=np.add(p0,d*(k/6)); y=YN+(y1-YN)*(k+1)/6
        with m.at(a[0],y,a[1],yaw=math.atan2(-d[0],-d[1])),m.nosolid(): m.box(-1.31,1.31,-.012,.003,-.05,.006,'plaster#E3B93C')
    for s_ in(-1,1): o=n_*s_*1.36; m.sweep([(-.09,-.6),(-.09,.12),(.09,.12),(.09,-.6)][::-1],[(p0[0]+o[0],YN,p0[1]+o[1]),(p1[0]+o[0],y1,p1[1]+o[1])],KERB)
    c=np.array(shapely.get_coordinates(orient(CB,-1.).exterior))[:-1]; yt=5.57; FR=0
    for k in range(4):
        p,q=c[k],c[(k+1)%4]; LL=float(np.hypot(*(q-p))); out=np.array([-(q-p)[1],(q-p)[0]])/LL
        if CB.contains(Point(*((p+q)/2+out*.1))): p,q=q,p; out=-out
        with m.face(tuple(p),tuple(q),YN):
            if out[0]<0 and out[1]>0: facade(m,LL,yt-YN,'w:wall_paint~ECE7DC',[W_(1.45,1.9,.95,2.15,nx=3,ny=1,shutter=None),W_(3.5,.95,.02,2.1,nx=1,ny=1,gl='metal_paint#2F5E86',sill=False),W_(5.2,1.6,.95,2.15,nx=2,ny=1)],-.3,t=.18,depth=.10,frame='metal_paint#F0EEE6',lit=.6,seed=3); text3d(m,'CAFETERÍA','DMSerifText',LL/2,2.35,.24,.03,'metal_paint#2F5E86',z=.01,track=.12)
            else: m.panel((0,-.3,LL,yt-YN),'w:wall_paint~DDD8CC',0.,grid=2.); m.wtri([(0,-.3,0),(LL,-.3,0),(LL,yt-YN,0),(0,yt-YN,0)],[(0,1,2),(0,2,3)],'stone')
    m.extrude(CB.buffer(.16,join_style=2),yt,yt+.16,'concrete_smooth~B9B8B4',top='w:roof_concrete_dusty~B0B0AD',bot='plaster#white'); q=np.array(CB.centroid.coords[0]); B.prop('ac_roof',q[0]+1.2,yt+.16,q[1]+1.1,2.4)
    kc=np.array(KI.centroid.coords[0]); kr=np.array(orient(KI,-1.).exterior.coords)[:4]; ky=math.atan2(*(lambda e:(-e[1],e[0]))(kr[1]-kr[0])); yk=gs(*kc)
    with m.at(kc[0],yk,kc[1],yaw=ky):
        a=1.5; [m.box(sx*a-.07,sx*a+.07,0,2.62,sz*a-.07,sz*a+.07,'wood_paint#white') for sx in(-1,1) for sz in(-1,1)]; m.box(-a-.02,a+.02,-.2,.98,-a-.02,a+.02,'lapboard~F0EDE4'); m.box(-a-.22,a+.22,.98,1.03,-a-.22,a+.22,'wood_oak',bevel=.01); m.box(-a+.03,a-.03,1.03,2.62,-a+.35,a-.35,'glass_dark',solid=False) if False else None
        m.box(-.55,.55,.98,2.5,-.55,.55,'wood_paint#2F5E86'); m.box(-2.12,2.12,2.62,2.80,-2.12,2.12,'concrete_smooth~C9C8C5',bevel=.02); m.lathe([(.62,2.80),(.60,2.88),(.0,3.05)],8,'plaster#D79A8E',flat=True); 
        for q in range(4):
            with m.at(yaw=q*PI/2):
                with m.nosolid(): m.quad((-1.75,2.22,2.98),(1.75,2.22,2.98),(1.75,2.60,2.10),(-1.75,2.60,2.10),'fabric~F4F3EF'); m.quad((1.75,2.21,2.98),(-1.75,2.21,2.98),(-1.75,2.59,2.10),(1.75,2.59,2.10),'fabric~E4E2DC'); m.panel((-1.75,2.02,1.75,2.22),'fabric~3C4F8A',2.98); [m.tube([(x,2.24,2.94),(x,2.30,2.14)],.013,'steel',n=5) for x in(-1.7,1.7)]
                text3d(m,'CAFÉ','DMSerifText',0,2.66,.10,.012,'metal_paint#2F5E86',z=2.12,track=.05); B.light(kc[0]+math.sin(ky+q*PI/2)*1.9,yk+2.5,kc[1]+math.cos(ky+q*PI/2)*1.9,420,(1,.82,.58),5)
    for k,(id_,dx,dz) in enumerate((('coffee_machine',-1.,-1.1),('bakery_case',.95,-1.15),('coffee_grinder',-1.1,.9),('pos_terminal',1.1,1.12))): p=(kc[0]+math.cos(ky)*dx+math.sin(ky)*dz,kc[1]-math.sin(ky)*dx+math.cos(ky)*dz); B.prop(id_,p[0],yk+1.03,p[1],ky+PI*(dz<0)) if id_!='bakery_case' else None
    UM=W((-852.45,554.6),(-851.8,557.25),(-850.7,559.9),(-849.6,561.9),(-848.3,564.25),(-846.25,563.55),(-844.1,563.25),(-842.45,562.75)); m._solid=None; m.inst(umbrella(),[T(x,gs(x,z),z,yaw=.4*k) for k,(x,z) in enumerate(UM)],solid=False)
    for k,(x,z) in enumerate(UM):
        y=gs(x,z); m.wbox(x-.05,x+.05,y,y+2.3,z-.05,z+.05,'metal'); B.prop('table_restaurant_2',x+.42,y,z+.1,.4*k,scale=.9)
        for s_ in(-1,1): a=.4*k+PI/2+s_*PI/2; B.prop('chair_restaurant',x+.42+.62*math.sin(a),y,z+.1+.62*math.cos(a),a+PI); B.np(f'mesa{2*k+(s_>0)}',x+.42+.62*math.sin(a),y+.45,z+.1+.62*math.cos(a),'sit',yaw=a+PI)
    def bench(p,q,back,w=.55):
        p,q=np.array(W(p)[0]),np.array(W(q)[0]); LL=float(np.hypot(*(q-p))); y=min(gs(*p),gs(*q))
        with m.face(tuple(p),tuple(q),y):
            m.box(0,LL,-.3,.40,-w,0,'concrete_smooth~A8A49C'); m.box(-.03,LL+.03,.40,.47,-w-.03,.03,'w:floor_terrazzo~C98A82',bevel=.012)
            if back:
                with m.nosolid():
                    for h_ in(.60,.78): m.box(0,LL,h_,h_+.12,-w+.02,-w+.05,'wood_oak~8A5230')
                    for x in np.arange(.3,LL,1.4): m.box(x-.03,x+.03,.45,.90,-w-.02,-w+.02,'metal_paint~3A3632')
                m.wbox(0,LL,.4,.92,-w-.03,-w+.05,'wood')
        d=(q-p)/LL; n_=np.array([-d[1],d[0]])
        for t in np.arange(.7,LL-.3,1.2): a=p+d*t-n_*.25; B.np(f'poyo{len(B.nav)}',a[0],y+.47,a[1],'sit',yaw=math.atan2(n_[0],n_[1]))
    m._solid='stone'; bench((-846.95,564.95),(-842.45,564.15),True); bench((-849.75,562.4),(-846.25,569.3),False); m._solid=None
    PO=[(-847.05,569.35),(-847.25,561.2),(-843.2,561.6),(-852.1,555.9)]; PT=[(W(q)[0][0],gs(*W(q)[0]),W(q)[0][1]) for q in PO]
    for x,y,z in PT: m.cyl(x,z,.075,y,y+3.6,'wood_oak~A9825A',n=8); m.lathe([(.075,0),(.09,.04),(.05,.13),(0,.14)],8,'wood_oak~A9825A') if False else None; m.box(x-.22,x+.22,y,y+.45,z-.22,z+.22,'concrete_smooth~6E6C68')
    for (xa,ya,za_),(xb,yb_2,zb_) in zip((PT[0],PT[1],PT[1]),(PT[1],PT[2],PT[3])):
        t=np.linspace(0,1,13); C_=np.column_stack([xa+(xb-xa)*t,ya+3.45+(yb_2-ya)*t-2.2*t*(1-t)*.6,za_+(zb_-za_)*t])
        with m.nosolid(),m.lod(NEAR): m.tube([tuple(v) for v in C_],.006,'plastic_black',n=3); [ellipsoid(m,v[0],v[1]-.07,v[2],.03,.045,.03,'em_warm',n=6,k=4) for v in C_[1:-1]]
        B.light(*C_[6],220,(1,.8,.55),5)
    # ================================================================ flower beds of the north lawn (positions, sizes and colours from the photo)
    E_=lambda x,z,a,b=None,rot=0.:_el(x-OX,z-OZ,a,b or a,rot,n=22); BD=[('yellow',E_(-832.2,579.1,2.45)),('red',E_(-824.6,579.7,4.0,2.5,.72)),('pink',E_(-829.9,570.25,1.8)),('8FA02E',E_(-825.5,588.3,2.55)),('3F5A34',E_(-817.8,589.1,2.55)),('yellow',E_(-837.9,598.6,2.7)),('orange',E_(-826.95,595.9,2.3))]; rs=np.random.RandomState(4)
    for k,(c_,q) in enumerate(BD):
        q=q.intersection(LN.buffer(-.1)); keep=B.gh; B.gh=lambda x,z:f(x,z)+.09
        if c_=='red':                                                           # tall red and yellow flowering plants
            bed(B,q,'4C6B35',cut=False,seed=k,dens=.8); x0,z0,x1,z1=q.bounds
            for x in np.arange(x0,x1,.72):
                for z in np.arange(z0,z1,.72): p=(x+rs.uniform(-.2,.2),z+rs.uniform(-.2,.2)); (B.plant('hibiscus',p[0],p[1],gs(*p),rs.uniform(0,6.2),round(rs.uniform(.42,.58),2)) if q.buffer(-.25).contains(Point(p)) else None)
        else: bed(B,q,c_,cut=False,seed=k)
        B.gh=keep
    med=MED.intersection(Ebox).buffer(-.12)
    if not med.is_empty: bed(B,med,'48633A',cut=False,seed=9,dens=.8)
    B.more['own']=[sites.ring(Polygon(sites.l2w(st,np.asarray(q.exterior.coords)[:-1]))) for q in polys(ground_cut.buffer(1.2).difference(LN.buffer(.1)))]        # in here the city bake adds nothing but its trees
    q=PL.buffer(-.28); [B.plant('alternanthera',x,z,top-.12,rs.uniform(0,6.2),round(rs.uniform(1.0,1.35),2)) for x in np.arange(*q.bounds[::2],.42) for z in np.arange(*q.bounds[1::2],.42) if q.contains(Point(x,z))]        # dark red bed beside the flight (photograph 128513260, Dec 2022)
    B.more['beds']=[{'kind':c_ if not c_[0].isdigit() and len(c_)<7 else 'foliage','poly':sites.ring(Polygon(sites.l2w(st,np.asarray(q.exterior.coords)[:-1])))} for c_,q in BD]
    from lm_farallon_plaza import fill_gaps; fill_gaps(B,ground_cut.buffer(-.02),mat='w:soil')
    # ================================================================ navigation
    for k,(x,z) in enumerate(W(*RIM)): B.np(f'p{k}',x,gs(x,z),z,'path',links=[f'p{k-1}'] if k else [])
    x,z=W((-845.4,574.0))[0]; B.np('hook',x,gs(x,z),z,'path',links=['p0']); E2=W((-841.2,566.4),(-838.2,574.8),(-842.9,580.8),(-844.6,587.0),(-847.2,593.0),(-849.9,599.8),(-852.0,606.0),(-851.3,613.0),(-852.2,619.6),(-849.6,624.8))
    for k,(x,z) in enumerate(E2): B.np(f'e{k}',x,gs(x,z),z,'path',links=[f'e{k-1}'] if k else ['hook'])
    for id_,q,l in(('stage',(0,0),['e7']),('stageE',(4.6,-2.6),['stage']),('sw',W((-845.6,628.2))[0],['e9']),('se0',W((-838.6,632.4))[0],['sw']),('se1',W((-833.6,637.6))[0],['se0']),('se2',W((-827.4,631.9))[0],['se1']),('land',pt(12.0,125),['se2']),('path0',W((-816,629.6))[0],['se2']),('path1',W((-803.5,630.2))[0],['path0']),('ring0',pt(13.7,-20),[]),('ring1',pt(13.7,12),['ring0']),('ring2',pt(13.7,39.5),['ring1']),('ring3',pt(13.7,76),['ring2']),('stair_f',tuple(np.subtract(ST_f,u*.6)),['stageE']),('stair_t',tuple(np.add(ST_t,u*.6)),['stair_f','ring2']),('w_f',pt(7.6,-42.9),['stage']),('w_t',pt(11.0,-43.5),['w_f','e7']),('n0',W((-852.4,549.4))[0],[]),('n1',W((-848.7,554.2))[0],['n0']),('n2',W((-843.2,560.6))[0],['n1','e0']),('kiosk',W((-843.2,555.6))[0],['n1','n2']),('ramp',W((-838.0,557.0))[0],['kiosk']),('nstair',p1,['n0'])):
        B.np(id_,q[0],gs(*q),q[1],'viewpoint' if id_=='stage' else 'entrance' if id_ in('path1','ramp','nstair') else 'path',links=l)
    for k in range(9): t=-15+k*17; r=R[[2,4,1,3,5,2,4,3,1][k]]; q=pt(r+.18,t); (B.np(f'grada{k}',q[0],H*([2,4,1,3,5,2,4,3,1][k]+1),q[1],'sit',yaw=math.atan2(-q[0],-q[1])) if not CUT.buffer(.2).contains(Point(q)) else None)
    
    # ================================================================ preview cameras
    ey=lambda q,h=1.65:(q[0],gs(*q)+h,q[1]); c=C0
    B.cam('nw',ey(W((-845.6,615.2))[0]),(c[0],3.0,c[1]),66); B.cam('ring',ey(pt(13.6,58)),(-9,1.0,-9),66); B.cam('stage',ey((3.2,3.4)),(c[0],3.2,c[1]),72); B.cam('wall',ey(W((-846.0,592.0))[0]),(-15.3,1.9,-16),70); B.cam('hook',ey(W((-846.9,566.6))[0]),(-2.6,2.3,-47),68); B.cam('aerial',(26,27,27),(-6,0,-6),52); B.cam('axis',ey(pt(20,39.5),1.7),(c[0],2.6,c[1]),62); B.cam('nplaza',ey(W((-854.0,551.5))[0]),(-6,2.6,-58),70); B.cam('se',ey(W((-823.4,633.8))[0]),(-6,1.,14),70); B.cam('top',(-8,62,-2),(-8,0,-2.01),70)
    B.sun=[42,250]; B.notes='Layout from the official survey and the aerial photo of 2022. Levels solved from photographs of 2012, 2019 and 2022: stage floor 67.7 m, top step 70.9 m, bench terrace over the bridge 67.7 m; the esplanade between them is read from photographs, +-0.3 m. Furniture of the kiosk square as in January 2025. Everything inside groundCut is carried by the walk mesh. Wall patterns, verses and the sculpture (size and direction of the real one) are original designs.'; return B
if __name__=='__main__': build().finish(rays=30,dist=5.,lods=((1,None),(2,(.42,.02)),(4,(.13,.2))),maxd=(45,140,None),dirt=.45)
