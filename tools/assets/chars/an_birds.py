"""Birds of Miraflores, modelled from scratch: signed-distance bodies + one card per feather on a wing that really folds (pigeon, sparrow, gull, black vulture, Peruvian pelican).
Bind pose: body level, wings spread in the horizontal plane, legs down.  Left wing plane: u = outward (+X), v = backward (-Z), n = up.  Every feather hangs on the fan joints (prim1..3 along the hand, sec1..2 along the ulna), so folding slides the feathers over each other like real ones."""
import os, sys; os.environ.setdefault('NUMBA_NUM_THREADS','6'); import numpy as np, cv2, numba as nb
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE]; import an_rig as AR, an_mesh as AM, an_sdf as X, texkit as K; from an_mesh import nz; from an_sdf import Tube,Ell,rot
sm=K.sm; M_=lambda sx,p: (sx*p[0],p[1],p[2])
def L3(h): c=np.array([int(h[i:i+2],16) for i in(1,3,5)])/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
# ------------------------------------------------------------------ species (metres)
SPECS=dict(
 pigeon=dict(h=.00095,tris=2600,stand=20,eye=(.0113,.1955,.1115,.0037),
  wp=dict(pelvis=(0,.100,-.030),chest=(0,.103,.030),neck1=(0,.118,.066),neck2=(0,.142,.084),neck3=(0,.165,.093),head=(0,.184,.100),beak=(0,.1885,.1165),tail=(0,.104,-.088),tail_l=(.006,.104,-.090),thigh_l=(.022,.088,-.018),shin_l=(.031,.066,.014),tarsus_l=(.024,.036,-.020),toes_l=(.022,.0050,-.004)),
  body=[(.1050,-.112,.0100,.0058),(.1040,-.084,.0215,.0150),(.1005,-.052,.0318,.0275),(.0965,-.015,.0388,.0395),(.0940,.022,.0418,.0462),(.0965,.052,.0395,.0445),(.107,.074,.0315,.0350)],
  neck=[(.110,.070,.0300,.0330),(.136,.084,.0205,.0225),(.160,.0935,.0158,.0172),(.181,.100,.0136,.0150)],nside=.014,
  head=[('e',(0,.1925,.1070),(.0126,.0132,.0170),.006),('e',(0,.1970,.1040),(.0105,.0095,.0125),.006)],
  bill=[('t',[(0,.1893,.1215,.0044,.0044),(0,.1884,.1295,.0027,.0028),(0,.1872,.1370,.0019,.0021),(0,.1842,.1425,.0008,.0010)],.002),('e',(.0019,.1925,.1262),(.0026,.0022,.0038),.0012),('e',(-.0019,.1925,.1262),(.0026,.0022,.0038),.0012)],billz=.1235,
  leg=dict(shin=[(.024,.078,-.004,.0150,.0190),(.0262,.056,-.0110,.0092,.0112),(.0242,.0395,-.0185,.0046,.0052)],r=.0024,toes=(.024,.029,.023,.013),spread=30,claw=.0050,web=0),
  wing=dict(S=(.031,.1215,.049),l=(.046,.055,.049),a=(22,-14,10),np=10,ns=11,nt=4,primL=(.096,.104,.114,.124,.134,.143,.151,.157,.160,.155),secL=.090,terL=.078,pw=.0215,sw=.0255,arm=(.0062,.0052,.0042,.0026),d=.00022,cov=.50),
  tail=dict(n=12,L=.118,W=.0215,fan=5,y=.1045,wedge=.03),coats=dict(azul=0,oscura=0,blanca=0,rojiza=0),tile=(.0052,.0085,.0120)),
 sparrow=dict(h=.00046,tris=2200,stand=30,eye=(.0088,.0786,.0468,.0018),
  wp=dict(pelvis=(0,.0450,-.0120),chest=(0,.0470,.0130),neck1=(0,.0530,.0270),neck2=(0,.0600,.0330),neck3=(0,.0665,.0368),head=(0,.0725,.0395),beak=(0,.0745,.0490),tail=(0,.0465,-.0360),tail_l=(.0025,.0465,-.0370),thigh_l=(.0085,.0400,-.0060),shin_l=(.0115,.0315,.0068),tarsus_l=(.0095,.0195,-.0080),toes_l=(.0090,.0021,-.0015)),
  body=[(.0475,-.0430,.0052,.0032),(.0467,-.0320,.0102,.0082),(.0452,-.0150,.0162,.0152),(.0436,.0030,.0188,.0190),(.0450,.0180,.0178,.0184),(.0505,.0290,.0142,.0152)],
  neck=[(.0530,.0275,.0138,.0148),(.0620,.0340,.0120,.0128),(.0700,.0385,.0110,.0114)],nside=.005,
  head=[('e',(0,.0762,.0415),(.0104,.0101,.0120),.003),('e',(0,.0800,.0405),(.0086,.0070,.0092),.003)],
  bill=[('t',[(0,.0752,.0508,.0043,.0046),(0,.0746,.0555,.0027,.0030),(0,.0734,.0610,.0006,.0008)],.0010)],billz=.0522,
  leg=dict(shin=[(.0092,.0370,-.0010,.0062,.0082),(.0104,.0275,-.0030,.0038,.0046),(.0096,.0205,-.0075,.0017,.0019)],r=.00092,toes=(.0100,.0125,.0098,.0082),spread=26,claw=.0034,web=0),
  wing=dict(S=(.0130,.0565,.0205),l=(.0175,.0215,.0170),a=(24,-14,12),np=9,ns=6,nt=3,primL=(.0440,.0460,.0490,.0520,.0550,.0580,.0600,.0600,.0570),secL=.0420,terL=.0370,pw=.0088,sw=.0100,arm=(.0026,.0022,.0018,.0011),d=.00010,cov=.52),
  tail=dict(n=12,L=.0580,W=.0088,fan=4,y=.0467,wedge=-.04),coats=dict(macho=0,hembra=0),tile=(.0021,.0036,.0050)),
 gull=dict(h=.0026,tris=2800,stand=10,eye=(.0225,.3485,.1905,.0056),
  wp=dict(pelvis=(0,.2150,-.0600),chest=(0,.2180,.0500),neck1=(0,.2360,.1080),neck2=(0,.2740,.1410),neck3=(0,.3040,.1560),head=(0,.3300,.1660),beak=(0,.3350,.2030),tail=(0,.2220,-.1650),tail_l=(.0110,.2220,-.1680),thigh_l=(.0360,.1850,-.0300),shin_l=(.0480,.1450,.0330),tarsus_l=(.0400,.0820,-.0340),toes_l=(.0380,.0085,-.0060)),
  body=[(.2220,-.1960,.0190,.0125),(.2205,-.1500,.0400,.0300),(.2150,-.0950,.0600,.0520),(.2070,-.0250,.0745,.0730),(.2050,.0400,.0775,.0800),(.2130,.0900,.0680,.0720),(.2290,.1240,.0510,.0560)],
  neck=[(.2370,.1170,.0480,.0520),(.2720,.1405,.0355,.0390),(.3010,.1550,.0295,.0318),(.3270,.1655,.0278,.0290)],nside=.020,
  head=[('e',(0,.3420,.1790),(.0262,.0258,.0350),.012),('e',(0,.3400,.1980),(.0180,.0190,.0210),.012)],
  bill=[('t',[(0,.3365,.2100,.0088,.0105),(0,.3345,.2320,.0066,.0094),(0,.3330,.2490,.0050,.0088),(0,.3285,.2610,.0032,.0062),(0,.3225,.2655,.0014,.0026)],.005),('t',[(0,.3300,.2130,.0070,.0050),(0,.3262,.2470,.0044,.0052),(0,.3275,.2570,.0024,.0026)],.004)],billz=.2110,
  leg=dict(shin=[(.0410,.1650,.0000,.0230,.0300),(.0440,.1200,-.0120,.0130,.0155),(.0405,.0860,-.0315,.0068,.0076)],r=.0043,toes=(.0420,.0500,.0430,.0110),spread=27,claw=.0070,web=1),
  wing=dict(S=(.0520,.2540,.0760),l=(.1250,.1520,.1050),a=(22,-15,9),np=10,ns=14,nt=5,primL=(.165,.178,.194,.212,.231,.250,.266,.279,.288,.290),secL=.1600,terL=.1500,pw=.0300,sw=.0380,arm=(.0120,.0100,.0078,.0045),d=.00050,cov=.46),
  tail=dict(n=12,L=.1700,W=.0360,fan=6,y=.2225,wedge=.02),coats=dict(peruana=0,dominicana=0,juvenil=0),tile=(.0095,.0160,.0230)),
 vulture=dict(h=.0029,tris=3000,stand=34,eye=(.0186,.3835,.2320,.0048),
  wp=dict(pelvis=(0,.2450,-.0600),chest=(0,.2500,.0500),neck1=(0,.2700,.1240),neck2=(0,.3090,.1660),neck3=(0,.3400,.1890),head=(0,.3660,.2040),beak=(0,.3690,.2360),tail=(0,.2560,-.1650),tail_l=(.0130,.2560,-.1680),thigh_l=(.0450,.2150,-.0300),shin_l=(.0600,.1700,.0380),tarsus_l=(.0500,.0920,-.0350),toes_l=(.0480,.0100,.0000)),
  body=[(.2560,-.1950,.0260,.0180),(.2540,-.1550,.0480,.0390),(.2490,-.1050,.0690,.0610),(.2410,-.0400,.0850,.0810),(.2380,.0300,.0910,.0920),(.2440,.0950,.0820,.0850),(.2620,.1360,.0610,.0640)],
  neck=[(.2680,.1300,.0540,.0590),(.3010,.1600,.0360,.0390),(.3250,.1790,.0250,.0268),(.3580,.2010,.0205,.0222)],nside=.022,
  head=[('e',(0,.3760,.2150),(.0202,.0232,.0310),.010),('e',(0,.3710,.2380),(.0140,.0158,.0210),.010)],
  bill=[('t',[(0,.3700,.2480,.0095,.0118),(0,.3690,.2740,.0068,.0092),(0,.3695,.2930,.0056,.0082),(0,.3640,.3080,.0042,.0074),(0,.3560,.3125,.0016,.0030)],.005),('t',[(0,.3620,.2480,.0072,.0056),(0,.3595,.2900,.0044,.0044)],.004)],billz=.2700,
  leg=dict(shin=[(.0500,.1950,.0050,.0330,.0420),(.0550,.1420,-.0080,.0185,.0220),(.0505,.0980,-.0320,.0082,.0090)],r=.0056,toes=(.0520,.0640,.0500,.0200),spread=30,claw=.0110,web=0),
  wing=dict(S=(.0600,.2900,.0820),l=(.1500,.1860,.1250),a=(17,-9,6),np=10,ns=15,nt=5,primL=(.215,.228,.244,.262,.282,.300,.312,.312,.300,.262),secL=.2250,terL=.2000,pw=.0400,sw=.0460,arm=(.0150,.0125,.0100,.0060),d=.00060,cov=.44,finger=5,pfan=(86,16)),
  tail=dict(n=12,L=.1900,W=.0440,fan=7,y=.2560,wedge=.0),coats=dict(negro=0),tile=(.0110,.0190,.0270)),
 pelican=dict(h=.0046,tris=3600,stand=30,eye=(.0350,.7860,.2830,.0078),
  wp=dict(pelvis=(0,.3620,-.0900),chest=(0,.3680,.0800),neck1=(0,.4080,.1850),neck2=(0,.5080,.2650),neck3=(0,.6180,.2360),head=(0,.7350,.2350),beak=(0,.7520,.2900),tail=(0,.3850,-.2700),tail_l=(.0200,.3850,-.2740),thigh_l=(.0650,.3000,-.0400),shin_l=(.0880,.2400,.0450),tarsus_l=(.0750,.1250,-.0500),toes_l=(.0720,.0150,-.0050)),
  body=[(.3860,-.3150,.0420,.0280),(.3830,-.2500,.0830,.0640),(.3730,-.1500,.1200,.1070),(.3620,-.0200,.1400,.1380),(.3620,.0900,.1350,.1400),(.3800,.1700,.1060,.1140),(.4080,.2150,.0760,.0830)],
  neck=[(.4100,.1950,.0800,.0900),(.4600,.2520,.0560,.0640),(.5250,.2680,.0420,.0470),(.6000,.2430,.0360,.0410),(.6750,.2230,.0335,.0385),(.7350,.2350,.0345,.0385)],nside=.040,
  head=[('e',(0,.7680,.2620),(.0370,.0420,.0600),.020),('e',(0,.7620,.3000),(.0300,.0310,.0400),.020)],
  bill=[('t',[(0,.7640,.3150,.0250,.0190),(0,.7530,.4200,.0190,.0105),(0,.7370,.5400,.0190,.0085),(0,.7200,.6500,.0185,.0075),(0,.7110,.6780,.0110,.0085),(0,.7000,.6880,.0040,.0060)],.009),('t',[(0,.7330,.2950,.0270,.0290),(0,.7170,.3700,.0210,.0270),(0,.7100,.4700,.0165,.0180),(0,.7090,.5700,.0135,.0095),(0,.7060,.6550,.0095,.0050)],.010)],billz=.3250,
  leg=dict(shin=[(.0720,.2750,.0050,.0480,.0620),(.0800,.2000,-.0120,.0270,.0330),(.0755,.1320,-.0460,.0120,.0135)],r=.0085,toes=(.0780,.0920,.0760,.0420),spread=30,claw=.0120,web=2),
  wing=dict(S=(.0980,.4420,.1250),l=(.2350,.3100,.1800),a=(20,-13,8),np=10,ns=18,nt=6,primL=(.265,.280,.298,.318,.340,.360,.375,.382,.378,.350),secL=.2500,terL=.2400,pw=.0460,sw=.0540,arm=(.0230,.0190,.0150,.0085),d=.00085,cov=.50,finger=4),
  tail=dict(n=14,L=.1650,W=.0480,fan=7,y=.3860,wedge=.05),coats=dict(adulto=0,juvenil=0),tile=(.0170,.0300,.0420)),
)
# ------------------------------------------------------------------ rig
def wing2d(w):
    d=lambda a: np.array([np.cos(np.radians(a)),np.sin(np.radians(a))]); S=np.zeros(2); E=S+w['l'][0]*d(w['a'][0]); Wr=E+w['l'][1]*d(w['a'][1]); H=Wr+w['l'][2]*d(w['a'][2]); return S,E,Wr,H
def to3(w,uv,n=0.):
    uv=np.asarray(uv,float); return np.stack([w['S'][0]+uv[...,0],w['S'][1]+np.broadcast_to(np.asarray(n,float),uv.shape[:-1]),w['S'][2]-uv[...,1]],-1)
def rigs(name):
    s=SPECS[name]; w=s['wing']; S,E,Wr,H=wing2d(w); wp=dict(s['wp']); wp.update(humerus_l=tuple(to3(w,S)),scap_l=tuple(to3(w,S)),ulna_l=tuple(to3(w,E)),hand_l=tuple(to3(w,Wr)),prim1_l=tuple(to3(w,Wr)),prim2_l=tuple(to3(w,(Wr+H)/2)),prim3_l=tuple(to3(w,H)),sec1_l=tuple(to3(w,Wr)),sec2_l=tuple(to3(w,E))); R=AR.Rig('bird',wp,name); R.spec=s; return R
# ------------------------------------------------------------------ body sculpt
def prims(s,fat=0.):
    T=lambda rows,k,side=(1,0,0),n=30: Tube([(0,y,z,a+fat,b+fat) for y,z,a,b in rows],side=side,n=n,k=k); hd=[]
    for q in s['head']: hd.append(Ell(q[1],q[2],k=q[3]))
    bl=[Tube(q[1],k=q[2],n=26) if q[0]=='t' else Ell(q[1],q[2],k=q[3]) for q in s['bill']]; lg=lambda sx: [Tube([M_(sx,p)+(p[3],p[4]) for p in s['leg']['shin']],k=s['nside'])]
    ex,ey,ez,er=s['eye']; ey_=[Ell((sx*(ex-er*.55),ey,ez),(er*1.05,er*1.18,er*1.25),k=er*.7) for sx in(1,-1)]
    return dict(body=[T(s['body'],s['nside'],n=40)],neck=[T(s['neck'],s['nside'])],head=hd+ey_,bill=bl,shin_l=lg(1),shin_r=lg(-1))
def field(s):
    p=prims(s); A=sum(p.values(),[]); mg=.02+s['nside']; ex,ey,ez,er=s['eye']
    def f(P): return X.union(P,A,mg)
    return f
def sculpt(name):
    """half body (x>=0) -> positions, faces, uv (0..1 square)"""
    import inspect,hashlib; s=SPECS[name]; sig=hashlib.md5((repr({k:v for k,v in s.items() if k not in('coats','tile','wing','tail')})+inspect.getsource(prims)+inspect.getsource(sculpt)).encode()).hexdigest(); c=os.path.join(AM.WORK,f'bird_{name}.npz')
    if os.path.exists(c):
        z=np.load(c)
        if str(z['sig'])==sig: return z['v'],z['f'],z['uv']
    f=field(s); A=sum(prims(s).values(),[]); lo=np.min([a.lo for a in A],0)-.02*s['stand']*0-s['h']*4; hi=np.max([a.hi for a in A],0)+s['h']*4; v,t=X.mesh(f,lo,hi,s['h'],True,.6); v,t=X.largest(v,t); k=v[t].mean(1)[:,0]>0; t=t[k]; u,i=np.unique(t,return_inverse=True); v,t=v[u],i.reshape(-1,3); v[np.abs(v[:,0])<s['h']*.01,0]=0
    hz=s['wp']['neck3']; hd=np.clip((v[:,2]-hz[2])/(s['h']*12),0,1)*(v[:,1]>hz[1]-.01); w=1+1.6*hd; v,t=X.decimate(v,t,s['tris']//2,w,.03); b=v[:,0]==0; q=X.project(v.copy(),f,3,s['h']*.4); q[b,0]=0; v=q
    hc=np.array(s['wp']['head']); g=1+.9*np.clip((v[:,2]-hz[2])/(s['h']*12),0,1)*np.clip((v[:,1]-hz[1])/(s['h']*8)+1,0,1); q=np.where((g>1)[:,None],hc+(v-hc)*g[:,None],v); vm,fi,uv=X.unwrap(v,t,q,res=700,pad=5); v=v[vm]; np.savez(c,v=v,f=fi,uv=uv,sig=sig); return v,fi,uv
def chain(P,pts,wid=1.):
    from an_dogs import chain_w; return chain_w(P,pts,wid)
def body_weights(v,R,s):
    W=np.zeros((len(v),R.n)); J=lambda n: R.wp[R.ix[n]]; p=prims(s); ks=list(p); DS=np.stack([X.union(v,p[k],.3) for k in ks],1); DS=np.where(DS>5,1.,DS); kk=s['nside']*.55; w=np.exp(-np.clip(DS-DS.min(1,keepdims=True),0,.3)/kk); w=np.where(w<.03,0,w); w/=w.sum(1,keepdims=True); i=ks.index
    z=v*[0,0,1]; zc=lambda n: J(n)*[0,0,1]; T=chain(z,[zc('pelvis')*0+[0,0,J('pelvis')[2]-.4*(J('pelvis')[2]-J('tail')[2])],(zc('pelvis')+zc('chest'))/2,zc('chest')+[0,0,1]],1.); T2=sm(J('pelvis')[2]-.2*(J('chest')[2]-J('pelvis')[2]),J('chest')[2],v[:,2]); W[:,R.ix['pelvis']]+=w[:,i('body')]*(1-T2); W[:,R.ix['chest']]+=w[:,i('body')]*T2; tb=sm(J('tail')[2]+.35*(J('pelvis')[2]-J('tail')[2]),J('tail')[2]-.01*0,v[:,2]); m=W[:,R.ix['pelvis']]*tb*.85; W[:,R.ix['pelvis']]-=m; W[:,R.ix['tail']]+=m
    T=chain(v,[J('neck1')-(J('neck2')-J('neck1'))*1.4,J('neck1'),J('neck2'),J('neck3'),J('head')],1.7); wb=w[:,i('body')]+w[:,i('neck')]; own=np.clip(1-T[:,0],0,1); k=wb/np.maximum(w[:,i('body')],1e-6)*(1-own)
    for n in('pelvis','chest','tail'): W[:,R.ix[n]]=np.where(w[:,i('body')]>1e-6,W[:,R.ix[n]]*k,wb*(1-own) if n=='chest' else 0)
    for a,n in enumerate(('neck1','neck2','neck3')): W[:,R.ix[n]]+=wb*T[:,a+1]
    W[:,R.ix['head']]+=w[:,i('head')]; 
    # lower mandible / pouch: below the gape line
    bz=J('beak'); tip=max(q[1][-1][2] if q[0]=='t' else 0 for q in s['bill']); ty=[q for q in s['bill'] if q[0]=='t']; up=np.array(ty[0][1]); yl=np.interp(v[:,2],up[:,2],up[:,1]-up[:,4]*.55); low=sm(0,-.0006*R.wp[R.ix['pelvis']][1]/.1*2,v[:,1]-yl)*sm(bz[2]-.002,bz[2]+.004,v[:,2]); b=w[:,i('bill')]; W[:,R.ix['beak']]+=b*low; W[:,R.ix['head']]+=b*(1-low)
    for sd in 'lr': T=chain(v,[J(f'thigh_{sd}'),J(f'shin_{sd}'),J(f'tarsus_{sd}')],1.); x=w[:,i(f'shin_{sd}')]; W[:,R.ix[f'thigh_{sd}']]+=x*T[:,0]; W[:,R.ix[f'shin_{sd}']]+=x*T[:,1]
    return W/W.sum(1,keepdims=True)
# ------------------------------------------------------------------ feathers
KIND=dict(primary=1,secondary=2,tertial=3,gpc=4,gsc=5,median=6,lesser=7,scap=8,under=9,tail=10,tcov=11,leg=20,web=21,eye=22)
def wing_feathers(s):
    """list of dicts in wing-plane coordinates for the LEFT wing: root (u,v), ang, L, W, asym, n0,n1 (height at root / tip), w {joint: weight}, kind, idx, lod (coarsest level that still has it)"""
    w=s['wing']; S,E,Wr,H=wing2d(w); O=[]; D=w['d']; NP,NS,NT=w['np'],w['ns'],w['nt']; pf=w.get('pfan',(86,13)); arm=w['arm']; tot=NT+NS
    lp=lambda A,B,g: A+(B-A)*g
    pw=lambda g: {'prim1':max(0,1-2*g),'prim2':1-abs(2*g-1),'prim3':max(0,2*g-1)}; sw=lambda g: {'sec2':1-g,'sec1':g}; hw=lambda g: {'scap':1-g,'sec2':g}
    pang=lambda g: pf[0]+(pf[1]-pf[0])*g**1.15; sang=lambda g: 96+(pf[0]+3-96)*g      # g: elbow 0 -> wrist 1
    P=np.interp(np.linspace(0,1,NP),np.linspace(0,1,len(w['primL'])),w['primL'])
    for i in range(NP):
        g=i/(NP-1); o=tot+i; k=1. if i<NP-w.get('finger',0) else .80; O.append(dict(kind='primary',idx=i,root=lp(Wr,H,g),ang=pang(g),L=P[i],W=w['pw']*(1.08-.22*g),asym=.62+.12*g,n0=-D*o,n1=-D*o-.010*P[i],w=pw(g),lod=3 if i%2 else 2,fin=i>=NP-w.get('finger',0),curve=-.03))
        O.append(dict(kind='gpc',idx=i,root=lp(Wr,H,g)-[0,.0],ang=pang(g)+1,L=P[i]*(.40 if i<NP-1 else .30),W=w['pw']*(1.0-.25*g),asym=.55,n0=arm[2]*.9-D*i*.4,n1=-D*o+D*1.2,w=pw(g),lod=1,curve=-.03))
    for i in range(NS):
        g=(i+.5)/NS; o=tot-1-(NT+NS-1-(NS-1-i))+0; o=NT+(i); o=NT+(NS-1-i)*0+i  # i counts from the elbow: inner ones on top
        L=w['secL']*(1.02-.05*g); O.append(dict(kind='secondary',idx=i,root=lp(E,Wr,g),ang=sang(g),L=L,W=w['sw'],asym=.55,n0=-D*o,n1=-D*o-.010*L,w=sw(g),lod=3 if i%2 else 2,curve=.02)); O.append(dict(kind='gsc',idx=i,root=lp(E,Wr,g)-[0,arm[1]*.5],ang=sang(g)+1,L=L*w['cov']+arm[1]*.5,W=w['sw']*.92,asym=.52,n0=arm[1]*1.05-D*i*.3,n1=-D*o+D*1.3,w=sw(g),lod=1,curve=.02))
    for i in range(NT):   # tertials along the humerus, longest at the elbow
        g=1-(i+.3)/NT*.92; L=w['terL']*(1-.16*i); O.append(dict(kind='tertial',idx=i,root=lp(S,E,g),ang=97+2*i,L=L,W=w['sw']*1.12,asym=.5,n0=D*(i+1),n1=D*(i+1)-.012*L,w=hw(g),lod=3 if i%2==0 else 2,curve=.02)); O.append(dict(kind='gsc',idx=NS+i,root=lp(S,E,g)-[0,arm[0]*.5],ang=97+2*i,L=L*.58,W=w['sw']*1.0,asym=.5,n0=arm[0]*1.05,n1=D*(i+2.5),w=hw(g),lod=1,curve=.02))
    nm=max(6,int(NS*.8))
    for i in range(nm): g=(i+.5)/nm; O.append(dict(kind='median',idx=i,root=lp(E,Wr,g)-[0,arm[1]*1.0],ang=sang(g)+2,L=w['secL']*w['cov']*.62+arm[1],W=w['secL']*.155,asym=.5,n0=arm[1]*1.25,n1=arm[1]*.45,w=sw(g),lod=1,curve=.02))
    for i in range(5): g=(i+.3)/5; O.append(dict(kind='median',idx=nm+i,root=lp(Wr,H,g)-[0,arm[2]*1.0],ang=pang(g)*.8+14,L=w['secL']*w['cov']*.50,W=w['secL']*.135,asym=.5,n0=arm[2]*1.3,n1=arm[2]*.4,w=pw(g),lod=1,curve=-.02))
    for i in range(4): g=1-(i+.3)/4*.9; O.append(dict(kind='median',idx=nm+5+i,root=lp(S,E,g)-[0,arm[0]],ang=98,L=w['secL']*w['cov']*.66,W=w['secL']*.165,asym=.5,n0=arm[0]*1.2,n1=arm[0]*.6,w=hw(g),lod=1,curve=0))
    # lesser coverts: three rows behind the leading edge shoulder - wrist - finger
    lead=lambda g: lp(S+[.0,-arm[0]*.9],Wr-[0,arm[1]*1.3],g/.62) if g<.62 else lp(Wr-[0,arm[1]*1.3],H-[0,arm[3]*.8],(g-.62)/.38); lw=lambda g: {'scap':1-g/.62,'sec1':g/.62} if g<.62 else pw((g-.62)/.38); mid=lambda g: lp(S,E,g/.45) if g<.45 else lp(E,Wr,(g-.45)/.55)
    for r in range(3):
        n=13-r; l0=w['secL']*(.215+.035*r)
        for i in range(n):
            g=(i+.5+.25*r)/n
            if g>1: continue
            a=lead(g); b=mid(min(1,g/.72)) if g<.72 else a; t=[0,.42,.80][r]; root=lp(a,b,t) if g<.72 else a+np.array([0,l0*.42*r]); wt=dict(lw(g)); O.append(dict(kind='lesser',idx=r*13+i,root=root,ang=92+(6 if g<.3 else 0)-(g>.62)*(g-.62)/.38*38,L=l0*(1-.25*(g>.8)),W=l0*.66*(1-.25*(g>.8)),asym=.5,n0=arm[1]*(1.0+.18*r) if g<.62 else arm[2]*(1.0+.15*r),n1=arm[1]*(1.25-.05*r) if g<.62 else arm[2]*1.1,w=wt,lod=1 if r!=1 else 0,curve=0,cup=.5 if r==0 else 0))
    # underside
    nu=8
    for i in range(nu): g=(i+.5)/nu; o=NT+g*NS; O.append(dict(kind='under',idx=i,root=lp(E,Wr,g)-[0,arm[1]*1.4],ang=sang(g),L=w['secL']*.62,W=w['l'][1]/nu*.95,asym=.5,n0=-arm[1]*1.1,n1=-D*o-D*2.5,w=sw(g),lod=1,curve=0,flip=1))
    for i in range(6): g=(i+.4)/6; o=tot+g*NP; O.append(dict(kind='under',idx=nu+i,root=lp(Wr,H,g)-[0,arm[2]*1.2],ang=pang(g)*.86+10,L=w['secL']*.52,W=w['l'][2]/6*1.05,asym=.5,n0=-arm[2]*1.1,n1=-D*o-D*2.5,w=pw(g),lod=1,curve=0,flip=1))
    for i in range(4): g=(i+.5)/4; O.append(dict(kind='under',idx=nu+6+i,root=lp(S,E,g)-[0,arm[0]*1.4],ang=96,L=w['secL']*.60,W=w['l'][0]/4*.8,asym=.5,n0=-arm[0]*1.05,n1=-D*NT-D*2,w=hw(g),lod=1,curve=0,flip=1))
    return O
SP={6:[0,.22,.48,.70,.85,.95,1.],5:[0,.28,.58,.80,.93,1.],3:[0,.48,.84,1.],2:[0,.72,1.],1:[0,1.]}
def strip(f,nL,nW,wmul=1.):
    """vertices in feather space: along s*L, lateral, height; returns (V (k,3) along/lat/height, st (k,2) normalised s and lateral -1..1, F)"""
    s=np.array(SP[nL]); L=f['L']; W=f['W']*wmul; base=sm(-.10,.16,s)*.62+.38; tp=.80 if f['kind'] in('primary','secondary','tertial','tail') else .55; x=np.clip((s-tp)/(1-tp),0,1); e=2.3 if f['kind']!='primary' else 1.7; tip=(1-x**e)**(1/e); tip=np.maximum(tip,.16 if nL>2 else .55); wd=base*tip
    if f.get('fin'): wd=wd*(1-.34*sm(.36,.52,s))
    a=f['asym']; wl,wr=W*(1-a)*2*.5*1.,W*a; T=np.array([-1.,0,1.]) if nW==2 else np.array([-1.,1.]); V=[];U=[]
    for i,q in enumerate(s):
        for t in T:
            h=(wl if t<0 else wr)*wd[i]; lat=t*h; hh=(1-abs(t))*.07*W*wd[i]-abs(t)*.05*W*wd[i]; V.append((q*L,lat+f.get('curve',0)*L*q*q,hh+(-.05*L*(1-q)**3 if f.get('cup') else 0))); U.append((q,t*(wd[i] if True else 1)))
    n=len(T); F=[]
    for i in range(len(s)-1):
        for j in range(n-1): A,B,C,D_=i*n+j,i*n+j+1,(i+1)*n+j,(i+1)*n+j+1; F+=[(A,B,D_),(A,D_,C)]
    return np.array(V),np.array(U),np.array(F)
def place(f,V):
    """feather space -> wing plane 3-D offsets (u,v,n)"""
    a=np.radians(f['ang']); d=np.array([np.cos(a),np.sin(a)]); q=np.array([-np.sin(a),np.cos(a)])   # lateral + = towards the body (inner vane)
    s=V[:,0]/f['L']; uv=f['root']+V[:,0:1]*d+V[:,1:2]*q; n=f['n0']+(f['n1']-f['n0'])*s**.8+V[:,2]*(-1 if f.get('flip') else 1); return uv,n
_SY={}
def skin_y(s,x,z,sg):
    """height of the body surface above / below the axis at (x,z)"""
    k=(id(s),round(x,5),round(z,5),sg)
    if k not in _SY:
        y0=np.interp(-z,[-q[1] for q in s['body']][::-1],[q[0] for q in s['body']][::-1]); A=prims(s)['body']; r=max(q[3] for q in s['body'])*1.2; Y=np.linspace(0,r,240); P=np.stack([np.full(240,x),y0+sg*Y,np.full(240,z)],1); d=X.union(P,A,.05); j=np.nonzero(d<0)[0]; _SY[k]=float(y0+sg*(Y[j[-1]] if len(j) else 0))
    return _SY[k]
def tail_feathers(s):
    t=s['tail']; n=t['n']//2; O=[]; J=np.array(s['wp']['tail'])
    for i in range(n): g=i/(n-1); O.append(dict(kind='tail',idx=i,L=t['L']*(1-t['wedge']*g),W=t['W'],asym=.5+.2*g,ang=t['fan']*g,lat=t['W']*(.10+.26*g),n0=-s['wing']['d']*1.4*i,w={'tail':1-g,'tail_l':g},lod=3 if i%2==0 else 2,curve=.0))
    D=s['wing']['d']; L=t['L']; zt=J[2]
    for r in range(3):
        for i in range(3): fw=L*(.10+.15*r); lat=t['W']*(.08+(.24+.05*r)*i); up=skin_y(s,lat,zt+fw,1)-J[1]-L*.035; O.append(dict(kind='tcov',idx=r*3+i,L=L*(.56-.05*r),W=t['W']*1.02,asym=.5,ang=1.2*i,lat=lat,fwd=fw,n0=up,drop=up-D*(3+3*r),w={'tail':1-.32*r,'pelvis':.32*r},lod=2 if r==0 else 1,curve=0))
    for r in range(2):
        for i in range(3): fw=L*(.12+.20*r); lat=t['W']*(.08+(.24+.05*r)*i); dn=skin_y(s,lat,zt+fw,-1)-J[1]+L*.035; O.append(dict(kind='tcov',idx=9+r*3+i,L=L*(.60-.06*r),W=t['W']*1.02,asym=.5,ang=1.2*i,lat=lat,fwd=fw,n0=dn,drop=dn+D*(9+3*r),w={'tail':1-.35*r,'pelvis':.35*r},lod=1,curve=0,flip=1))
    return O
def tail_place(s,f,V):
    J=np.array([0,s['tail']['y'],s['wp']['tail'][2]]); a=np.radians(f['ang']); x=f['lat']+V[:,0]*np.sin(a)+V[:,1]*np.cos(a); z=J[2]+f.get('fwd',0)-V[:,0]*np.cos(a)+V[:,1]*np.sin(a); q=V[:,0]/f['L']; y=J[1]+f['n0']-f.get('drop',0)*q+V[:,2]*(-1 if f.get('flip') else 1)-.02*f['L']*q*q; return np.stack([x,y,z],1)
# ------------------------------------------------------------------ explicit small parts
def tube(pts,rad,sides=7,cap=True):
    pts=np.asarray(pts,float); d=nz(np.gradient(pts,axis=0)); up=np.array([0,1.,0]) if abs(d[:,1]).mean()<.8 else np.array([0,0,1.]); V=[];U=[];F=[]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; L/=L[-1]
    for i,(p,dd) in enumerate(zip(pts,d)):
        x=nz(np.cross(up,dd)); y=np.cross(dd,x); r=rad[i] if np.ndim(rad[i]) else (rad[i],rad[i])
        for j in range(sides+1): t=2*np.pi*j/sides; V.append(p+x*np.cos(t)*r[0]+y*np.sin(t)*r[1]); U.append((L[i],j/sides*2-1))
    n=sides+1
    for i in range(len(pts)-1):
        for j in range(sides): a,b,c,e=i*n+j,i*n+j+1,(i+1)*n+j,(i+1)*n+j+1; F+=[(a,b,e),(a,e,c)]
    if cap: V.append(pts[-1]+d[-1]*np.max(rad[-1])*.6); U.append((1,0)); k=len(V)-1; b=(len(pts)-1)*n; F+=[(b+j,b+j+1,k) for j in range(sides)]
    return np.array(V),np.array(U),np.array(F)
def leg_parts(s,lod):
    """tarsus, toes, claws, webs of the LEFT foot -> list (V,U,F,joint weights fn,kind,L)"""
    l=s['leg']; r=l['r']; A=np.array(s['wp']['tarsus_l']); B=np.array(s['wp']['toes_l']); O=[]; sd={0:7,1:5,2:4,3:3}[lod]; ns=5 if lod==0 else 3 if lod<3 else 2; T=np.linspace(-.10,1.0,ns); P=A+(B-A)*T[:,None]; rad=r*(1+.30*np.exp(-((T-.02)/.16)**2)+.22*np.exp(-((T-1)/.15)**2)); V,U,F=tube(P,[(a*.92,a*1.08) for a in rad],sd); O.append((V,U,F,'tarsus',20)); tips=[]
    if lod==3: l=dict(l,toes=l['toes'][:3],web=min(l['web'],1))
    for i,L in enumerate(l['toes']):
        yaw=np.radians((l['spread'],2,-l['spread'],180-12)[i]); d=np.array([np.sin(yaw),0,np.cos(yaw)]); q=np.linspace(0,1,4 if lod==0 else 3 if lod==1 else 2); y0=B[1]; ground=r*.72; P=np.stack([B[0]+d[0]*L*q,np.where(q<.05,y0,ground+(y0-ground)*(1-q)**2.2),B[2]+d[2]*L*q],1); rad=r*(.95-.32*q); V,U,F=tube(P,rad,max(3,sd-1)); O.append((V,U,F,'toes',20)); tips.append(P[-1])
        if lod<2: P2=np.stack([P[-1],P[-1]+d*l['claw']*.55+[0,-ground*.15,0],P[-1]+d*l['claw']+[0,-ground*.75,0]]); V,U,F=tube(P2,[r*.50,r*.34,r*.10],max(3,sd-2)); O.append((V,U*[0,1]+[.98,0],F,'toes',20))
    if l['web']:
        ed=[(0,1),(1,2)]+([(2,3)] if l['web']==2 else []); c=B+[0,-B[1]*.45,0]
        for a,b in ed:
            n=3 if lod<2 else 1; V=[c];U=[(0,0)];F=[]
            for k in range(n+1):
                g=k/n; e=tips[a]*(1-g)+tips[b]*g; e=c+(e-c)*(1-.20*np.sin(np.pi*g)); e[1]=r*.55; V.append(e); U.append((1,g*2-1))
            F=[(0,k+1,k+2) for k in range(n)]; O.append((np.array(V),np.array(U),np.array(F),'toes',21))
    return O
def eye_part(s,lod):
    ex,ey,ez,r=s['eye']; n={0:12,1:8,2:6,3:4}[lod]; m={0:4,1:2,2:1,3:1}[lod]; f=nz(np.array([1.,.10,.34])); u=nz(np.array([0,1.,0])-f*f[1]); x=np.cross(u,f); V=[np.array([ex,ey,ez])*1.+f*r*.42];U=[(0,0)];F=[]; c=np.array([ex,ey,ez])-f*r*.58
    for i in range(1,m+1):
        th=np.radians(62)*i/m
        for j in range(n): t=2*np.pi*j/n; V.append(c+r*(f*np.cos(th)+(x*np.cos(t)+u*np.sin(t))*np.sin(th))); U.append((i/m,t/np.pi-1))
    for j in range(n): F.append((0,1+j,1+(j+1)%n))
    for i in range(1,m):
        for j in range(n): a,b,q,e=1+(i-1)*n+j,1+(i-1)*n+(j+1)%n,1+i*n+j,1+i*n+(j+1)%n; F+=[(a,q,e),(a,e,b)]
    return np.array(V),np.array(U),np.array(F)
# ------------------------------------------------------------------ texture atlas
class Atlas:
    """body in the lower left square of side B, feathers / feet in the L-shaped rest (shelf packing, unit = texture)"""
    def __init__(s,sizes,S,B=.60):
        s.S=S; s.B=B; o=sorted(sizes,key=lambda k: -sizes[k][1]); lo,hi=0.,60000.
        for _ in range(26):
            m=(lo+hi)/2; r=s.pack(o,sizes,m)
            if r: lo=m; s.r=r
            else: hi=m
        s.ppm=lo
    def pack(s,o,sz,m):
        S=s.S; pad=3; R={}; reg=[[int(S*s.B)+2,0,S,S],[0,int(S*s.B)+2,int(S*s.B),S]]; k=0; x,y,X1,Y1=reg[0]; X0=x; h=0
        for n in o:
            w,l=int(np.ceil(sz[n][0]*m))+pad,int(np.ceil(sz[n][1]*m))+pad
            if w<6: w=6
            while True:
                if x+w>X1: x=X0; y+=h; h=0
                if y+l>Y1:
                    k+=1
                    if k>=len(reg): return None
                    x,y,X1,Y1=reg[k]; X0=x; h=0; continue
                break
            R[n]=(x+1.5,y+1.5,w-pad,l-pad); x+=w; h=max(h,l)
        return R
def key_of(f):
    k=f['kind']; i=f['idx']
    if k=='lesser': i=i%9
    if k=='under': i=i%7
    if k=='median': i=i%9
    if k=='tcov': i=(i//9)*3+i%3
    return (k,i)
def assemble(name,R,lod,at=None):
    """all explicit parts of one LOD as a Mesh (both sides); at = Atlas"""
    s=SPECS[name]; w=s['wing']; ms=[]; WF=wing_feathers(s); TF=tail_feathers(s); S=at.S; seg={0:{'big':(6,2),'mid':(3,2),'low':(3,1)},1:{'big':(3,1),'mid':(2,1),'low':(1,1)},2:{'big':(2,1),'mid':(1,1),'low':(1,1)},3:{'big':(1,1),'mid':(1,1),'low':(1,1)}}[lod]
    def add(V,U,F,W,kind,idx,L,Wd,rect,fid,sides=(1,-1)):
        x,y,rw,rh=rect; uv=np.stack([(x+(U[:,1]*.5+.5)*rw)/S,(y+U[:,0]*rh)/S],1)
        for sx in sides:
            P=V*[sx,1,1]; Ws=np.zeros((len(V),R.n))
            for j,v in W.items(): jj=j if j in R.ix else j+('_l' if sx>0 else '_r'); jj=jj if sx>0 else jj.replace('_l','_r') if jj.endswith('_l') else jj; Ws[:,R.ix[jj]]+=v
            ms.append(AM.Mesh(P,F if sx>0 else F[:,::-1],uv,Ws,X=dict(st=U,kind=np.full(len(V),float(kind)),idx=np.full(len(V),float(idx)),L=np.full(len(V),L),Wd=np.full(len(V),Wd),P0=P.copy(),fid=np.full(len(V),float(fid)))))
    fid=0
    for f in WF:
        fid+=1
        if f['lod']<lod: continue
        big=f['kind'] in('primary','secondary','tertial'); mul=1.
        if lod==2 and big: mul=1.35
        if lod==3: mul=2.0
        nL,nW=seg['big' if big else 'low' if f['kind']=='under' or f['kind']=='lesser' and lod>0 else 'mid']; V,U,F=strip(f,nL,nW,mul); U=U/[1,max(1,mul*0+1)]; uv,n=place(f,V); add(to3(w,uv,n),U,F,f['w'],KIND[f['kind']],f['idx'],f['L'],f['W'],at.r[key_of(f)],fid)
    for f in TF:
        fid+=1
        if f['lod']<lod: continue
        nL,nW=seg['big' if f['kind']=='tail' else 'mid']; V,U,F=strip(f,nL,nW,1 if lod<2 else 1.4 if lod==2 else 2.); add(tail_place(s,f,V),U,F,f['w'],KIND[f['kind']],f['idx'],f['L'],f['W'],at.r[key_of(f)],fid)
    # the arm: flattened tube inside the leading edge
    if lod<2:
        S2,E,Wr,H=wing2d(w); a=w['arm']; pts=[S2+[-a[0],0],S2+(E-S2)*.5,E,E+(Wr-E)*.5,Wr,Wr+(H-Wr)*.5,H]; ra=[a[0],a[0],(a[0]+a[1])/2,a[1],(a[1]+a[2])/2,a[2],a[3]]; J=['humerus','humerus','ulna','ulna','hand','hand','hand']; pt=to3(w,np.array(pts)); V,U,F=tube(pt,[(r*1.15,r*.80) for r in ra],7 if lod==0 else 4); n=8 if lod==0 else 5; fid+=1
        for sx in(1,-1):
            W=np.zeros((len(V),R.n)); sd='_l' if sx>0 else '_r'
            for i in range(len(V)):
                k=min(i//n,6); W[i,R.ix[J[k]+sd]]+=.5; W[i,R.ix[J[max(k-1,0)]+sd]]+=.5 if k in(2,4) else 0; 
            W/=W.sum(1,keepdims=True); x,y,rw,rh=at.r[('arm',0)]; uv=np.stack([(x+(U[:,1]*.5+.5)*rw)/S,(y+U[:,0]*rh)/S],1); ms.append(AM.Mesh(V*[sx,1,1],F if sx>0 else F[:,::-1],uv,W,X=dict(st=U,kind=np.full(len(V),7.),idx=np.full(len(V),50.),L=np.full(len(V),.03),Wd=np.full(len(V),.01),P0=V*[sx,1,1],fid=np.full(len(V),float(fid)))))
    for V,U,F,jn,kd in leg_parts(s,lod): fid+=1; add(V,U,F,{jn:1.},kd,0,1.,1.,at.r[('leg',0) if kd==20 else ('web',0)],fid)
    V,U,F=eye_part(s,lod); fid+=1; r,t=U[:,0],U[:,1]*np.pi; x,y,rw,rh=at.r[('eye',0)]; uv=np.stack([(x+(.5+.5*r*np.cos(t))*rw)/S,(y+(.5-.5*r*np.sin(t))*rh)/S],1)
    for sx in(1,-1):
        W=np.zeros((len(V),R.n)); W[:,R.ix['head']]=1; ms.append(AM.Mesh(V*[sx,1,1],F if sx>0 else F[:,::-1],uv,W,X=dict(st=np.stack([r,t],1),kind=np.full(len(V),22.),idx=np.zeros(len(V)),L=np.ones(len(V)),Wd=np.ones(len(V)),P0=V*[sx,1,1],fid=np.full(len(V),float(fid)))))
    for m in ms:
        m.normals(); k=int(m.X['kind'][0]) if len(m.X['kind']) else 0
        if k in(4,5,6,7,8,9): m.N=nz(m.N*.42+np.array([0,1. if k!=9 else -1.,0])*.58)   # small feathers shade with the wing, not as separate cards
        elif k in(10,11): m.N=nz(m.N*.55+np.array([0,.45,0])*np.sign(m.N[:,1:2]+1e-9))
    return AM.merge(ms)
def atlas(s,S=1024):
    sz={}
    for f in wing_feathers(s)+tail_feathers(s):
        k=key_of(f); a=sz.get(k,(0,0)); q=.62 if f['kind'] in('under',) else 1.; sz[k]=(max(a[0],f['W']*2*max(f['asym'],1-f['asym'])*q*1.0),max(a[1],f['L']*q))
    l=s['leg']; L=np.linalg.norm(np.array(s['wp']['tarsus_l'])-s['wp']['toes_l']); r=s['eye'][3]; sz[('leg',0)]=(l['r']*7,L*1.1); sz[('web',0)]=(max(l['toes'])*.5,max(l['toes'])*.5) if l['web'] else (.002,.002); sz[('eye',0)]=(r*4.2,r*4.2); sz[('arm',0)]=(s['wing']['arm'][0]*3,s['wing']['secL']*.7); return Atlas(sz,S)

# ------------------------------------------------------------------ painting
@nb.njit(parallel=True,fastmath=True,cache=True)
def _tiles(P,D,N,Z,seed,out):
    """roof-tile feathers: for every point the feather with the most upstream root that covers it (it lies on top) -> id hash, s along (0 root .. 1 tip), t across (-1..1), distance below the edge of the next one"""
    for i in nb.prange(len(P)):
        z=Z[i]; px,py,pz=P[i,0]/z,P[i,1]/z,P[i,2]/z; ix,iy,iz=int(np.floor(px)),int(np.floor(py)),int(np.floor(pz)); dx,dy,dz=D[i]; nx,ny,nz_=N[i]; sx=dy*nz_-dz*ny; sy=dz*nx-dx*nz_; sz=dx*ny-dy*nx; best=-1e9; b=(0.,0.,0.); c2=0.
        for a in range(-2,3):
            for q in range(-2,3):
                for c in range(-2,3):
                    X_,Y_,Z_=ix+a,iy+q,iz+c; h=(X_*374761393+Y_*668265263+Z_*1274126177+seed*1103515245)&0xffffffff; h=((h^(h>>13))*1274126177)&0xffffffff; h=h^(h>>16); r1=(h&0x3ff)/1023.; h=(h*1103515245+12345)&0xffffffff; r2=((h>>8)&0x3ff)/1023.; h=(h*1103515245+12345)&0xffffffff; r3=((h>>8)&0x3ff)/1023.
                    ex=px-(X_+r1); ey=py-(Y_+r2); ez=pz-(Z_+r3); m=ex*nx+ey*ny+ez*nz_
                    if abs(m)>.62: continue
                    al=ex*dx+ey*dy+ez*dz; la=(ex*sx+ey*sy+ez*sz)/.78; v=al/1.35
                    if v<-1.2 or v>1.: continue
                    w=la*la+(v*v if v>0 else v*v*.35)
                    if w>1.: continue
                    if al>best:
                        best=al; b=(((h>>4)&0xffff)/65535.,(v+1)*.5,la); c2=1-w
        out[i,0]=b[0]; out[i,1]=b[1]; out[i,2]=b[2]; out[i,3]=c2
def tiles(P,D,N,Z,seed=1): o=np.zeros((len(P),4)); _tiles(np.ascontiguousarray(P,float),np.ascontiguousarray(D,float),np.ascontiguousarray(N,float),np.broadcast_to(np.asarray(Z,float),(len(P),)).copy(),seed,o); return o
ex=lambda a: a[...,None]
def mix(a,b,t): return a*(1-ex(np.clip(t,0,1)))+b*ex(np.clip(t,0,1))
def body_dirs(R):
    D=np.tile([0,-.18,-1.],(R.n,1)); J=lambda n: R.wp[R.ix[n]]
    for a,b in(('neck1','neck2'),('neck2','neck3'),('neck3','head')): D[R.ix[a]]=J(a)-J(b)+[0,0,-.002]
    D[R.ix['head']]=[0,.10,-1]; D[R.ix['beak']]=[0,-.1,-1]
    for s in 'lr': D[R.ix[f'thigh_{s}']]=[0,-1,-.6]; D[R.ix[f'shin_{s}']]=[0,-1,-.35]
    return nz(D)
def base_body(name,R):
    s=SPECS[name]; v,t,uv=sculpt(name); at=atlas(s); n=len(v); P=np.concatenate([v,v*[-1,1,1]]); F=np.concatenate([t,t[:,::-1]+n]); U=np.concatenate([uv,uv])*at.B; m=AM.Mesh(P,F,U,body_weights(P,R,s)); m.normals(); f=field(s); h=s['h']*.7; g=nz(np.stack([f(P+h*e)-f(P-h*e) for e in np.eye(3)],1)); ok=(g*m.N).sum(1)>.3; m.N=np.where(ok[:,None],nz(g*.8+m.N*.4),m.N); m.N[np.abs(P[:,0])<1e-9,0]=0; m.N=nz(m.N); k=len(P); m.X=dict(P0=P.copy(),comb=AM.comb_from_joints(m.W,m.N,body_dirs(R)),st=np.zeros((k,2)),kind=np.zeros(k),idx=np.zeros(k),L=np.zeros(k),Wd=np.zeros(k),fid=np.zeros(k)); return m,at
def texels(name,R,S=1024):
    s=SPECS[name]; m,at=base_body(name,R); h=len(m.F)//2; m.F=m.F[:h]; e=assemble(name,R,0,at); e.X['comb']=np.tile([0,0,-1.],(len(e.P),1)); a=AM.merge([m,e]); f={}
    tid,bw=K.rast(a.U[a.F],S); f['cov']=c=tid>=0; I=lambda x: K.interp(tid,bw,x[a.F])[c]
    f['p']=I(a.X['P0']); f['n']=nz(I(a.N)+1e-9); f['d']=nz(I(a.X['comb'])+1e-9); f['st']=I(a.X['st']); near=a.X['fid'][a.F][tid[c],0]; f['fid']=near; g=lambda k: a.X[k][a.F][tid[c],0]; f['kind']=g('kind').astype(int); f['idx']=g('idx').astype(int); f['L']=g('L'); f['Wd']=g('Wd'); f['w']=I(a.W); f['tid']=tid; f['m']=m; f['S']=S; return f
class Pen:
    """common shading terms of every coat"""
    def __init__(s,name,R,f):
        s.R=R; s.f=f; s.s=SPECS[name]; k=f['kind']; s.body=k==0; s.fe=(k>0)&(k<20); s.k=k; n=len(k); s.n=n; p=f['p']; s.x,s.y,s.z=np.abs(p[:,0]),p[:,1],p[:,2]; w=lambda *j: sum(f['w'][:,R.ix[a]] for a in j); s.w=w
        s.head=w('head','beak')*s.body; s.neck=w('neck1','neck2','neck3')*s.body; s.shin=w('shin_l','shin_r','thigh_l','thigh_r')*s.body; s.up=f['n'][:,1]; sz=np.array(s.s['tile']); T=sz[0]+(sz[1]-sz[0])*np.clip(s.neck*.8+(1-s.head-s.neck),0,1)+(sz[2]-sz[1])*np.clip(1-s.head-s.neck-s.shin,0,1)*sm(-.2,.6,s.up); s.T=T; b=s.body; o=np.zeros((n,4)); 
        if b.any(): o[b]=tiles(p[b]*[1,1,1],f['d'][b],f['n'][b],T[b],3)
        s.t=o; bz=s.s['billz']; s.bill=b&(w('beak','head')>.5)&(p[:,2]>bz-.002); s.billk=sm(bz-.0012*sz[0]/.005,bz+.0012*sz[0]/.005,p[:,2])*b*(w('beak','head')>.4)
        # feathers: s along, t across, metres
        s.fs=f['st'][:,0]; s.ft=f['st'][:,1]; s.al=s.fs*f['L']; s.la=s.ft*f['Wd']*.5; r=lambda q: AM._h(f['fid'].astype(np.int64),np.full(n,7),np.full(n,q),q); s.rid=r(1); s.rid2=r(5)
        bc=(s.al-np.abs(s.la)*1.25); u=sz[0]*.16; s.barb=(AM.vnoise(np.stack([bc/u,f['fid']*7.3,(s.la>0)*5.+0*bc],1),3)-.5)*2; s.barb2=(AM.vnoise(np.stack([bc/(u*5),f['fid']*3.1,(s.la>0)*5.+s.la/(u*20)],1),9)-.5)*2; s.rach=np.exp(-(s.la/(f['Wd']*.022+1e-6))**2)*(1-.55*s.fs); s.edge=sm(.72,1.,np.maximum(np.abs(s.ft)/np.maximum(.25,1-.0*s.fs),sm(.86,1.,s.fs)))
        q=p*1.; s.N=lambda fr,oc=3,sd=0: AM.fbm(q,fr,oc,sd); st=np.zeros(n); st[b]=np.clip(AM.strands(p[b],f['d'][b],sz[0]*.13,sz[0]*1.6,11,7)*.5,-1.3,1.3); s.st=st
        s.rim=np.where(b,sm(.34,.02,o[:,3])*sm(.45,.75,o[:,1]),0.); s.tile=np.where(b,(.93+.07*sm(.35,.80,o[:,1]))*(1-.09*s.rim),1.); s.tid=o[:,0]
    def col(s,h): return np.tile(L3(h),(s.n,1))
    def light(s,c,a=1.):
        """feather structure on top of the pattern colour"""
        m=np.where(s.body,s.tile*(1+.10*s.st)*(1+.10*(s.tid-.5)),(1+.10*s.barb+.07*s.barb2)*(1+.10*(s.rid-.5))*(1-.10*s.edge)*(1-.22*sm(.42,.0,s.fs)*(s.k<10)))
        bare=(s.billk>.5)|(s.k>=20); return c*ex(np.where(bare,1.,1+(m-1)*a))
def eye_legs(P,c,iris,leg,ring=None,claw='#211d1b',pupil=.56,legr=.55):
    f=P.f; r=f['st'][:,0]; e=P.k==22; q=np.where((r<pupil)[:,None],L3('#050505'),L3(iris)*ex(.75+.5*sm(pupil,.95,r))); q=np.where((r>.90)[:,None],L3(ring or '#171412'),q); c=np.where(e[:,None],q,c); l=(P.k==20)|(P.k==21); s,t=f['st'][:,0],f['st'][:,1]; sc=.86+.14*np.abs(np.sin(s*34*np.pi))**.5; sc=sc*(1-.18*sm(.3,.9,np.abs(t))); lc=L3(leg)*ex(sc*(.88+.24*P.N(400,2,5))); lc=np.where((s>.972)[:,None]&(P.k==20)[:,None],L3(claw),lc); lc=np.where((P.k==21)[:,None],L3(leg)*ex(.72+.2*P.N(300,2,6)),lc); return np.where(l[:,None],lc,c)
def rough_of(P,base=.76):
    r=np.where(P.body,base+.05*P.st,np.where((P.k>=4)&(P.k<=9),base+.06,base-.02)+.05*P.barb); r=np.where(P.billk>.5,.38,r); r=np.where(P.k==22,.05,r); r=np.where((P.k==20)|(P.k==21),.58,r); return r
def bar(P,a,b,soft=.03): return sm(a-soft,a+soft,P.fs)*(1-sm(b-soft,b+soft,P.fs))
def coat(name,c0,P):
    """linear albedo per texel, plus metalness-free sheen handled in the colour"""
    f=P.f; k,i=P.k,f['idx']; s=P.s; col=P.col; hd,nk=P.head,P.neck; y,z,x=P.y,P.z,P.x; w1=P.N(30/ (s['tile'][2]*28),3,3); w2=P.N(90/(s['tile'][2]*28),3,11); K_=KIND; is_=lambda *n: np.isin(k,[K_[a] for a in n]); flight=is_('primary','secondary','tertial'); cov=is_('gsc','gpc','median','lesser'); tail=k==10
    rump=P.body*sm(s['wp']['pelvis'][2]+.02*s['tile'][2]/.012,s['wp']['pelvis'][2]-.045*s['tile'][2]/.012,z)*sm(.1,.7,P.up); belly=P.body*sm(.0,-.6,P.up)*(1-hd)*(1-nk)
    if name=='pigeon':
        irid=P.body*sm(.05,.80,nk)*(1-sm(.55,.95,hd)); g=np.clip(.5+.9*(P.up*.35+(y-.135)/.05*.5)+.35*(w2-.5),0,1); sheen=mix(col('#5d5168'),col('#35604f'),sm(.30,.75,g))
        base=dict(azul=('#7d848e','#a3a9b1','#4b5059','#5f666f'),oscura=('#3b3f46','#4a4e55','#26282c','#33363c'),blanca=('#e4e1da','#ebe8e1','#dedad2','#e2ded6'),rojiza=('#8f6a60','#cbbcb1','#a08a80','#7a4f46'))[c0]
        c=mix(col(base[0]),col(base[3]),np.clip(hd+nk*.6,0,1)); c=mix(c,sheen*(1.15 if c0!='rojiza' else 1.2),irid*(.74 if c0 in('azul','oscura') else .10 if c0=='blanca' else .38)); c=np.where(P.fe[:,None],col(base[1]),c)
        dark={'azul':'#25262a','oscura':'#1c1d20','blanca':'#d8d3c9','rojiza':'#7d4a3d'}[c0]
        prim=is_('primary'); c=np.where(prim[:,None],mix(col(base[1]),col(base[2]),sm(.18,.55,P.fs)+.25*(P.ft<0)),c)
        if c0 in('azul','rojiza'):
            b=np.zeros(P.n); b=np.where(is_('secondary'),bar(P,.66,.86),b); b=np.where(is_('gsc')&(i<12),bar(P,.62,.90),b); b=np.where(is_('tertial'),bar(P,.55,.82)*(i<3),b); c=mix(c,col(dark),b*.96); c=mix(c,col(base[2]),is_('secondary')*sm(.88,.98,P.fs)*.4)
            if c0=='azul': c=mix(c,col('#dcdcda'),rump*sm(.35,.6,w2+.3)*.85)
        if c0=='oscura': ck=cov*(P.N(1,1,1)*0+1)*sm(.25,.6,np.abs(P.ft)+(.9-P.fs)*.4); c=mix(c,col('#8d9197'),is_('gsc','median','lesser')*sm(.80,.60,np.abs(P.ft)*1.1+np.abs(P.fs-.82)*2.2)*(P.rid>.25)*.9); c=mix(c,col('#15161a'),flight*sm(.55,.9,P.fs)*.6)
        if c0=='blanca': sp=sm(.62,.66,P.N(45,2,77))*(P.body*(hd+nk*.6)); c=mix(c,col('#6d6f75'),sp*.8); c=mix(c,col('#7a7b80'),(flight|cov)*(P.rid>.90)*.75)
        if c0!='blanca': c=np.where(tail[:,None],mix(col(base[0]),col(dark),bar(P,.74,.92,.04)),c); c=mix(c,col('#d8d8d6'),tail*(i==5)*(P.ft>0)*.6)
        else: c=np.where(tail[:,None],col(base[1]),c)
        c=np.where(is_('under')[:,None],col('#d3d5d7' if c0!='oscura' else '#6a6d73'),c); c=P.light(c); bl=mix(col('#38332f'),col('#d8d2c8'),sm(.1275,.1245,z)*sm(.1905,.1920,y)) if c0!='blanca' else mix(col('#b98f86'),col('#e6ded6'),sm(.1275,.1245,z)*sm(.1905,.1920,y)); c=mix(c,bl,P.billk); return eye_legs(P,c,'#c4511f' if c0!='blanca' else '#5a2a1a','#b2473d',ring='#77706d')
    if name=='sparrow':
        male=c0=='macho'; ref=L3('#5a4330'); buff=col('#a28d72'); under=col('#b8ab98'); back=col('#8a6a48'); c=mix(under,back,sm(-.05,.35,P.up)*(1-hd)); stripe=sm(.45,.62,.5+.5*np.sin(x*2*np.pi/.0042)+.25*(w2-.5))*sm(.35,.7,P.up)*(1-hd)*(z<.024)*(z>-.026); c=mix(c,col('#2c211a'),stripe*.85)
        hh=P.body*np.clip(hd+.6*nk,0,1); ang=np.arctan2(y-.0757,z-.0405); 
        if male: crown=sm(.0800,.0815,y); c=mix(c,col('#777570'),hh*crown); eyeb=hh*sm(.0030,.0014,np.abs(y-.0790+.10*(.0470-z)))*sm(.0490,.0460,z); c=mix(c,col('#6a3a20'),np.maximum(eyeb,hh*sm(.0385,.0350,z)*sm(.0700,.0740,y))); ck=hh*sm(.0778,.0764,y)*sm(.0455,.0420,z)*(x>.004); c=mix(c,col('#c9c4ba'),ck); bib=P.body*sm(.0745,.0728,y+.0*z)*sm(.0535,.0600,y+.0025*(w2-.5)*2)*sm(.0066,.0040,x+.0012*(w2-.5)*2)*sm(.0200,.0270,z)*sm(-.1,.25,f['n'][:,2]); bib=np.maximum(bib,hh*sm(.0024,.0012,np.hypot(z-.0500,(y-.0768)*1.1))); c=mix(c,col('#1d1a18'),bib)
        else: c=mix(c,col('#8f7a60'),hh); c=mix(c,col('#c6b38f'),hh*sm(.0016,.0008,np.abs(y-.0800))*sm(.0462,.0440,z)); c=mix(c,col('#6f5b45'),hh*sm(.0014,.0008,np.abs(y-.0783))*sm(.0462,.0440,z)); c=mix(c,col('#b5a78f'),hh*sm(.0762,.0745,y))
        fc=col('#4a3a2c'); edge=col('#a3825c' if male else '#a08a6a'); m_=sm(.35,.85,np.abs(P.ft)+sm(.80,1.,P.fs)*.7); g=mix(fc,edge,m_*.85); c=np.where(P.fe[:,None],g,c); c=np.where(is_('lesser')[:,None],col('#7c4526' if male else '#7f684c'),c); c=mix(c,col('#e2ddd2'),is_('median')*sm(.72,.85,P.fs)*(.95 if male else .6)); c=mix(c,col('#c9b596'),is_('gsc')*sm(.86,.95,P.fs)*.7); c=np.where(is_('under')[:,None],col('#b9ac9a'),c); c=np.where(tail[:,None],mix(col('#45382d'),col('#8c745a'),sm(.6,1.,np.abs(P.ft))*.7),c); c=P.light(c,1.1); return eye_legs(P,mix(c,col('#2b2724' if male else '#a08a6c'),P.billk),'#2a1a10','#b98c78',pupil=.80)
    if name=='gull':
        juv=c0=='juvenil'; wh=col('#e9e8e4'); bk=col({'peruana':'#2a2b2e','dominicana':'#26282c','juvenil':'#7a6654'}[c0]); mantle=P.body*sm(.28,.55,P.up+.10*(w2-.5))*sm(.115,.095,z)*(1-hd)*sm(-.165,-.145,z)*(1-sm(.255,.275,y)); c=mix(wh,bk,mantle)
        if juv: mot=sm(.55,.85,P.t[:,1]+.45*(P.tid-.5)); c=mix(col('#cfc5b6'),col('#6f5d4c'),np.clip(mantle*.9+.45*mot*(1-hd)+.25*nk+.18*hd,0,1)); c=mix(c,col('#ddd4c4'),mantle*P.rim*.75)
        g=np.where((flight|cov)[:,None],bk,wh)
        if not juv: tr=is_('secondary','tertial')*sm(.86,.90,P.fs)+is_('primary')*sm(.95,.965,P.fs)*(i<8); g=mix(g,wh,tr); g=mix(g,wh,is_('primary')*(i>=8)*bar(P,.80,.90,.02)*(c0=='dominicana')); g=mix(g,col('#121315'),is_('primary')*sm(.30,.6,P.fs)*(1-tr)*.7)
        else: g=mix(col('#6d5a49'),col('#d3c7b4'),(cov|is_('tertial'))*sm(.62,.95,np.maximum(np.abs(P.ft)*.9,P.fs))*.9); g=mix(g,col('#2f2721'),is_('primary','secondary')*sm(.1,.5,P.fs))
        g=np.where(is_('under')[:,None],wh*(.98 if not juv else .70),g); tb={'peruana':bar(P,.52,.93,.03),'dominicana':0*P.fs,'juvenil':sm(.45,.7,P.fs)}[c0]; g=np.where((tail|(k==11))[:,None],mix(wh,col('#1c1b1c' if not juv else '#3a3028'),tb*tail),g); c=np.where(P.fe[:,None],g,c); c=P.light(c,.8)
        zb=z; by=col('#d9a92f'); by=mix(by,col('#141212'),sm(.2430,.2460,zb)*(1-sm(.2540,.2570,zb))*(c0=='peruana')); by=mix(by,col('#b3261c'),(sm(.2560,.2590,zb) if c0=='peruana' else sm(.0060,.0040,np.hypot(zb-.2470,(y-.3270)*1.3)) if c0=='dominicana' else 0*zb)); by=col('#26211e') if juv else by; by=mix(by,by*.35,sm(.0011,.0004,np.abs(y-np.interp(z,[.21,.25,.262],[.3318,.3297,.3268])))*.9); c=mix(c,by,P.billk); return eye_legs(P,c,'#d8cf9a' if not juv else '#2c211a','#c9a63a' if c0=='peruana' else '#a9a65a' if not juv else '#a38277',ring='#c23a22' if not juv else '#3a322c',pupil=.52)
    if name=='vulture':
        c=col('#1b1917'); c=mix(c,col('#2b2521'),.5*sm(.45,.7,w2)); c=np.where(P.fe[:,None],col('#1e1b19'),c); c=mix(c,col('#3a322b'),(cov|flight)*sm(.70,1.,np.abs(P.ft))*.35); silver=is_('primary')*(i>=4)*sm(.80,.55,P.fs+.0*P.ft)*(1-.55*sm(.25,.9,np.abs(P.ft))*0); c=mix(c,col('#b9b2a4'),silver*.80); c=mix(c,col('#a8a194'),(is_('gpc')*(i>=5)*.0+(k==9)*(i>=0)*0)); c=P.light(c,1.1); b0=.300; bare=P.body*np.clip(sm(.302,.318,y)*sm(.165,.185,z),0,1)*(1-P.billk*0); wr=P.N(420,3,21); fold=.5+.5*np.sin((y*1.0+z*.35)*2*np.pi/.0105+2.4*(P.N(120,2,8)-.5)*2); sk=mix(col('#6d6761'),col('#3d3936'),np.clip(.65*sm(.35,.65,wr)+.55*sm(.4,.8,fold)*(1-.5*hd),0,1)); c=mix(c,sk,bare); bl=mix(col('#5a5149'),col('#cfc4b0'),sm(.2830,.2990,z)); c=mix(c,bl,P.billk); return eye_legs(P,c,'#2a1c12','#9b958a',ring='#4a4541',pupil=.70)
    if name=='pelican':
        ad=c0=='adulto'; sil=col('#b9b6ae' if ad else '#8d8174'); br=col('#4d4640' if ad else '#6e6154'); streak=sm(.30,.80,1-np.abs(P.t[:,2])*1.7)*sm(.42,.75,P.t[:,1]); c=mix(br,sil,np.clip(streak*.85*(1-belly),0,1)); c=mix(c,col('#3b342f' if ad else '#c9bfae'),belly*.8); hind=sm(.15,-.25,f['n'][:,2])*P.body
        if ad: c=mix(c,col('#e8e2cf'),np.clip(nk*1.4*sm(.44,.52,y),0,1)); c=mix(c,col('#33241c'),np.clip(nk*1.3*sm(.44,.52,y),0,1)*sm(.05,-.25,f['n'][:,2]+.12*(w2-.5))*sm(.76,.70,y)); c=mix(c,col('#e6cf7c'),hd*sm(.772,.800,y)*(1-P.billk)*.85); c=mix(c,col('#eee9da'),hd*(1-sm(.772,.800,y))*(1-P.billk)); c=mix(c,col('#e3cf8a'),nk*sm(.500,.440,y)*sm(.1,.6,f['n'][:,2])*.7)
        else: c=mix(c,col('#8b7b6a'),np.clip(nk*1.2+hd,0,1)); c=mix(c,col('#b8ab98'),nk*sm(.1,.6,f['n'][:,2])*.5)
        g=mix(col('#3a342f'),sil,cov*(.92 if ad else .5)*sm(.95,.5,np.abs(P.ft)*.6+.0*P.fs)); g=mix(g,col('#2a2522'),flight*sm(.15,.5,P.fs)); g=mix(g,col('#a39d93'),is_('secondary','tertial')*sm(.55,.95,np.abs(P.ft))*.6); g=mix(g,col('#e9e4d8'),is_('primary')*P.rach*.8); g=np.where(is_('under')[:,None],mix(col('#6b635b'),col('#a49b8f'),P.rid),g); g=np.where((tail|(k==11))[:,None],col('#5d564f'),g); c=np.where(P.fe[:,None],g,c); c=P.light(c)
        up=np.array([q for q in s['bill'] if q[0]=='t'][0][1]); yl=np.interp(z,up[:,2],up[:,1]-up[:,4]*.55); pouch=P.billk*sm(.003,-.004,y-yl); tz=(z-.31)/.37; vein=sm(.60,.80,P.N(38,3,9)); bc=mix(col('#c9a98a' if ad else '#8f867a'),col('#d0b45c' if ad else '#a39a88'),sm(.2,.7,tz)); bc=mix(bc,col('#b0462c' if ad else '#8f8574'),sm(.55,.95,tz)*(.75 if ad else .4)); bc=mix(bc,bc*.55,sm(.45,.7,P.N(60,3,31))*.35); pc=mix(col('#2f3338' if ad else '#5a544d'),col('#59707c' if ad else '#756c62'),(.30*vein+.18*(.5+.5*np.sin(y*2*np.pi/.0058+5*(P.N(25,2,9)-.5)*2)))); c=mix(c,bc,P.billk*(1-sm(.003,-.004,y-yl))); c=mix(c,pc,pouch); face=P.body*sm(.036,.022,np.hypot(z-.292,(y-.783)*1.4))*(x>.012)*(1-P.billk); c=mix(c,col('#4f3f4a' if ad else '#6b6058'),face*.85); return eye_legs(P,c,'#d9d2b0' if ad else '#3a2c1f','#3c3b3a',ring='#8f4a55' if ad else '#4a423b',pupil=.45)
def textures(name,R,c0,out,S=1024):
    s=SPECS[name]; f=texels(name,R,S); P=Pen(name,R,f); c=coat(name,c0,P); cov=f['cov']; put=lambda v: _put(cov,v); m=f['m']; full=AM.Mesh(np.concatenate([m.P[:len(m.P)//2],m.P[:len(m.P)//2]*[-1,1,1]]),np.concatenate([m.F,m.F[:,::-1]+len(m.P)//2]),np.zeros((len(m.P),2)),np.zeros((len(m.P),1))); ao=K.vertex_ao(full.P,full.F,m.N,rays=64,dist=s['wp']['chest'][1]*.8); tid=f['tid']; A=np.ones(P.n); b=P.body; bw=K.rast(np.zeros((1,3,2)),4)[1]
    tt,bb=K.rast(m.U[m.F],S); q=(tt>=0)&cov; tmp=np.ones((S,S),np.float32); tmp[tt>=0]=K.interp(tt,bb,ao[m.F])[tt>=0]; A=np.where(b,tmp[cov],1.); occ=np.where(b,(.30+.70*A)*(.92+.08*sm(.40,.62,P.t[:,1])),np.where(P.k<20,.80+.20*sm(.0,.5,P.fs),1.)); h=np.where(b,.50*P.st+1.2*sm(.35,1.,P.t[:,1])*(1-P.billk)*(P.k==0),np.where(P.k<20,(.55*P.barb+.5*P.barb2+2.2*P.rach-1.0*P.edge)*np.where((P.k>=4)&(P.k<=9),.45,1.),0)); leg=(P.k==20); h=np.where(leg,1.2*np.abs(np.sin(f['st'][:,0]*34*np.pi))**.5,h)
    if name=='vulture': bare=P.body*np.clip(sm(.302,.318,P.y)*sm(.165,.185,P.z),0,1); wr=P.N(420,3,21); fold=.5+.5*np.sin((P.y+P.z*.35)*2*np.pi/.0105+2.4*(P.N(120,2,8)-.5)*2); h=h*(1-bare)+bare*(2.6*fold*(1-.5*P.head)+2.2*wr)
    H=np.zeros((S,S),np.float32); H[cov]=h; H=K.fill(H,cov); n=np.zeros((S,S,3),np.float32); n[...,:2]=height_n(H,.95); n[...,2]=1; n/=np.linalg.norm(n,axis=-1,keepdims=True); nw=np.clip((n+1)*127.5+.5,0,255).astype(np.uint8); nw[~cov]=(128,128,255)
    ro=rough_of(P); a8=K.to_srgb(K.fill(put(np.clip(c,0,1)).astype(np.float32),cov)); o=np.stack([K.fill(put(occ),cov),K.fill(put(ro),cov),np.zeros((S,S),np.float32)],-1); zz=S//2; o=np.clip(cv2.resize(o.astype(np.float32),(zz,zz),interpolation=cv2.INTER_AREA)*255+.5,0,255).astype(np.uint8); return K.save_set(out,a8,nw,o,np.full((zz,zz),255,np.uint8),avg=True)
WJ=('humerus','ulna','hand','prim1','prim2','prim3','sec1','sec2','scap')
def fold_fit(name,R):
    """small chest-space rotations (yaw, roll per wing joint) that lay the folded wing on the body surface without cutting into it; stored in the spec"""
    import an_bird_clips as BC, hashlib, inspect, json; from scipy.optimize import least_squares; s=SPECS[name]; w=s['wing']; c=os.path.join(AM.WORK,'birdfold.json'); sig=hashlib.md5((repr([s[k] for k in('body','neck','nside','wing','wp')])+inspect.getsource(fold_fit)+inspect.getsource(BC.folded)+inspect.getsource(wing_feathers)).encode()).hexdigest(); J=json.load(open(c)) if os.path.exists(c) else {}
    if J.get(name,{}).get('sig')==sig: return {k:np.array(v) for k,v in J[name]['q'].items()}
    A=prims(s); A=A['body']+A['neck']; P=[];W=[];K_=[]
    for f in wing_feathers(s):
        if f['kind']=='under': continue
        V,_,_=strip(f,6 if f['kind'] in('primary','secondary','tertial') else 3,2); uv,n=place(f,V); p=to3(w,uv,n); P.append(p); ww=np.zeros((len(p),len(WJ)))
        for j,v in f['w'].items(): ww[:,WJ.index(j)]=v
        W.append(ww); K_.append(np.full(len(p),{'primary':.9,'secondary':1.,'tertial':1.}.get(f['kind'],.5)))
    P=np.concatenate(P); W=np.concatenate(W); K_=np.concatenate(K_); wp={j:R.wp[R.ix[j+'_l']] for j in WJ}; Q0=BC.folded(s); mg=s['h']*2.2; par=dict(ulna='humerus',hand='ulna',prim1='hand',prim2='hand',prim3='hand',sec1='ulna',sec2='ulna'); q=np.sqrt(K_/len(P)); sz=w['secL']
    def pts(x):
        Q={j:AR.qmul(AR.qmul(AR.qax('y',x[2*i]),AR.qax('z',x[2*i+1])),Q0[j]) for i,j in enumerate(WJ)}; T={'humerus':wp['humerus'],'scap':wp['scap']}; o=0*P
        for j in WJ[1:-1]: T[j]=T[par[j]]+AR.qrot(Q[par[j]],wp[j]-wp[par[j]])
        for i,j in enumerate(WJ): o=o+W[:,i:i+1]*(AR.qrot(Q[j],P-wp[j])+T[j])
        return o
    def res(x):
        p=pts(x); d=X.union(p,A,5.); y=x.reshape(-1,2); cop=[y[1]-y[2],y[2]-y[3],y[3]-y[4],y[4]-y[5],y[1]-y[6],y[6]-y[7],y[7]-y[0]*.5,y[8]-y[7],y[8]-y[1]]; zz=np.minimum(p[:,0]-.002,0)/sz
        return np.concatenate([q*14*np.maximum(mg-d,0)/sz,q*1.1*np.maximum(d-mg,0)/sz,q*10*zz,np.concatenate(cop)*.0016,x*.0006])
    r=least_squares(res,np.zeros(2*len(WJ)),bounds=(-38,38),diff_step=1e-3,x_scale=8.,max_nfev=60); x=r.x; d=X.union(pts(x),A,5.); print(name,'fold fit',[int(v) for v in x],'inside %.3f'%(d<0).mean(),'mean gap %.1f mm'%(d.mean()*1e3)); out={j:AR.qmul(AR.qax('y',x[2*i]),AR.qax('z',x[2*i+1])) for i,j in enumerate(WJ)}; J=json.load(open(c)) if os.path.exists(c) else {}; J[name]=dict(sig=sig,q={k:[float(a) for a in v] for k,v in out.items()}); json.dump(J,open(c,'w')); return out
def clips(R):
    import an_bird_clips; R.spec['wing']['corr']=fold_fit(R.name,R); return an_bird_clips.clips(R)
def _put(cov,v): v=np.asarray(v,np.float32); o=np.zeros(cov.shape+v.shape[1:],np.float32); o[cov]=v; return o
def height_n(h,k): h=cv2.GaussianBlur(h.astype(np.float32),(0,0),.6); return np.stack([-cv2.Sobel(h,cv2.CV_32F,1,0)*.125*k,cv2.Sobel(h,cv2.CV_32F,0,1)*.125*k],-1)
GROUPS=[['head'],['beak'],['neck1','neck2','neck3'],['thigh_l','shin_l'],['thigh_r','shin_r'],['tail']]
MASS=dict(pigeon=[4,14,45,160],sparrow=[2.5,8,25,90],gull=[7,24,80,260],vulture=[8,28,90,320],pelican=[10,34,110,360])
def build(name,mesh=True,tex=True,only=None):
    s=SPECS[name]; R=rigs(name); st={}
    if mesh:
        m,at=base_body(name,R); ex_=[assemble(name,R,k,at) for k in range(4)]; first=list(s['coats'])[0]; mt=[AM.mat('plumage',f'tex/chars/animals/{name}_{first}.gtex','default',doubleSided=True)]; h=s['wp']['head'][1]
        st=AM.write(os.path.join(AM.PUB,f'chars/animals/{name}.gmdl'),name,m,R,mt,dict(species=name,anim=name,clips='anim/animals.gbin',shoulderHeight=round(float(s['wing']['S'][1]),3),wingspan=round(float(2*(s['wing']['S'][0]+wing2d(s['wing'])[3][0]+s['wing']['primL'][-1]*.97)),3)),ratios=(1,.40,.13,.045),errs=(1,.03,.08,.25),dist=MASS[name],groups=GROUPS,extra=ex_)
    if tex:
        for c in s['coats']:
            if only and c not in only: continue
            textures(name,R,c,os.path.join(AM.PUB,f'tex/chars/animals/{name}_{c}.gtex'),1024)
    return st,R
if __name__=='__main__':
    a=[x for x in sys.argv[1:] if '=' not in x]; o=[x[5:] for x in sys.argv[1:] if x.startswith('coat=')]
    for n in(a or SPECS): print(n,build(n,only=o or None)[0],flush=True)
