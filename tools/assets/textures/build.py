"""Bake world materials.  build.py [--procs 5] [--only-missing] name... | all | group
Every recipe -> public/tex/world/<name>.gtex  + source previews and statistics in assets_src/textures/build/world/ (never shipped); then rewrites public/tex/world/manifest.json."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from mkit import *
import concurrent.futures as cf, traceback, time, argparse
TEST=os.environ.get('TEX_OUT'); OUT=TEST or f'{ROOT}/public/tex/world'; BW=f'{TEST}/build' if TEST else f'{BUILD}/world'   # TEX_OUT=folder: trial bake, public/ and the manifest stay as they are (look at it with glview.py --dir folder)
ORDER='''plaster_fine plaster_medium plaster_rough plaster_weathered plaster_peeling plaster_stained stucco_coarse concrete_smooth concrete_board_formed concrete_panels concrete_weathered concrete_block brick_red brick_dark brick_long brick_painted brick_pandereta stone_clad_grey stone_clad_beige marble_white granite_black granite_grey travertine tile_mosaic_small tile_facade_large tile_ceramic_brick wood_slats wood_panel wood_planks_weathered timber_beam_dark alu_panel metal_corrugated metal_painted metal_brushed metal_rust metal_dark steel_galvanized roof_tile_clay roof_membrane roof_gravel roof_pavers roof_concrete_dusty adobe_brick adobe_plaster shutter_rolling garage_panel garage_wood iron_painted
asphalt_new asphalt_worn asphalt_patched asphalt_cracked concrete_road sidewalk_slab sidewalk_slab_old sidewalk_scored pavers_grey pavers_red pavers_herringbone plaza_granite cobble kerb_concrete kerb_yellow tactile_yellow grass_lawn grass_dry grass_wild soil mulch gravel sand sand_wet pebbles pebbles_wet cliff_conglomerate cliff_dirt cliff_vegetated rubber_playground court_green court_red bike_lane parking_asphalt lot_concrete lot_tile
floor_parquet_oak floor_parquet_herringbone floor_laminate floor_wood_dark floor_tile_white floor_tile_beige floor_tile_checker floor_tile_hydraulic floor_terrazzo floor_marble floor_concrete_polished floor_carpet_grey floor_carpet_red floor_vinyl wall_paint wall_paint_orange_peel wallpaper_a wallpaper_b wallpaper_c wall_tile_subway wall_tile_kitchen wall_tile_blue wall_wood_panel wall_brick_interior ceiling_paint ceiling_tile_acoustic ceiling_concrete door_wood_light door_wood_dark door_painted counter_granite counter_marble counter_wood cabinet_white cabinet_wood steel_brushed_clean fabric_curtain fabric_linen fabric_velvet leather_brown leather_black rug_a rug_b rug_c plastic_white plastic_dark rubber_black ceramic_white brass
concrete_broken brick_broken plaster_broken rebar_rust wood_splintered soot glass_shattered'''.split()
# broad tone differences that ARE the design (few large units, ornaments, breakage) stay; everything else loses most of what would show as a grid of repeats
KEEP=set('rug_a rug_b rug_c mosaic_trencadis wallpaper_a wallpaper_b wallpaper_c floor_tile_checker floor_tile_hydraulic brick_broken plaster_broken rebar_rust glass_shattered glass_block concrete_road concrete_panels ceiling_tile_acoustic tactile_yellow marble_white granite_black granite_grey travertine tile_facade_large alu_panel garage_panel floor_tile_white floor_tile_beige floor_terrazzo floor_marble sidewalk_slab kerb_concrete kerb_yellow wall_tile_kitchen plywood concrete_block stone_clad_beige wood_panel'.split())
LOWK={'asphalt_patched':.62,'sidewalk_slab_old':.65,'plaza_granite':.55,'cliff_conglomerate':.6}
def load():
    import mats_wall, mats_ground, mats_inter
    return ORDER+[x for x in mats_inter.EXTRAS if x not in ORDER]
# where the joints of a scan lie, as (v,u) share of the tile; they are rolled to 0, so that floor(uv*cells) is one real panel, board or slat (the runtime varies brightness per cell)
JOINT={'concrete_panels':(.28955,.26611),'wood_planks_weathered':(.03906,0),'wood_slats':(0,.01514),'shutter_rolling':(.01611,0)}
# albedo that follows the relief on purpose (dust on ledges, dark undersides, drawn grain): keep it
RELIT=set('cliff_conglomerate cliff_dirt cliff_vegetated hedge_leaves roof_tile_clay wood_slats rug_a rug_b rug_c mosaic_trencadis ceiling_tile_acoustic'.split())
def pre(n,L):
    """what the export does to every recipe before encoding"""
    if n not in RELIT: L=delight(L)
    st=REG[n]['stochastic']; k=.9 if st else 0. if n in KEEP else LOWK.get(n,.75); L=calm(detile(L,5. if st else 4.,k) if k else L); j=JOINT.get(n); return roll(L,-int(round(j[0]*L.W)),-int(round(j[1]*L.W))) if j else L
def sharpen(L,k=.22):
    """compensate the softness of the 2048->1024 box filter in albedo (luminance ratio, clamped)"""
    Y=np.maximum(lum(L.alb),1e-4); b=gauss(Y,1.3); r=np.clip(1+k*(Y-b)/np.maximum(b,1e-4)*1.6,.72,1.35); L.alb=np.clip(L.alb*r[...,None],0,1).astype(F); return L
def bake(n):
    t=time.time(); USED.clear()
    try:
        d=REG[n]; L=d['fn'](); assert L.W==W and np.isfinite(L.alb).all() and np.isfinite(L.sx).all() and np.isfinite(L.h).all() and np.isfinite(L.rough).all(),'non-finite'
        L=pre(n,L)
        m0=avg(L.alb); L=sharpen(L); L.alb=np.clip(L.alb*(m0/np.maximum(avg(L.alb),1e-5)),0,1)
        if d['tintable']: g=lum(L.alb)[...,None]; L.alb=mix(neutral(L.copy()).alb,L.alb,1-L.tint) if L.tint is not None else np.repeat(g,3,2)
        ids=load(); a=None if d['alpha']=='none' else d['alpha']; sz,prev,st=save_set(f'{OUT}/{n}.gtex.tmp',L,{'name':n,'id':ids.index(n)},alpha=a); os.replace(f'{OUT}/{n}.gtex.tmp',f'{OUT}/{n}.gtex')
        png(f'{BW}/{n}_a.png',prev['albedo']); png(f'{BW}/{n}_n.png',np.dstack([prev['normal'][...,:2],np.clip(np.sqrt(np.clip(1-((prev['normal'][...,:2]/127.5-1)**2).sum(-1),0,1))*127.5+128,0,255).astype(np.uint8)])); png(f'{BW}/{n}_o.png',prev['orm'])
        lin=s2l(prev['albedo'][...,:3]/255.); Y=lum(lin).ravel(); q=lambda p: round(float(np.percentile(Y,p)),4); seam=lambda x: float(np.abs(x[0].astype(F)-x[-1]).mean()/max(np.abs(np.diff(x.astype(F),axis=0)).mean(),1e-6)); A=prev['albedo'][...,:3]; N=prev['normal'][...,:2]
        rec={'name':n,'metres':L.m,**st,'lum':{'p1':q(1),'p5':q(5),'p50':q(50),'p95':q(95),'p99':q(99)},'seam':round(max(seam(A),seam(A.transpose(1,0,2)),seam(N),seam(N.transpose(1,0,2))),2),'bytes':sz,'used':sorted(f'{a}:{b}' for a,b in USED),'sec':round(time.time()-t,1),**{k:d[k] for k in('group','phys','wetMul','porosity','tintable','alpha','stochastic','cells','desc')}}
        json.dump(rec,open(f'{BW}/{n}.json','w')); return n,round(time.time()-t,1),None
    except Exception as e: return n,round(time.time()-t,1),traceback.format_exc()
def manifest():
    ids=load(); M=[]; miss=[]
    for i,n in enumerate(ids):
        p=f'{BW}/{n}.json'
        if not(os.path.exists(p) and os.path.exists(f'{OUT}/{n}.gtex')): miss.append(n); continue
        r=json.load(open(p)); d=REG[n]; M.append({'id':i,'name':n,'file':f'tex/world/{n}.gtex','metres':round(r['metres'],4),'heightScale':r['heightScale'],'heightMean':r['heightMean'],'avgAlbedo':r['avgAlbedo'],'avgRough':r['avgRough'],'avgMetal':r['avgMetal'],'tintable':d['tintable'],'alpha':d['alpha'],'wetMul':d['wetMul'],'porosity':d['porosity'],'group':d['group'],'phys':d['phys'],'foot':FOOT[d['phys']],'stochastic':d['stochastic'],'cells':d['cells'],'bytes':r['bytes'],'desc':d['desc']})
    t=f'{OUT}/manifest.json.tmp'; open(t,'w').write('[\n'+',\n'.join(json.dumps(x,separators=(',',':'),ensure_ascii=False) for x in M)+'\n]\n'); os.replace(t,f'{OUT}/manifest.json'); return len(M),miss
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('names',nargs='*'); ap.add_argument('--procs',type=int,default=5); ap.add_argument('--only-missing',action='store_true'); a=ap.parse_args(); ids=load(); os.makedirs(OUT,exist_ok=True); os.makedirs(BW,exist_ok=True)
    names=[n for n in ids if not a.names or 'all' in a.names or n in a.names or REG[n]['group'] in a.names]
    if a.only_missing: names=[n for n in names if not(os.path.exists(f'{OUT}/{n}.gtex') and os.path.exists(f'{BW}/{n}.json'))]
    bad=[x for x in a.names if x not in ids and x not in('all','wall','ground','interior','damage')]
    if bad: print('unknown',bad)
    fail=0; t0=time.time()
    if names:
        with cf.ProcessPoolExecutor(min(a.procs,len(names)),initializer=load,max_tasks_per_child=12,mp_context=__import__('multiprocessing').get_context('spawn')) as ex:
            for k,(n,s,e) in enumerate(ex.map(bake,names)): print(f'[{k+1}/{len(names)}] {n} {s}s'+(' FAILED\n'+e if e else ''),flush=True); fail+=bool(e)
    if TEST: print(f'trial bake in {TEST}; failures {fail}; {time.time()-t0:.0f}s'); sys.exit(fail)
    c,miss=manifest(); print(f'manifest {c} materials, missing {len(miss)}: {miss[:20]}; failures {fail}; {time.time()-t0:.0f}s')
