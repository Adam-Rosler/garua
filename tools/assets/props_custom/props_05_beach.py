from kit import *
from parts import *
from props_01_lights import anchor
from props_02_street import slat
BE='beach'
def board(key,l,w,t=.062,nose=.62,tail=.42,rock=.10,edge='lacquer#efe9da'):
    """surfboard standing: tail at y=0, nose at y=l, deck +z; art mapped flat on deck and bottom"""
    m,(u0,v0,u1,v1)=rect(key); nv=seg(26,8); nu=seg(8,2)*2
    hw=lambda v: w/2*np.clip(np.where(v<.42,1-(1-tail)*(np.maximum(.42-v,0)/.42)**2.2,1-(np.maximum(v-.42,0)/.58)**(2.0/nose*.8)),.0,1)**np.where(v>.42,.62,1.)
    zc=lambda v: rock*(np.clip((v-.35)/.65,0,1)**2.4)+.02*np.clip((.2-v)/.2,0,1)**2; th=lambda v: t*(.35+.65*np.sin(np.clip(v*.92+.05,0,1)*PI)**.6)
    for s in(1,-1):
        a=np.linspace(-1,1,nu+1)*s; vv=np.linspace(0,.999,nv+1); A,Vv=np.meshgrid(a,vv,indexing='ij'); X=A*hw(Vv); Z=zc(Vv)+s*th(Vv)/2*(1-np.abs(A)**3.2)**.55; P=np.stack([X,Vv*l,Z],-1).reshape(-1,3); F=grid_f(nu+1,nv+1); n=mnormals(P,F)
        if (n[:,2].mean()*s)<0: F=F[:,[0,2,1]]; n=-n
        n[:,2]=np.where(np.abs(A.ravel())>.98,0,n[:,2]); n[:,0]+=np.where(np.abs(A.ravel())>.98,np.sign(A.ravel())*1.,0); n/=np.linalg.norm(n,axis=1,keepdims=True)
        uv=np.c_[u0+(u1-u0)*(s*X.ravel()/w+.5),v1+(v0-v1)*Vv.ravel()]; emit(m,P,n,uv,F,raw=True)
    if L()<2:
        for x,y,h in((0,.14,.13),(-.13,.30,.115),(.13,.30,.115)): prism('plastic_gloss#16181a',[(y-.05,0),(y+.055,0),(y-.02,-h*.7),(y-.055,-h),(y-.06,-h*.6)] and [(a_,b_) for a_,b_ in cr([(y+.055,0),(y+.01,-h*.55),(y-.045,-h),(y-.05,-h*.5),(y-.05,0)],3)],-.003,.003,'zy',b=0,o=(0,0,0)) if False else fin(x,y,h,zc(np.array(y/l))-.02)
        cyl('plastic#1a1a1a',.012,0,.004,0,.06,axis='z',s=8) if False else None
def fin(x,y,h,z0):
    P=[tuple(p) for p in cr([(y+.06,0),(y+.02,.55*h),(y-.05,h),(y-.045,.5*h),(y-.05,0)],3)]; 
    with at(x,0,z0,ry=90): prism('plastic_gloss#1a1c1e',[(b,a) for a,b in P],-.003,.003,b=0)   # local x -> world -z
@prop('surfboard',BE,(.52,1.92,.18),mass=3.2,mat='plastic',knock=8,breaks=(2,'plastic'),cat='beach',notes='standing on its tail, deck +z; lay flat by rotating -90 deg about x')
def f(): board('a_games:surf_a',1.9,.50); cbox(-.25,.25,0,1.9,-.05,.12)
@prop('surfboard_b',BE,(.52,2.2,.18),mass=3.8,mat='plastic',knock=9,breaks=(2,'plastic'),cat='beach',variantOf='surfboard')
def f(): board('a_games:surf_b',2.15,.53,nose=.8,tail=.55); cbox(-.26,.26,0,2.15,-.05,.12)
@prop('surfboard_c',BE,(.58,2.75,.2),mass=6.5,mat='plastic',knock=14,breaks=(2,'plastic'),cat='beach',variantOf='surfboard')
def f(): board('a_games:surf_c',2.74,.57,.07,nose=1.5,tail=.62,rock=.12); cbox(-.28,.28,0,2.74,-.05,.14)
@prop('surfboard_rack',BE,(2.4,2.7,.95),mass=74,mat='wood',anchored=True,breaks=(9,'wood'),cat='beach',lods=4,ld=.7)
def f():
    W_='wood_ext'
    for x in(-1.15,1.15): box(W_,x-.045,x+.045,0,.09,-.44,.44,.006,grain='z'); box(W_,x-.04,x+.04,.09,1.42,-.30,-.22,.006); 
    for y in(.42,1.30): box(W_,-1.2,1.2,y-.04,y+.04,-.22,-.17,.005); [cyl('rope',.022,-.17,.10,-1.0+i*.40,y,axis='z',s=8) for i in range(6)] if L()<2 else None
    box(W_,-1.2,1.2,.09,.12,-.10,.36,.005,grain='x')
    for i,(k,l,w,t_) in enumerate((('surf_b',2.15,.52,.0),('surf_a',1.9,.49,1.),('surf_c',2.7,.56,-1),('surf_b',2.05,.5,1.5),('surf_a',2.0,.5,-1.2))):
        with at(-.80+i*.40,.125,.24,ry=62+t_*3,rx=-11): board('a_games:'+k,l,w,nose=.9 if k!='surf_a' else .62)
    cbox(-1.2,1.2,0,1.4,-.32,.32); cbox(-1.1,1.1,.12,2.4,-.2,.2)
@prop('beach_umbrella',BE,(2.2,2.25,2.2),mass=6,mat='fabric',knock=15,breaks=(3,'fabric'),cat='beach',lods=4,tint=dict(material='canvas',palette=['#c9302a','#1f6f9a','#e2a41a','#2a7f5a']))
def f():
    with at(0,0,0,rz=4): umbrella(['canvas#c9302a','canvas#f3ecda'],1.08,1.86,8,.34,.10,pole=.017,polemat='paint#f0efe8',ribs='steel_smooth',y0=-.02)
    ccyl(.03,0,2.1)
@prop('beach_lounger',BE,(.66,.92,1.92),mass=8,mat='plastic',knock=20,breaks=(4,'plastic'),cat='beach',seats=[dict(pos=[0,.34,.1],yaw=0,pose='recline')])
def f():
    W_='plastic_aged#eef0ec'; y=.32
    for s in(-1,1): prism(W_,[(p[0],p[1]) for p in rrect(.045,.07,.012,2,s*.295,y)],-.93,.93-.0,b=.004); [prism(W_,[(z-.045,0),(z+.045,0),(z+.03,.29),(z-.03,.29)],s*.295-.02,s*.295+.02,'zy',b=.005) for z in(-.62,.70)]
    for i in range(9): box(W_,-.275,.275,y-.004,y+.014,-.06+i*.108,.036+i*.108,.004)
    with at(0,y+.01,-.08,rx=42):
        for i in range(7): box(W_,-.275,.275,-.009,.009,-.10-i*.108,-.006-i*.108,.004)
        for s in(-1,1): box(W_,s*.265-.02,s*.265+.02,-.03,.0,-.80,0,.004)
    for s in(-1,1): tube('steel_smooth',[(s*.22,y+.40,-.50),(s*.22,y,-.72)],.008,6)
    surf('a_textile',lambda u,v:((u-.5)*.50,np.where(v<.45,y+.018+.014*np.sin(u*5+1),y+.018+.014*np.sin(u*5+1)),0) if False else ((u-.5)*.50,y+.022+.006*np.sin(u*9)*np.sin(v*7),.88-v*.92),4,8,two=True,raw=rect('a_textile:toalla')[1],flip=False)
    cbox(-.32,.32,0,.36,-.1,.93); chull([(x,a,b) for x in(-.3,.3) for a,b in((.3,-.08),(.36,-.08),(.86,-.68),(.80,-.72))])
@prop('lifeguard_tower',BE,(2.3,4.1,2.9),mass=640,mat='wood',anchored=True,breaks=(14,'wood'),cat='beach',lods=4)
def f():
    W_='wood_paint#e9e3d2'; R_='wood_paint#c8321f'; Y_='wood_paint#eeb21c'; h=1.75
    for sx in(-1,1):
        for sz in(-1,1): tube('wood_ext',[(sx*1.08,-.02,sz*1.02),(sx*.88,h,sz*.82)],sec=rrect(.11,.11,.01,1),up=(0,0,1))
    for sz in(-1,1): [tube('wood_ext',[(sx*1.03,.35,sz*.97),(-sx*.92,h-.2,sz*.87)],sec=rrect(.03,.09,.004,1),up=(0,0,1)) for sx in(-1,1)]
    for sx in(-1,1): tube('wood_ext',[(sx*1.03,.35,.97),(sx*.92,h-.2,-.87)],sec=rrect(.03,.09,.004,1),up=(1,0,0))
    for i in range(12 if L()<2 else 3): n=12 if L()<2 else 3; w=2.1/n; box('wood_ext',-1.12,1.12,h,h+.035,-1.05+i*w+.004,-1.05+(i+1)*w-.004,.003,grain='x')
    box('wood_ext',-1.10,1.10,h-.12,h,-1.03,-.97,.004); box('wood_ext',-1.10,1.10,h-.12,h,.97,1.03,.004); sup(h+.035,-1.1,1.1,.45,1.03)
    # cabin
    y0=h+.035; n=9 if L()<2 else 1
    def clad(x0,x1,ya,yb,col=W_):
        for i in range(n): a=ya+(yb-ya)*i/n; b=ya+(yb-ya)*(i+1)/n; prism(col,[(0,a),(.022,a),(.010,b),(0,b)],x0,x1,'zy',b=0) if L()<2 else box(col,x0,x1,a,b,0,.018,0)
    for ry,z in((0,.35),(180,.95),(90,.85),(-90,.85)):
        with at(0,0,-.30 if ry in(90,-90) else 0,ry=ry):
            hw=.85 if ry in(0,180) else .65
            with at(0,0,z if ry in(0,180) else .85): 
                if ry==0: clad(-hw,-.40,y0,y0+1.75); clad(.40,hw,y0,y0+1.75); clad(-.40,.40,y0,y0+.80,R_); clad(-.40,.40,y0+1.55,y0+1.75); frame(Y_,-.44,.44,y0+.78,y0+1.57,-.02,.035,.045); prism(R_,[(.02,y0+1.60),(.02,y0+1.575),(.60,y0+1.40),(.60,y0+1.425)],-.46,.46,'zy',b=.002); [tube('galv',[(s*.42,y0+.95,.03),(s*.42,y0+1.41,.56)],.009,6) for s in(-1,1)]
                else: clad(-hw,hw,y0,y0+1.75)
                [box(Y_,s*hw-.03,s*hw+.03,y0,y0+1.75,-.02,.03,.004) for s in(-1,1)]
    prism(R_,[(-1.10,y0+1.86),(.55,y0+1.70),(.55,y0+1.74),(-1.10,y0+1.90)] and [(-1.10,y0+1.72),(.62,y0+1.98),(.62,y0+2.03),(-1.10,y0+1.77)],-1.02,1.02,'zy',b=.004)
    # railing + ladder
    for s in(-1,1): box(Y_,s*1.07-.03,s*1.07+.03,y0,y0+.95,.97,1.03,.004); box(Y_,s*1.07-.03,s*1.07+.03,y0,y0+.95,.33,.39,.004); box(Y_,s*1.07-.02,s*1.07+.02,y0+.91,y0+.95,.36,1.0,.004); box(Y_,s*1.07-.015,s*1.07+.015,y0+.44,y0+.50,.36,1.0,.003)
    box(Y_,-1.07,-.35,y0+.91,y0+.95,.98,1.02,.004); box(Y_,-1.07,-.35,y0+.44,y0+.50,.985,1.015,.003); box(Y_,-.38,-.32,y0,y0+.95,.97,1.03,.004); box(Y_,.62,.68,y0,y0+.95,.97,1.03,.004) if False else None
    for x in(.42,.98): tube('wood_ext',[(x,0,1.62),(x,y0+.0,1.03)],sec=rrect(.04,.10,.004,1),up=(0,0,1))
    for i in range(6): y=.27+i*.265; z=1.62-.59*y/y0; box('wood_ext',.42,.98,y-.015,y+.015,z-.06,z+.06,.003)
    # flag + ring + sign
    tube('galv',[(.95,y0,-.9),(.95,4.35,-.9)],.014,8) if False else None; torus_ring(-.70,y0+1.2,.385); box('wood_paint#f4efe0',-.55,.55,h-.50,h-.16,1.03,1.055,.004); text('paint#c8321f','SALVAVIDAS',.14,.004,0,h-.40,1.055) if L()<2 else None
    [cbox(sx*.98-.12,sx*.98+.12,0,h,sz*.92-.12,sz*.92+.12) for sx in(-1,1) for sz in(-1,1)]; cbox(-1.1,1.1,h-.1,h+.035,-1.05,1.05); cbox(-.87,.87,y0,y0+1.9,-.97,.37)
def torus_ring(x,y,z,R=.24,r=.055):
    q=np.linspace(0,2*PI,seg(28,10),endpoint=False); tube('plastic#e8501c',np.c_[x+R*np.cos(q),y+R*np.sin(q),np.full(len(q),z+r)],r,10,closed=True,g=False); [tube('canvas#f4f2ea',[(x+R*math.cos(a+d),y+R*math.sin(a+d),z+r) for d in(-.16,0,.16)],r*1.06,10,g=False) for a in np.arange(4)*PI/2+.78]
    if L()<2: q=np.linspace(0,2*PI,33); tube('rope',np.c_[x+(R+r+.012+.022*np.sin(q*4)**2)*np.cos(q),y+(R+r+.012+.022*np.sin(q*4)**2)*np.sin(q),np.full(33,z+r)],.006,5,g=False)
def hull(mat,inside,Lh,W,H,sheer=.18,n=22,m=9,bow=.0,stern=.62,thick=.03,dead=.35,rub='paint_aged#1c4f7a',band=None):
    """open boat hull along z (bow +z), keel at y=0. returns width/height functions"""
    t=np.linspace(0,1,seg(n,8)+1); k=seg(m,4); hw=lambda t: W/2*np.where(t<.45,stern+(1-stern)*np.sin(t/.45*PI/2),np.clip(1-(np.maximum(np.asarray(t,float)-.45,0)/.55)**2.3,0,1)**.8+.0); top=lambda t: H*(1+.0*t)+sheer*((np.abs(t-.35))/.65)**2*H*1.6; keel=lambda t: H*.55*np.clip((t-.80)/.2,0,1)**2.2+H*.08*np.clip((.15-t)/.15,0,1); z=lambda t: (t-.5)*Lh
    a=np.linspace(0,1,k+1); 
    def sect(tt,off=0.):
        w=max(.012,float(hw(np.array(tt)))-off); y1=float(top(np.array(tt))); y0=float(keel(np.array(tt)))+off*1.2; P=[]
        for q in a: P.append((w*(math.sin(q*PI/2)**.62 if q>0 else 0)*(1-.10*(1-q)),y0+(y1-y0)*(1-math.cos(q*PI/2))**1.05))
        return np.array(P)
    for s in(-1,1):
        for off,mt in((0,mat),(thick,inside)):
            X=np.array([[(s*p[0],p[1],z(tt) if off==0 else z(min(tt,.985))) for p in sect(tt,off)] for tt in t]); V=X.reshape(-1,3); F=grid_f(len(t),k+1); n_=mnormals(V,F); c=n_[:,0].mean()*s
            if (c<0)==(off==0): F=F[:,[0,2,1]]; n_=-n_
            if off==0: n_[np.arange(0,len(V),k+1)]=np.array([0,-1,0.])
            lv=np.linspace(0,1,len(t)); uv=np.c_[np.repeat(lv*Lh,k+1),-np.tile(a*(H+W*.4),len(t))]; vc=None
            emit(mt,V,n_,uv,F)
        g=np.array([(s*float(hw(np.array(tt))),float(top(np.array(tt))),z(tt)) for tt in t]); tube(rub,g,sec=[(.035,-.05),(.035,.012),(-.03,.012),(-.03,-.05)] if s>0 else [(.03,-.05),(.03,.012),(-.035,.012),(-.035,-.05)],up=(0,1,0),g=False)
    # transom
    S_=sect(0.); poly=[(p[0],p[1]) for p in S_]+[(-p[0],p[1]) for p in S_[::-1]]; prism(mat,poly,z(0)-.001,z(0)+thick,b=0)
    return hw,top,keel,z
@prop('rowboat',BE,(1.35,.72,3.7),mass=95,mat='wood',knock=500,breaks=(8,'wood'),cat='beach',lods=4,notes='bow +z, keel at y=0; waterline about y=0.22')
def f():
    hw,top,keel,z=hull('wood_paint#1f6f8f','wood_paint#d9cfae',3.6,1.30,.46,rub='wood_paint#e9e2cf')
    for t in(.20,.50,.74): w=float(hw(np.array(t)))*.93-.03; y=.33; box('wood_paint#e9e2cf',-w,w,y-.016,y+.016,z(t)-.11,z(t)+.11,.004)
    if L()<2:
        for t in np.linspace(.10,.88,9): w=float(hw(np.array(t)))-.062; k0=float(keel(np.array(t)))+.055; T_=float(top(np.array(t)))-.05; tube('wood_paint#cbbf9c',[(-w*.97,T_,z(t)),(-w*.84,k0+(T_-k0)*.45,z(t)),(-w*.46,k0+.075,z(t)),(0,k0+.012,z(t)),(w*.46,k0+.075,z(t)),(w*.84,k0+(T_-k0)*.45,z(t)),(w*.97,T_,z(t))],sec=rrect(.03,.022,.003,1),up=(0,0,1),fil=.06,g=False)
        for s in(-1,1): w=float(hw(np.array(.42))); cyl('galv',.011,.0,.05,s*w,z(.42),s=8) if False else tube('galv',[(s*w-.03,.50,z(.42)),(s*w-.03,.58,z(.42)),(s*w+.03,.58,z(.42)),(s*w+.03,.50,z(.42))],.007,6,fil=.02)
        for s in(-1,1): 
            with at(s*.19,.375,-.12,ry=-s*2.5): tube('wood_pine',[(0,0,-1.25),(0,.03,.75)],.020,8); prism('wood_paint#c8321f',[(-.03,.72),(.03,.72),(.075,.86),(.07,1.30),(-.07,1.30),(-.075,.86)],.02,.036,'xz',b=.004)
        q=np.linspace(0,7*PI,60); tube('rope',np.c_[.10*np.cos(q)*(1-.03*q/6),.09+.0055*q,1.05+.10*np.sin(q)*(1-.03*q/6)],.010,5,g=False)
    text('paint#e9e2cf','CACHEMA',.10,.002,0,0,0) if False else None
    chull([(x,y,zz) for zz in(-1.8,.6) for x,y in((-.6,.5),(.6,.5),(-.3,0),(.3,0))]+[(0,.7,1.8),(0,.3,1.6)])
@prop('fishing_boat',BE,(2.3,3.2,6.9),mass=1900,mat='wood',anchored=False,knock=20000,breaks=(14,'wood'),cat='beach',lods=4,notes='bow +z, keel y=0; waterline about y=0.48; nav lights em_led_red/green')
def f():
    hw,top,keel,z=hull('wood_paint#e8e4d6','wood_paint#4a8a9a',6.6,2.2,.95,sheer=.30,rub='wood_paint#c8321f',thick=.05,n=26,m=10)
    hw2=lambda t: float(hw(np.array(t)))
    # painted band just under the gunwale
    for s in(-1,1):
        t=np.linspace(.0,.985,seg(24,8)+1); V=[];U=[]
        for tt in t: w=hw2(tt); T_=float(top(np.array(tt))); V+=[(s*(w*.985+.006),T_-.30,z(tt)),(s*(w+.006),T_-.05,z(tt))]; U+=[(z(tt),.3),(z(tt),.05)]
        V=np.array(V); F=np.array([q for i in range(len(t)-1) for q in((2*i,2*i+2,2*i+3),(2*i,2*i+3,2*i+1))]); n_=mnormals(V,F)
        if n_[:,0].mean()*s<0: F=F[:,[0,2,1]]; n_=-n_
        emit('wood_paint#1f6f8f',V,n_,U,F)
    y=.52
    for i in range(12 if L()<2 else 4): n=12 if L()<2 else 4; t=.06+i*.80/n; zz=z(t); w=hw2(t+.02)*.93; box('wood_ext',-w,w,y-.018,y+.0,zz,zz+.80/n*6.6-.008,.002,grain='x')
    # wheel house
    C_='wood_paint#e8e4d6'; zc=-1.35; 
    for s in(-1,1): prism(C_,[(zc-.62,y),(zc+.62,y),(zc+.50,2.25),(zc-.62,2.25)],s*.62-.02,s*.62+.02,'zy',b=.003,holes=[[(zc-.42,1.35),(zc+.40,1.35),(zc+.34,2.05),(zc-.42,2.05)]]); pane_x(s*.62,1.35,2.05,zc-.42,zc+.37,'glass_tint')
    box(C_,-.62,.62,y,1.32,zc+.52,zc+.56,.003); box(C_,-.62,.62,2.07,2.25,zc+.47,zc+.51,.003); [box(C_,x-.03,x+.03,1.32,2.07,zc+.49,zc+.53,.003) for x in(-.59,0,.59)]; pane(-.56,.56,1.32,2.07,zc+.51,mat='glass_tint'); box('wood_paint#c8321f',-.74,.74,2.25,2.30,zc-.74,zc+.70,.01)
    tube('galv',[(0,2.30,zc),(0,3.15,zc)],.022,8); tube('galv',[(-.35,2.95,zc),(.35,2.95,zc)],.012,6); cyl('em_led_white',.03,3.12,3.18,0,zc,s=10); sphere('em_led_red',.035,-.66,2.36,zc+.4,10); sphere('em_led_green',.035,.66,2.36,zc+.4,10)
    # nets, crates, buoys, outboard, name
    f_=S.disp(S.u(S.ell((0,.60,1.1),(.55,.22,.60)),S.ell((.25,.66,.75),(.35,.22,.35)),k=.2),lambda P:.03*np.sin(P[:,0]*21+3*np.sin(P[:,2]*6))*np.sin(P[:,2]*19)); sdf('net#2f7a5a' if False else 'mesh_fabric#2f7a5a',S.sub(f_,S.box((0,.0,1),(2,.52,2))),(-.7,.45,.3),(.75,1.0,1.8),.025,1600,key='net')
    if L()<2: [sphere('plastic#e8661a',.075,x,yy,zz,12) for x,yy,zz in((.3,.90,.8),(-.2,.84,1.0),(.05,.86,1.35),(.45,.66,1.45))]; crate(-.35,y,2.05,.55,.22,.38); crate(.33,y,2.0,.55,.22,.38,ry=8); [food_fish(-.52+i*.08,.72,2.05+rnd(-.05,.05)) for i in range(5)] if False else None
    if L()<2:       # name follows the hull curve letter by letter
        for s in(-1,1):
            tt=np.linspace(.70,.93,60) if s<0 else np.linspace(.93,.70,60); C=np.array([(s*(hw2(q)*.99+.010),float(top(np.array(q)))-.225,z(q)) for q in tt]); dl=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; p=.06
            for ch in 'GAVIOTA II':
                G_,w_=glyphs(ch,__import__('fetch').font('Archivo Black'),.12); i=np.searchsorted(dl,p+w_/2); i=min(max(i,1),59); d=C[i]-C[i-1]; c=C[i-1]+d*((p+w_/2-dl[i-1])/max(dl[i]-dl[i-1],1e-6)); 
                if ch!=' ': 
                    with at(*c,ry=math.degrees(math.atan2(-d[2],d[0]))): [prism('paint#f4efe0',[(a_-w_/2,b_) for a_,b_ in o],0,.004,b=0,holes=[[(a_-w_/2,b_) for a_,b_ in h_] for h_ in hs],ends='+') for o,hs in G_]
                p+=w_
    M_='plastic_gloss#22262a'; box(M_,-.13,.13,1.02,1.42,-3.55,-3.20,.05); prism('metal_dark',[(-3.42,.15),(-3.30,.15),(-3.28,1.02),(-3.46,1.02)],-.045,.045,'zy',b=.01); tube('metal_dark',[(0,1.28,-3.25),(0,1.34,-2.85)],.016,8)
    [tube('rubber',[(s*(hw2(t)+.02),.86,z(t))]+[(s*(hw2(t)+.10),.80-.17*math.sin(q)+.0,z(t)+.17*math.cos(q)) for q in np.linspace(-PI,PI,14)][:0] or [(s*(hw2(t)+.10),.72+.20*math.sin(q),z(t)+.20*math.cos(q)) for q in np.linspace(0,2*PI,14,endpoint=False)],.065,8,closed=True,g=False) for s in(-1,1) for t in(.32,.62)] if L()<3 else None
    chull([(x,yy,zz) for zz in(-3.3,1.0) for x,yy in((-1.1,.95),(1.1,.95),(-.6,.1),(.6,.1))]+[(0,1.4,3.3),(0,.7,2.9)]); cbox(-.72,.72,.5,2.3,zc-.7,zc+.7)
@prop('paraglider_canopy',BE,(11.0,7.6,3.0),mass=6,mat='fabric',lods=4,cat='beach',ld=2.,notes='flight pose, leading edge +z, pilot carabiners at [+-0.22,0,0]; canopy arc apex at y~7.4; material a_games (item glider)',grime=.05)
def f():
    n=seg(40,10); m=seg(12,4); sp=np.linspace(-1,1,n+1); A=math.radians(62); R=5.5/ (A*1.0); yc=7.35-R; mm,(u0,v0,u1,v1)=rect('a_games:glider')
    ch=lambda s: 2.75*np.sqrt(np.clip(1-(np.abs(s)*.93)**2.4,0,1)); foil=lambda c,t: t*(1.4845*np.sqrt(c)-.63*c-1.758*c**2+1.4215*c**3-.5075*c**4)
    def pt(s,c,top):
        a=s*A; C_=ch(s); h=C_*foil(c,.95 if top else .95)*(1.0 if top else -.22)*(1+.035*np.abs(np.cos(s*n/2*PI if L()==0 else 0))*(1 if top else .6)*(c>.02)); r=R+h; zz=(.36-c)*C_-.32*np.abs(s)**2; return np.stack([r*np.sin(a),yc+r*np.cos(a),zz],-1)
    c=np.linspace(0,1,m+1)**1.6; SS,CC=np.meshgrid(sp,c,indexing='ij')
    for top in(1,0):
        P=pt(SS,CC,top).reshape(-1,3); F=grid_f(n+1,m+1); N=mnormals(P,F); 
        if (N[:,1].mean()>0)!=(top==1): F=F[:,[0,2,1]]; N=-N
        uv=np.c_[u0+(u1-u0)*(SS.ravel()*.5+.5),v0+(v1-v0)*CC.ravel()]; emit(mm,P,N,uv,F,raw=True,vc=None if top else np.full((len(P),3),.82))
    # cell mouths
    if L()<2:
        for i in range(0,n): s=(sp[i]+sp[i+1])/2; q=pt(np.array([s]),np.array([.012]),1)[0]*.5+pt(np.array([s]),np.array([.03]),0)[0]*.5; 
    # lines : A,B,C rows, cascades to risers
    if L()<3:
        k=9 if L()<2 else 5
        for si in(-1,1):
            car=np.array([si*.22,0,0]); ris=[car+np.array([si*.02,.48,.05-.07*j]) for j in range(3)]
            for j,cc in enumerate((.10,.38,.68)):
                ss=np.linspace(.10,.93,k)*si; mid=None
                for g_ in range(0,k,3):
                    grp=ss[g_:g_+3]; P=[pt(np.array([s]),np.array([cc]),0)[0] for s in grp]; c_=np.mean(P,0); kn=ris[j]+(c_-ris[j])*.62; rod('nylon#e8c21a' if j==0 else 'nylon#c8321f',ris[j],kn,.0022,3,caps=False); [rod('nylon#e8c21a' if j==0 else 'nylon#c8321f',kn,p,.0016,3,caps=False) for p in P]
                box('nylon#22262a',min(car[0],ris[j][0])-.009,max(car[0],ris[j][0])+.009,.02,.48,ris[j][2]-.004,ris[j][2]+.004,0) if L()<2 else None
        for si in(-1,1): 
            for s in(.35,.6,.85): rod('nylon#f0f0ea',(si*.26,.55,-.12),pt(np.array([si*s]),np.array([.995]),0)[0],.0018,3,caps=False)
@prop('paraglider_harness_pack',BE,(.46,.80,.36),mass=16,mat='fabric',knock=30,cat='beach')
def f():
    with at(0,-.034,0): _pack()
    cbox(-.22,.22,0,.76,-.15,.2)
def _pack():
    N1='nylon#1f2f3a';N2='nylon#e2572a'; wr=lambda P:.007*np.sin(P[:,1]*34+4*np.sin(P[:,0]*11))*np.sin(P[:,0]*23+P[:,2]*17)+.004*np.sin(P[:,1]*71+P[:,0]*30+5*np.sin(P[:,2]*14))
    sdf(N1,S.disp(S.u(S.box((0,.40,0),(.20,.36,.13),.10),S.box((0,.30,.13),(.15,.17,.07),.06),k=.05),wr),(-.27,0,-.2),(.27,.84,.27),.011,2600,key='b')
    prism(N2,rrect(.24,.26,.05,3,0,.32),.196,.206,b=.003); tagtext('ALCATRAZ',0,.36,.2062,.030,'#f6f2e6',font=__import__('fetch').font('Righteous')); [box('nylon#0f1214',-.21,.21,y-.012,y+.012,.0,.0,0) for y in()]
    if L()<2: [tube('nylon#14181b',[(-.212,y,-.05),(-.20,y+.01,.13),(-.10,y+.01,.205),(.10,y+.01,.205),(.20,y+.01,.13),(.212,y,-.05)],sec=[(.012,-.0015),(.012,.0015),(-.012,.0015),(-.012,-.0015)][::-1],up=(0,1,0),fil=.03,g=False) if False else None for y in(.55,)]; [cushion('mesh_fabric#1a1e22',.075,.60,.035,s*.10,.12,-.155,p=4,puff=.05) for s in(-1,1)]; tube('nylon#14181b',[(-.05,.76,-.02),(-.05,.83,-.02),(.05,.83,-.02),(.05,.76,-.02)],.010,6,fil=.03); sphere('plastic_gloss#f0f0ea',.135,.0,.745,.10,18,sy=.80) if False else None; [box('plastic#111',s*.14-.018,s*.14+.018,.50,.53,.165,.185,.003) for s in(-1,1)]
@prop('windsock',BE,(2.1,5.2,.5),mass=38,anchored=True,cat='beach',breaks=(3,'metal'),lods=4,notes='node `sock` yaws with the wind (points +x at rest)')
def f():
    cb('concrete',0,-.02,0,.36,.08,.36,.01); anchor(.22,.06); cyl('paint_aged#e9e6de',.035,.07,5.02,s=14,r2=.024); lathe('galv',[(.03,5.02),(.03,5.10),(0,5.12)],12)
    with node('sock',(0,5.0,0),type='spin',axis='y'):
        tube('galv',[(0,4.96,0),(.12,4.96,0)],.010,6); q=np.linspace(0,2*PI,seg(20,8),endpoint=False); tube('galv',np.c_[np.full(len(q),.13),4.90+.22*np.cos(q),.22*np.sin(q)],.007,6,closed=True,g=False)
        rc=rect('a_textile:sock')[1]; surf('a_textile',lambda u,v:(.13+1.85*v,4.90-.16*v**1.5+(.22-.12*v)*np.cos(u*2*PI)*(1+.06*np.sin(v*22)*v),(.22-.12*v)*np.sin(u*2*PI)+.05*np.sin(v*6)*v),16,12,two=True,raw=(rc[1],rc[0],rc[3],rc[2]) if False else rc) if False else sock(rc)
    ccyl(.04,0,5.0)
def sock(rc):
    nu,nv=seg(16,8),seg(12,5); u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1),indexing='ij'); r=.22-.12*v; P=np.stack([.13+1.85*v,4.90-.16*v**1.5+r*np.cos(u*2*PI)*(1+.05*np.sin(v*22)*v),r*np.sin(u*2*PI)+.05*np.sin(v*6)*v],-1).reshape(-1,3); F=grid_f(nu+1,nv+1); N=mnormals(P,F); C_=np.c_[P[:,0],4.90-.16*v.ravel()**1.5,.05*np.sin(v.ravel()*6)*v.ravel()]
    if np.einsum('ij,ij->i',N,P-C_).mean()<0: F=F[:,[0,2,1]];N=-N
    uv=np.c_[rc[0]+(rc[2]-rc[0])*v.ravel(),rc[1]+(rc[3]-rc[1])*u.ravel()]; m=len(P); emit('a_textile',np.r_[P,P],np.r_[N,-N],np.r_[uv,uv],np.r_[F,F[:,[0,2,1]]+m],raw=True)
AD='street_ads'
def bbframe(w,h,y0,key,key2=None,d=.35,floods=4,walk=True):
    S_='paint_aged#8a9298'
    for s,k in((1,key),(-1,key2)):
        with at(ry=0 if s>0 else 180):
            box('alu',-w/2,w/2,y0,y0+h,d/2-.05,d/2-.005,.004,skip='-z' if s>0 else ''); 
            if k: dq(k,(0,y0+h/2,d/2-.005),w-.10,h-.10,off=.003); frame('paint_aged#3b4246',-w/2-.05,w/2+.05,y0-.05,y0+h+.05,d/2-.03,d/2+.045,.10)
    for i in range(5 if L()<2 else 3): x=-w/2+.3+i*(w-.6)/(4 if L()<2 else 2); [box(S_,x-.04,x+.04,y0,y0+h,s*(d/2-.09)-.035,s*(d/2-.09)+.035,.003) for s in(-1,1)]
    if walk:
        box('diamond_plate',-w/2,w/2,y0-.34,y0-.30,d/2,d/2+.62,.003); [box(S_,x-.03,x+.03,y0-.40,y0-.34,-d/2,d/2+.62,.003) for x in np.linspace(-w/2+.2,w/2-.2,5)]
        for y in(y0+.0,): pass
    for i in range(floods):
        x=-w/2+w*(i+.5)/floods
        if L()<3: tube(S_,[(x,y0-.32,d/2+.60),(x,y0-.25,d/2+1.05)],.020,6); 
        with at(x,y0-.20,d/2+1.10,rx=-38): box('paint#2a2f32',-.17,.17,-.05,.05,-.13,.13,.012); dq('em_cool',(0,.0505,0),.29,.21,'+y')
        light((x,y0-.12,d/2+1.10),(.93,.97,1),5200,(0,.72,-.69),'spot',100,mat='em_cool')
@prop('billboard_street',AD,(8.1,9.2,1.7),mass=4200,anchored=True,breaks=(6,'metal'),lods=4,cat='street',notes='8x4 m double-sided on a 5 m column; faces +z and -z; ad faces are a_ads, lit by em_cool floods')
def f():
    C_='paint_aged#7d868b'; cyl('concrete',.95,-.05,.22,s=28,b=.03); cyl(C_,.62,.22,.27,s=24,b=.005); [screw('galv',.54*math.cos(a),.27,.54*math.sin(a),.035,'y',hexa=True) for a in np.arange(12)*PI/6]; cyl(C_,.36,.27,5.2,s=28,b=.01); [prism(C_,[(.35,.27),(.60,.27),(.35,.85)],-.012,.012,b=0) if False else None for _ in()]
    for i in range(6 if L()<2 else 0): 
        with at(ry=i*60+30): prism(C_,[(.35,.27),(.60,.27),(.36,.80)],-.010,.010,b=0)
    box(C_,-3.6,3.6,4.72,5.0,-.12,.12,.006); [box(C_,x-.06,x+.06,4.62,4.72,-.5,.5,.004) for x in(-3,-1,1,3)]; bbframe(8,4,5.05,'a_ads:bb_garza','a_ads:bb_plaza',.42,4)
    if L()<2: [tube(C_,[(s*.18,.6,.40),(s*.18,4.7,.40)],.016,6) for s in(-1,1)]; [tube(C_,[(-.18,y,.40),(.18,y,.40)],.010,5) for y in np.arange(.8,4.7,.32)]
    ccyl(.4,0,5.0); cbox(-4.05,4.05,5,9.1,-.25,.25)
@prop('billboard_roof',AD,(10.2,6.3,3.2),mass=2600,anchored=True,breaks=(7,'metal'),lods=4,cat='rooftop',notes='10x5 m sign on a rooftop truss; face +z')
def f():
    G_='galv'; w,h,y0=10,5,1.05
    bbframe(w,h,y0,'a_ads:bb_farallon',None,.30,5,False)
    for i in range(6 if L()<3 else 3):
        x=-w/2+.4+i*(w-.8)/(5 if L()<3 else 2); tube(G_,[(x,0,-.02),(x,y0+h,-.02)],sec=rrect(.09,.09,.004,1)); tube(G_,[(x,.05,-2.6),(x,y0+h*.86,-.10)],sec=rrect(.07,.07,.004,1),up=(1,0,0)); tube(G_,[(x,.06,-2.6),(x,.06,.30)],sec=rrect(.08,.08,.004,1)); tube(G_,[(x,1.6,-1.72),(x,2.9,-.08)],sec=rrect(.05,.05,.004,1),up=(1,0,0)) if L()<2 else None; cb('concrete',x,-.02,-2.6,.36,.10,.36,.01); cb('concrete',x,-.02,.15,.36,.08,.46,.01)
    for y in(1.6,3.4,5.2): tube(G_,[(-w/2,y,-.10),(w/2,y,-.10)],sec=rrect(.06,.06,.004,1)) if L()<3 else None
    if L()<2: [tube(G_,[(-w/2+.4+i*1.84,.1,-2.5),(-w/2+.4+(i+1)*1.84,2.6,-1.05)],.02,6) for i in range(5)]
    cbox(-5,5,y0,y0+h,-.2,.2); cbox(-5,5,0,y0,-2.7,.3)
@prop('banner_pole',AD,(.95,3.9,.1),mass=26,anchored=True,mount='floor',cat='street',breaks=(2,'metal'),lods=3,notes='banner fits a lamp post: place at the post, arms clamp at y=1.95 and y=3.85; node `banner` may sway')
def f():
    cb('concrete',0,-.02,0,.42,.10,.42,.012); anchor(.24,.08); cyl('paint_aged#2c3330',.038,.098,3.88,s=16); sphere('brass',.055,0,3.92,0,14); [cyl('paint_aged#2c3330',.013,.0,.86,y,0,axis='x',s=8) for y in(3.72,1.92)]; [lathe('paint_aged#2c3330',[(.039,y-.03),(.05,y-.025),(.05,y+.025),(.039,y+.03)],14) for y in(3.72,1.92)]
    with node('banner',(.06,3.70,0),type='cloth',axis='y'): surf('a_ads',lambda u,v:(.09+.68*u,1.94+1.76*v,.035*np.sin(v*5+u*2)*np.sin(v*PI)),4,10,two=True,raw=rect('a_ads:bn_garua')[1])
    ccyl(.05,0,3.9)
