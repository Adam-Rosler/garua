"""surfboard_short 6'0", surfboard_fish 5'8", surfboard_long 9'1" - polyurethane boards with glassed or boxed fins (original shapes + artwork).  Lying deck up on the ground, nose +Z."""
import sys,time; from vk.moto import *; from vk.livery import *; from vk.vehicle import M as Mat, T as Tex
IN=.0254
CFG={'surfboard_short':dict(L=1.829,W=.476,T=.0600,wide=.02,nose=.292,tail=.368,nr=.118,tr=.052,tailk='squash',fins='thruster',size=(2048,2048),name='Corta 6\'0"',mass=2.7,vol=28.5),
 'surfboard_fish':dict(L=1.727,W=.533,T=.0620,wide=.06,nose=.390,tail=.410,nr=.080,tr=.036,tailk='swallow',fins='twin',size=(2048,2048),name='Pez 5\'8"',mass=3.0,vol=33.0),
 'surfboard_long':dict(L=2.769,W=.572,T=.0760,wide=.05,nose=.460,tail=.380,nr=.105,tr=.048,tailk='square',fins='single',size=(2048,2048),name='Larga 9\'1"',mass=6.4,vol=69.0)}
def shape(id):
    """station functions: half width w(z), bottom rocker y(z), thickness t(z)"""
    c=CFG[id]; L=c['L']; h=L/2; f12=.3048
    tw={'squash':.066,'swallow':.120,'square':.075}[c['tailk']]
    ks=[(-h,tw),(-h+.030,tw+.026 if c['tailk']!='swallow' else tw+.012),(-h+f12,c['tail']/2),(c['wide']-.35*L*.5,c['W']/2*.955),(c['wide'],c['W']/2),(c['wide']+.36*L*.5,c['W']/2*.93),(h-f12,c['nose']/2),(h-.10,c['nose']/2*(.52 if id!='surfboard_long' else .66)),(h-.022,c['nose']/2*(.185 if id!='surfboard_long' else .34)),(h-.004,.012 if id!='surfboard_long' else .040),(h,.0012)]
    from scipy.interpolate import PchipInterpolator
    # superellipse like tips: interpolate w^2 near the ends for a round outline
    z=np.array([k[0] for k in ks]); w=np.array([k[1] for k in ks]); fw=PchipInterpolator(z,w); W=lambda q: fw(np.clip(q,-h,h))
    ry=lambda q: np.where(q>0,c['nr']*(np.clip(q,0,h)/h)**2.35,c['tr']*(np.clip(-q,0,h)/h)**2.1); fo=PchipInterpolator([-h,-h+.04,-h+f12,-.15*L,.05*L,h-f12,h-.05,h],np.array([.016,.022,.62*c['T'],.94*c['T'],c['T'],.60*c['T'],.024,.012])); return W,ry,fo,h
def build(id):
    c=CFG[id]; v=Vehicle(id); v.gr=(-1,.5,0,.05); t0=time.time(); W,ry,fo,h=shape(id); hw=c['W']/2
    lv=v.lv=Livery(id,(-hw,-.12,-h),(hw,.30,h),size=c['size'],pk=((2040-24)/(c['L']+.07),0,(2040-24)/(c['L']+.07))) if 0 else v_liv(v,id,hw,h,c); v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0,clearcoat=.8); v.mats['fin']=Mat((.80,.33,.06) if id=='surfboard_fish' else (.02,.022,.025) if id=='surfboard_short' else (.55,.10,.05),.18,cc=.6); v.mats['leash']=Mat((.05,.05,.052),.35,cc=.4); v.mats['eva']=Mat((.035,.036,.038),.88,set=Tex('rubber'))
    A_=lambda ps,node='body',lod=1,M=None,mirror=False,**k: pieces(v,ps,node,lod,M=M,mirror=mirror,**k)
    n=84 if id!='surfboard_long' else 96; zz=h*np.sin(np.linspace(-np.pi/2,np.pi/2,n)); u=np.linspace(0,1,13); y0=float(-min(ry(zz).min(),0))+(.004)
    def ring(z):
        w=float(W(z)); t=float(fo(z)); b=float(ry(z))+y0; hard=np.clip((-z-.25*h)/(.5*h),0,1); ap=.43-.06*hard; ra=t*ap      # rail apex height
        conc=.0045*np.exp(-((z+.15*h)/(.45*h))**2); up=[]
        for q in np.sin(np.linspace(0,np.pi/2,11)): yy=b+ra+(t-ra)*(1-q**2.6)**.50 if q<1 else b+ra; up.append((w*q,yy))
        lo=[]
        for q in np.sin(np.linspace(np.pi/2,0,11))[1:]: e=3.2+6*hard; lo.append((w*(q*.965+.035*q**4),b+ra*(1-(1-q**e)**.55)+conc*(1-np.clip(q/.75,0,1)**2)*1.0))
        return np.array(up+lo)
    R_=[ring(z) for z in zz]; G=np.array([[(x,y,z) for x,y in r] for r,z in zip(R_,zz)])
    if c['tailk']=='swallow':      # notch: pull the centre of the tail forward
        d=np.clip(1-(G[...,2]+h)/.16,0,1); k=np.clip(1-G[...,0]/np.maximum(G[:,10,0][:,None],1e-6),0,1); G[...,2]+=.115*d**1.2*k**1.1
    m=grid(G,smooth=55); m=m if (m.N*(m.V-np.array([0,.5*fo(0)+y0,0])))[np.abs(m.V[:,2])<h*.8].sum()>0 else m.flip(); m=sym(m); tail=m; m=simplify(m,0,.00035,1.6); up=m.N[m.F].mean(1)[:,1]; cy=m.V[m.F].mean(1)
    side=np.array([up>-.18]).ravel(); v.add(m.select(side),'paint',face='t',lod=3); v.add(lv.uv_map(m.select(~side),'bot',lambda V:(h+.03+V[:,2],hw+.03+V[:,0])),'paint',uvok=True,lod=3)
    # tail cap
    e=G[0]; cap=np.vstack([e,(e*np.array([-1,1,1]))[::-1][1:-1]]); 
    if c['tailk']!='swallow': cm=poly_mesh(P2(cap[:,:2])).flip().tr(0,0,-h); v.add(cm,'paint',face='t',lod=2)
    else:
        g=np.stack([np.vstack([G[0][:11],G[0][:11]*np.array([-1,1,1])])*0 if 0 else G[0][:11],G[0][20:9:-1]],1); q=sheet(g,(0,0,-1),40); v.add(sym(q),'paint',face='t',lod=2)
    # deck height helper + stringer is painted; leash plug, pad, fins
    dk=lambda x,z: hit(m,np.array([[x,1.0,z]]),(0,-1.,0)); bt=lambda x,z: hit(m,np.array([[x,-1.0,z]]),(0,1.,0))
    zl=-h+(.105 if c['tailk']!='swallow' else .185); v.info['zl']=zl; P,N,_=dk(0,zl); M_=frame(P[0]+N[0]*.0006,N[0],(0,0,1)); A_([(lathe([(0,-.006),(.0085,-.006),(.0105,.0),(.0140,.0),(.0140,-.001)],20).xf(M_),'plastic_black'),(cyl((-.010,0,-.002),(.010,0,-.002),.0016,6).xf(M_),'chrome')],lod=1)
    if id!='surfboard_long':      # traction pad: three pieces with kicker
        zc=-h+(.215 if c['tailk']!='swallow' else .285); 
        for x0,x1,za,zb in((-.032,.032,-.145,.120),(.037,.150,-.135,.108),(-.150,-.037,-.135,.108)):
            g=[]; mid=x0<0<x1
            for x in np.linspace(x0,x1,8):
                q=0 if mid else (abs(x)-.037)/.113; e=((x-x0)/(x1-x0)*2-1) if mid else 0; a,b=za+.020*q**2.2+.004*e*e,zb-.062*q**1.7-.010*e*e; zs=np.linspace(a,b,20); lim=.80*W(zc+zs); g.append([(float(np.clip(x,-l,l)),0,zc+zt) for zt,l in zip(zs,lim)])
            g=np.array(g).transpose(1,0,2); O=g.reshape(-1,3)+np.array([0,1.0,0]); P,N,_=hit(m,O,(0,-1.,0)); kick=.022*smoothstep(-.075,-.135,g[...,2]-zc); th=.0050+kick; Q=(P+N*th.reshape(-1,1)).reshape(g.shape); r=np.concatenate([(P.reshape(g.shape))[:,:1],Q,(P.reshape(g.shape))[:,-1:]],1); top=sheet(r,(0,1,0),40); A_([(top,'eva')],'pad',lod=2)
            for j,s_ in((0,-1),(-1,1)): f=np.stack([P.reshape(g.shape)[j],Q[j]],0); A_([(sheet(f,(0,0,s_),40),'eva')],'pad',lod=1)
            gr=[]
            for i in range(6,18,1): gr.append(tube(Q[i]+np.array([0,.0004,0]),.0016,4,caps=False))
            A_([(merge(gr),'plastic_black')],'pad',lod=0)
        v.nodes['pad']['p']=np.array([0,.06,zc])
    def fin(base,ht,rake,x,z,toe=0,cant=0,t=.0085,mat='fin'):
        s_=np.linspace(0,1,9); a=np.linspace(0,1,9); g=[]
        for q in s_:
            ch=base*(1-q**2.4)**.62*(1-.18*q)+.004; le=base*.5-rake*q**1.55; tt=t*(1-.72*q); row=[(math.copysign(1,1)*0,)]*0
            f=[(le-ch*(1-math.cos(p*np.pi))/2,tt*.5*1.6*(math.sqrt(max((1-math.cos(p*np.pi))/2,0))*1.35*(1-(1-math.cos(p*np.pi))/2))) for p in a]; g.append([(xx,-ht*q,zz_) for zz_,xx in f]+[(-xx,-ht*q,zz_) for zz_,xx in f[::-1][1:-1]])
        f=loft([np.array(r) for r in g],caps=(False,True),smooth=55); f=sgnflip(f,(0,-ht/2,0),(1,0,1)); P,N,_=bt(x,z); M_=at(*(P[0]+np.array([0,.006,0])),ry=toe,rz=cant); return [(f.xf(M_),mat)]
    if c['fins']=='thruster':
        A_(fin(.112,.116,.072,0,-h+.090),'fins',lod=2)
        for s in(1,-1): A_(fin(.112,.116,.072,s*.128,-h+.285,toe=-s*3.5,cant=s*7),'fins',lod=2)
    elif c['fins']=='twin':
        for s in(1,-1): A_(fin(.150,.130,.066,s*.142,-h+.200,toe=-s*2.5,cant=s*5),'fins',lod=2)
    else: A_(fin(.170,.245,.130,0,-h+.200,t=.012),'fins',lod=2); P,N,_=bt(0,-h+.22); A_([(rbox(.026,.004,.270,.001,1,tuple(P[0]+np.array([0,.0015,0]))),'plastic_black')],'fins',lod=1)
    lo=-v.bounds()[0][1]; v.info['lift']=lo
    # leash: cuff + coiled cord next to the board tail, separate optional node
    P,N,_=dk(0,zl); p0=P[0]+np.array([0,.006,0]); L_=[p0,p0+np.array([.02,.012,-.05]),p0+np.array([.05,.0,-.12]) if 0 else p0+np.array([.055,.002,-.045])]; ph=np.linspace(0,2.4*2*np.pi,60); ct=np.array([.0,0,-h+.36+.0]); rr=.105-.018*ph/ph[-1]; cu=np.stack([.02+np.sin(ph)*rr*.95,0*ph,ct[2]+.17+np.cos(ph)*rr*1.25],1); P,N,_=hit(m,cu+np.array([0,1.,0]),(0,-1.,0)); cu=P+N*.0045+np.array([0,1,0])*(.0035*(ph/(2*np.pi)).astype(int))[:,None]; pa=np.vstack([p0+np.array([0,.001,0]),p0+np.array([.008,.012,.018]),cu]); A_([(tube(spline_path(pa,110),.0036,7),'leash')],'leash',lod=1); a=np.linspace(0,2*np.pi,25)[:-1]; cc=cu[-1]+np.array([.055,.030,.055]); A_([(sweep(np.stack([cc[0]+np.cos(a)*.040,cc[1]+np.sin(a)*.030,np.full(24,cc[2])],1),rect(-.002,-.025,.002,.025,.001,1),closed=True,up=(0,0,1)) if 0 else sweep(np.stack([cc[0]+np.cos(a)*.040,cc[1]-.002+np.sin(a)*.028,np.full(24,cc[2])],1),rect(-.0025,-.024,.0025,.024,.001,1),closed=True,up=(0,0,1)),'webbing')],'leash',lod=1); v.nodes['leash']['p']=p0
    # LOD3
    k=np.unique(np.r_[np.linspace(0,n-1,13).astype(int)]); g3=sheet(G[k][:, [0,6,10,14,20]],None or (0,1,0),50) if 0 else grid(G[k][:, [0,6,10,14,20]],smooth=60); g3=g3 if (g3.N*(g3.V-np.array([0,.03+y0,0])))[:,1].sum()>0 else g3.flip(); g3=sym(g3); sd=g3.N[g3.F].mean(1)[:,1]>-.18; v.add_low(lv.uv(g3.select(sd),force='t'),'paint'); v.add_low(lv.uv_map(g3.select(~sd),'bot',lambda V:(h+.03+V[:,2],hw+.03+V[:,0])),'paint')
    if v.info.get('k',1): 
        for (s,z,b,ht) in {'thruster':((0,-h+.09,.11,.116),(1,-h+.285,.11,.116),(-1,-h+.285,.11,.116)),'twin':((1,-h+.2,.15,.13),(-1,-h+.2,.15,.13)),'single':((0,-h+.2,.17,.245),)}[c['fins']]: P,N,_=bt(s*.135,z); q=Mesh([[s*.135,P[0][1],z+b/2],[s*.135,P[0][1],z-b/2],[s*.135,P[0][1]-ht,z-b*.7]],[[0,1,2],[0,2,1]]); v.add_low(q.flat(),'fin','fins')
    if 'pad' in v.nodes: P,N,_=dk(0,-h+.2); v.add_low(rbox(.30,.012,.25,0,0,(0,P[0][1]+.002,-h+.22)),'eva','pad')
    v.nodes['fins']['p']=np.array([0,0,-h+.2]); 
    # stand on the fins: raise everything so that the lowest point touches y=0
    lo=-v.bounds()[0][1]
    for p in v.parts: p['m'].V=p['m'].V+np.array([0,lo,0])
    for p in v.low: p['m'].V=p['m'].V+np.array([0,lo,0])
    for q,d in v.nodes.items():
        if q!='body': d['p']=d['p']+np.array([0,lo,0])
    v.info.update(lift=lo+y0); print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); return v
def v_liv(v,id,hw,h,c):
    """deck (t face) + bottom patch, equal density"""
    ppm=min((2048-24)/(2*h+.06),(2048-40)/(2*(2*hw+.06)+.02)); lv=Livery(id,(-hw,-.001,-h),(hw,.001,h),size=c['size'],pk=(1,0,ppm)); yt=int(lv.F['t'][1]+(2*hw+.06)*ppm)+8; lv.F['bot']=(8,yt,ppm); lv.A['bot']=(2*h+.06,2*hw+.06); lv.R['bot']=(8,yt,8+(2*h+.06)*ppm,yt+(2*hw+.06)*ppm); assert yt+(2*hw+.06)*ppm<2041; return lv
ART={'surfboard_short':{'a':dict(base=(.95,.95,.93),c=((.05,.36,.46),(.95,.42,.12),(.98,.80,.25)),k='chevron',logo='ZARZA'),'b':dict(base=(.96,.95,.90),c=((.86,.10,.12),(.10,.12,.16),(.96,.95,.90)),k='nose',logo='ZARZA'),'c':dict(base=(.12,.13,.15),c=((.62,.85,.10),(.92,.92,.90),(.30,.32,.35)),k='chevron',logo='ZARZA')},
 'surfboard_fish':{'a':dict(base=(.95,.78,.42),c=((.80,.24,.10),(.12,.33,.36),(.97,.93,.82)),k='sun',logo='Punta Roca'),'b':dict(base=(.42,.72,.70),c=((.97,.93,.82),(.92,.42,.26),(.10,.22,.28)),k='band',logo='Punta Roca'),'c':dict(base=(.95,.94,.90),c=((.88,.36,.52),(.35,.55,.72),(.98,.84,.45)),k='sun',logo='Punta Roca')},
 'surfboard_long':{'a':dict(base=(.95,.92,.82),c=((.64,.12,.08),(.95,.66,.20),(.12,.22,.30)),k='classic',logo='Olas de Garúa'),'b':dict(base=(.55,.74,.72),c=((.97,.94,.85),(.14,.30,.36),(.93,.55,.30)),k='classic',logo='Olas de Garúa'),'c':dict(base=(.96,.95,.92),c=((.12,.28,.52),(.94,.92,.88),(.80,.20,.14)),k='classic',logo='Olas de Garúa')}}
def livery(v,k):
    id=v.id; q=ART[id][k]; c=CFG[id]; W,ry,fo,h=shape(id); hw=c['W']/2; lv=v.lv.begin(); B=q['base']; a,b,d=q['c']; zz=np.linspace(-h,h,160); w=W(zz)
    def art(F,sg_,zf,yf,logo):      # (z,x) drawing on deck or bottom
        X=lambda pts: [(zf(z),yf(x)) for z,x in pts]; P=lambda pts,col,al=1.0: F.poly(X(pts),col,al)
        F.poly([(-9,-9),(9,-9),(9,9),(-9,9)],B)
        if q['k']=='chevron':
            for i,(z0,wd,col) in enumerate(((h*.42,.10,a),(h*.27,.05,b),(h*.17,.03,d))): P([(z0+.30,0),(z0,1),(z0-wd,1),(z0-wd+.30,0),(z0-wd,-1),(z0,-1)],col)
        elif q['k']=='nose':
            P([(h+.1,-1),(h+.1,1),(h*.52,1),(h*.40,0),(h*.52,-1)],a); P([(h*.50,1),(h*.38,0),(h*.50,-1),(h*.47,-1),(h*.35,0),(h*.47,1)],b)
        elif q['k']=='sun':
            for i in range(17): t0,t1=np.radians(i*360/17),np.radians((i+.5)*360/17); P([(h*.30,0),(h*.30+3*math.cos(t0),3*math.sin(t0)),(h*.30+3*math.cos(t1),3*math.sin(t1))],d,.85)
            t=np.linspace(0,2*np.pi,60); P([(h*.30+.135*math.cos(x),.135*math.sin(x)) for x in t],a); P([(-.30*h,1),(-.36*h,-1),(-.44*h,-1),(-.38*h,1)],b); P([(-.42*h,1),(-.48*h,-1),(-.51*h,-1),(-.45*h,1)],a)
        elif q['k']=='band':
            P([(.55*h,1),(.35*h,-1),(.08*h,-1),(.28*h,1)],a); P([(.24*h,1),(.04*h,-1),(-.02*h,-1),(.18*h,1)],b); P([(-.62*h,1),(-.70*h,-1),(-2*h,-1),(-2*h,1)],d)
        else:
            for x0,x1,col in((.10,.145,a),(.158,.170,b)): 
                for s in(1,-1): P([(z,s*(x0+.10*(z/h)**2*.0)) for z in(-h,h)]+[(z,s*x1) for z in(h,-h)],col)
            P([(h*.70,1),(h*.66,0),(h*.70,-1),(h+.1,-1),(h+.1,1)],a); P([(h*.67,1),(h*.63,0),(h*.67,-1),(h*.64,-1),(h*.60,0),(h*.64,1)],b)
        # rail tape + stringer
        for s in(1,-1): F.poly(X([(z,s*x) for z,x in zip(zz,w*.985)]+[(z,s*x) for z,x in zip(zz[::-1],w[::-1]*.955)]),d if q['k']!='classic' else B,.0 if q['k'] in('nose','classic') else .9)
        P([(-h,-.0022),(h,-.0022),(h,.0022),(-h,.0022)],(.42,.27,.13),.95)
        ft='Shrikhand-Regular' if id=='surfboard_fish' else 'Pacifico-Regular' if id=='surfboard_long' else 'BarlowCondensed-ExtraBoldItalic'; dark=sum(B)<1.0; ink=(.93,.93,.9) if dark else (.07,.08,.10)
        F.text(q['logo'],zf(.05*h if id!='surfboard_long' else .25*h),yf(-sg_*.016),.040 if id!='surfboard_long' else .05,ft,ink,rot=0); F.text(c['name']+' · Hecho en Lima',zf(-.10*h if id!='surfboard_long' else .10*h),yf(sg_*.050),.009,'Barlow-Medium',ink)
    with lv.face('t') as F: art(F,1,lambda z:z,lambda x:x,1)
    with lv.face('bot') as F: art(F,-1,lambda z:z+h+.03,lambda x:x+hw+.03,1)
    # wax on the deck: baked as rough cloudy film with a comb pattern
    def rm(L,r):
        y,x=np.mgrid[0:L.H,0:L.W]; x0,y0,x1,y1=L.R['t']; z=h+.03-(x-x0)/L.F['t'][2]; xx=(y-y0)/L.F['t'][2]-hw-.03; n=noise(1024,3,40,5); n=np.tile(n,(2,2))[:L.H,:L.W]; g=np.clip(1.25-(xx/(hw*.80))**2-((z+.10*h)/(h*(.62 if id!='surfboard_long' else .80)))**4+.25*n,0,1)*((y>=y0)&(y<=y1)); return np.where(g>0,r*(1-g)+(.62+.10*n)*g,r)
    al=lv.finish(f'{id}_{k}',dirt=.0,wear=.0,chips=.0,wheels=[],seed=501+ord(k),film=.018,paint_rough=.12,decal_rough=.13,rust=False,dust=(.70,.66,.55),rough_map=rm); return al
def meta(v):
    id=v.id; c=CFG[id]; W,ry,fo,h=shape(id); l=v.info['lift']; hw=c['W']/2; pts=[(s*float(W(z)),float(ry(z))+l+float(fo(z))*q,z) for z in np.linspace(-h,h,14) for s in(1,-1) for q in(0,1)]
    info.record(v,'Zarza' if id=='surfboard_short' else 'Punta Roca' if id=='surfboard_fish' else 'Olas de Garúa',c['name'],'surfboard',c['mass'],0,0,(0,l+.03,-.05),role='watercraft',wheels=[],seats=[((0,float(l+fo(0)),-.10*h),0,'','stand')],hulls=[info.hull(np.array(pts))],gears=[],rev=0,drive='none',brake=0,steer=0,susp=(0,0,0),grip=0,cd=.1,area=.2,paints=[('blanco',(.80,.80,.78),1)],liveries=[(f'arte_{k}',f'{id}_{k}',w) for k,w in zip(ART[id],(45,30,25))],sound=dict(type='board'),spawn=.0,price={'surfboard_short':2100,'surfboard_fish':2300,'surfboard_long':3400}[id],tank=0,crumple=[],top=12.0,joints={},extra=dict(length=c['L'],volume=c['vol'],waterline=round(l+.6*c['T'],3),deckY=round(float(l+fo(0)),3),leashPlug=[0,round(float(l+fo(v.info['zl'])+ry(v.info['zl'])),3),round(v.info['zl'],3)],optional=['leash','pad','fins'],carry=dict(point=[0,round(l+c['T']*.5,3),.0],under='arm')))
if __name__=='__main__':
    for id in [a for a in sys.argv[1:] if a in CFG] or CFG: v=build(id); v.stats(10) if '-s' in sys.argv else None; v.export(maxd=(8,22,65)); [livery(v,k) for k in ART[id]]; meta(v)
