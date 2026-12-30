import type { L, P3 } from '../../types';

export type EsquinaKind = 'clown' | 'flower' | 'change' | 'dog' | 'arequipa_night';

export interface AdultAvatarSpec {
  readonly model: string;
  readonly sex: 'm' | 'f';
  readonly age: 'adult' | 'old';
  readonly years: number;
  readonly palette: {
    upper?: string;
    lower?: string;
    hair?: [number, number, number];
    scale?: number;
    build?: number;
  };
}

export interface ClownSpot {
  readonly id: string;
  readonly kind: 'clown';
  readonly junctionId: number;
  readonly groupIdx: number;
  readonly pedGroup: number;
  readonly junctionName: string;
  readonly stagePos: P3;
  readonly stageYaw: number;
  readonly altStagePos?: P3;
  readonly altStageYaw?: number;
  readonly performPos: P3;
  readonly performYaw: number;
  readonly approachPos: P3;
  readonly seed: number;
}

export interface FlowerSpot {
  readonly id: string;
  readonly kind: 'flower';
  readonly pos: P3;
  readonly yaw: number;
  readonly street: string;
  readonly seed: number;
}

export interface ChangeSpot {
  readonly id: string;
  readonly kind: 'change';
  readonly pos: P3;
  readonly yaw: number;
  readonly seated: boolean;
  readonly street: string;
  readonly seed: number;
}

export interface DogCrossSpot {
  readonly id: string;
  readonly kind: 'dog';
  readonly curbA: P3;
  readonly curbB: P3;
  readonly midPos: P3;
  readonly crossYaw: number;
  readonly signalJunction: number;
  readonly pedGroup: number;
  readonly roadDir: [number, number];
  readonly street: string;
  readonly seed: number;
}

export interface NightArequipaSpot {
  readonly id: string;
  readonly kind: 'arequipa_night';
  readonly pos: P3;
  readonly yaw: number;
  readonly patrolA: P3;
  readonly patrolB: P3;
  readonly street: string;
  readonly nearestSchoolDist: number;
  readonly seed: number;
}

export type EsquinaSpot =
  | ClownSpot
  | FlowerSpot
  | ChangeSpot
  | DogCrossSpot
  | NightArequipaSpot;

export interface EsquinaOffer {
  readonly id: string;
  readonly kind: EsquinaKind;
  readonly pos: P3;
  readonly radius: number;
  readonly label: L;
  readonly action: () => void;
}

export interface EsquinaStats {
  readonly discovered: Record<EsquinaKind, number>;
  readonly active: Record<EsquinaKind, number>;
  readonly interactions: {
    clownTips: number;
    flowersBought: number;
    changeGiven: number;
    dogsPetted: number;
    nightGreetings: number;
  };
}
