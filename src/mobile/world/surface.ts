/** The campaign and the district maps share vehicle physics, traffic and camera probes. */
export interface TravelSurface {
  ready(x:number,z:number):boolean;
  height(x:number,z:number,hint?:number):number;
  blocked(x:number,z:number,radius:number,y?:number):boolean;
  /** Carriageway, as opposed to pavement, verge, cycle lane or square. */
  roadway?(x:number,z:number):boolean;
}
