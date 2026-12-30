import * as T from 'three';
import type { Room } from '../interior';
import { art, floor } from './art';
import { furnish, furniture } from './furniture';
import { furnishLayout } from './layout';
import { Batch, Design, D, W, remove } from './mesh';
import { shell } from './shell';
import { sizes } from './sizes';
import { style } from './style';

// Keep collision volumes visible until the models arrive on a weak connection.
function preview(b: Design) {
  const kit = new Batch();
  for (const { id, x, y, z, yaw, scale } of b.props) {
    const [w,h,d] = sizes[id].map(v => v * scale);
    const seat = /chair|stool|sofa/.test(id);
    const table = /table|desk/.test(id);
    const low = seat ? Math.min(h,.46) : h;
    const color = seat || id.startsWith('plant') ? b.style.accent : b.style.wood;
    if (seat || table) {
      kit.solid(x,y+low-.07,z,w,.14,d,color,yaw);
      kit.solid(x,y+low/2,z,w*.43,low-.05,d*.5,0x573a26,yaw);
      if (seat) kit.solid(x-.4*d*Math.sin(yaw),y+h*.63,z-.4*d*Math.cos(yaw),w,h*.71,d*.2,color,yaw);
    } else {
      kit.solid(x,y+h/2,z,w,h,d,color,yaw);
      kit.solid(x,y+h-.013,z,w+.012,.026,d+.012,0xd7c0a5,yaw);
    }
  }
  return kit.mesh(undefined,true);
}

export function buildRoom(record: any, es: boolean): Room {
  const group = new T.Group();
  const b = new Design(style(record,es));
  group.name = b.style.name;
  const data = furniture();
  shell(b);
  furnishLayout(b);
  const proxy = preview(b);
  group.add(b.solids.mesh(undefined,true), b.glow.mesh(), b.signage.mesh(art(b.style)), floor(b), proxy);
  let disposed = false;
  const ready = data.then(pack => {
    if (disposed) return;
    const mesh = furnish(b.props, pack);
    remove(proxy);
    group.add(mesh);
  }).catch(() => { /* The room and all its actions remain usable offline. */ });
  return {
    group, ready, halfWidth: W, halfDepth: D, name: b.style.name,
    obstacles: b.obstacles, actions: b.actions,
    dispose() {
      disposed = true;
      for (const item of [...group.children]) remove(item as T.Mesh);
    },
  };
}
