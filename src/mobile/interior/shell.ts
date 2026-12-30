import { W, D, H, turn, type Design } from './mesh';

const brass = 0xcd995b;
const trim = 0x4c3525;

function windows(b: Design) {
  const oak = b.style.timber ? b.style.wood : 0x454d4c;
  for (const z of [-1.46, 2.29]) {
    b.print(1,-W+.061,1.89,z,2.94,2.04,turn,oak);
    b.wall(-W+.13,.813,z,.26,.09,3.18,0xcdbea1);
    b.wall(-W+.12,2.95,z,.23,.13,3.18,oak);
    b.wall(-W+.11,2.19,z,.058,.058,3,oak);
    for(const at of [-.51,.51]) b.wall(-W+.11,1.89,z+at,.064,2.04,.063,oak);
    if (b.style.timber) {
      b.wall(-W+.2,3.03,z,.04,.04,3.38,brass);
      for (const side of [-1,1]) {
        for(let i=0;i<6;i++) b.wall(-W+.18+.05*(i%2),1.78,z+side*(1.3+i*.054),.082,2.46,.066,
          i%2 ? 0xe4d7bd : 0xbfb399);
      }
    }
  }
}

function entrance(b: Design) {
  const oak = b.style.wood;
  b.wall(0,1.24,D-.045,1.66,2.48,.085,trim);
  b.wall(0,1.17,D-.09,1.45,2.34,.055,oak);
  b.wall(0,1.51,D-.13,1.22,1.33,.042,trim);
  if (b.style.kind === 'home') {
    b.wall(0,1.51,D-.165,1.16,1.26,.04,oak);
    for (let i = -2; i<=2; i++) b.wall(i*.21,1.51,D-.19,.022,1.17,.01,trim);
    b.wall(0,1.51,D-.21,.062,.062,.03,brass);
  } else {
    b.print(1,0,1.51,D-.16,1.11,1.22,Math.PI,trim);
    b.wall(0,1.42,D-.217,1.16,.06,.045,trim);
  }
  b.wall(0,.43,D-.122,1.18,.56,.035,trim);
  b.wall(0,.43,D-.145,1.105,.49,.03,oak);
  b.wall(.589,1.05,D-.223,.064,.136,.082,brass);
  b.wall(.51,1.05,D-.269,.188,.042,.04,brass);
  b.print(5,0,2.83,D-.088,.89,.388,Math.PI,0xe2d6bc);
  for (const a of [-1,1]) {
    b.wall(a*1.06,1.23,D-.074,.112,2.45,.074,0xe3d9c5);
    b.wall(a*1.06,1.24,D-.12,.044,.066,.018,0x958d77);
  }
  if(b.style.kind !== 'home') b.prop('fire_hose_cabinet',-2.17,D-.16,Math.PI,.89);
  b.action('exit',0,D-.15,'Salir a la calle','Go outside',1.72);
}

export function shell(b: Design) {
  const s = b.style, ceiling = s.dark ? 0x413d3b : 0xf8edd5;
  b.wall(0,H+.075,0,2*W,.15,2*D,ceiling);
  b.wall(0,H/2,-D-.065,2*W,H,.13,s.accent);
  b.wall(0,H/2,D+.065,2*W,H,.13,s.wall);
  for (const side of [-1,1]) {
    b.wall(side*(W+.065),H/2,0,.13,H,2*D,s.wall);
    b.wall(side*(W-.014),.385,0,.028,.77,2*D,s.timber ? s.wood : s.accent);
    b.wall(side*(W-.036),.776,0,.074,.064,2*D,trim);
    b.wall(side*(W-.031),.055,0,.062,.11,2*D,trim);
    b.wall(0,.055,side*(D-.031),2*W,.11,.062,trim);
    b.wall(side*(W-.09),H-.104,0,.18,.21,2*D,s.dark ? trim : 0xe9dcc7);
    b.glow.solid(side*(W-.105),H-.21,0,.1,.01,2*D,0xffe3a2);
    b.wall(0,H-.102,side*(D-.08),2*W,.21,.16,s.wood);
    b.wall(side*3.66,1.77,-D+.047,.127,3.55,.096,brass);
    b.wall(side*3.91,1.77,-D+.047,.03,3.55,.096,brass);
  }
  // Tall fins mark the transition from the entrance to the main room.
  for (const x of [-3.53,3.53]) for(let i=0;i<7;i++) {
    b.wall(x+(i-3)*.195,1.77,D-.071,.094,3.54,.14,s.wood);
  }
  for (const z of [-3.42,.35,4.02]) {
    b.wall(0,H-.10,z,2*W,.19,.155,s.wood);
    for (const x of [-2.51,2.51]) b.pendant(x,z,2.56);
  }
  windows(b);
  entrance(b);
  b.print(2,W-.056,2.0,1.71,2.72,1.28,-turn);
  b.print(6,2.09,1.89,D-.056,1.82,1.05,Math.PI);
  b.prop('plant_pot_d',-4.06,5.12,0,0,.91);
  b.prop('plant_pot_b',4.08,5.18);
}
