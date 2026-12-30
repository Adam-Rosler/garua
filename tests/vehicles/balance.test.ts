import assert from 'node:assert/strict';
import {Rig} from './rig';
export const tests = {
  balance() {
    const results:string[] = [];
    for (const id of ['moto_125','moto_400','moto_125_delivery']) {
      for(const hold of [48,160]) {
        const r = new Rig(id);
        r.c.throttle=1;
        r.tick(150);
        let top=0,up=0,fall=0;
        for(let frame=0;frame<200;frame++) {
          r.c.pull=frame<hold?1:0;
          r.tick();
          top=Math.max(top,-r.pitch);
          if(!r.d.hit[0] && r.d.hit[1]) up++;
          if(r.d.fallen){fall=frame;break;}
        }
        assert.ok(up>25 && top>25,id+' stayed down');
        if(hold===48) {
          assert.ok(top<43 && !fall && Math.abs(r.pitch)<6 && r.d.contacts===2,id+' failed to land');
        } else assert.ok(fall>60 && fall<hold,id+' never lost balance');
        results.push(id+' '+Math.round(top)+'° '+(fall?'fell at tick '+fall:'landed'));
      }
    }
    return results.join(', ');
  }
};
