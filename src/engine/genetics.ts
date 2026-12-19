import { SeededRandom } from './prng';
import {
  BiomeType,
  Entity,
  OrganismGenes,
  RegionalTraitSummary,
  SexType,
  SpeciesDefinition,
  TraitHistoryPoint,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Generate natural starting genes for a wild organism adapted gently to its spawn biome */
export function createWildGenes(
  rng: SeededRandom,
  def: SpeciesDefinition,
  biome: BiomeType,
  lineageId: string
): OrganismGenes {
  const coldBias =
    biome === BiomeType.Mountain || biome === BiomeType.SnowPeak
      ? 2.2
      : biome === BiomeType.Desert
        ? -2.2
        : 0;
  const speedBias = biome === BiomeType.Desert ? 0.04 : 0;

  return {
    speedMult: clamp(1 + speedBias + rng.range(-0.14, 0.14), 0.65, 1.45),
    sizeMult: clamp(1 + rng.range(-0.12, 0.12), 0.7, 1.4),
    metabolismMult: clamp(1 + rng.range(-0.1, 0.1), 0.7, 1.35),
    senseMult: clamp(1 + rng.range(-0.12, 0.12), 0.7, 1.4),
    fertilityMult: clamp(1 + rng.range(-0.14, 0.14), 0.65, 1.45),
    coldTolerance: clamp(coldBias + rng.range(-2.2, 2.2), -7, 7),
    coatHueShift: clamp(rng.range(-10, 10) + (coldBias * 1.5), -24, 24),
    lineageId,
  };
}

export function assignSex(rng: SeededRandom, def: SpeciesDefinition): SexType {
  if (def.id === 'beetle') return 'asexual';
  return rng.next() < 0.5 ? 'male' : 'female';
}

/** Compute effective max HP for an individual including size gene */
export function getEffectiveMaxHealth(def: SpeciesDefinition, genes: OrganismGenes): number {
  return Math.round(def.maxHealth * (0.55 + genes.sizeMult * 0.45));
}

/** Compute effective movement speed in tiles/sec for an individual */
export function getEffectiveSpeed(def: SpeciesDefinition, genes: OrganismGenes): number {
  return def.speed * genes.speedMult;
}

/** Compute effective sensing radius in tiles for an individual */
export function getEffectiveSenseRadius(def: SpeciesDefinition, genes: OrganismGenes): number {
  return def.senseRadius * genes.senseMult;
}

/**
 * Metabolic cost multiplier reflecting natural-selection trade-offs:
 * larger bodies, higher speed, and keener senses cost more energy/food.
 */
export function getMetabolicTradeoff(genes: OrganismGenes): number {
  return (
    genes.metabolismMult *
    (0.62 + genes.sizeMult * 0.38) *
    (0.75 + genes.speedMult * 0.25) *
    (0.88 + genes.senseMult * 0.12)
  );
}

/** Inherit traits from two parents (or one if asexual) with small bounded mutations */
export function inheritGenes(
  rng: SeededRandom,
  parentA: OrganismGenes,
  parentB: OrganismGenes | null,
  mutationRate = 0.26,
  mutationScale = 0.085
): OrganismGenes {
  const mix = (a: number, b: number, min: number, max: number, scale = mutationScale): number => {
    const w = rng.range(0.32, 0.68);
    let val = parentB ? a * w + b * (1 - w) : a;
    if (rng.next() < mutationRate) {
      val += (rng.next() + rng.next() - 1) * scale * 2;
    }
    return clamp(Math.round(val * 1000) / 1000, min, max);
  };

  const b = parentB ?? parentA;
  return {
    speedMult: mix(parentA.speedMult, b.speedMult, 0.65, 1.45),
    sizeMult: mix(parentA.sizeMult, b.sizeMult, 0.7, 1.4),
    metabolismMult: mix(parentA.metabolismMult, b.metabolismMult, 0.7, 1.35, 0.065),
    senseMult: mix(parentA.senseMult, b.senseMult, 0.7, 1.4),
    fertilityMult: mix(parentA.fertilityMult, b.fertilityMult, 0.65, 1.45),
    coldTolerance: mix(parentA.coldTolerance, b.coldTolerance, -7, 7, 1.4),
    coatHueShift: mix(parentA.coatHueShift, b.coatHueShift, -24, 24, 4.2),
    lineageId: parentA.lineageId,
  };
}

/** Compute snapshot of average evolved traits per species for evolution graphs */
export function computeTraitSnapshot(
  day: number,
  entities: readonly Entity[]
): TraitHistoryPoint {
  const acc = new Map<
    string,
    { n: number; speed: number; size: number; sense: number; fert: number; cold: number; gen: number }
  >();

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e.genes) continue;
    let entry = acc.get(e.speciesId);
    if (!entry) {
      entry = { n: 0, speed: 0, size: 0, sense: 0, fert: 0, cold: 0, gen: 0 };
      acc.set(e.speciesId, entry);
    }
    entry.n++;
    entry.speed += e.genes.speedMult;
    entry.size += e.genes.sizeMult;
    entry.sense += e.genes.senseMult;
    entry.fert += e.genes.fertilityMult;
    entry.cold += e.genes.coldTolerance;
    entry.gen += e.generation;
  }

  const bySpecies: TraitHistoryPoint['bySpecies'] = {};
  acc.forEach((v, spId) => {
    bySpecies[spId] = {
      count: v.n,
      avgSpeed: Math.round((v.speed / v.n) * 100) / 100,
      avgSize: Math.round((v.size / v.n) * 100) / 100,
      avgSense: Math.round((v.sense / v.n) * 100) / 100,
      avgFertility: Math.round((v.fert / v.n) * 100) / 100,
      avgColdTolerance: Math.round((v.cold / v.n) * 10) / 10,
      avgGeneration: Math.round((v.gen / v.n) * 10) / 10,
    };
  });

  return { day, bySpecies };
}

/**
 * Group individuals of the same species across map regions (Western/Eastern x North/South)
 * so players can observe divergent local evolution in real time.
 */
export function computeRegionalDivergence(
  entities: readonly Entity[],
  worldW: number,
  worldH: number,
  speciesId: string
): RegionalTraitSummary[] {
  const halfW = worldW * 0.5;
  const halfH = worldH * 0.5;
  const buckets: Array<{
    regionId: string;
    label: string;
    n: number;
    speed: number;
    size: number;
    sense: number;
    cold: number;
    gen: number;
  }> = [
    { regionId: 'nw', label: 'Tây Bắc', n: 0, speed: 0, size: 0, sense: 0, cold: 0, gen: 0 },
    { regionId: 'ne', label: 'Đông Bắc', n: 0, speed: 0, size: 0, sense: 0, cold: 0, gen: 0 },
    { regionId: 'sw', label: 'Tây Nam', n: 0, speed: 0, size: 0, sense: 0, cold: 0, gen: 0 },
    { regionId: 'se', label: 'Đông Nam', n: 0, speed: 0, size: 0, sense: 0, cold: 0, gen: 0 },
  ];

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.speciesId !== speciesId || !e.genes) continue;
    const idx = (e.y >= halfH ? 2 : 0) + (e.x >= halfW ? 1 : 0);
    const b = buckets[idx];
    b.n++;
    b.speed += e.genes.speedMult;
    b.size += e.genes.sizeMult;
    b.sense += e.genes.senseMult;
    b.cold += e.genes.coldTolerance;
    b.gen += e.generation;
  }

  return buckets
    .filter((b) => b.n > 0)
    .map((b) => ({
      regionId: b.regionId,
      label: b.label,
      count: b.n,
      avgSpeed: Math.round((b.speed / b.n) * 100) / 100,
      avgSize: Math.round((b.size / b.n) * 100) / 100,
      avgSense: Math.round((b.sense / b.n) * 100) / 100,
      avgColdTolerance: Math.round((b.cold / b.n) * 10) / 10,
      avgGeneration: Math.round((b.gen / b.n) * 10) / 10,
    }));
}

/** Generate a fresh deterministic region lineage label from spawn position */
export function getRegionLineageId(x: number, y: number, w: number, h: number): string {
  const ew = x >= w * 0.5 ? 'E' : 'W';
  const ns = y >= h * 0.5 ? 'S' : 'N';
  return `${ns}${ew}`;
}
