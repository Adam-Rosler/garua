"""lifeguard_atv - Avispa "Arenal 500" 4x4 quad in beach-rescue trim (original design)"""
import sys,time; from vk.moto import *; from vk.livery import *; from vk.vehicle import M as Mat
R,WF,WR,RIM=.300,.205,.250,.152; ZF,ZR,TX=.640,-.640,.460; HB0=np.array([0,.900,.335]); U=unit(np.array([0,.65,-.30])); FW=np.cross(X_,U); FW=FW if FW[2]>0 else -FW; RM=np.stack([X_,U,FW],1); FB='rim_black'; PB='plastic_black'
def build():
    id='lifeguard_atv'; v=Vehicle(id); v.gr=(.05,.60,.75,.22); t0=time.time(); lv=v.lv=Livery(id,(-.66,.22,-1.06),(.66,1.32,1.12),size=(2048,2048),pk=(400,340,460)); lv.aux('box',.66,.40,900); lv.aux('boxr',.44,.40,800); lv.aux('can',.80,.62,620)
    v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0); v.mats['tyre']['set']='tex/vehicles/h_tyre_knob.gtex'; v.mats['paint2'].update(baseColor=[.018,.018,.019,1.0],roughness=.42,clearcoat=.3); v.mats['flag_red']=Mat((.46,.018,.012),.92,ds=True,shading='cloth'); v.mats['flag_yellow']=Mat((.72,.42,.02),.92,ds=True,shading='cloth')
    A_=lambda ps,node='body',lod=1,M=None,mirror=False,**k: pieces(v,ps,node,lod,M=M,mirror=mirror,**k); B2=lambda ps,node='body',lod=1: (A_(ps,node,lod),A_(ps,node,lod,mirror=True)); PF=lambda m,node='body',lod=3: v.add(m,'paint',node,lod=lod,face=True)
    # ------------------------------------------------ painted bodywork: front clip
    KF=[[(0,.690,1.000),(.13,.688,.998),(.19,.655,.990),(.30,.650,.985),(.44,.652,.975),(.565,.640,.960),(.578,.598,.955)],
        [(0,.752,.925),(.14,.748,.925),(.200,.700,.920),(.30,.702,.915),(.45,.716,.905),(.588,.704,.890),(.602,.660,.886)],
        [(0,.800,.790),(.150,.794,.790),(.208,.738,.790),(.30,.746,.785),(.46,.768,.775),(.606,.756,.765),(.620,.712,.762)],
        [(0,.832,.640),(.158,.824,.640),(.212,.756,.640),(.30,.760,.638),(.465,.782,.635),(.614,.770,.630),(.628,.726,.628)],
        [(0,.858,.480),(.164,.848,.480),(.214,.760,.480),(.30,.740,.482),(.462,.744,.486),(.606,.730,.490),(.620,.686,.488)],
        [(0,.880,.350),(.168,.866,.350),(.214,.744,.350),(.296,.676,.358),(.446,.640,.372),(.580,.612,.384),(.594,.568,.380)],
        [(0,.892,.250),(.170,.876,.250),(.212,.720,.250),(.286,.590,.258),(.424,.505,.276),(.545,.470,.292),(.558,.426,.288)]]
    G,ci=cage(KF,46,[4,3,3,4,5,2],crease=(1,2,5)); sub=lambda a,b: G[:,ci[a]:ci[b]+1]
    hood=sheet(sub(0,2),(.3,1,.2),30); hood=rimmed(hood,.016,.003,1,only=lambda P: P[:,0]>1e-3); PF(sym(simplify(hood,0,.0007,4))); fd=sheet(sub(2,6),(0,1,0),30); fd=simplify(thicken(fd,.0035),0,.0007,4); B2_=lambda m: (PF(m),PF(m.mirror())); fd.V=fd.V+np.array([.004,-.0015,0]); B2_(fd)
    # rear clip
    KR=[[(0,.770,-.250),(.150,.770,-.250),(.205,.690,-.250),(.285,.585,-.258),(.424,.505,-.272),(.560,.468,-.288),(.573,.424,-.284)],
        [(0,.772,-.340),(.152,.772,-.340),(.208,.728,-.340),(.296,.680,-.352),(.452,.645,-.368),(.602,.616,-.380),(.616,.572,-.376)],
        [(0,.775,-.470),(.154,.775,-.470),(.210,.742,-.470),(.300,.742,-.474),(.468,.750,-.480),(.632,.736,-.484),(.646,.692,-.482)],
        [(0,.775,-.640),(.156,.775,-.640),(.212,.748,-.640),(.302,.764,-.640),(.474,.788,-.638),(.642,.776,-.632),(.656,.732,-.630)],
        [(0,.770,-.800),(.156,.770,-.800),(.212,.742,-.800),(.302,.752,-.796),(.472,.772,-.788),(.634,.758,-.778),(.648,.714,-.775)],
        [(0,.752,-.940),(.152,.752,-.940),(.206,.716,-.936),(.300,.716,-.930),(.460,.722,-.918),(.612,.706,-.902),(.626,.662,-.898)],
        [(0,.728,-1.010),(.146,.728,-1.010),(.198,.690,-1.004),(.296,.678,-.998),(.448,.676,-.985),(.590,.660,-.968),(.604,.616,-.964)]]
    G,ci=cage(KR,46,[3,3,3,4,5,2],crease=(1,2,5)); fd=sheet(sub(0,6),(0,1,0),30); fd=simplify(fd,0,.0007,4); fd=rimmed(fd,.004,.0015,1,only=lambda P: P[:,0]>1e-3); inn=Mesh(fd.V-fd.N*.0042,fd.F[:,[0,2,1]],-fd.N,fd.UV); k=np.abs(fd.N[fd.F].mean(1)[:,1])>.15; PF(sym(fd)); v.add(sym(inn.select(k)),PB,lod=1)
    # fender edge guards (rubber-black extended flares)
    for K,z0,z1 in((KF,0,-1),(KR,0,-1)):
        q=spline_path([np.array(r[6])+np.array([.004,.006,0]) for r in K],26); pr=np.array(rect(-.007,-.020,.007,.012,.004,1)); m=sweep(q,pr,up=(0,1,0),fixed_up=True,smooth=50); B2([(simplify(m,0,.0006,5),PB)],lod=2)
    # fascia with lamps, grille and logo
    fa=loftz([(.80,0,.600,.200,.110,.120,4,4),(.92,0,.588,.205,.100,.120,4,3.4),(.985,0,.580,.196,.088,.106,4,3),(1.018,0,.572,.170,.062,.076,3.6,3),(1.028,0,.570,.110,.040,.050,3,3)],44,16,q=.0008); A_([(fa,PB)],lod=2)
    MG=at(0,.575,1.021,rx=-6); A_([(extrude(P2(hexpoly(.058,1.15,.2)).difference(P2(hexpoly(.049,1.15,.2))),.012,.002,1).xf(MG),'plastic_gloss')]+[(rbox(.085-.026*abs(i),.0045,.010,.001,1,(0,i*.0155,.004)).xf(MG),'plastic_gloss') for i in range(-2,3)],lod=1)
    for s,k in((1,'l'),(-1,'r')):
        bd,lit=headlamp_hex(.050,.060,1.25,PB,led=True,ring='plastic_gloss'); MH=at(s*.142,.598,1.014,ry=s*9,rx=-4); A_(xfp(bd,MH),lod=2); A_(xfp(lit,MH),f'light_head_{k}',lod=2); v.nodes[f'light_head_{k}']['p']=np.array([s*.142,.598,1.01]); b,l=indicator((s*.196,.600,.965),(s,0,.15),.020,1,.018); A_(b,lod=1); A_(l,f'light_ind_f{k}',lod=1)
    # tank / pod
    tk=loftz([(.360,0,.815,.150,.082,.10,2.8,3),(.300,0,.838,.158,.098,.12,2.7,3),(.200,0,.842,.158,.092,.14,2.6,3),(.090,0,.822,.142,.066,.14,2.6,3),(.010,0,.795,.118,.040,.12,2.5,3)],40,20,q=.0007); PF(tk,'tank'); v.nodes['tank']['p']=np.array([0,.84,.19]); A_([(outw(lathe([(0,.018),(.026,.018),(.033,.013),(.035,.004),(.036,-.006),(0,-.006)],20,'y')).tr(0,.928,.185),PB)],'tank',lod=1)
    for i in range(6): a=i/6*2*np.pi; A_([(rbox(.007,.014,.010,.002,1,(.034*math.cos(a),.936,.185+.034*math.sin(a))),PB)],'tank',lod=0)
    # seat
    st=loftz([(.085,0,.835,.070,.030,.040,2.4,3),(.055,0,.835,.112,.042,.062,2.6,4),(-.05,0,.822,.142,.046,.070,2.8,5),(-.20,0,.812,.165,.044,.072,3,6),(-.34,0,.822,.182,.050,.072,3,6),(-.42,0,.848,.180,.056,.080,3,6),(-.56,0,.858,.172,.052,.080,3,6),(-.655,0,.856,.150,.044,.072,2.8,5),(-.690,0,.850,.105,.022,.040,2.4,3)],44,40,q=.0008); v.add(st.box_uv(),'leather','seat_fl',lod=3); v.nodes['seat_fl']['p']=np.array([0,.85,-.14])
    for z,w,y in((-.06,.1425,.868),(-.27,.174,.8595),(-.405,.1815,.900),(-.56,.1725,.910)): a=np.linspace(-1,1,13); A_([(tube(np.stack([a*w*.985,y-.045*np.abs(a)**3.4-.001,np.full(13,z)],1),.0022,4),'plastic_grey')],'seat_fl',lod=0)
    # side panels + footwells
    for s in(1,-1):
        sp=rpoly([(-.255,.745,.03),(.250,.790,.03),(.262,.560,.05),(.170,.420,.05),(-.150,.420,.05),(-.262,.560,.05)],4); m=outw(extrude(sp,.020,.008,2,back_bevel=True)).xf(np.array([[0,0,s,s*.158],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])); m=m if _outw_s(m) else m.flip(); A_([(m,PB)],lod=2)
        for z in(-.10,-.05,0,.05): A_([(rbox(.006,.090,.022,.002,1).rot('x',18).tr(s*.180,.600,z+.03),'under')],lod=0)
        fw=[[(.175,.400,z),(.185,.345,z),(.215,.330,z),(.470,.326,z),(.520,.332,z),(.532,.362,z),(.545,.364,z)] for z in(-.275,-.20,0,.20,.275)]; g,_=cage(fw,8,[1,1,4,1,1,1],crease=(1,2,3,4,5)); m=thicken(sheet(g,(0,1,0),30),.004); A_([(m if s>0 else m.mirror(),PB)],lod=2)
        A_([(merge([rbox(.240,.010,.013,.003,1,(s*.345,.334,z)) for z in np.linspace(-.20,.20,9) if abs(z)>.04]),'rubber')],lod=0); A_([(rbox(.165,.020,.046,.004,1,(s*.420,.352,.0)),'alu'),(merge([rbox(.006,.014,.052,.001,1,(s*(.35+i*.020),.361,.0)) for i in range(8)]),'alu')],lod=1); A_([(tube([(s*.16,.30,-.02),(s*.52,.312,-.02)],.013,8),'paint2')],lod=1)
    # ------------------------------------------------ frame, engine, driveline
    T=[]; a=lambda s,x,y,z: np.array([s*x,y,z])
    for s in(1,-1):
        T+= [tube(fillet_path([a(s,.13,.700,.80),a(s,.15,.560,.84),a(s,.165,.290,.70),a(s,.17,.265,.40),a(s,.17,.265,-.42),a(s,.165,.300,-.74),a(s,.14,.560,-.86),a(s,.13,.690,-.80)],.09,4),.0150,8),tube(fillet_path([a(s,.13,.700,.80),a(s,.13,.720,.46),a(s,.125,.735,.05),a(s,.13,.715,-.30),a(s,.13,.690,-.80)],.06,3),.0140,8),tube([a(s,.17,.27,.26),a(s,.128,.728,.26)],.012,8),tube([a(s,.17,.27,-.28),a(s,.13,.712,-.30)],.012,8)]
    T+= [cyl((-.17,y,z),(.17,y,z),.012,8) for y,z in((.27,.42),(.27,-.40),(.45,.835),(.45,-.835),(.69,-.79),(.70,.79))]; A_([(merge(T),'paint2')],lod=1); A_([(rbox(.330,.0045,1.16,.001,1,(0,.246,.0)),'checker'),(rbox(.300,.20,.0045,.001,1).rot('x',38).tr(0,.330,.760),'checker')],lod=2)
    A_([(rbox_div(.250,.200,.360,.045,2,(2,1,2),(0,.395,.030)),'alu')],lod=1); A_(fins(8,.170,.170,.0150,.0034,.02),M=at(0,.480,.075,rx=22),lod=0); A_([(rbox_div(.180,.080,.180,.02,2,(1,1,1),(0,.045+.115,.0)),'alu')],M=at(0,.480,.075,rx=22),lod=1); A_(cover(.095,.050,(-.120,.390,.060),-1,PB,7)); A_(cover(.085,.045,(.120,.390,.040),1,'alu',6)); A_([(rbox_div(.075,.200,.420,.035,2,(1,1,2),(.150,.400,-.080)),PB)],lod=1)
    for z in(ZF-.02,ZR+.02): A_([(rbox_div(.150,.150,.170,.04,2,(1,1,1),(0,.330,z)),'alu')],lod=1); 
    A_([(cyl((0,.330,.55),(0,.350,.18),.016,10),'steel'),(cyl((0,.330,-.55),(0,.350,-.12),.016,10),'steel')],lod=0)
    # exhaust
    A_([(tube(spline_path(fillet_path([(-.05,.600,.17),(-.10,.560,.25),(-.150,.470,.24),(-.155,.420,.0),(-.155,.460,-.35),(-.215,.520,-.62)],.06,3),22),.018,10),'rust_pipe'),(cyl((-.215,.520,-.60),(-.225,.560,-.985),.056,18,.014,2),'steel'),(cyl((-.225,.560,-.980),(-.227,.566,-1.030),.022,12),'steel')],lod=1); pp=np.linspace(0,2*np.pi,7)[:-1]; MM=frame((-.217,.528,-.68),(-.010,.040,-.385)); A_([(merge([rbox(.004,.040,.200,.001,1).xf(at(.060*math.cos(q),.060*math.sin(q),.10,rz=math.degrees(q))) for q in pp]).xf(MM),PB)],lod=0)
    # ------------------------------------------------ suspension + wheels
    CW=(R,RIM)
    for f,z in(('f',ZF),('r',ZR)):
        for s,k in((1,'l'),(-1,'r')):
            n=f'arm_{f}{k}'; piv=np.array([s*.150,.330,z]); v.node(n,piv,follow=f'wheel_{f}{k}'); arm=[]
            for y0,y1,dz,x1 in((.285,.232,.135,.372),(.415,.372,.105,.362)):
                for q in(-1,1): arm.append(tube([(s*.150,y0,z+q*dz),(s*(x1-.04),y1,z+q*.030),(s*x1,y1,z)],.0105 if y0<.3 else .0092,8))
                arm+= [cyl((s*.150,y0,z-dz-.03),(s*.150,y0,z-dz+.03),.016,10),cyl((s*.150,y0,z+dz-.03),(s*.150,y0,z+dz+.03),.016,10),ellipsoid(.018,.018,.018,10,6,(s*x1,y1,z))]
            arm.append(rbox(.05,.012,.150,.003,1,(s*.262,.262,z))); A_([(merge(arm),'paint2')],n,lod=1); A_([(tube([(s*.075,.330,z),(s*.12,.330,z)],.030,10),'rubber'),(cyl((s*.10,.330,z),(s*.37,.302,z),.0125,10),'steel'),(cyl((s*.32,.306,z),(s*.375,.301,z),.030,12,.006,1),'rubber')],n,lod=0)
            if f=='f': A_([(cyl((s*.080,.350,z-.095),(s*.355,.305,z-.085),.0075,8),'steel')],n,lod=0)
            A_(shock((s*.268,.275,z+(.045 if f=='r' else -.045)),(s*.180,.660,z+(.060 if f=='r' else -.070)),.029,'plastic_red','alu'),lod=1)
            w=WF if f=='f' else WR; c=(s*TX,R,z); ps=[(tyre2(R-.006,w,RIM,40,5,.62),'tyre'),(tyre_lugs(R-.006,w,RIM,18,.0125,.024,.62),'tyre')]
            rm=rim_ring(RIM,w*.72,36,.030,.007); ps.append((rm,FB)); xo=.020; fc=rim_disc([(0,xo+.004),(.040,xo+.004),(.050,xo),(.085,xo-.014),(.125,xo+.006),(RIM-.024,xo+.012)],[slot(.100,q,.030,.016) for q in np.arange(8)/8*2*np.pi],n=40); ps.append((fc,'alu')); ps.append((lathe([(0,xo+.030),(.022,xo+.030),(.027,xo+.024),(.029,xo)],16,'x') if 0 else orient_x(lathe([(0,xo+.030),(.022,xo+.030),(.027,xo+.024),(.029,xo)],16,'x')),PB)); ps.append((nuts(4,.055,xo+.001,.0085,.013),'chrome'))
            ps+= [(orient_x(lathe([(.03,-.030),(RIM-.02,-.034)],24,'x'),-1),'under')]+disc2(.095,-.045,.060,.004,28,0); v.node(f'wheel_{f}{k}',c,r=R,w=w); M0=np.eye(4); M0[:3,3]=(TX,R,z)
            for m,mt in ps: q=m.xf(M0); v.add(q if s>0 else q.mirror(),mt,f'wheel_{f}{k}',lod=2 if mt=='tyre' or m.tris>300 else 1)
            A_([(rbox(.030,.150,.050,.010,1,(s*.366,.302,z)),'alu')]+xfp(caliper2(.095,0,150 if f=='f' else -150,FB,.62),at(s*(TX-.045),R,z)),n,lod=1)
    # ------------------------------------------------ bumpers + racks
    bt=lambda P,r=.0150,f=.06,k=10,mat='paint2',lod=1: A_([(tube(fillet_path(P,f,4),r,k),mat)],lod=lod)
    bt([(-.165,.44,.80),(-.245,.45,.98),(-.225,.665,1.075),(.225,.665,1.075),(.245,.45,.98),(.165,.44,.80)],.0165); bt([(-.12,.31,.80),(-.150,.330,.985),(-.150,.560,1.060),(-.150,.665,1.075)]); bt([(.12,.31,.80),(.150,.330,.985),(.150,.560,1.060),(.150,.665,1.075)]); bt([(-.243,.50,1.0),(.243,.50,1.0)],.012); A_([(rbox(.250,.110,.004,.001,1).rot('x',-20).tr(0,.430,1.028),'checker')],lod=1)
    bt([(-.15,.44,-.80),(-.200,.46,-.985),(-.200,.590,-1.030),(.200,.590,-1.030),(.200,.46,-.985),(.15,.44,-.80)]); A_([(cyl((0,.40,-.99),(0,.45,-.99),.012,10),'steel'),(ellipsoid(.025,.025,.025,14,10,(0,.468,-.99)),'chrome'),(rbox(.06,.012,.20,.003,1,(0,.398,-.92)),'paint2')],lod=1)
    def rack(z0,z1,y,xw,n):
        c=[(-xw,y,z0),(xw,y,z0),(xw,y,z1),(-xw,y,z1)]; A_([(tube(fillet_path(c,.05,4,closed=True),.0125,10,closed=True),'paint2')],lod=2); A_([(merge([cyl((x,y,z0),(x,y,z1),.0085,8,caps=False) for x in np.linspace(-xw,xw,n+2)[1:-1]]+[cyl((-xw,y-.014,z),(xw,y-.014,z),.0095,8,caps=False) for z in(z0+(z1-z0)*.28,z0+(z1-z0)*.74)]),'paint2')],lod=1)
    rack(.505,.985,.862,.400,9); rack(-1.030,-.560,.900,.420,9)
    for s in(1,-1):
        for z,y in((.56,.775),(.90,.705)): bt([(s*.255,y,z),(s*.255,.853,z)],.0095,0,8)
        for z,y in((-.66,.75),(-.95,.70)): bt([(s*.262,y,z),(s*.262,.891,z)],.0095,0,8)
    # rescue can on the front rack (hard float, handles moulded in) + strap
    cl=loftz([(-.375,0,0,.035,.030,.030,2,2),(-.355,0,0,.075,.060,.060,2.2,2.2),(-.26,0,0,.118,.085,.085,2.4,2.4),(-.10,0,0,.132,.092,.092,2.5,2.5),(.08,0,0,.130,.090,.090,2.5,2.5),(.24,0,0,.100,.074,.074,2.3,2.3),(.335,0,0,.058,.046,.046,2.1,2.1),(.372,0,0,.022,.018,.018,2,2)],34,34,q=.0007); MC=np.array([[0,0,-1,.0],[0,1,0,.966],[1,0,0,.735],[0,0,0,1.]]); can=lv.uv_map(cl.tr(0,.0,0),'can',lambda V: (.40-V[:,2],.31+np.arctan2(V[:,1],V[:,0])*.0985)); fn=np.arctan2(cl.V[cl.F].mean(1)[:,1],cl.V[cl.F].mean(1)[:,0]); span=np.ptp(np.arctan2(cl.V[cl.F][:,:,1],cl.V[cl.F][:,:,0]),axis=1)
    m=can.copy(); C=m.F.ravel(); uv=m.UV[C].reshape(-1,3,2); a3=np.arctan2(cl.V[cl.F][:,:,1],cl.V[cl.F][:,:,0]); w=span>np.pi; a3[w]=np.where(a3[w]<0,a3[w]+2*np.pi,a3[w]); uv[...,1]=lv.px('can',np.stack([np.zeros(a3.size),.31+a3.ravel()*.0985,np.zeros(a3.size)],1))[:,1].reshape(a3.shape)/lv.H; m=Mesh(m.V[C],np.arange(len(C)).reshape(-1,3),m.N[C],uv.reshape(-1,2)).weld(); v.add(m.xf(MC),'paint','rescue_can',lod=3,uvok=True)
    for q in(-1,1): A_([(tube(fillet_path([(-.13,q*.0+.965,.735+q*.122),(-.11,.965,.735+q*.168),(.11,.965,.735+q*.168),(.13,.965,.735+q*.122)],.03,4),.0125,10),PB)],'rescue_can',lod=1)
    for x in(-.235,.215): th=np.linspace(-.35,np.pi+.35,18); q=np.stack([np.full(18,x),.966+np.sin(th)*(.094 if x<0 else .098),.735+np.cos(th)*(.128 if x<0 else .134)],1); q=np.vstack([[x,.862,.735+.150],q,[x,.862,.735-.150]]); A_([(sweep(q,rect(-.019,-.0012,.019,.0012,0,1),up=(1,0,0) if 0 else (0,0,1),fixed_up=False,smooth=50),'webbing')],'rescue_can',lod=1)
    # rear equipment box
    bx=(0,1.085,-.795); b0=rbox_div(.640,.300,.420,.030,3,(2,1,2)); b0=deform(b0,lambda V,N: np.stack([V[:,0]*(1+.10*(V[:,1]/.30)),V[:,1],V[:,2]*(1+.10*(V[:,1]/.30))],1),40); lid=rbox_div(.700,.055,.470,.024,3,(3,1,3),(0,.172,0)); lid=deform(lid,lambda V,N: np.stack([V[:,0],V[:,1]+np.where(V[:,1]>.18,.010*(1-(V[:,0]/.35)**2)*(1-(V[:,2]/.235)**2),0),V[:,2]],1),50)
    def boxuv(m):
        m=m.norm(); fn=m.fnormals(); out=[]
        for sel,k,fn_ in((np.abs(fn[:,2])>.6,'box',lambda V,s: (.33+V[:,0]*s,.17+V[:,1])),(np.abs(fn[:,0])>.6,'boxr',lambda V,s: (.22+V[:,2]*s,.17+V[:,1]))):
            for s in(1,-1): q=sel&((fn[:,2] if k=='box' else fn[:,0])*s>0); out.append(lv.uv_map(m.select(q),k,lambda V,s=s,f=fn_: f(V,s if k=='box' else -s))) if q.any() else None
        q=(np.abs(fn[:,2])<=.6)&(np.abs(fn[:,0])<=.6); out.append(lv.uv_map(m.select(q),'box',lambda V: (.33+V[:,0]*.96,.385+0*V[:,1])))
        return merge(out)
    v.add(boxuv(b0).tr(*bx),'paint','cargo_box',lod=3,uvok=True); v.add(boxuv(lid).tr(*bx),'paint','cargo_box',lod=2,uvok=True); A_([(rbox(.040,.075,.014,.004,1,(bx[0]+x,bx[1]+.135,bx[2]-.232)),PB) for x in(-.265,.265)]+[(rbox(.022,.024,.150,.008,1,(bx[0]+q*.338,bx[1]+.080,bx[2])),PB) for q in(-1,1)]+[(rbox(.030,.036,.012,.004,1,(bx[0]+x,bx[1]+.150,bx[2]+.232)),PB) for x in(-.265,.265)],'cargo_box',lod=1); v.nodes['cargo_box']['p']=np.array([0,.92,-.795]); A_([(rbox(.60,.012,.38,.004,1,(0,.920,-.795)),PB)],'cargo_box',lod=1)
    # flag whip, beacon mast
    fx,fz=.385,-1.0; A_([(tube([(fx,.90,fz),(fx+.01,1.55,fz-.02),(fx+.05,2.30,fz-.09)],[.0045,.0036,.0025],6),'plastic_white'),(cyl((fx,.885,fz),(fx,.985,fz),.0085,8),'steel')],'flag',lod=2); yy=np.linspace(0,1,9); xx=np.linspace(0,1,15); tp=np.array([fx+.05,2.29,fz-.09])
    G=np.array([[tp+np.array([.030*math.sin(x*7.5+y*1.2)*x-.012*(1-y),-.235*(1-y)-.030*x*x-.010*math.sin(x*6),-.34*x]) for y in yy] for x in xx]); 
    for a0,a1,mt in((4,9,'flag_red'),(0,5,'flag_yellow')): A_([(grid(G[:,a0:a1],smooth=80),mt)],'flag',lod=2)
    v.nodes['flag']['p']=np.array([fx,.90,fz]); A_([(cyl((-.385,.90,-1.0),(-.385,1.36,-1.0),.010,10),'paint2'),(cyl((-.385,1.35,-1.0),(-.385,1.385,-1.0),.046,18,.006,1),PB)],lod=1); v.node('beacon',(-.385,1.40,-1.0)); A_([(outw(lathe([(0,.078),(.022,.076),(.036,.066),(.040,.045),(.042,0),(0,0)],22,'y')).tr(-.385,1.385,-1.0),'lens_amber'),(cyl((-.385,1.388,-1.0),(-.385,1.440,-1.0),.018,12,.004,1),'em_ind')],'beacon',lod=2)
    # rear lamps, plate, mud flaps
    for s,k in((1,'l'),(-1,'r')):
        P=[(s*.330,.640,-1.000),(s*.440,.640,-.992),(s*.520,.632,-.980)]; A_([(sweep(P,rect(-.022,-.016,.022,.016,.006,2),up=(0,1,0)),PB)],lod=1); v.node(f'light_tail_{k}',(s*.39,.64,-1.02)); A_([(rbox(.110,.034,.018,.008,1,(s*.385,.640,-1.014)),'lens_red')],f'light_tail_{k}',lod=2); A_([(rbox(.094,.008,.006,.001,1,(s*.385,.647,-1.016)),'em_tail')],f'light_tail_{k}',lod=1); v.node('light_brake',(0,.632,-1.02)); A_([(rbox(.080,.008,.006,.001,1,(s*.385,.633,-1.016)),'em_brake')],'light_brake',lod=1); A_([(rbox(.050,.034,.018,.008,1,(s*.480,.636,-1.004)),'lens_amber')],f'light_ind_r{k}',lod=2); A_([(rbox(.036,.018,.008,.002,1,(s*.480,.636,-1.003)),'em_ind')],f'light_ind_r{k}',lod=1)
    A_(xfp(plate(.20,.10),at(0,.655,-1.022,ry=180,rx=-8)),lod=2)
    for s in(1,-1): m=grid(np.array([[(s*(.36+.20*a),.60-.27*b,-.945-.03*b+.012*math.sin(a*3)) for b in np.linspace(0,1,4)] for a in np.linspace(0,1,4)]),smooth=60); A_([(thicken(m if m.N[:,2].sum()<0 else m.flip(),.004),'rubber')],lod=1)
    # ------------------------------------------------ steering
    HN='handlebar'; v.node(HN,HB0,R=RM); hb=[(0,.995,.290),(.055,.995,.290),(.150,1.045,.285),(.225,1.052,.262),(.395,1.035,.150)]; path=fillet_path([(-x,y,z) for x,y,z in hb[:0:-1]]+hb,.05,4); A_([(tube(path,.0125,12),FB),(cyl(HB0-U*.36,HB0+U*.085,.016,12),'steel')],HN,lod=2); d=unit(np.array(hb[4])-np.array(hb[3])); g0=np.array(hb[3])+d*.040
    pod=loftz([(.395,0,1.000,.080,.045,.060,2.6,2.6),(.375,0,1.002,.110,.062,.080,2.8,2.8),(.310,0,1.008,.120,.060,.075,3,3),(.255,0,1.006,.112,.046,.060,3,3),(.235,0,1.002,.085,.030,.040,2.6,2.6)],36,14,q=.0007); PF(pod.rot('x',-6,(0,1.0,.3)),HN,2); bd,lit=headlamp_hex(.056,.050,1.25,PB,ring='plastic_gloss'); MH=at(0,1.000,.402,rx=2); A_(xfp(bd,MH),HN,lod=1); A_(xfp(lit,MH),'light_head',lod=1); v.nodes['light_head'].update(parent=HN,p=np.array([0,1.0,.40])); MD=frame((0,1.052,.262),(0,.80,-.60)); A_([(rbox(.118,.070,.012,.010,2).xf(MD),'plastic_gloss'),(screen_quad(.098,.052,'lcd').tr(0,0,.0068).xf(MD),'screen')],HN,lod=1)
    for s,k in((1,'l'),(-1,'r')):
        sm=np.array([s,1,1]); A_(grip(g0*sm,d*sm,.120,.0170),HN,lod=2); A_([(rbox(.052,.048,.044,.011,2).xf(frame_xy((g0-d*.034)*sm,d*sm*s,(0,1,0))),PB),(rbox(.013,.010,.006,.002,1).tr(*((g0-d*.034)*sm+np.array([0,.006,-.024]))),'plastic_red' if s<0 else 'plastic_yellow')],HN,lod=1); pv=(g0-d*.056+np.array([0,.012,.026]))*sm; A_([(rbox(.032,.028,.032,.006,1,tuple(pv)),FB)]+lever(pv+np.array([s*.008,0,.006]),(g0+d*.122+np.array([0,-.004,.054]))*sm,FB),HN,lod=1)
        A_(mirror2((g0-d*.050+np.array([0,.014,.008]))*sm,np.array([s*.400,1.230,.170]),.058,'hex',aspect=1.40,yaw=s*-9,tilt=4),f'mirror_{k}',lod=1); v.nodes[f'mirror_{k}'].update(parent=HN)
    A_([(sweep([g0*np.array([-1,1,1])+np.array([.028,-.012,-.018]),g0*np.array([-1,1,1])+np.array([.010,-.024,-.045]),g0*np.array([-1,1,1])+np.array([-.022,-.026,-.056])],rect(-.010,-.004,.010,.004,.002,1),up=(0,1,0)),PB)],HN,lod=0)
    for q in([(.17,1.03,.30),(.13,.98,.40),(.08,.88,.42),(.06,.70,.44)],[(-.17,1.03,.30),(-.13,.98,.40),(-.08,.88,.42),(-.06,.70,.44)],[(-.20,1.04,.29),(-.12,1.02,.42),(-.04,.90,.44),(-.03,.72,.45)]): A_(cable(q),HN,lod=0)
    # ------------------------------------------------ LOD3
    L=v.add_low; bx3=lambda sx,sy,sz,c,mt,n='body',**k: L(rbox(sx,sy,sz,0,0,c),mt,n)
    for K in(KF,KR):
        K3=np.array(K)[::3][:, [0,2,4,5]]; g=grid(K3,smooth=30); g=g if g.N[:,1].sum()>0 else g.flip(); m=lv.uv(sym(g)); L(m,'paint','body')
    bx3(.32,.12,.72,(0,.82,-.31),'leather'); bx3(.30,.42,1.30,(0,.47,0),'under'); bx3(1.0,.03,.44,(0,.33,0),'under'); q=lv.uv(rbox(.30,.16,.34,0,0,(0,.84,.18))); L(q,'paint','body'); L(boxuv(rbox(.68,.36,.45,0,0)).tr(0,1.10,-.795),'paint','body'); L(lv.uv_map(rbox(.72,.17,.24,0,0),'can',lambda V:(V[:,0]*.9+.4,V[:,1]+.31)).tr(0,.966,.735),'paint','body'); bx3(.80,.03,.03,(0,1.04,.22),'under',HN); bx3(.20,.10,.12,(0,1.0,.32),'plastic_black',HN); L(flat((fx+.05,2.05,fz-.09),(0,0,-.34),(0,.24,0),1,1,(1,0,0)),'flag_red','body'); bx3(.42,.14,.03,(0,.58,1.03),'plastic_black')
    for f,z,w in(('f',ZF,WF),('r',ZR,WR)):
        for s,k in((1,'l'),(-1,'r')):
            m=_ax_(lathe([(RIM,-w/2),(R,-w/2),(R,w/2),(RIM,w/2)],9,'x',smooth=30)); m.UV=m.UV*0+np.array([.1,.12]); L(m.tr(s*TX,R,z),'tyre',f'wheel_{f}{k}'); L(orient_x(lathe([(0,s*w*.42),(RIM,s*w*.42)],9,'x'),s).tr(s*TX,R,z),'rim_black',f'wheel_{f}{k}')
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); return v
def _outw_s(m): return _vol2(m)>0
def _vol2(m): T=m.V[m.F]; return (np.cross(T[:,0],T[:,1])*T[:,2]).sum()
def _ax_(m): return m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
def livery(v,k='a'):
    lv=v.lv.begin(); W,Y,Rd=(.95,.95,.93),(.98,.78,.10),(.72,.07,.05)
    with lv.face('t') as F:
        for s in(1,-1):
            F.poly([(.93,s*.315),(.40,s*.315),(.40,s*.345),(.93,s*.345)],W); F.text('SALVAVIDAS',-.66,s*.47-.030,.070,'BarlowCondensed-Bold',W); F.text('RESCATE',.66,s*.47-.030,.070,'BarlowCondensed-Bold',W)
            F.poly([(-.36,s*.315),(-.94,s*.315),(-.94,s*.345),(-.36,s*.345)],W)
        F.text('MIRAFLORES',.63,-.018,.034,'BarlowCondensed-Bold',W,track=.004); F.rect(.45,-.120,.95,-.110,Y); F.rect(.45,.110,.95,.120,Y)
    for F in lv.sides():
        with F: F.text('SALVAVIDAS',.185,.842,.030,'BarlowCondensed-Bold',W); F.rect(.055,.815,.330,.822,Y); F.text('ARENAL 500',.185,.780,.020,'BarlowCondensed-ExtraBoldItalic',W); F.rect(-1.2,.0,1.3,.50,(.05,.05,.05),0)
    with lv.face('f') as F: F.text('AVISPA',0,1.030,.012,'BarlowCondensed-Bold',W,track=.003)
    with lv.face('box') as F:
        F.rect(-.1,-.1,.8,.5,(.90,.90,.88)); F.rect(-.1,.030,.8,.085,Rd); F.rect(-.1,.092,.8,.100,Y); F.text('SALVAVIDAS',.33,.205,.075,'Anton-Regular',Rd,track=.004); F.text('MUNICIPALIDAD DE MIRAFLORES · PLAYAS',.33,.150,.022,'BarlowCondensed-Bold',(.12,.16,.22)); F.rect(-.1,.318,.8,.5,(.90,.90,.88))
    with lv.face('boxr') as F: F.rect(-.1,-.1,.6,.5,(.90,.90,.88)); F.rect(-.1,.030,.6,.085,Rd); F.rect(-.1,.092,.6,.100,Y); F.text('PRIMEROS',.22,.166,.038,'Anton-Regular',(.05,.32,.16)); F.text('AUXILIOS',.22,.116,.038,'Anton-Regular',(.05,.32,.16))
    with lv.face('can') as F:
        F.rect(-.1,-.1,.9,.8,(.86,.17,.05)); 
        F.text('RESCATE',.40,.31+.060-.036,.072,'Anton-Regular',W); F.text('RESCATE',.40,.31+.248+.036,.072,'Anton-Regular',W,rot=180)
        for x in(.100,.665): F.rect(x,-.1,x+.035,.8,W)
    return lv.finish(f'{v.id}_{k}',dirt=.34,wear=.0,chips=.35,wheels=[(ZF,R,R),(ZR,R,R)],seed=212,film=.07,paint_rough=.36,decal_rough=.42,dust=(.36,.30,.21))
def meta(v):
    R_=lambda p: [round(float(x),3) for x in p]; info.record(v,'Avispa','Arenal 500','atv',345,R,WF,(0,.46,-.02),role='lifeguard',seats=[((0,.858,-.13),0,'','driver'),((0,.905,-.50),0,'','pillion')],hulls=[info.hbox((-.20,.24,-.95),(.20,.90,.98)),info.hbox((-.62,.62,.40),(.62,.78,.98)),info.hbox((-.63,.62,-.98),(.63,.79,-.40)),info.hbox((-.54,.32,-.28),(.54,.42,.28)),info.hbox((-.42,.95,.12),(.42,1.08,.36)),info.hbox((-.36,.92,-1.03),(.36,1.29,-.56))],eng=dict(peak=42,rpk=5200,idle=1300,red=8200,flat=.5,inertia=.03),gears=[3.2,1.95,1.25],final=7.6,rev=3.4,drive='awd',brake=900,steer=36,susp=(.20,1.7,.32),grip=.85,cd=.9,area=1.05,exhaust=[(-.227,.566,-1.03)],
        paints=[('rojo_salvavidas',(.42,.014,.010),80),('amarillo_playa',(.70,.36,.015),20)],liveries=[('salvavidas','lifeguard_atv_a',100)],sound=dict(type='moto_single',cyl=1,cc=498),spawn=.0,price=34000,tank=18,crumple=[],top=24.0,joints={'handlebar':('steer',tuple(U),(-36,36)),**{f'arm_{a}{b}':('hinge',(0,0,1),(-22,22),{'follow':f'wheel_{a}{b}'}) for a in 'fr' for b in 'lr'}},
        extra=dict(rider=dict(grips=[R_((.340,1.045,.190)),R_((-.340,1.045,.190))],pegs=[R_((.400,.370,.0)),R_((-.400,.370,.0))],pillionPegs=[R_((.400,.345,-.17)),R_((-.400,.345,-.17))]),surface='sand'))
if __name__=='__main__': v=build(); v.stats(14) if '-s' in sys.argv else None; v.export(maxd=(12,34,95)); livery(v); meta(v)
