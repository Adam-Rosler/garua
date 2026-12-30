"""Stock: real 3-D product geometry with atlas labels, used by shelves, fridges, bars, kiosks, carts."""
from kit import *
FLAT=[False]
PROBE=[None]; _INF={}
LITE=[False]     # inside shelf rows: cheaper bottles (opaque coloured body, simplified profile)
def dp(p,e):
    """Douglas-Peucker on [(r,h)]"""
    if len(p)<3: return p
    a,b=np.array(p[0]),np.array(p[-1]); d=b-a; n=np.linalg.norm(d); q=np.array(p); k=np.abs(d[0]*(q[:,1]-a[1])-d[1]*(q[:,0]-a[0]))/n if n>1e-9 else np.linalg.norm(q-a,axis=1); i=int(np.argmax(k)); return dp(p[:i+1],e)[:-1]+dp(p[i:],e) if k[i]>e else [p[0],p[-1]]
def card(key,x,y,z,w,h,ry=0,u=(0,1),body=None,bw=None,by=(0,1),d=.03):
    """far LOD of a product: label card (and body silhouette) facing +z"""
    if PROBE[0] is not None: PROBE[0].update(key=key,u=u,by=by); return
    m,(u0,v0,u1,v1)=rect(key) if key else (None,(0,0,1,1))
    with at(x,y,z,ry=ry):
        if body: bw=bw or w; dq(body,(0,h/2,d),bw,h,'+z',off=0)
        if key: a,b=by; emit(m,[(-w/2,h*a,d+.001),(w/2,h*a,d+.001),(w/2,h*b,d+.001),(-w/2,h*b,d+.001)],[(0,0,1)]*4,[(u0+(u1-u0)*u[0],v1),(u0+(u1-u0)*u[1],v1),(u0+(u1-u0)*u[1],v0),(u0+(u1-u0)*u[0],v0)],[(0,1,2),(0,2,3)],raw=True)
def can(key,x,y,z,r=.033,h=.122,ry=0,top='steel_smooth',s=14):
    """drinks / food can with full wrap label"""
    if FLAT[0]: return card(key,x,y,z,r*1.8,h,ry,(.25,.75),d=r*.6)
    m,rc=rect(key); 
    with at(x,y,z,ry=ry):
        lathe((m),[(r,.006),(r,h-.008)],s,raw=rc,mn=6)
        if L()<2: lathe(top,[(0,.003),(r*.8,.003),(r*.86,0),(r,.006)],s,mn=6,g=False); lathe(top,[(r,h-.008),(r*.90,h),(r*.86,h-.003),(0,h-.004)],s,mn=6,g=False)
        else: lathe(top,[(r,h-.008),(0,h-.004)],s,mn=6,g=False)
def tin(key,x,y,z,r=.05,h=.05,**k): can(key,x,y,z,r,h,**k)
BOT={ # profile (r,h) normalised to total height 1; label band y0,y1
 'beer':([(.0,.0),(.105,.0),(.115,.02),(.115,.55),(.105,.64),(.055,.78),(.045,.86),(.043,.955),(.050,.965),(.050,.985),(.043,1.)],(.14,.46)),
 'wine':([(.0,.0),(.115,.0),(.125,.02),(.125,.60),(.115,.68),(.055,.76),(.047,.82)],(.16,.46)),
 'spirit':([(.0,.0),(.135,.0),(.145,.02),(.145,.62),(.13,.70),(.06,.78),(.052,.84),(.052,.92)],(.14,.50)),
 'square':([(.0,.0),(.16,.0),(.17,.02),(.17,.58),(.15,.66),(.07,.72),(.06,.78),(.06,.90)],(.12,.48)),
 'pet':([(.0,.02),(.09,.0),(.125,.03),(.13,.12),(.122,.20),(.13,.30),(.13,.58),(.118,.70),(.07,.84),(.048,.90),(.048,.93)],(.32,.58)),
 'pet2':([(.0,.02),(.12,.0),(.155,.03),(.16,.10),(.15,.16),(.16,.24),(.16,.60),(.14,.72),(.08,.86),(.05,.91),(.05,.94)],(.26,.56)),
 'oil':([(.0,.0),(.13,.0),(.14,.02),(.14,.20),(.125,.30),(.14,.40),(.14,.66),(.12,.76),(.06,.86),(.05,.90)],(.42,.66)),
 'jug':([(.0,.0),(.16,.0),(.17,.03),(.17,.60),(.15,.74),(.075,.86),(.07,.90)],(.12,.52)),
 'lotion':([(.0,.0),(.13,.0),(.14,.02),(.14,.70),(.12,.80),(.05,.84),(.05,.88)],(.12,.66)),
 'sauce':([(.0,.0),(.14,.0),(.15,.02),(.15,.50),(.12,.70),(.07,.86),(.06,.90)],(.12,.48)),
 'jar':([(.0,.0),(.30,.0),(.33,.03),(.33,.72),(.29,.80),(.29,.84)],(.16,.66))}
def bottle(kind,key,x,y,z,h,glass='glass_bottle#2c5a34',cap='metal_dark',liq=None,wrap=False,s=12,ry=0,frac=.42,fill=.72):
    """h = total height. key: front label item (part wrap `frac` of circumference) or 'w_' wrap item for full wrap"""
    if FLAT[0]:
        (P,(a,b)),full=BOT[kind],bool(key) and ':w_' in key; rm=max(r for r,_ in P)*h; g_=glass.split('#')[-1] if '#' in glass else '9aa5a0'; g_=liq.lstrip('#') if liq else g_
        if PROBE[0] is not None: PROBE[0].update(col='plastic_gloss#'+g_,cap=('plastic_gloss#'+g_) if kind in('beer','wine') else cap)
        else:
          with at(x,y,z,ry=ry): dq('plastic_gloss#'+g_,(0,h*.35,rm*.5),rm*1.85,h*.70,'+z',off=0); dq(('plastic_gloss#'+g_) if kind in('beer','wine') else cap,(0,h*.85,rm*.5),rm*.8,h*.30,'+z',off=0)
        return card(key,x,y,z,rm*1.8 if full else rm*1.5,h,ry,(.27,.73) if full else (.1,.9),by=(a,b),d=rm*.6) if key else None
    if kind=='wine': fill=.80
    P,(a,b)=BOT[kind]; pr=[(r*h,v*h) for r,v in P]; top=pr[-1]; lite=LITE[0]
    if lite:
        pr=dp(pr[1:],.0032); s=min(s,10)
        if glass.startswith('glass') and liq and not (glass=='glass_clear' or glass.split('#')[-1] in('cfe6ee','dfeaf2')): glass='plastic_gloss'+(liq if kind in('beer','wine') else '#'+glass.split('#')[-1]) if False else 'plastic_gloss'+liq; liq=None
    with at(x,y,z,ry=ry):
        if L()<2 or not glass.startswith('glass'): lathe(glass,pr,s,crease=40,mn=6,g=False)
        else: lathe('plastic_gloss'+('#'+glass.split('#')[1] if '#' in glass else (liq or '#c4cecb') if glass=='glass_clear' else '#2c5a34'),pr,s,crease=40,mn=6,g=False)
        if liq and L()<2:
            Q=[(max(0,r*.93),max(v,.012)) for r,v in P if v<=fill and r>0]; Q.append((Q[-1][0],fill)); Q=dp(Q,.02) if lite else Q; Q.append((0,fill)); lathe('plastic_gloss'+liq,[(r*h,v*h) for r,v in Q],max(8,s-3),crease=60,mn=6,g=False)
        rr=np.interp((a+b)/2,[p[1] for p in P[1:]],[p[0] for p in P[1:]])*h+.0006
        if key:
            m,rc=rect(key); full=':w_' in key
            if full: lathe(m,[(rr,a*h),(rr,b*h)],s,raw=rc,mn=6)
            else: q=max(6,int(s*frac)); rr*=fat(seg(s,6))/math.cos(PI*frac/seg(q,3)); lathe(m,[(rr,a*h),(rr,b*h)],q,raw=rc,a0=-180*frac,a1=180*frac,mn=3)      # clears the corners of the body
        if L()<2:
            r,v=top; ch=h*(.055 if kind in('wine','beer') else .075)
            if lite and kind not in('wine','jar'): (lathe(cap,[(.057*h,.965*h),(.054*h,1.004*h),(0,1.006*h)],8,mn=5,g=False) if kind=='beer' else lathe(cap,[(r*1.13,v-ch*.35),(r*1.10,v+ch),(0,v+ch)],8,mn=5,g=False)); return
            if kind=='wine': lathe(cap,[(.053*h,.80*h),(.056*h,.81*h),(.056*h,1.0*h),(.05*h,1.004*h),(0,1.004*h)],s,mn=6,g=False)
            elif kind=='beer': lathe(cap,[(.056*h,.962*h),(.058*h,.972*h),(.054*h,1.004*h),(0,1.008*h)],s,mn=6,g=False)
            elif kind=='jar': lathe(cap,[(r*1.06,v-.02*h),(r*1.09,v),(r*1.09,v+.13*h),(r*1.0,v+.16*h),(0,v+.16*h)],s,mn=6,g=False)
            else: lathe(cap,[(r*1.10,v-ch*.35),(r*1.16,v-ch*.3),(r*1.14,v+ch*.9),(r*1.0,v+ch),(0,v+ch)],s,mn=6,g=False)
        else:       # far: the closure stays, otherwise the bottle gets shorter
            r,v=top; ch=h*(.055 if kind in('wine','beer') else .075); q,c0,c1=(.057*h,.80*h,1.004*h) if kind=='wine' else (.058*h,.962*h,1.006*h) if kind=='beer' else (r*1.09,v-.02*h,v+.16*h) if kind=='jar' else (r*1.14,v-ch*.35,v+ch)
            with keep(): lathe(cap,[(q,c0),(q,c1),(0,c1)],s,mn=5,g=False)
def pouch(key,x,y,z,w=.17,h=.24,d=.06,ry=0,rx=0,rz=0):
    """pillow bag standing: front label both sides"""
    if FLAT[0]: return card(key,x,y,z,w*.95,h,ry,d=d*.4)
    m,(u0,v0,u1,v1)=rect(key)
    with at(x,y+h/2,z,ry=ry,rx=rx,rz=rz):
        nu,nv=(5,6) if L()==0 else ((3,4) if L()==1 else (1,1)); u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1),indexing='ij'); b=(np.clip(1-(2*u-1)**2,0,1)*np.clip(1-(2*v-1)**4,0,1))**.55; se=np.clip(1-(2*v-1)**2*.10,0,1); j=rng().normal(0,.0022,u.shape)*(b>0)
        for s_ in(1,-1):
            X=np.stack([(u-.5)*w*se*s_,(v-.5)*h,s_*(b*d/2+j+.0006)],-1).reshape(-1,3); F=grid_f(nu+1,nv+1); emit(m,X,mnormals(X,F),np.c_[(u0+(u1-u0)*u).ravel(),(v1+(v0-v1)*v).ravel()],F,raw=True)
def bag(key,x,y,z,w=.13,h=.19,d=.075,ry=0):
    """flat-bottom paper / plastic bag with folded top"""
    if FLAT[0]: return card(key,x,y,z,w,h,ry,d=d*.45)
    m,(u0,v0,u1,v1)=rect(key); W,D=w/2,d/2; hb=h*.80
    with at(x,y,z,ry=ry):
        q=[]
        for s_ in(1,-1): q.append(([(-W*s_,0,D*s_),(W*s_,0,D*s_),(W*s_,hb,D*s_*.92),(-W*s_,hb,D*s_*.92)],(0,.02,s_),(0,.2,1,1))); q.append(([(-W*s_,hb,D*s_*.92),(W*s_,hb,D*s_*.92),(W*.97*s_,h,.004*s_),(-W*.97*s_,h,.004*s_)],(0,.35,.93*s_),(0,0,1,.2)))
        V=[];N=[];U=[];F=[]
        for i,(p,n,(a,b,c,e)) in enumerate(q): V+=p; n=np.array(n)/np.linalg.norm(n); N+=[n]*4; U+=[(u0+(u1-u0)*a,v0+(v1-v0)*e),(u0+(u1-u0)*c,v0+(v1-v0)*e),(u0+(u1-u0)*c,v0+(v1-v0)*b),(u0+(u1-u0)*a,v0+(v1-v0)*b)]; F+=[(i*4,i*4+1,i*4+2),(i*4,i*4+2,i*4+3)]
        emit(m,V,N,U,F,raw=True); a_=rect(key+'.s')[1] if key.split(':')[1]+'.s' in M.atlas(key.split(':')[0]) else (u0,v0,u0+(u1-u0)*.12,v1); V=[];N=[];U=[];F=[]
        for i,s_ in enumerate((1,-1)): V+=[(W*s_,0,D*s_),(W*s_,0,-D*s_),(W*s_,hb,-D*s_*.92),(W*s_,hb,D*s_*.92),(W*.97*s_,h,0)]; N+=[(s_,0,0)]*5; U+=[(a_[0],a_[3]),(a_[2],a_[3]),(a_[2],a_[1]+(a_[3]-a_[1])*.2),(a_[0],a_[1]+(a_[3]-a_[1])*.2),((a_[0]+a_[2])/2,a_[1])]; F+=[(i*5,i*5+1,i*5+2),(i*5,i*5+2,i*5+3),(i*5+3,i*5+2,i*5+4)]
        emit(m,V,N,U,F,raw=True)
def spray(key,x,y,z,r=.028,h=.21,cap='plastic#d8d8d8',s=14): m,rc=rect(key); 
def aerosol(key,x,y,z,r=.027,h=.20,cap='plastic_gloss#d1201a',s=14):
    if FLAT[0]: return card(key,x,y,z,r*1.8,h,0,(.25,.75),d=r*.6)
    m,rc=rect(key)
    with at(x,y,z): lathe(m,[(r,.004),(r,h*.80)],s,raw=rc,mn=6); lathe('steel_smooth',[(0,0),(r,.004)],s,mn=6,g=False) if L()==0 else None; lathe(cap,[(r,h*.80),(r*.93,h*.84),(r*.93,h),(r*.8,h+.004),(0,h+.004)],s,mn=6,g=False)
# id -> (fn, args, facing width, depth, height)
C=lambda k,w,h,d: (lambda x,y,z,ry=0: card(k,x,y,z,w,h,ry,d=d/2) if FLAT[0] else pbox(k,w,h,d,x,y,z,ry),w,d,h)
STOCK={
'food':{'arroz':(lambda x,y,z,ry=0: bag('a_food:arroz',x,y,z,.13,.19,.07,ry),.135,.075,.19),'fideos':(lambda x,y,z,ry=0: bag('a_food:fideos',x,y,z,.11,.21,.05,ry),.115,.055,.21),'avena':C('a_food:avena',.13,.19,.06),'cereal':C('a_food:cereal',.19,.27,.06),'gall':C('a_food:gall',.17,.075,.05),'choco':C('a_food:choco',.075,.125,.02),
 'gelat':C('a_food:gelat',.08,.11,.03),'te':C('a_food:te',.12,.105,.065),'harina':(lambda x,y,z,ry=0: bag('a_food:harina',x,y,z,.11,.17,.07,ry),.115,.075,.17),'azucar':(lambda x,y,z,ry=0: bag('a_food:azucar',x,y,z,.11,.165,.07,ry),.115,.075,.165),'lenteja':(lambda x,y,z,ry=0: bag('a_food:lenteja',x,y,z,.11,.16,.05,ry),.115,.055,.16),
 'papi':(lambda x,y,z,ry=0: pouch('a_food:papi',x,y,z,.17,.23,.065,ry),.175,.07,.23),'chifle':(lambda x,y,z,ry=0: pouch('a_food:chifle',x,y,z,.17,.23,.065,ry),.175,.07,.23),'camote':(lambda x,y,z,ry=0: pouch('a_food:camote',x,y,z,.17,.23,.065,ry),.175,.07,.23),'sopa':(lambda x,y,z,ry=0: pouch('a_food:sopa',x,y,z,.13,.16,.05,ry),.135,.055,.16),
 'paneton':C('a_food:paneton',.19,.19,.19),'atun':(lambda x,y,z,ry=0: can('a_food:w_atun',x,y,z,.042,.036),.088,.088,.036),'leche':(lambda x,y,z,ry=0: can('a_food:w_leche',x,y,z,.037,.10),.078,.078,.10),'cafe':(lambda x,y,z,ry=0: can('a_food:w_cafe',x,y,z,.05,.14,top='plastic_gloss#3a2416'),.104,.104,.14),'duraz':(lambda x,y,z,ry=0: can('a_food:w_duraz',x,y,z,.05,.115),.104,.104,.115),
 'merm':(lambda x,y,z,ry=0: bottle('jar','a_food:w_merm',x,y,z,.115,'glass_clear','brass',liq='#7a1424',fill=.74),.08,.08,.115),'salsa':(lambda x,y,z,ry=0: bottle('sauce','a_food:w_salsa',x,y,z,.20,'plastic_gloss#a8140f','plastic_gloss#f0f0ec'),.066,.066,.21),'aceite':(lambda x,y,z,ry=0: bottle('oil','a_food:w_aceite',x,y,z,.27,'glass_bottle#e8c24a','plastic_gloss#f0c81a',liq='#d9a21a',fill=.74),.08,.08,.28)},
'drinks':{'lucuma':(lambda x,y,z,ry=0: can('a_drinks:w_lucuma',x,y,z),.069,.069,.122),'chicha':(lambda x,y,z,ry=0: can('a_drinks:w_chicha',x,y,z),.069,.069,.122),'garza':(lambda x,y,z,ry=0: can('a_drinks:w_garza',x,y,z),.069,.069,.122),'voltaje':(lambda x,y,z,ry=0: can('a_drinks:w_voltaje',x,y,z,.027,.165),.057,.057,.165),'tonica':(lambda x,y,z,ry=0: can('a_drinks:w_tonica',x,y,z,.028,.135),.059,.059,.135),
 'agua':(lambda x,y,z,ry=0: bottle('pet','a_drinks:w_agua',x,y,z,.225,'glass_bottle#cfe6ee','plastic_gloss#1c74c4',liq='#b9d6dc'),.062,.062,.235),'lucuma_b':(lambda x,y,z,ry=0: bottle('pet2','a_drinks:w_lucuma_b',x,y,z,.31,'glass_bottle#f0c060','plastic_gloss#7a2d10',liq='#d9871a'),.102,.102,.32),'chicha_b':(lambda x,y,z,ry=0: bottle('pet2','a_drinks:w_chicha_b',x,y,z,.31,'glass_bottle#8a4a80','plastic_gloss#ffe14a',liq='#3a0c30'),.102,.102,.32),
 'iso':(lambda x,y,z,ry=0: bottle('pet','a_drinks:w_iso',x,y,z,.215,'glass_bottle#ffb070','plastic_gloss#f0f0ec',liq='#e8661a'),.060,.060,.225),'yogur':(lambda x,y,z,ry=0: bottle('jug','a_drinks:w_yogur',x,y,z,.215,'plastic_gloss#f6eef0','plastic_gloss#e0486a'),.076,.076,.225),'jugo':C('a_drinks:jugo',.09,.195,.065),'leche_tp':C('a_drinks:leche_tp',.09,.195,.065),
 'garza_l':(lambda x,y,z,ry=0: bottle('beer','a_drinks:garza_l',x,y,z,.275,'glass_bottle#5a3210','brass',liq='#4a2408'),.066,.066,.28),'garza_n':(lambda x,y,z,ry=0: bottle('beer','a_drinks:garza_n',x,y,z,.275,'glass_bottle#3a1c08','brass',liq='#1c0c04'),.066,.066,.28),
 'vino_a':(lambda x,y,z,ry=0: bottle('wine','a_drinks:vino_a',x,y,z,.305,'glass_bottle#26361c','lacquer#5a1420',liq='#1a0608'),.08,.08,.31),'vino_b':(lambda x,y,z,ry=0: bottle('wine','a_drinks:vino_b',x,y,z,.305,'glass_bottle#6a7a3a','lacquer#d9c48a',liq='#a89a3a'),.08,.08,.31),'pisco_a':(lambda x,y,z,ry=0: bottle('spirit','a_drinks:pisco_a',x,y,z,.29,'glass_clear','cork',liq='#c9d3cf',fill=.6),.09,.09,.29),'pisco_b':(lambda x,y,z,ry=0: bottle('spirit','a_drinks:pisco_b',x,y,z,.29,'glass_clear','metal_dark',liq='#cdd6d2',fill=.6),.09,.09,.29),
 'ron':(lambda x,y,z,ry=0: bottle('spirit','a_drinks:ron',x,y,z,.28,'glass_bottle#d99a4a','brass',liq='#7a3c0c',fill=.6),.088,.088,.28),'whisky':(lambda x,y,z,ry=0: bottle('square','a_drinks:whisky',x,y,z,.27,'glass_bottle#e0a860','metal_dark',liq='#8a4a10',fill=.55,s=8),.098,.098,.27),'gin':(lambda x,y,z,ry=0: bottle('spirit','a_drinks:gin',x,y,z,.27,'glass_bottle#9ad0c8','cork',liq='#8cc0b8',fill=.58),.086,.086,.27),'vodka':(lambda x,y,z,ry=0: bottle('spirit','a_drinks:vodka',x,y,z,.295,'glass_clear','steel_smooth',liq='#d5dcdc',fill=.6),.09,.09,.295),'licor':(lambda x,y,z,ry=0: bottle('wine','a_drinks:licor',x,y,z,.29,'glass_bottle#8a3048','brass',liq='#4a0818'),.078,.078,.29)},
'pharmacy':{**{k:C('a_pharma:'+k,w,h,d) for k,w,h,d in(('dolorin',.12,.062,.025),('resfri',.12,.067,.045),('gastro',.115,.066,.03),('vitac',.115,.06,.05),('alerg',.12,.062,.02),('mialg',.12,.067,.028),('sueno',.115,.066,.03),('omega',.115,.06,.055),('curas',.12,.062,.04),('tosin',.12,.067,.05),('calcio',.115,.066,.055),('bebe',.115,.06,.045),('dentif',.19,.045,.038))},
 'solmar':(lambda x,y,z,ry=0: bottle('lotion','a_pharma:w_solmar',x,y,z,.17,'plastic#f29a1c','plastic_gloss#d1541c'),.05,.05,.17),'alcohol':(lambda x,y,z,ry=0: bottle('jug','a_pharma:w_alcohol',x,y,z,.22,'glass_bottle#dfeaf2','plastic_gloss#1f5fb0',liq='#cfdce4'),.078,.078,.23),'champu_a':(lambda x,y,z,ry=0: bottle('lotion','a_pharma:w_champu_a',x,y,z,.21,'plastic_gloss#1f8a7a','plastic_gloss#0f4a40'),.062,.062,.21),'champu_b':(lambda x,y,z,ry=0: bottle('lotion','a_pharma:w_champu_b',x,y,z,.21,'plastic_gloss#e9c8d8','plastic_gloss#c2487a'),.062,.062,.21),'jarabe':(lambda x,y,z,ry=0: bottle('jug','a_pharma:w_jarabe',x,y,z,.145,'glass_bottle#7a3a10','plastic_gloss#f4f4f0',liq='#3a1606'),.052,.052,.15),'vitam':(lambda x,y,z,ry=0: bottle('jug','a_pharma:w_vitam',x,y,z,.13,'plastic#f6f2e6','plastic#c2401a'),.048,.048,.135)},
'clean':{'deterg':(lambda x,y,z,ry=0: pouch('a_clean:deterg',x,y,z,.24,.34,.12,ry),.245,.13,.34),'jabon':C('a_clean:jabon',.09,.06,.035),'jabonropa':C('a_clean:jabonropa',.11,.065,.05),'papelh':C('a_clean:papelh',.34,.24,.20),'esponja':C('a_clean:esponja',.12,.09,.04),'bolsas':C('a_clean:bolsas',.22,.07,.06),'lejia':(lambda x,y,z,ry=0: bottle('jug','a_clean:w_lejia',x,y,z,.26,'plastic#f4f6f8','plastic_gloss#1f5fb0'),.092,.092,.27),'lavav':(lambda x,y,z,ry=0: bottle('lotion','a_clean:w_lavav',x,y,z,.24,'glass_bottle#d9ec4a','plastic_gloss#1f7a3a',liq='#b9d02a',fill=.76),.07,.07,.24),'piso':(lambda x,y,z,ry=0: bottle('jug','a_clean:w_piso',x,y,z,.28,'plastic_gloss#8a5ab8','plastic_gloss#f4f0f8'),.10,.10,.29),'vidrio':(lambda x,y,z,ry=0: trigger('a_clean:w_vidrio',x,y,z,.26,'glass_bottle#9ad0f0','#1f8ad0','#8ac8ea'),.075,.10,.27),'suaviz':(lambda x,y,z,ry=0: bottle('jug','a_clean:w_suaviz',x,y,z,.27,'plastic_gloss#f7c6d8','plastic_gloss#c2487a'),.096,.096,.28),'insect':(lambda x,y,z,ry=0: aerosol('a_clean:w_insect',x,y,z,.029,.235),.062,.062,.24),'desod':(lambda x,y,z,ry=0: aerosol('a_clean:w_desod',x,y,z,.024,.165,'plastic_gloss#9fd0e6'),.052,.052,.17),'panales':C('a_clean:pañales',.30,.22,.13),'comidagato':(lambda x,y,z,ry=0: bag('a_clean:comidagato',x,y,z,.17,.25,.08,ry),.18,.09,.25),'comidaperro':(lambda x,y,z,ry=0: bag('a_clean:comidaperro',x,y,z,.17,.25,.08,ry),.18,.09,.25)}}
def trigger(key,x,y,z,h,glass,col,liq):
    bottle('lotion',key,x,y,z,h*.86,glass,'plastic_gloss'+col,liq=liq,fill=.70)
    if L()<2:
        with at(x,y+h*.76,z): box('plastic_gloss'+col,-.012,.012,.0,.045,-.022,.05,.004); box('plastic_gloss#f0f0f0',-.007,.007,-.035,.012,.018,.032,.003)
def info(fn):
    """what an item of STOCK looks like from far: label, part of the label that faces the viewer, colour of a bottle"""
    if fn not in _INF:
        f=FLAT[0]; FLAT[0]=True; PROBE[0]={}; fn(0,0,0); _INF[fn]=PROBE[0]; PROBE[0]=None; FLAT[0]=f
    return _INF[fn]
def mass(i,xa,xb,y,za,zb,h,face=1,front=False,n=1):
    """one group of equal goods as a block (top, sides, optional front) in the colours of label or liquid: rows stay full when they are seen from the side or from above"""
    col,key=i.get('col'),i.get('key'); m,(u0,v0,u1,v1)=rect(key) if key else (None,(0,0,1,1)); H=h*(.68 if col else 1); A=M.atlas(key.split(':')[0]) if key else {}; it=key.split(':')[1] if key else ''; a,b=i.get('u',(0,1)); W=lambda p,q:(u0+(u1-u0)*p,v0,u0+(u1-u0)*q,v1)
    wrap=':w_' in (key or ''); sd=A.get(it+'.s') if not wrap and it+'.s' in A else W(0,.25) if wrap else W(0,.12); tp=A.get(it+'.t') if it+'.t' in A else (u0,v0,u1,v0+(v1-v0)*.10); f=face
    Q=[([(xa,H,za),(xb,H,za),(xb,H,zb),(xa,H,zb)],(0,1,0),tp),([(xb,0,za),(xb,0,zb),(xb,H,zb),(xb,H,za)],(1,0,0),sd),([(xa,0,zb),(xa,0,za),(xa,H,za),(xa,H,zb)],(-1,0,0),sd)]
    if front: Q.append(([(xa,0,za),(xb,0,za),(xb,H,za),(xa,H,za)],(0,0,f),W(a,b)))
    V=[];N=[];U=[];F=[]
    for j,(q,nn,(p0,q0,p1,q1)) in enumerate(Q):
        V+=[(x,y+yy,z) for x,yy,z in q]; N+=[nn]*4; U+=[(p0,q1),(p1,q1),(p1,q0),(p0,q0)]; c=np.cross(np.subtract(q[1],q[0]),np.subtract(q[2],q[0])); s=float(np.dot(c,nn))>0; F+=[(j*4,j*4+1,j*4+2),(j*4,j*4+2,j*4+3)] if s else [(j*4,j*4+2,j*4+1),(j*4,j*4+3,j*4+2)]
    if col: emit(col,V,N,np.array([(p[0]+p[2],-p[1]) for p in V]),F)
    else: emit(m,V,N,U,F,raw=True)
    if front and col and key:       # far bottles: one label band for the group
        c0,c1=i.get('by',(0,1)); w=(xb-xa)*.94; X0,X1=(xa+xb)/2-w/2,(xa+xb)/2+w/2; z=za+f*.004; V=[(X0,y+h*c0,z),(X1,y+h*c0,z),(X1,y+h*c1,z),(X0,y+h*c1,z)]; p0,q0,p1,q1=W(a,b); F=[(0,1,2),(0,2,3)] if f>0 else [(0,2,1),(0,3,2)]; emit(m,V,[(0,0,f)]*4,[(p0,q1),(p1,q1),(p1,q0),(p0,q0)],F,raw=True)
def row(cat,ids,x0,x1,y,z,depth,hmax=9,dens=1.,jit=.004,back=True,face=1,lean=False,ends=False):
    """fill a shelf from x0..x1 at height y, fronts at z (facing +z*face); returns placed count. ends: the shelf is open at its sides, the outer columns are stocked over the whole depth"""
    S_=STOCK[cat]; x=x0+.008; n0=len(K().parts); ids=[k for k in ids if S_[k][3]<=hmax+.002]      # heights are nominal, 1 cm above the closure
    if not ids: raise ValueError(f'{K().id}: nothing fits on the shelf at y {y:.2f} (clear height {hmax:.3f})')
    FLAT[0]=L()>=2; LITE[0]=True
    try:
        if L()<2: return _row(S_,ids,x,x1,y,z,depth,hmax,dens,jit,back,face,lean,ends)
        with keep(): return _row(S_,ids,x,x1,y,z,depth,hmax,dens,jit,back,face,lean,ends)
    finally:
        FLAT[0]=False; LITE[0]=False
        if L()>=2:
            for p in K().parts[n0:]: p['fix']=True      # label cards are never thinned out
def _row(S_,ids,x,x1,y,z,depth,hmax,dens,jit,back,face,lean,ends):
    import zlib
    seed=lambda *a: np.random.default_rng(zlib.crc32((K().id+','.join(f'{v:.2f}' for v in a)).encode())); gl=np.random.default_rng(zlib.crc32(f'{K().id}{x:.2f}{y:.2f}{z:.2f}{face}'.encode())); i=n=miss=0; G=[]; lod=L()
    while x<x1-.02 and miss<len(ids):       # the planogram: groups of equal goods, the same at every LOD
        it=S_[ids[i%len(ids)]]; w=it[1]; nf=max(1,int(round((.22+gl.uniform(0,.16))/w))); i+=1; X=[]
        if x+w>x1-.002: miss+=1; continue
        miss=0
        for j in range(nf):
            sk=gl.random()
            if x+w>x1-.002: break
            X.append((x,sk)); x+=w+.004
        G.append((it,X)); x+=.004
    for gi,((fn,w,d,h),X) in enumerate(G):
        d0=d+.006; full=max(1,int((depth+.004)//d0)); deep=min(full,(3 if h<.13 else 2) if back else 1); st0=1+int(hmax*.92//h>1 and h<.075); E=[False]*len(X)
        if ends and back and deep>=min(full,2):
            if gi==0: E[0]=True
            if gi==len(G)-1: E[-1]=True
        for (xc,sk),e in zip(X,E):
            for q in range((min(full,6) if e and lod<2 else deep) if lod<3 else 0):
                if lod>0 and q>0 and not (e and lod==1): break
                if sk>dens and q==0: continue
                for s in range(st0 if q==0 or (e and lod<2) else 1):
                    FLAT[0]=lod>=2 or (q>0 and h>.60*hmax and lod==0 and not e)      # second row behind tall goods: only a label card
                    r=seed(xc,y,z,face,q,s)
                    with bias(1 if q>0 or s>0 or lean else 0),at(xc+w/2+r.uniform(-jit,jit)*.4,y+s*(h+.001),z-face*(d/2+q*d0+r.uniform(0,jit)),ry=(0 if face>0 else 180)+r.uniform(-3,3)): fn(0,0,0); n+=1
        if lod>0:       # the goods behind the first row (L1), the whole group (L3)
            FLAT[0]=lod>=2; u=info(fn); m0,m1=(1 if E[0] else 0),(len(X)-(1 if E[-1] and len(X)>int(E[0]) else 0)); zb=z-face*(deep*d0-.006); xa,xb=X[0][0]+.002,X[-1][0]+w-.002
            if lod==1:
                if deep>1 and m1>m0: mass(u,X[m0][0]+.002,X[m1-1][0]+w-.002,y,z-face*d0,zb,h,face)
            elif lod==2:
                zf=z-face*(d*.5 if u.get('col') else .002)
                if m1>m0: mass(u,X[m0][0]+.002,X[m1-1][0]+w-.002,y,zf,zb,h*st0,face,front=bool(u.get('col')))
                for m,sx in[(m,sx) for m,sx in((0,-1),(len(X)-1,1)) if E[m] and (gi==0 if sx<0 else gi==len(G)-1)]:     # open ends: one card or thin block per item
                    for q in range(min(full,6)):
                        za=z-face*(q*d0+.002); xc=X[m][0]
                        if u.get('col') or ':w_' in u['key']:
                            for s in range(st0):
                                with at(xc+w/2,y+s*(h+.001),za-face*d/2,ry=90*sx): fn(0,0,0)
                        else: mass(u,xc+.002,xc+w-.002,y,za,za-face*(d-.002),h*st0,face)
            else: mass(u,xa,xb,y,z-face*.002,zb,h*st0,face,front=True)
    return n
