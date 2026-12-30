// A set stays in place while the objectives at that location change. Align
// large objects beside characters, leaving the interaction point accessible.
// The public mobile floor puts the rock face through the desktop pump
// markers. Shift the whole scene to the level apron beside the coast road.
export const apron = [-2.56,2.39]
// Teo works at the other end of the pavement from the broadcast desk.
export const generator = [72.83,6.46]

export function locations(places) {
  const add=(model,x,z,yaw=0)=>({model,x,z,yaw})
  const machine=(model,x,z,yaw)=>add(model,x+apron[0],z+apron[1],yaw)
  const place=(model,id,dx=0,dz=0,angle)=>{
    const {p,yaw}=places[id]
    return add(model,p[0]+dx,p[2]+dz,angle??yaw)
  }
  return {
    wili: {
      chapters:[1],
      props:[place('cart','wili_cart')],
    },
    beach: {
      chapters:[1,2],
      props:[
        place('wing','sail'), add('pack',-802.6,901.9,2.4),
        place('evidence','evidence'), place('helmet','helmet'),
        add('prints',-788.5,898.7,2.07), add('light',-801.5,896.2,1.9),
      ],
    },
    launch: {
      chapters:[3,4],
      props:[add('pack',-936.25,505.1,.81), add('wing',-931,496,-.7)],
    },
    delivery: {
      chapters:[5], last:3,
      props:[place('cylinder','ferreteria')],
    },
    hostel: {
      chapters:[6],
      props:[place('luggage','hostel',1.60,-.80,2.69)],
    },
    wash: {
      chapters:[7], first:7,
      props:[place('samples','wash_yard')],
    },
    market: {
      chapters:[11],
      props:[place('produce','market',-1.20,-.15,-1.74)],
    },
    control: {
      chapters:[12],
      props:[add('luggage',-204,1089,.42)],
    },
    pumps: {
      chapters:[15,18],
      props:[
        machine('pump',-1065.38,456.65,-.81), machine('pump',-1064.23,457.93,-.81),
        machine('valves',-1069.5,452.8,-.83), machine('light',-1073.3,449,.2),
        machine('console',-1077.8,445.5,-.8),
      ],
    },
    radio: {
      chapters:[16],
      props:[place('studio','radio',1.47,.84,Math.PI-.10),
        add('generator',generator[0]+1.03,generator[1]+.72,-.55)],
    },
    evacuation: {
      chapters:[17],
      props:[add('cart',-827.4,613.42,-.41), add('speaker',-826.24,581.3,-1.3)],
    },
    reunion: {
      chapters:[19],
      props:[add('cart',-910.33,510.43,-1.5), add('pack',-936.25,505.1,.81), add('wing',-931,496,-.7)],
    },
  }
}
