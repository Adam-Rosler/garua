"""Small shared pieces: craft/market stalls, canopies, benches, string lights, goods."""
from kit import *; from parts import *; import mats
def C(h,k=1.): return tuple(np.array(mats.hexlin(mats.TINT.get(h,h)))*k)                      # sRGB hex -> linear vertex tint for untinted sets
FAB=('A8283A','D8752B','E3B23C','2E7D6B','2F62A3','7A3E8C','C2456B','F0E6D2','4A2A22','1E3A4C')
def fab(m,h): return m.tint(tuple(np.array(C(h))/.55))
def cloth_stack(m,x,y,z,w,d,n,seed=0,yaw=0.,t=.045):
    """pile of folded blankets"""
    rs=np.random.RandomState(seed)
    with m.at(x,y,z,yaw=yaw),m.nosolid():
        for k in range(n):
            with fab(m,FAB[rs.randint(len(FAB))]): j=rs.uniform(-.015,.015); m.box(-w/2+j,w/2+j,k*t,(k+1)*t-.004,-d/2,d/2,'fabric',bevel=.012)
def poncho(m,x,y,z,w,h,seed=0,yaw=0.):
    """striped hanging textile, front +Z, top at y"""
    rs=np.random.RandomState(seed); n=7; e=np.cumsum(np.concatenate([[0],rs.uniform(.6,1.6,n)])); e=e/e[-1]*w-w/2; c=rs.permutation(len(FAB))
    with m.at(x,y,z,yaw=yaw),m.nosolid():
        for k in range(n):
            with fab(m,FAB[c[k%5]]): a,b=e[k],e[k+1]; za,zb=.025*math.sin(a*14+seed),.025*math.sin(b*14+seed); m.quad((a,-h,za*2),(b,-h,zb*2),(b,0,zb*.4),(a,0,za*.4),'fabric'); m.quad((b,-h,zb*2-.004),(a,-h,za*2-.004),(a,0,za*.4-.004),(b,0,zb*.4-.004),'fabric')
def gourd(m,x,y,z,r,seed=0):
    with m.nosolid(),m.at(x,y,z): c=(('B5762F','6E4A26','C99A55')[seed%3]); 
    with m.nosolid(),m.at(x,y,z),m.tint(tuple(np.array(C(c))/np.array([.36,.17,.11]))): m.lathe([(.001,0),(r*.7,r*.12),(r,r*.75),(r*.8,r*1.35),(r*.35,r*1.75),(r*.30,r*2.1),(0,r*2.15)],8,'terracotta')
def pot(m,x,y,z,h,seed=0,n=10):
    with m.nosolid(),m.at(x,y,z): m.lathe([(h*.2,0),(h*.40,h*.25),(h*.42,h*.5),(h*.24,h*.78),(h*.22,h*.86),(h*.30,h*.98),(h*.26,h),(h*.2,h*.86)],n,'terracotta')
    if seed%2:
        with m.nosolid(),m.at(x,y,z),fab(m,('F0E6D2','2F62A3','E3B23C')[seed%3]): m.lathe([(h*.424,h*.36),(h*.430,h*.46)],n,'plaster')
def canopy(m,w,d,y,rise,mat='fabric',c='F0E6D2',trim='A8283A',val=.20,scal=.23):
    """hipped cloth canopy over w x d (centred), eaves at y, scalloped valance"""
    with m.nosolid():
        with fab(m,c):
            P=[(-w/2,y,d/2),(w/2,y,d/2),(w/2,y,-d/2),(-w/2,y,-d/2)]; r=w*.18; R0,R1=(-r,y+rise,0),(r,y+rise,0); F=[(P[0],P[1],R1,R0),(P[2],P[3],R0,R1)]; [m.quad(a,b,cc,e,mat,nu=4,nv=2) for a,b,cc,e in F]; m.quad(P[1],P[2],R1,R1,mat); m.quad(P[3],P[0],R0,R0,mat); [m.quad(tuple(np.add(b,(0,-.006,0))),tuple(np.add(a,(0,-.006,0))),tuple(np.add(e,(0,-.006,0))),tuple(np.add(cc,(0,-.006,0))),mat) for a,b,cc,e in F]
        n=max(3,int(w/scal)); nd=max(3,int(d/scal))
        for (a,b),k in(((P[0],P[1]),n),((P[1],P[2]),nd),((P[2],P[3]),n),((P[3],P[0]),nd)):
            L=np.hypot(b[0]-a[0],b[2]-a[2]); pts=[(0,0)]; s=L/k
            for i in range(k): pts+=[(i*s+s*(.5-.5*math.cos(t)),-val*.62-val*.38*math.sin(t)) for t in(0,.8,PI/2,PI-.8)]
            pts+=[(L,-val*.62),(L,0)]
            with m.face((a[0],a[2]),(b[0],b[2]),y): 
                with fab(m,c): m.panel(pts,mat,0); m.panel(pts,mat,-.004,back=True)
                with fab(m,trim): m.panel((0,-val*.42,L,-val*.20),mat,.004)
def stall(kind=0,seed=0,w=2.3,d=1.35,h=2.12,frame='wood_brown',c='F0E6D2',trim='A8283A'):
    """craft stall facing +Z: 0 textiles, 1 ceramics + gourds, 2 jewellery, 3 paintings/bags"""
    m=Mesh('stall'); rs=np.random.RandomState(seed); m._solid='wood'
    for x in(-w/2+.04,w/2-.04):
        for z in(-d/2+.04,d/2-.04): m.box(x-.03,x+.03,0,h,z-.03,z+.03,frame)
    with m.nosolid(): m.box(-w/2,w/2,h-.05,h,d/2-.07,d/2-.01,frame); m.box(-w/2,w/2,h-.05,h,-d/2+.01,-d/2+.07,frame); [m.box(x-.025,x+.025,h-.05,h,-d/2,d/2,frame) for x in(-w/2+.04,w/2-.04)]
    canopy(m,w+.36,d+.40,h+.02,.42,c=c,trim=trim)
    m.box(-w/2+.10,w/2-.10,.70,.74,-.05,d/2-.08,frame)
    with m.nosolid():
        with fab(m,('8E2434','1E3A4C','2E5D4B','C98A2C')[seed%4]): 
            z=d/2-.075; k=14; X=np.linspace(-w/2+.09,w/2-.09,k); G=np.stack([np.column_stack([X,np.full(k,y),z+.018*np.sin(np.arange(k)*2.4)*(1 if y<.4 else .15)]) for y in(.04,.40,.745)]); m.loft(G,'fabric',flip=False); g=m.parts[-1]; 
            if g['n'][:,2].mean()<0: g['n']*=-1; g['i']=g['i'][:,[0,2,1]]
            m.floor((-w/2+.09,-.06,w/2-.09,d/2-.07),.748,'fabric'); [m.quad((s*(w/2-.09),.04,-.05 if s<0 else z),(s*(w/2-.09),.04,z if s<0 else -.05),(s*(w/2-.09),.745,z if s<0 else -.05),(s*(w/2-.09),.745,-.05 if s<0 else z),'fabric') for s in(-1,1)]
        if kind==0:
            for k in range(5): cloth_stack(m,-w/2+.36+k*.40,.75,.16+.05*(k%2),.34,.30,rs.randint(3,8),seed*9+k,rs.uniform(-.1,.1))
            for k in range(5): cloth_stack(m,-w/2+.36+k*.40,.75,.44,.30,.22,rs.randint(1,4),seed*9+k+50)
            for k in range(3): poncho(m,-w/2+.44+k*.72,h-.10,-d/2+.10,.60,1.05+.1*(k%2),seed*7+k)
        elif kind==1:
            for k in range(9): (pot if k%3 else gourd)(m,-w/2+.28+k*.22,.75,.13+.16*(k%2),.16+.07*rs.rand() if k%3 else .07,k+seed)
            for k in range(8): gourd(m,-w/2+.30+k*.24,.75,.46,.045+.02*rs.rand(),k)
            for y in(1.05,1.42): 
                m.box(-w/2+.08,w/2-.08,y-.02,y,-d/2+.06,-d/2+.26,frame)
                for k in range(8): (pot if (k+int(y*10))%2 else gourd)(m,-w/2+.24+k*.26,y,-d/2+.16,.17+.06*rs.rand() if (k+int(y*10))%2 else .06,k+seed+int(y*7))
        elif kind==2:
            for k in range(4):
                x=-w/2+.38+k*.52
                with m.at(x,.75,.20,pitch=-.55),fab(m,('1B1B1E','3A1420','14262E')[k%3]): m.box(-.22,.22,0,.34,-.015,.0,'velvet')
                with m.at(x,.75,.20,pitch=-.55): [m.box(-.17+i*.085-.011,-.17+i*.085+.011,.05+j*.075,.072+j*.075,.001,.012,('brass','steel','copper_green','gold_leaf')[(i+j+k)%4]) for i in range(5) for j in range(4) if rs.rand()<.85]
            for k in range(6): m.tube([(-w/2+.3+k*.32,.78,.46),(-w/2+.36+k*.32,.80,.50),(-w/2+.42+k*.32,.78,.46)],.008,('brass','copper_green','steel')[k%3],n=4)
            for k in range(3): poncho(m,-w/2+.44+k*.72,h-.10,-d/2+.10,.42,.8,seed*7+k+3)
        else:
            for k in range(3): art(m,('art_neblina','art_bodegon','art_mar')[(k+seed)%3],-w/2+.42+k*.72,1.52,-d/2+.12,w=.62,frame='wood_dark',fw=.03,fd=.02)
            for k in range(6):
                with fab(m,FAB[(k*3+seed)%len(FAB)]): x=-w/2+.30+k*.33; m.box(x-.12,x+.12,.75,.97,.16,.24,'fabric',bevel=.02); m.tube([(x-.07,.97,.20),(x-.05,1.10,.20),(x+.05,1.10,.20),(x+.07,.97,.20)],.007,'fabric',n=4)
            for k in range(5): cloth_stack(m,-w/2+.36+k*.40,.75,.42,.26,.20,rs.randint(1,4),seed*9+k+50)
        # string of warm bulbs under the front rail
        m.tube([(-w/2,h-.10,d/2+.02),(0,h-.17,d/2+.02),(w/2,h-.10,d/2+.02)],.005,'plastic_black',n=3)
        for k in range(5): x=-w/2+.2+k*(w-.4)/4; ellipsoid(m,x,h-.17+.05*abs(x)/(w/2),d/2+.02,.022,.03,.022,'em_warm',n=6,k=4)
    m._solid=None; return m
def ring_pts(r,a0,a1,n): return [(r*math.cos(t),r*math.sin(t)) for t in np.linspace(a0,a1,n)]
def sector(r0,r1,a0,a1,n=16): return Polygon(ring_pts(r1,a0,a1,n)+ring_pts(r0,a1,a0,n))
def curved_bench(m,r,a0,a1,y,mat='concrete_smooth',seat='wood_deck',back=False,w=.46,h=.44,led=True,seg=.35,facing=1):
    """arc bench around the local origin: base, timber slats, optional backrest (facing 1 = sits looking outwards) and LED line"""
    n=max(4,int(abs(a1-a0)*r/seg)); m.extrude(sector(r-w/2+.07,r+w/2-.07,a0,a1,n),y,y+h-.05,mat,solid=True)
    with m.nosolid():
        for k in range(5): q=r-w/2+k*w/5; m.extrude(sector(q+.006,q+w/5-.006,a0,a1,n),y+h-.05,y+h,seat,bot=seat,bevel=.004)
        if led: m.extrude(sector(r-w/2+.05,r+w/2-.05,a0+.01,a1-.01,n),y+h-.075,y+h-.055,'em_soft')
        if back: q=r-(w/2-.05)*facing; [m.extrude(sector(q-.02,q+.02,a0+.01,a1-.01,n),y+h+.14+k*.13,y+h+.24+k*.13,seat,bot=seat) for k in range(3)]; [m.at(0,0,0) for _ in()]; ps=np.linspace(a0+.03,a1-.03,max(2,int(abs(a1-a0)*r/1.2))); [m.cyl((q-.035*facing)*math.cos(t),(q-.035*facing)*math.sin(t),.018,y+h-.1,y+h+.5,'steel_dark',n=6) for t in ps]
def tree_seat(m,x,z,y,r0=.75,w=.42,mat='concrete_smooth'):
    """ring bench round a tree"""
    with m.at(x,0,z):
        m.lathe([(r0+w,y),(r0+w,y+.36),(r0+w-.03,y+.40)],24,mat); m.lathe([(r0,y+.44),(r0,y-.3)],24,mat); 
        with m.nosolid():
            for k in range(3): m.lathe([(r0+k*w/3+.155+.0,y+.40),(r0+k*w/3+.155,y+.445),(r0+k*w/3+.01,y+.45),(r0+k*w/3+.01,y+.40)],24,'wood_deck')
        m.floor(Polygon(circle(0,0,r0+w,24)).difference(Polygon(circle(0,0,r0,20))),y+.40,mat); m.floor(Polygon(circle(0,0,r0+.02,20)),y+.05,'dust_gravel#8A6A4E',solid=False)
def bulbs(m,a,b,sag,n=9,r=.03,mat='em_warm'):
    a,b=np.array(a,float),np.array(b,float); t=np.linspace(0,1,n+2)
    with m.nosolid():
        rope(m,a,b,sag,.006,'plastic_black',n=4,k=10)
        for u in t[1:-1]: p=a+(b-a)*u-[0,4*sag*u*(1-u)+.05,0]; ellipsoid(m,*p,r,r*1.35,r,mat,n=7,k=5)
