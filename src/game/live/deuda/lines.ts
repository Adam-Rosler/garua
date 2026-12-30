// The spoken text of «La deuda». Blocks are registered next to the screenplay at load time. A block name
// that ends in _maca or _teo is that lead's own version (see `ref` in kit.ts).
import { blocks, lines } from '../../dialog';
import { CALLE_TEXT } from './calleRules';

type Row = readonly [who: string, mood: string, es: string, en: string];
const TEXT: Record<string, readonly Row[]> = {
  // ---------------------------------------------------------------- 1 · La quincena
  cupo_hola_maca: [
    ['pocha', 'warm', 'Dos palitos con su choclo, hija. El tercero va de yapa: tienes cara de turno doble.', 'Two skewers with corn, love. The third is on the house: you look like you’re on a double shift.'],
    ['maca', 'dry', 'Triple, tía. El taxi ya me habla. Y me habla mal.', 'Triple, auntie. The cab talks to me now. And it’s rude.'],
  ],
  cupo_hola_teo: [
    ['pocha', 'teasing', 'Teíto. Me debes once soles desde Año Nuevo. Del Año Nuevo pasado.', 'Teíto. You’ve owed me eleven soles since New Year’s. Last New Year’s.'],
    ['teo', 'charming', 'Por eso vengo, tía. A redondear. Póngame dos y le debo veinte.', 'That’s why I’m here, auntie. To round it up. Give me two and I’ll owe you twenty.'],
  ],
  cupo_cobro: [
    ['quincena', 'silky', 'Qué rico huele, tía. Huele a quincena.', 'Smells lovely, auntie. Smells like payday.'],
    ['pocha', 'nervous', 'Ya le di el viernes, joven. Trescientos. Contaditos.', 'I paid you on Friday, young man. Three hundred. Counted out.'],
    ['quincena', 'cold', 'El viernes fue el viernes. El cupo subió: quinientos. La inflación, pe, tía. Vea las noticias.', 'Friday was Friday. Protection’s gone up: five hundred. Inflation, auntie. Watch the news.'],
    ['pocha', 'outraged', '¿Quinientos? ¡Carajo, yo vendo corazones, no dólares!', 'Five hundred? Goddamn it, I sell beef hearts, not dollars!'],
    ['fideo', 'uneasy', 'Colabore nomás, señora. No vaya a ser que se le prenda el carrito.', 'Just pay up, ma’am. Be a shame if your little cart caught fire.'],
    ['quincena', 'annoyed', 'Fideo. Las amenazas las hago yo. Tú carga la bolsa.', 'Fideo. I make the threats. You carry the bag.'],
    ['quincena', 'suspicious', '¿Y tú qué miras, causa? ¿También debes?', 'And what are you looking at, pal? Do you owe us too?'],
  ],
  cupo_puno_maca: [
    ['maca', 'firm', 'Te lo digo bonito y una sola vez: deja a la tía en paz y llévate a tu tallarín.', 'I’ll say it nicely, and I’ll say it once: leave her alone and take your noodle home.'],
    ['quincena', 'amused', 'Uy, chucha. Salió brava la clientela. Ladrillo, dale su recibo.', 'Well, shit. Feisty customers tonight. Ladrillo, write her a receipt.'],
  ],
  cupo_puno_teo: [
    ['teo', 'wry', 'Hermano, yo soy pacifista. Pero no he comido, y me están enfriando el anticucho.', 'Brother, I’m a pacifist. But I haven’t eaten, and you’re letting my skewer go cold.'],
    ['quincena', 'amused', 'Uy, chucha. Un pacifista con hambre. Ladrillo, dale su recibo.', 'Well, shit. A hungry pacifist. Ladrillo, write him a receipt.'],
  ],
  cupo_ladrillo: [['ladrillo', 'gruff', 'Ajá.', 'Uh-huh.']],
  cupo_puno_fin: [
    ['ladrillo', 'pained', 'Ya fue, ya fue. A mí ni me pagan las horas extras.', 'All right, all right. They don’t even pay me overtime.'],
    ['quincena', 'bitter', 'Te apunté, huevón. Con lapicero. ¿Sabes lo que cuesta borrar un lapicero?', 'I wrote you down, asshole. In pen. You know what it costs to erase pen?'],
  ],
  cupo_plata_maca: [
    ['maca', 'weary', 'Toma. Doscientos. Y límpiate la boca cuando le hables a la señora.', 'Here. Two hundred. And watch your mouth when you talk to her.'],
    ['pocha', 'touched', 'Hija, no. Esa plata es tu gasolina.', 'No, love. That’s your petrol money.'],
    ['quincena', 'silky', '¿Ve, tía? La juventud sí entiende de economía. ¿Nombre? Es para la lista.', 'See, auntie? Young people understand the economy. Name? It’s for the list.'],
    ['maca', 'dry', 'Ponle «la concha de tu hermana». Sin faltas de ortografía.', 'Put “go fuck your sister”. Mind the spelling.'],
  ],
  cupo_plata_teo: [
    ['teo', 'resigned', 'Doscientos. Era mi alquiler, pero total, el techo gotea.', 'Two hundred. That was my rent, but hey, the roof leaks anyway.'],
    ['pocha', 'touched', 'Teíto, tú no tienes ni para el choclo.', 'Teíto, you can’t even afford the corn.'],
    ['quincena', 'silky', '¿Ve, tía? La juventud sí entiende de economía. ¿Nombre? Es para la lista.', 'See, auntie? Young people understand the economy. Name? It’s for the list.'],
    ['teo', 'wry', 'Capitán Desempleo. Con mayúscula.', 'Captain Unemployment. Capital C.'],
  ],
  cupo_labia_maca: [
    ['maca', 'sly', 'Sonrían, muchachos. Mi taxi graba con audio y todo. ¿Ven la lucecita?', 'Smile, boys. My cab records everything, sound included. See the little light?'],
    ['quincena', 'worried', 'Fideo... ¿hay lucecita?', 'Fideo... is there a little light?'],
    ['fideo', 'scared', 'Parpadea, jefe.', 'It’s blinking, boss.'],
    ['quincena', 'panicked', '¡La lata, cojudo! ¡Agarra la lata y corre!', 'The tin, dumbass! Grab the tin and run!'],
  ],
  cupo_labia_teo: [
    ['teo', 'charming', 'Hermano, yo ya le debo al Chato Medina. Haz tu cola, que se atiende por orden de llegada.', 'Brother, I already owe Chato Medina. Get in line, it’s first come, first served.'],
    ['quincena', 'sly', '¿Tú eres el de la cometa? Chato me vendió tu deuda ayer. En oferta.', 'You’re the kite guy? Chato sold me your debt yesterday. On special offer.'],
    ['teo', 'hurt', '¿En oferta? ¿Cuánto? No, no me digas. Tía, ¡su lata! ¡Se llevan su lata!', 'On offer? How much? No, don’t tell me. Auntie, your tin! They’re taking your tin!'],
    ['quincena', 'panicked', '¡Corre, Fideo, carajo!', 'Run, Fideo, goddamn it!'],
  ],
  cupo_corre: [
    ['fideo', 'breathless', '¡Ya, pe! ¡Son cuarenta soles! ¡Ni alcanza!', 'Come on! It’s forty soles! It’s not even enough!'],
    ['fideo', 'desperate', '¡No corras tan rápido, conchasumare!', 'Stop running so fast, for fuck’s sake!'],
  ],
  cupo_fideo_maca: [
    ['fideo', 'breathless', '¡Ya, ya! ¡Me rindo! ¡Puta madre, qué físico!', 'Okay, okay! I give up! Holy shit, you’re fit!'],
    ['maca', 'breathless', 'Fui copiloto de rally... no me hables... dame la lata.', 'I was a rally co-driver... don’t talk to me... give me the tin.'],
    ['fideo', 'ashamed', 'Tome. Y el cuaderno, llévese el cuaderno también. Yo solo cargo la bolsa. A mi vieja le digo que trabajo en un banco.', 'Here. And the notebook, take that too. I just carry the bag. I tell my mum I work at a bank.'],
  ],
  cupo_fideo_teo: [
    ['fideo', 'breathless', '¡Ya, ya! ¡Me rindo! ¡Puta madre, qué físico!', 'Okay, okay! I give up! Holy shit, you’re fit!'],
    ['teo', 'breathless', 'No es físico... es práctica... siempre me persiguen a mí.', 'It’s not fitness... it’s practice... usually I’m the one being chased.'],
    ['fideo', 'ashamed', 'Tome. Y el cuaderno, llévese el cuaderno también. Yo solo cargo la bolsa. A mi vieja le digo que trabajo en un banco.', 'Here. And the notebook, take that too. I just carry the bag. I tell my mum I work at a bank.'],
  ],
  cupo_sigue: [
    ['quincena', 'amused', 'Doscientos fresquitos. Fideo, apunta. No, así no, pe, que se entienda.', 'Two hundred, fresh as you like. Fideo, write it down. No, not like that, so people can read it.'],
    ['fideo', 'uneasy', 'Jefe, ¿y si un día la gente se junta?', 'Boss, what if one day people get together?'],
    ['quincena', 'cold', 'La gente no se junta, Fideo. La gente hace cola.', 'People don’t get together, Fideo. People queue.'],
  ],
  cupo_cuaderno_maca: [
    ['maca', 'reading', '«Señora del jugo, doscientos. Zapatero, ciento cincuenta. Pocha, quinientos». Media costa pagando cupo.', '“Juice lady, two hundred. Cobbler, one fifty. Pocha, five hundred.” Half the coast is paying these people.'],
    ['maca', 'alert', '«Maca, la del taxi. Pasado al Notario». Y abajo, una firma: José. Así nomás.', '“Maca, taxi girl. Passed on to the Notary.” And at the bottom, a signature: José. Just that.'],
  ],
  cupo_cuaderno_teo: [
    ['teo', 'reading', '«Señora del jugo, doscientos. Zapatero, ciento cincuenta. Pocha, quinientos». Media costa pagando cupo.', '“Juice lady, two hundred. Cobbler, one fifty. Pocha, five hundred.” Half the coast is paying these people.'],
    ['teo', 'nervous', '«Teo, el de la cometa. Pasado al Notario». Y firma un tal José. Tía, dígame que hay muchos Josés.', '“Teo, kite guy. Passed on to the Notary.” Signed by some José. Auntie, tell me there are lots of Josés.'],
  ],
  cupo_notario: [
    ['pocha', 'grave', 'Cierra ese cuaderno. José no usa apellido porque nadie se atreve a preguntárselo. Los de Farallón le piden permiso a él.', 'Close that notebook. José has no surname because nobody dares ask him for one. The Farallón people ask him for permission.'],
    ['pocha', 'grave', 'Quincena cobra. El Notario finiquita. Y José come rico y no se mancha.', 'Quincena collects. The Notary settles. And José dines well and never gets a stain on him.'],
    ['pocha', 'whispering', 'Atiende en la playa, a las once, con mesa y lámpara. Con sello, con sobre, como si fuera decente.', 'He sees people on the beach, at eleven, with a desk and a lamp. Stamp, envelope, as if it were respectable.'],
  ],
  cupo_cierre_maca: [['maca', 'dry', 'Once de la noche. Qué horario de mierda para un trámite.', 'Eleven at night. What a shitty time for paperwork.']],
  cupo_cierre_teo: [['teo', 'uneasy', 'Un trámite. Yo todavía debo el del divorcio de mi primo.', 'Paperwork. I still haven’t finished my cousin’s divorce.']],
  // ---------------------------------------------------------------- 2 · El Notario
  trato_hola_maca: [
    ['notario', 'polite', 'Llega tarde, señorita Huamán. El trámite era a las once.', 'You’re late, Miss Huamán. Your appointment was for eleven.'],
    ['maca', 'dry', 'Había tráfico.', 'There was traffic.'],
    ['notario', 'deadpan', 'En una playa.', 'On a beach.'],
    ['maca', 'deadpan', 'Es Lima.', 'It’s Lima.'],
  ],
  trato_hola_teo: [
    ['notario', 'polite', 'Llega tarde, señor Zárate. El trámite era a las once.', 'You’re late, Mr Zárate. Your appointment was for eleven.'],
    ['teo', 'nervous', 'Es que primero vine y me fui. Dos veces.', 'I came earlier and left. Twice.'],
    ['notario', 'deadpan', 'Tres. Lo vimos.', 'Three times. We saw you.'],
    ['teo', 'embarrassed', 'La tercera fue para amarrarme el zapato.', 'The third was to tie my shoe.'],
  ],
  trato_sobres: [
    ['notario', 'calm', 'Yo no grito, no amenazo, no quemo carritos. Eso es de gente sin agenda.', 'I don’t shout, I don’t threaten, I don’t burn carts. That’s for people without a diary.'],
    ['notario', 'cold', 'Dos sobres. En este hay un nombre: el suyo. Lo pidió el señor Quincena, mil soles. Lo aprobó don José.', 'Two envelopes. This one has a name in it: yours. Mr Quincena ordered it, a thousand soles. Don José approved it.'],
  ],
  trato_mil_maca: [
    ['maca', 'outraged', '¿Mil? ¿Mil soles valgo? ¡Más me costó el embrague, huevón!', 'A thousand? I’m worth a thousand soles? My clutch cost more than that, asshole!'],
  ],
  trato_mil_teo: [
    ['teo', 'hurt', '¿Mil soles? Puta madre. Hasta para matarme me hacen descuento.', 'A thousand soles? Fuck me. Even dead I’m on discount.'],
  ],
  trato_vacio: [['notario', 'silky', 'El otro sobre está vacío. Ese lo llena usted.', 'The other envelope is empty. That one, you fill in.']],
  trato_quien: [
    ['notario', 'polite', 'La señorita Nieves. Yo solo pongo el sello.', 'Miss Nieves does the work. I only provide the stamp.'],
    ['nieves', 'deadpan', 'Buenas noches.', 'Good evening.'],
    ['notario', 'knowing', 'Doce años conmigo. Nunca una tardanza. Por preguntar con educación, le rebajo cien.', 'Twelve years with me. Never once late. You asked politely, so I’ll take a hundred off.'],
  ],
  trato_plata: [
    ['notario', 'suspicious', 'A ver ese cuaderno.', 'Let me see that notebook.'],
    ['notario', 'annoyed', 'Señora del jugo. Zapatero. Mil soles en monedas de a sol. Me pagó con la plata de las tías.', 'Juice lady. Cobbler. A thousand soles in one-sol coins. He paid me with the old ladies’ money.'],
    ['nieves', 'dry', 'Olía a anticucho.', 'It smelled of barbecue.'],
    ['notario', 'dignified', 'Uno tiene un nombre que cuidar. Para usted, tarifa de vecina: doscientos menos.', 'One has a reputation to protect. For you, the neighbour’s rate: two hundred less.'],
  ],
  trato_fama_puno: [
    ['notario', 'knowing', 'Dicen que sentó a Ladrillo de una. Ciento cincuenta menos, por mano de obra adelantada.', 'Word is you put Ladrillo on his backside. A hundred and fifty off, for labour already performed.'],
  ],
  trato_fama_plata: [
    ['notario', 'knowing', 'Usted le pagó el cupo a una señora que ni es su tía. La gente que paga lo ajeno paga lo suyo. Ciento cincuenta menos.', 'You paid protection for a woman who isn’t even your aunt. People who pay for others pay their own. A hundred and fifty off.'],
  ],
  trato_fama_labia: [
    ['notario', 'knowing', 'Los hizo correr con pura boca. Eso ya casi no se ve. Ciento cincuenta menos, por el arte.', 'You sent them running with nothing but talk. You hardly see that any more. A hundred and fifty off, for the craft.'],
  ],
  trato_precio: [['notario', 'serious', 'Entonces. Dígame qué ponemos en el sobre.', 'So. Tell me what goes in the envelope.']],
  trato_firma_maca: [
    ['maca', 'grave', 'Quincena. Ponga Quincena.', 'Quincena. Write Quincena.'],
    ['nieves', 'precise', '¿Para cuándo?', 'For when?'],
    ['maca', 'shaken', 'Yo solo quiero que la tía trabaje tranquila.', 'I just want her to be able to work in peace.'],
    ['nieves', 'deadpan', 'Eso no es una fecha.', 'That isn’t a date.'],
  ],
  trato_firma_teo: [
    ['teo', 'grave', 'Quincena. No sé ni cómo se llama. Ponga Quincena.', 'Quincena. I don’t even know his real name. Write Quincena.'],
    ['nieves', 'precise', '¿Para cuándo?', 'For when?'],
    ['teo', 'shaken', '¿Se puede... para nunca? ¿Pero que él sepa?', 'Could it be... never? But with him knowing about it?'],
    ['nieves', 'deadpan', 'Eso no es una fecha.', 'That isn’t a date.'],
  ],
  trato_permiso: [
    ['notario', 'cold', 'Quincena es gente de don José. Así que tuve que consultarle. Contestó en un minuto: «Uno nuevo sale más barato».', 'Quincena is one of don José’s people. So I had to consult him. He answered within a minute: “A new one is cheaper.”'],
  ],
  trato_firmado: [
    ['notario', 'solemn', 'Al amanecer, acá mismo, en la orilla. Puede venir a ver. Casi nadie viene.', 'At dawn, right here, by the water. You may come and watch. Hardly anyone does.'],
  ],
  trato_compra_maca: [
    ['maca', 'firm', 'El mío. Compro el mío. No voy a pagar por matar a nadie, y menos a ese payaso.', 'Mine. I’m buying mine back. I’m not paying to kill anybody, least of all that clown.'],
    ['notario', 'dignified', 'Papel quemado, deuda muerta. La de él con usted sigue viva, señorita.', 'Paper burnt, debt dead. The one between you and him is still very much alive, miss.'],
  ],
  trato_compra_teo: [
    ['teo', 'firm', 'El mío. Es la primera deuda que pago en mi vida. Déjeme disfrutarlo.', 'Mine. It’s the first debt I’ve ever paid. Let me enjoy it.'],
    ['notario', 'dignified', 'Papel quemado, deuda muerta. La de él con usted sigue viva, señor.', 'Paper burnt, debt dead. The one between you and him is still very much alive, sir.'],
  ],
  trato_soplo: [
    ['maca', 'sly', '¿Le cuento algo gracioso? Todo taxi tiene su copiloto. La mía está al teléfono. La capitana Tello escucha todito.', 'Want to hear something funny? Every cab has a co-driver. Mine’s on the phone. Captain Tello is hearing every word.'],
    ['notario', 'cold', 'Señorita Nieves. Apague la luz, por favor.', 'Miss Nieves. The light, if you’d be so kind.'],
    ['maca', 'alert', 'Ay, mierda.', 'Oh, shit.'],
  ],
  trato_vuelo: [
    ['teo', 'charming', 'Tengo algo que no está en su tarifario. Un vuelo. Al amanecer, sobre todo esto. Sin preguntas.', 'I’ve got something that isn’t on your price list. A flight. At dawn, over all of this. No questions asked.'],
    ['notario', 'annoyed', 'Joven, esto es una oficina seria.', 'Young man, this is a serious office.'],
    ['nieves', 'soft', 'Nunca he volado.', 'I’ve never flown.'],
    ['notario', 'amazed', '...Señorita Nieves.', '...Miss Nieves.'],
    ['nieves', 'firm', 'Doce años, don Eusebio. Ni una tardanza.', 'Twelve years, don Eusebio. Never once late.'],
    ['notario', 'resigned', 'Queme el papel, entonces. Carajo. Nadie respeta ya el sello.', 'Burn the paper, then. Goddamn it. Nobody respects the stamp any more.'],
  ],
  trato_nada_maca: [
    ['maca', 'firm', 'No lleno nada. Y mi nombre se escribe con respeto, viejo.', 'I’m not filling in a thing. And you’ll write my name with respect, old man.'],
    ['notario', 'cold', 'Entonces tiene usted cien metros de playa. Señorita Nieves: la luz.', 'Then you have a hundred metres of beach. Miss Nieves: the light.'],
  ],
  trato_nada_teo: [
    ['teo', 'nervous', 'No lleno nada. Yo ya me iba. Cuarta vez.', 'I’m not filling in a thing. I was just leaving. Fourth time.'],
    ['notario', 'cold', 'Entonces tiene usted cien metros de playa. Señorita Nieves: la luz.', 'Then you have a hundred metres of beach. Miss Nieves: the light.'],
  ],
  trato_corre_maca: [['maca', 'breathless', '¿Capitana? ¡Capitana, conteste, que esto no es una encuesta!', 'Captain? Captain, pick up, this isn’t a survey!']],
  trato_corre_teo: [['teo', 'breathless', 'Corre, Teo. Corre como cobrador detrás de ti. Ah, no, así es.', 'Run, Teo. Run like there’s a debt collector behind you. Oh wait, there is.']],
  trato_salvo: [
    ['tello', 'phone', 'Lo escuché todo. Mañana, al amanecer, Quincena cobra en la playa. Hágalo hablar y yo hago lo mío.', 'I heard it all. Tomorrow at dawn Quincena collects on the beach. Keep him talking and I’ll do my part.'],
  ],
  trato_salvo_maca: [['maca', 'breathless', 'Hablar. Claro. Con lo tranquila que estoy.', 'Talk. Sure. Calm as I am.']],
  trato_salvo_teo: [['teo', 'breathless', 'Hablar es lo único que hago gratis, capitana.', 'Talking’s the only thing I do for free, Captain.']],
  trato_aviso: [
    ['fideo', 'whispering', '¡Oiga! ¡Oiga! Yo no he venido, ¿ya? Quincena sabe que estuvo acá. Mañana espera en la playa. A usted y a su valor.', 'Hey! Hey! I was never here, okay? Quincena knows you came. He’ll be waiting on the beach tomorrow. For you and your nerve.'],
  ],
  trato_revancha: [
    ['ladrillo', 'gruff', 'Me hiciste quedar mal con mi suegra.', 'You made me look bad in front of my mother-in-law.'],
    ['ladrillo', 'solemn', 'No es por plata. Es por autoestima.', 'It’s not about money. It’s about self-esteem.'],
  ],
  trato_revancha_fin: [['ladrillo', 'pained', 'Ya. Ajá. Me dedico a otra cosa.', 'Right. Uh-huh. I’m changing careers.']],
  // ---------------------------------------------------------------- 3 · Fin de mes
  fin_mama: [
    ['quincena', 'tender', 'Sí, mamá. Ya desayuné, mamá. No, mamá, en la oficina.', 'Yes, Mum. I’ve had breakfast, Mum. No, Mum, at the office.'],
    ['quincena', 'soft', 'El domingo voy. Compro el pollo yo. Ya, ya. Yo también, viejita.', 'I’ll come on Sunday. I’ll bring the chicken. Okay, okay. Me too, Mum.'],
  ],
  fin_duda_maca: [['maca', 'shaken', 'Tiene mamá. El concha su madre tiene mamá.', 'He’s got a mother. The motherfucker has a mother.']],
  fin_duda_teo: [['teo', 'shaken', 'No, no, no. No me hagas esto. Los malos no compran pollo.', 'No, no, no. Don’t do this to me. Bad guys don’t bring chicken.']],
  fin_pasa: [
    ['nieves', 'polite', 'Buenos días. No mire, si no quiere.', 'Good morning. You needn’t look, if you’d rather not.'],
  ],
  fin_alo: [['madre', 'worried', '¿Aló? ¿Hijo? ... ¿Ronaldo?', 'Hello? Son? ... Ronaldo?']],
  fin_recado: [
    ['nieves', 'deadpan', 'Un recado de don José. El lunes viene otro cobrador. La señora sigue en quinientos.', 'A message from don José. There’ll be a new collector on Monday. The lady still pays five hundred.'],
  ],
  fin_dejo_maca: [['maca', 'broken', 'No cambió nada. Pagué por un muerto y no cambió nada.', 'It changed nothing. I paid for a dead man and it changed nothing.']],
  fin_dejo_teo: [['teo', 'broken', 'La primera cosa que pago al contado en mi vida. Y no sirvió para nada.', 'The first thing I ever paid for in cash. And it was for nothing.']],
  fin_corre_maca: [['maca', 'shouting', '¡Quincena! ¡Corre, imbécil! ¡Corre!', 'Quincena! Run, you idiot! Run!']],
  fin_corre_teo: [['teo', 'shouting', '¡Oye! ¡El del pollo! ¡Corre, huevón, corre!', 'Hey! Chicken guy! Run, man, run!']],
  fin_tarde_nieves: [
    ['nieves', 'calm', 'Ese sobre está pagado.', 'That envelope has been paid for.'],
  ],
  fin_tarde_maca: [
    ['maca', 'firm', 'Lo pagué yo. Y yo digo que se rompe.', 'I paid for it. And I say it gets torn up.'],
    ['nieves', 'precise', 'No hay devolución.', 'There are no refunds.'],
    ['maca', 'weary', 'No quiero devolución. Quiero dormir.', 'I don’t want a refund. I want to sleep.'],
    ['nieves', 'soft', 'Hm. En doce años, es la primera que viene.', 'Hm. In twelve years, you’re the first one who came.'],
  ],
  fin_tarde_teo: [
    ['teo', 'firm', 'Lo pagué yo. Es lo único que he pagado, y quiero romperlo.', 'I paid for it. It’s the only thing I’ve ever paid for, and I want to tear it up.'],
    ['nieves', 'precise', 'No hay devolución.', 'There are no refunds.'],
    ['teo', 'weary', 'Señorita, míreme. ¿Usted cree que yo esperaba una devolución?', 'Miss, look at me. Do I look like a man who expected a refund?'],
    ['nieves', 'soft', 'Hm. En doce años, es el primero que viene.', 'Hm. In twelve years, you’re the first one who came.'],
  ],
  fin_quincena_llora: [
    ['quincena', 'shaken', '¿Tú... me compraste? ¿Y tú me salvaste? ¿Qué chucha te pasa?', 'You... bought me? And then you saved me? What the fuck is wrong with you?'],
    ['quincena', 'broken', 'José dio el visto bueno, ¿no? Nueve años cobrándole. Ni preguntó por qué.', 'José signed off on it, didn’t he? Nine years collecting for him. He didn’t even ask why.'],
    ['quincena', 'broken', 'Toma. Es lo de las tías. Yo me voy donde mi mamá, y no me busquen.', 'Here. It’s the old ladies’ money. I’m going to my mum’s, and don’t come looking.'],
  ],
  fin_cojudo: [
    ['quincena', 'furious', '¡Me hiciste quedar como un cojudo! ¡El Notario me devolvió mi plata! ¡En monedas!', 'You made me look like a dickhead! The Notary gave me my money back! In coins!'],
    ['fideo', 'doubtful', 'Técnicamente eran las monedas de las señoras, jefe.', 'Technically they were the ladies’ coins, boss.'],
    ['quincena', 'shouting', '¡Fideo, la puta madre! ¡Métete, pues!', 'Fideo, for fuck’s sake! Get in there!'],
  ],
  fin_fideo_no: [
    ['fideo', 'firm', 'No, jefe. Hoy no cargo nada.', 'No, boss. I’m not carrying anything today.'],
  ],
  fin_nieves_mira: [
    ['nieves', 'deadpan', 'Usted tiene un vuelo a las siete. No se me despeine.', 'You have a flight at seven. Don’t mess up your hair.'],
  ],
  fin_vencido: [
    ['quincena', 'pained', 'Ya. Ya perdí. Ahí está la bolsa. Seiscientos cuarenta. Cuéntalo, si quieres.', 'Okay. I lost. There’s the bag. Six hundred and forty. Count it if you like.'],
    ['quincena', 'scared', 'El cupo no lo subí yo. Lo subió José, porque se aburría. ¿Sabes qué me va a hacer por esa bolsa?', 'I didn’t raise the price. José did, because he was bored. Do you know what he’ll do to me over that bag?'],
  ],
  fin_devuelve: [
    ['pocha', 'touched', 'Está todo. Hasta el sencillo. ¿Tú sabes hace cuánto nadie me devuelve sencillo?', 'It’s all here. Even the change. Do you know how long it’s been since anyone gave me my change back?'],
    ['pocha', 'warm', 'Acá no pagas más. Pero el choclo sí, ah. El choclo está carísimo.', 'You never pay here again. Except the corn, mind. The corn is daylight robbery.'],
  ],
  fin_queda_maca: [['maca', 'ashamed', 'Es para el embrague. Se lo devuelvo cuando... Sí. Ya. Así empezó Quincena.', 'It’s for the clutch. I’ll pay it back when... Yeah. Right. That’s how Quincena started.']],
  fin_queda_teo: [['teo', 'ashamed', 'Es un préstamo. Todo es un préstamo. Ese es mi problema, ¿no?', 'It’s a loan. Everything’s a loan. That’s my problem, isn’t it?']],
  fin_charla: [
    ['quincena', 'suspicious', '¿Viniste sin nadie? Qué raro. ¿Qué quieres?', 'You came alone? That’s odd. What do you want?'],
  ],
  fin_charla_1: [['quincena', 'silky', 'Ah, negocios. ¿Y cuánto mueve la tía al día? Más o menos.', 'Ah, business. And how much does the old lady take in a day? Roughly.']],
  fin_charla_2: [['quincena', 'proud', 'Doce puestos, causa. De acá hasta el faro. Yo cobro, José firma. Él pone el precio, él pone los castigos.', 'Twelve stalls, pal. From here to the lighthouse. I collect, José signs. He sets the price, he sets the punishments.']],
  fin_charla_mal: [['quincena', 'suspicious', 'Preguntas mucho. ¿Por qué miras la pista?', 'You ask a lot. Why do you keep looking at the road?']],
  fin_charla_ya: [['quincena', 'panicked', '¿Eso es una circulina? ¡Me sapeaste, conchatumare!', 'Is that a police light? You ratted me out, motherfucker!']],
  fin_tello_maca: [
    ['tello', 'dry', 'Extorsión, amenazas y una libreta firmada. José. Seis años llevo buscando esa firma.', 'Extortion, threats and a signed ledger. José. Six years I’ve been looking for that signature.'],
    ['maca', 'weary', '¿Y el Notario?', 'And the Notary?'],
    ['tello', 'grave', 'En la playa no quedaba nadie. Una lámpara, todavía caliente. Váyase a dormir, Huamán.', 'There was nobody left on the beach. A lamp, still warm. Go and get some sleep, Huamán.'],
  ],
  fin_tello_teo: [
    ['tello', 'dry', 'Extorsión, amenazas y una libreta firmada. José. Seis años llevo buscando esa firma.', 'Extortion, threats and a signed ledger. José. Six years I’ve been looking for that signature.'],
    ['teo', 'hopeful', '¿Hay recompensa? Pregunto por la capitanía, no por mí.', 'Is there a reward? I’m asking on behalf of the force, not for me.'],
    ['tello', 'grave', 'La playa estaba vacía. Una lámpara, todavía caliente. Su recompensa es seguir respirando, Zárate.', 'The beach was empty. A lamp, still warm. Your reward is that you’re still breathing, Zárate.'],
  ],
  // ---------------------------------------------------------------- on the street
  ...CALLE_TEXT,
};
for (const [ref, rows] of Object.entries(TEXT)) {
  blocks['deuda_' + ref] = rows.map(([who, mood, es, en], i) => {
    const id = `deuda_${ref}_${i}`;
    lines.set(id, { id, who, mood, es, en });
    return id;
  });
}
export const refs = Object.keys(TEXT);
export const rows = TEXT;
