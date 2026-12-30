from artkit import *
A='a_street'
def I(k,w,h,s,**kw): item(A,k,w,h,s,**kw)
def lid(w,f,hi,txt):
    c=w/2; o=R(0,0,w,w,f)+C(c,c,c*.97,'none',f"stroke='{hi}' stroke-width='{w*.022}'")+C(c,c,c*.66,'none',f"stroke='{hi}' stroke-width='{w*.016}'")
    for i in range(28):
        o+=GR(R(-w*.012,-c*.90,w*.024,c*.0,hi),f'translate({c},{c}) rotate({i*360/28})')
    for r_,n in((.12,6),(.24,12),(.36,18),(.48,24),(.585,30)): o+=''.join(GR(R(-w*.017,-w*.017,w*.034,w*.034,hi,2),f'translate({c+r_*c*math.cos(2*math.pi*(i+.5*(n//6%2))/n):.1f},{c+r_*c*math.sin(2*math.pi*(i+.5*(n//6%2))/n):.1f}) rotate({360*i/n+45})') for i in range(n))
    return o+ARC(txt[0],c,c,c*.755,w*.075,hi,'Overpass',800,-90,150)+ARC(txt[1],c,c,c*.755,w*.075,hi,'Overpass',800,90,140)+C(c-c*.82,c,w*.018,'#050505')+C(c+c*.82,c,w*.018,'#050505')
I('manhole_r',420,420,lid(420,'#55504b','#6e6862',('ALCANTARILLADO','DISTRITO 18 · 2009')),rough=.62,metal=.55,relief=lid(420,'#4a4a4a','#c8c8c8',('ALCANTARILLADO','DISTRITO 18 · 2009')))
def sq(w,f,hi,t): 
    n=11; u=w/n; o=R(0,0,w,w,f)+R(w*.02,w*.02,w*.96,w*.96,'none',4,f"stroke='{hi}' stroke-width='{w*.018}'")
    for i in range(n):
        for j in range(n):
            if 4<=j<=6 and 2<=i<=8: continue
            if i in(0,n-1) or j in(0,n-1): continue
            o+=GR(R(-u*.34,-u*.10,u*.68,u*.20,hi,u*.1),f'translate({(i+.5)*u:.1f},{(j+.5)*u:.1f}) rotate({45 if (i+j)%2 else -45})')
    return o+T(t,w/2,w*.545,w*.13,hi,'Overpass',800,L=w*.56)+C(w*.09,w*.5,w*.02,'#050505')+C(w*.91,w*.5,w*.02,'#050505')
I('manhole_s',340,340,sq(340,'#56514c','#6f6963','ONDAFÓN'),rough=.62,metal=.55,relief=sq(340,'#4a4a4a','#c8c8c8','ONDAFÓN'))
I('agua',170,120,R(0,0,170,120,'#8f8d88')+R(8,8,154,104,'none',5,"stroke='#a3a19c' stroke-width='4'")+T('AGUA',85,76,46,'#a3a19c','Overpass',800,L=110)+C(20,60,5,'#0a0a0a'),rough=.6,metal=.3,relief=R(0,0,170,120,'#555')+R(8,8,154,104,'none',5,"stroke='#c8c8c8' stroke-width='4'")+T('AGUA',85,76,46,'#c8c8c8','Overpass',800,L=110))
I('gas',120,120,R(0,0,120,120,'#c9a21d')+R(6,6,108,108,'none',5,"stroke='#dcb832' stroke-width='4'")+T('GAS',60,74,40,'#dcb832','Overpass',800),rough=.55,relief=R(0,0,120,120,'#555')+R(6,6,108,108,'none',5,"stroke='#c8c8c8' stroke-width='4'")+T('GAS',60,74,40,'#c8c8c8','Overpass',800))
I('medidor',180,220,R(0,0,180,220,'#d9dad6')+C(90,92,62,'#1c1f21')+C(90,92,56,'#eef0ee')+T('kWh',90,122,15,'#222','Barlow',700)+R(48,70,84,26,'#111',2)+T('04718 6',90,90,22,'#f2f2f2','Share Tech Mono',400)+T('ENERGÍA ACTIVA',90,60,8,'#222','Barlow',700)+LN(50,106,130,106,'#c01818',2)+T('Luz del Valle S.A.',90,176,14,'#1b3c5a','Barlow Condensed',800)+BARCODE(40,184,100,28,21),rough=.35)
I('menu_emol',190,230,R(0,0,190,230,'#f6eccb')+R(5,5,180,220,'none',6,"stroke='#a3301c' stroke-width='3'")+T('Emoliente',95,40,34,'#a3301c','Lobster',400)+''.join(T(a,16,72+i*22,17,'#2a1a0c','Barlow Condensed',700,'start')+T(b,174,72+i*22,17,'#a3301c','Barlow Condensed',800,'end') for i,(a,b) in enumerate((('Clásico','S/ 2'),('Con linaza','S/ 2.50'),('Quinua','S/ 3'),('Maca','S/ 3'),('Pan c/ palta','S/ 4'),('Pan c/ camote','S/ 3')))) +T('¡calientito casero!',95,212,18,'#0f5a3a','Kaushan Script',400),rough=.6)
I('precios_fruta',150,100,R(0,0,150,100,'#ffe24a')+T('MANGO',75,40,34,'#c01818','Luckiest Guy',400,L=126)+T('S/ 5 kg',75,82,36,'#111','Luckiest Guy',400,L=120),rough=.7)
I('precio2',150,100,R(0,0,150,100,'#f6f3ea')+T('PALTA FUERTE',75,38,20,'#0d6b3e','Luckiest Guy',400,L=130)+T('3 × S/ 10',75,80,34,'#c01818','Luckiest Guy',400,L=126),rough=.7)
I('sombrilla',256,64,R(0,0,256,64,'#c2202b')+T('Chicha Fizz',128,46,44,'#ffe14a','Lobster',400,L=200),rough=.7)
I('guia',180,220,R(0,0,180,220,'#164a34')+R(8,40,164,130,'#dfe8df',3)+P('M8,130 C50,118 90,140 172,112 L172,170 L8,170Z','#8fc3cc')+''.join(LN(20+i*22,46,14+i*24,122,'#f8f6ee',4) for i in range(7))+C(92,92,6,'#d1341c')+T('Malecón de Miraflores',90,28,19,'#f3ecd2','Barlow Condensed',800,L=160)+T('Usted está aquí · 1.2 km al faro',90,190,13,'#f3ecd2','Barlow Condensed',600,L=160),rough=.4)
I('juegos',220,150,R(0,0,220,150,'#1b86a5')+SUN(180,34,56,'#ffd23a')+T('ZONA DE JUEGOS',102,40,25,'#fff','Fredoka',700,L=150)+T('De 3 a 12 años',110,70,18,'#ffe9a8','Fredoka',600)+LINES(24,90,172,5,10,'#d9eef4',2,2,.35),rough=.45)
I('gym_inst',150,200,R(0,0,150,200,'#e8ece9')+R(0,0,150,34,'#e08a00')+T('GIMNASIO AL AIRE LIBRE',75,23,15,'#fff','Barlow Condensed',800,L=136)+MAN(75,86,88,'#2a2f33',True)+LINES(16,146,118,5,9,'#555',1.4,4,.3),rough=.45)
I('waterlogo',150,60,R(0,0,150,60,'#1a4f8a')+T('AGUATUMI',75,30,24,'#f2f1ec','Archivo Black',400,L=128)+T('600 L',75,50,16,'#f2f1ec','Barlow Condensed',700),rough=.5)
I('cinta',256,24,''.join(PG([(x,24),(x+16,24),(x+40,0),(x+24,0)],'#111') if (x//32)%2==0 and not 72<x+20<184 else '' for x in range(-32,256,32)).join([R(0,0,256,24,'#f2c400'),''])+T('PELIGRO',128,18,16,'#111','Archivo Black',400),rough=.4)
I('obra',300,200,R(0,0,300,200,'#f2f1ec')+R(0,0,300,46,'#123a4a')+T('GRUPO FARALLÓN',150,33,28,'#fff','Archivo Black',400,L=260)+T('OBRA PRIVADA',150,78,26,'#111','Barlow Condensed',800)+T('Licencia de edificación N° 0412',150,102,15,'#111','Barlow Condensed',600)+LINES(30,118,240,4,9,'#555',1.4,4,.4)+PG([(150,154),(176,196),(124,196)],'#f2b400',"stroke='#111' stroke-width='3'")+T('CASCO OBLIGATORIO',226,182,13,'#111','Barlow Condensed',800),rough=.5)
# --- reference pass: what stands on the pavements of the district (own drawings, facts only from looking at the place)
FY='#cdee08'; KB='#121312'
def walker(x,y,s,f):
    """pedestrian silhouette built from round strokes"""
    ln=lambda d,w: P(d,'none',f"stroke='{f}' stroke-width='{w}' stroke-linecap='round' stroke-linejoin='round'")
    return GR(C(5,-39,8.6,f)+ln('M2,-23 L-1,4',17)+ln('M3,-24 L18,-12 L25,2',7.4)+ln('M-2,-24 L-15,-11 L-18,4',7.4)+ln('M2,6 L13,25 L15,46',10)+ln('M-4,6 L-11,24 L-24,43',10)+ln('M15,46 L22,47',7)+ln('M-24,43 L-19,48',7),f'translate({x},{y}) scale({s/100})')
I('cruce',200,200,R(0,0,200,200,FY)+GR(R(-63,-63,126,126,'none',9,f"stroke='{KB}' stroke-width='4.5'"),'translate(100,100) rotate(45)')+walker(99,100,112,KB),rough=.35)
GC='#168a3c'
I('calle',300,80,R(0,0,300,80,GC)+P('M14,62 L28,53 L28,59 L66,59 L66,65 L28,65 L28,71Z','#f4f3ee')+R(222,3,75,74,'#f1f1ec',1)+C(259.5,40,33,'none',f"stroke='{GC}' stroke-width='3.4'")+C(259.5,40,28.4,'none',f"stroke='{GC}' stroke-width='1'")+PELICAN(260,41,44,'#14703a','#eaa414'),rough=.35)
I('panel_mir',310,80,R(0,0,310,80,'#27489a')+R(4,4,302,72,'none',5,"stroke='#f1f1ec' stroke-width='3'")+T('MIRAFLORES',128,54,40,'#f4f4ef','Overpass',700,L=214)+P('M268,64 L268,34 L256,34 L274,14 L292,34 L280,34 L280,64Z','#f4f4ef'),rough=.35)
I('panel_int',310,80,R(0,0,310,80,'#efefe9')+R(4,4,302,72,'none',5,"stroke='#b5121b' stroke-width='4'")+T('NO BLOQUEAR',155,36,27,'#b5121b','Overpass',800,L=220)+T('LA INTERSECCIÓN',155,64,24,'#17181a','Overpass',800,L=236),rough=.35)
