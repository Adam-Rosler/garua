# Making and editing GARÚA assets

The runtime files live in `assets/` and `maps/`. Install them using [the install instructions](README.md#run-it). The install step assembles the desktop and phone editions in `public/`. Vite builds the rest from TypeScript, WGSL, CSS, WebAssembly and source files such as the creator portraits. Keep the accompanying credits.

## Try a reversible edit

From a clean checkout run the following commands.

```sh
npm run gbin -- inspect public/data/game/chess.gbin
npm run gbin -- unpack public/data/game/chess.gbin chess
npm run gbin -- pack chess rebuilt
```

Look in `assets_src/chess/`. The index records the source layout. You can edit `meta.json` and the binary arrays while preserving array lengths and types. Keep the original source files, index and attribution intact. Each command creates a fresh workspace. Without edits the rebuilt file at `assets_src/rebuilt/asset.gbin` should match the installed file byte for byte. Back up the original before testing a replacement in `public/`. Use `npm run dev` for edits. Stock verification will report a changed file. Move it aside before reinstalling the ZIPs.

For supported rigid meshes, use the model name printed by `inspect` with `npm run gbin -- export-obj <asset> <model> <workspace> 0`. Edit vertex positions in `mesh.obj`, preserve topology and vertex order, and disable material export. Use `npm run gbin -- import-obj <workspace> <new-workspace>` to repack. Add `--normals` for consistent per-vertex normals. See [mesh.mjs](tools/kit/mesh.mjs) for supported layouts. This tool handles GBIN v1 and compatible GMDL files. Limits include 48 MiB per file, 8 MiB of JSON and 128 MiB for the split city. This release uses independent numbered city files. Choose any one under `public/data/city/`. For an older city split across multiple gzip files, start at `city-0.gbin` and keep the slices together. GTEX texture mip chains use a separate format.

## How the files were made

These offline generators are reference source. They are outside the npm build and may need separate Python packages, Blender, FFmpeg, native compilers, source recordings, meshes or geodata. Some write directly into `public/` or `src/`. Work in a disposable copy, inspect paths first and use only inputs you have permission to use. For the park generator, set `GARUA_PARK_SOURCE` to the key in your own authorized survey. The original raw surveys, private art workspace, third-party archives, speech models and recording sessions are omitted. Regenerating every asset from scratch requires additional inputs.

| Stage | Source | Output |
| --- | --- | --- |
| Layout and geometry | [Buildings](tools/buildings/city.mjs), [landmarks](tools/assets/landmarks), [park models](tools/assets/parklandmarks), [world](tools/world) | Building records and terrain feed city instances, gardens, surfaces and meshes. The release splits the city into individually gzipped slices. |
| Vehicles, objects and people | [Vehicle builders](tools/assets/vehicles), [props](tools/assets/props_custom), [animation](tools/assets/chars), [actors](tools/actors) | Procedural parts, material tables, movement curves and external models become GMDL meshes and animation clips. |
| Rendering | [Textures](tools/assets/textures), [vegetation](tools/assets/veg), [effects](tools/fx), [texture splitter](tools/pack/pages-textures.mjs) | Atlases and compressed material maps are split into previews and higher mip levels. |
| Music and voices | [Scores](tools/audio/music), [synthesis](tools/audio/synth), [concert](tools/audio/causa/rock.py), [dialogue](tools/audio/barrio) | The score sequences instruments and samples. Runtime audio is already rendered and indexed. |
| Physics | [Jolt build](tools/phys/build_jolt.sh), [bindings](tools/phys/garua.cpp), [colliders](tools/phys/colliders.mjs) | Native code compiles to the included WASM modules. Rebuilding them is optional. |
| Phone and routes | [Mobile](tools/mobile), [routes](tools/trips) | Smaller maps, transcodes and story tables feed the phone edition. Trips use separate local scenes. |
| Distribution | [Binary reader](src/core/gbin.ts), [pack guide](tools/open/README.md), [build](tools/open/build.mjs) | Installation copies the selected map and shared files. Verification compares SHA-256 hashes. |

The older [format notes](docs/formats) describe intermediate formats. Use the runtime readers for current field layouts. The survey has a separate notice. See [map sources](docs/open/DATA.md).


## Working with rearranged arrays

The JavaScript kit and the Python readers in `tools/common/` and `tools/mobile/world/` recognize the GBNF storage layout after decompression. Unpack and repack without edits to preserve the original stored bytes. Edits produce ordinary GBIN data. Always use a separate output directory. Changes to the city may require a matching phone bake.

The finished meshes already include corrections for wall and floor visibility at Larcomar, Costa Verde Club, Faro de la Marina, Huaca Pucllana, Parque Marea and Puente Villena. The original orientation pass can turn a visible face away from the player. Check all six landmarks again if you regenerate them. Save a separate reference copy before changing the meshes.

[The optional wall repair](tools/world/second_sides.py) compares two extracted desktop asset trees. The first is the current build and the second is an older reference with correctly visible surfaces. It checks whether an existing triangle needs a reverse face. Use Python with NumPy, SciPy and embreex. To count differences without writing any meshes, run this in a POSIX shell, replacing the reference path with your own copy.

```sh
CHECK=1 python tools/world/second_sides.py public ../reference/public repaired farallon_plaza
```

Omit `CHECK=1` to write changed desktop meshes into a fresh output folder. The script does not rebuild phone meshes or update release manifests. Optional measured viewpoints and the original production reference are external inputs. You can edit and run the game using the finished meshes in this checkout.

## Checking tile boundaries

After installing the supplied survey map, `node tests/world/seams.test.mjs` checks adjacent ground profiles against the vertical strips in the patch mesh. The offline tools [holes.py](tools/world/holes.py), [rims.py](tools/world/rims.py) and [mends.py](tools/world/mends.py) build terrain repairs. Use Python with NumPy and OpenCV and keep a separate working copy for experiments. The small hand-measured face list used for some narrow openings is a separate survey input. A fresh bake without that input can lose those corrections. Keep the supplied patch for normal builds, and check phone tiles and collision after editing the ground.
