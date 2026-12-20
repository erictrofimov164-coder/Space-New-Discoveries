import {
  EARTH_ATMOSPHERE_HEIGHT_M,
  EARTH_ATMOSPHERE_SCALE_HEIGHT_M,
  EARTH_MASS_KG,
  EARTH_MU,
  EARTH_RADIUS_M,
  GAME_EARTH_MASS_KG,
  EARTH_SURFACE_AIR_DENSITY_KG_M3,
} from '../core/Constants';

export class Planet {
  public constructor(
    public readonly name: string,
    public readonly radius: number,
    public readonly mass: number,
    public readonly mu: number,
    public readonly atmosphereHeight: number,
    private readonly atmosphereScaleHeight: number,
    private readonly surfaceAirDensity: number,
  ) {}

  public static createEarth(): Planet {
    return new Planet(
      'Earth',
      EARTH_RADIUS_M,
      GAME_EARTH_MASS_KG,
      EARTH_MU,
      EARTH_ATMOSPHERE_HEIGHT_M,
      EARTH_ATMOSPHERE_SCALE_HEIGHT_M,
      EARTH_SURFACE_AIR_DENSITY_KG_M3,
    );
  }

  public getAtmosphericDensity(altitude: number): number {
    if (altitude < 0 || altitude >= this.atmosphereHeight) return 0;
    const remainingAtmosphere =
      1 - altitude / this.atmosphereHeight;
    return (
      this.surfaceAirDensity *
      Math.exp(-altitude / this.atmosphereScaleHeight) *
      remainingAtmosphere
    );
  }

  public get referenceMassKg(): number {
    return EARTH_MASS_KG;
  }
}
