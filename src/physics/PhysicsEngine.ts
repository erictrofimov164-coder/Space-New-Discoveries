import {
  FIXED_TIMESTEP_SECONDS,
  MAX_FRAME_DELTA_SECONDS,
  STANDARD_GRAVITY,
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

  public step(frameDeltaSeconds: number, rocket: Rocket, planet: Planet): void {
    const safeDelta = Math.min(
      Math.max(frameDeltaSeconds, 0),
      MAX_FRAME_DELTA_SECONDS,
    );
    this.accumulator += safeDelta;

    while (this.accumulator >= FIXED_TIMESTEP_SECONDS) {
      rocket.updateAttitude(FIXED_TIMESTEP_SECONDS);
      this.integrate(rocket, planet, FIXED_TIMESTEP_SECONDS);
      this.consumeFuel(rocket, FIXED_TIMESTEP_SECONDS);
      this.resolveSurfaceCollision(rocket, planet);
      this.accumulator -= FIXED_TIMESTEP_SECONDS;
      this.elapsedSeconds += FIXED_TIMESTEP_SECONDS;
    }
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

    return {
      position: state.velocity,
      velocity: gravity.add(thrustAcceleration),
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
    rocket.fuelMass = Math.max(0, rocket.fuelMass - massFlowRate * deltaSeconds);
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
