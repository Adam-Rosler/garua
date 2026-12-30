"""Atlases of ground plants, climbers, grasses, litter and potted plants (same conventions as atlases.py)."""
import math, numpy as np
from geom import *; from twigs import *; from atlas import Atlas; from leaves import LIB, agave as agave_paint
from atlases import atlas, bough, frond, STEM
TOP=rot([[1,0,0]],[math.radians(90)])[0]     # looks straight down on a plant modelled with +Y up
def grade(m,c0,c1,a=0.,b=1.,ax=1):
    """multiply the tint of a baked part along one axis"""
    p=m['v'][:,ax]; t=np.clip((p-a)/max(b-a,1e-6),0,1)[:,None]; m['v'][:,9:12]*=np.asarray(c0)*(1-t)+np.asarray(c1)*t; return m
def scat(rng,n,r,flat=1.): a=rng.uniform(0,2*np.pi,n); q=np.sqrt(rng.random(n))*r; return np.stack([np.cos(a)*q,np.zeros(n),np.sin(a)*q*flat],1)
def tilt(rng,n,lo,hi,az=None):
    az=rng.uniform(0,2*np.pi,n) if az is None else az; e=np.radians(rng.uniform(lo,hi,n)); return np.stack([np.cos(az)*np.sin(e),np.cos(e),np.sin(az)*np.sin(e)],1)
# ---------------------------------------------------------------- geranium
def gera_leaf(rng,b,d,L,nm=('gera0','gera1','gera2')):
    """petiole + round blade held flat towards the light"""
    d=norm(d); P=curve(b,d,L,5,droop=-.25,wob=.08,rng=rng); n=norm(np.array([d[0]*.55,1.,d[2]*.55])+rng.normal(0,.18,3)); o=norm(orth(d[None]*[1,.2,1]+rng.normal(0,.2,3),n[None])[0]); w=rng.uniform(.055,.088); return merge([tube(P,.0017,4,tint=(.13,.17,.06),trans=.3),ribbons(P[-1:]-o*w*.44,o,n,w,w,layer=pick(rng,list(nm),1),tint=tint(rng,1,.13,.05),trans=.9,rough=.6,under=1.35,nu=4,nv=4,curl=rng.uniform(-.2,.35),fold=rng.uniform(-.12,.12),wave=.004,phase=rng.uniform(0,6))])
def umbel(rng,c,ax,col,R=.042,n=26):
    m=[];ax=norm(ax); q=norm(rng.normal(0,1,(n*2,3))); q=q[(q@ax)>-.25][:n]
    for k in q: e=np.asarray(c)+k*R*rng.uniform(.75,1.05); m.append(tube([c,e],.0009,3,tint=(.16,.18,.06))); m.append(corolla(rng,e,norm(k+rng.normal(0,.15,3)),.0165,[f'pet_g{col}'],n=5,open=68,wl=.78,curl=.4,nu=2,nv=3,wave=.05,tv=.08))
    return merge(m)
def gera_plant(rng,col,leaves=34,um=3,R=.15,H=.26):
    m=[]; 
    for i in range(5): m.append(tube(curve(scat(rng,1,.03)[0],tilt(rng,1,5,35)[0],H*.7,5,wob=.15,rng=rng),(.006,.0055,.005,.0045,.004,.0035),5,tint=(.13,.14,.06)))
    for i in range(leaves): h=rng.uniform(.02,.75)*H; b=np.array([rng.normal(0,.03),h,rng.normal(0,.03)]); d=tilt(rng,1,25,85)[0]; m.append(gera_leaf(rng,b,d,rng.uniform(.6,1.15)*R*(1.1-.5*h/H)))
    for i in range(um): b=np.array([rng.normal(0,.05),H*.55,rng.normal(0,.04)]); P=curve(b,tilt(rng,1,0,28)[0],H*rng.uniform(.62,.9),6,wob=.06,rng=rng); m.append(tube(P,.0019,5,tint=(.14,.17,.06))); m.append(umbel(rng,P[-1],P[-1]-P[-2],col,rng.uniform(.030,.042),int(rng.integers(16,30))))
    return merge(m)
@atlas
def geranium_bed():
    a=Atlas('geranium_bed',1024); r=np.random.default_rng(40)
    for i,c in enumerate(('red','pink','wht')): a.add(f'side_{c}',gera_plant(r,c,34,3)); a.add(f'umbel_{c}',merge([tube(curve((0,0,0),(0,1,0),.12,5,wob=.06,rng=r),.0019,5,tint=(.14,.17,.06)),umbel(r,(0,.12,0),(0,.8,.6),c,.040,28)]),res=1.3)
    a.add('leafy0',gera_plant(r,'red',38,0)); a.add('leafy1',gera_plant(r,'red',30,0,.13,.20)); [a.add(f'gface{i}',ribbons((0,-.034,0),(0,1,0),Z,.076,.076,layer=LIB(f'gera{i}'),trans=.9,rough=.6,nu=5,nv=5,wave=.004,curl=.12),res=1.2) for i in range(3)]
    for i in range(2): a.add(f'top{i}',merge([xform(gera_plant(r,'red',30,0,.14,.18),rot([[0,1,0]],[r.uniform(0,6)])[0],(x,0,z)) for x in(-.16,0,.16) for z in(-.16,0,.16)]),R=TOP,box=(-.2,.2,-.2,.2),res=.55)
    return a.build()
# ---------------------------------------------------------------- agave / aloe blades
@atlas
def agave():
    a=Atlas('agave',1024); 
    for k,n in enumerate(('americana','marginata','attenuata')): a.add_image(n,*agave_paint(k,seed=k),(0,[.26,.20,.17][k])); a.reg[-1]['res']=[1.,1.,1.1][k]
    r=np.random.default_rng(41); a.add_image('dry',*[(lambda q:(np.clip(q[0].mean(-1,keepdims=True)*np.array([2.1,1.45,.85],np.float32),0,1),*q[1:]))(agave_paint(0,seed=7))][0],(0,.22)); a.reg[-1]['res']=.6; return a.build()
# ---------------------------------------------------------------- papyrus
def umb_rays(rng,n=210,L=.24):
    m=[]
    for i in range(n):
        d=norm(rng.normal(0,1,3)*np.array([1,.75,1])+np.array([0,.55,0])); l=L*rng.uniform(.75,1.1); P=curve((0,0,0),d,l,6,droop=rng.uniform(.3,1.1),wob=.05,rng=rng); m.append(tube(P,np.linspace(.0011,.0006,7),3,tint=np.array([.075,.135,.028])*rng.uniform(.75,1.35),trans=.5,rough=.5))
        if rng.random()<.45: X,D=interp_path(P,[.93]); m.append(ribbons(np.repeat(X,2,0),norm(D+rng.normal(0,.5,(2,3))),(0,.3,1),.016,.0035,layer=-1,tint=(.23,.15,.06),nu=1,nv=1,trans=.4))
    return merge(m)
@atlas
def papyrus():
    a=Atlas('papyrus',1024); r=np.random.default_rng(42); a.add('umbel0',umb_rays(r)); a.add('umbel1',umb_rays(r,170,.21)); a.add('top',umb_rays(r,230),R=TOP); a.add('young',umb_rays(r,90,.12),res=.9)
    a.add('culm',merge([tube([(0,0,0),(0,.5,0),(0,1.,0)],(.011,.0095,.008),7,tint=(.055,.105,.024),rough=.35,trans=.1)]),box=(-.02,.02,0,1.),res=.5); q=[]
    for i in range(26): q.append(ribbons([r.normal(0,.05),0,r.normal(0,.03)],(r.normal(0,.35),1,r.normal(0,.3)),(0,.2,1),r.uniform(.25,.5),.022,layer=pick(r,['gdry0','gdry2','gb1','gb3'],1),tint=tint(r,1,.2),trans=.4,nu=2,nv=4,curl=r.uniform(-.4,.8)))
    a.add('base',merge(q),res=.6); return a.build()
# ---------------------------------------------------------------- ivy
IVN=[f'ivy{i}' for i in range(6)]
def ivy_mat(rng,w=.62,h=.62,n=330):
    n+=190; p=np.stack([rng.uniform(-w/2,w/2,n),rng.uniform(0,h,n),np.r_[rng.uniform(-.07,.0,n-190),rng.uniform(-.10,-.07,190)]],1); az=np.pi+rng.normal(0,.55,n); d=np.stack([np.sin(az),np.cos(az),rng.uniform(-.1,.55,n)],1); L=rng.uniform(.045,.092,n); return merge([ribbons(p-norm(d)*(L*.4)[:,None],d,norm(Z*1.+Y*.45+rng.normal(0,.28,(n,3))),L,L*.95,layer=pick(rng,IVN,n,[.22,.2,.12,.16,.15,.15]),tint=tint(rng,n,.15,.05),trans=.75,rough=.38,under=1.5,nu=2,nv=3,curl=rng.uniform(-.1,.45,n),fold=rng.uniform(-.1,.25,n))]+[tube(curve((rng.uniform(-w/2,w/2),0,-.075),(rng.normal(0,.5),1,0),h*1.1,8,wob=.3,rng=rng,up=Z),.0028,4,tint=(.10,.07,.045)) for _ in range(9)])
def ivy_edge(rng,w=.62,lo=.085,hi=.15,n=520):
    """garland for the border of a cover, along x: dense round y=0, ragged on both sides, single shoots reach out"""
    g=np.linspace(-w/2,w/2,64); f=lambda a:np.interp(np.arange(64),np.arange(0,65,8),rng.uniform(*a,9)); up,dn=f((.025,hi*.62)),f((.03,lo*.8)); x=rng.uniform(-w/2,w/2,n); y=rng.uniform(-1,1,n); y=np.where(y>0,y*np.interp(x,g,up),y*np.interp(x,g,dn)); az=rng.normal(0,1.5,n); az=np.where(y>.02,az*.8,az)
    d=np.stack([np.sin(az),np.cos(az),rng.uniform(-.1,.5,n)],1); L=rng.uniform(.04,.085,n)*np.where(y>.05,.8,1.); p=np.stack([x,y,rng.uniform(-.07,0,n)],1); m=[ribbons(p-norm(d)*(L*.4)[:,None],d,norm(Z+Y*.3+rng.normal(0,.3,(n,3))),L,L*.95,layer=pick(rng,IVN,n,[.22,.2,.12,.16,.15,.15]),tint=tint(rng,n,.15,.05),trans=.75,rough=.38,under=1.5,nu=2,nv=3,curl=rng.uniform(-.1,.45,n),fold=rng.uniform(-.1,.25,n))]
    for i in range(9):      # shoots
        s=ivy_strand(rng,rng.uniform(.10,hi),6); a=rng.normal(0,.5); m.append(xform(s,np.array([[math.cos(a),math.sin(a),0],[-math.sin(a),math.cos(a),0],[0,0,1.]]).T,[(-.5+(i+.5)/9)*w,rng.uniform(-.01,.03),-.02],.8))
    return merge(m)
def ivy_strand(rng,L=.6,n=22):
    P=curve((0,0,0),(0,1,0),L,10,wob=.28,rng=rng,up=Z); t=np.linspace(.04,1,n); X,D=interp_path(P,t); sd=np.where(np.arange(n)%2,1.,-1.); s=np.cross(D,Z)*sd[:,None]; b=X+s*rng.uniform(.012,.035,n)[:,None]+Z*rng.uniform(.0,.03,n)[:,None]; l=rng.uniform(.035,.075,n)*(1.15-.55*t); q=[tube(P,np.linspace(.0022,.001,len(P)),4,tint=(.13,.09,.05))]+[tube([X[i],b[i]],.0009,3,tint=(.14,.12,.05)) for i in range(n)]
    return merge(q+[ribbons(b,norm(s*.55+Y*rng.normal(.25,.45,(n,1))+Z*.2),norm(Z+rng.normal(0,.3,(n,3))),l,l*.95,layer=pick(rng,IVN,n),tint=tint(rng,n,.15,.05)*(1+.5*t[:,None]**3),trans=.8,rough=.38,under=1.5,nu=2,nv=3,curl=rng.uniform(0,.4,n),fold=rng.uniform(-.05,.2,n))])
@atlas
def ivy_wall():
    a=Atlas('ivy_wall',1024); r=np.random.default_rng(43); a.add('mat0',ivy_mat(r),box=(-.25,.25,.05,.55)); a.add('mat1',ivy_mat(r),box=(-.25,.25,.05,.55))
    for i in range(3): a.add(f'strand{i}',ivy_strand(r,[.62,.5,.38][i],[24,20,15][i]))
    for i in range(2):
        n=13; b=np.stack([r.normal(0,.05,n),r.uniform(0,.13,n),r.normal(0,.02,n)],1); l=r.uniform(.05,.085,n); a.add(f'tuft{i}',ribbons(b,norm(np.stack([r.normal(0,.8,n),r.uniform(-.3,1,n),r.uniform(0,.6,n)],1)),norm(Z+Y*.3+r.normal(0,.3,(n,3))),l,l*.95,layer=pick(r,IVN,n),tint=tint(r,n,.16),trans=.8,rough=.38,under=1.5,nu=2,nv=3,curl=.2,fold=.1))
    for i in range(2): a.add(f'edge{i}',ivy_edge(r),box=(-.25,.25,-.11,.16))
    return a.build()
# ---------------------------------------------------------------- carpobrotus
def carp_shoot(rng,L=.16,n=9,fl=None,fat=1.18,tm=None,dry=None):
    P=curve((0,0,0),(rng.normal(0,.1),1,0),L,6,wob=.15,rng=rng,up=Z); m=[tube(P,.004,5,tint=(.20,.11,.06))]; tm=np.asarray(tm if tm is not None else [(1.,1.,1.),(1.12,1.03,.8),(.88,.95,1.25),(1.7,.78,.85)][rng.choice(4,p=[.45,.25,.2,.10])])*rng.uniform(.85,1.18)
    for i in range(n):
        q=.12+.88*i/n; X,D=interp_path(P,[q]); az=(i%2)*np.pi/2+rng.normal(0,.2)+.6
        for sg in(1,-1):
            s=np.array([math.cos(az)*sg,0,math.sin(az)*sg*.8+.15]); d=norm(D[0]*rng.uniform(.55,.95)+s*(.95-.55*q)); l=rng.uniform(.055,.085)*(1.1-.35*q); A=curve(X[0],d,l,6,droop=-.55,wob=.04,rng=rng,up=(0,-1,0) if False else (0,1,0)); t=tube(A,np.array([.0050,.0062,.0062,.0058,.0048,.0033,.0008])*fat,3,tint=np.array([.128,.205,.066])*tm*rng.uniform(.85,1.15),trans=.28,rough=.42); 
            u=np.linalg.norm(t['v'][:,:3]-X[0],axis=1)/l; red=np.clip((u-.62)/.4,0,1)[:,None]*rng.uniform(.05,.75); t['v'][:,9:12]=t['v'][:,9:12]*(1-red)+np.array([.26,.075,.045])*red; m.append(t)
    if fl: m.append(carp_flower(rng,P[-1]+Y*.02,(0,.8,.6),fl))
    return merge(m)
def carp_flower(rng,c,ax,col='mag',R=.038):
    nm=['pet_carp' if col=='mag' else 'pet_carpy']; return merge([corolla(rng,c,ax,R*k,nm,n=n,open=o,wl=.13,curl=.35,nu=1,nv=3,tv=.08) for n,o,k in((40,78,1.),(34,62,.92),(28,44,.7))]+[sphere(np.asarray(c)+norm(ax)*.004,.0085,(.55,.42,.05),7,.7)])
@atlas
def iceplant_mat():
    a=Atlas('iceplant_mat',1024); r=np.random.default_rng(44)
    for i in range(2): a.add(f'shoot{i}',carp_shoot(r,[.16,.13][i],[9,7][i]))
    def litter(n,w,y,lo,hi):      # dry leaves and earth below the living ones, along x and `w`
        az=r.uniform(0,6.28,n); c=np.array([[.105,.070,.042],[.16,.10,.055],[.055,.042,.030],[.075,.085,.035]])[r.integers(0,4,n)]*r.uniform(.6,1.3,(n,1)); return ribbons(np.stack([r.uniform(-w,w,n),r.uniform(*y,n),r.uniform(lo,hi,n)],1),np.stack([np.cos(az),0*az,np.sin(az)],1),norm(Y+r.normal(0,.25,(n,3))),r.uniform(.05,.10,n),r.uniform(.03,.07,n),layer=-1,tint=c,trans=.1,rough=.8,nu=1,nv=1)
    def mat(n,fl): return merge([xform(carp_shoot(r,r.uniform(.08,.14),7,('mag' if i<fl else None)),rot([[0,1,0]],[r.uniform(0,6.28)])[0]@rot([[1,0,0]],[r.uniform(-.8,.8)])[0],(r.uniform(-.31,.31),r.uniform(-.06,0),r.uniform(-.31,.31)) if i>=fl else (r.uniform(-.2,.2),.0,r.uniform(-.2,.2))) for i in range(n)]+[litter(900,.31,(-.13,-.09),-.31,.31)])
    def edge(n=74):      # border: x along it, y outside, seen from above (+z); creeping shoots reach out
        q=np.interp(np.linspace(0,1,64),np.linspace(0,1,9),r.uniform(0,1,9)); m=[]
        for i in range(n):
            x=r.uniform(-.31,.31); o=np.interp(x,np.linspace(-.31,.31,64),q); y=r.uniform(-.085,.005+.055*o); s=r.normal(0,.75) if y>-.03 else r.uniform(0,6.28); m.append(xform(carp_shoot(r,r.uniform(.065,.115),6),rot([[0,0,1]],[s])[0]@rot([[1,0,0]],[r.uniform(.15,.9)])[0],(x,y,r.uniform(-.05,-.01)),.92))
        az=r.uniform(0,6.28,260); p=np.stack([r.uniform(-.31,.31,260),np.minimum(r.uniform(-.075,.045,260),.03),r.uniform(-.09,-.06,260)],1); return merge(m+[ribbons(p,np.stack([np.cos(az),np.sin(az),0*az],1),norm(Z+r.normal(0,.25,(260,3))),r.uniform(.03,.055,260),r.uniform(.015,.03,260),layer=-1,tint=np.array([.105,.075,.042])*r.uniform(.5,1.6,(260,1)),trans=.1,rough=.8,nu=1,nv=1)])
    def clump(n=11): return merge([xform(carp_shoot(r,r.uniform(.07,.125),7),rot([[0,0,1]],[r.normal(0,.38)])[0]@rot([[0,1,0]],[r.uniform(0,6.28)])[0],(r.uniform(-.09,.09),r.uniform(-.015,.01),r.uniform(-.035,.035))) for _ in range(n)])
    a.add('mat0',mat(260,0),R=TOP,box=(-.25,.25,-.25,.25)); a.add('mat1',mat(260,3),R=TOP,box=(-.25,.25,-.25,.25)); a.add('edge0',edge(),box=(-.25,.25,-.10,.15)); a.add('edge1',edge(),box=(-.25,.25,-.10,.15)); a.add('clump0',clump()); a.add('clump1',clump(12)); a.add('flower_mag',carp_flower(r,(0,0,0),(0,.1,1)),res=1.2); a.add('flower_yel',carp_flower(r,(0,0,0),(0,.1,1),'yel'),res=1.2); return a.build()
# ---------------------------------------------------------------- giant reed
GB=[f'gb{i}' for i in range(8)]
def reed_stalk(rng,L=1.9,n=24,dry=0.):
    P=curve((0,0,0),(rng.normal(0,.05),1,0),L,12,wob=.05,rng=rng,up=Z); m=[tube(P,np.linspace(.011,.004,len(P)),6,tint=(.17,.20,.07) if dry<.5 else (.30,.22,.12),rough=.45)]; t=np.linspace(.03,.98,n); X,D=interp_path(P,t); sd=np.where(np.arange(n)%2,1.,-1.)+rng.normal(0,.1,n); a=np.radians(rng.uniform(28,52,n)*(1.05-.5*t)); d=np.cos(a)[:,None]*D+np.sin(a)[:,None]*np.stack([sd,0*sd,rng.normal(0,.5,n)],1); l=rng.uniform(.42,.62,n)*(1.1-.45*t); dr=rng.random(n)<np.maximum(dry,.25*(1-t)**3); nm=np.where(dr,pick(rng,['gdry0','gdry1','gdry3'],n),pick(rng,['gb1','gb3','gb5','gb7','gb0'],n))
    up=orth(np.cross(np.cross(d,Y),d)+Z*.35,norm(d)); m.append(ribbons(X,d,up,l,rng.uniform(.085,.125,n),layer=nm,tint=tint(rng,n,.14,.05,(1.15,1.12,1.25)),trans=.8,rough=.5,under=1.1,nu=2,nv=8,curl=rng.uniform(.7,2.0,n),fold=.22,twist=rng.normal(0,.35,n))); return merge(m)
def reed_plume(rng,L=.55,n=44,col=(.42,.34,.22)):
    P=curve((0,0,0),(0,1,0),L,8,wob=.06,rng=rng,up=Z); m=[tube(P,np.linspace(.0035,.001,len(P)),5,tint=(.30,.24,.12))]
    for i in range(n):
        q=.12+.88*i/n; X,D=interp_path(P,[q]); az=i*2.4; d=norm(D[0]+np.array([math.cos(az),0,math.sin(az)])*.55); A=curve(X[0],d,.20*(1.15-q)*rng.uniform(.7,1.2)+.03,5,droop=.25,wob=.1,rng=rng); m.append(tube(A,.0006,3,tint=col)); k=11; Q,E=interp_path(A,np.linspace(.1,1,k)); m.append(ribbons(np.repeat(Q,2,0),norm(np.repeat(E,2,0)+rng.normal(0,.45,(2*k,3))),Z,rng.uniform(.012,.024,2*k),.0045,layer=-1,tint=np.asarray(col)*rng.uniform(.7,1.35,(2*k,1)),trans=.7,rough=.8,nu=1,nv=1))
    return merge(m)
@atlas
def reed_cliff():
    a=Atlas('reed_cliff',1024); r=np.random.default_rng(45); a.add('stalk0',reed_stalk(r,1.9,25)); a.add('stalk1',reed_stalk(r,1.8,23)); a.add('stalk2',reed_stalk(r,1.5,19,.35)); a.add('plume0',reed_plume(r,.58,46)); a.add('plume1',reed_plume(r,.5,40,(.36,.27,.17)))
    a.add('culm',tube([(0,0,0),(0,.75,0),(0,1.5,0)],.012,6,tint=(.22,.20,.085),rough=.5),box=(-.018,.018,0,1.5),res=.6); a.add('dry',reed_stalk(r,1.2,15,1.)); return a.build()
# ---------------------------------------------------------------- grasses
def tuft(rng,n,H,names,W=.010,spread=(0,38),base=.02,curl=(.2,1.3),tm=(1,1,1),trans=.85,rough=.5,fold=.2,z=.6,dry=0.,hv=.35):
    b=np.stack([rng.normal(0,base,n),np.zeros(n),rng.normal(0,base*z,n)],1); az=rng.uniform(0,2*np.pi,n); d=tilt(rng,n,*spread,az); d[:,2]*=z; d=norm(d); up=orth(-d*[1,0,1]*1.+Y*.6+rng.normal(0,.25,(n,3)),d); nm=pick(rng,list(names),n)
    if dry: q=rng.random(n)<dry; nm=np.where(q,pick(rng,['gdry0','gdry1','gdry3'],n),nm)
    return ribbons(b,d,up,H*(1-hv*rng.random(n)),W*rng.uniform(.75,1.3,n),layer=nm,tint=tint(rng,n,.17,.06,tm),trans=trans,rough=rough,under=1.1,nu=2,nv=7,curl=rng.uniform(*curl,n),fold=fold,twist=rng.normal(0,.5,n))
def seedheads(rng,n,H,names=('seed0','seed1','seed3'),w=.055,l=.32,tm=(1,1,1),lean=22):
    m=[]
    for i in range(n): P=curve([rng.normal(0,.015),0,rng.normal(0,.012)],tilt(rng,1,2,lean)[0],H*rng.uniform(.75,1.05),8,droop=.25,wob=.04,rng=rng); m.append(tube(P,.0009,3,tint=np.array([.22,.19,.09])*tm)); X,D=interp_path(P,[.62]); m.append(ribbons(X,D,Z,l*rng.uniform(.8,1.1),w,layer=pick(rng,list(names),1),tint=tint(rng,1,.12,.04,tm),trans=.6,rough=.8,nu=1,nv=5,curl=.3))
    return merge(m)
def foxtail(rng,H,col=(.40,.24,.22)):
    """fountain-grass plume: bristly cylinder on a thin arching stalk"""
    P=curve([rng.normal(0,.03),0,rng.normal(0,.02)],tilt(rng,1,6,40)[0],H*rng.uniform(.8,1.08),12,droop=.55,wob=.04,rng=rng); m=[tube(P,np.linspace(.0014,.0008,13),3,tint=(.20,.13,.08))]; a=np.linspace(.68,.995,9); m.append(tube(interp_path(P,a)[0],.0074*np.clip(np.sin(np.pi*np.linspace(.08,.96,9))**.6,.15,1),6,tint=np.asarray(col)*.85,trans=.5,rough=.85)); k=300; q=rng.uniform(.66,1.,k); X,D=interp_path(P,q); s=norm(np.cross(D,rng.normal(0,1,(k,3)))); m.append(ribbons(X,norm(D*.8+s),Z,rng.uniform(.012,.024,k)*(1.1-.4*np.abs(q-.83)/.17),.0023,layer=-1,tint=np.asarray(col)*rng.uniform(.6,1.4,(k,1)),trans=.8,rough=.8,nu=1,nv=1)); return merge(m)
@atlas
def grass_clump_a():
    a=Atlas('grass_clump_a',1024); r=np.random.default_rng(46)
    for i in range(3): a.add(f'tuft{i}',tuft(r,46,[.42,.36,.30][i],GB,.0095,dry=.10))
    a.add('seed0',merge([tuft(r,34,.36,GB,.009,dry=.12),seedheads(r,4,.55,w=.035,l=.20,tm=(.8,1.0,.8))])); a.add('blades',tuft(r,12,.34,GB,.011,(5,30),base=.03,curl=(.3,1.)),res=1.1); return a.build()
@atlas
def grass_clump_b():
    a=Atlas('grass_clump_b',1024); r=np.random.default_rng(47); N=[f'gpur{i}' for i in range(4)]
    for i in range(2): a.add(f'tuft{i}',tuft(r,60,[.62,.54][i],N,.0085,(0,42),base=.025,curl=(.4,1.6)))
    for i in range(3): a.add(f'plume{i}',merge([foxtail(r,.86) for _ in range(5)]+[tuft(r,26,.55,N,.008,(0,38),curl=(.4,1.5))]))
    return a.build()
@atlas
def grass_clump_c():
    a=Atlas('grass_clump_c',1024); r=np.random.default_rng(48); N=['gdry0','gdry1','gdry2','gdry3']
    for i in range(2): a.add(f'tuft{i}',tuft(r,52,[.46,.38][i],N+['gb4'],.007,(0,48),base=.03,curl=(.3,1.7)))
    for i in range(2): a.add(f'seed{i}',merge([tuft(r,30,.38,N,.0065,(0,45)),seedheads(r,7,.62,w=.032,l=.24)]))
    return a.build()
@atlas
def grass_blade_patch():
    """St Augustine style lawn: broad short blades"""
    a=Atlas('grass_blade_patch',1024,512); r=np.random.default_rng(49)
    def strip(n,H,w=.20,dry=.06,tm=(1,1,1)):
        b=np.stack([r.uniform(-w/2,w/2,n),r.uniform(-.004,.006,n),r.uniform(-.02,.02,n)],1); d=norm(tilt(r,n,0,46)*[1,1,.8]); nm=np.where(r.random(n)<dry,pick(r,['gdry0','gdry3'],n),pick(r,['gb1','gb3','gb5','gb7'],n)); return ribbons(b,d,norm(Z+Y*.4+r.normal(0,.5,(n,3))),H*r.uniform(.45,1.08,n),r.uniform(.0045,.0075,n),layer=nm,tint=tint(r,n,.18,.07,tm),trans=.85,rough=.5,under=1.1,nu=2,nv=4,curl=r.uniform(-.2,1.2,n),fold=.25)
    for i in range(4): a.add(f'lawn{i}',strip(70,.075,dry=.05+.03*i))
    for i in range(3): a.add(f'rough{i}',strip(56,.14,dry=.14,tm=(1.05,1.,.95)))
    for i in range(2): a.add(f'dry{i}',strip(56,.085,dry=.62,tm=(1.1,1.,.9)))
    a.add('clover',merge([ribbons([x,0,z],(r.normal(0,.3),1,r.normal(0,.3)),Z,h:=r.uniform(.02,.05),.0012,layer=-1,tint=(.10,.14,.04),nu=1,nv=1) if k==0 else ribbons(np.repeat([[x,.035+r.normal(0,.01),z]],3,0),np.stack([np.cos(q:=np.arange(3)*2.09+r.uniform(0,6)),0*q+.15,np.sin(q)],1),Y,.013,.011,layer=LIB('vin1'),tint=tint(r,3,.12,.04,(1.,1.05,1.)),nu=2,nv=2,trans=.8) for x,z in r.uniform(-.09,.09,(46,2))*[1,.3] for k in(0,1)])); return a.build()
# ---------------------------------------------------------------- annual flower beds
def mari_flower(rng,c,ax,col,R=.024):
    return merge([corolla(rng,np.asarray(c)+norm(ax)*z,ax,R*k,[f'pet_m{col}'],n=n,open=o,wl=.62,curl=.5,nu=2,nv=3,wave=.10,tv=.10) for n,o,k,z in((9,82,1.,0),(9,66,.92,.002),(8,48,.78,.004),(7,28,.55,.005),(5,10,.36,.005))]+[tube([np.asarray(c)-norm(ax)*.012,np.asarray(c)],(.003,.006),6,tint=(.07,.11,.03))])
def mari_plant(rng,col,H=.24,fl=6,k=16):
    m=[]
    for i in range(k):
        P=curve(scat(rng,1,.03)[0],tilt(rng,1,4,48)[0],H*rng.uniform(.55,1.),6,wob=.12,rng=rng,droop=-.2); m.append(tube(P,.0018,4,tint=(.12,.12,.05)))
        for q in np.linspace(.2,1.,5): X,D=interp_path(P,[q]); az=rng.uniform(0,6.28); d=norm(D[0]*.5+np.array([math.cos(az),.1,math.sin(az)])); m.append(pinnate(rng,X[0],d,norm(Y+Z*.4),rng.uniform(.045,.07),4,['mari'],.020,.30,ang=55,r=.0007,t0=.15,nu=1,nv=2,trans=.8,rough=.55))
        if i<fl: m.append(mari_flower(rng,P[-1]+Y*.008,norm(P[-1]-P[-2]+Y*.5+Z*.35),col if rng.random()<.85 else ('ye' if col=='or' else 'or'),rng.uniform(.019,.027)))
    return merge(m)
def vinca_plant(rng,col,H=.26,fl=9,k=11):
    m=[]
    for i in range(k):
        P=curve(scat(rng,1,.03)[0],tilt(rng,1,2,42)[0],H*rng.uniform(.6,1.),6,wob=.1,rng=rng,droop=-.15); m.append(leafy(rng,P,['vin0','vin1'],(.038,.058),(.40,.50),.024,phyl='opp',ang=(45,75),pitch=(-10,45),r=(.0022,.0012),stem=(.16,.13,.06),curl=(0,.4),fold=(.05,.25),rough=.30,under=1.35,tipn=3,nrm=(0,.75,.65),roll=25)); 
        if i<fl:
            c=P[-1]+Y*rng.uniform(.012,.03)+rng.normal(0,.012,3); c[2]+=.01; q=corolla(rng,c,norm(np.array([rng.normal(0,.35),.7,.75])),.0205,[f'pet_v{col}'],n=5,open=84,wl=.95,curl=.15,sweep=.35,tv=.06); m+= [q,sphere(c+norm([0,.7,.75])*.001,.0016,(.7,.55,.10) if col=='wh' else (.45,.01,.06),5,.6)]
    return merge(m)
def topof(rng,fn,w=.4,s=.13): 
    g=np.arange(-w/2-s/2,w/2+s,s); return merge([xform(fn(),rot([[0,1,0]],[rng.uniform(0,6.28)])[0],(x+rng.normal(0,.02),0,z+rng.normal(0,.02))) for x in g for z in g])
@atlas
def flower_patch_a():
    a=Atlas('flower_patch_a',1024); r=np.random.default_rng(50)
    for c in('or','ye'): a.add(f'side_{c}',mari_plant(r,c)); a.add(f'top_{c}',topof(r,lambda:mari_plant(r,c,.16,6,11)),R=TOP,box=(-.17,.17,-.17,.17),res=.75); a.add(f'bloom_{c}',mari_flower(r,(0,0,0),(0,.25,1),c),res=1.3)
    a.add('leafy',mari_plant(r,'or',.2,0,18)); return a.build()
@atlas
def flower_patch_b():
    a=Atlas('flower_patch_b',1024); r=np.random.default_rng(51)
    for c in('pk','wh'): a.add(f'side_{c}',vinca_plant(r,c)); a.add(f'top_{c}',topof(r,lambda:vinca_plant(r,c,.18,6,8)),R=TOP,box=(-.17,.17,-.17,.17),res=.75); a.add(f'bloom_{c}',merge([corolla(r,(0,0,0),(0,.1,1),.0205,[f'pet_v{c}'],n=5,open=84,wl=.95,curl=.15,sweep=.35)]),res=1.3)
    a.add('leafy',vinca_plant(r,'pk',.24,0,12)); return a.build()
# ---------------------------------------------------------------- bedding plants of the parks: scarlet sage, agapanthus, alternanthera
SAGE=dict(red=((.30,.006,.006),(.50,.011,.008)),pur=((.085,.022,.20),(.17,.05,.40)),wht=((.46,.50,.34),(.78,.76,.70)))
_bell=lambda t:.35+.65*math.sin(math.pi*min(1.,t*.8+.1)); _tubf=lambda t:.55+.30*t+.5*max(0,t-.72)
def sage_spike(rng,P,col):
    """raceme of Salvia splendens: whorls of coloured calyces, long tubular corollas; closed buds at the tip"""
    c0,c1=SAGE[col]; H=float(np.linalg.norm(np.diff(P,axis=0),axis=1).sum()); m=[tube(P,np.linspace(.0022,.0010,len(P)),5,tint=np.asarray(c0)*.55+np.array([.03,.03,.012]))]; n=max(4,int(H/.0105)); k=6
    for i in range(n):
        t=(i+.4)/n; X,D=interp_path(P,[t]); az=2*np.pi*np.arange(k)/k+i*.52+rng.normal(0,.16,k); u=orth(np.array([[1.,.1,0]]),D)[0]; v=np.cross(D[0],u); r=np.cos(az)[:,None]*u+np.sin(az)[:,None]*v; s=1-.60*t**1.5; e=np.radians(rng.uniform(50,78,k)*(1-.55*t)); d=norm(np.cos(e)[:,None]*D+np.sin(e)[:,None]*r); nn=orth(np.broadcast_to(D,(k,3))+rng.normal(0,.2,(k,3)),d); b=np.repeat(X,k,0); w=np.cross(d,nn); T0=np.asarray(c0)*np.exp(rng.normal(0,.13,(k,1))); T1=np.asarray(c1)*np.exp(rng.normal(0,.10,(k,1)))
        for q in(nn,w): m.append(ribbons(b,d,q,.0175*s,.0105*s,layer=-1,tint=T0,trans=.7,rough=.6,under=1.,nu=1,nv=3,profile=_bell,id=2))
        if t<.80:
            o=rng.random(k)<.80
            if o.any():
                for q in(nn[o],w[o]): m.append(ribbons(b[o],d[o],q,.036*s,.0078*s,layer=-1,tint=T1[o],trans=.9,rough=.5,under=1.,nu=1,nv=4,profile=_tubf,curl=rng.uniform(.2,.7),id=2))
    return merge(m)
def sage_plant(rng,col,H=.24,k=13,fl=6,sp=(.10,.15)):
    m=[]
    for i in range(k):
        P=curve(scat(rng,1,.035)[0],tilt(rng,1,2,40)[0],H*rng.uniform(.60,1.),6,wob=.09,rng=rng,droop=-.2); m.append(leafy(rng,P,['salv0','salv1'],(.040,.066),(.56,.70),.021,phyl='opp',ang=(50,82),pitch=(-15,35),r=(.0024,.0014),stem=(.11,.13,.045),curl=(.1,.7),fold=(.05,.3),rough=.48,under=1.4,tipn=2,nrm=(0,.75,.65),roll=26))
        if i<fl: Q=curve(P[-1],norm(P[-1]-P[-2]+Y*.8),rng.uniform(*sp),8,wob=.05,rng=rng); m.append(sage_spike(rng,Q,col))
    return merge(m)
@atlas
def salvia_red():
    a=Atlas('salvia_red',1024); r=np.random.default_rng(54)
    for c in('red','pur','wht'):
        a.add(f'side_{c}',sage_plant(r,c)); Q=curve((0,0,0),(0,1,0),.17,8,wob=.05,rng=r); a.add(f'spike_{c}',sage_spike(r,Q,c),res=1.35)
        a.add(f'top_{c}',topof(r,lambda:sage_plant(r,c,.17,9,5),s=.10),R=TOP,box=(-.17,.17,-.17,.17),res=.75)
        a.add(f'whorl_{c}',sage_spike(r,curve((0,0,0),(0,1,0),.15,8,wob=.03,rng=r),c),R=TOP,box=(-.042,.042,-.042,.042),res=1.35)
    a.add('leafy',sage_plant(r,'red',.24,15,0)); a.add('mat',topof(r,lambda:sage_plant(r,'red',.18,10,0),s=.10),R=TOP,box=(-.17,.17,-.17,.17),res=.75); return a.build()
def aga_umbel(rng,c,ax,col,R=.090,n=52,open_=.80):
    """globe of funnel flowers on thin rays"""
    ax=norm(ax); q=norm(rng.normal(0,1,(n*4,3))); q=q[(q@ax)>-.42][:n]; m=[]; c=np.asarray(c,float); g=(.55,.62,.42) if col=='wh' else (.13,.17,.40)
    for k in q:
        e=c+k*R*rng.uniform(.50,.68); d=norm(k+rng.normal(0,.16,3)); m.append(tube([c,e],.0009,3,tint=np.array([.11,.14,.07]) if col=='wh' else np.array([.10,.12,.12])))
        if rng.random()<open_: m.append(tube([e,e+d*.011],(.0022,.0046),6,tint=g,trans=.7,rough=.5,id=2)); m.append(corolla(rng,e+d*.009,d,.027,[f'pet_a{col}'],n=6,open=34,wl=.36,curl=1.1,nu=2,nv=3,tv=.09))
        else: m.append(tube([e,e+d*.010,e+d*.022],(.0020,.0040,.0008),5,tint=g,trans=.6,rough=.5,id=2))
    return merge(m)
def aga_leaves(rng,n=20,L=(.30,.50),fan=1.):
    """strap leaves in two ranks, arching over"""
    s=np.where(np.arange(n)%2,1.,-1.); e=np.radians(rng.uniform(3,34,n)); az=rng.normal(0,.55,n)+np.where(s>0,0,np.pi); d=np.stack([np.cos(az)*np.sin(e),np.cos(e),np.sin(az)*np.sin(e)*fan],1); b=np.stack([s*rng.uniform(0,.022,n),0*e,rng.normal(0,.012,n)],1); up=orth(-d*[1,0,1]+Y*.35+rng.normal(0,.12,(n,3)),d)
    return ribbons(b,d,up,rng.uniform(*L,n),rng.uniform(.020,.031,n),layer=pick(rng,['strip','strip','strip2'],n),tint=tint(rng,n,.13,.05,(.78,.86,.80)),trans=.75,rough=.40,under=1.2,nu=2,nv=8,curl=rng.uniform(.4,1.75,n),fold=rng.uniform(.15,.4,n),twist=rng.normal(0,.25,n))
@atlas
def agapanthus():
    a=Atlas('agapanthus',1024); r=np.random.default_rng(55)
    for c in('bl','wh'):
        for i in range(2): a.add(f'umb_{c}{i}',aga_umbel(r,(0,.055,0),(0,1,0),c,[.092,.080][i],[56,44][i],[.88,.66][i]),box=(-.095,.095,0,.165),res=1.5)
        a.add(f'umt_{c}',aga_umbel(r,(0,0,0),(0,1,0),c,.092,56,.88),R=TOP,box=(-.095,.095,-.095,.095),res=1.35)
    for i in range(3): a.add(f'tuft{i}',aga_leaves(r,[30,24,32][i],[(.28,.46),(.24,.38),(.28,.48)][i]))
    a.add('top',merge([xform(aga_leaves(r,16,(.26,.44),1.),rot([[0,1,0]],[r.uniform(0,6.28)])[0],(x,0,z)) for x in np.arange(-.36,.37,.12) for z in np.arange(-.36,.37,.12)]),R=TOP,box=(-.25,.25,-.25,.25),res=.6)
    a.add('culm',merge([tube([(0,0,0),(0,.5,0),(0,1.,0)],(.011,.010,.009),7,tint=(.075,.115,.034),rough=.35,trans=.1)]),box=(-.02,.02,0,1.),res=.35); return a.build()
def alt_plant(rng,c,H=.13,k=16):
    m=[]
    for i in range(k): P=curve(scat(rng,1,.045)[0],tilt(rng,1,3,52)[0],H*rng.uniform(.65,1.1),5,wob=.12,rng=rng,droop=-.25); m.append(leafy(rng,P,[f'alt{c}0',f'alt{c}1'],(.022,.037),(.42,.56),.0105,phyl='opp',ang=(50,82),pitch=(-5,48),r=(.0017,.0010),stem=dict(p=(.10,.02,.03),v=(.16,.17,.09),l=(.18,.18,.04),r=(.17,.04,.025),m=(.12,.065,.055),s=(.32,.34,.29))[c],curl=(0,.6),fold=(.05,.35),rough=.50,under=1.25,tipn=5,nrm=(0,.75,.65),roll=30,tv=.17))
    return merge(m)
@atlas
def alternanthera():
    a=Atlas('alternanthera',1024); r=np.random.default_rng(56)
    for c in 'pvlrms':         # purple, white-green, golden, brick red, mauve, silver (dusty miller)
        for i in range(2): a.add(f'side_{c}{i}',alt_plant(r,c,[.13,.11][i],[16,13][i]))
        a.add(f'top_{c}',topof(r,lambda:alt_plant(r,c,.10,10),s=.068),R=TOP,box=(-.17,.17,-.17,.17),res=.8)
    return a.build()
# ---------------------------------------------------------------- lantana
LANT=dict(o=((.78,.46,.02),(.72,.115,.012)),y=((.80,.52,.03),(.74,.40,.02)),k=((.82,.60,.20),(.62,.12,.25)),w=((.84,.66,.20),(.80,.77,.70)),u=((.62,.42,.62),(.36,.13,.46)))      # colour of the florets: middle, border
def lant_head(rng,c,ax,col,R=.0150,n=27):
    """flat dome of four-lobed florets, the inner ones still another colour"""
    ax=norm(np.asarray(ax,float)); u=orth(np.array([[1.,.2,.1]]),ax[None])[0]; v=np.cross(ax,u); q=(np.arange(n)+.5)/n; th=np.arccos(1-1.05*q); az=np.arange(n)*2.39996+rng.uniform(0,6); k=np.cos(th)[:,None]*ax+np.sin(th)[:,None]*(np.cos(az)[:,None]*u+np.sin(az)[:,None]*v); e=np.asarray(c,float)+(k-ax*np.cos(th)[:,None]*.45)*R*rng.uniform(.90,1.06,(n,1)); c0,c1=[np.array(x) for x in LANT[col]]; w=np.clip((q-.12)/.38+rng.normal(0,.12,n),0,1)[:,None]; C=(c0*(1-w)+c1*w)*np.exp(rng.normal(0,.10,(n,1)))
    m=[tube([np.asarray(c,float)-ax*.030,np.asarray(c,float)-ax*.002],.0011,4,tint=(.14,.16,.06)),sphere(np.asarray(c,float)-ax*R*.02,R*.40,tuple(c0*.45+np.array([.02,.03,.01])),7,.6)]
    for i in range(n):
        a=orth(rng.normal(0,1,(1,3)),k[i][None])[0]; b=np.cross(k[i],a); P=np.stack([a,b,-a,-b]); m.append(ribbons(np.repeat(e[i][None],4,0),norm(P+k[i]*.22),np.repeat(k[i][None],4,0),.0047,.0046,layer=-1,tint=C[i],trans=.9,rough=.55,under=1.05,nu=1,nv=2,curl=.35,profile=lambda t:.55+.75*t-.55*max(0,t-.72)*2,id=2)); m.append(sphere(e[i]+k[i]*.0006,.0009,tuple(C[i]*np.array([.75,.45,.5])),4,.6))
    return merge(m)
def lant_plant(rng,col,H=.34,k=15,fl=11):
    """sprawling shrublet: rough toothed leaves in pairs, heads on stalks above the last ones"""
    m=[]
    for i in range(k):
        P=curve(scat(rng,1,.05)[0],tilt(rng,1,4,58)[0],H*rng.uniform(.62,1.08),7,wob=.14,rng=rng,droop=-.22); m.append(leafy(rng,P,['dur0','dur1','dur2'],(.034,.056),(.56,.70),.021,phyl='opp',ang=(48,80),pitch=(-10,42),r=(.0022,.0012),stem=(.15,.13,.07),curl=(.1,.7),fold=(.05,.30),rough=.60,under=1.45,tipn=4,nrm=(0,.75,.65),roll=28,tv=.16))
        if i<fl:
            for _ in range(int(rng.integers(1,3))): d=norm(P[-1]-P[-2]+Y*.9+Z*.35+rng.normal(0,.30,3)); m.append(lant_head(rng,P[-1]+d*rng.uniform(.018,.040),d,col,rng.uniform(.0125,.0168),int(rng.integers(20,30))))
    return merge(m)
@atlas
def lantana():
    a=Atlas('lantana',1024); r=np.random.default_rng(57)
    for c in 'oykwu':
        a.add(f'side_{c}',lant_plant(r,c)); a.add(f'top_{c}',topof(r,lambda:lant_plant(r,c,.20,9,5),s=.12),R=TOP,box=(-.17,.17,-.17,.17),res=.85); a.add(f'head_{c}',lant_head(r,(0,0,0),(0,.12,1),c,.0155,30),res=1.5)
    a.add('leafy',lant_plant(r,'o',.32,17,0)); return a.build()
# ---------------------------------------------------------------- weeds
def dand(rng,k=11,L=.15,fl=2,up=(35,80)):
    az=np.arange(k)*2.4+rng.normal(0,.2,k); d=tilt(rng,k,*up,az); m=[ribbons(np.zeros((k,3)),d,norm(Y-d*[1,0,1]*.4),L*rng.uniform(.6,1.1,k),L*rng.uniform(.24,.34,k),layer=pick(rng,[f'weed{i}' for i in range(5)],k),tint=tint(rng,k,.13),trans=.85,rough=.55,under=1.2,nu=2,nv=6,curl=rng.uniform(-.2,.9,k),fold=.2,wave=.004)]
    for i in range(fl): P=curve((0,0,0),tilt(rng,1,3,28)[0],L*rng.uniform(1.,1.8),6,wob=.06,rng=rng); ax=norm(P[-1]-P[-2]+Z*.3); m+= [tube(P,.0016,5,tint=(.16,.17,.06),trans=.4)]+[corolla(rng,P[-1],ax,.019*q,['pet_dan'],n=n,open=o,wl=.17,nu=1,nv=2,curl=.3) for n,o,q in((26,80,1.),(22,60,.85),(16,35,.6))]
    return merge(m)
def sow(rng,H=.42):
    P=curve((0,0,0),(rng.normal(0,.08),1,0),H,8,wob=.06,rng=rng); m=[tube(P,np.linspace(.0045,.002,9),6,tint=(.16,.17,.07),trans=.2)]; k=15; t=np.linspace(.04,.92,k); X,D=interp_path(P,t); az=np.arange(k)*2.4; d=norm(np.stack([np.cos(az),.35+.5*t,np.sin(az)*.8+.1],1)); m.append(ribbons(X,d,norm(Y+Z*.3),.15*(1.1-.75*t),.045*(1.1-.7*t),layer=pick(rng,['weed0','weed2','weed4'],k),tint=tint(rng,k,.12,.05,(.9,1.,1.1)),trans=.85,nu=2,nv=6,curl=rng.uniform(.4,1.1,k),fold=.25,under=1.2))
    for i in range(5): A=curve(P[-1],tilt(rng,1,5,45)[0],rng.uniform(.03,.08),4,rng=rng); m.append(tube(A,.0012,4,tint=(.15,.16,.06))); m.append(corolla(rng,A[-1],norm(A[-1]-A[-2]+Z*.2),.011,['pet_dan'],n=22,open=r_ if (r_:=rng.uniform(20,75)) else 0,wl=.2,nu=1,nv=2))
    return merge(m)
def cutleaf(rng,k=13,R=.13):
    m=[]; az=np.arange(k)*2.4
    for i in range(k): d=tilt(rng,1,30,82,az[i:i+1])[0]; P=curve((0,0,0),d,R*rng.uniform(.5,1.1),4,droop=-.2,rng=rng,wob=.05); m.append(tube(P,.001,3,tint=(.17,.10,.05))); w=rng.uniform(.04,.065); n=norm(Y+d*[.5,0,.5]+rng.normal(0,.12,3)); o=orth(d[None],n[None])[0]; m.append(ribbons(P[-1:]-o*w*.45,o,n,w,w,layer=pick(rng,[f'cut{q}' for q in range(4)],1),tint=tint(rng,1,.13),trans=.85,nu=2,nv=3,curl=.2,under=1.2))
    return merge(m)
@atlas
def weeds():
    a=Atlas('weeds',1024); r=np.random.default_rng(52); a.add('dand0',dand(r,11,.15,2)); a.add('dand1',dand(r,9,.12,1)); a.add('dandtop',dand(r,12,.14,0,(65,88)),R=TOP); a.add('sow0',sow(r,.44)); a.add('sow1',sow(r,.34)); a.add('cut0',cutleaf(r)); a.add('cuttop',cutleaf(r,14,.12),R=TOP); a.add('grass0',tuft(r,26,.26,GB,.007,(0,50),dry=.3)); a.add('grass1',merge([tuft(r,18,.2,['gdry0','gdry1','gb4'],.006,(0,55)),seedheads(r,3,.36,w=.03,l=.16)])); return a.build()
# ---------------------------------------------------------------- fallen leaves and petals
LIT=[f'lit{i}' for i in range(10)]
@atlas
def fallen_leaves():
    a=Atlas('fallen_leaves',1024); r=np.random.default_rng(53); F=lambda nm,L,W,**k:ribbons((0,0,0),(0,1,0),Z,L,W,layer=LIB(nm),nu=3,nv=5,trans=.5,rough=.75,curl=.25,fold=.12,**k)
    for i,n in enumerate(['lit1','lit3','lit4','lit6','lit8','lit9']): a.add(f'leaf{i}',F(n,.075,.075*LIB.aspect(n)))
    a.add('ficus_yel',F('ficus_yel',.08,.037)); a.add('ficus_dry',F('ficus0',.08,.036,tint=(4.6,1.6,3.2))); a.add('tipa_yel',F('tipay',.036,.0145)); a.add('tipa_dry',F('tipab',.036,.0145)); a.add('molle_dry',F('tipab',.05,.02,tint=(.9,.75,.6)))
    a.add('jaca',merge([jf(r)]),res=.8); a.add('petal_red',F('pet_ponc',.05,.036)); a.add('bract_mag',merge([ribbons(np.zeros((3,3)),np.stack([np.sin(q:=np.arange(3)*2.09),np.cos(q),0*q+.25],1),Z,.034,.026,layer=LIB('br_mag'),nu=2,nv=3,trans=.9)]))
    def litter(mix,n):
        m=[]
        for i in range(n):
            k,L,W=mix[r.choice(len(mix),p=[q[3] for q in mix])][:3]; z=r.uniform(0,.02); az=r.uniform(0,6.28); s=r.uniform(.75,1.2); p=np.array([r.uniform(-.55,.55),r.uniform(-.55,.55),z]); d=np.array([math.cos(az),math.sin(az),r.normal(0,.12)])
            if k=='jaca': m.append(xform(jf(r),np.stack([norm(np.cross(d,Z)),norm(d),Z],1),p,s*.9)); continue
            m.append(ribbons(p,d,norm(Z+r.normal(0,.22,3)),L*s,W*s,layer=LIB(k),tint=tint(r,1,.2,.07) if k!='ficus0' else (4.4,1.6,3.),nu=2,nv=3,trans=.5,rough=.75,curl=r.uniform(-.5,.8),fold=r.uniform(-.2,.35)))
        return merge(m)
    B=(-.5,.5,-.5,.5); a.add('litter_mix',litter([('lit1',.075,.05,.07),('lit4',.07,.033,.10),('lit6',.07,.036,.08),('lit8',.07,.027,.08),('ficus_yel',.08,.036,.15),('ficus0',.08,.036,.12),('tipay',.036,.0145,.20),('tipab',.036,.0145,.20)],230),box=B,res=.42); a.add('litter_jaca',litter([('jaca',1,1,.82),('tipab',.02,.008,.18)],330),box=B,res=.42); a.add('litter_petal',litter([('br_mag',.032,.026,.78),('pet_ponc',.045,.03,.12),('lit4',.06,.03,.10)],320),box=B,res=.42); return a.build()
def jf(rng):
    """fallen jacaranda corolla lying on its side, along +Y"""
    from atlases import jaca_flower; return jaca_flower(rng,(0,-.02,.006),(0,1,.1),1.)
# ---------------------------------------------------------------- potted plants
@atlas
def potted():
    a=Atlas('potted',1024); r=np.random.default_rng(54)
    k=dict(ll=.36,lw=.030,names=['strip','strip2'],t0=.24,ang=(58,24),ld=.55,rach=(.0085,.002),col=(.34,.30,.07),tm=(1.25,1.18,1.),miss=.0,brk=.05); bx=(-.40,.40,0,1.84)
    a.add('arecaA',frond(r,1.6,84,every=2,off=0,**k),box=bx); a.add('arecaB',frond(r,1.6,84,every=2,off=1,**{**k,'ang':(48,22)}),box=bx); a.add('arecaF',frond(r,1.6,72,**k),box=bx)
    for i in range(2): a.add(f'sans{i}',ribbons((0,0,0),(0,1,0),Z,.72,.066,layer=LIB(['sans','sans1'][i]),nu=2,nv=8,trans=.2,rough=.42,twist=.2),res=.9)
    a.add_image('aloe',*agave_paint(3,256,1024,3),(0,.085)); a.reg[-1]['res']=.9
    f=lambda n,L:merge([leafy(r,curve((0,0,0),(0,1,0),L,6,wob=.1,rng=r,up=Z),['hib0','hib1','hib2'],(.12,.17),(.5,.62),.05,ang=(45,80),pitch=(-20,35),r=(.005,.003),tint=None) if False else leafy(r,curve((0,0,0),(0,1,0),L,6,wob=.1,rng=r,up=Z),['obov0','obov1','obov2'],(.12,.18),(.42,.52),.042,ang=(45,82),pitch=(-20,40),r=(.005,.003),rough=.3,curl=(.1,.6),fold=(.05,.25))])
    a.add('rubber0',f(8,.42)); a.add('rubber1',f(8,.34))
    a.add('soil',merge([ribbons([r.uniform(-.2,.2),r.uniform(-.2,.2),0],(r.normal(),r.normal(),0),Z,r.uniform(.02,.05),r.uniform(.01,.03),layer=-1,tint=np.array([.060,.042,.028])*r.uniform(.4,1.9),nu=1,nv=1) for _ in range(900)]),box=(-.14,.14,-.14,.14),res=.8); return a.build()
