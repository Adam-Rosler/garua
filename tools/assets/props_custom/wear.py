"""Shoes, clothes, hangers, folded stacks and mannequins used by home and shop props."""
from kit import *
def drop(f,x,z,hi,lo):
    """highest y on the implicit surface above (x,z)"""
    y=np.linspace(hi,lo,60); d=f(np.c_[np.full(60,x),y,np.full(60,z)]); i=np.argmax(d<0); return float(y[max(i,1)])
def shoe(x,y,z,ry=0,col='#e8e6e0',sole='#f4f3ee',kind='sneaker',tris=620,s=1.,lite=False):
    """single right/left-neutral shoe, toe towards +z, length .285, heel at z=-.14"""
    up=('canvas' if kind=='sneaker' else 'leather')+col
    with at(x,y,z,ry=ry,s=s):
        h=.0 if kind!='heel' else .055
        if kind=='heel':
            f=S.sub(S.u(S.ell((0,.052,-.085),(.027,.040,.040)),S.ell((0,.020,.075),(.036,.020,.060)),S.cap((0,.055,-.07),(0,.018,.06),.022,.024),k=.03),S.ell((0,.078,-.025),(.026,.040,.085)),k=.006)
            sdf('lacquer'+col,f,(-.05,-.002,-.13),(.05,.11,.14),.0035,tris*.7,key='sh_'+kind); prism('plastic'+sole,[(-.030,.0),(-.020,.0),(-.004,.055),(-.048,.055)],-.012,.012,'zy',b=.002,o=(0,0,-.085)); return
        O=[(0.031*math.cos(a),-.108+.031*math.sin(a)) for a in np.linspace(PI,2*PI,seg(7,3))]+[(.044,.045),(.043,.085),(.030,.125),(.010,.141),(-.014,.140),(-.034,.120),(-.044,.085),(-.036,.02)]
        O=cr(O,2 if L()==0 and not lite else 1,closed=True) if L()<2 else O
        prism('plastic'+sole if kind=='sneaker' else 'rubber#1a1512',[(a,b) for a,b in O],0,.024 if kind=='sneaker' else .014,'xz',b=0 if lite else .004)
        if kind=='sneaker': f=S.sub(S.u(S.ell((0,.055,-.098),(.031,.048,.040)),S.ell((0,.030,.070),(.040,.030,.066)),S.ell((0,.050,-.01),(.036,.042,.085)),S.box((0,.0275,.0),(.030,.008,.10),.006),k=.018),S.ell((0,.112,-.062),(.021,.036,.048)),S.box((0,-.02,0),(.1,.036,.3)),k=.006)
        else: f=S.sub(S.u(S.ell((0,.046,-.100),(.030,.042,.038)),S.ell((0,.022,.075),(.037,.024,.068)),S.ell((0,.038,-.01),(.033,.034,.080)),k=.018),S.ell((0,.092,-.068),(.021,.032,.050)),S.box((0,-.02,0),(.1,.030,.3)),k=.006)
        sdf(up,f,(-.055,.005,-.15),(.055,.12,.145),.0045,tris,key='sh_'+kind)
        if L()==0 and kind=='sneaker' and not lite: [tube('cotton'+sole,[(xx,drop(f,xx,.004+i*.015+abs(xx)*-.12,.13,.0)+.0012,.004+i*.015-abs(xx)*.12) for xx in(-.021,-.011,0,.011,.021)],.0024,4,g=False) for i in range(4)]; [cushion('plastic'+sole,.004,.018,.075,0,0,0,n=3) for _ in()]
def pair(x,y,z,ry=0,gap=.052,**k):
    c,s=math.cos(math.radians(ry)),math.sin(math.radians(ry)); [shoe(x+sg*gap*c,y,z-sg*gap*s,ry+sg*3,**k) for sg in(-1,1)]
def hanger(mat='plastic#1c1c1e',w=.42,x=0,y=0,z=0,ry=0):
    """hook centre at the origin (bar at y=0)"""
    with at(x,y,z,ry=ry):
        a=np.radians(np.linspace(200,-60,seg(9,4))); P=[(.020*math.cos(t),.020*math.sin(t)-.004,0) for t in a]+[(0,-.045,0),(0,-.085,0)]; tube('steel_brushed',P,.0018,5,g=False)
        if L()<2: tube(mat,[(0,-.085,0),(w*.25,-.105,0),(w/2,-.150,0),(w/2-.005,-.158,0),(-w/2+.005,-.158,0),(-w/2,-.150,0),(-w*.25,-.105,0),(0,-.085,0)],.0045,6,g=False)
def shirt(x,y,z,ry=0,mat='cotton#e8e4da',w=.46,l=.72,sl=.22,collar=True,thick=.05,seed=0,neck=.09,buttons=None,dress=0,sa=.42,pocket=False):
    """garment on a hanger whose hook is at (x,y,z); hangs in the local xy plane. sl sleeve length, sa sleeve spread"""
    g=np.random.default_rng(seed+1); ph=g.uniform(0,6.3,8); y0=y-.085
    with at(x,y0,z,ry=ry):
        rows=[(0,neck,.10),(.018,neck+.05,.35),(.050,w*.66,.62),(.085,w-.045,.85),(.125,w,1),(.24,w*.955,1.04),(.40,w*.93,1.05),(.58,w*.945,1.06),(.78,w*(.965+dress*.6),1.10),(1,w*(1.0+dress),1.16)]
        if L()>0: rows=[rows[i] for i in((0,2,4,6,9) if L()==1 else (0,3,4,9))]
        n=seg(30,8); th=np.arange(n)*2*PI/n; R=[]; c,s=np.cos(th),np.sin(th); X=np.sign(c)*np.abs(c)**.78; Z=np.sign(s)*np.abs(s)**.72
        for v,ww,t in rows:
            d=np.clip((v-.10)/.9,0,1); q=X*ww/2; f=np.sin(q*46+ph[0]+1.8*np.sin(v*4+ph[1]))*.010*d+np.sin(q*83+ph[2]-v*3)*.0045*d+np.sin(q*21+ph[3]+v*5)*.008*d; dr=np.exp(-((np.abs(q)-(.17-.16*v))/.035)**2)*.006*(v>.1)*(1-d)   # drape line from the shoulder
            R.append(np.c_[q*(1-.018*np.abs(np.sin(v*9+ph[4]))*d),np.full(n,-v*l)-.014*(1-np.abs(X))*(v<.05)-(.030*np.abs(X)**2-.012)*(v>.98)*-1*(dress==0),Z*(thick*t*.5+.004)+(f+dr)*np.sign(Z)*np.minimum(1,np.abs(Z)*2)])
        loft(mat,R,False,False,crease=180)
        if L()==0: loft(mat+'*0.55',[np.c_[r[:,0]*.975,r[:,1],r[:,2]*.86][::-1] for r in R[-3:]],False,False,crease=180)
        for s_ in(-1,1): # sleeves
            a=np.array([s_*(w/2-.050),-.108*l*1.08,0]); d0=np.array([s_*sa,-.90,.0]); d0/=np.linalg.norm(d0); m=seg(12,5); t=np.arange(m)*2*PI/m; Q=[]; K_=((0,.092,1.0),(.18,.086,1.0),(.42,.077,.9),(.55,.072,.88),(.78,.066,.86),(1,.062,.85)) if L()==0 else ((0,.090,1.),(.5,.074,.9),(1,.062,.85)); p=a.copy(); lp=0
            for k,(q,r1,r2) in enumerate(K_):
                bend=.35*max(0,q-.45)*(sl>.35); d=d0+np.array([-s_*bend*.35,0,bend]); d/=np.linalg.norm(d); p=p+d*sl*(q-lp); lp=q; e1=np.array([d[1],-d[0],0]); e1/=np.linalg.norm(e1); e2=np.cross(d,e1); wr=1+.10*np.sin(t*3+ph[5]+q*7)*(q>0)*(L()==0)+.05*np.sin(q*23+ph[6])
                Q.append(p+np.outer(np.cos(t)*r1*wr,e1)+np.outer(np.sin(t)*.024*r2*wr*(thick/.05)**.4,e2))
            loft(mat,Q,False,False,crease=180); loft(mat+'*0.5',[(q[::-1]-q.mean(0))*.93+q.mean(0) for q in Q[-2:]],False,False,crease=180) if L()==0 else None
            if L()==0 and sl>.35: loft(mat+'*1.08',[(Q[-1]-Q[-1].mean(0))*1.06+Q[-1].mean(0)-d*k for k in(.055,.0)],False,False,crease=60)
        if collar and L()<2:
            for sg in(-1,1): tube(mat+'*1.08',cr([(0,.012,-thick*.42),(sg*neck*.42,.014,-thick*.25),(sg*neck*.54,.004,thick*.12),(sg*neck*.30,-.022,thick*.52),(sg*neck*.06,-.040,thick*.60)],3),sec=[(.004,-.016),(.004,.018),(-.003,.018),(-.003,-.016)],up=(0,1,0),g=False)
        zf=lambda u: thick*.5+.0065
        if buttons and L()<2: surf(mat+'*1.06',lambda u,v:((u-.5)*.030,-.045-(l-.055)*(1-v),zf(0)+.0035+np.sin((-.045-(l-.055)*(1-v))/l*-3+ph[3])*.004*(1-v)),2,8); [cyl('plastic'+buttons,.0058,zf(0)+.004,zf(0)+.0095,.0,-.10-i*.085,axis='z',s=8,b=0) for i in range(int((l-.14)/.085))]
        if pocket and L()<2: box(mat+'*1.07',.055,.145,-.30*l,-.165*l,zf(0)-.002,zf(0)+.0055,.001)
def trousers(x,y,z,ry=0,mat='denim',w=.20,l=1.0,seed=0):
    """folded over a hanger bar at height y; hangs .5 l on both sides"""
    with at(x,y,z,ry=ry):
        for s_ in(-1,1): cushion(mat,w,l*.52,.022,0,-l*.52,s_*.014,p=9,puff=.10,n=6,seed=seed)
        if L()<2: tube(mat,[(-w/2+.003,.0,0),(w/2-.003,.0,0)],.024,8,g=False)
def fold(mat,x,y,z,w=.26,d=.30,h=.032,ry=0,layers=3):
    """neatly folded garment, rounded fold at the front"""
    with at(x,y,z,ry=ry):
        H=h/layers
        for i in range(layers if L()==0 else 1):
            hh=H if L()==0 else h; y0=i*H; r=hh/2*.94; n=seg(4,2); P=[(-d/2,y0),(d/2-r,y0)]+[(d/2-r+r*math.cos(math.radians(a)),y0+r+r*math.sin(math.radians(a))) for a in np.linspace(-90,90,n+2)][1:-1]+[(d/2-r,y0+2*r),(-d/2,y0+2*r)]; prism(mat,P,-w/2,w/2,'zy',b=.0032 if L()==0 and i==layers-1 else 0,crease=60)
def stack(mats,x,y,z,w=.26,d=.30,h=.032,ry=0):
    for i,m in enumerate(mats): fold(m,x+rnd(-.006,.006),y+i*(h+.0005),z+rnd(-.008,.006),w*rnd(.96,1.02),d*rnd(.97,1.02),h,ry+rnd(-2.5,2.5))
def body(sex='m'):
    """abstract standing figure as an SDF (metres, faces +z); returns (field, limb helper dict)"""
    if sex=='m': j=dict(sh=.178,shy=1.455,hip=.088,el=(.232,1.175,-.030),wr=(.252,.925,.035),H=1.0); tor=[((0,.975,-.005),(.158,.115,.108)),((0,1.12,.0),(.138,.13,.092)),((0,1.32,-.002),(.172,.165,.112)),((0,1.425,-.012),(.165,.065,.075))]
    else: j=dict(sh=.152,shy=1.400,hip=.088,el=(.205,1.135,-.035),wr=(.245,.900,.030),H=.965); tor=[((0,.945,-.010),(.168,.120,.115)),((0,1.09,.0),(.112,.12,.080)),((0,1.27,-.002),(.142,.140,.095)),((0,1.375,-.012),(.135,.055,.064)),((.062,1.265,.070),(.058,.060,.050)),((-.062,1.265,.070),(.058,.060,.050))]
    H=j['H']; k=.95 if sex=='f' else 1.
    leg=lambda s,dz,dx: S.u(S.path([(s*(j['hip']),.92*H,0),(s*(j['hip']+.006+dx*.3),.70*H,.012+dz*.3),(s*(j['hip']+.004+dx*.6),.50*H,.018+dz*.6),(s*(j['hip']+.004+dx*.8),.36*H,-.012+dz*.8),(s*(j['hip']+.002+dx),.10*H,-.010+dz)],[.088*k,.076*k,.054*k,.055*k,.036*k]),k=0)
    foot_=lambda s,dz,dx: S.u(S.ell((s*(j['hip']+dx+.004),.040,-.012+dz),(.034,.040,.042)),S.ell((s*(j['hip']+dx+.016),.030,.085+dz),(.040,.028,.085)),k=.03)
    arm=lambda s: S.path([(s*(j['sh']-.004),j['shy']-.030,-.012),(s*(j['sh']+j['el'][0])/2*1.02,(j['shy']+j['el'][1])/2,-.022),(s*j['el'][0],j['el'][1],j['el'][2]),(s*(j['el'][0]*.45+j['wr'][0]*.55),j['el'][1]*.55+j['wr'][1]*.45,0),(s*j['wr'][0],j['wr'][1],j['wr'][2])],[.050*k,.043*k,.036*k,.036*k,.024*k])
    hand=lambda s: S.u(S.ell((s*(j['wr'][0]+.002),j['wr'][1]-.055,j['wr'][2]+.012),(.016,.052,.036)),S.ell((s*(j['wr'][0]-.002),j['wr'][1]-.115,j['wr'][2]+.018),(.013,.048,.028)),S.cap((s*(j['wr'][0]-.008),j['wr'][1]-.03,j['wr'][2]+.035),(s*(j['wr'][0]-.014),j['wr'][1]-.085,j['wr'][2]+.058),.011,.008),k=.014)
    t=S.u(*[S.ell(c,r) for c,r in tor],k=.05); top=j['shy']; t=S.u(t,*[S.cap((s*.03,top+.012,-.016),(s*j['sh']*.80,top-.026,-.014),.040*k,.040*k) for s in(-1,1)],k=.03); hd=S.u(S.path([(0,top-.02,-.015),(0,top+.085,.0)],[.058*k,.050*k]),S.ell((0,top+.215,.008),(.072,.112,.090)),S.ell((0,top+.165,.040),(.048,.060,.052)),k=.028)
    st=dict(m=((.0,.0),(.03,.012)),f=((.055,-.012),(-.02,.0)))[sex]
    legs=S.u(leg(1,*st[0]),leg(-1,*st[1]),k=.02); feet=S.u(foot_(1,*st[0]),foot_(-1,*st[1]),k=0); arms=S.u(arm(1),arm(-1),k=0); hands=S.u(hand(1),hand(-1),k=0)
    return dict(torso=t,legs=legs,feet=feet,arms=arms,hands=hands,head=hd,all=S.u(S.u(t,legs,arms,k=.045),S.u(feet,hands,k=0),hd,k=.03),core=S.u(t,legs,k=.05),up=S.u(t,arms,k=.05),j=j)
def folds(a,seed,fy=9): 
    r=np.random.default_rng(seed); q=[(r.normal(size=3)*[16,fy,16],r.uniform(0,6.3),r.uniform(.4,1)) for _ in range(7)]; return lambda P: a*sum(w*np.sin(P@k+p) for k,p,w in q)/2.2
