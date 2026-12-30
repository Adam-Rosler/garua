"""Lighthouse of the malecon as built (proportions from photographs, plan from the 2022 survey photo): rubble cone with white cap, navy/white iron shaft, black gallery and lantern,
raised lawn ring, radial slab walk, naval relics.  92 steps lead from the door in the base to the gallery."""
from yard import *
OX,OZ=sites.S['faro_marina']['origin']; YAW=sites.S['faro_marina']['yaw']
def W(*q): c,s=math.cos(YAW),math.sin(YAW); return [((x-OX)*c-(z-OZ)*s,(x-OX)*s+(z-OZ)*c) for x,z in q]
def Wy(yaw): return yaw-YAW                                                                    # world yaw -> local
NAVY,WHITE,BLACK,ROCK='metal_paint~232B38','metal_paint~F1EFE7','metal_paint~1C1F24','w:stone_clad_grey~5A5957'
RI,RO,RP,RB=9.42,14.42,5.53,3.39                                                                # slab walk inner/outer, platform, stone base (m)
def pan(r,a,y=0.): return (r*math.sin(a),y,r*math.cos(a))
def bend(m,s,r,ref,lod=None):
    """wrap the parts of a flat mesh s (x along the wall, y up, z out) round the tower: radius r(y)"""
    for q in s.parts:
        a=q['p'][:,0]/ref; R=np.asarray(r(q['p'][:,1]))+q['p'][:,2]; sn,cs=np.sin(a),np.cos(a); n=q['n']; P=np.column_stack([R*sn,q['p'][:,1],R*cs]); N=np.column_stack([n[:,0]*cs+n[:,2]*sn,n[:,1],-n[:,0]*sn+n[:,2]*cs])
        with m.lod(q['lod'] if lod is None else lod): m.add(P,N,q['uv'],q['i'],q['mat'],q['c'])
def build():
    B=LM('faro_marina'); m,i=B.m,B.i; gh=B.gh; gs=lambda x,z:float(gh(np.array([x]),np.array([z]))[0]); a=np.linspace(0,2*PI,33)[:-1]; gr=float(np.mean(gh(RI*np.sin(a),RI*np.cos(a)))); g=gr+.62; HA=math.radians(12.35); rs=np.random.RandomState(4)
    B.cut(Polygon(circle(0,0,RO-.06,72)))
    # ================================================================ slab walk: radial slabs in running bond over a dark joint bed
    ring=lambda r0,r1,a0=0.,a1=2*PI,n=90:Polygon([pan(r1,t)[::2] for t in np.linspace(a0,a1,n)]+[pan(r0,t)[::2] for t in np.linspace(a1,a0,n)]) if a1-a0<2*PI-1e-6 else Polygon(circle(0,0,r1,n)).difference(Polygon(circle(0,0,r0,n)))
    f=lambda x,z:gh(x,z)+.02
    with m.solid('stone'): m.floor(ring(RI-.02,RO+.01),f,'w:concrete_weathered~6F6A64',grid=1.7)
    # The kerb bridges the small interval between the paving and the raised lawn.
    with m.solid('stone'),m.lod(0): m.floor(ring(RI-.08,RI),f,'stone_white')
    N=76; da=2*PI/N
    with m.nosolid(),m.lod(MID):
        for k in range(N):
            t0=k*da; cut=[RI]+sorted(rs.choice([1.25,1.7,2.1,2.6,3.0,3.4,3.8],2,replace=False)+RI) if k%3 else [RI,RI+rs.uniform(1.6,3.3)]; cut=[c for j,c in enumerate(cut) if j==0 or c-cut[j-1]>.75]+[RO]
            for r0,r1 in zip(cut[:-1],cut[1:]):
                v=rs.uniform(.84,1.0); c=np.array([.90,.95,1.02] if rs.rand()<.16 else [1.,.985,.96] if rs.rand()<.8 else [1.,1.,1.])*v; e=.011; P=Polygon([pan(r0+e,t0+e/r0)[::2],pan(r1-e,t0+e/r1)[::2],pan(r1-e,t0+da-e/r1)[::2],pan(r0+e,t0+da-e/r0)[::2]]); m.floor(P,lambda x,z:gh(x,z)+.034,'stone_slab~D6D1CA',grid=2.6,uvrot=t0,c=tuple(np.clip(c,0,1)))
    m.sweep([(0,-.4),(0,.045),(-.07,.045),(-.07,-.2)],[(x,gs(x,z)+.0,z) for x,z in [pan(RO+.05,t)[::2] for t in np.linspace(2*PI,0,97)[:-1]]],'stone_white~D9D4C8',closed=True,smooth=30)
    m.sweep([(0,-.2),(0,.06),(-.10,.06),(-.10,-.2)],[(x,gs(x,z)+.0,z) for x,z in [pan(RI+.04,t)[::2] for t in np.linspace(2*PI,0,73)[:-1]]],'stone_white~CFCBBF',closed=True,smooth=30)
    # ================================================================ lawn ring that rises to the platform, open at the steps
    def mound(x,z): r=np.hypot(x,z); t=np.clip((RI-.05-r)/(RI-.05-RP),0,1); return gh(x,z)*(1-t)+gr*t+.03+(g-.05-gr)*(1-(1-t)**1.7)
    LW=ring(RP-.03,RI-.05,HA,2*PI-HA,120)
    with m.solid('grass'):
        n0=len(m.parts); m.floor(LW,mound,'w:grass_lawn',grid=.75)
        for q in m.parts[n0:]: x,z=q['p'][:,0],q['p'][:,2]; w=W((-1236.2,261.8),(-1239,256.0))[0]; k=np.clip((noise(q['p'][:,[0,2]],1.7,3,3)-.56)*4.2,0,.65); k=np.maximum(k,np.clip(1.25-np.hypot(x-w[0],z-w[1])/3.4+(noise(q['p'][:,[0,2]],.8,9,2)-.5)*1.2,0,.9)); q['c'][:,:3]*=(1-k[:,None])+k[:,None]*np.array([1.0,.70,.62])
    # steps: four risers in the radial sector, granite cheeks
    n=4; R=[RI-.02-k*(RI-RP-.55)/3 for k in range(4)]; h=(g-gr)/n; o=float(np.mean([gs(*pan(RI,t)[::2]) for t in(-HA,0,HA)])); h=(g-o)/n; ST='stone_slab~C9D0D8'
    for k in range(n):
        r1=R[k]; r0=RP-.10 if k==n-1 else R[k+1]-.05; P=ring(r0,r1,-HA,HA,9); m.floor(P,o+(k+1)*h,ST,grid=1.,solid=False); m.lathe([(r1,o+k*h-.06),(r1,o+(k+1)*h-.012),(r1-.012,o+(k+1)*h)],8,ST,-HA,HA,solid=False)
        with m.nosolid(): m.lathe([(r1+.004,o+k*h+.001),(r1+.03,o+k*h+.001)][::-1],8,'plaster_hole',-HA,HA)
    m.wtri([pan(RI+.25,-HA,o),pan(RI+.25,HA,o),pan(RP+.42,HA,g),pan(RP+.42,-HA,g),pan(RP-.2,HA,g),pan(RP-.2,-HA,g)],[(0,1,2),(0,2,3),(3,2,4),(3,4,5)],'stone')
    for s in(-1,1): t=s*(HA+.012); p=[pan(r,t) for r in(RI-.05,8.2,6.9,RP)]; m.sweep([(-.05,-.5),(-.05,0),(.05,0),(.05,-.5)][::-1],[(x,float(mound(np.array([x]),np.array([z]))[0])+.03,z) for x,_,z in p],'stone_white~CFCBBF',smooth=20)
    # ================================================================ platform and rubble cone
    with m.solid('stone'):
        m.lathe([(RP,g-.55),(RP,g-.02),(RP-.02,g)],72,'concrete_smooth~E2E4E6',solid=False); m.floor(ring(RB-.5,RP-.02),g,'concrete_smooth~E2E4E6',grid=1.2)
        # The terrain cut removes the whole disk. Carry the platform under the
        # hollow rubble wall too, up to the slightly higher floor of the room.
        with m.lod(0): m.floor(ring(2.,RB-.48),g,'stone_slab')
    yc=g+2.60; pw,ph=.98,2.06; rb=lambda v:RB+(2.42-RB)*np.clip((np.asarray(v,float)-g)/(yc-g),0,1); ref=3.0
    def Fb(u,v): a=np.asarray(u)/ref; r=rb(v)+(noise(np.column_stack([np.sin(a)*3,np.asarray(v,float),np.cos(a)*3]),.42,5,2)-.5)*.13; return np.column_stack([r*np.sin(a),np.asarray(v,float),r*np.cos(a)])
    WL=2*PI*ref; hole=sbox(-.80,g-.1,.80,g+2.42); wall_=sbox(-WL/4,g-.12,WL*3/4,yc).difference(hole)
    with m.lod(L0): m.mapped(wall_,Fb,ROCK,(.13,.13))
    with m.lod(FAR): m.mapped(wall_,Fb,ROCK,(.6,.65))
    # portal: straight stone cheeks, white pediment, plank door
    zf=3.22; zi=2.02
    with m.solid('stone'):
        for s in(-1,1): m.box(min(s*.80,s*pw/2),max(s*.80,s*pw/2),g-.1,g+2.42,2.3,zf,ROCK,c=(.72,.72,.72))
        m.box(-.80,.80,g+ph,g+2.42,2.3,zf,ROCK,c=(.72,.72,.72)); m.box(-.62,.62,g-.05,g+.035,2.0,zf+.06,'granite_dark')
    with m.nosolid(): 
        P=[(-.92,g+2.10),(.92,g+2.10),(.92,g+2.18),(0,g+2.52),(-.92,g+2.18)]; m.prism(P,zf,zf+.10,WHITE,bevel=.012); m.prism([(-.66,g+2.20),(.66,g+2.20),(0,g+2.44)],zf+.10,zf+.125,WHITE)
        for s in(-1,1): m.box(s*.585-.09,s*.585+.09,g+.03,g+2.10,zf-.02,zf+.035,WHITE,bevel=.01)
    for s in(-1,1): i.quad(*([(s*pw/2,g,zi-.02),(s*pw/2,g,2.95),(s*pw/2,g+ph,2.95),(s*pw/2,g+ph,zi-.02)][::s]),'plaster_worn',nu=2,nv=3)
    i.floor((-pw/2,zi-.05,pw/2,2.95),g+ph,'plaster_worn',down=True)
    with i.solid('stone'): i.floor((-pw/2,zi-.1,pw/2,zf),g+.036,'granite_dark')
    lf=leaf('door_faro',pw-.03,ph-.05,BLACK,style='panel',rows=(.45,.55),cols=2); B.door('main',-pw/2+.015,g+.04,2.96,0,pw-.03,ph-.05,lf,hinge='left',open=-1.8)
    with m.solid('stone'): m.lathe([(2.36,yc-.05),(2.52,yc-.02),(2.52,yc+.14),(2.47,yc+.20),(1.80,yc+.22)],56,WHITE,solid=False)
    # ================================================================ iron shaft: navy / white / navy / white in plate courses
    yb=yc+.21; yt=g+16.9; H4=list(np.linspace(yb,yt,5)); r=lambda v:1.86+(1.36-1.86)*np.clip((np.asarray(v,float)-yb)/(yt-yb),0,1); rf=1.6; F=cyl_map(r,ref=rf); Fi=cyl_map(lambda v:r(v)-.05,ref=rf); full=lambda a_,b_:sbox(-PI*rf/2,a_,PI*rf*3/2,b_)
    win=[(q*PI/2,yt-d,.36,.72) for d in(3.02,7.95) for q in range(4)]; ops=[opening(t*rf-w/2,t*rf+w/2,y,y+hh) for t,y,w,hh in win]; Hs=unary_union([Polygon(o_['ring']) for o_ in ops])
    for k in range(4):
        q=np.linspace(H4[k],H4[k+1],3); mt=NAVY if k%2==0 else WHITE
        for y0,y1 in zip(q[:-1],q[1:]):
            m.mapped(full(y0,y1).difference(Hs),F,mt,(.30,1.0),solid=False)
            with m.lod(MID): rr=float(r(y1)); (m.lathe([(rr-.002,y1-.05),(rr+.012,y1-.045),(rr+.012,y1+.0),(rr-.002,y1+.004)],40,mt,solid=False) if y1<yt-.1 else None)
            with m.lod(L0),m.nosolid():
                nb=30; bt=Mesh('b'); bt.lathe([(.012,0),(.010,.008),(0,.010)],5,mt); m.inst(bt,[T(float(r(y1))*math.sin(t),y1-.028,float(r(y1))*math.cos(t),yaw=t,pitch=PI/2) for t in np.arange(nb)/nb*2*PI],solid=False)
                for t in(.9,2.4,4.0,5.5): t+=.35*(int(y0)%2); m.mapped(sbox(t*rf-.045,y0+.02,t*rf+.045,y1-.06),cyl_map(lambda v:r(v)+.006,ref=rf),mt,(.1,1.2)) 
    i.mapped(full(yb-.3,yt).difference(Hs),Fi,'metal_paint~D9D8CC',(.36,1.6),flip=True)
    m.lathe([(2.16,yb),(2.16,yb+.05),(2.02,yb+.10),(1.93,yb+.22),(1.875,yb+.42)],44,NAVY,solid=False)                # bolted foot
    with m.nosolid(),m.lod(MID):
        lug=Mesh('lug'); lug.prism([(0,0),(.26,0),(.26,.06),(.05,.34),(0,.34)],-.02,.02,NAVY,back=NAVY); m.inst(lug,[T(1.88*math.sin(t),yb+.05,1.88*math.cos(t),yaw=t-PI/2) for t in np.arange(16)/16*2*PI],solid=False); bt=Mesh('b2'); bt.cyl(0,0,.028,0,.05,'steel_dark',n=6); m.inst(bt,[T(2.09*math.sin(t),yb+.05,2.09*math.cos(t)) for t in(np.arange(16)+.5)/16*2*PI],solid=False)
    for o_,(t,y,w,hh) in zip(ops,win):
        m.rim(o_['ring'],F,cyl_map(lambda v:r(v)-.06,ref=rf),NAVY,n=.3); e=Polygon(o_['ring'])
        with m.lod(MID): fr=e.buffer(.07,join_style=2); m.mapped(fr.difference(e),cyl_map(lambda v:r(v)+.045,ref=rf),BLACK,.2); m.rim(np.array(fr.exterior.coords)[:-1][::-1],cyl_map(lambda v:r(v)+.045,ref=rf),F,BLACK); m.mapped(sbox(t*rf-w/2-.10,y-.10,t*rf+w/2+.10,y-.06),cyl_map(lambda v:r(v)+.09,ref=rf),BLACK,.3)
        m.mapped(e,cyl_map(lambda v:r(v)-.045,ref=rf),'glass_dark',.3)
        with m.lod(L0): m.mapped(sbox(t*rf-.010,y,t*rf+.010,y+hh),cyl_map(lambda v:r(v)-.035,ref=rf),BLACK,.5)
    # sea-side iron door at the foot of the shaft (blind)
    s=Mesh('sd'); s.box(-.62,-.50,0,2.25,0,.12,NAVY,bevel=.01); s.box(.50,.62,0,2.25,0,.12,NAVY,bevel=.01); s.box(-.72,.72,2.25,2.37,0,.17,NAVY,bevel=.01); s.prism([(-.72,2.37),(.72,2.37),(0,2.68)],0,.14,NAVY,bevel=.01); s.box(-.50,.50,0,2.25,-.02,.03,BLACK)
    for q in(-1,1):
        for y0,y1 in((.14,.72),(.86,1.46),(1.60,2.12)): s.box(q*.25-.17,q*.25+.17,y0,y1,.03,.05,NAVY,bevel=.012)
    s.box(-.012,.012,0,2.25,.03,.055,NAVY); ellipsoid(s,.07,1.05,.06,.022,.022,.03,'brass',n=8,k=5)
    with m.nosolid(),m.at(0,yb+.02,0,yaw=PI),m.at(0,0,float(r(yb+1.2))-.05): [m.add(q['p'],q['n'],q['uv'],q['i'],q['mat'],q['c']) for q in s.parts]
    # brass letters and an anchor in relief on the garden side
    with m.nosolid():
        for tx,y,hh,tr in(('FARO',g+5.86,.42,.32),('LA MARINA',g+5.18,.40,.22)):
            s=Mesh('t'); text3d(s,tx,'DMSerifText',0,y,hh,.035,'brass',track=tr); bend(m,s,r,float(r(y)))
        s=Mesh('an'); y0=g+11.0; s.tube([(0,y0,.05),(0,y0+1.62,.05)],.055,'brass',n=8); s.tube([(.17*math.cos(t),y0+1.78+.17*math.sin(t),.05) for t in np.linspace(0,2*PI,17)[:-1]],.034,'brass',n=7,closed=True); s.tube([(-.50,y0+1.34,.05),(.50,y0+1.34,.05)],.040,'brass',n=8); [ellipsoid(s,q*.50,y0+1.34,.05,.06,.06,.06,'brass',n=8,k=5) for q in(-1,1)]
        s.tube([(.74*math.sin(t),y0+.62-.66*math.cos(t),.05) for t in np.linspace(-1.12,1.12,18)],.058,'brass',n=8)
        for q in(-1,1): s.prism([(q*.64,y0+.18),(q*.98,y0+.52),(q*.70,y0+.72),(q*.52,y0+.44)][::q],.02,.075,'brass',back='brass')
        s.tube([(.30*math.sin(t*3.2)*(1-.25*t)+.02,y0+1.55-t*1.45,.10+.035*math.cos(t*3.2)) for t in np.linspace(0,1,24)],.024,'brass',n=6); bend(m,s,r,float(r(y0+.8)))
    # walls: collision shells with the doorway (base cone) and closed shaft
    for k in range(24):
        a0,a1=(k-.5)/24*2*PI,(k+.5)/24*2*PI
        # Match the opening of the rendered inner wall. One 15-degree sector
        # alone leaves only 52 cm between its edges at the bottom of the tower.
        if k==0: a0,a1=-.247,.247
        elif k==1: a0=.247
        elif k==23: a1=2*PI-.247
        if k not in(0,): 
            q=[(rb(g)*math.sin(a0),g-.1,rb(g)*math.cos(a0)),(rb(g)*math.sin(a1),g-.1,rb(g)*math.cos(a1)),(2.45*math.sin(a1),yc,2.45*math.cos(a1)),(2.45*math.sin(a0),yc,2.45*math.cos(a0))]; m.wtri(q,[(0,1,2),(0,2,3)],'stone')
        q=[(2.0*math.sin(a0),g+(ph if k==0 else 0),2.0*math.cos(a0)),(2.0*math.sin(a1),g+(ph if k==0 else 0),2.0*math.cos(a1)),(1.75*math.sin(a1),yb,1.75*math.cos(a1)),(1.75*math.sin(a0),yb,1.75*math.cos(a0)),(1.18*math.sin(a1),yt,1.18*math.cos(a1)),(1.18*math.sin(a0),yt,1.18*math.cos(a0))]; m.wtri(q,[(0,2,1),(0,3,2),(3,4,2),(3,5,4)],'metal')
    for s in(-1,1): m.wtri([(s*pw/2,g,1.9),(s*pw/2,g,zf),(s*pw/2,g+2.4,zf),(s*pw/2,g+2.4,1.9)],[(0,1,2),(0,2,3),(0,2,1),(0,3,2)],'stone')
    # ================================================================ inside: round room, 92 steps, gallery
    top=yt+.04; i.lathe([(2.02,g+2.72),(2.02,g)],36,'plaster_worn',.247,2*PI-.247,solid=False); i.lathe([(2.02,g+2.72),(2.02,g+ph)],6,'plaster_worn',-.247,.247,solid=False); i.floor(ring(1.76,2.04),g+2.70,'plaster_worn',down=True,solid=False)
    with i.solid('stone'): i.floor(Polygon(circle(0,0,2.03,36)),g+.02,'stone_slab',grid=.8)
    with i.solid('metal'): ae=spiral_stair(i,0,0,.09,1.07,g+.02,top,rise=(top-g-.02)/92,per_turn=17,a0=.62,mat='metal_plate',col='metal_paint~D9D8CC',walk_radii=(.33,.50,.73))
    # At half a metre of rise per radian a two-radian hatch only admits
    # one metre of headroom. Allow for the leading edge of the capsule too.
    ha=ae-4.65; hatch=ring(.14,1.10,ha,ae+.02,25); RG=1.97; RL=1.20
    with m.solid('metal'):
        m.floor(Polygon(circle(0,0,RG,48)).difference(hatch),top,'metal_plate#dgrey',grid=.9); i.floor(Point(0,0).buffer(1.24,24).difference(hatch),top-.06,'metal_paint~D9D8CC',down=True,solid=False)
        # Protect the drop on the far side. Leave the last tread and the
        # landing facing the door open for the climb back down.
        railing(m,[pan(.15,ha,top),pan(1.10,ha,top)],h=1.,every=.95,rails=(.48,),mat=BLACK)
        m.lathe([(1.36,yt-.10),(1.44,yt-.08),(1.50,yt-.06),(RG-.05,yt-.05),(RG+.03,yt-.02),(RG+.03,top-.01),(RG,top)],48,BLACK,solid=False,smooth=50)
        with m.nosolid(),m.lod(MID): rbk=Mesh('rib'); rbk.tube([(.0,-.66,0),(.05,-.52,0),(.16,-.34,0),(.34,-.20,0),(.52,-.08,0)],.020,WHITE,n=5); rbk.tube([(.0,-.10,0),(.52,-.07,0)],.016,WHITE,n=5); m.inst(rbk,[T(1.375*math.sin(t),yt-.04,1.375*math.cos(t),yaw=t-PI/2) for t in np.arange(12)/12*2*PI],solid=False)
        rl=[pan(RG-.06,t,top) for t in np.arange(20)/20*2*PI]; railing(m,rl,h=1.18,every=1.2,post=.018,rails=(.18,.50,.84),rail=.012,top=.016,mat=BLACK,closed=True)
        # lantern: 12 panes, black parapet, slim astragals, flat cone with ball
        kd=6; angles=(np.arange(12)+.5)/12*2*PI
        angles[kd]-=.08; angles[kd+1]+=.08
        p=[pan(RL,t)[::2] for t in angles]; y2=top; y3=y2+1.42; y4=y3+1.36
        for k in range(12):
            with m.face(p[k],p[(k+1)%12],0):
                L_=math.dist(p[k],p[(k+1)%12])
                if k==kd: wall(m,L_,y4,.05,BLACK,[opening(.03,L_-.03,y2+.03,y4-.10)],mat_in=BLACK,y0=y2,grid=None); continue
                m.box(0,L_,y2,y3,-.05,0,BLACK); m.panel((.02,y3,L_-.02,y4),'glass',-.025)
                with m.lod(MID),m.nosolid(): m.box(-.03,L_+.03,y3-.04,y3+.02,-.08,.03,BLACK); m.box(-.022,.022,y3,y4,-.05,.004,BLACK); m.box(0,L_,y3+.84,y3+.87,-.04,-.01,BLACK)
        m.floor(Polygon(circle(0,0,1.22,24)).difference(hatch),top+.004,'metal_plate',solid=False)
    with m.nosolid():
        m.lathe([(1.22,y4-.03),(1.39,y4-.01),(1.40,y4+.06),(1.29,y4+.09),(1.26,y4+.27),(1.15,y4+.49),(.96,y4+.69),(.72,y4+.84),(.48,y4+.92),(.46,y4+.95),(.45,y4+1.40),(.55,y4+1.43),(.55,y4+1.50),(.34,y4+1.55),(.12,y4+1.62),(.07,y4+1.74),(.045,y4+1.90)],36,BLACK,smooth=38); m.lathe([(1.18,y4),(1.10,y4+.26),(.78,y4+.60),(.38,y4+.80),(.01,y4+.84)],24,WHITE,solid=False); m.floor(Polygon(circle(0,0,1.37,36)).difference(Polygon(circle(0,0,1.15,36))),y4-.02,BLACK,down=True)
        with m.lod(MID): ellipsoid(m,0,y4+1.99,0,.09,.09,.09,BLACK,n=12,k=7)
        m.cyl(0,0,.020,y4+1.9,y4+4.2,'metal_paint~4A4C50',n=6); m.cyl(0,0,.012,y4+4.2,y4+6.4,'metal_paint~4A4C50',n=5)      # antenna 4.8 m (photos of 2019 and May 2025; no flag)
    lens=np.eye(4); lens[:3,3]=0,y3-.1,0
    with m.nosolid(),m.on('lens',lens),m.at(0,y3-.1,0):
        pr=[]
        for t in np.linspace(-1,1,15): pr+=[(.32+.09*math.cos(t*1.3)-.03,.88+t*.56-.035),(.32+.09*math.cos(t*1.3),.88+t*.56+.03)]
        m.lathe(pr,18,'glass',smooth=5); m.lathe([(.05,.52),(.10,.66),(.10,1.06),(.05,1.2)],12,'em_lens')
        with m.lod(MID): [m.tube([(.42*math.sin(t),.24,.42*math.cos(t)),(.44*math.sin(t),.88,.44*math.cos(t)),(.38*math.sin(t),1.50,.38*math.cos(t))],.012,'brass',n=5) for t in np.arange(6)/6*2*PI]; m.lathe([(.45,.18),(.45,.26),(.18,.26)],20,'brass'); m.lathe([(.40,1.48),(.40,1.53),(.05,1.60)],20,'brass')
    m.cyl(0,0,.20,top,y3+.10,'metal_paint#3F6B4F',n=18)
    # ================================================================ relics on their plinths (positions of the real ones, own designs)
    relics(B,m,gs)
    # ================================================================ light, points
    B.light(0,y3+.80,0,60000,(1,.96,.86),900,type='beam',when='night',node='lens',cone=6,dir=[0,0,1],note='two opposite beams, rotates with node lens'); B.anim.append({'node':'lens','axis':[0,1,0],'rpm':2.4,'when':'night'}); rr=0
    for k in range(4):
        t=.9+k*1.7; yy=g+2.1+k*4.1; rr=(1.98 if yy<yb else float(r(yy))-.06); B.light((rr-.1)*math.sin(t),yy,(rr-.1)*math.cos(t),420,(1,.82,.58),5,when='always')
        with i.nosolid(),i.at(rr*math.sin(t),yy,rr*math.cos(t),yaw=t+PI): i.lathe([(.001,-.06),(.07,-.05),(.075,.04),(.02,.07)],10,'em_soft',solid=False); i.box(-.05,.05,-.08,.08,-.02,.015,'iron')
    for k in range(6):
        t=PI/6+k*PI/3; B.light(4.55*math.sin(t),g+.25,4.55*math.cos(t),1700,(.88,.94,1.),19,type='spot',dir=[round(-.14*math.sin(t),3),1,round(-.14*math.cos(t),3)],cone=52,note='facade uplight')
        with m.nosolid(),m.at(4.65*math.sin(t),g,4.65*math.cos(t),yaw=t): m.box(-.15,.15,0,.16,-.08,.08,'iron',bevel=.01); m.panel((-.12,.03,.12,.13),'em_cool',-.081,back=True)
    for k in range(12): t=k*PI/6; q=pan(11.9,t); B.np(f'p{k}',q[0],gs(q[0],q[2])+.03,q[2],'path',links=[f'p{(k+1)%12}'])
    B.np('steps',0,o+.02,RI+.35,'path',links=['p0']); B.np('landing',0,g,4.7,'path',links=['steps']); B.np('door',0,g,3.75,'entrance',yaw=PI,links=['landing']); B.np('room',0,g+.02,1.35,'path',links=['door']); B.np('gallery',*pan(1.47,(kd+1)*PI/6,top),'viewpoint',yaw=PI)
    for k in range(8): t=k*PI/4+PI/8; q=pan(4.45,t); B.np(f'f{k}',q[0],g,q[2],'path',links=[f'f{(k+1)%8}']+(['landing'] if k in(0,7) else []))
    B.zones.append({'id':'base','kind':'room','poly':[[round(x,2),round(z,2)] for x,z in circle(0,0,2.0,12)],'y':round(g,2),'h':2.7}); B.zones.append({'id':'shaft','kind':'room','poly':[[round(x,2),round(z,2)] for x,z in circle(0,0,1.2,12)],'y':round(g+2.7,2),'h':round(yt-g-2.7,2)})
    q=W((-1214.5,235.5))[0]; B.cam('path',(q[0]*.62,gs(*q)+1.7,q[1]*1.05),(0,g+9.0,0),58); B.cam('axis',(.6,gs(.6,33)+1.7,33),(0,g+9.4,0),50); B.cam('base',(2.6,g+1.2,9.6),(0,g+2.6,1),64); B.cam('aerial',(16,26,19),(0,8,0),56); B.cam('gallery',(1.32,top+1.62,.75),(-3.5,top+.7,-5),82); B.cam('stair',(1.5,g+1.65,1.0),(-.6,g+3.9,-1.0),88,int=1,ev=1.5); B.cam('sea',(-7,g+1.4,-13.5),(0,g+7.2,0),66); B.cam('head',(9,yt+3.6,9),(0,yt+1.7,0),36); q=W((-1210.4,265.2),(-1212.95,262.28)); B.cam('gun',(q[0][0],gs(*q[0])+1.5,q[0][1]),(q[1][0],gs(*q[1])+.5,q[1][1]),50); q=W((-1187.6,216.6),(-1191.1,213.2)); B.cam('anchor',(q[0][0],gs(*q[0])+1.6,q[0][1]),(q[1][0],gs(*q[1])+1.3,q[1][1]),58)
    B.sun=[50,60]; B.notes='Plan measured on the 2022 aerial photo (survey frame): tower axis, platform r 5.53, lawn r 9.42, slab walk r 14.42, step sector 24.7 deg. Heights from photographs (22 m to the ball, +-0.4 m). Door in the stone base faces the garden path (north-east), 92 steps to the gallery; the iron door on the sea side is blind. The relics are own designs standing where the real exhibits stand. The lawn ring is a mound of the model (ground hole r 14.36).'
    return B
def relics(B,m,gs):
    F_=[]; base='concrete_smooth~E8E6DE'
    def at(wx,wz,yaw): x,z=W((wx,wz))[0]; return m.at(x,gs(x,z),z,yaw=Wy(yaw))
    # 1 field gun on a white plinth
    with at(-1212.95,262.28,-.32),m.solid('stone'):
        m.box(-.57,.57,-.3,.42,-.97,.97,base,bevel=.03); m.box(-.48,.48,.42,.50,-.88,.88,'granite_dark',bevel=.01)
        with m.nosolid(),m.at(yaw=-PI/2):
            for s in(-1,1):
                m.prism([(-.66,.56),(.52,.56),(.52,.70),(.36,.74),(.28,.98),(-.08,.98),(-.30,.78),(-.66,.68)],s*.19-.04,s*.19+.04,'wood_dark',back='wood_dark',bevel=.006)
                for u in(-.46,.34):
                    with m.at(u,.62,s*.27,pitch=PI/2): m.cyl(0,0,.12,-.035,.035,'iron',n=14)
            m.box(-.60,-.50,.60,.66,-.2,.2,'wood_dark'); m.box(.36,.46,.60,.66,-.2,.2,'wood_dark')
        with m.nosolid(),m.at(0,1.02,-.05,pitch=PI/2-.07): m.lathe([(0,-.66),(.05,-.65),(.06,-.60),(.035,-.56),(.13,-.54),(.155,-.50),(.150,-.30),(.135,-.10),(.140,-.08),(.140,-.04),(.125,0),(.105,.62),(.125,.66),(.130,.74),(.115,.80),(.055,.80),(.05,.40)],18,'iron',smooth=35)
        m.wbox(-.3,.3,.4,1.1,-.8,.8,'metal'); F_.append(dict(kind='monument',x=-1212.95,z=262.28,r=1.0,h=1.2))
    # 2 stone lectern with engraved plate, two glass signs, bollard
    with at(-1224.0,238.75,math.atan2(-.55,.83)+PI),m.solid('stone'): m.box(-.37,.37,-.3,.30,-.70,.70,'stone_slab~D8D8D2',bevel=.02); m.box(-.30,.30,.30,.44,-.62,.62,'granite_dark',bevel=.01)
    for wx,wz in((-1223.55,237.95),(-1222.2,238.95)):
        with at(wx,wz,2.2): [m.cyl(s*.30,0,.018,-.2,.95,'steel',n=7) for s in(-1,1)]; m.box(-.40,.40,.62,1.12,-.012,.012,'glass_frost',solid=False)
    with at(-1224.75,241.27,0),m.solid('metal'): m.lathe([(.30,-.1),(.30,.05),(.20,.10),(.16,.22),(.16,.42),(.25,.48),(.27,.55),(.22,.62),(0,.64)],20,'iron',smooth=45)
    # 5 low dark stone with plate
    with at(-1232.57,240.18,.05),m.solid('stone'): m.box(-.36,.36,-.2,.34,-.26,.26,'granite_dark',bevel=.03); m.box(-.24,.24,.342,.352,-.15,.15,'bronze',solid=False)
    # 6 capstan
    with at(-1246.67,267.0,-.52),m.solid('stone'):
        m.box(-.62,.62,-.3,.40,-.58,.58,'granite_dark',bevel=.03); m.lathe([(.44,.40),(.44,.48),(.30,.54),(.24,.66),(.22,.86),(.27,.98),(.36,1.04),(.36,1.20),(.30,1.24),(.10,1.26),(0,1.26)],22,'iron',smooth=40)
        with m.nosolid():
            for k in range(6):
                with m.at(yaw=k*PI/3): m.box(-.035,.035,.52,1.0,.20,.31,'iron',bevel=.01); m.box(-.05,.05,1.08,1.17,.355,.37,'plaster_hole')
    # 7 bell in a frame, 8 propeller
    with at(-1233.42,272.12,-.24),m.solid('stone'):
        m.box(-.55,.55,-.3,.22,-.50,.50,'granite_dark',bevel=.03); m.box(-.43,.43,.22,.62,-.38,.38,base,bevel=.02)
        with m.nosolid(): [m.box(s*.36-.035,s*.36+.035,.62,1.62,-.05,.05,'iron',bevel=.008) for s in(-1,1)]; m.box(-.40,.40,1.58,1.66,-.05,.05,'iron',bevel=.008); m.lathe([(.27,.86),(.275,.90),(.235,.98),(.19,1.12),(.17,1.30),(.13,1.40),(.05,1.45),(.03,1.56)],22,'brass',smooth=50); m.lathe([(.255,.87),(.17,1.10),(.15,1.3),(.02,1.40)][::-1],18,'bronze'); ellipsoid(m,0,.90,0,.04,.05,.04,'iron',n=8,k=5)
    with at(-1224.72,273.25,-.06),m.solid('stone'):
        m.box(-.55,.55,-.3,.20,-.50,.50,'granite_dark',bevel=.03); m.box(-.46,.46,.20,.66,-.40,.40,base,bevel=.02)
        with m.nosolid(),m.at(0,1.24,0):
            with m.at(pitch=PI/2): m.lathe([(0,-.20),(.09,-.18),(.13,-.05),(.13,.10),(.07,.24),(0,.27)],16,'brass',smooth=50)
            for k in range(4):
                with m.at(roll=k*PI/2+.3):
                    U=np.linspace(0,1,7); G=np.stack([np.column_stack([(-.20+.40*v)*np.sin(np.clip(U*1.15+.25,0,1.4)*PI/1.65)*np.ones(7),.10+U*.46,(-.20+.40*v)*np.cos(U*1.1+.75)*.9*np.ones(7)*.55]) for v in np.linspace(0,1,6)]); m.loft(G,'brass'); m.loft(G,'brass',flip=True)
            m.box(-.05,.05,-.60,-.05,-.04,.04,'iron')
    for wx,wz,h in((-1246.67,267.0,1.3),(-1233.42,272.12,1.7),(-1224.72,273.25,1.8),(-1224.0,238.75,.5),(-1224.75,241.27,.64),(-1232.57,240.18,.35)): F_.append(dict(kind='monument',x=wx,z=wz,r=.7,h=h))
    # white admiralty anchor at the street entrance, leaning on its stock: crown at (-1191.2,211.7), ring end at (-1190.6,214.9)
    with at(-1191.05,213.15,.18),m.solid('metal'):
        AW='metal_paint~F2F1EC'; tl=-.62                                       # shank rises towards +Z ... the crown stays on the ground
        with m.at(0,.34,-1.45,pitch=tl):
            m.box(-.10,.10,-.10,.10,-.10,3.55,AW,bevel=.03)
            with m.nosolid():
                arc=[(1.02*math.sin(t),0,.42-.66*math.cos(t)) for t in np.linspace(-1.22,1.22,20)]
                m.tube(arc,.115,AW,n=9)
                for s in(-1,1):
                    with m.at(s*.98,0,.24,yaw=s*.62): m.box(-.09,.09,-.30,.30,-.16,.40,AW,bevel=.05)
                m.tube([(0,-1.35,3.05),(0,1.35,3.05)],.070,AW,n=9); [ellipsoid(m,0,s*1.35,3.05,.12,.12,.12,AW,n=9,k=6) for s in(-1,1)]; m.tube([(.20*math.cos(t),0,3.78+.20*math.sin(t)) for t in np.linspace(0,2*PI,17)[:-1]],.036,AW,n=7,closed=True)
    F_.append(dict(kind='monument',x=-1191.05,z=213.15,r=1.7,h=2.6,note='white anchor')); B.more['furniture']=F_
if __name__=='__main__': build().finish(rays=36,dist=5.,lods=((1,None),(2,(.45,.02)),(4,(.16,.16))),maxd=(40,130,None),dirt=.5)
