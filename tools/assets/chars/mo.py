"""Motion authoring toolkit on the canonical rig (class 'm').  A Mo holds editable channel tracks (F frames) in ROOT space - x left, y up, z forward, metres, degrees -
and solves them to local joint rotations: spine/neck/head deltas, planted feet (leg IK, automatic heel lift), hands (arm IK in chest/pelvis/head/root space, shoulder rhythm), finger poses, twists."""
import os, sys, pickle, numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import rig; from rig import IX, qmul, qinv, qrot, qnorm, qexp, qlog, qslerp, matq, qmat
WORK=os.path.join(HERE,'../../../assets_src/chars/build'); FPS=30
B=rig.bind('m'); BP,BQ,BT,BR=B['wp'],B['wq'],B['t'],B['r']; D2R=np.pi/180
L_UP,L_FO=np.linalg.norm(BT[IX['forearm_l']]),np.linalg.norm(BT[IX['hand_l']]); L_TH,L_CA=np.linalg.norm(BT[IX['calf_l']]),np.linalg.norm(BT[IX['foot_l']]); L_ARM,L_LEG=L_UP+L_FO,L_TH+L_CA
SP=['spine1','spine2','spine3','neck','head']; ANK_H=float(BP[IX['foot_l']][1]); TOE_H=float(BP[IX['toe_l']][1])
FB={s:BP[IX[f'foot_{s}']]*[1,0,1] for s in 'lr'}; TOFF={s:BP[IX[f'toe_{s}']]-BP[IX[f'foot_{s}']] for s in 'lr'}; HEEL={s:np.array([0,-ANK_H,-.055]) for s in 'lr'}
nz=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def ry(a): a=np.asarray(a,float)*D2R/2; z=0*a; return np.stack([z,np.sin(a),z,np.cos(a)],-1)
def rx(a): a=np.asarray(a,float)*D2R/2; z=0*a; return np.stack([np.sin(a),z,z,np.cos(a)],-1)
def rz(a): a=np.asarray(a,float)*D2R/2; z=0*a; return np.stack([z,z,np.sin(a),np.cos(a)],-1)
def ypr(yaw,pitch,roll): return qmul(ry(yaw),qmul(rx(pitch),rz(roll)))     # pitch + = lean forward, yaw + = turn left, roll + = lean right
def key(K,F,loop=False,smooth=False):
    """{frame: value|vector} -> (F,dim).  pchip (holds hold, extremes ease) or natural cubic when smooth"""
    if not isinstance(K,dict): v=np.atleast_1d(np.asarray(K,float)); return np.tile(v,(F,1))
    t=sorted(K); v=np.array([np.atleast_1d(np.asarray(K[k],float)) for k in t]); t=np.array(t,float); x=np.arange(F,dtype=float)
    if len(t)==1: return np.tile(v[0],(F,1))
    if loop: t=np.r_[t-F,t,t+F]; v=np.concatenate([v,v,v])
    else: x=np.clip(x,t[0],t[-1])
    return (CubicSpline(t,v,axis=0,bc_type='natural') if smooth else PchipInterpolator(t,v,axis=0))(x)
def qkey(K,F,loop=False):
    if not isinstance(K,dict): return np.tile(np.asarray(K,float),(F,1))
    t=sorted(K); q0=np.asarray(K[t[0]],float); r={}; prev=np.zeros(3)
    for k in t:
        v=qlog(qmul(qinv(q0),np.asarray(K[k],float))); a=np.linalg.norm(v)
        if a>1e-6:   # choose the branch closest to the previous key
            w=v/a*(a-2*np.pi); v=w if np.linalg.norm(w-prev)<np.linalg.norm(v-prev)-1e-6 else v
        r[k]=v; prev=v
    return qmul(np.tile(q0,(F,1)),qexp(key(r,F,loop)))
def frame_q(x,y):
    """rotation whose columns are X=x, Y~=y"""
    x=nz(np.asarray(x,float)); z=nz(np.cross(x,np.asarray(y,float))); yy=np.cross(z,x); return matq(np.stack([x,yy,z],-1))
def noise(F,amp,scale=14,seed=0,loop=False,dim=1):
    r=np.random.default_rng(seed); n=r.normal(size=(F*3 if not loop else F,dim)); n=gaussian_filter1d(n,scale,axis=0,mode='wrap'); n/=max(n.std(),1e-9); return n[:F]*amp
GR={'pelvis':.105,'spine2':.10,'spine3':.115,'head':.095,'upperarm_l':.05,'upperarm_r':.05,'forearm_l':.04,'forearm_r':.04,'hand_l':.028,'hand_r':.028,'middle2_l':.012,'middle2_r':.012,'calf_l':.055,'calf_r':.055,'foot_l':.045,'foot_r':.045,'toe_l':.0,'toe_r':.0,'thigh_l':.085,'thigh_r':.085}
class Lib: pass
LIB=Lib()
def _clips():
    if not hasattr(LIB,'C'): LIB.C={c['name']:c for c in pickle.load(open(os.path.join(WORK,'clips_rb.pkl'),'rb'))}
    return LIB.C
def full(rot):
    r=np.tile(BR,(len(rot),1,1)); r[:,:rot.shape[1]]=rot; return r
def clip(name): c=_clips()[name]; return dict(c,rot=full(c['rot'].astype(float)))
FI={s:[i for i,n in enumerate(rig.NAMES) if 26<=i<54 and n.endswith('_'+s)] for s in 'lr'}
def fingers():
    """hand-pose library: local rotations (14,4) for the LEFT hand; right = mirrored"""
    if hasattr(LIB,'H'): return LIB.H
    H={}; cur=[]; src=[]
    for n,c in _clips().items():
        if c['cls']!='m': continue
        r=c['rot'].astype(float)
        for s in 'lr':
            q=r[::3][:,FI[s]]
            if s=='r': q=q*np.array([-1,-1,1,1.])
            cur.append(q)
    A=np.concatenate(cur); bl=BR[FI['l']]; z=np.degrees(qlog(qmul(np.broadcast_to(qinv(bl),A.shape),A)))[...,2]   # curl per joint, order thumb1-3 index1-3 middle1-3 ring1-3 pinky1-2
    f=z[:,3:]; tot=f.sum(1); H['fist']=A[tot.argmax()]; ext=np.abs(f).sum(1)+40*(z[:,:3]>25).sum(1); H['flat']=A[ext.argmin()]
    pt=-np.abs(z[:,3:6]).sum(1)+f[:,3:].clip(0,75).sum(1); H['point']=A[pt.argmax()]; H['relax']=clip('m_idle_neutral_01')['rot'][0][FI['l']]
    LIB.H=H; LIB.curl={k:np.degrees(qlog(qmul(qinv(bl),v)))[:,2].round() for k,v in H.items()}; return H
def hand_pose(name):
    """'fist' | 'grip:.7' (relax->fist mix) | 'mix:flat,fist,.3' | dict(curl=[t,i,m,r,p], spread=deg, thumb=(x,y,z))"""
    H=fingers()
    if isinstance(name,dict):
        c=name.get('curl',[20]*5); q=BR[FI['l']].copy(); d=np.zeros((14,3)); sh=[(1,.9,.7),(1,1.12,.75),(1,1.12,.75),(1,1.12,.75),(1,1.2)]; o=0
        for f in range(5):
            for k,m in enumerate(sh[f]): d[o,2]=c[f]*m*(0.55 if f==0 else 1); o+=1
        s=name.get('spread',0); d[3,1]+=s*1.0; d[9,1]-=s*.7; d[12,1]-=s*1.5; t=name.get('thumb')
        if t is not None: d[0]+=np.asarray(t,float)
        return qmul(q,qexp(d*D2R))
    if ':' in name:
        k,a=name.split(':')
        if k=='grip': return qslerp(H['relax'],H['fist'],np.full(14,float(a)))
        a,b,w=a.split(','); return qslerp(H[a],H[b],np.full(14,float(w)))
    return H[name]
class Mo:
    def __init__(s,F,loop=False,base='idle',cls='m'):
        s.F=F; s.loop=loop; s.root=np.zeros((F,3)); n=neutral() if base=='idle' else base; s.ch={k:(np.tile(v,(F,1)) if np.ndim(v)==1 else np.array(v)) for k,v in n.items()}; s.space={'l':'chest','r':'chest'}; s.auto_heel={'l':True,'r':True}; s.clav={'l':1.,'r':1.}; s.meta={}; s.kpole={'l':None,'r':None}; s.fkarm={'l':None,'r':None}; s.legw=1; s.handfix={'l':False,'r':False}; s.fmode={'l':'key','r':'key'}; s.fsp={'l':None,'r':None}; s.ext=None; s.exty=None; s.apole={'l':False,'r':False}; s.floor=0.; s.human=True; s.arms={}; s.free={'l':None,'r':None}; s.along={'l':None,'r':None}; s.relax={'l':1.,'r':1.}; s.feet={}; s.ankle={'l':1.,'r':1.}
    def k(s,K,smooth=False): return key(K,s.F,s.loop,smooth)
    # ---- setters (absolute or relative to the current content)
    def pelvis(s,pos=None,yaw=None,pitch=None,roll=None,rel=True):
        """pos offset (x,y,z) from the neutral pelvis position; angles degrees"""
        if pos is not None: s.ch['pel']=s.ch['pel']*(1 if rel else 0)+(s.k(pos) if rel else s.k(pos)+BP[0])
        for i,v in enumerate((yaw,pitch,roll)):
            if v is not None: s.ch['pelr'][:,i]=s.ch['pelr'][:,i]*(1 if rel else 0)+s.k(v)[:,0]
        return s
    def spine(s,flex=None,side=None,twist=None,share=(.30,.35,.35)):
        """extra bend spread over the three spine joints: flex + forward, side + right, twist + left"""
        for ax,v in((2,flex),(1,side),(0,twist)):
            if v is None: continue
            x=s.k(v)[:,0]
            for j,w in zip(SP[:3],share): s.ch[j][:,ax]+=x*w
        return s
    def head(s,pitch=None,yaw=None,roll=None,neck=.4):
        for ax,v in((2,pitch),(1,roll),(0,yaw)):
            if v is None: continue
            x=s.k(v)[:,0]; s.ch['neck'][:,ax]+=x*neck; s.ch['head'][:,ax]+=x*(1-neck)
        return s
    def foot(s,sd,K,smooth=False):
        """{frame:(x,y,z,yaw,pitch[,roll])}: ground position of the flat foot under the ankle; y = clearance; yaw + = turned left; pitch + = heel up (pivot ball), - = toe up (pivot heel)"""
        v={k:list(x)+[0]*(6-len(x)) for k,x in K.items()} if isinstance(K,dict) else list(K)+[0]*(6-len(K)); s.ch[f'foot_{sd}']=key(v,s.F,s.loop,smooth); s.fmode[sd]='key'; return s
    def footrel(s,sd,K):
        n=neutral()[f'foot_{sd}']; v={k:np.array(list(x)+[0]*(6-len(x)))+n for k,x in K.items()} if isinstance(K,dict) else np.array(list(K)+[0]*(6-len(K)))+n; s.ch[f'foot_{sd}']=key(v,s.F,s.loop); s.fmode[sd]='key'; return s
    def hand(s,sd,pos=None,fingers=None,palm=None,pole=None,space=None,smooth=False):
        """wrist target in `space` ('chest','pelvis','head','root'); fingers/palm = direction the fingers point / the palm faces in the same space's axes; pole = elbow direction"""
        s.space[sd]=space or ('chest' if pos is not None else s.space[sd])
        if s.space[sd] in('chest','root'):
            np_,nq_=nwrist(sd,s.space[sd]); pos={k:(np_ if isinstance(v,str) else v) for k,v in pos.items()} if isinstance(pos,dict) else pos
        else: nq_=None
        if pos is not None: s.ch[f'wr_{sd}']=key(pos,s.F,s.loop,smooth)
        if fingers is not None:
            fk=fingers if isinstance(fingers,dict) else {0:fingers}; nk=[k for k,v in fk.items() if isinstance(v,str)]; fk={k:v for k,v in fk.items() if not isinstance(v,str)}; pk=palm if isinstance(palm,dict) else {0:palm}; pk={k:v for k,v in pk.items() if not isinstance(v,str)}
            if nk:
                near=lambda D,k: D[min(D,key=lambda q:abs(q-k))]; Kq={k:frame_q(near(fk,k),near(pk,k)) for k in set(fk)|(set(pk) if len(pk)>1 else set())}; Kq.update({k:nq_ for k in nk}); s.ch[f'hq_{sd}']=qkey(Kq,s.F,s.loop); s.handfix[sd]=True; fingers=None
        if fingers is not None:
            ks=sorted(set(fk)|set(pk)); near=lambda D,k: D[k] if k in D else (lambda a: a/np.linalg.norm(a))(np.array([np.interp(k,sorted(D),[D[j][i] for j in sorted(D)]) for i in range(3)]))
            s.ch[f'hq_{sd}']=qkey({k:frame_q(near(fk,k),near(pk,k)) for k in ks},s.F,s.loop) if len(ks)>1 else np.tile(frame_q(fk[0] if 0 in fk else list(fk.values())[0],list(pk.values())[0]),(s.F,1)); s.handfix[sd]=True
        if pole is not None: s.ch[f'ep_{sd}']=nz(s.k(pole))
        s.apole[sd]=pole is None
        return s
    def grip(s,sd,K):
        """{frame: pose} finger poses"""
        if not isinstance(K,dict) or 'curl' in K: K={0:K}
        P={k:(hand_pose(v) if not isinstance(v,np.ndarray) else v) for k,v in K.items()}; t=sorted(P); o=np.zeros((s.F,14,4))
        for j in range(14): o[:,j]=qkey({k:P[k][j] for k in t},s.F,s.loop) if len(t)>1 else P[t[0]][j]
        if sd=='r': o=o*np.array([-1,-1,1,1.])
        s.ch[f'fg_{sd}']=o.reshape(s.F,-1); return s
    def add(s,ch,v): s.ch[ch]=s.ch[ch]+v; return s
    def life(s,amp=1.,seed=1):
        """breathing + tiny drift so holds never freeze"""
        F=s.F; per=max(1,round(F/FPS/3.6)); ph=2*np.pi*per*np.arange(F)/F if s.loop else 2*np.pi*np.arange(F)/FPS/3.6; br=np.sin(ph); s.ch['spine2'][:,2]-=.7*amp*br; s.ch['spine3'][:,2]-=1.0*amp*br; s.ch['neck'][:,2]+=1.2*amp*br; s.ch['pel'][:,1]+=.0012*amp*br
        for i,j in enumerate(('spine1','spine2','spine3','neck','head')): s.ch[j]+=noise(F,.45*amp,16,seed*7+i,s.loop,3)
        s.ch['pel']+=noise(F,.0022*amp,20,seed*7+9,s.loop,3)*[1,.3,1]
        for i,sd in enumerate('lr'): s.ch[f'wr_{sd}']=s.ch[f'wr_{sd}']+noise(F,.0025*amp,12,seed*7+11+i,s.loop,3)
        return s
    def lag(s,ch,n):
        """delay a channel by n frames (follow-through)"""
        for c in ch.split():
            v=s.ch[c]; s.ch[c]=np.roll(v,n,0) if s.loop else np.concatenate([np.repeat(v[:1],n,0),v[:-n]]) if n>0 else np.concatenate([v[-n:],np.repeat(v[-1:],-n,0)])
        return s
    def soften(s,ch,sig):
        for c in ch.split(): s.ch[c]=gaussian_filter1d(s.ch[c],sig,axis=0,mode='wrap' if s.loop else 'nearest')
        return s
    # ---- solve
    def solve(s):
        F,c=s.F,s.ch; R=np.tile(BR,(F,1,1)); P=np.zeros((F,64,3)); Q=np.zeros((F,64,4)); pq=qmul(ypr(c['pelr'][:,0],c['pelr'][:,1],c['pelr'][:,2]),np.broadcast_to(BQ[0],(F,4))); R[:,0]=pq; P[:,0]=c['pel']; Q[:,0]=pq
        def step(i):
            p=rig.PAR[i]; P[:,i]=P[:,p]+qrot(Q[:,p],np.broadcast_to(BT[i],(F,3))); Q[:,i]=qmul(Q[:,p],R[:,i])
        for j in SP: i=IX[j]; R[:,i]=qmul(np.broadcast_to(BR[i],(F,4)),qexp(c[j]*D2R)); step(i)
        ax={'root':(np.zeros((F,3)),np.tile([0,0,0,1.],(F,1)))}
        for n,j in(('chest','spine3'),('pelvis','pelvis'),('head','head')): i=IX[j]; ax[n]=(P[:,i],qmul(Q[:,i],np.broadcast_to(qinv(BQ[i]),(F,4))))
        s.reach={}
        for sd in 'lr':
            # legs ------------------------------------------------
            f=c[f'foot_{sd}']; th,ca,fo,to=[IX[f'{n}_{sd}'] for n in('thigh','calf','foot','toe')]; hip=P[:,0]+qrot(pq,np.broadcast_to(BT[th],(F,3)))
            def ankle(pitch):
                yaw=ry(f[:,3]); rot=qmul(yaw,qmul(rz(f[:,5]),rx(pitch))); flat=f[:,:3]*[1,1,1]+[0,ANK_H,0]; tb=qrot(yaw,np.broadcast_to(TOFF[sd],(F,3))); hb=qrot(yaw,np.broadcast_to(HEEL[sd],(F,3))); up=flat+tb-qrot(rot,np.broadcast_to(TOFF[sd],(F,3))); dn=flat+hb-qrot(rot,np.broadcast_to(HEEL[sd],(F,3))); return np.where(pitch[:,None]>=0,up,dn),rot
            pitch=f[:,4].copy(); A,rot=ankle(pitch) if s.fmode[sd]=='key' else (c[f'ank_{sd}'],c[f'fq_{sd}']); lim=.992*L_LEG
            if s.auto_heel[sd] and s.fmode[sd]=='key':
                need=np.linalg.norm(A-hip,axis=1)>lim
                if need.any():
                    grid=np.linspace(0,62,32); best=pitch.copy(); ok=~need
                    for g in grid:
                        pp=np.where(ok,best,np.maximum(pitch,0)+g*(1-np.maximum(pitch,0)/90)); a2,_=ankle(pp); d=np.linalg.norm(a2-hip,axis=1); n=(d<=lim)&~ok; best[n]=pp[n]; ok|=n
                    best[~ok]=np.maximum(pitch,0)[~ok]+45; lead=need&(((A-hip)*qrot(ry(f[:,3]),np.broadcast_to([0,0,1.],(F,3)))).sum(-1)>.15)&(pitch<=12)
                    if s.human and lead.any():      # a foot in front of the body reaches with the heel, toes up
                        ok=~lead; bd=np.linalg.norm(A-hip,axis=1)
                        for g in np.linspace(0,-30,16):
                            pp=np.where(lead,np.minimum(pitch,0)+g*(1+np.minimum(pitch,0)/40),best); a2,_=ankle(pp); d=np.linalg.norm(a2-hip,axis=1); n=lead&~ok&((d<=lim)|(d<bd-1e-4)|(g==0)); best[n]=pp[n]; bd[n]=d[n]; ok|=lead&(d<=lim)
                    pitch=gaussian_filter1d(best,.8,mode='wrap' if s.loop else 'nearest'); pitch=np.where(need&~lead,np.maximum(pitch,best),np.where(lead,np.minimum(pitch,best),pitch)) if s.human else np.where(need,np.maximum(pitch,best),pitch); A,rot=ankle(pitch)
            if s.fsp[sd] is not None:   # 0 = feet keyed in root space, 1 = keyed relative to the (rotating) pelvis
                w=np.clip(s.k(s.fsp[sd])[:,0],0,1); dq=qmul(pq,np.broadcast_to(qinv(BQ[0]),(F,4))); A2=P[:,0]+qrot(dq,f[:,:3]*[1,1,1]+[0,ANK_H,0]-BP[0]); A=A*(1-w[:,None])+A2*w[:,None]; rot=qslerp(rot,qmul(dq,rot),w); s._pw=w
            for it in range(4):
                plant=np.clip(1-(f[:,1]-(s.floor or 0))/.04,0,1)*np.clip((80-np.abs(f[:,4]))/25,0,1) if s.fmode[sd]=='key' else np.ones(F)
                if s.fsp[sd] is not None: plant=plant*(1-w)
                v=A-hip
                if s.human: v=around(v,.24,qrot(qmul(pq,np.broadcast_to(qinv(BQ[0]),(F,4))),np.broadcast_to([.85 if sd=='l' else -.85,0,.53],(F,3))),1-plant); v=around(v,.21,qrot(qmul(pq,np.broadcast_to(qinv(BQ[0]),(F,4))),np.broadcast_to([0,-.5,.866],(F,3))),1-plant)
                d=np.linalg.norm(v,axis=1); s.reach['leg_'+sd]=float((d/L_LEG).max()); dl=np.minimum(d,.9995*L_LEG); a=v/d[:,None]; A=hip+a*dl[:,None]
                if s.kpole[sd] is not None: pol=s.k(s.kpole[sd])
                else: y=ry(.5*f[:,3]+.5*c['pelr'][:,0]+(9 if sd=='l' else -9)); pol=qrot(y,np.broadcast_to([0,0,1.],(F,3))); pol=pol+np.clip((-a[:,1:2]-.35)*0,0,1); lowleg=np.clip((.55-(-a[:,1:2]))/.55,0,1); pol=pol+lowleg*np.array([0,1.2,0])
                if s.fsp[sd] is not None: pol=pol*(1-w[:,None])+qrot(dq,pol)*w[:,None]
                fl=None if s.floor is None else s.floor+.055; QF=qmul(rot,np.broadcast_to(BQ[fo],(F,4)))
                if s.human: pol=steady_pole(pol,a,np.sqrt(np.maximum((.5*L_LEG)**2-(.5*dl)**2,0)),qmul(pq,np.broadcast_to(qinv(BQ[0]),(F,4))),s.loop,lambda p: (R_limb(R,P,Q,th,ca,fo,hip,a,dl,L_TH,L_CA,p,F,None),step(th),step(ca),Q[:,ca].copy())[3],QF,.3+.7*plant,sd,lambda E: (hip+a*(((L_TH**2+dl**2-L_CA**2)/(2*dl))[:,None])+E*np.sqrt(np.maximum(L_TH**2-((L_TH**2+dl**2-L_CA**2)/(2*dl))**2,0))[:,None])[:,1],fl)
                R_limb(R,P,Q,th,ca,fo,hip,a,dl,L_TH,L_CA,pol,F,fl); step(th); step(ca); step(fo)
                if it==3 or not s.human or s.fmode[sd]!='key' or s.fsp[sd] is not None: break
                # a planted foot rolls onto the heel / the ball where the ankle cannot bend far enough to keep it flat
                z=ankle_angles(qmul(qinv(Q[:,ca]),QF),fo)[1][:,2]; nd=np.maximum(0,z-46)*plant*(pitch>=0)-np.maximum(0,-z-46)*plant*(pitch<=0)
                if np.abs(nd).max()<2: break
                g=gaussian_filter1d(nd,1.2,mode='wrap' if s.loop else 'nearest'); pitch=pitch+np.where(np.abs(g)>np.abs(nd),g,nd); A,rot=ankle(pitch)
            if s.human: QF=s.natural_foot(sd,Q[:,ca],QF,plant)
            Q[:,fo]=QF; R[:,fo]=qmul(qinv(Q[:,ca]),Q[:,fo]); gr=np.clip(1-f[:,1]/.05,0,1); tf=np.where(pitch>0,pitch*(.25+.75*gr),0)+c[f'toe_{sd}'][:,0]; R[:,to]=qmul(np.broadcast_to(BR[to],(F,4)),rz(np.clip(tf,-15,62))) if s.fmode[sd]=='key' else c[f'tq_{sd}']; step(to)
            # arms ------------------------------------------------
            cl,up,fr,hd=[IX[f'{n}_{sd}'] for n in('clavicle','upperarm','forearm','hand')]; sg=1 if sd=='l' else -1; o,oq=ax[s.space[sd]]; T=o+qrot(oq,c[f'wr_{sd}']) if s.space[sd]!='root' else c[f'wr_{sd}']; cq=ax['chest'][1]
            R[:,cl]=qmul(np.broadcast_to(BR[cl],(F,4)),qexp(c[f'cl_{sd}']*D2R)); step(cl); step(up); S=P[:,up].copy(); v=qrot(qinv(cq),T-S); r=np.clip(np.linalg.norm(v,axis=1)/L_ARM,0,1.2); u=nz(v); lift=np.clip((u[:,1]+.15)/1.1,0,1)**1.2*30*np.clip(r*1.4,0,1); pro=np.clip(u[:,2],-.6,1)*13*np.clip(r-.35,0,1)/.65+np.clip(-sg*u[:,0],0,1)*9
            e=np.stack([0*lift,-sg*lift,-pro],1)*s.clav[sd]; R[:,cl]=qmul(R[:,cl],qexp(e*D2R)); step(cl); step(up); S=P[:,up].copy(); v=T-S
            if s.human: v=around(v,.165,qrot(cq,np.broadcast_to([sg*.4,0,.92],(F,3))))
            d=np.linalg.norm(v,axis=1); s.reach['arm_'+sd]=float((d/L_ARM).max()); lm=.985*L_ARM; dl=np.where(d>lm*.94,lm-(lm*.06)*np.exp(-(d-lm*.94)/(lm*.06)),d); a=v/np.maximum(d[:,None],1e-6); ch_e=c[f'ep_{sd}'] if not s.apole[sd] else autopole(u,sg); pol=qrot(cq if s.space[sd]!='root' or s.apole[sd] else ax['root'][1],ch_e)
            R_limb(R,P,Q,up,fr,hd,S,a,dl,L_UP,L_FO,pol,F,None if s.floor is None else s.floor+.042); step(up); step(fr); step(hd)
            QH=qmul(oq,c[f'hq_{sd}']) if s.handfix[sd] else None
            if QH is not None and (s.free[sd] is not None or s.along[sd] is not None):
                # hand keys that partly follow the arm: `along` {frame: w} = fingers continue the forearm, palm as keyed; `free` {frame: w} = relaxed hand with neutral twist
                Q0=QH; hn=np.broadcast_to(neutral()[f'hl_{sd}'],(F,4))
                for it in range(2):
                    QH=Q0
                    if s.along[sd] is not None: QH=qslerp(QH,frame_q(qrot(Q[:,fr],np.broadcast_to([1.,0,0],(F,3))),qrot(Q0,np.broadcast_to([0,1.,0],(F,3)))),np.clip(s.k(s.along[sd])[:,0],0,1))
                    if s.free[sd] is not None: QH=qslerp(QH,qmul(Q[:,fr],hn),np.clip(s.k(s.free[sd])[:,0],0,1))
                    if s.human: QH=s.natural_arm(sd,R,P,Q,S,a,dl,cq,QH,step)
            elif s.human: QH=s.natural_arm(sd,R,P,Q,S,a,dl,cq,QH,step)
            Q[:,hd]=QH if QH is not None else qmul(Q[:,fr],c[f'hl_{sd}'])
            R[:,hd]=qmul(qinv(Q[:,fr]),Q[:,hd]); R[:,FI[sd]]=c[f'fg_{sd}'].reshape(F,14,4)
        if s.human: s.calm(R)
        s.R=rig.qnorm(rig.fill_twists(R,BR)); s.P,s.Q=P,Q; return s
    def calm(s,R,limit=46.):
        """no joint of a limb turns faster than muscles can: single-frame spikes (more than `limit` degrees per frame) are spread over the neighbouring frames; feet on the ground stay untouched"""
        F=s.F; md='wrap' if s.loop else 'nearest'; s.calmed={}
        if F<4: return
        for sd in 'lr':
            f=s.ch[f'foot_{sd}']; air=1-np.clip(1-(f[:,1]-(s.floor or 0))/.04,0,1) if s.fmode[sd]=='key' else np.zeros(F)
            for n in('upperarm','forearm','hand','thigh','calf','foot'):
                i=IX[f'{n}_{sd}']; q=R[:,i].copy(); worst=0
                for it in range(3):
                    for k in range(1,F): q[k]*=1 if (q[k]*q[k-1]).sum()>=0 else -1
                    if s.loop and (q[0]*q[-1]).sum()<0: break
                    d=np.degrees(2*np.arccos(np.clip(np.abs((q[1:]*q[:-1]).sum(-1)),0,1))); d=np.r_[d,np.degrees(2*np.arccos(np.clip(abs((q[0]*q[-1]).sum()),0,1)))*s.loop]; worst=max(worst,d.max())
                    if d.max()<=limit: break
                    hot=(d>limit).astype(float); hot=np.maximum(hot,np.roll(hot,1) if s.loop else np.r_[0,hot[:-1]]); w=np.clip(gaussian_filter1d(hot,1.2,mode=md)*2.2,0,1)
                    if n in('thigh','calf','foot'): w=w*air
                    q=qslerp(q,qnorm(gaussian_filter1d(q,1.3,axis=0,mode=md)),w)
                if worst>limit: R[:,i]=q; s.calmed[f'{n}_{sd}']=round(float(worst))
    def natural_arm(s,sd,R,P,Q,S,a,dl,cq,QH,step):
        """keep elbow and wrist inside human limits: the arm swivels about its shoulder-wrist axis (path found over the whole clip, so the elbow never flips) until forearm twist and wrist bend are
        possible, then the rest of an impossible hand direction is relaxed.  Arms that are fine already stay untouched.  s.arms[sd] = (twist, bend before; largest change of the hand in degrees, frame; upper arm twist, frame; degrees outside the reach of the shoulder, frame)"""
        F=s.F; up,fr,hd=[IX[f'{n}_{sd}'] for n in('upperarm','forearm','hand')]; sg=1 if sd=='l' else -1; f0=None if s.floor is None else s.floor+.042
        E0=P[:,fr]-S; e0=E0-a*(E0*a).sum(-1,keepdims=True); bend=np.linalg.norm(e0,axis=1); e0=nz(e0); qc=qinv(cq); ec=qrot(qc,e0); ang=lambda u,v: np.degrees(np.arccos(np.clip((u*v).sum(-1),-1,1))); dv=ang(ec,np.roll(ec,1,0)); dv[0]*=s.loop
        if QH is not None: th,bx,_=wrist(qmul(qinv(Q[:,fr]),QH),hd,sg); t0,b0=float(np.abs(th).max()),float(bx.max())
        else: t0=b0=0.
        qp=qinv(Q[:,IX[f'clavicle_{sd}']]); bi=np.broadcast_to(qinv(BR[up]),(F,4)); hum=lambda q: np.degrees(rig.twist_x(qmul(bi,qmul(qp,q)))); wrap=lambda x: (x+180)%360-180; hu=np.abs(wrap(hum(Q[:,up]))); so_=shoulder_out(qrot(qc,nz(E0)),sg); s.arms[sd]=(round(t0),round(b0,2),0,0,round(float(hu.max())),int(hu.argmax()),round(float(so_.max())),int(so_.argmax()))
        if t0<=99 and b0<=.97 and hu.max()<=84 and so_.max()<=8 and (dv*np.clip(bend/.06,.2,1)).max()<=32: return QH
        g=np.arange(-180,180,10.)*D2R; n=len(g); D=np.zeros((F,n)); EC=np.zeros((F,n,3)); so=qrot(qc,S-P[:,IX['spine3']]); wr=qrot(qc,S+a*dl[:,None]-P[:,IX['spine3']]); sat=lambda x,m: m*np.tanh(x/m)
        for j,x in enumerate(g):
            rq=qexp(a*x); w=S+qrot(rq,E0); pc=qrot(qc,w-P[:,IX['spine3']]); EC[:,j]=qrot(qc,qrot(rq,e0)); D[:,j]=.8*min((np.degrees(x)/55)**2,5)+4*np.clip(1-np.hypot(pc[:,0]/.20,(pc[:,2]-.01)/.15),0,1)*(pc[:,1]<.12)+sat((np.maximum(0,pc[:,1]-np.maximum(so[:,1],wr[:,1])-.02)/.07)**2,3)*np.clip((wr[:,2]-so[:,2]+.06)/.12,0,1)
            tu=np.abs(wrap(hum(qmul(rq,Q[:,up])))); D[:,j]+=sat((np.maximum(0,tu-62)/24)**2,4)+np.maximum(0,tu-95)/9+sat((shoulder_out(qrot(qc,nz(w-S)),sg)/12)**2,4)+shoulder_out(qrot(qc,nz(w-S)),sg)/12
            if f0 is not None: D[:,j]+=sat((np.maximum(0,f0-w[:,1])/.03)**2,14)
            if QH is not None: t,b,_=wrist(qmul(qinv(qmul(rq,Q[:,fr])),QH),hd,sg); D[:,j]+=sat((np.maximum(0,np.abs(t)-72)/22)**2,3.5)+sat((np.maximum(0,b-.68)/.24)**2,3.5)
        e=swivel_path(D,EC,np.clip(bend/.06,.55,1),s.loop)
        R_limb(R,P,Q,up,fr,hd,S,a,dl,L_UP,L_FO,qrot(cq,e),F,f0); step(up); step(fr); step(hd)
        hu=np.abs(wrap(hum(Q[:,up]))); so_=shoulder_out(qrot(qc,nz(P[:,fr]-S)),sg); s.arms[sd]=s.arms[sd][:4]+(round(float(hu.max())),int(hu.argmax()),round(float(so_.max())),int(so_.argmax()))
        if QH is None: return None
        ql=qmul(qinv(Q[:,fr]),QH); th,b,v=wrist(ql,hd,sg); x=s.relax[sd]; t1=soft(np.abs(th),86*x,104*x)*np.sign(th); k=soft(b,.75*x,x)/np.maximum(b,1e-6); q2=qmul(qmul(rx(t1),qexp(v*(k*D2R)[:,None])),np.broadcast_to(BR[hd],(F,4)))
        for i in range(1,F): q2[i]*=1 if (q2[i]*q2[i-1]).sum()>=0 else -1
        dq=np.degrees(2*np.arccos(np.clip(np.abs((q2*np.roll(q2,1,0)).sum(-1)),0,1))); dq[0]*=s.loop; w=np.clip(gaussian_filter1d((dq>34).astype(float),2.,mode='wrap' if s.loop else 'nearest')*5,0,1)
        if w.max()>.01:
            q3=q2 if (q2[0]*q2[-1]).sum()>=0 or not s.loop else None
            if q3 is not None: q3=qnorm(gaussian_filter1d(q2,2.2,axis=0,mode='wrap' if s.loop else 'nearest')); q2=qslerp(q2,q3,w)
        out=qmul(Q[:,fr],q2); ch=np.degrees(2*np.arccos(np.clip(np.abs((out*QH).sum(-1)),0,1))); s.arms[sd]=(round(t0),round(b0,2),round(float(ch.max())),int(ch.argmax()))+s.arms[sd][4:]; return out
    def natural_foot(s,sd,QC,QF,plant):
        """keep the ankle inside human limits (turn about the shin 45, sideways 34, toes down 62, toes up 48 - 75 on the ground).  s.feet[sd] = (turn, side, down, up before; largest change in the air / on the ground, frames)"""
        fo=IX[f'foot_{sd}']; t,v=ankle_angles(qmul(qinv(QC),QF),fo); y,z=v[:,1],v[:,2]; k=s.ankle[sd]; up=48+27*plant
        s.feet[sd]=(round(float(np.abs(t).max())),round(float(np.abs(y).max())),round(float(-z.min())),round(float(z.max())),0,0,0,0)
        if k<=0 or (np.abs(t).max()<=30 and np.abs(y).max()<=22 and z.min()>=-46 and (z-(up-14)).max()<=0): return QF
        t2=soft(np.abs(t),30*k,45*k)*np.sign(t); y2=soft(np.abs(y),22*k,34*k)*np.sign(y); z2=np.where(z<0,-soft(-z,46*k,62*k),np.where(z>up-14,up-14*np.exp(-(np.maximum(z,up-14)-(up-14))/14),z)); q2=qmul(qmul(rx(t2),qexp(np.stack([v[:,0],y2,z2],1)*D2R)),np.broadcast_to(BR[fo],(s.F,4)))
        for i in range(1,s.F): q2[i]*=1 if (q2[i]*q2[i-1]).sum()>=0 else -1
        dq=np.degrees(2*np.arccos(np.clip(np.abs((q2*np.roll(q2,1,0)).sum(-1)),0,1))); dq[0]*=s.loop; w=np.clip(gaussian_filter1d((dq>30).astype(float),2.,mode='wrap' if s.loop else 'nearest')*5,0,1)
        if w.max()>.01 and ((q2[0]*q2[-1]).sum()>=0 or not s.loop): q2=qslerp(q2,qnorm(gaussian_filter1d(q2,2.,axis=0,mode='wrap' if s.loop else 'nearest')),w)
        out=qmul(QC,q2); ch=np.degrees(2*np.arccos(np.clip(np.abs((out*QF).sum(-1)),0,1))); g=ch*(plant>.6); s.feet[sd]=s.feet[sd][:4]+(round(float(ch.max())),int(ch.argmax()),round(float(g.max())),int(g.argmax())); return out
    def extract(s,K,y=None):
        """clip was authored in scene space: remove this root track {frame:(x,z,yaw deg)} (and optional height track) at output"""
        s.ext=s.k(K)*[1,1,D2R]; s.exty=None if y is None else s.k(y)[:,0]; return s
    def chest(s,f,p):
        """root-space point -> chest space at frame f (call solve() after the spine channels are final)"""
        i=IX['spine3']; q=qmul(s.Q[f,i],qinv(BQ[i])); return qrot(qinv(q),np.asarray(p,float)-s.P[f,i])
    def chestd(s,f,d): i=IX['spine3']; return qrot(qinv(qmul(s.Q[f,i],qinv(BQ[i]))),np.asarray(d,float))
    def arm(s,sd,K,guard=None,pole=None):
        """arm keys given in ROOT space as (wrist, fingers, palm); 'N' neutral, 'G' = guard[sd] (chest space triple).  Stored in chest space so that the arm follows the body between the keys"""
        for it in range(3):     # a 4th element e scales the reach: wrist placed at e * arm length from the shoulder, in the given direction
            s.solve(); P,A,B={},{},{}; ext=False; up=IX[f'upperarm_{sd}']
            for f,k in K.items():
                if isinstance(k,str) and k=='N': P[f]=A[f]=B[f]='N'
                elif isinstance(k,str): P[f],A[f],B[f]=guard[sd]
                else:
                    g=min(max(int(f),0),s.F-1); p=np.asarray(k[0],float)
                    if len(k)>3: ext=True; S0=s.P[g,up]; p=S0+nz(p-S0)*k[3]*L_ARM
                    P[f]=s.chest(g,p); A[f]=s.chestd(g,k[1]); B[f]=s.chestd(g,k[2])
            s.hand(sd,P,fingers=A,palm=B,pole=pole)
            if not ext: break
        return s
    def ground(s,lift=True):
        """lowest point of the body's joint spheres; used to keep lying / rolling poses on the floor"""
        s.solve(); y=np.min([s.P[:,IX[j],1]-r for j,r in GR.items()],0); return y
    def settle(s,w=None,sig=1.5,margin=0.):
        """move the pelvis vertically so that the lowest body sphere rests on the floor (weight track w)"""
        for _ in range(2): y=s.ground()-margin; ww=1 if w is None else np.clip(s.k(w)[:,0],0,1); s.ch['pel'][:,1]-=gaussian_filter1d(y,sig,mode='wrap' if s.loop else 'nearest')*ww
        return s
    def out(s,name,tags,speed=0.,rootEnd=None,note=None,**m):
        s.solve()
        if s.ext is not None:
            y=s.ext[:,2]; qi=np.stack([0*y,-np.sin(y/2),0*y,np.cos(y/2)],-1); s.ch['pel']=qrot(qi,s.ch['pel']-np.stack([s.ext[:,0],0*y if s.exty is None else s.exty,s.ext[:,1]],1)); s.R[:,0]=qmul(qi,s.R[:,0]); s.root=s.ext
            if s.exty is not None: m['rooty']=s.exty.astype(np.float32)
        e=[float(x) for x in (rootEnd if rootEnd is not None else (s.root[-1] if not s.loop else [0,0,0]))]; mt=dict(m)
        if note: mt['note']=note
        return dict(name=name,rot=s.R[:,:54].astype(np.float32),pelvis=s.ch['pel'].astype(np.float32),root=s.root.astype(np.float32),loop=s.loop,fps=FPS,speed=float(speed),rootEnd=e,tags=tags.split() if isinstance(tags,str) else tags,cls='m',face=None,reach={k:round(v,3) for k,v in s.reach.items()},arms=dict(s.arms),feet=dict(s.feet),**mt)
def swivel_path(D,E,w,loop):
    """cheapest path through the swivel states of a limb: D (F,n) cost of a state, E (F,n,3) its elbow / knee direction, w (F) weight of a change of direction -> smooth directions (F,3)"""
    F,n=D.shape
    if loop: D=np.tile(D,(3,1)); E=np.tile(E,(3,1,1)); w=np.tile(w,3)
    N=len(D); C=D[0].copy(); bk=np.zeros((N,n),int); k=np.zeros(N,int)
    for t in range(1,N): d=np.degrees(np.arccos(np.clip(E[t]@E[t-1].T,-1,1)))*w[t]; m=C[None]+.5*(d/25)**2+(np.maximum(0,d-22)/12)**2; bk[t]=m.argmin(1); C=m.min(1)+D[t]
    k[-1]=C.argmin()
    for t in range(N-1,0,-1): k[t-1]=bk[t,k[t]]
    e=nz(gaussian_filter1d(E[np.arange(N),k],1.6,axis=0,mode='nearest')); return e[F:2*F] if loop else e
SH_PHI=[-180,-150,-120,-90,-60,-30,-10,0,90,105,120,135,150,165,180]; SH_MAX=[24,30,42,60,74,106,150,176,178,152,132,114,80,46,24]
def shoulder_out(u,sg):
    """degrees by which an upper arm direction u (chest axes) leaves the reach cone of a human shoulder; plane of elevation 0 = sideways, 90 = forward, > 90 = across the body, < 0 = behind"""
    return np.maximum(0,np.degrees(np.arccos(np.clip(-u[...,1],-1,1)))-np.interp(np.degrees(np.arctan2(u[...,2],u[...,0]*sg)),SH_PHI,SH_MAX))
def ankle_angles(ql,fo):
    """local foot rotation -> turn about the shin (degrees), rest (x, sideways y, toes up +z / down -z)"""
    q=qmul(ql,np.broadcast_to(qinv(BR[fo]),ql.shape)); q=q*np.where(q[...,3:]<0,-1,1); t=2*np.arctan2(q[...,0],q[...,3]); return np.degrees(t),np.degrees(qlog(qmul(qexp(np.stack([-t,0*t,0*t],-1)),q)))
def steady_pole(pol,a,bend,base,loop,calf=None,QF=None,wf=None,sd='l',knee=None,floor=None,limit=34.):
    """knee pole without flips: where the pole crosses the axis of the limb the direction would jump, the cheapest smooth swivel replaces it (directions compared in the space `base`).
    calf(pole) -> world rotation of the shin, QF = wanted world rotation of the foot: the knee also turns towards the foot when the ankle could not follow (weight wf)"""
    e=nz(pol-a*(pol*a).sum(-1,keepdims=True)); qb=qinv(base); eb=qrot(qb,e); d=np.degrees(np.arccos(np.clip((eb*np.roll(eb,1,0)).sum(-1),-1,1))); d[0]*=loop; w=np.clip(bend/.08,.25,1)
    if calf is not None: fo=IX[f'foot_{sd}']; Q0=calf(pol); t,v=ankle_angles(qmul(qinv(Q0),QF),fo); bad=((np.abs(t)>40)|(np.abs(v[:,1])>30)).any()
    else: bad=False
    if not bad and (d*w).max()<=limit and not (np.where(bend>.05,eb[:,2],1)<-.05).any(): return pol      # a knee also never points to the back of the pelvis
    g=np.arange(-180,180,10.)*D2R; E=np.stack([qrot(qb,qrot(qexp(a*x),e)) for x in g],1); D=.8*np.minimum((np.degrees(g)/45)**2,6)+9*np.maximum(0,.25-E[...,2])**1.5*np.clip(bend/.08,0,1)[:,None]
    if calf is not None:
        sat=lambda x,m: m*np.tanh(x/m)
        for j,x in enumerate(g): t,v=ankle_angles(qmul(qinv(qmul(qexp(a*x),Q0)),QF),fo); D[:,j]+=wf*(sat((np.maximum(0,np.abs(t)-26)/18)**2,4)+sat((np.maximum(0,np.abs(v[:,1])-18)/14)**2,3)+sat((np.maximum(0,-v[:,2]-48)/16)**2,2))
    if floor is not None and knee is not None:
        for j,x in enumerate(g): D[:,j]+=12*np.tanh((np.maximum(0,floor-knee(qrot(qexp(a*x),e)))/.03)**2/12)
    return qrot(base,swivel_path(D,E,w,loop))
def around(v,dm,side,w=1.):
    """a hand / foot that would pass through its own shoulder / hip (closer than dm) goes round it on the given side: elbows and knees only fold to about 150 degrees and the limb axis never flips"""
    return v+side*(np.clip(1-(v*v).sum(-1)/dm**2,0,1)**.75*dm*w)[:,None]
def wrist(ql,hd,sg):
    """local hand rotation -> forearm twist (degrees, left-hand convention), bend relative to the human limit (1 = limit: flexion 82 / extension 62 / sideways 38 degrees), bend vector (degrees)"""
    q=qmul(ql,np.broadcast_to(qinv(BR[hd]),ql.shape)); q=q*np.where(q[...,3:]<0,-1,1); t=2*np.arctan2(q[...,0],q[...,3]); v=np.degrees(qlog(qmul(qexp(np.stack([-t,0*t,0*t],-1)),q))); y=v[...,1]*sg; return np.degrees(t),np.hypot(y/np.where(y<0,82,62),v[...,2]/38),v
def soft(x,a,b): return np.where(x>a,a+(b-a)*(1-np.exp(-(np.maximum(x,a)-a)/(b-a))),x)
def autopole(u,sg):
    """natural elbow direction (chest axes) for a shoulder->wrist direction u"""
    w=lambda x: np.clip(x,0,1)[:,None]**1.5; o=np.array([sg,1,1]); lat=u[:,0]*sg
    e=w(-u[:,1])*(np.array([.14,-.05,-1.])*o)+w(u[:,2])*(np.array([.42,-.9,-.12])*o)+w(u[:,1])*(np.array([.75,-.15,.10])*o)+w(lat)*(np.array([.0,-.5,-.85])*o)+w(-lat)*(np.array([.75,-.65,.1])*o)+w(-u[:,2])*(np.array([.35,.25,-.75])*o); return nz(e)
def mirror(c,name,**k):
    """left/right mirrored copy of an authored clip"""
    o=dict(c); R=np.tile(BR,(len(c['rot']),1,1)); R[:,:54]=c['rot']; o['rot']=rig.mirror_local(R)[:,:54].astype(np.float32); o['pelvis']=(c['pelvis']*np.array([-1,1,1],np.float32)); o['root']=(c['root']*np.array([-1,1,-1],np.float32)); e=c['rootEnd']; o['rootEnd']=[-e[0],e[1],-e[2]]; o['name']=name
    if 'dir' in c: o['dir']=[-c['dir'][0],c['dir'][1]]
    o['tags']=[{'left':'right','right':'left'}.get(t,t) for t in c['tags']]; o.update(k); return o
def nwrist(sd,space):
    n=neutral(); q=n[f'hq_{sd}']; p=n[f'wr_{sd}']
    if space=='chest': return p,q
    if not hasattr(LIB,'NW'): m=Mo(1).solve(); LIB.NW={x:(m.P[0,IX[f'hand_{x}']],m.Q[0,IX[f'hand_{x}']]) for x in 'lr'}
    return LIB.NW[sd]
def R_limb(R,P,Q,i,j,k,S,a,d,l1,l2,pol,F,floor=None):
    """two-bone solve: writes local rotations of joints i (upper) and j (lower).  floor = lowest allowed height of the middle joint: the limb swivels about its axis to respect it"""
    e=nz(pol-a*(pol*a).sum(-1,keepdims=True)); ca=np.clip((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1); sa=np.sqrt(1-ca*ca)
    if floor is not None:
        e2=np.cross(a,e); cy=(S+a*(ca*l1)[:,None])[:,1]; r=sa*l1; A=np.maximum(np.hypot(e[:,1],e2[:,1])*r,1e-6); psi=np.arctan2(e2[:,1],e[:,1]); k0=np.clip((floor-cy)/A,-1,1); lim=np.arccos(k0); phi=np.where(np.abs(psi)<=lim,0,psi-np.sign(psi)*lim); phi=np.where(cy+r*e[:,1]>=floor,0,phi); e=nz(e*np.cos(phi)[:,None]+e2*np.sin(phi)[:,None])
    u=a*ca[:,None]+e*sa[:,None]; el=S+u*l1; f=nz(S+a*d[:,None]-el); z=nz(np.cross(a,e)); q1=matq(np.stack([u,np.cross(z,u),z],-1)); q2=matq(np.stack([f,np.cross(z,f),z],-1)); par=rig.PAR[i]; R[:,i]=qmul(qinv(Q[:,par]),q1); R[:,j]=qmul(qinv(q1),q2)
def decompose(rot,pel):
    """local rotations (F,64,4) + pelvis (F,3) -> channel tracks (feet, wrists in chest space)"""
    F=len(rot); T=np.broadcast_to(BT,(F,64,3)).copy(); T[:,0]=pel; P,Q=rig.fk(rot,T); c={'pel':pel.astype(float).copy()}; q=qmul(Q[:,0],np.broadcast_to(qinv(BQ[0]),(F,4))); m=qmat(q); yaw=np.degrees(np.unwrap(np.arctan2(m[:,0,2],m[:,2,2]))); pit=np.degrees(np.arcsin(np.clip(-m[:,1,2],-1,1))); rol=np.degrees(np.arctan2(m[:,1,0],m[:,1,1])); c['pelr']=np.stack([yaw,pit,rol],1)
    for j in SP: i=IX[j]; c[j]=np.degrees(qlog(qmul(np.broadcast_to(qinv(BR[i]),(F,4)),rot[:,i])))
    cq=qmul(Q[:,IX['spine3']],np.broadcast_to(qinv(BQ[IX['spine3']]),(F,4))); cp=P[:,IX['spine3']]
    for sd in 'lr':
        fo,to,ca,th=[IX[f'{n}_{sd}'] for n in('foot','toe','calf','thigh')]; q=qmul(Q[:,fo],np.broadcast_to(qinv(BQ[fo]),(F,4))); m=qmat(q); fw=m[:,:,2]; yaw=np.degrees(np.unwrap(np.arctan2(fw[:,0],fw[:,2]))); pit=np.degrees(np.arcsin(np.clip(-fw[:,1],-1,1))); rr=qmul(rx(-pit),qmul(ry(-yaw),q)); rol=np.degrees(2*np.arctan2(rr[:,2],rr[:,3])); rol=(rol+180)%360-180
        # invert the ankle() pivots
        yq=ry(yaw); rq=qmul(yq,qmul(rz(rol),rx(pit))); tb=qrot(yq,np.broadcast_to(TOFF[sd],(F,3))); hb=qrot(yq,np.broadcast_to(HEEL[sd],(F,3))); off=np.where(pit[:,None]>=0,qrot(rq,np.broadcast_to(TOFF[sd],(F,3)))-tb,qrot(rq,np.broadcast_to(HEEL[sd],(F,3)))-hb); g=P[:,fo]+off-[0,ANK_H,0]
        c[f'foot_{sd}']=np.stack([g[:,0],g[:,1],g[:,2],yaw,pit,rol],1); tz=np.degrees(qlog(qmul(np.broadcast_to(qinv(BR[to]),(F,4)),rot[:,to])))[:,2]; gr=np.clip(1-g[:,1]/.05,0,1); c[f'toe_{sd}']=(tz-np.where(pit>0,pit*(.25+.75*gr),0))[:,None]
        c[f'ank_{sd}']=P[:,fo].copy(); c[f'fq_{sd}']=q.copy(); c[f'tq_{sd}']=rot[:,to].copy()
        kn=P[:,ca]; a=nz(P[:,fo]-P[:,th]); e=kn-P[:,th]; e=nz(e-a*(e*a).sum(-1,keepdims=True)); c[f'kp_{sd}']=e
        up,fr,hd,cl=[IX[f'{n}_{sd}'] for n in('upperarm','forearm','hand','clavicle')]; c[f'wr_{sd}']=qrot(qinv(cq),P[:,hd]-cp); a=nz(P[:,hd]-P[:,up]); zz=qmat(Q[:,fr])[:,:,2]; e=nz(np.cross(zz,a)); c[f'ep_{sd}']=qrot(qinv(cq),e); c[f'hq_{sd}']=qmul(qinv(cq),Q[:,hd]); c[f'hl_{sd}']=rot[:,hd].copy(); c[f'cl_{sd}']=np.degrees(qlog(qmul(np.broadcast_to(qinv(BR[cl]),(F,4)),rot[:,cl]))); c[f'fg_{sd}']=rot[:,FI[sd]].reshape(F,-1).copy()
    return c
def neutral():
    """standing pose all one-shots start from and return to: first frame of m_idle_neutral_01, wrists in chest space"""
    if not hasattr(LIB,'N'):
        c=clip('m_idle_neutral_01'); d=decompose(c['rot'][:1],c['pelvis'][:1].astype(float)); LIB.N={k:v[0] for k,v in d.items() if not k.startswith(('kp_','ank_','fq_','tq_'))}
    return LIB.N
def from_clip(name,keep_knees=True):
    """editable copy of a mocap clip"""
    c=clip(name); d=decompose(c['rot'],c['pelvis'].astype(float)); m=Mo(len(c['rot']),c['loop'],base={k:v for k,v in d.items() if not k.startswith('kp_')}); m.space={'l':'chest','r':'chest'}; m.root=c['root'].astype(float).copy(); m.clav={'l':0.,'r':0.}; m.auto_heel={'l':False,'r':False}; m.kp={sd:d[f'kp_{sd}'] for sd in 'lr'}; m.src=c; m.fmode={'l':'q','r':'q'}
    if keep_knees: m.kpole={sd:{i:v for i,v in enumerate(d[f'kp_{sd}'])} for sd in 'lr'}
    return m
def resample(m,N,phase=0.):
    """retime a looping Mo to N frames"""
    F=m.F; x=(np.arange(N)*F/N+phase*F)%F; i=np.floor(x).astype(int); w=(x-i)[:,None]; j=(i+1)%F; o=Mo.__new__(Mo); o.__dict__.update(m.__dict__); o.F=N; o.ch={}
    for k,v in m.ch.items():
        if k.startswith(('hq','hl','fq','tq')): o.ch[k]=qslerp(v[i],v[j],w[:,0])
        elif k.startswith('fg'): o.ch[k]=qslerp(v[i].reshape(N,14,4),v[j].reshape(N,14,4),np.repeat(w,14,1)).reshape(N,-1)
        else: o.ch[k]=v[i]*(1-w)+v[j]*w
    if hasattr(m,'kp'): o.kp={sd:nz(m.kp[sd][i]*(1-w)+m.kp[sd][j]*w) for sd in 'lr'}; o.kpole={sd:({q:v for q,v in enumerate(o.kp[sd])} if m.kpole[sd] is not None else None) for sd in 'lr'}
    o.root=np.zeros((N,3)); return o
if __name__=='__main__':
    np.set_printoptions(precision=3,suppress=True,linewidth=170); H=fingers(); print({k:v.tolist() for k,v in LIB.curl.items()})
    for n in('m_walk_neutral','m_run_fast_01','m_sit_chair_idle_neutral_01','m_dancing_cool','m_crouch_idle'):
        c=clip(n); m=from_clip(n).solve(); T=np.broadcast_to(BT,(len(c['rot']),64,3)).copy(); T[:,0]=c['pelvis']; P,Q=rig.fk(c['rot'],T); T2=T.copy(); P2,_=rig.fk(m.R,T2); e=np.linalg.norm(P-P2,axis=2); print(n,'roundtrip max err m',e.max().round(4),rig.NAMES[int(e.max(0).argmax())],'mean',e.mean().round(5))
    print({k:v.round(3).tolist() for k,v in neutral().items() if not k.startswith('fg')})
