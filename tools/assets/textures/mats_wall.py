"""WALL group (ids 0-47). Real sizes are Lima practice: 24x9 caravista, 23x12 pandereta, 39x19 block, 25x25 pastelero, 60 cm porcelain."""
from mkit import *
# ---------------------------------------------------------------- plasters
@mat('plaster_fine','wall','plaster',(.66,.7),tint=1,desc='smooth painted cement render, faint trowel waves')
def _():
    L=paint(ph('beige_wall_001'),.64,.7,.80,.7); undul(L,.00035,3,14,11); L.addh(noise(W,12,1.0,300,900)*.00002); return aged(L,.03,13)
@mat('plaster_medium','wall','plaster',(.62,.75),tint=1,desc='float-finished painted render (tarrajeo frotachado)')
def _():
    L=ph('painted_plaster_wall'); Y=lum(L.alb); despot(L,gauss(Y,9)<.925*gauss(Y,90),grow=14,seed=22,tries=90)   # sooty hand-sized smudges that would give the repeat away
    L=paint(L,.60,.8,.88,.8,.4); undul(L,.0004,3,12,21); return aged(L,.035,23)
@mat('plaster_rough','wall','plaster',(.6,.8),tint=1,desc='rough grained render (tarrajeo graneado), painted')
def _():
    L=cover_lines(ph('plastered_wall_02'),[2.5,516,1026,1535.5],seed=31)   # the scan has a joint every 56 cm
    L=paint(L,.56,.75,.90,.6,.4); undul(L,.0005,2,10,32); return aged(L,.04,33)
@mat('plaster_weathered','wall','plaster',(.6,.8),tint=1,desc='sun-bleached, rain-streaked old paint')
def _():
    L=Q(ph('red_plaster_weathered'),2,14,41,m=3.0); flatten(L,.40,.9); uniformise(L,.5,.6); neutral(L); calib(L,.50,.88); rlev(L,.9,.8); g=np.clip(streaks(42,9,140,9),0,3); L.alb*=np.exp(-.07*g)[...,None]; return calib(L,.50)
@mat('plaster_peeling','wall','plaster',(.6,.8),tint=1,alpha='tint',desc='flaking paint over grey render; alpha marks intact paint')
def _():
    L=synth(ph('white_rough_plaster'),3.2,seed=51,rot=True,rad=.38); flatten(L,.6,.7); Y=lum(gauss(L.alb,.8)); t=smooth(.27,.46,Y); P=L.copy(); neutral(P); a=mix(tone(L.copy(),(.40,.36,.30),.7).alb*.95,P.alb,t); L.alb=a; m=lum(a)[t>.9].mean(); L.alb*=.62/m; Y=lum(L.alb); L.alb*=(np.where(Y>.64,.64+.35*(Y-.64),Y)/np.maximum(Y,1e-3))[...,None]; L.tint=t; L.rough=np.clip(mix(np.full_like(t,.93),.62+.25*(L.rough-L.rough.mean()),t),.3,1); return L
@mat('plaster_stained','wall','plaster',(.6,.8),tint=1,alpha='tint',desc='salt, soot and run-off stains on painted render')
def _():
    L=Q(ph('worn_mossy_plasterwall'),2,14,61,m=3.0); flatten(L,.45,.85); uniformise(L,.45,.55); landmarks(L,.03,.16,2.8,seed=62,tries=60); Y=lum(gauss(L.alb,1.5)); Y/=Y.mean(); t=smooth(.35,.95,Y); a=L.alb; g=tone(L.copy(),(.36,.33,.28),.85).alb; n=neutral(L.copy()).alb; L.alb=mix(g,n,t); calib(L,.46,.72); L.tint=.25+.75*t; rlev(L,.88,.7); return L
@mat('stucco_coarse','wall','plaster',(.6,.8),tint=1,desc='coarse spatter stucco (escarchado)')
def _():
    L=paint(Q(ph('white_stucco_02'),2,12,71,m=2.8),.55,.75,.9,.6,.4); return finish(aged(L,.03,73),1.0,1.0)
# ---------------------------------------------------------------- concrete
def grey(L,target,sat=.3,contrast=.8,rough=.75,rk=.8,cut=.6,k=.85): flatten(L,cut,k); calib(L,target,contrast,sat); return rlev(L,rough,rk)
@mat('concrete_smooth','wall','concrete',(.55,.6),desc='fair-faced concrete with air holes')
def _(): return aged(grey(Q(ph('concrete_floor'),2,10,81,m=3.2),(.355,.345,.325),.16,.75,.74),.04,83)
@mat('concrete_board_formed','wall','concrete',(.55,.65),stoch=False,desc='board-marked concrete, horizontal boards ~18 cm')
def _(): return finish(grey(ph('concrete_layers_02'),(.33,.32,.30),.55,.85,.80,cut=1.0,k=.7),.8,1)
@mat('concrete_panels','wall','concrete',(.55,.6),stoch=False,cells=(2,2),desc='formwork panels 1.35 m with tie holes')
def _(): return aged(grey(ph('concrete_wall_008'),(.36,.35,.33),.35,.9,.72,cut=1.0),.03,93)
@mat('concrete_weathered','wall','concrete',(.55,.7),desc='old exposed concrete, patched and streaked')
def _():
    L=grey(Q(ph('concrete_wall_007'),2,10,101,m=3.2),(.30,.285,.255),.5,1.0,.84,cut=.45); landmarks(L,.04,.20,2.6,seed=104,relief=True,tries=70); uniformise(L,.5,.5); g=np.clip(streaks(103,9,120,8),0,3); L.alb*=np.exp(-.07*g)[...,None]; return calib(L,(.295,.28,.25))
@mat('concrete_block','wall','concrete',(.55,.75),cells=(5,10),desc='39x19 cm concrete block, raked cement joints')
def _():
    f=grey(ph('granular_concrete'),(.33,.325,.31),.25,.9,.92,cut=.3); mo=grey(ph('rough_concrete'),(.36,.35,.33),.2,.7,.94,cut=.3); return masonry(2.0,bond(2.0,5,10,.011,.5,.0012,3,.002,.001),f,mo,111,rad=.004,bevel=.005,depth=.006,edge=.0011,tone=.032,hue=.006,evn=.9,tilt=.003,lift=.0006,mdet=.22)
# ---------------------------------------------------------------- brick
@mat('brick_red','wall','brick',(.6,.8),cells=(12,40),desc='orange-red facing brick (caravista), 23x7 cm module')
def _():
    L=Q(ph('red_brick'),2,14,121,grid=(6,10)); flatten(L,.22,.85); uniformise(L,.30,.55); calib(L,(.27,.135,.088),.92,.85); rlev(L,.9,.8); return finish(L,.8,1)
@mat('brick_dark','wall','brick',(.65,.7),cells=(8,22),desc='dark vitrified brick')
def _():
    L=ph('brick_wall_10'); a=gauss(L.alb,1.0); Y=lum(a); despot(L,(a[...,2]>.095)&(a[...,2]>.60*a[...,0])&(Y>2.6*gauss(Y,30)),[(j*W*2//22,i*W//8) for j in range(11) for i in range(8)]);   # lime splashes, covered with the same place of another brick
    flatten(L,.28,.85); uniformise(L,.35,.5); calib(L,(.082,.061,.051),.90,.65); return finish(rlev(L,.76,.9),.9,1)
@mat('brick_long','wall','brick',(.65,.7),cells=(6,44),desc='long thin clinker cladding 39x4 cm, warm grey-brown')
def _():
    m=2.4; rng=np.random.default_rng(5); off=[0,.5,.25,.75,.1,.6,.35,.85]; s=grey(ph('granular_concrete'),.155,0,.85,.80,cut=.15,k=.95); s.bump(.75); dr=noise(W,132,1.2,60,700,ax=9,ay=1); s.addh(dr*.00011); fl=smooth(.35,1.7,noise(W,133,1.8,5,46,ax=2.2,ay=1)+.25*noise(W,134,1.0,60,500)); s.alb=(lum(s.alb)[...,None]*np.array([1.40,.96,.70],F)*np.exp(.055*dr)[...,None]*(1-fl[...,None]*np.array([.46,.40,.34],F))).astype(F); s.rough=np.clip(s.rough-.16*fl,.35,.95); calib(s,(.215,.150,.110)); mo=grey(ph('rough_concrete'),(.20,.19,.175),.2,.7,.95,cut=.3)
    return masonry(m,bond(m,6,44,.007,0,.0006,7,.001,.0006,pattern=lambda j:off[j%8]),s,mo,131,rad=.002,bevel=.003,depth=.007,edge=.0008,tone=.075,hue=.018,evn=.85,tilt=.008,lift=.0011,rvar=.06,mdet=.12)
@mat('brick_painted','wall','brick',(.65,.6),tint=1,cells=(8,20),desc='thick masonry paint over old brick')
def _():
    L=ph('painted_worn_brick'); flatten(L,.5,.85); landmarks(L,.018,.09,2.6,seed=139,relief=True,shifts=[(j*W*2//20,i*W//8) for j in range(10) for i in range(8)]); neutral(L); calib(L,.58,.8); return finish(rlev(L,.72,.8),1.0,1)
@mat('brick_pandereta','wall','brick',(.58,.9),cells=(9,16),desc='raw hollow clay brick party wall (ladrillo pandereta 23x12), grooved faces, squeezed-out cement')
def _():
    m=2.2; nx,ny=9,16; f=acg('Bricks052',1.25); 
    c=ph('clay_plaster'); flatten(c,.3,.9); calib(c,(.40,.180,.095),.8,.9); r=bond(m,nx,ny,.018,.5,.0022,17,.005,.002); U=raster_units(W,m,r,.003,edge=edgy(m,142,.4,.015),edge_amp=.0014)
    rng=np.random.default_rng(145); n=U.n; B=unit_tex(U,c,143,1.0,(0,2)); base=np.array([[.42,.185,.098],[.47,.235,.135],[.36,.145,.075],[.50,.28,.175],[.30,.125,.075]],F); pick=deal(U,5,[.42,.24,.17,.11,.06],rng); col=base[pick]*np.exp(loosen(U,rng.normal(0,.07,n)))[:,None]*np.exp(rng.normal(0,.02,(n,3)))
    Y=lum(B.alb); B.alb=per(U,col,1.0)*(Y/Y.mean())[...,None]; I=np.maximum(U.id,0)
    pitch=.0112; ph0=rng.uniform(0,1,n)[I]; gr=np.cos(2*math.pi*(U.ly/pitch+ph0*.15)); gr=np.sign(gr)*np.abs(gr)**.6; inside=smooth(-.004,-.010,U.sd); wearg=n01(noise(W,146,1.8,6,60)+.6,.8)*per(U,rng.uniform(.5,1.15,n)); H=(gr*.5-.5)*.0021*inside*wearg
    drag=noise(W,147,1.0,60,700,ax=6,ay=1); H=H+drag*.00016; B.addh(H.astype(F)); B.alb*=(1-.20*np.clip(-H/.0021,0,1))[...,None]
    burn=np.clip(noise(W,148,2.0,4,30)-1.15,0,1)*per(U,(rng.random(n)<.35).astype(F)); B.alb=mix(B.alb,B.alb*np.array([.45,.42,.5],F),np.clip(burn*1.4,0,.8)); salt=np.clip(noise(W,149,1.8,5,90)-1.0,0,1.2)*n01(noise(W,150,1.2,40,500),1.); B.alb=mix(B.alb,np.broadcast_to(np.array([.62,.56,.49],F),B.alb.shape),np.clip(salt*.55,0,.6)); B.rough[:]=np.clip(.90+.04*noise(W,151,1.5,5,200),.7,1)
    B.addh(profile(U.sd,.006,.004,2)); tx,ty=per(U,rng.normal(0,.010,n)),per(U,rng.normal(0,.012,n)); B.sx+=tx; B.sy+=ty; B.h+=tx*U.lx+ty*U.ly+per(U,rng.normal(0,.0022,n))
    M=fit(relay(ph('rough_concrete'),m=.62),m); flatten(M,.25,.9); calib(M,(.335,.320,.295),.75,.35); M.bump(.55); M.rough[:]=.95; blob=noise(W,152,2.4,10,70); lob=noise(W,153,1.9,5,26); slop=.0040+.0038*blob+.0062*np.clip(lob,-.9,2.2)+.0009*noise(W,156,1.0,60,400); bulge=np.clip(.55+.45*blob+.25*lob,.1,1.7); cen=smooth(-.016,.006,U.sd); body=gauss((-.0050+bulge*.0088*cen).astype(F),3.0); M.h=M.h*.8+body; g_=grad(body,m); M.sx=M.sx*.8+g_[0]; M.sy=M.sy*.8+g_[1]
    t=np.clip(.5-(U.sd+slop)/(2*1.3*m/W),0,1).astype(F); L=blend(M,B,t); sm=np.clip(noise(W,154,1.7,6,70)-.75,0,1)*t*smooth(-.05,-.004,U.sd); L.alb=mix(L.alb,np.broadcast_to(np.array([.36,.33,.29],F),L.alb.shape),np.clip(sm*.8,0,.75)); L=finish(L,1.0,.3); dust(L,.07,(.40,.34,.27),155,.6); return calib(L,(.335,.190,.125),1.0)
# ---------------------------------------------------------------- stone
@mat('stone_clad_grey','wall','stone',(.72,.4),desc='split-face grey stone strips',stoch=False,cells=(8,44))
def _(): return finish(grey(ph('exterior_wall_cladding'),(.225,.215,.20),.7,1.15,.80,cut=.5),1.0,1)
@mat('stone_clad_beige','wall','stone',(.68,.5),desc='rusticated beige stone 40x20',stoch=False,cells=(5,10))
def _():
    L=ph('seaworn_stone_tiles'); flatten(L,.6,.85); calib(L,(.42,.345,.245),.85,.9); return finish(rlev(L,.85,.8),1.0,1)
def slabs(src,m,nx,ny,joint,seed,mo=(.30,.29,.27),shift=0.0,tone=.05,hue=.01,rough=None,depth=.0025,bevel=.0015,tilt=.0012,scale=1.0,rots=(0,2),rk=1.0,rad=.0015,pattern=None,lift=.0002,edge=.0002,rvar=.015):
    if rough is not None: rlev(src,rough,rk)
    return masonry(m,bond(m,nx,ny,joint,shift,0,seed,0,0,pattern),src,plain(mo,.9,m,seed+40,.10,.00008),seed,rad=rad,bevel=bevel,depth=depth,edge=edge,tone=tone,hue=hue,tilt=tilt,lift=lift,rvar=rvar,scale=scale,rots=rots,mdet=1.0,ao=.8)
@mat('marble_white','wall','stone',(.94,.06),cells=(2,4),desc='polished white marble cladding 120x60')
def _():
    s=acg('Marble001',1.6); flatten(s,.8,.4); calib(s,(.70,.69,.67),1.5,.55); tone(s,(.70,.69,.67),.6); s.bump(0); return slabs(s,2.4,2,4,.003,171,(.52,.51,.48),0,.03,.0015,.16,.0012,.0010,.0010)
@mat('granite_black','wall','stone',(.95,.04),cells=(4,4),desc='polished black granite 60x60')
def _():
    s=plain((.017,.017,.0185),.10,.8,182,.25,0,.015); d1,d2,i,_=voronoi(W,170,183); rng=np.random.default_rng(184); big=rng.random(170*170); g=(big[i]>.80)*smooth(.55,.18,d1*170)*(.35+.65*rng.random(170*170)[i]); d1,d2,i,_=voronoi(W,420,185); f=(rng.random(420*420)[i]>.86)*smooth(.6,.25,d1*420)*rng.random(420*420)[i]
    s.alb=(s.alb+np.array([.075,.078,.085],F)*g[...,None]+np.array([.19,.19,.20],F)*f[...,None]).astype(F); return slabs(s,2.4,4,4,.002,181,(.05,.05,.05),0,.03,0,.10,.0008,.0008,.0010)
@mat('granite_grey','wall','stone',(.88,.12),cells=(4,6),desc='honed grey granite cladding 60x40')
def _():
    s=acg('Granite002A',.9); flatten(s,.3,.8); calib(s,(.36,.355,.345),1.0,.8); return slabs(s,2.4,4,6,.004,191,(.27,.265,.25),.5,.045,.003,.34,.0018,.0012,.0014)
@mat('travertine','wall','stone',(.8,.3),cells=(4,6),desc='filled travertine 60x40')
def _():
    s=acg('Travertine009',1.2); flatten(s,.35,.7); calib(s,(.55,.475,.375),1.35,.8); pit=np.clip(noise(W,203,.9,60,600,ax=3.5,ay=1)-1.75,0,1); s.addh(-pit*.0012); s.alb*=(1-.35*np.clip(pit*2,0,1))[...,None]; return slabs(s,2.4,4,6,.003,201,(.44,.37,.28),.5,.05,.008,.36,.0015,.0010,.0012)
@mat('tile_mosaic_small','wall','tile',(.95,.05),tint=1,cells=(40,40),desc='2.5 cm vitreous mosaic, tone varies tile by tile')
def _():
    m=1.0; g=glaze(.60,.16,m,211,.00010,.00002,.05); return masonry(m,bond(m,40,40,.0024,0,.0003,5,.012,.0002),g,plain(.42,.92,m,215,.10,.00006),213,rad=.0012,bevel=.0016,depth=.0014,edge=.0002,tone=.13,hue=.0,tilt=.022,lift=.0002,rvar=.05,ao=.9)
@mat('tile_facade_large','wall','tile',(.9,.12),tint=1,cells=(4,4),desc='60x60 porcelain stoneware, cement look')
def _():
    s=ph('concrete_floor_worn_001'); flatten(s,.6,.6); neutral(s); calib(s,.55,.45); s.bump(.10); return slabs(s,2.4,4,4,.003,221,(.30,.295,.285),0,.012,.0,.42,.0015,.0008,.0012)
@mat('tile_ceramic_brick','wall','tile',(.93,.06),cells=(8,32),desc='glazed brown brick-format ceramic (fachaleta) 24x6')
def _():
    m=2.0; s=glaze((.20,.095,.045),.24,1.0,231,.00020,.00006,.14); s.alb=mix(s.alb,np.broadcast_to(np.array([.09,.045,.026],F),s.alb.shape),n01(noise(W,234,1.4,24,200)-.5,.8)*.42); s.addh(noise(W,235,1.4,30,300,ax=4,ay=1)*.00010); return masonry(m,bond(m,8,32,.008,.5,.0004,9,.0015,.0004),s,grey(ph('rough_concrete'),(.33,.315,.29),.2,.6,.93,cut=.3),233,rad=.002,bevel=.003,depth=.0035,edge=.0005,tone=.13,hue=.03,tilt=.007,lift=.0004,rvar=.05,mdet=.06)
# ---------------------------------------------------------------- wood
@mat('wood_slats','wall','wood',(.7,.4),stoch=False,cells=(33,1),desc='vertical timber-composite battens 6 cm')
def _():
    L=ph('synthetic_wood'); flatten(L,.5,.8); calib(L,(.205,.105,.055),1.05,.95); return finish(rlev(aged(L,.05,243,12),.62,.9),1.0,1)
def vgrain(i,res='2k'): return rot90(ph(i,res),1)
@mat('wood_panel','wall','wood',(.75,.3),cells=(2,4),desc='wood-veneer facade panels 120x60 with open joints')
def _():
    s=ph('walnut_veneer_02'); flatten(s,.4,.5); calib(s,(.24,.125,.062),1.1,1.1); return slabs(s,2.4,2,4,.008,251,(.02,.018,.016),0,.10,.02,.46,.006,.0015,.0015,1.0,(0,2))
@mat('wood_planks_weathered','wall','wood',(.6,.6),stoch=False,cells=(1,13),desc='grey-brown sea-weathered horizontal planks')
def _():
    L=ph('weathered_brown_planks'); flatten(L,.45,.85); rng=np.random.default_rng(282); landmarks(L,.016,.10,2.3,seed=283,most=120,shifts=[(int(round(j*W/13)),int(rng.integers(W))) for j in range(13) for _ in range(9)]); uniformise(L,.40,.65); calib(L,(.185,.140,.105),.95,.65); return finish(rlev(L,.84,.8),1.0,1)
@mat('timber_beam_dark','wall','wood',(.75,.4),desc='old dark-stained beam, grain vertical (v)')
def _():
    L=Q(ph('rough_wood'),2,8,271); flatten(L,.18,.9); landmarks(L,.008,.045,2.7,seed=272,tries=110,most=140); uniformise(L,.25,.5); calib(L,(.060,.036,.022),.80,.6); return finish(rlev(L,.62,.7),.9,1)
# ---------------------------------------------------------------- metal
@mat('alu_panel','wall','metal',(.97,.0),tint=1,cells=(2,2),desc='painted aluminium composite cassette 120 cm, open joints')
def _():
    m=2.4; s=plain(.60,.36,m,281,.012,.0,.03); s.addh(noise(W,284,2.8,2,8)*.00035); s.addh(noise(W,285,.8,400,1000)*.000006); s=aged(s,.016,286,9); return runs(masonry(m,bond(m,2,2,.014,0,0,1,0,0),s,plain(.03,.8,m,288,.1),283,rad=.004,bevel=.004,depth=.018,edge=0,tone=.012,hue=0,tilt=.0016,lift=.0004,rvar=.01,rots=(0,),flip=False,ao=1.0),2,.085,287)
@mat('metal_corrugated','wall','metal',(.95,.02),stoch=False,desc='galvanised corrugated sheet (calamina), ribs along v')
def _():
    # 76 mm pitch. Rust starts in small pits, bleeds down the valleys (+v) and sits in a pale zinc-oxide bloom
    L=relay(ph('corrugated_iron_03'),m=4.0); flatten(L,1.0,.7); calib(L,(.40,.405,.40),.6,.4); va=L.h-gauss(L.h,.05*W/L.m); va=smooth(.6,-1.1,va/va.std()); b=noise(W,293,1.5,8,110,ax=1,ay=2.4)+.5*noise(W,295,1.1,60,800,ax=1,ay=1.5)+.5*noise(W,292,2.0,2,8); r=smooth(2.75,3.35,b); y=np.arange(W)/W*L.m; k=np.exp(-y/.20); run=np.fft.irfft(np.fft.rfft(gauss(r,2),axis=0)*np.fft.rfft(k/k.sum())[:,None],n=W,axis=0).astype(F); run=np.clip(run*7,0,1)*n01(streaks(294,40,700,9)-.1,1.1)*(.25+.75*va); w=smooth(.6,2.6,noise(W,296,1.6,5,110,ax=1,ay=2)+.35*noise(W,297,1.0,60,900))*(1-r)
    f=noise(W,298,1.2,60,700); ru=np.array([.215,.092,.037],F)*np.exp(np.array([.30,.40,.45],F)*np.clip(f,-2,2)[...,None]*.6); L.alb=mix(L.alb,np.broadcast_to(np.array([.47,.475,.46],F),L.alb.shape),w*.35); L.alb=mix(L.alb,np.broadcast_to(np.array([.27,.175,.108],F),L.alb.shape),run*.50); L.alb=mix(L.alb,ru,r*.95); L.metal=np.clip(.55-.35*w-.35*run-.55*r,0,1).astype(F); L.rough=np.clip(.50+.3*(L.rough-L.rough.mean())+.14*w+.18*run+.36*r,.2,1); L.addh(gauss(r,1.2)*.00025); return finish(L,1.0,1)
@mat('metal_painted','wall','metal',(.97,.02),tint=1,alpha='tint',desc='enamelled sheet steel, scratches and rust spots; alpha marks paint')
def _():
    L=Q(ph('green_metal_rust'),2,10,301); flatten(L,.5,.85); a=L.alb; g=np.log(np.maximum(a,1e-4)); mu=avg(g); d=g-mu; dv=(d[...,0]-d[...,1]); t=1-smooth(.18,.55,gauss(dv,1.0)); N=neutral(L.copy()); calib(N,.60,.55); Yn=lum(N.alb); N.alb*=(np.where(Yn>.63,.63+.22*(Yn-.63),Yn)/np.maximum(Yn,1e-3))[...,None]; calib(N,.60); ru=mix(np.array([.20,.075,.028],F)*np.ones_like(a),np.array([.42,.24,.09],F)*np.ones_like(a),smooth(.9,.25,dv)); L.alb=mix(ru,N.alb,t); L.tint=t; L.rough=np.clip(mix(np.full_like(t,.85),.34+.5*(L.rough-L.rough.mean()),t),.12,1); return L
@mat('metal_brushed','wall','metal',(.98,.0),desc='anodised / brushed aluminium, brushing along u')
def _():
    L=acg('Metal009',.5); flatten(L,.12,.92); uniformise(L,.10,.6); calib(L,(.66,.665,.67),.30,.4); L.bump(.35); L.metal[:]=1; return rlev(L,.35,.45)   # single brush lines are finer than a texel: what is left is a silky streakiness
@mat('metal_rust','wall','metal',(.8,.4),desc='uniform coarse rust')
def _():
    L=synth(ph('rust_coarse_01'),2.4,seed=321,rad=.45,rot=True); flatten(L,.09,.93); uniformise(L,.12,.75); landmarks(L,.008,.05,3.0,seed=322); calib(L,(.155,.064,.030),.9,.8); recolour(L,[(.26,.115,.042),(.075,.042,.030)],323,.55,(L.m/.35,L.m/.012)); mottle(L,.10,326,.30,.010,1.3,.03); calib(L,(.155,.066,.032)); L.metal[:]=0; return rlev(L,.86,.8)
@mat('metal_dark','wall','metal',(.98,.0),desc='bronze/black anodised window and door profile')
def _():
    L=acg('Metal036',1.0); flatten(L,.4,.8); calib(L,(.095,.086,.078),.9,.8); L.metal[:]=1; return rlev(L,.34,.8)
@mat('steel_galvanized','wall','metal',(.97,.02),desc='hot-dip galvanised steel, zinc spangle 8-30 mm, fine scratches')
def _():
    # zinc crystals of 8-30 mm over the whole sheet, each with six fern-like sectors; below them the scan with its scratches and clouds
    m=1.0; L=acg('Metal038',m); flatten(L,.05,.93); uniformise(L,.08,.7); calib(L,(.47,.48,.485),.28,.3); L.bump(.09); P=spaced(56,471,.5,.30); n=len(P); rng=np.random.default_rng(472); jx,jy=[noise(W,473+k,1.7,20,160)*.0011*W/m for k in(0,1)]
    e,i=cells_true(W,P); e=warp(e,jx,jy)*m; i=warp(i.astype(F),jx,jy,cv2.INTER_NEAREST).astype(int); c=(np.arange(W)+.5)/W; dx=np.mod(c[None]-P[i,0]+.5,1)-.5; dy=np.mod(c[:,None]-P[i,1]+.5,1)-.5
    th=rng.uniform(0,np.pi/3,n)[i]; a=np.mod(np.arctan2(dy,dx)-th,2*np.pi); k=np.floor(a/(np.pi/3)); d=th+(k+.5)*np.pi/3; u=dx*np.cos(d)+dy*np.sin(d); v=np.abs(-dx*np.sin(d)+dy*np.cos(d)); q=(u-.55*v)*m   # needles branch off the six arms
    tab=cv2.GaussianBlur(rng.standard_normal((1,8192)).astype(F),(0,0),1.3); tab/=tab.std(); fern=tab[0][(np.floor(q/.00034).astype(int)+rng.integers(0,8192,n)[i])%8192]; fern=gauss(fern,.8); g=np.clip(rng.normal(0,1,n),-1.8,1.8)[i].astype(F); g2=rng.normal(0,1,(n,6))[i,k.astype(int)%6].astype(F); show=.62+.38*n01(noise(W,476,2.0,2,9),.8)
    t=(.150*g+.050*g2+.040*fern*(.6+.4*g2*np.sign(g)))*show; L.alb=np.clip(L.alb*np.exp(t)[...,None]*(1-.07*smooth(.0006,.0001,e)*show)[...,None],0,1).astype(F); L.rough=np.clip(L.rough-(.10*g+.03*fern)*show,.05,1).astype(F); tx,ty=[rng.normal(0,.013,n)[i].astype(F)*show for _ in(0,1)]; L.sx=L.sx+tx; L.sy=L.sy+ty
    calib(L,(.47,.48,.485)); L.metal[:]=1; return rlev(L,.42,1.0)
# ---------------------------------------------------------------- roofs
@mat('roof_tile_clay','wall','brick',(.6,.75),stoch=False,cells=(23,1),desc='barrel clay tile (teja), slope along v')
def _():
    L=relay(ph('clay_roof_tiles_02'),m=3.2); flatten(L,.9,.8);   # 14 cm wide, 31 cm exposed: the common teja of Lima's older houses
    calib(L,(.33,.135,.062),.8,.85); dust(L,.10,(.42,.34,.26),343,.5); return finish(L,1.0,1)
@mat('roof_membrane','wall','plastic',(.85,.15),stoch=False,cells=(3,1),desc='aged asphalt roll roofing with lapped seams every metre')
def _():
    m=3.0; g=relay(ph('granular_concrete'),m=.75); L=synth(g,m,seed=351,rot=True); flatten(L,.10,.92); uniformise(L,.2,.6); calib(L,(.115,.113,.108),.9,.3); L.bump(.45); x=(np.arange(W)+.5)/W*m; s=np.zeros((W,W),F); wob=noise(W,352,2.6,2,7)*.0030   # the roll is laid by hand, but it is a straight-cut roll
    for k in range(3): s=np.maximum(s,smooth(.0,.004,(np.mod(x[None]+wob-k*1.0+m/2,m)-m/2))*smooth(.10,.098,(np.mod(x[None]+wob-k*1.0+m/2,m)-m/2)))
    L.addh(s*.0032); wr=np.clip(noise(W,353,2.2,4,30,ax=1,ay=2.5)-1.1,0,2); L.addh(wr*.0022); e=np.abs(np.gradient(s,axis=1))>.02; L.alb*=(1-.35*gauss(e.astype(F),2.5).clip(0,1))[...,None]; mottle(L,.07,355,.7,.03,1.6,.015); q=noise(W,354,1.5,m/.8,m/.02); L.alb=mix(L.alb,np.broadcast_to(np.array([.34,.30,.24],F),L.alb.shape),np.clip(.145+.030*q,0,.4)); return finish(calib(rlev(L,.90,.6),(.147,.140,.127)),.9)
@mat('roof_gravel','wall','pebble',(.6,.4),desc='ballast gravel')
def _():
    L=ph('gravel_floor_02'); flatten(L,.4,.9); calib(L,(.31,.29,.255),.9,.9); dust(L,.10,(.38,.33,.26),363,.8); return finish(rlev(L,.93,.6),.9,1)
@mat('roof_pavers','wall','brick',(.58,.85),cells=(8,8),desc='ladrillo pastelero: 25 cm clay roof pavers in sandy cement, dusty')
def _():
    m=2.08; c=ph('clay_plaster'); flatten(c,.25,.9); calib(c,(.40,.235,.150),.85,.65); c.bump(.35); gr=noise(W,376,.9,150,950); c.addh(gr*.00010); c.alb*=np.exp(.05*gr-.16*np.clip(noise(W,377,.7,120,800)-1.7,0,2))[...,None]; rng=np.random.default_rng(3); mo=grey(ph('rough_concrete'),(.36,.33,.285),.4,.7,.95,cut=.3)
    L=masonry(m,bond(m,8,8,.014,0,.002,37,.006,.002),c,mo,371,rad=.003,bevel=.005,depth=.004,edge=.0007,tone=.055,hue=.014,evn=.8,tilt=.006,lift=.0011,mdet=.20); D,S=cracks(m,5,372,length=(.12,.4)); crackle(L,D,S,.0012,.003,.4,373); mottle(L,.05,374,.5,.02,1.5,.015); dust(L,.24,(.43,.36,.28),375,.7); return rlev(L,.93,.5)
@mat('roof_concrete_dusty','wall','concrete',(.5,.8),desc='flat-roof screed under desert dust, dried puddle rims')
def _():
    L=Q(ph('brushed_concrete'),2,12,381,m=4.0); flatten(L,.7,.85); calib(L,(.30,.28,.25),.9,.4); p=noise(W,383,2.4,2,18); rim=np.exp(-((p-.35)/.10)**2)*.5+np.exp(-((p-.75)/.07)**2)*.35; dust(L,.42,(.42,.355,.27),384,.5); L.alb=L.alb*(1+.10*rim)[...,None]*(1-.10*smooth(.4,1.2,p))[...,None]; D,S=cracks(4.0,7,385,length=(.6,2.2),wander=.22); crackle(L,D,S,.0016,.004,.5,386); return rlev(L,.94,.4)
# ---------------------------------------------------------------- adobe
def mud(target=(.40,.285,.185),sat=.7): c=ph('clay_plaster'); flatten(c,.4,.85); return rlev(calib(c,target,1.0,sat),.95,.4)
@mat('adobe_brick','wall','dirt',(.45,.95),cells=(5,16),desc='eroded adobe blocks 40x13 in mud mortar')
def _():
    m=2.1; f=ph('clay_block_wall'); flatten(f,.16,.9); f.bump(.55); g=fit(ph('clay_plaster'),f.m); f=blend(f,g,.35+.40*n01(noise(W,398,1.6,6,60),1.)); calib(f,(.36,.265,.180),.65,.7); f.bump(.75); mo=mud((.39,.29,.20)); r=bond(m,5,16,.020,.5,.004,41,.012,.006); L,U,B,t=masonry(m,r,f,mo,391,rad=.012,bevel=.022,depth=.013,edge=.004,efreq=(.6,.035),tone=.07,hue=.02,tilt=.022,lift=.0035,mdet=.8,pk=1.7,aa=3.0,ret=True,ao=1.0); straw=np.clip(noise(W,394,.5,120,700,ax=1,ay=5)-2.3,0,1); L.alb=mix(L.alb,np.broadcast_to(np.array([.50,.40,.26],F),L.alb.shape),np.clip(straw*1.5,0,.7)); return dust(L,.16,(.43,.34,.24),395,.6)
@mat('adobe_plaster','wall','dirt',(.45,.95),desc='hand-smoothed mud plaster, hairline shrinkage cracks')
def _():
    L=Q(mud((.42,.305,.205),.7),2,12,401,m=3.0); D,S=cracks(3.0,26,403,length=(.15,.7),wander=.4,branch=.05); crackle(L,D,S,.0010,.003,.55,404); st=np.clip(noise(W,405,.4,200,900)-2.4,0,1); L.alb=mix(L.alb,np.broadcast_to(np.array([.52,.42,.28],F),L.alb.shape),np.clip(st*1.4,0,.7)); return finish(L,.8)
# ---------------------------------------------------------------- doors / shutters
@mat('shutter_rolling','wall','metal',(.96,.02),tint=1,alpha='tint',stoch=False,cells=(1,30),desc='roller shutter slats 6.3 cm, painted, rust freckles; alpha marks paint')
def _():
    L=ph('rusty_metal_shutter'); flatten(L,.5,.8); g=np.log(np.maximum(L.alb,1e-4)); d=g[...,0]-g[...,2]; d-=np.median(d); t=1-smooth(.22,.7,gauss(d,1.2)); N=neutral(L.copy()); calib(N,.50,.8); R=tone(L.copy(),(.24,.10,.04),.8); L.alb=mix(R.alb*(.18/max(float(lum(R.alb).mean()),1e-3))*1.0,N.alb,t); L.tint=t; L.rough=np.clip(mix(np.full_like(t,.86),.50+.5*(L.rough-L.rough.mean()),t),.2,1); L=aged(L,.05,413,8); return finish(L,1.0,1)
@mat('garage_panel','wall','metal',(.97,.02),tint=1,cells=(4,4),stoch=False,desc='sectional garage door, embossed cassettes 50 cm')
def _():
    m=2.0; s=plain(.60,.40,m,421,.015,.000006,.03); s.addh(noise(W,424,.7,300,900,ax=1,ay=6)*.000012); U=raster_units(W,m,bond(m,4,4,.0,0,0,1,0,0),.0); e=-U.sd
    pan=raster_units(W,m,[[ (i+.5)*.5,(j+.5)*.5,.40,.34,0] for i in range(4) for j in range(4)],.012); d=-pan.sd; h=.007*(smooth(-.001,.012,d)-1.0*smooth(.014,.030,d)*.72); y=np.mod((np.arange(W)+.5)/W*m,.5); gap=np.minimum(y,.5-y); h=h-.009*smooth(.006,.0012,gap)[:,None]; s.addh(gauss(h.astype(F),.8)); s.alb*=(1-.75*smooth(.0030,.0008,gap))[:,None,None]; s=runs(aged(s,.022,426,9),4,.10,427); return finish(s,1.0,1)
@mat('garage_wood','wall','wood',(.75,.35),cells=(20,1),desc='varnished tongue-and-groove boards 10 cm (machihembrado), vertical')
def _():
    m=2.0; s=rot90(ph('dark_wood'),1); flatten(s,.2,.8); calib(s,(.150,.070,.036),.7,.65); L=masonry(m,np.array([[(i+.5)*.1,1.0,.0984,2.3,0] for i in range(20)]),s,plain(.012,.8,m,433),431,rad=.001,bevel=.007,depth=.006,edge=0,tone=.13,hue=.02,tilt=.003,lift=.0004,rvar=.04,rots=(0,2),pk=1.6); f=aged(L,.07,434,10); y=np.linspace(0,1,W)[:,None]; return rlev(f,.44,1.0)
@mat('iron_painted','wall','metal',(.97,.02),tint=1,alpha='tint',desc='brush-painted wrought iron, runs, chips and rust; alpha marks paint')
def _():
    m=1.0; L=plain(.55,.34,m,441,.02,.0,.05); L.addh(noise(W,443,1.2,40,600,ax=1,ay=9)*.00005); L.addh(noise(W,444,2.0,10,120)*.00010); c=noise(W,445,1.5,6,200)+.40*noise(W,446,1.0,60,700)+.40*noise(W,448,2.0,3,9); th=float(np.quantile(c[::4,::4],.9965)); t=1-smooth(th,th+.12,c); R=relay(ph('rust_coarse_01'),W,1.1); R=fit(R,m); flatten(R,.3,.8); calib(R,(.17,.062,.026),1.2,1.0); R.rough[:]=.9; halo=smooth(th-.55,th,c)*n01(noise(W,447,1.4,20,300)+.4,1.2); L.alb=mix(L.alb,np.broadcast_to(np.array([.34,.17,.075],F),L.alb.shape),(gauss(halo.astype(F),2)*.35).clip(0,1)); R.h=R.h*.5-.00022; out=blend(R,L,t); out.tint=(t*(1-.35*gauss(halo.astype(F),2))).astype(F); return finish(out,.8,1)
