# World materials, decals and environment maps: on-disk format

Built by `tools/assets/textures/` (see "Rebuild"). Sources: CC0 scans (Poly Haven, ambientCG) re-lit, re-coloured and re-assembled at true scale, plus original drawings.
Credits: `docs/credits/textures.json`. Everything on this page describes the shipped bytes; `validate.py numbers` reads them back and checks them.

| path | what |
|---|---|
| `public/tex/world/manifest.json` | JSON array, one record per material, `id` = array index |
| `public/tex/world/<name>.gtex` | one tiling material: albedo, normal, orm (about 3.1 MB) |
| `public/tex/decals/manifest.json` | JSON array, one record per decal, `id` = array index |
| `public/tex/decals/<name>.gtex` | one decal: albedo with opacity, normal, orm (about 0.8 MB) |
| `public/tex/env/*.gbin` | raw uncompressed arrays: noises, water, foam, caustics, stars |

## 1. GTEX container

A GTEX file is a GBIN file (ARCHITECTURE.md, `loadGBin`), not gzipped, with

```
meta = { kind:"gtex",
         maps:{ albedo:{format:"bc7-rgba-unorm-srgb",width,height,mips},
                normal:{format:"bc5-rg-unorm",        width,height,mips},
                orm:   {format:"bc7-rgba-unorm",      width,height,mips} },
         metres, heightScale, heightMean, avgAlbedo, avgRough, avgMetal, avgAO, name, ... }
arrays = "<map>.<mip>"  u8, mip 0 = largest, last mip = 4x4 texels (one block)
```

`format` is the WebGPU format string. Every level is a plain block array: 16 bytes per 4x4 block, row by row, `bytesPerRow = width/4*16`. Texture row 0 is v = 0.

| | albedo | normal | orm |
|---|---|---|---|
| world | 1024, 9 mips | 1024, 9 mips | 512, 8 mips |
| decals | 512, 8 mips | 512, 8 mips | 256, 7 mips |

The orm map has half the side of the albedo everywhere, which is what the size classes of `TexturePool` expect.

**Array order = smallest level first**, albedo, normal and orm interleaved by size. So one ranged read of the start of the file already gives a complete low-resolution set:

| bytes after the JSON header | contains |
|---|---|
| 65 520 | every level up to 128 px of all three maps |
| 262 128 | up to 256 px |
| 1 048 560 (world) / 786 416 (decal, complete) | up to 512 px |
| 3 145 712 (world, complete) | everything |

The header is below 2 KB, so `openGBin(path, 68000)` returns every level up to 128 px in one request.

Channels

* `albedo.rgb` base colour, sRGB-coded; the sampler returns linear. For metals this is the specular colour. No light, shadow or gradient is baked in.
* `albedo.a` depends on `alpha`, see below. Decals: opacity.
* `normal.rg` tangent-space normal, OpenGL convention: `n.xy = t.rg*2-1; n.z = sqrt(max(0, 1-dot(n.xy,n.xy)))`. +x points to growing u, **+y points to v = 0**. World normal: `N' = normalize(T*n.x - B*n.y + N*n.z)` with `T = dP/du`, `B = dP/dv`. The slopes are metric at the stated `metres` (very bumpy scans such as pebbles are toned down by up to a third); do not exaggerate them.
* Smaller mips store the plain mean of the unit vectors (`xy` not re-normalised), so relief fades out with distance instead of turning into grain at low sun.
* `orm.r` ambient occlusion of the relief, `orm.g` perceptual roughness (alpha = g*g), `orm.b` metalness, `orm.a` height, 0 = lowest, 1 = highest.
* The roughness mips contain the normal variance that the smaller normal maps lose (`alpha^2 += 2/kappa`, about a fifth of it on polished faces), so distant surfaces do not sparkle. Do not add a second Toksvig/LEAN term.

## 2. World materials

Manifest record

| field | meaning |
|---|---|
| `id` | index; equals the position in the array |
| `name` | key used by the other areas (`mat("plaster_medium")`) |
| `file` | path below `public/` |
| `metres` | side of one repeat in metres: `uv = position_in_metres / metres`. Always square |
| `heightScale` | metres between `orm.a` = 0 and 1: `h = (orm.a - heightMean) * heightScale` |
| `heightMean` | mean of `orm.a` |
| `avgAlbedo` | mean linear RGB of the albedo |
| `avgRough`, `avgMetal` | means of the orm channels |
| `tintable` | true: neutral grey, meant to be multiplied by a colour |
| `alpha` | `"none"`: a = 1. `"tint"`: a = tint mask. `"opacity"`: a = real opacity |
| `wetMul` | albedo factor when soaked |
| `porosity` | 0 = sealed (water stays on top), 1 = drinks water |
| `group` | `wall`, `ground`, `interior`, `damage` |
| `phys` | asphalt brick carpet ceramic concrete dirt fabric glass grass leather metal pebble plaster plastic rubber sand stone tile wood |
| `foot` | footstep class: asphalt carpet concrete grass metal pebble sand tile wood |
| `stochastic` | **true: no joints or units, so shifted copies may be blended to hide the repeat (rotated copies too, unless the material is in the orientation table below). false: never blend a rotated or rescaled second lookup, it draws ghost joints** |
| `cells` | `[across, down]` real units (tiles, bricks, boards, slabs) in one repeat, or null. Joints lie on u = k/across and v = k/down (`validate.py numbers` tests it), so `cell = floor(uv*cells)` is one real unit. Running bonds move every other row by half a unit and scanned brickwork has irregular heads: there only the courses (v) line up |
| `bytes`, `desc` | file size, one-line description |

**Tint.** For a wanted wall colour `c` (linear RGB): `rgb = albedo.rgb * c / avgAlbedo`. Multiplying by `c` alone also works but comes out `avgAlbedo` times darker (0.45 to 0.65).
With `alpha:"tint"` only the painted part takes the colour, bare render, rust and grime keep theirs:

```wgsl
let mask = saturate(a.a * 2.5 - 1.5);          // stored as 0.6 + 0.4*mask, so an alpha test at 0.5 never cuts holes
albedo = a.rgb * mix(vec3f(1.0), tint, mask);
```

**Opacity.** Only `glass_shattered` uses `alpha:"opacity"`: rgb is not premultiplied, transparent texels carry the colour of their surroundings.

**Rain.** With wetness `w` 0..1:

```wgsl
albedo *= mix(1.0, wetMul, w);
rough   = mix(rough, max(0.08, rough * (0.25 + 0.5 * porosity)), w);
```

Water standing in the relief: `pool = smoothstep(0.0, 0.0015, level - h)` with `h` as above and `level` rising from `-heightMean*heightScale`; there `rough = 0.04`, normal = plane.

**Relief.** For parallax or displacement use `heightScale` as it is (2 mm for plaster, 30 to 60 mm for cobbles, up to 0.15 m for cliffs). Relief below 4 mm is not worth ray marching.

**Hiding repetition.** The materials were made with strong unique features removed, so plain tiling survives about 4x4 repeats. `src/gfx/shaders/material.wgsl` goes further and takes its switches from this manifest: shifted copies for `stochastic`, a brightness step per unit for square `cells` of concrete, stone, tile and ceramic, relief from `heightScale` / `heightMean`, tint only on paint for `alpha:"tint"`, and large dirt, bleaching and run-off from `public/tex/env/noise_macro.gbin` on everything. Passes with their own shader should do the same or call it. For `stochastic:false` a second lookup must keep rotation 0 and scale 1 and move by whole cells.

**Orientation.** v points down on walls, cliffs, curtains and roof tiles (the open tile ends, and so the eaves, are towards v = 1). Never rotate these:

| direction | materials |
|---|---|
| grain, boards or ribs along **v** | `wood_slats` `timber_beam_dark` `garage_wood` `wall_wood_panel` `door_wood_light` `door_wood_dark` `door_painted` `cabinet_wood` `plywood` `metal_corrugated` `roof_tile_clay`, lapped seams of `roof_membrane` |
| grain, boards or ribs along **u** | `wood_panel` `wood_planks_weathered` `wood_deck` `floor_wood_dark` `floor_laminate` `counter_wood` `concrete_board_formed` `shutter_rolling` `metal_brushed` `steel_brushed_clean` `rebar_rust` (ribs across the bar axis v) |
| other | `kerb_*` run along u (joint every metre, scuffs along u); `bike_lane` is worn along v = travel; `alu_panel` and `garage_panel` carry faint drizzle marks that run down (v) from every joint; everything else has no direction |

<!-- auto:world -->
151 materials, 475 MB. T = tintable (Tm = with tint mask), S = stochastic, h = heightScale in mm.

| id | name | m | avg albedo | rough | h | flags | what |
|---|---|---|---|---|---|---|---|
| 0 | `plaster_fine` | 3 | .63 .63 .63 | 0.81 | 1.88 | T S | smooth painted cement render, faint trowel waves |
| 1 | `plaster_medium` | 2 | .60 .60 .60 | 0.89 | 2.1 | T S | float-finished painted render (tarrajeo frotachado) |
| 2 | `plaster_rough` | 2.23 | .57 .57 .57 | 0.91 | 2.35 | T S | rough grained render (tarrajeo graneado), painted |
| 3 | `plaster_weathered` | 3 | .50 .50 .50 | 0.90 | 1.43 | T S | sun-bleached, rain-streaked old paint |
| 4 | `plaster_peeling` | 2.4 | .53 .52 .52 | 0.70 | 14.6 | Tm S | flaking paint over grey render; alpha marks intact paint |
| 5 | `plaster_stained` | 3 | .46 .46 .46 | 0.88 | 1.2 | Tm S | salt, soot and run-off stains on painted render |
| 6 | `stucco_coarse` | 2.8 | .55 .55 .55 | 0.92 | 5.82 | T S | coarse spatter stucco (escarchado) |
| 7 | `concrete_smooth` | 3.2 | .35 .34 .32 | 0.75 | 1.76 | S | fair-faced concrete with air holes |
| 8 | `concrete_board_formed` | 2 | .33 .32 .30 | 0.81 | 4.11 |  | board-marked concrete, horizontal boards ~18 cm |
| 9 | `concrete_panels` | 2.71 | .36 .35 .33 | 0.72 | 1.52 |  | formwork panels 1.35 m with tie holes |
| 10 | `concrete_weathered` | 3.2 | .30 .28 .25 | 0.84 | 2.07 | S | old exposed concrete, patched and streaked |
| 11 | `concrete_block` | 2 | .33 .33 .31 | 0.94 | 9.71 |  | 39x19 cm concrete block, raked cement joints |
| 12 | `brick_red` | 2.8 | .27 .13 .09 | 0.91 | 7.05 |  | orange-red facing brick (caravista), 23x7 cm module |
| 13 | `brick_dark` | 1.9 | .09 .06 .05 | 0.77 | 8.47 |  | dark vitrified brick |
| 14 | `brick_long` | 2.4 | .22 .16 .12 | 0.82 | 12.1 |  | long thin clinker cladding 39x4 cm, warm grey-brown |
| 15 | `brick_painted` | 1.8 | .58 .58 .58 | 0.74 | 7.86 | T | thick masonry paint over old brick |
| 16 | `brick_pandereta` | 2.2 | .34 .19 .13 | 0.93 | 17.3 |  | raw hollow clay brick party wall (ladrillo pandereta 23x12), grooved faces, squeezed-out cement |
| 17 | `stone_clad_grey` | 2 | .22 .21 .20 | 0.82 | 6.54 |  | split-face grey stone strips |
| 18 | `stone_clad_beige` | 2 | .42 .35 .24 | 0.86 | 17.6 |  | rusticated beige stone 40x20 |
| 19 | `marble_white` | 2.4 | .69 .68 .66 | 0.17 | 2.52 |  | polished white marble cladding 120x60 |
| 20 | `granite_black` | 2.4 | .03 .03 .03 | 0.12 | 2.44 |  | polished black granite 60x60 |
| 21 | `granite_grey` | 2.4 | .36 .36 .35 | 0.35 | 3.06 |  | honed grey granite cladding 60x40 |
| 22 | `travertine` | 2.4 | .54 .47 .37 | 0.39 | 2.3 |  | filled travertine 60x40 |
| 23 | `tile_mosaic_small` | 1 | .57 .57 .57 | 0.39 | 2.44 | T | 2.5 cm vitreous mosaic, tone varies tile by tile |
| 24 | `tile_facade_large` | 2.4 | .55 .55 .55 | 0.43 | 2.51 | T | 60x60 porcelain stoneware, cement look |
| 25 | `tile_ceramic_brick` | 2 | .21 .12 .08 | 0.41 | 5.94 |  | glazed brown brick-format ceramic (fachaleta) 24x6 |
| 26 | `wood_slats` | 2 | .21 .10 .05 | 0.63 | 2.74 |  | vertical timber-composite battens 6 cm |
| 27 | `wood_panel` | 2.4 | .24 .13 .06 | 0.48 | 7.6 |  | wood-veneer facade panels 120x60 with open joints |
| 28 | `wood_planks_weathered` | 1.8 | .18 .14 .10 | 0.85 | 7.46 |  | grey-brown sea-weathered horizontal planks |
| 29 | `timber_beam_dark` | 1 | .06 .04 .02 | 0.63 | 6.61 | S | old dark-stained beam, grain vertical (v) |
| 30 | `alu_panel` | 2.4 | .59 .59 .59 | 0.38 | 20.8 | T | painted aluminium composite cassette 120 cm, open joints |
| 31 | `metal_corrugated` | 2 | .40 .40 .39 | 0.55 | 9.9 |  | galvanised corrugated sheet (calamina), ribs along v |
| 32 | `metal_painted` | 2 | .60 .60 .60 | 0.34 | 0.55 | Tm S | enamelled sheet steel, scratches and rust spots; alpha marks paint |
| 33 | `metal_brushed` | 1 | .66 .66 .66 | 0.37 | 0.14 | S | anodised / brushed aluminium, brushing along u |
| 34 | `metal_rust` | 3 | .15 .06 .03 | 0.86 | 1.2 | S | uniform coarse rust |
| 35 | `metal_dark` | 1 | .09 .09 .08 | 0.34 | 0.01 | S | bronze/black anodised window and door profile |
| 36 | `steel_galvanized` | 1 | .47 .48 .48 | 0.43 | 0.4 | S | hot-dip galvanised steel, zinc spangle 8-30 mm, fine scratches |
| 37 | `roof_tile_clay` | 3.2 | .34 .15 .07 | 0.92 | 75.5 |  | barrel clay tile (teja), slope along v |
| 38 | `roof_membrane` | 3 | .15 .14 .13 | 0.90 | 5.89 |  | aged asphalt roll roofing with lapped seams every metre |
| 39 | `roof_gravel` | 2 | .32 .29 .26 | 0.96 | 11 | S | ballast gravel |
| 40 | `roof_pavers` | 2.08 | .40 .25 .18 | 0.94 | 8.61 |  | ladrillo pastelero: 25 cm clay roof pavers in sandy cement, dusty |
| 41 | `roof_concrete_dusty` | 4 | .32 .29 .25 | 0.94 | 4.67 | S | flat-roof screed under desert dust, dried puddle rims |
| 42 | `adobe_brick` | 2.1 | .38 .28 .19 | 0.95 | 30.1 |  | eroded adobe blocks 40x13 in mud mortar |
| 43 | `adobe_plaster` | 3 | .43 .31 .21 | 0.95 | 7.16 | S | hand-smoothed mud plaster, hairline shrinkage cracks |
| 44 | `shutter_rolling` | 1.9 | .48 .47 .47 | 0.57 | 8 | Tm | roller shutter slats 6.3 cm, painted, rust freckles; alpha marks paint |
| 45 | `garage_panel` | 2 | .59 .59 .59 | 0.42 | 16 | T | sectional garage door, embossed cassettes 50 cm |
| 46 | `garage_wood` | 2 | .15 .07 .04 | 0.46 | 13.1 |  | varnished tongue-and-groove boards 10 cm (machihembrado), vertical |
| 47 | `iron_painted` | 1 | .53 .53 .53 | 0.39 | 0.66 | Tm S | brush-painted wrought iron, runs, chips and rust; alpha marks paint |
| 48 | `asphalt_new` | 3 | .06 .06 .06 | 0.85 | 2.36 | S | recent dense asphalt, dark binder still on the stones |
| 49 | `asphalt_worn` | 3 | .22 .22 .21 | 0.89 | 6.54 | S | sun-greyed polished Lima street asphalt with dust in the pores |
| 50 | `asphalt_patched` | 4 | .21 .21 .20 | 0.89 | 7.19 |  | patchwork street: overlapping generations of trench and pothole repairs, tar seams |
| 51 | `asphalt_cracked` | 3.4 | .21 .21 .20 | 0.90 | 9.79 | S | alligator cracking, dust and sand in the cracks |
| 52 | `concrete_road` | 4 | .28 .27 .25 | 0.87 | 6.49 |  | cast concrete road, 4 m bay, tar-poured joints |
| 53 | `sidewalk_slab` | 3 | .43 .41 .37 | 0.84 | 8.25 |  | concrete footpath, light broom finish walked smooth, 1 m bays with tooled edges |
| 54 | `sidewalk_slab_old` | 4 | .34 .33 .29 | 0.91 | 23.2 |  | old footpath: settled 1 m slabs, cracks, chipped joints, stains |
| 55 | `sidewalk_scored` | 2 | .39 .38 .34 | 0.85 | 9.76 |  | cement footpath rolled into 20 cm squares (bruna 20x20) |
| 56 | `pavers_grey` | 2 | .27 .24 .21 | 0.92 | 9.15 |  | 20x10 concrete block paving (adoquin), sand joints |
| 57 | `pavers_red` | 2 | .25 .19 .18 | 0.92 | 9.19 |  | 20x10 red-pigmented concrete paving, faded to a dusty pink |
| 58 | `pavers_herringbone` | 2.4 | .24 .19 .18 | 0.89 | 6.57 |  | 20x10 block pavers laid herringbone, faded red and brown-grey mixed |
| 59 | `plaza_granite` | 2.4 | .30 .29 .28 | 0.81 | 6.87 |  | flamed granite plaza slabs 60x30, dark and light mixed |
| 60 | `cobble` | 2 | .22 .20 .17 | 0.72 | 32.9 |  | rounded stone setts (canto rodado / adoquin de piedra) |
| 61 | `kerb_concrete` | 2 | .38 .37 .34 | 0.85 | 12.5 |  | precast kerb, 1 m units along u, tyre scuffs and chips |
| 62 | `kerb_yellow` | 2 | .49 .30 .06 | 0.66 | 9.46 |  | no-parking kerb: thick yellow traffic paint, flaked and tyre-blackened |
| 63 | `tactile_yellow` | 1.2 | .50 .32 .06 | 0.86 | 10.9 |  | tactile warning tile 40x40 with 7x7 truncated domes, yellow |
| 64 | `grass_lawn` | 2.4 | .08 .13 .03 | 0.77 | 3.15 | S | watered park lawn, coarse gramon americano, some clover and thatch |
| 65 | `grass_dry` | 2.4 | .18 .15 .07 | 0.96 | 6.75 | S | thirsty lawn: straw thatch, soil showing |
| 66 | `grass_wild` | 3 | .13 .13 .05 | 0.92 | 11.7 | S | unmown verge: weeds, twigs, litter, bare soil |
| 67 | `soil` | 2.4 | .12 .09 .06 | 0.98 | 25.1 | S | irrigated garden soil, crumbly |
| 68 | `mulch` | 2.2 | .10 .07 .04 | 0.93 | 7.05 | S | shredded bark mulch in planters |
| 69 | `gravel` | 2.4 | .26 .24 .20 | 0.96 | 8.95 | S | crushed-stone path (confitillo) 5-20 mm |
| 70 | `sand` | 3.5 | .29 .24 .17 | 0.96 | 33.2 | S | dry grey-brown beach sand, trampled |
| 71 | `sand_wet` | 3 | .12 .10 .07 | 0.36 | 3.56 | S | wave-packed wet sand, darker, faint swash marks |
| 72 | `pebbles` | 3.2 | .22 .21 .19 | 0.86 | 53.1 | S | Costa Verde beach cobbles, rounded grey stones 2-15 cm, salt-dry |
| 73 | `pebbles_wet` | 3.2 | .09 .08 .08 | 0.36 | 53.1 | S | the same cobbles in the wash: dark, saturated, glossy |
| 74 | `cliff_conglomerate` | 4 | .28 .24 .18 | 0.89 | 85.1 |  | Lima sea-cliff conglomerate: rounded cobbles 2-25 cm in sandy matrix, dust on every ledge (v = down) |
| 75 | `cliff_dirt` | 3.6 | .29 .24 .17 | 0.96 | 30.7 | S | crumbling sandy cliff face and scree with small stones (v = down) |
| 76 | `cliff_vegetated` | 2.6 | .07 .09 .03 | 0.69 | 185 | S | creeper-covered slope (campanilla-like heart leaves), shadowed gaps, a few dry leaves |
| 77 | `rubber_playground` | 2 | .42 .42 .42 | 0.92 | 1.73 | T S | poured EPDM rubber granulate (2-4 mm) |
| 78 | `court_green` | 3 | .05 .13 .08 | 0.75 | 0.93 | S | acrylic sports-court coating, green, scuffed and rubbed thin |
| 79 | `court_red` | 3 | .20 .07 .05 | 0.75 | 0.94 | S | acrylic sports-court coating, brick red, scuffed and rubbed thin |
| 80 | `bike_lane` | 3 | .09 .16 .11 | 0.75 | 4.23 | S | green cycle-lane paint on worn asphalt, rubbed off the stones in tracks (v = travel) |
| 81 | `parking_asphalt` | 4 | .19 .18 .17 | 0.88 | 7.02 | S | car-park asphalt: sealed, oil-dripped, tyre-polished |
| 82 | `lot_concrete` | 3.6 | .30 .29 .26 | 0.92 | 5.33 | S | rough open-air slab of empty lots and yards |
| 83 | `lot_tile` | 2.4 | .42 .33 .25 | 0.61 | 5.17 |  | 30x30 outdoor ceramic tile, textured beige, grey grout |
| 84 | `floor_parquet_oak` | 1.92 | .25 .13 .06 | 0.36 | 1.13 |  | varnished mosaic parquet, 24 cm squares of 5 fingers (damero) |
| 85 | `floor_parquet_herringbone` | 3.4 | .26 .15 .08 | 0.37 | 3.04 |  | oak herringbone parquet, waxed |
| 86 | `floor_laminate` | 1.7 | .35 .25 .16 | 0.41 | 0.68 |  | wood-look laminate planks, u = plank direction |
| 87 | `floor_wood_dark` | 2.03 | .10 .05 .03 | 0.46 | 1.44 |  | old dark strip floor, u = board direction |
| 88 | `floor_tile_white` | 1.8 | .64 .63 .61 | 0.16 | 1.58 |  | 45 cm glazed white ceramic, faint grey clouding, dirty grout |
| 89 | `floor_tile_beige` | 2 | .53 .44 .34 | 0.22 | 1.8 |  | 40 cm beige marble-look ceramic |
| 90 | `floor_tile_checker` | 2.4 | .30 .29 .27 | 0.27 | 1.44 |  | 30 cm black and white checker, worn |
| 91 | `floor_tile_hydraulic` | 1.6 | .38 .31 .24 | 0.41 | 0.86 |  | 20 cm hydraulic cement tile, original star-and-quatrefoil print, foot-worn |
| 92 | `floor_terrazzo` | 1.6 | .40 .37 .32 | 0.26 | 1.37 |  | 40 cm ground terrazzo tile, dark and ochre marble chips in grey cement |
| 93 | `floor_marble` | 2.4 | .60 .52 .42 | 0.13 | 1.5 |  | 60 cm polished cream marble |
| 94 | `floor_concrete_polished` | 3 | .21 .21 .20 | 0.34 | 2.44 | S | power-floated sealed concrete |
| 95 | `floor_carpet_grey` | 1.5 | .15 .15 .15 | 0.99 | 2.29 | S | grey cut-pile office carpet |
| 96 | `floor_carpet_red` | 1.5 | .21 .03 .02 | 0.99 | 2.43 | S | worn oxblood hall carpet |
| 97 | `floor_vinyl` | 2 | .44 .37 .30 | 0.39 | 1.31 | S | speckled beige sheet vinyl |
| 98 | `wall_paint` | 2 | .70 .70 .70 | 0.78 | 1.29 | T S | emulsion over skimmed plaster, fine roller stipple |
| 99 | `wall_paint_orange_peel` | 1.6 | .69 .69 .69 | 0.78 | 1.47 | T S | orange-peel sprayed wall texture |
| 100 | `wallpaper_a` | 1.06 | .30 .23 .15 | 0.70 | 0.29 |  | 1970s interlocking discs, mustard / brown / olive (original pattern), 53 cm rolls |
| 101 | `wallpaper_b` | 1.06 | .52 .51 .42 | 0.74 | 0.29 |  | trailing botanical print: slender sage leaves, coral blossom on pale green-cream (original drawing) |
| 102 | `wallpaper_c` | 1.06 | .50 .49 .44 | 0.70 | 0.28 |  | fine stripes with small lozenges, dusty blue and cream (original) |
| 103 | `wall_tile_subway` | 1.2 | .69 .68 .66 | 0.16 | 2.66 |  | 15x7.5 cm white metro tile, bevelled, uneven glaze |
| 104 | `wall_tile_kitchen` | 1.2 | .67 .61 .53 | 0.15 | 2.13 |  | 20x30 cm cream wall tile, straight joints |
| 105 | `wall_tile_blue` | 1 | .05 .14 .22 | 0.16 | 3.39 |  | 10 cm hand-glazed cobalt/teal tile, tone varies |
| 106 | `wall_wood_panel` | 1.8 | .15 .08 .04 | 0.35 | 5.44 |  | walnut-veneer wainscot, 15 cm boards with V-grooves, vertical |
| 107 | `wall_brick_interior` | 2 | .58 .58 .58 | 0.74 | 10 | T | white-painted old brick |
| 108 | `ceiling_paint` | 2.4 | .75 .75 .75 | 0.90 | 1.83 | T S | flat white ceiling paint, faint trowel shadows |
| 109 | `ceiling_tile_acoustic` | 2.44 | .66 .65 .62 | 0.90 | 9.56 |  | 61 cm lay-in mineral-fibre tile, fissures and pinholes, white T-grid |
| 110 | `ceiling_concrete` | 1.805 | .33 .32 .30 | 0.82 | 1.6 | S | bare slab soffit, formwork marks |
| 111 | `door_wood_light` | 1.83 | .36 .21 .11 | 0.39 | 0.42 | S | clear-lacquered cedar/oak veneer, grain along v |
| 112 | `door_wood_dark` | 1.8 | .09 .04 .02 | 0.29 | 1.56 | S | dark varnished mahogany-stained veneer, grain along v |
| 113 | `door_painted` | 1 | .64 .63 .63 | 0.31 | 0.92 | Tm S | brush-painted panel door enamel, chips to primer; alpha marks paint, brush marks along v |
| 114 | `counter_granite` | 0.9 | .20 .16 .12 | 0.10 | 0.16 | S | polished granite worktop, brown-grey crystals |
| 115 | `counter_marble` | 1.4 | .70 .68 .65 | 0.14 | 0.16 | S | polished white marble worktop, grey veins, no joints |
| 116 | `counter_wood` | 1.2 | .31 .17 .08 | 0.44 | 0.17 |  | oiled butcher-block worktop |
| 117 | `cabinet_white` | 0.8 | .75 .75 .75 | 0.40 | 0.05 | T S | matt white melamine |
| 118 | `cabinet_wood` | 1 | .27 .18 .11 | 0.45 | 0.05 | S | wood-grain melamine, grain along v |
| 119 | `steel_brushed_clean` | 0.8 | .60 .59 .58 | 0.29 | 0.11 | S | brushed stainless steel, brushing along u, faint fingerprints |
| 120 | `fabric_curtain` | 0.582 | .56 .56 .56 | 0.88 | 0.06 | T S | plain-weave curtain cotton |
| 121 | `fabric_linen` | 0.542 | .52 .52 .52 | 0.93 | 0.16 | T S | slubby upholstery linen |
| 122 | `fabric_velvet` | 0.568 | .42 .42 .42 | 0.80 | 0.29 | T S | short-pile velvet |
| 123 | `leather_brown` | 0.8 | .14 .06 .03 | 0.55 | 1.19 | S | saddle-brown leather, rubbed grain |
| 124 | `leather_black` | 0.7 | .02 .02 .02 | 0.46 | 0.15 | S | black leather, creased |
| 125 | `rug_a` | 1.6 | .26 .17 .10 | 1.00 | 0.68 |  | hand-knotted wool: stepped lozenge bands, oxblood / ochre / indigo (original design), 1.6 m repeat |
| 126 | `rug_b` | 1.8 | .28 .24 .19 | 1.00 | 3.64 |  | tufted modern rug: overlapping arcs, charcoal / sand / teal with an aji-yellow accent (original) |
| 127 | `rug_c` | 1.6 | .31 .27 .21 | 0.98 | 0.38 |  | flat-woven alpaca stripes in undyed greys and browns with pick-up dashes (original) |
| 128 | `plastic_white` | 0.6 | .70 .70 .70 | 0.50 | 0.15 | T S | moulded matt plastic, fine spark-eroded texture, light scratches |
| 129 | `plastic_dark` | 0.6 | .03 .03 .03 | 0.53 | 0.14 | S | dark grey moulded plastic, scuffed |
| 130 | `rubber_black` | 0.75 | .02 .02 .02 | 0.82 | 0.54 | S | black rubber, dusty mottling |
| 131 | `ceramic_white` | 1 | .81 .81 .81 | 0.07 | 0.57 | T S | glazed sanitary ware |
| 132 | `brass` | 0.8 | .70 .54 .24 | 0.30 | 0.29 | S | aged brass, hand-polished |
| 133 | `concrete_broken` | 1.2 | .31 .28 .24 | 0.94 | 34.3 | S | fracture face of concrete: torn mortar, exposed 5-25 mm aggregate |
| 134 | `brick_broken` | 1.8 | .27 .15 .10 | 0.95 | 54.5 |  | smashed and spalled red brick wall |
| 135 | `plaster_broken` | 1.85 | .40 .34 .29 | 0.93 | 19.8 |  | plaster fallen off brick |
| 136 | `rebar_rust` | 0.2 | .16 .07 .04 | 0.87 | 1.23 |  | rusted ribbed reinforcing bar: ribs every 8 mm along v |
| 137 | `wood_splintered` | 0.6 | .34 .23 .14 | 0.94 | 19.7 | S | torn timber: long pale splinters along v |
| 138 | `soot` | 2.4 | .08 .08 .07 | 0.94 | 12.6 | S | fire-blackened plaster, sooty bloom and flaked patches |
| 139 | `glass_shattered` | 0.8 | .62 .68 .66 | 0.20 | 0.14 | opacity | crazed tempered glass, 5-13 mm dice between long running cracks; alpha = how much the cracks hide what is behind |
| 140 | `pool_tile` | 1 | .24 .43 .48 | 0.31 | 1.6 |  | 2.5 cm glass-mosaic pool lining, aqua mix |
| 141 | `wood_deck` | 1.8 | .22 .15 .10 | 0.80 | 9.26 |  | weathered hardwood deck boards, u = board direction |
| 142 | `turf_synthetic` | 2.4 | .06 .12 .03 | 0.66 | 2 | S | five-a-side artificial turf with rubber crumb |
| 143 | `adobe_librero` | 2.4 | .33 .25 .17 | 0.95 | 44.3 |  | huaca "bookshelf" adobe: small hand-made bricks set upright with open gaps |
| 144 | `mosaic_trencadis` | 1.6 | .43 .41 .38 | 0.34 | 3.29 |  | broken-tile seafront mosaic, sea blues, white, ochre and red shards (original pattern) |
| 145 | `estera_reed` | 1.2 | .34 .26 .15 | 0.88 | 6.23 |  | woven cane matting (estera) of informal fences and roofs |
| 146 | `hedge_leaves` | 1.2 | .05 .09 .02 | 0.62 | 148 | S | clipped ficus/myrtle hedge face, small glossy leaves |
| 147 | `glass_block` | 1.2 | .35 .40 .39 | 0.20 | 7.98 |  | 19 cm glass blocks in white cement, wavy faces |
| 148 | `plywood` | 2.44 | .40 .27 .15 | 0.83 | 6.27 |  | construction plywood sheet 2.44 m, cup marks, grain along v |
| 149 | `awning_canvas` | 0.8 | .52 .52 .52 | 0.90 | 0.09 | T S | woven acrylic awning and umbrella cloth, sun-faded, dusty |
| 150 | `cardboard` | 0.8 | .36 .24 .13 | 0.88 | 0.16 | S | brown corrugated carton |
<!-- /auto:world -->

## 3. Decals

One decal covers the whole square texture, stretched to `size` metres (non-square sizes are normal). Looking straight at the surface, u runs right and v runs down.

| field | meaning |
|---|---|
| `id`, `name`, `file`, `bytes`, `desc` | as above |
| `kind` | group name for picking a random variant |
| `size` | `[w, h]` real size in metres along u and v. Scaling by 0.8 to 1.25 is fine, except posters, manholes, drains, bullet holes and lettering |
| `blend` | `alpha`, `multiply` or `wet`, see below |
| `surface` | `wall`, `ground` or `any` |
| `tile` | `""`, `"u"` or `"v"`: the axis along which copies join without a seam (repeat addressing on that axis, clamp on the other) |
| `open` | sides (`t b l r`) that are not faded out because they belong against something: `t` = the ledge, pipe or railing above, `b` = the ground line, wall foot or vent. All other sides end in alpha 0 (the outermost 4 texels decode to 0, so clamp addressing leaves no line) |
| `rotate` | `free`; `none` = v must point down (walls) or `b` towards the wall (`dirt_edge_b`); `travel` = v = 0 lies ahead in the direction of travel; `grain` = v follows the wood grain |
| `mirror` | false when it carries lettering or a handed drawing. A mirrored `footprint` is the right foot |
| `wAlbedo`, `wNormal`, `wRough` | how far the decal replaces colour, normal and roughness of the surface where alpha = 1 |
| `tintable` | road paint: near-white, multiply by a colour (yellow `1, 0.62, 0.12`) |
| `avgAlbedo`, `avgRough`, `coverage` | alpha-weighted means, mean alpha |
| `heightScale`, `heightZero` | `h = (orm.a - heightZero) * heightScale` metres above (+) or below (-) the surface |

Colour is **not** premultiplied and is bled outwards under transparent texels, so mips and bilinear filtering have no dark fringe.

```wgsl
let d = albedoTex;  let a = d.a * fade;                  // fade: angle, distance, lifetime
// blend "alpha"
base.albedo = mix(base.albedo, d.rgb * tint, a * wAlbedo);
// blend "multiply"  (stains, oil, soot, skids, footprints; works on every ground colour)
base.albedo *= 1.0 - (a * wAlbedo) * (1.0 - d.rgb);
// both
base.rough = mix(base.rough, orm.g, a * wRough);
base.metal = mix(base.metal, orm.b, a * wAlbedo);
base.ao    = mix(base.ao, orm.r, a);
base.n.xy  = mix(base.n.xy, dec.n.xy, a * wNormal);      // tangent space, then renormalise
// blend "wet": alpha is a water depth, r = amount of rain water 0..1. rgb is meaningless
let t    = mix(0.95, 0.40, r);
let damp = smoothstep(t - 0.28, t - 0.10, a);            // albedo *= 1 - 0.45*damp, rough *= 1 - 0.55*damp
let pool = smoothstep(t, t + 0.15, a);                   // rough = 0.04, normal = plane (+ ripples), reflect
```

A renderer without a multiply pass may draw `multiply` decals as `alpha`; they get a little lighter on dark ground.
Alpha of dirt, oil and rust is soft by design, do not alpha-test it. Bullet, crack, manhole, drain and patch decals have relief: `orm.a` can drive parallax.

<!-- auto:decals -->
75 decals, 59 MB.

| id | name | kind | size m | blend | surface | tile / open / rotate | wA wN wR | what |
|---|---|---|---|---|---|---|---|---|
| 0 | `leak_streak_a` | leak | 1.2 x 1.5 | multiply | wall | - / t / none | 1 1 1 | run-off curtain under a ledge or parapet; top edge = drip line |
| 1 | `leak_streak_b` | leak | 1 x 2 | multiply | wall | - / t / none | 1 1 1 | long sparse soot streaks under a window sill |
| 2 | `leak_streak_c` | leak | 0.4 x 1.8 | multiply | wall | - / t / none | 1 1 1 | single dark run from a pipe, scupper or air-conditioner |
| 3 | `leak_streak_d` | leak | 2.4 x 1.2 | multiply | wall | u / t / none | 1 1 1 | continuous grime band under a roof slab; tiles along u |
| 4 | `rust_streak_a` | rust | 0.25 x 1.2 | alpha | wall | - / t / none | 1 0 1 | rust run from one bolt or bracket |
| 5 | `rust_streak_b` | rust | 1.5 x 1.2 | alpha | wall | - / t / none | 1 0 1 | row of rust runs under a railing |
| 6 | `rust_streak_c` | rust | 0.6 x 1.4 | alpha | wall | - / - / none | 1 0.2 1 | broad rust bloom below corroded rebar or a vent grille |
| 7 | `stain_a` | stain | 1.4 x 1.1 | multiply | any | - / - / free | 1 1 1 | dried damp patch with tide rings |
| 8 | `stain_b` | stain | 0.9 x 1.6 | multiply | wall | - / b / none | 1 1 1 | greasy soot above a kitchen vent; v=1 is the vent |
| 9 | `stain_c` | stain | 2 x 0.9 | alpha | wall | u / b / none | 1 0.35 1 | rising damp and salt bloom from the ground; v=1 is the ground line, tiles along u |
| 10 | `stain_d` | stain | 1.6 x 1.6 | multiply | ground | - / - / free | 1 1 1 | mixed old drink, dirt and shoe stains on paving |
| 11 | `crack_a` | crack | 1.6 x 1.6 | alpha | wall | - / - / free | 1 1 1 | settlement crack running diagonally through render |
| 12 | `crack_b` | crack | 1.2 x 1.2 | alpha | wall | - / - / free | 1 1 1 | star of hairline cracks with a fallen flake of plaster |
| 13 | `crack_c` | crack | 1 x 1.8 | alpha | wall | - / - / none | 1 1 1 | crack climbing from an opening corner; v=1 end is widest |
| 14 | `crack_d` | crack | 1.5 x 1.5 | alpha | any | - / - / free | 1 1 1 | map cracking in old concrete or render |
| 15 | `asphalt_patch_a` | asphalt_patch | 1.6 x 1.2 | alpha | ground | - / - / free | 1 1 1 | square-cut patch, newer darker asphalt, tar-sealed edge |
| 16 | `asphalt_patch_b` | asphalt_patch | 1.2 x 3.2 | alpha | ground | - / - / free | 1 1 1 | utility trench reinstatement, tar band both sides; long axis v |
| 17 | `asphalt_patch_c` | asphalt_patch | 1.1 x 1.1 | alpha | ground | - / - / free | 1 1 1 | shovelled pothole fill, irregular, crumbling rim with loose stones |
| 18 | `asphalt_crack_a` | asphalt_crack | 0.5 x 3 | alpha | ground | - / - / free | 1 1 1 | longitudinal crack with ravelled edge; long axis v |
| 19 | `asphalt_crack_b` | asphalt_crack | 1.7 x 1.7 | alpha | ground | - / - / free | 1 1 1 | alligator-cracked wheel-track patch |
| 20 | `asphalt_crack_c` | asphalt_crack | 3 x 0.7 | alpha | ground | - / - / free | 1 1 1 | tar-banded (poured sealant) transverse crack; long axis u |
| 21 | `oil_a` | oil | 1 x 1 | multiply | ground | - / - / free | 1 0 1 | engine-drip stain of a parking bay |
| 22 | `oil_b` | oil | 0.7 x 2.6 | multiply | ground | - / - / free | 1 0 1 | trail of oil drips along the travel direction (v) |
| 23 | `oil_c` | oil | 1.8 x 1.5 | multiply | ground | - / - / free | 1 0 1 | large old spill, swept with sawdust, tide edge |
| 24 | `puddle_mask_a` | puddle_mask | 3 x 2.2 | wet | ground | - / - / free | 0 1 1 | water depth mask: alpha 1 = deepest; threshold by rain amount |
| 25 | `puddle_mask_b` | puddle_mask | 1.6 x 1.4 | wet | ground | - / - / free | 0 1 1 | small puddle depth mask |
| 26 | `puddle_mask_c` | puddle_mask | 1 x 4 | wet | ground | - / - / free | 0 1 1 | gutter puddle depth mask, long axis v (along the kerb) |
| 27 | `tyre_skid_a` | tyre_skid | 0.3 x 3 | multiply | ground | v / - / free | 1 0 1 | straight locked-wheel skid, one tyre; tiles along v |
| 28 | `tyre_skid_b` | tyre_skid | 2.2 x 3.4 | multiply | ground | - / - / free | 1 0 1 | pair of curved burn-out marks fading out |
| 29 | `dirt_edge_a` | dirt_edge | 2.4 x 0.6 | alpha | wall | u / b / none | 1 0 1 | splash-back dirt at the foot of a wall; v=1 is the ground line, tiles along u |
| 30 | `dirt_edge_b` | dirt_edge | 2.4 x 0.7 | alpha | ground | u / b / none | 1 0.8 1 | dust, grit and leaf crumbs gathered along a wall or kerb; v=1 touches the wall, tiles along u |
| 31 | `moss_a` | moss | 0.9 x 0.9 | alpha | any | - / - / free | 1 1 1 | cushion moss and algae patch |
| 32 | `moss_b` | moss | 1.6 x 0.25 | alpha | any | u / - / free | 1 1 1 | moss line for joints and gutters; tiles along u |
| 33 | `gum_spots` | gum | 1.2 x 1.2 | alpha | ground | - / - / free | 1 1 1 | trodden chewing gum, old and black to fresh and grey |
| 34 | `bullet_concrete` | bullet | 0.16 x 0.16 | alpha | any | - / - / free | 1 1 1 | conical spall in render or concrete: broken facets, crushed pale centre, hairline cracks, dust halo |
| 35 | `bullet_metal` | bullet | 0.09 x 0.09 | alpha | any | - / - / free | 1 1 1 | punched sheet metal: clean dark hole, bright torn lip, dished steel, paint chipped off in flakes |
| 36 | `bullet_glass` | bullet | 0.32 x 0.32 | alpha | any | - / - / free | 1 1 1 | laminated glass hit: hole, white crush zone, radial and ring cracks |
| 37 | `bullet_wood` | bullet | 0.11 x 0.11 | alpha | any | - / - / grain | 1 1 1 | hole in timber with torn fibres along the grain (v) |
| 38 | `scorch_a` | scorch | 3 x 3 | multiply | any | - / - / free | 1 0 1 | explosion scorch, radial soot rays |
| 39 | `scorch_b` | scorch | 1.2 x 1.2 | multiply | any | - / - / free | 1 0 1 | small fire or firework burn |
| 40 | `blood_a` | blood | 0.9 x 0.9 | alpha | any | - / - / free | 1 1 1 | spatter with directional satellites |
| 41 | `blood_b` | blood | 0.7 x 1.2 | alpha | wall | - / - / none | 1 1 1 | smear on a wall with runs |
| 42 | `blood_c` | blood | 1.1 x 1 | alpha | ground | - / - / free | 1 1 1 | pool, glossy, darker towards the middle |
| 43 | `graffiti_a` | graffiti | 3.4 x 1.8 | alpha | wall | - / - / none, no mirror | 1 1 1 | throw-up GARUA, sea-green fade, black line, coral block |
| 44 | `graffiti_b` | graffiti | 2 x 1.2 | alpha | wall | - / - / none, no mirror | 1 1 1 | cluster of marker and spray tags (MILKA with ears, TEO, B-19, wave) |
| 45 | `graffiti_c` | graffiti | 3.8 x 1.2 | alpha | wall | - / - / none, no mirror | 1 1 1 | protest slogan EL ACANTILADO / NO SE VENDE, red spray with drips |
| 46 | `graffiti_d` | graffiti | 3 x 1.1 | alpha | wall | - / - / none, no mirror | 1 1 1 | BETO / DONDE ESTAS? in blue, story graffiti |
| 47 | `graffiti_e` | graffiti | 4.2 x 2.1 | alpha | wall | - / - / none, no mirror | 1 1 1 | piece SALITRE: orange to violet, blocked, arrows and cloud |
| 48 | `graffiti_f` | graffiti | 1 x 1.2 | alpha | wall | - / - / none, no mirror | 1 1 1 | two-layer stencil of a sitting cat over an aji-yellow disc, MILKA |
| 49 | `graffiti_g` | graffiti | 2 x 2 | alpha | wall | - / - / none, no mirror | 1 1 1 | character: pelican in a knitted chullo hat, spray lines and flat fills (original) |
| 50 | `graffiti_h` | graffiti | 3.4 x 2.2 | alpha | wall | - / - / none, no mirror | 1 1 1 | mural fragment: striped sun, cliff bands and scalloped waves in flat brush paint (original) |
| 51 | `poster_a` | poster | 0.42 x 0.594 | alpha | wall | - / - / none, no mirror | 1 1 1 | fluorescent chicha gig poster: GRAN TONAZO, Yeny Relampago y su Orquesta Neon |
| 52 | `poster_b` | poster | 0.297 x 0.42 | alpha | wall | - / - / none, no mirror | 1 1 1 | photocopied lost-cat notice: MILKA, grey and white, Parque Kennedy |
| 53 | `poster_c` | poster | 0.297 x 0.42 | alpha | wall | - / - / none, no mirror | 1 1 1 | SE ALQUILA DEPARTAMENTO with tear-off phone strips, some gone |
| 54 | `poster_d` | poster | 0.42 x 0.594 | alpha | wall | - / - / none, no mirror | 1 1 1 | tandem paragliding advert of Teo Zarate: canopy over the cliffs at dusk |
| 55 | `poster_e` | poster | 0.42 x 0.594 | alpha | wall | - / - / none, no mirror | 1 1 1 | neighbours' assembly against the Farallon tower, two-colour block print |
| 56 | `poster_f` | poster | 0.42 x 0.594 | alpha | wall | - / - / none, no mirror | 1 1 1 | GRAN POLLADA BAILABLE for the roof of a bodega (invented) |
| 57 | `poster_g` | poster | 0.42 x 0.594 | alpha | wall | - / - / none, no mirror | 1 1 1 | open-air film nights on the malecon, minimalist moon, beam and waves |
| 58 | `poster_h` | poster | 0.297 x 0.42 | alpha | wall | - / - / none, no mirror | 1 1 1 | missing-person notice: Beto Huaman, photocopy |
| 59 | `manhole_a` | manhole | 0.9 x 0.9 | alpha | ground | - / - / free, no mirror | 1 1 1 | round cast-iron sewer cover (DESAGUE, original casting) in a cracked concrete collar |
| 60 | `manhole_b` | manhole | 0.8 x 0.6 | alpha | ground | - / - / free, no mirror | 1 1 1 | pavement water-meter box: concrete frame, steel-edged concrete lid with AGUA, lifting hole |
| 61 | `drain` | drain | 0.72 x 0.44 | alpha | ground | - / - / free | 1 1 1 | welded flat-bar gully grate in an angle-iron frame, mortar bed, leaves in the pit (own drawing) |
| 62 | `arrow_straight` | road_paint | 0.75 x 5 | alpha | ground | - / - / travel, tintable | 1 0.5 1 | lane arrow, travel towards v=0; thermoplastic white, worn |
| 63 | `arrow_left` | road_paint | 1.5 x 5 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | lane arrow, travel towards v=0; thermoplastic white, worn |
| 64 | `arrow_right` | road_paint | 1.5 x 5 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | lane arrow, travel towards v=0; thermoplastic white, worn |
| 65 | `arrow_straight_right` | road_paint | 1.5 x 5 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | lane arrow, travel towards v=0; thermoplastic white, worn |
| 66 | `arrow_straight_left` | road_paint | 1.5 x 5 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | lane arrow, travel towards v=0; thermoplastic white, worn |
| 67 | `text_pare` | road_paint | 2.4 x 2 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | PARE (stop) lettering, read when travelling towards v=0 |
| 68 | `text_30` | road_paint | 1.6 x 2 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | 30 speed numerals |
| 69 | `bike_symbol` | road_paint | 1.2 x 2.2 | alpha | ground | - / - / travel, no mirror, tintable | 1 0.5 1 | cycle-lane bicycle and double chevron (original drawing) |
| 70 | `leaf_litter_a` | leaf_litter | 1.6 x 1.6 | alpha | ground | - / - / free | 1 1 1 | scattered dry ficus and tipa leaves |
| 71 | `leaf_litter_b` | leaf_litter | 1.6 x 1.6 | alpha | ground | - / - / free | 1 1 1 | dense drift of small leaves and yellow petals |
| 72 | `sand_drift` | sand | 2.4 x 2 | alpha | ground | - / - / free | 1 1 1 | wind-blown beach sand tongue |
| 73 | `footprint` | footprint | 0.18 x 0.36 | multiply | ground | - / - / travel | 1 1 1 | one left shoe sole (mirror u for the right); toe towards v=0; use as dust, wet or sand print |
| 74 | `water_splash` | water | 1.4 x 1.4 | wet | ground | - / - / free | 0 1 1 | fresh splash: wet star with satellite drops |
<!-- /auto:decals -->

## 4. Environment files

Raw GBIN, uncompressed texels:

```
meta   = { kind:"raw", name, format:"rgba8unorm"|"r8unorm", dimension:"2d"|"2d-array"|"3d",
           width, height, layers, mips, channels, ...extras }
arrays = "mip.<i>"  u8, tightly packed: [z or layer][row, v down][column][channel]
```

Mip sizes halve in x and y, for `3d` also in z; an array keeps its layer count. Everything tiles in x and y, the `3d` ones also in z. All values are linear, not sRGB.

```ts
export async function loadRaw(dev: GPUDevice, url: string) {
  const g = await loadGBin(url), m = g.meta, bpp = m.format === 'r8unorm' ? 1 : 4;
  const t = dev.createTexture({ format: m.format, dimension: m.dimension === '3d' ? '3d' : '2d', mipLevelCount: m.mips,
    size: [m.width, m.height, m.layers], usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  for (let i = 0; i < m.mips; i++) {
    const w = Math.max(1, m.width >> i), h = Math.max(1, m.height >> i), l = m.dimension === '3d' ? Math.max(1, m.layers >> i) : m.layers;
    dev.queue.writeTexture({ texture: t, mipLevel: i }, g.arr['mip.' + i], { bytesPerRow: w * bpp, rowsPerImage: h }, [w, h, l]);
  }
  return t;   // view dimension: "2d", "2d-array" or "3d" = m.dimension
}
```

<!-- auto:env -->
| file | format | size | mips | channels |
|---|---|---|---|---|
| `caustics.gbin` | r8unorm 2d-array | 256 x 256 x 64 | 5 | r: light multiplier = r*r*maxValue, mean 1; frames loop, blend frame f and f+1 (mod layers) (metres 2.4, fps 10.0, seconds 6.4, maxValue 6.0) |
| `foam.gbin` | rgba8unorm 2d | 512 x 512 | 8 | r = lace threshold field (uniform histogram: coverage a <- smoothstep(1-a-w,1-a+w,r), w~0.09), g = second finer field for churned foam, b = bubble brightness, a = height for normals (metres 2.0) |
| `noise_blue_128.gbin` | rgba8unorm 2d | 128 x 128 | 1 | 4 independent void-and-cluster blue noises, uniform histogram |
| `noise_curl.gbin` | rgba8unorm 2d | 256 x 256 | 5 | rg = divergence-free flow (x right, y down), 2-14 cycles per tile; ba = same, 7-44 cycles; value*2-1, /v/=1 at the 99.7th percentile |
| `noise_curl_3d.gbin` | rgba8unorm 3d | 64 x 64 x 64 | 4 | rgb = divergence-free flow along (x,y,z)=(column,row,slice), value*2-1; a = scalar turbulence 0..1 |
| `noise_macro.gbin` | rgba8unorm 2d | 512 x 512 | 8 | r soft blotches, g dirt clouds (uniform histogram), b vertical run-off streaks (v = down), a fine grain (uniform) |
| `noise_perlin_worley_128_3d.gbin` | rgba8unorm 3d | 128 x 128 x 128 | 4 | r Perlin-Worley (4 cells), g Worley fbm 8/16/32, b Worley fbm 16/32/64, a Worley fbm 32/64 cells per tile |
| `noise_worley_32_3d.gbin` | rgba8unorm 3d | 32 x 32 x 32 | 3 | r,g,b Worley fbm of rising frequency (cloud edge erosion, smoke detail), a Perlin fbm |
| `stars.gbin` | arrays dir f32 x3, mag f32, rgba u8 x4 | 9700 stars | - | see below |
| `water_normal.gbin` | rgba8unorm 2d | 512 x 512 | 7 | rg = normal xy (OpenGL, +x right, +y towards v=0; n = t*2-1), b = height ((b-0.5)*heightScale m), a = sqrt of the slope variance lost in this mip (variance = a*a*varianceScale, add to roughness^2 lobe) (metres 3.0, heightScale 0.069, varianceScale 0.12) |
<!-- /auto:env -->

Recipes

* `noise_blue_128`: four independent fields. Animate with `fract(t + 0.61803399 * frame)`.
* `noise_perlin_worley_128_3d`: cloud shape, `remap(r, 1 - (g*0.625 + b*0.25 + a*0.125), 1, 0, 1)` then subtract coverage. `noise_worley_32_3d` erodes the edges.
* `noise_curl`, `noise_curl_3d`: velocity `v = t*2-1`, divergence-free, for leaves, mist, smoke, sand. x right, y down (row), z = slice.
* `noise_macro`: sample at 6 to 40 m per repeat. r soft blotches, g dirt clouds with a flat histogram (`smoothstep(1-k, 1-k+0.2, g)` covers the share k), b vertical run-off streaks (v down), a grain.
* `water_normal`: small wind ripples, 3.0 m per repeat. Add two copies moving at about 0.25 and 0.4 m/s in directions 40 to 70 degrees apart. rg = normal as in GTEX, b = height `(b-0.5)*heightScale` m, a = `sqrt(variance/varianceScale)` of the slopes this mip lost: `alpha^2 += 2 * a*a*varianceScale`.
* `foam`: 2.0 m per repeat. For coverage k: `smoothstep(1-k-0.09, 1-k+0.09, r)`; g is a finer field for churned water, b bubble brightness, a height.
* `caustics`: 64 frames, 2.4 m per repeat, 10 frames per second, loops after 6.4 s. `light *= r*r*6.0` (mean 1). Blend layer `floor(f)` and `floor(f)+1` modulo 64.

`stars.gbin` is `kind:"stars"`: arrays `dir` (f32 x3, unit vectors, equatorial J2000: x = RA 0h on the equator, y = RA 6h, z = north celestial pole), `mag` (f32 visual magnitude), `rgba` (u8 x4, linear colour with its largest channel at 255, a unused), sorted brightest first, 9700 stars to magnitude 6.6. Illuminance `E = 10^(-0.4*(mag+13.98))` lux. For Lima (latitude -12.12): rotate about z by minus the local sidereal time, then tilt the pole to 12.12 degrees **below** the northern horizon. `meta.names` names the first 60. Both tables use the [Wikidata snapshot](../open/components/sky/README.md), with a brighter cutoff for the atmosphere renderer.

## 5. Albedo check

Decoded from the shipped files: mean and percentiles of linear luminance, and the share of texels per luminance bin in percent. `slope` = rms slope of the normal map.

<!-- auto:hist -->
| material | mean | p1 | p50 | p99 | rough | slope | <.02 | <.04 | <.08 | <.16 | <.32 | <.48 | <.64 | <.80 | >.80 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| plaster_fine | 0.633 | 0.591 | 0.631 | 0.672 | 0.81 | 0.08 |  |  |  |  |  |  | 66 | 34 |  |
| plaster_medium | 0.600 | 0.468 | 0.604 | 0.701 | 0.89 | 0.13 |  |  |  |  |  | 2 | 78 | 20 |  |
| plaster_rough | 0.566 | 0.515 | 0.565 | 0.610 | 0.91 | 0.14 |  |  |  |  |  |  | 100 |  |  |
| plaster_weathered | 0.499 | 0.337 | 0.497 | 0.687 | 0.90 | 0.03 |  |  |  |  | 1 | 41 | 56 | 3 |  |
| plaster_peeling | 0.525 | 0.072 | 0.558 | 0.913 | 0.70 | 0.18 |  |  | 1 | 4 | 11 | 14 | 45 | 20 | 4 |
| plaster_stained | 0.460 | 0.156 | 0.479 | 0.680 | 0.88 | 0.07 |  |  |  | 1 | 11 | 40 | 45 | 3 |  |
| stucco_coarse | 0.554 | 0.440 | 0.558 | 0.624 | 0.92 | 0.31 |  |  |  |  |  | 4 | 95 |  |  |
| concrete_smooth | 0.344 | 0.231 | 0.343 | 0.446 | 0.75 | 0.07 |  |  |  |  | 26 | 74 |  |  |  |
| concrete_board_formed | 0.322 | 0.230 | 0.320 | 0.408 | 0.81 | 0.12 |  |  |  |  | 50 | 50 |  |  |  |
| concrete_panels | 0.348 | 0.239 | 0.352 | 0.408 | 0.72 | 0.04 |  |  |  |  | 13 | 87 |  |  |  |
| concrete_weathered | 0.283 | 0.202 | 0.284 | 0.353 | 0.84 | 0.05 |  |  |  |  | 92 | 7 |  |  |  |
| concrete_block | 0.327 | 0.153 | 0.331 | 0.487 | 0.94 | 0.43 |  |  |  | 1 | 41 | 57 | 1 |  |  |
| brick_red | 0.161 | 0.107 | 0.156 | 0.263 | 0.91 | 0.22 |  |  |  | 56 | 44 |  |  |  |  |
| brick_dark | 0.065 | 0.020 | 0.043 | 0.229 | 0.77 | 0.31 | 1 | 43 | 33 | 14 | 8 |  |  |  |  |
| brick_long | 0.168 | 0.077 | 0.170 | 0.258 | 0.82 | 0.51 |  |  | 1 | 38 | 61 |  |  |  |  |
| brick_painted | 0.578 | 0.279 | 0.597 | 0.738 | 0.74 | 0.28 |  |  |  |  | 2 | 9 | 72 | 17 |  |
| brick_pandereta | 0.217 | 0.119 | 0.216 | 0.330 | 0.93 | 0.44 |  |  |  | 12 | 86 | 2 |  |  |  |
| stone_clad_grey | 0.214 | 0.109 | 0.224 | 0.240 | 0.82 | 0.47 |  |  |  | 7 | 93 |  |  |  |  |
| stone_clad_beige | 0.355 | 0.173 | 0.364 | 0.478 | 0.86 | 0.33 |  |  |  | 1 | 25 | 74 | 1 |  |  |
| marble_white | 0.683 | 0.447 | 0.696 | 0.786 | 0.17 | 0.04 |  |  |  |  |  | 1 | 24 | 74 |  |
| granite_black | 0.028 | 0.010 | 0.018 | 0.105 | 0.12 | 0.04 | 58 | 22 | 16 | 4 |  |  |  |  |  |
| granite_grey | 0.357 | 0.068 | 0.358 | 0.671 | 0.35 | 0.08 |  |  | 1 | 7 | 30 | 44 | 16 | 2 |  |
| travertine | 0.478 | 0.342 | 0.473 | 0.647 | 0.39 | 0.09 |  |  |  |  |  | 54 | 45 | 1 |  |
| tile_mosaic_small | 0.569 | 0.376 | 0.571 | 0.799 | 0.39 | 0.39 |  |  |  |  |  | 20 | 57 | 22 | 1 |
| tile_facade_large | 0.555 | 0.392 | 0.558 | 0.610 | 0.43 | 0.06 |  |  |  |  |  | 3 | 97 |  |  |
| tile_ceramic_brick | 0.140 | 0.070 | 0.111 | 0.374 | 0.41 | 0.36 |  |  | 5 | 77 | 12 | 6 |  |  |  |
| wood_slats | 0.123 | 0.017 | 0.138 | 0.185 | 0.63 | 0.19 | 4 | 11 | 2 | 68 | 14 |  |  |  |  |
| wood_panel | 0.146 | 0.018 | 0.150 | 0.201 | 0.49 | 0.12 | 1 |  | 1 | 63 | 35 |  |  |  |  |
| wood_planks_weathered | 0.147 | 0.038 | 0.144 | 0.285 | 0.85 | 0.28 |  | 1 | 8 | 52 | 38 |  |  |  |  |
| timber_beam_dark | 0.040 | 0.012 | 0.039 | 0.079 | 0.63 | 0.18 | 4 | 50 | 46 | 1 |  |  |  |  |  |
| alu_panel | 0.586 | 0.030 | 0.597 | 0.624 | 0.38 | 0.23 |  | 2 |  | 1 |  |  | 98 |  |  |
| metal_corrugated | 0.398 | 0.132 | 0.405 | 0.468 | 0.55 | 0.54 |  |  |  | 2 | 3 | 95 |  |  |  |
| metal_painted | 0.602 | 0.533 | 0.604 | 0.651 | 0.34 | 0.02 |  |  |  |  |  |  | 97 | 3 |  |
| metal_brushed | 0.661 | 0.549 | 0.659 | 0.777 | 0.37 | 0.04 |  |  |  |  |  |  | 36 | 64 |  |
| metal_rust | 0.081 | 0.042 | 0.078 | 0.150 | 0.86 | 0.05 |  | 1 | 53 | 46 | 0 |  |  |  |  |
| metal_dark | 0.087 | 0.075 | 0.086 | 0.111 | 0.34 | 0.01 |  |  | 12 | 88 |  |  |  |  |  |
| steel_galvanized | 0.478 | 0.359 | 0.473 | 0.635 | 0.43 | 0.05 |  |  |  |  |  | 55 | 44 | 1 |  |
| roof_tile_clay | 0.182 | 0.057 | 0.181 | 0.317 | 0.92 | 0.70 |  |  | 5 | 34 | 60 | 1 |  |  |  |
| roof_membrane | 0.145 | 0.067 | 0.148 | 0.204 | 0.91 | 0.12 |  |  | 2 | 67 | 31 |  |  |  |  |
| roof_gravel | 0.296 | 0.111 | 0.287 | 0.564 | 0.96 | 0.58 |  |  |  | 10 | 51 | 34 | 6 |  |  |
| roof_pavers | 0.277 | 0.218 | 0.274 | 0.381 | 0.94 | 0.26 |  |  |  |  | 93 | 7 |  |  |  |
| roof_concrete_dusty | 0.296 | 0.214 | 0.295 | 0.395 | 0.94 | 0.09 |  |  |  |  | 74 | 26 |  |  |  |
| adobe_brick | 0.294 | 0.186 | 0.299 | 0.371 | 0.95 | 0.57 |  |  |  |  | 78 | 22 |  |  |  |
| adobe_plaster | 0.325 | 0.288 | 0.324 | 0.359 | 0.95 | 0.10 |  |  |  |  | 36 | 64 |  |  |  |
| shutter_rolling | 0.476 | 0.072 | 0.515 | 0.651 | 0.57 | 0.40 |  |  | 2 | 4 | 7 | 25 | 60 | 2 |  |
| garage_panel | 0.593 | 0.515 | 0.597 | 0.624 | 0.42 | 0.31 |  |  |  |  | 1 |  | 99 |  |  |
| garage_wood | 0.085 | 0.029 | 0.084 | 0.160 | 0.46 | 0.33 |  | 4 | 40 | 55 | 1 |  |  |  |  |
| iron_painted | 0.530 | 0.097 | 0.546 | 0.571 | 0.39 | 0.08 |  |  | 1 | 0 | 2 | 3 | 94 |  |  |
| asphalt_new | 0.057 | 0.024 | 0.053 | 0.134 | 0.85 | 0.15 |  | 22 | 64 | 14 |  |  |  |  |  |
| asphalt_worn | 0.220 | 0.132 | 0.209 | 0.411 | 0.89 | 0.18 |  |  |  | 8 | 87 | 5 |  |  |  |
| asphalt_patched | 0.211 | 0.104 | 0.204 | 0.388 | 0.89 | 0.18 |  |  |  | 10 | 87 | 3 |  |  |  |
| asphalt_cracked | 0.207 | 0.101 | 0.204 | 0.345 | 0.90 | 0.23 |  |  |  | 13 | 85 | 2 |  |  |  |
| concrete_road | 0.274 | 0.078 | 0.268 | 0.500 | 0.87 | 0.18 |  | 0 |  | 4 | 70 | 24 | 1 |  |  |
| sidewalk_slab | 0.414 | 0.264 | 0.414 | 0.547 | 0.84 | 0.19 |  |  |  |  | 3 | 87 | 10 |  |  |
| sidewalk_slab_old | 0.329 | 0.148 | 0.327 | 0.484 | 0.91 | 0.24 |  |  |  | 1 | 44 | 53 | 1 |  |  |
| sidewalk_scored | 0.379 | 0.171 | 0.382 | 0.545 | 0.85 | 0.37 |  |  |  | 1 | 16 | 77 | 6 |  |  |
| pavers_grey | 0.243 | 0.123 | 0.245 | 0.357 | 0.92 | 0.46 |  |  |  | 4 | 93 | 3 |  |  |  |
| pavers_red | 0.206 | 0.102 | 0.206 | 0.304 | 0.92 | 0.46 |  |  |  | 11 | 89 | 0 |  |  |  |
| pavers_herringbone | 0.203 | 0.115 | 0.196 | 0.364 | 0.90 | 0.26 |  |  |  | 17 | 80 | 2 |  |  |  |
| plaza_granite | 0.293 | 0.084 | 0.297 | 0.500 | 0.81 | 0.27 |  |  | 1 | 8 | 52 | 38 | 2 |  |  |
| cobble | 0.202 | 0.069 | 0.212 | 0.319 | 0.72 | 0.47 |  |  | 2 | 22 | 74 | 1 |  |  |  |
| kerb_concrete | 0.369 | 0.176 | 0.368 | 0.566 | 0.85 | 0.29 |  |  |  | 1 | 21 | 72 | 5 |  |  |
| kerb_yellow | 0.325 | 0.201 | 0.323 | 0.473 | 0.66 | 0.22 |  |  |  |  | 46 | 53 | 1 |  |  |
| tactile_yellow | 0.340 | 0.170 | 0.340 | 0.496 | 0.86 | 0.46 |  |  |  | 1 | 35 | 62 | 2 |  |  |
| grass_lawn | 0.110 | 0.044 | 0.108 | 0.198 | 0.77 | 0.26 |  | 1 | 17 | 75 | 8 |  |  |  |  |
| grass_dry | 0.148 | 0.072 | 0.143 | 0.253 | 0.96 | 0.39 |  |  | 2 | 64 | 34 |  |  |  |  |
| grass_wild | 0.123 | 0.053 | 0.119 | 0.231 | 0.92 | 0.39 |  |  | 9 | 76 | 15 |  |  |  |  |
| soil | 0.095 | 0.052 | 0.095 | 0.159 | 0.98 | 0.54 |  |  | 27 | 72 | 1 |  |  |  |  |
| mulch | 0.073 | 0.010 | 0.063 | 0.219 | 0.93 | 0.29 | 6 | 20 | 38 | 31 | 5 |  |  |  |  |
| gravel | 0.240 | 0.120 | 0.236 | 0.387 | 0.96 | 0.54 |  |  |  | 10 | 80 | 10 |  |  |  |
| sand | 0.245 | 0.139 | 0.244 | 0.371 | 0.96 | 0.23 |  |  |  | 2 | 93 | 4 |  |  |  |
| sand_wet | 0.101 | 0.046 | 0.102 | 0.140 | 0.36 | 0.07 |  | 0 | 10 | 89 |  |  |  |  |  |
| pebbles | 0.210 | 0.071 | 0.191 | 0.482 | 0.86 | 0.62 |  |  | 2 | 34 | 50 | 13 | 1 |  |  |
| pebbles_wet | 0.085 | 0.019 | 0.072 | 0.238 | 0.36 | 0.62 | 1 | 17 | 38 | 34 | 10 |  |  |  |  |
| cliff_conglomerate | 0.245 | 0.103 | 0.246 | 0.436 | 0.89 | 0.50 |  |  |  | 8 | 83 | 8 |  |  |  |
| cliff_dirt | 0.244 | 0.085 | 0.242 | 0.509 | 0.96 | 0.34 |  |  | 1 | 11 | 77 | 10 | 1 |  |  |
| cliff_vegetated | 0.081 | 0.035 | 0.077 | 0.176 | 0.69 | 0.35 |  | 7 | 47 | 44 | 2 |  |  |  |  |
| rubber_playground | 0.420 | 0.216 | 0.413 | 0.694 | 0.92 | 0.21 |  |  |  |  | 16 | 59 | 22 | 2 |  |
| court_green | 0.107 | 0.080 | 0.104 | 0.157 | 0.75 | 0.04 |  |  | 1 | 98 | 0 |  |  |  |  |
| court_red | 0.094 | 0.069 | 0.090 | 0.140 | 0.75 | 0.04 |  |  | 12 | 88 |  |  |  |  |  |
| bike_lane | 0.144 | 0.099 | 0.134 | 0.313 | 0.75 | 0.12 |  |  |  | 80 | 19 | 1 |  |  |  |
| parking_asphalt | 0.184 | 0.109 | 0.177 | 0.331 | 0.88 | 0.16 |  |  |  | 30 | 69 | 1 |  |  |  |
| lot_concrete | 0.289 | 0.178 | 0.287 | 0.418 | 0.92 | 0.07 |  |  |  |  | 75 | 25 |  |  |  |
| lot_tile | 0.345 | 0.221 | 0.351 | 0.398 | 0.61 | 0.18 |  |  |  |  | 15 | 85 |  |  |  |
| floor_parquet_oak | 0.149 | 0.079 | 0.144 | 0.248 | 0.36 | 0.07 |  |  | 1 | 64 | 35 |  |  |  |  |
| floor_parquet_herringbone | 0.172 | 0.101 | 0.170 | 0.261 | 0.37 | 0.02 |  |  |  | 37 | 63 |  |  |  |  |
| floor_laminate | 0.262 | 0.152 | 0.261 | 0.375 | 0.41 | 0.05 |  |  |  | 1 | 90 | 9 |  |  |  |
| floor_wood_dark | 0.058 | 0.023 | 0.056 | 0.113 | 0.46 | 0.08 |  | 16 | 70 | 13 |  |  |  |  |  |
| floor_tile_white | 0.631 | 0.363 | 0.640 | 0.668 | 0.16 | 0.07 |  |  |  |  |  | 1 | 53 | 46 |  |
| floor_tile_beige | 0.448 | 0.323 | 0.451 | 0.548 | 0.22 | 0.06 |  |  |  |  | 1 | 82 | 17 |  |  |
| floor_tile_checker | 0.291 | 0.055 | 0.239 | 0.568 | 0.27 | 0.04 |  |  | 48 |  | 2 | 7 | 43 |  |  |
| floor_tile_hydraulic | 0.324 | 0.055 | 0.314 | 0.566 | 0.41 | 0.06 |  |  | 2 | 20 | 29 | 22 | 27 |  |  |
| floor_terrazzo | 0.375 | 0.010 | 0.410 | 0.541 | 0.26 | 0.03 | 2 | 1 | 2 | 4 | 13 | 72 | 6 |  |  |
| floor_marble | 0.526 | 0.395 | 0.532 | 0.596 | 0.13 | 0.02 |  |  |  |  |  | 13 | 86 |  |  |
| floor_concrete_polished | 0.207 | 0.150 | 0.209 | 0.251 | 0.34 | 0.06 |  |  |  | 2 | 98 |  |  |  |  |
| floor_carpet_grey | 0.149 | 0.061 | 0.146 | 0.259 | 0.99 | 0.32 |  |  | 4 | 58 | 37 |  |  |  |  |
| floor_carpet_red | 0.065 | 0.019 | 0.062 | 0.137 | 0.99 | 0.33 | 1 | 15 | 58 | 26 |  |  |  |  |  |
| floor_vinyl | 0.380 | 0.282 | 0.384 | 0.459 | 0.39 | 0.04 |  |  |  |  | 6 | 94 |  |  |  |
| wall_paint | 0.700 | 0.687 | 0.701 | 0.708 | 0.78 | 0.05 |  |  |  |  |  |  |  | 100 |  |
| wall_paint_orange_peel | 0.700 | 0.687 | 0.701 | 0.708 | 0.78 | 0.09 |  |  |  |  |  |  |  | 100 |  |
| wallpaper_a | 0.235 | 0.057 | 0.068 | 0.571 | 0.70 | 0.03 |  |  | 51 | 3 | 15 | 4 | 27 |  |  |
| wallpaper_b | 0.505 | 0.167 | 0.528 | 0.573 | 0.74 | 0.03 |  |  |  | 0 | 5 | 6 | 88 |  |  |
| wallpaper_c | 0.490 | 0.279 | 0.521 | 0.573 | 0.70 | 0.03 |  |  |  |  | 8 | 19 | 73 |  |  |
| wall_tile_subway | 0.685 | 0.486 | 0.692 | 0.740 | 0.16 | 0.12 |  |  |  |  |  | 1 | 5 | 94 |  |
| wall_tile_kitchen | 0.618 | 0.435 | 0.622 | 0.666 | 0.15 | 0.12 |  |  |  |  |  | 2 | 82 | 17 |  |
| wall_tile_blue | 0.128 | 0.072 | 0.116 | 0.349 | 0.16 | 0.19 |  |  | 4 | 85 | 9 | 2 |  |  |  |
| wall_wood_panel | 0.090 | 0.058 | 0.090 | 0.132 | 0.35 | 0.20 |  |  | 22 | 78 |  |  |  |  |  |
| wall_brick_interior | 0.579 | 0.332 | 0.597 | 0.730 | 0.74 | 0.38 |  |  |  |  | 1 | 16 | 55 | 29 |  |
| ceiling_paint | 0.740 | 0.730 | 0.738 | 0.753 | 0.90 | 0.03 |  |  |  |  |  |  |  | 100 |  |
| ceiling_tile_acoustic | 0.651 | 0.385 | 0.659 | 0.701 | 0.90 | 0.28 |  |  |  |  |  | 3 | 9 | 88 |  |
| ceiling_concrete | 0.319 | 0.216 | 0.324 | 0.367 | 0.82 | 0.06 |  |  |  |  | 49 | 51 |  |  |  |
| door_wood_light | 0.239 | 0.159 | 0.232 | 0.341 | 0.40 | 0.05 |  |  |  | 1 | 95 | 4 |  |  |  |
| door_wood_dark | 0.049 | 0.033 | 0.049 | 0.072 | 0.29 | 0.04 |  | 11 | 89 |  |  |  |  |  |  |
| door_painted | 0.638 | 0.624 | 0.638 | 0.651 | 0.31 | 0.05 |  |  |  |  |  |  | 58 | 41 |  |
| counter_granite | 0.171 | 0.026 | 0.155 | 0.424 | 0.10 | 0.01 | 0 | 3 | 13 | 37 | 40 | 7 |  |  |  |
| counter_marble | 0.680 | 0.422 | 0.698 | 0.786 | 0.14 | 0.01 |  |  |  |  |  | 2 | 21 | 77 |  |
| counter_wood | 0.196 | 0.131 | 0.195 | 0.267 | 0.44 | 0.04 |  |  |  | 9 | 91 |  |  |  |  |
| cabinet_white | 0.740 | 0.730 | 0.738 | 0.753 | 0.40 | 0.02 |  |  |  |  |  |  |  | 100 |  |
| cabinet_wood | 0.195 | 0.145 | 0.195 | 0.243 | 0.46 | 0.01 |  |  |  | 6 | 94 |  |  |  |  |
| steel_brushed_clean | 0.595 | 0.517 | 0.592 | 0.674 | 0.29 | 0.04 |  |  |  |  |  |  | 91 | 9 |  |
| fabric_curtain | 0.559 | 0.539 | 0.558 | 0.578 | 0.88 | 0.03 |  |  |  |  |  |  | 100 |  |  |
| fabric_linen | 0.520 | 0.423 | 0.521 | 0.617 | 0.93 | 0.10 |  |  |  |  |  | 19 | 81 |  |  |
| fabric_velvet | 0.421 | 0.361 | 0.423 | 0.479 | 0.80 | 0.06 |  |  |  |  |  | 99 | 1 |  |  |
| leather_brown | 0.074 | 0.044 | 0.073 | 0.121 | 0.55 | 0.15 |  |  | 65 | 34 |  |  |  |  |  |
| leather_black | 0.020 | 0.009 | 0.020 | 0.040 | 0.46 | 0.06 | 54 | 44 | 1 |  |  |  |  |  |  |
| rug_a | 0.182 | 0.031 | 0.080 | 0.525 | 1.00 | 0.53 |  | 8 | 42 | 5 | 22 | 20 | 3 |  |  |
| rug_b | 0.248 | 0.034 | 0.283 | 0.511 | 1.00 | 0.34 |  | 5 | 17 | 10 | 31 | 36 | 2 |  |  |
| rug_c | 0.275 | 0.043 | 0.283 | 0.555 | 0.98 | 0.30 |  | 0 | 17 | 5 | 37 | 35 | 5 |  |  |
| plastic_white | 0.702 | 0.672 | 0.701 | 0.730 | 0.50 | 0.15 |  |  |  |  |  |  |  | 100 |  |
| plastic_dark | 0.030 | 0.024 | 0.030 | 0.037 | 0.53 | 0.14 |  | 100 |  |  |  |  |  |  |  |
| rubber_black | 0.024 | 0.011 | 0.023 | 0.038 | 0.82 | 0.24 | 30 | 70 |  |  |  |  |  |  |  |
| ceramic_white | 0.800 | 0.791 | 0.799 | 0.807 | 0.07 | 0.01 |  |  |  |  |  |  |  | 82 | 18 |
| brass | 0.553 | 0.451 | 0.555 | 0.610 | 0.30 | 0.02 |  |  |  |  |  | 1 | 99 |  |  |
| concrete_broken | 0.285 | 0.140 | 0.285 | 0.441 | 0.94 | 0.66 |  |  |  | 2 | 70 | 28 |  |  |  |
| brick_broken | 0.170 | 0.100 | 0.168 | 0.266 | 0.95 | 0.55 |  |  |  | 39 | 61 |  |  |  |  |
| plaster_broken | 0.353 | 0.125 | 0.365 | 0.570 | 0.93 | 0.34 |  |  |  | 4 | 32 | 52 | 12 |  |  |
| rebar_rust | 0.085 | 0.036 | 0.081 | 0.178 | 0.87 | 0.60 |  | 2 | 46 | 49 | 2 |  |  |  |  |
| wood_splintered | 0.250 | 0.064 | 0.243 | 0.503 | 0.94 | 1.12 |  |  | 1 | 14 | 65 | 19 | 1 |  |  |
| soot | 0.078 | 0.015 | 0.073 | 0.190 | 0.94 | 0.18 | 3 | 16 | 37 | 40 | 4 |  |  |  |  |
| glass_shattered | 0.665 | 0.458 | 0.481 | 0.817 | 0.20 | 0.09 |  |  |  |  |  | 49 | 18 | 26 | 6 |
| pool_tile | 0.397 | 0.176 | 0.387 | 0.624 | 0.31 | 0.28 |  |  |  |  | 29 | 44 | 26 |  |  |
| wood_deck | 0.157 | 0.024 | 0.151 | 0.354 | 0.81 | 0.25 |  | 5 | 9 | 41 | 43 | 2 |  |  |  |
| turf_synthetic | 0.104 | 0.045 | 0.101 | 0.195 | 0.66 | 0.17 |  |  | 23 | 72 | 5 |  |  |  |  |
| adobe_librero | 0.259 | 0.179 | 0.261 | 0.363 | 0.95 | 0.92 |  |  |  |  | 90 | 10 |  |  |  |
| mosaic_trencadis | 0.414 | 0.113 | 0.389 | 0.820 | 0.34 | 0.38 |  |  |  | 11 | 21 | 35 | 19 | 12 | 2 |
| estera_reed | 0.269 | 0.148 | 0.264 | 0.445 | 0.88 | 0.49 |  |  |  | 2 | 77 | 20 |  |  |  |
| hedge_leaves | 0.076 | 0.020 | 0.072 | 0.183 | 0.62 | 0.47 | 1 | 22 | 34 | 40 | 3 |  |  |  |  |
| glass_block | 0.391 | 0.275 | 0.383 | 0.611 | 0.20 | 0.26 |  |  |  |  | 31 | 55 | 13 |  |  |
| plywood | 0.292 | 0.211 | 0.288 | 0.381 | 0.83 | 0.10 |  |  |  |  | 74 | 26 |  |  |  |
| awning_canvas | 0.523 | 0.479 | 0.521 | 0.571 | 0.90 | 0.04 |  |  |  |  |  | 2 | 98 |  |  |
| cardboard | 0.255 | 0.220 | 0.254 | 0.296 | 0.88 | 0.04 |  |  |  |  | 100 |  |  |  |  |
<!-- /auto:hist -->

Means that leave the ranges of the work order (linear luminance: plaster 0.45 to 0.75, asphalt 0.06 to 0.14, concrete 0.25 to 0.45, grass 0.08 to 0.2), all on purpose:

* **Asphalt**: `asphalt_worn`, `asphalt_patched`, `asphalt_cracked` 0.21 to 0.22 and `parking_asphalt` 0.18, neutral grey, stand for the usual side street. Street photographs of Miraflores (`data_src/survey`, white road paint taken as 0.80) give 0.09 to 0.29 for side streets, 0.07 to 0.18 for Av. Santa Cruz and 0.05 to 0.07 for Av. Arequipa and Petit Thouars. **So every street needs its own factor on these textures, down to a third for the dark avenues**: `measured colour / avgAlbedo`. The ground (`tools/world/tones.py`, `src/world/stream/tint.ts`) does this from the aerial photo relative to `avgAlbedo` of this manifest, so run `tones.py` again when a ground texture has been rebuilt with another mean. Without a factor use `asphalt_new` (0.06) for a fresh or avenue surface. The repair decals are dark too: `asphalt_patch_a` and `asphalt_patch_c` 0.09, `asphalt_patch_b` 0.13.
* **Pavements** follow the same photographs. Cement slabs: measured 0.17 to 0.57, median 0.42 (rgb 0.44 0.42 0.36); `sidewalk_slab` 0.42, `sidewalk_scored` 0.38, `sidewalk_slab_old` 0.33, light grey with a slight warmth. `pavers_red` 0.21 is a faded mauve red (measured 0.25 0.20 0.19); `pavers_herringbone` 0.20 mixes the same red with brown-grey blocks, as they really lie; `pavers_grey` 0.24 (measured 0.27 0.22 0.17, set a little greyer).
* `floor_concrete_polished` 0.21 (sealed and polished), `wallpaper_a` 0.24 (dark pattern), `plaster_broken` 0.35 (shows brick), `soot` 0.08.

Do not copy these averages into code, read them from the manifest: `tint = wanted / avgAlbedo` with an old average is wrong by the full difference.

## 6. Rebuild

```
P="tools/.venv/bin/python -I"                         # -I: the downloaded sources are data, never code
$P tools/assets/textures/build.py  --procs 5 all      # world set (about 15 min; names or groups also work, --only-missing resumes)
$P tools/assets/textures/decals.py --procs 5 all      # decals (3 to 6 min)  decals.py --sheet out.jpg name... = lit previews only
$P tools/assets/textures/env.py                       # environment files (6 min)
$P tools/assets/textures/validate.py numbers          # decodes everything, writes assets_src/textures/build/validation.json
$P tools/assets/textures/validate.py sheets           # lit contact sheets with Blender -> assets_src/textures/build/sheets/ (after `numbers`; TX_SAMPLES=8 is quicker)
$P tools/assets/textures/closeup.py decals out.jpg bullet_concrete crack_b   # shipped decals over real surfaces, or `closeup.py world out.jpg name...`: what a player sees from 1 m; `all` instead of names writes the whole set in pages
$P tools/assets/textures/credits.py ; $P tools/assets/textures/doctables.py
```

Recipes are in `mats_wall.py`, `mats_ground.py`, `mats_inter.py` (one decorated function per material), `decals_a.py`, `decals_b.py`. Downloads are cached in `assets_src/textures/{ph,acg,fonts,hdri,stars}` and never shipped.

## 7. What is approximate

* Sizes of bricks, tiles, slabs and boards follow Peruvian trade sizes.
* Colours of roads, footpaths and pavers follow averages read from photographs of Miraflores (section 5); they hang on white road paint being 0.80 and are uncertain by 10 to 20 percent. All other colours were set by eye against CREATIVE.md and the physical ranges.
* `wetMul`, `porosity` are estimates per material class. `avgMetal` of painted metals is near 0 on purpose; only scratches and bare parts are metallic.
* Height maps of scans come from their displacement maps, scaled so that the slopes agree with the scanned normals. Where a scan had no displacement the height was integrated from the normals, so very broad undulation is missing.
* `glass_shattered` is a surface material: long cracks, dice between them, and the crack faces as they show through the thickness of a pane seen from the front. Real refraction and parallax have to come from the renderer.
* Sizes of procedural sources without a stated size (carpet pile, granite and terrazzo grain, brushed metal) were judged from recognisable features.
* All lettering, posters, murals, castings and patterns are original with invented names. The manhole and drain castings are own drawings, not copies of a real foundry product.
