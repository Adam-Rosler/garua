from artkit import *
import random
A='a_books'; r=random.Random(77)
def I(k,w,h,s,**kw): item(A,k,w,h,s,**{'rough':.62,**kw})
TT=['La costa del fin','Pájaros de sal','Vals para nadie','Humedad','El taxi de noche','Cien garúas','Ají y ceniza','Historia del malecón','Mar de fondo','Los túneles','Piedra y neblina','Un gato en el parque','Cartas a Elvira','El último tranvía','Sopa de estrellas','Manual del vuelo','Tierra colorada','La casa de la abuela','Tres Marías','Silencio, gaviotas','Economía del limón','Poemas del muelle','Cocina de barrio','Álgebra sin miedo','Atlas de nubes','El puerto dormido','Memorias de un buzo','La sombra del faro','Quipus','Ruido blanco azul','Plantas del desierto','El arquitecto','Crónicas de combi','Diccionario','Anatomía','Código civil','Geología de Lima','Arquitectura II','Los peces','Dibujo técnico']
AU=['M. Huamán','R. Tello','L. Zárate','E. Sotomayor','C. Ríos','J. Quiroz','A. Balarezo','P. Medina','I. Salas','T. Vega']
CO=['#7a1f1c','#1c3f5a','#2f5a3a','#d9c9a4','#c98a1e','#222428','#6a4a7a','#c9552f','#e8e2d2','#3a6a78','#8a3a52','#4a4030','#b8b2a2','#a8411c','#16323c','#ede6d4']
FO=[('Playfair Display',700),('Oswald',600),('Barlow Condensed',700),('Lora',700),('DM Serif Display',400),('Bebas Neue',400),('Merriweather',700),('Archivo Narrow',700)]
def ink(c): v=int(c[1:3],16)*.3+int(c[3:5],16)*.59+int(c[5:7],16)*.11; return '#2a2018' if v>150 else r.choice(('#f2e2b8','#fff','#e8c25a','#f4efe4'))
for i in range(44):
    w=r.choice((13,15,17,19,22,25,29)); h=150; c=CO[(i*7+r.randint(0,3))%len(CO)]; f,fw=FO[r.randint(0,7)]; k=ink(c); t=TT[i%len(TT)]; s=R(0,0,w,h,c); st=r.randint(0,4)
    if st==0: s+=R(0,10,w,3,k)+R(0,h-14,w,3,k)
    elif st==1: s+=R(0,0,w,34,r.choice(CO))
    elif st==2: s+=R(0,h-30,w,30,k,0,"opacity='.85'")
    elif st==3: s+=''.join(R(0,y,w,1.2,k) for y in(8,12,44,48,h-16,h-12))
    d,g=LG([(0,'#000'),(.25,'#fff'),(1,'#000')],1,0); s+=f"<text transform='translate({w/2},{h*.60}) rotate(90)' font-size='{min(w*.62,13):.1f}' fill='{k}' font-family=\"{f}\" font-weight='{fw}' text-anchor='middle' dominant-baseline='central' textLength='{min(92,len(t)*w*.32+20):.0f}' lengthAdjust='spacingAndGlyphs'>{t}</text>"+(f"<text transform='translate({w/2},{22}) rotate(90)' font-size='{min(w*.4,7):.1f}' fill='{k}' font-family='Barlow Condensed' font-weight='600' text-anchor='middle' dominant-baseline='central'>{AU[i%10]}</text>" if st!=1 else '')+(PELICAN(w/2,h-9,9,k) if st in(0,1) else C(w/2,h-7,2.4,k))+d+R(0,0,w,h,g,0,"opacity='.16'")
    I(f's{i}',w,h,s,rough=r.choice((.38,.55,.7)))
def cover(k,t,a,c,art,f,k2): I(k,104,152,R(0,0,104,152,c)+art+''.join(T(x,52,24+i*19,18,k2,f,400 if f not in('Playfair Display',) else 900,L=min(92,len(x)*11)) for i,x in enumerate(t))+T(a,52,144,8.4,k2,'Barlow Condensed',600),rough=.35)
cover('c0',('LOS','TÚNELES'),'J. Quiroz','#16323c',C(52,100,30,'#0a181d')+C(52,100,21,'#f2a900')+C(52,100,12,'#fff2c8'),'Bebas Neue','#fff')
cover('c1',('Cien','garúas'),'E. Sotomayor','#c9d3d2',''.join(LN(8+i*8,62,4+i*8,128,'#7c9296',1.4) for i in range(13))+P('M30,128 C30,96 74,96 74,128Z','#a3301c')+LN(52,104,52,136,'#333',2),'Playfair Display','#2a3a40')
cover('c2',('Cocina','de barrio'),'T. Vega','#d9541c',IM('lime',22,62,60,60),'Lobster','#fff6dc')
cover('c3',('ATLAS DE','NUBES'),'I. Salas','#2a7fb0',''.join(EL(x,y,w,w*.38,'#fff',"opacity='.85'") for x,y,w in((30,80,24),(66,92,30),(40,112,26),(80,118,18))),'Oswald','#fff')
cover('c4',('Un gato en','el parque'),'C. Ríos','#e8b84a',CAT(52,96,62,'#2a2420'),'Caveat Brush','#2a2420')
cover('c5',('PURO','VUELO'),'L. Zárate','#efe9dc',P('M12,80 C30,56 74,56 92,80 C74,70 30,70 12,80Z','#c9302a')+LN(20,76,52,112,'#555',.8)+LN(84,76,52,112,'#555',.8)+C(52,115,4,'#222'),'Anton','#c9302a')
cover('c6',('Mar de','fondo'),'R. Tello','#0e2a3a',WAVE(0,84,104,7,2,'#4aa0b4',4)+WAVE(0,98,104,7,2,'#2f7f94',4)+WAVE(0,112,104,7,2,'#1c5f74',4),'DM Serif Display','#fff')
cover('c7',('El taxi','de noche'),'M. Huamán','#1a1620',C(76,66,11,'#f4e9c0')+R(14,96,76,16,'#f2a900',5)+P('M28,97 L36,82 L66,82 L76,97Z','#f2a900')+C(32,113,7,'#000')+C(72,113,7,'#000')+R(44,76,16,6,'#fff',1),'Righteous','#f2a900')
for i,(c,t) in enumerate((('#1f3f7a','FACTURAS'),('#7a1f1c','PLANILLAS'),('#2f5a3a','CONTRATOS'),('#222','ARCHIVO'),('#c98a1e','KARDEX'),('#6a6e72','LEGAL'))): I(f'b{i}',34,150,R(0,0,34,150,c)+R(4,14,26,62,'#f4f2ea')+f"<text transform='translate(17,45) rotate(90)' font-size='11' fill='#222' font-family='Barlow Condensed' font-weight='700' text-anchor='middle' dominant-baseline='central'>{t}</text>"+T(str(2014+i*2),17,96,11,'#fff','Barlow Condensed',700)+C(17,124,8,'#d8dadb')+C(17,124,5.4,'#15181a'),rough=.5)
I('pages',40,150,R(0,0,40,150,'#e9dfc6')+''.join(LN(x*1.0,0,x*1.0+r.uniform(-.4,.4),150,r.choice(('#cfc09c','#d8ccb0','#f2ead4')),.5) for x in range(1,40)),rough=.9); I('pages_h',150,40,R(0,0,150,40,'#e9dfc6')+''.join(LN(0,x,150,x,r.choice(('#cfc09c','#d8ccb0','#f2ead4')),.5) for x in range(1,40)),rough=.9)
def vin(k,c,art,t,f,k2): I(k,110,110,R(0,0,110,110,c)+art+T(t[0],55,22,17,k2,f,400,L=min(98,len(t[0])*10))+T(t[1],55,103,8,k2,'Barlow Condensed',600),rough=.4)
vin('v0','#c2186a',BURST(55,60,52,20,'#ffd84a')+C(55,60,20,'#2a7f7a'),('LOS SATÉLITES','cumbia psicodélica del norte'),'Shrikhand','#fff'); vin('v1','#17262b',WAVE(0,60,110,9,2,'#e8b84a',3)+C(80,42,8,'#e8b84a'),('Vals y mar','guitarras del callejón'),'Great Vibes','#e8dcc0'); vin('v2','#e8e2d2',P('M20,86 L55,34 L90,86Z','#1c3f5a')+P('M36,86 L55,58 L74,86Z','#c9552f'),('FAROL','cuarteto nocturno'),'Righteous','#222')
def jar(k,t,c): I(k,120,90,R(0,0,120,90,c)+T(t,60,52,24,'#fff','Bangers',400,L=104)+STAR(100,18,14,6,8,'#ffe14a')+T('2-6 jugadores',60,78,10,'#fff','Fredoka',600),rough=.35)
jar('g0','¡PUEBLO LOCO!','#7a3a8a'); jar('g1','RUTA 73','#c9302a'); jar('g2','CUY VELOZ','#2f8a5a')
