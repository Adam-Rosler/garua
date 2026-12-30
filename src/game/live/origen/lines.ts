/** Performance cues feed both the game and the offline ES-PE voice bake.
 * Keys are permanent: save flags and sound records never use localized text. */
import { blocks, lines } from '../../dialog';
type Beat = [speaker:string, mood:string, es:string, en:string];
const script={
  ruta:[
    ["maca_pepa","teasing","¿Todavía te mareas en el asiento de la derecha?","Still get carsick riding shotgun?"],
    ["maca","dry","Solamente cuando manejas tú, Pepa.","Only when you drive, Pepa."],
    ["maca_pepa","serious","Te he traído la hoja que faltaba.","I brought you the missing page."],
    ["maca","cold","La veintiséis. Puta madre.","Twenty-six. Holy shit."],
  ],
  elegida:[
    ["maca","low","Tres años ensayando lo que te iba a decir. Y ahora, nada.","I rehearsed this for three years. Now I’ve got nothing."],
  ],
  tramo:[
    ["maca_pepa","careful","Han cerrado un tramo abajo. El mismo largo, las mismas curvas. ¿Te animas?","They closed a stretch down there. Same length, same bends. You up for it?"],
    ["maca","firm","Esta vez tú me cantas la ruta.","You call the corners this time."],
  ],
  vuelta:[
    ["maca_pepa","focused","Cien, derecha larga. Al fondo abre. ¡Dale nomás!","Hundred, long right. Opens at the end. Go on!"],
  ],
  contracurva:[
    ["maca_pepa","urgent","¡Ojo, Maca! Se cierra, se cierra. ¡Ahora!","Heads up, Maca! Tightens, tightens. Now!"],
  ],
  recta:[
    ["maca_pepa","excited","¡Eso, carajo! ¡Ya está, ya está!","Hell yeah! That’s it, that’s it!"],
  ],
  freno:[
    ["maca","firm","Ahí. Justo acá se acabaron mis notas.","Here. This is where my notes ran out."],
    ["maca_pepa","quiet","La arranqué yo.","I tore it out."],
    ["maca","cold","Te rompiste la pierna. ¿Por qué harías esa huevada?","You broke your leg. Why the hell would you do that?"],
    ["maca_pepa","sad","Detrás estaba la placa del camión que vimos. El de la coca.","I’d written the plate of that truck on the back. The one with the coke."],
    ["maca_pepa","low","José me dijo que si largábamos con esa hoja, mi viejo no volvía.","José said if we took that page past the start, Dad wasn’t coming home."],
    ["maca","soft","Pepa, lo que yo no entendía era por qué dejaste de llamarme.","Pepa, what I couldn’t figure out was why you stopped calling."],
  ],
  placa:[
    ["maca","calm","Foto a la placa. Tu nombre se queda acá, conmigo.","Picture of the plate. Your name stays here with me."],
    ["maca_pepa","moved","No he vuelto a correr. Pero guardé tu casco, ¿ah?","I never raced again. I kept your helmet, though."],
  ],
  juntas:[
    ["maca","firm","Vamos a declarar juntas. Y tu papá viene con nosotras.","We’ll give a statement together. Your dad’s coming with us."],
    ["maca_pepa","soft","Ya, pero yo manejo de vuelta.","Okay, but I’m driving us back."],
    ["maca","smiling","Ni cagando.","Like hell you are."],
  ],
  turno:[
    ["maca_vincho","radio","Cuatro y cuarenta. Móviles en frecuencia, ¿apareció la llavecita?","Four forty. Anybody on this channel find that little key?"],
    ["maca","dry","Todos los viernes con la misma vaina, Vincho. La tengo hace dos años.","Same damn question every Friday, Vincho. I’ve had it two years."],
    ["maca_vincho","nervous","Apaga la radio. Te estoy viendo.","Kill the radio. I can see you."],
  ],
  vieja:[
    ["maca","quiet","Esa noche bajó sin dar un portazo. Ahí supe que algo le pasaba.","That night he got out without slamming the door. I knew something was up."],
  ],
  puerta:[
    ["maca_vincho","friendly","¿Cuánto hasta donde acaba el ruido?","How much to where the noise stops?"],
    ["maca","teasing","A ti, treinta lucas. Y no me vengas con que son cinco cuadras.","Thirty soles for you. Don’t tell me it’s only five blocks."],
    ["maca_vincho","dry","Veinte y te invito un caldo.","Twenty and I’ll buy you soup."],
    ["maca","smiling","Veinticinco. Tu cinturón, porfa.","Twenty-five. Seat belt, please."],
  ],
  radio:[
    ["maca_vincho","low","El pasajero de la llave era mi hermano. Le cuadraba la caja a José.","The fare with the key was my brother. He did José’s books."],
    ["maca","careful","¿Y recién me lo dices?","And you’re telling me now?"],
    ["maca_vincho","quiet","Recién me animo, pe.","I only just worked up the nerve."],
  ],
  aire:[
    ["maca_vincho","worried","Me dijo que, si faltaba un viernes, preguntara al aire por la llave.","He said if he missed a Friday, I should ask about the key on air."],
    ["maca_vincho","sad","No ha vuelto a subir al carro.","He hasn’t got back in the car since."],
    ["maca","warm","Lo siento, Vincho.","I’m sorry, Vincho."],
  ],
  cinta:[
    ["maca","focused","Entra. Hay una cinta en la guantera.","It fits. There’s a tape in the glove box."],
    ["maca_vincho","scared","Asu. Esa es la voz de José.","Damn. That’s José’s voice."],
    ["jose","radio","La deuda de cada chofer pasa a su familia. Que firmen hoy.","Each driver’s debt passes to their family. Have them sign today."],
  ],
  emite:[
    ["maca","firm","Haz que lo escuchen todos los taxis de Lima.","Put it on every cab radio in Lima."],
    ["maca_vincho","moved","Atención, centrales. Un momentito de silencio, por favor.","All dispatchers, one moment of silence, please."],
  ],
  guarda:[
    ["maca","careful","Te dejo el original. Una copia para Tello.","Keep the original. A copy for Tello."],
    ["maca_vincho","warm","Ya, flaquita. Oye, tu caldo. No me he olvidado.","You got it. Hey, I still owe you that soup."],
  ],
  azotea:[
    ["maca_ceci","teasing","¿Te acuerdas qué me pedías cuando se apagaban las oficinas?","Remember what you’d ask for when all the office lights went out?"],
    ["maca","smiling","Que me subas para ver cómo prendían la ciudad.","For a ride up to watch them switch on the city."],
    ["maca_ceci","warm","Ya, sube. Te he dejado la llave buena.","Go on up. I left you the right key."],
  ],
  eco:[
    ["maca","quiet","La del cordón azul. Se me quedó la marca en la mano de tanto apretarla.","The one on the blue cord. I held it so tight it left a mark."],
  ],
  piso:[
    ["maca_ceci","soft","Mira, por allá se ve tu primera chamba.","Look, you can see your first job from here."],
    ["maca","dry","Se ve el sitio. La sanguchería ya fue, ma.","You can see where it was. The sandwich shop’s gone, Ma."],
    ["maca_ceci","calm","Mientras tú mirabas abajo, yo escuchaba por esa puerta.","While you looked down, I listened through that door."],
  ],
  cuarto:[
    ["maca_ceci","focused","Al frente hay un cuartito que no figura en los planos.","There’s a little room across the way that isn’t on the plans."],
    ["maca","firm","El último piso. Lo más sucio siempre estaba arriba.","Top floor. The biggest mess was always upstairs."],
  ],
  caja:[
    ["maca","surprised","¿Guardaste todas tus boletas?","You kept all your pay slips?"],
    ["maca_ceci","dry","Ni que fuera millonaria para botarlas. Fíjate quién pagaba la limpieza.","Can’t afford to throw them out. Look who was paying the cleaners."],
    ["maca","low","¿José?","José?"],
    ["maca_ceci","angry","En la misma planilla que nosotras estaba el pata que nos cobraba cupo.","The guy shaking us down was on the same payroll we were."],
  ],
  nombres:[
    ["maca_ceci","serious","Hay doce firmas. Yo te puedo dar la mía, las otras once no son mías.","Twelve signatures. I can give you mine. The other eleven aren’t mine to give."],
  ],
  borra:[
    ["maca","soft","Tapa las otras. Con la tuya y la de él, basta.","Cover the others. Yours and his will do."],
    ["maca_ceci","proud","Esa es mi hija.","That’s my girl."],
  ],
  llama:[
    ["maca","warm","Entonces vamos a llamar a las once. Una por una.","Then we’ll call all eleven. One at a time."],
    ["maca_ceci","teasing","A la Nelly al final, que esa es bien habladora.","Call Nelly last. That woman can talk."],
  ],
  puente:[
    ["maca","low","Siempre la misma hora. Las cuatro y cuarenta.","Always the same time. Four forty."],
  ],
  completo:[
    ["maca","focused","Una placa, una cinta y la planilla de mi vieja. Ya sé por qué nadie quería que juntara todo.","A plate, a tape and my mother’s pay slips. Now I know why they kept them apart."],
    ["maca","firm","Le toca a José.","José’s turn."],
  ],
} satisfies Record<string,Beat[]>;
export type Cue=keyof typeof script;
export const line=(cue:Cue)=>'origen_maca_'+cue;
export function learn() {
  for(const [cue,rows] of Object.entries(script)){
    const key=line(cue as Cue);
    blocks[key]=rows.map(([who,mood,es,en],i)=>{
      const id=key+'_'+i;
      lines.set(id,{id,who,mood,es,en});
      return id;
    });
  }
}
