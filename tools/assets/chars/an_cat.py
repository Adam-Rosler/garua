"""Domestic short-hair cat, modelled from scratch as a signed-distance sculpt (metres, adult ~4 kg), rigged on the canonical quad rig, painted in 3-D."""
import os, sys, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE]; import an_rig as AR, an_mesh as AM, an_sdf as X, texkit as K; from an_mesh import nz; from an_sdf import Tube,Ell,rot; import an_dogs as D; from an_dogs import chain_w,L3,_put,height_n,both
sm=K.sm; EYE=np.array([.0202,.2812,.1985]); ER=.0110
BZ=.020   # the body sits this much further forward than the first sketch (short neck)
WP=dict(pelvis=(0,.218,-.140+BZ),spine1=(0,.226,-.085+BZ),spine2=(0,.228,-.026+BZ),chest=(0,.226,.034+BZ),neck1=(0,.226,.082+BZ),neck2=(0,.246,.112+BZ),head=(0,.264,.152),jaw=(0,.258,.180),ear_l=(.0285,.305,.166),lid_l=tuple(EYE),tail1=(0,.224,-.180+BZ),tail2=(0,.220,-.232+BZ),tail3=(0,.211,-.282+BZ),tail4=(0,.204,-.332+BZ),tail5=(0,.202,-.382+BZ),tail6=(0,.206,-.428+BZ),
  scapula_l=(.026,.240,.060+BZ),upperarm_l=(.038,.166,.100+BZ),forearm_l=(.040,.110,.056+BZ),hand_l=(.036,.045,.067+BZ),paw_l=(.036,.013,.075+BZ),thigh_l=(.030,.203,-.136+BZ),shin_l=(.039,.137,-.092+BZ),hock_l=(.034,.070,-.170+BZ),toes_l=(.034,.015,-.150+BZ))
TAIL=[WP[f'tail{i}'] for i in range(1,7)]+[(0,.214,-.470+BZ)]
def parts():
    B=lambda pts,i=0.: [(x,y,z+BZ,a+i,b+i) for x,y,z,a,b in pts]
    trunk=[Tube(B([(0,.208,-.194,.017,.026),(0,.205,-.170,.036,.046),(0,.201,-.132,.0465,.0515),(0,.198,-.090,.0455,.0500),(0,.193,-.040,.0500,.0545),(0,.191,.010,.0510,.0575),(0,.190,.055,.0480,.0610),(0,.196,.090,.0410,.0570),(0,.208,.118,.0290,.0430)],.0035),n=40,k=.012)]
    neck=[Tube([(0,.214,.080+BZ,.042,.050),(0,.238,.110+BZ,.0375,.0435),(0,.259,.150,.0330,.0350)],k=.024)]
    head=[Ell((0,.2800,.170),(.0370,.0325,.0385),k=.014),Ell((.0235,.2655,.1850),(.0175,.0175,.0195),k=.013),Ell((-.0235,.2655,.1850),(.0175,.0175,.0195),k=.013),Tube([(0,.2660,.198,.0195,.0140),(0,.2620,.2200,.0132,.0100)],k=.010),Tube([(0,.2935,.196,.0145,.0085),(0,.2840,.2125,.0092,.0070),(0,.2710,.2265,.0064,.0052)],k=.009),Ell((0,.2915,.194),(.028,.0125,.0135),k=.010)]
    head+=[Ell(EYE*[sx,1,1],(.0128,.0124,.0124),k=.0085) for sx in(1,-1)]+[Ell((sx*.0275,.2700,.1880),(.0125,.0105,.0150),k=.010) for sx in(1,-1)]+[Ell((sx*.0185,.2925,.1965),(.0110,.0055,.0090),k=.008) for sx in(1,-1)]+[Ell((.0082,.2580,.2212),(.0092,.0076,.0086),k=.005),Ell((-.0082,.2580,.2212),(.0092,.0076,.0086),k=.005),Ell((0,.2676,.2286),(.0050,.0030,.0030),k=.005)]
    jaw=[Tube([(0,.2515,.180,.0185,.0088),(0,.2478,.2125,.0090,.0062)],k=.006),Ell((0,.2482,.2155),(.0082,.0056,.0070),k=.004)]
    ear=lambda sx: [Tube([(sx*.0268,.296,.168,.0205,.0100),(sx*.0338,.3130,.1665,.0175,.0068),(sx*.0402,.3290,.1655,.0112,.0040),(sx*.0442,.3415,.1645,.0030,.0018)],side=(.82,-.25*sx,-.50*sx),k=.008)]
    fore=lambda sx: [Ell((sx*.0330,.205,.074+BZ),(.0195,.050,.033),rot(pitch=16),k=.016),Tube(B([(sx*.0365,.174,.096,.0180,.029),(sx*.0390,.142,.078,.0170,.0240),(sx*.0398,.110,.058,.0132,.0170),(sx*.0374,.078,.0625,.0102,.0122),(sx*.0360,.048,.0670,.0092,.0100),(sx*.0360,.024,.0710,.0096,.0098)],.0012),k=.013),Ell((sx*.0360,.0104,.0830+BZ),(.0132,.0102,.0162),k=.007)]+[Ell((sx*.0360+dx,.0084,.0830+BZ+dz),(.0055,.0080,.0074),k=.0024) for dx,dz in((-.0092,.0088),(-.0033,.0132),(.0033,.0132),(.0092,.0088))]
    hind=lambda sx: [Tube(B([(sx*.0275,.203,-.138,.0245,.047),(sx*.0350,.168,-.116,.0235,.041),(sx*.0385,.138,-.097,.0175,.0255),(sx*.0370,.106,-.129,.0122,.0172),(sx*.0345,.073,-.1680,.0085,.0110),(sx*.0340,.044,-.1635,.0082,.0090),(sx*.0340,.018,-.1535,.0094,.0094)],.0012),k=.016,n=36),Ell((sx*.0340,.0100,-.1425+BZ),(.0126,.0099,.0166),k=.007)]+[Ell((sx*.0340+dx,.0083,-.1425+BZ+dz),(.0053,.0078,.0072),k=.0024) for dx,dz in((-.0088,.0088),(-.0031,.0130),(.0031,.0130),(.0088,.0088))]
    tail=[Tube([(0,.224,-.165+BZ,.019,.020)]+[(p[0],p[1],p[2],a,a) for p,a in zip(TAIL,(.0152,.0142,.0136,.0130,.0122,.0110,.0074))],n=44,k=.012)]
    return dict(trunk=trunk,neck=neck,head=head,jaw=jaw,ear_l=ear(1),ear_r=ear(-1),fl=fore(1),fr=fore(-1),hl=hind(1),hr=hind(-1),tail=tail)
def mir(p): return p
def carve(P,d):
    """eye openings, ear cups, mouth line, nostrils"""
    for sx in(1,-1):
        c=EYE*[sx,1,1]; q=P-c; m=(np.abs(q)<.022).all(1)
        if m.any():
            f=nz(np.array([sx*.42,.10,.90])); u=nz(np.array([sx*.22,1.,-.20])-f*(np.array([sx*.22,1.,-.20])@f)); s=np.cross(u,f)*1.; r=q[m]; a=r@s; b=r@u; w=r@f; R=.0098; o=.0046; l=np.maximum(np.hypot(a,b-o)-R,np.hypot(a,b+o)-R); op=np.maximum(l,-(w-.0010)); d[m]=X.sub(d[m],op,.0016)
        e=[Tube([(sx*.0312,.3015,.1770,.0150,.0076),(sx*.0372,.3140,.1732,.0136,.0050),(sx*.0422,.3280,.1700,.0084,.0028),(sx*.0444,.3365,.1682,.0020,.0011)],side=(.82,-.25*sx,-.50*sx),n=16)][0]; m=((P>e.lo-.01)&(P<e.hi+.01)).all(1)
        if m.any(): d[m]=X.sub(d[m],e(P[m]),.0020)
        e=Ell((sx*.0028,.2664,.2334),(.0011,.0009,.0016)); m=(np.abs(P-e.c)<.006).all(1)
        if m.any(): d[m]=X.sub(d[m],e(P[m]),.0008)
    # mouth: thin groove between the pads and the chin
    m=(np.abs(P[:,0])<.02)&(P[:,1]>.240)&(P[:,1]<.266)&(P[:,2]>.200)
    if m.any(): p=P[m]; y0=.2522-.10*np.abs(p[:,0])-.0*p[:,2]; g=np.maximum(np.abs(p[:,1]-y0)-.00025,np.abs(p[:,0])-.0120); d[m]=X.sub(d[m],g,.0012)
    return d
def field(P):
    p=parts(); body=X.union(P,sum([p[k] for k in('trunk','neck','head','jaw','ear_l','ear_r','fl','fr','hl','hr','tail')],[])); return carve(P,body)
def weights(v,R):
    p=parts(); ks=list(p); DS=np.stack([X.union(v,p[k],.10) for k in ks],1); DS=np.where(DS>5,1.,DS); kk=.0075; w=np.exp(-np.clip(DS-DS.min(1,keepdims=True),0,.2)/kk); w=np.where(w<.02,0,w); w/=w.sum(1,keepdims=True); W=np.zeros((len(v),R.n)); J=lambda n: R.wp[R.ix[n]]
    def put(part,names,T):
        i=ks.index(part)
        for a,n in enumerate(names): W[:,R.ix[n]]+=w[:,i]*T[:,a]
    z=v*[0,0,1]; put('trunk',('pelvis','spine1','spine2','chest'),chain_w(z,[J('pelvis')*[0,0,1],J('spine1')*[0,0,1],J('spine2')*[0,0,1],J('chest')*[0,0,1],J('neck1')*[0,0,1]+[0,0,.05]],1.3)); put('neck',('neck1','neck2'),chain_w(v,[J('neck1'),J('neck2'),J('head')],1.2)); put('head',('head',),np.ones((len(v),1))); put('jaw',('jaw',),np.ones((len(v),1)))
    for s in 'lr':
        put('ear_'+s,(f'ear_{s}',),np.ones((len(v),1))); put('f'+s,[f'{n}_{s}' for n in('scapula','upperarm','forearm','hand','paw')],chain_w(v,[J(f'scapula_{s}'),J(f'upperarm_{s}'),J(f'forearm_{s}'),J(f'hand_{s}'),J(f'paw_{s}'),J(f'paw_{s}')+[0,-.004,.028]],1.)); put('h'+s,[f'{n}_{s}' for n in('thigh','shin','hock','toes')],chain_w(v,[J(f'thigh_{s}'),J(f'shin_{s}'),J(f'hock_{s}'),J(f'toes_{s}'),J(f'toes_{s}')+[0,-.005,.028]],1.))
    put('tail',[f'tail{i}' for i in range(1,7)],chain_w(v,TAIL,1.1)); q=sm(-.150,-.172,v[:,2])*0
    for s,sx in(('l',1),('r',-1)):   # upper lid
        c=EYE*[sx,1,1]; r=v-c; ab=np.linalg.norm(r,axis=1); up=(r[:,1]+.18*r[:,2]*0); g=sm(.0205,.0135,ab)*sm(-.0005,.0045,up)*(r[:,2]>-.004); W*=(1-g)[:,None]; W[:,R.ix[f'lid_{s}']]+=g
    # chin / lower muzzle belongs to the jaw below the mouth line
    g=sm(.2535,.2510,v[:,1])*sm(.176,.196,v[:,2])*sm(.026,.018,np.abs(v[:,0])); W*=(1-g)[:,None]; W[:,R.ix['jaw']]+=g; g=(v[:,1]>.2540)*W[:,R.ix['jaw']]; W[:,R.ix['jaw']]-=g; W[:,R.ix['head']]+=g; return W/W.sum(1,keepdims=True)
def eyes(R):
    """two eyeballs (cornea bulge) with a front projected uv: u,v in the unit disc of the visible hemisphere"""
    ms=[]; n=20; r=10
    for s,sx in(('l',1),('r',-1)):
        P=[];U=[];F=[]
        for i in range(r+1):
            th=np.pi*.62*i/r
            for j in range(n): ph=2*np.pi*j/n; rr=ER*(1+.045*np.exp(-(th/.55)**2)); P.append((rr*np.sin(th)*np.cos(ph),rr*np.sin(th)*np.sin(ph),rr*np.cos(th))); k=th/(np.pi*.62)*.5; U.append((.5+k*np.cos(ph)*sx,.5-k*np.sin(ph)))
        for i in range(r):
            for j in range(n): a,b,c,d=i*n+j,i*n+(j+1)%n,(i+1)*n+j,(i+1)*n+(j+1)%n; F+=[(a,c,d),(a,d,b)] if i else [(a,c,d)]
        yaw=np.radians(20*sx); c,s2=np.cos(yaw),np.sin(yaw); P=np.array(P); P=np.stack([P[:,0]*c+P[:,2]*s2,P[:,1],-P[:,0]*s2+P[:,2]*c],1)+EYE*[sx,1,1]-np.array([sx*.0008,0,.0012]); W=np.zeros((len(P),R.n)); W[:,R.ix['head']]=1; m=AM.Mesh(P,np.array(F),np.array(U),W,np.full(len(F),1)); m.normals(); ms.append(m)
    return ms
def whiskers(R):
    P=[];F=[]; rg=np.random.default_rng(4)
    def hair(o,d,L,w=.00015,drop=.25,bone='head'):
        d=nz(np.array(d,float)); sd=nz(np.cross(d,[0,1.,.3])); b=len(P)
        for i in range(5): t=i/4; c=np.array(o)+d*L*t+np.array([0,-drop*L*t*t,0]); ww=w*(1-t*.85); P.extend([c+np.cross(sd,d)*ww,c-np.cross(sd,d)*ww]); 
        for i in range(4): a=b+2*i; F.extend([(a,a+1,a+3),(a,a+3,a+2)])
    for sx in(1,-1):
        for r_,(y,z) in enumerate(((.2600,.2262),(.2575,.2270),(.2550,.2258))):
            for k in range(4): hair((sx*(.0112+.0012*k),y+rg.normal(0,.0003),z-.0030*k),(sx*(1.0+.1*k),.16-.13*r_+rg.normal(0,.04),.34-.24*k),.040+.006*k+rg.uniform(-.004,.006))
        for k in range(3): hair((sx*(.0150+.002*k),.2965,.2060-.002*k),(sx*(.35+.2*k),1.,.45),.022,drop=-.02)
    P=np.array(P); W=np.zeros((len(P),R.n)); W[:,R.ix['head']]=1; m=AM.Mesh(P,np.array(F),np.zeros((len(P),2))+.5,W,np.full(len(F),2)); m.normals(); return m
def sculpt(target=15000,h=.00125):
    c=os.path.join(AM.WORK,'cat_sculpt.npz'); src=os.path.getmtime(os.path.join(HERE,'an_cat.py')); sig=str(hash_src())
    if os.path.exists(c):
        z=np.load(c,allow_pickle=False)
        if str(z['sig'])==sig: return z['v'],z['f'],z['vm'],z['uv']
    v,f=X.mesh(field,(-.075,-.004,-.485),(.075,.364,.245),h,True,.55); v,f=X.largest(v,f); hd=sm(.150,.185,v[:,2])*sm(.225,.240,v[:,1]); w=1+2.2*hd; v,f=X.decimate(v,f,target,w,.05); t=AM.Mesh(v,f,np.zeros((len(v),2)),np.zeros((len(v),1))); t.smooth(2,.35); v=X.project(t.P[:],field,3); s=1+1.05*sm(.140,.175,v[:,2])*sm(.215,.240,v[:,1]); hc=np.array([0,.27,.17]); q=np.where((s>1)[:,None],hc+(v-hc)*s[:,None],v)
    vm,fi,uv=X.unwrap(v,f,q); os.makedirs(AM.WORK,exist_ok=True); np.savez(c,v=v,f=fi,vm=vm,uv=uv,sig=sig); return v,fi,vm,uv
def hash_src():
    import inspect,hashlib; return hashlib.md5((inspect.getsource(parts)+inspect.getsource(carve)+inspect.getsource(sculpt)).encode()).hexdigest()
def comb_dirs(R):
    Dn=np.zeros((R.n,3)); J=lambda n: R.wp[R.ix[n]]
    for i,n in enumerate(R.names):
        b=n[:-2] if n[-2:] in('_l','_r') else n; sx=1 if n.endswith('_l') else -1; d=(0,-.30,-1)
        if b in('neck1','neck2'): d=(0,-.55,-1)
        elif b in('head','lid'): d=(0,.25,-1)
        elif b=='jaw': d=(0,-.3,-1)
        elif b=='ear': d=(sx*.35,1,0)
        elif b.startswith('tail'): k=int(b[4])-1; d=np.array(TAIL[k+1])-TAIL[k]
        elif b in('scapula','upperarm','thigh'): d=(0,-1,-.45)
        elif b in('paw','toes'): d=(0,-.3,1)
        elif b in('forearm','hand','shin','hock'): d=(0,-1,-.10)
        Dn[i]=d
    return nz(Dn)
def base_mesh():
    v,f,vm,uv=sculpt(); R=AR.Rig('quad',WP,'cat'); W=weights(v,R)[vm]; m=AM.Mesh(v[vm],f,uv,W); m.normals(); g=np.stack([(field(v+5e-4*e)-field(v-5e-4*e)) for e in np.eye(3)],1)[vm]; ok=np.linalg.norm(g,axis=1)>1e-7; g=nz(g); m.N=np.where((ok&((g*m.N).sum(1)>.2))[:,None],nz(g+m.N*.6),np.where(ok[:,None],g,m.N)); C=comb_dirs(R); c=AM.comb_from_joints(m.W,m.N,C); p=m.P   # radial comb on the face: away from the nose, around the eyes
    hd=sm(.150,.185,p[:,2])*sm(.225,.240,p[:,1]); r=p-np.array([0,.270,.236]); r-=(r*m.N).sum(1,keepdims=True)*m.N; c=nz(c*(1-hd)[:,None]+nz(r)*hd[:,None]); m.X.update(P0=p.copy(),N0=m.N.copy(),comb=c); return m,R
# ------------------------------------------------------------------ painting
def fields(m,R,S):
    tid,bw=K.rast(m.U[m.F],S); cov=tid>=0; I=lambda a: K.interp(tid,bw,a[m.F]); f=dict(tid=tid,cov=cov,p=I(m.X['P0']),n=nz(I(m.X['N0'])+1e-9),q=I(m.P),d=nz(I(m.X['comb'])+1e-9),w=I(m.W)); p=f['p']; ax=np.abs(p[...,0]); f['ax']=ax
    c=EYE; q=np.stack([ax,p[...,1],p[...,2]],-1)-c; ff=nz(np.array([.42,.10,.90])); u=nz(np.array([.22,1.,-.20])-ff*(np.array([.22,1.,-.20])@ff)); s=np.cross(u,ff); a=q@s; b=q@u; f['lens']=np.maximum(np.hypot(a,b-.0046)-.0098,np.hypot(a,b+.0046)-.0098)+np.where((q@ff)<-.004,.02,0); f['nosed']=np.linalg.norm((p-np.array([0,.2666,.2316]))/[1.15,1.,1.],axis=-1); f['head']=D.jw(f,R,['head','lid_l','lid_r','jaw']); f['ear']=D.jw(f,R,both('ear'))
    e0=np.array(WP['ear_l']); f['earin']=((f['n'][...,2]*.86+f['n'][...,0]*np.sign(p[...,0])*.5)>.25)*f['ear']*sm(.300,.312,p[...,1]); return f
def cat_coat(f,R,name):
    p,n,cov,ax=f['p'],f['n'],f['cov'],f['ax']; q=p[cov]; N=lambda fr,o=3,sd=0: _put(cov,AM.fbm(q,fr,o,sd)); jw=lambda *k: D.jw(f,R,list(k)); S=cov.shape[0]
    st=_put(cov,np.clip(AM.strands(f['q'][cov],f['d'][cov],.00075,.010,19,7)*.5,-1.4,1.4)); f['st']=st; ex=lambda a: a[...,None]; one=np.ones(p.shape); mix=lambda a,b,t: a*(1-ex(np.clip(t,0,1)))+b*ex(np.clip(t,0,1)); w1=N(60,3,3); w2=N(18,3,11); w3=N(34,3,29); fine=st*.045
    hd,ear=f['head'],f['ear']; legF=jw(*both('forearm'),*both('hand'),*both('paw')); legH=jw(*both('shin'),*both('hock'),*both('toes')); leg=legF+legH; tl=sum(jw(f'tail{i}') for i in range(1,7)); trunk=np.clip(1-hd-ear-leg-tl,0,1); up=n[...,1]
    # ---- tabby field: 1 = dark stripe
    x,y,z=ax,p[...,1],p[...,2]; zb=z-BZ; arc=-(zb+.18); back=sm(.205,.245,y); ph=zb/.0215+.55*(w2-.5)*2+.30*np.sin(y*60); w4=N(75,2,83); ph=ph+.55*(w3-.5)*2; flank=.5+.5*np.sin(2*np.pi*ph); flank=sm(.62,.95,flank+.55*(w3-.5)+.35*(w4-.5)+fine*2.5)*sm(.135,.170,y+.02*(w4-.5))*(.55+.45*sm(.36,.52,w4+.25*(w3-.5))); spine=np.exp(-(x/.0075)**2)*sm(.0,.6,up); side2=np.exp(-((x-.017)/.0045)**2)*sm(.1,.6,up)*.7; body=np.clip(np.maximum(flank*(1-.35*spine),np.maximum(spine,side2)),0,1)
    lg=.5+.5*np.sin(2*np.pi*(y/.0195+.35*(w2-.5)*2)); lg=sm(.62,.95,lg+.5*(w3-.5)+fine*2)*sm(.018,.035,y)*(.5+.5*sm(-.3,.4,np.sign(p[...,0])*n[...,0])); tr=.5+.5*np.sin(2*np.pi*(arc/.028)); tr=np.maximum(sm(.45,.78,tr+fine*2),sm(.255,.275,arc)); 
    e=np.stack([x,y,z],-1)-EYE; top=sm(.2905,.2960,y)*sm(.135,.150,z); mk=np.exp(-((x-(.0072+.10*(.205-z)))/.0021)**2)*top+np.exp(-((x-(.0165+.12*(.205-z)))/.0024)**2)*top+np.exp(-((y-(.2945+.30*np.abs(x-.0120)))/.0016)**2)*(x<.0175)*(x>.0060)*(z>.180)+np.exp(-(x/.0018)**2)*sm(.300,.307,y)*(z>.140)*.8; chk=(np.exp(-((e[...,1]+.0040+.30*(e[...,2]+.02))/.0022)**2)+np.exp(-((e[...,1]+.0145+.10*(e[...,2]+.02))/.0022)**2)*.8)*sm(.024,.030,x); hs=np.clip(sm(.35,.8,mk+fine*2)+sm(.35,.8,chk+fine*2),0,1); tabby=np.clip(trunk*body+leg*lg+tl*tr+hd*hs*(1-0*ear)+ear*.0,0,1)
    whm=np.clip(sm(.0190,.0085,f['nosed']-.004+.006*(w1-.5)+.012*np.maximum(y-.262,0)/.006)*1.+sm(.2535,.2495,y)*sm(.165,.185,z)*hd,0,1)      # chin and muzzle
    ring=sm(.0030,.0012,f['lens'])*sm(-.0008,.0006,f['lens'])
    belly=sm(-.25,-.75,up)*trunk; chest=np.exp(-(x/.024)**2)*sm(.050,.100,zb)*sm(.250,.205,y)*(1-hd); paws=sm(.034,.022,y+.012*(w1-.5)*2)*leg
    def white(low,blaze=0.,cut=.5): # bicolour: white below a wavy border + blaze
        k=sm(low+.012,low-.012,y+.055*(w2-.5)*2*.7+.012*(w1-.5))*(1-hd)*(1-tl); b=np.maximum(sm(.0045+blaze+.22*np.maximum(.300-y,0),.0010+blaze+.22*np.maximum(.300-y,0),x+.004*(w1-.5)*2)*(y<.335)*(z>.165),sm(.2660,.2620,y+.004*(w1-.5)*2)*sm(.150,.165,z))*hd; return np.clip(np.maximum(k,b)+0*cut,0,1)
    W=L3('#ece7df'); nose=L3('#a87670'); rim=L3('#2b211d'); inn=L3('#d9aca0'); T=dict
    if name in('milka','blanco_gris'):
        g=mix(one*L3('#77767a'),one*L3('#5d5c61'),sm(.3,.7,w2)*.6+.35*back); g=mix(g,one*L3('#4a494e'),.30*tabby); wh=white(.196,.0015); saddle=sm(.02,-.03,zb+.03*(w2-.5)*2); wh=np.maximum(wh,(1-hd-ear)*np.clip(1-tl,0,1)*sm(.40,.62,w3*.55+.62*sm(-.055,.03,zb)*sm(.10,.03,zb)*1.0)); c=mix(g,one*W,wh); nose=L3('#c98f88')
    elif name=='naranja': c=mix(one*L3('#cf8f4f'),one*L3('#dfae74'),.8*belly+.35*sm(.2,.8,w2)); c=mix(c,one*L3('#a9622e'),tabby*.70); c=mix(c,one*W,np.clip(whm*.95+.75*chest*sm(.35,.6,w1+.25),0,1)); nose=L3('#c98677'); rim=L3('#7a4a35')
    elif name=='negro': c=mix(one*L3('#1d1a18'),one*L3('#2e241d'),sm(.4,.8,w2)*.55+.12*tabby); nose=L3('#211c1b'); inn=L3('#5d4a46')
    elif name=='carey': k=sm(.47,.55,N(23,4,41)+.10*(w1-.5)+fine*.8); c=mix(one*L3('#1f1916'),one*L3('#b06a32'),k*(1-.45*tabby)); c=mix(c,one*L3('#d9a766'),k*sm(.6,.8,w2)*.6); half=sm(.0012,-.0012,p[...,0]+.003*(w1-.5))*sm(.262,.268,y)*sm(.19,.21,z); c=mix(c,one*L3('#b9713a'),half*hd*.9); nose=L3('#4a3632')
    elif name=='blanco': c=mix(one*W,one*L3('#e2dacd'),.5*sm(.3,.8,w2)); nose=L3('#d59c94'); rim=L3('#a97f74'); inn=L3('#e3b6aa')
    elif name=='gris_atigrado': c=mix(one*L3('#978d7e'),one*L3('#b9ab95'),.8*belly+.4*sm(.3,.8,w2)); c=mix(c,one*L3('#3a332d'),tabby*.74); c=mix(c,one*L3('#ddd3c4'),np.clip(whm*.8+.25*chest,0,1)); nose=L3('#96625a')
    elif name=='calico': wh=white(.202,.002); k=N(20,3,53); c=mix(one*L3('#241c18'),one*L3('#bd7435'),sm(.48,.53,N(25,3,61)+fine*.5)); wh=np.maximum(wh,(1-hd-ear)*sm(.50,.55,k+fine*.4)); c=mix(c,one*W,wh)
    elif name=='pardo_blanco': c=mix(one*L3('#8a6f52'),one*L3('#a98d6c'),.7*belly+.4*sm(.3,.8,w2)); c=mix(c,one*L3('#3c2d21'),tabby*.76); wh=white(.168,.0008); c=mix(c,one*W,wh)
    # agouti ticking + strands
    c=c*ex(1+st*(.20 if name in('gris_atigrado','pardo_blanco','naranja') else .13)); c=c*ex(1+.10*(N(240,2,71)-.5)*2)
    # inner ear, eye rims, nose leather, lips, paw pads
    c=mix(c,one*inn*(1+.18*ex(st)),f['earin']*(.62-.30*sm(.55,.75,w1+.5*np.clip(st,-1,1)*.2))); er=sm(.336,.345,y)*ear*0; c=mix(c,one*rim,ring*.92); c=mix(c,one*W*.95,sm(.0085,.0040,f['lens'])*sm(.0025,.0045,f['lens'])*(.30 if name in('gris_atigrado','pardo_blanco','naranja') else 0))
    nl=sm(.0005,-.0005,x-(.0016+np.clip((y-.2634)/.0062,0,1)*.0040))*sm(.2630,.2638,y)*sm(.2705,.2695,y+.25*x)*(z>.2235); c=mix(c,one*nose,nl); c=mix(c,one*rim,.55*sm(.0016,.0002,np.abs(x-(.0016+np.clip((y-.2634)/.0062,0,1)*.0040)))*sm(.2622,.2632,y)*sm(.2712,.2702,y+.25*x)*(z>.2235)*(name not in('blanco','milka','calico'))); lip=np.maximum(np.exp(-((y-(.2522-.10*x))/.0007)**2)*(x<.0135)*(z>.200),np.exp(-(x/.0006)**2)*(y>.2515)*(y<.264)*(z>.225))*hd; c=mix(c,one*L3('#3b2723'),.75*lip); nosth=.9*sm(.0016,.0008,np.linalg.norm(np.stack([x-.0031,(y-.2660)*1.2,(z-.2330)*.6],-1),axis=-1)); c=mix(c,one*L3('#1c1210'),nosth)
    pad=leg*sm(-.75,-.9,up)*(y<.006); c=mix(c,one*nose*.75,pad*.85)
    f['nl']=nl; f['pad']=pad; f['in']=f['earin']; f['socket']=sm(.0006,-.0010,f['lens']); c=mix(c,one*L3('#2a1c19'),f['socket']); return np.clip(c,0,1)
def furlen(f,R):
    jw=lambda *k: D.jw(f,R,list(k)); up=f['n'][...,1]; l=.80*jw('pelvis','spine1','spine2','chest',*both('scapula'),*both('upperarm'),*both('thigh'))+.82*jw('neck1','neck2')+.36*jw('head','lid_l','lid_r')+.40*jw('jaw')+.24*f['ear']+.42*jw(*both('forearm'),*both('shin'))+.24*jw(*both('hand'),*both('hock'))+.16*jw(*both('paw'),*both('toes'))+.92*sum(jw(f'tail{i}') for i in range(1,7)); l=l+.22*sm(-.2,-.8,up)*jw('pelvis','spine1','spine2','chest'); ck=sm(.024,.036,f['ax'])*sm(.285,.268,f['p'][...,1])*jw('head'); l+=.25*ck; l*=1-.65*sm(.040,.012,f['nosed'])*f['head']; l*=sm(.0005,.0060,f['lens'])*(1-f['nl'])*(1-f['pad'])*(1-.55*f['earin']); return np.clip(l,0,1)
def textures(m,R,name,out,S=1024):
    f=fields(m,R,S); lin=cat_coat(f,R,name); fur=furlen(f,R); cov=f['cov']; st=f['st']; h=st*.55; n=np.zeros(lin.shape,np.float32); n[...,:2]=height_n(h,1.3)*np.clip(fur*4,0,1)[...,None]; q=f['p'][cov]; po=_put(cov,AM.vnoise(q/.0006,71)); n[...,:2]+=height_n(po,.9)*(f['nl']+f['pad'])[...,None]; n[...,2]=1; n/=np.linalg.norm(n,axis=-1,keepdims=True); nw=np.clip((n+1)*127.5+.5,0,255).astype(np.uint8); rough=.84-.07*np.clip(st,-1,1); rough=rough*(1-f['nl'])+.42*f['nl']; rough=np.where(f['socket']>.5,.35,rough)
    ao=m.X.get('_ao'); ao=K.vertex_ao(m.P,m.F,m.N,rays=96,dist=.07) if ao is None else ao; m.X['_ao']=ao; A=K.interp(f['tid'],K.rast(m.U[m.F],S)[1],ao[m.F]); occ=np.clip((.28+.72*A)*(1+.06*np.clip(st,-1,1)),0,1); a8=K.to_srgb(K.fill(lin.astype(np.float32),cov)); o=np.stack([K.fill(occ,cov),K.fill(rough,cov),np.zeros((S,S))],-1); z=S//2; o=np.clip(cv2.resize(o.astype(np.float32),(z,z),interpolation=cv2.INTER_AREA)*255+.5,0,255).astype(np.uint8); fu=np.clip(cv2.resize(K.fill(fur.astype(np.float32),cov),(z,z),interpolation=cv2.INTER_AREA)*255+.5,0,255).astype(np.uint8); return K.save_set(out,a8,K.fill(nw,cov),o,fu,extra=dict(alpha='fur length'),avg=True)
EYES={'verde':('#a9a75c','#67713a'),'ambar':('#b98236','#7a4a18'),'azul':('#8fabbd','#54768c'),'amarillo':('#bfa748','#85702c')}
def eye_tex(name,out,S=256):
    y,x=np.mgrid[0:S,0:S]; u=(x+.5)/S*2-1; v=(y+.5)/S*2-1; r=np.hypot(u,v)*np.pi*.62; th=np.arctan2(v,u); a,b=[L3(c) for c in EYES[name]]; rg=np.random.default_rng(3); t=np.linspace(-np.pi,np.pi,721); fib=np.interp(th,t,cv2.GaussianBlur(rg.normal(0,1,(1,721)).astype(np.float32),(0,0),1.2)[0]*2.0); R0=.86; k=np.clip(r/R0,0,1); c=np.ones((S,S,3))*a; mixv=np.clip(.15+.85*(1-k)**.8+.12*fib,0,1); c=c*(1-mixv[...,None])+np.ones_like(c)*b*mixv[...,None]; c*=(1+.10*fib*(k>.3))[...,None]; c*=(1-.55*sm(.80,1.0,k))[...,None]
    pw=.23; ph=.60; d=np.hypot(u*np.pi*.62/pw,v*np.pi*.62/ph); c*=sm(.92,1.05,np.maximum(d,np.abs(u*np.pi*.62)/pw*0))[...,None]; sc=np.ones_like(c)*L3('#3a2a24'); s=sm(R0-.02,R0+.05,r)[...,None]; c=c*(1-s)+sc*s; o=np.zeros((S,S,3),np.uint8); o[...,0]=235; o[...,1]=14; n=np.full((64,64,3),(128,128,255),np.uint8); return K.save_set(out,K.to_srgb(c.astype(np.float32)),n,o[::4,::4],np.zeros((64,64),np.uint8))
COATS={'milka':('milka','verde',0),'naranja':('naranja','ambar',1.),'negro':('negro','amarillo',1.),'carey':('carey','ambar',.7),'blanco':('blanco','azul',.5),'gris_atigrado':('gris_atigrado','verde',1.3),'calico':('calico','verde',.7),'pardo_blanco':('pardo_blanco','amarillo',1.)}
SPECS={'cat':dict(spec={},scale=1.,fur=dict(length=.0135),coats=list(COATS)),
 'kitten':dict(scale=.50,spec={'pelvis':dict(s=(1.06,1.05,.90)),'spine1':dict(s=(1.08,1.06,.90),off=(1,1,.86)),'spine2':dict(s=(1.10,1.08,.90),off=(1,1,.86)),'chest':dict(s=(1.05,1.02,.92),off=(1,1,.86)),'neck1':dict(s=(1.05,1.05,1.),off=(1,1,.86)),'neck2':dict(s=(1.1,1.1,1)),'head':dict(s=(1.38,1.38,1.30),off=(1,1.05,1.05)),'jaw':dict(s=(1.38,1.38,1.22),off=(1.38,1.38,1.30)),'ear_*':dict(s=(1.28,1.25,1.25),off=(1.38,1.38,1.30)),'lid_*':dict(s=(1.38,1.38,1.30),off=(1.38,1.38,1.30)),'upperarm_*':dict(s=(1.12,.96,1.08),off=(1.02,.96,1)),'forearm_*':dict(s=(1.2,.90,1.2),off=(1,.92,1)),'hand_*':dict(s=(1.3,.9,1.25),off=(1,.88,1)),'paw_*':dict(s=(1.32,1.05,1.25)),'scapula_*':dict(s=(1.02,1,1)),'thigh_*':dict(s=(1.08,.98,1.05)),'shin_*':dict(s=(1.2,.92,1.15),off=(1,.94,1)),'hock_*':dict(s=(1.3,.9,1.25),off=(1,.90,1)),'toes_*':dict(s=(1.32,1.05,1.25)),**{f'tail{i}':dict(s=(1.35,1.35,.8),off=(1,1,.74)) for i in range(2,7)},'tail1':dict(s=(1.25,1.25,1))},fur=dict(length=.0085),coats=['gris_atigrado','negro','naranja','milka'])}
def rigs(name):
    s=SPECS[name]; R=AR.Rig('quad',WP,'cat'); m=AM.Mesh(np.zeros((R.n,3)),np.zeros((1,3),int),np.zeros((R.n,2)),np.eye(R.n)); m.P=R.wp.copy(); m.P[:,1]=np.maximum(m.P[:,1],.0); lo=[i for i,n in enumerate(R.names) if n[:-2] in('paw','toes')]
    v,f,vm,uv=sculpt(); W=weights(v,R); b=AM.Mesh(v,f*0,np.zeros((len(v),2)),W); R2=R
    if s['spec']: b,R2=D.reshape(b,R,s['spec'],s['scale'])
    R2.skin=(b.P.copy(),b.W.copy()); return R2
def build(name,mesh=True,tex=True):
    s=SPECS[name]; m,R0=base_mesh(); cb=m.X['comb']; e=eyes(R0)+[whiskers(R0)]; st={}
    al=AM.merge([m]+e); 
    if s['spec']: P1=al.P.copy(); al,R=D.reshape(al,R0,s['spec'],s['scale']); n0=al.N.copy(); al.normals(); al.N[np.isnan(al.N).any(1)|(np.linalg.norm(al.N,axis=1)<.5)]=[0,1,0]; bad=(al.N*n0).sum(1)<.3; al.N[bad]=n0[bad]
    else: R=R0
    m2=AM.Mesh(al.P[:len(m.P)],m.F,m.U,m.W,X=dict(m.X)); m2.N=al.N[:len(m.P)].copy(); m2.X['comb']=cb; c0=s['coats'][0]
    if mesh:
        fr=np.zeros((len(al.P),4)); fr[:len(m.P),:3]=cb; fr[:len(m.P),3]=1; mt=[AM.mat('fur',f'tex/chars/animals/cat_{c0}.gtex'),AM.mat('eye',f'tex/chars/animals/cat_eye_{COATS[c0][1]}.gtex',clearcoat=1),AM.mat('whisker',None,'hair',baseColor=[.85,.83,.80,1],roughness=.45,metalness=0,doubleSided=True)]; h=float(R.wp[R.ix['scapula_l']][1])
        G=D.GROUPS; st=AM.write(os.path.join(AM.PUB,f'chars/animals/{name}.gmdl'),name,al,R,mt,dict(species='cat',anim=name,clips='anim/animals.gbin',fur=dict(material=0,density=2.4e6,droop=.8,clump=.0025,mask='orm.a',comb='comb.xyz',**s['fur']),shoulderHeight=round(h,3)),ratios=(1,.40,.14,.045),dist=[4,12,36,140],comb=fr,groups=G)
    if tex and name=='cat':
        st['tex']={c:textures(m2,R0,COATS[c][0],os.path.join(AM.PUB,f'tex/chars/animals/cat_{c}.gtex')) for c in (tex if isinstance(tex,(list,tuple)) else COATS)}
        for k in EYES: eye_tex(k,os.path.join(AM.PUB,f'tex/chars/animals/cat_eye_{k}.gtex'))
    return st,R
if __name__=='__main__':
    a=sys.argv[1:]; t=[x[5:] for x in a if x.startswith('coat=')]; a=[x for x in a if not x.startswith('coat=')]
    for n in (a or SPECS): print(n,build(n,tex=t or True)[0],flush=True)
