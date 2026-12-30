// The same four Callao road markers tell a second story. A call has to be
// resolved before the next leg is unlocked. Every choice stays local to the run.
export const channels=[16,7,23,11];
export type Act=0|1|2|3;
export type Option=0|1;
export type Language=(es:string,en:string)=>string;
export function reception(act:Act,dial:number) {
  const distance=Math.abs(channels[act]-dial);
  return { power:Math.max(.04,1/(1+distance*.37)),direction:Math.sign(channels[act]-dial),locked:distance===0 };
}
export class Case {
  aired=false;
  tape=false;
  completed=-1;
  get ending(){return (this.aired?0:2)+(this.tape?0:1);}
  get heat(){return this.completed===1?(this.aired?120:0):this.completed===2?(this.tape?90:0):0;}
  script(act:Act):number[]{
    return [[0,1,2],[3,4],[7,8],[11+this.ending,15]][act];
  }
  decide(act:Act,option:Option){
    if(act!==this.completed+1||option===1&&(act===0||act===3))return false;
    if(act===1)this.aired=option===0;
    if(act===2)this.tape=option===0;
    this.completed=act;
    return true;
  }
  response(act:Act){
    return act===1?(this.aired?5:6):act===2?(this.tape?9:10):undefined;
  }
  name(t:Language){
    return [
      t('Todo el puerto','The whole harbor'),t('La copia de papá','Dad’s copy'),
      t('La prueba del lonche','Lunch on the record'),t('Pan con pejerrey','Fish sandwich')
    ][this.ending];
  }
  report(t:Language){
    return [
      t('Inés emite el pedido de coima. Más de cien familias llaman a declarar. Al amanecer, Mila y su papá se reencuentran.',
        'Inés broadcasts the bribe. Over a hundred families call in to testify. By dawn Mila is back with her dad.'),
      t('La voz de su hija lleva al papá de Mila a la emisora con un segundo juego de recibos. El último tiene el sello de Carpio.',
        'Hearing his daughter on the air, Mila’s dad brings a second set of receipts to the studio. The last one bears Carpio’s stamp.'),
      t('Mila entrega los recibos y la grabación de Carpio. La fiscal abre el caso sin revelar el nombre del testigo.',
        'Mila hands over the receipts and the recording of Carpio. The prosecutor opens a case without naming the witness.'),
      t('Sin la voz de Carpio faltan pruebas. Mila se queda para testificar. Teo la espera afuera, con dos panes y un café.',
        'Without Carpio’s voice, they need more evidence. Mila stays to testify. Teo waits outside with two sandwiches and a coffee.')
    ][this.ending];
  }
  options(act:Act,t:Language){
    return [
      [[t('Ir por Mila','Pick up Mila'), t('Hasta Sáenz Peña','Drive to Sáenz Peña')]],
      [[t('Al aire','Go live'), t('El barrio oye todo. También Carpio.','Word gets out. Carpio hears too.')],
       [t('Solo a la fiscal','Prosecutor only'), t('Guarda la cinta. Viaja sin llamar la atención.','Keep the tape. Avoid attention.')]],
      [[t('Grabar a Carpio','Record Carpio'), t('Consigue otra prueba. Te van a seguir.','Get more evidence. Expect company.')],
       [t('Darle una luca','Hand over a sol'), t('Pasa sin que te persigan.','Slip through without a tail.')]],
      [[t('Cerrar la transmisión','End transmission'),t('Ver el desenlace','See how it ends')]]
    ][act];
  }
}
const storageId='garua.canal.v1';
export function results(add?:number){
  try {
    const raw=Number(localStorage.getItem(storageId));
    let found=Number.isInteger(raw)&&raw>=0&&raw<16?raw:0;
    if(add!==undefined&&add>=0&&add<4){found|=1<<add;localStorage.setItem(storageId,String(found));}
    return [1,2,4,8].filter(bit=>bit&found).length;
  } catch { return add===undefined?0:1; }
}

