"""Weapons, shells and police gear of GARUA. Own geometry (models.py) with procedural materials, baked into two texture sets.
blender -b --factory-startup -P tools/combat/gear.py -- preview <out.png> [a,b,c]      quick look with the unbaked materials
blender -b --factory-startup -P tools/combat/gear.py -- bake <out dir> [size]          GLB per model + gear_a / gear_b maps"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl import *; import models; from models import SMALL, LARGE, VEHICLE
A = sys.argv[sys.argv.index('--') + 1:]; LAB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'labels/')
BAKED = {}
def mat(name, base, base2, rough, metal=0, scale=60, rvar=.08, wear=0, wcol=(.42, .41, .40), wrough=.32, wmetal=1, dirt=.35, bump=None, bscale=900, bamt=.12, edge=1.0, img=None, engr=None, plain=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; N = T.nodes; N.clear(); out = N.new('ShaderNodeOutputMaterial')
    if plain:
        p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (*plain[0], 1); p.inputs['Roughness'].default_value = plain[1]; p.inputs['Transmission Weight'].default_value = plain[2]; p.inputs['IOR'].default_value = 1.5; p.inputs['Alpha'].default_value = plain[3]; T.links.new(p.outputs[0], out.inputs[0]); return m
    def n(t, **k):
        x = N.new(t)
        for a, b in k.items(): setattr(x, a, b)
        return x
    def L(a, b): T.links.new(a, b)
    def math_(op, a, b=None, c=None, clamp=False):
        x = n('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: L(v, x.inputs[i])
        return x.outputs[0]
    def mixc(f, a, b):
        x = n('ShaderNodeMix', data_type='RGBA'); 
        for s, v in ((x.inputs[0], f), (x.inputs[6], a), (x.inputs[7], b)):
            if isinstance(v, (int, float)): s.default_value = v
            elif isinstance(v, tuple): s.default_value = (*v, 1)
            else: L(v, s)
        return x.outputs[2]
    def mixf(f, a, b): return math_('ADD', math_('MULTIPLY', a, math_('SUBTRACT', 1, f)), math_('MULTIPLY', b, f))
    tc = n('ShaderNodeTexCoord'); geo = n('ShaderNodeNewGeometry')
    def noise_(s, d=6, r=.6, vec=None):
        x = n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = s; x.inputs['Detail'].default_value = d; x.inputs['Roughness'].default_value = r; L(vec or tc.outputs['Object'], x.inputs['Vector']); return x.outputs[0]
    a = noise_(scale); fine = noise_(scale * 9, 4); mott = math_('MULTIPLY', math_('SUBTRACT', a, .36), 3.4, clamp=True); col = mixc(mott, base, base2); ro = math_('ADD', rough, math_('MULTIPLY', math_('SUBTRACT', fine, .5), rvar * 2)); me = metal
    if img:
        im = n('ShaderNodeTexImage', extension='REPEAT'); im.image = bpy.data.images.load(LAB + img + '.png', check_existing=True); u = n('ShaderNodeUVMap', uv_map='lab'); L(u.outputs[0], im.inputs[0]); col = mixc(math_('MULTIPLY', mott, .12), im.outputs[0], mixc(.5, im.outputs[0], (.3, .27, .22)))
    if engr:
        im = n('ShaderNodeTexImage', extension='CLIP'); im.image = bpy.data.images.load(LAB + engr + '.png', check_existing=True); im.image.colorspace_settings.name = 'Non-Color'; u = n('ShaderNodeUVMap', uv_map='lab'); L(u.outputs[0], im.inputs[0]); e = im.outputs[0]; col = mixc(math_('MULTIPLY', e, .86), col, (.40, .39, .36)); ro = mixf(e, ro, .62); me = mixf(math_('MULTIPLY', e, .8), metal, 0)
    bv = n('ShaderNodeBevel', samples=4); bv.inputs['Radius'].default_value = .0011 * edge
    if wear:
        bw = n('ShaderNodeBevel', samples=4); bw.inputs['Radius'].default_value = .0016 * edge; vm = n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bw.outputs[0], vm.inputs[0]); L(geo.outputs['Normal'], vm.inputs[1]); k = math_('MULTIPLY', math_('SUBTRACT', 1, vm.outputs['Value']), 9); cav = n('ShaderNodeAmbientOcclusion', samples=4, inside=False); cav.inputs['Distance'].default_value = .004 * edge
        k = math_('MULTIPLY', k, math_('POWER', cav.outputs['AO'], 4)); br = noise_(scale * 2.6, 8, .7); w = math_('MULTIPLY', math_('SUBTRACT', math_('ADD', k, math_('MULTIPLY', math_('SUBTRACT', br, .5), 1.5)), .52), 3.2 * wear, clamp=True); sc = noise_(scale * .5, 3); w = math_('MULTIPLY', w, math_('ADD', .35, sc), clamp=True); col = mixc(w, col, wcol); ro = mixf(w, ro, wrough); me = mixf(w, me, wmetal)
    ao = n('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .012 * edge; occ = math_('POWER', ao.outputs['AO'], 1.25); col = mixc(math_('MULTIPLY', math_('SUBTRACT', 1, occ), dirt), col, tuple(c * .22 + .006 for c in base)); ro = mixf(math_('MULTIPLY', math_('SUBTRACT', 1, occ), .4), ro, .85)
    ao2 = n('ShaderNodeAmbientOcclusion', samples=4); ao2.inputs['Distance'].default_value = .05 * edge; occ2 = ao2.outputs['AO']
    nor = bv.outputs[0]
    if bump:
        if bump == 'stipple': v = n('ShaderNodeTexVoronoi', feature='F1'); v.inputs['Scale'].default_value = bscale; L(tc.outputs['Object'], v.inputs['Vector']); h = v.outputs[0]
        elif bump == 'grain': mp = n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, .06, 1); L(tc.outputs['Object'], mp.inputs[0]); h = noise_(bscale, 8, .65, mp.outputs[0])
        elif bump == 'check': 
            sp = n('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sp.inputs[0]); p1 = math_('ADD', sp.outputs['Y'], sp.outputs['Z']); p2 = math_('SUBTRACT', sp.outputs['Y'], sp.outputs['Z']); tri = lambda q: math_('PINGPONG', math_('MULTIPLY', q, bscale), .5); h = math_('MULTIPLY', math_('MINIMUM', math_('MULTIPLY', tri(p1), 2), math_('MULTIPLY', tri(p2), 2)), 1)
        elif bump == 'weave': 
            sp = n('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sp.inputs[0]); q = lambda c, f: math_('SINE', math_('MULTIPLY', sp.outputs[c], f)); h = math_('MULTIPLY', math_('ADD', math_('ADD', q('X', bscale), q('Y', bscale)), q('Z', bscale)), .33)
        else: h = noise_(bscale, 5, .6)
        b = n('ShaderNodeBump'); b.inputs['Strength'].default_value = 1; b.inputs['Distance'].default_value = bamt * .001; L(h, b.inputs['Height']); L(bv.outputs[0], b.inputs['Normal']); nor = b.outputs[0]
        if bump in ('stipple', 'check', 'grain'): col = mixc(math_('MULTIPLY', math_('SUBTRACT', 1, h), .35), col, tuple(c * .45 for c in base))
    s = n('ShaderNodeBsdfPrincipled'); L(col, s.inputs['Base Color']); [L(v, s.inputs[k]) if not isinstance(v, (int, float)) else setattr(s.inputs[k], 'default_value', v) for k, v in (('Roughness', ro), ('Metallic', me))]; L(nor, s.inputs['Normal']); L(s.outputs[0], out.inputs[0])
    e1 = n('ShaderNodeEmission'); L(col, e1.inputs[0]); cc = n('ShaderNodeCombineColor'); [L(v, cc.inputs[i]) if not isinstance(v, (int, float)) else setattr(cc.inputs[i], 'default_value', v) for i, v in enumerate((occ2, ro, me))]; e2 = n('ShaderNodeEmission'); L(cc.outputs[0], e2.inputs[0]); BAKED[name] = (m, out, s.outputs[0], e1.outputs[0], e2.outputs[0]); return m
def materials(big):
    e = 3.2 if big else 1
    steel = dict(base=(.036, .037, .040), base2=(.055, .055, .058), rough=.40, metal=1, wear=1, bump='noise', bscale=2600, bamt=.012, edge=e); mat('steel', **steel); [mat('eng_' + k, **steel, engr=k) for k in ('pistol_l', 'pistol_r', 'smg', 'smg_sel', 'shotgun')]
    mat('bright', (.46, .45, .43), (.36, .35, .34), .27, 1, wear=.4, wcol=(.62, .61, .59), wrough=.2, edge=e); mat('galva', (.40, .41, .42), (.30, .31, .32), .44, 1, scale=9, rvar=.1, wear=.3, wcol=(.20, .15, .11), wrough=.8, wmetal=.2, edge=5); mat('brass', (.62, .43, .16), (.48, .32, .12), .28, 1, wear=.3, wcol=(.8, .62, .3), wrough=.2); mat('copper', (.55, .25, .13), (.42, .19, .10), .32, 1)
    mat('poly', (.021, .021, .023), (.030, .030, .032), .56, 0, wear=.35, wcol=(.10, .10, .10), wrough=.45, wmetal=0, bump='noise', bscale=1500, bamt=.03, edge=e); mat('grip', (.018, .018, .020), (.026, .026, .027), .68, 0, wear=.2, wcol=(.07, .07, .07), wrough=.5, wmetal=0, bump='stipple', bscale=620, bamt=.5, edge=e); mat('rubber', (.016, .016, .016), (.028, .027, .026), .82, 0, wear=.2, wcol=(.08, .08, .08), wrough=.7, wmetal=0, bump='noise', bscale=700, bamt=.06, edge=e)
    mat('yellow', (.72, .44, .025), (.62, .37, .02), .46, 0, wear=.3, wcol=(.5, .35, .08), wrough=.6, wmetal=0, bump='noise', bscale=1500, bamt=.03, edge=e); mat('red', (.42, .028, .022), (.32, .02, .018), .42, 0, wear=.3, wcol=(.5, .2, .15), wmetal=0, edge=e); mat('orange', (.66, .17, .025), (.56, .13, .02), .74, 0, scale=20, bump='weave', bscale=5200, bamt=.16, edge=6, wear=.15, wcol=(.7, .3, .12), wmetal=0, wrough=.8); mat('olive', (.095, .105, .072), (.075, .085, .058), .55, 0, wear=.9, wcol=(.3, .3, .29), wrough=.4, edge=1.4); mat('helmet', (.018, .026, .052), (.024, .034, .062), .30, 0, scale=16, wear=.4, wcol=(.12, .13, .15), wrough=.5, wmetal=0, edge=3)
    mat('wood', (.070, .030, .014), (.135, .062, .029), .42, 0, scale=14, rvar=.1, wear=.35, wcol=(.24, .135, .07), wrough=.6, wmetal=0, bump='grain', bscale=260, bamt=.09, edge=1.8); mat('check', (.055, .024, .012), (.085, .038, .018), .6, 0, bump='check', bscale=560, bamt=.6, edge=1); mat('clay', (.36, .125, .06), (.45, .18, .09), .9, 0, scale=30, wear=.9, wcol=(.55, .29, .18), wrough=.95, wmetal=0, bump='noise', bscale=260, bamt=.5, edge=2.4); mat('clay_in', (.27, .09, .045), (.32, .12, .06), .92, 0, bump='noise', bscale=260, bamt=.4)
    mat('cloth', (.42, .38, .31), (.52, .48, .40), .92, 0, scale=70, bump='weave', bscale=6200, bamt=.22, dirt=.7, edge=1.5); mat('cloth_dark', (.022, .022, .025), (.035, .035, .038), .88, 0, bump='weave', bscale=5200, bamt=.25, edge=2); mat('linen', (.70, .69, .66), (.62, .61, .585), .88, 0, scale=4, dirt=.5, bump='weave', bscale=3600, bamt=.12, edge=14); mat('vinyl', (.03, .035, .045), (.04, .045, .055), .42, 0, scale=20, wear=.2, wcol=(.1, .1, .11), wmetal=0, edge=8)
    mat('blue', (.02, .06, .24), (.018, .05, .2), .44, 0, wear=.2, wcol=(.2, .22, .3), wmetal=0, edge=e); mat('amber', (.62, .24, .012), (.52, .19, .01), .22, 0, edge=e); mat('lens_red', (.34, .012, .010), (.24, .008, .007), .14, 0, scale=30, edge=e)
    mat('black', (.006, .006, .006), (.008, .008, .008), .7, .3); mat('white', (.75, .75, .72), (.7, .7, .68), .5, 0); mat('char', (.012, .010, .009), (.05, .04, .035), .95, 0, scale=200, bump='noise', bscale=900, bamt=.3); mat('reflex', (.62, .63, .62), (.55, .56, .55), .25, .3, edge=4); mat('paper', (.6, .58, .5), (.55, .53, .46), .6, 0)
    for k, r in (('zumbido', .4), ('garza', .52), ('humo', .5), ('policia', .4), ('nopasar', .42), ('emergencia', .6), ('pump_panel', .32), ('bomberos', .4), ('bomberos_front', .4), ('bomberos_door', .4), ('chevron', .45), ('depot', .5)): mat('lab_' + k, (.4, .4, .4), (.4, .4, .4), r, 0, img=k, wear=.12 if k != 'garza' else 0, wcol=(.3, .3, .3), wmetal=0, wrough=.6, dirt=.3, edge=3)
    mat('glass_brown', None, None, 0, plain=((.16, .055, .012), .06, .85, .62)); mat('glass_clear', None, None, 0, plain=((.80, .86, .86), .05, .9, .16))
def build(fn):
    r = fn(); L = r if r and isinstance(r[0][1], list) and r[0][1] and isinstance(r[0][1][0], tuple) else [(None, r)]; out = []
    for sub, parts in L: out.append((sub, [(k, join('tmp', o, p), p) for k, o, p in parts]))
    return out
def all_models(only=None, sets=('S', 'L', 'V')):
    M = {}
    for tag, D in (('S', SMALL), ('L', LARGE), ('V', VEHICLE)):
        if tag not in sets: continue
        for k, f in list(D.items()) + ([('cases', models.cases)] if tag == 'S' else []):
            if only and k not in only: continue
            for sub, parts in build(f):
                nm = sub or k; M[nm] = [o for _, o, _ in parts]
                for key, o, _ in parts: o.name = o.data.name = f'{nm}_{key}'
    return M
def cpu(samples):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = False; s.render.threads_mode = 'FIXED'; s.render.threads = 10
    if os.environ.get('GPU'):
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        s.cycles.device = 'GPU'; print('devices', [(d.name, d.type, d.use) for d in p.devices])
    return s
if A[0] == 'preview':
    reset(); only = A[2].split(',') if len(A) > 2 else None; big = bool(only and set(only) & (set(LARGE) | set(VEHICLE))); materials(big); M = all_models(only); s = cpu(28); s.cycles.use_denoising = True; x = 0; col = 0; rows = []
    boxes = []; cols = max(1, round(math.sqrt(len(M) * 1.6)))
    for k, os_ in M.items():
        lo = Vector((9, 9, 9)); hi = -lo
        for o in os_:
            for v in o.data.vertices: p = o.location + v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        boxes.append((k, os_, lo, hi))
    cw, chh = 1.0, .62
    for i, (k, os_, lo, hi) in enumerate(boxes):
        c, r = i % cols, i // cols; ext = hi - lo; f = min(.92 / max(ext.y, .4 * ext.x), .54 / ext.z); mid0 = (lo + hi) / 2
        for o in os_: o.scale = (f, f, f); o.location = (o.location - mid0) * f + Vector((0, c * -cw, -r * chh))
    rows = (len(boxes) + cols - 1) // cols; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .6, .66, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    for loc, e, sz in (((3, 1.5, 3), 260, 1.6), ((2.4, -2.6, 1), 120, 1.2), ((-1.5, 2, 3.4), 160, 1)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e * .8; l.size = sz; o = bpy.data.objects.new('l', l); o.location = Vector(loc) * 1; o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; W, H = cw * cols, chh * rows; cam.ortho_scale = max(W, H * 16 / 9) * 1.04; co = bpy.data.objects.new('c', cam); mid = Vector((0, -(cols - 1) * cw / 2, -(rows - 1) * chh / 2)); dv = Vector((4, .75, .9)) if len(A) < 4 else Vector(eval(A[3])); co.location = mid + dv * 1.6; co.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(co); s.camera = co; s.render.resolution_x, s.render.resolution_y = 1800, 1012; s.view_settings.view_transform = 'AgX'; s.render.filepath = A[1]; s.render.image_settings.file_format = 'JPEG' if A[1].endswith('jpg') else 'PNG'
    print('TRIS', {k: sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in v) for k, v in M.items()}); bpy.ops.render.render(write_still=True); sys.exit()
# ---------------------------------------------------------------- bake
OUT = A[1]; SIZE = int(A[2]) if len(A) > 2 else 2048; SAMPLES = int(A[3]) if len(A) > 3 else 24; os.makedirs(OUT, exist_ok=True); WEIGHT = {'service_pistol': 2.1, 'smg': 1.25, 'pump_shotgun': 1.0, 'stun_gun': 1.3, 'fire_bottle': 1.05, 'smoke': 1.1, 'baton': .55, 'brick_single': .75, 'flare': .6, 'radio': .9, 'cuffs': .9, 'c9': 1.4, 'c12': 1.2, 'helmet_riot': 2.0, 'shield': 1.0, 'medbag': 1.0, 'spikes': .8, 'barrier': .55, 'stretcher': .62, 'sheet': .62, 'fire_kit_red': .5, 'fire_kit_shut': .36, 'fire_kit_top': .3, 'fire_kit_text': 1.0, 'fire_kit_det': .55, 'fire_door': 1.5, 'beacon_l': .6, 'beacon_r': .6, 'nozzle': 2.4, 'hose': 1.6, 'depot_sign': .85}
def unwrap(M):
    objs = [o for v in M.values() for o in v if not o.name.endswith('_glass')]
    for k, v in M.items():
        for o in v:
            for x in bpy.context.selected_objects: x.select_set(False)
            o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['atlas']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=62 * RAD, island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
            L = o.data.uv_layers['atlas'].data; ua = wa = 0
            for p in o.data.polygons: q = [L[i].uv for i in p.loop_indices]; ua += abs(sum(q[i].x * q[(i + 1) % len(q)].y - q[(i + 1) % len(q)].x * q[i].y for i in range(len(q)))) / 2; wa += p.area
            f = math.sqrt(wa / max(ua, 1e-12)) * WEIGHT.get(o.name, WEIGHT.get(k, 1))
            for l in L: l.uv = l.uv * f
    for x in bpy.context.selected_objects: x.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=.0022, margin_method='FRACTION', shape_method='CONVEX'); bpy.ops.object.mode_set(mode='OBJECT'); return objs
for tag in ('S', 'L', 'V'):
    if len(A) > 4 and tag not in A[4]: continue
    reset(); BAKED.clear(); materials(tag != 'S'); M = all_models(sets=(tag,)); objs = unwrap(M); s = cpu(SAMPLES); nm = {'S': 'gear_a', 'L': 'gear_b', 'V': 'gear_c'}[tag]; # objects apart from each other, so that they do not shade one another
    home = {o.name: o.location.copy() for v in M.values() for o in v}
    for i, (k, v) in enumerate(M.items()):
        gap = {'S': 1.0, 'L': 2.6, 'V': 9}[tag]
        for j, o in enumerate(v): o.location = Vector((i * gap, (j + 1) * gap, 0)) if o.name.split('_')[-1] in ('mag', 'glass') else o.location + Vector((i * gap, 0, 0))
    print('UV area', nm, sum(p.area for o in objs for p in o.data.polygons), flush=True); used = {sl.material.name for o in objs for sl in o.material_slots}
    # one joined copy: Blender prepares the whole scene again for every baked object
    dup = [copy(o) for o in objs]
    for x in bpy.context.selected_objects: x.select_set(False)
    for o in dup: o.select_set(True)
    bpy.context.view_layer.objects.active = dup[0]; bpy.ops.object.join(); one = bpy.context.view_layer.objects.active
    for v in M.values():
        for o in v: o.hide_render = True
    for kind in ('base', 'orm', 'normal'):
        im = bpy.data.images.new(f'{nm}_{kind}', SIZE, SIZE, alpha=False, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'base' else 'Non-Color'; im.generated_color = (.5, .5, 1, 1) if kind == 'normal' else (.05, .05, .05, 1)
        for n_ in used:
            if n_ not in BAKED: continue
            m, out, sh, e1, e2 = BAKED[n_]; T = m.node_tree; T.links.new({'base': e1, 'orm': e2, 'normal': sh}[kind], out.inputs[0]); t = T.nodes.get('BAKE') or T.nodes.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = im; uvn = T.nodes.get('BUV') or T.nodes.new('ShaderNodeUVMap'); uvn.name = 'BUV'; uvn.uv_map = 'atlas'; T.links.new(uvn.outputs[0], t.inputs[0]); T.nodes.active = t
            for q in T.nodes: q.select = q == t
        for x in bpy.context.selected_objects: x.select_set(False)
        one.select_set(True); one.data.uv_layers.active = one.data.uv_layers['atlas']; bpy.context.view_layer.objects.active = one; s.render.bake.margin = 6; s.render.bake.use_clear = True; bpy.ops.object.bake(type='NORMAL' if kind == 'normal' else 'EMIT', use_clear=True, margin=6); im.filepath_raw = os.path.join(OUT, f'{nm}_{kind}.png'); im.file_format = 'PNG'; im.save(); print('baked', nm, kind, flush=True)
    bpy.data.objects.remove(one); g = bpy.data.materials.new(nm); g.use_nodes = True
    for v in M.values():
        for o in v: o.hide_render = False
    for k, v in M.items():
        for o in v:
            o.location = home[o.name]
            if o in objs: o.data.materials.clear(); o.data.materials.append(g); [setattr(p, 'material_index', 0) for p in o.data.polygons]
            o.data.uv_layers.remove(o.data.uv_layers['lab'])
        for x in bpy.context.selected_objects: x.select_set(False)
        for o in v: o.select_set(True)
        bpy.context.view_layer.objects.active = v[0]; bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, k + '.glb'), use_selection=True, export_format='GLB', export_yup=True, export_apply=False, export_tangents=False, export_animations=False)
    print('exported', list(M))
