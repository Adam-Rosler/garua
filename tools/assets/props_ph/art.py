"""Original procedural textures for props_ph (books atlas, soil, plaster, crate liner, pictures).  python art.py  -> assets_src/props_ph/_art/*.png   (all artwork, titles and authors are invented)"""
import os, math, random, numpy as np, cv2, urllib.request, urllib.parse, re
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../..'); OUT=ROOT+'/assets_src/props_ph/_art'; FD=ROOT+'/assets_src/props_ph/_fonts'; os.makedirs(OUT,exist_ok=True); os.makedirs(FD,exist_ok=True)
FAMS={'Oswald':(400,600),'Bebas Neue':(400,),'Anton':(400,),'Barlow Condensed':(400,600,800),'Lobster':(400,),'Playfair Display':(400,700,900),'Abril Fatface':(400,),'Alfa Slab One':(400,),'Permanent Marker':(400,),'Caveat':(400,700),'Lora':(400,700),'Rubik':(400,700,900),'Libre Baskerville':(400,700),'Righteous':(400,),'Merriweather':(400,900),'DM Serif Display':(400,),'Josefin Sans':(400,700),'Archivo Black':(400,),'Overpass':(400,700,900),'Share Tech Mono':(400,),'Kaushan Script':(400,),'Rye':(400,),'Pacifico':(400,),'Bangers':(400,),'Bowlby One':(400,),'Passion One':(400,700),'Yellowtail':(400,),'Saira Stencil One':(400,),'Cinzel':(400,700),'Great Vibes':(400,),'Racing Sans One':(400,),'Fredoka':(400,600),'Special Elite':(400,),'Homemade Apple':(400,),'Orbitron':(400,700),'Sedgwick Ave Display':(400,),'Rock Salt':(400,),'Noto Sans':(400,700),'VT323':(400,)}
def fonts():
    """OFL fonts from Google Fonts (cached)"""
    for f,ws in FAMS.items():
        for w in ws:
            p=f'{FD}/{f.replace(" ","")}-{w}.ttf'
            if os.path.exists(p): continue
            get=lambda u: urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-pipeline/1.0'}),timeout=60).read()
            css=get('https://fonts.googleapis.com/css2?family=%s:wght@%d'%(urllib.parse.quote_plus(f),w)).decode(); open(p,'wb').write(get(re.findall(r'url\((https:[^)]+\.ttf)\)',css)[-1]))
def F(f,s,w=None):
    w=w or FAMS[f][0]; return ImageFont.truetype(f'{FD}/{f.replace(" ","")}-{w}.ttf',int(s))
def noise(h,w,s,seed,oct=4,tile=True):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32); a=1
    for i in range(oct): q=max(1,s/2**i); n=gaussian_filter(r.standard_normal((h,w)).astype(np.float32),q,mode='wrap'); o+=a*n/max(n.std(),1e-6); a*=.55
    return (o-o.mean())/o.std()
def u8(a): return (np.clip(a,0,1)*255+.5).astype(np.uint8)
def nrm(h,k):
    """height (0..1) -> OpenGL normal map, k = height range in texels"""
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*.5*k; n=np.stack([-gx,gy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); return u8(n*.5+.5)
def save(n,**m):
    for k,a in m.items(): cv2.imwrite(f'{OUT}/{n}_{k}.png',a[...,::-1] if a.ndim==3 else a)
def orm(ao,rough,metal): return u8(np.stack([ao,rough,metal],-1))
# ------------------------------------------------------------------ books
TIT=['La garúa y otros cuentos','Cuaderno del malecón','El último tranvía','Mareas de invierno','Cocina de la costa','Historia mínima del pisco','Los gallinazos del barrio','Vientos del sur','Atlas de aves marinas','El faro apagado','Manual de carpintería','Gramática práctica','Álgebra elemental','La casa de los ficus','Poemas del desierto','Crónicas del puerto','Diccionario de quechua','Jardines secos','Economía sin miedo','El libro de los ceviches','Ajedrez para todos','Física general II','Cuando duerme la ciudad','Las tres orillas','Geología de la costa','Arquitectura en adobe','Navegar a vela','Breve historia del sol','La vecina del 302','El arte de volar','Cartas desde Barranco','Música criolla','Anatomía humana','Perú: rutas y caminos','Los hijos de la niebla','El perro peregrino','Noches de anticucho','Derecho civil I','Fotografía básica','Mitos del mar','Plantas de interior','Contabilidad 1','El silencio del Pacífico','Las hormigas rojas','Teatro reunido','Ríos profundos y secos','Bordados del altiplano','La señora del quiosco','Sueños de arena','Cien recetas con papa','Cuentos para el viento','Historia del tejido','Matemática 5','Memorias de un guardián','El reloj de la plaza','La ola perfecta','Surcos y semillas','Ciudades invencibles','Química orgánica','El viaje de Milka','Pintores del puerto','Retratos en sepia','Trenes de altura','Viaje al Colca']
AUT=['R. Balta','C. Ormeño','I. Quispe','L. Zevallos','M. Ibárcena','E. Tapia','J. Manrique','S. Arce','P. Urrutia','N. Cárdenas','A. Loayza','V. Pinedo','T. Salas','D. Yauri','H. Camino','O. Bellido']
PAL=[('#7a1f1a','#e9d8a6'),('#143d59','#f4e9cd'),('#2f4a2b','#e8dcc0'),('#c98a1b','#2a1a0c'),('#e8e0cf','#7b2d1b'),('#222222','#d9b45b'),('#8c3b1e','#f6ead2'),('#4b2e4f','#efdcc6'),('#d7c9a7','#1d3b3a'),('#0f5257','#f1c453'),('#b0413e','#fff4e0'),('#efe6d2','#23395b'),('#37312b','#c9b18a'),('#5f7f6a','#fbf3df'),('#a3b8c2','#22303c'),('#f2efe6','#a02c2c'),('#6b4a2b','#f0dfb8'),('#1f2a44','#e6b35a')]
def hexc(h): return tuple(int(h[i:i+2],16) for i in(1,3,5))
def books(S=2048):
    fonts(); R=random.Random(7); im=Image.new('RGB',(S,S),(230,222,205)); cw=S//32; sh=int(S*.3125); ht=np.zeros((S,S),np.float32); gloss=np.full((S,S),.62,np.float32); spec=[]
    for k in range(64):
        c,r=k%32,k//32; bg,fg=PAL[R.randrange(len(PAL))]; st=R.randrange(6); fam=R.choice(['Oswald','Barlow Condensed','Playfair Display','Lora','Merriweather','Josefin Sans','DM Serif Display','Bebas Neue','Libre Baskerville']); t=TIT[k]; a=AUT[R.randrange(16)]; spec.append((bg,fg,fam,t,a,st)); T=Image.new('RGB',(sh,cw),hexc(bg)); d=ImageDraw.Draw(T)
        if st in(0,3):
            for x in(.045,.06,.94,.955): d.line([(sh*x,0),(sh*x,cw)],fill=hexc(fg),width=3)
        if st==1: d.rectangle([0,0,sh*.16,cw],fill=hexc(fg))
        if st==2: d.rectangle([sh*.12,cw*.10,sh*.74,cw*.90],outline=hexc(fg),width=2)
        if st==4: d.rectangle([sh*.80,0,sh,cw],fill=tuple(int(v*.55) for v in hexc(bg)))
        z=cw*.56
        while True:
            f=F(fam,z); w=d.textlength(t if fam!='Bebas Neue' else t.upper(),font=f)
            if w<sh*.56 or z<14: break
            z*=.94
        tx=t.upper() if fam in('Bebas Neue','Oswald') else t; d.text((sh*.19,cw*.5),tx,font=f,fill=hexc(fg),anchor='lm'); fa=F('Barlow Condensed',cw*.34,600); d.text((sh*.79,cw*.5),a,font=fa,fill=hexc(fg) if st!=4 else hexc(fg),anchor='lm' if st!=4 else 'rm') if st!=4 else d.text((sh*.90,cw*.5),a.split()[-1][:7],font=F('Barlow Condensed',cw*.30,600),fill=hexc(fg),anchor='mm')
        if st!=4: d.ellipse([sh*.955-7,cw*.5-7,sh*.955+7,cw*.5+7],outline=hexc(fg),width=2) if st in(1,2,5) else None
        s=T.rotate(-90,expand=True); im.paste(s,(c*cw,r*sh)); gloss[r*sh:(r+1)*sh,c*cw:(c+1)*cw]=R.choice((.42,.55,.72,.8))
    W,H=S//8,int(S*.17578)
    for k in range(16):
        bg,fg,fam,t,a,st=spec[k]; x0,y0=(k%8)*W,int(S*.625)+(k//8)*H; T=Image.new('RGB',(W,H),hexc(bg)); d=ImageDraw.Draw(T); rr=random.Random(k*13+1); g=hexc(fg); m=k%8
        if m==0: # waves
            for i in range(9): y=H*(.40+.055*i); d.line([(x,y+math.sin(x/W*6.28*1.5+i*.6)*H*.018) for x in range(0,W,3)],fill=g,width=3)
        elif m==1: d.ellipse([W*.25,H*.36,W*.75,H*.36+W*.5],fill=g); d.rectangle([W*.08,H*.62,W*.92,H*.66],fill=hexc(bg))
        elif m==2:
            for i in range(5): d.polygon([(W*(.02+.2*i),H*.82),(W*(.12+.2*i),H*(.45+.1*rr.random())),(W*(.22+.2*i),H*.82)],outline=g,width=3)
        elif m==3:
            for i in range(6):
                for j in range(5): d.rectangle([W*(.14+.125*i),H*(.42+.085*j),W*(.14+.125*i)+W*.09,H*(.42+.085*j)+W*.09],fill=g if (i*j+i)%3 else None,outline=g)
        elif m==4: [d.arc([W*.5-r_,H*.60-r_,W*.5+r_,H*.60+r_],180,360,fill=g,width=4) for r_ in range(12,int(W*.42),14)]
        elif m==5: # bird
            for q in range(4): x,y=W*(.2+.18*q),H*(.45+.09*(q%2)); d.arc([x-26,y-14,x,y+14],200,340,fill=g,width=4); d.arc([x,y-14,x+26,y+14],200,340,fill=g,width=4)
        elif m==6: d.rectangle([W*.12,H*.40,W*.88,H*.82],outline=g,width=5); d.line([(W*.12,H*.40),(W*.88,H*.82)],fill=g,width=3); d.line([(W*.88,H*.40),(W*.12,H*.82)],fill=g,width=3)
        else:
            for i in range(60): x,y=rr.uniform(.1,.9)*W,rr.uniform(.42,.84)*H; q=rr.uniform(2,8); d.ellipse([x-q,y-q,x+q,y+q],fill=g)
        words=t.split(); lines=['']; f=F(fam,H*.085)
        for w in words:
            if d.textlength((lines[-1]+' '+w).strip(),font=f)>W*.84: lines.append(w)
            else: lines[-1]=(lines[-1]+' '+w).strip()
        for i,l in enumerate(lines[:3]): d.text((W*.5,H*(.12+.095*i)),l,font=f,fill=g,anchor='mm')
        d.text((W*.5,H*.92),a,font=F('Barlow Condensed',H*.055,600),fill=g,anchor='mm'); im.paste(T,(x0,y0)); gloss[y0:y0+H,x0:x0+W]=.5
    A=np.asarray(im).astype(np.float32)/255
    pg=slice(int(S*.9766),S); r=np.random.default_rng(1); A[pg]=np.array([.86,.80,.68])*(.84+.16*r.random((A[pg].shape[0],1,1)))*(.95+.05*r.random((A[pg].shape[0],S,1))); gloss[pg]=.92; ht[pg]=r.random((A[pg].shape[0],1))
    # wear: rubbed edges at head/tail of the spine, dust, sun fade
    n=noise(S,S,18,3); f=noise(S,S,2.2,4); v=np.zeros((S,S),np.float32)
    for r_ in range(2): y=np.arange(sh)/sh; e=np.maximum(np.exp(-y/.012),np.exp(-(1-y)/.012)); v[r_*sh:(r_+1)*sh]=e[:,None]
    x=(np.arange(S)%cw)/cw; e=np.maximum(np.exp(-x/.05),np.exp(-(1-x)/.05)); v[:2*sh]=np.maximum(v[:2*sh],e[None]*.6); w=np.clip(v*1.2+.35*n*v+.15*f*v-.25,0,1)[...,None]*.6; A=A*(1-w)+np.array([.70,.62,.50])*w; A*=(1+.035*n+.018*f)[...,None]; ht+=.12*f
    save('books',albedo=u8(A),normal=nrm(gaussian_filter(ht,.6),.55),orm=orm(np.ones((S,S)),np.clip(gloss+.06*n+.03*f+.2*w[...,0],0,1),np.zeros((S,S))))
def soil(S=512):
    a=noise(S,S,14,1); b=noise(S,S,3,2,3); c=noise(S,S,1.2,5,2); h=np.clip(.5+.13*a+.12*b+.07*c,0,1); r=np.random.default_rng(3); A=np.array([.115,.080,.055])*(.62+.85*h[...,None])*(1+.10*c[...,None]); h2=h.copy()
    for i in range(420): # bark chips, perlite, pebbles
        x,y=r.integers(0,S,2); q=r.uniform(1.5,6); col=(np.array([.26,.16,.09]) if i%7 else np.array([.62,.58,.50]))*r.uniform(.7,1.1); m=np.zeros((S,S),np.uint8); cv2.ellipse(m,(int(x),int(y)),(int(q)+1,int(q*r.uniform(.35,.9))+1),r.uniform(0,180),0,360,255,-1); k=(m>0); A[k]=col*(.8+.4*h[k][:,None]); h2[k]+=.18
    save('soil',albedo=u8(A**(1/1.0)),normal=nrm(gaussian_filter(h2,.7),7),orm=orm(np.clip(.35+.9*h,0,1),np.full((S,S),.95),np.zeros((S,S))))
def plaster(S=1024):
    """painted plinth: roller texture, a few faint scuffs"""
    a=noise(S,S,90,11); b=noise(S,S,7,12,3); c=noise(S,S,1.4,13,2); d=noise(S,S,30,15,3); A=np.array([.80,.79,.765])*(1+.010*a+.006*b)[...,None]; h=.5+.055*b+.02*c; sc=np.zeros((S,S),np.float32); r=np.random.default_rng(2)
    for i in range(11): x,y=r.integers(0,S,2); L=r.uniform(16,80); t=r.uniform(0,6.28); cv2.line(sc,(int(x),int(y)),(int(x+L*math.cos(t)),int(y+L*math.sin(t))),float(r.uniform(.12,.4)),1,cv2.LINE_AA)
    sc=cv2.GaussianBlur(sc,(0,0),.8); A=A*(1-.10*sc[...,None])*(1-.035*np.clip(d-.9,0,1))[...,None]
    save('plaster',albedo=u8(A),normal=nrm(h-.10*sc,1.8),orm=orm(np.ones((S,S)),np.clip(.58+.04*a+.03*b+.1*sc,0,1),np.zeros((S,S))))
def linen(S=1024):
    """washed cotton sheet: plain weave + soft creases (tiles)"""
    y,x=np.mgrid[0:S,0:S]/S; n=320; w=.5+.25*np.sin(x*2*np.pi*n)*np.sin(y*2*np.pi*n)+.12*np.sign(np.sin(x*np.pi*n)*np.sin(y*np.pi*n)); a=noise(S,S,120,31,3); b=noise(S,S,26,32,4); q=noise(S,S,60,33,3); cre=np.exp(-np.abs(q)/.10)*np.clip(noise(S,S,140,34,2),0,2)*.5+np.exp(-np.abs(noise(S,S,44,35,3))/.07)*np.clip(noise(S,S,120,36,2)-.3,0,2)*.35; cre=gaussian_filter(cre,2.2,mode='wrap')
    A=np.array([.80,.785,.745])*(1+.018*a+.010*b+.03*(w-.5)-.05*np.clip(cre,0,1))[...,None]; h=.10*w+.55*cre+.35*b/6+.8*a/6
    save('linen',albedo=u8(A),normal=nrm(h,9),orm=orm(np.clip(.98-.12*np.clip(cre,0,1),0,1),np.clip(.88+.03*b,0,1),np.zeros((S,S))))
def _weave(S,n,amp=.03):
    y,x=np.mgrid[0:S,0:S]/S; return amp*(np.sin(x*2*np.pi*n)*np.sin(y*2*np.pi*n)+.5*np.sign(np.sin(x*np.pi*n)*np.sin(y*np.pi*n)))
def duvet(S=1024,name='duvet',col=(.80,.785,.745),stripe=None):
    """duvet cover: folds from the CC0 bed scan (Poly Haven GothicBed_01) under our own cotton"""
    d=ROOT+'/assets_src/props_ph/ph/GothicBed_01/textures/GothicBed_01_'; n=cv2.imread(d+'nor_gl_2k.jpg')[...,::-1]; N=n.shape[0]; b=[int(v*N) for v in(.570,.556,1.,1.)]; n=cv2.resize(n[b[1]:b[3],b[0]:b[2]],(S,S),interpolation=cv2.INTER_CUBIC).astype(np.float32)/127.5-1
    a=noise(S,S,120,31,3); q=noise(S,S,30,36,3); w=_weave(S,300); A=np.array(col)[None,None]*(1+.018*a+.012*q+w)[...,None]
    if stripe: 
        x=(np.arange(S)/S*11)%1; m=((x>.44)&(x<.56))|((x>.30)&(x<.325))|((x>.675)&(x<.70)); A=np.where(m[None,:,None] if 0 else m[:,None,None],np.array(stripe)*(1+.02*a+w)[...,None],A)
    slope=np.clip(-(n[...,1])*.25-(n[...,0])*.1,-.15,.10); A=A*(1+slope)[...,None]; det=nrm(w*3,1.2).astype(np.float32)/127.5-1; n[...,:2]+=det[...,:2]; n/=np.linalg.norm(n,axis=-1,keepdims=True); save(name,albedo=u8(A),normal=u8(n*.5+.5),orm=orm(np.clip(1+slope*1.5,0,1),np.full((S,S),.90),np.zeros((S,S))))
def duvet_azul(): duvet(name='duvet_azul',col=(.30,.37,.45),stripe=(.72,.71,.67))
MOT=['00100 01110 11011 01110 00100','10001 01010 00100 01010 10001','11100 00110 00011 00110 11100','00100 01010 10101 01010 00100','11011 10001 00100 10001 11011','10101 01110 11011 01110 10101']
def manta(S=1024,name='manta',seed=4,pal=('#6d1a1c','#c98a22','#1d1512','#dccfae','#1c5450','#8e2547','#37451f'),plain=0):
    """handwoven warp-faced blanket: stripes and small geometric bands, 1 texture = 1 m (tiles)"""
    r=random.Random(seed); c=[np.array(hexc(p))/255. for p in pal]; th=4; n=S//th; W=np.zeros((n,n,3),np.float32); y=0; base=c[0]
    while y<n:
        k=r.random(); 
        if k<plain or y==0: h=min(r.choice((18,26,34)),n-y); W[y:y+h]=base; y+=h
        elif k<.62:   # fine stripes
            for _ in range(r.choice((3,5,7))):
                h=r.choice((1,1,2,3)); W[y:y+h]=c[r.randrange(len(c))]; y+=h
                if y>=n: break
        else:         # patterned band
            m=np.array([[int(q) for q in row] for row in r.choice(MOT).split()]); f,b=r.sample(range(len(c)),2); g=np.pad(m,((1,1),(0,1))); g=np.repeat(np.repeat(g,2,0),2,1); h=min(g.shape[0],n-y); t=np.tile(g,(1,n//g.shape[1]+1))[:h,:n]; W[y:y+h]=np.where(t[...,None]>0,c[f],c[b]); y+=h
    A=np.repeat(np.repeat(W,th,0),th,1); yy,xx=np.mgrid[0:S,0:S]; rib=.5+.5*np.cos(yy*2*np.pi/th); tw=.5+.5*np.cos((xx+yy*2)*2*np.pi/8); a=noise(S,S,70,seed+50,3); f=noise(S,S,1.6,seed+51,2); thr=np.random.default_rng(seed).normal(0,.06,(S//th,1)); thr=np.repeat(np.repeat(thr,th,0),S,1); h=.6*rib+.3*tw+.10*f
    A=A*(.74+.26*rib)[...,None]*(1+.05*a+.05*f+thr+.05*tw)[...,None]; g=A.mean(2,keepdims=True); A=A*.93+g*.07; save(name,albedo=u8(A),normal=nrm(h,1.5),orm=orm(np.clip(.78+.22*rib,0,1),np.full((S,S),.95),np.zeros((S,S))))
def manta_gris(): manta(name='manta_gris',seed=9,pal=('#5b5a55','#b9b19c','#23211f','#8d8673','#7a2a22','#3d4a52','#d6cdb6'),plain=.38)
def iron_black(S=512):
    """black enamelled cast iron with rubbed edges"""
    a=noise(S,S,50,41); b=noise(S,S,4,42,3); c=noise(S,S,14,43,4); m=np.clip((c-1.55)*2.5,0,1); A=np.array([.040,.040,.042])[None,None]*(1+.10*a+.07*b)[...,None]; A=A*(1-m[...,None])+np.array([.20,.185,.17])*m[...,None]
    save('iron_black',albedo=u8(A),normal=nrm(.5+.07*b-.10*m,2.2),orm=orm(np.ones((S,S)),np.clip(.40+.05*a+.05*b+.10*m,0,1),m*.9))
def crate_liner(S=256):
    a=noise(S,S,10,21); b=noise(S,S,2,22,3); A=np.array([.23,.20,.15])*(1+.25*a+.18*b)[...,None]; save('crate_liner',albedo=u8(np.clip(A,0.02,1)),normal=nrm(.5+.2*b,3),orm=orm(np.full((S,S),.45),np.full((S,S),.93),np.zeros((S,S))))
def laptop(S=1024):
    """what the old notebook shows: a text mode spreadsheet, 80 x 26 cells of 10 x 25 pixels, drawn pixel by pixel like the machine would (own design, invented program)"""
    fonts(); f=F('VT323',25); cw,ch=10,25; W,H=80*cw,26*ch; im=Image.new('RGB',(W,H),(20,34,120)); d=ImageDraw.Draw(im); d.fontmode='1'; G,C,Y,K,R,N=(196,202,208),(96,204,212),(236,216,96),(10,12,20),(240,126,112),(110,122,150)
    def t(c,r,s,col=G,bg=None):
        if bg: d.rectangle([c*cw,r*ch,(c+len(s))*cw-1,r*ch+ch-1],fill=bg)
        for q in s:
            if q!=' ': d.text((c*cw,r*ch+20),q,font=f,fill=col,anchor='ls')
            c+=1
    num=lambda v:f'{v:,.2f}'.replace(',',' ')
    L=[('Alquiler','01/07',1450,1450),('Luz','05/07',96,103.4),('Agua','08/07',42,39.8),('Teléfono','10/07',65,65),('Mercado','semanal',620,688.5),('Pasajes','diario',180,171),('Colegio','02/07',380,380),('Botica','variable',60,84.2),('Pan','diario',75,78),('Cine y cebiche','sábado',120,165),('Regalo tía Pocha','23/07',50,62.5)]
    P,Q,n=sum(q[2] for q in L),sum(q[3] for q in L),len(L)
    t(0,0,'  Archivo  Editar  Celda  Fórmula  Ver  Ayuda'.ljust(80),K,G); t(63,0,'TOTORA CALC 3.1',(150,20,20),G); t(0,1,f'  D{n+3}: =SUMA(D3:D{n+2})'.ljust(80),K,C)
    t(0,2,' '*80,K,N); [t(i,2,q,K) for i,q in((14,'A'),(32,'B'),(45,'C'),(58,'D'),(69,'E'))]; [t(0,2+i,f'{i:3d}',K,N) for i in range(1,23)]
    t(5,3,'PRESUPUESTO DE LA CASA',Y); t(30,3,'JULIO',Y); t(5,4,'GASTO',C); t(30,4,'FECHA',C); t(42,4,'PREVISTO',C); t(59,4,'REAL',C); t(68,4,'SALDO',C)
    for y in(5*ch-1,(5+n)*ch-1): d.line([(5*cw,y),(73*cw,y)],fill=C)
    for i,(a,b,p,q) in enumerate(L): r=5+i; t(5,r,a); t(30,r,b); t(40,r,num(p).rjust(10)); t(53,r,num(q).rjust(10)); t(63,r,num(p-q).rjust(10),R if p<q else G)
    r=5+n; t(5,r,'TOTAL S/',Y); t(40,r,num(P).rjust(10),Y); t(53,r,num(Q).rjust(10),K,G); t(63,r,num(P-Q).rjust(10),R); r+=2; t(5,r,'¿En qué se nos va la plata?',C)
    for i,(a,b,p,q) in enumerate(sorted(L[1:],key=lambda z:-z[3])[:5]): r+=1; t(5,r,a[:16]); w=int(q/700*400); d.rectangle([24*cw,r*ch+4,24*cw+w,r*ch+20],fill=(Y,C,(120,200,120),R,G)[i]); t(24+(w+18)//cw,r,f'{q/Q*100:.0f} %')
    t(0,25,' '*80,K,G); c=1
    for k,q in(('F1','Ayuda'),('F2','Grabar'),('F3','Abrir'),('F5','Ir a'),('F9','Calcular'),('F10','Salir')): t(c,25,k,(150,20,20)); t(c+len(k)+1,25,q,K); c+=len(k)+len(q)+4
    t(73,25,'LISTO',(20,90,30)); A=np.asarray(im).astype(np.float32)/255
    g=A.mean(2); A=A+.05*(g.mean(0)[None]-g.mean())[...,None]          # passive matrix: bright cells leave faint vertical ghosts
    A=np.clip(A*.94+.045,0,1); A=np.repeat(np.repeat(A,4,0),4,1); A=cv2.resize(A,(S,S),interpolation=cv2.INTER_AREA); y,x=np.mgrid[0:S,0:S]/(S-1.); A*=(1-.16*np.clip((np.abs(x*2-1)**6+np.abs(y*2-1)**6),0,1))[...,None]*(1+.02*noise(S,S,120,71,2,False))[...,None]; save('laptop',albedo=u8(A))
if __name__=='__main__':
    import sys
    for k in sys.argv[1:] or ('books','soil','plaster','crate_liner','linen','iron_black','duvet','duvet_azul','manta','manta_gris','laptop'): globals()[k](); print(k)
