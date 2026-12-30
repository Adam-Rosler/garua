import type { BarrioModule } from '../barrio';
import { esquinaActivities } from './activity';
import { EsquinaService } from './service';

export const esquina: BarrioModule = {
  activities: esquinaActivities,
  events: [],
  mount: g => new EsquinaService(g),
};

export { EsquinaService } from './service';
export {
  discoverAllSpots,
  discoverArequipaNightSpots,
  discoverChangeSpots,
  discoverClownSpots,
  discoverDogSpots,
  discoverFlowerSpots,
  type DiscoveredSpots,
} from './discover';
export {
  CHANGE_AVATARS,
  CLOWN_AVATARS,
  FLOWER_AVATARS,
  NIGHT_AREQUIPA_AVATARS,
  SCHOOL_CATEGORIES,
  SCHOOL_CLEARANCE_M,
  STRAY_DOG_MODELS,
  hasVehicleThreat,
  isAdultAvatarSpec,
  isClownHours,
  isDayVendorHours,
  isNightHours,
  isSafeFromSchools,
  isSafeSidewalkSpot,
  isSchoolPoi,
  nearestSchoolDistance,
} from './validate';
export type {
  AdultAvatarSpec,
  ChangeSpot,
  ClownSpot,
  DogCrossSpot,
  EsquinaKind,
  EsquinaOffer,
  EsquinaSpot,
  EsquinaStats,
  FlowerSpot,
  NightArequipaSpot,
} from './types';
