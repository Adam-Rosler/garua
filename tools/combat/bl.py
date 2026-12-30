"""Small modelling kit for tools/combat/gear.py. Everything is written in the game's frame and in millimetres: x = left, y = up, z = forward (muzzle)."""
import bpy, bmesh, math
from mathutils import Vector, Matrix, noise
MM = .001; RAD = math.pi / 180
def V(x, y, z): return Vector((x * MM, -z * MM, y * MM))
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.unit_settings.system = 'METRIC'
def obj(name, bm, mat):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(bpy.data.materials[mat]); me.uv_layers.new(name='atlas'); me.uv_layers.new(name='lab'); return o
def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.modifiers.clear(); o.data = me; return o
def bevel(o, w, seg=2, ang=35):
    if w <= 0: return o
    m = o.modifiers.new('b', 'BEVEL'); m.width = w * MM; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = ang * RAD; m.harden_normals = False; m.use_clamp_overlap = True; return apply(o)
def cut(o, *cs):
    for c in cs:
        m = o.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; apply(o)
    for c in cs: bpy.data.objects.remove(c)
    return o
def prism(name, pts, mat, axis, a, b, bev=0, seg=2, taper=1):
    """polygon extruded along an axis. axis 'x': pts are (z, y); 'z': (x, y); 'y': (x, z)"""
    bm = bmesh.new(); f = {'x': lambda p, t: V(t, p[1], p[0]), 'z': lambda p, t: V(p[0], p[1], t), 'y': lambda p, t: V(p[0], t, p[1])}[axis]; cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    A = [bm.verts.new(f(p, a)) for p in pts]; B = [bm.verts.new(f((cx + (p[0] - cx) * taper, cy + (p[1] - cy) * taper), b)) for p in pts]; n = len(pts); bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    return bevel(obj(name, bm, mat), bev, seg)
def side(name, pts, w, mat, bev=0, x=0, seg=2): return prism(name, pts, mat, 'x', x - w / 2, x + w / 2, bev, seg)
def boxz(name, x0, y0, z0, x1, y1, z1, mat, bev=0, seg=2): return prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], mat, 'z', z0, z1, bev, seg)
def circle(r, n=20, cx=0, cy=0, ry=None, a0=0): return [(cx + r * math.cos(a0 + i / n * 2 * math.pi), cy + (ry or r) * math.sin(a0 + i / n * 2 * math.pi)) for i in range(n)]
def rrect(x0, y0, x1, y1, r, n=4):
    o = []
    for cx, cy, a in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)): o += [(cx + r * math.cos((a + 90 * i / n) * RAD), cy + r * math.sin((a + 90 * i / n) * RAD)) for i in range(n + 1)]
    return o
def cyl(name, r, z0, z1, mat, x=0, y=0, n=20, bev=0, axis='z', ry=None):
    if axis == 'z': return prism(name, circle(r, n, x, y, ry), mat, 'z', z0, z1, bev, 1)
    if axis == 'x': return prism(name, circle(r, n, x, y, ry), mat, 'x', z0, z1, bev, 1)   # x, y here = (z, y) of the centre
    return prism(name, circle(r, n, x, y, ry), mat, 'y', z0, z1, bev, 1)                    # (x, z)
def lathe(name, prof, mat, n=24, axis='z', c=(0, 0), squash=1):
    """prof: list of (radius, position along the axis)"""
    bm = bmesh.new(); rings = []; f = {'z': lambda u, v, t: V(c[0] + u, c[1] + v, t), 'y': lambda u, v, t: V(c[0] + u, t, c[1] + v)}[axis]
    for r, t in prof: rings.append([bm.verts.new(f(0, 0, t))] if r <= 0 else [bm.verts.new(f(r * math.cos(i / n * 2 * math.pi), r * squash * math.sin(i / n * 2 * math.pi), t)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            q = [a[i % len(a)], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i % len(b)]]; u = []
            for v in q:
                if v not in u: u.append(v)
            if len(u) > 2: bm.faces.new(u)
    for r in (rings[0], rings[-1]):
        if len(r) > 1: bm.faces.new(r)
    return obj(name, bm, mat)
def pipe(name, pts, r, mat, n=10, closed=False, res=6, bez=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r * MM; cu.bevel_resolution = max(1, n // 4 - 1); cu.use_fill_caps = True; sp = cu.splines.new('BEZIER' if bez else 'POLY'); P = [V(*p) for p in pts]; add = len(P) - 1
    if bez:
        sp.bezier_points.add(add); cu.resolution_u = res
        for bp, p in zip(sp.bezier_points, P): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    else:
        sp.points.add(add)
        for bp, p in zip(sp.points, P): bp.co = (*p, 1)
    sp.use_cyclic_u = closed; o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); m = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(m); me.materials.clear(); me.materials.append(bpy.data.materials[mat])
    for l in list(me.uv_layers): me.uv_layers.remove(l)
    me.uv_layers.new(name='atlas'); me.uv_layers.new(name='lab'); return m
def rounded(pts, r, n=4):
    """polyline with rounded corners (3D, mm)"""
    P = [Vector(p) for p in pts]; o = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u = (a - b).normalized(); w = (c - b).normalized(); k = min(r, (a - b).length / 2, (c - b).length / 2); s = b + u * k; e = b + w * k
        for i in range(n + 1): t = i / n; o.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    return [tuple(p) for p in o + [P[-1]]]
def move(o, x=0, y=0, z=0, rx=0, ry=0, rz=0, at=(0, 0, 0)):
    """rotate (degrees, game axes) about a point, then shift"""
    c = V(*at); R = Matrix.Rotation(rz * RAD, 4, V(0, 0, 1).normalized()) @ Matrix.Rotation(ry * RAD, 4, V(0, 1, 0).normalized()) @ Matrix.Rotation(rx * RAD, 4, V(1, 0, 0).normalized()); o.data.transform(Matrix.Translation(V(x, y, z)) @ Matrix.Translation(c) @ R @ Matrix.Translation(-c)); return o
def copy(o): c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); return c
def mirror(o): c = copy(o); c.data.transform(Matrix.Scale(-1, 4, Vector((1, 0, 0)))); c.data.flip_normals(); return c
def label(o, img_mat, pick, uv):
    """faces chosen by pick(centre in mm, normal) get a printed or engraved material; uv(point in mm) → 0..1"""
    me = o.data; k = me.materials.find(img_mat)
    if k < 0: me.materials.append(bpy.data.materials[img_mat]); k = len(me.materials) - 1
    L = me.uv_layers['lab'].data; n = 0
    for p in me.polygons:
        c = p.center / MM; g = (c.x, c.z, -c.y); nn = (p.normal.x, p.normal.z, -p.normal.y)
        if pick(g, nn):
            p.material_index = k; n += 1
            for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co / MM; L[li].uv = uv((v.x, v.z, -v.y))
    if not n: print('!! label found no face', o.name, img_mat)
    return o
def join(name, objs, pivot=(0, 0, 0), smooth=32):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; o.data.transform(Matrix.Translation(-V(*pivot))); o.location = V(*pivot)
    o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=smooth * RAD); return o
def shift(objs, x, y, z):
    for o in objs: o.data.transform(Matrix.Translation(V(x, y, z)))
