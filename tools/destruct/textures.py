"""Textures of broken building material -> public/tex/destruct/*.gtex + manifest.json.   tools/.venv/bin/python -I tools/destruct/textures.py [name ...]
Sources: Poly Haven CC0 scans 'rubble', 'concrete_debris', 'brick_gravel' (assets_src/destruct/<id>/{Diffuse,nor_gl,Rough,AO}.jpg, Displacement.png); the rest is synthesised here."""
import sys, os, json, math, numpy as np, cv2
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')); sys.path.insert(0,os.path.join(ROOT,'tools/common'))
from gtex import make_set
SRC=os.path.join(ROOT,'assets_src/destruct'); OUT=os.path.join(ROOT,'public/tex/destruct'); os.makedirs(OUT,exist_ok=True); F=np.float32
s2l=lambda x:np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4).astype(F)
l2s=lambda x:np.where(np.clip(x,0,1)<=.0031308,np.clip(x,0,1)*12.92,1.055*np.power(np.clip(x,1e-9,1),1/2.4)-.055).astype(F)
u8=lambda x:np.clip(np.asarray(x)*255+.5,0,255).astype(np.uint8)
def noise(n,seed,beta=2.,lo=1,hi=None,ax=1.,ay=1.):
    """periodic noise, amplitude ~ f^-beta/2 between lo and hi cycles per tile; zero mean, unit deviation. ax/ay stretch it"""
    r=np.random.default_rng(seed); fy=np.fft.fftfreq(n)[:,None]*n*ay; fx=np.fft.rfftfreq(n)[None]*n*ax; f=np.sqrt(fx*fx+fy*fy); hi=hi or n; a=np.where((f>=lo)&(f<=hi),np.power(np.maximum(f,1e-3),-beta/2),0); z=(r.normal(size=f.shape)+1j*r.normal(size=f.shape))*a; x=np.fft.irfft2(z,s=(n,n)); return ((x-x.mean())/(x.std()+1e-9)).astype(F)
def blur(x,s): r=int(s*3)+2; p=cv2.copyMakeBorder(x.astype(F),r,r,r,r,cv2.BORDER_WRAP); return cv2.GaussianBlur(p,(0,0),s)[r:-r,r:-r]
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)).astype(F)
def nrm(h,mx,my=None):
    """OpenGL normal map from a height field in metres; mx/my = size of the tile in metres"""
    n=h.shape[0]; my=my or mx; dx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*mx/n); dy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*my/n); v=np.stack([-dx,dy,np.ones_like(h)],-1); return u8(v/np.linalg.norm(v,axis=2,keepdims=True)*.5+.5)
def ao(h,s,k): return np.clip(1-np.maximum(0,blur(h,s)-h)*k,0.15,1)
SH=[]
def ship(name,alb,h,rough,m,aom=None,size=1024,my=None,normal=None,desc='',phys='concrete',mlin=None):
    f=os.path.join(OUT,name+'.gtex'); hh=(h-h.min())/(np.ptp(h)+1e-9); b=make_set(f,albedo=u8(l2s(alb)),normal=normal if normal is not None else nrm(h,m,my),rough=u8(rough if isinstance(rough,np.ndarray) else np.full(h.shape,rough)),metal=0.,ao=u8(aom if aom is not None else np.ones_like(h)),height=u8(hh),size=size,orm_size=size//2)
    if os.environ.get('SHEET'):
        N=(normal if normal is not None else nrm(h,m,my)).astype(F)/127.5-1; L=np.array([-.55,.5,.67],F); sh=np.clip((N@L),0,1)*(aom if aom is not None else 1)*.9+.18*(aom if aom is not None else 1); SH.append(cv2.resize(u8(l2s(np.clip(alb*sh[...,None]*float(os.environ.get('SHEETK','1.6')),0,1)))[...,::-1],(560,int(560*(my or m)/m)),interpolation=cv2.INTER_AREA))
    print(name,size,'avg',np.round(alb.reshape(-1,3).mean(0),3),'relief mm',round(float(np.ptp(h))*1000,1)); 
def col(base,*mods):
    a=np.ones(mods[0][0].shape+(3,),F)*np.array(base,F)
    for x,c,k in mods: a=a+(np.array(c,F)-a)*(np.clip(x,0,1)*k)[...,None]
    return a
def ph(i,k,n):
    p=os.path.join(SRC,i,k+('.png' if k=='Displacement' else '.jpg')); a=cv2.imread(p,cv2.IMREAD_UNCHANGED); a=a.astype(F)/(65535 if a.dtype==np.uint16 else 255); a=a[...,::-1] if a.ndim==3 else a; return cv2.resize(a,(n,n),interpolation=cv2.INTER_AREA)

def clay():      # fired face of an extruded brick: fine drawing lines along v, burnt patches, lime dust
    n=1024; m=.5; g=noise(n,1,1.2,40,400); st=noise(n,2,.6,30,420,1,14); lo=noise(n,3,2.2,1,10); p=noise(n,4,1.4,8,60); pit=sm(1.9,2.6,noise(n,5,.6,60,260))
    h=(st*.00022+g*.00012-pit*.0012+p*.00015); a=col([.47,.225,.122],(sm(-.6,1.8,lo),[.37,.155,.080],.55),(sm(.3,2.2,p),[.50,.26,.15],.45),(sm(.9,2.4,noise(n,6,2.,2,14)),[.17,.085,.062],.5),(sm(1.1,2.6,noise(n,7,1.7,4,40)),[.62,.52,.42],.45),(pit,[.16,.06,.035],.6)); a*=(1+.055*st+.05*g)[...,None]
    ship('clay',a,h,np.clip(.88+.04*g,0,1),m,ao(h,3,260),desc='fired clay, extruded face')
def groove():    # hollow brick (pandereta): keyed face, ribs along u every 14 mm
    n=1024; m=.35; y=(np.arange(n)/n)[:,None]*np.ones((1,n)); wob=noise(n,11,2.2,1,8)*.0016/m; k=np.abs(((y+wob)*25)%1-.5)*2; rib=sm(.30,.62,k); g=noise(n,12,1.1,40,420); st=noise(n,13,.7,20,400,14,1); lo=noise(n,14,2.2,1,8)
    h=rib*.0028+st*.00018+g*.00016; a=col([.48,.245,.138],(1-rib,[.30,.135,.072],.55),(sm(-.4,1.8,lo),[.39,.175,.092],.45),(sm(1.,2.4,noise(n,15,1.8,3,30)),[.60,.50,.40],.4)); a*=(1+.05*st+.05*g)[...,None]
    ship('groove',a,h,.9+.03*g,m,ao(h,6,150))
def kktop():     # bed face of an 18-hole brick, one tile = one brick 0.24 x 0.13 m
    n=1024; W,H=.24,.13; yy,xx=np.mgrid[0:n,0:n].astype(F); X=(xx+.5)/n*W; Y=(yy+.5)/n*H; g=noise(n,21,1.1,40,400); p=noise(n,22,1.8,3,40); r0=.0152; d=np.full((n,n),9.,F); idx=np.zeros((n,n),int)
    for i in range(6):
        for j in range(3):
            cx=(i+.5)*W/6; cy=(j+.5)*H/3; q=np.hypot(X-cx,(Y-cy)*.94); idx=np.where(q<d,i*3+j,idx); d=np.minimum(d,q)
    rnd=np.random.default_rng(5).random(18); fill=np.array([0.,.0,.55,.9,0,.98,.3,0,.95,0,.7,0,0,.97,.5,0,.9,0],F)[idx]; hole=1-sm(r0-.0011,r0+.0004,d+.0004*p); wall=sm(r0-.0045,r0-.0008,d)
    mort=sm(.55,1.3,noise(n,23,2.,2,16)+.25)*(1-hole); depth=(.034*(1-fill)+.0006)*hole; h=-depth+mort*(.0022+.0007*g)+g*.00012; 
    clayc=col([.47,.225,.122],(sm(0,2,p),[.37,.16,.084],.4)); mor=np.ones((n,n,3),F)*np.array([.37,.345,.31],F)*(1+.12*g)[...,None]; dark=clayc*(.05+.40*wall)[...,None]; pl=mor*(.45+.55*fill)[...,None]*(.6+.4*wall)[...,None]
    inside=dark*(1-sm(.15,.35,fill))[...,None]+pl*sm(.15,.35,fill)[...,None]; a=clayc*(1-mort*.9)[...,None]+mor*(mort*.9)[...,None]; a=a*(1-hole)[...,None]+inside*hole[...,None]; hs=blur(h.clip(-.006,1),1.2)
    ship('kktop',a,hs,.92,W,np.clip(1-hole*(1-fill)*.8,.12,1),my=H)
def claybreak(): # rough fracture: grog, voids, grey under-fired heart
    n=1024; m=.22; s=s2l(ph('brick_gravel','Diffuse',n)); L=s@np.array([.3,.59,.11],F); L/=L.mean(); g=noise(n,31,1.,60,420); p=noise(n,32,1.9,2,40); hp=ph('brick_gravel','Displacement',n); hp=hp-blur(hp,30)
    h=p*.0011+hp*.010+g*.00022; a=np.ones((n,n,3),F)*np.array([.50,.25,.138],F)*np.clip(.62+.38*L,.45,1.6)[...,None]*(1+.07*g)[...,None]; a=a+(np.array([.25,.18,.145],F)-a)*(sm(.5,2.,noise(n,33,2.3,1,7))*.55)[...,None]; ship('claybreak',a,h,.95,m,ao(h,5,220))
def mortar():    # cement-sand mortar, broken: sand grains, small voids
    n=1024; m=.4; g=noise(n,41,.5,90,430); g2=noise(n,42,1.2,25,140); p=noise(n,43,2.1,2,24); v=sm(1.7,2.4,noise(n,44,.9,30,120)); h=p*.0011+g2*.00035+g*.00022-v*.0016
    a=np.ones((n,n,3),F)*np.array([.335,.315,.285],F)*(1+.10*g+.07*g2+.05*p)[...,None]; gr=sm(1.8,2.5,noise(n,45,.4,70,260)); a=a+(np.array([.16,.145,.13],F)-a)*(gr*.6)[...,None]; gl=sm(1.9,2.6,noise(n,46,.4,70,260)); a=a+(np.array([.60,.56,.50],F)-a)*(gl*.6)[...,None]; a*=(1-.45*v)[...,None]; ship('mortar',a,h,.95,m,ao(h,4,260))
def gypsum():    # plasterboard core
    n=512; m=.25; g=noise(n,51,.8,50,240); p=noise(n,52,2.,2,24); v=sm(1.8,2.5,noise(n,53,.8,30,110)); h=p*.0007+g*.00015-v*.0009; a=np.ones((n,n,3),F)*np.array([.74,.725,.69],F)*(1+.03*g+.04*p-.22*v)[...,None]; ship('gypsum',a,h,.93,m,ao(h,3,260),size=512)
def adobebreak():# mud brick, broken: straw, grit
    n=1024; m=.5; r=np.random.default_rng(7); g=noise(n,61,.7,60,420); p=noise(n,62,2.,2,30); P2=noise(n,64,2.2,1,5); c=np.zeros((n*1,n*1),F); hh=np.zeros((n,n),F)
    S=np.zeros((n*3,n*3),np.uint8)
    for _ in range(420):
        x,y=r.random(2)*n; a=r.random()*6.283; L=r.uniform(20,95); b=r.normal()*.5; pts=[]
        for t in np.linspace(0,1,8): pts.append([x+np.cos(a+b*t)*L*t,y+np.sin(a+b*t)*L*t])
        P=np.array(pts); 
        for ox in(0,n,2*n):
            for oy in(0,n,2*n): cv2.polylines(S,[np.round((P+[ox,oy])*8).astype(np.int32)],False,int(r.uniform(120,255)),int(r.integers(1,4)),cv2.LINE_AA,3)
    st=S[n:2*n,n:2*n].astype(F)/255; stone=sm(1.9,2.3,noise(n,63,1.6,16,60)); h=p*.0010+g*.00016+blur(st,1)*.0010+stone*.0016
    a=col([.25,.187,.135],(sm(-.5,2,p),[.315,.242,.18],.5),(sm(.2,1.6,P2),[.34,.268,.205],.6),(sm(.4,1.8,-P2),[.20,.150,.11],.5),(stone,[.30,.27,.235],.8),(st,[.46,.36,.20],.75)); a*=(1+.08*g)[...,None]; ship('adobebreak',a,h,.96,m,ao(h,5,150))
def rubble():    # demolition rubble with dust
    n=1024; i='rubble'; a=s2l(ph(i,'Diffuse',n)); a=a/a.reshape(-1,3).mean(0)*np.array([.335,.305,.27],F); h=ph(i,'Displacement',n)*.05; ship('rubble',a,h,ph(i,'Rough',n)[...,0] if ph(i,'Rough',n).ndim==3 else ph(i,'Rough',n),2.,(lambda q:q[...,0] if q.ndim==3 else q)(ph(i,'AO',n)),normal=u8(ph(i,'nor_gl',n)))
def scuff():     # painted room wall after a collapse: chips down to the render, hairline cracks, scratches of bricks, dust. Base nearly white: the paint is the vertex colour
    n=1024; m=2.4; r=np.random.default_rng(17); g=noise(n,171,1.,60,420); p=noise(n,172,2.,2,40); lo=noise(n,173,2.2,1,6); yy,xx=np.mgrid[0:n,0:n].astype(F); wx=noise(n,174,2.5,3,70)*8; wy=noise(n,175,2.5,3,70)*8
    def cells(k,seed,warp):
        q=np.random.default_rng(seed).random((k,2))*n; W=min(n//2,int(3.4*n/np.sqrt(k))); X=xx+wx*warp; Y=yy+wy*warp; d1=np.full((n,n),1e9,F); d2=d1.copy(); i1=np.zeros((n,n),np.int32); i2=i1.copy(); o=np.arange(-W,W)
        for i,(a,b) in enumerate(q):
            I=np.ix_((int(b)+o)%n,(int(a)+o)%n); dx=(X[I]-a+n*1.5)%n-n/2; dy=(Y[I]-b+n*1.5)%n-n/2; d=np.sqrt(dx*dx+dy*dy); u1,u2,j1,j2=d1[I],d2[I],i1[I],i2[I]; c=d<u1; e=~c&(d<u2); d2[I]=np.where(c,u1,np.where(e,d,u2)); i2[I]=np.where(c,j1,np.where(e,i,j2)); d1[I]=np.where(c,d,u1); i1[I]=np.where(c,i,j1)
        return d1,d2,i1,i2,q
    d1,d2,i1,i2,q=cells(520,5,1.); val=np.random.default_rng(6).random(520)*.55+(noise(n,176,2.1,1,9)[q[:,1].astype(int),q[:,0].astype(int)]*.5); chip=(val[i1]>1.02).astype(F); chip=np.clip(blur(chip,.7),0,1); rim=np.clip(blur(chip,3.2)*1.9,0,1)*(1-chip)
    e1,e2,k1,k2,_=cells(26,9,1.5); lim=np.random.default_rng(10).random((26,26)); lim=np.maximum(lim,lim.T); on=(lim[k1,k2]>.72).astype(F); crack=sm(1.7,.5,(e2-e1))*on*sm(-.9,.2,noise(n,177,2.,2,12))
    S=np.zeros((n*3,n*3),np.uint8); R=np.zeros((n*3,n*3),np.uint8)
    for j in range(230):
        x,y=r.random(2)*n; a=r.random()*6.283; L=r.uniform(12,170)*(1 if j%3 else .4); b=r.normal()*.35; P=np.array([[x+np.cos(a+b*t)*L*t,y+np.sin(a+b*t)*L*t] for t in np.linspace(0,1,7)]); red=j%4==0; w=int(r.integers(4,14)) if red else int(r.integers(1,4)); v=int(r.uniform(60,190)) if red else int(r.uniform(90,240))
        for ox in(0,n,2*n):
            for oy in(0,n,2*n): cv2.polylines(R if red else S,[np.round((P+[ox,oy])*8).astype(np.int32)],False,v,w,cv2.LINE_AA,3)
    sc=S[n:2*n,n:2*n].astype(F)/255*np.clip(.55+.5*noise(n,178,1.,20,200),0,1); rd=blur(R[n:2*n,n:2*n].astype(F)/255,1.6)*np.clip(.25+.55*noise(n,179,.9,20,260),0,1)
    dust=sm(-.9,1.9,lo+.5*p)*.74+sm(.6,2.2,noise(n,180,1.7,3,60))*.3
    a=col([.87,.865,.85],(np.clip(dust,0,.8),[.60,.555,.49],1.),(sc,[.56,.53,.48],1.),(rd,[.50,.27,.17],1.),(rim,[.94,.93,.90],.7),(chip,[.40,.375,.335],.94),(crack,[.20,.185,.165],.85)); a*=(1+.025*g+.02*p)[...,None]; a*=(1+chip*(.08*g+.05*p))[...,None]
    h=p*.0004+g*.00007-chip*(.0030-.0004*g)-crack*.0016-sc*.0005+rim*.0003; ship('scuff',np.clip(a,.02,.95),h,np.clip(.74+.16*np.clip(dust+chip,0,1)+.02*g,0,1),m,ao(h,4,150),desc='painted plaster, scuffed, cracked and dusty')
def debris():    # crushed concrete, brick bits and mortar dust; brick share raised
    n=1024; i='concrete_debris'; a=s2l(ph(i,'Diffuse',n)); red=sm(.10,.30,(a[...,0]-a[...,2])/(a.sum(2)+1e-4)); a=a/a.reshape(-1,3).mean(0)*np.array([.32,.285,.25],F); a=a+(a*np.array([1.25,.62,.45],F)-a)*(red*.6)[...,None]; bl=noise(n,71,1.5,10,50); hp=ph(i,'Displacement',n); hp=hp if hp.ndim==2 else hp[...,0]; k=sm(.9,1.35,bl)*sm(.0,.02,hp-blur(hp,14)); a=a+(np.array([.40,.185,.10],F)-a)*(k*.75)[...,None]
    f=lambda q:q[...,0] if q.ndim==3 else q; ship('debris',a,hp*.04,f(ph(i,'Rough',n)),2.,f(ph(i,'AO',n)),normal=u8(ph(i,'nor_gl',n)))
def masonry(name,L,H,nx,ny,joint,kind,seed):
    """what is behind fallen plaster: the very bond of src/destruct/wall.ts (units of L x H metres, every second course shifted by half a unit), so that joints run on into the broken edge of a hole. Mortar smeared over the arrises, remains of the cement render"""
    n=1024; W=L*nx; T=H*ny; yy,xx=np.mgrid[0:n,0:n].astype(F); X=(xx+.5)/n*W; Y=T-(yy+.5)/n*T; r=np.random.default_rng(seed); w1=noise(n,seed+1,1.6,6,120)*.0011; w2=noise(n,seed+2,1.6,6,120)*.0011
    row=np.floor(Y/H).astype(int); off=(row&1)*L/2; k=np.floor((X+off)/L).astype(int)%nx; dx=(X+off)%L; dy=Y%H; q=r.normal(size=(ny,nx,4)); Q=q[row%ny,k]; u=dx-L/2-Q[...,0]*.0011+(dy-H/2)*Q[...,1]*.006; v=dy-H/2-Q[...,2]*.0009+(dx-L/2)*Q[...,3]*.0045
    d=np.minimum(L/2-joint/2-np.abs(u),H/2-joint/2-np.abs(v))+w1; g=noise(n,seed+3,.8,80,420); p=noise(n,seed+4,1.9,3,50); p2=noise(n,seed+5,2.1,2,14); st=noise(n,seed+6,.6,60,420,1,12)
    pal=np.array([[1,1,1],[1.12,1.04,.98],[.86,.82,.80],[1.05,.92,.84],[.74,.70,.70],[1.18,1.14,1.08]],F)[r.integers(0,6,(ny,nx))]*(.9+.2*r.random((ny,nx,1))).astype(F); face=1-sm(-.0008,.0006,-d)
    if kind=='block': a=np.ones((n,n,3),F)*np.array([.335,.325,.30],F)*(1+.09*g+.05*p)[...,None]; vv=sm(1.5,2.3,noise(n,seed+7,.9,40,200)); a*=(1-.5*vv)[...,None]; h=p*.0005+g*.00025-vv*.0022; pal=1+(pal-1)*.35; pal=pal.mean(-1,keepdims=True)
    else:
        a=col([.47,.228,.126],(sm(-.6,1.8,p2),[.37,.160,.084],.55),(sm(.3,2.2,p),[.50,.27,.16],.45),(sm(1.1,2.5,noise(n,seed+8,1.9,4,30)),[.18,.09,.065],.45),(sm(.4,2.2,noise(n,seed+9,1.7,4,60)),[.60,.51,.42],.5)); a*=(1+.05*st+.05*g)[...,None]; h=st*.0002+g*.00014+p*.0002
        if kind=='pandereta': y=(v+H/2)/.0125+noise(n,seed+15,2.4,1,7)*.07+Q[...,3]*.2; b=sm(.24,.60,np.abs(y%1-.5)*2+.05*g); h=h+b*.0028; a=a*(.62+.38*b)[...,None]
    a=a*pal[row%ny,k]; mo=np.ones((n,n,3),F)*np.array([.33,.31,.28],F)*(1+.10*g+.07*p)[...,None]; mh=-.0022+.0016*noise(n,seed+10,1.9,4,60)+g*.0004
    over=sm(.0052,-.0005,d+.0042*noise(n,seed+11,1.7,5,90)-.0012); a=a+(mo-a)*over[...,None]; h=np.where(d>0,h+over*.0009,0)*face+(1-face)*mh          # joint and smear
    f=noise(n,seed+12,2.05,2,60)+.25*noise(n,seed+13,1.1,40,200); film=sm(.35,.85,f)*(.55+.45*sm(-.4,1.,noise(n,seed+14,1.4,20,160))); thick=sm(1.02,1.14,f+.05*g); re=np.ones((n,n,3),F)*np.array([.40,.375,.335],F)*(1+.06*p+.05*g)[...,None]
    a=a+(re-a)*np.clip(film*.55+thick*.9,0,.95)[...,None]; h=h*(1-thick*.8)+thick*(.0034+.0006*p+.0003*g); a=np.clip(a,.02,.9); A=ao(h,4,190); ship(name,a,h,np.clip(.92+.03*g,0,1),W,A,my=T,desc='masonry behind fallen render')
def brickwall(): masonry('brickwall',.255,.105,4,10,.013,'brick',101)
def panderwall(): masonry('panderwall',.245,.125,4,8,.012,'pandereta',131)
def blockwall(): masonry('blockwall',.40,.20,3,6,.012,'block',161)
ALL=dict(scuff=scuff,clay=clay,groove=groove,kktop=kktop,claybreak=claybreak,mortar=mortar,gypsum=gypsum,adobebreak=adobebreak,rubble=rubble,debris=debris,brickwall=brickwall,panderwall=panderwall,blockwall=blockwall)
if __name__=='__main__':
    for k in (sys.argv[1:] or ALL): ALL[k]()
    if os.environ.get('SHEET'): H=max(x.shape[0] for x in SH); SH=[cv2.copyMakeBorder(x,0,H-x.shape[0],0,6,cv2.BORDER_CONSTANT) for x in SH]; SH+= [np.zeros_like(SH[0])]*(-len(SH)%4); cv2.imwrite(os.environ['SHEET'],np.vstack([np.hstack(SH[i:i+4]) for i in range(0,len(SH),4)]))
