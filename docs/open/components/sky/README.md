# GARÚA night sky

**Star data by [Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing), [CC0 1.0](../CC0-1.0.txt).** GARÚA selects, combines and rounds the measurements and converts them to points of light. Each row in [stars.csv](stars.csv) gives the source item. For example, `Q3409` links to [Sirius](https://www.wikidata.org/wiki/Q3409). The snapshot contains structured facts and short labels.

## From the snapshot to the game

The game reads two binary views of the same list. Paths are relative to the installed `public/` directory.

| File | Selection | Contents |
| --- | --- | --- |
| `tex/atmos/stars.gbin` | 3,133 stars through visual magnitude 5.6 | Equatorial unit direction and visual magnitude in `star`, colour index in `bv` |
| `tex/env/stars.gbin` | 9,700 stars through visual magnitude 6.6 | Direction in `dir`, visual magnitude in `mag`, approximate linear colour in `rgba` and 60 bright-star labels in the header |

The list runs from brightest to faintest. It covers both hemispheres, including 5,069 points south of the celestial equator. The game treats the positions as fixed J2000 equatorial directions. It does not model proper motion, variable brightness or the individual members of close multiple systems. The colours are estimates for rendering.

From the repository root with Python 3.9 or newer and NumPy, run the first command to rebuild both tables or the second to verify their contents without writing. Both work offline.

```sh
python3 tools/gfx-atmos/stars.py
python3 tools/gfx-atmos/stars.py --check
```

## Selection and updates

The source file `docs/open/components/sky/refresh.py` contains the queries and filters used with the [Wikidata Query Service](https://query.wikidata.org/).

- `item` is the Wikidata ID. `ra_deg` and `dec_deg` give [right ascension](https://www.wikidata.org/wiki/Property:P6257) and [declination](https://www.wikidata.org/wiki/Property:P6258) in degrees, rounded to five decimals.
- `v_mag` and `b_mag` are [apparent magnitudes](https://www.wikidata.org/wiki/Property:P1215) with explicit [passband](https://www.wikidata.org/wiki/Property:P1227) qualifiers for V and B. We require a V value from −1.95 to 6.60 and take the median of the distinct readings in each band, rounded to three decimals. A blank B value means the game estimates B−V from the [spectral class](https://www.wikidata.org/wiki/Property:P215) in `class` or uses a default of 0.4.
- The query requires a spectral classification. The filter drops several nonstellar and transient [object types](https://www.wikidata.org/wiki/Property:P31), rejects invalid declinations and suspect repeated coordinates, and keeps the brightest point when entries lie within 90 arcseconds. The first 60 rows include a short `name` when available.

To review newer measurements, run `python3 docs/open/components/sky/refresh.py > candidate.csv` from the repository root. The service changes over time. Compare the candidate with the saved snapshot, check the brightest stars and the Southern Cross, then replace `stars.csv` and rebuild if the changes are suitable. The online refresh is optional.
