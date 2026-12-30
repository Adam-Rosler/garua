"""Leaf / petal / blade texture library: 256x512 tiles, stem at the bottom centre.
Scanned tiles come from the CC0 ambientCG leaf sets (re-coloured to measured-looking linear albedo), the rest is painted here.
tile = dict(rgb linear, a, nrm xy(+Y up), rough, thick) ; LIB(name) -> layer index ; LIB.layers() -> (albedo rgba8 list, normal rgba8 list)"""
import math, numpy as np, cv2
from leafscan import leaf as scanleaf, enc, TW, TH
G=lambda im,s:cv2.GaussianBlur(im,(0,0),s) if s>0 else im
def fbm(seed,scale,shape=(TH,TW),oct=4,ay=1.0):
    r=np.random.default_rng(seed); o=np.zeros(shape,np.float32); a=1.;t=0.
    for i in range(oct):
        n=max(2,int(scale*2**i)); k=r.normal(0,1,(max(2,int(n*2*ay))+3,n+3)).astype(np.float32); o+=a*cv2.resize(k,(shape[1],shape[0]),interpolation=cv2.INTER_CUBIC); t+=a*a; a*=.55
    return o/math.sqrt(t)
X,T=np.meshgrid((np.arange(TW)+.5)/TW*2-1,1-(np.arange(TH)+.5)/TH); X=X.astype(np.float32); T=T.astype(np.float32)     # x -1..1, t 0 base .. 1 tip
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def hnorm(h,k): gy,gx=np.gradient(h); return np.stack([-gx*k,gy*k],-1).astype(np.float32)
def beta(a,b):
    c=(a/(a+b))**a*(b/(a+b))**b; return lambda t:np.power(np.clip(t,0,1),a)*np.power(np.clip(1-t,0,1),b)/c
def _acum(t): t=np.asarray(t); return np.maximum(beta(.62,.88)(t/.88),np.where(t>.55,.17*np.power(np.clip((1-t)/.42,0,1),1.25),0))
SHAPES={ # half width 0..1 over t (0 = stem, 1 = tip)
 'elliptic':beta(.72,.74),'ovate':beta(.50,.98),'acuminate':_acum,'obovate':beta(.98,.46),'lance':beta(.62,1.05),
 'oblong':lambda t:np.power(np.clip(np.sin(np.pi*np.clip(t,0,1)),0,1),.36)*(.93+.07*np.cos(5*(t-.5))),
 'strip':lambda t:np.clip(.5+.5*smooth(0,.16,t),0,1)*np.power(np.clip(1-np.power(np.clip(t,0,1),2.6),0,1),.8),
 'petal':beta(.95,.32),'spoon':lambda t:np.maximum(.13*np.power(np.clip((1-t)/.3,0,1),.2),beta(1.6,.42)(np.clip((t-.22)/.78,0,1))),
 'round':lambda t:np.sqrt(np.clip(1-((t-.52)/.48)**2,0,1)),
}
def paint(shape='elliptic',col=(.045,.085,.02),vein=(.10,.15,.05),nsec=9,sec_ang=.55,sec_w=.012,mid_w=.035,mottle=.12,edge=(.0,.0,.0,0.),serr=0.,nserr=22,gloss=.42,quilt=.25,seed=0,parallel=0,basecol=None,tipcol=None,wav=.02,vein_str=.7,holes=0,spots=0,wfrac=.96,long=0.,thickv=.55):
    """one leaf. col/vein linear albedo; nsec secondary veins per side; parallel: number of long parallel veins instead"""
    w=SHAPES[shape](T)*wfrac; w=w*(1+wav*fbm(seed+5,2,oct=2)[:, :1]);
    if serr: w=w*(1-serr*(1-np.abs(((T*nserr)%1)*2-1)**.8)*smooth(.02,.15,T)*smooth(1,.93,T))
    e=(w-np.abs(X)); a=smooth(-.012,.012,e); r=np.random.default_rng(seed); n1=fbm(seed,3); n2=fbm(seed+1,14); q=np.abs(X)/np.maximum(w,.02)
    mid=np.exp(-(X/(mid_w*(1.15-T)))**2)
    if parallel:
        f=np.abs(((X/np.maximum(w,.05))*parallel/2+.5)%1-.5)*2; sec=(1-smooth(0,.35,f))*.55; hh=.5*np.cos(2*np.pi*(X/np.maximum(w,.05))*parallel/2)
    else:
        s=T-np.abs(X)*sec_ang*(.55+.45*q)+.012*np.sign(X); f=np.abs((s*nsec*1.12+.02*n1)%1-.5)*2; sec=(1-smooth(0,sec_w*nsec*2.6,f))*(1-smooth(.80,.97,q)); hh=np.sin(np.pi*np.abs((s*nsec*1.12)%1-.0))*(1-q)
    v=np.clip(np.maximum(mid,sec*vein_str*.62),0,1); c=np.asarray(col,np.float32)*np.exp(mottle*(.6*n1+.4*n2))[...,None]
    if basecol is not None: k=(1-smooth(0,.35,T))[...,None]; c=c*(1-k)+np.asarray(basecol,np.float32)*k
    if tipcol is not None: k=(smooth(.6,1,T)*.9)[...,None]; c=c*(1-k)+np.asarray(tipcol,np.float32)*k
    if edge[3]>0: k=(smooth(1-edge[3],1.0,q+.05*n2)*.85)[...,None]; c=c*(1-k)+np.asarray(edge[:3],np.float32)*k
    c=c*(1-.8*v[...,None]*vein_str)+np.asarray(vein,np.float32)*(.8*v[...,None]*vein_str)
    for _ in range(spots): x,y,s=r.uniform(-.6,.6),r.uniform(.1,.9),r.uniform(.01,.045); k=np.exp(-(((X-x)*.5)**2+(T-y)**2)/s**2*1.5)[...,None]*.8; c=c*(1-k)+np.array([.10,.065,.03],np.float32)*k
    for _ in range(holes): x,y,s=r.uniform(-.7,.7),r.uniform(.15,.85),r.uniform(.012,.035); a=a*smooth(.6,1.1,np.sqrt(((X-x)*.5)**2+(T-y)**2)/s+.15*n2)
    h=quilt*hh*.9-1.1*mid*.6-.35*sec+.05*n2; nr=hnorm(G(h,1.2),2.4); ro=np.clip(gloss+.05*n2+.12*v,.1,1)
    return dict(rgb=np.clip(c,0,1).astype(np.float32),a=a.astype(np.float32),nrm=nr,rough=ro.astype(np.float32),thick=np.clip(1-thickv*mid-.25*sec*vein_str,.2,1).astype(np.float32),aspect=.5)
def petal(col,base=None,edge=None,shape='petal',veins=9,vcol=None,vs=.35,ruf=.03,gloss=.55,seed=0,white=0.,fringe=0.):
    w=SHAPES[shape](T)*.95*(1+ruf*fbm(seed,6,oct=2)*smooth(.3,1,T)); e=w-np.abs(X); a=smooth(-.012,.012,e-fringe*np.abs(fbm(seed+3,30,oct=1))*smooth(.6,1,T)); q=np.abs(X)/np.maximum(w,.03)
    f=np.abs((np.sign(X)*q*(.5+.5*T)*veins/2+.5)%1-.5)*2; v=(1-smooth(0,.4,f))*vs; c=np.asarray(col,np.float32)*np.exp(.09*fbm(seed+1,4))[...,None]
    if base is not None: k=(1-smooth(.05,.42,T+.03*fbm(seed+2,8)))[...,None]; c=c*(1-k)+np.asarray(base,np.float32)*k
    if edge is not None: k=(smooth(.6,1.,np.maximum(q,smooth(.7,1,T)))*.7)[...,None]; c=c*(1-k)+np.asarray(edge,np.float32)*k
    vc=np.asarray(vcol if vcol is not None else np.asarray(col)*.6,np.float32); c=c*(1-v[...,None])+vc*v[...,None]; h=-.5*v+.12*fbm(seed+4,5); return dict(rgb=np.clip(c,0,1).astype(np.float32),a=a.astype(np.float32),nrm=hnorm(G(h,1.5),3.),rough=np.full(X.shape,gloss,np.float32),thick=np.full(X.shape,.95,np.float32),aspect=.5)
def recolor(d,target,keep=.55,sat=.5,flip=False,gloss=None,maskpow=1.):
    """move a scan to a target mean linear albedo while keeping its texture; sat = how much of its own hue variation survives"""
    m=d['a']>.6; c=np.maximum(d['rgb'],1e-4); mean=c[m].mean(0); L=(c@np.array([.3,.6,.1],np.float32)); Lm=L[m].mean(); g=np.power(np.maximum(L/Lm,1e-3),keep); hue=np.power(c/mean,sat*keep)/np.power(np.maximum(L/Lm,1e-3),sat*keep)[...,None]
    o={k:v for k,v in d.items()}; o['rgb']=np.clip(np.asarray(target,np.float32)*g[...,None]*hue,0,1).astype(np.float32); ro=d['rough']; o['rough']=ro if gloss is None else np.clip(gloss+(ro-ro[m].mean())*.7,.08,1); o['nrm']=d['nrm'][...,:2]/np.maximum(d['nrm'][...,2:3],.2); o['thick']=np.clip(.35+.65*np.power(np.maximum(L/Lm,1e-3),-.3),.3,1).astype(np.float32) if 'thick' not in d else d['thick']; return o
def scan(s,i,flip=False,rot=None,**k): return recolor(scanleaf(s,i,rot,flip),**k)
class Lib:
    def __init__(s): s.f={}; s.n=[]; s.t=[]
    def define(s,name,fn): s.f[name]=fn
    def __call__(s,name):
        if name not in s.n:
            t=s.f[name](); h=t['a']; from scipy import ndimage as ndi
            i=ndi.distance_transform_edt(h<.5,return_distances=False,return_indices=True); t=dict(t); t['rgb']=t['rgb'][i[0],i[1]]; s.n.append(name); s.t.append(t)
        return s.n.index(name)
    def aspect(s,name): s(name); return s.t[s.n.index(name)].get('aspect',.5)
    def layers(s):
        A=[];N=[]
        for t in s.t:
            A.append((np.concatenate([enc(t['rgb']),t['a'][...,None]],-1)*255+.5).clip(0,255).astype(np.uint8)); xy=np.clip(t['nrm'][...,:2],-1,1)*.5+.5
            N.append((np.concatenate([xy,t['rough'][...,None],t['thick'][...,None]],-1)*255+.5).clip(0,255).astype(np.uint8))
        return A or [np.full((TH,TW,4),255,np.uint8)],N or [np.full((TH,TW,4),128,np.uint8)]
LIB=Lib(); D=LIB.define
# ---- ficus (glossy, dark, drip tip) / generic broad leaves
for i in range(4): D(f'ficus{i}',lambda i=i:paint('acuminate' if i%2 else 'elliptic',col=[(.030,.066,.012),(.036,.076,.014),(.028,.058,.012),(.048,.095,.016)][i],vein=(.085,.13,.035),nsec=11,sec_ang=.42,sec_w=.007,mid_w=.03,mottle=.13,gloss=.33,quilt=.22,vein_str=.55,seed=11+i,spots=i%3))
D('ficus_new',lambda:paint('acuminate',col=(.13,.22,.03),vein=(.2,.28,.07),nsec=10,sec_ang=.45,gloss=.36,vein_str=.45,seed=17)); D('ficus_yel',lambda:paint('elliptic',col=(.36,.30,.04),vein=(.4,.36,.1),nsec=10,gloss=.45,vein_str=.5,seed=18,spots=5))
for k,(s,i) in enumerate([(22,1),(22,2),(22,4),(22,5)]): D(f'obov{k}',lambda s=s,i=i:scan(f'LeafSet{s:03d}',i,target=(.045,.088,.018),keep=.8,gloss=.36))
# ---- pinnate leaflets
for i in range(3): D(f'molle{i}',lambda i=i:paint('elliptic',col=[(.036,.074,.020),(.042,.086,.022),(.050,.098,.026)][i],vein=(.12,.17,.06),nsec=10,sec_ang=.30,sec_w=.008,mid_w=.05,serr=.05,nserr=14,gloss=.46,quilt=.3,vein_str=.75,seed=30+i,spots=i,edge=(.07,.09,.03,.08)))
D('molle_new',lambda:paint('elliptic',col=(.12,.19,.03),vein=(.2,.27,.08),nsec=10,sec_ang=.3,mid_w=.05,gloss=.45,seed=34)); D('molle_red',lambda:paint('elliptic',col=(.16,.10,.03),vein=(.25,.18,.08),nsec=10,sec_ang=.3,mid_w=.05,gloss=.45,seed=35))
for i in range(3): D(f'tipa{i}',lambda i=i:paint('oblong',col=[(.052,.105,.022),(.062,.122,.025),(.075,.140,.028)][i],vein=(.12,.18,.06),nsec=16,sec_ang=.25,sec_w=.006,mid_w=.045,gloss=.52,quilt=.15,vein_str=.45,seed=40+i))
D('tiny',lambda:paint('oblong',col=(.060,.125,.022),vein=(.12,.2,.05),nsec=6,mid_w=.09,vein_str=.4,gloss=.5,seed=46)); D('tiny_new',lambda:paint('oblong',col=(.115,.205,.03),vein=(.18,.26,.07),nsec=6,mid_w=.09,vein_str=.4,gloss=.5,seed=47))
D('fernlobe',lambda:paint('lance',col=(.040,.078,.022),vein=(.10,.14,.06),nsec=8,mid_w=.09,vein_str=.5,gloss=.45,seed=48))
for i in range(2): D(f'tecoma{i}',lambda i=i:paint('lance',col=[(.055,.115,.020),(.07,.14,.025)][i],vein=(.14,.21,.06),nsec=13,sec_ang=.35,serr=.10,nserr=18,mid_w=.05,gloss=.5,quilt=.35,vein_str=.6,seed=50+i))
# ---- narrow leaves
for i in range(3): D(f'olive{i}',lambda i=i:paint('lance',col=[(.070,.092,.050),(.082,.104,.058),(.060,.080,.045)][i],vein=(.17,.19,.12),nsec=7,sec_ang=.3,mid_w=.08,vein_str=.5,gloss=.48,mottle=.1,seed=55+i))
for i in range(3): D(f'euc{i}',lambda i=i:paint('lance',col=[(.075,.105,.052),(.085,.120,.055),(.095,.115,.045)][i],vein=(.17,.18,.09),nsec=15,sec_ang=.8,mid_w=.06,vein_str=.45,gloss=.47,mottle=.16,seed=60+i,spots=3+3*i,edge=(.13,.09,.05,.07)))
D('strip',lambda:paint('strip',col=(.055,.100,.025),vein=(.12,.17,.06),parallel=9,mid_w=.06,vein_str=.35,gloss=.42,mottle=.1,seed=66,wav=.0,quilt=.35)); D('strip2',lambda:paint('strip',col=(.075,.125,.03),vein=(.15,.2,.07),parallel=7,mid_w=.06,vein_str=.35,gloss=.42,mottle=.12,seed=67,wav=0,tipcol=(.20,.17,.07),quilt=.35))
D('stripdry',lambda:paint('strip',col=(.30,.215,.115),vein=(.38,.29,.17),parallel=9,mid_w=.06,vein_str=.4,gloss=.75,mottle=.3,seed=68,wav=.03,quilt=.5))
# ---- bougainvillea, hibiscus, shrubs
for i in range(4): D(f'boug{i}',lambda i=i:scan('LeafSet023',[1,2,4,5][i],flip=True,target=[(.055,.110,.018),(.065,.125,.02),(.05,.098,.018),(.085,.15,.022)][i],keep=.75,gloss=.5))
for i in range(3): D(f'hib{i}',lambda i=i:scan('LeafSet024',[1,3,4][i],flip=True,target=[(.036,.082,.014),(.030,.070,.013),(.044,.096,.016)][i],keep=.9,gloss=.3))
for i in range(3): D(f'lant{i}',lambda i=i:scan('LeafSet014',[1,2,4][i],flip=True,target=[(.06,.115,.022),(.05,.098,.02),(.075,.135,.026)][i],keep=.9,gloss=.6))
for i in range(6): D(f'sprig{i}',lambda i=i:scan('LeafSet002',i,flip=i in(1,5),target=[(.040,.075,.018),(.050,.094,.020),(.052,.1,.02),(.056,.108,.022),(.040,.078,.018),(.050,.09,.02)][i],keep=.85,gloss=.42))
for i in range(3): D(f'thuja{i}',lambda i=i:scan('LeafSet019',i,flip=i==1,target=[(.030,.060,.020),(.036,.066,.020),(.034,.062,.022)][i],keep=.9,gloss=.6))
IV=[('LeafSet017',0,0),('LeafSet017',2,0),('LeafSet017',4,0),('LeafSet029',1,-90),('LeafSet029',4,-90),('LeafSet029',6,-90)]   # (set, index, rotation that puts the stem down)
# ---- petals
D('pet_tipa',lambda:petal((.70,.36,.018),base=(.55,.16,.01),shape='petal',seed=70)); D('pet_jaca',lambda:petal((.255,.175,.60),base=(.42,.36,.70),vcol=(.18,.11,.48),seed=71))
D('pet_ponc',lambda:petal((.62,.040,.012),base=(.60,.22,.03),shape='spoon',vcol=(.42,.015,.008),seed=72,ruf=.07)); D('pet_poncw',lambda:petal((.70,.42,.22),base=(.62,.45,.10),edge=(.66,.10,.03),shape='spoon',vcol=(.6,.03,.01),vs=.6,seed=73,ruf=.07))
D('pet_tecoma',lambda:petal((.74,.47,.015),base=(.62,.30,.01),vcol=(.60,.27,.01),seed=74,ruf=.05)); D('pet_ceibo',lambda:petal((.58,.14,.26),base=(.72,.62,.40),edge=(.55,.10,.24),shape='elliptic',vcol=(.40,.05,.12),vs=.5,seed=75,ruf=.06))
for i in range(2): D(f'ceib{i}',lambda i=i:paint('elliptic',col=[(.050,.105,.020),(.062,.125,.024)][i],vein=(.13,.19,.06),nsec=13,sec_ang=.35,mid_w=.05,serr=.03,nserr=26,gloss=.42,vein_str=.6,seed=80+i))
D('arau',lambda:paint('strip',col=(.040,.078,.022),vein=(.085,.13,.045),nsec=26,sec_ang=.18,sec_w=.012,mid_w=.10,serr=.55,nserr=34,gloss=.5,vein_str=.6,seed=90,quilt=.8))
D('ban',lambda:paint('oblong',col=(.075,.150,.022),vein=(.12,.20,.05),parallel=5,mid_w=.02,vein_str=.25,gloss=.36,mottle=.05,seed=91,wfrac=1.,quilt=.3,wav=0,edge=(.09,.07,.03,.05))); D('banold',lambda:paint('oblong',col=(.24,.155,.07),vein=(.16,.10,.05),parallel=6,mid_w=.02,vein_str=.4,gloss=.75,mottle=.3,seed=92,wfrac=1.,quilt=.6,wav=.03))
D('br_mag',lambda:petal((.54,.012,.255),base=(.46,.035,.22),vcol=(.36,.006,.15),shape='ovate',veins=8,vs=.45,seed=93,ruf=.05,gloss=.62)); D('br_org',lambda:petal((.72,.21,.045),base=(.66,.26,.09),edge=(.66,.13,.05),vcol=(.52,.12,.03),shape='ovate',veins=8,vs=.4,seed=94,ruf=.05,gloss=.62)); D('br_wht',lambda:petal((.80,.76,.68),base=(.62,.68,.42),edge=(.78,.60,.62),vcol=(.55,.62,.38),shape='ovate',veins=8,vs=.4,seed=95,ruf=.05,gloss=.62)); D('br_eye',lambda:petal((.82,.78,.58),shape='obovate',seed=96))
D('pet_hib',lambda:petal((.60,.022,.018),base=(.26,.004,.012),edge=(.68,.04,.03),vcol=(.36,.008,.010),shape='petal',veins=11,vs=.45,seed=97,ruf=.06,gloss=.5)); D('pet_dur',lambda:petal((.20,.13,.52),edge=(.62,.58,.76),shape='obovate',seed=98)); D('pet_cap',lambda:petal((.74,.17,.012),vcol=(.5,.08,.008),shape='elliptic',seed=99))
for i in range(3): D(f'dur{i}',lambda i=i:scan('LeafSet001',[0,3,5][i],flip=[False,True,False][i],target=[(.055,.110,.018),(.065,.125,.02),(.048,.096,.018)][i],keep=.85,gloss=.42))
for i in range(2): D(f'durg{i}',lambda i=i:scan('LeafSet001',[0,5][i],target=[(.33,.40,.030),(.24,.33,.028)][i],keep=.7,gloss=.42))
for i in range(3): D(f'cap{i}',lambda i=i:paint('round' if i else 'elliptic',col=[(.040,.090,.016),(.050,.108,.018),(.036,.080,.015)][i],vein=(.10,.16,.05),nsec=6,sec_ang=.4,mid_w=.05,serr=.10,nserr=9,gloss=.32,quilt=.4,vein_str=.5,seed=100+i))
# ---- ground plants
def gera(seed=0,col=(.060,.120,.022),zone=(.055,.045,.018),zs=.6):
    """round scalloped pelargonium leaf; the petiole joins at t=.44"""
    x=X*.5; y=T-.44; r=np.hypot(x,y); th=np.arctan2(y,x); a=(th+np.pi/2+np.pi)%(2*np.pi)-np.pi; k=np.random.default_rng(seed).uniform(0,6,4)
    R=.485*(1-.55*np.exp(-(a/.33)**2))*(1+.035*np.cos(th*9+k[0])+.014*np.cos(th*27+k[1])+.03*np.cos(th*2+k[2])); q=r/np.maximum(R,1e-3); al=smooth(-.012,.012,R-r); v=np.zeros_like(x)
    for j in range(-3,4):
        f=np.pi/2+j*.70; d=np.abs(np.sin(th-f))*r; on=np.cos(th-f)>0; v=np.maximum(v,np.exp(-(d/(.011*(1.15-q*.8)))**2)*on)
        for s in(-1,1): g=f+s*.22; X0=.55*R*0+.24; px,py=x-np.cos(f)*X0,y-np.sin(f)*X0; rr=np.hypot(px,py); t2=np.arctan2(py,px); d=np.abs(np.sin(t2-g-s*.12))*rr; v=np.maximum(v,.65*np.exp(-(d/.006)**2)*(np.cos(t2-g)>0)*(q<.98))
    c=np.asarray(col,np.float32)*np.exp(.13*fbm(seed+1,4))[...,None]; z=np.exp(-((q-.56)/.15)**2)*zs*(.7+.3*fbm(seed+2,3)); z=np.clip(z,0,1)[...,None]; c=c*(1-z)+np.asarray(zone,np.float32)*z; c=c*(1-.55*v[...,None])+np.array([.13,.20,.06],np.float32)*.55*v[...,None]
    h=-.9*v+.35*np.cos(th*9+k[0])*q+.10*fbm(seed+3,12); return dict(rgb=np.clip(c,0,1).astype(np.float32),a=al.astype(np.float32),nrm=hnorm(G(h.astype(np.float32),1.6),3.),rough=np.full(X.shape,.62,np.float32),thick=np.clip(1-.5*v,.3,1).astype(np.float32),aspect=.5)
for i in range(3): D(f'gera{i}',lambda i=i:gera(120+i,[(.060,.120,.022),(.072,.138,.024),(.050,.102,.020)][i],zs=[.6,.35,.75][i]))
for n,c,b in(('red',(.60,.022,.020),(.45,.008,.01)),('pink',(.70,.16,.27),(.60,.05,.12)),('wht',(.80,.76,.72),(.62,.30,.36))): D(f'pet_g{n}',lambda c=c,b=b:petal(c,base=b,shape='obovate',seed=130,vs=.25,vcol=np.asarray(c)*.75))
for i in range(6): D(f'ivy{i}',lambda i=i:scan(IV[i][0],IV[i][1],rot=IV[i][2],target=[(.034,.070,.018),(.030,.060,.018),(.040,.080,.020),(.050,.105,.018),(.044,.092,.018),(.040,.088,.016)][i],keep=.9,gloss=.36))
# grass blades and seed heads (scans, base at the bottom)
for i in range(8): D(f'gb{i}',lambda i=i:scan('Foliage001',i,rot=0,target=[(.050,.098,.020),(.056,.106,.022),(.046,.09,.02),(.052,.100,.02),(.075,.095,.026),(.055,.108,.02),(.050,.100,.02),(.056,.110,.022)][i],keep=.8,gloss=.5))
for i in range(4): D(f'seed{i}',lambda i=i:scan('Foliage002',i,rot=0,target=(.27,.19,.10),keep=.9,gloss=.75))
for i in range(4): D(f'gdry{i}',lambda i=i:scan('Foliage001',[0,2,4,7][i],rot=0,target=[(.33,.24,.12),(.38,.28,.15),(.28,.19,.09),(.35,.27,.13)][i],keep=.6,gloss=.75))
for i in range(4): D(f'gpur{i}',lambda i=i:scan('Foliage001',[0,1,3,6][i],rot=0,target=[(.085,.030,.030),(.105,.036,.032),(.075,.032,.030),(.12,.05,.035)][i],keep=.7,gloss=.42))
# annuals
D('vin0',lambda:paint('elliptic',col=(.044,.092,.016),vein=(.16,.22,.09),nsec=8,sec_ang=.35,sec_w=.006,mid_w=.055,gloss=.30,vein_str=.75,seed=140)); D('vin1',lambda:paint('oblong',col=(.055,.112,.018),vein=(.18,.24,.10),nsec=8,sec_ang=.35,sec_w=.006,mid_w=.055,gloss=.30,vein_str=.75,seed=141))
D('pet_vpk',lambda:petal((.66,.13,.36),base=(.50,.02,.10),shape='obovate',seed=142,vs=.15)); D('pet_vwh',lambda:petal((.80,.78,.76),base=(.55,.02,.08),shape='obovate',seed=143,vs=.12)); D('pet_mor',lambda:petal((.78,.24,.010),base=(.62,.14,.008),edge=(.80,.34,.02),shape='petal',seed=144,ruf=.12)); D('pet_mye',lambda:petal((.80,.50,.012),base=(.72,.34,.01),shape='petal',seed=145,ruf=.12))
for i in range(2): D(f'salv{i}',lambda i=i:paint('ovate',col=[(.042,.092,.017),(.054,.112,.020)][i],vein=(.11,.17,.05),nsec=8,sec_ang=.50,serr=.11,nserr=15,mid_w=.05,gloss=.46,quilt=.55,vein_str=.65,seed=152+i))
D('pet_abl',lambda:petal((.215,.225,.57),base=(.46,.48,.76),vcol=(.075,.070,.36),shape='elliptic',veins=3,vs=.7,seed=154)); D('pet_awh',lambda:petal((.78,.78,.74),base=(.60,.66,.50),vcol=(.62,.64,.56),shape='elliptic',veins=3,vs=.5,seed=155))
D('altp0',lambda:paint('lance',col=(.060,.013,.024),vein=(.13,.024,.048),nsec=8,mid_w=.06,gloss=.42,quilt=.4,vein_str=.5,seed=156)); D('altp1',lambda:paint('elliptic',col=(.092,.019,.035),vein=(.17,.032,.06),nsec=8,mid_w=.06,gloss=.42,quilt=.4,vein_str=.5,seed=157))
D('altv0',lambda:paint('lance',col=(.085,.150,.050),vein=(.20,.27,.13),nsec=8,mid_w=.06,gloss=.5,vein_str=.5,mottle=.2,edge=(.56,.57,.42,.42),seed=158)); D('altv1',lambda:paint('elliptic',col=(.100,.165,.060),vein=(.24,.30,.16),nsec=8,mid_w=.06,gloss=.5,vein_str=.5,mottle=.25,edge=(.62,.62,.47,.62),seed=159))
D('altl0',lambda:paint('lance',col=(.172,.168,.032),vein=(.23,.23,.06),nsec=8,mid_w=.06,gloss=.48,vein_str=.4,seed=160)); D('altl1',lambda:paint('elliptic',col=(.108,.128,.026),vein=(.17,.19,.055),nsec=8,mid_w=.06,gloss=.48,vein_str=.4,seed=161,edge=(.225,.21,.048,.35)))
D('altr0',lambda:paint('lance',col=(.205,.040,.020),vein=(.30,.09,.05),nsec=8,mid_w=.06,gloss=.42,quilt=.4,vein_str=.5,seed=162)); D('altr1',lambda:paint('elliptic',col=(.100,.037,.019),vein=(.19,.06,.034),nsec=8,mid_w=.06,gloss=.42,quilt=.4,vein_str=.5,seed=163,edge=(.235,.052,.024,.42)))
D('altm0',lambda:paint('lance',col=(.135,.080,.076),vein=(.23,.11,.11),nsec=8,mid_w=.06,gloss=.44,quilt=.4,vein_str=.5,mottle=.2,seed=164)); D('altm1',lambda:paint('elliptic',col=(.095,.088,.055),vein=(.18,.12,.09),nsec=8,mid_w=.06,gloss=.44,quilt=.4,vein_str=.5,mottle=.2,seed=165,edge=(.21,.115,.105,.42)))
D('alts0',lambda:paint('obovate',col=(.47,.50,.44),vein=(.58,.60,.56),nsec=5,mid_w=.09,gloss=.80,quilt=.5,vein_str=.4,mottle=.08,seed=166,serr=.62,nserr=5)); D('alts1',lambda:paint('elliptic',col=(.40,.44,.37),vein=(.54,.57,.52),nsec=5,mid_w=.09,gloss=.80,quilt=.5,vein_str=.4,mottle=.10,seed=167,serr=.55,nserr=6))
D('mari',lambda:paint('lance',col=(.050,.100,.020),vein=(.11,.17,.05),nsec=9,serr=.28,nserr=11,mid_w=.07,gloss=.5,vein_str=.5,seed=146))
D('pet_dan',lambda:petal((.80,.55,.010),shape='strip',seed=147,vs=.2)); D('pet_carp',lambda:petal((.62,.045,.34),base=(.75,.60,.62),shape='strip',seed=148,vs=.25)); D('pet_carpy',lambda:petal((.80,.68,.18),base=(.80,.74,.42),shape='strip',seed=149,vs=.2))
for i in range(5): D(f'weed{i}',lambda i=i:scan('LeafSet020',i,rot=0,target=[(.070,.125,.028),(.060,.112,.024),(.075,.130,.03),(.066,.122,.026),(.072,.13,.028)][i],keep=.9,gloss=.55))
for i in range(4): D(f'cut{i}',lambda i=i:scan('LeafSet025',[0,2,4,6][i],rot=0,target=[(.055,.11,.018),(.046,.095,.018),(.06,.118,.02),(.055,.11,.018)][i],keep=.9,gloss=.55))
# dry litter
_L=[('LeafSet008',0,1,(.23,.145,.085)),('LeafSet008',1,1,(.26,.175,.085)),('LeafSet008',2,1,(.34,.19,.075)),('LeafSet008',5,1,(.48,.34,.06)),('LeafSet011',0,1,(.20,.115,.07)),('LeafSet011',2,1,(.24,.14,.08)),('LeafSet011',3,1,(.22,.13,.085)),('LeafSet006',2,1,(.30,.29,.06)),('LeafSet003',1,0,(.24,.20,.09)),('LeafSet022',3,0,(.32,.26,.05))]
for i,(s,j,f,t) in enumerate(_L): D(f'lit{i}',lambda s=s,j=j,f=f,t=t:scan(s,j,rot=180 if f else 0,target=t,keep=.85,gloss=.75))
D('tipay',lambda:paint('oblong',col=(.46,.34,.055),vein=(.40,.28,.08),nsec=14,sec_ang=.25,mid_w=.05,gloss=.7,vein_str=.5,mottle=.25,seed=150,spots=3)); D('tipab',lambda:paint('oblong',col=(.24,.155,.075),vein=(.30,.20,.10),nsec=14,sec_ang=.25,mid_w=.05,gloss=.8,vein_str=.5,mottle=.3,seed=151,spots=4))
# architectural plants
D('sans',lambda:sansev(0)); D('sans1',lambda:sansev(1))
def sansev(k):
    n=fbm(160+k,3,oct=3); b=.5+.5*np.sin(2*np.pi*(T*13+.55*n+.12*np.abs(X)*3)); f=fbm(161+k,24,ay=.12,oct=3); w=np.interp(T[:,:1],[0,.1,.5,.8,.94,1],[.62,.66,.96,.86,.42,.02]); e=w-np.abs(X); q=np.abs(X)/w; g=smooth(.35,.75,b)[...,None]; c=np.array([.10,.150,.075],np.float32)*(1-g)+np.array([.028,.060,.026],np.float32)*g; c=c*np.exp(.12*f)[...,None]; m=smooth(.76,.82,q+.03*fbm(162+k,8))[...,None]; c=c*(1-m)+np.array([.46,.44,.13],np.float32)*m
    return dict(rgb=c.astype(np.float32),a=smooth(-.012,.012,e).astype(np.float32),nrm=hnorm(G(.4*f,1.),2.),rough=np.full(X.shape,.38,np.float32),thick=np.full(X.shape,.12,np.float32),aspect=.09)
def agave(kind=0,w=256,h=1024,seed=0):
    """agave blade: 0 americana 1 marginata 2 attenuata 3 aloe -> rgb,a,nrm,rough,trans,z"""
    r=np.random.default_rng(170+seed); y=1-(np.arange(h)+.5)/h; x=(np.arange(w)+.5)/w*2-1; x,y=[v.astype(np.float32) for v in np.meshgrid(x,y)]; P=[([0,.08,.22,.48,.72,.90,.97,1],[.74,.62,.70,.92,.70,.26,.07,.0]),]*2+[([0,.08,.3,.6,.8,.95,1],[.62,.52,.78,.94,.76,.22,.0]),([0,.1,.4,.7,.92,1],[.94,.92,.78,.52,.16,.0])]
    from scipy.interpolate import PchipInterpolator as pc
    hw=pc(*P[kind])(np.clip(y,0,1)).astype(np.float32); n=fbm(180+seed,2,(h,w),4,.3); f=fbm(181+seed,30,(h,w),3,.05); q=np.abs(x)/np.maximum(hw,1e-3)
    col=[(.150,.215,.165),(.135,.205,.135),(.205,.285,.150),(.120,.185,.095)][kind]; c=np.array(col,np.float32)*np.exp(.10*n+.05*f)[...,None]; c*=(1+.12*smooth(.6,0,y))[...,None]
    im=np.zeros((h,w),np.float32)   # bud imprints
    for k in range(3 if kind<2 else 0): p=pc(*P[kind])(np.clip(y*(1.06+.07*k)-.10*k-.02,0,1)).astype(np.float32)*(.80-.10*k); im=np.maximum(im,np.exp(-((np.abs(x)-p)/.022)**2)*(.55-.12*k)*smooth(.08,.3,y)*smooth(.95,.7,y))
    c=c*(1+.30*im[...,None])
    if kind==1: m=smooth(.60,.70,q+.05*n)[...,None]; c=c*(1-m)+np.array([.52,.47,.17],np.float32)*np.exp(.08*n)[...,None]*m
    a=hw-np.abs(x); teeth=np.zeros((h,w),np.float32)
    if kind!=2:
        k=34 if kind<2 else 26; s=(y*k+.35)%1; t=np.clip(1-np.abs(s-.45)/.30,0,1)*(.075 if kind<2 else .09)*smooth(.02,.10,y)*smooth(.99,.9,y); edge=np.abs(x)-hw; teeth=((edge>-.02)&(edge<t)).astype(np.float32); a=np.maximum(a,(t-np.maximum(edge,0))*(edge>-.02)*1.); g=G(np.maximum(teeth,np.exp(-(edge/.018)**2)*(.6 if kind<2 else .25)),1.)[...,None]; tc=np.array([.085,.050,.030] if kind<2 else [.42,.34,.20],np.float32); c=c*(1-g)+tc*g
    sp=smooth(.965,.985,y)[...,None]*(kind!=2); c=c*(1-sp)+np.array([.07,.045,.03],np.float32)*sp; al=smooth(-.008,.008,a); hh=.25*f-.5*im+.1*n; return np.clip(c,0,1).astype(np.float32),al.astype(np.float32),hnorm(G(hh,1.),2.),np.clip([.52,.52,.46,.48][kind]+.06*n,.2,1).astype(np.float32),np.full((h,w),.10 if kind!=2 else .22,np.float32)
