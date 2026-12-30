# Typefaces and lettering

GARÚA distributes 23 WOFF2 files and a reusable atlas of nine typefaces. The paths below start at the runtime asset root. Select a family for its source in [Google Fonts](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317) or open the last column for the license copy packaged with the game. Some families appear more than once.

**When sharing a fork**, include the relevant files in `components/fonts/` alongside these notices. Keep OFL font software and modifications under the SIL Open Font License 1.1. You can bundle it with a commercial game. Do not sell the fonts by themselves. Check each copyright notice for Reserved Font Names before naming a modified font. See the [OFL text](https://openfontlicense.org/open-font-license-official-text/) and [FAQ](https://openfontlicense.org/ofl-faq/). Keep the Apache license and applicable notices with the Permanent Marker glyphs and identify further changes.

## Interface and street signs

The game uses subsets. The Garua names are interface aliases. The upstream family names remain in the font metadata. The three interface licenses also accompany the WOFF2 files in `fonts/`.

| File | Source family | Designer | Use | Copyright and license |
| --- | --- | --- | --- |
| `fonts/garua-text.woff2` | [Archivo](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/archivo) | Omnibus-Type | Interface text | [OFL 1.1](fonts/archivo.txt) |
| `fonts/garua-poster.woff2` | [Anybody](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/anybody) | Tyler Finck | Posters and headlines | [OFL 1.1](fonts/anybody.txt) |
| `fonts/garua-press.woff2` | [Newsreader](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/newsreader) | Production Type | Newspapers, books and notes | [OFL 1.1](fonts/newsreader.txt) |
| `fonts/garua-press-italic.woff2` | [Newsreader](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/newsreader) | Production Type | Italic text | [OFL 1.1](fonts/newsreader.txt) |
| `data/stream/letras.woff2` | [Overpass](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/overpass) | Delve Withrington, Dave Bailey, Thomas Jockin | ExtraBold for street plates, bus stops and park signs | [OFL 1.1](fonts/overpass.txt) |

## Shop signs

The files below live in `tex/buildings/fonts/`. GARÚA's production script `tools/buildings/fonts.py` selected the characters, fixed variable axes where applicable, removed hinting, converted the results to WOFF2 and assigned neutral family names beginning with `sg-`. The [source font copyright records](fonts/shop-source-notices.txt) preserve notices from the original font metadata in addition to the family license files.

| File | Source family | Designer | Style or setting | Copyright and license |
| --- | --- | --- | --- |
| `block.woff2` | [Bungee](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bungee) | David Jonathan Ross | Regular | [OFL 1.1](fonts/bungee.txt) |
| `brush.woff2` | [Kaushan Script](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/kaushanscript) | Impallari Type | Regular | [OFL 1.1](fonts/kaushanscript.txt) |
| `cond.woff2` | [Oswald](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/oswald) | Vernon Adams, Kalapi Gajjar, Cyreal | 600 | [OFL 1.1](fonts/oswald.txt) |
| `deco.woff2` | [Limelight](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/limelight) | Nicole Fally, Sorkin Type | Regular | [OFL 1.1](fonts/limelight.txt) |
| `didone.woff2` | [Abril Fatface](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/abrilfatface) | TypeTogether | Regular | [OFL 1.1](fonts/abrilfatface.txt) |
| `fat.woff2` | [Chango](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/chango) | Fontstage | Regular | [OFL 1.1](fonts/chango.txt) |
| `hand.woff2` | [Caveat Brush](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/caveatbrush) | Impallari Type | Regular | [OFL 1.1](fonts/caveatbrush.txt) |
| `heavy.woff2` | [Archivo Black](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/archivoblack) | Omnibus-Type | Regular | [OFL 1.1](fonts/archivoblack.txt) |
| `italic.woff2` | [Lobster Two](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/lobstertwo) | Impallari Type | Bold Italic | [OFL 1.1](fonts/lobstertwo.txt) |
| `light.woff2` | [Josefin Sans](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/josefinsans) | Santiago Orozco | 400 | [OFL 1.1](fonts/josefinsans.txt) |
| `poster.woff2` | [Anton](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/anton) | Vernon Adams | Regular | [OFL 1.1](fonts/anton.txt) |
| `retro.woff2` | [Righteous](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/righteous) | Astigmatic | Regular | [OFL 1.1](fonts/righteous.txt) |
| `roman.woff2` | [Cinzel](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/cinzel) | Natanael Gama | 600 | [OFL 1.1](fonts/cinzel.txt) |
| `round.woff2` | [Fredoka](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/fredoka) | Milena Brandão, Hafontia | 600, width 100 | [OFL 1.1](fonts/fredoka.txt) |
| `sans.woff2` | [Montserrat](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/montserrat) | Julieta Ulanovsky, Sol Matas, Juan Pablo del Peral, Jacques Le Bailly | 600 | [OFL 1.1](fonts/montserrat.txt) |
| `script.woff2` | [Pacifico](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/pacifico) | Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova | Regular | [OFL 1.1](fonts/pacifico.txt) |
| `slab.woff2` | [Alfa Slab One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/alfaslabone) | JM Solé | Regular | [OFL 1.1](fonts/alfaslabone.txt) |
| `tube.woff2` | [Tilt Neon](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/tiltneon) | Andy Clymer | Both rotation axes at zero | [OFL 1.1](fonts/tiltneon.txt) |

## Interior lettering

GARÚA modified the source material for this atlas. The generator in `tools/interiors/type.py` selects characters, rasterises the glyphs, converts them to distance fields, packs them into `tex/interiors/a_type.gtex` and records their positions and metrics in `src/world/interiors/type.data.ts`. The keys below identify the glyphs. Their respective license notices also apply to the corresponding material in streamed levels and compiled metrics. The symbols under key `i` are drawn separately by the project.

**Permanent Marker** — Copyright (c) 2010 by Font Diner, Inc. All rights reserved. GARÚA distributes the modified glyph material for key `m` under the [Apache License 2.0](fonts/permanentmarker.txt).

| Key | Source family | Designer | Weight | Copyright and license |
| --- | --- | --- | --- |
| `s` | [Barlow Condensed](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/barlowcondensed) | Jeremy Tribby | 700 | [OFL 1.1](fonts/barlowcondensed.txt) |
| `n` | [Barlow](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/barlow) | Jeremy Tribby | 600 | [OFL 1.1](fonts/barlow.txt) |
| `a` | [Anton](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/anton) | Vernon Adams | 400 | [OFL 1.1](fonts/anton.txt) |
| `r` | [Playfair Display](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/playfairdisplay) | Claus Eggers Sørensen | 700 | [OFL 1.1](fonts/playfairdisplay.txt) |
| `l` | [Lobster](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/lobster) | Impallari Type | 400 | [OFL 1.1](fonts/lobster.txt) |
| `c` | [Caveat Brush](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/caveatbrush) | Impallari Type | 400 | [OFL 1.1](fonts/caveatbrush.txt) |
| `f` | [Baloo 2](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/baloo2) | Ek Type | 800 | [OFL 1.1](fonts/baloo2.txt) |
| `d` | [Share Tech Mono](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sharetechmono) | Carrois Apostrophe | 400 | [OFL 1.1](fonts/sharetechmono.txt) |
| `m` | [Permanent Marker](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/permanentmarker) | Font Diner | 400 | [Apache 2.0](fonts/permanentmarker.txt) |

## Other printed lettering

The artwork also uses the following families for labels, posters, books, packaging, vehicle graphics, clothing, signs and modelled letters. They appear as finished drawings or objects. The table identifies the licenses of the source typefaces. For example, the OFL permits printed lettering in a separately licensed work. Follow the source links to obtain the original fonts and the terms for distributing those fonts.

| Source family | Designer | Source license |
| --- | --- | --- |
| [Archivo Narrow](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/archivonarrow) | Omnibus-Type | OFL 1.1 |
| [Bangers](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bangers) | Vernon Adams | OFL 1.1 |
| [Bebas Neue](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bebasneue) | Ryoichi Tsunekawa | OFL 1.1 |
| [Black Ops One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/blackopsone) | James Grieshaber, Eben Sorkin | OFL 1.1 |
| [Bowlby One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bowlbyone) | Vernon Adams | OFL 1.1 |
| [Caveat](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/caveat) | Impallari Type | OFL 1.1 |
| [Chewy](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/chewy) | Sideshow | Apache 2.0 |
| [Cinzel Decorative](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/cinzeldecorative) | Natanael Gama | OFL 1.1 |
| [Courier Prime](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/courierprime) | Alan Dague-Greene | OFL 1.1 |
| [DM Serif Display](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/dmserifdisplay) | Colophon Foundry | OFL 1.1 |
| [DM Serif Text](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/dmseriftext) | Colophon Foundry | OFL 1.1 |
| [DotGothic16](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/dotgothic16) | Fontworks Inc. | OFL 1.1 |
| [Fjalla One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/fjallaone) | Sorkin Type, Irina Smirnova | OFL 1.1 |
| [Great Vibes](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/greatvibes) | Robert Leuschke | OFL 1.1 |
| [Homemade Apple](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/homemadeapple) | Font Diner | Apache 2.0 |
| [Inter](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/inter) | Rasmus Andersson | OFL 1.1 |
| [Libre Barcode 128](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/librebarcode128) | Lasse Fister | OFL 1.1 |
| [Libre Baskerville](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/librebaskerville) | Impallari Type | OFL 1.1 |
| [Lora](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/lora) | Cyreal | OFL 1.1 |
| [Luckiest Guy](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/luckiestguy) | Astigmatic | Apache 2.0 |
| [Merriweather](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/merriweather) | Sorkin Type | OFL 1.1 |
| [Michroma](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/michroma) | Vernon Adams | OFL 1.1 |
| [Monoton](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/monoton) | Vernon Adams | OFL 1.1 |
| [Noto Sans](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/notosans) | Google | OFL 1.1 |
| [Old Standard TT](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/oldstandardtt) | Alexey Kryukov | OFL 1.1 |
| [Orbitron](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/orbitron) | Matt McInerney | OFL 1.1 |
| [Overpass Mono](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/overpassmono) | Delve Withrington, Dave Bailey, Thomas Jockin | OFL 1.1 |
| [Passion One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/passionone) | Fontstage | OFL 1.1 |
| [Poppins](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/poppins) | Indian Type Foundry, Jonny Pinhorn, Ninad Kale | OFL 1.1 |
| [Press Start 2P](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/pressstart2p) | CodeMan38 | OFL 1.1 |
| [Racing Sans One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/racingsansone) | Impallari Type | OFL 1.1 |
| [Roboto Condensed](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/robotocondensed) | Christian Robertson | OFL 1.1 |
| [Rock Salt](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/rocksalt) | Sideshow | Apache 2.0 |
| [Rubik](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/rubik) | Hubert and Fischer, Meir Sadan, Cyreal, Daniel Grumer, Omaima Dajani | OFL 1.1 |
| [Rye](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/rye) | Nicole Fally | OFL 1.1 |
| [Saira Condensed](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sairacondensed) | Omnibus-Type | OFL 1.1 |
| [Saira Semi Condensed](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sairasemicondensed) | Omnibus-Type | OFL 1.1 |
| [Saira Stencil One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sairastencilone) | Hector Gatti, Omnibus-Type | OFL 1.1 |
| [Sedgwick Ave Display](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sedgwickavedisplay) | Pedro Vergani, Kevin Burke | OFL 1.1 |
| [Shrikhand](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/shrikhand) | Jonny Pinhorn | OFL 1.1 |
| [Sigmar One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/sigmarone) | Vernon Adams | OFL 1.1 |
| [Special Elite](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/specialelite) | Astigmatic | Apache 2.0 |
| [Teko](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/teko) | Indian Type Foundry | OFL 1.1 |
| [Titan One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/titanone) | Rodrigo Fuenzalida | OFL 1.1 |
| [Ultra](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/ultra) | Astigmatic | Apache 2.0 |
| [UnifrakturCook](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/unifrakturcook) | j. 'mach' wust | OFL 1.1 |
| [VT323](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/vt323) | Peter Hull | OFL 1.1 |
| [Yellowtail](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/apache/yellowtail) | Astigmatic | Apache 2.0 |
| [Yeseva One](https://github.com/google/fonts/tree/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/yesevaone) | Jovanny Lemonad | OFL 1.1 |

See also the [graphics guide](../GRAPHICS.md) and [art sources](ART.md).
