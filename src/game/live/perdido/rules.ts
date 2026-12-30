// Pure rules, coordinates, payouts and bilingual lines for Yordy's lost mototaxi.
// Shared between desktop (src/game/live/perdido) and mobile (src/mobile/barrio/perdido.ts).
// Zero DOM, renderer or dialog-store imports so mobile never pulls desktop bundles.

export type Point3 = [number, number, number];
export type Pair = readonly [es: string, en: string];
export type End = 'left' | 'home' | 'parted' | 'wreck';
/** Kept in the save: how often he got home, when he may get lost again. */
export interface Book { home: number; met: number; next: number }
export interface Spot { berth: Point3; stand: Point3; yaw: number }

/** Always here, marked nowhere: a quiet street near the eastern edge of Miraflores. */
export const CORNER: Spot = { berth: [2360.14, 105.77, 477.94], stand: [2361.36, 105.77, 478.88], yaw: 2.486 };
/** Avenida Benavides, the last stretch at street level before the district line toward San Juan de Miraflores. */
export const EDGE: Point3 = [2909.8, 105.7, 804.1];
export const BEYOND: Point3 = [3177.9, 107.5, 805.7];

/** Game minutes until he gets lost again. */
export const AGAIN: Record<End, number> = { left: 0, home: 2 * 1440, parted: 1440, wreck: 3 * 1440 };
export const NEAR = 165;
export const FAR = 240;

export const AVENUE = /^(av\.?|avenida|malec[oó]n|v[ií]a|circuito)\b/i;
export const isAvenue = (street: string | undefined | null) => AVENUE.test(street ?? '');

/** Payout on reaching Benavides: S/ 30 the first time, S/ 15 on later visits. */
export const perdidoReward = (home: number) => home > 0 ? 15 : 30;
export const perdidoLostKey = (home: number): 'lost_0' | 'lost_1' | 'lost_2' =>
  home > 0 ? (['lost_1', 'lost_2'] as const)[(home - 1) % 2] : 'lost_0';

export const YORDY_META = {
  name: 'Yordy',
  role: ['Mototaxista, San Juan de Miraflores', 'Mototaxi driver, San Juan de Miraflores'] as Pair,
  model: 'm_adult_02',
  sex: 'm' as const,
  age: 'adult' as const,
  seed: 9150,
  coat: 0xb52d2c,
};

/** Name on the screen -> voice key. */
export const PERDIDO_VOICE: Record<string, string> = { Maca: 'maca', Teo: 'teo', Yordy: 'yordy', Serenazgo: 'sereno' };

export const PERDIDO_TABLE = {
  hail_0: ['¡Causa! ¡Causita! Una consulta sonsa: ¿esto es San Juan?', 'Buddy! Hey, buddy! Silly question: is this San Juan?', 'yelling', 'yordy'],
  hail_1: ['¡Habla! ¿Por dónde se sale a Pamplona Alta? Acá todo es edificio, pe.', 'Hey! Which way to Pamplona Alta? It is all apartment blocks round here.', 'yelling', 'yordy'],
  hail_2: ['Dos horas dando vueltas y ni un bache. Esto no es normal, causa.', 'Two hours driving round and not one pothole. This is not normal, man.', 'worried', 'yordy'],
  lost_0: ['Me perdí, causa. El GPS me mandó por acá.', 'I got lost, man. The GPS sent me this way.', 'embarrassed', 'yordy'],
  lost_1: ['Ya sé, ya sé. Otra vez yo. Ahora le puse «San Juan, por favor» y el GPS se rio.', 'I know, I know. Me again. This time I typed “San Juan, please” and the GPS laughed.', 'embarrassed', 'yordy'],
  lost_2: ['Te juro que esta vez me guié por el sol, causa. Estaba nublado.', 'I swear this time I steered by the sun, man. It was cloudy.', 'embarrassed', 'yordy'],
  where: ['¿Y a dónde ibas?', 'And where were you going?', 'amused', 'maca teo'],
  why: ['A San Juan de Miraflores, pues. Me dio flojera y puse «Miraflores» nomás.', 'To San Juan de Miraflores, of course. I got lazy and just typed “Miraflores”.', 'defensive', 'yordy'],
  stares: ['Acá con mototaxi soy perro en misa: todos me miran y nadie me dice nada. Dicen que se sale por Benavides.', 'With a mototaxi round here I am a dog in church: everybody stares, nobody says a word. They say Benavides is the way out.', 'worried', 'yordy'],
  you_drive: ['¿Sabes con manubrio? Ya fue, dale. El freno funciona, pero es tímido.', 'Can you handle handlebars? Whatever, go on. The brake works, but it is shy.', 'nervous', 'yordy'],
  i_drive: ['Sube, sube. Si algo suena, es normal. Si deja de sonar, te bajas.', 'Hop in. If something rattles, that is normal. If it stops rattling, get out.', 'cheerful', 'yordy'],
  no: ['Ya, pues. Acá me quedo. Total, el vigilante ya me saluda.', 'Fine. I will stay here. The guard already says hello to me anyway.', 'resigned', 'yordy'],
  taken: ['¡Oe, oe! ¡Espérame, pues, que atrás está mi menú!', 'Hey, hey! Wait for me, my lunch is in the back!', 'yelling', 'yordy'],
  ride_0: ['Mira esta pista, causa. Parece mesa de billar. La mía parece queso.', 'Look at this road, man. Smooth as a pool table. Mine looks like cheese.', 'awed', 'yordy'],
  ride_1: ['Ese perro tenía chaleco. ¡Chaleco! Yo no tengo chaleco.', 'That dog had a vest on. A vest! I do not own a vest.', 'incredulous', 'yordy'],
  ride_2: ['Mi señora cree que estoy en la playa. Técnicamente, cerca estoy.', 'My wife thinks I am at the beach. Technically, I am close.', 'sly', 'yordy'],
  ride_3: ['Abajo le pintaron «si lees esto, ya fue». Si alguien lo lee, mala señal.', 'Underneath they painted “if you can read this, it is over”. If anybody reads it, bad sign.', 'deadpan', 'yordy'],
  ride_4: ['Dieciocho soles me cobraron un café. ¡Dieciocho! Con eso le cambio la cadena.', 'Eighteen soles they charged me for a coffee. Eighteen! That buys me a new chain.', 'outraged', 'yordy'],
  fast: ['¡Causa, la lona no es airbag!', 'Man, the canvas is not an airbag!', 'panicked', 'yordy'],
  fly: ['¡ESTAMOS VOLANDO, CONCHASUMARE! ¡MI SUSPENSIÓN!', 'WE ARE FLYING, DAMN IT! MY SUSPENSION!', 'panicked', 'yordy'],
  tip: ['¡Tranquilo, siempre hace eso! Entre los dos la paramos.', 'Relax, it always does that! We can lift it together.', 'relieved', 'yordy'],
  hop_off: ['¿Ya te bajas? Ya, gracias. Derechito nomás, ¿no? Derechito...', 'Getting off already? All right, thanks. Straight on, yes? Straight on...', 'doubtful', 'yordy'],
  wreck: ['Mi moto... Todavía debo dieciocho cuotas, causa. Me voy en combi.', 'My bike... I still owe eighteen instalments, man. I am taking the bus.', 'broken', 'yordy'],
  combi: ['Te gané. En combi. Parado. Con una señora y su televisor encima.', 'Beat you to it. By minibus. Standing. Under a lady and her television.', 'triumphant', 'yordy'],
  home: ['¡Ya huele a anticucho y a bache! Gracias, causa. Toma, que no se diga.', 'I can smell beef skewers and potholes! Thank you, man. Here, take this, I pay my debts.', 'delighted', 'yordy'],
  bye: ['Cuando vayas a San Juan, te llevo gratis. Bueno, a sol cincuenta.', 'When you come to San Juan, I drive you for free. Well, one sol fifty.', 'warm', 'yordy'],
  patrol_0: ['Buenas. Al de la mototaxi: esto es Miraflores. ¿Se perdió o es una performance?', 'Good day. You in the mototaxi: this is Miraflores. Are you lost or is this performance art?', 'megaphone', 'sereno'],
  patrol_1: ['Tranquilo, no es multa. Acá nunca pasa nada y mi compañera quiere una foto.', 'Relax, no ticket. Nothing ever happens here and my partner wants a photo.', 'megaphone', 'sereno'],
  patrol_2: ['Lo escoltamos hasta el límite. Por su seguridad y por mis historias.', 'We will escort you to the district line. For your safety and for my stories.', 'megaphone', 'sereno'],
  patrol_3: ['Central, confirmo: tres llantas. Repito: tres. No, no he tomado.', 'Control, I confirm: three wheels. I repeat: three. No, I have not been drinking.', 'megaphone', 'sereno'],
  patrol_fast: ['Mototaxi, baje la velocidad. Se le está volando el techo.', 'Mototaxi, slow down. Your roof is taking off.', 'megaphone', 'sereno'],
  patrol_tip: ['Tres llantas y ni así. Que nadie grabe. Bueno, yo ya grabé.', 'Three wheels and still. Nobody film this. Well, I already did.', 'megaphone', 'sereno'],
  patrol_lost: ['Central, se nos escapó la mototaxi. Sí, jefa: una mototaxi. No se ría.', 'Control, the mototaxi got away. Yes, ma’am: a mototaxi. Please do not laugh.', 'radio', 'sereno'],
  patrol_bye: ['Hasta acá llega Miraflores. Fue un honor. La próxima, ponga «San Juan» completo.', 'Miraflores ends here. It was an honour. Next time type the whole “San Juan”.', 'megaphone', 'sereno'],
} as const;
export type PerdidoLine = keyof typeof PERDIDO_TABLE;

/** What he writes afterwards, one per visit. */
export const PERDIDO_LATER: readonly Pair[] = [
  ['Ya llegué, causa. Puse «San Juan» y me mandó a San Juan de Lurigancho. Pero conocí gente.', 'I made it, man. I typed “San Juan” and it sent me to San Juan de Lurigancho, the other end of Lima. But I met people.'],
  ['Hoy sí llegué a mi casa. A la primera. Mi señora no me reconoció.', 'Today I got home. First try. My wife did not recognise me.'],
  ['Le puse stickers nuevos: «Yo sobreviví a Miraflores». Ya me piden foto.', 'I got new stickers: “I survived Miraflores”. People are asking for photos already.'],
];

export const PERDIDO_TAKEN: Pair = [
  'Causa, soy Yordy, el de la mototaxi. Tu número me lo dio el vigilante, acá te conocen todos. Déjamela donde se acaba Miraflores, por Benavides. Yo voy en combi.',
  'Man, this is Yordy, the one with the mototaxi. The guard gave me your number, everybody knows you here. Leave it where Miraflores ends, on Benavides. I am taking the minibus.',
];

export const PERDIDO_FIRST_TOAST: Pair = [
  'Sí había mototaxi en Miraflores. Una.',
  'There was a mototaxi in Miraflores after all. One.',
];

export const PERDIDO_PROMPT: Pair = ['Hablar con el mototaxista', 'Talk to the mototaxi driver'];
export const PERDIDO_ASK: Pair = ['¿Qué le dices?', 'What do you say?'];
export const PERDIDO_CHOICES: readonly Pair[] = [
  ['Sube atrás. Manejo yo.', 'Get in the back. I am driving.'],
  ['Vamos. Yo voy atrás.', 'Let us go. I will sit in the back.'],
  ['Suerte, causa.', 'Good luck, man.'],
];
export const PERDIDO_GOALS = {
  drive: ['Lleva la mototaxi al límite del distrito, por Benavides', 'Take the mototaxi to the district line on Benavides'] as Pair,
  ride: ['Disfruta el paseo', 'Enjoy the ride'] as Pair,
  board: ['Súbete a la mototaxi', 'Get on the mototaxi'] as Pair,
  backSeat: ['Sube atrás', 'Get in the back'] as Pair,
  returnMoto: ['Vuelve a la mototaxi', 'Get back on the mototaxi'] as Pair,
  exit: ['Bájate', 'Get out'] as Pair,
  edgeLabel: ['Fin de Miraflores', 'End of Miraflores'] as Pair,
  payReason: ['Yordy, mototaxista', 'Yordy, mototaxi driver'] as Pair,
  hopOff: ['Bajarse', 'Hop off'] as Pair,
} as const;
