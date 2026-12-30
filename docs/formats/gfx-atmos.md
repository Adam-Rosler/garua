# Sky and sea data (`public/tex/atmos/`, loaded by gfx-atmos only)

## `coast.gbin` — solved wave climate of the bay
Container: `docs/formats/ground.md` / `src/core/gbin.ts` (gzip, magic `GBIN`, JSON header, raw arrays).
Built by `node --experimental-strip-types tools/gfx-atmos/coast.mts` from `public/data/height.gbin` and `public/data/coast.json`. **Run it again when the sea bed, the shoreline or the breakwaters change** (40 s).
`meta { kind: 'coastwaves', v: 1, x0, z0, step, nx, nz, t0, ts, q0, qs }`: grid of `nx × nz` cell corners, `step` metres apart, first at world (x0, z0), row by row to the south.

| array | type | meaning |
|---|---|---|
| `t` | u16 | arrival time of a swell crest in seconds, `τ = t0 + t·ts` (eikonal equation with the speed over the real depth, so crests bend around points and breakwaters). Crest n is where `(time − τ) / 13.5 s = n` |
| `q` | u16 | coordinate along the crest in metres, `q = q0 + q·qs` (constant along a ray) |
| `d` | i16 | still-water depth in cm at mean sea level, negative on land |
| `k` | u8 | wave height factor × 100: shoaling, refraction, shelter behind breakwaters |
| `v` | i8 × 2 | direction of travel (x, z) × 127 |
| `c` | u8 × 4 | rocks near 0..255 · distance to the shoreline / 4 m · pebble beach 0..255 · open sea 0..255 |

## `stars.gbin`
`star` f32 × 4 per star: unit vector J2000 (x to the vernal equinox, z to the north pole), visual magnitude; `bv` f32: colour index B−V. The 3,133 positions are sorted brightest first down to magnitude 5.6. Run `python3 tools/gfx-atmos/stars.py` with NumPy to rebuild both tables offline from the [CC0 Wikidata snapshot](../open/components/sky/README.md).

## `clouds.png`
1024² RGBA8, tileable, linear. R marine stratocumulus (closed cells), G cumulus clusters, both equalised: `value > 1 − c` covers exactly the share `c` of the sky. B cirrus filaments, A altocumulus rows, both density 0..1. One tile = 34 km for low clouds. Built by `tools/gfx-atmos/clouds_map.py` from seeded noise.
