"""minibus - Andamio "Ribereño" 25-seat urban midibus (original design)"""
import sys,time; from vk.cab import *; from vk.livery import *
FZ,RZ=1.9675,-1.9675; TR,TW,RR=.385,.215,.2222; XW=.865; AR_=.445; ZT=-3.93; FL=.88
Wy=bs([(.05,.905),(.22,.965),(.38,1.005),(.65,1.028),(1.0,1.038),(1.22,1.038,2),(1.26,1.026,2),(1.45,1.022),(1.8,1.003),(2.15,.968),(2.45,.925),(2.8,.86)])
Wz=bs([(-4.3,-.05),(-3.93,-.030),(-3.3,0),(0,0),(2.1,0),(2.5,-.018),(2.8,-.052),(3.2,-.13)])
def W(y,z):
    w=Wy(y)+Wz(z)
    for cz in(FZ,RZ): d=np.hypot(z-cz,y-TR); w=w+.016*smoother(AR_+.095,AR_+.03,d)*smoother(TR+AR_+.2,TR+AR_*.3,y)
    return w
Hz=bs([(-4.3,2.52),(-3.95,2.60),(-3.4,2.675),(-1.0,2.70),(1.4,2.70),(2.0,2.675),(2.4,2.61),(2.75,2.47),(3.1,2.25)])
def H(x,z):
    h=Hz(z)-.07*(np.abs(x)/.88)**2.5
    for k in(.30,.62): h=h+.005*smoother(.085,.022,np.abs(np.abs(x)-k))*smoothstep(-3.7,-3.5,z)*smoothstep(1.75,1.55,z)
    return h
Fy=bs([(.05,2.90),(.20,2.985),(.32,3.050),(.45,3.080),(.62,3.085),(.755,3.078),(.80,3.048,2),(.95,3.043),(1.18,3.020),(1.30,2.985),(1.37,2.945),(1.7,2.845),(2.1,2.690),(2.35,2.565),(2.5,2.455),(2.8,2.15)])
Ff=lambda x,y: Fy(y)-(.20+.02*smoothstep(1.2,1.6,y))*(np.abs(x)/.95)**2.8
Ry=bs([(.05,-3.80),(.24,-3.875),(.36,-3.925),(.46,-3.950),(.60,-3.948),(.665,-3.905),(.75,-3.900),(1.3,-3.898),(1.8,-3.870),(2.3,-3.812),(2.8,-3.72)]); Fr=lambda x,y: Ry(y)+.055*(np.abs(x)/.95)**3
f=Body(W,H,Ff,Fr,rs=.125,rt=.125,rf=lambda x,y,z:.27-.08*smoothstep(1.2,1.6,y),rr=.11,p=2.4)
LP=[(-3.62,-2.42),(-2.37,-1.17),(-1.12,.08),(.13,1.52)]; RP=[(-3.62,-2.42),(-2.37,-1.17),(-1.12,.08)]; SD=(.34,1.24); YS,YT=1.44,2.27
STEP_WELL=sg.box(-1,SD[0]+.05,-.62,SD[1]-.05)
def build():
    t0=time.time(); K=Kit('minibus',f,(-1.03,-.2,-3.93),(1.03,2.70,3.08),R=.30,zf=lambda y:Ff(0*y,y),zr=lambda y:Fr(0*y,y)); S,v=K.S,K.v; X,Z=pillar(f,np.linspace(1.42,2.40,8)); lv=K.livery((-1.05,.28,-3.96),(1.05,2.72,3.10)); lv.aux('sol',1.7,.15,300); lv.aux('ruta',.62,.20,420); lv.aux('ruta2',.30,.20,420)
    K.cut('sill',lambda P,N:.31-P[:,1],None,kind='edge',r_in=0,r_out=.004)
    for n,z in(('f',FZ),('r',RZ)): K.cut('arch_'+n,scirc(z,TR,AR_),both_sides(),kind='edge',r_in=0,r_out=.005)
    yy=np.linspace(1.385,2.44,8); m=len(yy)-1; ws=Shape(rpoly([(-X(yy[0]),yy[0],.08)]+[(X(y),y,.09 if i in(0,m) else .5) for i,y in enumerate(yy)]+[(-X(y),y,.09 if i==0 else .5) for i,y in enumerate(yy[:0:-1])])); K.window('ws',ws,front(1.6),frit=.04); S.cut('sun0',lambda P,N:P[:,1]-2.02,None,kind='mark'); S.cut('sun1',lambda P,N:P[:,1]-2.145,None,kind='mark')
    ze=lambda y: float(Z(y))-.095; z0,z1=1.60,2.74
    fd=Shape(rpoly([(z0,.52,.05),(1.75,.52,.03),(1.75,.86,0),(z1-.10,.86,.05),(z1-.02,1.2,.2),(ze(1.45),1.45,.12),(ze(1.9),1.9,.6),(ze(2.36),2.36,.11),(z0,2.36,.05)])); fd=Shape(fd.poly.difference(scirc(FZ,TR,AR_+.050).poly).buffer(-.02).buffer(.02)); fw=SH((z0+.07,1.42,.04),(ze(1.50)-.075,1.42,.05),(ze(1.8)-.065,1.80,.6),(ze(2.24)-.075,2.24,.07),(z0+.07,2.24,.05))
    K.door_cuts('door_fl',1,fd,fw); sq=SH((1.42,1.42,.05),(ze(1.50)-.02,1.42,.06),(ze(1.8)-.015,1.80,.6),(ze(2.24)-.03,2.27,.07),(1.42,2.27,.05)); K.window('win_f',sq,side(-1),.028)
    sd=SH((SD[0],.40,.04),(SD[1],.40,.04),(SD[1],2.36,.05),(SD[0],2.36,.05)); K.door_cuts('door_fr',-1,sd,SH((SD[0]+.075,.98,.05),(SD[1]-.075,.98,.05),(SD[1]-.075,2.25,.05),(SD[0]+.075,2.25,.05)))
    pan={1:LP,-1:RP}; K.pn=[]
    for s,k in((1,'l'),(-1,'r')):
        P=pan[s]; K.cut('band_'+k,srect(P[0][0]-.045,YS-.035,P[-1][1]+.045,YT+.035,.09),side(s),gap=.004)
        for i,(a,b) in enumerate(P): n=f'pw_{k}{i}'; K.window(n,srect(a,YS,b,YT,.06),side(s),.03,body=False,gap=.004); K.pn.append((s,k,i,n))
    # nose
    hl=SH((.500,.900,.03),(.500,1.055,.04),(.720,1.115,.06),(.945,1.105,.06),(.955,.930,.05),(.860,.880,.05)); K.cut('hl_l',hl,front(1.8),r=.002); K.cut('hl_r',hl.mirror(),front(1.8),r=.002); gr=SH((-.46,.900,.025),(.46,.900,.025),(.46,1.050,.025),(-.46,1.050,.025)); K.cut('grille',gr,front(1.8),kind='edge',r_in=0,r_out=.004); K.cut('hatch',SH((-.80,1.135,.03),(.80,1.135,.03),(.80,1.345,.03),(-.80,1.345,.03)),front(1.8))
    K.cut('bumper_f',lambda P,N:np.minimum(.788-P[:,1],P[:,2]-(FZ+.20)),None,gap=.004); lo=SH((-.52,.42,.04),(.52,.42,.04),(.47,.60,.03),(-.47,.60,.03)); K.cut('intake',lo,front(1.8),kind='edge',r_in=0,r_out=.006); fo=SH((.62,.45,.03),(.84,.46,.03),(.83,.57,.03),(.60,.58,.03)); K.cut('fog_l',fo,front(1.8),kind='edge',r_in=0,r_out=.005); K.cut('fog_r',fo.mirror(),front(1.8),kind='edge',r_in=0,r_out=.005)
    # tail
    K.window('rw',SH((-.78,1.50,.08),(.78,1.50,.08),(.72,2.24,.10),(-.72,2.24,.10)),rear(-3),.04); K.cut('bumper_r',lambda P,N:np.minimum(.655-P[:,1],(RZ-.62)-P[:,2]),None,gap=.004); K.cut('eng',SH((-.62,.72,.04),(.62,.72,.04),(.62,1.24,.05),(-.62,1.24,.05)),rear(-3),gap=.005); grl=SH((-.43,.815,.025),(.43,.815,.025),(.43,1.145,.025),(-.43,1.145,.025)); K.cut('grl',grl,rear(-3),False,kind='edge',r_in=0,r_out=.004)
    tl=SH((.012,.80,.02),(.150,.80,.03),(.150,1.36,.03),(.012,1.36,.02)); [K.cut('tl_'+k,tl if s>0 else tl.mirror(),wrap(-3.76,.14,-1,xc=.86*s),r=.002) for s,k in((1,'l'),(-1,'r'))]; S.cut('tla',lambda P,N:1.10-P[:,1],None,kind='mark'); S.cut('tlb',lambda P,N:.92-P[:,1],None,kind='mark')
    K.cut('fuel',srect(.35,.62,.62,.86,.03),side(1),gap=.0035,r=.002); K.cut('batt',srect(-1.10,.50,-.40,.90,.03),side(1),gap=.004,r=.002); K.cut('lug',srect(-1.20,.50,-.35,.90,.03),side(-1),gap=.004,r=.002)
    S.cut('floorline',lambda P,N:P[:,1]-FL+.03,None,kind='mark'); S.cut('ceil',lambda P,N:P[:,1]-2.36,None,kind='mark')
    print('cuts',len(S.F),round(time.time()-t0,1),flush=True); o=K.out
    K.panel([],'body','paint',o,depth={'sill':.03,'arch_f':.03,'arch_r':.03,'door_fl':.075,'door_fr':.075,'*':.016}); K.seal(['ws','win_f','rw','hl_l','hl_r','hatch','fuel','batt','lug','eng','band_l','band_r']); K.seal(['door_fl','door_fr'],depth=.030,wi=.016,wo=.012)
    for s,k in((1,'l'),(-1,'r')):
        ps=[n for (a,_,_,n) in K.pn if a==s]; K.panel(['band_'+k],'body','plastic_gloss',ps,depth=.008,offset=-.001)
        for (a,_,i,n) in K.pn:
            if a==s: g=f'glass_r{k}'+(f'_{i+1}' if i else ''); v.node(g,S.take([n],[],rim=False).V.mean(0)); K.glaze(n,g)
        for i,(a,b) in enumerate(pan[s]):   # sliding top vents
            zz=np.linspace(a+.03,b-.03,6); P,N=K.on_side(s,np.full(6,2.02),zz); v.add(sweep(P-N*.001,rect(-.010,-.003,.010,.005,.002,1),up=(1,0,0)),'plastic_gloss','body',lod=1); yy_=np.linspace(2.03,YT-.03,4); P,N=K.on_side(s,yy_,np.full(4,(a+b)/2)); v.add(sweep(P-N*.001,rect(-.010,-.003,.010,.005,.002,1),up=(0,0,1)),'plastic_gloss','body',lod=0)
    hx=float(surf_x(f,1.1,2.70))-.03; K.door_build('door_fl',1,(hx,1.1,2.70)); K.handle('door_fl',1,1.16,z0+.14,L=.19); K.seal('door_fl_w',node='door_fl')
    P,N=K.on_side(-1,1.2,SD[1]); v.node('door_fr',P[0]); K.door_build('door_fr',-1,P[0],glass='glass_tint'); K.seal('door_fr_w',node='door_fr'); rail(v,[(-.93,1.05,SD[0]+.10),(-.88,1.05,SD[0]+.12),(-.84,1.75,SD[0]+.12),(-.88,1.75,SD[0]+.10)],.013,'plastic_yellow','door_fr')
    v.node('glass_fr',(-1,1.8,2)); K.glaze('win_f','glass_fr'); v.node('glass_windshield',(0,1.9,2.8)); K.glaze('ws','glass_windshield','glass'); v.add(lv.uv_map(S.take(['ws_c','sun0'],['sun1'],rim=False,offset=.0022,ang=.05,pos=.0004),'sol',lambda P:(P[:,0]+.85,P[:,1]-2.01)),'paint','glass_windshield',lod=2,uvok=True); v.node('glass_rear',(0,1.9,-3.9)); K.glaze('rw','glass_rear')
    v.node('bonnet',(0,1.345,2.96)); K.panel(['hatch'],'bonnet'); [K.panel([n],'body','paint',['grl'] if n=='eng' else [],depth={'grl':.03,'*':.012}) for n in('fuel','batt','lug','eng')]
    for sx in(-1,1): P,N=K.on_side(sx,.70,-.75); pieces(v,xfp([(rbox(.05,.025,.010,.003,1),'plastic_black')],frame(P[0],N[0])),'body',lod=0)
    Fq=lambda x,y: -Fr(x,y); pieces(v,[(m.rot('y',180),t) for m,t in slats(grl,np.linspace(.843,1.117,8),Fq,.030,.006,.004,tilt=-38)],'body',lod=1); v.add(backplate(-.46,.46,.79,1.17,Fq,.065).rot('y',180),'under','body',lod=2)
    # bumpers
    v.node('bumper_f',(0,.5,3.0)); bo=['intake','fog_l','fog_r','arch_f','sill']; S.cut('lip',lambda P,N:.40-P[:,1],None,kind='mark'); K.panel(['bumper_f'],'bumper_f','paint',bo+['lip'],depth={'*':.02,'sill':.05}); K.panel(['bumper_f','lip'],'bumper_f','plastic_black',bo,depth={'*':.02,'sill':.05}); v.node('bumper_r',(0,.45,-3.9)); K.panel(['bumper_r'],'bumper_r','plastic_black',['arch_r','sill'],depth={'*':.03,'sill':.05},ang=.06)
    pieces(v,slats(lo,np.linspace(.45,.57,4),Ff,.028,.012,.022),'bumper_f',lod=1); v.add(backplate(-.56,.56,.39,.62,Ff,.075),'under','bumper_f',lod=2); pieces(v,slats(gr,(.930,.975,1.020),Ff,.030,.024,.010,mat='plastic_gloss'),'body',lod=1); v.add(backplate(-.50,.50,.87,1.08,Ff,.06),'under',lod=2)
    P,N=K.on_front(0,.976); pieces(v,xfp(andamio_badge(.135),frame(P[0]+N[0]*.002,N[0])),'body',lod=2); P,N=K.on_front(0,1.215); pieces(v,drape(xfp([(letters('RIBEREÑO','BarlowCondensed-SemiBold',.060,track=.012),'chrome')],frame(P[0],N[0])),P[0],N[0],Ff),'bonnet',lod=0); pieces(v,xfp(plate(),frame((0,.690,float(Ff(0.,.69))+.001),(0,0,1))),'bumper_f',lod=2); pieces(v,xfp(plate(),at(.0,.56,float(Fr(0,.56))-.002,ry=180)),'bumper_r',lod=2)
    for x in(-.80,.80): P,N=K.on_front(x,.55,-1); pieces(v,xfp([(rbox(.12,.035,.006,.003,1),'lens_red')],frame(P[0],N[0])),'bumper_r',lod=1)
    for s,k in((1,'l'),(-1,'r')):
        L=S.take(['fog_'+k],[],rim=False); pieces(v,bowl(L,.05,.0,.93,(0,0,-1),'plastic_black'),'bumper_f',lod=1); pieces(v,xfp([(lathe([(0,.004),(.030,.003),(.040,-.001),(.043,-.006)],20),'lens_clear')]+reflector((0,0,-.004),.040,.03,(0,0,1),n=20),at(s*.725,.515,float(Ff(.725,.515))-.026)),'light_fog_'+k,lod=1)
        n='light_head_'+k; K.lamp('hl_'+k,n,depth=.09); z=lambda x,y: float(Ff(abs(x),y)); pieces(v,reflector((s*.595,.985,z(.595,.985)-.042),.058,.05)+reflector((s*.735,.995,z(.735,.995)-.048),.058,.05),n,lod=1); pa=np.array([[s*x,1.062+.02*(x-.5),z(x,1.07)-.032] for x in np.linspace(.53,.90,9)]); pieces(v,led_strip(pa,.009,.006),n,lod=1); pa=np.array([[s*x,.990,z(x,.99)-.045] for x in np.linspace(.825,.905,5)]); pieces(v,led_strip(pa,.09,.006,'em_ind'),'light_ind_f'+k,lod=1); v.nodes['light_ind_f'+k]['p']=pa.mean(0)
        n='light_tail_'+k; T='tl_'+k; L=S.take([T],[],rim=False); v.node(n,L.V.mean(0)); d=(-s*.5,0,.86)
        for i,x,mt in(([T],['tla'],'lens_red'),([T,'tla'],['tlb'],'lens_amber'),([T,'tlb'],[],'lens_clear')): v.add(S.take(i,x,depth=.005),mt,n)
        pieces(v,bowl(L,.045,.003,.96,d,'plastic_gloss'),n,lod=1); cc=L.V.mean(0); M=frame(cc+np.array(d)*.030,(-d[0],0,-d[2]))
        for y,em,node in((1.295,'em_tail',n),(1.165,'em_brake','light_brake'),(1.01,'em_ind','light_ind_r'+k),(.86,'em_rev','light_reverse')): q=rbox(.10,.10,.006,.002,1).xf(M).tr(0,y-cc[1],0); v.node(node,(0,y,-3.9) if node in('light_brake','light_reverse') else q.V.mean(0)); v.add(q,em,node,lod=2)
        # clearance lamps on the roof corners, mirrors
        for zz in(2.52,-3.70): y=float(surf_y(f,np.array([.62]),np.array([zz]))[0]); v.node('light_marker',(0,2.6,0)); pieces(v,[(ellipsoid(.030,.022,.055,10,6,(s*.62,y+.004,zz)),'lens_amber' if zz>0 else 'lens_red'),(rbox(.03,.010,.05,.003,1,(s*.62,y+.010,zz)),'em_ind' if zz>0 else 'em_tail')],'light_marker',lod=1)
        P,N=K.on_front(s*.80,2.36); v.node('mirror_'+k,P[0]); p=P[0]*np.array([s,1,1]); arm=fillet_path([p+np.array([-.02,0,-.03]),p+np.array([.10,.03,.16]),p+np.array([.26,-.06,.20]),p+np.array([.27,-.30,.17])],.06,4); mm=[(tube(arm,.013,8),'plastic_black')]+[(m.tr(*(p+np.array([.27-.10-.10,-.62,.17]))),t) for m,t in mirror_van(h=.40,w=.20,d=.09,arm=.10)[:4]]; pieces(v,mm,'mirror_'+k,mirror=s<0,lod=2)
    y=float(surf_y(f,np.array([0]),np.array([-1.0]))[0]); v.add(rbox_div(1.05,.17,1.50,.07,3,(2,1,3),(0,y+.055,-1.2)),'plastic_white','body',lod=3)
    for x in(-.28,.28): v.add(lathe([(.19,.0),(.19,.010),(.165,.012),(.16,.0)],24,'y').tr(x,y+.140,-1.2),'plastic_black','body',lod=1); v.add(cyl((x,y+.139,-1.2),(x,y+.143,-1.2),.16,24),'plastic_gloss','body',lod=1)
    v.add(rbox_div(.66,.06,.66,.03,2,(1,1,1),(0,y+.012,.75)),'plastic_white','body',lod=2)
    print('skin',v.tris(),round(time.time()-t0,1),flush=True); interior(K); chassis(K); wheels(K)
    K.lowpoly([('plastic_gloss',['ws','win_f','rw','band_l','band_r','door_fl_w','door_fr_w']),(None,['arch_f','arch_r','sill']),('plastic_black',['bumper_r','grille','intake']),('chrome',['hl_l','hl_r']),('lens_red',['tl_l','tl_r'])],budget=430); return K
def wheels(K):
    v=K.v
    for s,k in((1,'l'),(-1,'r')):
        c=(s*XW,TR,FZ); wheel_node(v,'wheel_f'+k,c,wheel_truck(TR,TW,RR,front=True),s); K.low_wheel('wheel_f'+k,c,TR,TW,RR)
        c=(s*XW,TR,RZ); wheel_node(v,'wheel_r'+k,c,wheel_truck(TR,TW,RR,front=False),s); K.low_wheel('wheel_r'+k,c,TR,TW,RR); c=(s*(XW-.25),TR,RZ); wheel_node(v,f'wheel_r{k}_2',c,wheel_truck(TR,TW,RR,front=False,inner=True,n=24),s); v.nodes[f'wheel_r{k}_2']['extra']['twin']='wheel_r'+k
def interior(K):
    v,S=K.v,K.S; n='interior'; v.node(n,(0,.9,0)); st=STEP_WELL; fp=sg.Polygon([(-.95,-3.80),(.95,-3.80),(.95,2.715),(-.95,2.715)]).difference(st)
    v.add(grid_floor(fp,FL,.3).box_uv(.5),'floor',n,lod=1); v.add(grid_floor(fp,FL-.02,.8,down=True),'under',n,lod=2); a,b=st.bounds[1],st.bounds[3]
    for x0,x1,y in((-1,-.86,.43),(-.86,-.62,.655)): v.add(grid_floor(sg.box(x0,a,x1,b),y),'floor',n,lod=1); v.add(rbox(.012,.225,b-a,.003,1,(x1,y+.112,(a+b)/2)),'plastic_black',n,lod=1); v.add(rbox(.030,.012,b-a,.003,1,(x1-.012,y+.226,(a+b)/2)),'plastic_yellow',n,lod=1)
    for z in(a,b): v.add(rbox(.40,.46,.012,.003,1,(-.80,.65,z)),'plastic_black',n,lod=1)
    lo=['ws','rw','door_fl','door_fr','win_f']+[q[3] for q in K.pn]; lin_front(K,1.385,2.73); K.lining(['floorline','linf'],lo+['ceil'],.050,'plastic_light',n,rim_d=.045,where=lambda P,N:P[:,2]>-3.87); K.lining(['ceil'],lo,.050,'plastic_white',n,rim_d=0,where=lambda P,N:P[:,2]>-3.87)
    cab_front(v,n,FL,1.86,w=1.74,xd=.50,xp=-.45,R=.22,bench=.46,passenger=False,extra=-.30,yv=2.12,zv=2.42,dashz=.06,visor=False,seath=.66,fit=lambda x,y: surf_z(K.f,x,np.clip(y,1.0,1.30))-.075,cowl=(K,1.385,2.76,2.73),belts=1.55); v.node('seat_fr',(-.60,FL,1.86)); pieces(v,xfp(seat_bench(.46,1,base=.36,h=.62),at(-.60,FL,1.90)),'seat_fr',lod=1)
    # route sign + boards behind the glass
    zs=float(Ff(0,2.32)); v.node('sign_route',(0,2.29,zs-.10)); M=at(0,2.295,zs-.085,rx=-28); v.add(rbox(1.20,.19,.05,.01,1,(0,0,-.03)).xf(M),'plastic_black','sign_route',lod=2); v.add(screen_quad(1.12,.14,'route3').xf(M),'screen','sign_route',lod=2)
    pieces(v,xfp([(K.lv.quad('ruta'),'paint')],at(-.42,1.555,2.68,rx=-20)),n,lod=2,uvok=True); v.add(rbox(.64,.22,.006,.003,1,(0,0,-.005)).xf(at(-.42,1.555,2.68,rx=-20)),'plastic_white',n,lod=1); pieces(v,xfp([(K.lv.quad('ruta2'),'paint')],at(.06,1.555,2.68,rx=-20)),n,lod=2,uvok=True); v.add(rbox(.31,.21,.005,.002,1,(0,0,-.004)).xf(at(.06,1.555,2.68,rx=-20)),'plastic_white',n,lod=1)
    rows=[1.02,.30,-.42,-1.14,-1.86,-2.58]
    for i,z in enumerate(rows): nn=f'seat_l{i+1}'; v.node(nn,(.49,FL,z)); pieces(v,xfp(seat_bench(.86,2,base=.36,h=.62),at(.49,FL,z)),nn,lod=1)
    for i,z in enumerate([-.42,-1.14,-1.86,-2.58]): nn=f'seat_r{i+1}'; v.node(nn,(-.69,FL,z)); pieces(v,xfp(seat_bench(.45,1,base=.36,h=.62),at(-.69,FL,z)),nn,lod=1)
    v.node('seat_back',(0,FL,-3.42)); pieces(v,xfp(seat_bench(1.84,4,base=.36,h=.62),at(0,FL,-3.42)),'seat_back',lod=1)
    for x in(.06,-.38): rail(v,[(x,2.62,1.45),(x,2.42,1.40),(x,2.42,-3.0),(x,2.62,-3.05)],.015,'chrome')
    for x,z in((-.44,1.28),(-.44,.30),(.04,.66),(.04,-.80),(.04,-2.20)): v.add(tube([(x,FL,z),(x,2.60,z)],.016,8),'chrome',n,lod=1)
    rail(v,[(-.88,FL+.05,.30),(-.88,FL+.85,.30),(-.46,FL+.85,.30),(-.46,FL+.05,.30)],.015,'chrome'); v.add(rbox(.40,.62,.012,.006,1,(-.67,FL+.45,.30)),'plastic_grey',n,lod=1); v.add(rbox(.02,.85,.62,.006,1,(.06,FL+.45,1.40)).rot('y',0),'plastic_grey',n,lod=1); [dome_lamp(v,-.16,2.625,z,L=.55,w=.14) for z in(.9,-.9,-2.6)]
def chassis(K):
    v=K.v; n='body'; pieces(v,underframe(-3.70,2.70,y=.62,xr=.42,h=.16,w=.07,cross=(-3.5,-2.6,-1.3,-.4,.6,1.4,2.55)),n,lod=1); pieces(v,rear_axle(RZ,TR,XW-.12,r=.06,diff=.17,ls=1.3),n,lod=1); v.add(cyl((.02,TR+.02,RZ+.3),(.0,.62,.9),.042,12),'under',n,lod=1)
    v.add(merge([rbox(1.2,.11,.12,.02,1,(0,TR-.05,FZ)),rbox(.55,.42,1.0,.05,2,(0,.62,1.95)),cyl((-XW+.12,TR,FZ),(XW-.12,TR,FZ),.035,10)]),'under',n,lod=1)
    # Continue the same opening through the undertray, clear of both steps.
    pan=sg.box(-.97,-3.65,.97,2.55).difference(STEP_WELL)
    v.add(extrude(pan,.015,.003,1,back_bevel=True).rot('x',90).tr(0,.8075,0),'under',n,lod=2)
    for s in(1,-1):
        for z,xi in((FZ,.66),(RZ,.46)): pieces(v,wheel_house(z,TR,AR_+.012,xi,1.0),n,lod=2,mirror=s<0)
        for z in(FZ-.50,RZ-.50): v.add(rbox(.34 if z<0 else .26,.32,.010,.003,1,(s*(.78 if z<0 else .84),.28,z)),'rubber',n,lod=1)
    pieces(v,exhaust([(-.40,.45,1.4),(-.40,.40,.4),(-.45,.42,-1.2),(-.55,.42,-1.55),(-.62,.42,-2.6),(-.62,.36,-3.92)],.035,((-.42,.42,.2),(-.42,.42,-.75),.11)),n,lod=1); v.add(cyl((.62,.52,-.10),(.62,.52,-1.15),.19,20,.02,2),'steel',n,lod=1)
    P,N=K.on_front(.46,1.352); Q,NQ=K.on_front(-.34,1.352); wiper_on(K,'wiper_l',P[0],N[0],(-.02,1.52),(-.02,1.525),.66); wiper_on(K,'wiper_r',Q[0],NQ[0],(-.76,1.52),(-.72,1.525),.60); Pt,Nt=K.on_top(-.60,1.7); pieces(v,antenna(tuple(Pt[0]),.55,-30),n,lod=0)
SCH={'a':dict(c0='#f4ecd6',c1='#0a6b52',c2='#f2a900',c3='#0c2b28',code='64',stops=['BENAVIDES','PARDO','LA MAR'],firm='E.T. SOL Y GARÚA S.A.',motto='PRÍNCIPE DE BENAVIDES'),'b':dict(c0='#f4ecd6',c1='#7a1f3d',c2='#5fb7c9',c3='#2b0f1c',code='209',stops=['ARMENDÁRIZ','LARCO','AREQUIPA'],firm='TRANSPORTES CERRO COLORADO',motto='EL SULTÁN DE ARMENDÁRIZ')}
def livery(K,k):
    q=SCH[k]; lv=K.lv.begin(); c1,c2,c3=map(hexc,(q['c1'],q['c2'],q['c3'])); W1=(1,1,1)
    for F in lv.sides():
        with F:
            Q=[(3.2,.795),(2.93,.80),(2.55,.885),(1.9,.945),(1.0,.945),(-1.5,1.02),(-2.5,1.22),(-3.3,1.325),(-4.1,1.33)]; F.band(Q,[(3.2,.2),(0,.2),(-4.1,.2)],c1,n=200); F.band([(a,b+.05) for a,b in Q],Q,c2,n=200); F.poly([(-3.62,2.335),(2.36,2.335),(2.25,2.52),(-3.51,2.52)],c1); F.poly([(-3.632,2.315),(2.372,2.315),(2.36,2.335),(-3.62,2.335)],c2)
            F.text(' · '.join(q['stops']),-.62,1.235,.095,'BarlowCondensed-ExtraBoldItalic',c1); pass
            F.circle(-3.10,1.02,.20,W1); F.circle(-3.10,1.02,.20,c3,stroke=.014); F.text(q['code'],-3.10,.945,.150 if len(q['code'])<3 else .125,'BarlowCondensed-BlackItalic',c1); F.text(q['motto'],-1.4,2.395,.078,'Lobster-Regular',W1,outline=c3,ow=.005)
            F.text(q['firm'],-.75,.945 if 0 else 1.115,.045,'BarlowCondensed-Bold',c3); 
            if F.k=='r': F.text('SUBE Y BAJA',.79,.62,.060,'BarlowCondensed-Bold',W1)
    with lv.face('b') as F: F.rect(-1.2,.2,1.2,1.33,c1); F.rect(-1.2,1.33,1.2,1.38,c2); F.text(q['stops'][0]+' - '+q['stops'][-1],0,2.33,.085,'BarlowCondensed-ExtraBoldItalic',c1); F.text(q['firm'],0,1.262,.046,'BarlowCondensed-Bold',W1)
    with lv.face('f') as F: F.rect(-1.2,.2,1.2,.795,c1); F.rect(-1.2,.795,1.2,.845,c2); F.text(q['code'],-.62,1.18,.10,'BarlowCondensed-BlackItalic',c1); F.text(q['code'],.62,1.18,.10,'BarlowCondensed-BlackItalic',c1)
    with lv.face('sol') as F: F.rect(0,0,1.7,.15,c1); F.text(q['motto'],.85,.045,.066,'Lobster-Regular',W1,outline=c3,ow=.005)
    with lv.face('ruta') as F: F.rect(0,0,.62,.20,hexc('#f7f3e6')); F.rect(.006,.006,.614,.194,c1,stroke=.007,r=.006); F.text(' '.join(q['stops'][:2]),.31,.112,.052,'BarlowCondensed-Bold',c1); F.text(q['stops'][2],.31,.028,.062,'BarlowCondensed-Bold',c3)
    with lv.face('ruta2') as F: F.rect(0,0,.30,.20,c2); F.text(q['code'],.15,.045,.110,'BarlowCondensed-BlackItalic',c3)
    return lv.finish(f'minibus_{k}',dirt=.80,wear=0,chips=.4,wheels=[(FZ,TR,.39),(RZ,TR,.39)],streaks=[(-3.7,1.6,1.40)],seed=30+ord(k),film=.07)
def meta(K):
    v=K.v; info.record(v,'Andamio','Ribereño','minibus',4900,TR,TW,(0,1.02,-.25),role='custer',seats=[((.50,FL+.41,1.86),0,'door_fl','driver'),((-.60,FL+.47,1.92),0,'door_fr','front')]+[((x,FL+.47,z+.02),0,'door_fr','bench') for z in(1.02,.30,-.42,-1.14,-1.86,-2.58) for x in(.28,.70)]+[((-.69,FL+.47,z+.02),0,'door_fr','bench') for z in(-.42,-1.14,-1.86,-2.58)]+[((x,FL+.47,-3.40),0,'door_fr','bench') for x in(-.69,-.23,.23,.69)],
        hulls=[hull_skin(K,lambda P:P[:,1]<1.42),hull_skin(K,lambda P:P[:,1]>1.34)],eng=dict(peak=420,rpk=1600,idle=700,red=3400,diesel=True,flat=.5),gears=[5.98,3.28,1.86,1.24,1.0],final=4.33,rev=5.5,drive='rwd',brake=15000,steer=42,susp=(.18,1.35,.30),grip=.82,cd=.52,area=5.2,exhaust=[(-.62,.36,-3.94)],
        paints=[('crema',(.76,.70,.52),50),('blanco',(.80,.80,.78),35),('hueso',(.70,.66,.55),15),('celeste_palido',(.44,.58,.66),5),('amarillo_palido',(.74,.62,.30),5),('verde_agua',(.38,.58,.50),4),('plata',(.50,.51,.52),4),('gris_claro',(.36,.37,.38),2)],liveries=[('64','minibus_a',55),('209','minibus_b',45)],sound=dict(type='diesel_mid',cyl=4,rattle=.6),spawn=2.0,price=140000,tank=95,extra=dict(capacity=26,standing=[[-.16,FL,1.0],[-.16,FL,.2],[-.16,FL,-.6],[-.16,FL,-1.4],[-.16,FL,-2.2]],steps=[[-.93,.43,.79],[-.74,.655,.79]],cobrador=dict(door='door_fr',pos=[-.74,.655,.79],yaw=-90)),
        joints={'door_fl':('hinge',(0,1,0),(-68,0)),'door_fr':('hinge',(0,1,0),(0,92)),'bonnet':('hinge',(1,0,0),(-75,0)),'wiper_l':('hinge',(0,0,1),(-82,0)),'wiper_r':('hinge',(0,0,1),(-82,0)),'steering_wheel':('spin',(0,0,1),(-650,650))})
if __name__=='__main__': K=build(); K.v.fine=1.6; K.v.export(clean=2.0); [livery(K,k) for k in SCH]; meta(K)
