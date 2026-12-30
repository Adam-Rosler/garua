"""Quadruped motion: foot-locked procedural gaits and keyed actions on the canonical quad rig (cats, dogs).  Everything is expressed relative to the class' own proportions, so each breed gets its own clips."""
import numpy as np, an_rig as AR; from an_rig import qmul,qinv,qrot,qax,qeul,qnorm,qcont,qmat2q
LEGS=('fl','fr','hl','hr'); G=9.81
def smooth(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def key(k,F,loop=False,ease='mono'):
    """{frame: value|tuple} -> (F,d) monotone cubic (pchip) curves, periodic when loop"""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    if not isinstance(k,dict): return np.tile(np.atleast_1d(np.asarray(k,float)),(F,1))
    t=sorted(k); v=np.array([np.atleast_1d(np.asarray(k[i],float)) for i in t])
    if len(t)==1: return np.tile(v[0],(F,1))
    if loop: t2=np.r_[[x-F for x in t],t,[x+F for x in t]]; return CubicSpline(np.r_[t2],np.concatenate([v]*3),axis=0)(np.arange(F)) if ease=='cubic' else PchipInterpolator(t2,np.concatenate([v]*3),axis=0)(np.arange(F))
    return PchipInterpolator(t,v,axis=0)(np.clip(np.arange(F),t[0],t[-1]))
def noise(F,cyc,seed,amp=1.):
    r=np.random.default_rng(seed); x=2*np.pi*np.arange(F)/F; s=0
    for c in cyc: s=s+np.sin(c*x+r.uniform(0,6.28))*r.uniform(.6,1.)
    return amp*s/max(len(cyc),1)
def frame(d,n):
    """orthonormal frame columns (n', d x n', d) with d = z"""
    z=d/np.maximum(np.linalg.norm(d,axis=-1,keepdims=True),1e-9); x=n-(n*z).sum(-1,keepdims=True)*z; x/=np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-9); y=np.cross(z,x); return np.stack([x,y,z],-1)
class Quad:
    def __init__(s,R,F,loop=False,fps=30):
        s.R=R; s.F=F; s.loop=loop; s.fps=fps; s.ix=R.ix; z=lambda d: np.zeros((F,d)); s.pel=z(3); s.pelr=z(3); s.sp=z(3); s.nk=z(3); s.head=z(3); s.jaw=z(1); s.lid=z(2); s.ear={'l':z(3),'r':z(3)}; s.tail=np.zeros((F,6,3)); s.root=np.zeros((F,4)); s.foot={}; s.meta={}; s.toe={}; s.fyaw={}; s.space={l:0. for l in LEGS}; s.pole={l:None for l in LEGS}; s.scap={'l':z(3),'r':z(3)}; s.over={}; s.headw=1.
        for l in LEGS: s.foot[l]=z(3); s.meta[l]=z(1); s.toe[l]=z(1); s.fyaw[l]=z(1)
        J=lambda n: R.wp[R.ix[n]]; s.J=J; s.h=J('thigh_l')[1]; s.H=J('upperarm_l')[1]; s.L=J('chest')[2]-J('pelvis')[2]; s.pw=J('paw_l'); s.tw=J('toes_l')
    def k(s,d): return key(d,s.F,s.loop)
    def pelvis(s,pos=None,pitch=None,yaw=None,roll=None):
        """offsets in fractions of the hip height"""
        if pos is not None: s.pel=s.k(pos)*s.h
        for i,v in enumerate((pitch,yaw,roll)):
            if v is not None: s.pelr[:,i]=s.k(v)[:,0]
        return s
    def spine(s,pitch=None,yaw=None,roll=None):
        for i,v in enumerate((pitch,yaw,roll)):
            if v is not None: s.sp[:,i]=s.k(v)[:,0]
        return s
    def neck(s,pitch=None,yaw=None,roll=None):
        for i,v in enumerate((pitch,yaw,roll)):
            if v is not None: s.nk[:,i]=s.k(v)[:,0]
        return s
    def look(s,pitch=None,yaw=None,roll=None):
        """head orientation in root space"""
        for i,v in enumerate((pitch,yaw,roll)):
            if v is not None: s.head[:,i]=s.k(v)[:,0]
        return s
    def tl(s,base=0,curl=0,yaw=0,wave=0,cyc=1,lag=.12,tip=0):
        """tail: base pitch (+ = up/forward), curl per joint, yaw base, lateral wave amplitude (deg per joint, cyc per clip), extra curl at the tip"""
        b,c,y,w,t=[s.k(v)[:,0] for v in(base,curl,yaw,wave,tip)]; ph=2*np.pi*cyc*np.arange(s.F)/s.F
        for j in range(6): s.tail[:,j,0]=(b if j==0 else c+t*(j>=4)); s.tail[:,j,1]=(y if j==0 else 0)+w*np.sin(ph-2*np.pi*lag*j)*(.6+.14*j)
        return s
    def paw(s,leg,pos=None,meta=None,toe=None,yaw=None,space=None,pole=None):
        """pos = offset from the standing paw position in fractions of the hip height"""
        if pos is not None: s.foot[leg]=s.k(pos)*s.h
        if meta is not None: s.meta[leg]=s.k(meta)
        if toe is not None: s.toe[leg]=s.k(toe)
        if yaw is not None: s.fyaw[leg]=s.k(yaw)
        if space is not None: s.space[leg]=space
        if pole is not None: s.pole[leg]=np.asarray(pole,float)
        return s
    def fk_body(s):
        R=s.R; F=s.F; ix=s.ix; rot=np.zeros((F,R.n,4)); rot[...,3]=1; E=lambda a: qeul(a[:,0],a[:,1],a[:,2]); rot[:,0]=E(s.pelr)
        for j,w in(('spine1',.30),('spine2',.35),('chest',.35)): rot[:,ix[j]]=E(s.sp*w)
        for j,w in(('neck1',.55),('neck2',.45)): rot[:,ix[j]]=E(s.nk*w)
        tc=(not getattr(s,'additive',False) and getattr(R,'tailcurl',None)) or (0,)*6       # breeds that carry the tail curled over the back
        for j in range(6): rot[:,ix[f'tail{j+1}']]=E(s.tail[:,j]+[tc[j],0,0])
        for k in 'lr': rot[:,ix[f'ear_{k}']]=E(s.ear[k]*([1,1,1] if k=='l' else [1,-1,-1])); rot[:,ix[f'lid_{k}']]=qax('x',s.lid[:,0 if k=='l' else 1])
        rot[:,ix['jaw']]=qax('x',s.jaw[:,0]); return rot
    def solve(s):
        R=s.R; F=s.F; ix=s.ix; J=s.J; rot=s.fk_body(); pel=J('pelvis')+s.pel; P,Q=AR.fk(R,rot,pel); hw=qeul(s.head[:,0],s.head[:,1],s.head[:,2]); hl=qmul(qinv(Q[:,ix['neck2']]),hw); d=np.where(hl[:,3:]<0,-1,1); hl=hl*d; a=2*np.arccos(np.clip(hl[:,3],-1,1)); lim=np.radians(95); k=np.minimum(1,lim/np.maximum(a,1e-6)); hl=AR.qslerp(np.tile([0,0,0,1.],(F,1)),hl,k*s.headw); rot[:,ix['head']]=hl
        for l in LEGS:
            sd=l[1]; fr=l[0]=='f'; up,lo,me,to=[f'{n}_{sd}' for n in(('upperarm','forearm','hand','paw') if fr else ('thigh','shin','hock','toes'))]; b0=J(to); base=np.array([b0[0],b0[1],b0[2]]); t=base+s.foot[l]; mq=qmul(qax('y',s.fyaw[l][:,0]),qax('x',s.meta[l][:,0])); tq=qmul(qax('y',s.fyaw[l][:,0]),qax('x',s.toe[l][:,0])); sp=np.broadcast_to(np.asarray(s.space[l],float).reshape(-1,1),(F,1)); par='chest' if fr else 'pelvis'
            if sp.any(): # body space: offsets relative to the bind position, carried by the body
                bq,bp=Q[:,ix[par]],P[:,ix[par]]; tb=bp+qrot(bq,t-J(par)); t=t*(1-sp)+tb*sp; mq=AR.qslerp(mq,qmul(bq,mq),sp[:,0]); tq=AR.qslerp(tq,qmul(bq,tq),sp[:,0])
            C=t+qrot(mq,J(me)-J(to)); par_q=Q[:,ix[par]]
            if fr:   # shoulder blade follows the leg
                sc=f'scapula_{sd}'; z=(C[:,2]-(P[:,ix['chest']]+qrot(par_q,J(me)-J('chest')))[:,2])/s.H; auto=np.stack([-np.clip(z,-.8,.8)*24,0*z,0*z],1); lq=qeul(*(auto+s.scap[sd]).T); rot[:,ix[sc]]=lq; Q[:,ix[sc]]=qmul(par_q,lq); par_q=Q[:,ix[sc]]; P[:,ix[sc]]=P[:,ix['chest']]+qrot(Q[:,ix['chest']],R.t[ix[sc]]); A=P[:,ix[sc]]+qrot(par_q,R.t[ix[up]])
                ll=np.linalg.norm(R.t[ix[lo]])+np.linalg.norm(R.t[ix[me]]); far=lambda d:np.linalg.norm(C-P[:,ix[sc]]-qrot(qmul(par_q,qax('x',d)),R.t[ix[up]]),axis=1)
                if (far(np.zeros(F))>.965*ll).any():   # a long reach swings the blade further, as in the living animal, instead of tearing the elbow straight
                    gd=np.arange(-24,25.); dd=np.stack([far(np.full(F,x)) for x in gd],1)-.965*ll; dl=gd[dd.argmin(1)].copy()
                    for f in range(F):
                        if dd[f,24]<=0: dl[f]=0.; continue
                        sg=1 if dd[f,25]<dd[f,24] else -1; w=dd[f,24::sg]; k=np.flatnonzero(w<=0)
                        if len(k): k=k[0]; dl[f]=sg*(k-1+w[k-1]/(w[k-1]-w[k]))
                    lq=qmul(lq,qax('x',dl)); rot[:,ix[sc]]=lq; par_q=qmul(par_q,qax('x',dl)); Q[:,ix[sc]]=par_q; A=P[:,ix[sc]]+qrot(par_q,R.t[ix[up]])
            else: A=P[:,0]+qrot(par_q,R.t[ix[up]])
            l1=np.linalg.norm(R.t[ix[lo]]); l2=np.linalg.norm(R.t[ix[me]]); v=C-A; D=np.linalg.norm(v,axis=1); s.over[l]=round(float((D/(l1+l2)).max()),3); Dc=np.clip(D,abs(l1-l2)*1.02+1e-4,(l1+l2)*.997); C2=A+v/np.maximum(D,1e-9)[:,None]*Dc[:,None]
            pb=np.array([0,0,-1. if fr else 1.]); pl=np.tile(pb,(F,1)) if s.pole[l] is None else np.tile(s.pole[l],(F,1)) if s.pole[l].ndim==1 else s.pole[l]; pl=np.where((sp>.5)|(s.pole[l] is None),qrot(Q[:,ix[par]],pl),pl)
            u=v/np.maximum(D,1e-9)[:,None]; n=plane_cont(u,np.cross(u,pl),s.loop,s.fps); side=np.cross(n,u); ca=(l1*l1+Dc*Dc-l2*l2)/(2*l1*Dc); sa=np.sqrt(np.maximum(1-ca*ca,0)); B=A+(u*ca[:,None]+side*sa[:,None])*l1
            cb=J(me)-J(up); nb=np.cross(cb/np.linalg.norm(cb),pb); q1=qmat2q(frame(B-A,n)@np.swapaxes(frame(R.t[ix[lo]][None],nb[None]),-1,-2)); q2=qmat2q(frame(C2-B,n)@np.swapaxes(frame(R.t[ix[me]][None],nb[None]),-1,-2)); rot[:,ix[up]]=qmul(qinv(par_q),q1); rot[:,ix[lo]]=qmul(qinv(q1),q2); rot[:,ix[me]]=qmul(qinv(q2),mq); rot[:,ix[to]]=qmul(qinv(mq),tq)
        s.rot=np.stack([qcont(qnorm(rot[:,j])) for j in range(R.n)],1); s.pw_=pel; return s
    def out(s,name,tags='',speed=0.,rootEnd=(0,0,0,0),**kw):
        s.solve(); d=dict(name=name,fps=s.fps,loop=s.loop,rot=s.rot,pelvis=s.pw_,root=s.root,speed=float(speed),tags=tags.split(),rootEnd=[float(x) for x in rootEnd]); d.update(kw)
        bad={l:v for l,v in s.over.items() if v>1.03}
        if bad: d['_over']=bad
        return d
def plane_cont(u,n,loop,fps,lim=30.):
    """knee / elbow plane over time (u = limb axis, n = cross(u, pole), not normalised).  Where the pole passes through the limb axis the plane would flip within one frame: it turns over several frames instead"""
    F=len(u); m=np.linalg.norm(n,axis=1); n=n/np.maximum(m,1e-9)[:,None]
    if F<4: return n
    K=3 if loop else 1; U=np.tile(u,(K,1)); N=np.tile(n,(K,1)); e=np.zeros_like(N); e[0]=N[0]
    for t in range(1,K*F): a=e[t-1]-U[t]*(e[t-1]@U[t]); e[t]=a/max(np.linalg.norm(a),1e-9)          # a frame that is carried along the limb without twist
    b=np.cross(U,e); ph=np.unwrap(np.arctan2((N*b).sum(1),(N*e).sum(1))); st=np.abs(np.diff(ph)); L=np.radians(lim*30./fps)
    if st.max()<=L: return n
    c=np.tile(np.clip(m,.02,1),K)**2; k=6.*(fps/30.)**2; A=np.diag(c+k*np.r_[1,2*np.ones(K*F-2),1])-k*(np.eye(K*F,k=1)+np.eye(K*F,k=-1)); s=np.linalg.solve(A,c*ph); w=np.zeros(K*F); g=np.arange(K*F)
    for t in np.flatnonzero(st>L): w=np.maximum(w,np.exp(-.5*(np.abs(g-t-.5)/(5.*fps/30.))**4))
    ph=ph*(1-w)+s*w; n=e*np.cos(ph)[:,None]+b*np.sin(ph)[:,None]; return n[F:2*F] if loop else n
def settle(q,names,ground=0.,rad=None):
    """shift the body vertically so that the lowest of the given joints (minus its radius) touches the ground"""
    q.solve(); P,_=AR.fk(q.R,q.rot,q.pw_); y=np.min([P[:,q.ix[n],1]-r for n,r in names.items()],0); q.pel[:,1]-=y-ground; return q
# ------------------------------------------------------------------ gaits
FZ=.35   # where the fore stance is centred between the pivot of the blade (0) and the shoulder joint (1)
def gait(R,name,kind,Fr,lam,duty,ph,lift,cat=False,tags='loco',meta_f=(-20,4,30,85),meta_h=(-24,0,34,46),bob=.012,bobc=2,pitch=0.,spine=0.,crouch=0.,headp=0.,width=1.,tail=None,phs=0.,swp=1.,neckp=0.,fps=60,cycles=1):
    """Fr: Froude number v^2/(g h); lam: stride length / hip height; ph: foot strike phases fl,fr,hl,hr; duty: (fore, hind)"""
    q0=Quad(R,1); h=q0.h; v=np.sqrt(Fr*G*h); T=lam*h/v; F=max(8,int(round(T*fps))); T=F/fps; v=lam*h/T; q=Quad(R,F*cycles,True,fps); F2=F*cycles; t=(np.arange(F2)/F)%1.; w=2*np.pi*np.arange(F2)/F
    ev=[]
    for i,l in enumerate(LEGS):
        fr=l[0]=='f'; b=duty[0] if fr else duty[1]; u=(t-ph[i])%1.; a=v*T*b/2; st=u<b; us=u/b; ue=(u-b)/(1-b); m=meta_f if fr else meta_h; z=np.where(st,a*(1-2*us),0.); k=~st; e=ue[k]; sm=e-np.sin(2*np.pi*e)/(2*np.pi)*.55; z[k]=-a+2*a*sm+.0; y=np.zeros(F2); y[k]=lift[0 if fr else 1]*h*np.sin(np.pi*np.clip(e,0,1)**(.80 if fr else .9))**1.5
        # overlap of the swing with ground speed: match velocity at the ends
        me=np.zeros(F2); me[st]=np.interp(us[st],[0,.12,.5,.82,1],[m[0],m[0]*.55,m[1],m[2]*.45,m[2]]); me[k]=np.interp(e,[0,.10,.30,.55,.8,1],[m[2],m[2]*1.15,m[3],m[3]*.62,m[0]*.35,m[0]]); tp=np.zeros(F2); tp[st]=np.interp(us[st],[0,.10,.84,1],[-9,0,0,26 if fr else 24]); tp[k]=np.interp(e,[0,.12,.35,.62,.86,1],[26 if fr else 24,46,62 if fr else 48,26,-10,-9]); toel=.10*h; y+=np.where(tp>0,np.sin(np.radians(np.minimum(tp,50)))*toel*np.where(st,1,np.maximum(0,1-e*3) if False else 1)*0+0,0); y[st]+=np.sin(np.radians(np.maximum(tp[st],0)))*toel; y[k]+=np.sin(np.radians(26 if fr else 24))*toel*np.clip(1-e/.35,0,1)
        # smoothing over the cycle keeps the joints from ticking
        ker=np.array([1,2,1.])/4
        for x in(me,tp): x[:]=np.convolve(np.r_[x[-2:],x,x[:2]],ker,'same')[2:-2]
        q.foot[l]=np.stack([np.full(F2,-(R.wp[R.ix['paw_l' if fr else 'toes_l']][0])*(1-width)*(1 if l[1]=='l' else -1)),y,z+.0],1); q.meta[l]=me[:,None]; q.toe[l]=tp[:,None]; ev+=[[int(round(((ph[i])%1.+c)*F))%F2,l] for c in range(cycles)]
    # some rest poses stand with the hind paws far behind the hip; under way the stance is centred a little behind the hip joint
    dz=max(0.,R.wp[R.ix['thigh_l']][2]-R.wp[R.ix['toes_l']][2]-.13*h)
    for l in('hl','hr'): q.foot[l][:,2]+=dz
    df=min(0.,R.wp[R.ix['scapula_l']][2]*(1-FZ)+R.wp[R.ix['upperarm_l']][2]*FZ-R.wp[R.ix['paw_l']][2])
    for l in('fl','fr'): q.foot[l][:,2]+=df
    c2=np.cos(bobc*(w-2*np.pi*phs)); q.pel=np.stack([.012*h*np.sin(w-2*np.pi*ph[2]+np.pi*.5)*(bobc==2)*width,-(crouch*h)+bob*h*c2,0*w],1); hl=2*np.pi*ph[2]; q.pelr=np.stack([pitch*np.cos(w-2*np.pi*phs-.6)+0*w,3.2*swp*np.sin(w-hl-.4)*(bobc==2),2.6*swp*np.sin(w-hl)*(bobc==2)],1)
    # gallop: the back flexes (convex) while all paws are gathered under the body and stretches in the long suspension; the pelvis does most of it
    pg=((max(ph[0],ph[1])+duty[0])+(min(ph[2],ph[3])+1))/2; fl=np.cos(w-2*np.pi*pg); sp1=spine*fl*.38 if bobc==1 else spine*np.cos(w-2*np.pi*phs+1.25); q.pelr[:,0]-=(bobc==1)*spine*.62*fl; q.sp=np.stack([(spine*fl if bobc==1 else sp1)-pitch*.9*np.cos(w-2*np.pi*phs-.6),-5.2*swp*np.sin(w-hl-.4)*(bobc==2),-3.6*swp*np.sin(w-hl)*(bobc==2)],1)
    q.nk[:,0]=neckp-.35*sp1+(2.2 if bobc==2 else 5)*np.cos(bobc*(w-2*np.pi*phs)+.7); q.head[:,0]=headp+.8*np.cos(bobc*(w-2*np.pi*phs)+1.2); q.head[:,1]=1.0*np.sin(w-hl); q.scap['l'][:,0]=0; tb=tail or dict(base=0,curl=0,wave=2.5); q.tl(**dict(dict(cyc=cycles,lag=.10),**tb))
    for _ in range(9):   # lower the body until every stride is within reach
        q.solve(); o=max(q.over.values())
        if o<=1.002: break
        q.pel[:,1]-=.016*h
    q.root[:,2]=v*np.arange(F2)/fps; return q.out(name,tags,v,(0,0,v*F2/fps,0),dir=[0,1],steps=sorted(ev),stride=round(float(v*T),4))
