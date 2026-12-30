# GARÚA graphics, fonts and software

**Sharing a copy or a fork?** Keep the applicable copyright, permission and license files with the material you distribute. This page and the `components/` directory collect the notices for the browser code, WebAssembly physics, lettering and visual assets. The [project's licences](../../LICENSE-SCOPE.txt) cover its own contributions. A file can combine work from several sources.

- [Art sources](components/ART.md) lists the creators, source pages and uses of 678 models, materials and panoramas.
- [Typefaces and lettering](components/FONTS.md) maps each downloadable font and interior glyph set to its source and license.
- [Night sky](components/sky/README.md) describes the star measurements and how to rebuild both catalogues.
- [Map data](DATA.md) and [characters, motion and sound](PERFORMANCES.md) cover additional material that appears in scenes, textures and screenshots.

## Browser code and WebAssembly

Production builds can combine JavaScript modules and add hashes to filenames. The following notices travel with the corresponding code in source, compiled and minified form. Paths to production tools identify how files were made. Some offline art tools and raw inputs are separate from the playable release.

| Component | Use | License and copyright notice |
| --- | --- | --- |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics/tree/1a14e5e68d25c425a70fd1f04dcad21339176615) | Simulation in `jolt.wasm` and collision shape construction in `cook.wasm` | [MIT, Jorrit Rouwe, 2021](components/code/jolt-physics.txt) |
| [JoltPhysics.js 1.1.2](https://github.com/jrouwe/JoltPhysics.js/tree/4a180925b90660a19b75ae576bd8abca6673bf71) | Bindings, helpers and generated interface for the Jolt simulation module | [MIT, Jorrit Rouwe, 2022–2024](components/code/jolt-physics-js.txt) |
| [Emscripten 7.0.5](https://github.com/emscripten-core/emscripten/tree/7.0.5) | WebAssembly runtime and JavaScript loaders in `jolt.js` and `cook.js` | [MIT or University of Illinois/NCSA and included notices](components/code/emscripten.txt) |
| [fflate 0.8.4](https://github.com/101arrowz/fflate) | GBIN decompression fallback and Trips sharing | [MIT, Arjun Barrett](components/code/fflate.txt) |
| [Three.js 0.188.0](https://github.com/mrdoob/three.js/tree/r188) | Mobile and Trips rendering, including RoundedBoxGeometry and BufferGeometryUtils | [MIT, three.js authors](components/code/three.txt) |
| [meshoptimizer 1.3.0](https://github.com/zeux/meshoptimizer) | Mobile geometry decoder, including WebAssembly embedded in JavaScript | [MIT, Arseny Kapoulkine](components/code/meshoptimizer.txt) |
| [Earcut 3.0.2](https://github.com/mapbox/earcut/tree/v3.0.2) | Polygon triangulation included in the Three.js sources | [ISC, Mapbox, 2024](components/code/earcut-3.0.2.txt) |

**Physics build.** The project builds the two modules in `src/phys/wasm/` with `tools/phys/build_jolt.sh`. The simulation combines Jolt, the JavaScript bindings and `tools/phys/garua.cpp`. The smaller worker combines Jolt with `tools/phys/cook.cpp` to prepare meshes, convex hulls and compound shapes. Individual Jolt source files carry copyright notices for Jorrit Rouwe dated 2021 through 2026. Both builds include compiled runtime support. Keep the two Jolt notices and the applicable support-library notices when distributing the modules separately.

- The Emscripten system libraries include [musl](components/code/musl.txt), [additional math notices](components/code/musl-math.txt) and Doug Lea's [dlmalloc 2.8.6](https://github.com/emscripten-core/emscripten/blob/7.0.5/system/lib/dlmalloc.c) under [CC0 1.0](components/CC0-1.0.txt).
- The LLVM runtime notices cover [compiler-rt](components/code/llvm-compiler-rt.txt), [libc](components/code/llvm-libc.txt), [libc++](components/code/llvm-libcxx.txt) and [libc++abi](components/code/llvm-libcxxabi.txt). The files retain the LLVM exceptions and earlier notices supplied with the libraries.
- The JavaScript build uses [Vite](components/code/vite.txt), [Rolldown](components/code/rolldown.txt) with its [third-party notices](components/code/rolldown-third-party.txt), and [esbuild](components/code/esbuild.txt). These copies cover the build tools and any of their helpers included in generated code.

**Collision routines.** [Jolt geometry](https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Geometry/ClosestPoint.h) and [Three.js triangle geometry](https://github.com/mrdoob/three.js/blob/r188/src/math/Triangle.js) credit [Christer Ericson's work](https://realtimecollisiondetection.net/books/rtcd/). Keep this credit with the routines.

> from Real-Time Collision Detection by Christer Ericson, published by Morgan Kaufmann Publishers, © 2005 Elsevier Inc

**Physics math in this build.** The build resolves two headers from the project's own `tools/phys/solvers/Jolt/Math/` directory before the vendor include path. `EigenValueSymmetric.h` diagonalizes three-axis inertia tensors with plane rotations. `GaussianElimination.h` implements the wheel-system and matrix inverse entry point by orthogonal triangularization and back substitution. Both ship as MIT source. The two matching files from Jolt are not compiled into this build. To check the replacements independently, compile `tools/phys/solvers/check.cpp` with C++17 and run the result. Jolt's ray and triangle test cites [Wikipedia contributors on the Möller–Trumbore intersection algorithm](https://en.wikipedia.org/wiki/M%C3%B6ller%E2%80%93Trumbore_intersection_algorithm).

**Rendering and geometry references.** GARÚA's sharpening pass in `src/gfx/shaders/final.wgsl` uses the limiter idea from [AMD FidelityFX FSR 1 RCAS](https://github.com/GPUOpen-Effects/FidelityFX-FSR/tree/a21ffb8f6c13233ba336352bdff293894c706575) ([MIT notice](components/code/amd-fsr.txt)). Building and destruction geometry in `src/world/buildings/poly.ts` and `src/destruct/geom.ts` use the [Earcut triangulation method](https://github.com/mapbox/earcut/tree/90f0e763296627bc61213999a7595b5ee0492144) ([Mapbox ISC notice](components/code/earcut.txt)).

The project shaders also draw on work by Eric Heitz on visible normals, Jimenez and colleagues on ambient occlusion and interleaved gradient noise, Therrien and colleagues on visibility bitmasks, Brian Karis on environment lighting, Eric Penner on skin, Estevez and Kulla on cloth, Kajiya and Kay on hair, John Hable on film curves, Ramamoorthi and Hanrahan on irradiance and Inigo Quilez on tile repetition.

### Shader credits in Three.js

The mobile and Trips bundle includes [Three.js shader code](https://github.com/mrdoob/three.js/tree/r188/src/renderers/shaders/ShaderChunk). Three.js adapts the following work for its lighting, transmission and tone mapping functions.

- **Area lighting and filmic tone mapping.** Eric Heitz, Jonathan Dupuy, Stephen Hill and David Neubelt, [*Real-Time Polygonal-Light Shading with Linearly Transformed Cosines*](https://eheitzresearch.wordpress.com/415-2/), ACM Transactions on Graphics 35(4), SIGGRAPH 2016. Keep the [source code notice and disclaimer](components/code/ltc.txt) for the [LTC implementation](https://github.com/selfshadow/ltc_code/tree/31e5e96b54f98f33098f8503003119ba2231a1c6).
- **AgX and material shading.** [Filament](https://github.com/google/filament/pull/7236), including tone mapping work copyright (C) 2021 The Android Open Source Project, under the [Apache License 2.0](components/code/filament.txt). Three.js adapts the colour transforms for its GLSL shaders.
- **Neutral tone mapping.** [Khronos PBR Neutral](https://github.com/KhronosGroup/ToneMapping/tree/180b1a7bddec33f73fe41712a2963cc3ad8e5547/PBR_Neutral), copyright 2024 The Khronos Group, Inc., under the [Apache License 2.0](components/code/tonemapping.txt). Three.js incorporates exposure adjustment.
- **Transmission.** [Khronos glTF Sample Viewer](https://github.com/KhronosGroup/glTF-Sample-Viewer) and [Sample Renderer](https://github.com/KhronosGroup/glTF-Sample-Renderer), under the [Apache License 2.0](components/code/gltf-viewer.txt). The Three.js implementation also credits N8's [mipped bicubic texture filtering](https://www.shadertoy.com/view/Dl2SDW). The dithering function references a [dithering comparison](https://www.shadertoy.com/view/MslGR8).

## Art and source files

The [Poly Haven](https://polyhaven.com/license) and [ambientCG](https://docs.ambientcg.com/license/) asset downloads credited in the [art index](components/ART.md) use [CC0 1.0](components/CC0-1.0.txt). You can reuse those source assets, including commercially, without a credit requirement. The index helps you find the original downloads. The dedication applies to those assets. It does not clear unrelated website media, brands, likenesses, third-party rights in depicted objects or separate work added to a finished game scene.

Paths below start at the runtime asset root, `public/` in a checkout with assets installed. The same sources apply to streamed texture levels (`.mip`), startup previews (`tex/init-v1/`), model details, simplified geometry, atlases and repacked versions.

| Where to look | What went into it |
| --- | --- |
| `tex/world/`, `tex/decals/`, `tex/destruct/` | The project tiles, recolours, layers and repacks source materials. Painted lettering, street wear, pavement covers and broken surfaces combine procedural detail with the credited scans. |
| `models/props_ph/`, `tex/props_ph/` | Adapted Poly Haven models, variants, combined props, painted labels and picture textures. The picture library uses crops of downloaded HDRI panoramas. The printed `art/mapa_miraflores.gtex` shows © OpenStreetMap contributors' [map data](DATA.md). |
| `models/props_custom/`, `tex/props_custom/` | Project models, food scans, surface materials, leaf cutouts, packaging and fictional brands. Exhibition photographs use the [Ivy Beach Sunrise](https://polyhaven.com/a/ivy_beach_sunrise) and [Fransmanshoek Hill](https://polyhaven.com/a/fransmanshoek_hill) panoramas. |
| `data/phys/props.gbin`, `data/game/chess.gbin` | Collision shapes derived from prop geometry and game pieces adapted from Riley Queen's [Chess Set](https://polyhaven.com/a/chess_set). |
| `models/landmarks/`, `models/parks/`, `tex/landmarks/` | Project-built geometry, illustrations, signs and mosaics with reworked materials. Shapes and sizes of real places follow the [map sources](DATA.md) and photographs that were looked at, not copied. Authors of the real buildings and works are listed under [Real places and names](#real-places-and-names). The verses at Parque del Amor and the pictures on murals are originals of this project. |
| `models/veg/`, `tex/veg/` | Generated plant geometry, branches and leaf arrangements with relit leaf scans and reworked bark materials. |
| `models/vehicles/`, `tex/vehicles/` | Project vehicle models with invented makes, including the mototaxi, plus liveries, screens and plates. The shared heavy-vehicle surfaces use nine ambientCG materials. Test-render lighting is separate. |
| `models/combat/`, `tex/combat/`, `tex/fx/` | Project equipment, painted labels, procedural effects, masks and simulation tables. |
| `tex/interiors/` | Project illustrations, signs and [reusable type](components/FONTS.md). Photographs in `a_foto.gtex` combine rendered [character models](PERFORMANCES.md) with Poly Haven backgrounds. |
| `tex/stream/`, `tex/atmos/`, `tex/env/`, `tex/noise.bin` | Procedural materials, cloud fields, noise and water effects. See the [map notices](DATA.md) for the coastline and the `hz_*` horizon images, whose colours come from EOxCloudless 2016, and the [sky credits](components/sky/README.md) for both `stars.gbin` files. |
| `mobile/models/fleet.gbin`, `mobile/models/room.gbin`, `mobile/interior/furniture.*`, `mobile/story/evidence.*` | Simplified vehicles, furniture and story objects reuse the same models and materials. The room also uses [character material](PERFORMANCES.md). |
| `mobile/art/`, `share.jpg`, `home-*.png`, interface and posters | The cover and sharing images depict game scenes. The two phone covers, `mobile/art/landscape.webp` and `portrait.webp`, are our own pictures, taken inside the full game on 28 December 2026 with a small camera script. Preserve the applicable credits for the graphics, map and cast. Launcher icons come from `tools/pack/icon.svg`. The interface uses project drawings and the [credited typefaces](components/FONTS.md). |

## Sky and optional weather

**Star positions and photometry by [Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing), [CC0 1.0](components/CC0-1.0.txt).** GARÚA selects and converts the measurements for its two sky tables. The [source list and rebuild guide](components/sky/README.md) are available with the project.

**Weather data by [Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](components/CC-BY-4.0.txt).** Live weather is off by default. When enabled, the game requests current conditions at a fixed point in Miraflores and converts cloud cover, visibility and weather codes into game weather. The release contains no downloaded forecast. Keep the credit, [data license](https://open-meteo.com/en/licence) and description of changes with the feature.

The hosted API has [separate service terms](https://open-meteo.com/en/terms). Its free endpoint is for noncommercial use within the provider's limits. For a commercial deployment, disable the request or arrange [appropriate service access](https://open-meteo.com/en/pricing).

## Real places and names

Some signs refer to real shops, venues, schools and services. The Zoladi Perú scene uses an original shopfront, shelves and model cars built for this game. See [the shop's public visitor guide](https://www.zoladi.com/pages/guia-coleccionismo-autos-escala-peru). The game's street and interior placement is approximate. The fictional story, characters and activities do not describe the businesses, their staff or their customers. Real shop names are written in ordinary lettering. The game uses no shop logos.

Buildings and works of art that stand in public places are shown from outside, with their place and author where known. The basis is [article 43(e) of Peru's copyright law](https://diariooficial.elperuano.pe/Normas/obtenerDocumento?idNorma=120026).

| Place in the game | Author of the real work |
| --- | --- |
| Larcomar, Malecón de la Reserva | [Eduardo Figari Gold](https://infomercado.pe/larcomar-quien-creo-el-mall-frente-al-mar-020123-gb/), opened 1998 |
| Palacio Municipal, Av. Larco | [Luis Miró Quesada Garland](https://en.wikipedia.org/wiki/Palacio_Municipal_de_Miraflores), opened 1944 |
| Parque del Amor, Malecón Cisneros | *El Beso* by [Víctor Delfín](https://en.wikipedia.org/wiki/El_Beso_(sculpture)), 1993. The game shows an original wave sculpture in its place |

The editor can open landmarks on [Tiny Lima](https://tinylima.com/) in another tab. Tiny Lima is an independent project. Its map art and software are not included in the packs.

The project license does not grant rights to third-party names or marks. References to real places and groups do not imply sponsorship.

