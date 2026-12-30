"""bus_costanero - Andamio "Costanero" 12 m low-entry city bus (original design)"""
import sys,time; from vk.cab import *; from vk.livery import *
FZ,RZ=2.975,-2.975; TR,TW,RR=.478,.275,.2857; XW=1.085; AR_=.545; FL,FR=.37,.79
Wy=bs([(.05,1.10),(.18,1.205),(.32,1.252),(.55,1.268),(1.0,1.275),(1.4,1.275),(1.9,1.264),(2.4,1.243),(2.75,1.210),(3.0,1.165),(3.3,1.10)])
Wz=bs([(-6.6,-.05),(-6.25,-.028),(-5.6,0),(0,0),(4.4,0),(5.0,-.012),(5.4,-.035),(5.8,-.075)])
def W(y,z):
    w=Wy(y)+Wz(z)
    for cz in(FZ,RZ): d=np.hypot(z-cz,y-TR); w=w+.010*smoother(AR_+.075,AR_+.03,d)*smoother(TR+AR_+.18,TR+AR_*.3,y)
    return w
Hz=bs([(-6.6,2.98),(-6.2,3.035),(-5.6,3.085),(-4.0,3.10),(4.2,3.10),(4.8,3.075),(5.2,2.995),(5.6,2.86)]); H=lambda x,z: Hz(z)-.075*(np.abs(x)/1.12)**2.8
Fy=bs([(.05,5.45),(.20,5.575),(.34,5.645),(.55,5.690),(.80,5.698),(.985,5.690),(1.03,5.668,2),(1.12,5.650),(1.6,5.575),(2.2,5.445),(2.55,5.340),(2.85,5.200),(3.0,5.09),(3.3,4.85)]); Ff=lambda x,y: Fy(y)-.33*(np.abs(x)/1.17)**2.9
Ry=bs([(.05,-6.12),(.24,-6.235),(.40,-6.285),(.60,-6.300),(1.0,-6.300),(1.5,-6.292),(2.1,-6.270),(2.6,-6.232),(3.0,-6.155),(3.3,-6.05)]); Fr=lambda x,y: Ry(y)+.07*(np.abs(x)/1.17)**3.2
f=Body(W,H,Ff,Fr,rs=.15,rt=.15,rf=.33,rr=.16,p=2.4)
YS,YT=1.36,2.50; LP=[(2.62,4.02),(1.17,2.56),(-.28,1.11),(-1.73,-.34),(-3.30,-1.79),(-4.95,-3.36)]; RP=[(2.62,4.10),(.84,2.56),(-1.73,-.84),(-3.30,-1.79),(-4.95,-3.36)]; D1=(4.24,4.80,5.36); D2=(-.66,0,.66)
def build():
    t0=time.time(); K=Kit('bus_costanero',f,(-1.27,-.2,-6.30),(1.27,3.10,5.69),R=.34,zf=lambda y:Ff(0*y,y),zr=lambda y:Fr(0*y,y)); S,v=K.S,K.v; X,Z=pillar(f,np.linspace(1.2,2.8,8),nx=.45); lv=K.livery((-1.30,.27,-6.33),(1.30,3.12,5.72),size=(2048,2048),rows=(280,80))
    K.cut('sill',lambda P,N:.30-P[:,1],None,kind='edge',r_in=0,r_out=.004)
    for n,z in(('f',FZ),('r',RZ)): K.cut('arch_'+n,scirc(z,TR,AR_),both_sides(),kind='edge',r_in=0,r_out=.006)
    def scr(name,y0,y1,r0,r1,frit,m=7): yy=np.linspace(y0,y1,m); K.window(name,Shape(rpoly([(-X(yy[0]),yy[0],r0)]+[(X(y),y,r0 if i==0 else r1 if i==m-1 else .6) for i,y in enumerate(yy)]+[(-X(y),y,r1 if i==0 else .6) for i,y in enumerate(yy[:0:-1])])),front(4.2),frit=frit)
    scr('ws',1.16,2.500,.10,.05,.045); scr('dw',2.535,2.865,.04,.10,.03,4)
    K.cut('band_l',srect(LP[-1][0]-.05,YS-.04,5.06,YT+.04,.10),side(1),gap=.004); K.cut('band_r',srect(RP[-1][0]-.05,YS-.04,D2[0]-.10,YT+.04,.10),side(-1),gap=.004); K.cut('band_r2',srect(D2[2]+.10,YS-.04,D1[0]-.10,YT+.04,.10),side(-1),gap=.004); K.pn=[]
    for s,k,P in((1,'l',LP),(-1,'r',RP)):
        for i,(a,b) in enumerate(P): n=f'pw_{k}{i}'; K.window(n,srect(a,YS,b,YT,.07),side(s),.035,body=False,gap=.004); K.pn.append((s,k,i,n))
    K.window('drv',srect(4.09,1.20,4.99,YT,.09),side(1),.035,body=False,gap=.004); K.cut('drv_low',srect(4.045,1.155,5.035,1.40,.09),side(1),gap=.004) if 0 else None
    # doors: two leaves each, hinged at the outer edges
    for nm,D in(('door_fr',D1),('door_rr',D2)):
        for j,(a,b) in enumerate(((D[1]+.004,D[2]),(D[0],D[1]-.004))): n=nm+('_2' if j else ''); K.door_cuts(n,-1,SH((a,.335,.03),(b,.335,.03),(b,2.52,.05),(a,2.52,.05)),SH((a+.050,.52,.05),(b-.050,.52,.05),(b-.050,2.40,.06),(a+.050,2.40,.06)),frit=.02,inset=.014,winset=.010,gap=.008)
    # nose and tail
    hl=SH((.600,.665,.04),(.625,.850,.05),(.870,.925,.08),(1.115,.905,.07),(1.130,.720,.06),(1.0,.655,.05)); K.cut('hl_l',hl,front(4.2),r=.002); K.cut('hl_r',hl.mirror(),front(4.2),r=.002); K.cut('mask',SH((-.93,.965,.05),(.93,.965,.05),(.97,1.128,.04),(-.97,1.128,.04)),front(4.2),gap=.003,r=.002); K.cut('bumper_f',lambda P,N:np.minimum(.560-P[:,1],P[:,2]-np.where(P[:,0]>0,FZ+.60,D1[2]+.030)),None,gap=.005); lo=SH((-.60,.36,.03),(.60,.36,.03),(.57,.49,.03),(-.57,.49,.03)); K.cut('intake',lo,front(4.2),kind='edge',r_in=0,r_out=.006); fo=SH((.78,.375,.03),(.99,.39,.03),(.98,.49,.03),(.76,.49,.03)); K.cut('fog_l',fo,front(4.2),kind='edge',r_in=0,r_out=.005); K.cut('fog_r',fo.mirror(),front(4.2),kind='edge',r_in=0,r_out=.005)
    K.window('rw',SH((-.90,1.72,.09),(.90,1.72,.09),(.86,2.56,.11),(-.86,2.56,.11)),rear(-5),.05); K.cut('eng',SH((-.90,.62,.05),(.90,.62,.05),(.90,1.60,.06),(-.90,1.60,.06)),rear(-5),gap=.006,r=.004); grl=SH((-.70,.755,.03),(.70,.755,.03),(.70,1.115,.03),(-.70,1.115,.03)); K.cut('grl',grl,rear(-5),False,kind='edge',r_in=0,r_out=.005); K.cut('bumper_r',lambda P,N:np.minimum(.545-P[:,1],(RZ-1.6)-P[:,2]),None,gap=.005)
    tl=SH((.045,.70,.03),(.210,.70,.03),(.210,1.62,.03),(.045,1.62,.03)); [K.cut('tl_'+k,tl if s>0 else tl.mirror(),wrap(-6.10,.17,-1,xc=1.02*s),r=.002) for s,k in((1,'l'),(-1,'r'))]
    K.sk=[]
    for s,k,zz in((1,'l',[(-6.02,-4.85),(-4.80,-3.62),(-1.75,-.55),(-.50,.70),(.75,1.95),(4.10,5.0)]),(-1,'r',[(-5.75,-4.65),(-4.60,-3.62),(-2.15,-.80),(.80,2.15)])):
        for i,(a,b) in enumerate(zz): K.sk.append(K.cut(f'sk_{k}{i}',srect(a,.335,b,.90 if a>-3.6 else 1.16,.03),side(s),gap=.004,r=.002))
    S.cut('floorline',lambda P,N:P[:,1]-.40,None,kind='mark'); S.cut('ceil',lambda P,N:P[:,1]-2.60,None,kind='mark')
    print('cuts',len(S.F),round(time.time()-t0,1),flush=True); o=K.out
    K.panel([],'body','paint',o,depth={'sill':.03,'arch_f':.035,'arch_r':.035,**{q:.075 for q in('door_fr','door_fr_2','door_rr','door_rr_2')},'*':.016}); K.seal(['ws','dw','rw','hl_l','hl_r','mask','eng','band_l','band_r','band_r2']+K.sk); K.seal(['door_fr','door_fr_2','door_rr','door_rr_2'],depth=.030,wi=.016,wo=.012)
    for b in('band_l','band_r','band_r2'): K.panel([b],'body','plastic_gloss',[q[3] for q in K.pn if ('band_'+q[1])==b or (b=='band_r2' and q[1]=='r')]+(['drv'] if b=='band_l' else []),depth=.008,offset=-.001,where=(lambda P,N:P[:,2]>.5) if b=='band_r2' else (lambda P,N:P[:,2]<-.5) if b=='band_r' else None)
    for (s,k,i,n) in K.pn: g=f'glass_r{k}'+(f'_{i+1}' if i else ''); v.node(g,S.take([n],[],rim=False).V.mean(0)); K.glaze(n,g)
    v.node('glass_fl',(1.2,1.9,4.5)); K.glaze("drv","glass_fl"); K.panel(['mask'],'body','plastic_gloss',depth=.01); [K.panel([q],'body','paint',depth=.012) for q in K.sk]; K.panel(['eng'],'boot' if 0 else 'tailgate','paint',['grl'],depth={'grl':.035,'*':.02}); v.nodes['tailgate']['p']=np.array([0,1.60,-6.29])
    for (s,k,i,n) in K.pn:
        a,b=(LP if s>0 else RP)[i]; zz=np.linspace(a+.035,b-.035,5); P,N=K.on_side(s,np.full(5,2.17),zz); v.add(sweep(P-N*.001,rect(-.012,-.003,.012,.005,.002,1),up=(1,0,0)),'plastic_gloss','body',lod=1)
    zz=np.linspace(4.12,4.96,4); P,N=K.on_side(1,np.linspace(1.24,2.46,4),np.full(4,4.55)); v.add(sweep(P-N*.001,rect(-.012,-.003,.012,.005,.002,1),up=(0,0,1)),'plastic_gloss','body',lod=1)
    for nm,D in(('door_fr',D1),('door_rr',D2)):
        for j,z in enumerate((D[2],D[0])):
            n=nm+('_2' if j else ''); P,N=K.on_side(-1,1.2,z); v.node(n,P[0]); K.door_build(n,-1,P[0],card=.040); K.seal(n+'_w',node=n); zm=D[1]+(.05 if j==0 else -.05); rail(v,[(-1.21,.85,zm),(-1.15,.88,zm),(-1.13,1.70,zm),(-1.18,1.74,zm)],.014,'plastic_yellow',n)
            zc=D[1]+(-.003 if j else .003); yy=np.linspace(.36,2.49,6); P,N=K.on_side(-1,yy,np.full(6,zc+(.010 if j==0 else -.010))); v.add(sweep(P+N*.002,rect(-.012,-.010,.012,.006,.004,1),up=(0,0,1)),'rubber',n,lod=1)
    v.node('glass_windshield',(0,1.8,5.5)); K.glaze('ws','glass_windshield','glass'); v.node('glass_sign',(0,2.7,5.3)); K.glaze('dw','glass_sign','glass'); v.node('glass_rear',(0,2.1,-6.27)); K.glaze('rw','glass_rear')
    Fq=lambda x,y: -Fr(x,y); pieces(v,[(m.rot('y',180),t) for m,t in slats(grl,np.linspace(.785,1.085,9),Fq,.034,.007,.004,tilt=-38)],'tailgate',lod=1); v.add(backplate(-.74,.74,.72,1.15,Fq,.075).rot('y',180),'under','tailgate',lod=2)
    # destination displays
    zs=float(Ff(0,2.70)); v.node('sign_route',(0,2.70,zs-.12)); M=at(0,2.70,zs-.10,rx=-24); v.add(rbox(1.86,.27,.06,.01,1,(0,0,-.035)).xf(M),'plastic_black','sign_route',lod=2); v.add(screen_quad(1.76,.22,'route').xf(M),'screen','sign_route',lod=2); P,N=K.on_side(-1,2.34,3.80); v.add(rbox(.62,.20,.04,.008,1).xf(frame(P[0]-N[0]*.075,N[0])),'plastic_black','sign_route',lod=1); v.add(screen_quad(.56,.07,'route').xf(frame(P[0]-N[0]*.052,N[0])),'screen','sign_route',lod=1); M=at(0,2.40,float(Fr(0,2.4))+.075,ry=180); v.add(rbox(.74,.15,.04,.008,1).xf(M),'plastic_black','sign_route',lod=1); v.add(screen_quad(.68,.085,'route4').tr(0,0,.022).xf(M),'screen','sign_route',lod=1)
    # bumpers
    v.node('bumper_f',(0,.4,5.6)); K.panel(['bumper_f'],'bumper_f','plastic_black',['intake','fog_l','fog_r','arch_f','sill']+K.sk,depth={'*':.02,'sill':.05},ang=.08); v.node('bumper_r',(0,.4,-6.2)); K.panel(['bumper_r'],'bumper_r','plastic_black',['arch_r','sill','eng']+K.sk,depth={'*':.03,'sill':.05},ang=.08)
    pieces(v,slats(lo,np.linspace(.385,.465,3),Ff,.028,.012,.022),'bumper_f',lod=1); v.add(backplate(-.64,.64,.33,.51,Ff,.075),'under','bumper_f',lod=2)
    P,N=K.on_front(0,1.047); pieces(v,xfp(andamio_badge(.125),frame(P[0]+N[0]*.002,N[0])),'body',lod=2); 
    for x,t in((-.42,'ANDAMIO'),(.42,'COSTANERO')): P,N=K.on_front(x,1.030); pieces(v,drape(xfp([(letters(t,'BarlowCondensed-SemiBold',.042,track=.010),'chrome')],frame(P[0],N[0])),P[0],N[0],Ff),'body',lod=0)
    pieces(v,xfp(plate(),frame((0,.625,float(Ff(0.,.625))+.001),(0,0,1))),'body',lod=2); pieces(v,xfp(plate(),at(.0,.47,float(Fr(0,.47))-.002,ry=180)),'bumper_r',lod=2)
    for s,k in((1,'l'),(-1,'r')):
        L=S.take(['fog_'+k],[],rim=False); pieces(v,bowl(L,.05,.0,.93,(0,0,-1),'plastic_black'),'bumper_f',lod=1); pieces(v,xfp([(lathe([(0,.004),(.030,.003),(.040,-.001),(.043,-.006)],20),'lens_clear')]+reflector((0,0,-.004),.040,.03,(0,0,1),n=20),at(s*.875,.436,float(Ff(.875,.436))-.026)),'light_fog_'+k,lod=1)
        n='light_head_'+k; K.lamp('hl_'+k,n,depth=.10); z=lambda x,y: float(Ff(abs(x),y)); pieces(v,projector((s*.705,.775,z(.705,.775)-.045),.046)+projector((s*.840,.790,z(.84,.79)-.052),.046)+reflector((s*.985,.790,z(.985,.79)-.070),.055,.05,n=20),n,lod=1)
        pa=np.array([[s*x,.872+.10*(x-.66),z(x,.88)-.034] for x in np.linspace(.66,1.06,10)]); pieces(v,led_strip(pa,.012,.007),n,lod=1); pa=np.array([[s*x,.700+.02*(x-.66),z(x,.70)-.036] for x in np.linspace(.66,1.06,10)]); pieces(v,led_strip(pa,.012,.006,'em_ind'),'light_ind_f'+k,lod=1); v.nodes['light_ind_f'+k]['p']=pa.mean(0)
        # rear cluster: stacked round LED lamps in a black carrier behind one clear lens
        n='light_tail_'+k; T='tl_'+k; L=S.take([T],[],rim=False); v.node(n,L.V.mean(0)); d=np.array((-s*.60,0,.80)); v.add(S.take([T],[],depth=.005),'lens_clear',n); pieces(v,bowl(L,.050,.003,.96,d,'plastic_gloss'),n,lod=1); cc=L.V.mean(0)
        for y,em,lens,node in((1.50,'em_tail','lens_red',n),(1.33,'em_brake','lens_red','light_brake'),(1.16,'em_ind','lens_amber','light_ind_r'+k),(.99,'em_rev','lens_clear','light_reverse'),(.82,'em_tail','lens_red',n)):
            c=np.array([cc[0],y,cc[2]])+d*.030; M=frame(c,(-d[0],0,-d[2])); v.node(node,(0,y,-6.28) if node in('light_brake','light_reverse') else c); v.add(lathe([(0,.004),(.052,.003),(.058,-.004)],20).xf(M),em,node,lod=2); v.add(lathe([(.058,.0),(.066,.008),(.072,.0),(.072,-.02)],20).xf(M),'chrome',n,lod=0)
        for zz,mt,em in((5.02,'lens_amber','em_ind'),(-6.02,'lens_red','em_tail')): y=float(surf_y(f,np.array([.86]),np.array([zz]))[0]); v.node('light_marker',(0,3.0,0)); pieces(v,[(ellipsoid(.030,.022,.055,10,6,(s*.86,y+.004,zz)),mt),(rbox(.03,.010,.05,.003,1,(s*.86,y+.010,zz)),em)],'light_marker',lod=1)
        for zz in(-5.2,-2.0,.30 if s>0 else 1.3,2.25): P,N=K.on_side(s,.93 if zz>-4 else 1.20,zz); pieces(v,xfp([(rbox(.10,.035,.012,.004,1),'lens_amber'),(rbox(.08,.02,.016,.002,1),'em_ind')],frame(P[0],N[0])),'light_marker',lod=0)
        P,N=K.on_front(s*1.02,2.62); p=P[0]*np.array([s,1,1]); v.node('mirror_'+k,P[0]); arm=fillet_path([p+np.array([-.03,0,-.04]),p+np.array([.02,.05,.24]),p+np.array([.17,.02,.33]),p+np.array([.19,-.26,.30])],.07,5); mm=[(tube(arm,.017,8),'plastic_black')]+[(m.tr(*(p+np.array([.19-.10-.11,-.66,.30]))),t) for m,t in mirror_van(h=.44,w=.22,d=.10,arm=.10)[:4]]; pieces(v,mm,'mirror_'+k,mirror=s<0,lod=2)
    # roof: air conditioning, hatches
    y=float(surf_y(f,np.array([0]),np.array([-1.0]))[0]); v.add(rbox_div(1.75,.24,2.70,.09,3,(3,1,4),(0,y+.07,-1.9)),'plastic_white','body',lod=3)
    for z in(-2.75,-1.9,-1.05):
        for x in(-.42,.42): v.add(lathe([(.24,0),(.24,.012),(.21,.014),(.20,0)],22,'y').tr(x,y+.189,z),'plastic_black','body',lod=1); v.add(cyl((x,y+.188,z),(x,y+.193,z),.20,22),'plastic_gloss','body',lod=1); v.add(merge([rbox(.40,.006,.008,0,0,(0,0,dz)) for dz in np.linspace(-.14,.14,5)]).tr(x,y+.197,z),'plastic_black','body',lod=0)
    for z in(1.4,3.7): v.add(rbox_div(.74,.07,.74,.035,2,(1,1,1),(0,y+.018,z)),'plastic_white','body',lod=2)
    print('skin',v.tris(),round(time.time()-t0,1),flush=True); interior(K); chassis(K); wheels(K)
    K.lowpoly([('plastic_gloss',['ws','dw','rw','band_l','band_r','band_r2','door_fr_w','door_fr_2_w','door_rr_w','door_rr_2_w']),(None,['arch_f','arch_r','sill']),('plastic_black',['bumper_f','bumper_r','mask']),('chrome',['hl_l','hl_r']),('lens_red',['tl_l','tl_r'])],budget=430); return K
def wheels(K):
    v=K.v
    for s,k in((1,'l'),(-1,'r')):
        for n,z,fr in(('wheel_f',FZ,True),('wheel_r',RZ,False)): c=(s*XW,TR,z); wheel_node(v,n+k,c,wheel_truck(TR,TW,RR,front=fr,nn=10,nv=8,mat='rim_silver'),s); K.low_wheel(n+k,c,TR,TW,RR)
        c=(s*(XW-.31),TR,RZ); wheel_node(v,f'wheel_r{k}_2',c,wheel_truck(TR,TW,RR,front=False,inner=True,n=24),s); v.nodes[f'wheel_r{k}_2']['extra']['twin']='wheel_r'+k
def bseat(v,x,y,z,ry=0,n='interior',leg=True,base=.42): put(v,seat_bus(mat='fabric_bus',shell='plastic_blue',base=base,leg=leg),at(x,y,z,ry=ry),n,lod=1)
def interior(K):
    v,S=K.v,K.S; n='interior'; v.node(n,(0,.6,0)); wb=[sg.box(s*.74 if s>0 else -1.3,z-.57,1.3 if s>0 else -.74,z+.57) for s in(1,-1) for z in(FZ,RZ)]; U=shapely.union_all(wb); ZP=-1.42
    f1=sg.box(-1.20,ZP,1.20,5.15).difference(U); f2=sg.box(-1.20,-5.78,1.20,ZP).difference(U); v.add(grid_floor(f1,FL,.35).box_uv(.5),'floor',n,lod=1); v.add(grid_floor(f2,FR,.35).box_uv(.5),'floor',n,lod=1); v.add(grid_floor(sg.box(-1.24,-6.0,1.24,5.2).difference(U),FL-.03,1.0,down=True),'under',n,lod=2)
    st=[(ZP,FL,FL+.21),(ZP+.28,FL,FL)]; v.add(rbox(2.40,.21,.28,.004,1,(0,FL+.105,ZP+.14)).box_uv(.5),'floor',n,lod=1); v.add(rbox(2.40,.22,.012,.003,1,(0,FL+.31,ZP)),'floor',n,lod=1); [v.add(rbox(2.40,.014,.035,.003,1,(0,y,z)),'plastic_yellow',n,lod=1) for y,z in((FL+.212,ZP+.268),(FR+.004,ZP+.004))]
    for s in(1,-1):
        for z,y0,top_,xi in((FZ,FL,1.075,.725),(RZ,FR,1.075,.585)):      # wheel boxes: aisle wall, lid, end walls (open towards the wheel)
            q=[wall((xi,z-.57),(xi,z+.57),y0,top_-.02,.4),wall((xi,z+.57),(1.235,z+.57),y0,top_-.02,.4),wall((1.235,z-.57),(xi,z-.57),y0,top_-.02,.4),grid_floor(sg.box(xi+.02,z-.55,1.235,z+.55),top_,.4),sweep([(xi+.02,top_-.02,z-.55),(xi+.02,top_-.02,z+.55)],[(-.02,0),(-.0141,.0141),(0,.02)],up=(0,1,0),smooth=60,closed_profile=False) if 0 else grid_floor(sg.box(xi,z-.57,xi+.021,z+.57),top_-.004,.6)]
            q=[(m if (m.N*(m.V-np.array([1.0,.9,z]))).sum()>0 else m.flip()) for m in q]; m=merge(q).box_uv(.15); v.add(m if s>0 else m.mirror(),'plastic_grey',n,lod=1)
        v.add(tube(fillet_path([(s*.76,1.08,FZ+.50),(s*.76,1.30,FZ+.46),(s*.76,1.30,FZ-.46),(s*.76,1.08,FZ-.50)],.05,3),.014,8),'plastic_yellow',n,lod=1)
    lo=['ws','dw','rw','door_fr','door_fr_2','door_rr','door_rr_2','drv']+[q[3] for q in K.pn]; wh=lambda P,N:P[:,2]>-5.80; lin_front(K,1.16,5.30); front_trim(K,1.16,1.135,5.31,2.30,zmin=5.30); S.cut('archi_f',scirc(FZ,TR,AR_+.050),both_sides(),kind='mark'); S.cut('archi_r',scirc(RZ,TR,AR_+.050),both_sides(),kind='mark'); K.lining(['floorline','linf'],lo+['ceil','archi_f','archi_r'],.052,'plastic_light',n,rim_d=.047,where=wh); K.lining(['ceil'],lo,.052,'plastic_white',n,rim_d=0,where=wh)
    v.add(rbox(2.36,1.80-FR,.02,.004,1,(0,(1.80+FR)/2,-5.78)).box_uv(.15),'plastic_grey',n,lod=1); v.add(rbox(2.36,.02,.46,.004,1,(0,1.72,-5.98)),'plastic_grey',n,lod=1)
    # driver's place on a podium
    PY=.60; v.add(rbox(1.14,PY-FL,1.50,.01,1,(.61,(PY+FL)/2,4.295)).box_uv(.5),'floor',n,lod=1); v.add(rbox(1.02,PY-FL,.25,.01,1,(.55,(PY+FL)/2,5.168)).box_uv(.5),'floor',n,lod=1); cab_front(v,n,PY,4.12,w=1.22,xd=.62,xo=.56,R=.235,cluster='cluster2',screen='nav',passenger=False,extra=-.46+.10,visor=False,mirror=False,shifter=False,dashz=.05,seath=.70,snorm=(0,.90,-.43),belts=False); v.add(rbox(2.26,.40,.06,.02,1,(0,.935,5.28)).box_uv(.15),'plastic_black',n,lod=1); cheeks(K,5.262,FL-.02,1.125,0); v.add(grid_floor(sg.box(-1.15,5.14,1.15,5.27),FL-.003,.4).box_uv(.5),'floor',n,lod=1); v.add(rbox(1.2,.46,.42,.04,2,(-.50,.60,5.18)).box_uv(.15),'plastic_black',n,lod=1) if 0 else None
    v.add(extrude(sg.box(.06,FL,1.19,2.34).difference(sg.box(.14,1.30,1.12,2.24)),.022,.004,1).tr(0,0,3.60),'plastic_grey',n,lod=1); v.add(rbox(.99,.95,.005,0,0,(.63,1.77,3.611)),'glass',n,lod=1); v.add(rbox(.022,.72,.95,.006,1,(.055,PY+.36,4.10)).box_uv(.15),'plastic_grey',n,lod=1); rail(v,[(.055,PY+.72,3.63),(.055,1.45,3.70),(.055,1.45,4.40),(.055,PY+.72,4.58)],.014,'plastic_yellow')
    for x,z in((.02,4.72),(-.86,.78)): v.add(tube([(x,FL,z),(x,2.52,z)],.017,8),'plastic_yellow',n,lod=1); v.add(rbox(.15,.24,.10,.02,2,(x,1.42,z+.05)),'plastic_blue',n,lod=0); v.add(screen_quad(.10,.10,'nav').xf(at(x-.0,1.45,z+.101,ry=0)),'screen',n,lod=0)
    # seats
    for i,z in enumerate((1.98,1.22)):
        for x in(1.00,.55,-1.00,-.55): bseat(v,x,FL,z,n=f'seat_r{i+1}')
    for i,z in enumerate((-1.95,-2.70,-3.45,-4.20,-4.92)):
        for x in(1.00,.55,-1.00,-.55): bseat(v,x,FR,z,n=f'seat_r{i+3}')
    for x in(-.96,-.48,0,.48,.96): bseat(v,x,FR,-5.50,n='seat_back',leg=False)
    v.add(rbox(2.30,.36,.40,.01,1,(0,FR+.19,-5.56)).box_uv(.15),'plastic_grey',n,lod=1); v.add(pad(.62,.62,.06,.02,2,4,5,.008).xf(at(1.13,1.20,.10,ry=-90)),'leather',n,lod=1); v.add(rbox(.03,.80,.70,.01,1,(1.17,1.10,.10)),'plastic_blue',n,lod=1); v.add(tube([(1.05,.98,-.62),(1.05,.98,.78)],.016,8),'plastic_yellow',n,lod=1)
    # rails, stanchions, straps
    for s in(1,-1):
        rail(v,[(s*.36,2.96,3.45),(s*.36,2.18,3.35),(s*.36,2.18,-4.95),(s*.36,2.96,-5.05)],.016,'plastic_yellow')
        for z in(2.26,1.50,.74,-.78,-1.44,-2.32,-3.80,-4.55): y0=FL if z>-1.4 else FR; v.add(tube([(s*.36,y0,z),(s*.36,2.94,z)],.016,7),'plastic_yellow',n,lod=1)
        for z in np.linspace(1.2,-4.2,8): v.add(rbox(.022,.13,.004,0,0,(s*.36,2.11,z)),'webbing',n,lod=0); v.add(sweep(np.array([(s*.36-.0,2.045,z)+np.array([0,math.cos(a)*.0-.0,0])+np.array([math.sin(a)*.055,math.cos(a)*.048-.048,0]) for a in np.linspace(0,2*np.pi,9)[:-1]]),circ(.007,4),closed=True,up=(0,0,1)),'plastic_yellow',n,lod=0)
    for s in(1,-1): v.add(rbox(.13,.03,7.6,.01,1,(s*.62,2.96 if 0 else 2.925,-.75)),'em_lamp','light_cabin',lod=1)
    for z in(FZ-.72,): v.add(rbox(.9,.60,.03,.01,1,(0,0,0)),'plastic_grey',n) if 0 else None
def chassis(K):
    v=K.v; n='body'; v.add(rbox(2.36,.02,11.0,.004,1,(0,.335,-.40)),'under',n,lod=2); pieces(v,rear_axle(RZ,TR,XW-.20,r=.085,diff=.21,spring=False),n,lod=1); v.add(merge([rbox(1.55,.13,.16,.02,1,(0,TR-.12,FZ)),cyl((-XW+.15,TR,FZ),(XW-.15,TR,FZ),.045,10),rbox(1.3,.75,1.15,.05,2,(0,.86,-5.35+.0)),rbox(.95,.10,2.2,.02,1,(0,.31,-4.8))]),'under',n,lod=1)
    for s in(1,-1):
        for z,xi in((FZ,.74),(RZ,.60)): pieces(v,wheel_house(z,TR,AR_+.012,xi,1.225,n=18,a0=-14),n,lod=2,mirror=s<0)
        for z in(FZ-.60,RZ-.60): v.add(rbox(.60 if z<0 else .32,.30,.010,.003,1,(s*(.93 if z<0 else 1.06),.26,z)),'rubber',n,lod=1)
    pieces(v,exhaust([(.70,.52,-5.5),(.80,.34,-5.9),(.80,.30,-6.27)],.055),n,lod=1); P,N=K.on_front(.80,1.142); Q,NQ=K.on_front(-.12,1.142); wiper_on(K,'wiper_l',P[0],N[0],(.24,1.36),(.24,1.365),.90,sweep=76); wiper_on(K,'wiper_r',Q[0],NQ[0],(-.62,1.36),(-.62,1.365),.78,sweep=76)
# ---------------------------------------------------------------- liveries
SCH={'a':dict(c1='#00798c',c2='#f6b21b',c3='#062f3a',ad=1),'b':dict(c1='#c8322b',c2='#f3efe4',c3='#2a0f10',ad=2),'c':dict(c1='#2f7d32',c2='#ffd54a',c3='#0d2c17',ad=3)}
def ad(F,z,k):
    """side poster between the axles, invented brands only"""
    W1=(1,1,1)
    if k==1: F.rect(z-1.15,.40,z+1.15,1.24,hexc('#ffb400'),r=.02); F.circle(z-.78,.82,.27,hexc('#f47b20')); F.circle(z-.78,.82,.19,hexc('#6b2f12')); F.text('Lúcuma Kola',z+.30,.80,.132,'Shrikhand-Regular',hexc('#6b2f12')); F.text('EL SABOR QUE DESPIERTA LIMA',z+.30,.62,.062,'BarlowCondensed-Bold',hexc('#6b2f12'))
    if k==2: F.rect(z-1.15,.40,z+1.15,1.24,hexc('#12203f'),r=.02); F.poly(star(z-.80,.86,.20,8,.62),hexc('#e6b23c')); F.text('CERVEZA',z+.22,1.00,.070,'BarlowCondensed-Bold',hexc('#e6b23c'),track=.03); F.text('GARZA',z+.22,.72,.200,'Anton-Regular',W1,track=.012); F.text('HELADA COMO LA NEBLINA  ·  TOMAR EN EXCESO ES DAÑINO',z+.0,.50,.040,'BarlowCondensed-SemiBold',W1)
    if k==3: F.rect(z-1.15,.40,z+1.15,1.24,hexc('#e9e4d4'),r=.02); F.text('Diario',z-.62,.98,.080,'Shrikhand-Regular',hexc('#b3261e')); F.text('LA NEBLINA',z+.02,.70,.205,'BebasNeue-Regular',hexc('#15181c'),track=.01); F.text('LO QUE NADIE TE CUENTA, TODAS LAS MAÑANAS',z,.53,.052,'BarlowCondensed-Bold',hexc('#b3261e'))
def livery(K,k):
    q=SCH[k]; lv=K.lv.begin(); c1,c2,c3=map(hexc,(q['c1'],q['c2'],q['c3'])); W1=(1,1,1)
    for F in lv.sides():
        with F:
            F.rect(-6.6,.2,6,1.33,c1); F.rect(-6.6,2.545,6,3.3,c1); F.band([(-6.6,3.3),(-5.6,3.3),(-5.0,2.0),(-4.0,1.33),(-3.0,.2)],[(-6.6,.2),(-6.0,.2),(-5.0,.2),(-4.0,.2),(-3.0,.19)],c2) if 0 else None
            F.poly([(-6.6,.2),(-4.55,.2),(-5.55,1.33),(-5.55,2.545),(-5.35,3.3),(-6.6,3.3)],c2); F.poly([(-4.45,.2),(-4.25,.2),(-5.25,1.33),(-5.45,1.33)],c2); F.poly([(-4.15,.2),(-4.05,.2),(-5.05,1.33),(-5.15,1.33)],c2)
            F.text('COSTANERO',.10 if F.k=='l' else -2.45,2.690,.190,'BarlowCondensed-ExtraBoldItalic',W1,track=.03); F.text('LÍNEA 306   MALECÓN · ÓVALO · PUENTE',3.35 if F.k=='l' else 2.9,2.69,.075,'BarlowCondensed-Bold',c2) 
            zc=-5.92; F.circle(zc,2.10,.25,c1) if 0 else None; F.text('306',-5.765,1.93,.195,'BarlowCondensed-BlackItalic',c1)
            ad(F,.02 if F.k=='l' else -1.62,q['ad']) if F.k=='l' else F.text('miraflores se mueve contigo',1.60,1.05,.095,'Pacifico-Regular',W1)
            if F.k=='l': F.text('miraflores se mueve contigo',2.98 if 0 else 4.55-.0,.98 if 0 else 1.24,.045,'Pacifico-Regular',W1) if 0 else None
            F.text('CB-1187',5.12 if F.k=='l' else 4.02,1.14 if F.k=='l' else 1.22,.060,'BarlowCondensed-Bold',W1); F.text('CAPACIDAD 82 PASAJEROS   ·   TARA 11 200 kg',-5.05+.9,1.26 if 0 else 1.225,.034,'BarlowCondensed-SemiBold',W1)
            if F.k=='r':
                for z,t in((4.80,'SUBIDA'),(0,'BAJADA')): F.rect(z-.30,2.56,z+.30,2.655,c2,r=.01); F.text(t,z,2.575,.062,'BarlowCondensed-Bold',c3)
    with lv.face('b') as F:
        F.rect(-1.4,.2,1.4,3.3,c1); F.rect(-1.4,.2,1.4,.62,c3); F.rect(-1.4,1.62,1.4,1.68,c2); [F.rect(s*1.045,.2,s*1.4,3.3,c2) for s in(1,-1)]; F.text('306  COSTANERO',0,2.70,.130,'BarlowCondensed-BlackItalic',W1); F.text('LOS NIÑOS PRIMERO  ·  MANTENGA SU DISTANCIA',0,1.33 if 0 else 1.48,.055,'BarlowCondensed-Bold',W1); F.text('88.1  RADIO NEBLINA',0,1.25 if 0 else 1.18,.130,'BarlowCondensed-ExtraBoldItalic',c2); F.text('¿CÓMO MANEJO?  01 700 0306',0,.655,.050,'BarlowCondensed-SemiBold',W1)
    with lv.face('f') as F: F.rect(-1.4,.2,1.4,.96,c1); [F.rect(s*.965,.2,s*1.4,1.33,c1) for s in(1,-1)]; F.rect(-.985,.94,.985,1.185,c3); F.rect(-1.4,2.545,1.4,3.3,c1); F.rect(-1.4,.575,1.4,.60,c2); F.text('306',-.0,.72,.0001,'BarlowCondensed-Bold',W1)
    with lv.face('t') as F:
        for s in(1,-1): F.rect(-6.6,s*.90,6.0,s*1.4,c1); F.rect(-6.6,s*.90,-5.42,s*1.4,c2)
        F.rect(5.02,-1.4,6.0,1.4,c1); F.rect(-6.6,-1.4,-6.12,1.4,c1); F.text('CB 1187',2.55,.17,.33,'Barlow-Bold',c1)
    return lv.finish(f'bus_costanero_{k}',dirt=.72,wear=0,chips=.22,wheels=[(FZ,TR,.48),(RZ,TR,.48)],streaks=[(-5.0,5.0,1.32),(-5.0,5.0,2.54)],seed=50+ord(k),film=.06,paint_rough=.36)
def meta(K):
    v=K.v; Y1,Y2=FL+.50,FR+.50; seats=[((.62,1.01,4.12),0,'door_fr','driver')]+[((x,Y1,z+.02),0,'door_rr','bench') for z in(1.98,1.22) for x in(1.0,.55,-.55,-1.0)]+[((x,Y2,z+.02),0,'door_rr','bench') for z in(-1.95,-2.70,-3.45,-4.20,-4.92) for x in(1.0,.55,-.55,-1.0)]+[((x,Y2,-5.48),0,'door_rr','bench') for x in(-.96,-.48,0,.48,.96)]
    info.record(v,'Andamio','Costanero','bus',11200,TR,TW,(0,1.12,-.75),role='bus',seats=seats,hulls=[hull_skin(K,lambda P:P[:,2]>1.8),hull_skin(K,lambda P:(P[:,2]<2.0)&(P[:,2]>-2.2)),hull_skin(K,lambda P:P[:,2]<-2.0)],eng=dict(peak=1050,rpk=1400,idle=600,red=2400,diesel=True,flat=.55),gears=[3.49,1.86,1.41,1.0,.75],final=5.29,rev=4.0,drive='rwd',brake=42000,steer=50,susp=(.14,1.15,.35),grip=.80,cd=.62,area=7.4,exhaust=[(.80,.30,-6.29)],
        paints=[('blanco',(.80,.80,.79),100)],liveries=[('306_turquesa','bus_costanero_a',50),('306_rojo','bus_costanero_b',30),('306_verde','bus_costanero_c',20)],sound=dict(type='diesel_bus',cyl=6,airbrake=True),spawn=1.6,price=620000,tank=260,extra=dict(capacity=82,entry=[[-1.0,FL,4.80],[-1.0,FL,0]],standing=[[0,FL if z>-1.4 else FR,z] for z in(3.9,3.0,2.3,1.6,.9,.3,-.3,-.9,-1.9,-2.7,-3.5,-4.3)],kneel=.07),
        joints={'door_fr':('hinge',(0,1,0),(0,95)),'door_fr_2':('hinge',(0,1,0),(-95,0)),'door_rr':('hinge',(0,1,0),(0,95)),'door_rr_2':('hinge',(0,1,0),(-95,0)),'tailgate':('hinge',(1,0,0),(0,80)),'wiper_l':('hinge',(0,0,1),(-76,0)),'wiper_r':('hinge',(0,0,1),(-76,0)),'steering_wheel':('spin',(0,0,1),(-750,750))})
if __name__=='__main__': K=build(); K.v.fine=1.8; K.v.export(maxd=(18,55,150),clean=2.0); [livery(K,k) for k in SCH]; meta(K)
