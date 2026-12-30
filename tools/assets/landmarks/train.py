"""Railway-era pieces: small side-tank steam locomotive, open-platform timber coach, track, semaphore.  Local frame: rails along X, rail top y=0, front towards +X."""
from kit import *; from parts import *; from stalls import *
BK,RD,GN,CR='metal_paint#black','metal_paint#8A2B22','metal_paint#2B4A38','metal_paint#D9C48E'
def track(m,L,rail='metal_rust',gauge=1.435,sleepers=True,ballast=True,y=0.):
    """centred on x, rail head at y"""
    with m.nosolid():
        if ballast: m.sweep([(-1.75,-.62),(-1.30,-.20),(1.30,-.20),(1.75,-.62)][::-1],[(-L/2,0),(L/2,0)],'w:gravel',y=y); g=m.parts[-1]
        for s in(-1,1): m.sweep([(-.065,-.16),(-.065,-.145),(-.010,-.125),(-.010,-.035),(-.036,-.028),(-.036,0),(.036,0),(.036,-.028),(.010,-.035),(.010,-.125),(.065,-.145),(.065,-.16)][::-1],[(-L/2,s*gauge/2),(L/2,s*gauge/2)],rail,y=y); 
        if sleepers:
            q=Mesh('s'); q.box(-.12,.12,-.32,-.165,-1.25,1.25,'timber',bevel=.012); [q.box(-.09,.09,-.166,-.15,s*gauge/2-.13,s*gauge/2+.13,rail) for s in(-1,1)]; rs=np.random.RandomState(3); m.inst(q,[T(x,y+rs.uniform(-.01,.01),0,yaw=rs.normal(0,.015)) for x in np.arange(-L/2+.3,L/2,.62)],tints=[(.8+.35*rs.rand(),)*3 for _ in np.arange(-L/2+.3,L/2,.62)],solid=False)
def fix(m,k=1):
    """ensure closed sweeps point outwards"""
    for g in m.parts[-k:]:
        c=g['p'].mean(0); 
        if (g['n']*(g['p']-c)).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
def wheel(m,x,z,r,side,spokes=12,mat=RD,cw=0.,tyre='steel_dark'):
    """spoked wheel in the XY plane, outer face towards side*z"""
    with m.nosolid(),m.at(x,r,z,yaw=0 if side>0 else PI):
        ring=lambda a,b,n=28:Polygon(circle(0,0,b,n)).difference(Polygon(circle(0,0,a,n))); m.prism(ring(r*.90,r),-.065,.065,tyre,back=tyre,smooth=40); m.prism(ring(r*.90,r*1.045),-.085,-.060,tyre,back=tyre,smooth=40); m.prism(ring(r*.80,r*.905),-.045,.045,mat,back=mat,smooth=40); m.prism(Polygon(circle(0,0,r*.19,14)),-.075,.085,mat,smooth=40)
        S=unary_union([Polygon([(r*.15*math.cos(a)-.020*math.sin(a),r*.15*math.sin(a)+.020*math.cos(a)),(r*.82*math.cos(a)-.014*math.sin(a),r*.82*math.sin(a)+.014*math.cos(a)),(r*.82*math.cos(a)+.014*math.sin(a),r*.82*math.sin(a)-.014*math.cos(a)),(r*.15*math.cos(a)+.020*math.sin(a),r*.15*math.sin(a)-.020*math.cos(a))]) for a in np.arange(spokes)*2*PI/spokes]); m.prism(S,-.020,.025,mat,back=mat)
        if cw: a=np.linspace(-.75,.75,9); m.prism(Polygon([(r*.86*math.sin(t),-r*.86*math.cos(t)) for t in a]+[(r*.60*math.sin(t),-r*.60*math.cos(t)) for t in a[::-1]]),-.04,.05,mat)
def buffers(m,x,s,y=1.02):
    with m.nosolid():
        for z in(-.86,.86):
            with m.at(x,y,z,yaw=s*PI/2): m.prism(Polygon(circle(0,0,.10,12)),0,.32,BK,smooth=40); m.prism(Polygon(circle(0,0,.21,20)),.32,.36,'steel_dark',bevel=.012,smooth=40)
        m.tube([(x,y,0),(x+s*.16,y-.03,0),(x+s*.20,y-.16,0),(x+s*.12,y-.22,0),(x+s*.09,y-.12,0)],.022,'iron',n=7)
def loco(m):
    """2-4-0 side tank engine, 8.2 m over buffers"""
    R=.92; hw=1.28
    with m.nosolid():
        for x,r,sp,cw in((-1.35,.72,14,1),(.55,.72,14,1),(2.55,.44,9,0)):
            for s in(-1,1): wheel(m,x,s*.76,r,s,sp,cw=cw)
            m.tube([(x,r,-.76),(x,r,.76)],.075,'steel_dark',n=10,cap=False)
        for s in(-1,1):                                               # rods, cylinders
            a=.7; px,py=.24*math.cos(a),.24*math.sin(a); z=s*.98; m.tube([(-1.35+px,.72+py,z),(.55+px,.72+py,z)],.045,'steel',n=6); m.tube([(.55+px,.72+py,z+s*.07),(2.35,.80,z+s*.07)],.038,'steel',n=6); m.tube([(1.75,.80,z+s*.07),(3.0,.80,z+s*.07)],.028,'steel',n=6); [ (m.tube([(x+px,.72+py,s*.80),(x+px,.72+py,z+s*.12)],.05,'steel_dark',n=8)) for x in(-1.35,.55)]
            with m.at(2.62,.80,s*1.05,yaw=PI/2): m.prism(Polygon(circle(0,0,.29,20)),-.42,.42,RD,back=RD,bevel=.02,smooth=40); m.prism(Polygon(circle(0,0,.20,16)),.42,.47,'brass',bevel=.01,smooth=40); m.prism(Polygon(circle(0,0,.20,16)),-.47,-.42,'brass',back='brass',smooth=40)
        m.box(-3.55,3.45,.74,1.12,-.62,-.52,RD); m.box(-3.55,3.45,.74,1.12,.52,.62,RD)
        for s,x in((1,3.45),(-1,-3.75)): m.box(x,x+.14,.82,1.24,-1.22,1.22,RD,bevel=.015); buffers(m,x+(.14 if s>0 else 0),s)
    m.box(-3.65,3.55,1.18,1.24,-hw,hw,BK,solid=True)
    with m.nosolid():
        m.box(-3.65,3.55,1.10,1.18,-hw,-hw+.06,RD); m.box(-3.65,3.55,1.10,1.18,hw-.06,hw,RD)
        with m.at(0,2.02,0,yaw=PI/2):                                    # boiler along +X (prism axis)
            C=lambda r,n=36:Polygon(circle(0,0,r,n)); m.prism(C(.60),-1.45,2.05,GN,smooth=30,back=GN); m.prism(C(.645),2.05,2.95,BK,back=BK,smooth=30,bevel=.03); m.prism(C(.54),2.95,3.0,BK,smooth=30,bevel=.03); m.prism(C(.07,12),3.0,3.10,'brass',smooth=30); 
            for z in(-.7,.4,1.5): m.prism(C(.612).difference(C(.55)),z,z+.05,'brass',back='brass',smooth=30)
            [m.prism(Polygon([(-.5,y-.03),(.30,y-.03),(.30,y+.03),(-.5,y+.03)]),3.0,3.02,'steel_dark') for y in(-.22,.22)]
        m.box(2.15,2.90,1.24,1.62,-.42,.42,BK,bevel=.02)                                  # saddle
        ch=[(.17,2.60),(.17,2.72),(.145,2.78),(.155,3.40),(.19,3.46),(.24,3.52),(.24,3.60),(.20,3.64),(.15,3.64),(.13,3.5)]
        with m.at(2.52,0,0): m.lathe(ch,22,BK); m.lathe([(.245,3.50),(.250,3.56),(.245,3.62)],22,'brass')
        with m.at(.95,0,0): m.lathe([(.36,2.50),(.30,2.62),(.29,2.86),(.24,3.0),(.12,3.08),(0,3.10)],24,'brass',smooth=60)
        with m.at(-.10,0,0): m.lathe([(.28,2.52),(.24,2.62),(.23,2.82),(.17,2.93),(0,2.97)],20,GN,smooth=60)
        with m.at(-.75,0,0): m.lathe([(.09,2.55),(.07,2.8),(.10,2.86),(.05,2.93),(0,2.95)],12,'brass',smooth=60)
        for s in(-1,1): m.tube([(2.7,2.35,s*.66),(-1.3,2.35,s*.66)],.018,'brass',n=6)
        # lamp
        m.box(3.15,3.45,1.24,1.30,-.14,.14,BK); m.box(3.14,3.40,1.30,1.62,-.13,.13,BK,bevel=.02); 
        with m.at(3.40,1.46,0,yaw=PI/2): m.prism(Polygon(circle(0,0,.105,18)),0,.045,'brass',smooth=30); m.panel(circle(0,0,.088,18),'glass_win',.047); 
    for s in(-1,1):                                                    # side tanks with lining
        z0,z1=sorted((s*.70,s*hw)); m.box(-1.55,1.65,1.24,2.42,z0,z1,GN,bevel=.03,solid=True)
        with m.nosolid(),m.at(0,0,s*hw,yaw=0 if s>0 else PI): r=sbox(-1.45 if s>0 else -1.55,1.34,1.55 if s>0 else 1.45,2.32); m.panel(r.buffer(-.04).difference(r.buffer(-.062)),CR,.004); text3d(m,'N. 7','AbrilFatface',0,1.72,.26,.012,'brass',z=.0,seg=3,lod=L0)
    # cab
    y0,y1=1.24,3.18
    for s in(-1,1):
        P=sbox(-3.45,y0,-1.55,y1).difference(Polygon(rrect(-2.35,2.18,-1.78,2.86,.06))).difference(Polygon([(-3.35,y0),(-2.62,y0),(-2.62,2.7),(-2.75,2.86),(-3.35,2.86)])); z=s*hw
        with m.at(0,0,z,yaw=0): m.prism(P,-.025,.025,GN,back=GN,solid=False)
        m.wbox(-2.62,-1.55,y0,y1,z-.03,z+.03,'metal'); 
        with m.nosolid(): m.tube([(-3.40,1.3,z+s*.05),(-3.40,2.6,z+s*.05)],.018,'brass',n=6); m.tube([(-2.58,1.3,z+s*.05),(-2.58,2.6,z+s*.05)],.018,'brass',n=6); [m.box(-3.28,-2.70,h,h+.03,min(z,z+s*.02)-.10,max(z,z+s*.02)+.10,'steel_dark') for h in(.48,.84)]
    with m.nosolid():
        m.box(-1.58,-1.52,y0,y1,-hw,hw,GN); m.box(-3.62,-3.56,y0,2.25,-hw,hw,GN); [m.quad((-1.50,2.55+.0,z-.17),(-1.50,2.55,z+.17),(-1.50,2.95,z+.17),(-1.50,2.95,z-.17),'glass_win') for z in(-.92,.92)]
        t=np.linspace(-1,1,13); G=np.array([[(x,y1+.20*(1-u*u)+d,u*(hw+.12)) for u in t] for x,d in((-3.85,0),(-1.35,0))]); m.loft(G,BK); g=m.parts[-1]; 
        if g['n'][:,1].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        m.loft(G-[0,.03,0],'metal_paint#cream'); g=m.parts[-1]; 
        if g['n'][:,1].mean()>0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        for x in(-3.85,-1.35): m.prism(Polygon([(-u*(hw+.12),y1+.20*(1-u*u)) for u in t]+[(u*(hw+.12),y1+.20*(1-u*u)-.03) for u in t]),0,.001,BK) if False else None
        with m.at(-1.60,2.05,0,yaw=-PI/2): m.prism(Polygon(circle(0,0,.46,24)),0,.10,BK,smooth=30); [m.prism(Polygon(circle(cx,cy,.085,16)),.10,.14,'brass',smooth=30) for cx,cy in((-.24,.52),(0,.60),(.24,.52))]; m.box(-.16,.16,-.30,-.06,.10,.15,'steel_dark',bevel=.01); [m.tube([(cx,.32,.12),(cx+.08,.32,.28)],.016,'brass',n=6) for cx in(-.4,-.2,.2,.4)]
        for s in(-1,1): m.box(-3.5,-2.2,y0,1.62,min(s*.75,s*1.22),max(s*.75,s*1.22),'wood_dark')
    m.wbox(-1.55,3.0,1.24,2.65,-.70,.70,'metal'); m.floor((-3.6,-hw,-1.55,hw),y0+.004,'metal_plate')
def coach(m,L=9.6):
    """walk-in timber coach: end platforms, clerestory roof, slatted benches"""
    hw=1.32; y0=1.16; H=2.18; a=L/2-1.0; W='wood_paint#6E2F28'; IN='wood_oak'
    with m.nosolid():
        for cx in(-L/2+1.9,L/2-1.9):
            for x in(-.85,.85): [wheel(m,cx+x,s*.76,.43,s,9,mat=BK) for s in(-1,1)]; m.tube([(cx+x,.43,-.76),(cx+x,.43,.76)],.06,'steel_dark',n=8,cap=False)
            for s in(-1,1): m.box(cx-1.25,cx+1.25,.36,.52,s*.98-.04,s*.98+.04,BK,bevel=.01); m.box(cx-.14,cx+.14,.52,.86,s*.98-.05,s*.98+.05,BK)
            m.box(cx-.25,cx+.25,.62,.86,-1.0,1.0,BK)
        for s in(-1,1): m.box(-L/2,L/2,.84,1.10,s*1.02-.06,s*1.02+.06,BK); m.tube([(-a+.8,.84,s*.6),(-1.2,.50,s*.6),(1.2,.50,s*.6),(a-.8,.84,s*.6)],.025,'iron',n=6)
        for s,x in((1,L/2),(-1,-L/2)): buffers(m,x,s,.98)
    m.box(-L/2,L/2,1.10,y0,-hw,hw,'wood_deck',top='wood_deck',rot=False)
    n=7; pw=2*a/n
    for s in(-1,1):
        p0,p1=((-a,hw),(a,hw)) if s>0 else ((a,-hw),(-a,-hw))
        ops=[opening(pw*(k+.5)-.40,pw*(k+.5)+.40,1.02,1.72) for k in range(n)]
        with m.face(p0,p1,y0):
            wall(m,2*a,H,.07,W,ops,mat_in=IN,grid=None)
            with m.nosolid():
                for o in ops: 
                    r=Polygon(o['ring']); m.prism(r.buffer(.05,join_style=2).difference(r),0,.018,'wood_oak'); m.prism(r.difference(r.buffer(-.035,join_style=2)),-.05,-.02,'wood_oak',back='wood_oak'); m.box(o['x0'],o['x1'],1.02,1.36,-.040,-.034,'glass',solid=False)
                m.box(0,2*a,.90,.95,0,.022,'wood_oak'); [m.box(x-.010,x+.010,.04,.90,-.002,.010,'wood_paint#4A1F1A') for x in np.arange(.12,2*a,.135)]; m.box(0,2*a,2.02,2.10,0,.03,'wood_oak'); text3d(m,'FERROCARRIL · LIMA — MIRAFLORES — CHORRILLOS' if s>0 else 'FERROCARRIL · LIMA — MIRAFLORES — CHORRILLOS','CinzelDecorative',a,1.80,.115,.006,'brass',z=0.,seg=3,lod=L0,maxw=2*a-.6)
    for s in(-1,1):                                                   # end walls with doorway, platform rails, steps
        x=s*a; p0,p1=((x,hw),(x,-hw)) if s>0 else ((x,-hw),(x,hw))
        with m.face(p0,p1,y0): wall(m,2*hw,H,.07,W,[opening(hw-.36,hw+.36,0,1.98),opening(.20,.70,1.0,1.75),opening(2*hw-.70,2*hw-.20,1.0,1.75)],mat_in=IN,grid=None); 
        xe=s*(L/2-.06); railing(m,[(xe,y0,-hw+.06),(xe,y0,-.42)],h=.95,every=1.,mat='iron',bal=.13,rails=(.1,)); railing(m,[(xe,y0,.42),(xe,y0,hw-.06)],h=.95,every=1.,mat='iron',bal=.13,rails=(.1,))
        with m.nosolid(): [m.cyl(xe,z,.026,y0,y0+H,'iron',n=8) for z in(-hw+.06,hw-.06)]; [m.box(min(x+s*.12,xe-s*.12),max(x+s*.12,xe-s*.12),h,h+.03,zz-.12,zz+.12,'steel_dark') for h,q in((.40,.16),(.78,.06)) for zz in(-hw-q+.1,hw+q-.1)]
        for zz in(-1,1): m.wtri([(min(x,xe),.35,zz*(hw+.55)),(max(x,xe),.35,zz*(hw+.55)),(max(x,xe),y0,zz*(hw-.05)),(min(x,xe),y0,zz*(hw-.05))],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'metal')
    m.floor((-a+.07,-hw+.07,a-.07,hw-.07),y0+.006,'wood_floor')
    # roof: barrel + clerestory
    with m.nosolid():
        t=np.linspace(-1,1,17); y=lambda u:y0+H+.30*(1-u*u)**.6; G=np.array([[(x,y(u),u*(hw+.14)) for u in t] for x in(-L/2-.12,L/2+.12)]); m.loft(G,'metal_paint#8C8A82'); fixup(m,1); m.loft(G-[0,.035,0],'wood_paint#cream'); fixup(m,-1)
        for x in(-L/2-.12,L/2+.12): V=np.concatenate([G[0 if x<0 else 1],(G[0 if x<0 else 1]-[0,.035,0])[::-1]]); k=len(t); I=[(i,i+1,2*k-2-i) for i in range(k-1)]+[(i,2*k-2-i,2*k-1-i) for i in range(k-1)]; m.add(V,np.tile([1. if x>0 else -1.,0,0],(2*k,1)),V[:,[2,1]],I if x<0 else [(a_,c_,b_) for a_,b_,c_ in I],'metal_paint#8C8A82')
        m.box(-a+.3,a-.3,y(0)-.10,y(0)+.26,-.52,.52,W); m.box(-a+.2,a-.2,y(0)+.26,y(0)+.31,-.62,.62,'metal_paint#8C8A82',bevel=.02); [m.box(x-.26,x+.26,y(0)+.05,y(0)+.20,-.525,.525,'glass_win') for x in np.linspace(-a+.8,a-.8,8)]
        for x in(-2.2,0,2.2): m.tube([(x,y(0)-.04,0),(x,y(0)-.30,0)],.012,'brass',n=5); ellipsoid(m,x,y(0)-.40,0,.09,.11,.09,'em_soft',n=10,k=7)
    for k in range(6):                                                    # benches either side of the aisle
        x=-a+.75+k*(2*a-1.5)/5
        for s in(-1,1):
            z0,z1=sorted((s*.38,s*(hw-.10)))
            m.box(x-.22,x+.22,y0+.42,y0+.46,z0,z1,'wood_oak',bevel=.008); 
            with m.nosolid(): m.box(x-.025,x+.025,y0+.46,y0+1.02,z0,z1,'wood_oak',bevel=.008); m.box(x-.03,x+.03,y0,y0+.44,s*.42-.02,s*.42+.02,'iron')
def fixup(m,sg):
    g=m.parts[-1]
    if g['n'][:,1].mean()*sg<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
def semaphore(m,h=5.6):
    m.box(-.16,.16,-.3,.25,-.16,.16,'concrete_smooth'); m.box(-.09,.09,.25,h,-.09,.09,'timber',bevel=.01)
    with m.nosolid():
        with m.at(0,h-.45,.12): 
            with m.at(roll=-.0): m.box(-.02,1.25,-.12,.12,0,.02,'metal_paint#red'); m.box(.95,1.08,-.12,.12,.02,.024,'plaster#white'); m.prism(Polygon(circle(-.16,0,.10,12)),0,.02,'glass_win',smooth=30); 
        m.lathe([(.12,h),(.14,h+.04),(.05,h+.16),(.07,h+.24),(0,h+.36)],10,'iron'); [m.box(-.16,.16,y,y+.02,-.13,-.10,'iron') for y in np.arange(.6,h-.6,.34)]; m.cyl(.0,-.18,.012,.3,h-.6,'iron',n=5)
