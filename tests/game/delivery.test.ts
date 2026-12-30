// node tests/game/run.mjs delivery.test.ts
// During the night there may be a single shop nearby. Once it has an
// order, the dispatcher should include shops in the wider service area.
import assert from 'node:assert/strict';
import { Delivery } from '../../src/game/acts/delivery';
import { Pois, type Poi } from '../../src/game/pois';

const g = { ctx:{}, pos:[0,0,0], clock:{hour:3, night:true} } as any;
const shops: Poi[] = [270, 950].map((x,i) => ({ x, z:0, i, cat:'pharmacy', name:'shop ' + i, b:'b' + i }));
const pois = g.pois = new Pois(g);
pois.near = (p, r) => shops.filter(shop => Math.abs(shop.x - p[0]) <= r);
pois.pos = p => [p.x,0,p.z];
pois.address = () => 'Calle';
const delivery = new Delivery(g);
assert(delivery.offerNow(), 'no nearby offer');
assert.equal(delivery.offers[0].shop.name, shops[0].name);
assert(delivery.offerNow(), 'pending local orders blocked the fallback area');
assert.equal(delivery.offers[1].shop.name, shops[1].name);
assert.equal(delivery.offerNow(), null, 'duplicated pending orders');
console.log('Night deliveries reach the next available pharmacy');
