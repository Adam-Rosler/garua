"""paraglider_tandem - two-seat wing (11 m projected span, 36 cells) with lines, risers, spreader bars and two harnesses (original design).
Flying pose; y=0 is where the pilot's feet touch when he stands under the hang point (0,HY,0)."""
import sys,time; from scipy.spatial import cKDTree; from vk.moto import *; from vk.livery import *; from vk.vehicle import M as Mat, T as Tex
NC=36; C0,CT=3.32,.95; SH,XH=6.55,5.50; HY=1.08; LL=7.75; PHM=None; INC=5.0
def arc():
    """span station table: s, x, y (relative to the centre), arc angle phi, chord, z offset of the quarter chord"""
    s=np.linspace(0,SH,400); 
    def X(pm): p=pm*(s/SH)**1.30; return p,np.r_[0,np.cumsum(np.cos((p[1:]+p[:-1])/2)*np.diff(s))]
    lo,hi=.3,1.6
    for _ in range(50): m=(lo+hi)/2; _,x=X(m); lo,hi=(m,hi) if x[-1]>XH else (lo,m)
    p,x=X(m); y=-np.r_[0,np.cumsum(np.sin((p[1:]+p[:-1])/2)*np.diff(s))]; c=np.maximum(C0*np.sqrt(np.clip(1-(s/(SH*1.035))**2.35,0,1)),CT*(1-.35*np.clip((s-SH*.97)/(SH*.03),0,1))); zq=-.30*(s/SH)**3.0; return s,x,y,p,c,zq
SS,XX,YY,PP,CC,ZQ=arc(); at_=lambda a,s: np.interp(np.abs(s),SS,a)
def foil(x):
    """upper and lower ordinate (fraction of the chord) of the ram-air section"""
    x=np.asarray(x,float); t=.178; th=5*t*(.2969*np.sqrt(x)-.1260*x-.3516*x**2+.2843*x**3-.1036*x**4); yc=.040*4*x*(1-x)*(1-.55*x)-.010*smoothstep(.72,1,x)*(1-x)*4; return yc+th*.62,yc-th*.40
def point(s,x,up,bal=0.0):
    """wing surface point: signed span arc s, chord fraction x, surface, ballooning along the section normal (m)"""
    s,x,bal=np.broadcast_arrays(np.asarray(s,float),np.asarray(x,float),np.asarray(bal,float)); c=at_(CC,s); p=at_(PP,s)*np.sign(s); u,l=foil(x); h=np.where(up,u,l)*c+np.where(up,1,-1)*bal; a=rad(INC)-rad(2.6)*(np.abs(s)/SH)**2; zc,yc=(.29-x)*c,h; zr,yr=zc*math.cos(0)*np.cos(a)+yc*np.sin(a)*0,yc-zc*np.sin(a)
    return np.stack([np.sign(s)*at_(XX,s)+yr*np.sin(p),HY+LL+at_(YY,s)+yr*np.cos(p),at_(ZQ,s)+zr],-1)
def frac(V):
    """inverse: chord fraction and span fraction of points on / near the canopy"""
    from scipy.spatial import cKDTree
    if not hasattr(frac,'t'): s=np.linspace(-SH,SH,281); x=np.linspace(0,1,61); S_,X_g=np.meshgrid(s,x,indexing='ij'); P=np.concatenate([point(S_.ravel(),X_g.ravel(),u) for u in(True,False)]); frac.t=cKDTree(P); frac.s=np.tile(S_.ravel(),2); frac.x=np.tile(X_g.ravel(),2)
    i=frac.t.query(V)[1]; return frac.x[i],frac.s[i]/SH
def wbrake(x,s): return smoothstep(.60,1.0,x)**1.35*smoothstep(.02,.16,s)*smoothstep(1.0,.86,s)
def wing_flap(V):
    x,s=frac(V); a=np.abs(s); rib=np.abs(((s*NC/2+NC/2)%1)-.5)*2      # 1 at the ribs, 0 mid cell
    return np.stack([wbrake(x,s),wbrake(x,-s),np.clip(.75*x**3+.25*(1-rib)*smoothstep(.95,.2,x)+.35*smoothstep(.85,1,a),0,1),np.clip(a**1.35*(1-.25*x),0,1)],1)
def build():
    id='paraglider_tandem'; v=Vehicle(id); v.gr=(-1,.5,0,.0); t0=time.time(); ppm=min((2048-16)/(2*SH+.1),(1024-34)/(C0*1.12*2)); lv=v.lv=Livery(id,(-.1,-.1,-.1),(.1,.1,.1),size=(2048,1024),pk=(1,0,1)); w_,h_=2*SH+.1,C0*1.12
    for k,y in(('top',8),('bot',8+int(h_*ppm)+8)): lv.F[k]=(8,y,ppm); lv.A[k]=(w_,h_); lv.R[k]=(8,y,8+w_*ppm,y+h_*ppm)
    v.mats['paint'].update(set=f'tex/vehicles/{id}_a.gtex',roughness=1.0,metalness=1.0,clearcoat=0.0,shading='cloth',doubleSided=True,transmission=.38); v.mats['rib']=Mat((.80,.81,.82),.8,ds=True,shading='cloth',tr=.45); v.mats['line']=Mat((.62,.50,.12),.6); v.mats['line_brake']=Mat((.60,.05,.04),.6); v.mats['harness_orange']=Mat((.60,.085,.012),.82,set=Tex('webbing'),shading='cloth'); v.mats['canvas'].update(baseColor=[.022,.023,.026,1.0])
    A_=lambda ps,node='body',lod=1,M=None,mirror=False,**k: pieces(v,ps,node,lod,M=M,mirror=mirror,**k)
    HP=np.array([0,HY,0.]); v.node('wing',HP); ribs=np.linspace(-SH,SH,NC+1); nq=8; xu=np.r_[0,.004,.012,.028,.052,.09,.14,.20,.28,.37,.47,.57,.67,.76,.84,.90,.95,.98,1.0]; xl=np.r_[0,.004,.012,.020,.045,.080,.13,.20,.29,.40,.52,.64,.75,.84,.91,.96,1.0]
    prof=lambda x: smoothstep(1.0,.72,x)*(.35+.65*smoothstep(0,.05,x)); mu=[];ml=[]; UVt=lambda s,x: lv.px('top',np.stack([s+SH+.05,h_-.06-x*at_(CC,s)*1.05,0*s],-1))/np.array([lv.W,lv.H]); UVb=lambda s,x: lv.px('bot',np.stack([s+SH+.05,h_-.06-x*at_(CC,s)*1.05,0*s],-1))/np.array([lv.W,lv.H])
    rg=np.random.default_rng(11); fl=wing_flap
    for i in range(NC):
        a,b=ribs[i],ribs[i+1]; w=b-a; q=np.linspace(0,1,nq+1); s=a+(b-a)*q; bump_=1-(2*q-1)**2; op=3<=i<NC-3; ph=rg.random(4)*6.28
        S_,X_g=np.meshgrid(s,xu,indexing='ij'); B=w*.125*bump_[:,None]*prof(X_g)*(1+.10*np.sin(X_g*23+ph[0])*smoothstep(.9,.2,X_g))+.004*np.sin(X_g*70+ph[1])*np.sin(q[:,None]*np.pi*3+ph[2])*smoothstep(.0,.3,X_g)*(bump_[:,None]>.01); P=point(S_,X_g,True,B); m=grid(P,smooth=60,uv=UVt(S_,X_g)); mu.append(m if m.N[:,1].sum()>0 else m.flip())
        S_,X_g=np.meshgrid(s,xl,indexing='ij'); B=w*.075*bump_[:,None]*prof(X_g)*(1+.12*np.sin(X_g*19+ph[3])); P=point(S_,X_g,False,B); 
        def low(j0,j1): m=grid(P[:,j0:j1],smooth=60,uv=UVb(S_,X_g)[:,j0:j1]); ml.append(m if m.N[:,1].sum()<0 else m.flip())
        if op: low(0,4); low(5,len(xl))
        else: low(0,len(xl))
    cut=lambda ms: merge(ms); v.add(cut(mu),'paint','wing',lod=3,uvok=True,flap=fl); v.add(cut(ml),'paint','wing',lod=3,uvok=True,flap=fl)
    # inner ribs near the mouths, tip closing panels, binding tape round the mouths
    R_=[]
    for i in range(2,NC-1):
        s=ribs[i]; x=np.array([.004,.02,.05,.10,.18,.28,.40]); U_=point(np.full(7,s),x,True,-.003); L_=point(np.full(7,s),x,False,-.003); g=np.stack([U_,L_],1); R_.append(grid(g,smooth=None))
        for x0,r_ in((.17,.045),(.29,.05)): pass
    v.add(merge(R_),'rib','wing',lod=1,flap=fl); tp=[]
    for s in(-SH,SH): x=np.r_[0,.02,.06,.14,.28,.45,.65,.85,1.0]; g=np.stack([point(np.full(9,s),x,True),point(np.full(9,s),x,False)],1); tp.append(grid(g,smooth=None))
    v.add(merge([lv.uv_map(t,'top',lambda V:(0*V[:,0]+(.09),0*V[:,0]+h_*.5)) for t in tp]),'paint','wing',lod=2,uvok=True,flap=fl); bt=[]
    for x_ in(.020,.045): 
        for i in range(3,NC-3): a,b=ribs[i],ribs[i+1]; q=np.linspace(0,1,5); bt.append(tube(point(a+(b-a)*q,np.full(5,x_),False,(b-a)*.075*(1-(2*q-1)**2)*float(prof(x_))),.0032,4,caps=False))
    v.add(merge(bt),'canvas','wing',lod=0,flap=fl)
    # ------------------------------------------------ lines
    v.node('lines',HP); cn=lambda s_,z_: np.array([s_*.235,HY,0]); lines=[]; Ln=lambda p,q,r,mt,fa,fb: lines.append((p,q,r,mt,fa,fb)); zero=np.zeros(4)
    def f_at(P): f=wing_flap(P[None])[0]; f[2]=0; return f
    tops={}
    for sd in(1,-1):
        for row,(xf,zt,yt) in enumerate(((.095,.125,.485),(.30,.030,.480),(.56,-.075,.470))):
            top=np.array([sd*(.262+.0*row),HY+yt,zt]); tops[(sd,row)]=top
            for g in((19,21,23),(25,27,29),(31,33,35)):
                At=[point(np.array(sd*ribs[k]),np.array(xf),False) for k in g]; w=[f_at(p) for p in At]; m1=np.mean(At,0); wm=np.mean(w,0); J=top+(m1-top)*.60; fj=wm*.55; Ln(top,J,.0015,'line',zero,fj); J2=J+(np.mean(At[1:],0)-J)*.45; f2=wm*.78; Ln(J,At[0],.0011,'line',fj,w[0]); Ln(J,J2,.0012,'line',fj,f2); [Ln(J2,p,.0010,'line',f2,q) for p,q in zip(At[1:],w[1:])]
        # brake fan: 8 -> 4 -> 2 -> 1 -> toggle
        k_=[20,22,24,26,28,30,32,34]; At=[point(np.array(sd*ribs[k]),np.array(.995),False) for k in k_]; w=[f_at(p) for p in At]; pul=np.array([sd*.262,HY+.430,-.095]); mid=np.mean(At,0); jm=pul+(mid-pul)*.55; wj=np.mean(w,0); L4=[]; 
        for a in range(4): p=np.mean(At[2*a:2*a+2],0); j=p+(jm-p)*.28; fw=np.mean(w[2*a:2*a+2],0)*.96; L4.append((j,fw)); [Ln(j,At[2*a+b],.0010,'line_brake',fw,w[2*a+b]) for b in(0,1)]
        L2=[]
        for a in range(2): p=np.mean([L4[2*a][0],L4[2*a+1][0]],0); j=p+(jm-p)*.42; fw=(L4[2*a][1]+L4[2*a+1][1])/2; L2.append((j,fw)); [Ln(j,L4[2*a+b][0],.0011,'line_brake',fw,L4[2*a+b][1]) for b in(0,1)]
        [Ln(jm,j,.0012,'line_brake',wj,f) for j,f in L2]; Ln(pul,jm,.0014,'line_brake',wj*.9,wj); tg=np.array([sd*.300,HY+.300,-.060]); n=f'brake_{"l" if sd>0 else "r"}'; v.node(n,tg); A_([(tube([pul,tg],.0016,4,caps=False),'line_brake'),(tube(fillet_path([tg+np.array([0,0,0]),tg+np.array([0,-.045,.050]),tg+np.array([0,-.125,.050]),tg+np.array([0,-.125,-.050]),tg+np.array([0,-.045,-.050])],.022,4,closed=True),.0105,8,closed=True),'canvas'),(cyl(tg+np.array([0,-.125,-.048]),tg+np.array([0,-.125,.048]),.014,10,.004,1),'plastic_red')],n,lod=1); A_([(cyl(pul-np.array([.006,0,0]),pul+np.array([.006,0,0]),.012,12,.003,1),'alu')],'risers',lod=0)
    for mt in('line','line_brake'):
        ms=[];fs=[]
        for p,q,r,m_,fa,fb in lines:
            if m_==mt: m=cyl(p,q,r*1.25,3,caps=False); d=np.asarray(q)-np.asarray(p); t=((m.V-p)@d)/(d@d); ms.append(m); fs.append(fa+(np.asarray(fb)-fa)*t[:,None])
        M_=merge(ms); F_=np.concatenate(fs); v.add(M_,mt,'lines',lod=2,flap=lambda V,F_=F_: F_); v.parts[-1].update(m=M_,fixed=True)   # per-vertex flap weights: keep the vertices
    v.info['nlines']=len(lines)
    # ------------------------------------------------ risers, carabiners, spreader bars
    v.node('risers',HP)
    for sd in(1,-1):
        c=np.array([sd*.235,HY,0]); st=[]
        for row in range(3): t=tops[(sd,row)]; st.append(sweep(np.array([c+np.array([0,.030,0]),c+(t-c)*.30+np.array([0,.01,0]),t-np.array([0,.018,0])]),rect(-.0115,-.0012,.0115,.0012,0,1),up=(1,0,0) if 0 else (0,0,1) if row!=1 else (0,0,1),smooth=60)); A_([(tube(fillet_path([t+np.array([0,-.018,-.008]),t+np.array([0,.012,-.007]),t+np.array([0,.012,.007]),t+np.array([0,-.018,.008])],.006,3,closed=True),.0022,6,closed=True),'chrome')],'risers',lod=0)
        A_([(merge(st),'webbing')],'risers',lod=2); A_([(outw(extrude(P2(rpoly([(-.052,0,.012),(.052,0,.012),(.030,.050,.02),(-.030,.050,.02)],3)),.004,.001,1)).xf(np.array([[0,0,sd,c[0]-sd*.002],[0,1,0,c[1]+.012],[1,0,0,0],[0,0,0,1.]])),'webbing')],'risers',lod=1)
        kb=[np.array([0,-.052,-.0]),np.array([0,-.040,.026]),np.array([0,.030,.030]),np.array([0,.050,.0]),np.array([0,.030,-.030]),np.array([0,-.040,-.026])]; K_=lambda o,s=1.0: tube(fillet_path([o+k*s for k in kb],.018*s,4,closed=True),.0058*s,8,closed=True); A_([(K_(c),'alu'),(cyl(c+np.array([0,-.022,.029]),c+np.array([0,.022,.0315]),.0072,10,.002,1),'steel')],'risers',lod=1)
        fr,re=np.array([sd*.215,1.030,.365]),np.array([sd*.225,1.045,-.205]); d0=c+np.array([0,-.045,0]); A_([(sweep([d0,d0*.4+fr*.6+np.array([0,-.006,0]),fr],rect(-.016,-.010,.016,.010,.006,2),up=(0,1,0)),'alu'),(sweep([d0,d0*.4+re*.6+np.array([0,-.004,0]),re],rect(-.016,-.010,.016,.010,.006,2),up=(0,1,0)),'alu'),(ellipsoid(.020,.026,.030,12,8,tuple(d0)),'alu'),(K_(fr+np.array([0,-.030,0]),.85),'alu'),(K_(re+np.array([0,-.030,0]),.85),'alu')],'risers',lod=1)
    # ------------------------------------------------ harnesses
    def harness(n,z0,y0,hz,pro,acc):
        v.node(n,(0,y0,z0)); Q=lambda ps,lod=1: A_(ps,n,lod); T0=at(0,y0,z0)
        sp=rbox_div(.380,.060,.400,.026,3,(4,1,4)); sp=deform(sp,lambda V,N: np.stack([V[:,0],V[:,1]+np.where(V[:,1]>0,.016*(1-np.exp(-(V[:,0]/.12)**2)),0)+.030*smoothstep(.05,.20,V[:,2]),V[:,2]],1),55); Q([(sp.xf(T0@at(0,0,.02,rx=-6)),'canvas')],2)
        bk=pad(.390,.640,.070,.030,3,10,14,.012,.022,.09,ch=(-.12,.06,.20),q=.0014); Q([(bk.xf(T0@at(0,.350,-.235,rx=-16)),'canvas')],2)
        if pro:      # foam / airbag protector wrapping under the seat and up the back
            sec=[(.215,-.055,.030,.17),(.10,-.095,.070,.185),(-.05,-.115,.095,.19),(-.18,-.075,.140,.195),(-.27,.050,.150,.195),(-.33,.230,.120,.185),(-.375,.420,.085,.170),(-.400,.580,.055,.150),(-.405,.680,.025,.120)]; P=spline_path([(a,b) for a,b,_,_ in sec],26); tt=np.linspace(0,1,len(sec)); e=np.interp(np.linspace(0,1,26),tt,[s_[2] for s_ in sec]); w=np.interp(np.linspace(0,1,26),tt,[s_[3] for s_ in sec]); tg=unit(np.gradient(P,axis=0)); nn=np.stack([tg[:,1],-tg[:,0]],1); nn*=np.sign((nn@np.array([-.6,-.8])).mean()); rg_=[]
            for k in range(26):
                a=np.arange(28)/28*2*np.pi; sx=np.sign(np.cos(a))*np.abs(np.cos(a))**.55*w[k]; so=np.sign(np.sin(a))*np.abs(np.sin(a))**.65*e[k]*.5; rg_.append(np.stack([sx,P[k,1]+nn[k,1]*(so+e[k]*.35),P[k,0]+nn[k,0]*(so+e[k]*.35)],1))
            pr=loft(rg_,caps=(True,True),smooth=55); pr=outw(pr); cf=cKDTree(np.array(rg_).reshape(-1,3)).query(pr.V)[1].reshape(-1)%28; cf=cf[pr.F]; lo_,hi_=cf.min(1),cf.max(1); mid=np.where(hi_-lo_<=1,(lo_+hi_)/2,np.where(hi_-lo_==27,27.5,0)); k_=np.abs(np.cos(mid/28*2*np.pi))>.80; Q([(pr.select(k_).xf(T0),'canvas'),(pr.select(~k_).xf(T0),acc)],2); Q([(rbox(.11,.034,.012,.005,1).xf(T0@at(.0,.250,-.480,rx=-14)),'canvas'),(tube(fillet_path([(-.040,0,0),(-.040,0,-.028),(.040,0,-.028),(.040,0,0)],.012,3),.006,8).xf(T0@at(.13,.02,-.355,rx=-30)),'plastic_red')],1)
        else: Q([(rbox_div(.340,.460,.090,.040,3,(2,3,1)).xf(T0@at(0,.300,-.300,rx=-16)),acc),(rbox(.20,.16,.05,.020,2).xf(T0@at(0,.300,-.365,rx=-16)),'canvas')],2)
        for sd in(1,-1):
            hg=hz+np.array([0 if sd>0 else -2*hz[0],0,0]); hg=np.array([sd*abs(hz[0]),hz[1],hz[2]]); w3=lambda x,y,z: (T0@np.array([x,y,z,1]))[:3]; g=[]
            for t in np.linspace(0,1,6): a=w3(sd*.192,.020+.11*0,.180-.0*t)*(1-t)+w3(sd*.195,.300,-.260)*t; b=a*(.35)+hg*.65 if 0 else a+(hg-a)*.80; g.append([a+(b-a)*u_+np.array([sd*.012*math.sin(u_*np.pi),0,0]) for u_ in np.linspace(0,1,5)])
            m=grid(np.array(g),smooth=60); m=m if (m.N[:,0]*sd).sum()>0 else m.flip(); Q([(thicken(m,.006),'canvas')],2)
            web=lambda P,wd=.022,mt='webbing',up=(1,0,0): (sweep(spline_path(P,14),rect(-wd,-.0014,wd,.0014,0,1),up=up,smooth=60),mt)
            Q([web([hg+np.array([0,-.02,0]),w3(sd*.205,.16,.05),w3(sd*.185,-.02,.02),w3(sd*.10,-.045,.02)],up=(0,0,1)),web([w3(sd*.105,.655,-.330),w3(sd*.115,.700,-.240),w3(sd*.130,.600,-.120),w3(sd*.150,.380,-.075),hg*.5+w3(sd*.16,.22,-.03)*.5],.026,up=(1,0,0) if 0 else (0,0,1)),web([w3(sd*.180,.03,.19),w3(sd*.150,.135,.170),w3(sd*.070,.165,.165),w3(sd*.02,.120,.175)],.017,up=(0,0,1))],1)
            Q([(rbox(.040,.050,.014,.004,1,tuple(w3(sd*.150,.400,-.082))),'alu'),(rbox(.034,.028,.012,.004,1,tuple(w3(sd*.075,.168,.172))),'alu')],0)
        Q([(sweep(spline_path([(T0@np.array([x,y,z,1]))[:3] for x,y,z in((-.150,.340,-.070),(-.07,.330,-.020),(.07,.330,-.020),(.150,.340,-.070))],10),rect(-.014,-.0014,.014,.0014,0,1),up=(0,0,1)),'webbing'),(rbox(.050,.034,.014,.005,1,tuple((T0@np.array([0,.331,-.006,1]))[:3])),'alu')],1)
    v.mats['harness_red']=Mat((.42,.030,.020),.85,set=Tex('webbing'),shading='cloth'); harness('harness_passenger',.360,.620,np.array([.215,.985,.365]),False,'harness_red'); harness('harness_pilot',-.250,.655,np.array([.225,.995,-.205]),True,'harness_orange')
    # ------------------------------------------------ LOD3
    s=ribs[::3]; Xs=np.array([0,.10,.32,.65,1.0]); 
    for up,uvf in((True,UVt),(False,UVb)): S_,X_g=np.meshgrid(s,Xs,indexing='ij'); m=grid(point(S_,X_g,up,.02),smooth=60,uv=uvf(S_,X_g)); m=m if (m.N[:,1].sum()>0)==up else m.flip(); v.add_low(m,'paint','wing',flap=fl)
    ms=[];fs=[]
    for p,q,r,m_,fa,fb in lines:
        if r>=.0014: m=cyl(p,np.asarray(q),.006,3,caps=False); d=np.asarray(q)-p; t=((m.V-p)@d)/(d@d); ms.append(m); fs.append(fa+(np.asarray(fb)-fa)*t[:,None])
    F_=np.concatenate(fs); M_=merge(ms); v.add_low(M_,'line','lines',flap=lambda V,F_=F_: F_); v.low[-1].update(m=M_,fixed=True)
    for n,z,y in(('harness_passenger',.36,.62),('harness_pilot',-.25,.655)): v.add_low(rbox(.38,.60,.16,0,0,(0,y+.30,z-.26)).rot('x',-14,(0,y,z-.2)),'canvas',n); v.add_low(rbox(.38,.12,.42,0,0,(0,y-.02,z)),'canvas',n)
    print(id,'tris',v.tris(),'lines',len(lines),round(time.time()-t0,1),flush=True); return v
SCH={'a':dict(c1=(.97,.96,.93),c2=(.98,.72,.08),c3=(.06,.20,.34)),'b':dict(c1=(.97,.96,.93),c2=(.92,.20,.10),c3=(.09,.10,.12)),'c':dict(c1=(.10,.16,.24),c2=(.55,.85,.80),c3=(.97,.96,.93))}
def livery(v,k):
    q=SCH[k]; lv=v.lv.begin(); W_,H_=lv.A['top']; c1,c2,c3=q['c1'],q['c2'],q['c3']; Y=lambda s,x: H_-.06-x*float(at_(CC,s))*1.05; X=lambda s: s+SH+.05; ribs=np.linspace(-SH,SH,NC+1)
    for fc in('top','bot'):
        with lv.face(fc) as F:
            for i in range(NC):
                a,b=ribs[i],ribs[i+1]; j=abs(i-17.5); xs=lambda s: .46+.34*(abs(s)/SH)**1.6; P=lambda lo,hi,col: F.poly([(X(a),Y(a,lo(a))),(X(b),Y(b,lo(b))),(X(b),Y(b,hi(b))),(X(a),Y(a,hi(a)))],col)
                P(lambda s: xs(s)-.10,lambda s: xs(s)+.02,c2); P(lambda s: xs(s)+.02,lambda s: 1.05,c1); 
                if j>14.6: P(lambda s:-.02,lambda s: 1.05,c3)
                if j in(11.5,12.5): P(lambda s:-.02,lambda s: xs(s)-.10,c3 if j==11.5 else c2)
            for s in ribs: F.line((X(s),Y(s,-.02)),(X(s),Y(s,1.03)),(.10,.10,.11),.012,.38,cap=False)       # rib seams
            for x_ in((.02,.34,.70,.985) if fc=='top' else (.095,.30,.56,.80,.985)):
                pt=[(X(s),Y(s,x_)) for s in np.linspace(-SH,SH,90)]; F.poly(pt,(.10,.10,.11),.30,stroke=.012,close=False)
            if fc=='bot':
                for i in range(1,NC,2):
                    for x_ in(.095,.30,.56): s=ribs[i]; F.rect(X(s)-.035,Y(s,x_)-.07,X(s)+.035,Y(s,x_)+.07,(.12,.12,.13),.55,r=.02)
                F.text('VUELA MIRAFLORES',X(0),Y(0,.80),.42,'BarlowCondensed-BlackItalic',c3 if k!='c' else c1 if 0 else (.10,.16,.24),track=.05)
            else: F.text('GARÚA',X(0),Y(0,.78),.40,'BarlowCondensed-BlackItalic',c3 if k!='c' else (.10,.16,.24),track=.08)
    return lv.finish(f'{v.id}_{k}',dirt=.0,wear=.0,chips=.0,wheels=[],seed=700+ord(k),film=.02,paint_rough=.62,decal_rough=.62,rust=False,dust=(.55,.52,.46))
def meta(v):
    R_=lambda p: [round(float(x),3) for x in p]; info.record(v,'Alas Garúa','Tándem 41','glider',21,0,0,(0,HY+.3,0),role='aircraft',wheels=[],seats=[((0,.72,-.24),0,'','driver'),((0,.685,.37),0,'','pillion')],hulls=[info.hbox((-.24,.45,-.70),(.24,1.40,.62)),info.hull(np.concatenate([point(np.linspace(-SH*.45,SH*.45,7),np.full(7,x),u) for x in(0,.3,1) for u in(True,False)]))]+[info.hull(np.concatenate([point(sd*np.linspace(SH*.42,SH,6),np.full(6,x),u) for x in(0,.3,1) for u in(True,False)])) for sd in(1,-1)],gears=[],rev=0,drive='none',brake=0,steer=0,susp=(0,0,0),grip=0,cd=.05,area=38.0,
        paints=[('turquesa',(.010,.26,.30),22),('naranja',(.70,.16,.012),20),('rojo',(.50,.018,.016),16),('azul',(.014,.07,.36),16),('verde_lima',(.34,.58,.03),12),('magenta',(.42,.02,.16),8),('blanco',(.80,.80,.78),6),('amarillo',(.78,.50,.02),10),('violeta',(.12,.03,.30),6)],liveries=[('sol','paraglider_tandem_a',40),('fuego','paraglider_tandem_b',35),('noche','paraglider_tandem_c',25)],sound=dict(type='wind'),spawn=.0,price=14500,tank=0,crumple=[],top=14.5,joints={'wing':('free',(1,0,0),(-60,60)),'brake_l':('pull',(0,-1,0),(0,.62)),'brake_r':('pull',(0,-1,0),(0,.62))},
        extra=dict(flight=dict(span=11.0,flatSpan=13.1,area=38.5,aspect=5.0,cells=NC,trim=10.6,stall=7.2,fast=14.2,sink=1.15,glide=8.6,maxLoad=220),hang=R_((0,HY,0)),lineLength=LL,flap=dict(stream='flap',channels=['brakeLeft','brakeRight','flutter','collapse'],brakeDrop=[0,-.62,.16]),toggles=[R_((.300,1.255,-.060)),R_((-.300,1.255,-.060))],optional=['lines'],rider=dict(grips=[R_((.300,1.255,-.060)),R_((-.300,1.255,-.060))])))
if __name__=='__main__': v=build(); v.stats(14) if '-s' in sys.argv else None; v.export(maxd=(30,90,300)); [livery(v,k) for k in SCH]; meta(v)
