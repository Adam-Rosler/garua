"""Artwork of the objects that the official survey of the district lists (totems, phone blades, sign adverts, recycling points). Own drawings, invented brands."""
from artkit import *
A='a_muni'
def I(k,w,h,s,**kw): item(A,k,w,h,s,**kw)
WH='#f3f3ee'; TG='#17603a'
para=lambda x,y,lines,sz,dy,f=WH,font='Overpass',w=600,L=None: ''.join(T(t,x,round(y+i*dy,2),sz,f,font,w,'start',L if L and i<len(lines)-1 else None) for i,t in enumerate(lines))
# upper 1.30 m of the green slab (300 units = 1 m)
I('totem',234,390,R(0,0,234,390,TG)+T('Parques de',20,38,17,WH,'Overpass',600,'start')+T('Miraflores',19,72,33,WH,'Overpass',800,'start')+T('junto al mar',19,103,28,WH,'Overpass',800,'start')+R(18,124,198,1.6,WH)
  +para(20,147,['Este jardín es de todos: cuida','las plantas, usa los tachos y','recoge lo de tu mascota. Los','perros pasean con correa. El','riego usa agua tratada, no la','bebas. Riego: de 6 a 9 a. m.'],12.2,16.4,L=192)+R(18,250,198,1.6,WH)
  +PELICAN(45,292,46,WH,'#eaa414')+T('Ciudad jardín',80,288,16,WH,'Overpass',700,'start')+T('desde 1857',80,305,16,WH,'Overpass',700,'start'),rough=.42)
I('verde',40,40,R(0,0,40,40,TG),rough=.42)
# phone blades .70 x 2.75 m, wordmark reading upwards
d1,g1=LG([(0,'#7a35a6'),(.55,'#5f2689'),(1,'#45196a')])
arcs=lambda x,y,s,c,w: GR(''.join(P(f'M{-r*.866:.2f},{-r*.5:.2f} A{r},{r} 0 0 1 {r*.866:.2f},{-r*.5:.2f}','none',f"stroke='{c}' stroke-width='{w}' stroke-linecap='round'") for r in(14,26,38))+C(0,0,5.4,c),f'translate({x},{y}) scale({s})')
I('tel_onda',130,520,d1+R(0,0,130,520,g1)+P('M0,470 C40,440 80,500 130,460 L130,520 L0,520Z','#8f4cbd')+P('M0,492 C40,468 90,516 130,486 L130,520 L0,520Z','#a869d0')+arcs(65,66,1.05,WH,7.5)+GR(T('ondafón',0,0,86,WH,'Fredoka',700,L=300),'translate(92,262) rotate(-90)')+T('hablemos',65,448,21,'#f3dcff','Fredoka',600),rough=.38)
d1,g1=LG([(0,'#0d6a9c'),(.6,'#0a4f7a'),(1,'#073a5c')])
I('tel_senal',130,520,d1+R(0,0,130,520,g1)+GR(R(-9,-31,18,62,'#f2a900',3)+R(-31,-9,62,18,'#f2a900',3),'translate(65,66)')+GR(T('señal',0,0,104,WH,'Barlow Condensed',800,L=212),'translate(96,240) rotate(-90)')+''.join(R(24+i*17,430-i*13,12,24+i*13,'#f2a900' if i<4 else '#3b7ea6',2) for i in range(5))+T('siempre contigo',65,482,17,WH,'Barlow Condensed',600),rough=.38)
# square adverts on top of the street-name posts (.70 m)
d1,g1=LG([(0,'#0f7a63'),(1,'#0a5747')])
I('av_botica',200,200,d1+R(0,0,200,200,g1)+R(0,150,200,50,WH)+GR(R(-9,-27,18,54,WH,2)+R(-27,-9,54,18,WH,2)+P('M12,-34 C36,-30 36,-8 20,0 C14,-10 12,-22 12,-34Z','#8fd36b'),'translate(42,62)')+T('Botica',126,58,38,WH,'Overpass',800,L=92)+T('Santa Garúa',100,126,33,WH,'Overpass',800,L=176)+T('24 horas · a 2 cuadras',100,182,19,'#0a5747','Overpass',700,L=170),rough=.4)
I('av_libros',200,200,R(0,0,200,200,'#efe3c8')+R(8,8,184,184,'none',0,"stroke='#7a1f1a' stroke-width='3'")+PELICAN(100,64,92,'#7a1f1a','#d08a1e')+T('Librería',100,130,25,'#2c1a12','Playfair Display',700)+T('El Pelícano Lector',100,156,20,'#7a1f1a','Playfair Display',700,L=160)+T('usados · raros · recién llegados',100,178,12.5,'#2c1a12','Barlow Condensed',600),rough=.5)
I('av_gym',200,200,R(0,0,200,200,'#15171a')+PG([(0,200),(0,146),(200,112),(200,200)],'#e08a00')+T('FIERRO',100,58,50,WH,'Anton',400,L=164)+T('VIVO',100,108,46,'#e08a00','Anton',400,L=112)+GR(R(-52,-3.5,104,7,'#15171a',2)+''.join(R(s*q-5,-h/2,10,h,'#15171a',2) for s in(-1,1) for q,h in((34,44),(46,32))),'translate(100,154) scale(.86)')+T('PRIMERA CLASE GRATIS',100,190,17,'#15171a','Barlow Condensed',800,L=156),rough=.42)
d1,g1=LG([(0,'#1a8fa6'),(1,'#0c5b74')])
I('av_cevi',200,200,d1+R(0,0,200,200,g1)+''.join(WAVE(0,150+i*13,200,4,4,'#7fd0d6',2.4,"opacity='.7'") for i in range(4))+FISH(100,92,104,'#f4c430')+T('La Cachema Feliz',100,42,27,WH,'Chewy',400,L=172)+T('CEVICHERÍA',100,140,20,WH,'Barlow Condensed',800,sp=4)+T('hasta que se acabe el mar',100,186,16,WH,'Kaushan Script',400),rough=.42)
# recycling drop boxes
def rec(x,y,s,c): return GR(''.join(GR(P('M-9,-30 L9,-30 L22,-8 L12,-2 L3,-17 L-3,-17 L-8,-9 L-19,-15Z',c)+PG([(8,2),(30,-14),(30,8)],c),f'rotate({a})') for a in(0,120,240)),f'translate({x},{y}) scale({s})')
for k,c,a,b,t in(('cont_papel','#1f5fa8','PAPEL','Y CARTÓN',['Periódicos, cajas, libros.','Sin restos de comida.']),('cont_env','#d8a400','ENVASES','PLÁSTICO · LATAS',['Botellas y latas limpias,','aplastadas y sin líquido.'])):
    I(k,170,200,R(0,0,170,200,WH)+R(0,0,170,66,c)+rec(30,34,.72,WH)+T(a,108,34,29,WH,'Overpass',800,L=100)+T(b,108,53,14.5,WH,'Overpass',800,L=100)+para(14,92,t,12.4,16,'#26323a',L=None)+R(14,124,142,1.4,c)+T('Miraflores recicla',85,150,19,c,'Overpass',800,L=140)+T('El contenedor sigue bajo tierra: 3 000 L',85,172,10,'#26323a','Overpass',600,L=142)+T('No dejes bolsas en la vereda',85,188,10,'#26323a','Overpass',600),rough=.45)
house=lambda x,y,k,f,d: GR(PG([(-46,4),(0,-36),(46,4)],f)+R(-34,2,68,42,f)+R(-9,16,18,28,d)+R(-27,10,13,13,d)+R(14,10,13,13,d),f'translate({x},{y}) scale({k})')
I('info_res',186,246,R(0,0,186,246,'#174a96')+R(5,5,176,236,'none',9,f"stroke='{WH}' stroke-width='3.4'")+house(62,82,1.12,WH,'#174a96')+GR(R(-5,10,10,34,WH)+C(0,-6,24,WH),'translate(142,82)')+T('ZONA',93,160,33,WH,'Overpass',800,L=92)+T('RESIDENCIAL',93,188,25,WH,'Overpass',800,L=148)+T('no toque el claxon',93,218,17,WH,'Overpass',700,L=140),rough=.35)
# cabinets on telephone poles, wattage sticker of the lamp heads, tree plaque
I('caja_onda',110,62,R(0,0,110,62,'#d9dad4')+R(4,4,102,54,'none',3,"stroke='#6a2c91' stroke-width='2.4'")+T('ondafón',55,30,25,'#6a2c91','Fredoka',700,L=84)+T('CTO 0418-B · NO ABRIR',55,49,10,'#33373a','Barlow Condensed',700),rough=.5)
I('caja_senal',110,62,R(0,0,110,62,'#0a4f7a')+T('señal',44,34,32,WH,'Barlow Condensed',800)+T('+',80,36,36,'#f2a900','Barlow',700)+T('NODO 27-114',55,53,11,WH,'Barlow Condensed',700),rough=.5)
I('watt',40,40,R(0,0,40,40,'#f0a818')+T('70',20,29,25,'#111','Overpass',800),rough=.5)
I('placa_arbol',150,104,R(0,0,150,104,'#ecece4')+R(3,3,144,98,'none',2,"stroke='#1c5a36' stroke-width='2'")+LEAF(25,34,46,'#2f7a46',18)+T('Molle serrano',94,30,17,'#1c5a36','Overpass',800,L=98)+T('Schinus molle',94,47,13.5,'#26323a','Playfair Display',700)+T('Familia: Anacardiáceas',75,68,11.5,'#26323a','Overpass',600)+T('Origen: valles de los Andes',75,84,10.6,'#26323a','Overpass',600),rough=.45)
# district map for the back of the advert panel
import random
def city(seed=5):
    r=random.Random(seed); o=R(0,0,200,290,'#e9e4d6')+P('M0,190 C30,182 44,206 70,214 C96,222 110,250 150,262 L170,290 L0,290Z','#8fc3cc')+P('M0,190 C30,182 44,206 70,214 C96,222 110,250 150,262 L158,258 C116,244 100,214 72,205 C48,198 34,174 0,181Z','#9cc081')
    blk=''.join(R(round(-60+i*17.2,1),round(-60+j*13.4,1),14.6,10.8,r.choice(('#f8f6ee','#f3efe2','#f6f2e8','#efe9d8')),1) for i in range(22) for j in range(28))
    streets=GR(blk,'rotate(14 100 120)')
    clip=CLIP(P('M0,0 L200,0 L200,290 L172,290 L152,258 C116,244 100,214 72,205 C48,198 34,174 0,181Z'),streets+LN(118,-10,92,216,'#f0c050',7)+LN(-10,92,210,128,'#f0c050',6)+LN(60,-10,150,250,'#f6dca0',4)+LN(-10,150,210,186,'#f6dca0',4)+PG([(82,120),(98,96),(108,120),(100,138)],'#9cc081')+R(140,60,24,18,'#9cc081',3)+R(24,40,22,16,'#9cc081',3)+R(150,196,20,16,'#9cc081',3))
    return o+clip
I('mapa',200,290,city()+R(0,0,200,30,TG)+T('Miraflores',12,21,19,WH,'Overpass',800,'start')+T('plano peatonal',188,20,11.5,WH,'Overpass',600,'end')+C(100,112,6,'#d1341c',"stroke='#fff' stroke-width='2'")+R(108,100,70,16,'#fff',2)+T('Usted está aquí',143,111.6,9.5,'#d1341c','Overpass',800,L=62)+T('Océano Pacífico',52,262,13,WH,'Playfair Display',700),rough=.3)
