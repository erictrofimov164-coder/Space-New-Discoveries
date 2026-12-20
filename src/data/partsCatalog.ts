export type PartCategory =
  | 'Command'
  | 'FuelTank'
  | 'Engine'
  | 'Decoupler'
  | 'Aero';

export interface PartDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: PartCategory;
  readonly mass: number;
  readonly height: number;
  readonly radius: number;
  readonly color: number;
  readonly thrust?: number;
  readonly isp?: number;
  readonly fuelCapacity?: number;
}

export const PART_CATEGORIES: readonly PartCategory[] = [
  'Command',
  'FuelTank',
  'Engine',
  'Decoupler',
  'Aero',
];

export const PARTS_CATALOG: readonly PartDefinition[] = [
  {
    id: 'command-capsule',
    name: 'Command Capsule',
    category: 'Command',
    mass: 1_200,
    height: 3.25,
    radius: 1.15,
    color: 0xe7a94e,
  },
  {
    id: 'nose-cone',
    name: 'Nose Cone',
    category: 'Aero',
    mass: 180,
    height: 2.5,
    radius: 1.2,
    color: 0xc65345,
  },
  {
    id: 'small-fuel-tank',
    name: 'Small Fuel Tank',
    category: 'FuelTank',
    mass: 520,
    height: 4.25,
    radius: 1.08,
    color: 0xd8e0e8,
    fuelCapacity: 4_000,
  },
  {
    id: 'large-fuel-tank',
    name: 'Large Fuel Tank',
    category: 'FuelTank',
    mass: 1_650,
    height: 7.75,
    radius: 1.48,
    color: 0xbfcbd5,
    fuelCapacity: 15_000,
  },
  {
    id: 'titan-engine',
    name: 'Titan Atmospheric Engine',
    category: 'Engine',
    mass: 920,
    height: 3,
    radius: 1.35,
    color: 0xc75b40,
    thrust: 600_000,
    isp: 300,
  },
  {
    id: 'valiant-engine',
    name: 'Valiant Vacuum Engine',
    category: 'Engine',
    mass: 540,
    height: 2.75,
    radius: 0.94,
    color: 0x7d91a8,
    thrust: 180_000,
    isp: 360,
  },
  {
    id: 'interstage-decoupler',
    name: 'Interstage Decoupler',
    category: 'Decoupler',
    mass: 140,
    height: 0.75,
    radius: 1.58,
    color: 0xe9a64a,
  },
  {
    id: 'stability-fin',
    name: 'Stability Fin',
    category: 'Aero',
    mass: 120,
    height: 1.75,
    radius: 2.15,
    color: 0xb64c3c,
  },
];

const partsById = new Map(PARTS_CATALOG.map((part) => [part.id, part]));

export function getPartDefinition(partId: string): PartDefinition {
  const definition = partsById.get(partId);
  if (!definition) throw new Error(`Unknown rocket part: ${partId}`);
  return definition;
}
