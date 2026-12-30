// «La deuda»: three chapters about protection money, a man with a stamp and the signature above them all,
// plus the same business on any corner.
import type { BarrioModule } from '../barrio';
import { amanecer } from './amanecer';
import { cobranza } from './calle';
import { cupo } from './cupo';
import { notario } from './notario';

export { book, memo } from './kit';
export const deuda: BarrioModule = { activities: () => [cupo, notario, amanecer], events: [cobranza] };
