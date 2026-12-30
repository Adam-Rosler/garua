"""Authored driving, riding, boarding, paragliding, surfing clips.  Seated clips: hip point (mid of both hip joints) at (0,.50,0) of the clip root, so root = seat H-point - 0.5 m along the seat's up axis."""
import numpy as np; from mo import *; from auth_action import S,both,feet,Z
HM=(BT[IX['thigh_l']]+BT[IX['thigh_r']])/2; HP=.50; GC=np.array([.080,.022,0.])
def hip(m,K,yaw=None,pitch=None,roll=None):
    """absolute hip-point track + absolute pelvis angles"""
    F=m.F
    for i,v in enumerate((yaw,pitch,roll)): m.ch['pelr'][:,i]=m.k(v)[:,0] if v is not None else 0
    q=qmul(ypr(*m.ch['pelr'].T),np.broadcast_to(BQ[0],(F,4))); m.ch['pel']=m.k(K)-qrot(q,np.broadcast_to(HM,(F,3))); return m
def grab(m,sd,P,X,Y,pole=None,g='grip:.8',w=None):
    """hand closed around a point: P grip centre (F,3)|keys, X finger direction, Y palm direction (root space)"""
    F=m.F; P=m.k(P) if not isinstance(P,np.ndarray) or P.ndim==1 else P; X=m.k(X) if not isinstance(X,np.ndarray) or X.ndim==1 else X; Y=m.k(Y) if not isinstance(Y,np.ndarray) or Y.ndim==1 else Y; hq=frame_q(X,Y); m.space[sd]='root'; m.ch[f'wr_{sd}']=P-qrot(hq,np.tile(GC,(F,1))); m.ch[f'hq_{sd}']=hq; m.handfix[sd]=True; m.ch[f'ep_{sd}']=nz(m.k(pole if pole is not None else (S(sd)*.45,-1,-.15))); m.apole[sd]=False
    if g is not None: m.grip(sd,g)
    return m
WC,WR,WT=np.array([0,.87,.425]),.182,np.radians(25)     # steering wheel centre, radius, tilt
def wheel(m,ang,l=12.,r=12.,W=WC,R=WR,T=WT,sides='lr',g='grip:.82'):
    """hands on the rim at (9 o'clock + l deg up) / (3 o'clock + r deg up), wheel turned by ang (deg, + = left / counter-clockwise for the driver)"""
    a=np.radians(m.k(ang)[:,0]); u=np.array([0,np.cos(T),np.sin(T)]); n=np.array([0,np.sin(T),-np.cos(T)]); ex=np.array([1.,0,0])
    for s,b in(('l',l),('r',r)):
        if s not in sides: continue
        g0=S(s); th=np.radians(b)*g0+a       # angle measured from +x (left) for the left hand, from -x for the right
        rad=(np.cos(th)[:,None]*ex+(-1 if g0<0 else 1)*0+np.sin(th)[:,None]*u*1.0) if g0>0 else (-np.cos(th)[:,None]*ex-np.sin(th)[:,None]*u)
        if g0>0: rad=np.cos(th)[:,None]*ex+np.sin(th)[:,None]*u; rad=rad*[1,1,1]
        # turning left (+) moves the left hand down, the right hand up
        th2=np.radians(b)-(a if g0>0 else -a); rad=np.cos(th2)[:,None]*ex*g0+np.sin(th2)[:,None]*u; tan=-np.sin(th2)[:,None]*ex*g0+np.cos(th2)[:,None]*u
        X=-n+.10*tan; Y=-rad; grab(m,s,W+R*rad,np.asarray(X),np.asarray(Y),g=g)
    return m
def seat(m,recl=21,feet_=True,z=.0):
    hip(m,(0,HP,z),pitch=-recl); m.spine(flex=9); m.head(pitch=7); m.auto_heel={'l':False,'r':False}
    if feet_: m.foot('l',(.16,.215,.60,6,-14)); m.foot('r',(-.10,.215,.62,-5,-30))
    m.kpole={'l':(.28,1,.2),'r':(-.22,1,.2)}; return m
MV=['vehicle','sit']
def car():
    O=[]; V=dict(seat=[0,HP,0])
    F=120; m=seat(Mo(F,True)); m.life(.6); st=key({0:0,18:5,40:-3,66:4,92:-5},F,True)[:,0]; wheel(m,{i:float(st[i]) for i in range(0,F,3)}); m.head(yaw={0:0,22:0,30:16,38:14,46:0,78:0,84:-20,92:-18,100:0},pitch={0:0,60:1}); O.append(m.out('car_drive','vehicle sit drive idle loop',wheel=dict(center=WC.tolist(),radius=WR,tilt=25),**V))
    for nm,a in(('car_steer_l',105),('car_steer_r',-105)):
        m=seat(Mo(30,True)); m.life(.4); m.spine(twist=a*.07,side=-a*.03); m.head(yaw=a*.17); wheel(m,a); O.append(m.out(nm,'vehicle sit drive steer pose',steer=a,**V))
    F=150; m=seat(Mo(F,True),24); m.life(.8); m.foot('l',(.13,.215,.60,8,-8)); m.foot('r',(-.13,.215,.55,-8,0)); m.head(yaw={0:0,20:-34,60:-38,78:4,104:22,128:10}); both(m,(.15,.625,.27)); 
    for s in 'lr': g=S(s); m.hand(s,(g*.155,.672,.26),fingers=(-g*.25,-.12,.95),palm=(0,-1,-.08),pole=(g*.8,-.4,-.5),space='root'); m.grip(s,'relax')
    O.append(m.out('car_passenger','vehicle sit idle loop',**V))
    F=90; m=seat(Mo(F,True),16); m.life(.5); m.spine(twist=-34,side=10); m.head(yaw={0:-62,45:-68}); wheel(m,{0:0,30:8,60:-6},sides='l',l=50); m.hand('r',(-.64,1.03,-.20),fingers=(-.80,-.10,-.55),palm=(-.05,-1,.05),pole=(-.3,-.8,-.4),space='root'); m.along['r']=.4; m.grip('r','relax'); O.append(m.out('car_reverse','vehicle sit drive loop reverse',**V))
    def upper(nm,F,f,tags='vehicle sit',**k):
        m=seat(Mo(F)); wheel(m,0); base={s:(m.ch[f'wr_{s}'][0].copy(),m.ch[f'hq_{s}'][0].copy()) for s in 'lr'}
        def reach(sd,K,pole=None,grip=None):
            """K {f:'W' (on wheel) | (grip centre, X, Y)}"""
            pos={}; q={}
            for fr,v in K.items():
                if isinstance(v,str): pos[fr]=tuple(base[sd][0]); q[fr]=base[sd][1]
                else: h=frame_q(np.array(v[1],float),np.array(v[2],float)); pos[fr]=tuple(np.array(v[0],float)-qrot(h,GC)); q[fr]=h
            m.ch[f'wr_{sd}']=m.k(pos); m.ch[f'hq_{sd}']=qkey(q,F)
            if pole is not None: m.ch[f'ep_{sd}']=nz(m.k(pole))
            if grip is not None: m.grip(sd,grip)
        f(m,reach); return m.out(nm,tags,**dict(V,**k))
    def f(m,r): m.spine(flex={0:0,6:5,17:0},side={0:0,6:-5,17:0}); m.head(yaw={0:0,5:24,17:0},pitch={0:0,5:6,17:0}); r('l',{0:'W',6:((.44,.75,.36),(.55,-.1,.85),(.8,-.2,-.55)),9:((.48,.75,.40),(.55,-.1,.85),(.8,-.2,-.55)),12:((.70,.80,.44),(.75,.2,.65),(.6,-.1,-.8)),17:((.74,.80,.42),(.75,.2,.65),(.6,-.1,-.8))},pole=(.6,-.8,-.2),grip={0:'grip:.82',5:'grip:.4',8:'grip:.7',12:'flat',17:'flat'})
    c=upper('car_open_in_l',18,f,'vehicle sit door',upperBody=True,events={'open':9}); O+=[c]
    def f(m,r): m.spine(side={0:-9,6:-12,14:0},flex={0:3,6:5,14:0}); m.head(yaw={0:26,8:20,17:0},pitch={0:5,17:0}); r('l',{0:((.52,.80,.42),(.7,.0,.7),(-.1,-.9,-.4)),5:((.70,.76,.44),(.75,-.1,.65),(.1,-.95,-.2)),12:((.43,.76,.35),(.5,-.1,.85),(-.1,-1,0)),17:'W'},pole=(.6,-.8,-.2),grip={0:'grip:.4',5:'grip:.8',12:'grip:.8',15:'grip:.4',17:'grip:.82'})
    O.append(upper('car_close_l',18,f,'vehicle sit door',upperBody=True,events={'grab':5,'shut':12}))
    def f(m,r): m.spine(flex={0:0,7:8,14:8,20:0},side={0:0,7:4,20:0}); m.head(pitch={0:0,6:16,13:14,20:0},yaw={0:0,6:-14,20:0}); r('r',{0:'W',7:((-.17,.74,.46),(.15,-.05,1),(.95,-.3,0)),13:((-.17,.74,.46),(.15,.15,1),(.55,-.8,0)),20:'W'},grip={0:'grip:.82',6:dict(curl=[18,45,60,65,65]),14:dict(curl=[18,45,60,65,65]),20:'grip:.82'})
    O.append(upper('car_start',21,f,'vehicle sit drive',upperBody=True,events={'key':10}))
    def f(m,r): m.head(pitch={0:0,4:5,14:0},yaw={0:0,4:-6,14:0}); r('r',{0:'W',5:((-.33,.62,.22),(.0,-.45,.9),(.1,-.9,-.45)),9:((-.33,.625,.16),(.0,-.45,.9),(.1,-.9,-.45)),15:'W'},grip={0:'grip:.82',4:'grip:.5',6:'grip:.8',10:'grip:.8',15:'grip:.82'})
    O.append(upper('car_shift','1' and 16,f,'vehicle sit drive',upperBody=True,events={'shift':7}))
    def f(m,r): m.head(pitch={0:0,5:12,18:8,24:0},yaw={0:0,5:-16,24:0}); m.spine(flex={0:0,7:7,24:0},twist={0:0,7:5,24:0}); r('r',{0:'W',8:((-.30,.80,.52),(.0,.1,1),(.2,-1,0)),15:((-.28,.79,.53),(.0,.1,1),(.2,-1,0)),24:'W'},grip={0:'grip:.82',7:'point',17:'point',24:'grip:.82'})
    O.append(upper('car_reach',25,f,'vehicle sit',upperBody=True,events={'press':11}))
    def f(m,r):
        m.spine(flex={0:0,9:24,46:26,57:0}); m.head(pitch={0:0,9:22,30:26,46:20,57:0},yaw={0:0,14:-6,30:6,57:0}); a={0:'W',9:((-.09,.70,.50),(.35,.35,.85),(.7,-.6,0))}; b={0:'W',9:((.07,.69,.50),(-.35,.35,.85),(-.7,-.6,0))}
        for i,t in enumerate(range(15,48,5)): a[t]=((-.055-.03*(i%2),.70+.014*(i%3),.50+.012*(i%2)),(.35,.35,.85),(.7,-.6,0)); b[t]=((.045+.03*((i+1)%2),.69+.012*((i+1)%3),.50),(-.35,.35,.85),(-.7,-.6,0))
        a[57]=b[57]='W'; r('r',a,grip={0:'grip:.82',8:dict(curl=[25,52,58,60,60]),48:dict(curl=[25,52,58,60,60]),57:'grip:.82'}); r('l',b,grip={0:'grip:.82',8:dict(curl=[25,50,58,60,60]),48:dict(curl=[25,50,58,60,60]),57:'grip:.82'})
    O.append(upper('car_hotwire',58,f,'vehicle sit crime',upperBody=True,events={'spark':[24,34,44],'engine':47}))
    m=seat(Mo(60,True),10); m.spine(flex=42,side=7,twist=8); m.head(pitch=16,yaw=26,roll=10); m.hand('l',(.20,.60,.36),fingers=(.1,-.75,.65),palm=(-.6,-.3,-.7),pole=(.8,.1,-.6),space='root'); m.hand('r',(-.31,.42,.18),fingers=(-.1,-.95,.2),palm=(.9,0,0),pole=(-.7,.1,-.7),space='root'); O.append(m.out('car_dead','vehicle sit dead pose',**V))
    m=seat(Mo(60,True),26); m.spine(flex=4,side=-16,twist=6); m.head(pitch=22,roll=-26,yaw=10); m.hand('l',(.26,.60,.22),fingers=(.0,-.3,.95),palm=(-.3,-.9,0),pole=(.8,-.2,-.6),space='root'); m.hand('r',(-.20,.62,.20),fingers=(.2,-.2,.95),palm=(.3,-.9,.2),pole=(-.8,-.2,-.6),space='root'); O.append(m.out('car_slump','vehicle sit dead pose unconscious',**V)); return O
def door():
    """boarding. Frame of reference while authoring: the seated root (x left, z forward); road at y=0 (H-point 0.5 m above it), `step` raises the cabin floor for vans / buses"""
    O=[]; n=neutral(); D0=(.86,.12,-52.)
    def world_foot(sd,x,z,yaw): r=np.radians(yaw); p=n[f'foot_{sd}'][:3]; c,s=np.cos(r),np.sin(r); return (x+p[0]*c+p[2]*s,0,z-p[0]*s+p[2]*c,yaw+n[f'foot_{sd}'][3],0)
    def stand(x,z,yaw): r=np.radians(yaw); p=n['pel']; return (x+p[0]*np.cos(r)+p[2]*np.sin(r),p[1],z-p[0]*np.sin(r)+p[2]*np.cos(r))
    def seated_ref(): m=seat(Mo(1)); wheel(m,0); m.solve(); return m
    ref=seated_ref()
    def whand(sd,x,z,yaw):
        p,q=nwrist(sd,'root'); return ry(yaw),p,q,np.array([x,0,z])
    def enter(nm,F,up,ev):
        m=Mo(F); a=lambda t: int(round(t*(F-1))); fl=.215; dy=up; m.auto_heel={'l':False,'r':False}
        m.ch['pel']=key({0:stand(*D0),a(.22):(.74,.86+dy*.35,.06),a(.46):(.50,.70+dy*.9,.015),a(.68):(.17,.545+dy,-.03),a(.82):(.02,.495+dy,-.035),F-1:tuple(ref.ch['pel'][0]+[0,dy,0])},F); m.ch['pelr']=key({0:(D0[2]+n['pelr'][0],n['pelr'][1],0),a(.22):(-50,10,4),a(.46):(-34,26,14),a(.68):(-10,8,8),a(.82):(-2,-14,2),F-1:tuple(ref.ch['pelr'][0])},F)
        m.spine(flex={0:0,a(.24):18,a(.5):36,a(.72):28,F-1:9},side={0:0,a(.46):10,a(.75):2,F-1:0}); m.head(pitch={0:0,a(.25):10,a(.5):-10,a(.75):-6,F-1:7},yaw={0:0,a(.3):8,a(.6):14,F-1:0})
        rf=ref.ch['foot_r'][0]; lf=ref.ch['foot_l'][0]; L0,R0=world_foot('l',*D0),world_foot('r',*D0); m.foot('r',{0:R0,a(.06):R0,a(.22):(.52,.36+dy,.36,-40,14),a(.34):(.14,.34+dy,.56,-18,2),a(.44):(-.02,fl+dy,.58,-8,0),a(.7):(-.04,fl+dy,.58,-6,0),F-1:(rf[0],rf[1]+dy,rf[2],rf[3],rf[4])}); m.foot('l',{0:L0,a(.50):(L0[0],0,L0[2],L0[3],14),a(.58):(L0[0]-.02,.06+dy*.4,L0[2]+.05,L0[3]+12,24),a(.72):(.52,.40+dy,.42,-6,10),a(.84):(.26,.32+dy,.60,4,-6),F-1:(lf[0],lf[1]+dy,lf[2],lf[3],lf[4])})
        m.kpole={'l':{0:(-.75,.1,.65),a(.5):(-.4,.3,.9),a(.72):(.5,1,.4),F-1:(.28,1,.2)},'r':{0:(-.85,.1,.5),a(.22):(-.5,.8,.6),a(.44):(-.35,1,.3),F-1:(-.22,1,.2)}}
        w=lambda sd: tuple(ref.ch[f'wr_{sd}'][0]+[0,dy,0]); wq=lambda sd: ref.ch[f'hq_{sd}'][0]
        for sd,K in(('l',{a(.20):((.66,1.05+dy*.6,.44),(-.35,.35,.85),(-.3,-.9,.2)),a(.52):((.60,1.02+dy,.40),(-.3,.3,.9),(-.3,-.9,.2)),a(.78):((.30,.98+dy,.40),(-.2,.1,.95),(-.6,-.75,0))}),('r',{a(.24):((.30,1.06+dy*.7,.42),(-.3,.2,.9),(.3,-.9,.2)),a(.44):((-.02,1.02+dy,.45),(-.1,.1,1),(.6,-.8,0)),a(.70):((-.14,.95+dy,.42),(.0,.0,1),(.8,-.6,0))})):
            Q,p,q0,o=whand(sd,D0[0],D0[1],D0[2]); pos={0:tuple(o+qrot(Q,p)),F-1:w(sd)}; q={0:qmul(Q,q0),F-1:wq(sd)}
            for f,v in K.items(): pos[f]=v[0]; q[f]=frame_q(np.array(v[1]),np.array(v[2]))
            m.space[sd]='root'; m.ch[f'wr_{sd}']=key(pos,F); m.ch[f'hq_{sd}']=qkey(q,F); m.handfix[sd]=True; m.grip(sd,{0:'relax',a(.2):'grip:.6',a(.8):'grip:.4',F-1:'grip:.82'})
        if up>0: m.exty=None
        t=np.arange(F)/(F-1); soft=lambda u: 1-(1-np.clip(u,0,1))**2.2; io=.5-.5*np.cos(np.pi*t); kk=soft(t*1.25); m.ext=np.stack([D0[0]*(1-kk),D0[1]*(1-kk),np.radians(D0[2])*(1-io)],1); m.exty=dy*io if up>0 else None
        return m.out(nm,'vehicle enter',rootEnd=[-0.,0.,0.],events={'grab':a(.2),'seat':a(.8)},hold=True,next='car_drive',seat=[0,HP,0],anchor=dict(start=[D0[0],0,D0[1],D0[2]],frame='seat root'),note='root track runs in the frame of the seated root: starts at the door, ends at the seat')
    a=enter('car_enter_l',32,0.,{}); O+=[a]; b=enter('car_enter_l_high',38,.42,{}); O.append(b)
    def leave(nm,F,up):
        X1=(.98,.16,62.); m=Mo(F); a=lambda t: int(round(t*(F-1))); fl=.215; dy=up; m.auto_heel={'l':False,'r':False}
        m.ch['pel']=key({0:tuple(ref.ch['pel'][0]+[0,dy,0]),a(.20):(.03,.505+dy,.0),a(.42):(.32,.60+dy*.7,.10),a(.62):(.62,.74+dy*.2,.17),a(.84):(.90,.875,.17),F-1:stand(*X1)},F); m.ch['pelr']=key({0:tuple(ref.ch['pelr'][0]),a(.20):(24,-6,-2),a(.42):(48,28,-8),a(.62):(58,24,-3),F-1:(X1[2]+n['pelr'][0],n['pelr'][1],0)},F); m.spine(flex={0:9,a(.24):24,a(.46):36,a(.66):22,F-1:0},side={0:0,a(.4):-6,F-1:0}); m.head(pitch={0:7,a(.3):4,a(.5):-12,F-1:0},yaw={0:0,a(.12):26,a(.5):8,F-1:0})
        rf=ref.ch['foot_r'][0]; lf=ref.ch['foot_l'][0]; L1,R1=world_foot('l',*X1),world_foot('r',*X1); gl=(.80,0,.34,48,0); m.foot('l',{0:(lf[0],lf[1]+dy,lf[2],lf[3],lf[4]),a(.12):(.34,.36+dy,.52,24,-4),a(.24):(.66,.24+dy*.4,.42,42,-6),a(.33):gl,a(.80):gl,a(.90):(L1[0]-.05,.04,L1[2]+.05,56,8),F-1:L1}); m.foot('r',{0:(rf[0],rf[1]+dy,rf[2],rf[3],rf[4]),a(.34):(.0,fl+dy,.52,20,6),a(.50):(.28,.38+dy,.44,40,18),a(.66):(.70,.26+dy*.2,.22,58,16),a(.80):R1,F-1:R1}); m.kpole={'l':{0:(.28,1,.2),a(.3):(.8,.8,.4),a(.6):(.8,.2,.5),F-1:(.85,0,.5)},'r':{0:(-.22,1,.2),a(.35):(.3,1,.4),a(.6):(.7,.7,.4),F-1:(.85,0,.4)}}
        for sd,K in(('l',{a(.16):((.62,1.0+dy,.46),(.5,.3,.8),(.2,-.95,0)),a(.46):((.70,1.02+dy*.7,.50),(.5,.3,.8),(.2,-.95,0)),a(.66):((1.04,.94+dy*.2,.40),(.5,-.5,.6),(-.3,-.8,-.4)),a(.84):((1.20,.84,.14),(.4,-.8,.3),(-.8,-.4,-.3))}),('r',{a(.24):((-.02,.92+dy,.40),(.2,.0,.95),(.6,-.75,0)),a(.5):((.24,.80+dy,.10),(.3,-.7,.4),(.3,-.6,-.7)),a(.70):((.56,.84+dy*.2,.40),(.4,-.7,.5),(.6,-.4,-.5))})):
            Q,p,q0,o=whand(sd,*[X1[0],X1[1],X1[2]]); pos={0:tuple(ref.ch[f'wr_{sd}'][0]+[0,dy,0]),F-1:tuple(o+qrot(Q,p))}; q={0:ref.ch[f'hq_{sd}'][0],F-1:qmul(Q,q0)}
            for f,v in K.items(): pos[f]=v[0]; q[f]=frame_q(np.array(v[1]),np.array(v[2]))
            m.space[sd]='root'; m.ch[f'wr_{sd}']=key(pos,F); m.ch[f'hq_{sd}']=qkey(q,F); m.handfix[sd]=True; m.free[sd]={0:0,a(.46):0,a(.60):.8,a(.86):.8,F-1:0}; m.grip(sd,{0:'grip:.82',a(.15):'grip:.5',a(.5):'grip:.5',F-1:'relax'})
        t=np.arange(F)/(F-1); kk=1-(1-t)**2.2; io=.5-.5*np.cos(np.pi*np.clip(t*1.15,0,1)); m.ext=np.stack([X1[0]*kk,X1[1]*kk,np.radians(X1[2])*kk*1.0],1); m.exty=dy*(1-io) if up>0 else None
        return m.out(nm,'vehicle exit',rootEnd=[X1[0],X1[1],np.radians(X1[2])],events={'foot':a(.33)},seat=[0,HP,0],anchor=dict(end=[X1[0],0,X1[1],X1[2]],frame='seat root'))
    O+=[leave('car_exit_l',32,0.),leave('car_exit_l_high',36,.42)]
    # at the door, standing (door handle at the right front of the person)
    F=20; m=Mo(F); m.pelvis({0:(0,0,0),6:(-.05,-.03,.02),13:(.02,-.02,-.06),19:(.02,0,-.03)},yaw={0:0,6:-12,13:10,19:4}); m.spine(flex={0:0,6:8,13:3,19:0},twist={0:0,6:-10,13:8,19:2}); m.head(pitch={0:0,5:14,14:4,19:0},yaw={0:0,5:-16,14:4,19:0}); m.foot('l',{0:tuple(neutral()['foot_l'][:5]),9:tuple(neutral()['foot_l'][:5]),13:(.15,.04,-.16,2,8),17:(.16,0,-.22,4,0),19:(.16,0,-.22,4,0)}); m.arm('r',{0:'N',6:((-.40,.93,.17),(-.35,.1,.9),(.35,.85,.35)),8:((-.39,.93,.18),(-.35,.1,.9),(.35,.85,.35)),14:((-.05,.96,.36),(.15,.1,.95),(.8,.55,0)),19:((.02,1.0,.40),(.15,.15,.95),(.8,.55,0))},pole=(-.7,-.7,-.4)); m.grip('r',{0:'relax',5:'grip:.35',7:'grip:.8',14:'grip:.7',19:'grip:.4'}); O.append(m.out('car_open_l','vehicle door enter',events={'grab':6,'open':8},hold=True,next='car_enter_l'))
    F=18; m=Mo(F); m.pelvis({0:(0,0,0),7:(0,-.02,.03),17:(0,0,0)},yaw={0:0,3:-14,9:16,17:0}); m.spine(twist={0:0,3:-14,9:14,17:0}); m.head(yaw={0:0,3:-40,8:-20,17:0}); m.arm('r',{0:'N',4:((-.46,1.02,.26),(-.80,-.25,.35),(.15,-.35,-.92)),9:((-.34,1.0,-.28),(-.35,-.85,-.25),(.1,.2,-.97)),17:'N'},pole=(-.6,-.7,-.4)); m.grip('r',{0:'relax',4:'flat',10:'flat',17:'relax'}); O.append(m.out('car_shut_l','vehicle door exit',upperBody=True,events={'push':6,'shut':11}))
    F=36; m=Mo(F); m.pelvis({0:(0,0,0),8:(.05,-.03,-.03),14:(-.05,-.05,.07),18:(-.05,-.05,.06),35:(0,0,0)},yaw={0:0,8:38,14:78,19:74,35:0}); m.spine(twist={0:0,8:10,14:18,35:0},side={0:0,14:8,35:0}); m.head(yaw={0:0,8:-40,14:-24,20:10,35:0},pitch={0:0,14:14,35:0}); feet(m,{0:Z,10:Z,16:(0,0,0,24,18),28:Z,35:Z},{0:Z,4:Z,9:(-.04,.04,-.02,24,10),13:(-.06,0,.02,50,0),25:(-.06,0,.02,50,0),31:(-.02,.03,0,16,8),35:Z}); m.arm('r',{0:'N',8:((.10,1.30,.26),(.85,.35,.3),(.2,-.3,-.9)),14:((.13,1.31,.32),(.62,-.05,-.78),(-.2,-.95,-.1)),17:((.13,1.31,.31),(.62,-.05,-.78),(-.2,-.95,-.1)),26:((-.2,1.05,.25),(.1,-.2,.95),(.8,0,0)),35:'N'},pole={0:(-.3,-.3,-1),8:(-1,.0,.1),14:(-1,.05,.12),18:(-1,.05,.12),28:(-.3,-.5,-.8),35:(-.15,0,-1)}); m.along['r']={0:0,6:.85,20:.85,30:0,35:0}; m.grip('r',{0:'relax',7:'fist',19:'fist',30:'relax'}); m.arm('l',{0:'N',9:((.12,1.40,.24),(-.8,.5,.2),(0,.2,-1)),20:((.10,1.44,.22),(-.8,.5,.2),(0,.2,-1)),35:'N'}); O.append(m.out('car_break_window','vehicle crime attack elbow',events={'hit':14}))
    F=42; m=Mo(F); m.pelvis({0:(0,0,0),8:(0,-.06,.16),13:(0,-.08,.20),20:(.04,-.05,-.16),28:(.05,-.03,-.10),41:(0,0,0)},pitch={0:0,8:14,13:20,20:-10,41:0},yaw={0:0,13:-8,22:30,30:26,41:0}); m.spine(flex={0:0,8:14,13:22,20:-6,41:0},twist={0:0,13:-4,24:18,41:0}); m.head(pitch={0:0,13:-6,22:6,41:0},yaw={0:0,24:14,41:0}); l,r=n['foot_l'],n['foot_r']; m.foot('l',{0:tuple(l[:5]),3:tuple(l[:5]),7:(.13,.06,.20,-4,2),10:(.13,0,.32,-4,0),24:(.13,0,.32,-4,-6),31:(.13,.05,.08,-4,4),35:tuple(l[:5]),41:tuple(l[:5])}); m.foot('r',{0:tuple(r[:5]),14:tuple(r[:5]),18:(-.14,.05,-.20,-20,8),21:(-.15,0,-.34,-34,0),33:(-.15,0,-.34,-34,0),38:(-.12,.04,-.14,-14,8),41:tuple(r[:5])})
    for s in 'lr': g=S(s); m.arm(s,{0:'N',7:((g*.14,1.10,.56),(-g*.05,.0,1),(-g*.85,-.4,0)),12:((g*.10,1.02,.74),(-g*.05,.0,1),(-g*.85,-.4,0)),14:((g*.10,1.03,.72),(-g*.05,.0,1),(-g*.85,-.4,0)),21:((g*.12+.05,1.12,.24),(-g*.05,.1,1),(-g*.85,-.4,0)),27:((g*.12+.34,1.02,.20),(.6,-.1,.8),(-g*.7,-.6,.1)),33:((g*.2+.20,1.0,.26),(.3,-.1,.9),(-g*.7,-.6,.1)),41:'N'}); m.grip(s,{0:'relax',9:'flat',13:'fist',25:'fist',29:'flat',41:'relax'})
    O.append(m.out('car_pull_l','vehicle crime attack carjack',events={'grab':13,'pull':17,'throw':27})); L=list(O)
    for c in L:
        if '_l' in c['name']: k=mirror(c,c['name'].replace('_l','_r',1)); k['seat']=c.get('seat'); k.pop('seat') if k['seat'] is None else None; O.append(k)
        if c.get('anchor') and '_l' in c['name']: A=dict(c['anchor']); [A.__setitem__(q,[-A[q][0],A[q][1],A[q][2],-A[q][3]]) for q in('start','end') if q in A]; O[-1]['anchor']=A
        if c.get('next','').endswith('_l') and O[-1]['name']!=c['name']: O[-1]['next']=c['next'][:-2]+'_r'
    return O
def build():
    O=car(); m=[c for c in O if c['name'] in('car_open_in_l','car_close_l')]; O+=[mirror(c,c['name'][:-1]+'r') for c in m]; return O+door()
