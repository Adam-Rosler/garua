// Shared venue metadata, difficulty presets, stakes, and adult host dialogue for the 4 Lima minigames.
// Every spot is verified against Miraflores municipal GIS (tg_area_rec, tem_licencia_funcionamiento_pto),
// OSM sports features, public/data/props, and the 2022 5 cm municipal orthophoto. Zero invented shops or permanent walls.
// Zero runtime imports so mobile first-load never pulls desktop modules.
import type { L, P3 } from '../types';
const T = (es: string, en: string): L => ({ es, en });

export type VicioGameId = 'sapo' | 'karaoke' | 'fulbito' | 'fronton';
export type Difficulty = 0 | 1 | 2;

export interface DiffPreset {
  level: Difficulty;
  name: L;
  sub: L;
  target: number;
  prize: number;
}

export interface VicioVenue {
  id: VicioGameId;
  title: L;
  short: L;
  desc: L;
  place: L;
  label: L;
  icon: string;
  kind: 'chess' | 'football' | 'gym' | 'tour';
  mobileKind: 'game' | 'music';
  pos: P3;
  yaw: number;
  hours: [number, number];
  closed: L;
  stakes: [number, number, number];
  host: {
    id: string;
    name: string;
    nick: L;
    model: string;
    sex: 'm' | 'f';
    age?: string;
    seed: number;
    palette: Record<string, any>;
    idle: string;
    greet: L;
    win: L;
    lose: L;
    draw?: L;
    pass: L;
    quips: { good: L[]; bad: L[] };
  };
  diffs: [DiffPreset, DiffPreset, DiffPreset];
}

export const VICIO_VENUES: Record<VicioGameId, VicioVenue> = {
  // Source: Calle Juan Figari pedestrian bar terrace — props/-3_0.json (umbrella_patio), map.json (bar bv3abwfv:0, 7.1m),
  // municipal license tem_licencia_funcionamiento_pto.geojson (cod_manzana 0340, lote 006), 2022 5cm ortho -3_0.jpg.
  sapo: {
    id: 'sapo',
    title: T('Mesa de Sapo', 'Sapo Coin Table'),
    short: T('Sapo', 'Sapo'),
    desc: T(
      'Doce fichas de bronce ante la mesa tallada y el sapo de bronce con don Pepe.',
      'Twelve brass coins at the carved wooden frog table with Don Pepe.',
    ),
    place: T('Terraza · Calle Juan Figari', 'Terrace · Calle Juan Figari'),
    label: T('Jugar Sapo con don Pepe', 'Play Sapo with Don Pepe'),
    icon: 'sapo',
    kind: 'chess',
    mobileKind: 'game',
    pos: [-271.48, 0, 76.06],
    yaw: 1.01,
    hours: [14, 2],
    closed: T(
      'Guardaron las fichas de bronce. Don Pepe abre la mesa desde las 14:00.',
      'The brass coins are locked up. Don Pepe opens the table from 14:00.',
    ),
    stakes: [5, 10, 20],
    host: {
      id: 'vicio_pepe',
      name: 'Don Pepe',
      nick: T('Don Pepe «El Sapo»', 'Don Pepe “The Frog”'),
      model: 'm_adult_14',
      sex: 'm',
      seed: 7811,
      palette: { upper: 'burgundy', lower: 'khaki', scale: .96, build: .35 },
      idle: 'm_idle_neutral_02',
      greet: T(
        '«Toma las doce fichas, sobrino. Si le metes en la boca al sapo, la ronda la pago yo… en espíritu.»',
        '“Take twelve brass coins, pal. Land one in the frog’s mouth and the round’s on me… in spirit.”',
      ),
      win: T(
        '«¡Qué muñeca, caramba! A este sapo ya le da miedo abrir la boca contigo.»',
        '“What a wrist! Even the brass frog is scared to open its mouth around you.”',
      ),
      lose: T(
        '«Casi, casi… el sapo de Miraflores siempre jala dos milímetros a la izquierda.»',
        '“So close… every Miraflores frog leans two millimetres to the left.”',
      ),
      pass: T(
        '«Cuando quieras volver a escuchar bronce contra madera, acá estoy.»',
        '“Whenever you want to hear brass hit wood again, I’m right here.”',
      ),
      quips: {
        good: [
          T('«¡Directo a la boca! ¡Sapo maestro!»', '“Straight in the mouth! Master frog!”'),
          T('«¡Eso sonó a pura clase, sobrino!»', '“Now that sounded pure class!”'),
          T('«¡Por el puente, limpiecito!»', '“Right under the bridge, spotless!”'),
        ],
        bad: [
          T('«¡Uy! Le sacaste chispa al borde.»', '“Ouch! Knocked sparks off the rim.”'),
          T('«Esa ficha se fue a comprar emoliente.»', '“That coin went out for a warm drink.”'),
          T('«Suavecito nomás, no es teja de obra.»', '“Easy wrist, it’s not a brick.”'),
        ],
      },
    },
    diffs: [
      { level: 0, name: T('Tranquilo', 'Casual'), sub: T('Meta: 1 100 pts · Sin viento', 'Target: 1,100 pts · Calm air'), target: 1100, prize: 18 },
      { level: 1, name: T('Picante', 'Spicy'), sub: T('Meta: 1 850 pts · Brisa suave', 'Target: 1,850 pts · Light breeze'), target: 1850, prize: 32 },
      { level: 2, name: T('Campeonato', 'Championship'), sub: T('Meta: 2 650 pts · Brisa y pulso fino', 'Target: 2,650 pts · Breeze & tight release'), target: 2650, prize: 55 },
    ],
  },

  // Source: Pasaje San Ramón pedestrian bar promenade — open stone plaza (5.4m from bslf0t76, 5.3m from nearest prop),
  // flanked by bars bslf0t76:0 (8.9m) & bgt8imjb:0 (9.5m) in map.json, municipal licenses cod_manzana 0307/0340/0341, 2022 5cm ortho -3_0.jpg.
  karaoke: {
    id: 'karaoke',
    title: T('Karaoke de Barrio', 'Bar Karaoke'),
    short: T('Karaoke', 'Karaoke'),
    desc: T(
      'Canta valses, chicha y festejo al ritmo con Maribel en el Pasaje San Ramón.',
      'Sing vals, chicha and festejo on the beat with Maribel on Pasaje San Ramón.',
    ),
    place: T('Patio · Pasaje San Ramón', 'Patio · Pasaje San Ramón'),
    label: T('Agarrar el micro con Maribel', 'Grab the mic with Maribel'),
    icon: 'karaoke',
    kind: 'tour',
    mobileKind: 'music',
    pos: [-254.0, 0, 29.8],
    yaw: 1.50,
    hours: [18, 4],
    closed: T(
      'El micro descansa de día. Maribel prende la pantalla desde las 18:00.',
      'The mic rests by day. Maribel fires up the screen from 18:00.',
    ),
    stakes: [5, 10, 20],
    host: {
      id: 'vicio_maribel',
      name: 'Maribel',
      nick: T('Maribel «La China»', 'Maribel “La China”'),
      model: 'f_adult_08',
      sex: 'f',
      seed: 7822,
      palette: { upper: 'coral', lower: 'black_denim', scale: .95 },
      idle: 'f_idle_waiting_02',
      greet: T(
        '«El micro está calientito, causa. Nada de tararear bajito: ¡aquí se canta con pulmón de Miraflores!»',
        '“Mic’s nice and warm, friend. No mumbling — sing it with full Miraflores lungs!”',
      ),
      win: T(
        '«¡Bravazo! Hasta la mesa del fondo dejó su vaso para aplaudirte.»',
        '“Bravo! Even the back table put their glasses down to clap.”',
      ),
      lose: T(
        '«Le pusiste corazón, eso nadie te lo quita… pero la afinación salió a caminar.»',
        '“Full heart, nobody can deny that… though the pitch stepped out for air.”',
      ),
      pass: T(
        '«Cuando te animes a soltar el gallo, el micro te espera.»',
        '“Whenever you’re ready to belt one out, the mic is waiting.”',
      ),
      quips: {
        good: [
          T('«¡Asu, qué chorro de voz!»', '“Whoa, what a set of pipes!”'),
          T('«¡Eso, con sentimiento criollo!»', '“Yes! Pure Lima soul!”'),
          T('«¡La barra está prendida!»', '“The whole bar is lit!”'),
        ],
        bad: [
          T('«¡Uy, se escapó un gallo!»', '“Whoa, voice crack!”'),
          T('«¡Respira y agárralo en el coro!»', '“Breathe and catch the chorus!”'),
          T('«¡Un poquito más a tiempo, causa!»', '“Tighten up on the beat!”'),
        ],
      },
    },
    diffs: [
      { level: 0, name: T('Vals · Balcón sin Dueña', 'Vals · Balcón sin Dueña'), sub: T('Fácil · 3 pistas · Meta 65%', 'Easy · 3 lanes · Target 65%'), target: 65, prize: 20 },
      { level: 1, name: T('Chicha · Huayco de Amor', 'Chicha · Huayco de Amor'), sub: T('Medio · 3 pistas · Meta 74%', 'Medium · 3 lanes · Target 74%'), target: 74, prize: 35 },
      { level: 2, name: T('Festejo · Espigón', 'Festejo · Espigón'), sub: T('Difícil · 4 pistas · Meta 82%', 'Hard · 4 lanes · Target 82%'), target: 82, prize: 60 },
    ],
  },

  // Source: Complejo Deportivo Municipal "Chino Vásquez" turf futsal/soccer pitch — tg_area_rec.geojson (
  // COMPLEJO DEPORTIVO, CD Villarreal / Chino Vasquez), OSM way/359674191, real baked goal_futsal in props/-18_-7.json (-2237.05, -837.80, yaw 0),
  // 2022 5cm ortho -18_-7.jpg. Uses the real existing city goal (zero invented permanent structure).
  fulbito: {
    id: 'fulbito',
    title: T('Penales de Fulbito', 'Street Fulbito Penalties'),
    short: T('Fulbito', 'Fulbito'),
    desc: T(
      'Cinco penales en la cancha municipal del Chino Vásquez contra Braulio «El Profe». Apunta, mete comba y ataja.',
      'Five penalties on the Chino Vásquez municipal pitch against Braulio “El Profe”. Aim, curve, and dive.',
    ),
    place: T('Cancha · Complejo Chino Vásquez', 'Pitch · Chino Vásquez Complex'),
    label: T('Retar a Braulio a penales', 'Challenge Braulio to penalties'),
    icon: 'football',
    kind: 'football',
    mobileKind: 'game',
    pos: [-2237.05, 0, -831.6],
    yaw: 0.0,
    hours: [7, 23],
    closed: T(
      'Apagaron la cancha por la noche. Braulio vuelve a las 07:00 con la pelota bajo el brazo.',
      'The pitch lights are off. Braulio is back at 07:00 with the ball under his arm.',
    ),
    stakes: [5, 15, 25],
    host: {
      id: 'vicio_braulio',
      name: 'Braulio',
      nick: T('Braulio «El Profe»', 'Braulio “The Coach”'),
      model: 'm_sport_04',
      sex: 'm',
      seed: 7833,
      palette: { upper: 'royal', lower: 'black', scale: .99 },
      idle: 'm_idle_neutral_05',
      greet: T(
        '«Cinco y cinco, sin llorar si rebota en el fierro. Aquí cada ángulo tiene nombre propio.»',
        '“Five each, no crying if it hits the iron. Every top corner here has a name.”',
      ),
      win: T(
        '«¡Golazo de barrio! Me dejaste pintado como pared recién tarrajeada.»',
        '“Street screamer! Left me frozen like fresh plaster.”',
      ),
      lose: T(
        '«Te leí la mirada antes de correr, causa. Sigue practicando la comba.»',
        '“Read your eyes before your run-up, pal. Keep working on that curve.”',
      ),
      draw: T(
        '«Empate técnico. Nadie invita la gaseosa hoy.»',
        '“Dead even. Nobody’s buying the sodas today.”',
      ),
      pass: T(
        '«La cancha no se mueve; vuelve cuando calientes los chimpunes.»',
        '“The pitch isn’t going anywhere; come back when your boots are warm.”',
      ),
      quips: {
        good: [
          T('«¡Al ángulo del alcalde!»', '“Right into the mayor’s corner!”'),
          T('«¡Atajadón de selección!»', '“National-team save!”'),
          T('«¡Clavada en la red, sin anestesia!»', '“Buried in the net, no mercy!”'),
        ],
        bad: [
          T('«¡Fierro! Ese sonido duele más que perder.»', '“Post! That clang hurts worse than losing.”'),
          T('«¡A la tribuna de atrás!»', '“Straight into the bleachers!”'),
          T('«¡Me tiré por la foto nomás!»', '“Dived purely for the photo!”'),
        ],
      },
    },
    diffs: [
      { level: 0, name: T('Pichanga', 'Pickup'), sub: T('Braulio telegrafía sus tiros', 'Braulio telegraphs his shots'), target: 1, prize: 20 },
      { level: 1, name: T('Barrio Brava', 'Tough Block'), sub: T('Ataja ángulos y mete amagues', 'Reads corners & mixes feints'), target: 1, prize: 35 },
      { level: 2, name: T('Final de Loza', 'Court Final'), sub: T('Disparos fuertes y amagues rápidos', 'Blistering shots & sharp feints'), target: 1, prize: 60 },
    ],
  },

  // Source: Complejo Deportivo Municipal "Chino Vásquez" paved multi-sport concrete court — tg_area_rec.geojson (
  // COMPLEJO DEPORTIVO, tipo_uso PISO, CD Villarreal / Chino Vasquez), OSM way/359674190, 2022 5cm ortho -18_-7.jpg.
  // Miraflores' only permanent frontón wall (OSM way/443113148) is inside private Club Waikiki (way/291071075), so Don Lucho rolls out
  // a clearly mobile wheeled training wall for the match and removes it afterwards.
  fronton: {
    id: 'fronton',
    title: T('Paleta Frontón', 'Paleta Frontón'),
    short: T('Frontón', 'Frontón'),
    desc: T(
      'Deporte nacido en Lima en 1945. A siete puntos contra don Lucho y su pared móvil en el Chino Vásquez.',
      'Born in Lima in 1945. First to seven against Don Lucho and his mobile training wall at Chino Vásquez.',
    ),
    place: T('Losa · Complejo Chino Vásquez', 'Court · Chino Vásquez Complex'),
    label: T('Jugar Paleta Frontón con don Lucho', 'Play Paleta Frontón with Don Lucho'),
    icon: 'fronton',
    kind: 'gym',
    mobileKind: 'game',
    pos: [-2281.5, 0, -870.0],
    yaw: 0.0,
    hours: [6.5, 22],
    closed: T(
      'La losa cierra de noche. Don Lucho saca su pared móvil y su paleta desde las 06:30.',
      'The court closes overnight. Don Lucho wheels out his mobile wall and paddle from 06:30.',
    ),
    stakes: [5, 15, 25],
    host: {
      id: 'vicio_lucho',
      name: 'Don Lucho',
      nick: T('Don Lucho «El Zurdo»', 'Don Lucho “The Lefty”'),
      model: 'm_sport_03',
      sex: 'm',
      age: 'old',
      seed: 7844,
      palette: { upper: 'cream', lower: 'navy', hair: [2.4, 2.4, 2.45], scale: .96 },
      idle: 'm_idle_neutral_03',
      greet: T(
        '«Esto se inventó aquí en Lima en el 45, muchacho. Armé mi pared con ruedas en la losa: si la pelota besa la chapa roja, perdiste el punto.»',
        '“We invented this right here in Lima in ’45, kid. Rolled my training wall onto the court — kiss the red chapa strip and the point is gone.”',
      ),
      win: T(
        '«¡Bien jugado, caray! Hace años nadie me sacaba la lengua así en frontón.»',
        '“Well played! Nobody’s made me run like that on a frontón in years.”',
      ),
      lose: T(
        '«Las piernas viejas todavía mandan en la pared. Toma agua y pide revancha.»',
        '“Old legs still rule the wall. Drink some water and ask for a rematch.”',
      ),
      pass: T(
        '«Cuando quieras que vuelva a armar la pared móvil, acá me encuentras.»',
        '“Whenever you want me to wheel out the training wall again, find me here.”',
      ),
      quips: {
        good: [
          T('«¡Qué dejadita tan venenosa!»', '“What a wicked drop-shot!”'),
          T('«¡Paletazo limpio, al rincón!»', '“Clean drive straight to the corner!”'),
          T('«¡Asu, ese mate casi mueve las ruedas!»', '“Whoa, that smash nearly shook the casters!”'),
        ],
        bad: [
          T('«¡Chapa! Ese latón nunca miente.»', '“Chapa! That red strip never lies.”'),
          T('«¡Se fue larga, hasta el arco!»', '“Too long — past the back line!”'),
          T('«¡Dos botes! Te faltó media zancada.»', '“Double bounce! Half a step short.”'),
        ],
      },
    },
    diffs: [
      { level: 0, name: T('Peloteo', 'Warm-up'), sub: T('A 7 pts · Ritmo parejo', 'First to 7 · Steady rallies'), target: 7, prize: 20 },
      { level: 1, name: T('Cancha Viva', 'Live Court'), sub: T('A 7 pts · Cruzados rápidos', 'First to 7 · Fast cross-court'), target: 7, prize: 35 },
      { level: 2, name: T('Zurdo Bravo', 'Master Lefty'), sub: T('A 7 pts · Dejaditas y mates', 'First to 7 · Drop-shots & smashes'), target: 7, prize: 60 },
    ],
  },
};

export const VICIO_LIST: VicioVenue[] = [
  VICIO_VENUES.sapo,
  VICIO_VENUES.karaoke,
  VICIO_VENUES.fulbito,
  VICIO_VENUES.fronton,
];
