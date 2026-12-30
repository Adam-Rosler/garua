"""Shared texture sets for the heavy vehicle team -> public/tex/vehicles/h_*.gtex   (python tex.py [names...])"""
import sys, os, numpy as np, cv2, math
H=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(H+'/../../../..'); sys.path.insert(0,ROOT+'/tools/common'); import gtex
ACG=ROOT+'/assets_src/vehicles/heavy/acg'; FONT=ROOT+'/assets_src/vehicles/heavy/fonts'; OUT=ROOT+'/public/tex/vehicles'; from vk.draw import *
def acg(n,k,size=None,flag=cv2.IMREAD_COLOR):
    a=cv2.imread(f'{ACG}/{n}/{n}_1K-JPG_{k}.jpg',flag); a=a[...,::-1] if a.ndim==3 else a; a=a.astype(np.float32)/255; return cv2.resize(a,(size,size),interpolation=cv2.INTER_AREA) if size else a
def save(name,alb,nrm=None,ao=1.0,rough=.8,metal=0.0,height=.5,opacity=None,orm=None):
    n=alb.shape[0]; f=lambda x: x if isinstance(x,(int,float)) else u8(x)
    kw=dict(size=n,orm_size=max(4,(orm or n//2))); b=gtex.make_set(f'{OUT}/h_{name}.gtex',albedo=alb,normal=nrm,rough=f(rough),metal=f(metal),ao=f(ao),height=f(height),opacity=None if opacity is None else u8(opacity),**kw); print(f'h_{name}',n,round(b/1e6,2),'MB',flush=True)
# ------------------------------------------------------------------ materials
def plastic():
    n=512; h=noise(n,18,70,1)*.6+noise(n,60,150,2)*.35; h=np.tanh(h*1.1); g=acg('Plastic012A','NormalGL',n); a=rgb((.92,.92,.92),(n,n))*(1+.05*noise(n,2,12,3)[...,None]); nn=h2n(h,.55); save('plastic',srgb(a),nn,rough=np.clip(.90+.05*noise(n,2,16,4)-.04*h,0,1),height=.5+.2*h)
def rubber(): n=256; a=rgb((.9,.9,.9),(n,n))*(1+.08*noise(n,1,8,5)[...,None]); save('rubber',srgb(a),h2n(noise(n,10,60,6),.18),rough=.92+.05*noise(n,2,20,7))
def leather():
    n=512; g=acg('Leather026','NormalGL',n); h=acg('Leather026','Displacement',n,0); a=rgb((.92,.92,.92),(n,n))*(.86+.28*cv2.GaussianBlur(h,(0,0),1)[...,None]); r=acg('Leather026','Roughness',n,0); save('leather',srgb(np.clip(a,0,1)),u8(g),rough=np.clip(.72+.5*(r-r.mean()),0,1),ao=np.clip(.7+.6*h,0,1),height=h)
def _weave(n,k=1): g=acg('Fabric030','NormalGL',n//k); c=acg('Fabric030','Color',n//k).mean(-1); h=acg('Fabric030','Displacement',n//k,0); return [np.tile(q,(k,k,1)[:q.ndim]) for q in(g,c/c.mean(),h)]
def fabric():
    """combi upholstery: charcoal weave, fine blue/amber broken stripes"""
    n=1024; g,c,h=_weave(n,1); a=rgb((.030,.033,.040),(n,n)); x=np.arange(n)/n; y=np.arange(n)[:,None]/n; m=np.zeros((n,n))
    for px,w,col in((.125,.010,(.05,.10,.24)),(.15,.003,(.42,.17,.02)),(.375,.010,(.05,.10,.24)),(.35,.003,(.30,.32,.35)),(.625,.010,(.05,.10,.24)),(.65,.003,(.42,.17,.02)),(.875,.010,(.05,.10,.24)),(.85,.003,(.30,.32,.35))):
        d=np.abs(x-px)[None]; dash=(np.sin((y+px*3)*2*np.pi*16)>-.35); m=np.clip((w-d)/.0012+.5,0,1)*dash; a=a*(1-m[...,None])+np.asarray(col)*m[...,None]
    a=a*(c[...,None]**1.5)*(1+.05*noise(n,1,5,9)[...,None]); save('fabric',srgb(a),u8(g),rough=np.full((n,n),.95),ao=np.clip(.75+.5*(h-h.mean()),0,1),height=h,orm=512)
def fabric_bus():
    """bus moquette: original stepped-diamond confetti on petrol blue"""
    n=1024; cv=Cv(n,n,(0,0,0,0)); r=np.random.default_rng(11); cols=[(.93,.70,.10),(.05,.62,.66),(.90,.32,.16),(.80,.86,.90)]; g=8
    for i in range(g):
        for j in range(g):
            cx,cy=(i+.5+(j%2)*.5)*n/g,(j+.5)*n/g; s=n/g*.155; col=cols[(i*3+j*5)%4]
            for ox in(-n,0,n):
                for (dx,dy) in((0,0),(1,0),(-1,0),(0,1),(0,-1)): cv.rect(cx+ox+dx*s-s*.5,cy+dy*s-s*.5,cx+ox+dx*s+s*.5,cy+dy*s+s*.5,col,.92)
                cv.rect(cx+ox-s*.22,cy-s*.22,cx+ox+s*.22,cy+s*.22,(.02,.08,.16))
                cv.line(cx+ox+s*2.0,cy-s*.7,cx+ox+s*2.6,cy+s*.7,cols[(i+j*3+1)%4],s*.28,.8)
    q=cv.arr(); gg,c,h=_weave(n,1); a=lin(q[...,:3])*q[...,3:]+np.asarray((.010,.040,.085))*(1-q[...,3:]); a=a*(c[...,None]**1.3)*(1+.06*noise(n,1,6,12)[...,None]); save('fabric_bus',srgb(a),u8(gg),rough=np.full((n,n),.96),ao=np.clip(.75+.5*(h-h.mean()),0,1),height=h,orm=512)
def carpet(): n=512; c=acg('Carpet012','Color',n).mean(-1); a=np.repeat((c/c.mean())[...,None],3,-1)*.55; save('carpet',srgb(np.clip(a,0,1)),u8(acg('Carpet012','NormalGL',n)),rough=np.full((n,n),1.0),ao=u8(acg('Carpet012','Displacement',n,0))/255*.5+.5)
def floor(): n=512; c=acg('Rubber001','Color',n); a=lin(c)*1.5+.012; d=noise(n,1,6,13); a=a*(1+.16*d[...,None]); h=acg('Rubber001','Displacement',n,0); save('floor',srgb(np.clip(a,0,1)),h2n(noise(n,30,120,14),.12),rough=np.clip(.62+.12*d,0,1),height=h)
def checker(): n=512; c=acg('DiamondPlate008C','Color',n); m=acg('DiamondPlate008C','Metalness',n,0) if os.path.exists(f'{ACG}/DiamondPlate008C/DiamondPlate008C_1K-JPG_Metalness.jpg') else np.ones((n,n),np.float32); save('checker',srgb(lin(c)*.9),u8(acg('DiamondPlate008C','NormalGL',n)),rough=acg('DiamondPlate008C','Roughness',n,0)*.8+.2,metal=m)
def under(): n=512; c=lin(acg('Metal025','Color',n)); g=c.mean(-1,keepdims=True); a=(g*.55+c*.45); a=a/a.mean()*.80; save('under',srgb(np.clip(a,0,1)),u8(acg('Metal025','NormalGL',n)),rough=np.clip(.80+.4*(acg('Metal025','Roughness',n,0)-.5),0,1))
def rust(): n=512; save('rust',srgb(lin(acg('Rust007','Color',n))),u8(acg('Rust007','NormalGL',n)),rough=acg('Rust007','Roughness',n,0),metal=np.full((n,n),.15))
def wood(): n=1024; save('wood',srgb(lin(acg('Planks037A','Color',n))),u8(acg('Planks037A','NormalGL',n)),rough=acg('Planks037A','Roughness',n,0),ao=acg('Planks037A','AmbientOcclusion',n,0) if os.path.exists(f'{ACG}/Planks037A/Planks037A_1K-JPG_AmbientOcclusion.jpg') else 1.0,orm=512)
def alu():
    n=512; s=noise(n,2,220,20,ax=.05,ay=1); d=noise(n,1,10,21); a=np.clip(.93+.035*s+.03*d,0,1); save('alu',srgb(rgb((1,1,1),(n,n))*a[...,None]),h2n(s,.05),rough=np.clip(.86+.10*s*.6+.10*d*.6,0,1),metal=np.clip(1-.04*np.maximum(d-1,0),0,1))
def disc(): n=512; s=noise(n,2,240,22,ax=1,ay=.02); d=noise(n,1,6,23); s2=noise(n,2,200,24,ax=.02,ay=1); a=np.clip(.80+.06*s2+.05*d,0,1); save('disc',srgb(rgb((1,.985,.97),(n,n))*a[...,None]),h2n(s2,.10),rough=np.clip(.85+.12*s2*.5+.08*d,0,1),metal=1.0)
def webbing(): n=256; y=np.arange(n)[:,None]/n; x=np.arange(n)/n; h=np.sin(2*np.pi*(x*24+y*24))*np.sin(2*np.pi*(x*24-y*24)); a=rgb((.95,.95,.95),(n,n))*(.8+.2*h[...,None]); save('webbing',srgb(a),h2n(h,1.2),rough=np.full((n,n),.95),ao=.8+.2*h)
def _tyre(name,pitch,size_txt,brand,model,groove_v,tread,shoulder,sw=.25,knob=False):
    """U = 1/4 circumference, V: 0-.25 outer sidewall, .25-.75 tread, .75-1 inner sidewall. heights in mm"""
    n=1024; S=2; N=n*S; hgt=np.zeros((N,N),np.float32); yy=np.arange(N)/N; x=(np.arange(N)+.5)/N
    cv=Cv(N,N,(0,0,0,1)); W=(1,1,1); k=N/1024
    # sidewall relief (drawn unrotated in the top quarter, then rotated 180 so letters stand on the bead)
    t=Cv(N,N//4,(0,0,0,1)); t.text(brand,N*.27,N*.155,'Barlow-Bold',92*k,W,.95,sx=1.12,track=6*k); t.text(model,N*.70,N*.128,'BarlowCondensed-ExtraBoldItalic',62*k,W,.8,track=3*k); t.text(size_txt,N*.70,N*.170,'BarlowCondensed-SemiBold',44*k,W,.75,track=3*k); t.text('TUBELESS RADIAL · HECHO EN PERÚ · MÁX 350 kPa',N*.27,N*.192,'BarlowCondensed-SemiBold',20*k,W,.6,track=2*k)
    for i in range(3): t.rect(N*(.93+i*.014),N*.12,N*(.938+i*.014),N*.165,W,.5)
    T=t.arr()[...,0]; T=cv2.GaussianBlur(T,(0,0),.8*k)
    v=np.arange(N//4)/(N/4); ribs=np.zeros(N//4)
    for c,w,h in((.10,.02,.8),(.17,.008,.35),(.70,.006,.3),(.74,.006,.3),(.78,.006,.3),(.93,.02,.6)): ribs+=h*np.exp(-((v-c)/w)**2)
    side=T[::-1,::-1]*.75+ribs[:,None]; hgt[:N//4]=side; hgt[-(N//4):]=ribs[::-1][:,None]+0
    # tread: height 0 at surface, negative in grooves
    u=x[None]; vt=np.linspace(0,1,N//2)[:,None]; tr=tread(np.broadcast_to(u,(N//2,N)),np.broadcast_to(vt,(N//2,N)),pitch); hgt[N//4:N//4+N//2]=tr
    sh=shoulder; q=N//32
    if sh:   # shoulder blocks bleed on to the sidewalls
        for a,b,fl in((N//4-q,N//4,1),(N-N//4,N-N//4+q,0)):
            lug=((x*pitch)%1<.18); f=np.linspace(0,1,q)[:,None] if fl else np.linspace(1,0,q)[:,None]; hgt[a:b]-=2.5*lug[None]*f
    hb=cv2.GaussianBlur(hgt,(0,0),.9*S); hs=cv2.resize(hb,(n,n),interpolation=cv2.INTER_AREA); nn=h2n(hs,1.05); cav=np.clip(hs-cv2.GaussianBlur(hs,(0,0),9),-6,6); ao=np.clip(1+np.minimum(hs,0)*.11,.22,1)*np.clip(1+cav*.03,.6,1.05)
    d=noise(n,1,7,31); f=noise(n,20,200,32); v1=np.arange(n)[:,None]/n; dust=np.where((v1>.25)&(v1<.75),.55,.30+.45*np.exp(-((np.minimum(v1,1-v1)-.235)/.03)**2)); a=np.asarray((.0185,.018,.0178))[None,None]*(1+.12*d+.06*f)[...,None]; dc=np.asarray((.085,.074,.060)); m=np.clip(dust*(.35+.16*d)-.02+.10*(hs<-1),0,.6)[...,None]*.42; a=a*(1-m)+dc*m; a=a*np.clip(ao,.5,1)[...,None]; tr_=((v1>.25)&(v1<.75)); rough=np.where(tr_,.90,.78)+.05*d*.5; rough=np.where(hs>.45,rough-.05,rough); save(name,srgb(a),nn,ao=ao,rough=np.clip(rough,0,1),height=np.clip(.8+hs*.1,0,1))
def _g(d,w,e=.12): return np.clip((w/2-np.abs(d))/(w*e)+.5,0,1)
def tyre_van():
    def tread(u,v,p):
        h=np.zeros_like(u); x=(v-.5)*2*.86*.5*2/2   # -0.43..0.43 of section width
        for g in(-.27,-.09,.09,.27): h=np.minimum(h,-7*_g(x-g,.041))
        z=np.abs(((u*p+.12*np.sin(x*22))%1)-.5); mid=np.abs(x)<.27; h=np.minimum(h,np.where(mid,-2.6*_g(z,.05),0)); z2=np.abs(((u*p+(np.sign(x)*(np.abs(x)-.27))*2.2)%1)-.5); h=np.minimum(h,np.where(~mid,-5.5*_g(z2,.17),0)); z3=np.abs(((u*p*2+x*9)%1)-.5); return np.minimum(h,-1.6*_g(z3,.05))
    _tyre('tyre_van',18,'195/70 R15C 104S','SILLAR','TRAMO CARGO',None,tread,True)
def tyre_truck():
    def tread(u,v,p):
        h=np.zeros_like(u); x=(v-.5)*.88
        for g in(-.27,-.09,.09,.27): h=np.minimum(h,-9*_g(x-g-.010*np.sin(u*p*2*np.pi),.036))
        z=np.abs(((u*p*2+x*3)%1)-.5); h=np.minimum(h,-2.2*_g(z,.06)); z2=np.abs(((u*p)%1)-.5); return np.minimum(h,np.where(np.abs(x)>.36,-7*_g(z2,.16),0))
    _tyre('tyre_truck',14,'11 R22.5 16PR','SILLAR','ANDINO S2',None,tread,True)
def tyre_moto():
    def tread(u,v,p):
        x=(v-.5)*2; h=np.zeros_like(u); h=np.minimum(h,-3.5*_g(x-.02*np.sin(u*p*2*np.pi*2),.07)); s=np.sign(x); ax=np.abs(x); z=np.abs(((u*p-ax*.75+(s>0)*.5)%1)-.5); h=np.minimum(h,np.where((ax>.13)&(ax<.92),-4.0*_g(z,.15),0)); z2=np.abs(((u*p-ax*.75+.5+(s>0)*.5)%1)-.5); return np.minimum(h,np.where((ax>.42)&(ax<.8),-3.0*_g(z2,.11),0))
    _tyre('tyre_moto',9,'2.75-18 42P','SILLAR','CHASQUI M',None,tread,False)
def tyre_knob():
    def tread(u,v,p):
        x=(v-.5)*2; col=np.floor((x+1)*2.5); fx=((x+1)*2.5)%1; fu=(u*p+.5*(col%2))%1; k=_g(fx-.5,.66,.06)*_g(fu-.5,.62,.06); return -11*(1-k)+0
    _tyre('tyre_knob',10,'AT25x8-12','SILLAR','DUNA AT',None,tread,True)
def tyre_bike():
    def tread(u,v,p): x=(v-.5)*2; h=np.minimum(np.zeros_like(u),-1.2*_g(np.abs(x)-.35,.05)); z=np.abs(((u*p*3+np.abs(x)*2.2)%1)-.5); return np.minimum(h,np.where(np.abs(x)>.40,-1.3*_g(z,.30),0))
    _tyre('tyre_bike',14,'47-622 700x45C','SILLAR','CICLOVÍA',None,tread,False)
def plate():
    n=512; cv=Cv(n,n,(.90,.905,.88,1)); I=(.05,.07,.13); cv.rect(10,10,n-10,n-10,I,1,r=26,stroke=9); cv.rect(22,24,n-22,118,(.045,.20,.33),1,r=16); cv.c.save(); cv.c.translate(n/2,98); cv.c.scale(1,2.0); cv.text('PERÚ',0,0,'Barlow-Bold',38,(.95,.95,.92),1,track=12); cv.c.restore()
    for i in range(5): cv.line(42+i*13,102,54+i*13,40,(.95,.66,.0),5,.9); cv.line(n-54-i*13,40,n-42-i*13,102,(.95,.66,.0),5,.9)
    q=cv.arr(); a=lin(q[...,:3]); d=noise(n,1,8,41); m=np.clip(.10+.07*d,0,.4)[...,None]; a=a*(1-m)+np.asarray((.25,.21,.16))*m; h=cv2.GaussianBlur((q[...,2]<.5).astype(np.float32),(0,0),2); save('plate',srgb(a),h2n(h,2.2),rough=np.clip(.42+.1*d,0,1),orm=256)
def screen():
    n=1024; cv=Cv(n,n,(.004,.005,.006,1)); W=(.86,.93,.97); A=(1,.62,.05); 
    def dial(x,y,r,vmax,step,val,unit,red=None,num=True,sz=None):
        cv.circle(x,y,r,(.012,.016,.02)); cv.arc(x,y,r*.96,135,405,W,r*.018,.8); k=int(vmax/step)
        for i in range(k*2+1):
            t=math.radians(135+270*i/(k*2)); L=.12 if i%2==0 else .07; c,s=math.cos(t),math.sin(t); col=(1,.12,.08) if red and i*step/2>=red else W; cv.line(x+c*r*.94,y+s*r*.94,x+c*r*(.94-L),y+s*r*(.94-L),col,r*.022)
            if i%2==0 and num: cv.text(str(int(i/2*step)),x+c*r*.68,y+s*r*.68+r*.055,'BarlowCondensed-SemiBold',sz or r*.19,col)
        t=math.radians(135+270*val/vmax); c,s=math.cos(t),math.sin(t); cv.line(x-c*r*.12,y-s*r*.12,x+c*r*.86,y+s*r*.86,(1,.22,.08),r*.035); cv.circle(x,y,r*.09,(.05,.05,.055)); cv.text(unit,x,y+r*.46,'BarlowCondensed-SemiBold',r*.16,W,.7)
    # cluster van (0,0)-(512,256)
    dial(140,132,108,180,20,0,'km/h'); dial(372,132,108,7,1,.8,'x1000 rpm',5.5); cv.rect(218,150,294,222,(.35,.52,.42),.95,r=5); cv.text('084 217',256,178,'DotGothic16-Regular',19,(.02,.05,.04)); cv.text('14:32',256,208,'DotGothic16-Regular',22,(.02,.05,.04)); cv.arc(256,86,34,200,340,W,3,.8); cv.line(256,92,238,62,(1,.22,.08),3); cv.text('C        H',256,102,'BarlowCondensed-SemiBold',12,W)
    for i,c in enumerate(((.1,.9,.3),(1,.7,.1),(1,.15,.1),(.2,.5,1))): cv.circle(200+i*37,238,5,c,.30)
    # cluster bus/truck (512,0)-(1024,256)
    dial(620,120,86,120,20,0,'km/h',sz=17); dial(916,120,86,30,5,6,'rpm x100',23,sz=17)
    for i,(xx,yy,l) in enumerate(((735,70,'AIRE 1'),(802,70,'AIRE 2'),(735,170,'TEMP'),(802,170,'DIESEL'))): cv.circle(xx,yy,30,(.012,.016,.02)); cv.arc(xx,yy,28,150,390,W,2,.8); t=math.radians(150+240*(.7,.66,.45,.6)[i]); cv.line(xx,yy,xx+24*math.cos(t),yy+24*math.sin(t),(1,.22,.08),3); cv.text(l,xx,yy+24,'BarlowCondensed-SemiBold',10,W)
    cv.rect(700,212,836,246,(.10,.32,.55),.9,r=4); cv.text('PUERTAS CERRADAS',768,235,'BarlowCondensed-SemiBold',18,W)
    # radio (0,256)-(256,384)
    cv.rect(6,262,250,378,(.01,.03,.05),1,r=8); cv.text('94.5',84,330,'BarlowCondensed-Bold',62,(.35,.85,1)); cv.text('MHz',160,330,'BarlowCondensed-SemiBold',20,(.35,.85,1)); cv.text('LA COMBI SÓNICA',128,362,'BarlowCondensed-SemiBold',21,W,.85)
    for i in range(12): hh=8+22*abs(math.sin(i*1.7)); cv.rect(186+i*5,322-hh,189+i*5,322,(.95,.66,0),.9)
    # nav map (256,256)-(512,512)
    cv.rect(260,260,508,508,(.055,.075,.085),1,r=6); r=np.random.default_rng(5); cv.poly([(260,440),(330,452),(400,470),(508,500),(508,508),(260,508)],(.04,.20,.33))
    for i in range(7): cv.line(262,282+i*24,506,300+i*24,(.22,.25,.27),4 if i%3 else 9); cv.line(280+i*36,262,268+i*36,455,(.22,.25,.27),4 if i%2 else 8)
    cv.poly([(300,430),(306,372),(378,378),(384,322),(470,330)],(.95,.66,0),1,stroke=7,close=False); cv.circle(300,430,8,(1,1,1)); cv.poly([(470,316),(478,336),(462,336)],(1,.3,.1))
    # LED route signs (512,256)-(1024,320) and (512,320)-(1024,384)
    def led(x0,y0,w,h,t1,t2=None,col=(1,.52,.04)):
        s=Cv(w//4,h//4,(0,0,0,1)); 
        if t2: s.text(t1,17,13,'BarlowCondensed-Bold',15,(1,1,1),aa) if False else s.c.drawString(t1,2,13,s.font('PressStart2P-Regular',8),s.P((1,1,1),aa=False)); s.c.drawString(t2,36,13,s.font('PressStart2P-Regular',8),s.P((1,1,1),aa=False))
        else: s.c.drawString(t1,2,13,s.font('PressStart2P-Regular',8),s.P((1,1,1),aa=False))
        m=s.arr()[...,0]; cv.rect(x0,y0,x0+w,y0+h,(.01,.01,.011))
        for j in range(h//4):
            for i in range(w//4): v=m[j,i]; cv.rect(x0+i*4+.6,y0+j*4+.6,x0+i*4+3.4,y0+j*4+3.4,col if v>.5 else (.035,.028,.022),1,r=1.2)
    led(512,256,512,64,'306','EL MALECON'); led(512,320,512,64,'27A','LARCO-TACNA'); led(512,384,512,64,'  MIRAFLORES'); led(512,448,512,64,'  306   306') 
    # moto LCD (0,384)-(256,512), analog gauges (0,512)/(256,512) 256 each
    cv.rect(6,390,250,506,(.46,.58,.50),1,r=10); cv.text('0',118,484,'BarlowCondensed-Bold',80,(.03,.05,.05),align='r'); cv.text('km/h',150,476,'BarlowCondensed-SemiBold',22,(.03,.05,.05)); cv.text('N',214,440,'BarlowCondensed-Bold',46,(.03,.05,.05)); cv.text('ODO 012406',70,412,'DotGothic16-Regular',17,(.03,.05,.05))
    for i in range(16): cv.rect(130+i*7,484-6-(i*.8),135+i*7,498,(.03,.05,.05),.9 if i<4 else .22)
    dial(128,640,120,140,20,0,'km/h'); dial(384,640,120,12,2,1.3,'x1000 rpm',10)
    # helicopter displays (512,512)-(768,768) PFD, (768,512)-(1024,768) MFD
    cv.rect(516,516,764,764,(.10,.33,.62),1,r=6); cv.poly([(516,655),(764,640),(764,764),(516,764)],(.36,.22,.09)); cv.line(516,655,764,640,W,3)
    for i in(-2,-1,1,2): cv.line(618-14*abs(i),647-i*24,662+14*abs(i),645-i*24,W,2)
    cv.poly([(596,650),(626,650),(640,664),(654,650),(684,650)],(1,.85,.1),1,stroke=5,close=False); cv.rect(520,560,560,730,(0,0,0),.55); cv.rect(720,560,760,730,(0,0,0),.55); cv.text('68',540,652,'BarlowCondensed-Bold',26,W); cv.text('420',740,652,'BarlowCondensed-Bold',24,W); cv.arc(640,770,60,200,340,W,3)
    cv.rect(772,516,1020,764,(.008,.012,.016),1,r=6); 
    for i,(l,v,c) in enumerate((('NR',.98,(.2,.9,.3)),('N2',.97,(.2,.9,.3)),('TQ',.55,(.2,.9,.3)),('TOT',.62,(1,.7,.1)),('FUEL',.7,(.3,.7,1)))): cv.rect(826,540+i*42,826+170*v,562+i*42,c,.9,r=3); cv.text(l,800,559+i*42,'BarlowCondensed-SemiBold',22,W)
    # patient monitor (0,768)-(256,1024); police console (256,768)-(512,1024); marine gauge (512,768) ; e-scooter (768,768)
    cv.rect(6,774,250,1018,(.005,.012,.014),1,r=8)
    for j,(c,l,v) in enumerate((((.2,1,.35),'FC','78'),((.3,.8,1),'SpO2','97'),((1,.85,.2),'RESP','16'))):
        y=822+j*62; p=[(14+i*1.0,y-(26*math.exp(-((i%58-20)/2.2)**2)-8*math.exp(-((i%58-25)/2)**2)+5*math.exp(-((i%58-40)/5)**2) if j==0 else 11*math.sin(i*.16*(1 if j==1 else .5))**2)) for i in range(168)]; cv.poly(p,c,1,stroke=2.4,close=False); cv.text(l,214,y-14,'BarlowCondensed-SemiBold',16,c); cv.text(v,214,y+18,'BarlowCondensed-Bold',36,c)
    cv.rect(262,774,506,1018,(.02,.028,.034),1,r=8); cv.text('CENTRAL · CANAL 4',384,804,'BarlowCondensed-SemiBold',22,(.4,.85,1))
    for i in range(3):
        for j in range(4): cv.rect(272+i*77,822+j*47,342+i*77,862+j*47,(.09,.12,.14),1,r=5); cv.text(('LUZ','SIR','ALT','REP','PA','CAB','L1','L2','L3','OK','ESC','*')[j*3+i],307+i*77,850+j*47,'BarlowCondensed-SemiBold',20,W,.9)
    dial(640,896,118,60,10,0,'km/h'); cv.circle(896,896,118,(.012,.016,.02)); cv.text('0',896,926,'BarlowCondensed-Bold',100,W); cv.text('km/h',896,952,'BarlowCondensed-SemiBold',26,W,.7); cv.arc(896,896,104,135,340,(.2,.9,.4),9); cv.text('84%',896,836,'BarlowCondensed-SemiBold',24,(.2,.9,.4))
    q=cv.arr(); save('screen',(q[...,:3]*255).astype(np.uint8),None,rough=np.full((n,n),1.0),orm=64)
ALL=dict(plastic=plastic,rubber=rubber,leather=leather,fabric=fabric,fabric_bus=fabric_bus,carpet=carpet,floor=floor,checker=checker,under=under,rust=rust,wood=wood,alu=alu,disc=disc,webbing=webbing,tyre_van=tyre_van,tyre_truck=tyre_truck,tyre_moto=tyre_moto,tyre_knob=tyre_knob,tyre_bike=tyre_bike,plate=plate,screen=screen)
if __name__=='__main__':
    for k in (sys.argv[1:] or ALL): ALL[k]()
