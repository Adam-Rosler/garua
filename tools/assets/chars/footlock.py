"""Foot locking of locomotion clips (mocap and authored).  While a foot is planted its contact point - first the heel, then the ball of the foot - stands still in the world
(root motion included); the correction is a horizontal offset of the ankle that eases through the swing phase, solved with two-bone IK that keeps knee plane and foot orientation.
Where a leg would over-stretch the pelvis sinks by a few millimetres.      python footlock.py [clip ...]  prints slide before -> after"""
import os, sys, numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import rig; from rig import IX, qmul, qinv, qrot, matq, qmat
nz=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); sm=lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def eligible(c): t=set(c['tags']); return bool(t&{'loco','turn','step'}) and not t&{'stairs','water','climb','vehicle','vault','slide','jump','swim','ladder'} and 'climb' not in c and c.get('rooty') is None and len(c['rot'])>6
def runs(on,loop):
    """[(start, length)] of true runs, wrapping round in loops"""
    F=len(on)
    if on.all(): return [(0,F)]
    r=[]; i=0
    st=[k for k in range(F) if on[k] and not (on[k-1] if (k or loop) else False)]
    for s in st:
        n=0
        while n<F and (loop or s+n<F) and on[(s+n)%F]: n+=1
        r.append((s,n))
    return r
def lock(c,world,cap=.028):
    """c = clip dict (rot (F,54,4), pelvis, root, rootEnd, loop, cls); changes rot / pelvis in place.  Returns (largest offset, largest pelvis drop) in metres"""
    b=rig.bind(c['cls']); bp=b['wp']; F=len(c['rot']); loop=c['loop']; fps=c['fps']; P,Q=world(c); e=np.array([c['rootEnd'][0],0,c['rootEnd'][1]],float); sp=max(float(c['speed']),float(np.linalg.norm(e))/max(F/fps,1e-3)); lim=max(.75,.30*sp); off={}; big=0.
    ext=lambda x,k: x[k%F]+(np.floor_divide(k,F)[...,None]*e if loop else 0)
    for s in 'lr':
        f,t=P[:,IX[f'foot_{s}']],P[:,IX[f'toe_{s}']]; hf=f[:,1]-bp[IX[f'foot_{s}']][1]; ht=t[:,1]-bp[IX[f'toe_{s}']][1]
        def vel(x): k=np.arange(F); a=ext(x,k-1) if loop else x[np.maximum(k-1,0)]; z=ext(x,k+1) if loop else x[np.minimum(k+1,F-1)]; return np.linalg.norm(((z-a)*.5*fps)[:,[0,2]],axis=1)
        on=((ht<.026)&(vel(t)<lim))|((hf<.026)&(vel(f)<lim)); o=on.copy()
        for i in range(F):
            if not on[i] and (loop or 0<i<F-1) and on[i-1] and on[(i+1)%F]: o[i]=True
        L=[(a,n) for a,n in runs(o,loop) if n>=3 or (n>=2 and sp>4)]; d=np.full((F,3),np.nan); wb=sm(-.012,.030,hf-ht)      # 0 = weight on the heel, 1 = on the ball
        for a,n in L:
            k=np.arange(a,a+n); i=k%F; m=int(np.argmin(np.abs(hf[i]-ht[i])+.02*np.abs(np.linspace(-1,1,n)))); fv=(t[i[m]]-f[i[m]])*[1,0,1]; X=ext(f,k)*[1,0,1]; T=ext(t,k)*[1,0,1]; w=wb[i][:,None]; pt=T*w+(X+fv)*(1-w)
            tg=pt.mean(0) if loop or (a>0 and a+n<F) else pt[0] if a==0 and a+n<F else pt[-1] if a>0 else None
            if tg is None: continue      # planted for the whole one-shot clip
            q=tg-pt; q*=np.minimum(1,.14/np.maximum(np.linalg.norm(q,axis=1,keepdims=True),1e-6)); d[i]=q
        if np.isnan(d[:,0]).all(): off[s]=np.zeros((F,3)); continue
        # ease the offset through the swing
        ok=~np.isnan(d[:,0]); kk=np.nonzero(ok)[0]
        for i in np.nonzero(~ok)[0]:
            pr=kk[kk<i]; nx=kk[kk>i]
            if loop: p=pr[-1] if len(pr) else kk[-1]-F; n=nx[0] if len(nx) else kk[0]+F; u=sm(0,1,(i-p)/(n-p)); d[i]=d[p%F]*(1-u)+d[n%F]*u
            else: a0=d[pr[-1]] if len(pr) else np.zeros(3); a1=d[nx[0]] if len(nx) else np.zeros(3); p=pr[-1] if len(pr) else -1; n=nx[0] if len(nx) else F; u=sm(0,1,(i-p)/(n-p)); d[i]=a0*(1-u)+a1*u
        g=gaussian_filter1d(d,.7,axis=0,mode='wrap' if loop else 'nearest'); st=gaussian_filter1d(o.astype(float),1.,mode='wrap' if loop else 'nearest')[:,None]; off[s]=g+(d-g)*np.clip(st*1.6-.6,0,1); big=max(big,float(np.linalg.norm(off[s],axis=1).max()))
    # pelvis: sink where a leg would over-stretch
    drop=np.zeros(F); LG={}
    for s in 'lr':
        th,ca,fo=[IX[f'{n}_{s}'] for n in('thigh','calf','foot')]; l1=np.linalg.norm(b['t'][ca]); l2=np.linalg.norm(b['t'][fo]); v0=P[:,fo]-P[:,th]; d0=np.linalg.norm(v0,axis=1); mx=np.minimum(np.maximum(d0,.996*(l1+l2)),.9995*(l1+l2)); v=v0+off[s]; d1=np.linalg.norm(v,axis=1); h=np.where(d1>mx,(-v[:,1])-np.sqrt(np.maximum(mx**2-v[:,0]**2-v[:,2]**2,0)),0); drop=np.maximum(drop,np.clip(h,0,cap)); LG[s]=(th,ca,fo,l1,l2,mx)
    if drop.max()>0: md='wrap' if loop else 'nearest'; drop=np.minimum(gaussian_filter1d(maximum_filter1d(drop,5,mode=md),1.6,mode=md),cap)
    R=c['rot'].astype(float).copy(); H=np.stack([0*drop,-drop,0*drop],1)
    M=lambda u,z: np.stack([u,np.cross(z,u),z],-1)
    for s in 'lr':
        th,ca,fo,l1,l2,mx=LG[s]; hip=P[:,th]+H; an=P[:,fo]+off[s]; v=an-hip; d=np.linalg.norm(v,axis=1); a=v/d[:,None]; d=np.minimum(d,mx); an=hip+a*d[:,None]; z0=qrot(Q[:,th],np.broadcast_to([0,0,1.],(F,3))); uo=nz(P[:,ca]-P[:,th]); fo_=nz(P[:,fo]-P[:,ca]); z1=nz(z0-uo*(z0*uo).sum(-1,keepdims=True)); z2=nz(z0-fo_*(z0*fo_).sum(-1,keepdims=True))
        zn=nz(z0-a*(z0*a).sum(-1,keepdims=True)); en=np.cross(zn,a); cs=np.clip((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1); u=a*cs[:,None]+en*np.sqrt(1-cs*cs)[:,None]; kn=hip+u*l1; g=nz(an-kn)
        zu=nz(zn-u*(zn*u).sum(-1,keepdims=True)); zg=nz(zn-g*(zn*g).sum(-1,keepdims=True)); qt=qmul(matq(M(u,zu)@np.swapaxes(M(uo,z1),-1,-2)),Q[:,th]); qc=qmul(matq(M(g,zg)@np.swapaxes(M(fo_,z2),-1,-2)),Q[:,ca])
        R[:,th]=qmul(qinv(Q[:,0]),qt); R[:,ca]=qmul(qinv(qt),qc); R[:,fo]=qmul(qinv(qc),Q[:,fo])
    c['rot']=rig.qnorm(R).astype(np.float32); c['pelvis']=(c['pelvis']-np.stack([0*drop,drop,0*drop],1)).astype(np.float32); return big,float(drop.max())
if __name__=='__main__':
    import pickle, copy, build_anim as BA
    C=pickle.load(open(os.path.join(BA.WORK,'clips_rb.pkl'),'rb'))+pickle.load(open(os.path.join(BA.WORK,'clips_auth.pkl'),'rb')); only=sys.argv[1:]; T=[]
    for c in C:
        if not eligible(c) or (only and c['name'] not in only): continue
        c=copy.deepcopy(c); BA.phase0(c); P,_=BA.world(c); _,_,a0,a1=BA.contacts(c,P); r0=c['rot'].copy(); big,dr=lock(c,BA.world); P2,_=BA.world(c); _,_,b0,b1=BA.contacts(c,P2); T.append((round(b0,3),round(b1,3),c['name'],'before',round(a0,3),round(a1,3),'speed',round(float(c['speed']),2),'offset',round(big,3),'drop mm',round(dr*1000)))
    T.sort(key=lambda x:-x[0]); print(len(T),'clips, mean slide',round(float(np.mean([t[4] for t in T])),3),'->',round(float(np.mean([t[0] for t in T])),3)); [print(t) for t in T[:40 if not only else None]]
