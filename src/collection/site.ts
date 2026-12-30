// The gallery and hours are public shop information. The in-game collection
// is fictional and can be viewed from the sidewalk even when the shop is shut.
export const venue = 'Zoladi Perú';
export const street = 'Av. José Pardo 610';
export const gallery = 'Centro Latino';
export const unit = 'Tienda 30';
/** counted the Peruvian way: the street is floor 1. The stairs are beside the pharmacy on the corner of Elías Aguirre (the shop's own directions). */
export const storey = 2;
export const businessHours=(day:number):[number,number]=>day%7===6?[13,18]:[10,20];
export function hoursAt<T extends number[]>(s:{name?:string;open:T},day:number) {
  return s.name===venue ? businessHours(day) : s.open;
}

// Kept apart from the cadastral layers. These are the public ways to look
// up a business, not claimed addresses for the other apartments in the block.
export function publicAliases(p:{name:string;verified?:boolean;aliases?:string[]}) {
  const a=p.aliases??[];
  return p.name===venue && p.verified
    ? [...a,street,'Avenida José Pardo 610','Avenida Pardo 610','Pardo 610','Centro Latino Tienda 30','Tienda 30 Zoladi Perú']
    : a;
}
