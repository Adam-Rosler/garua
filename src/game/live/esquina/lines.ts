import type { L } from '../../types';
import { T } from '../../util';
import { registerAll } from '../spoken';

export const PROMPTS = {
  tipClown: T('Dar propina al payaso (S/ 2)', 'Tip the street clown (S/ 2)'),
  buyFlowers: T('Comprar ramo de flores (S/ 15)', 'Buy a bouquet of flowers (S/ 15)'),
  giveChange: T('Dar sencillo (S/ 2)', 'Give spare change (S/ 2)'),
  petDog: T('Acariciar al perrito', 'Pet the stray dog'),
  feedDog: T('Dar un bocado y acariciar al perrito', 'Feed and pet the stray dog'),
  greetNight: T('Saludar', 'Say hello'),
} as const;

export const CLOWN_THANKS: readonly L[] = [
  T('¡Gracias, causita! ¡Buena onda en este tráfico!', 'Thanks, friend! Good vibes in this traffic!'),
  T('¡Eso! ¡Para la nariz nueva, jefe! ¡Siga con cuidado!', 'Nice one! For a new red nose! Drive safe!'),
  T('¡Qué grande! Un aplauso antes de que cambie a verde.', 'You are the best! One last flourish before the green light.'),
  T('¡Mil gracias! Así da gusto trabajar en el semáforo.', 'Many thanks! Makes working the red light worth it.'),
];

export const CLOWN_NO_CASH: L = T(
  'No tienes S/ 2 en el bolsillo. El payaso igual te regala una venia.',
  'You do not have S/ 2 on you. The clown still gives you a bow.',
);

export const FLOWER_SOLD: readonly L[] = [
  T('¡Llévelas fresquitas! Rosas y girasoles recién cortados.', 'Take them fresh! Just-cut roses and sunflowers.'),
  T('Gracias, casero. Un poquito de color para esta garúa.', 'Thank you! A bit of colour for this Lima mist.'),
  T('Con cariño, ahí van bien envueltas. ¡Vuelva pronto!', 'Wrapped nice and neat for you. Come back soon!'),
];

export const FLOWER_NO_CASH: L = T(
  'El ramo cuesta S/ 15. Te falta sencillo para llevarlo.',
  'The bouquet is S/ 15. You are a little short right now.',
);

export const CHANGE_THANKS: readonly L[] = [
  T('Dios te bendiga. Que tengas un buen día.', 'Bless you. Have a good day.'),
  T('Muchas gracias, de verdad ayuda bastante.', 'Thank you kindly, that really helps.'),
  T('Gracias por el sencillo. Cuídate mucho.', 'Thanks for the spare change. Take good care.'),
];

export const CHANGE_NO_CASH: L = T(
  'No llevas S/ 2 en efectivo ahora.',
  'You do not have S/ 2 in cash right now.',
);

export const DOG_PETTED: readonly L[] = [
  T('El chusquito mueve la cola feliz y se estira en la vereda.', 'The lean stray wags its tail happily and stretches on the pavement.'),
  T('Le rascas detrás de las orejas; te sigue con la mirada agradecida.', 'You scratch behind its ears; it looks up at you gratefully.'),
  T('Baja las orejas contento. Ya tienes un amigo más en el barrio.', 'Its ears relax happily. You have one more friend in the neighbourhood.'),
];

export const DOG_FED: readonly L[] = [
  T('Se come el bocado al toque y te mueve la cola sin parar.', 'It wolfs down the bite and wags its tail nonstop.'),
  T('Qué buen gesto. El perrito te acompaña un trecho por la vereda.', 'Kind gesture. The stray trots happily beside you for a bit.'),
];

/** Respectful, non-explicit nocturnal Lima street atmosphere along Avenida Arequipa. */
export const NIGHT_GREETINGS: readonly L[] = [
  T('Buenas noches. Está fría la garúa en la Arequipa hoy, ¿no?', 'Good evening. The mist along Arequipa is chilly tonight, isn’t it?'),
  T('Hola. Cuidado al cruzar por acá, de noche los carros vuelan.', 'Hello. Careful crossing here—cars fly down the avenue at night.'),
  T('Buenas noches. Larga la guardia bajo el poste, pero tranquila.', 'Good evening. Long night under the streetlamp, quiet so far.'),
  T('Qué tal. Abrígate bien, que la humedad se mete hasta los huesos.', 'Hey there. Bundle up, the damp gets right into your bones.'),
];

export const MONEY_REASONS = {
  clownTip: T('Propina al payaso de semáforo', 'Tip for traffic-light clown'),
  flowers: T('Ramo de flores de esquina', 'Corner bouquet of flowers'),
  change: T('Sencillo en la esquina', 'Spare change at the corner'),
} as const;

export const ACTIVITY_COPY = {
  title: T('Vida de esquina', 'Street Corner Life'),
  desc: T(
    'Recorre las esquinas de Lima: payasos en el semáforo, floristas, vecinos pidiendo sencillo, perros callejeros cruzando y la noche tranquila de la Av. Arequipa.',
    'Stroll through Lima’s street corners: traffic-light clowns, flower sellers, adults asking for spare change, lean stray dogs crossing, and the quiet night along Av. Arequipa.',
  ),
  label: T('Recorrer la vida de esquina', 'Tour street corner life'),
  goalClown: T('Acércate al semáforo y mira al payaso (o dale propina)', 'Head to the traffic light to see the clown (or leave a tip)'),
  goalFlower: T('Pasa por la esquina de la florista', 'Visit the corner flower seller'),
  goalChange: T('Pasa por la esquina vecina', 'Pass by the neighbourhood corner'),
  goalDog: T('Observa al perrito callejero cruzar la calle', 'Watch the stray dog cross the street'),
  goalNight: T('Camina de noche por la Av. Arequipa', 'Walk along Av. Arequipa at night'),
  doneTitle: T('Lima viva en cada esquina', 'Lima alive on every corner'),
  doneSub: T('Has recorrido los rincones del barrio', 'You have toured the neighbourhood corners'),
} as const;

/** whoever stands at the corner: one voice for each kind of person, and the same one every day */
export const VOICES = { clown: { m: 'payaso', f: 'payasa' }, flower: { m: 'florista_m', f: 'florista' }, change: { m: 'sencillo_m', f: 'sencillo_f' } } as const;
export const NIGHT_VOICES = ['arequipa_a', 'arequipa_b'] as const;
// Which voice knows which text. Everybody has at least two.
const share = (id: string, mood: string, texts: readonly L[], by: Record<string, number[]>) => { for (const [who, own] of Object.entries(by)) for (const i of own) registerAll(`esquina_${id}_${i}`, [who], mood, texts[i]); };
share('clown', 'clowning', CLOWN_THANKS, { payaso: [0, 1, 2], payasa: [1, 3] });
share('flores', 'vending', FLOWER_SOLD, { florista: [0, 1, 2], florista_m: [0, 2] });
share('sencillo', 'touched', CHANGE_THANKS, { sencillo_m: [0, 2], sencillo_f: [0, 1] });
share('noche', 'relaxed', NIGHT_GREETINGS, { arequipa_a: [0, 3], arequipa_b: [1, 2] });
