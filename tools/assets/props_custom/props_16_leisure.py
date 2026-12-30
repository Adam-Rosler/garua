from kit import *
from parts import *
import goods
LS='leisure'; IN='industrial'; CHU='church'; SS='steel_brushed'; BK='plastic#15171a'; CH='chrome'; WN='wood_walnut'; WO='wood_oak'
AN=dict(anchored=True,lods=4)
def ring_tube(mat,c,R,r,ax='y',n=28,s=8):
    t=np.linspace(0,2*PI,max(8,seg(n,8)),endpoint=False); a,b=R*np.cos(t),R*np.sin(t); z=np.zeros_like(a); P={'y':np.c_[a,z,b],'x':np.c_[z,a,b],'z':np.c_[a,b,z]}[ax]+np.array(c); tube(mat,P,r,s,closed=True,g=False)
# ---------------------------------------------------------------- church
@prop('pew',CHU,(2.40,.98,.66),mass=62,mat='wood',cat='church',rooms=['church'],breaks=(8,'wood'),seats=[dict(pos=[round(x,2),.45,.02],yaw=0) for x in(-.9,-.3,.3,.9)],notes='congregation faces +z; kneeler for the row behind at -z',**AN)
def f():
    E=[(-.24,0),(.24,0),(.24,.06),(.205,.10),(.205,.40),(.245,.46),(.235,.56),(.165,.60),(.02,.60),(-.10,.66),(-.17,.86),(-.215,.96),(-.265,.965),(-.285,.93),(-.27,.80),(-.235,.55),(-.215,.10),(-.24,.06)]
    [prism(WN,E,s*1.20-(.04 if s>0 else 0),s*1.20+(0 if s>0 else .04),'zy',b=.006) for s in(-1,1)]; [prism('wood_walnut*0.85',circ(.045,20,-.02,.32),(1.197 if s>0 else -1.203),(1.203 if s>0 else -1.197),'zy',b=.001) for s in(-1,1)] if L()<2 else None
    prism(WN,[(.215,.415),(.225,.430),(.215,.445),(-.12,.425),(-.20,.420),(-.20,.400)],-1.16,1.16,'zy',b=.002); prism(WN,[(-.20,.46),(-.225,.46),(-.268,.90),(-.243,.90)],-1.16,1.16,'zy',b=.002); prism(WN,[(-.235,.895),(-.285,.900),(-.290,.930),(-.262,.945),(-.232,.925)],-1.18,1.18,'zy',b=.004); box(WN,-1.16,1.16,.10,.40,-.21,-.19,.001,grain='x'); box(WN,-1.16,1.16,.32,.40,.16,.18,.002,grain='x')
    # book ledge and kneeler
    box(WN,-1.16,1.16,.66,.675,-.345,-.25,.002,grain='x'); box(WN,-1.16,1.16,.675,.71,-.345,-.335,.001,grain='x'); [cb('leather'+c,x,.676,-.295,.11,.15,.028,.003) for x,c in((-.75,'#5a1a18'),(.12,'#1a2438'),(.22,'#5a1a18'),(.84,'#5a1a18'))] if L()<2 else None
    box(WN,-1.05,1.05,.10,.125,-.34,-.23,.003,grain='x') if False else (cushion('leather#5a1a18',2.10,.05,.13,0,.115,-.285,p=8,puff=.2,n=6),box(WN,-1.05,1.05,.095,.118,-.35,-.22,.002,grain='x'),[box(WN,x-.02,x+.02,0,.10,-.33,-.24,.002) for x in(-.95,0,.95)]); cbox(-1.2,1.2,0,.45,-.24,.24); cbox(-1.2,1.2,.45,.96,-.29,-.2); sup(.44,-1.1,1.1,-.15,.2)
@prop('altar',CHU,(2.30,1.72,.92),mass=640,mat='stone',cat='church',rooms=['church'],breaks=(10,'stone'),notes='congregation side +z; candles em_warm flames',**AN)
def f():
    box('marble#f2ece0',-1.05,1.05,0,.10,-.40,.40,.008); box('marble#f2ece0',-.98,.98,.10,.92,-.34,.34,.006); box('marble#f2ece0',-1.10,1.10,.92,1.0,-.44,.44,.010,bs=2); [box('marble#f2ece0',x-.05,x+.05,.12,.90,.335,.365,.004) for x in(-.88,-.32,.32,.88)]; [frame('marble#f2ece0',x0,x1,.18,.84,.335,.352,.045,.004) for x0,x1 in((-.80,-.40),(-.24,.24),(.40,.80))]
    cr_=[(-.018,.30),(.018,.30),(.018,.50),(.085,.50),(.085,.536),(.018,.536),(.018,.72),(-.018,.72),(-.018,.536),(-.085,.536),(-.085,.50),(-.018,.50)]; prism('brass',[(x,y-.16) for x,y in cr_],.340,.360,b=.003)
    LN='linen#f6f2e6'; surf(LN,lambda u,v:((u-.5)*2.08,1.004+.0012*np.sin(u*40),(v-.5)*-.90),10,4); m,rc=rect('a_textile:altar'); lo_=(rc[0],rc[1]+(rc[3]-rc[1])*.72,rc[2],rc[3])
    for sg in(-1,1): surf(LN,lambda u,v:(sg*(u-.5)*2.08,1.004-.20*(1-v),sg*(.450+.007*np.sin(u*44)*(1-v))),24,2,two=True) if sg<0 else [surf(m,lambda u,v,k=k:(-1.04+(k+u)*.52,1.004-.20*(1-v),.450+.007*np.sin((k+u)*11)*(1-v)),8,2,raw=lo_,two=True) for k in range(4)]
    surf(m,lambda u,v:((u-.5)*.86,1.0065-.352*(1-v),.4585+.004*np.sin(u*19)*(1-v)),10,2,raw=rc,two=True)
    # crucifix
    lathe('brass',[(0,1.004),(.075,1.004),(.078,1.012),(.045,1.03),(.018,1.06),(.013,1.11),(0,1.11)],24,0,0,-.18); box('wood_walnut*0.7',-.014,.014,1.10,1.68,-.189,-.171,.003); box('wood_walnut*0.7',-.15,.15,1.475,1.503,-.189,-.171,.003); f_=S.u(S.ell((0,1.545,-.158),(.016,.021,.016)),S.cap((0,1.50,-.160),(0,1.40,-.158),.022,.016),S.cap((0,1.40,-.158),(.006,1.30,-.150),.017,.012),S.cap((.006,1.30,-.150),(0,1.21,-.162),.012,.008),S.cap((0,1.495,-.162),(-.125,1.492,-.166),.010,.006),S.cap((0,1.495,-.162),(.125,1.492,-.166),.010,.006),k=.008); sdf('brass',f_,(-.14,1.19,-.19),(.14,1.58,-.13),.0045,420,key='cx') if L()<3 else None
    for s in(-1,1):
        for x,h in((s*.62,.22),(s*.82,.16)):
            lathe('brass',[(0,1.004),(.055,1.004),(.056,1.010),(.020,1.03),(.012,1.06),(.018,1.08),(.012,1.10),(.012,1.16),(.034,1.18),(.036,1.186),(0,1.186)],20,x,0,-.12); cyl('plastic#f3ecd8',.016,1.186,1.186+h,x,-.12,s=14); flame(x,1.186+h,-.12)
    with at(.30,1.006,.10,rx=0):  # book on stand
        with at(rx=28): box('wood_walnut',-.19,.19,0,.012,-.14,.14,.003); box('leather#5a1a18',-.185,.185,.012,.017,-.13,.13,.001); [surf('paper#f4eeda',lambda u,v:(s*(.004+u*.172) if s>0 else -.176+u*.172,.018+.020*np.sin((u if s>0 else 1-u)*PI*.55+.35),(v-.5)*-.245),6,1) for s in(-1,1)]; [dq('a_press:clipform',(s*.088,.0405,0),.125,.20,'+y') for s in(-1,1)] if False else None
    lathe('brass',[(0,1.005),(.042,1.005),(.044,1.010),(.012,1.03),(.010,1.07),(.018,1.08),(.010,1.09),(.034,1.12),(.042,1.16),(.043,1.20),(.041,1.20),(.030,1.13),(0,1.115)],24,-.22,0,.05); flowers(-.98,1.004,-.22); flowers(.98,1.004,-.22)
    [light((s*.72,1.42,-.12),(1,.62,.28),12,type='point',mat='em_warm') for s in(-1,1)]; cbox(-1.10,1.10,0,1.0,-.44,.44); sup(1.006,-.5,.5,-.1,.4)
def flame(x,y,z,s=1.): cyl('metal_dark*0.3',.0012,y,y+.008,x,z,s=4,b=0) if L()==0 else None; lathe('em_warm',[(0,y+.004),(.0055*s,y+.014),(.0045*s,y+.024),(0,y+.044*s)],8,x,0,z,g=False,mn=4)
def flowers(x,y,z,s=1.,cols=('#f4efe4','#e8d0d8','#f0e0a0')):
    lathe('porcelain#e8e2d4',[(0,y),(.05*s,y),(.075*s,y+.06),(.06*s,y+.13),(.045*s,y+.16),(.055*s,y+.185),(.050*s,y+.185),(.040*s,y+.16),(0,y+.15)],22,x,0,z); g=np.random.default_rng(int(abs(x*100))+3); n=34 if L()==0 else (18 if L()==1 else 8)
    a=g.uniform(0,2*PI,220); r=np.sqrt(g.uniform(0,1,220)); h=y+.195+.18*(1-r**2)*np.r_[g.uniform(.86,1,n),g.uniform(.35,1,220-n)]; Pp=np.c_[x+np.cos(a)*r*.17,h,z+np.sin(a)*r*.15]; leaves('leaf',Pp*[1,.94,1]+[0,.012,0],np.c_[np.cos(a)*.8,g.uniform(-.2,.9,220),np.sin(a)*.8],.075,('#4f7a40','#6a9a50','#3f6434'),seed=2)
    for i in range(n): c=cols[i%3]; q=Pp[i]; d=np.array([q[0]-x,.13,q[2]-z+.04]); d/=np.linalg.norm(d); rod('leaf#7a9a58',(x+(q[0]-x)*.12,y+.175,z+(q[2]-z)*.12),q+d*.045,.0016,3) if L()==0 else None; (sphere('cotton'+c,.024*(1.5 if L()>1 else 1),*(q+d*.05),8,sy=.75) if L()>0 else blossom(q+d*.05,d,.040,c,('lily','petunia')[i%2]))
_PET=dict(petunia=[(.05,.07),(.36,.42),(.78,.55),(.985,.24),(.985,-.24),(.78,-.55),(.36,-.42),(.05,-.07)],lily=[(.05,.07),(.44,.22),(.80,.14),(1.05,0),(.80,-.14),(.44,-.22),(.05,-.07)],daisy=[(.12,.04),(.62,.125),(1,.05),(1,-.05),(.62,-.125),(.12,-.04)],rose=[(.05,.12),(.55,.50),(.96,.30),(.96,-.30),(.55,-.50),(.05,-.12)])
def petals(p,d,r,c,kind,k,h,a0=0.,rad=1.):
    """one whorl of k petals of outline `kind` round axis d; h(u) = height of the petal over its length, both in petal lengths"""
    d=np.asarray(d,float); e=np.cross(d,np.eye(3)[np.argmin(np.abs(d))]); e/=np.linalg.norm(e); f=np.cross(d,e); O=np.array(_PET[kind]+[(.52,0)]); m=len(O); w=np.abs(O[:,1]).max(); V=[];N=[];F=[];C=[]; lin=srgb(c)*1.6
    for i in range(k):
        t=a0+(i+rnd(-.09,.09))*2*PI/k; o=math.cos(t)*e+math.sin(t)*f; q=np.cross(d,o); y=h(O[:,0])+.07*(O[:,1]/w)**2-.02+.035*(i%2)*O[:,0]+rnd(-.03,.03)*O[:,0]; s=r*rnd(.93,1.05); b=len(V)*0+i*m
        V.append(p+s*(O[:,:1]*rad*o+O[:,1:]*q+y[:,None]*d)); n=d*.85-o*np.gradient(h(np.linspace(0,1,9)),1/8)[(O[:,0].clip(0,1)*8).astype(int)][:,None]*.75-q*(O[:,1:]/w)*.28; N.append(n/np.linalg.norm(n,axis=1,keepdims=True))
        C.append(np.clip(lin*((.74+.36*O[:,:1].clip(0,1)) if kind in('rose','lily') else (.50+.60*O[:,:1].clip(0,1)))*rnd(.90,1.08),0,1)); F.append(np.array([(b+m-1,b+j,b+j+1) for j in range(m-2)]))
    V=np.concatenate(V);N=np.concatenate(N);F=np.concatenate(F); g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); bad=(g*N[F[:,0]]).sum(1)<0; F[bad]=F[bad][:,[0,2,1]]; emit('leaf',V,N,np.tile(O*.03+[0,.02],(k,1)),F,vc=np.concatenate(C)); return e,f
def eye(p,d,r,c,e,f,hh=.35):
    c=c if hh<1 else '#%02x%02x%02x'%tuple(int(c[i:i+2],16)*9//10 for i in(1,3,5)); q=[p+(e*math.cos(t)+f*math.sin(t))*r for t in np.arange(6)*PI/3]; emit(('soil' if hh<1 else 'leaf')+c,[p+d*r*hh]+q,[d]+[(x-p)/np.linalg.norm(x-p)*.7+d*.7 for x in q],[(0,0)]+[(.01*math.cos(t),.01*math.sin(t)) for t in np.arange(6)*PI/3],[(0,1+i,1+(i+1)%6) for i in range(6)])
def blossom(p,d,r,c,kind='petunia'):
    """one flower at p facing d, radius r (LOD0 only, 40-60 triangles)"""
    p=np.asarray(p,float); d=np.asarray(d,float)/np.linalg.norm(d); a=rnd(0,2)
    if kind=='daisy': e,f=petals(p,d,r,c,'daisy',12,lambda u:.16*u-.05*u*u,a); eye(p+d*r*.10,d,r*.25,'#ffc21e',e,f,.5)
    elif kind=='lily': e,f=petals(p,d,r,c,'lily',6,lambda u:.95*u-.72*u*u,a); [rod('leaf#c8d890',p+d*r*.05,p+d*r*.62+(e*math.cos(t)+f*math.sin(t))*r*.18,.0009,3) for t in np.arange(3)*2.1]; eye(p+d*r*.60,d,r*.10,'#a8541c',e,f)
    elif kind=='rose': petals(p,d,r,c,'rose',5,lambda u:.62*u-.16*u**3,a); petals(p+d*r*.10,d,r*.84,c,'rose',4,lambda u:.98*u,a+.6,.70); e,f=petals(p+d*r*.18,d,r*.72,c,'rose',3,lambda u:1.12*u,a+1.4,.36); eye(p+d*r*.34,d,r*.27,c,e,f,1.9)
    else: e,f=petals(p,d,r,c,'petunia',5,lambda u:.50*u-.24*u**3,a); eye(p+d*r*.06,d,r*.13,'#f0d060',e,f)
@prop('confessional',CHU,(1.86,2.42,.94),mass=210,mat='wood',cat='church',rooms=['church'],breaks=(14,'wood'),seats=[dict(pos=[0,.46,-.10],yaw=0)],notes='priest booth in the centre with curtain, kneelers left/right; node door_c (hinge y)',**AN)
def f():
    W_='wood_walnut*0.9'; D0,D1=-.45,.40; box(W_,-.92,.92,0,.10,D0,D1+.04,.004); box(W_,-.92,.92,2.10,2.20,D0,D1+.05,.010,bs=2); prism(W_,[(-.60,2.20),(.60,2.20),(.55,2.26)]+[(x,2.26+.15*math.cos(x/.55*PI/2)) for x in np.linspace(.42,-.42,seg(11,5))]+[(-.55,2.26)],D1-.02,D1+.02,b=.004); cross_(0,2.27,D1+.021,.10); box(W_,-.92,.92,.10,2.10,D0,D0+.02,0,grain='y'); [box(W_,x-.02,x+.02,.10,2.10,D0+.02,D1 if abs(x)<.5 else .10,.003,grain='y') for x in(-.90,-.36,.36,.90)]
    [frame(W_,x-.022,x+.022,.10,2.10,.0,.1) for x in()]
    for s in(-1,1): # kneeling niches with grille
        with at(s*.342,1.10,-.10,ry=90*s): frame('brass',-.13,.13,-.15,.15,.0,.0,.012) if False else None
        for sx in(-1,1): dq('steel_perf#c9a24a',(s*.36+sx*.0215,1.12,-.12),.26,.32,'+x' if sx>0 else '-x'); 
        frame_x(W_,s*.36,.95,1.29,-.27,.03,.028); box(W_,s*.63-.25,s*.63+.25,.10,.14,-.40,.10,.003); cushion('leather#5a1a18',.44,.06,.26,s*.63,.14,.0,p=6,puff=.25,n=6); box(W_,s*.63-.25,s*.63+.25,.92,.95,-.42,-.16,.004,grain='x')
        arch=[(s*.36+s*.02,1.80),(s*.90-s*.02,1.80),(s*.90-s*.02,2.10),(s*.36+s*.02,2.10)]; box(W_,min(s*.38,s*.88),max(s*.38,s*.88),1.98,2.10,.06,.10,.004,grain='x'); 
        def cur(u,v): t=1-v; return s*.63+(u-.5)*.50*(1-.30*np.sin(t*2.2)*.6)+(.0),1.97-1.35*t,.075+.018*np.sin(u*2*PI*7+s)+.006*np.sin(u*30+v*4)
        surf('velvet#6a1420',cur,28,7,two=True) if s>0 else None
        cyl('brass',.010,s*.63-.25,s*.63+.25,1.985,.075,axis='x',s=10)
    box(W_,-.34,.34,.42,.46,-.42,.02,.004); cushion('velvet#6a1420',.62,.06,.40,0,.46,-.20,p=6,puff=.2,n=6); box('em_red' if False else 'em_led_red',-.03,.03,2.02,2.05,D1+.040,D1+.046,.002)
    with node('door_c',(-.34,.10,D1),type='hinge',axis='y',range=(0,-105)): 
        frame(W_,-.338,.338,.105,2.095,D1,D1+.030,.07,.004); [frame(W_,-.27,.27,a,b,D1+.004,D1+.026,.05,.003) for a,b in((.17,.62),(.67,1.12))]; [box(W_,-.22,.22,a,b,D1+.008,D1+.022,.004,grain='y') for a,b in((.22,.57),(.72,1.07))]; box(W_,-.275,.275,.16,1.175,D1+.006,D1+.012,0,grain='y'); dq('velvet#6a1420',(0,1.60,D1+.012),.54,.88); [box(W_,-.275+i*.055-.006,-.275+i*.055+.006,1.17,2.03,D1+.012,D1+.024,.002) for i in range(1,10)] if L()<2 else None; knob('brass',.30,1.05,D1+.030,.016,.03)
    cbox(-.92,.92,0,2.2,D0,.10); cbox(-.36,.36,0,2.2,.1,D1+.03)
def cross_(x,y,z,h): w=h*.12; prism('brass',[(x-w/2,y),(x+w/2,y),(x+w/2,y+h*.60),(x+h*.30,y+h*.60),(x+h*.30,y+h*.72),(x+w/2,y+h*.72),(x+w/2,y+h),(x-w/2,y+h),(x-w/2,y+h*.72),(x-h*.30,y+h*.72),(x-h*.30,y+h*.60),(x-w/2,y+h*.60)],z,z+.008,b=.001)
def frame_x(mat,x,y0,y1,z0,z1,t): prism(mat,[(z0,y0),(z1,y0),(z1,y1),(z0,y1)],x-.025,x+.025,'zy',b=.003,holes=[[(z0+t,y0+t),(z1-t,y0+t),(z1-t,y1-t),(z0+t,y1-t)]])
# ---------------------------------------------------------------- hotel
@prop('hotel_bell',LS,(.09,.055,.09),mount='table',mass=.25,mat='metal',cat='small',rooms=['hotel','reception'],notes='node button (slide y)',knock=.5)
def f():
    lathe(BK,[(0,0),(.041,0),(.043,.002),(.043,.005),(.036,.009)],40,mn=12); lathe('brass',[(.0385,.0085),(.0405,.009),(.0412,.0115),(.0408,.016),(.0392,.0225),(.0362,.0285),(.0318,.0340),(.0262,.0385),(.0195,.0418),(.0125,.0437),(.008,.0442)],44,mn=12); lathe('brass',[(.0405,.009),(.0385,.0085),(.036,.009)],44,mn=12) if False else None
    with node('button',(0,.044,0),type='slide',axis='y',range=(0,-.003)): lathe('brass',[(.0085,.0435),(.0085,.0465),(.0072,.0492),(.004,.0505),(0,.0508)],20,mn=8)
    ccyl(.042,0,.05)
@prop('luggage_cart',LS,(1.12,1.86,.64),mass=34,mat='metal',cat='shop',rooms=['hotel','airport'],knock=60,lods=4,breaks=(5,'metal'),notes='birdcage cart; castors allow rolling')
def f():
    m='brass'; [castor(sx*.46,sz*.24,.062,.16) for sx in(-1,1) for sz in(-1,1)]; prism('wood_walnut',rrect(1.10,.62,.05,4),.16,.19,'xz',b=.003); prism('carpet#7a1420',rrect(1.06,.58,.045,4),.19,.200,'xz',b=.002); ring=rrect(1.12,.64,.06,5); tube(m,[(x,.178,z) for x,z in ring],.014,8,closed=True)
    [cyl(m,.0155,.19,1.45,sx*.47,sz*.25,s=14) for sx in(-1,1) for sz in(-1,1)]; [sphere(m,.022,sx*.47,.21,sz*.25,12) for sx in(-1,1) for sz in(-1,1)]
    for sx in(-1,1): t=np.linspace(0,PI,seg(12,6)); 
    for a in(1,-1): t=np.linspace(0,1,seg(16,7)); P=np.c_[-.47+.94*t,1.45+.36*np.sin(t*PI)**.8,a*(-.25+.50*t)]; tube(m,P,.0155,12,g=False)
    lathe(m,[(.03,1.80),(.034,1.82),(.02,1.845),(.012,1.85),(.022,1.868),(0,1.89)],16); tube(m,[(-.47,1.40,0),(.47,1.40,0)],.011,10); [tube(m,[(sx*.47,1.40,-.25),(sx*.47,1.40,.25)],.011,10) for sx in(-1,1)]
    suitcase_(-.24,.20,.02,.46,.62,.24,'#1f3a4a'); suitcase_(.26,.20,-.10,.38,.50,.20,'#a8432f',ry=6); suitcase_(.27,.20,.14,.40,.32,.18,'#c9a24a',ry=-4,soft=True); cbox(-.55,.55,0,.20,-.31,.31); [cbox(sx*.47-.02,sx*.47+.02,.2,1.5,sz*.25-.02,sz*.25+.02) for sx in(-1,1) for sz in(-1,1)]; cbox(-.47,.47,.2,.82,-.14,.14)
def suitcase_(x,y,z,w,h,d,c,ry=0,soft=False):
    with at(x,y,z,ry=ry):
        if soft: cushion('nylon'+c,w,h,d,0,0,0,p=6,puff=.12,n=8,wr=.008); [tube('leather#3a2416',[(s*w*.25,h*.7,d/2+.002),(s*w*.25,h+.08,d*.1),(-s*w*.0+s*w*.12,h+.10,d*.1)],.007,6) for s in()]; tube('leather#3a2416',cr([(-w*.22,h*.95,0),(-w*.14,h+.09,0),(w*.14,h+.09,0),(w*.22,h*.95,0)],4),.008,6,g=False); return
        r=rrect(w,h-.03,.05,4,0,(h-.03)/2+.03); prism('plastic_gloss'+c,r,-d/2,d/2,b=.018,crease=50); [box('plastic_gloss'+c+'*0.9',-w/2+.05+i*(w-.1)/6-.006,-w/2+.05+i*(w-.1)/6+.006,.07,h-.05,s*d/2-.002,s*d/2+.003,.002) for i in range(7) for s in(-1,1)] if L()<2 else None; box('metal_dark',-w/2-.001,w/2+.001,.035,h-.005,-.004,.004,0) if False else None; tube(BK,[(-.07,h-.002,0),(-.07,h+.03,0),(.07,h+.03,0),(.07,h-.002,0)],.008,8,fil=.015); [cyl('rubber',.022,sx*(w/2-.05)-.010,sx*(w/2-.05)+.010,.022,sz*(d/2-.035),axis='x',s=12) for sx in(-1,1) for sz in(-1,1)]; dq('a_stick:fragil',(w*.2,h*.7,d/2+.0035),.07,.045) if L()==0 else None
# ---------------------------------------------------------------- leisure
@prop('vending_machine',LS,(.94,1.88,.86),mass=290,mat='metal',cat='shop',rooms=['lobby','gym','hospital','street'],breaks=(12,'glass'),ld=.5,notes='snacks and drinks; keypad; em_cool strip; screen em_screen:pos',**AN)
def f():
    B='paint#c2281f'; [box(B,s*.47-(.03 if s>0 else 0),s*.47+(0 if s>0 else .03),.06,1.86,-.42,.36,.004) for s in(-1,1)]; box(B,-.44,.44,1.80,1.86,-.42,.36,.003); box(B,-.44,.44,.06,.50,-.42,.36,.002); box('metal_dark',-.44,.44,.06,1.80,-.42,-.40,0); [foot('metal_dark',sx*.40,sz*.34,.03,.06) for sx in(-1,1) for sz in(-1,1)]; box('plastic#1a1c1f',.18,.20,.50,1.80,-.38,.34,0); box('plastic#22262a',-.44,.18,.50,1.80,-.40,-.05,0)
    frame(B,-.47,.23,.46,1.86,.36,.41,.05,.005); box(B,.23,.47,.06,1.86,.36,.41,.005); box(B,-.47,.23,.06,.46,.36,.41,.005); pane(-.42,.18,.51,1.81,.385); dq('em_cool',(-.12,1.797,.20),.56,.03,'-y'); [box('alu',x-.006,x+.006,.52,1.79,.318,.346,.002) for x in(-.434,.174)]; dq('em_cool',(-.4275,1.155,.332),.016,1.24,'+x'); dq('em_cool',(.1675,1.155,.332),.016,1.24,'-x'); [light((-.12,y,.31),(.95,.98,1),260,(0,-.35,-1),'point',mat='em_cool') for y in(1.55,.95)]
    P=[('food',['papi','chifle','camote','papi']),('food',['choco','sopa','gall','choco','gelat']),('food',['chifle','camote','papi','sopa']),('drinks',['lucuma','chicha','voltaje','garza','tonica','lucuma']),('drinks',['agua','iso','agua','iso','yogur'])]
    for r,(c,ids) in enumerate(P):
        y=1.56-r*.255; box('steel_smooth',-.43,.17,y-.012,y,-.05,.27,.001); box('plastic#eef0ef',-.43,.17,y-.035,y-.002,.27,.275,0); n=len(ids)
        for i,k in enumerate(ids):
            x=-.43+(i+.5)*.60/n; fn,w,d,h=goods.STOCK[c][k]; s_=min(1.,.60/n*.92/w,.21/h)
            goods.FLAT[0]=L()>=2; goods.LITE[0]=True; n0=len(K().parts)
            for q in range(2 if L()==0 else 1):
                    with at(x,y,.24-d*s_/2-q*.09,s=s_),(keep() if L()>=2 else bias(1 if q else 0)): fn(0,0,0)
            goods.FLAT[0]=False; goods.LITE[0]=False
            for p in K().parts[n0:]: p['fix']=L()>=2
            if L()<1: t=np.linspace(0,1,26); tube('steel_smooth',np.c_[x+.030*np.cos(t*2*PI*4),y+.034+.030*np.sin(t*2*PI*4),.0+.26*t],.0016,3,g=False)
            text('plastic#c0201a',f'{chr(65+r)}{i+1}',.013,.0006,x,y-.026,.2751) if L()==0 else None
    box('plastic#0c0d0e',-.38,.14,.18,.38,.405,.4115,.004); box('plastic#2a2d30',-.36,.12,.20,.36,.411,.418,.006); text('plastic#8a8e90','EMPUJE',.022,.001,-.12,.27,.418) if L()<2 else None
    dq('a_panel:keypad',(.35,1.20,.4105),.12,.145); dq('em_screen:pos',(.35,1.38,.4105),.15,.10); box(SS,.28,.42,1.00,1.08,.41,.416,.002); box('plastic#050505',.31,.39,1.035,1.042,.416,.4166,0); box('em_led_green',.395,.41,1.05,1.06,.416,.418,0); box('plastic#0c0d0e',.28,.42,.80,.90,.405,.4115,.004); [dq('a_stick:jaloo',(.35,.62,.4105),.15,.07)] ; text('paint#f6efe0','ANTOJO',.085,.006,-.12,1.815,.4105,font='Lobster') if False else text('paint#f6efe0','ANTOJO',.044,.004,.35,1.60,.41,font='Lobster') if L()<2 else None
    dq('a_panel:ventblack',(0,.30,-.4205),.6,.2,'-z'); cbox(-.47,.47,0,1.86,-.42,.41)
@prop('arcade_cabinet',LS,(.68,1.78,.86),mass=95,mat='wood',cat='shop',rooms=['arcade','bar'],breaks=(8,'wood'),notes='screen em_screen:arcade; marquee em_ads-like atlas a_games under em light',**AN)
def f():
    SD=[(-.40,0),(.30,0),(.30,.10),(.27,.14),(.27,.74),(.42,.84),(.42,.92),(.20,1.02),(.06,1.38),(.10,1.44),(.24,1.50),(.24,1.72),(.18,1.77),(-.32,1.77),(-.40,1.66)]; m,rc=rect('a_games:arc_side')
    for s in(-1,1): x=s*.32; prism('plastic_gloss#14161a',SD,x-.012,x+.012,'zy',b=.002); a=.0130; zs=[p[0] for p in SD];ys=[p[1] for p in SD]; t=np.array(earcut(SD)).reshape(-1,3); V=np.array([(x+s*a,q[1],q[0]) for q in SD]); uv=[((rc[0]+(rc[2]-rc[0])*(((.42-q[0]) if s>0 else (q[0]+.40))/.82)),rc[1]+(rc[3]-rc[1])*(1-q[1]/1.77)) for q in SD]; c=np.cross(V[t[:,1]]-V[t[:,0]],V[t[:,2]]-V[t[:,0]])[:,0]*s; t[c<0]=t[c<0][:,[0,2,1]]; emit(m,V,[(s,0,0)]*len(V),uv,t,raw=True)
    B='paint#17191d'; box(B,-.31,.31,.0,.10,-.38,.28,.002); box(B,-.31,.31,.10,.76,.235,.255,.002); box(B,-.31,.31,.05,1.70,-.39,-.37,0); 
    def slab(a,b,t,mat): d=np.array([b[0]-a[0],b[1]-a[1]]); l=np.linalg.norm(d); ang=math.degrees(math.atan2(d[1],d[0])); return a,l,ang
    # control panel plane from (.27,.76) up over (.42,.86)->(.20,1.0)
    prism(B,[(.255,.74),(.405,.835),(.405,.905),(.19,1.00),(.19,.96)],-.308,.308,'zy',b=.002); a=math.degrees(math.atan2(.095,.215))
    with at(0,.956,.298,rx=a): 
        dq('a_games:arc_ctrl',(0,.0022,0),.60,.215,'+y')
        for s in(-1,1): 
            lathe(BK,[(.026,.002),(.024,.006),(.010,.010)],18,s*.20,0,-.0); cyl('steel_smooth',.005,.006,.055,s*.20,0,s=8); sphere('plastic_gloss#d0201a' if s<0 else 'plastic_gloss#1f5fc0',.018,s*.20,.068,0,16)
            [lathe('plastic_gloss'+c,[(.0155,.002),(.0155,.008),(.012,.010),(.011,.014),(0,.015)],16,s*.20+.055+i%3*.036-(.0 if s<0 else .16),0,-.02+(i//3)*.040) for i,c in enumerate(('#e8c020','#d0201a','#2aa04a','#f0f0ea','#1f5fc0','#e07a1a'))]
        [lathe('plastic_gloss#f0f0ea',[(.011,.002),(.011,.008),(0,.010)],14,x,0,-.080) for x in(-.03,.03)]
    # screen
    a=math.degrees(math.atan2(.14,.36)); 
    with at(0,1.20,.105,rx=-a): box('plastic_gloss#08090a',-.308,.308,-.19,.19,-.02,.0,.002); dq('em_screen:arcade',(0,.0,.0004),.50,.345); frame('plastic#101114',-.306,.306,-.19,.19,.0,.012,.045,.003)
    box(B,-.308,.308,1.385,1.41,.02,.22,.001) if False else prism(B,[(.075,1.385),(.10,1.385),(.235,1.45),(.235,1.50),(.10,1.44)],-.308,.308,'zy',b=.001); box(B,-.31,.31,1.735,1.765,-.385,.215,.002); dq('a_panel:ventblack',(0,1.45,.17),.36,.05,(0,-.86,.5)); prism('plastic#0e0f11',[(.215,1.50),(.232,1.50),(.232,1.72),(.215,1.72)],-.308,.308,'zy',b=.001); dq('em_glow',(0,1.61,.2322),.60,.17); dq('a_games:arc_marq',(0,1.61,.2335),.60,.20) if False else marquee()
    box('metal_dark',-.13,.13,.24,.60,.255,.262,.003); [ (box('plastic#101113',x-.045,x+.045,.42,.54,.262,.268,.004),box('em_led_red',x-.025,x+.025,.46,.50,.268,.271,.002),box('plastic#000',x-.004,x+.004,.515,.532,.268,.2686,0)) for x in(-.06,.06)]; cyl(CH,.010,.262,.268,.0,.30,axis='z',s=12); light((0,1.25,.40),(.7,.8,1),160,(0,0,1),'point',mat='em_screen'); cbox(-.33,.33,0,1.77,-.40,.25); cbox(-.33,.33,.74,1.0,.2,.42)
def marquee(): dq('a_games:arc_marq',(0,1.61,.2330),.60,.165,off=.001)
@prop('slot_machine',LS,(.60,1.72,.68),mass=110,mat='metal',cat='shop',rooms=['casino'],breaks=(8,'metal'),seats=None,notes='node lever (hinge x); screen em_screen:slot_a',**AN)
def f():
    B='lacquer#5a0f16'; prism(B,[(-.32,0),(.18,0),(.18,.62),(.32,.70),(.32,.78),(.14,.90),(.08,1.40),(.08,1.46),(-.32,1.46)],-.27,.27,'zy',b=.006); [box('brass',s*.272-.004,s*.272+.004,0,1.46,.06,.075,.001) for s in()]; tube('brass',[(-.272,.02,.185),(-.272,.62,.185),(-.272,.71,.325),(-.272,.78,.325),(-.272,.90,.145),(-.272,1.40,.085)],.007,6); tube('brass',[(.272,.02,.185),(.272,.62,.185),(.272,.71,.325),(.272,.78,.325),(.272,.90,.145),(.272,1.40,.085)],.007,6)
    prism(B,[(-.27,1.46),(.27,1.46)]+[(.27*math.cos(a),1.50+.20*math.sin(a)) for a in np.linspace(0,PI,seg(18,8))],-.10,.10,b=.006); prism('em_glow',[(.235*math.cos(a),1.50+.165*math.sin(a)) for a in np.linspace(0,PI,seg(18,8))]+[(-.235,1.478),(.235,1.478)],.098,.104,b=0) if False else dq('a_games:slot_top_a',(0,1.560,.1035),.285,.16); [sphere('em_warm',.011,.25*math.cos(a),1.50+.18*math.sin(a),.104,8) for a in np.linspace(.1,PI-.1,13)] if L()<2 else None; cyl('em_led_white' if False else 'em_red',.028,1.70,1.76,0,0,s=16) if False else lathe('plastic_gloss#e8a020',[(.03,1.695),(.032,1.70),(.030,1.74),(.018,1.755),(0,1.757)],18)
    a=math.degrees(math.atan2(.06,.50))
    with at(0,1.14,.113,rx=-a): box('brass',-.225,.225,-.175,.205,0,.010,.004); box('plastic_gloss#060708',-.212,.212,-.163,.193,.008,.0115,.001); dq('em_screen:slot_a',(0,.015,.0116),.40,.335)
    a=math.degrees(math.atan2(.12,.18))
    with at(0,.842,.232,rx=a): box('plastic#17181a',-.24,.24,-.004,.004,-.085,.085,.003); [ (box('plastic_gloss'+c,x-.036,x+.036,.004,.012,-.03,.03,.004)) for x,c in((-.18,'#f0f0ea'),(-.09,'#e8c020'),(0,'#e8c020'),(.09,'#2aa04a'))]; lathe('plastic_gloss#d0201a',[(.036,.004),(.036,.012),(.028,.018),(0,.019)],22,.185,0,0)
    prism('steel_smooth',[(.18,.50),(.29,.52),(.30,.58),(.285,.58),(.275,.54),(.18,.52)],-.20,.20,'zy',b=.002); box(SS,-.17,.17,.12,.44,.18,.186,.004); dq('a_games:slot_top_b',(0,.28,.1865),.30,.24)
    with node('lever',(.272,.86,.02),type='hinge',axis='x',range=(0,70)): lathe(CH,[(.040,.272),(.040,.292),(.026,.300),(0,.300)],20,.86,.02,0,axis='x') if False else cyl(CH,.038,.270,.298,.86,.02,axis='x',s=20); tube(CH,[(.290,.86,.02),(.318,.92,.02),(.322,1.22,.02)],.011,10,fil=.02); sphere('plastic_gloss#d0201a',.030,.322,1.245,.02,18)
    light((0,1.2,.35),(1,.75,.6),150,(0,0,1),'point',mat='em_screen'); cbox(-.27,.27,0,1.46,-.32,.2); cbox(-.27,.27,.62,.9,.18,.32)
@prop('pool_table',LS,(2.62,.84,1.48),mass=420,mat='wood',cat='shop',rooms=['bar','games'],breaks=(12,'wood'),notes='8 ft table; balls are separate nodes ball_0..15 (sphere r=.0286)',**AN)
def f():
    W_='wood_walnut'; X,Z=1.12,.56; R_=.135; box(W_,-X-.10,X+.10,.52,.74,-Z-.10,Z+.10,.008,grain='x') if False else None
    for s in(-1,1): box(W_,-X-.10,X+.10,.55,.755,s*(Z+.115)-.02,s*(Z+.115)+.02,.006,grain='x'); box(W_,s*(X+.115)-.02,s*(X+.115)+.02,.55,.755,-Z-.10,Z+.10,.006,grain='z')
    box('metal_dark',-X-.09,X+.09,.60,.735,-Z-.09,Z+.09,0); dq('velvet#1f6a4a',(0,.7555,0),2*X+.06,2*Z+.06,'+y'); 
    pk=[(sx*(X+.015),sz*(Z+.015)) for sx in(-1,1) for sz in(-1,1)]+[(0,sz*(Z+.045)) for sz in(-1,1)]
    # rails: 6 segments with cushion noses
    def rail(p0,p1,n):
        d=np.array(p1)-np.array(p0); l=np.linalg.norm(d); a=math.degrees(math.atan2(-d[1],d[0])); c=(np.array(p0)+p1)/2
        with at(c[0],0,c[1],ry=a): prism(W_,[(.055,.755),(.155,.750),(.155,.795),(.055,.802)],-l/2,l/2,'zy',b=.004); prism('velvet#1f6a4a',[(.055,.756),(.055,.802),(.012,.795),(.0,.785),(.016,.756)],-l/2+.012,l/2-.012,'zy',b=.001); [cyl('plastic_gloss#f0ead8',.005,.7985,.8005,-l/2+(i+1)*l/4,.105,s=10,b=0) for i in range(3)] if L()==0 else None
    for sz in(-1,1):
        for sx in(-1,1): a,b=(sx*(X-.075),sz*Z),(sx*.065,sz*Z); rail(*((a,b) if sx*sz<0 else (b,a)),0)
    for sx in(-1,1): a,b=(sx*X,(Z-.075)),(sx*X,-(Z-.075)); rail(*((a,b) if sx>0 else (b,a)),0)
    for i,(x,z) in enumerate(pk): 
        r=.062; lathe('plastic#050505',[(.0,.66),(r,.66),(r,.760)][::-1],20,x,0,z,g=False); lathe('leather#1a1410',[(r+.0,.752),(r+.030,.758),(r+.034,.800),(r+.010,.806),(r,.798),(r,.752)],22,x,0,z); 
        if L()<2: T=[(x+math.cos(t)*r*k,y,z+math.sin(t)*r*k) for k,y in()]; loft('net#2a2018',[[(x+math.cos(t)*r*k,y,z-math.sin(t)*r*k) for t in np.arange(12)*PI/6] for y,k in((.755,1.0),(.66,.92),(.60,.55),(.585,.1))][::-1],False,False)
    for sx in(-1,1):
        for sz in(-1,1): P=[(.085,.0),(.085,.05),(.055,.07),(.075,.12),(.060,.30),(.080,.46),(.095,.50),(.095,.56)]; loft(W_,[[(sx*.86+a*r/.095,y,sz*.40-b*r/.095) for a,b in rrect(.19,.19,.03,2)] for r,y in P],True,True,crease=30)
    col=['#f4f0e2','#e8b818','#1f3f9a','#c8201a','#5a2a7a','#e06a1a','#1a6a3a','#6a1418','#101112','#e8b818','#1f3f9a','#c8201a','#5a2a7a','#e06a1a','#1a6a3a','#6a1418']; r=.0286; P=[(-.62,.0)]; 
    for row in range(5): P+=[(.55+row*r*1.74,(k-row/2)*2.02*r) for k in range(row+1)]
    o=[0,1,9,2,10,8,3,11,4,12,5,13,6,14,7,15]
    for j,(x,z) in enumerate(P):
        i=o[j]
        with node(f'ball_{i}',(x,.7555+r,z),type='free',axis='y'): 
            if i<9: sphere('plastic_gloss'+col[i],r,x,.7555+r,z,18)
            else: lathe('plastic_gloss#f4f0e2',[(r*math.cos(math.radians(a)),r*math.sin(math.radians(a))) for a in np.linspace(-90,-32,4)],18,x,.7555+r,z); lathe('plastic_gloss'+col[i],[(r*math.cos(math.radians(a)),r*math.sin(math.radians(a))) for a in np.linspace(-32,32,5)],18,x,.7555+r,z); lathe('plastic_gloss#f4f0e2',[(r*math.cos(math.radians(a)),r*math.sin(math.radians(a))) for a in np.linspace(32,90,4)],18,x,.7555+r,z)
    for z0,a in((-.18,7),(.30,-4)): 
        with at(-.35,.808,z0,ry=a): _cue()
    cb('plastic#2f6fb0',.40,.803,-.665,.026,.024,.026,.002); cbox(-1.26,1.26,.55,.80,-.70,.70); [cbox(sx*.86-.1,sx*.86+.1,0,.55,sz*.4-.1,sz*.4+.1) for sx in(-1,1) for sz in(-1,1)]; sup(.7555,-X,X,-Z,Z)
def _cue(l=1.45):
    rod('wood_light',(-.05,.0,0),(-.05+l*.5,.004,0),.0095,10,r2=.006); rod('wood_walnut*0.6',(-.05,0,0),(-.05-l*.48,-.0,0),.0095,10,r2=.0145); rod('plastic#f0ead8',(-.05+l*.5,.004,0),(-.05+l*.515,.004,0),.006,8,r2=.0058); 
@prop('roulette_table',LS,(2.70,1.02,1.40),mass=260,mat='wood',cat='shop',rooms=['casino'],breaks=(10,'wood'),notes='node wheel (spin y) with child ball; croupier side -z',**AN)
def f():
    W_='wood_walnut'; O=rrect(2.60,1.30,.16,6); prism(W_,O,.70,.80,'xz',b=.008); prism('leather#2a1512',rrect(2.68,1.38,.19,6),.795,.845,'xz',b=.018,holes=[rrect(2.40,1.10,.10,5)]); m,rc=rect('a_games:felt'); dq('velvet#14523a',(0,.8010,0),2.42,1.12,'+y'); dq('a_games:felt',(.35,.8018,.0),1.62,.98,'+y')
    for x in(-.85,.85): lathe(W_,[(.30,0),(.31,.02),(.29,.06),(.14,.12),(.10,.20),(.12,.45),(.18,.60),(.30,.70)],30,x,0,0) if True else None
    X=-.84; lathe(W_,[(.36,.80),(.41,.815),(.425,.86),(.42,.90),(.405,.912),(.385,.905),(.355,.872),(.300,.852)],44,X,0,0); [box('brass',X+.352*math.cos(a)-.012,X+.352*math.cos(a)+.012,.868,.874,.352*math.sin(a)-.004,.352*math.sin(a)+.004,.001) for a in np.arange(8)*PI/4+.2] if L()<2 else None
    with node('wheel',(X,.85,0),type='spin',axis='y',rpm=20):
        n=seg(74,20); mw,r=rect('a_games:wheel'); 
        a=np.arange(n)*2*PI/n; V=[(X,.856,0)]+[(X+.300*math.cos(t),.848,.300*math.sin(t)) for t in a]; uc,vc=(r[0]+r[2])/2,(r[1]+r[3])/2; ru,rv=(r[2]-r[0])/2,(r[3]-r[1])/2; uv=[(uc,vc)]+[(uc+ru*math.cos(t)*.995,vc+rv*math.sin(t)*.995) for t in a]; emit(mw,V,[(0,1,0)]*len(V),uv,[(0,1+(i+1)%n,1+i) for i in range(n)],raw=True)
        lathe('brass',[(.055,.856),(.05,.875),(.022,.888),(.016,.935),(.026,.945),(.028,.955),(.012,.965),(.018,.985),(0,1.0)],24,X,0,0); [tube('brass',[(X+.018*math.cos(t),.925,.018*math.sin(t)),(X+.10*math.cos(t),.925,.10*math.sin(t))],.006,8) for t in np.arange(4)*PI/2]; [sphere('brass',.012,X+.105*math.cos(t),.925,.105*math.sin(t),10) for t in np.arange(4)*PI/2]
        if L()<2: [box('brass',-.0008,.0008,.850,.862,.205,.245,0) if False else None for i in range(37)]; [emit('brass',[(X+math.cos(t)*.215,.853,math.sin(t)*.215),(X+math.cos(t)*.245,.850,math.sin(t)*.245),(X+math.cos(t)*.245,.862,math.sin(t)*.245),(X+math.cos(t)*.215,.864,math.sin(t)*.215)]*2,[(-math.sin(t),0,math.cos(t))]*4+[(math.sin(t),0,-math.cos(t))]*4,[(0,0)]*8,[(0,1,2),(0,2,3),(4,6,5),(4,7,6)]) for t in np.arange(37)*2*PI/37]
        with node('ball',(X+.228,.862,0),'wheel',type='free',axis='y'): sphere('plastic_gloss#f6f4ee',.0095,X+.228,.862,0,12)
    def chips(x,z,n,c): 
        for i in range(n if L()<2 else 1): h=.0034*(1 if L()<2 else n); lathe('plastic_gloss'+c,[(0,0),(.0195,0),(.0195,h),(0,h)],16,x+rnd(-.0007,.0007),.802+i*.0035,z+rnd(-.0007,.0007),crease=40,mn=8)
    if L()<3: [chips(x,z,n,c) for x,z,n,c in((.10,-.10,6,'#c0201a'),(.38,.05,4,'#1f4fa8'),(.62,-.22,9,'#1a1c1e'),(.86,.20,3,'#2a8a4a'),(-.25,-.40,14,'#c0201a'),(-.20,-.40,12,'#1f4fa8'),(-.15,-.40,16,'#e8b818'),(-.10,-.40,9,'#1a1c1e'),(1.0,.42,8,'#c0201a'),(1.05,.42,6,'#e8b818'))]
    cbox(-1.34,1.34,.70,.845,-.69,.69); [ccyl(.31,0,.7,x,0) for x in(-.85,.85)]; cbox(X-.42,X+.42,.84,.92,-.42,.42)
@prop('art_easel',LS,(.72,1.72,.72),mass=4.5,mat='wood',cat='home',rooms=['studio','gallery','school'],knock=5,breaks=(5,'wood'),notes='canvas a_press:art_b; swap uv/material at runtime for other art')
def f():
    W_='wood_light'; T=(0,1.68,-.05); 
    for s in(-1,1): tube(W_,[(s*.30,.0035,.28),(s*.035,1.62,-.03)],sec=rrect(.034,.018,.003,1),up=(0,0,1))
    tube(W_,[(0,.0045,-.42),(0,1.56,-.055)],sec=rrect(.018,.034,.003,1),up=(1,0,0)); tube(W_,[(0,.40,.20),(0,1.70,-.035)],sec=rrect(.034,.018,.003,1),up=(0,0,1)) if False else tube(W_,[(0,.30,.232),(0,1.70,-.030)],sec=rrect(.036,.018,.003,1),up=(0,0,1)); lean=math.degrees(math.atan2(.262,1.40)); z_=lambda y: .232-(y-.30)*.187
    box(W_,-.25,.25,.34,.365,z_(.35)-.012,z_(.35)+.012,.003); 
    with at(0,.66,z_(.66)+.004,rx=-lean): box(W_,-.32,.32,-.012,.010,.0,.065,.003); box(W_,-.32,.32,.010,.022,.055,.065,.002); box('canvas#efe8d8',-.30,.30,.010,.79,.010,.034,.002); dq('a_press:art_b',(0,.40,.0342),.594,.774); box(W_,-.05,.05,.785,.82,.004,.050,.003); [box('plastic#e8e4d8',sx*.30-.0005,sx*.30+.0005,y-.002,y+.002,.018,.024,0) for sx in() for y in()]
    if L()<2: [tube('plastic_gloss'+c,[(x,.675,z_(.66)+.055),(x+.06,.681,z_(.66)+.058)],.007,8) for x,c in((-.28,'#d8dcdc'),(-.18,'#d8dcdc'),(.20,'#d8dcdc'))]; cyl('brass',.010,.02,.05,0,1.52,axis='z',s=10) if False else None
    cbox(-.32,.32,0,1.7,-.4,.3)
# ---------------------------------------------------------------- industrial
@prop('car_lift',IN,(3.40,3.62,1.10),mass=780,mat='metal',cat='industrial',rooms=['garage'],lods=4,anchored=True,breaks=(6,'metal'),notes='two-post lift; nodes carriage_l/carriage_r (slide y 0..1.75) with child arms arm_* (hinge y)')
def f():
    m='paint_aged#c4281e'; Y=3.40
    for s,nm in((-1,'carriage_l'),(1,'carriage_r')):
        X=s*1.52; box(m,X-.20,X+.20,0,.022,-.42,.42,.003); [screw('steel_smooth',X+dx,.022,dz,.014,'y',hexa=True) for dx in(-.16,.16) for dz in(-.36,.0,.36)]
        C=[(-.14,-.14),(.14,-.14),(.14,.14),(.045,.14),(.045,.11),(.108,.11),(.108,-.108),(-.108,-.108),(-.108,.11),(-.045,.11),(-.045,.14),(-.14,.14)]; 
        with at(X,0,0,ry=-90*s): prism(m,C[::1],.022,Y,'xz',b=0 if L()>1 else .003); box('hazard' if False else 'paint#1a1c1e',-.1405,-.1395,0,0,0,0) if False else None; [dq('a_signs:hazard',(sx*.1405,1.15,0),.24,.40,'+x' if sx>0 else '-x') for sx in(-1,1)]
        [prism(m,[(.14,.022),(.32,.022),(.14,.34)],sz*.13-.006,sz*.13+.006,'xy',b=.001,o=(X,0,0)) if s>0 else prism(m,[(-.14,.022),(-.32,.022),(-.14,.34)][::-1],sz*.13-.006,sz*.13+.006,'xy',b=.001,o=(X,0,0)) for sz in(-1,1)] if False else None
        with node(nm,(X,.12,0),type='slide',axis='y',range=(0,1.75)):
            box('metal_dark',X-s*.0-.10,X+.10,.08,.80,-.095,.10,.004); IX=X-s*.20; box(m,min(IX-.05,IX+.06),max(IX-.05,IX+.06),.09,.27,-.20,.20,.006)
            for z,an,l in((.16,40,.95),(-.16,-40,.95)):
                with node(f'arm_{"l" if s<0 else "r"}{"f" if z>0 else "b"}',(IX,.17,z),nm,type='hinge',axis='y',range=(-60,60)):
                    with at(IX,.17,z,ry=(180 if s>0 else 0)+(-an if s<0 else an)): box(m,0,l*.62,-.045,.045,-.055,.055,.005); box('metal_dark',l*.55,l,-.032,.032,-.040,.040,.003); cyl('steel_smooth',.035,-.075,.075,0,0,s=16); lathe('rubber',[(.0,.034),(.055,.034),(.060,.040),(.060,.075),(.055,.080),(0,.080)],20,l-.05,0,0); cyl('steel_smooth',.025,-.05,.034,l-.05,0,s=14)
    box(m,-1.62,1.62,Y,Y+.14,-.11,.11,.004); box('steel_smooth',1.68,1.80,1.20,1.80,-.10,.10,.004) if False else None; X=1.52; box('metal_dark',X+.14,X+.30,1.10,1.60,-.12,.12,.006); lathe('paint#2a3a4a',[(.075,1.60),(.08,1.61),(.08,1.86),(.06,1.89),(0,1.89)],20,X+.22,0,0); box('plastic#d8c01a',X+.15,X+.29,1.42,1.54,.12,.150,.004); [cyl('plastic_gloss'+c,.018,.150,.164,X+.19+i*.06,1.48,axis='z',s=14) for i,c in enumerate(('#1a8a3a','#c0201a'))]; tube('rubber',cr([(X+.20,1.10,0),(X+.18,.8,.02),(X+.14,.5,.05)],4),.010,6,g=False)
    [cbox(s*1.52-.2,s*1.52+.2,0,3.4,-.15,.15) for s in(-1,1)]; cbox(-1.62,1.62,3.4,3.54,-.11,.11)
@prop('pallet_boxes',IN,(1.22,1.32,1.02),mass=165,mat='wood',cat='industrial',rooms=['warehouse','loading','shop'],knock=500,lods=4,breaks=(14,'wood'))
def f():
    W_='wood_pine*0.9'; pallet_(0,0,0); g=rng(); y=.146
    for r in range(3 if L()<3 else 1):
        if L()>=2 and r==0: box('cardboard',-.58,.58,y,y+1.14,-.48,.48,.006); [dq(k,(x,y+h,.4815),.16,.11) for k,x,h in(('a_stick:fragil',-.3,.25),('a_stick:envio',.28,.62))]; break
        for i in range(3):
            for j in range(2):
                x=-.388+i*.388+g.uniform(-.006,.006); z=-.24+j*.48+g.uniform(-.006,.006); h=.38
                if r==2 and i==2 and j==0: continue
                with at(x,y+r*h,z,ry=g.uniform(-1.6,1.6)): carton(.378,.374,.468,k=(i+j*2+r)%4)
    if L()==0: [box('plastic#2a6a4a',x-.0065,x+.0065,y+.002,y+1.141,sz*.4845-.0006,sz*.4845+.0006,0) for x in(-.19,.19) for sz in(-1,1)]
    cbox(-.6,.6,0,y+1.14,-.5,.5); sup(y+1.14,-.55,.15,-.45,.45)
def carton(w,h,d,k=0):
    box('cardboard'+('','#e8d8c0','','#f0e8d8')[k%4],-w/2,w/2,0,h,-d/2,d/2,.004,cell=9); 
    if L()<2: box('plastic#c9a068',-.026,.026,h*.80,h+.0008,d/2-.001,d/2+.0008,0); box('plastic#c9a068',-.026,.026,h-.0002,h+.0009,-d/2,d/2,0); [dq(('a_stick:fragil','a_stick:envio','a_panel:serial','a_stick:vuela')[(k+q)%4],(sx*.10,h*.38,s*(d/2+.0004)),.11,.075,'+z' if s>0 else '-z') for q,(s,sx) in enumerate(((1,.0+.6),(-1,-.6)))]
def pallet_(x,y,z):
    W_='wood_pine*0.85'
    with at(x,y,z): 
        [box(W_,-.60,.60,.122,.144,-.50+i*.1535,-.50+i*.1535+.079 if i else -.421,.002,grain='x') for i in range(7)] if L()<3 else box(W_,-.6,.6,.10,.144,-.5,.5,0); 
        if L()<3: [box(W_,sx*.527-.072,sx*.527+.072,.10,.122,-.50,.50,.002,grain='z') for sx in(-1,0,1)]; [box(W_,sx*.527-.072,sx*.527+.072,.022,.10,sz*.43-.07,sz*.43+.07,.002) for sx in(-1,0,1) for sz in(-1,0,1)]; [box(W_,-.60,.60,0,.022,sz*.43-.05,sz*.43+.05,.002,grain='x') for sz in(-1,0,1)]
@prop('forklift',IN,(1.12,2.12,2.66),mass=2600,mat='metal',cat='industrial',rooms=['warehouse','port','loading'],lods=4,anchored=True,breaks=(8,'metal'),seats=[dict(pos=[0,1.02,-.28],yaw=0)],notes='forks towards +z; nodes carriage (slide y 0..1.6, forks), steer (spin), wheel_fl/fr/bl/br (spin x); beacon em_amber')
def f():
    Yc='paint_aged#e0a018'; B='paint#24282c'
    # body
    P=[(-1.02,.28),(-.60,.20),(.42,.20),(.55,.32),(.55,.62),(.30,.66),(.22,.62),(-.18,.62),(-.30,.72),(-.92,.98),(-1.06,.92),(-1.12,.60)]; prism(Yc,P,-.44,.44,'zy',b=.02,crease=30); sdf(B,S.box((0,.66,-.98),(.52,.42,.18),.10),(-.56,.20,-1.20),(.56,1.12,-.76),.02,420,key='cw') if L()<3 else box(B,-.52,.52,.24,1.08,-1.16,-.80,.02); box('metal_dark',-.42,.42,.62,.64,-.18,.50,.002); [box('metal_dark',s*.47-.07,s*.47+.07,.34,.36,.0,.40,.003) for s in(-1,1)]; dq('a_signs:hazard',(0,.86,-1.1615),.9,.10,'-z'); dq('a_panel:ventblack',(0,.62,-1.1615),.5,.26,'-z')
    # wheels
    for s in(-1,1):
        for z,r,w,nm in((.62,.32,.20,'f'),(-.68,.25,.17,'b')):
            with node(f'wheel_{nm}{"l" if s>0 else "r"}',(s*.46,r,z),type='spin',axis='x',rpm=0): wheel('rubber','paint#e8e4d8',r,w,s*.46,r,z)
    # seat, dash, wheel, levers
    cushion('leather#17181a',.46,.13,.44,0,.92,-.28,p=5,puff=.2,n=8); 
    with at(0,1.0,-.48,rx=-12): cushion('leather#17181a',.44,.46,.11,0,0,0,p=5,puff=.12,n=8)
    prism(B,[(.30,.62),(.50,.62),(.46,1.02),(.38,1.06),(.32,1.0)],-.36,.36,'zy',b=.01); tube(B,[(0,.98,.36),(0,1.14,.22)],.022,10)
    with node('steer',(0,1.15,.21),type='spin',axis='y',rpm=0):
        with at(0,1.15,.21,rx=-50+90): ring_tube(BK,(0,0,0),.165,.013,'y'); [tube(BK,[(0,0,0),(.16*math.cos(a),0,.16*math.sin(a))],.010,6) for a in(PI/2,PI/2+2.1,PI/2-2.1)]; lathe(BK,[(.04,-.02),(.04,.01),(0,.018)],16); sphere(BK,.022,.13,.035,.09,10)
    [ (tube('steel_smooth',[(.20+i*.05,1.0,.38),(.21+i*.05,1.16,.33)],.006,6),sphere('plastic_gloss'+c,.017,.21+i*.05,1.17,.327,10)) for i,c in enumerate(('#c0201a','#1a1c1e','#1a1c1e'))] if L()<2 else None
    # overhead guard
    for s in(-1,1): tube(B,[(s*.46,.62,.42),(s*.46,1.40,.36),(s*.43,2.02,.10),(s*.43,2.06,-.62),(s*.46,1.30,-.86),(s*.46,.95,-.90)],sec=rrect(.05,.05,.008,1),up=(1,0,0),fil=.10)
    [tube(B,[(-.43,2.055,z),(.43,2.055,z)],sec=rrect(.035,.05,.006,1),up=(0,1,0)) for z in np.linspace(.04,-.60,7)]; lathe('em_amber',[(.045,2.085),(.05,2.09),(.045,2.16),(.02,2.18),(0,2.18)],18,.30,0,-.62,raw=rect('a_panel:led')[1]) if False else lathe('em_led_amber',[(.045,2.085),(.05,2.09),(.045,2.16),(.02,2.18),(0,2.18)],18,.30,0,-.62); lathe(BK,[(.055,2.06),(.055,2.088)],18,.30,0,-.62); light((.30,2.13,-.62),(1,.55,.08),200,type='point',mat='em_led_amber')
    [ (box(B,s*.36-.055,s*.36+.055,1.74,1.86,.235,.29,.01),dq('em_lamp',(s*.36,1.80,.2905),.085,.095)) for s in(-1,1)]; [light((s*.36,1.80,.31),(1,.95,.86),900,(0,-.25,1),'spot',60,mat='em_lamp') for s in(-1,1)]
    # mast
    for s in(-1,1): box(B,s*.33-.045,s*.33+.045,.10,2.10,.86,.96,.004); box('steel_smooth',s*.25-.030,s*.25+.030,.12,2.04,.88,.95,.003); cyl('steel_smooth',.030,.16,1.90,s*.18,.86,s=14); tube(B,[(s*.30,.36,.45),(s*.30,.50,.90)],.03,10)
    [box(B,-.33,.33,y,y+.08,.865,.955,.004) for y in(.12,1.05,2.02)]; [box('metal_dark',x-.012,x+.012,.40,1.98,.90,.92,0) for x in(-.05,.05)]
    with node('carriage',(0,.10,.98),type='slide',axis='y',range=(0,1.6)):
        [box(B,-.50,.50,y,y+.08,.97,1.01,.004) for y in(.20,.52)]; [box(B,x-.02,x+.02,.28,.52,.97,1.01,.003) for x in(-.48,0,.48)]; [box(B,x-.012,x+.012,.60,1.10,.975,.995,.002) for x in np.linspace(-.46,.46,7)]; box(B,-.48,.48,1.08,1.12,.97,1.0,.003)
        for s in(-1,1): prism('steel_brushed*0.6',[(1.01,.05),(1.05,.045),(2.06 if False else 1.50,.075),(1.50,.085),(1.06,.092),(1.055,.60),(1.01,.60)],s*.27-.06,s*.27+.06,'zy',b=.003)
    text('paint#24282c','TORO 25',.11,.002,0,.36,.0,font='Archivo Black') if False else None
    for s in(-1,1):
        with at(s*.441,.40,-.18,ry=90*s): text('paint#24282c','TORO 25',.10,.002,0,0,0,font='Archivo Black') if L()<2 else None
    cbox(-.52,.52,.1,1.0,-1.16,.86); cbox(-.46,.46,1.0,2.1,-.9,.42); cbox(-.4,.4,.1,2.1,.86,1.0); cbox(-.33,.33,.05,.1,1.0,1.5)
