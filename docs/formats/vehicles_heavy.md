# Heavy vehicles, two-wheelers, boats, aircraft and boards: on-disk formats

Written by `tools/assets/vehicles/heavy/` (*Rebuild* at the end); the tables of this file are generated from the shipped files by `build_docs.py`, so they always match. Containers: GBIN / GMDL / GTEX as in `docs/ARCHITECTURE.md` §4.

| File | Content |
|---|---|
| `public/models/vehicles/<id>.gmdl` | one model with a node tree, 4 LODs |
| `public/models/vehicles/<id>.json` | data sheet: physics, seats, doors, joints, lamps, collision, paints, liveries |
| `public/tex/vehicles/h_<name>.gtex` | texture sets shared by all heavy vehicles |
| `public/tex/vehicles/<id>_<a,b,c>.gtex` | painted skins ("liveries") of one vehicle |

## 1. Space and signs

- Metres, kilograms, seconds, newton metres, **degrees** in the JSON. +Y up, **+Z = forward, +X = the LEFT side** (driver side; kerb side = −X). Origin on the ground, centre between the axles (vehicles without wheels: see §8). Colours are linear RGB.
- Rotations are right-handed about the given axis. Positive rotation about +Y turns the nose to the left (+X). A wheel rolls forward with a positive angle about +X. Every steering part (`steering_wheel`, `fork`, `handlebar`, front wheels) turns **left for positive angles**, except the parts at the stern of a boat (`motor`, `nozzle`: `steerSign: -1`).
- Doors: a leaf hinged at its front edge opens with a negative angle on the left and a positive one on the right side; leaves hinged at their rear edge and the barn doors at the back the other way round. The JSON already has the right signs: one end of `min..max` is 0 = closed, the other one = fully open.

## 2. `<id>.gmdl`

`meta = {kind:'gmdl', models:[one], materials:[…]}`; `models[0] = {name, bounds{min,max}, nodes[], lods[4], meta{area}}`.

- `nodes[] = {name, parent (index, −1 = root), t, r (xyzw), s (always 1,1,1), extras?}`. `body` is node 0; parents come before children. Vertices are stored in the **local frame of their node**. A node that moves sits exactly on its hinge or axis, so posing = `rest rotation × rotation about the local axis`, nothing else.
- Some nodes have a rotated rest frame: `steering_wheel` (+Z = column axis towards the driver), `wiper_*` (+Z = glass normal), `fork`/`handlebar` of bikes (+Y = steering axis). Use `axisLocal` with the node transform or `axis` in vehicle space; both are in the JSON.
- `extras.hidden: true` = do not draw in the normal state (`rotor_blur`, `rotor_tail_blur`, §8). `extras.r/w/steer/drive/twin/follow` repeat what the JSON says.
- LODs: `lods[0..3].prims[] = {node, mat, firstIndex, indexCount, baseVertex, vertexCount}`; indices are relative to `baseVertex`. `maxDist` (metres, camera distance) is set on LOD 0–2, LOD 3 has none (= to infinity). LOD 3 is a closed low shell of ≤ 800 triangles with its own vertices (the light bars of `ambulance` and `police_van` keep their `em_*` boxes there, so flashing works at any distance); LOD 0–2 share vertices. Never more than 64 nodes.

| Stream | Type | Meaning |
|---|---|---|
| `pos` | f32×3 | node space |
| `nrm` | i8×4 | best-fit normal: **length 0.86–1, normalise in the shader** |
| `nrm16` | i16×4 snorm | the same normal with 16 bits; prefer it, large glossy panels show i8 steps |
| `uv` | f32×2 | one set, origin top left. Tiled for the shared sets, 0–1 for `paint` with a skin, `screen`, `plate` |
| `col` | u8×4 | `rgb` = baked ambient occlusion (closed doors, standing on the ground); `a` = cleanliness, 255 clean … 0 fully grimy (road spray low down, ledges, crevices). Suggested use: `albedo = mix(albedo, dust, (1−a)·dirt)` |
| `idx` | u32 | |
| `flap` | u8×4 | **only `paraglider_tandem`**, see §8 |

## 3. Materials

`meta.materials[] = {name, asset, set|null, baseColor[4], roughness, metalness, normalScale, alphaMode, alphaCutoff, doubleSided, emissive[3], clearcoat, transmission, shading}`. With a `set`, `baseColor`, `roughness` and `metalness` **multiply** the texture. Names mean the same in every file:

- **`paint`** clear-coated body colour, recoloured at run time. If it has a `set`, read §4. `paint2` = second lacquer colour, fixed (not recoloured).
- `glass`, `glass_tint`, `glass_frost`, `lens_clear`, `lens_red`, `lens_amber`, `lens_blue`, `lens_green` : `alphaMode 'blend'`, `shading 'glass'`; the panes are closed 4–5 mm bodies, the black ceramic border is separate opaque geometry (`plastic_gloss`).
- **`em_*`** lamps: `em_head em_tail em_brake em_ind em_rev em_taxi em_blue em_red em_green em_lamp`. `emissive` is the colour **when lit** (0–1). Multiply by 0 when the lamp is off and by the wanted luminance when it is on; `baseColor` is the look of the unlit element.
- `screen` : emissive texture (`h_screen`), always on when the vehicle is awake; `emissive` is the white level (1.6).
- `plate` : licence plate 0–1 UV, set `h_plate`. The band "PERÚ" is in the top 23 % (v < 0.23); the free field for the number is u 0.05…0.95, v 0.27…0.95 of a 0.30 × 0.15 m plate (bikes 0.20 × 0.10). Write `ABC-123` there. Both plates of a vehicle are separate meshes with the same UV.
- `tyre` : set `h_tyre_<van,truck,moto,knob,bike>`; u runs once or several times round the wheel, v 0…1 = inner bead → tread (0.25…0.75) → outer bead.
- `chrome alu steel galva rim_silver rim_white rim_black disc heat rust rust_pipe` metals; `plastic_black plastic_grey plastic_light plastic_white plastic_red plastic_yellow plastic_blue plastic_gloss rubber` ; `leather fabric fabric_bus carpet floor webbing canvas harness_red harness_orange` ; `checker wood carton foam_orange eva rope net` ; `mirror` (metal 1, roughness .02) ; `under` (underbody) ; `blade`, `rotor_blur`, `rotor_blur_tip`, `optic` (aircraft). Not listed = plain PBR, use the factors.
- `shading` ∈ `default carpaint glass emissive cloth`.
- Everything is single-sided except where `doubleSided` says otherwise: draw with back-face culling. Cabins are closed for that (linings, inner seal faces, cowl shelf, seat backs), so the cockpit view does not look through the body.

Shared sets: `h_plastic h_rubber h_leather h_fabric h_fabric_bus h_carpet h_floor h_checker h_under h_rust h_wood h_alu h_disc h_webbing h_tyre_* h_plate h_screen` (albedo BC7 sRGB, normal BC5 OpenGL, orm BC7: r occlusion, g roughness, b metalness, a height).

`h_screen` is an atlas of 1024 px (u0 v0 u1 v1): car cluster 0 0 .5 .25 · second cluster .5 0 1 .25 · radio 0 .25 .25 .375 · map .25 .25 .5 .5 · route signs .5 .25 1 .3125 / .5 .3125 1 .375 / .5 .375 1 .4375 / .5 .4375 1 .5 · motorcycle LCD 0 .375 .25 .5 · speedometer 0 .5 .25 .75 · rev counter .25 .5 .5 .75 · flight display .5 .5 .75 .75 · engine display .75 .5 1 .75 · patient monitor 0 .75 .25 1 · police console .25 .75 .5 1 · marine gauge .5 .75 .75 1 · e-scooter .75 .75 1 1.

## 4. Painted skins

When `paint` has a `set`, that GTEX is a per-vehicle atlas (`meta.paintMask: true`, always square). It holds lettering, stripes, dust, stone chips and rust over a colour that you choose:

```
base      = mix(paintColour, tex.rgb, tex.a)      // tex.a = coverage of decal or dirt, 0 = bare lacquer
roughness = orm.g   metalness = orm.b   ao = orm.r      // absolute values, factors are 1
clearcoat = clearcoat * (1 - smoothstep(0.45, 0.85, orm.g))
```

`<id>.json.liveries[] = {name, set, weight, role?}` lists the alternatives; the GMDL points to variant `a`. Draw one by weight and swap the texture set, UVs are the same. Every skin works with every entry of `paints[]`. `role` (only `police_van_b`: `serenazgo`) = the vehicle belongs to another service than the default one. Colours that belong to a livery (police green, news blue) are in the texture, not in `paints`. Ordinary traffic may use any combination.

## 5. `<id>.json`

One object, all keys present unless marked *opt*.

| Key | Meaning |
|---|---|
| `id make model name class role` | `class` ∈ van minibus bus truck police moto scooter bicycle jetski boat atv heli glider surfboard; `role` is finer (combi, custer, carguero, basura, ambulance, tamalero, lifeguard, news …) |
| `mass` | kg, empty without people |
| `dims [w,h,l]`, `bounds{min,max}` | body without mirrors; bounds with everything |
| `wheelbase track wheelRadius wheelWidth` | front values where axles differ |
| `cg` | centre of mass, vehicle space, unladen |
| `engine {torque [[rpm,Nm]…], idle, redline, type, inertia, powerKw}`, `gears[]`, `reverse`, `final` | *opt* (missing for things without an engine and for aircraft) |
| `topSpeed accel accel50 brakeDist` | m/s; 0–100 km/h s; 0–50 km/h s; 100–0 km/h m. From a longitudinal simulation of these very numbers with one person on board. `null` = never reached |
| `drive` | fwd rwd awd · jet prop rotor none |
| `brakeTorque` | Nm, sum of all wheels · `steerMax` degrees at the inner front wheel / fork |
| `suspension {travel, freq, damping}` | m total, Hz, ratio |
| `tyre {grip, wet, sand}` | friction coefficients · `drag`, `frontalArea` (cd, m²) |
| `wheels[] {node, pos, r, w, steer, drive, brake, twin?}` | hub centre at rest. `twin` = name of the outer wheel this inner twin tyre belongs to: same speed, same suspension travel; one contact patch for the pair is enough |
| `seats[] {pos, yaw, door, role}` | `pos` = hip point (H-point) of the seated person; `yaw` degrees, 0 = facing forward, 90 = facing left; `door` = node to use, `""` = none; role driver front rear bench pillion stand. Seat 0 is the driver |
| `doors[]`, `joints[]` | see §6 |
| `lights[] {type, node, pos, dir, color}` | type head fog tail brake ind reverse cabin marker work beacon sign search. One entry per lamp, taken from the real emitters; lamps that sit in one node on both sides appear twice |
| `exhaust[]` | outlets, vehicle space |
| `hulls[]` | convex point lists, vehicle space, ≤ 26 points each, wheels not included |
| `crumple[] {name, min, max, depth, k}` | boxes that may be pushed in by `depth` m; `k` = relative stiffness |
| `paints[] {name, rgb, weight}` | lacquer colours, linear |
| `liveries[]` | *opt*, §4 |
| `sound {type, cyl, …}` | type petrol_van diesel_van diesel_mid diesel_big diesel_bus moto_single moto_twin electric bicycle jetski outboard heli_turbine wind board; flags `rattle airbrake siren compactor cc horn` |
| `spawnWeight` | relative frequency in traffic; 0 = placed by scripts only |
| `tank` litres, `price` soles | |

Extra keys of single vehicles are described in §8.

## 6. Doors and joints

`{node, type, pivot, axis, axisLocal, min, max, …}`; `pivot` and `axis` in vehicle space with everything closed, `axisLocal` in the rest frame of the node. Angles in degrees, travel in metres.

```
hinge, steer, spin, yaw, pitch   node.quat = rest.quat * quat(axisLocal, angle)
slide, pull                      node.pos  = rest.pos + axis * travel + pop * min(1, 5 * travel / max)
```

- `pop` (sliding side doors): the door first moves out by `pop`, then backwards.
- `follow` = node whose movement it copies: suspension arms (`arm_*` aim at the hub of their wheel), `nozzle` follows the handlebar with `ratio`.
- `spin` with `min = max = 0` turns endlessly; `ratio` (crank) = turns of the rear wheel per turn of the crank; `counter: 'crank'` (pedals) = turn back by the angle of the crank so that the pedal stays level.
- Wipers rest at 0 and sweep to `min` (negative); their axis is fitted so that the blade follows the curved glass (within 1–5 cm).
- Two-leaf bus doors: `door_fr` + `door_fr_2`, `door_rr` + `door_rr_2` move together.
- `kickstand`: 0 = folded, `max` = down. Lean the parked bike by `kickLean` degrees to the left.
- `swingarm`: small angles only, the rear wheel is its child; compress = positive.
- `sway` and `swing` (`trimoto`: roof fringes, mirror charm, garland): nobody poses them, they hang. `length` = pendulum in metres, `wind` = how far the headwind lifts them, `min … max` = stops in degrees. `sway` turns about `axis` only, `swing` both ways (a thread).

| Vehicle | Node | Type | Pivot | Axis | min … max | More |
|---|---|---|---|---|---|---|
| trimoto | `fringe_lf` | sway | (0.611, 1.628, 0.428) | (-0.004, -0.01, -1) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_lm` | sway | (0.609, 1.628, -0.244) | (-0, -0.021, -1) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_lr` | sway | (0.611, 1.608, -0.919) | (-0.001, -0.205, -0.979) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_rr` | sway | (-0.611, 1.609, -0.928) | (0.004, 0.193, 0.981) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_rm` | sway | (-0.609, 1.628, -0.262) | (0.001, -0.021, 1) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_rf` | sway | (-0.611, 1.627, 0.419) | (0.001, -0.009, 1) | -65 … 65 | length 0.055, wind 0.09 |
|  | `fringe_b` | sway | (-0, 1.568, -1.23) | (-1, -0.007, 0.002) | -65 … 65 | length 0.055, wind 0.09 |
|  | `garland` | sway | (0, 1.678, 0.728) | (1, 0, 0) | -30 … 40 | length 0.05, wind 0.015 |
|  | `charm` | swing | (0.3, 1.68, 0.715) | (1, 0, 0) | -26 … 48 | length 0.15, wind 0.012 |
|  | `fork` | steer | (0, 0.8, 0.69) | (0, 0.895, -0.446) | -38 … 38 |  |
|  | `arm_rl` | hinge | (0.632, 0.385, -0.5) | (1, 0, 0) | -14 … 14 | follow [wheel_rl] |
|  | `arm_rr` | hinge | (-0.632, 0.385, -0.5) | (1, 0, 0) | -14 … 14 | follow [wheel_rr] |
|  | `axle_r` | axle | (0, 0.304, -1) | (0, 0, 1) | -12 … 12 | follow [wheel_rl, wheel_rr] |
|  | `chain_drive` | hinge | (0, 0.322, 0.275) | (1, 0, 0) | -9 … 9 | follow [wheel_rl, wheel_rr] |
|  | `shock_l` | spring | (0.655, 0.735, -0.85) | (0.031, -0.979, -0.202) | -0.1 … 0.1 | follow [wheel_rl], length 0.42 |
|  | `shock_r` | spring | (-0.655, 0.735, -0.85) | (-0.031, -0.979, -0.202) | -0.1 … 0.1 | follow [wheel_rr], length 0.42 |
| van_rutero | `door_fl` | hinge | (0.872, 1, 1.93) | (0, 1, 0) | -68 … 0 |  |
|  | `door_fr` | hinge | (-0.872, 1, 1.93) | (0, 1, 0) | 0 … 68 |  |
|  | `door_rr` | slide | (-0.93, 1.1, 0.2) | (0, 0, -1) | 0 … 1.1 | pop [-0.075, 0, 0] |
|  | `tailgate` | hinge | (0.033, 1.61, -2.465) | (1, 0, 0) | 0 … 88 |  |
|  | `bonnet` | hinge | (0, 1.15, 2.13) | (1, 0, 0) | -55 … 0 |  |
|  | `wiper_l` | hinge | (0.42, 1.178, 2.098) | (0.109, 0.585, 0.803) | -78 … 0 |  |
|  | `wiper_r` | hinge | (-0.3, 1.178, 2.113) | (-0.06, 0.507, 0.86) | -78 … 0 |  |
|  | `steering_wheel` | spin | (0.42, 1.135, 1.335) | (0, 0.821, -0.571) | -520 … 520 |  |
| bus_costanero | `door_fr` | hinge | (-1.102, 1.2, 5.36) | (0, 1, 0) | 0 … 95 |  |
|  | `door_fr_2` | hinge | (-1.271, 1.2, 4.24) | (0, 1, 0) | -95 … 0 |  |
|  | `door_rr` | hinge | (-1.275, 1.2, 0.66) | (0, 1, 0) | 0 … 95 |  |
|  | `door_rr_2` | hinge | (-1.275, 1.2, -0.66) | (0, 1, 0) | -95 … 0 |  |
|  | `tailgate` | hinge | (0, 1.6, -6.29) | (1, 0, 0) | 0 … 80 |  |
|  | `wiper_l` | hinge | (0.8, 1.142, 5.538) | (0.334, -0.05, 0.941) | -76 … 0 |  |
|  | `wiper_r` | hinge | (-0.12, 1.142, 5.647) | (0.034, -0.034, 0.999) | -76 … 0 |  |
|  | `steering_wheel` | spin | (0.62, 1.115, 4.545) | (0, 0.902, -0.431) | -750 … 750 |  |
| minibus | `door_fl` | hinge | (0.948, 1.1, 2.7) | (0, 1, 0) | -68 … 0 |  |
|  | `door_fr` | hinge | (-1.037, 1.2, 1.24) | (0, 1, 0) | 0 … 92 |  |
|  | `bonnet` | hinge | (0, 1.345, 2.96) | (1, 0, 0) | -75 … 0 |  |
|  | `wiper_l` | hinge | (0.46, 1.352, 2.931) | (0.137, 0.223, 0.965) | -82 … 0 |  |
|  | `wiper_r` | hinge | (-0.34, 1.352, 2.947) | (-0.036, 0.027, 0.999) | -82 … 0 |  |
|  | `steering_wheel` | spin | (0.5, 1.395, 2.295) | (0, 0.821, -0.571) | -650 … 650 |  |
| truck_carguero | `door_fl` | hinge | (0.923, 1.1, 2.901) | (0, 1, 0) | -70 … 0 |  |
|  | `door_fr` | hinge | (-0.923, 1.1, 2.901) | (0, 1, 0) | 0 … 70 |  |
|  | `door_rl` | hinge | (1.055, 2.032, -3.836) | (0, 1, 0) | -255 … 0 |  |
|  | `door_rr` | hinge | (-1.055, 2.032, -3.836) | (0, 1, 0) | 0 … 255 |  |
|  | `wiper_l` | hinge | (0.55, 1.445, 3.114) | (0.15, 0.323, 0.934) | -80 … 0 |  |
|  | `wiper_r` | hinge | (-0.18, 1.445, 3.152) | (-0.016, 0.268, 0.963) | -80 … 0 |  |
|  | `steering_wheel` | spin | (0.5, 1.455, 2.455) | (0, 0.821, -0.571) | -720 … 720 |  |
| garbage_truck | `door_fl` | hinge | (1.145, 1.4, 3.248) | (0, 1, 0) | -70 … 0 |  |
|  | `door_fr` | hinge | (-1.145, 1.4, 3.248) | (0, 1, 0) | 0 … 70 |  |
|  | `tailgate` | hinge | (0, 3.2, -2.74) | (1, 0, 0) | 0 … 75 |  |
|  | `wiper_l` | hinge | (0.72, 1.745, 3.466) | (0.14, 0.26, 0.956) | -80 … 0 |  |
|  | `wiper_r` | hinge | (-0.18, 1.745, 3.512) | (-0.004, 0.231, 0.973) | -80 … 0 |  |
|  | `steering_wheel` | spin | (0.62, 1.755, 2.735) | (0, 0.821, -0.571) | -720 … 720 |  |
| ambulance | `door_fl` | hinge | (0.955, 1, 2.15) | (0, 1, 0) | -68 … 0 |  |
|  | `door_fr` | hinge | (-0.955, 1, 2.15) | (0, 1, 0) | 0 … 68 |  |
|  | `door_rr` | slide | (-1.003, 1, 0.8) | (0, 0, -1) | 0 … 1.15 | pop [-0.08, 0, 0] |
|  | `boot_l` | hinge | (0.885, 1.3, -2.948) | (0, 1, 0) | -170 … 0 |  |
|  | `boot_r` | hinge | (-0.885, 1.3, -2.948) | (0, 1, 0) | 0 … 170 |  |
|  | `bonnet` | hinge | (0, 1.3, 2.33) | (1, 0, 0) | -55 … 0 |  |
|  | `wiper_l` | hinge | (0.46, 1.322, 2.285) | (0.105, 0.596, 0.796) | -80 … 0 |  |
|  | `wiper_r` | hinge | (-0.3, 1.322, 2.304) | (-0.046, 0.517, 0.854) | -80 … 0 |  |
|  | `steering_wheel` | spin | (0.46, 1.175, 1.705) | (0, 0.821, -0.571) | -540 … 540 |  |
|  | `stretcher` | slide | (-0.22, 0.66, -1.41) | (0, 0, -1) | 0 … 2.1 |  |
| delivery_van | `door_fl` | hinge | (0.955, 1, 1.95) | (0, 1, 0) | -68 … 0 |  |
|  | `door_fr` | hinge | (-0.955, 1, 1.95) | (0, 1, 0) | 0 … 68 |  |
|  | `door_rr` | slide | (-1.003, 1, 0.6) | (0, 0, -1) | 0 … 1.15 | pop [-0.08, 0, 0] |
|  | `boot_l` | hinge | (0.885, 1.3, -2.608) | (0, 1, 0) | -170 … 0 |  |
|  | `boot_r` | hinge | (-0.885, 1.3, -2.608) | (0, 1, 0) | 0 … 170 |  |
|  | `bonnet` | hinge | (0, 1.3, 2.13) | (1, 0, 0) | -55 … 0 |  |
|  | `wiper_l` | hinge | (0.46, 1.322, 2.085) | (0.098, 0.616, 0.782) | -80 … 0 |  |
|  | `wiper_r` | hinge | (-0.3, 1.322, 2.103) | (-0.043, 0.528, 0.848) | -80 … 0 |  |
|  | `steering_wheel` | spin | (0.46, 1.175, 1.505) | (0, 0.821, -0.571) | -540 … 540 |  |
| police_van | `door_fl` | hinge | (0.955, 1, 2.15) | (0, 1, 0) | -68 … 0 |  |
|  | `door_fr` | hinge | (-0.955, 1, 2.15) | (0, 1, 0) | 0 … 68 |  |
|  | `door_rr` | slide | (-1.003, 1, 0.8) | (0, 0, -1) | 0 … 1.15 | pop [-0.08, 0, 0] |
|  | `boot_l` | hinge | (0.885, 1.3, -2.908) | (0, 1, 0) | -170 … 0 |  |
|  | `boot_r` | hinge | (-0.885, 1.3, -2.908) | (0, 1, 0) | 0 … 170 |  |
|  | `bonnet` | hinge | (0, 1.3, 2.33) | (1, 0, 0) | -55 … 0 |  |
|  | `wiper_l` | hinge | (0.46, 1.322, 2.285) | (0.105, 0.596, 0.796) | -80 … 0 |  |
|  | `wiper_r` | hinge | (-0.3, 1.322, 2.304) | (-0.046, 0.517, 0.854) | -80 … 0 |  |
|  | `steering_wheel` | spin | (0.46, 1.175, 1.705) | (0, 0.821, -0.571) | -540 … 540 |  |
| moto_125 | `fork` | steer | (0, 0.8, 0.335) | (0, 0.895, -0.446) | -42 … 42 |  |
|  | `swingarm` | hinge | (0, 0.336, -0.205) | (1, 0, 0) | -9 … 9 |  |
|  | `kickstand` | hinge | (0.098, 0.232, -0.045) | (-0.908, -0.412, -0.078) | 0 … 80.3 |  |
| moto_125_delivery | `fork` | steer | (0, 0.8, 0.335) | (0, 0.895, -0.446) | -42 … 42 |  |
|  | `swingarm` | hinge | (0, 0.336, -0.205) | (1, 0, 0) | -9 … 9 |  |
|  | `kickstand` | hinge | (0.098, 0.232, -0.045) | (-0.908, -0.412, -0.078) | 0 … 80.3 |  |
| moto_400 | `fork` | steer | (0, 0.845, 0.42) | (0, 0.913, -0.407) | -38 … 38 |  |
|  | `swingarm` | hinge | (0, 0.405, -0.235) | (1, 0, 0) | -8 … 8 |  |
|  | `kickstand` | hinge | (0.118, 0.3, -0.15) | (-0.904, -0.424, -0.064) | 0 … 90.5 |  |
| scooter_e | `fork` | steer | (0, 0.3, 0.366) | (0, 0.974, -0.225) | -60 … 60 |  |
|  | `kickstand` | hinge | (0.06, 0.108, 0.02) | (-0.834, -0.551, -0.033) | 0 … 85.9 |  |
| bicycle | `fork` | steer | (0, 0.79, 0.335) | (0, 0.937, -0.35) | -65 … 65 |  |
|  | `kickstand` | hinge | (0.034, 0.262, -0.105) | (-0.908, -0.417, -0.049) | 0 … 75.6 |  |
|  | `crank` | spin | (0, 0.29, -0.075) | (1, 0, 0) | 0 … 360 | ratio 2.2 |
|  | `pedal_l` | spin | (0.131, 0.232, 0.085) | (1, 0, 0) | 0 … 360 | counter crank |
|  | `pedal_r` | spin | (-0.131, 0.348, -0.235) | (1, 0, 0) | 0 … 360 | counter crank |
| bicycle_cargo | `fork` | steer | (0, 0.52, 0.02) | (0, 1, 0) | -48 … 48 |  |
|  | `crank` | spin | (0, 0.3, -0.445) | (1, 0, 0) | 0 … 360 | ratio 2.0 |
|  | `pedal_l` | spin | (0.131, 0.242, -0.285) | (1, 0, 0) | 0 … 360 | counter crank |
|  | `pedal_r` | spin | (-0.131, 0.358, -0.605) | (1, 0, 0) | 0 … 360 | counter crank |
| jetski | `handlebar` | steer | (0, 0.96, 0.3) | (0, 0.86, -0.51) | -24 … 24 |  |
|  | `nozzle` | hinge | (0, 0.205, -1.64) | (0, 1, 0) | -20 … 20 | follow handlebar, ratio -0.83, steerSign -1 |
|  | `reverse_bucket` | hinge | (0, 0.215, -1.6) | (1, 0, 0) | 0 … 55 |  |
|  | `step` | hinge | (0, 0.3, -1.56) | (1, 0, 0) | -150 … 0 |  |
| rowboat_motor | `motor` | steer | (0, 0.64, -2.315) | (0, 1, 0) | -38 … 38 | steerSign -1, tilt {axis: [1, 0, 0], min: 0, max: 62} |
|  | `prop` | spin | (0, -0.085, -2.6) | (0, 0, 1) | 0 … 0 |  |
| lifeguard_atv | `handlebar` | steer | (0, 0.9, 0.335) | (0, 0.908, -0.419) | -36 … 36 |  |
|  | `arm_fl` | hinge | (0.15, 0.33, 0.64) | (0, 0, 1) | -22 … 22 | follow wheel_fl |
|  | `arm_fr` | hinge | (-0.15, 0.33, 0.64) | (0, 0, 1) | -22 … 22 | follow wheel_fr |
|  | `arm_rl` | hinge | (0.15, 0.33, -0.64) | (0, 0, 1) | -22 … 22 | follow wheel_rl |
|  | `arm_rr` | hinge | (-0.15, 0.33, -0.64) | (0, 0, 1) | -22 … 22 | follow wheel_rr |
| news_heli | `door_fl` | hinge | (0.735, 1.2, 1.225) | (0, 1, 0) | -75 … 0 |  |
|  | `door_fr` | hinge | (-0.735, 1.2, 1.225) | (0, 1, 0) | 0 … 75 |  |
|  | `door_rl` | hinge | (0.78, 1.2, 0.19) | (0, 1, 0) | -75 … 0 |  |
|  | `door_rr` | hinge | (-0.78, 1.2, 0.19) | (0, 1, 0) | 0 … 75 |  |
|  | `rotor` | spin | (0, 3.02, -0.1) | (0, 1, 0) | 0 … 0 | rpm 415, dir -1 |
|  | `rotor_tail` | spin | (0.3, 2.08, -6.3) | (1, 0, 0) | 0 … 0 | rpm 2350 |
|  | `rotor_blur` | spin | (0, 3.02, -0.1) | (0, 1, 0) | 0 … 0 | showAbove 0.35 |
|  | `rotor_tail_blur` | spin | (0.3, 2.08, -6.3) | (1, 0, 0) | 0 … 0 | showAbove 0.35 |
|  | `gimbal` | yaw | (0, 0.543, 1.42) | (0, 1, 0) | -180 … 180 |  |
|  | `gimbal_ball` | pitch | (0, 0.33, 1.42) | (1, 0, 0) | -20 … 95 |  |
| police_heli | `door_fl` | hinge | (0.735, 1.2, 1.225) | (0, 1, 0) | -75 … 0 |  |
|  | `door_fr` | hinge | (-0.735, 1.2, 1.225) | (0, 1, 0) | 0 … 75 |  |
|  | `door_rl` | hinge | (0.78, 1.2, 0.19) | (0, 1, 0) | -75 … 0 |  |
|  | `door_rr` | hinge | (-0.78, 1.2, 0.19) | (0, 1, 0) | 0 … 75 |  |
|  | `rotor` | spin | (0, 3.02, -0.1) | (0, 1, 0) | 0 … 0 | rpm 415, dir -1 |
|  | `rotor_tail` | spin | (0.3, 2.08, -6.3) | (1, 0, 0) | 0 … 0 | rpm 2350 |
|  | `rotor_blur` | spin | (0, 3.02, -0.1) | (0, 1, 0) | 0 … 0 | showAbove 0.35 |
|  | `rotor_tail_blur` | spin | (0.3, 2.08, -6.3) | (1, 0, 0) | 0 … 0 | showAbove 0.35 |
|  | `gimbal` | yaw | (-0.42, 0.522, 1.08) | (0, 1, 0) | -180 … 180 |  |
|  | `gimbal_ball` | pitch | (-0.42, 0.35, 1.08) | (1, 0, 0) | -20 … 95 |  |
|  | `searchlight` | yaw | (0.48, 0.48, 1.06) | (0, 1, 0) | -110 … 110 |  |
|  | `searchlight_lamp` | pitch | (0.48, 0.33, 1.06) | (1, 0, 0) | -10 … 80 |  |
| paraglider_tandem | `wing` | free | (0, 1.08, 0) | (1, 0, 0) | -60 … 60 |  |
|  | `brake_l` | pull | (0.3, 1.38, -0.06) | (0, -1, 0) | 0 … 0.62 |  |
|  | `brake_r` | pull | (-0.3, 1.38, -0.06) | (0, -1, 0) | 0 … 0.62 |  |

## 7. Overview

| id | name | class / role | size w × h × l | mass | wheelbase, r | top km/h | triangles LOD 0–3 | switch at m | MB |
|---|---|---|---|---|---|---|---|---|---|
| `van_rutero` | Andamio Rutero | van / combi | 1.95 × 2.57 × 5.13 | 1980 | 2.95, 0.327 | 150 | 84555 / 38728 / 7768 / 647 | 14 / 40 / 110 | 4.4 |
| `bus_costanero` | Andamio Costanero | bus / bus | 2.57 × 3.30 × 12.00 | 11200 | 5.95, 0.478 | 109 | 111589 / 58215 / 12699 / 606 | 18 / 55 / 150 | 5.9 |
| `minibus` | Andamio Ribereño | minibus / custer | 2.12 × 3.13 × 7.05 | 4900 | 3.936, 0.385 | 114 | 99621 / 49190 / 11003 / 606 | 14 / 40 / 110 | 5.2 |
| `truck_carguero` | Andamio Carguero 75 | truck / carguero | 2.23 × 3.15 × 7.14 | 4700 | 4.2, 0.385 | 115 | 87268 / 40343 / 10002 / 513 | 16 / 50 / 140 | 4.6 |
| `garbage_truck` | Andamio Carguero 170 compactador | truck / basura | 2.70 × 3.29 × 8.18 | 13800 | 4.4, 0.51 | 105 | 109662 / 49247 / 13711 / 540 | 16 / 50 / 140 | 5.7 |
| `ambulance` | Andamio Expreso XL | van / ambulance | 2.07 × 2.75 × 5.85 | 2980 | 3.66, 0.355 | 152 | 94412 / 39906 / 9697 / 643 | 14 / 40 / 110 | 4.8 |
| `delivery_van` | Andamio Expreso | van / delivery_van | 2.07 × 2.39 × 5.31 | 2250 | 3.26, 0.355 | 162 | 78941 / 34942 / 7974 / 606 | 14 / 40 / 110 | 4.1 |
| `police_van` | Andamio Expreso | police / police_van | 2.07 × 3.29 × 5.91 | 2750 | 3.66, 0.355 | 153 | 93624 / 41433 / 9185 / 644 | 14 / 40 / 110 | 4.8 |
| `moto_125` | Avispa 125 Reparto | moto / moto | 0.77 × 1.06 × 1.92 | 122 | 1.285, 0.304 | 100 | 37969 / 14496 / 5002 / 304 | 10 / 28 / 80 | 2.1 |
| `moto_125_delivery` | Avispa 125 Reparto con caja | moto / moto | 0.77 × 1.33 × 1.97 | 131 | 1.285, 0.304 | 100 | 39492 / 15062 / 5151 / 316 | 10 / 28 / 80 | 2.2 |
| `moto_400` | Avispa 400 Brava | moto / moto | 0.85 × 1.13 × 2.02 | 178 | 1.41, 0.309 | 165 | 43734 / 17297 / 6444 / 304 | 10 / 28 / 80 | 2.4 |
| `scooter_e` | Zancudo Z1 | scooter / scooter_e | 0.50 × 1.13 × 1.11 | 22 | 0.87, 0.112 | 25 | 11659 / 4203 / 1392 / 176 | 8 / 20 / 60 | 0.6 |
| `bicycle` | Avispa Paseo 26 | bicycle / bicycle | 0.61 × 1.05 × 1.75 | 16 | 1.06, 0.334 | 31 | 22877 / 8614 / 3885 / 364 | 8 / 22 / 65 | 1.3 |
| `bicycle_cargo` | Triciclo tamalero | bicycle / tamalero | 1.97 × 2.23 × 2.94 | 78 | 1.44, 0.334 | 18 | 43602 / 14523 / 4438 / 388 | 10 / 28 / 80 | 2.1 |
| `jetski` | Pelícano Marea GT | jetski / watercraft | 1.23 × 1.10 × 3.40 | 362 | 0, 0 | 99 | 29741 / 8061 / 2157 / 244 | 14 / 38 / 105 | 1.3 |
| `rowboat_motor` | Astillero Chorrillos Chalana 460 | boat / watercraft | 1.89 × 1.12 × 5.16 | 240 | 0, 0 | 30 | 46339 / 21405 / 4023 / 226 | 16 / 45 / 130 | 2.3 |
| `lifeguard_atv` | Avispa Arenal 500 | atv / lifeguard | 1.33 × 1.46 × 2.14 | 345 | 1.28, 0.3 | 86 | 65889 / 31083 / 8864 / 410 | 12 / 34 / 95 | 3.5 |
| `news_heli` | Vencejo V5 | heli / news | 10.20 × 3.16 × 12.15 | 1420 | 0, 0 | 238 | 64126 / 26223 / 6754 / 609 | 28 / 80 / 240 | 3.3 |
| `police_heli` | Vencejo V5 | heli / police | 10.20 × 3.16 × 12.15 | 1420 | 0, 0 | 238 | 64249 / 26607 / 6733 / 609 | 28 / 80 / 240 | 3.3 |
| `paraglider_tandem` | Alas Garúa Tándem 41 | glider / aircraft | 11.15 × 9.19 × 3.31 | 21 | 0, 0 | 52 | 33151 / 11035 / 2736 / 360 | 30 / 90 / 300 | 1.5 |
| `surfboard_short` | Zarza Corta 6'0" | surfboard / watercraft | 0.48 × 0.21 × 1.83 | 2.7 | 0, 0 | 43 | 5966 / 1292 / 340 / 210 | 8 / 22 / 65 | 0.3 |
| `surfboard_fish` | Punta Roca Pez 5'8" | surfboard / watercraft | 0.53 × 0.23 × 1.73 | 3.0 | 0, 0 | 43 | 5525 / 1203 / 194 / 208 | 8 / 22 / 65 | 0.2 |
| `surfboard_long` | Olas de Garúa Larga 9'1" | surfboard / watercraft | 0.57 × 0.35 × 2.77 | 6.4 | 0, 0 | 43 | 4142 / 1070 / 150 / 194 | 8 / 22 / 65 | 0.2 |
| `trimoto` | Mototaxi Avispa 150 | trimoto / trimoto | 1.40 × 1.90 × 2.74 | 298 | 2, 0.304 | 71 | 80721 / 27502 / 10469 / 799 | 12 / 34 / 95 | 4.2 |

Skins (set names without `tex/vehicles/` and `.gtex`, weight in brackets):

- `trimoto`: `trimoto_a` tal_vez (40), `trimoto_b` rey_baches (35), `trimoto_c` vuela_bajito (25)
- `van_rutero`: `van_rutero_a` 27A (40), `van_rutero_b` 88 (32), `van_rutero_c` 14 (28)
- `bus_costanero`: `bus_costanero_a` 306_turquesa (50), `bus_costanero_b` 306_rojo (30), `bus_costanero_c` 306_verde (20)
- `minibus`: `minibus_a` 64 (55), `minibus_b` 209 (45)
- `truck_carguero`: `truck_carguero_a` super_chasqui (40), `truck_carguero_b` chicha_fizz (30), `truck_carguero_c` mudanzas (30)
- `garbage_truck`: `garbage_truck_a` limpieza_verde (60), `garbage_truck_b` limpieza_turquesa (40)
- `ambulance`: `ambulance_a` municipal (70), `ambulance_b` clinica (30)
- `delivery_van`: `delivery_van_a` vuela_vuela (65), `delivery_van_b` las_tres_marias (35)
- `police_van`: `police_van_a` policia (70), `police_van_b` serenazgo (30)
- `moto_125`: `moto_125_a` roja_blanca (70), `moto_125_b` dorada (30)
- `moto_125_delivery`: `moto_125_delivery_a` vuela_vuela (45), `moto_125_delivery_b` super_chasqui (35), `moto_125_delivery_c` la_fonda (20)
- `moto_400`: `moto_400_a` crema_cobre (60), `moto_400_b` negra_naranja (40)
- `scooter_e`: `scooter_e_a` lima (70), `scooter_e_b` negro (30)
- `bicycle`: `bicycle_a` crema (70), `bicycle_b` negra (30)
- `bicycle_cargo`: `bicycle_cargo_a` amarillo (65), `bicycle_cargo_b` turquesa (35)
- `jetski`: `jetski_a` blanca (60), `jetski_b` negra (40)
- `rowboat_motor`: `rowboat_motor_a` la_chismosa (55), `rowboat_motor_b` don_lucho (45)
- `lifeguard_atv`: `lifeguard_atv_a` salvavidas (100)
- `news_heli`: `news_heli_a` neblina_tv (100)
- `police_heli`: `police_heli_a` policia (100)
- `paraglider_tandem`: `paraglider_tandem_a` sol (40), `paraglider_tandem_b` fuego (35), `paraglider_tandem_c` noche (25)
- `surfboard_short`: `surfboard_short_a` arte_a (45), `surfboard_short_b` arte_b (30), `surfboard_short_c` arte_c (25)
- `surfboard_fish`: `surfboard_fish_a` arte_a (45), `surfboard_fish_b` arte_b (30), `surfboard_fish_c` arte_c (25)
- `surfboard_long`: `surfboard_long_a` arte_a (45), `surfboard_long_b` arte_b (30), `surfboard_long_c` arte_c (25)

## 8. Notes per kind

**Vans, trucks, minibus, bus.** `light_brake`, `light_reverse` hold the lamps of both sides. `light_cabin` = interior lamps. The windscreen, side and rear panes are nodes of their own (`glass_*`, children of their door) and can be hidden when broken; the seals and black borders stay. `interior` = dashboard, floor, linings, belts. Front wings are nodes of their own (`fender_fl`, `fender_fr`) on the combi and the three `Expreso` vans; trucks, minibus and bus have no separate wings. `seat_*` nodes sit on the floor under the seat. Combi: `cobrador {door, pos, yaw}` = where the fare collector stands in the open sliding door (feet). Bus and minibus: `standing[]` feet positions, `entry[]`/`steps[]` tread points, `capacity`; bus `kneel` = metres the kerb side may sink at a stop. `cargo {min,max}` = free inner box of the load space (vehicle space). `garbage_truck`: `tailgate` is the whole rear loader and lifts for emptying; `crew[]` = footboards, `hopper.pos` = where bags go. `ambulance`: `stretcher` slides out through the open rear doors (`boot_l`, `boot_r`). `police_van`, `ambulance`: `lightbar` carries `em_blue`/`em_red` in sections; the JSON lights of type `beacon` give one position per section and colour, flash them alternately.

**Motorcycles, e-scooter, bicycles.** Tree: `body` → `fork` → `wheel_f, fender_f, handlebar, light_head, light_ind_fl/fr, mirror_*`; `body` → `swingarm` → `wheel_r`. Turn `fork` for steering, never the handlebar alone. Wheels are called `wheel_f`, `wheel_r` and turn about X. The model stands upright with both tyres on y = 0. `rider {grips [l,r], pegs [l,r], pillionPegs}` are contact points for IK in the upright, straight pose; the grips are on the axis of the bars, move them with `fork`. `leanMax` degrees, `rake` degrees. Bicycles: `rider.crank {centre, radius, halfWidth}`: pedal centre left = centre + (halfWidth, radius·cos, radius·sin)(crank angle), right opposite; at angle 0 the model has the cranks where `pedal_l`/`pedal_r` sit. `human {power, sprint, force}` = what the rider gives: W in relaxed riding, W in a sprint, N at the rear wheel when starting off (`humanPowerW` = a brisk average). `bicycle_cargo` (tamale trike): **the front half with the box, both front wheels and the umbrella is the `fork`** and turns as one piece (`steersFrontBody`); `vendor {stand, yaw}` = where the seller stands.
`moto_125_delivery` = `moto_125` with the thermal box as node `box` (hide it to get the plain rack).

**ATV.** `handlebar` steers, the front wheels turn about +Y; `arm_*` are the wishbones: rotate them about Z so that they reach the hub (`follow`). `flag`, `rescue_can`, `cargo_box` may be hidden.

**Jet ski, boat.** Origin = lowest point of the hull amidships at y = 0. `waterline` = height of the undisturbed water surface above the origin for the empty craft; `thrust` N at full throttle at rest; `buoyancy {volume m³ to the gunwale, length, beam}`. `motor` (outboard) steers about Y and tilts about X (`tilt`), the propeller `prop` is its child; `tiller.grip` = hand position. `optional[]` = nodes that may be hidden (crates, net, buoys …). Oars lie in the boat; `oars.rowlocks` = pivot points when somebody rows.

**Surfboards.** Nose at +Z, deck up, `deckY` = standing height at the centre, `waterline` for a board without rider, `carry {point, under}` = under the arm. Nodes `leash`, `pad`, `fins` optional.

**Helicopters.** Skids on y = 0, pilot on the **right** seat (`pilotSide`). `rotor` turns about +Y (`dir −1` = clockwise seen from above), `rotor_tail` about +X. Above `showAbove` × nominal rpm draw `rotor_blur` / `rotor_tail_blur` (translucent disc, `alphaMode blend`, fade it in) and fade out `rotor` / `rotor_tail`; below that keep the blur nodes hidden. `gimbal` (yaw) → `gimbal_ball` (pitch), looks along +Z at 0; `searchlight` → `searchlight_lamp` the same (police). `flight {rotorRadius, rpm, discY, discZ, tailRotor, cruise, vne, climb, ceiling, powerKw}`. Navigation lights `light_nav_l` red, `light_nav_r` green, `light_nav_t` white; `beacon`, `beacon_belly` flash red. All four doors hinge at the front and may be left off (`doorsRemovable`).

**Tandem paraglider.** Origin on the ground under the pilots, model stands in flight attitude with the canopy 7.75 m above the hang point `hang` = (0, 1.08, 0). `body` is empty; `wing` (canopy) and `lines` pivot at the hang point: swing both together for pitch and roll. `risers`, `harness_pilot` (behind) and `harness_passenger` (in front) stay with the people. Seats: 0 = pilot, 1 = passenger. `toggles` = brake handles, pull `brake_l`/`brake_r` down by 0…0.62 m with the hands.
Stream `flap` (u8×4, 0…1), zero on the harness:

```
R = weight of the LEFT brake, G = weight of the RIGHT brake      (trailing edge of that half)
B = flutter weight (trailing edge, cell middles, tips; 0 on the lines)
A = collapse weight (0 at the centre, 1 at the tips)
p += (R * brakeL + G * brakeR) * flap.brakeDrop                    // brakeDrop = (0, -0.62, 0.16) m at full brake
p += n * B * amp * sin(17.0 * t + 2.3 * p.x + 5.1 * p.z)            // amp 0.01 calm … 0.06 before a stall
p.y -= A * collapse * 2.2;  p.x *= 1 - 0.35 * A * collapse          // one side: use only the half with that sign of p.x
```

The attachment points of the lines carry the weights of the cloth they hang on, so they stay connected. `lines` may be hidden beyond 60 m. The cloth is one-sided geometry for the upper and the lower skin, `doubleSided`, `transmission 0.38` (sun shines through).

## 9. Nodes

Indentation = parent. Numbers = triangles at LOD 0.

- **van_rutero**: body 17805 · tailgate 2644 [glass_rear 297], door_fl 2180 [glass_fl 213, mirror_l 1061], door_fr 2186 [glass_fr 244, mirror_r 1068], door_rr 1819 [glass_rr 168], glass_rl 204, glass_rr_2 201, glass_rl_2 178, fender_fl 379, fender_fr 388, glass_windshield 701, bonnet 390, interior 7809, bumper_f 2928, bumper_r 929, light_fog_l 637, light_fog_r 637, light_head_l 1567, light_ind_fl 144, light_head_r 1535, light_ind_fr 140, light_tail_l 450, light_brake 88, light_ind_rl 44, light_reverse 86, light_tail_r 433, light_ind_rr 44, steering_wheel 2092, seat_fl 2124, seat_fr 1388, seat_r1 1856, seat_r2 2436, seat_r3 2444, seat_r4 3066, light_cabin 88, wiper_l 426, wiper_r 428, wheel_fl 4808, wheel_fr 4806, wheel_rl 4498, wheel_rr 4498
- **bus_costanero**: body 28758 · glass_rl 235, glass_rl_2 217, glass_rl_3 226, glass_rl_4 219, glass_rl_5 220, glass_rl_6 232, glass_rr 431, glass_rr_2 447, glass_rr_3 226, glass_rr_4 232, glass_rr_5 217, glass_fl 353, tailgate 1354, door_fr 1422 [glass_fr 490], door_fr_2 891 [glass_fr_2 245], door_rr 829, door_rr_2 852, glass_windshield 697, glass_sign 511, glass_rear 356, sign_route 287, bumper_f 1672, bumper_r 924, light_fog_l 441, light_head_l 1767, light_ind_fl 106, light_tail_l 1010, light_brake 120, light_ind_rl 60, light_reverse 120, light_marker 1233, mirror_l 1037, light_fog_r 437, light_head_r 1739, light_ind_fr 104, light_tail_r 1007, light_ind_rr 60, mirror_r 1051, interior 12444, steering_wheel 2044, seat_fl 2096, seat_r1 2250, seat_r2 2256, seat_r3 2258, seat_r4 2260, seat_r5 2254, seat_r6 2264, seat_r7 2252, seat_back 2310, light_cabin 88, wiper_l 356, wiper_r 366, wheel_fl 4806, wheel_rl 5152, wheel_rl_2 1670, wheel_fr 4807, wheel_rr 5152, wheel_rr_2 1669
- **minibus**: body 27805 · glass_rl 236, glass_rl_2 208, glass_rl_3 199, glass_rl_4 229, glass_rr 218, glass_rr_2 214, glass_rr_3 212, door_fl 1920 [glass_fl 280], door_fr 935 [glass_fr 579], glass_windshield 877, glass_rear 318, bonnet 761, bumper_f 2750, bumper_r 999, light_fog_l 437, light_head_l 1442, light_ind_fl 46, light_tail_l 304, light_brake 88, light_ind_rl 44, light_reverse 88, light_marker 576, mirror_l 969, light_fog_r 435, light_head_r 1452, light_ind_fr 44, light_tail_r 297, light_ind_rr 44, mirror_r 971, interior 8302, steering_wheel 2048, seat_fl 2100, seat_fr 1260, sign_route 63, seat_l1 1854, seat_l2 1832, seat_l3 1840, seat_l4 1822, seat_l5 1844, seat_l6 1842, seat_r1 1250, seat_r2 1232, seat_r3 1250, seat_r4 1250, seat_back 3048, light_cabin 482, wiper_l 362, wiper_r 364, wheel_fl 4021, wheel_rl 4329, wheel_rl_2 1444, wheel_fr 4027, wheel_rr 4332, wheel_rr_2 1446
- **truck_carguero**: body 35979 · glass_windshield 602, bumper_f 1854, door_fl 1900 [glass_fl 269, mirror_l 1158], light_ind_sl 88, door_fr 1934 [glass_fr 261, mirror_r 1159], light_ind_sr 88, wiper_l 424, wiper_r 428, light_fog_l 535, light_head_l 1410, light_ind_fl 104, light_fog_r 535, light_head_r 1422, light_ind_fr 100, light_marker 1292, interior 6399, steering_wheel 2092, seat_fl 2098, seat_fr 1394, light_cabin 44, wheel_fl 4078, wheel_rl 4408, wheel_rl_2 1462, wheel_fr 4078, wheel_rr 4408, wheel_rr_2 1464, door_rl 1144, door_rr 1137, bumper_r 820, light_ind_rl 88, light_tail_l 88, light_brake 174, light_reverse 174, light_ind_rr 88, light_tail_r 88
- **garbage_truck**: body 44038 · glass_windshield 653, bumper_f 2337, door_fl 1956 [glass_fl 254, mirror_l 1143], light_ind_sl 88, door_fr 1923 [glass_fr 246, mirror_r 1147], light_ind_sr 88, wiper_l 420, wiper_r 426, light_fog_l 535, light_head_l 1353, light_ind_fl 116, light_fog_r 535, light_head_r 1329, light_ind_fr 116, light_marker 1090, interior 6653, steering_wheel 2092, seat_fl 2106, seat_fr 1388, light_cabin 44, wheel_fl 4807, wheel_rl 5154, wheel_rl_2 1694, wheel_fr 4803, wheel_rr 5154, wheel_rr_2 1694, tailgate 10278 [light_work_l 701, beacon_l 340, light_work_r 701, beacon_r 340], light_ind_rl 88, light_tail_l 88, light_brake 168, light_reverse 174, light_ind_rr 88, light_tail_r 88, lightbar 1226
- **ambulance**: body 22961 · fender_fl 1147 [light_ind_sl 28], fender_fr 1130 [light_ind_sr 28], door_fl 2142 [glass_fl 209, mirror_l 1078], door_fr 2119 [glass_fr 207, mirror_r 1083], door_rr 1882 [glass_rr 157], glass_rl 164, glass_windshield 789, bonnet 454, boot_l 1000 [glass_bl 188], boot_r 1935 [glass_br 201], light_brake 184, bumper_f 3045, bumper_r 1018, light_fog_l 535, light_head_l 1743, light_ind_fl 124, light_tail_l 319, light_ind_rl 44, light_reverse 86, light_fog_r 535, light_head_r 1717, light_ind_fr 124, light_tail_r 341, light_ind_rr 44, interior 13261, steering_wheel 2092, seat_fl 2136, seat_fr 1408, wiper_l 420, wiper_r 428, wheel_fl 4730, wheel_fr 4730, wheel_rl 4730, wheel_rr 4730, lightbar 1418, beacon_l 380, light_work_l 174, beacon_r 380, light_work_r 174, stretcher 1670, seat_att 2106, light_cabin 684
- **delivery_van**: body 18119 · fender_fl 1125 [light_ind_sl 28], fender_fr 1136 [light_ind_sr 28], door_fl 2132 [glass_fl 220, mirror_l 1078], door_fr 2122 [glass_fr 219, mirror_r 1083], door_rr 1648, glass_windshield 742, bonnet 344, boot_l 739, boot_r 1630, light_brake 180, bumper_f 2795, bumper_r 1010, light_fog_l 535, light_head_l 1707, light_ind_fl 124, light_tail_l 336, light_ind_rl 44, light_reverse 88, light_fog_r 535, light_head_r 1725, light_ind_fr 124, light_tail_r 352, light_ind_rr 44, interior 11455, steering_wheel 2092, seat_fl 2122, seat_fr 1424, wiper_l 418, wiper_r 430, wheel_fl 4730, wheel_fr 4730, wheel_rl 4730, wheel_rr 4730, light_cabin 88
- **police_van**: body 24735 · fender_fl 1161 [light_ind_sl 28], fender_fr 1095 [light_ind_sr 28], door_fl 2141 [glass_fl 212, mirror_l 1082], door_fr 2025 [glass_fr 219, mirror_r 1086], door_rr 2470 [glass_rr 169], glass_rl 181, glass_rl_2 214, glass_rr_2 219, glass_windshield 796, bonnet 435, boot_l 996 [glass_bl 190], boot_r 1961 [glass_br 187], light_brake 180, bumper_f 3513, bumper_r 996, light_fog_l 535, light_head_l 1767, light_ind_fl 124, light_tail_l 330, light_ind_rl 44, light_reverse 88, light_fog_r 535, light_head_r 1777, light_ind_fr 124, light_tail_r 322, light_ind_rr 44, interior 9619, steering_wheel 2092, seat_fl 2134, seat_fr 1412, wiper_l 420, wiper_r 432, wheel_fl 4730, wheel_fr 4730, wheel_rl 4730, wheel_rr 4730, lightbar 1508, seat_bl 2402, light_work_l 100, seat_br 2388, light_work_r 100, light_cabin 88
- **moto_125**: body 13219 · swingarm 4762 [wheel_r 4290], tank 1588, seat_fl 1041, light_tail 154, light_brake 44, light_plate 44, fork 3077 [wheel_f 4174, fender_f 556, light_head 856, handlebar 2992 [mirror_l 342, mirror_r 338], light_ind_fl 104, light_ind_fr 104], light_ind_rl 104, light_ind_rr 104, kickstand 76
- **moto_125_delivery**: body 13221 · swingarm 4759 [wheel_r 4290], tank 1588, seat_fl 1041, light_tail 154, light_brake 44, light_plate 44, fork 3087 [wheel_f 4176, fender_f 556, light_head 858, handlebar 3062 [mirror_l 342, mirror_r 338], light_ind_fl 104, light_ind_fr 104], light_ind_rl 104, light_ind_rr 104, kickstand 76, box 1440
- **moto_400**: body 16391 · swingarm 5277 [wheel_r 4976], tank 1641, seat_fl 1389, light_tail 104, light_brake 44, light_plate 88, fork 3690 [wheel_f 4486, fender_f 444, light_head 844, handlebar 3190 [mirror_l 340, mirror_r 340], light_ind_fl 104, light_ind_fr 104], light_ind_rl 104, light_ind_rr 104, kickstand 74
- **scooter_e**: body 2473 · wheel_r 2382, light_tail 88, light_brake 44, kickstand 108, fork 1558 [wheel_f 1966, handlebar 2364 [light_head 140, light_ind_fl 268, light_ind_fr 268]]
- **bicycle**: body 7058 · seat_fl 1393, crank 1226 [pedal_l 304, pedal_r 304], wheel_r 3370, kickstand 116, fork 1566 [wheel_f 3226, handlebar 2728, basket 1246, light_head 328], light_tail 12
- **bicycle_cargo**: body 5948 · seat_fl 1391, crank 1222 [pedal_l 304, pedal_r 304], wheel_r 3392, fork 20111 [wheel_fl 3228, wheel_fr 3226, handlebar 2196, umbrella 2068, sign 212]
- **jetski**: body 20517 · nozzle 292, reverse_bucket 206, step 596, seat_fl 1900, glass_windshield 268, handlebar 4986, mirror_l 488, mirror_r 488
- **rowboat_motor**: body 24555 · oar_l 422, oar_r 423, motor 3198 [prop 428], motor_clamp 558, fuel_tank 902, crates 3246, net 2303, buoys 1992, ropes 4860, anchor 600, bucket 448, fenders 2404
- **lifeguard_atv**: body 29291 · light_head_l 831, light_ind_fl 104, light_head_r 836, light_ind_fr 104, tank 1208, seat_fl 1399, arm_fl 1148, wheel_fl 4366, arm_fr 1144, wheel_fr 4364, arm_rl 1118, wheel_rl 4432, arm_rr 1114, wheel_rr 4426, rescue_can 1888, cargo_box 1773, flag 215, beacon 272, light_tail_l 88, light_brake 88, light_ind_rl 88, light_tail_r 88, light_ind_rr 88, handlebar 3880 [light_head 840, mirror_l 348, mirror_r 348]
- **news_heli**: body 25163 · bag_door 256, fuel_cap 117, glass_windshield 2825, glass_roof 483, door_fl 2173 [glass_fl 385], door_rl 2250 [glass_rl 426], door_fr 2195 [glass_fr 393], door_rr 2264 [glass_rr 470], interior 7342, light_head 298, rotor_tail 456, rotor 4558, rotor_blur 376, rotor_tail_blur 70, seat_fl 2918, seat_fr 2910, seat_r 1966, light_cabin 44, light_nav_l 352, light_nav_r 352, light_nav_t 168, beacon 240, beacon_belly 240, gimbal 716 [gimbal_ball 1720]
- **police_heli**: body 24763 · bag_door 256, fuel_cap 117, glass_windshield 2838, glass_roof 483, door_fl 2168 [glass_fl 385], door_rl 2272 [glass_rl 428], door_fr 2203 [glass_fr 395], door_rr 2267 [glass_rr 466], interior 7073, light_head 298, rotor_tail 458, rotor 4550, rotor_blur 381, rotor_tail_blur 72, seat_fl 2910, seat_fr 2914, seat_r 1970, light_cabin 44, light_nav_l 352, light_nav_r 352, light_nav_t 168, beacon 240, beacon_belly 240, gimbal 452 [gimbal_ball 1660], searchlight 320 [searchlight_lamp 754]
- **paraglider_tandem**: body 0 · wing 20826, lines 720, brake_l 440, risers 4246, brake_r 440, harness_passenger 2800, harness_pilot 3679
- **surfboard_short**: body 1895 · pad 1968, fins 185, leash 1918
- **surfboard_fish**: body 1750 · pad 1730, fins 139, leash 1906
- **surfboard_long**: body 2088 · fins 138, leash 1916
- **trimoto**: body 24150 · tank 1726, fork 3138 [wheel_f 4179, fender_f 1118, light_head 932, handlebar 3085, light_ind_fl 104, light_ind_fr 104], seat_fl 1025, seat_bench 2106, fender_rl 1263, arm_rl 304, shock_l 1414, wheel_rl 3358, fender_rr 1258, arm_rr 308, shock_r 1422, wheel_rr 3356, axle_r 1739, chain_drive 4870, roof 9177 [fringe_lf 148, fringe_lm 152, fringe_lr 152, fringe_rr 148, fringe_rm 152, fringe_rf 152, fringe_b 272], headboard 818, light_led_f 278, glass_windshield 226, light_ind_sl 104, light_fog_l 78, mirror_l 369, light_ind_sr 104, light_fog_r 78, mirror_r 373, curtain 4091, light_tail_l 88, light_brake 88, light_ind_rl 88, light_tail_r 88, light_ind_rr 88, light_rev 88, bumper_r 908, garland 1228, charm 78, light_led_s 96, light_cabin 52

## 10. What is approximate

- Engine curves, masses, drag and grip are plausible values for such vehicles, not measurements; `accel`, `topSpeed` follow from them. Handling of the real thing (tyre slip curves, dampers) is up to the runtime.
- Below the 45 k triangle guideline of cars because there is less to model: `moto_125`, `moto_125_delivery`, `moto_400`, `scooter_e`, `bicycle`, `bicycle_cargo`, `jetski`, `paraglider_tandem`, `surfboard_short`, `surfboard_fish`, `surfboard_long`.
- Ambient occlusion is baked with the doors closed and the wheels straight; contact shadow under the vehicle is not part of the model.
- The inside of doors, the engine compartment and the springs are simplified; there is no engine under the bonnets.
- Collision hulls are coarse on purpose; load spaces are solid in the hulls.

## Rebuild

`assets_src/vehicles/heavy/fetch.sh` (CC0 textures, OFL fonts, preview HDRIs), then in `tools/assets/vehicles/heavy`: `./run.sh build_all.py` (everything, about an hour with 3 processes) or a single script, e.g. `./run.sh v_trucks.py truck_carguero`; `repaint.py <id>` = only the painted skins of the vans, trucks and buses (the geometry must exist: dirt is computed on the shipped surface); `tex.py` = shared sets; `validate.py [ids]` = structural checks; `preview.py <id> --shots f34,side,rear --res 1600` = Blender render (`--mode zebra|clay|ao|back`, `--lod n`, `--pose json`), `quick.py` = the same options with a small CPU ray caster (20–40 s per picture, harder reflections than Blender); `silhouette.py [ids]` = outline error of LOD 1–3 in pixels at their switch distance. Geometry comes from `vk/` (own Python kernel: implicit bodies, exact panel cuts with returned edges, sweeps, lofts, meshoptimizer LODs).
