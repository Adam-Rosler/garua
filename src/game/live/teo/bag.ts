import { clamp, quat } from '../../../core/math';
import type { P3 } from '../../types';
import { box, lathe, put, rod } from '../../dressing';
import { thing } from '../../acts/shapes';
import type { Scr } from '../../script';

export type Patch = 'wave' | 'bird' | 'sun' | 'red';
const noop = (_n: number) => {};
const colors = {
  wave: [.036, .22, .33], bird: [.16, .26, .09], sun: [.67, .21, .025], red: [.25, .033, .012],
};
// Soft roll-top canvas, waxed pocket, contrasting bindings and luggage tab.
export function bag(s: Scr, pos: P3, yaw: number, mark: Patch) {
  const gfx = s.ctx.gfx;
  if (!gfx?.scene?.registerModel) return noop;
  const fabric = (id: string, rgb: number[]) => gfx.mats.define({
    name: 'origen/teo/' + id, baseColor: [rgb[0], rgb[1], rgb[2], 1], roughness: .8,
  });
  const cloth = fabric(mark, colors[mark]), trim = fabric('trim', [.028, .04, .038]);
  const gold = fabric('gold', [.88, .54, .045]), patch = fabric('patch', [.91, .82, .53]);
  const ink = fabric('ink', [.36, .032, .01]);
  // dressing.box takes the bottom of the box. Keep both the symbol and
  // the digits within the cream tab, between 67 and 207 mm off the ground.
  const meshes = [
    lathe([[.001, .002], [.177, .002], [.21, .034], [.212, .23], [.218, .39],
      [.204, .44], [.135, .469], [.001, .47]], 20, cloth, { squash: .67 }),
    lathe([[.002, .01], [.19, .01], [.215, .03], [.216, .06], [.21, .065]], 20, trim, { squash: .67 }),
    put(lathe([[.001,-.199],[.043,-.19],[.048,.18],[.036,.19],[.001,.2]], 16, cloth), [0,.46,0], 0, 0, 1.57),
    box(.112,.093,.019, cloth, [0,.032,.132]),
    box(.111,.012,.02, trim, [0,.214,.133]),
    box(.068,.07,.004, patch, [0,.067,.155]),
    rod([-.068,.453,0], [-.047,.548,0], .011, trim),
    rod([-.047,.548,0], [.047,.548,0], .011, trim),
    rod([.047,.548,0], [.068,.453,0], .011, trim),
  ];
  for (const side of [-1, 1]) {
    const x = side * .134;
    meshes.push(rod([x,.06,.106], [x,.435,.105], .014, trim), box(.021,.018,.013, gold, [x,.296,.112]));
  }
  const path = (ax: number, ay: number, bx: number, by: number) =>
    meshes.push(rod([ax,.17+ay,.161], [bx,.17+by,.161], .0038, ink, 6));
  if (mark === 'sun') {
    for (let i = 0; i < 9; i++) {
      const x = Math.cos(i * Math.PI * 2 / 9), y = Math.sin(i * Math.PI * 2 / 9);
      path(x * .009, y * .009, x * (i ? .027 : .048), y * (i ? .027 : .048));
    }
  } else if (mark === 'wave') {
    for (let i = -4; i < 4; i++) path(i * .01, Math.sin(i) * .015, (i + 1) * .01, Math.sin(i + 1) * .015);
  } else if (mark === 'bird') {
    for (const side of [-1, 1]) { path(0,-.014,side*.022,.015); path(side*.022,.015,side*.043,.011); }
  }
  // The same apparent street number is stitched on all three pockets.
  // The torn stub later supplies what was missing between 6 and 17.
  if (mark !== 'red') {
    const digits = [
      [[-.022,-.036],[-.047,-.036],[-.047,-.086],[-.022,-.086],[-.022,-.061],[-.047,-.061]],
      [[-.008,-.046],[0,-.036],[0,-.086]],
      [[.018,-.036],[.047,-.036],[.027,-.086]],
    ];
    for (const d of digits) for (let i = 1; i < d.length; i++) path(d[i-1][0], d[i-1][1], d[i][0], d[i][1]);
  }
  const model = gfx.scene.registerModel('origen/teo/' + mark, [meshes], [80]);
  const carry = thing(s.g, model, pos, quat.euler([0,0,0,1], yaw, 0, 0), mark === 'red' ? 1.25 : 1);
  s.f.defer(() => carry.remove());
  if (mark !== 'red') return noop;
  const thread = fabric('thread', [.88,.067,.012]);
  const stitch = gfx.scene.registerModel('origen/teo/stitch', [[
    rod([-.009,.116,.161],[.006,.16,.161],.004,thread,7),
    rod([.006,.16,.161],[.014,.16,.161],.004,thread,7),
    rod([.014,.16,.161],[.025,.116,.161],.004,thread,7),
  ]], [12]);
  const knots = [-.053,-.024,.005,.034].map(x => {
    const p: P3 = [pos[0]+1.25*x*Math.cos(yaw),pos[1],pos[2]-1.25*x*Math.sin(yaw)];
    const k = thing(s.g, stitch, p, quat.euler([0,0,0,1], yaw, 0, 0), 1.25);
    s.f.defer(() => k.remove());
    return k;
  });
  return (n: number) => knots[n-1]?.remove();
}

/** The packet is resting on a sloping beach. Align its folds and seal
 * with the sand, including where the tide has exposed a steeper bank. */
export function packet(s: Scr, pos: P3, yaw: number) {
  const gfx = s.ctx.gfx;
  if (!gfx?.scene?.registerModel) return;
  const forward = s.at(pos, yaw, .115)[1] - s.at(pos, yaw, -.115)[1];
  const side = s.at(pos, yaw, 0, -.145)[1] - s.at(pos, yaw, 0, .145)[1];
  const pitch = clamp(-Math.atan2(forward,.23),-.35,.35);
  const roll = clamp(Math.atan2(side,.29),-.35,.35);
  const tint = (name: string, rgb: number[]) => gfx.mats.define({
    name: 'origen/teo/' + name, baseColor: [rgb[0],rgb[1],rgb[2],1], roughness: .72,
  });
  const vellum = tint('vellum',[.76,.62,.4]), edge = tint('edge',[.33,.18,.066]);
  const wax = tint('seal',[.47,.028,.009]), light = tint('wax',[.94,.33,.08]);
  const model = gfx.scene.registerModel('origen/teo/packet', [[
    box(.145,.004,.1,vellum,[0,-.004,0]),
    rod([-.144,.004,.098], [0,.004,-.019], .0015, edge, 7),
    rod([ .144,.004,.098], [0,.004,-.019], .0015, edge, 7),
    rod([-.144,.004,-.098], [-.035,.004,.009], .0012, edge, 7),
    rod([ .144,.004,-.098], [ .035,.004,.009], .0012, edge, 7),
    put(lathe([[.002,.005],[.024,.005],[.023,.01],[.019,.011],[.017,.009],[.001,.009]],24,wax),[0,0,-.013]),
    // Farallón's double cliff imprint in the wax.
    rod([-.012,.009,-.018], [-.003,.009,-.003], .0013, light, 7),
    rod([-.003,.009,-.003], [ .001,.009,-.015], .0013, light, 7),
    rod([ .001,.009,-.015], [ .005,.009,-.008], .0013, light, 7),
    rod([ .005,.009,-.008], [ .012,.009,-.018], .0013, light, 7),
  ]], [25]);
  const letter = thing(s.g, model, pos, quat.euler([0,0,0,1], yaw,pitch,roll));
  s.f.defer(() => letter.remove());
}
