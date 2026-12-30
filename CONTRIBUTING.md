# Contributing

[Español](#colaborar)

Fixes, new places, missions, translations, bug reports and ideas are all welcome. You do not need to know the whole game to help.

## Start the game

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 or newer and about 20 GB of free space. To send changes later, press **Fork** on GitHub first and use the address of your fork.

```sh
git clone --depth 1 https://github.com/Adam-Rosler/garua.git && cd garua
npm ci
npm start
```

Open [http://127.0.0.1:5199](http://127.0.0.1:5199/?lang=en). When you save a file in `src/`, the page updates. If your computer struggles, work with the phone edition at [/?mobile=1](http://127.0.0.1:5199/?mobile=1&lang=en).

## Find something to do

- Issues marked [good first issue](https://github.com/Adam-Rosler/garua/labels/good%20first%20issue) are small and say where to look. Leave a comment before you start so that two people do not do the same work.
- To add a small mission without programming, follow [Your first side story](MODDING.md).
- For something big, such as a new district, open an issue first and describe it.

## Where things are

| You want to change | Look in |
| --- | --- |
| Missions and dialogue | [src/game/story](src/game/story), short stories in [src/game/live](src/game/live) |
| Driving | [src/vehicles](src/vehicles) |
| Walking, camera, controls | [src/player](src/player) |
| People and traffic | [src/actors](src/actors), [src/ai](src/ai) |
| Menus | [src/ui](src/ui) |
| Phone edition | [src/mobile](src/mobile) |
| Light, weather, water | [src/gfx](src/gfx) |
| Playing with friends | [src/online](src/online), [server/salas](server/salas) |
| Streets and buildings | [src/world](src/world), map files in `maps/`, explained in [ASSETS.md](ASSETS.md) |
| Models, sounds, voices | `assets/`, explained in [ASSETS.md](ASSETS.md) |

## Send a change

1. Make a branch in your fork: `git switch -c my-change`.
2. Change one thing. Play the part you changed, on a touch screen too if it is a menu.
3. Run `npm test`. If you touched driving, physics or combat, also run `npm run test:simulation`.
4. Push the branch and open a pull request. Say what changed and how to try it. A picture helps.

For new pictures, models, sounds or data, say where they come from and under which licence.

## What happens next

Adam Rosler is the only person who merges changes and publishes the official game. He works on GARÚA less than before, so an answer can take a while. A merged change is not in the online game until he publishes it.

You do not have to wait. You may build and publish your own version at any time, within the licences and under your own name and logo. [Make your own version](YOUR-VERSION.md) explains how.

## What we do not accept

- Real people as characters, home addresses, contact details, room codes or private messages. Use public places as references
- Files copied from other games, map services, films or websites, or files without a clear licence
- Real names for casinos and betting places. The ones in the game are invented
- Advertising, tracking, payments or betting with real money
- Insults against groups of people
- Passwords or keys, or addresses of private servers

Report security problems [privately](SECURITY.md).

## Your rights and ours

You keep the copyright in what you send. By opening a pull request you confirm that you made the contribution or may share it, and you agree that:

- it is published under the [licences of this project](LICENSE-SCOPE.txt): AGPL-3.0 for code, CC BY-NC-SA 4.0 for art, sound and writing, ODbL 1.0 for map data
- Adam Rosler may also use, change and license it under other terms, including commercially, worldwide, permanently and without payment.

If you do not agree with the second point, please open an issue with your idea and leave out the code or files.

---

# Colaborar

Aceptamos correcciones, lugares nuevos, misiones, traducciones, reportes de errores e ideas. No necesitas conocer todo el juego para ayudar.

## Pon el juego en marcha

Necesitas [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 o más reciente y unos 20 GB libres. Si vas a enviar cambios, primero pulsa **Fork** en GitHub y usa la dirección de tu fork.

```sh
git clone --depth 1 https://github.com/Adam-Rosler/garua.git && cd garua
npm ci
npm start
```

Abre [http://127.0.0.1:5199](http://127.0.0.1:5199/?lang=es). Cuando guardas un archivo de `src/`, la página se actualiza. Si tu computadora va lenta, trabaja con la versión para celular en [/?mobile=1](http://127.0.0.1:5199/?mobile=1&lang=es).

## Encuentra algo para hacer

- Los issues marcados [good first issue](https://github.com/Adam-Rosler/garua/labels/good%20first%20issue) son pequeños e indican dónde mirar. Deja un comentario antes de empezar para que dos personas no hagan lo mismo.
- Para agregar una misión corta sin programar, sigue [Your first side story](MODDING.md) (en inglés).
- Si es algo grande, como un distrito nuevo, abre primero un issue y descríbelo.

## Dónde está cada cosa

| Quieres cambiar | Mira en |
| --- | --- |
| Misiones y diálogos | [src/game/story](src/game/story), historias cortas en [src/game/live](src/game/live) |
| Manejo | [src/vehicles](src/vehicles) |
| Caminar, cámara, controles | [src/player](src/player) |
| Gente y tráfico | [src/actors](src/actors), [src/ai](src/ai) |
| Menús | [src/ui](src/ui) |
| Versión para celular | [src/mobile](src/mobile) |
| Luz, clima, agua | [src/gfx](src/gfx) |
| Jugar con amigos | [src/online](src/online), [server/salas](server/salas) |
| Calles y edificios | [src/world](src/world), mapas en `maps/`, explicados en [ASSETS.md](ASSETS.md) (en inglés) |
| Modelos, sonidos, voces | `assets/`, explicados en [ASSETS.md](ASSETS.md) (en inglés) |

## Envía un cambio

1. Crea una rama en tu fork: `git switch -c mi-cambio`.
2. Cambia una sola cosa. Juega la parte que cambiaste, también en pantalla táctil si es un menú.
3. Ejecuta `npm test`. Si tocaste manejo, física o combate, ejecuta también `npm run test:simulation`.
4. Sube la rama y abre un pull request. Explica qué cambió y cómo probarlo. Una imagen ayuda.

Si agregas imágenes, modelos, sonidos o datos, indica de dónde vienen y con qué licencia.

## Qué pasa después

Solo Adam Rosler acepta cambios y publica el juego oficial. Ahora le dedica menos tiempo a GARÚA, así que la respuesta puede tardar. Un cambio aceptado no aparece en el juego en línea hasta que él lo publica.

No tienes que esperar. Puedes compilar y publicar tu propia versión cuando quieras, respetando las licencias y con tu propio nombre y logo. Mira [cómo hacer tu propia versión](YOUR-VERSION.md#haz-tu-propia-versión).

## Qué no aceptamos

- Personas reales como personajes, domicilios, datos de contacto, códigos de sala ni mensajes privados. Usa lugares públicos como referencia
- Archivos copiados de otros juegos, servicios de mapas, películas o páginas web, ni archivos sin licencia clara
- Nombres reales de casinos y casas de apuestas. Los del juego son inventados
- Publicidad, rastreo, pagos ni apuestas con dinero real
- Insultos contra grupos de personas
- Contraseñas, claves ni direcciones de servidores privados

Reporta los problemas de seguridad [en privado](SECURITY.md).

## Tus derechos y los nuestros

Conservas los derechos de lo que envías. Al abrir un pull request confirmas que es tuyo o que puedes compartirlo, y aceptas que:

- se publique bajo las [licencias del proyecto](LICENSE-SCOPE.txt): AGPL-3.0 para código, CC BY-NC-SA 4.0 para arte, sonido y textos, ODbL 1.0 para datos del mapa
- Adam Rosler también pueda usarlo, cambiarlo y licenciarlo con otras condiciones, incluso comerciales, en todo el mundo, de forma permanente y sin pago.

Si no estás de acuerdo con el segundo punto, abre un issue con tu idea, sin código ni archivos.
