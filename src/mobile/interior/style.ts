export type Style = ReturnType<typeof style>;
const sets = {
  dining: 'restaurant criollo chifa ceviche nikkei burger pizza italian regional world pollo mexican grill veggie seafood cafe icecream bakery juice breakfast sandwich bar',
  store: 'shop retail mixed gifts hardware electronics convenience homeware market butcher florist greengrocer supermarket books pharmacy liquor mall toys clothes shoes jewelry sports stationery pets bookstore',
  office: 'office gov embassy bank exchange copyshop telecom realestate notary info travel post police language university',
  clinic: 'clinic vet hospital dentist health optician',
  salon: 'salon spa',
  school: 'school kindergarten',
  gym: 'gym sportscentre stadium',
  arcade: 'club casino cinema bookmaker',
  hall: 'gallery theatre museum landmark church community',
  workshop: 'industrial shed garage carwash car_rental autoparts tyres moto parking fuel cardealer laundry',
  hotel: 'hotel guesthouse hostel',
};
const byName = new Map<string, keyof typeof sets>();
for (const [group, list] of Object.entries(sets)) {
  for (const cat of list.split(' ')) byName.set(cat, group as keyof typeof sets);
}

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function style(b: any, es: boolean) {
  const [edge, t] = b.door || [b.front, .5];
  const shops = (b.shops || []).filter((s: any) => !s.floor && s.cat !== 'vacant');
  const shop = shops.find((s: any) => s.edge === edge && (!s.t || (s.t[0] <= t && t <= s.t[1]))) ||
    shops.find((s: any) => s.edge === edge) || shops[0];
  const category: string = shop?.cat || b.use || 'house';
  const kind = byName.get(category) || (shop ? 'store' : 'home');
  const name: string = shop?.name || b.name ||
    [b.street, b.num].filter(Boolean).join(' ') || b.district || 'Miraflores';
  let seed = b.seed >>> 0;
  for (const ch of String(b.id || name)) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const accent = category === 'pharmacy' ? 0x277e62 : kind === 'clinic' ? 0x337b84 :
    kind === 'arcade' ? 0x43325e : kind === 'gym' ? 0x394248 :
    [0x226162, 0x91473a, 0x3e6555, 0x395469, 0x996039, 0x344850][seed % 6];
  const wood = [0xa8693f, 0x925635, 0xba8452, 0x774831][(seed >>> 5) % 4];
  const dark = kind === 'arcade' || category === 'bar';
  const wall = dark ? 0x384648 : [0xeee0c9, 0xe4d6b9, 0xf0e9d9, 0xdeceb7][(seed >>> 9) % 4];
  const timber = ['home','hotel','salon','hall','arcade'].includes(kind) || category === 'cafe';
  const hours: number[] | undefined = shop?.open;
  const hoursText = hours?.length === 2 ? hours.map(n => String(n).padStart(2,'0')+':00').join(' – ') : '';
  const address = [b.street,b.num].filter(Boolean).join(' ') || b.district || 'Miraflores';
  return { seed, category, kind, name, wood, wall, accent, dark, timber, es, hoursText, address };
}
