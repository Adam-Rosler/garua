"""Dogs from the Rocketbox beagle / shepherd: canonical quad rig, curved subdivision, reshaped variants, 3-D painted coats that keep the photographic hair detail."""
import os, sys, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE]; import rbio, an_rig as AR, an_mesh as AM, texkit as K; from PIL import Image; from an_mesh import nz; from scipy.ndimage import distance_transform_edt as edt
sm=K.sm
BASE={'beagle':dict(rb='Dog_Beagle_01',tex='beagle',pre='beagle',eyeuv=[(.3896,.1030),(.6108,.1030)],eyer=(.0066,.0108),eye=(.0285,.4845,.3158),nose=(0,.468,.392),
        wp=dict(pelvis=(0,.330,-.137),spine1=(0,.335,-.070),spine2=(0,.335,.005),chest=(0,.338,.075),neck1=(0,.345,.150),neck2=(0,.402,.190),head=(0,.455,.225),jaw=(0,.430,.262),ear_l=(.060,.492,.245),lid_l=(.035,.492,.262),scapula_l=(.040,.352,.100),upperarm_l=(.065,.251,.201),forearm_l=(.074,.159,.156),hand_l=(.081,.073,.163),paw_l=(.084,.018,.172),thigh_l=(.050,.325,-.137),shin_l=(.056,.192,-.168),hock_l=(.058,.102,-.258),toes_l=(.060,.018,-.268)),tail=[(0,.352,-.190),(0,.395,-.208),(0,.440,-.216),(0,.485,-.217),(0,.530,-.212),(0,.572,-.204),(0,.609,-.196)]),
      'shepherd':dict(rb='Dog_GermanShepard_01',tex='shepherd_dog',pre='dog',eyeuv=[(.1045,.6123),(.1060,.3799)],eyer=(.0100,.0088),eye=(.048,.718,.601),nose=(0,.660,.712),
        wp=dict(pelvis=(0,.560,-.230),spine1=(0,.575,-.105),spine2=(0,.582,.015),chest=(0,.580,.135),neck1=(0,.565,.285),neck2=(0,.640,.385),head=(0,.712,.480),jaw=(0,.655,.500),ear_l=(.085,.782,.520),lid_l=(.048,.722,.520),scapula_l=(.050,.610,.225),upperarm_l=(.075,.455,.350),forearm_l=(.090,.295,.272),hand_l=(.103,.120,.264),paw_l=(.110,.040,.292),thigh_l=(.066,.530,-.230),shin_l=(.088,.310,-.205),hock_l=(.091,.170,-.342),toes_l=(.092,.040,-.352)),tail=[(0,.520,-.315),(0,.425,-.400),(0,.335,-.455),(0,.255,-.500),(0,.185,-.545),(0,.140,-.605),(0,.128,-.690)])}
MAP={'Pelvis':'T','Spine':'T','Spine1':'T','Spine2':'T','Neck':'N','Neck1':'N','Neck2':'N','Head':'head','Xtra Mouth':'jaw','Ear L':'ear_l','Ear R':'ear_r','EarR':'ear_r','EarL':'ear_l','Xtra Eye L':'lid_l','Xtra Eye R':'lid_r','Tail':'Z','Tail1':'Z','Tail2':'Z','Tail3':'Z'}
for s in 'LR':
    k=s.lower(); MAP|={f'{s} Clavicle':f'scapula_{k}',f'{s} UpperArm':f'upperarm_{k}',f'{s} Forearm':f'forearm_{k}',f'{s} Hand':f'hand_{k}',f'{s} Finger0':f'paw_{k}',f'{s} Thigh':f'thigh_{k}',f'{s} Calf':f'shin_{k}',f'{s} Foot':f'hock_{k}',f'{s} Toe0':f'toes_{k}'}
def chain_w(P,pts,wid=1.):
    """smooth partition of unity along a polyline of joints -> (n,len(pts)-1): weight of the segment starting at joint i"""
    pts=np.asarray(pts,float); best=np.full(len(P),1e9); s=np.zeros(len(P)); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    for i in range(len(pts)-1):
        ab=pts[i+1]-pts[i]; l=np.linalg.norm(ab); u=((P-pts[i])@ab)/(l*l); u=np.clip(u,-9 if i==0 else 0,9 if i==len(pts)-2 else 1); d=np.linalg.norm(P-pts[i]-u[:,None]*ab,axis=1); k=d<best; best[k]=d[k]; s[k]=(L[i]+u*l)[k]
    n=len(pts)-1; W=np.zeros((len(P),n)); c=L[:-1]; w=np.zeros((len(P),n+1)); w[:,0]=1
    for i in range(1,n): h=.42*min(L[i]-L[i-1],L[i+1]-L[i])*wid; w[:,i]=sm(L[i]-h,L[i]+h,s)
    for i in range(n): W[:,i]=w[:,i]-(w[:,i+1] if i+1<n else 0)
    return np.clip(W,0,1)
def load(base):
    b=BASE[base]; r=rbio.dump('mesh',os.path.join(rbio.RB,'Animals',b['rb'],'Export',b['rb']+'.fbx')); g=r['m0_g2w'].reshape(4,3); V=(r['m0_pos']@g[:3]+g[3]).astype(float)*.01; tv=r['m0_tri_v']; tu=r['m0_tri_uv'].astype(float).copy(); tu[...,1]=1-tu[...,1]
    wp=dict(b['wp']); wp.update({f'tail{i+1}':b['tail'][i] for i in range(6)}); R=AR.Rig('quad',wp,base); W=np.zeros((len(V),R.n)); TR=np.zeros(len(V)); NK=TR.copy(); TL=TR.copy()
    for c,n in enumerate(r['m0_clu_node']):
        k=MAP[r['names'][n].replace(b['pre']+' ','').strip()]; q=r['m0_w_clu']==c; vi,w=r['m0_w_vert'][q],r['m0_w_val'][q]
        if k=='T': np.add.at(TR,vi,w)
        elif k=='N': np.add.at(NK,vi,w)
        elif k=='Z': np.add.at(TL,vi,w)
        else: np.add.at(W[:,R.ix[k]],vi,w)
    J=lambda n: R.wp[R.ix[n]]; T=chain_w(V*[0,0,1],[J('pelvis')*[0,0,1],J('spine1')*[0,0,1],J('spine2')*[0,0,1],J('chest')*[0,0,1],J('neck1')*[0,0,1]+[0,0,.05]],1.3)
    for i,n in enumerate(('pelvis','spine1','spine2','chest')): W[:,R.ix[n]]+=TR*T[:,i]
    T=chain_w(V,[J('neck1'),J('neck2'),J('head')],1.2)
    for i,n in enumerate(('neck1','neck2')): W[:,R.ix[n]]+=NK*T[:,i]
    T=chain_w(V,b['tail'],1.1)
    for i in range(6): W[:,R.ix[f'tail{i+1}']]+=TL*T[:,i]
    W/=W.sum(1,keepdims=True); key=np.concatenate([tv.reshape(-1,1),np.round(tu.reshape(-1,2)*8192).astype(np.int64)],1); _,i,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); v=tv.reshape(-1)[i]
    m=AM.Mesh(V[v],inv.reshape(-1,3),tu.reshape(-1,2)[i],W[v]); P=os.path.join(rbio.RB,'Animals',b['rb'],'Textures',b['tex']); im=lambda k: np.array(Image.open(f'{P}_{k}.tga').convert('RGB')); return m,R,dict(color=im('color'),normal=im('bump'),spec=im('specular'),base=b)
def reshape(m,R,spec,scale=1.):
    """spec {joint pattern: dict(off=scale of the offset from the parent, s=scale of the skin around the joint, r=scale perpendicular to the bone, mv=translation)} ; '*' at the end matches _l/_r"""
    n=R.n; S=np.ones((n,3)); O=np.ones((n,3)); T=np.zeros((n,3)); Rr=np.ones(n); bd=np.zeros((n,3))
    for i in range(n): c=[j for j in range(n) if R.par[j]==i]; bd[i]=(R.wp[c[0]]-R.wp[i]) if len(c) else (R.wp[i]-R.wp[R.par[i]])
    bd=nz(bd)
    for k,v in spec.items():
        for i,nm in enumerate(R.names):
            if nm==k or (k.endswith('_*') and nm[:-1]==k[:-1] and nm[-2:] in('_l','_r')):
                if 's' in v: S[i]=v['s']
                if 'r' in v: Rr[i]=v['r']
                if 'off' in v: O[i]=v['off']
                if 'mv' in v: T[i]=np.array(v['mv'],float)*([-1,1,1] if nm.endswith('_r') else 1)
    def bend():
        wp=np.zeros((n,3)); wp[0]=R.wp[0]+T[0]
        for i in range(1,n): wp[i]=wp[R.par[i]]+R.t[i]*O[i]+T[i]
        P=np.zeros_like(m.P)
        for i in range(n):
            q=m.W[:,i]>0
            if q.any():
                d=(m.P[q]-R.wp[i])*S[i]
                if Rr[i]!=1: al=(d@bd[i])[:,None]*bd[i]; d=al+(d-al)*Rr[i]
                P[q]+=m.W[q,i:i+1]*(wp[i]+d)
        return P,wp
    ends=[(m.W[:,[R.ix[f'{a}_{k}'] for a in p for k in 'lr']].sum(1)>.5,g) for p,g in((('hand','paw'),'forearm'),(('hock','toes'),'shin'))]
    for _ in range(3):      # fore and hind paws stand on the same ground: the shorter pair of legs gets longer
        P,wp=bend(); y=[P[q,1].min() if q.any() else 0. for q,_ in ends]
        for (q,g),v in zip(ends,y):
            for k in 'lr': T[R.ix[f'{g}_{k}'],1]-=v-min(y)
    lo=P[:,1].min(); P[:,1]-=lo; wp[:,1]-=lo; m.P=P*scale; R2=AR.Rig('quad',{k:wp[i]*scale for i,k in enumerate(R.names)},R.name); return m,R2
def comb_dirs(R):
    D=np.zeros((R.n,3)); J=lambda n: R.wp[R.ix[n]]
    for i,n in enumerate(R.names):
        b=n[:-2] if n[-2:] in('_l','_r') else n; sx=1 if n.endswith('_l') else -1
        if b in('pelvis','spine1','spine2','chest'): d=(0,-.32,-1)
        elif b in('neck1','neck2'): d=J('chest')-J('neck2')+[0,-.06,0]
        elif b in('head','lid'): d=(0,.10,-1)
        elif b=='jaw': d=(0,-.15,-1)
        elif b=='ear': d=(sx*.5,.9,-.1) if R.name.startswith('shepherd') or R.name in('peruvian',) else (sx*.2,-1,-.1)
        elif b.startswith('tail'): k=int(b[4]); a=J(f'tail{k}'); c=J(f'tail{min(k+1,6)}') if k<6 else J('tail6')*2-J('tail5'); d=c-a
        elif b in('scapula','upperarm','thigh'): d=(0,-1,-.35)
        elif b in('paw','toes'): d=(0,-.3,1)
        else: d=(0,-1,-.05)
        D[i]=d
    return nz(D)
# ------------------------------------------------------------------ painting
def L3(h): c=np.array([int(h[i:i+2],16) for i in(1,3,5)])/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def fields(m,R,src,S):
    """per texel attributes on the unreshaped base mesh"""
    uv=m.U[m.F]; tid,bw=K.rast(uv,S); cov=tid>=0; I=lambda v: K.interp(tid,bw,v[m.F]); f=dict(tid=tid,cov=cov,p=I(m.X['P0']),n=nz(I(m.X['N0'])+1e-9),q=I(m.P),d=nz(I(m.X['comb'])+1e-9),w=I(m.W)); b=src['base']; f['b']=b
    rs=lambda im: K.lin_down(im,S); lin=K.to_lin(rs(src['color'])); f['lin']=lin; f['nrm']=K.nrm_down(src['normal'],S); f['spec']=cv2.resize(src['spec'][...,0],(S,S),interpolation=cv2.INTER_AREA)/255.
    y,x=np.mgrid[0:S,0:S]; u,v=(x+.5)/S,(y+.5)/S; f['mouth']=((u>.43)&(u<.57)&(v>.80) if b['tex']=='beagle' else (u<.365)&((v<.095)|(v>.905)))&cov
    hd=f['w'][...,R.ix['head']]+f['w'][...,R.ix['jaw']]>.5; f['vent']=f['mouth']&~hd; f['mouth']&=hd      # the same chart also holds the skin under the tail
    f['eye']=np.min([np.hypot((u-c[0])/b['eyer'][0],(v-c[1])/b['eyer'][1]) for c in b['eyeuv']],0)     # 1 = outline of the painted eye
    p=f['p']; e=np.array(b['eye']); k=1. if b['tex']=='beagle' else 1.35; f['eyed']=np.sqrt(((np.abs(p[...,0])-e[0])/1.0)**2+((p[...,1]-e[1])*1.35)**2+((p[...,2]-e[2])/1.)**2)/k; nz_=np.array(b['nose']); f['nosed']=np.sqrt(((p-nz_)**2).sum(-1))/k; l=K.lum(lin); f['L']=l
    c=cov.astype(np.float32); g=lambda a,s: cv2.GaussianBlur((a*c).astype(np.float32),(0,0),s*S/1024)/np.maximum(cv2.GaussianBlur(c,(0,0),s*S/1024),1e-4); f['blur']=g; f['det']=patch_detail(l,cov,S,cov&((jw(f,R,both('paw')+both('toes'))>.5)|(f['eye']<3)|(f['nosed']<.03)|f['mouth']|f['vent']))
    return f
def patch_detail(l,cov,S,prot):
    """hair contrast relative to the marking a texel belongs to (white / brown / black): the source markings and their outlines vanish. prot = keep everything that is painted there (paws, eyes, nose, mouth)"""
    k=S/1024; bl=lambda a,s: cv2.GaussianBlur(a.astype(np.float32),(0,0),s*k); odd=lambda v: int(round(v*k))//2*2+1; el=lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*int(r*k)+1,)*2); big=lambda a,r: cv2.dilate(a.astype(np.uint8),el(r))>0
    lg=np.log(np.maximum(l,2e-3)).astype(np.float32); lg=lg[tuple(edt(~cov,return_distances=False,return_indices=True))]; q=np.clip((lg+6.3)*40,0,255).astype(np.uint8); base=cv2.medianBlur(cv2.medianBlur(q,odd(19)),odd(13))       # edge preserving: steps only at the outlines of markings
    gap=big((cv2.dilate(base,el(5)).astype(np.float32)-cv2.erode(base,el(5)))/40>.42,3); r=lg-bl(base/40.-6.3,1.2); gap|=big(np.abs(bl(r,1.6))>.42,4); gap&=~prot; ok=cov&~gap; w=lambda a,s: bl(a*ok,s)/np.maximum(bl(ok,s),1e-3)
    r=r-w(r,8); s=np.sqrt(w(r*r,22)); r=np.clip(r/np.maximum(s,.035),-2.1,1.9)*np.where(prot,np.clip(s/.20,1,1.8),1); iy,ix=edt(~ok,return_distances=False,return_indices=True); y,x=np.mgrid[0:S,0:S]; o=np.where(ok,r,0); todo=~ok
    for m in(2,2.6,3.3,4.2):      # hair of the neighbourhood, mirrored into the gaps
        ry=np.clip(y+m*(iy-y),0,S-1).astype(int); rx=np.clip(x+m*(ix-x),0,S-1).astype(int); t=todo&ok[ry,rx]; o[t]=r[ry,rx][t]; todo&=~t
    return np.where(cov,np.exp(.20*o-.02),1.).astype(np.float32)
def jw(f,R,names): return sum(f['w'][...,R.ix[n]] for n in names)
def both(n): return [n+'_l',n+'_r']
def furmask(f,R,kind='short'):
    """relative fur length 0..1"""
    p=f['p']; head=jw(f,R,['head','lid_l','lid_r','jaw']); ears=jw(f,R,both('ear')); legs=jw(f,R,both('hand')+both('hock')); paws=jw(f,R,both('paw')+both('toes')); fore=jw(f,R,both('forearm')+both('shin')); tail=jw(f,R,[f'tail{i}' for i in range(1,7)]); neck=jw(f,R,['neck1','neck2']); body=jw(f,R,['pelvis','spine1','spine2','chest']+both('scapula')+both('upperarm')+both('thigh'))
    l=.75*body+.85*neck+.30*head+.35*ears+.30*legs+.18*paws+.42*fore+.95*tail
    if kind=='long':
        t6=jw(f,R,['tail6'])+.4*jw(f,R,['tail5']); fc=sm(.013,.046,f['eyed'])*(.30+.70*sm(.018,.055,f['nosed'])); l=.95*body+1.0*neck+(.12+.66*fc)*head+.95*ears+.85*legs+.45*paws+.9*fore+(.86-.22*t6)*tail
    if kind=='shep': bk=sm(.02,-.06,p[...,2]-R.wp[R.ix['thigh_l']][2])*jw(f,R,both('thigh')); l=.72*body+1.0*neck+.26*head+.30*ears+.22*legs+.15*paws+.35*fore+1.15*tail+.5*bk
    bare=np.minimum(sm(1.1,2.2,f['eye']) if kind!='long' else sm(1.5,2.6,f['eye']),sm(.014,.024,f['nosed'])); mz=sm(.10,.03,f['nosed'])*head; l=l*(1-.65*mz) if kind!='long' else l*(1-.25*mz); l=l*bare*(~f['mouth']); return np.clip(l,0,1)
def keep_mask(f):
    """photographic features that never change colour: eyes, nose, lips/mouth"""
    e=np.maximum(1-sm(1.05,1.30,f['eye']),(1-sm(1.9,2.8,f['eye']))*sm(.085,.030,f['blur'](f['L'],.8))); n=(1-sm(.017,.024,f['nosed']))*sm(.10,.05,f['blur'](f['L'],1.)); return np.clip(np.maximum(np.maximum(e,n),f['mouth']),0,1)
def coat(f,R,name,m):
    p,n,L,det=f['p'],f['n'],f['L'],f['det']; S=L.shape[0]; cov=f['cov']; out=np.zeros(p.shape); s=np.zeros(L.shape); q=p[cov]; N=lambda fr,o=3,sd=0: _put(cov,AM.fbm(q,fr,o,sd)); st=_put(cov,np.clip(AM.strands(f['q'][cov],f['d'][cov],.0010,.014,17,7)*.5,-1.4,1.4)); f['st']=st; lin=f['lin'].astype(float)
    ex=lambda d: d[...,None]; mix=lambda a,b,t: a*(1-ex(t))+b*ex(t); body=np.ones(L.shape+(3,)); chestf=np.exp(-(p[...,0]/.030)**2)*sm(.02,.55,n[...,2])*sm(.33,.27,p[...,1])*sm(.10,.16,p[...,1])*sm(.10,.17,p[...,2]); belly=sm(-.35,-.8,n[...,1])*jw(f,R,['pelvis','spine1','spine2','chest']); paws=jw(f,R,both('paw')+both('toes')); low=sm(.075,.02,p[...,1]); w1=N(26,3,3); w2=N(9,2,11)
    if name=='original': c=lin.copy(); c*=ex(1+.10*st*(furmask(f,R)>.02)); 
    elif name=='negro':
        a=L3('#1a1918'); b=L3('#2b2320'); c=mix(body*a,body*b,np.clip(.50*sm(.45,.75,w2)+.30*sm(.16,.06,p[...,1]),0,1)); fr=N(110,2,21)-.5; ho=.010*(p[...,0]>0)*(p[...,2]>0)-.007*(p[...,0]<0)*(p[...,2]>0)+.004*(p[...,0]<0)*(p[...,2]<0)      # every paw a different height, ragged along the hair
        wh=np.clip(sm(.30,.72,chestf*1.15+.55*(w1-.5)+.11*st+.35*fr)*sm(.03,.22,chestf)+sm(.30,.80,sm(.040,.010,p[...,1]-ho)+.75*(w1-.5)+.13*st+.45*fr)*sm(.055,.040,p[...,1]-ho),0,1); c=mix(c,body*L3('#cfc6b8'),wh); c*=ex(np.clip(det,.6,1.7)**.8*(1+.28*st))
    elif name=='caramelo':
        a=L3('#b77d43'); b=L3('#7d4d27'); lt=L3('#dfc39a'); c=mix(body*a,body*b,np.clip(.7*sm(.25,.75,n[...,1])*sm(.3,.6,w2)+.25*sm(.5,.8,w1),0,1)); l=np.clip(.75*belly+.8*sm(.25,.6,chestf+.4*(w1-.5))+.55*sm(.07,.02,p[...,1])+.5*sm(.11,.05,f['nosed'])*0,0,1); c=mix(c,body*lt,l); mz=sm(.085,.035,f['nosed'])*(p[...,1]<R.wp[R.ix['head']][1]+.03); c=mix(c,body*L3('#3a261a'),.8*mz); c*=ex(np.clip(det,.6,1.7)**.9*(1+.20*st))
    elif name=='atigrado':   # brindle
# narrow broken streaks that follow the ribs, ragged along the hair, merging into a dark saddle and mask
        a=L3('#6e4a2f'); a2=L3('#4c3423'); b=L3('#211915'); W2=lambda fr,o,sd: _put(cov,(AM.fbm(q,fr,o,sd)-.5)*2); z=p[...,2]+.30*p[...,1]*(p[...,2]>0)-.22*p[...,1]*(p[...,2]<=0)+.030*W2(11,3,5)+.011*W2(55,2,6)+.0045*W2(150,2,12); br=_put(cov,AM.fbm(q*[.7,.55,1.6],34,3,8)); fine=_put(cov,AM.fbm(q*[.6,.45,2.2],95,2,9))
        t=.5+.5*np.sin(z*2*np.pi/.0165+2.2*(w2-.5)*6); t=np.clip(.62*t+.75*(br-.5)*1.6+.55*(fine-.5)+.31,0,1); dark=np.clip(.30*sm(.1,.8,n[...,1])+.55*sm(.085,.035,f['nosed'])+.35*jw(f,R,both('ear'))+.30*sm(.45,.75,w2)+.25*sm(.06,.02,p[...,1]),0,1); k=sm(.42,1.04,t+.26*np.clip(st,-1.2,1.2)+.34*dark); hd=jw(f,R,['head','jaw','lid_l','lid_r']); lg=jw(f,R,both('forearm')+both('hand')+both('shin')+both('hock')); k=k*(1-.45*belly)*(1-.50*hd)*(1-.35*lg)*(.72+.42*sm(.30,.70,N(5,2,21)))+.22*hd*(1-k)
        c=mix(mix(body*a,body*a2,np.clip(.8*w1+.4*dark-.2,0,1)),body*b,.80*np.clip(k,0,1)); c=mix(c,body*L3('#231915'),.62*sm(.075,.030,f['nosed'])); c=mix(c,body*L3('#c4b295'),sm(.4,.65,chestf*1.1+.4*(w1-.5))); c*=ex(np.clip(det,.6,1.7)**.8*(1+.24*st))
    elif name in('blanco','crema'):
        a=L3('#e9e2d4') if name=='blanco' else L3('#d9bd90'); b=L3('#cbb99b') if name=='blanco' else L3('#b88f5a'); c=mix(body*a,body*b,np.clip(.55*sm(.45,.8,w2)+.5*low+.5*jw(f,R,both('ear')),0,1)); tear=sm(.034,.016,f['eyed'])*sm(.012,-.004,p[...,1]-f['b']['eye'][1]); bd=sm(.05,.02,np.abs(f['nosed']-.02))*(p[...,1]<f['b']['nose'][1]-.012); c=mix(c,body*L3('#8a6647'),np.clip(.55*tear+.35*bd,0,1)); c*=ex(np.clip(det,.7,1.4)**.7*(1+.13*st))
    elif name=='viringo':   # Peruvian hairless: slate skin, some pink freckled areas
        a=L3('#4a4444'); b=L3('#2f2a2b'); pk=L3('#9c766b'); c=mix(body*a,body*b,np.clip(sm(.35,.7,w2)*.8+.3*sm(.2,.9,n[...,1]),0,1)); k=sm(.62,.74,N(13,3,31)+.22*belly+.16*sm(.05,.0,p[...,1])+.12*np.clip(chestf,0,1)-.05); fre=sm(.55,.62,N(170,2,41)); c=mix(c,body*pk,.85*k*(1-.8*fre)); c*=ex((.85+.3*N(300,2,51))*np.clip(1+.0*det,0,2)); cr=crest(f,R); c=mix(c,body*L3('#3a2f25')*ex(1+.3*st),cr); s=1-cr
    if f['vent'].any(): c=mix(c,body*L3('#2b1f1e'),.9*f['vent']*sm(.13,.05,f['blur'](L,1.2)))
    k=keep_mask(f); return c*(1-ex(k))+lin*ex(k),s
def crest(f,R):
    p=f['p']; h=R.wp[R.ix['head']]; e=f['b']['eye']; t=(f['n'][...,1]>.35)*np.exp(-(p[...,0]/.022)**2)*sm(e[2]-.045,e[2]-.075,p[...,2])*sm(h[2]-.13,h[2]-.08,p[...,2])*(p[...,1]>h[1]+.0); tl=sm(.25,.6,jw(f,R,['tail6'])); return np.clip(np.maximum(sm(.25,.55,t),.8*tl),0,1)
def _put(cov,v): o=np.zeros(cov.shape,np.float32); o[cov]=v; return o
def textures(m,R,src,name,out,S=1024,kind='short',bump=1.):
    f=fields(m,R,src,S); lin,bare=coat(f,R,name,m); fur=furmask(f,R,kind); cov=f['cov']; n=f['nrm'].astype(np.float32)/127.5-1; st=f['st']
    if name=='viringo':
        cr=crest(f,R); fur=cr.copy(); q=f['p'][cov]; wr=_put(cov,AM.fbm(q*[1,1.6,.55],85,3,61)); po=_put(cov,AM.vnoise(q/.0016,71)); fold=sm(.5,1,jw(f,R,['neck1','neck2']+both('scapula')+both('shin')+both('forearm')))*.6+.25; h=wr*1.8*fold+po*.35; n=n*.45; hn=height_n(h,3.0); n[...,:2]+=hn; rough=.52+.10*wr-.05*fold; rough=np.where(cr>.4,.85,rough)
    else: h=st*.5; n[...,:2]+=height_n(h,1.1*bump)*(fur>.03)[...,None]; rough=.86-.06*np.clip(st,-1,1)
    rough=np.where(f['eye']<1.05,.07,rough); rough=np.where((f['nosed']<.018)&(f['L']<.05),.34,rough); rough=np.where(f['mouth'],.28,rough); n[...,2]=1; n/=np.linalg.norm(n,axis=-1,keepdims=True); nw=np.clip((n+1)*127.5+.5,0,255).astype(np.uint8)
    ao=m.X.setdefault('_ao',K.vertex_ao(m.P,m.F,m.N,rays=64,dist=.12)) if '_ao' in m.X else m.X.setdefault('_ao',K.vertex_ao(m.P,m.F,m.N,rays=64,dist=.12)); A=K.interp(*K.rast(m.U[m.F],S),ao[m.F]); cv=np.clip(.8+.2*np.clip(f['det'],.4,1.2),0,1); occ=np.clip((.25+.75*A)*cv,0,1); a8=K.to_srgb(K.fill(lin.astype(np.float32),cov)); nw=K.fill(nw,cov); o=np.stack([K.fill(occ,cov),K.fill(rough,cov),np.zeros((S,S))],-1); z=S//2; o=np.clip(cv2.resize(o.astype(np.float32),(z,z),interpolation=cv2.INTER_AREA)*255+.5,0,255).astype(np.uint8); fu=np.clip(cv2.resize(K.fill(fur.astype(np.float32),cov),(z,z),interpolation=cv2.INTER_AREA)*255+.5,0,255).astype(np.uint8)
    return K.save_set(out,a8,nw,o,fu,extra=dict(alpha='fur length'),avg=True)
def height_n(h,k): h=cv2.GaussianBlur(h.astype(np.float32),(0,0),.7); return np.stack([-cv2.Sobel(h,cv2.CV_32F,1,0)*.125*k,cv2.Sobel(h,cv2.CV_32F,0,1)*.125*k],-1)
# ------------------------------------------------------------------ the breeds
SPECS={
 'dog_beagle':dict(base='beagle',scale=1.,spec={},coats=dict(tricolor='original'),fur=dict(length=.014),kind='short'),
 'dog_shepherd':dict(base='shepherd',scale=1.,spec={},coats=dict(pastor='original'),fur=dict(length=.030),kind='shep'),
 'dog_mestizo':dict(base='beagle',scale=1.28,spec={'pelvis':dict(s=(.86,.92,1.03)),'spine1':dict(s=(.84,.88,1.06),off=(1,1,1.08)),'spine2':dict(s=(.84,.92,1.06),off=(1,1,1.08)),'chest':dict(s=(.88,.98,1.02),off=(1,1,1.06)),'neck1':dict(s=(.86,.86,1.),off=(1,1,1.03)),'neck2':dict(s=(.90,.92,1.0),off=(1,1.18,1.08)),'head':dict(s=(.90,.94,1.05),off=(1,1.18,1.08)),'jaw':dict(s=(.9,.94,1.05)),'ear_*':dict(s=(.85,.62,.80),off=(.92,1.06,.95)),'lid_*':dict(s=(.9,.94,1.05),off=(.9,.94,1.05)),
      'scapula_*':dict(s=(.88,1.,1.),off=(.9,1,1)),'upperarm_*':dict(s=(.86,1.05,.95),off=(.92,1.06,1)),'forearm_*':dict(s=(.86,1.16,.88),off=(1,1.08,1)),'hand_*':dict(s=(.90,1.12,.90),off=(1,1.18,1)),'paw_*':dict(s=(.92,1,.95),off=(1,1.1,1)),'thigh_*':dict(s=(.86,1.05,.95),off=(.92,1,1)),'shin_*':dict(s=(.88,1.14,.92),off=(1,1.10,1)),'hock_*':dict(s=(.90,1.12,.92),off=(1,1.16,1.)),'toes_*':dict(s=(.92,1,.95),off=(1,1.12,1)),'tail1':dict(s=(.9,.9,1)),**{f'tail{i}':dict(s=(.86,1,.86),off=(1,.92,1.6)) for i in range(2,7)}},coats=dict(negro='negro',caramelo='caramelo',atigrado='atigrado'),fur=dict(length=.018),kind='short'),
 'dog_viringo':dict(base='shepherd',scale=.76,name='peruvian',spec={'pelvis':dict(s=(.76,.84,.94)),'spine1':dict(s=(.70,.62,.90),off=(1,1,.88),mv=(0,.006,0)),'spine2':dict(s=(.73,.76,.90),off=(1,1,.88)),'chest':dict(s=(.78,.94,.94),off=(1,1,.90)),'neck1':dict(s=(.66,.70,1.0),off=(1,1,.94)),'neck2':dict(s=(.62,.66,1.0),off=(1,1.22,1.0)),'head':dict(s=(.76,.80,1.0),off=(1,1.22,.98)),'jaw':dict(s=(.76,.80,1.0),off=(1,.84,1)),'ear_*':dict(s=(1.0,1.18,1.0),off=(.80,.86,1)),'lid_*':dict(s=(.76,.80,1.),off=(.78,.82,1)),
      'scapula_*':dict(s=(.76,.95,.92),off=(.84,1,1)),'upperarm_*':dict(s=(.72,1.06,.80),off=(.84,1,1)),'forearm_*':dict(s=(1,1.13,1),r=.64,off=(.95,1.08,1)),'hand_*':dict(s=(1,1.14,1),r=.66,off=(1,1.15,1)),'paw_*':dict(s=(.72,.90,.84),off=(1,1.12,1)),'thigh_*':dict(s=(.74,1.10,.86),off=(.86,1,1)),'shin_*':dict(s=(1,1.13,1),r=.66,off=(.95,1.12,1)),'hock_*':dict(s=(1,1.14,1),r=.64,off=(1,1.15,1)),'toes_*':dict(s=(.72,.90,.84),off=(1,1.12,1)),'tail1':dict(r=.52),'tail2':dict(r=.40),'tail3':dict(r=.33),'tail4':dict(r=.29),'tail5':dict(r=.26),'tail6':dict(r=.25)},coats=dict(viringo='viringo'),fur=dict(length=.035),kind='bare'),
 'dog_terrier':dict(base='beagle',scale=.70,spec={'pelvis':dict(s=(1.08,1.05,.92)),'spine1':dict(s=(1.08,1.02,.92),off=(1,1,.88)),'spine2':dict(s=(1.08,1.02,.92),off=(1,1,.88)),'chest':dict(s=(1.06,1.,.94),off=(1,1,.9)),'neck1':dict(s=(1.1,1.06,1),off=(1,1,.94)),'neck2':dict(s=(1.12,1.08,1)),'head':dict(s=(1.14,1.12,.82)),'jaw':dict(s=(1.05,1.08,.80),off=(1,1,.84)),'ear_*':dict(s=(1.0,.66,.95),off=(1.12,1.16,.9)),'lid_*':dict(s=(1.14,1.12,.82),off=(1.14,1.12,.82)),
      'scapula_*':dict(off=(1.05,1,1)),'upperarm_*':dict(s=(1.1,.86,1.05),off=(1.05,.95,1)),'forearm_*':dict(s=(1.15,.74,1.12),off=(1,.82,1)),'hand_*':dict(s=(1.18,.78,1.12),off=(1,.72,1)),'paw_*':dict(s=(1.15,1,1.1),off=(1,.85,1)),'thigh_*':dict(s=(1.08,.88,1.02),off=(1.05,1,1)),'shin_*':dict(s=(1.15,.80,1.08),off=(1,.86,1)),'hock_*':dict(s=(1.2,.78,1.12),off=(1,.76,1)),'toes_*':dict(s=(1.15,1,1.1),off=(1,.85,1)),'tail1':dict(s=(.95,.9,.95)),**{f'tail{i}':dict(s=(.80,.9,.80),off=(1,.90,1)) for i in range(2,7)}},tailcurl=(4,13,19,22,22,16),coats=dict(blanco='blanco',crema='crema'),fur=dict(length=.040),kind='long',eyes=dict(r=.0078,out=.62),puff={'pelvis':.012,'spine1':.011,'spine2':.011,'chest':.012,'neck1':.014,'neck2':.013,'head':.006,'jaw':.006,'ear_*':.004,'scapula_*':.011,'upperarm_*':.011,'forearm_*':.010,'hand_*':.007,'paw_*':.0015,'thigh_*':.011,'shin_*':.011,'hock_*':.007,'toes_*':.0015,**{f'tail{i}':.002 for i in range(1,7)}}),
}
GROUPS=[['head','neck2','lid_l','lid_r'],['jaw'],['ear_l','ear_r'],['neck1','chest'],['upperarm_l','upperarm_r','scapula_l','scapula_r'],['forearm_l','forearm_r'],['hand_l','hand_r','paw_l','paw_r'],['thigh_l','thigh_r'],['shin_l','shin_r'],['hock_l','hock_r','toes_l','toes_r'],['tail1','tail2','tail3'],['tail4','tail5','tail6']]
def rigs(name):
    """class skeleton without building the mesh (used by the animation builder)"""
    s=SPECS[name]; m,R,_=load(s['base']); R.name=s.get('name',s['base']); m,R2=reshape(m,R,s['spec'],s['scale']); h=(m.W[:,R2.ix['head']]+m.W[:,R2.ix['jaw']])>.5; P=m.P[h]; z=P[:,2].max(); q=P[P[:,2]>z-.05*R2.wp[R2.ix['thigh_l']][1]]; R2.tip=np.array([0,q[:,1].min(),z-.01])-R2.wp[R2.ix['head']]; R2.tailcurl=s.get('tailcurl'); R2.skin=(m.P.copy(),m.W.copy()); R2.pad=.006 if s.get('puff') else -.002; return R2     # tip: lower front end of the muzzle, relative to the head joint
def puff(m,R,spec,b):
    """volume of a long coat: push the skin out along smooth normals, amount per joint (m); eyes, nose and mouth stay"""
    if not spec: return
    a=np.zeros(len(m.P))
    for k,v in spec.items():
        for i,n in enumerate(R.names):
            if n==k or (k.endswith('*') and n[:-1]==k[:-1]): a+=m.W[:,i]*v
    p=m.X['P0']; e,z=np.array(b['eye']),np.array(b['nose']); q=np.stack([np.abs(p[:,0]),p[:,1],p[:,2]],1); a*=sm(.016,.046,np.linalg.norm((q-e)*[1,1.1,1],axis=1))*sm(.016,.045,np.linalg.norm(p-z,axis=1)); u,v=m.U.T; a[(u>.43)&(u<.57)&(v>.80)]=0
    _,g=np.unique(np.round(m.P*2e4).astype(np.int64),axis=0,return_inverse=True); g=g.reshape(-1); N=np.zeros((g.max()+1,3)); np.add.at(N,g,m.N); A=np.full(g.max()+1,9.); np.minimum.at(A,g,a); E=np.unique(np.sort(np.concatenate([g[m.F[:,[0,1]]],g[m.F[:,[1,2]]],g[m.F[:,[2,0]]]]),1),axis=0)
    for _ in range(4):
        T=N.copy(); np.add.at(T,E[:,0],N[E[:,1]]); np.add.at(T,E[:,1],N[E[:,0]]); N=nz(T); c=np.ones(len(A)); B_=A.copy(); np.add.at(B_,E[:,0],A[E[:,1]]); np.add.at(B_,E[:,1],A[E[:,0]]); np.add.at(c,E.reshape(-1),1); A=np.minimum(A,B_/c)
    m.P=m.P+N[g]*A[g][:,None]; m.P[:,1]=np.maximum(m.P[:,1],0); m.normals()
def button_eyes(m,R,b,r=.008,out=.4,yaw=0.):
    """round dark eyeballs set into the painted eyes (for faces whose lids disappear in the coat)"""
    ms=[]; uv=m.U[m.F]; a,e1,e2=uv[:,0],uv[:,1]-uv[:,0],uv[:,2]-uv[:,0]; dt=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]
    for c in b['eyeuv']:
        q=np.array(c)-a; u=(q[:,0]*e2[:,1]-q[:,1]*e2[:,0])/np.where(np.abs(dt)<1e-14,1e-14,dt); v=(e1[:,0]*q[:,1]-e1[:,1]*q[:,0])/np.where(np.abs(dt)<1e-14,1e-14,dt); t=np.minimum(np.minimum(u,v),1-u-v).argmax(); w=np.array([1-u[t]-v[t],u[t],v[t]]); p=w@m.P[m.F[t]]; near=np.linalg.norm(m.P-p,axis=1)<r*1.6; n=nz(m.N[near].mean(0)); sx=np.sign(p[0]); n=nz(n*[.75,.3,1]+[0,0,.35]); o=p-n*r*(1-out)+[0,.15*r,0]; up=nz(np.array([0,1.,0])-n*n[1]); sd=np.cross(up,n); P=[];U=[];F=[]; N1,N2=14,9
        for i in range(N2+1):
            th=np.pi*i/N2*.72
            for j in range(N1): ph=2*np.pi*j/N1; l=np.array([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)]); P.append(o+r*(sd*l[0]+up*l[1]+n*l[2])); U.append((c[0]+b['eyer'][0]*.45*l[0],c[1]-b['eyer'][1]*.45*l[1]))
        for i in range(N2):
            for j in range(N1): a_,b_,c_,d_=i*N1+j,i*N1+(j+1)%N1,(i+1)*N1+j,(i+1)*N1+(j+1)%N1; F+=[(a_,c_,d_)]+([(a_,d_,b_)] if i else [])
        W=np.zeros((len(P),R.n)); W[:,R.ix['head']]=1; e=AM.Mesh(np.array(P),np.array(F),np.array(U),W); e.normals(); e.N=nz(e.P-o); ms.append(e)
    return ms
def build(name,mesh=True,tex=True):
    s=SPECS[name]; m,R0,src=load(s['base']); R0.name=s.get('name',s['base']); m.subdivide(.72); m.normals(); m.X['P0']=m.P.copy(); m.X['N0']=m.N.copy(); d0=comb_dirs(R0); m,R=reshape(m,R0,s['spec'],s['scale']); m.normals(); puff(m,R,s.get('puff'),src['base']); cb=AM.comb_from_joints(m.W,m.N,d0); m.X['comb']=cb; st={}
    if mesh:
        fr=np.concatenate([cb,np.full((len(cb),1),1.)],1); mw=m
        if s.get('eyes'): mw=AM.merge([m]+button_eyes(m,R,src['base'],**s['eyes'])); fr=np.r_[fr,np.zeros((len(mw.P)-len(fr),4))]
        h=float(R.wp[R.ix['scapula_l']][1]); first=list(s['coats'])[0]; mt=[AM.mat('fur' if s['kind']!='bare' else 'skin',f'tex/chars/animals/{name}_{first}.gtex','default' if s['kind']!='bare' else 'skin')]
        st=AM.write(os.path.join(AM.PUB,f'chars/animals/{name}.gmdl'),name,mw,R,mt,dict(species='dog',anim=name,clips='anim/animals.gbin',fur=dict(material=0,density=1.6e6,droop=.75 if s['kind']!='long' else .9,clump=.0035 if s['kind']!='long' else .008,mask='orm.a',comb='comb.xyz',**s['fur']),shoulderHeight=round(h,3)),comb=fr,groups=GROUPS)
    if tex: st['tex']={c:textures(m,R0,src,k,os.path.join(AM.PUB,f'tex/chars/animals/{name}_{c}.gtex'),1024,s['kind']) for c,k in s['coats'].items()}
    return st,R
if __name__=='__main__':
    for n in (sys.argv[1:] or SPECS): print(n,build(n)[0],flush=True)
