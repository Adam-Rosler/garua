"""Materials: 'asset/material[@variant]' (Poly Haven source), 'asset/em_x' (split-off luminous faces), 'asset/art' (picture area), 'x/name' (own).
rec(key) -> GMDL material record (+ '_job' = texture job or None)."""
import os, re, functools, numpy as np
import core as K
from catalog import WARM, HALO, NEUT, COOL, FIRE
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=K.ROOT; TEXDIR='tex/props_ph'; ART=K.SRC+'/_art'
BASE=dict(set=None,baseColor=[1,1,1,1],roughness=1.,metalness=1.,normalScale=1.,alphaMode='opaque',alphaCutoff=.5,doubleSided=False,emissive=[0,0,0],clearcoat=0.,transmission=0.,shading='default')
E=lambda col,s,**k: dict(kind='em',emissive=[round(c*s,2) for c in col],**k)
BULB=[.95,.90,.80,1]
GL=lambda r,g,b,a,tr=.95,rough=.03: dict(kind='flat',baseColor=[r,g,b,a],roughness=rough,metalness=0.,alphaMode='blend',transmission=tr,shading='glass')
CLEAR=GL(.94,.97,.96,.12); FROST=GL(.90,.90,.86,.55,.6,.35)
SOLID=lambda r,g,b,rough=.3,metal=0.: dict(kind='flat',baseColor=[r,g,b,1],roughness=rough,metalness=metal)
# explicit overrides (key without variant)
OV={
 'Camera_01/Camera_01_lens':SOLID(.018,.016,.026,.05),
 'Chandelier_01/lamps_classic_chandelier_1':E(WARM,9,name='em_bulb'),'Chandelier_02/Chandelier_02_bulb':E(WARM,9,name='em_bulb'),'Chandelier_03/Chandelier_03_glass':SOLID(.86,.84,.78,.22),'Chandelier_03/em_bulb':E(WARM,9,name='em_bulb'),
 'desk_lamp_arm_01/desk_lamp_arm_01_light':E(HALO,10,name='em_bulb'),'modern_ceiling_lamp_01/modern_ceiling_globe':E(HALO,4.5,name='em_globe',baseColor=[.93,.92,.88,1]),'lantern_chandelier_01/lantern_chandelier_01_lamp':E(WARM,9,name='em_bulb'),
 'industrial_wall_sconce/industrial_wall_sconce_bulb':E(WARM,9,name='em_bulb'),'security_light/security_light_bulb':E(NEUT,14,name='em_bulb'),'street_lamp_01/street_lamp_01_bulb':E(HALO,14,name='em_bulb'),'street_lamp_02/street_lamp_02_bulb':E(HALO,14,name='em_bulb'),
 'mounted_fluorescent_lights/mounted_fluorescent_lights_glass':E(COOL,9,name='em_tube',baseColor=[.93,.95,.96,1]),
 'brass_candleholders/brass_candleholders_flame':dict(kind='flame'),'brass_diya_lantern/brass_diya_lantern_flame':dict(kind='flame'),'vintage_oil_lamp/vintage_oil_lamp_flame':dict(kind='flame'),
 'pastic_torch_6v/em_filament':E(NEUT,60,name='em_filament'),'portable_searchlight/em_filament':E(COOL,60,name='em_filament'),'chinese_chandelier/em_shade':E([1,.74,.46],1.1,name='em_shade',like='chinese_chandelier'),   # like: textures of that material, radiance = albedo x emissive
 'classic_laptop/classic_laptop_screen':E([.90,.97,1],2.,name='em_screen',baseColor=[.03,.03,.035,1],rough=.25,tex='laptop'),
 'CoffeeCart_01/CoffeeCart_01_mugs':SOLID(.78,.76,.72,.14),
 'hanging_industrial_lamp/hanging_industrial_lamp_glass':CLEAR,'lantern_chandelier_01/lantern_chandelier_01_glass':GL(.93,.93,.88,.16),'lightbulb_01/lightbulb_01_glass':CLEAR,'magnifying_glass_01/magnifying_glass_01_lense':GL(.94,.97,.97,.10),
 'street_lamp_01/street_lamp_01_glass':GL(.92,.92,.86,.22,.85,.12),'street_lamp_02/street_lamp_02_glass':GL(.92,.92,.86,.22,.85,.12),
 'wine_bottles_01/wine_bottles_01_wine_red':SOLID(.060,.006,.006,.10),'wine_bottles_01/wine_bottles_01_wine_light_red':SOLID(.30,.028,.022,.10),'wine_bottles_01/wine_bottles_01_wine_clear':SOLID(.62,.50,.24,.10),
 'wine_bottles_01/wine_bottles_01_glass_green':GL(.10,.22,.07,.55,.75),'wine_bottles_01/wine_bottles_01_glass_yellow':GL(.55,.50,.18,.38,.8),'wine_bottles_01/wine_bottles_01_glass_orange':GL(.30,.13,.04,.5,.75),'wine_bottles_01/wine_bottles_01_glass_clear':GL(.90,.93,.92,.16),
 'cassette_player/cassette_player_flap':GL(.10,.10,.11,.45,.8,.08),'vintage_cabinet_01/vintage_cabinet_01_glass':GL(.86,.90,.88,.14),
 'x/plaster':dict(kind='x',tex='plaster'),'x/books':dict(kind='x',tex='books',size=2048),'x/soil':dict(kind='x',tex='soil',size=512),'x/crate_liner':dict(kind='x',tex='crate_liner',size=256),
 'x/duvet':dict(kind='x',tex='duvet',size=1024,shading='cloth'),'x/duvet_azul':dict(kind='x',tex='duvet_azul',size=1024,shading='cloth'),'x/manta':dict(kind='x',tex='manta',size=1024,shading='cloth'),'x/manta_gris':dict(kind='x',tex='manta_gris',size=1024,shading='cloth'),
 'x/fruta':dict(kind='x',tex='fruta',size=1024),'x/crate_lod':dict(kind='x',tex='crate_lod',size=512,mask=True),'x/shells':dict(kind='x',tex='shells',size=1024,mask=True),
 'x/linen':dict(kind='x',tex='linen',size=1024,shading='cloth'),'x/iron_black':dict(kind='x',tex='iron_black',size=512),
 'x/mirror':SOLID(.93,.94,.94,.02,1.),
}
MASK=re.compile(r'fringe|bristles|wire|_alpha$|plastic_crate_02|aircon_unit(_rusted)?_02|_paper$|_film$|speakers|leaves|label|vinea|clearwater|intertwine|seal_cork')
LEAF=re.compile(r'leaves|calathea|anthurium|fern_02')
CLOTH=re.compile(r'throw_pillows|sofa_02|Sofa_01|Ottoman|modern_arm_chair_01_pillow|life_jacket|fishermans_hat')
# faces lit in the emission map are split into their own em_ material:  key -> (map file or None = glTF emissive, threshold, em spec)
SPLIT={
 'caged_hanging_light/caged_hanging_light':('emissive.png',.15,E(NEUT,9,name='em_bulb')),'ceiling_fan/ceiling_fan':('emissive.png',.15,E(HALO,6,name='em_bulb')),
 'flood_lights/flood_lights':('emissive.png',.15,E(NEUT,16,name='em_led')),'hanging_industrial_lamp/hanging_industrial_lamp':('emissive.png',.12,E(HALO,12,name='em_bulb')),
 'industrial_caged_sconce/industrial_caged_sconce':('emissive.png',.12,E(NEUT,10,name='em_bulb')),'industrial_pipe_lamp/industrial_pipe_lamp':('Emission.png',.10,E(WARM,12,name='em_filament')),
 'industrial_wall_lamp/industrial_wall_lamp':('emissive.png',.10,E(WARM,12,name='em_filament')),'lightbulb_01/lightbulb_01_base':('emissive.png',.10,E(WARM,14,name='em_filament')),
 'ocean_buoy/buoy':('Emission.png',.12,E([1,.10,.04],12,name='em_beacon',baseColor=[.45,.03,.02,1])),'gaming_console/gaming_console':('emissive.png',.12,E([.25,.6,1],2.5,name='em_led',baseColor=[.05,.09,.13,1])),
 'metal_detector/metal_detector':('emissive.png',.12,E([.4,.8,.5],1.2,name='em_display',baseColor=[.12,.16,.12,1])),'vintage_flashlight/vintage_flashlight':('emissive.png',.12,E(NEUT,14,name='em_bulb')),'small_plastic_torch/small_plastic_torch':('emissive.png',.12,E(NEUT,14,name='em_bulb')),
}
# default picture of every frame (library: pictures.py -> tex/props_ph/art/)
DEFPIC={'fancy_picture_frame_01':'oleo_ensenada','fancy_picture_frame_02':'oleo_ficus','hanging_picture_frame_01':'afiche_vuelo','hanging_picture_frame_02':'foto_marina','hanging_picture_frame_03':'lamina_calatea','standing_picture_frame_01':'foto_arbol','standing_picture_frame_02':'foto_pozas'}
FIX={}      # texture key -> fn(maps dict of float/uint8 arrays) ; filled by labels.py
def split_of(key): return SPLIT.get(base_of(key))
def base_of(key): return key.split('#')[0].split('@')[0]        # 'asset/material@variant#layer'   (#layer = separate simplification group lying on another surface)
# colour variants that only change the factor
TINTVAR={'plastic_crate_02@azul':[.045,.16,.52],'plastic_crate_02@verde':[.05,.34,.12],'plastic_crate_02@rojo':[.62,.045,.035],'plastic_crate_02@negro':[.03,.032,.035],'plastic_crate_02@crema':[.70,.62,.42]}
def texname(a,m,var=''):
    s=re.sub(r'[^\w-]+','_',m); s='' if s.lower()==a.lower() else (s[len(a)+1:] if s.lower().startswith(a.lower()+'_') else s); return f'{a}'+(f'__{s}' if s else '')+(f'__{var}' if var else '')
def alphafile(a,m):
    d=f'{K.PH}/{a}/maps'; c=[f for f in (os.listdir(d) if os.path.isdir(d) else []) if 'alpha' in f.lower() or 'opac' in f.lower()]
    if not c: return None
    al=re.sub(r'[^a-z0-9]+','_',m.lower()); tail=al.replace(a.lower(),'').strip('_'); st=lambda f: re.sub(r'_?(alpha|opacity)','',f.lower().rsplit('.',1)[0]).strip('_')
    t=os.path.basename(K.srcmats(a).get(m,{}).get('tex',{}).get('albedo') or '').lower().replace(a.lower(),'').strip('_'); t=re.sub(r'_?(diff|col|color|albedo|basecolor)(_|\.).*','',t).strip('_')   # texture file name beats material name
    ex=[f for f in c if t and st(f)==t] or [f for f in c if st(f)==tail]
    ex=ex or [f for f in c if len(tail)>4 and tail in st(f)]
    if ex: return f'{d}/{sorted(ex,key=lambda f:"opac" in f.lower())[0]}'
    r=[f for f in c if tail and any(t in st(f) for t in tail.split('_') if len(t)>2)] or [f for f in c if not st(f)] or c; return f'{d}/{r[0]}'
@functools.lru_cache(maxsize=4096)
def _rec(key):
    a,rest=key.split('/',1); m,_,var=rest.partition('@'); r=dict(BASE); o=OV.get(f'{a}/{m}'); r.update(name=m,asset=a); job=None
    if a=='x':
        r.update(name=m); 
        if o['kind']=='flat': r.update({k:v for k,v in o.items() if k!='kind'})
        else:
            t=o['tex']; r['shading']=o.get('shading','default'); r['set']=f'{TEXDIR}/x_{t}.gtex'; job=dict(out=r['set'],albedo=f'{ART}/{t}_albedo.png',normal=f'{ART}/{t}_normal.png',arm=f'{ART}/{t}_orm.png',size=o.get('size',512))
            if o.get('mask'): r.update(alphaMode='mask',alphaCutoff=.45,doubleSided=True); job.update(opacity=f'{ART}/{t}_opacity.png',cut=.45)
            if var: r['baseColor']=TINTVAR['plastic_crate_02@'+var]+[1.]
        r['_job']=job; return r
    if m.startswith('em_') or m in('art',):
        if m=='art': t=DEFPIC[a]; r.update(set=f'{TEXDIR}/art/{t}.gtex'); r['_job']=dict(out=r['set'],albedo=f'{ART}/pic_{t}_albedo.png',normal=f'{ART}/pic_{t}_normal.png',arm=f'{ART}/pic_{t}_orm.png',size=1024); return r
        sp=next((v[2] for k,v in SPLIT.items() if k.startswith(a+'/') and v[2]['name']==m),None); o=o or sp
    src=K.srcmats(a).get(m) if o is None or o['kind'] in('flame',) else K.srcmats(a).get(m)
    if o and o['kind']=='em':
        r.update(name=o['name'],baseColor=o.get('baseColor',BULB),roughness=o.get('rough',.4),metalness=0.,emissive=o['emissive'],shading='emissive',_job=None)
        if o.get('like'): q=_rec(f"{a}/{o['like']}"); r.update(set=q['set'],roughness=q['roughness'],metalness=q['metalness'],baseColor=q['baseColor'],_job=q['_job'])
        if o.get('tex'): t=o['tex']; r.update(set=f'{TEXDIR}/x_{t}.gtex',roughness=1.); r['_job']=dict(out=r['set'],albedo=f'{ART}/{t}_albedo.png',normal=None,arm=None,rough=o.get('rough',.4),metal=0.,size=1024)
        return r
    if o and o['kind']=='flat': r.update({k:v for k,v in o.items() if k!='kind'}); r['name']=short(a,m); r['_job']=None; return r
    t=src['tex']; g=lambda k:t.get(k)
    if o and o['kind']=='flame':
        n=texname(a,m); r.update(name='em_flame',set=f'{TEXDIR}/{n}.gtex',alphaMode='blend',shading='emissive',emissive=[13,10.5,8.],roughness=1.,metalness=0.,doubleSided=True,baseColor=[1,1,1,1]); r['_job']=dict(out=r['set'],albedo=g('emissive') or g('albedo'),opacity=alphafile(a,m) or 'lum',normal=None,arm=None,rough=1.,size=256); return r
    if re.search(r'glass|lense?$',m,re.I) and (src['alphaMode']=='blend' or src['transmission']) and not MASK.search(m): r.update({k:v for k,v in CLEAR.items() if k!='kind'}); r.update(name='glass' if 'glass' in m.lower() else short(a,m),_job=None); return r
    r['name']=short(a,m); r['normalScale']=1.; fv=TINTVAR.get(f'{a}@{var}') if var else None
    if fv: var='gris'
    if g('albedo'):
        n=texname(a,m,var); r['set']=f'{TEXDIR}/{n}.gtex'; job=dict(out=r['set'],albedo=g('albedo'),normal=g('normal'),arm=g('arm'),occ=g('occlusion'),rough=src['rough'],metal=src['metal'],key=f'{a}/{m}'+(f'@{var}' if var else ''))
        b=fv or src['base']; r['baseColor']=[round(float(x),4) for x in b[:3]]+[1.]
        if MASK.search(m) or LEAF.search(m) or src['alphaMode']=='mask':
            al=alphafile(a,m)
            if al or src['alphaMode']!='opaque': r.update(alphaMode='mask',alphaCutoff=.4 if re.search('wire|bristles|fringe',m) else .5,doubleSided=True); job.update(opacity=al or 'albedo',cut=r['alphaCutoff'])
        if LEAF.search(m): r.update(shading='foliage',doubleSided=True)
        elif CLOTH.search(m): r['shading']='cloth'
    else: r.update(baseColor=[round(float(x),4) for x in src['base'][:3]]+[1.],roughness=round(src['rough'],3),metalness=round(src['metal'],3))
    r['_job']=job; return r
def short(a,m):
    s=m[len(a)+1:] if m.lower().startswith(a.lower()+'_') else m; return 'main' if m.lower()==a.lower() or not s else re.sub(r'[^\w-]+','_',s)
def rec(key): r=dict(_rec(key.split('#')[0])); r['_job']=dict(r['_job']) if r['_job'] else None; return r
