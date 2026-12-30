from artkit import *
A='a_stick'
PANEL=set('keypad poskeys keyboard lapkeys elevpanel intercom gauge_bar gauge_temp clockface stovepanel washpanel micropanel meterface payphone vent ventblack grille fins tire tread disc20 disc10 mic_logo ventisca serial serial2 oxig disco volt cruz cruzverde'.split())
def I(k,w,h,s,**kw): item('a_panel' if k in PANEL else A,k,w,h,s,**kw)
WH='#f2f1ec'; BK='#161616'; YL='#f2b400'; RED='#b81c1c'; GN='#0d6b3e'
BOLT='M6,-46 L-18,6 L2,6 L-10,46 L22,-10 L2,-10 L16,-46Z'
def bolt(x,y,s,f): return GR(P(BOLT,f),f'translate({x},{y}) scale({s/100})')
I('volt',120,108,R(0,0,120,108,WH)+PG([(60,8),(114,100),(6,100)],YL,"stroke='#111' stroke-width='6' stroke-linejoin='round'")+bolt(60,66,58,BK),rough=.4)
I('peligro',170,110,R(0,0,170,110,WH)+R(0,0,170,34,RED)+T('PELIGRO',85,27,27,WH,'Overpass',800,L=130)+bolt(32,72,56,BK)+T('ALTA',104,64,24,BK,'Overpass',800)+T('TENSIÓN',104,88,24,BK,'Overpass',800,L=92),rough=.4)
I('ondafon',220,60,R(0,0,220,60,'#e9e8e2')+P('M16,40 A20,20 0 0 1 52,40 M24,40 A12,12 0 0 1 44,40','none',"stroke='#6a2c91' stroke-width='6' stroke-linecap='round'")+T('ondafón',134,42,36,'#6a2c91','Fredoka',700,L=140),rough=.4)
I('senal',150,54,R(0,0,150,54,'#0a4f7a')+T('señal',62,38,36,WH,'Barlow Condensed',800)+T('+',124,42,50,'#f2a900','Barlow',700),rough=.4)
I('gasf1',150,96,R(0,0,150,96,'#f4d21c')+T('GASFITERO',75,30,28,'#c01818','Anton',400,L=130)+T('ELECTRICISTA 24 HORAS',75,48,13,BK,'Archivo Black',400,L=132)+T('9-555-0147',75,76,28,BK,'Archivo Black',400,L=132)+T('Desatoros · Termas · Fugas',75,90,10,BK,'Archivo Narrow',700),rough=.75)
I('gasf2',150,80,R(0,0,150,80,'#f1efe6')+R(0,0,150,22,'#1746a2')+T('CERRAJERO',75,18,18,WH,'Archivo Black',400,L=120)+T('AUTOS · CAJAS · CHAPAS',75,38,11,BK,'Archivo Narrow',700)+T('9-555-0163',75,64,25,RED,'Archivo Black',400,L=128),rough=.75)
I('gasf3',120,90,R(0,0,120,90,'#f7b6c4')+T('SE FORRA',60,24,20,BK,'Bangers',400)+T('MUEBLES',60,44,22,BK,'Bangers',400)+T('Don Fico',60,60,14,BK,'Caveat',700)+T('9-555-0118',60,80,19,BK,'Archivo Black',400,L=104),rough=.75)
I('gato',120,160,R(0,0,120,160,'#f3f1ea')+T('SE BUSCA',60,26,25,BK,'Archivo Black',400,L=104)+R(14,34,92,70,'#b9bcb8')+CAT(60,68,66,'#5c6163')+T('MILKA',60,122,18,BK,'Archivo Black',400)+T('gata gris y blanca · Pque. Kennedy',60,134,7.4,BK,'Archivo Narrow',700)+T('Gratificación',60,144,9,RED,'Archivo Narrow',700)+T('9-555-0129',60,156,11,BK,'Archivo Black',400),rough=.8)
I('fiesta',120,170,R(0,0,120,170,'#151318')+BURST(60,60,120,18,'#e0157a')+C(60,62,36,'#f7d31a')+T('CHICHA',60,60,25,'#151318','Bungee',400,L=66)+T('SIDERAL',60,78,16,'#151318','Bungee',400,L=60)+T('LOS PELÍCANOS',60,122,17,'#37e0c8','Bungee',400,L=108)+T('DEL MALECÓN',60,138,14,'#f7d31a','Bungee',400,L=90)+T('SÁB 11PM · LOCAL EL FAROL',60,158,9,WH,'Archivo Narrow',700),rough=.8)
def tag(s,c,o,w,h,bg): return R(0,0,w,h,bg)+T(s,w/2,h*.72,h*.72,c,'Permanent Marker',400,L=w*.88,ex=f"transform='rotate(-6 {w/2} {h/2})' stroke='{o}' stroke-width='2' paint-order='stroke'")
I('tag1',170,84,tag('KUY!','#20242c','#e8e6de',170,84,'#c9cbc4'),rough=.6); I('tag2',170,84,tag('NBLNA','#7a1fa0','#efe',170,84,'#c9cbc4'),rough=.6)
def bin(k,c,t,ic): I(k,120,150,R(0,0,120,150,c)+R(6,6,108,138,'none',8,f"stroke='{WH}' stroke-width='3'")+ic+T(t,60,130,21,WH,'Barlow Condensed',800),rough=.45)
rec="<g transform='translate(60,58)'>"+''.join(GR(P('M-9,-30 L9,-30 L22,-8 L30,-13 L26,10 L4,4 L12,-1 L4,-15 L-4,-15Z',WH),f'rotate({a}) scale(1.05)') for a in(0,120,240))+'</g>'
bin('bin_papel','#1756a6','PAPEL',rec); bin('bin_plast','#d7a400','PLÁSTICO',rec); bin('bin_vidrio','#2b7a3d','VIDRIO',rec); bin('bin_org','#6b4423','ORGÁNICO',LEAF(60,60,64,WH,20)); bin('bin_gen','#2b2d2e','NO RECICL.',rec)
I('emblem',150,150,R(0,0,150,150,'#1d6b43')+C(75,68,56,'#f2f1ec')+C(75,68,50,'#1d6b43')+PELICAN(76,68,78,WH,'#f2a900')+T('CIUDAD LIMPIA',75,142,17,WH,'Barlow Condensed',800,L=128),rough=.45)
I('serial',120,70,R(0,0,120,70,'#b9bbb8')+R(3,3,114,64,'none',3,"stroke='#333' stroke-width='1.4'")+T('ANDAMIO IND. S.A.',60,17,11,'#222','Archivo Narrow',700)+LINES(10,28,100,4,8,'#444',1,3,.4)+T('N° 004821',60,64,9,'#222','Overpass Mono',700),rough=.35,metal=.8)
I('serial2',120,60,R(0,0,120,60,WH)+T('VENTISCA',30,16,11,BK,'Archivo Black',400)+LINES(6,24,60,4,7,'#555',1,5,.3)+BARCODE(72,8,44,34,4)+T('220 V~ 60 Hz',30,55,8,BK,'Archivo Narrow',700),rough=.5)
# --- keypads, buttons, panels (with relief)
def keys(x,y,cols,rows,dx,dy,w,h,labels,cf,tf,fs,rx=3,font='Barlow',lw=700):
    o='';rl=''
    for i,l in enumerate(labels):
        cx,cy=x+(i%cols)*dx,y+(i//cols)*dy; 
        if l is None: continue
        o+=R(cx,cy,w,h,cf(l) if callable(cf) else cf,rx)+T(l,cx+w/2,cy+h*.70,fs,tf,font,lw); rl+=R(cx,cy,w,h,'#d8d8d8',rx,"stroke='#8a8a8a' stroke-width='1.6'")
    return o,rl
o,rl=keys(10,10,3,4,34,32,28,26,list('123456789')+['*','0','#'],'#c7cacb','#111',18)
I('keypad',120,146,R(0,0,120,146,'#3a3d3f')+o,rough=.32,metal=.7,relief=R(0,0,120,146,'#606060')+rl)
o,rl=keys(8,8,4,4,26,24,22,19,['1','2','3','X','4','5','6','<','7','8','9','·','*','0','#','OK'],lambda l:{'X':'#c22a22','<':'#e3b21a','OK':'#2a9a4a'}.get(l,'#e4e4e0'),'#111',12)
I('poskeys',116,108,R(0,0,116,108,'#2c2f32')+o,rough=.45,relief=R(0,0,116,108,'#505050')+rl)
def kb(w,h,bg,kc,tc,rows):
    o=R(0,0,w,h,bg,5); rl=R(0,0,w,h,'#404040'); u=w/15.4; uy=h/6.6; y=uy*.3
    for r in rows:
        x=u*.2
        for l,k in r:
            if l is not None: o+=R(round(x+.6,1),round(y+.6,1),round(k*u-1.8,1),round(uy-1.8,1),kc,2)+T(l,x+(k*u)/2-.3,y+uy*.62,uy*.42 if len(l)<2 else uy*.27,tc,'Barlow',600); rl+=R(round(x+.6,1),round(y+.6,1),round(k*u-1.8,1),round(uy-1.8,1),'#cfcfcf',2,"stroke='#707070' stroke-width='1.2'")
            x+=k*u
        y+=uy*(1.12 if r is rows[0] else 1.02)
    return o,rl
Q=[[('Esc',1)]+[(f'F{i}',1) for i in range(1,13)]+[('Supr',2)],[(c,1) for c in "|1234567890'¿"]+[('←',2)],[('Tab',1.5)]+[(c,1) for c in 'QWERTYUIOP´+']+[('Intro',1.5)],[('Mayús',1.75)]+[(c,1) for c in 'ASDFGHJKLÑ{}']+[('',1.25)],[('⇧',1.25)]+[(c,1) for c in '<ZXCVBNM,.-']+[('⇧',2.75)],[('Ctrl',1.25),('Fn',1.25),('Alt',1.25),('',6.25),('AltGr',1.25),('◁',1.25),('△',1.25),('▷',1.25)]]
o,rl=kb(400,150,'#1b1c1e','#2a2c2f','#d8d8d8',Q); I('keyboard',400,150,o,rough=.5,relief=rl)
o,rl=kb(340,118,'#a9abac','#1f2022','#d0d0d0',Q); I('lapkeys',340,118,o,rough=.45,relief=rl)
flr=['12','13','10','11','8','9','6','7','4','5','2','3','S','1']
def elev():
    o=R(0,0,150,420,'#b9bcbd')+R(20,14,110,54,'#0a0b0c',4); rl=R(0,0,150,420,'#707070')+R(20,14,110,54,'#505050',4)
    for i,l in enumerate(flr): cx,cy=46+(i%2)*58,100+(i//2)*36; o+=C(cx,cy,14.5,'#8d9091')+C(cx,cy,12,'#e4e3dc' if l!='5' else '#ffcf70')+T(l,cx,cy+5.5,15,'#1b1b1b','Barlow',700); rl+=C(cx,cy,14.5,'#8a8a8a')+C(cx,cy,12,'#d0d0d0')
    for j,(l,c) in enumerate((('◁▷','#e4e3dc'),('▷◁','#e4e3dc'),('⏰','#d9b21a'),('☎','#c23a2a'))): cx,cy=30+j*30,362; o+=C(cx,cy,11,c)+T(l,cx,cy+4,10,'#111','Barlow',700); rl+=C(cx,cy,11,'#d0d0d0')
    return o+T('CAPACIDAD 6 PERSONAS · 450 kg',75,398,10,'#222','Archivo Narrow',700,L=126)+T('ASCENSORES MISTI & HNOS.',75,412,7,'#444','Archivo Narrow',700),rl
o,rl=elev(); I('elevpanel',150,420,o,rough=.3,metal=.85,relief=rl)
def intercom(n):
    o=R(0,0,150,300,'#aeb2b3')+''.join(R(35+(i%7)*12,24+(i//7)*8,7,3,'#1a1a1a',1.5) for i in range(35))+C(75,84,11,'#15181b')+C(75,84,6,'#2c3a48'); rl=R(0,0,150,300,'#707070')+''.join(R(35+(i%7)*12,24+(i//7)*8,7,3,'#101010',1.5) for i in range(35))
    for i in range(n): x,y=16+(i%2)*62,108+(i//2)*23; o+=R(x,y,56,18,'#eceae0',2)+T(f'{(n-i-1)//2+1}0{1+i%2}',x+13,y+13.5,12,BK,'Overpass',700)+C(x+45,y+9,6.4,'#d7d9d9'); rl+=C(x+45,y+9,6.4,'#d8d8d8')+R(x,y,34,18,'#8a8a8a',2)
    return o,rl
o,rl=intercom(16); I('intercom',150,300,o,rough=.32,metal=.75,relief=rl)
def gauge(k,u,mx,red): 
    s=C(60,60,58,'#f4f3ee')+''.join(GR(LN(0,-50,0,-42 if i%5 else -37,'#111',2 if i%5==0 else 1),f'translate(60,60) rotate({-135+i*270/40})') for i in range(41))+''.join(T(int(mx*i/8),60+30*math.sin(math.radians(-135+i*270/8)),64-30*math.cos(math.radians(-135+i*270/8)),11,'#111','Barlow',700) for i in range(9))+P(f"M{60+46*math.sin(math.radians(80)):.1f},{60-46*math.cos(math.radians(80)):.1f} A46,46 0 0 1 {60+46*math.sin(math.radians(135)):.1f},{60-46*math.cos(math.radians(135)):.1f}",'none',f"stroke='{red}' stroke-width='5'")+T(u,60,86,11,'#111','Barlow',700)+GR(PG([(-2.5,10),(2.5,10),(0,-44)],'#c01818'),'translate(60,60) rotate(-20)')+C(60,60,5,'#222')
    I(k,120,120,R(0,0,120,120,'#f4f3ee')+s,rough=.3)
gauge('gauge_bar','bar',16,'#c01818'); gauge('gauge_temp','°C',320,'#d98a00')
num=''.join(T(i,120+88*math.sin(math.radians(30*i)),130-88*math.cos(math.radians(30*i)),30,'#1a1a1a','Barlow',700) for i in range(1,13)); tick=''.join(GR(LN(0,-114,0,-108 if i%5 else -102,'#1a1a1a',2 if i%5 else 4),f'translate(120,120) rotate({6*i})') for i in range(60))
I('clockface',240,240,R(0,0,240,240,'#f5f4ee')+tick+num+T('TUKU',120,86,14,'#1a1a1a','Archivo Black',400)+T('CUARZO',120,170,9,'#555','Barlow',600),rough=.4)
def knobs(n,w): return R(0,0,w,46,'#c4c7c8')+''.join(GR(''.join(GR(LN(0,-19,0,-15,'#222',1.4),f'rotate({-120+i*30})') for i in range(9))+C(0,0,1.5,'#222'),f'translate({w*(i+.5)/n},24)')+T('0',w*(i+.5)/n-14,42,7,'#222','Barlow',700) for i in range(n))
I('stovepanel',400,46,knobs(6,400),rough=.3,metal=.85)
I('washpanel',360,60,R(0,0,360,60,'#eceeee')+T('VENTISCA',40,24,14,'#1b3c5a','Archivo Black',400)+T('EcoGiro 9 kg',40,40,10,'#1b3c5a','Barlow',600)+C(150,30,24,'#d9dcdd')+''.join(T(l,150+(38 if i%2 else -38)+(6 if i%2 else -6),14+(i//2)*13,6.6,'#333','Barlow',600,'start' if i%2 else 'end') for i,l in enumerate(('Algodón','Rápido','Mixto','Lana','Bebé','Centrif.','Oscura','Enjuague')))+R(236,16,56,28,'#101416',3)+T('1:28',264,38,24,'#6fe3ff','Share Tech Mono',400)+''.join(C(308+i*16,30,5.4,'#cfd3d4')+C(308+i*16,16,1.6,'#2fbf5b') for i in range(3)),rough=.3)
o,rl=keys(12,86,3,5,27,22,23,17,['1','2','3','4','5','6','7','8','9','⟲','0','⏻','+30','DESC','INI'],'#33373a','#e8e8e8',10)
I('micropanel',100,210,R(0,0,100,210,'#15171a')+R(12,14,76,30,'#07090a',3)+T('12:46',50,37,24,'#59ff9c','Share Tech Mono',400)+T('Palomitas · Sopa · Arroz',50,62,7,'#bbb','Barlow',600)+T('TUKU',50,78,10,'#e8e8e8','Archivo Black',400)+o,rough=.28,relief=R(0,0,100,210,'#606060')+rl)
I('meterface',140,180,R(0,0,140,180,'#1f3b57')+R(14,14,112,44,'#0b1210',4)+T('S/ 2.00',70,44,26,'#9bd18a','Share Tech Mono',400)+T('PARQUÍMETRO',70,76,17,WH,'Barlow Condensed',800,L=108)+T('Lun–Sáb 8:00 – 20:00',70,92,11,WH,'Barlow Condensed',600)+R(20,104,42,24,'#101010',3)+T('MONEDAS',41,140,9,WH,'Barlow Condensed',700)+C(98,116,14,'#2f9a4c')+T('OK',98,121,14,WH,'Barlow',700)+T('Máx. 2 horas · Conserve su ticket',70,164,8,WH,'Barlow Condensed',600),rough=.35)
o,rl=keys(58,112,3,4,28,24,22,19,list('123456789')+['*','0','#'],'#c7cacb','#111',13)
I('payphone',200,260,R(0,0,200,260,'#2b2e31')+R(16,14,168,34,'#0d1311',3)+T('LEVANTE EL AURICULAR',100,37,15,'#a8d46c','Share Tech Mono',400,L=150)+T('ondafón',100,74,26,'#c59be0','Fredoka',700)+T('EMERGENCIAS 105 · 116 · 106',100,94,11,WH,'Barlow Condensed',700)+o+R(150,120,34,8,'#0b0b0b',3)+T('S/ 0.50',167,142,10,WH,'Barlow',700)+T('TARJETA',26,122,8,WH,'Barlow',700)+R(8,128,38,6,'#0b0b0b',2)+LINES(14,226,172,4,7,'#8a8d8f',1,3,.4),rough=.35,metal=.4,relief=R(0,0,200,260,'#606060')+rl)
# --- vents, grilles
I('vent',128,128,R(0,0,128,128,'#8f9294')+''.join(R(8,8+i*12,112,6,'#0c0d0e',3) for i in range(10)),rough=.4,metal=.4,relief=R(0,0,128,128,'#a0a0a0')+''.join(R(8,8+i*12,112,6,'#101010',3) for i in range(10)))
I('ventblack',128,128,R(0,0,128,128,'#1d1f21')+''.join(R(8,8+i*12,112,6,'#050505',3) for i in range(10)),rough=.55,relief=R(0,0,128,128,'#a0a0a0')+''.join(R(8,8+i*12,112,6,'#101010',3) for i in range(10)))
dots=lambda f: ''.join(C(4+(i%16)*8+(4 if (i//16)%2 else 0),4+(i//16)*7,2.5,f) for i in range(16*18))
I('grille',128,128,R(0,0,128,128,'#1a1b1d')+dots('#040404'),rough=.6,relief=R(0,0,128,128,'#a0a0a0')+dots('#101010'))
fins=lambda a,b: R(0,0,128,128,a)+''.join(R(i*4,0,1.4,128,b) for i in range(32))
I('fins',128,128,fins('#202427','#b9bfc2')+''.join(R(0,6+i*20,128,1.6,'#8b6a48') for i in range(7)),rough=.45,metal=.6,relief=fins('#101010','#d0d0d0'))
# --- safety / building
I('salida',300,110,R(0,0,300,110,'#0a7a43')+R(5,5,290,100,'none',6,f"stroke='{WH}' stroke-width='3'")+T('SALIDA',182,78,64,WH,'Overpass',800,L=190)+MAN(48,56,80,WH),rough=.35)
I('salida_r',240,150,R(0,0,240,150,'#0a7a43')+MAN(54,64,92,WH)+PG([(100,46),(170,46),(170,28),(222,62),(170,96),(170,78),(100,78)],WH)+T('RUTA DE EVACUACIÓN',120,134,20,WH,'Overpass',800,L=210),rough=.35)
I('sismo',200,260,R(0,0,200,260,'#0a7a43')+C(100,96,74,WH)+T('S',100,142,130,'#0a7a43','Overpass',800)+T('ZONA SEGURA',100,204,26,WH,'Overpass',800,L=170)+T('EN CASOS DE SISMO',100,230,17,WH,'Overpass',800,L=170),rough=.35)
I('extintor',130,180,R(0,0,130,180,'#b5171b')+GR(R(-15,-20,30,60,WH,8)+P('M-8,-20 L-8,-32 L10,-32 M10,-32 C26,-30 26,-10 24,10','none',f"stroke='{WH}' stroke-width='6'"),'translate(62,74)')+T('EXTINTOR',65,152,25,WH,'Overpass',800,L=108)+T('PQS',65,172,14,WH,'Overpass',700),rough=.35)
I('manguera',300,120,R(0,0,300,120,'#b5171b')+T('MANGUERA CONTRA',150,48,30,WH,'Overpass',800,L=264)+T('INCENDIO',150,84,34,WH,'Overpass',800,L=180)+T('Rompa el vidrio en caso de emergencia · 116',150,108,12,WH,'Overpass',600),rough=.35)
I('nofumar',120,150,R(0,0,120,150,WH)+C(60,56,42,'none',"stroke='#b81c1c' stroke-width='9'")+R(32,50,46,10,BK)+R(80,50,8,10,'#d98a4a')+LN(31,27,89,85,'#b81c1c',9)+T('PROHIBIDO FUMAR',60,120,14,BK,'Overpass',800,L=104)+T('Ley 28705',60,138,10,BK,'Overpass',600),rough=.4)
I('cruz',100,100,R(0,0,100,100,WH)+R(38,14,24,72,'#c3201d',2)+R(14,38,72,24,'#c3201d',2),rough=.4); I('cruzverde',100,100,R(0,0,100,100,'#0a7a43')+R(38,14,24,72,WH,2)+R(14,38,72,24,WH,2),rough=.4)
I('fragil',150,80,R(0,0,150,80,'#c79a5e')+T('FRÁGIL',52,34,28,'#a5221c','Black Ops One',400,L=86)+T('ESTE LADO ARRIBA',52,56,11,'#1c1c1c','Archivo Narrow',700)+P('M112,60 L112,30 L102,30 L116,10 L130,30 L120,30 L120,60Z','#1c1c1c')+R(100,64,32,4,'#1c1c1c'),rough=.85)
I('envio',160,110,R(0,0,160,110,'#f4f3ee')+T('VUELA VUELA',50,18,14,'#d1441c','Righteous',400)+LINES(8,32,90,4,8,'#333',1.2,4,.4)+BARCODE(8,66,144,38,9)+R(110,8,42,42,'#111')+''.join(R(112+(i%10)*3.8,10+(i//10)*3.8,3.8,3.8,'#f4f3ee') for i in range(100) if (i*7+i//3*5+i//10)%3==0),rough=.7)
I('vuela',240,170,R(0,0,240,170,'#e0541e')+PELICAN(120,66,112,WH,'#ffd34a')+T('VUELA VUELA',120,146,32,WH,'Righteous',400,L=200),rough=.6)
I('jaloo',170,90,R(0,0,170,90,'#101820')+T('jaloo',85,62,58,'#f2a900','Fredoka',700,L=128),rough=.4)
I('zapping',256,26,''.join(R(i*32+1,1,30,24,('#fffdf2','#fff1b0')[i%5==2],1)+T(f'S/ {(i*7)%19+1}.{(i*30)%90:02d}',i*32+16,18,13,'#c01818' if i%5==2 else BK,'Barlow Condensed',800,L=25) for i in range(8)),rough=.45)
def bill(c,c2,n,w): return R(0,0,190,84,c)+R(4,4,182,76,'none',2,f"stroke='{c2}' stroke-width='1.2'")+''.join(P(f'M{10+i*3},8 C{60+i*4},{70-i} {120-i*2},{10+i*2} {180-i*3},76','none',f"stroke='{c2}' stroke-width='.35'") for i in range(16))+C(136,42,27,c2,"opacity='.35'")+PELICAN(136,42,48,c2)+T(n,38,50,38,c2,'Playfair Display',900)+T(w,48,68,10,c2,'Playfair Display',700)+T('BANCO DE FANTASÍA',60,17,8,c2,'Old Standard TT',700)+T('C 4471902 A',148,78,7,'#8a1c1c','Overpass Mono',700)
I('bill100',190,84,bill('#c9d9d6','#2c5a7a','100','CIEN SOLARES'),rough=.8); I('bill50',190,84,bill('#ead7c0','#8a4a22','50','CINCUENTA'),rough=.8)
I('billedge',190,30,''.join(R(0,i*1.5,190,1.1,('#d8d6cc','#a9b8b4','#c4cfc9')[i%3]) for i in range(20)),rough=.9)
I('mic_logo',150,40,R(0,0,150,40,'#1a1a1a')+T('TUKU',75,30,28,'#e8e8e8','Archivo Black',400,L=90),rough=.4)
I('ventisca',170,44,R(0,0,170,44,'#d5d8d9')+T('VENTISCA',85,32,28,'#24435c','Archivo Black',400,L=150),rough=.3,metal=.3)
I('tank',300,130,R(0,0,300,130,'#17191a')+T('AGUATUMI',150,58,54,'#e9e7df','Archivo Black',400,L=270)+T('1100 L',92,104,34,'#e9e7df','Barlow Condensed',800)+T('POLIETILENO · GRADO ALIMENTARIO',204,100,12,'#e9e7df','Barlow Condensed',700,L=140),rough=.6)
I('emoliente',360,120,R(0,0,360,120,'#f1b51c')+T('EMOLIENTE',180,58,56,'#7a1712','Lobster',400,L=300)+T('Quinua · Maca · Kiwicha · Manzana · Pan con palta',180,86,17,'#3a1a08','Barlow Condensed',800,L=320)+T('“La Seño Nelly”',180,110,20,'#0f5a3a','Kaushan Script',400),rough=.5)
I('churros',360,120,R(0,0,360,120,'#c2202b')+BURST(180,60,240,30,'#cf3a3a')+T('CHURROS',180,74,72,'#ffe9b0','Shrikhand',400,L=290)+T('rellenos al momento',180,104,24,'#fff','Pacifico',400),rough=.45)
I('fruta',300,90,R(0,0,300,90,'#0f7a45')+T('FRUTA FRESCA',150,46,40,'#ffe24a','Luckiest Guy',400,L=270)+T('Jugos · Ensaladas · Raspadilla',150,76,20,'#fff','Chewy',400),rough=.5)
I('kiosko',420,64,R(0,0,420,64,'#164a34')+T('DIARIOS Y REVISTAS',210,46,42,'#f3ecd2','Bebas Neue',400,L=380,sp=2),rough=.45)
I('snack',420,64,R(0,0,420,64,'#f2a900')+T('LA YAPITA',120,47,42,'#7a1712','Titan One',400,L=200)+T('golosinas · helados · recargas',310,42,17,'#2a1608','Barlow Condensed',800,L=180),rough=.45)
I('vigilancia',200,60,R(0,0,200,60,'#17324f')+T('VIGILANCIA',100,42,36,WH,'Barlow Condensed',800,L=176),rough=.45)
I('bici',160,160,R(0,0,160,160,'#0f8a7a')+BIKE(80,66,110,WH)+T('BICIGARÚA',80,136,28,WH,'Barlow Condensed',800,L=136),rough=.4)
I('tumi',220,60,R(0,0,220,60,'#7a1024')+P('M22,16 L46,16 L46,22 L38,22 L38,32 C52,32 52,50 34,50 C16,50 16,32 30,32 L30,22 L22,22Z','#f2c14a')+T('Banco Tumi',134,42,34,WH,'DM Serif Display',400,L=150),rough=.35)
I('pelicano',220,60,R(0,0,220,60,'#0d5f6b')+PELICAN(32,31,48,WH,'#f2a900')+T('Caja Pelícano',136,41,29,WH,'Righteous',400,L=150),rough=.35)
I('neblina',160,90,R(0,0,160,90,'#1a2b2e')+CUP(80,34,46,'#e6d7bd')+T('CAFÉ NEBLINA',80,78,19,'#e6d7bd','Playfair Display',700,L=130),rough=.5)
I('fogon',220,110,R(0,0,220,110,'#b3261e')+T('EL FOGÓN',110,50,42,'#ffd34a','Alfa Slab One',400,L=190)+T('DE NICO',110,82,30,'#fff','Alfa Slab One',400)+T('Pollos a la brasa',110,101,16,'#fff','Pacifico',400),rough=.45)
I('fierro',150,150,R(0,0,150,150,'#121314')+C(75,75,64,'none',"stroke='#e2b007' stroke-width='6'")+T('FIERRO',75,72,34,'#e2b007','Anton',400)+T('VIVO',75,108,34,'#f2f2f2','Anton',400),rough=.5)
def plate_w(t,c): 
    return R(0,0,130,130,'#1b1c1d')+C(65,65,62,'#1f2022')+C(65,65,46,'none',f"stroke='{c}' stroke-width='3'")+ARC('FIERRO VIVO',65,65,49,13,'#d9d9d9','Archivo Black',400,-90,150)+T(t,65,112,17,'#e9e9e9','Archivo Black',400)
I('disc20',130,130,plate_w('20 KG','#b8242a'),rough=.6); I('disc10',130,130,plate_w('10 KG','#2f7d3b'),rough=.6)
I('hosp',160,60,R(0,0,160,60,'#e8efef')+R(10,14,32,32,'#0b7f86',3)+R(22,18,8,24,WH)+R(14,26,24,8,WH)+T('CLÍNICA GARÚA',100,37,18,'#0b5f66','Barlow Condensed',800,L=104),rough=.4)
I('oxig',110,150,R(0,0,110,150,'#eef0ee')+T('SUERO',55,30,24,'#0b5f86','Barlow Condensed',800)+T('FISIOLÓGICO 0.9%',55,48,13,'#222','Barlow Condensed',700,L=94)+''.join(LN(74,64+i*9,84 if i%2 else 92,64+i*9,'#333',1.2)+(T(f'{(i//2)*200}',100,67+i*9,7,'#333','Barlow',600) if i%2==0 else '') for i in range(9))+LINES(10,66,50,6,9,'#555',1,2,.4),rough=.4)
I('kit',200,140,R(0,0,200,140,'#b81c1c')+R(82,18,36,90,WH,4)+R(55,45,90,36,WH,4)+T('PRIMEROS AUXILIOS',100,130,17,WH,'Barlow Condensed',800,L=160),rough=.45)
I('armor',160,60,R(0,0,160,60,'#20262b')+T('PROTECCIÓN',80,30,24,'#cfd6d9','Black Ops One',400,L=140)+T('NIVEL III-A',80,50,15,'#f2a900','Barlow Condensed',700),rough=.7)
I('disco',150,100,R(0,0,150,100,'#e8e8e6')+T('TUKU',36,24,20,BK,'Archivo Black',400)+T('Disco duro',30,40,9,BK,'Barlow',600)+T('2 TB',122,38,20,'#0b5f86','Archivo Black',400)+BARCODE(8,54,84,38,12)+T('BETO H.',118,80,18,'#1b2f8a','Permanent Marker',400,ex="transform='rotate(-8 118 80)'"),rough=.5)
I('tire',256,40,R(0,0,256,40,'#1a1a1a')+T('ANDAMIO  RUTA 205/55 R16  91V  RADIAL',128,28,17,'#3a3a3a','Archivo Black',400,L=240),rough=.8,relief=R(0,0,256,40,'#606060')+T('ANDAMIO  RUTA 205/55 R16  91V  RADIAL',128,28,17,'#c0c0c0','Archivo Black',400,L=240))
tread=lambda a,b: R(0,0,128,128,a)+''.join(P(f'M0,{y} L22,{y-10} L22,{y-3} L0,{y+7}Z M128,{y} L106,{y-10} L106,{y-3} L128,{y+7}Z M30,{y+4} L58,{y-6} L58,{y+1} L30,{y+11}Z M98,{y+4} L70,{y-6} L70,{y+1} L98,{y+11}Z',b) for y in range(0,140,16))+R(24,0,4,128,b)+R(62,0,4,128,b)+R(100,0,4,128,b)
I('tread',128,128,tread('#1c1c1c','#090909'),rough=.9,relief=tread('#c0c0c0','#202020'))

def led(shape=None,n=26):
    o=R(0,0,128,128,'#2b2b2b' if shape is None else '#0c0c0c'); u=128/n
    for j in range(n):
        for i in range(n):
            x=(i+.5+(.5 if j%2 else 0))*u; y=(j+.5)*u; d=math.hypot(x-64,y-64)
            if d<60 and (shape is None or shape(x/64-1,y/64-1)): o+=C(round(x,1),round(y,1),round(u*.36,2),'#ffffff')
    return o
def man(x,y,walk):
    seg=lambda ax,ay,bx,by,r: (lambda t: math.hypot(x-(ax+(bx-ax)*t),y-(ay+(by-ay)*t))<r)(max(0,min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2))))
    if math.hypot(x,y+.62)<.17: return True
    if walk: return seg(0,-.36,.03,.12,.13) or seg(.02,.12,-.2,.44,.085) or seg(-.2,.44,-.36,.78,.075) or seg(.03,.12,.24,.42,.085) or seg(.24,.42,.34,.78,.075) or seg(0,-.34,-.28,-.06,.07) or seg(0,-.34,.3,-.1,.07)
    return seg(0,-.36,0,.12,.17) or seg(-.08,.12,-.09,.8,.085) or seg(.08,.12,.09,.8,.085) or seg(-.2,-.32,-.24,.14,.065) or seg(.2,-.32,.24,.14,.065)
for k,s in(('led',None),('led_walk',lambda x,y: man(x,y,True)),('led_dont',lambda x,y: man(x,y,False))): item('a_panel',k,128,128,led(s,22 if s else 24),rough=.3)
