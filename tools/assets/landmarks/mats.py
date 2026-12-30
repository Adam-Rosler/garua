"""Material library: name -> GMDL material record.  A name 'set#tint' or 'set#rrggbb' is created on the fly (baseColor tint, sRGB hex).
surface = footstep/impact class used for walk meshes and gameplay."""
import sys,os,json,sys
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(f'{HERE}/../../..'); sys.path.insert(0,f'{ROOT}/tools/common')
_i=f'{ROOT}/public/tex/landmarks/index.json'
def hexlin(h): return [round(((c/255)/12.92 if c/255<=.04045 else ((c/255+.055)/1.055)**2.4),4) for c in(int(h[i:i+2],16) for i in(0,2,4))]
TINT={ # named paint colours (sRGB) - sun-bleached Lima palette; plaster sets are neutral ~0.62 linear so tints are divided by that
 'white':'F3F0E8','cream':'EFDFB8','ivory':'EDE6D2','ochre':'D9A650','sand':'D8C39C','yellow':'E8BE5A','blue':'2F62A3','navy':'1F3658','sky':'8FB6CC','teal':'1F6A73','green':'3F6B4F','bottle':'20402F','red':'A33A2C','oxblood':'6E2620','terracotta':'B5654A','grey':'9C9A94','lgrey':'C6C4BD','dgrey':'55565A','black':'1E1F21','brown':'5A3A26','pink':'D9A79B','aji':'F2A900','orange':'D8752B','lilac':'9A8FB5','turq':'3E9E9C','rose':'B9596A','mint':'A9C9B4'}
def R(set=None,base=(1,1,1),rough=1.,metal=1.,alpha='opaque',cut=.5,ds=False,em=(0,0,0),cc=0.,tr=0.,sh='default',surface='stone',a=1.,nk=1.,metres=None,uv='m'):
    return dict(set=set,base=list(base),rough=rough,metal=metal,alpha=alpha,cut=cut,ds=ds,em=list(em),cc=cc,tr=tr,sh=sh,surface=surface,a=a,nk=nk,metres=metres,uv=uv)
_W=dict(lapboard='wood',shingle='wood',adobe_shelf='dirt',adobe_shelf_b='dirt',adobe_top='dirt',mud_plaster='dirt',dust='dirt',dust_gravel='gravel',sand='sand',wood_floor='wood',parquet='wood',wood_old='wood',wood_deck='wood',wood_brown='wood',wood_dark='wood',wood_oak='wood',wood_paint='wood',wood_paint_worn='wood',timber='wood',metal_paint='metal',metal_rust='metal',metal_plate='metal',corrugated='metal',shutter='metal',mesh_grille='metal',gold_leaf='metal',fabric='cloth',velvet='cloth',leather='cloth',carpet='carpet',turf='grass',track='rubber',rock_cliff='dirt',roof_clay='ceramic',terracotta='ceramic',tile_white='ceramic',tile_black='ceramic',tile_blue='ceramic',tile_kitchen='ceramic',tile_beige='ceramic',tile_checker='ceramic',hydraulic_a='ceramic',hydraulic_b='ceramic')
_METAL={'mesh_grille','gold_leaf'}
FLAT={ # untextured
 'glass':R(base=(.80,.88,.88),rough=.04,metal=0,alpha='blend',a=.16,tr=.9,sh='glass',surface='glass',ds=True),
 'glass_poly':R(base=(.80,.86,.88),rough=.16,metal=0,alpha='blend',a=.24,tr=.85,sh='glass',surface='glass',ds=True),
 'glass_dark':R(base=(.030,.040,.045),rough=.04,metal=0,alpha='blend',a=.72,tr=.45,sh='glass',surface='glass',ds=False),
 'glass_tower':R(base=(.045,.085,.10),rough=.03,metal=0,alpha='blend',a=.80,tr=.35,sh='glass',surface='glass',ds=False),
 'glass_green':R(base=(.45,.62,.55),rough=.05,metal=0,alpha='blend',a=.22,tr=.85,sh='glass',surface='glass',ds=True),
 'glass_frost':R(base=(.80,.84,.84),rough=.45,metal=0,alpha='blend',a=.62,tr=.6,sh='glass',surface='glass',ds=True),
 'glass_win':R(base=(.030,.040,.046),rough=.05,metal=0,surface='glass'),
 'em_win':R(base=(.055,.050,.046),rough=.06,metal=0,em=(.85,.56,.28),surface='glass'),
 'glass_blind':R(base=(.27,.265,.245),rough=.07,metal=0,surface='glass'),
 'plaster_hole':R(base=(.02,.02,.022),rough=.95,metal=0),
 'mirror':R(base=(.86,.88,.88),rough=.03,metal=1.,surface='glass'),
 'steel':R(base=(.56,.57,.58),rough=.32,metal=1.,surface='metal'),
 'steel_dark':R(base=(.16,.165,.17),rough=.42,metal=1.,surface='metal'),
 'chrome':R(base=(.70,.71,.72),rough=.12,metal=1.,surface='metal'),
 'brass':R(base=(.72,.50,.20),rough=.28,metal=1.,surface='metal'),
 'bronze':R(base=(.20,.13,.075),rough=.42,metal=.9,surface='metal'),
 'copper_green':R(base=(.17,.32,.27),rough=.75,metal=.2,surface='metal'),
 'iron':R(base=(.035,.036,.038),rough=.55,metal=.6,surface='metal'),
 'plastic_black':R(base=(.018,.018,.02),rough=.45,metal=0,surface='plastic'),
 'plastic_white':R(base=(.72,.72,.70),rough=.38,metal=0,surface='plastic'),
 'rubber':R(base=(.022,.022,.023),rough=.8,metal=0,surface='rubber'),
 'paper':R(base=(.78,.75,.68),rough=.9,metal=0,surface='paper'),
 'wax':R(base=(.82,.78,.66),rough=.5,metal=0),
 'leaf_ds':R(base=(.82,.78,.66),rough=.55,metal=0,ds=True,sh='foliage',surface='foliage'),
 'leaf_col':R(base=(.82,.78,.66),rough=.7,metal=0,ds=True),      # low bed foliage painted by its vertex colour; 'leaf_ds' cannot be: the game reads the vertex colour of foliage as wind data
 'water':R(base=(.02,.07,.075),rough=.04,metal=0,alpha='blend',a=.72,tr=.5,sh='glass',surface='water'),
 'water_thin':R(base=(.05,.07,.075),rough=.03,metal=0,alpha='blend',a=.30,tr=.0,sh='glass',surface='water'),
 'water_clear':R(base=(.22,.60,.66),rough=.03,metal=0,alpha='blend',a=.20,tr=.0,sh='glass',surface='water'),
 'marble_white':R(set='stone_white',base=(1.12,1.12,1.14),surface='stone'),
 'em_warm':R(base=(1,.86,.62),rough=.5,metal=0,em=(9,6.6,3.6),sh='emissive',surface='glass'),
 'em_soft':R(base=(1,.90,.72),rough=.5,metal=0,em=(3.2,2.6,1.7),sh='emissive',surface='glass'),
 'em_cool':R(base=(.95,.98,1),rough=.5,metal=0,em=(6.5,7.2,7.8),sh='emissive',surface='glass'),
 'em_day':R(base=(.92,.95,1),rough=.6,metal=0,em=(5.2,5.9,6.8),sh='emissive',surface='glass'),
 'em_red':R(base=(1,.10,.06),rough=.4,metal=0,em=(6,.35,.2),sh='emissive',surface='glass'),
 'em_green':R(base=(.1,1,.4),rough=.4,metal=0,em=(.4,4.5,1.5),sh='emissive',surface='glass'),
 'em_aji':R(base=(1,.55,.05),rough=.4,metal=0,em=(6,2.7,.15),sh='emissive',surface='glass'),
 'em_teal':R(base=(.1,.9,.85),rough=.4,metal=0,em=(.35,3.6,3.3),sh='emissive',surface='glass'),
 'em_pink':R(base=(1,.25,.5),rough=.4,metal=0,em=(5,.8,2.0),sh='emissive',surface='glass'),
 'em_lens':R(base=(1,.97,.85),rough=.1,metal=0,em=(26,23,17),sh='emissive',surface='glass'),
}
def _sets(): return json.load(open(_i)) if os.path.exists(_i) else {}
SETS=_sets()
_wj=f'{ROOT}/assets_src/landmarks/build/worldsets.json'
def _world():
    """sets of the shared world library ('w:<name>'): metres + mean albedo from the GTEX headers, cached"""
    if os.path.exists(_wj): return json.load(open(_wj))
    import glob; from gbin import read_gbin; o={}
    for f in sorted(glob.glob(f'{ROOT}/public/tex/world/*.gtex')): m,_=read_gbin(f); o['w:'+os.path.basename(f)[:-5]]=dict(metres=m.get('metres',2.),avg=m.get('avgAlbedo'))
    os.makedirs(os.path.dirname(_wj),exist_ok=True); json.dump(o,open(_wj,'w')); return o
WORLD=_world()
def metres(s): return WORLD[s]['metres'] if s in WORLD else SETS.get(s,{}).get('metres',2.0)
def _wsurf(n):
    for k,v in(('asphalt','asphalt'),('grass','grass'),('turf','grass'),('sand','sand'),('soil','dirt'),('mulch','dirt'),('gravel','gravel'),('pebble','gravel'),('wood','wood'),('timber','wood'),('floor_parq','wood'),('floor_wood','wood'),('floor_lam','wood'),('door','wood'),('steel','metal'),('metal','metal'),('iron','metal'),('rubber','rubber'),('fabric','cloth'),('awning','cloth'),('floor_carpet','carpet'),('rug','carpet'),('tile','ceramic'),('wall_tile','ceramic'),('floor_tile','ceramic'),('tactile','ceramic'),('adobe','dirt'),('cliff','dirt'),('glass','glass')):
        if n.startswith(k): return v
    return 'stone'
EXTRA={}; _warned=set()
_aj=f'{ROOT}/assets_src/landmarks/build/avg.json'
_AVG=json.load(open(_aj)) if os.path.exists(_aj) else {}
def avg(s):
    """mean linear albedo of a texture set ('stucco', 'w:sand')"""
    f=f'{ROOT}/public/tex/world/{s[2:]}.gtex' if s.startswith('w:') else f'{ROOT}/public/tex/landmarks/{s}.gtex'; k=f'{s}:{int(os.path.getmtime(f))}'
    if k not in _AVG:
        from gbin import read_gbin; _AVG[k]=[round(float(v),4) for v in(read_gbin(f)[0].get('avgAlbedo') or (.5,.5,.5))]; t=f'{_aj}.{os.getpid()}'; json.dump(_AVG,open(t,'w')); os.replace(t,_aj)
    return _AVG[k]
def get(name):
    """material record incl. uv metres"""
    if name in EXTRA: return dict(EXTRA[name])
    if name in FLAT: r=dict(FLAT[name]); r['name']=name
    else:
        q=None
        if '~' in name: name,_,q=name.partition('~')      # 'set~rrggbb': the mean albedo of the surface becomes this colour (measured on photographs)
        s,_,t=name.partition('#'); em=None
        if t.endswith('!'): em=1.; t=t[:-1]          # 'atlas#!' = emissive use of an atlas
        kind=SETS.get(s,{}).get('kind',''); r=R(set=s,surface=_wsurf(s[2:]) if s.startswith('w:') else _W.get(s,'stone'),metal=1. if s in _METAL or kind=='atlas' else 1.)
        if s=='mesh_grille': r.update(alpha='mask',ds=True)
        if kind=='atlas': r.update(uv='abs',surface='wood')
        if kind=='atlas' and SETS[s].get('mask'): r.update(alpha='mask',ds=True)
        if t:
            h=TINT.get(t,t); c=hexlin(h); k=SETS.get(s,{}).get('tintref'); k=k if k else 1. if s.startswith('w:') else {'plaster':.62,'plaster_worn':.55,'stucco':.6,'wood_paint':.60,'wood_paint_worn':.42,'metal_paint':.55,'corrugated':.52,'shutter':.5,'fabric':.55,'velvet':.40,'carpet':.34,'concrete_smooth':.41,'concrete_worn':.295,'shingle':.40,'lapboard':.60}.get(s,1.); r['base']=[round(min(1.6,x/k),4) for x in c]
        if q:
            k=[x/max(a,.004) for x,a in zip(hexlin(q),avg(s))]; r['base']=[round(min(2.6,max(.02,v)),4) for v in k]; t=q
            if max(k)>2.61 and name not in _warned: _warned.add(name); print(f'!! {s}~{q}: texture too dark for this colour (needs x{max(k):.1f})',file=sys.stderr)
        if em: r.update(em=[4.,4.,4.],sh='emissive'); r['name_']='em_'+s
        r['name']=('em_' if em else '')+s.replace('w:','w_')+(('_'+t) if t else '')
    if r['set'] and r['uv']=='m' and not r['metres']: r['metres']=metres(r['set'])
    return r
def gmdl(r):
    return dict(name=r['name'],set=(f"tex/world/{r['set'][2:]}.gtex" if r['set'].startswith('w:') else f"tex/landmarks/{r['set']}.gtex") if r['set'] else None,baseColor=[*r['base'],r['a']],roughness=r['rough'],metalness=r['metal'],normalScale=r['nk'],alphaMode=r['alpha'],alphaCutoff=r['cut'],doubleSided=r['ds'],emissive=r['em'],clearcoat=r['cc'],transmission=r['tr'],shading=r['sh'],surface=r['surface'])
