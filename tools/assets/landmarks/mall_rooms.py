"""Farallon Plaza: food court, cinema lobby, staff stairs, control room, loading yard with ramp, roof park, terrace furniture, planting."""
from lm import *; from shops import *; from rooms import *; from parts import _P
import shapely
Y1,Y2=-5.,-10.; WA=-math.radians(25); GRD='granite_dark'; GRC='concrete_smooth'; CW='concrete_worn'
def w2(x,z): return (40+.90631*x-.42262*z,.42262*x+.90631*z)
def WP(r): return Polygon([w2(*p) for p in r])
def vwall(i,a,b,y0,y1,mat,ops=(),grid=2.6,sf='stone'):
    """one-sided wall a->b (visible side on the right hand); ops: (s0,s1,h) openings from the floor y0"""
    P=sbox(0,y0,math.dist(a,b),y1).difference(unary_union([sbox(s0,y0-1,s1,y0+h) for s0,s1,h in ops]) if ops else Polygon())
    with i.solid(sf),i.face(a,b): i.panel(P,mat,0,grid=grid)
LIFTX=4.30                                                                                                  # distance of the service lift from the stair wall
def service_lift(g,x,z,ya,yb):
    """service lift between the staff corridor and the cinema lobby. The mall has lifts, but no photograph shows where: it stands in the rooms that exist only for the story. Doors look to -z."""
    i,B=g.i,g.B; CO='concrete_smooth'; top=yb+3.
    with g.at(x,0,z,yaw=PI):                                                                                # local +z = out of the lift
        with i.nosolid():
            i.quad((-.85,ya,-1.74),(.85,ya,-1.74),(.85,top,-1.74),(-.85,top,-1.74),CO); i.quad((-.85,ya,-.02),(-.85,ya,-1.74),(-.85,top,-1.74),(-.85,top,-.02),CO); i.quad((.85,ya,-1.74),(.85,ya,-.02),(.85,top,-.02),(.85,top,-1.74),CO); i.quad((.85,ya+2.3,-.03),(-.85,ya+2.3,-.03),(-.85,yb-.04,-.03),(.85,yb-.04,-.03),CO); i.quad((.85,yb+2.3,-.03),(-.85,yb+2.3,-.03),(-.85,top,-.03),(.85,top,-.03),CO); i.floor((-.85,-1.74,.85,-.02),top,CO,down=True); i.floor((-.85,-1.74,.85,-.02),ya-.08,CO)
        for k,y in(('sotano',ya),('cine',yb)):
            with i.nosolid(): i.prism(sbox(-.68,y,.68,y+2.42).difference(sbox(-.55,y-.1,.55,y+2.3)),0,.05,'steel',back='steel'); i.box(.80,.90,y+1.02,y+1.24,0,.03,'steel'); i.box(.83,.87,y+1.10,y+1.16,.03,.035,'em_aji'); i.box(-.18,.18,y+2.55,y+2.66,0,.03,'plastic_black')
            with i.solid('metal'): i.box(-.55,.55,y-.05,y+.012,-.22,.0,'granite_dark',skip='y')
            for s_,hg in((-1,'left'),(1,'right')):
                w=.552; q=Mesh('ascensor_servicio_'+hg[0]); q._solid='metal'; q.box(0 if s_<0 else -w,w if s_<0 else 0,0,2.3,-.02,.02,'steel'); g.door(f'ascensor_{k}_{hg[0]}',s_*.55,y,-.06,0.,w,2.3,q,kind='slide',hinge=hg,open=.52,auto='lift',slide=[round(s_*.52,2),0,0])
        car=Mesh('ascensor_servicio'); car._solid='metal'; car.box(-.74,.74,-.06,0,-.76,.76,'granite_dark'); car.quad((-.74,0,-.76),(.74,0,-.76),(.74,2.35,-.76),(-.74,2.35,-.76),'steel'); car.quad((-.74,0,.76),(-.74,0,-.76),(-.74,2.35,-.76),(-.74,2.35,.76),'steel_dark'); car.quad((.74,0,-.76),(.74,0,.76),(.74,2.35,.76),(.74,2.35,-.76),'steel_dark'); car.floor(sbox(-.74,-.76,.74,.76),2.35,'steel',down=True)
        with car.nosolid():
            car.box(-.5,.5,2.32,2.35,-.5,.5,'em_soft',skip='Y'); car.tube([(-.68,.95,-.70),(.68,.95,-.70)],.018,'steel',n=6); car.box(.70,.74,.95,1.45,.30,.50,'steel'); [car.box(.695,.70,1.06+.1*k,1.10+.1*k,.38,.42,'em_aji') for k in range(2)]
            for s_ in(-1,1): car.box(*sorted((s_*.74,s_*.55)),0,2.35,.67,.70,'steel_dark')
            car.box(-.55,.55,2.29,2.35,.67,.70,'steel_dark')
        B.extra.append(car); c=g.m.pt((0,0,-.92))[0]; y0=float(c[1])
        B.anim.append(dict(node='ascensor_servicio',kind='lift',pos=[round(float(c[0]),3),0.,round(float(c[2]),3)],yaw=round((yaw_of(g.m)+PI)%(2*PI)-PI,4),stops=[dict(id=k,y=round(y0+y,2),detail=dict(es=es,en=en)) for k,y,es,en in(('sotano',ya,'Sótano de servicio','Service basement'),('cine',yb,'Vestíbulo del cine','Cinema lobby'))],speed=1.6,doors={k:[f'ascensor_{k}_l',f'ascensor_{k}_r'] for k in('sotano','cine')},note='car model origin = floor centre, opening towards local +Z'))
    g.lt(x,yb+2.3,z-.8,260,(1,.93,.82),3)
def terr_set(g,x,z,y,n=3,seed=0,umb=True):
    g.p('ph:patio_table',x,y,z,seed*.7); 
    if umb: g.p('umbrella_patio',x,y,z,seed*.5)
    for k in range(n): a=seed*.9+k*2*PI/n; g.p('ph:patio_chair',x+math.sin(a)*.72,y,z+math.cos(a)*.72,a+PI+.15*math.sin(k+seed))
# ------------------------------------------------------------------------------------------------------------------------------------------------------
def foodcourt(g):
    m,i=g.m,g.i; L,D=19.,10.; a,b=2.8,16.2
    with g.face((35,6),(16,6),Y1):
        with m.solid('stone'): m.box(a,b,0,4.28,-.25,0,RST,skip='yY'); m.box(0,.3,0,4.28,-.3,.03,WHT,skip='yY'); m.box(L-.3,L,0,4.28,-.3,.03,WHT,skip='yY')
        with m.nosolid(): m.box(0,a,3.2,4.28,-.25,0,WHT,skip='xXY'); m.box(b,L,3.2,4.28,-.25,0,WHT,skip='xXY')
        for k,n in enumerate(('m_fogon','m_rocoto','m_palta','m_chifa')): art(m,n,a+1.68+k*3.35,2.9,.05,w=2.9,em=True,box_=.05,boxmat=DKM); art(m,('poster_combi','poster_gato','poster_medianoche','poster_cuy')[k],a+1.68+k*3.35,1.45,.04,w=1.0,frame=DKM,em=True,box_=.03)
        with i.solid('ceramic'): i.floor((.12,-D,L-.12,-.0),.01,'w:floor_tile_checker',grid=2.8)
        with i.nosolid(): i.floor((.12,-D,L-.12,-.3),CH,WHT,down=True,grid=2.8); [i.box(x-.05,x+.05,CH-.05,CH,-D+.5,-3.8,DKM,skip='Y') or i.floor((x-.035,-D+.55,x+.035,-3.85),CH-.054,'em_soft',down=True) for x in(2.4,6.2,9.5,12.8,16.6)]
        for x in(4.,9.5,15.): g.lt(x,3.6,-7,1500,r=8)
        glazed(m,(0,-D),(0,-.34),WHT); glazed(m,(L,-.34),(L,-D),WHT)
        with m.nosolid(): m.box(0,L,3.7,5.,-D,-D+.24,WHT,skip='xXY')
        for x in(.2,6.5,12.5,L-.2): m.box(x-.12,x+.12,0,3.7,-D+.0,-D+.24,RST,solid=False); m.wbox(x-.12,x+.12,0,3.7,-D,-D+.24)
        rs=np.random.RandomState(4)
        for k,(n,c,men) in enumerate((('m_fogon','plaster#B4391F','menu_cafe'),('m_rocoto','plaster#8E2A1E','menu_cafe'),('m_palta','plaster#4C6B2F','menu_cafe'),('m_chifa','plaster#8E1B1F','menu_cafe'))):
            x0=a+k*3.35; xm=x0+1.675
            with i.solid('ceramic'): i.box(x0+.06,x0+3.29,0,1.04,-3.40,-2.85,c,skip='yY'); i.box(x0+.02,x0+3.33,1.04,1.09,-3.46,-2.80,'w:counter_granite'); i.box(x0-.05,x0+.05,0,3.5,-3.4,-.25,'tile_white',skip='yY')
            with i.nosolid():
                with i.at(xm,0,-.27,yaw=PI): i.panel((-1.62,0,1.62,CH),'tile_kitchen',0,grid=1.7); [art(i,men,q*1.02,2.55,.06,w=.95,em=True,box_=.05) for q in(-1,0,1)]
                i.box(x0,x0+3.35,2.75,3.55,-3.46,-3.30,c,skip='xX')
                with i.at(xm,0,-3.47,yaw=PI): art(i,n,0,3.15,.01,w=3.0,em=True)
                i.box(x0+.3,x0+3.05,2.70,2.75,-3.2,-3.1,'em_soft')
                i.quad((x0+3.2,1.09,-3.30),(x0+.9,1.09,-3.30),(x0+.9,1.45,-3.20),(x0+3.2,1.45,-3.20),'glass')
                for q in range(7):
                    with pk(i,('C98A4B','8E2A1E','E3B23C','4C6B2F','F3E2B0','B5762F','D9412B')[(q+k)%7]): i.box(x0+1.0+q*.31,x0+1.27+q*.31,1.09,1.15,-3.12,-2.9,'plastic_white',bevel=.015,skip='y')
            g.p('stove_industrial',x0+.8,0,-.75,PI); g.p('sink_industrial' if k%2 else 'fridge_display',x0+2.3,0,-.75,PI); g.p('cash_register',x0+.5,1.09,-3.1,PI); g.p('plates_stack',x0+.95,1.09,-2.95)
        i.box(b-.05,b+.05,0,3.5,-3.4,-.25,'tile_white',skip='yY'); i.wbox(b-.05,b+.05,0,3.5,-3.4,-.25)
        q=0
        for zz in(-5.3,-7.4,-9.3):
            for x in(2.2,5.6,9.4,13.0,16.6): tset(g,x+(.6 if zz==-7.4 else 0),zz,0,4 if q%3 else 2,PI/2*(q%2),seed=q,chair='plastic_chair' if q%4==1 else 'chair_restaurant'); q+=1
        for x in(1.0,L-1.0): g.p('bin_recycling',x,0,-3.0,PI)
        g.p('plant_pot_d',b+.6,0,-3.0); g.zone('patio_comidas',(0,-D,L,0),0,CH)
# ------------------------------------------------------------------------------------------------------------------------------------------------------
def cinema(g,outer=True,entry='gal_s3'):
    m,i,B=g.m,g.i,g.B; st=STY['cine']; XF,XL,XS=-69.,-49.,-46.; H1=Y1-.62; t=.14; ZI=15.76
    if not outer:
        with i.solid('stone'),i.face((-46,ZI),(-72,ZI)): i.panel(sbox(0,Y2,26,Y1+CH).difference(unary_union([sbox(LIFTX-.55,y,LIFTX+.55,y+2.3) for y in(Y2,Y1)])),'plaster#4A1A1E',0,grid=2.6)
        service_lift(g,-46-LIFTX,ZI,Y2,Y1)
    if outer:
        # --- outer walls
        with m.solid('stone'),m.face((-46,6),(-72,6)): m.panel((0,Y2,26,H1),RST,0,grid=2.6); m.panel((0,Y1,3,-.72),RST,0); m.panel((23,Y1,26,-.72),RST,0)
        with m.face((-46,6),(-72,6),Y2):
            for k,n in enumerate(('poster_marea','poster_combi','poster_niebla','poster_cuy','poster_gato','poster_medianoche')): art(m,n,3.4+k*3.9,1.95,.09,w=1.55,em=True,box_=.08,frame='brass',fw=.05)
            art(m,'way_0',.9,2.9,.05,box_=.04); m.box(1.6,24.6,3.35,3.42,0,.12,DKM,solid=False)
        L=26; ops=[opening(3.4,8.4,Y1+.35,Y1+1.95),opening(17.2,22.4,Y1+.35,Y1+1.95)]+[opening(x,x+1.5,Y2+1.75,Y2+2.45) for x in(5.,9.5,14.,18.5)]
        with g.face((-72,16),(-46,16)):
            with m.solid('stone'): wall(m,L,-.72,.22,RST,ops,mi=i,mat_in='plaster#D9D4C6',grid=2.8,y0=Y2-.9,gin=2.8)
            for o in ops: window(m,o['x0'],o['x1'],o['y0'],o['y1'],-.10,nx=4 if o['x1']-o['x0']>3 else 1,ny=1,frame=DKM,glass='glass')
            with m.nosolid(): m.box(0,L,Y1-.30,Y1-.02,-.02,.07,GRC,skip='z')
    # --- lobby (level -5)
    with g.face((XL,6),(XF,6),Y1):
        front(g,20,st,'m_farol',.5,5.2,sw=7.5)
        with m.nosolid():                                                                                   # marquee with bulbs
            m.box(3.,17.,2.96,3.10,0,1.5,'plaster#6A1420',bevel=.03); [ellipsoid(m,x,2.945,z_,.032,.032,.032,'em_warm',n=6,k=4) for x in np.arange(3.35,16.8,.55) for z_ in(.35,1.25)]
        with i.solid('carpet'): i.floor((t*.5,-9.76,20-t*.5,-.16),.01,'w:floor_carpet_red',grid=2.8)
        with i.nosolid():
            i.floor((.07,-9.76,19.93,-.3),CH,st['ce'],down=True,grid=2.8); rs=np.random.RandomState(3)
            for k in range(60): x,z=rs.uniform(.5,19.5),rs.uniform(-9.5,-.7); i.floor((x-.03,z-.03,x+.03,z+.03),CH-.006,'em_soft',down=True)
        g.zone('cine_lobby',(0,-9.8,20,0),0,CH)
        for x,z in((5,-3.2),(15,-3.2),(10,-7.4)): g.lt(x,3.4,z,1300,(1,.78,.52),7.5)
    vwall(i,(XL,6.16),(XL,ZI),Y1,Y1+CH,'plaster#4A1A1E',[(.27,1.23,2.12)]); vwall(i,(XF,ZI),(XF,6.16),Y1,Y1+CH,'plaster#4A1A1E')
    with i.nosolid(),i.face((XL,6.16),(XL,ZI),Y1): i.prism(sbox(.17,0,1.33,2.22).difference(sbox(.27,-.1,1.23,2.12)),-t-.02,.03,DKM); art(i,'sg_personal',.75,2.4,.02); [art(i,n,3.4+2.2*k,1.75,.05,w=1.35,em=True,box_=.04,frame='brass') for k,n in enumerate(('poster_medianoche','poster_combi','poster_cuy'))]; i.box(1.4,9.6,0,.12,0,.02,'brass'); i.box(1.4,9.6,3.0,3.08,0,.10,'brass'); i.box(1.4,9.6,3.08,3.10,.02,.08,'em_soft')
    lf=leaf('puerta_metal_personal',.93,2.10,'metal_paint#2B2F31',style='flush',handle='steel'); lf._solid='metal'; g.door('cine_personal',XL+.02,Y1,6.45,-PI/2,.93,2.10,lf,open=1.5,note='staff stair to control room and loading yard')
    for k in range(4):                                                                                      # screening room doors: padded leather, port-hole, number
        with i.at(XF+.02,Y1,7.5+k*2.25,yaw=PI/2):
            with i.nosolid():
                i.prism(sbox(-.98,0,.98,2.45).difference(sbox(-.86,-.1,.86,2.32)),0,.07,'brass'); 
                for s in(-1,1):
                    i.box(*sorted((s*.01,s*.85)),.02,2.31,0,.045,'leather#6A1420',bevel=.012,skip='z'); i.prism(Polygon(circle(s*.43,1.62,.17,14)).difference(Polygon(circle(s*.43,1.62,.125,14))),.045,.06,'brass'); i.panel(circle(s*.43,1.62,.125,12),'glass_win',.05); i.tube([(s*.10,.85,.05),(s*.10,.85,.10),(s*.10,1.25,.10),(s*.10,1.25,.05)],.014,'brass',n=6)
                    [ellipsoid(i,s*(.16+.18*a),.35+.32*b,.045,.012,.012,.01,'brass',n=5,k=3) for a in range(4) for b in range(3)]
                art(i,f'sg_sala{k+1}',0,2.72,.04,em=True,box_=.03)
    # concession counter and lost property, facing the entrance (-z)
    with g.at(-59.4,Y1,13.35,yaw=PI):
        with i.solid('wood'): i.box(-3.9,3.9,0,1.05,-.34,.34,'velvet#6A1420',skip='yY'); i.box(-4.,4.,1.05,1.10,-.42,.42,'w:counter_marble',bevel=.012)
        with i.nosolid():
            i.box(-3.92,3.92,.0,.14,.30,.37,'brass'); i.tube([(-3.9,.28,.50),(3.9,.28,.50)],.022,'brass',n=8); [i.tube([(x,.0,.50),(x,.28,.50)],.014,'brass',n=5) for x in np.linspace(-3.8,3.8,7)]; [i.box(x-.03,x+.03,.14,1.05,.34,.36,'brass') for x in np.linspace(-3.9,3.9,7)]
            for x in(-2.6,-1.5):                                                                            # popcorn machines
                i.box(x-.38,x+.38,1.10,1.36,-.28,.28,'metal_paint#B3231C',bevel=.015); i.box(x-.36,x+.36,1.36,2.0,-.26,.26,'glass'); [i.box(x+a*.36-.02,x+a*.36+.02,1.36,2.0,c*.26-.02,c*.26+.02,'brass') for a in(-1,1) for c in(-1,1)]; i.extrude(sbox(x-.42,-.32,x+.42,.32),2.0,2.12,'metal_paint#B3231C',bevel=.03,bot='em_soft')
                r2=np.random.RandomState(int(x*9)%99); [ellipsoid(i,x+r2.uniform(-.28,.28),1.40+.20*r2.rand()**2,r2.uniform(-.18,.18),.045,.038,.045,'plastic_white',n=5,k=3,c=(1.25,1.12,.72)) for _ in range(46)]
            i.box(.9,1.7,1.10,1.85,-.22,.12,'steel',bevel=.02); [i.box(.98+.18*k,1.10+.18*k,1.42,1.52,.12,.20,'plastic_black') or i.box(.98+.18*k,1.10+.18*k,1.60,1.78,.12,.125,('em_red','em_aji','em_green','em_teal')[k]) for k in range(4)]
            for k in range(3): [i.cyl(2.05+.12*k,-.05,.045,1.10,1.10+.13*q+.13,'plastic_white',n=8,r1=.055,cap=False,solid=False,c=(1.1,.35,.3) if k==1 else None) for q in(0,)]
        g.p('cash_register',-.4,1.10,.0,PI); g.p('cash_register',2.9,1.10,.0,PI)
        with i.at(0,0,-2.05): rack(i,7.6,'box',np.random.RandomState(8),h=2.2,d=.40,rows=4,mat='wood_dark'); 
        with i.nosolid(): i.panel((-4.4,2.3,4.4,CH),'plaster#6A1420',-2.0); [art(i,'cartelera',-2.2+4.4*k,2.98,-1.93,w=3.6,em=True,box_=.05,frame='brass',fw=.04) for k in(0,1)]; i.box(-4.4,4.4,3.55,3.62,-2.0,-1.5,'brass'); i.box(-4.4,4.4,3.52,3.55,-1.9,-1.6,'em_soft'); art(i,'sg_confiteria',0,3.86,-1.94,w=3.2,em=True)
        for x in(-4.44,4.40): 
            with i.solid('stone'): i.box(x-.06,x+.06,0,CH,-2.41,-1.0,'plaster#6A1420',skip='yY')
    with g.at(-53.2,Y1,13.35,yaw=PI):                                                                       # local x+ = world -x
        with i.solid('wood'): i.box(-1.35,1.75,0,1.0,-.30,.30,'wood_dark',skip='yY'); i.box(-1.42,1.80,1.0,1.045,-.38,.38,'wood_oak',bevel=.01)
        with i.at(.2,0,-2.05): rack(i,3.0,'bag',np.random.RandomState(12),h=2.35,d=.42,rows=5,mat='wood_oak')
        with i.at(.2,.0,-2.0): 
            with i.nosolid():
                for k,(x,c) in enumerate(((-1.2,'1E66B4'),(-1.0,'2B2623'),(-.8,'C8322B'))): i.tube([(x,.02,.62),(x+.05,.86,.50),(x+.05,.94,.50),(x+.10,.94,.50)],.016,'plastic_white',n=5,c=tuple(np.array(C(c))/.72))
                for k in range(3): ellipsoid(i,-.35+.32*k,2.47,.20,.13,.07,.13,'fabric',n=10,k=5,c=tuple(np.array(C(('B5762F','23303F','E3E0D6')[k]))/.55)); i.box(-.52+.32*k,-.18+.32*k,2.42,2.43,.03,.40,'fabric',c=tuple(np.array(C(('B5762F','23303F','E3E0D6')[k]))/.55))
        with i.nosolid(): i.box(-1.5,1.9,2.62,CH,-2.02,-1.9,'plaster#6A1420',skip='zxXY'); art(i,'sg_perdidos',.2,2.95,-1.86,w=2.5,em=True,box_=.04); i.box(-.75,-.45,1.045,1.12,-.05,.15,'brass',bevel=.01); ellipsoid(i,-.1,1.09,.1,.05,.045,.05,'brass',n=10,k=6)
        with i.solid('stone'): i.box(-1.52,-1.42,0,CH,-2.41,-.3,'plaster#6A1420')
        g.lt(.2,2.5,-.6,700,(1,.86,.66),4)
    # lantern of the "Cine Farol" and lobby furniture
    with i.nosolid(): lantern(i,-59,Y1+CH-.25,9.4,h=1.7,mat='brass',glow='em_soft'); i.tube([(-59,Y1+CH-.25,9.4),(-59,Y1+CH,9.4)],.03,'brass',n=6)
    for k in range(3): g.p('queue_barrier',-62+k*2.4,Y1,11.4,0)
    g.p('ph:ottoman',-66.0,Y1,10.2,.2); g.p('ph:ottoman',-52.4,Y1,8.8,-.2); g.p('plant_pot_d',-49.45,Y1,13.6); g.p('plant_pot_d',-68.2,Y1,15.2); g.p('vending_machine',-67.0,Y1,15.3,PI); g.p('arcade_cabinet',-65.6,Y1,15.2,PI)
    for x in(-55.2,-62.8):                                                                                  # ticket machines
        with i.at(x,Y1,7.7,yaw=PI):
            with i.solid('metal'): i.box(-.28,.28,0,1.55,-.14,.14,'metal_paint#6A1420',bevel=.02,skip='y')
            i.panel((-.22,1.0,.22,1.45),'em_soft',.145,solid=False); i.box(-.2,.2,.72,.84,.14,.17,'steel',solid=False)
    # --- staff stair (left of the lobby), freight stair, corridor, control room
    LW='plaster#CFCBBE'; DD='plaster#5E7466'; CEI=2.95
    def pwall(a,b,mat,y0,y1,holes=()):
        """one-sided wall a->b (visible from the right) between absolute heights with rectangular holes (s0,s1,ya,yb)"""
        with i.solid('stone'),i.face(a,b): i.panel(sbox(0,y0,math.dist(a,b),y1).difference(unary_union([sbox(*(h[0],h[2],h[1],h[3])) for h in holes]) if holes else Polygon()),mat,0,grid=2.6)
    def shaft(xa,xb,west,east):
        """staircase box: L-5 landing at the north end, flight down to the south"""
        pwall((xa,ZI),(xa,6.2),LW,Y2,Y1+3.,west); pwall((xb,6.2),(xb,ZI),LW,Y2,Y1+3.,east); pwall((xa,6.2),(xb,6.2),LW,Y2,Y1+3.)
        with i.nosolid(): i.floor((xa,6.2,xb,ZI),Y1+3.0,WHT,down=True,grid=2.6)
        with i.solid('stone'):
            i.floor((xa,6.2,xb,ZI),Y2+.01,'concrete_floor',grid=2.8); i.box(xa,xb,Y1-.22,Y1+.01,6.2,7.3,'concrete_floor')
            with i.at((xa+xb)/2,Y2,14.1): i.stairs(xb-xa,28,5/28,6.8/28,'concrete_floor')
        with i.nosolid():
            i.quad((xb,Y2-.25,14.35),(xa,Y2-.25,14.35),(xa,Y1-.22,7.3),(xb,Y1-.22,7.3),WHT,nv=4)
            for x,s in((xa+.07,1),(xb-.07,-1)): i.tube([(x,Y2+.92,14.1),(x,Y1+.92,7.3),(x,Y1+.92,6.6)],.022,'metal_paint#E3A91C',n=6); [i.tube([(x-.07*s,Y2+.92+5*q,14.1-6.8*q),(x,Y2+.92+5*q,14.1-6.8*q)],.010,'steel',n=4) for q in(.1,.5,.9)]
    xa,xb,xa2,xb2=XL+t,XS-.08,-71.86,XF-t; op_=(ZI-15.70,ZI-14.15,Y2-1,Y2+2.35)
    shaft(xa,xb,[op_,(ZI-7.39,ZI-6.43,Y1,Y1+2.12)],[]); shaft(xa2,xb2,[(ZI-7.27,ZI-6.27,Y1,Y1+2.12)],[(14.15-6.2,15.70-6.2,Y2-1,Y2+2.35)])
    CX0,CX1=XF-t,XL+t; ZC=13.72                                                                             # corridor
    with i.solid('stone'): i.floor((CX0,ZC,CX1,ZI),Y2+.01,'w:floor_concrete_polished',grid=2.8)
    with i.nosolid(): i.floor((CX0,ZC,CX1,ZI),Y2+CEI,'plaster#BEBBB0',down=True,grid=2.8)
    pwall((CX0,ZI),(CX0,ZC),LW,Y2,Y2+CEI,[(ZI-15.70,ZI-14.15,Y2-1,Y2+2.35)]); pwall((CX1,ZC),(CX1,ZI),LW,Y2,Y2+CEI,[(14.15-ZC,15.70-ZC,Y2-1,Y2+2.35)])
    with i.solid('stone'),i.face((CX0,ZC),(CX1,ZC),Y2):
        W_=CX1-CX0; dx=-56-CX0; dy=-66-CX0; P=sbox(0,0,W_,CEI).difference(unary_union([sbox(dx-.5,-1,dx+.5,2.12),sbox(dy-.5,-1,dy+.5,2.12)])); i.panel(P.intersection(sbox(0,0,W_,1.25)),DD,0,grid=2.6); i.panel(P.intersection(sbox(0,1.25,W_,CEI)),LW,0,grid=2.6)
        for q in(dx,dy): i.prism(sbox(q-.60,0,q+.60,2.22).difference(sbox(q-.5,-.1,q+.5,2.12)),-.14,.03,DKM,solid=False)
        art(i,'sg_control',dx,2.42,.03,w=.9,box_=.02); art(i,'sg_personal',dy,2.38,.03,box_=.02)
    with i.nosolid():
        for zz,r_,mt in((14.0,.07,'metal_paint#B3231C'),(14.25,.05,'steel'),(14.45,.05,'steel')): i.tube([(CX0+.02,Y2+2.75,zz),(CX1-.02,Y2+2.75,zz)],r_,mt,n=7)
        i.box(CX0,CX1,Y2+2.62,Y2+2.66,14.75,15.15,'metal_paint#grey',skip='xX')
        for x in(-66.5,-61,-55.5,-51): i.box(x-.6,x+.6,Y2+CEI-.10,Y2+CEI-.04,15.35,15.50,'metal_paint#white'); i.floor((x-.56,15.37,x+.56,15.48),Y2+CEI-.105,'em_cool',down=True)
    for x in(-64,-53): g.lt(x,Y2+2.5,15.0,900,(.93,.97,1.),6)
    for xm in((xa+xb)/2,(xa2+xb2)/2):
        with i.nosolid(): i.box(xm-.5,xm+.5,Y1+2.90,Y1+2.98,6.6,6.75,'metal_paint#white'); i.floor((xm-.46,6.62,xm+.46,6.73),Y1+2.895,'em_cool',down=True)
        g.lt(xm,Y1+2.6,7.6,800,(.93,.97,1.),6)
    g.zone('corredor',(CX0,ZC,CX1,ZI),Y2,CEI); g.zone('escalera_personal',(xa,6.2,xb,ZI),Y2,8.); g.zone('escalera_carga',(xa2,6.2,xb2,ZI),Y2,8.)
    g.p('fire_extinguisher',-58.4,Y2+.0,13.95,0); g.p('fire_hose_cabinet',-60.2,Y2+1.4,ZC+.01,0,hang=True); g.p('exit_sign',-70.4,Y2+2.6,ZI-.02,PI,hang=True); g.p('electric_cabinet',-51.0,Y2,14.0,0); g.p('ph:cardboard_boxes',-64.0,Y2,14.4,.1); g.p('security_camera',-49.4,Y2+2.7,ZC+.02,0,hang=True)
    lf=leaf('puerta_metal_control',.98,2.10,'metal_paint#17324D',style='flush',handle='steel'); lf._solid='metal'; g.door('control',-56.49,Y2,ZC-.06,0,.98,2.10,lf,open=-1.5,note='security control room')
    lf=leaf('puerta_metal_deposito',.98,2.10,'metal_paint#5E7466',style='flush',handle='steel'); lf._solid='metal'; g.door('deposito',-66.49,Y2,ZC-.06,0,.98,2.10,lf,locked=True)
    KX0,KX1,KZ0,KZ1=-62.4,-50.2,6.35,ZC-.12; KW='plaster#3B4147'                                            # control room
    with i.solid('stone'): i.floor((KX0,KZ0,KX1,KZ1+.13),Y2+.012,'w:floor_vinyl',grid=2.8,c=(.55,.57,.60))
    with i.nosolid(): i.floor((KX0,KZ0,KX1,KZ1),Y2+3.3,'w:ceiling_tile_acoustic',down=True,grid=2.8,c=(.7,.7,.72))
    vwall(i,(KX0,KZ0),(KX1,KZ0),Y2,Y2+3.3,KW); vwall(i,(KX1,KZ0),(KX1,KZ1),Y2,Y2+3.3,KW); vwall(i,(KX0,KZ1),(KX0,KZ0),Y2,Y2+3.3,KW)
    q=KX1+56; vwall(i,(KX1,KZ1),(KX0,KZ1),Y2,Y2+3.3,KW,[(q-.5,q+.5,2.12)])
    for r_ in range(2):
        for k in range(6): g.p('tv_wall',-60.6+k*1.30,Y2+1.55+.78*r_,KZ0+.05,0,hang=True)
    with i.nosolid(): i.box(-61.4,-53.4,Y2+1.05,Y2+2.75,KZ0,KZ0+.04,'plastic_black'); i.box(-61.4,-53.4,Y2+.98,Y2+1.02,KZ0,KZ0+.08,'em_teal')
    for k in range(4):
        x=-60.4+k*2.05; g.p('desk_office',x,Y2,9.2,PI); [g.p('monitor',x+s*.36,Y2+.67,9.05,PI*0+s*.12*-1) for s in(-1,1)]; g.p('keyboard',x,Y2+.67,9.45,0); g.p('office_chair',x+.1*(k%2),Y2,10.05,PI+.3*(k-1.5)*.4)
    for k in range(3): g.p('server_rack',KX0+.55,Y2,7.2+k*.72,PI/2)
    g.p('filing_cabinet',KX1-.35,Y2,7.0,-PI/2); g.p('filing_cabinet',KX1-.35,Y2,7.55,-PI/2); g.p('whiteboard',KX1-.03,Y2+1.6,10.0,-PI/2,hang=True); g.p('locker_row',-61.4,Y2,KZ1-.28,PI); g.p('sofa_b',-52.0,Y2,12.8,PI+.0); g.p('trash_can',-59.4,Y2,10.6); g.p('ph:coffee_table_industrial',-52.0,Y2,11.6)
    with i.nosolid(),i.face((KX1,KZ1),(KX0,KZ1),Y2): art(i,'cartelera',9.2,1.9,.02,w=1.8,frame=DKM)
    for x in(-59,-54): g.lt(x,Y2+2.7,10.6,520,(.80,.90,1.),6)
    with i.nosolid(): [i.floor((x-.3,10.3,x+.3,10.9),Y2+3.29,'em_cool',down=True) for x in(-59,-54)]
    g.zone('control',(KX0,KZ0,KX1,KZ1),Y2,3.3)
    N=g.np; N('cinema',-53.4,Y1,12.0,'counter',0.,['cine_entrada']); N('cine_entrada',-59,Y1,7.6,links=[entry]); N('stairs_down',-47.6,Y1,6.9,'stairs',0.,['cinema']); N('stairs_foot',-47.6,Y2,15.0,links=['stairs_down']); N('control_door',-56,Y2,14.7,'door',PI,['stairs_foot']); N('control',-56,Y2,11.8,'room',PI,['control_door']); N('corridor_w',-68,Y2,14.8,links=['control_door']); N('freight_foot',-70.4,Y2,15.0,links=['corridor_w']); N('freight_top',-70.4,Y1,6.8,links=['freight_foot'])
# ------------------------------------------------------------------------------------------------------------------------------------------------------
def dock(g,YARD,RC,ry,RW,COV):
    m,B=g.m,g.B; YD=-5.9; CON='concrete_worn'; n=len(RC)
    with m.solid('concrete'): m.floor(YARD.buffer(.02),YD,'w:concrete_road',grid=3.2)
    def rw(a,b,P,mt=GRC):
        with m.solid('stone'),m.face(a,b): m.panel(P,mt,0,grid=2.8)
    rw((-92,-8),(-72,-8),sbox(0,YD,20,.0),'concrete_board'); rw((-72,12),(-92,12),sbox(0,YD,20,.0),'concrete_board')
    za,zb=-6.05,1.6; rw((-92,12),(-92,-8),sbox(0,YD,20,0).difference(sbox(12-zb,YD-1,12-za,-.34)),'concrete_board')
    dz=6.77; P=sbox(0,YD,20,-.0).difference(sbox(dz+8-.52,Y1,dz+8+.52,Y1+2.14)); rw((-72,-8),(-72,12),P,GRC)
    with m.face((-72,-8),(-72,12)):
        with m.nosolid():
            for z in(6.6,10.6): m.panel((z-1.6,Y1,z+1.6,Y1+2.9),'shutter#8A8F8C',.03); m.prism(sbox(z-1.72,Y1,z+1.72,Y1+3.22).difference(sbox(z-1.6,Y1-1,z+1.6,Y1+2.9)),0,.12,'metal_paint#E3A91C'); [m.box(z+s*1.35-.12,z+s*1.35+.12,Y1-.62,Y1-.12,3.2,3.34,'rubber') for s in(-1,1)]
            art(m,'sg_anden',8.6,Y1+3.95,.05,w=3.2,box_=.04); m.prism(sbox(dz+8-.62,Y1,dz+8+.62,Y1+2.24).difference(sbox(dz+8-.52,Y1-1,dz+8+.52,Y1+2.14)),-.14,.03,DKM); art(m,'sg_personal',dz+8,Y1+2.5,.03,box_=.02)
            for z in(4.6,8.6,12.6): m.box(z-.35,z+.35,Y1+3.45,Y1+3.55,.02,.30,DKM); m.floor((z-.3,.05,z+.3,.26),Y1+3.445,'em_cool',down=True)
    lf=leaf('puerta_metal_anden',1.0,2.10,'metal_paint#5E7466',style='flush',handle='steel'); lf._solid='metal'; g.door('dock_door',-72.07,Y1,dz-.5,-PI/2,1.0,2.10,lf,open=1.6,note='freight stair to the loading platform')
    with m.solid('concrete'): m.box(-75.2,-72.,YD,Y1,-2.6,10.4,CON,skip='yX',bevel=.015); 
    with m.solid('concrete'),m.at(-73.6,YD,11.85): m.stairs(3.0,5,.18,.29,CON,side=CON)
    with m.nosolid():
        m.box(-75.215,-75.1,Y1-.16,Y1+.012,-2.6,10.4,'metal_paint#E3A91C',skip='y'); [m.box(-75.22,-75.09,Y1-.161,Y1+.014,z,z+.35,'metal_paint#black',skip='y') for z in np.arange(-2.4,10.2,.8)]
        for x0,x1,z0,z1 in((-91.5,-76,-2.0,-1.88),(-91.5,-76,2.0,2.12),(-91.5,-76,6.0,6.12)): m.box(x0+6,x1,YD,YD+.006,z0,z1,'metal_paint#E3A91C',skip='y')
        for k in range(2):                                                                                  # waste containers
            with m.at(-84+k*2.6,YD,10.8,yaw=PI): m.box(-1.05,1.05,.18,1.25,-.55,.55,'metal_paint#2E5D4B',bevel=.03); m.box(-1.1,1.1,1.25,1.32,-.6,.62,'metal_paint#24483A',bevel=.02); [m.cyl(sx*.85,sz*.4,.09,0,.18,'rubber',n=8) for sx in(-1,1) for sz in(-1,1)]; m.wbox(-1.1,1.1,0,1.3,-.6,.6,'metal')
    for p in(('pallet_boxes',-73.0,Y1,9.3,.1),('pallet_boxes',-73.1,Y1,4.6,-.1),('forklift',-77.4,YD,-5.2,PI/2+.2),('ph:cardboard_boxes',-72.7,Y1,2.9,.3),('trash_bags',-88.8,YD,10.9,.4),('traffic_cone',-76.3,YD,-1.4,0),('traffic_cone',-76.4,YD,3.6,0),('crate_wood',-73.0,Y1,-1.6,.2),('ph:barrel_wood_old',-90.9,YD,8.6,0)): g.p(*p)
    for z in(-3,4,9): g.lt(-73,-1.5,z,1400,(.93,.97,1.),8,'night')
    # parapet round the pit
    pf=[(-.12,-.35),(.12,-.35),(.12,.98),(-.12,.98),(-.12,-.35)]; cp=[(-.16,.98),(.16,.98),(.16,1.05),(-.16,1.05),(-.16,.98)]
    for path in([(-72.3,12.12),(-92.12,12.12),(-92.12,3.6)],[(-92.12,-8.12),(-72.3,-8.12)]): m.sweep(pf,path,WHT,solid=True,maxseg=3.); m.sweep(cp,path,GRC)
    # ramp
    d=np.gradient(RC,axis=0); d/=np.hypot(*d.T)[:,None]; nr=np.column_stack([-d[:,1],d[:,0]]); R_=RC+nr*RW; L_=RC-nr*RW; row=lambda P,y:np.column_stack([P[:,0],y,P[:,1]])
    with m.solid('concrete'):
        m.loft(np.array([row(R_,ry),row(RC,ry),row(L_,ry)]),'w:concrete_road',solid=True); q=m.parts[-1]; 
        if q['n'][:,1].mean()<0: q['n']*=-1; q['i']=q['i'][:,[0,2,1]]; sf,wp,wi=m.walk[-1]; m.walk[-1]=(sf,wp,wi[:,[0,2,1]])
        for P,sg in((R_,-1),(L_,1)):
            m.loft(np.array([row(P,ry-.05),row(P,ry*.5),row(P,np.full(n,.0))]),'concrete_board',solid=True); q=m.parts[-1]; w=np.tile(nr*sg,(3,1)); 
            if (q['n'][:,[0,2]]*w).sum()<0: q['n']*=-1; q['i']=q['i'][:,[0,2,1]]
    dep=-ry; op=[k for k in range(n) if dep[k]>.45 and not COV.buffer(.3).contains(Point(*RC[k]))]
    if len(op)>1: 
        for P,s in((R_,1),(L_,-1)): q=[tuple(P[k]+nr[k]*s*.12) for k in op]; m.sweep(pf,q,WHT,solid=True,maxseg=3.); m.sweep(cp,q,GRC)
    CV=COV.difference(sbox(-92.35,-20,-60,20))
    with m.solid('stone'): m.extrude(CV,-.34,.0,WHT,top='w:plaza_granite',bot=WHT,grid=2.4)
    k0=min(range(n),key=lambda k:CV.distance(Point(*RC[k])) if RC[k][0]<-100 else 99); a=RC[k0]-d[k0]*.25; nn=nr[k0]
    p0,p1=a-nn*(RW+.35),a+nn*(RW+.35); f=np.array([-(p1-p0)[1],(p1-p0)[0]]); 
    if np.dot(f,-d[k0])<0: p0,p1=p1,p0
    with m.face(tuple(p0),tuple(p1)): 
        with m.solid('stone'): m.box(0,2*RW+.7,-.62,1.0,-.12,.12,WHT)
        art(m,'sg_anden',RW+.35,.42,.14,w=3.0,box_=.02); [m.tube([(RW+.35+s*2.2,-.62,.1),(RW+.35+s*2.2,-.95,.1)],.01,'steel',n=4) for s in(-1,1)]; m.tube([(RW+.35-2.6,-.98,.1),(RW+.35+2.6,-.98,.1)],.05,'metal_paint#E3A91C',n=8)
    for k in range(k0+3,n-2,5):
        with m.nosolid(): x,z=RC[k]; m.box(x-.5,x+.5,-.40,-.34,z-.07,z+.07,'metal_paint#white'); m.floor((x-.46,z-.05,x+.46,z+.05),-.405,'em_cool',down=True)
        g.lt(x,-.7,z,900,(.93,.97,1.),7,'night')
    e=len(RC)//2; N=g.np; N('dock',-83.5,YD,3.2,'vehicle',math.atan2(-9,-4),['dock_door']); N('dock_door',-73.3,Y1,dz,'door',-PI/2,['freight_top']); N('ramp_foot',float(RC[-1][0])-1,float(ry[-1]),float(RC[-1][1])-.4,'drive',math.atan2(*(-d[-1])),['dock']); N('ramp_mid',float(RC[e][0]),float(ry[e]),float(RC[e][1]),'drive',math.atan2(*(-d[e])),['ramp_foot']); N('ramp_top',float(RC[0][0]),float(ry[0]),float(RC[0][1]),'drive',math.atan2(*(-d[0])),['ramp_mid'])
# ------------------------------------------------------------------------------------------------------------------------------------------------------
def fix_up(m,ref):
    q=m.parts[-1]
    if (q['n']*np.asarray(ref,float)).sum()<0: q['n']*=-1; q['i']=q['i'][:,[0,2,1]]
def wingroof(m,a,b,z0=16.25,z1=24.0,y0=-.98,rise=.95,M=None):
    """long dark curved roof over the sea terraces, slatted soffit, tapering front edge"""
    xs=np.linspace(a,b,max(2,int((b-a)/2.4))+1); t=np.linspace(0,1,9); zz=z0+(z1-z0)*t; yy=y0+rise*np.sin(t*PI*.62)/math.sin(PI*.62); up=lambda dy:np.array([[(x,y+dy*(1-.65*s),z) for x in xs] for z,y,s in zip(zz,yy,t)])
    with m.nosolid(): 
        m.loft(up(.20),'metal_paint#33383A'); fix_up(m,(0,1,0)); m.loft(up(0.),'w:wood_slats'); fix_up(m,(0,-1,0)); G=up(.20); H=up(0.); m.loft(np.array([G[-1],H[-1]]),DKM); fix_up(m,m.M[:3,:3]@np.array([0,0,1])); m.loft(np.array([G[0],H[0]]),DKM); fix_up(m,m.M[:3,:3]@np.array([0,0,-1]))
        for k,s in((0,-1),(-1,1)): m.loft(np.array([G[:,k],H[:,k]]),DKM); fix_up(m,m.M[:3,:3]@np.array([s,0,0]))
        for x in np.arange(a+1.2,b,6.6): m.tube([(x,-4.98,20.72),(x,yy[5]-.02,zz[5])],.055,'steel_dark',n=8); m.tube([(x,-2.2,20.72),(x,yy[2]-.02,zz[2])],.035,'steel_dark',n=6); m.tube([(x,-2.2,20.72),(x,yy[7]-.02,zz[7])],.035,'steel_dark',n=6)
    [m.wbox(x-.06,x+.06,-5,-1,20.66,20.78,'metal') for x in np.arange(a+1.2,b,6.6)]
def roofs(g,rs,R0):
    m,B=g.m,g.B
    # theatre block on the west roof
    x0,x1,z0,z1,H=-70.,-50.5,5.0,15.3,5.6
    with m.solid('stone'):
        for a,b,mt in(((x1,z1),(x1,z0),RST),((x0,z0),(x0,z1),WHT)): 
            with m.face(a,b): m.panel((0,0,math.dist(a,b),H),mt,0,grid=2.6)
        for a,b in(((x0,z1),(x1,z1)),((x1,z0),(x0,z0))):
            with m.face(a,b): 
                L=x1-x0; ho=[circle(3+k*4.4,3.0,.62,18) for k in range(4)]; m.panel(sbox(0,0,L,H).difference(unary_union([Polygon(h) for h in ho])),WHT,0,grid=2.6)
                with m.nosolid(): [m.prism(Polygon(circle(3+k*4.4,3.0,.74,18)).difference(Polygon(circle(3+k*4.4,3.0,.60,18))),-.16,.07,'brass',smooth=30) or m.panel(circle(3+k*4.4,3.0,.60,18),'em_win' if k%2 else 'glass_win',-.12) for k in range(4)]; m.box(0,L,.0,.35,0,.05,GRC)
        m.floor((x0,z0,x1,z1),H-.35,'w:roof_gravel',grid=3.4)
    with m.nosolid(): m.sweep([(0,-.02),(.10,-.02),(.10,.32),(-.22,.32),(-.22,-.4)],ring_xz(sbox(x0,z0,x1,z1)),GRC,closed=True,y=H,maxseg=4.)
    with m.face((x1,z1),(x1,z0)):
        art(m,'m_escotilla',5.15,4.35,.12,w=6.4,em=True,box_=.10,boxmat=DKM)
        with m.nosolid():
            m.box(1.4,8.9,3.02,3.18,0,1.7,DKM,bevel=.03); [ellipsoid(m,x,3.0,1.45,.032,.032,.032,'em_warm',n=6,k=4) for x in np.arange(1.7,8.8,.5)]
            for k in range(3):
                q=2.6+k*2.55; m.prism(sbox(q-.95,0,q+.95,2.5).difference(sbox(q-.84,-.1,q+.84,2.38)),0,.08,'brass'); 
                for s in(-1,1): m.box(*sorted((q+s*.01,q+s*.83)),.02,2.37,0,.05,'wood_dark',bevel=.01,skip='z'); m.panel(circle(q+s*.42,1.6,.2,14),'glass_win',.055); m.prism(Polygon(circle(q+s*.42,1.6,.25,14)).difference(Polygon(circle(q+s*.42,1.6,.2,14))),.05,.075,'brass'); m.tube([(q+s*.08,.9,.05),(q+s*.08,.9,.11),(q+s*.08,1.3,.11),(q+s*.08,1.3,.05)],.014,'brass',n=5)
            art(m,'poster_medianoche',.72,1.7,.07,w=1.0,em=True,box_=.05,frame='brass'); art(m,'poster_marea',9.58,1.7,.07,w=1.0,em=True,box_=.05,frame='brass')
        g.lt(5,2.7,1.2,1300,(1,.8,.5),7,'night')
    for x,z in((-66,9),(-62,12),(-56,8.5)): g.p('ac_roof',x,H-.35,z,0)
    # lawns with a white rim, benches, binoculars
    def lawn(P,h=.42):
        for q in polys(P):
            with m.solid('stone'): m.extrude(q.difference(q.buffer(-.28)),0,h,WHT,bevel=.02,smooth=30)
            with m.solid('grass'): m.floor(q.buffer(-.26),lambda x,z,q=q:h-.06+np.minimum(shapely.distance(shapely.points(x,z),q.exterior)*.22,.55),'w:grass_lawn',grid=1.4)
    rr=lambda a,b,c,d,r:Polygon(rrect(a,b,c,d,r,6))
    lawn(rr(-40.2,5.6,-19.0,12.4,3.2)); 
    with m.at(40,0,0,yaw=WA): lawn(rr(13.4,5.4,32.6,12.2,3.2))
    for k in range(3): g.p('bench_wood',-37.5+k*7.5,0,13.6,0); 
    g.p('viewpoint_binocular',-33.5,0,15.2,0); g.p('viewpoint_binocular',-22.,0,15.2,0); g.p('bin_street',-29.6,0,13.4)
    for k,(sp,x,z,s) in enumerate((('palm_washingtonia',-35.5,9,.75),('palm_washingtonia',-25,9.2,.85),('shrub_a',-38,8,.9),('hibiscus',-30.5,9.4,1.),('agave',-28.6,7.4,.9),('agave',-32.6,10.6,.8),('shrub_b',-21.6,8.4,.9))): B.plant(sp,x,z,.7,scale=s)
    for sp,x,z,s in(('palm_washingtonia',18,9,.8),('palm_washingtonia',27.5,8.6,.7),('hibiscus',22.6,8.8,1.),('agave',15.8,8,.9),('agave',30.2,9.6,.8),('shrub_a',24.8,10.2,.9)): q=w2(x,z); B.plant(sp,q[0],q[1],.7,scale=s)
    # east roof: timber deck with pergolas
    with m.solid('wood'): m.box(17.6,33.6,.0,.10,5.2,14.4,'wood_deck',skip='y',bevel=.01)
    for x in(20.6,30.0): g.p('pergola',x,.10,9.6,0)
    for k,(x,z) in enumerate(((20.2,8.4),(21.4,11.2),(29.6,8.6),(30.9,11.4))): terr_set(g,x,z,.10,4,seed=k,umb=False)
    for x in(25.2,): g.p('planter_round',x,.1,9.8); g.p('bench_concrete',x,.1,12.6); g.p('viewpoint_binocular',x+1.5,0,15.1)
    # dark curved roofs over the terraces, blue sail over the gap
    wingroof(m,-45.8,-17.2); wingroof(m,17.0,34.4)
    with m.at(40,0,0,yaw=WA): wingroof(m,12.6,33.6,z1=23.4)
    with m.nosolid():
        A,Bq,Cq,Dq=np.array([35.6,.10,8.4]),np.array([w2(11.2,8.0)[0],-.9,w2(11.2,8.0)[1]]),np.array([w2(11.4,20.)[0],.05,w2(11.4,20.)[1]]),np.array([35.6,-.9,21.0]); G=np.array([[(1-u)*(1-v)*A+u*(1-v)*Bq+u*v*Cq+(1-u)*v*Dq-np.array([0,.55*math.sin(PI*u)*math.sin(PI*v),0]) for u in np.linspace(0,1,11)] for v in np.linspace(0,1,11)])
        with fab(m,'3E7FB0'): m.loft(G,'fabric'); fix_up(m,(0,1,0)); m.loft(G-[0,.01,0],'fabric'); fix_up(m,(0,-1,0))
        for p in(A,Bq,Cq,Dq): m.cyl(p[0],p[2],.06,Y1,p[1]+.1,'steel',n=8,solid=False)
    # park side: palms in planters, lamps, benches
    for x in(-66,-57,-48,-39,36.):
        with m.solid('stone'): m.extrude(rr(x-1.,-11.9,x+1.,-9.9,.4),0,.5,WHT,top='w:mulch',bevel=.02,smooth=30)
        B.plant('palm_washingtonia',x,-10.9,.48,scale=1.); B.plant('grass_clump_a',x+.5,-10.5,.48,scale=.7); B.plant('agave',x-.5,-11.3,.48,scale=.5)
    with g.at(40,0,0,yaw=WA):
        for x in(14,24,34,44):
            with m.solid('stone'): m.extrude(rr(x-1.,-11.9,x+1.,-9.9,.4),0,.5,WHT,top='w:mulch',bevel=.02,smooth=30)
            q=m.pt((x,.48,-10.9))[0]; B.plant('palm_washingtonia',q[0],q[2],.48,scale=1.05); B.plant('shrub_a',q[0]+.4,q[2]+.4,.48,scale=.5)
            g.p('bench_wood',x+4.6,0,-8.4,0) if x<44 else None
        for x in(9,20,31,42,52): g.p('street_lamp_park',x,0,-13.4,0); g.lt(x,3.6,-13.4,1500,r=9,when='night')
    for x in(-61.5,-52.5,-44): g.p('bench_wood',x,0,-8.2,0)
    for x in(-70,-62,-53,-43,-36,37.5): g.p('street_lamp_park',x,0,-13.6,0); g.lt(x,3.6,-13.6,1500,r=9,when='night')
# ------------------------------------------------------------------------------------------------------------------------------------------------------
def plaza(g,rs,BOW):
    m,B=g.m,g.B; rr=lambda a,b,c,d,r:Polygon(rrect(a,b,c,d,r,6))
    q=0
    for x in np.arange(-43.2,-18,4.1):
        for z in(18.9,23.0): 
            if rs.rand()<.93: terr_set(g,x+(.9 if z>20 else 0),z,Y2,3+(q%2),seed=q); 
            q+=1
    for x in np.arange(19.2,34,4.3): terr_set(g,x,22.8,Y2,3,seed=q); q+=1
    with g.at(40,0,0,yaw=WA):
        for x in(26,30.4,38,43.5,49): terr_set(g,x,21.2,Y2,3,seed=q); q+=1
        for x in(36.8,41.,45.4,49.8): terr_set(g,x,16.6,Y1,4,seed=q); terr_set(g,x+1.4,12.2,Y1,3,seed=q+3); q+=1
        g.p('planter_concrete',35.4,Y1,8.6,PI/2); g.p('planter_concrete',52.8,Y1,8.6,PI/2); g.p('viewpoint_binocular',44,Y1,19.3)
        for x in(14.5,18.5,22.5,26.,30,33): tset(g,x-1.,18.3,Y1,4,.2*(x%3),seed=int(x),table='table_restaurant_4')
        # street of the wing
        for x in(30.,41.):
            with m.solid('stone'): m.extrude(rr(x-1.6,-1.0,x+1.6,1.0,.95),Y2,Y2+.46,WHT,top='w:mulch',bevel=.03,smooth=40)
            p=m.pt((x,0,0))[0]; B.plant('ficus_topiary',p[0],p[2],Y2+.44,scale=.62); B.plant('grass_clump_b',p[0]+.8,p[2]+.3,Y2+.44,scale=.7); B.plant('shrub_a',p[0]-.8,p[2]-.3,Y2+.44,scale=.55); g.p('bench_wood',x,Y2,1.62,0); g.p('bench_wood',x,Y2,-1.62,PI)
        g.p('bin_street',35.2,Y2,4.9,PI); g.p('kiosk_snack',47.,Y2,0,-PI/2)
    for x in np.arange(-43.4,-18,4.6): tset(g,x,18.6,Y1,4,.1*(x%3),seed=int(-x),table='table_restaurant_4')
    for x in(18.,22.4,26.8,31.2): tset(g,x,18.4,Y1,4,.1,seed=int(x),table='table_restaurant_4')
    # planters with palms and benches along the terrace, middle left free
    for s in(-1,1):
        for z in(20.5,28.5,36.):
            x=s*(12.6 if z<34 else 9.6)
            with m.solid('stone'): m.extrude(rr(x-1.05,z-1.05,x+1.05,z+1.05,.5),Y2,Y2+.50,WHT,top='w:mulch',bevel=.03,smooth=40)
            B.plant('palm_washingtonia',x,z,Y2+.48,scale=.72+.05*(z%3)); B.plant('agave',x+.55,z+.55,Y2+.48,scale=.5); B.plant('grass_clump_a',x-.5,z-.5,Y2+.48,scale=.6)
            g.p('bench_wood',x,Y2,z+2.5,PI/2 if s<0 else -PI/2) if z<34 else None
        g.p('bin_street',s*14.6,Y2,24.6,-s*PI/2)
        for z,dx in((24.5,0),(32.5,0)):                                                                      # tall lamps: white mast, twin heads
            x=s*14.9; 
            with m.nosolid(): m.cyl(x,z,.07,Y2,Y2+5.2,'metal_paint#white',n=10,r1=.05); [m.tube([(x,Y2+5.1,z),(x-s*.0,Y2+5.35,z+e*.55),(x,Y2+5.35,z+e*.95)],.03,'metal_paint#white',n=6) for e in(-1,1)]; [ellipsoid(m,x,Y2+5.28,z+e*.95,.24,.07,.24,'em_soft',n=12,k=5) for e in(-1,1)]
            m.wbox(x-.08,x+.08,Y2,Y2+3,z-.08,z+.08,'metal'); g.lt(x,Y2+5.1,z,2600,r=13,when='night')
    for x,z in((-6.5,42.4),(0,43.8),(6.5,42.4)): g.p('viewpoint_binocular',x,Y2,z,math.atan2(x,z-20))
    g.p('cart_icecream',10.4,Y2,16.6,-.7); g.p('kiosk_snack',-11.2,Y2,16.2,.8)
    # street furniture
    for x in(-50.,-63.):
        with m.solid('stone'): m.extrude(rr(x-1.8,-1.0,x+1.8,1.0,.95),Y2,Y2+.46,WHT,top='w:mulch',bevel=.03,smooth=40)
        B.plant('ficus_topiary',x,0,Y2+.44,scale=.62); B.plant('grass_clump_b',x+.9,.2,Y2+.44,scale=.7); B.plant('shrub_a',x-.9,-.2,Y2+.44,scale=.55); g.p('bench_wood',x,Y2,1.62,0); g.p('bench_wood',x,Y2,-1.62,PI)
    for x,z,a in((-37.5,5.4,PI),(17.4,-5.4,0),(-56.5,-5.4,0)): g.p('bin_street',x,Y2,z,a)
    for x,z in((-40,3.7),(-55,3.7),(-66,-3.7),(36,-3.7)): g.p('planter_concrete',x,Y1,z,0)
    # string lights over the street
    for k,x in enumerate(np.arange(-64,-36,6.)):
        with m.lod(L0|L1): bulbs(m,(x,-.35,-4.2),(x+3,-.35,4.2),.55,n=9)
    with m.lod(L0|L1): [bulbs(m,(*w2(x,-4.2)[:1],-.35,w2(x,-4.2)[1]),(w2(x+3,4.2)[0],-.35,w2(x+3,4.2)[1]),.55,n=9) for x in(15,21,27)]
def plants(B,g,rs,sk,CUTR,OUT):
    x0,z0,x1,z1=CUTR.bounds; P=[]; D=OUT.buffer(1.1); IN=CUTR.buffer(-.8)
    for _ in range(9000):
        x,z=rs.uniform(x0,x1),rs.uniform(z0,z1)
        if not IN.contains(Point(x,z)) or D.contains(Point(x,z)): continue
        if any((x-a)**2+(z-b)**2<4.4 for a,b in P): continue
        P.append((x,z))
        if len(P)>=230: break
    S=('iceplant_mat','agave','shrub_a','iceplant_mat','shrub_b','grass_clump_a','iceplant_mat','grass_clump_b','reed_cliff','agave')
    for k,(x,z) in enumerate(P): y=float(sk(np.array([x]),np.array([z]))[0]); B.plant(S[rs.randint(len(S))],x,z,y,scale=rs.uniform(.75,1.25))
