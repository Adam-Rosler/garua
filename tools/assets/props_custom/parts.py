"""Shared sub-assemblies used by several prop modules (all honour the LOD state of kit)."""
from kit import *
def frame(mat,x0,x1,y0,y1,z0,z1,t=.04,b=.002,tb=None):
    """rectangular frame in the xy plane, bar width t, depth z0..z1"""
    tb=t if tb is None else tb; prism(mat,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],z0,z1,b=b,holes=[[(x0+t,y0+tb),(x1-t,y0+tb),(x1-t,y1-t),(x0+t,y1-t)]])
def pane(x0,x1,y0,y1,z,t=.006,mat='glass_clear'):
    """glass sheet (single quad pair, blended)"""
    dq(mat,((x0+x1)/2,(y0+y1)/2,z),abs(x1-x0),abs(y1-y0),'+z',off=t/2); dq(mat,((x0+x1)/2,(y0+y1)/2,z),abs(x1-x0),abs(y1-y0),'-z',off=t/2)
def pane_x(x,y0,y1,z0,z1,mat='glass_clear',t=.006): dq(mat,(x,(y0+y1)/2,(z0+z1)/2),abs(z1-z0),abs(y1-y0),'+x',off=t/2); dq(mat,(x,(y0+y1)/2,(z0+z1)/2),abs(z1-z0),abs(y1-y0),'-x',off=t/2)
def pane_y(y,x0,x1,z0,z1,mat='glass_clear',t=.006,edge=None):
    dq(mat,((x0+x1)/2,y,(z0+z1)/2),abs(x1-x0),abs(z1-z0),'+y',off=t/2); dq(mat,((x0+x1)/2,y,(z0+z1)/2),abs(x1-x0),abs(z1-z0),'-y',off=t/2)
    if edge: 
        for a in((x0,z0,x1,z0),(x0,z1,x1,z1),(x0,z0,x0,z1),(x1,z0,x1,z1)): box(edge,min(a[0],a[2])-.0005,max(a[0],a[2])+.0005,y-t/2,y+t/2,min(a[1],a[3])-.0005,max(a[1],a[3])+.0005,0)
def bar(mat,x,y,z,l=.14,vert=False,r=.005,st=.028):
    """D-handle standing off a +z face"""
    if L()>1: return
    p=[(0,-l/2,0),(0,-l/2,st),(0,l/2,st),(0,l/2,0)]
    with at(x,y,z,rz=0 if vert else 90): tube(mat,p,r,8,fil=r*2.2,fs=3)
def knob(mat,x,y,z,r=.014,l=.024):
    if L()<2: lathe(mat,[(r*.45,0),(r*.40,l*.45),(r*.85,l*.6),(r,l*.78),(r*.82,l*.96),(0,l)],14,x,y,z,axis='z',crease=60)
def castor(x,z,r=.05,h=None,tyre='rubber',brk=False,ry=0,mat='galv'):
    """swivel castor, top plate at y=h (default 2.6 r)"""
    h=h or r*2.6
    with at(x,0,z,ry=ry):
        cyl(tyre,r,-r*.28,r*.28,r,.0+r*.35,axis='x',s=16,b=r*.1); 
        if L()<2: cyl(mat,r*.45,-r*.31,r*.31,r,r*.35,axis='x',s=10)
        for s in(-1,1): prism(mat,[(-r*.05,r*.8),(r*.7,r*.8),(r*.55,h-.012),(-r*.5,h-.012)],s*r*.38-.0015,s*r*.38+.0015,'zy',b=0)
        cyl(mat,r*.5,h-.016,h-.006,0,0,s=12); box(mat,-r*.8,r*.8,h-.006,h,-r*.8,r*.8,.001)
def foot(mat,x,z,r=.018,h=.03,r2=None): lathe(mat,[(0,0),(r,0),(r,h*.35),(r*.45,h*.5),(r*.45,h),(0,h)],12,x,0,z)
def umbrella(keys,R,y,n=8,rise=.42,val=.12,pole=.021,polemat='alu',ribs='galv',y0=0,sag=.05,raw=None,top='plastic#e8e6dc',tilt=0):
    """market umbrella: keys = list of materials cycled over panels, or raw='atlas:item' stretched over each panel. y = height of rim"""
    m=max(2,int((6,4,2,1)[L()])); k=(5,3,2,1)[L()]
    if pole: cyl(polemat,pole,y0,y+rise+.02,s=12)
    def pt(a0,a1,u,v):   # u across panel 0..1, v from top 0..1
        a=a0+(a1-a0)*u; hw=math.pi/n; am=(a0+a1)/2; r=R*v; rc=r*math.cos(hw)/np.cos(a-am); s_=np.sin(np.pi*u)*sag*v*R*.5; h=y+rise*(1-v**1.35)-s_*.6; return rc*np.sin(a),h,rc*np.cos(a)
    for i in range(n):
        a0,a1=2*PI*i/n,2*PI*(i+1)/n; mat=keys[i%len(keys)]; kw={}
        if raw: mat,rc=rect(raw); kw=dict(raw=(rc[0],rc[1],rc[2],rc[3]))
        ii=i
        surf(mat,lambda u,v: tuple(np.array(pt(a0,a1,u,1-v*.995))),k,m,two=True,mn=1,**kw)
        if val:
            def vf(u,v): x_,h_,z_=pt(a0,a1,u,1.); return x_*(1+.01*(1-v)),h_-val*(1-v)*(1-.0*u),z_*(1+.01*(1-v))
            surf(mat,vf,k,1,two=True,mn=1,**kw)
        if L()<2: x_,h_,z_=pt(a0,a0,0,1.); rod(ribs,(0,y+rise-.02,0),(x_*.98,h_-.010,z_*.98),.004,5); rod(ribs,(0,y+rise*.10,0),(x_*.52,y+rise*(1-.52**1.35)-.012,z_*.52),.004,5)
    if L()<2: cyl(top,.035,y+rise-.01,y+rise+.035,s=12,b=.008); cyl(ribs,.032,y+rise*.10-.02,y+rise*.10+.03,s=12)
def awning(keys,x0,x1,y,z0,depth,drop,val=.14,arms='galv',n=None,raw=None,w=.2):
    """striped sloping awning attached at height y / z0 projecting depth and falling drop; keys cycled every w metres"""
    n=n or max(2,int(round((x1-x0)/w))); 
    if L()>1: n=max(2,n//2) if len(keys)<2 else n
    for i in range(n):
        a,b=x0+(x1-x0)*i/n,x0+(x1-x0)*(i+1)/n; m=keys[i%len(keys)]
        V=[(a,y,z0),(b,y,z0),(b,y-drop,z0+depth),(a,y-drop,z0+depth),(a,y-drop-val,z0+depth+.004),(b,y-drop-val,z0+depth+.004)]; nn=np.array([0,depth,drop])/math.hypot(depth,drop); f=(0,0,1)
        P=[V[3],V[2],V[1],V[0]]; emit(m,P,[nn]*4,[(p[0],-(p[2]-z0)) for p in P],[(0,1,2),(0,2,3)]); emit(m,[np.array(p)-nn*.0012 for p in P],[-nn]*4,[(p[0],-(p[2]-z0)) for p in P],[(0,2,1),(0,3,2)])
        # scalloped valance
        k=(6,3,1,1)[L()]; t=np.linspace(0,1,k+1); T_=np.c_[a+(b-a)*t,np.full(k+1,y-drop),np.full(k+1,z0+depth)]; B=np.c_[a+(b-a)*t,y-drop-val*(.62+.38*np.sin(PI*t)) if k>1 else np.full(k+1,y-drop-val*.85),np.full(k+1,z0+depth+.004)]; Q=np.r_[T_,B]; F=[]; 
        for j in range(k): F+=[(k+1+j,k+2+j,j+1),(k+1+j,j+1,j)]
        for s in(1,-1): emit(m,Q-(0 if s>0 else np.array([0,0,.0012])),[(0,0,s)]*len(Q),np.c_[Q[:,0],-Q[:,1]],F if s>0 else [(p,r,q) for p,q,r in F])
    if arms and L()<2:
        for x in(x0+.03,x1-.03): tube(arms,[(x,y-.45,z0),(x,y-drop-.01,z0+depth-.02)],.011,8); tube(arms,[(x,y-.012,z0),(x,y-drop-.012,z0+depth-.01)],.010,8)
        cyl(arms,.012,x0+.02,x1-.02,y-drop-.012,z0+depth-.012,axis='x',s=8)
def tap(mat,x,y,z,h=.22,r=.11,ry=0,lever=True):
    """gooseneck faucet, spout towards +z"""
    with at(x,y,z,ry=ry):
        lathe(mat,[(.026,0),(.026,.008),(.018,.014),(.017,.06),(.013,.065)],16); tube(mat,[(0,.05,0),(0,h,0)]+[(0,h+r/2*math.sin(math.radians(a)),r/2-r/2*math.cos(math.radians(a))) for a in np.linspace(20,180,seg(9,4))]+[(0,h-.04,r)],.0105,10,g=False)
        if L()<2: cyl(mat,.013,h-.055,h-.04,0,r,s=10); 
        if lever and L()<2: tube(mat,[(.015,.045,0),(.045,.05,0),(.075,.075,0)],.0055,8); cyl(mat,.012,.012,.035,.045,0,axis='x',s=10)
def tag(txtkey,x,y,z,w=.06,h=.035,rx=-20):
    with at(x,y,z,rx=rx): dq(txtkey,(0,0,0),w,h)
def bulb(x,y,z,r=.03,mat='em_warm',base='brass',cable=0,cmat='plastic#151515'):
    lathe(mat,[(0,-r*1.35),(r*.6,-r*1.2),(r,-r*.45),(r*.92,r*.25),(r*.5,r*1.0),(r*.42,r*1.35)],14,x,y,z,crease=80,g=False); cyl(base,r*.45,y+r*1.3,y+r*2.0,x,z,s=10)
    if cable: cyl(cmat,.003,y+r*2,y+cable,x,z,s=5,b=0)
def drip(w): pass
def crate(x,y,z,w=.5,h=.18,d=.34,mat='wood_pine',n=3,ry=0,slat=.012):
    """slatted fruit crate, open top; returns inner floor height"""
    with at(x,y,z,ry=ry):
        for i in range(n): hh=h/n; [box(mat,-w/2,w/2,i*hh+.004,(i+1)*hh-.006,s*(d/2-slat/2)-slat/2,s*(d/2-slat/2)+slat/2,.001) for s in(-1,1)]; [box(mat,s*(w/2-slat/2)-slat/2,s*(w/2-slat/2)+slat/2,i*hh+.004,(i+1)*hh-.006,-d/2+slat,d/2-slat,.001) for s in(-1,1)]
        box(mat,-w/2+slat,w/2-slat,0,.008,-d/2+slat,d/2-slat,0)
        if L()<2: [box(mat,sx*(w/2-slat-.012)-.012,sx*(w/2-slat-.012)+.012,0,h,sz*(d/2-slat-.012)-.012,sz*(d/2-slat-.012)+.012,.001) for sx in(-1,1) for sz in(-1,1)]
def pile_far(k,x0,x1,z0,z1,y,s,pile_,back,tint):
    """far LOD of a heap: egg-carton patch coloured from the food's own atlas cell"""
    import edible; w=edible.size(k); r=max(w[0],w[2])*s; nx=int(np.clip((x1-x0)/r,1,(5,2)[L()-2])); nz=int(np.clip((z1-z0)/r,1,(3,1)[L()-2])); pool=edible._D[f'{k}.3.u']; g=np.random.default_rng(5); a,b=2*nx+1,2*nz+1; hh=w[1]*s; V=[];C=[]
    for i in range(a):
        for j in range(b): u,v=i/(a-1),j/(b-1); e=i in(0,a-1) or j in(0,b-1); hi=(i%2)+(j%2); V.append((x0+(x1-x0)*u,y+back*(1-v)+(0 if e and hi<2 else hh*((.45,.7,1.)[hi]+max(0,pile_-1)*(1-(2*u-1)**2)*(1-(2*v-1)**2))),z0+(z1-z0)*v)); C.append((.30,.62,1.05)[hi]*g.uniform(.85,1.1))
    V=np.array(V); F=grid_f(a,b); N=mnormals(V,F)
    if N[:,1].mean()<0: F=F[:,[0,2,1]]; N=-N
    emit('a_edible'+tint,V,N,pool[g.integers(0,len(pool),len(V))],F,raw=True,vc=np.array(C)[:,None]*np.ones(3))
def heap(k,x0,x1,z0,z1,y,s=1.,pile=1.6,jit=.15,tint='',step=None,sc=None,upright=False,back=0,front=0,Lo=1):
    """fill a rectangle with scanned foods, slightly domed. front tilt optional: height rises by `back` towards -z"""
    if L()>=2: return pile_far(k,x0,x1,z0,z1,y,s,pile,back,tint)
    import edible; w=edible.size(k); r=max(w[0],w[2])*s*.96 if step is None else step; nx=max(1,int((x1-x0)/r)); nz=max(1,int((z1-z0)/r))
    if L()>0: nx=max(1,int(nx*(.8,.55,.4)[L()-1])); nz=max(1,int(nz*(.8,.55,.4)[L()-1])); s=s*(1.18,1.7,2.3)[L()-1]
    g=rng(); hh=w[1]*s
    for i in range(nx):
        for j in range(nz):
            u,v=(i+.5+(.25 if j%2 else -.25)*(nx>1))/nx,(j+.5)/nz; dome=(1-(2*u-1)**2)*(1-(2*v-1)**2); 
            edible.food(k,x0+(x1-x0)*np.clip(u,.5/nx,1-.5/nx)+g.uniform(-jit,jit)*r*.4,y+dome*hh*(pile-1)+g.uniform(0,.12)*hh+back*(1-v),z0+(z1-z0)*v+g.uniform(-jit,jit)*r*.4,s*g.uniform(.92,1.05),ry=g.uniform(0,360),rx=0 if upright else g.uniform(-35,35),rz=0 if upright else g.uniform(-60,60),tint=tint,sc=sc,L=Lo)
def sign(key,x,y,z,w,h,t=.004,back='plastic#e8e8e4',n='+z'): box(back,x-w/2,x+w/2,y-h/2,y+h/2,z-t,z,.001); dq(key,(x,y,z),w-.004,h-.004)
def tube_x(mat,x0,x1,y,z,r,s=10,**k): cyl(mat,r,x0,x1,y,z,axis='x',s=s,**k)
def drawers(mat,x0,x1,ys,z,gap=.004,t=.018,h='bar',hm='steel_brushed',b=.0015,hl=.14):
    """stack of drawer fronts between successive ys, faces at z+t"""
    for a,b_ in zip(ys[:-1],ys[1:]):
        box(mat,x0+gap/2,x1-gap/2,a+gap/2,b_-gap/2,z,z+t,b)
        if h=='bar': bar(hm,(x0+x1)/2,b_-min(.05,(b_-a)*.4),z+t,hl)
        elif h=='knob': knob(hm,(x0+x1)/2,(a+b_)/2,z+t)
def doorf(mat,x0,x1,y0,y1,z,side='l',t=.018,gap=.004,h='bar',hm='steel_brushed',b=.0015,hy=None,node_=None,hl=.14,shaker=0,ang=110):
    """cabinet door (hinged node when node_ given); side = hinge side"""
    x0+=gap/2;x1-=gap/2;y0+=gap/2;y1-=gap/2; hx=x0 if side=='l' else x1
    def g():
        if shaker: frame(mat,x0,x1,y0,y1,z,z+t,shaker,b); box(mat,x0+shaker,x1-shaker,y0+shaker,y1-shaker,z,z+t*.45,0)
        else: box(mat,x0,x1,y0,y1,z,z+t,b)
        xx=(x1-.035 if side=='l' else x0+.035); yy=hy if hy is not None else (y0+y1)/2
        if h=='bar': bar(hm,xx,yy,z+t,hl,vert=True)
        elif h=='knob': knob(hm,xx,yy,z+t)
    if node_:
        with node(node_,(hx,y0,z),type='hinge',axis='y',range=(0,-ang) if side=='l' else (0,ang)): g()
    else: g()
