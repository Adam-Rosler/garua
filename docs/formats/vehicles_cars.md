# Cars: on-disk formats

Written by `tools/assets/vehicles/cars/` (§9). The tables are generated from the shipped files by `mkdoc.py`, so they always match. Containers GBIN / GMDL / GTEX: `docs/ARCHITECTURE.md` §4 (read them with `tools/common/gbin.py` or `src/core/gbin.ts`).

| File | Content |
|---|---|
| `public/models/vehicles/<id>.gmdl` | one model: node tree, 4 LODs, material table |
| `public/models/vehicles/<id>.json` | data sheet: physics, seats, doors, joints, lamps, hulls, crumple zones, paints |
| `public/tex/vehicles/cars/<set>.gtex` | 9 texture sets shared by all cars |

| id | Vehicle | class / role | W × H × L m | wheelbase | kg | triangles LOD0 / 1 / 2 / 3 | MB | nodes | panes |
|---|---|---|---|---|---|---|---|---|---|
| `sedan_puquio` | Cóndor Puquio | sedan / civil | 1.83 × 1.47 × 4.6 | 2.7 | 1285 | 84430 / 26103 / 7165 / 536 | 4.94 | 47 | 6 |
| `hatch_chasca` | Cóndor Chasca | hatchback / civil | 1.79 × 1.49 × 4.03 | 2.55 | 1085 | 87498 / 26308 / 6766 / 536 | 5.10 | 47 | 6 |
| `suv_apu` | Wanka Apu | suv / civil | 1.92 × 1.72 × 4.62 | 2.72 | 1610 | 84994 / 24412 / 7000 / 536 | 4.93 | 49 | 8 |
| `pickup_runa` | Wanka Runa | pickup / civil | 1.88 × 1.8 × 5.35 | 3.15 | 2010 | 85959 / 25887 / 7003 / 464 | 4.97 | 45 | 6 |
| `sports_relampago` | Ñandú Relámpago | sports / civil | 1.88 × 1.28 × 4.41 | 2.5 | 1440 | 87889 / 26658 / 6896 / 572 | 5.10 | 44 | 6 |
| `city_wawa` | Killa Wawa | city / civil | 1.63 × 1.53 × 3.62 | 2.42 | 905 | 85407 / 26497 / 6928 / 572 | 4.96 | 45 | 6 |
| `ev_qori` | Killa Qori | ev / civil | 1.84 × 1.57 × 4.32 | 2.72 | 1720 | 84627 / 26444 / 7101 / 608 | 5.01 | 51 | 8 |
| `old_sedan` | Cóndor Clásico 82 | sedan / civil | 1.63 × 1.65 × 4.26 | 2.5 | 985 | 88081 / 24758 / 6926 / 536 | 5.10 | 43 | 6 |
| `beach_buggy` | Artesanal Duna | buggy / civil | 1.59 × 1.45 × 3.49 | 2.1 | 690 | 88896 / 26514 / 7060 / 592 | 4.90 | 31 | 1 |
| `taxi_puquio` | Cóndor Puquio | sedan / taxi | 1.83 × 1.6 × 4.6 | 2.7 | 1285 | 87023 / 25352 / 6965 / 548 | 5.10 | 48 | 6 |
| `taxi_chasca` | Cóndor Chasca | hatchback / taxi | 1.79 × 1.62 × 4.03 | 2.55 | 1085 | 83322 / 25353 / 6894 / 548 | 5.00 | 48 | 6 |
| `police_puquio` | Cóndor Puquio | sedan / police | 1.81 × 1.72 × 4.6 | 2.7 | 1285 | 87350 / 25529 / 6929 / 560 | 5.24 | 48 | 6 |
| `police_apu` | Wanka Apu | suv / police | 1.92 × 2.13 × 4.7 | 2.72 | 1610 | 83504 / 26911 / 7102 / 560 | 5.21 | 50 | 8 |

`taxi_*` and `police_*` are complete files of their own (extra nodes, livery lacquer, other data), not material swaps.

## 1. Space and signs

- Metres, kilograms, seconds, newton metres. **Angles in the JSON are degrees**, in the GMDL `meta.joints` radians. Y up, **+Z = forward, +X = the LEFT side of the car** (driver side, left-hand drive); suffix `_l`, `_fl`, `_rl` = +X. Origin on the ground, centred between the axles. All colours linear RGB.
- Rotations are right-handed about the given axis. Doors hinge at their front edge: the left leaf opens with a **negative**, the right leaf with a **positive** angle about its (upward) axis. Bonnet: negative about +X. Boot and tailgate: positive about +X; the pickup's tailgate drops down with a negative angle. A wheel rolls forward with a positive angle about +X; front wheels turn left with a positive angle about +Y.
- Every node has an **identity rest rotation** and unit scale. `t` is the offset from the parent's pivot; because nothing is rotated at rest, `axis` in vehicle space = axis in node space.

## 2. `<id>.gmdl`

`meta = {kind:'gmdl', models:[one], materials:[…]}`, `models[0] = {name, bounds{min,max}, nodes[], lods[4], meta{joints[]}}`.

- `nodes[] = {name, parent (index, −1 = root), t[3], r[4] = 0 0 0 1, s[3] = 1 1 1}`, parents before children, `body` = node 0. Vertices are stored **relative to their node's pivot**. The pivot is the hinge / hub / column axis, so posing = `T(t) · R(axis, angle)`. Largest node count 51.
- `lods[0..3] = {prims[{node, mat, firstIndex, indexCount, baseVertex, vertexCount}], tris, maxDist?}`; indices are relative to `baseVertex`. `maxDist` = 16, 45, 120, none m. One prim = one (node, material) pair. LODs do **not** share vertices.
- `meta.joints[] = {node, type, axis, closed, open}` in radians (slides: metres) repeats the JSON; types `hinge slide spin steering wiper`. The JSON is the reference.

| Stream | Type | Meaning |
|---|---|---|
| `pos` | f32×3 | node space |
| `nrm` | i8×4 snorm | unit normal |
| `nrm16` | i16×4 snorm | the same normal in 16 bits. **Prefer it**: 8 bits show as steps in reflections on long flat lacquer |
| `uv` | f32×2 | one set, origin top left (§4) |
| `col` | u8×4 | `rgb` = √(ambient occlusion) → square it; baked with everything closed, ground excluded, 0.7 m reach. `a` = 1 − grime (255 clean … 0 dirt film; road spray low down, dusty tail, brake dust, gaps). Suggested: `albedo = mix(albedo, dust, 1 − a)` and lower the clearcoat with it. White (all 255) on glass |
| `idx` | u32 | |

**What the LODs contain.** LOD0 and 1: everything, transparent glazing, cabin. LOD2: `glass`, `glass_tint` and `lens_clear` become **opaque `plastic_gloss`** and the cabin (`interior`, `seat_*`, `steering_wheel`) is left out (the open buggy keeps it). LOD3 (≤ 800 triangles): own low hull in the node `body` with dark window areas, wheels as 9-sided prisms in the wheel nodes, one quad per head / tail lamp (`em_head`, `em_tail`), plates. Doors, lids and bumpers are part of the hull there, so do not open a door on LOD3. Every lamp node, wheel node and plate node still exists on all LODs, only its prims get fewer.

Panel gaps are real (4 mm, edges returned 13 mm, dark channel behind), panes are **single-sided sheets** (draw them with culling off: `doubleSided: true`), the black ceramic border is part of the opaque geometry behind the pane.

## 3. Nodes

| Node | Parent | In | Remarks |
|---|---|---|---|
| `body` | `root` | all | shell, sills, roof, pillars, underbody, wheel houses, calipers |
| `bonnet` | `body` | all | hinge at the cowl |
| `boot` | `body` | sedan_puquio, sports_relampago, old_sedan, taxi_puquio, police_puquio | saloon / coupé lid |
| `bumper_f` | `body` | all | painted skin, openings, grille, lower lip |
| `bumper_r` | `body` | all |  |
| `canopy` | `body` | beach_buggy | fabric roof |
| `door_fl` `door_fr` `door_rl` `door_rr` | `body` | `door_fl`: all but beach_buggy; `door_fr`: all but beach_buggy; `door_rl`: all but beach_buggy, sports_relampago; `door_rr`: all but beach_buggy, sports_relampago | pivot = hinge axis at the front edge; carries handle, mirror, window, door card |
| `engine` | `body` | beach_buggy | rear engine |
| `fender_fl` `fender_fr` | `body` | all but beach_buggy |  |
| `glass_fl` `glass_fr` `glass_rl` `glass_rr` | its door | `glass_fl`: all but beach_buggy; `glass_fr`: all but beach_buggy; `glass_rl`: all but beach_buggy, sports_relampago; `glass_rr`: all but beach_buggy, sports_relampago | drop window, slides |
| `glass_ql` `glass_qr` | `body` | suv_apu, sports_relampago, ev_qori, police_apu | fixed quarter pane |
| `glass_rear` | `body` | all but beach_buggy |  |
| `glass_windshield` | `body` | all |  |
| `interior` | `body` | all | dash, console, floor, door-side trim, belts, pedals, headliner |
| `light_brake` | `body` | all | brake elements of both sides |
| `light_cabin` | `interior` | all but beach_buggy | roof lamp |
| `light_drl` | `bumper_f` | ev_qori | centre DRL bar |
| `light_head_l` `light_head_r` | `body` / its fender | all | whole unit: housing, reflectors, projectors, guides and clear cover |
| `light_ind_fl` `light_ind_fr` `light_ind_rl` `light_ind_rr` | `body` / its head lamp | all |  |
| `light_ind_ml` `light_ind_mr` | its mirror | all but beach_buggy, old_sedan | repeater in the mirror |
| `light_reverse` | `body` / `bumper_r` | all |  |
| `light_tail_c` | `tailgate` | ev_qori | centre light bar |
| `light_tail_l` `light_tail_r` | `body` | all |  |
| `light_tail_l_2` `light_tail_r_2` | `boot` / `tailgate` | all but beach_buggy, city_wawa, old_sedan, pickup_runa | inner part of a split tail lamp, sits on the lid |
| `lightbar` | `body` | police_puquio, police_apu |  |
| `mirror_l` `mirror_r` | `body` / its door | all | child of the door (buggy: of the body); the `mirror` face is a flat pane |
| `plate_f` | `body` | all |  |
| `plate_r` | `body` / `boot` / `bumper_r` / `tailgate` | all |  |
| `seat_fl` `seat_fr` | `interior` | all |  |
| `seat_rear` | `interior` | all but sports_relampago | bench |
| `sign_taxi` | `body` | taxi_puquio, taxi_chasca | roof sign with lettering |
| `steering_wheel` | `interior` | all | rim, spokes, hub; the stalks belong to `interior` |
| `tailgate` | `body` | all but beach_buggy, old_sedan, police_puquio, sedan_puquio, sports_relampago, taxi_puquio | hatch / SUV: hinge at the roof edge, carries `glass_rear`; pickup: drops down, hinge at the bottom edge |
| `wheel_fl` `wheel_fr` `wheel_rl` `wheel_rr` | `body` | all | rim, tyre, disc; the calliper belongs to `body` |
| `wiper_l` `wiper_r` | `body` | `wiper_l`: all; `wiper_r`: all but beach_buggy | arm + blade |

Hierarchy: windows and mirrors hang on their door, `glass_rear` on the tailgate, lamps on the panel they are bolted to; move the parent and they follow.

## 4. Materials

`meta.materials[] = {name, set|null, baseColor[4], roughness, metalness, normalScale, alphaMode, alphaCutoff, doubleSided, emissive[3], clearcoat, transmission, shading}`. With a `set`, `baseColor`, `roughness`, `metalness` **multiply** the texture. The table lists what the files carry:

| Material | baseColor (linear) | rough | metal | set | alpha | shading | emissive | cd/m² when lit | In |
|---|---|---|---|---|---|---|---|---|---|
| `paint` | 0.8 0.8 0.78 1 | 0.38 | 0.35 |  | opaque | carpaint |  |  | all |
| `paint2` | 0.012 0.012 0.014 1 | 0.38 | 0.1 |  | opaque | carpaint |  |  | beach_buggy |
| `glass` | 0.8 0.86 0.83 0.18 | 0.02 | 0 |  | blend | glass |  |  | all |
| `glass_tint` | 0.16 0.18 0.18 0.72 | 0.02 | 0 |  | blend | glass |  |  | 12 files |
| `chrome` | 0.78 0.78 0.79 1 | 0.07 | 1 |  | opaque | default |  |  | all |
| `mirror` | 0.88 0.89 0.9 1 | 0.02 | 1 |  | opaque | default |  |  | all |
| `alu` | 0.62 0.63 0.65 1 | 0.28 | 1 |  | opaque | default |  |  | all |
| `plastic_black` | 0.022 0.022 0.023 1 | 0.58 | 0 | `plastic_grain.gtex` | opaque | default |  |  | all |
| `plastic_gloss` | 0.008 0.008 0.009 1 | 0.1 | 0 |  | opaque | default |  |  | all |
| `rubber` | 0.014 0.014 0.014 1 | 0.72 | 0 |  | opaque | default |  |  | all |
| `tyre` | 0.024 0.024 0.025 1 | 0.86 | 0 | `tyre.gtex` | opaque | default |  |  | all |
| `leather` | 0.045 0.042 0.04 1 | 0.5 | 0 | `leather.gtex` | opaque | default |  |  | all |
| `fabric` | 0.075 0.076 0.08 1 | 0.92 | 0 | `fabric.gtex` | opaque | cloth |  |  | all |
| `carpet` | 0.028 0.028 0.03 1 | 0.96 | 0 | `carpet.gtex` | opaque | cloth |  |  | 12 files |
| `screen` | 1 1 1 1 | 0.12 | 0 | `screen.gtex` | opaque | emissive | 1.4 1.4 1.4 | 260 | all |
| `lens_clear` | 0.96 0.97 0.98 0.06 | 0.02 | 0 |  | blend | glass |  |  | all |
| `lens_red` | 0.62 0.012 0.01 0.55 | 0.03 | 0 |  | blend | glass |  |  | all |
| `lens_amber` | 0.85 0.3 0.015 0.55 | 0.03 | 0 |  | blend | glass |  |  | old_sedan, beach_buggy |
| `lens_blue` | 0.015 0.075 0.62 0.6 | 0.03 | 0 |  | blend | glass |  |  | police_puquio, police_apu |
| `em_head` | 0.88 0.9 0.93 1 | 0.16 | 0.2 |  | opaque | emissive | 1 0.97 0.92 | 90000 | all |
| `em_head_refl` | 0.8 0.8 0.81 1 | 0.09 | 1 |  | opaque | emissive | 0.1 0.097 0.09 | 90000 | pickup_runa, city_wawa, old_sedan, beach_buggy |
| `em_high` | 0.88 0.9 0.93 1 | 0.16 | 0.2 |  | opaque | emissive | 1 0.97 0.92 | 160000 | 10 files |
| `em_drl` | 0.86 0.88 0.9 1 | 0.18 | 0 |  | opaque | emissive | 1 0.98 0.95 | 5000 | 11 files |
| `em_tail` | 0.42 0.012 0.01 1 | 0.22 | 0 |  | opaque | emissive | 1 0.03 0.02 | 1500 | all |
| `em_brake` | 0.46 0.014 0.01 1 | 0.22 | 0 |  | opaque | emissive | 1 0.04 0.02 | 9000 | all |
| `em_ind` | 0.72 0.3 0.05 1 | 0.22 | 0 |  | opaque | emissive | 1 0.42 0.03 | 12000 | all |
| `em_rev` | 0.8 0.81 0.82 1 | 0.2 | 0 |  | opaque | emissive | 1 0.98 0.93 | 9000 | all |
| `em_taxi` | 0.86 0.84 0.76 1 | 0.34 | 0 |  | opaque | emissive | 1 0.8 0.36 | 1500 | taxi_puquio, taxi_chasca |
| `em_blue` | 0.03 0.1 0.55 1 | 0.12 | 0 |  | opaque | emissive | 0.04 0.2 1 | 42000 | police_puquio, police_apu |
| `em_red` | 0.55 0.015 0.012 1 | 0.12 | 0 |  | opaque | emissive | 1 0.03 0.02 | 42000 | police_puquio, police_apu |
| `em_lamp` | 0.84 0.83 0.79 1 | 0.3 | 0 |  | opaque | emissive | 1 0.9 0.74 | 900 | 12 files |
| `disc` | 0.42 0.42 0.43 1 | 0.34 | 1 | `disc.gtex` | opaque | default |  |  | 12 files |
| `under` | 0.02 0.02 0.021 1 | 0.85 | 0 |  | opaque | default |  |  | all |
| `plate` | 0.86 0.87 0.85 1 | 0.38 | 0 | `plate.gtex` | opaque | default |  |  | all |
| `rust` | 1 1 1 1 | 1 | 0 | `rust.gtex` | blend | default |  |  | old_sedan |
| `interior_light` | 0.3 0.29 0.27 1 | 0.92 | 0 | `fabric.gtex` | opaque | cloth |  |  | 12 files |
| `steel` | 0.3 0.3 0.31 1 | 0.42 | 0.9 |  | opaque | default |  |  | all |
| `livery_black` | 0.01 0.01 0.011 1 | 0.42 | 0 |  | opaque | carpaint |  |  | taxi_puquio, taxi_chasca |
| `livery_white` | 0.8 0.8 0.78 1 | 0.42 | 0 |  | opaque | carpaint |  |  | police_puquio, police_apu |
| `livery_teal` | 0.006 0.125 0.118 1 | 0.42 | 0 |  | opaque | carpaint |  |  | taxi_puquio, taxi_chasca, police_puquio, police_apu |
| `livery_navy` | 0.01 0.026 0.085 1 | 0.42 | 0 |  | opaque | carpaint |  |  | police_puquio, police_apu |
| `livery_yellow` | 0.8 0.44 0.012 1 | 0.42 | 0 |  | opaque | carpaint |  |  | taxi_puquio, taxi_chasca, police_puquio, police_apu |
| `livery_red` | 0.42 0.016 0.014 1 | 0.42 | 0 |  | opaque | carpaint |  |  | taxi_puquio, taxi_chasca |

- `paint` = lacquer in the colour of the instance (`paints[]` of the JSON); `paint2` = second lacquer in a contrast colour (only the buggy: engine tinware); **`livery_*`** = lacquer in the fixed colour of the material, never recoloured (taxi and police markings, cut into the panels, no texture).
- `glass` = clear panes, `glass_tint` = privacy glass (rear side windows of some cars, roof glass). `rust` = alpha-blended decal 1.7 mm above the lacquer of `old_sedan`; draw it after the opaque pass with depth test, no depth write.
- **Lamps.** `emissive` is the colour *when lit* with a peak near 1, not a luminance: `radiance = emissive × nits × level`. Multiply by 0 when the lamp is off; `baseColor` is the look of the unlit element. `em_head_refl` = chrome bowl around a lit projector, gets 10 % of it. `em_ind` left / right: node suffix or sign of x.
- `screen` is always on when the car is awake. `mirror` = perfect mirror (metal, roughness 0.02).

### UV and texture layouts (`public/tex/vehicles/cars/`)

| Set | Size | UV |
|---|---|---|
| `plastic_grain` `leather` `fabric` `carpet` | tile | tiled, ≈ 4 repeats per metre (25 cm per repeat) |
| `tyre` | tile in u | u: 1 = a quarter of the circumference (4 repeats per turn); v: 0 outer bead … 0.30 outer shoulder … 0.70 inner shoulder … 1 inner bead. Tread blocks live in 0.30–0.70, lettering and rim protector in 0–0.30 |
| `disc` | tile in u | u round the disc, v across the friction ring |
| `plate` | 0–1 | 300 × 150 mm on a square. "PERÚ" and the marks in the top quarter; **free field for the number u 0.06–0.94, v 0.30–0.90**, write `ABC-123` (three letters, hyphen, three digits). Both plates have the same upright UV |
| `rust` | 2 × 2 atlas | (0,0) wheel-arch lip and (1,0) panel bottom: corroded edge at the lower border of the tile; (0,1) blisters with run-off; (1,1) burnt lacquer |
| `screen` | atlas | u0 v0 – u1 v1: instrument cluster 0 0 – 1 .335 · infotainment map 0 .345 – .66 .80 · phone with the "Jaloo" app .68 .345 – .98 .80 · radio 0 .82 – .49 .92 · two analogue dials .51 .82 – .75 .98 / .75 .82 – .99 .98 · clock and climate 0 .93 – .49 .99 |

## 5. `<id>.json`

| Key | Meaning |
|---|---|
| `id make model name class role` | `class` sedan hatch suv pickup sports city ev buggy; `role` civil taxi police (taxi and police keep the body class) |
| `mass` | kg, empty |
| `dims [w,h,l]`, `bounds{min,max}` | body width without mirrors; bounds with everything |
| `wheelbase track wheelRadius wheelWidth` | front values where the axles differ, exact ones in `wheels` |
| `cg` | centre of mass, vehicle space |
| `engine{torque [[rpm, Nm]…], idle, redline, type, inertia, powerKw}` | flywheel torque at full throttle; `type` petrol diesel electric |
| `gears[] reverse final` | ratios. `drive` fwd rwd awd |
| `topSpeed accel accel50 brakeDist` | m/s; 0–100 km/h s (`null` = never); 0–50 km/h s; 100–0 km/h m — from a longitudinal simulation of these very numbers with a driver and luggage (150 kg) |
| `brakeTorque brakeBias handbrakeTorque` | Nm at all wheels together, share of the front axle |
| `steerMax` | degrees at the inner front wheel |
| `suspension{travel, freq, damping, antiroll, roll}` | m, Hz, ratio, –, degrees of body roll at 1 g |
| `tyre{grip, wet, sand, grass}` | peak friction coefficients |
| `drag frontalArea abs shiftTime enginePos` | cd; m²; bool; s; position of the engine (sound, smoke, fire) |
| `wheels[]{node, pos, r, w, steer, drive, brake, handbrake}` | hub centre at rest; `steer` 1 front, 0 rear |
| `seats[]{pos, yaw, door, role, exit}` | `pos` = hip point of the seated person; `yaw` 0 = facing forward; `door` = node to open (`null` = climb in); role driver front rear; `exit` = where to stand after getting out. Seat 0 is the driver |
| `doors[] joints[] windows[]` | §6 |
| `lights[]{type, node, pos, dir, color, area, side?, id?, hz?}` | one entry per lamp and side, taken from the real emitters. type head high drl fog cabin tail brake ind reverse taxi blue beacon; `area` m² of the lit element; `side` l r; indicators have `id` fl fr rl rr ml mr; `hz` = flash rate of the light bar |
| `exhaust[]` | outlets (empty for the electric car) |
| `hulls[]{name, points}` | convex pieces (front, middle, rear, cabin), ≤ 26 points each, vehicle space, wheels not included |
| `crumple[]{name, min, max, depth, k, nodes}` | boxes that may be pushed in by `depth` m; `k` = relative stiffness; `nodes` = parts that deform or come off |
| `paints[]{name, rgb, weight, metallic, es, en}` | instance colours, linear, `weight` = relative frequency; `metallic` 0 = solid, else flake strength |
| `sound{type, cyl, horn, rattle}` | type petrol diesel electric; horn low mid; rattle > 0.5 = worn-out engine |
| `spawnWeight price tank battery? capacity` | relative frequency in traffic; soles; litres (kWh for `battery`); seats |
| `driver{steeringWheel{node, pos, tilt, radius, lock}, pedals[], floorY, gear}` | hands and feet: wheel centre, column tilt in degrees, rim radius, degrees lock from the centre; pedal positions accelerator, brake; floor height; gear knob |
| `plates[]{node, pos, size}`, `plateFormat` | licence plates |

| id | power kW | drive | top km/h | 0–50 s | 0–100 s | 100–0 m | grip | spawnWeight | price S/ | lamps (JSON `lights`) |
|---|---|---|---|---|---|---|---|---|---|---|
| `sedan_puquio` | 90 | fwd | 200 | 4.0 | 11.1 | 41.0 | 1.0 | 15 | 78900 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 |
| `hatch_chasca` | 73 | fwd | 184 | 4.0 | 11.8 | 41.9 | 0.98 | 17 | 61900 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 |
| `suv_apu` | 125 | awd | 201 | 2.7 | 8.8 | 41.9 | 0.98 | 15 | 129900 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 |
| `pickup_runa` | 132 | awd | 197 | 2.7 | 9.3 | 44.1 | 0.93 | 9 | 159900 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×2 |
| `sports_relampago` | 352 | rwd | 327 | 2.0 | 4.3 | 33.1 | 1.24 | 1.2 | 489000 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×2 |
| `city_wawa` | 49 | fwd | 162 | 4.6 | 14.4 | 43.6 | 0.94 | 12 | 46900 | brake×2 cabin×1 drl×2 head×2 ind×6 reverse×2 tail×2 |
| `ev_qori` | 150 | fwd | 187 | 3.1 | 7.7 | 40.2 | 1.02 | 3.5 | 142900 | brake×2 cabin×1 drl×4 head×2 high×2 ind×6 reverse×2 tail×6 |
| `old_sedan` | 52 | rwd | 147 | 4.3 | 14.3 | 50.0 | 0.82 | 5 | 9800 | brake×2 cabin×1 head×2 ind×4 reverse×2 tail×2 |
| `beach_buggy` | 55 | rwd | 139 | 3.4 | 11.1 | 44.6 | 0.92 | 0.8 | 26500 | brake×2 head×2 ind×4 reverse×1 tail×2 |
| `taxi_puquio` | 90 | fwd | 197 | 4.0 | 11.2 | 41.0 | 1.0 | 13 | 52000 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 taxi×1 |
| `taxi_chasca` | 73 | fwd | 180 | 4.0 | 11.9 | 41.9 | 0.98 | 12 | 41000 | brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 taxi×1 |
| `police_puquio` | 118 | fwd | 213 | 3.0 | 8.3 | 35.8 | 1.06 | 0 | 0 | beacon×1 blue×1 brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 |
| `police_apu` | 155 | awd | 203 | 2.3 | 7.3 | 36.9 | 1.05 | 0 | 0 | beacon×1 blue×1 brake×2 cabin×1 drl×2 head×2 high×2 ind×6 reverse×2 tail×4 |

## 6. Doors and joints

`{node, type, pivot, axis, min, max, open}`; pivot and axis in vehicle space with everything closed; `min` or `max` is 0 = closed, `open` = the fully open end.

```
hinge, wiper        node.quat = quat(axis, angle)
steering            node.quat = quat(axis, angle)      angle = steerAngle / steerMax * max   (positive = left; the wheel turns both ways, min..max gives one side)
slide (windows)     node.pos  = rest.t + axis * travel      axis points down into the door
wheels              node.quat = quat(+Y, steer) * quat(+X, spin);   node.pos = rest.t + (0, suspension, 0)
```

`wiper_rear` sweeps on its own (it is a `wiper` joint like the front ones). The sports car's and the buggy's lids and the pickup's tailgate have their own values:

| Vehicle | Node | Type | Pivot | Axis | min … max |  |
|---|---|---|---|---|---|---|
| sedan_puquio | `door_fl` | hinge | (0.85, 0.62, 0.9) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.85, 0.62, 0.9) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.852, 0.62, -0.235) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.852, 0.62, -0.235) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.908, 1.105) | (1, 0, 0) | -48 … 0 | ° |
|  | `boot` | hinge | (0, 1.099, -1.747) | (1, 0, 0) | 0 … 62 | ° |
|  | `steering_wheel` | steering | (0.365, 0.8, 0.335) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.572, 0.96, 0.927) | (0.24, 0.829, 0.504) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 0.964, 1.044) | (-0.011, 0.855, 0.519) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.85, 0.62, 0.9) | (0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_fr` | slide | (-0.85, 0.62, 0.9) | (-0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_rl` | slide | (0.852, 0.62, -0.235) | (0.528, -0.849, 0) | 0 … 0.366 | m |
|  | `glass_rr` | slide | (-0.852, 0.62, -0.235) | (-0.528, -0.849, 0) | 0 … 0.366 | m |
| hatch_chasca | `door_fl` | hinge | (0.809, 0.64, 0.838) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.809, 0.64, 0.838) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.81, 0.64, -0.255) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.81, 0.64, -0.255) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.922, 1.055) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.395, -1.49) | (1, 0, 0) | 0 … 72 | ° |
|  | `steering_wheel` | steering | (0.355, 0.825, 0.3) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.552, 0.981, 0.884) | (0.238, 0.809, 0.538) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.02, 0.984, 0.99) | (-0.007, 0.833, 0.553) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.809, 0.64, 0.838) | (0.5, -0.866, 0) | 0 … 0.366 | m |
|  | `glass_fr` | slide | (-0.809, 0.64, 0.838) | (-0.5, -0.866, 0) | 0 … 0.366 | m |
|  | `glass_rl` | slide | (0.81, 0.64, -0.255) | (0.517, -0.856, 0) | 0 … 0.345 | m |
|  | `glass_rr` | slide | (-0.81, 0.64, -0.255) | (-0.517, -0.856, 0) | 0 … 0.345 | m |
| suv_apu | `door_fl` | hinge | (0.892, 0.75, 0.88) | (-0.035, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.892, 0.75, 0.88) | (0.035, 0.999, -0.02) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.892, 0.75, -0.248) | (-0.035, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.892, 0.75, -0.248) | (0.035, 0.999, -0.02) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 1.056, 1.09) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.615, -1.915) | (1, 0, 0) | 0 … 78 | ° |
|  | `steering_wheel` | steering | (0.385, 0.945, 0.335) | (0, 0.438, -0.899) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.592, 1.099, 0.93) | (0.222, 0.782, 0.582) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 1.105, 1.026) | (-0.009, 0.803, 0.596) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.892, 0.75, 0.88) | (0.485, -0.874, 0) | 0 … 0.467 | m |
|  | `glass_fr` | slide | (-0.892, 0.75, 0.88) | (-0.485, -0.874, 0) | 0 … 0.467 | m |
|  | `glass_rl` | slide | (0.892, 0.75, -0.248) | (0.462, -0.887, 0) | 0 … 0.467 | m |
|  | `glass_rr` | slide | (-0.892, 0.75, -0.248) | (-0.462, -0.887, 0) | 0 … 0.467 | m |
| pickup_runa | `door_fl` | hinge | (0.883, 0.85, 1.08) | (-0.03, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.883, 0.85, 1.08) | (0.03, 0.999, -0.02) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.882, 0.85, -0.048) | (-0.03, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.882, 0.85, -0.048) | (0.03, 0.999, -0.02) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 1.19, 1.265) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 0.802, -2.727) | (1, 0, 0) | -88 … 0 | ° |
|  | `steering_wheel` | steering | (0.385, 1.06, 0.535) | (0, 0.438, -0.899) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.602, 1.213, 1.098) | (0.249, 0.745, 0.619) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 1.225, 1.336) | (-0.002, 0.998, 0.058) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.883, 0.85, 1.08) | (0.456, -0.89, 0) | 0 … 0.474 | m |
|  | `glass_fr` | slide | (-0.883, 0.85, 1.08) | (-0.456, -0.89, 0) | 0 … 0.474 | m |
|  | `glass_rl` | slide | (0.882, 0.85, -0.048) | (0.453, -0.891, 0) | 0 … 0.47 | m |
|  | `glass_rr` | slide | (-0.882, 0.85, -0.048) | (-0.453, -0.891, 0) | 0 … 0.47 | m |
| sports_relampago | `door_fl` | hinge | (0.819, 0.55, 0.7) | (-0.06, 0.998, -0.03) | -64 … 0 | ° |
|  | `door_fr` | hinge | (-0.819, 0.55, 0.7) | (0.06, 0.998, -0.03) | 0 … 64 | ° |
|  | `bonnet` | hinge | (0, 0.805, 0.915) | (1, 0, 0) | -48 … 0 | ° |
|  | `boot` | hinge | (0, 0.944, -1.758) | (1, 0, 0) | 0 … 58 | ° |
|  | `steering_wheel` | steering | (0.355, 0.69, 0.205) | (0, 0.342, -0.94) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.522, 0.873, 0.744) | (0.214, 0.855, 0.472) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.02, 0.875, 0.847) | (-0.007, 0.876, 0.482) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.819, 0.55, 0.7) | (0.607, -0.795, 0) | 0 … 0.346 | m |
|  | `glass_fr` | slide | (-0.819, 0.55, 0.7) | (-0.607, -0.795, 0) | 0 … 0.346 | m |
| city_wawa | `door_fl` | hinge | (0.742, 0.64, 0.838) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.742, 0.64, 0.838) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.745, 0.64, -0.17) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.745, 0.64, -0.17) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.947, 1.115) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.445, -1.31) | (1, 0, 0) | 0 … 76 | ° |
|  | `steering_wheel` | steering | (0.33, 0.865, 0.365) | (0, 0.454, -0.891) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.482, 1.01, 0.97) | (0.241, 0.746, 0.621) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 1.012, 1.053) | (-0.013, 0.768, 0.64) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.742, 0.64, 0.838) | (0.425, -0.905, 0) | 0 … 0.351 | m |
|  | `glass_fr` | slide | (-0.742, 0.64, 0.838) | (-0.425, -0.905, 0) | 0 … 0.351 | m |
|  | `glass_rl` | slide | (0.745, 0.64, -0.17) | (0.446, -0.895, 0) | 0 … 0.338 | m |
|  | `glass_rr` | slide | (-0.745, 0.64, -0.17) | (-0.446, -0.895, 0) | 0 … 0.338 | m |
| ev_qori | `door_fl` | hinge | (0.843, 0.7, 0.93) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.843, 0.7, 0.93) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.841, 0.7, -0.19) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.841, 0.7, -0.19) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.996, 1.235) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.468, -1.67) | (1, 0, 0) | 0 … 74 | ° |
|  | `steering_wheel` | steering | (0.365, 0.885, 0.435) | (0, 0.423, -0.906) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.562, 1.049, 1.069) | (0.215, 0.827, 0.52) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 1.052, 1.169) | (-0.01, 0.847, 0.532) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.843, 0.7, 0.93) | (0.466, -0.885, 0) | 0 … 0.398 | m |
|  | `glass_fr` | slide | (-0.843, 0.7, 0.93) | (-0.466, -0.885, 0) | 0 … 0.398 | m |
|  | `glass_rl` | slide | (0.841, 0.7, -0.19) | (0.489, -0.872, 0) | 0 … 0.387 | m |
|  | `glass_rr` | slide | (-0.841, 0.7, -0.19) | (-0.489, -0.872, 0) | 0 … 0.387 | m |
| old_sedan | `door_fl` | hinge | (0.762, 0.58, 0.846) | (-0.03, 1, -0.01) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.762, 0.58, 0.846) | (0.03, 1, -0.01) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.762, 0.58, -0.15) | (-0.03, 1, -0.01) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.762, 0.58, -0.15) | (0.03, 1, -0.01) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.848, 0.975) | (1, 0, 0) | -54 … 0 | ° |
|  | `boot` | hinge | (0, 0.915, -1.546) | (1, 0, 0) | 0 … 68 | ° |
|  | `steering_wheel` | steering | (0.345, 0.785, 0.285) | (0, 0.469, -0.883) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.461, 0.909, 0.876) | (0.126, 0.69, 0.713) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.04, 0.91, 0.911) | (-0.009, 0.695, 0.719) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.762, 0.58, 0.846) | (0.321, -0.947, 0) | 0 … 0.363 | m |
|  | `glass_fr` | slide | (-0.762, 0.58, 0.846) | (-0.321, -0.947, 0) | 0 … 0.363 | m |
|  | `glass_rl` | slide | (0.762, 0.58, -0.15) | (0.326, -0.945, 0) | 0 … 0.362 | m |
|  | `glass_rr` | slide | (-0.762, 0.58, -0.15) | (-0.326, -0.945, 0) | 0 … 0.362 | m |
| beach_buggy | `bonnet` | hinge | (0, 0.775, 0.675) | (1, 0, 0) | -52 … 0 | ° |
|  | `wiper_l` | wiper | (0.26, 0.784, 0.615) | (0, 0.5, 0.866) | -100.3 … 0 | ° |
|  | `steering_wheel` | steering | (0.3, 0.69, 0.235) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
| taxi_puquio | `door_fl` | hinge | (0.85, 0.62, 0.9) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.85, 0.62, 0.9) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.852, 0.62, -0.235) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.852, 0.62, -0.235) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.908, 1.105) | (1, 0, 0) | -48 … 0 | ° |
|  | `boot` | hinge | (0, 1.099, -1.747) | (1, 0, 0) | 0 … 62 | ° |
|  | `steering_wheel` | steering | (0.365, 0.8, 0.335) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.572, 0.96, 0.927) | (0.24, 0.829, 0.504) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 0.964, 1.044) | (-0.011, 0.855, 0.519) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.85, 0.62, 0.9) | (0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_fr` | slide | (-0.85, 0.62, 0.9) | (-0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_rl` | slide | (0.852, 0.62, -0.235) | (0.528, -0.849, 0) | 0 … 0.366 | m |
|  | `glass_rr` | slide | (-0.852, 0.62, -0.235) | (-0.528, -0.849, 0) | 0 … 0.366 | m |
| taxi_chasca | `door_fl` | hinge | (0.809, 0.64, 0.838) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.809, 0.64, 0.838) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.81, 0.64, -0.255) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.81, 0.64, -0.255) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.922, 1.055) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.395, -1.49) | (1, 0, 0) | 0 … 72 | ° |
|  | `steering_wheel` | steering | (0.355, 0.825, 0.3) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.552, 0.981, 0.884) | (0.238, 0.809, 0.538) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.02, 0.984, 0.99) | (-0.007, 0.833, 0.553) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.809, 0.64, 0.838) | (0.5, -0.866, 0) | 0 … 0.366 | m |
|  | `glass_fr` | slide | (-0.809, 0.64, 0.838) | (-0.5, -0.866, 0) | 0 … 0.366 | m |
|  | `glass_rl` | slide | (0.81, 0.64, -0.255) | (0.517, -0.856, 0) | 0 … 0.345 | m |
|  | `glass_rr` | slide | (-0.81, 0.64, -0.255) | (-0.517, -0.856, 0) | 0 … 0.345 | m |
| police_puquio | `door_fl` | hinge | (0.85, 0.62, 0.9) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.85, 0.62, 0.9) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.852, 0.62, -0.235) | (-0.045, 0.999, -0.03) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.852, 0.62, -0.235) | (0.045, 0.999, -0.03) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 0.908, 1.105) | (1, 0, 0) | -48 … 0 | ° |
|  | `boot` | hinge | (0, 1.099, -1.747) | (1, 0, 0) | 0 … 62 | ° |
|  | `steering_wheel` | steering | (0.365, 0.8, 0.335) | (0, 0.407, -0.914) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.572, 0.96, 0.927) | (0.24, 0.829, 0.504) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 0.964, 1.044) | (-0.011, 0.855, 0.519) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.85, 0.62, 0.9) | (0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_fr` | slide | (-0.85, 0.62, 0.9) | (-0.539, -0.843, 0) | 0 … 0.379 | m |
|  | `glass_rl` | slide | (0.852, 0.62, -0.235) | (0.528, -0.849, 0) | 0 … 0.366 | m |
|  | `glass_rr` | slide | (-0.852, 0.62, -0.235) | (-0.528, -0.849, 0) | 0 … 0.366 | m |
| police_apu | `door_fl` | hinge | (0.892, 0.75, 0.88) | (-0.035, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_fr` | hinge | (-0.892, 0.75, 0.88) | (0.035, 0.999, -0.02) | 0 … 66 | ° |
|  | `door_rl` | hinge | (0.892, 0.75, -0.248) | (-0.035, 0.999, -0.02) | -66 … 0 | ° |
|  | `door_rr` | hinge | (-0.892, 0.75, -0.248) | (0.035, 0.999, -0.02) | 0 … 66 | ° |
|  | `bonnet` | hinge | (0, 1.056, 1.09) | (1, 0, 0) | -48 … 0 | ° |
|  | `tailgate` | hinge | (0, 1.615, -1.915) | (1, 0, 0) | 0 … 78 | ° |
|  | `steering_wheel` | steering | (0.385, 0.945, 0.335) | (0, 0.438, -0.899) | 0 … 449.8 | ° |
|  | `wiper_l` | wiper | (0.592, 1.099, 0.93) | (0.222, 0.782, 0.582) | -92.8 … 0 | ° |
|  | `wiper_r` | wiper | (-0.03, 1.105, 1.026) | (-0.009, 0.803, 0.596) | -92.8 … 0 | ° |
|  | `glass_fl` | slide | (0.892, 0.75, 0.88) | (0.485, -0.874, 0) | 0 … 0.467 | m |
|  | `glass_fr` | slide | (-0.892, 0.75, 0.88) | (-0.485, -0.874, 0) | 0 … 0.467 | m |
|  | `glass_rl` | slide | (0.892, 0.75, -0.248) | (0.462, -0.887, 0) | 0 … 0.467 | m |
|  | `glass_rr` | slide | (-0.892, 0.75, -0.248) | (-0.462, -0.887, 0) | 0 … 0.467 | m |

## 7. Using them well

- Lacquer wants a real environment to reflect: panels are smooth to about 1 mm at LOD0 and carry 16-bit normals; use `nrm16`.
- The mirrors, lamps and wheels are separate nodes so that they can break off. The panels underneath are closed (dark inner wells), nothing is see-through when a part is gone. Openings behind the doors, the bonnet and the boot are lined: engine bay and boot are simple dark tubs without an engine model (exception: the buggy's rear engine and the pickup's load bed are fully modelled).
- Wear: `col.a` scaled per car (`DIRT` in `ship.py`): sedan_puquio 0.45, hatch_chasca 0.5, suv_apu 0.45, pickup_runa 0.8, sports_relampago 0.18, city_wawa 0.5, ev_qori 0.25, old_sedan 0.95, beach_buggy 0.55, taxi_puquio 0.6, taxi_chasca 0.65, police_puquio 0.4, police_apu 0.4.

## 8. Known approximations

- Written by our own exporter `pack.py`, not by `glb2gmdl.mjs --hier`: the result is the same GMDL plus the optional stream `nrm16`; LOD ratios are 1 / 0.30 / 0.08 / ≤ 0.01.
- LOD3 is a proxy: silhouette within a few centimetres, lamps and grille simplified.
- Belts hang in their rest position, seats and head restraints do not adjust, glove box and fuel flap do not open.
- Numbers of the engine and tyres are plausible values for the class, not measurements.

## 9. Rebuild

```
cd tools/assets/vehicles/cars
./build_all.sh                       # textures, 13 cars (4 jobs), this document; about an hour on a busy machine
python ship.py <id> [<id> …]         # one car: .gmdl + .json
python textures.py [set …]           # texture sets
python quick.py file.gmdl out.png "ex,ey,ez,tx,ty,tz,focal;…" [--mode zebra] [--open 100] [--lod n]     # ray-traced check
blender -b -P render.py -- …         # studio renders (see its head)
```

Python = `tools/.venv`. Needs numpy, numba, shapely, scipy, meshoptimizer, trimesh + embree. Body shapes are implicit solids (`body.py`, `forms.py`); each car is one script (`<car>.py`) of design lines and options.
