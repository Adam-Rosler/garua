"""Bird motion: folding wing state, neck chain IK (head-bob: the head stands still in the world between thrusts), leg IK, flap cycles, and the clip lists of the five species."""
import numpy as np, an_rig as AR; from scipy.linalg import solveh_banded; from an_rig import qmul,qinv,qrot,qax,qeul,qnorm,qcont,qmat2q,qslerp; from an_quad import key,noise,smooth,frame
def sm(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
CH=('pel','pelr','ch','hp','head','beak','tail','fan','cl','cr','fl','fr','ml','mr','tl','tr','yl','yr','sl','sr')
# wing state per side: ext 0 folded..1 spread, el stroke elevation, sw sweep back, tw twist (nose down +), wr wrist bend (tip up +), fi finger bend (tip up +), sp spread of the primaries (1 = bind fan)
W0=np.array([0,0,0,0,0,0,1.])
def wingq(spec,c,sd,corr=True):
    """wing state (F,7) -> chest-space rotations of the eight fan joints"""
    w=spec['wing']; a0=w['a']; pf=w.get('pfan',(86,13)); g=1. if sd=='l' else -1.; F=len(c); e=np.clip(c[:,0],0,1.08); eh=sm(.0,.9,e)*.5+.5*np.clip(e,0,1); fw=w.get('fold',{}); lerp=lambda a,b,t=None: a+(b-a)*(eh if t is None else t)
    H=lerp(fw.get('h',99),a0[0]); U=lerp(fw.get('u',-66),a0[1]); M=lerp(fw.get('m',90),a0[2]); pr=[pf[0]+(pf[1]-pf[0])*q**1.15 for q in(0,.5,1.)]; sp=c[:,6]; ps=[M+sp*(p-a0[2]) for p in pr]; fo=fw.get('p',(97,95.5,94)); ps=[lerp(fo[i],ps[i],sm(0,1,eh)) for i in range(3)]; s1=lerp(fw.get('s1',97),pf[0]+3); s2=lerp(fw.get('s2',101),96)
    # plane: spread (horizontal, moved by the stroke) -> folded against the flank
    sprd=qmul(qmul(qax('y',g*c[:,2]),qax('z',g*c[:,1])),qax('x',c[:,3])); fold=qmul(qmul(qax('y',np.full(F,g*fw.get('in',9))),qax('x',np.full(F,fw.get('pitch',-4.)))),qax('z',np.full(F,-g*fw.get('tilt',76)))); t=sm(.02,.72,e); wq=qslerp(fold,sprd,t); Y=lambda a: qax('y',g*a); el=t*c[:,4]; fi=t*c[:,5]; up=lambda q,d,ang: qmul(q,qmul(qmul(Y(ang),qax('z',g*d)),qinv(Y(ang))))   # bend about the chord of the segment direction
    QH=qmul(wq,Y(H-a0[0])); wu=up(wq,el*.35,0*U); QU=qmul(wu,Y(U-a0[1])); wh=up(wu,el*.65,0*U); QM=qmul(wh,Y(M-a0[2])); o=dict(humerus=QH,ulna=QU,hand=QM)
    for i,k in enumerate((.35,.75,1.2)): o[f'prim{i+1}']=qmul(up(wh,fi*k,ps[i]),Y(ps[i]-pr[i]))
    o['scap']=wq; o['sec1']=qmul(up(wu,fi*.18,s1),Y(s1-(pf[0]+3))); o['sec2']=qmul(up(wq,fi*.10,s2),Y(s2-96)); cr=w.get('corr') if corr else None
    if cr:
        k=1-sm(0,.42,e); one=np.array([0,0,0,1.])
        for j in o: q=cr[j]*([1,1,1,1] if g>0 else [1,-1,-1,1]); o[j]=qmul(qslerp(np.broadcast_to(one,(F,4)),np.broadcast_to(q,(F,4)),k),o[j])
    return o
def folded(spec): return {k:v[0] for k,v in wingq(spec,W0[None].copy(),'l',False).items()}
MU=2e-4      # how strongly neighbouring frames of the neck are tied
class Bird:
    def __init__(s,R,F=1,loop=False,fps=30):
        s.R=R; s.F=F; s.loop=loop; s.fps=fps; s.ix=R.ix; z=lambda d: np.zeros((F,d)); J=lambda n: R.wp[R.ix[n]]; s.J=J; s.h=J('chest')[1]; s.B=J('chest')[2]-J('pelvis')[2]; s.pel=z(3); s.pelr=z(3); s.ch=z(3); s.hp=np.tile(J('head')-J('pelvis'),(F,1)); s.head=z(3); s.beak=z(1); s.tail=z(3); s.fan=z(1); s.cl=np.tile(W0,(F,1)); s.cr=np.tile(W0,(F,1)); s.root=np.zeros((F,4))
        for k in 'lr': setattr(s,'f'+k,z(3)); setattr(s,'m'+k,z(1)); setattr(s,'t'+k,z(1)); setattr(s,'y'+k,z(1)); setattr(s,'s'+k,z(1))
        s.stand=R.spec['stand']
    def k(s,d): return key(d,s.F,s.loop)
    def set(s,**kw):
        """channel = key dict; pos channels in units of the chest height"""
        for n,v in kw.items():
            if '_' in n: a,i=n.split('_'); getattr(s,a)[:,int(i)]=s.k(v)[:,0]
            else: getattr(s,n)[:]=s.k(v)
        return s
    def wing(s,side,**kw):
        N=dict(ext=0,el=1,sw=2,tw=3,wr=4,fi=5,sp=6)
        for sd in side:
            for n,v in kw.items(): getattr(s,'c'+sd)[:,N[n]]=s.k(v)[:,0]
        return s
    def solve(s,neck=True):
        R=s.R; F=s.F; ix=s.ix; J=s.J; rot=np.zeros((F,R.n,4)); rot[...,3]=1; E=lambda a: qeul(a[:,0],a[:,1],a[:,2]); rot[:,0]=E(s.pelr); rot[:,ix['chest']]=E(s.ch); pel=J('pelvis')+s.pel; rot[:,ix['tail']]=E(s.tail); f=s.fan[:,0]; rot[:,ix['tail_l']]=qax('y',-f); rot[:,ix['tail_r']]=qax('y',f); rot[:,ix['beak']]=qax('x',s.beak[:,0]); P,Q=AR.fk(R,rot,pel)
        # ---- wings
        cq=Q[:,ix['chest']]; L=lambda pq,q: qmul(qinv(pq),q)
        for sd in 'lr':
            q=wingq(R.spec,getattr(s,'c'+sd),sd); rot[:,ix['humerus_'+sd]]=q['humerus']; rot[:,ix['scap_'+sd]]=q['scap']; rot[:,ix['ulna_'+sd]]=L(q['humerus'],q['ulna']); rot[:,ix['hand_'+sd]]=L(q['ulna'],q['hand'])
            for j in('prim1','prim2','prim3'): rot[:,ix[f'{j}_{sd}']]=L(q['hand'],q[j])
            for j in('sec1','sec2'): rot[:,ix[f'{j}_{sd}']]=L(q['ulna'],q[j])
        # ---- neck: damped least squares over the whole clip.  Every joint swings about two axes across its own link (no twist, no pole when the neck stands upright); neighbouring frames are
        # tied to each other, so that the neck can never hop to a mirrored solution.  The twist between chest and head is spread over the three joints afterwards.
        hw=qeul(s.head[:,0],s.head[:,1],s.head[:,2]); cq=Q[:,ix['chest']]; cp=P[:,ix['chest']]; o=[R.t[ix[n]] for n in('neck1','neck2','neck3','head')]; NK=('neck1','neck2','neck3')
        if neck:
            Lt=sum(np.linalg.norm(v) for v in o[1:]); tg=qrot(qinv(cq),pel+s.hp-cp)-o[0]; d=np.linalg.norm(tg,axis=1)/Lt; tg=tg*(np.where(d<.80,d,.80+.155*np.tanh((d-.80)/.155))/np.maximum(d,1e-9))[:,None]       # never quite straight: a straight chain is singular
            lk=[v/np.linalg.norm(v) for v in o[1:]]; sx=[np.cross(l,[1.,0,0]) for l in lk]; sx=[v/np.linalg.norm(v) for v in sx]
            def sw(i,x): v=x[:,i:i+1]*np.array([1.,0,0])+x[:,i+3:i+4]*sx[i]; th=np.linalg.norm(v,axis=1,keepdims=True); return np.concatenate([v*.5*np.sinc(th/(2*np.pi)),np.cos(th/2)],1)
            def tipf(x): q=sw(0,x); p=qrot(q,o[1]); q=qmul(q,sw(1,x)); p=p+qrot(q,o[2]); q=qmul(q,sw(2,x)); return p+qrot(q,o[3])
            K=3 if s.loop and F>2 else 1; tg=np.tile(tg,(K,1)); N=len(tg); x=np.zeros((N,6)); W_=.003*np.array([2.,1.,1.4,2.,1.,1.4]); lim=np.radians([100.,95.,85.,80.,80.,70.]); lp=np.r_[1.,2*np.ones(max(N-2,0)),1.][:N,None] if N>1 else np.zeros((1,1)); r=np.zeros((N,3)); eye=np.eye(6)      # loops: three rounds, the middle one counts; the weights spread a retracted neck over all joints
            for it in range(28):
                mu=4e-3*(.62**it)+MU*(s.fps/30.)**2; p0=tipf(x); r=(tg-p0)/Lt; Jm=np.stack([(tipf(x+1e-4*e)-p0)/Lt/1e-4 for e in eye],2); ex=x-np.clip(x,-lim,lim); B=np.einsum('fki,fkj->fij',Jm,Jm)+eye[None]*(W_+.25*(ex!=0)+mu*lp)[:,None,:]; ab=np.zeros((7,N*6))
                for i in range(6):
                    for j in range(i+1): ab[i-j,j::6]=B[:,i,j]
                if N>1: ab[6,:-6]=-mu
                lx=lp*x; lx[1:]-=x[:-1]; lx[:-1]-=x[1:]; b=np.einsum('fki,fk->fi',Jm,r)-W_*x-.25*ex-mu*lx; x=x+np.clip(solveh_banded(ab,b.reshape(-1),lower=True).reshape(N,6),-.30,.30)
            if K>1: x=x[F:2*F]; r=r[F:2*F]
            s.nerr=float(np.abs(r).max()*Lt); s.nx=np.degrees(x); W=[cq]
            for i in range(3): W.append(qmul(W[-1],sw(i,x)))
            rel=qmul(qinv(W[3]),hw); tw=np.unwrap(2*np.arctan2(rel[:,:3]@lk[2],rel[:,3])); tw-=2*np.pi*np.round(np.median(tw)/(2*np.pi)); s.ntw=np.degrees(tw); pq=cq
            for i,n in enumerate(NK): t=tw*(.2,.45,.75)[i]; qi=qmul(W[i+1],np.concatenate([lk[i]*np.sin(t/2)[:,None],np.cos(t/2)[:,None]],1)); rot[:,ix[n]]=qmul(qinv(pq),qi); pq=qi
        P,Q=AR.fk(R,rot,pel); rot[:,ix['head']]=qmul(qinv(Q[:,ix['neck3']]),hw)
        # ---- legs
        s.over={}
        for sd in 'lr':
            up,lo,me,to=[f'{n}_{sd}' for n in('thigh','shin','tarsus','toes')]; ft,mm,tt,yy,sp=[getattr(s,k_+sd) for k_ in 'fmtys']; t=J(to)+ft; mq=qmul(qax('y',yy[:,0]),qax('x',mm[:,0])); tq=qmul(qax('y',yy[:,0]),qax('x',tt[:,0])); bq,bp=Q[:,0],P[:,0]; tb=bp+qrot(bq,t-J('pelvis')); t=t*(1-sp)+tb*sp; mq=qslerp(mq,qmul(bq,mq),sp[:,0]); tq=qslerp(tq,qmul(bq,tq),sp[:,0]); C=t+qrot(mq,J(me)-J(to)); A=P[:,0]+qrot(bq,R.t[ix[up]]); l1=np.linalg.norm(R.t[ix[lo]]); l2=np.linalg.norm(R.t[ix[me]]); v=C-A; D=np.linalg.norm(v,axis=1); s.over[sd]=round(float((D/(l1+l2)).max()),3); Dc=np.clip(D,abs(l1-l2)*1.02+1e-5,(l1+l2)*.997); u=v/np.maximum(D,1e-9)[:,None]; C2=A+u*Dc[:,None]; pb=np.array([(.25 if sd=='l' else -.25),0,1.]); pl=qrot(bq,np.tile(pb,(F,1))); n=np.cross(u,pl); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9); side=np.cross(n,u); ca=(l1*l1+Dc*Dc-l2*l2)/(2*l1*Dc); sa=np.sqrt(np.maximum(1-ca*ca,0)); B=A+(u*ca[:,None]+side*sa[:,None])*l1; cb=J(me)-J(up); nb=np.cross(cb/np.linalg.norm(cb),pb); q1=qmat2q(frame(B-A,n)@np.swapaxes(frame(R.t[ix[lo]][None],nb[None]),-1,-2)); q2=qmat2q(frame(C2-B,n)@np.swapaxes(frame(R.t[ix[me]][None],nb[None]),-1,-2)); rot[:,ix[up]]=qmul(qinv(bq),q1); rot[:,ix[lo]]=qmul(qinv(q1),q2); rot[:,ix[me]]=qmul(qinv(q2),mq); rot[:,ix[to]]=qmul(qinv(mq),tq)
        s.rot=np.stack([qcont(qnorm(rot[:,j])) for j in range(R.n)],1); s.pw_=pel; return s
    def out(s,action,tags='',speed=0.,rootEnd=(0,0,0,0),**kw):
        s.solve(); n=s.R.name; d=dict(name=f'{n}_{action}',action=action,fps=s.fps,loop=s.loop,rot=s.rot,pelvis=s.pw_,root=s.root,speed=float(speed),tags=(f'bird {n} '+tags).split(),rootEnd=[float(x) for x in rootEnd]); d.update(kw); ev=d.get('events')
        if isinstance(ev,list):   # [[frame,name]…] -> {name: frame | [frames]}
            q={}; [q.setdefault(n_,[]).append(int(f_)) for f_,n_ in ev]; d['events']={k:v[0] if len(v)==1 else v for k,v in q.items()}
        bad={k:v for k,v in s.over.items() if v>1.03}
        if s.nerr>.03*s.h: bad['neck']=round(s.nerr/s.h,3)
        if bad: d['_over']=bad
        return d
def get(b,i=0): return {k:getattr(b,k)[i].copy() for k in CH}|{'root':b.root[i].copy()}
def seq(R,F,keys,loop=False,fps=30):
    b=Bird(R,F,loop,fps); t=sorted(keys)
    for k in CH+('root',): setattr(b,k,key({f:keys[f][k] for f in t},F,loop).reshape((F,)+keys[t[0]][k].shape))
    return b
def mod(p,**k):
    p={a:np.array(b,float) for a,b in p.items()}
    for a,v in k.items():
        if a[:2]=='d_': p[a[2:]]=p[a[2:]]+np.asarray(v,float)
        else: p[a]=np.broadcast_to(np.asarray(v,float),p[a].shape).copy()
    return p
class Kit:
    """solved poses of one species"""
    def __init__(s,R):
        s.R=R; b=Bird(R); s.b=b; s.J=b.J; s.h=b.h; s.B=b.B; s.n=R.name; S=R.spec; s.st=S['stand']; s.leg=s.J('tarsus_l')[1]-s.J('toes_l')[1]; J=s.J; s.nl=np.linalg.norm(J('head')-J('neck1')); s.nlen=sum(np.linalg.norm(J(a)-J(b_)) for a,b_ in(('neck1','neck2'),('neck2','neck3'),('neck3','head'))); s.P=POSE[s.n]
    def pose(s,pitch,h=None,head=(0,0,0),headp=0.,meta=0.,feet=0.,yaw=0.):
        """standing on both feet: body pitch (nose up +), h = pelvis height factor, head offset (side, up, fwd) in neck lengths from the bind offset rotated by the pitch"""
        b=Bird(s.R); J=s.J; b.pelr[:,0]=-pitch; b.pel[:,1]=((h if h is not None else 1.)-1)*J('pelvis')[1]; com=np.array([0,0,(J('chest')[2]-J('pelvis')[2])*.42]); c=qrot(qeul(-float(pitch),0.,0.),com); b.pel[:,2]=-J('pelvis')[2]-c[2]+J('toes_l')[2]+feet*s.leg*0
        v=J('head')-J('chest'); q=qeul(-float(pitch),0.,0.); b.hp[:]=qrot(q,J('chest')-J('pelvis'))+qrot(qeul(-float(pitch)*.45,0.,0.),v)+np.array(head)*s.nl; b.head[:]=[headp,yaw,0]
        for k in 'lr': getattr(b,'m'+k)[:]=meta
        b.tail[:,0]=s.P.get('tail',0)+pitch*s.P.get('tailk',.0); return get(b)
    def stand(s,**k): p=s.P; return s.pose(**(dict(pitch=s.st,h=p['h'],head=p['head'],headp=p['headp'],meta=p['meta'])|k))
    def fly(s,pitch=2.,head=None,legs=None):
        p=s.P; b=Bird(s.R); J=s.J; b.pelr[:,0]=-pitch; v=J('head')-J('pelvis'); b.hp[:]=qrot(qeul(-float(pitch),0.,0.),J('chest')-J('pelvis'))+(J('head')-J('chest'))*[1,0,0]+np.array(head if head is not None else p['fhead'])*s.nl; b.head[:]=[p.get('fheadp',4),0,0]; lx=legs or p['flegs']
        for k,g in(('l',1),('r',-1)): getattr(b,'s'+k)[:]=1; f=getattr(b,'f'+k); f[:]=[-g*J('toes_l')[0]*.35,lx[0]*s.h,lx[1]*s.h]; getattr(b,'m'+k)[:]=lx[2]; getattr(b,'t'+k)[:]=lx[3]; getattr(b,'c'+k)[:]=[1,0,0,0,0,0,1]
        b.tail[:,0]=p.get('ftail',0); b.fan[:]=p.get('ffan',4); return get(b)
    # ---- helpers for the clip writers
    def on(s,p,F,loop=False,fps=30):
        """a pose held for F frames"""
        b=Bird(s.R,F,loop,fps)
        for k in CH+('root',): getattr(b,k)[:]=p[k]
        return b
    def head_at(s,b,y,z,x=0.,i=slice(None)):
        """head joint at a point of root space"""
        b.hp[i]=np.stack(np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float),np.asarray(z,float)),-1)-(s.J('pelvis')+b.pel[i])
    def head_root(s,p): return p['hp']+s.J('pelvis')+p['pel']
    def bill(s): q=[x for x in s.R.spec['bill'] if x[0]=='t'][0][1][-1]; return np.array(q[:3])-s.J('head')
    def ground(s,z,pitch=62,body=-14,h=.94,lift=0.,x=0.,yaw=0.,**k):
        """standing, bill tip on the ground z metres in front of the feet"""
        q=qeul(float(pitch),float(yaw),0.); bt=qrot(q,s.bill()); y0=.0015*s.h/.1+lift; Hy=y0-bt[1]
        for i in range(30):   # bend the body until the neck reaches the ground in front of the breast
            B=body-1.6*i; p=s.stand(pitch=B,h=max(h-.009*i,.72),**k); n1=s.J('pelvis')+p['pel']+qrot(qeul(-float(B),0.,0.),s.J('neck1')-s.J('pelvis')); r=(.96*s.nlen)**2-(n1[1]-Hy)**2; r=np.sqrt(r) if r>0 else 0
            if r>.62*s.nlen: break
        Hz=np.clip(s.J('toes_l')[2]+z-bt[2],n1[2]+.42*s.nlen,n1[2]+r); p['hp'][:]=np.array([x,Hy,Hz])-(s.J('pelvis')+p['pel']); p['head'][:]=[pitch,yaw,0]; return p
    def low(s,y=None,pitch=None,**k):
        """sitting on the belly"""
        S=s.R.spec; pitch=s.P.get('sitp',4) if pitch is None else pitch; by=min(q[0]-q[3] for q in S['body']); p=s.stand(pitch=pitch,**k); p['pel'][1]=-by+.004*s.h/.1+(y or 0.); p['pel'][2]=-s.J('pelvis')[2]*.6
        for g,sd in((1,'l'),(-1,'r')): p['f'+sd][:]=[g*.004*s.h/.1,0,s.h*.30]; p['m'+sd][:]=-46; p['t'+sd][:]=0
        return p
POSE=dict(
 pigeon=dict(h=.93,head=(0,-.24,.02),headp=4,meta=4,tail=-2,tailk=.35,fhead=(0,.38,.95),fheadp=4,flegs=(.42,-.62,96,150),ffan=3),
 sparrow=dict(h=.92,head=(0,-.16,.03),headp=2,meta=6,tail=-6,tailk=.2,fhead=(0,.40,.90),fheadp=3,flegs=(.40,-.60,92,140),ffan=4),
 gull=dict(h=.98,head=(0,.02,.0),headp=4,meta=2,tail=0,tailk=.4,fhead=(0,.46,1.0),fheadp=6,flegs=(.52,-.95,96,150),ffan=5),
 vulture=dict(h=1.0,head=(0,-.05,.05),headp=8,meta=6,tail=2,tailk=.35,fhead=(0,.36,1.06),fheadp=8,flegs=(.52,-.85,96,150),ffan=9),
 pelican=dict(h=.90,head=(0,-.03,-.02),headp=26,meta=4,tail=4,tailk=.4,fhead=(0,.66,.18),fheadp=2,flegs=(.62,-1.0,98,150),ffan=6))
def stroke(x,up=55,dn=35,fold=.5,ds=.5,tw=(12,14),wr=(10,26),fi=(14,10),sw=(14,8),sp=1.,ext=1.):
    """wing state for the stroke phase x (0 = top of the stroke, down first)"""
    x=np.asarray(x,float)%1.; d=x<ds; m=(up-dn)/2; a=(up+dn)/2; el=np.where(d,m+a*np.cos(np.pi*x/ds),m-a*np.cos(np.pi*(x-ds)/(1-ds))); D=np.where(d,np.sin(np.pi*np.clip(x/ds,0,1))**1.2,0); u=np.clip((x-ds)/(1-ds),0,1); U=np.where(d,0,np.sin(np.pi*u**.85)**1.3); return np.stack([ext-fold*U,el,sw[1]*U-sw[0]*D,tw[0]*D-tw[1]*U,wr[0]*D-wr[1]*U,fi[0]*D-fi[1]*U,np.full(x.shape,sp)],-1)
def wrap(a,k=1):
    for _ in range(k): a=(np.roll(a,1,0)+2*a+np.roll(a,-1,0))/4
    return a
def sacc(t,ev,w=.10):
    """saccades: [(time, value)…] -> value held between quick moves of w seconds"""
    p=ev[-1][1]
    o=np.full(np.shape(t),float(p))
    for a,x in ev: o=o+(x-p)*sm(a,a+w,t); p=x
    return o
def walk(K,name,v,step,duty=.62,lift=.34,hold=.0,roll=2.,yaw=2.,bob=.03,width=.55,pose=None,fps=60,tags='loco',phase=.55,wing=None,m=(-10,6,40,82),steps=1):
    """two-legged walk; hold = part of every step in which the head stands still in the world"""
    R=K.R; T=2*step/v; F=max(8,int(round(T*fps))); T=F/fps; v=2*step/T; st=pose or K.stand(); b=K.on(st,F,True,fps); t=np.arange(F)/F; w=2*np.pi*t; a=step*duty; leg=K.leg; tl=R.spec['leg']['toes'][1]
    for sd,g,p in(('l',1,0.),('r',-1,.5)):
        u=(t-p)%1.; s=u<duty; us=u/duty; e=np.clip((u-duty)/(1-duty),0,1); z=np.where(s,a*(1-2*us),-a+2*a*(e-np.sin(2*np.pi*e)/(2*np.pi)*.6)); y=np.where(s,0,lift*leg*np.sin(np.pi*e**.85)**1.25); me=np.where(s,np.interp(us,[0,.45,.8,1],[m[0],m[1],m[1]+(m[2]-m[1])*.42,m[2]]),np.interp(e,[0,.28,.6,.88,1],[m[2],m[3],m[3]*.62,m[0]*.6,m[0]])); tp=np.where(s,np.interp(us,[0,.80,1],[0,0,30]),np.interp(e,[0,.25,.6,.88,1],[30,72,46,2,0])); y=y+np.sin(np.radians(np.clip(tp,0,40)))*tl*.62*np.where(s,1,1-sm(0,.8,e)); getattr(b,'f'+sd)[:]=np.stack([np.full(F,-g*K.J('toes_l')[0]*(1-width)),wrap(y),z],1); getattr(b,'m'+sd)[:,0]=wrap(me); getattr(b,'t'+sd)[:,0]=wrap(tp)
    c=duty/2; H=K.head_root(st); b.pel[:,1]+=bob*K.h*np.cos(2*(w-2*np.pi*c)); b.pel[:,0]+=width*K.J('toes_l')[0]*.42*np.cos(w-2*np.pi*c); b.pelr[:,2]+=roll*np.cos(w-2*np.pi*c); b.pelr[:,1]+=-yaw*np.cos(w); b.pelr[:,0]+=.8*np.cos(2*w+.6)
    q=(2*t+phase)%1.
    if hold: tt=np.clip((q-hold)/(1-hold),0,1); s0=-step*(1-hold); h1=tt**3-2*tt**2+tt; h2=tt**3-tt**2; off=np.where(q<hold,-step*q,-step*hold+step*hold*(3*tt**2-2*tt**3)+s0*(h1+h2)); off=off-off.mean(); yy=.05*K.nl*np.where(q<hold,0,-np.sin(np.pi*tt))
    else: off=.05*K.nl*np.cos(2*w); yy=0*t
    K.head_at(b,H[1]+yy+(0 if hold else .4*bob*K.h*np.cos(2*(w-2*np.pi*c))),H[2]+off,H[0]); b.tail[:,0]+=1.5*np.cos(2*w); b.tail[:,1]+=1.5*np.cos(w)
    if wing is not None: b.cl[:]=wing(t); b.cr[:]=wing(t)
    b.root[:,2]=v*np.arange(F)/fps; return b.out(name,tags,v,(0,0,v*T,0),dir=[0,1],stride=round(float(2*step),4),steps=[[0,'l'],[int(round(.5*F))%F,'r']])
def hop(K,name,v,d,air=.52,lift=.30,fps=60,wing=None):
    T=d/v; F=max(8,int(round(T*fps))); T=F/fps; v=d/T; st=K.stand(); b=K.on(st,F,True,fps); t=np.arange(F)/F; g=t<1-air; ug=t/(1-air); e=np.clip((t-(1-air))/air,0,1); a=d*(1-air)/2; H=K.head_root(st); z=np.where(g,a*(1-2*ug),-a+2*a*(e-np.sin(2*np.pi*e)/(2*np.pi)*.5)); y=np.where(g,0,lift*K.leg*1.1*np.sin(np.pi*e)); py=np.where(g,-.16*K.h*np.sin(np.pi*np.clip(ug,0,1))**1.3,.16*K.h*np.sin(np.pi*e)); b.pel[:,1]+=wrap(py); b.pel[:,2]+=.03*K.h*np.cos(2*np.pi*t)
    for sd,s_ in(('l',1),('r',-1)): getattr(b,'f'+sd)[:]=np.stack([np.full(F,-s_*K.J('toes_l')[0]*.25),y,z+(.0025 if sd=='l' else -.0025)*K.h/.045],1); getattr(b,'m'+sd)[:,0]=wrap(np.where(g,np.interp(ug,[0,.5,1],[-14,-6,44]),np.interp(e,[0,.4,.8,1],[44,56,4,-14]))); getattr(b,'t'+sd)[:,0]=wrap(np.where(g,np.interp(ug,[0,.8,1],[0,0,24]),np.interp(e,[0,.4,.85,1],[24,50,4,0])))
    b.pelr[:,0]+=3*np.cos(2*np.pi*t+.6); K.head_at(b,H[1]+wrap(py)*.55,H[2]+.02*K.h*np.cos(2*np.pi*t+1)); b.tail[:,0]+=-6*np.cos(2*np.pi*t)
    if wing: b.cl[:,0]=b.cr[:,0]=wing*np.sin(np.pi*e)
    b.root[:,2]=v*np.arange(F)/fps; return b.out(name,'loco hop',v,(0,0,d,0),dir=[0,1],stride=round(d,4),steps=[[0,'l'],[0,'r']])
def flap(K,name,hz,v,st,fps=60,cyc=1,pitch=None,glide=0,bodya=1.,tags='fly loop',loop=True,roll=0.,climb=0.,**kw):
    """steady flapping: cyc strokes followed by a glide of `glide` stroke periods"""
    f=K.fly(**({} if pitch is None else dict(pitch=pitch))); N=int(round(fps*(cyc+glide)/hz)); b=K.on(f,N,True,fps); x=np.arange(N)/N*(cyc+glide); W=stroke(x,**st); GL=np.array(K.P.get('gw',[1,8,0,0,-3,4,1.]),float); a=1-sm(cyc-.10,cyc+.25,x)+sm(cyc+glide-.45,cyc+glide,x) if glide else np.ones(N); W=W*a[:,None]+GL*(1-a[:,None]); 
    if glide: W[x>=cyc+glide-.45,0]=1
    b.cl[:]=b.cr[:]=wrap(W); am=9.81/(2*np.pi*hz)**2*.75*bodya; dy=-am*np.cos(2*np.pi*(x-.25*1))*a; b.pel[:,1]+=dy; b.hp[:,1]-=dy*.92; b.pelr[:,0]+=-1.2*np.sin(2*np.pi*x)*a; b.tail[:,0]+=2.5*np.sin(2*np.pi*x-.6)*a; b.fan[:]+=(2*np.cos(2*np.pi*x)*a)[:,None]; b.root[:,2]=v*np.arange(N)/fps; b.root[:,1]=climb*np.arange(N)/fps
    if roll: b.pelr[:,2]=roll; b.head[:,2]=0
    return b.out(name,tags,v,(0,climb*N/fps,v*N/fps,0),wing='flap',**kw)
def glide(K,name,v,dur=3.,roll=0.,rock=2.,gw=None,tags='fly glide loop',el=0.,seed=1):
    f=K.fly(); N=int(dur*30); b=K.on(f,N,True); W=np.array(gw or K.P.get('gw',[1,8,0,0,-3,4,1.]),float); n=lambda q,a: noise(N,(1,2,3),seed+q,a*1.6); b.cl[:]=b.cr[:]=W; b.cl[:,1]+=el+n(3,1.6); b.cr[:,1]+=el+n(4,1.6); b.cl[:,3]+=n(5,1.8); b.cr[:,3]+=n(6,1.8); b.cl[:,5]+=n(7,1.5); b.cr[:,5]+=n(8,1.5); r=roll+rock*np.sin(2*np.pi*np.arange(N)/N)+n(9,.6*rock); b.pelr[:,2]=r; b.head[:,2]=roll*.12; b.head[:,1]=n(10,5)+(roll and -np.sign(roll)*14); b.tail[:,2]=-.35*r+n(11,2); b.fan[:]+=2+abs(roll)*.12
    if roll:
        inn,out=('cl','cr') if roll>0 else('cr','cl'); getattr(b,inn)[:,2]+=5; getattr(b,out)[:,2]-=4
    b.root[:,2]=v*np.arange(N)/30; return b.out(name,tags,v,(0,0,v*N/30,0),wing='glide')
def bodydim(K): B=K.R.spec['body']; q=max(B,key=lambda r: r[2]); return q[2],q[3]
def chest_at(K,p): return K.J('pelvis')+p['pel']+qrot(qeul(p['pelr'][0],p['pelr'][1],p['pelr'][2]),K.J('chest')-K.J('pelvis'))
def idle(K,name,dur=4.,looks=((.4,14,0),(1.1,-22,4),(1.9,-6,-6),(2.7,30,2),(3.5,0,0)),pose=None,breath=1.,tags='idle stand',shift=1.,seed=3):
    """head saccades between holds, breathing, a little weight shift"""
    st=pose or K.stand(); F=int(dur*30); b=K.on(st,F,True); t=np.arange(F)/30; ws=.09*(K.h/.1)**.35; ev=[(a,y) for a,y,p in looks]; ep=[(a,p) for a,y,p in looks]; b.head[:,1]+=sacc(t,ev,ws); b.head[:,0]+=sacc(t,ep,ws); b.head[:,2]+=-.18*sacc(t,ev,ws); br=np.sin(2*np.pi*t/dur*round(dur*1.1)); b.pel[:,1]+=.004*K.h*br*breath; b.ch[:,0]+=-.5*br*breath; b.pel[:,0]+=.02*K.h*shift*np.sin(2*np.pi*t/dur+.7); b.pelr[:,2]+=1.0*shift*np.sin(2*np.pi*t/dur+.7); b.hp[:,1]-=.004*K.h*br*breath; b.hp[:,2]+=.06*K.nl*np.sin(np.radians(sacc(t,ev,ws)))**2; b.tail[:,0]+=noise(F,(1,2),seed,1.); return b.out(name,tags)
def peck(K,name,zs=(.80,.95,.72),dur=2.6,loop=True,pull=0.,beak=6,body=-16,h=.93,tags='eat ground loop',pitch=66):
    """bill to the ground at each z (in chest heights in front of the feet)"""
    F=int(dur*30); n=len(zs); k={}; L=K.h; hi=mod(K.ground(zs[0]*L,pitch*.72,body*.8,h+.02),); hi['hp'][1]+=.24*K.nl
    seg=F/(n+.55)
    for i,z in enumerate(zs):
        x=(.05 if i%2 else -.04)*L; dn=K.ground(z*L,pitch,body,h,x=x,yaw=-8+13*i); up=K.ground(z*L,pitch-12,body*.86,h+.015,x=x,yaw=-6+11*i); up['hp'][1]+=.30*K.nl; up['hp'][2]-=.10*K.nl; a=int(seg*i); q=seg/30
        k[a+int(seg*.10)]=up; k[a+int(seg*.10+max(3,2.4*(K.h/.1)**.5))]=dn; k[a+int(seg*.10+max(3,2.4*(K.h/.1)**.5)+2+pull*10)]=mod(dn); u2=mod(up)
        if pull: u2=K.ground(z*L-.05*L,pitch-26,body*.55,h+.02,lift=.45*K.nl,x=x); k[a+int(seg*.78)]=u2
        else: k[a+int(seg*.72)]=u2
    rise=K.stand(pitch=body*.2,h=.98,head=(.06,-.25,.18),headp=16); rise['head'][1]=20; k[int(seg*n+seg*.30)]=rise; b=seq(K.R,F,k,loop); o=np.zeros(F)
    downs=[a+int(seg*.10+max(3,2.4*(K.h/.1)**.5)) for a in [int(seg*i) for i in range(n)]]; t=np.arange(F); 
    for d in downs: o+=beak*np.exp(-((t-d+1.5)/1.6)**2)+beak*.6*np.exp(-((t-d-5)/1.6)**2)
    b.beak[:,0]=o; return b.out(name,tags,events=[[d,'peck'] for d in downs])
def preen(K,name,dur=4.6):
    st=K.stand(); F=int(dur*30); bw,bh=bodydim(K); C=chest_at(K,st)
    def at(p,dx,dy,dz,yaw,pitch,wing=0.): q=mod(p); T=C+np.array([dx*bw,dy*bh,dz*K.B]); q['hp']=T-(K.J('pelvis')+q['pel']); q['head'][:]=[pitch,yaw,0]; q['cl'][0]=wing; q['cl'][1]=6*wing; return q
    a=at(st,.95,.95,-.15,128,38,.10); a2=at(st,1.02,.78,-.42,142,46,.14); a3=at(st,.90,.98,-.50,150,40,.13); c=at(st,-.15,.42,.98,-14,78); c2=at(st,.18,.30,1.0,12,84); f=lambda x: int(x*30); k={0:st,f(.45):a,f(.9):a2,f(1.3):a,f(1.7):a3,f(2.1):a2,f(2.6):st,f(3.0):c,f(3.4):c2,f(3.8):c,f(4.25):st}; b=seq(K.R,F,k,True); t=np.arange(F)/30; w=sm(.4,.55,t)*(1-sm(2.1,2.3,t))+sm(2.95,3.1,t)*(1-sm(3.8,3.95,t)); b.beak[:,0]=w*(4+4*np.sin(2*np.pi*7*t)); b.hp[:,1]+=w*.018*K.nl*np.sin(2*np.pi*7*t+1); b.head[:,0]+=w*2.2*np.sin(2*np.pi*3.5*t); return b.out(name,'idle groom')
def ruffle(K,name,dur=1.7):
    st=K.stand(); F=int(dur*60); b=K.on(st,F,False,60); t=np.arange(F)/60; hz=11*(K.h/.1)**-.22; e=sm(.15,.40,t)*(1-sm(.95,1.45,t)); o=np.sin(2*np.pi*hz*t); b.pelr[:,2]+=e*7*o; b.ch[:,2]+=e*5*np.sin(2*np.pi*hz*t-.8); b.head[:,2]+=e*16*np.sin(2*np.pi*hz*t-1.6); b.hp[:,1]-=e*.18*K.nl; b.pelr[:,0]+=e*6; b.tail[:,1]+=np.clip(sm(.3,.5,t)*(1-sm(1.1,1.55,t)),0,1)*13*np.sin(2*np.pi*hz*.8*t); b.fan[:,0]+=e*8
    for q in(b.cl,b.cr): q[:,0]=e*(.13+.035*o); q[:,1]=e*8
    return b.out(name,'idle shake')
def sit(K,name,dur=4.,sleep=False):
    p=K.low(); bw,bh=bodydim(K); C=chest_at(K,p)
    if sleep: T=C+np.array([.42*bw,1.02*bh,-.12*K.B]); p['hp'][:]=T-(K.J('pelvis')+p['pel']); p['head'][:]=[26,158,0]; return idle(K,name,dur,((0,0,0),(1.,2,0)),p,2.2,'idle sleep lie',0.)
    p['hp'][1]-=.30*K.nl; p['hp'][2]-=.08*K.nl; return idle(K,name,dur,pose=p,tags='idle sit lie',shift=0.)
def takeoff(K,name,ts,hz,v,climb,st,n=5,up_end=10,fps=60):
    R=K.R; s0=K.stand(); f=K.fly(up_end); tl=.17*ts; toff=tl+.07*ts; T=tl+n/hz; F=int(round(T*fps))+1; t=np.arange(F)/fps; b=Bird(R,F,False,fps); fl=sm(tl-.02*ts,tl+.20*ts,t)[:,None]
    for k in CH: getattr(b,k)[:]=s0[k]*(1-fl)+f[k]*fl
    cr=sm(0,.10*ts,t)*(1-sm(tl-.05*ts,toff,t)); ex_=sm(tl-.05*ts,toff,t)*(1-sm(toff,toff+.12*ts,t)); b.pel[:,1]+=-.30*K.h*cr*.8+.22*K.leg*ex_; b.pelr[:,0]+=8*cr-(28 if ts<1.4 else 16)*np.exp(-((t-toff-.05*ts)/(.16*ts))**2); b.hp[:,1]+=.12*K.nl*np.exp(-((t-toff)/(.14*ts))**2)
    x=(t-tl)*hz; W=stroke(np.maximum(x,0),**st); hold=np.array([1,st.get('up',60),8,-6,-8,-4,1.]); a=sm(.02*ts,tl,t)[:,None]; op=W0+(hold-W0)*a; op[:,0]=sm(.0,tl*.95,t); g=sm(tl-.01,tl+.04*ts,t)[:,None]; W=op*(1-g)+W*g; b.cl[:]=b.cr[:]=W; acc=lambda e: np.cumsum(sm(tl,tl+e,t))/fps; b.root[:,2]=v*acc(.9*ts); b.root[:,1]=climb*acc(.30*ts); i=int(np.searchsorted(t,toff)); r=b.root[:,:3].copy(); r[i:]=r[i]+(r[i:]-r[i])*.25
    for sd in 'lr': sp=sm(toff,toff+.22*ts,t); getattr(b,'s'+sd)[:,0]=sp; f1=getattr(b,'f'+sd); f1[:]=s0['f'+sd]-r; f1[:]=f1*(1-sp[:,None])+f['f'+sd]*sp[:,None]; m=getattr(b,'m'+sd); m[:,0]=s0['m'+sd]*(1-sp)+f['m'+sd]*sp; m[:,0]+=46*sm(tl-.03*ts,toff,t)*(1-sp); getattr(b,'t'+sd)[:,0]=f['t'+sd]*sp+34*sm(tl,toff,t)*(1-sp)
    b.tail[:,0]+=12*np.exp(-((t-toff)/(.18*ts))**2); b.fan[:,0]+=9*np.exp(-((t-toff-.08*ts)/(.2*ts))**2); return b.out(name,'fly takeoff',0,tuple(b.root[-1]),events=[[i,'liftoff']]+[[int((tl+(k+.25)/hz)*fps),'flap'] for k in range(n)],next=f'{K.n}_flap')
def land(K,name,ts,hz,v,H,st,fps=60):
    R=K.R; s0=K.stand(); f=K.fly(8); n=3.; tt=n/hz+.10*ts; T=tt+.42*ts; F=int(round(T*fps))+1; t=np.arange(F)/fps; b=Bird(R,F,False,fps); u=np.clip(t/tt,0,1); fl=sm(tt-.05*ts,tt+.18*ts,t)[:,None]
    for k in CH: getattr(b,k)[:]=f[k]*(1-fl)+s0[k]*fl
    fp=sm(0,.45,u)*(1-sm(tt+.02*ts,tt+.28*ts,t)); b.pelr[:,0]+=-(34 if ts<1.8 else 26)*fp; b.hp[:]+=fp[:,None]*np.array([0,.30,-.10])*K.nl; b.tail[:,0]+=14*fp; b.fan[:,0]+=10*fp; x=t*hz+.0; W=stroke(x,**dict(st,sw=(20,4))); wf=sm(tt-.03*ts,tt+.30*ts,t)[:,None]; hold=np.array([.95,42,0,-10,-8,0,1.]); W=W*(1-sm(tt-.12*ts,tt,t)[:,None])+hold*sm(tt-.12*ts,tt,t)[:,None]; fo=hold+(W0-hold)*sm(tt+.02*ts,tt+.36*ts,t)[:,None]; q=(t>=tt)[:,None]; W=np.where(q,fo,W); b.cl[:]=b.cr[:]=W; D=v*tt*.42; b.root[:,2]=D*(1-(1-u)**2.2); b.root[:,1]=-H*(1-(1-u)**1.7); ab=np.exp(-((t-tt-.07*ts)/(.08*ts))**2)*(t>tt-.02); b.pel[:,1]-=.26*K.leg*ab; b.pelr[:,0]+=6*ab
    for sd in 'lr': sp=1-sm(.42,.96,u); getattr(b,'s'+sd)[:,0]=sp; reach=sm(.35,.80,u)*(1-sm(.85,1.,u)); f1=getattr(b,'f'+sd); f1[:]=f['f'+sd]*sp[:,None]+s0['f'+sd]*(1-sp[:,None])+np.array([0,.35,.55])*K.leg*reach[:,None]*0; getattr(b,'m'+sd)[:,0]=f['m'+sd]*sp+(s0['m'+sd]-26*(1-sm(tt,tt+.10*ts,t)))*(1-sp); getattr(b,'t'+sd)[:,0]=f['t'+sd]*sp**2-20*(1-sp)*(1-sm(tt-.04*ts,tt+.02*ts,t))
    return b.out(name,'fly land',0,tuple(b.root[-1]),events=[[int((k+.25)/hz*fps),'flap'] for k in range(int(n))]+[[int(tt*fps),'touch']],next=f'{K.n}_idle')
def dead(K,name,ts):
    st=K.stand(); F=int(.95*ts*30); bw,bh=bodydim(K); e=mod(st); e['pelr'][:]=[-4,0,104]; y=bw*.86; e['pel'][1]=y-K.J('pelvis')[1]; e['pel'][0]=.4*bh; e['hp'][:]=[.35*K.nl,-y+.30*bw,K.J('head')[2]-K.J('pelvis')[2]+.30*K.nl]; e['head'][:]=[24,20,78]; m_=mod(st); m_['pel'][1]-=.45*K.J('pelvis')[1]; m_['pelr'][:]=[16,0,42]; m_['hp'][1]-=.8*K.nl; m_['head'][:]=[40,10,30]
    for g,sd in((1,'l'),(-1,'r')): e['s'+sd][:]=1; e['f'+sd][:]=[-g*.2*K.J('toes_l')[0],.35*K.leg,-.25*K.leg]; e['m'+sd][:]=60; e['t'+sd][:]=80
    e['cl'][:]=[.30,-14,8,0,0,0,.8]; e['cr'][:]=[.10,-22,4,0,0,0,.95]; m_['cr'][:]=[.4,30,0,0,0,0,1]; m_['cl'][:]=[.2,20,0,0,0,0,1]; b=seq(K.R,F,{0:st,int(F*.34):m_,int(F*.62):e,F-1:mod(e)}); d=b.out('death','death',hold=True,next=f'{K.n}_dead'); z=K.on({k:getattr(b,k)[-1].copy() for k in CH+('root',)},2,True); return [d,z.out('dead','death lie')]
def hit(K,name,ts):
    """startled flinch: a hop with a flick of both wings"""
    st=K.stand(); F=int(.75*ts**.5*60); b=K.on(st,F,False,60); t=np.arange(F)/F; u=np.exp(-((t-.26)/.13)**2); c=np.exp(-((t-.08)/.06)**2)+.8*np.exp(-((t-.52)/.08)**2); b.pel[:,1]+=K.h*(.20*u-.13*c); b.pelr[:,0]+=-14*u+6*c; b.pelr[:,2]+=9*u; b.hp[:,1]+=.12*K.nl*u-.3*K.nl*c; b.head[:,1]+=26*sm(.1,.2,t)*(1-sm(.75,1,t))
    for q,g in((b.cl,0),(b.cr,.04)): e=sm(.05,.2,t-g)*(1-sm(.42,.85,t-g)); q[:,0]=.72*e; q[:,1]=e*(24+34*np.cos(2*np.pi*(t-g)*3.2)); q[:,4]=-10*e
    for sd in 'lr': getattr(b,'f'+sd)[:,1]+=.16*K.h*u*(u>.05); getattr(b,'m'+sd)[:,0]+=26*u; getattr(b,'t'+sd)[:,0]+=30*u
    return b.out(name,'pain',events={'pain':2})
def fall(K,name):
    f=K.fly(-30); F=24; b=K.on(f,F,True); w=2*np.pi*np.arange(F)/F; b.pelr[:,0]=48+16*np.sin(w); b.pelr[:,2]=38*np.sin(w+1); b.pelr[:,1]=24*np.cos(w); b.head[:]=np.stack([30+18*np.sin(w-1),20*np.cos(w),26*np.sin(w)],1); b.hp[:]=(K.J('head')-K.J('pelvis'))*[1,.2,1.05]
    for q,g in((b.cl,0),(b.cr,2.1)): q[:]=np.stack([.72+.12*np.sin(w+g),58+18*np.sin(w+g),8+0*w,-20+0*w,-24+10*np.sin(w-1+g),-14+0*w,1+0*w],1)
    b.root[:,1]=-9.*np.arange(F)/30; return b.out(name,'death fly fall',9.,(0,-9.*F/30,0,0))
def swim(K,name,v=.35,dur=2.,idle_=False):
    S=K.R.spec; bw,bh=bodydim(K); cy=np.mean([q[0] for q in S['body'][2:5]]); st=K.stand(pitch=2,h=1.); F=int(dur*30); b=K.on(st,F,True); w=2*np.pi*np.arange(F)/F; b.pel[:,1]=-(cy-bh)-.62*bh*1.0+.012*bh*np.sin(w); b.pel[:,2]=-K.J('pelvis')[2]*.5; b.pelr[:,0]=-2+1.4*np.sin(w+.8); b.pelr[:,2]=1.6*np.sin(w); p=K.J('head')+np.array([0,.03,-.16])*K.nl; K.head_at(b,p[1]+b.pel[:,1]*.92,p[2]+b.pel[:,2]); b.head[:]=[K.P['headp'],0,0]; b.head[:,1]=8*np.sin(w)
    for sd,g,ph in(('l',1,0.),('r',-1,np.pi)): getattr(b,'s'+sd)[:]=1; q=w*1+ph; getattr(b,'f'+sd)[:]=np.stack([0*w-g*.1*K.J('toes_l')[0],.18*K.leg+.16*K.leg*np.clip(np.sin(q),0,1),-.30*K.leg+(.12 if idle_ else .55)*K.leg*np.cos(q)],1); getattr(b,'m'+sd)[:,0]=22-(12 if idle_ else 34)*np.cos(q); getattr(b,'t'+sd)[:,0]=28-(10 if idle_ else 40)*np.cos(q+.5)
    b.root[:,2]=v*np.arange(F)/30; return b.out(name,'water swim'+(' idle' if idle_ else ' loco'),v,(0,0,v*dur,0),note='y = 0 is the water surface')
def spread(K,name,dur=5.,el=14,tags='idle spread'):
    st=K.stand(pitch=min(K.st+8,40),head=tuple(np.array(K.P['head'])+[0,-.05,-.02])); F=int(dur*30); b=K.on(st,F,True); t=np.arange(F)/F*2*np.pi; b.cl[:]=b.cr[:]=[1,el,-6,-26,-4,4,1.05]
    for q,g in((b.cl,0),(b.cr,1.3)): q[:,1]+=2.2*np.sin(2*t+g)+1.2*np.sin(5*t+g); q[:,3]+=2*np.sin(3*t+g); q[:,5]+=2*np.sin(5*t+1+g)
    b.fan[:]+=6; b.head[:,1]=sacc(np.arange(F)/30,[(.6,32),(2.0,-28),(3.6,0)],.16); b.pel[:,0]+=.012*K.h*np.sin(t); return b.out(name,tags)
def call(K,name,dur=2.8,n=6,fwd=1.):
    st=K.stand(); F=int(dur*30); lo=K.stand(pitch=K.st*.3,head=(0,-.75*fwd,.30*fwd),headp=26); up=K.stand(pitch=K.st+9,head=(0,.10,.05),headp=-34); f=lambda x:int(x*30); b=seq(K.R,F,{0:st,f(.35):lo,f(.7):mod(lo),f(1.05):up,f(2.2):mod(up),F-1:st}); t=np.arange(F)/30; o=0*t; ev=[]
    for i in range(n): c=.62+i*.27; ev.append([int(c*30),'call']); g=np.exp(-((t-c)/.075)**2); o+=g*26; b.head[:,0]+=-5*g; b.hp[:,1]+=.03*K.nl*g; b.ch[:,0]+=1.6*g
    b.beak[:,0]=np.minimum(o,28); return b.out(name,'voice',events=ev)
SP=dict(
 pigeon=dict(ts=1.,walk=dict(v=.38,step=.100,hold=.56,roll=2.,yaw=2.5,bob=.022),run=dict(v=1.15,step=.165,duty=.52,hold=.30,lift=.5,bob=.05),hz=6.5,v=15.,st=dict(up=62,dn=42,fold=.55),hard=dict(up=84,dn=56,fold=.62,wr=(14,34),tw=(16,18)),bank=34,fps=60,glide=12.),
 sparrow=dict(ts=.72,hz=13.3,v=9.,st=dict(up=60,dn=42,fold=.72),hard=dict(up=82,dn=55,fold=.75,wr=(12,30)),bank=38,fps=120,glide=8.),
 gull=dict(ts=1.55,walk=dict(v=.52,step=.210,roll=3.,yaw=3,bob=.02),run=dict(v=1.7,step=.40,duty=.48,lift=.5,bob=.05),hz=2.7,v=10.5,st=dict(up=44,dn=27,fold=.20,wr=(9,26),tw=(9,11),sw=(8,6),fi=(8,6)),hard=dict(up=64,dn=40,fold=.42,wr=(12,34),tw=(14,16)),bank=30,fps=30,glide=10.),
 vulture=dict(ts=1.75,walk=dict(v=.50,step=.225,roll=5.,yaw=3.5,bob=.025,width=.75),hz=3.2,v=11.,st=dict(up=44,dn=30,fold=.34,wr=(8,24),tw=(10,12),fi=(20,8)),hard=dict(up=62,dn=40,fold=.46,wr=(12,30),fi=(24,8)),bank=26,fps=30,glide=11.),
 pelican=dict(ts=2.1,walk=dict(v=.46,step=.230,roll=7.,yaw=5,bob=.02,width=.8),hz=2.25,v=11.5,st=dict(up=38,dn=25,fold=.16,wr=(8,20),tw=(9,10),sw=(7,5),fi=(14,6)),hard=dict(up=56,dn=36,fold=.36,wr=(12,28),fi=(18,8)),bank=24,fps=30,glide=11.))
def clips(R):
    K=Kit(R); n=R.name; P=SP[n]; O=[]; A=O.append; ts=P['ts']; fps=P['fps']; big=n in('gull','vulture','pelican')
    A(idle(K,'idle')); A(idle(K,'alert',3.,((.2,-34,-4),(1.0,20,-6),(1.7,46,-2),(2.4,0,0)),K.stand(pitch=K.st+6,h=1.03,head=(0,.22 if n!='vulture' else .5,.02),headp=0),1.,'idle alert'))
    if 'walk' in P: A(walk(K,'walk',**P['walk'])); s2=mod(K.stand(pitch=2,head=(0,-.35,.35),headp=8)); 
    if n=='pigeon': A(walk(K,'walk_slow',.20,.070,hold=.60,bob=.015)); A(walk(K,'run',pose=K.stand(pitch=6,head=(0,-.1,.28)),**P['run'])); cp=K.stand(pitch=30,h=.98,head=(0,-.38,-.22),headp=20); cp['fan'][:]=15; cp['tail'][0]=16; cp['cl'][:]=cp['cr'][:]=[.07,0,0,0,0,0,1]; A(walk(K,'court',.16,.052,hold=0,roll=5,yaw=9,bob=.03,pose=cp,tags='loco court voice'))
    if n=='sparrow': A(hop(K,'hop',.62,.115)); A(hop(K,'walk',.34,.066,lift=.18)); A(hop(K,'run',1.0,.165,air=.6,lift=.45,wing=.12))
    if n=='gull': A(walk(K,'run',pose=K.stand(pitch=4,head=(0,-.2,.25)),wing=lambda t: np.tile([.55,34,0,0,0,0,1.],(len(t),1)),**P['run']))
    if n=='vulture': A(hop(K,'run',1.7,.46,air=.58,lift=.45,wing=.40))
    if n=='pigeon': A(peck(K,'peck')); A(peck(K,'eat',(.85,.72,.98,.8),3.2))
    if n=='sparrow': A(peck(K,'peck',(.8,.95),1.5,body=-22)); A(peck(K,'eat',(.85,1.0,.75),2.2,body=-22))
    if n=='gull': A(peck(K,'peck',(.85,1.0),2.6,body=-18,h=.92)); A(peck(K,'eat',(.85,.95),3.0,pull=.5,body=-18,h=.92))
    if n=='vulture': A(peck(K,'peck',(.85,1.0),2.8,body=-18,h=.92)); A(peck(K,'eat',(.85,.95),3.2,pull=.6,body=-20,h=.92,pitch=72))
    if n=='pelican': A(peck(K,'peck',(1.15,),2.4,body=-4,h=.97,pitch=70,beak=9))
    A(preen(K,'preen')); A(ruffle(K,'ruffle',1.7 if not big else 2.2)); A(sit(K,'sit')); A(sit(K,'sleep',5.,True)); A(takeoff(K,'takeoff',ts,P['hz']*1.18,P['v']*.62,2.6 if not big else 1.7,P['hard'],5 if not big else 4)); A(land(K,'land',ts,P['hz']*1.12,P['v']*.60,1.2 if not big else 2.2,P['hard']))
    cy=dict(pigeon=1,sparrow=1,gull=1,vulture=1,pelican=1)[n]; A(flap(K,'flap',P['hz'],P['v'],P['st'],fps=fps)); A(flap(K,'flap_hard',P['hz']*1.2,P['v']*.45,P['hard'],fps=fps,pitch=26,bodya=.8,climb=2.0 if not big else 1.2)); A(glide(K,'glide',P['glide']))
    for g,sd in((1,'l'),(-1,'r')): A(glide(K,'bank_'+sd,P['glide'],2.4,roll=g*P['bank'],rock=1.2,seed=5)); 
    if n in('gull','vulture','pelican'): A(flap(K,'flap_glide',P['hz'],P['v'],P['st'],fps=fps,cyc={'gull':3,'vulture':4,'pelican':5}[n],glide={'gull':3,'vulture':8,'pelican':5}[n])); A(glide(K,'soar',P['glide']*.85,5.,rock=4. if n=='vulture' else 2.,el=6 if n=='vulture' else 0,tags='fly glide soar loop',seed=9))
    if n=='sparrow': A(flap(K,'bound',P['hz'],P['v'],P['st'],fps=fps,cyc=6,glide=3))
    if n in('gull','pelican'): A(swim(K,'swim',.35 if n=='gull' else .45,2. if n=='gull' else 2.4)); A(swim(K,'float',0.,3.,True))
    if n in('gull','vulture','pelican'): A(spread(K,'spread'))
    if n=='gull': A(call(K,'call'))
    if n=='sparrow': A(call(K,'call',1.6,3,0.))
    O+=dead(K,'dead',ts); A(hit(K,'hit',ts)); A(fall(K,'fall')); return O
