"""Pictures of the outdoor photo exhibition (Parque Kennedy): CC0 photographs (fotos.py) and a still life of our own food renders."""
from artkit import *
from PIL import Image
A='a_expo'; GN='#168a3c'; W,H,PH=506,406,351
def cap(t,s): return R(0,PH,W,H-PH,'#f4f3ef')+T(t,14,PH+25,19,'#1a1a1a','Barlow',700,'start')+T(s,14,PH+43,13,'#555','Barlow',600,'start')+C(W-32,PH+27,17,GN)+PELICAN(W-32,PH+27,24,'#fff','#f2a900')
def photo(n): return IM(n,0,0,W,PH)
def fruit(n,cx,base,h):
    a=Image.open(f'{SRC}/pics/{n}.png').split()[-1].getbbox(); s=h/(a[3]-a[1]); w=480*s; hw=(a[2]-a[0])*s/2
    d,u=RG([(0,'rgba(8,4,2,.85)'),(.6,'rgba(8,4,2,.45)'),(1,'rgba(8,4,2,0)')],r=.5); return d+EL(cx+hw*.12,base-3,hw*1.25,hw*.24,u),IM(n,round(cx-(a[0]+a[2])/2*s,1),round(base-a[3]*s,1),round(w,1),round(w,1))
def I(k,s): item(A,k,W,H,s,rough=.38)
I('orilla',photo('foto_orilla')+cap('Amanecer en la orilla','Serie Litoral · N.° 3'))
I('acantilado',photo('foto_acantilado')+cap('El acantilado y el mar','Serie Litoral · N.° 7'))
bg,bu=RG([(0,'#4d7660'),(.55,'#27473a'),(1,'#0e1c17')],.42,.38,.75)
Q=[fruit(*a) for a in(('avocado',150,262,150),('onion',362,268,150),('camote',250,276,150),('lime',204,300,66),('lime',414,302,58),('ginger',80,292,80),('lemon',306,316,76))]
I('mercado',bg+R(0,0,W,PH,bu)+IM('mesa',0,PH-125,W,125)+''.join(a+b for a,b in Q)+cap('Bodegón del mercado','Serie Mercado · N.° 1'))
I('titulo',R(0,0,W,H,'#f4f3ef')+R(0,0,W,16,GN)+T('MIRAFLORES',34,96,54,GN,'Archivo Black',400,'start',L=438)+T('EN IMÁGENES',34,150,54,'#1a1a1a','Archivo Black',400,'start',L=438)+T('Muestra fotográfica al aire libre',34,186,22,'#333','Barlow',700,'start')+LINES(34,216,430,6,15,'#777',2,11,.16)+C(60,346,27,GN)+PELICAN(60,346,38,'#fff','#f2a900')+T('Parque Kennedy',100,343,20,'#1a1a1a','Barlow',700,'start')+T('Todos los días · ingreso libre',100,364,15,'#555','Barlow',600,'start'))
