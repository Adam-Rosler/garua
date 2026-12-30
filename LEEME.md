# GARÚA

GARÚA es un juego para navegador ambientado en Miraflores, un distrito real de Lima, a escala 1:1. Puedes jugar una historia, manejar un taxi o pasear libremente, en computadora o celular.

**El código ya es abierto.** Adam Rosler, quien empezó GARÚA, ya no le dedicará tanto tiempo y le alegra que otros lo tomen y sigan construyendo. El juego sigue [en línea y gratis](https://garua-lima.pages.dev/?lang=es). A quienes lo han jugado, enviaron ideas o reportaron problemas: gracias.

[English](README.md) · [Haz tu propia versión](YOUR-VERSION.md#haz-tu-propia-versión) · [Cómo modificarlo](MODDING.md) · [Recursos](ASSETS.md) · [Servidor de salas](server/salas/README.md) · [Colaborar](CONTRIBUTING.md#colaborar)

![Parque Kennedy al anochecer, con gráficos Ultra](docs/play.png)

Imagen del juego del 29 de diciembre de 2026, versión de la mañana.

¿Te diviertes? [Invítale un emoliente a Adam](https://adam-rosler.itch.io/garua). Sin presión :)

El código es abierto. Nuestro arte, voces, música y textos se pueden usar y cambiar gratis, pero no vender. El nombre y el logo GARÚA están reservados. [Más abajo están los detalles](#licencias).

## Ponlo en marcha

Necesitas [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.12 o más reciente (incluye npm) y unos 20 GB libres. La descarga pesa unos 4 GB.

```sh
git clone --depth 1 https://github.com/Adam-Rosler/garua.git
cd garua
npm ci
npm start
```

Abre [http://127.0.0.1:5199](http://127.0.0.1:5199/?lang=es). La versión para celular está en [/?mobile=1](http://127.0.0.1:5199/?mobile=1&lang=es). También puedes usar **Code → Download ZIP** en GitHub, descomprimirlo y ejecutar los dos últimos comandos en esa carpeta.

**En computadora** necesitas un navegador con WebGPU, como una versión reciente de Chrome o Edge, con la aceleración gráfica activada. La versión para celular y las rutas usan WebGL. No hemos medido una tarjeta gráfica mínima. Si va lento, baja el nivel en **Ajustes → Gráficos**.

No necesitas cuenta, contraseña ni servicios de pago. Todo lo que carga el juego está en este repositorio.

## Compílalo

`npm run build` deja la web terminada en `dist/`, unos 3,5 GB. `npm run preview` la muestra en tu computadora. Sirve para cualquier alojamiento de archivos con HTTPS que use las cabeceras de `dist/_headers`.

## Juega en línea

Las salas necesitan un servidor pequeño. Para probarlo en tu computadora ejecuta `npm run rooms` en otra terminal y elige **En línea** en el juego. Para ponerlo en internet sigue [la guía del servidor](server/salas/README.md) (en inglés) y escribe su dirección en [game.config.json](game.config.json). Sin servidor funciona todo menos las salas. Las copias de este repositorio nunca se conectan a nuestro servidor de salas ni a nuestro contador de visitas.

## Pruébalo

`npm test` revisa tipos, herramientas, historia, actividades y conciertos. `npm run test:simulation` revisa física, vehículos, destrucción, combate y tráfico. `npm run test:relay` prueba las salas con Node 24 y `npm run rooms` en otra terminal.

## Qué cambia frente al juego oficial

- **Falta la banda invitada.** En el juego oficial toca como invitada una banda real. Sus grabaciones, nombres y rostros no están aquí, porque su permiso no cubre esto. En su lugar toca Doble Hoja, una banda inventada. El juego funciona sin esos archivos.
- No están la dirección del servidor de salas oficial, el contador de visitas ni el botón de apoyo.

Hay violencia, delitos y lenguaje fuerte, todo ficticio. Las voces se generan con IA. Los interiores, muchas fachadas y todos los sucesos son inventados. No uses el mapa para orientarte.

## Licencias

| Parte | Licencia | En resumen |
| --- | --- | --- |
| Nuestro código | [AGPL-3.0](LICENSE) | Úsalo, cámbialo y compártelo. Comparte el código de tu versión, también si solo se usa en línea |
| Nuestro arte, voces, música y textos | [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt) | Úsalos con crédito y con las mismas condiciones. Gratis para jugar, no para vender |
| Datos del mapa | [ODbL 1.0 y CC BY 4.0](docs/open/DATA.md) | Da crédito. Comparte los cambios a la base del mapa |
| **Ciudad detallada, `maps/municipal/`** | Condiciones de sus fuentes. Sin licencia confirmada | Nuestras licencias no la cubren. Consulta a la fuente antes de reutilizarla. [Lo que se sabe](maps/municipal/NOTICE.md) |
| Obras de terceros | [Sus propias licencias](docs/open) | Conserva los avisos |
| Nombre y logo GARÚA | Reservados | Usa los tuyos en tu versión |

Toda versión que use nuestro arte, voces, música o textos tiene que ser **gratis para jugar**. Nadie puede poner este juego en Steam, ni en otro lugar, y venderlo. Tampoco se permiten contenidos de pago, suscripciones ni publicidad sin permiso escrito de Adam Rosler. Cambiar el nombre o reemplazar algunas partes, como las voces, no cambia esto. Mientras quede algo de nuestro arte, modelos, texturas, animaciones, historia, diálogos, música, voces o sonidos, no se puede vender.

Solo el código del programa, sin nada de ese material, puede usarse en un juego comercial. En ese caso, la AGPL obliga a entregar a los jugadores todo el código fuente con la misma licencia. El texto exacto está en [LICENSE-SCOPE.txt](LICENSE-SCOPE.txt).

GARÚA es una obra de ficción independiente. Se ofrece tal cual, sin garantía, y no está afiliada a los lugares, instituciones o marcas que aparecen ni cuenta con su respaldo. Si tienes derechos sobre algo que está aquí, [avísanos y lo revisaremos](DISCLAIMER.md#tienes-derechos-sobre-algo-que-está-aquí).
