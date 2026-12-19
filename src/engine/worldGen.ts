import { fbm2D, SeededRandom } from './prng';
import {
  assignSex,
  createWildGenes,
  getEffectiveMaxHealth,
  getEffectiveSpeed,
  getRegionLineageId,
} from './genetics';
import {
  BiomeType,
  CreatureState,
  DietGroup,
  Entity,
  isFreshWaterBiome,
  isWalkableBiome,
  isWaterBiome,
  WorldDensityPreset,
} from './types';
import { speciesRegistry } from './speciesRegistry';

export interface GeneratedWorldBuffers {
  width: number;
  height: number;
  biomes: Uint8Array;
  elevation: Float32Array;
  moisture: Float32Array;
  fertility: Float32Array;
  baseTemp: Float32Array;
  plantIndex: Uint8Array; // 0 = none, 1..N maps into plantSpeciesList
  plantGrowth: Float32Array;
  plantHealth: Float32Array;
  mushroomGrowth: Float32Array;
  plantSpeciesList: string[];
  entities: Entity[];
  nextEntityId: number;
}

export function generateWorld(
  width: number,
  height: number,
  seed: number,
  densityPreset: WorldDensityPreset = 'balanced'
): GeneratedWorldBuffers {
  const size = width * height;
  const rng = new SeededRandom(seed);

  const biomes = new Uint8Array(size);
  const elevation = new Float32Array(size);
  const moisture = new Float32Array(size);
  const fertility = new Float32Array(size);
  const baseTemp = new Float32Array(size);
  const plantIndex = new Uint8Array(size);
  const plantGrowth = new Float32Array(size);
  const plantHealth = new Float32Array(size);
  const mushroomGrowth = new Float32Array(size);

  const plantSpeciesList = speciesRegistry.getPlants().map((s) => s.id);
  const plantIdToIdx = new Map<string, number>();
  plantSpeciesList.forEach((id, i) => plantIdToIdx.set(id, i + 1));

  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const scale = 1 / Math.max(20, Math.min(width, height) * 0.28);

  // 1. Elevation, raw moisture & regional temperature
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const nx = (x - cx) / cx;
      const ny = (y - cy) / cy;
      const dist = Math.sqrt(nx * nx + ny * ny);

      const nElev = fbm2D(x * scale, y * scale, seed + 17, 5);
      // Smooth island shaping with ocean ring
      const radialFalloff = Math.pow(Math.max(0, 1 - dist * 0.88), 0.72);
      const warp = fbm2D(x * scale * 0.65, y * scale * 0.65, seed + 53, 2) * 0.16 - 0.08;
      let elev = nElev * 0.78 + radialFalloff * 0.56 - 0.24 + warp;
      // Guarantee deep ocean border
      if (x <= 1 || y <= 1 || x >= width - 2 || y >= height - 2) {
        elev = Math.min(elev, 0.14);
      } else if (dist > 0.96) {
        elev -= (dist - 0.96) * 0.8;
      }
      elevation[i] = Math.max(0, Math.min(1, elev));

      // Moisture & temperature bands so desert, forest, meadow & mountain all appear reliably
      const nMoist = fbm2D(x * scale * 0.9, y * scale * 0.9, seed + 193, 4);
      const nTemp = fbm2D(x * scale * 0.65, y * scale * 0.65, seed + 431, 3);
      moisture[i] = Math.max(0, Math.min(1, nMoist * 0.85 + 0.12));

      // Latitude bias + noise so warm desert pocket & cool peaks coexist nicely
      const latWarmth = 1 - Math.abs(ny) * 0.35;
      baseTemp[i] = Math.round((latWarmth * 12 + nTemp * 22 - 12 - Math.max(0, elev - 0.55) * 32) * 10) / 10;
    }
  }

  // 2. Initial biome assignment (before rivers)
  for (let i = 0; i < size; i++) {
    const e = elevation[i];
    const m = moisture[i];
    const t = baseTemp[i];

    if (e < 0.22) biomes[i] = BiomeType.OceanDeep;
    else if (e < 0.31) biomes[i] = BiomeType.OceanShallow;
    else if (e < 0.35) biomes[i] = BiomeType.Beach;
    else if (e > 0.83) biomes[i] = BiomeType.SnowPeak;
    else if (e > 0.72) biomes[i] = BiomeType.Mountain;
    else if (m < 0.36 && t > 2.5) biomes[i] = BiomeType.Desert;
    else if (m > 0.54) biomes[i] = BiomeType.Forest;
    else biomes[i] = BiomeType.Meadow;
  }

  // 3. Guarantee inland freshwater lakes in low basins
  const lakeTarget = Math.max(2, Math.floor((width * height) / 1800));
  let lakesPlaced = 0;
  for (let attempt = 0; attempt < 260 && lakesPlaced < lakeTarget; attempt++) {
    const lx = rng.int(Math.floor(width * 0.22), Math.floor(width * 0.78));
    const ly = rng.int(Math.floor(height * 0.22), Math.floor(height * 0.78));
    const idx = ly * width + lx;
    if (elevation[idx] < 0.38 || elevation[idx] > 0.64) continue;
    const rx = rng.int(2, 4);
    const ry = rng.int(2, 4);
    let tooCloseToOcean = false;
    for (let dy = -ry - 2; dy <= ry + 2 && !tooCloseToOcean; dy++) {
      for (let dx = -rx - 2; dx <= rx + 2; dx++) {
        const px = lx + dx;
        const py = ly + dy;
        if (px < 0 || py < 0 || px >= width || py >= height) {
          tooCloseToOcean = true;
          break;
        }
        const b = biomes[py * width + px];
        if (b === BiomeType.OceanDeep || b === BiomeType.OceanShallow) {
          tooCloseToOcean = true;
          break;
        }
      }
    }
    if (tooCloseToOcean) continue;

    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + rng.range(-0.18, 0.18);
        if (d <= 0.92) {
          const p = (ly + dy) * width + (lx + dx);
          biomes[p] = BiomeType.Lake;
          elevation[p] = Math.min(elevation[p], 0.33);
          moisture[p] = 1;
        }
      }
    }
    lakesPlaced++;
  }

  // 4. Carve winding rivers flowing downhill from mountains/highlands to ocean/lake
  const riverTarget = Math.max(2, Math.floor((width + height) / 48));
  let riversCarved = 0;
  for (let attempt = 0; attempt < 220 && riversCarved < riverTarget; attempt++) {
    let rx = rng.int(Math.floor(width * 0.2), Math.floor(width * 0.8));
    let ry = rng.int(Math.floor(height * 0.2), Math.floor(height * 0.8));
    if (elevation[ry * width + rx] < 0.6) continue;

    const path: number[] = [];
    const visited = new Set<number>();
    let reachedWater = false;

    for (let step = 0; step < width + height; step++) {
      const idx = ry * width + rx;
      if (visited.has(idx)) break;
      visited.add(idx);
      path.push(idx);

      const curB = biomes[idx];
      if (step > 4 && (curB === BiomeType.OceanShallow || curB === BiomeType.OceanDeep || curB === BiomeType.Lake || curB === BiomeType.River)) {
        reachedWater = true;
        break;
      }

      // Steer downhill with slight meandering
      let bestX = rx;
      let bestY = ry;
      let bestScore = Infinity;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of dirs) {
        const nx = rx + dx;
        const ny = ry + dy;
        if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
        const ni = ny * width + nx;
        if (visited.has(ni)) continue;
        const score = elevation[ni] + rng.range(-0.04, 0.04);
        if (score < bestScore) {
          bestScore = score;
          bestX = nx;
          bestY = ny;
        }
      }
      if (bestX === rx && bestY === ry) break;
      rx = bestX;
      ry = bestY;
    }

    if (reachedWater && path.length >= 8) {
      for (const p of path) {
        const b = biomes[p];
        if (b !== BiomeType.OceanDeep && b !== BiomeType.OceanShallow && b !== BiomeType.Lake) {
          biomes[p] = BiomeType.River;
          elevation[p] = Math.min(elevation[p], 0.34);
          moisture[p] = 1;
        }
      }
      riversCarved++;
    }
  }

  // 5. Ensure at least one visible desert & mountain region on smaller worlds
  let desertCount = 0;
  let forestCount = 0;
  let meadowCount = 0;
  let mountainCount = 0;
  for (let i = 0; i < size; i++) {
    if (biomes[i] === BiomeType.Desert) desertCount++;
    else if (biomes[i] === BiomeType.Forest) forestCount++;
    else if (biomes[i] === BiomeType.Meadow) meadowCount++;
    else if (biomes[i] === BiomeType.Mountain) mountainCount++;
  }
  if (desertCount < 16) {
    // Carve a warm dry desert pocket away from rivers/lakes
    const dx0 = Math.floor(width * rng.range(0.55, 0.72));
    const dy0 = Math.floor(height * rng.range(0.55, 0.72));
    for (let y = dy0 - 5; y <= dy0 + 5; y++) {
      for (let x = dx0 - 6; x <= dx0 + 6; x++) {
        if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) continue;
        const d = ((x - dx0) / 6) ** 2 + ((y - dy0) / 5) ** 2;
        if (d <= 0.9 + rng.range(-0.2, 0.2)) {
          const i = y * width + x;
          if (!isWaterBiome(biomes[i])) {
            biomes[i] = BiomeType.Desert;
            moisture[i] = rng.range(0.08, 0.24);
            baseTemp[i] = Math.max(baseTemp[i], 10);
          }
        }
      }
    }
  }
  if (forestCount < 20 || meadowCount < 20) {
    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        const i = y * width + x;
        if (biomes[i] === BiomeType.Beach && elevation[i] > 0.34) {
          biomes[i] = rng.next() > 0.5 ? BiomeType.Meadow : BiomeType.Forest;
        }
      }
    }
  }
  if (mountainCount < 8) {
    const mx0 = Math.floor(width * rng.range(0.28, 0.44));
    const my0 = Math.floor(height * rng.range(0.24, 0.38));
    for (let y = my0 - 4; y <= my0 + 4; y++) {
      for (let x = mx0 - 4; x <= mx0 + 4; x++) {
        if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) continue;
        const d = Math.hypot(x - mx0, y - my0);
        const i = y * width + x;
        if (d < 1.6) {
          biomes[i] = BiomeType.SnowPeak;
          elevation[i] = 0.88;
        } else if (d < 3.6 && !isFreshWaterBiome(biomes[i])) {
          biomes[i] = BiomeType.Mountain;
          elevation[i] = 0.76;
        }
      }
    }
  }

  // 6. Spread groundwater moisture from rivers/lakes & compute soil fertility
  const moistCopy = new Float32Array(moisture);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (isWaterBiome(biomes[i])) {
        moisture[i] = 1;
        fertility[i] = 0.4;
        continue;
      }
      let freshBoost = 0;
      let seaBoost = 0;
      for (let dy = -4; dy <= 4; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -4; dx <= 4; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nb = biomes[ny * width + nx];
          const d = Math.hypot(dx, dy);
          if (isFreshWaterBiome(nb) && d <= 4) {
            freshBoost = Math.max(freshBoost, (1 - d / 4.5) * 0.65);
          } else if (nb === BiomeType.OceanShallow && d <= 2.5) {
            seaBoost = Math.max(seaBoost, (1 - d / 3) * 0.25);
          }
        }
      }
      const m = Math.min(1, moistCopy[i] * 0.72 + freshBoost + seaBoost);
      moisture[i] = biomes[i] === BiomeType.Desert ? Math.min(0.28, m * 0.42) : m;

      if (biomes[i] === BiomeType.Forest) fertility[i] = rng.range(0.68, 0.94);
      else if (biomes[i] === BiomeType.Meadow) fertility[i] = rng.range(0.56, 0.86);
      else if (biomes[i] === BiomeType.Beach) fertility[i] = rng.range(0.18, 0.34);
      else if (biomes[i] === BiomeType.Desert) fertility[i] = rng.range(0.12, 0.28);
      else if (biomes[i] === BiomeType.Mountain) fertility[i] = rng.range(0.25, 0.52);
      else fertility[i] = 0.1;
    }
  }

  // 7. Seed initial plants & mushrooms across appropriate biomes
  const idxGrass = plantIdToIdx.get('grass') ?? 1;
  const idxBush = plantIdToIdx.get('bush') ?? 2;
  const idxOak = plantIdToIdx.get('oak') ?? 3;
  const idxPine = plantIdToIdx.get('pine') ?? 4;
  const idxCactus = plantIdToIdx.get('cactus') ?? 5;

  for (let i = 0; i < size; i++) {
    const b = biomes[i];
    const m = moisture[i];
    const r = rng.next();

    if (b === BiomeType.Forest) {
      if (r < 0.38) {
        plantIndex[i] = idxOak;
        plantGrowth[i] = rng.range(0.55, 1);
      } else if (r < 0.52) {
        plantIndex[i] = idxBush;
        plantGrowth[i] = rng.range(0.45, 0.95);
      } else if (r < 0.9) {
        plantIndex[i] = idxGrass;
        plantGrowth[i] = rng.range(0.5, 0.95);
      }
      plantHealth[i] = 0.95;
      if (m > 0.5 && rng.next() < 0.085) {
        mushroomGrowth[i] = rng.range(0.4, 0.95);
      }
    } else if (b === BiomeType.Meadow) {
      if (r < 0.12) {
        plantIndex[i] = idxBush;
        plantGrowth[i] = rng.range(0.45, 0.95);
      } else if (r < 0.155) {
        plantIndex[i] = idxOak;
        plantGrowth[i] = rng.range(0.55, 0.95);
      } else if (r < 0.86) {
        plantIndex[i] = idxGrass;
        plantGrowth[i] = rng.range(0.5, 1);
      }
      plantHealth[i] = 0.95;
      if (m > 0.58 && rng.next() < 0.025) {
        mushroomGrowth[i] = rng.range(0.3, 0.8);
      }
    } else if (b === BiomeType.Mountain) {
      if (r < 0.28) {
        plantIndex[i] = idxPine;
        plantGrowth[i] = rng.range(0.5, 1);
        plantHealth[i] = 0.92;
      } else if (r < 0.44) {
        plantIndex[i] = idxGrass;
        plantGrowth[i] = rng.range(0.3, 0.65);
        plantHealth[i] = 0.82;
      }
    } else if (b === BiomeType.Desert) {
      if (r < 0.075) {
        plantIndex[i] = idxCactus;
        plantGrowth[i] = rng.range(0.45, 1);
        plantHealth[i] = 0.95;
      }
    } else if (b === BiomeType.Beach && m > 0.42 && r < 0.18) {
      plantIndex[i] = idxGrass;
      plantGrowth[i] = rng.range(0.3, 0.65);
      plantHealth[i] = 0.78;
    }
  }

  // 8. Spawn balanced starting fauna scaled to world area & density preset
  const entities: Entity[] = [];
  let nextEntityId = 1;
  const areaFactor = (width * height) / (64 * 64);

  const densityTarget =
    densityPreset === 'large'
      ? 1060
      : densityPreset === 'dense'
        ? 540
        : Math.max(55, Math.round(53 * areaFactor));

  const ratios = [
    { id: 'rabbit', weight: 0.42 },
    { id: 'deer', weight: 0.19 },
    { id: 'boar', weight: 0.1 },
    { id: 'fox', weight: 0.05 },
    { id: 'wolf', weight: 0.03 },
    { id: 'beetle', weight: 0.21 },
  ];

  const spawnQuota: Array<{ id: string; count: number }> = ratios.map((r) => ({
    id: r.id,
    count: Math.max(3, Math.round(densityTarget * r.weight)),
  }));

  // Collect valid tiles by biome
  const validByBiome = new Map<BiomeType, number[]>();
  for (let i = 0; i < size; i++) {
    const b = biomes[i];
    if (!isWalkableBiome(b)) continue;
    let arr = validByBiome.get(b);
    if (!arr) {
      arr = [];
      validByBiome.set(b, arr);
    }
    arr.push(i);
  }

  for (const { id, count } of spawnQuota) {
    const def = speciesRegistry.get(id);
    if (!def || def.group === DietGroup.Plant || def.speed <= 0) continue;

    const candidates: number[] = [];
    for (const b of def.preferredBiomes) {
      const list = validByBiome.get(b);
      if (list) candidates.push(...list);
    }
    if (candidates.length === 0) {
      for (const b of def.allowedBiomes) {
        const list = validByBiome.get(b);
        if (list) candidates.push(...list);
      }
    }
    if (candidates.length === 0) continue;

    for (let n = 0; n < count; n++) {
      const idx = rng.pick(candidates);
      const tx = idx % width;
      const ty = Math.floor(idx / width);
      const ex = tx + rng.range(0.2, 0.8);
      const ey = ty + rng.range(0.2, 0.8);
      const lineageId = getRegionLineageId(ex, ey, width, height);
      const genes = createWildGenes(rng, def, biomes[idx] as BiomeType, lineageId);
      const maxHealth = getEffectiveMaxHealth(def, genes);
      const speed = getEffectiveSpeed(def, genes);

      entities.push({
        id: nextEntityId++,
        speciesId: def.id,
        x: ex,
        y: ey,
        vx: 0,
        vy: 0,
        targetX: tx + 0.5,
        targetY: ty + 0.5,
        facing: rng.next() > 0.5 ? 1 : -1,
        walkPhase: rng.range(0, Math.PI * 2),
        hunger: rng.range(0.08, 0.34),
        thirst: rng.range(0.08, 0.32),
        energy: rng.range(0.65, 1),
        health: maxHealth,
        maxHealth,
        speed,
        sex: assignSex(rng, def),
        fertilityTrait: genes.fertilityMult,
        offspringCount: 0,
        genes,
        ageDays: rng.range(0.5, def.maxAgeDays * 0.25),
        reproCooldown: rng.range(4, def.reproCooldownHours * 0.65),
        generation: 1,
        state: CreatureState.Wander,
        stateTimer: rng.range(1, 3),
        targetEntityId: null,
        targetCarcassId: null,
        eatFlash: 0,
        lodTier: 0,
      });
    }
  }

  return {
    width,
    height,
    biomes,
    elevation,
    moisture,
    fertility,
    baseTemp,
    plantIndex,
    plantGrowth,
    plantHealth,
    mushroomGrowth,
    plantSpeciesList,
    entities,
    nextEntityId,
  };
}
