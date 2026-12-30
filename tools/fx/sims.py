"""Simulation set-ups for every gas flipbook. Used by bake.py.
Each entry: grid n (cells), dx (m), solver params, WGSL sources, clock (t0 warm-up, dur seconds covered by the frames, optional time curve), optics (sigma, emit, alb, g) and preview tint."""
from fluid import src
SIMS = {}
def sim(name, **k): SIMS[name] = dict(name=name, **k)

# 1 ── dense cauliflower billow: black smoke, collapse dust, explosion smoke. No floor, nearly isotropic, so sprites may be rotated freely.
sim('billow', n=(256, 256, 256), dx=6.4 / 256, floor=False, t0=.16, dur=3.1, curve=.78, prm=dict(conf=.36, buoyT=.9, buoyS=0.0, coolL=.35, coolR=0, turb=6.0, turbScale=2.8, turbRate=.7, dissS=.20, drag=.62),
    src=src(source='''let y = x - vec3f(0.0, 3.2, 0.0); let r = length(y) / 0.80; let m = smoothstep(1.0, 0.82, r + 0.34 * fbm3(x * 3.6 + 3.0)) * step(t, 0.16); var s = s0; s.x = max(s.x, m); s.y = max(s.y, m); return s;''',
            sourceV='''let y = x - vec3f(0.0, 3.2, 0.0); let r = length(y); let d = y / (r + 1e-3); let j = 0.75 + 0.8 * vn(d * 4.2 + 9.0) + 0.55 * vn(d * 8.7 + 2.0); let k = smoothstep(1.0, 0.3, r) * step(t, 0.16) * 0.4; return mix(v, d * 3.1 * j * smoothstep(0.0, 0.8, r) + curln(x * 3.6) * 0.9, k);''',
            sourceD='return (0.9 + 2.6 * max(0.0, vn(x * 4.6 + 17.0))) * s.x * step(t, 0.26);'),
    sigma='s.x * 8.0 * smoothstep(1.0, 0.72, length((x - vec3f(0.0, 3.2, 0.0)) / 3.1) + 0.22 * fbm3(x * 1.3))', alb=.955, g=.42, tint=(.62, .54, .44))

# 2 ── thin wispy smoke: tyre smoke, exhaust, steam, haze, lingering dust
sim('wispy', n=(256, 256, 256), dx=5.4 / 256, floor=False, t0=.28, dur=2.3, curve=.85, prm=dict(conf=.34, buoyT=.35, coolL=.4, coolR=0, turb=5.6, turbScale=2.3, turbRate=.6, dissS=.06, drag=.42),
    src=src(source='''let y = x - vec3f(0.0, 2.7, 0.0); let r = length(y * vec3f(1.0, 1.15, 1.0)) / 0.98; let f = clamp(0.30 + 1.5 * fbm3(x * 3.4 + 13.0) + 0.9 * vn(x * 9.0 + 4.0), 0.0, 1.0); let m = smoothstep(1.0, 0.25, r + 0.45 * fbm3(x * 2.0 + 5.0)) * f * step(t, 0.05); var s = s0; s.x = max(s.x, m); s.y = max(s.y, m); return s;''',
            sourceV='''let y = x - vec3f(0.0, 2.7, 0.0); let r = length(y); let d = y / (r + 1e-3); return mix(v, d * 0.8 * r + curln(x * 1.5 + 4.0) * 1.5 + curln(x * 3.7 + 1.0) * 1.0, smoothstep(1.5, 0.6, r) * step(t, 0.10) * 0.5);'''),
    sigma='pow(s.x, 1.6) * 15.0 * smoothstep(1.0, 0.72, length((x - vec3f(0.0, 2.7, 0.0)) / 2.7) + 0.22 * fbm3(x * 1.3))', alb=.975, g=.5, tint=(.86, .87, .88))

# 3 ── impact on a surface: several fast jets of dust that brake, roll up and hang. Pivot = floor.
sim('burst', n=(256, 176, 256), dx=3.9 / 256, floor=True, t0=.030, dur=1.8, curve=.60, prm=dict(conf=.32, buoyT=.0, buoyS=.30, coolL=1.0, coolR=0, turb=5.2, turbScale=2.7, turbRate=.9, dissS=.55, drag=1.25, floorDrag=3.0),
    src=src(pre='''
fn jets(x: vec3f) -> f32 { let r = length(x); let d = x / (r + 1e-4); var m = 0.0; for (var i = 0; i < 17; i++) { let f = f32(i); let a = f * 2.399963 + 0.4; let u = 0.16 + 0.84 * fract(f * 0.6180339 + 0.21); let q = vec3f(cos(a) * sqrt(1.0 - u * u), u, sin(a) * sqrt(1.0 - u * u)); let w = 0.945 + 0.045 * h31(vec3f(f, 3.0, 1.0)); m = max(m, smoothstep(w, 1.0, dot(d, q)) * smoothstep(0.50, 0.14, r * (0.75 + 0.6 * h31(vec3f(f, 9.0, 4.0))))); } let base = smoothstep(0.55, 0.15, length(x.xz)) * smoothstep(0.16, 0.02, x.y); return max(m, base * 0.9); }
''', source='''let on = step(t, 0.055); let m = clamp(jets(x) * 1.6, 0.0, 1.0) * on * clamp(0.62 + fbm3(x * 8.0 + 2.0) * 1.7, 0.0, 1.0); var s = s0; s.x = max(s.x, m); return s;''',
            sourceV='''let on = step(t, 0.055); let m = clamp(jets(x) * 1.6, 0.0, 1.0) * on; let d = normalize(x + vec3f(0.0, 0.04, 0.0)); let sp = 0.7 + 0.75 * vn(d * 5.1 + 1.0); return mix(v, d * vec3f(1.0, 0.86, 1.0) * 8.6 * sp + curln(x * 6.0) * 0.8, clamp(m, 0.0, 0.8));''',
            sourceD='return 2.2 * s.x * step(t, 0.07);'),
    sigma='s.x * 13.0', alb=.955, g=.45, tint=(.72, .64, .53))

# 4 ── fuel explosion: flash, rising fireball, soot. No floor; nearly upright.
sim('fireball', n=(240, 240, 240), dx=9.6 / 240, floor=False, t0=.05, dur=1.75, curve=.66, prm=dict(conf=.30, confMax=60.0, buoyT=8.5, buoyS=.12, coolL=.42, coolR=.55, turb=14.0, turbScale=1.35, turbRate=1.4, dissS=.12, drag=.85, ign=.18, burn=2.6, heat=1.7, soot=1.7, expand=1.5, tmax=1.7, flameLife=.45, cfl=2.0),
    src=src(source='''let y = x - vec3f(0.0, 3.6, 0.0); let r = length(y) / 0.92; let m = smoothstep(1.0, 0.78, r + 0.5 * fbm3(x * 1.9 + 21.0)) * step(t, 0.035); let h = smoothstep(0.75, 0.45, r + 0.6 * fbm3(x * 2.9 + 2.0)); var s = s0; s.z = max(s.z, m * (0.8 + 0.5 * vn(x * 2.7))); s.y = max(s.y, m * (0.30 + 1.2 * h)); return s;''',
            sourceV='''let y = x - vec3f(0.0, 3.6, 0.0); let r = length(y); let d = y / (r + 1e-3); let j = 0.8 + 0.75 * vn(d * 3.1 + 31.0) + 0.5 * vn(d * 6.9 + 5.0); return mix(v, d * 8.0 * j * smoothstep(0.0, 0.7, r), smoothstep(1.2, 0.6, r) * step(t, 0.035) * 0.5);'''),
    sigma='(s.x * 5.2 + s.w * 0.35) * smoothstep(1.0, 0.72, length((x - vec3f(0.0, 4.6, 0.0)) / 4.9) + 0.22 * fbm3(x * 1.3))', emit='(s.x * 1.6 + s.w * 1.4 + s.z * 0.3) * pow(clamp(s.y * 1.02, 0.0, 1.8), 5.0)', alb=.80, g=.40, tint=(.16, .145, .13), fire=True)

# 5 ── pool fire, upright, long enough to be looped
sim('flame', n=(224, 256, 224), dx=1.7 / 256, floor=True, t0=1.6, dur=2.13, loop=True, crop=(0, .80, .80), prm=dict(conf=.34, confMax=80.0, buoyT=11.5, buoyS=0.0, coolL=.85, coolR=1.15, turb=3.4, turbScale=3.8, turbRate=1.6, dissS=1.4, drag=.10, ign=.10, burn=1.55, heat=1.9, soot=.7, expand=1.1, tmax=1.35, flameLife=.34, floorDrag=2.0),
    src=src(source='''let r = length(x.xz) / 0.30; let n = 0.5 + 0.9 * fbm3(vec3f(x.x * 5.0, t * 1.9, x.z * 5.0)); let m = smoothstep(1.0, 0.55, r + 0.35 * fbm3(vec3f(x.x * 3.0, t * 0.9 + 7.0, x.z * 3.0))) * smoothstep(0.060, 0.025, x.y); var s = s0; s.z = max(s.z, m * clamp(n + 0.55, 0.0, 1.3)); s.y = max(s.y, m * 0.50); return s;''',
            sourceV='''let r = length(x.xz) / 0.30; let m = smoothstep(1.0, 0.6, r) * smoothstep(0.060, 0.025, x.y); return mix(v, vec3f(0.0, 0.85, 0.0), m * 0.35);'''),
    sigma='s.x * 0.55 + s.w * 0.5', emit='(s.w * 1.0 + s.x * 0.35) * pow(clamp(s.y, 0.0, 1.5), 3.2) * (1.0 - 0.6 * smoothstep(0.22, 0.0, x.y))', alb=.72, g=.4, tint=(.3, .28, .26), fire=True)

# 6 ── thin plume that starts laminar and breaks up: cigarette, incense, candle, hot food, manhole steam
sim('wisp', n=(160, 320, 160), dx=1.6 / 320, floor=True, t0=3.6, dur=3.2, loop=True, frame='tall', prm=dict(conf=.10, buoyT=1.7, buoyS=0.0, coolL=.50, coolR=0, turb=.50, turbScale=3.2, turbRate=.35, dissS=.42, drag=.05),
    src=src(source='''let c = vec2f(sin(t * 1.3) * 0.010 + sin(t * 2.7) * 0.006, cos(t * 1.1) * 0.010); let a = length(x.xz - c) / 0.021; let b = length(x.xz - c - vec2f(0.045, 0.02)) / 0.012; let m = max(smoothstep(1.0, 0.4, a), 0.8 * smoothstep(1.0, 0.4, b)) * smoothstep(0.040, 0.018, x.y); var s = s0; s.x = max(s.x, m); s.y = max(s.y, m); return s;''',
            sourceV='''let m = smoothstep(0.08, 0.02, length(x.xz)) * smoothstep(0.045, 0.018, x.y); return mix(v, vec3f(sin(t * 2.1) * 0.05, 0.36, cos(t * 1.7) * 0.05), m * 0.4);'''),
    sigma='s.x * 60.0', alb=.98, g=.55, tint=(.9, .92, .95))

# 7 ── muzzle blast: under-expanded hot jet, side view along +X
sim('muzzle', n=(224, 128, 128), dx=.9 / 224, floor=False, t0=.0006, dur=.0125, curve=.7, prm=dict(conf=.35, buoyT=0.0, coolL=70.0, coolR=60.0, turb=900.0, turbScale=16.0, turbRate=60.0, dissS=30.0, drag=22.0, ign=.18, burn=420.0, heat=2.2, soot=.7, expand=2.0, tmax=1.6, flameLife=.004, dtmax=.0002, cfl=2.2),
    src=src(source='''let y = x - vec3f(-0.40, 0.257, 0.0); let r = length(y.yz) / 0.013; let m = smoothstep(1.0, 0.6, r) * smoothstep(0.03, 0.0, y.x) * step(t, 0.0042); var s = s0; s.z = max(s.z, m * 1.2); s.y = max(s.y, m * 1.5); s.x = max(s.x, m * 0.25); return s;''',
            sourceV='''let y = x - vec3f(-0.40, 0.257, 0.0); let r = length(y.yz) / 0.016; let m = smoothstep(1.0, 0.6, r) * smoothstep(0.03, 0.0, y.x) * step(t, 0.0042); return mix(v, vec3f(150.0, y.y * 3000.0, y.z * 3000.0) + curln(x * 60.0 + t * 900.0) * 9.0, m);''',
            sourceD='let y = x - vec3f(-0.37, 0.257, 0.0); return 900.0 * smoothstep(1.0, 0.0, length(y) / 0.05) * step(t, 0.0042);'),
    sigma='s.x * 7.0', emit='(s.w * 30.0 + s.x * 12.0) * pow(clamp(s.y, 0.0, 1.6), 3.0)', alb=.9, g=.45, tint=(.75, .75, .76), fire=True)
