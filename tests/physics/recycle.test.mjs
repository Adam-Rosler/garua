// The shared test world has an immortal floor in slot 0. Use a separate
// process so this check covers the one native handle also used for "no hit".
import { test, ok } from './lib.mjs';
import { execFileSync } from 'node:child_process';

test('slot zero can wrap on a box and both character proxies without ghost collision', () => {
  const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { world } from './lib.mjs';
    import assert from 'node:assert/strict';
    const { P } = await world();
    for (let i = 1; i <= 1024; i++) {
      const c = i === 511 || i === 766 ? P.character({
        radius: .3, height: 1.75, pos: [0,0,0], simple: i === 511
      }) : null;
      const id = c ? c.body : P.add({ motion: 'static', shape: {type:'box',half:[.5,.5,.5]}, pos:[0,0,0] });
      assert.ok(id && P.has(id), 'untracked body at reuse ' + i);
      assert.equal(id & 0x7fffff, 0, 'lost slot zero at reuse ' + i);
      assert.equal(P.stats().bodies, 1);
      if (c) c.remove(); else P.remove(id);
      assert.equal(P.stats().bodies, 0);
      assert.equal(P.stats().tracked, 0);
    }
    console.log('recycled');
  `], { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore','pipe','pipe'] });
  ok(result.includes('recycled'));
});

