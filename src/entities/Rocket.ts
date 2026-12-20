import { Vector3 } from '../physics/Vector3';
import {
  createDefaultRocketDesign,
  type RocketDesign,
  type RocketStage,
} from './RocketDesign';

export interface DetachedStage {
  position: Vector3;
  velocity: Vector3;
  orientation: Vector3;
  ageSeconds: number;
  stageIndex: number;
}

export class Rocket {
  public readonly design: RocketDesign;
  public readonly stages: readonly RocketStage[];
  public position = new Vector3();
  public velocity = new Vector3();
  public orientation = new Vector3(0, 1, 0);
  public angularVelocity = new Vector3();
  public readonly stageFuelMass: number[];
  public activeStageIndex = 0;
  public originOffsetY = 0;
  public throttle = 0;
  public ignition = false;
  public steeringPitch = 0;
  public steeringYaw = 0;
  public detachedStages: DetachedStage[] = [];
  public reentryHeat = 0;

  public constructor(design: RocketDesign = createDefaultRocketDesign()) {
    this.design = design;
    this.stages = design.stages;
    this.stageFuelMass = this.stages.map((stage) => stage.maxFuel);
    this.originOffsetY = design.centerY;
  }

  public get activeStage(): RocketStage {
    return this.stages[this.activeStageIndex];
  }

  public get height(): number {
    const remainingStages = this.stages.slice(this.activeStageIndex);
    if (remainingStages.length === 0) return 0;
    return (
      Math.max(...remainingStages.map((stage) => stage.topY)) -
      Math.min(...remainingStages.map((stage) => stage.bottomY))
    );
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
    return this.maxFuel > 0 ? (this.fuelMass / this.maxFuel) * 100 : 0;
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

    const nextStageIndex = this.activeStageIndex + 1;
    const remainingStages = this.stages.slice(nextStageIndex);
    const remainingBottom = Math.min(
      ...remainingStages.map((stage) => stage.bottomY),
    );
    const remainingTop = Math.max(
      ...remainingStages.map((stage) => stage.topY),
    );
    const nextOriginY = (remainingBottom + remainingTop) / 2;
    const detachedOffset =
      this.activeStage.geometryCenterY - this.originOffsetY;
    const separationImpulse = this.orientation.multiplyScalar(1.25);
    this.detachedStages.push({
      position: this.position.add(this.orientation.multiplyScalar(detachedOffset)),
      velocity: this.velocity.subtract(separationImpulse),
      orientation: this.orientation.clone(),
      ageSeconds: 0,
      stageIndex: this.activeStageIndex,
    });
    this.position = this.position.add(
      this.orientation.multiplyScalar(nextOriginY - this.originOffsetY),
    );
    this.originOffsetY = nextOriginY;
    this.velocity = this.velocity.add(separationImpulse);
    this.activeStageIndex = nextStageIndex;
    this.ignition = true;
    this.setThrottle(
      Math.max(this.throttle, this.activeStage.maxThrust > 0 ? 0.6 : 0),
    );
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
