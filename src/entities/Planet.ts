import {
  EARTH_ATMOSPHERE_HEIGHT_M,
  EARTH_MASS_KG,
  EARTH_MU,
  EARTH_RADIUS_M,
  GAME_EARTH_MASS_KG,
} from '../core/Constants';

export class Planet {
  public constructor(
    public readonly name: string,
    public readonly radius: number,
    public readonly mass: number,
    public readonly mu: number,
    public readonly atmosphereHeight: number,
  ) {}

  public static createEarth(): Planet {
    return new Planet(
      'Earth',
      EARTH_RADIUS_M,
      GAME_EARTH_MASS_KG,
      EARTH_MU,
      EARTH_ATMOSPHERE_HEIGHT_M,
    );
  }

  public get referenceMassKg(): number {
    return EARTH_MASS_KG;
  }
}
