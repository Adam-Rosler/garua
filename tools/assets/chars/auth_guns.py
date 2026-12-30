"""Authored firearm clips (upper body over a shooting stance).  A gun transform is keyed (grip centre + yaw, pitch up, roll) and both hands follow it, so the hands never slip on the weapon."""
import numpy as np; from mo import *; from auth_action import S,both,feet,Z
GC=np.array([.080,.022,0.])
def rot(f): return qmul(ry(f[:,3]),qmul(rx(-f[:,4]),rz(f[:,5])))
def gun(m,G,L=None,free=None,w=None,pr=(-.45,-1,-.15),pl=(.45,-1,-.15),gl='grip:.8'):
    """G {f:(x,y,z,yaw,pitch,roll)} root space.  L {f:(px,py,pz,fingers3,palm3)} left grip centre + directions in gun space; free {f:(wrist,fingers,palm)} root space; w = weight of L"""
    F=m.F; g=m.k(G); q=rot(g); X=qrot(q,np.tile([0,0,1.],(F,1))); Y=qrot(q,np.tile([1.,0,0],(F,1))); m.space['r']='root'; m.ch['wr_r']=g[:,:3]-GC[0]*X-GC[1]*Y; m.ch['hq_r']=frame_q(X,Y); m.handfix['r']=True; m.ch['ep_r']=nz(m.k(pr)); m.apole['r']=False; m.relax['r']=9.; m.relax['l']=1.2; m.grip('r','grip:.85')      # the firing hand aims: it is never relaxed, only the elbow moves
    l=m.k(L); fx=nz(qrot(q,l[:,3:6])); pa=qrot(q,l[:,6:9]); hq=frame_q(fx,pa); pw=g[:,:3]+qrot(q,l[:,:3])-qrot(hq,np.tile(GC,(F,1)))
    if free is not None:
        k=m.k({f:tuple(v[0]) for f,v in free.items()}); fq=qkey({f:frame_q(np.array(v[1]),np.array(v[2])) for f,v in free.items()},F,m.loop); ww=np.clip(m.k(w)[:,0],0,1); pw=k*(1-ww[:,None])+pw*ww[:,None]; d=np.sum(hq*fq,1); hq=qslerp(np.where(d[:,None]<0,-fq,fq),hq,ww)
    m.space['l']='root'; m.ch['wr_l']=pw; m.ch['hq_l']=hq; m.handfix['l']=True; m.ch['ep_l']=nz(m.k(pl)); m.apole['l']=False; m.grip('l',gl); return m
SUP=(.030,-.020,.020,-.55,-.05,.83,-.83,0,-.55)          # pistol: support hand wraps the firing hand
FORE=(.012,.015,.345,-.30,.10,.95,-.30,.95,-.02)         # rifle: palm under the fore-end
def pis(m,p=0.):
    m.pelvis((0,-.035,-.015),yaw=-8,pitch=2); m.spine(flex=7-p*.42,twist=3); m.head(pitch=-3-p*.32,yaw=5); m.foot('l',(.17,0,.06,-2,0)); m.foot('r',(-.16,0,-.13,-22,0)); return m
def around(p,g,c=(0,1.40,.02)):
    """turn a gun pose about the shoulders by the aim pitch (deg up)"""
    c=np.array(c); a=np.radians(p); d=np.array(g[:3])-c; r=np.array([d[0],d[1]*np.cos(a)+d[2]*np.sin(a),d[2]*np.cos(a)-d[1]*np.sin(a)]); s=-np.sin(a*.42)*.42; return tuple(c+r+[0,0,-abs(np.sin(a))*.02])+(g[3],g[4]+p,g[5])
PA=(-.015,1.525,.560,0,0,0); PI=(-.02,1.03,.30,4,-52,0)
def pistol():
    O=[]
    for nm,p in(('pistol_aim',0),('pistol_aim_up',45),('pistol_aim_down',-45)):
        m=pis(Mo(60,True),p); gun(m,{0:around(p,PA)},{0:SUP}); m.life(.45); O.append(m.out(nm,'gun pistol aim combat'+('' if p else ' idle'),upperBody=True,aimPitch=p))
    m=pis(Mo(90,True)); m.head(pitch={0:4,45:5},yaw={0:-8,40:10}); gun(m,{0:PI,45:(PI[0],PI[1]+.006,PI[2],4,-51,0)},{0:SUP}); m.life(.8); O.append(m.out('pistol_idle','gun pistol idle combat',upperBody=True))
    F=12; m=pis(Mo(F)); g=np.array(PA); m.spine(flex={0:0,2:-2.2,11:0}); gun(m,{0:PA,1:tuple(g+[0,.004,-.012,0,1.5,0]),2:tuple(g+[0,.022,-.036,.5,9,0]),5:tuple(g+[0,.010,-.014,.2,3,0]),11:PA},{0:SUP}); O.append(m.out('pistol_fire','gun pistol fire combat',upperBody=True,events={'fire':1}))
    F=58; m=pis(Mo(F)); m.head(pitch={0:0,9:14,40:14,50:0}); B=(-.055,1.30,.33,12,22,-28); fr={0:((.2,1.1,.2),(-.2,-.6,.7),(-.7,-.2,-.3)),12:((.18,1.14,.24),(-.1,-.75,.6),(-.8,-.1,-.4)),19:((.235,.96,.02),(-.1,-.95,.1),(-.95,.1,0)),24:((.24,.95,.0),(-.1,-.95,.1),(-.95,.1,0)),33:((.02,1.14,.285),(-.25,.35,.85),(-.35,.9,-.1)),36:((-.005,1.18,.29),(-.25,.35,.85),(-.35,.9,-.1)),42:((.035,1.355,.32),(-.9,.05,.35),(-.1,-.95,0)),46:((.05,1.36,.255),(-.9,.05,.35),(-.1,-.95,0)),57:((.05,1.4,.4),(-.6,0,.8),(-.8,0,-.55))}
    gun(m,{0:PA,9:B,38:B,47:(-.05,1.34,.33,6,8,-10),57:PA},{0:SUP},fr,{0:1,5:1,12:0,47:0,55:1,57:1},gl={0:'grip:.8',12:'grip:.5',23:'grip:.35',26:'grip:.75',34:'grip:.7',38:'flat',41:'grip:.5',45:'grip:.7',55:'grip:.8'}); O.append(m.out('pistol_reload','gun pistol reload combat',upperBody=True,events={'mag_out':11,'mag_in':36,'slide':46}))
    nr=nwrist('r','root'); H=(-.205,.955,-.02,0,-82,0)
    def dr(F,K,W,ev,nm,hold,pw):
        m=pis(Mo(F)); m.head(pitch={0:0,F//2:5,F-1:0}); fl={0:((.17,1.16,.22),(-.55,-.15,.8),(-.7,-.6,-.2)),F-1:((.17,1.16,.22),(-.55,-.15,.8),(-.7,-.6,-.2))}; gun(m,K,{0:SUP},fl,W); n=np.clip(m.k(pw)[:,0],0,1)[:,None]; m.ch['wr_r']=m.ch['wr_r']*n+nr[0]*(1-n); q=np.tile(nr[1],(F,1)); d=np.sum(q*m.ch['hq_r'],1); m.ch['hq_r']=qslerp(np.where(d[:,None]<0,-q,q),m.ch['hq_r'],n[:,0]); nl=nwrist('l','root'); m.ch['wr_l']=m.ch['wr_l']*n+nl[0]*(1-n); q=np.tile(nl[1],(F,1)); d=np.sum(q*m.ch['hq_l'],1); m.ch['hq_l']=qslerp(np.where(d[:,None]<0,-q,q),m.ch['hq_l'],n[:,0]); return m.out(nm,'gun pistol combat',upperBody=True,events=ev,hold=hold)
    O.append(dr(24,{0:H,6:H,10:(-.20,1.12,.06,2,-50,0),15:(-.05,1.36,.28,2,-6,0),23:PA},{0:0,11:0,17:1,23:1},{'grab':6},'pistol_draw',True,{0:0,6:1,23:1})); O.append(dr(28,{0:PA,8:(-.05,1.34,.28,2,-10,0),14:(-.20,1.12,.06,2,-55,0),19:H,27:H},{0:1,5:1,11:0,27:0},{'release':19},'pistol_holster',False,{0:1,19:1,27:0})); return O
RA=(-.095,1.440,.235,0,0,0); RI=(-.16,1.155,.15,44,-24,0)
def rif(m,p=0.):
    m.pelvis((0,-.04,-.01),yaw=-24,pitch=3); m.spine(flex=9-p*.42,twist=-4,side=1); m.head(pitch=2-p*.30,yaw=27,roll=9); m.foot('l',(.15,0,.17,-6,0)); m.foot('r',(-.15,0,-.20,-44,0)); return m
def rifle():
    O=[]; P=dict(pr=(-.95,-.55,-.1),pl=(.35,-1,.05))
    for nm,p in(('rifle_aim',0),('rifle_aim_up',45),('rifle_aim_down',-45)):
        m=rif(Mo(60,True),p); q=around(p,RA,(-.05,1.40,-.02)); q=(q[0]-.03,q[1]-.055,q[2]+.055)+tuple(q[3:]) if p<0 else q; gun(m,{0:q},{0:((.012,.015,.27)+FORE[3:]) if p<0 else FORE},pr=(-1,.30,-.15) if p<0 else P['pr'],pl=P['pl']); m.life(.4); O.append(m.out(nm,'gun rifle aim combat'+('' if p else ' idle'),upperBody=True,aimPitch=p))
    m=Mo(90,True); m.head(yaw={0:-9,40:11}); feet(m,{0:(.03,0,.02,6,0)},{0:(-.03,0,0,-6,0)}); gun(m,{0:RI,45:(RI[0],RI[1]+.006,RI[2],44,-23,0)},{0:(.012,.015,.275)+FORE[3:]},pr=(-1,-.25,.0),pl=(.6,-.9,.0)); m.spine(twist=-6,flex=4); m.life(.8); O.append(m.out('rifle_idle','gun rifle idle combat',upperBody=True))
    F=10; m=rif(Mo(F)); g=np.array(RA); m.spine(flex={0:0,2:-1.6,9:0},twist={0:0,2:-1.5,9:0}); gun(m,{0:RA,1:tuple(g+[0,.002,-.014,0,.8,0]),2:tuple(g+[0,.006,-.024,.4,2.6,0]),9:RA},{0:FORE},**P); O.append(m.out('rifle_fire','gun rifle fire combat',upperBody=True,events={'fire':1}))
    F=70; m=rif(Mo(F)); m.head(pitch={0:0,9:12,46:12,60:0},roll={0:0,10:-8,60:0}); B=(-.11,1.30,.22,10,20,-24); mg=lambda dy,dz: ((-.065,1.235+dy,.300+dz),(-.30,.62,.70),(-.75,.35,-.3)); fr={0:mg(0,0),11:mg(0,0),15:mg(-.11,-.02),24:((.235,.98,.03),(-.1,-.95,.1),(-.95,.1,0)),29:((.24,.97,.02),(-.1,-.95,.1),(-.95,.1,0)),39:mg(-.10,0),43:mg(0,0),51:((-.045,1.40,.20),(-.85,.10,.45),(-.2,-.9,-.1)),55:((-.035,1.40,.10),(-.85,.10,.45),(-.2,-.9,-.1)),69:mg(.1,.1)}
    gun(m,{0:RA,10:B,46:B,56:(-.10,1.36,.225,4,6,-8),69:RA},{0:FORE},fr,{0:1,4:1,10:0,57:0,67:1,69:1},gl={0:'grip:.7',10:'grip:.6',27:'grip:.35',30:'grip:.75',44:'grip:.7',49:'flat',52:'grip:.6',62:'grip:.7'},**P); O.append(m.out('rifle_reload','gun rifle reload combat',upperBody=True,events={'mag_out':13,'mag_in':43,'bolt':55}))
    # the rifle hangs muzzle down behind the right hip: the hand takes the grip there and swings it up in front
    F=30; bk=((-.31,1.00,-.13),(-.05,-.97,-.12),(.93,-.02,.30)); md=((-.29,1.02,.10),(.05,-.60,.80),(.93,.05,.02)); nr=nwrist('r','root'); nl=nwrist('l','root')
    def sw(rev,nm,ev):
        m=Mo(F); t=lambda f: F-1-f if rev else f; m.pelvis({t(0):(0,0,0),t(10):(0,-.01,0),t(29):(0,-.04,-.01)},yaw={t(0):0,t(10):-6,t(29):-24},pitch={t(0):0,t(29):3}); m.spine(flex={t(0):0,t(9):-3,t(29):9},twist={t(0):0,t(9):-8,t(29):-4}); m.head(yaw={t(0):0,t(9):10,t(29):27},roll={t(0):0,t(29):9},pitch={t(0):0,t(9):6,t(29):2}); m.foot('l',{t(0):tuple(neutral()['foot_l'][:5]),t(14):(.14,.03,.06,-5,6),t(20):(.15,0,.17,-6,0),t(29):(.15,0,.17,-6,0)}); m.foot('r',{t(0):tuple(neutral()['foot_r'][:5]),t(5):tuple(neutral()['foot_r'][:5]),t(9):(-.13,.03,-.12,-26,8),t(13):(-.15,0,-.20,-44,0),t(29):(-.15,0,-.20,-44,0)})
        gun(m,{0:(-.22,1.08,.16,14,-34,0),t(16):(-.22,1.08,.16,14,-34,0),t(20):(-.15,1.24,.21,14,-12,-4),F-1:RA} if not rev else {0:RA,t(20):(-.15,1.24,.21,14,-12,-4),t(16):(-.22,1.08,.16,14,-34,0),F-1:(-.22,1.08,.16,14,-34,0)},{0:FORE},pr=(-.95,-.55,-.1),pl=(.35,-1,.05)); a=np.clip(m.k({t(0):0,t(12):0,t(18):1,t(29):1})[:,0],0,1)[:,None]
        for s,n0,P0 in(('r',nr,{t(0):None,t(8):bk,t(10):bk,t(14):md,t(29):md}),('l',nl,{t(0):None,t(13):((.12,1.06,.32),(-.4,-.1,.9),(-.5,.8,0)),t(29):((.12,1.06,.32),(-.4,-.1,.9),(-.5,.8,0))})):
            pos=m.k({f:(tuple(n0[0]) if v is None else v[0]) for f,v in P0.items()}); q=qkey({f:(n0[1] if v is None else frame_q(np.array(v[1]),np.array(v[2]))) for f,v in P0.items()},F); d=np.sum(q*m.ch[f'hq_{s}'],1); m.ch[f'hq_{s}']=qslerp(np.where(d[:,None]<0,-q,q),m.ch[f'hq_{s}'],a[:,0]); m.ch[f'wr_{s}']=pos*(1-a)+m.ch[f'wr_{s}']*a
        return m.out(nm,'gun rifle combat',events=ev,hold=not rev)
    O+=[sw(False,'rifle_draw',{'grab':9}),sw(True,'rifle_holster',{'release':20})]; return O
def build(): return pistol()+rifle()
