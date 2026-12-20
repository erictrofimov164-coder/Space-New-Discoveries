import { getPartDefinition } from '../data/partsCatalog';
import type { PartDefinition } from '../data/partsCatalog';

export interface RocketPartInstance {
  readonly instanceId: number;
  readonly partId: string;
  readonly y: number;
  readonly stageIndex: number;
}

export interface RocketStage {
  readonly name: string;
  readonly parts: readonly RocketPartInstance[];
  readonly dryMass: number;
  readonly maxFuel: number;
  readonly maxThrust: number;
  readonly specificImpulse: number;
  readonly dragCoefficient: number;
  readonly dragArea: number;
  readonly geometryCenterY: number;
  readonly bottomY: number;
  readonly topY: number;
}

export interface RocketDesign {
  readonly parts: readonly RocketPartInstance[];
  readonly stages: readonly RocketStage[];
  readonly height: number;
  readonly centerY: number;
}

interface StagePart {
  readonly part: PartDefinition;
  readonly instance: RocketPartInstance;
}

export function createRocketDesign(
  partIds: readonly string[],
): RocketDesign {
  if (partIds.length === 0) {
    throw new Error('A rocket must contain at least one part.');
  }

  const totalHeight = partIds.reduce(
    (height, partId) => height + getPartDefinition(partId).height,
    0,
  );
  const instances: RocketPartInstance[] = [];
  let cursor = totalHeight;
  for (let index = 0; index < partIds.length; index += 1) {
    const definition = getPartDefinition(partIds[index]);
    instances.push({
      instanceId: index,
      partId: definition.id,
      y: cursor - definition.height / 2,
      stageIndex: 0,
    });
    cursor -= definition.height;
  }

  const bottomUp = [...instances].reverse();
  const groupedParts: StagePart[][] = [[]];
  for (const instance of bottomUp) {
    const part = getPartDefinition(instance.partId);
    if (part.category === 'Decoupler') {
      groupedParts[groupedParts.length - 1].push({ part, instance });
      groupedParts.push([]);
    } else {
      groupedParts[groupedParts.length - 1].push({ part, instance });
    }
  }

  const populatedGroups = groupedParts.filter((group) => group.length > 0);
  const stages = populatedGroups.map((group, stageIndex) => {
    const stageParts = group.map(({ instance }) => ({
      ...instance,
      stageIndex,
    }));
    const physicalParts = group;
    const engineParts = physicalParts.filter(
      ({ part }) => part.category === 'Engine',
    );
    const dryMass = physicalParts.reduce((mass, { part }) => mass + part.mass, 0);
    const maxFuel = physicalParts.reduce(
      (fuel, { part }) => fuel + (part.fuelCapacity ?? 0),
      0,
    );
    const maxThrust = engineParts.reduce(
      (thrust, { part }) => thrust + (part.thrust ?? 0),
      0,
    );
    const specificImpulse =
      maxThrust > 0
        ? engineParts.reduce(
            (impulse, { part }) =>
              impulse + (part.isp ?? 0) * (part.thrust ?? 0),
            0,
          ) / maxThrust
        : 300;
    const bottomY = Math.min(
      ...physicalParts.map(({ part, instance }) => instance.y - part.height / 2),
    );
    const topY = Math.max(
      ...physicalParts.map(({ part, instance }) => instance.y + part.height / 2),
    );
    const dragArea = Math.PI *
      Math.max(...physicalParts.map(({ part }) => part.radius), 0.1) ** 2;

    return {
      name: `Stage ${stageIndex + 1}`,
      parts: stageParts,
      dryMass,
      maxFuel,
      maxThrust,
      specificImpulse,
      dragCoefficient: 0.42,
      dragArea,
      geometryCenterY: physicalParts.length > 0 ? (bottomY + topY) / 2 : 0,
      bottomY: physicalParts.length > 0 ? bottomY : 0,
      topY: physicalParts.length > 0 ? topY : 0,
    } satisfies RocketStage;
  });

  const stagesByPartId = new Map<number, number>();
  for (const [stageIndex, stage] of stages.entries()) {
    for (const part of stage.parts) {
      stagesByPartId.set(part.instanceId, stageIndex);
    }
  }

  return {
    parts: instances.map((instance) => ({
      ...instance,
      stageIndex: stagesByPartId.get(instance.instanceId) ?? 0,
    })),
    stages,
    height: totalHeight,
    centerY: totalHeight / 2,
  };
}

export const DEFAULT_ROCKET_PART_IDS = [
  'command-capsule',
  'small-fuel-tank',
  'valiant-engine',
  'interstage-decoupler',
  'large-fuel-tank',
  'titan-engine',
] as const;

export function createDefaultRocketDesign(): RocketDesign {
  return createRocketDesign(DEFAULT_ROCKET_PART_IDS);
}
