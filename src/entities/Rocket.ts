import {
  ROCKET_DRY_MASS_KG,
  ROCKET_FUEL_MASS_KG,
  ROCKET_HEIGHT_M,
  ROCKET_MAX_THRUST_N,
  ROCKET_SPECIFIC_IMPULSE_SECONDS,
} from '../core/Constants';
import { Vector3 } from '../physics/Vector3';

export class Rocket {
  public readonly dryMass = ROCKET_DRY_MASS_KG;
  public readonly maxFuel = ROCKET_FUEL_MASS_KG;
  public readonly maxThrust = ROCKET_MAX_THRUST_N;
  public readonly height = ROCKET_HEIGHT_M;
  public readonly specificImpulse = ROCKET_SPECIFIC_IMPULSE_SECONDS;
  public position = new Vector3();
  public velocity = new Vector3();
  public orientation = new Vector3(0, 1, 0);
  public angularVelocity = new Vector3();
  public fuelMass = this.maxFuel;
  public throttle = 0;
  public ignition = false;
  public steeringPitch = 0;
  public steeringYaw = 0;

  public get mass(): number {
    return this.dryMass + this.fuelMass;
  }

  public get thrust(): number {
    return this.ignition && this.fuelMass > 0
      ? this.maxThrust * this.throttle
      : 0;
  }

  public get fuelPercent(): number {
    return (this.fuelMass / this.maxFuel) * 100;
  }

  public setThrottle(throttle: number): void {
    this.throttle = Math.min(1, Math.max(0, throttle));
  }

  public updateAttitude(deltaSeconds: number): void {
    const steeringRate = 0.8;
    this.angularVelocity = new Vector3(
      this.steeringPitch * steeringRate,
      0,
      this.steeringYaw * steeringRate,
    );
    this.orientation = this.orientation
      .add(this.angularVelocity.cross(this.orientation).multiplyScalar(deltaSeconds))
      .normalized();
  }
}
