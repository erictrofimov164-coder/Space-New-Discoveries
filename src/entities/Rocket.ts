import {
  ROCKET_DRY_MASS_KG,
  ROCKET_BOOSTER_STAGE_HEIGHT_M,
  ROCKET_FUEL_MASS_KG,
  ROCKET_HEIGHT_M,
  ROCKET_MAX_THRUST_N,
  ROCKET_SPECIFIC_IMPULSE_SECONDS,
  ROCKET_UPPER_STAGE_HEIGHT_M,
} from '../core/Constants';
import { Vector3 } from '../physics/Vector3';

export interface RocketStage {
  readonly name: string;
  readonly dryMass: number;
  readonly maxFuel: number;
  readonly maxThrust: number;
  readonly specificImpulse: number;
  readonly dragCoefficient: number;
  readonly dragArea: number;
}

export interface DetachedStage {
  position: Vector3;
  velocity: Vector3;
  orientation: Vector3;
  ageSeconds: number;
}

export class Rocket {
  public readonly stages: readonly RocketStage[] = [
    {
      name: 'Booster',
      dryMass: 3_500,
      maxFuel: 20_000,
      maxThrust: ROCKET_MAX_THRUST_N,
      specificImpulse: ROCKET_SPECIFIC_IMPULSE_SECONDS,
      dragCoefficient: 0.48,
      dragArea: 5.5,
    },
    {
      name: 'Upper stage',
      dryMass: ROCKET_DRY_MASS_KG - 3_500,
      maxFuel: ROCKET_FUEL_MASS_KG - 20_000,
      maxThrust: 180_000,
      specificImpulse: 360,
      dragCoefficient: 0.35,
      dragArea: 2.8,
    },
  ];
  public position = new Vector3();
  public velocity = new Vector3();
  public orientation = new Vector3(0, 1, 0);
  public angularVelocity = new Vector3();
  public readonly stageFuelMass = this.stages.map((stage) => stage.maxFuel);
  public activeStageIndex = 0;
  public throttle = 0;
  public ignition = false;
  public steeringPitch = 0;
  public steeringYaw = 0;
  public detachedStage: DetachedStage | null = null;
  public reentryHeat = 0;

  public get activeStage(): RocketStage {
    return this.stages[this.activeStageIndex];
  }

  public get height(): number {
    return this.activeStageIndex === 0
      ? ROCKET_HEIGHT_M
      : ROCKET_UPPER_STAGE_HEIGHT_M;
  }

  public get dryMass(): number {
    return this.stages
      .slice(this.activeStageIndex)
      .reduce((mass, stage) => mass + stage.dryMass, 0);
  }

  public get maxFuel(): number {
    return this.stages
      .slice(this.activeStageIndex)
      .reduce((mass, stage) => mass + stage.maxFuel, 0);
  }

  public get fuelMass(): number {
    return this.stageFuelMass
      .slice(this.activeStageIndex)
      .reduce((mass, fuel) => mass + fuel, 0);
  }

  public get mass(): number {
    return this.dryMass + this.fuelMass;
  }

  public get maxThrust(): number {
    return this.activeStage.maxThrust;
  }

  public get specificImpulse(): number {
    return this.activeStage.specificImpulse;
  }

  public get thrust(): number {
    return this.ignition && this.stageFuelMass[this.activeStageIndex] > 0
      ? this.maxThrust * this.throttle
      : 0;
  }

  public get fuelPercent(): number {
    return (this.fuelMass / this.maxFuel) * 100;
  }

  public setThrottle(throttle: number): void {
    this.throttle = Math.min(1, Math.max(0, throttle));
  }

  public consumeFuel(amount: number): void {
    this.stageFuelMass[this.activeStageIndex] = Math.max(
      0,
      this.stageFuelMass[this.activeStageIndex] - amount,
    );
  }

  public advanceStage(): boolean {
    if (this.activeStageIndex >= this.stages.length - 1) return false;

    const upperStageCenterOffset =
      (ROCKET_HEIGHT_M - ROCKET_UPPER_STAGE_HEIGHT_M) / 2;
    const boosterCenterOffset =
      -(ROCKET_HEIGHT_M - ROCKET_BOOSTER_STAGE_HEIGHT_M) / 2;
    const separationOffset = this.orientation.multiplyScalar(
      upperStageCenterOffset,
    );
    const separationImpulse = this.orientation.multiplyScalar(1.25);
    this.detachedStage = {
      position: this.position.add(
        this.orientation.multiplyScalar(boosterCenterOffset),
      ),
      velocity: this.velocity.subtract(separationImpulse),
      orientation: this.orientation.clone(),
      ageSeconds: 0,
    };
    this.position = this.position.add(separationOffset);
    this.velocity = this.velocity.add(separationImpulse);
    this.activeStageIndex += 1;
    this.ignition = true;
    this.setThrottle(Math.max(this.throttle, 0.6));
    return true;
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
