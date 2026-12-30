"""scooter_e - shared stand-up electric kick scooter, invented operator "Zancudo" (original design)"""
import sys,time; from vk.moto import *; from vk.livery import *
R0,W0,RR0=.112,.050,.066; FB='rim_black'
def _ax(m): return m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
def build():
    id='scooter_e'; v=Vehicle(id); v.gr=(.0,.35,.70,.16); t0=time.time(); lv=v.lv=Livery(id,(-.10,.08,-.48),(.10,.34,.46),size=(1024,1024),ppm=560); lv.aux('stem',.46,.060,1050); lv.aux('deck',.46,.050,1050); lv.aux('id',.090,.120,1300); lv.aux('head',.10,.10,900)
    v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0,clearcoat=.5); v.mats['tyre']['set']='tex/vehicles/h_tyre_moto.gtex'; A_=lambda ps,node='body',lod=1,**k: pieces(v,ps,node,lod,**k)
    ZF,ZR=.440,-.430; AX=np.array([0,R0,ZF]); R2=np.array([0,R0,ZR]); RK=rad(13); U=np.array([0,math.cos(RK),-math.sin(RK)]); FW=np.array([0,math.sin(RK),math.cos(RK)]); H=np.array([0,.300,.366]); RM=np.stack([X_,U,FW],1)
    # deck: aluminium extrusion with rounded edges, rubber mat, neck
    y0,y1=.098,.150; dk=loftz([(.245,0,.126,.070,.022,.020,3.2,3.2),(.225,0,.125,.080,.026,.027,4,4),(.10,0,.124,.085,.026,.028,5,5),(-.26,0,.124,.085,.026,.028,5,5),(-.315,0,.125,.080,.025,.024,4,4),(-.335,0,.127,.066,.018,.016,3.2,3.2)],40,16,q=.0005); v.add(dk,'paint','body',lod=3,face=True)
    A_([(outw(extrude(rect(-.073,-.305,.073,.215,.030,5),.0045,.0012,1,back=False).xf(np.array([[1,0,0,0],[0,0,1,.1493],[0,-1,0,0],[0,0,0,1.]]))),'rubber')]+[(merge([rbox(.132,.0022,.004,0,0,(0,.1548,z)) for z in np.linspace(-.28,.19,20)]),'rubber')],lod=1)
    for s in(1,-1): m=flat((s*.0868,.103,-.23),(0,0,.46),(0,.042,0),2,1,(s,0,0)); v.add(lv.uv_map(m,'deck',(lambda P:(.23-P[:,2],P[:,1]-.099)) if s>0 else (lambda P:(P[:,2]+.23,P[:,1]-.099))),'paint','body',lod=1,uvok=True); A_([(rbox(.004,.018,.060,.002,1,(s*.0872,.124,z)),'lens_amber') for z in(-.27,)],lod=0)
    nk=sweep(spline_path([(0,.122,.215),(0,.136,.285),(0,.190,.345),(0,.262,.373)],16),rect(-.021,-.036,.021,.036,.012,3),up=(1,0,0),scale=np.linspace(1.35,.92,16),smooth=50); v.add(nk,'paint','body',lod=2,face=True); A_([(cyl(H-U*.075,H+U*.040,.0275,22,.004,2),FB)],lod=2); A_([(rbox(.030,.050,.026,.006,2,(0,.182,.300)).rot('x',-35,(0,.182,.300)),FB)],lod=0)
    # rear: arms, wheel, disc, fender + brake lamp
    for s in(1,-1): A_([(outw(extrude(rpoly([(-.290,.140,.012),(-.290,.106,.012),(-.425,.092,.018),(-.452,.106,.018),(-.448,.128,.016),(-.330,.146,.02)],4),.008,.002,1)).xf(np.array([[0,0,1,s*.047-.004],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])),FB),(lathe([(0,.010),(.009,.010),(.0095,0)],6).xf(frame((s*.051,R0,ZR),(s,0,0))),'steel')],lod=1)
    def wh(motor): 
        o=[(tyre2(R0,W0,RR0,36,6),'tyre'),(_ax(lathe([(RR0+.004,-.022),(RR0+.004,-.019),(RR0-.004,-.017),(RR0-.004,.017),(RR0+.004,.019),(RR0+.004,.022),(RR0-.006,.022),(RR0-.008,.016)],32,'x',smooth=35)),'alu')]
        if motor: o+= [(_ax(lathe([(0,.026),(.018,.026),(.022,.021),(.050,.019),(.058,.015),(.059,-.015),(.050,-.019),(.022,-.021),(.018,-.026),(0,-.026)],32,'x',smooth=30)),FB)]
        else: o+= [(hub2(.018,.060,.024,18),'alu'),(merge([sweep([(0,.018*math.cos(a),.018*math.sin(a)),(0,.060*math.cos(a+.12),.060*math.sin(a+.12))],rect(-.010,-.006,.010,.006,.003,1),up=(1,0,0),caps=False) for a in np.arange(5)/5*2*np.pi]),'alu')]
        return o
    W_=lambda ps,c,node: pieces(v,[(m.tr(*c),t) for m,t in ps],node,lod=2); v.node('wheel_r',R2,None,steer=False,drive=False,r=R0,w=W0); W_(wh(False)+disc2(.055,.034,.036,.003,26),R2,'wheel_r'); A_([(m.tr(*R2),t) for m,t in caliper2(.055,.034,70,FB,.50)],lod=1)
    v.add(fender(R0+.012,.066,62,-88,'plastic_black',.008,.006,16,5,.0025,tuple(R2))[0][0],'plastic_black','body',lod=2); v.node('light_tail',(0,.180,-.545)); A_([(rbox(.040,.020,.012,.004,1,(0,.186,-.541)).rot('x',30,(0,.186,-.541)),'lens_red')],'light_tail',lod=1); A_([(rbox(.030,.010,.004,.001,1,(0,.186,-.5475)).rot('x',30,(0,.186,-.541)),'em_tail')],'light_tail',lod=1); v.node('light_brake',(0,.18,-.545)); A_([(rbox(.030,.004,.004,.001,1,(0,.180,-.5475)).rot('x',30,(0,.186,-.541)),'em_brake')],'light_brake',lod=1)
    kp=np.array([.060,.108,.02]); st_=unit(np.array([.04,.0,-1.])); dp=unit(np.array([.55,-.83,-.05])); kx=unit(np.cross(st_,dp)); kang=math.degrees(math.acos(st_@dp)); v.node('kickstand',kp); A_([(tube([kp,kp+st_*.125],[.0060,.0050],8),'alu'),(ellipsoid(.007,.006,.012,8,6,tuple(kp+st_*.128)),'rubber')],'kickstand',lod=1); v.info['kick']=(kx,kang)
    # front fork + stem
    F='fork'; v.node(F,H,R=RM); A_([(cyl(H-U*.082,H-U*.076,.030,20),'alu'),(cyl(H+U*.041,H+U*.050,.0290,20,.002,1),'alu')],F,lod=1); cr=H-U*.090
    for s in(1,-1): A_([(sweep(spline_path([tuple(cr+X_*s*.012),tuple(cr+X_*s*.040-U*.012),(s*.044,.195,.412),(s*.044,R0+.004,ZF-.002)],12),rect(-.0055,-.017,.0055,.017,.004,2),up=(0,0,1),scale=np.linspace(1.1,.80,12)),FB),(lathe([(0,.010),(.009,.010),(.0095,0)],6).xf(frame((s*.049,R0,ZF),(s,0,0))),'steel')],F,lod=2)
    A_([(rbox(.090,.026,.046,.010,2).xf(frame_xy(cr-U*.004,X_,U)),FB)],F,lod=1); v.node('wheel_f',AX,F,steer=True,drive=True,r=R0,w=W0); W_(wh(True),AX,'wheel_f'); v.add(fender(R0+.012,.064,42,-50,'plastic_black',.008,.006,12,5,.0025,tuple(AX))[0][0],'plastic_black',F,lod=2)
    top_=H+U*.800; lt=H+U*.050; ov=lambda r: np.stack([np.cos(np.arange(20)/20*2*np.pi)*r*1.18,np.sin(np.arange(20)/20*2*np.pi)*r],1); q=[lt,lt+U*.10,H+U*.55,top_]; stem=sweep(q,ov(1.0),up=(1,0,0),scale=[.0245,.0265,.0235,.0215],smooth=60); v.add(lv.blank(stem),'paint',F,lod=3,uvok=True); A_([(sweep([lt-U*.001,lt+U*.052],ov(1.0),up=(1,0,0),scale=[.0262,.0274],smooth=60),FB)],F,lod=1)
    for s in(1,-1):  # name along the stem, wrapped on both sides
        a=np.radians(np.linspace(-42,42,7)); G=[]; 
        for t in np.linspace(.17,.63,4): r=np.interp(t,[.05,.15,.55,.80],[.0245,.0265,.0235,.0215])+.0004; G.append([H+U*t+X_*s*r*math.cos(b)+FW*r*1.18*math.sin(b) for b in a])
        m=grid(np.array(G),smooth=60); m=m if (m.N[:,0]*s).sum()>0 else m.flip(); v.add(lv.uv_map(m,'stem',lambda P:(((P-H)@U)-.17,.030+((P-H)@FW)*(1 if s>0 else -1)*.98)),'paint',F,lod=2,uvok=True)
    A_([(rbox(.050,.060,.060,.012,2).xf(frame_xy(H+U*.085,X_,U)),FB),(sweep([tuple(H+U*.085+FW*.034),tuple(H+U*.125+FW*.046),tuple(H+U*.170+FW*.036)],rect(-.012,-.004,.012,.004,.002,1),up=(1,0,0)),'plastic_red')],F,lod=1)
    q=lv.quad('id'); v.add(q.xf(frame(H+U*.70+FW*.034,FW,U)),'paint',F,lod=1,uvok=True); A_([(rbox(.096,.126,.008,.004,1).xf(frame(H+U*.70+FW*.029,FW,U)),'plastic_black')],F,lod=1)
    # cockpit: display, light, bar, grips, brake lever, throttle, bell, indicators
    HB='handlebar'; v.node(HB,top_,F); c=top_+U*.012; A_([(rbox_div(.078,.055,.105,.016,3,(1,1,2)).xf(frame_xy(c+FW*.012,X_,U)),FB),(cyl(c-X_*.235,c+X_*.235,.0135,14),FB)],HB,lod=2); MD=frame(c+U*.0290+FW*.004,U,-FW) if 0 else frame_xy(c+U*.0282+FW*.004,X_*-1,FW); A_([(screen_quad(.056,.076,'escoot').xf(MD),'screen')],HB,lod=1)
    v.node('light_head',c+FW*.068,HB); A_([(lathe([(.020,0),(.016,.005),(0,.008)],18).xf(frame(c+FW*.0645,FW)),'lens_clear'),(lathe([(0,0),(.016,0)],14).xf(frame(c+FW*.0648,FW)),'em_head'),(lathe([(.020,.001),(.0235,.002),(.0235,-.012)],18).xf(frame(c+FW*.0645,FW)),'chrome')],'light_head',lod=1)
    for s in(1,-1): g0=c+X_*s*.125; A_(grip(g0,X_*s,.110,.0170),HB,lod=2); A_([(cyl(c+X_*s*.092,c+X_*s*.118,.0195,14,.004,1),FB)],HB,lod=1); k='l' if s>0 else 'r'; v.node('light_ind_f'+k,c+X_*s*.240,HB); A_([(ellipsoid(.010,.014,.014,12,8,tuple(c+X_*s*.240)),'lens_amber'),(ellipsoid(.007,.010,.010,10,6,tuple(c+X_*s*.240)),'em_ind')],'light_ind_f'+k,lod=0)
    p=c+X_*.105; A_([(sweep(spline_path([p+FW*.012,p+X_*.010+FW*.040,p+X_*.055+FW*.050,p+X_*.110+FW*.044],9),rect(-.0065,-.0035,.0065,.0035,.002,1),up=U),'alu')],HB,lod=1); A_([(rbox(.012,.026,.020,.005,1).xf(frame_xy(c-X_*.120-FW*.020-U*.006,X_,U)),'plastic_red')],HB,lod=0); A_([(lathe([(.017,0),(.0165,.008),(.010,.015),(0,.0175)],16).xf(frame(c+X_*.070+U*.012,U)),'chrome')],HB,lod=0)
    A_(cable([tuple(p+FW*.03),tuple(c+X_*.04+FW*.075-U*.03),tuple(H+U*.60+FW*.0405),tuple(H+U*.30+FW*.0415),tuple(H+U*.12+FW*.046)],.0026),F,lod=0); A_(cable([tuple(H+U*.02+FW*.040),(.018,.20,.330),(.030,.115,.245)],.0026),lod=0); A_(cable([tuple(H-U*.06+X_*.040+FW*.014),(.050,.18,.418),(.052,R0+.012,ZF-.006)],.0030),F,lod=0)
    A_([(rbox(.052,.038,.018,.006,2,(0,.196,-.352)).rot('x',-35,(0,.196,-.352)),FB)],lod=0) if 0 else None
    for nd,c_ in(('wheel_f',AX),('wheel_r',R2)): bike_low(v,nd,c_,R0,W0,10)
    v.add_low(lv.uv(rbox(.17,.05,.58,0,0,(0,.124,-.045))),'paint','body'); v.add_low(cyl(H-U*.08,top_,.026,5).set_uv(*lv.bl),'paint',F); v.add_low(rbox(.47,.03,.03,0,0,tuple(c)),FB,F); v.add_low(rbox(.10,.17,.05,0,0,(0,.17,.42)),FB,F)
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); v.info.update(U=U,c=c); return v
SCH={'a':dict(c='#e7ff2f',d='#15171a',t='#15171a'),'b':dict(c='#15171a',d='#e7ff2f',t='#e7ff2f')}
def livery(v,k):
    q=SCH[k]; lv=v.lv.begin(); c,d,t=map(hexc,(q['c'],q['d'],q['t'])); f='BarlowCondensed-ExtraBoldItalic'
    for F in lv.sides():
        with F: F.rect(-.5,.05,.5,.35,d if k=='a' else hexc('#202327'))
    with lv.face('b') as F: F.rect(-.2,.05,.2,.35,d)
    with lv.face('f') as F: F.rect(-.2,.05,.2,.35,d)
    with lv.face('t') as F: F.rect(-.5,-.12,.5,.12,d)
    with lv.face('stem') as F: F.rect(0,0,.46,.06,c); F.text('ZANCUDO',.215,.0185,.0235,f,t,track=.004); F.text('pica y corre',.405,.022,.011,'Pacifico-Regular',t)
    with lv.face('deck') as F: F.rect(0,0,.46,.05,d); F.text('zancudo',.23,.015,.017,'Barlow-Bold',c,track=.003); F.text('25 km/h MÁX',.055,.017,.009,'BarlowCondensed-Bold',c); F.text('UN SOLO PASAJERO',.40,.017,.009,'BarlowCondensed-Bold',c)
    with lv.face('id') as F:
        F.rect(0,0,.09,.12,(.96,.96,.95)); r=np.random.default_rng(4); n=17; m=r.random((n,n))>.5
        for a,b in((0,0),(0,n-5),(n-5,0)): m[a:a+5,b:b+5]=0; m[a:a+5,b]=1; m[a:a+5,b+4]=1; m[a,b:b+5]=1; m[a+4,b:b+5]=1; m[a+2,b+2]=1
        s=.068/n
        for i in range(n):
            for j in range(n):
                if m[i,j]: F.rect(.011+j*s,.040+i*s,.011+(j+1)*s+.0002,.040+(i+1)*s+.0002,(.05,.05,.06))
        F.text('ESCANEA · Z-0482',.045,.016,.0085,'BarlowCondensed-Bold',(.05,.05,.06))
    lv.bl; r=lv.finish(f'scooter_e_{k}',dirt=.45,wear=.0,chips=.5,wheels=[],seed=170+ord(k),film=.05,paint_rough=.40,decal_rough=.38); return r
def meta(v):
    kx,ka=v.info['kick']; c=v.info['c']; R_=lambda p: [round(float(x),3) for x in p]; info.record(v,'Zancudo','Z1 compartido','scooter',22,R0,W0,(0,.28,-.02),role='scooter_e',name='Zancudo Z1',seats=[((0,.155,-.05),0,'','driver')],hulls=[info.hbox((-.085,.095,-.34),(.085,.155,.24)),info.hbox((-.03,.01,-.55),(.03,.24,-.32)),info.hull(np.array([[x,y,z] for x in(-.045,.045) for y,z in((.01,.36),(.01,.55),(.25,.34),(.25,.45),(1.10,.16),(1.10,.24))])),info.hbox((-.245,1.05,.14),(.245,1.12,.24))],eng=dict(torque=[[0,16],[300,16],[500,15],[700,11],[900,6],[1100,0]],idle=0,red=1100,type='electric',inertia=.004),gears=[1.0],final=1.0,rev=0,drive='fwd',brake=70,steer=60,susp=(.02,5,.4),grip=.80,cd=1.0,area=.55,top=6.9,paints=[('lima',(.62,.82,.03),60),('negro',(.012,.013,.015),40)],liveries=[('lima','scooter_e_a',70),('negro','scooter_e_b',30)],sound=dict(type='electric',cyl=0),spawn=1.3,price=1500,tank=0,crumple=[],joints={'fork':('steer',tuple(v.info['U']),(-60,60)),'kickstand':('hinge',tuple(kx),(0,round(ka,1)))},extra=dict(leanMax=28,stand=True,rider=dict(grips=[R_(c+X_*.18),R_(c-X_*.18)],pegs=[R_((.045,.155,.06)),R_((-.045,.155,-.18))])))
if __name__=='__main__': v=build(); v.export(maxd=(8,20,60)); [livery(v,k) for k in SCH]; meta(v)
