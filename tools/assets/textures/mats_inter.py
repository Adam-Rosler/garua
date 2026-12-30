"""INTERIOR (84-132), DAMAGE (133-139) and extras (140+). Wall patterns, hydraulic tile and rugs are original drawings, 'printed' or 'woven' onto scans."""
from mkit import *
from mats_wall import grey, slabs, mud
import mats_ground as G
XX,YY=np.meshgrid((np.arange(W)+.5)/W,(np.arange(W)+.5)/W); XX=XX.astype(F); YY=YY.astype(F)
def ins(d,w=.004): return smooth(w,-w,d)          # signed distance -> coverage
# ---------------------------------------------------------------- wood floors
def floorfin(L,rough,seed,k=.05,scr=.6):
    """traffic wear: matt lanes, fine random scratches, faint dirt"""
    n=noise(L.W,seed,1.9,2,24); s=np.clip(noise(L.W,seed+1,.6,60,900,ax=5,ay=1),1.6,4)-1.6+np.clip(noise(L.W,seed+2,.6,60,900,ax=1,ay=5),1.6,4)-1.6; rlev(L,rough,.7); L.rough=np.clip(L.rough+k*n+.10*scr*s,.08,1); L.alb*=np.exp(-.03*np.clip(n,0,2)+.03*scr*s)[...,None]; return L
@mat('floor_parquet_oak','interior','wood',(.85,.15),stoch=False,cells=(8,8),desc='varnished mosaic parquet, 24 cm squares of 5 fingers (damero)')
def _():
    m=1.92; s=rot90(ph('oak_veneer_01'),1); flatten(s,.3,.75); calib(s,(.255,.132,.062),1.25,.95); r=[]
    for j in range(8):
        for i in range(8):
            for k in range(5): r.append([(i+.5)*.24,j*.24+(k+.5)*.048,.2394,.0474,0] if (i+j)%2==0 else [i*.24+(k+.5)*.048,(j+.5)*.24,.2394,.0474,math.pi/2])
    L=masonry(m,np.array(r),s,plain((.05,.028,.015),.6,m,843,.1),841,rad=.0004,bevel=.0010,depth=.0005,edge=.00008,tone=.105,hue=.010,evn=.75,scale=.5,tilt=.0016,lift=.00012,rvar=.03,rots=(0,2),ao=.6); return floorfin(L,.33,845)
@mat('floor_parquet_herringbone','interior','wood',(.85,.15),stoch=False,desc='oak herringbone parquet, waxed')
def _(): L=ph('herringbone_parquet'); flatten(L,.30,.80); uniformise(L,.45,.5,False); landmarks(L,.012,.07,2.8,seed=852,light=False,tries=110); calib(L,(.265,.155,.082),.88,.85); return floorfin(L,.36,855)
@mat('floor_laminate','interior','wood',(.9,.08),stoch=False,desc='wood-look laminate planks, u = plank direction')
def _():
    L=ph('laminate_floor_02'); flatten(L,.40,.8); back=unjoint(L,[133+256*k for k in range(8)],[121,1859,1542,1192,1845,1537,1233,420]); rng=np.random.default_rng(861); sh=[(int(k)*256,int(rng.integers(W))) for k in rng.integers(0,8,140)]
    landmarks(L,.012,.08,2.5,seed=862,light=False,tries=140,most=120,shifts=sh); back(L); calib(L,(.350,.250,.160),.95,.8); return floorfin(L,.40,865,.03)
@mat('floor_wood_dark','interior','wood',(.8,.2),stoch=False,desc='old dark strip floor, u = board direction')
def _(): L=ph('old_wooden_floor_02'); flatten(L,.35,.85); landmarks(L,.014,.10,2.6,seed=872,light=False,tries=140,most=120); uniformise(L,.40,.6); calib(L,(.098,.050,.027),.70,.7); return floorfin(L,.44,875)
# ---------------------------------------------------------------- tiled floors
def tiles(m,nx,ny,src,seed,joint=.003,grout=(.42,.40,.37),tone=.02,hue=.004,bevel=.0012,depth=.0010,tilt=.0009,lift=.00018,rough=None,rots=(0,1,2,3),shift=0.,rad=.0010,groutr=.85,**k):
    if rough is not None: rlev(src,rough,1.0)
    g=plain(grout,groutr,m,seed+50,.09,.00005); st=np.clip(noise(W,seed+51,1.8,3,50),-1,2); g.alb*=np.exp(-.12*st)[...,None]; return masonry(m,bond(m,nx,ny,joint,shift,0,seed,0,0),src,g,seed,rad=rad,bevel=bevel,depth=depth,edge=k.pop('edge',.00008),tone=tone,hue=hue,tilt=tilt,lift=lift,rvar=.01,rots=rots,ao=.7,**k)
@mat('floor_tile_white','interior','ceramic',(.96,.04),stoch=False,cells=(4,4),desc='45 cm glazed white ceramic, faint grey clouding, dirty grout')
def _():
    s=acg('Marble021',1.4); flatten(s,.5,.7); neutral(s,.3); calib(s,(.66,.65,.625),.35,1); s.bump(0); s.addh(noise(W,881,2.4,8,60)*.00010); s.addh(noise(W,882,1.0,120,420)*.000010); return floorfin(tiles(1.8,4,4,s,883,.004,(.36,.34,.31),.012,rough=.14),.15,885,.02,.5)
@mat('floor_tile_beige','interior','ceramic',(.95,.05),stoch=False,cells=(5,5),desc='40 cm beige marble-look ceramic')
def _():
    s=acg('Marble026',1.5); flatten(s,.5,.7); calib(s,(.53,.445,.345),.7,.65); s.bump(0); s.addh(noise(W,891,2.4,8,60)*.00012); return floorfin(tiles(2.0,5,5,s,893,.004,(.38,.32,.25),.012,.003,rough=.20,evn=.9),.21,895,.025,.5)
@mat('floor_tile_checker','interior','ceramic',(.93,.08),stoch=False,cells=(8,8),desc='30 cm black and white checker, worn')
def _():
    m=2.4; s=acg('Marble021',1.4); flatten(s,.4,.8); neutral(s,.4); calib(s,.5,.9); s.bump(0); s.addh(noise(W,901,2.4,8,60)*.00012); L,U,B,t=masonry(m,bond(m,8,8,.0022,0,0,903,0,0),s,plain((.20,.19,.175),.8,m,905,.1),903,rad=.0008,bevel=.0010,depth=.0007,edge=.0001,tone=.03,hue=.005,tilt=.0010,lift=.00015,rvar=.012,rots=(0,1,2,3),ret=True,ao=.7); I=np.maximum(U.id,0); dk=((I//8+I%8)%2==1); L.alb=np.where((dk&(t>.5))[...,None],L.alb*np.array([.062,.060,.060],F)/.5*1.0+.004,L.alb*np.array([1.06,1.02,.94],F)); L=floorfin(L,.26,907,.05,1.0); return L
def printed(m,n,draw,seed,base,wear=.25,rough=.4,joint=.0015):
    """n x n printed cement tiles per repeat: draw(x,y in -1..1) -> rgb, print fades and mottles tile by tile"""
    x=(XX*n%1)*2-1; y=(YY*n%1)*2-1; jx=noise(W,seed,1.8,20,200)*.0032; jy=noise(W,seed+1,1.8,20,200)*.0032; c=draw(x+jx,y+jy); Y=lum(base.alb); Y=Y/gauss(Y,60); a=c*(Y**.8)[...,None]; w=np.clip(.35+.35*noise(W,seed+2,1.9,3,40)+.15*noise(W,seed+3,1.0,80,700),0,1)*wear; a=mix(a,np.broadcast_to(np.array([.42,.385,.32],F),a.shape),w); L=base.copy(); L.alb=a.astype(F); rng=np.random.default_rng(seed); id_=cells(m,n,n); L.alb*=np.exp(rng.normal(0,.05,n*n))[id_].astype(F)[...,None]; tx,ty=rng.normal(0,.0012,n*n)[id_],rng.normal(0,.0012,n*n)[id_]; L.sx+=tx.astype(F); L.sy+=ty.astype(F); d=np.minimum(edges1(m,n,seed+4,.0002,1),edges1(m,n,seed+5,.0002,0)); g=smooth(joint/2+.0006,joint/2-.0004,d); L.addh(-.0006*smooth(joint/2+.0012,joint/2-.0003,d)); L.alb=mix(L.alb,np.broadcast_to(np.array([.19,.17,.14],F),a.shape),g*.8); return rlev(L,rough,.7)
def hyd(x,y):
    A=lambda d,w=.012: smooth(w,-w,d)
    cream,ox,blue,och,ink=[np.array(c,F) for c in((.56,.505,.40),(.225,.060,.045),(.135,.190,.205),(.45,.275,.075),(.045,.043,.045))]
    ax,ay=np.abs(x),np.abs(y); r=np.hypot(x,y); th=np.arctan2(y,x); cx,cy=1-ax,1-ay; rc=np.hypot(cx,cy); tc=np.arctan2(cy,cx); col=np.broadcast_to(cream,x.shape+(3,)).astype(F)
    P=lambda c,m_: mix(col,np.broadcast_to(c,col.shape),m_)
    col=P(blue,A(rc-.80)); col=P(cream,A(rc-.745)); col=P(ox,A(rc-.70)); col=P(cream,A(rc-.50)); pet=.40*np.abs(np.cos(2*tc))**.55+.03; col=P(blue,A(rc-pet)); col=P(och,A(rc-.135)); col=P(cream,A(rc-.075))
    s1=np.maximum(ax,ay)-.40; s2=(ax+ay)/math.sqrt(2)-.40; star=np.minimum(s1,s2); out=A(rc-.80); col=mix(col,np.broadcast_to(ink,col.shape),A(star-.045)); col=mix(col,np.broadcast_to(och,col.shape),A(star)); col=mix(col,np.broadcast_to(cream,col.shape),A(np.maximum(np.maximum(ax,ay)-.285,(ax+ay)/math.sqrt(2)-.285))); f=.20*(.62+.38*np.cos(8*th)); col=P(ox,A(r-f-.03)); col=P(cream,A(r-.05))
    md=np.minimum(np.abs(1-ax)+ay*1.0,np.abs(1-ay)+ax*1.0)-.13; col=P(ink,A(md)); col=P(och,A(md+.055)); return col
@mat('floor_tile_hydraulic','interior','tile',(.8,.35),stoch=False,cells=(8,8),desc='20 cm hydraulic cement tile, original star-and-quatrefoil print, foot-worn')
def _(): b=ph('concrete_floor_worn_001'); flatten(b,.25,.85); neutral(b); calib(b,.5,.7); b=relay(b,m=b.m); b=fit(b,1.6); b.bump(.35); return floorfin(printed(1.6,8,hyd,911,b,.26,.40),.40,915,.04,.8)
@mat('floor_terrazzo','interior','tile',(.93,.08),stoch=False,cells=(4,4),desc='40 cm ground terrazzo tile, dark and ochre marble chips in grey cement')
def _():
    s=acg('Terrazzo013',.62); flatten(s,.3,.7); q=acg('Terrazzo011',.70); flatten(q,.3,.7); calib(s,(.40,.375,.335),.85,1.0); calib(q,(.40,.365,.31),.85,.8); s=blend(s,q,smooth(-.1,.1,noise(W,921,1.8,3,14))); s.bump(0); return floorfin(tiles(1.6,4,4,s,923,.002,(.27,.25,.22),.02,.004,rough=.24,depth=.0005),.25,925,.05,.7)
@mat('floor_marble','interior','stone',(.96,.05),stoch=False,cells=(4,4),desc='60 cm polished cream marble')
def _(): s=acg('Marble004',1.6); flatten(s,.40,.85); calib(s,(.60,.515,.425),1.45,.75); tone(s,(.60,.515,.425),.55); s.bump(0); return floorfin(tiles(2.4,4,4,s,933,.0015,(.42,.35,.28),.014,.002,rough=.10,depth=.0004,evn=.85),.11,935,.025,.5)
@mat('floor_concrete_polished','interior','concrete',(.85,.2),desc='power-floated sealed concrete')
def _(): L=synth(ph('concrete_floor_worn_001'),3.0,seed=941); flatten(L,.45,.85); landmarks(L,.009,.06,2.8,seed=942,relief=True); uniformise(L,.4,.6); calib(L,(.215,.208,.195),.9,.35); mottle(L,.045,943,1.0,.08,1.8,.012); return floorfin(L,.30,945,.05)
@mat('floor_carpet_grey','interior','carpet',(.5,.9),desc='grey cut-pile office carpet')
def _(): L=synth(acg('Carpet012',.62),1.5,seed=951,rot=True); flatten(L,.2,.9); neutral(L,.25); calib(L,(.150,.148,.146),.42,1.0); L.bump(.75); return finish(rlev(L,.95,.4),.8,.8)
@mat('floor_carpet_red','interior','carpet',(.5,.9),desc='worn oxblood hall carpet')
def _(): L=synth(acg('Carpet012',.62),1.5,seed=961,rot=True); flatten(L,.2,.9); neutral(L); calib(L,.075,.6); Y=lum(L.alb); L.alb=(np.array([.205,.026,.022],F)*(Y/Y.mean())[...,None]).astype(F); w=np.clip(noise(W,963,1.9,5,24),0,2); L.alb=mix(L.alb,np.broadcast_to(np.array([.24,.10,.075],F),L.alb.shape),.045*w); L.bump(.8); return finish(rlev(L,.95,.4),.85,.8)
@mat('floor_vinyl','interior','plastic',(.93,.08),desc='speckled beige sheet vinyl')
def _(): L=ph('linoleum_brown'); flatten(L,.3,.9); calib(L,(.44,.375,.300),.8,.4); tone(L,(.44,.375,.300),.6); return floorfin(L,.38,975,.05)
# ---------------------------------------------------------------- walls and ceilings
def rolled(m,seed,amp=.00006,lo=.012,hi=.0035,rough=.78,alb=.70): L=plain(alb,rough,m,seed,.010,0,.02); L.addh(noise(W,seed+5,.6,m/lo,m/hi)*amp); L.addh(noise(W,seed+6,2.4,2,12)*.00035); return L
@mat('wall_paint','interior','plaster',(.8,.45),tint=1,desc='emulsion over skimmed plaster, fine roller stipple')
def _(): return rolled(2.0,981)
@mat('wall_paint_orange_peel','interior','plaster',(.8,.45),tint=1,desc='orange-peel sprayed wall texture')
def _(): L=rolled(1.6,991,.00003); n=noise(W,993,1.6,90,300); L.addh((np.tanh(np.clip(n,-1.2,3)*.9)*.00023).astype(F)); return finish(L,1.0,1)
@mat('ceiling_paint','interior','plaster',(.8,.5),tint=1,desc='flat white ceiling paint, faint trowel shadows')
def _(): L=rolled(2.4,1001,.00005,.016,.005,.90,.74); L.addh(noise(W,1007,1.8,5,40,ax=2.2,ay=1)*.00016); return L
def paper(m,a,seed,rough=.72,foil=None): 
    n=noise(W,seed,1.0,60,900); L=Lay(W,m,a*np.exp(.018*n+.03*noise(W,seed+1,1.8,2,20))[...,None],0,np.clip(rough+.03*noise(W,seed+2,1.5,3,60),.2,1)); L.addh(n*.000016); d=edges1(m,2,seed+3,.0004,1); L.addh((-.00025*smooth(.0014,.0003,d)).astype(F)); L.alb*=(1-.16*smooth(.0012,.0002,d))[...,None]; return L
@mat('wallpaper_a','interior','plaster',(.75,.5),stoch=False,cells=(4,4),desc='1970s interlocking discs, mustard / brown / olive (original pattern), 53 cm rolls')
def _():
    m=1.06; n=4; c=[np.array(x,F) for x in((.50,.42,.29),(.42,.235,.050),(.105,.052,.026),(.175,.165,.075),(.60,.53,.40))]; a=np.broadcast_to(c[0],(W,W,3)).astype(F); 
    for ox,oy,fl in((0,0,0),(.5,.5,1)):
        x=((XX*n+ox)%1)*2-1; y=((YY*n+oy)%1)*2-1; r=np.hypot(x,y); q=np.maximum(np.abs(x),np.abs(y))
        for R,k in((.93,2),(.86,1),(.60,3),(.52,4),(.36,2),(.27,1),(.11,4)): 
            e=r+.045*np.cos(4*np.arctan2(y,x)); vis=ins(np.abs(x)+np.abs(y)-1.32,.01) if fl else 1.0; a=mix(a,np.broadcast_to(c[(k+(1 if fl and k in(1,3) else 0))%5],a.shape),ins(e-R,.010)*(vis if np.ndim(vis) else 1))
    return paper(m,a,1011,.70)
def leaf(img,q,t,L_,wk,bend,col,rib,ox=0,oy=0):
    """original lanceolate leaf: q base (tile units), t direction, L_ length, wk width ratio, bend curvature"""
    u=np.linspace(0,1,26); a=t+bend*u; st=L_/25; c=np.stack([q[0]+np.cumsum(np.sin(a))*st,q[1]-np.cumsum(np.cos(a))*st],1); nn=np.stack([np.cos(a),np.sin(a)],1); wd=(wk*L_*np.sin(math.pi*u**.75)**.9)[:,None]; e=(np.vstack([c+nn*wd,(c-nn*wd)[::-1]])+[ox,oy])*W*16
    cv2.fillPoly(img,[np.round(e).astype(np.int32)],col,cv2.LINE_AA,4); cv2.polylines(img,[np.round((c[1:-3]+[ox,oy])*W*16).astype(np.int32)],False,rib,2,cv2.LINE_AA,4)
@mat('wallpaper_b','interior','plaster',(.75,.5),stoch=False,cells=(2,1),desc='trailing botanical print: slender sage leaves, coral blossom on pale green-cream (original drawing)')
def _():
    m=1.06; rng=np.random.default_rng(1021); im=np.zeros((W,W,3),F); im[:]=l2s(np.array([.545,.535,.445],F)); f=lambda c:[float(v) for v in l2s(np.array(c,F))]; y=np.linspace(0,1,400)
    def stem(x0,ph,amp,cl,cd,cr,ln,k,seed,wd):
        r=np.random.default_rng(seed); X=x0+amp*np.sin(2*math.pi*(y+ph))+.35*amp*np.sin(4*math.pi*(y+ph)+1.1)
        for ox in(-1,0,1): cv2.polylines(im,[np.round(np.stack([(X+ox),y],1)*W*16).astype(np.int32)],False,cd,wd,cv2.LINE_AA,4)
        for i in range(k):
            t=(i+.5+r.uniform(-.12,.12))/k; x=float(np.interp(t,y,X)); sl=float(np.interp((t+.01)%1,y,X)-np.interp((t-.01)%1,y,X))/.02; a0=math.atan2(-sl,1); sd=1 if i%2 else -1; a=a0+sd*r.uniform(.55,.95); L_=ln*r.uniform(.8,1.12); b=-sd*r.uniform(.25,.7)
            for ox in(-1,0,1):
                for oy in(-1,0,1): leaf(im,(x,t),a,L_,.135,b,cl if r.random()<2 and i%3 else cd,cr,ox,oy)
            if i%6==3:
                g=(x+sd*-.030*math.cos(a0),t-.018); px=np.array(g)
                for ox in(-1,0,1):
                    for oy in(-1,0,1):
                        c0=(px+[ox,oy])*W; cv2.line(im,tuple(np.round((np.array([x+ox,t+oy]))*W*16).astype(int).tolist()),tuple(np.round(c0*16).astype(int).tolist()),cd,2,cv2.LINE_AA,4)
                        for q in range(5): an=q*2*math.pi/5+i; c1=c0+np.array([math.cos(an),math.sin(an)])*.0072*W; cv2.circle(im,tuple(np.round(c1*16).astype(int).tolist()),int(.0056*W*16),f((.52,.225,.150)),-1,cv2.LINE_AA,4)
                        cv2.circle(im,tuple(np.round(c0*16).astype(int).tolist()),int(.0040*W*16),f((.60,.46,.19)),-1,cv2.LINE_AA,4)
    G1,G2,G3=f((.205,.255,.170)),f((.140,.185,.125)),f((.36,.40,.30)); P1,P2,P3=f((.400,.415,.325)),f((.365,.385,.295)),f((.47,.475,.385))
    for i in range(2): stem((i+.5)/2,.31+.5*i,.034,P1,P2,P3,.100,14,51+i,3)
    for i in range(2): stem(i/2+.02,.0+.5*i,.040,G1,G2,G3,.082,22,61+i,4)
    return paper(m,s2l(np.clip(im,0,1)),1023,.74)
@mat('wallpaper_c','interior','plaster',(.75,.5),stoch=False,cells=(16,16),desc='fine stripes with small lozenges, dusty blue and cream (original)')
def _():
    m=1.06; c=[np.array(x,F) for x in((.56,.53,.46),(.235,.300,.345),(.38,.42,.43),(.47,.33,.17))]; a=np.broadcast_to(c[0],(W,W,3)).astype(F); x=(XX*16)%1; d=np.abs(x-.5); a=mix(a,np.broadcast_to(c[2],a.shape),ins(np.abs(d-.36)-.055,.010)); a=mix(a,np.broadcast_to(c[1],a.shape),ins(np.abs(d-.36)-.016,.010)); o=np.floor(XX*16).astype(int)%2*.5; y=((YY*12+o)%1-.5)*16/12; l=np.abs(x-.5)*1.7+np.abs(y); a=mix(a,np.broadcast_to(c[1],a.shape),ins(l-.24,.014)); a=mix(a,np.broadcast_to(c[0],a.shape),ins(l-.165,.014)); a=mix(a,np.broadcast_to(c[3],a.shape),ins(l-.075,.014)); return paper(m,a,1031,.70)
def glazed(col,m,nx,ny,seed,rough=.09,shift=0.,joint=.0022,tone=.03,hue=.006,wav=.00022,grout=(.50,.485,.455),tilt=.0035,bevel=.0024,**k): return masonry(m,bond(m,nx,ny,joint,shift,.0002,seed,.0008,.0001),glaze(col,rough,.8,seed+1,wav,.00001,.035),plain(grout,.88,m,seed+7,.10,.00005),seed,rad=.0014,bevel=bevel,depth=.0013,edge=.0001,tone=tone,hue=hue,tilt=tilt,lift=.00018,rvar=.012,rots=(0,1,2,3),ao=.8,**k)
@mat('wall_tile_subway','interior','ceramic',(.97,.03),stoch=False,cells=(8,16),desc='15x7.5 cm white metro tile, bevelled, uneven glaze')
def _(): return glazed((.70,.692,.672),1.2,8,16,1041,shift=.5,bevel=.007,wav=.00011,hue=.0022,tone=.022)
@mat('wall_tile_kitchen','interior','ceramic',(.97,.03),stoch=False,cells=(6,4),desc='20x30 cm cream wall tile, straight joints')
def _(): return glazed((.67,.615,.530),1.2,6,4,1051,.12,0,.0025,.018,.0022,.00007,(.44,.41,.36),.0016)
@mat('wall_tile_blue','interior','ceramic',(.96,.03),stoch=False,cells=(10,10),desc='10 cm hand-glazed cobalt/teal tile, tone varies')
def _():
    m=1.0; g=glaze((.035,.125,.205),.08,.8,1062,.00034,.00001,.10); p=np.clip(noise(W,1063,1.8,8,60),-1,2); g.alb*=np.exp(-.16*p)[...,None]; g.alb=mix(g.alb,np.broadcast_to(np.array([.16,.27,.32],F),g.alb.shape),np.clip(noise(W,1064,1.4,20,200)-1.2,0,1)*.35); return masonry(m,bond(m,10,10,.003,0,.0004,1061,.002,.0004),g,plain((.33,.32,.30),.88,m,1067,.1,.00005),1061,rad=.0025,bevel=.004,depth=.0016,edge=.00012,tone=.17,hue=.055,tilt=.006,lift=.0003,rvar=.015,rots=(0,1,2,3))
@mat('wall_wood_panel','interior','wood',(.85,.2),stoch=False,cells=(12,1),desc='walnut-veneer wainscot, 15 cm boards with V-grooves, vertical')
def _():
    m=1.8; s=ph('walnut_veneer'); flatten(s,.5,.6); calib(s,(.150,.078,.040),1.35,1.0); L=masonry(m,np.array([[(i+.5)*.15,.9,.1492,2.2,0] for i in range(12)]),s,plain(.012,.7,m,1073),1071,rad=.0005,bevel=.0045,depth=.004,edge=0,tone=.09,hue=.02,tilt=.001,lift=.0001,rvar=.02,rots=(0,2),pk=1.0); return rlev(L,.34,.8)
@mat('wall_brick_interior','interior','brick',(.65,.7),tint=1,stoch=False,cells=(9,28),desc='white-painted old brick')
def _(): L=ph('whitewashed_brick'); flatten(L,.5,.85); neutral(L); calib(L,.58,.65); return finish(rlev(L,.72,.7),1.0,1)
@mat('ceiling_tile_acoustic','interior','plaster',(.7,.7),stoch=False,cells=(4,4),desc='61 cm lay-in mineral-fibre tile, fissures and pinholes, white T-grid')
def _():
    m=2.44; p=plain((.665,.655,.625),.93,m,1081,.012,.00006); f=np.clip(noise(W,1082,1.2,40,360,ax=2.4,ay=1)-1.55,0,1.2); h=np.clip(noise(W,1083,.3,300,900)-2.35,0,.6); p.addh((-f*.0022-h*.0025).astype(F)); p.alb*=np.exp(-.55*np.clip(f*2,0,1)-.9*np.clip(h*3,0,1))[...,None]; r=bond(m,4,4,.026,0,0,1,0,0); L,U,B,t=masonry(m,r,p,plain((.70,.70,.69),.45,m,1085,.004),1086,rad=.0005,bevel=.0025,depth=.0,edge=.0002,tone=.018,hue=.003,tilt=.0012,lift=0,rvar=.01,rots=(0,1,2,3),ret=True); g=smooth(.0,.0035,U.sd); L.addh((g*.007).astype(F)); return finish(L,1.0,1)
@mat('ceiling_concrete','interior','concrete',(.6,.6),desc='bare slab soffit, formwork marks')
def _(): L=ph('concrete_wall_009'); return aged(grey(L,(.33,.32,.30),.25,.8,.82),.02,1091)
# ---------------------------------------------------------------- doors, furniture, counters
@mat('door_wood_light','interior','wood',(.85,.2),desc='clear-lacquered cedar/oak veneer, grain along v')
def _(): L=ph('oak_veneer_01'); flatten(L,.22,.85); calib(L,(.36,.215,.112),.62,.85); return rlev(aged(L,.03,1101,12),.36,.8)
@mat('door_wood_dark','interior','wood',(.85,.2),desc='dark varnished mahogany-stained veneer, grain along v')
def _(): L=ph('walnut_veneer'); flatten(L,.16,.92); uniformise(L,.25,.5); calib(L,(.088,.040,.021),1.15,.9); return rlev(aged(L,.04,1111,12),.28,.9)
@mat('door_painted','interior','wood',(.9,.1),tint=1,alpha='tint',desc='brush-painted panel door enamel, chips to primer; alpha marks paint, brush marks along v')
def _():
    m=1.0; L=plain(.64,.30,m,1121,.012,0,.03); L.addh(noise(W,1123,1.1,50,700,ax=1,ay=11)*.000045); L.addh(noise(W,1124,2.2,3,30)*.00018); c=noise(W,1125,1.9,9,110)+.12*noise(W,1126,1.0,80,800); t=1-smooth(3.35,3.42,c); Wd=ph('oak_veneer_01'); flatten(Wd,.3,.8); calib(Wd,(.26,.16,.09),1,.8); Wd=relay(Wd,m=1.0); Wd.rough[:]=.8; Wd.h=Wd.h*.3-.00028; o=blend(Wd,L,t); o.tint=t; return o
@mat('counter_granite','interior','stone',(.96,.03),desc='polished granite worktop, brown-grey crystals')
def _(): L=acg('Granite001A',.9); flatten(L,.5,.75); calib(L,(.205,.165,.120),1.12,1.0); L.bump(0); L.addh(noise(W,1131,2.2,4,30)*.00003); L.ao[:]=1; return rlev(L,.10,.7)
@mat('counter_marble','interior','stone',(.96,.05),desc='polished white marble worktop, grey veins, no joints')
def _(): L=acg('Marble001',1.4); flatten(L,.5,.5); calib(L,(.70,.685,.655),1.4,.45); L.bump(0); L.addh(noise(W,1141,2.2,4,30)*.00003); return rlev(L,.12,1.0)
@mat('counter_wood','interior','wood',(.8,.25),stoch=False,desc='oiled butcher-block worktop')
def _(): L=acg('Wood082B',1.2); flatten(L,.8,.5); calib(L,(.31,.175,.085),1.05,.85); return floorfin(L,.42,1151,.04,1.0)
@mat('cabinet_white','interior','plastic',(.97,.02),tint=1,desc='matt white melamine')
def _(): L=plain(.74,.40,.8,1161,.008,0,.015); L.addh(noise(W,1163,.7,200,900)*.000009); return L
@mat('cabinet_wood','interior','wood',(.93,.06),desc='wood-grain melamine, grain along v')
def _(): L=rot90(ph('oak_veneer_02'),1); flatten(L,.3,.8); calib(L,(.27,.180,.108),1.5,.85); L.bump(.6); return rlev(L,.45,.6)
@mat('steel_brushed_clean','interior','metal',(.99,0),desc='brushed stainless steel, brushing along u, faint fingerprints')
def _(): L=acg('Metal009',.5); flatten(L,.12,.92); uniformise(L,.10,.6); calib(L,(.60,.59,.575),.25,.3); L.bump(.30); L.metal[:]=1; rlev(L,.26,.40); f=np.clip(noise(W,1181,1.6,4,40)-.9,0,1.5); L.rough=np.clip(L.rough+.012*f,.1,1); return L
def cloth(i,reps,target,rough,contrast=.9,bump=1.,sat=0.): L=relay(ph(i),W,reps=reps); flatten(L,.10,.85); neutral(L,sat); calib(L,target,contrast); L.bump(bump); return finish(rlev(L,rough,.5),1.0,.6)
@mat('fabric_curtain','interior','fabric',(.6,.8),tint=1,desc='plain-weave curtain cotton')
def _(): return cloth('stretch_poplin',2,.55,.88)
@mat('fabric_linen','interior','fabric',(.6,.85),tint=1,desc='slubby upholstery linen')
def _(): return cloth('rough_linen',2,.52,.92,1.0,1.2)
@mat('fabric_velvet','interior','fabric',(.6,.8),tint=1,desc='short-pile velvet')
def _(): L=relay(ph('velour_velvet'),W,reps=2); flatten(L,.06,.92); uniformise(L,.08,.7); neutral(L); calib(L,.42,.75); return finish(rlev(L,.80,.5),1.0,.6)
@mat('leather_brown','interior','leather',(.85,.3),desc='saddle-brown leather, rubbed grain')
def _(): L=synth(ph('brown_leather'),.8,seed=1201,rot=True); flatten(L,.15,.8); calib(L,(.135,.058,.026),.9,.9); w=np.clip(noise(W,1203,2.0,2,20)-.2,0,2); L.alb*=np.exp(.09*w)[...,None]; return rlev(L,.48,.8)
@mat('leather_black','interior','leather',(.9,.25),desc='black leather, creased')
def _(): L=synth(acg('Leather031',.45),.7,seed=1211,rot=True); flatten(L,.12,.85); calib(L,(.021,.020,.020),.9,.4); return rlev(L,.42,.9)
def woven(m,k,draw,seed,pile=.0016,fade=.18):
    """k x k knots per repeat: draw(cell x, cell y in 0..1) is sampled per knot, each knot gets its own yarn tone and a rounded tuft"""
    i=(XX*k).astype(int); j=(YY*k).astype(int); rng=np.random.default_rng(seed); u=(np.arange(k)+.5)/k; U_,V_=np.meshgrid(u,u); c=draw(U_.astype(F),V_.astype(F)); c=c*np.exp(rng.normal(0,.10,(k,k,1)))*np.exp(rng.normal(0,.025,(k,k,3))); ab=resize(noise(256,seed+1,1.9,2,40,ax=5,ay=1),k); c=c*np.exp(.09*ab)[...,None]; jx=noise(W,seed+2,1.0,200,900)*.25/k*.6; jy=noise(W,seed+3,1.0,200,900)*.25/k*.6; a=np.stack([sample(c[...,q].astype(F),XX+jx,YY+jy,cv2.INTER_NEAREST) for q in range(3)],-1); fx=(XX*k)%1-.5; fy=(YY*k)%1-.5; t=np.sqrt(np.clip(1-(fx*1.7)**2-(fy*1.9)**2,0,1)); a=a*(.62+.38*t)[...,None]*np.exp(.10*noise(W,seed+4,.6,300,1000))[...,None]
    w=np.clip(.5+.5*noise(W,seed+5,1.9,2,16),0,1)*fade; g=lum(a)[...,None]*np.array([1.15,1.0,.82],F); a=mix(a,g*1.12,w); L=Lay(W,m,a.astype(F),(t*pile*(1+.25*noise(W,seed+6,1.4,4,120))).astype(F),.96); return finish(L,1.0,1)
def pal(*c): return [np.array(x,F) for x in c]
@mat('rug_a','interior','carpet',(.5,.9),stoch=False,cells=(1,1),desc='hand-knotted wool: stepped lozenge bands, oxblood / ochre / indigo (original design), 1.6 m repeat')
def _():
    C=pal((.215,.040,.030),(.46,.275,.060),(.52,.45,.33),(.030,.045,.080),(.10,.060,.036))
    def draw(u,v):
        gx=np.floor(u*128)+.5; gy=np.floor(v*128)+.5; a=np.broadcast_to(C[0],u.shape+(3,)).copy()
        def st(mask,c): a[mask]=C[c]
        big=np.abs((gx%64)-32)//2+np.abs((gy%64)-32)//2; q=np.abs((gx%64)-32)//4*2+np.abs((gy%64)-32)//4*2
        st(q<=30,4); st(q<=28,1); st(q<=24,3); st(q<=20,2); st(q<=16,0); st(q<=10,1); st(q<=6,3); st(q<=2,2)
        ox=(gx+32)%64; oy=(gy+32)%64; q2=np.abs(ox-32)//2+np.abs(oy-32)//2; st(q2<=9,2); st(q2<=7,3); st(q2<=4,1); st(q2<=1,0)
        for y0 in(0,64):
            b=(gy-y0+8)%128; m_=(b>=2)&(b<14); s=((gx+np.where(b<8,0,4))%8)<4; 
            st(m_,4); st(m_&(b>=4)&(b<12)&s,1); st(m_&(b>=7)&(b<9),2)
        return a
    return woven(1.6,512,draw,1211)
@mat('rug_b','interior','carpet',(.5,.9),stoch=False,cells=(1,1),desc='tufted modern rug: overlapping arcs, charcoal / sand / teal with an aji-yellow accent (original)')
def _():
    C=pal((.44,.39,.31),(.055,.054,.056),(.070,.150,.155),(.68,.40,.015),(.30,.235,.17))
    def draw(u,v):
        a=np.broadcast_to(C[0],u.shape+(3,)).copy()
        for cx,cy,rs in((.25,.30,((.36,4),(.31,0),(.26,2),(.17,0),(.12,1))),(.78,.72,((.40,1),(.34,0),(.29,4),(.20,0),(.10,3))),(.80,.18,((.19,2),(.13,0),(.07,1))),(.22,.82,((.21,1),(.155,0),(.11,4),(.05,3)))):
            dx=(u-cx+.5)%1-.5; dy=(v-cy+.5)%1-.5; r=np.hypot(dx,dy)
            for R,k in rs: a[(r<R)&((dy<.0) if k in(2,4) else (r<9))]=C[k]
        return a
    return woven(1.8,600,draw,1221,.0024,.10)
@mat('rug_c','interior','carpet',(.5,.9),stoch=False,cells=(1,1),desc='flat-woven alpaca stripes in undyed greys and browns with pick-up dashes (original)')
def _():
    C=pal((.50,.45,.365),(.235,.200,.160),(.090,.070,.055),(.36,.30,.23),(.155,.030,.025)); B=[(0,10,0),(10,3,2),(13,14,3),(27,2,4),(29,8,1),(37,2,4),(39,14,3),(53,3,2),(56,16,0),(72,4,1),(76,12,2),(88,4,1),(92,20,0),(112,6,3),(118,4,2),(122,6,3)]
    def draw(u,v):
        g=np.floor(v*128); x=np.floor(u*256); a=np.zeros(u.shape+(3,),F)
        for y,h,k in B: a[(g>=y)&(g<y+h)]=C[k]
        p=(g>=31)&(g<35)&((x%16)<8); a[p]=C[0]; p=(g>=79)&(g<85)&(((x+2*np.abs(g-81.5))%16)<5); a[p]=C[0]; p=(g>=99)&(g<105)&((x%32)<3); a[p]=C[4]; return a
    return woven(1.6,512,draw,1231,.0009,.10)
@mat('plastic_white','interior','plastic',(.98,.0),tint=1,desc='moulded matt plastic, fine spark-eroded texture, light scratches')
def _(): L=acg('Plastic013A',.6); flatten(L,.12,.9); neutral(L); calib(L,.72,.7); L.addh(noise(W,1241,.6,300,1000)*.000008); return rlev(L,.38,.8)
@mat('plastic_dark','interior','plastic',(.98,.0),desc='dark grey moulded plastic, scuffed')
def _(): L=acg('Plastic012A',.6); flatten(L,.12,.9); calib(L,(.030,.030,.031),.9,.3); return rlev(L,.42,1.0)
@mat('rubber_black','interior','rubber',(.95,.05),desc='black rubber, dusty mottling')
def _(): L=acg('Rubber004',.75); flatten(L,.15,.85); calib(L,(.024,.024,.0245),.8,.3); return rlev(L,.78,.7)
@mat('ceramic_white','interior','ceramic',(.98,.0),tint=1,desc='glazed sanitary ware')
def _(): return glaze(.80,.07,1.0,1271,.00010,.000006,.006)
@mat('brass','interior','metal',(.98,.0),desc='aged brass, hand-polished')
def _(): L=acg('Metal048C',.8); flatten(L,.07,.92); uniformise(L,.08,.7); calib(L,(.72,.53,.24),.45,.8); L.bump(.5); L.metal[:]=1; mottle(L,.03,1281,.25,.02,1.6,.02); return rlev(L,.28,.45)
# ---------------------------------------------------------------- damage
@mat('concrete_broken','damage','concrete',(.5,.85),desc='fracture face of concrete: torn mortar, exposed 5-25 mm aggregate')
def _():
    m=1.2; M=grey(ph('rough_concrete'),(.30,.285,.26),.35,.9,.95,cut=.2); M=fit(M,m); f=noise(W,1301,2.2,3,60); r=1-np.abs(noise(W,1302,2.0,4,40)); M.addh((f*.006+r*.0045).astype(F)); M.addh(noise(W,1303,1.3,40,500)*.0006); U,H,S=G.cobbles(m,1304,.42,.0062,.42,.017,asp=(.6,.95),horiz=3.,amin=.0030,lens_=-2.,crushed=True); rng=np.random.default_rng(1305); B=unit_tex(U,ph('beige_wall_002'),1306,.3,(0,1,2,3)); B.alb=B.alb/lum(B.alb).mean(); c=np.array([x for x,_ in G.STONES],F); p=np.array([q for _,q in G.STONES]); q=c[rng.choice(len(c),U.n,p=p/p.sum())]; q=lum(q)[:,None]+(q-lum(q)[:,None])*.42; B.alb=(B.alb*per(U,q*np.exp(rng.normal(0,.12,(U.n,1))),1.0)).astype(F); H=np.where(U.id>=0,H*per(U,rng.uniform(.3,1.1,U.n))-.0012+gauss(M.h,14),-1).astype(F); gx,gy=grad(np.maximum(H,M.h-.02),m); B.h=H; B.sx=gx; B.sy=gy; B.rough[:]=.72; t=smooth(-.0006,.0006,H-M.h); L=blend(M,B,t); L.sx=np.clip(L.sx,-3,3); L.sy=np.clip(L.sy,-3,3); dust(L,.20,(.40,.37,.32),1307,.6); return finish(L,1.3,1)
@mat('brick_broken','damage','brick',(.55,.9),stoch=False,desc='smashed and spalled red brick wall')
def _(): L=ph('broken_brick_wall'); flatten(L,.6,.75); calib(L,(.255,.130,.082),.9,.8); dust(L,.14,(.42,.36,.29),1311,.6); return finish(L,1.1,1)
@mat('plaster_broken','damage','plaster',(.55,.85),stoch=False,desc='plaster fallen off brick')
def _(): L=ph('damaged_plaster'); flatten(L,.8,.6); calib(L,(.40,.345,.285),.9,.7); return finish(rlev(L,.92,.6),1.1,1)
@mat('rebar_rust','damage','metal',(.8,.3),stoch=False,cells=(1,25),desc='rusted ribbed reinforcing bar: ribs every 8 mm along v')
def _(): m=.2; L=relay(ph('rust_coarse_01'),m=.5); L=fit(L,m); flatten(L,.05,.85); calib(L,(.150,.066,.035),1.0,.8); q=np.cos(2*math.pi*(YY*25+XX*6)); L.addh((smooth(.55,.95,q)*.0011).astype(F)); L.rough[:]=np.clip(.86+.05*noise(W,1321,1.5,4,200),.5,1); L.alb*=(1+.25*smooth(.7,1,q))[...,None]; L.metal[:]=.1; return finish(L,1.0,1)
@mat('wood_splintered','damage','wood',(.6,.8),desc='torn timber: long pale splinters along v')
def _():
    m=.6; s=ph('rough_wood'); flatten(s,.15,.8); s=relay(s,m=.6); n=noise(W,1331,1.5,10,420,ax=1,ay=14); r=np.abs(noise(W,1332,1.6,8,200,ax=1,ay=18)); h=(np.maximum(n,0)*.0035+(1-np.clip(r*1.4,0,1))**3*.0045+noise(W,1333,2.2,2,14,ax=1,ay=2)*.004); s.addh(h.astype(F)); Y=lum(s.alb); Y/=Y.mean(); fresh=np.clip(.55+.28*n+.2*noise(W,1334,2.0,2,16),0,1); s.alb=(mix(np.array([.20,.125,.070],F)*np.ones((W,W,3),F),np.array([.47,.335,.195],F)*np.ones((W,W,3),F),fresh)*(Y**.6)[...,None]*np.exp(.10*noise(W,1335,.8,60,900,ax=1,ay=16))[...,None]).astype(F); return finish(rlev(s,.88,.5),1.4,1)
@mat('soot','damage','plaster',(.8,.6),desc='fire-blackened plaster, sooty bloom and flaked patches')
def _():
    L=synth(ph('white_rough_plaster'),2.4,seed=1341,rot=True); flatten(L,.5,.8); Y=lum(gauss(L.alb,1)); n=noise(W,1342,2.0,2,40); t=np.clip(.86+.10*n-.25*smooth(1.0,1.5,Y/Y.mean()),0,1); neutral(L); calib(L,.33,.7); L.alb=mix(L.alb*np.array([1.05,.95,.82],F),np.broadcast_to(np.array([.017,.0165,.016],F),L.alb.shape)*np.exp(.35*noise(W,1343,1.6,6,200))[...,None],t).astype(F); L.rough[:]=np.clip(.95-.08*(1-t),.6,1); c,S=cracks(2.4,8,1344,length=(.3,1.4),wander=.45); return finish(crackle(L,c,S,.0014,.003,.5,1345),1.0,.7)
def dice(m,nc,nf,seed,amp=.006):
    """broken tempered glass: long running cracks (nc patches per side) and, inside every patch, its own dice (nf per side) stretched along the direction the crack ran in; fine cracks stop at the long ones.
    returns true distances in metres to the nearest fine and long crack, the id of the die, a random number per crack and the side of the crack a texel is on"""
    from scipy.spatial import cKDTree
    rng=np.random.default_rng(seed); c=(np.arange(W)+.5)/W; X,Y=np.meshgrid(c,c); wx,wy=[noise(W,seed+k,2.6,2,8)*amp/m for k in(1,2)]; fx,fy=[noise(W,seed+k,1.8,12,50)*.00035/m for k in(3,4)]
    def grid(n,j): g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+.5; return np.mod((g+rng.uniform(-j,j,g.shape))/n,1)
    def wrap(p): k=len(p); P=np.concatenate([p+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); I=np.tile(np.arange(k),9); ok=((P>-.2)&(P<1.2)).all(1); return P[ok],I[ok]
    def edges(P,I,q,op=None,oq=None,k=6):   # smallest distance to a bisector with one of the next sites; op,oq = patch of every site and texel
        if op is None: d,i=cKDTree(P).query(q,k=k,workers=3); st=np.ones(1)
        else:   # every patch has its own stretched and turned frame, and its sites only see its own texels
            th,sq=rng.uniform(0,np.pi,nc*nc),np.sqrt(np.clip(np.exp(rng.normal(.42,.28,nc*nc)),1,2.4)); fr=lambda p,o: np.c_[(p[:,0]*np.cos(th[o])+p[:,1]*np.sin(th[o]))/sq[o],(p[:,1]*np.cos(th[o])-p[:,0]*np.sin(th[o]))*sq[o]]; P,q=fr(P,op),fr(q,oq); st=sq[oq]; d,i=cKDTree(np.c_[P,op*4.]).query(np.c_[q,oq*4.],k=k,workers=3)
        p1=P[i[:,0]]; e=np.full(len(q),9.); j=np.zeros(len(q),int)
        for t in range(1,k): v=P[i[:,t]]-p1; g=np.maximum(np.hypot(v[:,0]/st,v[:,1]*st),1e-5); u=np.where(d[:,t]<1.,(d[:,t]**2-d[:,0]**2)/(2*g),9.); w=u<e; e=np.where(w,u,e); j=np.where(w,I[i[:,t]],j)
        return (e*m).reshape(W,W).astype(F),I[i[:,0]].reshape(W,W),j.reshape(W,W)
    A,IA=wrap(grid(nc,.5)); ec,ia,ja=edges(A,IA,np.c_[(X+wx).ravel(),(Y+wy).ravel()]); f=grid(nf,.5); u=(f*W).astype(int)%W; own=ia[u[:,1],u[:,0]]; B,IB=wrap(f)
    J=[np.gradient(q,1/W) for q in(wx,wy)]; ec=ec/np.sqrt(np.clip(np.abs((1+J[0][1])*(1+J[1][0])-J[0][0]*J[1][1]),.35,3)).astype(F)   # undo the local stretch of the warp
    ef,ib,jb=edges(B,IB,np.c_[(X+fx).ravel(),(Y+fy).ravel()],own[IB],ia.ravel()); far=ec<ef; lo,hi=np.where(far,np.minimum(ia,ja),np.minimum(ib,jb)),np.where(far,np.maximum(ia,ja),np.maximum(ib,jb))
    r=rng.random(1<<16)[(lo*7919+hi*104729+far*31)%(1<<16)].astype(F); return ef,ec,ib,r,np.where(far,ia<ja,ib<jb)
@mat('glass_shattered','damage','glass',(1.,0.),alpha='opacity',stoch=False,desc='crazed tempered glass, 5-13 mm dice between long running cracks; alpha = how much the cracks hide what is behind')
def _():
    m=.8; px=m/W; ef,ec,i,r,side=dice(m,13,86,1351); rng=np.random.default_rng(1352); K=lambda f: f(i.max()+1)[i].astype(F); ln=lambda e,hw: np.clip((hw+px*.5-e)/px,0,1)
    r2=np.mod(r*17.31,1); r3=np.mod(r*61.7,1); e=np.minimum(ef,ec); c=np.maximum(ln(ef,.00016+.00030*r)*(.55+.45*r2),ln(ec,.00034+.00022*r))   # hairlines, the long cracks a little wider
    b=.0007+.0030*r3**2; band=np.where(side,smooth(b,b*.55,e)*(.10+.50*r2**2),0).astype(F)                                             # the crack face, seen through the thickness of the pane
    t=K(lambda k: rng.random(k)**2.2); mist=np.clip(.5+.5*noise(W,1354,2.2,2,14),0,1); body=.05+.17*t+.05*mist
    op=np.clip(1-(1-body)*(1-band)*(1-.86*c),0,1).astype(F); q=np.clip((band*.8+c)/np.maximum(op,.05),0,1)
    L=Lay(W,m,mix(np.broadcast_to(np.array([.42,.50,.475],F),(W,W,3)),np.broadcast_to(np.array([.74,.80,.785],F),(W,W,3)),q).astype(F),0,np.clip(.05+.18*band+.50*c,.04,1).astype(F))
    L.addh((-c*.00014).astype(F)); L.sx+=K(lambda k: rng.normal(0,.045,k)); L.sy+=K(lambda k: rng.normal(0,.045,k)); L.op=op; return L
# ---------------------------------------------------------------- extras appended after the ordered list (ids 140+)
@mat('pool_tile','ground','ceramic',(.98,.02),stoch=False,cells=(40,40),desc='2.5 cm glass-mosaic pool lining, aqua mix')
def _():
    m=1.0; g=glaze(.5,.10,m,1401,.00012,.00001,.04); L,U,B,t=masonry(m,bond(m,40,40,.0024,0,.0002,1402,.008,.0001),g,plain((.55,.58,.57),.8,m,1403,.06,.00004),1404,rad=.0012,bevel=.0014,depth=.0010,edge=.0001,tone=.06,hue=.02,tilt=.010,lift=.0001,rvar=.02,ret=True); rng=np.random.default_rng(1405); c=np.array([(.16,.42,.48),(.09,.32,.42),(.26,.50,.52),(.05,.22,.34),(.42,.58,.57)],F)[rng.choice(5,U.n,p=[.34,.26,.2,.12,.08])]; L.alb=mix(L.alb,L.alb*per(U,c*2,1.0),t); return L
@mat('wood_deck','ground','wood',(.6,.6),stoch=False,desc='weathered hardwood deck boards, u = board direction')
def _():
    # the scanned boards keep scraps of turquoise paint: turn them into bare greyed wood and let the open gaps go dark
    L=ph('wood_floor_deck'); flatten(L,.5,.8); calib(L,(.205,.150,.105),.95,.7); a=L.alb; Y=lum(a); q=gauss((a[...,2]-a[...,0])/(Y+.01),.8); w=q<np.median(q); c=a[w].mean(0)/Y[w].mean(); t=smooth(float(np.median(q))+.10,float(np.median(q))+.38,q); L.alb=mix(a,np.minimum(Y,Y[w].mean()*1.2)[...,None]*(c*.8+.2),t); g=smooth(.45,.80,gauss((L.rough-np.median(L.rough))/max(float(np.percentile(L.rough,99.5)-np.median(L.rough)),1e-3),1.0)); L.alb=mix(L.alb,np.broadcast_to(np.array([.020,.017,.014],F),a.shape),g*.9); calib(L,.157); return finish(rlev(L,.80,.8),1.0,1)
@mat('turf_synthetic','ground','grass',(.85,.5),desc='five-a-side artificial turf with rubber crumb')
def _():
    L=synth(acg('Grass005',1.6),2.4,seed=1421,rot=True); flatten(L,.2,.9); calib(L,(.062,.125,.034),1.0,.85); n=np.clip(noise(W,1422,.4,300,1000)-1.6,0,1.5); L.alb=mix(L.alb,np.broadcast_to(np.array([.02,.02,.02],F),L.alb.shape),np.clip(n*1.2,0,.8)); w=noise(W,1423,1.6,2,20,ax=1,ay=2.5); L.alb*=np.exp(.05*w)[...,None]; return finish(rlev(L,.62,.5),1.0,.7)
@mat('adobe_librero','wall','dirt',(.45,.95),stoch=False,cells=(40,13),desc='huaca "bookshelf" adobe: small hand-made bricks set upright with open gaps')
def _():
    m=2.4; rng=np.random.default_rng(1431); R=[]; ny=13; h=m/ny
    for j in range(ny):
        w=rng.uniform(.046,.074,40); w*=m/w.sum(); x=np.cumsum(w)-w/2+rng.uniform(0,m)
        for a,b in zip(x,w): R.append([a%m,(j+.5)*h+rng.normal(0,.003),max(b-rng.uniform(.006,.016),.02),h-rng.uniform(.018,.030),rng.normal(0,.035)])
    f=ph('clay_block_wall'); flatten(f,.16,.9); calib(f,(.355,.262,.178),.65,.65); f.bump(.36); mo=mud((.245,.178,.118)); L=masonry(m,np.array(R),f,mo,1433,rad=.007,bevel=.014,depth=.026,edge=.0025,efreq=(.4,.035),tone=.08,hue=.02,tilt=.05,lift=.0045,mdet=1.0,pk=1.8,aa=2.2,ao=1.2); return finish(dust(L,.16,(.42,.335,.24),1434,.5),1.2,1)
@mat('mosaic_trencadis','wall','ceramic',(.95,.05),stoch=False,desc='broken-tile seafront mosaic, sea blues, white, ochre and red shards (original pattern)')
def _():
    m=1.6; rng=np.random.default_rng(1441); P=spaced(34,1441); e,i=cells_true(W,P); e=e*m; n=len(P); C=np.array([(.055,.165,.33),(.13,.33,.46),(.66,.655,.61),(.52,.305,.055),(.40,.055,.040),(.30,.46,.42),(.70,.60,.42)],F); fld=np.sin(P[:,0]*2*math.pi*1+1.2*np.sin(P[:,1]*2*math.pi)+P[:,1]*4*math.pi); base=np.where(fld>.55,2,np.where(fld>.1,1,np.where(fld>-.45,0,np.where(fld>-.75,5,3)))); sw=rng.random(n); base=np.where(sw<.07,4,np.where(sw<.13,6,np.where(sw<.2,2,base))); col=C[base]*np.exp(rng.normal(0,.12,(n,1)))*np.exp(rng.normal(0,.03,(n,3))); g=glaze(.5,.10,m,1443,.00016,.00001,.05); B=g.copy(); B.alb=(col[i]*(lum(g.alb)/.5)[...,None]).astype(F); tx,ty=rng.normal(0,.022,n)[i].astype(F),rng.normal(0,.022,n)[i].astype(F); B.sx+=tx; B.sy+=ty; w=.0023*np.clip(1+.35*noise(W,1444,1.6,8,120),.4,2); sd=(w-e); B.addh((-.0022*smooth(-.003,.0,sd)).astype(F)); M=plain((.42,.40,.36),.92,m,1445,.10,.00012); M.h=M.h-.0026; t=smooth(.0008,-.0008,sd); return finish(dust(blend(M,B,t),.04,(.40,.35,.28),1446,1.0),1.0,1)
@mat('estera_reed','wall','wood',(.55,.8),stoch=False,desc='woven cane matting (estera) of informal fences and roofs')
def _():
    m=1.2; n=12; x=XX*n; y=YY*n; i=np.floor(x).astype(int); j=np.floor(y).astype(int); o=((i//1+j//1)%4)<2; hor=((np.floor(x-j)%4)<2); s=rot90(ph('weathered_brown_planks'),0); flatten(s,.1,.9); calib(s,(.36,.265,.145),.7,.7); st=9; fx=np.where(hor,y,x)*st; q=fx%1-.5; R=np.sqrt(np.clip(1-(q*2.05)**2,0,1)); lid=(np.floor(fx).astype(int)+np.where(hor,1000,0))%(10**6); rng=np.random.default_rng(1451); tn=np.exp(rng.normal(0,.16,5000))[lid%5000]; al=np.where(hor,x,y); run=np.where(hor,(x-j)%4,(y-i-2)%4); arch=np.sin(np.clip(run/2,0,1)*math.pi)**.6; h=R*.0032+arch*.0042; a=np.array([.40,.30,.165],F)*np.ones((W,W,3),F)*(tn*np.exp(.10*np.where(hor,noise(W,1452,1.2,20,900,ax=14,ay=1),noise(W,1453,1.2,20,900,ax=1,ay=14))))[...,None]; a=a*(.35+.65*smooth(.05,.55,R)*(.55+.45*arch))[...,None]; L=Lay(W,m,a.astype(F),gauss(h.astype(F),1.0),.86); aged(L,.05,1454); return finish(dust(L,.14,(.38,.32,.23),1455,.8),1.3,1)
@mat('hedge_leaves','ground','grass',(.85,.6),desc='clipped ficus/myrtle hedge face, small glossy leaves')
def _():
    m=1.2; B=plain((.020,.026,.010),.9,m,1461,.3); B.h[:]=-.06; sp=sprites('LeafSet022',.40)+sprites('LeafSet024',.55); g=[((.040,.088,.020),.30),((.058,.118,.028),.34),((.085,.150,.036),.20),((.100,.150,.042),.07),((.026,.058,.016),.06)]
    L,_=scatter(B,sp,8200,(.022,.040),1463,.7,rise=.03,cols=[((.015,.033,.009),.45),((.024,.050,.013),.35),((.036,.070,.018),.20)],shade=.40,rough=.66,nk=.55); L,_=scatter(L,sp,6600,(.020,.040),1464,.55,rise=.05,zbase=lambda k,r:.03+.045*k/6600,cols=g,shade=.42,rough=.54,nk=.65,tone=.15); L.sx*=.65; L.sy*=.65; return finish(G.openshade(L,.016),1.1,1)
@mat('glass_block','wall','glass',(1.,0.),stoch=False,cells=(6,6),desc='19 cm glass blocks in white cement, wavy faces')
def _():
    # day side: a dark green-grey pane with a pressed rim, soft waves that bend the reflections; hardly any colour of its own
    m=1.2; g=plain((.200,.240,.228),.06,m,1471,.02); wv=noise(W,1472,2.4,m/.16,m/.045); g.addh(wv*.00042); lens=wv-gauss(wv,.02*W/m); g.alb=(g.alb*np.exp(.11*np.clip(lens/lens.std(),-1.5,2.5))[...,None]).astype(F);   # the waves gather and spread the light that comes back through the block
    L,U,B,t=masonry(m,bond(m,6,6,.010,0,0,1473,0,0),g,plain((.56,.55,.52),.85,m,1474,.08,.0001),1475,rad=.007,bevel=.006,depth=.004,edge=0,tone=.07,hue=.012,tilt=.005,lift=.0003,rvar=.01,ret=True); q=np.maximum(np.abs(U.lx),np.abs(U.ly)); step=smooth(.076,.081,q); L.addh((step*t*.0012).astype(F)); L.alb*=(1-.45*t*smooth(.079,.088,q)+.28*t*smooth(.075,.0,q))[...,None]; return L
@mat('plywood','wall','wood',(.65,.7),stoch=False,cells=(1,1),desc='construction plywood sheet 2.44 m, cup marks, grain along v')
def _():
    m=2.44; s=synth(ph('oak_veneer_01'),m,seed=1481); flatten(s,.4,.85); calib(s,(.40,.280,.165),.42,.65); d=np.minimum(edges1(m,2,1482,.0002,1),edges1(m,1,1483,.0002,0)); s.addh(-.006*smooth(.0035,.0018,d)); s.alb*=(1-.7*smooth(.0035,.0015,d))[...,None]; aged(s,.05,1484); return rlev(s,.82,.7)
@mat('awning_canvas','wall','fabric',(.6,.8),tint=1,desc='woven acrylic awning and umbrella cloth, sun-faded, dusty')
def _(): L=relay(ph('rough_linen'),W,m=.8,reps=3); flatten(L,.15,.85); neutral(L); calib(L,.52,.6); L.bump(.8); return finish(rlev(aged(L,.03,1491),.90,.4),.8,.8)
@mat('cardboard','interior','plastic',(.5,.9),desc='brown corrugated carton')
def _(): m=.8; L=plain((.36,.235,.125),.88,m,1501,.03,.00001); f=noise(W,1502,.8,100,900,ax=3,ay=1); L.alb*=np.exp(.05*f)[...,None]; L.addh((np.cos(2*math.pi*XX*120)*.00006).astype(F)); return L
EXTRAS=['pool_tile','wood_deck','turf_synthetic','adobe_librero','mosaic_trencadis','estera_reed','hedge_leaves','glass_block','plywood','awning_canvas','cardboard']
