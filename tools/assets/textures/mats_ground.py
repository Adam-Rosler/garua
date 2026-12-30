"""GROUND group (ids 48-83). v runs along the direction of travel where it matters (bike lane, herringbone); kerbs run along u."""
from mkit import *
from mats_wall import grey, slabs
# Mean colours of roads and pavements follow measurements on street photographs of Miraflores (data_src/survey, one value per street and colour, white paint = .80):
# asphalt of side streets .09-.29, of the avenues .05-.18, median .14, neutral grey; cement slabs .44 .42 .36 (n 16); grey pavers .27 .22 .17; red pavers .25 .20 .19, a dusty mauve pink. Vertex colours can only darken (x .7-1 roads, x .83-1 pavements), so the textures stand for the light end.
# ---------------------------------------------------------------- asphalt
def asph(src,m,target,seed,sat=.35,contrast=.9,rough=.86,bump=1.0,cut=.5,k=.85,**kw):
    L=synth(src,m,seed=seed,**kw) if abs(m/src.m-1)>.05 else relay(src,m=m); flatten(L,cut,k); calib(L,target,contrast,sat); L.bump(bump); return rlev(L,rough,.8)
def worn(m=3.0,seed=491,target=(.222,.222,.212),contrast=1.05,coarse=.35):
    """sun-greyed wearing course: polished stone tips in tired bitumen; `coarse` = share of ravelled places where the bigger stones stand out"""
    A=even_grain(acg('Asphalt031',2.0),m,seed,target,contrast,.3,.88); B=even_grain(ph('asphalt_pit_lane'),m,seed+3,tuple(np.array(target)*.98),contrast*.85,.25,.90); L=hblend(A,B,np.clip(uni(noise(W,seed+5,1.6,m/.7,m/.05))-.5+coarse,0,1)*.8+.1,.0025); return calib(mottle(L,.045,seed+6,.5,.035,1.2,.02),target)
def fresh(m=3.0,seed=481): return asph(ph('asphalt_pit_lane'),m,(.058,.057,.056),seed,.35,.95,.84)
@mat('asphalt_new','ground','asphalt',(.62,.45),desc='recent dense asphalt, dark binder still on the stones')
def _(): return finish(fresh(),.8,.8)
@mat('asphalt_worn','ground','asphalt',(.55,.5),desc='sun-greyed polished Lima street asphalt with dust in the pores')
def _():
    L=worn(); dust(L,.05,(.34,.30,.235),492,1.2); return finish(calib(L,(.220,.219,.209)),.9,.8)
def tar(L,t,seed,h=.0022):
    n=noise(W,seed,1.5,20,300); T=Lay(W,L.m,np.array([.024,.023,.023],F)*np.exp(.18*n)[...,None],gauss(L.h,3)+h,np.clip(.46+.10*n,.2,.9)); T.addh(noise(W,seed+1,1.6,30,260)*.00025); return blend(L,T,t)
@mat('asphalt_patched','ground','asphalt',(.56,.5),desc='patchwork street: trench and pothole repairs of several ages, worn to nearly one tone')
def _():
    # what tells one repair from the next after a few summers is the grain, hardly the tone; joints are open or filled only here and there. No outlined rectangles
    m=4.4; L=worn(m,501,(.215,.214,.204),.88,.15); T=np.array([.213,.212,.202]); fr=[even_grain(ph('asphalt_track'),m,503,T,.62,.2,.88),even_grain(acg('Asphalt023L',2.5),m,507,T,.9,.4,.90),worn(m,509,T,1.25,.85)]
    rng=np.random.default_rng(511); R=[(.80,1.05,1.30,2.05,0),(2.95,.72,2.05,.98,1),(3.75,2.75,.92,2.35,2),(2.05,2.95,1.55,1.00,0),(.70,3.55,1.22,.86,1),(2.62,3.98,1.10,.66,2),(1.95,1.72,.66,.58,1)]; tn=[-.10,.07,-.05,.08,-.08,.05,-.12]
    for k,(x,y,w_,h_,q) in enumerate(R):
        N=roll(fr[q],int(rng.integers(W)),int(rng.integers(W))); N.alb=N.alb*math.exp(tn[k]); U=raster_units(W,m,[[x,y,w_,h_,rng.normal(0,.05)]],.05,edge=edgy(m,512+k,1.2,.03,2.1),edge_amp=.011); sd=U.sd; N.h=N.h+rng.uniform(-.0014,.0012); L=blend(L,N,smooth(.010,-.010,sd+.004*noise(W,530+k,1.0,m/.06,m/.008)))
        a=np.abs(sd+.003*noise(W,535+k,1.5,m/.2,m/.01)); g=smooth(.15,1.1,noise(W,560+k,2.0,2,22)); w=.0035*np.clip(1+.6*noise(W,540+k,1.5,m/.3,m/.012),.1,2.4); jt=smooth(w+.003,w*.3,a)*g; L.addh(-.0045*jt); L.alb*=(1-.42*jt)[...,None]; L.ao*=1-.4*jt; ln=smooth(.045,.008,a)*(1-jt)*(.35+.65*smooth(-.4,.9,noise(W,580+k,2.0,3,30))); L.alb=mix(L.alb,np.broadcast_to(np.array([.33,.30,.25],F),L.alb.shape),ln*.16)   # open joint in places, pale fines swept against it
    dust(L,.05,(.34,.30,.235),513,1.0); return finish(calib(L,(.212,.211,.200)),.9,.8)
@mat('asphalt_cracked','ground','asphalt',(.55,.55),desc='alligator cracking, dust and sand in the cracks')
def _():
    m=3.4; A=asph(acg('Asphalt021',1.7),m,(.218,.217,.206),521,.4,1.0,.88,1.2,cut=.4); B=worn(m,523,(.212,.211,.201)); t=smooth(-.55,.15,noise(W,524,2.2,2,9)); L=blend(B,A,t); D,S=cracks(m,9,525,length=(.8,2.6),wander=.30,branch=.05); crackle(L,D,S,.0035,.007,.45,526,.012); dust(L,.08,(.33,.28,.21),527,1.3); return finish(calib(L,(.208,.207,.196)),1.0,.8)
@mat('parking_asphalt','ground','asphalt',(.56,.5),desc='car-park asphalt: seal coat worn off the stones, tyre-polished; oil and lines come as decals')
def _():
    m=3.2; L=worn(m,811,(.186,.186,.178),1.15,.2); c=curv(L.h,m,.005); L.alb=(L.alb*np.exp(-.16*np.clip(-c,0,1.2))[...,None]).astype(F); p=smooth(-.2,1.4,noise(W,815,1.7,m/1.2,m/.10)); L.rough=np.clip(L.rough-.10*p,.3,1).astype(F); D,S=cracks(m,3,816,length=(.5,1.4)); crackle(L,D,S*.8,.0018,.004,.55,817); dust(L,.05,(.33,.29,.23),818,1.0); return finish(calib(L,(.186,.186,.178)),.9,.8)
def wearscan(m,seed,rot=True):
    """how paint really leaves a floor: greenness of a scanned painted slab, enlarged to m metres. .tint = field, higher = more intact"""
    P=ph('painted_concrete'); a=np.maximum(P.alb,1e-4); P.tint=np.log(a[...,1]/a[...,0]).astype(F); q=synth(P,m,seed=seed,rot=rot); q.tint=gauss(q.tint,.7); return q
def cover(q,frac):
    """threshold so that `frac` of the area keeps its paint"""
    return float(np.quantile(q.tint[::4,::4],1-frac))
def coat(L,col,seed,keep=.8,rough=.74,fill=.55,thick=.0004,scuff=1.0,peel=.35,soft=.16,ay=4,rot=True,rub=0.):
    """acrylic / thermoplastic paint over L: pores half filled, wear pattern from a scan plus aggregate tips breaking through"""
    q=wearscan(L.m,seed,rot); P=L.copy(); P.bump(1-fill); Y=lum(q.alb); Y=Y/gauss(Y,60); Y2=lum(L.alb); Y2=Y2/gauss(Y2,12); c=curv(L.h,L.m,.004); f=q.tint-soft*.9*np.clip(c,-.5,1.5)
    if rub: z=(q.tint-q.tint.mean())/(q.tint.std()+1e-6); f=soft*((1-rub)*np.clip(z,-2,2)-1.3*np.clip(c,-1,1.5)+rub*1.1*noise(W,seed+9,1.9,1.5,30,ax=1,ay=.7*ay))   # rubbed off the stone tips and thinned in tracks instead of peeling in sheets
    th=float(np.quantile(f[::4,::4],1-keep)); t=smooth(th-soft,th+soft*.6,f)
    P.alb=(np.asarray(col,F)[None,None]*np.clip(Y,.5,2.2)[...,None]**peel*np.clip(.75+.25*Y2,.6,1.3)[...,None]).astype(F); wash=np.clip((Y-1.15)*.35,0,.35); P.alb=mix(P.alb,np.broadcast_to(lum(avg(P.alb)[None])[0]*1.7*np.ones(3,F),P.alb.shape),wash); P.h=P.h+thick; P.rough[:]=np.clip(rough+.5*(q.rough-q.rough.mean()),.2,1); R=blend(L,P,t); s=np.clip(noise(W,seed+3,1.4,10,260,ax=1,ay=ay)-1.4,0,1.5)*scuff; R.alb*=np.exp(-.18*s)[...,None]; return R,t
def acrylic(col,seed,m=2.0):
    """sand-filled acrylic over fine asphalt: one even colour, the grain filled, stone tips rubbed a little paler, shoe dust; no flakes (that would be a ruin, not a court)"""
    L=even_grain(ph('clean_asphalt'),m,seed,(.2,.2,.2),.55,0.,.80,cut=.15,win=.15); L.bump(.95); c=curv(L.h,m,.004); g=noise(W,seed+2,.3,m/.008,m/.0022); L.addh(g*.00016); Y=lum(L.alb); Y=(Y/Y.mean())**.7; L.alb=(np.asarray(col,F)[None,None]*(Y*np.exp(.065*g))[...,None]).astype(F); mottle(L,.016,seed+3,.8,.05,1.5,.02)
    tip=np.clip(c-.55,0,1)*smooth(-.8,1.2,noise(W,seed+4,1.7,m/1.0,m/.08)); L.alb=mix(L.alb,np.broadcast_to(np.array([.24,.235,.22],F),L.alb.shape),tip*.30); s=np.clip(noise(W,seed+5,1.2,m/.5,m/.012,ax=2.2)-1.7,0,1.2); L.alb*=np.exp(-.10*s)[...,None]; dust(L,.035,(.36,.32,.26),seed+6,1.0); return finish(calib(L,col),.8,.8)
@mat('court_green','ground','asphalt',(.75,.25),desc='acrylic sports-court coating, green, matt, faintly rubbed')
def _(): return acrylic((.050,.120,.074),783)
@mat('court_red','ground','asphalt',(.75,.25),desc='acrylic sports-court coating, brick red, matt, faintly rubbed')
def _(): return acrylic((.200,.064,.044),793)
@mat('bike_lane','ground','asphalt',(.68,.35),desc='green cycle-lane paint on worn asphalt, rubbed off the stone tips (v = travel)')
def _():
    m=3.0; L=worn(m,801,(.205,.205,.196),.95,.25); c=curv(L.h,m,.0045); wear=.62*np.clip(c,-1,1.5)+.30*noise(W,803,1.9,m/.9,m/.04,ay=1.6)+.30*noise(W,804,.6,m/.03,m/.006); th=float(np.quantile(wear[::4,::4],.92)); t=1-smooth(th-.28,th+.30,wear); P=L.copy(); P.bump(.62); Y=lum(L.alb); Y=(Y/Y.mean())**.35; P.alb=(np.array([.052,.150,.088],F)[None,None]*(Y*np.exp(.05*noise(W,806,1.4,m/.6,m/.05)))[...,None]).astype(F); P.h=P.h+.0003; P.rough[:]=np.clip(.70+.04*noise(W,807,1.2,m/.2,m/.01),.4,1); R=blend(L,P,t); dust(R,.09,(.34,.30,.235),805,1.0); return finish(calib(R,(.090,.161,.110)),.9,.8)
# ---------------------------------------------------------------- concrete paving
@mat('concrete_road','ground','concrete',(.55,.6),stoch=False,cells=(1,1),desc='cast concrete road, 4 m bay, tar-poured joints')
def _():
    m=4.0; L=even_grain(ph('concrete_floor_03'),m,521,(.285,.276,.256),.95,.30,.86,cut=.35,win=.3,rot=False); L.addh(noise(W,522,.7,m/.02,m/.006,ax=6,ay=1)*.00022); mottle(L,.035,523,.9,.05,1.5,.02); d=np.minimum(edges1(m,1,526,.004,1),edges1(m,1,527,.004,0)); L.addh(-.004*smooth(.016,.006,d)); w=.009*np.clip(1+.4*noise(W,528,1.4,8,90),.3,2); return finish(tar(L,smooth(w+.0015,w-.0015,d)*(.55+.45*smooth(-.8,.4,noise(W,530,2.0,3,30))),529,.0012),.8,.6)
def broom(m,seed,target,sat=.3,rough=.86,contrast=.85): return grey(synth(ph('brushed_concrete_03'),m,seed=seed),target,sat,contrast,rough,cut=.5)
def smoothed(m,seed,target,sat=.35,rough=.83,contrast=.8,cut=.4):
    """floated cement worn by feet: sand grain, pinholes, old spots. The few big dark blots, which would give the repeat away, are covered"""
    L=grey(synth(ph('concrete_floor'),m,seed=seed),target,sat,contrast,rough,cut=cut); landmarks(L,.010,.05,3.3,seed=seed,relief=True); uniformise(L,.3,.6); return calib(L,target)
def pores(L,seed,n=2.4,k=.45,size=(.018,.0035),depth=.0008):
    """pinholes of a cement skin, a few per hand's breadth"""
    g=np.clip(noise(L.W,seed,.8,L.m/size[0],L.m/size[1])-n,0,1)*2.2; g=np.clip(g,0,1); L.alb=(L.alb*(1-k*g)[...,None]).astype(F); return L.addh((-g*depth).astype(F))
@mat('sidewalk_slab','ground','concrete',(.55,.65),stoch=False,cells=(3,3),desc='concrete footpath, light broom finish walked smooth, 1 m bays with tooled edges')
def _():
    m=3.0; T=(.420,.408,.376); L=broom(m,531,T,.25,.85,.85); uniformise(L,.3,.8); L.bump(.55); landmarks(L,.012,.06,3.5,seed=538); S=smoothed(m,533,T,.25,.83,.95); L=blend(L,S,.10+.80*smooth(-.5,.9,noise(W,537,1.5,m/.8,m/.05))); landmarks(L,.018,.10,2.7,seed=540,tries=60); mottle(L,.022,534,.45,.03,1.2,.015); pores(L,535)
    L,d=scored(L,3,3,.008,.006,.040,.030,.002,.02,532,.0006,.0010,.0009,.62,(.15,.132,.108)); g=smooth(.05,.0,d)*np.clip(.5+.5*noise(W,539,1.6,m/.5,m/.02),0,1.3); L.alb*=(1-.10*g)[...,None]; dust(L,.04,(.44,.40,.33),536,.9); return finish(calib(L,(.430,.414,.375)),.9,.6)
@mat('sidewalk_slab_old','ground','concrete',(.52,.75),stoch=False,cells=(4,4),desc='old footpath: settled 1 m slabs, cracks, chipped joints, stains')
def _():
    m=4.0; L=grey(synth(ph('cracked_concrete_02') if False else ph('damaged_concrete_floor'),m,seed=541),(.335,.322,.292),.35,.85,.9,cut=.5); B=broom(m,542,(.355,.342,.312),contrast=.6); B.bump(.6); L=blend(L,B,smooth(-.1,1.1,noise(W,543,1.9,2,14))); L,d=scored(L,4,4,.013,.009,0,.085,.007,.03,544,.0035,.0045,.0022,.85,(.105,.09,.07),.005,.016); D,S=cracks(m,9,545,length=(.6,2.0),wander=.33,branch=.05); crackle(L,D,S,.0032,.009,.35,546,.010); st=np.clip(noise(W,547,1.9,3,30)-.4,0,2.5); L.alb*=np.exp(-.13*st)[...,None]; g=np.clip(noise(W,548,.9,60,500)-2.5,0,1); L.alb*=(1-.55*np.clip(g*3,0,1))[...,None]; dust(L,.12,(.42,.37,.29),549,1.1); return finish(calib(L,(.343,.327,.291)),1.0,.6)
@mat('sidewalk_scored','ground','concrete',(.55,.65),stoch=False,cells=(10,10),desc='cement footpath rolled into 20 cm squares (bruna 20x20)')
def _():
    m=2.0; L=smoothed(m,551,(.375,.363,.334),cut=.35); L,d=scored(L,10,10,.007,.0045,0,.022,.003,.01,552,.0002,.001,.0009,.6,(.13,.112,.09),.003,.004); d2=np.minimum(edges1(m,2,553,.0005,1),edges1(m,2,554,.0005,0)); L.addh(-.004*smooth(.007,.004,d2)); mottle(L,.022,555,.4,.03,1.2,.015); pores(L,557); dust(L,.07,(.44,.39,.31),556,1.0); return finish(calib(L,(.395,.378,.338)),.9,.6)
def paver(seed,m=2.0): c=grey(ph('granular_concrete'),(.30,.29,.27),.25,.9,.9,cut=.2); c.bump(.8); return c
def sandjoint(col=(.30,.25,.185)): s=ph('dense_sand'); flatten(s,.2,.9); calib(s,col,.8,.8); return rlev(s,.96,.4)
def bricks_pave(m,nx,ny,cols,probs,seed,joint=.0035,shift=.5,face=None):
    f=face or paver(seed); r=bond(m,nx,ny,joint,shift,.0007,seed,.0035,.0006); L,U,B,t=masonry(m,r,f,sandjoint(),seed,rad=.004,bevel=.0065,depth=.0055,edge=.0006,tone=.045,hue=.008,tilt=.0055,lift=.0010,mdet=.25,pk=1.6,ret=True,ao=1.0); rng=np.random.default_rng(seed+9); c=np.array(cols,F)[deal(U,len(cols),probs,rng)]; k=per(U,c/lum(c)[:,None]*(lum(c)/.29)[:,None],1.0); L.alb=mix(L.alb,L.alb*k,t); e=smooth(-.011,-.002,U.sd)*t*np.clip(.55+.5*noise(W,seed+10,1.5,10,160),0,1); L.alb=mix(L.alb,np.broadcast_to(np.array([.36,.33,.29],F),L.alb.shape),e*.28); return L,U
@mat('pavers_grey','ground','concrete',(.52,.7),stoch=False,cells=(12,24),desc='20x10 concrete block paving (adoquin), sand joints')
def _():
    L,U=bricks_pave(2.4,12,24,[(.236,.214,.190),(.262,.236,.208),(.278,.252,.222),(.300,.268,.234)],[.18,.38,.30,.14],561); mottle(L,.03,563,.5,.04,1.3,.015); dust(L,.12,(.37,.32,.26),564,1.3); return finish(calib(L,(.266,.239,.210)),1.0,.7)
@mat('pavers_red','ground','concrete',(.55,.7),stoch=False,cells=(12,24),desc='20x10 red-pigmented concrete paving, faded to a dusty pink')
def _():
    L,U=bricks_pave(2.4,12,24,[(.222,.164,.154),(.246,.176,.165),(.262,.182,.170),(.286,.206,.192)],[.16,.32,.36,.16],571); mottle(L,.03,573,.5,.04,1.3,.015); dust(L,.14,(.37,.32,.26),574,1.3); return finish(calib(L,(.254,.193,.180)),1.0,.7)
@mat('pavers_herringbone','ground','brick',(.52,.75),stoch=False,desc='20x10 block pavers laid herringbone, faded red and brown-grey mixed')
def _():
    L=ph('herringbone_pavement_03'); flatten(L,.5,.85); calib(L,(.225,.185,.165),.85,.5); I,n,t=stones(L); print(f'  herringbone: {n} blocks'); rng=np.random.default_rng(582); V=Units(); V.n=n; V.m=L.m; q=[np.bincount(I.ravel()[::7],np.cos(2*np.pi*z.ravel()[::7]) if f else np.sin(2*np.pi*z.ravel()[::7]),minlength=n) for z in np.meshgrid((np.arange(W)+.5)/W,(np.arange(W)+.5)/W) for f in(0,1)]; V.r=np.stack([np.mod(np.arctan2(q[0],q[1])/(2*np.pi),1)*L.m,np.mod(np.arctan2(q[2],q[3])/(2*np.pi),1)*L.m],1)
    c=np.array([(.218,.160,.150),(.236,.190,.170),(.256,.178,.166),(.246,.206,.186)],F)[deal(V,4,[.14,.28,.42,.16],rng)]*np.exp(loosen(V,rng.normal(0,.04,n)))[:,None]; k=(c/c.mean(0)).astype(F)[I]; L.alb=mix(L.alb,L.alb*k,t); dust(L,.14,(.37,.32,.26),581,1.2); return finish(rlev(calib(L,(.240,.194,.178)),.88,.7),1.0,1)
@mat('plaza_granite','ground','stone',(.6,.35),stoch=False,cells=(4,8),desc='flamed granite plaza slabs 60x30, dark and light mixed')
def _():
    m=2.4; s=acg('Granite002A',.75); flatten(s,.12,.85); calib(s,(.30,.292,.278),.85,.7); s.addh(noise(W,592,.9,90,700)*.00028); L,U,B,t=masonry(m,bond(m,4,8,.005,.5,.0004,591,.0008,.0004),s,sandjoint((.24,.215,.18)),591,rad=.0015,bevel=.0025,depth=.0045,edge=.0005,tone=.03,hue=.006,tilt=.0022,lift=.0007,mdet=.15,ret=True,ao=1.0); rng=np.random.default_rng(593); L.alb*=per(U,np.array([.94,1.0,1.03])[deal(U,3,[.20,.55,.25],rng)],1.0)[...,None]; mottle(L,.022,594,.4,.03,1.3,.015); dust(L,.06,(.38,.33,.26),596,1.0); return finish(rlev(L,.72,.8),1.0,.7)
@mat('cobble','ground','stone',(.6,.45),stoch=False,desc='rounded stone setts (canto rodado / adoquin de piedra)')
def _():
    L=ph('cobblestone_floor_08'); flatten(L,.45,.7); calib(L,(.205,.192,.170),.85,.45); dust(L,.12,(.35,.30,.22),603,1.0); return finish(rlev(L,.70,.8),1.0,1)
def kerb(seed,target=(.33,.315,.29)):
    m=2.0; L=blend(smoothed(m,seed,target,.3,.84),grey(synth(ph('concrete_floor_03'),m,seed=seed+8),target,.3,.8,.88,cut=.35),smooth(.1,1.3,noise(W,seed+7,1.7,3,40,ax=2.5,ay=1))); L,d=scored(L,2,0,.010,.010,0,.05,.006,.02,seed+1,.001,.001,.0008,.8,(.10,.088,.072),.006,.014); s=np.clip(noise(W,seed+5,1.4,6,200,ax=9,ay=1)-1.0,0,2); L.alb*=np.exp(-.20*s)[...,None]; pt=np.clip(noise(W,seed+6,1.2,14,140)-2.15,0,1); L.addh(-pt*.007); return L
@mat('kerb_concrete','ground','concrete',(.55,.65),stoch=False,cells=(2,1),desc='precast kerb, 1 m units along u, tyre scuffs and chips')
def _(): L=kerb(611,(.385,.372,.342)); dust(L,.07,(.42,.37,.30),618,.8); return finish(L,.9,.6)
@mat('kerb_yellow','ground','concrete',(.7,.4),stoch=False,cells=(2,1),desc='no-parking kerb: thick yellow traffic paint, flaked and tyre-blackened')
def _():
    L=kerb(621,(.30,.285,.26)); R,t=coat(L,(.56,.315,.018),623,.86,.60,.30,.0007,0,.35,.22); s=np.clip(noise(W,626,1.3,6,220,ax=9,ay=1)-1.1,0,2); R.alb*=np.exp(-.26*s)[...,None]; dust(R,.08,(.36,.30,.22),627,.8); return finish(R,.9,.6)
@mat('tactile_yellow','ground','concrete',(.65,.5),stoch=False,cells=(3,3),desc='tactile warning tile 40x40 with 7x7 truncated domes, yellow')
def _():
    m=1.2; L=grey(ph('granular_concrete'),(.40,.40,.40),.0,.7,.86,cut=.2); L=fit(L,m); L.bump(.35); x=(np.arange(W)+.5)/W*m; p=.4/7; q=np.abs((x/p)%1-.5)*p; r=np.hypot(q[None],q[:,None]).astype(F); dome=smooth(.0175,.0115,r); L.addh(dome*.0048); Y=lum(L.alb); L.alb=(np.array([.56,.345,.045],F)*(Y/Y.mean())[...,None]).astype(F); L,d=scored(L,3,3,.004,.004,0,.05,.012,.02,641,.0006,.0015,.0004,.8,(.16,.135,.10),.002,.004)
    top=smooth(.012,.008,r); wr=np.clip(.45+.45*noise(W,643,1.6,3,40),0,1)*top; L.alb=mix(L.alb,np.broadcast_to(np.array([.34,.27,.16],F),L.alb.shape),wr*.55); cav=smooth(.0165,.021,r)*np.clip(.5+.35*noise(W,644,1.8,3,60),0,1); L.alb=mix(L.alb,np.broadcast_to(np.array([.20,.165,.115],F),L.alb.shape),cav*.42); return finish(L,1.0,.6)
@mat('lot_concrete','ground','concrete',(.5,.75),desc='rough open-air slab of empty lots and yards')
def _():
    L=grey(synth(ph('concrete_floor_damaged_01'),3.6,seed=821),(.298,.286,.258),.22,.9,.92,cut=.6); dust(L,.16,(.42,.37,.29),822,1.0); return finish(calib(L,(.300,.288,.260)),1.0,.7)
@mat('lot_tile','ground','tile',(.72,.3),stoch=False,cells=(8,8),desc='30x30 outdoor ceramic tile, textured beige, grey grout')
def _():
    m=2.4; s=ph('concrete_floor_worn_001'); landmarks(s,.010,.05,3.0,seed=836); flatten(s,.2,.9); uniformise(s,.25,.8); calib(s,(.43,.35,.255),.45,.6); s.bump(.30); s.addh(noise(W,832,1.2,90,420)*.00022); L=masonry(m,bond(m,8,8,.006,0,.0006,831,.0012,.0002),s,grey(ph('rough_concrete'),(.24,.225,.20),.3,.6,.93,cut=.2),831,rad=.002,bevel=.003,depth=.0028,edge=.0004,tone=.042,hue=.006,tilt=.003,lift=.0006,rvar=.03,mdet=.05); d=np.minimum(edges1(m,8,833),edges1(m,8,833,axis=0)); g=np.exp(-d/.016)*np.clip(.55+.5*noise(W,834,1.6,m/.5,m/.03),0,1.5); L.alb=mix(L.alb,np.broadcast_to(np.array([.20,.165,.12],F),L.alb.shape),g*.30); L.rough=np.clip(L.rough+.12*g,0,1).astype(F); mottle(L,.02,837,.4,.03,1.3,.02); dust(L,.05,(.37,.31,.24),835,1.0); return rlev(calib(L,(.420,.331,.254)),.60,.9)
@mat('rubber_playground','ground','rubber',(.75,.5),tint=1,desc='poured EPDM rubber granulate (2-4 mm)')
def _():
    m=2.0; L=ph('rubberized_track'); flatten(L,.3,.9); neutral(L); calib(L,.42,1.0); rng=np.random.default_rng(772); d1,d2,i,_=voronoi(W,430,771,.45); g=np.exp(rng.normal(0,.16,430*430))[i].astype(F); L.alb*=g[...,None]; h=np.sqrt(np.clip(1-(d1*430*1.35)**2,0,1))*.0011*(.6+.4*rng.random(430*430)[i]); L.bump(.7); L.addh(gauss(h.astype(F),.8)); return finish(rlev(calib(L,.42),.90,.6),1.0,.8)
# ---------------------------------------------------------------- vegetation and soil
def sward(src,m,seed,target,contrast,sat,win=.2,cut=.2):
    """a lawn scan without the tufts and bald spots by which one would recognise the next repeat"""
    L=synth(src,m,seed=seed,rot=True); flatten(L,cut,.9); uniformise(L,win,.75); landmarks(L,.018,.09,3.2,seed=seed+77); return calib(L,target,contrast,sat)
@mat('grass_lawn','ground','grass',(.75,.7),desc='watered park lawn, coarse gramon americano, some clover and thatch')
def _():
    m=2.4; A,B=[sward(acg(i,1.3),m,s,c,k,q) for i,s,c,k,q in(('Grass001',641,(.080,.115,.031),.85,.75),('Grass004',642,(.098,.127,.038),.75,.7))]; L=hblend(A,B,uni(noise(W,643,1.1,m/.45,m/.04))*.75,.004); recolour(L,[(.12,.13,.045)],644,.14,(m/.4,m/.05)); return finish(rlev(calib(L,(.087,.121,.034)),.72,.5),1.0,.6)
@mat('grass_dry','ground','grass',(.6,.8),desc='thirsty lawn: straw thatch, soil showing')
def _():
    m=2.4; A=sward(ph('withered_grass'),m,651,(.200,.158,.088),.85,.85,.25,.25); B=sward(ph('grass_ground'),m,652,(.148,.133,.058),.85,.85,.25,.25); L=hblend(A,B,uni(noise(W,653,1.2,m/.5,m/.04))*.85+.07,.006); return finish(rlev(calib(L,(.174,.146,.073)),.92,.5),1.0,.7)
@mat('grass_wild','ground','grass',(.65,.75),desc='unmown verge: weeds, twigs, litter, bare soil')
def _():
    m=3.0; A=synth(ph('forrest_ground_01'),m,seed=661,rot=True); flatten(A,.5,.8); calib(A,(.135,.125,.060),1.0,.9); B=synth(acg('Ground037',2.1),m,seed=662,rot=True); flatten(B,.5,.75); calib(B,(.125,.130,.050),.95,.9); L=hblend(A,B,n01(noise(W,663,1.9,5,34),.8),.012); a=gauss(L.alb,2.0); despot(L,(a[...,2]>.17)&(a[...,2]>.52*a[...,0]),grow=15,seed=664); return finish(rlev(L,.90,.5),1.0,.7)   # without the pale oak leaves of the scan
@mat('soil','ground','dirt',(.45,.95),desc='irrigated garden soil, crumbly')
def _():
    m=2.4; A=synth(ph('farm_soil'),m,seed=671,rot=True); flatten(A,.4,.85); calib(A,(.118,.083,.053),.9,.75); B=synth(ph('dirt'),m,seed=672,rot=True); flatten(B,.4,.85); calib(B,(.140,.103,.069),.95,.8); return finish(rlev(hblend(A,B,n01(noise(W,673,1.6,3,60)-.75,.5),.012),.95,.4),1.0,.7)
@mat('mulch','ground','dirt',(.5,.9),desc='shredded bark mulch in planters')
def _(): L=synth(acg('Ground048',1.4),2.2,seed=681,rot=True); flatten(L,.25,.9); landmarks(L,.010,.05,2.6,seed=682,dark=False,most=160); uniformise(L,.3,.5); calib(L,(.105,.068,.046),.95,.8); return finish(rlev(L,.90,.6),1.0,.8)   # without the white twigs of the scan
@mat('gravel','ground','pebble',(.55,.5),desc='crushed-stone path (confitillo) 5-20 mm')
def _():
    L=synth(ph('gravel_floor_03'),2.4,seed=691,rot=True); flatten(L,.3,.9); calib(L,(.250,.232,.200),1.0,.8); dust(L,.10,(.36,.31,.235),692,1.2); return finish(rlev(L,.92,.5),1.1,1)
@mat('sand','ground','sand',(.42,.9),desc='dry grey-brown beach sand, trampled')
def _():
    m=3.5; L=relay(acg('Ground054',3.5),m=m); L=synth(L,m,seed=701,rad=1.0) if False else L; flatten(L,1.0,.75); calib(L,(.285,.238,.172),1.0,.85); L.bump(.72); L.addh(noise(W,702,.5,300,1000)*.00020); s=noise(W,703,.3,400,1024); L.alb*=np.exp(.075*s)[...,None]; return finish(rlev(L,.95,.3),1.0,1)
@mat('sand_wet','ground','sand',(.9,.95),desc='wave-packed wet sand, darker, faint swash marks')
def _():
    m=3.0; L=synth(ph('damp_beach_sand_02'),m,seed=711); flatten(L,.35,.9); uniformise(L,.4,.7); landmarks(L,.02,.10,3.0,seed=716); calib(L,(.120,.098,.070),.7,.8); w=noise(W,712,2.0,3,60,ax=3.5,ay=1); L.addh(w*.0006); L.addh(noise(W,713,.5,300,1000)*.00008); L.alb*=np.exp(.05*noise(W,714,.4,300,1024))[...,None]; L.rough=np.clip(.34+.10*noise(W,715,2.0,2,24)+.25*(L.rough-L.rough.mean()),.14,.8).astype(F); return finish(L,.9,.8)
def beach(target,contrast,sat,rough,seed): L=synth(ph('ganges_river_pebbles'),3.2,seed=seed,rad=.7,rot=True); flatten(L,.8,.5); calib(L,target,contrast,sat); return rlev(L,rough,.7)
@mat('pebbles','ground','pebble',(.45,.35),desc='Costa Verde beach cobbles, rounded grey stones 2-15 cm, salt-dry')
def _(): L=beach((.215,.205,.190),.9,.55,.84,721); dust(L,.05,(.36,.33,.28),722,.3); return finish(L,1.1,1)
@mat('pebbles_wet','ground','pebble',(.95,.1),desc='the same cobbles in the wash: dark, saturated, glossy')
def _(): L=beach((.088,.084,.078),1.12,.42,.20,721); L.rough=np.clip(L.rough+.35*smooth(.0,-.02,L.h),.08,.8); return finish(L,1.1,1)
# ---------------------------------------------------------------- cliff
def cobbles(m,seed,dens=.56,med=.030,sig=.62,amax=.125,W_=W,asp=(.62,.95),horiz=.28,amin=.0085,lens_=-1.45,crushed=False):
    """rounded cobbles packed on the torus. returns raster (Units-like: id, lx, ly) plus dome height above each stone's own centre plane"""
    rng=np.random.default_rng(seed); O=512 if m<5 else 1024; occ=np.zeros((O,O),bool); tgt=dens*m*m; a=np.clip(np.exp(rng.normal(math.log(med),sig,40000)),amin,amax); n=int(np.searchsorted(np.cumsum(math.pi*.5*(asp[0]+asp[1])*a*a),tgt)); a=np.sort(a[:n])[::-1]; S=[]   # as many as the area takes, so the small ones that belong between the big ones are really there
    th=np.linspace(0,2*math.pi,14,endpoint=False); ring=np.concatenate([np.stack([np.cos(th),np.sin(th)],1),.55*np.stack([np.cos(th[::2]),np.sin(th[::2])],1),[[0,0]]]); lens=noise(256,seed+3,2.0,2,7,ax=1.7,ay=1)
    for ai in a:
        bi=ai*rng.uniform(*asp); ang=rng.normal(0,horiz)
        for _ in range(26):
            x,y=rng.random(2)*m
            if lens[int(y/m*256)%256,int(x/m*256)%256]<lens_+rng.normal(0,.25): continue
            R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]); p=(ring*[ai*1.02,bi*1.02])@R.T+[x,y]; q=np.mod((p/m*O).astype(int),O)
            if occ[q[:,1],q[:,0]].any(): continue
            r=int(math.ceil(ai/m*O))+1; d=np.arange(-r,r+1); yy,xx=np.meshgrid(d,d,indexing='ij'); cx,cy=int(x/m*O),int(y/m*O); u=(R[0,0]*xx+R[1,0]*yy)*m/O/ai; v=(R[0,1]*xx+R[1,1]*yy)*m/O/bi; e=(u*u+v*v)<.86; occ[np.mod(cy+d,O)[:,None].repeat(len(d),1)[e],np.mod(cx+d,O)[None].repeat(len(d),0)[e]]=True; S.append((x,y,ai,bi,ang)); break
    S=np.array(S); n=len(S); U=Units(); U.id=np.full((W_,W_),-1,np.int32); U.lx=np.zeros((W_,W_),F); U.ly=np.zeros((W_,W_),F); U.n=n; U.m=m; U.r=np.stack([S[:,0],S[:,1],S[:,2]*2,S[:,3]*2,S[:,4]],1); H=np.full((W_,W_),-1.0,F); px=m/W_; ph_=rng.uniform(0,6.28,(n,3)); ex=rng.uniform(2.0,2.9,n); fl=rng.uniform(.55,.95,n); pr=np.clip(rng.beta(1.8,1.9,n),.10,.95)
    for k,(x,y,ai,bi,ang) in enumerate(S):
        r=int(math.ceil(ai*1.15/px))+1; cx,cy=x/px,y/px; X=np.arange(int(cx)-r,int(cx)+r+1); Y=np.arange(int(cy)-r,int(cy)+r+1); gx=((X+.5-cx)*px).astype(F)[None]; gy=((Y+.5-cy)*px).astype(F)[:,None]; ca,sa=math.cos(ang),math.sin(ang); lx=ca*gx+sa*gy; ly=-sa*gx+ca*gy; t=np.arctan2(ly/bi,lx/ai); f=1+.055*np.sin(2*t+ph_[k,0])+.045*np.sin(3*t+ph_[k,1])+.02*np.sin(5*t+ph_[k,2]); rho=(np.abs(lx/ai)**ex[k]+np.abs(ly/bi)**ex[k])**(1/ex[k])/f; c=bi*fl[k]
        if crushed: nf=6+k%3; an=ph_[k,0]+(np.arange(nf)+.35*np.sin(7.3*k+3.1*np.arange(nf)))*2*math.pi/nf; dk=.80+.22*np.abs(np.sin(5.7*k+2.3*np.arange(nf))); pl=np.max([(lx/ai*math.cos(q)+ly/bi*math.sin(q))/w_ for q,w_ in zip(an,dk)],0); rho=.25*rho+.75*pl   # split stone: flat faces, corners
        hz=(c*np.sqrt(np.clip(1-rho*rho,0,1))-c*(1-pr[k])).astype(F); hz=np.where(rho<1,hz,-1); ix=np.ix_(Y%W_,X%W_); cur=H[ix]; b=hz>cur; H[ix]=np.where(b,hz,cur); U.id[ix]=np.where(b,k,U.id[ix]); U.lx[ix]=np.where(b,lx,U.lx[ix]); U.ly[ix]=np.where(b,ly,U.ly[ix])
    return U,H,S
STONES=[((.205,.197,.183),.30),((.30,.288,.262),.18),((.115,.112,.108),.13),((.235,.185,.135),.17),((.215,.140,.105),.09),((.165,.170,.148),.08),((.37,.35,.31),.05)]
def conglomerate(m=6.0,seed=741,dens=.66,med=.025,sig=.72,dusty=.70,matrix=(.300,.245,.175)):
    M=synth(ph('rocks_ground_03'),m,seed=seed+1); flatten(M,.35,.85); calib(M,matrix,.8,.8); M.bump(.55); G=synth(ph('coast_sand_03'),m,seed=seed+2); flatten(G,.3,.9); calib(G,tuple(np.array(matrix)*.96),.85,.55); G.bump(.40); M=hblend(M,G,n01(noise(W,seed+3,1.9,2,20)-.55,.8),.008); s_=ph('dense_sand'); flatten(s_,.3,.9); calib(s_,tuple(np.array(matrix)*1.03),.8,.7); M=hblend(M,synth(s_,m,seed=seed+12),n01(noise(W,seed+13,1.8,3,30)-.1,.8),.010); M.addh(noise(W,seed+4,2.3,2,22,ax=2.2,ay=1)*.0050); M.addh(noise(W,seed+5,1.6,20,160)*.0016)
    U,H,S=cobbles(m,seed+6,dens,med,sig,amin=.008,lens_=-2.1); rng=np.random.default_rng(seed+7); f1=ph('beige_wall_002'); flatten(f1,.15,.95); calib(f1,.2,.9,.0); B=unit_tex(U,f1,seed+8,.55,(0,1,2,3)); B.bump(.8); gr=unit_tex(U,(lambda g:(flatten(g,.08,.9),calib(g,.2,.7,.0),g)[2])(acg('Granite002A',.6)),seed+9,1.0,(0,1,2,3)); sp=per(U,(rng.random(U.n)<.38).astype(F))[...,None]; c=np.array([x for x,_ in STONES],F); p=np.array([q for _,q in STONES]); col=c[rng.choice(len(c),U.n,p=p/p.sum())]*np.exp(rng.normal(0,.14,(U.n,1)))*np.exp(rng.normal(0,.03,(U.n,3)))
    B.alb=(per(U,col,1.0)*mix(B.alb/.2,gr.alb/.2,sp)).astype(F); B.rough=np.clip(per(U,rng.normal(.74,.06,U.n),.8),.4,.95); hs=np.where(U.id>=0,H+.0025,-1.0).astype(F); d=B.h.copy(); hs=hs+np.where(U.id>=0,d*.5,0); B.h=hs; gx,gy=grad(np.maximum(hs,-.05),m); B.sx=B.sx*.5+gx; B.sy=B.sy*.5+gy
    e=(hs-M.h); gap=np.exp(-(np.clip(e,-.05,.05)/.004)**2)*np.clip(.6+.6*noise(W,seed+10,1.7,6,80),0,1.4); M.addh((-gap*.0035).astype(F)); lim=.0028; t=smooth(-lim,lim,hs-gauss(M.h,3.));   # outline against the smoothed matrix: water-worn stones have no ragged edge
    L=blend(M,B,t); L.sx=np.clip(L.sx,-3.2,3.2); L.sy=np.clip(L.sy,-3.2,3.2)
    up=smooth(.10,1.0,gauss(L.sy,1.5)); dn=smooth(-.25,-1.2,gauss(L.sy,2.0)); n=noise(W,seed+11,1.7,6,140); td=np.clip((.16+.62*up+.10*n)*dusty/.42*t,0,.88); L.alb=mix(L.alb,np.broadcast_to(np.asarray(matrix,F)*1.12,L.alb.shape),td); L.rough=mix(L.rough,np.full_like(L.rough,.95),np.clip(td*1.3,0,1)); L.alb*=(1-.16*dn)[...,None]; return L,U,t
@mat('cliff_conglomerate','ground','stone',(.55,.8),stoch=False,desc='Lima sea-cliff conglomerate: rounded cobbles 2-25 cm in sandy matrix, dust on every ledge (v = down)')
def _(): L,U,t=conglomerate(); return finish(L,1.25,.8)
@mat('cliff_dirt','ground','dirt',(.5,.9),desc='crumbling sandy cliff face and scree with small stones (v = down)')
def _():
    m=5.4; A=synth(ph('rocks_ground_03'),m,seed=751); flatten(A,.5,.85); landmarks(A,.024,.14,2.7,seed=755,dark=False,relief=True,most=140,tries=60); calib(A,(.285,.232,.165),.85,.75); B=synth(ph('sand_01'),m,seed=752); flatten(B,.4,.9); landmarks(B,.03,.16,3.,seed=756); calib(B,(.305,.248,.177),.8,.65); B.bump(.7); L=hblend(A,B,n01(noise(W,753,1.8,m/.9,m/.10,ax=1,ay=2),.7),.015); r=noise(W,754,1.8,m/.8,m/.05,ax=1,ay=5); L.addh(r*.0045); L.alb*=np.exp(-.05*np.clip(r*-1,0,2))[...,None]; return finish(rlev(L,.95,.4),1.1,.8)
LEAVES=(('LeafSet023',.30),('LeafSet004',.22),('LeafSet024',.40))
def openshade(L,f):
    """lift the black gaps between leaves: their darkness belongs to the occlusion channel, not to the albedo"""
    Y=np.maximum(lum(L.alb),1e-4); m=avg(L.alb); L.alb=(L.alb*((np.sqrt(Y*Y+f*f))/Y)[...,None]).astype(F); L.alb*=m.mean()/L.alb.mean(); return L
def leafset(names=LEAVES): return [s for i,sz in names for s in sprites(i,sz)]
@mat('cliff_vegetated','ground','grass',(.8,.6),desc='creeper-covered slope (campanilla-like heart leaves), shadowed gaps, a few dry leaves')
def _():
    # leaves lie on mounds of 15-60 cm: what sticks out is lighter and yellower, the hollows are dark and show old stems
    m=3.6; G=synth(ph('rocks_ground_03'),m,seed=761); flatten(G,.5,.85); calib(G,(.034,.029,.019),.7,.6); G.bump(.5); G.h=G.h-.05; sp=leafset(); g=[(.056,.088,.025),(.064,.098,.028),(.074,.108,.033),(.090,.120,.042),(.044,.072,.021)]; n1,n2=15000,14500
    zf=noise(W,763,1.7,m/.65,m/.13); zf=(np.tanh(zf*.8)*1.1).astype(F); hi=lambda d: resize(zf,256)
    L,_=scatter(G,sp,n1,(.034,.075),763,.55,rise=.03,cols=[((.020,.034,.011),.5),((.030,.049,.015),.40),((.058,.046,.026),.10)],shade=.35,rough=.74,nk=.6)
    pr=n01(resize(zf,512)+1.0,.8)[::2,::2]; pr=resize(pr,W)
    L,_=scatter(L,sp,n2,(.034,.085),764,.46,rise=.05,zbase=lambda k,r:.03+.05*k/n2,cols=[(g[0],.25),(g[1],.30),(g[2],.24),(g[3],.10),(g[4],.08),((.150,.112,.050),.03)],shade=.45,rough=.62,nk=.8,tone=.13,hue=.035,mask=np.clip(.30+.85*pr,0,1))
    L.sx*=.75; L.sy*=.75; L=openshade(L,.018); L.addh((zf*.024).astype(F)); L.alb=(L.alb*np.exp(.16*zf[...,None]*np.array([1.15,1.,.9],F))).astype(F); return finish(calib(L,(.066,.091,.027)),1.25,1)
