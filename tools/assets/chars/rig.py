"""Canonical GARUA human rig: 64 joints (0-25 core, 26-53 fingers, 54-63 face), proportion classes, quaternion/FK helpers.
Units metres, Y up, character faces +Z, its LEFT is +X.  Quaternions xyzw.  Joint frames are the Biped ones: X along the bone, Z = flexion axis."""
import os, json, numpy as np, rbio
C='Bip01 '
CORE=[('pelvis',None,'Pelvis'),('spine1','pelvis','Spine'),('spine2','spine1','Spine1'),('spine3','spine2','Spine2'),('neck','spine3','Neck'),('head','neck','Head')]
for s,S in(('l','L'),('r','R')):
    CORE+=[(f'clavicle_{s}','spine3',f'{S} Clavicle'),(f'upperarm_{s}',f'clavicle_{s}',f'{S} UpperArm'),(f'forearm_{s}',f'upperarm_{s}',f'{S} Forearm'),(f'hand_{s}',f'forearm_{s}',f'{S} Hand')]
for s,S in(('l','L'),('r','R')):
    CORE+=[(f'thigh_{s}','pelvis',f'{S} Thigh'),(f'calf_{s}',f'thigh_{s}',f'{S} Calf'),(f'foot_{s}',f'calf_{s}',f'{S} Foot'),(f'toe_{s}',f'foot_{s}',f'{S} Toe0')]
for s in 'lr': CORE+=[(f'uptwist_{s}',f'upperarm_{s}',None),(f'foretwist_{s}',f'forearm_{s}',None)]
FING=[]
for s,S in(('l','L'),('r','R')):
    for fi,fn in enumerate(('thumb','index','middle','ring','pinky')):
        for k in range(2 if fi==4 else 3): FING.append((f'{fn}{k+1}_{s}',f'hand_{s}' if k==0 else f'{fn}{k}_{s}',f'{S} Finger{fi}'+('' if k==0 else str(k))))
FACE=[('jaw','head','MJaw'),('lip_lower','jaw','MBottomLip'),('lip_upper','head','MUpperLip'),('mouth_l','head','LMouthCorner'),('mouth_r','head','RMouthCorner'),('eye_l','head','LEye'),('eye_r','head','REye'),('lids','head',None),('brow_l','head',None),('brow_r','head',None)]
J=CORE+FING+FACE; NAMES=[j[0] for j in J]; IX={n:i for i,n in enumerate(NAMES)}; PAR=[IX[j[1]] if j[1] else -1 for j in J]; SRC=[C+j[2] if j[2] else None for j in J]
NJ=len(J); NCORE=len(CORE); NBODY=NCORE+len(FING); assert (NJ,NCORE,NBODY)==(64,26,54)
MIRROR=[IX[n[:-2]+('_r' if n.endswith('_l') else '_l')] if n[-2:] in('_l','_r') else IX[n] for n in NAMES]
# source facial bones folded into the reduced set  {source: {joint: share}}
FOLD={'MTongue':{'jaw':1},'LMouthBottom':{'lip_lower':1},'RMouthBottom':{'lip_lower':1},'LMasseter':{'head':.7,'jaw':.3},'RMasseter':{'head':.7,'jaw':.3},'LUpperlip':{'lip_upper':1},'RUpperlip':{'lip_upper':1},
 'LCaninus':{'mouth_l':.45,'lip_upper':.15,'head':.4},'RCaninus':{'mouth_r':.45,'lip_upper':.15,'head':.4},'LCheek':{'head':.75,'mouth_l':.25},'RCheek':{'head':.75,'mouth_r':.25},'LEyeBlinkTop':{'lids':1},'REyeBlinkTop':{'lids':1},'LEyeBlinkBottom':{'head':1},'REyeBlinkBottom':{'head':1},
 'LInnerEyebrow':{'brow_l':1},'RInnerEyebrow':{'brow_r':1},'LOuterEyebrow':{'brow_l':1},'ROuterEyebrow':{'brow_r':1},'MMiddleEyebrow':{'brow_l':.4,'brow_r':.4,'head':.2},'MNose':{'head':1},'L Finger42':{'pinky2_l':1},'R Finger42':{'pinky2_r':1}}
def fold(src):
    n=src[len(C):]
    if src in SRC: return {IX[NAMES[SRC.index(src)]]:1.}
    if n in FOLD: return {IX[k]:v for k,v in FOLD[n].items()}
    return None
# ---------- quaternion helpers (xyzw, arrays of shape (...,4))
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(np.asarray(a),-1,0); bx,by,bz,bw=np.moveaxis(np.asarray(b),-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz],-1)
def qinv(q): return np.asarray(q)*np.array([-1,-1,-1,1.])
def qrot(q,v):
    q=np.asarray(q); u=q[...,:3]; w=q[...,3:]; t=2*np.cross(u,v); return v+w*t+np.cross(u,t)
def qnorm(q): return q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-12)
def qaxis(ax,ang):
    ax=np.asarray(ax,float); ax=ax/np.maximum(np.linalg.norm(ax,axis=-1,keepdims=True),1e-12); a=np.asarray(ang,float)[...,None]*.5
    return np.concatenate([ax*np.sin(a),np.broadcast_to(np.cos(a),ax.shape[:-1]+(1,)) if a.shape[:-1]!=ax.shape[:-1] and a.ndim<ax.ndim else np.cos(a)],-1) if ax.ndim==np.asarray(a).ndim else np.concatenate([np.broadcast_to(ax,a.shape[:-1]+(3,))*np.sin(a),np.cos(a)],-1)
def qeuler(x=0,y=0,z=0,order='yxz'):
    """intrinsic, degrees"""
    q=np.array([0,0,0,1.]); d={'x':x,'y':y,'z':z}
    for c in order: q=qmul(q,qaxis(np.eye(3)['xyz'.index(c)],np.radians(d[c])))
    return q
def qmat(q):
    x,y,z,w=np.moveaxis(np.asarray(q,float),-1,0)
    return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def matq(m):
    m=np.asarray(m,float); sh=m.shape[:-2]; m=m.reshape(-1,3,3); t=np.trace(m,axis1=1,axis2=2); K=np.stack([m[:,0,0],m[:,1,1],m[:,2,2],t],1); c=K.argmax(1); q=np.zeros((len(m),4))
    for k in range(4):
        s=c==k
        if not s.any(): continue
        a=m[s]
        if k==3: r=np.sqrt(1+t[s]); w=.5*r; r=.5/r; q[s]=np.stack([(a[:,2,1]-a[:,1,2])*r,(a[:,0,2]-a[:,2,0])*r,(a[:,1,0]-a[:,0,1])*r,w],1)
        else:
            i,j,l=k,(k+1)%3,(k+2)%3; r=np.sqrt(np.maximum(1+a[:,i,i]-a[:,j,j]-a[:,l,l],1e-12)); v=np.zeros((len(a),4)); v[:,i]=.5*r; r=.5/r; v[:,3]=(a[:,l,j]-a[:,j,l])*r; v[:,j]=(a[:,j,i]+a[:,i,j])*r; v[:,l]=(a[:,l,i]+a[:,i,l])*r; q[s]=v
    return qnorm(q).reshape(sh+(4,))
def qslerp(a,b,t):
    a=np.asarray(a,float); b=np.asarray(b,float); t=np.asarray(t,float)[...,None]; d=(a*b).sum(-1,keepdims=True); b=np.where(d<0,-b,b); d=np.clip(np.abs(d),0,1); th=np.arccos(d); s=np.sin(th)
    k=s<1e-4; ss=np.where(k,1,s); return qnorm(np.where(k,a*(1-t)+b*t,(np.sin((1-t)*th)*a+np.sin(t*th)*b)/ss))
def qcont(q,axis=0):
    """make a quaternion track sign-continuous along axis 0"""
    q=np.array(q); d=(q[1:]*q[:-1]).sum(-1); s=np.cumprod(np.where(d<0,-1,1),0); q[1:]*=s[...,None]; return q
def qlog(q):
    """rotation vector"""
    q=np.asarray(q,float); q=np.where(q[...,3:]<0,-q,q); v=q[...,:3]; n=np.linalg.norm(v,axis=-1,keepdims=True); a=2*np.arctan2(n,q[...,3:]); return np.where(n<1e-9,2*v,v/np.maximum(n,1e-12)*a)
def qexp(r):
    r=np.asarray(r,float); a=np.linalg.norm(r,axis=-1,keepdims=True); return np.where(a<1e-9,np.concatenate([r/2,np.ones_like(a)],-1),np.concatenate([r/np.maximum(a,1e-12)*np.sin(a/2),np.cos(a/2)],-1))
def twist_x(q):
    """signed twist angle about X of a rotation"""
    q=np.asarray(q); s=np.where(q[...,3]<0,-1,1); return 2*np.arctan2(q[...,0]*s,q[...,3]*s)
QX=lambda a: np.stack([np.sin(np.asarray(a)/2),np.zeros_like(np.asarray(a,float)),np.zeros_like(np.asarray(a,float)),np.cos(np.asarray(a)/2)],-1)
# ---------- forward kinematics
def fk(rot,trans,par=PAR):
    """rot (...,J,4) local, trans (...,J,3) local -> world pos, world rot"""
    n=rot.shape[-2]; sh=np.broadcast_shapes(rot.shape[:-2],trans.shape[:-2]); P=np.zeros(sh+(n,3)); Q=np.zeros(sh+(n,4))
    for i in range(n):
        p=par[i]
        if p<0: P[...,i,:]=trans[...,i,:]; Q[...,i,:]=rot[...,i,:]
        else: P[...,i,:]=P[...,p,:]+qrot(Q[...,p,:],trans[...,i,:]); Q[...,i,:]=qmul(Q[...,p,:],rot[...,i,:])
    return P,Q
def src_world(r):
    trs=r['trs'] if 'trs' in r else r['rest_trs']; trs=trs.astype(np.float64); names=[n.replace('Bip02','Bip01') for n in r['names']]
    q=qnorm(trs[...,3:7]); P,Q=fk(q,trs[...,:3]*0.01,list(r['node_parent'])); return names,P,Q
K_FORE=0.9   # share of the wrist twist carried by foretwist
def reduce(names,P,Q,bind=None):
    """source world transforms -> canonical 64-joint world transforms (twists filled from `bind` = canonical bind {t,r})"""
    sh=P.shape[:-2]; p=np.zeros(sh+(NJ,3)); q=np.zeros(sh+(NJ,4)); q[...,3]=1; ix={n:i for i,n in enumerate(names)}
    for j,s in enumerate(SRC):
        if s: p[...,j,:]=P[...,ix[s],:]; q[...,j,:]=Q[...,ix[s],:]
    g=lambda n:(P[...,ix[C+n],:],Q[...,ix[C+n],:])
    h=IX['head']; lt,lq=g('LEye'); rt,rq=g('REye'); p[...,IX['lids'],:]=(lt+rt)/2; q[...,IX['lids'],:]=q[...,h,:]
    for s,S in(('l','L'),('r','R')): p[...,IX[f'brow_{s}'],:]=(g(f'{S}InnerEyebrow')[0]+g(f'{S}OuterEyebrow')[0])/2; q[...,IX[f'brow_{s}'],:]=q[...,h,:]
    for s in 'lr':
        u,f,hd=IX[f'upperarm_{s}'],IX[f'forearm_{s}'],IX[f'hand_{s}']; p[...,IX[f'uptwist_{s}'],:]=p[...,u,:]; q[...,IX[f'uptwist_{s}'],:]=q[...,u,:]
        p[...,IX[f'foretwist_{s}'],:]=(p[...,f,:]+p[...,hd,:])/2; q[...,IX[f'foretwist_{s}'],:]=q[...,f,:]
    return p,q
def to_local(p,q):
    t=np.zeros_like(p); r=np.zeros_like(q)
    for i in range(p.shape[-2]):
        a=PAR[i]
        if a<0: t[...,i,:]=p[...,i,:]; r[...,i,:]=q[...,i,:]
        else: iq=qinv(q[...,a,:]); t[...,i,:]=qrot(iq,p[...,i,:]-p[...,a,:]); r[...,i,:]=qmul(iq,q[...,i,:])
    return t,qnorm(r)
def fill_twists(r,bind_r,k=K_FORE):
    """set the 4 procedural twist joints from the arm/hand local rotations (…,64,4)"""
    for s in 'lr':
        u,h=IX[f'upperarm_{s}'],IX[f'hand_{s}']
        tu=twist_x(qmul(qinv(bind_r[u]),r[...,u,:])); r[...,IX[f'uptwist_{s}'],:]=QX(-tu)
        tf=twist_x(qmul(r[...,h,:],qinv(bind_r[h]))); r[...,IX[f'foretwist_{s}'],:]=QX(k*tf)
    return r
# ---------- proportion classes
CLASS_REF={'m':'Avatars/Adults/Male_Adult_08/Export/Male_Adult_08.fbx','f':'Avatars/Adults/Female_Adult_01/Export/Female_Adult_01.fbx'}
_cache={}
def bind(cls):
    """canonical bind of a proportion class: dict t (64,3), r (64,4) local; wp, wq world"""
    if cls not in _cache:
        r=rbio.dump('mesh',os.path.join(rbio.RB,CLASS_REF[cls])); n,P,Q=src_world(r); p,q=reduce(n,P,Q); t,l=to_local(p,q); _cache[cls]=dict(t=t,r=l,wp=p,wq=qnorm(q))
    return _cache[cls]
def ibm(cls):
    """(64,3,4) row-major inverse bind matrices"""
    b=bind(cls); R=qmat(b['wq']); Ri=np.swapaxes(R,-1,-2); return np.concatenate([Ri,-(Ri@b['wp'][...,None])],-1)
def mirror_local(r,t=None,bind_r=None):
    """mirror local rotations left<->right (all joints but the pelvis: swap sides, q -> (-x,-y,z,w)). Pelvis handled in world space (reflect X)."""
    o=np.array(r)[...,MIRROR,:]*np.array([-1,-1,1,1.])
    # pelvis: world rotation R -> S R S'  with S=diag(-1,1,1), S'=diag(1,1,-1)
    m=qmat(np.asarray(r)[...,0,:]); m=np.diag([-1,1,1.])@m@np.diag([1,1,-1.]); o[...,0,:]=matq(m); return o
if __name__=='__main__':
    np.set_printoptions(precision=4,suppress=True,linewidth=160)
    for c in CLASS_REF:
        b=bind(c); p,q=fk(b['r'],b['t']); print(c,'fk err',np.abs(p-b['wp']).max(),'pelvis',b['wp'][0],'head',b['wp'][5],'mirror err',np.degrees(np.abs(qlog(qmul(qinv(mirror_local(b['r'])),b['r'])))).max(), 'legs',np.linalg.norm(b['t'][IX['calf_l']])+np.linalg.norm(b['t'][IX['foot_l']]))
    a,b=bind('m'),bind('f'); d=np.degrees(np.linalg.norm(qlog(qmul(qinv(a['r']),b['r'])),axis=1)); print('m vs f bind rot diff',{NAMES[i]:round(float(d[i]),1) for i in np.argsort(-d)[:14]})
