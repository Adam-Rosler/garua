"""High concrete bridge over the ravine, state of 2022: two parallel carriageways on twin arch ribs, open planted median with a steel lattice, two-way cycle lane and salmon sidewalk on the sea side,
red cycle path and footpath on the land side, curved glass screens.  Plan from the municipal survey and the 5 cm photo (local x runs along the bridge towards SSE, +z = sea side)."""
from lm import *; from parts import *; import relief, shapely, shapely.affinity
X0,X1=-57.1,56.6; XC,HS=2.7,32.; ZE,ZG=-14.3,-2.1                                     # land-side deck ZE..ZG, sea-side deck 0..zw(x)
yw=lambda x:np.interp(x,[-57,57],[-.02,.06]); ye=lambda x:np.interp(x,[-57,57],[.16,.19]); zw=lambda x:np.interp(x,[-57,57],[12.9,12.3])
CO,CB='concrete_smooth~ABA89F','concrete_board~ABA79E'; ASW,ASE='w:asphalt_patched~777878','w:asphalt_worn~757878'; WH='plaster#white'; STL='metal_paint~3A3E42'
def ribbon(m,xs,za,ya,zb,yb,mat,up,n=1,c=None,solid=None,uo=0.,vo=0.):
    """band that follows the bridge: (za,ya)..(zb,yb) are numbers or functions of x; faces towards up; n strips across"""
    xs=np.asarray(xs,float); N=len(xs); f=lambda v:np.full(N,float(v)) if np.isscalar(v) else np.asarray(v(xs),float); za,ya,zb,yb=map(f,(za,ya,zb,yb)); P=np.concatenate([np.column_stack([xs,ya+(yb-ya)*t,za+(zb-za)*t]) for t in np.linspace(0,1,n+1)]); k=np.arange(N-1)
    I=np.concatenate([np.concatenate([np.stack([a,a+1,a+N+1],1),np.stack([a,a+N+1,a+N],1)]) for a in(k+j*N for j in range(n))]); t=P[I]; fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); s=1 if (fn@np.asarray(up,float)).sum()>0 else -1; I=I if s>0 else I[:,[0,2,1]]; nn=np.zeros_like(P); [np.add.at(nn,I[:,j],fn*s) for j in range(3)]; nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)
    hor=abs(nn[:,1]).mean()>.6; uv=np.column_stack([P[:,0]+uo,(P[:,2] if hor else -P[:,1])+vo]); m.add(P,nn,uv,I,mat,c(P) if callable(c) else c,**({} if solid is None else {'solid':solid}))
def approach_slabs(m):
    """Join the end girders to the first full cross-sections of the street.

    The ground mesh dips into the concrete footings on the inside of each
    bend. Cover the pockets without moving the cut, lamps, rail or signs.
    The land-side bike lane becomes a parking strip on the far bank.
    """
    sea=np.array([-57.72,X0])
    land=np.array([X1,57.5,58.75,59.72])
    outer=lambda x:np.interp(x,[X1,59.72],[-9.50,-11.26])
    road=lambda x:np.interp(x,[X1,59.72],[ye(X1),.193])
    top=lambda x:road(x)+.15
    with m.solid('asphalt'):
        ribbon(m,sea,2.1,lambda x:np.interp(x,sea,[.005,yw(X0)]),
               8.18,lambda x:np.interp(x,sea,[-.045,yw(X0)]),ASW,(0,1,0),3,solid=True)
        ribbon(m,land,outer,road,-2.38,road,ASE,(0,1,0),3,solid=True)
    with m.solid('stone'):
        ribbon(m,sea,.2,.17,2.1,.17,'w:concrete_weathered~A09B8F',(0,1,0),solid=True)
        ribbon(m,sea,2.1,.17,2.1,yw,'plaster#D9A93A',(0,0,1),solid=True)
        ribbon(m,land,ZE+.02,top,-11.55,top,'w:sidewalk_slab~B7ACA9',(0,1,0),2,solid=True)
        ribbon(m,land,-11.55,top,lambda x:outer(x)-.18,top,'concrete_smooth~BC9599',(0,1,0),solid=True)
        ribbon(m,land,lambda x:outer(x)-.18,top,outer,top,'plaster#E0B23A',(0,1,0),solid=True)
        ribbon(m,land,outer,top,outer,road,'w:kerb_concrete',(0,0,1),solid=True)
        ribbon(m,land,-2.38,road,-2.38,top,'w:kerb_concrete',(0,0,-1),solid=True)
        ribbon(m,land,-2.38,top,-.28,top,'w:concrete_weathered~A09B8F',(0,1,0),solid=True)
    with m.nosolid(),m.lod(L0|L1):
        stripe=lambda x:road(x)+.009
        ribbon(m,land,lambda x:outer(x)+.14,stripe,lambda x:outer(x)+.24,stripe,WH,(0,1,0))
        ribbon(m,[X1+.04,X1+.12],-9.52,stripe,-2.4,stripe,'w:asphalt_new~606163',(0,1,0))

def yi(u): return -2.4-8.1*(np.abs(u)/HS)**2.8                                       # underside of the arch, below the deck
def top(u): return yi(u)+np.interp(np.abs(u),[22,HS],[2.44,1.42])                     # back of the free rib
def gird(u): return np.interp(np.abs(u),[21,24,38,60],[-2.9,-2.55,-1.75,-1.6])       # soffit of the side-span girders
def arrow(x,z,s,L=4.6):
    """road arrow like the painted ones: long shaft, slim head; s=+1 points to +x"""
    q=[(-L/2,-.20),(-L/2,.20),(.55,.13),(.42,.42),(L/2,0),(.42,-.42),(.55,-.13)]; return Polygon([(x+s*a,z+b) for a,b in q])
def build():
    B=LM('puente_villena',y0=71.40); m=B.m; gh=B.gh; gs=lambda x,z:float(gh(np.array([x]),np.array([z]))[0]); X=np.linspace(X0,X1,47); k=lambda f,d:(lambda x:f(x)+d); off=lambda f,d:(lambda x:f(x)+d)
    n1=lambda p:(.90+.20*kit.noise(p[:,[0,2]]*[.35,1.],3.,7,3))[:,None]*np.ones(3)
    approach_slabs(m)
    # ------------------------------------------------------------ carriageways
    with m.solid('asphalt'):
        ribbon(m,X,2.1,yw,7.9,yw,ASW,(0,1,0),3,c=n1,solid=True); ribbon(m,X,7.9,yw,10.25,yw,ASW,(0,1,0),1,c=n1,solid=True); ribbon(m,X,-9.5,ye,-2.38,ye,ASE,(0,1,0),3,c=lambda p:(.95+.1*kit.noise(p[:,[0,2]]*[.2,1.],3.,9,2))[:,None]*np.ones(3),solid=True)
    fl=lambda P,f,mat,d=.012:m.floor(P,lambda x,z:f(x)+d,mat,grid=3.,solid=False)
    with m.nosolid(),m.lod(L0|L1):
        bx=lambda x0,x1,zc,w:sbox(x0,zc-w/2,x1,zc+w/2)
        for x in(-51.4,-44,-36,-28,-20,-12,-3.9,3.9,12.4,21,28,36,44,52): fl(bx(x,min(x+3.7,X1),5.05,.11),yw,WH); fl(bx(x+.1,min(x+3.5,X1),5.38,.05),yw,WH,.011) if -45<x<45 else None
        for x in np.arange(-50.5,54,8.): fl(bx(x,min(x+3.05,X1),-5.98,.11),ye,WH)
        for x,z in((-49.1,3.6),(-49.1,6.4),(49.95,3.6),(49.95,6.4)): fl(arrow(x,z,1),yw,WH)
        for x,z,t in((-49.2,-7.65,'plaster_worn#white'),(-49.2,-4.2,WH),(51.4,-7.65,'plaster_worn#white'),(51.4,-4.2,WH)): fl(arrow(x,z,-1),ye,t)
        x=X0+.4
        while x<X1-1.4: fl(bx(x,x+1.3,9.15,.10),yw,WH); x+=2.5
        for x,s in((-47,-1),(-49,1)): fl(arrow(x,9.15+s*.52,s,1.9).buffer(-.02),yw,WH)
        for x in(-51.7,53.): fl(sbox(x-.05,2.2,x+.05,7.9),yw,'w:concrete_weathered',.008)
        rs=np.random.RandomState(4)                                                 # worn red coating of the cycle lane
        for x0,x1,d in((-50,-27,1.),(-24,-8,.55),(-6,4,.5),(4,46,.35)):
            for x in np.arange(x0,x1,.62):
                if rs.rand()<d*.62: z=rs.uniform(8.5,9.9); q=[(x+math.cos(a)*rs.uniform(.12,.62),z+math.sin(a)*rs.uniform(.06,.24)) for a in np.linspace(0,2*PI,9)[:-1]]; P=Polygon(q).buffer(0).intersection(sbox(X0,8.15,X1,10.2)); fl(P,yw,'concrete_worn~B07C7E',.007) if not P.is_empty else None
        for z in(-9.36,): fl(sbox(X0,z-.05,X1,z+.05),ye,'plaster#E0B23A',.010)
        for x,w,d in((-23,6.,1.4),(12,9.,1.1),(36,8.,1.3),(-38,5.,1.2)):              # repaired patches
            P=shapely.affinity.rotate(sbox(x-w/2,6.6-d/2,x+w/2,6.6+d/2),rs.uniform(-3,3)); fl(P,yw,'w:asphalt_new~606163',.006)
    with m.nosolid():                                                                # low white separators of the cycle lane
        x=X0+.2
        while x<X1-.4:
            e=min(x+2.85,X1-.1); xs=np.array([x,e])
            for a,b,c_,d,up in((7.86,0.,7.88,.07,(0,0,-1)),(7.88,.07,8.02,.07,(0,1,0)),(8.02,.07,8.04,0.,(0,0,1))): ribbon(m,xs,a,k(yw,b),c_,k(yw,d),WH,up)
            x+=3.05
    # ------------------------------------------------------------ sidewalks, kerbs, planted strip, barrier
    red='pavers~DDBBB3'; ped='w:sidewalk_slab~B7ACA9'
    with m.solid('stone'):
        i_=X<-51.3; XA=np.array([X0,-54.,-51.5]); XB=np.concatenate([[-51.5],X[(X>-51.5)&(X<53)],[53.]]); XD=np.array([53.,X1])
        for xs,mt in((XA,'w:sidewalk_slab~C9BDB4'),(XB,red),(XD,'w:sidewalk_slab~CFCBC2')): ribbon(m,xs,10.45,k(yw,.15),off(zw,-.02),k(yw,.15),mt,(0,1,0),2,c=lambda p:(.86+.28*kit.noise(p[:,[0,2]],2.6,3,3))[:,None]*np.ones(3),solid=True)
        for x in(-46.,-34.,-25.9,-14.5,-8.,.4,9.8,20.4,30.6,40.2,50.5): m.floor(sbox(x-.18,10.46,x+.18,float(zw(x))-.75),lambda a,b:yw(a)+.156,'w:sidewalk_slab~D8D2C6',solid=False)
        ribbon(m,X,10.25,yw,10.25,k(yw,.15),'w:kerb_concrete',(0,0,-1)); ribbon(m,X,10.25,k(yw,.15),10.45,k(yw,.15),'w:kerb_concrete',(0,1,0),solid=True)
        ribbon(m,X,-11.35,k(ye,.15),-9.7,k(ye,.15),'concrete_smooth~BC9599',(0,1,0),1,c=n1,solid=True); ribbon(m,X,-12.45,k(ye,.15),-11.55,k(ye,.15),ped,(0,1,0),1,c=n1,solid=True); ribbon(m,X,-12.82,k(ye,.15),-12.45,k(ye,.15),'w:sidewalk_scored~CFC8C2',(0,1,0),solid=True); ribbon(m,X,ZE+.02,k(ye,.15),-12.82,k(ye,.15),ped,(0,1,0),solid=True)
        ribbon(m,X,-11.55,k(ye,.165),-11.35,k(ye,.165),WH,(0,1,0),solid=True)
        for j,x in enumerate(np.arange(X0,X1-.01,1.137)):                             # black and yellow kerb of the land side
            xs=np.array([x,min(x+1.137,X1)]); mt='plaster#E0B23A' if j%2 else 'plaster#black'; ribbon(m,xs,-9.5,ye,-9.5,k(ye,.15),mt,(0,0,1),solid=False); ribbon(m,xs,-9.7,k(ye,.15),-9.5,k(ye,.15),mt,(0,1,0),solid=True)
        # planted strip and parapet beam towards the open gap
        ribbon(m,X,2.1,yw,2.1,k(yw,.20),'plaster#D9A93A',(0,0,1),solid=True); ribbon(m,X,1.9,k(yw,.20),2.1,k(yw,.20),'plaster#D9A93A',(0,1,0),solid=True); ribbon(m,X,.18,k(yw,.17),1.9,k(yw,.17),'w:concrete_weathered~A09B8F',(0,1,0),1,c=(.95,.93,.88),solid=True)
        for a,b,up in(((.18,.17),(.18,1.02),(0,0,1)),((-.06,1.02),(.18,1.02),(0,1,0)),((-.06,-.62),(-.06,1.02),(0,0,-1))): ribbon(m,X,a[0],k(yw,a[1]),b[0],k(yw,b[1]),CO,up,1 if up[1] else 2,solid=True)
        for a,b,up in(((-2.38,0.),(-2.30,.22),(0,.3,1)),((-2.30,.22),(-2.22,.80),(0,0,-1)),((-2.22,.80),(-2.08,.80),(0,1,0)),((-2.08,.80),(-2.08,-.62),(0,0,1))): ribbon(m,X,a[0],k(ye,a[1]),b[0],k(ye,b[1]),CB,(up if up!=(0,.3,1) else (0,.2,-1)),1,solid=True)
    for x in np.arange(-56.,57.,1.05): B.plant('agave',x,1.02+.05*math.sin(x*9),float(yw(x))+.17,yaw=x*2.3,scale=.62+.1*math.sin(x*5.1),variant=int(abs(x)*3)%3)
    # ------------------------------------------------------------ steel lattice over the open gap
    lo,hi=lambda x:ye(x)+.86,lambda x:yw(x)+1.08; z_=lambda t:-2.14+t*2.14
    with m.nosolid():
        for j in range(11):
            t=j/10; q=[(x,float(lo(x)*(1-t)+hi(x)*t+.10*math.sin(PI*t)),z_(t)) for x in(X0+.6,-28.,0.,28.,X1+1.1)]
            with m.lod(L0|L1 if j%5 else ALL): m.tube(q,.024,STL,n=5,cap=False)
        for x in np.arange(X0+.9,X1+1.1,1.3):
            with m.lod(NEAR if int(round((x-X0)/1.3))%2 else L0|L1): m.tube([(x,float(lo(x)*(1-t)+hi(x)*t+.10*math.sin(PI*t))-.03,z_(t)) for t in(0,.33,.66,1.)],.020,STL,n=5,cap=False)
    xs=np.array([X0+.6,0,X1+1.1]); P=np.concatenate([np.column_stack([xs,lo(xs),np.full(3,-2.14)]),np.column_stack([xs,hi(xs),np.zeros(3)])]); m.wtri(P,[(0,1,4),(0,4,3),(1,2,5),(1,5,4)],'metal')
    # ------------------------------------------------------------ structure
    tn=lambda p:((.88+.24*kit.noise(np.asarray(p)*[.45,.22,1.],2.4,5,3))[:,None])*np.array([1,.99,.965]); Xs=np.unique(np.concatenate([np.linspace(X0,X1,58),XC+np.array([-HS,-22,22,HS])]))
    for za,zb,f,ribs in((ZE,ZG,ye,(-10.8,-6.0)),(-.02,zw,yw,(5.0,9.6))):
        d0=float(f(0.)); inn=.75; r0,r1=ribs; zb_=zb if callable(zb) else (lambda x,v=zb:np.full(np.shape(x),v)); E=(za,zb_)
        with m.solid('stone'):
            # slab: cantilever soffits, plate between the ribs, fascias
            ribbon(m,Xs,za,k(f,-.36),r0-inn,k(f,-.62),CO,(0,-1,0),2,c=tn,solid=True); ribbon(m,Xs,r1+inn,k(f,-.62),zb_,k(f,-.36),CO,(0,-1,0),2,c=tn,solid=True); ribbon(m,Xs,r0+inn,k(f,-.66),r1-inn,k(f,-.66),CO,(0,-1,0),2,c=tn,solid=True)
            if za<-10: ribbon(m,Xs,za,k(f,-.36),za,k(f,.24),CO,(0,0,-1),1,c=tn,solid=True); ribbon(m,Xs,za,k(f,.24),za+.16,k(f,.24),CO,(0,1,0)); ribbon(m,Xs,za+.16,k(f,.24),za+.16,k(f,.15),CO,(0,0,1))
            else: ribbon(m,Xs,zb_,k(f,-.36),zb_,k(f,.24),CO,(0,0,1),1,c=tn,solid=True); ribbon(m,Xs,off(zb_,-.16),k(f,.24),zb_,k(f,.24),CO,(0,1,0)); ribbon(m,Xs,off(zb_,-.16),k(f,.15),off(zb_,-.16),k(f,.24),CO,(0,0,-1))
            for x,s in((X0,-1),(X1,1)): zz=float(zb_(x)); m.quad(*([(x,d0-1.7,za),(x,d0-1.7,zz),(x,d0-.02,zz),(x,d0-.02,za)][::-s]),CB)      # end walls
            for zr in ribs:
                fu=[]                                                               # how far each foot runs until it is well inside the slope
                for s in(-1,1):
                    u=26.
                    while u<43 and gs(XC+s*u,zr)<float(top(u))+.35+d0: u+=.25
                    fu.append(min(u+1.3,43.))
                ua=np.linspace(-fu[0],fu[1],61); lowr=[(XC+u,float(yi(u))+d0) for u in ua]; hi_=[]
                for u in ua[::-1]: hi_.append((XC+u,float(top(u))+d0 if abs(u)>22 else -.5+d0))
                P=Polygon(lowr+hi_).buffer(0); G=Polygon([(X0+.3,-1.62+d0),(X0+.3,-.5+d0)]+[(X1-.3,-.5+d0),(X1-.3,-1.62+d0)]+[(XC+u,float(gird(u))+d0) for u in np.linspace(X1-.4-XC,X0+.4-XC,49)]).buffer(0)
                S=unary_union([P,G]).buffer(0); S=max(polys(S),key=lambda g:g.area); w=inn if zr in ribs else inn
                m.prism(S,zr-w,zr+w,CB,front=CB,back=CB,grid=1.6,c=tn,smooth=20)
                for s,u in((-1,fu[0]),(1,fu[1])): x=XC+s*(u-.9); y=min(float(yi(u))+d0+.6,gs(x,zr)+.25); m.box(x-1.5,x+1.5,y-3.4,y,zr-1.35,zr+1.35,'concrete_worn~98938A',bevel=.05)
            # coffers: cross beams between the ribs, lower plate of the arch crown
            for u in np.arange(-36,37,4.5):
                if abs(u)>=22.5 and abs(u)<=HS: y0=float(yi(u))+d0+.25; m.box(XC+u-.18,XC+u+.18,y0,y0+.75,r0+inn-.02,r1-inn+.02,CO)
                ub=float(yi(u)) if abs(u)<22 else float(gird(u)); m.box(XC+u-.17,XC+u+.17,ub+d0+.35,d0-.62,r0+inn-.02,r1-inn+.02,CO) if abs(u)<36 else None
            uu=np.linspace(-21.,21.,29); ribbon(m,XC+uu,r0+inn,lambda x:yi(x-XC)+d0+.42,r1-inn,lambda x:yi(x-XC)+d0+.42,CB,(0,-1,0),2,c=tn,solid=True)
            for x in np.arange(-54,55,4.5):                                          # brackets under the cantilevers
                for a,b,s in((za+.35 if za<-10 else za+.1,r0-inn,1),(r1+inn,float(zb_(x))-.35,-1)):
                    if b-a<1.2: continue
                    h0,h1=(.40,1.05) if s>0 else(1.05,.40); q=[(a,-h0),(b,-h1),(b,-.36),(a,-.36)]; V=np.array([(x+e*.13,y+d0,z) for e in(-1,1) for z,y in q]); I=[(0,1,2),(0,2,3),(4,6,5),(4,7,6),(0,5,1),(0,4,5)]; n_=[]; Pv=[]; Iv=[]
                    for t in I:
                        t=V[list(t)]; g=np.cross(t[1]-t[0],t[2]-t[0]); g/=np.linalg.norm(g); want=np.array([np.sign(t[:,0].mean()-x) if np.ptp(t[:,0])<1e-6 else 0,-1. if np.ptp(t[:,0])>1e-6 else 0,0]); t=t if g@want>0 else t[::-1]; g=g if g@want>0 else -g; Iv.append([len(Pv),len(Pv)+1,len(Pv)+2]); Pv+=list(t); n_+=[g]*3
                    Pv=np.array(Pv); m.add(Pv,np.array(n_),np.column_stack([Pv[:,2]+Pv[:,0],-Pv[:,1]]),np.array(Iv),CO,None,solid=False)
    # abutment walls that close the space under the decks against the ravine
    with m.solid('stone'):
        for L in([(-34.2,ZE+.3),(-34.2,12.5)],[(40.6,12.2),(40.6,-8.),(45.6,ZE+.3)]):
            P=LineString(L).buffer(.45,cap_style=2,join_style=2); q=np.array(P.exterior.coords); lo_=min(gs(a,b) for a,b in q)-2.; m.extrude(P.intersection(sbox(-60,-1e2,60,ZG)),max(lo_,-16.),-.5,CB,vgrid=1.5); m.extrude(P.intersection(sbox(-60,0,60,1e2)),max(lo_,-16.),-.5,CB,vgrid=1.5); m.extrude(P.intersection(sbox(-60,ZG,60,0)),max(lo_,-16.),-1.9,CB)
    # ------------------------------------------------------------ curved glass screens
    arc=np.array([(0,.15),(0,.75),(.03,1.10),(.12,1.48),(.27,1.84),(.47,2.16),(.72,2.42)]); rails=(.42,.72,1.02)
    for f,edge,s,xa,xb in((yw,off(zw,-.09),-1,-51.4,50.2),(ye,lambda x:np.full(np.shape(x),ZE+.09),1,-55.9,56.4)):
        n=round((xb-xa)/2.33); xs=np.linspace(xa,xb,n+1); at=lambda x,u,v:(x,float(f(x))+v,float(edge(x))+s*u)
        with m.nosolid():
            for x in xs:
                for e in(-.055,.055):
                    with m.lod(L0|L1 if e<0 else NEAR): m.loft(np.array([[np.array(at(x+e+a*.008,u,v))+[0,0,b*s] for u,v in arc] for a,b in((-1,-.045),(1,-.045),(1,.045),(-1,.045),(-1,-.045))]).transpose(1,0,2),STL,flat=True,flip=(s>0))
                m.box(x-.12,x+.12,float(f(x))+.15,float(f(x))+.175,float(edge(x))-.10,float(edge(x))+.12,STL)
            q=[at(x,*arc[-1]) for x in xs]; m.tube(q,.058,STL,n=8)
            for v in rails: u=float(np.interp(v,arc[:,1],arc[:,0])); m.tube([at(x,u+.02,v) for x in xs[::4].tolist()+([xb] if (len(xs)-1)%4 else [])],.021,STL,n=5)
            G=np.array([[at(x,u,v) for u,v in arc[1:]] for x in xs]); uv=np.zeros((*G.shape[:2],2)); uv[...,0]=G[...,0]; uv[...,1]=-G[...,1]
            m.loft(G,'glass',uv=uv)
        P=np.array([at(x,u,v) for x in(xa,(xa+xb)/2,xb) for u,v in((0,0),(0,1.1),(.72,2.42))]); m.wtri(P,[t for a in(0,3) for t in((a,a+1,a+4),(a,a+4,a+3),(a+1,a+2,a+5),(a+1,a+5,a+4))],'glass')
    # ------------------------------------------------------------ lamps in the median (steel masts, two flat luminaires)
    for x in(-40.4,-24.8,-9.7,6.1,20.2,34.5,48.9):
        y=float(yw(x))+.17; z=1.3; m.box(x-.17,x+.17,y-.02,y+.06,z-.17,z+.17,STL); m.cyl(x,z,.085,y,y+8.9,STL,n=12,r1=.055)
        with m.nosolid():
            for s,L in((1,2.1),(-1,2.6)):
                m.tube([(x,y+8.55,z),(x,y+8.78,z+s*L*.45),(x,y+8.88,z+s*L)],.036,STL,n=8); zc=z+s*(L+.28); m.box(x-.15,x+.15,y+8.86,y+8.95,zc-.36,zc+.36,STL,bevel=.02); m.floor((x-.12,zc-.31,x+.12,zc+.31),y+8.855,'em_cool',down=True)
                B.light(x,y+8.75,zc,9500,(1,.90,.76),22,'spot',dir=[0,-1,s*.12],cone=140,note='LED luminaire of the bridge')
    # ------------------------------------------------------------ end blocks and name stone
    for x0,x1,z0,z1 in((-57.3,-56.35,-1.9,-.4),(-57.3,-56.35,.1,1.9),(57.75,59.2,-2.2,0),(57.75,58.55,.3,1.75)): y=max(gs((x0+x1)/2,(z0+z1)/2)+.15,.12); m.box(x0,x1,y-1.,y+.62,z0,z1,'w:concrete_weathered~C4BFB8',bevel=.03)
    with m.at(58.5,.78,-1.1,yaw=PI/2): m.extrude(Polygon([(-.62,-.17),(.58,-.15),(.62,.13),(.2,.18),(-.6,.15)]),0.,.52,'stone_white~D9D4C8',bevel=.05)
    with m.at(58.5,.78,-1.1,yaw=PI/2),m.at(-.2,0,.165,yaw=-math.atan2(.03,.8)): [text3d(m,t,'Poppins',0,h,.085,.012,'iron',z=.002,seg=3,lod=L0) for t,h in(('PUENTE',.29),('VILLENA REY',.15))]  # the front is broken at x=.2: lettering on its longer flat part
    # ------------------------------------------------------------ interface with the terrain
    B.cut([(X0+.05,ZE+.05),(-33.6,ZE+.05),(-33.6,12.6),(X0+.05,12.8)],'flat',y=-1.9); B.cut([(45.,ZE+.05),(X1-.05,ZE+.05),(X1-.05,12.2),(41.2,12.2),(41.2,-8.)],'flat',y=-1.9)
    for x in np.arange(-55,-36,.9): B.plant('ivy_wall' if False else 'grass_clump_b',x,-1.05+.5*math.sin(x*3.1),-1.9,scale=1.25)
    for x in np.arange(43,56,.9): B.plant('grass_clump_b',x,-1.05+.5*math.sin(x*3.1),-1.9,scale=1.25)
    # ------------------------------------------------------------ gameplay
    for i,x in enumerate(np.arange(-56,57,8.)):
        B.np(f'n{i}',x,float(ye(x))+.15,-12.1,'path',links=[f'n{i-1}'] if i else []); B.np(f's{i}',x,float(yw(x))+.15,11.2,'path',links=[f's{i-1}'] if i else [])
    B.np('view_w',2.5,float(yw(2.5))+.15,11.7,'view',yaw=0.); B.np('view_e',2.5,float(ye(2.5))+.15,-12.9,'view',yaw=PI)
    for i in(1,3,5,9,11,13): x=-56+8*i+3; B.np(f'lean{i}',x,float(yw(x))+.15,11.75,'view',yaw=0.)
    B.zones=[dict(id='road_a',kind='drive',line=[[X1,round(float(ye(X1)),2),-5.95],[X0,round(float(ye(X0)),2),-5.95]],width=7.1,dir=1),dict(id='road_b',kind='drive',line=[[X0,round(float(yw(X0)),2),5.05],[X1,round(float(yw(X1)),2),5.05]],width=5.8,dir=1),dict(id='cycle_w',kind='cycle',line=[[X0,0,9.15],[X1,0,9.15]],width=2.2,dir=0),dict(id='cycle_e',kind='cycle',line=[[X1,.32,-10.5],[X0,.32,-10.5]],width=1.65,dir=1)]
    B.cam('road',(-54.,1.9,5.),(0,1.6,3.),68); B.cam('walk',(-38,1.8,11.3),(-14,1.6,11.6),66); B.cam('east',(-40,2.0,-12.1),(-8,1.4,-9),66); B.cam('side',(6,-14,66),(3,-6,0),52); B.cam('land',(14,-30,-58),(3,-6,-8),60); B.cam('below',(12,-36.5,20),(-8,-3,-1),76); B.cam('median',(-30,2.6,-4.6),(-14,.6,-.6),62); B.cam('foot',(-6,-22,28),(-25,-8,6),58); B.cam('aerial',(-70,34,56),(0,-6,0),50); B.cam('top',(0,92,.1),(0,0,0),62)
    B.sun=[45,200]; B.more['skipDecks']=['deck_24315546']
    B.notes='Replaces deck_24315546. Plan, lane marks, kerbs, screens, lamps and planting from the 2022 photo and the survey; arch and girder depths from photographs (about 0.4 m).'; return B
if __name__=='__main__': build().finish(rays=26,dist=8.,lods=((1,None),(2,(.5,.02)),(4,(.22,.18))),maxd=(70,220,None),dirt=.6)
