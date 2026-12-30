"""Material registry shared by kit, painter, packer and previews.  All textures: public/tex/props_custom.
Factors multiply the maps (glTF semantics). `metres` = size of one UV repeat (tiling sets only)."""
import os, json
import texlib
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(HERE+'/../../..'); ATL=ROOT+'/assets_src/props_custom/atlas'
D=dict(set=None,baseColor=[1,1,1,1],roughness=1.,metalness=1.,normalScale=1.,alphaMode='opaque',alphaCutoff=.5,doubleSided=False,emissive=[0,0,0],clearcoat=0.,transmission=0.,shading='default')
MAT={}
def m(n,**k): MAT[n]={**D,**k}; return MAT[n]
WOOD={'wood_oak','wood_walnut','wood_cedar','wood_light','wood_pine','wood_ext','wood_paint','plywood'}
CLOTH={'linen','boucle','velvet','canvas','cotton','terry','denim','nylon','mesh_fabric','carpet'}
for n,(src,px,met,o) in texlib.T.items():
    m(n,set=f'tex/props_custom/t_{n}.gtex',metres=met,**({'grain':True} if n in WOOD else {}),**({'shading':'cloth'} if n in CLOTH else {}),**({'alphaMode':'mask','doubleSided':True} if n in('mesh_wire','net','steel_perf') else {}),**({'doubleSided':True} if n=='leaf' else {}))
# --- derived / untextured
m('terrazzo_fine',set='tex/props_custom/t_terrazzo.gtex',metres=texlib.T['terrazzo'][2]*.32)
m('chrome',set='tex/props_custom/t_steel_smooth.gtex',metres=.7,roughness=.55)
m('mirror',baseColor=[.93,.94,.94,1],roughness=.02)
m('lacquer',set='tex/props_custom/t_plastic_gloss.gtex',metres=.4,roughness=.8,clearcoat=.6)
G=dict(metalness=0.,alphaMode='blend',shading='glass')
m('glass_clear',baseColor=[.44,.54,.51,.09],roughness=.03,transmission=.95,**G)
m('glass_tint',baseColor=[.10,.13,.13,.62],roughness=.04,transmission=.6,**G)
m('glass_frost',baseColor=[.86,.91,.90,.55],roughness=.45,transmission=.6,**G)
m('glass_bottle',baseColor=[1,1,1,.55],roughness=.05,transmission=.7,**G)     # tinted by vertex colour
m('acrylic',baseColor=[.70,.74,.76,.14],roughness=.08,transmission=.9,**G)
m('globe_pc',baseColor=[.80,.84,.85,.21],roughness=.10,transmission=.8,**G)     # aged clear polycarbonate lamp globe
m('water',baseColor=[.62,.80,.84,.35],roughness=.02,transmission=.9,**G)
E=dict(metalness=0.,roughness=.4,shading='emissive')
m('em_lamp',baseColor=[.95,.93,.88,1],emissive=[14,11.6,8.6],**E)              # street / warm luminaires
m('em_cool',baseColor=[.93,.95,.96,1],emissive=[9,10,10.6],**E)                # office / fridge / fixtures
m('em_warm',baseColor=[.95,.90,.80,1],emissive=[9,6.2,3.6],**E)                # domestic bulbs
m('em_red',baseColor=[.42,.02,.015,1],emissive=[9,.35,.18],**E)
m('em_amber',baseColor=[.55,.24,.02,1],emissive=[9,4.0,.25],**E)
m('em_green',baseColor=[.02,.34,.20,1],emissive=[.35,8,4.4],**E)
m('em_blue',baseColor=[.03,.08,.4,1],emissive=[.3,1.4,9],**E)
m('em_walk',baseColor=[.05,.36,.22,1],emissive=[.5,8,5],**E)
m('em_dont',baseColor=[.42,.06,.02,1],emissive=[9,1.2,.3],**E)
m('em_neon_pink',baseColor=[.6,.12,.3,1],emissive=[9,.9,3.4],**E)
m('em_neon_teal',baseColor=[.1,.45,.42,1],emissive=[.7,7.5,6.8],**E)
for _n in('red','amber','green','walk','dont'): MAT['em_'+_n].update(set='tex/props_custom/a_panel.gtex',atlas='a_panel')
_AT={}
ATLAS={}   # name -> material overrides
def atlasmat(n,**k): ATLAS[n]=1; m(n,set=f'tex/props_custom/{n}.gtex',atlas=True,**k)
for a in('a_signs','a_stick','a_panel','a_street','a_food','a_drinks','a_pharma','a_clean','a_books','a_press','a_ads','a_games','a_textile','a_edible','a_expo','a_muni'): atlasmat(a)
atlasmat('a_leaves',alphaMode='mask',doubleSided=True)      # leafcut.py: cut-out leaves and twigs, colour relative (x0.60), tinted by vertex colour
MAT['a_textile'].update(shading='cloth',doubleSided=True)
for _n,_c,_e in(('red',[.35,.03,.02,1],[7,.25,.12]),('amber',[.45,.22,.03,1],[7,3.0,.2]),('green',[.04,.30,.10,1],[.3,6.5,1.6]),('blue',[.04,.09,.35,1],[.25,1.1,7]),('white',[.85,.88,.9,1],[6,6.6,7])): m('em_led_'+_n,baseColor=_c,emissive=_e,**E)   # small indicator LEDs (untextured)
m('em_coal',baseColor=[.10,.05,.04,1],emissive=[5.5,1.15,.12],**E)      # glowing charcoal
m('em_glow',baseColor=[.9,.88,.84,1],emissive=[3.2,2.7,2.0],**E)      # lit lampshades / diffusers
m('em_screen',set='tex/props_custom/a_screens.gtex',atlas='a_screens',emissive=[2.2,2.2,2.2],**E)
m('em_ads',set='tex/props_custom/a_ads.gtex',atlas='a_ads',emissive=[2.4,2.4,2.4],**E)
m('em_sign',set='tex/props_custom/a_stick.gtex',atlas='a_stick',emissive=[2.6,2.6,2.6],**E)
def atlas(a):
    k=MAT[a]['atlas']; k=a if k is True else k
    if k not in _AT:
        p=f'{ATL}/{k}.json'; _AT[k]=json.load(open(p))['items'] if os.path.exists(p) else _Any()
    return _AT[k]
class _Any(dict):
    def __missing__(s,k): return (0,0,1,1)
    def get(s,k,d=None): return d if k.endswith(('.s','.t')) else (0,0,1,1)
def get(n):
    if n in MAT: return MAT[n]
    raise KeyError(f'material {n}')
