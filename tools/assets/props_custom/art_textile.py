from artkit import *
import random
A='a_textile'
def I(k,w,h,s,**kw): item(A,k,w,h,s,**{'rough':.94,'noise':2.2,**kw})
def weave(w,h,o=.07): return ''.join(LN(0,y+.5,w,y+.5,'#000',.7,f"opacity='{o}'") for y in range(0,h,2))+''.join(LN(x+.5,0,x+.5,h,'#fff',.7,f"opacity='{o}'") for x in range(0,w,3))
def manta(w,h,cs,seed):
    r=random.Random(seed); y=0; s=''
    while y<h:
        b=r.choice((4,6,9,3,14,24)); c=r.choice(cs)
        s+=ANDEAN(0,y,w,24,[c,*r.sample(cs,3)],10,seed) if b==24 else R(0,y,w,b,c); y+=b
    return s+weave(w,h)
I('manta_a',200,200,manta(200,200,['#a3202a','#e0572a','#f2b01a','#1c6a5a','#f0e6cc','#5a1a5a','#1c3f7a'],3)); I('manta_b',200,200,manta(200,200,['#2a2622','#6a4a30','#c9b08a','#efe6d2','#a34a22','#4a5a4a'],8))
s=R(0,0,240,170,'#d9cdb4')+R(8,8,224,154,'#7a2a22')+R(16,16,208,138,'#e2d6bc')+''.join(PG([(120+a*38*k,85),(120,85-34*k),(120-a*38*k,85),(120,85+34*k)],c) for a,k,c in((1,1.9,'#7a2a22'),(1,1.55,'#c98a3a'),(1,1.2,'#1f4a4a'),(1,.8,'#e2d6bc'),(1,.4,'#7a2a22')))+''.join(PG([(x+10,y),(x,y-10),(x-10,y),(x,y+10)],'#1f4a4a') for x in(32,208) for y in(32,60,85,110,138)); I('rug_a',240,170,s+weave(240,170))
s=R(0,0,240,170,'#e9e2d4')+''.join(P(f'M{x},{170} C{x+20},{120} {x-24},{60} {x+8},0','none',f"stroke='{c}' stroke-width='{w}'") for x,c,w in((30,'#3a4a4a',3),(58,'#c9724a',9),(90,'#3a4a4a',2),(122,'#8a9a8a',14),(158,'#3a4a4a',4),(186,'#e0b45a',7),(214,'#3a4a4a',2))); I('rug_b',240,170,s+weave(240,170,.1))
I('rug_c',160,160,R(0,0,160,160,'#4a5560')+''.join(LN(-160+i*20,0,i*20,160,'#cfd4d4',1.6)+LN(i*20,0,-160+i*20,160,'#cfd4d4',1.6) for i in range(17))+weave(160,160))
I('cush_a',100,100,R(0,0,100,100,'#e8b03a')+''.join(C(12+i*19+(j%2)*9,10+j*16,4.6,'#fff6e0') for i in range(5) for j in range(6))+weave(100,100)); I('cush_b',100,100,R(0,0,100,100,'#f1ece0')+GR(LEAF(0,0,74,'#2f6a4a',20),'translate(38,52)')+GR(LEAF(0,0,58,'#5a8a5a',-30),'translate(68,56)')+weave(100,100)); I('cush_c',100,100,ANDEAN(0,0,100,100,['#1f3f4a','#e0a23a','#d9572a','#efe6d2'],2,1)+weave(100,100)); I('cush_d',100,100,R(0,0,100,100,'#d6d2c8')+''.join(LN(x,0,x,100,'#33424a',5) for x in range(6,100,14))+weave(100,100))
def stripes(k,cs,ws,w=160,h=120):
    s='';x=0;i=0
    while x<w: s+=R(x,0,ws[i%len(ws)],h,cs[i%len(cs)]); x+=ws[i%len(ws)]; i+=1
    I(k,w,h,s+weave(w,h))
stripes('toldo_a',['#c9302a','#f4f0e4'],[16]); stripes('toldo_b',['#1f5f8a','#f4f0e4'],[16]); stripes('toldo_c',['#e2a41a','#f4f0e4'],[16]); stripes('toalla',['#16708a','#f4f0e4','#f2a900','#f4f0e4'],[22,5,9,5]); stripes('colcha_a',['#dfe4e2','#8aa0a6','#dfe4e2','#5a7480'],[18,4,8,2]); 
I('colcha_b',160,160,R(0,0,160,160,'#f0ece2')+''.join(GR(LEAF(0,0,30,('#7a9a8a','#c9a06a','#a8604a')[(i+j)%3],(i*50+j*70)%360),f'translate({14+i*27+(j%2)*13},{14+j*27})') for i in range(6) for j in range(6))+weave(160,160)); I('colcha_n',160,160,R(0,0,160,160,'#2a4a8a')+''.join(STAR(12+i*29+(j%2)*14,14+j*27,9,4,5,('#ffd84a','#fff','#ff9a5a')[(i*2+j)%3]) for i in range(6) for j in range(6))+C(118,40,17,'#ffe9a8')+C(110,36,15,'#2a4a8a')+weave(160,160))
I('mantel',120,120,R(0,0,120,120,'#f6f2ea')+''.join(R(i*15,0,7.5,120,'#c9302a',0,"opacity='.55'")+R(0,i*15,120,7.5,'#c9302a',0,"opacity='.55'") for i in range(8))+weave(120,120)); I('altar',200,80,R(0,0,200,80,'#f6f3ea')+R(0,60,200,3,'#c9a24a')+R(0,72,200,2,'#c9a24a')+GR(R(-3,-24,6,48,'#c9a24a')+R(-14,-12,28,6,'#c9a24a')+C(0,0,26,'none',"stroke='#c9a24a' stroke-width='2'"),'translate(100,32)')+''.join(P(f'M{x},80 q5,-12 10,0','none',"stroke='#d8cfb8' stroke-width='1.6'") for x in range(0,200,10))+weave(200,80))
def shirt(k,c,art): I(k,90,90,R(0,0,90,90,c)+art+weave(90,90,.04))
shirt('t_ola','#f2f0ea',WAVE(12,40,66,6,2,'#1c7f8a',5)+WAVE(12,54,66,6,2,'#e2572a',5)); shirt('t_llama','#2f5a4a',GR(LLAMA(0,0,52,'#f2e2b8'),'translate(45,46)')); shirt('t_lima','#22262c',T('LIMA',45,48,30,'#f2a900','Anton',400)+T('gris pero nuestra',45,62,9.5,'#e8e4da','Pacifico',400)); shirt('t_gato','#e8d9c0',CAT(45,44,48,'#3a3430')); shirt('t_sol','#c9542a',SUN(45,45,50,'#ffe0a0')); shirt('t_peli','#dfe8ea',PELICAN(45,45,54,'#1f3f5a','#f2a900'))
I('denim_pat',40,40,R(0,0,40,40,'#6a4a2a')+T('T&F',20,26,16,'#e8d2a8','Rye',400),rough=.6)
I('flag',150,100,R(0,0,50,100,'#c8102a')+R(50,0,50,100,'#f6f4ee')+R(100,0,50,100,'#c8102a')+weave(150,100,.05)); I('flag_m',150,100,R(0,0,150,100,'#f4f2ea')+R(0,0,150,30,'#1f7a4a')+R(0,70,150,30,'#f2a900')+GR(PELICAN(0,0,40,'#1f7a4a','#f2a900'),'translate(75,50)')+weave(150,100,.05))
I('sock',160,60,''.join(R(i*32,0,32,60,'#e8581a' if i%2==0 else '#f4f2ea') for i in range(5))+weave(160,60,.05)); I('kilim',60,200,''.join(ANDEAN(0,i*25,60,25,cs,3,i) for i,cs in enumerate((['#a3202a','#f2b01a','#1c6a5a','#f0e6cc'],['#f0e6cc','#1c3f7a','#a3202a','#f2b01a'])*4))+weave(60,200))
