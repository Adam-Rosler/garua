"""Tiny compute wrapper over wgpu-py used by the offline fx solvers (fluid.py, render.py, splash.py).
Kernel(g, code, binds) – binds is an ordered list "name:kind"; kinds:  t=sampled 3-D texture  t2=sampled 2-D  w=<fmt> write-only 3-D storage  w2=<fmt> 2-D  s=storage rw  r=storage ro
The uniform block U (list of names → f32/vec4f) is generated, `smp` is a linear clamp sampler, `near` a nearest one."""
import numpy as np, wgpu
class G:
    def __init__(s):
        s.ad = wgpu.gpu.request_adapter_sync(power_preference='high-performance')
        feats = [f for f in ('float32-filterable', 'float32-blendable', 'timestamp-query') if f in s.ad.features]
        s.dev = s.ad.request_device_sync(required_features=feats, required_limits={'max-buffer-size': 2 << 30, 'max-storage-buffer-binding-size': (2 << 30) - 4, 'max-storage-textures-per-shader-stage': 8, 'max-storage-buffers-per-shader-stage': 12, 'max-sampled-textures-per-shader-stage': 32, 'max-texture-dimension-3d': 1024, 'max-texture-dimension-2d': 16384, 'max-compute-invocations-per-workgroup': 1024, 'max-compute-workgroup-size-x': 1024, 'max-compute-workgroup-storage-size': 32768})
        s.q = s.dev.queue
        s.smp = s.dev.create_sampler(mag_filter='linear', min_filter='linear', address_mode_u='clamp-to-edge', address_mode_v='clamp-to-edge', address_mode_w='clamp-to-edge')
        s.enc = None; s.ps = None; s.nd = 0; s.pool = {}
    def tex(s, n, fmt='rgba32float', dim='3d', label=''):
        T = wgpu.TextureUsage
        n = tuple(int(x) for x in n); n = n if len(n) == 3 else (*n, 1)
        t = s.dev.create_texture(size=n, dimension=dim, format=fmt, usage=T.STORAGE_BINDING | T.TEXTURE_BINDING | T.COPY_SRC | T.COPY_DST, label=label)
        t._v = t.create_view(); t._fmt = fmt; t._n = n; return t
    def buf(s, size=0, data=None, usage=0):
        B = wgpu.BufferUsage; u = B.STORAGE | B.COPY_SRC | B.COPY_DST | usage
        if data is not None: return s.dev.create_buffer_with_data(data=np.ascontiguousarray(data), usage=u)
        return s.dev.create_buffer(size=max(16, int(size)), usage=u)
    def begin(s):
        if s.ps is None: s.enc = s.dev.create_command_encoder(); s.ps = s.enc.begin_compute_pass()
        return s.ps
    def flush(s, wait=False):
        if s.ps is not None: s.ps.end(); s.q.submit([s.enc.finish()]); s.enc = s.ps = None; s.nd = 0
        if wait: s.q.on_submitted_work_done_sync()
    def read_tex(s, t):
        s.flush(); n = t._n; f = t._fmt; ch = {'rgba': 4, 'rg32': 2, 'r32f': 1, 'r32u': 1, 'rgb1': 1}[f[:4]]; dt = {'8unorm': np.uint8, '16floa': np.float16, '32floa': np.float32, '32uint': np.uint32}
        d = np.uint8 if '8unorm' in f else np.float16 if '16float' in f else np.uint32 if 'uint' in f else np.float32; bpp = ch * np.dtype(d).itemsize; row = n[0] * bpp; pad = (row + 255) // 256 * 256
        m = s.q.read_texture({'texture': t, 'mip_level': 0, 'origin': (0, 0, 0)}, {'offset': 0, 'bytes_per_row': pad, 'rows_per_image': n[1]}, n)
        a = np.frombuffer(m, np.uint8).reshape(n[2], n[1], pad)[:, :, :row]; return np.ascontiguousarray(a).view(d).reshape(n[2], n[1], n[0], ch)
    def write_tex(s, t, a):
        n = t._n; a = np.ascontiguousarray(a); s.q.write_texture({'texture': t, 'mip_level': 0, 'origin': (0, 0, 0)}, a, {'offset': 0, 'bytes_per_row': a.nbytes // (n[1] * n[2]), 'rows_per_image': n[1]}, n)
    def read_buf(s, b, dt=np.float32, n=None): s.flush(); return np.frombuffer(s.q.read_buffer(b), dt)[:n].copy()
class Kernel:
    def __init__(s, g, name, code, binds, params, wg=(8, 8, 4), extra=''):
        s.g = g; s.name = name; s.params = params; s.wg = wg; s.binds = [b.split(':') if ':' in b else b.split('=') for b in binds]; decl = []; ents = []
        S = wgpu.ShaderStage.COMPUTE
        # uniform
        fs = []; s.lay = {}; off = 0
        for p in params:
            v = p.endswith('4')
            if v: off = (off + 3) // 4 * 4; fs.append(f'  {p[:-1]}: vec4f,')
            else: fs.append(f'  {p}: f32,')
            s.lay[p[:-1] if v else p] = (off, 4 if v else 1); off += 4 if v else 1
        s.usz = max(4, (off + 3) // 4 * 4); decl.append('struct Prm {\n' + '\n'.join(fs or ['  _u: f32,']) + '\n}\n@group(0) @binding(0) var<uniform> U: Prm;\n@group(0) @binding(1) var smp: sampler;')
        ents += [{'binding': 0, 'visibility': S, 'buffer': {'type': 'uniform'}}, {'binding': 1, 'visibility': S, 'sampler': {'type': 'filtering'}}]
        for i, b in enumerate(binds):
            n, k = b.split(':'); j = i + 2
            if k == 't': decl.append(f'@group(0) @binding({j}) var {n}: texture_3d<f32>;'); ents.append({'binding': j, 'visibility': S, 'texture': {'sample_type': 'float', 'view_dimension': '3d'}})
            elif k == 't2': decl.append(f'@group(0) @binding({j}) var {n}: texture_2d<f32>;'); ents.append({'binding': j, 'visibility': S, 'texture': {'sample_type': 'float', 'view_dimension': '2d'}})
            elif k.startswith('w2='): decl.append(f'@group(0) @binding({j}) var {n}: texture_storage_2d<{k[3:]}, write>;'); ents.append({'binding': j, 'visibility': S, 'storage_texture': {'access': 'write-only', 'format': k[3:], 'view_dimension': '2d'}})
            elif k.startswith('w='): decl.append(f'@group(0) @binding({j}) var {n}: texture_storage_3d<{k[2:]}, write>;'); ents.append({'binding': j, 'visibility': S, 'storage_texture': {'access': 'write-only', 'format': k[2:], 'view_dimension': '3d'}})
            else:
                ty = k[1:] if len(k) > 1 else 'array<f32>'; ro = k[0] == 'r'
                decl.append(f'@group(0) @binding({j}) var<storage, {"read" if ro else "read_write"}> {n}: {ty};'); ents.append({'binding': j, 'visibility': S, 'buffer': {'type': 'read-only-storage' if ro else 'storage'}})
        src = extra + '\n' + '\n'.join(decl) + '\n' + code.replace('@WG', f'@compute @workgroup_size({wg[0]}, {wg[1]}, {wg[2]})')
        d = g.dev; s.src = src; s.bgl = d.create_bind_group_layout(entries=ents); mod = d.create_shader_module(code=src, label=name)
        s.pipe = d.create_compute_pipeline(layout=d.create_pipeline_layout(bind_group_layouts=[s.bgl]), compute={'module': mod, 'entry_point': 'main'}); s.ring = []; s.ri = 0
    def __call__(s, res, size, **kw):
        g = s.g; u = np.zeros(s.usz, np.float32)
        for k, v in kw.items(): o, n = s.lay[k]; u[o:o + n] = np.asarray(v, np.float32).ravel()[:n] if n > 1 else v
        ub = g.dev.create_buffer_with_data(data=u, usage=wgpu.BufferUsage.UNIFORM); ent = [{'binding': 0, 'resource': {'buffer': ub, 'offset': 0, 'size': u.nbytes}}, {'binding': 1, 'resource': g.smp}]
        for i, r in enumerate(res): ent.append({'binding': i + 2, 'resource': r._v if hasattr(r, '_v') else {'buffer': r, 'offset': 0, 'size': r.size}})
        p = g.begin(); p.set_pipeline(s.pipe); p.set_bind_group(0, g.dev.create_bind_group(layout=s.bgl, entries=ent)); size = tuple(size) + (1,) * (3 - len(size)); p.dispatch_workgroups(*[max(1, -(-int(n) // w)) for n, w in zip(size, s.wg)]); g.nd += 1
        if g.nd > 220: g.flush()
