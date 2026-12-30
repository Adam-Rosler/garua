// node tests/game/run.mjs riders.test.ts
import assert from 'node:assert/strict';
import { mock } from './mock';
import { detachRider } from '../../src/core/seat';

const { ctx, g } = await mock({quiet:true});
const cab = await g.garage.bringCab([10,0,15],0);
const door = [0,0,0];
cab.doorPos(1,door);
const rider = (name = 'teo') => g.cast.spawn(name,door);
const first = rider();
let advance!: () => void;
g.wait = () => new Promise<void>(resolve => { advance = resolve; });
const doors: boolean[] = [];
cab.openDoor = (_i, open) => doors.push(open);

// Teo was removed after opening the door and returned to the passenger
// list from the outstanding promise, pinning the cab to a previous scene.
const boarding = first.board(cab,1);
assert.deepEqual(doors,[true]);
g.cast.drop(first);
advance();
assert.equal(await boarding,false);
assert.deepEqual(doors,[true,false]);
assert.equal(cab.seats[1],null);
assert.equal(first.sitIn(cab,1),false);

const next = rider(), other = rider('noemi');
let valid = true;
const abandoned = next.board(cab,1,()=>valid);
valid = false;
advance();
assert.equal(await abandoned,false);
assert.equal(next.a.seat,null);
const contested = next.board(cab,1);
assert.equal(other.sitIn(cab,1),true);
advance();
assert.equal(await contested,false);
assert.equal(cab.seats[1],other.a);
assert.equal(next.a.seat,null);
assert.equal(other.sitIn(cab,2),true);
assert.equal(cab.seats[1],null);
assert.equal(cab.seats[2],other.a);
const gettingOut = other.alight();
assert.equal(other.sitIn(cab,3),true);
advance();
await gettingOut;
assert.equal(cab.seats[3],other.a);
assert.equal(other.a.seat?.i,3);
assert.equal(other.sitIn(cab,0),true);
assert.equal(cab.driver,other.a);
assert.equal(cab.seats[3],null);
detachRider(other.a);
assert.equal(cab.driver,null);
assert.equal(cab.seats[0],null);

// External removal can also happen before the next cast tick.
next.sitIn(cab,1);
ctx.actors.remove(next.a);
g.cast.update(1/60);
assert.equal(cab.seats[1],null);
assert.equal(next.a.seat,null);

// A legitimate passenger keeps a far car in place. Even if an earlier
// stage left a deleted rider in the seat, the next call can recover it.
assert.equal(other.sitIn(cab,1),true);
const far = [1400,0,1700];
assert.equal(await g.garage.bringCab(far,0),cab);
ctx.actors.remove(other.a);
const recovered = await g.garage.bringCab(far,0);
assert.notEqual(recovered,cab);
assert.equal(other.a.seat,null);
assert(cab.removed);
assert(recovered.seats.every(a=>!a));
console.log('Passenger transitions, cancellation and garage retrieval passed.');
