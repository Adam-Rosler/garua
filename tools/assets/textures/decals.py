"""Bake decals.  decals.py [--procs 5] name... | all [--only-missing]      -> public/tex/decals/<name>.gtex + manifest.json, previews + statistics in assets_src/textures/build/decals/
                 decals.py --sheet out.jpg name...                       -> lit composites on real base materials, nothing written to public/"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from dkit import *
import concurrent.futures as cf, traceback, time, argparse
OUT=f'{ROOT}/public/tex/decals'; BD=f'{BUILD}/decals'
ORDER='''leak_streak_a leak_streak_b leak_streak_c leak_streak_d rust_streak_a rust_streak_b rust_streak_c stain_a stain_b stain_c stain_d crack_a crack_b crack_c crack_d asphalt_patch_a asphalt_patch_b asphalt_patch_c asphalt_crack_a asphalt_crack_b asphalt_crack_c oil_a oil_b oil_c puddle_mask_a puddle_mask_b puddle_mask_c tyre_skid_a tyre_skid_b dirt_edge_a dirt_edge_b moss_a moss_b gum_spots bullet_concrete bullet_metal bullet_glass bullet_wood scorch_a scorch_b blood_a blood_b blood_c graffiti_a graffiti_b graffiti_c graffiti_d graffiti_e graffiti_f graffiti_g graffiti_h poster_a poster_b poster_c poster_d poster_e poster_f poster_g poster_h manhole_a manhole_b drain arrow_straight arrow_left arrow_right arrow_straight_right arrow_straight_left text_pare text_30 bike_symbol leaf_litter_a leaf_litter_b sand_drift footprint water_splash'''.split()
def load():
    import mats_wall, mats_ground, mats_inter, decals_a, decals_b
    return ORDER+[x for x in DEC if x not in ORDER]
# ---------------------------------------------------------------- preview
BASE={'bullet_metal':('metal_painted',(.17,.24,.30)),'bullet_wood':('wood_panel',None),'bullet_glass':('_glass',None),'bullet_concrete':('plaster_medium',(.62,.50,.33)),'gum_spots':('sidewalk_slab',None),'leaf_litter_a':('sidewalk_slab',None),'leaf_litter_b':('sidewalk_scored',None),'stain_d':('sidewalk_scored',None),'manhole_b':('sidewalk_scored',None),'moss_b':('sidewalk_slab_old',None),'moss_a':('concrete_weathered',None),'dirt_edge_b':('sidewalk_scored',None),'sand_drift':('sidewalk_slab',None),'footprint':('sidewalk_slab',None),'crack_d':('concrete_smooth',None),'blood_a':('sidewalk_slab',None),'blood_c':('sidewalk_slab',None),'scorch_b':('sidewalk_scored',None),'water_splash':('sidewalk_scored',None),'graffiti_b':('metal_corrugated',(.42,.45,.46)),'graffiti_f':('brick_painted',(.66,.62,.55)),'graffiti_g':('concrete_weathered',None),'poster_a':('concrete_weathered',None),'poster_f':('concrete_smooth',None),'poster_d':('concrete_smooth',None)}
TINT=[(.66,.55,.36),(.60,.60,.57),(.55,.33,.24),(.42,.50,.50)]
_B={}
def base(n):
    if n not in _B:
        if n=='_glass': L=Lay(1024,1.,(.035,.045,.045),0,.06)
        else:
            r=lambda k: cv2.imread(f'{BUILD}/world/{n}_{k}.png',cv2.IMREAD_UNCHANGED).astype(F)/255; a=r('a')[...,[2,1,0]]; q=r('n')[...,[2,1,0]]*2-1; o=r('o'); m=json.load(open(f'{BUILD}/world/{n}.json'))['metres']; z=np.sqrt(np.clip(1-q[...,0]**2-q[...,1]**2,.05,1)); up=lambda x: resize(x,1024); L=Lay(1024,m,s2l(a),0,up(o[...,1]),up(o[...,0]),up(o[...,2]),None,None,-q[...,0]/z,q[...,1]/z)
        _B[n]=L
    return _B[n]
def composite(n,L,tint=None):
    """what a correct runtime does with the decal, evaluated at texture resolution on a real material"""
    d=DEC[n]; w,h=d['size']; c=C(w,h); b,t=BASE.get(n,(None,None)); k=ORDER.index(n) if n in ORDER else 0
    if b is None: b='asphalt_worn' if d['surface']=='ground' else 'plaster_medium'; t=None if d['surface']=='ground' else TINT[k%4]
    B=c.scan(base(b),k+3); 
    if t is not None: Y=lum(B.alb); B.alb=(np.array(t,F)*(Y/Y.mean())[...,None]).astype(F)
    a=L.op; col=L.alb
    if d['tintable'] and tint: col=col*np.array(tint,F)/lum(col).mean()
    if d['blend']=='multiply': B.alb=B.alb*(1-(a*d['wAlbedo'])[...,None]*(1-col))
    elif d['blend']=='wet': wv=smooth(.12,.30,a); pd=smooth(.40,.55,a); B.alb=B.alb*(1-.45*wv)[...,None]; B.rough=mix(mix(B.rough,B.rough*.45,wv),np.full_like(a,.04),pd); B.sx*=(1-pd); B.sy*=(1-pd)
    else: B.alb=mix(B.alb,col,a*d['wAlbedo'])
    if d['blend']!='wet':
        B.rough=mix(B.rough,L.rough,a*d['wRough']); B.metal=mix(B.metal,L.metal,a*d['wAlbedo']); B.sx=mix(B.sx,L.sx,a*d['wNormal']); B.sy=mix(B.sy,L.sy,a*d['wNormal']); B.ao=mix(B.ao,L.ao,a)
    im=preview(B,1024,exposure=1.05 if b!='asphalt_worn' else 1.7,amb=.45)
    if d['blend']=='wet':   # fake sky reflection
        im=np.clip(im.astype(F)+smooth(.40,.55,a)[...,None]*np.array([64,70,76],F),0,255).astype(np.uint8)
    return im
def fitpx(im,w,h,S):
    k=S/max(w,h); W_,H_=max(8,int(round(w*k))),max(8,int(round(h*k))); r=cv2.resize(im,(W_,H_),interpolation=cv2.INTER_AREA if W_<im.shape[1] else cv2.INTER_CUBIC); o=np.full((S,S,3),26,np.uint8); y,x=(S-H_)//2,(S-W_)//2; o[y:y+H_,x:x+W_]=r; return o
def cell(a):
    n,S=a
    try:
        t=time.time(); L=DEC[n]['fn'](); im=composite(n,L); w,h=DEC[n]['size']; o=fitpx(im,w,h,S); b=np.full((24,S,3),14,np.uint8); cv2.putText(b,f'{n} {w}x{h}m {DEC[n]["blend"]} {time.time()-t:.0f}s',(5,16),cv2.FONT_HERSHEY_SIMPLEX,.42,(255,255,255),1,cv2.LINE_AA); return np.concatenate([o,b],0)
    except Exception: print('FAIL',n,flush=True); traceback.print_exc(); return np.full((S+24,S,3),90,np.uint8)
# ---------------------------------------------------------------- bake
def bake(n):
    t=time.time(); USED.clear()
    try:
        d=DEC[n]; L=d['fn'](); q=(np.arange(N)+.5); g=[smooth(8.,18.,q),smooth(8.,18.,N-q)]   # the outermost 4x4 block is empty, so block compression cannot leak alpha there
        op_=d['open']+('lr' if d['tile']=='u' else 'tb' if d['tile']=='v' else '')
        for s_,(ax,i) in dict(t=(0,0),b=(0,1),l=(1,0),r=(1,1)).items():   # closed sides end in transparent texels (clamp sampling, mips)
            if s_ not in op_: L.op=L.op*(g[i][:,None] if ax==0 else g[i][None])
        L.op=np.clip(L.op,0,1).astype(F)
        for k in('alb','h','sx','sy','rough','metal','ao','op'): assert np.isfinite(getattr(L,k)).all(),'non-finite '+k
        w,h=d['size']; vis=L.op>.01; lo=min(0.,float(L.h[vis].min()) if vis.any() else 0.); hi=max(0.,float(L.h[vis].max()) if vis.any() else 0.); hi=max(hi,lo+1e-5)
        bd=dict(l=L.op[:,0].max(),r=L.op[:,-1].max(),t=L.op[0].max(),b=L.op[-1].max()); sz,prev,st=save_set(f'{OUT}/{n}.gtex.tmp',L,{'name':n,'size':d['size'],'blend':d['blend']},size=512,orm_size=256,alpha='opacity',coverage=False,hmin=lo,hmax=hi); os.replace(f'{OUT}/{n}.gtex.tmp',f'{OUT}/{n}.gtex')
        png(f'{BD}/{n}_a.png',prev['albedo']); png(f'{BD}/{n}_o.png',prev['orm']); png(f'{BD}/{n}_n.png',np.dstack([prev['normal'][...,:2],np.clip(np.sqrt(np.clip(1-((prev['normal'][...,:2]/127.5-1)**2).sum(-1),0,1))*127.5+128,0,255).astype(np.uint8)])); jpg(f'{BD}/{n}.jpg',fitpx(composite(n,L),w,h,640),90)
        a=prev['albedo'][...,3].astype(F)/255; seam=lambda x: float(np.abs(x[:,0].astype(F)-x[:,-1]).mean()/max(np.abs(np.diff(x.astype(F),axis=1)).mean(),1e-6)); sm=round(seam(prev['albedo']) if d['tile']=='u' else seam(prev['albedo'].transpose(1,0,2)) if d['tile']=='v' else 0,2)
        rec=dict(name=n,**st,heightZero=round((0-lo)/(hi-lo),4),coverage=round(float(a.mean()),4),alphaMax=round(float(a.max()),3),border={k:round(float(v),3) for k,v in bd.items()},tileSeam=sm,bytes=sz,used=sorted(f'{a_}:{b}' for a_,b in USED),sec=round(time.time()-t,1)); json.dump(rec,open(f'{BD}/{n}.json','w')); return n,round(time.time()-t,1),None
    except Exception: return n,round(time.time()-t,1),traceback.format_exc()
def manifest():
    M=[]; miss=[]
    for i,n in enumerate(load()):
        p=f'{BD}/{n}.json'
        if not(os.path.exists(p) and os.path.exists(f'{OUT}/{n}.gtex')): miss.append(n); continue
        r=json.load(open(p)); d=DEC[n]; M.append({'id':i,'name':n,'file':f'tex/decals/{n}.gtex','kind':d['kind'],'size':d['size'],'blend':d['blend'],'surface':d['surface'],'tile':d['tile'],'open':d['open'],'rotate':d['rotate'],'mirror':d['kind'] not in('graffiti','poster','road_paint','manhole') or n=='arrow_straight','wAlbedo':d['wAlbedo'],'wNormal':d['wNormal'],'wRough':d['wRough'],'tintable':d['tintable'],'avgAlbedo':r['avgAlbedo'],'avgRough':r['avgRough'],'coverage':r['coverage'],'heightScale':r['heightScale'],'heightZero':r['heightZero'],'bytes':r['bytes'],'desc':d['desc']})
    t=f'{OUT}/manifest.json.tmp'; open(t,'w').write('[\n'+',\n'.join(json.dumps(x,separators=(',',':'),ensure_ascii=False) for x in M)+'\n]\n'); os.replace(t,f'{OUT}/manifest.json'); return len(M),miss
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('names',nargs='*'); ap.add_argument('--procs',type=int,default=5); ap.add_argument('--only-missing',action='store_true'); ap.add_argument('--sheet'); ap.add_argument('--px',type=int,default=430); ap.add_argument('--cols',type=int,default=4); a=ap.parse_args(); ids=load(); ctx=__import__('multiprocessing').get_context('spawn')
    names=[n for n in ids if not a.names or 'all' in a.names or n in a.names or DEC[n]['kind'] in a.names]
    bad=[x for x in a.names if x not in ids and x!='all' and x not in {d['kind'] for d in DEC.values()}]
    if bad: print('unknown',bad)
    if a.sheet:
        with cf.ProcessPoolExecutor(min(a.procs,len(names)),initializer=load,mp_context=ctx) as ex: T=list(ex.map(cell,[(n,a.px) for n in names]))
        while len(T)%a.cols: T.append(np.zeros_like(T[0]))
        jpg(a.sheet,np.concatenate([np.concatenate(T[i:i+a.cols],1) for i in range(0,len(T),a.cols)],0),90); print(a.sheet,len(names)); sys.exit()
    os.makedirs(OUT,exist_ok=True); os.makedirs(BD,exist_ok=True)
    if a.only_missing: names=[n for n in names if not(os.path.exists(f'{OUT}/{n}.gtex') and os.path.exists(f'{BD}/{n}.json'))]
    fail=0; t0=time.time()
    if names:
        with cf.ProcessPoolExecutor(min(a.procs,len(names)),initializer=load,mp_context=ctx) as ex:
            for k,(n,s,e) in enumerate(ex.map(bake,names)): print(f'[{k+1}/{len(names)}] {n} {s}s'+(' FAILED\n'+e if e else ''),flush=True); fail+=bool(e)
    c,miss=manifest(); print(f'manifest {c} decals, missing {len(miss)}: {miss[:20]}; failures {fail}; {time.time()-t0:.0f}s')
