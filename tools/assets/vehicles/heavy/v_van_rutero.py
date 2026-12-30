"""van_rutero - Andamio "Rutero" 14-seat combi (original design)"""
import sys,time; from vk.cab import *; from vk.livery import *
FZ,RZ=1.475,-1.475; TR,TW,RR=.327,.195,.1905; XW=.80
Wy=bs([(.05,.80),(.22,.865),(.36,.905),(.60,.922),(.90,.930),(1.06,.932),(1.115,.932,2),(1.14,.921,2),(1.25,.914),(1.5,.895),(1.8,.862),(2.05,.828),(2.5,.76)])
Wz=bs([(-2.8,-.04),(-2.45,-.016),(-1.8,0),(0,0),(1.1,0),(1.7,-.012),(2.1,-.035),(2.6,-.10)])
AR=[(FZ,.325,.375),(RZ,.325,.375)]
def W(y,z):
    w=Wy(y)+Wz(z)
    for (cz,cy,r) in AR: d=np.hypot(z-cz,y-cy); w=w+.014*smoother(r+.085,r+.03,d)*smoother(cy+r+.2,cy+r*.3,y)
    return w
Hz=bs([(-2.9,2.13),(-2.55,2.20),(-2.1,2.24),(-1.2,2.255),(0,2.255),(.7,2.235),(1.2,2.175),(1.6,2.08),(2.0,1.95)])
def H(x,z):
    h=Hz(z)-.055*(np.abs(x)/.75)**2.4
    for c in(.22,.44): h=h+.004*smoother(.045,.02,np.abs(np.abs(x)-c))*smoothstep(-2.35,-2.2,z)*smoothstep(.75,.6,z)
    return h
Fy=bs([(.05,2.34),(.20,2.41),(.30,2.475,2),(.40,2.495),(.60,2.50),(.665,2.50,2),(.70,2.475,2),(.85,2.455),(.93,2.43),(1.0,2.375),(1.10,2.24),(1.165,2.145),(1.20,2.085,1),(1.5,1.835),(1.8,1.575),(2.05,1.34),(2.4,1.0)])
Ff=lambda x,y: Fy(y)-(.13+.05*smoothstep(1.0,1.35,y))*(np.abs(x)/.85)**2.5
Ry=bs([(.05,-2.50),(.20,-2.545),(.27,-2.590),(.33,-2.625),(.43,-2.628),(.495,-2.620),(.535,-2.585),(.60,-2.565),(.9,-2.572),(1.18,-2.565),(1.24,-2.55),(1.7,-2.495),(2.1,-2.43),(2.5,-2.36)])
Fr=lambda x,y: Ry(y)+.055*(np.abs(x)/.85)**2.8
f=Body(W,H,Ff,Fr,rs=.12,rt=.12,rf=lambda x,y,z:.27-.13*smoothstep(1.0,1.45,y),rr=.10,p=2.4)
STEP_WELL=sg.box(-.9,-.36,-.60,.74)
def build():
    t0=time.time(); K=Kit('van_rutero',f,(-.93,-.2,-2.6),(.93,2.25,2.5),zf=lambda y:Ff(0*y,y),zr=lambda y:Fr(0*y,y)); S,v=K.S,K.v; X,Z=pillar(f,np.linspace(1.25,1.98,8)); lv=K.livery((-.95,.24,-2.63),(.95,2.27,2.51)); lv.aux('sol',1.60,.17,330); lv.aux('ruta',.62,.20,560); lv.aux('ruta2',.30,.20,560)
    K.cut('sill',lambda P,N:.27-P[:,1],None,kind='edge',r_in=0,r_out=.004)
    for n,(z,y,r) in zip('fr',AR): K.cut('arch_'+n,scirc(z,y,r),both_sides(),kind='edge',r_in=0,r_out=.005)
    yy=np.linspace(1.205,1.985,7); ws=Shape(rpoly([(-X(yy[0])+.0,yy[0],.07)]+[(X(y),y,.07 if i in(0,6) else .5) for i,y in enumerate(yy)]+[(-X(y),y,.07 if i==0 else .5) for i,y in enumerate(yy[:0:-1])])); K.window('ws',ws,front(.9),frit=.035); S.cut('sunstrip',lambda P,N:P[:,1]-1.80,None,kind='mark')
    ze=lambda y: float(Z(y))-.075
    fd=Shape(rpoly([(.80,.33,.05),(1.10,.33,.03),(1.10,.755,.0),(1.955,.755,.05),(1.955,1.0,.3),(ze(1.2),1.2,.12),(ze(1.6),1.6,.6),(ze(2.03),2.03,.10),(.80,2.03,.05)])); fd=Shape(fd.poly.difference(scirc(FZ,.325,.375+.055).poly).buffer(-.018).buffer(.018))
    fw=SH((.862,1.21,.04),(1.79,1.21,.05),(ze(1.60)-.055,1.60,.6),(ze(1.93)-.06,1.93,.06),(.862,1.93,.045)); mw=SH((-.36,1.21,.045),(.742,1.21,.045),(.742,1.93,.045),(-.36,1.93,.045)); rw=SH((-2.235,1.21,.06),(-.48,1.21,.045),(-.48,1.93,.045),(-2.13,1.93,.08)); sd=SH((-.42,.33,.05),(.795,.33,.05),(.795,2.03,.05),(-.42,2.03,.05))
    for s,k in((1,'l'),(-1,'r')): K.door_cuts('door_f'+k,s,fd,fw); K.window('win_r'+k,rw,side(s),.03)
    K.door_cuts('door_rr',-1,sd,mw); K.window('glass_ml_w',mw,side(1),.03)
    for s in(1,-1): K.cut('fender_f'+'lr'[s<0],Shape(scirc(FZ,.325,.4245).poly.intersection(sg.box(0,.0,3,.75))),side(s),gap=.004)
    # nose
    K.cut('bonnet',SH((-.70,.935,.05),(.70,.935,.05),(.735,1.148,.03),(-.735,1.148,.03)),front(1.6)); K.cut('cowl',SH((-.735,1.152,.02),(.735,1.152,.02),(.75,1.198,.015),(-.75,1.198,.015)),front(1.6),gap=.004,r=.002)
    hl=SH((.505,.735,.02),(.515,.865,.03),(.69,.918,.06),(.85,.905,.045),(.872,.80,.05),(.845,.735,.03)); gr=SH((-.475,.75,.02),(.475,.75,.02),(.487,.868,.02),(-.487,.868,.02)); K.cut('hl_l',hl,front(1.6),r=.002); K.cut('hl_r',hl.mirror(),front(1.6),r=.002); K.cut('grille',gr,front(1.6),kind='edge',r_in=0,r_out=.004)
    K.cut('bumper_f',lambda P,N:np.minimum(.684-P[:,1],P[:,2]-1.80),None,gap=.004); lo=SH((-.50,.345,.03),(.50,.345,.03),(.455,.500,.03),(-.455,.500,.03)); K.cut('intake',lo,front(1.6),kind='edge',r_in=0,r_out=.006); fo=SH((.575,.36,.03),(.80,.375,.03),(.795,.475,.035),(.555,.500,.03)); K.cut('fog_l',fo,front(1.6),kind='edge',r_in=0,r_out=.005); K.cut('fog_r',fo.mirror(),front(1.6),kind='edge',r_in=0,r_out=.005)
    # tail
    tg=SH((-.80,.585,.04),(.80,.585,.04),(.80,1.2,.5),(.728,2.07,.07),(-.728,2.07,.07),(-.80,1.2,.5)); K.cut('tailgate',tg,rear(-1.5),gap=.005,r=.0035); K.window('tgw',SH((-.70,1.27,.05),(.70,1.27,.05),(.652,1.93,.07),(-.652,1.93,.07)),rear(-1.5),.035,body=False)
    K.cut('bumper_r',lambda P,N:np.minimum(.557-P[:,1],-1.86-P[:,2]),None,gap=.004)
    tl=SH((.013,.80,.02),(.165,.80,.03),(.150,1.235,.03),(.013,1.225,.02))
    for s,k in((1,'l'),(-1,'r')): K.cut('tl_'+k,tl if s>0 else tl.mirror(),wrap(-2.42,.12,-1,xc=.80*s),r=.002); S.cut('tla_'+k,lambda P,N:.985-P[:,1],None,kind='mark') if s>0 else None
    S.cut('tlb',lambda P,N:.885-P[:,1],None,kind='mark')
    K.cut('strip',Shape(sg.box(-2.40,.805,1.93,.855)),both_sides(),gap=.002,r=.004); K.cut('fuel',srect(-1.02,.88,-.84,1.05,.025),side(1),gap=.0035,r=.002)
    S.cut('floorline',lambda P,N:P[:,1]-.60,None,kind='mark'); [S.cut('archi_'+n,scirc(z,y,r+.003),both_sides(),kind='mark') for n,(z,y,r) in zip('fr',AR)]
    print('cuts',len(S.F),round(time.time()-t0,1),flush=True)
    # ------------------------------------------------ skin pieces
    o=K.out; body=[c for c in o if c not in('strip','bumper_f','bumper_r')]
    K.panel([],'body','paint',o,depth={'sill':.03,'arch_f':.03,'arch_r':.03,'door_fl':.075,'door_fr':.075,'door_rr':.075,'tailgate':.06,'*':.016})
    K.seal(['ws','win_rl','win_rr','glass_ml_w','fuel','hl_l','hl_r','bonnet']); K.seal('cowl',keep=lambda P:P[:,1]>1.166); K.seal(['door_fl','door_fr','door_rr'],depth=.030,wi=.016,wo=.012); K.seal('tailgate',depth=.026,wi=.016,wo=.012); K.seal(['fender_fl','fender_fr'],depth=.013,keep=lambda P:(P[:,1]>.29)&(np.hypot(P[:,2]-FZ,P[:,1]-.325)>.40)); K.seal('tgw',node='tailgate')
    for s,k in((1,'l'),(-1,'r')):
        n='door_f'+k; hx=float(surf_x(f,1.0,1.95))-.03; K.door_build(n,s,(s*hx,1.0,1.93),out=['strip'],glass='glass_tint'); v.add(S.take([n,'strip'],[],offset=.007,depth=.010),'plastic_black',n,lod=2); K.handle(n,s,.965,.95); K.seal(n+'_w',node=n)
        P,N=K.on_side(1,1.235,1.70); v.node('mirror_'+k,P[0]*np.array([s,1,1]),n); pieces(v,xfp(mirror_van(),at(P[0][0]-.004,P[0][1],P[0][2])),'mirror_'+k,mirror=s<0,lod=2)
    v.node('door_rr',(-.93,1.1,.20)); K.door_build('door_rr',-1,(-.93,1.1,.20),out=['strip']); v.add(S.take(['door_rr','strip'],[],offset=.007,depth=.010),'plastic_black','door_rr',lod=2); K.handle('door_rr',-1,.965,.66); K.seal('door_rr_w',node='door_rr')
    v.add(extrude(rect(-1.92,-.012,-.46,.012,.004,2),.012,.003,1).xf(at(float(-surf_x(f,.735,-1.2))+.004,.735,0,ry=-90)),'steel','body',lod=1)  # slide rail
    v.node('glass_rl',(.9,1.5,-1.3)); v.node('glass_rr_2',(-.9,1.5,-1.3)); v.node('glass_rl_2',(.9,1.5,.2)); K.glaze('win_rl','glass_rl'); K.glaze('win_rr','glass_rr_2'); K.glaze('glass_ml_w','glass_rl_2')
    for s in(1,-1):    # aluminium divider of the sliding side windows
        for z in((-1.36,.19) if s>0 else (-1.36,)): yy=np.linspace(1.225,1.915,5); P,N=K.on_side(s,yy,np.full(5,z)); v.add(sweep(P-N*.001,rect(-.011,-.003,.011,.005,.002,1),up=(0,0,1)),'plastic_gloss','body',lod=1)
    v.add(S.take(['strip'],[c for c in body if c!='strip'],offset=.007,depth=.010),'plastic_black','body',lod=2)
    for s,k in((1,'l'),(-1,'r')): n='fender_f'+k; v.node(n,(s*.9,.5,FZ)); K.panel([n],n,'paint',['arch_f','sill','strip','bumper_f','door_f'+k],depth={'arch_f':.03,'*':.014})
    # windscreen, bonnet, cowl
    v.node('glass_windshield',(0,1.6,1.8)); K.glaze('ws','glass_windshield','glass'); v.add(lv.uv_aux(S.take(['ws_c','sunstrip'],[],rim=False,offset=.0022,ang=.05,pos=.0004),'sol',(-.80,1.79)),'paint','glass_windshield',lod=2,uvok=True); v.node('bonnet',(0,1.15,2.13)); K.panel(['bonnet'],'bonnet'); K.panel(['cowl'],'body','plastic_black',depth=.02)
    pieces(v,xfp([(lv.quad('ruta'),'paint')],at(-.36,1.335,1.80,rx=-42)),'interior',lod=2,uvok=True); pieces(v,xfp([(rbox(.64,.22,.006,.003,1,(0,0,-.005)),'plastic_white')],at(-.36,1.335,1.80,rx=-42)),'interior',lod=1); pieces(v,xfp([(lv.quad('ruta2'),'paint')],at(.10,1.335,1.80,rx=-42)),'interior',lod=2,uvok=True); pieces(v,xfp([(rbox(.31,.21,.005,.002,1,(0,0,-.004)),'plastic_white')],at(.10,1.335,1.80,rx=-42)),'interior',lod=1)
    # tailgate
    v.node('tailgate',(0,2.10,-2.36)); K.panel(['tailgate'],'tailgate','paint',['tgw'],depth={'tailgate':.03,'tgw':.014}); v.node('glass_rear',(0,1.6,-2.5),'tailgate'); K.glaze('tgw','glass_rear'); 
    S.cut('tg_in',tg.off(-.025),rear(-1.5),kind='mark'); S.cut('tgw_i',Shape(S.cuts['tgw'].shape.poly.buffer(.012)),rear(-1.5),kind='mark'); K.lining(['tg_in'],['tgw_i'],.05,'plastic_grey','tailgate',rim_d=.022)
    pieces(v,[(rbox(.62,.055,.045,.014,2,(0,1.165,-2.585)),'plastic_gloss'),(rbox(.20,.018,.02,.006,2,(0,1.135,-2.590)),'plastic_black')],'tailgate',lod=2); pieces(v,xfp(plate(),at(0,1.02,-2.584,ry=180)),'tailgate',lod=2); pieces(v,xfp([(letters('RUTERO','BarlowCondensed-SemiBold',.052),'chrome')],at(-.52,1.075,-2.560,ry=180)),'tailgate',lod=0); pieces(v,xfp([(letters('ANDAMIO','BarlowCondensed-SemiBold',.040,track=.006),'chrome')],at(.52,1.08,-2.560,ry=180)),'tailgate',lod=0); pieces(v,xfp(andamio_badge(.10),at(0,1.215,-2.553,ry=180,rx=4)),'tailgate',lod=1)
    # bumpers
    v.node('bumper_f',(0,.5,2.4)); bo=['intake','fog_l','fog_r','arch_f','sill']; S.cut('lip',lambda P,N:.335-P[:,1],None,kind='mark'); K.panel(['bumper_f'],'bumper_f','paint',bo+['lip'],depth={'*':.02,'sill':.05}); K.panel(['bumper_f','lip'],'bumper_f','plastic_black',bo,depth={'*':.02,'sill':.05})
    v.node('bumper_r',(0,.4,-2.5)); K.panel(['bumper_r'],'bumper_r','plastic_black',['arch_r','sill'],depth={'*':.03,'sill':.05})
    for x in(-.60,.60): P,N=K.on_front(x,.40,-1); pieces(v,xfp([(rbox(.13,.035,.006,.003,1),'lens_red')],frame(P[0],N[0])),'bumper_r',lod=1)
    pieces(v,[(rbox(.50,.008,.05,.003,1,(0,.538,-2.590)),'rubber')],'bumper_r',lod=0)
    pieces(v,slats(lo,np.linspace(.372,.478,4),Ff,.028,.012,.022),'bumper_f',lod=1); v.add(backplate(-.52,.52,.32,.52,Ff,.075),'under','bumper_f',lod=2)
    pieces(v,slats(gr,(.785,.832),Ff,.030,.020,.010,mat='plastic_gloss'),'body',lod=1); pieces(v,[(slats(gr,(.8085,),Ff,.012,.006,.012)[0][0],'chrome')],'body',lod=1); v.add(backplate(-.53,.53,.73,.89,Ff,.06),'under',lod=2)
    P,N=K.on_front(0,.809); pieces(v,xfp(andamio_badge(.115),frame(P[0]+N[0]*.0,N[0])),'body',lod=2)
    pieces(v,xfp(plate(),frame((0,.590,float(Ff(0.,.59))+.001),(0,.0,1))),'bumper_f',lod=2)
    for s,k in((1,'l'),(-1,'r')):
        L=S.take(['fog_'+k],[],rim=False); pieces(v,bowl(L,.05,.0,.93,(0,0,-1),'plastic_black'),'bumper_f',lod=1); pieces(v,xfp([(lathe([(0,.004),(.030,.003),(.040,-.001),(.043,-.006)],24),'lens_clear')]+reflector((0,0,-.004),.040,.03,(0,0,1)),at(s*.685,.427,float(Ff(.685,.427))-.026)),'light_fog_'+k,lod=1)
    # headlamps
    for s,k in((1,'l'),(-1,'r')):
        n='light_head_'+k; K.lamp('hl_'+k,n,depth=.085); z=lambda x,y: float(Ff(abs(x),y)); c=[(s*.605,.812),(s*.735,.822)]
        pieces(v,reflector((c[0][0],c[0][1],z(*c[0])-.040),.052,.045)+projector((c[1][0],c[1][1],z(*c[1])-.045),.036),n,lod=1)
        xs=np.linspace(.535,.815,9); pa=np.array([[s*x,.886+.013*np.sin((x-.53)/.3*1.6) if x<.7 else .899-(x-.7)*.05,z(x,.89)-.030] for x in xs]); pieces(v,led_strip(pa,.010,.006),n,lod=1)
        xs=np.linspace(.53,.83,9); pieces(v,led_strip(np.array([[s*x,.755,z(x,.755)-.032] for x in xs]),.012,.006,'em_ind'),'light_ind_f'+k,lod=1); v.nodes['light_ind_f'+k]['p']=np.array([s*.68,.755,2.38])
    # tail lamps
    for s,k in((1,'l'),(-1,'r')):
        n='light_tail_'+k; T='tl_'+k; L=S.take([T],[],rim=False); v.node(n,L.V.mean(0)); d=(-s*.45,0,.9)
        for i,x,mt in(([T],['tla_l','tlb'],'lens_red'),([T,'tla_l'],['tlb'],'lens_amber'),([T,'tlb'],[],'lens_clear')): v.add(S.take(i,x,depth=.005),mt,n)
        pieces(v,bowl(L,.045,.003,.96,d,'plastic_gloss'),n,lod=1); c=L.V.mean(0); M=frame(c+np.array(d)*.030,(-d[0],0,-d[2]))
        for y,em,node in((1.155,'em_tail',n),(1.055,'em_brake','light_brake'),(.935,'em_ind','light_ind_r'+k),(.842,'em_rev','light_reverse')):
            h=.075 if em!='em_ind' else .06; q=rbox(.105,h,.006,.002,1).xf(M); q=q.tr(0,y-c[1],0); v.node(node,(0,1.055,-2.5) if node=='light_brake' else (0,.84,-2.5) if node=='light_reverse' else q.V.mean(0)); v.add(q,em,node,lod=2)
    K.panel(['fuel'],'body','paint',[],depth=.012)
    print('skin',v.tris(),round(time.time()-t0,1),flush=True); interior(K); chassis(K); wheels(K)
    K.lowpoly([('plastic_gloss',['ws','door_fl_w','door_fr_w','door_rr_w','win_rl','win_rr','glass_ml_w','tgw']),(None,['arch_f','arch_r','sill']),('plastic_black',['bumper_r','grille','intake','strip']),('chrome',['hl_l','hl_r']),('lens_red',['tl_l','tl_r'])],budget=470)
    return K
def wheels(K):
    v=K.v
    for n,z,b in(('f',FZ,'disc'),('r',RZ,'drum')):
        for s,k in((1,'l'),(-1,'r')): c=(s*XW,TR,z); wheel_node(v,f'wheel_{n}{k}',c,wheel_steel(TR,TW,RR,brake=b),s); K.low_wheel(f'wheel_{n}{k}',c,TR,TW,RR)
        if b=='disc':
            for s in(1,-1): pieces(v,xfp(caliper(.135,-.045),at(XW,TR,z)),'body',lod=1,mirror=s<0)
def interior(K):
    v,S=K.v,K.S; n='interior'; v.node(n,(0,.6,0)); FL=.62; stepz=(STEP_WELL.bounds[1],STEP_WELL.bounds[3])
    fp=sg.Polygon([(-.86,-2.44),(.86,-2.44),(.86,1.98),(-.86,1.98)]).difference(STEP_WELL); v.add(grid_floor(fp,FL).box_uv(.5),'floor',n,lod=1); v.add(grid_floor(fp,FL-.02,.6,down=True),'under',n,lod=2)
    st=STEP_WELL; v.add(grid_floor(st,.40).box_uv(.5),'floor',n,lod=1); v.add(rbox(.012,.24,stepz[1]-stepz[0],.003,1,(-.600,.50,(stepz[0]+stepz[1])/2)),'plastic_black',n,lod=1); v.add(rbox(.02,.012,stepz[1]-stepz[0],.003,1,(-.608,.622,(stepz[0]+stepz[1])/2)),'alu',n,lod=1)
    for z in stepz: v.add(rbox(.32,.24,.012,.003,1,(-.745,.50,z)),'plastic_black',n,lod=1)
    lin_front(K,1.205,1.98); K.lining(['floorline','linf'],['archi_f','archi_r','ws','tailgate','door_fl','door_fr','door_rr','win_rl','win_rr','glass_ml_w'],.045,'plastic_light',n,rim_d=.035,where=lambda P,N:P[:,2]>-2.5)
    cab_front(v,n,FL,.96,fit=lambda x,y: surf_z(K.f,x,np.maximum(y,.80))-.040,cowl=(K,1.205,1.975,1.98),belts=.771)
    for i,(z,w,k,x) in enumerate([(.14,.94,2,.36),(-.60,1.24,3,.21),(-1.34,1.24,3,.21),(-2.05,1.62,4,0)]): nn=f'seat_r{i+1}'; v.node(nn,(x,FL,z)); pieces(v,xfp(seat_bench(w,k,base=.35),at(x,FL,z)),nn,lod=1)
    rail(v,[(-.34,2.18,.72),(-.34,2.06,.66),(-.34,2.06,-1.9),(-.34,2.18,-1.96)]); rail(v,[(-.62,.62,.70),(-.62,1.9,.70),(-.70,2.12,.70)],.015,f=.08)
    for z in(.2,-1.2): dome_lamp(v,0,2.182,z)
def chassis(K):
    v=K.v; n='body'
    pieces(v,underframe(-2.40,2.20,y=.40,xr=.42,cross=(-2.2,-1.0,-.2,.7,1.9)),n,lod=1); pieces(v,rear_axle(RZ,TR,XW-.10),n,lod=1); v.add(cyl((.02,TR+.02,RZ+.24),(.0,.42,.75),.032,12),'under',n,lod=1)
    v.add(merge([cyl((-XW+.10,TR-.02,FZ),(XW-.10,TR-.02,FZ),.030,10),rbox(.80,.10,.16,.02,1,(0,TR+.02,FZ)),rbox(.42,.34,.62,.05,2,(0,.44,1.25))]),'under',n,lod=1)
    for s in(1,-1):
        for z in(FZ,RZ): pieces(v,wheel_house(z,.325,.385,.60,.905),n,lod=2,mirror=s<0)
        v.add(tube([(s*.62,TR-.02,FZ),(s*.60,TR+.30,FZ-.03)],.030,10),'under',n,lod=0)
    pieces(v,exhaust([(-.25,.32,1.0),(-.25,.27,.3),(-.30,.27,-1.0),(-.42,.27,-1.35),(-.52,.30,-2.2),(-.52,.26,-2.60)],.024,((-.28,.28,-.1),(-.28,.28,-.65),.075)),n,lod=1); v.add(rbox(.42,.18,.70,.04,2,(.60,.36,-.35)),'under',n,lod=1)
    # The undertray must leave the lowered boarding step unobstructed.
    pan=sg.box(-.87,-2.375,.87,1.975).difference(STEP_WELL)
    v.add(extrude(pan,.015,.003,1,back_bevel=True).rot('x',90).tr(0,.4775,0),'under',n,lod=2)
    # Support the tread from below, all the way down to the sliding-door sill.
    x0,z0,x1,z1=STEP_WELL.bounds
    v.add(rbox(x1-x0-.003,.068,z1-z0-.003,.003,1,((x0+x1)*.5,.364,(z0+z1)*.5)),'under',n,lod=2)
    v.add(lathe([(.10,-.09),(.19,-.09),(.327,-.07),(.327,.07),(.19,.09),(.10,.06),(.0,.06)],24,'y').tr(0,.36,-2.02),'tyre',n,lod=0)
    for s in(1,-1):
        for z in(FZ-.415,RZ-.415): v.add(rbox(.24,.26,.008,.003,1,(s*.78,.24,z)),'rubber',n,lod=1)
    P,N=K.on_front(.42,1.178); P2_,N2=K.on_front(-.30,1.178)
    for (p,nn),nm,tx,bc in((((P[0]),N[0]),'wiper_l',(-.02,1.27),(-.02,1.275)),(((P2_[0]),N2[0]),'wiper_r',(-.66,1.27),(-.62,1.275))): wiper_on(K,nm,p,nn,tx,bc,.52)
    Pt,Nt=K.on_top(-.55,.95); pieces(v,antenna(tuple(Pt[0]),.50,-38),n,lod=0)
# ---------------------------------------------------------------- liveries
SCHEMES={'a':dict(c1='#d3202a',c2='#f5b800',c3='#17181c',code='27A',stops=['LARCO','AREQUIPA','TACNA'],firm='TRANSPORTES NUEVA NEBLINA',motto='LA ENGREÍDA DE LARCO',rear='SI VAS APURADO SAL TEMPRANO',f='BarlowCondensed-ExtraBoldItalic'),
 'b':dict(c1='#0d7a3f',c2='#8ad02f',c3='#0c2e5c',code='88',stops=['BENAVIDES','LARCO','CHORRILLOS'],firm='E.T. ALAS DEL MALECÓN',motto='REINA DEL MALECÓN',rear='DIOS CUIDA MI CAMINO',f='BarlowCondensed-ExtraBoldItalic'),
 'c':dict(c1='#1a4fb0',c2='#ff7a1a',c3='#0e1b44',code='14',stops=['ANGAMOS','PARDO','ÓVALO'],firm='EMPRESA LOS CHASQUIS DEL SUR',motto='EL CHASQUI VELOZ',rear='TODO LLEGA A SU PARADERO',f='BarlowCondensed-BlackItalic')}
def livery(K,k):
    q=SCHEMES[k]; lv=K.lv.begin(); c1,c2,c3=map(hexc,(q['c1'],q['c2'],q['c3'])); W1=(1,1,1)
    for F in lv.sides():
        with F:
            F.band([(2.6,.60),(1.2,.58),(-.4,.80),(-1.7,1.17),(-2.7,1.30)],[(2.6,.20),(0,.20),(-2.7,.20)],c1); F.band([(2.6,.655),(1.2,.635),(-.4,.855),(-1.7,1.225),(-2.7,1.36)],[(2.6,.60),(1.2,.58),(-.4,.80),(-1.7,1.17),(-2.7,1.30)],c2); F.band([(2.6,.690),(1.2,.668),(-.4,.888),(-1.6,1.225),(-2.0,1.33)],[(2.6,.665),(1.2,.645),(-.4,.865),(-1.6,1.20),(-2.0,1.30)],c3)
            F.band([(-2.75,2.30),(-2.2,2.30),(-1.0,2.10),(.4,2.30)],[(-2.75,1.95),(-1.6,2.00),(-.6,2.12),(.4,2.31)],c1); F.band([(-2.75,1.95),(-1.6,2.00),(-.6,2.12),(.4,2.31)],[(-2.75,1.90),(-1.6,1.955),(-.6,2.085),(.55,2.31)],c2)
            z0=.10; F.text(' · '.join(q['stops']),z0,1.085,.062,q['f'],c3,sx=.98)
            F.circle(-1.98,.92,.150,W1); F.circle(-1.98,.92,.150,c3,stroke=.012); F.text(q['code'],-1.98,.862,.115,'BarlowCondensed-BlackItalic',c1)
            F.text(q['firm'],.18,.405 if F.k=='l' else .445,.046,'BarlowCondensed-Bold',W1,sx=1.0); F.text(q['motto'],-1.2,2.035,.060,'Lobster-Regular',W1,outline=c3,ow=.006)
            F.text('ADULTO S/ 2.00   ESCOLAR S/ 1.00',1.45,1.095 if 0 else 1.10,.026,'BarlowCondensed-SemiBold',(.12,.12,.13)); 
            if F.k=='r': F.text('BAJA BAJA  ·  PIE DERECHO',.19,.375,.034,'BarlowCondensed-Bold',c2)
            for i in range(3): F.poly([(1.62-i*.09,.50),(1.68-i*.09,.50),(1.62-i*.09+.03,.43),(1.56-i*.09+.03,.43)],W1,.95) if 0 else None
    with lv.face('b') as F:
        R_=[(.96,1.335),(.88,1.262),(.76,1.09),(.50,.895),(.25,.82)]; up=lambda d,e: [(-x,y+(e if x>.6 else d)) for x,y in R_]+[(0,.80+d)]+[(x,y+(e if x>.6 else d)) for x,y in R_[::-1]]      # picks up the side stripe at the corners and swings down below the window
        F.band(up(0,0),[(-.96,.2),(0,.2),(.96,.2)],c1); F.band(up(.042,.058),up(0,0),c2); F.text(q['rear'],0,.635,.046,'BarlowCondensed-Bold',W1); F.text(q['stops'][0]+' - '+q['stops'][-1],0,.715,.050,q['f'],c2); F.text(q['firm'],0,2.09,.046,'BarlowCondensed-Bold',c1)
    with lv.face('f') as F:
        t=lambda y,d: [(-.95,y),(0,y-d),(.95,y)]      # same three stripes as on the sides, dipping towards the plate
        F.band(t(.602,.045),t(.24,0),c1); F.band(t(.657,.045),t(.602,.045),c2); F.band(t(.692,.045),t(.667,.045),c3)
    with lv.face('sol') as F: F.rect(0,0,1.6,.17,c1); F.rect(0,.010,1.6,.018,c2); F.text(q['motto'],.80,.052,.066,'Lobster-Regular',W1,outline=c3,ow=.006)
    with lv.face('ruta') as F: F.rect(0,0,.62,.20,hexc('#f7f3e6')); F.rect(.006,.006,.614,.194,c1,stroke=.007,r=.006); F.text(' '.join(q['stops'][:2]),.31,.112,.056,'BarlowCondensed-Bold',c1); F.text(q['stops'][2],.31,.028,.062,'BarlowCondensed-Bold',c3)
    with lv.face('ruta2') as F: F.rect(0,0,.30,.20,c2); F.text(q['code'],.15,.045,.115,'BarlowCondensed-BlackItalic',c3)
    return lv.finish(f'van_rutero_{k}',dirt=.80,wear=.10,chips=.45,wheels=[(FZ,.327,.33),(RZ,.327,.33)],streaks=[(-2.2,1.8,1.19)],seed=ord(k),film=.075)
def meta(K):
    v=K.v; info.record(v,'Andamio','Rutero','van',1980,TR,TW,(0,.72,.05),role='combi',
        seats=[((.42,1.03,.96),0,'door_fl','driver'),((-.18,1.03,.96),0,'door_fr','front'),((-.60,1.03,.96),0,'door_fr','front')]+[((x,1.05,z),0,'door_rr','bench') for z,xs in((.14,(.13,.59)),(-.60,(-.20,.21,.62)),(-1.34,(-.20,.21,.62)),(-2.05,(-.60,-.2,.2,.60))) for x in xs],
        hulls=[hull_skin(K,lambda P:P[:,1]<1.18),hull_skin(K,lambda P:P[:,1]>1.10)],eng=dict(peak=205,rpk=2600,idle=780,red=5200),gears=[4.45,2.62,1.52,1.0,.84],final=4.10,rev=4.2,drive='rwd',brake=5200,steer=38,susp=(.16,1.45,.30),grip=.88,cd=.42,area=3.4,exhaust=[(-.52,.26,-2.62)],
        paints=[('blanco',(.80,.80,.78),46),('crema',(.70,.62,.44),16),('celeste',(.22,.42,.60),10),('plata',(.52,.53,.54),8),('amarillo_palido',(.78,.62,.22),7),('verde_agua',(.25,.52,.44),5),('hueso',(.74,.70,.60),6),('gris',(.30,.31,.32),2)],
        liveries=[('27A','van_rutero_a',40),('88','van_rutero_b',32),('14','van_rutero_c',28)],sound=dict(type='petrol_van',cyl=4,rattle=.7),spawn=3.0,price=62000,tank=65,extra=dict(capacity=14,cobrador=dict(door='door_rr',pos=[-.66,.40,.30],yaw=-90)),
        joints={'door_fl':('hinge',(0,1,0),(-68,0)),'door_fr':('hinge',(0,1,0),(0,68)),'door_rr':('slide',(0,0,-1),(0,1.10),dict(pop=[-.075,0,0])),'tailgate':('hinge',(1,0,0),(0,88)),'bonnet':('hinge',(1,0,0),(-55,0)),'wiper_l':('hinge',(0,0,1),(-78,0)),'wiper_r':('hinge',(0,0,1),(-78,0)),'steering_wheel':('spin',(0,0,1),(-520,520))})
if __name__=='__main__':
    K=build(); K.v.stats(); K.v.export(clean=1.3); [livery(K,k) for k in SCHEMES]; meta(K)
