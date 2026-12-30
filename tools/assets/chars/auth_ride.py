"""Authored two-wheelers, boats, helicopter, paraglider and surf clips.  Seated ones: hip point at (0,.50,0) of the root (see auth_vehicle.py)."""
import numpy as np; from mo import *; from auth_action import S,both,feet,Z
from auth_vehicle import hip,grab,HP,HM,GC
V=dict(seat=[0,HP,0]); n=neutral()
def bars(m,p=(.335,.80,.50),X=(-.12,-.10,1),Y=(-.55,-.85,-.1),pole=(.75,-.75,-.2),g='grip:.85',sides='lr',turn=0.):
    """both hands on a handle bar (throttle grip: knuckles forward, palm down / in)"""
    t=np.radians(m.k(turn)[:,0]); c,s_=np.cos(t),np.sin(t); C=np.array([0,p[1],p[2]-.06])
    for s in sides:
        g0=S(s); d=np.array([g0*p[0],0,.06*0+0.06]); P=np.stack([C[0]+d[0]*c+d[2]*s_,np.full(m.F,C[1]),C[2]-d[0]*s_+d[2]*c],1); rq=ry(np.degrees(t)); Xv=qrot(rq,np.tile(nz(np.array([g0*X[0],X[1],X[2]],float)),(m.F,1))); Yv=qrot(rq,np.tile(nz(np.array([g0*Y[0],Y[1],Y[2]],float)),(m.F,1))); grab(m,s,P,Xv,Yv,pole=(g0*pole[0],pole[1],pole[2]),g=g)
    return m
def astride(m,lean=12,hz=0.,flex=16,head=-18,hp=(0,HP,0),pegs=(.17,-.045,-.035),yaw=8):
    hip(m,(hp[0],hp[1],hp[2]+hz),pitch=lean); m.spine(flex=flex); m.head(pitch=head); m.auto_heel={'l':False,'r':False}; m.floor=GR
    for s in 'lr': g=S(s); m.foot(s,(g*pegs[0],pegs[1],pegs[2],g*yaw,4)); m.kpole[s]=(g*.32,1,.9)
    return m
GR=-.335        # ground below the seated root of a motorcycle (H-point .835 m)
def moto():
    O=[]; T='vehicle sit moto'
    m=astride(Mo(60,True)); bars(m); m.life(.5); O.append(m.out('moto_ride',T+' loop',**V))
    for nm,g in(('moto_lean_l',1),('moto_lean_r',-1)):
        m=astride(Mo(30,True),hp=(g*.03,HP,0)); m.spine(side=-g*9,twist=g*7); m.head(roll=g*12,yaw=g*12,pitch=-2); m.kpole['l' if g>0 else 'r']=(g*.75,1,.7); bars(m,turn=-g*4); m.life(.35); O.append(m.out(nm,T+' pose steer',steer=g,**V))
    m=astride(Mo(90,True),lean=4,flex=9,head=-6); m.foot('l',(.30,GR,.02,14,0)); m.kpole['l']=(.55,.4,1); m.head(yaw={0:-6,30:28,48:28,66:-14}); bars(m,g='grip:.6'); m.life(.8); O.append(m.out('moto_idle',T+' idle loop',ground=GR,**V))
    m=astride(Mo(60,True),lean=8,flex=12,head=-14,pegs=(.18,.02,-.16)); 
    for s in 'lr': g=S(s); m.hand(s,(g*.155,.80,.24),fingers=(-g*.35,.05,.93),palm=(-g*.93,-.1,-.3),pole=(g*.8,-.7,-.2),space='root'); m.grip(s,'mix:flat,fist,.35')
    m.life(.6); O.append(m.out('moto_pillion',T+' loop passenger',note='hands on the waist of the rider, whose hip point is 0.30 m ahead',**V))
    def wf(sd,x,z,yaw,y=GR): r=np.radians(yaw); p=n[f'foot_{sd}'][:3]; return (x+p[0]*np.cos(r)+p[2]*np.sin(r),y,z-p[0]*np.sin(r)+p[2]*np.cos(r),yaw+n[f'foot_{sd}'][3],0)
    def st(x,z,yaw,y): r=np.radians(yaw); p=n['pel']; return (x+p[0]*np.cos(r)+p[2]*np.sin(r),p[1]+y,z-p[0]*np.sin(r)+p[2]*np.cos(r))
    ref=astride(Mo(1)); bars(ref); ref.solve()
    def mount(nm,G,F,D0,hz,rev=False,tags='vehicle enter moto',nxt='moto_ride',refm=ref,seatz=0.):
        a=lambda t: (F-1-int(round(t*(F-1)))) if rev else int(round(t*(F-1))); m=Mo(F); m.auto_heel={'l':False,'r':False}; R=refm.ch
        m.ch['pel']=key({a(0):st(*D0,G),a(.22):(.34,.86+G,-.02),a(.45):(.20,.90+G,-.05),a(.68):(.05,.62+max(G+.335,0)*.5,-.04),a(1):tuple(R['pel'][0])},F); m.ch['pelr']=key({a(0):(D0[2]+n['pelr'][0],n['pelr'][1],0),a(.22):(-16,16,-8),a(.45):(-6,26,-16),a(.68):(0,16,-4),a(1):tuple(R['pelr'][0])},F); m.spine(flex={a(0):0,a(.25):18,a(.5):26,a(1):16},side={a(0):0,a(.4):-8,a(.8):0}); m.head(pitch={a(0):0,a(.25):8,a(.5):-14,a(1):-18})
        L=(.32,G,-.02,-2,0); m.foot('l',{a(0):wf('l',*D0,G),a(.08):wf('l',*D0,G),a(.2):L,a(.78):L,a(.9):(.26,(G-.045)*.4+.05,-.05,4,10),a(1):tuple(R['foot_l'][0][:5])}); H=.98+G*.0; m.foot('r',{a(0):wf('r',*D0,G),a(.20):wf('r',*D0,G),a(.34):(.30,G+.50,-.46,-10,40),a(.47):(-.02,.40,-.56,-20,52),a(.58):(-.30,.30,-.34,-16,36),a(.74):(-.26,-.0,-.06,-8,10),a(1):tuple(R['foot_r'][0][:5])}); m.kpole={'l':{a(0):(.1,0,1),a(.5):(.3,.2,1),a(1):(.32,1,.9)},'r':{a(0):(-.1,0,1),a(.34):(-.7,.5,.2),a(.47):(-.9,.7,-.1),a(.62):(-1,.8,.5),a(1):(-.32,1,.9)}}
        for sd,t0,t1 in(('l',.18,.9),('r',.26,.95)):
            r=np.radians(D0[2]); Q=ry(D0[2]); p,q0=nwrist(sd,'root'); pos={a(0):tuple(np.array([D0[0],G,D0[1]])+qrot(Q,p)),a(t0):tuple(R[f'wr_{sd}'][0]),a(1):tuple(R[f'wr_{sd}'][0])}; q={a(0):qmul(Q,q0),a(t0):R[f'hq_{sd}'][0],a(1):R[f'hq_{sd}'][0]}; m.space[sd]='root'; m.ch[f'wr_{sd}']=key(pos,F); m.ch[f'hq_{sd}']=qkey(q,F); m.handfix[sd]=True; m.grip(sd,{a(0):'relax',a(t0*.7):'flat',a(t0+.06):'grip:.85',a(1):'grip:.85'}); m.ch[f'ep_{sd}']=nz(m.k({a(0):(S(sd)*.14,-.05,-1),a(.3):(S(sd)*.75,-.75,-.2),a(1):(S(sd)*.75,-.75,-.2)})); m.apole[sd]=False
        t=np.arange(F)/(F-1); t=1-t if rev else t; io=.5-.5*np.cos(np.pi*t); k=1-(1-np.clip(t*1.25,0,1))**2.2; m.ext=np.stack([D0[0]*(1-k),D0[1]*(1-k),np.radians(D0[2])*(1-io)],1); m.exty=G*(1-io); m.floor=G
        return m.out(nm,tags,rootEnd=[0.,0.,0.] if not rev else [D0[0],D0[1],np.radians(D0[2])],hold=not rev,anchor={('end' if rev else 'start'):[D0[0],G,D0[1],D0[2]],'frame':'seat root'},ground=G,**(dict(V,next=nxt) if not rev else V))
    O.append(mount('moto_mount',GR,34,(.50,-.02,-40.),0)); O.append(mount('moto_dismount',GR,34,(.55,-.04,20.),0,rev=True,tags='vehicle exit moto'))
    F=30; m=Mo(F); m.pelvis({0:(0,0,0),7:(0,-.05,.12),14:(.06,-.09,-.03),29:(0,0,0)},pitch={0:0,7:16,14:-10,29:0},yaw={0:0,7:-8,16:34,29:0}); m.spine(flex={0:0,7:14,14:-4,29:0},twist={0:0,16:16,29:0}); l,r=n['foot_l'],n['foot_r']; m.foot('l',{0:tuple(l[:5]),2:tuple(l[:5]),6:(.13,.05,.18,-4,4),8:(.13,0,.26,-4,0),21:(.13,0,.26,-4,0),25:(.13,.04,.06,-4,6),28:tuple(l[:5]),29:tuple(l[:5])})
    for s in 'lr': g=S(s); m.arm(s,{0:'N',6:((g*.12,1.22,.50),(-g*.05,.1,1),(-g*.85,-.4,0)),9:((g*.11,1.20,.58),(-g*.05,.1,1),(-g*.85,-.4,0)),16:((g*.14+.12,1.16,.24),(.1,.1,1),(-g*.85,-.4,0)),21:((g*.14+.34,1.04,.22),(.6,-.1,.8),(-g*.7,-.6,.1)),29:'N'}); m.grip(s,{0:'relax',6:'flat',9:'fist',17:'fist',21:'flat',29:'relax'})
    O.append(m.out('moto_pull','vehicle crime attack carjack moto',events={'grab':8,'pull':11,'throw':20}))
    # bicycle: crank centre (0,-.17,.22), crank .17 ; frame 0 = LEFT pedal at the top
    BB=(-.17,.215); CR=.17; BG=-.45
    def bikebase(F,ang,lean=30,loop=True):
        m=Mo(F,loop); hip(m,(0,HP,0),pitch=lean); m.spine(flex=17); m.head(pitch=-34); m.auto_heel={'l':False,'r':False}; m.floor=BG
        for s,ph in(('l',0.),('r',np.pi)):
            g=S(s); a=ang+ph; y=BB[0]+CR*np.cos(a); z=BB[1]+CR*np.sin(a); t=np.zeros((F,6)); t[:,0]=g*.115; t[:,1]=y+.016; t[:,2]=z-.125; t[:,3]=g*3; t[:,4]=16-13*np.cos(a-.35); m.ch[f'foot_{s}']=t; m.kpole[s]=(g*.12,.7,1)
        return bars(m,(.26,.61,.56),X=(-.15,-.35,.95),Y=(-.45,-.85,-.35),pole=(.6,-.9,-.1))
    F=26; f=np.arange(F); a=2*np.pi*f/F; m=bikebase(F,a); m.ch['pelr'][:,2]+=1.6*np.sin(a+.4); m.spine(side=0*0+0); m.ch['spine2'][:,1]+=-1.6*np.sin(a+.4); m.life(.25); O.append(m.out('bike_ride','vehicle sit bicycle pedal loop',crank=dict(center=[0,BB[0],BB[1]],length=CR,phase0='left pedal at top, forward rotation, 1 turn per loop'),**V))
    F=30; f=np.arange(F); a=2*np.pi*f/F; m=bikebase(F,a,lean=36); m.ch['pel'][:,1]+=.075+.018*np.cos(2*a); m.ch['pel'][:,2]+=.13; m.ch['pel'][:,0]+=.035*np.sin(a+.5); m.ch['pelr'][:,2]+=4*np.sin(a+.5); m.spine(flex=2); O.append(m.out('bike_sprint','vehicle bicycle pedal loop standing',crank=dict(center=[0,BB[0],BB[1]],length=CR,phase0='left pedal at top'),**V))
    m=bikebase(60,np.full(60,np.pi/2),lean=27); m.life(.5); O.append(m.out('bike_coast','vehicle sit bicycle loop',**V)); m=bikebase(90,np.full(90,np.pi*.5),lean=14); m.ch['foot_l']=np.tile([.30,BG,.10,12,0,0],(90,1)).astype(float); m.pelvis((.05,-.055,.10),roll=-5); m.spine(side=3,flex=-4); m.head(yaw={0:-10,30:24,60:4},pitch=16); m.kpole['l']=(.4,.3,1); m.life(.7); O.append(m.out('bike_idle','vehicle bicycle idle loop',ground=BG,**V))
    rb=bikebase(1,np.array([np.pi/2]),lean=27,loop=False); rb.solve(); O.append(mount('bike_mount',BG,34,(.50,-.05,-30.),0,tags='vehicle enter bicycle',nxt='bike_ride',refm=rb)); O.append(mount('bike_dismount',BG,34,(.52,-.05,15.),0,rev=True,tags='vehicle exit bicycle',refm=rb))
    # standing e-scooter, deck at y=0
    m=Mo(80,True); m.ch['pel'][:]=[.0,.85,-.06]; m.ch['pelr'][:]=[-26,3,0]; m.spine(flex=6,twist=14); m.head(pitch=-4,yaw=12); m.foot('l',(.045,0,.10,-10,0)); m.foot('r',(-.045,0,-.24,-48,0)); m.auto_heel={'l':False,'r':False}; bars(m,(.225,1.00,.36),pole=(.6,-.9,-.3)); m.life(.8); O.append(m.out('scooter_ride','vehicle stand scooter loop',note='deck at y=0, bar grips at (+-.225,1.0,.36)')); return O
def water_air():
    O=[]
    m=astride(Mo(40,True),lean=20,flex=16,head=-26,pegs=(.24,.03,-.16),yaw=4); y=np.sin(2*np.pi*2*np.arange(40)/40); m.ch['pel'][:,1]+=.03+.022*y; bars(m,(.30,.82,.50)); m.life(.5); O.append(m.out('jetski_ride','vehicle sit boat jetski loop',**V))
    m=Mo(100,True); hip(m,(0,HP,0),pitch=-2,yaw=6); m.spine(flex=10,twist=8); m.head(yaw={0:-14,40:10,70:-20},pitch=-2); m.foot('l',(.17,.06,.40,10,0)); m.foot('r',(-.18,.06,.46,-10,0)); m.kpole={'l':(.3,.8,1),'r':(-.3,.8,1)}; grab(m,'l',{0:(.30,.60,-.20),50:(.33,.60,-.19)},(.80,-.55,-.20),(-.50,-.75,.30),pole=(1,-.2,-.6)); m.along['l']=.35; m.hand('r',(-.17,.68,.30),fingers=(.2,-.15,.95),palm=(0,-1,0),pole=(-.8,-.4,-.4),space='root'); m.life(.8); O.append(m.out('boat_steer','vehicle sit boat loop',note='outboard tiller grip at (.31,.60,-.20)',**V))
    m=Mo(100,True); hip(m,(0,HP,0),pitch=-12); m.spine(flex=8); m.head(pitch=4,yaw={0:-16,40:14,72:-4}); m.auto_heel={'l':False,'r':False}; m.foot('l',(.15,.14,.52,6,-14)); m.foot('r',(-.15,.14,.52,-6,-14)); m.kpole={'l':(.3,1,.3),'r':(-.3,1,.3)}; grab(m,'r',{0:(-.02,.74,.36),50:(.0,.745,.37)},(.35,.15,.92),(.9,-.1,-.35)); grab(m,'l',{0:(.30,.50,.12),50:(.30,.52,.12)},(-.05,-.35,.95),(-.45,-.85,-.3)); m.life(.5); O.append(m.out('heli_fly','vehicle sit helicopter loop',**V))
    # paraglider harness: reclined seat, risers from the shoulders up; brake toggles in the hands
    def har(F,loop=True,recl=24): m=Mo(F,loop); hip(m,(0,HP,0),pitch=-recl); m.spine(flex=10); m.head(pitch=6); m.auto_heel={'l':False,'r':False}; m.foot('l',(.10,.02,.44,4,18)); m.foot('r',(-.09,.0,.47,-4,14)); m.kpole={'l':(.2,1,.5),'r':(-.2,1,.5)}; m.floor=None; return m
    UPH=lambda s,dy=0.,dz=0.: ((S(s)*.235,1.44+dy,.10+dz),(-S(s)*.25,.90,.35),(-S(s)*.35,-.30,.90)); DN=lambda s: ((S(s)*.265,.70,.02),(-S(s)*.05,-.55,.80),(-S(s)*.6,-.70,-.40)); MID=lambda s: ((S(s)*.26,1.10,.14),(-S(s)*.15,.30,.95),(-S(s)*.4,-.85,.30)); PU=lambda s: (S(s)*1,-.5,-.35)
    def hands(m,kl,kr):
        for s,K in(('l',kl),('r',kr)): grab(m,s,{f:v[0] for f,v in K.items()},{f:v[1] for f,v in K.items()},{f:v[2] for f,v in K.items()},pole=PU(s),g='grip:.8')
    F=120; m=har(F); hands(m,{0:UPH('l'),60:UPH('l',-.02)},{0:UPH('r',-.015),60:UPH('r')}); m.head(yaw={0:0,30:-24,60:4,88:26},pitch={0:0,40:10,80:0}); m.life(1.); O.append(m.out('glide_idle','vehicle sit paraglider air loop',**V))
    for nm,a,b,g in(('glide_brake_l',DN('l'),UPH('r',.02),1),('glide_brake_r',UPH('l',.02),DN('r'),-1)):
        m=har(60); hands(m,{0:a},{0:b}); m.spine(side=-g*10); m.head(yaw=g*24,roll=-g*4); m.ch['pelr'][:,2]-=g*4; m.life(.7); O.append(m.out(nm,'vehicle sit paraglider air steer pose',steer=g,**V))
    m=har(60,recl=14); hands(m,{0:DN('l')},{0:DN('r')}); m.foot('l',(.12,-.18,.20,2,6)); m.foot('r',(-.11,-.20,.12,-2,6)); m.spine(flex=8); m.head(pitch=12); m.life(.6); O.append(m.out('glide_flare','vehicle paraglider air landing pose',**V))
    m=har(80); hands(m,{0:((.15,1.12,.18),(-.25,.7,.65),(-.5,-.4,.75))},{0:((-.15,1.12,.18),(.25,.7,.65),(.5,-.4,.75))}); m.head(yaw={0:-18,40:20},pitch={0:8,40:16}); m.life(1.1); O.append(m.out('glide_passenger','vehicle sit paraglider air loop passenger',**V))
    from auth_loco import direct,emit
    m=direct('m_run_slow_01',0,1.,0.); m.ch['pelr'][:,1]+=13; m.spine(flex=6); m.head(pitch=-16)
    for s in 'lr': g=S(s); m.hand(s,(g*.37,.32,-.03),fingers=(-g*.1,.95,-.15),palm=(-g*.2,.15,.95),pole=(g*.8,-.5,-.1)); m.along[s]=.3; m.grip(s,'grip:.8')
    O.append(emit(m,'glide_launch','loco run paraglider',next='glide_idle'))
    F=40; m=Mo(F); E=1.05; m.auto_heel={'l':False,'r':False}; tr=key({0:0,10:.38,24:.86,34:E,39:E},F)[:,0]; m.ch['pel']=key({0:(0,.78,-.12),8:(0,.76,-.04),18:(0,.80,-.04),30:(.02,.87,-.06),39:tuple(n['pel'])},F)+np.stack([0*tr,0*tr,tr],1); m.ch['pelr']=key({0:(0,-14,0),8:(0,2,0),20:(0,8,0),39:tuple(n['pelr'])},F); m.spine(flex={0:8,10:14,39:0}); m.head(pitch={0:10,39:0}); m.foot('l',{0:(.12,.06,.22,0,-14),3:(.12,0,.24,0,-8),6:(.12,0,.24,0,0),13:(.12,0,.24,0,30),18:(.12,.09,.52,0,14),23:(.125,0,.80,-2,-8),26:(.125,0,.80,-2,0),32:(.127,.03,.90,-3,8),37:(n['foot_l'][0],0,n['foot_l'][2]+E,n['foot_l'][3],0),39:(n['foot_l'][0],0,n['foot_l'][2]+E,n['foot_l'][3],0)}); m.foot('r',{0:(-.11,.16,.02,0,20),6:(-.11,.14,.20,0,12),12:(-.115,0,.56,-4,-10),15:(-.115,0,.56,-4,0),23:(-.115,0,.56,-4,26),29:(-.114,.06,.82,-6,10),33:(n['foot_r'][0],0,n['foot_r'][2]+E,n['foot_r'][3],0),39:(n['foot_r'][0],0,n['foot_r'][2]+E,n['foot_r'][3],0)})
    m.kpole={'l':(.12,0,1),'r':(-.12,0,1)}; m.solve()
    for s in 'lr': m.arm(s,{0:((S(s)*.29,.90,-.02),(0,-.5,.85),(-S(s)*.6,-.7,-.3)),8:((S(s)*.30,.78,-.05),(0,-.7,.7),(-S(s)*.6,-.6,-.4)),20:((S(s)*.33,.86,.45),(0,-.5,.85),(-S(s)*.6,-.7,-.3)),39:'N'},pole=(S(s)*.6,-.3,-.8)); m.along[s]={0:.3,20:.6,39:0}; m.grip(s,{0:'grip:.8',22:'grip:.8',36:'relax'})
    # last key lives at the end of the run-out
    m.extract({0:(0,0,0),10:(0,.38,0),24:(0,.86,0),34:(0,E,0),39:(0,E,0)}); O.append(m.out('glide_land','paraglider landing step',rootEnd=[0,E,0],events={'touch':3})) 
    # surfing: board deck at y=0, nose towards +z
    F=44; m=Mo(F,True); m.ch['pel'][:]=[0,.125,-.18]; m.ch['pelr'][:]=[0,86,0]; m.spine(flex=-30); m.head(pitch=-24); a=2*np.pi*np.arange(F)/F; m.auto_heel={'l':False,'r':False}
    for s,ph in(('l',0.),('r',np.pi)):
        g=S(s); u=a+ph; m.foot(s,(g*.08,.03,-1.185,0,86)); m.kpole[s]=(0,-1,.2); y=.10+.20*np.cos(u)-.10; z=.42+.34*np.sin(u); P=np.stack([g*(.34-.05*np.cos(u)),np.where(np.cos(u)>0,.05+.16*np.cos(u),.05+.22*np.cos(u)),z],1); m.space[s]='root'; m.ch[f'wr_{s}']=P; m.ch[f'hq_{s}']=frame_q(np.stack([0*u-g*.05,-.45-.25*np.sin(u+.6),.85+0*u],1),np.stack([0*u,-.6+0*u,-.7+0*u],1)); m.handfix[s]=True; m.grip(s,'flat'); m.ch[f'ep_{s}']=nz(np.tile([g*.9,.6,-.3],(F,1))); m.apole[s]=False
    m.ch['pelr'][:,2]+=5*np.sin(a); m.floor=None; O.append(m.out('surf_paddle','surf water board loop prone',board=dict(deck=0.)))
    m=Mo(100,True); m.ch['pel'][:]=[0,.115,-.10]; m.ch['pelr'][:]=[0,-6,0]; m.spine(flex=12); m.head(pitch=-4,yaw={0:-14,34:22,70:-6}); m.auto_heel={'l':False,'r':False}; m.floor=None
    for s in 'lr': g=S(s); m.foot(s,(g*.32,-.42,.06,g*10,20)); m.kpole[s]=(g*.9,.5,1); m.hand(s,(g*.13,.16,.26),fingers=(-g*.2,-.3,.93),palm=(0,-1,0),pole=(g*.9,-.1,-.4),space='root'); m.grip(s,'relax')
    m.life(1.); O.append(m.out('surf_sit','surf water board loop idle',board=dict(deck=0.)))
    SL,SR=(.02,0,.26,-58,0),(-.03,0,-.40,-84,0)
    def ride(m,crouch=.0): m.ch['pel'][:]=[-.05,.70-crouch,-.10]; m.ch['pelr'][:]=[-66,10,0]; m.spine(flex=16,twist=22); m.head(yaw=42,pitch=-6); m.foot('l',SL); m.foot('r',SR); m.auto_heel={'l':False,'r':False}; m.kpole={'l':(-.35,.1,1),'r':(-1,.1,.25)}; return m
    AL=((.30,1.12,.56),(.2,.1,.95),(.0,-1,0)); AR=((-.44,1.02,-.34),(-.7,-.1,-.6),(.0,-1,0))
    def sarms(m,l=AL,r=AR): m.arm('l',{0:l},pole=(.6,-.7,-.3)); m.arm('r',{0:r},pole=(-.5,-.7,-.4)); [m.grip(s,'mix:relax,flat,.6') for s in 'lr']
    m=ride(Mo(70,True)); t=2*np.pi*np.arange(70)/70; m.ch['pel'][:,1]+=.022*np.sin(2*t); m.pelvis(None,roll={0:-1.5,35:1.5}); sarms(m); m.life(1.1); O.append(m.out('surf_ride','surf water board stand loop',board=dict(deck=0.)))
    m=ride(Mo(40,True),.10); m.pelvis((.05,0,0),roll=-9); m.spine(twist=14,side=-10); m.head(yaw=8); sarms(m,((.44,1.02,.34),(.4,-.2,.9),(0,-1,0)),((-.51,1.16,-.28),(-.9,.1,-.35),(0,-1,0))); m.life(.7); O.append(m.out('surf_turn_l','surf water board stand steer pose',steer=1,board=dict(deck=0.)))
    m=ride(Mo(40,True),.12); m.pelvis((-.06,0,0),roll=10); m.spine(twist=-20,side=9,flex=6); m.head(yaw=4); sarms(m,((.12,1.0,.62),(-.2,-.1,.95),(0,-1,0)),((-.62,.92,-.12),(-.9,-.2,-.2),(0,-1,0))); m.free['r']=.6; m.life(.7); O.append(m.out('surf_turn_r','surf water board stand steer pose',steer=-1,board=dict(deck=0.)))
    F=30; m=Mo(F); m.auto_heel={'l':False,'r':False}; e=ride(Mo(1)); m.ch['pel']=key({0:(0,.125,-.18),7:(0,.24,-.20),13:(-.02,.42,-.14),20:(-.05,.60,-.10),29:tuple(e.ch['pel'][0])},F); m.ch['pelr']=key({0:(0,86,0),7:(-4,70,0),13:(-34,44,0),20:(-60,20,0),29:tuple(e.ch['pelr'][0])},F)
    for j in SP: m.ch[j]=key({0:tuple(n[j]+([0,0,-9] if j in SP[:3] else [0,0,-9])),29:tuple(e.ch[j][0]),16:tuple(e.ch[j][0]*.8+n[j]*.2)},F)
    m.foot('l',{0:(.08,.03,-1.185,0,86),6:(.08,.03,-1.16,0,80),10:(.05,.16,-.50,-26,60),14:(.02,.06,.16,-54,14),16:SL,29:SL}); m.foot('r',{0:(-.08,.03,-1.185,0,86),8:(-.07,.02,-1.12,-20,72),13:(-.05,.05,-.60,-64,30),17:SR,29:SR}); m.kpole={'l':{0:(0,-1,.2),5:(.6,-1,.2),8:(1,-.4,.2),10:(1,-.35,.5),12:(.9,0,.9),14:(.3,.15,1),16:(-.35,.1,1)},'r':{0:(0,-1,.2),10:(-.8,-.1,.6),17:(-1,.1,.25)}}
    m.solve(); m.arm('l',{0:((.24,.05,.28),(-.05,0,1),(0,-1,0)),12:((.23,.05,.28),(-.05,0,1),(0,-1,0)),18:((.32,.62,.44),(.1,-.2,.95),(0,-1,0)),29:AL},pole=(.7,.1,-.7)); m.arm('r',{0:((-.24,.05,.28),(.05,0,1),(0,-1,0)),11:((-.23,.05,.28),(.05,0,1),(0,-1,0)),18:((-.40,.62,-.05),(-.6,-.2,.3),(0,-1,0)),29:AR},pole=(-.7,.1,-.7)); [m.grip(s,'mix:relax,flat,.8') for s in 'lr']; O.append(m.out('surf_popup','surf water board transition',hold=True,next='surf_ride',board=dict(deck=0.)))
    F=34; m=ride(Mo(F)); m.floor=None; m.pelvis({0:(0,0,0),6:(-.08,-.02,.02),14:(-.42,.02,.04),24:(-.80,-.45,.06),33:(-.95,-.95,.08)},roll={0:0,6:12,14:38,24:78,33:98},yaw={0:0,14:-12,33:-40}); m.spine(side={0:0,8:-14,20:8}); m.foot('l',{0:SL,8:SL,15:(-.05,.20,.30,-50,10),24:(-.35,.10,.40,-40,20),33:(-.5,-.4,.4,-40,30)}); m.foot('r',{0:SR,9:SR,17:(-.10,.24,-.30,-80,14),25:(-.35,.0,-.30,-70,24),33:(-.5,-.6,-.2,-70,30)}); m.arm('l',{0:AL,8:((.36,1.52,.34),(.4,.8,.3),(.3,-.3,.9)),18:((.10,1.62,.30),(.2,.9,.3),(.3,-.3,.9)),33:((-.9,.7,.5),(.2,.4,.8),(.3,-.8,.3))}); m.arm('r',{0:AR,8:((-.60,1.36,-.20),(-.8,.5,-.2),(0,-.5,.8)),18:((-1.05,.95,-.05),(-.8,-.4,0),(0,-.7,.7)),33:((-1.4,-.1,.0),(-.7,-.6,0),(0,-.6,.7))}); m.free['r']={0:0,8:.8,33:.9}; m.free['l']={0:0,8:.8,33:.9}; O.append(m.out('surf_wipeout','surf water board fall',hold=True,board=dict(deck=0.))); return O
def build(): return moto()+water_air()
