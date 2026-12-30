# GARÚA

GARÚA is a browser game set in Miraflores, a real district of Lima, Peru, built at 1:1 scale. You can play a story, drive a taxi or walk around freely, on a computer or a phone.

**The code is now open.** Adam Rosler, who started GARÚA, will not be working on it as much from now on and is happy for others to take it and build. The game stays [online and free](https://garua-lima.pages.dev/?lang=en). To everyone who has played it, sent an idea or reported a problem: thank you.

**El código ya es abierto.** Adam Rosler, quien empezó GARÚA, ya no le dedicará tanto tiempo y le alegra que otros lo tomen y sigan construyendo. El juego sigue [en línea y gratis](https://garua-lima.pages.dev/?lang=es). A quienes lo han jugado, enviaron ideas o reportaron problemas: gracias.

[Español](#en-español) · [Make your own version](YOUR-VERSION.md) · [Change the game](MODDING.md) · [Edit assets](ASSETS.md) · [Run a room server](server/salas/README.md) · [Contribute](CONTRIBUTING.md)

![Parque Kennedy at dusk on Ultra graphics](docs/play.png)

<img width="32%" alt="A mission" src="docs/mission.png"> <img width="32%" alt="Phone edition" src="docs/phone.png"> <img width="32%" alt="Character creator" src="docs/creator.png">

Pictures from the game on 29 December 2026, morning version.

Having fun? [Buy Adam an emoliente](https://adam-rosler.itch.io/garua), Lima's hot street drink. No pressure :)

The code is open source. Our artwork, voices, music and writing are free to use and change, but not for selling. The name and logo GARÚA are reserved. [Details below](#licences).

## Run it

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer (npm comes with it) and about 20 GB of free disk space. The download is about 4 GB.

```sh
git clone --depth 1 https://github.com/Adam-Rosler/garua.git
cd garua
npm ci
npm start
```

Then open [http://127.0.0.1:5199](http://127.0.0.1:5199/?lang=en). The phone edition is at [/?mobile=1](http://127.0.0.1:5199/?mobile=1&lang=en).

You can also use **Code → Download ZIP** on GitHub, unpack it and run the last two commands in that folder.

**To play on a computer** you need a browser with WebGPU, such as a recent Chrome or Edge, with graphics acceleration turned on. The phone edition and the road trips use WebGL instead. We have not measured a minimum graphics card. If it runs slowly, choose a lower level under **Settings → Graphics**.

You need no account, no password and no paid service. Everything the game loads is in this repository.

## Build it

```sh
npm run build      # writes the finished site to dist/
npm run preview    # shows that build on your computer
```

`dist/` is a plain static site of about 3.5 GB. Any web host that can serve files over HTTPS with the headers from `dist/_headers` can run it.

## Play online with friends

Rooms need a small server. For a try on your own computer, start it in a second terminal and then choose **Play online** in the game:

```sh
npm run rooms
```

To run one on the internet, follow the [room server guide](server/salas/README.md) and put its address in [game.config.json](game.config.json). Without it, everything except online rooms works. Copies of this repository never connect to the official room server or to our visitor counter.

## Test it

| Command | What it checks |
| --- | --- |
| `npm test` | Types, asset tools, settings, story, activities, concerts, phone weapons |
| `npm run test:simulation` | Physics, vehicles, destruction, combat, traffic |
| `npm run test:relay` | The room server. Needs Node 24 and `npm run rooms` in another terminal |

## Where things are

| Folder | Content |
| --- | --- |
| `src/` | The game: [engine](src/engine.ts), [graphics](src/gfx), [story](src/game/story), [phone edition](src/mobile), [road trips](src/trips), [online rooms](src/online) |
| `assets/` | Models, textures, sounds, voices and music |
| `maps/municipal/` | The detailed city. Read [its notice](maps/municipal/NOTICE.md) first |
| `maps/open/` | A less exact city made from open data |
| `server/salas/` | The room server |
| `tools/`, `tests/` | Build tools, asset generators and tests |

Installing copies `assets/` and one of the two maps into `public/`. If `maps/municipal/` is missing, the game uses `maps/open/`. The raw survey files, voice models and other large inputs are not here, so not every asset can be made again from zero. [ASSETS.md](ASSETS.md) explains what can.

## What is different from the official game

- **The guest band is missing.** A real band plays as a guest in the official game. Its recordings, names and faces are not in this repository, because its permission does not cover that. Here the invented band Doble Hoja plays the concert. The game runs without the missing files.
- The official room server address, visitor counter and support button are removed.

The city, missions, vehicles and all other game files are the same as in the version named in [package.json](package.json).

The game contains fictional violence, crime and strong language. The voices are AI-generated. Streets and buildings follow real measurements where we have them. Interiors, many façades and all events are invented. Do not use the map for navigation.

## Licences

| Part | Licence | In short |
| --- | --- | --- |
| Our code | [AGPL-3.0](LICENSE) | Use, change and share it. Share the source of your version, also if people only use it online |
| Our art, voices, music and writing | [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt) | Use, change and share them with credit and under the same terms. Free to play, not for sale |
| Map data | [ODbL 1.0 and CC BY 4.0](docs/open/DATA.md) | Give credit. Share changes to the map database |
| **Detailed city, `maps/municipal/`** | Terms of its sources. No licence confirmed | Not covered by our licences. Check with the source before you reuse it. [What is known](maps/municipal/NOTICE.md) |
| Work by others | [Their own licences](docs/open) | Keep the notices |
| Name and logo GARÚA | Reserved | Use your own for your version |

Any version that uses our art, voices, music or writing must be **free to play**. Nobody may put this game on Steam, or anywhere else, and sell it. That also rules out paid unlocks, subscriptions and ads, unless Adam Rosler gave written permission first. Changing the name or swapping some parts, such as the voices, does not change this. As long as any of our art, models, textures, animation, story, dialogue, music, voices or sound is left in it, it cannot be sold.

Only the bare program code may be used commercially, in a game that contains none of that material. The AGPL then requires the seller to give players the full source code under the same licence. [LICENSE-SCOPE.txt](LICENSE-SCOPE.txt) has the exact wording.

GARÚA is an independent work of fiction, provided as is and without warranty. It is not affiliated with or endorsed by the places, institutions or brands in it. If you hold rights in something here, [tell us and we will look at it](DISCLAIMER.md#do-you-hold-rights-in-something-here).

## En español

GARÚA es un juego para navegador ambientado en Miraflores, un distrito real de Lima, a escala 1:1. Puedes jugar una historia, manejar un taxi o pasear libremente, en computadora o celular.

Necesitas Git, Node.js 22.12 o más reciente y unos 20 GB libres. La descarga pesa unos 4 GB.

```sh
git clone --depth 1 https://github.com/Adam-Rosler/garua.git
cd garua
npm ci
npm start
```

Abre [http://127.0.0.1:5199](http://127.0.0.1:5199/?lang=es). En computadora usa un navegador con WebGPU, como una versión reciente de Chrome o Edge. Para compilar, ejecuta `npm run build`. La web queda en `dist/`.

El código es abierto (AGPL-3.0). Nuestro arte, voces, música y textos se pueden usar y cambiar, pero la versión que los use tiene que ser gratis para jugar. Nadie puede venderla en Steam ni en otro lugar sin permiso (CC BY-NC-SA 4.0). El nombre y el logo GARÚA están reservados. Para el mapa detallado de `maps/municipal/` no hay una licencia confirmada. Nuestras licencias no lo cubren, así que consulta a la fuente antes de reutilizarlo.

La guía completa está en [LEEME.md](LEEME.md). Lee también el [aviso legal](DISCLAIMER.md#español). Mira también [cómo hacer tu propia versión](YOUR-VERSION.md#haz-tu-propia-versión).
