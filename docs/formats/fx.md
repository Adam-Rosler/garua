# Effect textures (`public/tex/fx/`)
Owner: gfx-fx. Everything in this folder is made by our own programs from simulations or by drawing; there is no third-party material in it. Container = GBIN (`src/core/gbin.ts`, `tools/common/gbin.py`), gzip inside.

| file | what | size |
|---|---|---|
| `flip.json` | list of pages and flipbooks | 17 KB |
| `page<i>.gbin` | page i, mips 1–5 (loaded first) | 1–2 MB |
| `page<i>h.gbin` | page i, mip 0 (loaded when a kind that uses it is near, or late) | 2.5–5 MB |
| `atlas.gtex` | 4×4 cells of flat things: leaves, bougainvillea bracts, paper, feathers, grass blade, sweet wrapper, ticket | 1.2 MB |
| `decals.json`, `print_sand.gtex`, `track.gtex`, `paint_spray.gtex`, `froth.gtex` | decals that belong to moving things (sole, tread, burst of a spray can, suds); same format as `public/tex/decals` (see `textures.md` §3), appended to its list at run time (ids follow the last one) | 1.2 MB |

## Flipbook pages
Nine pages of 2048². Arrays per mip `l` (0–5): `a.l`, `b.l` BC7 2048>>l (linear data, not sRGB), `m.l` BC5 1024>>l (mips 0–4).

| channel | meaning |
|---|---|
| `a.rgb` | light arriving at the eye when the cloud is lit **from the right, from the left, from above** with unit irradiance and albedo as in the set-up; stored `sqrt(x / gain)`, multiplied by opacity |
| `b.rgb` | the same for light **from below, from the camera side (front), from behind** |
| `a.a` | opacity |
| `b.a` | heat (temperature × emissivity along the ray), stored `cbrt(x / heat)`; 0 for cold books |
| `m.rg` | motion of the picture between this frame and the next in frame widths, `(v·2−1) × mv` |

The six pictures are path traced (Henyey–Greenstein, 110 bounces for water) through the simulated density. The renderer multiplies each of them with the light that reaches the particle from that side (sun with shadow, sky and bounce from the light volumes, lamps from the cluster), so a cloud is bright on the sun side, dark at the base and glows at its rim against the light, whatever its size or place.

`flip.json`: `{v, size, mips, pages:[{i, file, full, bytes}], flip:{name: book}}`, book =
`{page, x, y, w, h, cols, frames, gain, heat, mv, dur (s covered by the simulation), loop, half (m, half height of the last frame at simulation scale), rect:[[cx, cy, hw, hh] × frames]}`. The frames grow with the cloud: `rect` places frame i on the particle in units of its size, relative to the pivot (floor contact for books that stand on the ground, muzzle for `muzzle`, else the centre). So resolution is never wasted on empty space and small first frames stay sharp.

| book | page | simulation | used for |
|---|---|---|---|
| `billow` | 0 | hot dense puff, 256³ | black smoke, collapse and explosion dust |
| `wispy` | 1 | thin cloud torn by turbulence | tyre smoke, exhaust, steam, haze |
| `burst` | 2 | jets of dust from a floor | impacts, falling walls |
| `fireball` | 3 | fuel burning in its own blast | explosions, large fires |
| `flame` | 4 | open fire, loops | fires |
| `wisp` | 5 | thread of smoke in still air, loops | cigarettes, hot food |
| `muzzle` | 5 | gas jet with shock cells, 15 frames over 12 ms | muzzle flash |
| `drip` | 5 | small crown splash | rain, puddles |
| `splash`, `spray` | 6, 7 | 1.1 million water parcels: crown, ligaments, drops, mist; streaked by a film shutter | splashes, breaking waves |
| `strand`, `strand2` | 8 (top half, frames 256×128) | a bundle of water threads torn out of a splash: ligaments that stretch, bead and end as drops; flies to the right, so the sprite is turned with its path | fingers of every large splash, waves, wake, hydrant |
| `clump`, `clump2` | 8 (lower half, frames 256×128) | a thick lump of water in the air: sheet → holes → drops with mist behind; same direction | hose, foot of the hydrant jet |

## Making them
```
tools/.venv/bin/python tools/fx/bake.py <book|all> [--fast --preview dir]     # gas: 3D Navier–Stokes with buoyancy, vorticity confinement, combustion (fluid.py, sims.py), GPU through wgpu
tools/.venv/bin/python tools/fx/drops.py <splash|spray|drip|clump|clump2|strand|strand2|all>   # water: ballistic parcels with drag and break-up; goes on where it stopped when the card is lost
tools/.venv/bin/python tools/fx/pack.py [page …]                              # caches in assets_src/fx/*.npz → pages + flip.json; with page numbers only those
tools/.venv/bin/python tools/fx/atlas.py ; tools/.venv/bin/python tools/fx/prints.py
```
A book takes 2–5 minutes on an RTX 5070 Ti; gas needs about 3 GB of its memory, water .5 GB. The caches (900 MB) are not shipped.
