"""Authored locomotion: 8-way walk/run/crouch strafes, sprint, stairs, wading.  Built on decomposed mocap cycles, feet re-targeted by IK."""
import numpy as np, rig; from mo import *; from mo import _clips
def rev(m):
    """time-reversed loop (forward walk -> backward walk)"""
    for k in m.ch: m.ch[k]=m.ch[k][::-1].copy()
    m.kp={sd:v[::-1].copy() for sd,v in m.kp.items()}; m.kpole={sd:{i:v for i,v in enumerate(m.kp[sd])} for sd in 'lr'}; return m
def direct(name,theta,stride=1.,arms=1.,psi=.55,low=0.,flex=0.,wide=0.,N=None):
    """cycle travelling along theta degrees (+ left) while the chest keeps facing +z"""
    m=from_clip(name); v=m.src['speed']; back=abs(theta)>100; t=theta-np.sign(theta)*180 if back else theta
    if back: rev(m)
    if N: m=resample(m,N); v=v*m.src['rot'].shape[0]/N
    ps=psi*t; d=np.array([np.sin(t*D2R),0,np.cos(t*D2R)]); l=np.array([np.cos(ps*D2R),0,-np.sin(ps*D2R)]); fy=ps+.3*(t-ps); z0=np.mean([m.ch[f'ank_{s}'][:,2].mean() for s in 'lr']); pz=m.ch['pel'][:,2]-z0; px=m.ch['pel'][:,0].copy()
    m.ch['pel']=px[:,None]*l+(pz*stride)[:,None]*d+np.stack([0*px,m.ch['pel'][:,1]-low,0*px],1); m.ch['pelr'][:,0]+=ps; m.ch['pelr'][:,1]+=flex*.25
    for s in 'lr':
        a=m.ch[f'ank_{s}']; sg=1 if s=='l' else -1; m.ch[f'ank_{s}']=(a[:,0]+sg*wide)[:,None]*l+((a[:,2]-z0)*stride)[:,None]*d+np.stack([0*px,a[:,1],0*px],1); q=np.broadcast_to(ry(fy),(m.F,4)); m.ch[f'fq_{s}']=qmul(q,m.ch[f'fq_{s}']); kp=qrot(q,m.kp[s]); m.kpole[s]={i:x for i,x in enumerate(kp)}
        w=m.ch[f'wr_{s}']; mu=w.mean(0); m.ch[f'wr_{s}']=mu+(w-mu)*arms
    m.spine(flex=flex*.75,twist=-ps*.86,share=(.25,.35,.40)); m.head(yaw=-ps*.14,pitch=-flex*.85); m.space={'l':'chest','r':'chest'}
    # keep the shorter-of-reach legs honest when lowered or widened
    sp=v*stride; D=np.array([np.sin(theta*D2R),np.cos(theta*D2R)]); m.root=np.zeros((m.F,3)); m.root[:,:2]=np.arange(m.F)[:,None]*sp/FPS*D; m.v=(sp,D); return m
def emit(m,name,tags,**k):
    sp,D=m.v; T=m.F/FPS; return m.out(name,tags,speed=sp,rootEnd=[sp*T*D[0],sp*T*D[1],0],dir=[round(float(D[0]),4),round(float(D[1]),4)],**k)
def stairs(name,up=True,run=False,tags=''):
    """alternating steps on 0.17 x 0.29 m stairs; root follows the slope line (runtime moves it vertically by meta.climb)"""
    R,T=.17,.29; F=36 if not run else 20; sg=1 if up else -1; vz=2*T/F; vy=2*R/F*sg; m=Mo(F,True); st=.60 if not run else .50; f=np.arange(F)
    for s,ph in(('l',0.),('r',.5)):
        n=neutral()[f'foot_{s}']; x=n[0]*.75; u=(f/F-ph)%1.; Z=np.zeros(F); Y=np.zeros(F); P=np.zeros(F); z0=T*.62 if up else T*.80
        for i,p in enumerate(u):
            if p<st: Z[i]=z0-vz*F*p; Y[i]=-vy*F*p+(0); a=p/st; P[i]=(np.interp(a,[0,.12,.62,1],[4,2,0,28]) if up else np.interp(a,[0,.15,.6,1],[20,0,4,38]))
            else:
                a=(p-st)/(1-st); e=a*a*(3-2*a); zs,ze=z0-vz*F*st,z0; ys,ye=-vy*F*st,0; tz=e; Z[i]=zs+(ze-zs)*tz; Y[i]=ys+(ye-ys)*(np.clip(a*1.9,0,1)**.8 if up else np.clip((a-.25)/.75,0,1)**1.3)+np.sin(np.pi*a)*(.06 if up else .05); P[i]=(np.interp(a,[0,.3,.75,1],[28,38,8,4]) if up else np.interp(a,[0,.35,.8,1],[38,20,14,20]))
        # y=0 is the tread height at the moment of foot strike; put the slope line through it
        m.ch[f'foot_{s}']=np.stack([np.full(F,x),Y+(.12 if up else -.02),Z,np.full(F,n[3]*.8),P,0*f],1); m.fmode[s]='key'
        w=m.ch[f'wr_{s}']; sgn=1 if s=='r' else -1; w[:,2]+=sgn*(.16 if not run else .2)*np.cos(2*np.pi*(f/F-.08))+.05; w[:,1]+=.02+.05*np.maximum(0,sgn*np.cos(2*np.pi*(f/F-.08)))+(.12 if run else 0)
    b=np.cos(4*np.pi*(f/F-.10)); m.ch['pel']=np.stack([.022*np.sin(2*np.pi*(f/F+.02)),BP[0][1]+(-.03 if up else -.05)+b*(-.018),np.full(F,.05 if up else -.01)],1); m.ch['pelr']=np.stack([4*np.cos(2*np.pi*f/F)*(-1),np.full(F,8. if up else 1.),2.2*np.sin(2*np.pi*f/F)],1); m.spine(flex=(13 if up else 3)+(5 if run else 0)); m.spine(twist={0:5,F//2:-5}); m.head(pitch=(-2 if up else 16)); m.lag('neck head',1)
    sp=vz*FPS; m.root[:,1]=f*vz; m.v=(sp,np.array([0,1.])); m.life(.4); return emit(m,name,'loco stairs '+('up' if up else 'down')+(' run' if run else ' walk')+tags,climb=round(vy*FPS,4),note='root rises climb m/s; steps 0.17 x 0.29 m, scale time for other stairs')
def sprint(src,name,sp_target,N):
    m=from_clip(src); F0=m.F; m=resample(m,N); v=m.src['speed']*F0/N; k=sp_target/v; z0=m.ch['pel'][:,2].mean()
    m.ch['pel'][:,2]=z0+(m.ch['pel'][:,2]-z0); m.ch['pel'][:,1]-=.012
    for s in 'lr':
        a=m.ch[f'ank_{s}']; a[:,2]=z0+(a[:,2]-z0)*k; w=m.ch[f'wr_{s}']; mu=w.mean(0); m.ch[f'wr_{s}']=mu+(w-mu)*[1.05,1.12,1.18]
    m.ch['pelr'][:,1]+=4; m.spine(flex=5); m.head(pitch=-7)
    for s in 'lr': m.grip(s,'mix:relax,flat,.6')
    m.v=(sp_target,np.array([0,1.])); m.root=np.zeros((N,3)); m.root[:,1]=np.arange(N)*sp_target/FPS; return emit(m,name,'loco sprint fast')
def wade():
    m=direct('m_walk_slow_02',0,.62,.4); F=m.F; m.ch['pelr'][:,1]+=3; m.spine(flex=5,twist={0:7,F//2:-7})
    for s in 'lr':
        sg=1 if s=='l' else -1; f=np.arange(F); m.hand(s,{0:(sg*.42,-.12+.02,.20),F//2:(sg*.46,-.10,.10 if s=='l' else .28)},fingers=(sg*.7,-.1,.7),palm=(0,-1,0),pole=(sg*.6,-.6,-.5),space='chest'); m.ch[f'ank_{s}'][:,1]+=.03*(m.ch[f'ank_{s}'][:,1]>.13)
    return emit(m,'wade','loco walk water')
def build():
    O=[]; W='m_walk_neutral'; R='m_run_neutral'
    for nm,th,st in(('l',90,.82),('r',-90,.82),('fl',45,.92),('fr',-45,.92)): O.append(emit(direct(W,th,st,.55),f'walk_{nm}','loco walk strafe'))
    for nm,th,st in(('back',180,.78),('bl',135,.76),('br',-135,.76)): O.append(emit(direct(W,th,st,.5,flex=3),f'walk_{nm}','loco walk back strafe'))
    for nm,th,st in(('l',90,.85),('r',-90,.85),('fl',45,.95),('fr',-45,.95)): O.append(emit(direct(R,th,st,.75),f'run_{nm}','loco run strafe'))
    for nm,th,st in(('back',180,.72),('bl',135,.72),('br',-135,.72)): O.append(emit(direct(R,th,st,.6,flex=6),f'run_{nm}','loco run back strafe'))
    C=dict(low=.27,flex=30,wide=.02)
    for nm,th,st in(('f',0,.72),('back',180,.60),('l',90,.62),('r',-90,.62)):
        m=direct(W,th,st,.45,**C,N=36)
        for s in 'lr': sg=1 if s=='l' else -1; m.ch[f'wr_{s}']+=np.array([-sg*.02,.13,.14])
        O.append(emit(m,'crouch_walk' if nm=='f' else f'crouch_walk_{nm}','loco crouch walk'+('' if nm=='f' else ' strafe')))
    m=direct(R,0,.85,.7,low=.22,flex=30); O.append(emit(m,'crouch_run','loco crouch run'))
    O.append(sprint('m_run_fast_02','sprint_m',7.3,14)); O.append(sprint('f_run_fast_01','sprint_f',6.7,15))
    O+= [stairs('stairs_up'),stairs('stairs_down',False),stairs('stairs_up_run',True,True),stairs('stairs_down_run',False,True),wade()]
    return O
