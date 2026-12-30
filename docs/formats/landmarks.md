# LANDMARKS: what is shipped and how to read it

Owner: landmarks builder (`tools/assets/landmarks/**`). World frame, GBIN, GMDL and GTEX as in `docs/ARCHITECTURE.md`.

| file | content |
|---|---|
| `public/data/landmarks.json` | index: position, doors, lights, props, navigation points, zones, ground openings … of all 19 places |
| `public/models/landmarks/<id>.gmdl` | visible model: `<id>` (outside), `<id>_int` (inside, if any), door leaves and moving parts as further models |
| `public/models/landmarks/<id>_walk.gmdl` | collision and walking mesh (one model `<id>_walk`, 1 LOD) |
| `public/tex/landmarks/*.gtex` | own texture sets (66) and atlases (`signs`, `mall`, `art`, `vitral`) |
| `public/tex/landmarks/index.json`, `atlas.json` | tool data (metres per tile, atlas rectangles); the game does not need them |

Models also use sets of the shared library `public/tex/world/*.gtex`. `materials[].set` is always the full path below `public/`.

Rebuild: `tools/.venv/bin/python tools/assets/landmarks/build.py <id> […]` (no id = all). It writes the two GMDL files and a fragment
`assets_src/landmarks/build/<id>.json`, then `assemble.py` joins all fragments to `public/data/landmarks.json`.
`tools/assets/landmarks/one.sh <id>` = build + overlay on the aerial photo (`assets_src/landmarks/shots/<id>_plan.jpg`) + CPU previews
(`…/shots/<id>_q.jpg`). `check.py` = checker (budgets, normals, textures, walk mesh, ids).

## Frames

* `pos` = `[x, y, z]` of the landmark origin in the world, `yaw` = turn about +Y. Local → world:
  `x = pos.x + cos(yaw)·lx + sin(yaw)·lz`, `y = pos.y + ly`, `z = pos.z − sin(yaw)·lx + cos(yaw)·lz`. The front of a building looks to local +Z.
* **Everything inside an entry is landmark-local** (doors, lights, navPoints, props, plants, fx, zones, anim), **except** `footprint`, `groundCut[].poly`,
  `groundCut[].y`, `beds[].poly` and `furniture[]`, which are in world coordinates.
* A `yaw` inside an entry is relative to the landmark: world direction = entry.yaw + yaw; forward = `(sin, 0, cos)`.
* `pos.y` is the visible ground at the origin: terrain height + `groundLift` (0.15 on blocks and in parks, 0 on beaches). `muelle_trastienda` and
  `costa_verde_club` have `pos.y = 0` = sea level (their floors are absolute heights).

## `public/data/landmarks.json`

`{version: 1, landmarks: [entry …]}`. Fields of an entry (`?` = optional):

| field | type | meaning |
|---|---|---|
| `id`, `name` | string | fixed id; name shown to the player (invented where the real one is a brand) |
| `model`, `walk` | path below `public/` | see table above |
| `pos`, `yaw` | | see "Frames" |
| `bounds` | `{min,max}` | local box over outside and inside |
| `interior`, `interiorModel` | bool, string/null | name of the interior model inside the same GMDL |
| `replacesOsm` | int[] | OSM ids (ways, relations) this model replaces |
| `footprint` | `[[x,z] …]` world | outline of the built part. City buildings whose area lies more than half inside must not be drawn |
| `groundCut` | list | see "Ground" |
| `groundLift` | m | see "Frames" |
| `skipDecks`? | string[] | ids of `decks.gbin` that this model draws itself (Villena bridge) |
| `colliders` | list | always `[{type:'mesh', file:'models/landmarks/<id>_walk.gmdl'}]` |
| `doors` | list | see "Doors" |
| `lights` | list | see "Lights" |
| `navPoints` | list | see "Navigation points" |
| `props` | `[{id,pos,yaw,scale?,variant?,hang?,drop?,note?}]` | furniture from the prop libraries (`props_custom`, `props_ph` with the prefix `ph:`), not baked into the model. `hang:true` = `pos` is the hanging point above (ceiling lamps) |
| `plants` | `[{id,pos,yaw,scale,variant?}]` | species ids of `docs/formats/veg.md`, planted beds of the place included |
| `zones`? | list | see "Zones" |
| `fx`? | list | see "Water and effects" |
| `anim`? | list | see "Moving parts" |
| `beds`? | `[{kind, poly}]` world | flower beds already in the model and in `plants`; for people who draw ground: do not plant them twice. `kind` = colour or `foliage`/`turf` |
| `furniture`? | `[{kind,x,z,yaw?,l?,w?,h,r?,note?}]` world | benches, stools, pots, sculptures that are **part of the model** → do not place them again from the survey points |
| `complete`? | bool | true = everything inside footprint and ground openings (furniture, lamps, plants, railings, pool, pergolas) comes with this model |
| `sun`, `cams` | | light direction and cameras of the preview tools; ignore |
| `stats` | | triangles per model and LOD, size, number of materials |
| `notes` | string | what is real, what is approximate, hints for story use |

### Ground (`groundCut`)
`{poly:[[x,z]…] world, mode, y?, depth?, surface?}`
* `hole`: remove terrain surface and terrain collision inside `poly`; floor and walls come with the model (visible and walk mesh reach the edge everywhere).
* `flat`: bring the terrain inside to the height `y` (world), vertical step at the edge, surface id name in `surface` if given.
* `floor`: like `hole`, the model brings the floor at `y`.
* Rooms below untouched ground (tunnel, shops under the park) need no opening.
* Models that bring their **own relief** because the public height model is wrong there: `parque_marea` (bank and terraces to the cliff edge), `farallon_plaza`
  (terraces in the cliff), `costa_verde_club` (beach platform). Between model and terrain the heights agree at the edge of the opening.
* **After every change of an opening** the ground tiles have to be cut again (`tools/geo/ground/run_all.py s4_faces s5_mesh`), then `tools/world/holes.py`,
  `tools/gfx/cityheight.py`, network and vegetation.

### Doors
`{id,pos,yaw,w,h,kind,hinge,open,locked,model?,angle?,auto?,slide?,note?}`
* `pos` = hinge line at floor height, `yaw` = direction the closed leaf looks (its +Z). `model` = name of the leaf in the same GMDL: hinge line at local x = 0, bottom
  y = 0, leaf spans +x for `hinge:'left'`, −x for `'right'`.
* `kind:'swing'`: `open` = largest angle in radians (may be negative = other side); `angle` = angle at the start (door stands open).
* `kind:'slide'`: move the leaf by `slide:[dx,dy,dz]` (local to the leaf); `auto`: `'lift'` (opens with the car), `'bus'` (platform doors), `'gate'` (story gate).
* Ids that end in `_l` / `_r` belong together.
* `locked:true` = needs the story or a key.

### Lights
`{type:'point'|'spot'|'beam', pos, lumens, color:[r,g,b] linear, range, when, dir?, cone?, node?, note?}`
* `when`: `night` | `always` (inside, underground) | `day` (sky light through roof openings; may be skipped).
* `cone` = full angle in degrees; `dir` = local direction; `node` = the light turns with this animated node (lens of the lighthouse).

### Navigation points
`{id, pos, kind, yaw?, links?}`; `kind` ∈ path, gate, bench, view, stand, sit, shop, work, stairs, story … (free text, for choosing spots). `links` = ids this point is joined
to by a straight walkable line; links are **undirected** (they are written once). `yaw` = direction a person standing there looks.
Ids used by the story:
* `farallon_tower`: street lobby reception service lift lift_top office desk desk_back model window roof roof_edge
* `tunel_acantilado`: mouth bend1 bend2 … pumps wall01 … wall10 watch chamber board purge gate gate_in gate_out cell shaft
* `farallon_plaza`: street terrace cinema stairs_down control control_door dock dock_door
* `muelle_trastienda`: gate valet parking pavilion terrace ladder end fish1 … fish4
* `mercado_central`: door_a door_b stall41 keeper41 aisle1 … aisle6 store
* `parapuerto`: launch booth wait windsock · `costa_verde_club`: surf shore · `iglesia_milagrosa`: altar organ

### Zones
* `{id, kind:'room', poly:[[x,z]…], y, h}` inside of a room (floor height, clear height): interior sound, reverberation, light exposure, drawing `<id>_int`.
* `{kind:'drive', line:[[x,y,z],[x,y,z]], width, dir}` lane on the model (Villena bridge); `{kind:'cycle', …}` cycle path; `dir` 1 = along the line, −1 = against, 0 = both ways.
* `{kind:'escalator', a:[x,y,z], b:[x,y,z], w, speed}` moves from `a` to `b` with `speed` m/s; `speed` 0 = stands still. Also used for the moving walkway.
* `{kind:'takeoff', poly, heading}`, `{kind:'landing', poly}` paragliding.

### Water and effects (`fx`)
* `{type:'fountain_jet', pos, height, radius}` · `{type:'fountain_arc', pos, target, height, radius?}` · `{type:'water_sheet_ring', pos, radius, drop, a0?, a1?, gaps?}` ·
  `{type:'fountain_ball', pos, radius}`; `water?` = height of the water surface the jet falls on.
* `{kind:'drip', pos, rate}` drops from the ceiling (tunnel).

### Moving parts (`anim`)
* `{node, axis:[x,y,z], rpm, when}` a node of the main model that turns (lens of the lighthouse).
* `{node, kind:'lift', pos, yaw, stops:[{id,y}], speed, doors:{stopId:[doorIds]}, note?}`: `node` = name of the lift car (own model in the GMDL, origin = middle of its floor,
  opening to local +Z). `stops[].y` = landmark-local height of the floor.

## Models (GMDL)

* 3 LODs per model (`maxDist` in the file: outside about 45–60 / 140–180 m / rest, inside 30 / 70 / 110 m). LOD0 up to 150,000 triangles outside and inside each,
  `huaca_pucllana` and `farallon_plaza` up to 250,000.
* `uv` in metres / tile size (already divided by `metres` of the set), atlas materials 0 … 1.
* Vertex colour `col` (u8 ×4): **rgb = linear multiplier** on the albedo (paint tones of merged materials, a little dirt), **a = baked ambient occlusion**
  (multiply indirect light only). On large flat walls the occlusion stays at 255 except next to edges.
* `materials[].name` = `<set>` or `<set>_<rrggbb>` or `<set>_t<k>` (several tints of one set merged into one material; the difference is in `col`).
* `materials[].surface` (extra field) = footstep / impact class: stone, wood, metal, glass, dirt, gravel, sand, grass, asphalt, tile, carpet, water, plastic, rubber, cloth, paper, foliage.
* Emissive materials: `em_win` (window with light behind it at night), `em_day` (roof light: follows daylight), `em_vitral` (stained glass), `em_signs` / `em_mall` (light boxes),
  `em_soft`, `em_warm`, `em_cool`, `em_red` … (lamps), `em_lens` (lighthouse).
* `glass_win` = opaque dark pane of a window without a room behind it, `glass_blind` = the same with a closed blind. Real openings use `glass` (alpha blend, `shading:'glass'`).
* `water_clear` = still water of pools and fountains (alpha 0.20, over a tiled floor, `surface:'water'`).
* `leaf_ds`, `turf` = distant stand-ins for flower beds and grass (the real plants are in `plants`).

Walk mesh: materials are named after the surface class. Stairs are **ramps** along the nosing line. Glass and railings are included as thin walls, door openings are free.
Plants and props have no collision there.

## What is real and what is approximate

All places except the tunnel stand where the municipal survey puts them (`tg_lotes`, `tg_construccion`, `tg_area_rec`) and were drawn over the municipality's aerial photo of 2022
(5 cm per pixel, used for measuring only, not shipped). Heights come from the official number of storeys, from the number of steps and from photographs of the place whose camera was solved.
Details per place are in the field `notes`.

Invented on purpose: every shop, club and restaurant name, all texts and pictures, the sculpture "Marea" and its mosaics, statues, stained glass, the tunnel, the identity of the tower.

## Credits
`docs/credits/landmarks.json`.
