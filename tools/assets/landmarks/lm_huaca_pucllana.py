"""Huaca Pucllana (adobe pyramid and courts) from huaca_site.py: courts as walls on their traced outlines, the pyramid as a height field of adobe courses whose ledges follow the dark riser lines of the aerial photo."""
from lm import *; from parts import *
from yard import flight
import shapely, huaca_site as hs, os
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree
from scipy.ndimage import median_filter
from PIL import Image, ImageDraw
AX=math.radians(13.2); D=np.array([-math.sin(AX),math.cos(AX)]); NN=np.array([math.cos(AX),math.sin(AX)]); O=np.array([0.,0.])   # t runs SSW along the pyramid, u ESE across it
tu=lambda p:np.column_stack([(np.atleast_2d(p)-O)@D,(np.atleast_2d(p)-O)@NN]); xy=lambda q:O+np.atleast_2d(q)[:,:1]*D+np.atleast_2d(q)[:,1:2]*NN
SH,SB,TP,DU,GR,MU,PZ='adobe_shelf~A39680','adobe_shelf_b~998B77','adobe_top~A79C8B','dust~A39786','dust_gravel~A2988A','mud_plaster~A99C89','dust~B9B2A6'   # colours: medians of the 2022 aerial photo
CO=.27; CT,CU=.6,.3; T0,T1,U0,U1=-112.,204.,-62.,72.   # one adobe course; cell size; extent
PATH=[(-17,-103.5),(-20.1,-93.1),(-12.2,-91.3),(-5,-91),(1,-88.6),(-1.4,-82),(-4,-76),(-7.8,-62),(-10,-50),(-7,-46.8),(0,-45.4),(7,-40.6),(14,-35.6),(23,-29.),(29.4,-26.6),(31.4,-24.6),(30.6,-19),(29.,-9),(27.5,0),(25.9,9.2),(16,7.3),(5,4.5),(0,7.8),(-6,6.6),(-18,3.7),(-21,8),(-24,18),(-21.4,29),(-17,32.2),(-8,32.8),(2,33.2)]   # visitors' path on the aerial photo: from the plaza round the north-west corner, up the wooden stair and the light strip, over the top.  Exactly 31 points: mission m10 cuts it at a7 and a30
RAMP=[(1,-88.6),(11,-85.8),(20,-82.),(28,-78.6),(38,-75.8),(47.4,-73.)]   # the light strip goes on to the east edge
CLIMB=[(69.7,-77),(48,-73)]; PITCH=1e3      # CLIMB: not a visitors' way, only kept passable on foot (it was the way up in the game until now)
def near_way(TC,UC,w=1.7):
    """cells beside a walking line: there the floor keeps its fine steps"""
    p=xy(np.column_stack([TC.ravel(),UC.ravel()])); L=shapely.MultiLineString([[q[:2] for q in PATH],RAMP,CLIMB,DOWN]); return (shapely.distance(L,shapely.points(p))<w).reshape(TC.shape)
def level_ways(TC,UC,H,v0,G):
    """trodden ways: along each line the floor follows the median of the ledges beside it, without jumps"""
    p=xy(np.column_stack([TC.ravel(),UC.ravel()])); tr=cKDTree(p); h=np.where(H.ravel()>-50,H.ravel(),G.ravel()); q=smooth_path(np.array(PATH,float)[:,:2],PITCH); H=H.copy().ravel()
    for L in(np.array(q)[2:,:2],RAMP,CLIMB,DOWN):
        l=LineString(L); n=int(l.length/.5); c=np.array([l.interpolate(l.length*i/n).coords[0] for i in range(n+1)]); v=np.array([np.median(h[k]) if len(k) else np.nan for k in tr.query_ball_point(c,1.1)]); ok=np.isfinite(v)
        if not ok.any(): continue
        w=np.interp(np.arange(n+1),np.where(ok)[0],v[ok]); k=np.exp(-.5*(np.arange(-12,13)/4.)**2); k/=k.sum(); w=np.convolve(np.pad(w,12,'edge'),k,'valid'); d,i=cKDTree(c).query(p,distance_upper_bound=1.15); s=(d<1.15)&(H>-50); H[s]=np.round((w[i[s]]-v0)/.09)*.09+v0
    return H.reshape(TC.shape)
def flank():
    """riser lines of the 2022 aerial photo on the (t,u) grid: darkness of lines along t and along u"""
    f=os.path.join(os.path.dirname(os.path.abspath(__file__)),'huaca_lines.npz'); z=np.load(f); return z['along_t'].astype(float)/255,z['along_u'].astype(float)/255
def smooth_base(g):
    P=np.array(hs.PTS); w=xy(np.array([(t,u) for t in np.arange(T0-10,T1+11,8.) for u in(U0-10,U1+10)]+[(t,u) for t in(T0-10,T1+10) for u in np.arange(U0,U1,8.)])); w=np.array([p for p in w if np.hypot(*(P[:,:2]-p).T).min()>14]); gg=g(w[:,0],w[:,1])
    return LinearNDInterpolator(np.vstack([P[:,:2],w]),np.concatenate([P[:,2]+V0(g),gg]))
def earth(B):
    """unexcavated earth: the smooth mound, but at the edge of the site it comes down to the ground inside the fence.  The 2022 aerial photo shows an eroded flank there; its slope (38 degrees at most) is not measured"""
    f=smooth_base(B.gh); edge=B.foot().boundary
    def y(p):
        p=np.asarray(p,float).reshape(-1,2); g=B.gh(p[:,0],p[:,1]); s=f(p); s=np.where(np.isfinite(s),s,g); t=g+.78*np.clip(shapely.distance(edge,shapely.points(p))-.45,0,None); k=np.clip(.5+(s-t)/2.4,0,1); return np.maximum(np.where(s>g,s*(1-k)+t*k-1.2*k*(1-k),g),g+.03)
    return y
def V0(g): return float(g(np.array([80.]),np.array([-110.]))[0])
def level(L,X,v0,S):
    if L is None: return S
    if isinstance(L,str): return S+float(L.split('+')[1])
    if isinstance(L,tuple): (a,va),(b,vb)=L; return v0+va+(vb-va)*np.clip((X-a)/(b-a),0,1)
    return np.full(X.shape,v0+L)
def cover(poly,shape):
    """share of each cell under a plan polygon (4x4 samples)"""
    q=tu(np.array(poly)); k=4; im=Image.new('L',(shape[1]*k,shape[0]*k)); ImageDraw.Draw(im).polygon([((u-U0)/CU*k-.5,(t-T0)/CT*k-.5) for t,u in q],fill=1); return np.asarray(im,float).reshape(shape[0],k,shape[1],k).mean((1,3))
def heights(B):
    g=B.gh; v0=V0(g); nt,nu=int(round((T1-T0)/CT)),int(round((U1-U0)/CU)); T_=T0+CT*np.arange(nt+1); U_=U0+CU*np.arange(nu+1); tc,uc=(T_[1:]+T_[:-1])/2,(U_[1:]+U_[:-1])/2; TC,UC=np.meshgrid(tc,uc,indexing='ij'); p=xy(np.column_stack([TC.ravel(),UC.ravel()])); X,Z=p[:,0].reshape(TC.shape),p[:,1].reshape(TC.shape); G=g(p[:,0],p[:,1]).reshape(TC.shape)
    f=smooth_base(g); S=f(p).reshape(TC.shape); S=np.where(np.isfinite(S),S,G); a,b=flank()
    # move the drop of the smooth surface on to the measured risers, 3 m at a time along each axis
    def warp(S,W,ax,step):
        n=S.shape[ax]; k=int(round(step/(CU if ax else CT))); w=np.moveaxis(W,ax,-1)+.035; c=np.cumsum(w,-1); c=np.concatenate([0*c[...,:1],c],-1); i0=np.arange(n)//k*k; i1=np.minimum(i0+k,n); r=(c[...,np.arange(n)+1]-.5*w-c[...,i0])/(c[...,i1]-c[...,i0]); j=i0+r*(i1-i0)-.5; q=np.moveaxis(S,ax,-1); lo=np.clip(np.floor(j).astype(int),0,n-1); hi=np.clip(lo+1,0,n-1); fr=np.clip(j-lo,0,1); return np.moveaxis(np.take_along_axis(q,lo,-1)*(1-fr)+np.take_along_axis(q,hi,-1)*fr,-1,ax)
    gt,gu=np.gradient(S,CT,CU); m=np.clip((np.abs(gu)-np.abs(gt)*.8)*4,0,1); S1=warp(S,a,1,3.); S2=warp(S,b,0,3.); H=m*S1+(1-m)*S2
    rub=np.zeros(TC.shape,bool)
    for q in hs.RUBBLE: rub|=cover(q,TC.shape)>.5
    rs=np.random.RandomState(5); H=np.round((H-v0)/CO)*CO+v0; g0=np.hypot(gt,gu); H=np.where(g0<.75,median_filter(H,(7,5)),median_filter(H,(3,1))); flat=np.zeros(TC.shape,bool); mat=np.zeros(TC.shape,int)
    for q,L in hs.FLAT: c=cover(q,TC.shape)>.5; y=level(L,X,v0,S); y=np.round((y-v0)/.09)*.09+v0; H=np.where(c,y,H); flat|=c; 
    for x,z,r in hs.HOLES: H=np.where(np.hypot(X-x,Z-z)<r,H-.9,H)
    # niches at the foot of the north face
    c=(X>17)&(X<49)&(Z>-103.9+.0*X)&(Z<-98.4+(X-20)*.02); H=np.where(c&~flat,v0+.12,H)
    for x0,x1 in hs.NICHES: c=(X>x0)&(X<x1)&(Z<-98.2)&(Z>-103.2+(X-20)*.055); H=np.where(c,v0+np.round((2.3+.5*np.clip((Z+103)/4,0,1))/CO)*CO,H)
    ins=(cover([tuple(q) for q in np.array(B.foot().buffer(-.6).exterior.coords)],TC.shape)>.5)&(cover(hs.BODY,TC.shape)>.5); H=np.where(ins&~rub&(H>G+.16),H,-99.); H=level_ways(TC,UC,H,v0,np.where(rub,earth(B)(p).reshape(TC.shape),G)); s2=np.minimum(np.where(np.isfinite(S),S,G),earth(B)(p).reshape(TC.shape)+.3); st=hs.STAIR; a_,b_=np.array(st['foot']),np.array(st['top']); H=np.where(cover([tuple(c) for c in np.array(LineString([a_-(b_-a_)*.12,b_]).buffer(st['w']/2+.1,cap_style=2).exterior.coords)[:-1]],TC.shape)>.35,-99.,H); return T_,U_,TC,UC,H,G,s2,rub&ins,flat,v0
def greedy(K,on):
    """merge equal cells into rectangles: K integer key"""
    nt,nu=K.shape; done=~on; R=[]
    for i in range(nt):
        j=0; row=K[i]
        while j<nu:
            if done[i,j]: j+=1; continue
            k=row[j]; b=j
            while b+1<nu and not done[i,b+1] and row[b+1]==k: b+=1
            a=i
            while a+1<nt and not done[a+1,j:b+1].any() and (K[a+1,j:b+1]==k).all(): a+=1
            done[i:a+1,j:b+1]=True; R.append((i,a+1,j,b+1)); j=b+1
    return np.array(R)
def emit(m,Q,n,uv,mat,c):
    """Q (k,4,3) corner points already in plan coordinates, n (k,3)"""
    k=len(Q); 
    if not k: return
    s=np.einsum('ij,ij->i',np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]),n); I=np.arange(k)[:,None]*4+np.where(s[:,None]>0,[[0,1,2,0,2,3]],[[0,2,1,0,3,2]]); m.add(Q.reshape(-1,3),np.repeat(n,4,0),uv.reshape(-1,2),I.reshape(-1,3),mat,np.repeat(c,4,0))
def skin(m,T_,U_,H,on,flat,G,S,rub,v0,q,seed=9):
    """tops and risers of a height field given on cells; q: height step that counts as different"""
    nt,nu=H.shape; ct,cu=T_[1]-T_[0],U_[1]-U_[0]; rs=np.random.RandomState(seed); W3=lambda t,y,u:(lambda p:np.stack([p[:,0],y,p[:,1]],1))(xy(np.column_stack([t,u])))
    K=np.round((H-v0)/q).astype(int); R=greedy(K*2+flat,on); y=H[R[:,0],R[:,2]]; Q=np.stack([W3(T_[R[:,a]],y,U_[R[:,b]]) for a,b in((0,2),(0,3),(1,3),(1,2))],1); fl=flat[R[:,0],R[:,2]]; area=(R[:,1]-R[:,0])*ct*(R[:,3]-R[:,2])*cu; uv=np.stack([np.column_stack([T_[R[:,a]],U_[R[:,b]]]) for a,b in((0,2),(0,3),(1,3),(1,2))],1); c=(.93+.14*rs.rand(len(R)))[:,None]*np.array([[1.,.985,.96]]); dust=fl&(area>14); up=np.tile([0,1.,0],(len(R),1)); emit(m,Q[dust],up[dust],uv[dust],DU,c[dust]*1.03); emit(m,Q[~dust],up[~dust],uv[~dust],TP,c[~dust])
    low=np.where(on,H,np.where(rub,S-.4,G-.5)); pad=np.full((nt+2,nu+2),-99.); pad[1:-1,1:-1]=low; n_=len(R)
    for di,dj in((1,0),(-1,0),(0,1),(0,-1)):
        nb=pad[1+di:nt+1+di,1+dj:nu+1+dj]; nb=np.where(nb<-50,G-.5,nb); k=on&(H-nb>.02); lo=np.round((nb-v0)/q).astype(int); Q,A=[],[]; o=D*di+NN*dj; X=(lambda M:M if di else M.T); k_,K_,l_,nb_,H_=map(X,(k,K,lo,nb,H)); L0_,L1_=(T_,U_) if di else (U_,T_)
        for i in range(k_.shape[0]):
            js=np.where(k_[i])[0]
            if not len(js): continue
            br=np.where((np.diff(js)>1)|(K_[i,js[1:]]!=K_[i,js[:-1]])|(l_[i,js[1:]]!=l_[i,js[:-1]]))[0]; a,b=js[np.concatenate([[0],br+1])],js[np.concatenate([br,[len(js)-1]])]+1; f=np.full(len(a),L0_[i+1] if di+dj>0 else L0_[i]); y0,y1=nb_[i,a],H_[i,a]; w=(lambda s,yy:W3(f,yy,s)) if di else (lambda s,yy:W3(s,yy,f)); Q.append(np.stack([w(L1_[a],y0),w(L1_[b],y0),w(L1_[b],y1),w(L1_[a],y1)],1)); A.append(np.stack([np.column_stack([L1_[a],-(y0-v0)]),np.column_stack([L1_[b],-(y0-v0)]),np.column_stack([L1_[b],-(y1-v0)]),np.column_stack([L1_[a],-(y1-v0)])],1))
        if Q: Q=np.concatenate(Q); A=np.concatenate(A); n=np.tile([o[0],0,o[1]],(len(Q),1)); h=rs.rand(len(Q))<.4; c=(.92+.16*rs.rand(len(Q)))[:,None]*np.array([[1.,.985,.96]]); [emit(m,Q[s],n[s],A[s],mt,c[s]) for s,mt in((h,SB),(~h,SH))]; n_+=len(Q)
    return n_
def body(B):
    m=B.m; T_,U_,TC,UC,H,G,S,rub,flat,v0=heights(B); on=H>-50; nt,nu=H.shape
    with m.lod(L0),m.nosolid(): n0=skin(m,T_,U_,H,on,flat,G,S,rub,v0,.03)
    k=2; nt2,nu2=nt//k,nu//k; bl=lambda A:A[:nt2*k,:nu2*k].reshape(nt2,k,nu2,k).transpose(0,2,1,3).reshape(nt2,nu2,k*k); on2=bl(on).mean(-1)>=.5; f2=bl(flat).mean(-1)>.5; mean=(bl(np.where(on,H,0)).sum(-1)/np.maximum(1,bl(on).sum(-1))); hi=np.where(f2,np.sort(bl(np.where(on,H,-99.)),-1)[...,2],mean); H2=np.where(on2,np.where(f2,np.round((hi-v0)/.18)*.18,np.round((hi-v0)/.6)*.6)+v0,-99.)
    far=np.where(on2,np.where(f2,np.round((hi-v0)/.3)*.3,np.round((hi-v0)/.9)*.9)+v0,-99.)      # far level and phone: same cells, coarser steps, never thinned out, so tops and fronts stay together (the thinned one had gaps with the sea in them)
    with m.lod(L2),m.nosolid(),m.whole(): skin(m,T_[::k][:nt2+1],U_[::k][:nu2+1],far,on2,f2,bl(G).mean(-1),bl(S).mean(-1),bl(rub).mean(-1)>.5,v0,.03)
    with m.lod(L1),m.nosolid(): n1=skin(m,T_[::k][:nt2+1],U_[::k][:nu2+1],H2,on2,f2,bl(G).mean(-1),bl(S).mean(-1),bl(rub).mean(-1)>.5,v0,.03)
    print('body quads',n0,n1); walkmesh(m,T_,U_,np.where(on,H,-9.),np.where(flat|near_way(TC,UC),0.,1.),G)
    # unexcavated earth and rubble to the south and west
    f=earth(B); r=unary_union([Polygon(q).buffer(0) for q in hs.RUBBLE]).buffer(.35).intersection(B.foot().buffer(-.4)); hgt=lambda x,z:(lambda s,g,q:np.maximum(s+(.5*(kit.noise(q,7,3,3)-.5)+.22*(kit.noise(q,1.6,8,2)-.5))*np.clip((s-g)/2,0,1),g+.03))(f(np.column_stack([np.ravel(x),np.ravel(z)])),B.gh(np.ravel(x),np.ravel(z)),np.column_stack([np.ravel(x),np.ravel(z)])).reshape(np.shape(x))
    m.floor(r,hgt,DU,grid=1.6,c=lambda p:(.84+.30*kit.noise(p,6,4,3)[:,None])*np.array([.97,.95,.93])); return T_,U_,H,r,v0
def prism(m,P,y0,y1,c,batter=.07):
    """adobe wall on a traced top outline; y1 constant or a function of x; faces lean by the batter of the restored walls"""
    P=shapely.geometry.polygon.orient(Polygon(P).buffer(0),1.); q=np.array(P.exterior.coords)[:-1]; Y=np.array([y1(a) if callable(y1) else y1 for a,_ in q]); h=float(np.median(Y))-y0; o=P.buffer(max(.01,h*batter),join_style=2,mitre_limit=2.); n=len(q); e=np.roll(q,-1,0)-q; e/=np.linalg.norm(e,axis=1,keepdims=True); nn=np.column_stack([e[:,1],-e[:,0]]); s=h*batter; b=np.zeros_like(q)
    for i in range(n): A=np.array([nn[i-1],nn[i]]); d=np.linalg.det(A); b[i]=q[i]+(np.linalg.solve(A,[s,s]) if abs(d)>.25 else nn[i]*s)
    Q,N,A=[],[],[]; along=0
    for i in range(n):
        j=(i+1)%n; L=math.dist(q[i],q[j]); 
        if L<.05: continue
        Q.append([(b[i][0],y0,b[i][1]),(b[j][0],y0,b[j][1]),(q[j][0],Y[j],q[j][1]),(q[i][0],Y[i],q[i][1])]); N.append((nn[i][0],batter,nn[i][1])); A.append([(along,Y[i]-y0),(along+L,Y[j]-y0),(along+L,0),(along,0)]); along+=L
    Q,N,A=np.array(Q,float),np.array(N,float),np.array(A,float); N/=np.linalg.norm(N,axis=1,keepdims=True); emit(m,Q,N,A,SH,np.tile(c,(len(Q),1))); m.floor(P,(lambda x,z:np.vectorize(y1)(x)) if callable(y1) else y1,TP,solid=False,c=lambda p:np.tile(np.array(c)*1.03,(len(p),1)))
    V=[]; I=[]; 
    for a in Q: k=len(V); V+=list(a); I+=[(k,k+1,k+2),(k,k+2,k+3)]
    v=np.array(V); I=[(a,b_,c_) if np.dot(np.cross(v[b_]-v[a],v[c_]-v[a]),N[a//4])>0 else (a,c_,b_) for a,b_,c_ in I]; m.wtri(V,I,'dirt'); t=[x for x in shapely.constrained_delaunay_triangles(P).geoms] if hasattr(shapely,'constrained_delaunay_triangles') else [x for x in shapely.ops.triangulate(P) if P.buffer(1e-6).contains(x)]
    for x in t:
        a=np.array(x.exterior.coords)[:3]; w=[(p[0],y1(p[0]) if callable(y1) else y1,p[1]) for p in a]; cr=np.cross(np.subtract(w[1],w[0]),np.subtract(w[2],w[0]))[1]; m.wtri(w,[(0,1,2) if cr>0 else (0,2,1)],'dirt')
def fence_ropes(m,P,gy,every=4.):
    """visitor rope: pale stone feet, thin iron rods, rope"""
    ft=Mesh('ft'); ft.box(-.15,.15,0,.16,-.15,.15,'concrete_smooth',bevel=.03); ft.tube([(0,.1,0),(0,.92,0)],.011,'iron',n=5); q=[]
    for a,b in zip(P[:-1],P[1:]): L=math.dist(a,b); k=max(1,round(L/every)); q+=[tuple(np.add(a,np.subtract(b,a)*i/k)) for i in range(k)]
    q.append(P[-1]); w=[(x,gy(x,z),z) for x,z in q]; m.inst(ft,[T(*p) for p in w],solid=False)
    with m.nosolid(),m.lod(MID): [rope(m,np.add(a,(0,.9,0)),np.add(b,(0,.9,0)),.12,.008,'fabric#E9E2D2',n=4,k=6) for a,b in zip(w[:-1],w[1:]) if math.dist(a,b)<6]
def boardwalk(m,B,v0):
    """timber visitors' bridge over the lower court: 40 m, deck level at the north end, down to the ground at the south end"""
    a,b=np.array([69.4,-73.8]),np.array([66.75,-33.6]); L=math.dist(a,b); ya,yb=v0+.19,v0-.78; yaw=math.atan2(b[0]-a[0],b[1]-a[1]); w=1.0
    y=lambda s:ya+(yb-ya)*max(0,(s-L*.72)/(L*.28)); d=(b-a)/L; n=np.array([d[1],-d[0]]); P=lambda s,o,h=0:(a[0]+d[0]*s+n[0]*o,y(s)+h,a[1]+d[1]*s+n[1]*o); S=[0,L*.72,L]
    for s0,s1 in zip(S[:-1],S[1:]):
        Q=np.array([[P(s0,-w),P(s0,w),P(s1,w),P(s1,-w)]]); emit(m,Q,np.array([[0,1.,0]]),np.array([[(s0,-w),(s0,w),(s1,w),(s1,-w)]]),'wood_deck',np.ones((1,3))*.9); m.wtri(list(map(tuple,Q[0])),[(0,1,2),(0,2,3)] if np.cross(Q[0][1]-Q[0][0],Q[0][2]-Q[0][0])[1]>0 else [(0,2,1),(0,3,2)],'wood')
        for o in(-w,w): m.tube([P(s0,o,-.09),P(s1,o,-.09)],.075,'wood_dark',n=4,cap=False); e=[P(s0,o,-.1),P(s1,o,-.1),P(s1,o,1.05),P(s0,o,1.05)]; m.wtri(e,[(0,1,2),(0,2,3)],'wood')
    for s in np.linspace(.05,L-.05,17):
        for o in(-w,w): p=P(s,o); gy=float(B.gh(np.array([p[0]]),np.array([p[2]]))[0]); m.box(p[0]-.045,p[0]+.045,min(gy-.1,p[1]-.2),p[1]+1.02,p[2]-.045,p[2]+.045,'metal_paint#4A2A22',solid=False)
        g0=P(s,0); 
        if y(s)-v0>-.5: m.tube([P(s,-w,-.55),P(s,w,-.12)],.03,'wood_dark',n=4,cap=False)
    for o in(-w,w):
        for h in(.5,.98): m.tube([P(S[0],o,h),P(S[1],o,h),P(S[2],o,h)],.035,'metal_paint#4A2A22',n=5,cap=False)
    return [(P(s,0)) for s in np.linspace(.6,L+.8,9)]
def shed_roof(m,c0,c1,w,v,h0,h1,mat='corrugated#D9D6C6',posts=8,gy=None):
    """mono-pitch cover on slim posts: centre line c0-c1, width w, level v of the ground"""
    a,b=np.array(c0,float),np.array(c1,float); L=math.dist(a,b); d=(b-a)/L; n=np.array([d[1],-d[0]]); P=lambda s,o,y:(a[0]+d[0]*s+n[0]*o,y,a[1]+d[1]*s+n[1]*o); Q=np.array([[P(0,-w/2,v+h0),P(0,w/2,v+h1),P(L,w/2,v+h1),P(L,-w/2,v+h0)]]); uv=np.array([[(0,0),(0,w),(L,w),(L,0)]])
    for s in(1,-1): N=np.cross(Q[0][1]-Q[0][0],Q[0][2]-Q[0][0]); N=N/np.linalg.norm(N); N=N*np.sign(N[1])*s; emit(m,Q+[0,.02*s,0],N[None],uv,mat,np.ones((1,3)))
    for s in np.linspace(.3,L-.3,posts):
        for o,h in((-w/2+.15,h0),(w/2-.15,h1)): m.tube([P(s,o,v),P(s,o,v+h)],.035,'metal_paint#4A4038',n=6,solid=True)
        m.tube([P(s,-w/2,v+h0-.06),P(s,w/2,v+h1-.06)],.03,'metal_paint#4A4038',n=4)
def walkmesh(m,T_,U_,H,E,g):
    """merged rectangles of equal height (fine where restored, 3x3 blocks where collapsed)"""
    nt,nu=H.shape; Q=H.copy()
    for i in range(0,nt,3):
        for j in range(0,nu,3):
            b=Q[i:i+3,j:j+3]
            if (E[i:i+3,j:j+3]>.5).all() and (b>-5).all(): Q[i:i+3,j:j+3]=np.round(np.median(b)/.54)*.54      # blocks on the rim keep their own cells, or a strip without a floor is left
    on=Q>-5; done=np.zeros_like(on); V,I=[],[]
    def add(q): o=len(V); V.extend(q); I.extend([(o,o+1,o+2),(o,o+2,o+3)])
    pt=lambda t,y,u:(lambda p:(p[0],y,p[1]))(xy([(t,u)])[0])
    for i in range(nt):
        for j in range(nu):
            if done[i,j] or not on[i,j]: continue
            y=Q[i,j]; b=j
            while b+1<nu and Q[i,b+1]==y and not done[i,b+1]: b+=1
            a=i
            while a+1<nt and (Q[a+1,j:b+1]==y).all() and not done[a+1,j:b+1].any(): a+=1
            # T cross U points up in world space. Floor queries reject back faces.
            done[i:a+1,j:b+1]=True; add([pt(T_[i],y,U_[j]),pt(T_[a+1],y,U_[j]),pt(T_[a+1],y,U_[b+1]),pt(T_[i],y,U_[b+1])])
    L=np.where(on,Q,g-.5); 
    for ax in(0,1):
        n0,n1=(nt+1,nu) if ax==0 else (nu+1,nt)
        for i in range(n0):
            run=None
            for j in range(n1+1):
                if j<n1:
                    lo=(L[i-1,j] if i>0 else None) if ax==0 else (L[j,i-1] if i>0 else None); hi=(L[i,j] if i<nt else None) if ax==0 else (L[j,i] if i<nu else None); gg=(g[min(i,nt-1),j] if ax==0 else g[j,min(i,nu-1)])-.5; lo=gg if lo is None else lo; hi=gg if hi is None else hi; key=(round(float(min(lo,hi)),1),round(float(max(lo,hi)),1)) if abs(lo-hi)>.15 else None
                else: key=None
                if run and key!=run[1]:
                    a,(y0,y1)=run; add([pt(T_[i],y0,U_[a]),pt(T_[i],y0,U_[j]),pt(T_[i],y1,U_[j]),pt(T_[i],y1,U_[a])] if ax==0 else [pt(T_[a],y0,U_[i]),pt(T_[j],y0,U_[i]),pt(T_[j],y1,U_[i]),pt(T_[a],y1,U_[i])]); run=None
                if key and not run: run=(j,key)
    m.wtri(V,I,'dirt')
def panel(m,x,y,z,yaw,name):
    with m.at(x,y,z,yaw=yaw),m.nosolid(): [m.box(s*.42-.03,s*.42+.03,0,.95,-.03,.03,'metal_rust') for s in(-1,1)]; 
    with m.at(x,y+1.02,z,yaw=yaw),m.at(pitch=-.95): m.box(-.60,.60,-.42,.42,-.04,.0,'metal_rust',bevel=.01); art(m,name,0,0,.005,w=1.1)
def offering_pit(m,x,z,y,s=1.):
    """brick-lined pit with wrapped bundles and jars"""
    with m.at(x,y,z,sc=s):
        m.lathe([(1.55,-.02),(1.55,.24),(1.30,.30),(1.22,.24),(1.22,.02)],20,SH,smooth=30); m.floor(Polygon(circle(0,0,1.24,18)),.03,DU,solid=False)
        with m.nosolid():
            for a,h in((.4,.85),(2.6,1.0),(4.4,.7)): 
                with m.at(.62*math.cos(a),.03,.62*math.sin(a)): r=h*.30; m.lathe([(r*.8,0)]+[(r*(1+.07*(k%2)),h*.75*(k+1)/12) for k in range(11)]+[(r*.5,h*.78),(r*.36,h*.84)],12,'fabric#B58A5E',smooth=20); ellipsoid(m,0,h*.95,0,r*.42,r*.5,r*.42,'fabric#EDE3CC',n=10,k=7)
            jar(m,-.55,.03,-.45,.5); jar(m,.15,.03,-.85,.36)
def jar(m,x,y,z,h,mat='terracotta'):
    with m.at(x,y,z): m.lathe([(h*.12,0),(h*.30,h*.12),(h*.46,h*.38),(h*.44,h*.60),(h*.26,h*.80),(h*.16,h*.86),(h*.17,h*.95),(h*.23,h),(h*.19,h),(h*.12,h*.86)],18,mat); [m.lathe([(h*(.462-.004*abs(k)),h*(.44+.07*k)),(h*(.466-.004*abs(k)),h*(.465+.07*k))],18,'plaster#EFE6D2' if k%2 else 'iron') for k in(-1,0,1)]
def entrance(B,m,gs):
    """yellow entrance building of the museum: outline from the aerial, 157571933 (May 2017) for the front: maroon patterned band along the parapet, brown letters, one small window, one door"""
    YE,RD='plaster#D9A032','plaster#8E3B2C'; y=gs(60,-9)+.04; H=y+3.55; P=Polygon([(55.2,-14.6),(64.5,-14.6),(64.5,-12.9),(65.1,-12.9),(65.1,-8.3),(64.7,-8.3),(64.7,-2.4),(55.2,-2.4)])
    for a,b,L in edges(ring_xz(P)):
        s=abs(a[1]+2.4)<.05 and abs(b[1]+2.4)<.05; e=min(a[0],b[0])>64.3 and L>4; ops=[W_(L*.905,.95,y+.02,y+2.12,frame='iron',nx=1,ny=2,surround=False),W_(L*.72,.95,y+2.0,y+2.42,frame='iron',nx=3,ny=1,surround=False)] if s else [W_(L*.5,1.0,y+.02,y+2.2,frame='iron',nx=1,ny=2,surround=False)] if e else []
        with m.face(a,b):
            facade(m,L,H,YE,ops,y0=y-.8,t=.25,trim=YE,frame='iron',lit=.3); m.box(-.04,L+.04,H-.02,H+.72,-.25,.05,RD,bevel=.02); m.box(-.05,L+.05,H+.72,H+.78,-.26,.06,'plaster#CDB79A')
            if s:
                for k in range(int(L/.42)): x=.25+k*.42; m.tube([(x,H+.12,.062),(x+.13,H+.52,.062),(x+.26,H+.12,.062)],.018,'plaster#D9C5A4',n=4,cap=False)
                text3d(m,'huaca pucllana',FONT,L*.455,y+2.62,.44,.03,'wood_dark',z=.03,maxw=3.6)
    m.floor(P,H-.02,'concrete_worn',grid=4.); m.floor(P.buffer(-.3),y+.02,'terracotta')
    m.floor(Polygon([(55.2,-14.6),(55.2,-2.4),(50.3,-2.4),(50.9,-14.6)]),y+2.75,'terracotta',grid=4.); m.floor(Polygon([(55.2,-14.6),(55.2,-2.4),(50.3,-2.4),(50.9,-14.6)]),y+2.6,'plaster#D9C9A8',grid=4.,down=True)
    for a,b,L in edges(ring_xz(Polygon([(55.2,-14.6),(50.9,-14.6),(50.3,-2.4),(55.2,-2.4)]))):
        with m.face(a,b): facade(m,L,y+2.75,'mud_plaster#D9BE93',[W_(L*.5,1.6,y+1.0,y+2.2,frame='wood_dark',nx=2,ny=1,surround=False)] if L>4 else [],y0=y-.8,t=.2,trim='wood_dark',frame='wood_dark',lit=.2)
    # exhibition room under the pale sheet roof (north part)
    Q=Polygon([(51.1,-23.5),(64.6,-23.3),(64.6,-14.7),(51,-14.7)])
    for a,b,L in edges(ring_xz(Q)):
        with m.face(a,b): facade(m,L,y+2.75,'mud_plaster#D9BE93',[W_(L*(i+.5)/3,1.5,y+1.1,y+2.2,frame='wood_dark',nx=2,ny=1,surround=False) for i in range(3)] if L>4 and abs(a[1]+14.7)>.3 else [],y0=y-.8,t=.2,trim='wood_dark',frame='wood_dark',lit=.3)
    m.floor(Q.buffer(.25,join_style=2),y+3.0,'corrugated#DCDCD2',grid=3.,solid=False); m.floor(Q.buffer(.25,join_style=2),y+2.9,'corrugated#DCDCD2',grid=3.,down=True,solid=False)
    for a,b,L in edges(ring_xz(Q.buffer(.25,join_style=2))):
        with m.face(a,b): m.box(0,L,y+2.88,y+3.02,-.04,.0,'corrugated#DCDCD2')
def entry_walk(B,m,gs):
    """red paved walk from the car park past the museum, garden wall yellow over red on its east side, gate with its small straw canopy"""
    w=Polygon([(65.2,-26.4),(70.2,-26.5),(70.0,-.8),(65.2,-.8)]); m.floor(w,lambda x,z:B.gh(x,z)+.05,'w:pavers_red',grid=3.)
    for z0,z1 in((-14.8,6.4),): 
        for k in range(8):
            a=z0+(z1-z0)*k/8; b=z0+(z1-z0)*(k+1)/8; y=min(gs(70.1,a),gs(70.1,b)); m.box(70.02,70.2,y-.3,y+.72,a,b,'plaster#A8392C'); m.box(70.02,70.2,y+.72,y+2.35,a,b,'plaster#D9A032'); m.box(69.98,70.24,y+2.35,y+2.43,a,b,'terracotta')
    y=gs(66.5,-1.6)
    with m.at(66.6,y,-1.4):
        for x in(-1.1,1.1): m.box(x-.05,x+.05,0,2.3,-.05,.05,'iron')
        for k in range(13): m.box(-1.95+k*.13-.008,-1.95+k*.13+.008,.1,2.1,.0,.016,'iron',solid=False)     # leaf standing open against the building
        m.tube([(1.9,0,.9),(1.9,2.15,.9)],.03,'timber',n=6); m.lathe([(1.15,2.02),(.6,2.32),(.02,2.55)],10,'w:reed_thatch' if False else 'wood_old#CDB486')
def restaurant(B,m,gs):
    """long dark canopy of the restaurant (aerial: x 75-118, z -25.4..-15.6), dining floor under it open to the courts, buildings with red sheet roofs behind"""
    y=gs(96,-22)+.12; x0,x1,z0,z1=75.,117.6,-25.3,-15.7; m.floor((x0,z0,x1,z1),y,'terracotta',grid=3.); [m.box(*q,'cobble') for q in((x0,x1,y-1.1,y-.01,z0-.12,z0),(x0-.12,x0,y-1.1,y-.01,z0,z1),(x1,x1+.12,y-1.1,y-.01,z0,z1))]
    for x in np.linspace(x0+.3,x1-.3,9):
        for z,h in((z0+.25,3.35),(z1-.2,3.9)): m.tube([(x,y,z),(x,y+h,z)],.055,'steel_dark',n=7,solid=True)
        m.tube([(x,y+3.33,z0+.05),(x,y+3.9,z1)],.045,'steel_dark',n=5)
    for s in(1,-1): Q=np.array([[(x0-.1,y+3.42,z0-.1),(x1+.1,y+3.42,z0-.1),(x1+.1,y+3.99,z1+.1),(x0-.1,y+3.99,z1+.1)]])+[0,.03*s,0]; n=np.array([0,1.,-.06]); n=n/np.linalg.norm(n)*s; emit(m,Q,n[None],np.array([[(0,0),(43,0),(43,10),(0,10)]]),'fabric#4B5566',np.ones((1,3)))
    C4=np.array([(x0-.1,y+3.42,z0-.1),(x1+.1,y+3.42,z0-.1),(x1+.1,y+3.99,z1+.1),(x0-.1,y+3.99,z1+.1)]); E4=np.stack([C4-[0,.03,0],np.roll(C4,-1,0)-[0,.03,0],np.roll(C4,-1,0)+[0,.03,0],C4+[0,.03,0]],1)      # the hem all round: without it one looks in between the two sides of the cloth
    emit(m,E4,np.array([[0,0,-1.],[1,0,0],[0,0,1],[-1,0,0]]),np.tile(np.array([[(0,0),(10,0),(10,.06),(0,.06)]],float),(4,1,1)),'fabric#4B5566',np.ones((4,3)))
    m.box(x0-.12,x1+.12,y+3.26,y+3.46,z0-.13,z0-.09,'fabric#E8E6DE',solid=False)
    railing(m,[(x0+.2,y,z0+.15),(94.2,y,z0+.15)],h=.95,every=2.,mat='steel_dark',post=.03,top=.03,rails=(.35,.65),rail=.012); railing(m,[(97.4,y,z0+.15),(x1-.2,y,z0+.15)],h=.95,every=2.,mat='steel_dark',post=.03,top=.03,rails=(.35,.65),rail=.012); m.box(94.2,97.4,y-1.,y-.17,z0-.5,z0-.1,'cobble',bevel=.02)
    R=Polygon([(90.4,-15.6),(90.4,-15.3),(117.4,-15.3),(117.4,-15.6)]); a,b=(117.4,-15.55),(90.4,-15.55)
    with m.face(a,b): facade(m,27.,y+3.3,'mud_plaster#D9BE93',[W_(27*(i+.5)/7,1.9,y+.03,y+2.4,frame='wood_dark',nx=2,ny=1,surround=False) for i in range(7)],y0=y-1.,t=.3,trim='wood_dark',frame='wood_dark',glass='glass_win',lit=.7)
    m.box(90.4,117.4,y-1.,y+3.3,-15.5,-15.24,'mud_plaster#D9BE93')
    for k in range(10):
        for r in range(2):
            x,z=x0+2.6+k*4.05,z0+2.7+r*3.6
            if 93.4<x<98.2 and r==0: continue
            B.prop('table_restaurant_4',x,y,z,0); [B.prop('chair_restaurant',x+sx*.35,y,z+sz*.72,0 if sz<0 else PI) for sx in(-1,1) for sz in(-1,1)]
        B.light(x0+2.6+k*4.05,y+2.8,z0+4.5,420,(1,.72,.40),6); lantern(m,x0+2.6+k*4.05,y+3.1,z0+4.5,.42)
    B.np('rest_o',69.4,gs(69.4,-26.7)+.03,-26.7,'path',links=['g5']); B.np('rest_e',95.8,gs(95.8,-26.8)+.03,-26.8,'path',links=['rest_o']); B.np('restaurante',95.7,y,z0+1.2,'entrance',links=['rest_e'])
def north(B,m,gs,up):
    """kitchen garden, animal pen with its two sheet roofs and the trees along the north fence"""
    rs=np.random.RandomState(12)
    for q,d,share in hs.BEDS:
        P=Polygon(q); m.floor(P,up(.05),'w:soil~8A7B6A',grid=3.,solid=False); x0,z0,x1,z1=P.bounds
        for x in np.arange(x0+d/2,x1,d):
            for g_ in polys_(LineString([(x,z0),(x,z1)]).intersection(P.buffer(-.15))):
                (a,b)=g_.coords[0],g_.coords[-1]; y=gs(x,(a[1]+b[1])/2)
                with m.nosolid(),m.lod(L0|L1): m.sweep([(-.22,0),(0,.13),(.22,0)],[(a[0],a[1]),(b[0],b[1])],'w:soil',y=y+.04) if False else m.box(x-.2,x+.2,y+.02,y+.13,min(a[1],b[1]),max(a[1],b[1]),'w:soil~7E7060',skip='Y')
                if rs.rand()<share:
                    for z in np.arange(min(a[1],b[1])+.4,max(a[1],b[1]),.9): B.plant('weeds' if rs.rand()<.4 else 'shrub_b',x,z,scale=.35+.2*rs.rand())
    for x,z,r_ in hs.TREES: B.plant('ficus' if r_>6 else 'molle_costeno',x,z,scale=min(1.6,r_/3.6))
    B.plant('palm_phoenix',68.,-168.8,scale=.5)
    st=Mesh('st'); st.box(-.16,.16,-.04,.13,-.11,.11,'concrete_smooth~A89E8E',bevel=.05); Ms=[]
    for q in hs.STONES: l=LineString(q); Ms+=[T(p.x,gs(p.x,p.y),p.y,yaw=rs.rand()*3) for p in(l.interpolate(t) for t in np.arange(.2,l.length,.42))]
    with m.lod(L0|L1): m.inst(st,Ms,solid=False)
    v=gs(77,-165)+.02; shed_roof(m,(67.9,-166.1),(83.75,-166.1),4.45,v,2.45,2.75,posts=6); shed_roof(m,(86.,-168.5),(86.,-160.5),4.45,v,2.55,2.9,posts=4)
    for a,b in(((71.,-163.9),(71.,-160.2)),((71.,-160.2),(83.7,-160.2)),((83.7,-160.2),(83.7,-163.9)),((67.9,-168.3),(83.7,-168.3)),((71.,-163.9),(71.,-168.3))):
        L=math.dist(a,b); n=max(1,round(L/2.2)); d=np.subtract(b,a)/L
        for i in range(n+1): p=np.add(a,d*L*i/n); y=gs(*p); m.box(p[0]-.05,p[0]+.05,y-.1,y+1.25,p[1]-.05,p[1]+.05,'wood_dark')
        for h in(.35,.75,1.15): m.tube([(a[0],gs(*a)+h,a[1]),(b[0],gs(*b)+h,b[1])],.045,'wood_brown',n=5,solid=False)
        m.wtri([(a[0],gs(*a),a[1]),(b[0],gs(*b),b[1]),(b[0],gs(*b)+1.25,b[1]),(a[0],gs(*a)+1.25,a[1])],[(0,1,2),(0,2,3)],'wood')
polys_=lambda g:[q for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='LineString' and q.length>.5]
def perimeter(B,m,F,gs):
    """pale concrete palisade round the site: narrow slats with a bent tip (9026027, 58561923)"""
    sl=Mesh('sl'); sl.box(-.055,.055,-.35,1.95,-.03,.03,'concrete_smooth#D8CDB8',skip='yY'); sl.box(-.055,.055,1.95,2.18,-.03,.10,'concrete_smooth#D8CDB8'); Ms=[]; far=[]
    for a,b,l in edges([tuple(q) for q in np.array(ring_xz(F.buffer(-.35)))]):
        c=(np.array(a)+b)/2
        if l<.4 or (abs(c[1]+.85)<.6 and 54<c[0]<70) or (68<c[0]<69 and -16<c[1]<0) or (c[1]>-20.5 and c[0]>68): continue
        d=np.subtract(b,a)/l; k=max(1,round(l/.21)); yaw=math.atan2(-d[1],d[0]); n=max(1,round(l/3.))
        for i in range(k): p=np.array(a)+d*l*(i+.5)/k; Ms.append(T(p[0],gs(*p),p[1],yaw=yaw))
        for i in range(n): p,q=np.array(a)+d*l*i/n,np.array(a)+d*l*(i+1)/n; y0,y1=gs(*p),gs(*q); m.wtri([(p[0],y0-.2,p[1]),(q[0],y1-.2,q[1]),(q[0],y1+2.2,q[1]),(p[0],y0+2.2,p[1])],[(0,1,2),(0,2,3)],'stone'); far.append((p,q,y0,y1))
    with m.lod(L0|L1): m.inst(sl,Ms,solid=False)
    with m.lod(L2),m.nosolid(): [m.quad((p[0],y0,p[1]),(q[0],y1,q[1]),(q[0],y1+2.05,q[1]),(p[0],y0+2.05,p[1]),'concrete_smooth#C4B9A5',solid=False) for p,q,y0,y1 in far]
def build():
    B=LM('huaca_pucllana'); m=B.m; g=B.gh; gs=lambda x,z:float(g(np.array([x]),np.array([z]))[0]); F=B.foot(); v0=V0(g); nz=lambda p:(.90+.20*kit.noise(p,11,4,3)[:,None])*np.array([1.,.985,.95])
    with m.solid('dirt'):
        T_,U_,H,rub,_=body(B); on=H>-50; full=unary_union([shapely.box(U_[a],T_[i],U_[b],T_[i+1]) for i in range(len(T_)-1) for a,b in runs(on[i])]).buffer(.01); c,s=math.cos(AX),math.sin(AX); full=shapely.affinity.affine_transform(full,[c,-s,s,c,0,0]); under=unary_union([full,rub]).buffer(-.45).simplify(.2)
        B.cut(F.buffer(-.3)); fl=F.buffer(-.2).difference(under); gv=Polygon([(59.6,-35.6),(71.4,-35.),(76.6,-27.4),(118,-29.),(156,-31),(156,-26),(65,-26.3),(60,-26)]).intersection(fl); pl=Polygon([(-5,-140),(18,-176),(44,-162),(66,-151),(100,-141.6),(88,-99.8),(52,-101.5),(22,-105),(-16,-106)]).intersection(fl).difference(gv)
        with m.nosolid():      # the lip of the site floor lies 3 cm above the pavement: close it down into the ground, or the sky shows under it from across the street
            def lip(p,q):      # split only where the ground bends by more than 8 mm
                ts=np.linspace(0,1,max(3,int(math.dist(p,q)/.5)+1)); P=p+(q-p)*ts[:,None]; y=np.asarray(g(P[:,0],P[:,1]),float); d=np.abs(y-(y[0]+(y[-1]-y[0])*ts)); k=int(d.argmax())
                if d[k]>.008 and math.dist(p,q)>1: return lip(p,P[k])+lip(P[k],q)
                return [(p,q,y[0],y[-1])]
            for a,b,l in edges([tuple(q) for q in np.array(ring_xz(F.buffer(-.2)))]):
                for p,q,y0,y1 in lip(np.array(a,float),np.array(b,float)):
                    for L,t in((L0|L1,.036),(L2,.065)):      # the far and phone version is simplified: a little higher there
                        with m.lod(L): m.quad((p[0],y0-.6,p[1]),(q[0],y1-.6,q[1]),(q[0],y1+t,q[1]),(p[0],y0+t,p[1]),DU,solid=False)
        up=lambda e:(lambda x,z:g(x,z)+e); m.floor(fl.difference(gv).difference(pl),up(.03),DU,grid=6.,c=nz); m.floor(gv,up(.03),GR,grid=6.,c=nz); m.floor(pl,up(.03),PZ,grid=5.,c=lambda p:(lambda k:(.94+.12*kit.noise(p,16,5,3)[:,None])*(1-k*np.array([.12,.17,.22])))((np.clip(1-np.hypot((p[:,0]-86)/24,(p[:,1]+124)/24),0,1)**.5*np.clip((kit.noise(p,5,7,3)-.25)*2.2,0,1))[:,None]))        # browner, worn patch towards the north-east corner
        for q in hs.PALE: m.floor(Polygon(q).intersection(fl),up(.045),PZ,grid=4.,c=lambda p:(.93+.14*kit.noise(p,9,6,3)[:,None])*np.array([.97,.98,1.]),solid=False)
        st=hs.STAIR; u_=np.subtract(st['top'],st['foot']); yt=height_at(T_,U_,H)(*(np.array(st['top'])+u_/np.hypot(*u_)*.75)); print('stair top',round(yt,2)); flight(m,st['foot'],st['top'],st['w'],gs(*st['foot'])+.05,yt,'wood_deck',n=st['n']); u_=np.subtract(st['top'],st['foot']); u_=u_/np.hypot(*u_)     # visitors' stair
        m.floor(LineString([np.array(st['top'])-u_*.04,np.array(st['top'])+u_*.62]).buffer(st['w']/2+.1,cap_style=2),yt+.002,'wood_deck',solid='wood')      # landing on to the platform
        for s_ in(-1,1):
            o_=np.array([-u_[1],u_[0]])*s_*(st['w']/2-.05); f_,t_=np.add(st['foot'],o_),np.add(st['top'],o_); railing(m,[(f_[0],gs(*st['foot'])+.23,f_[1]),(t_[0],yt,t_[1])],h=1.0,every=1.5,mat='metal_paint#4A2A22',post=.03,top=.03,rails=(.5,),rail=.02)
        # paved visitor path along the west foot of the mound, 2.3 m wide (aerial photo 2022)
        pw=LineString(hs.WEST[2:]).buffer(2.3,single_sided=False,cap_style=2).difference(Polygon(hs.WEST[2:]+[(200,13.6),(200,-97.9)]).buffer(.05)).intersection(F.buffer(-.4)).difference(under); m.floor(pw,up(.05),'concrete_worn~B3AAA0',grid=3.,c=lambda p:(.93+.14*kit.noise(p,5,12,3)[:,None])*np.ones(3))
        north(B,m,gs,up)
        rs=np.random.RandomState(3); U=[]
        for q,L in hs.WALLS:
            P=Polygon(q).buffer(0); a=np.array(q); y0=float(g(a[:,0],a[:,1]).min())-.12; top=(lambda x,L=L:v0+L[0][1]+(L[1][1]-L[0][1])*min(1,max(0,(x-L[0][0])/(L[1][0]-L[0][0])))) if isinstance(L,tuple) else v0+L; hi=float(g(a[:,0],a[:,1]).max())+.12; top=(max(top,hi) if not callable(top) else top); prism(m,P,y0,top,tuple((.93+.13*rs.rand())*np.array([1,.985,.96])),.09); U.append(P)
        st=hs.STEPS; SP=Polygon(st['poly']); d=np.array(st['u']); d/=np.linalg.norm(d); e=np.array([-d[1],d[0]]); q=np.array(st['poly']); s_=q@d; t_=q@e; rs2=np.random.RandomState(8); nr=int((s_.max()-s_.min())/st['row'])
        for k in range(nr):
            s0=s_.min()+k*st['row']; t0=t_.min()+rs2.rand()
            while t0<t_.max():
                w=rs2.uniform(*st['block']); j=.12*rs2.rand(); c=Polygon([d*(s0-j)+e*t0,d*(s0+st['row']+.02)+e*t0,d*(s0+st['row']+.02)+e*(t0+w-.02),d*(s0-j)+e*(t0+w-.02)]).intersection(SP); t0+=w
                if c.geom_type!='Polygon' or c.area<.25: continue
                h_=st['hi']+(st['lo']-st['hi'])*(k+.5)/nr+rs2.normal()*.05; x,z=c.centroid.coords[0]; gg=gs(x,z)
                if v0+h_>gg+.05: prism(m,list(c.exterior.coords)[:-1],gg-.1,v0+h_,tuple((.93+.13*rs2.rand())*np.array([1,.985,.96])),.03)
        for q,dy in hs.CLAY:
            P=Polygon(q); m.floor(P,up(dy),MU,grid=3.,c=lambda p:(.95+.2*kit.noise(p,4,6,3)[:,None])*np.array([.98,.98,.97])); r=np.array(ring_xz(P)); m.tube([(x,gs(x,z)+dy-.02,z) for x,z in [*r,r[0]]],.07,MU,n=5)
        # low mud kerbs that keep visitors off the wall faces
        W=unary_union(U); K=W.buffer(.62,join_style=2).difference(F.buffer(-1).symmetric_difference(F.envelope)) if False else W.buffer(.62,join_style=2)
        for G_ in(K.geoms if hasattr(K,'geoms') else [K]):
            for R_ in [G_.exterior,*G_.interiors]:
                if R_.length<6: continue
                q=[R_.interpolate(t).coords[0] for t in np.linspace(0,R_.length,max(4,int(R_.length/1.6)))]; q=[p for p in q]; seg=[]
                for p in q+[None]:
                    ok=p is not None and p[1]>-104 and p[1]<-30 and p[0]>69 and F.buffer(-2).contains(Point(p)) and not under.contains(Point(p)) and (p[1]<-58 and p[0]<89 or p[1]>-63 and p[0]>84)
                    if ok: seg.append((p[0],gs(*p)+.05,p[1]))
                    elif seg:
                        if len(seg)>2: 
                            with m.nosolid(),m.lod(MID): m.tube(seg,.055,MU,n=4,cap=False)
                        seg=[]
        bw=boardwalk(m,B,v0)
        # covers over the excavations (aerial 2022, 58561909, 58561917)
        shed_roof(m,(-3.6,-61.9),(37.2,-50.4),2.8,v0+9.2,2.3,2.7,posts=15); shed_roof(m,(1.,-76.6),(-2.2,-63.2),2.7,v0+9.4,2.3,2.7,posts=6); shed_roof(m,(39.4,-51.3),(38.1,-45.9),4.1,v0+8.8,2.4,2.8,posts=3)
        shed_roof(m,(127.2,-141.1),(125.9,-133.3),2.9,v0+1.5,2.6,2.9,posts=4); shed_roof(m,(123.9,-130.6),(146.8,-125.4),5.7,v0+1.5,3.,3.4,posts=8)
        # shelter with the exhibition table in the east court
        shed_roof(m,(136.7,-71.2),(136.7,-65.7),4.5,gs(136.7,-68.4)+.03,2.15,2.35,mat='fabric#6F8093',posts=2); y=gs(136.7,-68.4); m.box(134.9,138.5,y,y+.5,-70.2,-66.6,'wood_dark'); 
        # viewing deck near the summit
        dk=Polygon([(-2,36.8),(4.7,37.9),(2.9,47.5),(-4.5,46)]); yd=v0+17.2; m.floor(dk,yd,'wood_deck',grid=2.); m.floor(dk,yd-.12,'wood_dark',grid=4.,down=True); r=np.array(ring_xz(dk))
        for a,b,L in edges([tuple(q) for q in r]):
            with m.face(a,b): m.box(0,L,yd-.16,yd,-.05,.0,'wood_dark')
            n=np.subtract(b,a)/L; stair=abs((a[1]+b[1])/2-37.35)<.6
            if stair: 
                A=[a,tuple(np.array(a)+n*(L*.30))],[tuple(np.array(a)+n*(L*.60)),b]
                for p,q in A: railing(m,[(p[0],yd,p[1]),(q[0],yd,q[1])],h=1.05,every=1.6,mat='metal_paint#4A2A22',post=.03,top=.03,rails=(.5,),rail=.02)
            else: railing(m,[(a[0],yd,a[1]),(b[0],yd,b[1])],h=1.05,every=1.6,mat='metal_paint#4A2A22',post=.03,top=.03,rails=(.5,),rail=.02)
        for x,z in((-1.7,37.4),(4.2,38.3),(2.5,47),(-4,45.6),(.2,42)): m.box(x-.07,x+.07,v0+15.2,yd-.12,z-.07,z+.07,'wood_dark')
        A_=np.array(min(edges([tuple(q) for q in r]),key=lambda e:abs((e[0][1]+e[1][1])/2-37.35))[:2]); mid=A_[0]+(A_[1]-A_[0])*.45; e=(A_[1]-A_[0])/np.linalg.norm(A_[1]-A_[0]); out=np.array([e[1],-e[0]]); out*=np.sign(-out[1]) if out[1] else 1
        for k in range(10): y1=yd-(k+.0)*.215-.05; c0=mid+out*(.15+k*.29); m_=[c0+e*.9+out*.16,c0-e*.9+out*.16,c0-e*.9-out*.16,c0+e*.9-out*.16]; m.floor(Polygon(m_),y1,'metal_paint#C9A13A'); 
        entrance(B,m,gs); entry_walk(B,m,gs); restaurant(B,m,gs); perimeter(B,m,F,gs)
        for k,(x,z,ya) in enumerate(((60.6,-30.5,PI*.5),(72.6,-75.4,-PI/2),(86.6,-101.2,2.6),(66.,-28.,PI*.9))): panel(m,x,gs(x,z)+.02,z,ya,f'info_huaca_{k+1}')
        panel(m,31.6,height_at(T_,U_,H)(31.6,-14.5)+.02,-14.5,-PI/2,'info_huaca_1')
        offering_pit(m,131.2,-53.1,gs(131.2,-53.1)+.17,.45); offering_pit(m,134.1,-52.4,gs(134.1,-52.4)+.17,.45)
        jar(m,-1.6,v0+13.6,12.3,.42); jar(m,-1.8,v0+13.6,13.6,.42); jar(m,-2.3,v0+13.6,15.4,.42)
        # charred posts of the hall in the north-east court (92232463)
        for x,z in((124,-109),(125.6,-107.3),(129,-106.2),(132,-105.2),(135.2,-105.8),(131.2,-102.2),(126.4,-110.4),(129.8,-109.7),(133,-108.6),(136,-108)): y=v0+1.38; m.tube([(x,y,z),(x+.06,y+.35,z+.03),(x+.03,y+.55+.4*rs.rand(),z)],[.13,.11,.05],'wood_dark',n=6,solid=True)
        for x,z in((144,-52.4),(147,-51.8),(143.4,-49.7),(146.2,-49.1),(149,-48.4),(142.8,-46.9),(145.6,-46.3),(150.9,-45.1),(148.4,-45.7),(152,-47.8)): m.tube([(x,gs(x,z),z),(x+.02,gs(x,z)+.9+.3*rs.rand(),z)],[.12,.09],'wood_dark',n=6,solid=True)
        lo=lambda x,z:gs(x,z)+.03
        fence_ropes(m,[(60.4,-34.6),(65.2,-34)],lo); fence_ropes(m,[(68.4,-33.8),(71.2,-34)],lo); fence_ropes(m,[(60.4,-34.6),(60,-26.4)],lo)
        hy=height_at(T_,U_,H); fence_ropes(m,[(2.6,-75.2),(41.8,-66),(41.2,-57)],hy); fence_ropes(m,[(-4.6,-46.2),(15,-32.8),(28.9,-25.9)],hy); fence_ropes(m,[(0,-45),(28.9,-28.2)],hy); fence_ropes(m,[(-18.2,4.4),(0,8.9),(3.6,11.6)],hy); fence_ropes(m,[(7.2,13),(18.9,12.8),(20.2,16),(19.6,23.5),(17.4,24.2),(5.6,21.6)],hy)
    for x,z,y,dx,dz in((60,-107,.4,0,1),(30,-109,.4,0,1),(0,-110,.4,0,1),(63,-60,.3,-1,0),(62,-42,.3,-1,0),(50.5,-20,.3,-1,0),(49.5,8,.3,-1,0),(51.5,28,.3,-1,0),(50,48,.3,-1,0),(-38,-55,.3,1,0),(-46,-22,.3,1,0),(-52,6,.3,1,0),(76,-130,.3,1,0),(76,-62,.3,1,0),(92,-120,.3,1,0)):
        yy=gs(x,z)+y; B.light(x,yy,z,6500,(1,.70,.36),48,'spot',dir=[dx*.8,.55,dz*.8],cone=78,note='pyramid flood')
        with m.nosolid(),m.at(x,yy-.12,z,yaw=math.atan2(dx,dz)): m.box(-.16,.16,0,.05,-.1,.1,'iron'); m.box(-.17,.17,.06,.30,-.08,.07,'iron',bevel=.01); m.panel((-.14,.09,.14,.27),'em_warm',.075)
    for x,z,s in((57.2,-26.6,.8),(65.4,-26,.8),(66.2,-20.4,.8),(64.4,-17.4,.8),(73,-24.6,1.),(73.4,-18,1.),(152.9,-121.8,.9),(153,-116.5,.9)):
        if F.buffer(-.8).contains(Point(x,z)): B.plant('molle_costeno',x,z,scale=s)
    G=[(63,1.5),(66.3,.4),(66.9,-6),(67,-14),(67.1,-23),(66.9,-31.5)]; gp=[(x,lo(x,z)+.02,z) for x,z in G]+bw[::-1]+[(69.7,gs(69.7,-77)+.03,-77),(69.8,gs(69.8,-85)+.03,-85),(71,gs(71,-90.6)+.03,-90.6),(79,gs(79,-90.8)+.05,-90.8),(86.4,gs(86.4,-91.6)+.03,-91.6),(87.9,gs(87.9,-97)+.03,-97),(84,gs(84,-103)+.03,-103),(60,gs(60,-105.5)+.03,-105.5),(36,gs(36,-107)+.03,-107),(12,gs(12,-109.3)+.03,-109.3),(-10,gs(-10,-108.6)+.03,-108.6)]
    B.np('museo',63,gs(63,1.5)+.03,1.5,'entrance',links=['g1']); prev='museo'
    for k,p in enumerate(gp[1:]): B.np(f'g{k+1}',*p,'path',links=[prev]); prev=f'g{k+1}'
    rh=lambda x,z:floor_at(B,rub,x,z,hy)
    last=prev
    P=smooth_path(np.array(PATH,float)[:,:2],PITCH); prev=None
    for k,p in enumerate(P): B.np(f'a{k}',p[0],hy(p[0],p[1]) if k>1 else gs(p[0],p[1])+.05,p[1],'path',links=[prev] if prev else [last]); prev=f'a{k}'
    for k,(x,z) in enumerate(RAMP[1:]): B.np(f'mirador{k}',x,rh(x,z),z,'path',links=[f'mirador{k-1}' if k else 'a4'])
    B.np('cima',.4,v0+17.2,42,'viewpoint',links=[prev])
    for k,(x,z) in enumerate(DOWN): B.np(f'b{k}',x,rh(x,z),z,'path',links=[prev]); prev=f'b{k}'
    # every named point stands exactly on the walk mesh
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    t=np.concatenate([np.asarray(p_,float).reshape(-1,3)[np.asarray(i_,int).reshape(-1,3)] for _,p_,i_ in m.walk]).astype(np.float32); n_=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); t=t[n_[:,1]>.35*np.linalg.norm(n_,axis=1)]; sc=rs.EmbreeScene(); TriangleMesh(sc,t)
    for q in (B.nav if hasattr(B,'nav') else B.navs):
        o=np.array([q['pos']],np.float32); o[0,1]+=.4; h=sc.run(o,np.array([[0,-1,0]],np.float32),output=True); y=o[0,1]-h['tfar'][0]
        if h['primID'][0]>=0 and abs(y-q['pos'][1])<.5: q['pos']=[q['pos'][0],round(float(y),3),q['pos'][2]]
    B.cam('east',(66,3.2,-20),(20,9,2),70); B.cam('west',(-62,2.4,-20),(-20,10,20),78); B.cam('northeast',(118,46,-196),(40,2,-60),62); B.cam('aerial',(150,95,-150),(-10,2,-5),56); B.cam('path',(48,v0+9.7,-73.8),(90,v0,-88),60); B.cam('summit',(.4,v0+18.8,38),(60,2,-90),78); B.cam('courts',(76,4.2,-46),(125,.8,-95),68); B.cam('restaurant',(82,3.,-34),(98,3,-20),70); B.cam('south',(20,6.,130),(-10,10,60),66)
    B.notes='Footprint OSM way 496000353. Plan traced from the 2022 aerial photo; levels from solved photographs of 2012-2025 (courts about 0.3 m, upper platforms about 1 m); the unexcavated south and west slopes are estimated between measured crest and toe.'
    return B
FONT='cinzel'
DOWN=[(7,34),(12,34.8),(17,35.8),(20.4,37.4),(20,43),(18.6,50.6),(14,55),(11,62),(9.4,72),(8.4,82),(5.6,91),(-1,97),(8,99),(18,96),(28,94),(36,88),(41.6,79),(45,69),(47.2,58),(48.8,46),(49.6,34)]   # over the top and down the south slope to the strip at the east foot
def runs(a): d=np.diff(np.concatenate([[0],a.astype(int),[0]])); return zip(np.where(d==1)[0],np.where(d==-1)[0])
def height_at(T_,U_,H):
    def f(x,z): t,u=tu((x,z))[0]; i=int(np.clip((t-T0)/CT,0,H.shape[0]-1)); j=int(np.clip((u-U0)/CU,0,H.shape[1]-1)); return float(H[i,j])
    return f
def floor_at(B,rub,x,z,hy):
    q=[t for t in [hy(x,z)] if t>-50]; b=earth(B)([[x,z]])[0]; g=float(B.gh(np.array([x]),np.array([z]))[0]); return max(q[0] if q else -99,(b if np.isfinite(b) else g) if rub.contains(Point(x,z)) else -99,g+.03)
if __name__=='__main__': build().finish(rays=int(os.environ.get('RAYS','28')),dist=7.,lods=((1,None),(2,(.42,.05)),(4,(.13,.35))),maxd=(90,240,None),dirt=.55)
