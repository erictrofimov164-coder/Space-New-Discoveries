import { Vector3 } from './Vector3';

export interface OrbitMarker {
  position: Vector3;
  altitude: number;
}

export interface OrbitPrediction {
  kind: 'elliptic' | 'hyperbolic' | 'parabolic' | 'radial';
  points: Vector3[];
  apoapsis: OrbitMarker | null;
  periapsis: OrbitMarker | null;
  maxRadius: number;
}

const TRAJECTORY_SAMPLES = 240;
const ECCENTRICITY_EPSILON = 1e-7;
const MIN_ANGULAR_MOMENTUM = 1e-8;

export class OrbitCalculator {
  public calculate(
    position: Vector3,
    velocity: Vector3,
    gravitationalParameter: number,
    planetRadius: number,
  ): OrbitPrediction {
    const radius = position.length;
    const angularMomentum = position.cross(velocity);
    const angularMomentumMagnitude = angularMomentum.length;

    if (
      radius <= 0 ||
      gravitationalParameter <= 0 ||
      angularMomentumMagnitude <= MIN_ANGULAR_MOMENTUM
    ) {
      return this.emptyPrediction();
    }

    const eccentricityVector = velocity
      .cross(angularMomentum)
      .multiplyScalar(1 / gravitationalParameter)
      .subtract(position.multiplyScalar(1 / radius));
    const eccentricity = eccentricityVector.length;
    const semiLatusRectum =
      (angularMomentumMagnitude * angularMomentumMagnitude) /
      gravitationalParameter;
    const planeNormal = angularMomentum.multiplyScalar(
      1 / angularMomentumMagnitude,
    );
    const periapsisAxis =
      eccentricity > ECCENTRICITY_EPSILON
        ? eccentricityVector.multiplyScalar(1 / eccentricity)
        : position.multiplyScalar(1 / radius);
    const transverseAxis = planeNormal.cross(periapsisAxis).normalized();

    if (transverseAxis.lengthSquared === 0) return this.emptyPrediction();

    const kind =
      eccentricity < 1 - ECCENTRICITY_EPSILON
        ? 'elliptic'
        : eccentricity > 1 + ECCENTRICITY_EPSILON
          ? 'hyperbolic'
          : 'parabolic';
    const periapsisRadius = semiLatusRectum / (1 + eccentricity);
    const points = this.sampleTrajectory(
      kind,
      eccentricity,
      semiLatusRectum,
      periapsisAxis,
      transverseAxis,
      Math.max(planetRadius * 8, radius * 6, periapsisRadius * 12),
    );
    const apoapsisRadius =
      kind === 'elliptic'
        ? semiLatusRectum / (1 - eccentricity)
        : null;

    return {
      kind,
      points,
      periapsis: this.createMarker(periapsisAxis, periapsisRadius, planetRadius),
      apoapsis: apoapsisRadius
        ? this.createMarker(
            periapsisAxis.multiplyScalar(-1),
            apoapsisRadius,
            planetRadius,
          )
        : null,
      maxRadius: points.reduce(
        (maximum, point) => Math.max(maximum, point.length),
        planetRadius,
      ),
    };
  }

  private sampleTrajectory(
    kind: OrbitPrediction['kind'],
    eccentricity: number,
    semiLatusRectum: number,
    periapsisAxis: Vector3,
    transverseAxis: Vector3,
    maxRadius: number,
  ): Vector3[] {
    let startAnomaly = 0;
    let endAnomaly = Math.PI * 2;
    if (kind !== 'elliptic') {
      const maximumCosine =
        (semiLatusRectum / maxRadius - 1) / eccentricity;
      const extent = Math.acos(Math.max(-1, Math.min(1, maximumCosine)));
      startAnomaly = -extent;
      endAnomaly = extent;
    }

    const points: Vector3[] = [];
    for (let index = 0; index <= TRAJECTORY_SAMPLES; index += 1) {
      const anomaly =
        startAnomaly +
        ((endAnomaly - startAnomaly) * index) / TRAJECTORY_SAMPLES;
      const denominator = 1 + eccentricity * Math.cos(anomaly);
      if (denominator <= 0) continue;

      const orbitalRadius = semiLatusRectum / denominator;
      points.push(
        periapsisAxis
          .multiplyScalar(Math.cos(anomaly) * orbitalRadius)
          .add(
            transverseAxis.multiplyScalar(Math.sin(anomaly) * orbitalRadius),
          ),
      );
    }
    return points;
  }

  private createMarker(
    direction: Vector3,
    orbitalRadius: number,
    planetRadius: number,
  ): OrbitMarker {
    const visibleRadius = Math.max(orbitalRadius, planetRadius + 25);
    return {
      position: direction.multiplyScalar(visibleRadius),
      altitude: Math.max(0, orbitalRadius - planetRadius),
    };
  }

  private emptyPrediction(): OrbitPrediction {
    return {
      kind: 'radial',
      points: [],
      apoapsis: null,
      periapsis: null,
      maxRadius: 0,
    };
  }
}
