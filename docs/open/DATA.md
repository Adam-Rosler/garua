# GARÚA map data

The default map combines a municipal survey with open sources and original work. A second city uses open geometry and generated ground colours. The two maps share the park models and address index.

> Contains data of the **Municipalidad Distrital de Miraflores - Lima** (plots, blocks, streets, parks and door numbers, file date 22 July 2026), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed for the game. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License 1.0 (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/), and © [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). None of them endorses GARÚA.

The city is for play. It mixes measured geography with estimates and invention. Do not use it for navigation, property or building decisions.

## What you may reuse

| Part | Terms |
| --- | --- |
| Only the donated 22 July 2026 records for Miraflores plots, city blocks, street names and axes, parks and door numbers | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): credit the municipality and the data date, link the licence, say that it was changed. Details: [data/MIRAFLORES.md](data/MIRAFLORES.md) |
| Everything taken from OpenStreetMap or Overture, and GARÚA's own additions to that map | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): credit, and share a changed map database under the same licence |
| Trips maps in `mobile/trips/` | ODbL 1.0 |

### Municipal survey

The **Municipalidad Distrital de Miraflores - Lima** has not confirmed a licence for the remaining GeoCatastro survey layers and aerial measurements. The project's licence grants exclude `maps/municipal/`. The underlying rights in the separately credited data remain with their holders. No permission to redistribute this combination is implied. See the notice inside that directory when present.



- storeys outside the district from the Instituto Metropolitano de Planificación (IMP), Santiago de Surco and Surquillo, with terms unconfirmed
- building outlines inside the plots, storeys, year, material and use of each plot
- kerbs, pavements, verges, no-parking lines
- trees, lamps, poles, signs, signals, hydrants, bins and other street objects
- values computed from the 2022 aerial photo: positions of trees, road paint and roof objects, average colours of roofs, yards and paving, the brightness grid `data/stream/tone.gbin`, and the outlines of the trench and its median in San Borja, the ends of six ramps and the edges of two promenades at the Junín bridge on the Vía Expresa

The fallback at `maps/open/` uses OpenStreetMap and Overture, estimated outlines and terrain-based colours. A separately built phone map accompanies it. Use `bash tools/open/without-survey.sh ../garua-open` in a clean Git clone to export that edition alone.

## Get the data

The machine-readable database is part of the source checkout. Get the [tagged source](https://github.com/Adam-Rosler/garua/tree/v0.5.0) and run `npm ci` to assemble `public/` from `assets/` and one directory under `maps/`. The data derived from OpenStreetMap and Overture are offered under ODbL 1.0. Original map contributions to the open database use the same licence. Coordinates are also in `src/mobile/transit/stops.json`, `src/mobile/barrio/spots.json`, `src/mobile/story/coast.json`, `src/mobile/story/campaign.json` and `src/game/story/places.json`. Story text has separate terms.

| What to look for | Paths |
| --- | --- |
| City plan, places, streets, stops, routes and navigation | `data/map.json`, `data/net/`, `data/ui/` |
| Buildings, plots, addresses, object positions and simulation data | `data/bldg_index.json`, `data/bldg/`, `data/props/`, `data/city/`, `data/parks/`, `data/peds/city.gbin` |
| Relief, roads, coast, decks, landmarks and distant buildings | `data/ground/`, `data/height.gbin`, `data/city_height.gbin`, `data/coast.json`, `data/decks.gbin`, `data/landmarks.json`, `data/stream/` |
| Parks and landmarks | `models/parks/`, `models/landmarks/` |
| Phone version | `mobile/nav/`, `mobile/world/` |
| Trips | `mobile/trips/charts.json`, `mobile/trips/*.gbin` |

**Reading the files.** JSON is UTF-8. The city uses metres in WGS 84 / UTM zone 18S (EPSG:32718), with `x = easting − 279200`, `z = 8659200 − northing` and `y` up. For Trips, the [scene index](data/TRIPS.csv) gives each file's EPSG code and origin. Add `x` to its easting and subtract `z` from its northing. Preview coordinates in `charts.json` use `240 / max(half_width_m, half_height_m)` units per metre.

For `.gbin`, decompress gzip if the first bytes are `1f 8b`. If the city database is split into `city-0.gbin`, `city-1.gbin` and so on, decompress each part and join them in numeric order first. The 16-byte little-endian `GBIN` header has a 32-bit JSON length at offset 8. Read that many bytes from offset 16. The JSON contains `meta` and `arrays`. Each array gives its scalar type `t`, count `n` and byte offset `o` from the end of the JSON. See `src/core/gbin.ts`.

## If you share it

- Keep the credit at the top of this page, the licence links and the source notices. When a file cannot carry them, place them next to it. Put a readable credit in your game or map view. See the [OpenStreetMap Foundation's guidance for games](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations).
- If you publicly use a changed version of the map database, offer the changed database or a file with all changes, at no more than a reasonable copying cost, or free online ([ODbL §4.6](https://opendatacommons.org/licenses/odbl/1-0/)). A game or picture made from the database can have its own licence, with a notice about the database.
- Do not add legal terms or technical locks that stop others from using these rights.

## Sources in detail

### The district

- **Municipalidad Distrital de Miraflores - Lima.** See [the municipal data notice](data/MIRAFLORES.md) for plots, blocks, streets, parks and door numbers.
- **© OpenStreetMap contributors**, [ODbL 1.0](https://www.openstreetmap.org/copyright). Places, shops, paths, coast, land use, stops, and building outlines. Some street numbers use explicit OpenStreetMap tags.
- **Overture Maps Foundation**, [Buildings and Transportation themes](https://docs.overturemaps.org/attribution/), ODbL 1.0, with data of OpenStreetMap contributors, Microsoft, Google, TomTom and [Esri Community Maps contributors](https://communitymaps.arcgis.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- **Google Research**, [Open Buildings v3](https://sites.research.google/gr/open-buildings/) and [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), CC BY 4.0 or ODbL 1.0. Used for outlines and height estimates. The temporal dataset contains modified Copernicus Sentinel data (2016–2023).
- **Street photographs** from [KartaView](https://kartaview.org) and [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Miraflores_District), and public press pictures, were looked at to read facts such as storeys, windows and colours. The façade of Larco 880 is an estimate based on another Lima office. Reference photographs of Lima are not distributed.
- Roof and yard types were sorted with help of image models, among them Meta's [DINOv3](https://github.com/facebookresearch/dinov3). The models are not part of the game.

### Education

Campus boundaries come from OpenStreetMap and the donated Miraflores plots. A dashed circle around a location marks a point where the site boundary is unknown. School names and locations combine OpenStreetMap, the Ministry of Education’s Censo Educativo 2023 and education layers via GeoPerú, and SUNEDU’s Programas Académicos (Open Data Commons Attribution). Reuse terms for the GeoPerú layers have not been confirmed. The open map does not use these layers: its schools come from OpenStreetMap, SUNEDU and the ministry's [Listado de Servicios Educativos escolarizados](https://catalogo.datosabiertos.gob.pe/dataset/listado-de-servicios-educativos-escolarizados), under the same Open Data Commons Attribution License. The game includes no student records or child characters. See [SUNEDU](https://catalogo.datosabiertos.gob.pe/dataset/sunedu-programas-academicos) and the [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/).

### Relief and distance

- **Terrain Tiles** by Mapzen / Tilezen Joerd, hosted by the [AWS Open Data Registry](https://registry.opendata.aws/terrain-tiles/). Global SRTM (NASA/NGA) and GMTED2010 terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data courtesy of the U.S. National Oceanic and Atmospheric Administration. See [Tilezen's source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Copernicus DEM GLO-30**, tile `S13_00_W078_00`. Pass on the conditions of [article 6 of its licence](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf#page=2).

  > produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
  >
  > The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

- **Distant scenery sources** (`tex/stream/hz_*`): [EOxCloudless https://cloudless.eox.at](https://cloudless.eox.at) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed.

### Trips

The driving trips use Geofabrik's extract of OpenStreetMap streets and Overture buildings. The game selects, clips and simplifies them and adds façades, routes and objects. Keep the OpenStreetMap and Overture credits, including Google and Microsoft.

## What is not measured

Interiors, many façades and most small details are estimates. Stories, characters and events are fictional. Shops and stops change in real life. Business and place names belong to their owners. No endorsement is implied.

## Costa Verde

Between Bajada Balta and the pier the game estimates the road, footbridge and beach club elevations from GLO-30, contour lines, step counts and photographs. The upper road may differ by 1.5 to 2 metres. The heights and plain concrete finish of the retaining walls are estimates. The detailed coastal models in the municipal edition are kept with that survey. Removing the survey restores the earlier coastline and the corresponding phone map.

## Vía Expresa and San Borja

**West end of the tunnel at the San Borja interchange (game position 809 to 906, 1398 to 1445).** The heights of the open trench, its two carriageways, the outer road and the planted bank are estimates. We found no height survey and no street photograph of it. They are worked out from the ramp beside it, the floors of both tunnels and the streets around it. The outline follows the municipal aerial photo.

**Lower ends of six ramps of the Vía Expresa.** The aerial photo shows where each ramp meets the main road. The slope down to that point is worked out from the heights of both roads, not measured.

These parts are in the detailed map, `maps/municipal/`.
