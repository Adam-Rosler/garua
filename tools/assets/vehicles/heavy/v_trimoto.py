"""trimoto - the mototaxi: Avispa "Trimoto 150": the front half of a 125/150 cc motorcycle welded to a covered bench for three (original design).   python v_trimoto.py [-s]"""
import sys,time; import v_moto_125 as MO; from vk.moto import *; from vk.livery import *; from vk.vehicle import M as Mat
DZ=.355; ZF,ZR=1.0,-1.0; RF,RR=MO.RF,.304; TX,WR=.540,.086; H=MO.H+np.array([0,0,DZ]); O=lambda *p: (p[0],p[1],p[2]+DZ); FB='rim_black'; PB='plastic_black'
YE,YC,XW,Z0,Z1=1.745,1.880,.600,-1.220,.760; BOWS=(.74,.36,-.03,-.42,-.80,-1.10)
def crown(z): return YC-.030*((z+.15)/.9)**2
def drop(z): return .150*np.clip((-1.02-z)/.20,0,1)**2
def roofy(x,z):
    """skin of the roof: a crowned vinyl sheet that sags between its bows"""
    x,z=np.asarray(x,float),np.asarray(z,float); u=np.abs(x)/XW; b=np.array(sorted(BOWS)); i=np.clip(np.searchsorted(b,z)-1,0,len(b)-2); t=np.clip((z-b[i])/(b[i+1]-b[i]),0,1); c=crown(z); return c-(c-YE)*u**2.5-.016*np.sin(np.pi*t)**2*(1-u**5)-drop(z)*(1-.15*u)
def build():
    id='trimoto'; v=Vehicle(id); v.gr=(.05,.75,.70,.16); t0=time.time(); lv=v.lv=Livery(id,(-.62,.40,-1.28),(.62,1.90,.92),size=(2048,2048),pk=(425,365,400)); px=lambda k,a,b: lv.px(k,np.stack(np.broadcast_arrays(a,b,0.),-1))/np.array([lv.W,lv.H])
    lv.aux('vis',1.16,.21,850); lv.aux('val',1.98,.15,530); lv.aux('back',.98,.50,740); lv.aux('flap',.20,.26,800); lv.aux('box',.80,.60,640); lv.aux('belly',.56,.60,640); lv.aux('guard',.98,.26,640); lv.aux('kick',.96,.22,440)
    v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0); v.mats['tyre']['set']='tex/vehicles/h_tyre_moto.gtex'
    v.mats['canvas_in']=Mat((.50,.48,.42),.78); v.mats['leather_seat']=dict(v.mats['leather'],baseColor=[.110,.016,.014,1.0],roughness=.55); v.mats['glass_vinyl']=Mat((.80,.83,.79),.24,tr=.70,alpha=.30,mode='blend',ds=True,shading='glass'); v.mats['fringe']=Mat((.72,.44,.03),.85,shading='cloth'); v.mats['fringe_red']=Mat((.50,.02,.03),.85,shading='cloth'); v.mats['plastic_red2']=dict(v.mats['plastic_red'],baseColor=[.42,.012,.010,1.0],roughness=.28)
    v.mats['em_fog']=dict(v.mats['em_head']); v.mats['em_drl_verde']=Mat((.10,.55,.16),.3,em=(.05,1.,.22),shading='emissive'); v.mats['em_drl_rosa']=Mat((.6,.10,.40),.3,em=(1.,.07,.55),shading='emissive')
    A_=lambda ps,node='body',lod=1,M=None,mirror=False,**k: pieces(v,ps,node,lod,M=M,mirror=mirror,**k); B2=lambda ps,node='body',lod=1: (A_(ps,node,lod),A_(ps,node,lod,mirror=True)); PF=lambda m,node='body',lod=3: v.add(m,'paint',node,lod=lod,face=True); PU=lambda m,node='body',lod=3: v.add(m,'paint',node,lod=lod,uvok=True)
    def PS(m,node='body',lod=3):   # parts that lie under the roof on the plan: their tops take the colour of the side, not of the vinyl
        c=m.V[m.F].mean(1)[:,0]; [v.add(m.select(k),'paint',node,lod=lod,face=f) for k,f in((c>0,'l'),(c<=0,'r')) if k.any()]
    T=lambda P,r=.014,f=.05,k=9: tube(fillet_path([np.asarray(p,float) for p in P],f,4) if len(P)>2 else np.array(P,float),r,k); SX=lambda P: [tuple(np.array(p)*np.array([s,1,1])) for p in P for s in(1,)] 
    both2=lambda f: [f(1),f(-1)]
    # ==================================================== the motorcycle: engine, fork, tank of the 125, moved forward
    v0=MO.build('moto_125'); skip=set(range(0,4-1))|set(range(25,60))|set(range(66,70))|set(range(74,91))|{104}|set(range(141,145))|set(range(149,153))|set(range(160,164))|set(range(168,172))|{179,180,181,185,186,187}|{113,114,115}; d3=np.array([0,0,DZ])
    for n,d in v0.nodes.items():
        if n in('body','swingarm','wheel_r','seat_fl','kickstand','light_tail','light_brake','light_plate','light_ind_rl','light_ind_rr','mirror_l','mirror_r'): continue
        v.node(n,d['p']+d3,d['parent'],R=d['R'],**d['extra'])
    for i,p in enumerate(v0.parts):
        if i in skip or p['node'] in('kickstand',): continue
        m=p['m'].tr(0,0,DZ); mt=p['mat']; n=p['node']
        if n=='fork' and mt=='paint': v.add(m,'chrome',n,lod=p['lod'],uvok=True)
        elif mt=='paint': PS(m,n,p['lod'])
        else: v.add(m,mt,n,lod=p['lod'],uvok=True)
    fr=[cyl(H-MO.U*.085,H+MO.U*.080,.0275,18,.004,2),tube(fillet_path([O(0,.795,.325),O(0,.742,.10),O(0,.728,-.12)],.08,4),.021,10),tube(fillet_path([O(0,.735,.365),O(0,.48,.328),O(0,.285,.285)],.05,3),.0165,10)]
    for s in(1,-1): fr+= [tube(fillet_path([O(s*.012,.300,.288),O(s*.080,.232,.215),O(s*.090,.222,-.06),O(s*.098,.262,-.190),O(s*.098,.36,-.215),O(s*.085,.715,-.200)],.05,4),.0125,9),tube(fillet_path([O(s*.018,.728,-.05),O(s*.085,.712,-.16),(s*.092,.728,-.045)],.06,4),.0125,9),T([(s*.095,.262,.165),(s*.30,.412,-.02)],.016),T([(s*.095,.40,.142),(s*.30,.425,-.02)],.012)]
    fr+= [cyl((-.09,.224,.315),(.09,.224,.315),.010,8)]; A_([(merge(fr),FB)],lod=2); A_([(extrude(P2([(.350,.735),(.330,.62),(.20,.755),(.22,.775)]),.004,0,1).xf(np.array([[0,0,1,s*.012-.002],[0,1,0,0],[1,0,0,DZ],[0,0,0,1.]])),FB) for s in(1,-1)],lod=0)
    tk=lambda R: [(m.tr(0,RF,ZF),t) for m,t in R]
    A_([(tyre2(RF,.080,.2286,44,sq=.9).tr(0,RF,ZF),'tyre')],'wheel_f',lod=2)
    # chrome front mudguard with a painted flap
    fd=fender(RF+.022,.108,-78,52,'chrome',.018,.014,24,7,.0025,(0,RF,ZF)); A_(fd,'fender_f',lod=2); v.nodes['fender_f'].update(parent='fork',p=np.array([0,RF+.33,ZF])); A_([(tube([(s*.054,RF+.318*math.cos(rad(q)),ZF+.318*math.sin(rad(q))),(s*.078,RF+.02,ZF+.02*math.sin(rad(q)))],.0045,6),'chrome') for s in(1,-1) for q in(-55,18)],'fender_f',lod=1)
    a=np.linspace(0,1,9); y0,z0=RF+.34*math.cos(rad(-76)),ZF+.34*math.sin(rad(-76)); G=np.array([[(x*(.058+.030*t),y0+.03-.235*t,z0-.020*math.sin(t*2.2)-.012*(1-x*x)*t) for x in np.linspace(-1,1,7)] for t in a]); uv=np.array([[px('flap',.10-x*(.062+.030*t),.245-.235*t) for x in np.linspace(-1,1,7)] for t in a]); m=grid(G,smooth=60,uv=uv); m=m if m.N[:,2].sum()<0 else m.flip(); PU(m,'fender_f',2); A_([(Mesh(m.V-m.N*.0035,m.F[:,[0,2,1]],-m.N,m.UV*0),'rubber')],'fender_f',lod=2)
    # saddle of the driver
    st=loftz([(.262,0,.803,.052,.018,.022,2.2,4),(.247,0,.803,.082,.030,.030,2.3,5),(.185,0,.803,.112,.036,.036,2.5,6),(.085,0,.805,.138,.040,.038,2.6,6),(.015,0,.808,.146,.044,.040,2.7,6),(-.005,0,.809,.140,.042,.038,2.7,6),(-.018,0,.809,.110,.030,.028,2.4,5)],44,26,q=.0008); v.add(st.box_uv(),'leather','seat_fl',lod=3); v.nodes['seat_fl']['p']=np.array([0,.80,.12]); a=np.linspace(-1,1,13); A_([(tube(np.stack([a*.137,.851-.058*np.abs(a)**2.8-.004,np.full(13,.08)],1),.0022,5),'plastic_grey')],'seat_fl',lod=0); A_([(tube([(s*.060,.782,.255),(s*.120,.776,.18),(s*.146,.778,.05),(s*.138,.780,-.008)],.0032,6),'plastic_grey') for s in(1,-1)],'seat_fl',lod=0)
    # ==================================================== chassis of the cab
    bx=lambda sx,sy,sz,c,r=.004: rbox(sx,sy,sz,r,1,c); FL=.455
    ch=[bx(.040,.050,1.30,(s*.300,.415,-.63)) for s in(1,-1)]+[bx(1.02,.036,.036,(0,.420,z)) for z in(-.005,-.655)]+[bx(.60,.036,.036,(0,.420,-1.255))]+[bx(.030,.030,.66,(s*.505,.425,-.330)) for s in(1,-1)]+[bx(.20,.030,.030,(s*.405,.420,-.33)) for s in(1,-1)]; A_([(merge(ch),FB)],lod=2)
    A_([(bx(1.02,.005,.665,(0,FL-.004,-.330),.001),'checker')],lod=2); A_([(bx(.86,.010,.50,(0,FL+.003,-.315),.003),'rubber')]+[(merge([bx(.84,.004,.012,(0,FL+.009,z),.001) for z in np.linspace(-.54,-.09,12)]),'rubber')],lod=1)
    q=np.array([[-.278,.4385,-.022],[.278,.4385,-.022],[.278,.4385,-.636],[-.278,.4385,-.636]]); PU(Mesh(q,[[0,1,2],[0,2,3]],[[0,-1.,0]]*4,np.array([px('belly',p[0]+.28,p[2]+.63) for p in q])),lod=2)
    A_([(merge([lathe([(.007,0),(.007,.004),(0,.006)],6).xf(frame((x,.4385,z),(0,-1,0))) for x in(-.262,.262) for z in(-.05,-.24,-.43,-.61)]),'steel')],lod=0); A_([(merge([bx(.22,.004,.60,(s*.405,.4385,-.33),.001) for s in(1,-1)]),'under')],lod=2)
    # bench box between the wheels, underside of the boot
    A_([(bx(.95,.006,.50,(0,.462,-.880),.001),'under'),(bx(.94,.006,.006,(0,.64,-.455),.001),FB)],lod=2); K=np.array([[-.478,.458,-.452],[.478,.458,-.452],[.478,.655,-.440],[-.478,.655,-.440]]); PU(Mesh(K,[[0,1,2],[0,2,3]],[[0,0,1.]]*4,np.array([px('kick',p[0]+.48,p[1]-.455) for p in K])),lod=2)
    cs=pad(.945,.500,.115,r=.045,seg=3,nx=22,ny=12,crown=.018,ch=(),chd=.008,back=True) if 0 else deform(rbox_div(.945,.115,.520,.040,3,(18,2,10)),lambda V,N: np.stack([V[:,0],V[:,1]+np.where(V[:,1]>0,.014*(1-(V[:,0]/.48)**4)*(1-(V[:,2]/.27)**4)-.009*np.exp(-((np.abs(V[:,0])-.158)/.012)**2)-.007*sum(np.exp(-((V[:,2]-z)/.012)**2) for z in(-.10,.08)),0),V[:,2]],1),50).rot('x',-4).tr(0,.688,-.705); v.add(cs.box_uv(),'leather_seat','seat_bench',lod=3); v.nodes['seat_bench']['p']=np.array([0,.66,-.70])
    bk=deform(rbox_div(.945,.400,.085,.035,3,(18,8,2)),lambda V,N: np.stack([V[:,0],V[:,1],V[:,2]+np.where(V[:,2]>0,.016*(1-(V[:,1]/.21)**4)-.009*np.exp(-((np.abs(V[:,0])-.158)/.012)**2)-.008*sum(np.exp(-((V[:,1]-y)/.012)**2) for y in(-.07,.07)),0)],1),50).rot('x',-13).tr(0,.930,-1.010); v.add(bk.box_uv(),'leather_seat','seat_bench',lod=3)
    A_([(tube(fillet_path([(-.474,.640,-.455),(.474,.640,-.455)],0,1),.005,6),'plastic_yellow')],'seat_bench',lod=0)
    # side boxes with the big lettering, padded rail round the bench
    SP=SH((-.400,.445,.03),(-.350,.735,.06),(-.455,1.005,.05),(-1.128,1.015,.04),(-1.095,.445,.03),seg=5); 
    for s in(1,-1):
        m=extrude(SP.poly,.016,.005,2,back=True).xf(np.array([[0,0,s*1.,s*.480],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])); m=m if _vol(m)>0 else m.flip(); f=lambda V,s=s: ((-.345-V[:,2]) if s>0 else (V[:,2]+1.140),V[:,1]-.43); m=m.norm(); inn=m.N[m.F].mean(1)[:,0]*s<-.7; PU(lv.uv_map(m.select(~inn),'box',f)); q=m.select(inn); v.add(q.box_uv(),'leather_seat','body',lod=2)   # padded inside
        
        A_([(tube(fillet_path([(s*.488,.995,-.440),(s*.488,1.022,-.50),(s*.488,1.034,-1.02),(s*.470,1.075,-1.075)],.05,4),.0255,12,round_caps=True),'leather')],lod=2)
        A_([(merge([lathe([(.008,0),(.008,.003),(0,.005)],8).xf(frame((s*.496,y,z),(s,0,0))) for y,z in((.94,-.49),(.95,-1.07),(.72,-.40),(.50,-.43))]),'steel')],lod=0)
        # handhold for the passengers
        A_([(T([(s*.500,1.02,-.47),(s*.520,1.10,-.50),(s*.520,1.10,-.72),(s*.500,1.03,-.76)],.0085,.03,8),'chrome')],lod=1)
    A_([(tube(np.stack([np.linspace(-.47,.47,9),np.full(9,1.128),np.full(9,-1.058)],1),.027,12,round_caps=True),'leather')],lod=2)
    # back of the body: a pressed sheet that carries the joke
    K=np.array([[(x,y,z-.018*(1-(x/.5)**2)) for x in np.linspace(-.486,.486,9)] for y,z in((.446,-1.100),(.60,-1.112),(1.02,-1.128),(1.118,-1.100))]); uv=np.array([[px('back',.49-p[0],np.clip((p[1]-.63)*1.0,-.001,.499)) for p in r] for r in K]); 
    K2=np.array([[(x,y,z-.018*(1-(x/.5)**2)) for x in np.linspace(-.486,.486,13)] for y,z in((.630,-1.114),(.75,-1.119),(.90,-1.124),(1.02,-1.127),(1.118,-1.100))]); uv2=np.array([[px('back',.49-p[0],p[1]-.625) for p in r] for r in K2]); m=grid(K2,smooth=50,uv=uv2); m=m if m.N[:,2].sum()<0 else m.flip(); PU(m,lod=3); K3=np.array([[(x,y,z-.018*(1-(x/.5)**2)) for x in np.linspace(-.486,.486,13)] for y,z in((.446,-1.106),(.54,-1.110),(.630,-1.114))]); m=sheet(K3,(0,0,-1),50); PF(m,lod=3); A_([(tube([(x,.632,-1.117-.018*(1-(x/.5)**2)) for x in np.linspace(-.486,.486,13)],.0045,6),'chrome')],lod=1)
    # front bulkhead behind the driver, slatted guard above it, grab bar
    m=extrude(rpoly([(-.50,.455,.01),(.50,.455,.01),(.50,.770,.03),(-.50,.770,.03)],3),.004,.001,1).tr(0,0,-.050); v.add(m,PB,lod=2); 
    for i,y in enumerate((.795,.852,.909)):
        m=rbox(.985,.046,.014,.004,1,(0,y,-.036)); PU(lv.uv_map(m,'guard',lambda V: (np.where(V[:,2]>-.036,.49+V[:,0],.49-V[:,0]),V[:,1]-.755)),lod=2)
    A_([(T([(-.50,.958,-.036),(.50,.958,-.036)],.0125),'chrome')],lod=2); A_([(merge([lathe([(.006,0),(.006,.003),(0,.0045)],6).xf(frame((s*x,y,-.029),(0,0,1))) for s in(1,-1) for x in(.46,.16) for y in(.795,.852,.909)]),'steel')],lod=0)
    # ==================================================== rear mudguards, trailing arms, shocks, axle
    for s,k in((1,'l'),(-1,'r')):
        c=(s*TX,RR,ZR); m=fender(.372,.148,-84,86,'paint',.020,.016,30,8,.003,c)[0][0]; PS(m,'fender_r'+k); v.nodes['fender_r'+k]['p']=np.array([s*TX,.68,ZR]); A_([(T([(s*.486,.640,-.80),(s*.60,.640,-.80)],.009),FB),(T([(s*.486,.640,-1.13),(s*.60,.640,-1.13)],.009),FB)],'fender_r'+k,lod=1)
        n='arm_r'+k; P=np.array([s*.632,.385,-.500]); v.node(n,P); A_([(merge([sweep([(s*.632,.385,-.490),(s*.634,.345,-.74),(s*.634,RR,-1.030)],rect(-.022,-.011,.022,.011,.005,2),up=(1,0,0),scale=[1.0,1.05,.95]),cyl((s*.605,.385,-.500),(s*.655,.385,-.500),.027,16,.003,1),bx(.010,.062,.075,(s*.634,RR,-1.0),.004)]),FB),(lathe([(0,.016),(.015,.016),(.016,0)],6).xf(frame((s*.640,RR,-1.0),(s,0,0))),'steel'),(lathe([(0,.012),(.013,.012),(.014,0)],6).xf(frame((s*.655,.385,-.5),(s,0,0))),'steel'),(T([(s*.602,.335,-.55),(s*.602,.262,-.985)],.0035,0,5),'steel')],n,lod=2)
        A_([(T([(s*.50,.405,-.500),(s*.645,.385,-.500)],.0165),FB),(T([(s*.30,.415,-.50),(s*.52,.405,-.50)],.0165),FB)],lod=2)
        a0,a1=np.array([s*.668,.322,-.935]),np.array([s*.655,.735,-.850]); n='shock_'+k; v.node(n,a1); A_(shock(a0,a1,.0285,mat='chrome'),n,lod=2); A_([(T([(s*.486,.742,-.852),(s*.675,.735,-.850)],.0135),FB),(T([(s*.490,.60,-.79),(s*.640,.728,-.848)],.0095),FB),(cyl((s*.63,.322,-.935),(s*.69,.322,-.935),.009,10),'steel')],lod=1)
        wn='wheel_r'+k; v.node(wn,c,steer=False,drive=True,r=RR,w=WR); ps=wheel_wire(RR,WR,.2286,.060,36,.036,.092,'alu',44,'tyre',.0014,sq=.9)
        for mm,t in ps: q=mm.tr(TX,RR,ZR); v.add(q if s>0 else q.mirror(),t,wn,lod=2 if t!='chrome' else 1)
        q=_ax(lathe([(0,.020),(.060,.020),(.066,.012),(.066,-.036),(0,-.036)],26,'x')); q=q.tr(.500,RR,ZR); A_([(q if s>0 else q.mirror(),'alu')],wn,lod=1)
        A_([(cyl((s*.36,RR,ZR),(s*.462,RR,ZR),.040,18,.005,1),'under')],'axle_r',lod=1) if 'axle_r' in v.nodes else None
    n='axle_r'; v.node(n,(0,RR,ZR)); A_([(cyl((-.640,RR,ZR),(.640,RR,ZR),.0165,14),'steel'),(cyl((-.455,RR,ZR),(-.10,RR,ZR),.030,14),FB),(cyl((.16,RR,ZR),(.455,RR,ZR),.030,14),FB),(_ax(lathe([(0,.115),(.036,.110),(.066,.060),(.074,.020),(.074,-.030),(.060,-.075),(.036,-.100),(0,-.104)],24,'x')).tr(-.012,RR,ZR),'alu')],n,lod=2); A_(xfp(sprocket(.100,.105,48,.006,'steel',6),at(0,RR,ZR)),n,lod=2)
    A_([(merge([lathe([(0,.008),(.006,.008),(.007,0)],6).xf(frame((.030,RR+.078*math.cos(a),ZR+.078*math.sin(a)),(1,0,0))) for a in np.arange(8)/8*2*np.pi]),'steel')]+[(cyl((s*.36,RR,ZR),(s*.462,RR,ZR),.041,18,.005,1),'under') for s in(1,-1)],n,lod=1)
    n='chain_drive'; v.node(n,(0,.322,.275)); A_([(m.tr(.030*0,0,0),t) for m,t in chain((.322,.275),.031,(RR,ZR),.100,.105-.0,.0254,.009)],n,lod=0); A_([(tube([(.105,.322+q*.031,.275),(.105,RR+q*.100,ZR)],.0042,5),'steel') for q in(1,-1)],n,lod=2); A_([(cyl((.055,.322,.275),(.112,.322,.275),.026,14),'steel')],lod=1)
    # chain guard under the floor
    A_([(bx(.050,.003,.40,(.105,.4335,-.28),.001),FB)],lod=0)
    # long exhaust along the right rail
    pt=spline_path(fillet_path([O(0,.548,.180),O(-.004,.552,.262),O(-.030,.47,.318),O(-.072,.318,.300),O(-.118,.232,.190),O(-.140,.222,.02),(-.180,.245,.20),(-.375,.340,.04),(-.385,.352,-.12)],.05,4),40); A_([(tube(pt,.0175,12),'rust_pipe'),(cyl(O(0,.546,.166),O(0,.550,.196),.027,16,.003,1),'steel')],lod=2); mf=lathe([(.018,-.004),(.028,.02),(.046,.05),(.048,.07),(.048,.44),(.045,.47),(.034,.485),(.018,.487)],22,smooth=40); mf=mf if (mf.N[:,:2]*mf.V[:,:2]).sum()>0 else mf.flip(); A_([(mf.xf(frame((-.385,.352,-.12),(0,-.02,-1.))),'steel'),(tube(fillet_path([(-.385,.342,-.60),(-.385,.336,-.76),(-.400,.262,-.835)],.04,4),.0165,10,caps=False),'rust_pipe'),(bx(.012,.08,.022,(-.385,.395,-.20),.002),FB),(bx(.012,.08,.022,(-.385,.395,-.52),.002),FB)],lod=2)
    # ==================================================== posts, bows, roof
    ed=lambda z: YE-drop(z)*.85-.012
    for s in(1,-1):
        A_([(T([(s*.505,.43,-.030),(s*.512,1.0,-.030),(s*.560,ed(-.03),-.030)],.0155,.15),FB),(T([(s*.500,.45,-1.075),(s*.505,1.05,-1.085),(s*.555,ed(-1.1)-.005,-1.105)],.0145,.15),FB),(T([(s*.503,1.00,-.445),(s*.558,ed(-.42),-.420)],.0125),FB),(T([(s*.578,ed(.74),.745),(s*.582,ed(-.2),-.20),(s*.578,ed(-1.02),-1.02),(s*.570,ed(-1.20),-1.195)],.0125,.05),FB)],lod=2)
    for z in BOWS: x=np.linspace(-.578,.578,15); A_([(tube(np.stack([x,roofy(x,z)-.015,np.full(15,z)],1),.0115,8),FB)],lod=2)
    for x in(-.30,0,.30): z=np.linspace(.74,-1.10,14); A_([(tube(np.stack([np.full(14,x),crown(z)-(crown(z)-YE)*(abs(x)/XW)**2.5-.028-drop(z),z],1),.0085,7),FB)],lod=1)
    xs=np.sin(np.linspace(-1,1,37)*np.pi/2)*XW*.0+np.linspace(-XW,XW,37); zs=np.r_[np.linspace(Z1,-1.02,46),np.linspace(-1.02,Z0,8)[1:]]; X,Z=np.meshgrid(xs,zs,indexing='ij'); Y=roofy(X,Z); G=np.stack([X,Y,Z],-1); m=sheet(G,(0,1,0),60); m=simplify(m,0,.0006,3); v.add(m,'paint','roof',lod=3,face='t'); v.nodes['roof']['p']=np.array([0,1.80,-.2]); inn=Mesh(m.V-np.array([0,.0035,0]),m.F[:,[0,2,1]],-m.N,m.UV*0); v.add(inn,'canvas_in','roof',lod=3)
    # valance: scalloped, with a fringe
    SW.clear()
    def valance(P,L0,fringe=True,h=.125,out=(0,0,0),a0=0.0,rev=False,parts=()):
        P=resample(np.asarray(P,float),step=.018); n=len(P); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; Tn=unit(np.gradient(P,axis=0)); Nn=unit(np.cross(Tn,(0,1,0))); sc=np.abs(np.sin(np.pi*d/.110))**.6; H_=h*.78+h*.22*sc; rows=[]; U_=[]
        for q in(0,.18,.55,1.0): w=.007*np.sin(d*23)*q+.004*np.sin(d*61+1)*q; rows.append(P-np.stack([0*d,H_*q-.004*(q==0),0*d],1)+Nn*(w+.010*q)[:,None]); a_=a0+(d if not rev else d[-1]-d); U_.append(px('val',np.clip(a_,0,1.979),.146-H_*q*1.08))
        g=grid(np.array(rows),smooth=70,uv=np.array(U_)); c=P.mean(0)*np.array([0,1,1]); o=(g.N*Nn[np.zeros(len(g.V),int)+n//2]).sum(); g=g if o>0 else g.flip(); PU(g,'roof',3); v.add(Mesh(g.V-g.N*.0025,g.F[:,[0,2,1]],-g.N,g.UV*0),'canvas_in','roof',lod=2)
        if fringe:
            B=rows[-1]; ms=[]; 
            for i in range(0,n-1): ms.append(((B[i]*.5+B[i+1]*.5),Tn[i],Nn[i]))
            def strand(p,t,k,L=.040,w=.0062): q=[p-t*w,p+t*w,p+t*w*1.25+np.array([0,-L,0])+k*.002,p-t*w*1.25+np.array([0,-L,0])+k*.002]; return Mesh(np.array(q+q),[[0,1,2],[0,2,3],[4,6,5],[4,7,6]],np.concatenate([np.tile(k,(4,1)),np.tile(-k,(4,1))]))
            for j,nn in enumerate(parts):
                i0,i1=len(ms)*j//len(parts),len(ms)*(j+1)//len(parts); pv=B[i0:i1+1].mean(0); ax=unit(B[min(i1,len(B)-1)]-B[i0]); v.node(nn,pv,parent='roof'); SW[nn]=tuple(ax)
                for c_,mt in((0,'fringe'),(1,'fringe_red')): A_([(merge([strand(p,t,k,.046+.008*math.sin(i*2.3)) for i,(p,t,k) in enumerate(ms) if i0<=i<i1 and (i//6)%2==c_]),mt)],nn,lod=1)
            A_([(tube(rows[-1][::2]+np.array([0,.001,0]),.0026,5),'fringe')],'roof',lod=1)
    zz=np.linspace(Z1,Z0,60); valance(np.stack([np.full(60,XW),YE-drop(zz)*.85,zz],1),0,parts=('fringe_lf','fringe_lm','fringe_lr')); valance(np.stack([np.full(60,-XW),YE-drop(zz)*.85,zz],1)[::-1],0,rev=False,parts=('fringe_rr','fringe_rm','fringe_rf')); xx=np.linspace(XW,-XW,40); valance(np.stack([xx,roofy(xx,np.full(40,Z0)),np.full(40,Z0)],1),0,h=.110,a0=.40,parts=('fringe_b',))
    # headboard with the name of the machine
    xx=np.linspace(-.565,.565,25); yt=roofy(xx,np.full(25,.74))+.030; yb=np.full(25,1.672)+.018*(np.abs(xx)/.565)**2; pl=np.concatenate([np.stack([xx,yb],1),np.stack([xx,yt],1)[::-1]]); m=extrude(pl,.022,.004,2,back=True).tr(0,0,.768); PU(lv.uv_map(m,'vis',lambda V:(V[:,0]+.58,V[:,1]-1.665)),'headboard'); v.nodes['headboard']['p']=np.array([0,1.76,.77]); led=[(x,y+.0125,.784) for x,y in zip(xx,yt)]; v.node('light_led_f',(0,1.88,.78)); A_([(tube(np.array(led),.0055,6),'em_drl_verde')],'light_led_f',lod=1)
    A_([(T([(s*.40,1.80,.745),(s*.40,1.70,.772)],.007),FB) for s in(1,-1)],lod=0)
    # ---------------------------------------------------- clear plastic windscreen, crossbar, legs down to the frame
    wb,wt=np.array([.445,1.075,.985]),np.array([.500,1.690,.760]); 
    def wsc(u,t): p=wb*(1-t)+wt*t; return np.array([p[0]*u,p[1],p[2]+.045*(1-u*u)])
    G=np.array([[wsc(u,t) for u in np.linspace(-1,1,15)] for t in np.linspace(0,1,9)]); gl=thicken(sheet(G,(0,.3,1),70),.003); v.node('glass_windshield',(0,1.38,.90)); v.add(gl,'glass','glass_windshield',lod=3)
    for t,r in((0,.0135),(1,.0100)): A_([(tube(np.array([wsc(u,t)-np.array([0,.004,.006]) for u in np.linspace(-1,1,15)]),r,9),FB)],lod=2)
    for s in(1,-1):
        A_([(T([(s*.560,ed(.74),.745),tuple(wsc(s*1.02,1)),tuple(wsc(s*1.02,0)),(s*.430,.86,.80),(s*.395,.40,.600),(s*.300,.405,.03)],.0140,.05),FB),(T([(s*.395,.44,.610),(0,.500,.700)],.0105),FB)],lod=2)
        # leg shield
        q=rpoly([(.165,.40,.03),(.400,.40,.04),(.425,.80,.05),(.335,.90,.06),(.205,.84,.05),(.150,.62,.04)],4); m=extrude(q,.006,.002,1,back=True); m=deform(m.tr(0,0,0),lambda V,N: np.stack([V[:,0],V[:,1],V[:,2]+.045*((V[:,1]-.40)/.5)-.030*((V[:,0]-.28)/.13)**2],1),50).tr(0,0,.640); m=m if s>0 else m.mirror(); PF(m); A_([(T([(s*.41,.62,.690),(s*.30,.62,.664)],.007),FB)],lod=0)
        b,l=indicator((s*.420,.930,.850),(s,0,0),.028,1,.023); k='l' if s>0 else 'r'; [v.nodes.pop(x,None) for x in()]; nn='light_ind_f'+k; A_(b,lod=1); A_(l,'light_ind_s'+k,lod=1)
        # extra round lamps on the bar
        c=np.array([s*.290,1.010,1.020]); L=lathe([(0,-.060),(.030,-.052),(.048,-.020),(.050,.0),(.046,.004)],20,smooth=45); L=sgnflip(L,(0,0,-.02)).tr(*c); nn='light_fog_'+k; v.node(nn,c); A_([(L,'chrome'),(cyl(c+np.array([0,.045,-.01]),c+np.array([0,.070,-.025]),.007,8),'steel')],lod=1); q=lathe([(.046,.002),(.030,.010),(0,.013)],20,smooth=60); A_([((q if q.N[:,2].sum()>0 else q.flip()).tr(*c),'lens_clear')],nn,lod=1); q=lathe([(0,-.004),(.040,-.004)],18); A_([((q if q.N[:,2].sum()>0 else q.flip()).tr(*c),'em_fog')],nn,lod=1)
        A_(mirror2(tuple(wsc(s*1.03,.60)),np.array([s*.640,1.385,.905]),.066,'hex',mat=PB,aspect=1.55,yaw=s*-12,tilt=5),'mirror_'+k,lod=1); v.nodes['mirror_'+k].update(parent='body')
    # ==================================================== curtains: vinyl with clear windows
    def curtain(f,w,h,win,fold=.010,lod=2,n=(18,14),force=None):
        """f(a,b) -> point; a 0..1 along, b 0..1 up; win = window rectangle in (a,b)"""
        a=np.unique(np.r_[np.linspace(0,1,n[0]),win[0],win[2]]); b=np.unique(np.r_[np.linspace(0,1,n[1]),win[1],win[3]]); G=np.array([[f(x,y) for y in b] for x in a]); g=grid(G,smooth=70); c=f((win[0]+win[2])/2,(win[1]+win[3])/2); return g,a,b
    for s in(1,-1):
        def fq(a,b,s=s): z=-.445-.635*a; yt=ed(-.42)-.02+(ed(-1.1)-ed(-.42))*a; y=1.035*(1-b)+yt*b; x=.508+.056*b**1.1+.007*math.sin(a*19)*(1-abs(2*b-1))*0+.005*math.sin(a*27+b*3); return np.array([s*x,y,z+(.030*b if a<.02 else 0)])
        W=(.13,.20,.87,.84); a=np.unique(np.r_[np.linspace(0,1,17),W[0],W[2]]); b=np.unique(np.r_[np.linspace(0,1,13),W[1],W[3]]); G=np.array([[fq(p,q) for q in b] for p in a]); g=sheet(G,(s,0,0),70); cen=np.array([[ (G[i,j]+G[i+1,j+1])/2 for j in range(len(b)-1)] for i in range(len(a)-1)]); C=g.V[g.F].mean(1); aa=(-.445-C[:,2])/.635; yt=ed(-.42)-.02+(ed(-1.1)-ed(-.42))*aa; bb=(C[:,1]-1.035)/(yt-1.035); ins=(aa>W[0])&(aa<W[2])&(bb>W[1])&(bb<W[3]); fr_=g.select(~ins); PF(fr_,'curtain',2) if 0 else v.add(fr_,'paint','curtain',lod=3,face='l' if s>0 else 'r'); v.add(Mesh(fr_.V-fr_.N*.003,fr_.F[:,[0,2,1]],-fr_.N,fr_.UV*0),'canvas_in','curtain',lod=2); v.add(g.select(ins),'glass_vinyl','curtain',lod=2)
        q=[fq(p,r) for p,r in ((W[0],W[1]),(W[2],W[1]),(W[2],W[3]),(W[0],W[3]))]; A_([(tube(resample(np.array(q),28,closed=True)+np.array([s*.002,0,0]),.0030,5,closed=True),'canvas_in')],'curtain',lod=1)
        # the door curtain is rolled up under the edge and tied with two straps
        A_([(tube(np.stack([np.full(12,s*.572),1.682+.004*np.sin(np.arange(12)*2.1),np.linspace(-.075,-.385,12)],1),[.022+.003*math.sin(i*1.9) for i in range(12)],10,round_caps=True),'canvas_in')]+[(torus(.0265,.0026,16,5).rot('y',0).tr(s*.572,1.682,z),PB) for z in(-.15,-.31)],'curtain',lod=1)
    v.nodes['curtain']['p']=np.array([0,1.4,-.75])
    def fb(a,b): x=.545*(2*a-1); y=1.128*(1-b)+(roofy(x*1.0,-1.205)-.02)*b; return np.array([x*(.93+.07*b),y,-1.085-.120*b**1.4-.006*math.sin(a*31+b*2)])
    W=(.17,.22,.83,.78); a=np.unique(np.r_[np.linspace(0,1,21),W[0],W[2]]); b=np.unique(np.r_[np.linspace(0,1,12),W[1],W[3]]); G=np.array([[fb(p,q) for q in b] for p in a]); g=sheet(G,(0,0,-1),70); IJ=np.array([[(p,q) for q in b] for p in a]).reshape(-1,2); from scipy.spatial import cKDTree; tr_=cKDTree(G.reshape(-1,3)); AB=IJ[tr_.query(g.V)[1]]; C=AB[g.F].mean(1); ins=(C[:,0]>W[0])&(C[:,0]<W[2])&(C[:,1]>W[1])&(C[:,1]<W[3]); fr_=g.select(~ins); v.add(fr_,'paint','curtain',lod=3,face='b'); v.add(Mesh(fr_.V-fr_.N*.003,fr_.F[:,[0,2,1]],-fr_.N,fr_.UV*0),'canvas_in','curtain',lod=2); v.add(g.select(ins),'glass_vinyl','curtain',lod=2); q=[fb(p,r) for p,r in ((W[0],W[1]),(W[2],W[1]),(W[2],W[3]),(W[0],W[3]))]; A_([(tube(resample(np.array(q),40,closed=True)-np.array([0,0,.002]),.0030,5,closed=True),'canvas_in')],'curtain',lod=1)
    # ==================================================== rear: lamps, plate, bumper rack, mud flaps
    for s,k in((1,'l'),(-1,'r')):
        c=np.array([s*.395,.545,-1.128]); A_([(bx(.150,.080,.030,tuple(c+np.array([0,0,.008])),.010),PB)],lod=2); v.node('light_tail_'+k,c); A_([(bx(.080,.060,.022,tuple(c+np.array([s*.028,0,-.012])),.008),'lens_red')],'light_tail_'+k,lod=2); A_([(bx(.066,.016,.006,tuple(c+np.array([s*.028,.012,-.018])),.001),'em_tail')],'light_tail_'+k,lod=1); v.node('light_brake',(0,.545,-1.14)); A_([(bx(.066,.022,.006,tuple(c+np.array([s*.028,-.012,-.018])),.001),'em_brake')],'light_brake',lod=1); A_([(bx(.048,.060,.022,tuple(c+np.array([-s*.042,0,-.012])),.008),'lens_amber')],'light_ind_r'+k,lod=2); A_([(bx(.034,.040,.008,tuple(c+np.array([-s*.042,0,-.016])),.001),'em_ind')],'light_ind_r'+k,lod=1)
        m=grid(np.array([[(s*TX+(x-.5)*.165,.40-.215*t,-1.355-.030*t+.010*math.sin(x*5+t*3)) for t in np.linspace(0,1,5)] for x in np.linspace(0,1,6)]),smooth=60); m=m if m.N[:,2].sum()<0 else m.flip(); m.UV=px('flap',np.clip(.10-(m.V[:,0]-s*TX)*1.08,0,.2),np.clip((m.V[:,1]-.185)*1.13+.004,0,.26)); PU(m,'fender_r'+k,2); A_([(Mesh(m.V-m.N*.004,m.F[:,[0,2,1]],-m.N,m.UV*0),'rubber'),(T([(s*.30,.415,-1.26),(s*.44,.408,-1.345),(s*.63,.405,-1.350)],.009),FB)],'fender_r'+k,lod=2)
        A_([(cyl((s*.215,.545,-1.131),(s*.215,.545,-1.140),.030,16),'plastic_red2')],lod=1)
    A_(xfp(plate(.30,.15),at(0,.545,-1.140,ry=180)),lod=2); v.node('light_rev',(0,.44,-1.14)); A_([(bx(.07,.030,.02,(.13,.452,-1.262+.115),.006),'lens_clear'),(bx(.05,.016,.006,(.13,.452,-1.262+.106),.001),'em_rev')],'light_rev',lod=1)
    rk=[(-.30,.418,-1.20),(-.30,.400,-1.400),(-.27,.395,-1.425),(.27,.395,-1.425),(.30,.400,-1.400),(.30,.418,-1.20)]; A_([(T(rk,.0135,.04),'chrome'),(T([(-.30,.40,-1.38),(-.30,.62,-1.415),(.30,.62,-1.415),(.30,.40,-1.38)],.0115,.06),'chrome'),(T([(-.30,.62,-1.41),(-.33,.66,-1.12)],.009),'chrome'),(T([(.30,.62,-1.41),(.33,.66,-1.12)],.009),'chrome')]+[(cyl((x,.398,-1.42),(x,.62,-1.415),.0065,8),'chrome') for x in(-.15,0,.15)]+[(cyl((x,.408,-1.24),(x,.400,-1.41),.0065,8),'chrome') for x in(-.15,0,.15)],'bumper_r',lod=2); v.nodes['bumper_r']['p']=np.array([0,.45,-1.3])
    # ==================================================== life on board: speakers, extinguisher, fan, garland, LED strips, stickers on the screen
    for s in(1,-1):
        c=np.array([s*.385,1.640,-.135]); A_([(rbox(.20,.135,.120,.008,2).rot('x',-10).tr(*c),PB)],lod=1); M=frame(c+np.array([0,-.012,-.063]),(0,-.17,-1)); co=lathe([(.060,.004),(.056,.007),(.050,.002),(.018,-.018),(.016,-.010),(0,-.006)],20,smooth=40); co=co if co.N[:,2].sum()>0 else co.flip(); A_([(co.xf(M),'plastic_gloss'),(_rg(torus(.060,.0045,22,6)).xf(M),'chrome')],lod=1)
    ex=np.array([.440,.545,-.085]); A_([(cyl(ex-np.array([0,.085,0]),ex+np.array([0,.105,0]),.036,18,.012,3),'plastic_red2'),(cyl(ex+np.array([0,.10,0]),ex+np.array([0,.135,0]),.012,10),'steel'),(bx(.05,.010,.018,tuple(ex+np.array([-.012,.140,0])),.002),PB),(T([tuple(ex+np.array([0,.125,0])),tuple(ex+np.array([-.05,.10,0])),tuple(ex+np.array([-.044,-.02,.0]))],.006,.02,7),'rubber'),(torus(.0375,.0022,18,5).rot('x',90).tr(*(ex+np.array([0,.03,0]))),'steel')],lod=1)
    n='garland'; v.node(n,(0,1.678,.728)); P=np.array([(x,1.690-.040*abs(math.sin(x*np.pi/.25))-.012,.728) for x in np.linspace(-.5,.5,49)]); A_([(tube(P,.0022,5),'fringe')]+[(ellipsoid(.017,.017,.017,9,6,tuple(P[i]-np.array([0,.012,0]))),('fringe','fringe_red')[j%2]) for j,i in enumerate(range(0,49,6))],n,lod=1)
    A_([(tube([(.30,1.680,.715),(.30,1.602,.718)],.0011,4),'steel'),(_disc2s(.024).tr(.30,1.578,.718),'steel'),(tube([(.30,1.554,.718),(.302,1.512,.718)],.0042,6),'fringe_red')],v.node('charm',(.30,1.680,.715)) or 'charm',lod=0) # in the corner, satin: a mirror in the middle throws the low sun into the driver's eyes
    v.node('light_led_s',(0,.42,-.3)); A_([(tube([(s*.523,.436,-.03),(s*.523,.436,-.63)],.0055,6),'em_drl_rosa') for s in(1,-1)],'light_led_s',lod=1); v.node('light_cabin',(0,1.80,-.55)); A_([(bx(.16,.012,.05,(0,1.822,-.55),.004),'em_lamp')],'light_cabin',lod=1)
    # phone of the driver: the one with the wrong map
    M=frame((-.105,1.055,.655),(0,.62,-.78)); A_([(m.xf(M),t) for m,t in [(rbox(.078,.156,.010,.006,1),PB),(screen_quad(.066,.140,'nav').tr(0,0,.0055),'screen'),(cyl((0,-.02,-.05),(0,-.02,-.004),.009,8),PB)]],'handlebar',lod=1)
    # ==================================================== LOD3
    L=v.add_low; b3=lambda sx,sy,sz,c,mt,n='body': L(rbox(sx,sy,sz,0,0,c),mt,n); xs,zs=np.linspace(-XW,XW,5),np.array([Z1,-.2,-1.0,Z0]); X,Z=np.meshgrid(xs,zs,indexing='ij'); g=sheet(np.stack([X,roofy(X,Z),Z],-1),(0,1,0),60); L(lv.uv(g,force='t'),'paint'); L(Mesh(g.V-np.array([0,.02,0]),g.F[:,[0,2,1]],-g.N),'canvas_in')
    for s in(1,-1):
        q=np.array([(s*.605,1.745,Z1),(s*.605,1.745,-1.0),(s*.605,1.60,-1.0),(s*.605,1.60,Z1)]); a=np.array([0,1.76,1.76,0]) if s>0 else np.array([1.98,.22,.22,1.98]); uv=px('val',np.clip(a,0,1.979),np.array([.146,.146,.02,.02])); L(Mesh(np.r_[q,q],[[0,1,2],[0,2,3],[4,6,5],[4,7,6]] if s<0 else [[0,2,1],[0,3,2],[4,5,6],[4,6,7]],np.r_[np.tile([s*1.,0,0],(4,1)),np.tile([-s*1.,0,0],(4,1))],np.r_[uv,uv]).norm(),'paint')
        m=rbox(.02,.56,.70,0,0,(s*.485,.73,-.75)); L(lv.uv_map(m,'box',lambda V,s=s:((-.345-V[:,2]) if s>0 else (V[:,2]+1.14),V[:,1]-.43)),'paint'); [b3(.03,1.28,.03,(s*.53,1.09,z),FB) for z in(-.03,-1.08)]; L(tube([(s*.51,1.70,.76),(s*.445,1.07,.985),(s*.395,.40,.60)],.014,3,caps=False),FB); L(lv.uv(rbox(.13,.10,.60,0,0,(s*TX,.63,ZR))),'paint'); b3(.24,.48,.01,(s*.29,.63,.66),PB)
    m=rbox(.96,.67,.02,0,0,(0,.78,-1.118)); L(lv.uv_map(m,'back',lambda V:(.49-V[:,0],np.clip(V[:,1]-.625,0,.5))),'paint'); m=rbox(1.12,.18,.02,0,0,(0,1.77,.775)); L(lv.uv_map(m,'vis',lambda V:(V[:,0]+.58,V[:,1]-1.665)),'paint'); b3(.94,.28,.50,(0,.60,-.70),'leather_seat'); b3(.94,.42,.09,(0,.93,-1.02),'leather_seat'); b3(1.02,.05,1.25,(0,.43,-.63),'under'); b3(.24,.10,.28,(0,.80,.12),'leather'); b3(.22,.46,.36,(0,.42,.375),'under'); L(lv.uv(loftz([(.29+DZ,0,.80,.03,.03,.03,2,2),(.15+DZ,0,.80,.12,.11,.05,2,2),(-.05+DZ,0,.79,.10,.08,.05,2,2),(-.13+DZ,0,.78,.05,.03,.03,2,2)],8,5,q=0)),'paint'); b3(.17,.17,.10,(0,.87,.83),'chrome','fork'); b3(.70,.025,.03,(0,1.0,.605),'chrome','fork'); g=sheet(np.array([[(x,y,z) for x in(-.47,.47)] for y,z in((1.075,1.0),(1.69,.79))]),(0,.3,1)); L(g,'glass')
    zt=MO.ax_[2]; ML=MO.ML.copy(); ML[:3,3]=H; [L(rbox(.03,.60,.03,0,0,(s*.0885,0,0)).xf(ML@at(0,-.25,zt)),'alu','fork') for s in(1,-1)]; bike_low(v,'wheel_f',(0,RF,ZF),RF,.08,12); [bike_low(v,'wheel_r'+k,(s*TX,RR,ZR),RR,WR,12) for s,k in((1,'l'),(-1,'r'))]
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); return v
def _vol(m): t=m.V[m.F]; return (np.cross(t[:,0],t[:,1])*t[:,2]).sum()
def _ax(m): return m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
def _rg(m): return m if _vol(m)>0 else m.flip()
def _disc2s(r): d=poly_mesh(circ(r,24),z=0); return merge([d,d.flip()])
# ------------------------------------------------------------------------------------------------ paint and lettering
SW={}   # the parts of the fringe and their edge, filled while the roof is built
SCH={'a':dict(n='tal_vez',v1='#c8161d',v2='#ffcf1a',v3='#1450a3',ink='#ffffff',vis='TAL VEZ LLEGAMOS',vf='Bungee-Regular',box=('El Tal Vez','Lobster-Regular'),sub='SALÍ PA\' PAMPLONA Y MÍRAME',back=('NO ME SIGAS','YO TAMPOCO SÉ'),val='S.J.M.  •  PAMPLONA  •  CIUDAD DE DIOS  •  Y DE AHÍ NO SÉ',flap=('NI','IDEA'),kick='CAPACIDAD 3 · SI SE QUIEREN, 4'),
 'b':dict(n='rey_baches',v1='#1746a8',v2='#ffd21c',v3='#d9251d',ink='#ffffff',vis='REY DE LOS BACHES',vf='Bangers-Regular',box=('Don Baches','Shrikhand-Regular'),sub='TE LLEVO HASTA EL HUECO',back=('SIN SENCILLO','NO HAY PARAÍSO'),val='COMAS  •  COLLIQUE  •  KM 22  •  HUECO  •  HUECO  •  HUECO',flap=('SAL','PICA'),kick='EL QUE VOMITA, LAVA'),
 'c':dict(n='vuela_bajito',v1='#0b7a4b',v2='#ff7a1a',v3='#5b1e8c',ink='#ffffff',vis='VUELO BAJITO',vf='RacingSansOne-Regular',box=('Vuelo Bajito','Pacifico-Regular'),sub='AEROLÍNEA DE TRES LLANTAS',back=('MI EX DECÍA','QUE NO LLEGABA'),val='PUERTA 1 IZQUIERDA  •  PUERTA 2 DERECHA  •  PUERTA 3 NO HAY',flap=('CLASE','TURISTA'),kick='ABRÓCHESE LA CASACA')}
def livery(v,k):
    q=SCH[k]; lv=v.lv.begin(); V1,V2,V3,K=[hexc(q[x]) for x in('v1','v2','v3','ink')]; dk=tuple(c*.30 for c in V1); W=(.97,.96,.92); blk=(.05,.05,.055)
    def fit(F,t,x,y,cap,font,w,col,**kw): cw=F.width(t,cap,font); s=min(1,w/max(cw,1e-3)); F.text(t,x,y,cap,font,col,sx=s,**kw)
    with lv.face('t') as F:   # vinyl roof: panels in two colours, piping
        F.rect(-1.4,-.7,1.0,.7,V1)
        for z0_,z1_ in((.36,.80),(-.42,-.03),(-1.10,-.80)): F.rect(z0_,-.7,z1_,.7,V2 if k!='c' else tuple(c*.86+.10 for c in V1))
        for z in BOWS: F.rect(z-.012,-.7,z+.012,.7,dk,.55); F.line((z,-.62),(z,.62),W,.003,.6)
        F.text(q['vis'],-.23,-.06,.10,'Anton-Regular',W if k!='a' else V1) if 0 else None
    for F in lv.sides():
        with F:
            t=F.sgn; F.rect(-1.40,1.005,-.30,1.95,V1); F.rect(-1.40,1.005,-.30,1.055,V2)   # curtains with a stripe
            # tank: flames, name
            F.band([(.26+DZ,.838),(.14+DZ,.880),(0+DZ,.872),(-.12+DZ,.81)],[(.26+DZ,.80),(.14+DZ,.805),(DZ,.800),(-.12+DZ,.782)],V2)
            for i,(z,L) in enumerate(((.10,.10),(.03,.12),(-.04,.09))): F.poly([(z+DZ+.05,.866),(z+DZ-.02,.880),(z+DZ-L,.840),(z+DZ-.02,.846),(z+DZ+.04,.815)],V3,smooth=True)
            F.text('150',-.235+DZ,.602,.040,'BarlowCondensed-BlackItalic',W,outline=V3,ow=.004); F.text('AVISPA',-.235+DZ,.565,.016,'BarlowCondensed-Bold',W,track=.002)
            # rear mudguards: white edge like a brush would paint it
            for r,w,c in((.379,.011,W),(.371,.006,V3)): a=np.radians(np.linspace(-84,86,60)); F.poly([(ZR+math.sin(x)*r,RR+math.cos(x)*r) for x in a],c,stroke=w,close=False)
    for kf in'fb':
        with lv.face(kf) as F: 
            if kf=='b': F.rect(-.70,1.10,.70,1.95,V1); F.rect(-.70,1.10,.70,1.165,V2); fit(F,'¿Y TÚ QUÉ MIRAS?' if k=='a' else 'TOCA Y TE BAJO' if k=='b' else 'SALIDA DE EMERGENCIA',0,1.665,.045,'BarlowCondensed-Bold',.80,W,track=.004); [F.rect(x,.632-.18,x+.05,.632-.006,c) for x,c in()]
            else:
                for s in(1,-1): F.poly([(s*.15,.40),(s*.44,.40),(s*.44,.50),(s*.15,.60)],V2); F.poly([(s*.15,.60),(s*.44,.50),(s*.44,.525),(s*.15,.625)],W); F.poly(star(s*.295,.735,.055),V3); F.poly(star(s*.295,.735,.055),W,stroke=.006)
    # ---------------------------------------- patches
    with lv.face('vis') as F:
        F.rect(-.1,-.1,1.3,.4,V3); F.rect(-.1,-.1,1.3,.022,V2); 
        for i in range(24): F.poly([(i*.05,0),(i*.05+.025,0),(i*.05+.050,.022),(i*.05+.025,.022)],blk)
        fit(F,q['vis'],.58,.060,.082,q['vf'],1.02,V2,outline=blk,ow=.010,shadow=(0,0,0),sd=(.006,-.007)); [F.poly(star(x,.105,.030),W) for x in(.035,1.125)] if len(q['vis'])<15 else None
    with lv.face('val') as F:
        F.rect(-.1,-.1,2.2,.3,V2); F.rect(-.1,.118,2.2,.3,V1); F.rect(-.1,.112,2.2,.119,W); fit(F,q['val'],.99,.050,.046,'BarlowCondensed-ExtraBoldItalic',1.86,V3 if k!='c' else hexc('#3b0f63'),track=.001)
    with lv.face('back') as F:
        F.rect(0,0,.98,.010,V3); [F.poly([(x*.98/14,.0),((x+1)*.98/14,.0),((x+.5)*.98/14,.045)],V2 if x%2 else V3) for x in range(14)]
        fit(F,q['back'][0],.49,.285,.105,'Anton-Regular',.86,V2,outline=blk,ow=.010,shadow=(0,0,0),sd=(.007,-.008)); fit(F,q['back'][1],.49,.125,.105,'Anton-Regular',.86,W,outline=blk,ow=.010,shadow=(0,0,0),sd=(.007,-.008)); F.text('¿Cómo manejo? Yo también me pregunto',.49,.068,.022,'Barlow-SemiBold',W,outline=blk,ow=.003); [F.poly(star(x,.445,.024),V2) for x in(.10,.88)]; fit(F,'MOTOTAXI N° 00',.49,.430,.030,'BarlowCondensed-Bold',.5,W,outline=blk,ow=.004,track=.004)
    with lv.face('flap') as F: F.rect(-.1,-.1,.4,.4,V3); F.rect(-.1,-.1,.4,.018,W); fit(F,q['flap'][0],.10,.140,.060,'Anton-Regular',.13,V2); fit(F,q['flap'][1],.10,.055,.060,'Anton-Regular',.13,W)
    with lv.face('box') as F:   # visible part above the mudguard: a .10-.72, b .27-.55
        F.band([(-.05,.33),(.20,.265),(.45,.315),(.85,.25)],[(-.05,-.1),(.85,-.1)],V3); F.band([(-.05,.350),(.20,.285),(.45,.335),(.85,.27)],[(-.05,.33),(.20,.265),(.45,.315),(.85,.25)],W); F.band([(-.05,.60),(.3,.575),(.85,.590)],[(-.05,.66),(.85,.66)],V2)
        fit(F,q['box'][0],.385,.415,.095,q['box'][1],.60,V2,outline=blk,ow=.010,shadow=(0,0,0),sd=(.006,-.007)); fit(F,q['sub'],.385,.362,.026,'BarlowCondensed-Bold',.58,W,outline=blk,ow=.004,track=.002); F.poly(star(.085,.50,.028),W); F.poly(star(.70,.50,.028),W)
    with lv.face('belly') as F:
        F.rect(-.1,-.1,.7,.7,V2); F.rect(.012,.012,.548,.588,blk,stroke=.008)
        for t,y,c,w in(('SI LEES',.455,.085,.46),('ESTO,',.335,.085,.36),('YA FUE',.150,.135,.48)): fit(F,t,.28,y,c,'Anton-Regular',w,(.78,.05,.04) if t=='YA FUE' else blk)
        F.text('este lado va abajo',.28,.075,.030,'Pacifico-Regular',blk)
    with lv.face('guard') as F: F.rect(-.1,-.1,1.1,.068,V3); F.rect(-.1,.068,1.1,.125,V1); F.rect(-.1,.125,1.1,.3,V2); fit(F,'PASAJE JUSTO',.49,.140,.030,'BarlowCondensed-Bold',.5,blk,track=.004); fit(F,'NO HAY VUELTO DE CIEN',.49,.082,.028,'BarlowCondensed-Bold',.6,W,track=.003)
    with lv.face('kick') as F: F.rect(-.1,-.1,1.1,.4,(.80,.80,.76)); fit(F,q['kick'],.48,.085,.045,'BarlowCondensed-ExtraBoldItalic',.84,V3); F.rect(-.1,.0,1.1,.03,V1)
    return lv.finish(f'{v.id}_{k}',dirt=.62,wear=.20,chips=.60,wheels=[(ZR,RR,RR)],seed=310+ord(k),film=.08,paint_rough=.34,decal_rough=.46,dust=(.30,.25,.18))
def meta(v):
    R_=lambda p: [round(float(x),3) for x in p]; ax=tuple(MO.U); fo=lambda *w,**k: {'follow':list(w),**k}
    info.record(v,'Avispa','Trimoto 150','trimoto',298,RR,WR,(0,.56,-.33),role='trimoto',name='Mototaxi Avispa 150',seats=[((0,.848,.135),0,'','driver'),((.228,.745,-.705),0,'','bench'),((-.228,.745,-.705),0,'','bench'),((0,.750,-.560),0,'','bench')],
        hulls=[info.hbox((-.52,.40,-1.13),(.52,.50,.0)),info.hbox((-.50,.46,-1.14),(.50,1.12,-.92)),info.hbox((-.50,.46,-.95),(-.46,1.03,-.38)),info.hbox((.46,.46,-.95),(.50,1.03,-.38)),info.hbox((-.47,.46,-.95),(.47,.70,-.45)),info.hbox((-.50,.46,-.055),(.50,.965,-.025)),info.hull(np.array([[x,y,z] for x in(-.12,.12) for y,z in((.22,.155),(.22,.60),(.92,.635),(.90,.10),(.84,.0))])),info.hbox((-.43,.42,.60),(.43,.90,.70)),info.hbox((-.47,1.02,.93),(.47,1.10,1.03)),info.hull(np.array([[x,y,z] for x in(-.60,.60) for y,z in((1.62,.78),(1.62,-1.22),(1.72,.78),(1.70,-1.10))]+[[x,1.86,z] for x in(-.28,.28) for z in(.74,-.95)])),info.hbox((-.30,.39,-1.43),(.30,.63,-1.36)),info.hbox((-.62,.62,-1.20),(-.48,.70,-.80)),info.hbox((.48,.62,-1.20),(.62,.70,-.80)),*[info.hbox((s*.54-.02,1.0,z-.02),(s*.54+.02,1.70,z+.02)) for s in(1,-1) for z in(-.03,-1.09)]],
        eng=dict(peak=12.6,rpk=6000,idle=1400,red=9000,flat=.6,inertia=.014),gears=[2.77,1.78,1.27,1.0,.84],final=11.8,rev=2.9,drive='rwd',brake=520,steer=38,susp=(.16,1.95,.32),grip=.82,cd=.95,area=1.75,exhaust=[(-.400,.255,-.84)],
        paints=[('amarillo',(.72,.40,.012),24),('rojo',(.42,.012,.010),24),('azul',(.012,.07,.34),20),('verde_loro',(.05,.32,.04),12),('naranja',(.62,.14,.01),10),('blanco',(.78,.78,.76),6),('morado',(.12,.02,.24),4)],liveries=[(q['n'],f'{v.id}_{k}',w) for (k,q),w in zip(SCH.items(),(40,35,25))],sound=dict(type='moto_single',cyl=1,cc=150),spawn=0.0,price=9800,tank=11,
        joints={**{k:('sway',a,(-65,65),dict(length=.055,wind=.09)) for k,a in SW.items()},'garland':('sway',(1,0,0),(-30,40),dict(length=.05,wind=.015)),'charm':('swing',(1,0,0),(-26,48),dict(length=.15,wind=.012)),'fork':('steer',ax,(-38,38)),'arm_rl':('hinge',(1,0,0),(-14,14),fo('wheel_rl')),'arm_rr':('hinge',(1,0,0),(-14,14),fo('wheel_rr')),'axle_r':('axle',(0,0,1),(-12,12),fo('wheel_rl','wheel_rr')),'chain_drive':('hinge',(1,0,0),(-9,9),fo('wheel_rl','wheel_rr')),'shock_l':('spring',tuple(unit(np.array([.013,-.413,-.085]))),(-.1,.1),fo('wheel_rl',length=.42)),'shock_r':('spring',tuple(unit(np.array([-.013,-.413,-.085]))),(-.1,.1),fo('wheel_rr',length=.42))},
        extra=dict(rake=26.5,driver=dict(floorY=.468),rider=dict(grips=[R_((.305,1.014,.221+DZ)),R_((-.305,1.014,.221+DZ))],pegs=[R_((.150,.275,-.030+DZ)),R_((-.150,.275,-.030+DZ))])))
if __name__=='__main__':
    # -g geometry and sheet only, -l a b c liveries only (after -g; may run side by side), nothing = everything
    a=sys.argv[1:]; v=build(); v.stats(24) if '-s' in a else None
    if '-m' in a: sys.exit()
    if '-l' not in a: v.export(maxd=(12,34,95)); meta(v)
    if '-g' not in a: [livery(v,k) for k in SCH if '-l' not in a or k in a]
