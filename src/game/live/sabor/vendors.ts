// The carts that players asked for: emoliente, sandwiches, lomo saltado, Tía Veneno at night, ice cream and bread by day,
// and the man who is not frying. Every name, sign and line is ours; the places are free pavement, checked against the city data.
import type { L } from '../../types';
import { T } from '../../util';
import type { Kind } from './kinds';
import type { Lines, StallDef } from './menu';

/** Who sells small change never haggles: these lines are only there for whoever tries */
const calm = (o: Pick<Lines, 'hello' | 'bye' | 'broke' | 'serve' | 'cry'> & Partial<Lines>): Lines => ({
  counter: [T('Precio de vereda, mi estimado. Más abajo ya es sótano.', 'Pavement price, my friend. Any lower is the basement.')],
  last: [T('Ese es el precio, y es buen precio.', 'That’s the price, and it’s a good one.')],
  insult: [T('Con eso ni el vasito.', 'That won’t even buy the cup.')],
  deal: [T('Ya está. Servido.', 'There you go. Served.')],
  yapaYes: T('Su yapita, para que vuelva.', 'A little extra, so you come back.'), yapaNo: T('Otro día hay yapa.', 'An extra another day.'),
  back: [T('Venga, venga, no se vaya así.', 'Come on, don’t leave like that.')], ...o,
});

const JULIA = calm({
  hello: [T('Buenas, joven. ¿Con bastante limón o con miedo?', 'Hello there. Plenty of lime, or are you scared?'), T('Cebada, linaza, cola de caballo. Lo demás es secreto profesional.', 'Barley, flax, horsetail. The rest is a professional secret.'), T('Ya volvió. ¿Vio que sí camina uno mejor?', 'You’re back. See? One does walk better.')],
  bye: T('Vaya abrigado. O vuelva por emoliente.', 'Go wrapped up. Or come back for emoliente.'), broke: T('Le falta sencillo. El emoliente espera, no se enfría.', 'You’re short of change. The emoliente will wait, it doesn’t get cold.'),
  serve: [T('Sople. Está que hierve la salud.', 'Blow on it. That’s health at boiling point.'), T('Tómelo despacio y después corra.', 'Drink it slowly, then run.')],
  cry: [T('¡Emoliente, emoliente! ¡Calientito pa’l frío!', 'Emoliente, emoliente! Nice and hot against the cold!'), T('¡Su emoliente, su pan con palta! ¡Que levanta muertos y practicantes!', 'Emoliente and avocado rolls! Raises the dead and the interns!')],
});
const BETO: Lines = {
  hello: [T('Habla. ¿Butifarra, chicharrón o triple? Las tres tienen razón.', 'Talk to me. Butifarra, pork belly or triple? All three are right.'), T('El pan salió hace diez minutos. Yo, hace veinte años.', 'The bread came out ten minutes ago. I came out twenty years ago.'), T('El de siempre. Ya le estoy cortando la cebolla.', 'The usual. I’m already slicing your onion.')],
  counter: [T('Por esa plata va el pan solo, y triste.', 'For that money you get the bread alone, and sad.'), T('Suba un poco: el jamón es del país, no del aire.', 'Go up a bit: the ham is from the country, not from thin air.'), T('¿Y la sarsa? ¿La pone usted?', 'And the relish? Are you bringing it?')],
  last: [T('Último, y le aprieto bien el pan.', 'Last price, and I’ll press the roll nice and tight.'), T('De ahí no bajo ni por la escalera.', 'I’m not going down from there, not even by the stairs.')],
  insult: [T('Con eso le alcanza para olerlo. De lejos.', 'That covers smelling it. From a distance.')],
  deal: [T('Ya. Sale con doble sarsa y sin rencores.', 'Right. Coming up with double relish and no hard feelings.'), T('Trato. Agárrelo con las dos manos.', 'Deal. Hold it with both hands.')],
  yapaYes: T('De yapa, más cebolla. No bese a nadie.', 'Extra onion on the house. Don’t kiss anyone.'), yapaNo: T('Rebaja y yapa, no. Elija una.', 'Discount and extra, no. Pick one.'),
  back: [T('Oiga, vuelva. El sánguche ya sabía su nombre.', 'Hey, come back. The sandwich already knew your name.')], bye: T('Ya le va a dar hambre a las dos cuadras.', 'You’ll be hungry two blocks from here.'), broke: T('No llega, varón. Junte y lo espero.', 'You’re short, friend. Save up, I’ll be here.'),
  serve: [T('Cuidado, que gotea. Es buena señal.', 'Careful, it drips. That’s a good sign.'), T('Si se le cae la cebolla, es suya igual.', 'If the onion falls out, it’s still yours.')],
  cry: [T('¡Butifarra, pan con chicharrón! ¡Con su sarsa, con su camote!', 'Butifarra, pork belly rolls! With relish, with sweet potato!'), T('¡Lleve su sánguche, que el almuerzo está lejos!', 'Get your sandwich, lunch is far away!')],
};
const MECHE: Lines = {
  hello: [T('¿Lomito? Fuego alto, cebolla que cruje y papa que no se rinde.', 'Lomo? High flame, onion that crunches and chips that never surrender.'), T('Siéntase en su casa. Pero coma más rápido, que se enfría.', 'Make yourself at home. But eat faster, it gets cold.'), T('Otra vez usted. El wok lo reconoció antes que yo.', 'You again. The wok recognised you before I did.')],
  counter: [T('¿Y quién le paga al fuego? El fuego también come.', 'And who pays the fire? Fire eats too.'), T('Es lomo, no es recuerdo de lomo. Suba.', 'It’s beef, not the memory of beef. Go up.'), T('Trae arroz Y papas. Son dos platos que se quieren.', 'It has rice AND chips. That’s two dishes in love.')],
  last: [T('Último precio, y se lo salteo cantando.', 'Last price, and I’ll sing while I toss it.'), T('Hasta ahí. Más abajo se me apaga la hornilla.', 'That’s it. Any lower and the burner goes out.')],
  insult: [T('Con eso le saltéo la cebolla. Sola. Llorando.', 'For that I’ll toss you the onion. Alone. Crying.')],
  deal: [T('¡Sale un lomo! ¡Atrás, que hay candela!', 'One lomo coming up! Stand back, there’s fire!'), T('Hecho. Mire el fuego, que es gratis.', 'Done. Watch the flames, they’re free.')],
  yapaYes: T('De yapa, más juguito para el arroz.', 'Extra gravy for the rice, on the house.'), yapaNo: T('Ya le rebajé, no me saltee a mí.', 'I’ve already come down, don’t toss me too.'),
  back: [T('¡Venga, venga! Ya eché el aceite.', 'Come back, come back! The oil’s already in.')], bye: T('Se va oliendo a lomo. Peor para usted.', 'You leave smelling of lomo. Worse for you.'), broke: T('No le alcanza, corazón. El lomo no fía.', 'You’re short, dear. The beef gives no credit.'),
  serve: [T('Primero mírelo. Después cómalo. En ese orden.', 'Look at it first. Then eat it. In that order.'), T('El arroz es para el jugo. No lo desperdicie.', 'The rice is for the gravy. Don’t waste it.')],
  cry: [T('¡Lomo saltado! ¡Con papas, con arroz, con fuego!', 'Lomo saltado! With chips, with rice, with fire!'), T('¡Recién salteado, señores! ¡Se quema el que no come!', 'Freshly tossed, ladies and gentlemen! Only those who don’t eat get burnt!')],
  late: T('Ya voy cerrando la hornilla. Hágame una oferta decente.', 'I’m about to turn off the burner. Make me a decent offer.'),
};
const VENENO: Lines = {
  hello: [T('Bienvenido donde la Tía Veneno. Nadie se ha muerto. De hambre, nadie.', 'Welcome to Tía Veneno’s. Nobody has died. Of hunger, nobody.'), T('El apodo me lo puso mi ex. La sazón se la quedó él: en la memoria.', 'My ex gave me the nickname. All he kept of the cooking is the memory.'), T('Volviste, valiente. ¿Doble crema?', 'You came back, brave one. Double sauce?')],
  counter: [T('Ay, no. A esta hora hasta la papa cobra recargo.', 'Oh no. At this hour even the potatoes charge extra.'), T('Barato es aguantar hambre. Esto es comida.', 'Going hungry is cheap. This is food.'), T('Sube, que son las mil y quinientas y yo sigo de pie.', 'Go up, it’s the middle of the night and I’m still standing.')],
  last: [T('Último, y te pongo todas las cremas.', 'Last price, and you get every sauce.'), T('De ahí no baja ni el huevo.', 'Not even the egg goes lower than that.')],
  insult: [T('¿Eso es para mí o para el taxi?', 'Is that for me or for the taxi?')],
  deal: [T('¡Sale! Con mayonesa, kétchup, mostaza, ají y perdón.', 'Coming up! Mayo, ketchup, mustard, chilli and forgiveness.'), T('Ya. Limpia mi plancha, limpias tus penas.', 'Right. Clean griddle, clean conscience.')],
  yapaYes: T('De yapa, papitas al hilo. Veneno del bueno.', 'Extra shoestring potatoes. The good kind of poison.'), yapaNo: T('Yapa y rebaja juntas, ni en Navidad.', 'An extra and a discount together, not even at Christmas.'),
  back: [T('¡Oye! Vuelve, que de noche nadie decide bien.', 'Hey! Come back, nobody decides well at night.')], bye: T('Vas a soñar con mi salchipapa.', 'You’ll dream of my salchipapa.'), broke: T('Te lo gastaste todo antes, ¿no? Se nota.', 'You spent it all earlier, didn’t you? It shows.'),
  serve: [T('Come, que esto cura lo que hiciste hoy.', 'Eat, this cures whatever you did today.'), T('Una servilleta por persona. Es la ley de la noche.', 'One napkin per person. It’s the law of the night.')],
  cry: [T('¡Lomo saltado, salchipapa, hamburguesa! ¡Pase, que el veneno es cariño!', 'Lomo saltado, salchipapa, burgers! Come on, the poison is just love!'), T('¡Todavía hay, todavía hay! ¡La noche es larga y la papa crocante!', 'Still some left, still some left! The night is long and the chips are crisp!')],
};
const HIELO = calm({
  hello: [T('¡Barquillo, marciano! ¿Lúcuma o maracuyá?', 'Cone or ice pop! Lúcuma or passion fruit?'), T('Corre, que se derrite. Yo también, con este sol.', 'Hurry, it’s melting. So am I, in this sun.'), T('Mi cliente fiel. Hoy la lúcuma está de película.', 'My faithful customer. The lúcuma is something else today.')],
  bye: T('Nos vemos, si no me derrito.', 'See you, if I don’t melt first.'), broke: T('Te falta un poquito. El frío no fía.', 'You’re a little short. The cold gives no credit.'),
  serve: [T('Por arriba primero, que chorrea.', 'From the top first, it drips.'), T('Si te duele la frente, vas muy rápido.', 'If your forehead hurts, you’re going too fast.')],
  cry: [T('¡Heladooos! ¡Barquillo de lúcuma, marciano de maracuyá!', 'Ice creeeam! Lúcuma cones, passion fruit pops!'), T('¡A refrescarse, que el triciclo no espera!', 'Cool down, the tricycle won’t wait!')],
});
const EUSEBIO = calm({
  hello: [T('Pan calientito, patrón. Escuche cómo cruje.', 'Warm bread, boss. Listen to that crunch.'), T('Buenas. Francés o chancay. De los dos me siento orgulloso.', 'Morning. French roll or chancay. I’m proud of both.'), T('A usted ya ni le toco la corneta. Viene solo.', 'For you I don’t even sound the horn any more. You come by yourself.')],
  bye: T('Mañana paso de nuevo. El pan no descansa.', 'I’ll come by again tomorrow. Bread never rests.'), broke: T('Le falta, vecino. Mañana me completa… mejor hoy.', 'You’re short, neighbour. Pay me tomorrow… better today.'),
  serve: [T('No lo apriete, que llora.', 'Don’t squeeze it, it cries.'), T('Cómase uno en el camino. Todos lo hacen.', 'Eat one on the way. Everybody does.')],
  cry: [T('¡Paaan calientito! ¡Francés, chancay!', 'Waaarm bread! French rolls, chancay!'), T('¡El pan, casera, el pan! ¡Que se acaba la corneta!', 'Bread, neighbour, bread! Before the horn wears out!')],
});
const FERMIN = calm({
  hello: [T('No estoy friendo.', 'I’m not frying.'), T('Antes de que preguntes: no.', 'Before you ask: no.'), T('Tú de nuevo. Sigo sin freír.', 'You again. Still not frying.')],
  bye: T('Corre la voz: no estoy friendo.', 'Spread the word: I’m not frying.'), broke: T('Te falta plata. Y a mí me falta freír, pero no pienso.', 'You’re short of money. And I’m short of frying, but I don’t intend to.'),
  serve: [T('Provecho. Está frito. Frío, pero frito.', 'Enjoy. It’s fried. Cold, but fried.'), T('Cómelo, y si preguntan, yo no fui.', 'Eat it, and if anybody asks, it wasn’t me.')],
  cry: [T('¡Por las huevas, no estoy friendo!', 'Forget it, I’m not bloody frying!'), T('¡Atención: no estoy friendo! ¡Repito: no estoy friendo!', 'Attention: I am not frying! I repeat: I am not frying!'), T('¡Señora de la bolsa verde: tampoco para usted!', 'Lady with the green bag: not for you either!'), T('¡No hay humo, no hay aceite, no hay fe!', 'No smoke, no oil, no faith!'), T('¡Pregunten nomás: por las huevas!', 'Go ahead and ask: it’s bloody pointless!')],
});

const DOMITILA = calm({
  hello: [T('Buenas, buenas. Papa rellena recién salida. ¿Verde, amarilla, roja o morada?', 'Hello, hello. Stuffed potatoes, just out of the pan. Green, yellow, red or purple?'), T('Primero elija la crema. La papa ya la eligió a usted.', 'Choose the sauce first. The potato has already chosen you.'), T('Volvió. ¿Ya se le fue lo morado de la camisa?', 'You’re back. Did the purple come out of your shirt?')],
  bye: T('Vaya nomás. Las cremas brillan, me encuentra hasta de noche.', 'Go on, then. The sauces glow, you’ll find me even at night.'), broke: T('Le falta sencillo. Mirar los colores es gratis.', 'You’re short of change. Looking at the colours is free.'),
  serve: [T('Ábrala despacito, que adentro está el tesoro.', 'Open it slowly, the treasure is inside.'), T('Con su salsa criolla. Y no llore, es la cebolla.', 'With its salsa criolla. And don’t cry, it’s the onion.')],
  cry: [T('¡Papa rellena, papa rellena! ¡Verde, amarilla, roja, morada!', 'Stuffed potatoes, stuffed potatoes! Green, yellow, red, purple!'), T('¡Elija su crema, casero, que la papa se enfría!', 'Choose your sauce, dear, the potato’s getting cold!')],
});

/** The man who is not frying. Which lines come at which insistence; both editions play the same scene */
export const JOKE = {
  asks: [T('Un pescado frito, por favor', 'One fried fish, please'), T('Pero el letrero dice «Se vende pescado frito»', 'But the sign says “Fried fish for sale”'), T('Entonces, ¿a qué hora fríe?', 'So, what time do you fry?')],
  leave: T('Ya, no insisto', 'All right, I give up'),
  /** first the short answer */ one: T('¿Tú también? No. Estoy. Friendo.', 'You too? I. Am. Not. Frying.'),
  /** the sign against the loudspeaker */ two: [T('El letrero es de ventas. El parlante es de operaciones. Son áreas distintas.', 'The sign is Sales. The loudspeaker is Operations. Different departments.'), T('Un ratito.', 'One moment.')],
  /** into the loudspeaker, for the whole street */ shout: [T('¡ATENCIÓN, VEREDA! ¡Acá hay uno que NO ENTIENDE!', 'ATTENTION, PAVEMENT! We have one here who DOES NOT GET IT!'), T('¡POR LAS HUEVAS, NO ESTOY FRIENDO!', 'FORGET IT, I’M NOT BLOODY FRYING!')],
  /** the people who watch */ crowd: [T('¡Ya pues, fríele uno!', 'Come on, fry them one!'), T('Yo vengo por el parlante. El pescado ni lo he visto.', 'I come for the loudspeaker. I’ve never even seen the fish.')],
  /** and the grammar */ three: [T('Freí a las seis de la mañana. Ya está FRITO. Friendo, no. Frito, sí.', 'I fried at six in the morning. It IS fried. Frying, no. Fried, yes.'), T('Nadie pregunta bien en este país. ¿Lo quieres o no? Quince soles.', 'Nobody asks properly in this country. Do you want it or not? Fifteen soles.')],
  buy: T('Uno frito, entonces', 'One fried, then'), no: T('Ya se me quitó el hambre', 'I’ve lost my appetite'),
  sold: T('¡SE VENDIÓ UNO! ¡Pero NO estoy friendo!', 'SOLD ONE! But I’m NOT frying!'),
  again: T('Frito, ¿no? Frito. Aprendió.', 'Fried, right? Fried. You learned.'),
};

const guest = (model: string, seed: number, upper: string, lower: string, at: [number, number], sit = false) => ({ model, sex: model[0] as 'm' | 'f', seed, palette: { upper, lower }, at, ...(sit ? { sit } : {}) });
const three = (a: string, b: string, c: string, s: number, u: string[]) => [guest(a, s, u[0], 'charcoal', [-1.0, 1.5]), guest(b, s + 1, u[1], 'mid_denim', [-1.9, 1.2]), guest(c, s + 2, u[2], 'navy', [2.1, 1.5], true)];
const two = (a: string, b: string, s: number, u: string[]) => [guest(a, s, u[0], 'charcoal', [-1.15, 1.35]), guest(b, s + 1, u[1], 'mid_denim', [1.75, 1.4])];

export const VENDORS: StallDef[] = [
  { id: 'julia', kind: 'emoliente', name: 'Doña Julia', sign: 'Emoliente Doña Julia', menu: ['emoliente', 'pan_palta'], pos: [-117, -124], yaw: -2.6, hours: [6, 11], also: [17, 23.5], vendor: { model: 'f_adult_13', sex: 'f', age: 'adult', seed: 9304, palette: { upper: 'forest', lower: 'charcoal', build: .6, scale: .92 } }, lines: JULIA, guests: three('m_adult_10', 'f_adult_08', 'm_business_03', 9341, ['navy', 'coral', 'sky']) },
  { id: 'beto', kind: 'sanguche', name: 'Don Beto', sign: 'Donde Beto · pan del día', menu: ['butifarra', 'chicharron', 'triple', 'jugo'], pos: [5.8, -218.28], yaw: -2.269, hours: [10, 22], vendor: { model: 'm_adult_16', sex: 'm', age: 'adult', seed: 9305, palette: { upper: 'white', lower: 'black', build: .7 } }, lines: BETO, guests: three('f_adult_03', 'm_adult_12', 'f_adult_11', 9351, ['lilac', 'mustard', 'teal']) },
  { id: 'meche', kind: 'wok', name: 'Meche', sign: 'El wok de Meche', menu: ['lomo', 'chaufa', 'chicha'], pos: [-67.45, 323.63], yaw: 1.571, hours: [11.5, 16.5], late: 15.5, vendor: { model: 'f_adult_17', sex: 'f', age: 'adult', seed: 9306, palette: { upper: 'red', lower: 'charcoal', build: .5 } }, lines: MECHE, guests: three('m_adult_17', 'f_adult_15', 'm_adult_05', 9361, ['royal', 'cream', 'olive']) },
  { id: 'veneno', kind: 'veneno', name: 'Tía Veneno', sign: 'Solo mata el hambre', menu: ['lomo', 'salchipapa', 'hamburguesa', 'chaufa', 'chicha'], pos: [-274.6, 92.2], yaw: 1.178, hours: [20, 4], late: 2.5, vendor: { model: 'f_adult_01', sex: 'f', age: 'adult', seed: 9307, palette: { upper: 'purple', lower: 'black', build: .6 } }, lines: VENENO, guests: three('m_adult_18', 'f_adult_07', 'm_adult_11', 9371, ['black', 'fuchsia', 'red']) },
  { id: 'chicho', kind: 'helado', name: 'Chicho', sign: 'Lúcuma · maracuyá', menu: ['helado', 'marciano'], pos: [-1001.4, 417.65], yaw: -1.178, hours: [10, 18.5], vendor: { model: 'm_adult_06', sex: 'm', age: 'adult', seed: 9308, palette: { upper: 'cream', lower: 'navy' } }, lines: HIELO, guests: two('f_adult_05', 'm_adult_03', 9381, ['yellow', 'mint']) },
  { id: 'nelly', kind: 'helado', name: 'Doña Nelly', sign: 'Lúcuma · maracuyá', menu: ['helado', 'marciano'], pos: [-159, 1157], yaw: 2.356, hours: [10, 18.5], vendor: { model: 'f_adult_02', sex: 'f', age: 'adult', seed: 9309, palette: { upper: 'cream', lower: 'navy', build: .5, scale: .94 } }, lines: HIELO, guests: two('m_adult_12', 'f_adult_11', 9391, ['sky', 'coral']) },
  { id: 'eusebio', kind: 'pan', name: 'Don Eusebio', sign: 'Francés · chancay', menu: ['pan_bolsa', 'chancay'], pos: [-754.8, 205.2], yaw: 0.785, hours: [6, 9.5], also: [16.5, 19.5], vendor: { model: 'm_adult_10', sex: 'm', age: 'adult', seed: 9310, palette: { upper: 'white', lower: 'khaki' } }, lines: EUSEBIO, guests: two('f_adult_15', 'm_adult_08', 9441, ['mint', 'olive']) },
  { id: 'fermin', kind: 'pescado', name: 'Don Fermín', sign: 'Se vende pescado frito', menu: ['pescado_frito'], pos: [-125.5, 29.5], yaw: 0.4, hours: [11, 20], vendor: { model: 'm_adult_13', sex: 'm', age: 'old', seed: 9320, palette: { upper: 'teal', lower: 'charcoal', build: .9, scale: .94, hair: [2.4, 2.4, 2.45] } }, lines: FERMIN, guests: two('f_adult_03', 'm_business_03', 9451, ['burgundy', 'sky']) },
  { id: 'domitila', kind: 'papa', name: 'Doña Domitila', sign: 'Las cuatro cremas de Doña Domitila', menu: ['papa_verde', 'papa_amarilla', 'papa_roja', 'papa_morada', 'papa_rellena'], pos: [-83.5, -835], yaw: -3.142, hours: [11, 21.5], vendor: { model: 'f_adult_07', sex: 'f', age: 'adult', seed: 9326, palette: { upper: 'fuchsia', lower: 'charcoal', build: .6, scale: .94 } }, lines: DOMITILA, guests: three('m_adult_10', 'f_adult_03', 'm_adult_05', 9461, ['navy', 'mint', 'olive']) },
];

/** the envy of whoever walks past */
export const ENVY: Record<Exclude<Kind, 'anticucho' | 'ceviche'>, L[]> = {
  emoliente: [T('Esto me quita la tos y las ganas de trabajar.', 'This cures my cough and my will to work.'), T('Échele más limón, doñita, que hoy corrí.', 'More lime, ma’am, I ran today.')],
  sanguche: [T('No me hables. Estoy en mitad de la butifarra.', 'Don’t talk to me. I’m halfway through the butifarra.'), T('El camote es lo que lo hace elegante.', 'The sweet potato is what makes it elegant.')],
  wok: [T('Mira cómo se moja el arroz. Eso es arte.', 'Look at the rice soaking it up. That’s art.'), T('La papa todavía cruje. Me voy a poner a llorar.', 'The chips still crunch. I’m going to cry.')],
  veneno: [T('Le dicen veneno porque uno vuelve por más.', 'They call it poison because you come back for more.'), T('Prometí dormir temprano. Le prometí a la salchipapa equivocada.', 'I promised an early night. I promised the wrong salchipapa.')],
  helado: [T('Se me congeló hasta la deuda.', 'Even my debts froze.'), T('Lúcuma. No le explico nada, pruebe.', 'Lúcuma. I won’t explain, just try it.')],
  pan: [T('Compré cuatro. Me quedan dos. Vivo al frente.', 'I bought four. I have two left. I live across the street.'), T('Ese ruido de corneta me crió.', 'That horn raised me.')],
  pescado: [T('Vine a comer y me quedé por el show.', 'I came to eat and stayed for the show.'), T('Llevo media hora. No ha frito nada. Es fascinante.', 'I’ve been here half an hour. Nothing fried. It’s fascinating.')],
  papa: [T('Pedí la morada. No sé qué es. Quiero otra.', 'I ordered the purple one. I don’t know what it is. I want another.'), T('Tengo las cuatro cremas en la corbata y no me arrepiento.', 'I have all four sauces on my tie and no regrets.')],
};
