# Make your own version

[Español](#haz-tu-propia-versión)

You may change anything in GARÚA, build it, put it online and share it for free. In return:

- **Give credit.** Say that your version is based on GARÚA by Adam Rosler and the GARÚA contributors, link to this project, and keep the credits page.
- **Share your changes under the same terms.** If people can play your version online, they must be able to get its source code.
- **Use your own name and logo.** The name GARÚA and its logo are reserved.
- **Keep it free to play.** Our art, voices, music and writing are for non-commercial use. To sell a version that contains them, or earn money with it, you need written permission from Adam Rosler first.

## Examples

**You add a mission and put the game on your own site for free.** Go ahead. Pick a name and a logo, keep the credits and publish your changed source.

**You turn it into another city for a school project.** Go ahead, with the same four points.

**You want to put the game on Steam or an app store and charge for it.** Not allowed without written permission, even if you changed the name, the city or part of the art. The same goes for paid unlocks, subscriptions, paid entry and ads around the game.

**You take only the code and make a different game.** Nothing of ours may be left in it except the code: no art, models, textures, animation, story, dialogue, music, voices, sound, name or logo. The code licence, AGPL-3.0, allows that, and it also allows selling. You must pass on the source code of your version under the AGPL, including to people who only play it online. Parts of the project made by others have their own terms.

This page explains the idea in plain words. The licences decide: [which licence covers what](LICENSE-SCOPE.txt), [AGPL-3.0](LICENSE), [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt).

## The detailed city map needs care

The folder `maps/municipal/` holds survey data that stays under the terms of its sources. They have not confirmed a licence, and our licences do not cover it. Check with the source and read [its notice](maps/municipal/NOTICE.md) before you publish a version that contains it. The game also runs without that folder. It then uses `maps/open/`, a less exact map made from open data:

```sh
bash tools/open/without-survey.sh ../my-game
```

## How to do it

1. Get it running: `npm ci`, then `npm start`.
2. Open [game.config.json](game.config.json). This is the one place for your name, logo and addresses.
3. Change what you like. [MODDING.md](MODDING.md) starts with a small mission.
4. Build it with `npm run build`. The finished site is in `dist/`. Serve that folder over HTTPS, with the headers listed in `dist/_headers`. [Publish for free](docs/open/PUBLISH.md) shows one way, by hand or through GitHub.

| Entry in `game.config.json` | What it does |
| --- | --- |
| `name` | The name in the menus, the page and the home screen icon. Up to 24 characters |
| `title`, `description` | Page title and the text shown when someone shares your link |
| `site` | Your address, for example `https://play.example.org`. Used for link previews. May stay empty |
| `source` | Where people find the source code of **your** version |
| `roomServer` | Your own room server, for example `wss://rooms.example.org`. Empty means no online rooms |
| `logo` | An SVG file in this folder with `viewBox="0 0 370 120"` and plain paths. Empty with a new name draws block letters |
| `icon`, `shareImage` | An SVG icon and a wide picture for link previews. Empty with a new name draws simple ones |

If you change `name`, the original logo disappears from the menus, the icon and the preview picture. The name can still be heard or seen in some recordings, pictures and credits. The credits must stay.

Your version does not contact our visitor counter or our room server. Online rooms need [a server of your own](server/salas/README.md).

---

# Haz tu propia versión

Puedes cambiar lo que quieras de GARÚA, compilarlo, ponerlo en línea y compartirlo gratis. A cambio:

- **Da crédito.** Di que tu versión se basa en GARÚA, de Adam Rosler y los colaboradores de GARÚA, enlaza este proyecto y conserva la página de créditos.
- **Comparte tus cambios con las mismas condiciones.** Si la gente puede jugar tu versión en línea, también debe poder obtener su código fuente.
- **Usa tu propio nombre y logo.** El nombre GARÚA y su logo están reservados.
- **Que siga siendo gratis para jugar.** Nuestro arte, voces, música y textos son para uso no comercial. Para vender una versión que los contenga, o ganar dinero con ella, necesitas antes permiso escrito de Adam Rosler.

## Ejemplos

**Agregas una misión y publicas el juego gratis en tu web.** Adelante. Elige un nombre y un logo, conserva los créditos y publica tu código modificado.

**Lo conviertes en otra ciudad para un proyecto del colegio.** Adelante, con los mismos cuatro puntos.

**Quieres poner el juego en Steam o en una tienda de apps y cobrar por él.** No se permite sin permiso escrito, aunque hayas cambiado el nombre, la ciudad o parte del arte. Lo mismo vale para contenidos de pago, suscripciones, entradas y publicidad alrededor del juego.

**Tomas solo el código y haces otro juego.** No puede quedar nada nuestro aparte del código: ni arte, modelos, texturas, animaciones, historia, diálogos, música, voces, sonidos, nombre o logo. La licencia del código, AGPL-3.0, lo permite, y también permite venderlo. Tienes que entregar el código fuente de tu versión bajo la AGPL, también a quienes solo la juegan en línea. Las partes hechas por terceros tienen sus propias condiciones.

Esta página explica la idea en palabras simples. Lo que vale son las licencias: [qué cubre cada una](LICENSE-SCOPE.txt), [AGPL-3.0](LICENSE), [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt).

## Cuidado con el mapa detallado

La carpeta `maps/municipal/` tiene datos del catastro que conservan las condiciones de sus fuentes. Estas no han confirmado una licencia y las nuestras no los cubren. Consulta a la fuente y lee [su aviso](maps/municipal/NOTICE.md) antes de publicar una versión que los incluya. El juego también funciona sin esa carpeta. Entonces usa `maps/open/`, un mapa menos exacto hecho con datos abiertos:

```sh
bash tools/open/without-survey.sh ../mi-juego
```

## Cómo hacerlo

1. Ponlo en marcha con `npm ci` y luego `npm start`.
2. Abre [game.config.json](game.config.json). Es el único lugar para tu nombre, tu logo y tus direcciones. La tabla de arriba explica cada campo.
3. Cambia lo que quieras. [MODDING.md](MODDING.md) empieza con una misión corta.
4. Compila con `npm run build`. La web queda en `dist/`. Sírvela por HTTPS con las cabeceras de `dist/_headers`. [Publicar gratis](docs/open/PUBLISH.md) (en inglés) muestra una forma, a mano o con GitHub.

Si cambias `name`, el logo original desaparece de los menús, el ícono y la imagen de vista previa. El nombre todavía puede oírse o verse en algunas grabaciones, imágenes y créditos. Los créditos deben quedarse.

Tu versión no se conecta a nuestro contador de visitas ni a nuestro servidor de salas. Para jugar en línea necesitas [un servidor propio](server/salas/README.md).
