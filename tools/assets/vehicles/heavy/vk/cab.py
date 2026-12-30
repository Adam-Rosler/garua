"""vk.cab - interior fittings shared by vans, buses and truck cabs"""
from .kit import *
def _vol(m): T=m.V[m.F]; return (np.cross(T[:,0],T[:,1])*T[:,2]).sum()
def outw(m): return m if _vol(m)>0 else m.flip()
def zy_extrude(poly,w,x0,bevel=.02,seg=3,smooth=50):
    """solid from a (z,y) outline, spanning x0..x0+w"""
    return outw(extrude(poly,w,bevel,seg,smooth=smooth,back_bevel=True).xf(np.array([[0,0,1,x0],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])))
def grid_floor(poly,y,step=.22,down=False):
    """tessellated flat polygon in xz (for smooth vertex AO)"""
    x0,z0,x1,z1=poly.bounds; ms=[]; xs=np.linspace(x0,x1,max(2,int((x1-x0)/step)+1)); zs=np.linspace(z0,z1,max(2,int((z1-z0)/step)+1))
    for i in range(len(xs)-1):
        for j in range(len(zs)-1):
            c=poly.intersection(sg.box(xs[i],zs[j],xs[i+1],zs[j+1]))
            if c.is_empty or c.area<1e-6: continue
            for g in ([c] if c.geom_type=='Polygon' else [q for q in c.geoms if q.geom_type=='Polygon']): ms.append(poly_mesh(g))
    m=merge(ms); V=np.stack([m.V[:,0],np.full(len(m.V),y),m.V[:,1]],1); F=m.F[:,[0,2,1]]; o=Mesh(V,F,np.tile([0,1.,0],(len(V),1)),np.stack([m.V[:,0],m.V[:,1]],1)); return o.flip().weld() if down else o.weld()
def wall(p0,p1,y0,y1,step=.25,flip=False):
    """vertical tessellated panel from p0=(x,z) to p1; faces the right-hand side when walking p0->p1 seen from above unless flip"""
    p0,p1=np.asarray(p0,float),np.asarray(p1,float); L=np.linalg.norm(p1-p0); a=np.linspace(0,1,max(2,int(L/step)+1)); b=np.linspace(y0,y1,max(2,int((y1-y0)/step)+1)); G=np.array([[[p0[0]+(p1-p0)[0]*t,y,p0[1]+(p1-p0)[1]*t] for y in b] for t in a]); m=grid(G); return m.flip() if flip else m
SCR={'route3':(.5,.375,1,.4375),'route4':(.5,.4375,1,.5),'cluster':(0,0,.5,.25),'cluster2':(.5,0,1,.25),'radio':(0,.25,.25,.375),'nav':(.25,.25,.5,.5),'route':(.5,.25,1,.3125),'route2':(.5,.3125,1,.375),'lcd':(0,.375,.25,.5),'speedo':(0,.5,.25,.75),'tacho':(.25,.5,.5,.75),'pfd':(.5,.5,.75,.75),'mfd':(.75,.5,1,.75),'patient':(0,.75,.25,1),'console':(.25,.75,.5,1),'marine':(.5,.75,.75,1),'escoot':(.75,.75,1,1)}
def screen_quad(w,h,key):
    u0,v0,u1,v1=SCR[key]; return Mesh([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]],[[0,1,2],[0,2,3]],[[0,0,1.]]*4,[[u0,v1],[u1,v1],[u1,v0],[u0,v0]])
def screen_disc(r,key,n=28):
    u0,v0,u1,v1=SCR[key]; m=poly_mesh(circ(r,n)); m.UV=np.stack([(u0+u1)/2+m.V[:,0]/r*(u1-u0)*.49,(v0+v1)/2-m.V[:,1]/r*(v1-v0)*.49],1); return m
def vent(w,h,n=4):
    fr=extrude(P2(rect(-w/2,-h/2,w/2,h/2,.012,3)).difference(P2(rect(-w/2+.007,-h/2+.007,w/2-.007,h/2-.007,.008,3))),.012,.003,1); return merge([fr]+[rbox(w-.012,.0025,.016,.001,0).rot('x',18).tr(0,-h/2+.007+(i+.5)*(h-.014)/n,.0) for i in range(n)]+[rbox(w-.01,h-.01,.002,0,0,(0,0,-.012))])
def cab_front(v,n,FL,zs,w=1.60,xd=.42,xp=-.38,R=.205,seat=.50,bench=.84,cluster='cluster',screen='radio',tilt=0,passenger=True,shifter=True,seatmat='fabric',visor=True,mirror=True,extra=0.0,dash='plastic_black',lower='plastic_grey',belts=True,yv=1.955,zv=1.235,seath=.60,spokes=4,dashz=0.0,xo=0.0,snorm=(0,.82,-.57),fit=None,cowl=None):
    """dash, cluster, steering, pedals, shifter, front seats for a forward-control van / minibus / truck cab. FL floor, zs driver seat z (H point), dashz extra distance to the dash"""
    dy,dz=FL-.62,zs-.96+dashz; T=np.eye(4); T[:3,3]=(0,dy,dz); A_=lambda m,mat,lod=1,node=n: v.add(m.xf(T),mat,node,lod=lod)
    zf_=2.06+extra; lo_=[(zf_,1.185),(min(1.70,zf_-.04),1.178),(1.585,1.150),(1.553,1.115),(1.533,1.03),(1.60,.915),(min(1.72,zf_-.05),.75),(min(1.98,zf_-.01),.62),(zf_,.62)]; hi_=[(zf_,1.185),(min(1.77,zf_-.04),1.262),(1.585,1.285),(1.542,1.225),(1.528,1.06),(1.60,.93),(min(1.72,zf_-.05),.76),(min(1.98,zf_-.01),.62),(zf_,.62)]
    def prof(x):   # section of the dash at x: raised between the pillars, falling to the belt line at the doors; the same number of points everywhere
        k=1-.72*float(smoothstep(.60,.96,abs(x-xo)/(w/2))); C=np.array(lo_)*(1-k)+np.array(hi_)*k; o=[]
        for q0,q1,q2,r in zip(np.roll(C,1,0),C,np.roll(C,-1,0),(0,.05,.045,.04,.05,.05,.04,0,0)):
            if not r: o.append(q1); continue
            a,b=unit(q0-q1),unit(q2-q1); h=math.acos(np.clip(a@b,-1,1))/2; t=min(r/max(math.tan(h),1e-3),.45*np.linalg.norm(q0-q1),.45*np.linalg.norm(q2-q1)); o+= [(q1+a*t)*(1-u)**2+q1*2*u*(1-u)+(q1+b*t)*u*u for u in np.linspace(0,1,5)]
        return np.array(o)
    def on(x,y):   # point and normal on the face towards the driver
        q=prof(x); a=(9e9,None)
        for p0,p1 in zip(q,np.roll(q,-1,0)):
            if (p0[1]-y)*(p1[1]-y)<=0 and abs(p0[1]-p1[1])>1e-9:
                z=p0[0]+(p1[0]-p0[0])*(y-p0[1])/(p1[1]-p0[1]); d=unit(p1-p0); nn=np.array([0,-d[0],d[1]])
                if z<a[0]: a=(z,nn if nn[2]<0 else -nn)
        return np.array([x,y,a[0]]),a[1]
    R_=[]   # fit(x,y) = largest z (vehicle space) that stays inside the skin: the front corners follow the body
    for x in xo+w/2*np.array([-1,-.985,-.94,-.88,-.80,-.72,-.64,-.5,-.25,0,.25,.5,.64,.72,.80,.88,.94,.985,1]):
        q=prof(x); q=q if abs(x-xo)<w/2*.99 else q.mean(0)+(q-q.mean(0))*.965; zmax=fit(np.full(len(q),x),q[:,1]+dy)-dz if fit is not None else np.full(len(q),9.); R_.append(np.stack([np.full(len(q),x),q[:,1],np.minimum(q[:,0],zmax)],1))
    A_(outw(loft(np.array(R_),caps=(True,True),smooth=40)).box_uv(.15),dash)
    if cowl: K_,yg_,zm_,zl_=cowl; cheeks(K_,zl_-.005,FL-.03,min(1.185+dy,yg_)-.004,w/2-.03,xo,n,dash); front_trim(K_,yg_,1.185+dy,(lambda x: np.minimum(zf_,fit(x,np.full(np.shape(x),1.185+dy))-dz)+dz) if fit is not None else zf_+dz,w,xo,zm_,n,dash)
    # wheel: centre 0.355 m above and about 0.40 m in front of the hip point (people of the game reach it upright)
    a_=unit(np.array(snorm,float)); c0=np.array([xd,1.385,1.345-max(0.,dashz-.04)]); M=T@frame(c0,a_); c=M[:3,3]; v.node('steering_wheel',c,R=M[:3,:3]); pieces(v,xfp(steering_wheel(R,spokes=spokes),M),'steering_wheel',lod=1); pieces(v,xfp(stalks(),M),n,lod=0)
    t1=(1.535-c0[2])/-a_[2]+.05; L=t1-.046; A_(rbox(.124,.120,L,.032,4).xf(frame(c0-a_*(.046+L/2),a_)).box_uv(.15),dash)
    # binnacle: cluster plane seen between hub and rim, brow and cheeks shade it
    ps=max(0.,c0[2]+R*abs(a_[1])+.045-1.567); nf=unit(np.array([0,.40,-1.])); uf=np.array([0,-nf[2],nf[1]]); pf=np.array([xd,1.375,1.585+ps]); zy=lambda q: (float(q[2]),float(q[1])); b_,t_=pf-uf*.062,pf+uf*.062; t2,t3=t_+nf*.042+uf*.004,t_+nf*.040+uf*.017; zE=min(1.93,zf_-.012); yE=1.20
    roof=[(*zy(t3),.004),(1.66+ps,1.461,.06),(min(1.82+ps,zE-.02),1.345,.09),(zE,yE,0),(zE,1.15,0)]; A_(zy_extrude(rpoly([(1.56,1.15,0),(1.550,1.25,0),(*zy(b_),0),(*zy(t_),.006),(*zy(t2),.003)]+roof,4),.346,xd-.173,.002,1).box_uv(.15),dash)
    side=rpoly([(1.56,1.15,0),(1.541,1.25,.0),(*zy(t2+nf*.004),.004)]+roof,4); [A_(zy_extrude(side,.017,xd+s*.180-.0085,.005,2).box_uv(.15),dash) for s in(1,-1)]
    A_(screen_quad(.27,.112,cluster).xf(frame(pf+nf*.0062,nf)),'screen'); A_(rbox(.338,.119,.010,.006,1).xf(frame(pf,nf)),'plastic_gloss')
    xc=xo if abs(xo-xd)>.25 else xd-.33; P,nn=on(xc,1.095); A_(screen_quad(.155,.075,screen).xf(frame(P+nn*.0055,nn)),'screen'); A_(rbox(.185,.10,.012,.012,2).xf(frame(P-nn*.001,nn)),'plastic_gloss')
    for x,y in((xo-w/2+.10,1.120),(xc-.064,1.182),(xc+.064,1.182),(xo+w/2-.10,1.120)): P,nn=on(x,y); A_(vent(.11,.055).xf(frame(P-nn*.002,nn)),'plastic_black',0)
    for x in(-.05,0,.05): P,nn=on(xc+x,1.022); A_(cyl(P-nn*.004,P+nn*.022,.017,12,.004,1),'plastic_gloss',0)
    if passenger: P,nn=on(xo-w/2+.36,.990); A_(rbox(.42,.122,.012,.012,2).xf(frame(P-nn*.002,nn)),lower,0); A_(rbox(.10,.012,.012,.004,1).xf(frame(P+nn*.004+np.array([0,.045,-.012]),nn)),'plastic_gloss',0)
    for x,wd in((xd+.11,.045),(xd,.06),(xd-.11,.06)): pieces(v,xfp(pedal(wd),T@at(x,.62,1.72)),n,lod=0)
    if shifter: pieces(v,xfp(gear_lever(.34),T@at(.10,.80,1.42)),n,lod=0); A_(rbox(.36,.20,.60,.05,2,(.04,.71,1.33)).box_uv(.15),dash)
    v.node('seat_fl',(xd,FL,zs)); pieces(v,xfp(seat_bucket(seat,base=.27,h=seath,mat=seatmat),at(xd,FL,zs)),'seat_fl',lod=1)
    if passenger:
        v.node('seat_fr',(xp,FL,zs)); 
        if bench: pieces(v,xfp(seat_bench(bench,2,base=.33,legs=False,handle=False,mat=seatmat),at(xp,FL,zs)),'seat_fr',lod=1); v.add(rbox(bench-.04,.28,.38,.03,1,(xp,FL+.15,zs+.01)).box_uv(.15),'plastic_black','seat_fr',lod=1)
        else: pieces(v,xfp(seat_bucket(seat,base=.27,h=seath,mat=seatmat),at(xp,FL,zs)),'seat_fr',lod=1)
    if belts and belts is not True:   # belts = z of the B pillar: webbing hangs from the D-ring, buckle stalk at the inner side of the seat
        for s in (1,-1) if passenger else (1,):
            pillar_belt(cowl[0],s,belts,FL+.10,min(FL+1.14,yv-.06),n)
            q=np.array([xd-seat/2-.022,FL+.335,zs-.13]) if s>0 else np.array([xp+(bench/2 if bench else seat/2)+.022,FL+.335,zs-.13]); v.add(rbox(.020,.17,.034,.005,1).xf(at(*q,rx=12)),'plastic_black',n,lod=0); v.add(rbox(.014,.005,.022,.001,0,tuple(q+np.array([0,.086,.018]))),'plastic_red',n,lod=0)
    elif belts:
        for x,s in((xd,1),(xp-(bench/2-.24 if bench and passenger else 0),-1)): 
            if s>0 or passenger: pieces(v,belt((x+s*.21,FL+1.0,zs-.16),(x+s*.12,FL+.25,zs-.10),normal=(0,.2,1)),n,lod=0)
    if mirror: v.add(rbox(.25,.065,.022,.010,2).xf(at(0,yv-.055,zv+.065,rx=12)),'plastic_black',n,lod=0); v.add(poly_mesh(rect(-.115,-.025,.115,.025,.008,3)).xf(at(0,yv-.055,zv+.0535,rx=12,ry=180)),'mirror',n,lod=0)
    if visor:
        for x in(-xd,xd): v.add(rbox(.36,.14,.018,.008,1).xf(at(x,yv,zv,rx=48)),'plastic_light',n,lod=0)
def pillar_belt(K,s,z,y0,y1,n='interior',t=.058):
    """three-point belt at rest on the B pillar: D-ring, webbing following the lining, tongue, reel cover"""
    v=K.v; ys=np.linspace(y1-.02,y0+.10,11); x=surf_x(K.f,ys,np.full(len(ys),z))-t; v.add(sweep(np.stack([s*x,ys,np.full(len(ys),z)],1),rect(-.0235,-.0008,.0235,.0008,0,1),up=(s,0,0),smooth=30),'webbing',n,lod=0)
    xt=float(surf_x(K.f,y1,z))-t; ym=(y0*.45+y1*.55); xm=float(np.interp(ym,ys[::-1],x[::-1])); xb=float(surf_x(K.f,y0+.06,z))-t
    for m,mt in((rbox(.014,.060,.066,.006,2,(s*xt,y1,z)),'plastic_black'),(ellipsoid(.010,.016,.016,12,8,(s*(xt-.006),y1+.012,z)),'plastic_black'),(rbox(.004,.050,.050,.001,1,(s*(xm-.004),ym,z)),'chrome'),(rbox(.013,.030,.056,.005,1,(s*(xm-.003),ym+.036,z)),'plastic_black'),(rbox(.036,.16,.075,.008,2,(s*xb,y0+.06,z)),'plastic_black')): v.add(m,mt,n,lod=0)
def front_trim(K,yg,yd,zd,w,xo=0.0,zmin=-9.,n='interior',mat='plastic_black',inset=.013,nth=45,vents=True,dy=.004):
    """cowl shelf: closes the gap between the dash top (height yd, front edge zd or zd(x)) and the skin just above the lower windscreen edge yg; at the sides the outer edge follows the skin down along z=zmin to the dash level"""
    f=K.f; zd_=zd if callable(zd) else (lambda x: np.full(np.shape(x),float(zd))); zc=float(zd_(np.array([xo]))[0])-.30; y1,y0=yg+dy,yd+.006
    def hit(a,y,sill=0):
        d=np.stack([np.sin(a),np.zeros(len(a)),np.cos(a)],1); lo=np.full(len(a),.05); hi=np.full(len(a),3.0); o=np.stack([np.full(len(a),xo),y,np.full(len(a),zc)],1)
        for _ in range(36): t=(lo+hi)/2; m=f(o+d*t[:,None])<0; lo=np.where(m,t,lo); hi=np.where(m,hi,t)
        P=o+d*lo[:,None]; N=fgrad(f,P); return P-N*inset if not sill else (P-N*inset,P-N*sill+np.array([0,.002,0]))
    def edge(a,sill=0):
        y=np.full(len(a),y1); P=hit(a,y); lowz=P[:,2]<zmin; ok=~lowz; lo,hi=np.full(len(a),y0),np.full(len(a),y1); ok|=hit(a,lo)[:,2]>=zmin
        for _ in range(22): t=(lo+hi)/2; m=hit(a,t)[:,2]>=zmin; lo=np.where(m,t,lo); hi=np.where(m,hi,t)
        y=np.where(lowz,lo,y); return hit(a,y,sill),ok
    a=np.linspace(-np.pi*.75,np.pi*.75,901); P,ok=edge(a); c=len(a)//2; i0=c-np.argmax(~ok[c::-1])+1 if (~ok[:c]).any() else 0; i1=c+np.argmax(~ok[c:])-1 if (~ok[c:]).any() else len(a)-1
    P=P[i0:i1+1]; a=a[i0:i1+1]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; a=np.interp(np.linspace(0,L[-1],nth),L,a); (O,O2),_=edge(a,.058)   # O2 = inner end of the flat sill that covers the lining's rim
    sx,cz=np.sin(a),np.cos(a); ts=np.where(np.abs(sx)>1e-6,(w/2-.004)/np.maximum(np.abs(sx),1e-6),9.); t=np.minimum(ts,.3)
    for _ in range(40): t=.5*t+.5*np.minimum(ts,np.where(cz>1e-3,(zd_(xo+sx*t)-.018-zc)/np.maximum(cz,1e-3),9.))
    I=np.stack([xo+sx*t,np.full(nth,yd-.004),zc+cz*t],1); back=(O2[:,2]<I[:,2]+.012)&(np.abs(O2[:,0]-xo)<w/2); O2=np.where(back[:,None],np.stack([O2[:,0],O2[:,1],np.maximum(O2[:,2],np.minimum(I[:,2]+.012,O[:,2]-.004))],1),O2)
    q=np.array([0,.07,.30,.58,.86,1.]); h=.45*q+.55*q*q*(3-2*q); G=I[None]*(1-q)[:,None,None]+O2[None]*q[:,None,None]; G[:,:,1]=I[None,:,1]+(O2[None,:,1]-I[None,:,1])*h[:,None]; G=np.concatenate([G,O[None]])
    m=grid(G); m=m if m.N[:,1].mean()>0 else m.flip(); K.v.add(m.box_uv(.15),mat,n,lod=1)
    if vents:
        r=(G[2]+G[3])/2; e=unit(G[4]-G[1]); L=np.linalg.norm(G[-2]-G[0],axis=1); hv=min(.036,.50*float(np.median(L)))
        if hv>.018:
            for c in(-.25,.25):
                x=xo+c*w; j=np.argsort(r[:,0]); ip=lambda x,A: np.array([np.interp(x,r[j,0],A[j,i]) for i in range(3)]); p=ip(x,r); z=ip(x,e); d=unit(ip(x+.08,r)-ip(x-.08,r)); nn=unit(np.cross(z,d)); K.v.add(vent(.24*w,hv,2).xf(frame_xy(p+nn*.002,-d,z)),mat,n,lod=0)
    return G
def cheeks(K,z,y0,y1,xin,xo=0.0,n='interior',mat='plastic_black',inset=.022,m=6):
    """vertical closing panels between the dash ends (xo+-xin) and the side walls at z; xin=0 gives one wall-to-wall panel"""
    ys=np.linspace(y0,y1,m); xw=surf_x(K.f,ys,np.full(m,z))-inset
    for s in ((1,-1) if xin>0 else (1,)):
        a=np.full(m,xo+s*xin) if xin>0 else -xw; G=np.stack([np.stack([a+(s*xw-a)*t,ys,np.full(m,z)],1) for t in ((0,1) if xin>0 else np.linspace(0,1,9))]); g=grid(G); K.v.add((g if g.N[:,2].mean()<0 else g.flip()).box_uv(.15),mat,n,lod=1)
def lin_front(K,yg,zl):
    """mark cut 'linf': the interior lining keeps the walls behind zl and everything above the windscreen's lower edge, with a clean border"""
    K.S.cut('linf',lambda P,N: np.maximum(P[:,1]-(yg-.03),zl-P[:,2]),None,kind='mark')
def dome_lamp(v,x,y,z,n='interior',L=.30,w=.12,node='light_cabin'): v.add(rbox(w,.022,L,.010,2,(x,y,z)),'em_lamp',node,lod=0); v.add(rbox(w+.02,.012,L+.02,.005,1,(x,y+.008,z)),'plastic_light',n,lod=0)
def rail(v,pts,r=.0125,mat='chrome',n='interior',f=.05,lod=1,seg=3,k=8): v.add(tube(fillet_path(pts,f,seg),r,k),mat,n,lod=lod)
