"""bicycle - Avispa "Paseo" 26in steel city bike;  bicycle_cargo - tamalero front-box tricycle (original designs).   python v_bicycle.py [ids]"""
import sys,time; from vk.moto import *; from vk.livery import *
R0,W0,RR0=.334,.047,.2835; FB='rim_black'
def crankset(v,bb,R=.092,x=.052,L=.170,node='crank',parent=None,phase=20,Q=.150):
    """crank arms + chainring + pedals; spins about X"""
    A_=lambda ps,nd=node,lod=1,**k: pieces(v,ps,nd,lod,**k); v.node(node,bb,parent); y,z=bb[1],bb[2]; A_([(cyl((-.062,y,z),(.066,y,z),.0085,12),'steel')]+[(m.tr(0,y,z),t) for m,t in sprocket(R,x,44,.0025,'chrome',5)]+[(_ax(lathe([(0,x+.006),(.030,x+.006),(.034,x+.002),(.034,x-.002),(0,x-.002)],22,'x')).tr(0,y,z),'chrome')],lod=1)
    for s,p in((1,phase),(-1,phase+180)):
        a=rad(p); d=np.array([0,-math.sin(a),math.cos(a)]); c=np.array([s*.064,y,z]); e=c+d*L+np.array([s*.012,0,0]); A_([(sweep([c-d*.018,c,c*.5+e*.5,e,e+d*.012],rect(-.013,-.0058,.013,.0058,.004,2),up=(1,0,0),scale=[.8,1.15,.85,.85,.7]),'chrome'),(lathe([(0,.010),(.010,.010),(.012,.006),(.012,0)],14).xf(frame(c+np.array([s*.005,0,0]),(s,0,0))),'plastic_black')])
        n=node.replace('crank','pedal')+('_l' if s>0 else '_r'); q=e+np.array([s*.055,0,0]); v.node(n,q,node); A_([(rbox(.082,.018,.012,.004,1,tuple(q+np.array([0,0,.034]))),'rubber'),(rbox(.082,.018,.012,.004,1,tuple(q-np.array([0,0,.034]))),'rubber'),(rbox(.006,.020,.080,.002,1,tuple(q+np.array([s*.040,0,0]))),FB),(rbox(.006,.020,.080,.002,1,tuple(q-np.array([s*.040,0,0]))),FB),(cyl(e,q+np.array([s*.042,0,0]),.0065,10),'steel'),(rbox(.030,.008,.004,.001,1,tuple(q+np.array([0,0,.041]))),'lens_amber'),(rbox(.030,.008,.004,.001,1,tuple(q-np.array([0,0,.041]))),'lens_amber')],n)
def saddle(v,p,node='seat_fl',springs=True,mat='leather'):
    x,y,z=p; m=loftz([(z+.140,0,y+.012,.012,.010,.010,2.2,2.4),(z+.125,0,y+.012,.020,.014,.020,2.3,2.6),(z+.06,0,y+.010,.028,.016,.034,2.4,3),(z-.02,0,y+.008,.055,.018,.038,2.5,4),(z-.09,0,y+.012,.094,.022,.036,2.6,4),(z-.135,0,y+.018,.098,.024,.030,2.6,3.5),(z-.160,0,y+.020,.080,.018,.022,2.4,3),(z-.168,0,y+.020,.045,.008,.010,2.2,2.4)],36,30,q=.0006); v.add(m.box_uv(),mat,node,lod=3); v.nodes[node]['p']=np.array(p); 
    for s in(1,-1): pieces(v,[(tube(fillet_path([(s*.012,y-.022,z+.105),(s*.022,y-.055,z+.05),(s*.022,y-.055,z-.05),(s*.055,y-.030,z-.12)],.02,3),.0036,6),'chrome')]+(spring((s*.055,y-.072,z-.115),(s*.055,y-.012,z-.115),.014,.0024,4,4,9,'chrome') if springs else []),node,1)
def bike_frame_parts(tubes,mat,v,node='body',lod=2,face=None): v.add(merge([tube(np.array(p),r,n) if len(p)>2 else cyl(p[0],p[1],r,n) for p,r,n in tubes]),mat,node,lod=lod,face=face)
def rear_drive(v,bb,ax,x=.045,node='body',R=.092,r=.040):
    A_=lambda ps,nd=node,lod=1: pieces(v,ps,nd,lod); A_(chain((bb[1],bb[2]),R,(ax[1],ax[2]),r,x,.0127*1.25,.006),lod=0)
def build_bicycle():
    id='bicycle'; v=Vehicle(id); v.gr=(.02,.45,.45,.10); t0=time.time(); lv=v.lv=Livery(id,(-.12,.25,-.75),(.12,.95,.75),size=(1024,1024),front=.45); v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0); v.mats['tyre']['set']='tex/vehicles/h_tyre_bike.gtex'; A_=lambda ps,node='body',lod=1,**k: pieces(v,ps,node,lod,**k)
    ZF,ZR=.545,-.515; bb=np.array([0,.290,-.075]); H=np.array([0,.790,.335]); RK=rad(20.5); U=np.array([0,math.cos(RK),-math.sin(RK)]); FW=np.array([0,math.sin(RK),math.cos(RK)]); RM=np.stack([X_,U,FW],1); AX=np.array([0,R0,ZF]); R2=np.array([0,R0,ZR]); hb,ht=H-U*.085,H+U*.055
    # ---- frame: swept twin-tube city frame
    st=np.array([0,.760,-.235]); d=unit(bb-st); S1=st; seat=st-d*.115
    fr=[([tuple(hb+U*.020+np.array([0,0,-.01])),(0,.590,.215),(0,.395,.060),tuple(bb+np.array([0,.012,.012]))],.0165,12),([tuple(ht-U*.030),(0,.700,.185),(0,.545,.02),tuple(bb*.62+st*.38)],.0145,12),([tuple(bb-np.array([0,.015,0])),tuple(st)],.0160,14)]; 
    fr=[(spline_path(p,12) if len(p)>2 else p,r,n) for p,r,n in fr]
    for s in(1,-1): fr+= [([(s*.020,bb[1]-.002,bb[2]-.02),(s*.052,.300,-.24),(s*.062,.325,-.42),(s*.064,R0,ZR+.02)],.0085,8),([(s*.012,.735,-.232),(s*.040,.620,-.315),(s*.062,.360,-.490),(s*.064,R0+.012,ZR+.01)],.0070,8)]
    fr=[(spline_path(p,10) if len(p)==4 else p,r,n) for p,r,n in fr]; bike_frame_parts(fr,'paint',v,face=True); v.add(merge([cyl(hb,ht,.0205,18,.003,1),cyl((-.036,bb[1],bb[2]),(.036,bb[1],bb[2]),.0205,18,.002,1),cyl((-.030,.440,-.440),(.030,.440,-.440),.006,8)]),'paint','body',lod=2,face=True)
    A_([(cyl(hb-U*.006,hb+U*.002,.0235,18),'chrome'),(cyl(ht-U*.002,ht+U*.010,.0230,18),'chrome'),(cyl(st+d*.012,st-d*.006,.0195,16,.002,1),'chrome'),(cyl(st+d*.05,seat,.0128,14),'chrome'),(rbox(.016,.030,.040,.004,1,tuple(seat+np.array([0,-.008,0]))),'chrome')],lod=1)
    for s in(1,-1): A_([(rbox(.005,.052,.044,.004,1,(s*.064,R0+.004,ZR+.004)),'steel'),(lathe([(0,.012),(.0095,.012),(.010,0)],6).xf(frame((s*.066,R0,ZR),(s,0,0))),'chrome')],lod=1)
    saddle(v,tuple(seat+np.array([0,.060,-.010])))
    crankset(v,bb,R=.088,x=.046); A_(chain((bb[1],bb[2]),.088,(R0,ZR),.040,.046,.016,.0065),lod=0)
    cg=sg.Point(bb[2],bb[1]).buffer(.104,quad_segs=10).union(sg.Point(ZR+.03,R0+.012).buffer(.050,quad_segs=8)).convex_hull; cg=cg.intersection(sg.Polygon([(ZR-.05,R0-.012),(bb[2]+.2,bb[1]+.012),(bb[2]+.2,1),(ZR-.05,1)])); m=extrude(cg.simplify(.0008),.003,.0012,1).xf(np.array([[0,0,1,.0585],[0,1,0,0],[1,0,0,0],[0,0,0,1.]])); v.add(outw(m),'paint','body',lod=2,face=True)
    # ---- wheels
    hubl=lambda: []
    v.node('wheel_r',R2,None,steer=False,drive=True,r=R0,w=W0); W_=lambda ps,c,node: pieces(v,[(m.tr(*c),t) for m,t in ps],node,lod=2); W_(wheel_wire(R0,W0,RR0,.030,36,.030,.075,n=44)+sprocket(.040,.046,18,.003,'steel'),R2,'wheel_r'); W_([(rbox(.012,.030,.052,.003,1,(.012,.20,0)).rot('x',70),'lens_amber')],R2,'wheel_r')
    # ---- fenders, rack, kickstand
    v.add(fender(R0+.016,.058,46,-118,'paint',.010,.006,24,5,.0016,tuple(R2))[0][0],'paint','body',lod=3,face=True); A_([(tube([(s*.030,R0+.350*math.cos(rad(-a)),ZR+.350*math.sin(rad(-a))),(s*.068,R0+.006,ZR-.004)],.0022,5),'chrome') for s in(1,-1) for a in(62,108)],lod=0)
    rk=[tube(fillet_path([(s*.020,.700,-.262),(s*.055,.716,-.330),(s*.060,.716,-.700),(s*.060,.716,-.700)][:3]+[(0,.716,-.735)],.03,4),.0050,7) for s in(1,-1)]+[cyl((-.058,.716,z),(.058,.716,z),.0036,6) for z in(-.40,-.50,-.60,-.68)]+[tube([(s*.060,.714,-.600),(s*.066,R0+.01,ZR-.006)],.0040,6) for s in(1,-1)]+[tube([(s*.022,.714,z0),(s*.022,.714,-.725)],.0036,6) for s in(1,-1) for z0 in(-.34,)]; A_([(merge(rk),'chrome')],lod=2)
    A_([(lathe([(.030,0),(.028,.006),(0,.010)],20).xf(at(0,.692,-.7545,ry=180)),'lens_red'),(cyl((0,.692,-.739),(0,.692,-.754),.031,20,.003,1),'plastic_black')],lod=1)
    kp=np.array([.034,.262,-.105]); st_=unit(np.array([.10,-.10,-1.])); dp=unit(np.array([.42,-.90,-.12])); kx=unit(np.cross(st_,dp)); kang=math.degrees(math.acos(st_@dp)); v.node('kickstand',kp); A_([(tube([kp,kp+st_*.27],[.0068,.0055],8),'alu'),(ellipsoid(.009,.008,.016,8,6,tuple(kp+st_*.275)),'rubber')],'kickstand',lod=1); v.info['kick']=(kx,kang)
    # ---- fork
    F='fork'; v.node(F,H,R=RM); crown=hb-U*.012; fk=[]
    for s in(1,-1): fk.append((spline_path([tuple(crown+np.array([s*.020,-.002,0])),tuple(crown+np.array([s*.040,-.022,.006])),(s*.046,.560,.443),(s*.050,.430,.492),tuple(AX+np.array([s*.052,.004,-.004]))],14),.0100,10))
    v.add(merge([tube(p,[.0118-.0042*i/13 for i in range(14)],n) for p,r,n in fk]+[cyl(crown-U*.010,crown+U*.012,.021,16,.003,1),rbox(.074,.022,.026,.006,1,tuple(crown-U*.004))]),'paint',F,lod=2,face=True)
    v.node('wheel_f',AX,F,steer=True,drive=False,r=R0,w=W0); W_(wheel_wire(R0,W0,RR0,.030,36,.024,.075,n=44),AX,'wheel_f'); W_([(rbox(.012,.030,.052,.003,1,(.012,.20,0)).rot('x',200),'lens_amber')],AX,'wheel_f'); A_([(lathe([(0,.012),(.0095,.012),(.010,0)],6).xf(frame((s*.056,R0,ZF),(s,0,0))),'chrome') for s in(1,-1)],F,lod=1)
    v.add(fender(R0+.016,.058,34,-64,'paint',.010,.006,16,5,.0016,tuple(AX))[0][0],'paint',F,lod=3,face=True); A_([(tube([(s*.030,R0+.350*math.cos(rad(-56)),ZF+.350*math.sin(rad(-56))),(s*.054,R0+.006,ZF-.004)],.0022,5),'chrome') for s in(1,-1)],F,lod=0)
    # rim brakes
    def vbrake(c,up,fw,node): 
        c,up,fw=map(np.asarray,(c,up,fw)); o=[]
        for s in(1,-1): p=c+X_*s*.034; o+= [(sweep([p-up*.030,p+up*.030,p+up*.075-X_*s*.004],rect(-.006,-.0045,.006,.0045,.002,1),up=fw),'alu'),(rbox(.010,.012,.052,.003,1).xf(frame_xy(c+X_*s*.024+up*.0,X_,up)),'rubber'),(cyl(p-up*.030-fw*.010,p-up*.030+fw*.012,.0062,8),'steel')]
        o.append((tube([c+X_*.030+up*.072,c-X_*.030+up*.072],.0016,4),'steel')); A_(o,node,lod=0)
    rb=RR0-.010; af=rad(-24); vbrake(AX+np.array([0,rb*math.cos(af),rb*math.sin(af)])+FW*.018*0+np.array([0,0,.022]),U,FW,F); ar=rad(34); vbrake(R2+np.array([0,rb*math.cos(ar),rb*math.sin(ar)])-np.array([0,0,.018]),unit(np.array([0,.88,.44])),np.array([0,-.44,.88]),'body')
    # ---- cockpit
    HB='handlebar'; top_=ht+U*.095; v.node(HB,ht,F); A_([(cyl(ht,top_,.0112,14),'chrome'),(sweep([tuple(top_-U*.008),tuple(top_+FW*.045+U*.004),tuple(top_+FW*.075+U*.008)],circ(.0125,12),up=(1,0,0),scale=[1.05,1.0,1.25]),'chrome'),(cyl(top_+FW*.075+U*.008-X_*.022,top_+FW*.075+U*.008+X_*.022,.0175,16,.003,1),'chrome')],HB,lod=1); c=top_+FW*.075+U*.008
    hb_=[c,c+np.array([.045,0,.004]),c+np.array([.130,.052,.018]),c+np.array([.225,.068,-.050]),c+np.array([.268,.060,-.215])]; path=np.vstack([(spline_path(hb_,16)*np.array([-1,1,1]))[:0:-1],spline_path(hb_,16)]); A_([(tube(path,.0111,12),'chrome')],HB,lod=2); d2=unit(hb_[4]-hb_[3]); g0=hb_[4]-d2*.108
    for s in(1,-1): sm=np.array([s,1,1]); A_(grip(g0*sm,d2*sm,.115,.0165,'plastic_black' if 0 else 'leather'),HB,lod=2); pv=(g0-d2*.018+np.array([0,.0,0]))*sm; q=(g0+d2*.085+np.array([.040,-.012,0]))*sm; A_([(cyl(pv-d2*sm*.012,pv+d2*sm*.012,.0165,12,.003,1),FB),(sweep(spline_path([pv+np.array([s*.018,-.004,0]),pv*.6+q*.4+np.array([s*.012,-.004,0]),q],8),rect(-.0065,-.0035,.0065,.0035,.002,1),up=(0,1,0),scale=[1.2,1.1,1,.95,.9,.85,.8,.8]),'alu')],HB,lod=1)
    A_([(lathe([(.0245,0),(.024,.010),(.017,.0185),(.006,.022),(0,.0222)],18,'y').tr(*(c+np.array([-.110,.052,.012]))),'chrome')],HB,lod=1)
    A_(cable([tuple(g0*np.array([1,1,1])-d2*.03),(.12,1.02,.50),(.055,.90,.515),(.030,.70,.475)],.0024),F,lod=0); A_(cable([tuple(g0*np.array([-1,1,1])-d2*.03),(-.10,1.01,.49),(-.045,.86,.42),(-.020,.74,.24),(-.018,.56,.03),(-.014,.62,-.18),(0,.66,-.27)],.0024),lod=0)
    # wire basket + lamp
    BK='basket'; v.node(BK,c,F); bx,by,bz=.165,.215,.125; o=np.array([0,.795,.585]); hoops=[]; w4=lambda k,y: np.stack([np.r_[bx*k,-bx*k,-bx*k,bx*k],np.full(4,y),np.r_[bz*k,bz*k,-bz*k,-bz*k]],1)+np.array([0,0,o[2]])
    for y,k,r in((o[1]+by,1.0,.0032),(o[1]+by*.72,.955,.0014),(o[1]+by*.46,.91,.0014),(o[1]+by*.22,.87,.0014),(o[1],.83,.0022)): hoops.append(tube(fillet_path(w4(k,y),.035,3,closed=True),r,4 if r<.002 else 6,closed=True))
    for i in range(13): t=-1+2*i/12; [hoops.append(cyl((t*bx*.80,o[1],o[2]+s*bz*.83),(t*bx*.96,o[1]+by,o[2]+s*bz),.0012,3,caps=False)) for s in(1,-1)]
    for i in range(8): t=-1+2*i/7; [hoops.append(cyl((s*bx*.83,o[1],o[2]+t*bz*.78),(s*bx,o[1]+by,o[2]+t*bz*.94),.0012,3,caps=False)) for s in(1,-1)]
    for i in range(9): t=-1+2*i/8; hoops.append(cyl((t*bx*.80,o[1],o[2]-bz*.83),(t*bx*.80,o[1],o[2]+bz*.83),.0012,3,caps=False))
    A_([(merge(hoops),FB)],BK,lod=2); A_([(tube([(s*.06,o[1]+.004,o[2]-.02),(s*.054,R0+.01,ZF)],.0032,6),'chrome') for s in(1,-1)]+[(rbox(.10,.04,.004,.001,1,(0,o[1]+by*.80,o[2]-bz-.004)),FB)],F,lod=1)
    v.node('light_head',(0,.722,.620),F); A_([(cyl((0,.722,.560),(0,.722,.606),.024,18,.008,2),'chrome'),(lathe([(.024,0),(.020,.006),(0,.010)],18).tr(0,.722,.607),'lens_clear'),(lathe([(0,0),(.020,0)],14).tr(0,.722,.6055),'em_head'),(rbox(.012,.05,.004,.001,1,(0,.750,.575)),'steel')],'light_head',lod=1); v.node('light_tail',(0,.692,-.756)); A_([(lathe([(0,0),(.018,0)],12).xf(at(0,.692,-.7558,ry=180)),'em_tail')],'light_tail',lod=1)
    # LOD3
    for nd,c_ in(('wheel_f',AX),('wheel_r',R2)): bike_low(v,nd,c_,R0,W0,14); v.add_low(_ax(lathe([(R0*.80,-.010),(R0*.86,0),(R0*.80,.010)],14,'x')).tr(*c_),'alu',nd)
    for p,q,r in((hb,bb,.02),(ht,st*.5+bb*.5,.018),(bb,seat,.02),(bb,R2,.02),(st,R2,.016)): v.add_low(lv.uv(cyl(p,q,r,4,caps=False)),'paint','body')
    v.add_low(lv.uv(cyl(ht,AX,.022,4,caps=False)),'paint',F); v.add_low(rbox(.16,.05,.26,0,0,tuple(seat+np.array([0,.05,-.02]))),'leather','body'); v.add_low(rbox(.54,.022,.05,0,0,tuple(c+np.array([0,.05,-.06]))),'chrome',F); v.add_low(rbox(.30,.20,.23,0,0,tuple(o+np.array([0,.11,0]))),FB,F)
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); v.info.update(U=U,kick=(kx,kang),seat=seat,grips=g0+d2*.055,bb=bb); return v
def ax2(m): return m
def _ax(m): return m if (m.N[:,1:]*m.V[:,1:]).sum()>0 else m.flip()
def liv_bicycle(v,k):
    lv=v.lv.begin(); c={'a':(.95,.93,.86),'b':(.10,.10,.10)}[k]
    for F in lv.sides():
        with F: F.text('AVISPA',.17,.520,.018,'BarlowCondensed-Bold',c,rot=-F.sgn*46,track=.003) if F.k=='r' else F.text('AVISPA',.17,.520,.018,'BarlowCondensed-Bold',c,rot=46,track=.003); F.text('paseo',-.32,.330,.020,'Lobster-Regular',c)
    return lv.finish(f'bicycle_{k}',dirt=.35,wear=.0,chips=.45,wheels=[],seed=150+ord(k),film=.04,paint_rough=.32)
def meta_bicycle(v):
    i=v.info; kx,ka=i['kick']; R_=lambda p: [round(float(x),3) for x in p]; s=i['seat']; g=i['grips']; info.record(v,'Avispa','Paseo 26','bicycle',16,R0,W0,(0,.52,-.05),role='bicycle',seats=[((0,float(s[1])+.085,float(s[2])-.03),0,'','driver')],hulls=[info.hull(np.array([[x,y,z] for x in(-.05,.05) for y,z in((.30,-.08),(.88,-.30),(.80,.33),(.45,.25))])),info.hbox((-.03,.01,.21),(.03,.66,.88)),info.hbox((-.03,.01,-.85),(.03,.72,-.18)),info.hbox((-.27,.95,.10),(.27,1.10,.46))],drive='rwd',brake=95,steer=65,susp=(.0,6,.5),grip=.85,cd=1.0,area=.50,top=8.6,paints=[('turquesa',(.02,.30,.30),18),('crema',(.66,.56,.36),16),('rojo',(.42,.015,.012),16),('negro',(.012,.012,.012),18),('verde_menta',(.24,.48,.33),12),('celeste',(.12,.33,.55),12),('mostaza',(.55,.29,.02),8),('lila',(.30,.20,.42),5),('plata',(.48,.49,.50),6)],liveries=[('crema','bicycle_a',70),('negra','bicycle_b',30)],sound=dict(type='bicycle',freewheel=True),spawn=1.6,price=750,tank=0,crumple=[],joints={'fork':('steer',tuple(i['U']),(-65,65)),'kickstand':('hinge',tuple(kx),(0,round(ka,1))),'crank':('spin',(1,0,0),(0,360),dict(ratio=2.2)),'pedal_l':('spin',(1,0,0),(0,360),dict(counter='crank')),'pedal_r':('spin',(1,0,0),(0,360),dict(counter='crank'))},extra=dict(human=dict(power=160,sprint=480,force=190),leanMax=38,accel50=None,humanPowerW=260,crankLength=.17,rider=dict(grips=[R_(g),R_(g*np.array([-1,1,1]))],pegs=[],crank=dict(centre=R_(i['bb']),radius=.17,halfWidth=.131))))
# ================================================================ tamalero
def build_cargo():
    id='bicycle_cargo'; v=Vehicle(id); v.gr=(.02,.55,.60,.16); t0=time.time(); lv=v.lv=Livery(id,(-.44,.34,-.20),(.44,1.32,1.02),size=(2048,2048),front=.80); lv.aux('sign',.62,.30,560) if 0 else None; v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0,clearcoat=.25); v.mats['tyre']['set']='tex/vehicles/h_tyre_bike.gtex'; A_=lambda ps,node='body',lod=1,**k: pieces(v,ps,node,lod,**k)
    v.mats['canvas_a']=dict(v.mats['canvas'],baseColor=[.62,.045,.030,1.0]); v.mats['canvas_b']=dict(v.mats['canvas'],baseColor=[.72,.66,.52,1.0]); v.mats['tamal']=dict(v.mats['carton'],baseColor=[.23,.21,.075,1.0],roughness=.72); v.mats['cloth_check']=dict(v.mats['canvas'],baseColor=[.70,.68,.62,1.0]); v.mats['paint2'].update(baseColor=[.022,.115,.21,1.0],roughness=.42,clearcoat=.4)
    ZF,ZR=.52,-.92; XW=.455; bb=np.array([0,.300,-.445]); R2=np.array([0,R0,ZR]); st=np.array([0,.800,-.630]); d=unit(bb-st); seat=st-d*.080; PV=np.array([0,.520,.02])
    tb=[([(0,.500,.0),(0,.500,-.12),(0,.420,-.30),tuple(bb+np.array([0,.02,.02]))],.0215,12),([(0,.560,.0),(0,.575,-.20),(0,.640,-.42),tuple(st+d*.06)],.0180,12)]; tb=[(spline_path(p,12),r,n) for p,r,n in tb]+[([tuple(bb-np.array([0,.02,0])),tuple(st)],.0175,14)]
    for s in(1,-1): tb+= [(spline_path([(s*.022,bb[1],bb[2]-.02),(s*.052,.305,-.62),(s*.064,.328,-.82),(s*.066,R0,ZR+.02)],10),.0095,8),(spline_path([(s*.014,.770,-.62),(s*.042,.640,-.715),(s*.064,.370,-.890),(s*.066,R0+.012,ZR+.01)],10),.0080,8)]
    v.add(merge([tube(np.array(p),r,n) if len(p)>2 else cyl(p[0],p[1],r,n) for p,r,n in tb]+[cyl((-.036,bb[1],bb[2]),(.036,bb[1],bb[2]),.022,18,.002,1),cyl((0,.455,.02),(0,.600,.02),.030,18,.003,1),rbox(.20,.012,.10,.003,1,(0,.40,-.36))]),'paint2','body',lod=2)
    A_([(cyl(st+d*.05,seat,.0135,14),'chrome'),(cyl(st+d*.012,st-d*.006,.021,16,.002,1),'chrome')]+[(rbox(.006,.055,.046,.004,1,(s*.066,R0+.004,ZR+.004)),'steel') for s in(1,-1)]+[(lathe([(0,.012),(.0105,.012),(.011,0)],6).xf(frame((s*.068,R0,ZR),(s,0,0))),'chrome') for s in(1,-1)],lod=1); saddle(v,tuple(seat+np.array([0,.060,-.010]))); crankset(v,bb,R=.088,x=.046); A_(chain((bb[1],bb[2]),.088,(R0,ZR),.044,.046,.016,.0065),lod=0)
    v.node('wheel_r',R2,None,steer=False,drive=True,r=R0,w=.052); W_=lambda ps,c,node: pieces(v,[(m.tr(*c),t) for m,t in ps],node,lod=2); W_(wheel_wire(R0,.052,RR0,.034,36,.034,.080,n=44,sr=.0014)+sprocket(.044,.046,20,.003,'steel'),R2,'wheel_r'); v.add(fender(R0+.018,.066,40,-105,'paint2',.010,.006,22,5,.0018,tuple(R2))[0][0],'paint2','body',lod=2); A_([(tube([(s*.032,R0+.352*math.cos(rad(-a)),ZR+.352*math.sin(rad(-a))),(s*.070,R0+.006,ZR-.004)],.0028,5),'steel') for s in(1,-1) for a in(50,98)],lod=0); A_([(rbox(.080,.045,.006,.002,1,(0,.480,ZR-.336)).tr(0,0,0),'lens_red')],lod=1)
    # ---- front cart: steers as one body
    F='fork'; v.node(F,PV); y0=.485; Xb,Z0,Z1=.375,.06,1.00; pf=[cyl((0,.440,.02),(0,.452,.02),.034,16),cyl((0,.602,.02),(0,.614,.02),.034,16)]
    for x in(-.33,0,.33): pf.append(rbox(.032,.032,Z1-Z0+.04,.004,1,(x,y0-.034,(Z0+Z1)/2)))
    for z in(Z0,.40,.70,Z1): pf.append(rbox(.76,.032,.032,.004,1,(0,y0-.034,z)))
    pf+= [tube(fillet_path([(s*.38,y0-.03,ZF+.30),(s*.40,.395,ZF+.10),(s*.40,R0,ZF),(s*.40,.395,ZF-.10),(s*.38,y0-.03,ZF-.30)],.05,3),.012,8) for s in(1,-1)]+[tube(fillet_path([(s*.385,y0-.03,ZF+.10),(s*(XW+.055),y0-.02,ZF+.06),(s*(XW+.055),R0+.02,ZF),(s*(XW+.055),y0-.02,ZF-.06),(s*.385,y0-.03,ZF-.10)],.04,3),.010,8) for s in(1,-1)]+[cyl((-(XW+.065),R0,ZF),(XW+.065,R0,ZF),.011,10),rbox(.05,.14,.05,.006,1,(0,.52,.055)),tube([(-.03,.46,.06),(-.03,.46,.03)],.012,6)]; v.add(merge(pf),'paint2',F,lod=2)
    for s,k in((1,'l'),(-1,'r')): n='wheel_f'+k; c=(s*XW,R0,ZF); v.node(n,c,F,steer=False,drive=False,r=R0,w=.052); W_(wheel_wire(R0,.052,RR0,.034,36,.034,.070,n=44,sr=.0014),c,n); v.add(fender(R0+.018,.066,58,-58,'paint2',.010,.006,16,5,.0018,c)[0][0],'paint2',F,lod=2)
    # box: painted plywood with chicha lettering, open top with shelf
    H1=.400; t=.016; yb=y0; box=[]
    for s in(1,-1): box.append(rbox_div(t,H1,Z1-Z0,.003,1,(1,3,5),(s*(Xb-t/2),yb+H1/2,(Z0+Z1)/2)))
    for z in(Z0+t/2,Z1-t/2): box.append(rbox_div(2*Xb-2*t,H1,t,.003,1,(5,3,1),(0,yb+H1/2,z)))
    v.add(merge(box),'paint',F,lod=3,face=True); A_([(flat((-Xb+t,yb+.012,Z0+t),(2*Xb-2*t,0,0),(0,0,Z1-Z0-2*t),5,6,(0,1,0)).box_uv(1.3),'wood'),(rbox(2*Xb+.03,.020,Z1-Z0+.03,.004,1,(0,yb-.004,(Z0+Z1)/2)).box_uv(),'wood')],F,lod=1)
    for s in(1,-1):
        for z in(Z0+.004,Z1-.004): A_([(rbox(.028,H1+.012,.028,.003,1,(s*(Xb-.010),yb+H1/2,z)),'alu')],F,lod=1)
        A_([(rbox(.030,.018,Z1-Z0,.004,1,(s*(Xb-.006),yb+H1+.004,(Z0+Z1)/2)).box_uv(),'wood')],F,lod=1)
    A_([(rbox(2*Xb-.03,.018,.030,.004,1,(0,yb+H1+.004,z)).box_uv(),'wood') for z in(Z0+.006,Z1-.006)],F,lod=1); A_([(rbox(.72,.018,.30,.003,1,(0,yb+H1+.018,Z0+.165)).box_uv(),'wood')],F,lod=1)   # serving board
    yt=yb+H1
    # push / steer bar
    HB='handlebar'; v.node(HB,(0,.90,.02),F); A_([(tube(fillet_path([(-.36,.70,.055),(-.36,.955,.02),(-.36,.985,-.16),(.36,.985,-.16),(.36,.955,.02),(.36,.70,.055)][0:6],.06,4),.0135,10),'chrome')],HB,lod=2)
    for s in(1,-1): A_(grip((s*.20,.985,-.16),(s,0,0),.125,.0185),HB,lod=1)
    A_([(lathe([(.026,0),(.025,.011),(.018,.020),(0,.024)],18,'y').tr(.10,.998,-.16),'chrome')],HB,lod=1); A_(lever((-.17,.985,-.185),(-.31,.975,-.225)),HB,lod=0)
    # umbrella
    UM='umbrella'; pu=np.array([.300,yt,.86]); v.node(UM,pu,F); top_=np.array([.16,2.16,.60]); dU=unit(top_-pu); A_([(cyl(pu-dU*.30,top_+dU*.03,.0135,12),'alu'),(cyl(pu-dU*.02,pu+dU*.05,.022,12,.003,1),'plastic_black')],UM,lod=2); n8=8; Ru=.98; rows=9; MU=frame(top_,dU,(0,0,1))
    for i in range(n8):
        a0,a1=i/n8*2*np.pi,(i+1)/n8*2*np.pi; G=[]
        for q in np.linspace(0,1,rows):
            r=Ru*q; z=-.34*q**2.15*1.0+.02; row=[]
            for w in np.linspace(0,1,5): a=a0+(a1-a0)*w; sag=.035*math.sin(math.pi*w)*q**1.5; k=1-.075*math.sin(math.pi*w)*q; row.append((math.cos(a)*r*k,math.sin(a)*r*k,z-sag))
            G.append(row)
        g=grid(np.array(G),smooth=70); g=g if g.N[:,2].mean()>0 else g.flip(); fl=[]
        for w in np.linspace(0,1,5): a=a0+(a1-a0)*w; k=1-.075*math.sin(math.pi*w); p=np.array([math.cos(a)*Ru*k,math.sin(a)*Ru*k,-.32-.035*math.sin(math.pi*w)]); fl.append([p,p+np.array([math.cos(a)*.012,math.sin(a)*.012,-.085-.02*math.cos(w*4*np.pi)])])
        f2=grid(np.array(fl),smooth=60); f2=sgnflip(f2,(0,0,-.35),(1,1,0)); mt='canvas_a' if i%2 else 'canvas_b'
        for m in(g,f2): v.add(m.box_uv().xf(MU),mt,UM,lod=3); v.add(Mesh(m.V-m.N*.0015,m.F,m.N,m.UV).flip().box_uv().xf(MU),mt,UM,lod=2)
        rb_=np.array([[math.cos(a0)*Ru*q*.99,math.sin(a0)*Ru*q*.99,-.34*q**2.15+.02-.008] for q in np.linspace(.02,1,8)]); A_([(tube(rb_,.0032,4).xf(MU),'steel'),(tube([rb_[4],np.array([0,0,-.42])],.0026,4).xf(MU),'steel')],UM,lod=1)
    A_([(lathe([(0,.075),(.010,.06),(.014,.03),(.030,.012),(.034,.0)],14).xf(MU),'canvas_a'),(cyl(np.array([0,0,-.44]),np.array([0,0,-.39]),.026,14,.003,1).xf(MU),'plastic_white')],UM,lod=1)
    # sign on two posts above the front
    v.node('sign',(0,yt+.2,Z1),F); A_([(cyl((s*.30,yt-.1,Z1+.012),(s*.30,yt+.375,Z1+.012),.009,8),'steel') for s in(1,-1)],'sign',lod=1); sb=rbox_div(.68,.27,.014,.003,1,(4,2,1),(0,yt+.245,Z1+.014)); v.add(sb,'paint','sign',lod=3,face=True)
    # ---- goods: big pot wrapped in cloth, tamales, thermos, sauces, horn speaker, crate, bags, stool
    pot=np.array([.13,yb+.02,.64]); q=lathe([(0,.0),(.150,.0),(.170,.012),(.176,.05),(.176,.36),(.184,.372),(.184,.380),(.172,.382)],34,'y',smooth=40); q=outw(q) if 0 else sgnflip(q,(0,.19,0),(1,.2,1)); A_([(q.tr(*pot),'alu'),(sgnflip(lathe([(.180,.384),(.176,.396),(.120,.418),(.030,.426),(.026,.440),(.030,.452),(0,.456)],30,'y',smooth=40),(0,.35,0)).tr(*pot),'alu')]+[(tube(fillet_path([(s*.176,.30,-.05),(s*.215,.31,-.05),(s*.215,.31,.05),(s*.176,.30,.05)],.018,3),.0055,7).tr(*pot),'alu') for s in(1,-1)],F,lod=2)
    a=np.arange(40)/40*2*np.pi; G=[[(math.cos(b)*(r+.008*math.sin(9*b+h*30)*k),y,math.sin(b)*(r+.008*math.sin(9*b+h*30)*k)) for b in a] for h,(y,r,k) in enumerate(((.415,.188,.2),(.385,.196,.6),(.32,.196,1),(.24,.200,1.4),(.19,.206,1.8)))]; g=grid(np.array(G),False,True,smooth=60); g=sgnflip(g,(0,.3,0),(1,0,1)); A_([(thicken(g,.003).box_uv().tr(*pot),'cloth_check')],F,lod=1)
    rng=np.random.default_rng(11); T_,ST=[],[]
    for i in range(17):
        lay=0 if i<8 else 1 if i<14 else 2; n=(8,6,3)[lay]; j=i-(0,8,14)[lay]; x=-.215+((j%4)-1.5)*.070 if lay<1 else -.215+((j%3)-1)*.072; z=.22+(j//4)*.115+lay*.01 if lay<1 else .245+(j//3)*.10; y=yt+.042+lay*.044; m=rbox_div(.062,.046,.105,.018,3,(1,1,2)); ph=rng.random(3)*6; m=deform(m,lambda V,N: V*(1+.06*np.sin(V[:,[2]]*70+ph[0])),60); M=at(x,y,z,ry=float(rng.normal(0,9)),rz=float(rng.normal(0,4))); T_.append(m.xf(M)); ST+= [torus(.0345,.0011,14,3).scale(1.0,.80,1).tr(0,0,dz).xf(M) for dz in(-.024,.024)]
    A_([(merge(T_),'tamal')],F,lod=1); A_([(merge(ST),'webbing')],F,lod=0); A_([(outw(lathe([(0,0),(.165,0),(.185,.028),(.190,.034),(.180,.032),(.160,.006),(0,.006)],30,'y',smooth=40)).scale(.92,1,.78).tr(-.215,yt+.030,.275),'plastic_white')],F,lod=1)
    A_([(outw(lathe([(0,0),(.056,0),(.060,.01),(.060,.22),(.050,.245),(.040,.25)],22,'y')).tr(.255,yt+.028,.16),'plastic_red'),(outw(lathe([(.044,.245),(.046,.30),(.040,.315),(0,.316)],20,'y')).tr(.255,yt+.028,.16),'plastic_white'),(tube(fillet_path([(.055,.06,0),(.095,.07,0),(.095,.19,0),(.055,.20,0)],.02,3),.007,7).tr(.255,yt+.028,.16),'plastic_white')],F,lod=1)
    for x,mt in((.060,'plastic_red'),(.105,'plastic_yellow')): A_([(outw(lathe([(0,0),(.022,0),(.023,.09),(.012,.115),(.006,.150),(0,.150)],14,'y')).tr(x,yt+.028,.155),mt)],F,lod=0)
    hp=np.array([-.30,yt+.30,.90]); A_([(cyl((-.30,yt-.05,.90),(-.30,yt+.27,.90),.008,8),'steel')],F,lod=1); hn=lathe([(.020,-.085),(.024,-.05),(.040,-.01),(.075,.055),(.105,.090),(.110,.093),(.100,.090),(.070,.052),(.035,-.012),(.016,-.045),(0,-.045)],24,smooth=45); A_([(hn.xf(frame(hp,(-.35,.05,1.))),'plastic_light'),(cyl((0,0,-.125),(0,0,-.080),.040,16,.006,1).xf(frame(hp,(-.35,.05,1.))),'plastic_grey')],F,lod=1); A_(cable([tuple(hp+np.array([.02,-.02,-.12])),(-.27,yt+.05,.80),(-.20,yb+.1,.80)],.003),F,lod=0)
    A_([(rbox(.24,.24,.20,.008,1,(-.21,yb+.145,.82)),'plastic_blue'),(rbox(.20,.19,.12,.006,1,(-.22,yb+.12,.46)),'under')],F,lod=1)   # cooler, 12 V battery box
    # thin shopping bag hanging on the edge of the board: pinched neck, folds running down from it
    th=np.arange(30)/30*2*np.pi; bg=[]
    for h,rx,rz,fo in((.000,.006,.010,.0),(.004,.020,.034,.05),(.016,.032,.050,.06),(.045,.037,.056,.07),(.085,.035,.055,.10),(.120,.028,.046,.17),(.148,.019,.033,.26),(.168,.011,.020,.34),(.182,.009,.015,.30),(.196,.014,.024,.38)): w=1+fo*(np.sin(6*th+1+h*9)*.6+np.sin(11*th+h*31)*.4); bg.append(np.stack([np.cos(th)*rx*w,np.full(30,h)+.004*fo*np.sin(5*th),np.sin(th)*rz*w],1))
    bg=grid(np.array(bg),False,True,smooth=70); bg=sgnflip(bg,(0,.09,0),(1,0,1)); bx,bz=-(Xb+.040),Z0+.070; A_([(bg.tr(bx,yt-.235,bz),'plastic_white'),(tube([(bx,yt-.050,bz-.012),(bx+.010,yt+.004,bz-.004),(bx+.036,yt+.008,bz)],.0026,5),'plastic_white'),(tube([(bx,yt-.050,bz+.012),(bx+.010,yt+.004,bz+.006),(bx+.036,yt+.008,bz+.004)],.0026,5),'plastic_white')],F,lod=1)
    # folding stool strapped to the rear frame side
    A_([(rbox(.02,.24,.26,.006,1,(-.095,.56,-.45)),'plastic_blue')]+[(tube([(-.11,.44,-.45+s*.11),(-.11,.22+.05,-.45+s*.05)],.008,6),'steel') for s in(1,-1)],lod=0) if 0 else None
    A_([(tube(fillet_path([(.10,.36,-.30),(.13,.12,-.33),(.13,.10,-.33)],.01,2),.009,7),'steel')],lod=0) if 0 else None
    # LOD3
    for nd,c_ in(('wheel_fl',(XW,R0,ZF)),('wheel_fr',(-XW,R0,ZF)),('wheel_r',R2)): bike_low(v,nd,c_,R0,.052,12)
    v.add_low(lv.uv(rbox(2*Xb,H1,Z1-Z0,0,0,(0,yb+H1/2,(Z0+Z1)/2))),'paint',F); v.add_low(lv.uv(rbox(.68,.27,.014,0,0,(0,yt+.245,Z1+.014))),'paint',F); v.add_low(cyl(pot+np.array([0,.1,0]),pot+np.array([0,.43,0]),.18,8),'alu',F); cn=lathe([(0,.02),(.6,-.10),(.98,-.40)],8); [v.add_low((cn if s>0 else cn.flip()).xf(MU),'canvas_a',F) for s in(1,-1)]; v.add_low(cyl(pu,top_,.018,4),'alu',F)
    for p,q,r in(((0,.52,.0),bb,.025),(bb,seat,.022),(bb,R2,.02),(st,R2,.016),((0,.56,0),st,.02)): v.add_low(cyl(p,q,r,4,caps=False),'paint2','body')
    v.add_low(rbox(.18,.05,.27,0,0,tuple(seat+np.array([0,.05,-.02]))),'leather','body')
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); v.info.update(seat=seat,bb=bb); return v
def liv_cargo(v,k):
    lv=v.lv.begin(); Y=hexc('#ffd21f'); R=hexc('#d6202a'); B=hexc('#0d3b66'); G=hexc('#1b7f4b'); W1=(1,1,1); base={'a':Y,'b':hexc('#1fa3a3')}[k]; ink={'a':R,'b':Y}[k]
    for F in lv.sides():
        with F:
            F.rect(0,.45,1.05,.93,base); F.rect(.075,.50,.985,.873,ink,stroke=.010,r=.02); c=.53; F.text('TAMALES',c,.655,.120,'Shrikhand-Regular',ink,outline=B,ow=.008,sx=min(1,.78/F.width('TAMALES',.120,'Shrikhand-Regular'))); F.text('Don Hilario',c,.560,.060,'Lobster-Regular',B if k=='a' else W1); F.text('calientitos',c+.20*F.sgn,.812,.034,'Lobster-Regular',B if k=='a' else W1); F.poly(star(c-.30*F.sgn,.828,.026,8,.5),ink)
    with lv.face('f') as F:
        F.rect(-.5,.45,.5,.90,base); F.text('TAMALES',0,.665,.105,'Shrikhand-Regular',ink,outline=B,ow=.007,sx=min(1,.60/F.width('TAMALES',.105,'Shrikhand-Regular'))); F.text('Chancho  ·  Pollo  ·  Verdes',0,.580,.036,'BarlowCondensed-Bold',B if k=='a' else W1); F.rect(-.355,.50,.355,.865,ink,stroke=.009,r=.02)
        F.rect(-.5,.95,.5,1.35,ink if k=='a' else Y); F.rect(-.328,1.003,.328,1.257,Y if k=='a' else R,stroke=.008,r=.012); F.text('¡TAMALES!',0,1.105,.098,'Shrikhand-Regular',Y if k=='a' else R,outline=B,ow=.007,sx=min(1,.57/F.width('¡TAMALES!',.098,'Shrikhand-Regular'))); F.text('de chancho S/ 4   ·   de pollo S/ 3.50',0,1.040,.027,'BarlowCondensed-Bold',W1 if k=='a' else B)
    with lv.face('b') as F: F.rect(-.5,.45,.5,.93,base); F.text('Dios es mi copiloto',0,.66,.050,'Pacifico-Regular',B); F.rect(-.5,.95,.5,1.35,ink if k=='a' else Y); F.text('GRACIAS CASERITO',0,1.10,.055,'BarlowCondensed-Bold',Y if k=='a' else R)
    return lv.finish(f'bicycle_cargo_{k}',dirt=.75,wear=.45,chips=.8,wheels=[],seed=160+ord(k),film=.09,paint_rough=.50,decal_rough=.55)
def meta_cargo(v):
    s=v.info['seat']; info.record(v,'Avispa','Triciclo Tamalero','bicycle',78,R0,.052,(0,.55,.12),role='tamalero',name='Triciclo tamalero',seats=[((0,float(s[1])+.085,float(s[2])-.03),0,'','driver')],hulls=[info.hbox((-.39,.42,.03),(.39,.92,1.03)),info.hbox((-.50,.01,.18),(.50,.68,.86)),info.hbox((-.05,.02,-1.26),(.05,.74,-.55)),info.hull(np.array([[x,y,z] for x in(-.06,.06) for y,z in((.30,-.45),(.96,-.70),(.60,.02),(.45,.02))]))],drive='rwd',brake=160,steer=48,susp=(.0,6,.5),grip=.80,cd=1.1,area=1.2,top=5.0,paints=[('unico',(.6,.5,.2),100)],liveries=[('amarillo','bicycle_cargo_a',65),('turquesa','bicycle_cargo_b',35)],sound=dict(type='bicycle',freewheel=True,horn='tamales'),spawn=.25,price=1900,tank=0,crumple=[],joints={'fork':('steer',(0,1,0),(-48,48)),'crank':('spin',(1,0,0),(0,360),dict(ratio=2.0)),'pedal_l':('spin',(1,0,0),(0,360),dict(counter='crank')),'pedal_r':('spin',(1,0,0),(0,360),dict(counter='crank'))},extra=dict(human=dict(power=150,sprint=330,force=230),leanMax=0,humanPowerW=220,crankLength=.17,steersFrontBody=True,rider=dict(grips=[[.26,.99,-.16],[-.26,.99,-.16]],pegs=[],crank=dict(centre=[round(float(x),3) for x in v.info['bb']],radius=.17,halfWidth=.131)),vendor=dict(stand=[.62,0,.25],yaw=-90)))
if __name__=='__main__':
    ids=sys.argv[1:] or ['bicycle','bicycle_cargo']
    if 'bicycle' in ids: v=build_bicycle(); v.export(maxd=(8,22,65)); [liv_bicycle(v,k) for k in 'ab']; meta_bicycle(v)
    if 'bicycle_cargo' in ids: v=build_cargo(); v.export(maxd=(10,28,80)); [liv_cargo(v,k) for k in 'ab']; meta_cargo(v)
