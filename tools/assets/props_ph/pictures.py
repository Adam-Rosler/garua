#!/usr/bin/env python
"""Original pictures for the frame props (paintings, photographs, plates, prints, posters).   pictures.py [name ...]  -> assets_src/props_ph/_art/pic_<name>_{albedo,normal,orm}.png + pics.json
Photographs are own crops of CC0 Poly Haven panoramas (fetched on demand); paintings are brush-stroke renderings of such crops / of a still life staged with CC0 models; everything else is drawn here."""
import os, sys, math, json, random, urllib.request, numpy as np, cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import art as A, core as K
from art import F, noise, u8, nrm, hexc
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
PANO=K.SRC+'/_pano'; ART=K.SRC+'/_art'; os.makedirs(PANO,exist_ok=True); S=1024
PIC={}   # name -> (fn, aspect w/h, kind, title)
def pic(asp,kind,title):
    def w(f): PIC[f.__name__]=(f,asp,kind,title); return f
    return w
# ---------------------------------------------------------------- photographs
def pano(n):
    f=f'{PANO}/{n}.jpg'
    if not os.path.exists(f): open(f,'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/{n}.jpg',headers={'User-Agent':'asset-pipeline/1.0'}),timeout=300).read())
    return cv2.imread(f)[...,::-1]
def crop(n,az,el,fov,asp,W=1500):
    """rectilinear view into a panorama, fov = horizontal degrees"""
    im=pano(n); h,w=im.shape[:2]; H=int(W/asp); t=math.tan(math.radians(fov)/2); x,y=np.meshgrid(np.linspace(-t,t,W),np.linspace(t/asp,-t/asp,H)); e=math.radians(el); d=np.stack([x,y*math.cos(e)+math.sin(e),math.cos(e)-y*math.sin(e)],-1); d/=np.linalg.norm(d,axis=-1,keepdims=True); lon=np.arctan2(d[...,0],d[...,2])+math.radians(az); lat=np.arcsin(d[...,1])
    mx=(lon/(2*np.pi)%1*w).astype(np.float32); my=((.5-lat/np.pi)*h).astype(np.float32); return cv2.remap(im,mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP).astype(np.float32)/255
def curve(a,k,p=.5): return np.clip(p+(a-p)*(1+k*(1-np.abs(a-p)*1.6)),0,1)
def vign(a,k=.35): h,w=a.shape[:2]; y,x=np.mgrid[-1:1:h*1j,-1:1:w*1j]; return a*(1-k*np.clip((x*x+y*y)/2,0,1)**1.3)[...,None]
def grain(a,s,seed=1): h,w=a.shape[:2]; g=gaussian_filter(np.random.default_rng(seed).standard_normal((h,w)),.8); return a+(g/g.std()*s)[...,None]
def bw(a,k=.6,w=(.35,.5,.15),tone=(1.,.985,.95),g=.022,lift=.03): v=curve(a@np.array(w,np.float32),k); return np.clip(grain(vign(v[...,None]*np.array(tone,np.float32)*(1-lift)+lift,.3),g),0,1)
def faded(a,k=.25,sat=.72,tint=(1.03,1.,.90),lift=.055,g=.016): m=a.mean(2,keepdims=True); a=curve(m+(a-m)*sat,k)*np.array(tint,np.float32); return np.clip(grain(vign(a*(1-lift*1.6)+lift,.25),g),0,1)
def mount(a,m=.11,col=(.90,.885,.84)):
    """white mat with a bevelled window"""
    h,w=a.shape[:2]; b=int(min(h,w)*m); o=np.ones((h,w,3),np.float32)*np.array(col,np.float32)*(1+.008*noise(h,w,2,5,2))[...,None]; t=int(b*1.12); i=cv2.resize(a,(w-2*b,h-b-t),interpolation=cv2.INTER_AREA); o[b:h-t,b:w-b]=i
    for q,c in((0,.66),(1,.80),(2,.97)): cv2.rectangle(o,(b-3+q,b-3+q),(w-b+2-q,h-t+2-q),(c,c,c*.97),1)
    return o
def photo(a,mat=.11,rough=.22): return dict(a=mount(a,mat) if mat else a,rough=rough)
@pic(1.71,'foto','Marea baja')
def foto_marina(): return photo(bw(crop('fish_hoek_beach',188,2,72,1.71),.75,(.5,.35,.15)))
@pic(1.5,'foto','Primera luz')
def foto_orilla(): return photo(faded(crop('umhlanga_sunrise',208,4,64,1.5),.35,.85,(1.02,1.,.95)),0)
@pic(1.5,'foto','Peñas')
def foto_rocas(): return photo(bw(crop('simons_town_rocks',278,-2,58,1.5),.85,(.2,.4,.4)))
@pic(1.5,'foto','Cielo de invierno')
def foto_cielo(): return photo(faded(crop('aristea_wreck',118,8,74,1.5),.3,.7))
@pic(1.5,'foto','Lomas')
def foto_cerros(): return photo(faded(np.clip(crop('klippad_sunrise_2',148,3,70,1.5)*1.3,0,1)**.75,.3,.62,(1.05,1.,.86)),0)
@pic(1.5,'foto','El morro')
def foto_acantilado(): return photo(bw(np.clip(crop('white_cliff_top',222,5,76,1.5)*1.1,0,1)**.78,.6,(.45,.4,.15),(1.,.97,.90)))
@pic(.70,'foto','El árbol solo')
def foto_arbol(): return photo(bw(crop('misty_dawn',83,3,26,.70,1050),.55,(.3,.4,.3),lift=.07))
@pic(.72,'foto','La poza')
def foto_pozas(): return photo(faded(crop('secluded_beach',186,-3,40,.72,1080),.2,.78),0)
@pic(.675,'foto','Reflejos')
def foto_laguna(): return photo(bw(np.clip(crop('gray_pier',237,3,44,.675,1050)*1.55,0,1)**.8,.45,lift=.06))
@pic(.72,'foto','Raíces de ficus')
def foto_ficus(): return photo(bw(crop('old_tree_in_city_park',86,2,46,.72,1080),.55,(.3,.45,.25)))
@pic(.72,'foto','Naufragio')
def foto_naufragio(): return photo(bw(np.clip(crop('tucker_wreck',214,3,58,.72,1080)*1.25,0,1)**.68,.55,(.2,.4,.4),(1.,.96,.88)))
# ---------------------------------------------------------------- oil paint
def oil(ref,seed=1,ground=(.42,.30,.19),radii=(44,24,13,7,4),sat=1.12):
    """brush strokes laid coarse to fine where the canvas still differs from the reference -> colour + paint height"""
    H,W=ref.shape[:2]; m=ref.mean(2,keepdims=True); ref=np.clip(m+(ref-m)*sat,0,1); r=np.random.default_rng(seed); cv=np.ones((H,W,3),np.float32)*np.array(ground,np.float32); ht=np.zeros((H,W),np.float32)
    for li,R in enumerate(radii):
        b=cv2.GaussianBlur(ref,(0,0),R*.45); g=cv2.GaussianBlur(ref,(0,0),R*.8).mean(2); gx,gy=cv2.Sobel(g,cv2.CV_32F,1,0),cv2.Sobel(g,cv2.CV_32F,0,1); J=[cv2.GaussianBlur(q,(0,0),R*1.6) for q in(gx*gx,gy*gy,gx*gy)]; th=.5*np.arctan2(2*J[2],J[0]-J[1])+np.pi/2; D=np.abs(cv-b).sum(2); st=max(3,int(R*.85)); T=(0,.10,.13,.17,.22)[min(li,4)]
        ys,xs=np.mgrid[st//2:H:st,st//2:W:st]; P=np.stack([xs.ravel(),ys.ravel()],1); r.shuffle(P); da=cv2.blur(D,(st,st))
        for x,y in P:
            if da[y,x]<T: continue
            x=float(np.clip(x+r.normal(0,st*.3),0,W-1)); y=float(np.clip(y+r.normal(0,st*.3),0,H-1)); c=b[int(y),int(x)]; pts=[(x,y)]; dx=dy=0; n=int(r.integers(3,8 if li<3 else 6))
            for k in range(n):
                a=th[int(y),int(x)]+(r.normal(0,.12)); ux,uy=math.cos(a),math.sin(a)
                if ux*dx+uy*dy<0: ux,uy=-ux,-uy
                dx,dy=(ux*.7+dx*.3,uy*.7+dy*.3) if k else (ux,uy); x+=dx*R*1.1; y+=dy*R*1.1
                if not(0<=x<W and 0<=y<H) or (k>0 and np.abs(b[int(y),int(x)]-c).sum()>.30): break
                pts.append((x,y))
            if len(pts)<2: pts.append((pts[0][0]+R*.6*math.cos(r.uniform(0,6.28)),pts[0][1]+R*.6*math.sin(r.uniform(0,6.28))))
            q=np.array(pts,np.float32); c=c*(1+r.normal(0,.035))+r.normal(0,.010,3); d=np.gradient(q,axis=0); nn=np.stack([-d[:,1],d[:,0]],1); nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-6); nb=max(3,int(R/2.2)); z=r.uniform(.35,1.); base=np.round(q*16).astype(np.int32)[None]
            cv2.polylines(cv,base,False,tuple(float(v) for v in c),max(1,int(R*1.7)),cv2.LINE_AA,4); cv2.polylines(ht,base,False,float(z*.55),max(1,int(R*1.7)),cv2.LINE_AA,4)
            for i in range(nb):
                o=(i+.5)/nb*2-1; l=np.round((q+nn*o*R*.85)*16).astype(np.int32)[None]; f=1+r.normal(0,.045); cv2.polylines(cv,l,False,tuple(float(v*f) for v in c),max(1,int(R*1.9/nb)),cv2.LINE_AA,4); cv2.polylines(ht,l,False,float(z*(.45+.75*r.random()+.35*(abs(o)>.75))),max(1,int(R*1.5/nb)),cv2.LINE_AA,4)
    y,x=np.mgrid[0:H,0:W]; wv=.5+.25*np.sin(x*2*np.pi/6.)*np.sin(y*2*np.pi/6.); ht=cv2.GaussianBlur(ht,(0,0),.7)+.10*wv; cv=np.clip(cv,0,1); v=cv*np.array([.98,.95,.86],np.float32); return dict(a=v*(1-.05*np.clip(1-ht,0,1))[...,None],h=ht,hk=2.6,rough=.40)
@pic(1.35,'oleo','La ensenada')
def oleo_ensenada(): return oil(curve(crop('secluded_beach',178,-1,72,1.35),.25),3)
@pic(.784,'oleo','Camino del malecón')
def oleo_ficus(): return oil(curve(crop('park_bench',232,4,46,.784,1180),.2),5,sat=1.15)
@pic(1.5,'oleo','Bahía a contraluz')
def oleo_bahia(): return oil(curve(crop('simons_town_rocks',216,3,70,1.5),.15),8,sat=.95)
def stage(parts,eye,at,fov,W,H,L,bg=(.05,.04,.035),envI=.35):
    import glview as G, src_sheet as SS
    V=G.View(W,H); it=[]
    for p in parts:
        a,m=p.mat.split('/',1)
        if a=='x':
            r=lambda k: cv2.imread(f'{ART}/{m}_{k}.png')[...,::-1].copy(); [V.tex((m,q),r(k)) for q,k in(('a','albedo'),('n','normal'),('o','orm')) if (m,q) not in V.T]; mt=dict(base=(1,1,1,1),rough=1.,metal=1.,albedo=V.T[(m,'a')],normal=V.T[(m,'n')],arm=V.T[(m,'o')])
        else: mt=SS.texset(V,a,K.srcmats(a)[m])
        it.append((V.mesh(p.pos,p.nrm,p.uv,p.idx),mt,None))
    im=V.render(it,eye,at,fov=fov,ground=None,L=L,envI=envI,bg=bg,size=(W,H),radius=1.2); V.cleartex(); return im.astype(np.float32)/255
@pic(1.4,'oleo','Bodegón con jarra')
def oleo_bodegon():
    import comps as C
    j=C.rest(C.untag(K.atom('jug_01'))); t=C.rest(C.untag(K.atom('wooden_table_02'))); lo,hi=K.bbox(t); br=C.rest(C.untag(K.atom('croissant'))); cl=[C.boxuv(C.boxm(.62,.008,.46,'x/linen',.003,den=1.6),1.6)]
    P=C.place(t,0,-hi[1],0)+C.place(cl,-.08,0,.02,ry=14)+C.place(C.fruit_bowl(),-.06,.008,.0,ry=20)+C.place(j,.27,.0,-.08,ry=-60)+C.place(C.fruit('pomegranate',2500),.17,.055,.17,ry=40,rx=20)+C.place(C.fruit('lime',2000),.05,.030,.22,ry=10)+C.place(C.fruit('lemon',2000),-.27,.040,.16,ry=70,rx=85)+C.place(C.fruit('pear',2500),.30,.036,.13,ry=200)
    im=stage(P,(.10,.42,1.05),(.02,.10,.02),36,1500,1071,(-.75,.55,.45)); h,w=im.shape[:2]; y,x=np.mgrid[0:1:h*1j,0:1:w*1j]; m=(im.max(2)<.17)[...,None]*1.; m=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.5)[...,None]; bg=np.array([.17,.115,.075])*(1.35-1.0*np.hypot(x-.25,y-.35))[...,None]; im=im*(1-m)+np.maximum(im,np.clip(bg,.02,1))*m; return oil(curve(im.astype(np.float32),.25),11,ground=(.20,.13,.08),radii=(34,18,9,5,3),sat=1.12)
@pic(.72,'foto','Estudio de busto')
def foto_busto():
    import comps as C
    b=C.rest(C.untag(K.atom('marble_bust_01'))); lo,hi=K.bbox(b); h=hi[1]; im=stage(b,(.30*h,h*.62,2.5*h),(0,h*.52,0),30,1080,1500,(.9,.45,.25),(.02,.02,.02),.16); return photo(bw(np.clip(im*1.25,0,1),.5,g=.03,lift=.025))
# ---------------------------------------------------------------- plates
def paper(h,w,col=(.89,.85,.74),seed=1):
    f=noise(h,w,1.4,seed,2); s=noise(h,w,130,seed+1,3); a=np.ones((h,w,3),np.float32)*np.array(col,np.float32)*(1+.010*f+.018*s)[...,None]; y,x=np.mgrid[0:1:h*1j,0:1:w*1j]; e=np.minimum(np.minimum(x,1-x)*w,np.minimum(y,1-y)*h); a*=(1-.13*np.exp(-e/60)-.03*np.exp(-e/220))[...,None]; r=np.random.default_rng(seed)
    for _ in range(26): cx,cy,q=r.integers(0,w),r.integers(0,h),r.uniform(1.,3.6); cv2.circle(a,(int(cx),int(cy)),int(q),tuple(float(v) for v in np.array(col)*r.uniform(.72,.9)),-1,cv2.LINE_AA)
    return cv2.GaussianBlur(a,(0,0),.6)
def text(a,items):
    """items: (x,y,text,font,size,colour,anchor)"""
    im=Image.fromarray(u8(a)); d=ImageDraw.Draw(im); [d.text((x,y),t,font=F(*f) if isinstance(f,tuple) else f,fill=tuple(int(v*255) for v in c),anchor=an) for x,y,t,f,c,an in items]; return np.asarray(im).astype(np.float32)/255
def plate(asset,sel,name,num,yaw,pitch,scale=1.,seed=1,extra=None):
    import glview as G, src_sheet as SS, comps as C
    W,H=1080,1500; ps=C.untag(K.atom(asset,sel)); lo,hi=K.bbox(ps); V=G.View(W,H); it=[]
    for p in ps: a,m=p.mat.split('/',1); mt=SS.texset(V,a,K.srcmats(a)[m]); mt['foliage']=True; it.append((V.mesh(p.pos,p.nrm,p.uv,p.idx),mt,None))
    c=(lo+hi)/2; y_,p_=math.radians(yaw),math.radians(pitch); D=np.array([math.sin(y_)*math.cos(p_),math.sin(p_),math.cos(y_)*math.cos(p_)]); r=max((hi-lo)[1],(hi-lo)[0]*1.35,(hi-lo)[2]*1.1)*.62/scale; kw=dict(ground=None,L=(-.45,.8,.5),size=(W,H),radius=np.linalg.norm(hi-lo),ortho_r=r); eye=c+D*np.linalg.norm(hi-lo)*3
    im=V.render(it,eye,c,bg=(1,1,1),envI=1.15,**kw).astype(np.float32)/255; k=V.render(it,eye,c,bg=(1,1,1),mode=5,**kw).astype(np.float32).mean(2)/255; k0=V.render(it,eye,c,bg=(0,0,0),**kw).astype(np.float32)/255; al=np.clip(1-np.abs(im-k0).mean(2)*1.0,0,1); V.cleartex()
    col=np.clip(k0/np.maximum(al,1e-3)[...,None],0,1); col=cv2.bilateralFilter(col.astype(np.float32),9,.10,7); col=np.clip(col**.80*1.12,0,1); q=np.floor(col*9+.5)/9; col=col*.55+q*.45; g=cv2.GaussianBlur(col.mean(2),(0,0),1.); e=np.hypot(cv2.Sobel(g,cv2.CV_32F,1,0),cv2.Sobel(g,cv2.CV_32F,0,1)); ea=np.hypot(cv2.Sobel(cv2.GaussianBlur(al,(0,0),.8),cv2.CV_32F,1,0),cv2.Sobel(cv2.GaussianBlur(al,(0,0),.8),cv2.CV_32F,0,1)); ink=np.clip(e*1.5-.07,0,.6)*al+np.clip(ea*.55,0,.75)
    P=paper(H,W,seed=seed); sh=.86+.14*np.clip(noise(H,W,26,seed+9,3)*.5+.5,0,1); o=P*(1-al[...,None])+P*(col*sh[...,None]*1.08)*al[...,None]; o=o*(1-ink[...,None])+np.array([.14,.12,.09],np.float32)*ink[...,None]; o=np.clip(o,0,1); dk=(.20,.16,.12); cv2.rectangle(o,(46,46),(W-46,H-46),dk,2,cv2.LINE_AA); cv2.rectangle(o,(54,54),(W-54,H-54),dk,1,cv2.LINE_AA)
    return dict(a=text(o,[(W/2,H-118,name,('Playfair Display',40,400),dk,'mm'),(W/2,H-78,extra or 'Herbario del Malecón',('Josefin Sans',21,400),dk,'mm'),(W-84,84,f'Lám. {num}',('Lora',26,400),dk,'rm')]),rough=.62,h=noise(H,W,1.4,3,2)*.05,hk=1.5)
@pic(.72,'lamina','Calatea')
def lamina_calatea(): return plate('calathea_orbifolia_01','_a$','Calathea orbifolia','IV',20,16,1.3,1,'Hoja, tallo y cepa  ·  Herbario del Malecón')
@pic(.72,'lamina','Anturio')
def lamina_anturio(): return plate('anthurium_botany_01','~_a$','Anthurium scandens','IX',-15,12,1.42,2)
@pic(.72,'lamina','Helecho')
def lamina_helecho(): return plate('fern_02','_b$','Nephrolepis sp.','XII',30,38,1.28,3,'Fronda completa  ·  Herbario del Malecón')
# ---------------------------------------------------------------- flat prints
def ink_print(draw,W,H,bg,pap=(.90,.87,.79),seed=1,wob=2.2,mis=1.2,rough=.7,border=0):
    """draw(d,W,H): PIL drawing at 2x; edges get a hand-cut wobble, colours a dry-ink mottling"""
    im=Image.new('RGB',(W*2,H*2),tuple(int(v*255) for v in hexf(bg))); d=ImageDraw.Draw(im); draw(d,W*2,H*2); a=cv2.resize(np.asarray(im).astype(np.float32)/255,(W,H),interpolation=cv2.INTER_AREA); nx,ny=noise(H,W,9,seed,3)*wob,noise(H,W,9,seed+1,3)*wob; y,x=np.mgrid[0:H,0:W].astype(np.float32); a=cv2.remap(a,x+nx.astype(np.float32),y+ny.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
    f=noise(H,W,1.3,seed+2,2); s=noise(H,W,60,seed+3,4); k=np.clip((f*.5+s*.55-1.45)*1.6,0,1)[...,None]*.55; a=a*(1+.020*f+.022*s)[...,None]*(1-k)+np.array(pap,np.float32)*k
    if border: P=paper(H,W,pap,seed+7); b=int(border*W); a=np.where(((x>b)&(x<W-b)&(y>b)&(y<H-b))[...,None],a,P)
    return dict(a=np.clip(a,0,1),rough=rough,h=f*.06,hk=1.4)
hexf=lambda h: tuple(int(h[i:i+2],16)/255 for i in(1,3,5)) if isinstance(h,str) else h
@pic(.72,'grabado','Sol de adobe')
def abstracto_sol():
    def dr(d,W,H):
        d.ellipse([W*.24,H*.12,W*.90,H*.12+W*.66],fill='#c8552b'); d.ellipse([W*.34,H*.12+W*.10,W*.80,H*.12+W*.56],fill='#e2a233')
        for i in range(7): w=W*(.96-.12*i); y=H*(.93-.062*i); d.rectangle([W*.06,y-H*.062,W*.06+w*.92,y],fill=('#2b2622','#7a2f22','#2b2622','#b4602f','#2b2622','#8a6b3a','#2b2622')[i])
        for i in range(9): d.rectangle([W*(.09+.095*i),H*.885,W*(.13+.095*i),H*.915],fill='#e9dcc0')
        d.line([(W*.06,H*.965),(W*.94,H*.965)],fill='#2b2622',width=int(W*.008))
    return ink_print(dr,1080,1500,'#e6d7b6',seed=21,border=.06)
@pic(1.5,'grabado','Cerros')
def abstracto_cerros():
    def dr(d,W,H):
        r=random.Random(5); pal=['#8fa3a0','#6f8583','#b8895a','#94532f','#5d2f24','#2c2422']
        d.ellipse([W*.66,H*.10,W*.80,H*.10+W*.14],fill='#e7b24a')
        for i,c in enumerate(pal):
            y0=H*(.34+.11*i); x=-W*.1; pts=[(x,H)];
            while x<W*1.1: st=r.uniform(.05,.13)*W; pts+=[(x+st*.5,y0-r.uniform(.06,.24)*H*(1-.09*i)),(x+st,y0+r.uniform(-.02,.05)*H)]; x+=st
            d.polygon(pts+[(W*1.1,H)],fill=c)
            if i%2: [d.line([(px,py+H*.03*q) for px,py in pts[1:]],fill=pal[(i+2)%6],width=int(H*.004)) for q in range(1,5)]
    return ink_print(dr,1500,1000,'#d9cfb8',seed=31,border=.045)
@pic(1.5,'grabado','Olas')
def abstracto_olas():
    def dr(d,W,H):
        R=W*.075; row=0; y=-R
        while y<H+R*2:
            x=-R*(2 if row%2 else 1)
            while x<W+R*2:
                for k,f in enumerate((1.,.80,.60,.40,.20)): q=R*f; d.ellipse([x-q,y-q,x+q,y+q],fill=('#1f4660','#e9e2cf')[k%2] if (row*7+int(x/R))%5 else ('#1f4660','#d8a43c')[k%2])
                x+=R*2
            y+=R*.52; row+=1
    return ink_print(dr,1500,1000,'#e9e2cf',seed=41,wob=1.6,border=.05)
@pic(.72,'grabado','Cardumen')
def abstracto_peces():
    def dr(d,W,H):
        r=random.Random(8); C=['#17454f','#c4482c','#e0a030','#efe5cd','#26211f']; n=5; m=9; cw,ch=W/n,H/m
        for j in range(m):
            for i in range(n):
                x,y=i*cw,j*ch; f=(i+j)%2; c=C[r.randrange(3)]; b=C[4] if (i*3+j)%4==0 else C[3]; d.rectangle([x,y,x+cw,y+ch],fill=b); X=(lambda t:x+cw*(t if f else 1-t)); Y=lambda t:y+ch*t
                d.polygon([(X(.10),Y(.5)),(X(.26),Y(.22)),(X(.58),Y(.18)),(X(.76),Y(.42)),(X(.92),Y(.18)),(X(.92),Y(.82)),(X(.76),Y(.58)),(X(.58),Y(.82)),(X(.26),Y(.78))],fill=c); d.line([(X(.36),Y(.22)),(X(.36),Y(.78))],fill=b,width=int(cw*.03))
                [d.line([(X(.46+.08*k),Y(.30)),(X(.52+.08*k),Y(.5)),(X(.46+.08*k),Y(.70))],fill=b,width=int(cw*.018)) for k in range(3)]; e=cw*.03; ex,ey=X(.25),Y(.44); d.ellipse([ex-e,ey-e,ex+e,ey+e],fill=b)
    return ink_print(dr,1080,1500,'#efe5cd',seed=51,wob=1.8,border=.05)
@pic(1.5,'textil','Tapiz de listas')
def textil_tapiz():
    A.manta(1536,'pic_tmp',17,('#7c2419','#d09a35','#1c1715','#e4d6b4','#2a5a5c','#9b3f2a','#5b6b3c'),.18); a=cv2.imread(f'{ART}/pic_tmp_albedo.png')[...,::-1].astype(np.float32)/255; n=cv2.imread(f'{ART}/pic_tmp_normal.png')[...,::-1]; [os.remove(f'{ART}/pic_tmp_{k}.png') for k in('albedo','normal','orm')]; return dict(a=a[:1000,:1500],n=n[:1000,:1500],rough=.95)
@pic(.72,'mapa','Plano de Miraflores')
def mapa_miraflores():
    """street map from OpenStreetMap data (ODbL, credited on the print)"""
    W,H=2160,3000; g=lambda f: json.load(open(f'{K.ROOT}/geo/raw/{f}.json'))['elements']; B=g('boundary')[0]; seg=[[(p['lon'],p['lat']) for p in m['geometry']] for m in B['members'] if m.get('geometry')]; b=B['bounds']; la=(b['minlat']+b['maxlat'])/2; lo=(b['minlon']+b['maxlon'])/2; k=math.cos(math.radians(la)); s=min(W*.84/((b['maxlon']-b['minlon'])*k),H*.70/(b['maxlat']-b['minlat'])); X=lambda p:(W/2+(p[0]-lo)*k*s,H*.44-(p[1]-la)*s)
    im=Image.new('RGB',(W,H),(236,226,203)); d=ImageDraw.Draw(im); mk=Image.new('L',(W,H),0); dm=ImageDraw.Draw(mk); L=[list(q) for q in seg]; ring=L.pop(0)      # stitch the boundary ring
    while L:
        for i,q in enumerate(L):
            if q[0]==ring[-1]: ring+=q[1:]; L.pop(i); break
            if q[-1]==ring[-1]: ring+=q[::-1][1:]; L.pop(i); break
        else: break
    dm.polygon([X(p) for p in ring],fill=255); inn=Image.new('RGB',(W,H),(33,58,70)); di=ImageDraw.Draw(inn)
    for e in g('land'):
        t=e.get('tags',{})
        if e.get('geometry') and (t.get('leisure') in('park','garden','pitch') or t.get('landuse') in('grass','recreation_ground')): di.polygon([X((p['lon'],p['lat'])) for p in e['geometry']],fill=(96,124,84))
    w=dict(motorway=15,trunk=13,primary=11,secondary=8,tertiary=6,residential=4,living_street=3,unclassified=3,pedestrian=3,service=1)
    for e in sorted(g('roads'),key=lambda e:w.get(e.get('tags',{}).get('highway',''),0)):
        h=e.get('tags',{}).get('highway','').replace('_link',''); q=w.get(h)
        if q and e.get('geometry'): di.line([X((p['lon'],p['lat'])) for p in e['geometry']],fill=(240,196,92) if q>=8 else (228,220,200),width=q,joint='curve')
    im.paste(inn,(0,0),mk); d.line([X(p) for p in ring+ring[:1]],fill=(33,58,70),width=7,joint='curve'); dk=(33,58,70)
    d.text((W/2,H*.868),'MIRAFLORES',font=F('Josefin Sans',186,700),fill=dk,anchor='mm'); d.text((W/2,H*.915),"LIMA  ·  12°07' S   77°02' O",font=F('Josefin Sans',62,400),fill=dk,anchor='mm'); d.text((W/2,H*.957),'Datos © colaboradores de OpenStreetMap (ODbL)',font=F('Josefin Sans',30,400),fill=(110,110,100),anchor='mm'); d.rectangle([70,70,W-70,H-70],outline=dk,width=5)
    a=cv2.resize(np.asarray(im).astype(np.float32)/255,(1080,1500),interpolation=cv2.INTER_AREA); f=noise(1500,1080,1.4,3,2); return dict(a=a*(1+.012*f+.014*noise(1500,1080,90,4,3))[...,None],rough=.55,h=f*.05,hk=1.3)
def poster(W,H,bg,draw,seed): return ink_print(draw,W,H,bg,seed=seed,wob=.7,rough=.5)
def fitf(d,t,fam,size,w,maxw):
    while size>8 and d.textlength(t,font=F(fam,size,w))>maxw: size*=.96
    return F(fam,size,w)
@pic(.675,'afiche','Vuela sobre la Costa Verde')
def afiche_vuelo():
    def dr(d,W,H):
        for i in range(60): t=i/59; c=tuple(int(a+(b-a)*t) for a,b in zip((239,176,74),(236,222,190))); d.rectangle([0,H*.62*t,W,H*.62*(t+.03)],fill=c)
        d.ellipse([W*.60,H*.30,W*.82,H*.30+W*.22],fill='#f7ead0')
        d.polygon([(0,H*.60),(W,H*.56),(W,H),(0,H)],fill='#2c6f78'); [d.line([(W*(.02+.09*k)%W,H*(.64+.028*(k%7))),(W*(.10+.09*k)%W+W*.05,H*(.64+.028*(k%7)))],fill='#5d9aa0',width=int(W*.004)) for k in range(24)]
        cl=[(W,H*.40),(W*.86,H*.43),(W*.80,H*.47),(W*.66,H*.485),(W*.60,H*.55),(W*.50,H*.58),(W*.47,H*.66),(W*.36,H*.71),(W*.33,H*.80),(W*.22,H*.86),(W*.18,H),(W,H)]; d.polygon(cl,fill='#8a5a3a'); d.polygon([(x+W*.05,y+H*.045) for x,y in cl[:-2]]+[(W*.3,H),(W,H)],fill='#6d4329'); d.polygon([(W,H*.375),(W*.86,H*.405),(W*.80,H*.445),(W*.66,H*.46),(W*.60,H*.525),(W*.60,H*.55),(W*.66,H*.485),(W*.80,H*.47),(W*.86,H*.43),(W,H*.40)],fill='#4d6b3a')
        cx,cy=W*.36,H*.27; R=W*.25; pts=[(cx+R*math.cos(a),cy-R*.62*math.sin(a)) for a in np.linspace(.25,2.89,40)]; pi_=[(cx+R*.93*math.cos(a),cy-R*.42*math.sin(a)+R*.02) for a in np.linspace(2.89,.25,40)]; d.polygon(pts+pi_,fill='#b8321f')
        for q in range(5): a0=.25+2.64*(q+.35)/5; a1=a0+.24; d.polygon([(cx+R*math.cos(a),cy-R*.62*math.sin(a)) for a in np.linspace(a0,a1,8)]+[(cx+R*.93*math.cos(a),cy-R*.42*math.sin(a)+R*.02) for a in np.linspace(a1,a0,8)],fill='#f2e2bd')
        px,py=cx+W*.01,cy+R*.95; [d.line([(cx+R*.93*math.cos(a),cy-R*.42*math.sin(a)),(px,py)],fill='#33261f',width=int(W*.0022)) for a in np.linspace(.3,2.84,9)]; d.ellipse([px-W*.012,py-W*.004,px+W*.012,py+W*.02],fill='#2a211c'); d.polygon([(px-W*.022,py+W*.018),(px+W*.018,py+W*.016),(px+W*.045,py+W*.05),(px-W*.01,py+W*.055)],fill='#2a211c')
        d.text((W*.5,H*.065),'VUELA SOBRE',font=F('Josefin Sans',W*.072,700),fill='#7c2618',anchor='mm'); d.text((W*.5,H*.118),'LA COSTA VERDE',font=F('Anton',W*.115,400),fill='#7c2618',anchor='mm'); d.text((W*.62,H*.93),'VUELA VUELA',font=F('Righteous',W*.075,400),fill='#f4e4bf',anchor='mm'); d.text((W*.62,H*.967),'parapente desde el malecón',font=F('Josefin Sans',W*.034,400),fill='#f4e4bf',anchor='mm')
    return poster(1012,1500,'#efc98a',dr,61)
@pic(.675,'afiche','Feria del libro')
def afiche_feria():
    def dr(d,W,H):
        r=random.Random(3); C=['#c23b22','#e9b23c','#1f5a63','#f3ead6','#2b2a2c']; d.rectangle([0,0,W,H],fill='#f0e4c8'); y=H*.80
        for i in range(11): w=W*r.uniform(.48,.80); h=H*r.uniform(.026,.046); x=W*.5-w/2+W*r.uniform(-.05,.05); c=C[(i*2)%3 if i%4 else 4]; d.rectangle([x,y-h,x+w,y],fill=c); d.rectangle([x+w*.08,y-h*.72,x+w*.10,y-h*.28],fill='#f3ead6'); d.rectangle([x+w*.86,y-h*.72,x+w*.94,y-h*.28],fill='#f3ead6'); y-=h
        # open book taking off like a bird
        cx,cy=W*.50,y-H*.085
        for s in(-1,1):
            for k in range(5): d.polygon([(cx,cy+H*.012*k),(cx+s*W*(.10+.02*k),cy-H*(.075-.012*k)),(cx+s*W*(.33-.015*k),cy-H*(.105-.028*k)),(cx+s*W*(.23-.01*k),cy-H*(.02-.016*k))],fill=C[(k*3+1)%5],outline='#2b2a2c')
        d.text((W*.5,H*.062),'FERIA DEL LIBRO',font=fitf(d,'FERIA DEL LIBRO','Anton',W*.2,400,W*.80),fill='#2b2a2c',anchor='mm'); d.text((W*.5,H*.150),'DEL MALECÓN',font=fitf(d,'DEL MALECÓN','Bebas Neue',W*.12,400,W*.46),fill='#c23b22',anchor='mm'); d.rectangle([0,H*.835,W,H],fill='#1f5a63'); d.text((W*.5,H*.880),'del 17 de julio al 2 de agosto',font=F('Playfair Display',W*.058,700),fill='#f3ead6',anchor='mm'); d.text((W*.5,H*.935),'Librería El Pelícano Lector',font=F('Josefin Sans',W*.044,700),fill='#e9b23c',anchor='mm'); d.text((W*.5,H*.966),'ingreso libre',font=F('Josefin Sans',W*.032,400),fill='#f3ead6',anchor='mm')
    return poster(1012,1500,'#f0e4c8',dr,71)
@pic(.675,'afiche','Café Neblina')
def afiche_cafe():
    def dr(d,W,H):
        d.rectangle([0,0,W,H],fill='#1e3230'); d.ellipse([W*.18,H*.17,W*.82,H*.17+W*.64],fill='#d9a13a')
        for i,(c,a) in enumerate((('#7d8f7c',.40),('#4f6b5d',.47),('#2f4a42',.54))): r=random.Random(20+i); pts=[(0,H*.80)]; x=0
        r=random.Random(4)
        for i,c in enumerate(('#93a08a','#647d69','#3c5a4d')):
            pts=[(0,H*.72)]; x=0
            while x<=W: pts.append((x,H*(.40+.065*i)-H*.07*abs(math.sin(x/W*3.1*(1.3+i*.7)+i*1.7))-r.uniform(0,.012)*H)); x+=W/26
            d.polygon(pts+[(W,H*.72)],fill=c)
        cx=W*.5; y0,y1=H*.535,H*.725; d.polygon([(cx-W*.25,y0),(cx+W*.25,y0),(cx+W*.17,y1),(cx-W*.17,y1)],fill='#f1e6cc'); d.ellipse([cx-W*.25,y0-H*.028,cx+W*.25,y0+H*.028],fill='#f1e6cc'); d.ellipse([cx-W*.225,y0-H*.021,cx+W*.225,y0+H*.021],fill='#3a2015'); d.arc([cx+W*.17,y0+H*.022,cx+W*.34,y0+H*.13],250,120,fill='#f1e6cc',width=int(W*.026)); d.ellipse([cx-W*.31,y1-H*.012,cx+W*.31,y1+H*.030],fill='#c9b48c')
        for k in(-1,0,1): d.line([(cx+k*W*.075+W*.022*math.sin(t*7+k),y0-H*.04-t*H*.13) for t in np.linspace(0,1,40)],fill='#f1e6cc',width=int(W*.010),joint='curve')
        d.text((cx,H*.085),'CAFÉ NEBLINA',font=fitf(d,'CAFÉ NEBLINA','Abril Fatface',W*.2,400,W*.84),fill='#f1e6cc',anchor='mm'); d.text((cx,H*.835),'tostado en altura,',font=F('Lobster',W*.082,400),fill='#d9a13a',anchor='mm'); d.text((cx,H*.888),'servido con garúa',font=F('Lobster',W*.082,400),fill='#d9a13a',anchor='mm'); d.text((cx,H*.952),'TOSTADURÍA MALECÓN  ·  DESDE 1974',font=F('Josefin Sans',W*.036,700),fill='#f1e6cc',anchor='mm')
    return poster(1012,1500,'#1e3230',dr,81)
@pic(.675,'afiche','Cineclub La Garúa')
def afiche_cine():
    def dr(d,W,H):
        d.rectangle([0,0,W,H],fill='#16181c'); cx,cy=W*.20,H*.80; d.polygon([(cx,cy-W*.02),(W*1.05,H*.18),(W*1.05,H*.74),(cx,cy+W*.05)],fill='#e8d9b0'); d.polygon([(cx,cy),(W*1.05,H*.27),(W*1.05,H*.60)],fill='#f7efd6')
        ex,ey,R=W*.72,H*.435,W*.19; d.polygon([(ex-R*1.55,ey)]+[(ex-R*1.55*math.cos(t),ey-R*.95*math.sin(t)) for t in np.linspace(.05,3.09,40)]+[(ex+R*1.55*math.cos(t),ey+R*.80*math.sin(t)) for t in np.linspace(.05,3.09,40)],fill='#f7efd6',outline='#16181c'); d.line([(ex-R*1.55*math.cos(t),ey-R*.95*math.sin(t)) for t in np.linspace(0,3.14,50)],fill='#16181c',width=int(W*.018)); d.ellipse([ex-R*.70,ey-R*.70,ex+R*.70,ey+R*.70],fill='#b13322'); d.ellipse([ex-R*.36,ey-R*.36,ex+R*.36,ey+R*.36],fill='#16181c'); d.ellipse([ex-R*.30,ey-R*.34,ex-R*.08,ey-R*.12],fill='#f7efd6')
        for ox,oy,q in((-.02,-.075,.095),(.115,-.055,.070)): x,y=cx+W*ox,cy+W*oy-W*.05; d.ellipse([x-W*q,y-W*q,x+W*q,y+W*q],fill='#b13322'); [d.ellipse([x+W*q*.55*math.cos(a)-W*q*.18,y+W*q*.55*math.sin(a)-W*q*.18,x+W*q*.55*math.cos(a)+W*q*.18,y+W*q*.55*math.sin(a)+W*q*.18],fill='#16181c') for a in np.arange(5)*1.2566]
        d.rectangle([cx-W*.13,cy-W*.025,cx+W*.12,cy+W*.13],fill='#b13322'); d.rectangle([cx+W*.12,cy,cx+W*.17,cy+W*.07],fill='#8a2719'); d.text((W*.06,H*.048),'CINECLUB',font=F('Bebas Neue',W*.105,400),fill='#e8d9b0',anchor='lm'); d.text((W*.06,H*.142),'LA GARÚA',font=F('Bebas Neue',W*.21,400),fill='#b13322',anchor='lm'); d.text((W*.94,H*.925),'ciclo de cine mudo con piano en vivo',font=F('Josefin Sans',W*.042,400),fill='#e8d9b0',anchor='rm'); d.text((W*.94,H*.962),'jueves  ·  8 p.m.  ·  Sala Tres Marías',font=F('Josefin Sans',W*.038,700),fill='#e8d9b0',anchor='rm')
    return poster(1012,1500,'#16181c',dr,91)
@pic(.675,'afiche','Noche criolla')
def afiche_criolla():
    def dr(d,W,H):
        d.rectangle([0,0,W,H],fill='#b5301f')
        for i in range(24): a=i/24*2*math.pi; d.polygon([(W*.5,H*.50),(W*.5+W*1.2*math.cos(a),H*.50+W*1.2*math.sin(a)),(W*.5+W*1.2*math.cos(a+.13),H*.50+W*1.2*math.sin(a+.13))],fill='#c6432b')
        cx=W*.5; d.ellipse([cx-W*.235,H*.545,cx+W*.235,H*.545+W*.44],fill='#d99a3d'); d.ellipse([cx-W*.175,H*.43,cx+W*.175,H*.43+W*.33],fill='#d99a3d'); d.rectangle([cx-W*.13,H*.53,cx+W*.13,H*.62],fill='#d99a3d'); d.ellipse([cx-W*.075,H*.545,cx+W*.075,H*.545+W*.15],fill='#2a1712'); d.rectangle([cx-W*.030,H*.20,cx+W*.030,H*.555],fill='#3b2018'); d.rectangle([cx-W*.052,H*.145,cx+W*.052,H*.205],fill='#3b2018'); [d.rectangle([cx-W*.030,H*(.225+.0265*k),cx+W*.030,H*(.227+.0265*k)],fill='#d8c79a') for k in range(12)]; d.rectangle([cx-W*.085,H*.705,cx+W*.085,H*.718],fill='#3b2018'); [d.line([(cx+W*(.0085*(k-2.5)),H*.16),(cx+W*(.012*(k-2.5)),H*.71)],fill='#f3e6c4',width=int(W*.0026)) for k in range(6)]
        for sx,a in((-1,28),(1,-28)): b=Image.new('RGBA',(int(W*.2),int(H*.2)));
        d.text((cx,H*.075),'NOCHE CRIOLLA',font=fitf(d,'NOCHE CRIOLLA','Alfa Slab One',W*.2,400,W*.88),fill='#f6e3b4',anchor='mm'); d.rectangle([0,H*.875,W,H],fill='#2a1712'); d.text((cx,H*.915),'Peña La Yapita  ·  viernes y sábado',font=F('Lora',W*.050,700),fill='#f6e3b4',anchor='mm'); d.text((cx,H*.957),'cajón, guitarra y buena jarana',font=F('Caveat',W*.062,700),fill='#e7a94a',anchor='mm')
    return poster(1012,1500,'#b5301f',dr,101)
# ---------------------------------------------------------------- frames -> default picture (see mats.py) and output
LAND=['picture_frame_a','picture_frame_d']; PORT=['picture_frame_b','picture_frame_c','picture_frame_e','picture_frame_f','ph:picture_frame_table']
def make(n):
    f,asp,kind,title=PIC[n]; d=f(); a=np.clip(d['a'],0,1); Z=lambda x: cv2.resize(x,(S,S),interpolation=cv2.INTER_AREA); h=d.get('h')
    if d.get('n') is not None: nn=Z(d['n'])
    elif h is not None: hh=Z(np.asarray(h,np.float32)); nn=nrm(hh,d.get('hk',2.)*1.);
    else: nn=np.full((8,8,3),(128,128,255),np.uint8)
    ao=np.ones((S,S),np.float32); ro=np.full((S,S),d.get('rough',.6),np.float32)
    if h is not None and kind=='oleo': ro=np.clip(ro+.12*(1-np.clip(Z(np.asarray(h,np.float32)),0,1)),0,1)
    A.save('pic_'+n,albedo=u8(Z(a.astype(np.float32))),normal=nn,orm=A.orm(ao,ro,np.zeros((S,S)))); return n
def index(): return [dict(id=n,set=f'tex/props_ph/art/{n}.gtex',aspect=v[1],kind=v[2],title=v[3],fits=LAND if v[1]>1 else PORT) for n,v in PIC.items()]
def jobs(): return [dict(out=f'tex/props_ph/art/{n}.gtex',albedo=f'{ART}/pic_{n}_albedo.png',normal=f'{ART}/pic_{n}_normal.png',arm=f'{ART}/pic_{n}_orm.png',size=S) for n in PIC]
if __name__=='__main__':
    import multiprocessing as mp; A.fonts(); L=sys.argv[1:] or list(PIC)
    with mp.get_context('spawn').Pool(min(5,len(L))) as P:
        for n in P.imap_unordered(make,L): print(n,flush=True)
    json.dump(index(),open(f'{ART}/pics.json','w'),indent=1,ensure_ascii=False)
