import type { Actor } from '../../core/types';
import type { Human } from '../../actors/human';
import { lathe, put } from '../dressing';
import type { Scr } from '../script';

// Fist sockets put the knuckles along +Z and the thumb along +Y. Mirror the
// thumb pad and the offset of the cuff on the other side of the wrist.
export function gloves(s: Scr, a: Actor, home: boolean) {
  const gfx = s.ctx.gfx;
  if (!gfx?.scene?.registerModel) return;
  const color = home ? 'red' : 'blue';
  const leather = gfx.mats.define({ name: 'kennedy/' + color, baseColor: home ? [.63, .026, .015, 1] : [.018, .16, .52, 1], roughness: .34 });
  const edge = gfx.mats.define({ name: 'kennedy/edge', baseColor: [.92, .87, .74, 1], roughness: .47 });
  const strap = gfx.mats.define({ name: 'kennedy/strap', baseColor: [.018, .022, .029, 1], roughness: .6 });
  for (const side of ['l', 'r']) {
    const sign = side === 'l' ? -1 : 1, half = Math.PI / 2;
    const palm = put(lathe([
      [.001,-.073], [.055,-.069], [.067,-.048], [.078,-.012], [.083,.035],
      [.078,.065], [.065,.086], [.042,.098], [.001,.105],
    ], 20, leather, { squash: 1.13 }), [-.01 * sign, 0, 0], 0, half);
    const thumb = put(lathe([[.001,-.052], [.03,-.039], [.037,.017], [.029,.05], [.001,.066]], 14, leather),
      [.051 * sign, .029, -.006], -.11 * sign, half + .26);
    const cuff = (r: number, back: number, front: number, mat: number) =>
      put(lathe([[.001, back], [r - .005, back], [r, back + .004], [r, front - .004], [r - .005, front], [.001, front]], 18, mat),
        [-.019 * sign, 0, 0], 0, half);
    const handle = gfx.scene.registerModel(`kennedy/${color}/${side}`, [[palm, thumb,
      cuff(.064, -.155, -.052, strap), cuff(.065, -.142, -.09, leather), cuff(.066, -.093, -.074, edge),
    ]], [60]);
    const glove = (a as unknown as Human).attach(handle, 'grip_' + side);
    s.f.defer(() => glove.remove());
  }
}
