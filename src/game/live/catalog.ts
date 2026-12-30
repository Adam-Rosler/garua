import { custom } from './postcards';
import { vitrina } from '../../collection/venue';
import type { BarrioModule } from './barrio';
import { esquina } from './esquina';
import { sabor } from './sabor';
import { bocina } from './bocina';
import { theft } from './theft';
import { deuda } from './deuda';
import { blindado } from './blindado';
import { teo } from './teo';
import { origen } from './origen';
import { jose } from './jose';
import { pena } from './pena';
import { rock } from './rock';
import { perdidoModule } from './perdido';
import { negocio } from './negocio';

export const barrios: readonly BarrioModule[] = [esquina, sabor, bocina, theft, deuda, blindado, teo, origen, jose, vitrina, pena, rock, perdidoModule, negocio, custom];
