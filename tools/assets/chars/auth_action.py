"""Authored actions: jump / fall / land, vault, climb, ladder, swim, pick up, doors, carry, work, leisure."""
import numpy as np; from mo import *
S=lambda sd: 1 if sd=='l' else -1
def both(m,K,**k):
    """same wrist keys mirrored for both arms (given for the left)"""
    for sd in 'lr':
        g=S(sd); mir=lambda v: v if isinstance(v,str) else (v[0]*g,)+tuple(v[1:]); q={a:({t:mir(x) for t,x in b.items()} if isinstance(b,dict) else mir(b)) if a in('fingers','palm','pole') and b is not None else b for a,b in k.items()}; m.hand(sd,{t:mir(v) for t,v in K.items()} if isinstance(K,dict) else mir(K),**q)
    return m
def feet(m,L=None,R=None):
    if L is not None: m.footrel('l',L)
    if R is not None: m.footrel('r',R)
    return m
Z=(0,0,0,0,0)
# ------------------------------------------------------------------ air
def jump():
    O=[]
    m=Mo(20); m.pelvis({0:(0,0,0),7:(0,-.25,-.05),11:(0,-.02,.03),13:(0,.07,.05),19:(0,.05,.03)},pitch={0:0,7:24,11:6,19:6}); m.spine(flex={0:0,7:24,11:-6,19:7}); m.head(pitch={0:0,7:-24,12:-8,19:-4})
    feet(m,{0:Z,10:(0,0,0,0,8),12:(0,.03,0,0,46),19:(.01,.20,.13,0,22)},{0:Z,10:(0,0,0,0,8),12:(0,.03,0,0,46),19:(-.01,.13,-.13,0,42)}); both(m,{0:'N',6:(.30,-.33,-.30),11:(.27,.10,.40),14:(.36,.22,.30),19:(.46,.02,.16)}); m.lag('head',1); O.append(m.out('jump_start','air jump start',events={'takeoff':12},next='jump_loop'))
    end={'pel':(0,.05,.03)}
    m=Mo(24,True); f=np.arange(24)/24*2*np.pi; m.pelvis((0,.05,.03),pitch=6); m.spine(flex=7,twist={0:3,12:-3}); m.head(pitch=-4); feet(m,{0:(.01,.20,.13,0,22),12:(.01,.18,.09,0,26)},{0:(-.01,.13,-.13,0,42),12:(-.01,.14,-.10,0,38)}); both(m,{0:(.46,.02,.16),12:(.48,.06,.12)}); m.life(.6); O.append(m.out('jump_loop','air jump idle'))
    m=Mo(18); m.pelvis({0:(0,-.06,0),4:(0,-.10,.02),8:(0,.05,.08),17:(0,.05,.06)},pitch={0:8,5:10,17:9},yaw={0:0,17:6}); m.spine(flex={0:8,6:2,17:8},twist={0:6,8:-10,17:-6}); m.head(pitch={0:-8,17:-8})
    feet(m,{0:(0,0,-.05,0,0),5:(0,0,-.30,0,38),9:(0,.10,-.46,0,66),17:(0,.26,-.42,0,62)},{0:(0,.16,-.32,0,50),6:(0,.38,.22,0,30),10:(0,.44,.42,0,10),17:(0,.30,.46,0,4)}); m.hand('l',{0:(.24,-.28,.02),7:(.20,.06,.40),17:(.34,.06,.32)}); m.hand('r',{0:(-.24,-.20,.22),7:(-.40,-.22,-.24),17:(-.46,-.06,-.14)}); O.append(m.out('jump_run','air jump start run',events={'takeoff':6},next='jump_run_loop'))
    m=Mo(20,True); m.pelvis((0,.05,.06),pitch=9,yaw=6); m.spine(flex=8,twist={0:-6,10:-3}); m.head(pitch=-8); feet(m,{0:(0,.26,-.42,0,62),10:(0,.24,-.38,0,58)},{0:(0,.30,.46,0,4),10:(0,.27,.43,0,8)}); m.hand('l',{0:(.34,.06,.32),10:(.37,.09,.28)}); m.hand('r',{0:(-.46,-.06,-.14),10:(-.48,-.02,-.11)}); m.life(.5); O.append(m.out('jump_run_loop','air jump idle run'))
    F=28; m=Mo(F,True); f=np.arange(F)/F*2*np.pi; m.pelvis((0,.03,0),pitch=10,roll={0:3,14:-3}); m.spine(flex=9,side={0:-4,14:4}); m.head(pitch=10)
    for s in 'lr': g=S(s); ph=f+(0 if s=='l' else np.pi); m.ch[f'foot_{s}']=np.stack([np.full(F,g*.17),.17+.06*np.sin(ph),-.10+.17*np.cos(ph),np.full(F,g*8.),25+12*np.sin(ph),0*f],1); m.hand(s,(0,0,0)); m.ch[f'wr_{s}']=np.stack([g*(.47+.03*np.cos(ph)),.20+.10*np.sin(ph+.6),.07+.10*np.cos(ph+.6)],1); m.grip(s,'mix:relax,flat,.8')
    m.life(.5); O.append(m.out('fall_loop','air fall idle'))
    F=26; m=Mo(F); m.pelvis({0:(0,.0,0),5:(0,-.31,-.06),9:(0,-.27,-.05),20:(0,-.02,0),25:(0,0,0)},pitch={0:4,5:24,10:20,25:0}); m.spine(flex={0:3,6:24,11:18,25:0}); m.head(pitch={0:6,6:-18,25:0}); feet(m,{0:(.03,0,.03,4,0),18:(.03,0,.03,4,0),25:Z},{0:(-.03,0,-.01,-4,0),25:(0,0,0,0,0)}); both(m,{0:(.46,.10,.14),5:(.40,-.30,.26),10:(.33,-.36,.22),25:'N'}); m.lag('wr_l wr_r',1); O.append(m.out('land_soft','land step',events={'contact':0}))
    F=44; m=Mo(F); m.pelvis({0:(0,-.02,0),6:(0,-.52,-.10),12:(0,-.50,-.10),20:(0,-.36,-.06),36:(0,-.02,0),43:(0,0,0)},pitch={0:6,6:38,13:36,24:22,43:0}); m.spine(flex={0:4,7:34,14:30,43:0}); m.head(pitch={0:4,7:-34,16:-30,30:-8,43:0}); feet(m,{0:(.05,0,.10,8,0),34:(.05,0,.10,8,0),43:Z},{0:(-.05,0,-.12,-8,0),6:(-.05,0,-.12,-8,30),20:(-.05,0,-.12,-8,28),32:(-.05,0,-.06,-6,0),43:Z}); n=nwrist('r','root')[0]
    m.hand('r',{0:(-.46,1.42,.14),6:(-.24,.09,.30),14:(-.24,.09,.30),24:(-.30,.52,.24),43:'N'},fingers={0:(-.6,-.3,.7),6:(-.15,-.1,1),14:(-.15,-.1,1),43:'N'},palm={0:(0,-1,0),6:(0,-1,.05),14:(0,-1,.05)},space='root'); m.hand('l',{0:(.46,.10,.14),7:(.50,-.12,.02),14:(.46,-.16,.10),30:(.34,-.38,.10),43:'N'}); m.grip('r',{0:'relax',6:'flat',14:'flat',26:'relax'}); O.append(m.out('land_hard','land hard step',events={'contact':0}))
    # forward roll after a high landing / combat roll: 2.4 m
    for nm,F,t0,tg in(('land_roll',38,0,'land roll'),('roll_fwd',34,1,'dodge roll')):
        m=Mo(F); a=np.array([0,4,8,12,16,20,24,28,F-1]); 
        m.pelvis({0:(0,0 if t0 else -.02,0),4:(0,-.34,.16),8:(0,-.50,.62),12:(0,-.42,1.02),16:(0,-.62,1.38),20:(0,-.70,1.72),24:(0,-.52,2.02),28:(0,-.22,2.22),F-1:(0,0,2.40)},pitch={0:4,4:46,8:112,12:190,16:268,20:326,24:372,28:372,F-1:360}); m.spine(flex={0:4,4:36,9:62,16:66,21:44,26:26,F-1:0}); m.head(pitch={0:0,5:34,10:46,17:36,23:-8,F-1:0})
        for s in 'lr': g=S(s); n=neutral()[f'foot_{s}']; m.ch[f'foot_{s}']=key({0:list(n),3:[n[0],0,n[2],n[3],20,0],7:[n[0],.16,n[2]-.02,0,40,0],11:[g*.12,.30,.18,0,20,0],16:[g*.13,.36,.24,0,0,0],20:[g*.13,.30,.18,0,-8,0],23:[g*.14,.02,2.02 if s=='l' else 1.86,g*6,0,0],F-6:[g*.14,0,2.02 if s=='l' else 1.86,g*6,0 if s=='l' else 8,0],F-1:[n[0],0,2.40+n[2],n[3],0,0]},F); m.fmode[s]='key'; m.fsp[s]={0:0,3:0,7:1,20:1,23:0,F-1:0}
        both(m,{0:(.40,-.05,.20) if not t0 else 'N',4:(.26,-.02,.46),9:(.30,.10,.30),16:(.20,-.20,.30),22:(.26,-.20,.40),F-1:'N'}); m.settle({0:0,4:0,8:1,20:1,24:.0,F-1:0},1.2); m.extract({0:(0,0,0),4:(0,.14,0),28:(0,2.26,0),F-1:(0,2.40,0)}); O.append(m.out(nm,tg+' step'))
    return O
def climb():
    O=[]; edge=.34
    # low mantle 1.10 m
    F=44; H=1.10; m=Mo(F); m.pelvis({0:(0,0,0),6:(0,-.16,.0),12:(0,.10,.02),19:(0,.36,.05),26:(0,.60,.24),33:(0,.88,.56),F-1:(0,H,.72)},pitch={0:0,6:14,13:22,20:50,27:56,34:30,F-1:0}); m.spine(flex={0:0,6:10,14:12,22:26,29:26,F-1:0}); m.head(pitch={0:0,8:-10,21:-40,30:-30,F-1:0})
    n=neutral(); m.foot('l',{0:tuple(n['foot_l']),7:tuple(n['foot_l'][:4])+(20,0),13:(.12,.36,-.10,0,50),20:(.14,.98,.10,0,45),25:(.14,H,.40,4,0),F-1:(n['foot_l'][0],H,n['foot_l'][2]+.72,n['foot_l'][3],0)}); m.foot('r',{0:tuple(n['foot_r']),9:tuple(n['foot_r'][:4])+(38,0),15:(-.10,.18,-.16,0,55),25:(-.10,.55,-.12,0,58),31:(-.12,H+.12,.30,0,35),37:(-.12,H,n['foot_r'][2]+.72,-7,0),F-1:(n['foot_r'][0],H,n['foot_r'][2]+.72,n['foot_r'][3],0)})
    for s in 'lr': g=S(s); m.hand(s,{0:'N',7:(g*.26,H-.06,edge-.06),9:(g*.24,H+.055,edge+.05),24:(g*.24,H+.055,edge+.05),33:(g*.30,H+.50,edge+.35),F-1:tuple(nwrist(s,'root')[0]+[0,H,.72])},fingers={0:'N',9:(-g*.25,0,1),24:(g*.7,0,.7),F-1:'N'},palm={9:(0,-1,0),24:(0,-1,0)},space='root'); m.free[s]={0:0,25:0,32:.8,F-1:0}; m.grip(s,{0:'relax',8:'flat',24:'flat',34:'relax'})
    m.kpole={'l':{0:(.1,0,1),13:(.5,.2,1),18:(1,.2,.6),24:(1,.5,.6),30:(.6,.3,1),F-1:(.1,0,1)},'r':{0:(-.1,0,1),16:(-.4,.1,1),26:(-.8,.2,.8),34:(-.4,.2,1),F-1:(-.1,0,1)}}
    m.extract({0:(0,0,0),10:(0,.05,0),F-1:(0,.72,0)},{0:0,8:0,F-6:H,F-1:H}); O.append(m.out('climb_low','climb mantle',height=H))
    # hang + pull up over a 2.3 m ledge
    H=2.3; hz=.20
    def grips(m,K0,K1=None):
        for s in 'lr': g=S(s); m.hand(s,{k:(g*v[0],v[1],v[2]) for k,v in K0.items()},fingers={k:(0,.72,.70) for k in K0},palm={k:(0,-.55,.85) for k in K0},pole=(g*.55,-.35,.35),space='root'); m.grip(s,'grip:.55')
    F=60; m=Mo(F,True); hp=(0,H-.035-.545-1.43+.075,.0); m.pelvis({0:hp,30:(.012,hp[1]-.012,0)},pitch={0:-4,30:-6},roll={0:1.5,30:-1.5}); m.spine(flex=-2,side={0:-1.5,30:1.5}); m.head(pitch=-12); grips(m,{0:(.24,H-.035,hz)})
    for s in 'lr': g=S(s); m.foot(s,{0:(g*.10,hp[1]+.04,.02+(0 if s=='l' else -.05),0,48),30:(g*.10,hp[1]+.03,-.03+(0 if s=='l' else .04),0,50)})
    m.auto_heel={'l':False,'r':False}; m.life(.6); O.append(m.out('hang_idle','climb hang idle',height=H,note='ledge top edge at y=2.30, z=+0.20 in root space'))
    F=26; m=Mo(F); m.pelvis({0:(0,0,0),8:(0,-.20,-.03),13:(0,.06,.02),18:(0,hp[1]+.02,.01),F-1:hp},pitch={0:0,8:18,13:2,F-1:-4}); m.spine(flex={0:0,8:16,14:-6,F-1:-2}); m.head(pitch={0:-10,8:-34,14:-20,F-1:-12})
    for s in 'lr':
        g=S(s); n=neutral()[f'foot_{s}']; m.foot(s,{0:tuple(n),10:tuple(n[:4])+(12,0),13:(n[0],.06,n[2],0,50),F-1:(g*.10,hp[1]+.04,.02+(0 if s=='l' else -.05),0,48)}); m.hand(s,{0:'N',4:(g*.31,.92,-.14),7:(g*.36,1.02,.22),10:(g*.33,1.46,.42),13:(g*.26,1.93,.27),16:(g*.24,H-.02,hz-.01),F-1:(g*.24,H-.035,hz)},fingers={0:'N',8:(0,.1,.95),13:(0,.9,.4),16:(0,.72,.70),F-1:(0,.72,.70)},palm={8:(-g*.6,-.7,.2),13:(0,-.4,.9),16:(0,-.55,.85)},pole={0:(g*.14,-.05,-1),6:(g*.5,-.5,-.7),10:(g*.6,-.75,-.1),16:(g*.55,-.35,.35),F-1:(g*.55,-.35,.35)},space='root'); m.free[s]={0:0,4:.8,10:.7,14:0,F-1:0}; m.grip(s,{0:'relax',14:'flat',18:'grip:.55'})
    m.auto_heel={'l':False,'r':False}; O.append(m.out('hang_grab','climb hang start',next='hang_idle',height=H))
    F=56; m=Mo(F); P0=hp; m.pelvis({0:P0,6:(0,P0[1]-.03,-.02),18:(0,H-.895-.34,-.02),26:(0,H-.895+.02,.06),34:(0,H-.895+.34,.24),43:(0,H-.20,.44),F-1:(0,H,.56)},pitch={0:-4,8:0,20:12,28:34,38:40,46:20,F-1:0}); m.spine(flex={0:-2,16:10,28:22,38:24,F-1:0}); m.head(pitch={0:-12,14:-26,28:-26,42:-18,F-1:0}); n=neutral()
    for s in 'lr':
        g=S(s); w1=tuple(nwrist(s,'root')[0]+[0,H,.56]); m.hand(s,{0:(g*.24,H-.035,hz),20:(g*.24,H-.03,hz),25:(g*.26,H+.05,hz+.10),35:(g*.26,H+.055,hz+.12),45:(g*.32,H+.82,.52),F-1:w1},fingers={0:(0,.72,.70),20:(0,.6,.8),25:(g*.2,0,1),38:(g*.9,0,.3),F-1:'N'},palm={0:(0,-.55,.85),20:(0,-.6,.8),25:(0,-1,0),38:(0,-1,0)},pole={0:(g*.55,-.35,.35),20:(g*.75,-.6,-.1),28:(g*.6,.2,-.7),40:(g*.4,.2,-.9),F-1:(g*.14,-.08,-.99)},space='root'); m.free[s]={0:0,39:0,45:.8,F-1:0}; m.grip(s,{0:'grip:.55',22:'grip:.4',26:'flat',38:'flat',46:'relax'})
    y0=hp[1]; m.foot('l',{0:(.10,y0+.04,.02,0,48),12:(.11,y0+.44,.04,0,30),20:(.12,y0+.82,-.06,0,45),30:(.14,H-.42,-.02,0,50),38:(.14,H+.06,.26,0,20),42:(.14,H,.44,4,0),F-1:(n['foot_l'][0],H,n['foot_l'][2]+.56,n['foot_l'][3],0)}); m.foot('r',{0:(-.10,y0+.04,-.03,0,48),16:(-.11,y0+.58,-.04,0,45),30:(-.11,H-.52,-.14,0,55),37:(-.12,H-.16,-.08,0,54),42:(-.12,H+.12,.20,0,38),47:(-.12,H+.04,.40,-4,14),52:(-.12,H,n['foot_r'][2]+.56,-7,0),F-1:(n['foot_r'][0],H,n['foot_r'][2]+.56,n['foot_r'][3],0)})
    m.auto_heel={'l':False,'r':False}; m.extract({0:(0,0,0),20:(0,0,0),F-1:(0,.56,0)},{0:0,8:0,46:H,F-1:H}); O.append(m.out('climb_up','climb mantle',height=H))
    # ladder: rungs 0.30 m, 2 rungs per loop, ladder plane z=.36
    F=32; m=Mo(F,True); f=np.arange(F); vy=.60/F; m.pelvis({0:(.02,-.02,-.02),16:(-.02,-.02,-.02)},pitch=5,roll={0:3,16:-3},yaw={0:3,16:-3}); m.spine(flex=8,side={0:-3,16:3}); m.head(pitch=-16)
    for s in 'lr':
        g=S(s); ph=0 if s=='l' else .5
        def tr(u,duty,ya,za,out):
            y=np.where(u<duty,ya-.60*u,0); a=np.clip((u-duty)/(1-duty),0,1); e=a*a*(3-2*a); y=np.where(u<duty,y,ya-.60*duty+(.60*duty)*e); z=np.where(u<duty,za,za-out*np.sin(np.pi*a)); return y,z
        u=(f/F-ph)%1.; y,z=tr(u,.62,.60,.36-.02,.10); m.foot(s,(0,0,0,0,0)); m.ch[f'foot_{s}']=np.stack([np.full(F,g*.12),y-.10,z-.13,np.full(F,g*4.),np.where(u<.62,8,28*np.sin(np.pi*np.clip((u-.62)/.38,0,1))+8),0*f],1)
        u=(f/F-ph-.5)%1.; y,z=tr(u,.66,1.80,.36-.055,.09); m.hand(s,(0,0,0),fingers=(-g*.1,.35,.94),palm=(0,-.85,.5),pole=(g*.6,-.8,-.2),space='root'); m.ch[f'wr_{s}']=np.stack([np.full(F,g*.20),y-.03,z],1); m.grip(s,{0:'grip:.8'})
    m.auto_heel={'l':False,'r':False}; O.append(m.out('ladder_up','climb ladder',climb=round(.60/F*FPS,4),note='rungs every 0.30 m, rung plane z=+0.36; play backwards to descend'))
    # one-hand speed vault over 0.95 m
    F=30; H=.95; m=Mo(F); zc=1.15; m.pelvis({0:(0,-.05,0),6:(0,-.10,.42),11:(-.03,.16,.84),15:(-.12,.30,1.18),19:(-.12,.18,1.60),23:(-.02,-.08,2.00),F-1:(0,-.03,2.60)},pitch={0:8,6:18,13:30,19:14,24:16,F-1:8},roll={0:0,8:-6,14:-44,18:-36,23:0},yaw={0:0,14:-10,22:0}); m.spine(flex={0:8,8:18,14:20,22:14,F-1:6},side={0:0,14:-8,22:0}); m.head(pitch={0:-8,12:-22,F-1:-8},roll={0:0,14:30,18:24,23:0})
    m.foot('l',{0:(.11,0,-.05,0,0),4:(.11,0,.10,0,20),7:(.11,.12,.30,0,50),12:(-.10,.90,.72,0,40),16:(-.46,1.14,1.28,0,30),20:(-.20,.72,1.90,0,18),24:(.10,.0,2.24,0,-4),F-1:(.11,0,2.30,0,34)}); m.foot('r',{0:(-.11,.10,-.42,0,55),4:(-.11,.02,.32,0,-6),6:(-.11,0,.38,0,0),9:(-.11,.03,.42,0,46),14:(-.56,1.06,1.02,0,50),18:(-.56,1.10,1.52,0,40),23:(-.14,.42,1.88,0,40),F-1:(-.11,.02,2.86,0,-4)})
    m.hand('l',{0:(.26,1.04,.20),6:(.28,1.12,.90),9:(.27,H+.06,zc-.05),16:(.27,H+.06,zc-.05),20:(.40,1.24,1.50),F-1:(.30,1.02,2.40)},fingers={0:(0,-.6,.8),9:(-.3,-.05,.95),16:(-.3,-.05,.95),F-1:(0,-.7,.7)},palm={0:(-1,0,0),9:(0,-1,0),16:(0,-1,0),F-1:(-1,0,0)},space='root'); m.free['l']={0:.6,5:.4,8:0,16:0,21:.8,F-1:.6}; m.hand('r',{0:(-.28,-.22,-.10),8:(-.30,-.14,.34),14:(-.52,.08,.12),20:(-.50,.02,.10),F-1:(-.28,-.26,.26)}); m.grip('l',{0:'relax',8:'flat',16:'flat',21:'relax'}); m.auto_heel={'l':False,'r':False}
    m.extract({0:(0,0,0),F-1:(0,2.60,0)}); O.append(m.out('vault','climb vault step',speed=2.6/(F-1)*30,height=H,events={'plant':9},note='obstacle top y=0.95, centre z=+1.15')); return O
def swim():
    """water surface at y = 1.35 above the root for every swim clip"""
    O=[]; W=1.35
    F=48; m=Mo(F,True); f=np.arange(F)/F*2*np.pi; m.pelvis({0:(0,W-.895-.62,0),12:(0,W-.895-.60,0),24:(0,W-.895-.62,0),36:(0,W-.895-.60,0)},pitch=6); m.spine(flex=4,twist={0:4,24:-4}); m.head(pitch=-8)
    for s in 'lr':
        g=S(s); ph=f if s=='l' else f+np.pi; m.foot(s,(0,0,0)); m.fmode[s]='key'; m.ch[f'foot_{s}']=np.stack([g*(.20+.09*np.cos(ph)),W-1.51+.09*np.sin(ph),.0+.13*np.sin(ph+.8),np.full(F,g*25.),30+20*np.cos(ph),0*f],1); a=2*f+(0 if s=='l' else .4); m.hand(s,(0,0,0),fingers={0:(g*.5,.05,.85),12:(-g*.4,.0,.9),24:(g*.5,.05,.85),36:(-g*.4,0,.9)},palm={0:(-g*.4,-.9,0),12:(g*.4,-.9,0),24:(-g*.4,-.9,0),36:(g*.4,-.9,0)},space='chest'); m.ch[f'wr_{s}']=np.stack([g*(.38+.13*np.cos(a)),-.08+.025*np.sin(2*a),.30+.05*np.sin(a)],1); m.grip(s,'flat')
    m.auto_heel={'l':False,'r':False}; m.life(.5); O.append(m.out('swim_idle','water swim idle',water=W))
    # front crawl
    F=38; m=Mo(F,True); u=np.arange(F)/F; f=u*2*np.pi; roll=44*np.sin(f); m.pelvis(None); m.ch['pel']=np.stack([.01*np.sin(f),np.full(F,W-.13)+.008*np.cos(2*f),np.full(F,-.35)],1); m.ch['pelr']=np.stack([3*np.sin(f),np.full(F,84.),0*f],1)
    m.ch['spine1'][:,0]+=roll*.25; m.ch['spine2'][:,0]+=roll*.35; m.ch['spine3'][:,0]+=roll*.35; m.spine(flex=-9); br=np.clip(np.sin(f-.25),0,1)**2; m.head(pitch=-24); m.ch['head'][:,0]+=-roll*.62+52*br; m.ch['neck'][:,0]+=-roll*.22; m.ch['neck'][:,0]+=16*br
    def stroke(p):
        # chest axes: y toward head, z = down in the water (front of the body), x lateral
        K=np.array([[0,.20,.62,.10],[.14,.17,.58,.22],[.30,.16,.28,.44],[.44,.13,-.12,.42],[.56,.27,-.42,.12],[.66,.37,-.26,-.09],[.80,.43,.16,-.13],[.92,.31,.50,-.03],[1.,.20,.62,.10]]); return np.stack([PchipInterpolator(np.r_[K[:-1,0]-1,K[:,0],K[1:,0]+1],np.r_[K[:-1,i],K[:,i],K[1:,i]])(p) for i in(1,2,3)],1)
    for s in 'lr':
        g=S(s); p=(u+(.0 if s=='l' else .5))%1.; w=stroke(p); m.hand(s,(0,0,0),space='chest'); m.ch[f'wr_{s}']=np.stack([g*w[:,0],w[:,1],w[:,2]],1); rec=((p>.56)&(p<.95))[:,None]; m.apole[s]=False; m.ch[f'ep_{s}']=gaussian_filter1d(np.where(rec,[g*.75,.25,-.45],[g*.8,.35,-.15]),2,axis=0,mode='wrap'); m.grip(s,'flat'); m.clav[s]=1.2
        k=3*f+(0 if s=='l' else np.pi); m.foot(s,(0,0,0)); m.fsp[s]=1; m.ch[f'foot_{s}']=np.stack([np.full(F,g*.09),np.full(F,-.075),-.20+.12*np.sin(k),np.full(F,-g*6.),62-10*np.cos(k),0*f],1); m.kpole[s]=None
    m.auto_heel={'l':False,'r':False}; v=1.45; m.root[:,1]=np.arange(F)*v/FPS; O.append(m.out('swim_crawl','water swim loop fast',speed=v,rootEnd=[0,v*F/FPS,0],dir=[0,1],water=W))
    # breast stroke
    F=50; m=Mo(F,True); u=np.arange(F)/F; f=u*2*np.pi; lift=key({0:0,10:5,18:16,26:7,34:0},F,True)[:,0]; m.ch['pel']=np.stack([0*f,W-.20+.02*np.sin(f),np.full(F,-.35)],1); m.ch['pelr']=np.stack([0*f,80-lift*.5,0*f],1); m.spine(flex={0:-3,18:-15,30:-5}); m.head(pitch={0:-14,16:-38,28:-10,40:-4})
    for s in 'lr':
        g=S(s); m.hand(s,{0:(g*.10,.66,.10),10:(g*.46,.44,.20),17:(g*.34,.08,.34),22:(g*.10,.06,.34),32:(g*.08,.52,.18),42:(g*.09,.65,.10)},fingers={0:(0,1,.1),12:(g*.2,.55,.8),20:(-g*.5,.6,.5),32:(0,1,.1)},palm={0:(g*.6,-.2,.75),12:(-g*.2,-.8,.4),20:(-g*.3,-.2,.9),32:(0,-.3,1)},pole=(g*.85,.2,-.1)); m.grip(s,'flat'); m.fsp[s]=1; m.kpole[s]={0:(g*.3,0,1),16:(g*.3,0,1),24:(g*.95,.1,.5),32:(g*.95,.1,.5),40:(g*.4,0,1)}
        m.foot(s,{0:(g*.05,-.075,-.20,0,60),12:(g*.06,-.07,-.20,0,60),24:(g*.17,.36,-.26,g*40,10),29:(g*.36,.30,-.18,g*62,-8),35:(g*.30,.04,-.14,g*36,20),41:(g*.06,-.07,-.19,0,58)})
    m.auto_heel={'l':False,'r':False}; v=.95; m.root[:,1]=np.arange(F)*v/FPS; O.append(m.out('swim_breast','water swim loop slow',speed=v,rootEnd=[0,v*F/FPS,0],dir=[0,1],water=W)); return O
def build(): return jump()+climb()+swim()
