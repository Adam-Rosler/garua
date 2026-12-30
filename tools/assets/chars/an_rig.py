"""Animal rigs.  Two canonical joint tables (quad, bird).  ALL bind rotations are identity: a joint's local rotation is the delta from the standing bind pose in model axes
(X = animal's left, Y up, Z forward), so pitch down = +X, yaw left = +Y, right side down = +Z.  Every animal class only has its own joint positions."""
import numpy as np
def _t(rows):
    n=[]; p=[]; names=[r[0] for r in rows]
    for a,b in rows: n.append(a); p.append(names.index(b) if b else -1)
    return n,p
def _lr(rows): return [(f'{a}_{s}',(f'{b[:-1]}{s}' if b.endswith('_*') else b)) for s in 'lr' for a,b in rows]
QUAD=_t([('pelvis',None),('spine1','pelvis'),('spine2','spine1'),('chest','spine2'),('neck1','chest'),('neck2','neck1'),('head','neck2'),('jaw','head'),('ear_l','head'),('ear_r','head'),('lid_l','head'),('lid_r','head'),('tail1','pelvis'),('tail2','tail1'),('tail3','tail2'),('tail4','tail3'),('tail5','tail4'),('tail6','tail5')]
  +_lr([('scapula','chest'),('upperarm','scapula_*'),('forearm','upperarm_*'),('hand','forearm_*'),('paw','hand_*')])+_lr([('thigh','pelvis'),('shin','thigh_*'),('hock','shin_*'),('toes','hock_*')]))
BIRD=_t([('pelvis',None),('chest','pelvis'),('neck1','chest'),('neck2','neck1'),('neck3','neck2'),('head','neck3'),('beak','head'),('tail','pelvis'),('tail_l','tail'),('tail_r','tail')]
  +_lr([('humerus','chest'),('ulna','humerus_*'),('hand','ulna_*'),('prim1','hand_*'),('prim2','hand_*'),('prim3','hand_*'),('sec1','ulna_*'),('sec2','ulna_*')])+_lr([('thigh','pelvis'),('shin','thigh_*'),('tarsus','shin_*'),('toes','tarsus_*')])+[('scap_l','chest'),('scap_r','chest')])
RIGS=dict(quad=QUAD,bird=BIRD); STRIDE=max(len(QUAD[0]),len(BIRD[0]))
IX={k:{n:i for i,n in enumerate(v[0])} for k,v in RIGS.items()}
def mirror(rig):
    n=RIGS[rig][0]; ix=IX[rig]; return [ix[(x[:-2]+('_r' if x.endswith('_l') else '_l'))] if x[-2:] in('_l','_r') else i for i,x in enumerate(n)]
r6=lambda a: [round(float(x),6) for x in np.asarray(a).reshape(-1)]
class Rig:
    """wp: {joint name: (x,y,z)} bind positions; right side is filled from the left"""
    def __init__(s,rig,wp,name=''):
        s.rig=rig; s.name=name; s.names,s.par=RIGS[rig]; s.ix=IX[rig]; s.n=len(s.names); P=np.zeros((s.n,3)); ok=np.zeros(s.n,bool)
        for k,v in wp.items():
            P[s.ix[k]]=v; ok[s.ix[k]]=True
            if k.endswith('_l') and k[:-2]+'_r' not in wp: P[s.ix[k[:-2]+'_r']]=np.array(v)*[-1,1,1]; ok[s.ix[k[:-2]+'_r']]=True
        assert ok.all(),[s.names[i] for i in np.nonzero(~ok)[0]]
        s.wp=P; s.t=P.copy(); s.t[1:]-=P[np.array(s.par[1:])]
    def meta(s):
        ib=np.zeros((s.n,3,4)); ib[:,:3,:3]=np.eye(3); ib[:,:,3]=-s.wp
        return dict(rig=s.rig,joints=[dict(name=n,parent=p,mirror=m) for n,p,m in zip(s.names,s.par,mirror(s.rig))],t=r6(s.t),r=[0,0,0,1]*s.n,invBind=r6(ib),pelvisHeight=round(float(s.wp[0][1]),5))
# quaternion helpers (xyzw)
def qmul(a,b):
    a,b=np.broadcast_arrays(a,b); ax,ay,az,aw=np.moveaxis(a,-1,0); bx,by,bz,bw=np.moveaxis(b,-1,0); return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(a): return a*np.array([-1,-1,-1,1.])
def qrot(q,v):
    v=np.asarray(v,float); u=q[...,:3]; u,v=np.broadcast_arrays(u,v); t=2*np.cross(u,v); return v+q[...,3:]*t+np.cross(u,t)
def qax(ax,deg):
    deg=np.asarray(deg,float); h=np.radians(deg)*.5; o=np.zeros(h.shape+(4,)); o[...,'xyz'.index(ax)]=np.sin(h); o[...,3]=np.cos(h); return o
def qeul(pitch,yaw,roll):
    """yaw * pitch * roll (degrees): pitch + = nose down, yaw + = turn left, roll + = LEFT side down (rotation about +Z by -roll)"""
    return qmul(qmul(qax('y',yaw),qax('x',pitch)),qax('z',np.negative(roll)))
def qnorm(q): return q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-12)
def qcont(q):
    q=q.copy(); d=(q[1:]*q[:-1]).sum(-1); s=np.concatenate([np.ones((1,)+d.shape[1:]),np.cumprod(np.where(d<0,-1,1),0)],0); return q*s[...,None]
def qslerp(a,b,t):
    d=(a*b).sum(-1,keepdims=True); b=np.where(d<0,-b,b); d=np.clip(np.abs(d),0,1); th=np.arccos(d); s=np.sin(th); t=np.asarray(t,float); t=t[...,None] if t.ndim<a.ndim else t; k=s<1e-5; return qnorm(np.where(k,a+(b-a)*t,(np.sin((1-t)*th)*a+np.sin(t*th)*b)/np.where(k,1,s)))
def qmat2q(M):
    m=np.asarray(M); t=m[...,0,0]+m[...,1,1]+m[...,2,2]; q=np.zeros(m.shape[:-2]+(4,)); a=[t,m[...,0,0]-m[...,1,1]-m[...,2,2],m[...,1,1]-m[...,0,0]-m[...,2,2],m[...,2,2]-m[...,0,0]-m[...,1,1]]; k=np.argmax(np.stack(a,-1),-1)
    for c in range(4):
        s=k==c
        if not s.any(): continue
        w=m[s]; r=np.sqrt(np.maximum(1+a[c][s],1e-12))*2
        if c==0: v=[(w[:,2,1]-w[:,1,2])/r,(w[:,0,2]-w[:,2,0])/r,(w[:,1,0]-w[:,0,1])/r,.25*r]
        elif c==1: v=[.25*r,(w[:,0,1]+w[:,1,0])/r,(w[:,0,2]+w[:,2,0])/r,(w[:,2,1]-w[:,1,2])/r]
        elif c==2: v=[(w[:,0,1]+w[:,1,0])/r,.25*r,(w[:,1,2]+w[:,2,1])/r,(w[:,0,2]-w[:,2,0])/r]
        else: v=[(w[:,0,2]+w[:,2,0])/r,(w[:,1,2]+w[:,2,1])/r,.25*r,(w[:,1,0]-w[:,0,1])/r]
        q[s]=np.stack(v,-1)
    return qnorm(q)
def fk(R,rot,pel):
    F=len(rot); P=np.zeros((F,R.n,3)); Q=np.zeros((F,R.n,4))
    for i,p in enumerate(R.par):
        if p<0: P[:,i]=pel; Q[:,i]=rot[:,i]
        else: P[:,i]=P[:,p]+qrot(Q[:,p],R.t[i]); Q[:,i]=qmul(Q[:,p],rot[:,i])
    return P,Q
