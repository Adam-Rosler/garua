"""jetski - Pelicano "Marea GT", three-seat runabout (original design)"""
import sys,time; from vk.moto import *; from vk.livery import *
PB='plastic_black'; HB0=np.array([0,.960,.300]); U=unit(np.array([0,.86,-.51])); FW=np.cross(X_,U); FW=FW if FW[2]>0 else -FW; RM=np.stack([X_,U,FW],1)
ZS=(-1.55,-1.40,-1.26,-1.08,-.50,.10,.45,.75,1.15,1.45,1.60)
KX=[[(0,.10),(.28,.16),(.50,.24),(.545,.355),(.55,.425),(.53,.455),(.50,.452),(.26,.452),(.20,.453),(0,.453)],
    [(0,.085),(.28,.150),(.508,.236),(.556,.355),(.561,.425),(.538,.468),(.502,.452),(.262,.452),(.20,.453),(0,.453)],
    [(0,.073),(.28,.143),(.514,.233),(.566,.355),(.571,.425),(.545,.490),(.504,.440),(.264,.440),(.20,.456),(0,.458)],
    [(0,.059),(.28,.134),(.521,.230),(.576,.355),(.581,.425),(.552,.528),(.506,.355),(.268,.355),(.206,.640),(0,.668)],
    [(0,.04),(.28,.12),(.53,.225),(.59,.365),(.595,.435),(.566,.560),(.512,.340),(.250,.340),(.172,.680),(0,.700)],
    [(0,.04),(.27,.13),(.52,.24),(.585,.385),(.59,.455),(.562,.600),(.505,.350),(.260,.350),(.190,.735),(0,.770)],
    [(0,.06),(.25,.16),(.48,.28),(.56,.415),(.565,.485),(.532,.640),(.470,.500),(.340,.520),(.262,.800),(0,.880)],
    [(0,.10),(.21,.21),(.42,.34),(.505,.455),(.51,.525),(.482,.640),(.420,.700),(.340,.760),(.222,.846),(0,.880)],
    [(0,.20),(.14,.31),(.28,.43),(.385,.525),(.39,.595),(.360,.665),(.302,.712),(.230,.748),(.130,.777),(0,.787)],
    [(0,.36),(.06,.43),(.13,.52),(.22,.585),(.225,.650),(.203,.680),(.162,.693),(.112,.703),(.060,.709),(0,.711)],
    [(0,.56),(.015,.58),(.03,.61),(.07,.630),(.07,.675),(.060,.687),(.045,.692),(.030,.695),(.015,.697),(0,.698)]]
def build():
    id='jetski'; v=Vehicle(id); v.gr=(-1.0,.5,.0,.10); t0=time.time(); lv=v.lv=Livery(id,(-.62,.02,-1.60),(.62,1.12,1.62),size=(2048,2048),pk=(480,160,480)); v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0); v.mats['paint2'].update(baseColor=[.020,.021,.023,1.0],roughness=.30,clearcoat=.6)
    A_=lambda ps,node='body',lod=1,M=None,mirror=False,**k: pieces(v,ps,node,lod,M=M,mirror=mirror,**k); B2=lambda ps,node='body',lod=1: (A_(ps,node,lod),A_(ps,node,lod,mirror=True)); PF=lambda m,node='body',lod=3: v.add(m,'paint',node,lod=lod,face=True)
    K=np.array([[(x,y,z) for x,y in r] for z,r in zip(ZS,KX)]); T=np.r_[np.linspace(-1.55,-1.02,20)[:-1],np.linspace(-1.02,.75,46)[:-1],np.linspace(.75,1.60,30)]; G,ci=cage(K,div=[6,5,4,3,5,6,7,7,5],crease=(1,2,3,4,6,7),ts=ZS,T=T); G2,_=cage(K,div=[6,5,4,3,5,6,7,7,5],crease=(1,2,3,4,6,7),ts=ZS,T=T,interp='pchip'); G[:,ci[4]:]=G2[:,ci[4]:]; LS=lambda m,node='body',lod=3: [v.add(m.select(k_),'paint',node,lod=lod,face=f_) for k_,f_ in ((m.V[m.F].mean(1)[:,0]>0,'l'),(m.V[m.F].mean(1)[:,0]<=0,'r'))]; TP=lambda m,node='body',lod=3: v.add(m,'paint',node,lod=lod,face='t'); sub=lambda a,b,i0=0,i1=None: G[i0:i1,ci[a]:ci[b]+1]
    q=.0006; simplify=lambda m,*a: m   # full resolution here: the exporter thins it with the occlusion as an attribute
    hull=simplify(sheet(sub(0,3),(.6,-1,0),28),0,q,3); LS(sym(hull)); deck=simplify(sheet(sub(4,5),(.4,1,0),35),0,q,3); LS(deck); LS(deck.mirror()); dki=simplify(sheet(sub(5,6),(-.4,1,0),35),0,q,3); TP(dki); TP(dki.mirror())
    # strakes on the hull bottom
    ln=sub(1,1)[:,0]; stp=[ln[i]*np.array([1.01,1,1])+np.array([.004,-.006,0]) for i in range(0,len(ln)-16,2)]; m=sweep(np.array(stp),[(-.018,.008),(.012,-.006),(.016,-.002),(.012,.016),(-.010,.018)],up=(0,1,0),fixed_up=True,smooth=30); LS(m,lod=2); LS(m.mirror(),lod=2)
    # rubber bumper band
    mid=(sub(3,3)[:,0]+sub(4,4)[:,0])/2; tn=unit(np.gradient(mid,axis=0)); nr=unit(np.cross(U0:=np.array([0,1.,0]),tn)); nr*=np.sign(nr[:,[0]]+1e-9); h=(sub(4,4)[:,0,1]-sub(3,3)[:,0,1])/2
    pr=[(-.004,-1.25),(.012,-1.22),(.019,-1.02),(.018,-.55),(.012,-.42),(.012,-.08),(.021,.06),(.022,.60),(.017,.98),(.008,1.18),(-.004,1.22)]; gb=np.array([[mid[i]+nr[i]*a+np.array([0,h[i]*b,0]) for a,b in pr] for i in range(len(mid))]); m=sheet(gb,(1,0,.3),35,.0005); A_([(m,'rubber'),(m.mirror(),'rubber')],lod=3)
    R0=G[-1]; R0=np.vstack([R0,(R0*np.array([-1,1,1]))[::-1][1:-1]]); c0=np.array([0,.635,R0[0,2]]); nose=grid(np.array([c0+(R0-c0)*math.cos(p_)*np.array([1,1,0])+np.array([0,0,.034*math.sin(p_)]) for p_ in np.radians([0,14,28,42,56,70,82,90])]),False,True,smooth=60); nose=nose if nose.N[:,2].sum()>0 else nose.flip(); PF(nose,lod=2)   # blunt bow, closed
    e=mid[-1]; ta=np.linspace(0,np.pi,17); wr=np.array([[np.array([e[0]*math.cos(t),e[1],e[2]+.034*math.sin(t)])+unit(np.array([math.cos(t),0,1.35*math.sin(t)+.25]))*(a+.002)+np.array([0,h[-1]*b,0]) for a,b in pr] for t in ta]); wr=grid(wr,smooth=40); wr=wr if (wr.N[:,2]).sum()>0 else wr.flip(); A_([(wr,'rubber')],lod=3)   # the rubber band runs round the bow
    # footwells: moulded EVA mats, inner pedestal walls, side coaming
    i1=int(np.argmin(np.abs(T-.60))); fw=sheet(sub(6,7,0,i1+1),(0,1,0),30); v.add(merge([fw,fw.mirror()]),PB,lod=2); ff=simplify(sheet(sub(6,7,i1),(0,1,0),30),0,q,3); TP(ff); TP(ff.mirror())
    fl=sub(6,7,0,i1+1); 
    for a in range(5,i1-5,2):   # raised traction ribs
        o,i=fl[a,1],fl[a,-2]; c=(o+i)/2; w=np.linalg.norm(o-i)-.014; m=rbox(w,.007,.026,.003,1).xf(frame_xy(c+np.array([0,.0030,0]),unit(i-o) if i[0]>o[0] else unit(o-i),(0,1,0))); A_([(m,'plastic_grey'),(m.mirror(),'plastic_grey')],lod=0)
    ped=sheet(sub(7,9),(.8,1,0),35); w=(ped.V[ped.F].mean(1)[:,2]>.40); TP(simplify(sym(ped.select(w)),0,q,3)); v.add(simplify(sym(ped.select(~w)),0,q,4),'paint2',lod=2)
    # hood shut line + latch + vents
    hz=np.linspace(.86,1.46,22); it=lambda j,z: np.array([np.interp(z,T,G[:,ci[j],k]) for k in range(3)])
    def on(u,z):    # point on the deck between lines 6..9 at |x|=u
        row=np.array([[np.interp(z,T,G[:,c,k]) for k in range(3)] for c in range(ci[6],ci[9]+1)]); o=np.argsort(row[:,0]); return np.array([u,np.interp(u,row[o,0],row[o,1]),z])
    pts=[on(x,z) for x,z in([(0,.84),(.10,.85),(.20,.90),(.235,1.0),(.20,1.16),(.13,1.32),(.05,1.44),(0,1.455)])]; pts=[p+np.array([0,.0012,0]) for p in pts]; P=np.vstack([spline_path(pts,34),(spline_path(pts,34)*np.array([-1,1,1]))[::-1][1:-1]]); A_([(sweep(P,rect(-.0032,-.0025,.0032,.0012,0,1),closed=True,up=(0,1,0),fixed_up=True),'under')],lod=1)
    A_([(rbox(.060,.012,.030,.005,2).xf(frame(on(0,1.40)+np.array([0,.006,0]),(0,1,.25),(0,0,1))),PB),(lathe([(0,.012),(.036,.012),(.040,.008),(.041,-.004)],22,'y').xf(rotm('z',-16)).tr(*(on(.27,1.02)+np.array([.0,.0,0]))),PB)],lod=1)
    for s in(1,-1):
        for k in range(4): z=.50+k*.055; p=it(5,z); A_([(rbox(.012,.012,.120,.004,1).rot('x',-38).tr(s*(p[0]-.012),p[1]-.045,z),PB)],lod=1)
        A_([(sweep(np.array([it(6,z)*np.array([s,1,1])+np.array([0,.004,0]) for z in np.linspace(.62,1.36,14)]),rect(-.010,-.004,.010,.005,.003,1),up=(0,1,0),fixed_up=True),PB)],lod=1)
    # stern: transom, platform mat, pump, nozzle, step, eyes
    row=sub(0,9)[0]; C=np.vstack([row,(row*np.array([-1,1,1]))[::-1][1:-1]]); tr=poly_mesh(P2(C[:,:2])).flip().tr(0,0,-1.55); v.add(tr,'paint',face='b'); rec=P2(rpoly([(-.17,.085,.03),(.17,.085,.03),(.205,.300,.09),(-.205,.300,.09)],5)); A_([(poly_mesh(rec).flip().tr(0,0,-1.5512),'under')],lod=2); ed=np.array(rec.exterior.coords)[:-1]; A_([(sweep(np.c_[ed,np.full(len(ed),-1.553)],circ(.006,6),closed=True,up=(0,0,1)),PB)],lod=1)
    mt=rpoly([(-.455,-1.530,.04),(.455,-1.530,.04),(.455,-1.285,.04),(-.455,-1.285,.04)],4); mp=[]
    def dy(x,z): row=np.array([[np.interp(z,T,G[:,c,k]) for k in range(3)] for c in range(ci[5],ci[9]+1)]); o=np.argsort(row[:,0]); return np.interp(abs(x),row[o,0],row[o,1])
    m=outw(extrude(mt,.007,.0025,1)).xf(np.array([[1,0,0,0],[0,0,1,.4545],[0,-1,0,0],[0,0,0,1.]])); m=m.xf(np.diag([1,1,-1,1.])) if m.V[:,2].mean()>0 else m; A_([(m,'rubber')],lod=2); A_([(merge([rbox(.80,.004,.016,.0012,1,(0,.4630,z)) for z in np.linspace(-1.500,-1.310,9)]),'plastic_grey')],lod=0)
    A_([(outw(lathe([(.075,-.02),(.095,-.02),(.098,.10),(.075,.17),(.062,.17),(.075,.08)],28)).rot('y',180).tr(0,.205,-1.50) if 0 else sgnflip(lathe([(.092,.0),(.098,.03),(.096,.10),(.074,.17)],28),(0,0,.08),(1,1,0)).rot('y',180).tr(0,.205,-1.50),'alu'),(sgnflip(lathe([(.074,.17),(.064,.168),(.070,.06),(.0,.05)],28),(0,0,.4),(1,1,1)).rot('y',180).tr(0,.205,-1.50),'under')],lod=2)
    v.node('nozzle',(0,.205,-1.64)); nz=[(sgnflip(lathe([(.080,-.03),(.083,.0),(.072,.075),(.066,.10)],26),(0,0,.03),(1,1,0)).rot('y',180).tr(0,.205,-1.63),PB),(sgnflip(lathe([(.066,.10),(.058,.098),(.066,.0)],26).rot('y',180).tr(0,.205,-1.63),(0,.205,-1.60),(-1,-1,0)),'under')]; A_(nz,'nozzle',lod=2); A_([(cyl((0,.105,-1.63),(0,.305,-1.63),.010,8),'steel')],'nozzle',lod=0)
    v.node('reverse_bucket',(0,.215,-1.60)); a=np.radians(np.linspace(-62,62,14)); g=np.array([[(math.sin(t)*(.112-.02*(k_/5)),.215+.135-.05*math.cos(t)*0+(.045-.06*(k_/5)),-1.60-.06-.085*math.cos(t)*(1)+.02*k_/5) for t in a] for k_ in range(6)]); m=sheet(g,(0,.2,-1),60); A_([(thicken(m,.005),'alu')]+[(sweep([(s*.112,.215,-1.60),(s*.110,.30,-1.645),(s*.094,.375,-1.690)],rect(-.004,-.016,.004,.016,.001,1),up=(0,0,1)),'alu') for s in(1,-1)],'reverse_bucket',lod=1)
    A_([(rbox(.30,.012,.36,.003,1,(0,.078,-1.42)),'alu')],lod=1); 
    for s in(1,-1): A_([(sweep(np.array([(s*(.548+.022*math.sin((z+1.40)/.85*np.pi)),.285+.02*(z+1.1),z) for z in np.linspace(-1.40,-.55,12)]),[(-.012,-.035),(.020,-.030),(.026,-.012),(.020,.030),(-.012,.045)],up=(0,1,0),fixed_up=True,smooth=30) if s>0 else sweep(np.array([((.548+.022*math.sin((z+1.40)/.85*np.pi)),.285+.02*(z+1.1),z) for z in np.linspace(-1.40,-.55,12)]),[(-.012,-.035),(.020,-.030),(.026,-.012),(.020,.030),(-.012,.045)],up=(0,1,0),fixed_up=True,smooth=30).mirror(),PB)],lod=2); A_([(tube(fillet_path([(s*.34,.345,-1.545),(s*.34,.345,-1.585),(s*.34,.300,-1.585),(s*.34,.300,-1.545)],.018,4),.0055,8),'chrome')],lod=0)
    v.node('step',(0,.30,-1.56)); A_([(tube(fillet_path([(-.150,.300,-1.565),(-.150,.330,-1.60),(-.150,.110,-1.665),(.150,.110,-1.665),(.150,.330,-1.60),(.150,.300,-1.565)],.035,4),.0105,10),'chrome'),(rbox(.20,.020,.032,.006,1,(0,.110,-1.665)),'rubber')]+[(cyl((s*.165,.312,-1.575),(s*.135,.312,-1.575),.016,12),PB) for s in(1,-1)],'step',lod=1)
    # grab rail
    A_([(tube(fillet_path([(-.150,.655,-1.02),(-.165,.800,-1.085),(-.150,.880,-1.140),(.150,.880,-1.140),(.165,.800,-1.085),(.150,.655,-1.02)],.05,5),.0145,12),PB)],lod=2)
    # seat
    st=loftz([(.225,0,.800,.075,.028,.050,2.4,3),(.200,0,.805,.112,.040,.070,2.6,4),(.08,0,.800,.142,.045,.104,2.8,5),(-.12,0,.800,.160,.046,.118,3,6),(-.32,0,.812,.178,.052,.136,3,6),(-.44,0,.840,.184,.060,.166,3,6),(-.62,0,.855,.180,.058,.186,3,6),(-.80,0,.868,.174,.058,.205,3,6),(-.92,0,.870,.160,.052,.205,3,5),(-.985,0,.850,.130,.040,.140,2.8,4),(-1.010,0,.820,.080,.020,.080,2.4,3)],46,44,q=.0008); v.add(st.box_uv(),'leather','seat_fl',lod=3); v.nodes['seat_fl']['p']=np.array([0,.85,-.05])
    for z,w,y in((.10,.139,.844),(-.10,.1575,.8465),(-.40,.181,.892),(-.62,.1755,.9135),(-.80,.1695,.9265)): a=np.linspace(-1,1,15); A_([(tube(np.stack([a*w*.990,y-.055*np.abs(a)**3.6-.001,np.full(15,z)],1),.0022,4),'plastic_grey')],'seat_fl',lod=0)
    B2(side_strip(st,[(.17,.800),(-.10,.795),(-.42,.830),(-.80,.858),(-.95,.856)],.016),'seat_fl',lod=1); B2(side_strip(st,[(.12,.755),(-.10,.750),(-.42,.760),(-.80,.775),(-.95,.780)],.004,mat='plastic_grey'),'seat_fl',lod=0)
    # cockpit fairing, screen, bars
    fr=loftz([(.780,0,.850,.060,.020,.06,2.2,2.4),(.720,0,.858,.170,.050,.10,2.5,3),(.620,0,.870,.225,.092,.14,2.6,3),(.500,0,.880,.235,.112,.16,2.7,3),(.400,0,.872,.205,.096,.16,2.8,3),(.330,0,.850,.160,.060,.14,2.6,3)],44,20,q=.0007); PF(fr,'body')
    ws=[[(x*w,y+.012*(1-(x)**2),z-.085*abs(x)**2.2) for x in np.linspace(-1,1,17)] for w,y,z in((.205,.930,.660),(.200,.985,.612),(.188,1.030,.566),(.172,1.062,.528))]; m=sheet(ws,(0,.3,1),70); A_([(thicken(m,.004),'glass_tint')],'glass_windshield',lod=2); lowr=np.array(ws[0]); A_([(sweep(lowr,rect(-.006,-.010,.006,.006,.002,1),up=(0,1,0)),PB)],lod=1)
    HN='handlebar'; v.node(HN,HB0,R=RM); hb=[(0,1.010,.268),(.060,1.010,.268),(.150,1.046,.258),(.230,1.052,.225),(.385,1.030,.135)]; path=fillet_path([(-x,y,z) for x,y,z in hb[:0:-1]]+hb,.05,4); A_([(tube(path,.0125,12),'rim_black'),(cyl(HB0-U*.10,HB0+U*.03,.040,18,.006,1),PB)],HN,lod=2); d=unit(np.array(hb[4])-np.array(hb[3])); g0=np.array(hb[3])+d*.030
    pd=rbox_div(.240,.075,.150,.030,3,(3,1,2)); pd=deform(pd,lambda V,N: np.stack([V[:,0]*(1-.25*(V[:,2]/.15+.5)),V[:,1]+.012*(1-(V[:,0]/.12)**2)*(V[:,1]>0),V[:,2]],1),50); MP=at(0,1.030,.275,rx=-26); A_([(pd.xf(MP),PB)],HN,lod=2); MD=MP@frame((0,.0525,-.020),(0,1,-.10),(0,0,1)); A_([(rbox(.155,.092,.008,.012,2).xf(MD),'plastic_gloss'),(screen_quad(.135,.072,'marine').tr(0,0,.0048).xf(MD),'screen')],HN,lod=1)
    for s,k in((1,'l'),(-1,'r')):
        sm=np.array([s,1,1]); A_(grip(g0*sm,d*sm,.125,.0175),HN,lod=2); A_([(rbox(.052,.046,.044,.011,2).xf(frame_xy((g0-d*.032)*sm,d*sm*s,(0,1,0))),PB),(rbox(.014,.012,.008,.003,1).tr(*((g0-d*.032)*sm+np.array([0,.004,-.024]))),'plastic_red' if s>0 else 'plastic_yellow')],HN,lod=1); pv=(g0-d*.05+np.array([0,.008,.026]))*sm; A_([(rbox(.030,.026,.030,.006,1,tuple(pv)),PB)]+lever(pv+np.array([s*.008,0,.006]),(g0+d*.105+np.array([0,-.004,.050]))*sm,PB),HN,lod=1)
    cl=spline_path([(.21,1.03,.21),(.17,.99,.16),(.12,.92,.17),(.10,.89,.24)],30); th=np.linspace(0,18*2*np.pi,260); L_=resample(cl,260); T_,X1,Y1=frames(L_); A_([(tube(L_+X1*np.cos(th)[:,None]*.0055+Y1*np.sin(th)[:,None]*.0055,.0016,4,caps=False),'plastic_red')],HN,lod=0)
    # mirrors on the fairing shoulders
    for s,k in((1,'l'),(-1,'r')):
        n=f'mirror_{k}'; c=np.array([s*.335,.965,.470]); hs=loftz([(.110,0,-.006,.016,.010,.010,2.2,2.2),(.080,0,-.003,.048,.026,.026,2.4,2.4),(.020,0,0,.074,.041,.040,2.7,2.7),(-.030,0,0,.080,.045,.043,2.9,2.9),(-.044,0,0,.075,.040,.038,2.9,2.9)],28,10,q=.0006); M_=at(*c,ry=s*14); PF(hs.xf(M_),n,2); v.nodes[n]['p']=c; A_([(poly_mesh(superring(.070,.036,.034,2.9,2.9,28)[:, :2]).xf(np.diag([-1,1,-1,1.])).tr(0,0,-.0452).xf(M_),'mirror'),(sweep([(s*.215,.905,.500),(s*.270,.925,.490),(s*.320,.955,.475)],rect(-.030,-.010,.030,.010,.005,2),up=(0,1,0),scale=[1.3,1,.9]),PB)],n,lod=1)
    # cup holders / storage lid between seat and bars
    A_([(rbox_div(.190,.030,.120,.012,2,(1,1,1),(0,.822,.290)),PB),(torus(.040,.006,20,6).rot('x',90).tr(.0,.840,.290),'plastic_gloss')],lod=1)
    # LOD3
    K3=K[[0,1,3,5,7,8]][:, [0,2,3,4,5,6,7,8,9]]; 
    for a,b,mt in((0,2,'paint'),(2,3,'rubber'),(3,4,'paint'),(4,6,'under'),(6,8,'paint')): g=sheet(K3[:,a:b+1],(.3,1 if a>=3 else -1 if a==0 else 0,0),30); g=sym(g) if a in(0,6) else merge([g,g.mirror()]); v.add_low(lv.uv(g) if mt=='paint' else g,mt,'body')
    v.add_low(rbox(.32,.16,1.20,0,0,(0,.80,-.40)),'leather'); v.add_low(rbox(.75,.04,.04,0,0,(0,1.03,.19)),'under','handlebar'); v.add_low(lv.uv(loftz([(.76,0,.85,.06,.03,.05,2,2),(.55,0,.88,.23,.12,.1,2,2),(.33,0,.85,.15,.06,.1,2,2)],8,3,q=0)),'paint'); v.add_low(lv.uv(tr) if 0 else lv.uv(rbox(.98,.33,.02,0,0,(0,.30,-1.54))),'paint'); v.add_low(sheet(np.array(ws)[::3,::8],(0,.3,1)),'glass_tint','glass_windshield')
    print(id,'tris',v.tris(),round(time.time()-t0,1),flush=True); return v
SCH={'a':dict(hull=(.93,.93,.91),band=(.07,.075,.085),c2=(.95,.36,.08),c3=(.10,.62,.66)),'b':dict(hull=(.08,.085,.095),band=(.90,.90,.88),c2=(.78,.88,.12),c3=(.30,.32,.35))}
def livery(v,k):
    q=SCH[k]; lv=v.lv.begin(); H,B,C2,C3=q['hull'],q['band'],q['c2'],q['c3']; W=(.95,.95,.94); D=(.07,.075,.085)
    for F in lv.sides():
        with F:
            F.poly([(-1.7,-.1),(1.7,-.1),(1.7,.640),(1.45,.618),(1.15,.560),(.75,.490),(.45,.450),(.10,.422),(-.5,.402),(-1.7,.392)],H)
            F.band([(1.45,.545),(1.0,.440),(.45,.345),(-.30,.300),(-1.6,.292)],[(1.45,.520),(1.0,.405),(.45,.290),(-.30,.232),(-1.6,.222)],B); F.band([(1.45,.512),(1.0,.394),(.45,.277),(-.30,.218),(-1.6,.207)],[(1.45,.505),(1.0,.384),(.45,.266),(-.30,.207),(-1.6,.196)],C2)
            F.text('MAREA GT',-.10,.262,.034,'BarlowCondensed-BlackItalic',W if k=='a' else D,track=.006,rot=-F.sgn*-4.2); F.text('PE-20417-CO',.74,.402,.031,'BarlowCondensed-Bold',D if k=='a' else W,track=.004,rot=-F.sgn*-9.5)
            F.band([(1.10,.72),(.70,.72),(.20,.68),(-.40,.60),(-1.10,.52)],[(1.10,.652),(.70,.622),(.20,.572),(-.40,.527),(-1.10,.500)],B); F.text('PELÍCANO',-.20,.474,.040,'BarlowCondensed-ExtraBoldItalic',D if k=='a' else C2,track=.006); F.text('GT',.50,.900,.055,'BarlowCondensed-BlackItalic',W if k=='a' else C2)
    with lv.face('t') as F:
        for s in(1,-1): F.poly([(1.62,s*.006),(1.10,s*.040),(.80,s*.060),(.30,s*.055),(.30,s*.125),(.80,s*.140),(1.10,s*.095),(1.62,s*.028)],B); F.poly([(1.40,s*.066),(1.10,s*.108),(.80,s*.155),(.55,s*.150),(.55,s*.160),(.80,s*.166),(1.10,s*.117),(1.40,s*.074)],C2)
        F.text('LIMA',.72,-.018,.036,'BarlowCondensed-BlackItalic',W,rot=0) if 0 else None
    with lv.face('b') as F: F.rect(-1,-.1,1,.392,H); F.text('MAREA GT',0,.408,.026,'BarlowCondensed-BlackItalic',W,track=.004); F.text('LIMA',.36,.300,.024,'BarlowCondensed-Bold',D if k=='a' else W)
    with lv.face('f') as F: F.poly([(-1,-.1),(1,-.1),(1,.40),(.38,.50),(.2,.560),(.06,.60),(-.06,.60),(-.2,.560),(-.38,.50),(-1,.40)],H)
    return lv.finish(f'{v.id}_{k}',dirt=.10,wear=.0,chips=.0,wheels=[],seed=77+ord(k),film=.08,paint_rough=.15,decal_rough=.20,rust=False,dust=(.60,.60,.58))
def meta(v):
    R_=lambda p: [round(float(x),3) for x in p]; info.record(v,'Pelícano','Marea GT','jetski',362,0,0,(0,.36,-.12),role='watercraft',wheels=[],seats=[((0,.848,-.02),0,'','driver'),((0,.905,-.50),0,'','pillion'),((0,.920,-.84),0,'','pillion')],hulls=[info.hull(np.array([(s*x,y,z) for z,r in zip(ZS,KX) for x,y in r[:5] for s in(1,-1)])),info.hbox((-.22,.45,-1.0),(.22,.92,.78)),info.hbox((-.40,.98,.12),(.40,1.08,.36))],eng=dict(peak=170,rpk=6000,idle=1300,red=8000,flat=.4,inertia=.05,type='petrol'),gears=[1.0],final=1.0,rev=1.0,drive='jet',brake=0,steer=24,susp=(0,0,0),grip=0,cd=.55,area=.9,exhaust=[(0,.205,-1.74)],
        paints=[('naranja_atardecer',(.62,.10,.014),24),('turquesa',(.012,.24,.27),22),('amarillo',(.72,.42,.02),14),('rojo',(.42,.012,.012),14),('blanco',(.80,.80,.78),12),('azul',(.010,.06,.30),14),('verde_lima',(.30,.60,.04),8),('grafito',(.05,.053,.058),6)],liveries=[('blanca','jetski_a',60),('negra','jetski_b',40)],sound=dict(type='jetski',cyl=4,cc=1602),spawn=.0,price=52000,tank=70,crumple=[],top=27.5,joints={'handlebar':('steer',tuple(U),(-24,24)),'nozzle':('hinge',(0,1,0),(-20,20),{'follow':'handlebar','ratio':-.83,'steerSign':-1}),'reverse_bucket':('hinge',(1,0,0),(0,55)),'step':('hinge',(1,0,0),(-150,0))},
        extra=dict(waterline=.32,thrust=6800,buoyancy=dict(volume=1.05,length=3.1,beam=1.12),rider=dict(grips=[R_((.325,1.040,.170)),R_((-.325,1.040,.170))],pegs=[R_((.385,.365,-.08)),R_((-.385,.365,-.08))],pillionPegs=[R_((.385,.355,-.55)),R_((-.385,.355,-.55))])))
if __name__=='__main__': v=build(); v.stats(14) if '-s' in sys.argv else None; v.export(maxd=(14,38,105)); [livery(v,k) for k in SCH]; meta(v)
