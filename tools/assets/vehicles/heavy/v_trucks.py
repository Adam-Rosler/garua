"""truck_carguero / garbage_truck - Andamio "Carguero" cab-over trucks (original design).   python v_trucks.py [ids]"""
import sys,time; from vk.cab import *; from vk.livery import *
CFG=dict(
 truck_carguero=dict(wb=4.20,hw=.995,nose=1.08,back=-.62,yb=.40,ybu=.82,yw=1.50,yr=2.36,FL=.94,TR=.385,TW=.225,RR=.2225,XW=.83,AR=.455,zs=2.08,ex=-.12,model='Carguero 75',tag='75',door=(1.62,.915),step=((2.70,2.99,.50,.80),),nn=6,rail=(.40,.73,.18)),
 garbage_truck=dict(wb=4.40,hw=1.215,nose=1.34,back=-.66,yb=.46,ybu=1.00,yw=1.80,yr=2.86,FL=1.24,TR=.51,TW=.285,RR=.2857,XW=1.03,AR=.590,zs=2.36,ex=-.04,model='Carguero 170',tag='170',door=(1.70,1.165),step=((2.93,3.36,.50,.74),(2.93,3.36,.82,1.06)),nn=10,rail=(.42,.93,.25)))
def shape(c):
    FZ=c['wb']/2; hw=c['hw']; zf,zr=FZ+c['nose'],FZ+c['back']; yb,ybu,yw,yr=c['yb'],c['ybu'],c['yw'],c['yr']; tr,ar=c['TR'],c['AR']
    Wy=bs([(yb-.15,hw-.085),(yb+.10,hw-.035),(ybu,hw-.008),(yw-.35,hw),(yw-.03,hw+.002,2),(yw+.03,hw-.006,2),(yw+.30,hw-.026),(yr-.18,hw-.075),(yr+.05,hw-.115),(yr+.3,hw-.18)])
    Wz=bs([(zr-.3,-.015),(zr+.15,-.004),(zr+.5,0),(zf-.9,0),(zf-.5,-.012),(zf-.15,-.04),(zf+.2,-.085)])
    W=lambda y,z: Wy(y)+Wz(z)+.016*smoother(ar+.085,ar+.03,np.hypot(z-FZ,y-tr))*smoother(tr+ar+.16,tr+ar*.3,y)
    Hz=bs([(zr-.3,yr-.06),(zr+.05,yr-.025),(zr+.5,yr),(zf-1.05,yr),(zf-.60,yr-.055),(zf-.30,yr-.17),(zf+.1,yr-.42)]); H=lambda x,z: Hz(z)-.06*(np.abs(x)/hw)**2.6
    Fy=bs([(yb-.2,zf-.08),(yb,zf+.015),(yb+.10,zf+.052),(ybu-.14,zf+.062),(ybu-.03,zf+.055,2),(ybu+.03,zf+.022,2),((ybu+yw)/2,zf+.014),(yw-.14,zf-.006),(yw-.02,zf-.034),(yw+.10,zf-.070),((yw+yr)/2,zf-.205),(yr-.14,zf-.40),(yr+.05,zf-.60),(yr+.3,zf-1.0)])
    Ff=lambda x,y: Fy(y)-(.15+.05*smoothstep(ybu,yw+.1,y))*(np.abs(x)/hw)**2.7; Fr=lambda x,y: zr+.03*(np.abs(x)/hw)**4+0*y
    f=Body(W,H,Ff,Fr,rs=.13,rt=.13,rf=.24,rr=.07,p=2.4); f.zc=FZ+.2; return f,FZ,zf,zr,Ff,Fr
def flat(o,u,v,nu,nv,n,**k):
    """tessellated rectangle o + a*u + b*v facing n"""
    o,u,v=map(lambda q:np.asarray(q,float),(o,u,v)); m=grid(np.array([[o+u*a+v*b for b in np.linspace(0,1,nv+1)] for a in np.linspace(0,1,nu+1)]),**k); return m if (m.N@np.asarray(n,float)).sum()>0 else m.flip()
def tape(v,s,x,y,z0,z1,node='body',h=.05,seg=.30):
    """red/white conspicuity tape along z"""
    n=int(round((z1-z0)/seg)); z=np.linspace(z0,z1,n+1)
    for i in range(n): v.add(flat((s*x,y-h/2,z[i]+.004),(0,0,z[i+1]-z[i]-.008),(0,h,0),1,1,(s,0,0)),'plastic_red' if i%2 else 'plastic_white',node,lod=1)
def build(id):
    c=CFG[id]; hv=id=='garbage_truck'; f,FZ,zf,zr,Ff,Fr=shape(c); RZ=-FZ; hw=c['hw']; TR,AR_=c['TR'],c['AR']; yb,ybu,yw,yr=c['yb'],c['ybu'],c['yw'],c['yr']; t0=time.time()
    K=Kit(id,f,(-hw,yb-.4,zr),(hw,yr,zf),R=.24 if not hv else .28,zf=lambda y:Ff(0*y,y),zr=lambda y:Fr(0*y,y)); S,v=K.S,K.v; K.c,K.id,K.FZ,K.RZ,K.zf,K.zr,K.Ff=c,id,FZ,RZ,zf,zr,Ff; X,Z=pillar(f,np.linspace(yw+.08,yr-.30,8),nx=.45)
    K.zb=-3.86 if not hv else -4.50; lv=K.livery((-1.24,yb-.02,K.zb-.03),(1.24,3.36,zf+.09)); fr=zf-.75
    # ---- cuts
    K.cut('sill',lambda P,N:yb-P[:,1],None,kind='edge',r_in=0,r_out=.004); K.cut('arch_f',scirc(FZ,TR,AR_),both_sides(),kind='edge',r_in=0,r_out=.006)
    yy=np.linspace(yw+.045,yr-.235,7); K.window('ws',Shape(rpoly([(-X(yy[0]),yy[0],.08)]+[(X(y),y,.08 if i in(0,6) else .5) for i,y in enumerate(yy)]+[(-X(y),y,.08 if i==0 else .5) for i,y in enumerate(yy[:0:-1])])),front(fr),frit=.045)
    d0,dy=c['door']; d0=FZ+c['back']+.30; ze=lambda y: float(Z(y))-.085; z1=ze(yw+.05); K.zdoor=z1; K.zpost=d0-.055
    K.cut('bumper_f',lambda P,N:np.minimum(ybu-P[:,1],P[:,2]-(zf-.17)),None,gap=.005); K.cut('lower',lambda P,N:np.minimum(np.minimum(dy-.008-P[:,1],(zf-.17)-P[:,2]),np.abs(P[:,0])-.45),None,gap=.005)
    dr=SH((d0,dy,.05),(z1+.015,dy,.05),(z1+.010,yw-.25,.4),(z1,yw+.05,.10),(ze(yw+.42),yw+.42,.6),(ze(yr-.20),yr-.20,.12),(d0,yr-.20,.06)); wn=SH((d0+.075,yw+.03,.05),(z1-.30,yw-.02,.06),(z1-.075,yw+.05,.05),(ze(yw+.42)-.072,yw+.42,.6),(ze(yr-.31)-.075,yr-.31,.07),(d0+.075,yr-.31,.05))
    for s,k in((1,'l'),(-1,'r')): K.door_cuts('door_f'+k,s,dr,wn,inset=.024)
    fz=lambda x,y: float(Ff(abs(x),y))
    if not hv:
        hl=SH((.575,.880,.03),(.590,1.040,.04),(.800,1.085,.06),(.945,1.060,.05),(.950,.900,.05),(.860,.872,.04)); gr=SH((-.53,.885,.03),(.53,.885,.03),(.545,1.055,.03),(-.545,1.055,.03)); mask=SH((-.70,1.165,.05),(.70,1.165,.05),(.73,1.325,.05),(-.73,1.325,.05)); cowl=SH((-.640,1.400,.02),(.640,1.400,.02),(.655,1.462,.015),(-.655,1.462,.015)); lo=SH((-.42,.475,.03),(.42,.475,.03),(.40,.60,.03),(-.40,.60,.03)); fo=SH((.56,.475,.03),(.80,.480,.03),(.79,.60,.03),(.54,.60,.03)); gy=(.925,.970,1.015)
    else:
        hl=SH((.660,.660,.04),(.675,.850,.05),(.900,.900,.06),(1.130,.875,.06),(1.140,.690,.05),(1.02,.645,.05)); gr=SH((-.76,1.090,.04),(.76,1.090,.04),(.82,1.520,.05),(-.82,1.520,.05)); mask=SH((-.90,1.575,.04),(.90,1.575,.04),(.91,1.690,.04),(-.91,1.690,.04)); cowl=SH((-.800,1.724,.02),(.800,1.724,.02),(.815,1.775,.015),(-.815,1.775,.015)); lo=SH((-.52,.535,.03),(.52,.535,.03),(.50,.66,.03),(-.50,.66,.03)); fo=SH((.70,.505,.03),(.98,.510,.03),(.97,.605,.03),(.69,.605,.03)); gy=np.linspace(1.135,1.475,6)
    K.cut('hl_l',hl,front(fr),r=.002); K.cut('hl_r',hl.mirror(),front(fr),r=.002); K.cut('grille',gr,front(fr),kind='edge',r_in=0,r_out=.005); K.cut('mask',mask,front(fr),gap=.003,r=.002); K.cut('cowl',cowl,front(fr),gap=.004,r=.002); K.cut('intake',lo,front(fr),kind='edge',r_in=0,r_out=.006); K.cut('fog_l',fo,front(fr),kind='edge',r_in=0,r_out=.005); K.cut('fog_r',fo.mirror(),front(fr),kind='edge',r_in=0,r_out=.005)
    for i,(a,b,y0,y1) in enumerate(c['step']): K.cut(f'step{i}',srect(a,y0,b,y1,.045),both_sides(),kind='edge',r_in=0,r_out=.008)
    S.cut('floorline',lambda P,N:P[:,1]-c['FL']+.02,None,kind='mark'); S.cut('archi_f',scirc(FZ,TR,AR_+.003),both_sides(),kind='mark'); st=[f'step{i}' for i in range(len(c['step']))]
    print(id,'cuts',len(S.F),round(time.time()-t0,1),flush=True)
    # ---- cab skin
    o=K.out; low=['bumper_f','lower','arch_f','sill','hl_l','hl_r','grille','mask','cowl','intake','fog_l','fog_r']+st; K.panel([],'body','paint',o,depth={'sill':.03,'arch_f':.03,'door_fl':.075,'door_fr':.075,'grille':.03,'*':.016})
    K.seal(['ws','hl_l','hl_r','mask','cowl']); K.seal(['door_fl','door_fr'],depth=.030,wi=.016,wo=.012); K.seal(['bumper_f'],depth=.014,keep=lambda P:P[:,1]>yb+.05)
    K.panel(['lower'],'body','plastic_black',['arch_f','sill']+st,depth={'arch_f':.05,'sill':.03,'*':.05}); K.panel(['mask'],'body','plastic_gloss',depth=.01); K.panel(['cowl'],'body','plastic_black',depth=.02); v.node('glass_windshield',(0,(yw+yr)/2,zf-.15)); K.glaze('ws','glass_windshield','glass')
    v.node('bumper_f',(0,(yb+ybu)/2,zf)); K.panel(['bumper_f'],'bumper_f','plastic_black' if not hv else 'paint',['intake','fog_l','fog_r','sill']+(['hl_l','hl_r'] if hv else []),depth={'*':.02,'sill':.05})
    for i,(a,b,y0,y1) in enumerate(c['step']):
        for s in(1,-1):
            x=float(surf_x(f,(y0+y1)/2,(a+b)/2)); bx=[flat((s*(x-.20),y0-.02,a-.02),(0,0,b-a+.04),(0,y1-y0+.04,0),3,2,(s,0,0)),flat((s*(x-.20),y1+.01,a-.02),(0,0,b-a+.04),(s*.16,0,0),3,1,(0,-1,0)),flat((s*(x-.20),y0-.01,a-.01),(0,y1-y0+.02,0),(s*.15,0,0),1,1,(0,0,1)),flat((s*(x-.20),y0-.01,b+.01),(0,y1-y0+.02,0),(s*.15,0,0),1,1,(0,0,-1))]; v.add(merge(bx).box_uv(.15),'plastic_black','body',lod=1); v.add(rbox(.17,.018,b-a-.01,.004,1,(s*(x-.105),y0+.012,(a+b)/2)).box_uv(),'checker','body',lod=1)
    for s,k in((1,'l'),(-1,'r')):
        n='door_f'+k; hx=float(surf_x(f,yw-.5,z1))-.03; K.door_build(n,s,(s*hx,yw-.4,z1-.01)); K.handle(n,s,yw-.17,d0+.14,L=.19); K.seal(n+'_w',node=n)
        # mirrors on a tube frame at the A pillar
        y0,y1=yw+.06,yr-.42; P,N=K.on_side(1,np.array([y0,y1]),np.array([z1+.05,ze(y1)+.05])); v.node('mirror_'+k,P[0]*np.array([s,1,1]),n); ox=.20 if not hv else .24; q=P[0]; r_=P[1]; zc=q[2]+.10
        mm=[(tube(fillet_path([q-N[0]*.01,q+np.array([ox*.8,-.02,.08]),np.array([q[0]+ox,y0+.10,zc]),np.array([q[0]+ox,y1+.02,zc]),r_+np.array([ox*.7,.05,.16]),r_-N[1]*.01],.06,4),.0125,8),'plastic_black')]; h=.34 if not hv else .46
        mm+=[(m.tr(q[0]+ox-.10-.10,(y0+y1)/2-.10+.03,zc),t) for m,t in mirror_van(h=h,w=.20 if not hv else .23,d=.085,arm=.10 if not hv else .085,cap='plastic_black')[:4]]; pieces(v,mm,'mirror_'+k,mirror=s<0,lod=2)
        pieces(v,xfp([(rbox(.075,.026,.010,.004,1),'lens_amber'),(rbox(.055,.012,.014,.002,1),'em_ind')],frame(*[q[0] for q in K.on_side(s,(.857 if not hv else 1.112),(2.845 if not hv else 3.145))])),'light_ind_s'+k,lod=0)
    # ---- nose details
    pieces(v,slats(gr,gy,Ff,.034,.018 if not hv else .026,.012,mat='plastic_gloss' if hv else 'plastic_black'),'body',lod=1); yg=gr.poly.bounds; v.add(backplate(yg[0]-.04,yg[2]+.04,yg[1]-.03,yg[3]+.03,Ff,.09),'under',lod=2); pieces(v,slats(lo,np.linspace(lo.poly.bounds[1]+.03,lo.poly.bounds[3]-.03,3),Ff,.028,.012,.022),'bumper_f',lod=1); yl=lo.poly.bounds; v.add(backplate(yl[0]-.04,yl[2]+.04,yl[1]-.03,yl[3]+.03,Ff,.08),'under','bumper_f',lod=2)
    ym=np.mean(mask.poly.bounds[1::2]); P,N=K.on_front(0,ym); pieces(v,xfp(andamio_badge(.13 if not hv else .10),frame(P[0]+N[0]*.002,N[0])),'body',lod=2)
    for x,t in((-.40,'ANDAMIO'),(.40,'CARGUERO')): P,N=K.on_front(x*(1.25 if hv else 1),ym-.022); pieces(v,drape(xfp([(letters(t,'BarlowCondensed-SemiBold',.046,track=.012),'chrome')],frame(P[0],N[0])),P[0],N[0],Ff),'body',lod=0)
    pieces(v,xfp([(letters(c['tag'],'BarlowCondensed-ExtraBoldItalic',.055),'chrome')],frame(*[q[0] for q in K.on_side(-1,yw-.36,d0+.18)])),'door_fr',lod=0); pieces(v,xfp([(letters(c['tag'],'BarlowCondensed-ExtraBoldItalic',.055),'chrome')],frame(*[q[0] for q in K.on_side(1,yw-.36,d0+.18)])),'door_fl',lod=0)
    pieces(v,xfp(plate(),frame((0,ybu-.11,fz(0,ybu-.11)+.001),(0,0,1))),'bumper_f',lod=2); P,N=K.on_front(.55 if not hv else .72,yw-.055); wiper_on(K,'wiper_l',P[0],N[0],(.03,yw+.105),(.03,yw+.110),.62 if not hv else .80); P,N=K.on_front(-.18,yw-.055); wiper_on(K,'wiper_r',P[0],N[0],(-.60,yw+.115),(-.55,yw+.118),.46 if not hv else .66)
    for s,k in((1,'l'),(-1,'r')):
        L=S.take(['fog_'+k],[],rim=False); pieces(v,bowl(L,.05,.0,.93,(0,0,-1),'plastic_black'),'bumper_f',lod=1); xc,yc=np.array(fo.poly.centroid.coords[0]); pieces(v,xfp([(lathe([(0,.004),(.030,.003),(.040,-.001),(.043,-.006)],20),'lens_clear')]+reflector((0,0,-.004),.040,.03,(0,0,1),n=20),at(s*xc,yc,fz(xc,yc)-.026)),'light_fog_'+k,lod=1)
        n='light_head_'+k; K.lamp('hl_'+k,n,depth=.095); b=hl.poly.bounds; w,h=b[2]-b[0],b[3]-b[1]; y=b[1]+h*.42; c1,c2=b[0]+w*.26,b[0]+w*.62; r=.058 if not hv else .068
        pieces(v,reflector((s*c1,y+.01,fz(c1,y)-.044),r,.05,n=22)+(projector((s*c2,y+.01,fz(c2,y)-.052),r*.72,n=20) if hv else reflector((s*c2,y+.01,fz(c2,y)-.052),r,.05,n=22)),n,lod=1); pa=np.array([[s*x,b[1]+h*.88+.03*(x-b[0]),fz(x,b[1]+h*.88)-.030] for x in np.linspace(b[0]+w*.10,b[0]+w*.80,9)]); pieces(v,led_strip(pa,.010,.006),n,lod=1)
        xx=np.linspace(b[0]+w*.80,b[2]-.030,6); Pa,Na=K.on_front(xx,np.full(6,b[1]+h*.45)); pa=(Pa-Na*.034)*np.array([s,1,1]); pieces(v,led_strip(pa,h*.40,.006,'em_ind'),'light_ind_f'+k,lod=1); v.nodes['light_ind_f'+k]['p']=pa.mean(0)
    zs_=zf-1.02
    for x in((-.62,0,.62) if not hv else (-.86,-.30,.30,.86)): y=float(surf_y(f,np.array([x]),np.array([zs_]))[0]); v.node('light_marker',(0,yr,zs_)); pieces(v,[(ellipsoid(.045,.022,.040,10,6,(x,y+.004,zs_)),'lens_amber'),(rbox(.05,.010,.03,.003,1,(x,y+.010,zs_)),'em_ind')],'light_marker',lod=1)
    print('skin',v.tris(),round(time.time()-t0,1),flush=True); interior(K); chassis(K); wheels(K); (compactor if hv else cargo_box)(K)
    K.lowpoly([('plastic_gloss',['ws','door_fl_w','door_fr_w']),(None,['arch_f','sill']),('plastic_black',['grille','intake','lower','mask']+([] if hv else ['bumper_f'])),('chrome',['hl_l','hl_r'])],budget=300); return K
def interior(K):
    v,S,c=K.v,K.S,K.c; n='interior'; hv=K.id=='garbage_truck'; FL=c['FL']; hw=c['hw']; v.node(n,(0,FL,K.FZ)); zr,zf=K.zr,K.zf
    fl=sg.box(-hw+.05,zr+.06,hw-.05,zf-.22); v.add(grid_floor(fl,FL,.25).box_uv(.5),'floor',n,lod=1); v.add(grid_floor(fl,FL-.03,.6,down=True),'under',n,lod=2); yg=c['yw']+.045; lin_front(K,yg,zf-.18); K.lining(['floorline','linf'],['ws','door_fl','door_fr','archi_f'],.045,'plastic_light',n,rim_d=.04)
    cab_front(v,n,FL,c['zs'],w=2*hw-.26,xd=.50 if not hv else .62,xp=-.40 if not hv else -.55,R=.215 if not hv else .235,bench=.86 if not hv else .95,cluster='cluster2',extra=c['ex'],yv=c['yr']-.24,zv=zf-.78,seath=.66 if not hv else .70,visor=True,fit=lambda x,y: surf_z(K.f,x,np.maximum(y,c['yb']+.05))-.050,cowl=(K,yg,K.zdoor+.035,zf-.18),belts=K.zpost)
    v.add(rbox(2*hw-.20,.30,.30,.02,1,(0,FL+.15,zr+.24)).box_uv(.15),'plastic_grey',n,lod=1); y=c['yr']-.09; dome_lamp(v,0,y,(zr+zf)/2-.2)
    for s in(1,-1): v.add(tube(fillet_path([(s*(hw-.135),c['yw']+.05,zf-.38),(s*(hw-.165),c['yw']+.08,zf-.42),(s*(hw-.185),c['yw']+.36,zf-.53),(s*(hw-.165),c['yw']+.40,zf-.52)],.02,3),.013,8),'plastic_black',n,lod=0)
def wheels(K):
    v,c=K.v,K.c; TR,TW,RR,XW=c['TR'],c['TW'],c['RR'],c['XW']; tk='tyre'
    for s,k in((1,'l'),(-1,'r')):
        for n,z,fr in(('wheel_f',K.FZ,True),('wheel_r',K.RZ,False)): p=(s*XW,TR,z); wheel_node(v,n+k,p,wheel_truck(TR,TW,RR,front=fr,nn=c['nn'],nv=8 if c['nn']>6 else 6,tread=tk),s); K.low_wheel(n+k,p,TR,TW,RR,mat='rim_white')
        p=(s*(XW-TW-.055),TR,K.RZ); wheel_node(v,f'wheel_r{k}_2',p,wheel_truck(TR,TW,RR,front=False,inner=True,n=24),s); v.nodes[f'wheel_r{k}_2']['extra']['twin']='wheel_r'+k
def chassis(K):
    v,c=K.v,K.c; n='body'; FZ,RZ=K.FZ,K.RZ; hv=K.id=='garbage_truck'; xr,yc,h=c['rail']; TR=c['TR']; XW=c['XW']; z0,z1=(K.zb+.10 if not hv else -2.95),K.zf-.30
    for s in(1,-1):   # C section rails
        v.add(outw(sweep([(s*xr,yc,z0),(s*xr,yc,z1)],P2([(-.035,-h/2),(.035,-h/2),(.035,-h/2+.008),(-.027,-h/2+.008),(-.027,h/2-.008),(.035,h/2-.008),(.035,h/2),(-.035,h/2)]).exterior.coords[:-1] if s<0 else P2([(.035,-h/2),(-.035,-h/2),(-.035,-h/2+.008),(.027,-h/2+.008),(.027,h/2-.008),(-.035,h/2-.008),(-.035,h/2),(.035,h/2)]).exterior.coords[:-1],up=(0,1,0),smooth=20)),'under',n,lod=2)
    v.add(merge([rbox(2*xr,h*.6,.07,.006,1,(0,yc,z)) for z in np.arange(z0+.05,FZ-.9,.95)]),'under',n,lod=1); pieces(v,rear_axle(RZ,TR,XW-.15,r=.07 if not hv else .09,diff=.18 if not hv else .24,ls=1.35),n,lod=1); v.add(cyl((.02,TR+.03,RZ+.3),(.0,yc-.02,FZ-.9),.045,12),'under',n,lod=1)
    v.add(merge([rbox(2*XW-.5,.11,.13,.02,1,(0,TR-.06,FZ)),cyl((-XW+.12,TR,FZ),(XW-.12,TR,FZ),.04,10),rbox(.62,.55,1.05,.06,2,(0,yc-.06,FZ+.10)),rbox(.40,.40,.70,.08,2,(0,yc-.08,FZ-.75)),rbox(2*c['hw']-.5,.012,1.5,.003,1,(0,c['FL']-.06,(K.zr+K.zf)/2))]),'under',n,lod=1)
    for s in(1,-1):
        for i in range(3): L=1.2*(1-.18*i); q=np.linspace(-L/2,L/2,9); v.add(sweep(np.stack([np.full(9,s*xr),TR+.05+.10*(2*q/1.2)**2-.013*i,FZ+q],1),rect(-.035,-.005,.035,.005,.002,1),up=(0,1,0)),'under',n,lod=0)
        pieces(v,wheel_house(FZ,TR,c['AR']+.012,.48 if not hv else .56,c['hw']-.03,n=16,a0=-6),n,lod=2,mirror=s<0)
        # rear mudguards over the twins with rubber flaps
        r=TR+.075; a=np.radians(np.linspace(18,162,13)); x0,x1=XW-c['TW']*1.5-.10,XW+c['TW']/2+.05; G=np.array([[[x,TR+r*math.sin(t),RZ+r*math.cos(t)] for t in a] for x in(x0,x1)]); g=grid(G,smooth=60); g=g if (g.N*(g.V-np.array([0,TR,RZ]))).sum()>0 else g.flip(); g=thicken(g,.012); v.add((g if s>0 else g.mirror()).box_uv(.15),'plastic_black',n,lod=1); w=x1-x0
        v.add(rbox(w,.36,.010,.003,1,(s*(x0+x1)/2,TR+.10,RZ-r-.02)),'rubber',n,lod=1); pieces(v,xfp([(letters('ANDAMIO','BarlowCondensed-Bold',.05,track=.008),'plastic_white')],at(s*(x0+x1)/2,TR+.02,RZ-r-.026,ry=180)),n,lod=0)
        # side underrun rails
        zA,zB=(1.25,-1.42) if not hv else (1.18,-1.35); xg=(1.05 if not hv else 1.17)
        for y in((.52,.76) if not hv else (.62,.86)): v.add(sweep([(s*xg,y,zA),(s*xg,y,zB)],rect(-.014,-.045,.014,.045,.006,2),up=(0,1,0)).box_uv(),'alu',n,lod=1)
        for z in np.linspace(zA-.15,zB+.15,3): v.add(rbox(.04,.46,.05,.004,1,(s*(xg-.035),.72 if not hv else .84,z)),'under',n,lod=1); v.add(rbox(.62,.05,.05,.004,1,(s*(xg-.33),.92 if not hv else 1.05,z)),'under',n,lod=0)
    # tank left, batteries + air tanks right, exhaust
    yt=yc-.14; v.add(rbox_div(.40,.42 if not hv else .56,.95,.07,3,(1,1,3),(.76,yt,.30)).box_uv(),'alu',n,lod=2)
    for z in(.02,.58): v.add(rbox(.42,.44 if not hv else .58,.045,.07,2,(.76,yt,z)).scale(1.012,1.012,1).tr(-.76*.012,-yt*.012,0),'plastic_black',n,lod=0)
    v.add(cyl((.90,yt+.20,-.05),(.90,yt+.27 if not hv else yt+.34,-.05),.045,16,.006,2),'plastic_black',n,lod=1); v.add(rbox(.36,.34,.52,.012,2,(-.74,yt,.62)),'plastic_black',n,lod=1); v.add(rbox(.38,.03,.54,.01,1,(-.74,yt+.18,.62)),'plastic_grey',n,lod=0)
    for dy,z in((.0,-.02),(.0,-.55)): v.add(cyl((-.72,yt+dy,z+.22),(-.72,yt+dy,z-.22),.115,18,.03,3),'steel',n,lod=1)
    pieces(v,exhaust([(-.30,yc-.22,FZ-.5),(-.34,yc-.24,.95),(-.36,yc-.24,-1.0),(-.60,yc-.26,-1.25),(-1.0 if not hv else -1.14,yc-.28,-1.32)],.045,((-.35,yc-.24,.80),(-.35,yc-.24,.05),.13)),n,lod=1)
def rear_lamp(v,s,k,x,y,z,w=.34,h=.125,node='body'):
    """horizontal truck lamp cluster: outer->inner amber, red, brake, reverse"""
    v.add(rbox(w+.02,h+.02,.055,.010,2,(s*x,y,z+.028)),'plastic_black',node,lod=2); q=w/4
    for i,(em,lens,nd) in enumerate((('em_ind','lens_amber','light_ind_r'+k),('em_tail','lens_red','light_tail_'+k),('em_brake','lens_red','light_brake'),('em_rev','lens_clear','light_reverse'))):
        cx=s*(x+w/2-q*(i+.5)); v.node(nd,(0,y,z) if nd in('light_brake','light_reverse') else (cx,y,z)); v.add(rbox(q-.008,h-.012,.004,.001,1,(cx,y,z-.004)),em,nd,lod=2); v.add(rbox(q-.002,h,.016,.005,2,(cx,y,z-.010)),lens,nd,lod=2)
def cargo_box(K):
    v,c=K.v,K.c; n='body'; x1,y0,y1,za,zb=1.10,.93,3.13,1.36,-3.84; zm,L=(za+zb)/2,za-zb
    v.add(merge([rbox(2.10,.08,.05,.004,1,(0,y0-.045,z)) for z in np.arange(za-.15,zb,-.52)]),'under',n,lod=1); v.add(flat((-x1+.04,y0-.004,za-.02),(2*x1-.08,0,0),(0,0,-L+.04),4,10,(0,-1,0)).box_uv(1.3),'wood',n,lod=2)
    # ribbed side sheets
    zz,hh=[za-.03],[0.0]
    for zc in np.arange(za-.20,zb+.10,-.30): zz+= [zc+.036,zc+.022,zc-.022,zc-.036]; hh+= [0,.009,.009,0]
    zz.append(zb+.03); hh.append(0.0); yy=np.r_[y0+.10,np.linspace(y0+.35,y1-.35,5),y1-.05]
    for s in(1,-1):
        m=grid(np.array([[[s*(x1-.014+h),y,z] for y in yy] for z,h in zip(zz,hh)]),smooth=20); v.add(m if m.N[:,0].mean()*s>0 else m.flip(),'paint',n,lod=3,face=True)
        v.add(rbox(.045,.115,L,.012,2,(s*(x1-.012),y0+.050,zm)).box_uv(),'alu',n,lod=2); v.add(rbox(.06,.075,L,.022,3,(s*(x1-.022),y1-.030,zm)).box_uv(),'alu',n,lod=2)
        for z in(za-.022,zb+.022): v.add(rbox(.065,y1-y0,.065,.024,3,(s*(x1-.022),(y0+y1)/2,z)).box_uv(),'alu',n,lod=2); v.add(rbox(.085,.085,.085,.024,2,(s*(x1-.026),y1-.030,z)),'plastic_black',n,lod=1)
        tape(v,s,x1+.0112,y0+.052,zb+.12,za-.14);
        for z in(1.05,-1.1,-3.2): P=(s*(x1+.011),y0+.105+.03,z); pieces(v,xfp([(rbox(.10,.032,.014,.004,1),'lens_amber'),(rbox(.08,.016,.018,.002,1),'em_ind')],frame(P,(s,0,0))),'light_marker',lod=1)
        for y in np.linspace(y0+.16,y1-.12,14):
            for z in(za-.075,zb+.075): v.add(lathe([(.0075,0),(.005,.0035),(0,.0042)],6).xf(frame((s*(x1-.0142),y,z),(s,0,0))),'alu',n,lod=0)
    v.add(flat((-x1+.03,y0+.02,za),(2*x1-.06,0,0),(0,y1-y0-.05,0),6,6,(0,0,1)),'paint',n,lod=3,face=True); v.add(rbox(2*x1-.05,.075,.06,.022,3,(0,y1-.03,za-.022)).box_uv(),'alu',n,lod=2); v.add(rbox(2*x1-.05,.10,.05,.012,2,(0,y0+.05,za-.014)).box_uv(),'alu',n,lod=1)
    xs=np.linspace(-x1+.03,x1-.03,7); zg=np.linspace(za-.03,zb+.03,14); g=grid(np.array([[[x,y1-.004+.022*(1-(x/x1)**2)+(.006 if i%2 else 0),z] for x in xs] for i,z in enumerate(zg)]),smooth=60); v.add(g if g.N[:,1].mean()>0 else g.flip(),'paint',n,lod=3,face=True)
    for x in(-.96,.96): v.node('light_marker',(0,y1,za)); pieces(v,xfp([(rbox(.11,.034,.016,.004,1),'lens_amber'),(rbox(.09,.018,.020,.002,1),'em_ind')],at(x,y1-.03,za+.010)),'light_marker',lod=1); pieces(v,xfp([(rbox(.11,.034,.016,.004,1),'lens_red'),(rbox(.09,.018,.020,.002,1),'em_tail')],at(x,y1-.045,zb-.012,ry=180)),'light_marker',lod=1)
    # inside of the box
    xi=x1-.045; v.add(flat((-xi,y0+.035,za-.04),(2*xi,0,0),(0,0,-L+.10),6,12,(0,1,0)).box_uv(1.3),'wood',n,lod=1); v.add(flat((-xi,y1-.06,za-.04),(2*xi,0,0),(0,0,-L+.10),4,8,(0,-1,0)),'plastic_white',n,lod=1); v.add(flat((-xi,y0+.03,za-.045),(2*xi,0,0),(0,y1-y0-.09,0),5,5,(0,0,-1)).box_uv(1.3),'wood',n,lod=1)
    for s in(1,-1): v.add(flat((s*xi,y0+.03,za-.04),(0,0,-L+.10),(0,y1-y0-.09,0),12,5,(-s,0,0)).box_uv(1.3),'wood',n,lod=1); [v.add(rbox(.02,.10,L-.14,.004,1,(s*(xi-.010),y,zm)).box_uv(),'alu',n,lod=0) for y in(y0+.75,y0+1.45)]
    # rear frame, doors, lock rods
    v.add(rbox(2*x1-.09,.10,.07,.012,2,(0,y1-.045,zb+.035)).box_uv(),'alu',n,lod=2); v.add(rbox(2*x1-.09,.10,.07,.012,2,(0,y0+.05,zb+.035)).box_uv(),'alu',n,lod=2); ya,yb=y0+.105,y1-.100; h=yb-ya; w=x1-.052
    for s,k in((1,'l'),(-1,'r')):
        nd='door_r'+k; v.node(nd,(s*(x1-.045),(ya+yb)/2,zb+.004)); P=rbox_div(w-.006,h,.040,.007,1,(3,5,1),(s*(w/2+.001),(ya+yb)/2,zb+.018)); v.add(P,'paint',nd,lod=3,face=True)
        for q in(rbox(.014,h,.020,.004,1,(s*.010,(ya+yb)/2,zb-.004)),rbox(w,.014,.018,.004,1,(s*w/2,ya+.004,zb-.003)),rbox(w,.014,.018,.004,1,(s*w/2,yb-.004,zb-.003)),rbox(.014,h,.018,.004,1,(s*(w-.004),(ya+yb)/2,zb-.003))): v.add(q,'rubber',nd,lod=1)
        for y in np.linspace(ya+.16,yb-.16,4): v.add(merge([rbox(.15,.055,.008,.003,1,(s*(w-.07),y,zb-.006)),cyl((s*(x1-.040),y-.034,zb-.012),(s*(x1-.040),y+.034,zb-.012),.011,10)]).box_uv(),'steel',nd,lod=1)
        xr=s*.22; v.add(cyl((xr,ya-.03,zb-.030),(xr,yb+.03,zb-.030),.0135,12),'chrome',nd,lod=1); v.add(merge([rbox(.07,.045,.026,.006,1,(xr,y,zb-.022)) for y in(ya+.10,ya+.62,ya+1.25,yb-.10)]).box_uv(),'steel',nd,lod=1); v.add(merge([rbox(.055,.05,.05,.008,1,(xr,y,zb-.012)) for y in(ya-.040,yb+.040)]).box_uv(),'steel',n,lod=1)
        v.add(sweep([(xr,ya+.44,zb-.032),(xr+s*.05,ya+.44,zb-.046),(xr+s*.30,ya+.44,zb-.040)],rect(-.011,-.005,.011,.005,.003,1),up=(0,1,0)),'steel',nd,lod=1); v.add(rbox(.05,.06,.03,.006,1,(xr+s*.27,ya+.44,zb-.018)).box_uv(),'steel',nd,lod=0); v.add(flat((s*(w-.010),ya+.01,zb+.0385),(-s*(w-.016),0,0),(0,h-.02,0),3,4,(0,0,1)).box_uv(1.3),'wood',nd,lod=1)
    # rear bumper, lamps, plate
    v.node('bumper_r',(0,.55,zb+.05)); v.add(rbox(2.12,.13,.07,.012,2,(0,.545,zb+.05)),'plastic_black','bumper_r',lod=2); [v.add(rbox(.07,.36,.05,.006,1,(x,.74,zb+.10)),'under','bumper_r',lod=1) for x in(-.40,.40)]
    for i in range(7): x=-.45+i*.15; v.add(flat((x-.072,.505,zb+.0145),(.144,0,0),(0,.08,0),1,1,(0,0,-1)),'plastic_red' if i%2 else 'plastic_white','bumper_r',lod=1)
    for s,k in((1,'l'),(-1,'r')): rear_lamp(v,s,k,.80,.545,zb+.012,node='bumper_r')
    pieces(v,xfp(plate(),at(0,.735,zb+.03,ry=180)),'bumper_r',lod=2); v.add(rbox(.34,.19,.012,.003,1,(0,.735,zb+.045)),'plastic_black','bumper_r',lod=1)
    # spare wheel under the frame tail
    q=[(m.rot('z',90).tr(0,.60,-3.10),t) for m,t in wheel_truck(c['TR'],c['TW']*.9,c['RR'],front=False,inner=True)]; pieces(v,q,n,lod=1); v.add(rbox(.9,.03,.05,.004,1,(0,.475,-3.10)),'steel',n,lod=0)
    # roof fairing: closed shell from the cab roof up to the box
    th=np.radians(np.linspace(-90,90,19)); zk=K.zr+.05; yt=y1-.13; R=[]
    for q in np.linspace(0,1,7):
        x=np.sign(th)*np.abs(np.sin(th))**.60*(.80-.06*q); z=zk+(K.zf-1.00-.50*q**1.6-zk)*np.abs(np.cos(th))**.60; b=surf_y(K.f,x,z)-.014; R.append(np.stack([x,b+(yt+.05*np.cos(th)**2-.05-b)*q,z],1))
    m=grid(np.array(R),smooth=50); m=m if m.N[len(m.N)//2,2]>0 else m.flip(); v.add(thicken(m,.014),'paint',n,lod=2,face='f'); [v.add(tube([(x,K.c['yr']-.04,zk+.02),(x,yt-.12,zk+.10)],.014,8),'plastic_black',n,lod=0) for x in(-.45,.45)]
    B=rbox(2*x1,y1-y0,L,0,0,(0,(y0+y1)/2,zm)); v.add_low(K.lv.uv(B),'paint',n); v.add_low(rbox(1.1,.35,5.6,0,0,(0,.72,-.9)),'under',n); v.add_low(rbox(2.1,.13,.07,0,0,(0,.545,zb+.05)),'plastic_black',n)
def compactor(K):
    v,c=K.v,K.c; n='body'; hw=1.205; y0,y1,za,zb=1.13,3.22,1.24,-2.74
    prof=rpoly([(hw-.045,y0,.05),(hw,y0+.55,1.2),(hw+.004,y0+1.15,1.4),(hw-.045,y1-.12,.14),(hw-.20,y1+.012,.25),(0,y1+.035,2.5),(-hw+.20,y1+.012,.25),(-hw+.045,y1-.12,.14),(-hw-.004,y0+1.15,1.4),(-hw,y0+.55,1.2),(-hw+.045,y0,.05)],4); prof=resample(prof,56,closed=True)
    zz=np.linspace(za,zb,13); m=grid(np.array([[[x,y,z] for x,y in prof] for z in zz]),False,True,smooth=50); m=m if (m.N*(m.V-np.array([0,2.1,0]))*np.array([1,1,0])).sum()>0 else m.flip(); v.add(m,'paint',n,lod=3,face=True)
    cap=poly_mesh(P2(prof)); v.add(cap.tr(0,0,za),'paint',n,lod=2,face=True); v.add(cap.flip().tr(0,0,zb),'paint',n,lod=1,face=True)
    for z in np.r_[za-.04,np.linspace(za-.72,zb+.70,4),zb+.05]:   # hoops
        w=.075 if abs(z-za)<.1 or abs(z-zb)<.1 else .055; ce=np.array([0,2.15]); d=unit(prof-ce); path=np.stack([prof[:,0]+d[:,0]*.012,prof[:,1]+d[:,1]*.012,np.full(len(prof),z)],1); q=sweep(path,rect(-.022,-w,.022,w,.010,1),closed=True,up=(0,0,1),smooth=40); v.add(q,'paint',n,lod=2,face=True)
    for s in(1,-1):
        for y in(y0+.05,y0+.92,y1-.20): xx=float(np.interp(y,*(lambda q:(q[np.argsort(q[:,1]),1],q[np.argsort(q[:,1]),0]))(prof[prof[:,0]>.4]))); v.add(rbox(.045,.075 if y>1.3 else .11,za-zb,.012,1,(s*(xx+.012),y,(za+zb)/2)),'paint',n,lod=2,face=True)
        tape(v,s,hw+.0265-.02,y0+.05,zb+.12,za-.10,h=.05); v.add(rbox(.09,.10,za-zb+.2,.01,1,(s*.42,y0-.045,(za+zb)/2)),'under',n,lod=1)
        for z in(.95,-.6,-2.4): pieces(v,xfp([(rbox(.10,.032,.014,.004,1),'lens_amber'),(rbox(.08,.016,.018,.002,1),'em_ind')],frame((s*(hw+.012),y0+.14,z),(s,0,0))),'light_marker',lod=1)
    v.add(rbox(1.7,.05,.22,.01,1,(0,1.95,za+.13)),'under',n,lod=0); v.add(rbox(.70,.46,.24,.03,2,(.55,1.55,za+.14)),'plastic_grey',n,lod=1); v.add(cyl((-.75,1.36,za+.17),(-.75,2.35,za+.17),.13,20,.03,3),'plastic_yellow',n,lod=1)
    for i,x in enumerate(np.linspace(-.35,.10,4)): v.add(tube(spline_path([(x,1.32,za+.05),(x+.02,1.75,za+.12),(x+.10,2.4,za+.06),(x+.12,y1-.1,za+.06)],14),.014,6),'rubber',n,lod=0)
    # ---------------- tailgate / hopper
    T='tailgate'; v.node(T,(0,3.20,zb)); X1=1.20; side_=[(zb-.03,1.00,.02),(-3.26,.74,.25),(-3.98,.76,.25),(-4.40,1.02,.10),(-4.47,1.17,.03),(-4.33,1.20,.05),(-4.05,2.30,.20),(-3.90,2.56,.20),(-3.50,3.14,.25),(-3.20,3.27,.15),(zb-.03,3.25,.02)]; poly=rpoly(side_,6)
    for s in(1,-1):
        e=zy_extrude(poly,.05,X1-.05,.008,1); v.add(e if s>0 else e.mirror(),'paint',T,lod=3,face=True)
        for a,b in(((-2.86,1.06),(-2.86,3.16)),((-3.35,.80),(-3.35,3.10)),((-3.35,2.35),(-4.02,2.18)),((-3.35,1.42),(-4.28,1.36))): p,q=np.array(a),np.array(b); v.add(sweep([(s*(X1+.018),p[1],p[0]),(s*(X1+.018),q[1],q[0])],rect(-.045,-.022,.045,.022,.010,1),up=(1,0,0)),'paint',T,lod=2,face=True)
        # lift cylinder body-roof -> tailgate, packer cylinder
        a=np.array([s*(X1+.05),3.02,-1.55]); b=np.array([s*(X1+.05),2.62,-3.22]); d=unit(b-a); v.add(cyl(a,a+d*.98,.045,16,.008,1),'plastic_black',n,lod=1); v.add(cyl(a+d*.98,b,.024,14),'chrome',n,lod=1); [v.add(rbox(.09,.13,.13,.02,1,tuple(q)),'steel',n if i==0 else T,lod=1) for i,q in enumerate((a,b))]
        a=np.array([s*(X1+.055),2.98,-3.46]); b=np.array([s*(X1+.055),1.62,-3.80]); d=unit(b-a); v.add(cyl(a,a+d*.80,.052,16,.008,1),'plastic_black',T,lod=1); v.add(cyl(a+d*.80,b,.028,14),'chrome',T,lod=1); [v.add(rbox(.08,.14,.14,.02,1,tuple(q)),'steel',T,lod=1) for q in(a,b)]; v.add(tube(spline_path([a+np.array([s*.03,-.1,.05]),a+np.array([s*.05,-.4,.16]),(s*(X1+.04),2.2,-3.05),(s*(X1+.04),2.9,-2.82)],14),.013,6),'rubber',T,lod=0)
        # crew step, grab rails
        v.add(rbox(.46,.035,.42,.006,1,(s*.93,.50,-4.36)).box_uv(),'checker',T,lod=2); [v.add(rbox(.04,.34,.04,.005,1,(s*x,.66,-4.20)),'under',T,lod=1) for x in(.76,1.10)]; rail(v,[(s*(X1+.005),1.36,-4.26),(s*(X1+.10),1.36,-4.32),(s*(X1+.10),2.16,-4.12),(s*(X1+.005),2.16,-4.06)],.016,'plastic_yellow',T)
    def sheet(zy,x,th,mat,out,lod=2,nx=6,face=None):
        zy=np.asarray(zy,float); m=grid(np.array([[[a,y,z] for z,y in zy] for a in np.linspace(-x,x,nx+1)]),smooth=40); c=np.array(out,float); m=m if (m.N@c).sum()>0 else m.flip(); v.add(thicken(m,th) if th else m,mat,T,lod=lod,face=face)
    belly=[(zb-.03,1.00),(-3.0,.86),(-3.26,.752),(-3.6,.742),(-3.98,.775),(-4.22,.90),(-4.40,1.03),(-4.47,1.17)]; hood=[(zb-.03,3.25),(-3.20,3.262),(-3.36,3.215),(-3.52,3.10),(-3.90,2.55),(-4.05,2.30)]; sheet(belly,X1-.045,.02,'paint',(0,-1,-.4),3,face=True); sheet(hood,X1-.045,.02,'paint',(0,1,-.4),3,face=True)
    inn=[(-4.45,1.185),(-4.30,1.04),(-4.0,.86),(-3.6,.80),(-3.2,.92),(-2.95,1.20),(-2.84,1.60)]; sheet(inn,X1-.055,0,'steel',(0,1,-.2),1,8); sheet([(-2.84,1.60),(-3.02,2.10),(-3.30,2.36),(-3.42,2.95)],X1-.055,0,'steel',(0,.2,-1),1,6); sheet([(-3.36,2.30),(-3.72,1.86),(-3.80,1.52)],X1-.10,.05,'paint',(0,.3,-1),1,6)   # hopper floor, packer panel, sweep blade
    v.add(cyl((-X1+.02,1.19,-4.44),(X1-.02,1.19,-4.44),.045,14),'steel',T,lod=1); [v.add(rbox(.10,.16,.08,.012,1,(x,2.02,-3.62)),'steel',T,lod=0) for x in(-.7,0,.7)]
    rng=np.random.default_rng(5)
    for i,(x,y,z,r,mt) in enumerate([(-.78,1.02,-3.95,.25,'plastic_gloss'),(-.35,1.00,-3.72,.27,'plastic_gloss'),(.10,1.03,-4.0,.24,'plastic_gloss'),(.55,1.02,-3.74,.28,'plastic_gloss'),(.90,1.06,-4.02,.21,'plastic_blue'),(-.10,1.24,-3.72,.22,'plastic_gloss'),(.38,1.22,-3.95,.17,'carton'),(-.60,1.24,-3.74,.20,'plastic_white')]):
        if mt=='carton': v.add(rbox(.38,.22,.30,.004,1).rot('y',25).rot('z',12).tr(x,y,z),mt,T,lod=0); continue
        b=ellipsoid(r*1.15,r*.80,r,14,10); ph=rng.random(6)*6.28; b=deform(b,lambda V,N: V*(1+.09*np.sin(V[:,[0]]*23/r*.25+ph[0])*np.sin(V[:,[2]]*19/r*.25+ph[1])+.06*np.sin(V[:,[1]]*31/r*.25+ph[2]+V[:,[0]]*9)),70); v.add(b.rot('y',float(ph[3]*57)).tr(x,y,z),mt,T,lod=0)
    # lamps, plate, control box, beacons, signs
    for s,k in((1,'l'),(-1,'r')):
        rear_lamp(v,s,k,.95,.93,-4.475+.02,w=.36,h=.12,node=T); v.add(rbox(.40,.16,.10,.008,1,(s*.95,.93,-4.40)),'plastic_black',T,lod=1)
        pieces(v,xfp(reflector((0,0,0),.055,.045,(0,0,1),n=20)+[(cyl((0,0,-.06),(0,0,-.004),.064,20,.01,2),'plastic_black')],at(s*.92,2.62,-3.96,ry=180,rx=-28)),'light_work_'+k,lod=1); v.nodes['light_work_'+k]['parent']=T
        for em,m2 in(('em_ind','lens_amber'),): v.node('beacon_'+k,(s*.95,3.27,-3.05),T); pieces(v,[(cyl((s*.95,3.25,-3.05),(s*.95,3.285,-3.05),.075,20,.006,1),'plastic_black'),(lathe([(.062,0),(.062,.07),(.052,.095),(.02,.108),(0,.110)],20,'y').tr(s*.95,3.285,-3.05),m2),(cyl((s*.95,3.29,-3.05),(s*.95,3.36,-3.05),.022,10),em)],'beacon_'+k,lod=1)
    v.add(rbox(.22,.34,.10,.012,2,(-(X1+.05),1.72,-3.98)).box_uv(),'plastic_yellow',T,lod=1)
    for i,m2 in enumerate(('plastic_red','plastic_black','plastic_blue')): v.add(cyl((-(X1+.05)-.112,1.82-.09*i,-3.98),(-(X1+.05)-.135,1.82-.09*i,-3.98),.024 if i==0 else .017,14,.004,1),m2,T,lod=0)
    pieces(v,xfp(plate(),at(0,.90,-4.352,ry=180,rx=-34)),T,lod=2); P=K.on_top(0,K.zf-1.30)[0][0]; v.node('lightbar',(0,P[1],P[2])); pieces(v,[(m.tr(0,P[1]-.004,P[2]),t) for m,t in lightbar(L=1.10,w=.24,h=.09,colors=('em_ind','em_ind'))],'lightbar',lod=1)
    B=rbox(2*hw,y1-y0,za-zb,0,0,(0,(y0+y1)/2,(za+zb)/2)); v.add_low(K.lv.uv(B),'paint',n); q=zy_extrude(np.array([p[:2] for p in side_]),2*X1,-X1,0,0); v.add_low(K.lv.uv(q),'paint',T); v.add_low(rbox(1.2,.4,5.2,0,0,(0,.92,-.5)),'under',n)
# ---------------------------------------------------------------- liveries
SCH={'truck_carguero':{'a':dict(kind='chasqui',n='SÚPER CHASQUI'),'b':dict(kind='fizz',n='Chicha Fizz'),'c':dict(kind='mud',n='MUDANZAS')},'garbage_truck':{'a':dict(c1='#2f8f4e',c2='#e9efe6',c3='#12402a',u='LP-14'),'b':dict(c1='#e7ebe8',c2='#1d7f8c',c3='#0e3b44',u='LP-07')}}
def leaf(F,x,y,r,col,sg_=1,vein=(1,1,1)):
    """pointed leaf with stalk and veins, tip up and towards the reading direction"""
    c,s=math.cos(.72),math.sin(.72); T=lambda a,b: (x+sg_*r*(a*c-b*s),y+r*(a*s+b*c)); t=np.linspace(0,1,33); w=.46*np.sin(np.pi*t**.80)**1.15; F.line(T(-1.42,-.10),T(-.95,0),col,r*.10); F.poly([T(2*a-1,h) for a,h in zip(t,w)]+[T(2*a-1,-h) for a,h in list(zip(t,w))[-2:0:-1]],col); F.line(T(-.98,0),T(.72,0),vein,r*.055)
    for a in(-.55,-.22,.11,.42): d=.26*(1-abs(a)*.5); [F.line(T(a,0),T(a+d*1.05,q*d),vein,r*.036) for q in(1,-1)]
def livery(K,k):
    q=SCH[K.id][k]; lv=K.lv.begin(); W1=(1,1,1); hx=hexc; c=K.c
    if K.id=='truck_carguero':
        za,zb,y0,y1=1.40,-3.92,.86,3.3; white=hx('#eef0ee')
        for F in lv.sides():
            with F:
                F.rect(zb,y0,za,y1,white)
                if q['kind']=='chasqui':
                    F.rect(zb,y0,za,y1,hx('#e4572e')); F.poly([(zb,y0),(za,y0),(za,1.55),(-.3,1.32),(-2.0,1.52),(zb,1.98)],hx('#7a1f14')); F.poly([(zb,2.02),(-2.0,1.56),(-.3,1.36),(za,1.59),(za,1.66),(-.3,1.43),(-2.0,1.63),(zb,2.10)],hx('#ffc93c'))
                    F.text('SÚPER',-1.24+.0,2.66,.20,'BarlowCondensed-BlackItalic',hx('#ffc93c'),track=.02); F.text('CHASQUI',-1.24,1.94,.56,'BarlowCondensed-BlackItalic',W1,outline=hx('#7a1f14'),ow=.03,track=.01); F.text('SÍ, SÍ, SÍ CHASQUI.',-1.02,1.655,.110,'Lobster-Regular',hx('#ffe9c2')); F.text('LLEVAMOS TU MERCADO CORRIENDO',-1.24,1.10,.085,'BarlowCondensed-Bold',W1,track=.012)
                    for i,(a,b) in enumerate(((2.55,.5),(2.36,.72),(2.17,.55))): sgn=-F.sgn; z0=(-2.95 if F.k=='l' else .55); F.line((z0-.0,b*0+a),(z0+sgn*b*.75*-1,a),hx('#ffc93c'),.045)
                elif q['kind']=='fizz':
                    F.rect(zb,y0,za,y1,hx('#4a1452')); F.poly([(zb,y0),(za,y0),(za,1.7),(.2,2.2),(-1.2,1.65),(-2.6,1.30),(zb,1.75)],hx('#c2185b')); r=np.random.default_rng(3)
                    for _ in range(70): z,y=r.uniform(zb,za),r.uniform(y0,y1); R=r.uniform(.012,.07); F.circle(z,y,R,W1,.16); F.circle(z,y,R,W1,.55,stroke=.006)
                    F.text('Chicha',-1.55,2.22,.50,'Pacifico-Regular',W1,outline=hx('#2a0a30'),ow=.03); F.text('FIZZ',-.60,1.55,.52,'BarlowCondensed-BlackItalic',hx('#ffd23f'),outline=hx('#2a0a30'),ow=.03,track=.02); F.text('MORADA. CON GAS. ES EL FUTURO.',-1.24,1.14,.10,'BarlowCondensed-Bold',W1,track=.01)
                else:
                    F.text('MUDANZAS',-1.24,2.46,.34,'BebasNeue-Regular',hx('#1d3557'),track=.03); F.text('Puente Sol',-1.24,2.02,.27,'Lobster-Regular',hx('#b23a2e')); F.text('LOCAL  ·  NACIONAL  ·  EMBALAJE  ·  PIANOS CON CARIÑO',-1.24,1.76,.075,'BarlowCondensed-Bold',hx('#1d3557')); F.text('PREGUNTE POR DON BETO   01 700 0184',-1.24,1.50,.105,'BarlowCondensed-Bold',hx('#1d3557')); F.rect(zb,1.20,za,1.235,hx('#b23a2e'))
                z=1.88; F.text({'chasqui':'SÚPER CHASQUI','fizz':'CHICHA FIZZ S.A.','mud':'MUDANZAS PUENTE SOL'}[q['kind']],z+.56,1.185,.066,'BarlowCondensed-Bold',hx('#2a2d33')); F.text('CARGA ÚTIL 4 100 kg   TARA 3 300 kg',z+.56,1.105,.036,'BarlowCondensed-SemiBold',hx('#2a2d33'))
        with lv.face('b') as F:
            bg=dict(chasqui='#e4572e',fizz='#4a1452',mud='#eef0ee')[q['kind']]; F.rect(-1.3,y0,1.3,3.4,hx(bg)); tc=hx('#1d3557') if q['kind']=='mud' else W1
            for x in(-.55,.55):
                if q['kind']=='chasqui': F.text('CHASQUI',x,2.10,.22,'BarlowCondensed-BlackItalic',W1,sx=.86); F.text('SÚPER',x,2.38,.09,'BarlowCondensed-BlackItalic',hx('#ffc93c'))
                elif q['kind']=='fizz': F.text('Chicha',x,2.26,.20,'Pacifico-Regular',W1); F.text('FIZZ',x+.05,1.98,.21,'BarlowCondensed-BlackItalic',hx('#ffd23f'))
                else: F.text('Puente Sol',x,2.15,.13,'Lobster-Regular',hx('#b23a2e')); F.text('01 700 0184',x,1.95,.10,'BarlowCondensed-Bold',tc)
            F.text('¿CÓMO MANEJO? 01 700 0142',-.55,1.18,.050,'BarlowCondensed-Bold',tc); F.rect(.30,1.14,.80,1.26,hx('#f4c20d'),r=.01); F.text('CARGA ANCHA NO',.55,1.18,.045,'BarlowCondensed-Bold',hx('#1b1b1b')) if q['kind']=='mud' else F.text('MÁX 80 KM/H',.55,1.178,.050,'BarlowCondensed-Bold',hx('#1b1b1b'))
        with lv.face('f') as F:
            F.rect(-1.3,2.42,1.3,3.4,hx(dict(chasqui='#e4572e',fizz='#4a1452',mud='#eef0ee')[q['kind']])); F.text(q['n'] if q['kind']!='mud' else 'Puente Sol',0,2.66,.12,'BarlowCondensed-BlackItalic' if q['kind']!='mud' else 'Lobster-Regular',W1 if q['kind']!='mud' else hx('#1d3557')); F.poly([(-.66,2.30),(.66,2.30),(.60,2.98),(-.60,2.98)],hx('#eef0ee')) if q['kind']=='mud' else None
        with lv.face('t') as F: F.rect(zb,-1.3,za,1.3,white)
        return lv.finish(f'truck_carguero_{k}',dirt=.95 if k!='c' else 1.25,wear=0,chips=.35 if k!='c' else .6,wheels=[(K.FZ,.385,.46),(K.RZ,.385,.50)],streaks=[(-3.8,1.3,3.05),(-3.8,1.3,2.2)],seed=70+ord(k),film=.07,paint_rough=.40)
    c1,c2,c3=map(hx,(q['c1'],q['c2'],q['c3'])); white=hx('#eef1ee')
    for F in lv.sides():
        with F:
            F.rect(-4.6,.3,1.40,3.5,c1); F.poly([(-4.6,.3),(1.4,.3),(1.4,1.62),(-.6,1.42),(-2.4,1.62),(-4.6,2.3)],c2); F.poly([(-4.6,2.36),(-2.4,1.68),(-.6,1.48),(1.4,1.68),(1.4,1.74),(-.6,1.54),(-2.4,1.74),(-4.6,2.44)],c3); tc=W1 if k=='a' else c3
            F.text('MIRAFLORES',-.75,2.45,.27,'BarlowCondensed-ExtraBoldItalic',tc,track=.012); F.text('SE LIMPIA DE MADRUGADA',-.75,2.26,.095,'BarlowCondensed-Bold',tc,track=.02); F.text('MUNICIPALIDAD DE MIRAFLORES',-.75,2.80,.075,'BarlowCondensed-Bold',tc,track=.02); t2=c3 if k=='a' else W1; F.text('LIMPIEZA PÚBLICA',-1.0,1.22,.15,'BarlowCondensed-Bold',t2,track=.02); leaf(F,.86,2.50,.25,c2,F.sgn,c1)
            F.text(q['u'],-3.105,2.10,.125,'BarlowCondensed-BlackItalic',tc); F.text('MANTENGA SU DISTANCIA',-3.86,1.10,.055,'BarlowCondensed-Bold',t2)
            F.rect(1.5,.3,3.7,1.34,c1 if k=='a' else c2); F.rect(1.5,1.34,3.7,1.38,c3); F.text(q['u'],2.36,1.42,.10,'BarlowCondensed-BlackItalic',c3); F.text('MUNICIPALIDAD DE MIRAFLORES',2.38,1.245,.040,'BarlowCondensed-Bold',W1)
    with lv.face('b') as F:
        F.rect(-1.3,.3,1.3,3.5,c1); F.rect(-1.3,.3,1.3,1.4,c2); F.text(q['u'],0,2.86,.16,'BarlowCondensed-BlackItalic',W1 if k=='a' else c3); F.text('PELIGRO  ·  NO ACERCARSE EN OPERACIÓN',0,2.68,.062,'BarlowCondensed-Bold',hx('#ffd23f') if k=='a' else hx('#b3261e'))
        for i in range(12): x=-1.2+i*.2; F.poly([(x,2.50),(x+.10,2.50),(x+.18,2.60),(x+.08,2.60)],hx('#f4c20d'))
    with lv.face('f') as F: F.rect(-1.3,.3,1.3,1.03,c1 if k=='a' else c2); F.rect(-1.3,2.95,1.3,3.5,c1)
    with lv.face('t') as F: F.rect(-4.6,-1.3,1.40,1.3,c1)
    return lv.finish(f'garbage_truck_{k}',dirt=1.35,wear=0,chips=.75,wheels=[(K.FZ,.51,.60),(K.RZ,.51,.62)],streaks=[(-4.4,1.2,3.05),(-4.4,1.2,2.05),(-4.4,-2.8,1.25)],seed=90+ord(k),film=.11,paint_rough=.42)
def meta(K):
    v,c=K.v,K.c; hv=K.id=='garbage_truck'; TR,TW=c['TR'],c['TW']; FL=c['FL']; cab=[hull_skin(K,lambda P:P[:,1]<c['yw']+.1),hull_skin(K,lambda P:P[:,1]>c['yw'])]; xd,xp=(.50,-.40) if not hv else (.62,-.55); dx=float(v.nodes['door_fl']['p'][0]); W1=PWH
    J={'door_fl':('hinge',(0,1,0),(-70,0)),'door_fr':('hinge',(0,1,0),(0,70)),'wiper_l':('hinge',(0,0,1),(-80,0)),'wiper_r':('hinge',(0,0,1),(-80,0)),'steering_wheel':('spin',(0,0,1),(-720,720))}
    if not hv:
        J.update({'door_rl':('hinge',(0,1,0),(-255,0)),'door_rr':('hinge',(0,1,0),(0,255))}); info.record(v,'Andamio',c['model'],'truck',4700,TR,TW,(0,1.12,-.10),role='carguero',seats=[((xd,FL+.42,c['zs']),0,'door_fl','driver'),((xp,FL+.46,c['zs']),0,'door_fr','front'),((xp+.40,FL+.46,c['zs']),0,'door_fr','front')],hulls=cab+[info.hbox((-1.10,.90,-3.86),(1.10,3.15,1.38)),info.hbox((-.55,.45,-3.8),(.55,.92,2.6))],eng=dict(peak=510,rpk=1600,idle=650,red=3000,diesel=True,flat=.5),gears=[5.98,3.36,2.05,1.38,1.0,.76],final=4.56,rev=5.4,drive='rwd',brake=19000,steer=44,susp=(.17,1.45,.30),grip=.80,cd=.62,area=6.3,exhaust=[(-1.02,.45,-1.32)],
            paints=[('blanco',(.80,.80,.78),62),('azul',(.02,.09,.30),12),('rojo',(.36,.02,.015),10),('plata',(.50,.51,.52),8),('verde',(.02,.12,.07),8),('crema',(.72,.66,.50),6),('naranja',(.60,.15,.015),4),('celeste',(.16,.36,.54),4),('grafito',(.06,.064,.07),3)],liveries=[('super_chasqui','truck_carguero_a',40),('chicha_fizz','truck_carguero_b',30),('mudanzas','truck_carguero_c',30)],sound=dict(type='diesel_mid',cyl=4,rattle=.5,airbrake=True),spawn=1.1,price=165000,tank=120,joints=J,extra=dict(cargo=dict(min=[-1.05,.97,-3.80],max=[1.05,3.06,1.31])))
    else:
        J.update({'tailgate':('hinge',(1,0,0),(0,75))}); info.record(v,'Andamio',c['model'],'truck',13800,TR,TW,(0,1.42,-.30),role='basura',name='Andamio Carguero 170 compactador',seats=[((xd,FL+.42,c['zs']),0,'door_fl','driver'),((xp,FL+.46,c['zs']),0,'door_fr','front'),((xp+.45,FL+.46,c['zs']),0,'door_fr','front'),((.93,.52,-4.40),0,'','stand'),((-.93,.52,-4.40),0,'','stand')],hulls=cab+[info.hbox((-1.22,1.08,-2.76),(1.22,3.26,1.26)),info.hull(np.array([[x,p[1],p[0]] for x in(-1.24,1.24) for p in [(-2.77,1.0),(-3.26,.74),(-3.98,.76),(-4.47,1.17),(-4.05,2.3),(-3.5,3.14),(-3.2,3.27),(-2.77,3.25)]]),30),info.hbox((-.55,.50,-4.3),(.55,1.08,2.8))],eng=dict(peak=950,rpk=1300,idle=600,red=2300,diesel=True,flat=.55),gears=[8.0,5.2,3.6,2.5,1.75,1.27,1.0,.78],final=4.88,rev=7.5,drive='rwd',brake=46000,steer=46,susp=(.15,1.3,.32),grip=.76,cd=.75,area=7.9,exhaust=[(-1.16,.64,-1.32)],
            paints=[('blanco',(.80,.80,.78),100)],liveries=[('limpieza_verde','garbage_truck_a',60),('limpieza_turquesa','garbage_truck_b',40)],sound=dict(type='diesel_big',cyl=6,airbrake=True,compactor=True),spawn=.25,price=520000,tank=220,joints=J,extra=dict(crew=[[.93,.52,-4.40],[-.93,.52,-4.40]],hopper=dict(pos=[0,1.45,-4.35])))
PWH=None
if __name__=='__main__':
    for id in (sys.argv[1:] or list(CFG)): K=build(id); K.v.fine=2.0 if id=='garbage_truck' else 1.4; K.v.lmax=.45; K.v.export(maxd=(16,50,140),clean=2.0 if id=='garbage_truck' else 1.5); [livery(K,k) for k in SCH[id]]; meta(K)
