import {
  FIXED_TIMESTEP_SECONDS,
  MAX_FRAME_DELTA_SECONDS,
  STANDARD_GRAVITY,
  EARTH_SURFACE_AIR_DENSITY_KG_M3,
} from '../core/Constants';
import { Planet } from '../entities/Planet';
import { Rocket } from '../entities/Rocket';
import { Vector3 } from './Vector3';

interface MotionState {
  position: Vector3;
  velocity: Vector3;
}

interface Derivative {
  position: Vector3;
  velocity: Vector3;
}

export class PhysicsEngine {
  private accumulator = 0;
  public elapsedSeconds = 0;

  public step(
    frameDeltaSeconds: number,
    rocket: Rocket,
    planet: Planet,
    timeWarp = 1,
  ): boolean {
    const requestedWarp = Math.min(100, Math.max(1, timeWarp));
    const safeDelta = Math.min(
      Math.max(frameDeltaSeconds, 0),
      MAX_FRAME_DELTA_SECONDS,
    ) * requestedWarp;
    this.accumulator += safeDelta;

    while (this.accumulator >= FIXED_TIMESTEP_SECONDS) {
      rocket.updateAttitude(FIXED_TIMESTEP_SECONDS);
      this.integrate(rocket, planet, FIXED_TIMESTEP_SECONDS);
      this.consumeFuel(rocket, FIXED_TIMESTEP_SECONDS);
      this.resolveSurfaceCollision(rocket, planet);
      this.updateDetachedStage(rocket, planet, FIXED_TIMESTEP_SECONDS);
      this.updateReentryHeating(rocket, planet);
      this.accumulator -= FIXED_TIMESTEP_SECONDS;
      this.elapsedSeconds += FIXED_TIMESTEP_SECONDS;

      if (
        requestedWarp > 1 &&
        (rocket.throttle > 0 ||
          this.getAltitude(rocket, planet) < planet.atmosphereHeight)
      ) {
        this.accumulator = 0;
        return true;
      }
    }
    return false;
  }

  private integrate(rocket: Rocket, planet: Planet, deltaSeconds: number): void {
    const initial: MotionState = {
      position: rocket.position,
      velocity: rocket.velocity,
    };
    const k1 = this.derivative(initial, rocket, planet);
    const k2 = this.derivative(
      this.offset(initial, k1, deltaSeconds / 2),
      rocket,
      planet,
    );
    const k3 = this.derivative(
      this.offset(initial, k2, deltaSeconds / 2),
      rocket,
      planet,
    );
    const k4 = this.derivative(
      this.offset(initial, k3, deltaSeconds),
      rocket,
      planet,
    );

    rocket.position = initial.position.add(
      k1.position
        .add(k2.position.multiplyScalar(2))
        .add(k3.position.multiplyScalar(2))
        .add(k4.position)
        .multiplyScalar(deltaSeconds / 6),
    );
    rocket.velocity = initial.velocity.add(
      k1.velocity
        .add(k2.velocity.multiplyScalar(2))
        .add(k3.velocity.multiplyScalar(2))
        .add(k4.velocity)
        .multiplyScalar(deltaSeconds / 6),
    );
  }

  private derivative(
    state: MotionState,
    rocket: Rocket,
    planet: Planet,
  ): Derivative {
    const radiusSquared = state.position.lengthSquared;
    const distance = Math.sqrt(radiusSquared);
    const gravity = distance > 0
      ? state.position.multiplyScalar(-planet.mu / (radiusSquared * distance))
      : new Vector3();
    const thrustAcceleration = rocket.thrust > 0
      ? rocket.orientation.multiplyScalar(rocket.thrust / rocket.mass)
      : new Vector3();
    const atmosphericDensity = planet.getAtmosphericDensity(
      Math.max(0, distance - planet.radius),
    );
    const speed = state.velocity.length;
    const dragAcceleration =
      atmosphericDensity > 0 && speed > 0
        ? state.velocity.multiplyScalar(
            (-0.5 *
              atmosphericDensity *
              rocket.activeStage.dragCoefficient *
              rocket.activeStage.dragArea *
              speed) /
              rocket.mass,
          )
        : new Vector3();

    return {
      position: state.velocity,
      velocity: gravity.add(thrustAcceleration).add(dragAcceleration),
    };
  }

  private offset(
    state: MotionState,
    derivative: Derivative,
    deltaSeconds: number,
  ): MotionState {
    return {
      position: state.position.add(derivative.position.multiplyScalar(deltaSeconds)),
      velocity: state.velocity.add(derivative.velocity.multiplyScalar(deltaSeconds)),
    };
  }

  private consumeFuel(rocket: Rocket, deltaSeconds: number): void {
    if (rocket.thrust === 0) return;

    const massFlowRate =
      rocket.thrust / (rocket.specificImpulse * STANDARD_GRAVITY);
    rocket.consumeFuel(massFlowRate * deltaSeconds);
  }

  private updateDetachedStage(
    rocket: Rocket,
    planet: Planet,
    deltaSeconds: number,
  ): void {
    for (const detachedStage of rocket.detachedStages) {
      const distance = detachedStage.position.length;
      const gravity =
        distance > 0
          ? detachedStage.position.multiplyScalar(
              -planet.mu / (distance * distance * distance),
            )
          : new Vector3();
      detachedStage.velocity = detachedStage.velocity.add(
        gravity.multiplyScalar(deltaSeconds),
      );
      detachedStage.position = detachedStage.position.add(
        detachedStage.velocity.multiplyScalar(deltaSeconds),
      );
      detachedStage.ageSeconds += deltaSeconds;
    }
  }

  private updateReentryHeating(rocket: Rocket, planet: Planet): void {
    const altitude = Math.max(0, rocket.position.length - planet.radius);
    const densityRatio =
      planet.getAtmosphericDensity(altitude) /
      EARTH_SURFACE_AIR_DENSITY_KG_M3;
    const speedFactor = Math.max(0, (rocket.velocity.length - 180) / 1_500);
    rocket.reentryHeat = Math.min(1, densityRatio * speedFactor);
  }

  private resolveSurfaceCollision(rocket: Rocket, planet: Planet): void {
    const radialDirection = rocket.position.normalized();
    const supportHeight =
      (rocket.height / 2) * Math.abs(rocket.orientation.dot(radialDirection));
    const minimumRadius = planet.radius + supportHeight;
    const currentRadius = rocket.position.length;

    if (currentRadius >= minimumRadius) return;

    rocket.position = radialDirection.multiplyScalar(minimumRadius);
    const radialSpeed = rocket.velocity.dot(radialDirection);
    if (radialSpeed < 0) {
      rocket.velocity = rocket.velocity.subtract(
        radialDirection.multiplyScalar(radialSpeed),
      );
    }
  }

  public getOrbitalSpeed(rocket: Rocket): number {
    const radialDirection = rocket.position.normalized();
    return rocket.velocity
      .subtract(radialDirection.multiplyScalar(rocket.velocity.dot(radialDirection)))
      .length;
  }

  public getVerticalSpeed(rocket: Rocket): number {
    return rocket.velocity.dot(rocket.position.normalized());
  }

  public getAltitude(rocket: Rocket, planet: Planet): number {
    return Math.max(
      0,
      rocket.position.length - planet.radius - rocket.height / 2,
    );
  }
}
