"""Decals part B: graffiti (own alphabet, own drawings) and posters (own layouts, invented names; OFL fonts only rasterised)."""
from dkit import *
from fonts import font
from PIL import Image, ImageDraw, ImageFont, ImageFilter
K=lambda h: hexl(h)
# ---------------------------------------------------------------- graffiti
def paintlay(c,al,a,seed,rough=.62,fade=.12,keep=.96):
    """spray paint on a wall: slightly eaten by the wall texture, sun-chalked, a few flakes gone"""
    w,q=worn(c,seed,keep,.12); n=c.n(seed+1,1.8,.8,.03); al=al*np.exp(.05*n)[...,None]; g=lum(al)[...,None]; al=mix(al,g*1.05+.02,np.clip(fade+.06*n,0,.4)); return D(c,np.clip(al,.006,.9),np.clip(a*w,0,1)*.97,a*.00012,rough)
def bubble(c,text,x,y,h,R,wd=.70,gap=.06,fill=('#E9F3EC','#2FA7A0'),line='#0B0B0D',lt=.022,block=None,bdir=(.10,.12),halo=None,ht=.05,seed=1,jit=.05,arc=0.,slant=.10,hl='#FFFFFF',stars=0,dr=10,rot=0.):
    """throw-up letters: fat discs run along the letter skeleton, overlapped one by one, outlined, blocked and highlighted"""
    glyphs=[]; cx=x
    for i,ch in enumerate(text): L,e=layout(ch,cx,y-arc*math.sin(math.pi*(i+.5)/len(text))*h,h,wd,gap,slant,seed+i,jit,rot); glyphs.append(L); cx=e+gap*h
    n=c.n(seed+90,2.2,.14,.02)*R*.035; ds=[c.lines(L)+n if L else np.full((N,N),9.,F) for L in glyphs]; al=np.zeros((N,N,3),F); a=np.zeros((N,N),F); aa=1.3*c.px
    def put(col,m):
        nonlocal al,a
        col=np.asarray(col,F); o=m+a*(1-m); al=(col*m[...,None]+al*(a*(1-m))[...,None])/np.maximum(o,1e-4)[...,None]; a=o
    allL=[p for L in glyphs for p in L]
    if halo: d=np.minimum.reduce(ds); put(K(halo),spray(c,d,R+lt+ht,seed+70,.22,.7))
    if block:
        sh=np.full((N,N),9.,F); d=np.minimum.reduce(ds)
        for t in np.linspace(0,1,18): M=np.float32([[1,0,bdir[0]*t/c.px],[0,1,bdir[1]*t/c.py]]); sh=np.minimum(sh,cv2.warpAffine(d,M,(N,N),borderValue=9.))
        put(K(line),smooth(R+lt+aa,R+lt-aa,sh)); put(K(block)*np.exp(.10*c.n(seed+71,1.6,.3,.02))[...,None],smooth(R+aa,R-aa,sh))
    f0,f1=K(fill[0]),K(fill[1])
    for i,d in enumerate(ds):
        put(K(line),smooth(R+lt+aa,R+lt-aa,d)); t=np.clip((c.y-y)/h+.16*c.n(seed+72,2.,.5,.05),0,1); g=mix(np.broadcast_to(f0,al.shape),np.broadcast_to(f1,al.shape),smooth(.15,.85,t)); g=g*np.exp(.07*c.n(seed+73,1.2,.08,.006))[...,None]; put(g,smooth(R+aa,R-aa,d))
        gx,gy=c.grad(c.blur(d,.012)); side=smooth(.35,.85,-(gx*-.62+gy*-.78)); hlm=smooth(.10*R+aa,.10*R-aa,np.abs(d-.62*R))*(-(gx*.62+gy*.78)>.55)*(c.n(seed+74+i,2.,.4,.05)>-.6); put(K(hl),c.blur(hlm.astype(F),.003)*.95)
    if stars:
        rng=np.random.default_rng(seed+60)
        for _ in range(stars): sx,sy=x+rng.random()*(cx-x),y+rng.uniform(-.05,.5)*h; r=rng.uniform(.03,.07); s=c.lines([np.array([[sx-r,sy],[sx+r,sy]]),np.array([[sx,sy-r*1.4],[sx,sy+r*1.4]])]); rr=np.hypot(c.x-sx,c.y-sy); put(K('#FFFFFF'),smooth(.010,.004,s+rr*.10))
    if dr: dm=drips(c,allL,R*.55,dr,seed+80,(.05,.32),.11); put(K(line),np.clip(dm*(c.y>y+h*.45),0,1)*.92)
    return al,a
@dec('graffiti_a',(3.4,1.8),'alpha','wall',kind='graffiti',rot='none',desc='throw-up GARUA, sea-green fade, black line, coral block')
def _(): c=C(3.4,1.8); al,a=bubble(c,'GARÚA',.36,.58,.80,.122,.555,.125,('#F4F1DE','#1E9A96'),'#0C0B0E',.026,'#E4572E',(.09,.11),'#F6C94A',.05,3,.05,.10,.10,stars=5); return paintlay(c,al,a*c.edge(.05,601),602)
@dec('graffiti_b',(2.0,1.2),'alpha','wall',kind='graffiti',rot='none',desc='cluster of marker and spray tags (MILKA with ears, TEO, B-19, wave)')
def _():
    c=C(2.0,1.2); al=np.zeros((N,N,3),F); a=np.zeros((N,N),F); 
    def put(col,m):
        nonlocal al,a
        o=m+a*(1-m); al=(K(col)*m[...,None]+al*(a*(1-m))[...,None])/np.maximum(o,1e-4)[...,None]; a=o
    def tag(t,x,y,h,col,r,seed,sl=.28,w=.55,g=.10,rot=-.06,und=True,d=4):
        L,e=layout(t,x,y,h,w,g,sl,seed,.09,rot); 
        if und: s=np.linspace(0,1,40); L.append(np.stack([x-.04+(e-x+.12)*s,y+h*1.22+.05*np.sin(s*7)*h-.10*h*s],1))
        put(col,spray(c,c.lines(L),r,seed,.25,.5)); dm=drips(c,L,r,d,seed+3,(.05,.28),.42); put(col,dm*.9); return e
    tag('TEO',1.36,.16,.26,'#7A1F6B',.012,611); tag('B-19',.10,.14,.17,'#C7C9CC',.009,612,.1,.6,.2,0,False,1); tag('MILKA',.36,.52,.36,'#0E0E12',.017,613)
    e=[np.array([[.46,.44],[.50,.30],[.57,.42]]),np.array([[.63,.41],[.70,.28],[.73,.42]])]; put('#0E0E12',spray(c,c.lines(e),.014,614,.25,.5)); w=[np.array([[1.50,.80],[1.86,.74]]),np.array([[1.50,.86],[1.88,.86]]),np.array([[1.50,.92],[1.85,.99]])]; put('#0E0E12',spray(c,c.lines(w),.008,615,.3,.4)); t=np.linspace(0,1,60); put('#1D5C8C',spray(c,c.lines([np.stack([.12+t*.55,1.06+.045*np.sin(t*18)],1),np.stack([.16+t*.50,1.12+.035*np.sin(t*18+.6)],1)]),.010,616,.3,.5)); return paintlay(c,al,a,618,.5,.06)
def slogan(c,rows,col,r,seed,h,x0=.08,y0=.10,lead=1.42,w=.58,g=.17,dr=16,jit=.055,sl=.04):
    a=np.zeros((N,N),F); y=y0
    for i,t in enumerate(rows): L,e=layout(t,x0+(.05*i),y,h,w,g,sl,seed+i,jit,-.012); a=np.maximum(a,spray(c,c.lines(L),r,seed+10*i,.24,.6)); a=np.maximum(a,drips(c,L,r,dr,seed+5+i,(.05,.42),.34)*.95); y+=h*lead
    n=c.n(seed+40,1.6,.3,.02); return np.ones((N,N,3),F)*K(col)*np.exp(.10*n)[...,None],a
@dec('graffiti_c',(3.8,1.2),'alpha','wall',kind='graffiti',rot='none',desc='protest slogan EL ACANTILADO / NO SE VENDE, red spray with drips')
def _(): c=C(3.8,1.2); al,a=slogan(c,['EL ACANTILADO','NO SE VENDE'],'#B3201A',.026,621,.36,.10,.12,1.36,.54,.18); return paintlay(c,al,a*c.edge(.03,622),623)
@dec('graffiti_d',(3.0,1.1),'alpha','wall',kind='graffiti',rot='none',desc='BETO / DONDE ESTAS? in blue, story graffiti')
def _(): c=C(3.0,1.1); al,a=slogan(c,['BETO','¿DÓNDE ESTÁS?'],'#1B3F8F',.021,631,.32,.12,.12,1.42,.49,.17); return paintlay(c,al,a*c.edge(.03,632),633)
@dec('graffiti_e',(4.2,2.1),'alpha','wall',kind='graffiti',rot='none',desc='piece SALITRE: orange to violet, blocked, arrows and cloud')
def _():
    c=C(4.2,2.1); cl=np.minimum.reduce([np.hypot((c.x-x)/r,(c.y-y)/r)-1 for x,y,r in((.5,1.25,.42),(1.1,.95,.50),(1.8,1.15,.60),(2.5,.92,.56),(3.2,1.15,.55),(3.75,1.3,.36),(2.1,1.45,.5),(1.2,1.5,.42),(3.0,1.5,.42))]); m=smooth(.03,-.03,cl+.02*c.n(641,1.4,.2,.01)); al0=np.ones((N,N,3),F)*K('#BFE3EA')*np.exp(.10*c.n(642,1.8,.5,.02))[...,None]; ol=smooth(.045,.015,np.abs(cl))*.9; al0=over(al0,K('#2C6E8F'),ol); m=np.maximum(m,ol); al,a=bubble(c,'SALITRE',.36,.62,.86,.105,.52,.13,('#FFD35A','#D8324A'),'#17101F',.024,'#6B2FA0',(.12,.12),None,.05,43,.09,.10,.16,stars=7,dr=12)
    ar=[np.array([[3.68,.70],[3.92,.46]]),np.array([[3.80,.42],[3.96,.42],[3.96,.58]])]; d=c.lines(ar); o=smooth(.062,.050,d); al=al*(a*(1-o))[...,None]+K('#17101F')*o[...,None]; a2=o+a*(1-o); al/=np.maximum(a2,1e-4)[...,None]; i=smooth(.036,.028,d); al=over(al,K('#FFD35A'),i); a=a2; o=a+m*(1-a); al=(al*a[...,None]+al0*(m*(1-a))[...,None])/np.maximum(o,1e-4)[...,None]; return paintlay(c,al,o*c.edge(.03,644),645)
@dec('graffiti_f',(1.0,1.2),'alpha','wall',kind='graffiti',rot='none',desc='two-layer stencil of a sitting cat over an aji-yellow disc, MILKA')
def _():
    c=C(1.,1.2); r=np.hypot(c.x-.5,c.y-.52); disc=spray(c,np.clip(r-.30,0,None),.075,651,.35,.8); al=np.ones((N,N,3),F)*K('#E8A20C')*np.exp(.08*c.n(652,1.6,.2,.01))[...,None]; P=cat([(.50,.30),(.44,.31),(.405,.22),(.385,.33),(.36,.40),(.385,.47),(.36,.56),(.325,.68),(.32,.80),(.36,.86),(.50,.87),(.60,.865),(.72,.85),(.78,.76),(.74,.66),(.70,.70),(.72,.76),(.66,.79),(.665,.68),(.635,.56),(.61,.47),(.64,.40),(.615,.33),(.595,.22),(.56,.31),(.50,.30)],10); b=c.poly([P]); w=[cat([(.43,.52),(.47,.60),(.46,.72),(.50,.80),(.54,.72),(.53,.60),(.57,.52),(.50,.55),(.43,.52)],8),cat([(.44,.37),(.465,.355),(.485,.375),(.462,.392),(.44,.37)],6),cat([(.515,.375),(.535,.355),(.56,.37),(.538,.392),(.515,.375)],6),[(.487,.415),(.513,.415),(.50,.432)]]; wh=c.poly(w); wk=[np.array([[.47,.43],[.36,.415]]),np.array([[.47,.44],[.365,.455]]),np.array([[.53,.43],[.64,.415]]),np.array([[.53,.44],[.635,.455]])]; wh=np.maximum(wh,smooth(.0032,.0016,c.lines(wk))); pu=c.poly([[(.460,.356),(.468,.356),(.468,.392),(.460,.392)],[(.532,.356),(.540,.356),(.540,.392),(.532,.392)]]); rag=smooth(.25,.65,b+.10*c.n(653,1.2,.02,.003)); al=over(al,K('#15141A'),rag*.97); al=over(al,K('#DDE0DF'),wh*rag*.92); al=over(al,K('#15141A'),pu*wh); L,e=layout('MILKA',.20,.985,.115,.62,.30); s=smooth(.0125,.0095,c.lines([p for p in L])); br=1-c.poly([[(x,.95),(x+.010,.95),(x+.010,1.13),(x,1.13)] for x in(.268,.375,.47,.565,.70)])*.9; s=s*br; ov=spray(c,np.clip(np.maximum(np.abs(c.x-.5)-.33,np.abs(c.y-1.04)-.06),0,None),.02,655,.5,.9)*.10; al=over(al,K('#15141A'),np.clip(np.maximum(s,0),0,1)); a=np.maximum.reduce([disc*.97,rag,s*.96,ov]); al=np.where((np.maximum(disc,rag)<.05)[...,None],np.broadcast_to(K('#15141A'),al.shape),al); return paintlay(c,al,a,657)
@dec('graffiti_g',(2.0,2.0),'alpha','wall',kind='graffiti',rot='none',desc='character: pelican in a knitted chullo hat, spray lines and flat fills (original)')
def _():
    c=C(2.,2.); al=np.zeros((N,N,3),F); a=np.zeros((N,N),F); lines=[]
    def put(col,m):
        nonlocal al,a
        o=m+a*(1-m); al=(K(col)*np.exp(.07*nz)[...,None]*m[...,None]+al*(a*(1-m))[...,None])/np.maximum(o,1e-4)[...,None]; a=o
    nz=c.n(661,1.6,.25,.01); sh=lambda P,n=10: cat(P,n)
    def shape(col,P,ln=True): Q=sh(P); d=c.lines([Q]); m=np.maximum(c.poly([Q]),smooth(.012,.004,d)); put(col,m); lines.append(Q)
    shape('#8FA9B8',[(.62,1.86),(.50,1.55),(.56,1.22),(.78,1.02),(.98,1.04),(1.08,1.24),(1.10,1.55),(1.02,1.88),(.82,1.94),(.62,1.86)]); shape('#6F8B9C',[(.60,1.76),(.48,1.50),(.58,1.26),(.74,1.20),(.80,1.42),(.76,1.66),(.60,1.76)]); shape('#F3F0E6',[(.80,1.12),(.72,.92),(.74,.70),(.90,.58),(1.08,.62),(1.16,.80),(1.12,.98),(1.02,1.16),(.90,1.20),(.80,1.12)]); shape('#F0A53A',[(1.10,.74),(1.36,.80),(1.62,.93),(1.80,1.10),(1.76,1.16),(1.52,1.08),(1.28,1.00),(1.08,.92),(1.10,.74)]); shape('#E2703A',[(1.08,.92),(1.28,1.00),(1.52,1.08),(1.72,1.16),(1.56,1.30),(1.32,1.32),(1.12,1.18),(1.08,.92)])
    shape('#C22F3B',[(.70,.72),(.72,.46),(.86,.26),(.98,.22),(1.10,.32),(1.18,.52),(1.18,.70),(1.02,.62),(.88,.62),(.76,.70),(.72,.98),(.66,1.00),(.70,.72)]); band=[np.stack([np.linspace(.74,1.17,15),.56+.02*np.where(np.arange(15)%2,1,-1)-.10*np.sin(np.linspace(0,math.pi,15))*.35],1)]; put('#F4D35E',smooth(.016,.010,c.lines(band))); put('#F4D35E',smooth(.058,.050,np.hypot(c.x-.97,c.y-.20))); lines.append(np.stack([.97+.055*np.cos(np.linspace(0,6.283,24)),.20+.055*np.sin(np.linspace(0,6.283,24))],1)); put('#FFFFFF',smooth(.062,.056,np.hypot(c.x-1.02,c.y-.76))); lines.append(np.stack([1.02+.06*np.cos(np.linspace(0,6.283,24)),.76+.06*np.sin(np.linspace(0,6.283,24))],1)); put('#111014',smooth(.028,.022,np.hypot(c.x-1.036,c.y-.765))); lines.append(np.array([[.95,.68],[1.09,.70]])); d=c.lines(lines); put('#111014',np.clip(spray(c,d,.0165,663,.22,.45),0,1)); dm=drips(c,[lines[0],lines[4]],.02,7,664,(.05,.3),.30); put('#111014',dm*.9); tg,_e=layout('DON PELI',.18,.16,.0,.6,.2) if False else ([],0); L,e=layout('NEBLINA',1.24,1.62,.15,.52,.16,.2,665,.06); put('#111014',spray(c,c.lines(L),.0095,666,.25,.5)); return paintlay(c,al,a,667)
@dec('graffiti_h',(3.4,2.2),'alpha','wall',kind='graffiti',rot='none',desc='mural fragment: striped sun, cliff bands and scalloped waves in flat brush paint (original)')
def _():
    c=C(3.4,2.2); w=.006*c.n(671,1.5,.2,.02); y=c.y+w; x=c.x+np.roll(w,200,1); al=np.ones((N,N,3),F)*K('#F2C99A'); P=lambda col,m: over(al,K(col),np.clip(m,0,1)); aa=1.5*c.px
    r=np.hypot(x-2.35,y-.86); al=P('#E9663C',smooth(.62+aa,.62-aa,r)*(((np.floor((y-.24)/.105)%2)<1)|(y<.80))); al=P('#F2A900',smooth(.40+aa,.40-aa,r)*(y<.80)); 
    for k,(cf,yo) in enumerate((('#7C3B4B',.92),('#B85B4A',1.08),('#E39A5B',1.22))): yy=yo+.42*np.clip((x-1.75)/1.9,0,1)**1.2*np.sin(np.clip((x-.0)/3.4,0,1)*2.6)+.05*np.sin(x*3.1+k); t=yo-.55*smooth(2.0,.15,x)+.05*np.sin(x*5+k*2); al=P(cf,smooth(-aa,aa,y-t))
    for j in range(7):
        yb=1.40+j*.115; per=.34; ph_=(j%2)*.5; u=((x/per+ph_)%1-.5)*per; d=np.hypot(u,(y-yb-.10))-.170; cols=['#0F4C5C','#1F7A8C','#2FA7A0','#0F4C5C','#1F7A8C','#2FA7A0','#0F4C5C']; m=smooth(aa,-aa,d)*(y<yb+.12)+smooth(-aa,aa,y-yb-.115); al=P(cols[j],m); al=P('#F6EFD9',smooth(.010+aa,.010-aa,np.abs(d+.035))*(y<yb+.10)*smooth(-.02,.0,yb+.10-y)); al=P('#F6EFD9',smooth(.006+aa,.006-aa,np.abs(d+.085))*(y<yb+.10))
    br=c.n(675,1.2,.6,.006,5,1); al=al*np.exp(.05*br)[...,None]; a=smooth(.0,.05,np.minimum.reduce([c.x-.09,3.31-c.x,c.y-.09,2.11-c.y])+.030*np.clip(c.n(676,1.6,.5,.02),-2.4,2.4)); return paintlay(c,al,a,677,.78,.14,.90)
# ---------------------------------------------------------------- posters: drawn at true aspect, then squeezed into the square texture
PW,PH=1448,2048
def F_(n,s,wg=None):
    f=ImageFont.truetype(font(n),int(s))
    if wg:
        try: f.set_variation_by_axes([wg])
        except Exception: pass
    return f
def fitf(n,t,w,mx,wg=None):
    lo,hi=8,mx
    while lo<hi:
        m=(lo+hi+1)//2
        if F_(n,m,wg).getlength(t)<=w: lo=m
        else: hi=m-1
    return F_(n,lo,wg)
class Post:
    def __init__(s,bg='#EDE8DA'): s.im=Image.new('RGB',(PW,PH),bg); s.d=ImageDraw.Draw(s.im)
    def t(s,txt,y,font_,w=1300,mx=900,fill='#111111',x=PW//2,anchor='mt',stroke=0,sf=None,wg=None,shadow=None,sh=(10,10)):
        f=fitf(font_,txt,w,mx,wg)
        if shadow: s.d.text((x+sh[0],y+sh[1]),txt,font=f,fill=shadow,anchor=anchor,stroke_width=stroke,stroke_fill=shadow)
        s.d.text((x,y),txt,font=f,fill=fill,anchor=anchor,stroke_width=stroke,stroke_fill=sf); b=s.d.textbbox((x,y),txt,font=f,anchor=anchor,stroke_width=stroke); return b[3]
    def arr(s): return s2l(np.asarray(s.im).astype(F)/255)
def paperdec(im,seed,size=(.42,.594),holes=None,tear=.5,age=.35,glue=True,col=(.44,.37,.26),strips=None):
    """printed sheet -> wheat-pasted poster: wrinkles, folds, torn corners, sun-bleach, dirt; alpha follows the paper edge"""
    # the sheet ends m inside the texture; the drawing is fitted into it with a small printer's margin, its border colours run on to the torn edge
    c=C(*size); rng=np.random.default_rng(seed); m=.012; mg=m+.0045; iw,ih=int(round((1-2*mg/c.w)*N)),int(round((1-2*mg/c.h)*N)); lx,ly=(N-iw)//2,(N-ih)//2; img=cv2.copyMakeBorder(cv2.resize(im,(iw,ih),interpolation=cv2.INTER_AREA),ly,N-ih-ly,lx,N-iw-lx,cv2.BORDER_REPLICATE).astype(F); art=((np.arange(N)+.5-lx)/iw,(np.arange(N)+.5-ly)/ih)
    e=np.minimum.reduce([c.x-m,c.w-m-c.x,c.y-m,c.h-m-c.y]); rag=smooth(.35,1.5,c.n(seed+41,1.6,.30,.04)); e=e+(.00022+.0024*rag)*c.n(seed,1.4,.08,.002)-.0012*rag; sd=e   # a machine-cut sheet: straight edges, frayed only in places
    for k in range(int(1+tear*4)):
        s=rng.integers(4); u=rng.random(); px,py=((0,u*c.h),(c.w,u*c.h),(u*c.w,0),(u*c.w,c.h))[s]
        if rng.random()<.5: px=0 if px<c.w/2 else c.w; py=0 if py<c.h/2 else c.h
        R=rng.uniform(.010,.050)*(.45+tear); sd=np.minimum(sd,np.hypot((c.x-px)*rng.uniform(.7,1.4),c.y-py)-R+.006*c.n(seed+20+k,1.5,.05,.002))
    torn=np.clip(rag+smooth(0,.004,e-sd),0,1)
    if strips is not None: sd=np.minimum(sd,strips(c,rng,*np.meshgrid(*[q.astype(F) for q in art]),iw/N))
    a=smooth(-.0006,.0006,sd); core=smooth(.0055,.0015,sd)*(c.n(seed+30,1.6,.06,.004)>-.2)*(.12+.88*torn); wr=c.n(seed+1,3.1,.30,.016,.45,1.5); cr=1-np.abs(c.n(seed+2,2.6,.35,.020,.6,1.3)); cr=np.clip(cr,0,1)**9*smooth(-.3,.8,c.n(seed+12,2.2,.3,.03)); fold=np.maximum(np.exp(-(np.abs(c.y-c.h/2+.0006*c.n(seed+3,1.5,.1,.004))/.0012)),np.exp(-(np.abs(c.x-c.w/2+.0006*c.n(seed+4,1.5,.1,.004))/.0012))) if rng.random()<.6 else np.zeros((N,N),F); h=wr*.00042+cr*.00042+fold*.0004+.0003*a; al=img*np.exp(.045*c.n(seed+5,1.6,.2,.008)-.10*cr-.16*fold)[...,None]; g=lum(al)[...,None]; f=np.clip(age+.15*c.n(seed+6,2.,.5,.05),0,.85); al=mix(al,(g*.55+.30)*np.array([1.05,1.0,.86],F),f*.55); al=over(al,(.66,.63,.55),np.clip(core*.85+fold*.25,0,1)); dt=np.clip(c.n(seed+7,1.8,.35,.006,1,2.5)-.6,0,2)*.18*(.6+age); al=over(al,(.22,.18,.13),np.clip(dt,0,.5)); wet=np.clip(c.n(seed+8,2.,.4,.02)-1.2,0,1)*.4; al=al*(1-wet)[...,None]; return D(c,np.clip(al,.01,.85),a*.985,h,np.clip(.72-.18*np.clip(wr,-1,1)*glue+.05*c.n(seed+9,1.5,.1,.01),.3,1))
@dec('poster_a',(.42,.594),'alpha','wall',kind='poster',rot='none',desc='fluorescent chicha gig poster: GRAN TONAZO, Yeny Relampago y su Orquesta Neon')
def _():
    p=Post('#0A0710'); d=p.d; cx,cy=PW//2,900; 
    for k in range(48):
        a0=k*2*math.pi/48; a1=a0+math.pi/48*1.02; d.polygon([(cx,cy),(cx+2200*math.cos(a0),cy+2200*math.sin(a0)),(cx+2200*math.cos(a1),cy+2200*math.sin(a1))],fill=['#3A0B52','#0E3D5E','#5A0E2B'][k%3])
    d.ellipse((cx-560,cy-560,cx+560,cy+560),fill='#0A0710'); y=p.t('¡GRAN TONAZO!',70,'Bungee',1320,300,'#FFF200',stroke=14,sf='#FF1493',shadow='#00E5A8',sh=(16,16)); y=p.t('DE FIN DE AÑO',y+34,'BebasNeue',900,170,'#39FF14'); y=p.t('YENY',y+60,'Shrikhand',900,360,'#FF3CAC',stroke=12,sf='#FFF200',shadow='#1F51FF',sh=(18,18)); y=p.t('RELÁMPAGO',y+30,'Shrikhand',1340,400,'#FF6B00',stroke=12,sf='#FFF200',shadow='#1F51FF',sh=(18,18)); y=p.t('Y SU ORQUESTA NEÓN',y+50,'Bungee',1200,130,'#00F0FF'); bolt=[(1130,300),(1000,560),(1100,560),(1010,800),(1270,480),(1150,480),(1240,300)]; d.polygon([(x-930,y_+20) for x,y_ in bolt],fill='#FFF200',outline='#FF1493',width=8); d.polygon([(x+110,y_+20) for x,y_ in bolt],fill='#FFF200',outline='#FF1493',width=8); d.rectangle((0,1430,PW,1660),fill='#FF1493'); p.t('SÁBADO 27',1462,'Anton',1300,190,'#FFF200',stroke=6,sf='#0A0710'); p.t('LOCAL EL MUELLE ROJO',1690,'Bungee',1300,110,'#39FF14'); p.t('PRESENTA: LA COMBI SÓNICA 94.5',1828,'BebasNeue',1200,100,'#FFFFFF'); p.t('ENTRADA S/ 15   ·   CERVEZA GARZA',1930,'BebasNeue',1100,84,'#FFF200'); return paperdec(p.arr(),701,tear=.5,age=.25)
def halftone(img,cell=9,ang=.4,lo=.02,hi=.80):
    """photocopy dots from a 0..1 luminance image (H,W)"""
    h,w=img.shape; yy,xx=np.mgrid[0:h,0:w].astype(F); u=(xx*math.cos(ang)+yy*math.sin(ang))/cell; v=(-xx*math.sin(ang)+yy*math.cos(ang))/cell; t=(np.cos(2*math.pi*u)+np.cos(2*math.pi*v))/4+.5; return mix(np.full_like(img,lo),np.full_like(img,hi),smooth(-.10,.10,img*1.02-t*.96+.0))
def catface(w,h):
    """grey-and-white cat portrait, own drawing, as a soft grey image 0..1"""
    s=2; im=Image.new('L',(w*s,h*s),200); d=ImageDraw.Draw(im); W_,H_=w*s,h*s; X=lambda x:int(x*W_); Y=lambda y:int(y*H_); pg=lambda P,f: d.polygon([(X(x),Y(y)) for x,y in cat(P,12)],fill=f); el=lambda x,y,rx,ry,f: d.ellipse((X(x-rx),Y(y-ry),X(x+rx),Y(y+ry)),fill=f)
    pg([(.24,1.02),(.27,.80),(.36,.68),(.5,.66),(.64,.68),(.73,.80),(.77,1.02),(.24,1.02)],110); pg([(.38,1.02),(.40,.80),(.5,.72),(.60,.80),(.62,1.02),(.38,1.02)],240); pg([(.22,.46),(.20,.10),(.40,.26),(.60,.26),(.80,.10),(.78,.46),(.74,.62),(.60,.76),(.5,.78),(.40,.76),(.26,.62),(.22,.46)],112); pg([(.245,.32),(.235,.165),(.345,.262),(.245,.32)],165); pg([(.755,.32),(.765,.165),(.655,.262),(.755,.32)],165); pg([(.5,.30),(.455,.44),(.36,.55),(.35,.66),(.44,.755),(.5,.77),(.56,.755),(.65,.66),(.64,.55),(.545,.44),(.5,.30)],246)
    for x in(.40,.45,.5,.55,.60): d.line((X(x),Y(.25),X(.5+(x-.5)*.6),Y(.36)),fill=60,width=int(.010*W_))
    for sx in(-1,1): el(.5+sx*.135,.47,.066,.052,30); el(.5+sx*.135,.47,.057,.044,205); el(.5+sx*.135,.47,.016,.040,8); el(.5+sx*.135-.018,.455,.010,.009,255); d.line((X(.5+sx*.02),Y(.64),X(.5+sx*.075),Y(.655)),fill=70,width=int(.007*W_)); [d.line((X(.5+sx*.07),Y(.60+.018*k),X(.5+sx*.36),Y(.575+.035*k)),fill=235 if k==1 else 225,width=max(2,int(.0035*W_))) for k in range(3)]; [d.line((X(.5+sx*(.20+.02*k)),Y(.55+.03*k),X(.5+sx*(.265+.005*k)),Y(.52+.04*k)),fill=58,width=int(.010*W_)) for k in range(3)]
    d.polygon([(X(.472),Y(.575)),(X(.528),Y(.575)),(X(.5),Y(.607))],fill=80); d.line((X(.5),Y(.605),X(.5),Y(.64)),fill=70,width=int(.007*W_)); im=im.filter(ImageFilter.GaussianBlur(2.4*s)); a=np.asarray(im.resize((w,h),Image.LANCZOS)).astype(F)/255; r=np.random.default_rng(5).standard_normal((h,w)).astype(F); f=cv2.GaussianBlur(r,(0,0),sigmaX=1.1,sigmaY=5); f/=f.std(); return np.clip(a+.055*f,0,1)
@dec('poster_b',(.297,.42),'alpha','wall',kind='poster',rot='none',desc='photocopied lost-cat notice: MILKA, grey and white, Parque Kennedy')
def _():
    p=Post('#E9E7DF'); y=p.t('SE BUSCA',70,'Anton',1280,330,'#0E0E10'); w,h=1120,900; g=halftone(catface(w,h),8); a=np.asarray(p.im).copy(); a[y+40:y+40+h,(PW-w)//2:(PW-w)//2+w]=(l2s(g)*255).astype(np.uint8)[...,None]; p.im=Image.fromarray(a); p.d=ImageDraw.Draw(p.im); p.d.rectangle(((PW-w)//2,y+40,(PW+w)//2,y+40+h),outline='#0E0E10',width=6); y=y+h+80; y=p.t('MILKA',y,'Anton',900,290,'#0E0E10'); y=p.t('GRIS CON BLANCO · MUY SOCIABLE',y+34,'SpecialElite',1220,90,'#161616'); y=p.t('RONDA EL PARQUE KENNEDY',y+20,'SpecialElite',1220,90,'#161616'); p.t('RECOMPENSA: UN CAFÉ · 000 111 222',y+34,'BebasNeue',1260,120,'#0E0E10'); return paperdec(p.arr(),711,(.297,.42),tear=.35,age=.45)
@dec('poster_c',(.297,.42),'alpha','wall',kind='poster',rot='none',desc='SE ALQUILA DEPARTAMENTO with tear-off phone strips, some gone')
def _():
    p=Post('#F0D84E'); y=p.t('SE ALQUILA',90,'PermanentMarker',1240,330,'#131217'); y=p.t('DEPARTAMENTO',y+36,'PermanentMarker',1280,260,'#131217'); p.d.line((120,y+40,1330,y+28),fill='#B3201A',width=16)
    for i,t in enumerate(('2 DORMITORIOS · 3er PISO','VISTA AL MAR (SI NO HAY NEBLINA)','INCLUYE AGUA Y MANTENIMIENTO','SE ACEPTAN GATOS','TRATO DIRECTO, SIN CORREDORES')): y=p.t(t,y+(80 if i==0 else 32),'PermanentMarker',1240,104,'#1B2F6B' if i!=3 else '#B3201A')
    y=p.t('000 222 333',y+60,'PermanentMarker',1180,250,'#131217'); p.t('SRA. NÉLIDA · SOLO MAÑANAS',y+30,'PermanentMarker',1000,96,'#1B2F6B')
    n=9; w=PW/n; y0=1620
    for k in range(n):
        if k: p.d.line((k*w,y0,k*w,PH),fill='#8C7A2A',width=3)
        s=Image.new('RGBA',(PH-y0,int(w)),(0,0,0,0)); ds=ImageDraw.Draw(s); ds.text(((PH-y0)//2,int(w/2)-26),'DEPA MALECÓN',font=F_('CourierPrime',46),fill='#131217',anchor='mm'); ds.text(((PH-y0)//2,int(w/2)+30),'000 222 333',font=F_('CourierPrime',58),fill='#131217',anchor='mm'); s=s.rotate(90,expand=True); p.im.paste(s,(int(k*w),y0),s)
    def strips(c,rng,ax,ay,kx):
        sw=c.w*kx/n; k=np.floor(ax*n).astype(int).clip(0,n-1); u=np.abs((ax*n)%1-.5)*sw; below=(ay-y0/PH)*c.h; gone=np.array([0,1,0,0,1,1,0,0,1],bool)[k]; j=rng.normal(0,.004,n)[k]; s=np.where((below>0)&(ax>0)&(ax<1),sw/2-u-.0008,9.); s=np.where(gone,np.minimum(s,.004+j+.002*c.n(728,1.5,.03,.002)-below),s); return s.astype(F)
    return paperdec(p.arr(),721,(.297,.42),tear=.15,age=.4,strips=strips)
@dec('poster_d',(.42,.594),'alpha','wall',kind='poster',rot='none',desc='tandem paragliding advert of Teo Zarate: canopy over the cliffs at dusk')
def _():
    p=Post(); a=np.zeros((PH,PW,3),F); t=np.linspace(0,1,PH)[:,None,None]; st=[(0,'#123A5A'),(.32,'#3E7C8C'),(.52,'#F0B25C'),(.62,'#EE7B4A'),(.64,'#1C5468'),(1,'#0B2B3A')]; g=np.stack([np.interp(t[:,0,0],[s for s,_ in st],[int(h[i:i+2],16)/255 for _,h in st]) for i in(1,3,5)],-1); a[:]=g[:,None]; p.im=Image.fromarray((a*255).astype(np.uint8)); d=p.d=ImageDraw.Draw(p.im); d.ellipse((880,1080,1130,1330),fill='#FFE2A0'); d.rectangle((0,1306,PW,1420),fill='#21596B')
    for k in range(16): y=1318+k*9; w=130-k*3; d.line((1005-w+(k*37)%60,y,1005+w-(k*23)%50,y),fill='#FFC777',width=4)
    d.polygon([(0,1010),(210,1040),(360,1120),(430,1230),(520,1330),(640,1420),(0,1420)],fill='#3B2A2C'); d.polygon([(0,1010),(210,1040),(360,1120),(340,1150),(180,1090),(0,1070)],fill='#5E7A45')
    for x,y in((60,960),(150,985),(255,1010)): d.rectangle((x,y-90,x+70,y+60),fill='#2A2230'); [d.rectangle((x+10+20*i,y-78+26*j,x+20+20*i,y-64+26*j),fill='#F6C94A') for i in range(3) for j in range(4) if (i*3+j+x)%3]
    th=np.linspace(math.pi*1.12,math.pi*1.88,40); C0=(780,1025); O=[(C0[0]+470*math.cos(q),C0[1]+400*math.sin(q)) for q in th]; I=[(C0[0]+430*math.cos(q),C0[1]+300*math.sin(q)+10) for q in th]; cols=['#F2A900','#F2A900','#E4572E','#F6EFD9','#E4572E','#F2A900','#F2A900']
    for k in range(39): d.polygon([O[k],O[k+1],I[k+1],I[k]],fill=cols[k*7//39])
    for k in range(0,40,3): d.line((*I[k],780,1135),fill='#1B1B22',width=2)
    d.ellipse((752,1110,784,1145),fill='#1B1B22'); d.ellipse((782,1115,812,1147),fill='#1B1B22'); d.polygon([(745,1145),(815,1145),(830,1205),(860,1255),(845,1263),(800,1217),(770,1217),(735,1265),(720,1255),(742,1203)],fill='#1B1B22'); y=p.t('VUELA',70,'Anton',1300,380,'#FFF4DC'); p.t('SOBRE LA COSTA VERDE',y+26,'BebasNeue',1290,170,'#F2A900'); y=p.t('TEO ZÁRATE',1500,'Anton',1290,250,'#FFF4DC'); y=p.t('PARAPENTE TÁNDEM · DESPEGUE DEL MALECÓN',y+34,'BebasNeue',1290,110,'#F2A900'); p.t('SI HAY VIENTO, HAY VUELO · 000 333 111',y+34,'BebasNeue',1290,110,'#FFF4DC'); return paperdec(p.arr(),731,tear=.4,age=.32)
@dec('poster_e',(.42,.594),'alpha','wall',kind='poster',rot='none',desc="neighbours' assembly against the Farallon tower, two-colour block print")
def _():
    p=Post('#EFE6D2'); d=p.d; R='#B4241C'; B='#141216'; d.rectangle((0,0,PW,470),fill=R); y=p.t('ASAMBLEA',50,'Anton',1330,300,'#EFE6D2'); p.t('VECINAL',y-6 if False else 250,'Anton',1330,10,R); p.t('DE TODO EL MALECÓN',350,'ArchivoBlack',1290,110,'#EFE6D2'); d.polygon([(0,1330),(0,980),(300,960),(520,1010),(640,1120),(700,1250),(860,1330)],fill=B); d.polygon([(0,980),(300,960),(520,1010),(500,1050),(280,1005),(0,1020)],fill=R)
    for k in range(5): x=70+k*78; h=[90,130,70,110,60][k]; d.rectangle((x,965-h,x+58,965),fill=B); [d.rectangle((x+10+22*i,975-h+24*j,x+22+22*i,985-h+24*j),fill='#EFE6D2') for i in range(2) for j in range(int((h-20)/24))]
    d.rectangle((900,560,1180,1330),fill=B)
    for i in range(6):
        for j in range(17): d.rectangle((925+42*i,590+42*j,950+42*i,612+42*j),fill='#EFE6D2' if (i*5+j*3)%7 else R)
    d.line((800,520,1290,1370),fill=R,width=56); d.line((1290,520,800,1370),fill=R,width=56); d.rectangle((0,1330,PW,1370),fill=B); y=p.t('LA TORRE NO PASA',1410,'Anton',1330,240,B); y=p.t('EL ACANTILADO NO SE VENDE',y+28,'ArchivoBlack',1330,130,R); p.t('JUEVES 7 PM · PARQUE DEL FARO · TRAE TU SILLA',y+38,'BebasNeue',1330,110,B); return paperdec(p.arr(),741,tear=.7,age=.45)
@dec('poster_f',(.42,.594),'alpha','wall',kind='poster',rot='none',desc='GRAN POLLADA BAILABLE for the roof of a bodega (invented)')
def _():
    p=Post('#F47B20'); d=p.d; d.rectangle((40,40,PW-40,PH-40),outline='#FFF3B0',width=14); d.ellipse((-200,540,PW+200,1560),fill='#FFD400'); y=p.t('GRAN',80,'Bangers',620,230,'#FFFFFF',stroke=10,sf='#8E1B1B'); y=p.t('POLLADA',y+10,'Bangers',1300,430,'#FFF200',stroke=16,sf='#8E1B1B',shadow='#5A0F0F',sh=(14,14)); p.t('BAILABLE',y+30,'Bangers',900,220,'#FFFFFF',stroke=10,sf='#8E1B1B'); g=lambda P,f,w=0: d.polygon([(x,y_) for x,y_ in cat(P,12)],fill=f,outline='#5A2406',width=10); g([(420,1330),(400,1140),(500,1000),(690,950),(880,980),(1010,1090),(1040,1230),(980,1350),(720,1400),(520,1390),(420,1330)],'#B8561B'); g([(980,1180),(1090,1090),(1180,1110),(1190,1180),(1120,1230),(1030,1290),(980,1180)],'#C96A22'); d.rounded_rectangle((1150,1075,1290,1125),20,fill='#FFF6E0',outline='#5A2406',width=8); d.ellipse((1255,1050,1310,1100),fill='#FFF6E0',outline='#5A2406',width=8); d.ellipse((1262,1098,1317,1148),fill='#FFF6E0',outline='#5A2406',width=8); g([(560,1130),(640,1060),(760,1060),(820,1130),(740,1200),(620,1200),(560,1130)],'#D98032'); d.ellipse((250,1330,1200,1500),fill='#FFFDF3',outline='#5A2406',width=10); [d.ellipse((330+i*105,1360+(i%2)*24,420+i*105,1420+(i%2)*24),fill='#F2C230',outline='#8A5A10',width=6) for i in range(8)]; g([(960,1380),(1060,1340),(1130,1390),(1080,1450),(980,1440),(960,1380)],'#5FA33C')
    y=p.t('PRO-TECHO DE LA BODEGA DE DOÑA ELVIRA',1560,'BebasNeue',1290,120,'#5A0F0F'); d.rectangle((90,y+30,PW-90,y+190),fill='#8E1B1B'); p.t('DOMINGO 21 · DESDE EL MEDIODÍA',y+52,'Anton',1180,110,'#FFF200'); p.t('S/ 18 CON PAPA Y ENSALADA · MÚSICA EN VIVO',y+222,'BebasNeue',1290,100,'#5A0F0F'); return paperdec(p.arr(),751,tear=.45,age=.35)
@dec('poster_g',(.42,.594),'alpha','wall',kind='poster',rot='none',desc='open-air film nights on the malecon, minimalist moon, beam and waves')
def _():
    p=Post('#0D2B33'); d=p.d; d.ellipse((790,220,1230,660),fill='#F3E6C4'); d.ellipse((860,300,920,360),fill='#DFCFA6'); d.ellipse((1010,470,1100,560),fill='#DFCFA6'); d.ellipse((1040,300,1075,335),fill='#DFCFA6'); o=Image.new('RGBA',(PW,PH),(0,0,0,0)); od=ImageDraw.Draw(o); od.polygon([(260,1250),(1010,220),(1235,470),(300,1290)],fill=(243,230,196,64)); p.im=Image.alpha_composite(p.im.convert('RGBA'),o).convert('RGB'); d=p.d=ImageDraw.Draw(p.im); d.rounded_rectangle((150,1210,330,1330),18,fill='#F2A900'); d.ellipse((150,1110,250,1210),outline='#F2A900',width=16); d.ellipse((250,1130,330,1210),outline='#F2A900',width=14); d.polygon([(330,1240),(385,1215),(385,1325),(330,1300)],fill='#F2A900'); d.line((200,1330,170,1430),fill='#F2A900',width=12); d.line((280,1330,310,1430),fill='#F2A900',width=12)
    for j in range(6):
        P=[(x,1440+j*46+16*math.sin(x/62+j*1.3)) for x in range(0,PW+20,10)]; d.line(P,fill=['#2FA7A0','#1F7A8C','#F3E6C4','#2FA7A0','#1F7A8C','#2FA7A0'][j],width=12)
    p.t('CINE',150,'Anton',560,360,'#F3E6C4',x=90,anchor='lt'); p.t('EN EL MALECÓN',545,'BebasNeue',640,170,'#F2A900',x=92,anchor='lt'); y=p.t('NOCHES DE NEBLINA',1760,'Anton',1290,170,'#F3E6C4'); p.t('VIERNES 8 PM · GRATIS · TRAE FRAZADA',y+26,'BebasNeue',1290,100,'#F2A900'); return paperdec(p.arr(),761,tear=.25,age=.22)
def portrait(w,h):
    s=2; W_,H_=w*s,h*s; im=Image.new('L',(W_,H_),205); d=ImageDraw.Draw(im); X=lambda x:int(x*W_); Y=lambda y:int(y*H_); pg=lambda P,f: d.polygon([(X(x),Y(y)) for x,y in cat(P,12)],fill=f); el=lambda x,y,rx,ry,f: d.ellipse((X(x-rx),Y(y-ry),X(x+rx),Y(y+ry)),fill=f)
    pg([(.02,1.03),(.06,.86),(.26,.78),(.40,.73),(.5,.76),(.60,.73),(.74,.78),(.94,.86),(.98,1.03),(.02,1.03)],88); pg([(.40,.62),(.40,.76),(.5,.82),(.60,.76),(.60,.62),(.40,.62)],150); d.line((X(.5),Y(.82),X(.5),Y(1.0)),fill=215,width=int(.012*W_)); pg([(.30,.36),(.31,.52),(.36,.64),(.45,.715),(.5,.725),(.55,.715),(.64,.64),(.69,.52),(.70,.36),(.62,.22),(.5,.19),(.38,.22),(.30,.36)],186); pg([(.60,.24),(.69,.36),(.69,.52),(.63,.64),(.55,.715),(.60,.58),(.63,.44),(.60,.24)],140); pg([(.27,.42),(.25,.25),(.34,.12),(.5,.075),(.66,.12),(.75,.25),(.73,.42),(.70,.36),(.67,.27),(.55,.245),(.42,.27),(.33,.27),(.30,.36),(.27,.42)],26); el(.285,.46,.022,.05,165); el(.715,.46,.022,.05,130)
    for sx in(-1,1): d.line((X(.5+sx*.155),Y(.385),X(.5+sx*.055),Y(.375)),fill=40,width=int(.018*W_)); el(.5+sx*.10,.432,.042,.020,225); el(.5+sx*.10,.432,.019,.0205,28); el(.5+sx*.10-.006,.426,.005,.005,250); d.line((X(.5+sx*.145),Y(.418),X(.5+sx*.058),Y(.420)),fill=45,width=int(.007*W_))
    d.line((X(.515),Y(.44),X(.54),Y(.535)),fill=125,width=int(.010*W_)); d.line((X(.46),Y(.548),X(.54),Y(.545)),fill=95,width=int(.010*W_)); pg([(.42,.622),(.47,.608),(.5,.614),(.53,.608),(.59,.614),(.55,.644),(.48,.648),(.42,.622)],105); d.line((X(.415),Y(.622),X(.592),Y(.612)),fill=50,width=int(.006*W_)); im=im.filter(ImageFilter.GaussianBlur(4*s)); a=np.asarray(im.resize((w,h),Image.LANCZOS)).astype(F)/255; r=np.random.default_rng(7).standard_normal((h,w)).astype(F); r=cv2.GaussianBlur(r,(0,0),1.4); return np.clip(a+.05*r/r.std(),0,1)
@dec('poster_h',(.297,.42),'alpha','wall',kind='poster',rot='none',desc='missing-person notice: Beto Huaman, photocopy')
def _():
    p=Post('#F1EFE8'); p.d.rectangle((0,0,PW,330),fill='#111013'); y=p.t('DESAPARECIDO',50,'Anton',1330,240,'#F1EFE8'); w,h=880,960; g=halftone(portrait(w,h),8,.7); a=np.asarray(p.im).copy(); a[380:380+h,(PW-w)//2:(PW-w)//2+w]=(l2s(g)*255).astype(np.uint8)[...,None]; p.im=Image.fromarray(a); p.d=ImageDraw.Draw(p.im); p.d.rectangle(((PW-w)//2,380,(PW+w)//2,380+h),outline='#111013',width=6); y=p.t('BETO HUAMÁN',1376,'Anton',1290,230,'#111013'); 
    for t in('24 AÑOS · CASACA ROJA · CICATRIZ EN LA CEJA','VISTO AL AMANECER SOBRE LA COSTA VERDE','SI SABES ALGO, LLAMA: 000 444 555'): y=p.t(t,y+36,'SpecialElite',1290,86,'#161616')
    return paperdec(p.arr(),771,(.297,.42),tear=.55,age=.5)
