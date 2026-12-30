"""Shop units of Farallon Plaza: glazed fronts, shells and furnished interiors by trade.
Every function works in facade space of the unit: X 0..L along the front (seen from the walkway), Y up, shop body towards -Z (depth D), customers at +Z.
G(B) bundles the two meshes (m = exterior model, i = interior model) and transform-aware helpers for props, lights, zones and nav points."""
import contextlib
from kit import *; from parts import *; from stalls import C,fab,FAB,bulbs; from rooms import rug; from market import pr,yaw_of,wax,pk
CH=4.15
WHT='plaster#F0ECE2'; CRM='plaster#E6DCC6'; RST='stucco#C4693F'; DKM='metal_paint#2A2F31'; GRN='metal_paint#20402F'; WOD='wood_brown'; OAK='wood_oak'
class Kit2:
    def __init__(s,B): s.B=B; s.m=B.m; s.i=B.i
    @contextlib.contextmanager
    def at(s,*a,**k):
        with s.m.at(*a,**k),s.i.at(*a,**k): yield s
    @contextlib.contextmanager
    def face(s,p0,p1,y=0):
        with s.m.face(p0,p1,y),s.i.face(p0,p1,y): yield s
    def p(s,id,x,y,z,yaw=0.,**k): pr(s.B,s.m,id,x,y,z,yaw,**k)
    def lt(s,x,y,z,lm,c=(1,.90,.74),r=8,when='always',**k):
        if 'dir' in k: k['dir']=[round(float(v),3) for v in np.asarray(k['dir'],float)@s.m.M[:3,:3].T]
        s.B.light(*s.m.pt((x,y,z))[0],lm,c,r,when=when,**k)
    def np(s,id,x,y,z,kind='path',yaw=0.,links=()): s.B.np(id,*s.m.pt((x,y,z))[0],kind,(yaw+yaw_of(s.m)+PI)%(2*PI)-PI,links)
    def zone(s,id,ring,y,h,kind='room',**k):
        if len(ring)==4 and np.isscalar(ring[0]): x0,z0,x1,z1=ring; ring=[(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
        Q=[s.m.pt((x,y,z))[0] for x,z in ring]; s.B.zones.append(dict(id=id,kind=kind,poly=[[round(float(v[0]),2),round(float(v[2]),2)] for v in Q],y=round(float(Q[0][1]),2),h=round(h,2),**k))
    def door(s,id,x,y,z,yaw,w,h,mesh=None,**k): q=s.m.pt((x,y,z))[0]; s.B.door(id,q[0],q[1],q[2],(yaw+yaw_of(s.m)+PI)%(2*PI)-PI,w,h,mesh,**k)
# --- fronts -------------------------------------------------------------------------------------------------------------------------------------------
def front(g,L,st,brand,door=.5,dw=2.2,H=4.4,gh=2.95,shut=False,sw=4.):
    m=g.m; p=.30; fr=st.get('fr',DKM); a,b=p,L-p; d0=a+(b-a-dw)*door; d1=d0+dw
    with m.solid('stone'): m.box(0,p,0,H,-.34,.03,st.get('pier',WHT),skip='yY'); m.box(b,L,0,H,-.34,.03,st.get('pier',WHT),skip='yY')
    with m.nosolid():
        m.box(a,b,gh+.05,H,-.30,0,st.get('fas',WHT),skip='xXY'); m.box(a,b,gh-.05,gh+.05,-.22,.12,fr,skip='xX')
        hs=H-gh-.05; ys=gh+.74 if H>4 else gh+.05+hs*.5; ws=min(sw,L-1.5,(hs-.04)/.18)
        if brand: art(m,brand,L/2,ys,.075,w=ws,em=True,box_=.07,boxmat=DKM)
        if H>4:
            with m.lod(L0): m.box(L/2-ws/2,L/2+ws/2,gh+1.15,gh+1.19,.0,.20,DKM)
    if shut:
        with m.solid('metal'): m.panel((a,0,b,gh-.05),st.get('sh','shutter#8A8F8C'),-.10)
        return
    for s0,s1 in((a,d0),(d1,b)):
        if s1-s0<.25: continue
        n=max(1,round((s1-s0)/1.7))
        with m.nosolid(),m.lod(MID): m.box(s0,s1,0,.14,-.16,-.04,fr,skip='xX'); [m.box(x-.025,x+.025,.14,gh-.05,-.14,-.06,fr,skip='yY') for x in [s0+(s1-s0)*k/n for k in range(n+1)]]
        with m.lod(MID),m.solid('glass'): m.panel((s0,.14,s1,gh-.05),'glass',-.10)
        with m.lod(L2),m.nosolid(): m.panel((s0,0,s1,gh-.05),'glass_win',-.10)
    with m.nosolid(),m.lod(MID): m.box(d0,d1,2.40,2.46,-.15,-.05,fr); m.panel((d0,2.46,d1,gh-.05),'glass',-.10)
    with m.nosolid(),m.lod(L2): m.panel((d0,0,d1,gh-.05),'glass_win',-.12)
def glazed(m,a,b,mat=WHT,doors=(),gh=3.35,H=5.,sill=.12,fr=DKM,step=1.9,t=.24):
    """glazed outer wall a->b (outside right), full-height panes, band above; doors: list of (x0,x1) left open"""
    L=math.dist(a,b)
    with m.face(a,b):
        with m.nosolid(): m.box(0,L,gh,H,-t,0,mat,skip='xXY')
        xs=[0]+[v for d in sorted(doors) for v in d]+[L]
        for s0,s1 in zip(xs[::2],xs[1::2]):
            if s1-s0<.2: continue
            n=max(1,round((s1-s0)/step))
            with m.solid('stone'): m.box(s0,s1,0,sill,-t,0,mat,skip='xX')
            with m.lod(MID),m.solid('glass'): m.panel((s0,sill,s1,gh),'glass',-t*.5)
            with m.lod(L2),m.nosolid(): m.panel((s0,sill,s1,gh),'glass_win',-t*.5)
            with m.lod(MID),m.nosolid(): [m.box(x-.03,x+.03,sill,gh,-t*.5-.05,-t*.5+.05,fr,skip='yY') for x in [s0+(s1-s0)*k/n for k in range(n+1)]]
        with m.lod(MID),m.nosolid(): [m.box(d[0],d[1],2.45,2.52,-t*.5-.05,-t*.5+.05,fr) or m.panel((d[0],2.52,d[1],gh),'glass',-t*.5) for d in doors]
def blank(m,a,b,mat=WHT,y0=0.,H=5.,t=.24,grid=2.4):
    L=math.dist(a,b)
    with m.face(a,b),m.solid('stone'): m.panel((0,y0,L,H),mat,0,grid=grid); m.panel((0,y0,L,H),mat,-t,grid=None,back=True) if t else None
# --- shell --------------------------------------------------------------------------------------------------------------------------------------------
def shell(g,L,D,st,left='wall',right='wall',back='wall',name=None,h=4.15,lum=2600,z0=-.16):
    i=g.i; t=.08; fl=st.get('fl','w:floor_tile_beige'); wa=st.get('wa',WHT); ac=st.get('ac',wa); ce=st.get('ce',WHT); sk=st.get('sk','metal_paint#dgrey')
    import mats
    with i.solid(mats.get(fl)['surface']): i.floor((t,-D+t,L-t,z0),.01,fl,grid=2.8,uvrot=st.get('uvrot',0))
    with i.nosolid(): i.floor((t,-D+t,L-t,z0-.1),h,ce,down=True,grid=2.8)
    n=max(1,round(D/2.8)); nl=max(1,round(L/2.8))
    with i.solid('stone'):
        if left=='wall': i.quad((t,0,z0),(t,0,-D+t),(t,h,-D+t),(t,h,z0),wa,nu=n,nv=2)
        if right=='wall': i.quad((L-t,0,-D+t),(L-t,0,z0),(L-t,h,z0),(L-t,h,-D+t),wa,nu=n,nv=2)
        if back=='wall': i.quad((t,0,-D+t),(L-t,0,-D+t),(L-t,h,-D+t),(t,h,-D+t),ac,nu=nl,nv=2)
    with i.nosolid(),i.lod(L0|L1):
        if left=='wall': i.box(t,t+.02,0,.12,-D+t,z0-.2,sk,skip='xyzZ')
        if right=='wall': i.box(L-t-.02,L-t,0,.12,-D+t,z0-.2,sk,skip='XyzZ')
        if back=='wall': i.box(t,L-t,0,.12,-D+t,-D+t+.02,sk,skip='xXyz')
        # ceiling: two light slots with a cool or warm strip
        em=st.get('em','em_soft'); nn=max(2,round(L/3.2))
        for k in range(nn): x=L*(k+.5)/nn; i.box(x-.06,x+.06,h-.03,h,-D+1.,z0-1.1,DKM,skip='Y'); i.floor((x-.04,-D+1.05,x+.04,z0-1.15),h-.034,em,down=True)
    col=st.get('lc',(1,.90,.74)); nx=2 if L>12 else 1
    for k in range(nx): g.lt(L*(k+.5)/nx,h-.6,-D*.5,lum/nx*(1.25 if nx>1 else 1),col,max(7,D))
    if name: g.zone(name,(0,-D,L,0),0,h)
# --- goods on shelves ---------------------------------------------------------------------------------------------------------------------------------
def rack(i,w,kind,rs,h=2.3,d=.36,rows=5,mat=OAK,back=None,lit=True,y0=.35,solid=True):
    """wall shelving centred on x, wall at z=0, facing +Z, stocked"""
    if solid: i.wbox(-w/2,w/2,0,h,0,d,'wood')
    with i.nosolid():
        for x in(-w/2,w/2-.03): i.box(x,x+.03,0,h,0,d,mat,skip='z')
        i.panel((-w/2,0,w/2,h),back or mat,.012); i.box(-w/2,w/2,0,y0-.10,0,d,mat,skip='zxX'); i.box(-w/2,w/2,h-.05,h+.03,0,d,mat,skip='z')
        if lit: i.floor((-w/2+.05,d*.55,w/2-.05,d*.55+.05),h-.055,'em_soft',down=True)
        for r in range(rows):
            y=y0+(h-y0-.10)*r/rows; hh=(h-y0-.10)/rows
            i.box(-w/2+.03,w/2-.03,y-.03,y,0,d-.02,mat,skip='zxX' )
            with i.lod(L0|L1): goods(i,-w/2+.07,w/2-.07,y,d-.06,kind,rs,hh-.05)
def goods(i,x0,x1,y,d,kind,rs,hm=.3):
    x=x0
    if kind=='fold':
        while x<x1-.2:
            w=rs.uniform(.22,.30); n=rs.randint(2,1+max(3,int(hm/.055))); c=FAB[rs.randint(len(FAB))]
            for k in range(min(2,1+(n>3))): 
                with fab(i,FAB[(rs.randint(len(FAB)))] if k else c): i.box(x,x+w,y+k*n*.026,y+(k+1)*n*.026-.004,.04,d,'fabric',skip='zy')
            x+=w+.05
    elif kind=='shoe':
        while x<x1-.12:
            c=('2B2623','6B4426','C9B79C','8E2434','F0EDE6','1E3A4C')[rs.randint(6)]
            with pk(i,c):
                for q in(0,.10): i.box(x+q,x+q+.08,y,y+.05,.05,d,'plastic_white',skip='zy'); i.box(x+q,x+q+.08,y+.05,y+.11,.05,d*.5,'plastic_white',skip='zy')
            x+=rs.uniform(.27,.36)
    elif kind=='bottle':
        while x<x1-.05:
            c=('4B2A17','2F5A34','E8E2CF','B5762F','7A1F24','2E8FB3','D9A79B')[rs.randint(7)]; h=min(hm,rs.uniform(.16,.27)); r=.032
            with pk(i,c):
                for zz in((d*.35,d*.75) if rs.rand()<.45 else (d*.6,)):
                    with i.at(x+r,y,zz): i.lathe([(r,0),(r,h*.64),(r*.36,h*.80),(r*.36,h)],5,'plastic_white',solid=False)
            x+=rs.uniform(.11,.19)
    elif kind=='box':
        while x<x1-.08:
            w=rs.uniform(.10,.26); h=min(hm,rs.uniform(.12,.30)); c=('E3342F','F6C927','1E66B4','2E9E4F','F08A24','F4F1EA','7A2E8C','2BA6B8','F2B8C6','5B3A21')[rs.randint(10)]
            with pk(i,c): i.box(x,min(x+w,x1),y,y+h,.05,d,'plastic_white',skip='zy')
            x+=w+rs.uniform(.015,.05)
    elif kind=='toy':
        while x<x1-.15:
            c=('E3342F','F6C927','1E66B4','2E9E4F','F08A24','D94F8A')[rs.randint(6)]; k=rs.randint(4)
            with pk(i,c):
                if k==0: ellipsoid(i,x+.10,y+.10,d*.55,.10,.10,.10,'plastic_white',n=9,k=6)
                elif k==1: i.box(x,x+.2,y,y+.15,.06,d,'plastic_white',skip='zy')
                elif k==2: i.cyl(x+.09,d*.55,.09,y,y+.22,'plastic_white',n=8,r1=.0,cap=False,solid=False)
                else: [i.box(x+.02*q,x+.16-.02*q,y+.06*q,y+.06*(q+1),.10+.02*q,d-.02*q,'plastic_white',skip='zy') for q in range(3)]
            x+=rs.uniform(.21,.30)
    elif kind=='deco':
        while x<x1-.15:
            c=('B5762F','E8E2CF','2E7D6B','1E3A4C','A8283A','C98A2C')[rs.randint(6)]; h=min(hm,rs.uniform(.14,.32)); r=rs.uniform(.05,.09)
            with pk(i,c):
                with i.at(x+r,y,d*.55): i.lathe([(r*.5,0),(r,h*.35),(r*.9,h*.55),(r*.35,h*.8),(r*.5,h),(0,h)],8,'plastic_white',solid=False)
            x+=r*2+rs.uniform(.06,.16)
    elif kind=='bag':
        while x<x1-.2:
            w=rs.uniform(.24,.34); c=('6B4426','2B2623','8E2434','C9A06C','1E3A4C','B5654A')[rs.randint(6)]; h=min(hm-.02,w*.72)
            with pk(i,c): i.box(x,x+w,y,y+h*.72,.06,d*.8,'plastic_white',skip='zy',bevel=.012); i.tube([(x+w*.25,y+h*.72,d*.42),(x+w*.33,y+h,d*.42),(x+w*.67,y+h,d*.42),(x+w*.75,y+h*.72,d*.42)],.008,'plastic_white',n=4)
            x+=w+.07
def racks(g,L,D,kind,rs,side='l',n=3,w=2.0,z=-1.6,gap=.12,**k):
    """row of wall racks on the left (l), right (r) or back (b) wall"""
    for q in range(n):
        if side=='l':
            with g.i.at(.09,0,z-w/2-q*(w+gap),yaw=PI/2): rack(g.i,w,kind,rs,**k)
        elif side=='r':
            with g.i.at(L-.09,0,z-w/2-q*(w+gap),yaw=-PI/2): rack(g.i,w,kind,rs,**k)
        else:
            with g.i.at(z+w/2+q*(w+gap),0,-D+.09): rack(g.i,w,kind,rs,**k)
def till(g,x,z,yaw=0.,n=1,pos=True):
    for k in range(n): g.p('counter_shop',x+k*1.54*math.cos(yaw),0,z-k*1.54*math.sin(yaw),yaw)
    if pos: g.p('pos_terminal',x-.3*math.cos(yaw),1.09,z+.3*math.sin(yaw),yaw+.4)
def tset(g,x,z,y=0.,n=4,yaw=0.,table='table_restaurant_2',chair='chair_restaurant',r=.66,seed=0):
    g.p(table,x,y,z,yaw)
    for k in range(n):
        a=yaw+(k*PI if n==2 else k*PI/2+(0 if table!='table_restaurant_4' else 0)); q=r+.05*math.sin(seed*3.1+k*2.3); j=.15*math.sin(seed*1.7+k*4.1); g.p(chair,x+math.sin(a)*q,y,z+math.cos(a)*q,a+PI+j)
def mirror(i,x,y0,y1,z,yaw,w):
    with i.at(x,0,z,yaw=yaw),i.nosolid(): i.panel((-w/2,y0,w/2,y1),'mirror',.012); i.prism(sbox(-w/2-.03,y0-.03,w/2+.03,y1+.03).difference(sbox(-w/2,y0,w/2,y1)),0,.02,'steel')
# --- trades -------------------------------------------------------------------------------------------------------------------------------------------
STY=dict(
 ropa=dict(fl='wood_oak',wa='plaster#EFE7DB',ac='plaster#D8B49A',pier='w:wood_slats',fr=DKM,fas='plaster#EDE3D6'),
 alpaca=dict(fl='wood_floor',wa='plaster#E8DCC8',ac='plaster#8A5A3C',pier='wood_dark',fr='wood_dark',fas='wood_dark'),
 zapato=dict(fl='carpet#9C9288',wa='plaster#F1ECE2',ac='plaster#7A1F24',pier='w:marble_white',fr='brass',fas='plaster#7A1F24'),
 libro=dict(fl='parquet',wa='plaster#E9E2CF',ac='plaster#1F4B4A',pier='wood_paint#1F4B4A',fr='wood_paint#1F4B4A',fas='wood_paint#1F4B4A'),
 cafe=dict(fl='w:floor_tile_hydraulic',wa='plaster#E8E0D0',ac='w:wall_brick_interior',pier='metal_paint#37474A',fr='metal_paint#37474A',fas='metal_paint#37474A'),
 grano=dict(fl='w:floor_concrete_polished',wa='plaster#DAD6CB',ac='w:wood_slats',pier='metal_paint#20272B',fr='metal_paint#20272B',fas='metal_paint#20272B'),
 helado=dict(fl='w:floor_tile_checker',wa='plaster#DCEFF3',ac='plaster#2E8FB3',pier='plaster#F6F3EA',fr='metal_paint#white',fas='plaster#BFE3EE'),
 tel=dict(fl='w:floor_tile_white',wa='plaster#F4F2F6',ac='plaster#5A2D82',pier='w:alu_panel',fr='steel',fas='w:alu_panel',em='em_cool',lc=(.95,.98,1.)),
 botica=dict(fl='w:floor_tile_white',wa='plaster#F3F6F2',ac='plaster#1F7A5C',pier='plaster#F6F6F2',fr='metal_paint#white',fas='plaster#F6F6F2',em='em_cool',lc=(.95,.98,1.)),
 joya=dict(fl='carpet#3A3F4A',wa='plaster#CFCAC0',ac='velvet#23303F',pier='granite_dark',fr='brass',fas='granite_dark'),
 juguete=dict(fl='w:floor_vinyl',wa='plaster#F9EFC4',ac='plaster#2B4C9B',pier='plaster#F6D34A',fr='metal_paint#2B4C9B',fas='plaster#F6D34A'),
 hogar=dict(fl='w:floor_parquet_herringbone',wa='plaster#EFE8D8',ac='plaster#C9A24A',pier='w:stone_clad_beige',fr=DKM,fas='plaster#F3EAD2'),
 banco=dict(fl='w:floor_marble',wa='plaster#ECE8DE',ac='w:wood_panel',pier='granite_dark',fr='steel_dark',fas='plaster#17324D',em='em_cool',lc=(.97,.98,1.)),
 gym=dict(fl='w:rubber_black',wa='concrete_smooth',ac='plaster#26282B',pier='concrete_board',fr=DKM,fas='metal_paint#17181A',ce='plaster#2B2D30',em='em_cool',lc=(.96,.98,1.)),
 super_=dict(fl='w:floor_tile_white',wa='plaster#F4F3EE',ac='plaster#C8322B',pier='plaster#F4F3EE',fr='metal_paint#white',fas='plaster#C8322B',em='em_cool',lc=(.96,.98,1.)),
 surf=dict(fl='wood_deck',wa='plaster#E7EDE8',ac='plaster#2C6E73',pier='timber',fr='metal_paint#white',fas='timber'),
 deporte=dict(fl='w:floor_vinyl',wa='plaster#F1F3F4',ac='plaster#1D6FA5',pier='w:alu_panel',fr=DKM,fas='plaster#1D6FA5',em='em_cool',lc=(.97,.98,1.)),
 perfume=dict(fl='w:floor_marble',wa='plaster#F6EAEC',ac='plaster#D8B7C0',pier='w:marble_white',fr='brass',fas='plaster#F3E3E6'),
 fogon=dict(fl='terracotta',wa='plaster#F2DDB8',ac='w:wall_brick_interior',pier='w:brick_red',fr='wood_dark',fas='wood_dark'),
 mar=dict(fl='hydraulic_a',wa='plaster#EAF1F0',ac='plaster#0F5C7A',pier='plaster#F6F3EA',fr='wood_paint#1D6FA5',fas='wood_paint#1D6FA5'),
 lina=dict(fl='w:floor_wood_dark',wa='plaster#EFE6CF',ac='plaster#3F5A3C',pier='wood_paint#3F5A3C',fr='wood_paint#3F5A3C',fas='wood_paint#3F5A3C'),
 barber=dict(fl='w:floor_tile_checker',wa='plaster#E7E4DA',ac='tile_kitchen',pier='wood_dark',fr='brass',fas='wood_dark'),
 pan=dict(fl='w:floor_tile_hydraulic',wa='plaster#F4E7CF',ac='w:wall_tile_subway',pier='wood_oak',fr='wood_oak',fas='wood_oak'),
 bol=dict(fl='carpet#2C2350',wa='plaster#3A2F5E',ac='plaster#2C2350',pier='metal_paint#2C2350',fr='chrome',fas='metal_paint#2C2350',ce='plaster#231C3E',lc=(1,.78,.55)),
 cine=dict(fl='w:floor_carpet_red',wa='plaster#3C1518',ac='plaster#6A1420',pier='w:marble_white',fr='brass',fas='plaster#6A1420',ce='plaster#1E1417',lc=(1,.80,.55)),
)
def f_ropa(g,L,D,rs,kind='fold',alp=False):
    i=g.i; racks(g,L,D,kind,rs,'l',3,2.0,mat='wood_dark' if alp else OAK); 
    for k in range(3): g.p('clothes_rack',L-.62,0,-1.9-k*2.0,-PI/2+.0)
    for k in range(2): g.p('clothes_table',L*.46,0,-2.7-k*2.5,.0 if k else .1)
    g.p('mannequin_f',.95,.0,-.75,.2); g.p('mannequin_m',L-.95,0,-.8,-.25); till(g,L-2.2,-D+1.5); mirror(i,L*.40,.25,2.1,-D+.09,0,1.0)
    with i.nosolid(),fab(i,'8E2434' if alp else 'D8752B'): z=-D+1.55; G=np.array([[(.12+t*1.7,y,z+.05*math.sin(t*26)) for t in np.linspace(0,1,22)] for y in(.12,2.25)]); i.loft(G,'fabric'); fx=i.parts[-1]; (fx['n'][:,2].mean()<0) and (fx['n'].__imul__(-1),fx.__setitem__('i',fx['i'][:,[0,2,1]])); i.tube([(.1,2.28,z),(1.85,2.28,z)],.016,'steel',n=6)
def f_zapato(g,L,D,rs):
    for k in range(3): g.p('shoe_wall',.24,0,-1.9-k*2.12,PI/2); g.p('shoe_wall',L-.24,0,-1.9-k*2.12,-PI/2)
    for k in range(2): g.p('ph:ottoman',L*.5,0,-2.8-k*2.2,k*.3)
    g.p('clothes_table',L*.5,0,-1.1,0); racks(g,L,D,'bag',rs,'b',2,2.1,z=.5,rows=4); till(g,L-1.9,-D+1.6)
def f_libro(g,L,D,rs):
    for k in range(5): g.p('bookshelf_b',.24,0,-1.6-k*1.06,PI/2); g.p('bookshelf_b',L-.24,0,-1.6-k*1.06,-PI/2)
    for k in range(4): g.p('bookshelf_a',1.4+k*1.42,0,-D+.42,0)
    for k in range(2): g.p('book_display',L*.33,0,-2.2-k*2.3,0); g.p('book_display',L*.62,0,-2.2-k*2.3,PI)
    till(g,L-1.4,-D+1.9,-PI/2*.0); rug(g.i,L*.40,-D+2.1,2.4,1.7,.012); g.p('armchair_a',L*.32,0,-D+1.75,.5); g.p('floor_lamp',L*.32-.8,0,-D+1.4)
def f_cafe(g,L,D,rs,menu='menu_cafe',warm=True,tables=6):
    i=g.i; zc=-D+1.55; 
    with i.solid('wood'): i.box(1.2,L-2.9,0,1.05,zc-.30,zc+.30,'w:wood_slats',top='w:counter_marble',skip='y'); i.box(1.15,L-2.85,1.05,1.09,zc-.34,zc+.36,'w:counter_marble')
    g.p('bakery_case',L-2.1,0,zc,0); g.p('coffee_machine',2.2,1.09,zc-.02,PI); g.p('coffee_grinder',2.85,1.09,zc-.05,PI); g.p('pos_terminal',L-3.4,1.09,zc+.1,.2); g.p('plates_stack',3.5,1.09,zc)
    ym=min(2.75,CH-.68); art(i,menu,L*.38,ym,-D+.16,w=1.7,frame='wood_dark'); art(i,menu,L*.38+1.95,ym,-D+.16,w=1.7,frame='wood_dark')
    with i.at(L*.32,1.15,-D+.10): rack(i,2.6,'bottle',rs,h=.95,d=.26,rows=2,y0=.1,mat='wood_dark',solid=False)
    n=0
    for a in range(int((D-3.6)//1.75)):
        for b in range(int((L-1.6)//2.2)):
            x=1.5+b*2.2; z=-1.5-a*1.75
            if n<tables and not(abs(x-L/2)<1.3 and a==0): tset(g,x,z,0,2,PI/2*((a+b)%2),seed=n+a); n+=1
    for k in range(3): g.p('ceiling_lamp_a',1.9+k*(L-4.4)/2,CH-.5,zc+.1); 
    with i.nosolid(): [i.tube([(1.9+k*(L-4.4)/2,CH,zc+.1),(1.9+k*(L-4.4)/2,CH-.52,zc+.1)],.006,'plastic_black',n=4) for k in range(3)]
    g.p('plant_pot_d',.75,0,-.85); g.lt(L*.35,2.4,zc+.6,700,(1,.80,.55),5)
def f_helado(g,L,D,rs):
    i=g.i; zc=-D+2.2
    with i.solid('ceramic'): i.box(1.,L-1.,0,1.0,zc-.35,zc+.35,'wood_paint#white',top='w:counter_marble',skip='y')
    with i.nosolid():
        i.quad((1.4,1.0,zc+.34),(L-2.4,1.0,zc+.34),(L-2.4,1.42,zc+.05),(1.4,1.42,zc+.05),'glass')
        for k in range(12):
            with pk(i,('F3E2B0','F6A623','F7F3E8','5B2A5E','C98A4B','E9C9A0','D94F6A','8BC34A','F2B8C6','3B2417','FDF6D8','E8743B')[k]): i.box(1.5+k*(L-4.1)/12,1.5+(k+.86)*(L-4.1)/12,1.0,1.06+.05*(k%3),zc-.24,zc+.24,'plastic_white',bevel=.02,skip='y')
    g.p('pos_terminal',L-1.6,1.0,zc+.1); ym=min(2.6,CH-.72); art(i,'menu_helado',L*.35,ym,-D+.13,w=1.9,frame='metal_paint#white'); art(i,'menu_helado',L*.35+2.2,ym,-D+.13,w=1.9,frame='metal_paint#white')
    with i.nosolid(),i.at(L-1.3,0,-.9): [i.cyl(0,0,.05,0,1.0,'steel',n=8)]; i.lathe([(.001,1.0),(.24,1.75),(.26,1.8),(.02,1.8)],12,'w:wood_slats',solid=False); [ellipsoid(i,.0+.13*math.sin(k*2.1),1.93+.16*(k==2),.13*math.cos(k*2.1),.2,.18,.2,'plastic_white',n=10,k=7,c=tuple(np.array(C(h))/.72)) for k,h in enumerate(('F6A623','F3E2B0','D94F6A'))]
    for k in range(3): tset(g,1.6+k*(L-3.2)/2,-2.2,0,2,.3*k,seed=k)
    g.p('freezer_chest',.55,0,zc+1.7,PI/2)
def f_tel(g,L,D,rs):
    i=g.i
    for k in range(3):
        with i.at(1.9+k*(L-3.8)/2,0,-3.0):
            with i.solid('wood'): i.box(-.75,.75,.86,.92,-.40,.40,'w:counter_marble',bevel=.01); i.box(-.68,.68,0,.86,-.30,.30,'wood_paint#white',skip='yY')
            with i.nosolid(): [i.box(-.6+q*.24,-.52+q*.24,.93,1.05,-.05+.2*(q%2)-.1,-.03+.2*(q%2)-.1,'plastic_black',bevel=.004) for q in range(6)]
    for k in range(3): g.p('tv_wall',.10,2.0,-2.0-k*1.7,PI/2)
    racks(g,L,D,'box',rs,'r',2,2.2,z=-2.2,rows=5,mat='wood_paint#white'); till(g,L*.34,-D+1.5,0,2); g.p('waiting_chairs',1.4,0,-D+3.0,PI/2)
def f_botica(g,L,D,rs):
    for k in range(3): g.p('shelf_gondola_pharmacy',L*.36,0,-2.0-k*1.02,PI/2); g.p('shelf_gondola_pharmacy',L*.66,0,-2.0-k*1.02,PI/2)
    racks(g,L,D,'box',rs,'l',3,1.9,mat='wood_paint#white',rows=6); racks(g,L,D,'bottle',rs,'r',3,1.9,mat='wood_paint#white',rows=6); racks(g,L,D,'box',rs,'b',4,1.95,z=.45,mat='wood_paint#white',rows=6)
    for k in range(4): g.p('counter_glass',L*.5-1.9+k*1.26,0,-D+1.75)
    g.p('pos_terminal',L*.5+.2,1.0,-D+1.75); 
    with g.m.nosolid(): x=L-.75; yc=min(3.46,CH-.30); g.m.box(x-.36,x+.36,yc-.11,yc+.11,.16,.30,'em_green'); g.m.box(x-.11,x+.11,yc-.36,yc+.36,.16,.30,'em_green')
def f_joya(g,L,D,rs,clock=False):
    i=g.i
    for k in range(3): g.p('display_jewelry',.50,0,-1.7-k*1.6,PI/2); g.p('counter_glass',L-.55,0,-1.7-k*1.6,-PI/2)
    for k in range(3): g.p('counter_glass',L*.5-1.3+k*1.24,0,-D+1.9)
    g.p('display_jewelry',L*.5,0,-2.6); rug(i,L*.5,-2.6,2.6,2.2,.012,'carpet#5B2530'); g.p('armchair_c',1.2,0,-D+1.7,1.2)
    with i.nosolid():
        for k in range(7 if clock else 5):
            x=1.0+k*(L-2.)/(6 if clock else 4)
            if clock:
                with i.at(x,2.35+.25*(k%2),-D+.09,pitch=PI/2): r=.20+.05*(k%3); i.cyl(0,0,r,0,.04,('brass','wood_dark','steel')[k%3],n=18); i.cyl(0,0,r*.86,.04,.045,'paper',n=18)
                with i.at(x,2.35+.25*(k%2),-D+.14): a=k*1.1; [i.box(-.006,.006,0,l,0,.004,'plastic_black') for l in(.12,)]; i.tube([(0,0,.002),(.13*math.sin(a),.13*math.cos(a),.002)],.005,'plastic_black',n=4)
            else: i.box(x-.35,x+.35,1.5,2.6,-D+.09,-D+.20,'wood_dark'); i.panel((x-.30,1.55,x+.30,2.55),'velvet#8E2434',-D+.205); [ellipsoid(i,x+.18*math.cos(q),2.1+.24*math.sin(q),-D+.215,.022,.022,.012,'chrome',n=6,k=4) for q in np.linspace(-PI,0,9)]
def f_juguete(g,L,D,rs):
    racks(g,L,D,'toy',rs,'l',3,2.0,mat='wood_paint#white',rows=5); racks(g,L,D,'box',rs,'r',3,2.0,mat='wood_paint#white',rows=5); racks(g,L,D,'toy',rs,'b',2,2.2,z=.5,mat='wood_paint#white')
    for k in range(2): g.p('shelf_gondola',L*.5,0,-3.0-k*1.02,PI/2)
    g.p('toy_box',L*.3,0,-2.0,.4); till(g,L-1.9,-D+1.6); i=g.i
    with i.nosolid():                                                                                       # big spinning top hanging from the ceiling
        with i.at(L*.5,min(2.55,CH-1.18),-1.9,roll=.18): i.lathe([(.001,0),(.05,.12),(.42,.52),(.46,.60),(.38,.74),(.08,.86),(.06,1.1),(0,1.12)],20,'plastic_white',c=tuple(np.array(C('E3342F'))/.72),solid=False); i.lathe([(.43,.525),(.468,.60),(.44,.645)],20,'plastic_white',c=tuple(np.array(C('F6C927'))/.72),solid=False)
        (CH>3.7) and i.tube([(L*.5-.2,3.65,-1.9),(L*.5-.2,CH,-1.9)],.005,'steel',n=4)
def f_hogar(g,L,D,rs):
    i=g.i; racks(g,L,D,'deco',rs,'l',3,2.0,mat=OAK,rows=5); racks(g,L,D,'fold',rs,'b',2,2.2,z=.5); rug(i,L*.58,-3.4,3.0,2.4,.012,'carpet#D9C48E','carpet#6A7F76'); g.p('sofa_c',L*.58,0,-4.6); g.p('coffee_table_a',L*.58,0,-3.3); g.p('armchair_c',L*.58-1.9,0,-3.2,PI/2); g.p('floor_lamp',L*.58+1.5,0,-4.6); g.p('dining_table_b',L-1.6,0,-1.7); [g.p('dining_chair_b',L-1.6+math.sin(a)*.75,0,-1.7+math.cos(a)*.75,a+PI) for a in(0,PI)]; g.p('ceiling_lamp_b',L-1.6,CH-.1,-1.7); g.p('plant_pot_d',L-.7,0,-5.4); till(g,L-1.9,-D+1.6); g.p('plant_pot_b',.9,0,-.8)
def f_banco(g,L,D,rs):
    i=g.i
    for k in range(4): g.p('teller_counter',L*.5-2.4+k*1.62,0,-D+2.1)
    for k in range(3): g.p('atm',.42,0,-1.5-k*1.0,PI/2)
    for k in range(3): g.p('queue_barrier',L*.62,0,-2.6-k*1.0,0)
    for k in range(2): g.p('waiting_chairs',L-.5,0,-2.0-k*1.9,-PI/2)
    g.p('plant_pot_a',L-.7,0,-.8); g.p('desk_office',1.4,0,-D+3.4,0)
    with i.nosolid(): i.panel((L*.5-1.1,3.05,L*.5+1.1,3.95),'plaster#17324D',-D+.10); art(i,'m_tumi',L*.5,3.5,-D+.12,w=2.6)
def f_gym(g,L,D,rs):
    i=g.i
    for k in range(6): g.p('treadmill',L-1.4-k*1.5,0,-D+1.6,PI)
    for k in range(4): g.p('spin_bike',1.2+k*1.15,0,-3.6,PI)
    g.p('bench_press',L-2.0,0,-3.6,0); g.p('bench_press',L-4.4,0,-3.6,0)
    for k in range(2): g.p('dumbbell_rack',.50,0,-2.2-k*1.8,PI/2)
    mirror(i,.085,.3,2.6,-5.2,PI/2,5.4); g.p('locker_row',L-.45,0,-1.6,-PI/2); till(g,2.2,-1.5,PI)
    with i.nosolid():
        for k in range(3): i.box(L*.5-1.2+k*1.2-.04,L*.5-1.2+k*1.2+.04,2.6,CH,-2.45,-2.40,DKM); 
        i.box(L*.5-1.5,L*.5+1.5,2.55,2.62,-2.46,-2.38,DKM)
        for k in range(2):
            with i.at(L*.5-.7+k*1.4,0,-2.42): i.tube([(0,2.55,0),(0,2.15,0)],.008,'steel',n=4); i.cyl(0,0,.17,1.05,2.15,'leather#1E1F21',n=12,bevel=.05)
def f_super(g,L,D,rs):
    ids=('shelf_gondola_food','shelf_gondola_drinks','shelf_gondola','shelf_gondola_food')
    for a in range(5):
        for k in range(3): g.p(ids[a%4],3.4+a*2.6,0,-3.0-k*1.02,PI/2)
    for k in range(int((L-1.2)//1.34)): g.p('fridge_display',1.3+k*1.34,0,-D+.52)
    for k in range(3): 
        with g.i.at(2.0+k*2.4,0,-1.45):
            with g.i.solid('wood'): g.i.box(-.35,.35,0,.86,-.95,.75,'metal_paint#C8322B',top='rubber',skip='y',bevel=.02)
        g.p('cash_register',2.0+k*2.4,.86,-1.0,PI/2)
    fr=('apples','limes','lemons','onions','potatoes','avocados','pears','kiwis','pomegranates','bananas')
    with g.i.solid('wood'): g.i.box(L-1.35,L-.15,0,.55,-6.4,-1.6,'wood_oak',top='w:turf_synthetic',skip='y')
    for k in range(10): g.p('ph:crate_'+fr[k],L-1.05+.56*(k%2),.55,-1.95-(k//2)*.9,PI/2)
    for k in range(4): g.p('shopping_cart',.55,0,-1.6-k*.32,0)
    g.p('shopping_basket',1.2,0,-.8)
def f_surf(g,L,D,rs):
    i=g.i; g.p('surfboard_rack',L*.62,0,-3.2,0); 
    for k,(a,b) in enumerate((('surfboard',1.0),('surfboard_b',1.8),('surfboard_c',2.6),('surfboard',3.4))): g.p(a,.24,0,-1.1-b,PI/2,hang=True)
    racks(g,L,D,'fold',rs,'r',2,2.0,z=-2.); g.p('clothes_rack',L*.36,0,-3.2,.2); g.p('clothes_rack',L*.36,0,-5.2,-.1); g.p('shoe_wall',L-.24,0,-7.3,-PI/2); g.p('mannequin_m',1.1,0,-.8,.2); g.p('clothes_table',L*.64,0,-5.4); till(g,2.2,-D+1.5)
def f_deporte(g,L,D,rs):
    i=g.i; racks(g,L,D,'shoe',rs,'l',3,2.0,mat='wood_paint#white',rows=6); racks(g,L,D,'fold',rs,'r',3,2.0,mat='wood_paint#white'); g.p('clothes_rack',L*.36,0,-3.0); g.p('clothes_rack',L*.62,0,-3.0); g.p('clothes_table',L*.5,0,-5.0); g.p('mannequin_f',1.1,0,-.8,.2); till(g,L-2.,-D+1.5)
    with i.nosolid():                                                                                       # kites under the ceiling
        for k,(x,z,c1,c2) in enumerate(((L*.25,-2.2,'E3342F','F6C927'),(L*.62,-3.2,'1E66B4','F4F1EA'),(L*.42,-5.6,'2E9E4F','F08A24'))):
            with i.at(x,min(3.35,CH-.5),z,yaw=.4*k,pitch=.9):
                q=[(0,.75,0),(-.5,.1,0),(0,-.75,0),(.5,.1,0)]
                for a,b,c in((q[0],q[1],c1),(q[1],q[2],c2),(q[2],q[3],c1),(q[3],q[0],c2)):
                    with fab(i,c): i.quad(a,b,(0,.05,.06),(0,.05,.06),'leaf_ds',col=(.9,.9,.9)); 
def f_perfume(g,L,D,rs):
    racks(g,L,D,'bottle',rs,'l',3,1.9,mat='w:marble_white',rows=5); racks(g,L,D,'bottle',rs,'r',3,1.9,mat='w:marble_white',rows=5); racks(g,L,D,'box',rs,'b',2,1.9,z=.5,mat='w:marble_white')
    g.p('display_jewelry',L*.5,0,-2.4); g.p('counter_glass',L*.5-.65,0,-4.4); g.p('counter_glass',L*.5+.6,0,-4.4); till(g,L-1.8,-D+1.6); g.p('plant_pot_b',L-.8,0,-.8)
def f_resto(g,L,D,rs,bar='l',n=10,lamp='ceiling_lamp_a',menu=None,chair='chair_restaurant'):
    i=g.i; q=0
    if bar=='l':
        for k in range(3): g.p('bar_counter',1.75,0,-1.8-k*2.02,PI/2)
        for k in range(3): g.p('bar_shelf',.32,0,-1.9-k*1.9,PI/2)
        for k in range(5): g.p('bar_stool',2.55,0,-1.3-k*1.1,PI/2)
        g.p('beer_tap',1.75,1.1,-2.6,PI/2); x0=4.0
    else:
        for k in range(3): g.p('bar_counter',L-1.75,0,-1.8-k*2.02,-PI/2)
        for k in range(3): g.p('bar_shelf',L-.32,0,-1.9-k*1.9,-PI/2)
        for k in range(5): g.p('bar_stool',L-2.55,0,-1.3-k*1.1,-PI/2)
        g.p('beer_tap',L-1.75,1.1,-2.6,-PI/2); x0=1.3
    W=L-5.3; nx=max(2,int(W//2.3)); 
    for a in range(int((D-1.6)//2.2)):
        for b in range(nx):
            if q>=n: break
            x=x0+b*W/max(1,nx-1); z=-1.7-a*2.3; tset(g,x,z,0,4 if (a+b)%2 else 2,0 if (a+b)%2 else PI/2,seed=q,chair=chair); 
            if a%2==0: g.p(lamp,x,CH-.35,z)
            q+=1
def f_barber(g,L,D,rs):
    i=g.i
    for k in range(3): g.p('barber_chair',2.1,0,-2.2-k*2.0,PI/2); mirror(i,.085,.95,2.15,-2.2-k*2.0,PI/2,1.3); i.box(.1,.5,.80,.86,-2.9-k*2.0,-1.5-k*2.0,'w:counter_marble',solid=False)
    with i.at(.12,1.02,0): pass
    g.p('waiting_chairs',L-.5,0,-2.6,-PI/2); g.p('waiting_chairs',L-.5,0,-4.6,-PI/2); racks(g,L,D,'bottle',rs,'b',2,1.8,z=.5,rows=5,mat='wood_dark'); till(g,L-1.9,-D+1.7); g.p('plant_pot_a',L-.7,0,-.8)
    with g.m.nosolid():                                                                                      # turning pole
        x=.62; g.m.cyl(x,.16,.075,1.55,2.45,'plastic_white',n=12); [g.m.tube([(x+.078*math.sin(a+k*2.1),1.58+.84*a/6.3,.16+.078*math.cos(a+k*2.1)) for a in np.linspace(0,6.3,14)],.018,'plastic_white',n=4,c=tuple(np.array(C(c))/.72)) for k,c in enumerate(('C8322B','1D4E89'))]; g.m.cyl(x,.16,.095,1.47,1.56,'brass',n=12); g.m.cyl(x,.16,.095,2.44,2.54,'brass',n=12)
def f_pan(g,L,D,rs):
    i=g.i; zc=-D+2.1
    for k in range(3): g.p('bakery_case',2.0+k*1.5,0,zc)
    till(g,6.4 if L>8 else L-1.4,zc); racks(g,L,D,'box',rs,'b',2,2.4,z=1.0,rows=4,mat=OAK)
    with i.nosolid():
        for r in range(3):
            for k in range(14): ellipsoid(i,1.3+k*.40+.05*rs.rand(),1.0+.46*r,-D+.30,.17,.075,.09,'plastic_white',n=8,k=5,c=tuple(np.array(C(('C98A4B','B5762F','D9A66B')[k%3]))/.72))
    for k in range(3): tset(g,1.7+k*(L-3.4)/2,-2.2,0,2,.4*k,seed=k)
    art(i,'menu_cafe',L-1.6,min(2.6,CH-.6),-D+.13,w=1.6,frame='wood_dark'); g.p('plant_pot_b',.8,0,-.8)
def f_bol(g,L,D,rs):
    """bowling alley: four lanes along +X, pins at x=L-1.2"""
    i=g.i; n=4; w=1.06; gp=.24; Z0=-D+.35; x0,x1=4.6,L-.35
    pin=Mesh('pin'); pin.lathe([(.024,0),(.055,.10),(.058,.14),(.030,.24),(.024,.28),(.034,.335),(.022,.375),(0,.38)],8,'plastic_white',solid=False)
    with pin.lod(L0): pin.lathe([(.0275,.255),(.0255,.27)],8,'plastic_white',solid=False,c=(.9,.12,.08))
    M_=[]
    for k in range(n):
        z=Z0+.2+k*(w+2*gp+.10)+gp
        with i.solid('wood'): i.box(x0,x1,0,.05,z,z+w,OAK,skip='y',rot=True)
        with i.nosolid():
            for za in(z-gp,z+w): i.box(x0,x1,0,.012,za,za+gp,'plastic_black',skip='y')
            i.box(x0,x1,0,.07,z+w+gp,z+w+gp+.10,'wood_dark',skip='y')
            for q in range(7): x_=x0+3.2+.12*abs(q-3); z_=z+w*(q+1)/8; i.floor([(x_,z_-.02),(x_+.2,z_),(x_,z_+.02)],.0515,'wood_dark')
        for r in range(4):
            for q in range(r+1): M_.append(T(x1-.95+r*.26,.05,z+w/2+(q-r/2)*.30))
        if k%2==0:
            with i.solid('plastic'): i.box(x0-1.5,x0-.1,.0,.62,z+w+.02,z+w+.42,'plastic_black',bevel=.06,skip='y')
            with i.nosolid():
                for q in range(5): ellipsoid(i,x0-1.35+q*.24,.70,z+w+.22,.108,.108,.108,'plastic_white',n=12,k=8,c=tuple(np.array(C(('E3342F','1E66B4','F6C927','2E9E4F','7A2E8C')[q]))/.72))
    i.inst(pin,M_,solid=False)
    with i.nosolid():                                                                                       # masking unit with a painted sea at night
        with i.at(x1-1.25,0,Z0+3.2,yaw=-PI/2): W=n*(w+2*gp+.10)+.3; i.box(-W/2,W/2,1.15,2.55,-.04,0,'metal_paint#2C2350'); i.box(-W/2,W/2,1.10,1.16,-.05,.03,'em_teal'); [art(i,'m_chuza',-W/4+q*W/2,1.86,.01,w=2.9,em=True) for q in(0,1)]
        i.box(x1-.02,x1+.02,0,CH,Z0,Z0+6.4,'plastic_black',skip='X')
        for k in range(4): i.box(x0+1,x1-1.5,CH-.05,CH,Z0+.7+k*1.6,Z0+.76+k*1.6,('em_teal','em_pink')[k%2],skip='Y')
    for k in range(4): g.p('tv_wall',x0-.4,min(3.0,CH-.8),Z0+.9+k*1.6,-PI/2)
    for k in range(3): g.p('sofa_b',2.2,0,-D+1.6+k*2.0,PI/2)
    for k in range(2): g.p('coffee_table_a',3.1,0,-D+1.6+k*2.0,PI/2)
    for k in range(3): g.p('bar_counter',9.6+k*2.02,0,-1.9,PI); g.p('bar_shelf',9.6+k*1.9,0,-.55,PI)
    for k in range(5): g.p('bar_stool',9.0+k*1.1,0,-2.75,0)
    g.p('arcade_cabinet',L-.6,0,-1.4,-PI/2); g.p('arcade_cabinet',L-.6,0,-2.3,-PI/2); g.p('pool_table',L-3.0,0,-1.9,0) if L>21 else None
    for x in(6,11,16): g.lt(x,min(3.6,CH-.4),-D+3.2,500,(.35,.85,.95) if x!=11 else (1,.45,.65),6)
FILL=dict(ropa=f_ropa,alpaca=lambda *a:f_ropa(*a,alp=True),zapato=f_zapato,libro=f_libro,cafe=f_cafe,grano=f_cafe,helado=f_helado,tel=f_tel,botica=f_botica,joya=f_joya,reloj=lambda *a:f_joya(*a,clock=True),juguete=f_juguete,hogar=f_hogar,banco=f_banco,gym=f_gym,super_=f_super,surf=f_surf,deporte=f_deporte,perfume=f_perfume,fogon=lambda *a:f_resto(*a,bar='r'),mar=lambda *a:f_resto(*a,bar='l',lamp='ceiling_lamp_c'),lina=f_resto,barber=f_barber,pan=f_pan,bol=f_bol)
def unit(g,p0,p1,y,D,kind,brand,name=None,door=.5,dw=2.2,left='wall',right='wall',back='wall',seed=0,sty=None,shut=False,backdoors=(),lum=2600,ext=WHT,sw=4.,H=4.4,gh=2.95,ch=None,hs=None):
    """complete shop. left/right/back: 'wall' (buried or party wall), 'ext' (plain outer wall), 'glass' (glazed outer wall)"""
    global CH
    L=math.dist(p0,p1); st=STY[sty or {'reloj':'joya'}.get(kind,kind)]; m=g.m; old=CH; CH=ch or min(H-.25,4.15)
    with g.face(p0,p1,y):
        front(g,L,st,brand,door,dw,shut=shut,sw=sw,H=H,gh=gh)
        for s,a,b in((left,(0,-D),(0,-.34)),(right,(L,-.34),(L,-D)),(back,(L,-D),(0,-D))):
            if s=='glass': glazed(m,a,b,ext,doors=backdoors if b==(0,-D) and a==(L,-D) else (),gh=min(3.35,CH-.1),H=hs or H)
            elif s=='ext': blank(m,a,b,ext,t=0,H=hs or H)
        if shut: 
            g.i.wbox(0,L,0,H,-.4,-.3,'metal'); CH=old; return
        shell(g,L,D,st,'wall' if left!='glass' else 0,'wall' if right!='glass' else 0,'wall' if back!='glass' else 0,name,h=CH,lum=lum); FILL[kind](g,L,D,np.random.RandomState(seed+7))
    CH=old

# display windows only: a lit box behind the glass, doors closed -------------------------------------------------------------------------------------
SHOW=dict(ropa=('mannequin_f','clothes_table','mannequin_m'),alpaca=('mannequin_m','clothes_rack','mannequin_f'),zapato=('shoe_wall','ph:ottoman','shoe_wall'),libro=('book_display','plant_pot_b','book_display'),joya=('display_jewelry','plant_pot_b','display_jewelry'),juguete=('toy_box','shelf_gondola','toy_box'),hogar=('armchair_c','floor_lamp','plant_pot_d'),surf=('surfboard','clothes_rack','surfboard_c'),deporte=('mannequin_m','shoe_wall','mannequin_f'),perfume=('display_jewelry','counter_glass','plant_pot_b'),pan=('bakery_case','plant_pot_d'),cafe=('bakery_case','plant_pot_d'),helado=('freezer_chest','plant_pot_b'),tel=('counter_glass','tv_wall'),banco=('atm','atm'),grano=('bakery_case','plant_pot_a'),botica=('counter_glass','shelf_gondola_pharmacy'),barber=('barber_chair','plant_pot_a'),lina=('table_restaurant_2','plant_pot_d'),fogon=('table_restaurant_2','plant_pot_d'),mar=('table_restaurant_2','plant_pot_d'),bol=('arcade_cabinet','arcade_cabinet','arcade_cabinet'),super_=('fridge_display','shelf_gondola_drinks'),gym=('spin_bike','spin_bike'))
def vit(g,p0,p1,y,kind,brand,H=3.0,gh=2.3,door=.5,dw=1.7,seed=0,sw=2.8,props=True,dep=1.75):
    L=math.dist(p0,p1); st=STY[kind]; m=g.m; rs=np.random.RandomState(seed+3)
    with g.face(p0,p1,y):
        front(g,L,st,brand,door,dw,H=H,gh=gh,sw=sw); fr=st.get('fr',DKM); a,b=.3,L-.3; d0=a+(b-a-dw)*door
        with m.nosolid(),m.lod(MID):
            m.panel((d0,.02,d0+dw,2.4),'glass',-.10); [m.box(x-.03,x+.03,0,2.4,-.14,-.06,fr,skip='yY') for x in(d0+.03,d0+dw/2,d0+dw-.03)]; m.box(d0,d0+dw,.0,.10,-.14,-.06,fr,skip='xXy'); [m.tube([(d0+dw/2+s*.10,.85,-.05),(d0+dw/2+s*.10,1.35,-.05)],.013,'steel',n=5) for s in(-1,1)]
            m.floor((a,-dep,b,-.14),.012,st.get('fl','w:floor_tile_beige')); m.floor((a,-dep,b,-.14),H-.03,st.get('ce',WHT),down=True)
            m.panel((a,0,b,H),st.get('ac',WHT),-dep); m.quad((a,0,-.14),(a,0,-dep),(a,H,-dep),(a,H,-.14),st.get('wa',WHT)); m.quad((b,0,-dep),(b,0,-.14),(b,H,-.14),(b,H,-dep),st.get('wa',WHT))
            m.floor((a+.3,-.62,b-.3,-.54),H-.035,st.get('em','em_soft'),down=True)
            if brand: art(m,brand,L*.5,min(1.75,gh-.4),-dep+.03,w=min(1.9,L*.35),lod=L0|L1)
        m.wbox(0,L,0,H,-.2,-.1,'glass')
    if props:
        with g.face(p0,p1,y):
            P=SHOW.get(kind,('mannequin_f','plant_pot_b')); n=max(2,min(4,int(L/2.2)))
            for k in range(n):
                x=.95+(L-1.9)*k/max(1,n-1)
                if abs(x-(d0+dw/2))<dw*.5+.35: continue
                id=P[(k+seed)%len(P)]; g.p(id,x,.012,-1.05 if id not in('tv_wall',) else -dep+.05,rs.uniform(-.25,.25),**({'hang':True} if id=='tv_wall' else {}))
