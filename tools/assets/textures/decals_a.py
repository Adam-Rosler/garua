"""Decals part A: weathering, cracks, asphalt, liquids, impacts, litter, ironwork, road paint."""
from dkit import *
import mats_ground as G
from mats_wall import grey
def cut(i,box,res='2K'):
    """crop of an ambientCG cut-out, resampled to the canvas: box = u0,v0,u1,v1. returns alb(linear), opacity, sx, sy, rough"""
    f=acg_fetch(i,res); USED[('acg',i)]=1; a=s2l(imread(f['diff'])); o=imread(f['op'],True) if 'op' in f else np.ones(a.shape[:2],F); n=imread(f['nor'])*2-1; H,Wd=o.shape; u=(np.arange(N)+.5)/N; X=(box[0]+u*(box[2]-box[0]))*Wd-.5; Y=(box[1]+u*(box[3]-box[1]))*H-.5; X,Y=np.meshgrid(X.astype(F),Y.astype(F)); k=max((box[2]-box[0])*Wd,(box[3]-box[1])*H)/N; pre=lambda x: cv2.GaussianBlur(x,(0,0),.45*k) if k>1.3 else x; g=lambda x: cv2.remap(pre(x),X,Y,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP); al=g(a*o[...,None]); op=g(o); al=al/np.maximum(op,.02)[...,None]; mean=(a*o[...,None]).sum((0,1))/o.sum(); al=mix(np.broadcast_to(mean,al.shape),al,smooth(.02,.25,op)); z=np.sqrt(np.clip(1-n[...,0]**2-n[...,1]**2,.05,1)); return al.astype(F),op,g(-n[...,0]/z),g(n[...,1]/z),g(imread(f['rough'],True)) if 'rough' in f else np.full((N,N),.8,F),(g(imread(f['disp'],True)) if 'disp' in f else np.zeros((N,N),F)),(g(imread(f['metal'],True)) if 'metal' in f else np.zeros((N,N),F)),(g(imread(f['ao'],True)) if 'ao' in f else np.ones((N,N),F))
# ---------------------------------------------------------------- run-off
def leak(c,src,box,col,seed,k=1.25,dark=1.):
    al,o,sx,sy,r,h,_,_=cut(src,box); Y=lum(al); e=c.edge(.10*c.w,seed,1,1,0,1); s=np.clip(.75+.35*c.n(seed+3,1.6,.5,.02,1,9),.1,1.6); a=np.clip(o*k*s*e,0,1); top=smooth(0,.02*c.h,c.y+.004); A=np.array(col,F)*(1+.25*c.n(seed+5,1.5,.2,.01,1,4))[...,None]; return D(c,np.clip(A,.02,1),a*top,0,.90)
@dec('leak_streak_a',(1.2,1.5),'multiply','wall',open='t',kind='leak',rot='none',desc='run-off curtain under a ledge or parapet; top edge = drip line')
def _(): c=C(1.2,1.5); return leak(c,'Leaking001',(.02,.0,.48,.98),(.27,.245,.215),1)
@dec('leak_streak_b',(1.0,2.0),'multiply','wall',open='t',kind='leak',rot='none',desc='long sparse soot streaks under a window sill')
def _(): c=C(1.0,2.0); return leak(c,'Leaking003',(.33,.02,.66,.98),(.30,.275,.24),11,1.1)
def runs(c,seed,srcs,k,col,core=None):
    """individual vertical runs: srcs = list of (x0,width,length,strength)"""
    a=np.zeros((N,N),F); n1=c.n(seed,1.6,.25,.006,1,10); n2=c.n(seed+1,1.8,.6,.03,1,3)
    for x0,w,l,s in srcs:
        cx=x0+.012*np.sin(c.y*7+x0*40)+.10*w*n2; t=np.clip(c.y/l,0,1.4); ww=w*(.35+.85*np.sqrt(np.clip(t,0,1)))*np.clip(1+.25*n1,.25,2); a=np.maximum(a,np.exp(-(np.abs(c.x-cx)/ww)**2.2)*(1-smooth(.35,1.05,t+.10*n1))*s*(.65+.35*n1.clip(-1,1.4)))
    return np.clip(a*k,0,1)
@dec('leak_streak_c',(.4,1.8),'multiply','wall',open='t',kind='leak',rot='none',desc='single dark run from a pipe, scupper or air-conditioner')
def _():
    c=C(.4,1.8); al,o,*_=cut('Leaking010C',(.36,.075,.64,.97)); a=np.maximum(o*.95,runs(c,21,[(.2,.034,1.7,.70),(.165,.014,1.1,.55),(.235,.010,.8,.5),(.19,.008,1.5,.8)],1,0)*.9); a=np.clip(a*(.70+.34*c.n(24,1.4,.35,.004,1,14)).clip(.12,1.1),0,1)*smooth(0,.05,c.y+.012*c.n(26,1.2,.05,.004,1,.2)); return D(c,np.array([.22,.20,.175],F)*(1+.2*c.n(25,1.4,.2,.01,1,6))[...,None].clip(.6,1.5),a*c.edge(.05,23,1,1,0,1),0,.88)
@dec('leak_streak_d',(2.4,1.2),'multiply','wall',open='t',tile='u',kind='leak',rot='none',desc='continuous grime band under a roof slab; tiles along u')
def _():
    c=C(2.4,1.2); al,o,*_=cut('Leaking004',(0,0,1,1)); a=np.clip(o*1.1*(.8+.3*c.n(31,1.7,.8,.02,1,8)),0,1)*smooth(1.18,.95,c.y); return D(c,np.array([.29,.265,.23],F)*(1+.2*c.n(33,1.4,.2,.01,1,5))[...,None].clip(.6,1.5),a,0,.90)
RUST=np.array([.34,.135,.045],F)
def rustcol(c,seed,a): n=c.n(seed,1.4,.12,.006); return mix(np.array([.52,.285,.10],F)*np.ones((N,N,3),F),np.array([.235,.092,.026],F)*np.ones((N,N,3),F),np.clip(a*1.1+.18*n,0,1))
@dec('rust_streak_a',(.25,1.2),'alpha','wall',open='t',kind='rust',rot='none',wN=.0,desc='rust run from one bolt or bracket')
def _(): c=C(.25,1.2); a=runs(c,41,[(.125,.022,1.05,1.0),(.115,.010,.75,.8)],1.0,0); b=np.exp(-(np.hypot(c.x-.125,(c.y-.03)*.8)/.022)**2)*.9; a=np.clip(np.maximum(a*smooth(.0,.03,c.y),b),0,1); return D(c,rustcol(c,43,a),a*.86*c.edge(.03,44,1,1,0,1),0,.9)
@dec('rust_streak_b',(1.5,1.2),'alpha','wall',open='t',kind='rust',rot='none',wN=.0,desc='row of rust runs under a railing')
def _():
    c=C(1.5,1.2); rng=np.random.default_rng(51); xs=np.linspace(.12,1.38,9)+rng.normal(0,.012,9); a=runs(c,52,[(x,rng.uniform(.012,.028),rng.uniform(.35,1.1),rng.uniform(.45,1)) for x in xs],1.0,0); 
    for x in xs: a=np.maximum(a,np.exp(-(np.hypot(c.x-x,(c.y-.015)*.8)/.014)**2)*.8)
    a=np.clip(a,0,1)*smooth(0,.012,c.y+.004); return D(c,rustcol(c,53,a),a*.84*c.edge(.04,54,1,1,0,1),0,.9)
@dec('rust_streak_c',(.6,1.4),'alpha','wall',kind='rust',rot='none',wN=.2,desc='broad rust bloom below corroded rebar or a vent grille')
def _():
    # many thin runs of all lengths under one soaked patch: most dry up within a hand's breadth, a few go far down
    c=C(.6,1.4); rng=np.random.default_rng(61); keep=np.ones((N,N),F); q=(.80+.30*c.n(63,1.5,.30,.006,1,9)).clip(.15,1.25)
    for k in range(30): x=.30+.19*math.tanh(rng.normal(0,.75)); l=(.20+1.05*rng.beta(1.2,2.2))*(1-1.6*abs(x-.30)); keep*=1-.70*runs(c,610+2*k,[(x,math.exp(rng.uniform(math.log(.005),math.log(.024))),l,rng.uniform(.35,1.))],1.,0)
    soak=np.exp(-(c.y/(.17+.05*c.n(62,1.8,.25,.03)).clip(.06,.4))**1.6)*smooth(.26,.12,np.abs(c.x-.30)+.035*c.n(66,1.8,.2,.01)); a=np.clip((1-keep*(1-.80*soak))*q,0,1)*smooth(0,.035,c.y+.010*c.n(67,1.4,.10,.006)); return D(c,rustcol(c,64,a),a*.88*c.edge(.05,65,1,1,0,1),0,.92)
# ---------------------------------------------------------------- stains
def blob(c,seed,cx,cy,rx,ry,amp=.28,lmax=.6,lmin=.02,beta=2.2): return np.hypot((c.X-cx)/rx,(c.Y-cy)/ry)+amp*c.n(seed,beta,lmax,lmin)
@dec('stain_a',(1.4,1.1),'multiply','any',desc='dried damp patch with tide rings')
def _():
    c=C(1.4,1.1); d=blob(c,71,0,0,.50,.37,.24,.55,.03,3.3)+.014*c.n(72,1.3,.05,.006); a=.20*smooth(1.0,.90,d)*(.9+.25*c.n(73,1.7,.3,.01))
    for r,k,w,sd in((1.0,.62,.055,0),(.84,.34,.06,75),(.66,.30,.05,76),(.46,.20,.05,77)): q=d+(.05*c.n(sd,2.8,.4,.05) if sd else 0); a=np.maximum(a,(k*np.exp(-np.clip(r-q,0,None)/w)*smooth(r+.010,r-.006,q)*np.clip(.75+.35*c.n(78+int(r*50),1.8,.4,.03),.1,1.2)))
    return D(c,np.array([.50,.385,.235],F),np.clip(a,0,1)*c.edge(.08,74),0,.88)
@dec('stain_b',(.9,1.6),'multiply','wall',open='b',rot='none',desc='greasy soot above a kitchen vent; v=1 is the vent')
def _(): c=C(.9,1.6); t=1-c.y/c.h; w=.10+.24*(1-t)**.0*np.sqrt(np.clip(t,0,1))+.05; a=np.exp(-(np.abs(c.X+.03*np.sin(t*5))/w)**2.4)*(1-smooth(.25,1.02,t+.09*c.n(81,2.,.7,.04)))*(.80+.09*c.n(82,1.7,.3,.01,1,3)); return D(c,np.array([.15,.13,.112],F),np.clip(a,0,1)*.95*c.edge(.06,83,1,1,1,0),0,.72)
@dec('stain_c',(2.0,.9),'alpha','wall',open='b',tile='u',rot='none',wN=.35,desc='rising damp and salt bloom from the ground; v=1 is the ground line, tiles along u')
def _():
    c=C(2.0,.9); t=1-c.y/c.h; f=t+.15*c.n(91,2.7,.9,.05)+.018*c.n(92,1.3,.05,.006); wet=smooth(.60,.40,f); line=np.exp(-((f-.575)/.030)**2); g=c.n(94,.9,.03,.004); salt=np.clip(line*(.85+.45*g)+wet*np.clip(c.n(93,1.8,.25,.01)-.55,0,1.4)*(.55+.5*g)*.8,0,1); al=over(np.array([.150,.118,.082],F)*np.exp(.14*c.n(95,1.6,.2,.01))[...,None],(.68,.655,.60),salt); a=np.clip(wet*(.34+.30*smooth(.45,.05,f))*(.9+.18*c.n(96,1.7,.3,.02))*(1-salt)+salt*.86,0,.95)*(1-smooth(.80,.98,t)); return D(c,al,a,salt*(.0010+.0005*g),.93-.10*wet*(1-salt))
@dec('stain_d',(1.6,1.6),'multiply','ground',desc='mixed old drink, dirt and shoe stains on paving')
def _():
    c=C(1.6,1.6); rng=np.random.default_rng(101); a=np.zeros((N,N),F)
    for k in range(9):
        x,y=rng.uniform(-.5,.5,2); r=math.exp(rng.uniform(math.log(.03),math.log(.24))); d=np.hypot((c.X-x)/r,(c.Y-y)/(r*rng.uniform(.6,1.1)))+.20*c.n(103+k,2.9,r*2.2,r*.08); s=rng.uniform(.25,.75); a=np.maximum(a,s*(.62*smooth(1.0,.85,d)+.50*np.exp(-((d-.95)/.045)**2)))
    a=np.maximum(a,.42*np.clip(c.n(115,1.8,.8,.02)-.3,0,1.6)); return D(c,np.array([.235,.20,.165],F),np.clip(a*1.25,0,1)*c.edge(.18,116),0,.75)
# ---------------------------------------------------------------- cracks
def net(c,starts,seed,step=.010,wander=.30,branch=.05,bl=(.3,.8)):
    """non-periodic random-walk crack network. starts: (x,y,angle,length,width m). returns distance field per width class -> depth 0..1 mask and lip mask"""
    rng=np.random.default_rng(seed); segs=[]; todo=[(*s,) for s in starts]
    while todo:
        x,y,a,l,w=todo.pop(); d=0; a0=a; P=[(x,y)]; Wd=[w]
        while d<l:
            a=a0+.75*(a-a0)+rng.normal(0,wander); x+=math.cos(a)*step; y+=math.sin(a)*step; d+=step; P.append((x,y)); Wd.append(w*max(.12,1-.85*(d/l)**1.5))
            if rng.random()<branch and l-d>.1: todo.append((x,y,a+rng.choice([-1,1])*rng.uniform(.5,1.4),(l-d)*rng.uniform(*bl),Wd[-1]*rng.uniform(.45,.8)))
        segs.append((np.array(P),np.array(Wd)))
    jx,jy=c.n(seed+1,1.4,.05,.004)*.0018,c.n(seed+2,1.4,.05,.004)*.0018; core=np.zeros((N,N),F); lip=np.zeros((N,N),F); qs=np.unique(np.round(np.geomspace(min(s[1].min() for s in segs)+1e-5,max(s[1].max() for s in segs),7),5))
    for i,q in enumerate(qs):
        lo=qs[i-1] if i else 0; L=[]
        for P,Wd in segs:
            m_=(Wd>lo)&(Wd<=q+1e-9); idx=np.where(m_)[0]
            for g in np.split(idx,np.where(np.diff(idx)>1)[0]+1):
                if len(g): L.append(P[max(g[0]-1,0):g[-1]+2])
        if not L: continue
        d=c.lines([p for p in L if len(p)>1]); d=cv2.remap(d,((c.x+jx)/c.px-.5).astype(F),((c.y+jy)/c.py-.5).astype(F),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); hw=q*.5*(1+.35*c.n(seed+7+i,1.4,.06,.006)); aa=max(c.px,c.py)*.8; core=np.maximum(core,smooth(hw+aa,hw-aa*.6,d)*min(1.,q/aa*.9)); lip=np.maximum(lip,np.exp(-(d/(hw*2.2+.004))**2))
    return core,lip
def chipcone(x,y,R,k,seed,jit=.28):
    """broken cone: k flat chips around the centre. returns (0 centre .. 1 rim, chip number)"""
    rng=np.random.default_rng(seed); an=(np.arange(k)+rng.uniform(-.33,.33,k))/k*2*math.pi; q=np.stack([(x*math.cos(a)+y*math.sin(a))/(R*(1+u)) for a,u in zip(an,rng.uniform(-jit,jit,k))]); return q.max(0),q.argmax(0)
def crackdec(c,core,lip,seed,depth=.004,dark=(.030,.026,.022),liptone=(.33,.305,.27),la=.16,edge=.05,spall=None,ground=False):
    n=np.clip(.5+.6*c.n(seed,1.3,.05,.005),0,1); al=over(np.array(liptone,F)*np.ones((N,N,3),F),dark,core); a=np.clip(core*.96+(1-core)*lip*la*n,0,1); h=-core*depth-lip*depth*.12; r=np.full((N,N),.93,F); e=c.edge(edge,seed+1)
    if spall is not None: s,sa,sh=spall; al=over(sa,dark,core); a=np.maximum(a,s); h=h+sh; al=al
    return D(c,al,a*e,h*e,r,0,1-.5*core)
@dec('crack_a',(1.6,1.6),'alpha','wall',kind='crack',desc='settlement crack running diagonally through render')
def _(): c=C(1.6,1.6); return crackdec(c,*net(c,[(.10,1.46,-.80,2.0,.0052),(.72,.80,.35,.7,.0022)],121,wander=.26,branch=.035),122)
@dec('crack_b',(1.2,1.2),'alpha','wall',kind='crack',desc='star of hairline cracks with a fallen flake of plaster')
def _():
    c=C(1.2,1.2); rng=np.random.default_rng(131); co,l=net(c,[(.6,.6,k*math.pi*2/6+rng.normal(0,.25),rng.uniform(.35,.62),.0036) for k in range(6)],132,wander=.30,branch=.05); jx,jy=[c.n(q,2.,.09,.006)*.0045 for q in(133,136)]; x,y=c.X+jx,c.Y+jy
    m=np.minimum.reduce([chipcone(x*.80,y*1.05,.112,8,137,.30)[0],chipcone(x-.085,y+.045,.062,6,138,.30)[0]*.62+.38,chipcone(x+.095,y-.050,.050,6,139,.30)[0]*.55+.45]); sd=(1-m)*.105      # about metres inside the broken outline
    for q in range(6): a,r=rng.uniform(0,6.28),rng.uniform(.15,.21); sd=np.maximum(sd,(1-chipcone(x-r*math.cos(a)*1.15,y-r*math.sin(a)*.85,rng.uniform(.006,.015),5,470+q,.35)[0])*.010)
    s=smooth(-.0006,.0009,sd); bevel=smooth(-.0004,.0085,sd); base=c.scan(grey(ph('rough_concrete'),(.31,.285,.25),.4,.9,.95,cut=.3),134); cut_=s*(1-smooth(.0030,.0090,sd+.0016*c.n(140,1.5,.02,.002))); h=-.0052*bevel*s+base.h*.5*s
    al=over(base.alb,(.43,.385,.32),cut_*.6)*(1-.30*np.exp(-((sd-.0095)/.0035)**2)*s)[...,None]; return crackdec(c,co*(1-s*.55),l,135,spall=(s,al,h))
@dec('crack_c',(1.0,1.8),'alpha','wall',kind='crack',rot='none',desc='crack climbing from an opening corner; v=1 end is widest')
def _(): c=C(1.0,1.8); return crackdec(c,*net(c,[(.16,1.74,-1.15,1.95,.0070)],141,wander=.34,branch=.05),142,.006)
@dec('crack_d',(1.5,1.5),'alpha','any',kind='crack',desc='map cracking in old concrete or render')
def _():
    c=C(1.5,1.5); d1,d2,i,_=voronoi(N,11,151,.5); w=c.n(152,2.8,.30,.05)*.016+c.n(156,1.8,.04,.008)*.0012; e=cv2.remap(((d2-d1)*1.5).astype(F),((c.x+w)/c.px-.5).astype(F),((c.y+np.roll(w,300,0))/c.py-.5).astype(F),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); e=e/np.maximum(c.blur(np.hypot(*c.grad(e)),.004),.45); f=smooth(.78,.42,np.hypot(c.X,c.Y)/.75+.22*c.n(153,2.,.8,.05)); hw=.0021*f*np.clip(1+.55*c.n(154,1.5,.2,.01),.15,2.2); co=smooth(hw+c.px*1.0,hw-c.px*.6,e)*np.clip(f*2.2,0,1); l=np.exp(-(e/.011)**2)*f; return crackdec(c,co,l,155,.004,edge=.1,la=.35)
# ---------------------------------------------------------------- asphalt repairs
def tarline(c,sd,seed,w=.012):
    """poured sealant along a cut: hand-guided, uneven, worn away over long stretches"""
    ww=w*np.clip(1+.42*c.n(seed,1.7,.45,.015),.2,2.0); return smooth(ww+.003,ww-.002,np.abs(sd+w*.35*c.n(seed+11,2.2,.9,.10)))*(.12+.88*smooth(-.75,.35,c.n(seed+12,2.0,1.0,.05)))
def patchdec(c,sd,L,seed,rise=.004,seam=.010,seamk=1.):
    t=smooth(.003,-.003,sd); q=c.scan(L,seed); tar_=tarline(c,sd,seed+1,seam)*seamk*.92 if seam else np.zeros((N,N),F); chip=np.clip(c.n(seed+15,1.1,.10,.008)-1.1,0,1.5)*.007; cut=smooth(.0050,.0012,np.abs(sd)-chip)*(.45+.55*smooth(-.8,.5,c.n(seed+16,2.,.7,.05)))*(1-.7*tar_) if seam else tar_; al=over(q.alb,np.array([.022,.0215,.021],F)*np.ones((N,N,3),F)*np.exp(.18*c.n(seed+2,1.4,.1,.004))[...,None],tar_); al=over(al,(.034,.031,.027),cut*.62); h=(q.h-c.blur(q.h,.05)+rise+.0015*c.n(seed+3,2.,1.,.1))*t+tar_*.0015-cut*.0035; gx,gy=c.grad((rise+.0015*c.n(seed+3,2.,1.,.1))*t+tar_*.0015-cut*.0035); L_=D(c,al,np.maximum(np.maximum(t,tar_),cut*.75),h,mix(q.rough,np.full((N,N),.50,F),tar_),0,q.ao); L_.sx=q.sx*(1-tar_)*t+gx; L_.sy=q.sy*(1-tar_)*t+gy; return L_
def boxsd(c,w,h,r=.03,ang=0,cx=0,cy=0): ca,sa=math.cos(ang),math.sin(ang); x=ca*(c.X-cx)+sa*(c.Y-cy); y=-sa*(c.X-cx)+ca*(c.Y-cy); qx=np.abs(x)-(w/2-r); qy=np.abs(y)-(h/2-r); return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
@dec('asphalt_patch_a',(1.6,1.2),'alpha','ground',desc='square-cut patch, newer darker asphalt, tar-sealed edge')
def _(): c=C(1.6,1.2); return patchdec(c,boxsd(c,1.44,1.04,.012,.01)+.0024*c.n(161,2.4,.9,.02),G.asph(ph('asphalt_pit_lane'),3.,(.090,.089,.086),162,.35,.9,.84),163,.004,.009)
@dec('asphalt_patch_b',(1.2,3.2),'alpha','ground',desc='utility trench reinstatement, tar band both sides; long axis v')
def _(): c=C(1.2,3.2); L=G.asph(ph('asphalt_01'),3.0,(.128,.127,.121),171,.4,.9,.87); return patchdec(c,boxsd(c,.86,3.04,.012,.006)+.0040*c.n(172,2.4,1.6,.03),L,173,.005,.013)
@dec('asphalt_patch_c',(1.1,1.1),'alpha','ground',desc='shovelled pothole fill, irregular, crumbling rim with loose stones')
def _():
    c=C(1.1,1.1); d=(blob(c,181,0,0,.35,.32,.15,.6,.09)-1)*.34; p=spaced(105,186,.46,.5); e,i=cells_true(N,p); rng=np.random.default_rng(187); dc=d[(p[:,1]*N).astype(int)%N,(p[:,0]*N).astype(int)%N]
    keep=dc<rng.exponential(.017,len(p))-.014; g=np.where(dc<-.020,-1.,rng.uniform(.0002,.0022,len(p))); m=keep[i]*smooth(-.0005,.0009,e*1.1-g[i].astype(F))   # the rim breaks up into single stones, ever sparser
    r=patchdec(c,d-.09,G.asph(ph('asphalt_pit_lane'),2.4,(.092,.091,.087),182,.35,.9,.84),183,.010,0); tone_=np.exp(rng.normal(0,.13,len(p))*smooth(-.05,.0,dc))[i].astype(F); r.alb=r.alb*tone_[...,None]; gx,gy=c.grad(c.blur(m,.0016)*.0035+c.blur(m,.012)*.005); r.sx=r.sx+gx; r.sy=r.sy+gy
    fines=.34*smooth(.050,-.005,d)*np.clip(.55+.5*c.n(188,1.4,.06,.004),0,1); r.h=r.h*np.maximum(m,.1); r.op=np.maximum(m,fines).astype(F)*c.edge(.05,185); return r
@dec('asphalt_crack_a',(.5,3.0),'alpha','ground',desc='longitudinal crack with ravelled edge; long axis v')
def _(): c=C(.5,3.0); co,l=net(c,[(.25,-.02,math.pi/2,3.1,.012),(.22,1.2,1.9,.9,.006)],191,wander=.22,branch=.03,bl=(.1,.3)); return crackdec(c,co,l,192,.010,(.034,.030,.026),(.275,.270,.255),.45,.05)
@dec('asphalt_crack_b',(1.7,1.7),'alpha','ground',desc='alligator-cracked wheel-track patch')
def _():
    c=C(1.7,1.7); A=acg('Asphalt021',1.7); flatten(A,.3,.9); calib(A,(.205,.204,.194),1.05,.5); q=c.scan(A,201); f=smooth(.98,.50,np.hypot(c.X/.74,c.Y/.70)+.17*c.n(202,2.,.8,.04))*c.edge(.12,203); lo=q.h-c.blur(q.h,.03); v=smooth(-.0003,-.0022,lo); L=D(c,q.alb*(1-.55*v)[...,None],np.clip(f*(.55+.75*v),0,1)*f**.3,lo*1.6*f,q.rough,0,q.ao); L.sx=q.sx*1.3; L.sy=q.sy*1.3; return L
@dec('asphalt_crack_c',(3.0,.7),'alpha','ground',desc='tar-banded (poured sealant) transverse crack; long axis u')
def _():
    c=C(3.0,.7); t=np.linspace(0,1,140); y=.35+.10*np.sin(t*5+.6)+.045*np.sin(t*17)+.018*np.sin(t*41+1); L=[np.stack([t*3.0,y],1)]; t2=np.linspace(0,1,50); L.append(np.stack([1.1+t2*.9,.35+.10*np.sin((1.1+t2*.9)/3*5+.6)+t2*.22],1)); d=c.lines(L); w=.021*np.clip(1+.36*c.n(211,2.0,.8,.06),.45,1.8); a=smooth(w+.0035,w-.0035,d+.0020*c.n(212,1.8,.12,.02));   # poured by hand: broad here, thin there, but with a smooth melted edge
    return D(c,np.array([.021,.0205,.020],F)*np.exp(.22*c.n(213,1.4,.2,.006))[...,None],a*c.edge(.05,214,1,1,0,0)*.97,a*.0028,np.clip(.42+.10*c.n(215,1.6,.2,.01),.2,.8))
# ---------------------------------------------------------------- liquids
def drops(c,seed,n,ctr,spread,r,elong=0.,ang=0.):
    rng=np.random.default_rng(seed); f=np.full((N,N),9.,F)
    for _ in range(n):
        x,y=ctr[0]+rng.normal(0,spread[0]),ctr[1]+rng.normal(0,spread[1]); q=math.exp(rng.uniform(math.log(r[0]),math.log(r[1]))); a=ang+rng.normal(0,.25) if elong else 0; e=1+elong*rng.random(); ca,sa=math.cos(a),math.sin(a); m=int(q*3.2*e/min(c.px,c.py))+3; ix,iy=int(x/c.px),int(y/c.py); x0,x1,y0,y1=max(ix-m,0),min(ix+m,N),max(iy-m,0),min(iy+m,N)
        if x0>=x1 or y0>=y1: continue
        s=np.s_[y0:y1,x0:x1]; dx,dy=c.x[s]-x,c.y[s]-y; f[s]=np.minimum(f[s],np.hypot((ca*dx+sa*dy)/e,(-sa*dx+ca*dy))/q)
    return f
def oil(c,core,seed,strength=.95):
    a=np.clip(core,0,1); return D(c,mix(np.array([.36,.33,.29],F)*np.ones((N,N,3),F),np.array([.13,.12,.11],F)*np.ones((N,N,3),F),smooth(.3,.95,a)),a*strength,0,np.clip(.62-.36*smooth(.45,1.,a)+.05*c.n(seed,1.5,.1,.01),.15,1))
@dec('oil_a',(1.0,1.0),'multiply','ground',wN=0.,desc='engine-drip stain of a parking bay')
def _(): c=C(1.,1.); d=blob(c,221,0,0,.20,.17,.22,.3,.015); a=np.maximum(smooth(1.5,.35,d)*.95,smooth(1.12,.75,drops(c,222,46,(.5,.5),(.15,.14),(.003,.022))+.12*c.n(223,1.4,.03,.004))*.8); return oil(c,a*c.edge(.1,224),225)
@dec('oil_b',(.7,2.6),'multiply','ground',wN=0.,desc='trail of oil drips along the travel direction (v)')
def _():
    c=C(.7,2.6); a=smooth(1.1,.7,drops(c,231,120,(.35,1.3),(.045,.85),(.004,.026),.8,math.pi/2)+.14*c.n(232,1.4,.04,.005))*.85; b=np.exp(-((c.X+.03*np.sin(c.y*4))/.06)**2)*.32*(.8+.35*c.n(233,1.8,.6,.02)); return oil(c,np.maximum(a,b)*c.edge(.12,234),235)
@dec('oil_c',(1.8,1.5),'multiply','ground',wN=0.,desc='large old spill, swept with sawdust, tide edge')
def _(): c=C(1.8,1.5); d=blob(c,241,0,0,.64,.48,.24,.8,.05,3.2)+.012*c.n(246,1.2,.04,.006); a=np.maximum(.55*smooth(1.03,.90,d)*(.80+.25*c.n(242,1.9,.4,.02)),.72*np.exp(-np.clip(.985-d,0,None)/.05)*smooth(1.0,.97,d)); a=np.maximum(a,.95*smooth(1.0,.25,blob(c,243,-.12,.05,.30,.22,.25,.4,.05,3.0))); return oil(c,np.clip(a,0,1)*c.edge(.08,244),245)
def puddle(c,seed,rx,ry,amp,thr=1.0):
    d=blob(c,seed,0,0,rx,ry,amp,1.6,.16,3.6)+.045*c.n(seed+3,2.6,.35,.05)+.010*c.n(seed+1,1.4,.06,.012); a=smooth(1.22,.30,d)*c.edge(.12,seed+2); return D(c,np.array([.46,.44,.41],F),a,0,.03)
@dec('puddle_mask_a',(3.0,2.2),'wet','ground',wA=.0,desc='water depth mask: alpha 1 = deepest; threshold by rain amount')
def _(): return puddle(C(3.0,2.2),251,1.15,.75,.42)
@dec('puddle_mask_b',(1.6,1.4),'wet','ground',wA=.0,desc='small puddle depth mask')
def _(): return puddle(C(1.6,1.4),261,.58,.46,.34)
@dec('puddle_mask_c',(1.0,4.0),'wet','ground',wA=.0,desc='gutter puddle depth mask, long axis v (along the kerb)')
def _(): return puddle(C(1.0,4.0),271,.32,1.65,.42)
@dec('water_splash',(1.4,1.4),'wet','ground',wA=.0,desc='fresh splash: wet star with satellite drops')
def _():
    c=C(1.4,1.4); th=np.arctan2(c.Y,c.X); r=np.hypot(c.X,c.Y); rng=np.random.default_rng(281); s=np.zeros((N,N),F); k=np.arange(4,24); 
    for q in k: s+=np.sin(q*th+rng.uniform(0,6.28))*rng.normal(0,1)/q**.55
    s=s/s.std(); d=r/(.26*np.clip(1+.17*s+.10*np.clip(s,0,3)**2,.55,2.2))+.07*c.n(283,2.4,.2,.02); a=smooth(1.15,.75,d); f=np.full((N,N),9.,F)
    for i in range(130):
        an=rng.uniform(0,2*math.pi); q=.26+abs(rng.normal(0,.17)); x,y=.7+q*math.cos(an),.7+q*math.sin(an); z=math.exp(rng.uniform(math.log(.0035),math.log(.022)))*(1-.4*min(1,(q-.26)/.4)); e=1+rng.uniform(.1,1.3); dx,dy=c.x-x,c.y-y; f=np.minimum(f,np.hypot((math.cos(an)*dx+math.sin(an)*dy)/e,-math.sin(an)*dx+math.cos(an)*dy)/z)
    a=np.maximum(a,smooth(1.1,.7,f)*smooth(.69,.6,r)); return D(c,np.array([.46,.44,.41],F),a,0,.05)
def bl(c,a,seed,rough=.16,thick=None,deep=1.):
    """blood film: a = crisp cover 0..1, thick 0..1 (thin film bright red, thick layer nearly black red). deep scales how dark the thick parts get"""
    n=c.n(seed,2.,.10,.015); k=np.clip((a if thick is None else thick)+.07*n,0,1); al=mix(np.array([.200,.0150,.0085],F)*np.ones((N,N,3),F),np.array([.052,.0046,.0036],F)/deep*np.ones((N,N,3),F),k**.8); return D(c,al,a*.975,smooth(0.,.8,k)*a*.0007,np.clip(rough+.10*(1-k)+.02*n,.06,1))
@dec('blood_a',(.9,.9),'alpha','any',desc='spatter with directional satellites')
def _():
    c=C(.9,.9); w=.055*c.n(293,2.3,.05,.008); o=np.minimum(drops(c,291,150,(.42,.48),(.13,.12),(.0025,.018),2.2,-.6),drops(c,292,26,(.40,.50),(.05,.045),(.012,.05),.7,-.6))+w
    a=smooth(1.04,.93,o); ring=np.exp(-((o-.88)/.09)**2); return bl(c,a*c.edge(.04,294),295,thick=np.clip(smooth(1.05,.30,o)*.75+.35*ring,0,1))
@dec('blood_b',(.7,1.2),'alpha','wall',rot='none',desc='smear on a wall with runs')
def _():
    c=C(.7,1.2); d=blob(c,301,0,-.32,.17,.14,.24,.25,.015,2.7); a=smooth(1.12,.7,d); rng=np.random.default_rng(303)
    for k in range(7):
        x=.35+rng.uniform(-.14,.14); y0=.30+rng.uniform(-.05,.06); l=rng.uniform(.15,.75); w=rng.uniform(.0035,.0075); cx=x+.004*np.sin(c.y*23+k); t=np.clip((c.y-y0)/l,0,1); dd=np.hypot(c.x-cx,np.where(c.y>y0+l,c.y-y0-l,np.where(c.y<y0,y0-c.y,0))); a=np.maximum(a,smooth(1.15,.75,dd/(w*(1-.35*t)))); a=np.maximum(a,smooth(1.1,.8,np.hypot(c.x-cx,c.y-y0-l)/(w*1.25)))
    o=drops(c,304,60,(.35,.28),(.13,.11),(.002,.011),1.,1.2); a=np.maximum(a,smooth(1.1,.75,o)); return bl(c,smooth(.18,.50,a)*c.edge(.03,305),306,thick=np.clip(c.blur(a,.006)*.95-.10+.18*c.n(307,1.6,.06,.006,1,2.5),0,1))
@dec('blood_c',(1.1,1.0),'alpha','ground',desc='pool, glossy, darker towards the middle')
def _(): c=C(1.1,1.0); d=blob(c,311,0,0,.36,.30,.17,.55,.07,3.2); a=np.maximum(smooth(1.007,.991,d),smooth(1.08,.88,drops(c,312,30,(.55,.5),(.26,.24),(.003,.012)))); return bl(c,a*c.edge(.03,313),314,.07,thick=np.clip(np.maximum(1-np.exp(-np.clip(1.-d,0,1)/.075),.25*(d>1)),0,1),deep=1.25)
# ---------------------------------------------------------------- traces
def treadpat(c,x,seed,wob=0.):
    """rubber laid by a sliding tyre: x = metres across (0 = centre). Worn shoulders print darkest, grooves only show as faint lighter lines, and only the tips of the aggregate take rubber"""
    q=np.zeros((N,N),F)
    for g,w in((-.061,.0055),(-.017,.0050),(.017,.0050),(.061,.0055)): q=np.maximum(q,smooth(w*1.3,w*.4,np.abs(x-g)))
    sh=.72+.28*np.exp(-((np.abs(x)-.083)/.020)**2); band=smooth(.106,.098,np.abs(x)+.0025*c.n(seed,1.4,.12,.01,1,3)); st=c.n(seed+1,1.2,.03,.002,1,70); return band*sh*(1-.55*q)*np.clip(.86+.16*st,.3,1.15)
def tips(c,seed): g=c.n(seed,.7,.014,.0045); return smooth(-1.0,.55,g)
@dec('tyre_skid_a',(.30,3.0),'multiply','ground',tile='v',wN=0.,desc='straight locked-wheel skid, one tyre; tiles along v')
def _(): c=C(.30,3.0); x=c.X+.004*np.sin(2*math.pi*c.y/3); n=c.n(322,1.8,1.0,.03,1,3); a=np.clip(treadpat(c,x,321)*(.80+.16*n)*(.38+.62*tips(c,323)),0,1); return D(c,np.array([.17,.165,.16],F),a,0,.70)
@dec('tyre_skid_b',(2.2,3.4),'multiply','ground',wN=0.,desc='pair of curved burn-out marks fading out')
def _():
    c=C(2.2,3.4); t=c.y/3.4; cur=.605*(t-.15)**2; a=np.zeros((N,N),F)
    for i,off in enumerate((-.74,.74)): x=c.X-off+cur-.22; k=1/np.sqrt(1+(1.21*(t-.15)/3.4)**2); a=np.maximum(a,treadpat(c,x*k,331+7*i)*(1-.12*i))
    f=np.clip(smooth(.0,.16,t)*smooth(1.0,.55,t),0,1); a=np.clip(a*1.2*(.84+.16*c.n(332,1.8,1.1,.03,1,3))*(.42+.58*tips(c,333)),0,1)*f; return D(c,np.array([.15,.146,.142],F),a*c.edge(.03,334,1,1,0,0),0,.68)
@dec('dirt_edge_a',(2.4,.6),'alpha','wall',open='b',tile='u',rot='none',wN=0.,desc='splash-back dirt at the foot of a wall; v=1 is the ground line, tiles along u')
def _():
    c=C(2.4,.6); t=1-c.y/c.h; al,o,*_=cut('Leaking007',(0,.0,1,1)); f=t+.13*c.n(341,2.,.9,.02); a=np.clip(smooth(.72,.03,f)*.70+o*.45+.45*np.clip(c.n(342,.9,.03,.006)-1.3,0,1)*smooth(.95,.2,t),0,.92)*smooth(1.,.86,t); return D(c,np.array([.185,.150,.110],F)*np.exp(.14*c.n(343,1.6,.3,.01))[...,None],a,0,.95)
@dec('dirt_edge_b',(2.4,.7),'alpha','ground',open='b',tile='u',rot='none',wN=.8,desc='dust, grit and leaf crumbs gathered along a wall or kerb; v=1 touches the wall, tiles along u')
def _():
    c=C(2.4,.7); t=1-c.y/c.h; f=t+.16*c.n(351,2.,.9,.02); base=smooth(.62,.0,f); gr=c.n(352,.6,.02,.004); q=c.scan(G.sandjoint((.30,.245,.175)),353); a=np.clip(base*(.95+.22*gr)+smooth(1.3,2.1,gr+1.0*base)*smooth(.98,.5,t),0,1)*smooth(1.,.85,t); L=D(c,q.alb*np.exp(.12*gr)[...,None],a*.95,base*.006+.0008*gr*base,.95); L.op=L.op.astype(F); sp=sprites('LeafSet011',.30)+sprites('LeafSet006',.35); return litter(c,L,sp,90,354,lambda r:(r.random(),1-abs(r.normal(0,.16))),(.016,.05))
BROWN=[((.22,.125,.055),.34),((.30,.195,.085),.26),((.36,.27,.10),.14),((.14,.075,.035),.18),((.20,.19,.07),.08)]
def litter(c,L,sp,n,seed,pos,size,cols=BROWN,shade=.5):
    """scatter sprites with metric aspect on a possibly non-square canvas (wraps, so tile decals stay seamless)"""
    rng=np.random.default_rng(seed); cc=np.array([a for a,_ in cols],F); pr=np.array([b for _,b in cols]); pr=pr/pr.sum()
    for k in range(n):
        u,v=pos(rng); s=sp[int(rng.integers(len(sp)))]; sz=math.exp(rng.uniform(math.log(size[0]),math.log(size[1]))); ppm=1/min(c.px,c.py); s=mipped(s,sz*ppm/max(s['op'].shape)); h,w=s['op'].shape; sc=sz/max(h,w); th=rng.uniform(0,2*math.pi); fl=rng.choice([-1,1]); R=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]]); A=np.diag([1/c.px,1/c.py])@R@np.diag([fl*sc,sc]); rx=int(sz*.75/c.px)+3; ry=int(sz*.75/c.py)+3; T=np.concatenate([A,(np.array([rx,ry])-A@np.array([w/2,h/2]))[:,None]],1); g=lambda x: cv2.warpAffine(x,T,(2*rx,2*ry),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE if x.ndim==3 else cv2.BORDER_CONSTANT)
        o=np.clip(g(s['op'])*1.15-.08,0,1); al=g(s['alb']); Y=lum(al); m_=max(float((Y*o).sum()/max(o.sum(),1e-3)),1e-3); cc_=cc[rng.choice(len(cc),p=pr)]; al=mix(al/m_*float(lum(cc_[None])[0]),(Y/m_)[...,None]*cc_,.7)*np.exp(rng.normal(0,.12)); J=np.linalg.inv(R@np.diag([fl,1])).T; sx,sy=g(s['sx']),g(s['sy']); tx,ty=rng.normal(0,.12,2); gx=J[0,0]*sx+J[0,1]*sy+tx; gy=J[1,0]*sx+J[1,1]*sy+ty; iy,ix=int(v*N),int(u*N); I=np.ix_((iy+np.arange(-ry,ry))%N,(ix+np.arange(-rx,rx))%N)
        if iy+ry>N+ry*.6 or iy-ry<-ry*.6: continue
        sh=cv2.GaussianBlur(o,(0,0),max(.004/c.px,1.),sigmaY=max(.004/c.py,1.)); sh=np.roll(sh,(max(1,int(.0025/c.py)),max(1,int(.0015/c.px))),(0,1))*(1-o)*shade; L.alb[I]=(L.alb[I]*L.op[I][...,None]*(1-sh)[...,None]+np.array([.02,.018,.015],F)*(sh*(1-L.op[I]))[...,None])/np.maximum(L.op[I]*(1-sh)+sh*(1-L.op[I]),1e-3)[...,None]*np.minimum(1,(L.op[I]+sh)*50)[...,None]+L.alb[I]*(1-np.minimum(1,(L.op[I]+sh)*50))[...,None]; L.op[I]=np.maximum(L.op[I],sh*.8)
        L.alb[I]=mix(L.alb[I],al,o); L.op[I]=np.maximum(L.op[I],o); L.sx[I]=mix(L.sx[I],gx,o); L.sy[I]=mix(L.sy[I],gy,o); L.rough[I]=mix(L.rough[I],np.full_like(o,.75),o); L.h[I]=mix(L.h[I],np.full_like(o,.003+.004*k/n),o); L.ao[I]=mix(L.ao[I]*(1-.5*sh),np.ones_like(o),o)
    return L
def empty(c,col=(.2,.14,.08)): return D(c,col,0.,0.,.85)
def inside(f,lo=.045,hi=.955):
    """draws again until the point lies in the picture (clamping would line leaves up along the border)"""
    def g(r):
        while True:
            x,y=f(r)
            if lo<x<hi and lo<y<hi: return x,y
    return g
@dec('leaf_litter_a',(1.6,1.6),'alpha','ground',kind='leaf_litter',desc='scattered dry ficus and tipa leaves')
def _(): c=C(1.6,1.6); sp=sprites('LeafSet011',.30)+sprites('LeafSet022',.40)+sprites('LeafSet006',.35)+sprites('LeafSet008',.35); return litter(c,empty(c),sp,130,361,inside(lambda r:(r.normal(.5,.19),r.normal(.5,.19))),(.03,.075))
@dec('leaf_litter_b',(1.6,1.6),'alpha','ground',kind='leaf_litter',desc='dense drift of small leaves and yellow petals')
def _():
    c=C(1.6,1.6); sp=sprites('LeafSet008',.35)+sprites('LeafSet007',.35)+sprites('LeafSet011',.30); Y=[((.42,.29,.045),.35),((.30,.19,.07),.3),((.20,.115,.05),.25),((.24,.23,.08),.1)]
    def pos(r):
        a=r.uniform(0,2*math.pi); q=abs(r.normal(0,.17))**.9; x=q*math.cos(a)*1.45; return .5+x,.5+q*math.sin(a)*.62+.10*math.sin(x*7)
    return litter(c,empty(c,(.25,.17,.07)),sp,1100,371,inside(pos),(.016,.050),Y)
@dec('gum_spots',(1.2,1.2),'alpha','ground',kind='gum',desc='trodden chewing gum, old and black to fresh and grey')
def _(): c=C(1.2,1.2); al,o,sx,sy,r,h,_,_=cut('ChewingGum001',(0,0,.8,.8)); o=smooth(.36,.62,c.blur(o,.0045)); id_=cv2.connectedComponents((o>.3).astype(np.uint8))[1]; rng=np.random.default_rng(381); v=np.exp(rng.uniform(math.log(.045),math.log(.24),id_.max()+1)); v[0]=.08; kp=rng.random(id_.max()+1)<.40; o=o*cv2.dilate(kp[id_].astype(F)*(id_>0),np.ones((5,5)))*(rng.uniform(.45,1.,id_.max()+1)[id_]+0); m_=v[id_]; m_=cv2.dilate(m_.astype(F),np.ones((5,5))); return D(c,m_[...,None]*np.array([1.03,1.,.95],F),smooth(.15,.6,o)*.86*c.edge(.03,382),o*.0009,.55)
def mossy(seed):
    """small dusty cushions, olive to blackish, dried brown in places"""
    M=acg('Moss001',.20); flatten(M,.05,.7); calib(M,(.054,.058,.023),.9,.55); Y=lum(M.alb)[...,None]; n=noise(W,seed,2.0,1,8); M.alb=mix(M.alb,Y*np.array([1.45,.95,.42],F),np.clip(.25+.3*n,0,.8)); M.alb=mix(M.alb,Y*np.array([.62,.60,.50],F),np.clip(.2-.3*n,0,.7)); M.sx*=.6; M.sy*=.6; return M
@dec('moss_a',(.9,.9),'alpha','any',kind='moss',desc='cushion moss and algae patch')
def _():
    c=C(.9,.9); M=mossy(394); q=c.scan(M,391); d=blob(c,392,0,0,.30,.27,.30,.5,.03,2.7)+.07*c.n(393,1.5,.05,.006); a=smooth(1.05,.90,d)*(.55+.45*smooth(1.0,.55,d))*c.edge(.06,395); L=D(c,q.alb,a*.96,a*.006+(q.h-c.blur(q.h,.02))*a,q.rough*.3+.62,0,q.ao); L.sx+=q.sx*.7*a; L.sy+=q.sy*.7*a; return L
@dec('moss_b',(1.6,.25),'alpha','any',tile='u',kind='moss',desc='moss line for joints and gutters; tiles along u')
def _():
    c=C(1.6,.25); M=mossy(404); q=c.scan(M,401); w=.032*np.clip(.65+.75*c.n(402,1.7,.5,.02),0,2.2); a=smooth(1.1,.85,np.abs(c.Y+.006*np.sin(2*math.pi*c.x/1.6*3))/np.maximum(w,.002)+.18*c.n(403,1.2,.04,.005)); L=D(c,q.alb,a*.96,a*.004,q.rough*.3+.62,0,q.ao); L.sx+=q.sx*.7*a; L.sy+=q.sy*.7*a; return L
@dec('sand_drift',(2.4,2.0),'alpha','ground',desc='wind-blown beach sand tongue')
def _():
    c=C(2.4,2.0); S=REG['sand']['fn'](); q=c.scan(S,411); d=blob(c,412,0,.05,.86,.58,.30,1.5,.22,3.4)+.05*c.n(416,2.4,.4,.05); t=smooth(1.16,.30,d); g=c.n(413,.6,.016,.0045); st=c.n(417,1.5,.9,.05,3,.8); a=smooth(.05,.40,t+.085*g+.045*st*smooth(0,.3,t)*smooth(.6,.3,t)); rip=np.sin((c.y+.035*c.n(414,2.6,.9,.15))*2*math.pi/.085); L=D(c,q.alb*np.exp(.04*g)[...,None],a*c.edge(.12,415),t*.020+rip*.0011*smooth(.45,.9,t),.95); L.sx+=q.sx*.7*t; L.sy+=q.sy*.7*t; return L
@dec('footprint',(.18,.36),'multiply','ground',kind='footprint',rot='travel',desc='one left shoe sole (mirror u for the right); toe towards v=0; use as dust, wet or sand print')
def _():
    c=C(.18,.36); y=(c.Y)/.146; from scipy.interpolate import PchipInterpolator as PI; ww=np.sqrt(np.clip(PI([-1.2,-1.0,-.93,-.80,-.60,-.40,-.20,0,.20,.40,.60,.80,.92,1.0,1.2],np.array([-.0004,0,.00036,.00098,.00164,.00194,.00182,.00138,.00100,.00090,.00102,.00096,.00054,0,-.0004]))(np.clip(y,-1.2,1.2)),0,1)).astype(F); cx=PI([-1.2,-1,-.6,-.1,.4,1,1.2],[.011,.0105,.0060,-.0030,-.0045,-.0010,0.])(np.clip(y,-1.2,1.2)).astype(F); sd=np.where(np.abs(y)<1,(np.abs(c.X-cx)-ww)*.8,.02).astype(F); ins_=smooth(.0015,-.0015,sd); z=np.abs(c.X-cx)*.9+c.y; lug=smooth(-.25,.25,np.sin(z*2*math.pi/.0125)); heel=y>.32; lug2=smooth(-.25,.25,np.sin(c.y*2*math.pi/.0105)); L_=np.where(heel,lug2,lug); arch=smooth(.10,.16,y)*smooth(.34,.28,y); bd=smooth(-.0062,-.0040,sd); t=np.clip(np.maximum(L_,bd)*(1-arch*.85)*ins_,0,1); n=np.clip(.8+.35*c.n(421,1.6,.08,.003),.1,1.1); return D(c,np.array([.42,.385,.34],F),np.clip(t*n+.12*ins_,0,1)*.85,-t*.0030-.0012*ins_,.85)
# ---------------------------------------------------------------- damage
@dec('bullet_concrete',(.16,.16),'alpha','any',kind='bullet',desc='conical spall in render or concrete: broken facets, crushed pale centre, hairline cracks, dust halo')
def _():
    c=C(.16,.16); rng=np.random.default_rng(431); d=np.hypot(c.X,c.Y); jx,jy=[c.n(s,1.7,.030,.0022)*.0016 for s in(432,433)]; x,y=c.X+jx,c.Y+jy
    m1,f1=chipcone(x,y,.033,9,434); m2,f2=chipcone(x+.002,y-.001,.0165,7,435); r3=np.hypot(c.X*1.08+.35*jx,c.Y+.35*jy)/(.0047*(1+.09*c.n(436,2.,.012,.003)))
    t=smooth(1.012,.985,m1); i1,i2=np.clip(1-m1,0,1),np.clip(1-m2,0,1); hole=smooth(1.12,.72,r3); core=np.exp(-(d/.0105)**2)
    base=c.scan(grey(ph('rough_concrete'),(.44,.42,.385),.3,1.,.95,cut=.1),433,1.6); rip=c.n(437,2.1,.022,.004); grit=c.n(438,1.1,.004,.0006)
    h=-(t*.0011+.0058*i1**.9+.0052*i2**.85+.0036*np.clip(1.25-r3,0,1)+t*(.00022*rip+.00006*grit))
    tone=1+np.random.default_rng(439).normal(0,.055,9)[f1]*(m2>1)+np.random.default_rng(440).normal(.05,.05,7)[f2]*(m2<=1); fresh=base.alb/np.maximum(lum(base.alb).mean(),.01)*.44*(tone*np.exp(.05*grit))[...,None]
    fresh=over(fresh,(.60,.585,.55),np.clip(core*.75+.25*(m2<1)*np.clip(.5+.5*rip,0,1),0,.85)); fresh=fresh*(1-.42*np.exp(-(d/.0072)**2))[...,None]; fresh=over(fresh,(.022,.020,.018),hole*.97)
    # paint popped off around the crater
    chips=np.zeros((N,N),F)
    for q in range(7):
        a,r=rng.uniform(0,6.28),rng.uniform(.040,.056); u,_=chipcone(x-r*math.cos(a),y-r*math.sin(a),rng.uniform(.0012,.0032),5,460+q,.4); chips=np.maximum(chips,smooth(1.12,.90,u))
    # hairline cracks run out of the rim, nearly straight
    P=[]
    for a in(.55,1.75,2.9,4.1,5.35):
        L_,n_=rng.uniform(.014,.032),14; s_=np.linspace(0,1,n_)*L_+.021; w=a+rng.uniform(-.2,.2)+np.cumsum(rng.normal(0,.022,n_)); P.append((np.stack([.08+s_*np.cos(w),.08+s_*np.sin(w)],1),s_,L_))
    co=np.zeros((N,N),F)
    for lo,hi,wd,op in((.0,.45,.00034,.85),(.4,.8,.00022,.7),(.75,1.,.00014,.5)): co=np.maximum(co,smooth(wd+c.px*.8,wd-c.px*.4,c.lines([q[int(lo*13):int(hi*13)+1] for q,_,_ in P]))*op)
    th=np.arctan2(c.Y,c.X); rays=np.clip(.55+.45*np.interp(th,np.linspace(-math.pi,math.pi,97),np.append(z:=np.random.default_rng(441).normal(0,1,96),z[0])),0,1); hal=np.exp(-(d/.047)**2)*(.45+.55*rays)*np.clip(.75+.35*c.n(442,1.5,.02,.002),0,1.2)
    al=over(np.array([.60,.585,.55],F)*np.ones((N,N,3),F),fresh,np.maximum(t,chips)); al=over(al,(.10,.095,.088),co*(1-.6*t)); a=np.clip(np.maximum.reduce([t,chips*.95,hal*.40,co]),0,1)
    L=D(c,al,a*c.edge(.008,437),h-chips*(1-t)*.0004-co*.0006,.94,0,1-.70*smooth(1.7,.5,r3)-.22*np.clip(i1*1.3,0,1)-.25*t*smooth(.90,1.,m1)); L.sx+=base.sx*.20*t; L.sy+=base.sy*.20*t; return L
@dec('bullet_metal',(.09,.09),'alpha','any',kind='bullet',desc='punched sheet metal: clean dark hole, bright torn lip, dished steel, paint chipped off in flakes')
def _():
    c=C(.09,.09); rng=np.random.default_rng(441); d=np.hypot(c.X,c.Y); th=np.arctan2(c.Y,c.X); jx,jy=[c.n(q,1.9,.012,.0012)*.0005 for q in(442,443)]
    q=np.hypot(c.X*1.05,c.Y)/(.0049*(1+.030*c.n(444,2.2,.012,.003))); hole=smooth(1.05,.96,q); lip=np.exp(-((q-1.10)/.10)**2)
    m,f=chipcone(c.X+jx+.0010,c.Y+jy-.0007,.0142,12,445,.34); m2,_=chipcone(c.X-jy,c.Y+jx,.0100,9,446,.25); chip=smooth(1.025,.975,np.minimum(m,m2)); off=np.zeros((N,N),F)
    for k in range(6): a,r=rng.uniform(0,6.28),rng.uniform(.0185,.027); u,_=chipcone(c.X+jx-r*math.cos(a),c.Y+jy-r*math.sin(a),rng.uniform(.0007,.0020),5,450+k,.4); off=np.maximum(off,smooth(1.10,.92,u))
    chip=np.maximum(chip,off); ed=np.clip(smooth(1.085,1.03,np.minimum(m,m2))-chip,0,1)       # primer shows as a thin pale edge round the bare steel
    g=c.n(447,1.,.004,.0004); rad=np.interp(th,np.linspace(-math.pi,math.pi,257),np.append(z:=rng.normal(0,1,256),z[0])); bare=np.array([.46,.455,.445],F)*np.exp(.06*g+.05*rad*np.exp(-(d/.010)**2))[...,None]; bare=bare*(1-.38*np.exp(-((d-.0066)/.0019)**2))[...,None]
    al=over(np.array([.58,.57,.55],F)*np.ones((N,N,3),F),bare,chip); al=over(al,(.74,.73,.71),lip*.75); al=over(al,(.010,.009,.008),hole); h=-.0030*np.exp(-(d/.0150)**2)+.0010*lip-.0040*hole-.00010*chip
    return D(c,al,np.clip(np.maximum.reduce([chip,hole,ed*.85]),0,1),h,np.where(hole>.5,.95,.36+.05*np.clip(g,-1,1)),np.clip(chip+lip,0,1)*(1-hole),1-.85*hole)
@dec('bullet_glass',(.32,.32),'alpha','any',kind='bullet',desc='laminated glass hit: hole, white crush zone, radial and ring cracks')
def _():
    c=C(.32,.32); r=np.hypot(c.X,c.Y); rng=np.random.default_rng(451); k=26; an=np.sort((np.arange(k)+rng.uniform(-.42,.42,k))/k*2*math.pi); R=np.exp(rng.uniform(math.log(.035),math.log(.150),k)); a=np.zeros((N,N),F); P=[]
    for t0,R_ in zip(an,R): s=np.linspace(.005,R_,40); w=np.cumsum(rng.normal(0,.0045,40))+rng.normal(0,.05)*(s/R_)**2; P.append((s,t0+w))
    line=lambda s,w: np.stack([.16+s*np.cos(w),.16+s*np.sin(w)],1)
    for lo,hi,wd,op in((.0,.4,.00050,.95),(.4,.75,.00036,.85),(.75,1.,.00024,.65)): d=c.lines([line(s,w)[(s/s[-1]>=lo-.03)&(s/s[-1]<=hi)] for s,w in P]); a=np.maximum(a,smooth(wd+c.px*.9,wd-c.px*.4,d)*op)
    fk=[]      # forks
    for i in rng.choice(k,9,replace=False): s,w=P[i]; j=int(rng.integers(14,30)); q=np.linspace(0,1,14); s2=s[j]+q*rng.uniform(.015,.045); fk.append(line(s2,w[j]+rng.choice([-1,1])*.30*q))
    a=np.maximum(a,smooth(.00030+c.px*.9,.00030-c.px*.4,c.lines(fk))*.7); rl=[]
    for R0,p in((.0085,.95),(.013,.9),(.019,.8),(.027,.62),(.038,.42),(.054,.26),(.075,.14)):
        for i in range(k):
            j=(i+1)%k
            if rng.random()<p and min(R[i],R[j])>R0*1.05: a0=float(np.interp(R0,*P[i])); a1=float(np.interp(R0,*P[j])); a1=a1+(2*math.pi if a1<a0 else 0); u=np.linspace(0,1,8); r0,r1=R0*(1+rng.normal(0,.05)),R0*(1+rng.normal(0,.05)); rl.append(line((r0+(r1-r0)*u)*(1-.05*np.sin(u*math.pi)),a0+(a1-a0)*u))
    a=np.maximum(a,smooth(.00032+c.px*.9,.00032-c.px*.4,c.lines(rl))*.78); crush=np.exp(-(r/.0115)**3)*np.clip(.85+.30*c.n(452,.9,.006,.0006),0,1.2); a=np.maximum(a,np.clip(crush,0,1)); fr=np.exp(-(r/.040)**1.6)*.20*np.clip(.55+.5*c.n(453,1.6,.03,.001),0,2); a=1-(1-a)*(1-fr); hole=smooth(.0044,.0037,r+.0005*c.n(454,1.2,.01,.001)); al=over(np.array([.74,.78,.77],F)*np.ones((N,N,3),F),(.01,.01,.01),hole); return D(c,al,np.maximum(np.clip(a,0,1),hole)*c.edge(.01,455),-.0005*np.clip(a,0,1)-.003*hole,np.where(hole>.5,.9,.42),0,1-.6*hole)
@dec('bullet_wood',(.11,.11),'alpha','any',kind='bullet',rot='grain',desc='hole in timber with torn fibres along the grain (v)')
def _():
    c=C(.11,.11); f=np.clip(c.n(462,1.2,.05,.0008,1,14),-1.6,1.8); q=np.hypot(c.X/.0048,c.Y/.0056)+.06*c.n(461,2.,.012,.0025)+.13*f*smooth(.45,1.,np.abs(c.Y)/.0056); hole=smooth(1.06,.90,q);   # clean sides, torn fibre ends above and below
    sp=smooth(1.05,.75,np.abs(c.X)/(.0065+.0022*f)+(np.abs(c.Y)/(.026+.009*np.clip(np.roll(f,200,1),-1.5,1.6)))**2)*smooth(.050,.040,np.abs(c.Y)); al=over(np.array([.46,.325,.185],F)*np.exp(.20*c.n(463,.9,.03,.0006,1,16))[...,None],(.022,.015,.010),hole); burn=np.exp(-(np.hypot(c.X,c.Y)/.0085)**2); al*=(1-.55*burn*(1-hole))[...,None]; h=sp*(.0016*f-.0010)-.006*hole; return D(c,al,np.clip(np.maximum(sp,hole),0,1),h,.88,0,1-.75*hole)
def scorch(c,seed,R):
    """soot thrown outwards: dense, slightly burnt-out centre, feathered irregular rim, faint streaks that lengthen with distance"""
    th=np.arctan2(c.Y,c.X); r=np.hypot(c.X,c.Y); rng=np.random.default_rng(seed); q=c.n(seed+7,1.7,R*.9,R*.02); lr=np.log(np.maximum(r,R*.04)/R); U=((th/(2*math.pi)+.03*q)%1); V=np.clip((lr+3.3)/3.6,0,1)*.16; nz=noise(1024,seed+3,1.5,5,130); ray=sample(nz,U,V); ray2=sample(noise(1024,seed+4,1.2,40,400),U,V*1.6); k=smooth(.12,.75,r/R); s=(.85*ray+.45*ray2)*k
    f=r/R*(1-.150*s)+.075*c.n(seed+1,2.4,R*.9,R*.04); a=smooth(1.02,.22,f)**.85*(1+.10*s)+.10*np.clip(c.n(seed+2,1.3,.06,.006),0,2)*smooth(1.15,.6,f)*smooth(.2,.5,f); core=smooth(.34,.05,f)*(.6+.4*n01(c.n(seed+5,1.8,R*.3,R*.01),.8)); a=np.clip(a*(1-.14*core),0,1); return D(c,mix(np.array([.19,.165,.14],F)*np.ones((N,N,3),F),np.array([.058,.052,.047],F)*np.ones((N,N,3),F),smooth(.30,.92,a)),a*.97*c.edge(R*.10,seed+6),0,.94)
@dec('scorch_a',(3.0,3.0),'multiply','any',wN=0.,kind='scorch',desc='explosion scorch, radial soot rays')
def _(): return scorch(C(3.,3.),471,1.38)
@dec('scorch_b',(1.2,1.2),'multiply','any',wN=0.,kind='scorch',desc='small fire or firework burn')
def _(): return scorch(C(1.2,1.2),481,.54)
# ---------------------------------------------------------------- ironwork
def iron(c,seed,hi,conc=0.):
    """cast iron look: hi = 0..1 raised mask -> polished tops, rusty recesses"""
    R=ph('rust_coarse_01'); flatten(R,.3,.85); q=c.scan(R,seed,2.); Y=lum(q.alb); Y=Y/Y.mean(); n=c.n(seed+1,1.6,.3,.004); rec=np.array([.062,.040,.028],F)*(Y**.8)[...,None]; top=np.array([.185,.172,.158],F)*np.exp(.10*n)[...,None]; w=np.clip(hi*(.72+.25*n),0,1); return mix(rec,top,w).astype(F),np.clip(.80-.38*w+.04*n,.25,1),np.clip(w*.85,0,1)
def ringtext(c,text,R,h,start,seed=0,thick=.0042,sp=.24):
    """letters around a circle (metres), tops outwards; returns raised mask"""
    r=np.hypot(c.X,c.Y); th=np.arctan2(c.X,-c.Y); L,wd=layout(text,0,0,h,.60,sp); W_,H_=int(wd/.0006)+80,int(h/.0006)+80; d=dist_to([P+[.024,.024] for P in L],W_,H_,.0006,.0006); s=((th-start+math.pi*3)%(2*math.pi)-math.pi)*R+wd/2+.024; t=(R+h/2-r)+.024; m_=cv2.remap(d,(s/.0006).astype(F),(t/.0006).astype(F),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=1.); return smooth(thick*1.25,thick*.75,m_)
@dec('manhole_a',(.90,.90),'alpha','ground',kind='manhole',desc='round cast-iron sewer cover (DESAGUE, original casting) in a cracked concrete collar')
def _():
    c=C(.9,.9); r=np.hypot(c.X,c.Y); aa=c.px; I=lambda a,b: smooth(a-aa*1.5,a+aa*1.5,r)*smooth(b+aa*1.5,b-aa*1.5,r); p=.034; gx=np.abs((c.X/p)%1-.5)*p; gy=np.abs((c.Y/p)%1-.5)*p; stud=smooth(.0112,.0088,np.maximum(gx,gy))*I(0,.178); ring=np.maximum.reduce([I(.186,.196),I(.262,.272),I(.284,.292)]); tx=np.maximum(ringtext(c,'DESAGÜE'.replace('Ü','U'),.229,.040,0),ringtext(c,'LIMA SUR',.229,.040,math.pi)); dots=np.zeros((N,N),F)
    for a in(math.pi/2,-math.pi/2): dots=np.maximum(dots,smooth(.0085,.0065,np.hypot(c.X-.229*math.sin(a),c.Y+.229*math.cos(a))))
    for sgn in(-1,1): dots=np.maximum(dots,smooth(.0035,.0025,np.hypot(c.X-(.229*math.sin(.0)+sgn*.007+.0195),c.Y+.229+.026))*0)
    slot=np.zeros((N,N),F)
    for a in(math.pi/4,-3*math.pi/4): x=c.X*math.cos(a)+c.Y*math.sin(a); y=-c.X*math.sin(a)+c.Y*math.cos(a); slot=np.maximum(slot,smooth(aa,-aa,np.hypot(np.maximum(np.abs(x-.240)-.020,0),y)-.0095))
    hi=np.clip(np.maximum.reduce([stud,ring,tx,dots]),0,1)*(1-slot); al,ro,me=iron(c,491,hi); gap=I(.294,.301); fr=I(.301,.324); inside=smooth(.324+aa,.324-aa,r); K=c.scan(grey(ph('concrete_floor_03'),(.27,.255,.23),.35,.95,.92,cut=.3),492); q=r+.010*c.n(493,2.8,.35,.05)+.0016*c.n(496,1.2,.03,.003)+.010*np.sin(3*np.arctan2(c.Y,c.X)+1); col=smooth(.416,.410,q)*c.edge(.012,497); co,l=net(c,[(.45+.33*math.cos(a),.45+.33*math.sin(a),a,.12,.0025) for a in(.7,2.3,3.9,5.4)],494,step=.004,wander=.3); al=over(K.alb*(1-.8*co)[...,None],al,inside); al=over(al,(.014,.012,.010),np.maximum(gap,slot)); dirt=np.clip(.30+.34*c.n(495,1.8,.3,.012),0,1)*(1-hi)*inside*.42; al=over(al,(.17,.142,.108),dirt); h=hi*.0032*inside+K.h*(1-inside)-.004*np.maximum(gap,slot)-co*.003*(1-inside)+fr*.0022
    return D(c,al,np.maximum(col,inside),h,mix(K.rough,ro,inside),me*inside*(1-np.maximum(gap,slot))*(1-dirt),1-.7*np.maximum(gap,slot))
@dec('manhole_b',(.80,.60),'alpha','ground',kind='manhole',desc='pavement water-meter box: concrete frame, steel-edged concrete lid with AGUA, lifting hole')
def _():
    c=C(.8,.6); K=c.scan(grey(ph('concrete_floor_03'),(.30,.285,.26),.3,.9,.9,cut=.3),501); K2=c.scan(grey(ph('concrete_floor'),(.345,.33,.30),.3,.8,.85,cut=.3),502); f=smooth(.002,-.002,boxsd(c,.76,.56,.012)+.004*c.n(503,1.6,.2,.006)); lid=boxsd(c,.60,.40,.008); ang=smooth(.0015,-.0015,np.abs(lid+.004)-.004); gp=smooth(.0012,-.0012,np.abs(lid-.0035)-.0030); L,wd=layout('AGUA',0,0,.085,.62,.30); d=c.lines([P+[(.8-wd)/2,.6/2-.05] for P in L]); t=smooth(.0085,.0060,d); hx=np.hypot(np.maximum(np.abs(c.X)-.016,0),c.Y-.115)-.011; hole=smooth(.0010,-.0010,hx); ins_=smooth(.001,-.001,lid); al=mix(K.alb,K2.alb,ins_); al=al*(1-.35*t)[...,None]; st,ro,me=iron(c,504,np.ones((N,N),F)*.55); al=mix(al,st,ang); al=over(al,(.013,.011,.009),np.maximum(gp,hole)); g=np.clip(c.n(505,1.7,.25,.01)-.2,0,2)*.18; al=over(al,(.14,.12,.095),np.clip(g,0,.5)); h=mix(K.h,K2.h+.0006,ins_)-.0030*t-.004*np.maximum(gp,hole)+ang*.0010; return D(c,al,f,h,mix(mix(K.rough,K2.rough,ins_),ro,ang),me*ang,1-.7*np.maximum(gp,hole)-.25*t)
@dec('drain',(.72,.44),'alpha','ground',kind='drain',desc='welded flat-bar gully grate in an angle-iron frame, mortar bed, leaves in the pit (own drawing)')
def _():
    c=C(.72,.44); aa=c.px*1.1; K=c.scan(grey(ph('concrete_floor_03'),(.25,.235,.21),.35,.9,.92,cut=.3),801); outer=boxsd(c,.665,.385,.02)+.008*c.n(802,2.6,.25,.03)+.0013*c.n(803,1.2,.03,.003); bed=smooth(.0015,-.0015,outer); fr=boxsd(c,.600,.320,.004); op=boxsd(c,.548,.268,.003); frame=smooth(aa,-aa,fr)*smooth(-aa,aa,op); pit=smooth(aa,-aa,op); W_=.548; nb=13; p=W_/nb; k=np.floor((c.X+W_/2)/p).clip(0,nb-1).astype(int); rng=np.random.default_rng(804); off=rng.normal(0,.0012,nb)[k]; lean=rng.normal(0,.010,nb)[k]; u=(c.X+W_/2)-(k+.5)*p-off-lean*c.Y; bw=.0062; bar=smooth(aa,-aa,np.abs(u)-bw)*smooth(aa,-aa,np.abs(c.Y)-.139); rod=np.zeros((N,N),F)
    for y0 in(-.078,.078): rod=np.maximum(rod,smooth(aa,-aa,np.abs(c.Y-y0)-.0045)*smooth(aa,-aa,np.abs(c.X)-.279))
    st1,ro1,me1=iron(c,805,np.clip(.62+.30*c.n(806,1.8,.2,.01),0,1)); st2,ro2,me2=iron(c,807,np.clip(.42+.30*c.n(808,1.8,.2,.01),0,1)); deep=smooth(.0,.05,-op); pc=np.array([.020,.017,.014],F)*np.exp(.5*c.n(809,1.8,.12,.006))[...,None]*(1-.65*deep)[...,None]; P=D(c,pc,1.,0.,.9); P.op[:]=1.; sp=sprites('LeafSet011',.30)+sprites('LeafSet008',.35); P=litter(c,P,sp,26,810,lambda r:(r.uniform(.2,.8),np.clip(r.normal(.62,.10),.3,.75)),(.022,.05)); sh=c.blur(np.maximum(bar,rod),.006); pa=P.alb*np.array([.34,.30,.26],F)*(1-.6*np.roll(sh,(int(.006/c.py),int(.004/c.px)),(0,1)))[...,None]
    al=mix(K.alb*(1-.45*np.exp(-np.clip(fr,0,None)/.010))[...,None],st2,frame); al=mix(al,pa,pit); al=mix(al,st2*.8,rod*pit); al=mix(al,st1,bar*pit); me=frame*me2; me=mix(me,np.zeros_like(me),pit); me=mix(me,me2,rod*pit); me=mix(me,me1,bar*pit); ro=mix(mix(K.rough,ro2,frame),np.full((N,N),.9,F),pit); ro=mix(ro,ro1,np.maximum(bar,rod)*pit); hb=np.sqrt(np.clip(1-(np.abs(u)/bw)**6,0,1)); h=K.h*(1-pit)+frame*.0015-.010*pit*(1-np.maximum(bar,rod))+.0012*hb*bar*pit-.004*rod*(1-bar)*pit; gap=np.exp(-(np.abs(fr)/.0016)**2)*.7; al=al*(1-gap)[...,None]; mud=np.clip(c.n(811,1.9,.2,.01)-.35,0,1.3)*.42*(1-pit); al=over(al,(.135,.112,.085),np.clip(mud,0,.7)); L=D(c,al,np.maximum(bed,smooth(aa,-aa,fr)),h,ro,me*(1-np.clip(mud,0,1)),1-.75*pit*(1-np.maximum(bar,rod))-.3*gap); L.sx=np.clip(L.sx,-2.2,2.2); L.sy=np.clip(L.sy,-2.2,2.2); return L
# ---------------------------------------------------------------- road paint
def paintdec(c,cov,seed,col=(.62,.615,.58),keep=.84,thick=.0016):
    w,q=worn(c,seed,keep); Y=lum(q.alb); Y=np.clip(Y/c.blur(Y,.06),.6,1.5); n=c.n(seed+3,1.7,.6,.02); a=cov*w; g=np.clip(c.n(seed+4,1.4,.5,.01,1,5)-1.0,0,1.5); al=np.array(col,F)*(Y**.35*np.exp(-.10*np.clip(n,-1,2)-.22*g))[...,None]; bead=c.n(seed+5,.4,.01,.003); return D(c,al,a*.96,a*thick+bead*.00012*a,np.clip(.62+.06*n,.3,1))
def head(cx,y,w,h): return [(cx-w/2,y+h),(cx,y),(cx+w/2,y+h)]
def rect(x0,y0,x1,y1): return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def bend(cx,y0,y1,x1,s,w):
    """stem rising from y0 (bottom) then curving to a horizontal/diagonal arm ending at (x1,y1), stroke width s across x, w = arrowhead"""
    t=np.linspace(0,1,24); P0=np.array([cx,y0]); P1=np.array([cx,y1+.10*(y0-y1)]); P2=np.array([x1,y1]); Q=((1-t)**2)[:,None]*P0+(2*t*(1-t))[:,None]*P1+(t*t)[:,None]*P2; T=np.gradient(Q,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); K=np.stack([-T[:,1],T[:,0]],1); k=(s/2*np.abs(T[:,1])+s*1.15*np.abs(T[:,0]))[:,None]; body=np.vstack([Q+K*k,(Q-K*k)[::-1]]); d=np.sign(x1-cx); return [body,[(x1,y1-w),(x1+d*.62*w*.62,y1),(x1,y1+w)]]
def arrows(c,kind):
    s=.16; P=[]; w,h=c.w,c.h
    if 'straight' in kind: cx={'straight':w/2,'straight_right':w*.32,'straight_left':w*.68}[kind]; P+=[rect(cx-s/2,1.75,cx+s/2,h-.06),head(cx,.06,.52,1.75)]
    if kind in('right','straight_right'): P+=bend(w*.32,h-.06 if kind=='right' else h*.72,1.15 if kind=='right' else h*.46,w*.66,s,.62)
    if kind in('left','straight_left'): P+=bend(w*.68,h-.06 if kind=='left' else h*.72,1.15 if kind=='left' else h*.46,w*.34,s,.62)
    return np.maximum.reduce([c.poly([p]) for p in P])
for _n,_s,_w in(('arrow_straight','straight',.75),('arrow_left','left',1.5),('arrow_right','right',1.5),('arrow_straight_right','straight_right',1.5),('arrow_straight_left','straight_left',1.5)):
    dec(_n,(_w,5.0),'alpha','ground',kind='road_paint',rot='travel',tint=True,wN=.5,desc=f'lane arrow, travel towards v=0; thermoplastic white, worn')((lambda s,w,sd: (lambda: (lambda c: paintdec(c,arrows(c,s),sd,keep=.86))(C(w,5.0))))(_s,_w,511+13*len(_n)))
def roadtext(c,text,st,gap,m=.07,kf=1.75):
    """letters stretched along the road: vertical strokes st metres wide, horizontal ones kf times thicker (perspective correction as on real lanes)"""
    L,wd=layout(text,0,0,1.,1.,gap); P=[p*[(c.w-2*m-st)/wd,c.h-2*m-st*kf]+[m+st/2,m+st*kf/2] for p in L]; d=dist_to([p/[1,kf] for p in P],N,N,c.px,c.py/kf); return smooth(st/2+c.px,st/2-c.px,d)
@dec('text_pare',(2.4,2.0),'alpha','ground',kind='road_paint',rot='travel',tint=True,wN=.5,desc='PARE (stop) lettering, read when travelling towards v=0')
def _(): c=C(2.4,2.0); return paintdec(c,roadtext(c,'PARE',.135,.64),561,keep=.85)
@dec('text_30',(1.6,2.0),'alpha','ground',kind='road_paint',rot='travel',tint=True,wN=.5,desc='30 speed numerals')
def _(): c=C(1.6,2.0); return paintdec(c,roadtext(c,'30',.155,.52),571,keep=.86)
@dec('bike_symbol',(1.2,2.2),'alpha','ground',kind='road_paint',rot='travel',tint=True,wN=.5,desc='cycle-lane bicycle and double chevron (original drawing)')
def _():
    c=C(1.2,2.2); o=np.array([.10,1.18]); th=np.linspace(0,2*math.pi,60); W1,W2=o+[.24,.62],o+[.78,.62]; R=.215; L=[np.stack([q[0]+R*np.cos(th),q[1]+R*np.sin(th)],1) for q in(W1,W2)]; B=o+[.47,.62]; S=o+[.38,.20]; H=o+[.70,.18]; f=lambda *p: np.array(p,float); L2=[f(W1,S,B,W1),f(S+[.03,.10],H+[.01,.06],B),f(H,W2),f(S-[.005,.06],S+[0,0]),f(S+[-.09,-.065],S+[.07,-.065]),f(H,H+[-.02,-.10],H+[.09,-.12],H+[.13,-.06])]; d1=c.lines(L); d2=c.lines(L2); a=np.maximum(smooth(.031,.025,d1),smooth(.027,.021,d2)); ch=[]
    for y in(.10,.50): ch.append([(.18,y+.42),(.6,y),(1.02,y+.42),(1.02,y+.60),(.6,y+.18),(.18,y+.60)])
    return paintdec(c,np.maximum(a,c.poly(ch)),581,keep=.86)
