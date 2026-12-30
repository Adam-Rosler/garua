"""Atlas definitions per species.  ATLAS[id]() bakes public/tex/veg/<id>.gtex and returns Cards.   Run through bake.py; small plants live in atlases_small.py"""
import sys, math, numpy as np
from geom import *; from twigs import *; from atlas import Atlas, load_cards, sheet; from leaves import LIB
ATLAS={}
def atlas(f): ATLAS[f.__name__]=f; return f
def bough(rng,fn,k=11,R=.62,flat=.55,L=.5,r=(.012,.005)):
    """several twigs fanned out in depth: one far-LOD card"""
    m=[]; A=curve((0,-.35*R,0),(0,1,0),R*1.55,8,wob=.12,rng=rng); m.append(tube(A,np.linspace(*r,len(A)),5,tint=STEM))
    for i in range(k):
        q=(i+.5)/k; X,D=interp_path(A,[.12+.88*q]); a=(1 if i%2 else -1)*math.radians(rnd(rng,38,88))*(1-.75*q)+rng.normal(0,.15); d=np.array([math.sin(a),math.cos(a),rng.normal(0,.35)]); t=fn(rng); s=rnd(rng,.85,1.1); zz=norm(d); n=orth(np.array([[rng.normal(0,.3),.15,1.]]),zz[None])[0]; m.append(xform(t,np.stack([np.cross(zz,n),zz,n],1),X[0]+np.array([0,0,rng.normal(0,.10)*flat]),s))
    return merge(m)
# ------------------------------------------------------------------ broad leaves
def ficus_twig(rng,L=.50,ns=5,new=.0,yel=.02):
    nm=['ficus0','ficus1','ficus2','ficus3','ficus_new','ficus_yel']; p=np.array([.27,.25,.25,.23,0,0])*(1-new-yel)+np.array([0,0,0,0,new,yel])
    f=lambda P,k:leafy(rng,P,nm,(.062,.090),(.42,.52),.021,ang=(38,68),pitch=(-32,30),r=(.0022,.0010),p=p,curl=(.15,.75),fold=(.15,.45),roll=30,rough=.34,under=1.45,tipn=3,droop=.10,t0=.05,tv=.13)
    return branched(rng,L,ns,f,side_len=(.38,.62),ang=(30,52),t=(.06,.72),r=(.0042,.0016),stem=(.15,.12,.085))
@atlas
def ficus():
    a=Atlas('ficus',2048,1024,1024); r=np.random.default_rng(1)
    a.add('twig0',ficus_twig(r,.52,6)); a.add('twig1',ficus_twig(r,.50,5,new=.10)); a.add('twig2',ficus_twig(r,.46,5,yel=.06)); a.add('tip',ficus_twig(r,.34,3,new=.22))
    a.add('bough0',bough(r,lambda q:ficus_twig(q,.40,4),13),res=.42); a.add('bough1',bough(r,lambda q:ficus_twig(q,.40,4,new=.08),12),res=.42); return a.build()
def fig_shoot(rng,p,d,L=.10,l=(.038,.060),new=.10,yel=.0015,n=None,step=.013):
    """young shoot of a clipped fig: short leaves in two rows, the end lighter"""
    nm=['ficus0','ficus1','ficus2','ficus3','ficus_new','ficus_yel']; q=np.array([.27,.25,.25,.23,0,0])*(1-new-yel)+np.array([0,0,0,0,new,yel])
    return leafy(rng,curve(p,d,L,5,wob=.18,rng=rng,up=Z if n is None else n),nm,l,(.44,.56),step,ang=(38,75),pitch=(-30,38),r=(.0016,.0008),p=q,curl=(.05,.7),fold=(.1,.45),roll=28,rough=.36,under=1.40,tipn=3,t0=.10,tv=.16,shrink=.7,stem=(.14,.13,.06),stemsides=4,nrm=n)
def fig_mat(rng,w=.62,h=.62,n=340):
    """clipped fig seen face-on: shoots of several years, cut at the same depth, dark gaps between them"""
    m=[]
    for i in range(n):
        z=rng.uniform(-.11,.0); az=rng.uniform(-1.5,1.5); d=norm(np.array([math.sin(az),math.cos(az),rng.uniform(.1,1.3)])); L=rng.uniform(.055,.115); p=np.array([rng.uniform(-w/2,w/2),rng.uniform(0,h),z])-d*L*.6; m.append(fig_shoot(rng,p,d,L,new=.16 if z>-.03 else .05,n=norm(Z+rng.normal(0,.45,3)+Y*.35)))
    return merge(m)
@atlas
def ficus_topiary():
    a=Atlas('ficus_topiary',2048,1024,1024); r=np.random.default_rng(41)
    for i in range(3): a.add(f'mat{i}',fig_mat(r),box=(-.25,.25,.05,.55))
    for i in range(4): a.add(f'twig{i}',merge([fig_shoot(r,(r.normal(0,.010),r.uniform(0,.03),r.normal(0,.01)),(r.normal(0,.55),1,r.normal(.1,.4)),r.uniform(.09,.17),new=.14,n=norm(Z+r.normal(0,.4,3))) for _ in range(7)]))
    return a.build()
# ------------------------------------------------------------------ compound-leaved street trees
def molle_twig(rng,k=7,L=.24,berries=0,new=.12):
    P=curve((0,0,0),(rng.normal(0,.1),1,0),L,7,wob=.12,rng=rng,up=Z); m=[tube(P,np.linspace(.0038,.002,len(P)),6,tint=(.13,.10,.07))]
    for i in range(k):
        q=.12+.86*(i+.5)/k; X,D=interp_path(P,[q]); a=math.radians(rnd(rng,38,66))*(1-.55*q)*(1 if i%2 else -1); d=D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(.05,.28); fresh=q>.8 and rng.random()<new*5; nm=['molle_new','molle2'] if fresh else ['molle0','molle1','molle2']
        m.append(pinnate(rng,X[0],d,norm(Z+rng.normal(0,.25,3)),rnd(rng,.115,.165),int(rng.integers(3,6)),nm,rnd(rng,.046,.062),.42,ang=58,droop=.45,r=.0013,t0=.22,vee=.14,rough=.46,under=1.5,nu=2,nv=4,curl=(.05,.45),fold=(.08,.35),stem=(.13,.12,.05),prof=lambda q:.8+.28*np.sin(np.pi*np.clip(q,0,1)),opp=True))
    for _ in range(berries):
        X,D=interp_path(P,[rnd(rng,.2,.75)]); c=X[0]+np.array([rng.normal(0,.05),rng.normal(-.01,.03),.03]); A=curve(c,(rng.normal(0,.4),-.5,.35),.085,5,wob=.2,rng=rng); m.append(tube(A,.0009,4,tint=(.14,.09,.04)))
        for q in interp_path(A,rng.random(38))[0]+cluster_points(rng,38,.024): m.append(sphere(q,rnd(rng,.0021,.0029),np.array([.42,.022,.02])*rnd(rng,.6,1.25),6,.28))
    return merge(m)
@atlas
def molle_costeno():
    a=Atlas('molle_costeno',2048,1024,1024); r=np.random.default_rng(2)
    a.add('twig0',molle_twig(r,9,.27)); a.add('twig1',molle_twig(r,8,.25,new=.25)); a.add('twig2',molle_twig(r,8,.25)); a.add('twigb0',molle_twig(r,8,.25,berries=3)); a.add('twigb1',molle_twig(r,7,.24,berries=4))
    a.add('bough0',bough(r,lambda q:molle_twig(q,6,.2),15,R=.60),res=.45); a.add('bough1',bough(r,lambda q:molle_twig(q,6,.2,berries=1 if q.random()<.4 else 0),14,R=.60),res=.45); return a.build()
def tipa_flower(rng,c,s=1.):
    col=(.62,.33,.018); return merge([ribbons([c]*3,norm(np.array([[-.6,.5,.6],[.6,.5,.6],[0,-.7,.7]])+rng.normal(0,.2,(3,3))),(0,0,1),.013*s,.013*s,layer=LIB('pet_tipa'),tint=tint(rng,3,.12,.04),trans=.9,nu=2,nv=3,curl=.7,wave=.0015,phase=rnd(rng,0,6,3),id=2)])
def tipa_twig(rng,k=6,L=.26,fl=0,nl=(8,12),ll=.040):
    P=curve((0,0,0),(rng.normal(0,.1),1,0),L,7,wob=.12,rng=rng,up=Z); m=[tube(P,np.linspace(.0042,.002,len(P)),6,tint=(.12,.10,.06))]
    for i in range(k):
        q=.08+.90*(i+.5)/k; X,D=interp_path(P,[q]); a=math.radians(rnd(rng,42,72))*(1-.6*q)*(1 if i%2 else -1); d=D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(0,.25)
        m.append(pinnate(rng,X[0],d,norm(Z+rng.normal(0,.3,3)),rnd(rng,.21,.275),int(rng.integers(*nl)),['tipa0','tipa1','tipa2'],ll*rnd(rng,.9,1.1),.40,ang=66,droop=.75,r=.0012,t0=.14,vee=.10,rough=.52,under=1.35,nu=2,nv=3,curl=(.0,.3),fold=(.0,.2),opp=False,tv=.08,stem=(.10,.13,.04)))
    for _ in range(fl):
        X,D=interp_path(P,[rnd(rng,.3,.95)]); A=curve(X[0]+Z*.02,(rng.normal(0,.6),.6,.4),.13,6,wob=.25,rng=rng); m.append(tube(A,.001,4,tint=(.12,.12,.04)))
        for q in interp_path(A,rnd(rng,.25,1,15))[0]+cluster_points(rng,15,.016): m.append(tipa_flower(rng,q,rnd(rng,.8,1.15)))
    return merge(m)
@atlas
def tipa():
    a=Atlas('tipa',2048,1024,1024); r=np.random.default_rng(3)
    a.add('twig0',tipa_twig(r,7,.28)); a.add('twig1',tipa_twig(r,6,.24)); a.add('twig2',tipa_twig(r,7,.26)); a.add('twigf0',tipa_twig(r,6,.25,fl=2)); 
    a.add('bough0',bough(r,lambda q:tipa_twig(q,5,.2),13,R=.68),res=.5); a.add('bough1',bough(r,lambda q:tipa_twig(q,5,.2,fl=1 if q.random()<.35 else 0),13,R=.68),res=.5); return a.build()
def jaca_leaf(rng,b,d,n,L=.30,tm=1.): return bipinnate(rng,b,d,n,L,int(rng.integers(9,12)),.066,13,'tiny' if tm<=1 else 'tiny_new',.0068,.40,ang=60,droop=.7,tm=np.ones(3)*min(tm,1),pang=64)
def jaca_flower(rng,c,axis,s=1.):
    k=rnd(rng,.85,1.15); t=np.array([rnd(rng,.9,1.12),1,rnd(rng,.95,1.05)])*k; return trumpet(rng,c,axis,.036*s,.014*s,(.205*k,.135*k,.50*k),['pet_jaca'],bell=.55,curl=1.2,inside=(.42,.36,.62),t=t)
def jaca_panicle(rng,L=.26,n=52,leaf=0):
    P=curve((0,0,0),(rng.normal(0,.08),1,.1),L,8,wob=.08,rng=rng,up=Z); m=[tube(P,np.linspace(.003,.0012,len(P)),5,tint=(.10,.09,.05))]
    for i in range(n):
        q=.12+.88*(i/n)**.9; X,D=interp_path(P,[q]); az=i*2.4+rng.normal(0,.3); w=(1.05-q)*.62+.18; s=np.array([math.cos(az),0,math.sin(az)*.8+.25]); d=norm(D[0]*.55+s); A=curve(X[0],d,.095*w*rnd(rng,.7,1.2),4,wob=.15,rng=rng); m.append(tube(A,.0008,3,tint=(.12,.10,.10))); m.append(jaca_flower(rng,A[-1],norm(d*.8+np.array([0,-.35,.35])+rng.normal(0,.3,3)),rnd(rng,.75,1.1)))
    for i in range(leaf): a=(1 if i%2 else -1)*rnd(rng,.7,1.2); m.append(jaca_leaf(rng,P[1],(math.sin(a),math.cos(a),-.2),(0,.2,1),rnd(rng,.22,.28),1.5))
    return merge(m)
def jaca_twig(rng,k=8,L=.32):
    """feathery leaves set apart along a shoot (a tight rosette reads as one broad leaf from ten metres)"""
    P=curve((0,0,0),(rng.normal(0,.08),1,0),L,7,wob=.12,rng=rng,up=Z); m=[tube(P,np.linspace(.0048,.0026,len(P)),6,tint=(.13,.10,.07))]
    for i in range(k): q=.10+.90*(i+.3)/k; X,D=interp_path(P,[q]); a=(1 if i%2 else -1)*math.radians(rnd(rng,40,82))*(1-.62*q); d=D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(0,.35); m.append(jaca_leaf(rng,X[0],norm(d),norm(Z+rng.normal(0,.3,3)),rnd(rng,.19,.27),1.5 if rng.random()<.3 else 1.))
    return merge(m)
@atlas
def jacaranda():
    a=Atlas('jacaranda',2048,1024,1024); r=np.random.default_rng(4)
    a.add('twig0',jaca_twig(r,8,.36)); a.add('twig1',jaca_twig(r,7,.30)); a.add('flow0',jaca_panicle(r,.28,60)); a.add('flow1',jaca_panicle(r,.25,50)); a.add('flow2',jaca_panicle(r,.26,56,leaf=2)); 
    a.add('bough0',bough(r,lambda q:jaca_panicle(q,.2,22) if q.random()<.92 else jaca_twig(q,3),15,R=.62),res=.45,ao=64); a.add('bough1',bough(r,lambda q:jaca_twig(q,3),14,R=.62),res=.45,ao=64); return a.build(ss=3)
def ponc_leaf(rng,b,d,n,L=.42,tm=1.): return bipinnate(rng,b,d,n,L,int(rng.integers(12,16)),.095,16,'tiny' if tm<=1 else 'tiny_new',.0095,.36,ang=66,droop=.85,pang=72,vee=.05)
def ponc_flower(rng,c,axis,s=1.):
    m=[corolla(rng,c,axis,.058*s,['pet_ponc'],n=4,open=72,wl=.80,curl=.5,wave=.06,fold=.08),corolla(rng,c,axis,.060*s,['pet_poncw'],n=1,open=45,wl=.75,curl=.6,wave=.05)]; ax=norm(axis)
    for i in range(8): d=norm(ax+rng.normal(0,.35,3)); A=curve(c,d,.045*s,4,wob=.1,rng=rng,droop=-.3); m.append(tube(A,.0007*s,3,tint=(.45,.04,.02),id=2))
    return merge(m)
def ponc_cluster(rng,n=9,leaf=3,R=.10):
    m=[tube(curve((0,-.05,0),(0,1,0),.16,4,rng=rng,wob=.05),(.006,.005,.005,.004,.004),6,tint=(.16,.13,.09))]
    for i in range(leaf): a=2*np.pi*i/max(leaf,1)+rng.normal(0,.3); m.append(ponc_leaf(rng,(0,.04,-.02),(math.sin(a),math.cos(a)*.9+.2,-.15),(0,.1,1),rnd(rng,.30,.40)))
    for i in range(n): p=np.array([rng.normal(0,.75)*R,.10+rng.normal(0,.8)*R,.05+abs(rng.normal(0,.4))*R]); m.append(tube([(0,.09,.0),p*.6+np.array([0,.04,.0]),p],.0014,4,tint=(.13,.12,.04))); m.append(ponc_flower(rng,p,norm(np.array([p[0]*3,(p[1]-.1)*3,1.])+rng.normal(0,.25,3)),rnd(rng,.85,1.1)))
    return merge(m)
def ponc_twig(rng,k=6): return rosette(rng,k,lambda b,d,n,i:ponc_leaf(rng,b,d,n,rnd(rng,.34,.46),1.5 if rng.random()<.25 else 1.),L=.12,spread=(50,88),stem=(.17,.14,.11))
@atlas
def ponciana():
    a=Atlas('ponciana',2048,1024,1024); r=np.random.default_rng(5)
    a.add('twig0',ponc_twig(r,7)); a.add('twig1',ponc_twig(r,6)); a.add('flow0',ponc_cluster(r,13,4,.12)); a.add('flow1',ponc_cluster(r,10,5,.10)); 
    a.add('bough0',bough(r,lambda q:ponc_cluster(q,9,1) if q.random()<.85 else ponc_twig(q,4),12,R=.70),res=.42,ao=64); a.add('bough1',bough(r,lambda q:ponc_twig(q,4),12,R=.70),res=.42,ao=64); return a.build(ss=3)
def tecoma_leaf(rng,b,d,n,L=.15): return pinnate(rng,b,d,n,L,int(rng.integers(3,5)),['tecoma0','tecoma1'],.075,.30,ang=52,droop=.5,r=.0013,t0=.28,vee=.1,rough=.5,nv=4,prof=lambda q:.8+.3*np.sin(np.pi*np.clip(q*.9+.1,0,1)))
def tecoma_twig(rng,fl=1,k=4,L=.24):
    P=curve((0,0,0),(rng.normal(0,.08),1,0),L,6,wob=.1,rng=rng,up=Z); m=[tube(P,np.linspace(.0035,.002,len(P)),5,tint=(.13,.12,.06))]
    for i in range(k):
        X,D=interp_path(P,[.08+.80*i/k])
        for sd in(1,-1): a=sd*math.radians(rnd(rng,45,72)); m.append(tecoma_leaf(rng,X[0],D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(0,.3),norm(Z+rng.normal(0,.25,3)),rnd(rng,.13,.18)))
    for i in range(fl): c=P[-1]+np.array([rng.normal(0,.045),rng.normal(.0,.04),.02+abs(rng.normal(0,.03))]); m.append(trumpet(rng,c,norm(np.array([c[0]*8,rng.normal(.1,.35),.9])),.042,.019,(.66,.42,.02),['pet_tecoma'],bell=.55,curl=1.3,inside=(.60,.33,.02)))
    return merge(m)
@atlas
def tecoma():
    a=Atlas('tecoma',2048,1024,1024); r=np.random.default_rng(6); a.add('twig0',tecoma_twig(r,0,5)); a.add('twig1',tecoma_twig(r,0,4)); a.add('flow0',tecoma_twig(r,13,4)); a.add('flow1',tecoma_twig(r,9,4)); a.add('bough0',bough(r,lambda q:tecoma_twig(q,8 if q.random()<.85 else 0,3,.18),13,R=.55),res=.5); a.add('bough1',bough(r,lambda q:tecoma_twig(q,0,3,.18),13,R=.55),res=.5); return a.build()
def ceibo_leaf(rng,b,d,n,pet=.11,s=1.):
    d=norm(d); P=curve(b,d,pet,4,droop=.3,wob=.05,rng=rng,up=n); k=int(rng.integers(5,8)); m=[tube(P,(.0014,.0013,.0012,.0011,.001),4,tint=(.10,.13,.04))]; e=norm(P[-1]-P[-2]); nn=orth(np.asarray(n,float)[None],e[None])[0]; q=np.cross(e,nn); az=np.radians(np.linspace(-95,95,k))+rng.normal(0,.06,k); dd=np.cos(az)[:,None]*e+np.sin(az)[:,None]*q-nn*.18; l=.115*s*(1-.35*np.abs(az)/1.7); m.append(ribbons(np.repeat(P[-1:],k,0),dd,norm(nn+rng.normal(0,.12,(k,3))),l,l*.31,layer=pick(rng,['ceib0','ceib1'],k),tint=tint(rng,k,.1),trans=1,rough=.42,under=1.3,nu=2,nv=5,curl=rnd(rng,.15,.7,k),fold=rnd(rng,.1,.35,k))); return merge(m)
def ceibo_flower(rng,c,axis,s=1.):
    m=[corolla(rng,c,axis,.066*s,['pet_ceibo'],n=5,open=66,wl=.52,curl=.8,wave=.08,fold=.05,nv=6)]; ax=norm(axis); A=np.array([np.asarray(c,float),np.asarray(c)+ax*.045*s]); m.append(tube(A,(.0022*s,.0014*s),5,tint=(.6,.42,.42),id=2)); return merge(m)
def ceibo_twig(rng,fl=0,k=8,L=.22):
    P=curve((0,0,0),(rng.normal(0,.08),1,0),L,6,wob=.1,rng=rng,up=Z); m=[tube(P,np.linspace(.0055,.003,len(P)),6,tint=(.12,.12,.06))]
    for i in range(k): q=.1+.88*i/k; X,D=interp_path(P,[q]); az=i*2.4; el=math.radians(rnd(rng,40,80))*(1-.4*q); d=D[0]*math.cos(el)+np.array([math.cos(az),0,math.sin(az)*.6+.1])*math.sin(el); m.append(ceibo_leaf(rng,X[0],d,norm(np.array([0,.25,1])+rng.normal(0,.2,3)),rnd(rng,.07,.12),rnd(rng,.85,1.1)))
    for i in range(fl): X,D=interp_path(P,[rnd(rng,.3,1.)]); c=X[0]+np.array([rng.normal(0,.06),rng.normal(0,.05),.045]); m.append(ceibo_flower(rng,c,norm(np.array([c[0]*5,rng.normal(.1,.3),1.])),rnd(rng,.9,1.1)))
    return merge(m)
@atlas
def ceibo():
    a=Atlas('ceibo',2048,1024,1024); r=np.random.default_rng(7); a.add('twig0',ceibo_twig(r,0,10)); a.add('twig1',ceibo_twig(r,0,8)); a.add('flow0',ceibo_twig(r,6,6)); a.add('flow1',ceibo_twig(r,4,7)); a.add('bough0',bough(r,lambda q:ceibo_twig(q,3 if q.random()<.85 else 0,6,.17),12,R=.60),res=.5); a.add('bough1',bough(r,lambda q:ceibo_twig(q,0,7,.17),12,R=.60),res=.5); return a.build()
def grev_leaf(rng,b,d,n,L=.22):
    d=norm(d); n=orth(np.asarray(n,float),d); P=curve(b,d,L,9,droop=.55,wob=.04,rng=rng,up=n); m=[tube(P,np.linspace(.0013,.0006,len(P)),4,tint=(.09,.11,.05),trans=.2)]; k=int(rng.integers(7,10)); t=np.linspace(.2,.97,k); X,D=interp_path(P,t)
    for sd in(1,-1):
        nn=orth(np.repeat(n[None],k,0),D); s=np.cross(D,nn)*sd; a=np.radians(52*(1-.3*t))+rng.normal(0,.07,k); l=.056*(.55+.6*np.sin(np.pi*np.clip(t*.85+.1,0,1))); dd=norm(np.cos(a)[:,None]*D+np.sin(a)[:,None]*s+nn*.12); m.append(ribbons(X,dd,norm(nn+rng.normal(0,.15,(k,3))),l,l*.135,layer=LIB('fernlobe'),tint=tint(rng,k,.1),trans=.9,rough=.48,under=2.0,nu=2,nv=3,curl=.3,fold=.2,sweep=-.25*sd))
        for e in(1,-1): m.append(ribbons(X+dd*(l*.42)[:,None],norm(dd+(D*e*.9 if e>0 else s*.5)),nn,l*.42,l*.085,layer=LIB('fernlobe'),tint=tint(rng,k,.1),trans=.9,rough=.48,under=2.0,nu=1,nv=2,curl=.2))
    return merge(m)
def grev_flower(rng,c,d,L=.10):
    P=curve(c,d,L,8,wob=.03,rng=rng,droop=.1); m=[tube(P,.0016,4,tint=(.22,.18,.05),id=2)]; k=34; X,D=interp_path(P,np.linspace(.05,1,k)); u=norm(np.array([0,.35,1.])); 
    for i in range(k): e=norm(u+np.array([rng.normal(0,.25),0,0])+rng.normal(0,.12,3)); A=curve(X[i],e,rnd(rng,.019,.027),4,droop=-.9,wob=.05,rng=rng,up=D[i]); m.append(tube(A,(.0011,.0009,.0007,.0006,.0011),4,tint=np.array([.66,.27,.015])*rnd(rng,.75,1.2),trans=.4,id=2))
    return merge(m)
def grev_twig(rng,fl=0,k=7,L=.20):
    P=curve((0,0,0),(rng.normal(0,.08),1,0),L,6,wob=.1,rng=rng,up=Z); m=[tube(P,np.linspace(.0042,.0025,len(P)),6,tint=(.13,.10,.07))]
    for i in range(k): q=.08+.9*(i+.3)/k; X,D=interp_path(P,[q]); a=(1 if i%2 else -1)*math.radians(rnd(rng,38,84))*(1-.6*q); m.append(grev_leaf(rng,X[0],D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(.05,.38),norm(Z+rng.normal(0,.35,3)),rnd(rng,.16,.235)))
    for i in range(fl): X,D=interp_path(P,[rnd(rng,.25,.9)]); m.append(grev_flower(rng,X[0]+Z*.02,(rng.choice([-1,1])*.9,.5,.3),rnd(rng,.09,.12)))
    return merge(m)
@atlas
def grevillea():
    a=Atlas('grevillea',2048,1024,1024); r=np.random.default_rng(8); a.add('twig0',grev_twig(r,0,9,.34)); a.add('twig1',grev_twig(r,0,8,.30)); a.add('flow0',grev_twig(r,5,8,.30)); a.add('bough0',bough(r,lambda q:grev_twig(q,2 if q.random()<.8 else 0,5,.16),13,R=.6),res=.5); a.add('bough1',bough(r,lambda q:grev_twig(q,0,5,.16),13,R=.6),res=.5); return a.build()
# ------------------------------------------------------------------ narrow leaves
def olive_twig(rng,L=.36,ns=5):
    f=lambda P,k:leafy(rng,P,['olive0','olive1','olive2'],(.045,.068),(.20,.27),.017,ang=(28,55),pitch=(-35,40),phyl='opp',r=(.0018,.0009),stem=(.16,.15,.12),curl=(-.1,.35),fold=(.1,.4),roll=45,rough=.5,under=2.3,tipn=2,trans=.55,tv=.13); return branched(rng,L,ns,f,side_len=(.35,.6),ang=(28,50),r=(.0034,.0014),stem=(.17,.155,.125))
@atlas
def olive():
    a=Atlas('olive',2048,1024,1024); r=np.random.default_rng(9); a.add('twig0',olive_twig(r,.38,7)); a.add('twig1',olive_twig(r,.34,6)); a.add('twig2',olive_twig(r,.36,6)); a.add('bough0',bough(r,lambda q:olive_twig(q,.30,4),14,R=.5),res=.45); a.add('bough1',bough(r,lambda q:olive_twig(q,.30,4),13,R=.5),res=.45); return a.build()
def euc_twig(rng,L=.42,ns=3):
    f=lambda P,k:leafy(rng,P,['euc0','euc1','euc2'],(.12,.19),(.13,.18),.030,ang=(18,48),pitch=(-30,30),r=(.0018,.0009),stem=(.22,.12,.07),curl=(.0,.35),fold=(.0,.15),roll=70,rough=.48,under=1.05,tipn=2,trans=.6,petiole=.13,tv=.15,nv=6); return branched(rng,L,ns,f,side_len=(.45,.75),ang=(18,38),r=(.0032,.0013),stem=(.24,.15,.09))
@atlas
def eucalyptus():
    a=Atlas('eucalyptus',2048,1024,1024); r=np.random.default_rng(10); a.add('twig0',euc_twig(r,.44,4)); a.add('twig1',euc_twig(r,.40,4)); a.add('twig2',euc_twig(r,.42,3)); a.add('bough0',bough(r,lambda q:euc_twig(q,.36,3),13,R=.62),res=.45); a.add('bough1',bough(r,lambda q:euc_twig(q,.36,3),12,R=.62),res=.45); return a.build()
def cyp_spray(rng,k=9,L=.34):
    m=[]; P=curve((0,0,0),(0,1,0),L*.6,6,wob=.06,rng=rng,up=Z); m.append(tube(P,np.linspace(.005,.002,len(P)),5,tint=(.12,.085,.055)))
    for i in range(k): q=(i+.3)/k; X,D=interp_path(P,[q*.95]); a=(1 if i%2 else -1)*rnd(rng,.18,.55)*(1-.6*q); d=np.array([math.sin(a),math.cos(a),rng.normal(0,.22)]); l=L*rnd(rng,.5,.72); m.append(ribbons(X,d[None],norm(Z+rng.normal(0,.35,3))[None],l,l*rnd(rng,.34,.44),layer=pick(rng,['thuja0','thuja1','thuja2'],1),tint=tint(rng,1,.16,.07),trans=.35,rough=.62,under=1.05,nu=2,nv=6,curl=rnd(rng,-.4,.4),fold=rnd(rng,-.2,.3),twist=rnd(rng,-.4,.4)))
    return merge(m)
@atlas
def cypress():
    a=Atlas('cypress',2048,1024,1024); r=np.random.default_rng(11); a.add('twig0',cyp_spray(r,11)); a.add('twig1',cyp_spray(r,10)); a.add('twig2',cyp_spray(r,9,.30)); a.add('bough0',bough(r,lambda q:cyp_spray(q,7,.30),17,R=.55,flat=.8),res=.5); a.add('bough1',bough(r,lambda q:cyp_spray(q,7,.30),16,R=.55,flat=.8),res=.5); return a.build()
# ------------------------------------------------------------------ palms, araucaria, banana
def frond(rng,L,n,ll,lw,names,ang=(68,28),t0=.1,every=1,off=0,droop=.0,vee=(0.,.0),rach=(.020,.004),tm=(1,1,1),col=(.13,.16,.05),spines=0.,ld=.25,prof=None,rough=.45,trans=.75,under=1.25,tv=.12,miss=0.,brk=0.):
    """palm frond in the XY plane; leaflets alternate, `every/off` select a rank"""
    P=curve((0,0,0),(0,1,0),L,14,wob=.012,rng=rng,up=Z); m=[tube(P,np.linspace(*rach,len(P)),7,tint=col,trans=.1,rough=.5)]; t=np.linspace(t0,.995,n)[off::every]; prof=prof or (lambda q:np.clip(.30+1.0*np.sin(np.pi*np.clip(q*.86+.06,0,1))**.7,0,1)); X,D=interp_path(P,t)
    for sd in(1,-1):
        k=len(t); a=np.radians(ang[0]+(ang[1]-ang[0])*t**1.6+rng.normal(0,4,k)); s=np.cross(D,Z)*sd; el=rng.uniform(*vee,k)+rng.normal(0,.09,k); dd=norm(np.cos(a)[:,None]*D+np.sin(a)[:,None]*s+Z*el[:,None]); l=ll*prof(t)*rng.uniform(.9,1.08,k)*np.where(rng.random(k)<brk,rng.uniform(.4,.8,k),1); ok=rng.random(k)>miss
        w=lw*np.clip(l/ll,.45,1); m.append(ribbons((X+s*.004)[ok],dd[ok],norm(Z+rng.normal(0,.35,(k,3))-s*.25)[ok],l[ok],w[ok],layer=pick(rng,names,k)[ok],tint=tint(rng,k,tv,.05,tm)[ok],trans=trans,rough=rough,under=under,nu=2,nv=5,curl=rng.normal(ld,.12,k)[ok],fold=.45,sweep=(-.10*sd+rng.normal(0,.05,k))[ok]))
    if spines: # acanthophylls near the base
        k=int(spines); X,D=interp_path(P,np.linspace(.01,t0,k)); sd=np.where(np.arange(k)%2,1.,-1.); m.append(ribbons(X,norm(D*.6+np.cross(D,Z)*sd[:,None]+Z*rng.normal(0,.3,(k,1))),Z,np.linspace(.05,.16,k),.008,layer=LIB('strip2'),tint=(1.2,1.1,.8),nu=1,nv=2))
    return merge(m)
@atlas
def palm_phoenix():
    a=Atlas('palm_phoenix',2048,1024,1024); r=np.random.default_rng(20); k=dict(ll=.44,lw=.030,names=['strip','strip2'],spines=26,t0=.13,ang=(70,30)); bx=(-.50,.50,0,4.58)
    a.add('frondA',frond(r,4.2,300,every=2,off=0,**k),box=bx); a.add('frondB',frond(r,4.2,300,every=2,off=1,**{**k,'ang':(60,26)}),box=bx); a.add('frondF',frond(r,4.2,210,**k),box=bx); a.add('frondD',frond(r,4.0,150,ll=.40,lw=.026,names=['stripdry'],ang=(48,20),t0=.13,trans=.2,col=(.26,.19,.10),miss=.12,brk=.3,rough=.8),box=(-.46,.46,0,4.05))
    f=[tube(curve((0,0,0),(0,1,0),.75,8,wob=.04,rng=r),np.linspace(.018,.010,9),6,tint=(.62,.36,.05))]
    for i in range(58): q=r.uniform(.55,1); d=np.array([r.normal(0,.45),1.,r.normal(0,.35)]); A=curve((0,.75*q,0),d,r.uniform(.35,.62),7,droop=-.05,wob=.12,rng=r); f.append(tube(A,.0028,4,tint=(.62,.34,.05))); f+= [sphere(x+r.normal(0,.008,3),r.uniform(.007,.0095),np.array([.55,.25,.03])*r.uniform(.7,1.25),6,.35) for x in interp_path(A,r.uniform(.25,1,16))[0]]
    a.add('fruit',merge(f),res=1.0); return a.build(ss=4)
def fan(rng,R=.62,k=54,names=('strip','strip2'),arc=290,split=.50,droop=1.0,tm=(1,1,1),trans=.75,dry=False,threads=30):
    """costapalmate blade, hastula at the origin, petiole towards -Y"""
    az=np.radians(np.linspace(-arc/2,arc/2,k)); m=[]; w=R*split*2*math.radians(arc/k)*1.10
    d=np.stack([np.sin(az),np.cos(az),np.zeros(k)],1); l=R*(1.0-.20*np.abs(az)/math.radians(arc/2)+rng.normal(0,.03,k)); z=.10*np.where(np.arange(k)%2,1,-1); costa=np.clip(np.cos(az),0,1)*.10
    n=norm(Z+d*0+np.cross(d,Z)*z[:,None]*2.2); m.append(ribbons(d*.012,norm(d+Z*(.16 if not dry else -.25)),n,l,w*np.ones(k),layer=pick(rng,list(names),k),tint=tint(rng,k,.10,.05,tm),trans=trans,rough=.46 if not dry else .85,under=1.2,nu=2,nv=8,curl=droop*rng.uniform(.75,1.25,k),fold=.30,twist=rng.normal(0,.12,k),sweep=rng.normal(0,.05,k)))
    if threads:
        q=rng.integers(0,k,threads)
        for i in q: b=d[i]*l[i]*rng.uniform(.45,.62)+Z*.03; m.append(tube(curve(b,d[i]+rng.normal(0,.7,3),R*rng.uniform(.15,.4),5,wob=.6,rng=rng),.0011,3,tint=(.42,.36,.26),trans=.5))
    return merge(m)
@atlas
def palm_washingtonia():
    a=Atlas('palm_washingtonia',2048,1024,1024); r=np.random.default_rng(21); a.add('fan0',fan(r,.66,56,droop=.9)); a.add('fan1',fan(r,.62,54,droop=1.35)); a.add('fan2',fan(r,.60,50,droop=1.7,arc=250,tm=(1.25,1.1,.9)))
    a.add('dry0',fan(r,.62,44,('stripdry',),arc=120,droop=.5,tm=(.95,.9,.85),trans=.15,dry=True,threads=20),res=.8); a.add('dry1',fan(r,.58,40,('stripdry',),arc=165,droop=.8,tm=(.75,.7,.66),trans=.15,dry=True,threads=16),res=.8)
    P=np.stack([np.zeros(9),np.linspace(0,1.1,9),np.zeros(9)],1); k=30; y=np.linspace(.03,1.0,k); sd=np.where(np.arange(k)%2,1.,-1.); a.add('petiole',merge([tube(P,np.linspace(.026,.013,9),6,tint=(.20,.21,.06),trans=.1,rough=.4),ribbons(np.stack([sd*.018,y,0*y],1),np.stack([sd,.5+0*y,0*y],1),Z,.020,.010,layer=-1,tint=(.16,.10,.03),nu=1,nv=1)]),box=(-.05,.05,0,1.1),res=.6)
    x=r.uniform(-.2,.2,110); a.add('skirt',merge([ribbons(np.stack([x,np.full(110,.98)+r.normal(0,.05,110),r.normal(0,.05,110)],1),np.stack([r.normal(0,.10,110),-np.ones(110),r.normal(.05,.1,110)],1),norm(Z+r.normal(0,.6,(110,3))),r.uniform(.6,1.0,110),r.uniform(.015,.035,110),layer=LIB('stripdry'),tint=tint(r,110,.28,.05,(.8,.74,.68)),trans=.1,rough=.85,nu=2,nv=5,curl=r.normal(0,.3,110),twist=r.normal(0,.9,110))]),box=(-.26,.26,0,1.05),res=.8); return a.build()
@atlas
def palm_royal():
    a=Atlas('palm_royal',2048,1024,1024); r=np.random.default_rng(22); k=dict(ll=.70,lw=.036,names=['strip','strip2'],t0=.10,ang=(72,30),ld=.75,rach=(.030,.005),tm=(1.0,1.05,1.0)); bx=(-.72,.72,0,4.28)
    a.add('frondA',frond(r,3.7,190,every=2,off=0,**k),box=bx); a.add('frondB',frond(r,3.7,190,every=2,off=1,**{**k,'ang':(58,25)}),box=bx); a.add('frondF',frond(r,3.7,150,**k),box=bx)
    f=[tube(curve((0,0,0),(0,1,0),.55,8,wob=.05,rng=r),np.linspace(.016,.008,9),6,tint=(.42,.40,.22))]
    for i in range(70): f.append(tube(curve((0,.55*r.uniform(.2,1),0),(r.normal(0,.6),1,r.normal(0,.5)),r.uniform(.3,.5),6,droop=-.3,wob=.2,rng=r),.0024,3,tint=np.array([.50,.46,.26])*r.uniform(.8,1.15)))
    a.add('flower',merge(f),res=.8); a.add_image('shaft',*shaft_paint(r),(0,.5)); a.reg[-1]['res']=.7; return a.build()
def shaft_paint(rng,w=128,h=512):
    """waxy green crownshaft (leaf sheaths wrapped round the stem)"""
    from leaves import fbm,hnorm; n=fbm(9,2,(h,w),4,.3); f=fbm(10,20,(h,w),3,.05); y=np.linspace(0,1,h)[:,None]; x=np.linspace(0,1,w)[None]; e=np.exp(-((x-.30-.25*y)/.012)**2)+np.exp(-((x-.78+.12*y)/.010)**2); c=np.array([.115,.185,.045])*np.exp(.10*n+.05*f)[...,None]; b=np.clip((y-.86)/.14,0,1)[...,None]*.6+np.clip((.10-y)/.10,0,1)[...,None]*.35; c=c*(1-b)+np.array([.20,.16,.08])*b; c*=(1-.45*np.clip(e,0,1))[...,None]; return np.clip(c,0,1).astype(np.float32),np.ones((h,w),np.float32),hnorm(.3*f-e,1.5),np.clip(.36+.08*n,0,1),np.zeros((h,w),np.float32)
def arau_branch(rng,L=2.2,k=26,bl=.40):
    P=curve((0,0,0),(0,1,0),L,12,wob=.02,rng=rng,up=Z); m=[tube(P,np.linspace(.024,.008,len(P)),6,tint=(.14,.10,.07)),ribbons(P[4:5],(0,1,0),Z,L*.70,.028,layer=LIB('arau'),nu=2,nv=6,trans=.2,rough=.5)]
    t=np.linspace(.07,.99,k); X,D=interp_path(P,t)
    for sd in(1,-1): a=np.radians(64-26*t)+rng.normal(0,.05,k); l=bl*np.clip(np.sin(np.pi*np.clip(t*.80+.12,0,1))**.8,.25,1)*rng.uniform(.9,1.1,k); dd=norm(np.cos(a)[:,None]*D+np.sin(a)[:,None]*np.array([sd,0,0])+Z*rng.uniform(.25,.6,k)[:,None]); m.append(ribbons(X,dd,norm(Z+rng.normal(0,.3,(k,3))),l,.024,layer=LIB('arau'),tint=tint(rng,k,.13,.05),trans=.25,rough=.5,under=1.1,nu=2,nv=7,curl=rng.uniform(-.5,-.1,k),fold=-.35,sweep=-.25*sd))
    return merge(m)
@atlas
def araucaria():
    a=Atlas('araucaria',2048,1024,1024); r=np.random.default_rng(23); a.add('spray0',arau_branch(r,2.2,46,.46)); a.add('spray1',arau_branch(r,2.1,42,.44)); a.add('spray2',arau_branch(r,1.5,32,.40)); a.add('side',arau_branch(r,2.1,28,.40),R=rot([[0,1,0]],[math.radians(78)])[0]); 
    m=[tube([(0,0,0),(0,.9,0)],(.018,.006),6,tint=(.12,.11,.06))]
    for j in range(5):
        for i in range(6): az=2*np.pi*i/6+j*.5; d=norm(np.array([math.cos(az),.55,math.sin(az)])); m.append(xform(arau_branch(r,.5*(1.1-j*.17),12,.16),np.stack([np.cross(d,orth(np.array([[0,1.,0]]),d[None])[0]),d,orth(np.array([[0,1.,0]]),d[None])[0]],1),(0,.18*j+.05,0)))
    a.add('top',merge(m)); return a.build()
def banana_leaf(rng,L=1.9,W=.56,tears=9,old=0.,pet=.35):
    P=curve((0,0,0),(0,1,0),L+pet,16,wob=.015,rng=rng,up=Z); m=[tube(P,np.r_[np.full(3,.022),np.linspace(.020,.004,len(P)-3)],7,tint=(.20,.25,.07) if old<.5 else (.24,.19,.08),trans=.4,rough=.4)]; k=64; t=np.linspace(pet/(L+pet),.995,k); X,D=interp_path(P,t); u=(t-t[0])/(t[-1]-t[0]); hw=W/2*np.clip(np.sin(np.pi*np.clip(u*.90+.06,0,1))**.55,.12,1)
    for sd in(1,-1):
        cut=np.sort(rng.integers(4,k-3,tears)); g=np.searchsorted(cut,np.arange(k),side='right'); az=np.radians(78-24*u**2)+rng.normal(0,.10,tears+1)[g]; dz=rng.normal(-.05,.22,tears+1)[g]; dd=norm(np.cos(az)[:,None]*D+np.sin(az)[:,None]*np.array([sd,0,0])+Z*dz[:,None]); w=(L/k)*1.45/np.maximum(np.sin(az),.4); dead=(rng.random(tears+1)<old)[g]; c=tint(rng,k,.035,.02)*tint(rng,tears+1,.10,.05)[g]
        m.append(ribbons(X,dd,norm(Z+np.array([0,0,0])),hw*rng.uniform(.96,1.0,tears+1)[g],w,layer=np.where(dead,LIB('banold'),LIB('ban')),tint=c,trans=np.where(dead,.3,1.),rough=.38,under=1.3,nu=1,nv=6,curl=rng.uniform(.2,.9,tears+1)[g],fold=0.))
    return merge(m)
@atlas
def banana():
    a=Atlas('banana',2048,1024,1024); r=np.random.default_rng(24); a.add('leaf0',banana_leaf(r,1.9,.58,4)); a.add('leaf1',banana_leaf(r,1.85,.54,12,.08)); a.add('leaf2',banana_leaf(r,1.7,.50,18,.35)); a.add('dead',banana_leaf(r,1.5,.34,14,1.),res=.8); 
    a.add_image('stem',*stem_paint(r),(0,.55)); return a.build()
def stem_paint(rng,w=256,h=1024):
    """banana pseudostem: overlapping sheaths, wax, dry fibres. returns rgb,a,nrm,rough,trans"""
    from leaves import fbm; n=fbm(5,2,(h,w),4,.25); f=fbm(6,26,(h,w),3,.06); y=np.linspace(0,1,h)[:,None]; x=np.linspace(0,1,w)[None]; sh=np.zeros((h,w),np.float32); ed=np.zeros((h,w),np.float32)
    for i in range(7): c=rng.uniform(0,1); sl=rng.uniform(-.25,.25); d=((x-c-sl*(y-.5)+.5)%1)-.5; ed=np.maximum(ed,np.exp(-(d/.008)**2)*rng.uniform(.4,1)); sh+=np.where(d>0,np.exp(-d/.10),0)*rng.uniform(.1,.35)
    b=np.clip(.5+.35*n+.2*f-.7*y+.25,0,1)[...,None]; c=np.array([.165,.20,.065])*(1-b)+np.array([.17,.105,.052])*b; c=c*np.exp(.16*f-.55*sh*0.6)[...,None]*(1-.55*ed[...,None]); from leaves import hnorm; return np.clip(c,0,1).astype(np.float32),np.ones((h,w),np.float32),hnorm(.6*f+sh*-1.5-ed,2.),np.clip(.5+.1*n,0,1),np.zeros((h,w),np.float32)
# ------------------------------------------------------------------ shrubs and climbers
def bract(rng,c,axis,col,s=1.):
    m=[corolla(rng,c,axis,.034*s,[f'br_{col}'],n=3,open=48,wl=.80,curl=.35,wave=.07,fold=.12,tv=.10,under=1.1,nu=3,nv=4)]; ax=norm(axis)
    for i in range(3):      # three florets per bract triple, most of them closed
        d=norm(ax+rng.normal(0,.22,3)); e=np.asarray(c)+d*.018*s; m.append(tube([c,e],.0010*s,4,tint=(.30,.05,.12) if col=='mag' else (.35,.22,.08),id=2))
        if rng.random()<.22: m.append(corolla(rng,e,d,.0036*s,['br_eye'],n=5,open=75,wl=.8,nu=1,nv=2,curl=.2))
    return merge(m)
def boug_twig(rng,col,L=.42,ns=5,fl=.75,n=9):
    def f(P,k):
        m=[leafy(rng,P,['boug0','boug1','boug2','boug3'],(.038,.062),(.62,.74),.030,ang=(45,80),pitch=(-30,35),r=(.0018,.001),stem=(.16,.12,.07),curl=(.0,.5),fold=(.05,.3),roll=35,rough=.5,under=1.25,tipn=2,petiole=.22,tv=.13)]
        if rng.random()<fl or k==0 and fl>0:
            for q in rng.uniform(.25,1.,int(n*rng.uniform(.6,1.3))): X,D=interp_path(P,[q]); c=X[0]+np.array([rng.normal(0,.026),rng.normal(0,.024),.012+abs(rng.normal(0,.022))]); m.append(bract(rng,c,norm(np.array([rng.normal(0,.5),rng.normal(.1,.45),1.])),col,rng.uniform(.8,1.12)))
        return merge(m)
    return branched(rng,L,ns,f,side_len=(.35,.6),ang=(30,55),r=(.004,.0016),stem=(.17,.13,.08))
@atlas
def bougainvillea():
    a=Atlas('bougainvillea',2048,1024,1024); r=np.random.default_rng(30)
    for c in('mag','org','wht'): a.add(f'{c}0',boug_twig(r,c,.42,6,.95,15)); a.add(f'{c}1',boug_twig(r,c,.38,5,.7,11))
    a.add('leaf0',boug_twig(r,'mag',.42,7,0)); a.add('leaf1',boug_twig(r,'mag',.38,6,0))
    for c in('mag','org','wht'): a.add(f'bough_{c}',bough(r,lambda q:boug_twig(q,c,.32,4,.75,10),11,R=.5),res=.42,ao=64)
    return a.build()
def hib_flower(rng,c,axis,s=1.):
    ax=norm(axis); m=[corolla(rng,c,ax,.062*s,['pet_hib'],n=5,open=62,wl=.92,curl=.75,wave=.09,fold=.05,nu=4,nv=6,sweep=.15)]; A=curve(np.asarray(c),ax,.058*s,6,wob=.05,rng=rng,droop=.15); m.append(tube(A,.0017*s,5,tint=(.60,.10,.05),id=2)); 
    for q in interp_path(A,rng.uniform(.5,1,34))[0]: m.append(sphere(q+norm(rng.normal(0,1,3))*.0048*s,.0011*s,(.75,.52,.08),5,.6))
    for i in range(5): m.append(sphere(A[-1]+ax*.004*s+rng.normal(0,.0032*s,3),.0015*s,(.62,.03,.02),5,.5))
    return merge(m)
def hib_twig(rng,fl=0,L=.36,ns=4):
    f=lambda P,k:leafy(rng,P,['hib0','hib1','hib2'],(.062,.095),(.62,.72),.027,ang=(42,74),pitch=(-28,30),r=(.0023,.0012),stem=(.15,.13,.08),curl=(.15,.7),fold=(.1,.35),roll=32,rough=.33,under=1.45,tipn=3,petiole=.26,droop=.1,tv=.12); m=[branched(rng,L,ns,f,side_len=(.4,.65),ang=(30,55),r=(.0045,.002),stem=(.17,.14,.09))]
    for i in range(fl): m.append(hib_flower(rng,(rng.uniform(-.10,.10),L*rng.uniform(.35,.95),.065),norm(np.array([rng.normal(0,.35),rng.normal(.1,.3),1.])),rng.uniform(.88,1.08)))
    return merge(m)
@atlas
def hibiscus():
    a=Atlas('hibiscus',2048,1024,1024); r=np.random.default_rng(31); a.add('twig0',hib_twig(r,0,.38,6)); a.add('twig1',hib_twig(r,0,.36,5)); a.add('flow0',hib_twig(r,1,.36,5)); a.add('flow1',hib_twig(r,2,.36,5)); a.add('bloom',hib_flower(r,(0,0,0),(0,.1,1),1.),res=1.4); a.add('bough0',bough(r,lambda q:hib_twig(q,1 if q.random()<.7 else 0,.28,3),12,R=.5),res=.45); a.add('bough1',bough(r,lambda q:hib_twig(q,0,.28,3),12,R=.5),res=.45); return a.build()
def dur_twig(rng,kind='green',L=.30,ns=6,fl=0,fr=0):
    nm={'green':['dur0','dur1','dur2'],'gold':['durg0','durg1','dur2']}[kind]; p=None if kind=='green' else [.45,.4,.15]
    f=lambda P,k:leafy(rng,P,nm,(.028,.046),(.52,.62),.013,ang=(40,70),pitch=(-30,35),phyl='opp',r=(.0016,.0009),stem=(.16,.14,.08),curl=(.0,.5),fold=(.1,.4),roll=35,rough=.45,under=1.35,tipn=3,p=p,tv=.13); m=[branched(rng,L,ns,f,side_len=(.35,.6),ang=(30,55),r=(.003,.0013),stem=(.18,.15,.10))]
    for i in range(fl):
        A=curve((rng.uniform(-.08,.08),L*rng.uniform(.55,.9),.03),(rng.normal(0,.6),.6,.5),.09,6,droop=.6,wob=.15,rng=rng); m.append(tube(A,.0008,4,tint=(.12,.12,.05)))
        for q in interp_path(A,np.linspace(.15,1,18))[0]: m.append(corolla(rng,q+rng.normal(0,.004,3),norm(np.array([rng.normal(0,.8),rng.normal(0,.6),1.])),.0068,['pet_dur'],n=5,open=80,wl=.85,nu=1,nv=2,curl=.3))
    for i in range(fr):
        A=curve((rng.uniform(-.09,.09),L*rng.uniform(.4,.85),.035),(rng.normal(0,.6),-.1,.5),.10,6,droop=.5,wob=.15,rng=rng,up=Y); m.append(tube(A,.0008,4,tint=(.12,.12,.05))); m+=[sphere(q+norm(rng.normal(0,1,3))*.006,rng.uniform(.0036,.0048),np.array([.62,.30,.02])*rng.uniform(.8,1.2),6,.3) for q in interp_path(A,np.linspace(.12,1,17))[0]]
    return merge(m)
@atlas
def shrub_a():
    a=Atlas('shrub_a',2048,1024,1024); r=np.random.default_rng(32); a.add('green0',dur_twig(r,'green',.30,8)); a.add('green1',dur_twig(r,'green',.28,7,fl=3)); a.add('green2',dur_twig(r,'green',.28,7,fr=3)); a.add('gold0',dur_twig(r,'gold',.28,8)); a.add('gold1',dur_twig(r,'gold',.26,7)); a.add('bough_green',bough(r,lambda q:dur_twig(q,'green',.22,5,fl=1 if q.random()<.3 else 0),13,R=.38),res=.5); a.add('bough_gold',bough(r,lambda q:dur_twig(q,'gold',.22,5),13,R=.38),res=.5); return a.build()
def teco_twig(rng,fl=0,k=6,L=.20):
    P=curve((0,0,0),(rng.normal(0,.08),1,0),L,6,wob=.1,rng=rng,up=Z); m=[tube(P,np.linspace(.0026,.0016,len(P)),5,tint=(.14,.12,.07))]
    for i in range(k):
        X,D=interp_path(P,[.06+.86*i/k])
        for sd in(1,-1): a=sd*math.radians(rnd(rng,40,72)); m.append(pinnate(rng,X[0],D[0]*math.cos(a)+np.array([math.sin(a),0,0])+Z*rng.normal(.05,.32),norm(Z+rng.normal(0,.3,3)),rnd(rng,.075,.105),4,['cap0','cap1','cap2'],.027,.66,ang=62,droop=.3,r=.0009,t0=.2,vee=.1,rough=.36,under=1.35,nu=2,nv=3,curl=(.0,.4),fold=(.05,.3)))
    for i in range(fl):
        c=P[-1]+np.array([rng.normal(0,.05),rng.normal(0,.05),.03]); ax=norm(np.array([c[0]*6,.5+rng.normal(0,.3),.6]))
        for j in range(9): d=norm(ax+rng.normal(0,.55,3)); m.append(trumpet(rng,c+d*.008,d,.040,.0085,(.70,.155,.012),['pet_cap'],bell=.30,curl=1.5)); e=c+d*.05; m.append(tube([e,e+d*.012+Y*.004],.0007,3,tint=(.55,.18,.03),id=2))
    return merge(m)
@atlas
def shrub_b():
    a=Atlas('shrub_b',2048,1024,1024); r=np.random.default_rng(33); a.add('twig0',teco_twig(r,0,7,.22)); a.add('twig1',teco_twig(r,0,6,.20)); a.add('flow0',teco_twig(r,1,6,.20)); a.add('flow1',teco_twig(r,2,6,.20)); a.add('bough0',bough(r,lambda q:teco_twig(q,1 if q.random()<.75 else 0,5,.16),14,R=.40),res=.5); a.add('bough1',bough(r,lambda q:teco_twig(q,0,5,.16),14,R=.40),res=.5); return a.build()
def sprig_mat(rng,w=.6,h=.6,n=420,names=tuple(f'sprig{i}' for i in range(6)),l=(.09,.13),asp=.42):
    """dense clipped foliage seen face-on"""
    p=np.stack([rng.uniform(-w/2,w/2,n),rng.uniform(0,h,n),rng.uniform(-.10,.0,n)],1); az=rng.uniform(-1.25,1.25,n); d=np.stack([np.sin(az),np.cos(az),rng.uniform(.2,1.4,n)],1); L=rng.uniform(*l,n); return ribbons(p-norm(d)*(L*.5)[:,None],d,norm(Z*1.+rng.normal(0,.5,(n,3))+Y*.4),L,L*asp*rng.uniform(.9,1.15,n),layer=pick(rng,list(names),n),tint=tint(rng,n,.18,.05),trans=.8,rough=.42,under=1.3,nu=2,nv=4,curl=rng.uniform(-.2,.5,n),fold=rng.uniform(-.1,.3,n))
@atlas
def hedge():
    a=Atlas('hedge',2048,1024,1024); r=np.random.default_rng(34); a.add('mat0',sprig_mat(r,.62,.62,640),box=(-.25,.25,.05,.55)); a.add('mat1',sprig_mat(r,.62,.62,640),box=(-.25,.25,.05,.55))
    for i in range(3): m=[]; [m.append(ribbons((r.normal(0,.012),r.uniform(0,.04),r.normal(0,.01)),(r.normal(0,.42),1,r.normal(.1,.35)),Z+r.normal(0,.35,3),l:=r.uniform(.10,.15),l*.42,layer=pick(r,[f'sprig{q}' for q in range(6)],1),tint=tint(r,1,.15),trans=.9,rough=.42,nu=2,nv=5,curl=r.uniform(0,.5),fold=.15)) for _ in range(9)]; a.add(f'twig{i}',merge(m))
    return a.build()
