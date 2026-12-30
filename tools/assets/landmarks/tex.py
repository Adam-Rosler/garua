"""Texture sets of the landmarks: CC0 Poly Haven scans (flattened / re-toned) and original procedural bakes -> public/tex/landmarks/<set>.gtex
 python tex.py [set ...]      (all when empty; cached downloads in assets_src/landmarks/ph)          python tex.py --sheet out.jpg [set...]  contact sheet
PNG twins (for Blender previews) are decoded from the shipped GTEX by gtexpng.py, so previews show exactly what ships."""
import sys,os,json,math,time,urllib.request,concurrent.futures as cf
import numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); sys.path.insert(0,f'{ROOT}/tools/common')
import gtex
SRC=f'{ROOT}/assets_src/landmarks/ph'; OUT=f'{ROOT}/public/tex/landmarks'; UA={'User-Agent':'Mozilla/5.0 (compatible; asset-pipeline/1.0)'}
PH=json.load(open(f'{ROOT}/geo/raw/ph_textures.json'))
def dl(url,f):
    if os.path.exists(f) and os.path.getsize(f)>100: return f
    os.makedirs(os.path.dirname(f),exist_ok=True)
    for k in range(4):
        try:
            b=urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60).read(); open(f+'.p','wb').write(b); os.replace(f+'.p',f); return f
        except Exception as e: err=e; time.sleep(2*(k+1))
    raise RuntimeError(f'{url}: {err}')
def ph(id,res='1k'):
    """-> dict of float arrays: alb (linear rgb), nrm (uint8 rgb GL), rough, ao, disp (0..1); real size metres"""
    d=f'{SRC}/{id}'; jf=f'{d}/files.json'; j=json.load(open(dl(f'https://api.polyhaven.com/files/{id}',jf))); m={}
    pick=lambda *ks:next((j[k][res if res in j[k] else '1k'] for k in ks if k in j),None)
    for key,ks in dict(alb=('Diffuse','diffuse','col_1','Color'),nrm=('nor_gl',),rough=('Rough','rough'),ao=('AO','ao'),disp=('Displacement','disp')).items():
        f=pick(*ks)
        if not f: continue
        e='jpg' if 'jpg' in f else 'png'; m[key]=dl(f[e]['url'],f'{d}/{res}_{key}.{e}')
    r={}
    a=cv2.imread(m['alb'],cv2.IMREAD_COLOR)[...,::-1]; r['alb']=gtex._S[a]; h=a.shape[0]
    r['nrm']=cv2.imread(m['nrm'],cv2.IMREAD_COLOR)[...,::-1] if 'nrm' in m else np.full(a.shape,(128,128,255),np.uint8)
    g=lambda k,v:(cv2.imread(m[k],cv2.IMREAD_UNCHANGED) if k in m else None)
    for k,v in(('rough',.8),('ao',1.),('disp',.5)):
        x=g(k,v)
        if x is None: r[k]=np.full((h,h),v,np.float32); continue
        if x.ndim==3: x=x[...,1]
        x=x.astype(np.float32)/(65535. if x.dtype==np.uint16 else 255.); r[k]=cv2.resize(x,(h,h),interpolation=cv2.INTER_AREA) if x.shape[0]!=h else x
    dm=PH.get(id,{}).get('dimensions') or [2000,2000]; r['m']=dm[0]/1000.; return r
def wblur(a,s):
    """wrapping gaussian blur"""
    k=int(min(a.shape[0]//2-1,max(1,math.ceil(s*3)))); b=np.pad(a,((k,k),(k,k))+((0,0),)*(a.ndim-2),'wrap'); return cv2.GaussianBlur(b,(0,0),s)[k:-k,k:-k]
def flatten(alb,amt=.8,frac=.12):
    lo=wblur(alb,alb.shape[0]*frac); mean=alb.reshape(-1,3).mean(0); return np.clip(alb*(1+amt*(mean/np.maximum(lo,1e-3)-1)),0,1)
def tone(alb,mean=None,sat=1.,contrast=1.):
    l=alb@np.array([.2126,.7152,.0722]); a=l[...,None]+(alb-l[...,None])*sat; m=a.reshape(-1,3).mean(0); a=m+(a-m)*contrast
    if mean is not None: a=a*(np.asarray(mean,float)*np.ones(3)/np.maximum(a.reshape(-1,3).mean(0),1e-4))
    return np.clip(a,0,1).astype(np.float32)
def srgb(l): return gtex._enc(np.asarray(l,np.float32))
def n_from_h(h,metres,depth,scale=1.):
    """height 0..1 * depth (m) over a tile of `metres` -> GL normal (uint8), wrapping"""
    px=metres/h.shape[1]; z=h*depth; gx=(np.roll(z,-1,1)-np.roll(z,1,1))/(2*px)*scale; gy=(np.roll(z,-1,0)-np.roll(z,1,0))/(2*px)*scale; n=np.stack([-gx,gy,np.ones_like(gx)],2); n/=np.linalg.norm(n,axis=2,keepdims=True); return np.clip((n+1)*127.5+.5,0,255).astype(np.uint8)
def n_mix(a,b,k=1.):
    """add detail normal b onto a"""
    x=a.astype(np.float32)/127.5-1; y=b.astype(np.float32)/127.5-1; n=np.stack([x[...,0]+y[...,0]*k,x[...,1]+y[...,1]*k,x[...,2]],2); n/=np.linalg.norm(n,axis=2,keepdims=True); return np.clip((n+1)*127.5+.5,0,255).astype(np.uint8)
def ao_from_h(h,s=(2,6,18),k=1.6):
    a=np.ones_like(h)
    for q in s: a*=np.clip(1-k*np.maximum(wblur(h,q)-h,0),0,1)
    return a
def pnoise(n,cells,seed=0,oct=4,gain=.5):
    """tileable value noise n x n, 0..1"""
    rs=np.random.RandomState(seed); r=np.zeros((n,n),np.float32); amp=1.; tot=0
    for o in range(oct):
        c=min(n,cells*2**o); g=rs.rand(c,c).astype(np.float32); g=np.pad(g,2,'wrap'); u=(np.arange(n)+.5)/n*c+1.5; M=np.meshgrid(u.astype(np.float32),u.astype(np.float32)); r+=amp*cv2.remap(g,M[0],M[1],cv2.INTER_CUBIC); tot+=amp; amp*=gain
    r/=tot; return np.clip((r-r.min())/(np.ptp(r)+1e-9),0,1)
def rot(a,k=0): return np.rot90(a,k)
SETS={}; INFO={}
def reg(name,metres,**kw):
    def d(fn): SETS[name]=(fn,metres,kw); return fn
    return d
def ship(name,metres,alb,nrm,rough,ao=1.,metal=0.,height=.5,opacity=None,size=1024,osz=512,credit=None,cut=.5):
    f=f'{OUT}/{name}.gtex'; r8=lambda x:x if np.isscalar(x) else (np.clip(x,0,1)*255+.5).astype(np.uint8)
    gtex.make_set(f,albedo=srgb(alb) if alb.dtype!=np.uint8 else alb,normal=nrm,rough=r8(rough),metal=r8(metal),ao=r8(ao),height=r8(height),opacity=None if opacity is None else r8(opacity),size=size,orm_size=osz,extra={'metres':metres,'source':credit or 'procedural'},cut=cut)
    return f
def scan(name,id,mean=None,sat=1.,metres=None,flat=.8,contrast=1.,rough=(1.,0.),nk=1.,res='1k',k90=0,post=None,size=1024):
    """register a Poly Haven scan based set"""
    def fn():
        t=ph(id,res); a=tone(flatten(t['alb'],flat),mean,sat,contrast); n=t['nrm']; r=np.clip(t['rough']*rough[0]+rough[1],.04,1); ao,h=t['ao'],t['disp']; m=metres or t['m']
        if k90:   # rotate 90 deg (normals re-oriented)
            a,r,ao,h=[np.rot90(x) for x in(a,r,ao,h)]; q=np.rot90(n).astype(np.int16); n=np.stack([255-q[...,1],q[...,0],q[...,2]],2).clip(0,255).astype(np.uint8)
        if nk!=1: x=n.astype(np.float32)/127.5-1; x[...,:2]*=nk; x/=np.linalg.norm(x,axis=2,keepdims=True); n=np.clip((x+1)*127.5+.5,0,255).astype(np.uint8)
        if post: a,n,r,ao,h=post(a,n,r,ao,h)
        ship(name,m,a.astype(np.float32),n,r,ao,0.,h,size=size,credit=f'polyhaven:{id}'); return m
    SETS[name]=(fn,metres,dict(ph=id))
# ---- scans ---------------------------------------------------------------------------------------------------------------------------------
def _stain(id,k):
    def f(a,n,r,ao,h):
        t=ph(id); l=flatten(t['alb'],.35).mean(2); l=cv2.resize(l/l.mean(),(a.shape[1],a.shape[0])); return a*np.clip(1+(l-1)*k,.4,1.25)[...,None],n,r,ao,h
    return f
scan('plaster','painted_plaster_wall',mean=.62,sat=.12,metres=2.0,post=_stain('white_plaster_02',.35))
scan('plaster_worn','white_plaster_02',mean=.55,sat=.35,metres=2.5,flat=.55,contrast=1.05)
scan('render_grey','grey_plaster',mean=(.285,.265,.23),sat=.55,metres=2.5,flat=.6)
scan('stucco','white_stucco_02',mean=.6,sat=.1,metres=1.6)
scan('concrete_smooth','concrete_wall_008',mean=(.42,.41,.385),sat=.6)
scan('concrete_board','concrete_wall_007',mean=(.38,.37,.345),sat=.6)
scan('concrete_worn','concrete_floor_02',mean=(.30,.295,.275),sat=.5,flat=.65)
scan('concrete_floor','concrete_floor_worn_001',mean=(.33,.33,.32),sat=.4)
scan('stone_ashlar','sandstone_blocks_08',mean=(.50,.44,.35),sat=.7)
scan('stone_white','marble_01',mean=(.66,.63,.57),sat=.5,rough=(1.,.12))
scan('stone_slab','large_floor_tiles_02',mean=(.36,.355,.34),sat=.5)
scan('granite','granite_tile_04',mean=(.30,.285,.265),sat=.6)
scan('granite_dark','granite_tile',mean=(.12,.12,.125),sat=.5)
scan('terrazzo','terrazzo_tiles',mean=(.52,.50,.46),sat=.35,rough=(.8,0))
scan('terracotta','terracotta_floor_tiles',mean=(.36,.17,.10),sat=.8)
scan('pavers','rectangular_paving',mean=(.36,.33,.29),sat=.5)
scan('pavers_red','concrete_pavers_02',mean=(.33,.20,.15),sat=.9)
scan('cobble','stone_tiles_03',mean=(.30,.29,.26),sat=.6)
scan('roof_clay','clay_roof_tiles_02',mean=(.36,.17,.09),sat=.8,contrast=.85)
scan('wood_floor','wood_floor',mean=(.33,.20,.115),sat=.95)
scan('parquet','herringbone_parquet',mean=(.36,.23,.125),sat=.9)
scan('wood_old','old_wood_floor',mean=(.20,.135,.09),sat=.9)
scan('wood_deck','wood_planks_grey',mean=(.27,.245,.215),sat=.8)
scan('wood_brown','weathered_brown_planks',mean=(.26,.17,.105),sat=.95)
scan('wood_dark','wood_table_001',mean=(.105,.05,.03),sat=.95,rough=(1.,.12))
scan('wood_oak','oak_veneer_01',mean=(.42,.29,.17),sat=.95)
scan('wood_paint','white_planks_clean',mean=.60,sat=.1)
scan('wood_paint_worn','blue_painted_planks',mean=.42,sat=.12,contrast=.9)
scan('timber','rough_wood',mean=(.25,.20,.15),sat=.8)
scan('metal_rust','rusty_metal_02',mean=(.30,.16,.09),sat=.9)
scan('metal_plate','metal_plate',mean=.30,sat=.2)
scan('corrugated','corrugated_iron',mean=.52,sat=.15)
scan('shutter','painted_metal_shutter',mean=.5,sat=.1)
scan('fabric','rough_linen',mean=.55,sat=.05)
scan('velvet','velour_velvet',mean=.40,sat=.05)
scan('leather','fabric_leather_02',mean=(.17,.09,.05),sat=.9)
scan('carpet','dirty_carpet',mean=.34,sat=.1,metres=1.0)
scan('ceiling','ceiling_interior',mean=.68,sat=.08,metres=1.6,nk=.6)
scan('track','rubberized_track',mean=(.30,.085,.06),sat=.9)
scan('turf','leafy_grass',mean=(.075,.115,.035),sat=1.)
scan('mud_plaster','clay_plaster',mean=(.42,.31,.205),sat=.72)
scan('dust','dirt_floor',mean=(.47,.375,.27),sat=.62,flat=.9)
scan('dust_gravel','gravelly_sand',mean=(.44,.35,.255),sat=.6)
scan('sand','sandy_gravel',mean=(.40,.345,.27),sat=.8)
scan('tile_checker','floor_tiles_06',mean=(.36,.32,.27),sat=.6)
scan('tile_beige','floor_tiles_08',mean=(.47,.40,.31),sat=.7)
scan('tile_white','long_white_tiles',mean=(.66,.65,.61),sat=.4)
# ---- procedural -----------------------------------------------------------------------------------------------------------------------------
def adobe(n,M,seed,bw=(.070,.100),bh=(.205,.245),mort=(.012,.028),gap=(.006,.016),lean=3.5):
    """height, tint and joint mask of 'bookshelf' adobitos: tall hand-made bricks (about 1 : 2.7) side by side in courses, a thin mud bed between the courses.
    proportions and course height (.23-.27 m) read off the photographs of 2017 and 2022 with the solved cameras"""
    rs=np.random.RandomState(seed); px=M/n; courses=[]; y=0.
    while y<M-.12: h,m=rs.uniform(*bh),rs.uniform(*mort); courses.append([y,h,m]); y+=h+m
    k=M/y; courses=[[p*k,q*k,r*k] for p,q,r in courses]; YY,XX=np.mgrid[0:n,0:n].astype(np.float32)*px
    Yw=YY+(pnoise(n,2,seed+5,3)-.5)*.06+(pnoise(n,20,seed+6,3)-.5)*.010; Xw=XX+(pnoise(n,22,seed+8,3)-.5)*.010
    H=.60+.30*(pnoise(n,36,seed+1,4)-.5); tint=np.ones((n,n),np.float32); joint=np.ones((n,n),np.float32)
    for a,b,c in courses:
        x=0.; xs=[]
        while x<M-.04: w,g=rs.uniform(*bw),rs.choice([.35,1.,1.7],p=[.38,.40,.22])*rs.uniform(*gap); xs.append([x,w,g]); x+=w+g
        kk=M/x; tilt=rs.normal(0,1.6)
        for x0,w,g in xs:
            ang=math.radians(tilt+rs.normal(0,lean)*.6); hw=w*kk/2; hh=b/2*rs.uniform(.90,1.03); cx,cy=x0*kk+hw+g*kk/2,a+c/2+b/2+rs.normal(0,.003); top=rs.uniform(.70,1.); tn=rs.uniform(.90,1.09); er=max(0,rs.normal(-.1,.22)); sk=rs.normal(0,.10); sv=rs.normal(0,.08)
            for oy in(-M,0,M):
                for ox in(-M,0,M):
                    x1,x2,y1,y2=[int(max(0,min(n,v/px))) for v in(cx+ox-hw-.05,cx+ox+hw+.05,cy+oy-hh-.06,cy+oy+hh+.06)]
                    if x2<=x1 or y2<=y1: continue
                    X=Xw[y1:y2,x1:x2]-cx-ox; Y=Yw[y1:y2,x1:x2]-cy-oy; u=(X*math.cos(ang)+Y*math.sin(ang))/hw; v=(-X*math.sin(ang)+Y*math.cos(ang))/hh
                    q=(np.abs(u)**3.2+np.abs(v)**7)**(1/3.2); inn=q<1; z=top*(1-er*.5*np.clip(np.abs(v)-.3,0,1))*(.42+.58*np.sqrt(np.clip(1-q**2.6,0,1)))*(1+sk*u+sv*v)   # pillow: full in the middle, falling away to the seams
                    s_=H[y1:y2,x1:x2]; t_=tint[y1:y2,x1:x2]; j_=joint[y1:y2,x1:x2]; s_[inn]=z[inn]; t_[inn]=tn; j_[inn]=0
        band=(Yw>a+c/2+b*.07)&(Yw<a+c/2+b*.93)&(joint>.5); fill=pnoise(n,26,seed+13,2)[band]; H[band]=np.where(fill>.60,.46,.04)+.10*H[band]; joint[band]=np.where(fill>.60,.25,1.); joint[(joint>.5)&~band]=.10                                      # open seams between neighbours; the bed joints keep their mud
    return np.clip(H,0,1),tint,joint
def _adobe(name,M,seed,size=1024,smear=.0,**kw):
    def fn():
        n=size; H,t,j=adobe(n,M,seed,**kw); d=ph('clay_plaster'); det=cv2.resize(d['disp'],(n,n)); det=(det-wblur(det,20)); lump=pnoise(n,30,seed+3,4)-.5
        if smear: m=np.clip((pnoise(n,7,seed+21,3)-(1-smear))*7,0,1); m=m*m*(3-2*m); H=H*(1-m)+(.80+.16*lump+.10*H)*m; t=t*(1-m)+m; j=j*(1-m)       # places where the old mud render still covers the bricks
        H=wblur(np.clip(H*.92+det*.22+lump*.12,0,1),.7); ao=ao_from_h(H,(3,8,20),1.35); base=tone(flatten(cv2.resize(d['alb'],(n,n))),(.43,.315,.21),.62); lo=pnoise(n,4,seed+9,4)[...,None]
        a=base*t[...,None]*(.86+.28*lo); a=a*(.50+.50*ao[...,None]); a=a*(1-.86*np.clip(wblur(j,.6)*1.25,0,1)[...,None])
        nr=n_from_h(H,M,.040); nd=cv2.resize(d['nrm'],(n,n)); ship(name,M,np.clip(a,0,1).astype(np.float32),n_mix(nr,nd,.6),np.full((n,n),.94,np.float32),ao,0.,H,size=n,osz=n//2,credit='procedural + polyhaven:clay_plaster'); return M
    SETS[name]=(fn,M,dict(ph='clay_plaster'))
_adobe('adobe_shelf',2.0,11)
_adobe('adobe_shelf_b',2.0,29,bh=(.200,.235),lean=6,smear=.36)          # weathered: same bricks, partly under old mud
def _adobe_top():
    """walked tops of the platforms: dry mud with shallow hollows, fine cracks and a few brick ends showing through"""
    n=1024; M=2.0; d=ph('dirt_floor'); det=cv2.resize(d['disp'],(n,n)); det=det-wblur(det,25); big=pnoise(n,3,43,4); mid=pnoise(n,13,44,4)
    H0,t,j=adobe(n,M,41,bw=(.10,.14),bh=(.15,.20),mort=(.012,.02),lean=5); show=np.clip((pnoise(n,3,47,4)-.60)*8,0,1); show=show*show*(3-2*show)
    H=.52+.34*(big-.5)+.42*(mid-.5); H=H+show*.16*(wblur(H0,2.)-.75); ids,bd=voronoi(n,9,48)[:2]; wob=np.abs(pnoise(n,7,51,3)-.5); cr=np.maximum(np.clip(1-bd/2.2,0,1),np.clip(1-wob/.006,0,1)*.8)*np.clip((pnoise(n,4,49,3)-.44)*6,0,1); H=wblur(np.clip(H+det*.30,0,1),1.)-.10*cr
    H=np.clip(H,0,1); ao=ao_from_h(H,(3,9),1.); a=tone(flatten(cv2.resize(d['alb'],(n,n)),.9),(.46,.36,.255),.55)*(.72+.28*ao[...,None])*(.93+.14*big[...,None])*(1-.55*cr[...,None])
    ship('adobe_top',M,np.clip(a,0,1).astype(np.float32),n_mix(n_from_h(H,M,.030),cv2.resize(d['nrm'],(n,n)),.7),np.full((n,n),.95,np.float32),ao,0.,H,credit='procedural + polyhaven:dirt_floor'); return M
SETS['adobe_top']=(_adobe_top,2.0,dict(ph='dirt_floor'))
def voronoi(n,k,seed,jit=.9,stretch=1.):
    """tileable cells: returns id map, distance to border (px), centres (0..1)"""
    from scipy.spatial import cKDTree
    rs=np.random.RandomState(seed); g=(np.stack(np.meshgrid(np.arange(k),np.arange(k)),2).reshape(-1,2)+.5+(rs.rand(k*k,2)-.5)*jit)/k; P=np.concatenate([g+[a,b] for a in(-1,0,1) for b in(-1,0,1)]); u=(np.arange(n)+.5)/n; X,Y=np.meshgrid(u,u); d,i=cKDTree(P*[stretch,1]).query(np.column_stack([X.ravel()*stretch,Y.ravel()]),k=3)
    p=np.column_stack([X.ravel()*stretch,Y.ravel()]); a=P[i[:,0]]*[stretch,1]; e=np.full(len(p),9.)
    for q in(1,2): b=P[i[:,q]]*[stretch,1]; m=(a+b)/2; w=(b-a); w/=np.linalg.norm(w,axis=1,keepdims=True); e=np.minimum(e,((m-p)*w).sum(1))
    return (i[:,0]%(k*k)).reshape(n,n),(e*n).reshape(n,n),g
def _concrete_tiles_height(edge,g=3.,r=4.): return np.clip((edge-g)/r,0,1)
def mosaic(name,M,k,colour,seed=3,gloss=.16,n=1024,grout=(.36,.34,.31)):
    """broken-tile (trencadis) mosaic; colour(uv[k,2], rs)->linear rgb per shard"""
    def fn():
        ids,e,c=voronoi(n,k,seed,.95); rs=np.random.RandomState(seed+1); col=np.asarray(colour(c,rs),np.float32)*rs.uniform(.86,1.10,(len(c),1)); h=_concrete_tiles_height(e,2.2,3.0); t=h[...,None]; dirt=pnoise(n,6,seed+2,4)[...,None]
        a=(col[ids]*(1-.10*dirt))*t+np.array(grout)*(.75+.5*pnoise(n,48,seed+4,3)[...,None])*(1-t); tilt=(rs.rand(len(c),2)-.5)*.07; nr=n_from_h(wblur(h,.7),M,.006).astype(np.float32)/127.5-1; nr[...,0]+=tilt[ids][...,0]*h; nr[...,1]+=tilt[ids][...,1]*h; nr/=np.linalg.norm(nr,axis=2,keepdims=True)
        ship(name,M,np.clip(a,0,1).astype(np.float32),np.clip((nr+1)*127.5+.5,0,255).astype(np.uint8),(gloss+.10*dirt[...,0])*h+.85*(1-h),.6+.4*h,0.,h*.6+.2,size=n,osz=n//2); return M
    SETS[name]=(fn,M,{})
_pal=lambda *h:np.array([gtex._S[[int(x[i:i+2],16) for i in(0,2,4)]] for x in h])
def _c_waves(c,rs):
    P=_pal('0E4C6B','1C7A94','56B0B5','E9E4D2','F2A900','D9532C'); y=c[:,1]+.055*np.sin(c[:,0]*4*PI)+.02*np.sin(c[:,0]*10*PI+1); b=np.floor((y%1)*8).astype(int); m=np.array([0,1,3,1,0,2,4,5]); return P[m[b%8]]
def _c_sun(c,rs):
    P=_pal('F2A900','E4682B','B5292B','F4E9CE','1C7A94','123B52'); d=c-.5; r=np.hypot(*d.T); a=np.arctan2(d[:,1],d[:,0]); ray=(np.sin(a*12)>0); o=np.where(r<.16,0,np.where(r<.20,3,np.where(r<.38,np.where(ray,1,3),np.where(r<.42,2,np.where(rs.rand(len(c))<.18,4,5))))); return P[o]
def _c_field(c,rs): P=_pal('C8462B','DB7A35','F0C04C','2F6F62','E8E0CC','8C2F39'); w=.5+.5*np.sin(c[:,0]*2*PI*2+np.sin(c[:,1]*2*PI)*2.2); return P[np.clip((w*5+rs.rand(len(c))*1.2),0,5).astype(int)]
def _c_night(c,rs): P=_pal('0D2536','173F5F','20639B','3CAEA3','E9E4D2'); q=rs.rand(len(c)); v=c[:,1]*2*PI; return P[np.where(q<.05,4,np.clip(2+1.6*np.sin(v+2*np.sin(c[:,0]*2*PI))+(q-.5),0,3).astype(int))]
PI=math.pi
mosaic('mosaic_waves',1.6,34,_c_waves,3); mosaic('mosaic_sun',1.6,36,_c_sun,7); mosaic('mosaic_field',1.6,32,_c_field,11); mosaic('mosaic_night',1.6,32,_c_night,17)
mosaic('mosaic_white',1.2,30,lambda c,rs:_pal('E9E4D2','F4F1E6','D8D4C4','CFE0E0')[rs.randint(0,4,len(c))],23)
def _tiles(name,M,cells,paint,n=1024,joint=.0018,gloss=.32,wear=.35,seed=1,grout=(.30,.28,.25)):
    """regular square cement/ceramic tiles; paint(u,v,i,j)->rgb linear for tile-local u,v in 0..1"""
    def fn():
        u=(np.arange(n)+.5)/n*cells; X,Y=np.meshgrid(u,u); i,j=np.floor(X).astype(int),np.floor(Y).astype(int); fu,fv=X-i,Y-j; a=np.asarray(paint(fu,fv,i,j),np.float32); rs=np.random.RandomState(seed); t=rs.uniform(.92,1.06,(cells,cells))[j,i]; e=np.minimum(np.minimum(fu,1-fu),np.minimum(fv,1-fv))*M/cells; h=np.clip((e-joint)/.0025,0,1); w=pnoise(n,5,seed+3,5); f=pnoise(n,90,seed+4,3)
        a=a*t[...,None]*(1-wear*.45*np.clip(w-.45,0,1)[...,None])*(1-.10*f[...,None]); a=a*(1-wear*.2)+wear*.2*np.array([.42,.39,.34])*w[...,None]; a=a*h[...,None]+np.array(grout)*(1-h[...,None]); nr=n_mix(n_from_h(wblur(h,.8),M,.0025),n_from_h(pnoise(n,140,seed+7,3),M,.0006)); ship(name,M,np.clip(a,0,1).astype(np.float32),nr,np.clip((gloss+.28*w*wear+.05*f)*h+.9*(1-h),0,1),.7+.3*h,0.,h*.5+.25,size=n,osz=n//2); return M
    SETS[name]=(fn,M,{})
def _hyd_a(u,v,i,j):
    """8-petal star with quarter circles joining four tiles (original drawing)"""
    P=_pal('E6DCC4','8E3B2E','2E4A57','C99A3B'); x,y=u-.5,v-.5; r=np.hypot(x,y); a=np.arctan2(y,x); q=np.zeros(u.shape,int); q[r<.40+.05*np.cos(a*8)]=2; q[r<.30+.075*np.cos(a*8)]=0; q[r<.17+.05*np.cos(a*4)]=1; q[r<.07]=3; c=np.minimum(np.minimum(np.hypot(u,v),np.hypot(1-u,v)),np.minimum(np.hypot(u,1-v),np.hypot(1-u,1-v))); q[c<.24]=1; q[c<.19]=0; q[c<.12]=3; return P[q]
def _hyd_b(u,v,i,j):
    P=_pal('D9D2C0','4C5B52','A9583E','1F2E33'); s=((i+j)%2); x=np.where(s==0,u,1-u); d=np.abs(x-v); q=np.where(d<.10,1,0); q=np.where((np.abs(x+v-1)<.07)&(d>.10),2,q); c=np.minimum(np.hypot(u-.5,v-.5),9); q=np.where(c<.17,3,q); q=np.where(c<.11,0,q); k=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v)); q=np.where(k<.045,3,q); return P[q]
_tiles('hydraulic_a',1.6,8,_hyd_a,seed=5); _tiles('hydraulic_b',1.6,8,_hyd_b,seed=9)
_tiles('church_floor',2.4,6,lambda u,v,i,j:_pal('C9B48A','D3C29C','2A211C')[np.where((np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))<.0),2,(i+j)%2)],seed=13,gloss=.22,wear=.5)
_tiles('church_floor_b',2.4,8,lambda u,v,i,j:_pal('CDB98F','2B221D')[(i+j)%2],seed=15,gloss=.2,wear=.5)
def _c_brown(c,rs):
    P=_pal('7A2F22','94432F','A9573E','B9745A','D9C3A8','EFE7D6','6B2A22','C58E72'); return P[rs.choice(8,len(c),p=[.17,.19,.17,.10,.10,.13,.08,.06])]
mosaic('mosaic_brown',1.6,17,_c_brown,29,gloss=.20,grout=(.52,.49,.43))
def _river():
    """dry-looking wall of rounded river stones laid in rows in mortar (terrace risers)"""
    n=1024; M=1.4; rs=np.random.RandomState(41); px=n/M; H=.16*pnoise(n,40,3,4)+.05; pal=_pal('8F8271','A8987F','6E655A','B6A68E','7E7365','978466','5F5A53','A48B72'); col=np.zeros((n,n,3),np.float32)+np.array([.235,.205,.165],np.float32); msk=np.zeros((n,n),np.float32); R_=11; rh=M/R_
    for j in range(R_):
        x=0.; xs=[]; o=rs.uniform(0,M)
        while x<M-.05: w=rs.uniform(.105,.205); xs.append((x,w)); x+=w+.012
        k=M/x
        for x0,w in xs:
            w*=k; cx=(x0*k+w/2+o)*px; cy=(j+.5+rs.uniform(-.06,.06))*rh*px; a=w*px*.5*rs.uniform(.94,1.0); b=rh*px*.5*rs.uniform(.84,.98); th=rs.uniform(-.10,.10); c=pal[rs.randint(8)]*rs.uniform(.80,1.15); q=rs.uniform(2.1,2.9); R=int(max(a,b)*1.15)+2
            yy,xx=np.mgrid[-R:R+1,-R:R+1].astype(np.float32); u=xx*math.cos(th)+yy*math.sin(th); v=-xx*math.sin(th)+yy*math.cos(th); d=(np.abs(u)/a)**q+(np.abs(v)/b)**q; z=np.sqrt(np.clip(1-d,0,1))*rs.uniform(.62,.80)+.20; m=d<1; iy=(int(cy)+np.arange(-R,R+1))%n; ix=(int(cx)+np.arange(-R,R+1))%n; S=H[np.ix_(iy,ix)]; g=m&(z>S); S[g]=z[g]; H[np.ix_(iy,ix)]=S; K=col[np.ix_(iy,ix)]; K[g]=c; col[np.ix_(iy,ix)]=K; Q=msk[np.ix_(iy,ix)]; Q[g]=1; msk[np.ix_(iy,ix)]=Q
    H=wblur(H,1.); f=pnoise(n,90,8,4)[...,None]; ao=ao_from_h(H,(3,8,20),1.25); a=col*(.80+.40*f)*np.where(msk[...,None]>0,1,.8+.4*pnoise(n,160,12,3)[...,None]); dust=pnoise(n,7,9,4)[...,None]*.30; a=(a*(1-dust)+np.array([.36,.32,.26])*dust)*(.42+.58*ao[...,None]); ship('river_stone',M,np.clip(a,0,1).astype(np.float32),n_from_h(H,M,.055),np.full((n,n),.88,np.float32),ao,0.,H); return M
SETS['river_stone']=(_river,1.4,{})
def _btile():
    """black glazed tiles 10 x 20 cm, stacked upright, pale grey joints"""
    n=1024; M=.8; u=(np.arange(n)+.5)/n; X,Y=np.meshgrid(u*8,u*4); i,j=np.floor(X).astype(int),np.floor(Y).astype(int); fu,fv=X-i,Y-j; rs=np.random.RandomState(5); e=np.minimum(np.minimum(fu,1-fu)*M/8,np.minimum(fv,1-fv)*M/4); h=np.clip((e-.0016)/.002,0,1); v=rs.uniform(.75,1.35,(4,8))[j,i]; t=rs.rand(4,8,2)[j,i]-.5; w=pnoise(n,6,7,5); a=np.array([.020,.022,.025])*v[...,None]+.012*w[...,None]; a=a*h[...,None]+np.array([.17,.165,.155])*(1-h[...,None]); nr=n_from_h(wblur(h,.8),M,.002).astype(np.float32)/127.5-1; nr[...,0]+=t[...,0]*.02*h; nr[...,1]+=t[...,1]*.02*h; nr/=np.linalg.norm(nr,axis=2,keepdims=True)
    ship('tile_black',M,np.clip(a,0,1).astype(np.float32),np.clip((nr+1)*127.5+.5,0,255).astype(np.uint8),(.10+.16*w)*h+.85*(1-h),.75+.25*h,0.,h*.5+.25,size=n,osz=n//2); return M
SETS['tile_black']=(_btile,.8,{})
_tiles('tile_kitchen',1.2,8,lambda u,v,i,j:_pal('EDEAE0','E6E3D8')[(i*7+j*3)%2],seed=19,gloss=.12,wear=.25)
_tiles('tile_blue',1.2,8,lambda u,v,i,j:_pal('2B6E86','32788F','256279')[(i*5+j*7+i*j)%3],seed=21,gloss=.12,wear=.25)
def _rock():
    """Lima cliff conglomerate: rounded river cobbles in a sandy matrix"""
    n=1024; M=3.0; rs=np.random.RandomState(4); H=.25*pnoise(n,6,1,5)+.10*pnoise(n,60,2,3); col=np.zeros((n,n,3),np.float32); msk=np.zeros((n,n),np.float32); pal=_pal('8C8478','6F6A63','A59A88','7B6A58','9A8F80','5E5B57')
    r=np.concatenate([rs.uniform(.06,.16,90),rs.uniform(.03,.07,420),rs.uniform(.012,.03,1500)]); px=n/M; YY,XX=np.mgrid[0:n,0:n].astype(np.float32)
    for q in r:
        cx,cy=rs.rand(2)*n; a=q*px*rs.uniform(.85,1.25); b=a*rs.uniform(.6,.95); th=rs.uniform(-.5,.5); c=pal[rs.randint(6)]*rs.uniform(.75,1.15); R=int(a*1.1)+2
        yy,xx=np.mgrid[-R:R+1,-R:R+1].astype(np.float32); u=xx*math.cos(th)+yy*math.sin(th); v=-xx*math.sin(th)+yy*math.cos(th); d=(np.abs(u)/a)**2.3+(np.abs(v)/b)**2.3; z=np.sqrt(np.clip(1-d,0,1))*min(1,q/.10)*.75+.25; m=d<1; iy=(int(cy)+np.arange(-R,R+1))%n; ix=(int(cx)+np.arange(-R,R+1))%n; S=H[np.ix_(iy,ix)]; g=m&(z>S); S[g]=z[g]; H[np.ix_(iy,ix)]=S; K=col[np.ix_(iy,ix)]; K[g]=c; col[np.ix_(iy,ix)]=K; Q=msk[np.ix_(iy,ix)]; Q[g]=1; msk[np.ix_(iy,ix)]=Q
    d=ph('excavated_soil_wall'); mat=tone(flatten(cv2.resize(d['alb'],(n,n)),.9),(.36,.285,.205),.5); f=pnoise(n,120,8,3)[...,None]; ao=ao_from_h(H,(3,8,22),1.1); a=np.where(msk[...,None]>0,col*(.8+.4*f),mat); dust=pnoise(n,8,9,4)[...,None]*.45; a=(a*(1-dust)+np.array([.40,.33,.25])*dust)*(.5+.5*ao[...,None])
    ship('rock_cliff',M,np.clip(a,0,1).astype(np.float32),n_from_h(H,M,.09),np.full((n,n),.93,np.float32),ao,0.,H,credit='procedural + polyhaven:excavated_soil_wall'); return M
SETS['rock_cliff']=(_rock,3.0,dict(ph='excavated_soil_wall'))
def _grille():
    n=512; M=.25; u=(np.arange(n)+.5)/n*10; X,Y=np.meshgrid(u,u); d=np.minimum(np.abs(X-np.round(X)),np.abs(Y-np.round(Y))); o=(d<.16).astype(np.float32); ship('mesh_grille',M,np.full((n,n,3),.5,np.float32),n_from_h(wblur(o,1.5),M,.002),.45,1.,1.,o,opacity=o,size=n,osz=n//2); return M
SETS['mesh_grille']=(_grille,.25,{})
def _gold():
    n=512; M=1.; h=pnoise(n,24,5,5); a=np.array([.83,.60,.26])*(.78+.3*pnoise(n,7,6,4)[...,None]); ship('gold_leaf',M,np.clip(a,0,1).astype(np.float32),n_from_h(h,M,.004),.28+.25*pnoise(n,12,7,4),1.,.85,h,size=n,osz=n//2); return M
def _mpaint():
    """brushed-on marine paint over steel: orange peel, roller streaks, a few chips and rust freckles"""
    n=1024; M=1.6; a=pnoise(n,5,71,5); b=pnoise(n,150,72,3); st=cv2.resize(pnoise(256,40,73,3),(n,n))[:, :]; st=wblur(np.repeat(pnoise(n,64,74,3)[:1],n,0)*.5+pnoise(n,64,75,3)*.5,2.); chips=np.clip((pnoise(n,46,76,4)-.80)*14,0,1)*np.clip((a-.45)*5,0,1); H=.6+.10*(b-.5)+.08*(st-.5)-.35*chips; base=.55*(.93+.09*a+.05*(st-.5)); alb=np.repeat(base[...,None],3,2)*(1-chips[...,None])+np.array([.20,.10,.055])*chips[...,None]
    ship('metal_paint',M,np.clip(alb,0,1).astype(np.float32),n_from_h(H,M,.0022),np.clip(.36+.16*a+.4*chips,0,1),1.,.0,H); return M
SETS['metal_paint']=(_mpaint,1.6,{})
SETS['gold_leaf']=(_gold,1.,{})
def _shingle():
    """timber shingles with rounded butts, staggered rows (exposure 0.16 m), neutral grey: tint it"""
    n=1024; M=1.6; rs=np.random.RandomState(12); px=n/M; H=np.zeros((n,n),np.float32); T=np.ones((n,n),np.float32); rows=10; e=M/rows; YY,XX=np.mgrid[0:n,0:n].astype(np.float32)/px; warp=(pnoise(n,40,3,3)-.5)*.006
    P={}
    for r in range(rows):
        xs=[]; x=0.
        while x<M-.05: w=rs.uniform(.12,.19); xs.append([x,w]); x+=w
        k=M/x; off=(r%2)*.075+rs.uniform(0,.03); P[r]=[(x0*k+off,w*k,(r+1)*e+rs.uniform(-.006,.010),rs.uniform(.80,1.14),rs.uniform(-.05,.07)) for x0,w in xs]
    for r,ymax in [(r,9.) for r in range(rows-1,-1,-1)]+[(rows-1,e-.012)]:                             # lower rows first, upper rows overlap them; bottom butts once more for the wrap
        for x0,w,yb,t,lift in P[r]:
            hw=w/2-.003; cx=x0+w/2; R=min(hw,.055)
            for ox in(-M,0,M):
                for oy in(-M,0,M):
                    if not(-.12<cx+ox<M+.12) or not(-.05<yb+oy<M+.30): continue
                    a,b=int(max(0,(cx+ox-w)*px)),int(min(n,(cx+ox+w)*px)); c,d=int(max(0,(yb+oy-e*1.75)*px)),int(min(n,(yb+oy+.02)*px))
                    if b<=a or d<=c: continue
                    X=np.abs(XX[c:d,a:b]-cx-ox+warp[c:d,a:b]); Y=yb+oy-YY[c:d,a:b]; m=(X<hw)&(Y>0)&(Y<ymax)&~((X>hw-R)&(Y<R)&((X-hw+R)**2+(Y-R)**2>R*R)); z=.90+lift-.42*np.clip(Y/(e*1.7),0,1); H[c:d,a:b][m]=z[m]; T[c:d,a:b][m]=t
    H=wblur(H,.7)+(pnoise(n,8,5,3)-.5)*.05; gr=wblur(pnoise(n,180,6,2),.6); gr=cv2.GaussianBlur(gr,(1,31),0); ao=ao_from_h(H,(3,8,18),1.5); a=.40*T*(.82+.30*pnoise(n,5,7,4))*(.90+.35*(gr-.5))*(.45+.55*ao); lich=np.clip((pnoise(n,14,8,5)-.66)*5,0,1)*.25; a=a*(1-lich)+.46*lich
    ship('shingle',M,np.repeat(np.clip(a,0,1)[...,None],3,2).astype(np.float32),n_from_h(H+.10*(gr-.5),M,.020),np.clip(.82+.1*(gr-.5),0,1),ao,0.,np.clip(H,0,1)); return M
SETS['shingle']=(_shingle,1.6,{})
def _lapboard():
    """painted lap siding, 0.15 m boards running along u, neutral (tint it): shadow gap, butt joints, brush grain, a few salt-weathered patches"""
    n=1024; M=1.2; rs=np.random.RandomState(9); px=n/M; YY,XX=np.mgrid[0:n,0:n].astype(np.float32)/px; e=.15; v=(YY/e); r=np.floor(v).astype(int)%8; f=v-np.floor(v); H=.30+.55*f; H=np.where(f>.955,.05,H); jt=rs.uniform(0,M,8); d=np.abs((XX-jt[r]+M/2)%M-M/2); H=np.where(d<.0016,H-.25,H); gr=pnoise(n,220,3,2); gr=cv2.GaussianBlur(np.concatenate([gr]*3,1),(61,1),0)[:,n:2*n]; gr=(gr-gr.min())/np.ptp(gr)
    H=wblur(H,.6)+.05*(gr-.5); ao=ao_from_h(H,(2,6),1.0); t=rs.uniform(.95,1.05,8)[r]; w=.5*np.clip((pnoise(n,9,11,5)-.74)*7,0,1)*np.clip((gr-.42)*6,0,1); a=.60*t*(.93+.12*pnoise(n,5,12,4))*(.60+.40*ao)*(.97+.10*(gr-.5)); a=np.repeat(a[...,None],3,2); a=a*(1-w[...,None]*.8)+np.array([.34,.29,.24])*w[...,None]*.8
    ship('lapboard',M,np.clip(a,0,1).astype(np.float32),n_from_h(H,M,.012),np.clip(.48+.25*w+.08*(gr-.5),0,1),ao,0.,np.clip(H,0,1)); return M
SETS['lapboard']=(_lapboard,1.2,{})
def _vasija():
    """painted clay jar, u twice round the body, v rim -> foot: original drawing (sea horizon, running waves, gulls, stepped hills)"""
    n=1024; S=2; N=n*S; P={k:tuple(int(c) for c in (np.array(gtex._S[[int(h[i:i+2],16) for i in(0,2,4)]])*65535)) for k,h in dict(cream='E9DFC6',black='1D1917',red='A63A26',ochre='D39A35',blue='2B5F8E',clay='6E3B25',teal='2E7D78').items()}; im=np.zeros((N,N,3),np.float32)
    f=lambda k:tuple(c/65535. for c in P[k]); band=lambda a,b,k:im.__setitem__((slice(int(a*N),int(b*N)),),np.array(f(k),np.float32)); px=lambda u,v:(int(round(u*N*16)),int(round(v*N*16)))
    def poly(pts,k):
        for o in(-1,0,1): cv2.fillPoly(im,[np.array([px(u+o,v) for u,v in pts],np.int32)],f(k),cv2.LINE_AA,4)
    def line(pts,k,w):
        for o in(-1,0,1): cv2.polylines(im,[np.array([px(u+o,v) for u,v in pts],np.int32)],False,f(k),int(w*N),cv2.LINE_AA,4)
    band(0,.03,'red'); band(.03,.33,'cream'); band(.33,.345,'black'); band(.345,.375,'blue'); band(.375,.39,'black'); band(.39,.66,'cream'); band(.66,.675,'black'); band(.675,.71,'ochre'); band(.71,.725,'black'); band(.725,.80,'cream'); band(.80,.81,'black'); band(.81,1,'clay')
    K=8                                                                     # neck: gulls over a swell
    for k in range(K):
        u=k/K; w=1/K; t=np.linspace(0,1,40); line([(u+w*x,.285+.018*math.sin(x*2*PI)) for x in t],'blue',.010); line([(u+w*x,.310+.012*math.sin(x*2*PI+.8)) for x in t],'teal',.006)
        cy=.10+.055*(k%2); c=u+w*.5; line([(c-w*.36,cy-.012),(c-w*.20,cy-.034),(c,cy+.004),(c+w*.20,cy-.034),(c+w*.36,cy-.012)],'black',.009); poly([(c-.006,cy),(c+.006,cy),(c,cy+.022)],'red')
        poly([(u+w*.0,.225),(u+w*.12,.205),(u+w*.24,.225),(u+w*.12,.245)],'ochre' if k%2 else 'red')
    K=6                                                                     # shoulder: big running waves (spiral crests)
    for k in range(K):
        u=k/K; w=1/K; th=np.linspace(0,3.4*PI,70); r=.060*(1-th/(3.9*PI)); cx,cy=u+w*.60,.515; sp=[(cx+r_*math.cos(-a+PI)*1.0,cy+r_*math.sin(-a+PI)*1.0) for a,r_ in zip(th,r)]; base=[(u-w*.40+w*x,.640-.128*(x**2.2)) for x in np.linspace(0,1,24)]
        poly([(u-w*.4,.655)]+base+[(u+w*.6,.655)],'blue'); line(base+[(cx-.060,.512)],'black',.012); line(sp,'black',.014); line([(cx+(r_-.012)*math.cos(-a+PI),cy+(r_-.012)*math.sin(-a+PI)) for a,r_ in zip(th[:44],r[:44])],'red',.005)
        for j in range(3): c=u+w*(.12+.10*j); poly([(c-.012,.425+.018*j),(c,.412+.018*j),(c+.012,.425+.018*j),(c,.438+.018*j)],('teal','red','ochre')[j])
    K=16                                                                    # belt: stepped hills
    for k in range(K):
        u=k/K; w=1/K; h=.075
        for j in range(4): poly([(u+w*(.06+.11*j),.80-h*.24*j),(u+w*(.94-.11*j),.80-h*.24*j),(u+w*(.94-.11*j),.80-h*.24*(j+1)),(u+w*(.06+.11*j),.80-h*.24*(j+1))],'black' if k%2 else 'red')
    a=cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA); w=pnoise(n,7,31,5)[...,None]; g=pnoise(n,80,32,3)[...,None]; a=a*(.86+.20*w)*(.95+.10*g); h=pnoise(n,60,33,3); ship('vasija',1.,np.clip(a,0,1).astype(np.float32),n_from_h(h,1.6,.0012),.34+.22*w[...,0],1.,0.,h*.3+.4); return 1.
SETS['vasija']=(_vasija,1.,{})
def _planks():
    """porcelain planks 1.2 x 0.2 m with narrow joints, light warm grey, faint grain along the plank (floors of the mall)"""
    n=1024; M=2.4; R_=12; rs=np.random.RandomState(12); y,x=np.mgrid[0:n,0:n]/n; row=np.minimum((y*R_).astype(int),R_-1); off=(np.arange(R_)*3%8)/8.+rs.uniform(-.03,.03,R_); u=(x*2+off[row]*2)%2; k=row*2+(u>=1); fu=np.minimum(u%1,1-u%1)*1.2; fv=np.minimum(y*R_-row,1-(y*R_-row))*.2; e=np.minimum(fu,fv); j=np.clip((e-.0011)/.0016,0,1); t=rs.uniform(-1,1,2*R_)[k]; hue=rs.uniform(-1,1,2*R_)[k]
    gr=cv2.resize(rs.rand(n//2,24).astype(np.float32),(n,n),interpolation=cv2.INTER_CUBIC); gr=cv2.GaussianBlur(gr,(0,0),1.); gr=(gr-gr.mean())/gr.std(); w=pnoise(n,6,5,4)-.5; v=.50*(1+.045*t+.030*gr*(.6+.8*(pnoise(n,9,8,3)))+.05*w); a=v[...,None]*(np.array([1.,.985,.955])*(1+np.array([.012,0,-.014])*hue[...,None])); a=a*(.42+.58*j[...,None]); H=np.clip(.75*j+.03*gr*.2+.15,0,1); ao=.7+.3*j
    ship('planks',M,np.clip(a,0,1).astype(np.float32),n_from_h(H,M,.0022),np.clip(.46+.10*w+.05*t+.25*(1-j),.2,1).astype(np.float32),ao,0.,H,credit='procedural'); return M
SETS['planks']=(_planks,2.4,{})
def main(names):
    idx=f'{OUT}/index.json'; os.makedirs(OUT,exist_ok=True)
    for n in names:
        t=time.time(); fn,m,kw=SETS[n]; r=fn(); d=json.load(open(idx)) if os.path.exists(idx) else {}; d[n]=dict(metres=r or m,file=f'tex/landmarks/{n}.gtex',**{k:kw[k] for k in('ph','kind','mask') if k in kw}); json.dump(dict(sorted(d.items())),open(idx,'w'),indent=1); print(n,r or m,'m',round(time.time()-t,1),'s',flush=True)
def sheet(out,names,s=220,cols=8):
    import gtexpng; r=(len(names)+cols-1)//cols; S=np.full((r*(s+14),cols*s,3),25,np.uint8)
    for k,n in enumerate(names):
        p=gtexpng.pngs(f'{OUT}/{n}.gtex'); a=cv2.imread(p['albedo'])[...,:3].astype(np.float32); nn=cv2.imread(p['normal'])[...,::-1].astype(np.float32)/127.5-1; q=a.shape[0]; nn=cv2.resize(nn,(q,q)); L=np.array([-.5,.55,.67]); sh=np.clip(nn@L,0,1)/.67; im=np.clip(a*(.35+.65*sh[...,None]),0,255).astype(np.uint8); im=np.tile(im,(2,2,1)); im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA); y,x=(k//cols)*(s+14),(k%cols)*s; S[y:y+s,x:x+s]=im; cv2.putText(S,n,(x+2,y+s+10),0,.36,(255,255,255),1,cv2.LINE_AA)
    cv2.imwrite(out,S,[1,88])
if __name__=='__main__':
    import atlas  # registers signs / art / stained glass atlases
    a=sys.argv[1:]
    if a and a[0]=='--sheet': sheet(a[1],a[2:] or sorted(json.load(open(f'{OUT}/index.json'))))
    elif a and a[0]=='--missing': main([n for n in SETS if not os.path.exists(f'{OUT}/{n}.gtex')])
    else: main(a or list(SETS))
