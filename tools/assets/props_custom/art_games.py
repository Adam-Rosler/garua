from artkit import *
import random
A='a_games'
def I(k,w,h,s,**kw): item(A,k,w,h,s,**{'rough':.45,**kw})
WN=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]; RED={1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}
s=C(150,150,150,'#4a2412'); n=37
for i,v in enumerate(WN):
    a0,a1=2*math.pi*(i-.5)/n-math.pi/2,2*math.pi*(i+.5)/n-math.pi/2; c='#0f7a3a' if v==0 else('#a8161a' if v in RED else '#15161a'); s+=PG([(150+math.cos(a)*q,150+math.sin(a)*q) for a,q in((a0,142),((a0+a1)/2,142.6),(a1,142),(a1,86),(a0,86))],c,"stroke='#d9b45a' stroke-width='1.2'")+f"<text transform='translate({150+math.cos((a0+a1)/2)*128:.1f},{150+math.sin((a0+a1)/2)*128:.1f}) rotate({math.degrees((a0+a1)/2)+90:.1f})' font-size='15' fill='#fff' font-family='Oswald' font-weight='600' text-anchor='middle' dominant-baseline='central'>{v}</text>"
I('wheel',300,300,s+C(150,150,86,'#3a1a0c')+C(150,150,84,'none',"stroke='#d9b45a' stroke-width='2'")+STAR(150,150,78,26,8,'#6a3216')+C(150,150,30,'#d9b45a'),rough=.25)
f='#0b5a34'; W=520;H=220; s=R(0,0,W,H,f); gx=lambda i:44+i*34; L=lambda *a: LN(*a,'#f0ead2',1.6)
s+=P(f'M44,20 L20,44 L20,98 L44,122Z','none',"stroke='#f0ead2' stroke-width='1.6'")+T('0',33,78,22,'#fff','Playfair Display',700)
for i in range(12):
    for j in range(3): v=i*3+3-j; s+=R(gx(i),20+j*34,34,34,'none',0,"stroke='#f0ead2' stroke-width='1.6'")+EL(gx(i)+17,37+j*34,12.5,14,'#a8161a' if v in RED else '#15161a')+f"<text transform='translate({gx(i)+17},{37+j*34}) rotate(-90)' font-size='14' fill='#fff' font-family='Playfair Display' font-weight='700' text-anchor='middle' dominant-baseline='central'>{v}</text>"
for j in range(3): s+=R(gx(12),20+j*34,34,34,'none',0,"stroke='#f0ead2' stroke-width='1.6'")+T('2:1',gx(12)+17,42+j*34,13,'#fff','Playfair Display',700)
for i,t in enumerate(('1ª DOCENA','2ª DOCENA','3ª DOCENA')): s+=R(gx(i*4),122,136,28,'none',0,"stroke='#f0ead2' stroke-width='1.6'")+T(t,gx(i*4)+68,142,15,'#fff','Playfair Display',700)
for i,t in enumerate(('1-18','PAR','R','N','IMPAR','19-36')): s+=R(gx(i*2),150,68,30,'none',0,"stroke='#f0ead2' stroke-width='1.6'")+(PG([(gx(i*2)+34,153),(gx(i*2)+58,165),(gx(i*2)+34,177),(gx(i*2)+10,165)],'#a8161a' if t=='R' else '#15161a') if t in 'RN' else T(t,gx(i*2)+34,170,14,'#fff','Playfair Display',700))
I('felt',W,H,s+T('Casino Faro de Oro',280,206,17,'#d9b45a','Great Vibes',400),rough=.95)
I('chess',200,200,R(0,0,200,200,'#cfc8b8')+''.join(R(20+i*20,20+j*20,20,20,'#2f2c2a' if (i+j)%2 else '#ddd5c3') for i in range(8) for j in range(8))+R(20,20,160,160,'none',0,"stroke='#2f2c2a' stroke-width='2'")+''.join(T('abcdefgh'[i],30+i*20,194,10,'#2f2c2a','Barlow',600)+T(str(8-i),12,34+i*20,10,'#2f2c2a','Barlow',600) for i in range(8)),rough=.6)
s=C(110,110,110,'#141414'); r_=[(0,20),(1,1),(2,18),(3,4),(4,13),(5,6),(6,10),(7,15),(8,2),(9,17),(10,3),(11,19),(12,7),(13,16),(14,8),(15,11),(16,14),(17,9),(18,12),(19,5)]
for i,v in r_:
    a0,a1=math.radians(i*18-99),math.radians(i*18-81); w=lambda q0,q1,c: PG([(110+math.cos(a)*q,110+math.sin(a)*q) for a,q in((a0,q0),(a1,q0),(a1,q1),(a0,q1))],c,"stroke='#b8b8b0' stroke-width='.5'"); k=i%2; s+=w(12,84,'#1a1a18' if not k else '#e4d8b8')+w(48,53,'#a8221c' if not k else '#1f6a3a')+w(79,84,'#a8221c' if not k else '#1f6a3a')+T(str(v),110+math.cos((a0+a1)/2)*96,115+math.sin((a0+a1)/2)*96,14,'#eee','Barlow',700)
I('dart',220,220,s+C(110,110,10,'#1f6a3a')+C(110,110,5,'#a8221c'),rough=.95)
d,g=LG([(0,'#1a0f3a'),(.6,'#c2305a'),(1,'#ffb02a')]); I('arc_marq',220,60,d+R(0,0,220,60,g)+T('¡PELÍCANO GLOTÓN!',110,41,27,'#fff','Bungee',400,L=200,ex="stroke='#1a0f3a' stroke-width='5' paint-order='stroke'"),rough=.2)
d,g=LG([(0,'#1a0f3a'),(.45,'#c2305a'),(.7,'#ffb02a'),(1,'#1c6fae')]); I('arc_side',130,290,d+R(0,0,130,290,g)+C(66,170,30,'#ffe9a0')+GR(PELICAN(0,0,110,'#fff','#ff8a2a'),'translate(64,110)')+''.join(WAVE(0,210+i*18,130,6,2,c,7) for i,c in enumerate(('#2a8fd0','#1c6fae','#124a7a','#0c3356')))+FISH(38,262,34,'#ffe14a')+FISH(96,240,26,'#ff5a8a')+FISH(92,276,24,'#7ae07a'),rough=.25)
I('arc_ctrl',200,70,R(0,0,200,70,'#1a0f3a')+BURST(100,140,190,40,'#2f1c5a')+T('J1',30,64,9,'#ffb02a','Press Start 2P',400)+T('J2',134,64,9,'#ffb02a','Press Start 2P',400)+''.join(C(x,30,13,'none',f"stroke='{c}' stroke-width='3'") for x,c in((76,'#ffb02a'),(180,'#ffb02a'))),rough=.3)
I('bb',180,120,R(0,0,180,120,'#f2f2ee')+R(3,3,174,114,'none',0,"stroke='#d1201a' stroke-width='5'")+R(60,48,60,46,'none',0,"stroke='#d1201a' stroke-width='5'")+T('MIRAFLORES',90,30,15,'#1f5a3a','Oswald',600),rough=.5)
# boards: long items, nose at top
d,g=LG([(0,'#f4e6c8'),(.5,'#e98a4a'),(1,'#c23a3a')]); I('surf_a',90,300,R(0,0,90,300,'#f6f3ea')+P('M0,40 L90,90 L90,140 L0,90Z','#e2572a')+P('M0,96 L90,146 L90,172 L0,122Z','#f2a900')+P('M0,128 L90,178 L90,196 L0,146Z','#16606a')+GR(SUN(0,0,38,'#f2a900'),'translate(45,232)')+T('OLÓN',45,270,17,'#16606a','Righteous',400)+LN(45,0,45,300,'#9a7a52',1),rough=.22)
I('surf_b',90,300,R(0,0,90,300,'#1c7f8a')+''.join(P(f'M0,{40+i*24} Q22,{26+i*24} 45,{40+i*24} T90,{40+i*24} L90,{52+i*24} Q68,{66+i*24} 45,{52+i*24} T0,{52+i*24}Z',c) for i,c in enumerate(('#eaf4ec','#1c7f8a','#f2c14a','#1c7f8a','#eaf4ec','#1c7f8a','#e2572a','#1c7f8a','#eaf4ec')))+LN(45,0,45,300,'#c9b48a',1),rough=.22)
I('surf_c',90,300,R(0,0,90,300,'#efe2bf')+''.join(LN(x,0,x,300,'#e2d0a4',1.2) for x in range(6,90,9))+LN(45,0,45,300,'#7a4a24',3)+R(0,60,90,8,'#a3301c')+R(0,72,90,3,'#a3301c')+FISH(45,180,48,'#a3301c')+T('caballito',45,215,13,'#a3301c','Pacifico',400),rough=.22)
s=R(0,0,400,130,'#f2f0ea'); 
for i in range(20): s+=P(f'M{i*20},130 L{i*20+20},130 L{i*20+20},0 L{i*20},0Z',('#e2572a','#e2572a','#f2a900','#f4f2ea','#f4f2ea','#16606a','#16606a','#16606a','#f4f2ea','#f2a900','#f2a900','#f4f2ea','#16606a','#16606a','#16606a','#f4f2ea','#f4f2ea','#f2a900','#e2572a','#e2572a')[i])
s+=''.join(LN(i*10,0,i*10,130,'rgba(0,0,0,.16)' if i%2==0 else 'rgba(0,0,0,.06)',.9) for i in range(41))+PG([(120,0),(200,95),(280,0)],'#e2572a',"opacity='.85'")+T('ALCATRAZ',200,118,19,'#fff','Righteous',400)
I('glider',400,130,s,rough=.55)
I('frisbee',120,120,C(60,60,60,'#e2572a')+C(60,60,44,'none',"stroke='#fff' stroke-width='2'")+STAR(60,60,34,13,10,'#fff')+C(60,60,11,'#e2572a')+ARC('VUELO BAJO · 175 G',60,60,48,8,'#fff','Righteous',400,-90,150),rough=.4)
def card(k,v,c,su): I(k,44,62,R(0,0,44,62,'#fbfaf5',3)+T(v,8,15,13,c,'Playfair Display',700)+T(su,8,26,11,c,'Inter',400)+T(su,22,46,28,c,'Inter',400),rough=.3)
card('card_a','A','#111','♠'); card('card_k','K','#b0181c','♥'); card('card_7','7','#b0181c','♦'); I('card_b',44,62,R(0,0,44,62,'#fbfaf5',3)+R(3,3,38,56,'#7a1a2a',2)+''.join(LN(3+i*4,3,3+i*4-20,59,'#c9a24a',.6)+LN(3+i*4-20,3,3+i*4,59,'#c9a24a',.6) for i in range(5,11))+C(22,31,8,'#c9a24a'),rough=.3)
I('abc',150,100,''.join(R((i%3)*50,(i//3)*50,50,50,c)+R((i%3)*50+4,(i//3)*50+4,42,42,'#f6efe0',5)+T(t,(i%3)*50+25,(i//3)*50+38,34,c,'Fredoka',700) for i,(t,c) in enumerate((('A','#d1402a'),('Ñ','#2a7fd0'),('3','#3a9a4a'),('B','#e0a01a'),('L','#8a4ac0'),('7','#e0628a')))),rough=.5)
I('slot_top_a',160,90,R(0,0,160,90,'#3a0a24')+BURST(80,96,150,28,'#6a1440')+GR(R(-7,-26,14,48,'#e8e4da')+R(-7,-14,14,8,'#d1201a')+R(-7,4,14,8,'#d1201a')+R(-10,-34,20,9,'#222')+C(0,-30,6,'#ffe14a'),'translate(80,40)')+T('FARO DE ORO',80,82,22,'#ffd84a','Limelight',400,L=140),rough=.2)
I('slot_top_b',160,90,R(0,0,160,90,'#04303c')+''.join(WAVE(0,20+i*13,160,5,2.5,c,8) for i,c in enumerate(('#1a8a9a','#14707e','#0f5662','#0a3c46')))+T('MAREA BRAVA',80,80,21,'#fff','Limelight',400,L=140),rough=.2)
I('skate',60,200,R(0,0,60,200,'#141414')+P('M0,150 C20,120 40,170 60,130 L60,200 L0,200Z','#f2a900')+GR(CAT(0,0,56,'#f4f2ea'),'translate(30,92)')+T('MILKA',30,185,16,'#141414','Permanent Marker',400),rough=.4)
