"""Park on the 1881 defence line: rebuilt earth redoubt with guns, flag plaza and stele, railway corner with steam engine, coach and timber halt, small museum."""
from lm import *; from parts import *; from stalls import *; from train import *
AX=math.atan2(-17,110)            # yaw that turns +X along the north fence
def build():
    B=LM('parque_reducto'); m=B.m; gh=B.gh; gs=lambda x,z:float(gh(np.array([x]),np.array([z]))[0]); F=B.foot(); seg=lambda q,s=1.6:np.asarray(__import__('shapely').segmentize(Polygon(q).exterior,s).coords)[:-1]
    def patch(P,mat,off=.035,grid=2.,kerb='granite',c=None,cut=True):
        for p in polys(P):
            m.floor(p,lambda x,z:gh(x,z)+off,mat,grid=grid,c=c); (B.cut(p.buffer(-.05)) if cut else None)
            if kerb: m.sweep([(0,-.35),(0,off+.02),(-.14,off+.02),(-.14,-.1)],[(x,gs(x,z),z) for x,z in seg(ring_xz(p))],kerb,closed=True,smooth=30)
    with m.solid('stone'):
        # -------------------------------------------------- main plaza: diagonal axis + flag circle
        pz=Polygon(B.osm(437214236)); pz=(pz if pz.is_valid else pz.buffer(0)).buffer(-.2).buffer(.2); C0=np.array([-4.5,-21.]); cir=Point(*C0).buffer(6.6,48); red=unary_union([LineString([(-34,-73),(-5,-27)]).buffer(.45),LineString([(-23,-73),(1,-27)]).buffer(.45)]).intersection(pz)
        patch(unary_union([pz,cir]).difference(red).difference(Point(*C0).buffer(4.2,40)),'w:pavers_grey',c=(.92,.9,.88)); m.floor(red,lambda x,z:gh(x,z)+.035,'w:pavers_red',grid=2.); y=gs(*C0)
        with m.at(C0[0],0,C0[1]):
            for k in range(3): r=4.2-k*.42; m.lathe([(r,y-.4 if k==0 else y+k*.15),(r,y+.13+k*.15),(r-.02,y+.15+k*.15)],56,'granite'); m.floor(Polygon(circle(0,0,r-.02,56)).difference(Polygon(circle(0,0,max(.01,r-.44),56)) if k<2 else Polygon()),y+.15+k*.15,'granite' if k<2 else 'stone_slab',grid=1.4)
            B.cut(Point(*C0).buffer(4.1,32)); yt=y+.45
            # original stele: three split granite blades with a bronze band
            for k,(x,w,h,ro) in enumerate(((-.78,.62,4.6,.05),(0,.72,6.2,0.),(.80,.62,5.1,-.045))): 
                with m.at(x,yt,-.55,roll=ro): m.box(-w/2,w/2,0,h*.62,-.26,.26,'granite_dark',bevel=.02); P=Polygon([(-w/2,h*.62),(w/2,h*.62),(w/2,h*(.93 if k!=1 else .97)),(-w/2,h)]); m.prism(P,-.26,.26,'granite_dark',back='granite_dark')
            m.box(-1.35,1.35,yt+1.25,yt+1.62,-.86,-.24,'bronze',bevel=.02); 
            with m.at(0,yt+1.33,-.24),m.nosolid(): text3d(m,'15 · ENERO · 1881','CinzelDecorative',0,.04,.15,.012,'brass',seg=3,lod=L0)
            m.lathe_=0
        for k in range(5): a=PI*.18+k*PI*.16; B.light(C0[0]+3.2*math.cos(a),yt+.1,C0[1]+3.2*math.sin(a),1500,(1,.82,.58),9,'spot',dir=[-.5*math.cos(a),.85,-.5*math.sin(a)],cone=50,note='memorial')
        B.prop('flagpole',C0[0]-2.6,yt,C0[1]+1.6); B.prop('flagpole',C0[0]+2.6,yt,C0[1]+1.6)
        # -------------------------------------------------- redoubt: horseshoe parapet of sandbags and earth with two gun ports
        rx,rz=24.,20.; R=8.2; a0,a1=-PI*1.08,PI*.08; yr=gs(rx,rz); n=64; th=np.linspace(a0,a1,n); port=lambda a:min(abs(a-(-PI*.30)),abs(a-(-PI*.70)))<.085
        sec=[(2.6,-.25),(1.9,.35),(1.15,.95),(.55,1.28),(.05,1.36),(-.12,1.30),(-.18,.7),(-.22,-.2)]; G=np.zeros((n,len(sec),3))
        for i,a in enumerate(th):
            k=.50 if port(a) else 1.; 
            for j,(o,h) in enumerate(sec): r=R+o; x,z=rx+r*math.cos(a),rz+r*math.sin(a); G[i,j]=(x,gs(x,z)+(h*k if h>0 else h)+.08*(kit.noise(np.array([[x,z]]),1.3,j)[0]-.5),z)
        for a,b,mt in((0,5,'w:grass_dry'),(4,8,'mud_plaster')):
            m.loft(G[:,a:b],mt,solid=True); g=m.parts[-1]; ctr=np.array([rx,yr-3,rz]); d=(g['p']-ctr)*(1 if a==0 else -1)*[1,.0 if a else 1.2,1]
            if (g['n']*d).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        bag=Mesh('bag'); q=np.linspace(0,2*PI,11); G2=np.array([[(x,.075+.075*s*math.sin(t),.145*s*math.cos(t)) for t in q] for x,s in((-.26,.30),(-.22,.85),(0,1.),(.22,.85),(.26,.30))]); bag.loft(G2,'fabric',cu=True); g=bag.parts[-1]; 
        if (g['n']*(g['p']-[0,.075,0])).sum(1).mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
        with bag.lod(L0|L1): pass
        rs=np.random.RandomState(4); Ms,Ts=[],[]; base=np.array([.42,.33,.20])/.55*.8
        for row in range(4):
            r=R-.32+row*.05; m_=int((a1-a0)*r/.50)
            for i in range(m_):
                a=a0+(a1-a0)*(i+.5*(row%2))/m_
                if a>a1 or (port(a) and row>0): continue
                x,z=rx+r*math.cos(a),rz+r*math.sin(a); Ms.append(T(x,gs(rx+(R-.1)*math.cos(a),rz+(R-.1)*math.sin(a))+.50+row*.142,z,yaw=-a+PI/2+rs.normal(0,.05),pitch=rs.normal(0,.03))); Ts.append(base*(.8+.4*rs.rand()))
        with m.lod(L0|L1): m.inst(bag,Ms,tints=Ts,solid=False)
        gun=[(-PI*.30),(-PI*.70)]
        for a in gun: x,z=rx+(R-2.2)*math.cos(a),rz+(R-2.2)*math.sin(a); B.prop('ph:cannon',x,gs(x,z)+.06,z,math.atan2(math.cos(a),math.sin(a))); B.prop('ph:cannonballs',x+.9,gs(x,z)+.06,z+.7)
        inner=Point(rx,rz).buffer(R-.15,32); patch(inner,'dust_gravel#A38C6E',.03,kerb=None); 
        with m.nosolid(): m.floor(Polygon(circle(rx,rz,1.5,24)),lambda x,z:gh(x,z)+.045,'w:tile_mosaic_small',grid=1.) if False else None
        with m.at(rx-1.2,gs(rx-1.2,rz+7.2),rz+7.2,yaw=0.): [m.box(s*1.42-.05,s*1.42+.05,-.3,1.62,-.05,.05,'timber') for s in(-1,1)]; art(m,'reducto',0,1.18,.05,w=2.9,box_=.05,boxmat='wood_dark')
        # -------------------------------------------------- railway corner
        tx,tz=38.,-41.; yr=max(gs(tx+dx*math.cos(AX),tz-dx*math.sin(AX)) for dx in(-20,0,20))+.55; W=lambda x,z:(tx+math.cos(AX)*x+math.sin(AX)*z,tz-math.sin(AX)*x+math.cos(AX)*z)
        with m.at(tx,yr,tz,yaw=AX):
            track(m,46.); 
            with m.at(8.6): loco(m)
            with m.at(-3.4): coach(m)
            for x in(-22.6,): m.box(x-.3,x+.1,-.2,1.25,-1.3,-.9,'timber'); m.box(x-.3,x+.1,-.2,1.25,.9,1.3,'timber'); m.box(x-.1,x+.15,.75,1.15,-1.5,1.5,'metal_paint#red',bevel=.02)
            with m.at(17.5,-.45,2.6): semaphore(m)
            # timber halt: platform, canopy on iron columns, bench, clock, luggage
            m.box(-13,7.5,-.95,.92,1.62,5.4,'stone_ashlar',top='wood_deck',bevel=.02); m.box(-13.02,7.52,.90,.95,1.58,1.86,'granite',bevel=.01)
            with m.at(-13,-.95,3.6,yaw=-PI/2): m.stairs(2.4,11,.17,.30,'granite',side='stone_ashlar') if False else None
            with m.at(-14.8-.0,-.62,3.5): m.wtri([(1.8,1.54,-1.3),(1.8,1.54,1.3),(-1.6,-.3,1.3),(-1.6,-.3,-1.3)],[(0,2,1),(0,3,2),(0,1,2),(0,2,3)],'wood'); [m.box(1.8-(k+1)*.34,1.8-k*.34,-.6,1.54-(k+1)*.17,-1.3,1.3,'granite',bevel=.008,solid=False) for k in range(10)]
            for x in np.linspace(-11.2,5.8,5): column(m,x,4.55,.92,3.0,.075,'metal_paint#2B4A38','lite',n=12)
            for x in np.linspace(-11.2,5.8,5):
                with m.nosolid(): m.box(x-.05,x+.05,3.92,4.06,1.9,5.7,'wood_paint#cream'); [m.tube([(x,3.1,4.55+s*.07),(x,3.55,4.55+s*.35),(x,3.92,4.55+s*.95)],.022,'metal_paint#2B4A38',n=6) for s in(-1,1)]
            with m.nosolid():
                P=[(-12.4,4.10,1.75),(7.0,4.10,1.75),(7.0,4.62,4.55),(-12.4,4.62,4.55)]; m.quad(P[1],P[0],P[3],P[2],'roof_clay',nu=6,nv=2); Q=[(-12.4,4.62,4.55),(7.0,4.62,4.55),(7.0,4.22,6.0),(-12.4,4.22,6.0)]; m.quad(Q[3],Q[2],Q[1],Q[0],'roof_clay',nu=6); m.quad(*[(p[0],p[1]-.05,p[2]) for p in(P[0],P[1],P[2],P[3])],'wood_paint#cream',nu=6); m.quad(*[(p[0],p[1]-.05,p[2]) for p in(Q[0],Q[1],Q[2],Q[3])],'wood_paint#cream',nu=6)
                for k in range(32):                                                       # sawtooth valance
                    x=-12.4+k*19.4/32; m.panel([(x+.02,3.84),(x+.30,3.70),(x+.585,3.84),(x+.585,4.10),(x+.02,4.10)],'wood_paint#2B4A38',1.76); 
                    with m.at(0,0,1.755): m.panel([(x+.02,3.84),(x+.30,3.70),(x+.585,3.84),(x+.585,4.10),(x+.02,4.10)],'wood_paint#2B4A38',0,back=True)
            with m.at(-2.7,3.36,3.2,yaw=PI): art(m,'anden',0,0,.03,box_=.05,boxmat='wood_dark')
            with m.at(-2.7,3.36,3.2): art(m,'anden',0,0,.03,box_=.05,boxmat='wood_dark'); [m.tube([(s*1.,.25,0),(s*1.,.72,0)],.012,'iron',n=5) for s in(-1,1)]
            with m.at(6.2,.95,2.4,yaw=PI*.9): [m.box(s*.45-.03,s*.45+.03,0,.95,-.03,.03,'timber') for s in(-1,1)]; [m.at() for _ in()]; 
            with m.at(6.2,1.95,2.4,yaw=PI*.9,pitch=-.6): art(m,'info_tren',0,0,.03,box_=.03,boxmat='wood_dark')
            railing(m,[(-12.9,.95,5.3),(7.4,.95,5.3),(7.4,.95,1.9)],h=.95,every=1.9,mat='iron',bal=.14,balr=.007,rails=(.1,),post=.02)
        for x in(-8.5,-4.3,.2): q=W(x,4.9); B.prop('bench_wood',q[0],yr+.93,q[1],AX+PI)
        q=W(3.4,4.8); B.prop('luggage_cart',q[0],yr+.93,q[1],AX+.4); q=W(-10.6,4.9); B.prop('ph:barrel_wood_old',q[0],yr+.93,q[1])
        for x in(-9.,-2.7,3.6): q=W(x,3.3); B.light(q[0],yr+3.6,q[1],700,(1,.74,.42),7)
        for x in(-5.6,-3.4,-1.2): q=W(x,0); B.light(q[0],yr+3.05,q[1],220,(1,.72,.40),3.5,note='coach lamp')
        c8=W(-3.4,0); [B.np(f'coach{k}',*(lambda q:(q[0],yr+1.17,q[1]))(W(-3.4+x,0)),'path',links=[f'coach{k-1}'] if k else ['halt1']) for k,x in enumerate((-4.4,-1.5,1.5,4.4))]; q=W(-7.8,2.6); B.np('halt1',q[0],yr+.95,q[1],'path',links=['halt0']); q=W(-14.8,3.5); B.np('halt0',q[0],gs(*q),q[1],'path')
        fence=Polygon([W(-24,-2.4),W(24,-2.4),W(24,2.4),W(-24,2.4)]); patch(Polygon([W(-23.6,-2.1),W(22.8,-2.1),W(22.8,1.7),W(-23.6,1.7)]),'w:gravel',.03,grid=2.4,kerb='wood_old')
        # -------------------------------------------------- round squares and museum
        for (cx,cz),r in(((10.,56.),6.),((115.,47.),5.)):
            patch(Point(cx,cz).buffer(r,40).difference(Point(cx,cz).buffer(1.7,24)),'w:pavers_red',c=(.95,.93,.92)); 
            with m.at(cx,0,cz): yy=gs(cx,cz); m.lathe([(1.7,yy-.3),(1.7,yy+.42),(1.68,yy+.46),(1.38,yy+.46),(1.36,yy+.40)],32,'concrete_smooth'); m.floor(Polygon(circle(0,0,1.38,28)),yy+.38,'dust_gravel#6B4E38'); [curved_bench(m,r-.75,a,a+.95,yy+.03,back=True,facing=-1) for a in(.3,2.4,4.5)]
            B.plant('tecoma',cx,cz,y=gs(cx,cz)+.4); [B.plant('geranium_bed',cx+.8*math.cos(a),cz+.8*math.sin(a),y=gs(cx,cz)+.4,scale=.5) for a in np.arange(5)*1.256]
        museum(m,B,gs,F)
    for k,(x,z) in enumerate(((-31,-70),(-18,-48),(-9,-33),(-3,-14),(14,8),(24,28))): B.np(f'p{k}',x,gs(x,z)+.04,z,'entrance' if k==0 else 'path',links=[f'p{k-1}'] if k else []); 
    for x,z in((-26,-64),(-14,-62),(-20,-52),(-9,-50),(4,-34),(-12,-13)): B.prop('street_lamp_park',x,gs(x,z)+.03,z)
    for x,z,ya in((-23.5,-60,2.6),(-13.5,-44,2.6),(4.2,-20,-1.57),(-13,-20,1.57)): B.prop('bench_wood',x,gs(x,z)+.03,z,ya)
    q=lambda x,z,y:(W(x,z)[0],yr+y,W(x,z)[1]); B.cam('train',q(17,8.5,2.0),q(3,0,1.6),62); B.cam('halt',q(-12.2,3.9,2.65),q(0,2.,1.9),72); B.cam('coach',q(-7.6,0,2.75),q(3,0,2.1),78); B.cam('redoubt',(20,2.4+gs(20,31),31.5),(25,1+gs(25,14),14),70); B.cam('plaza',(-19,1.8+gs(-19,-47),-47),(-4,2.6,-21),62); B.cam('aerial',(64,40,40),(16,0,-10),56); B.cam('loco',q(14.6,-5.2,1.7),q(8.5,0,1.7),60); B.cam('museum',(82,3.4,62),(98,2,40),60)
    B.sun=[48,20]; B.notes='Plaza, museum footprint and memorial position from OSM. Redoubt, train, halt and stele are original reconstructions (no existing monument copied). Rest of the park is left to the ground/vegetation layers.'; return B
def museum(m,B,gs,F):
    q=B.l(sites.osm(437195693)[:4]); P=Polygon(q); y=max(gs(*p) for p in q)+.18; H=y+4.3; OC='plaster#D9A650'
    ring=ring_xz(P); E=edges(ring); fr=min(range(4),key=lambda k:(E[k][0][0]+E[k][1][0])/2)             # west edge faces the park
    for k,(a,b,L) in enumerate(E):
        with m.face(a,b):
            n=max(2,int(L/2.7)); ops=[W_(L*(i+.5)/n,1.15,y+.95,y+2.75,rise=.18,ny=3,hood='flat' if k==fr else None,grille=True) for i in range(n) if not(k==fr and i==n//2)]
            if k==fr: ops.append(W_(L*(n//2+.5)/n,1.6,y+.02,y+2.6,rise=.45,frame='wood_dark',nx=2,ny=3,sill=False,key=.2))
            facade(m,L,H,OC,ops,y0=y-1.,t=.35,trim='plaster#white',frame='wood_paint#white',lit=.25,seed=k); 
            with m.nosolid(): m.sweep(prof('cornice',.38,.30),[(0,0),(L,0)],'plaster#white',y=H-.40); m.box(0,L,y-.9,y+.55,0,.05,'granite',bevel=.01)
            pilaster(m,.0,.38,y+.55,H-.42,.06,'plaster#white'); pilaster(m,L-.38,L,y+.55,H-.42,.06,'plaster#white')
            if k==fr: 
                x=L*(n//2+.5)/n; m.box(x-1.6,x+1.6,y-1.,y+.02,0,1.4,'granite',bevel=.02); m.box(x-1.9,x+1.9,y-1.,y-.14,1.4,1.8,'granite',bevel=.02); [lantern(m,x+s*1.25,y+3.0,.16,.45,arm=.12) for s in(-1,1)]; w=m.pt((x,y+2.9,.6))[0]; B.light(*w,600,(1,.78,.5),6); w=m.pt((x,y,2.6))[0]; B.np('museo',w[0],gs(w[0],w[2]),w[2],'entrance')
                with m.at(x,H-.9,.07),m.nosolid(): text3d(m,'MUSEO ANDRÉS AVELINO CÁCERES','CinzelDecorative',0,0,.30,.03,'bronze',seg=3,lod=MID)
    m.floor(P,H-.05,'w:roof_pavers',grid=4.); m.extrude(P.difference(P.buffer(-.3,join_style=2)),H-.06,H+.55,OC,top='plaster#white')
if __name__=='__main__': build().finish(rays=28,dist=4.,lods=((1,None),(2,(.38,.02)),(4,(.12,.2))),maxd=(40,120,None),dirt=.7)
