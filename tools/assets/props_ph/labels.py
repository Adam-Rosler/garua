"""Own artwork on the label areas of the source textures: Spanish texts, invented Peruvian brands, no third-party marks.
FIX[texture key](d) edits the 2048 px maps d['albedo'|'normal'|'orm'|'op'] in place (coordinates = texels of the 2048 px map); drawing kit = lab.py."""
import inspect, hashlib, math, random, numpy as np, cv2
from lab import *
FIX={}
def fix(*keys):
    def w(f):
        for k in keys: FIX[k]=f
        return f
    return w
def version(k): f=FIX.get(k); return hashlib.md5(inspect.getsource(f).encode()).hexdigest()[:8] if f else ''
C6,C8='Barlow Condensed','Barlow Condensed'
INK='#17171a'; PAPER='#e9e6dd'
# ------------------------------------------------------------------ plastic crate: neutral shell, colour comes from baseColor
@fix('plastic_crate_02/plastic_crate_02@gris')
def crate_gris(d):
    a=d['albedo'].astype(np.float32); l=a.max(2,keepdims=True); l=l/max(float(np.percentile(l,60)),1.); d['albedo']=(np.clip(.80*l**.9,0,1)*np.array([1.,1.,1.])*235).clip(0,255).astype(np.uint8)
# ------------------------------------------------------------------ cushion without the pattern: natural cotton, made to be tinted
@fix('throw_pillows_01/throw_pillows_01@lino')
def pillow_plain(d):
    h,w=d['albedo'].shape[:2]; r=np.random.default_rng(3); y,x=np.mgrid[0:h,0:w].astype(np.float32); th=lambda n:cv2.GaussianBlur(r.normal(0,1,(1,n)).astype(np.float32),(0,0),.6)[0]
    a=th(w//8+2)[(x/8).astype(int)]; b=th(h//8+2)[(y/8).astype(int)]; up=((x//8+y//8)%2)>0; sx,sy=np.sin(np.pi*(x%8)/8),np.sin(np.pi*(y%8)/8); v=np.where(up,.93+.05*sx+.035*a,.90+.05*sy+.035*b); v*=1+.03*cv2.resize(r.normal(0,1,(24,24)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)
    if d['orm'] is not None: ao=d['orm'][...,0].astype(np.float32)/255; ao=cv2.resize(ao,(w,h)) if ao.shape!=(h,w) else ao; v*=.86+.14*ao
    d['albedo']=(v[...,None]*np.array([226,221,209.])).clip(0,255).astype(np.uint8)
# ------------------------------------------------------------------ cleaning
LAVA='Uso doméstico. Mantener fuera del alcance de los niños. No mezclar con otros productos. En caso de contacto con los ojos lavar con abundante agua. No reutilizar el envase.'
@fix('all_purpose_cleaner/all_purpose_cleaner')
def relumbra(d):
    clear(d,(500,1140,1330,1925),(239,84,184),34,13); L=Lab(742,794)
    sw=lambda q,S: q.polygon([(x*S,y*S) for x,y in [(60,786)]+[(60+18*i-22*math.sin(i*.55),520-7*i-150*math.sin(i/9*1.3)*.5) for i in range(9)]+[(300+22*i,430-3.2*i*i*.0+math.cos(i*.42)*20-20) for i in range(1,8)]+[(470+24*i,395+(i*.98)**2.25) for i in range(1,11)]+[(728,786)]],fill=255)
    L.grad(sw,'#1fb0e4','#0a2f86',90,0,400,742,780); L.bubbles(26,90,560,640,780,5,26,'#9fe0f6',4)
    L.t(395,560,'LIMPIATODO','Passion One',118,'#ffffff',w=500,wt=700,out='#0a2f86',ow=7,sh=(5,6,'#071d52')); L.t(385,650,'PISOS · COCINA · BAÑOS','Barlow Condensed',50,'#ffe14a',wt=800,w=480); L.t(400,712,'¡Deja todo como espejo!','Yellowtail',56,'#ffffff',w=470)
    L.burst(170,400,104,86,18,'#ffd21c','#d6281e',6); L.t(168,362,'RINDE','Passion One',52,'#c81e1e',wt=700); L.t(168,404,'5 BALDES','Passion One',44,'#0a2f86',wt=700,w=160); L.t(168,444,'por tapa','Yellowtail',38,'#c81e1e')
    L.ell(268,112,222,96,'#ffffff'); L.ell(268,112,211,86,'#d6281e'); L.grad(lambda q,S:q.ellipse([(268-198)*S,(112-74)*S,(268+198)*S,(112+74)*S],fill=255),'#ff6a1f','#c8141c',90,0,38,742,186); L.t(268,108,'Relumbra','Lobster',104,'#ffffff',w=356,out='#7c0d12',ow=6,sh=(4,5,'#5a090d')); L.t(300,166,'aroma a flor de amancaes','Yellowtail',30,'#ffe9a0')
    put(d,(516,1161,1310,1903),L,90,wear=.012,seed=3,scr=.35,grime=.05,rough=.30)
    B=Lab(268,481,'#eeece4',8); B.box(0,0,268,52,'#c8141c'); B.t(134,27,'Relumbra LIMPIATODO','Barlow Condensed',30,'#fff',wt=800,w=240); B.box(0,52,268,142,'#ffd21c'); B.t(134,98,'1.5 L','Barlow Condensed',80,INK,wt=800); y=B.para(12,150,244,'MODO DE EMPLEO: diluir 2 tapas en un balde con 5 litros de agua. No enjuagar. Para manchas difíciles aplicar puro y dejar actuar 3 minutos.','Barlow Condensed',19,INK); y=B.para(12,y+6,244,LAVA,'Barlow Condensed',16,INK); B.para(12,y+6,244,'Fabricado en Lima, Perú por Químicos Relumbra S.A.C. Contenido neto 1.5 L. Lote y vencimiento en la base.','Barlow Condensed',15,INK); B.ean(12,398,166,76,11); B.recycle(222,436,44); put(d,(564,606,1045,874),B,90,wear=.01,seed=4,scr=.3,grime=.06,rough=.42)
@fix('bleach_bottle/bleach_bottle')
def gaviota(d):
    def gull(L,x,y,z,c='#ffffff'): L.poly([(x-z,y-.16*z),(x-.62*z,y-.40*z),(x-.22*z,y-.12*z),(x,y),(x+.22*z,y-.12*z),(x+.62*z,y-.40*z),(x+z,y-.16*z),(x+.58*z,y-.22*z),(x+.20*z,y+.10*z),(x,y+.24*z),(x-.20*z,y+.10*z),(x-.58*z,y-.22*z)],c)
    L=Lab(600,722); rr=lambda q,S:q.rounded_rectangle([0,0,600*S-1,722*S-1],42*S,fill=255); L.grad(rr,'#071c4a','#1f7fc4',90)
    for i in range(3): L.grad(lambda q,S,i=i:q.polygon([(0,722*S)]+[(x*S,(500+44*i+20*math.sin(x/600*9+i*1.9))*S) for x in range(0,601,10)]+[(600*S,722*S)],fill=255),('#2f9ad8','#54b7e6','#8ed4f0')[i],('#54b7e6','#8ed4f0','#d9f1fa')[i],90,0,480+40*i,600,722)
    L.ell(450,150,74,None,'#ffd21c'); gull(L,300,112,150); L.t(300,232,'Gaviota','Lobster',132,'#ffffff',out='#071c4a',ow=5); L.t(300,366,'LEJÍA','Passion One',220,'#ffffff',wt=700,out='#c8141c',ow=12,sh=(7,8,'#071c4a')); L.t(300,482,'BLANQUEA · DESINFECTA','Barlow Condensed',52,'#ffe14a',wt=800,w=520); L.box(118,548,482,634,'#7a4fb3',40,'#ffffff',6); L.t(300,592,'LAVANDA','Passion One',76,'#ffffff',wt=700); L.t(560,686,'750 ml','Barlow Condensed',46,'#071c4a','rm',wt=800); L.t(40,686,'Hipoclorito de sodio 4 %','Barlow Condensed',30,'#071c4a','lm',wt=600)
    b=Lab(600,722); b.box(1,1,599,721,'#c9c6cf',42); put(d,(210,288,810,1010),b,0,scr=0); put(d,(210,288,810,1010),L,0,wear=.03,seed=5,scr=.6,edge=5,grime=.10,rough=.38)
    B=Lab(436,716); B.grad(lambda q,S:q.rounded_rectangle([0,0,436*S-1,716*S-1],38*S,fill=255),'#e9eef2','#cfe3ee',90); B.box(0,0,436,74,'#071c4a',36); B.box(0,40,436,74,'#071c4a'); B.t(218,38,'LEJÍA GAVIOTA','Barlow Condensed',46,'#fff',wt=800); y=92
    for a,b in(('ROPA BLANCA','½ taza en 10 L de agua. Remojar 20 minutos.'),('PISOS Y BAÑOS','1 taza en un balde. Dejar actuar 5 minutos.'),('VERDURAS','2 gotas por litro. Enjuagar bien.')): B.t(26,y+16,a,'Barlow Condensed',33,'#071c4a','lm',wt=800); y=B.para(26,y+34,384,b,'Barlow Condensed',28,INK,wt=600)+8
    B.box(24,y+2,412,y+44,'#c8141c',6); B.t(218,y+23,'PELIGRO: CORROSIVO','Barlow Condensed',35,'#fff',wt=800); y=B.para(26,y+52,384,'No mezclar con ácidos ni amoníaco: libera gases tóxicos. Mantener fuera del alcance de los niños. No ingerir.','Barlow Condensed',24,INK,wt=600); B.haz('corr',62,y+62,84,'#111','#f3c400'); B.haz('ex',160,y+62,84,'#111','#f3c400'); B.ean(214,y+14,200,98,12); B.t(26,696,'Industrias Gaviota S.A.C. — Callao, Perú','Barlow Condensed',20,INK,'lm',wt=600)
    b=Lab(436,716); b.box(1,1,435,715,'#c9c6cf',38); put(d,(1063,288,1499,1004),b,0,scr=0); put(d,(1063,288,1499,1004),B,0,wear=.03,seed=6,scr=.5,edge=5,grime=.10,rough=.38)
    for x in(440,1280): e=(x-6,1488,x+280,1706); wipe(d,e,900,4,13,maps=('normal',)); E=Lab(286,218); E.ell(143,109,134,96,None,'#fff',9); gull(E,143,112,92); emboss(d,e,E.arr()[...,3],3.,2.2)       # a gull instead of the two leaves
@fix('drain_cleaner/drain_cleaner')
def destapa(d):
    for b in((6,1282,304,2004),(572,1282,1290,1584)): wipe(d,b,110,22,9)
    L=Lab(705,278); L.box(2,2,703,276,None,20,INK,5); L.t(20,56,'DESTAPA YA','Anton',84,INK,'lm',w=330); L.t(20,128,'SODA CÁUSTICA EN ESCAMAS','Barlow Condensed',38,INK,'lm',wt=800,w=330); L.para(20,154,330,'PELIGRO: VENENO. CORROSIVO. Mantener fuera del alcance de los niños.','Barlow Condensed',28,INK,wt=600); L.t(686,72,'500 g','Anton',74,INK,'rm'); L.t(686,136,'CONTENIDO NETO','Barlow Condensed',26,INK,'rm',wt=600); [L.haz(k,410+100*i,216,92,INK,'#e3bd2c') for i,k in enumerate(('corr','skull','ex'))]; put(d,(15,1290,293,1995),L,90,wear=.05,seed=7,grime=0,ink=True)
    B=Lab(700,285); B.box(2,2,698,283,None,20,INK,5); B.t(350,34,'PRECAUCIÓN','Barlow Condensed',42,INK,wt=800); y=54
    for q in('MANTENER FUERA DEL ALCANCE DE LOS NIÑOS','NOCIVO EN CASO DE INGESTIÓN. NO INDUZCA AL VÓMITO','EVITE EL CONTACTO CON LA PIEL Y LOS OJOS. USE GUANTES'): B.t(30,y+16,'•  '+q,'Barlow Condensed',28,INK,'lm',wt=600,w=640); y+=30
    B.para(30,y+4,640,'Echar 3 cucharadas en el desagüe, agregar medio litro de agua FRÍA y esperar 15 minutos.','Barlow Condensed',26,INK,wt=600); [B.haz(k,80+88*i,240,76,INK,'#e3bd2c') for i,k in enumerate(('corr','skull','ex'))]; B.t(340,236,'Ferretería y Químicos Fierro Vivo — Lima, Perú','Barlow Condensed',24,INK,'lm',wt=600,w=330); put(d,(580,1290,1280,1575),B,180,wear=.05,seed=8,grime=0,ink=True)
    for w in((1344,866,1404,1052),(1296,886,1350,1032)): [wipe(d,w,190,q,11,maps=(m,)) for m,q in(('albedo',8),('orm',8),('normal',6))]
    for b,t in(((1354,874,1396,1044),'Presione'),((1304,896,1346,1022),'y gire')): bb,q=retext(d,b,90,t,'Fredoka','#98392c',wp=False,h=.9,wear=.05,s=6,op=.8); emboss(d,bb,q,2.2,1.3)
def pulcra(L,w,x=0,y=0):
    """brand block of 'Doña Pulcra' (lady with headscarf), w wide"""
    k=w/400; X=lambda u:x+u*k; Y=lambda v:y+v*k; L.ell(X(200),Y(104),102*k,None,'#ffd21c'); L.ell(X(200),Y(112),62*k,72*k,'#c98a5e'); L.poly([(X(130),Y(96)),(X(150),Y(48)),(X(200),Y(24)),(X(250),Y(48)),(X(270),Y(96)),(X(200),Y(70))],'#c8141c'); L.poly([(X(262),Y(84)),(X(312),Y(60)),(X(302),Y(104))],'#c8141c'); [L.ell(X(q),Y(p),5*k,None,'#ffffff') for q,p in((168,62),(200,46),(232,60),(214,64),(184,54))]; [L.ell(X(200+q*24),Y(112),6*k,8*k,'#241a16') for q in(-1,1)]; L.d.arc([X(172)*SS,Y(112)*SS,X(228)*SS,Y(158)*SS],20,160,fill=col('#8d1f1f'),width=int(6*k*SS)); L.t(X(200),Y(206),'Doña Pulcra','Lobster',86*k,'#0b4f9c',out='#ffffff',ow=5*k,sh=(3*k,4*k,'#072f5e'))
@fix('multi_cleaner_5_litre/multi_cleaner_5_litre')
def galonera(d):
    S1=shade(d,(120,1295,595,1885)); S2=shade(d,(905,1490,1395,1875)); b=Lab(475,590); b.box(3,3,472,587,'#d6d2c8',22); put(d,(120,1295,595,1885),b,0,wear=.004,edge=3,seed=8,sh=S1); b=Lab(490,385); b.box(3,3,487,382,'#d6d2c8',22); put(d,(905,1490,1395,1875),b,0,wear=.004,edge=3,seed=7,sh=S2)
    L=Lab(475,590); pulcra(L,370,52,8); L.box(0,248,475,330,'#0b8f4d'); L.t(237,290,'MULTILIMPIADOR','Passion One',72,'#ffffff',wt=700,w=440); L.t(237,362,'AROMA A PINO Y EUCALIPTO','Barlow Condensed',38,'#0b8f4d',wt=800,w=430); y=L.para(30,388,415,'Corta la grasa, limpia y perfuma. Ideal para restaurantes, colegios y edificios.','Barlow Condensed',32,INK,wt=600,a='m'); L.haz('ex',66,528,72,INK,PAPER); L.t(445,528,'5 L','Anton',92,'#c8141c','rm'); L.t(118,516,'Diluir antes de usar','Barlow Condensed',26,INK,'lm',wt=600); L.t(118,544,'Hecho en Perú','Barlow Condensed',26,INK,'lm',wt=600); put(d,(120,1295,595,1885),L,0,wear=.035,seed=9,grime=0,sh=S1)
    B=Lab(490,385); B.t(20,28,'MODO DE USO','Barlow Condensed',34,'#0b4f9c','lm',wt=800); y=B.para(20,48,270,'Pisos: 1 taza por balde de 10 L.\nCocina y azulejos: aplicar puro con paño húmedo.\nNo usar sobre madera sin sellar, cuero ni mármol.','Barlow Condensed',24,INK,wt=600); B.para(20,y+6,270,LAVA,'Barlow Condensed',20,INK); [B.haz(k,336+62*i,70,56,INK,PAPER) for i,k in enumerate(('ex','corr'))]; B.t(394,128,'NO INGERIR','Barlow Condensed',36,'#c8141c',wt=800); B.recycle(340,190,52); B.tidy(410,190,52); B.ean(306,260,170,92,13); B.t(20,362,'Doña Pulcra E.I.R.L. — Ate, Lima','Barlow Condensed',20,INK,'lm',wt=600); put(d,(905,1490,1395,1875),B,0,wear=.03,seed=10,grime=0,sh=S2)
@fix('multi_cleaner_bottle/multi_cleaner_bottle')
def pulcra_spray(d):
    wipe(d,(80,1590,560,2040),150,14,13); clear(d,(60,1150,540,1640),(148,151,150),22,15); recolor(d,(0,1100,1060,2048),like(d,(0,1100,1060,2048),(148,151,150),30,2.,9),(200,200,196)); wipe(d,(588,1480,1030,2040),130,16,13); L=Lab(500,850); pulcra(L,430,35,30); L.box(24,300,476,392,'#0b8f4d',10); L.t(250,347,'MULTILIMPIADOR','Passion One',70,'#ffffff',wt=700,w=420); L.t(250,428,'con gatillo · listo para usar','Yellowtail',42,'#0b4f9c',w=420); L.burst(120,560,84,68,16,'#ffd21c','#c8141c',5); L.t(120,540,'SIN','Passion One',42,'#c8141c',wt=700); L.t(120,578,'LEJÍA','Passion One',46,'#c8141c',wt=700); L.para(220,480,256,'Grasa, sarro y huellas en una sola pasada. Cocina, baño, vidrios y acero.','Barlow Condensed',34,INK,wt=600); L.haz('ex',70,760,66,INK,'#e8e8e4'); L.t(476,762,'650 ml','Barlow Condensed',62,'#0b4f9c','rm',wt=800); put(d,(30,1160,530,2010),L,0,wear=.02,seed=11,grime=.03)
    B=Lab(420,545); B.t(14,26,'MODO DE USO','Barlow Condensed',36,'#0b4f9c','lm',wt=800); y=B.para(14,46,270,'Rociar a 20 cm, dejar actuar un minuto y pasar un paño húmedo. No usar sobre lana, seda ni cuero.','Barlow Condensed',26,INK,wt=600); y=B.para(14,y+10,390,LAVA,'Barlow Condensed',23,INK); B.recycle(350,80,72); B.tidy(350,170,64); B.para(14,y+8,390,'Doña Pulcra E.I.R.L. Calle Los Talleres 214, Ate, Lima. Contenido neto 650 ml.','Barlow Condensed',21,INK); B.ean(196,436,210,104,14); B.haz('ex',60,486,64,INK,'#e8e8e4'); B.haz('corr',136,486,64,INK,'#e8e8e4'); put(d,(596,1482,1016,2027),B,0,wear=.02,seed=12,grime=.03)
    press(d,(1712,990,1756,1136),90,'PULCRA','Righteous',1.6,None,200,3,11,soft=1.3,wb=(1672,972,1792,1156))
@fix('leather_cleaner_can/leather_cleaner_can')
def talabartero(d):
    W,H=1790,786; L=Lab(W,H,'#3b2114'); R=random.Random(5)
    for i in range(-20,60): L.line([(i*34,0),(i*34+H*.6,H)],'#442818',3); L.line([(i*34,0),(i*34-H*.6,H)],'#33190e',3)
    L.box(0,0,W,40,'#c98b2b'); L.box(0,H-40,W,H,'#c98b2b'); L.box(0,46,W,52,'#c98b2b'); L.box(0,H-52,W,H-46,'#c98b2b')
    def front(x):
        L.box(x-270,84,x+270,H-84,'#e8d9b8',26,'#c98b2b',10); L.box(x-250,104,x+250,H-104,None,18,'#3b2114',3); L.t(x,176,'EL TALABARTERO','Rye',62,'#7a1c12',w=460); L.t(x,232,'— desde el taller —','Special Elite',28,'#3b2114')
        # saddle
        s=lambda p,c,o=None: L.poly([(x+u,360+v) for u,v in p],c,o,3); s([(-150,-30),(-120,-86),(-84,-60),(-40,-34),(30,-34),(80,-58),(116,-98),(140,-64),(118,-4),(96,36),(110,96),(40,104),(20,30),(-40,30),(-64,30),(-110,20)],'#8a4a22','#3b2114'); s([(-60,-20),(30,-20),(50,60),(-44,66)],'#a55d2c','#3b2114'); L.line([(x+4,420),(x+8,486)],'#3b2114',7); L.box(x-14,484,x+30,494,'#3b2114',4)
        L.t(x,536,'CREMA PARA CUERO','Alfa Slab One',46,'#3b2114',w=450); L.t(x,588,'limpia · nutre · protege','Yellowtail',42,'#7a1c12'); L.t(x,650,'CONT. NETO 250 ml','Barlow Condensed',34,'#3b2114',wt=800)
    front(330); front(1225); x=640
    L.t(x+140,150,'MODO DE USO','Barlow Condensed',40,'#e8d9b8',wt=800); y=L.para(x,180,300,'Agitar el envase. Aplicar con paño seco en círculos, dejar secar 10 minutos y lustrar con escobilla de crin. Para zapatos, carteras, casacas y monturas.','Barlow Condensed',30,'#e8d9b8',wt=600); y=L.para(x,y+14,300,'No aplicar sobre gamuza. Inflamable: no exponer al fuego ni al sol.','Barlow Condensed',28,'#e8d9b8'); L.haz('flame',x+60,y+66,92,'#e8d9b8','#3b2114'); L.haz('ex',x+170,y+66,92,'#e8d9b8','#3b2114'); L.t(x,712,'Curtiembre San Crispín — Arequipa','Barlow Condensed',24,'#e8d9b8','lm',wt=600)
    L.ean(1526,120,230,120,15); L.para(1526,262,236,'Industria peruana. Elaborado con cera de abeja, aceite de pata y trementina. Lote 0417. Válido 3 años desde su fabricación.','Barlow Condensed',28,'#e8d9b8',wt=600); L.recycle(1580,600,70,'#e8d9b8'); L.tidy(1680,600,70,'#e8d9b8')
    b=Lab(W,H,'#8b8780'); put(d,(28,1234,1818,2020),b,0,scr=0,rough=.45,metal=1.); put(d,(28,1234,1818,2020),L,0,wear=.035,seed=13,s=9,scr=1.6,edge=4,grime=.14,rough=.42,metal=0.)
@fix('cleaner_tin_01/cleaner_tin_01')
def manolimpia(d):
    clear(d,(840,1424,1215,1524),(8,8,8),40,9); L=Lab(560,96); L.t(280,48,'Manolimpia','Racing Sans One',84,'#efeae0'); put(d,(745,1426,1305,1522),L,0,wear=.05,seed=14,grime=.05)
    wipe(d,(40,1770,740,2048),120,26,9); wipe(d,(862,1902,1184,2046),130,30,11); K=Lab(230,190); K.haz('flame',110,52,96,INK,'#d92a12'); K.t(110,118,'INFLAMABLE','Barlow Condensed',34,INK,wt=800); K.t(110,152,'NO ACERCAR AL FUEGO','Barlow Condensed',27,INK,wt=800); put(d,(38,1800,268,1990),K,0,wear=.06,seed=15,ink=True,grime=0); K=Lab(420,130); K.para(0,2,420,'Guardar en lugar fresco y seco, bien tapado. Evitar el contacto con los ojos. Enjuagar con agua.','Barlow Condensed',34,INK,wt=600,lead=1.1); put(d,(300,1890,720,2020),K,0,wear=.06,seed=16,ink=True,grime=0)
    K=Lab(318,140); K.t(159,34,'PASTA DESENGRASANTE','Barlow Condensed',36,INK,wt=600,w=296); K.t(159,86,'para manos','Archivo Black',48,'#b3140c',w=296); put(d,(864,1902,1182,2042),K,0,wear=.05,seed=17,ink=True,grime=0)
    # lid
    y,x=np.mgrid[0:760,0:760]; r=np.hypot(x-378,y-378); m=np.clip((292-r)/6,0,1).astype(np.float32); a=d['albedo'][:760,:760].astype(np.float32)/255; n=noise(760,760,26,18,4); f=noise(760,760,3,19,3); w=np.clip((n*.7+f*.5-1.05)*2,0,1)[...,None]; b=np.array([.86,.85,.82])*(1-.05*np.clip(n,0,2)-.04*np.clip(f,0,2))[...,None]; fill(d,(0,0,760,760),b*(1-w)+np.array([.40,.25,.16])*(.8+.2*f[...,None])*w,m)
    L=Lab(560,560); L.arc(280,280,196,'PASTA DESENGRASANTE','Barlow Condensed',46,INK,-90,wt=800,tr=3); L.box(2,228,558,332,INK); L.t(280,280,'Manolimpia','Racing Sans One',96,'#efeae0'); L.t(280,372,'PARA MANOS DE TALLER','Barlow Condensed',38,INK,wt=800); L.t(280,424,'450 g','Racing Sans One',50,'#b3140c'); put(d,(98,98,658,658),L,0,wear=.09,seed=20,s=12,scr=1.,tilt=19,grime=.10)
@fix('plastic_jerrycan/plastic_jerrycan')
def bidon(d):
    clone(d,(150,1050,545,1262),20,-205,30); clone(d,(860,1672,1190,1915),-330,20,30); wipe(d,(92,396,470,566),46,12,7)
    L=Lab(370,340,'#d9d4c6',4); L.box(8,8,362,332,None,0,'#b3170f',8); L.haz('flame',88,104,132,INK,'#e8b417'); L.t(168,76,'BIDÓN','Passion One',84,'#b3170f','lm',wt=700,w=186); L.t(168,142,'20 L','Anton',62,INK,'lm'); L.box(8,190,362,252,'#b3170f'); L.t(185,221,'COMBUSTIBLE','Passion One',62,'#d9d4c6',wt=700,w=334); L.t(185,280,'NO FUMAR · NO USAR PARA AGUA','Barlow Condensed',27,INK,wt=800,w=334); L.t(185,310,'Plásticos Huascarán S.A.','Barlow Condensed',21,INK,wt=600)
    a=np.rot90(L.arr(),1); put(d,(180,1070,520,1240),a[:170],0,wear=.34,seed=21,s=22,scr=1.5,edge=5,grime=.35); put(d,(890,1695,1230,1895),a[170:],0,wear=.40,seed=22,s=22,scr=1.5,edge=5,grime=.35)
    K=Lab(340,140); K.t(170,24,'PRECAUCIÓN: inflamable','Barlow Condensed',34,'#d8c8bb',wt=800); K.para(0,48,340,'NO llenar más de 20 litros. NO dejar al sol ni cerca de una llama. NO almacenar dentro de la vivienda. Ventilar al abrir.','Barlow Condensed',21,'#d8c8bb',wt=600,a='m'); wipe(d,(56,398,472,564),70,7,9,maps=('normal',)); b=(102,410,442,550); put(d,b,K,180,wear=.38,seed=23,s=9,grime=0,op=.75); mold(d,b,K,180,1.1,.6)
@fix('lubricant_spray/lubricant_spray')
def zafa(d):
    o=d['albedo'].copy(); W,H=1930,1188; fill(d,(1860,120,2000,1340),np.full((1220,140,3),.55,np.float32)); b=Lab(W,H,'#8d8a84'); put(d,(0,139,W,139+H),b,0,scr=0,rough=.42,metal=1.); L=Lab(W,H,'#123c33'); L.box(0,0,W,372,'#ef8a17'); L.box(0,372,W,384,'#f1ede2'); L.box(0,H-50,W,H-26,'#ef8a17')
    for i in range(-2,40): L.poly([(i*56,372),(i*56+28,372),(i*56-12,330),(i*56-40,330)],'#123c33')
    x=1025; L.poly([(x-230,96),(x+262,60),(x+230,640),(x-262,676)],'#f1ede2'); L.poly([(x-214,112),(x+244,78),(x+214,624),(x-244,660)],'#b8151b'); L.t(x+6,212,'ZAFA','Racing Sans One',190,'#ffffff',w=410,rot=-4,sh=(8,9,'#5e080c')); L.t(x,450,'7','Racing Sans One',400,'#ffd21c',sh=(10,11,'#5e080c'),rot=-4); L.t(x,604,'en 1','Yellowtail',74,'#ffffff',rot=-4)
    for i,q in enumerate(('Afloja tuercas','Lubrica cadenas','Quita el óxido','Repele humedad','Calla bisagras','Limpia sarro','Protege del salitre')): L.t(x,712+i*52,q,'Barlow Condensed',50,'#f1ede2',wt=800)
    L.t(x+350,1090,'400 ml','Orbitron',44,'#f1ede2',wt=700); q=1660
    for i,k in enumerate(('flame','ex','skull')): L.haz(k,q-150+150*i,470,128,'#f1ede2','#123c33')
    L.t(q,580,'PELIGRO','Barlow Condensed',66,'#ffd21c',wt=800); L.t(q,642,'EXTREMADAMENTE INFLAMABLE','Barlow Condensed',44,'#f1ede2',wt=800,w=430); L.para(q-205,680,410,'Envase a presión. No perforar ni quemar, ni aun vacío. No exponer a más de 50 °C. No rociar sobre una llama. Usar en lugar ventilado.','Barlow Condensed',36,'#f1ede2',wt=600,a='m'); L.t(q,960,'Un producto','Yellowtail',40,'#f1ede2'); L.t(q,1010,'FIERRO VIVO','Rye',58,'#ef8a17')
    q=560; L.t(q,450,'MODO DE USO','Barlow Condensed',54,'#ffd21c',wt=800); L.para(q-190,484,380,'Agitar. Rociar a 15 cm sobre la pieza, esperar 5 minutos y girar. Repetir si está muy pegada.','Barlow Condensed',38,'#f1ede2',wt=600,a='m'); L.ean(q-150,760,300,170,24); L.t(q,970,'Hecho en Perú · Lote L7-0318','Share Tech Mono',28,'#f1ede2'); L.recycle(q-60,1050,76,'#f1ede2'); L.tidy(q+60,1050,76,'#f1ede2')
    put(d,(0,139,W,139+H),L,0,wear=.022,seed=24,s=8,scr=1.8,edge=6,grime=.12,rough=.36,metal=0.); fill(d,(270,139,308,1327),(np.repeat(o[139:1327,270:308].astype(np.float32).mean(2,keepdims=True),3,2)/255*.8))
def _paint(d,o=None):
    INK2='#d8d8d6'; T=lambda b,t,c=INK,f='Barlow Condensed',w=800,**k: retext(d,b,0,t,f,c,w,wear=.02,**k)
    wipe(d,(80,975,1500,1056),70,24,7); [T((x,994,x+350,1040),'SECADO RÁPIDO',INK2,wp=False) for x in(140,590,1080)]; 
    for x in(538,1010): L=Lab(20,20); L.ell(10,10,8,None,INK2); put(d,(x-8,1007,x+12,1027),L,0,scr=0,grime=0)
    L=Lab(423,329,'#1b1b1e',34); L.box(8,8,415,321,None,28,'#d8d8d6',3); L.t(211,92,'AERO','Bowlby One',104,'#ffffff',w=370); L.t(211,192,'CROMO','Bowlby One',104,'#f2a900',w=370); L.t(211,276,'pintura en aerosol','Barlow Condensed',44,'#d8d8d6',wt=600); put(d,(588,1176,1011,1505),L,0,wear=.012,seed=25,grime=.05)
    T((640,1520,960,1552),'FÁCIL · PAREJO · SIN BROCHA',w=600); T((92,1339,450,1368),'AGITE BIEN ANTES DE USAR',w=600); T((130,1508,400,1592),['PELIGRO','MUY INFLAMABLE']); T((168,1624,360,1694),['NO ACERCAR','AL FUEGO'])
@fix('spray_paint_bottles/spray_paint_bottles')
def aerocromo(d): _paint(d)
@fix('spray_paint_bottles/spray_paint_bottles_dirty')
def aerocromo_usado(d):
    o=d['albedo'].astype(np.float32); m=np.clip((o[...,2]-o[...,0]-34)/16,0,1)*np.clip((95-o[...,0])/20,0,1); m[:900]=0; m=cv2.GaussianBlur(cv2.morphologyEx(m.astype(np.float32),cv2.MORPH_OPEN,np.ones((3,3),np.uint8)),(0,0),1.); m[1500:,:]*=(cv2.GaussianBlur(o[1500:],(0,0),1)[...,2]<175); _paint(d); d['albedo'][:]=(d['albedo']*(1-m[...,None])+o*m[...,None]).astype(np.uint8)
@fix('spray_paint_bottles_02/spray_paint_bottles_02')
def aerocromo_mate(d):
    c='#c9c9c6'
    for y in(0,1026):
        o=d['albedo'].copy()
        for b,t in(((524,56,808,86),'AGITE BIEN ANTES DE USAR'),((582,140,744,172),'DOBLE COBERTURA'),((590,228,742,288),['NO ACERCAR','AL FUEGO']),((572,298,772,360),['INFLAMABLE','PELIGRO']),((548,392,784,422),'FÁCIL · PAREJO')): retext(d,(b[0],b[1]+y,b[2],b[3]+y),180,t,'Barlow Condensed',c,600,wear=.06)
        for b in((0,546,200,762),(1112,546,1338,722)):
            wipe(d,(b[0],b[1]+y,b[2],b[3]+y),36,20,7); L=Lab(b[2]-b[0],b[3]-b[1]); L.para(4,4,b[2]-b[0]-8,'No respirar la niebla. Si siente mareo salga al aire libre. Usar mascarilla y guantes. Evite el contacto con ojos y piel.','Barlow Condensed',25,c,a='m'); put(d,(b[0],b[1]+y,b[2],b[3]+y),L,180,wear=.05,seed=26,grime=0)
    o=d['albedo'].copy(); b=(478,1620,846,1868); r=o[b[1]:b[3],b[0]:b[2]].astype(np.float32); v=np.clip((r[...,0]-r[...,1]-26)/20,0,1)*np.clip((r[...,2]-r[...,1]-26)/20,0,1); wipe(d,b,130,34,11); L=Lab(368,248); L.t(184,72,'AERO','Permanent Marker',118,'#101012',w=330,rot=-4); L.t(184,180,'CROMO','Permanent Marker',112,'#101012',w=340,rot=-3); put(d,b,L,180,wear=.05,seed=27,grime=0); fill(d,b,r/255,cv2.GaussianBlur(v.astype(np.float32),(0,0),1.2))
# ------------------------------------------------------------------ food
def nutri(L,x,y,w,c,bg=None,t=('Energía','418 kJ'),rows=(('Grasa total','3 g'),('Sodio','390 mg'),('Carbohidratos','17 g'),('Azúcares','6 g'),('Proteínas','5 g')),z=None):
    z=z or w*.085; H=z*(2.5+1.25*len(rows)); bg and L.box(x-6,y-6,x+w+6,y+H+6,bg); L.t(x,y+z*.6,'Información nutricional','Barlow Condensed',z*1.12,c,'lm',wt=800,w=w); L.line([(x,y+z*1.35),(x+w,y+z*1.35)],c,2)
    for i,(a,b) in enumerate((t,)+tuple(rows)): q=y+z*(2.05+1.22*i); L.t(x,q,a,'Barlow Condensed',z,c,'lm',wt=600); L.t(x+w,q,b,'Barlow Condensed',z,c,'rm',wt=600); L.line([(x,q+z*.6),(x+w,q+z*.6)],c,1)
    return y+H
def nevado(L,x0,x1,y,h,snow='#ffffff',rock='#6f8ea6',seed=1):
    """snow-capped ridge"""
    R=random.Random(seed); w=x1-x0; P=[(x0,y)]; n=max(3,int(w/(h*.55))); pk=[]
    for i in range(n+1): u=x0+w*i/n; q=y-h*(R.uniform(.55,1.) if i%2 else R.uniform(.25,.45)); P.append((u,q)); i%2 and pk.append((u,q))
    P.append((x1,y)); L.poly(P,rock)
    for u,q in pk: s=(y-q)*.42; L.poly([(u,q),(u+s*.62,q+s),(u+s*.30,q+s*.78),(u+s*.08,q+s*1.15),(u-s*.16,q+s*.80),(u-s*.36,q+s*1.05),(u-s*.62,q+s)],snow)
def frejol(L,x,y,z,a,c,hi):
    q=lambda u,v:(x+z*(u*math.cos(a)-v*math.sin(a)),y+z*(u*math.sin(a)+v*math.cos(a))); P=[]
    for i in range(40): t=i/40*2*math.pi; P.append(q(math.cos(t)*1.,math.sin(t)*.62-.30*math.cos(t)**2*(1 if math.sin(t)<0 else .55)+.1))
    L.poly(P,c); L.line([q(-.5+.1*i,.28-.05*((i-4)/4)**2) for i in range(9)],hi,z*.13)
@fix('long_life_food/long_life_food')
def abarrotes(d):
    # --- milk carton
    W,H=1333,756; L=Lab(W,H); L.grad(lambda q,S:q.rectangle([0,0,W*S,H*S],fill=255),'#dff0f7','#f7f5ee',90,0,0,W,430); L.ell(200,250,120,None,'#f7a823'); L.ell(858,250,120,None,'#f7a823'); nevado(L,0,W,430,210,'#ffffff','#5f86a3',3)
    hill=lambda q,S,a,p,k:q.polygon([(0,H*S)]+[(x*S,(a+22*math.sin(x/W*2*math.pi*k+p))*S) for x in range(0,W+1,8)]+[(W*S,H*S)],fill=255)
    L.grad(lambda q,S:hill(q,S,430,0,3),'#4fa65a','#2c7a45',90,0,420,W,640); L.grad(lambda q,S:hill(q,S,520,1.7,4),'#1c6b4a','#0e4a39',90,0,510,W,H)
    for x in(200,858):
        L.t(x,132,'Nevadita','Pacifico',104,'#0f5a49',w=360,out='#ffffff',ow=7); L.t(x,48,'LECHE DE ALTURA','Barlow Condensed',34,'#0f5a49',wt=800,tr=3)
        # cow head
        y=400; L.ell(x-84,y-28,34,17,'#3a2a22'); L.ell(x+84,y-28,34,17,'#3a2a22'); L.ell(x,y,72,86,'#ffffff','#3a2a22',5); L.poly([(x-60,y-50),(x-14,y-70),(x-8,y-4),(x-46,y+14),(x-68,y-10)],'#3a2a22'); L.ell(x,y+52,54,36,'#f0b3a5','#3a2a22',5); [L.ell(x+q*20,y+50,6,9,'#3a2a22') for q in(-1,1)]; L.ell(x+28,y-14,8,11,'#3a2a22'); L.ell(x-28,y-14,8,11,'#ffffff'); L.d.arc([(x-24)*SS,(y+52)*SS,(x+24)*SS,(y+78)*SS],20,160,fill=col('#3a2a22'),width=8)
        L.t(x,560,'LECHE ENTERA','Passion One',86,'#ffffff',wt=700,w=350); L.t(x,618,'UHT · con vitaminas A y D','Barlow Condensed',36,'#ffe9a0',wt=600); L.t(x+176,702,'1 L','Anton',78,'#ffffff','rm'); L.t(x-180,702,'NO NECESITA REFRIGERACIÓN','Barlow Condensed',24,'#d7ecd9','lm',wt=600,w=230)
    x=532; L.t(x,60,'De vacas felices','Yellowtail',44,'#0f5a49',w=230); L.para(420,96,224,'que pastan a 3 800 metros sobre el nivel del mar, entre ichu y bofedales. Del ordeño al envase en menos de un día.','Barlow Condensed',23,'#2b3b37',wt=600,a='m'); L.burst(x,330,92,76,20,'#f7a823','#0f5a49',4); L.t(x,308,'FERIA DE','Barlow Condensed',28,'#0f5a49',wt=800); L.t(x,342,'PUQUIO','Passion One',42,'#0f5a49',wt=700); L.t(x,374,'1er puesto','Yellowtail',28,'#0f5a49'); L.t(x,560,'Agítese','Yellowtail',46,'#ffffff'); L.t(x,600,'antes de servir','Yellowtail',34,'#ffffff'); L.recycle(480,690,62,'#d7ecd9'); L.tidy(580,690,62,'#d7ecd9')
    nutri(L,1072,36,240,'#0f5a49','#f7f5ee',('Energía por vaso','544 kJ'),(('Grasa total','7 g'),('Grasa saturada','4.5 g'),('Sodio','105 mg'),('Carbohidratos','10 g'),('Proteínas','6.5 g'),('Calcio','240 mg'),('Vitamina D','20 %'))); L.box(1064,296,1324,424,'#f7f5ee',8); L.legal(1072,300,244,20,'#2b3b37','Leche fresca entera ultrapasteurizada homogeneizada, estabilizante, vitaminas A y D3. Una vez abierto, refrigerar y consumir en 3 días. Reg. San. A2801422N'); L.ean(1086,570,214,112,31); L.t(1192,716,'Lácteos Nevadita S.A. — Arequipa','Barlow Condensed',20,'#ffffff',wt=600,w=236)
    for x in(401,663,1054): L.line([(x,0),(x,H)],'#c9d3d0',2)
    put(d,(0,839,W,839+H),L,0,wear=.010,seed=31,s=8,scr=.9,edge=3,grime=.12,rough=.40)
    for x,k in((658,1),(1133,-1)): K=Lab(457,185,'#f1efe8'); K.box(0,0,457,74,'#0f5a49'); K.t(228-k*30,38,'ABRA AQUÍ','Barlow Condensed',40,'#ffffff',wt=800); K.arrow(228+k*70,38,k*80,'#ffffff',7); K.t(228,128,'Nevadita','Pacifico',66,'#0f5a49'); put(d,(x,76,x+457,261),K,180,wear=.012,seed=32+x,s=8,grime=.12)
    # --- canary beans
    W,H=1086,586; L=Lab(W,H,'#e8b21a'); L.grad(lambda q,S:q.rectangle([0,26*S,W*S,(H-24)*S],fill=255),'#8a2014','#3c0b08',90); R=random.Random(4)
    for x in(271,814):
        for i in range(20): frejol(L,x+R.uniform(-176,176),R.uniform(430,H-54)+abs(i%5-2)*3,R.uniform(26,38),R.uniform(0,6.3),R.choice(('#e6a93c','#d9962c','#f0bd58')),'#ffe3a0')
        L.t(x,80,'Don Eulogio','Lobster',82,'#ffffff',w=350); L.poly([(x-206,150),(x+206,124),(x+206,374),(x-206,400)],'#c8141c'); L.poly([(x-206,150),(x+206,124),(x+206,132),(x-206,158)],'#ffd21c'); L.poly([(x-206,392),(x+206,366),(x+206,374),(x-206,400)],'#ffd21c')
        L.t(x,210,'FREJOL','Passion One',138,'#ffffff',wt=700,rot=-3.6,w=372,out='#3c0b08',ow=6,sh=(5,7,'#3c0b08')); L.t(x,316,'CANARIO','Passion One',118,'#ffd21c',wt=700,rot=-3.6,w=372,out='#3c0b08',ow=6,sh=(5,7,'#3c0b08'))
        L.box(x-176,404,x+176,440,'#ffd21c',6); L.t(x,423,'GUISADO CRIOLLO · LISTO PARA SERVIR','Barlow Condensed',25,'#3c0b08',wt=800,w=336); L.t(x,536,'PESO NETO 420 g','Barlow Condensed',34,'#ffffff',wt=800,out='#3c0b08',ow=5)
    L.octo(543,104,106,'SODIO'); L.evitar(543,172,122); L.ean(484,212,118,84,33); L.legal(486,316,114,15,'#fff4dc','Frejol canario, agua, tocino, ají panca, cebolla, ajo, sal. Consumir caliente. Conservas Don Eulogio S.A.C., Chincha.'); L.recycle(516,520,44,'#ffd21c'); L.tidy(572,520,44,'#ffd21c')
    for x in(0,W): L.para(x-56,60,112,'Calentar a fuego lento cinco minutos y servir con arroz blanco, sarsa criolla y un chorrito de aceite de oliva.','Barlow Condensed',19,'#ffd21c',wt=600,a='m'); L.t(x,300,'ESCURRIDO','Barlow Condensed',22,'#fff4dc',wt=600); L.t(x,330,'250 g','Anton',36,'#fff4dc'); L.t(x,420,'Hecho en','Yellowtail',28,'#ffd21c'); L.t(x,452,'Perú','Yellowtail',44,'#ffd21c')
    put(d,(664,257,1750,843),L,0,wear=.016,seed=34,s=8,scr=1.,edge=3,grime=.10,rough=.38)
    # --- crushed tomato (upside down in the atlas)
    W,H=1383,449; L=Lab(W,H,'#f0e9d8'); L.box(0,0,W,26,'#c8141c'); L.box(0,H-26,W,H,'#c8141c'); L.box(0,30,W,34,'#c8141c'); L.box(0,H-34,W,H-30,'#c8141c')
    def tom(x,y,z): L.ell(x,y,z,z*.86,'#b3130f'); L.ell(x-z*.05,y-z*.05,z*.90,z*.76,'#d3231a'); L.ell(x-z*.34,y-z*.34,z*.20,z*.12,'#f2796a'); [L.poly([(x,y-z*.70),(x+z*.50*math.cos(a),y-z*.62+z*.30*math.sin(a)),(x+z*.16*math.cos(a+.7),y-z*.70+z*.12*math.sin(a+.7))],'#2f7a34') for a in(0,1.2,2.4,3.4,4.4,5.4)]; L.line([(x,y-z*.70),(x+z*.08,y-z*.98)],'#2f7a34',z*.09)
    for x in(370,1060): L.t(x-40,92,'Huerta Cañete','Lobster',92,'#1f5b2a',w=430); L.t(x-40,176,'TOMATE','Passion One',134,'#c8141c',wt=700); L.t(x-40,254,'TRITURADO','Barlow Condensed',62,'#1f5b2a',wt=800,tr=6); L.t(x-40,306,'con piel · al natural','Yellowtail',42,'#7a2a14'); tom(x+216,250,92); tom(x+130,350,64); tom(x+238,374,48); L.t(x-200,374,'800 g','Anton',58,'#1f5b2a','lm')
    nutri(L,30,62,112,'#1f5b2a',None,('Energía','96 kJ'),(('Grasa','0 g'),('Sodio','60 mg'),('Azúcares','4 g')),13); L.ean(16,190,136,84,35); L.legal(16,290,136,15,INK,'Tomate, sal, ácido cítrico. Una vez abierto, trasvasar y refrigerar. Agroindustrias Huerta Cañete — Lima.'); L.recycle(692,120,58,'#1f5b2a'); L.tidy(692,210,58,'#1f5b2a'); L.para(650,260,100,'Ideal para salsa de tallarín rojo.','Barlow Condensed',20,INK,wt=600,a='m')
    put(d,(0,1599,W,1599+H),L,180,wear=.014,seed=36,s=8,scr=1.,edge=3,grime=.12,rough=.40)
    # --- sardines lid: keeps the drawn fish
    K=Lab(318,96); K.ell(159,48,157,46,'#f1ede2'); K.t(159,40,'Sardinas','Lobster',66,'#c8141c',w=250); K.t(159,78,'MAR BRAVO','Barlow Condensed',20,'#123d6b',wt=800,tr=2); put(d,(1762,191,1860,508),K,270,wear=.01,seed=37,grime=.06); wipe(d,(1862,398,1912,518),60,14,9); K=Lab(116,24); K.t(58,12,'EN SALSA DE TOMATE','Barlow Condensed',20,'#f1ede2',wt=800,w=114); put(d,(1868,398,1892,514),K,270,wear=.02,seed=38,grime=0)
@fix('russian_food_cans_01/russian_food_cans_01')
def despensa(d):
    def flamenco(L,x,y,z,c='#e8567a'): L.ell(x,y,.30*z,.19*z,c); L.poly([(x+.24*z,y-.06*z),(x+.40*z,y+.10*z),(x+.10*z,y+.14*z)],c); L.line([(x-.22*z,y-.05*z),(x-.34*z,y-.30*z),(x-.16*z,y-.44*z),(x-.24*z,y-.62*z),(x-.36*z,y-.60*z)],c,z*.075); L.poly([(x-.34*z,y-.64*z),(x-.46*z,y-.50*z),(x-.38*z,y-.55*z)],'#26262a'); L.line([(x+.02*z,y+.16*z),(x+.04*z,y+.62*z)],c,z*.035); L.line([(x+.08*z,y+.16*z),(x+.22*z,y+.34*z),(x+.06*z,y+.40*z)],c,z*.035)
    def sal(b,front,k=1.):
        w,h=b[2]-b[0],b[3]-b[1]; S=shade(d,b,60,.72,1.06); L=Lab(w,h,'#e9e6dd'); s=w/370
        for i in range(12): L.line([(w*i/11,0),(w*i/11,h)],'#cfd9e2',3)
        L.box(0,0,w,h*.055,'#1c4f8f'); L.box(0,h*.945,w,h,'#1c4f8f')
        if front: L.ell(w/2,h*.27,w*.33,None,'#ffffff','#1c4f8f',7*s); flamenco(L,w*.53,h*.285,w*.42); L.box(0,h*.50,w,h*.70,'#1c4f8f'); L.t(w/2,h*.60,'SAL','Bowlby One',170*s,'#ffffff',w=w*.8); L.t(w/2,h*.745,'EL FLAMENCO','Barlow Condensed',60*s,'#1c4f8f',wt=800,w=w*.86); L.t(w/2,h*.80,'de mesa · yodada y fluorada','Barlow Condensed',30*s,INK,wt=600,w=w*.86); L.t(w/2,h*.885,'1 kg','Anton',74*s,'#c8141c')
        else: L.t(w/2,h*.10,'SAL EL FLAMENCO','Barlow Condensed',40*s,'#1c4f8f',wt=800,w=w*.86); flamenco(L,w*.53,h*.20,w*.26); y=L.para(w*.08,h*.30,w*.84,'Cosechada a mano en las pampas del sur, lavada en agua de mar y secada al sol.','Barlow Condensed',29*s,INK,wt=600,a='m'); y=L.para(w*.08,y+14*s,w*.84,'Ingredientes: cloruro de sodio, yodato de potasio, fluoruro de sodio, antihumectante.','Barlow Condensed',23*s,INK,a='m'); L.recycle(w*.36,h*.70,58*s,'#1c4f8f'); L.tidy(w*.64,h*.70,58*s,'#1c4f8f'); L.ean(w*.12,h*.78,w*.76,h*.13,41)
        put(d,b,L,0,wear=.02,seed=int(b[0])+42,s=10,scr=.8,edge=4,grime=.10,sh=S)
    sal((624,14,998,895),1); sal((1000,14,1292,895),0); sal((8,252,324,930),1); sal((328,252,603,930),0); L=Lab(274,202,'#e9e6dd'); L.ean(17,16,240,140,41); L.t(137,180,'LOTE 1187  VENCE 11 2028','Share Tech Mono',20,INK); put(d,(32,954,306,1156),L,0,wear=.02,seed=43,grime=.12)
    # condensed milk, three equal thirds
    W,H=2048,570; b=Lab(W,H,'#a9a49a'); put(d,(0,1197,W,1767),b,0,scr=0,rough=.42,metal=1.); L=Lab(W,H,'#f3efe4'); L.box(0,0,W,30,'#1d6b52'); L.box(0,H-30,W,H,'#1d6b52')
    for i in range(3):
        x=341+683*i; nevado(L,x-341,x+342,350,150,'#ffffff','#9fc0d2',5); L.grad(lambda q,S,x=x:q.polygon([((x-341)*S,(H-30)*S)]+[((x-341+u)*S,(338+16*math.sin(u/683*2*math.pi*2))*S) for u in range(0,684,8)]+[((x+342)*S,(H-30)*S)],fill=255),'#1d6b52','#0e4a39',90,0,330,W,H)
        if i<2: L.t(x,92,'Nevadita','Pacifico',112,'#0f5a49',out='#ffffff',ow=6); L.box(x-250,196,x+250,306,'#c8141c',18,'#ffffff',6); L.t(x,232,'LECHE CONDENSADA','Passion One',66,'#ffffff',wt=700,w=470); L.t(x,280,'AZUCARADA','Barlow Condensed',36,'#ffe9a0',wt=800,tr=5); L.octo(x+214,424,128,'AZÚCAR'); L.t(x-262,424,'397 g','Anton',78,'#ffffff','lm'); L.t(x-262,490,'PESO NETO','Barlow Condensed',28,'#d7ecd9','lm',wt=600); L.t(x+44,410,'para postres','Yellowtail',40,'#ffe9a0'); L.t(x+44,454,'de la abuela','Yellowtail',40,'#ffe9a0')
        else: L.t(x,66,'SUSPIRO DE LA CASA','Barlow Condensed',42,'#0f5a49',wt=800); L.para(x-270,96,540,'Cocinar a fuego lento una lata de condensada, una de evaporada y ocho yemas hasta ver el fondo de la olla. Coronar con merengue al oporto y canela.','Barlow Condensed',31,INK,wt=600,a='m'); nutri(L,x-280,372,240,'#ffffff',None,('Energía','1 360 kJ'),(('Azúcares','55 g'),('Grasa','8 g'),('Sodio','110 mg')),20); L.ean(x+20,380,240,130,44)
    put(d,(0,1197,W,1767),L,0,wear=.05,seed=45,s=13,scr=1.6,edge=9,grime=.18,rough=.40,metal=0.)
    # anchovies
    W,H=2048,214; b=Lab(W,H,'#a9a49a'); put(d,(0,1819,W,2033),b,0,scr=0,rough=.42,metal=1.); L=Lab(W,H,'#123d6b'); L.box(0,0,W,14,'#ffd21c'); L.box(0,H-14,W,H,'#ffd21c')
    def fish(x,y,z,f=1): L.poly([(x-f*z,y),(x-f*z*.5,y-z*.17),(x+f*z*.3,y-z*.15),(x+f*z*.72,y-z*.03),(x+f*z,y-z*.17),(x+f*z*.93,y),(x+f*z,y+z*.17),(x+f*z*.72,y+z*.03),(x+f*z*.3,y+z*.13),(x-f*z*.5,y+z*.15)],'#c7d6de'); L.poly([(x-f*z,y),(x-f*z*.5,y-z*.17),(x+f*z*.3,y-z*.15),(x+f*z*.72,y-z*.03),(x-f*z*.4,y-z*.04)],'#5f8197'); L.ell(x-f*z*.82,y-z*.025,z*.035,None,'#101820'); L.line([(x-f*z*.66,y-z*.11),(x-f*z*.62,y),(x-f*z*.67,y+z*.09)],'#38566a',z*.03)
    for x in(420,1440): L.t(x,68,'MAR BRAVO','Racing Sans One',72,'#ffd21c'); L.t(x,138,'ANCHOVETAS','Passion One',84,'#ffffff',wt=700); L.t(x,184,'en aceite vegetal','Yellowtail',34,'#ffd21c'); fish(x-290,72,92); fish(x-276,112,92); fish(x-292,152,92); fish(x+290,72,92,-1); fish(x+276,112,92,-1); fish(x+292,152,92,-1)
    L.para(816,20,214,'Anchoveta peruana, aceite de soya y sal. Rica en omega 3. Conservas San Andrés, Pisco. Reg. San. P2140711.','Barlow Condensed',21,'#ffffff',wt=600); L.t(923,170,'250 g','Anton',46,'#ffd21c'); L.ean(1840,36,180,104,46); L.octo(1100,104,112,'SODIO'); L.t(1930,176,'NO CONTIENE GLUTEN','Barlow Condensed',22,'#ffffff',wt=600)
    put(d,(0,1819,W,2033),L,0,wear=.05,seed=47,s=12,scr=1.4,edge=6,grime=.18,rough=.40,metal=0.)
@fix('CheeseBox_01/CheeseBox_01')
def quesos(d):
    wipe(d,(905,1180,1125,1670),210,16,9,maps=('albedo',)); L=Lab(470,190); L.t(235,72,'QUILLA','Alfa Slab One',118,'#b73c3a',w=462); L.t(235,164,'QUESOS DE ALTURA','Barlow Condensed',42,'#b73c3a',wt=800,w=400,tr=3); put(d,(925,1190,1115,1660),L,270,wear=.20,seed=48,s=7,scr=.6,grime=0,op=.86)
@fix('can_rusted/can_rusted')
def grasa(d):
    k=dict(wear=.26,s=14,scr=.8); retext(d,(290,1515,730,1590),0,'FIERRO VIVO','Rye','#d9d3c4',None,90,26,9,**k); retext(d,(270,1612,760,1824),0,['GRASA PARA','CHASIS Y','RODAMIENTOS'],'Oswald','#2d2a26',600,64,26,9,a='l',**k); wipe(d,(860,1612,1380,1950),40,18,7); L=Lab(500,320); L.para(0,0,500,'Aplicar sobre superficie limpia. No mezclar con otras grasas. Resiste el salitre y el agua. Punto de goteo 180 °C. Mantener lejos de los ojos. Contenido neto 1 kg. Ferreterías Fierro Vivo, Lima.','Lora',38,'#4a423a',a='m'); put(d,(866,1622,1366,1942),L,0,seed=49,grime=0,op=.8,**k); retext(d,(436,1908,592,1942),0,'1 kg NETO','Lora','#4a423a',700,60,12,**k)
@fix('medical_box/medical_box')
def botiquin(d): retext(d,(424,1200,502,1870),90,'PRIMEROS AUXILIOS','Righteous','#b9bdb6',k=200,wear=.05,s=9)
# ------------------------------------------------------------------ safety, street, garden
@fix('korean_fire_extinguisher_01/korean_fire_extinguisher_01_body')
def extintor(d):
    L=Lab(476,178,'#ece9e0',3); L.box(0,0,476,34,'#b3170f'); L.t(12,18,'EXTINTOR PQS · POLVO ABC','Barlow Condensed',30,'#fff','lm',wt=800,w=300); L.t(464,18,'6 kg','Barlow Condensed',32,'#fff','rm',wt=800)
    for i,(q,p) in enumerate((('1','Retire el pasador'),('2','Apunte a la base'),('3','Presione la manija'),('4','Barra de lado a lado'))): x=10+116*i; L.box(x,40,x+110,112,'#fbfaf5',4,'#b3170f',1.5); L.t(x+14,54,q,'Passion One',26,'#b3170f',wt=700); L.ell(x+50,86,7,15,'#b3170f'); L.line([(x+54,72),(x+68,66),(x+90,70+4*i)],INK,3); i==3 and L.d.arc([(x+68)*SS,58*SS,(x+104)*SS,84*SS],300,70,fill=col(INK),width=4); L.t(x+55,104,p,'Barlow Condensed',14,INK,wt=600,w=104)
    for i,q in enumerate('ABC'): L.box(12+38*i,120,46+38*i,154,('#2f7a34','#b3170f','#1c4f8f')[i],3); L.t(29+38*i,138,q,'Passion One',34,'#fff',wt=700)
    L.para(134,116,226,'Sólidos, líquidos inflamables y equipos eléctricos. Recargar cada año o después de usar. Presión 195 psi.','Barlow Condensed',16,INK,wt=600); L.ean(372,116,96,54,51); L.t(12,167,'Extintores San Marcelino S.R.L.','Barlow Condensed',13,INK,'lm',wt=600,w=112); put(d,(389,1198,869,1378),L,0,wear=.03,seed=51,s=6,grime=.12)
    wipe(d,(44,66,624,206),220,26,9,solid=True); K=Lab(560,132); K.t(280,68,'EXTINTOR','Barlow Condensed',138,'#c9c4b8',wt=800,w=548,tr=6); put(d,(52,70,612,202),K,0,wear=.12,seed=52,s=6,scr=1.1,grime=.1)
@fix('korean_fire_extinguisher_01/korean_fire_extinguisher_01_paper')
def tarjeta(d):
    x0,y0,x1,y1=100,118,888,1268; S=shade(d,(x0,y0,x1,y1),50,.8,1.05); wipe(d,(x0-10,y0-10,x1+10,y1+10),300,solid=True); recolor(d,(x0-16,y0-16,x1+16,y1+16),np.ones((y1-y0+32,x1-x0+32),np.float32),(226,223,213)); W,H=x1-x0,y1-y0; L=Lab(W,H); c='#b3231b'; L.box(6,6,W-6,H-6,None,0,c,26); L.box(20,20,W-20,152,c); L.t(W/2,62,'TARJETA DE CONTROL','Barlow Condensed',78,'#f1ede2',wt=800); L.t(W/2,122,'EXTINTOR PORTÁTIL · INSPECCIÓN MENSUAL','Barlow Condensed',36,'#f1ede2',wt=600)
    pen='#1b2f6b'; X=(44,196,392,560,744); L.t(54,196,'N.°','Barlow Condensed',42,INK,'lm',wt=800); L.t(120,194,'014','Caveat',72,pen,'lm',wt=700); L.t(330,196,'UBICACIÓN','Barlow Condensed',42,INK,'lm',wt=800); L.t(506,192,'2.° piso','Caveat',70,pen,'lm',wt=700); L.t(54,262,'TIPO','Barlow Condensed',42,INK,'lm',wt=800); L.t(146,260,'PQS 6 kg','Caveat',70,pen,'lm',wt=700); L.t(430,262,'VENCE','Barlow Condensed',42,INK,'lm',wt=800); L.t(550,258,'mayo','Caveat',70,pen,'lm',wt=700)
    y=304; L.box(44,y,744,y+58,'#e2d4c4'); [L.t((X[i]+X[i+1])/2,y+30,q,'Barlow Condensed',36,INK,wt=800) for i,q in enumerate(('FECHA','REVISÓ','ESTADO','FIRMA'))]; R=random.Random(9); n=('R. Loayza','R. Loayza','Mirtha Q.','R. Loayza','Mirtha Q.','R. Loayza','R. Loayza')
    for i in range(11):
        yy=y+58+64*i; L.line([(44,yy),(744,yy)],INK,2.5)
        if i<7: L.t(120+R.uniform(-8,8),yy+34,f'{R.randrange(2,28)}/{i+1:02d}','Caveat',58,pen if i%3 else '#26262a',wt=700,rot=R.uniform(-3,3)); L.t(294,yy+34,n[i],'Caveat',50,pen if i%3 else '#26262a',wt=700,rot=R.uniform(-2,2),w=184); L.t(476,yy+34,'OK' if i!=4 else 'recarga','Caveat',56,pen if i%3 else '#26262a',wt=700); L.line([(590+k*9,yy+34+R.uniform(-18,18)) for k in range(13)],pen if i%3 else '#26262a',3)
    L.line([(44,y+58+704),(744,y+58+704)],INK,2.5); [L.line([(x,y),(x,y+762)],INK,2.5) for x in X]; L.para(44,y+776,700,'No retirar esta tarjeta. Avise si el precinto está roto.','Barlow Condensed',30,INK,wt=600,a='m'); put(d,(x0,y0,x1,y1),L,0,wear=.03,seed=52,s=9,scr=.7,grime=0,sh=S)
    b=(1070,760,1950,1900); L=Lab(760,900); L.t(380,60,'REVISAR:','Barlow Condensed',60,INK,wt=800); [(L.box(60,128+84*i,100,168+84*i,None,0,INK,3),L.t(124,150+84*i,q,'Barlow Condensed',50,INK,'lm',wt=600)) for i,q in enumerate(('Lugar visible y sin obstáculos','Manómetro en la zona verde','Pasador y precinto','Manguera sin rajaduras','Cilindro sin óxido','Etiqueta legible'))]; L.t(380,760,'CENTRAL DE EMERGENCIAS 106 · BOMBEROS 116','Barlow Condensed',42,'#b3231b',wt=800,w=720); put(d,(1130,900,1890,1800),L,0,wear=.05,seed=53,s=9,grime=0,op=.9)
@fix('korean_public_payphone_01/korean_public_payphone_01')
def telefono(d):
    wipe(d,(24,34,330,150),60,18,9); L=Lab(300,92); L.haz('ex',18,20,30,'#c9c9c4','#16161a'); L.t(42,18,'AVISO AL USUARIO','Barlow Condensed',26,'#c9c9c4','lm',wt=800); [L.t(8,48+24*i,'•  '+q,'Barlow Condensed',19,'#c9c9c4','lm',wt=600) for i,q in enumerate(('Apoye su tarjeta hasta oír el tono','No olvide retirarla al terminar'))]; put(d,(36,48,336,140),L,0,wear=.02,seed=54,scr=.3,grime=0)
    # stickers of a lima street phone
    wipe(d,(650,50,770,170),200,solid=True); K=Lab(104,104); K.ell(52,52,51,None,'#ffd21c','#b3170f',5); K.t(52,30,'CERRAJERO','Barlow Condensed',21,'#b3170f',wt=800,w=80); K.t(52,54,'24 HRS','Passion One',36,INK,wt=700); K.t(52,80,'555-0142','Barlow Condensed',20,INK,wt=800); put(d,(658,58,762,162),K,0,wear=.12,seed=55,s=7,edge=2,tilt=-7); wipe(d,(640,344,752,384),60,20,7); K=Lab(104,30); K.t(52,15,'EMERGENCIAS','Barlow Condensed',28,'#b3231b',wt=800,w=100); put(d,(644,349,748,379),K,0,wear=.03,seed=56,grime=0)
    # card reader sticker (reads bottom to top in the atlas)
    K=Lab(228,91,'#f2a900',8); K.box(6,20,222,86,'#f1ede2',5); K.t(114,11,'APOYE SU TARJETA AQUÍ','Barlow Condensed',18,INK,wt=800,w=200); K.t(76,42,'Señal+','Righteous',44,'#1c4f8f',w=124); K.t(76,72,'recarga y habla','Yellowtail',24,'#b3170f'); [K.d.arc([(176-r)*SS,(53-r)*SS,(176+r)*SS,(53+r)*SS],-50,50,fill=col('#1c4f8f'),width=9) for r in(12,22,32)]; K.box(156,40,172,66,'#1c4f8f',3); put(d,(288,641,379,869),K,270,wear=.03,seed=57,grime=.05)
    # operator panel (upside down)
    L=Lab(262,268,'#a9abac',20); L.box(6,6,256,262,None,16,'#d9dad8',2); L.t(18,30,'Ondafón','Righteous',36,'#17171a','lm',w=146); L.t(18,60,'TELEFONÍA PÚBLICA','Barlow Condensed',17,INK,'lm',wt=600); L.t(18,90,'MONEDAS Y TARJETA','Barlow Condensed',25,INK,'lm',wt=800,w=150); y=108
    for q in('Acepta S/ 0.10, 0.20, 0.50 y 1','Tarjeta Señal+','Llamada local: 60 s por S/ 0.50','Emergencias sin costo'): y=L.para(18,y+3,146,'· '+q,'Barlow Condensed',17,INK,wt=600,lead=1.08)
    for i in range(4): L.box(176,18+60*i,246,72+60*i,'#c9cac8',2,INK,1.5); q=(211,45+60*i); (L.poly([(q[0]-22,q[1]+4),(q[0]-10,q[1]-14),(q[0]+12,q[1]-14),(q[0]+22,q[1]+4),(q[0]+12,q[1]-2),(q[0]-12,q[1]-2)],INK) if i==0 else L.ell(q[0],q[1],13,None,None,INK,3) or L.t(q[0],q[1],'S/','Barlow Condensed',18,INK,wt=800) if i==1 else [L.box(q[0]-14+10*(k%3),q[1]-16+9*(k//3),q[0]-7+10*(k%3),q[1]-10+9*(k//3),INK) for k in range(12)] if i==2 else (L.box(q[0]-20,q[1]-12,q[0]+20,q[1]+12,None,3,INK,3),L.box(q[0]-20,q[1]-6,q[0]+20,q[1],INK)))
    put(d,(809,662,1071,930),L,180,wear=.02,seed=58,s=8,grime=.08)
def _hv(d,b,rot,seed,bg='#d9a21c'): K=Lab(100,120); K.haz('bolt',50,40,84,'#201d18',bg); K.box(2,80,98,118,'#201d18',4); K.box(5,83,95,115,bg,3); K.t(50,91,'PELIGRO','Barlow Condensed',15,'#201d18',wt=800); K.t(50,106,'ALTA TENSIÓN','Barlow Condensed',18,'#201d18',wt=800,w=84); put(d,b,K,rot,wear=.05,seed=seed,s=6,edge=1,grime=.2)
def _ko(d,b,rot,seed): K=Lab(144,150,'#dcd9cf',5); K.box(3,3,141,46,'#b3231b',4); K.t(72,25,'PELIGRO','Passion One',42,'#f1ede2',wt=700); K.t(72,63,'NO TOCAR','Barlow Condensed',28,INK,wt=800); K.haz('bolt',72,98,54,'#201d18','#d9a21c'); K.t(72,137,'solo personal autorizado','Barlow Condensed',14,INK,wt=600); put(d,b,K,rot,wear=.05,seed=seed,s=6,edge=1,grime=.2)
@fix('utility_box_01/utility_box_01')
def tablero(d):
    for i,b in enumerate(((550,1138,662,1266),(1420,1122,1532,1252))): wipe(d,b,260,solid=True); _hv(d,(b[0]+6,b[1]+4,b[2]-6,b[3]-4),180,60+i)
    _ko(d,(766,1806,912,1956),180,62)
@fix('utility_box_02/utility_box_02')
def tablero2(d):
    for i,b in enumerate(((1390,1306,1494,1398),(630,1908,738,2002))): wipe(d,b,230,solid=True); _hv(d,(b[0]+2,b[1]+2,b[2]-2,b[3]-2),270,63+i)
    _ko(d,(840,1400,960,1517),270,65)
@fix('WetFloorSign_01/WetFloorSign_01')
def piso(d):
    y,x=np.mgrid[0:2048,0:2048]; n=noise(2048,2048,60,66,3)[...,None]; b=d['albedo'][1200:1500,900:1200].reshape(-1,3).mean(0)/255
    for q in((90,660,420,1280),(240,1610,880,1960)): x0,y0,x1,y1=q; fill(d,q,np.repeat(np.repeat(b[None,None],y1-y0,0),x1-x0,1)*(1+.006*n[y0:y1,x0:x1]))
    def art(): L=Lab(330,600); L.t(165,52,'CUIDADO','Anton',78,INK,w=316); L.haz('slip',165,238,300,INK,'#cfc02e',.06); L.t(165,420,'PISO','Anton',72,INK,w=316); L.t(165,510,'MOJADO','Anton',72,'#a3151a',w=316); [(L.poly([(60+42*i,552+14*(i%2)),(51+42*i,574+14*(i%2)),(69+42*i,574+14*(i%2))],'#1c4f8f'),L.ell(60+42*i,576+14*(i%2),10,None,'#1c4f8f')) for i in range(6)]; return L
    put(d,(92,670,422,1270),art(),180,wear=.012,seed=66,s=7,grime=0); put(d,(262,1624,862,1954),art(),270,wear=.012,seed=67,s=7,grime=0)
@fix('propane_tank/propane_tank')
def balon(d):
    clone(d,(560,1015,945,1205),-400,20,24); K=Lab(620,330); K.poly([(60,150),(96,40),(120,96),(142,60),(178,150),(160,206),(119,226),(78,206)],'#f2a900'); K.poly([(92,160),(120,104),(148,160),(136,194),(119,202),(102,194)],'#d9d4c6'); K.t(208,112,'PetroSur','Righteous',124,'#e3ded2','lm',w=404); K.box(208,186,612,192,'#e3ded2'); K.t(208,228,'GAS PROPANO · INFLAMABLE','Barlow Condensed',46,'#e3ded2','lm',wt=800,w=404); K.t(208,282,'NO ACERCAR AL FUEGO','Barlow Condensed',40,'#e3ded2','lm',wt=600)
    put(d,(560,820,890,1440),K,90,wear=.10,seed=68,s=10,scr=1.4,grime=.12); K=Lab(300,150); K.t(150,40,'TARA 14.6 kg','Saira Stencil One',46,'#e3ded2',w=290); K.t(150,100,'R.H. 08-2031','Saira Stencil One',38,'#e3ded2',w=290); put(d,(560,1700,710,2000),K,90,wear=.16,seed=69,s=8,grime=.1)
@fix('propane_torch/propane_torch')
def soplete(d):
    wipe(d,(470,790,590,1020),160,20,11); wipe(d,(225,1070,610,1640),60,14,9); K=Lab(240,120); K.t(120,42,'PetroSur','Righteous',62,'#e3e6ea',w=230); K.t(120,94,'CARTUCHO 400 g','Barlow Condensed',32,'#e3e6ea',wt=800); put(d,(470,784,590,1024),K,90,wear=.05,seed=70,grime=0); K=Lab(540,290); y=K.para(0,0,540,'Gas butano-propano para soplete. Enroscar con la válvula cerrada, lejos de toda llama. Encender al aire libre. No perforar ni quemar el cartucho, ni aun vacío. No dejar en el auto al sol.','Barlow Condensed',32,'#e3e6ea',wt=600); K.t(0,y+22,'Envasado en Callao, Perú. Reg. OGH-0417','Barlow Condensed',28,'#e3e6ea','lm'); K.recycle(500,y+30,54,'#e3e6ea'); put(d,(232,1086,522,1626),K,90,wear=.05,seed=71,grime=0)
@fix('modified_thermos/modified_thermos')
def termo(d):
    K=Lab(222,112); K.box(1,1,221,111,'#d6d1c2',54); K.box(8,8,214,104,'#b0532f',48); K.box(17,17,205,95,'#d6d1c2',40); K.box(21,21,201,91,None,36,INK,2.5); K.t(111,36,'TERMO','Barlow Condensed',19,INK,wt=600,tr=4); K.t(111,58,'ANDARIEGO','Passion One',38,INK,wt=700,w=160); K.t(111,79,'2 LITROS','Barlow Condensed',17,INK,wt=600,tr=3); put(d,(575,1563,687,1785),K,90,wear=.03,seed=72,s=5,scr=.5)
@fix('fire_alarm/fire_alarm')
def alarma(d):
    for b,t in(((1592,440,1672,592),'JALE'),((1592,676,1672,876),'ABAJO')): retext(d,b,90,t,'Oswald','#b3231b',600,200,24,9,wear=.03,s=6)
    # the recessed fields that carried raised English words: clean red, then our words in relief (see comps.sin_letras)
    r=np.array([184,45,46],np.float32)
    for (x0,y0,x1,y1),rot,W,lines in(((614,107,771,387),90,280,[(140,81,'ALARMA',108,262)]),((13,50,293,207),180,280,[(140,45,'CONTRA',58,190),(140,110,'INCENDIO',72,258)]),((1718,516,1816,941),90,425,[(212,49,'CENTELLA',78,330)])):
        h,w=y1-y0,x1-x0; y,x=np.mgrid[0:h,0:w].astype(np.float32); e=np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y)); k=np.clip((e-2)/9,0,1); ao=.52+.44*(1-np.exp(-np.maximum(e,0)/14)); n=noise(h,w,26,x0+y0,4)
        L=Lab(W,(w if rot in(90,270) else h)); [L.t(a,b,t,'Barlow Condensed',z,'#e9e6de',wt=800,w=q,tr=1.5) for a,b,t,z,q in lines]; m=np.ascontiguousarray(np.rot90(L.arr()[...,3],-rot//90%4)); sh=cv2.GaussianBlur(cv2.dilate(m,np.ones((5,5),np.uint8)),(0,0),5)
        a=d['albedo'][y0:y1,x0:x1].astype(np.float32); c=r*(1-.10*np.clip(.5+.5*n,0,2)[...,None])*(1-.30*np.exp(-e/7)[...,None])*(1-.28*sh[...,None]); d['albedo'][y0:y1,x0:x1]=(a*(1-k[...,None])+c*k[...,None]).clip(0,255).astype(np.uint8)
        o=d['orm'][y0:y1,x0:x1].astype(np.float32); t=np.stack([255*ao*(1-.42*sh*(1-m)),np.full((h,w),104.)+10*n,np.zeros((h,w))],2); d['orm'][y0:y1,x0:x1]=(o*(1-k[...,None])+t*k[...,None]).clip(0,255).astype(np.uint8)
        q=d['normal'][y0:y1,x0:x1].astype(np.float32); g=np.array([128,128,255.])+np.stack([noise(h,w,9,x0+3,3),noise(h,w,9,x0+4,3),np.zeros((h,w))],2)*2.; k2=np.clip((e-9)/5,0,1)[...,None]; d['normal'][y0:y1,x0:x1]=(q*(1-k2)+g*k2).clip(0,255).astype(np.uint8)
        q=put(d,(x0,y0,x1,y1),L,rot,wear=.008,seed=x0+7,s=5,scr=.2,grime=.10,rough=.42,metal=0); emboss(d,(x0,y0,x1,y1),q,4.5,1.3)
@fix('water_manhole_cover/water_manhole_cover')
def agua(d):
    """the band under the old word WATER: bevels and shadows of its letters go, contact shadow of the new ones (comps.agua) comes"""
    import comps as C
    P=C.letters(**C.AGUA)
    for (u0,u1),(v0,v1),sg,(a0,a1) in(((986,1134),(342,709),1,(352,404)),((127,276),(333,700),-1,(338,392))):      # u across the band, v along it; a0..a1 = blank end
        U=np.arange(u0,u1); s0,s1=a1-6,v1-1; r=np.random.default_rng(u0); h=a1-a0; m=np.zeros((v1-v0,u1-u0),np.float32)
        for L in P:      # letters in texels of this island (see the affine maps in comps.planar): 1370 texels per metre
            for i,q in enumerate(L):
                X=q[:,0]; z=-q[:,1]; u=(1134-1370*(z+.0543)) if sg>0 else (127+1370*(z+.0543)); v=(342+1370*(X+.2681)) if sg>0 else (700-1370*X); cv2.fillPoly(m,[np.round(np.c_[u-u0,v-v0]*16).astype(np.int32)],1. if i==0 else 0.,cv2.LINE_AA,4)
        w=u1-u0; e=np.clip((np.minimum(np.arange(w),w-1-np.arange(w))-3)/7.,0,1)[None,:,None]
        for k in('normal','orm'):
            t=d[k][a0:a1,u0:u1].astype(np.float32); V=np.arange(s0,s1); o=np.zeros((len(V),w,3),np.float32); c=np.zeros((len(V),1,1),np.float32); y=-int(r.integers(4,h//2))
            if k=='orm': t=t*0+np.median(t,0)[None]+(t-cv2.GaussianBlur(t,(0,0),5))
            while y<len(V):
                q=t.copy(); q[:,14:-14]=np.roll(t[:,14:-14],int(r.integers(10,90)),1) if k=='normal' else t[:,14:-14]; f=np.clip(np.minimum(np.arange(h)+1,h-np.arange(h))/8.,0,1)[:,None,None]; i0,i1=max(y,0),min(y+h,len(V)); o[i0:i1]+=(q*f)[i0-y:i1-y]; c[i0:i1]+=f[i0-y:i1-y]; y+=h-8
            o/=np.maximum(c,1e-3); b=d[k][s0:s1,u0:u1].astype(np.float32); d[k][s0:s1,u0:u1]=(b*(1-e)+o*e).clip(0,255).astype(np.uint8)
        g=cv2.GaussianBlur(cv2.dilate(m,np.ones((3,3),np.uint8)),(0,0),4.); b=d['orm'][v0:v1,u0:u1].astype(np.float32); b[...,0]*=1-.62*np.clip(g*1.5,0,1); d['orm'][v0:v1,u0:u1]=b.astype(np.uint8); a=d['albedo'][v0:v1,u0:u1].astype(np.float32); d['albedo'][v0:v1,u0:u1]=(a*(1-.30*np.clip(g*1.4,0,1))[...,None]).astype(np.uint8)
@fix('cigarette_pack/cigarette_pack')
def medianoche(d):
    M='Medianoche'; pf='Playfair Display'; w=dict(wear=.02,s=7); K='#17171a'; W='#e9e4da'; G='#b98a3a'
    for b,r,c in(((294,1410,765,1519),0,K),((1198,516,1292,989),270,K),((1852,516,1950,989),270,W),((290,970,770,1085),180,W),((304,430,762,488),180,K)): 
        if b[1]!=430: retext(d,b,r,M,pf,c,900,150,26,9,h=.86,pad=30,**w)
        else: wipe(d,(290,426,780,500),150,26,9)
    for b in((84,955,180,1092),(880,955,986,1106),(940,430,1036,604),(60,430,110,592),(880,1890,980,1944)): wipe(d,b,200,26,9)
    for b,r in(((348,1566,722,1600),0),((1357,619,1388,898),270)): retext(d,b,r,'TABACO RUBIO DE TARAPOTO','Barlow Condensed',G,600,70,16,7,**w)
    for b,r in(((882,1330,976,1912),90),((1096,1089,1704,1187),0)): retext(d,b,r,'FILTRO ESPECIAL',pf,W,700,170,26,9,h=.9,**w)
    for b,r in(((834,1330,867,1912),90),((1096,1196,1704,1231),0)): retext(d,b,r,'Mezcla suave de tabacos rubios y negros','Barlow Condensed',W,600,70,22,7,h=.8,**w)
    for b,r in(((812,1946,990,1982),0),((1722,1060,1754,1232),270)): retext(d,b,r,'Hecho en Perú','Barlow Condensed',W,600,60,22,7,h=.7,**w)
    for b,r in(((106,1310,170,1810),90),((1090,322,1580,388),0)): retext(d,b,r,['FUMAR DAÑA GRAVEMENTE','SU SALUD Y LA DE LOS SUYOS'],'Barlow Condensed',W,800,90,22,7,h=.92,**w)
    for b,r in(((66,1858,210,1988),0),((1630,284,1756,428),270)): retext(d,b,r,['CON FILTRO','20','CIGARRILLOS'],'Barlow Condensed',W,800,120,22,9,h=.9,**w)
    retext(d,(549,190,577,412),270,M,pf,G,700,70,20,7,h=.8,wear=0)
    for b in((290,1400,775,1530),(1190,506,1300,1000),(1845,506,1960,1000),(280,960,780,1095),(290,420,780,500),(80,940,190,1100),(875,940,992,1115),(930,425,1042,610),(55,425,115,600),(872,1320,990,1950),(1080,1080,1720,1195)): wipe(d,b,220,3,11,maps=('normal',))       # the old names are pressed into the card as well
@fix('cement_bag/cement_bag')
def cemento(d):
    Kr='#26231f'; tan='#c0946a'; red='#c22a26'
    def cond(L,x,y,z,c): L.poly([(x-z,y+.42*z),(x,y-.62*z),(x+z,y+.42*z),(x+.62*z,y+.42*z),(x,y-.14*z),(x-.62*z,y+.42*z)],c); L.poly([(x-.44*z,y+.42*z),(x,y-.02*z),(x+.44*z,y+.42*z)],c)
    for b in((130,96,770,246),(1196,72,1840,222)): clear(d,b,np.median(d['albedo'][b[1]:b[3],b[0]-60:b[0]-6].reshape(-1,3),0),52,11); L=Lab(b[2]-b[0]-40,b[3]-b[1]-40); L.t(L.w/2,L.h/2,'FARALLÓN','Archivo Black',106,tan,w=L.w); put(d,(b[0]+20,b[1]+20,b[2]-20,b[3]-20),L,180,wear=.08,seed=80,s=9,grime=.06)
    # back panel, reads bottom to top
    for b in((176,404,560,1010),(560,404,1200,1010)): wipe(d,b,120,16,9,seed=81)
    L=Lab(600,1010); x=300; L.t(x,58,'FARALLÓN','Archivo Black',112,Kr,w=580); L.t(x,128,'CEMENTO PORTLAND TIPO I','Barlow Condensed',46,Kr,wt=800,w=580); L.line([(8,162),(592,162)],Kr,3); L.t(8,212,'42.5 kg','Archivo Black',66,Kr,'lm'); L.t(592,200,'USO GENERAL','Barlow Condensed',38,Kr,'rm',wt=800); L.t(592,234,'NTP 334.009','Barlow Condensed',30,Kr,'rm',wt=600); L.line([(8,258),(592,258)],Kr,3)
    y=L.para(8,272,584,'Cemento de uso general para vaciados, asentado de ladrillo y tarrajeo. Molido y envasado en la costa central.','Barlow Condensed',31,Kr,wt=600)
    L.line([(8,y+10),(592,y+10)],Kr,3); L.t(8,y+38,'MEZCLAS POR BOLSA','Barlow Condensed',36,Kr,'lm',wt=800); y+=62
    for a,b,c in(('Concreto f´c 210','2 baldes arena','3 baldes piedra'),('Asentado','4 baldes arena','—'),('Tarrajeo','5 baldes arena fina','—')): L.t(8,y+20,a,'Barlow Condensed',30,Kr,'lm',wt=800); L.t(250,y+20,b,'Barlow Condensed',30,Kr,'lm',wt=600); L.t(592,y+20,c,'Barlow Condensed',30,Kr,'rm',wt=600); y+=40
    L.line([(8,y+8),(592,y+8)],Kr,3); L.t(8,y+36,'ALMACENAMIENTO','Barlow Condensed',36,Kr,'lm',wt=800); y=L.para(8,y+58,584,'Sobre parihuelas, bajo techo y lejos de la humedad de la costa. Máximo 10 bolsas por ruma. Usar antes de 60 días.','Barlow Condensed',31,Kr,wt=600); L.line([(8,y+10),(592,y+10)],Kr,3)
    for i,t in enumerate(('MASCARILLA','GUANTES','NO MOJAR','MÁX. 10')): q=8+148*i; L.box(q,y+26,q+138,y+142,None,10,Kr,4); L.t(q+69,y+126,t,'Barlow Condensed',22,Kr,wt=800); c=(q+69,y+70); [lambda:(L.ell(c[0],c[1],34,28,Kr),L.line([(c[0]-34,c[1]-6),(c[0]-54,c[1]-24)],Kr,5),L.line([(c[0]+34,c[1]-6),(c[0]+54,c[1]-24)],Kr,5)),lambda:(L.box(c[0]-20,c[1]-8,c[0]+22,c[1]+36,Kr,8),[L.box(c[0]-20+11*k,c[1]-34,c[0]-11+11*k,c[1],Kr,4) for k in range(4)]),lambda:(L.d.pieslice([(c[0]-42)*SS,(c[1]-34)*SS,(c[0]+42)*SS,(c[1]+50)*SS],180,360,fill=col(Kr)),L.line([(c[0],c[1]),(c[0],c[1]+34),(c[0]+10,c[1]+38)],Kr,5)),lambda:[L.box(c[0]-34,c[1]-34+15*k,c[0]+34,c[1]-23+15*k,Kr,4) for k in range(5)]][i]()
    L.ean(8,y+160,220,96,82,bg='#cfa87e',fg=Kr); L.para(246,y+164,346,'Cementos Farallón S.A. Grupo Farallón. Planta Conchán, Lima.','Barlow Condensed',28,Kr,wt=600); put(d,(182,406,1192,1006),L,270,wear=.06,seed=83,s=7,scr=.8,grime=0,op=.94)
    # front panel, reads top to bottom
    clear(d,(150,1226,1190,1920),np.median(d['albedo'][1300:1900,540:650].reshape(-1,3),0),26,9,thin=True); L=Lab(690,1010); x=345; cond(L,x,150,150,red); L.t(x,290,'FARALLÓN','Archivo Black',128,red,w=680); L.t(x,372,'CEMENTO','Archivo Black',74,Kr,tr=12); L.t(x,430,'FIRME COMO EL ACANTILADO','Barlow Condensed',42,Kr,wt=800,tr=3); L.box(0,520,690,640,'#1f6a50'); L.t(24,580,'TIPO I','Archivo Black',68,'#e8dcc4','lm'); L.t(666,580,'42.5 kg','Archivo Black',68,'#e8dcc4','rm'); L.t(x,690,'CONTENIDO NETO · INDUSTRIA PERUANA','Barlow Condensed',36,Kr,wt=800); L.t(x,752,'Obras · Veredas · Techos · Columnas','Yellowtail',52,red,w=640); put(d,(160,1230,1170,1920),L,90,wear=.08,seed=84,s=8,scr=1.,grime=0,op=.94)
    # gussets
    for b,r,s in(((1428,888,1560,1900),90,85),((1682,852,1812,1860),270,86)): wipe(d,b,140,16,9); L=Lab(b[3]-b[1],b[2]-b[0]); cond(L,72,66,54,Kr); L.t(470,54,'FARALLÓN','Archivo Black',92,Kr,w=600); L.t(470,112,'CEMENTO PORTLAND TIPO I','Barlow Condensed',32,Kr,wt=800,tr=2); L.t(900,54,'42.5 kg','Archivo Black',50,Kr,w=200); L.t(900,100,'USO GENERAL','Barlow Condensed',30,Kr,wt=600); put(d,b,L,r,wear=.07,seed=s,s=7,scr=.8,grime=0,op=.94)
@fix('compost_bags/compost_bags')
def tierra(d):
    def art():
        L=Lab(431,642); L.box(5,0,428,125,'#2f4a2c',8); L.poly([(5,0),(428,0),(428,84),(330,92),(216,125),(102,92),(5,84)],'#d9702a'); L.t(216,42,'Vivero Lúcuma','Lobster',66,'#f3ead2',w=392,sh=(3,3,'#5a2a10')); L.t(216,92,'desde 1986','Yellowtail',22,'#f3ead2'); L.box(9,120,112,148,'#6fa33a',4); L.t(60,135,'100 % orgánico','Barlow Condensed',18,'#16240f',wt=800,w=94)
        L.t(216,184,'TIERRA','Archivo Black',58,'#2b2622',w=220); L.t(216,234,'PREPARADA','Barlow Condensed',50,'#2b2622',wt=800,w=226); L.box(12,572,82,642,'#2f93c4',8); L.t(47,596,'50','Archivo Black',36,'#ffffff'); L.t(47,626,'LITROS','Barlow Condensed',20,'#ffffff',wt=800); L.box(153,598,352,642,'#7a4fb3'); L.t(252,620,'macetas · jardines · huertos','Barlow Condensed',20,'#ffffff',wt=600,w=188); return L
    for b,r in(((1089,582,1520,1224),180),((573,1344,1004,1986),180),((1098,1344,1529,1986),180),((817,58,1459,489),270)):
        x0,y0,x1,y1=b; q=(x0+30,y1-268,x1-60,y1-124) if r==180 else (x0+124,y0+60,x0+268,y1-30); wipe(d,q,110,24,9); put(d,b,art(),r,wear=.05,seed=x0+87,s=8,scr=.9,grime=.14)
    K='#45433c'; T=Lab(122,150); T.box(1,1,121,149,None,0,K,1.2); [T.line([(1,y),(121,y)],K,1) for y in(15,121)]; T.t(8,8.5,'Análisis','Barlow Condensed',13,K,'lm',wt=800); T.t(114,8.5,'Contenido','Barlow Condensed',13,K,'rm',wt=800)
    for i,(n,v) in enumerate((('Nitrógeno (%)','1.6'),('Fósforo (%)','0.7'),('Potasio (%)','0.8'),('Calcio (%)','0.5'),('Magnesio (%)','0.2'),('Hierro (ppm)','175'),('Cobre (ppm)','2'),('Zinc (ppm)','24.5'),('Manganeso (ppm)','96.5'),('Relación C/N','15.5'))): T.t(8,21+10.2*i,n,'Barlow Condensed',10.5,K,'lm',wt=600); T.t(112,21+10.2*i,v,'Barlow Condensed',10.5,K,'rm',wt=600)
    T.para(7,123,110,'Valores referenciales, varían con el lote. Conserve el saco cerrado y a la sombra.','Barlow Condensed',8.2,K,wt=600,lead=1.05)
    for i,(b,r) in enumerate((((114,123,264,245),90),((119,652,241,802),180),((635,650,757,800),180),((300,1767,422,1917),0))): wipe(d,(b[0]-5,b[1]-5,b[2]+5,b[3]+5),36,13,5); put(d,b,T,r,wear=.012,seed=230+i,s=5,scr=.15,grime=0,op=.82)
@fix('compost_bag_02/compost_bag_02')
def humus(d):
    c='#23352f'; wipe(d,(164,1362,232,1470),110,18,9); wipe(d,(236,1236,342,1590),120,18,9); L=Lab(110,70); L.t(55,38,'Lúcuma','Lobster',40,c,w=100); put(d,(166,1360,236,1470),L,270,wear=.12,seed=88,s=6,grime=0,tilt=-4); L=Lab(350,104); L.t(175,26,'HUMUS DE LOMBRIZ','Barlow Condensed',52,c,wt=800,w=344); L.box(56,62,294,92,c); L.t(175,77,'ABONO ORGÁNICO DE PRIMERA','Barlow Condensed',22,'#6f918b',wt=800,w=226); put(d,(236,1238,340,1588),L,270,wear=.14,seed=89,s=6,grime=0,tilt=-3)
def _ring(d,pts,txt,z,seed,c='#ddd8cf'):
    """stencil text along a polyline given in atlas texels"""
    P=np.array(pts,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; f=F('Saira Stencil One',z*SS); dr=ImageDraw.Draw(Image.new('L',(4,4))); w=[dr.textlength(q,font=f)/SS+z*.10 for q in txt]; k=min(1.,s[-1]/sum(w)); u=(s[-1]-sum(w)*k)/2; x0,y0=(P.min(0)-z).astype(int); L=Lab(*(np.ptp(P,axis=0)+2*z))
    for q,l in zip(txt,w): t=u+l*k/2; p=[np.interp(t,s,P[:,i]) for i in(0,1)]; g=[np.interp(t+4,s,P[:,i])-np.interp(t-4,s,P[:,i]) for i in(0,1)]; q!=' ' and L.t(p[0]-x0,p[1]-y0,q,'Saira Stencil One',z*k,c,rot=math.degrees(math.atan2(g[1],g[0]))); u+=l*k
    put(d,(x0,y0,x0+L.w,y0+L.h),L,0,wear=.26,seed=seed,s=7,scr=.6,grime=0,op=.92)
@fix('lifebuoy/lifebuoy')
def salvavidas(d):
    for pts,dx,dy in(([(1262,1400),(1330,1540),(1420,1690),(1530,1840)],-84,46),([(1640,390),(1740,470),(1830,600),(1880,790)],-92,58)):
        x0,y0,x1,y1=min(p[0] for p in pts)-56,min(p[1] for p in pts)-40,max(p[0] for p in pts)+56,max(p[1] for p in pts)+40; m=np.zeros((y1-y0,x1-x0),np.uint8); cv2.polylines(m,[np.array([(a-x0,b-y0) for a,b in pts],np.int32)],False,1,92,cv2.LINE_AA); clone(d,(x0,y0,x1,y1),dx,dy,12,mask=m.astype(np.float32))
    _ring(d,[(1530,1846),(1416,1690),(1326,1540),(1256,1392)],'COSTA VERDE',62,90); _ring(d,[(1884,800),(1832,604),(1742,470),(1640,384)],'MIRAFLORES',62,91)
# ------------------------------------------------------------------ electronics
@fix('Camera_01/Camera_01_body')
def viston(d):
    c='#d8d8d4'; wipe(d,(1510,1166,1736,1290),60,26,7); wipe(d,(1270,1306,1456,1350),60,26,7); L=Lab(226,110); L.t(113,22,'VISTÓN ÓPTICA S.A.','Oswald',26,c,w=214); L.t(113,54,'LIMA · PERÚ','Oswald',22,c); L.t(113,92,'PAT. PEND.','Oswald',18,c); put(d,(1510,1170,1736,1280),L,180,wear=.02,seed=92,s=5,scr=.2,grime=0); retext(d,(1284,1318,1446,1338),180,'V3 – 041 772','Oswald',c,400,wp=False,wear=.02,s=5,scr=.2)
@fix('Camera_01/Camera_01_lens_body')
def viston_lente(d):
    wipe(d,(40,420,930,468),40,26,7); L=Lab(880,34); L.t(6,17,'VISTÓN','Oswald',28,'#dadad6','lm',tr=3); L.t(200,17,'NEBULAR  1:1.4 / 50','Oswald',28,'#dadad6','lm',tr=2); L.t(790,17,'E 46','Oswald',28,'#dadad6','lm',tr=2); put(d,(44,426,924,460),L,0,wear=.01,seed=93,s=5,scr=.2,grime=0)
@fix('cassette_player/cassette_player_body')
def grabadora(d):
    wipe(d,(760,1588,1082,1640),60,18,7); L=Lab(322,46); L.t(8,24,'Ondafón','Righteous',34,'#17171a','lm'); L.t(312,26,'Grabadora TR-12','Barlow Condensed',25,'#2a2a2e','rm',wt=600); put(d,(760,1590,1082,1636),L,180,wear=.03,seed=94,s=5,scr=.3,grime=0)
    for b,t in(((644,1188,689,1204),'Grabar'),((732,1192,787,1208),'Parar'),((808,1198,841,1215),'Tocar'),((865,1205,906,1222),'Avance'),((931,1209,979,1226),'Retro.'),((987,1213,1035,1229),'Grabar')): wipe(d,(b[0]-6,b[1]-5,b[2]+6,b[3]+5),44,14,5); K=Lab(60,20); K.t(30,10,t,'Barlow Condensed',19,'#1c1c20',wt=600,w=58); q=((b[0]+b[2])/2,(b[1]+b[3])/2); put(d,(q[0]-30,q[1]-10,q[0]+30,q[1]+10),K,180,scr=0,grime=0)
@fix('cassette_player/cassette_player_tape')
def cinta(d):
    for b,r in(((268,548,1015,664),0),((263,1800,1010,1916),180)):
        wipe(d,b,70,30,9); L=Lab(747,116); L.t(360,52,'Valses y jaranas','Homemade Apple',50,'#22242c',w=640,rot=-1); put(d,b,L,r,wear=.02,seed=95+r,s=5,grime=0)
    for b,r in(((155,936,1136,991),0),((130,1478,1106,1536),180)): retext(d,b,r,'ALTA FIDELIDAD','Orbitron','#2b2822',700,120,26,9,h=.66,tr=14,wear=.03,s=6)
    for b,r in(((1020,842,1166,878),0),((92,1596,238,1634),180)): retext(d,b,r,'MINUTOS','Barlow Condensed','#2b2822',800,50,26,7,h=.72,wear=.02)
    for b in((250,540,1030,676),(250,1790,1020,1926),(140,926,1150,1002),(116,1468,1120,1546),(1010,832,1176,888),(82,1586,248,1644)): wipe(d,b,64,4,9,maps=('normal',))
@fix('gaming_console/gaming_console')
def kondor(d): wipe(d,(410,1342,510,1824),200,6,9,maps=('normal',)); b,q=retext(d,(424,1356,494,1809),270,'KÓNDOR','Righteous','#dcdcd8',None,190,26,9,wear=.02,tr=6); emboss(d,b,q,1.4)
@fix('vintage_video_camera/vintage_video_camera')
def viston_cine(d):
    L=Lab(238,66,'#0f0f10'); L.t(12,34,'VISTÓN','Bebas Neue',58,'#d6d6d0','lm',w=150); L.poly([(176,2),(236,2),(214,64),(154,64)],'#d6d6d0'); L.t(194,34,'7','Racing Sans One',58,'#0f0f10'); put(d,(22,811,260,877),L,0,wear=.03,seed=96,s=5,grime=.1); wipe(d,(46,1230,386,1272),60,26,7); retext(d,(66,1238,366,1262),0,'VISTÓN – ÓPTICA S.A. LIMA','Share Tech Mono','#c4c4bd',wp=False,wear=.05,s=5)
@fix('Television_01/Television_01')
def ondalux(d):
    wipe(d,(764,1424,952,1466),90,24,7); L=Lab(190,40); L.t(95,21,'ONDALUX','Righteous',34,'#2a2a2c',w=180); put(d,(762,1425,952,1465),L,0,wear=.03,seed=97,s=5,grime=0); wipe(d,(1030,1516,1070,1700),90,24,7); L=Lab(170,34); L.t(85,18,'ONDALUX','Righteous',30,'#cfcfca',w=160); put(d,(1034,1520,1068,1690),L,270,wear=.03,seed=98,s=5,grime=0)
    L=Lab(138,60,'#cfcbc0'); L.t(69,22,'ONDALUX','Righteous',30,INK,w=126); L.t(69,45,'Mod. OL-14B  N.° 57894','Barlow Condensed',14,INK,wt=600,w=126); put(d,(1703,100,1763,238),L,90,wear=.03,seed=99,s=5,grime=.1); retext(d,(1505,630,1625,658),180,'PELIGRO','Barlow Condensed','#a9a9a5',800,80,8,7,wear=.02)
    b=(1312,1500,1578,1690); S=shade(d,b,24,.35,1.05,1.2); m=np.clip((d['albedo'][b[1]:b[3],b[0]:b[2]].max(2).astype(np.float32)-88)/40,0,1); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((17,17),np.uint8)); L=Lab(190,266,'#cbc8bf'); L.haz('ex',24,24,34,INK,'#cbc8bf'); L.t(46,25,'ADVERTENCIA','Barlow Condensed',30,INK,'lm',wt=800,w=138); y=L.para(8,46,174,'Alta tensión en el interior. No abrir la tapa ni introducir objetos por las ranuras. Servicio técnico autorizado Ondalux.','Barlow Condensed',19,INK,wt=600); L.box(8,y+6,182,y+50,None,0,INK,1.5); L.t(16,y+20,'220 V ~ 60 Hz','Barlow Condensed',18,INK,'lm',wt=800); L.t(16,y+38,'85 W','Barlow Condensed',18,INK,'lm',wt=800); L.legal(8,y+58,174,15,INK,'Ensamblado en Lima, Perú. No exponer a la humedad.'); a=np.rot90(L.arr(),1)*m[...,None]; put(d,b,a,0,wear=.03,seed=100,s=6,grime=0,sh=np.clip(S,.6,1.05))
@fix('CashRegister_01/CashRegister_01')
def montero(d):
    for m in('normal','orm'): t=d[m][884:1056,1604:1608].reshape(-1,3).mean(0); d[m][880:1060,1558:1604]=t.astype(np.uint8)      # the old letters were raised chrome
    wipe(d,(1560,880,1606,1058),60,24,7); L=Lab(168,34); L.t(56,17,'MONTERO','Abril Fatface',27,'#ecebe6',w=108); L.box(118,4,120.6,30,'#a32222'); L.t(145,17,'LIMA','Abril Fatface',27,'#ecebe6',w=44); q=put(d,(1566,885,1600,1053),L,270,wear=.02,seed=161,s=5,grime=.05,rough=.34,metal=.9); emboss(d,(1566,885,1600,1053),q,1.6)
    wipe(d,(1822,652,1874,762),40,16,7); L=Lab(98,46); L.t(49,11,'MONTERO','Abril Fatface',19,'#5d7f1f',w=92); L.t(49,26,'Balanzas y cajas registradoras','Barlow Condensed',9.5,'#5d7f1f',wt=600,w=94); L.t(49,35,'Jr. Camaná, Lima. Desde 1931','Barlow Condensed',9.5,'#5d7f1f',wt=600,w=94); put(d,(1826,658,1872,756),L,270,wear=.05,seed=162,s=5,grime=.05)
    wipe(d,(940,460,962,489),60,20,5); L=Lab(32,22); L.t(16,11,'S/','Overpass Mono',22,'#d9d9d4',wt=700) if 'Overpass Mono' in A.FAMS else L.t(16,11,'S/','Share Tech Mono',27,'#d9d9d4'); put(d,(942,464,974,486),L,180,wear=.02,seed=163,s=4,grime=0)
    wipe(d,(1660,352,1684,446),40,14,7); wipe(d,(1728,1138,1818,1172),40,14,7)      # receipts of a restaurant abroad: plain paper
    n=Lab(171,85,'#b4ab86'); n.box(2,2,169,83,None,0,'#5a6a4c',1.4); n.box(6,6,165,79,None,0,'#7d5c40',.7)
    for k in range(22): n.line([(8+i*3.1,42.5+(8+k*1.35)*math.sin(i*.42+k*.29)*math.sin(math.pi*i/50)) for i in range(51)],'#8f9a72' if k%2 else '#a98f6d',.45)
    n.ell(124,42,25,31,'#c3bb97','#5a6a4c',1.); n.poly([(101,54),(112,36),(118,44),(128,27),(139,47),(143,42),(147,54)],'#6d7a5a'); n.ell(136,26,4.5,4.5,'#a8603c'); [n.line([(103+j*3.4,59+q*4+1.3*math.sin(j*.9+q)) for j in range(13)],'#4f6f73',.9) for q in range(3)]
    n.t(16,14,'10','Abril Fatface',17,'#4a5a3e','lm'); n.t(157,70,'10','Abril Fatface',17,'#4a5a3e','rm'); n.t(55,36,'DIEZ','Playfair Display',19,'#3f4c36',wt=900,w=66); n.t(55,53,'SOLES','Playfair Display',19,'#3f4c36',wt=900,w=66); n.t(56,71,'Casa de Moneda del Litoral','Barlow Condensed',8.5,'#4a4a3a',wt=600,w=84); n.t(74,15,'A 4127083','Share Tech Mono',8,'#8a2f2a'); put(d,(797,187,882,358),n,270,wear=.012,seed=164,s=7,grime=.35,dim=.82)
    hr=lambda cx,cy,z:[(cx+z*16*math.sin(t)**3/16,cy-z*(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/16) for t in[i*math.pi/20 for i in range(41)]]
    for (x,y),w,f,ti in(((430,716),'LIMA','Anton',-7),((486,1021),'EL MAR','Lobster',-3),((557,1021),'BARRANCO','Oswald',-6)):
        L=Lab(64,64); L.ell(32,32,31,31,'#c8161c'); L.ell(32,32,28.4,28.4,'#eceae4'); L.t(20,23,'YO','Oswald',15,'#1c1c1e',wt=600); L.poly(hr(41,23,9.5),'#d3151b'); L.t(32,43,w,f,19,'#1c1c1e',w=47,wt=600 if f=='Oswald' else None); put(d,(x-32,y-32,x+32,y+32),L,0,wear=.04,seed=165+x,s=6,grime=.12,tilt=ti)
@fix('wall_clock/wall_clock')
def reloj(d): wipe(d,(494,1226,626,1322),110,16,9); wipe(d,(494,1220,630,1326),110,3,9,maps=('normal',)); L=Lab(150,80); L.t(75,30,'Farallón','DM Serif Display',38,'#1b1b1e',w=140); L.t(75,62,'CUARZO','Barlow Condensed',17,'#1b1b1e',wt=600,tr=3); put(d,(485,1232,635,1312),L,0,seed=101,scr=0,grime=0)
@fix('plastic_crate_01/plastic_crate_01')
def java_garza(d): retext(d,(1300,596,1364,778),90,'GARZA','Alfa Slab One','#b79a9a',None,130,14,9,wear=.10,s=6); wipe(d,(1364,640,1384,730),50,14,7); retext(d,(1322,1974,1500,2022),0,'GARZA','Alfa Slab One','#b79a9a',None,110,14,9,wear=.10,s=6); wipe(d,(1370,2024,1450,2044),40,14,7)
@fix('small_plastic_torch/small_plastic_torch')
def farol(d): retext(d,(150,1470,590,1552),180,'Farolito','Lobster','#17171a',None,170,40,11,pad=34,wear=.03)
@fix('rubber_boots/rubber_boots','rubber_boots/rubber_boots_dirty')
def botas(d):
    for i,b in enumerate(((896,98,1002,144),(1296,798,1402,846))): wipe(d,b,90,16,9); wipe(d,b,120,8,9,maps=('normal',)); L=Lab(106,46); L.box(3,3,103,43,None,8,'#c4cbc4',3); L.t(53,24,'LLUVIA','Barlow Condensed',30,'#c4cbc4',wt=800,w=88); put(d,b,L,0,wear=.04,seed=102+i,s=4,grime=0); mold(d,b,L,0,1.)
@fix('dining_chair_02/dining_chair_02@verde')
def cuero_verde(d):
    a=d['albedo'].astype(np.float32); m=np.clip((a[...,0]-a[...,2]-5)/6,0,1)*np.clip((95-a.max(2))/20,0,1); m=cv2.GaussianBlur(m,(0,0),1.5); l=a.mean(2,keepdims=True); k=l/max(float(np.median(l[m>.6])),1.); d['albedo'][:]=(a*(1-m[...,None])+np.array([30,52,42],np.float32)*(.25+.75*k)*m[...,None]).clip(0,255).astype(np.uint8)
# ------------------------------------------------------------------ wine labels (shape comes from the opacity map)
def _paper(d,b,c='#efe9dc',seed=110): x0,y0,x1,y1=b; h,w=y1-y0,x1-x0; n=noise(h,w,2.2,seed,3); f=noise(h,w,60,seed+1,3); fill(d,b,np.array(col(c)[:3],np.float32)/255*(1+.012*n+.012*f)[...,None])
@fix('wine_bottles_01/wine_bottles_01_clearwater')
def medano(d):
    _paper(d,(240,120,1810,1930)); L=Lab(1540,1780); c='#23324a'; g='#b98a3a'; X=770; hexa=lambda r:[(X+r*math.sin(i*math.pi/3),890-r*math.cos(i*math.pi/3)) for i in range(6)]; L.poly(hexa(792),None,c,7); L.poly(hexa(768),None,g,3)
    L.ell(X,470,126,None,'#e2b458'); 
    for i in range(15): y=560+20*i; L.line([(X-440+i*26+u,y+58*math.sin(u/250+i*.19)*math.exp(-((u-440)/420)**2)) for u in range(0,880-52*i,10)],c,3.4)
    L.t(X,972,'MÉDANO','Cinzel',214,c,wt=700,tr=10,w=1130); L.t(X,1116,'Torontel','Great Vibes',150,g); L.line([(X-260,1208),(X+260,1208)],c,3); L.t(X,1264,'VINO BLANCO SECO · VALLE DE ICA','Cinzel',46,c,w=900); L.t(X,1342,'2 0 2 2','Cinzel',56,c,wt=700); L.t(X,1430,'Viña Médano','Lora',40,c); put(d,(254,132,1794,1912),L,0,scr=0,grime=.04,seed=111)
def _huarango(L,x,y,z,c,g):
    """desert tree with a hummingbird"""
    R=random.Random(8)
    def br(x,y,a,l,w,n):
        x2,y2=x+l*math.cos(a),y+l*math.sin(a); L.line([(x,y),((x+x2)/2+l*.08*R.uniform(-1,1),(y+y2)/2),(x2,y2)],c,w)
        if n==0: [L.line([(x2,y2),(x2+z*.035*math.cos(a+q),y2+z*.035*math.sin(a+q))],g,z*.006) for q in(-1.2,-.7,-.2,.3,.8,1.3)]; return
        for q in((-.55,.35) if n%2 else (-.38,.12,.62)): br(x2,y2,a+q+R.uniform(-.18,.18),l*R.uniform(.62,.80),w*.66,n-1)
    br(x,y,-math.pi/2+.12,z*.26,z*.045,5); L.line([(x-z*.42,y+2),(x-z*.1,y-3),(x+z*.5,y+3)],c,z*.006)
def _hummer(L,x,y,z,c,g): L.poly([(x-z*.5,y+z*.02),(x-z*.15,y-z*.10),(x-z*.02,y-z*.05),(x+z*.10,y+z*.10),(x+z*.42,y+z*.42),(x+z*.16,y+z*.30),(x-z*.04,y+z*.20),(x-z*.18,y+z*.02)],c); L.line([(x-z*.18,y-z*.05),(x-z*.62,y-z*.02)],c,z*.022); L.poly([(x-z*.02,y),(x+z*.10,y-z*.52),(x+z*.26,y-z*.40),(x+z*.13,y+z*.08)],g); L.poly([(x-z*.05,y),(x-z*.10,y-z*.46),(x+z*.04,y-z*.44),(x+z*.05,y+z*.04)],c)
@fix('wine_bottles_01/wine_bottles_01_ftero_vinea_01')
def huarango(d):
    b=(236,320,1780,1772); _paper(d,b,'#f1ece0',112); L=Lab(b[2]-b[0],b[3]-b[1]); c='#22303a'; g='#4f7a4a'; o='#b98a3a'; X=L.w/2; L.box(40,40,L.w-40,L.h-40,None,0,c,5); L.box(56,56,L.w-56,L.h-56,None,0,o,2); _huarango(L,X-20,700,640,c,g); _hummer(L,X+470,330,190,c,'#a0342a'); L.t(X,850,'HUARANGO REAL','Cinzel',132,c,wt=700,w=1240); L.t(X,980,'Espumante Brut','Great Vibes',150,o); L.line([(X-300,1078),(X+300,1078)],c,3); L.t(X,1136,'MÉTODO TRADICIONAL · ICA · PERÚ','Cinzel',46,c,w=1000); L.t(X,1230,'C O S E C H A   2 0 2 1','Lora',44,c); L.t(X,1330,'desde 1957','Great Vibes',64,c); put(d,b,L,0,scr=0,grime=.04,seed=113)
@fix('wine_bottles_01/wine_bottles_01_ftero_vinea_02')
def huarango_tinto(d):
    c='#22303a'; o='#b98a3a'; _paper(d,(80,236,1036,1740),'#f1ece0',114); _paper(d,(1074,236,2030,1740),'#f1ece0',115)
    L=Lab(926,1470); X=463; L.t(X,90,'HUARANGO REAL','Cinzel',72,c,wt=700,w=760); L.t(X,180,'Crianza en roble','Great Vibes',78,o); L.t(X,250,'CABERNET SAUVIGNON','Cinzel',42,c); L.line([(X-160,300),(X+160,300)],o,3); y=L.para(90,330,746,'Los huarangos beben la neblina y dan sombra a nuestras parras desde hace tres generaciones. De ese desierto sale un tinto de cuerpo entero, con ciruela madura, cacao y un final salino que recuerda al mar cercano.','Lora',37,c,a='m',lead=1.32); y=L.para(90,y+24,746,'Va muy bien con lomo saltado, seco de res y quesos de altura. Servir a 17 °C.','Lora',37,c,a='m',lead=1.32); L.t(X,y+66,'13.5 % Alc. Vol.   ·   2020   ·   750 ml','Barlow Condensed',42,c,wt=800); L.t(X,y+122,'TOMAR BEBIDAS ALCOHÓLICAS EN EXCESO ES DAÑINO','Barlow Condensed',34,c,wt=800); L.ean(X-130,y+152,260,120,116); put(d,(96,252,1022,1722),L,0,scr=0,grime=.04,seed=116)
    L=Lab(926,1470); _huarango(L,X-20,600,560,c,'#4f7a4a'); _hummer(L,X+290,250,130,c,'#a0342a'); L.t(X,720,'HUARANGO','Cinzel',118,c,wt=700,w=780); L.t(X,820,'REAL','Cinzel',76,c,wt=700,tr=26); L.line([(X-220,890),(X+220,890)],o,3); L.t(X,960,'Cabernet Sauvignon','Great Vibes',98,'#8a2a26',w=700); L.t(X,1056,'2 0 2 0','Cinzel',52,c,wt=700); L.t(X,1130,'VALLE DE ICA · PERÚ','Cinzel',38,c); L.t(X,1210,'reserva de la familia','Lora',36,c); put(d,(1089,252,2015,1722),L,0,scr=0,grime=.04,seed=117)
@fix('wine_bottles_01/wine_bottles_01_intertwine')
def enredadera(d):
    r=d['albedo'][882:1130,18:2020]; k=r.min(2)>215; r[k]=(r[k]*np.array([244,239,228])/255).astype(np.uint8); b=(20,884,690,1127); _paper(d,b,'#f4efe4',118); L=Lab(b[2]-b[0],b[3]-b[1]); c='#1d1d20'; L.t(26,34,'ENREDADERA','Barlow Condensed',38,c,'lm',wt=800); L.t(212,35,'/ Malbec / 2021','Barlow Condensed',36,c,'lm'); y=L.para(26,62,560,'Dos parras viejas que crecieron abrazadas al mismo muro de adobe. Fruta negra, un toque de violeta y madera suave.','Lora',24,'#5a564e'); L.t(26,y+24,'13 % Alc. Vol.    750 ml    Ica, Perú','Barlow Condensed',28,c,'lm',wt=800); put(d,b,L,0,scr=0,grime=.04,seed=119)
    wipe(d,(955,960,1002,1080),90,30,7); b=(1000,884,2012,1127); _paper(d,b,'#f4efe4',120); L=Lab(b[2]-b[0],b[3]-b[1]); L.t(20,50,'ENREDADERA','Barlow Condensed',84,c,'lm',wt=800); L.t(20,118,'/ Malbec / Valle de Ica / 2021','Barlow Condensed',46,c,'lm'); L.t(20,172,'verbo','Lora',28,c,'lm'); L.t(110,172,'Juntarse sin apuro.','Barlow Condensed',38,c,'lm',wt=600); L.t(110,214,'“Nos enredamos en la sobremesa”','Lora',29,'#5a564e','lm'); put(d,b,L,0,scr=0,grime=.04,seed=121)
# ------------------------------------------------------------------ postcards: our own pictures, fronts 4x5 + four backs
def _unmat(im):
    """picture without its passe-partout"""
    h,w=im.shape[:2]; e=np.r_[im[4:14].reshape(-1,3),im[:,4:14].reshape(-1,3),im[:,-14:-4].reshape(-1,3)]; c=np.median(e,0)
    if np.abs(e-c).max(1).mean()>9: return im
    m=np.abs(im.astype(np.float32)-c).max(2)>26; r=np.flatnonzero(m.mean(1)>.35); q=np.flatnonzero(m.mean(0)>.35); return im if len(r)<h*.3 or len(q)<w*.3 else im[r[0]+3:r[-1]-2,q[0]+3:q[-1]-2]
@fix('postcard_set_01/postcard_set_01')
def postales(d):
    T=[('foto_acantilado','ACANTILADOS DE LA COSTA'),('foto_orilla','LA ORILLA AL AMANECER'),('foto_marina','MAR DE FONDO'),('foto_cielo','CIELO DESPUÉS DE LA GARÚA'),('foto_ficus','EL FICUS DE LA PLAZA'),('foto_cerros','CERROS DEL SUR'),('foto_rocas','ROCAS DE LA PUNTA'),('foto_laguna','LAGUNA DE LA SIERRA'),('oleo_ensenada','ENSENADA · ÓLEO'),('foto_pozas','POZAS DE MAREA'),('abstracto_sol','SOL DE FEBRERO'),('foto_naufragio','EL VARADO'),('foto_arbol','ÁRBOL SOLO'),('oleo_bahia','LA BAHÍA · ÓLEO'),('foto_busto','BUSTO DEL PARQUE'),('mapa_miraflores','PLANO DEL DISTRITO'),('oleo_ficus','TARDE EN EL PARQUE · ÓLEO'),('afiche_vuelo','VUELE SOBRE EL MALECÓN'),('abstracto_olas','OLAS'),('textil_tapiz','TAPIZ')]; R=random.Random(3)
    for i,(n,t) in enumerate(T):
        x,y=48+512*(i%4),(41,388,746,1104,1462)[i//4]; im=_unmat(cv2.imread(f'{A.OUT}/pic_{n}_albedo.png')[...,::-1]); h,w=im.shape[:2]; W,H=410,240; k=max(W/w,H/h); im=cv2.resize(im,(int(w*k+.99),int(h*k+.99)),interpolation=cv2.INTER_AREA); oy=int((im.shape[0]-H)*(.45 if 'afiche' not in n else .30)); ox=(im.shape[1]-W)//2; im=im[oy:oy+H,ox:ox+W].astype(np.float32)/255
        g=noise(H,W,1.3,200+i,2)[...,None]; im=np.clip((im*.94+.035)*np.array([1.02,1.,.95])*(1+.014*g),0,1); L=Lab(456,300,'#e4ded0'); L.box(20,14,20+W+8,14+H+8,'#f6f2e8',0,'#5c584f',2); put(d,(x-20,y-14,x+436,y+286),L,0,wear=.004,seed=300+i,s=5,scr=.3,edge=2,grime=.10); fill(d,(x+4,y+4,x+4+W,y+4+H),im); K=Lab(456,30); K.t(228,14,t,'Lora',17,'#3a372f',tr=1); K.t(440,14,'VV','Playfair Display',20,'#3a372f',wt=900); put(d,(x-20,y+250,x+436,y+280),K,0,scr=0,grime=0)
    M=(None,('Mirtha:','Hoy no salió el sol','pero igual comimos','cebiche frente al mar.','Te esperamos en agosto.','— Rosa'),('Querido Beto:','aquí todo es neblina','y claxon. Compré turrón.','Dale un beso a la abuela.','Lucho'),('Tía Carmen:','subimos al faro y','los parapentes pasan','a la altura de la baranda.','¡No se cansan nunca!','Nico y Ale'))
    for i,m in enumerate(M):
        x=512*i; b=(x+36,1756,x+470,2026); wipe(d,(b[0]+14,b[1]+6,b[2]-14,b[3]-4),200,solid=True); L=Lab(434,270); L.t(217,34,'TARJETA POSTAL','Special Elite',26,'#4a463d',tr=2); L.line([(130,54),(304,54)],'#6a655a',2); [L.line([(217,72+10*k),(217,77+10*k)],'#6a655a',1.6) for k in range(18)]; [L.line([(236,150+34*k),(410,150+34*k)],'#8a8474',1.6) for k in range(3)]; c=('#1f2f63','#1f2f63','#33302c','#2a3f86')[i]
        L.box(352,16,412,88,'#f1ebdc',0,'#8a8474',1); L.box(357,21,407,83,('#2f6a52','#8c2f2a','#23507c','#b07a1e')[i]); L.ell(382,48,15,None,'#f1ebdc'); L.t(382,75,'PERÚ','Barlow Condensed',13,'#f1ebdc',wt=800)
        if m:
            for k,q in enumerate(m): L.t(24,84+29*k,q,'Homemade Apple',15.5,c,'lm',rot=-1.5+R.uniform(-.6,.6),w=184)
            [L.t(240,142+34*k,q,'Homemade Apple',14,c,'lm',rot=-1,w=170) for k,q in enumerate((('Mirtha Quispe','Jr. Las Begonias 214','Arequipa'),('Beto Zevallos','Av. Los Pinos 88','Trujillo'),('Carmen Tapia','Calle Sucre 31','Cusco'))[i-1])]; [L.ell(338,62,r,None,None,'#2c2a28',1.6) for r in(36,28)]; L.t(338,54,'LIMA','Barlow Condensed',15,'#2c2a28',wt=800); L.t(338,70,('12 AGO','03 JUL','21 SET')[i-1],'Barlow Condensed',13,'#2c2a28',wt=600); [L.line([(250+6*0,44+9*k),(262,40+9*k),(274,46+9*k),(286,41+9*k),(300,46+9*k)],'#2c2a28',1.6) for k in range(5)]
        put(d,b,L,0,wear=.02,seed=400+i,s=5,scr=.2,grime=.03)
# ------------------------------------------------------------------ coffee cart
@fix('CoffeeCart_01/CoffeeCart_01_props')
def carrito(d):
    w=dict(wear=.05,s=6); b=(1437,55,1637,664); S=shade(d,b,30,.72,1.06); L=Lab(609,200,'#ded8cb'); K='#2b1a12'; r='#a3261c'; X=304
    L.box(0,0,609,8,K); L.box(0,192,609,200,K); L.t(X,40,'MALECÓN','Alfa Slab One',52,r,w=260,out='#e8b84a',ow=2); L.t(X,14,'TOSTADURÍA','Barlow Condensed',15,K,wt=800,tr=4); L.poly([(X-34,72),(X+34,72),(X+26,116),(X-26,116)],K); L.d.arc([(X+20)*SS,76*SS,(X+50)*SS,106*SS],270,90,fill=col(K),width=10); L.box(X-44,120,X+44,125,K); [L.line([(X-14+14*k,68),(X-18+14*k,62),(X-10+14*k,56)],K,2.4) for k in range(3)]; L.t(X-78,98,'TUESTE','Barlow Condensed',17,K,wt=800); L.t(X+82,98,'OSCURO','Barlow Condensed',17,K,wt=800); L.t(X,144,'CAFÉ DE CHANCHAMAYO','Barlow Condensed',22,r,wt=800); L.t(X,165,'grano entero · 5 kg','Lora',16,K); L.t(X,182,'Tostaduría Malecón — Miraflores, Lima','Barlow Condensed',14,K,wt=600)
    L.para(14,20,160,'Lavado y secado al sol a 1 400 metros. Notas de panela, cacao y naranja. Lo tostamos los martes; muélalo justo antes de pasar.','Barlow Condensed',17,K,wt=600); L.t(94,170,'NO PARA REVENTA','Barlow Condensed',15,r,wt=800); L.para(452,20,144,'Guardar bien cerrado, lejos de la humedad de la costa. No refrigerar.','Barlow Condensed',17,K,wt=600); L.ean(456,120,136,60,122); put(d,b,L,90,wear=.02,seed=123,s=7,scr=.5,grime=0,sh=S)
    retext(d,(1172,413,1212,531),90,'VAPORSUR','Bebas Neue','#b9b3a8',None,130,20,9,h=.72,**w); wipe(d,(1160,413,1174,531),40,14,5); retext(d,(1180,264,1194,330),90,'CALIENTE','Barlow Condensed','#5a5852',800,40,16,5,h=.8,**w); retext(d,(722,234,746,318),90,'VAPORSUR','Bebas Neue','#a9a7a2',None,80,18,7,h=.8,**w); retext(d,(619,546,634,668),90,'VAPOR-MATIC','Barlow Condensed','#a9a7a2',800,50,18,7,h=.8,**w)
    # filters box, upside down
    wipe(d,(842,1366,988,1426),150,16,9); wipe(d,(868,1262,966,1302),110,16,9); L=Lab(150,58); L.t(75,22,'VAPORSUR','Bebas Neue',40,'#26323c',w=140); L.t(75,49,'para cafeteras de goteo','Barlow Condensed',13,'#26323c',wt=600); put(d,(840,1366,990,1424),L,180,seed=124,grime=0,**w); L=Lab(110,40); L.t(55,13,'FILTROS','Barlow Condensed',24,'#26323c',wt=800); L.box(14,25,96,39,'#26323c'); L.t(55,32,'200 UNIDADES','Barlow Condensed',12,'#cfe0ea',wt=800); put(d,(862,1262,972,1302),L,180,seed=125,grime=0,**w)
    # kraft note
    wipe(d,(1182,1184,1302,1296),60,14,7); L=Lab(118,96); [L.t(4,16+30*k,q,'Homemade Apple',14.5,'#26306b','lm',rot=-2,w=112) for k,q in enumerate(('3 de Malecón','1 de Neblina','¡molido fino!'))]; put(d,(1184,1190,1302,1286),L,0,seed=126,grime=0,scr=0)
    # coffee tins, read bottom to top
    for i,(y0,y1) in enumerate(((870,1138),(1144,1386))):
        W=y1-y0; L=Lab(W,170,'#1d5a86'); L.box(0,0,W,7,'#e8e2d2'); L.t(66,34,'Neblina','Lobster',42,'#e8e2d2',w=112); L.poly([(34,70),(94,70),(86,112),(42,112)],'#e8e2d2'); L.d.arc([86*SS,74*SS,110*SS,102*SS],270,90,fill=col('#e8e2d2'),width=8); [L.line([(50+14*k,66),(46+14*k,60),(54+14*k,54)],'#e8e2d2',2.4) for k in range(3)]; L.t(66,132,'CAFÉ MOLIDO','Barlow Condensed',21,'#f0c04a',wt=800); L.t(66,154,'250 g','Barlow Condensed',18,'#e8e2d2',wt=600); L.para(140,22,W-150,'Mezcla de la casa: grano de selva central, tueste medio. Para pasar en cafetera o gota a gota.','Barlow Condensed',13.5,'#e8e2d2',wt=600); L.ean(146,112,min(96,W-150),44,127+i); put(d,(1480,y0,1650,y1),L,270,wear=.025,seed=128+i,s=6,scr=.8,edge=1,grime=.12)
    # biscuit box
    b=(900,1692,1066,1906); L=Lab(166,192,'#f0c04a'); L.box(0,0,166,24,'#a3261c'); L.t(83,12,'TAMAÑO FAMILIAR','Barlow Condensed',16,'#f1ede2',wt=800); L.t(83,50,'Las Tres Marías','Lobster',28,'#a3261c',w=154); L.t(83,82,'ROSQUITAS','Passion One',36,'#2b1a12',wt=700,w=150); L.t(83,106,'de vainilla y anís','Yellowtail',19,'#a3261c'); R=random.Random(4)
    for _ in range(16): x,y=R.uniform(16,150),R.uniform(134,182); L.ell(x,y,13,10,'#b97a35'); L.ell(x-1,y-1.5,11,8,'#d99a4e'); L.ell(x,y,4,3,'#7a4a1e')
    put(d,b,L,0,wear=.02,seed=130,s=6,grime=.08)
    # rating plates
    L=Lab(120,118,'#d8d2c2',5); L.box(4,4,116,28,'#e2a52a',3); L.haz('ex',16,17,16,INK,'#e2a52a'); L.t(66,17,'ADVERTENCIA','Barlow Condensed',20,INK,wt=800); L.para(8,32,104,'Superficie caliente. Desenchufe antes de limpiar. No sumergir en agua. Use enchufe con línea a tierra.','Barlow Condensed',15,INK,wt=600); put(d,(1764,1182,1882,1302),L,90,wear=.04,seed=131,s=5,grime=.12)
    L=Lab(148,74,'#c9c4b6',3); L.t(8,14,'VAPORSUR','Bebas Neue',24,INK,'lm'); L.t(8,34,'Mod. VS-17  220 V ~ 60 Hz','Barlow Condensed',13,INK,'lm',wt=600); L.t(8,48,'1 500 W   Serie 0417-22','Barlow Condensed',13,INK,'lm',wt=600); L.t(8,63,'Ensamblado en Lima','Barlow Condensed',12,INK,'lm'); L.ean(100,8,42,56,132,bg=None,digits=False); put(d,(1903,1172,1977,1320),L,90,wear=.04,seed=133,s=5,grime=.12)
    b=(1718,1870,1810,1950); L=Lab(92,80,'#1d5a86'); L.t(46,16,'TINA','Passion One',24,'#f0c04a',wt=700); L.t(46,36,'17 L','Barlow Condensed',22,'#ffffff',wt=800); L.t(46,54,'Plásticos Huascarán','Barlow Condensed',10.5,'#ffffff',wt=600); L.ean(24,60,44,18,134,digits=False); put(d,b,L,180,wear=.04,seed=135,s=5,edge=1,grime=.12)
# ------------------------------------------------------------------ hand tools, instruments and small appliances that came with look-alikes of well-known marks
@fix('Ukulele_01/Ukulele_01')
def qori(d):
    wipe(d,(1066,422,1277,604),110,14,9); K='#1c1f17'; L=Lab(211,182); L.t(105,36,'Qori','Rye',58,K,w=190); L.line([(24,68),(187,68)],K,1.2); L.t(105,82,'LUTHERÍA · LIMA','Josefin Sans',13.5,K,wt=700,tr=1.5); L.t(105,102,'U K E L E L E','Josefin Sans',12,K); L.t(14,148,'MODELO N.º','Libre Baskerville',11.5,K,'lm'); L.line([(94,154),(200,154)],K,1); L.t(146,142,'UQ-14 caoba','Caveat',22,'#41558c',wt=700,w=104,rot=-2); L.t(196,171,'417','Caveat',19,'#41558c','rm',wt=700); put(d,(1066,422,1277,604),L,0,wear=.03,seed=201,s=6,grime=.05)
@fix('digital_wrist_watch/digital_wrist_watch')
def farallon_digital(d):
    k=dict(k=60,thr=9,grow=9,pad=6,wear=0,scr=0); w='#e9e9e6'; retext(d,(1108,938,1134,1068),90,'FARALLÓN','Orbitron',w,700,h=.80,**k); retext(d,(1114,1084,1129,1228),90,'ALARMA CRONO','Orbitron',w,h=.72,**k); retext(d,(1068,972,1085,1194),90,'LUZ NOCTURNA','Orbitron',w,h=.66,tr=3,**k); retext(d,(844,996,860,1170),90,'SUMERGIBLE 30 m','Orbitron',w,h=.72,**k)
    for b,r,t in(((923,908,969,924),180,'MODO'),((1003,908,1046,924),180,'LUZ'),((922,1238,1017,1253),0,'INICIO/ALTO')): retext(d,b,r,t,'Orbitron',w,h=.7,**k)
    wipe(d,(1212,660,1350,856),70,4,7,maps=('normal',)); [press(d,b,90,t,'Orbitron',.9,g,wp=False) for b,t,g in(((1300,690,1330,814),'FARALLÓN',700),((1262,676,1275,830),'SUMERGIBLE 30 m',400),((1238,676,1251,830),'ACERO INOXIDABLE',400))]
@fix('fishermans_hat/fishermans_hat')
def caleta(d):
    wipe(d,(1090,778,1222,938),46,20,8); K='#2a2523'; L=Lab(146,104); L.t(73,17,'SOMBREROS DE PLAYA','Barlow Condensed',14,K,wt=800,w=136); L.t(73,54,'Caleta','Lobster',50,K,w=136); L.t(73,92,'CHORRILLOS · LIMA','Barlow Condensed',14,K,wt=800,w=136); put(d,(1095,787,1199,933),L,90,tilt=-6,wear=.05,seed=203,s=4,grime=.05); m=np.zeros((180,170),np.uint8); cv2.fillConvexPoly(m,np.array([(30,34),(131,22),(149,157),(46,169)]),255,cv2.LINE_AA); smooth(d,(1070,760,1240,940),cv2.GaussianBlur(m,(0,0),1.5)/255.,.94,5.)
@fix('garden_sprinkler_01/garden_sprinkler_01')
def manantial(d):
    c='#3f3616'; w=dict(wear=.12,s=5); retext(d,(104,1898,262,1926),0,'Manantial','Righteous',c,None,70,20,8,**w); retext(d,(80,1934,284,1967),0,['ASPERSOR DE BRAZO REGULABLE','BASE CON RUEDAS'],'Barlow Condensed',c,600,40,18,6,**w)
    for b,r,t,f,h,g,v in(((470,1820,700,1852),0,'Manantial','Righteous',1.7,None,(446,1808,716,1866)),((1549,1766,1577,1922),90,'Manantial','Righteous',1.4,None,(1538,1750,1588,1938)),((1611,1734,1652,1934),90,['ASPERSOR DE BRAZO','REGULABLE'],'Barlow Condensed',1.1,600,(1602,1722,1662,1946))): wipe(d,v,110,4,9); press(d,b,r,t,f,h,g,110,wb=v)
@fix('filmstrip_projector_8mm/filmstrip_projector_8mm')
def viston_ocho(d):
    wipe(d,(584,980,684,1036),60,26,7); L=Lab(96,48); L.t(48,16,'VISTÓN','Righteous',27,'#2b2823',w=92,tr=1); L.line([(3,31),(93,31)],'#2b2823',1.8); L.t(93,41,'cine 8','Barlow Condensed',15,'#2b2823','rm',wt=800); put(d,(586,984,682,1032),L,0,wear=.03,seed=205,s=5,grime=0); retext(d,(735,1090,752,1099),0,'FOCO','Barlow Condensed','#2b2823',800,40,22,5,pad=3,wear=0,scr=0)
@fix('projector_screen/projector_screen_frame')
def viston_ecran(d):
    wipe(d,(1402,918,1494,1090),110,22,9); L=Lab(166,80); c='#ccd0d1'; L.t(83,24,'VISTÓN','Righteous',46,c,w=160,tr=2); L.line([(4,50),(162,50)],c,3); L.t(162,67,'ecran plegable','Barlow Condensed',24,c,'rm',wt=600); put(d,(1408,924,1488,1090),L,270,wear=.05,seed=206,s=6,grime=.05)
@fix('measuring_tape_01/measuring_tape_01')
def kondor_wincha(d):
    b=(1100,505,1456,862); clear(d,b,d['albedo'][870:890,1200:1400].reshape(-1,3).mean(0),18,15); Y='#dfc211'; L=Lab(300,284); L.box(1,1,299,283,None,out=Y,lw=2.2); L.t(150,66,'3 m','Rubik',122,Y,wt=900,w=250); L.t(292,133,'CONTROL OK','Barlow Condensed',19,Y,'rm',wt=600); L.box(6,150,294,278,Y); L.t(150,206,'KÓNDOR','Righteous',68,'#181714',w=262,tr=3); L.t(150,257,'WINCHA DE ACERO','Barlow Condensed',24,'#181714',wt=800,w=262,tr=2); put(d,(1130,540,1430,824),L,180,tilt=-3,wear=.035,seed=207,s=9,scr=1.2,grime=.16)
@fix('plastic_broom/plastic_broom')
def pulcra_escoba(d):
    b=(1462,1648,1556,1862); clear(d,b,d['albedo'][1880:1920,1480:1540].reshape(-1,3).mean(0),16,13); L=Lab(178,60); L.box(0,0,178,60,'#b23a34',15); L.t(89,31,'PULCRA','Righteous',44,'#efe6da',w=152,tr=2); put(d,(1479,1666,1539,1844),L,270,wear=.05,seed=209,s=7,grime=.12)
@fix('pliers/pliers')
def kondor_alicate(d):
    wipe(d,(282,1066,368,1544),170,24,11); c='#2a1411'; L=Lab(452,70); L.t(6,35,'180 mm','Barlow Condensed',28,c,'lm',wt=800); L.t(228,34,'KÓNDOR','Righteous',52,c,w=220,tr=3); L.t(446,24,'1000 V','Barlow Condensed',30,c,'rm',wt=800); L.t(446,52,'AISLADO','Barlow Condensed',19,c,'rm',wt=800); put(d,(290,1080,360,1532),L,90,wear=.10,seed=210,s=6,grime=0)
@fix('screwdriver/screwdriver')
def kondor_destornillador(d): retext(d,(366,1290,766,1346),0,'KÓNDOR','Righteous','#ddd3cb',None,220,24,11,wear=.12,s=10,tr=6)
@fix('pocket_watch/pocket_watch')
def farallon_bolsillo(d):
    wipe(d,(440,262,584,346),90,18,9); L=Lab(150,84); L.t(75,34,'Farallón','Great Vibes',50,'#17171a',w=144); L.t(75,70,'LIMA','Cinzel',13,'#17171a',tr=4); put(d,(437,266,587,350),L,0,wear=0,scr=0,seed=212,grime=0)
@fix('vintage_lighter/vintage_lighter')
def chispa(d):
    b=(122,908,596,1042); wipe(d,b,210,9,15,maps=('albedo','orm')); wipe(d,b,210,9,15,maps=('normal',)); L=Lab(474,134); L.t(237,67,'CHISPA','Libre Baskerville',104,'#74625a',wt=700,w=440,tr=6); q=put(d,b,L,0,wear=.03,seed=213,s=9,grime=0,op=.8); emboss(d,b,q,-1.2)
@fix('vintage_microwave/vintage_microwave')
def fogonero(d):
    retext(d,(98,494,280,517),0,'Fogonero · horno microondas','Kaushan Script','#b9b4a6',None,60,22,7,wear=.03); L=Lab(97,53,'#d5cbb4',3); L.box(2,2,95,20,'#b8402c',2); L.haz('ex',14,11,14,'#f0e8d6','#b8402c'); L.t(56,11.5,'PELIGRO','Barlow Condensed',17,'#f0e8d6',wt=800); L.haz('bolt',17,38,26,INK,'#d5cbb4'); L.para(35,24,60,'Alta tensión.\nNo abrir.','Barlow Condensed',12,INK,wt=600); put(d,(104,628,201,681),L,0,wear=.05,seed=215,s=5,edge=1,grime=.18)
@fix('power_box_01/power_box_01')
def lumbre(d):
    N='#38406f'; wipe(d,(1006,1034,1254,1114),190,18,11); L=Lab(236,66); L.t(118,26,'LUMBRE','Racing Sans One',58,N,w=228,tr=1); L.t(118,57,'TABLEROS ELÉCTRICOS','Barlow Condensed',15,N,wt=800,tr=2,w=228); put(d,(1012,1042,1248,1108),L,180,wear=.10,seed=216,s=7,grime=0)
    wipe(d,(918,1266,948,1364),60,24,7); L=Lab(92,24); L.t(46,12,'LUMBRE','Racing Sans One',24,N,w=90); put(d,(922,1270,946,1362),L,90,wear=.03,seed=217,s=5,grime=0); wipe(d,(946,1352,978,1398),26,22,5); L=Lab(44,30); [L.t(2,5+8*i,t,'Barlow Condensed',7.5,'#3a3a3c','lm',wt=600) for i,t in enumerate(('PULSE PARA','PROBAR','cada mes'))]; put(d,(948,1354,978,1398),L,90,wear=0,scr=0,seed=218,grime=0)
    S=shade(d,(188,1136,329,1222),30,.70,1.05); L=Lab(152,70,'#d3c93a'); L.box(5,5,147,65,'#d9dad6',5); L.t(76,16,'PELIGRO','Barlow Condensed',21,INK,wt=800,sk=.2); L.line([(10,27),(142,27)],INK,1.2); L.haz('bolt',28,49,32,INK,'#e0cf2e'); L.para(50,29,94,'Corte la energía\nantes de abrir.','Barlow Condensed',14.5,INK,wt=600); put(d,(181,1066,333,1136),L,180,wear=.05,seed=219,s=6,edge=1,grime=.14)
    R='#8c1d1d'; L=Lab(139,84,'#e4e4e0'); L.t(69,14,'ADVERTENCIA','Barlow Condensed',22,R,wt=800,w=126); L.line([(14,25),(125,25)],R,1.6); [L.t(69,38+15*i,t,'Barlow Condensed',15,R,wt=800,w=130) for i,t in enumerate(('EN CASO DE CONTACTO','O FUGA, BAJE LA','LLAVE GENERAL'))]; put(d,(189,1137,328,1221),L,180,wear=.05,seed=220,s=6,edge=1,grime=.14,sh=S[1:85,1:140])
@fix('CoffeeCart_01/CoffeeCart_01_cart')
def carta(d):
    b=(103,1809,268,2005); L=Lab(165,196,'#eddfd0'); r='#a3261c'; K='#2b1a12'; L.t(82,20,'Carta del carrito','Lobster',25,r,w=150); L.line([(12,36),(153,36)],r,1.4)
    for i,(a,p) in enumerate((('Café pasado','6'),('Americano','7'),('Capuchino','9'),('Chocolate','9'),('Emoliente','4'),('Alfajor','5'),('Torta de lúcuma','12'))): y=51+17*i; L.t(12,y,a,'Barlow Condensed',17.5,K,'lm',wt=600); L.t(153,y,'S/ '+p,'Barlow Condensed',17.5,K,'rm',wt=800); L.line([(16+.44*17.5*len(a)*.92,y+5),(124,y+5)],'#b9a797',1)
    L.t(82,182,'¡La propina va al barista!','Yellowtail',17,r,w=146); put(d,b,L,180,flip=True,wear=.015,seed=222,s=5,scr=.2,grime=.10)
@fix('propane_torch_02/propane_torch_02')
def soplete_azul(d):
    b=(1200,850,1606,1560); a=d['albedo'][850:1560,1200:1606].copy(); bl=(a[...,2].astype(int)-a[...,0]>45).astype(np.uint8); bl=cv2.GaussianBlur(cv2.morphologyEx(bl,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),1.); P='#d6cfbd'; W,H=710,406; L=Lab(W,H,'#15130f'); T=lambda x,y,t,z,c=INK,a='lm',wt=800,**k: L.t(x,y,t,'Barlow Condensed',z,c,a,wt=wt,**k)
    L.box(8,8,W-8,200,P); L.box(180,10,520,196,'#b32a1e'); L.box(8,208,W-8,H-8,P); L.t(350,72,'PetroSur','Righteous',84,'#efe6d2',w=318); T(350,142,'GAS PROPANO',44,'#17110d','mm',w=310); T(350,178,'PARA SOPLETE · 400 g',22,'#efe6d2','mm',tr=1)
    L.haz('flame',94,64,104,INK,'#d9a21c'); T(94,122,'INFLAMABLE',25,INK,'mm',w=160); L.para(18,136,156,'Mantener lejos de niños, chispas y calor.','Barlow Condensed',19,INK,wt=600,a='m'); T(534,28,'MODO DE USO',22,'#8c1d1d'); L.para(534,40,164,'1. Cierre la perilla.\n2. Enrosque el cabezal a mano.\n3. Abra un cuarto de vuelta y encienda.\n4. Al terminar, cierre y deje enfriar.','Barlow Condensed',17,INK,wt=600)
    T(20,230,'ADVERTENCIA',26,'#8c1d1d'); L.para(20,246,300,'Contenido a presión. Use solo al aire libre o con buena ventilación. No exponer a más de 50 °C ni dejar dentro del auto. No perforar ni quemar el cilindro, ni aun vacío. No recargar.','Barlow Condensed',19,INK,wt=600)
    L.ghs('flame',382,262,92); L.ghs('ex',382,350,78); L.box(446,222,W-20,320,None,3,'#1f3f86',2.5); T(574,244,'CONTROL DE CALIDAD',22,'#1f3f86','mm'); L.t(574,280,'APROBADO','Saira Stencil One',36,'#1f3f86',w=220); T(574,308,'Lote 0417-22',17,'#1f3f86','mm',wt=600); L.ean(446,330,150,62,224); L.recycle(652,360,58,INK); T(20,384,'Envasado en Callao, Perú · Reg. OGH-0417',16,INK,wt=600)
    put(d,b,L,90,wear=.05,seed=225,s=11,scr=1.6,edge=3,grime=.22); o=d['albedo'][850:1560,1200:1606].astype(np.float32); d['albedo'][850:1560,1200:1606]=(o*(1-bl[...,None])+a*bl[...,None]).astype(np.uint8)
# ------------------------------------------------------------------ roller shutters: our own street lettering over the clean maps
@fix('rollershutter_door/rollershutter_door_graffiti')
def pintas_puerta(d):
    import graffiti as G; G.clean(d,'rollershutter_door','rollershutter_door'); w=G.Wall(760,1500,11); S='Sedgwick Ave Display'
    w.tag('Kusi',S,150,190,250,'#2b2b30',-9,sx=1.1,drips=2); w.tag('los del 4to',S,86,520,170,'#2a3f8c',4); w.tag('FLOR te extraño','Rock Salt',44,500,300,'#2b2b30',-3); w.tag('SAPO 07','Permanent Marker',76,250,420,'#9c2a2a',-5,op=.85); w.tag('x siempre','Rock Salt',38,610,420,'#2b2b30',2)
    w.throw('SONKO','Fredoka',690,430,392,765,('#ef8fb4','#ea6d8f','#f0a04b'),lw=8,puff=.05,lap=.86,dx=-16,dy=20,halo='#efece6',wt=600,drips=7); w.tag('Ayni',S,120,150,1080,'#e9e6df',-12,drips=1); w.tag('Ayni',S,120,146,1076,'#23232a',-12); w.tag('RETO',S,130,560,1130,'#2b2b30',7,sx=1.15,drips=2); w.tag('aquí nadie se rinde','Rock Salt',46,390,1260,'#23356f',-2); w.tag('Nando + Pía','Permanent Marker',64,250,1370,'#2b2b30',3,op=.85); w.tag('2 0 2 5',S,60,620,1380,'#9c2a2a',-6)
    G.paint(d,(20,512,1520,1272),w,90,seed=231)
@fix('rollershutter_window_01/rollershutter_window_01_graffiti')
def pintas_ventana(d):
    import graffiti as G; G.clean(d,'rollershutter_window_01','rollershutter_window_01'); w=G.Wall(1210,900,12); S='Sedgwick Ave Display'
    w.tag('MALA RACHA CREW',S,74,300,80,'#45454b',-2,op=.7); w.tag('gracias mamá','Rock Salt',44,940,90,'#45454b',3,op=.75); w.cloud(520,500,520,300,'#3a63c4',1); w.cloud(700,560,330,210,'#27408f',2,.8)
    w.throw('KUSI','Rubik',800,400,490,480,('#8fe3cf','#39b6a4','#1f8f8a'),lw=10,puff=.035,lap=.90,dx=16,dy=20,block='#17171c',halo='#f1efe8',wt=900,drips=6); w.tag('AYNI 3',S,96,255,760,'#e2447a',-8,drips=2); w.tag('Lima',S,150,1050,300,'#9c2438',-14,drips=2); w.tag('te quiero gris','Rock Salt',36,1040,420,'#9c2438',-8); w.tag('Reto',S,130,1060,640,'#23232a',6,drips=2); w.tag('Beto y Flor','Permanent Marker',52,1010,800,'#23232a',-4,op=.85); w.tag('no fíes a nadie','Rock Salt',34,600,860,'#23232a',1,op=.8)
    G.paint(d,(4,1140,1214,2040),w,0,seed=232)
@fix('boombox/boombox')
def bulla(d):
    K,W='#262626','#dedcd6'; m=('albedo','orm'); g=lambda b,k=200,mp=m:wipe(d,b,k,solid=True,maps=mp,seed=b[0])
    wipe(d,(26,236,206,268),60,20,5); L=Lab(50,24); L.box(1,1,49,23,None,3,W,1.8); L.t(25,12.3,'BULLA','Bowlby One',14.5,W,w=41); put(d,(30,240,80,264),L,0,wear=.02,seed=231,s=4,scr=.2,grime=0)
    L=Lab(112,22); L.t(0,5.5,'RADIOGRABADORA AM/FM','Barlow Condensed',11,W,'lm',wt=600,tr=.5); L.t(0,16.5,'ESTÉREO · CASETE · 2 VÍAS','Barlow Condensed',11,W,'lm',wt=600,tr=.5); put(d,(92,241,204,263),L,0,wear=0,scr=0,seed=232,grime=0)
    wipe(d,(346,226,381,243),40,18,5); L=Lab(32,12); L.t(16,6,'GRABA','Barlow Condensed',10,W,wt=600); put(d,(348,229,380,241),L,0,wear=0,scr=0,seed=233,grime=0)
    for b,t in(((34,1643,115,1657),'MICRÓFONO INTERNO'),((1286,1643,1368,1657),'MICRÓFONO INTERNO'),((143,1653,224,1667),'PARLANTES DE 2 VÍAS'),((1176,1653,1258,1667),'PARLANTES DE 2 VÍAS'),((256,1641,352,1655),'TWEETER CERÁMICO'),((1050,1641,1148,1655),'TWEETER CERÁMICO')):
        wipe(d,b,30,9,5); L=Lab(b[2]-b[0],14); L.t(L.w/2,7,t,'Barlow Condensed',10,K,wt=600,tr=.6,w=L.w-4); put(d,b,L,0,wear=0,scr=0,seed=b[0]+9,grime=0,op=.9)
    wipe(d,(684,1861,768,1883),40,14,7); L=Lab(150,30); L.t(75,15,'chicha mix vol. 2','Permanent Marker',19,'#23356e',w=146,rot=-1.5); put(d,(652,1851,802,1881),L,0,wear=0,scr=0,seed=234,grime=0,op=.92)
    # three stickers of the stations of docs/CREATIVE.md instead of the foreign ones
    for b in((1104,758,1378,1032),(1440,1556,1696,1790),(1486,1026,1704,1272)): g(b,241)
    L=Lab(214,190); L.box(0,0,214,190,'#f1eee6',12); L.box(5,5,209,185,'#121217',9); N=('#ff3d8b','#ffe11a','#3df07a','#ff8a1c')
    L.t(107,30,'LA COMBI','Bowlby One',34,N[1],w=190,out=N[0],ow=2.4); L.t(107,66,'SÓNICA','Bowlby One',42,N[2],w=194,out='#0b5a2c',ow=2.4)
    L.box(34,96,180,142,N[3],9); L.box(34,118,180,128,'#f7f2e4'); [L.box(x,101,x+22,117,'#bfeaf2',3) for x in(42,69,96,123)]; L.poly([(150,101),(172,101),(178,117),(150,117)],'#bfeaf2'); [(L.ell(x,142,12,12,'#26262b'),L.ell(x,142,5,5,'#cfcfcf')) for x in(66,148)]; [L.arc(107,150,96+9*i,'',C6,8,N[i]) for i in()]
    for i,c in enumerate(N[:3]): L.line([(14+5*i,98+i*3),(24+4*i,112),(14+5*i,126-i*3)],c,3)
    L.t(107,169,'94.5 FM','Anton',27,N[0],tr=2); put(d,(1126,782,1354,1012),L,0,wear=.07,seed=235,s=9,edge=3,scr=.6,grime=.10,tilt=-11,rough=.42)
    L=Lab(196,196); L.ell(98,98,98,98,'#f1eee6'); L.ell(98,98,92,92,'#0d1b2e'); L.ell(98,74,33,33,'#F2A900'); [L.box(60,66+i*9,136,68.5+i*9,'#0d1b2e') for i in range(5)]
    L.poly([(7,104),(40,96),(58,108),(84,103),(104,116),(136,108),(160,118),(189,106),(186,126),(10,126)],'#1fb5a8'); L.poly([(9,118),(189,118),(176,146),(150,171),(98,190),(46,171),(20,146)],'#0d1b2e'); L.t(98,131,'BAJADA FM','Orbitron',25,'#f1eee6',wt=700,w=160); L.t(98,158,'101.3','Orbitron',27,'#F2A900',wt=700); put(d,(1470,1574,1666,1770),L,0,wear=.10,seed=236,s=9,scr=.6,grime=.12,tilt=7,rough=.42)
    L=Lab(188,150); L.box(0,0,188,150,'#efe7d2',8); L.box(6,6,182,144,None,5,'#8a2432',2.4); L.t(94,38,'Vals y Mar','Lobster',45,'#8a2432',w=164); L.line([(24,66),(164,66)],'#c79a3a',2); [L.line([(24+x,84+6*k+4*math.sin(x/11+k)) for x in range(0,141,4)],'#2b6f8f',2.4) for k in range(3)]; L.t(94,122,'99.9 FM · lo nuestro','Barlow Condensed',19,'#2b2622',wt=800,w=150); put(d,(1500,1062,1692,1216),L,0,wear=.10,seed=237,s=9,edge=3,scr=.8,grime=.16,tilt=5,rough=.5)
@fix('metal_detector/metal_detector')
def sonda(d):
    O,W='#c98a35','#d3d0c4'; sol=lambda L,x,y,r,c: (L.burst(x,y,r,r*.62,12,c),L.ell(x,y,r*.5,None,c))
    for b,r in(((1207,944,1264,1360),90),((1808,942,1866,1358),270)): wipe(d,b,64,20,7); L=Lab(416,56); sol(L,30,28,22,O); L.t(236,29,'SONDA SUR','Rye',44,O,w=340,tr=2); put(d,b,L,r,wear=.02,seed=240+r,s=6,scr=.3,grime=.10)
    wipe(d,(1395,919,1671,1159),70,24,7); L=Lab(276,240); f=dict(wt=600)
    for x,y,t in((55,101,'SINTONÍA'),(219,101,'SENSIBILIDAD'),(55,229,'TIERRA'),(219,229,'MODO TR')): L.t(x,y,t,C6,17,W,tr=1.2,**f)
    for x,y,t in((55,60,'NULO - - - > METAL'),(219,60,'1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10'),(55,186,'NULO - - - > ALTO'),(219,186,'FINO - CONT - FONDO')): L.arc(x,y,45,t,C6,14.5,W,tr=.7,**f)
    put(d,(1395,919,1671,1159),L,180,wear=.008,seed=243,s=5,scr=.12,grime=.10); wipe(d,(1392,1178,1676,1208),50,22,7); L=Lab(264,24); L.t(132,12,'RASTREADOR X','Overpass',20,W,wt=700,tr=7,w=256); put(d,(1402,1181,1666,1205),L,180,wear=.01,seed=244,s=5,scr=.1,grime=.08)
    wipe(d,(1433,1276,1567,1327),50,18,7); L=Lab(134,50); L.t(52,20,'Rastreador','Lobster',26,O,w=92); L.t(52,41,'SONDA SUR',C6,13,O,wt=800,tr=2.4,w=92); L.t(116,26,'X','Rye',34,O); put(d,(1433,1276,1567,1326),L,0,wear=.02,seed=245,s=5,scr=.2,grime=.10)
    wipe(d,(1772,734,1920,760),40,22,5); L=Lab(144,22); L.t(72,11,'MODO DE DETECCIÓN',C6,18,W,tr=1,w=140,**f); put(d,(1774,736,1918,758),L,180,wear=0,seed=246,scr=0,grime=.06)
    for b,t in(((1736,764,1796,784),'ANOMALÍA'),((1814,764,1874,784),'ATÍPICO'),((1898,764,1958,784),'TÍPICO')): wipe(d,b,30,22,5); L=Lab(60,20); L.t(30,10,t,C6,15,W,tr=.6,w=58,**f); put(d,b,L,180,wear=0,seed=b[0],scr=0,grime=.06)
    L=Lab(256,172); L.ell(128,86,127,85,'#39434d'); L.ell(128,86,122,80,O); L.grad(lambda q,S:q.pieslice([6*S,6*S,250*S,166*S],8,172,fill=255),'#39434d','#2c353e'); L.arc(128,152,118,'Rastreador X','Lobster',30,'#2f3841',tr=1); sol(L,128,82,24,'#2f3841'); L.t(128,124,'SONDA SUR','Rye',29,O,w=150); L.t(128,146,'LIMA',C6,14,O,wt=800,tr=4); put(d,(888,1556,1144,1728),L,0,wear=.05,seed=247,s=8,scr=.8,grime=.20,tilt=-28)
@fix('vintage_stapler/vintage_stapler')
def rimac(d): press(d,(1354,1290,1696,1330),180,'Útiles Rímac','Yellowtail',1.5); wipe(d,(724,506,842,643),80,7,7,maps=('normal',)); [press(d,b,90,t,'Yellowtail' if i<2 else 'Barlow Condensed',1.3,wp=False,wt=600 if i>1 else None) for i,(b,t) in enumerate((((806,522,838,630),'Útiles'),((758,522,790,630),'Rímac'),((728,548,746,604),'LIMA')))]; wipe(d,(172,104,500,174),90,60,9); L=Lab(312,60); L.t(156,30,'Útiles Rímac','Yellowtail',56,'#efece4',w=300); put(d,(180,108,492,168),L,0,wear=.03,seed=248,s=6,scr=.5,grime=.08)
@fix('ammo_box/ammo_box')
def cartuchos(d):
    for b,t in(((146,1064,188,1766),'200 CARTUCHOS'),((258,1080,298,1758),'EN CAJAS M31')): retext(d,b,270,t,'Overpass','#85731c',700,130,18,9,wear=.16,s=9,scr=.8,tr=5)
@fix('classic_laptop/classic_laptop')
def totora(d):
    """notebook TOTORA 486: own badge and type plates, and a Latin American keyboard instead of the German one"""
    for b,r in(((923,982,1006,1020),180),((1145,1549,1189,1646),90)):
        w,h=(b[2]-b[0],b[3]-b[1]) if r==180 else (b[3]-b[1],b[2]-b[0]); L=Lab(w,h,'#17595c'); L.box(0,h*.80,w,h,'#d9952b'); L.t(w/2,h*.42,'TOTORA','Righteous',h*.60,'#efe7d2',w=w*.86,tr=1); put(d,b,L,r,wear=0,scr=0,seed=b[0],grime=.10)
    wipe(d,(514,1534,574,1640),70,18,7); L=Lab(94,26,'#d9d9d6',1); L.t(47,13,'CLIENTE 0417','Barlow Condensed',15,'#2a2a2a',w=84,wt=600); put(d,(524,1540,550,1634),L,270,seed=5,s=6,scr=.2,grime=.07)
    L=Lab(231,92,'#c3c4ca'); X=lambda x,y,t,z=13,w=None,c='#26262a',a='lm',wt=600: L.t(x,y,t,'Barlow Condensed',z,c,a,w=w,wt=wt)
    X(8,14,'Nro. de serie:'); L.box(74,5,176,23,'#e4e0c4'); X(125,14,'555-043815-3',14,96,a='mm'); X(8,40,'Modelo:'); X(58,40,'PORTÁTIL 486 / T3'); X(8,57,'TS2-K57-V100'); X(8,77,'486 DX4/100'); X(88,77,'20 MB'); X(132,77,'500 MB'); X(180,77,'LCD 10,4"'); put(d,(414,1721,506,1952),L,270,wear=.004,seed=6,s=5,scr=.3,grime=.07)
    L=Lab(265,81,'#bcbcac',5); c='#77776c'; L.box(3,3,262,78,None,4,c,1.2); L.line([(176,6),(176,75)],c,1.2); X=lambda x,y,t,z=10,w=None,a='lm',wt=600: L.t(x,y,t,'Barlow Condensed',z,c,a,w=w,wt=wt)
    X(182,13,'TOTORA SISTEMAS S.A.',11,76); L.line([(180,20),(258,20)],c,1); X(182,28,'Computadora portátil'); X(182,41,'Serie'); L.box(204,36,256,46,None,0,c,.8); X(230,41,'TS2-355-A',9,a='mm'); X(182,54,'Rev.'); L.box(204,49,256,59,None,0,c,.8); X(230,54,'A',9,a='mm'); X(182,69,'22,8 V  1,3 A'); X(8,14,'HECHO EN PERÚ',12,wt=800); L.para(8,22,162,'No abrir: no contiene partes que el usuario pueda reparar. Usar solo con el adaptador incluido. No exponer a la garúa ni a la brisa marina. Desechar la batería en un punto de acopio autorizado.','Barlow Condensed',9.2,c,wt=400,lead=1.12); put(d,(330,1704,411,1969),L,270,wear=.008,seed=7,s=5,scr=.3,grime=.07)
    K,B='#24241f','#4b78b4'      # wiped box | centre x y, text, size, rotation, colour, width
    for b,ts in(((825,117,852,147),((838,132,'Z',18),)),((1895,1787,1923,1819),((1909,1803,'Y',18),)),((1889,1701,1925,1736),((1905,1718,'Ñ',18),)),((1892,1441,1927,1477),((1917,1460,'¨',18),(1889,1460,'´',18))),((1887,705,1923,741),((1914,723,'[',14),(1888,723,'{',14),(1888,737,'^',14))),((336,98,357,118),((345,108,"'",15),)),((1975,192,1995,234),((1985,201,'|',13),(1985,224,'°',15))),
        ((1965,1188,1999,1212),((1981,1200,'Ctrl',13,180),)),((1960,53,1979,87),((1969,70,'Supr',12.5),)),((1466,133,1487,172),((1476,152,'Insert',12.5),)),((637,105,659,145),((648,125,'Fin',12.5),)),((1246,211,1268,250),((1257,230,'Inicio',12.5),)),((1144,221,1183,244),((1163,232,'AvPág',12.5,0),)),((1952,1759,1990,1783),((1971,1771,'RePág',12.5,0),)),
        ((1576,45,1604,83),((1585,63,'Impr',11.5),(1596,63,'PetSis',7.5))),((1691,43,1738,69),((1714,50,'Inter',8,0),(1714,60,'Pausa',11.5,0))),((782,43,799,79),((790,61,'Despl',11.5,270),)),
        ((1300,146,1318,175),((1309,160,'Fin',9,90,B),)),((1597,138,1615,165),((1606,151,'Ins',9,90,B),)),((1431,235,1450,262),((1440,248,'Inicio',9,90,B),)),((1899,361,1917,388),((1908,374,'AvPág',8.5,90,B),)),((1973,655,1992,682),((1983,668,'RePág',8.5,90,B),)),((1905,1899,1924,1925),((1914,1912,'Supr',9,90,B),))):
        wipe(d,b,60,solid=True); w,h=b[2]-b[0],b[3]-b[1]; L=Lab(w,h)
        for x,y,t,z,*q in ts: L.t(x-b[0],y-b[1],t,'Overpass',z,q[1] if len(q)>1 else K,'mm',rot=q[0] if q else 90)
        put(d,b,L,wear=0,scr=0,grime=0,op=.93)
# ------------------------------------------------------------------ second round: marks found by textscan.py on the shipped maps
@fix('BarberShopChair_01/BarberShopChair_01')
def figaro(d):
    """foot plate of the barber chair: own name in the cast panel"""
    b=(1157,212,1318,251); x0,y0,x1,y1=b; a=d['albedo'][y0:y1,x0:x1].reshape(-1,3).astype(np.float32); s=a.sum(1); dk=np.median(a[s<np.percentile(s,38)],0); hi=np.median(a[s>np.percentile(s,75)],0); h,w=y1-y0,x1-x0; m=np.zeros((h,w),np.float32); m[2:-2,2:-2]=1; m=cv2.GaussianBlur(m,(0,0),1.1)
    fill(d,b,(dk/255*(1+.10*noise(h,w,2.2,5,3)+.10*noise(h,w,14,6,3))[...,None]).clip(0,1),m); n=d['normal'][y0:y1,x0:x1].astype(np.float32); d['normal'][y0:y1,x0:x1]=(n*(1-m[...,None])+np.array([128,128,255.])*m[...,None]).astype(np.uint8)
    bb,q=retext(d,(1164,217,1310,246),180,'FIGARO','Playfair Display','#%02x%02x%02x'%tuple(int(v) for v in hi),900,wp=False,wear=.02,scr=0,tr=5); emboss(d,bb,q,2.2,.8)
@fix('Megaphone_01/Megaphone_01')
def megafono(d): L=Lab(168,15,'#fefefe'); L.t(84,8,'MEGÁFONO A TRANSISTORES','Barlow Condensed',17,'#2b2b2d',w=160,wt=600,tr=.6); put(d,(1386,1877,1554,1892),L,0,wear=0,scr=0,grime=0)
@fix('gamepad/gamepad')
def mando(d): mark(d,(560,964,814,1028),180,['MODELO GP-88','HECHO EN PERÚ'],'Share Tech Mono','#97938c',.9,k=60,thr=(6,8),grow=9,lead=1.7,op=.5,wear=0,wb=(545,958,832,1034))
@fix('garden_gloves_01/garden_gloves_01')
def huerta(d):
    b=(340,1380,560,1535); m=like(d,b,(224,206,200),42,close=27); a=d['albedo'][1380:1535,340:560]; c=np.median(a[like(d,b,(224,206,200),30)>.9],0)/255; fill(d,b,(c*(1+.02*noise(155,220,1.4,7,3)+.03*noise(155,220,16,8,3))[...,None]).clip(0,1),m); L=Lab(146,46); L.t(73,23,'HUERTA','Saira Stencil One',36,'#2f8f70',w=134,tr=3); put(d,(375,1435,521,1481),L,0,tilt=20.7,wear=.05,seed=301,s=6,scr=.4,grime=0)
@fix('hand_plane_no4/hand_plane_no4')
def kondor_cepillo(d):
    for b,t,f,z in(((944,340,1096,368),'KÓNDOR','Righteous',5),((950,544,1090,570),'LIMA–PERÚ','Overpass',3)): w=(b[0]-16,b[1]-10,b[2]+16,b[3]+10); wipe(d,w,84,20,9); clone(d,w,0,64 if b[1]<400 else -88,7,maps=('normal',)); bb,q=retext(d,b,0,t,f,'#a7a5a2',700 if z==3 else None,wp=False,wear=.05,s=5,scr=0,tr=z,op=.75); emboss(d,bb,q,1.5)
    n=d['normal'][550:580,1614:1688].astype(np.float32); d['normal'][550:580,1614:1688]=(n*.12+np.array([128,128,255.])*.88).astype(np.uint8); L=Lab(74,29,'#40251b'); put(d,(1614,549,1688,578),L,0,wear=0,scr=0,grime=.12); bb,q=retext(d,(1622,555,1680,573),180,'LIMA 14','Barlow Condensed','#a07a60',800,wp=False,wear=.06,s=4,scr=0,tr=2); emboss(d,bb,q,1.1,.7)
@fix('hatchet/hatchet')
def kondor_hacha(d):
    b=(986,1934,1066,2020); [wipe(d,b,76,t,9,maps=(m,)) for m,t in(('albedo',9),('orm',7),('normal',5))]; L=Lab(116,42); c='#3f4141'; L.box(2,2,114,40,None,9,c,2.6); L.t(58,21,'KÓNDOR','Righteous',27,c,w=98,tr=1.5); q=(1000,1918,1042,2034); m=put(d,q,L,90,wear=.05,seed=305,s=6,scr=.4,grime=0,tilt=-2); m.shape==(q[3]-q[1],q[2]-q[0]) and emboss(d,q,m,-.9)
@fix('wooden_hammer_01/wooden_hammer_01')
def kondor_mazo(d):
    b=(680,466,784,582); [wipe(d,b,100,t,9,maps=(m,)) for m,t in(('albedo',16),('orm',12),('normal',8))]; L=Lab(118,46); c='#2b2826'; L.box(2,2,116,44,None,9,c,3); L.t(59,23,'KÓNDOR','Righteous',28,c,w=98,tr=1.5); put(d,(708,464,754,582),L,90,wear=.16,seed=306,s=5,scr=.8,grime=0,tilt=-4)
@fix('pipe_wrench/pipe_wrench')
def kondor_llave(d):
    for b,w in(((120,210,162,352),(112,216,172,338)),((680,216,722,366),(674,234,728,354))): (wipe(d,w,96,34,7),wipe(d,w,96,14,7,maps=('normal',)),(lambda z:emboss(d,z[0],z[1],1.6))(retext(d,b,90,'KÓNDOR','Alfa Slab One','#a59a98',wp=False,tr=5,wear=.16,s=5,scr=0,op=.85,h=.86)))
@fix('trowel_01/trowel_01')
def huerta_palita(d):
    wipe(d,(1684,1588,1834,1650),46,30,9); bb,q=retext(d,(1694,1602,1822,1638),0,'HUERTA','Saira Stencil One','#241a12',wp=False,wear=.30,s=5,scr=.6,tr=4,op=.85); mark(d,(1362,1188,1486,1222),180,'HUERTA','Libre Baskerville','#4c3f3d',-1.4,700,k=70,thr=(16,10),grow=9,tr=2,wear=.10,s=5,op=.55)
@fix('plunger/plunger')
def pulcra_desatorador(d): mark(d,(842,566,1016,646),180,['PULCRA','DESTAPA'],'Overpass','#4e3431',1.5,700,k=70,thr=(7,7),grow=9,wb=(824,550,1034,658),lead=1.6,tr=3,op=.45,wear=0)
@fix('stationery_supplies/stationery_supplies')
def rimac_lapiz(d): wipe(d,(800,206,990,238),60,24,7); L=Lab(184,30); L.t(2,15,'Útiles Rímac','Yellowtail',25,'#d3bd1f','lm',w=134); L.t(182,15,'HB','Barlow Condensed',25,'#d3bd1f','rm',wt=600); put(d,(803,207,987,237),L,0,wear=.03,seed=309,s=4,scr=.3,grime=0)
@fix('industrial_wall_sconce/industrial_wall_sconce')
def lumbre_aplique(d): wipe(d,(620,1054,808,1150),60,7,9); wipe(d,(640,1050,806,1150),60,10,9,maps=('normal',)); L=Lab(150,72); c='#4b5354'; L.t(75,30,'Lumbre','Lobster',40,c,w=140); L.t(75,60,'LIMA — PERÚ','Barlow Condensed',15,c,wt=600,tr=2); b=(640,1066,790,1138); put(d,b,L,180,wear=.10,seed=310,s=6,scr=0,grime=0,op=.75); mold(d,b,L,180,1.1,.7)
@fix('wooden_handle_saber/wooden_handle_saber')
def sable(d): wipe(d,(1546,744,1684,950),44,9,7); wipe(d,(1546,744,1684,950),44,16,5,maps=('normal',))
@fix('security_camera_01/security_camera_01')
def vigia(d): wipe(d,(58,1980,204,2018),90,20,7); L=Lab(136,32); L.t(68,16,'VIGÍA','Righteous',27,'#c9c9c4',w=126,tr=5); put(d,(63,1983,199,2015),L,0,wear=.03,seed=311,s=5,scr=.3,grime=0); retext(d,(242,1983,264,1989),0,'a prueba de agua','Barlow Condensed','#c9c9c4',600,18,14,5,pad=1,wear=0,scr=0)
@fix('lightbulb_led/lightbulb_led')
def lumbre_foco(d):
    wipe(d,(1266,548,1314,1404),70,12,7); c='#4a4a4c'
    for y in(560,985): L=Lab(400,34); L.t(4,17,'Lumbre','Racing Sans One',27,c,'lm',w=86); L.t(104,17,'LED luz cálida','Barlow Condensed',21,c,'lm',wt=600,w=104); L.recycle(232,17,24,c); [L.t(258,10+14*i,t,'Share Tech Mono',12.5,c,'lm') for i,t in enumerate(('9 W 220 V~ E27','HECHO EN PERÚ'))]; put(d,(1273,y,1307,y+400),L,90,wear=0,scr=0,grime=0)
@fix('old_military_compressor/old_military_compressor')
def compresora(d):
    retext(d,(252,1712,290,1966),90,'OBRAS 27','Saira Stencil One','#1f1a15',None,130,34,9,wear=.12,s=6,scr=1.,tr=6); w=(238,1396,318,1674); wipe(d,w,56,34,7)
    for x,a,e,t in((305,1484,1588,'ATENCIÓN'),(278,1414,1656,'USE PROTECCIÓN'),(252,1404,1668,'AUDITIVA EN ESTA ÁREA')): retext(d,(x-8,a,x+8,e),90,t,'Saira Stencil One','#1f1a15',wp=False,wear=.12,s=5,scr=.6,tr=1.5)
@fix('old_military_crate/military_crate_m_01')
def cajon_metal(d): retext(d,(1685,1624,1715,2012),90,'MANEJAR CON CUIDADO','Saira Stencil One','#a9b19b',None,110,18,9,wear=.10,s=7,tr=3)
@fix('wooden_military_crate/wooden_military_crate')
def cajon_madera(d):
    for b,dx,r,t in(((1050,1444,1085,1858),33,90,'SOLO PERSONAL AUTORIZADO'),((8,1390,37,1874),30,270,'PROHIBIDO ABRIR SIN AUTORIZACIÓN')): clone(d,b,dx,0,5,maps=('albedo',)); retext(d,(b[0]+6,b[1]+12,b[2]-6,b[3]-12),r,t,'Saira Stencil One','#1c0c05',wp=False,wear=.14,s=5,scr=.6,tr=2,op=.9)
@fix('portable_searchlight/portable_searchlight')
def farolito_reflector(d): w=(1238,1666,1346,1990); wipe(d,w,190,9,11,maps=('normal',)); L=Lab(300,64); L.t(150,32,'FAROLITO','Racing Sans One',58,'#ffffff',w=290,tr=2); a=np.rot90(L.arr()[...,3],-1); emboss(d,(1260,1678,1260+a.shape[1],1678+a.shape[0]),a,1.6,1.1)
@fix('portable_generator/portable_generator')
def huarango_motor(d):
    c='#231d12'; retext(d,(872,1859,944,1869),180,'DISYUNTOR','Archivo Black',c,None,30,40,5,pad=3,wear=.05,s=4,scr=0); retext(d,(700,1860,773,1870),180,'SALIDA 220 V','Archivo Black',c,None,30,40,5,pad=3,wear=.05,s=4,scr=0); retext(d,(1146,1941,1207,1951),180,'ENCENDIDO','Archivo Black',c,None,30,40,5,pad=3,wear=.05,s=4,scr=0)
    L=Lab(68,26); L.box(0,0,68,15,'#8d2c2a'); L.t(34,7.5,'EN 2500','Archivo Black',14,'#c9c2b6',w=62); L.t(34,21,'MOTORES HUARANGO','Barlow Condensed',9,'#b9b2a6',wt=600,w=66); wipe(d,(626,1764,700,1796),40,18,7); put(d,(629,1767,697,1793),L,0,wear=.10,seed=315,s=4,scr=.5,grime=.15)
    L=Lab(82,28,'#c9c7bf',4); L.box(1.5,1.5,80.5,26.5,None,3,'#17171a',1.4); L.box(3,3,79,9.5,'#c9c7bf'); L.t(41,6.4,'NIVEL DE ACEITE','Archivo Black',5.6,'#17171a',w=70); L.box(3,10.5,79,25,'#1d1d1f'); [L.t(41,14.6+6.6*i,t,'Barlow Condensed',7,'#d9d7cf',wt=600,w=72) for i,t in enumerate(('CON NIVEL BAJO','EL MOTOR SE DETIENE'))]; put(d,(1035,1853,1117,1881),L,180,wear=.03,seed=316,s=4,scr=.2,grime=.10)
@fix('portable_cassette_player/portable_cassette_player')
def grabadora_portatil(d):
    c='#1f2424'; wipe(d,(224,684,252,1018),60,22,7); wipe(d,(192,862,222,1018),60,22,7); wipe(d,(190,682,253,1018),70,5,7,maps=('normal',)); L=Lab(312,20); L.t(2,10,'TOCACASETES PORTÁTIL','Share Tech Mono',22,c,'lm',tr=2,w=306); put(d,(228,698,248,1010),L,270,flip=True,wear=.04,s=4,seed=317,grime=0); L=Lab(150,18); L.t(2,9,'CON RADIO','Share Tech Mono',21,c,'lm',tr=2,w=146); put(d,(198,860,216,1010),L,270,flip=True,wear=.04,s=4,seed=318,grime=0)
    for b,t,f,g,k in(((358,1177,434,1201),'BULLA','Righteous',None,60),((226,1250,566,1268),'MECANISMO RÍGIDO DE ALTA PRECISIÓN','Barlow Condensed',600,40)): w=(b[0]-8,b[1]-8,b[2]+8,b[3]+7); wipe(d,w,60,4,7,maps=('normal',)); bb,q=retext(d,b,0,t,f,'#a59c50',g,k,30,7,wear=.04,s=5); emboss(d,bb,q,.6,.6)
@fix('vintage_radio_transceiver/vintage_radio_transceiver_accessories')
def radio_militar(d):
    wipe(d,(1498,1999,1594,2041),50,6,5,maps=('normal',))
    wipe(d,(1496,2002,1591,2017),30,40,5,solid=False); wipe(d,(1537,2022,1591,2038),30,40,5); k=dict(wp=False,wear=0,scr=0,flip=True); retext(d,(1500,2004,1588,2015),0,'TRANSCEPTOR','Barlow Condensed','#1d2023',800,**k); retext(d,(1539,2025,1589,2036),0,'PARLANTE','Barlow Condensed','#1d2023',800,**k)
    wipe(d,(1862,1664,1942,1692),40,22,7); [retext(d,b,0,t,'Barlow Condensed','#c3cac8',600,wp=False,wear=.03,scr=0) for b,t in(((1876,1668,1927,1676),'MICRÓFONO'),((1876,1681,1927,1689),'DINÁMICO'))]
@fix('vintage_electric_kettle/vintage_electric_kettle')
def hervidor(d): wipe(d,(1506,382,1698,430),50,40,7); smooth(d,(1496,376,1708,436),None,1.,6.,7,2.2); L=Lab(196,44); L.arc(98,300,280,'TERMÓMETRO','Barlow Condensed',24,'#2b2a28',wt=600,tr=6); b=(1504,384,1700,428); put(d,b,L,0,wear=.16,seed=319,s=9,scr=0,grime=0); mold(d,b,L,0,-.9,.7)
@fix('binder_notebook/binder_notebook')
def cuaderno(d): wipe(d,(422,580,497,646),110,22,9); wipe(d,(444,640,496,686),110,22,9); L=Lab(88,60); L.t(44,30,'ÚR','Alfa Slab One',52,'#4d7f86',w=84,tr=2); put(d,(416,602,504,662),L,0,wear=.16,seed=320,s=6,scr=.8,grime=.15)
# luggage stickers: places and companies are drawn here, the names of hotels and lines are invented
def _st(w,h,bg,rim='#e8dfc8'): L=Lab(w,h,rim,3); L.box(3,3,w-3,h-3,bg,1.5); return L
def _palm(L,x,y,h,c='#2f5a35',t='#6b4a2c'): L.line([(x,y),(x+.06*h,y-.5*h),(x+.03*h,y-h)],t,max(1.4,.05*h)); [L.poly([(x+.03*h,y-h),(x+.03*h+.26*h*math.cos(a),y-h+.26*h*math.sin(a)-.05*h),(x+.03*h+.46*h*math.cos(a),y-h+.46*h*math.sin(a)+.08*h),(x+.03*h+.24*h*math.cos(a),y-h+.24*h*math.sin(a)+.05*h)],c) for a in(-2.9,-2.2,-1.2,-.4,.25,2.9)]
def _stickers():
    A='Anton'; B='Barlow Condensed'; o=[]
    L=_st(100,150,'#dd8a45'); L.box(3,3,97,60,'#ecc068'); L.ell(66,44,17,None,'#f7e6ae'); L.poly([(3,92),(24,58),(38,74),(58,30),(76,70),(97,52),(97,118),(3,118)],'#41573c'); L.poly([(58,30),(76,70),(60,78),(50,62)],'#5f7a4d'); L.poly([(3,118),(3,96),(40,86),(97,104),(97,118)],'#7f9450'); [L.line([(6+3*i,96+5*i),(44,90+5.2*i),(94-2*i,104+3*i)],'#d9c37c',1.3) for i in range(4)]; L.box(3,118,97,147,'#2a2b26'); L.t(50,127,'VALLE SAGRADO',A,14,'#ecc068',w=88); L.t(50,140,'CUSCO',B,12,'#e8dfc8',wt=800,tr=5); o.append((L,1182,612,-4))
    L=Lab(98,98); L.ell(49,49,48,None,'#efe5cc'); L.ell(49,49,45,None,'#1d3553'); L.ell(49,49,29,None,'#e9b45c'); L.d.pieslice([20*SS2,20*SS2,78*SS2,78*SS2],8,172,fill=col('#2f7f93')); L.poly([(22,42),(44,42),(50,60),(47,66),(21,60)],'#8a5a3c'); L.poly([(24,42),(24,30),(30,30),(30,34),(36,34),(36,42)],'#f4ecd6'); L.arc(49,49,34.5,'HOTEL FARALLÓN',B,13,'#efe5cc',wt=800,tr=1); L.arc(49,49,42,'MIRAFLORES',B,12,'#e9b45c',mid=90,down=True,wt=800,tr=1.6); o.append((L,1302,628,6))
    L=_st(80,116,'#8cc3cb'); L.poly([(3,60),(24,40),(48,56),(77,34),(77,113),(3,113)],'#e2ab5d'); L.poly([(24,40),(48,56),(40,80),(16,72)],'#c4863f'); L.ell(42,84,28,9,'#2f8784'); L.ell(42,82,24,6,'#53aaa2'); _palm(L,16,84,34); _palm(L,64,86,40); L.t(40,17,'Huacachina','Pacifico',14,'#a33a24',w=70); L.box(3,98,77,113,'#a33a24'); L.t(40,105.5,'OASIS · ICA',B,11,'#f4ead2',wt=800,tr=1.5); o.append((L,1404,602,3))
    L=_st(84,104,'#d9875c'); L.poly([(6,66),(40,20),(52,30),(80,66)],'#6d7089'); L.poly([(40,20),(52,30),(58,39),(48,35),(42,40),(33,30)],'#f3f1ea'); L.box(3,62,81,84,'#f0e9da'); [L.box(9+15*i,69,18+15*i,84,'#6d7089',4) for i in range(5)]; L.box(3,84,81,101,'#3a3f55'); L.t(42,92.5,'AREQUIPA',A,14,'#f0e9da',w=70); L.t(42,12,'ciudad blanca','Yellowtail',13,'#f0e9da',w=70); o.append((L,1522,612,-3))
    L=_st(124,84,'#a6cfdc'); L.poly([(3,40),(26,24),(44,34),(70,18),(96,34),(121,26),(121,46),(3,46)],'#7c8fae'); L.poly([(70,18),(84,27),(72,30),(60,26)],'#f5f3ec'); L.box(3,44,121,66,'#1d5d8a'); L.poly([(28,50),(36,58),(82,58),(94,42),(90,64),(76,66),(40,66)],'#dcae4f'); L.line([(58,58),(58,30)],'#6b4a2c',1.8); L.poly([(60,31),(80,52),(60,54)],'#e9d9a8'); L.box(3,66,121,81,'#a6431f'); L.t(62,73.5,'LAGO TITICACA · PUNO',B,12.5,'#f5ead0',wt=800,w=110,tr=.8); o.append((L,1212,744,5))
    L=_st(120,76,'#e8d9b4'); L.poly([(10,44),(108,44),(100,58),(18,58)],'#1f2f40'); L.box(26,36,92,44,'#f6f1e4'); L.box(40,29,80,36,'#f6f1e4'); [L.box(46+16*i,17,54+16*i,30,'#b03125') for i in range(2)]; [L.ell(30+8*i,40,1.5,None,'#1f2f40') for i in range(8)]; [L.line([(3+10*i,60),(8+10*i,58),(13+10*i,60)],'#2b7387',2) for i in range(11)]; L.box(3,61,117,73,'#2b7387'); L.t(60,67.5,'VAPOR GAVIOTA · CALLAO',B,11.5,'#f6f1e4',wt=800,w=108); o.append((L,1322,742,-2))
    L=_st(84,84,'#bf9058'); _hummer(L,46,36,46,'#f3e4c4','#f3e4c4'); L.line([(8,66),(76,66)],'#f3e4c4',1.4); L.t(42,74,'N A S C A',B,12.5,'#f3e4c4',wt=800); o.append((L,1414,716,4))
    L=Lab(112,52,'#1c3f7c',8); L.box(2.5,2.5,109.5,49.5,None,6,'#d9a93a',1.6); L.poly([(12,30),(24,24),(50,20),(58,8),(63,8),(60,20),(72,22),(74,26),(60,28),(56,40),(51,40),(50,29),(24,31)],'#f4f0e4'); L.t(88,19,'QORI',A,18,'#d9a93a',w=34); L.t(82,38,'líneas aéreas',B,10,'#f4f0e4',wt=600,w=46); o.append((L,1500,752,-18))
    L=_st(104,78,'#f2d7a0'); L.burst(66,30,40,17,14,'#eebd4b'); L.ell(66,30,15,None,'#e8792f'); L.poly([(3,62),(10,40),(26,24),(44,24),(54,34),(46,33),(40,39),(44,50),(60,56),(101,50),(101,75),(3,75)],'#1b8497'); L.poly([(10,40),(26,24),(44,24),(54,34),(46,33),(34,33),(22,44)],'#f5f1e4'); L.t(62,65,'MÁNCORA','Righteous',16,'#f5f1e4',w=72); o.append((L,1558,852,1))
    L=_st(110,80,'#8a2f29'); L.poly([(3,48),(30,20),(52,38),(76,14),(107,44),(107,58),(3,58)],'#5a1f1d'); L.box(20,30,90,54,'#e2bd4a',4); L.box(20,43,90,47,'#8a2f29'); [L.box(26+13*i,34,35+13*i,41,'#243244',1) for i in range(5)]; [L.ell(30+16.5*i,55,4,None,'#1c1a18') for i in range(4)]; L.line([(3,60),(107,60)],'#e8dfc8',1.6); L.t(55,69,'TREN DE LA SIERRA',A,12,'#e8dfc8',w=96); o.append((L,1290,868,9))
    L=_st(80,100,'#9fcf9c'); L.box(3,54,77,84,'#8d7a45'); [L.line([(3,60+7*i),(77,60+7*i)],'#a9965c',1) for i in range(3)]; [_palm(L,8+15*i,57,26+7*(i%3),'#22603a') for i in range(5)]; L.poly([(18,68),(26,74),(56,74),(66,67),(60,78),(24,78)],'#5b2f1b'); L.ell(38,63,3,None,'#2a1a12'); L.poly([(34,66),(42,66),(43,74),(33,74)],'#d8542e'); L.line([(44,60),(54,78)],'#2a1a12',1.2); L.box(3,84,77,97,'#22603a'); L.t(40,90.5,'IQUITOS',A,12,'#f2e9c8',tr=3); o.append((L,1428,884,-5))
    L=_st(112,74,'#93c4d2'); L.box(3,40,109,60,'#256f86'); L.poly([(3,18),(40,14),(58,22),(66,44),(57,44),(52,32),(44,31),(42,44),(3,46)],'#b85a3a'); L.poly([(3,34),(42,38),(42,44),(3,46)],'#d99a5a'); L.poly([(80,44),(84,34),(92,34),(95,44)],'#b85a3a'); L.box(3,58,109,71,'#f0e3c2'); L.t(56,64.5,'P A R A C A S',B,13,'#b85a3a',wt=800); o.append((L,1166,905,-3))
    L=Lab(104,62); L.ell(52,31,51,30,'#efe6cf'); L.ell(52,31,48,27,None,'#7a1f2b',1.6); L.t(52,17,'HOSTAL',B,11,'#7a1f2b',wt=800,tr=4); L.t(52,33,'La Ponciana','Lobster',20,'#7a1f2b',w=82); L.t(52,48,'BARRANCO · LIMA',B,8.5,'#4a6b3a',wt=800,tr=1); o.append((L,1136,1022,-14))
    L=_st(116,86,'#f0c777'); L.box(3,46,113,66,'#2a7f92'); L.poly([(14,58),(20,50),(66,50),(92,24),(96,26),(78,54),(66,60),(20,62)],'#dcb062'); [L.line([(24+12*i,50.5),(22+12*i,61)],'#7d5a28',1.6) for i in range(5)]; L.ell(46,34,4,None,'#4a2b1a'); L.poly([(40,38),(52,38),(54,51),(38,51)],'#f4f0e2'); L.line([(56,28),(38,58)],'#7d5a28',1.8); L.box(3,66,113,83,'#7a2f22'); L.t(58,74.5,'HUANCHACO',A,14,'#f0c777',w=94,tr=2); o.append((L,1352,1016,2))
    L=Lab(118,42,'#b5281f',3); L.box(3,3,115,39,None,2,'#f1e8d4',1.8); L.t(52,21,'FRÁGIL',A,25,'#f1e8d4',w=72,tr=2); L.poly([(94,9),(108,9),(106,20),(102,23),(102,31),(106,33),(96,33),(100,31),(100,23),(96,20)],'#f1e8d4'); o.append((L,1246,1104,28))
    L=_st(92,118,'#24405c'); L.ell(62,30,13,None,'#f2e2b0'); L.ell(68,27,12,None,'#24405c'); [L.ell(x,y,1.2,None,'#f2e2b0') for x,y in((14,14),(28,26),(20,44),(44,16),(80,52),(38,40))]; L.poly([(3,82),(28,60),(50,70),(89,56),(89,92),(3,92)],'#5a3a2e'); L.poly([(40,64),(44,34),(54,34),(58,66)],'#efe8d6'); L.box(42,42,56,48,'#b5281f'); L.box(43,28,55,34,'#efe8d6'); L.poly([(55,30),(89,22),(89,38),(55,33)],'#f6e6a5'); L.box(3,90,89,115,'#efe8d6'); L.t(46,98,'EL FARO','Righteous',15,'#24405c',w=76,tr=2); L.t(46,109,'PENSIÓN · CHORRILLOS',B,8.5,'#b5281f',wt=800,w=78); o.append((L,1500,985,4))
    L=_st(104,74,'#b7d3b0'); L.poly([(3,52),(20,30),(38,44),(60,22),(84,42),(101,30),(101,60),(3,60)],'#5d8a5e'); L.poly([(58,56),(58,42),(50,40),(44,46),(42,38),(47,30),(56,32),(60,36),(82,36),(86,42),(86,58),(82,58),(80,48),(66,48),(64,58)],'#efe6d2'); L.ell(48,32,1.2,None,'#26262a'); L.box(3,58,101,71,'#8a3b6b'); L.t(52,64.5,'HUANCAYO',A,11.5,'#efe6d2',tr=3); o.append((L,1390,1132,-6))
    L=Lab(86,86); L.burst(43,43,42,36,18,'#c9962f'); L.ell(43,43,33,None,'#5b1d2a'); L.t(43,30,'FERIA',A,15,'#f0d999'); L.t(43,46,'DE LIMA',A,15,'#f0d999'); L.t(43,61,'1987','Rye',13,'#f0d999'); o.append((L,1528,1118,10))
    return o
SS2=2
@fix('vintage_suitcase/vintage_suitcase_02')
def maleta(d):
    """the travel posters on the suitcase give way to our own luggage stickers"""
    k=dict(maps=('albedo','orm')); clone(d,(1070,536,1612,1212),-170,700,10,**k); clone(d,(392,246,520,310),-205,0,8,**k); clone(d,(536,258,690,352),-300,0,8,**k); clone(d,(78,520,180,608),0,330,8,**k); clone(d,(74,664,178,806),0,250,8,**k); seed=330
    for L,x,y,t in _stickers():
        W,H=L.h,L.w; b=(x-W//2,y-H//2,x-W//2+W,y-H//2+H); sh=shade(d,b,40,.72,1.10); seed+=3; put(d,b,L,270,tilt=t,wear=.07,seed=seed,s=7,scr=.9,edge=1.4,grime=.30,dim=.72,rough=.62)
    L=Lab(118,42,'#b5281f',3); L.box(3,3,115,39,None,2,'#f1e8d4',1.8); L.t(59,21,'FRÁGIL','Anton',25,'#f1e8d4',w=100,tr=3); put(d,(560,286,678,328),L,0,tilt=3,wear=.10,seed=391,s=7,scr=.9,edge=1.4,grime=.30,dim=.72); L=Lab(96,60); L.ell(48,30,47,29,'#efe6cf'); L.ell(48,30,44,26,None,'#1d3553',1.6); L.t(48,24,'QORI','Anton',22,'#1d3553',w=60,tr=2); L.t(48,43,'EQUIPAJE','Barlow Condensed',11,'#b5281f',wt=800,tr=2); put(d,(98,548,158,644),L,270,tilt=-6,wear=.08,seed=394,s=7,scr=.9,edge=1.4,grime=.30,dim=.72)
# ------------------------------------------------------------------ words that exist in the relief only (found with textscan.py --relief)
@fix('clipboard/clipboard')
def rimac_tablero(d): [press(d,b,90,'Útiles Rímac','Yellowtail',1.6,None,110,wb=(b[0]-8,b[1]-10,b[2]+10,b[3]+10),flip=f) for b,f in(((1486,352,1526,606),False),((1090,352,1130,606),True))]
@fix('adjustable_wrench/adjustable_wrench')
def acero_forjado(d): mark(d,(722,428,1098,466),0,'ACERO FORJADO','Overpass','#8f8a84',2.2,400,100,(24,12),9,wb=(712,414,1108,480),soft=1.,op=.75,wear=.06,s=6,tr=3)
@fix('metal_jerrycan_green/metal_jerrycan_green')
def bidon_kondor(d):
    c='#8a7648'; k=dict(k=130,thr=(16,8),grow=9,soft=1.,op=.62,wear=.50,s=3.2,h=-1.8); mark(d,(1578,1302,1746,1346),180,'KÓNDOR','Saira Stencil One',c,wb=(1568,1292,1758,1356),**k); mark(d,(752,1408,904,1452),180,'LIMA','Saira Stencil One',c,wb=(738,1400,919,1464),tr=6,**k)
    wipe(d,(1376,1978,1427,2018),60,16,7); wipe(d,(1376,1978,1427,2018),60,8,7,maps=('normal',)); wipe(d,(238,187,278,244),90,16,9); wipe(d,(238,187,278,244),90,8,9,maps=('normal',))       # serial number without its prefix, "20 Lit" without the "er" beyond the seam
@fix('vintage_telephone_wall_clock/vintage_telephone_wall_clock')
def farallon_telefono(d):
    [wipe(d,b,80,20,5) for b in((440,364,503,460),(370,415,410,488))]; L=Lab(150,150); L.t(75,75-63,'MIRAFLORES','Playfair Display',12.5,'#a3261f',wt=700,w=66,tr=.5); L.t(75,75-49,'Farallón','Playfair Display',21,'#1f1a16',wt=900,w=94,tr=.6); L.t(75,75+38,'CUERDA 8 DÍAS','Playfair Display',9.5,'#1f1a16',wt=700,w=66); L.t(75,75+49,'1952','Playfair Display',10.5,'#1f1a16',wt=700); put(d,(350,358,500,508),L,0,tilt=61,wear=.03,seed=402,s=4,scr=0,grime=0,op=.88)
@fix('pull_chain_light_socket/pull_chain_light_socket')
def zocalo(d): b=(1262,1600,1442,1780); smooth(d,b,sector(180,1578-1262,0,270,307,161,15),.96,2.5); L=Lab(180,180); L.arc(1578-1262,0,288,'Zócalo','Overpass',30,'#fff',mid=162,wt=700,tr=2); mold(d,b,L,0,1.4)
@fix('Camera_01/Camera_01_strap')
def viston_correa(d): press(d,(842,258,958,290),0,['VISTÓN','LIMA, PERÚ'],'Righteous',-1.3,None,60,8,7)
@fix('seadogs_compass/seadogs_compass')
def farallon_brujula(d):
    cx,cy=1286,581; x0,y0=cx-190,cy-190; g=np.mgrid[0:380,0:380]-189.5; r=np.hypot(*g); a=np.degrees(np.arctan2(g[0],g[1]))
    for mid,h,r0,r1 in((0,47,102,166),(180,38,112,172)):       # the ring is alike all round: cover the words with the quarter next to them
        m=(np.abs((a-mid+180)%360-180)<h)&(r>r0)&(r<r1); m=cv2.GaussianBlur(m.astype(np.float32),(0,0),5)[...,None]
        for k in('albedo','orm'): s=d[k][y0:y0+380,x0:x0+380].astype(np.float32); d[k][y0:y0+380,x0:x0+380]=(s*(1-m)+np.rot90(s,-1)*m).astype(np.uint8)
    b=(x0,y0,x0+380,y0+380); [smooth(d,b,sector(380,190,190,88,168,mid,h),.96,3.) for mid,h in((0,50),(180,34))]; L=Lab(380,380); c='#2c2014'; L.arc(190,190,134,'FARALLÓN','Cinzel',46,c,mid=0,down=True,wt=700,tr=3); L.arc(190,190,155,'CALLAO','Cinzel',20,c,mid=180,wt=700,tr=2); L.arc(190,190,131,'1965','Cinzel',24,c,mid=180,wt=700,tr=2); put(d,b,L,0,wear=.10,seed=405,s=7,scr=0,grime=0,op=.9); mold(d,b,L,0,-1.6,.9)
@fix('circuit_board/circuit_board','circuit_board/circuit_board_alpha')
def placa(d): a=d['albedo']; a[1092:1109,1543:1560]=a[1087:1091,1548:1552].mean((0,1)).astype(np.uint8)
@fix('electric_stove/electric_stove')
def brasa(d): retext(d,(1359,1984,1369,2023),270,'BRASA','Saira Stencil One','#26241f',None,60,22,5,pad=3,wear=.03,s=4,scr=0,tr=1)
