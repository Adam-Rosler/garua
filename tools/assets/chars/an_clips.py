"""Clip lists of the quadrupeds: cat and dog behaviours built from solved poses (sit, lie, curl …) + procedural gaits."""
import numpy as np, an_rig as AR; from an_quad import *; from scipy.interpolate import PchipInterpolator as PchipI
CH=('pel','pelr','sp','nk','head','jaw','lid','tail','scl','scr','earl','earr')
def get(q,i=0):
    d=dict(pel=q.pel[i],pelr=q.pelr[i],sp=q.sp[i],nk=q.nk[i],head=q.head[i],jaw=q.jaw[i],lid=q.lid[i],tail=q.tail[i],scl=q.scap['l'][i],scr=q.scap['r'][i],earl=q.ear['l'][i],earr=q.ear['r'][i],root=q.root[i]); d={k:v.copy() for k,v in d.items()}
    for l in LEGS: d['f'+l]=q.foot[l][i].copy(); d['m'+l]=q.meta[l][i].copy(); d['t'+l]=q.toe[l][i].copy(); d['y'+l]=q.fyaw[l][i].copy(); d['s'+l]=np.atleast_1d(np.asarray(q.space[l],float) if np.ndim(q.space[l])==0 else q.space[l][i]); d['p'+l]=np.asarray(q.pole[l] if q.pole[l] is not None and np.ndim(q.pole[l])==1 else (q.pole[l][i] if q.pole[l] is not None else [0,0,-1. if l[0]=='f' else 1.]),float)
    return d
def seq(R,F,keys,loop=False,fps=30,lead=None):
    """{frame: pose dict} -> Quad with every channel interpolated; lead {channel prefix: frames} shifts single channels in time"""
    q=Quad(R,F,loop,fps); t=sorted(keys); K0=keys[t[0]]; c={}
    for k in K0:
        o=0 if not lead else next((v for p,v in lead.items() if k.startswith(p)),0); kk={int(np.clip(f+(o if 0<f<F-1 else 0),0,F-1)):keys[f][k].reshape(-1) for f in t}; c[k]=key(kk,F,loop).reshape((F,)+K0[k].shape)
    q.pel,q.pelr,q.sp,q.nk,q.head,q.jaw,q.lid,q.tail,q.root=[c[k] for k in('pel','pelr','sp','nk','head','jaw','lid','tail','root')]; q.scap={'l':c['scl'],'r':c['scr']}; q.ear={'l':c['earl'],'r':c['earr']}
    for l in LEGS: q.foot[l]=c['f'+l]; q.meta[l]=c['m'+l]; q.toe[l]=c['t'+l]; q.fyaw[l]=c['y'+l]; q.space[l]=c['s'+l]; q.pole[l]=c['p'+l]
    return q
def hop(q,leg,a,b,h=.12,meta=55,toe=50):
    """lift the paw between frames a..b while its target moves"""
    F=q.F; u=np.clip((np.arange(F)-a)/max(b-a,1),0,1); s=np.sin(np.pi*u); q.foot[leg][:,1]+=h*q.h*s; q.meta[leg][:,0]+=meta*s*(1-u)*1.3; q.toe[leg][:,0]+=toe*s*(1-u)*1.3; return q
def euler(Q):
    """inverse of an_rig.qeul (degrees): pitch, yaw, roll"""
    f=qrot(Q,np.array([0,0,1.])); u=qrot(Q,np.array([0,1.,0])); p=-np.arcsin(np.clip(f[...,1],-1,1)); y=np.arctan2(f[...,0],f[...,2]); r=qrot(qinv(qeul(np.degrees(p),np.degrees(y),0*p)),u); return np.degrees(np.stack([p,y,np.arctan2(r[...,0],r[...,1])],-1))
class Kit:
    def __init__(s,R,kind):
        s.R=R; s.cat=kind=='cat'; s.n=R.name; q=Quad(R,1); s.h=q.h; s.H=q.H; J=q.J; s.J=J; s.lt=J('upperarm_l')[2]-J('pelvis')[2]; s.nose=J('head')+(0,-.02*s.h/.3,.0); s.tailup=R.name in('dog_beagle','dog_mestizo','dog_terrier'); s.erect=kind=='cat' or R.name in('dog_shepherd','dog_viringo')
        s.fore=np.linalg.norm(R.t[R.ix['hand_l']])+abs(R.t[R.ix['paw_l']][1])
    def low(s,q,part):
        """height of the lowest skin of a part of the body in the pose q (first frame), taken from the real mesh"""
        P0,W=s.R.skin
        if not hasattr(s,'_pt'): g=lambda *n: W[:,[s.R.ix[x] for x in n]].sum(1)>.55; s._pt=dict(trunk=g('pelvis','spine1','spine2','chest','scapula_l','scapula_r'),head=g('head','jaw','lid_l','lid_r'),**{a+k:g(*(f'{x}_{k}' for x in n)) for k in 'lr' for a,n in(('f',('forearm','hand','paw')),('h',('shin','hock','toes')))})
        m=s._pt[part]; q.solve(); P,Q=AR.fk(q.R,q.rot,q.pw_); V=P0[m]; w=W[m]; y=np.zeros(len(V))
        for j in np.flatnonzero(w.any(0)): y+=w[:,j]*(qrot(np.broadcast_to(Q[0,j],(len(V),4)),V-s.R.wp[j])[:,1]+P[0,j,1])
        return float(np.partition(y,3)[3])
    def ground(s,q,head=None,legs=(),free=()):
        """lying poses: the trunk, the lower legs and the head of the real body rest on the ground; `free` legs only stay above it"""
        pad=getattr(s.R,'pad',-.002)
        for _ in range(5):
            q.pel[:,1]-=s.low(q,'trunk')-pad
            for l in (*legs,*free):
                d=s.low(q,l)-pad-.003
                if l in legs or d<0: _,Q=AR.fk(q.R,q.rot,q.pw_); q.foot[l]+=qrot(qinv(Q[0,q.ix['chest' if l[0]=='f' else 'pelvis']]),np.array([0,-d,0]))
        if head is not None:
            for _ in range(16):
                e=s.low(q,'head')-pad-head
                if abs(e)<.0012: break
                g=np.zeros(3)
                for i in range(3): q.nk[:,i]+=2; g[i]=(s.low(q,'head')-pad-head-e)/2; q.nk[:,i]-=2
                q.nk+=np.clip(-e*g/(g@g+2e-7),-8,8)
        return q
    def stand(s,**k): q=Quad(s.R,1); q.tl(base=-14 if s.cat else 0,curl=4 if s.cat else 0); return get(q)
    def tailw(s,q,dirs):
        """tail from world directions: [(pitch, yaw)] for tail1..6, pitch + = up, yaw + = towards the animal's right side, 0 = straight back"""
        q.solve(); _,Q=AR.fk(q.R,q.rot,q.pw_); p=Q[0,q.ix['pelvis']]
        for j,(a,y) in enumerate(dirs): w=qeul(float(a),float(y),0.); q.tail[:,j]=euler(qmul(qinv(p),w)); p=w
        return q
    def tailg(s,q,yaws,r=None,steep=48,roll=0.):
        """tail lying on the ground: world yaw per joint (0 = straight back, + = towards the animal's right); pitches are solved so that every joint rests at its own radius"""
        R=q.R; q.solve(); P,Q=AR.fk(R,q.rot,q.pw_); p=Q[0,q.ix['pelvis']]; x=P[0,q.ix['tail1']]; r=r or [k*s.h*(1.75 if s.R.name in('dog_shepherd','shepherd') else 1.) for k in(.075,.066,.062,.058,.052,.045)]; L=np.linalg.norm(R.t[q.ix['tail6']])
        for j,y in enumerate(yaws):
            t=R.t[q.ix[f'tail{j+2}']] if j<5 else R.t[q.ix['tail6']]; lo,hi=-steep-90.,steep+90.; tgt=max(r[j],x[1]-np.sin(np.radians(steep))*np.linalg.norm(t))
            for _ in range(26):
                m=(lo+hi)/2; 
                if (x+qrot(qeul(m,float(y),0.),t))[1]>tgt: hi=m
                else: lo=m
            w=qeul((lo+hi)/2,float(y),float(roll)); x=x+qrot(w,t); q.tail[:,j]=euler(qmul(qinv(p),w)); p=w
        return q
    def knee(s,q,l,y,lat=.5):
        """turn the pole of a leg until its elbow / knee has the height y"""
        sx=1 if l[1]=='l' else -1; fr=l[0]=='f'; j=q.ix[('forearm_' if fr else 'shin_')+l[1]]; lo,hi=-89.,89.
        for _ in range(22):
            m=(lo+hi)/2; a=np.radians(m); q.pole[l]=np.array([sx*lat*np.cos(a),np.sin(a),(-1 if fr else 1)*np.cos(a)]); q.solve(); P,_=AR.fk(q.R,q.rot,q.pw_)
            if P[0,j,1]>y: hi=m
            else: lo=m
        return q
    def solve_pitch(s,q,ytar,joint='upperarm_l',lo=-85,hi=20,share=-.3):
        """pelvis pitch so that `joint` reaches the height ytar"""
        def f(a): q.pelr[:,0]=a; q.sp[:,0]=a*share; q.solve(); P,_=AR.fk(q.R,q.rot,q.pw_); return P[0,q.ix[joint],1]
        for _ in range(28):
            m=(lo+hi)/2
            if f(m)>ytar: lo=m
            else: hi=m
        f((lo+hi)/2); return q
    def sit(s,look=0,headp=0):
        q=Quad(s.R,1); h=s.h; q.pel[:,1]=(.375 if s.cat else .40)*h-s.J('pelvis')[1]; s.solve_pitch(q,s.H*(1.09 if s.cat else .99),share=-.30 if s.cat else -.22); P,_=AR.fk(q.R,q.rot,q.pw_); dz=s.J('paw_l')[2]+(-.05 if s.cat else -.01)*h-P[0,q.ix['upperarm_l'],2]; q.pel[:,2]+=dz; hz=q.pel[0,2]+s.J('thigh_l')[2]
        for l,sx in(('hl',1),('hr',-1)): q.foot[l][:]=[sx*(.10 if s.cat else .16)*h,0,hz+(.44 if s.cat else .52)*h-s.J('toes_l')[2]]; q.meta[l][:]=-71 if s.cat else -84; q.fyaw[l][:]=sx*(6 if s.cat else 14); q.pole[l]=np.array([sx*.35,.45,1.])
        for l in('fl','fr'): q.foot[l][:,2]=-.02*h; q.foot[l][:,0]=(-1 if l=='fl' else 1)*(.05 if s.cat else 0)*h
        a=q.pelr[0,0]; q.nk[:,0]=-a*.30-(6 if s.cat else 0); q.head[:,0]=headp; q.head[:,1]=look; q.tl(base=-a*0+(-30 if s.cat else (-55 if s.tailup else 18))-(0),curl=(6 if s.cat else 2))
        if s.cat: s.tailg(q,(46,84,118,148,172,196))
        elif s.tailup: q.tail[:,0]=[-a-88,10,0]; q.tail[:,1:,0]=6
        else: s.tailg(q,(16,22,28,33,37,40))
        return get(q)
    def lie(s,headp=0,look=0,tuck=False,low=False):
        q=Quad(s.R,1); h=s.h; shep=s.R.name in('dog_shepherd','shepherd'); q.pel[:,1]=(.365 if s.cat else .385 if shep else .32)*h-s.J('pelvis')[1]; s.solve_pitch(q,((.31 if tuck else .35) if s.cat else .41 if shep else .36)*s.H,lo=-30,hi=30,share=-.9); P,_=AR.fk(q.R,q.rot,q.pw_); sz=P[0,q.ix['upperarm_l'],2]; hz=P[0,q.ix['thigh_l'],2]
        for l,sx in(('hl',1),('hr',-1)): q.foot[l][:]=[sx*(.17 if s.cat else .20)*h,0,hz+(.46 if s.cat else .44)*h-s.J('toes_l')[2]]; q.meta[l][:]=-71 if s.cat else -76; q.fyaw[l][:]=sx*(9 if s.cat else 12); q.pole[l]=np.array([sx*.5,.12,1.]) if s.cat else np.array([sx*.55,.9,.8])
        for l,sx in(('fl',1),('fr',-1)):
            if tuck: q.foot[l][:]=[-sx*(.06 if not s.cat else .02)*h,.045*h,sz+(.05*h if not s.cat else -.16*s.fore)-s.J('paw_l')[2]]; q.meta[l][:]=92; q.toe[l][:]=150; q.pole[l]=np.array([sx*(.9 if s.cat else .55),(.25 if s.cat else -.5),-1.])
            else: q.foot[l][:]=[sx*.02*h,0 if s.cat else .028*h,sz+s.fore*(.60 if s.cat else .86)-s.J('paw_l')[2]]; q.meta[l][:]=-80 if s.cat else -76; q.pole[l]=np.array([sx*.30,-.9,-1.])
        [s.knee(q,l,(.27 if s.cat else .31)*h,.55) for l in('hl','hr')]; [s.knee(q,l,(.12 if tuck else .088)*h,.8 if tuck else .35) for l in('fl','fr')]
        s.ground(q); q.nk[:,0]=(6 if not low else 46); q.head[:,0]=headp; q.head[:,1]=look; a=q.pelr[0,0]
        if s.cat: s.tailg(q,(30,62,98,132,160,182) if not tuck else (34,74,114,148,176,202))
        elif s.tailup: q.tail[:,0]=[-a-84,14,0]; q.tail[:,1:,0]=6; q.tail[:,1:,1]=6
        else: s.tailg(q,(12,17,22,27,31,34))
        return get(q)
    def side(s):
        """asleep on the right side"""
        q=Quad(s.R,1); h=s.h; q.pelr[:]=[0,0,84]; q.pel[:,1]=.26*h-s.J('pelvis')[1]; q.sp[:]=[10,-6,-4]; q.nk[:]=[24,-4,0]; q.head[:]=[14,0,86]
        for l in LEGS: q.space[l]=1.
        q.foot['fl'][:]=[-.11*h,.18*h,.22*h]; q.meta['fl'][:]=22; q.toe['fl'][:]=34; q.foot['fr'][:]=[.06*h,.10*h,.34*h]; q.meta['fr'][:]=10; q.toe['fr'][:]=24
        q.foot['hl'][:]=[-.10*h,.16*h,.24*h]; q.meta['hl'][:]=-14; q.toe['hl'][:]=20; q.foot['hr'][:]=[.04*h,.08*h,.10*h]; q.meta['hr'][:]=4; q.toe['hr'][:]=24
        if s.cat: q.tail[:,0]=[-20,0,0]; q.tail[:,1:,0]=-9
        elif s.tailup: q.tail[:,0]=[-80,0,0]; q.tail[:,1:,0]=2
        else: q.tail[:,0]=[26,0,0]; q.tail[:,1:,0]=4
        q.lid[:]=s.shut(); s.ground(q,head=.006 if s.tailup else .001,legs=('fr','hr'),free=('fl','hl'))
        if s.cat: s.tailg(q,(16,26,34,38,34,24))
        else: s.tailg(q,(10,16,22,26,28,28))
        return get(q)
    def curl(s):
        """curled up on the right flank, nose at the tail"""
        q=Quad(s.R,1); h=s.h; q.pelr[:]=[0,0,62]; q.pel[:,1]=.28*h-s.J('pelvis')[1]; ax=np.array([np.sin(np.radians(62)),-np.cos(np.radians(62)),0]); bend=lambda th: euler(np.r_[ax*np.sin(np.radians(th/3)/2),np.cos(np.radians(th/3)/2)])*3; q.sp[:]=bend(100. if not s.cat else 110.); q.nk[:]=bend(70. if not s.cat else 75.)*np.array([1,1,.7])
        for l in LEGS: q.space[l]=1.
        q.foot['fl'][:]=[-.32*h,.44*h,.02*h]; q.meta['fl'][:]=74; q.toe['fl'][:]=96; q.foot['fr'][:]=[-.02*h,.44*h,.06*h]; q.meta['fr'][:]=74; q.toe['fr'][:]=96; q.foot['hl'][:]=[-.24*h,.50*h,.52*h]; q.meta['hl'][:]=-70; q.toe['hl'][:]=-56; q.foot['hr'][:]=[-.04*h,.46*h,.54*h]; q.meta['hr'][:]=-70; q.toe['hr'][:]=-56
        q.lid[:]=s.shut(); q.headw=0; q.solve(); _,Q=AR.fk(q.R,q.rot,q.pw_); q.head[:]=euler(qmul(Q[:,q.ix['neck2']],qeul(30.,-16.,0.)))[0]; q.headw=1; s.ground(q,head=(.18 if s.cat else .12)*h,free=LEGS); s.tailg(q,(66,104,134,158,184,210) if s.cat else (60,92,120,146,172,196)); return get(q)
    def shut(s): return 58. if s.cat else 5.
    def headdown(s,y,k=.5,pose=None,z=0.):
        """neck + shoulders lowered until the muzzle is at the height y"""
        q=seq(s.R,1,{0:pose or s.stand()}); jaw=s.J('jaw'); hd=s.J('head'); tip=np.array([0,jaw[1]-hd[1]-.02*s.h,(.36 if s.cat else .34)*s.h]); tip=getattr(s.R,'tip',tip); lo,hi=-20.,120.
        def f(a): q.nk[:,0]=a; q.head[:,0]=(22+a*.22) if s.cat else 26+a*.24; q.sp[:,0]=a*.10; q.solve(); P,Q=AR.fk(q.R,q.rot,q.pw_); return (P[0,q.ix['head']]+qrot(Q[0,q.ix['head']],tip))[1]
        for _ in range(26):
            m=(lo+hi)/2
            if f(m)>y: lo=m
            else: hi=m
        return get(q)
    def crouch(s,k=.3,fwd=0.):
        q=Quad(s.R,1); q.pel[:]=[0,-k*s.h,fwd*s.h]; q.pelr[:,0]=0; q.tl(base=-12 if s.cat else 0,curl=3 if s.cat else 0); return get(q)
def mod(p,**k):
    p={a:np.array(b,float) for a,b in p.items()}
    for a,v in k.items():
        if a.startswith('d_'): p[a[2:]]=p[a[2:]]+np.asarray(v,float)
        else: p[a]=np.broadcast_to(np.asarray(v,float),p[a].shape).copy()
    return p
def breathe(q,cyc,amp=1.,seed=1,ears=True,tail=1.):
    F=q.F; x=2*np.pi*np.arange(F)/F; b=np.sin(cyc*x); q.pel[:,1]+=.004*q.h*amp*b; q.sp[:,0]+=.7*amp*b; q.nk[:,0]-=.5*amp*b
    if ears:
        r=np.random.default_rng(seed)
        for k in 'lr':
            c=r.integers(int(F*.1),int(F*.85)); w=np.exp(-((np.arange(F)-c)/2.2)**2); q.ear[k][:,1]+=22*w; q.ear[k][:,2]+=-10*w; c=r.integers(int(F*.1),int(F*.85)); q.ear[k][:,1]+=-14*np.exp(-((np.arange(F)-c)/7.)**2)
    if tail:
        for j in range(6): q.tail[:,j,1]+=tail*(1.5+1.1*j)*np.sin(x*1-.55*j+seed); q.tail[:,j,0]+=tail*.8*np.sin(2*x-.5*j+seed*2)
    return q
def blink(q,at,shut):
    for f in at: w=np.exp(-((np.arange(q.F)-f)/1.7)**2); q.lid[:]=np.maximum(q.lid,shut*w[:,None])
    return q
def wag(q,amp,cyc,hip=1.):
    x=2*np.pi*cyc*np.arange(q.F)/q.F
    for j in range(6): q.tail[:,j,1]+=amp*(.5 if j==0 else .28)*np.sin(x-.55*j)
    q.pelr[:,1]+=hip*3*np.sin(x+.6); q.sp[:,1]-=hip*3.*np.sin(x+.6); return q
def quad_clips(R,kind):
    s=Kit(R,kind); cat=s.cat; n=R.name; O=[]; A=lambda q,nm,tags='',**k: O.append(q.out(f'{n}_{nm}',f'{kind} {tags}',action=nm,**k)); GT=lambda nm,**k: O.append(dict(gait(R,f'{n}_{nm}',nm,cat=cat,**k),action=nm)); big=n in('dog_shepherd','dog_viringo'); sh=s.shut()
    # ------------------------------------------------------------ gaits
    tw=dict(base=-10,curl=6,wave=3) if cat else dict(base=0,wave=3.5)
    GT('walk',Fr=.17,lam=1.42,duty=(.63,.62),ph=(.22,.72,0,.5),lift=(.20,.17),tail=tw,width=.42 if cat else .62,headp=4,bob=.012,neckp=8 if cat else 4,swp=1.25 if cat else 1.,tags='loco walk',crouch=.02)
    GT('walk_slow',Fr=.055,lam=1.02,duty=(.70,.70),ph=(.24,.74,0,.5),lift=(.15,.12),tail=tw,width=.5 if cat else .7,headp=8,bob=.008,neckp=14,tags='loco walk slow',crouch=.02)
    GT('trot',Fr=.85,lam=2.28,duty=(.44,.44),ph=(.5,0,0,.5),lift=(.24,.20),tail=dict(base=12 if cat else 4,curl=4 if cat else 0,wave=3),width=.45 if cat else .6,headp=2,bob=.030,phs=-.03,neckp=2,swp=.6,tags='loco trot run',crouch=.03)
    GT('run',Fr=3.9,lam=4.1,duty=(.27,.27),ph=(.52,.62,.02,.12),lift=(.42,.24) if cat else (.42,.28),tail=dict(base=(16 if cat else -46 if s.tailup else 40),curl=3,wave=2),width=.5,headp=4,bob=.055,bobc=1,pitch=1.,spine=40. if cat else 28.,phs=.30,neckp=6,crouch=.04 if cat else .06,meta_f=(-26,2,46,100),meta_h=(-34,0,50,40),tags='loco run gallop')
    GT('sprint',Fr=9.,lam=5.6,duty=(.20,.20),ph=(.50,.60,.0,.10),lift=(.46,.26) if cat else (.46,.30),tail=dict(base=(22 if cat else -58 if s.tailup else 52),curl=2,wave=2),width=.45,headp=4,bob=.070,bobc=1,pitch=1.,spine=54. if cat else 38.,phs=.30,neckp=10,crouch=.07 if cat else .09,meta_f=(-30,0,52,104),meta_h=(-40,0,56,36),tags='loco run gallop sprint')
    if cat: GT('stalk',Fr=.03,lam=.92,duty=(.76,.76),ph=(.25,.75,0,.5),lift=(.13,.10),tail=dict(base=-16,curl=3,wave=4),width=.35,headp=6,bob=.004,neckp=34,crouch=.30,swp=1.3,tags='loco stalk hunt crouch',meta_f=(-26,10,40,70),meta_h=(-44,-30,20,30))
    else: GT('sniff_walk',Fr=.10,lam=1.2,duty=(.66,.66),ph=(.24,.74,0,.5),lift=(.16,.14),tail=dict(base=4,wave=9),width=.65,headp=40,bob=.008,neckp=74 if not big else 82,tags='loco walk sniff',crouch=.05)
    st,sit=s.stand(),s.sit(); lie=s.lie(); 
    # ------------------------------------------------------------ standing
    F=150; q=seq(R,F,{0:mod(st,d_head=(4,-6,0)),38:mod(st,d_head=(2,26,0),d_nk=(0,12,0),d_pel=(.02*s.h,-.004*s.h,0)),70:mod(st,d_head=(6,22,3),d_nk=(2,10,0)),104:mod(st,d_head=(0,-24,-2),d_nk=(0,-12,0),d_pel=(-.02*s.h,-.004*s.h,0))},True); breathe(q,4,1.,3); blink(q,[22,24,90,140],sh); A(q,'idle','idle stand')
    if not cat:
        F=60; q=seq(R,F,{0:mod(st,d_head=(-4,0,0),d_nk=(-4,0,0))},True); breathe(q,6 if False else 4,1.4,5); q.jaw[:]=0; wag(q,34,5 if not big else 4,1.2); q.jaw[:,0]=9+2*np.sin(2*np.pi*8*np.arange(F)/F); A(q,'idle_happy','idle stand tail wag pant')
        F=40; q=Quad(R,F,True); q.additive=True; wag(q,30,3 if big else 4,1.); O.append(dict(q.out(f'{n}_wag',f'{kind} additive tail wag',action='wag'),additive=True))
        q=seq(R,40,{0:mod(st,d_nk=(-6,0,0))},True); x=np.arange(40)/40*2*np.pi; q.jaw[:,0]=13+3*np.sin(8*x); q.sp[:,0]+=1.4*np.sin(8*x); breathe(q,8,1.,9,ears=False); A(q,'pant','idle stand pant')
        F=44; b0=mod(st,d_nk=(-10,0,0),d_head=(-12,0,0)); b1=mod(st,d_nk=(-20,0,0),d_head=(-24,0,0),d_pel=(0,.015*s.h,.03*s.h),d_sp=(-5,0,0),jaw=26); ks={0:b0}
        for f in(8,22): ks|={f-3:mod(b0,d_sp=(2,0,0),d_pel=(0,-.02*s.h,0)),f:b1,f+2:b1,f+6:b0}
        ks[43]=b0; q=seq(R,F,ks); [q.ear[k].__setitem__((slice(None),0),-8) for k in 'lr']; wag(q,8,3,.4); A(q,'bark','bark alert',events={'bark':[8,22]})
        q=seq(R,90,{0:mod(st,d_nk=(30,0,0),d_head=(8,0,0),d_pel=(0,-.06*s.h,-.03*s.h),jaw=6)},True); x=np.arange(90)/90*2*np.pi; q.head[:,2]+=1.2*np.sin(14*x); q.jaw[:,0]+=2*np.sin(11*x); [q.ear[k].__setitem__((slice(None),0),18) for k in 'lr']; breathe(q,3,1.2,4,ears=False,tail=.3); A(q,'growl','threat growl idle')
        F=90; d=s.headdown(.03*s.h/.3); q=seq(R,F,{0:d,30:mod(d,d_nk=(0,12,0),d_head=(0,16,0)),60:mod(d,d_nk=(0,-12,0),d_head=(0,-16,0))},True); x=np.arange(F)/F*2*np.pi; q.head[:,0]+=2.2*np.sin(12*x); wag(q,14,4,.5); A(q,'sniff','sniff ground idle')
        F=64; q=seq(R,F,{0:st,10:mod(st,d_pel=(0,-.03*s.h,0),d_nk=(16,0,0),d_head=(10,0,0)),54:mod(st,d_pel=(0,-.03*s.h,0),d_nk=(10,0,0),d_head=(6,0,0)),63:st}); e=np.clip(np.minimum((np.arange(F)-9)/5,(56-np.arange(F))/14),0,1); x=2*np.pi*np.arange(F)/6.; q.head[:,2]+=34*e*np.sin(x); q.nk[:,2]+=16*e*np.sin(x-.4); q.sp[:,2]+=16*e*np.sin(x-1.3); q.pelr[:,2]+=12*e*np.sin(x-2.3)
        for k,g in(('l',1),('r',-1)): q.ear[k][:,2]+=g*50*e*np.sin(x-.7); q.ear[k][:,0]+=20*e*np.cos(x-.7)
        for j in range(6): q.tail[:,j,1]+=16*e*np.sin(x-2.8-.5*j)
        A(q,'shake','shake wet fidget')
        F=90; lg=mod(st,d_pel=(.07*s.h,.0,-.02*s.h),d_pelr=(-3,0,-16),d_sp=(2,0,12)); lg['fhl']=np.array([.42*s.h,.62*s.h,.08*s.h]); lg['mhl']=np.array([-46.]); lg['thl']=np.array([20.]); lg['phl']=np.array([1.,.35,.5]); lg['head']=np.array([6,-24,0.]); q=seq(R,F,{0:st,16:lg,66:lg,84:st,89:st}); A(q,'pee','leg lift mark',events={'start':18,'stop':64})
    d=s.headdown((.09 if cat else .10)*s.h,pose=mod(s.crouch(.20,.12),d_pelr=(13,0,0),d_sp=(-5,0,0)) if cat else mod(s.crouch(.12,.12),d_pelr=(11,0,0),d_sp=(-3,0,0))); F=80; q=seq(R,F,{0:d},True); x=2*np.pi*np.arange(F)/F; ch=np.sin(8*x); q.jaw[:,0]=6+6*ch; q.head[:,0]+=2.2*np.sin(8*x+.7); q.head[:,1]+=noise(F,(1,2),4,7); q.nk[:,0]+=2.*noise(F,(1,3),6); breathe(q,3,.7,8,tail=.7); 
    if not cat: wag(q,10,5,.3)
    A(q,'eat','eat feed idle')
    d=s.headdown(.05*s.h,pose=mod(s.crouch(.23,.12),d_pelr=(14,0,0),d_sp=(-5,0,0)) if cat else mod(s.crouch(.14,.12),d_pelr=(12,0,0),d_sp=(-3,0,0))); q=seq(R,60,{0:d},True); x=2*np.pi*np.arange(60)/60; q.jaw[:,0]=5+3.5*np.sin(10*x); q.head[:,0]+=1.4*np.sin(10*x); breathe(q,2,.7,8,tail=.5); A(q,'drink','drink idle')
    # ------------------------------------------------------------ down and up again
    F=140; q=seq(R,F,{0:mod(sit,d_head=(0,-8,0)),40:mod(sit,d_head=(-3,28,0),d_nk=(0,14,0)),76:mod(sit,d_head=(5,20,4),d_nk=(4,8,0)),108:mod(sit,d_head=(0,-26,0),d_nk=(0,-12,0))},True); breathe(q,4,1.1,7,tail=.6 if cat else .4); blink(q,[30,33,96],sh)
    if cat: q.tail[:,4:,1]+=9*np.sin(4*2*np.pi*np.arange(F)/F)[:,None]*np.array([.5,1.])
    A(q,'sit','sit idle')
    if not cat: q=seq(R,60,{0:mod(sit,d_head=(-6,0,0))},True); breathe(q,4,1.2,3); wag(q,40,5,.4); q.jaw[:,0]=8; A(q,'sit_wag','sit idle tail wag beg')
    F=26 if cat else 30; m=mod(st,d_pel=(0,-.30*s.h,.10*s.h),d_pelr=(-14,0,0)); q=seq(R,F,{0:st,F-3:sit,F-1:sit},lead=dict(head=-2)); [hop(q,l,a,a+7,.09) for l,a in(('hl',5),('hr',11))]; A(q,'sit_down','sit transition',hold=True,next='sit'); q=seq(R,F,{0:sit,2:sit,F-1:st}); [hop(q,l,a,a+7,.10) for l,a in(('hl',10),('hr',15))]; A(q,'sit_up','sit transition stand')
    F=150; l0=mod(lie,d_head=(0,-10,0)); q=seq(R,F,{0:l0,50:mod(lie,d_head=(2,24,0),d_nk=(2,12,0)),100:mod(lie,d_head=(6,4,2),d_nk=(6,0,0))},True); breathe(q,4,1.4,11,tail=.4); blink(q,[20,23,110],sh); A(q,'lie','lie idle rest')
    F=34; q=seq(R,F,{0:st,8:mod(st,d_pel=(0,-.12*s.h,-.04*s.h)),F-3:lie,F-1:lie}); [hop(q,l,a,a+8,.08) for l,a in(('hl',10),('hr',15),('fl',12),('fr',18))]; A(q,'lie_down','lie transition',hold=True,next='lie'); F=30; q=seq(R,F,{0:lie,3:lie,F-1:st}); [hop(q,l,a,a+8,.08) for l,a in(('fl',5),('fr',10),('hl',12),('hr',17))]; A(q,'lie_up','lie transition stand')
    slp=s.side(); F=120; q=seq(R,F,{0:slp},True); breathe(q,2,3.2,13,ears=True,tail=.25); q.foot['fl'][:,1]+=.03*s.h*np.exp(-((np.arange(F)-70)/3.)**2); A(q,'sleep_side','lie sleep idle')
    cu=s.curl(); q=seq(R,120,{0:cu},True); breathe(q,2,3.0,15,ears=True,tail=.1); A(q,'sleep_curl','lie sleep idle'); 
    lw=s.lie(headp=12,low=True); lw['lid'][:]=sh; q=seq(R,120,{0:lw},True); breathe(q,2,2.4,17,tail=.2); A(q,'doze','lie sleep idle')
    dd=mod(slp); q=seq(R,2,{0:dd,1:dd},True); q.jaw[:]=6; q.lid[:]=sh*.45; A(q,'dead','dead lie pose'); F=22; q=seq(R,F,{0:st,6:mod(st,d_pel=(.05*s.h,-.18*s.h,0),d_pelr=(4,0,18)),17:dd,F-1:dd}); A(q,'death','death fall',hold=True,next='dead')
    # stretch (play bow), scratch, jump, turns, hit
    bow=mod(st,d_pel=(0,-.02*s.h,-.10*s.h),d_pelr=(20,0,0),d_sp=(6,0,0)); bow['ffl']=np.array([0,0,.42*s.h]); bow['ffr']=np.array([0,0,.42*s.h]); bow['mfl'][:]=-52; bow['mfr'][:]=-52; bow['nk']=np.array([-34,0,0.]); bow['head']=np.array([-16,0,0.]); F=76; q=seq(R,F,{0:st,16:mod(bow,d_nk=(20,0,0)),30:mod(bow,jaw=22 if cat else 18),44:bow,64:st,75:st}); [hop(q,l,a,a+9,.07) for l,a in(('fl',3),('fr',8),('fl',52),('fr',57))]; q.lid[:]=np.maximum(q.lid,sh*np.exp(-((np.arange(F)-32)/8.)**2)[:,None]); A(q,'stretch','stretch fidget playbow')
    F=70; sc=mod(sit,d_pelr=(0,0,-13),d_sp=(6,16,4),d_nk=(16,34,0)); sc['head']=np.array([20,52,34.]); sc['shl'][:]=0; hd=s.J('head'); 
    q0=seq(R,1,{0:sc}); q0.solve(); P,_=AR.fk(R,q0.rot,q0.pw_); nk=(P[0,R.ix['neck2']]*.55+P[0,R.ix['head']]*.45)+np.array([.36,-.06,-.02])*s.h; hp=P[0,R.ix['thigh_l']]; mv=np.array([.10,.30,.02])*s.h; rl=np.linalg.norm(R.t[R.ix['shin_l']])+np.linalg.norm(R.t[R.ix['hock_l']]); v=nk-mv*0-hp; me=qrot(qax('x',-150.),s.J('hock_l')-s.J('toes_l')); C=nk+me; C=hp+(C-hp)*min(1,.96*rl/np.linalg.norm(C-hp)); sc['fhl']=C-me-s.J('toes_l'); sc['mhl'][:]=-150; sc['thl'][:]=-130; sc['phl']=np.array([1.,.2,.9])
    if cat or not s.tailup: q0=seq(R,1,{0:sc}); s.tailg(q0,(46,84,118,148,172,196) if cat else (16,22,28,33,37,40)); sc['tail']=q0.tail[0].copy()
    q=seq(R,F,{0:sit,14:sc,54:sc,66:sit,69:sit}); e=np.clip(np.minimum((np.arange(F)-13)/4,(56-np.arange(F))/4),0,1); x=2*np.pi*np.arange(F)/5.; q.foot['hl'][:,1]+=.075*s.h*e*np.sin(x); q.foot['hl'][:,2]+=.05*s.h*e*np.cos(x); q.head[:,2]+=2.4*e*np.sin(x); q.lid[:]=np.maximum(q.lid,.6*sh*e[:,None]); A(q,'scratch','scratch fidget sit')
    for sg,nm in((1,'turn_l'),(-1,'turn_r')):
        F=30; q=seq(R,F,{0:mod(st,d_head=(0,0,0)),12:mod(st,d_sp=(0,sg*20,0),d_nk=(0,sg*16,0)),F-1:st}); yw=key({0:0,6:14,22:78,29:90},F)[:,0]*sg; q.root[:,3]=np.radians(yw); q.head[:,1]+=sg*18*np.sin(np.pi*np.arange(F)/(F-1))
        for i,l in enumerate(('fl','hr','fr','hl') if sg>0 else ('fr','hl','fl','hr')):   # paws planted in the world while the body turns above them, two steps each
            b=s.J('paw_l' if l[0]=='f' else 'toes_l')*[1 if l[1]=='l' else -1,1,1]; a0=2+i*3; t=np.zeros(F); f=np.arange(F); t+=44*smooth((f-a0)/6)+46*smooth((f-a0-13)/6); d=np.radians(t*sg)-q.root[:,3]; w=np.stack([b[0]*np.cos(d)+b[2]*np.sin(d),0*d,-b[0]*np.sin(d)+b[2]*np.cos(d)],1); q.foot[l]=w-[b[0],0,b[2]]; q.fyaw[l]=np.degrees(d)[:,None]; hop(q,l,a0,a0+6,.12); hop(q,l,a0+13,a0+19,.12)
        A(q,nm,'turn step',rootEnd=(0,0,0,sg*np.pi/2))
    # jump: up on something 'height' m high (root carries the arc), and down.  Paws stay planted until the leg is stretched, travel in body space while airborne and plant again on the other level
    H=.85 if cat else .55; h=s.h; sm3=lambda c: np.convolve(np.r_[c[:1],c,c[-1:]],[.25,.5,.25],'valid')
    def air(q,T1,T2,off,on,hgt,D,fore,hind):
        """planted / flying / planted targets; fore, hind: [(phase, x-free y, z, meta, toe)] in hip heights, body space"""
        F=q.F; f=np.arange(F); q.root[:,1]=sm3(q.root[:,1]); q.root[:,2]=sm3(q.root[:,2])
        for i,l in enumerate(LEGS):
            k=0 if l[0]=='f' else 1; a0,a1=off[k]+(i%2),on[k]+(i%2); a=np.clip((f-a0)/max(a1-a0,1),0,1); fly=(f>a0)&(f<a1); w=np.clip(np.minimum((f-a0)/2.,(a1-f)/2.),0,1); w=w*w*(3-2*w); c=np.array((fore,hind)[k],float); g=PchipI(c[:,0],c[:,1:],axis=0)(a); up=f>=(a0+a1)/2; plant=np.stack([0*a,np.where(up,hgt,0)-q.root[:,1],np.where(up,D,0)-q.root[:,2]],1); q.foot[l]=plant*(1-w)[:,None]+np.stack([0*a,g[:,0]*h,g[:,1]*h],1)*w[:,None]; q.space[l]=w[:,None]; q.meta[l]=q.meta[l]*(1-w)[:,None]+(g[:,2]*w)[:,None]; q.toe[l]=q.toe[l]*(1-w)[:,None]+(g[:,3]*w)[:,None]
        return q
    cr=s.crouch(.38,-.06); cr['nk'][0]=-18; cr['head'][0]=-28; cr['tail'][:,0]+=-6; T1=11; T2=22; F=38; D=.55 if cat else .80; tup=np.zeros((6,3)); tup[0,0]=34 if s.cat else 0 if s.tailup else 26; q=seq(R,F,{0:st,6:cr,8:mod(cr,d_pelr=(-10,0,0),d_tail=tup*.8),T1:mod(st,pelr=(-48,0,0),d_pel=(0,.10*h,.05*h),d_sp=(-10,0,0),d_nk=(10,0,0),d_tail=tup),T1+5:mod(st,pelr=(-26,0,0),d_sp=(24,0,0)),T2:mod(st,pelr=(-8,0,0),d_pel=(0,-.04*h,0),d_sp=(18,0,0)),T2+5:mod(s.crouch(.26),d_sp=(8,0,0)),F-1:st})
    f=np.arange(F); u=np.clip((f-T1)/(T2-T1),0,1); q.root[:,1]=np.where(u>=1,H,H*u*(2.05-1.05*u)); q.root[:,2]=D*u; air(q,T1,T2,(T1-4,T1),(T2,T2+3),H,D,[(0,0,0,0,0),(.45,.40,.16,64,70),(.8,.22,.56,-10,10),(1,.10,.44,-30,-10)],[(0,-.04,-.34,40,40),(.3,.10,-.42,46,40),(.7,.42,.26,-30,14),(1,.14,.30,-40,-6)]); A(q,'jump_up','jump action air',height=H,rootEnd=(0,H,D,0),events={'takeoff':T1,'land':T2})
    F=36; T1,T2=10,19; q=seq(R,F,{0:st,T1-3:mod(st,pelr=(16,0,0),d_pel=(0,-.16*h,.10*h),d_nk=(20,0,0)),T1+2:mod(st,pelr=(30,0,0),d_pel=(0,-.02*h,.06*h),d_sp=(-12,0,0),d_nk=(-8,0,0)),T2:mod(st,pelr=(20,0,0),d_pel=(0,.14*h,0),d_sp=(6,0,0),d_nk=(-12,0,0)),T2+4:mod(s.crouch(.24),pelr=(8,0,0),d_nk=(6,0,0)),T2+7:mod(s.crouch(.22),pelr=(0,0,0)),F-1:st}); f=np.arange(F); u=np.clip((f-T1)/(T2-T1),0,1); q.root[:,1]=np.where(u>=1,-H,H*(.10*4*u*(1-u))-H*u*u); q.root[:,2]=D*u
    air(q,T1,T2,(T1-1,T1+2),(T2,T2+4),-H,D,[(0,0,.04,10,20),(.4,.16,.42,10,30),(1,-.02,.30,-24,-10)],[(0,-.04,-.32,40,40),(.35,.16,-.36,46,40),(.75,.34,.20,-20,10),(1,.06,.24,-34,-6)]); A(q,'jump_down','jump action air',height=-H,rootEnd=(0,-H,D,0),events={'takeoff':T1,'land':T2})
    q=seq(R,24,{0:st,4:mod(s.crouch(.16),d_pelr=(0,12,8),d_sp=(6,-14,0),d_nk=(14,-20,0),jaw=18),12:mod(s.crouch(.10,-.06),d_nk=(8,10,0)),23:st}); [q.ear[k].__setitem__((slice(None),0),-30*np.exp(-((np.arange(24)-6)/6.)**2)) for k in 'lr']; A(q,'hit','hit reaction',events={'pain':3})
    b=mod(sit,d_nk=(-14,0,0)); b['head']=np.array([-24,0,0.]); 
    if cat:
        # ---- cat specials
        F=60; q=seq(R,F,{0:mod(sit,d_head=(-4,0,0)),12:mod(b,jaw=0),18:mod(b,jaw=24,d_head=(-6,0,0)),30:mod(b,jaw=20),40:mod(b,jaw=0),59:mod(sit,d_head=(-4,0,0))}); A(q,'meow','meow sit call',events={'meow':17}); F=48; q=seq(R,F,{0:st,10:mod(st,d_nk=(-14,0,0),head=(-20,0,0)),16:mod(st,d_nk=(-18,0,0),head=(-26,0,0),jaw=24),26:mod(st,d_nk=(-16,0,0),head=(-24,0,0),jaw=18),34:mod(st,d_nk=(-6,0,0)),47:st}); A(q,'meow_stand','meow stand call',events={'meow':15})
        # licking a fore paw and wiping the face
        lk=mod(sit,d_nk=(30,-10,0),d_sp=(4,0,0)); lk['head']=np.array([38,-14,8.]); q0=seq(R,1,{0:lk}); q0.solve(); P,Q=AR.fk(R,q0.rot,q0.pw_); mo=P[0,R.ix['head']]+qrot(Q[0,R.ix['head']],np.array([0,-.10,.36])*s.h); lk['ffl']=mo-s.J('paw_l'); lk['mfl'][:]=108; lk['tfl'][:]=70; lk['pfl']=np.array([.6,-.8,-.5]); wp=mod(lk,d_head=(14,-26,20)); wp['ffl']=mo-s.J('paw_l')+np.array([.05,.24,-.16])*s.h; F=110; q=seq(R,F,{0:sit,16:lk,54:lk,64:wp,72:lk,80:wp,88:lk,96:lk,109:sit}); e=np.clip(np.minimum((np.arange(F)-15)/3,(56-np.arange(F))/3),0,1); x=2*np.pi*np.arange(F)/9; q.head[:,0]+=9*e*np.sin(x); q.jaw[:,0]+=5*e*(1+np.sin(x+1)); q.lid[:]=np.maximum(q.lid,.6*sh*np.clip(np.minimum((np.arange(F)-12)/6,(100-np.arange(F))/6),0,1)[:,None]); A(q,'groom','groom lick sit')
        gf=mod(sit,d_sp=(10,54,-10),d_nk=(26,62,0),d_pelr=(0,-8,0)); gf['head']=np.array([44,146,-20.]); F=90; q=seq(R,F,{0:sit,18:gf,70:gf,89:sit}); e=np.clip(np.minimum((np.arange(F)-18)/4,(70-np.arange(F))/4),0,1); x=2*np.pi*np.arange(F)/11; q.head[:,0]+=11*e*np.sin(x); q.jaw[:,0]+=5*e; q.lid[:]=np.maximum(q.lid,.55*sh*e[:,None]); A(q,'groom_flank','groom lick sit')
        lf=s.lie(tuck=True,headp=4); q=seq(R,150,{0:lf,75:mod(lf,d_head=(4,10,0))},True); breathe(q,4,1.6,21,tail=.15); q.lid[:]=np.maximum(q.lid,.45*sh); A(q,'loaf','lie idle rest'); 
        ar=mod(st,d_pel=(0,.16*s.h,0),d_pelr=(-36,0,0),d_sp=(76,0,0),d_nk=(-34,0,0)); ar['head']=np.array([14,24,0.]); ar['tail'][:,0]=[118,-6,-4,2,6,8]; ar['jaw'][:]=20; ar['earl']=np.array([-20,-60,-20.]); ar['earr']=np.array([-20,-60,-20.]); [ar['f'+l].__setitem__(2,(-.16 if l[0]=='f' else .16)*s.h) for l in LEGS]; q=seq(R,44,{0:st,7:ar,43:ar}); A(q,'arch','threat hiss fear arch',hold=True,events={'hiss':8}); q=seq(R,60,{0:ar},True); breathe(q,3,2.,23,ears=False,tail=.6); A(q,'arch_idle','threat hiss fear arch idle')
        pt=mod(st,d_pel=(0,.03*s.h,0),d_pelr=(3,0,0),d_nk=(-10,0,0)); pt['tail'][:,0]=[74,3,3,2,-14,-20]; pt['head']=np.array([-22,0,0.]); F=80; q=seq(R,F,{0:pt,20:mod(pt,d_head=(-6,16,14),d_nk=(0,8,0),d_pel=(.03*s.h,.02*s.h,0)),42:mod(pt,d_head=(4,-6,0)),62:mod(pt,d_head=(-4,-18,-14),d_nk=(0,-8,0),d_pel=(-.03*s.h,.02*s.h,0))},True); breathe(q,5,.8,25); q.lid[:]=np.maximum(q.lid,.75*sh); A(q,'petted','petted purr stand idle friendly')
        F=50; rb=mod(pt,d_pelr=(0,0,8),d_sp=(0,12,0),d_nk=(0,-20,0)); rb['head']=np.array([-10,-30,-26.]); q=seq(R,F,{0:pt,16:rb,32:mod(rb,d_head=(0,40,30),d_nk=(0,24,0)),49:pt}); A(q,'rub','rub friendly stand'); pw=mod(sit,d_pelr=(-3,0,0)); pw['ffr']=np.array([.02*s.h,.86*s.h,.34*s.h]); pw['mfr'][:]=16; pw['tfr'][:]=40; pw['pfr']=np.array([-.4,-.9,-.3]); F=30; q=seq(R,F,{0:sit,9:pw,12:mod(pw,d_ffr=(.12*s.h,-.14*s.h,.18*s.h),d_head=(6,0,0)),17:mod(pw,d_ffr=(.02*s.h,-.30*s.h,.05*s.h)),29:sit}); A(q,'swat','swat paw attack play sit',events={'hit':12})
        F=48; kn=mod(st,d_pel=(0,-.10*s.h,0),d_nk=(10,0,0)); q=seq(R,F,{0:kn},True); x=2*np.pi*np.arange(F)/F*2
        for l,p in(('fl',0),('fr',np.pi)): g=np.maximum(0,np.sin(x+p)); q.foot[l][:,1]+=.13*s.h*g; q.meta[l][:,0]+=36*g; q.toe[l][:,0]+=30*g; q.foot[l][:,2]+=.10*s.h
        q.lid[:]=.6*sh; A(q,'knead','knead friendly idle')
        cr=s.crouch(.34); cr['nk'][0]=26; q=seq(R,60,{0:cr},True); x=2*np.pi*np.arange(60)/60; q.pelr[:,1]+=3*np.sin(3*x); q.tail[:,3:,1]+=12*np.sin(3*x)[:,None]; A(q,'crouch','hunt crouch idle fear')
    else:
        F=60; pg=mod(sit,d_head=(-10,0,0)); pg['ffr']=np.array([.02*s.h,.52*s.h,.40*s.h]); pg['mfr'][:]=-30; pg['tfr'][:]=10; pg['pfr']=np.array([-.3,-.9,-.4]); q=seq(R,F,{0:sit,12:pg,20:mod(pg,d_ffr=(0,-.10*s.h,.04*s.h)),28:pg,44:pg,59:sit}); wag(q,26,5,.3); A(q,'paw','paw beg sit friendly'); hw=mod(sit,d_nk=(-34,0,0),jaw=12); hw['head']=np.array([-56,0,0.]); F=80; q=seq(R,F,{0:sit,14:hw,60:hw,79:sit}); q.jaw[:,0]+=3*np.sin(np.arange(F)*.5)*(q.jaw[:,0]>8); A(q,'howl','howl sit',events={'howl':14})
        pt=mod(st,d_nk=(-4,0,0)); pt['head']=np.array([-14,0,0.]); F=70; q=seq(R,F,{0:pt,20:mod(pt,d_head=(0,12,10)),45:mod(pt,d_head=(-4,-10,-8))},True); breathe(q,5,.8,25); wag(q,34,6,1.2); q.lid[:]=np.maximum(q.lid,.5*sh); [q.ear[k].__setitem__((slice(None),0),14) for k in 'lr']; A(q,'petted','petted friendly stand idle tail wag'); at=mod(st,d_pel=(0,-.05*s.h,.18*s.h),d_pelr=(-6,0,0),d_nk=(10,0,0),jaw=32); F=26; q=seq(R,F,{0:st,6:mod(s.crouch(.14,-.08),jaw=10),11:at,13:mod(at,jaw=2),18:mod(st,d_nk=(6,0,0),jaw=3),25:st}); A(q,'bite','attack bite',events={'hit':12})
    return O
