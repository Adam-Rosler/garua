"""Signs, posters, paintings, photographs, panels and stained glass, packed into 2048 px atlases (sets: signs, mall, art, vitral).
Everything is drawn by this script (OFL/Apache fonts, no external imagery, no logos).  Places carry their verified public name in plain
lettering (real_names.py); shops and stalls without a verified name say what they sell.  Only the Grupo Farallón papers (informe, plano_malecon,
corte_acantilado: rooms of the story) are fiction.  Keep the entry sizes: the regions, and so the shipped models, depend on them.  Regions -> public/tex/landmarks/atlas.json  {name:{set,uv:[u0,v0,u1,v1],w,h}} (metres, v down)."""
import os,sys,json,math,zlib,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont,ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); FD=f'{ROOT}/assets_src/landmarks/fonts'; JS=f'{ROOT}/public/tex/landmarks/atlas.json'
SS=2; N=2048; PI=math.pi; REG={}; ORD=[]
hx=lambda h:tuple(int(h[i:i+2],16) for i in(0,2,4)) if isinstance(h,str) else tuple(h)
def F(name,px):
    f=[x for x in os.listdir(FD) if x.lower().startswith(name.lower())]; return ImageFont.truetype(f'{FD}/{sorted(f)[0]}',max(4,int(px)))
def item(set,name,w,h,fn,ppm=160,mask=False): REG[name]=(set,w,h,ppm,fn,mask); ORD.append(name)
class C:
    """canvas in units of the entry height (0..a, 0..1)"""
    def __init__(s,W,H,bg='FFFFFF'): s.W,s.H=W*SS,H*SS; s.im=Image.new('RGB',(s.W,s.H),hx(bg)); s.d=ImageDraw.Draw(s.im); s.a=s.W/s.H
    def p(s,*q): return [(x*s.H,y*s.H) for x,y in q]
    def rect(s,x0,y0,x1,y1,c,r=0,o=None,w=0): (s.d.rounded_rectangle([x0*s.H,y0*s.H,x1*s.H,y1*s.H],r*s.H,fill=hx(c) if c else None,outline=hx(o) if o else None,width=int(w*s.H)) if r else s.d.rectangle([x0*s.H,y0*s.H,x1*s.H,y1*s.H],fill=hx(c) if c else None,outline=hx(o) if o else None,width=int(w*s.H)))
    def poly(s,q,c): s.d.polygon(s.p(*q),fill=hx(c))
    def line(s,q,c,w,j='curve'): s.d.line(s.p(*q),fill=hx(c),width=max(1,int(w*s.H)),joint=j)
    def ell(s,x,y,rx,ry,c,o=None,w=0): s.d.ellipse([(x-rx)*s.H,(y-ry)*s.H,(x+rx)*s.H,(y+ry)*s.H],fill=hx(c) if c else None,outline=hx(o) if o else None,width=int(w*s.H))
    def text(s,x,y,t,font,size,c,anchor='mm',maxw=None,track=0,stroke=0,sc=None):
        f=F(font,size*s.H)
        if track:
            w=sum(f.getlength(ch) for ch in t)+track*s.H*(len(t)-1)
            if maxw and w>maxw*s.H: return s.text(x,y,t,font,size*maxw*s.H/w,c,anchor,None,track*maxw*s.H/w,stroke,sc)
            X=x*s.H-(w/2 if anchor[0]=='m' else w if anchor[0]=='r' else 0)
            for ch in t: s.d.text((X,y*s.H),ch,font=f,fill=hx(c),anchor='l'+anchor[1]); X+=f.getlength(ch)+track*s.H
            return
        w=f.getlength(t)
        if maxw and w>maxw*s.H: f=F(font,size*s.H*maxw*s.H/w)
        s.d.text((x*s.H,y*s.H),t,font=f,fill=hx(c),anchor=anchor,stroke_width=int(stroke*s.H),stroke_fill=hx(sc) if sc else None)
    def para(s,x,y,t,font,size,c,maxw,lead=1.35):
        f=F(font,size*s.H); L=''; 
        for w in t.replace('|',' | ').split():
            if w=='|': s.d.text((x*s.H,y*s.H),L,font=f,fill=hx(c)); y+=size*lead*1.5; L=''; continue
            if f.getlength((L+' '+w).strip())>maxw*s.H: s.d.text((x*s.H,y*s.H),L,font=f,fill=hx(c)); y+=size*lead; L=w
            else: L=(L+' '+w).strip()
        s.d.text((x*s.H,y*s.H),L,font=f,fill=hx(c)); return y+size*lead
    def arr(s): return np.asarray(s.im).astype(np.float32)/255
    def put(s,a): s.im=Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)); s.d=ImageDraw.Draw(s.im)
    def grad(s,stops,y0=0,y1=1):
        """vertical gradient [(t,hex)...]"""
        t=np.linspace(0,1,s.H); a=np.asarray(s.im).copy(); k=((t>=y0)&(t<=y1)); u=(t[k]-y0)/(y1-y0); c=np.stack([np.interp(u,[q[0] for q in stops],[hx(q[1])[j] for q in stops]) for j in range(3)],1); a[k]=c[:,None]; s.im=Image.fromarray(a.astype(np.uint8)); s.d=ImageDraw.Draw(s.im)
def vn(h,w,cell,seed=0,oct=4):
    rs=np.random.RandomState(seed); r=np.zeros((h,w),np.float32); a=1.; t=0
    for o in range(oct): c=max(2,cell/2**o); g=rs.rand(int(h/c)+3,int(w/c)+3).astype(np.float32); r+=a*cv2.resize(g,(int((g.shape[1])*c)+4,int(g.shape[0]*c)+4),interpolation=cv2.INTER_CUBIC)[:h,:w]; t+=a; a*=.5
    return np.clip(r/t,0,1)
def aged(c,k=.12,seed=1,edge=.12):
    a=c.arr(); h,w=a.shape[:2]; n=vn(h,w,h*.35,seed)[...,None]; f=vn(h,w,h*.03,seed+1,2)[...,None]; y,x=np.mgrid[0:h,0:w]; e=np.minimum(np.minimum(x,w-x),np.minimum(y,h-y))/h; e=np.clip(1-e/edge,0,1)[...,None]*vn(h,w,h*.12,seed+2)[...,None]; a=a*(1-k*n-.05*f); a=a*(1-e*k*1.6)+np.array([.36,.30,.22])*e*k*1.6; c.put(a); return c
def paint(a,seed=0,passes=((26,9,1.),(14,5,1.6),(7,3,2.4)),jit=.05):
    """turn a layout (float rgb) into brush strokes"""
    h,w=a.shape[:2]; k=h/512; rs=np.random.RandomState(seed); g=cv2.GaussianBlur(a.mean(2),(0,0),6*k); gx=cv2.Sobel(g,cv2.CV_32F,1,0); gy=cv2.Sobel(g,cv2.CV_32F,0,1); n=vn(h,w,60*k,seed+3)*PI; out=cv2.GaussianBlur(a,(0,0),8*k).copy(); hgt=np.zeros((h,w),np.float32)
    for L,W_,dens in passes:
        L,W_=L*k,W_*k; src=cv2.GaussianBlur(a,(0,0),max(.6,W_*.35)); m=int(h*w/(L*W_)*dens); X=rs.randint(0,w,m); Y=rs.randint(0,h,m); d=np.abs(src-out).sum(2)
        for x,y in zip(X,Y):
            if W_<8*k and d[y,x]<.035 and rs.rand()<.7: continue
            mg=math.hypot(gx[y,x],gy[y,x]); an=math.atan2(gx[y,x],-gy[y,x]) if mg>.004 else n[y,x]; an+=rs.normal(0,.22); l=L*rs.uniform(.6,1.2)/2; c=np.clip(src[y,x]+rs.normal(0,jit,3)*.4+rs.normal(0,jit)*.6,0,1); p=(int(x-l*math.cos(an)),int(y-l*math.sin(an))); q=(int(x+l*math.cos(an)),int(y+l*math.sin(an))); t=max(1,int(W_*rs.uniform(.7,1.2))); cv2.line(out,p,q,tuple(map(float,c)),t,cv2.LINE_AA)
    f=vn(h,w,3*k,seed+9,2)[...,None]; return np.clip(out*(.93+.14*f),0,1)
# --- signs -------------------------------------------------------------------------------------------------------------------------------------
def shop(text,font,fg,bg,sub=None,size=.56,style='plain',ac=None,sf='BarlowCondensed-Medium',track=0,sc=None,age=.10):
    def f(c):
        a=c.a; c.rect(0,0,a,1,bg)
        if style=='line': c.rect(.06,.08,a-.06,.92,None,o=ac or fg,w=.018)
        if style=='band': c.rect(0,.80,a,1,ac or fg)
        if style=='stripe':
            n=int(a/.25)
            for k in range(0,n,2): c.rect(k*a/n,0,(k+1)*a/n,.16,ac or fg)
        if style=='sun':
            for k in range(24): t=k/24*2*PI; c.poly([(.5,.5),(.5+.46*math.cos(t),.5+.46*math.sin(t)),(.5+.46*math.cos(t+.13),.5+.46*math.sin(t+.13))],ac or fg)
            c.ell(.5,.5,.22,.22,bg); c.ell(.5,.5,.17,.17,ac or fg)
        if style=='dot': c.ell(.5,.5,.34,.34,ac or fg)
        x=a/2 if style not in('sun','dot') else (a+.95)/2; mw=a-.35 if style not in('sun','dot') else a-1.2; y=.5 if not sub else .385; script=font[:4] in('Lobs','Paci','Kaus','Grea'); z=size*(.86 if sub and script else 1); y-=.06 if style=='band' else 0
        c.text(x,y,text,font,z,fg,maxw=mw,track=track,stroke=.02 if sc else 0,sc=sc)
        if sub: c.text(x,(.79 if style=='line' else .835) if style!='band' else .90,sub,sf,.15,fg if style!='band' else bg,maxw=mw,track=.03)
        return aged(c,age,zlib.crc32(text.encode())%997)
    return f
MALL=dict(cachema=('CEVICHERÍA','KaushanScript','FFFFFF','0F5C7A',None,'plain'),chifa=('CHIFA','Bungee','F6C945','8E1B1F',None,'line'),fogon=('POLLERÍA','Lobster','FFF1D0','B4391F','A LA BRASA','plain'),tumi=('BANCO','CinzelDecorative','E8C36A','17324D',None,'plain'),barrilete=('DEPORTES','ArchivoBlack','FFFFFF','1D6FA5',None,'plain'),chuza=('BOLERA','Righteous','FFE9B8','2C2350','BILLAR · FUENTE DE SODA','sun'),retama=('HOGAR','YesevaOne','3C2F14','E9C23C',None,'plain'),farol=('CINE','Limelight','FFE7B0','6A1420','SALAS 1 A 4','line'),escotilla=('TEATRO LA PLAZA','AbrilFatface','F3E6CF','23303F',None,'line'),rocoto=('PICANTERÍA','Bungee','FFE9C9','B02A1E',None,'plain'),palta=('SÁNGUCHES','KaushanScript','F5F2DA','4C6B2F',None,'plain'),orilla=('ROPA DE BAÑO','Righteous','0F5C7A','F4E4C4',None,'plain'))
for k,(t,f,a,b,s_,st) in MALL.items(): item('mall','m_'+k,4.,.72,shop(t,f,a,b,s_,.62 if not s_ else .54,st,ac={'pinguino':'BFE3EE','chuza':'F2A900','chasqui':'F2C230','relojeria':'B99A55'}.get(k)),110)
MALL2=dict(aji=('COCINA CRIOLLA','Lobster','FFF3D6','C4501E',None,'plain'),pulpo=('PARRILLA MARINA','KaushanScript','FFE9DC','1F3F5E',None,'plain'),te=('SALÓN DE TÉ','GreatVibes','35413A','DDE6D5',None,'plain'),pedal=('ALQUILER DE BICICLETAS','FjallaOne','F9F5E6','1D6FA5',None,'band'),flor=('FLORERÍA','Pacifico','FFFFFF','B23A6B',None,'plain'),tablista=('ROPA DE SURF','PermanentMarker','FFFFFF','23767C',None,'plain'),cancha=('PIQUEOS','Lobster','FFE9B0','5A1746',None,'plain'))
for k,(t,f,a,b,s_,st) in MALL2.items(): item('mall2','m_'+k,4.,.72,shop(t,f,a,b,s_,.62 if not s_ else .54,st,ac={'jugo':'F2C230','ficha':'F23A9A','vinilo':'F0B53A','pedal':'F2C230','piecitos':'F7E0A0','nikkei':'F6E9D8'}.get(k)),110)
REAL=dict(oakley='OAKLEY',levis="LEVI'S",popular='POPULAR',tanta='TANTA',desigual='DESIGUAL',starbucks='STARBUCKS',ishop='ISHOP',puma='PUMA',under='UNDER ARMOUR',kuna='KUNA',rkf='RKF',nike='NIKE',trattoria='LA TRATTORIA DI MAMBRINO',converse='CONVERSE',anntarah='ANNTARAH',carati='CARATI',bimba='BIMBA Y LOLA',samsung='SAMSUNG',perurail='PERURAIL',papelaria='LA PAPELARIA',besofrances='BESO FRANCÉS',mangos='MANGOS',bonbonniere='LA BONBONNIERE',salomon='SALOMON',columbia='COLUMBIA',boss='BOSS',isadora='ISADORA',hm='H&M',miniso='MINISO',tgi='TGI FRIDAYS',hush='HUSH PUPPIES',scalpers='SCALPERS')      # tenants on the mall's own floor plan, 28 Dec 2026 (see mall_site.shops_): plain lettering, not their logos
for k,t in REAL.items(): item('mall2','r_'+k,4.,.72,shop(t,'Poppins-Medium','F4F4F1','23272A',None,.50,'plain',track=.03,age=.04),110)
item('mall','m_plaza',4.2,.8,shop('LARCOMAR','BebasNeue','F2A900','0E2B2E',None,.8,track=.06),120)
def directory(c):
    a=c.a; c.rect(0,0,a,1,'0E2B2E'); c.text(a/2,.07,'LARCOMAR','BebasNeue',.075,'F2A900',track=.006); y=.14
    for t,L in(('GALERÍA',['Converse · Nike · Kuna · RKF','La Trattoria di Mambrino','Oakley · Levi\'s · Desigual · Starbucks','iShop · Puma · Under Armour']),('PATIOS',['Popular · Tanta']),('PATIO DEL CINE',['Cine','Teatro La Plaza'])):
        c.rect(.04,y,a-.04,y+.036,'1C4A4E'); c.text(.06,y+.018,t,'BarlowCondensed-SemiBold',.030,'F4EBDC','lm'); y+=.048
        for q in L: c.text(.075,y+.012,q,'BarlowCondensed-Medium',.026,'E6E1D4','lm'); y+=.031
        y+=.018
    c.text(a/2,.955,'Malecón de la Reserva 610','DMSerifText',.026,'8FB6CC'); return aged(c,.05,5)
item('mall','m_directorio',1.0,2.0,directory,170)
def plate_(t,sub,bg,fg,font='BarlowCondensed-SemiBold',size=.42):
    def f(c):
        c.rect(0,0,c.a,1,bg); c.rect(.05,.05,c.a-.05,.95,None,o=fg,w=.022); c.text(c.a/2,.38 if sub else .5,t,font,size,fg,maxw=c.a-.3); 
        if sub: c.text(c.a/2,.76,sub,'BarlowCondensed-Medium',size*.52,fg,maxw=c.a-.3)
        return aged(c,.05,zlib.crc32(t.encode())%97)
    return f
item('mall','sg_anden',2.4,.5,plate_('ANDÉN DE CARGA','ALTURA MÁXIMA 2.90 m','F2A900','17181A'),110)
item('mall','sg_control',1.0,.36,plate_('CONTROL','SOLO PERSONAL','17324D','F4F1EA'),150)
item('mall','sg_perdidos',1.8,.32,plate_('OBJETOS PERDIDOS','LOST & FOUND · pregunte sin pena','F4EBDC','6A1420'),150)
item('mall','sg_confiteria',2.6,.36,plate_('CONFITERÍA',None,'6A1420','FFE7B0','Limelight',.62),130)
for k in range(4): item('mall',f'sg_sala{k+1}',.62,.34,plate_(f'SALA {k+1}',None,'17181A','FFE7B0','Limelight',.52),150)
item('mall','sg_personal',.9,.26,plate_('SOLO PERSONAL',None,'2B2F31','F4F1EA',size=.5),130)
def hills(c,y,amp,col,seed,rough=5):
    rs=np.random.RandomState(seed); x=np.linspace(0,c.a,80); v=y+sum(amp/(k+1)*np.sin(x*(k*2.1+1.3)*rough/c.a+rs.rand()*6) for k in range(4)); c.poly([(0,1)]+list(zip(x,v))+[(c.a,1)],col)
def poster(title,tag,font,fg,scene,seed,credit=''):
    def f(c):
        scene(c); a=paint(c.arr(),seed,((22,8,1.),(10,4,1.6))) if seed%2 else c.arr(); c.put(a); a=c.a; W=title.split('|'); y=.80-.10*(len(W)-1)
        for w in W: c.text(a/2,y,w,font,.135,fg,maxw=a-.08); y+=.105
        c.text(a/2,y-.015,tag,'BarlowCondensed-Medium',.030,fg,maxw=a-.1,track=.004); c.text(a/2,.975,'PRÓXIMAMENTE EN CINES','BarlowCondensed-Medium',.017,fg,maxw=a-.08); return c
    return f
def s_combi(c):
    a=c.a; c.grad([(0,'1B1E4B'),(.45,'C2436A'),(.62,'F2A25C')],0,.62); c.rect(0,.62,a,1,'2A2230'); c.ell(a*.72,.40,.13,.13,'FFE2A0'); hills(c,.58,.03,'3A2A4A',4); c.poly([(a*.42,.62),(a*.58,.62),(a*1.1,1),(-a*.1,1)],'3D3340'); 
    for k in range(5): t=.65+.35*(k/5)**1.6; w=.006+.02*(k/5); c.poly([(a/2-w,t),(a/2+w,t),(a/2+w*1.6,t+.03+.02*k/5),(a/2-w*1.6,t+.03+.02*k/5)],'F2D9A0')
    c.rect(a*.24,.44,a*.76,.64,'E8E0CF',.03); c.rect(a*.27,.46,a*.73,.545,'27364A',.015); c.rect(a*.24,.56,a*.76,.60,'C8322B'); 
    for x in(.31,.69): c.ell(a*x,.60,.022,.022,'FFF3C0'); c.rect(a*(x-.05),.63,a*(x+.05),.665,'151515',.01)
def s_niebla(c):
    a=c.a; c.grad([(0,'8FA3A6'),(.6,'D9DDD6'),(1,'5E6F70')]); 
    for k in range(5): q=.18+.12*k; c.rect(a*(.02+.02*k),q,a*(.20+.03*k),1,['A9B7B8','93A3A5','7C8E91','637679','4A5D61'][k]); c.rect(a*(.80-.03*k),q+.05,a*(1-.02*k),1,['A9B7B8','93A3A5','7C8E91','637679','4A5D61'][k])
    c.poly([(a*.45,.55),(a*.55,.55),(a*.9,1),(a*.1,1)],'3C4B4F'); c.ell(a*.5,.545,.018,.022,'1F2A2D'); c.poly([(a*.46,.565),(a*.54,.565),(a*.57,.70),(a*.43,.70)],'1F2A2D'); c.poly([(a*.36,.49),(a*.64,.49),(a*.5,.44)],'B5292B'); c.line([(a*.5,.45),(a*.5,.6)],'1F2A2D',.005)
def s_gato(c):
    a=c.a; c.rect(0,0,a,1,'F2A900'); c.ell(a/2,.42,.30,.30,'F7D36A'); c.ell(a/2,.52,.15,.17,'4A4F55'); c.ell(a/2,.34,.115,.10,'4A4F55'); c.poly([(a/2-.11,.33),(a/2-.10,.20),(a/2-.02,.27)],'4A4F55'); c.poly([(a/2+.11,.33),(a/2+.10,.20),(a/2+.02,.27)],'4A4F55'); c.ell(a/2,.55,.075,.12,'EDEAE0'); c.ell(a/2,.375,.055,.045,'EDEAE0')
    for s in(-1,1): c.ell(a/2+s*.045,.33,.022,.024,'CFE36B'); c.ell(a/2+s*.045,.33,.006,.021,'111111'); [c.line([(a/2+s*.03,.372+.006*k),(a/2+s*.15,.36+.018*k)],'EDEAE0',.0025) for k in range(3)]
    c.poly([(a/2-.012,.36),(a/2+.012,.36),(a/2,.374)],'C2705F'); c.line([(a/2+.12,.64),(a/2+.24,.60),(a/2+.25,.46),(a/2+.20,.42)],'4A4F55',.035); c.rect(0,.66,a,.68,'7A4A21'); c.rect(0,.68,a,1,'1F4B3A')
def s_marea(c):
    a=c.a; c.grad([(0,'F0D9B5'),(.5,'E8A874'),(.5001,'2C6F80'),(1,'0E2F3C')]); c.ell(a*.5,.5,.16,.16,'F6E7C5'); c.rect(0,.5,a,1,'2C6F80')
    for k in range(14): y=.52+.034*k; c.line([(x,y+.006*math.sin(x*22+k)) for x in np.linspace(a*.5-.02-.028*k,a*.5+.02+.028*k,20)],'F3DDB4' if k<8 else '7FB0B5',.006)
    c.poly([(0,.62),(.10,.60),(.22,.68),(.26,.80),(0,.86)],'3A2A20'); 
def s_medianoche(c):
    a=c.a; c.grad([(0,'071018'),(.7,'123140'),(1,'071018')]); 
    for k in range(9): x=a*(.05+.115*k); h=.18+.22*abs(math.sin(k*2.3)); c.rect(x,.62-h,x+.085,.62,'0C1D28'); [c.rect(x+.012+.024*i,.62-h+.02+.035*j,x+.024+.024*i,.62-h+.036+.035*j,'F2C25A' if (i*7+j*5+k*3)%4==0 else '15303F') for i in range(3) for j in range(int(h/.035)-1)]
    c.rect(0,.62,a,1,'0A161D'); c.ell(a*.76,.14,.055,.055,'E9E3CF'); c.poly([(a*.31,.31),(a*.35,.31),(a*.56,.735),(a*.10,.735)],'8C7A45'); c.ell(a*.33,.735,a*.23,.022,'B99A55'); c.rect(a*.325,.30,a*.335,.735,'05080B'); c.ell(a*.33,.30,.02,.02,'FFF0B8'); c.ell(a*.40,.655,.014,.017,'05080B'); c.poly([(a*.385,.672),(a*.415,.672),(a*.43,.74),(a*.37,.74)],'05080B')
def s_cuy(c):
    a=c.a; c.rect(0,0,a,1,'21124A'); rs=np.random.RandomState(5); [c.ell(*rs.rand(2)*[a,.75],*([.002+.003*rs.rand()]*2),'FFFFFF') for _ in range(140)]; c.ell(a*.8,.16,.10,.10,'E4682B'); c.ell(a*.8,.16,.17,.03,None,'F2A900',.008); c.ell(a*.5,.47,.24,.17,'C98A4B'); c.ell(a*.5,.36,.15,.13,'E9D8BE'); [c.ell(a*.5+s*.12,.27,.04,.05,'8A5A35') for s in(-1,1)]; [c.ell(a*.5+s*.06,.35,.022,.024,'16110E') for s in(-1,1)]; [c.ell(a*.5+s*.066,.343,.006,.006,'FFFFFF') for s in(-1,1)]; c.ell(a*.5,.405,.02,.013,'B5605A'); c.ell(a*.5,.365,.20,.18,None,'BFE3EE',.012); c.rect(a*.30,.60,a*.70,.66,'9A8FB5',.02)
for n,t,g,fo,fg,sc,sd in(('combi','LA ÚLTIMA|COMBI','nadie se baja en la mar','BebasNeue','FFF1CF',s_combi,3),('niebla','NIEBLA EN|LA BAJADA','un caso que nadie quiso ver','AbrilFatface','F3F1EA',s_niebla,5),('gato','El Gato|del Parque','sabe todo. no dice nada.','Lobster','FFF6DD',s_gato,2),('marea','MAREA BAJA','lo que el mar devuelve','Limelight','FBEBCB',s_marea,7),('medianoche','MEDIANOCHE EN|EL MALECÓN','la ciudad no duerme: espera','YesevaOne','F2D583',s_medianoche,4),('cuy','CUY|CÓSMICO','a veinte años luz del cuyero','Bungee','F2A900',s_cuy,6)): item('mall','poster_'+n,1.,1.5,poster(t,g,fo,fg,sc,sd),190)
def cartelera(c):
    a=c.a; c.rect(0,0,a,1,'101416'); 
    for k,(s_,t,h) in enumerate((('SALA 1','La última combi','4:10 · 6:40 · 9:15'),('SALA 2','Niebla en la Bajada','5:00 · 7:30 · 10:00'),('SALA 3','El Gato del Parque','3:30 · 5:20 · 7:10'),('SALA 4','Cuy Cósmico','4:00 · 6:00 · 8:00'))): y=.14+.235*k; c.text(.10,y,s_,'BarlowCondensed-SemiBold',.13,'F2A900','lm'); c.text(.72,y,t,'BarlowCondensed-Medium',.14,'F4EBDC','lm'); c.text(a-.10,y,h,'BarlowCondensed-Medium',.12,'8FB6CC','rm'); c.rect(.08,y+.11,a-.08,y+.115,'2A3438')
    return c
item('mall','cartelera',2.6,.7,cartelera,170)
def menu(title,items,fg='F4EFE2',bg='22282A',font='PermanentMarker'):
    def f(c):
        a=c.a; c.rect(0,0,a,1,bg); c.text(a/2,.10,title,font,.12,'F2A900',maxw=a-.1)
        for k,(t,p) in enumerate(items): y=.24+.72*k/max(1,len(items)); c.text(.07,y,t,font if font!='PermanentMarker' else 'BarlowCondensed-Medium',.072,fg,'lm',maxw=a-.34); c.text(a-.07,y,p,'BarlowCondensed-SemiBold',.072,'F2A900','rm')
        return aged(c,.08,len(title))
    return f
item('mall','menu_cafe',1.2,.8,menu('CAFÉ',[('Pasado de la casa','S/ 8'),('Cortado','S/ 10'),('Lúcuma latte','S/ 15'),('Alfajor','S/ 6'),('Empanada de ají','S/ 11'),('Jugo de maracuyá','S/ 12')]),150)
item('mall','menu_helado',1.2,.8,menu('HELADOS',[('Lúcuma','S/ 9'),('Maracuyá','S/ 9'),('Chirimoya','S/ 10'),('Chicha morada','S/ 9'),('Algarrobina','S/ 10'),('Canela quemada','S/ 10')],bg='1E6480'),150)
def wayf(t,arrow,ic):
    def f(c):
        a=c.a; c.rect(0,0,a,1,'0E2B2E'); s=1 if arrow=='>' else -1; x=a-.5 if s>0 else .5; c.line([(x-.22*s,.5),(x+.2*s,.5)],'F2A900',.09); c.line([(x-.02*s,.26),(x+.22*s,.5),(x-.02*s,.74)],'F2A900',.09); c.text(a/2-.35*s,.5,t,'BarlowCondensed-SemiBold',.5,'F4EBDC',maxw=a-1.3); return c
    return f
for k,(t,a_) in enumerate((('CINE · BOLERA','>'),('PLAZA CENTRO','<'),('MIRADOR','>'),('PARQUEO','<'),('BAÑOS','>'))): item('mall',f'way_{k}',1.6,.26,wayf(t,a_,0),150)
# --- city signs ---------------------------------------------------------------------------------------------------------------------------------
STALLS=dict(pocha=('FRUTAS','Lobster','FFFFFF','C8322B'),novillo=('CARNICERÍA','AbrilFatface','FFFFFF','8E1B1F'),caballa=('PESCADERÍA','KaushanScript','FFFFFF','1D6FA5'),jacinto=('AVES','Lobster','7A1F24','F6D34A'),rosita=('JUGOS','Pacifico','FFFFFF','E0572B'),lucho=('ABARROTES','BebasNeue','F6D34A','1F4B3A'),comadre=('HIERBAS','KaushanScript','F3EFE3','3F6B4F'),puestito=('BAZAR','PermanentMarker','2A1C14','F2C25A'),andahua=('QUESOS','YesevaOne','4A2E12','F3E2B0'),maruja=('FLORES','GreatVibes','8C2F52','F6E1E6'),batan=('ESPECIAS','Righteous','FFF1CF','A2561F'),chacrita=('VERDURAS','Lobster','FFFFFF','2F7D3B'),nelly=('MENÚ DEL DÍA','PermanentMarker','FFFFFF','B4391F'),ande=('PAPAS','BebasNeue','F4E6C8','6B4423'),yolita=('TORTAS','Pacifico','B9596A','FBEFF1'),perol=('MENAJE','FjallaOne','FFFFFF','55565A'))
for k,(t,f,a,b) in STALLS.items(): item('signs','s_'+k,2.6,.46,shop(t,f,a,b,None,.66,'plain',age=.22),110)
item('signs','mercado',6.,.8,shop('MERCADO N.° 1 · SURQUILLO','FjallaOne','F4EFE2','1F4B3A',None,.78,track=.05,age=.18),85)
item('signs','estacion',4.,.5,shop('ESTACIÓN BENAVIDES','BarlowCondensed-SemiBold','FFFFFF','1D4E89',None,.78,track=.02,age=.08),110)
def ruta(c):
    a=c.a; c.rect(0,0,a,1,'F4F2EA'); c.rect(0,0,a,.16,'1D4E89'); c.text(.08,.08,'METROPOLITANO · VÍA EXPRESA','BarlowCondensed-SemiBold',.09,'FFFFFF','lm'); c.line([(.25,.58),(a-.25,.58)],'F2A900',.05); S='Naranjal|Central|Estadio Nacional|Canadá|Javier Prado|Domingo Orué|Angamos|Ricardo Palma|Benavides|28 de Julio|Plaza de Flores|Balta|Matellini'.split('|')
    for k,t in enumerate(S):
        x=.25+(a-.5)*k/(len(S)-1); on=t=='Benavides'; c.ell(x,.58,.035 if not on else .055,.035 if not on else .055,'FFFFFF' if not on else 'C8322B','1D4E89',.012); im=Image.new('L',(int(.55*c.H),int(.09*c.H)),0); ImageDraw.Draw(im).text((0,0),t,font=F('BarlowCondensed-SemiBold' if on else 'BarlowCondensed-Medium',.058*c.H),fill=255); im=im.rotate(38,expand=True); c.im.paste(Image.new('RGB',im.size,hx('1F2A33')),(int((x-.02)*c.H),int(.52*c.H)-im.size[1]),im)
    c.d=ImageDraw.Draw(c.im); c.text(a/2,.78,'Esquema con estaciones seleccionadas','BarlowCondensed-Medium',.055,'1F2A33',maxw=a-.2); c.text(a/2,.90,'Espere detrás de la franja amarilla. Deje salir antes de entrar.','BarlowCondensed-Medium',.05,'55565A'); return aged(c,.08,3)
item('signs','ruta',2.4,.8,ruta,190)
def parap(c):
    a=c.a; c.grad([(0,'2F7FB3'),(1,'A8D3E6')]); c.poly([(.10,.42),(.34,.20),(.62,.17),(.90,.28),(1.05,.44),(.88,.38),(.62,.30),(.34,.32)],'F2A900'); [c.line([(x,y),(.60,.78)],'F4F2EA',.006) for x,y in((.16,.38),(.34,.30),(.62,.29),(.88,.37),(1.02,.43))]; c.ell(.60,.80,.035,.035,'17324D'); c.poly([(.55,.83),(.65,.83),(.70,.95),(.50,.95)],'17324D'); c.text((a+1.1)/2,.42,'PARAPENTE','BebasNeue',.52,'FFFFFF',maxw=a-1.35); c.text((a+1.1)/2,.80,'vuelos biplaza · Malecón Cisneros','BarlowCondensed-SemiBold',.18,'17324D',maxw=a-1.35); return aged(c,.10,8)
item('signs','parapuerto',3.2,.8,parap,130)
def viento(c):
    a=c.a; c.rect(0,0,a,1,'F4F2EA'); c.text(a/2,.10,'REGLAS DE DESPEGUE','BarlowCondensed-SemiBold',.09,'17324D',maxw=a-.08); y=.20
    for k,t in enumerate(('Espera la señal del director de vuelo.','No cruces la franja roja.','Casco y arnés revisados dos veces.','Con viento norte no se vuela.','Con garúa cerrada, tampoco.','Los gatos tienen prioridad.')): c.ell(.09,y+.02,.024,.024,'C8322B'); c.text(.09,y+.02,str(k+1),'BarlowCondensed-SemiBold',.035,'FFFFFF'); c.text(.14,y+.02,t,'BarlowCondensed-Medium',.052,'1F2A33','lm',maxw=a-.2); y+=.085
    c.text(.06,.78,'VIENTO','BarlowCondensed-SemiBold',.05,'17324D','lm'); [c.rect(.06+.14*k,.83,.19+.14*k,.93,q) for k,q in enumerate(('A9C9B4','7FB069','F2C230','E0572B','8E1B1F'))]; c.poly([(.30,.82),(.34,.82),(.32,.85)],'1F2A33'); return aged(c,.12,4)
item('signs','reglas_vuelo',.9,1.2,viento,190)
def tarifa(c): return menu('VUELOS BIPLAZA',[('Vuelo corto · 10 min','S/ 180'),('Vuelo largo · 20 min','S/ 260'),('Video a bordo','S/ 60'),('Foto en tierra','gratis')],bg='17324D')(c)
item('signs','tarifa_vuelo',.9,.7,tarifa,170)
for k,(t,f,a,b,s_) in dict(lucuma=('GASEOSAS','Pacifico','FFFFFF','E08A1E',None),garza=('CERVEZA','Limelight','F3E6CF','14532D',None),petrosur=('COMBUSTIBLES','ArchivoBlack','FFFFFF','C8322B',None),radio=('RADIO','Righteous','F2A900','0E2B2E',None),andamio=('CONSTRUCCIÓN','FjallaOne','1F2A33','F2C230',None),chasqui=('SUPERMERCADO','Bungee','FFFFFF','C8322B',None),jaloo=('ENVÍOS','Poppins-SemiBold','FFFFFF','3B2A7A',None),vuela=('VIAJES','Righteous','17181A','7ED0C0',None)).items(): item('signs','valla_'+k,5.,.9,shop(t,f,a,b,s_,.60 if s_ else .72,'plain',age=.20),75)
item('signs','estadio',7.,.9,shop('COMPLEJO DEPORTIVO NIÑO HÉROE MANUEL BONILLA','FjallaOne','F4EFE2','1F3658',None,.72,track=.03,age=.18),75)
def marcador(c):
    a=c.a; c.rect(0,0,a,1,'0C0F10'); c.text(a*.25,.17,'LOCAL','BarlowCondensed-SemiBold',.16,'F4F2EA'); c.text(a*.75,.17,'VISITA','BarlowCondensed-SemiBold',.16,'F4F2EA'); c.text(a*.25,.58,'2','BebasNeue',.62,'F2A900'); c.text(a*.75,.58,'1','BebasNeue',.62,'F2A900'); c.text(a*.5,.45,"67'",'BebasNeue',.30,'C8322B'); c.text(a*.5,.80,'2° TIEMPO','BarlowCondensed-Medium',.12,'F4F2EA'); return c
item('signs','marcador',3.6,1.6,marcador,90)
item('signs','trastienda',4.,.8,shop('La Rosa Náutica','DMSerifDisplay','F1E7D2','20343B','RESTAURANTE',.52,'line'),130)
item('signs','club',3.6,.7,shop('PLAYA MAKAHA','Righteous','FFFFFF','1D6FA5',None,.62,age=.25),110); item('signs','surf',3.,.7,shop('ESCUELA DE SURF','PermanentMarker','F2A900','20272B',None,.6,age=.3),120); item('signs','olazurda',3.,.6,shop('CEVICHERÍA','Lobster','FFFFFF','C8452E',None,.58,age=.3),120)
item('signs','alquiler',1.2,.8,menu('ALQUILER',[('Tabla · 1 hora','S/ 25'),('Wetsuit','S/ 15'),('Clase 1 a 1','S/ 90'),('Bodyboard','S/ 18')],bg='1F4B4A'),150)
item('signs','huaca',3.2,.8,shop('HUACA PUCLLANA','CinzelDecorative','E9DCC0','4A3524','SITIO ARQUEOLÓGICO · MUSEO DE SITIO',.50,'plain',age=.12),130)
item('signs','reducto',3.,.8,shop('PARQUE REDUCTO N.° 2','DMSerifDisplay','F1E7D2','2F4A35','MIRAFLORES',.52,'line',age=.15),130)
item('signs','anden',2.4,.5,shop('MIRAFLORES · 1ª CLASE','DMSerifText','F1E7D2','243B52',None,.56,'line',age=.35),130)
item('signs','casa_museo',2.0,.6,shop('CASA MUSEO','DMSerifDisplay','E8D3A0','2B1E16','RICARDO PALMA',.48,'line',age=.10),170)
item('signs','municipalidad',5.,.5,shop('MUNICIPALIDAD DE MIRAFLORES','CinzelDecorative','4A3A22','D8C39C',None,.62,age=.12),100)
item('signs','farallon',3.,.8,shop('OFICINAS','BebasNeue','F4F2EA','0E2B2E','AV. JOSÉ LARCO',.62,'plain',track=.03,age=.0),150)
def logo_f(c): a=c.a; c.rect(0,0,a,1,'0E2B2E'); c.rect(.10,.10,a-.10,.90,None,o='1C4A4E',w=.02); return c      # plain plate: the office tower shows no company
item('signs','logo_farallon',.8,.8,logo_f,170)
def stencil(t,fg='E9E4D2',bg='7A766C',sz=.7):
    def f(c):
        a=c.a; c.rect(0,0,a,1,bg); c.text(a/2,.5,t,'SairaStencilOne',sz,fg,maxw=a-.15); x=c.arr(); h,w=x.shape[:2]; n=vn(h,w,h*.10,len(t),4)[...,None]; m=np.clip((n-.27)*5,.15,1); b=np.array(hx(bg))/255; c.put(x*m+b*(1-m)); return aged(c,.20,len(t))
    return f
for k,t in dict(galeria='GALERÍA 3',peligro='PELIGRO',nopasar='NO PASAR',gf07='GF-07',gf05='GF-05',salida='SALIDA >',polvorin='CARGA · NO FUMAR').items(): item('signs','st_'+k,1.6,.42,stencil(t,'E9E4D2' if k not in('peligro','polvorin') else 'D9412B'),110)
def warn(c):
    a=c.a; c.rect(0,0,a,1,'F2C230'); c.rect(.03,.03,a-.03,.97,None,o='17181A',w=.02); c.poly([(a/2,.10),(a/2+.27,.55),(a/2-.27,.55)],'17181A'); c.text(a/2,.42,'!','ArchivoBlack',.30,'F2C230'); c.text(a/2,.68,'PELIGRO','ArchivoBlack',.12,'17181A',maxw=a-.12); c.text(a/2,.80,'TERRENO INESTABLE','BarlowCondensed-SemiBold',.075,'17181A',maxw=a-.12); c.text(a/2,.90,'No se acerque al borde','BarlowCondensed-Medium',.055,'17181A',maxw=a-.12); return aged(c,.25,9)
item('signs','aviso_derrumbe',.7,.9,warn,190)
def informe(c):
    a=c.a; c.rect(0,0,a,1,'EFEADD'); c.text(.07,.07,'GRUPO FARALLÓN','BebasNeue',.05,'0E2B2E','lm'); c.text(a-.07,.07,'CONFIDENCIAL','ArchivoBlack',.03,'B5292B','rm'); c.rect(.07,.10,a-.07,.103,'0E2B2E'); c.para(.07,.13,'ASUNTO: Galerías GF-01 a GF-07. Avance de saturación del talud. | Las filtraciones inducidas en GF-05 y GF-07 reducen la cohesión del conglomerado en el tramo central del malecón. Se estima falla progresiva con la próxima humedad alta. | Se recomienda presentar el derrumbe como evento natural y activar de inmediato la Fase 3. | R. Balarezo — visto bueno','SpecialElite',.032,'22282A',a-.14); c.line([(.45,.86),(.50,.82),(.52,.88),(.58,.83),(.60,.87),(.68,.84)],'1D2E6B',.006); return aged(c,.10,6)
item('signs','informe',.21,.297,informe,900)
def info(title,en,body,fig,seed):
    def f(c):
        a=c.a; c.rect(0,0,a,1,'2B2622'); c.rect(0,0,a,.012,'C98A4B'); c.text(.05,.09,title,'DMSerifDisplay',.085,'F1E7D2','lm',maxw=a*.52); c.text(.05,.155,en,'BarlowCondensed-Medium',.036,'C98A4B','lm'); c.para(.05,.21,body,'Poppins-Medium',.030,'E4DBC8',a*.47); x0=a*.55; c.rect(x0,.07,a-.05,.93,'EADFC8'); fig(c,x0,.07,a-.05,.93); return aged(c,.08,seed)
    return f
def fg_pir(c,x0,y0,x1,y1):
    w=x1-x0; b=y1-.16
    for k in range(7): c.poly([(x0+w*(.06+.055*k),b-.075*k),(x1-w*(.05+.03*k),b-.075*k),(x1-w*(.055+.03*k),b-.075*(k+1)),(x0+w*(.075+.055*k),b-.075*(k+1))],('B98A55','C79A63')[k%2])
    c.line([(x0+.03,b),(x1-.03,b)],'5B3A29',.006); c.text((x0+x1)/2,y1-.10,'22 m · siete plataformas','BarlowCondensed-SemiBold',.040,'5B3A29'); c.text((x0+x1)/2,y1-.05,'22 m · seven platforms','BarlowCondensed-Medium',.030,'8A6A4A')
def fg_lib(c,x0,y0,x1,y1):
    rs=np.random.RandomState(2); y=y0+.05
    while y<y1-.20:
        x=x0+.04; h=.095
        while x<x1-.06: w=rs.uniform(.026,.040); c.rect(x,y,x+w,y+h,('B98A55','C79A63','A87A48')[rs.randint(3)],.006); x+=w+.009
        y+=h+.024
    c.text((x0+x1)/2,y1-.10,'adobitos en «librero»','BarlowCondensed-SemiBold',.040,'5B3A29'); c.text((x0+x1)/2,y1-.05,'«bookshelf» bricks move with the quake','BarlowCondensed-Medium',.028,'8A6A4A',maxw=x1-x0-.04)
def fg_plan(c,x0,y0,x1,y1):
    w,h=x1-x0,y1-y0; c.poly([(x0+w*.12,y0+h*.12),(x0+w*.40,y0+h*.08),(x0+w*.46,y0+h*.74),(x0+w*.16,y0+h*.78)],'B98A55'); [c.poly([(x0+w*(.14+.02*k),y0+h*(.15+.05*k)),(x0+w*(.38-.01*k),y0+h*(.12+.05*k)),(x0+w*(.43-.02*k),y0+h*(.70-.05*k)),(x0+w*(.18+.02*k),y0+h*(.74-.05*k))],('C79A63','D6AE79')[k%2]) for k in range(4)]; [c.rect(x0+w*(.54+.12*i),y0+h*(.12+.16*j),x0+w*(.64+.12*i),y0+h*(.25+.16*j),None,o='8A5A35',w=.007) for i in range(3) for j in range(4)]; c.line([(x0+w*.85,y1-.12),(x0+w*.60,y1-.16),(x0+w*.50,y0+h*.45),(x0+w*.48,y0+h*.06)],'B5292B',.010); c.ell(x0+w*.85,y1-.12,.022,.022,'B5292B'); c.text((x0+x1)/2,y1-.045,'usted está aquí · you are here','BarlowCondensed-SemiBold',.034,'B5292B')
def fg_cer(c,x0,y0,x1,y1):
    m=(x0+x1)/2; c.ell(m,y0+.36,.20,.22,'B5654A'); c.rect(m-.07,y0+.08,m+.07,y0+.20,'B5654A'); [c.line([(m-.19+.38*t,y0+.33+.035*k+.022*math.sin(t*26+k)) for t in np.linspace(0,1,40)],('F1E7D2','2B2622')[k%2],.012) for k in range(4)]; c.text(m,y1-.10,'el mar como dibujo','BarlowCondensed-SemiBold',.040,'5B3A29'); c.text(m,y1-.05,'the sea as a pattern','BarlowCondensed-Medium',.030,'8A6A4A')
item('signs','info_huaca_1',1.1,.75,info('La gran pirámide','The great pyramid','Entre los años 200 y 700 la gente del valle levantó este centro con millones de adobes pequeños hechos a mano. Se rellenaba un patio, se sellaba y se construía encima: cada piso es una generación.|Built by hand between AD 200 and 700. Each level buries the one before it.',fg_pir,1),300)
item('signs','info_huaca_2',1.1,.75,info('Muros que se mecen','Walls that sway','Los adobitos se colocaban de pie, como libros en un estante, dejando aire entre ellos. En un sismo el muro se acomoda y vuelve a su sitio.|Bricks stand like books on a shelf; the gaps let the wall flex in an earthquake.',fg_lib,2),300)
item('signs','info_huaca_3',1.1,.75,info('Plazas y recintos','Plazas and rooms','Al este de la pirámide había patios con rampas, depósitos y cocinas. Aquí se juntaban a comer, medir y pactar.|East of the pyramid: ramps, stores and kitchens where people ate, measured and made agreements.',fg_plan,3),300)
item('signs','info_huaca_4',1.1,.75,info('Gente de mar','People of the sea','El tiburón, la ola y la red aparecen en sus vasijas y telas. El océano queda a veinte minutos a pie.|Shark, wave and net appear on their pots and cloth. The ocean is a twenty-minute walk away.',fg_cer,4),300)
item('signs','info_tren',1.1,.75,info('El tren al mar','The train to the sea','Desde 1858 un tren unía Lima con los balnearios. Aquí paraba a tomar agua; la gente bajaba con sombrero y toalla.|From 1858 a railway carried bathers from Lima to the coast.',fg_cer,5) if False else info('El tren al mar','The train to the sea','Desde 1858 un tren unía Lima con los balnearios. La línea pasaba por Miraflores y llegaba a Chorrillos.|From 1858 a railway linked Lima with the seaside towns, through Miraflores to Chorrillos.',lambda c,x0,y0,x1,y1:(c.rect(x0+.05,y0+.30,x0+.40,y0+.48,'2F4A35',.02),c.rect(x0+.30,y0+.18,x0+.46,y0+.48,'2F4A35'),c.rect(x0+.10,y0+.18,x0+.14,y0+.30,'2B2622'),[c.ell(x0+.12+.13*k,y0+.52,.055,.055,'2B2622') for k in range(3)],c.line([(x0+.02,y0+.585),(x1-.02,y0+.585)],'8A5A35',.012),c.text((x0+x1)/2,y1-.08,'locomotora de vapor','BarlowCondensed-SemiBold',.040,'5B3A29',maxw=x1-x0-.05)),6),300)
item('signs','info_gatos',.9,.6,info('Gatos del parque','Park cats','Están esterilizados y bien comidos. No los asustes; si uno te elige, quédate quieto.|They are cared for. If one chooses you, sit still.',lambda c,x0,y0,x1,y1:s_catmini(c,x0,y0,x1,y1),7),300)
def s_catmini(c,x0,y0,x1,y1): m=(x0+x1)/2; c.ell(m,y0+.52,.13,.16,'4A4F55'); c.ell(m,y0+.32,.10,.09,'4A4F55'); c.poly([(m-.095,y0+.30),(m-.085,y0+.17),(m-.02,y0+.25)],'4A4F55'); c.poly([(m+.095,y0+.30),(m+.085,y0+.17),(m+.02,y0+.25)],'4A4F55'); c.ell(m,y0+.56,.07,.11,'EDEAE0'); [c.ell(m+s*.04,y0+.31,.018,.02,'CFE36B') for s in(-1,1)]; c.text(m,y1-.07,'gato del parque','DMSerifText',.05,'5B3A29')
def verse(t,pal,seed):
    """broken-tile mosaic lettering (original verses)"""
    def f(c):
        W,H=c.W//SS,c.H//SS; from scipy.spatial import cKDTree; rs=np.random.RandomState(seed); m=Image.new('L',(W,H),0); d=ImageDraw.Draw(m); fo=F('ArchivoBlack',H*.52); w=fo.getlength(t); fo=F('ArchivoBlack',H*.52*min(1,(W-H*.5)/w)); d.text((W/2,H*.5),t,font=fo,fill=255,anchor='mm'); M=np.asarray(m)>127
        s=H*.062; gx,gy=np.meshgrid(np.arange(-1,W/s+2),np.arange(-1,H/s+2)); P=(np.stack([gx,gy],2).reshape(-1,2)+rs.uniform(-.34,.34,(gx.size,2))+.5)*s; dm=cv2.distanceTransform(M.astype(np.uint8),cv2.DIST_L2,3); do=cv2.distanceTransform((~M).astype(np.uint8),cv2.DIST_L2,3)
        Y,X=np.mgrid[0:H,0:W]; q=np.column_stack([X.ravel(),Y.ravel()]); dd,ii=cKDTree(P).query(q,k=2); e=(dd[:,1]-dd[:,0]).reshape(H,W); ids=ii[:,0].reshape(H,W); inside=M
        cp=np.array([hx(x) for x in pal],float)/255; k=((P[:,1]/H*3+.35*np.sin(P[:,0]/H*2.2)+rs.uniform(-.12,.12,len(P)))%1*(len(cp)-1)).astype(int); col=cp[1+k%(len(cp)-1)]*rs.uniform(.82,1.12,(len(P),1)); lt=cp[0]*rs.uniform(.90,1.04,(len(P),1)); a=np.where(inside[...,None],lt[ids],col[ids]); g=np.clip((np.minimum(e,np.where(inside,dm,do)*1.6)-1.0)/1.2,0,1)[...,None]; a=a*g+np.array([.42,.40,.37])*(1-g); im=Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).resize((c.W,c.H),Image.LANCZOS); c.im=im; c.d=ImageDraw.Draw(im); return aged(c,.10,seed)
    return f
VERSES=('LA NEBLINA SE SIENTA A MIRAR EL MAR','QUÉDATE HASTA QUE BAJE EL SOL','TODO LO QUE EL MAR SE LLEVA VUELVE EN ESPUMA','AQUÍ NOS DIMOS LA MANO')
for k,(t,p) in enumerate(zip(VERSES,(('F2EBDA','0E4C6B','1C7A94','56B0B5'),('F2EBDA','B5292B','E4682B','F2A900'),('F2EBDA','123B52','2F6F62','56B0B5'),('F2EBDA','8C2F39','C8462B','DB7A35')))): item('signs',f'verso_{k}',5.2,.42,verse(t,p,k+11),170)
# --- art ----------------------------------------------------------------------------------------------------------------------------------------
def art(fn,seed,**k):
    def f(c): fn(c); c.put(cv2.GaussianBlur(c.arr(),(0,0),2.2)); c.put(paint(c.arr(),seed,**k)); return c
    return f
def a_neblina(c):
    a=c.a; c.grad([(0,'9FAFB0'),(.45,'D8D6C8'),(.62,'9DB0AE'),(1,'45605F')]); c.ell(a*.62,.32,.06,.06,'F4E6C4')
    for k,q in enumerate(('A9B2A6','8E958A','746F5F','55503F')): c.poly([(a,.30+.08*k),(a*(.75-.12*k),.36+.08*k),(a*(.60-.12*k),.50+.09*k),(a*(.52-.12*k),.72+.07*k),(a,.80+.07*k)],q)
    for k in range(6): c.line([(x,.70+.045*k+.008*math.sin(x*14+k)) for x in np.linspace(0,a*(.55-.04*k),20)],'D5DDD6',.006)
def a_bajada(c):
    a=c.a; c.grad([(0,'B9C7C4'),(1,'6E6A55')]); c.poly([(0,.25),(a*.30,.42),(a*.42,1),(0,1)],'5E6B45'); c.poly([(a,.20),(a*.68,.40),(a*.60,1),(a,1)],'4C5A3C'); c.poly([(a*.42,.55),(a*.60,.55),(a*.78,1),(a*.25,1)],'A8A296'); t=np.linspace(0,PI,24); c.line([(a*.50+.36*math.cos(x),.44-.25*math.sin(x)) for x in t],'D9D2C0',.03); c.rect(0,.155,a,.20,'D9D2C0'); [c.line([(a*.5+.36*math.cos(x),.44-.25*math.sin(x)),(a*.5+.36*math.cos(x),.18)],'C6BDA8',.012) for x in np.linspace(.5,PI-.5,8)]; [c.ell(a*x,y,.07,.09,q) for x,y,q in((.12,.50,'3F5233'),(.22,.66,'4C6238'),(.86,.48,'3F5233'),(.78,.64,'566B3E'))]; c.ell(a*.52,.70,.012,.016,'B5292B'); c.rect(a*.52-.012,.715,a*.52+.012,.77,'22282A')
def a_bodegon(c):
    a=c.a; c.rect(0,0,a,1,'3A2A22'); c.rect(0,.66,a,1,'8A5A35'); c.poly([(a*.1,.66),(a*.7,.66),(a*.8,.92),(a*.05,.92)],'D8CDB8'); c.ell(a*.30,.46,.13,.19,'2C6E73'); c.rect(a*.30-.05,.18,a*.30+.05,.32,'2C6E73'); c.ell(a*.27,.40,.03,.10,'7FB0B5'); [c.ell(a*x,y,.065,.055,q) for x,y,q in((.55,.68,'E8C23C'),(.66,.72,'D9A92A'),(.60,.62,'F0D35A'))]; c.poly([(a*.42,.84),(a*.62,.78),(a*.80,.82),(a*.88,.76),(a*.88,.88),(a*.80,.84),(a*.62,.90)],'9FB0B2'); c.ell(a*.47,.835,.01,.01,'111111'); c.ell(a*.82,.62,.05,.05,'A33A2C')
def a_mar(c):
    a=c.a; c.grad([(0,'E7B98A'),(.42,'F0D9B5'),(.43,'3B7F8C'),(1,'123B47')]); 
    for k in range(9): y=.46+.055*k; c.poly([(x,y+.02*math.sin(x*(7-.4*k)+k*2)) for x in np.linspace(0,a,30)]+[(x,y+.022+.02*math.sin(x*(7-.4*k)+k*2+.5)) for x in np.linspace(a,0,30)],('CFE0DA','6FA6A8','2C6470')[k%3])
    for x,y,s in((.30,.20,.10),(.42,.27,.07),(.55,.17,.12),(.70,.24,.08)): c.line([(a*x-s,y-.02),(a*x-s*.45,y-.045),(a*x,y),(a*x+s*.45,y-.045),(a*x+s,y-.02)],'4A3F38',.012)
def portrait(bgc,coat,collar,hair,skin,style,seed):
    def f(c):
        a=c.a; m=a/2; c.rect(0,0,a,1,bgc); x=c.arr(); h,w=x.shape[:2]; y_,x_=np.mgrid[0:h,0:w]/h; v=np.exp(-(((x_-m-.08)/.40)**2+((y_-.40)/.42)**2))[...,None]; c.put(x*(.55+.9*v)); S=np.array(hx(skin)); dk=lambda q,k:tuple(int(max(0,min(255,u*k))) for u in (hx(q) if isinstance(q,str) else q))
        c.poly([(m-.10,.60),(m-.34,.72),(m-.42,1.02),(m+.42,1.02),(m+.34,.72),(m+.10,.60)],coat); c.poly([(m-.34,.72),(m-.42,1.02),(m-.12,1.02),(m-.10,.66)],dk(coat,.65)); c.poly([(m-.075,.50),(m+.075,.50),(m+.09,.66),(m,.72),(m-.09,.66)],dk(skin,.72))
        if collar: c.poly([(m-.10,.60),(m,.73),(m+.10,.60),(m+.13,.66),(m,.80),(m-.13,.66)],collar)
        if style in('w','w2'): c.ell(m,.33,.165,.20,hair); c.ell(m,.17,.085,.065,hair)
        c.ell(m,.38,.115,.155,skin); c.ell(m-.045,.40,.075,.13,dk(skin,.80)); c.ell(m+.02,.38,.085,.14,skin); c.ell(m+.045,.42,.03,.025,dk(skin,1.08))
        if style in('w','w2'): c.poly([(m-.125,.38),(m-.10,.255),(m,.215),(m+.10,.255),(m+.125,.38),(m+.09,.29),(m,.262),(m-.09,.29)],hair)
        else: c.poly([(m-.125,.36),(m-.115,.25),(m-.03,.205),(m+.08,.215),(m+.125,.30),(m+.12,.36),(m+.095,.295),(m,.268),(m-.09,.295)],hair)
        for s in(-1,1): c.ell(m+s*.045,.372,.020,.0095,dk(skin,.62)); c.ell(m+s*.045,.373,.009,.009,'1A1512'); c.line([(m+s*.022,.348),(m+s*.072,.345)],dk(hair,.8),.009); 
        c.poly([(m-.004,.385),(m+.016,.442),(m-.016,.442)],dk(skin,.78)); c.line([(m-.036,.478),(m,.474),(m+.036,.478)],dk('8E4A3E',1.),.009); c.line([(m-.03,.488),(m+.03,.488)],dk(skin,.84),.008)
        if style=='mus': c.poly([(m-.06,.468),(m,.450),(m+.06,.468),(m,.466)],hair); c.line([(m-.062,.470),(m,.458),(m+.062,.470)],hair,.016)
        if style=='beard': c.poly([(m-.115,.42),(m-.07,.46),(m,.456),(m+.07,.46),(m+.115,.42),(m+.09,.56),(m,.63),(m-.09,.56)],hair); c.line([(m-.028,.484),(m+.028,.484)],dk('8E4A3E',.9),.008)
        if style=='w2': c.ell(m-.118,.44,.010,.016,'E8D3A0'); c.ell(m+.118,.44,.010,.016,'E8D3A0')
        c.ell(m,.72,.012,.012,'C99A3B')
    return f
P2=((16,6,1.4),(8,3,2.),(5,2,2.4))
item('art','art_neblina',1.8,1.2,art(a_neblina,1),200); item('art','art_bajada',1.2,1.6,art(a_bajada,2),180); item('art','art_bodegon',1.2,.9,art(a_bodegon,3),220); item('art','art_mar',1.8,1.0,art(a_mar,4),200)
for k,q in enumerate((('4A3B2E','1C1B1E','E9E4D8','2A1C14','C99676','w'),('38332C','20242C','EFEAE0','3A2A20','C48E6C','mus'),('2E3A38','2B2420','EDE6DA','D8D3C8','CF9F80','beard'),('5B3A33','7A1F24',None,'1E1512','B97F5E','w2'),('3A3F35','2F3B2F','E9E4D8','4A3020','BE8A68','mus'),('413226','17181A','E9E4D8','8A857A','C99676','m'))): item('art',f'retrato_{k}',.8,1.05,art(portrait(*q,k),k+20,passes=P2,jit=.03),300 if k==0 else 230)
def a_santa(c):
    a=c.a; m=a/2; c.grad([(0,'2B4C6B'),(.55,'C9A46A'),(.72,'D8C39C'),(.73,'4B7F86'),(1,'1F3F48')]); [c.poly([(m,.28),(m+1.2*math.cos(t),.28+1.2*math.sin(t)),(m+1.2*math.cos(t+.09),.28+1.2*math.sin(t+.09))],'E3C27C') for t in np.arange(0,2*PI,.21)]; c.ell(m,.23,.135,.135,'F2DC9A'); c.poly([(m-.10,.22),(m-.24,.52),(m-.28,.90),(m+.28,.90),(m+.24,.52),(m+.10,.22)],'2F5F96'); c.poly([(m-.075,.34),(m-.13,.62),(m-.14,.90),(m+.14,.90),(m+.13,.62),(m+.075,.34)],'E9DDC6'); c.ell(m,.235,.095,.12,'2F5F96'); c.ell(m,.245,.062,.085,'C99676'); [c.ell(m+q*.024,.238,.011,.005,'5B3A29') for q in(-1,1)]; [c.line([(m+q*.012,.222),(m+q*.038,.222)],'6B4A35',.004) for q in(-1,1)]; c.line([(m,.24),(m+.006,.268),(m-.004,.270)],'A87A58',.004); c.line([(m-.016,.290),(m+.016,.290)],'9A4A40',.006); c.poly([(m-.03,.40),(m-.24,.60),(m-.27,.57),(m-.10,.36)],'3A6EA8'); c.poly([(m+.03,.40),(m+.24,.60),(m+.27,.57),(m+.10,.36)],'3A6EA8'); [c.ell(m+s*.255,.60,.025,.028,'C99676') for s in(-1,1)]; [c.line([(m+s*.255,.62),(m+s*(.20+.08*k),.88)],'F6E7C5',.006) for s in(-1,1) for k in range(5)]; [c.ell(m+x,.925+.01*abs(x)*4,.05,.018,'DCE6E2') for x in np.linspace(-.3,.3,7)]
item('art','art_altar',2.2,3.0,art(a_santa,31,passes=((26,9,1.),(14,5,1.8),(6,3,2.6)),jit=.035),150)
def sepia(c,seed,k=1.):
    a=c.arr(); g=cv2.GaussianBlur(a@np.array([.3,.59,.11],np.float32),(0,0),1.6); h,w=g.shape; y,x=np.mgrid[0:h,0:w]; v=1-.55*(((x/w-.5)/.62)**2+((y/h-.5)/.62)**2); n=vn(h,w,5,seed,2)-.5; g=np.clip((g*.86+.07)*np.clip(v,0,1)+n*.10,0,1)[...,None]; c.put(np.array([.13,.09,.06])*(1-g)+np.array([.93,.87,.74])*g); c.rect(0,0,c.a,1,None,o='EFE8D8',w=.035); return c
def photo(fn,seed): return lambda c:(fn(c),sepia(c,seed))[1]
def ph_malecon(c): a=c.a; c.grad([(0,'C9C9C9'),(.5,'EDEDED'),(1,'8A8A8A')]); c.poly([(0,.55),(a*.5,.52),(a,.60),(a,1),(0,1)],'9A9A9A'); [c.rect(.12+.16*k,.46,.14+.16*k,.66,'E8E8E8') for k in range(9)]; c.rect(0,.44,a,.47,'E8E8E8'); [(c.ell(a*x,.60,.02,.024,'3A3A3A'),c.poly([(a*x-.03,.62),(a*x+.03,.62),(a*x+.05,.84),(a*x-.05,.84)],q),c.ell(a*x,.575,.045,.010,'5A5A5A')) for x,q in((.28,'EDEDED'),(.36,'3A3A3A'),(.70,'E0E0E0'))]
def ph_tren(c): a=c.a; c.grad([(0,'DADADA'),(.6,'BDBDBD'),(1,'7A7A7A')]); hills(c,.50,.05,'A9A9A9',3); c.rect(a*.18,.42,a*.62,.62,'3A3A3A',.04); c.rect(a*.55,.32,a*.74,.62,'2E2E2E'); c.rect(a*.24,.26,a*.28,.42,'2A2A2A'); [c.ell(a*(.24+.12*k),.66,.055,.055,'222222','6A6A6A',.012) for k in range(4)]; [c.ell(a*(.26-.05*k),.20-.03*k,.05+.025*k,.035+.015*k,'F2F2F2') for k in range(4)]; c.rect(0,.72,a,.735,'5A5A5A'); c.rect(a*.78,.44,a*1.0,.62,'6A6A6A')
def ph_banos(c): a=c.a; c.grad([(0,'D6D6D6'),(.42,'EFEFEF'),(.43,'A5A5A5'),(.70,'C5C5C5'),(1,'D9D2C8')]); [c.poly([(a*(.06+.15*k),.56),(a*(.12+.15*k),.46),(a*(.18+.15*k),.56),(a*(.18+.15*k),.74),(a*(.06+.15*k),.74)],('EDEDED','B0B0B0')[k%2]) for k in range(6)]; [c.rect(a*(.10+.15*k),.60,a*(.14+.15*k),.74,'4A4A4A') for k in range(6)]; [(c.ell(a*x,.76,.018,.02,'4A4A4A'),c.rect(a*x-.022,.78,a*x+.022,.90,'2E2E2E')) for x in(.3,.38,.66)]
def ph_grupo(c): a=c.a; c.rect(0,0,a,1,'9A9A9A'); c.rect(0,.0,a,.62,'B5B5B5'); [c.rect(a*(.1+.3*k),.06,a*(.28+.3*k),.50,'6E6E6E') for k in range(3)]; [(c.ell(a*(.14+.12*k),.46+.03*(k%2),.038,.048,'D9CFC4'),c.ell(a*(.14+.12*k),.435+.03*(k%2),.042,.034,'2E2A28'),c.poly([(a*(.14+.12*k)-.06,.54),(a*(.14+.12*k)+.06,.54),(a*(.14+.12*k)+.08,.94),(a*(.14+.12*k)-.08,.94)],('2E2E2E','E3E0DA','4A4A4A')[k%3])) for k in range(7)]
def ph_faro(c): a=c.a; c.grad([(0,'8E8E8E'),(.6,'E2E2E2'),(.61,'7A7A7A'),(1,'4E4E4E')]); c.poly([(a*.46,.70),(a*.48,.24),(a*.56,.24),(a*.58,.70)],'EFEFEF'); [c.poly([(a*(.462+.003*k*2),.62-.13*k),(a*(.578-.003*k*2),.62-.13*k),(a*(.576-.003*k*2),.56-.13*k),(a*(.464+.003*k*2),.56-.13*k)],'5A5A5A') for k in range(3)]; c.rect(a*.47,.17,a*.57,.24,'4A4A4A'); c.poly([(0,.70),(a,.66),(a,1),(0,1)],'5E5E5E')
def ph_calle(c): a=c.a; c.grad([(0,'E2E2E2'),(1,'A8A8A8')]); c.poly([(0,.12),(a*.38,.40),(a*.38,.66),(0,.90)],'CFCFCF'); c.poly([(a,.05),(a*.62,.40),(a*.62,.66),(a,.95)],'9A9A9A'); [c.rect(a*(.03+.09*k),.32+.045*k,a*(.075+.09*k),.70-.02*k,'5A5A5A') for k in range(4)]; [c.rect(a*(.93-.09*k),.32+.045*k,a*(.975-.09*k),.72-.02*k,'3E3E3E') for k in range(4)]; c.poly([(a*.38,.66),(a*.62,.66),(a,1),(0,1)],'BDBDBD'); c.rect(a*.46,.55,a*.54,.67,'3A3A3A'); c.line([(a*.46,.60),(a*.40,.72)],'3A3A3A',.01)
for k,(q,w,h) in enumerate(((ph_malecon,.45,.32),(ph_tren,.45,.32),(ph_banos,.45,.32),(ph_grupo,.45,.32),(ph_faro,.32,.45),(ph_calle,.45,.32))): item('art',f'foto_{k}',w,h,photo(q,k+40),520)
def mapa(c):
    a=c.a; c.rect(0,0,a,1,'E4D5B0'); [c.line([(a*k/8,0),(a*k/8,1)],'C9B88E',.002) for k in range(9)]; [c.line([(0,k/6),(a,k/6)],'C9B88E',.002) for k in range(7)]; x=np.linspace(0,a,60); co=[(t,.62+.10*math.sin(t*2.2)+.03*math.sin(t*9)+.012*math.sin(t*31)) for t in x]; c.poly(co+[(a,1),(0,1)],'A9BFB5'); [c.line([(t,y+.012*(j+1)+.004*j*j) for t,y in co],'6E8A84',.0018) for j in range(6)]; c.line(co,'4A3524',.006); rs=np.random.RandomState(3)
    for i in range(14):
        for j in range(5):
            X,Y=a*(.08+.062*i),.10+.085*j
            if Y+.07<.52+.05*math.sin(X*2.2) and rs.rand()<.85: c.rect(X,Y,X+.075,Y+.06,'C98A6B' if rs.rand()<.55 else 'B7A77A',o='4A3524',w=.0025)
    c.line([(a*.05,.06),(a*.45,.30),(a*.70,.52)],'4A3524',.005); c.rect(a*.60,.74,a*.96,.94,'EADFC0',o='4A3524',w=.004); c.text(a*.78,.80,'LITORAL DE MIRAFLORES','DMSerifDisplay',.040,'4A3524',maxw=a*.33); c.ell(.14,.86,.07,.07,None,'4A3524',.004); c.poly([(.14,.79),(.155,.86),(.14,.93),(.125,.86)],'4A3524'); return aged(c,.22,12)
item('art','mapa_litoral',1.3,.9,mapa,260)
def plano(c):
    a=c.a; c.rect(0,0,a,1,'0E2B2E'); c.poly([(0,.70),(a*.3,.66),(a*.6,.72),(a,.64),(a,1),(0,1)],'12383D'); rs=np.random.RandomState(8); [c.rect(a*(.05+.055*i),.12+.085*j,a*(.095+.055*i),.18+.085*j,'1C4A4E' if (i+j)%5 else '2A6166') for i in range(17) for j in range(6)]; [c.rect(a*(.16+.10*k),.60-.02*(k%2),a*(.225+.10*k),.70-.02*(k%2),'F4F2EA') for k in range(7)]; c.line([(a*.10,.74),(a*.35,.70),(a*.6,.76),(a*.92,.68)],'F2A900',.010); [c.ell(a*(.20+.10*k),.80+.01*(k%2),.012,.012,'C8322B') for k in range(7)]; [c.text(a*(.20+.10*k),.845,f'GF-0{k+1}','BarlowCondensed-SemiBold',.028,'F4F2EA') for k in range(7)]; c.text(.06,.065,'PROYECTO NUEVO MALECÓN','BebasNeue',.075,'F4F2EA','lm'); c.text(a-.06,.065,'FASE 3 — 41 TORRES','BarlowCondensed-SemiBold',.045,'F2A900','rm'); c.text(.06,.945,'Grupo Farallón · la ciudad mira al mar','BarlowCondensed-Medium',.034,'8FB6CC','lm'); return c
item('art','plano_malecon',2.0,1.2,plano,230)
def corte(c):
    a=c.a; c.rect(0,0,a,1,'EDE8DA'); c.poly([(0,.22),(a*.52,.22),(a*.60,.50),(a*.68,.84),(a,.86),(a,1),(0,1)],'CBB489'); [c.line([(0,.32+.10*k),(a*(.53+.045*k),.32+.10*k)],'B59C6E',.003) for k in range(6)]; [c.rect(a*(.04+.09*k),.05,a*(.10+.09*k),.22,'F6F3EA',o='1F2A33',w=.004) for k in range(5)]
    for k,(x0,x1,y) in enumerate(((.30,.66,.78),(.22,.62,.62),(.12,.58,.46))): c.rect(a*x0,y,a*x1,y+.05,'4A4F55'); c.text(a*(x0-.06),y+.025,f'GF-0{(7,5,3)[k]}','BarlowCondensed-SemiBold',.034,'B5292B'); [c.line([(a*(x0+.05*j),y+.05),(a*(x0+.05*j-.01),y+.12)],'2F62A3',.004) for j in range(1,6)]
    c.text(a*.98,.06,'CORTE A–A · talud km 1+200','BarlowCondensed-SemiBold',.040,'1F2A33','rm'); c.text(a*.98,.115,'agua inyectada: 40 m³/día','BarlowCondensed-Medium',.034,'2F62A3','rm'); c.line([(a*.45,.24),(a*.50,.50),(a*.62,.86)],'B5292B',.006); c.text(a*.80,.55,'plano de falla','PermanentMarker',.040,'B5292B'); return aged(c,.08,21)
item('art','corte_acantilado',1.4,.9,corte,260)
R_='I II III IV V VI VII VIII IX X XI XII XIII XIV'.split()
def via(k):
    def f(c):
        a=c.a; rs=np.random.RandomState(k+50); c.rect(0,0,a,1,'6E5636'); c.poly([(a*.12,.84),(a*.12,.36),(a*.24,.17),(a*.5,.08),(a*.76,.17),(a*.88,.36),(a*.88,.84)],'8C7148'); th=rs.uniform(-.7,.25) if k not in(11,12) else 0; X,Y=a*.5,.50
        d=lambda x,y:(X+x*math.cos(th)-y*math.sin(th),Y+x*math.sin(th)+y*math.cos(th)); c.line([d(0,-.32),d(0,.30)],'5A3C20',.045); c.line([d(-.19,-.15),d(.19,-.15)],'5A3C20',.045)
        for j in range(1+k%3): x=a*(.32+.18*j+.05*rs.rand()); c.ell(x,.46,.038,.045,'D8BE8A'); c.poly([(x-.05,.51),(x+.05,.51),(x+.075,.80),(x-.075,.80)],('B0935C','C2A56C','9A7E4C')[j]); c.line([(x,.55),(x+.10,.44+.06*rs.rand())],'C2A56C',.028)
        c.text(a/2,.92,R_[k],'DMSerifText',.085,'E8D3A0'); x=cv2.GaussianBlur(c.arr(),(0,0),1.5); g=x.mean(2); e=cv2.Sobel(cv2.GaussianBlur(g,(0,0),2),cv2.CV_32F,1,1)*3; c.put(x*(1+e[...,None]*6)); return c
    return f
for k in range(14): item('art',f'via_{k+1}',.34,.48,via(k),380)
# --- stained glass ------------------------------------------------------------------------------------------------------------------------------
def vit(kind,seed):
    """leaded glass: arch-headed light 1 x 2.8, original geometric / marine-botanical compositions"""
    def f(c):
        a=c.a; W,H=c.W//SS,c.H//SS; from scipy.spatial import cKDTree; rs=np.random.RandomState(seed); m=a/2; P=[]; col=[]
        n=0; r=.05
        while n<230:
            p=rs.rand(2)*[a,1]
            if all((p[0]-q[0])**2+(p[1]-q[1])**2>(r*(.8 if n<110 else .62))**2 for q in P): P.append(p); n+=1
            else: r*=.9985
        P=np.array(P); x=(P[:,0]-m)/m; y=P[:,1]; pal={k:np.array(hx(v))/255 for k,v in dict(b0='123F7A',b1='2468AE',b2='5BA3D0',g0='1E6B45',g1='6BAF58',r0='A8202B',r1='D9482F',y0='F2B324',y1='FBE08A',w='F4EFDC',v='6A3F8F',t='1F8A8A').items()}; pk=lambda ks:pal[ks[rs.randint(len(ks))]]
        for u,v in zip(x,y):
            d=math.hypot(u*m,(v-.30)*1.)
            if kind=='sol': q=pk(('y1','w')) if d<.085 else pk(('y0','y1','r1')) if d<.17 and math.sin(math.atan2(v-.30,u*m)*8)>-.2 else pk(('b1','b2')) if v<.62 else pk(('b0','t','b1')) if math.sin(u*3+v*30)>0 else pk(('b2','t'))
            elif kind=='lirio': st=abs(u*m-.03*math.sin(v*9))<.022 and v>.30; pt=d<.12 and math.cos(math.atan2(v-.30,u*m)*3-PI/2)>-.1; q=pk(('w','y1')) if pt else pk(('g0','g1')) if st or (v>.55 and abs(u)>.25 and math.sin(v*26+u*5)>.35) else pk(('b0','b1','v')) if abs(u)>.72 else pk(('b1','b2'))
            elif kind=='ola': w=math.sin(u*3.2+v*17+seed); q=pk(('w','b2')) if w>.72 else pk(('b0','b1')) if w>-.1 else pk(('t','b2')) if v>.35 else pk(('y0','y1','r1'))
            elif kind=='ave': bird=(abs(v-.36+.10*abs(u)**1.1)<.035) or (abs(u)<.16 and abs(v-.40)<.085); q=pk(('w','w','y1')) if bird else pk(('y0','y1')) if d<.24 else pk(('r0','r1','v')) if v<.62 else pk(('b0','b1'))
            elif kind=='espiga': q=pk(('y0','y1')) if abs(u)<.45 and v>.18 and abs(math.sin(v*38))>abs(u)*2.0 else pk(('r0','r1')) if v<.18 or abs(u)>.8 else pk(('g0','t','b0'))
            else: q=pk(('b0','b1','v')) if math.sin(math.atan2(v-.5,u*m)*6+d*20)>0 else pk(('r0','r1','y0'))
            col.append(q*rs.uniform(.80,1.12))
        col=np.array(col); Y,X=np.mgrid[0:H,0:W]; dd,ii=cKDTree(P*H).query(np.column_stack([X.ravel()+.5,Y.ravel()+.5]),k=2); e=(dd[:,1]-dd[:,0]).reshape(H,W); im=col[ii[:,0]].reshape(H,W,3); st=vn(H,W,26,seed)[...,None]; im=im*(.72+.5*st); xx,yy=X/H,Y/H; bd=np.minimum(xx,a-xx); topc=np.hypot((xx-m),(yy-m)); bd=np.where(yy<m,m-topc,bd); bd=np.minimum(bd,1-yy); fr=(bd>.030)&(bd<.040); inn=bd<.030; bp=np.array([hx('A8202B'),hx('F2B324'),hx('123F7A')])/255; kk=((np.where(yy<m,np.arctan2(yy-m,xx-m)*m,yy)*16).astype(int))%3; im=np.where(inn[...,None],bp[kk]*(.75+.4*st),im); lead=np.clip((e-1.4)/1.3,0,1); lead=np.where(fr,0,np.where(inn,np.clip(np.abs((np.where(yy<m,np.arctan2(yy-m,xx-m)*m,yy)*16)%1-.5)*-1+.5,0,1)*12>1,lead)); bars=(np.abs(yy*1.-np.round(yy*7)/7)<.0022); lead=np.where(bars,0,lead); im=im*np.clip(lead,0,1)[...,None]+.015*(1-np.clip(lead,0,1)[...,None]); c.im=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((c.W,c.H),Image.LANCZOS); c.d=ImageDraw.Draw(c.im); return c
    return f
for k,n in enumerate(('sol','lirio','ola','ave','espiga','rosa','ola','lirio')): item('vitral',f'vitral_{k}',1.,2.8,vit(n,60+k),340)
def roseton(c):
    W,H=c.W//SS,c.H//SS; Y,X=np.mgrid[0:H,0:W]; x,y=(X-W/2)/H,(Y-H/2)/H; r=np.hypot(x,y); t=np.arctan2(y,x); pal=np.array([hx(q) for q in('123F7A','2468AE','F2B324','A8202B','F4EFDC','1F8A8A')])/255; ring=np.clip((r*13).astype(int),0,6); n=np.array([1,8,8,16,16,24,24])[ring]; u=(t/(2*PI)+.5)*n+(ring%2)*.5; cell=np.floor(u).astype(int); q=pal[np.array([2,3,0,4,1,5,3])[ring]]*(.8+.35*((cell*7+ring*3)%5)/4)[...,None]; e=np.minimum(np.abs(u-np.round(u))*r*2*PI/np.maximum(n,1),np.abs(r*13-np.round(r*13))/13); L=np.clip((e*H-1.5)/1.3,0,1)[...,None]; im=q*(.75+.45*vn(H,W,22,3)[...,None])*L+.015*(1-L); im[r>.5]=.02; c.im=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((c.W,c.H),Image.LANCZOS); return c
item('vitral','roseton',2.4,2.4,roseton,300)
# --- pack + ship --------------------------------------------------------------------------------------------------------------------------------
def pack(names,pad=6):
    """shelf packing at a common scale that fits N x N"""
    sz={n:(REG[n][1]*REG[n][3],REG[n][2]*REG[n][3]) for n in names}; k=1.35
    while k>.2:
        x=y=pad; rh=0; pos={}; ok=True
        for n in sorted(names,key=lambda n:-sz[n][1]):
            w,h=int(round(sz[n][0]*k)),int(round(sz[n][1]*k))
            if x+w+pad>N: x=pad; y+=rh+pad*2; rh=0
            if y+h+pad>N or w+2*pad>N: ok=False; break
            pos[n]=(x,y,w,h); x+=w+pad*2; rh=max(rh,h)
        if ok: return pos,k
        k*=.985
    raise RuntimeError('atlas overflow')
def build(set):
    import tex
    names=[n for n in ORD if REG[n][0]==set]; pos,k=pack(names); A=np.zeros((N,N,3),np.uint8); A[:]=40; J=json.load(open(JS)) if os.path.exists(JS) else {}; J={n:v for n,v in J.items() if v['set']!=set}; R=np.full((N,N),.5,np.float32)
    for n in names:
        x,y,w,h=pos[n]; c=C(w,h); c=REG[n][4](c) or c; im=np.asarray(c.im.resize((w,h),Image.LANCZOS)); p=6; im=np.pad(im,((p,p),(p,p),(0,0)),'edge'); A[y-p:y+h+p,x-p:x+w+p]=im; J[n]=dict(set=set,uv=[round((x+.5)/N,6),round((y+.5)/N,6),round((x+w-.5)/N,6),round((y+h-.5)/N,6)],w=REG[n][1],h=REG[n][2])
    rough=dict(signs=.42,mall=.30,mall2=.30,art=.55,vitral=.18)[set]; n=None
    if set=='art': g=A.astype(np.float32).mean(2)/255; n=tex.n_from_h(cv2.GaussianBlur(g-cv2.GaussianBlur(g,(0,0),4),(0,0),.8)+.5,8.,.02)
    tex.ship(set,1.,A,n,rough,1.,0.,.5,size=N,osz=256); json.dump(dict(sorted(J.items())),open(JS,'w'),separators=(',',':')); print('  atlas',set,len(names),'entries, scale',round(k,2)); return 1.
import tex as _t
for _s in('signs','mall','mall2','art','vitral'): _t.SETS[_s]=((lambda s=_s:build(s)),1.,dict(kind='atlas'))
if __name__=='__main__': _t.main(sys.argv[1:] or ['signs','mall','mall2','art','vitral'])
