// Personal stories use the same line registry, gestures, subtitles and camera
// coverage as the main screenplay. Leave the player's display name to Identity.
import { blocks, lines } from '../../dialog';

const a = 'teo_ada', f = 'teo_fina', m = 'teo_milo', l = 'teo_lia', b = 'teo_bolo', t = 'teo';
export const names = { [a]: 'Ada', [f]: 'Fina', [m]: 'Milo', [l]: 'Lía', [b]: 'Bolo' };
type Row = [string, string, string, string];
const script = {
  // Primera térmica
  first: [
    [a, 'teasing', 'A ver, ¿cuántas velas doblabas por un vuelo?', 'Tell me, how many wings did you fold to earn one flight?'],
    [t, 'warm', 'Doce. Trece si me veías con ganas de irme.', 'Twelve. Thirteen if you caught me looking at the clock.'],
  ],
  log: [
    [a, 'focused', 'Tu firma. Acá en mi bitácora. ¿La reconoces?', 'Your signature. Here in my logbook. Recognize it?'],
    [t, 'dry', 'Hasta la mancha de café es mía, profe.', 'Even the coffee stain is mine, coach.'],
    [a, 'serious', 'Del parapuerto al faro. Seis segundos. Y te pagaron por llevar un sobre.', 'From launch to the lighthouse in six seconds. Paid to carry an envelope.'],
    [t, 'incredulous', 'Asu. ¿En qué me fui, en un misil? Ese vuelo nunca lo hice.', 'Whoa. Was I riding a missile? I never made that flight.'],
  ],
  test: [
    [a, 'instructive', 'Repítelo con mi reloj. Saca una foto del faro cuando llegues.', 'Fly it with my stopwatch. Take a picture of the lighthouse when you get there.'],
    [t, 'firm', 'Ya. Pero esta vez anotas el tiempo de verdad.', 'Deal. This time you write down my real time.'],
  ],
  up: [[t, 'relieved', 'Ahí está. La primera térmica.', 'There it is. My first thermal.']],
  expired: [[a, 'radio', 'Seis. Y todavía te veo desde acá.', 'Six. And I can still see you from here.']],
  framed: [[t, 'focused', 'Que salgan las franjas. Que se vea la hora.', 'Get the stripes in. Make sure the time shows.']],
  copied: [
    [a, 'grave', 'Mira el recibo de tus primeras doce velas. La misma mancha de café.', 'Look at the receipt for your first twelve wings. Same coffee stain.'],
    [t, 'realizing', 'Calcaron la firma con todo y mancha.', 'They copied my signature, stain and all.'],
    [a, 'low', 'Y detrás, el adelanto de José para el cartel Farallón. A tu nombre.', 'And on the back, José’s advance for the Farallón cartel. In your name.'],
  ],
  testify: [
    [t, 'firm', 'Mi firma de hoy va en la denuncia. Dame un lapicero.', 'Today I’m signing a statement. Give me a pen.'],
    [a, 'warm', 'Este sí es tu vuelo. Y este sí te lo firmo yo.', 'This flight really is yours. And I’ll sign it myself.'],
  ],
  protect: [
    [t, 'careful', 'Borra los nombres de los otros pilotos. Manda mi foto y el recibo.', 'Cover the other pilots’ names. Send my photo and the receipt.'],
    [a, 'soft', 'Siempre te quedabas a doblar la última vela. Hasta cuando era de otro.', 'You always stayed to fold the last wing. Even when it belonged to someone else.'],
  ],

  // Arena del norte
  north: [
    [t, 'nostalgic', 'En el bus guardé la mano en el bolsillo toda la noche. Por si sudaba la tinta.', 'On the bus I kept my hand in my pocket all night. I was scared I’d sweat the ink off.'],
    [f, 'dry', 'Bravazo tu plan. ¿Y dónde suda más la mano?', 'Genius plan. Where do you think your hand sweats most?'],
  ],
  palm: [
    [f, 'warm', 'Oye, norteño. ¿Todavía cargas esa mochila?', 'Hey, northerner. Still lugging that pack around?'],
    [t, 'nostalgic', 'Mi vieja me apuntó acá, en la palma, dónde me iban a dar chamba.', 'Mum wrote down where I’d find work, right here on my palm.'],
    [t, 'dry', 'Malecón Cisneros sí encontré. El número, ni a balas.', 'I found Malecón Cisneros. Never found that street number.'],
    [f, 'serious', 'Yo bajaba las maletas de ese bus. A todos los que venían del norte les ponían lo mismo.', 'I unloaded bags from that bus. Everyone from up north got the same thing.'],
  ],
  claim: [
    [f, 'instructive', 'Guardé tres mochilas sin dueño. Revisa las etiquetas. Tu mamá les bordaba un sol.', 'I kept three unclaimed bags. Check the tags. Your mum used to stitch a sun on them.'],
    [t, 'thoughtful', 'Con un rayito más largo. Para que sepa dónde queda mi casa.', 'One ray longer than the rest. To point the way home.'],
  ],
  wave: [[t, 'thoughtful', 'Una ola. Este venía de lejos.', 'A wave. This one came a long way.']],
  bird: [[t, 'dry', 'Una gaviota. Con mejor letra que la mía.', 'A gull. Better handwriting than mine.']],
  sun: [[t, 'touched', 'Un rayito más largo… Mamá.', 'One ray longer… Mum.']],
  snatch: [
    [m, 'alarmed', '¡Fina! Esa me toca a mí. ¡La del sol!', 'Fina! That one’s mine. The one with the sun!'],
    [f, 'shouting', '¡Milo! ¡Devuelve ese talón!', 'Milo! Give back that ticket stub!'],
  ],
  caught: [
    [m, 'breathless', 'Mi nombre está al otro lado, causa. Me dio roche.', 'My name’s on the back, man. I was ashamed.'],
    [t, 'soft', 'Tranqui. El mío también.', 'Easy. Mine’s there too.'],
    [m, 'grave', 'Seis diecisiete. Era la hora del recojo. A todos nos ofrecieron chamba.', 'Six seventeen. That was pickup time. They promised us all work.'],
    [m, 'ashamed', 'A mí me pagaban por cada pata que subía. Acá dice quién soltaba la plata.', 'They paid me for every guy who got on. Here’s who put up the cash.'],
    [t, 'reading', '«José. Movilidad para Farallón.» Pucha, mi vieja pensaba que era para volar.', '“José. Transport for Farallón.” Damn. Mum thought I’d be flying.'],
  ],
  warn: [
    [t, 'firm', 'Llama al norte. De tu celu. Que sepan que esa chamba es floro.', 'Call up north. On your phone. Tell them that job’s a lie.'],
    [m, 'relieved', '¿Te quedas hasta que me contesten?', 'Will you stay till they pick up?'],
    [t, 'warm', 'Hasta que contesten todos.', 'Till every last one picks up.'],
  ],
  speak: [
    [t, 'firm', 'Vamos donde Fina. Le cuentas lo que pasó y te acompaño a declarar.', 'We’ll go back to Fina. Tell her what happened and I’ll go with you to make a statement.'],
    [m, 'worried', '¿Y si se entera mi viejo?', 'What if my dad finds out?'],
    [t, 'tender', 'Le hablas tú primero. Yo también tengo una llamada pendiente.', 'Tell him yourself first. I owe someone a call too.'],
  ],

  // Cuenta pendiente
  tab: [
    [t, 'charming', 'Lía, justo hoy te iba a llamar.', 'Lía, I was just about to call you.'],
    [l, 'dry', 'Qué raro. La semana pasada también era justo hoy.', 'Funny. Last week you said the exact same thing.'],
  ],
  twice: [
    [l, 'firm', 'Una vela. Dos compradores. ¿A cuál de los dos le ibas a dar el aire?', 'One wing. Two buyers. Which one of us was getting the air?'],
    [t, 'embarrassed', 'Bolo me dejó una seña. Tú me pagaste todo. Ahorita te devuelvo…', 'Bolo left a deposit. You paid in full. I’ll pay you back right…'],
    [l, 'sharp', 'Guarda la plata. Quiero que mi hermano vuelva a volar.', 'Keep the money. I want my brother flying again.'],
    [b, 'hurt', 'Soy yo, pe. Mi hermana y yo te compramos la misma vela.', 'That’s me, man. My sister and I bought the same wing off you.'],
  ],
  open: [
    [b, 'serious', 'Me botaron por llevar sobres de Farallón. Juro que nunca vi uno.', 'They kicked me out for carrying Farallón’s envelopes. I swear I never saw one.'],
    [l, 'focused', 'Cuando me la vendiste, ¿la costura de la funda ya estaba así?', 'When you sold it to me, did the seam on the bag look like that?'],
    [t, 'worried', 'Esa pita roja no es mía. Pásame el descosedor.', 'That red thread isn’t mine. Pass me the seam ripper.'],
  ],
  inside: [
    [t, 'realizing', 'Doble fondo. Le cosieron el sobre a la funda.', 'False lining. They sewed the envelope into the wing bag.'],
    [b, 'reading', '«Fondo de José. Cartel Farallón. Segundo pago contra entrega».', '“José’s fund. Farallón cartel. Second instalment on delivery.”'],
    [l, 'hard', 'Nos creen si cuentas por qué tienes dos recibos. Delante de los dos.', 'They’ll believe us if you explain the two receipts. In front of both of us.'],
  ],
  confess: [
    [t, 'ashamed', 'La vendí dos veces. Me gasté la seña. Y dejé que te culparan a ti.', 'I sold it twice. I spent the deposit. And I let you take the blame.'],
    [b, 'soft', 'Pucha. Eso era todo lo que quería escuchar.', 'Man. That’s all I wanted to hear.'],
    [t, 'firm', 'Lía, mándales el audio. Mañana doblo velas hasta cubrir la seña.', 'Lía, send them the recording. Tomorrow I’ll fold wings until I’ve worked off the deposit.'],
  ],
  surrender: [
    [t, 'solemn', 'Vendí una vela dos veces. Bolo no vio el sobre. Te lo pongo por escrito.', 'I sold one wing twice. Bolo never saw the envelope. I’ll put that in writing.'],
    [t, 'soft', 'Y mi vela de repuesto es tuya, Bolo. Esa sí está a mi nombre.', 'And my spare wing’s yours, Bolo. That one really is mine.'],
    [l, 'warm', 'Mira, hermano. Dos velas. Por fin le salió la cuenta.', 'Look, little brother. Two wings. He finally got the maths right.'],
  ],

  // A second completed chapter changes the reading of the next clue.
  match: [[t, 'quiet', 'La misma rúbrica de José. Ya son dos papeles.', 'Same flourish in José’s signature. That makes two documents.']],
  third: [
    [t, 'focused', 'Pasajes, sobres, vuelos. José puso la plata para los tres.', 'Fares, envelopes, flights. José paid for all three.'],
    [t, 'firm', 'Y yo que creía que me había bajado del bus equivocado.', 'And I thought I’d just got off the wrong bus.'],
  ],
} satisfies Record<string, Row[]>;

export type Cue = keyof typeof script;
export const line = (cue: Cue) => 'origen_teo_' + cue;
export function learn() {
  for (const [cue, rows] of Object.entries(script)) {
    const prefix = line(cue as Cue);
    blocks[prefix] = rows.map(([who, mood, es, en], index) => {
      const id = prefix + '_' + index;
      lines.set(id, { id, who, mood, es, en });
      return id;
    });
  }
}
