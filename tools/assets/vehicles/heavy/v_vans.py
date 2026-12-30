"""ambulance / police_van / delivery_van on the Andamio "Expreso" semi-bonneted van (original design).   python v_vans.py [ids]"""
import sys,time; from vk.cab import *; from vk.livery import *
TR,TW,RR=.355,.235,.2032; XW=.845; AY,AR_=.355,.412
CFG=dict(ambulance=dict(wb=3.66,h=2.66,rear=1.16,slide=(-.98,.24),model='Expreso XL'),police_van=dict(wb=3.66,h=2.52,rear=1.12,slide=(-.98,.24),model='Expreso'),delivery_van=dict(wb=3.26,h=2.38,rear=1.02,slide=(-.86,.26),model='Expreso'))
Wy=bs([(.05,.86),(.20,.925),(.32,.968),(.45,.990),(.70,1.000),(.98,1.004),(1.075,1.003,2),(1.105,.990,2),(1.30,.982),(1.6,.962),(2.0,.922),(2.4,.868),(2.8,.80)])
def shape(c):
    FZ,RZ=c['wb']/2,-c['wb']/2; hh=c['h']; zt=RZ-c['rear']
    Wz=bs([(zt-.3,-.045),(zt+.05,-.022),(zt+.7,0),(0,0),(FZ-.3,0),(FZ+.3,-.010),(FZ+.65,-.040),(FZ+1.1,-.115)])
    def W(y,z):
        w=Wy(y)+Wz(z)
        for cz in(FZ,RZ): d=np.hypot(z-cz,y-AY); w=w+.017*smoother(AR_+.105,AR_+.035,d)*smoother(AY+AR_+.22,AY+AR_*.3,y)
        w=w-.006*smoothstep(1.18,1.24,y)*smoothstep(hh-.32,hh-.38,y)*smoothstep(zt+.10,zt+.18,z)*smoothstep(FZ-1.02,FZ-1.10,z)   # shallow recessed upper panel
        return w
    Hz=bs([(zt-.3,hh-.10),(zt+.05,hh-.03),(zt+.6,hh),(-.4,hh+.01),(FZ-1.3,hh-.005),(FZ-.85,hh-.06),(FZ-.45,hh-.20),(FZ-.05,hh-.46),(FZ+.4,hh-.85)])
    def H(x,z):
        h=Hz(z)-.055*(np.abs(x)/.80)**2.6
        for k in(.20,.50): h=h+.0050*smoother(.085,.022,np.abs(np.abs(x)-k))*smoothstep(zt+.22,zt+.36,z)*smoothstep(FZ-1.25,FZ-1.42,z)
        return h
    Fy=bs([(.05,FZ+.70),(.18,FZ+.83),(.28,FZ+.915),(.38,FZ+.955),(.56,FZ+.968),(.66,FZ+.962),(.715,FZ+.925,2),(.85,FZ+.915),(1.02,FZ+.888),(1.12,FZ+.845),(1.19,FZ+.745),(1.27,FZ+.585),(1.325,FZ+.470),(1.37,FZ+.410),(1.6,FZ+.215),(1.85,FZ-.012),(2.05,FZ-.215),(2.25,FZ-.45),(2.5,FZ-.80),(2.8,FZ-1.25)])
    Ff=lambda x,y: Fy(y)-(.155+.035*smoothstep(1.1,1.5,y))*(np.abs(x)/.92)**2.7
    Ry=bs([(.05,zt+.06),(.22,zt+.010),(.33,zt-.040),(.40,zt-.062),(.50,zt-.062),(.565,zt-.045),(.60,zt+.004),(.70,zt+.006),(1.2,zt+.008),(1.8,zt+.030),(2.4,zt+.060),(2.9,zt+.085)]); Fr=lambda x,y: Ry(y)+.030*(np.abs(x)/.92)**4
    f=Body(W,H,Ff,Fr,rs=.115,rt=.115,rf=lambda x,y,z:.26-.10*smoothstep(1.1,1.6,y),rr=.060,p=2.4); return f,Ff,Fr,FZ,RZ,zt
def build(id):
    t0=time.time(); c=CFG[id]; f,Ff,Fr,FZ,RZ,zt=shape(c); hh=c['h']; amb,pol,dlv=[id==k for k in CFG]
    K=Kit(id,f,(-1.0,-.2,zt-.05),(1.0,hh+.02,FZ+.97),zf=lambda y:Ff(0*y,y),zr=lambda y:Fr(0*y,y)); S,v=K.S,K.v; X,Z=pillar(f,np.linspace(1.40,2.02,8)); lv=K.livery((-1.03,.26,zt-.07),(1.03,hh+.03,FZ+.98)); lv.aux('x1',1.6,.17,300); lv.aux('hood',1.72,.52,310); K.c=c; K.z=(FZ,RZ,zt); K.Ff=Ff
    ar=[(FZ,AY,AR_),(RZ,AY,AR_)]; K.cut('sill',lambda P,N:.31-P[:,1],None,kind='edge',r_in=0,r_out=.004)
    for n,(z,y,r) in zip('fr',ar): K.cut('arch_'+n,scirc(z,y,r),both_sides(),kind='edge',r_in=0,r_out=.005)
    yy=np.linspace(1.345,2.055,7); ws=Shape(rpoly([(-X(yy[0]),yy[0],.08)]+[(X(y),y,.09 if i in(0,6) else .5) for i,y in enumerate(yy)]+[(-X(y),y,.09 if i==0 else .5) for i,y in enumerate(yy[:0:-1])])); K.window('ws',ws,front(FZ-.9),frit=.04); S.cut('sunstrip',lambda P,N:P[:,1]-1.90,None,kind='mark')
    ze=lambda y: float(Z(y))-.085; z0,z1=FZ-.98,FZ+.34
    fd=Shape(rpoly([(z0,.36,.05),(FZ-.52,.36,.03),(FZ-.52,.80,0),(z1,.80,.05),(z1,1.12,.10),(ze(1.38),1.38,.10),(ze(1.75),1.75,.6),(ze(2.10),2.10,.11),(z0,2.10,.05)])); fd=Shape(fd.poly.difference(scirc(FZ,AY,AR_+.050).poly).buffer(-.02).buffer(.02))
    fw=SH((z0+.07,1.30,.04),(z1-.32,1.30,.05),(ze(1.42)-.075,1.42,.08),(ze(1.7)-.060,1.70,.6),(ze(2.00)-.070,2.00,.07),(z0+.07,2.00,.05)); s0,s1=c['slide']; s1=FZ-1.0-.03; s0=s1-1.22; sd=SH((s0,.36,.05),(s1,.36,.05),(s1,2.10,.05),(s0,2.10,.05)); K.sd=(s0,s1)
    sw=SH((s0+.10,1.30,.05),(s1-.10,1.30,.05),(s1-.10,1.96,.05),(s0+.10,1.96,.05)); rw=SH((zt+.26,1.30,.06),(s0-.12,1.30,.05),(s0-.12,1.96,.05),(zt+.30,1.96,.06))
    for s,k in((1,'l'),(-1,'r')): K.door_cuts('door_f'+k,s,fd,fw)
    K.door_cuts('door_rr',-1,sd,sw if not dlv else None); wins=[]
    if not dlv: K.window('win_ml',sw,side(1),.028); wins.append('win_ml')
    if pol: K.window('win_rl',rw,side(1),.028); K.window('win_rr',rw,side(-1),.028); wins+=['win_rl','win_rr']
    # nose
    bz=FZ-.2; K.cut('bonnet',SH((-.62,1.010,.05),(.62,1.010,.05),(.80,1.150,.08),(.79,1.300,.03),(-.79,1.300,.03),(-.80,1.150,.08)),front(bz)); K.cut('cowl',SH((-.77,1.305,.015),(.77,1.305,.015),(.765,1.340,.012),(-.765,1.340,.012)),front(bz),gap=.004,r=.002)
    hl=SH((.560,.765,.03),(.835,.790,.05),(.905,.900,.06),(.910,1.085,.05),(.800,1.120,.05),(.640,.985,.06)); gr=SH((-.520,.765,.03),(.520,.765,.03),(.590,.975,.03),(-.590,.975,.03)); K.cut('hl_l',hl,front(bz),r=.002); K.cut('hl_r',hl.mirror(),front(bz),r=.002); K.cut('grille',gr,front(bz),kind='edge',r_in=0,r_out=.004)
    K.cut('bumper_f',lambda P,N:np.minimum(.722-P[:,1],P[:,2]-(FZ+.10)),None,gap=.004); lo=SH((-.56,.375,.04),(.56,.375,.04),(.50,.520,.03),(-.50,.520,.03)); K.cut('intake',lo,front(bz),kind='edge',r_in=0,r_out=.006); fo=SH((.665,.400,.03),(.865,.410,.03),(.855,.510,.03),(.640,.520,.03)); K.cut('fog_l',fo,front(bz),kind='edge',r_in=0,r_out=.005); K.cut('fog_r',fo.mirror(),front(bz),kind='edge',r_in=0,r_out=.005)
    for s,k in((1,'l'),(-1,'r')): K.cut('fender_f'+k,(lambda s:lambda P,N:np.minimum(np.minimum(P[:,2]-(FZ-.515),1.292-P[:,1]),s*P[:,0]-.66))(s),None,gap=.004)
    # tail: barn doors
    yt=hh-.215; tl=SH((.010,.80,.02),(.115,.80,.02),(.115,1.42,.02),(.010,1.42,.02))
    bl=SH((.004,.635,.012),(.885,.635,.04),(.885,1.30,.4),(.840,yt,.07),(.004,yt,.012)); bw=SH((.085,1.32,.05),(.770,1.32,.05),(.745,1.94,.06),(.085,1.94,.05))
    for s,k in((1,'l'),(-1,'r')):
        K.cut('boot_'+k,bl if s>0 else bl.mirror(),rear(zt+.3),gap=.005,r=.0035); q=bl.off(-.022); S.cut('boot_'+k+'_in',q if s>0 else q.mirror(),rear(zt+.3),kind='mark')
        if not dlv: K.window('boot_'+k+'_w',bw if s>0 else bw.mirror(),rear(zt+.3),.03,body=False); q=bw.off(.012); S.cut('boot_'+k+'_wi',q if s>0 else q.mirror(),rear(zt+.3),kind='mark')
        K.cut('tl_'+k,tl if s>0 else tl.mirror(),wrap(zt+.10,.10,-1,xc=.90*s),r=.002)
    S.cut('tla',lambda P,N:1.12-P[:,1],None,kind='mark'); S.cut('tlb',lambda P,N:.935-P[:,1],None,kind='mark'); K.cut('bumper_r',lambda P,N:np.minimum(.590-P[:,1],(RZ-.40)-P[:,2]),None,gap=.004)
    # black lower cladding strip along the sides
    K.cut('strip',Shape(sg.box(zt+.13,.62,FZ-.30,.78)),both_sides(),gap=.002,r=.004); K.cut('fuel',srect(FZ-1.30,.90,FZ-1.09,1.05,.03),side(1),gap=.0035,r=.002)
    S.cut('floorline',lambda P,N:P[:,1]-.62,None,kind='mark'); [S.cut('archi_'+n,scirc(z,y,r+.003),both_sides(),kind='mark') for n,(z,y,r) in zip('fr',ar)]
    print(id,'cuts',len(S.F),round(time.time()-t0,1),flush=True)
    # ---- pieces
    o=K.out; K.panel([],'body','paint',o,depth={'sill':.03,'arch_f':.03,'arch_r':.03,'door_fl':.075,'door_fr':.075,'door_rr':.075,'boot_l':.06,'boot_r':.06,'*':.016})
    K.seal(['ws','hl_l','hl_r','bonnet','fuel']+wins); K.seal('cowl',keep=lambda P:P[:,1]>1.318); K.seal(['door_fl','door_fr','door_rr'],depth=.030,wi=.016,wo=.012); K.seal(['boot_l','boot_r'],depth=.026,wi=.016,wo=.012,keep=lambda P:np.abs(P[:,0])>.03)
    for k in 'lr':
        n='fender_f'+k; oth=[q for q in o if q not in(n,'strip')]; s=1 if k=='l' else -1; v.node(n,(s*.95,.70,FZ+.20)); K.panel([n],n,'paint',oth+['strip'],depth={'arch_f':.03,'sill':.03,'*':.016}); v.add(S.take([n,'strip'],oth,offset=.009,depth=.012),'plastic_black',n,lod=2); K.seal(n,depth=.016,out=oth,keep=lambda P:(P[:,1]>.33)&(np.hypot(P[:,2]-FZ,P[:,1]-AY)>AR_+.012))
    for s,k in((1,'l'),(-1,'r')):
        n='door_f'+k; hx=float(surf_x(f,1.0,z1))-.03; K.door_build(n,s,(s*hx,1.0,z1-.02),out=['strip']); v.add(S.take([n,'strip'],[],offset=.009,depth=.012),'plastic_black',n,lod=2); K.handle(n,s,1.155,z0+.14,L=.19); K.seal(n+'_w',node=n)
        P,N=K.on_side(1,1.36,FZ+.03); v.node('mirror_'+k,P[0]*np.array([s,1,1]),n); pieces(v,xfp(mirror_van(h=.36,w=.20,d=.11,arm=.13),at(P[0][0]-.004,P[0][1],P[0][2])),'mirror_'+k,mirror=s<0,lod=2)
        pieces(v,xfp([(rbox(.05,.022,.004,.002,1),'lens_amber')],frame(*[q[0] for q in K.on_side(s,.985,FZ+.40)])),'light_ind_s'+k,lod=0); v.nodes['light_ind_s'+k]['parent']='fender_f'+k
    P,N=K.on_side(-1,1.0,s1); v.node('door_rr',P[0]); K.door_build('door_rr',-1,P[0],win=not dlv,out=['strip']); v.add(S.take(['door_rr','strip'],[],offset=.009,depth=.012),'plastic_black','door_rr',lod=2); K.handle('door_rr',-1,1.155,s1-.14,L=.19)
    if not dlv: K.seal('door_rr_w',node='door_rr')
    v.add(extrude(rect(zt+.34,-.014,s0-.02,.014,.004,2),.014,.003,1).xf(at(float(-surf_x(f,1.13,(s0+zt)/2))+.004,1.13,0,ry=-90)),'steel','body',lod=1)
    v.add(S.take(['strip'],[q for q in o if q!='strip'],offset=.009,depth=.012),'plastic_black','body',lod=2)
    for w,g in(('win_ml','glass_rl'),('win_rl','glass_rl_2'),('win_rr','glass_rr_2')):
        if w in wins: v.node(g,S.take([w],[],rim=False).V.mean(0)); K.glaze(w,g,'glass_frost' if amb else 'glass_tint')
    v.node('glass_windshield',(0,1.7,FZ+.1)); K.glaze('ws','glass_windshield','glass'); v.node('bonnet',(0,1.30,FZ+.50)); K.panel(['bonnet'],'bonnet',aux=('hood',lambda P:(P[:,0]+.86,FZ+.96-P[:,2]))); K.panel(['cowl'],'body','plastic_black',depth=.02); K.panel(['fuel'],'body','paint',[],depth=.012)
    if not dlv: v.add(lv.uv_aux(S.take(['ws_c','sunstrip'],[],rim=False,offset=.0022,ang=.05,pos=.0004),'x1',(-.80,1.885)),'paint','glass_windshield',lod=2,uvok=True)
    # barn doors
    for s,k in((1,'l'),(-1,'r')):
        n='boot_'+k; P,N=K.on_front(s*.885,1.3,-1); v.node(n,P[0]); wo=[n+'_w'] if not dlv else []; K.panel([n],n,'paint',wo,depth={n:.03,'*':.014}); K.lining([n+'_in'],[n+'_wi'] if not dlv else [],.045,'plastic_grey',n,rim_d=.038)
        if wo: g='glass_b'+k; v.node(g,P[0],n); K.glaze(n+'_w',g,'glass_frost' if amb else 'glass_tint'); K.seal(n+'_w',node=n)
        for y in(.80,1.25,yt-.12): P,N=K.on_front(s*(float(surf_x(f,y,zt+.25))-.055),y,-1); q=P[0]+N[0]*.004; v.add(cyl(q-np.array([0,.045,0]),q+np.array([0,.045,0]),.011,10,.002),'steel','body',lod=0)
    K.seal('boot_r',depth=.026,wi=.016,wo=.012,node='boot_r',keep=lambda P:np.abs(P[:,0])<=.03)   # overlap strip between the two leaves moves with the right one
    z_=float(Fr(.05,1.10)); pieces(v,xfp(handle_pull(.20,.032,.042),at(-.10,1.13,z_-.002,ry=180,rz=90)),'boot_r',lod=1); pieces(v,xfp(plate(),at(.42,.80,float(Fr(.4,.8))-.002,ry=180)),'boot_l',lod=2); pieces(v,[(rbox(.34,.030,.035,.010,1,(.42,.905,z_-.012)),'plastic_black')],'boot_l',lod=1)
    pieces(v,xfp([(letters('ANDAMIO','BarlowCondensed-SemiBold',.045,track=.008),'chrome')],at(-.45,.82,float(Fr(.4,.8))-.001,ry=180)),'boot_r',lod=0); pieces(v,xfp(andamio_badge(.10),at(-.0,1.215,z_,ry=180)),'boot_l',lod=1) if 0 else None
    pieces(v,[(rbox(.40,.030,.026,.008,2,(0,yt+.055,float(Fr(0,yt+.05))-.004)),'lens_red'),(rbox(.36,.016,.010,.003,1,(0,yt+.055,float(Fr(0,yt+.05))-.006)),'em_brake')],'light_brake',lod=1)
    # bumpers
    v.node('bumper_f',(0,.5,FZ+.9)); bo=['intake','fog_l','fog_r','arch_f','sill']; bm='plastic_black' if dlv else 'paint'; S.cut('lip',lambda P,N:.365-P[:,1],None,kind='mark')
    if dlv: K.panel(['bumper_f'],'bumper_f','plastic_black',bo,depth={'*':.02,'sill':.05})
    else: K.panel(['bumper_f'],'bumper_f','paint',bo+['lip'],depth={'*':.02,'sill':.05}); K.panel(['bumper_f','lip'],'bumper_f','plastic_black',bo,depth={'*':.02,'sill':.05})
    v.node('bumper_r',(0,.4,zt)); K.panel(['bumper_r'],'bumper_r','plastic_black',['arch_r','sill','strip'],depth={'*':.03,'sill':.05},ang=.06); pieces(v,[(rbox(1.10,.008,.07,.003,1,(0,.592,zt-.018)),'checker')],'bumper_r',lod=1)
    for x in(-.72,.72): P,N=K.on_front(x,.45,-1); pieces(v,xfp([(rbox(.11,.032,.006,.003,1),'lens_red')],frame(P[0],N[0])),'bumper_r',lod=1)
    pieces(v,slats(lo,np.linspace(.402,.495,4),Ff,.028,.012,.022),'bumper_f',lod=1); v.add(backplate(-.6,.6,.35,.54,Ff,.075),'under','bumper_f',lod=2); pieces(v,slats(gr,(.795,.845,.895,.945),Ff,.030,.026,.012,mat='plastic_gloss'),'body',lod=1); v.add(backplate(-.62,.62,.74,1.0,Ff,.065),'under',lod=2)
    pieces(v,[(slats(gr,(.870,),Ff,.014,.007,.008)[0][0],'chrome')],'body',lod=1); P,N=K.on_front(0,.870); pieces(v,xfp(andamio_badge(.15),frame(P[0]+N[0]*.002,N[0])),'body',lod=2); pieces(v,xfp(plate(),frame((0,.610,float(Ff(0.,.61))+.001),(0,0,1))),'bumper_f',lod=2)
    for s,k in((1,'l'),(-1,'r')):
        L=S.take(['fog_'+k],[],rim=False); pieces(v,bowl(L,.05,.0,.93,(0,0,-1),'plastic_black'),'bumper_f',lod=1); pieces(v,xfp([(lathe([(0,.004),(.030,.003),(.040,-.001),(.043,-.006)],20),'lens_clear')]+reflector((0,0,-.004),.040,.03,(0,0,1),n=20),at(s*.755,.460,float(Ff(.755,.46))-.026)),'light_fog_'+k,lod=1)
        # head lamps: stacked reflector + projector, LED signature along the inner edge
        n='light_head_'+k; K.lamp('hl_'+k,n,depth=.10); z=lambda x,y: float(Ff(abs(x),y)); pieces(v,reflector((s*.715,.862,z(.715,.862)-.045),.055,.05)+projector((s*.812,.985,z(.812,.985)-.050),.042),n,lod=1)
        pa=np.array([[s*x,y,z(x,y)-.030] for x,y in((.585,.790),(.625,.870),(.665,.960),(.735,1.035),(.815,1.088),(.880,1.078))]); pieces(v,led_strip(spline_path(pa,14),.012,.007),n,lod=1); pa=np.array([[s*x,.795+.012*(x-.6),z(x,.80)-.034] for x in np.linspace(.60,.83,8)]); pieces(v,led_strip(pa,.012,.006,'em_ind'),'light_ind_f'+k,lod=1); v.nodes['light_ind_f'+k]['p']=np.array([s*.72,.80,FZ+.85])
        # tail lamps
        n='light_tail_'+k; T='tl_'+k; L=S.take([T],[],rim=False); v.node(n,L.V.mean(0)); d=(-s*.62,0,.78)
        for i,x,mt in(([T],['tla'],'lens_red'),([T,'tla'],['tlb'],'lens_amber'),([T,'tlb'],[],'lens_clear')): v.add(S.take(i,x,depth=.005),mt,n)
        pieces(v,bowl(L,.045,.003,.96,d,'plastic_gloss'),n,lod=1); cc=L.V.mean(0); M=frame(cc+np.array(d)*.030,(-d[0],0,-d[2]))
        for y,em,node in((1.345,'em_tail',n),(1.195,'em_brake','light_brake'),(1.025,'em_ind','light_ind_r'+k),(.865,'em_rev','light_reverse')):
            q=rbox(.070,.11,.006,.002,1).xf(M).tr(0,y-cc[1],0); v.node(node,(0,y,zt) if node in('light_brake','light_reverse') else q.V.mean(0)); v.add(q,em,node,lod=2)
    print(' skin',v.tris(),round(time.time()-t0,1),flush=True); cabin(K,id); chassis(K,id); wheels(K); {'ambulance':fit_amb,'police_van':fit_pol,'delivery_van':fit_dlv}[id](K)
    gl=['ws','door_fl_w','door_fr_w']+(['door_rr_w','boot_l_w','boot_r_w'] if not dlv else [])+wins
    K.lowpoly([('plastic_gloss',gl),(None,['arch_f','arch_r','sill']),('plastic_black',['bumper_r','grille','intake','strip']+(['bumper_f'] if dlv else [])),('chrome',['hl_l','hl_r']),('lens_red',['tl_l','tl_r'])],budget=430); return K
def wheels(K):
    v=K.v; FZ,RZ,_=K.z
    for n,z in(('f',FZ),('r',RZ)):
        for s,k in((1,'l'),(-1,'r')): cc=(s*XW,TR,z); wheel_node(v,f'wheel_{n}{k}',cc,wheel_steel(TR,TW,RR,brake='disc',nv=8,nn=5,x0=.030),s); K.low_wheel(f'wheel_{n}{k}',cc,TR,TW,RR)
        for s in(1,-1): pieces(v,xfp(caliper(.145,-.045,ang=200 if n=='f' else 340),at(XW,TR,z)),'body',lod=1,mirror=s<0)
FL=.66
def cabin(K,id):
    v,S=K.v,K.S; FZ,RZ,zt=K.z; n='interior'; v.node(n,(0,.7,0)); fp=sg.Polygon([(-.92,zt+.07),(.92,zt+.07),(.92,FZ+.55),(-.92,FZ+.55)]); s0,s1=K.sd; step=sg.box(-.945,s0+.06,-.70,s1-.06); cs=sg.box(-.945,FZ-.93,.945,FZ-.44).difference(sg.box(-.70,-9,.70,9)); fp=fp.difference(step).difference(cs)
    v.add(grid_floor(fp,FL),'floor',n,lod=1); v.add(grid_floor(fp,FL-.02,.6,down=True),'under',n,lod=2)
    for q,y,x0,x1 in((step,.46,-1,-.70),): v.add(grid_floor(q,y),'floor',n,lod=1); a,b=q.bounds[1],q.bounds[3]; v.add(rbox(.012,FL-y+.0,b-a,.003,1,(-.70,(FL+y)/2,(a+b)/2)),'plastic_black',n,lod=1); [v.add(rbox(.245,FL-y,.012,.003,1,(-.8225,(FL+y)/2,z)),'plastic_black',n,lod=1) for z in(a,b)]
    for s in(1,-1):
        q=sg.box(min(s*.70,s*.945),FZ-.93,max(s*.70,s*.945),FZ-.44); v.add(grid_floor(q,.48),'floor',n,lod=1); v.add(rbox(.012,.20,.49,.003,1,(s*.70,.57,FZ-.685)),'plastic_black',n,lod=1); [v.add(rbox(.245,.20,.012,.003,1,(s*.8225,.57,z)),'plastic_black',n,lod=1) for z in(FZ-.93,FZ-.44)]
    lo=['archi_f','archi_r','ws','boot_l','boot_r','door_fl','door_fr','door_rr']+[w for w in('win_ml','win_rl','win_rr') if w in S.cuts]; lin_front(K,1.345,FZ+.50); K.lining(['floorline','linf'],lo,.050,'plastic_white' if id=='ambulance' else 'plastic_light',n,rim_d=.040,where=lambda P,N:P[:,2]>zt+.03)
    v.mats['screen']=dict(v.mats['screen']); cab_front(v,n,FL,FZ-.60,w=1.78,xd=.46,xp=-.42,bench=.92,screen='console' if id!='delivery_van' else 'nav',yv=2.035,zv=FZ-.44,dashz=.10,extra=-.24,cowl=(K,1.345,FZ+.36,FZ+.50),belts=FZ-1.003)
    # bulkhead behind the seats
    P,N=K.on_side(1,np.linspace(FL,2.0,9),np.full(9,FZ-1.02)); xs=P[:,0]-.055; hh=K.c['h']; top_=[(x,float(surf_y(K.f,np.array([x]),np.array([FZ-1.02]))[0])-.055) for x in np.linspace(.70,-.70,9)]; pol=[(a,b) for a,b in zip(xs,P[:,1])]+top_+[(-a,b) for a,b in zip(xs[::-1],P[::-1,1])]
    from shapely import affinity; bh=sg.Polygon(pol).buffer(0); bh=bh.difference(sg.box(-.42,1.42,.42,1.86).buffer(.03)) ; m=extrude(bh.simplify(.003),.018,.002,1).tr(0,0,FZ-1.03); v.add(m,'plastic_white' if id=='ambulance' else 'plastic_grey',n,lod=1); v.add(extrude(sg.box(-.45,1.39,.45,1.89).buffer(.02).difference(sg.box(-.42,1.42,.42,1.86).buffer(.02)),.026,.004,1).tr(0,0,FZ-1.034),'rubber',n,lod=0); v.add(rbox(.88,.48,.004,0,0,(0,1.64,FZ-1.022)),'glass',n,lod=1)
def chassis(K,id):
    v=K.v; FZ,RZ,zt=K.z; n='body'; pieces(v,underframe(zt+.10,FZ+.75,y=.46,xr=.46,cross=(zt+.16,RZ+.75,-.3,.6,FZ+.45)),n,lod=1); pieces(v,rear_axle(RZ,TR,XW-.12),n,lod=1); v.add(cyl((.02,TR+.02,RZ+.24),(.0,.47,FZ-.75),.034,12),'under',n,lod=1)
    v.add(merge([rbox(1.0,.09,.14,.02,1,(0,TR-.06,FZ)),rbox(.46,.30,.95,.05,2,(0,.47,FZ-.05)),cyl((-XW+.12,TR,FZ),(XW-.12,TR,FZ),.022,10)]),'under',n,lod=1); v.add(rbox(1.86,.015,FZ-zt-.2,.003,1,(0,.54,(FZ+zt)/2-.1)),'under',n,lod=2)
    for s in(1,-1):
        for z in(FZ,RZ): pieces(v,wheel_house(z,AY,AR_+.012,.62,.965),n,lod=2,mirror=s<0)
        v.add(tube([(s*.66,TR,FZ),(s*.62,TR+.36,FZ-.03)],.032,10),'under',n,lod=0)
        for z in(FZ-.455,RZ-.455): v.add(rbox(.27,.28,.008,.003,1,(s*.83,.27,z)),'rubber',n,lod=1)
    pieces(v,exhaust([(-.28,.36,FZ-.4),(-.28,.31,FZ-1.2),(-.32,.31,RZ+.55),(-.46,.31,RZ+.2),(-.60,.33,zt+.35),(-.60,.30,zt+.03)],.028,((-.31,.32,-.1),(-.31,.32,-.75),.085)),n,lod=1); v.add(rbox(.46,.20,.85,.05,2,(.62,.40,-.05)),'under',n,lod=1)
    P,N=K.on_front(.46,1.322); Q,NQ=K.on_front(-.30,1.322); wiper_on(K,'wiper_l',P[0],N[0],(-.02,1.44),(-.02,1.445),.60); wiper_on(K,'wiper_r',Q[0],NQ[0],(-.70,1.44),(-.66,1.445),.55)
def roof_y(K,x,z): return float(surf_y(K.f,np.array([x]),np.array([z]))[0])
def bolted_bar(K,z,L,w=.30,h=.10,**k):
    v=K.v; y=min(roof_y(K,x,z+dz) for x in(0,L*.36) for dz in(-w/2,w/2)); top_=max(roof_y(K,x,z+dz) for x in(0,L*.36) for dz in(-w/2,w/2)); v.node('lightbar',(0,top_+.02,z)); pieces(v,xfp(lightbar(L,w,h,**k),at(0,top_+.012,z)),'lightbar',lod=2)
    for s_,c in zip((1,-1),k.get('colors',('em_blue','em_red'))): v.add_low(rbox(L*.44,h*.62,w*.86,0,0,(s_*L*.27,top_+.012+h*.62,z)),c,'lightbar')
    v.add_low(rbox(L*.98,h*.35,w*.8,0,0,(0,top_+.012+h*.17,z)),'plastic_black','lightbar')
    for x in(-L*.36,L*.36): v.add(rbox(.07,top_-y+.05,w*.7,.006,1,(x,(top_+y)/2-.01,z)),'plastic_black','lightbar',lod=1)
def fit_amb(K):
    v=K.v; FZ,RZ,zt=K.z; hh=K.c['h']; n='interior'; bolted_bar(K,FZ-1.02,1.30,colors=('em_red','em_red'))
    v.mats['glass_frost']['alphaMode']='blend'
    for s in(1,-1):   # rear beacons + side scene lamps
        y=roof_y(K,s*.70,zt+.22); v.node('beacon_'+('l' if s>0 else 'r'),(s*.68,y,zt+.22)); pieces(v,xfp([(lathe([(0,.088),(.040,.086),(.056,.072),(.062,.03),(.064,0)],20,'y'),'lens_red'),(cyl((0,-.03,0),(0,.004,0),.070,20,.004),'plastic_black'),(cyl((0,.012,0),(0,.066,0),.022,10,.004),'em_red')],at(s*.68,y+.012,zt+.22)),'beacon_'+('l' if s>0 else 'r'),lod=2)
        for z in(RZ-.62,.30): P,N=K.on_side(s,hh-.36,z); pieces(v,xfp([(rbox(.20,.085,.030,.012,2),'plastic_black'),(rbox(.165,.052,.012,.005,1,(0,0,.013)),'em_lamp')],frame(P[0]+N[0]*.012,N[0])),'light_work_'+('l' if s>0 else 'r'),lod=1)
    y=roof_y(K,0,-.55); v.add(rbox_div(.62,.10,.80,.045,3,(2,1,2),(0,y+.03,-.55)),'plastic_white','body',lod=2); v.add(rbox(.40,.012,.55,.004,1,(0,y+.082,-.55)),'plastic_grey','body',lod=0)
    # ward: stretcher (right), cabinets (left), attendant seat, monitor, oxygen, IV rail
    x=-.22; zc=RZ+.42; L=1.92; v.node('stretcher',(x,FL,zc)); q='stretcher'
    v.add(pad(.54,L,.085,.03,2,4,12,.010).rot('x',-90).tr(x,FL+.40,zc),'leather',q,lod=2); v.add(pad(.52,.30,.09,.04,2,4,4,.02).rot('x',-90).rot('x',-14).tr(x,FL+.485,zc-.76),'plastic_white',q,lod=1)
    for sx in(1,-1): rail(v,[(x+sx*.29,FL+.37,zc-L/2),(x+sx*.29,FL+.37,zc+L/2)],.016,'alu',q); rail(v,[(x+sx*.31,FL+.37,zc-.35),(x+sx*.31,FL+.60,zc-.30),(x+sx*.31,FL+.60,zc+.40),(x+sx*.31,FL+.37,zc+.45)],.010,'alu',q,f=.05)
    for a,b in((-1,1),(1,-1)): [v.add(tube([(x+sx*.24,FL+.34,zc+a*.62),(x+sx*.24,FL+.08,zc+b*.62)],.013,8),'plastic_yellow',q,lod=1) for sx in(1,-1)]
    for sx in(1,-1): [v.add(cyl((x+sx*.24-.018,FL+.065,zc+dz),(x+sx*.24+.018,FL+.065,zc+dz),.065,16,.006),'rubber',q,lod=1) for dz in(-.68,.68)]
    for dz in(-.45,.35): pieces(v,belt((x+.29,FL+.40,zc+dz),(x-.29,FL+.40,zc+dz),normal=(0,1,0),sag=-.095),q,lod=0)
    for z0,z1,y0,y1,d in((zt+.55,FZ-1.35,FL,FL+.86,.34),(zt+.55,FZ-1.35,FL+1.20,hh-.24,.26)):
        w=z1-z0; xx=.93-(.03 if y0<1 else .075); v.add(rbox(d,y1-y0,w,.012,2,(xx-d/2,(y0+y1)/2,(z0+z1)/2)),'plastic_white',n,lod=1); k=4
        for i in range(k): zz=z0+w*(i+.5)/k; v.add(rbox(.012,y1-y0-.06,w/k-.018,.006,1,(xx-d-.004,(y0+y1)/2,zz)),'plastic_light' if y0<1 else 'glass_tint',n,lod=0); v.add(rbox(.014,.014,.09,.004,1,(xx-d-.014,y1-.08 if y0<1 else y0+.07,zz)),'alu',n,lod=0)
    v.add(rbox(.36,.022,FZ-1.35-(zt+.55),.006,1,(.72,FL+.872,(zt+.55+FZ-1.35)/2)),'plastic_grey',n,lod=1); M=at(.60,FL+1.03,RZ+.85,ry=-90,rx=-12); v.add(rbox(.30,.24,.13,.018,2).xf(M),'plastic_light',n,lod=0); v.add(screen_quad(.20,.17,'patient').tr(-.03,.0,.0665).xf(M),'screen',n,lod=0)
    pieces(v,xfp(seat_bucket(.46,base=.30,h=.58,mat='leather'),at(-.22,FL,FZ-1.45,ry=180)),'seat_att',lod=1); v.nodes['seat_att']['p']=np.array([-.22,FL,FZ-1.45])
    for z in(zt+.33,): v.add(cyl((.72,FL+.04,z),(.72,FL+.84,z),.085,18,.03,3),'plastic_white',n,lod=1); v.add(cyl((.72,FL+.84,z),(.72,FL+.93,z),.022,10),'chrome',n,lod=0); v.add(rbox(.24,.03,.22,.006,1,(.76,FL+.55,z)),'steel',n,lod=0)
    rail(v,[(-.10,hh-.15,FZ-1.25),(-.10,hh-.19,FZ-1.30),(-.10,hh-.19,zt+.55),(-.10,hh-.15,zt+.50)],.014,'chrome'); [dome_lamp(v,.18,hh-.085,z,L=.60,w=.10) for z in(.35,-1.0,RZ-.35)]
def fit_pol(K):
    v=K.v; FZ,RZ,zt=K.z; hh=K.c['h']; n='interior'; bolted_bar(K,FZ-.98,1.36,colors=('em_red','em_blue'))
    for s in(1,-1):   # steel mesh over the side glass
        for w,(a,b) in((('win_ml' if s>0 else 'door_rr_w'),(K.sd[0]+.10,K.sd[1]-.10)),(('win_rl' if s>0 else 'win_rr'),(zt+.29,K.sd[0]-.12))):
            node='door_rr' if w=='door_rr_w' else 'body'; ys=np.linspace(1.33,1.93,7)
            for y in ys: zz=np.linspace(a+.02,b-.02,5); P,N=K.on_side(s,np.full(5,y),zz); v.add(tube(P+N*.022,.0045,5),'steel',node,lod=1)
            for z in np.linspace(a+.05,b-.05,9): yy=np.linspace(1.31,1.95,4); P,N=K.on_side(s,yy,np.full(4,z)); v.add(tube(P+N*.016,.0045,5),'steel',node,lod=1)
            for y in(1.31,1.95): zz=np.linspace(a+.01,b-.01,5); P,N=K.on_side(s,np.full(5,y),zz); v.add(sweep(P+N*.016,rect(-.010,-.006,.010,.006,.002,1),up=(1,0,0)),'plastic_black',node,lod=1)
        L=2.05; z0=zt+.42; x=s*.68; nn=f'seat_b{"l" if s>0 else "r"}'; z1=z0+(L if s>0 else L-.02); 
        if s<0: z1=min(z1,K.sd[0]-.02)
        v.node(nn,(x,FL,(z0+z1)/2)); k=max(2,int(round((z1-z0)/.48))); pieces(v,xfp([(m,t) for m,t in seat_bench(z1-z0,k,mat='leather',h=.50,base=.36,headrest=False,handle=False)],at(x,FL,(z0+z1)/2,ry=-90*s)),nn,lod=1)
        rail(v,[(s*.48,hh-.10,FZ-1.3),(s*.48,hh-.17,FZ-1.35),(s*.48,hh-.17,zt+.45),(s*.48,hh-.10,zt+.40)],.014,'chrome'); P,N=K.on_side(s,hh-.36,-.2); pieces(v,xfp([(rbox(.20,.085,.030,.012,2),'plastic_black'),(rbox(.165,.052,.012,.005,1,(0,0,.013)),'em_lamp')],frame(P[0]+N[0]*.012,N[0])),'light_work_'+('l' if s>0 else 'r'),lod=1)
    y=roof_y(K,.35,-.9); v.add(rbox(.34,.06,.46,.02,2,(.35,y+.02,-.9)),'plastic_white','body',lod=1); [dome_lamp(v,0,hh-.082,z,L=.40) for z in(.2,-1.4)]; Pt,Nt=K.on_top(-.55,-1.8); pieces(v,antenna(tuple(Pt[0]),.80,-12),'body',lod=0)
    # bull bar
    zf=float(K.Ff(0,.6)); rail(v,[(-.50,.40,zf-.02),(-.50,.42,zf+.075),(-.50,.86,zf+.070),(-.44,.98,zf+.045),(.44,.98,zf+.045),(.50,.86,zf+.070),(.50,.42,zf+.075),(.50,.40,zf-.02)],.026,'plastic_black','bumper_f',f=.07,k=10,lod=2); rail(v,[(-.50,.70,zf+.072),(.50,.70,zf+.072)],.020,'plastic_black','bumper_f',k=8)
def fit_dlv(K):
    v=K.v; FZ,RZ,zt=K.z; hh=K.c['h']; n='interior'; r=np.random.default_rng(4); z0,z1=zt+.40,FZ-1.25
    for y in(FL+.42,FL+.86,FL+1.26):   # racking on the left
        v.add(rbox(.42,.022,z1-z0,.004,1,(.66-(.04 if y>1.6 else 0),y,(z0+z1)/2)),'alu',n,lod=1); v.add(rbox(.012,.07,z1-z0,.003,1,(.45-(.04 if y>1.6 else 0),y+.03,(z0+z1)/2)),'alu',n,lod=0)
    for z in np.linspace(z0,z1,4): v.add(rbox(.035,1.30,.035,.004,1,(.45,FL+.65,z)),'alu',n,lod=1)
    for lv_,x0,yb,hmax in((0,.64,FL,.36),(1,.64,FL+.44,.36),(2,.64,FL+.88,.33),(3,-.62,FL,.55)):
        z=z0+.05
        while z<(z1 if x0>0 else K.sd[0])-.2:
            w,h,d=r.uniform(.16,.42),r.uniform(.12,hmax),r.uniform(.22,.38)
            if r.random()<.88: M=at(x0+r.uniform(-.02,.02),yb+h/2+.013,z+w/2,ry=r.uniform(-6,6)); v.add(rbox(d,h,w,.004,1).xf(M),'carton',n,lod=1); v.add(rbox(d+.0012,h+.0012,.048,0,0).xf(M),'plastic_light',n,lod=0)
            z+=w+r.uniform(.015,.07)
    [dome_lamp(v,0,hh-.082,z,L=.40) for z in(0,-1.2)]; v.add(rbox(1.30,.035,.05,.01,1,(-.0,FL+1.0,FZ-1.06)),'alu',n,lod=0)
# ---------------------------------------------------------------- liveries
W1=(1,1,1)
def bird(F,a,y,k,s,c1,c2,c3):
    """origami courier bird flying towards the reading direction (Vuela Vuela mark)"""
    f=F.sgn; T=lambda p:[(a+f*k*x,y+k*q) for x,q in p]; F.poly(T([(-.26,-.10),(.10,-.02),(-.02,-.17)]),c3); F.poly(T([(.10,-.02),(-.02,-.17),(.20,-.08)]),c1); F.poly(T([(.10,-.02),(.20,-.08),(.36,.01)]),c2); F.poly(T([(-.02,-.05),(-.24,.26),(.10,-.02)]),c2); F.poly(T([(.02,-.04),(.05,.32),(.17,-.045)]),c1)
def skew(F,z0,z1,y0,y1,col,k=.35,a=1.0): d=k*(y1-y0)/2; F.poly([(z0-d,y0),(z1-d,y0),(z1+d,y1),(z0+d,y1)],col,a)
def livery(K,id,var='a'):
    lv=K.lv.begin(); FZ,RZ,zt=K.z; hh=K.c['h']
    if id=='ambulance':
        c1,c2,c3=((hexc('#d2202b'),hexc('#ff6a1a'),hexc('#12306b')) if var=='a' else (hexc('#0c7f6b'),hexc('#c9e22b'),hexc('#0d3b4a')))
        for F in lv.sides():
            with F:
                F.poly([(zt-.2,.80),(FZ+.48,.80),(FZ+.60,1.02),(zt-.2,1.02)],c1); F.poly([(zt-.2,1.035),(FZ+.608,1.035),(FZ+.63,1.075),(zt-.2,1.075)],c2); F.poly([(FZ+.50,.60),(FZ+1.2,.60),(FZ+1.2,.69),(FZ+.55,.69)],c1)
                for i in range(28): z=zt+.02+i*.21; skew(F,z,z+.085,.80,1.02,W1,.7,.92) if (z<RZ-.42 or RZ+.42<z<FZ-.42) else None
                F.text('AMBULANCIA',zt+1.66,2.10,.165,'Barlow-Bold',c1,sx=1.05,track=.012); F.text('ATENCIÓN DE EMERGENCIAS',zt+1.66,2.025,.045,'BarlowCondensed-SemiBold',c3,track=.004)
                zc=zt+.62; yc=1.62   # original mark: heartbeat inside a rising sun
                F.circle(zc,yc,.215,c1); F.circle(zc,yc,.185,W1); q=1 if F.k=='r' else -1; pts=[(-.17,0),(-.09,0),(-.055,.045),(-.02,-.10),(.025,.12),(.06,-.03),(.085,0),(.17,0)]; F.poly([(zc+q*a,yc+b) for a,b in pts],c1,1,stroke=.024,close=False)
                F.text('MUNICIPALIDAD DE MIRAFLORES',-.25 if F.k=='l' else zt+1.02,.885 if 0 else 1.115,.040,'BarlowCondensed-Bold',c3,track=.003); F.text('UNIDAD 07',FZ-.62,1.14,.050,'BarlowCondensed-Bold',c3) if 0 else None
        with lv.face('f') as F: 
            F.rect(-1.1,.60,1.1,.69,c1)
        with lv.face('hood') as F: F.cv.c.save(); x0,y0=F.XY(.86,0); F.cv.c.translate(x0,0); F.cv.c.scale(-1,1); F.cv.c.translate(-x0,0); F.text('AMBULANCIA',.86,.17,.150,'Barlow-Bold',c1,sx=1.0,track=.010); F.cv.c.restore()
        with lv.face('b') as F: F.text('AMBULANCIA',0,2.06,.120,'Barlow-Bold',c1,track=.008); F.rect(-1.1,.93,1.1,1.10,c1); [F.poly([(x,.93),(x+.09,.93),(x+.21,1.10),(x+.12,1.10)],W1,.92) for x in np.arange(-1.1,1.0,.24)]; F.text('MANTENGA SU DISTANCIA',0,.70,.045,'BarlowCondensed-Bold',c3)
        with lv.face('x1') as F: F.rect(0,0,1.6,.17,c1); F.text('EMERGENCIA',.8,.040,.085,'Barlow-Bold',W1,track=.02)
        with lv.face('t') as F: F.circle(-.55,0,.40,W1); F.text('07',RZ+.1,-.20,.42,'Barlow-Bold',c1)
        return lv.finish(f'{id}_{var}',dirt=.55,wear=0,chips=.2,wheels=[(FZ,TR,.36),(RZ,TR,.36)],seed=7,film=.045)
    if id=='police_van':
        g=hexc('#0f3d2e'); d=hexc('#0b1f1a'); y=hexc('#e7c43a'); mun=var=='b'
        if mun: g,d,y=hexc('#0a3f8c'),hexc('#081c3f'),hexc('#f2b705')
        for F in lv.sides():
            with F:
                Q=[(FZ+1.1,.725),(FZ+.80,.725),(FZ+.52,.775),(FZ+.18,1.00),(FZ-.16,1.150),(FZ-.6,1.198),(-.6,1.165),(zt-.1,1.20)]; sh=lambda d:[(a,b+d) for a,b in Q]; F.band(Q,[(FZ+1.1,.2),(0,.2),(zt-.1,.2)],g,n=160); F.band(sh(.042),sh(.012),y,n=160)
                F.text('SERENAZGO' if mun else 'POLICÍA',(FZ-1.98) if F.k=='l' else (zt+1.35),.875,.205,'Barlow-Bold',W1,sx=1.10,track=.02); F.text('MUNICIPALIDAD DE MIRAFLORES' if mun else 'SEGURIDAD CIUDADANA',(FZ-1.98) if F.k=='l' else (zt+1.35),.815,.036,'BarlowCondensed-Bold',y,track=.004)
                F.text('105' if not mun else '700 0105',FZ-.60,.92,.10,'BarlowCondensed-Bold',y); 
                for i in range(int((FZ+.42-zt)/.16)): z=zt+.02+i*.16; F.poly([(z,.545),(z+.08,.545),(z+.12,.605),(z+.04,.605)],W1,.85)
                F.text('PV-204',zt+.55,hh-.29,.075,'BarlowCondensed-Bold',d)
        with lv.face('f') as F: F.rect(-1.1,.2,1.1,.725,g); F.rect(-1.1,.737,1.1,.767,y); 
        with lv.face('hood') as F: F.text('SERENAZGO' if mun else 'POLICÍA',.86,.17,.150,'Barlow-Bold',g,track=.014)
        with lv.face('b') as F: F.rect(-1.1,.2,1.1,1.20,g); F.rect(-1.1,1.21,1.1,1.24,y); F.text('SERENAZGO' if mun else 'POLICÍA',0,2.05,.105,'Barlow-Bold',g,track=.014); F.text('PV-204',-.45,1.02,.075,'BarlowCondensed-Bold',W1)
        with lv.face('x1') as F: F.rect(0,0,1.6,.17,g); F.text('SERENAZGO' if mun else 'POLICÍA',.8,.035,.095,'Barlow-Bold',W1,track=.02)
        with lv.face('t') as F: F.text('PV 204',-.6,-.22,.46,'Barlow-Bold',g)
        return lv.finish(f'{id}_{var}',dirt=.7,wear=0,chips=.35,wheels=[(FZ,TR,.36),(RZ,TR,.36)],seed=12,film=.055)
    c1,c2,c3=((hexc('#ff5a1f'),hexc('#ffd23f'),hexc('#26123f')) if var=='a' else (hexc('#c22747'),hexc('#ffe3b0'),hexc('#3b1020')))
    if var=='a':     # Vuela Vuela parcel service
        for F in lv.sides():
            q=1 if F.k=='r' else -1
            with F:
                Q=[(FZ+1.1,.62),(FZ+.62,.66),(FZ+.10,.93),(FZ-.6,1.05),(-.5,1.37),(zt+.55,1.86),(zt+.12,2.00),(zt-.2,2.00)]; sh=lambda d:[(a,b+d) for a,b in Q]; F.band(Q,[(FZ+1.1,.2),(0,.2),(zt-.2,.2)],c1,n=160); F.band(sh(.060),Q,c2,n=160)
                zc=-.55 if F.k=='l' else zt+1.05; F.text('vuela vuela',zc,1.22,.235,'Pacifico-Regular',W1,outline=c3,ow=.010); F.text('ENTREGAS QUE LLEGAN VOLANDO',zc,1.035,.052,'BarlowCondensed-Bold',W1,track=.004); F.text('vuelavuela.pe   ·   01 700 2424',zc,.925 if 0 else .915,.050,'BarlowCondensed-SemiBold',c2)
                zb,yb=(FZ-1.35,1.72); bird(F,zb,yb,1.25,-1 if F.k=='l' else 1,c1,c2,c3)
        with lv.face('b') as F: F.rect(-1.1,.2,1.1,2.00,c1); F.rect(-1.1,2.00,1.1,2.06,c2); F.text('vuela vuela',0,1.30,.150,'Pacifico-Regular',W1,outline=c3,ow=.008); F.text('¿CÓMO MANEJO?  01 700 2424',-.43,.705,.045,'BarlowCondensed-Bold',W1)
        with lv.face('hood') as F: F.text('vuela vuela',.86,.19,.120,'Pacifico-Regular',c1); F.rect(0,0,1.72,.012,c1)
        with lv.face('t') as F: F.text('vuela vuela',-.6,-.25,.42,'Pacifico-Regular',c1)
    else:            # Panadería Las Tres Marías
        for F in lv.sides():
            with F:
                F.rect(zt-.2,.2,FZ+1.2,.60,c1); F.poly([(zt-.2,.80),(FZ+.555,.80),(FZ+.575,.835),(zt-.2,.835)],c1); zc=-.55 if F.k=='l' else zt+1.05; F.circle(zc,1.55,.52,c2); F.circle(zc,1.55,.48,c1,stroke=.018); F.text('Las Tres Marías',zc,1.50,.150,'Lobster-Regular',c1); F.text('PANADERÍA · PASTELERÍA',zc,1.385,.040,'BarlowCondensed-Bold',c3,track=.004); F.text('DESDE 1968',zc,1.27,.034,'BarlowCondensed-SemiBold',c3)
                for i in(-1,0,1): F.poly(star(zc+i*.17,1.82-.03*abs(i),.055),c1)
        with lv.face('b') as F: F.rect(-1.2,.2,1.2,.60,c1); F.rect(-1.2,.80,1.2,.835,c1); F.text('Las Tres Marías',0,1.45,.150,'Lobster-Regular',c1); F.text('PAN CALIENTE A TODA HORA',0,1.32,.045,'BarlowCondensed-Bold',c3)
    return lv.finish(f'{id}_{var}',dirt=.75,wear=0,chips=.35,wheels=[(FZ,TR,.36),(RZ,TR,.36)],seed=21,film=.06)
def meta(K,id):
    v=K.v; FZ,RZ,zt=K.z; hh=K.c['h']; amb,pol,dlv=[id==k for k in CFG]; seats=[((.46,FL+.41,FZ-.60),0,'door_fl','driver'),((-.20,FL+.41,FZ-.60),0,'door_fr','front'),((-.64,FL+.41,FZ-.60),0,'door_fr','front')]
    if amb: seats+=[((-.22,FL+.44,FZ-1.45),180,'door_rr','bench')]
    if pol: seats+=[((s*.62,FL+.45,zt+.42+.24+i*.50),-90*s,'boot_l' if s>0 else 'boot_r','bench') for s in(1,-1) for i in range(4 if s>0 else 2)]
    white=[('blanco',(.80,.80,.79),100)]; J={'door_fl':('hinge',(0,1,0),(-68,0)),'door_fr':('hinge',(0,1,0),(0,68)),'door_rr':('slide',(0,0,-1),(0,1.15),dict(pop=[-.08,0,0])),'boot_l':('hinge',(0,1,0),(-170,0)),'boot_r':('hinge',(0,1,0),(0,170)),'bonnet':('hinge',(1,0,0),(-55,0)),'wiper_l':('hinge',(0,0,1),(-80,0)),'wiper_r':('hinge',(0,0,1),(-80,0)),'steering_wheel':('spin',(0,0,1),(-540,540))}
    if amb: J['stretcher']=('slide',(0,0,-1),(0,2.1))
    info.record(v,'Andamio',K.c['model'],'police' if pol else 'van',{'ambulance':2980,'police_van':2750,'delivery_van':2250}[id],TR,TW,(0,.86 if not dlv else .78,.10),role=id,seats=seats,hulls=[hull_skin(K,lambda P:P[:,1]<1.32),hull_skin(K,lambda P:P[:,1]>1.24)],
        eng=dict(peak=355,rpk=1900,idle=780,red=4300,diesel=True,flat=.55),gears=[4.99,2.61,1.52,1.0,.79],final=3.72,rev=4.65,drive='rwd',brake=7200,steer=37,susp=(.17,1.35 if not dlv else 1.45,.34),grip=.90,cd=.37,area=4.7 if not dlv else 4.1,exhaust=[(-.60,.30,zt+.02)],
        paints=white if not dlv else [('blanco',(.80,.80,.79),70),('plata',(.50,.51,.52),14),('amarillo',(.80,.52,.03),8),('gris',(.22,.225,.23),8),('crema',(.70,.62,.45),5),('celeste',(.20,.38,.55),4),('azul_marino',(.012,.035,.115),3),('rojo',(.38,.014,.012),3)],
        liveries={'ambulance':[('municipal','ambulance_a',70),('clinica','ambulance_b',30)],'police_van':[('policia','police_van_a',70),('serenazgo','police_van_b',30,dict(role='serenazgo'))],'delivery_van':[('vuela_vuela','delivery_van_a',65),('las_tres_marias','delivery_van_b',35)]}[id],
        sound=dict(type='diesel_van',cyl=4,**({} if dlv else dict(siren='ambulance' if amb else 'police'))),spawn={'ambulance':.12,'police_van':.10,'delivery_van':1.4}[id],price=95000,tank=80,joints=J,extra=dict(cargo=dict(min=[-.85,FL,zt+.1],max=[.85,hh-.12,FZ-1.05])))
if __name__=='__main__':
    for id in (sys.argv[1:] or CFG): K=build(id); K.v.fine=1.3; K.v.export(clean=1.3 if id=='delivery_van' else 1.7); [livery(K,id,k) for k in 'ab']; meta(K,id)
