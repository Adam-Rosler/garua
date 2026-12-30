import type { Streets } from '../../mobile/streets';

export const hz=30, duration=30, warmup=3;
export type Settings={stop:number;cars:number;people:number;peak:boolean;small:boolean};
type Count={vehicles:number;waiting:number;walkers:number;speed:number};
const empty=():Count=>({vehicles:0,waiting:0,walkers:0,speed:0});
const record=(c:Count,ticks:number)=>({
  vehicles:c.vehicles/ticks,walkers:c.walkers/ticks,
  // Count vehicle-seconds. A stopped vehicle is one travelling below 1 m/s.
  stopped:c.vehicles?100*c.waiting/c.vehicles:null,
  speed:c.vehicles?3.6*c.speed/c.vehicles:null,
});
export type Reading=ReturnType<typeof record>;

// Sample in game time, independently of render frame rate. A and B can be
// compared at the same elapsed second even on a slower phone.
export class Study {
  private ticks=0;
  private total=empty();
  private second=empty();
  series:Reading[]=[];
  totals:Reading[]=[];
  constructor(readonly settings:Settings,readonly limit=duration){}
  get remaining(){return Math.max(0,warmup-Math.floor(this.ticks/hz));}
  get complete(){return this.series.length===this.limit;}
  add(streets:Pick<Streets,'cars'|'population'>){
    if(this.complete||++this.ticks<=warmup*hz)return false;
    const c=this.second;
    c.walkers+=streets.population.walkers;
    for(const car of streets.cars) {
      if(car.trip?.kind!=='car'||car.trip.speed<=0)continue; // Parked vehicles have no journey.
      c.vehicles++;
      c.speed+=Math.abs(car.speed);
      if(Math.abs(car.speed)<1)c.waiting++;
    }
    if(this.ticks%hz)return false;
    const sum=this.total;
    sum.vehicles+=c.vehicles;sum.walkers+=c.walkers;sum.waiting+=c.waiting;sum.speed+=c.speed;
    this.series.push(record(c,hz));
    this.totals.push(record(sum,this.series.length*hz));
    this.second=empty();
    return true;
  }
}
const numeric=(n:number|null)=>n===null?'':n.toFixed(3);
export function table(ride:string,current:Study,saved?:Study){
  // Include only built-in ride IDs and numeric simulation data in the export.
  if(!/^[a-z0-9-]+$/.test(ride))throw Error('Bad trip');
  const rows=['sample,trip,stop_index,car_level,foot_level,peak,compact,second,vehicles,walkers,under_1mps_pct,avg_kmh'];
  const push=(study:Study,key:string)=>{
    const p=study.settings;
    study.series.forEach((s,i)=>rows.push([key,ride,p.stop,p.cars,p.people,+p.peak,+p.small,i+1,
      numeric(s.vehicles),numeric(s.walkers),numeric(s.stopped),numeric(s.speed)].join(',')));
  };
  if(saved)push(saved,'A');
  push(current,saved?'B':'A');
  return rows.join('\r\n')+'\r\n';
}

