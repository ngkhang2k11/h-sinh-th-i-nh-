import {
  advanceWeather,
  createInitialTimeState,
  SEASON_BASE_TEMP_OFFSET,
  SEASON_GROWTH_MULT,
  updateSolarAndTemp,
} from './environment';
import {
  assignSex,
  computeRegionalDivergence,
  computeTraitSnapshot,
  createWildGenes,
  getEffectiveMaxHealth,
  getEffectiveSenseRadius,
  getEffectiveSpeed,
  getMetabolicTradeoff,
  getRegionLineageId,
  inheritGenes,
} from './genetics';
import { fbm2D, SeededRandom } from './prng';
import { speciesRegistry } from './speciesRegistry';
import {
  createInitialCognition,
  getToolGatherBonus,
  inheritCognition,
  learnFromPeer,
  rememberLocation,
  TribeSystem,
} from './tribes';
import {
  BiomeType,
  Carcass,
  CIV_STAGE_ORDER,
  CivilizationStage,
  CreatureState,
  DietGroup,
  EcosystemStats,
  Entity,
  ExtinctionEvent,
  GameMode,
  isFreshWaterBiome,
  isWalkableBiome,
  isWaterBiome,
  PopulationSnapshot,
  RegionalTraitSummary,
  SAVE_SCHEMA_VERSION,
  SerializedWorld,
  TerrainBrushType,
  TileReadout,
  TraitHistoryPoint,
  WeatherType,
  WorldDensityPreset,
  WorldHistoryEvent,
  WorldHistoryKind,
  WorldTimeState,
} from './types';
import { generateWorld } from './worldGen';

export const SURVIVAL_COSTS = {
  rain: 12,
  fertile: 15,
  spawn: 25,
} as const;
export const SURVIVAL_ENERGY_MAX = 100;

/** Convert Uint8Array to base64 safely in both browser and Node */
function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice();
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

const SPATIAL_CELL = 6;
const MAX_ENTITIES_CAP = 1550;
const MAX_CARCASSES_CAP = 260;
const MAX_HISTORY_POINTS = 120;
const MAX_TRAIT_HISTORY = 90;
/** Game hours advanced per real second at 1x speed */
export const GAME_HOURS_PER_SEC_1X = 0.55;

export class WorldEngine {
  public width: number;
  public height: number;
  public seed: number;
  public name: string;
  public densityPreset: WorldDensityPreset;

  public biomes: Uint8Array;
  public elevation: Float32Array;
  public moisture: Float32Array;
  public fertility: Float32Array;
  public baseTemp: Float32Array;
  public plantIndex: Uint8Array; // 0 = none, 1..N = index into plantSpeciesList
  public plantGrowth: Float32Array; // 0..1
  public plantHealth: Float32Array; // 0..1
  public mushroomGrowth: Float32Array; // 0..1
  public plantSpeciesList: string[];

  public entities: Entity[] = [];
  public carcasses: Carcass[] = [];
  public history: PopulationSnapshot[] = [];
  public traitHistory: TraitHistoryPoint[] = [];
  public extinctionLog: ExtinctionEvent[] = [];
  public worldHistory: WorldHistoryEvent[] = [];
  public tribeSystem = new TribeSystem();
  public time: WorldTimeState;
  public gameMode: GameMode = 'observer';
  public globalTempOffset = 0;
  public survivalEnergy = SURVIVAL_ENERGY_MAX;
  public worldVersion = 0;

  public births = 0;
  public deaths = 0;
  public decomposedCount = 0;
  public lodFull = 0;
  public lodMid = 0;
  public lodFast = 0;

  private rng: SeededRandom;
  private nextEntityId = 1;
  private nextCarcassId = 1;
  private nextHistoryId = 1;
  private tileCursor = 0;
  private lastSnapshotHour = -1;
  private lastTraitHour = -1;
  private spatialBuckets: Entity[][] = [];
  private spatialCols = 1;
  private spatialRows = 1;
  private seenFaunaSpecies = new Set<string>();
  private extinctSet = new Set<string>();
  private lastKnownCause = new Map<string, string>();

  // Camera LOD focus (center & half-radius in world tiles)
  private lodCenterX = 48;
  private lodCenterY = 32;
  private lodRadiusFull = 28;
  private lodRadiusMid = 52;

  /** Callback hooks for optional visual particle bursts in renderer */
  public onWorldEvent?: (event: {
    type: 'birth' | 'death' | 'rain' | 'decompose' | 'eat' | 'extinction' | 'tribe';
    x: number;
    y: number;
    color?: string;
    label?: string;
  }) => void;

  constructor(
    width = 96,
    height = 64,
    seed = 42071,
    name = 'Đảo Xanh',
    densityPreset: WorldDensityPreset = 'balanced'
  ) {
    this.width = width;
    this.height = height;
    this.seed = seed >>> 0;
    this.name = name;
    this.densityPreset = densityPreset;
    this.rng = new SeededRandom(this.seed ^ 0x9e3779b9);

    const gen = generateWorld(width, height, this.seed, densityPreset);
    this.biomes = gen.biomes;
    this.elevation = gen.elevation;
    this.moisture = gen.moisture;
    this.fertility = gen.fertility;
    this.baseTemp = gen.baseTemp;
    this.plantIndex = gen.plantIndex;
    this.plantGrowth = gen.plantGrowth;
    this.plantHealth = gen.plantHealth;
    this.mushroomGrowth = gen.mushroomGrowth;
    this.plantSpeciesList = gen.plantSpeciesList;
    this.entities = gen.entities;
    this.nextEntityId = gen.nextEntityId;
    this.lodCenterX = width * 0.5;
    this.lodCenterY = height * 0.5;
    this.initSpatialGrid();
    this.time = createInitialTimeState();

    this.seedInitialTribes();

    for (const e of this.entities) {
      this.seenFaunaSpecies.add(e.speciesId);
    }

    this.recordHistorySnapshot();
    this.recordTraitSnapshot();
  }

  /** Append a chronological milestone into unified World History */
  public addWorldHistory(
    kind: WorldHistoryKind,
    title: string,
    detail: string,
    x?: number,
    y?: number,
    color?: string
  ): void {
    this.worldHistory.unshift({
      id: this.nextHistoryId++,
      day: this.time.day,
      year: this.time.year,
      kind,
      title,
      detail,
      x,
      y,
      color,
    });
    if (this.worldHistory.length > 160) this.worldHistory.pop();
  }

  /** Seed 3–4 independent sapient tribes (folk & ape) on separate walkable pockets */
  private seedInitialTribes(): void {
    const tribeRng = new SeededRandom((this.seed ^ 0x517cc1b7) >>> 0);
    const plan: Array<{ speciesId: string; members: number; prefBiome: BiomeType }> =
      this.width >= 80
        ? [
            { speciesId: 'folk', members: 9, prefBiome: BiomeType.Meadow },
            { speciesId: 'folk', members: 8, prefBiome: BiomeType.Forest },
            { speciesId: 'ape', members: 8, prefBiome: BiomeType.Forest },
            { speciesId: 'ape', members: 7, prefBiome: BiomeType.Mountain },
          ]
        : [
            { speciesId: 'folk', members: 7, prefBiome: BiomeType.Meadow },
            { speciesId: 'folk', members: 6, prefBiome: BiomeType.Forest },
            { speciesId: 'ape', members: 6, prefBiome: BiomeType.Forest },
          ];

    const minSpacing = this.width >= 80 ? 18 : 12;
    const candidates: number[] = [];
    for (let y = 4; y < this.height - 4; y++) {
      for (let x = 4; x < this.width - 4; x++) {
        const b = this.biomes[y * this.width + x] as BiomeType;
        if (isWalkableBiome(b) && b !== BiomeType.Beach && b !== BiomeType.Desert) {
          candidates.push(y * this.width + x);
        }
      }
    }
    if (candidates.length === 0) return;

    for (const p of plan) {
      const def = speciesRegistry.get(p.speciesId);
      if (!def) continue;

      let chosenIdx = -1;
      for (let attempt = 0; attempt < 90; attempt++) {
        const idx = candidates[Math.floor(tribeRng.next() * candidates.length)];
        const tx = idx % this.width;
        const ty = Math.floor(idx / this.width);
        const b = this.biomes[idx] as BiomeType;
        if (attempt < 55 && b !== p.prefBiome) continue;
        const farEnough = this.tribeSystem.tribes.every(
          (t) => Math.hypot(t.homeX - (tx + 0.5), t.homeY - (ty + 0.5)) >= minSpacing
        );
        if (farEnough) {
          chosenIdx = idx;
          break;
        }
      }
      if (chosenIdx < 0) continue;

      const hx = (chosenIdx % this.width) + 0.5;
      const hy = Math.floor(chosenIdx / this.width) + 0.5;
      const tribe = this.tribeSystem.createTribe(tribeRng, def.id, hx, hy, this.time.day);
      this.addWorldHistory(
        'tribe_found',
        `Lập ${tribe.name}`,
        `${tribe.name} (${def.name}) hình thành tại (${Math.floor(hx)}, ${Math.floor(hy)}).`,
        hx,
        hy,
        tribe.color
      );
      const spawned: Entity[] = [];

      for (let m = 0; m < p.members; m++) {
        const ex = this.clampX(hx + tribeRng.range(-2.2, 2.2));
        const ey = this.clampY(hy + tribeRng.range(-2.2, 2.2));
        const lineageId = getRegionLineageId(ex, ey, this.width, this.height);
        const genes = createWildGenes(tribeRng, def, this.biomes[chosenIdx] as BiomeType, lineageId);
        const maxHealth = getEffectiveMaxHealth(def, genes);
        const cog = createInitialCognition(tribeRng, def.id, this.time.day, hx, hy);
        const member: Entity = {
          id: this.nextEntityId++,
          speciesId: def.id,
          x: ex,
          y: ey,
          vx: 0,
          vy: 0,
          targetX: hx,
          targetY: hy,
          facing: tribeRng.next() > 0.5 ? 1 : -1,
          walkPhase: tribeRng.range(0, Math.PI * 2),
          hunger: tribeRng.range(0.08, 0.25),
          thirst: tribeRng.range(0.08, 0.25),
          energy: tribeRng.range(0.7, 1),
          health: maxHealth,
          maxHealth,
          speed: getEffectiveSpeed(def, genes),
          sex: assignSex(tribeRng, def),
          fertilityTrait: genes.fertilityMult,
          offspringCount: 0,
          genes,
          ageDays: tribeRng.range(3, def.maxAgeDays * 0.45),
          reproCooldown: tribeRng.range(6, def.reproCooldownHours * 0.7),
          generation: 1,
          state: CreatureState.Gather,
          stateTimer: tribeRng.range(1, 3),
          targetEntityId: null,
          targetCarcassId: null,
          eatFlash: 0,
          lodTier: 0,
          tribeId: tribe.id,
          cognition: cog,
        };
        this.entities.push(member);
        spawned.push(member);
      }
      this.tribeSystem.assignRolesAndLeader(tribe, spawned, this.time.day);
    }
  }

  private initSpatialGrid(): void {
    this.spatialCols = Math.max(1, Math.ceil(this.width / SPATIAL_CELL));
    this.spatialRows = Math.max(1, Math.ceil(this.height / SPATIAL_CELL));
    const total = this.spatialCols * this.spatialRows;
    this.spatialBuckets = new Array(total);
    for (let i = 0; i < total; i++) {
      this.spatialBuckets[i] = [];
    }
  }

  /** Update camera region used by LOD simulation to prioritize visible organisms */
  public setLodFocus(centerX: number, centerY: number, fullRadius = 28): void {
    this.lodCenterX = centerX;
    this.lodCenterY = centerY;
    this.lodRadiusFull = Math.max(14, fullRadius);
    this.lodRadiusMid = Math.max(24, fullRadius * 1.55);
  }

  public getPlantSpeciesIdAt(index: number): string | null {
    const idx = this.plantIndex[index];
    if (idx === 0) return null;
    return this.plantSpeciesList[idx - 1] ?? null;
  }

  public getTileTemperature(index: number): number {
    const time = this.time;
    const diurnal = Math.sin(((time.hourOfDay - 8.5) / 24) * Math.PI * 2) * 5.2;
    let t = this.baseTemp[index] + SEASON_BASE_TEMP_OFFSET[time.season] + diurnal + this.globalTempOffset;
    if (time.weather === WeatherType.Rain) t -= 2.8;
    else if (time.weather === WeatherType.Snow) t -= 3.8;
    else if (time.weather === WeatherType.Heatwave) t += 6.2;
    if (this.biomes[index] === BiomeType.Forest && this.plantGrowth[index] > 0.5 && time.sunlight > 0.4) {
      t -= 2.1;
    }
    return Math.round(t * 10) / 10;
  }

  public getTileLight(index: number): number {
    let light = this.time.sunlight;
    if (this.biomes[index] === BiomeType.Forest && this.plantIndex[index] > 0 && this.plantGrowth[index] > 0.5) {
      light *= 0.78;
    }
    return Math.max(0.04, Math.min(1, light));
  }

  public getTileReadout(tx: number, ty: number): TileReadout | null {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return null;
    const i = ty * this.width + tx;
    const carcass =
      this.carcasses.find((c) => Math.floor(c.x) === tx && Math.floor(c.y) === ty) ?? null;

    return {
      tx,
      ty,
      biome: this.biomes[i] as BiomeType,
      elevation: this.elevation[i],
      moisture: this.moisture[i],
      fertility: this.fertility[i],
      temperature: this.getTileTemperature(i),
      light: this.getTileLight(i),
      plantSpeciesId: this.getPlantSpeciesIdAt(i),
      plantGrowth: this.plantGrowth[i],
      plantHealth: this.plantHealth[i],
      hasMushroom: this.mushroomGrowth[i] > 0.15,
      mushroomGrowth: this.mushroomGrowth[i],
      carcass,
    };
  }

  public getRegionalDivergence(speciesId: string): RegionalTraitSummary[] {
    return computeRegionalDivergence(this.entities, this.width, this.height, speciesId);
  }

  public ensurePlantSpeciesIndex(speciesId: string): number {
    const existing = this.plantSpeciesList.indexOf(speciesId);
    if (existing >= 0) return existing + 1;
    this.plantSpeciesList.push(speciesId);
    return this.plantSpeciesList.length;
  }

  /** Advance simulation by `simSeconds` (clamped realDt * timeSpeed) */
  public step(simSeconds: number): void {
    const dt = Math.min(simSeconds, 0.25);
    if (dt <= 0) return;

    const deltaHours = dt * GAME_HOURS_PER_SEC_1X;
    this.time.tick++;
    this.time.totalHours += deltaHours;

    // Gentle intervention budget recharge in Survival Mode (+8 / game day)
    if (this.gameMode === 'survival' && this.survivalEnergy < SURVIVAL_ENERGY_MAX) {
      this.survivalEnergy = Math.min(SURVIVAL_ENERGY_MAX, this.survivalEnergy + deltaHours * (8 / 24));
    }

    advanceWeather(this.time, deltaHours, this.rng);
    updateSolarAndTemp(this.time);

    this.updateTilesSlice(deltaHours);
    this.updateCarcasses(deltaHours);
    this.rebuildSpatialGrid();
    this.updateEntities(dt, deltaHours);

    // Record population history every 2 game hours
    if (this.time.totalHours - this.lastSnapshotHour >= 2) {
      this.recordHistorySnapshot();
      this.checkExtinctions();
    }
    // Record genetic trait averages every 8 game hours
    if (this.time.totalHours - this.lastTraitHour >= 8) {
      this.recordTraitSnapshot();
    }
  }

  private checkExtinctions(): void {
    const alive = new Set<string>();
    for (let i = 0; i < this.entities.length; i++) {
      alive.add(this.entities[i].speciesId);
    }

    this.seenFaunaSpecies.forEach((spId) => {
      if (!alive.has(spId) && !this.extinctSet.has(spId)) {
        const def = speciesRegistry.get(spId);
        this.extinctSet.add(spId);
        const evt: ExtinctionEvent = {
          speciesId: spId,
          speciesName: def?.name ?? spId,
          day: this.time.day,
          year: this.time.year,
          cause: this.lastKnownCause.get(spId) ?? 'Thiếu tài nguyên hoặc bị săn hết',
        };
        this.extinctionLog.unshift(evt);
        if (this.extinctionLog.length > 24) this.extinctionLog.pop();
        this.addWorldHistory(
          'species_extinct',
          `${evt.speciesName} tuyệt chủng`,
          evt.cause,
          this.width * 0.5,
          this.height * 0.5,
          '#e66f51'
        );
        this.onWorldEvent?.({
          type: 'extinction',
          x: this.width * 0.5,
          y: this.height * 0.5,
          color: '#e66f51',
          label: `${evt.speciesName} đã tuyệt chủng`,
        });
      } else if (alive.has(spId) && this.extinctSet.has(spId)) {
        // Reintroduced by player
        this.extinctSet.delete(spId);
      }
    });
  }

  /**
   * Updates a fraction of tiles per step to keep CPU flat on low-end devices.
   */
  private updateTilesSlice(deltaHours: number): void {
    const size = this.width * this.height;
    const slices = 16;
    const count = Math.ceil(size / slices);
    const scaledHours = deltaHours * slices;
    const seasonMult = SEASON_GROWTH_MULT[this.time.season];
    const weather = this.time.weather;

    for (let n = 0; n < count; n++) {
      const i = (this.tileCursor + n) % size;
      const biome = this.biomes[i] as BiomeType;

      if (isWaterBiome(biome)) {
        this.moisture[i] = 1;
        continue;
      }

      const x = i % this.width;
      const y = (i - x) / this.width;

      let m = this.moisture[i];
      if (weather === WeatherType.Rain) {
        m += 0.042 * scaledHours;
      } else if (weather === WeatherType.Snow) {
        m += 0.012 * scaledHours;
      } else {
        const tempFactor = Math.max(0.2, (this.getTileTemperature(i) + 5) / 30);
        const sunEvap = (0.002 + this.time.sunlight * 0.0075) * tempFactor;
        const heatExtra = weather === WeatherType.Heatwave ? 0.009 : 0;
        const canopyShade =
          this.plantIndex[i] > 0 && this.plantGrowth[i] > 0.5 ? 0.55 : 1;
        m -= (sunEvap + heatExtra) * canopyShade * scaledHours;
      }

      let nearFresh = false;
      if (x > 0 && isFreshWaterBiome(this.biomes[i - 1])) nearFresh = true;
      else if (x < this.width - 1 && isFreshWaterBiome(this.biomes[i + 1])) nearFresh = true;
      else if (y > 0 && isFreshWaterBiome(this.biomes[i - this.width])) nearFresh = true;
      else if (y < this.height - 1 && isFreshWaterBiome(this.biomes[i + this.width])) nearFresh = true;
      if (nearFresh) {
        m = Math.max(m, 0.78);
      }

      const targetBase =
        biome === BiomeType.Desert
          ? 0.14
          : biome === BiomeType.Forest
            ? 0.52
            : biome === BiomeType.Meadow
              ? 0.44
              : biome === BiomeType.Beach
                ? 0.36
                : 0.3;
      m += (targetBase - m) * 0.004 * scaledHours;
      m = Math.max(0.02, Math.min(1, m));
      this.moisture[i] = m;

      let f = this.fertility[i];
      if (this.plantGrowth[i] < 0.35 && biome !== BiomeType.Desert && biome !== BiomeType.SnowPeak) {
        f = Math.min(0.88, f + 0.002 * scaledHours);
      }
      this.fertility[i] = Math.max(0.04, Math.min(1, f));

      const pIdx = this.plantIndex[i];
      const light = this.getTileLight(i);
      const temp = this.getTileTemperature(i);

      if (pIdx > 0) {
        const spId = this.plantSpeciesList[pIdx - 1];
        const def = speciesRegistry.get(spId);
        if (def) {
          const hasWater = m >= def.moistureMin;
          const hasLight = light >= def.lightMin;
          const goodTemp = temp >= def.tempMin && temp <= def.tempMax;

          if (hasWater && hasLight && goodTemp) {
            const fertBoost = 0.45 + f * 0.85;
            const waterFactor = Math.min(1.25, m / Math.max(0.1, def.moistureMin + 0.18));
            const grow =
              0.026 * def.growthRate * seasonMult * fertBoost * waterFactor * light * scaledHours;
            this.plantGrowth[i] = Math.min(1, this.plantGrowth[i] + grow);
            this.plantHealth[i] = Math.min(1, this.plantHealth[i] + 0.02 * scaledHours);
            this.moisture[i] = Math.max(0.02, this.moisture[i] - grow * 0.05);
            this.fertility[i] = Math.max(0.04, this.fertility[i] - grow * 0.018);

            if (this.plantGrowth[i] > 0.78 && this.rng.next() < 0.02 * def.growthRate * seasonMult) {
              const dir = this.rng.int(0, 3);
              const nx = x + (dir === 0 ? 1 : dir === 1 ? -1 : 0);
              const ny = y + (dir === 2 ? 1 : dir === 3 ? -1 : 0);
              if (nx >= 0 && ny >= 0 && nx < this.width && ny < this.height) {
                const ni = ny * this.width + nx;
                if (
                  this.plantIndex[ni] === 0 &&
                  def.allowedBiomes.includes(this.biomes[ni] as BiomeType) &&
                  this.moisture[ni] >= def.moistureMin * 0.9
                ) {
                  this.plantIndex[ni] = pIdx;
                  this.plantGrowth[ni] = 0.24;
                  this.plantHealth[ni] = 0.88;
                }
              }
            }
          } else {
            const stress =
              (!hasWater ? 0.018 : 0) + (!goodTemp ? 0.012 : 0) + (!hasLight ? 0.001 : 0);
            if (stress > 0) {
              this.plantHealth[i] = Math.max(0, this.plantHealth[i] - stress * scaledHours);
              if (this.plantHealth[i] < 0.28) {
                this.plantGrowth[i] = Math.max(0, this.plantGrowth[i] - 0.014 * scaledHours);
              }
              if (this.plantGrowth[i] <= 0.02 && this.plantHealth[i] <= 0.05) {
                this.fertility[i] = Math.min(1, this.fertility[i] + 0.06);
                this.plantIndex[i] = 0;
                this.plantGrowth[i] = 0;
                this.plantHealth[i] = 0;
              }
            }
          }
        }
      } else if (
        (biome === BiomeType.Meadow || biome === BiomeType.Forest) &&
        m > 0.34 &&
        f > 0.25 &&
        light > 0.22 &&
        this.rng.next() < 0.012 * seasonMult
      ) {
        const grassIdx = this.ensurePlantSpeciesIndex('grass');
        this.plantIndex[i] = grassIdx;
        this.plantGrowth[i] = 0.2;
        this.plantHealth[i] = 0.82;
      }

      let mush = this.mushroomGrowth[i];
      if (mush > 0) {
        if (m > 0.38 && temp > 1 && temp < 34) {
          mush = Math.min(1, mush + 0.02 * scaledHours);
          this.fertility[i] = Math.min(1, this.fertility[i] + 0.004 * scaledHours);
        } else {
          mush = Math.max(0, mush - 0.015 * scaledHours);
          if (mush < 0.04) mush = 0;
        }
        this.mushroomGrowth[i] = mush;
      } else if (
        (biome === BiomeType.Forest || biome === BiomeType.Meadow) &&
        m > 0.62 &&
        f > 0.55 &&
        temp > 3 &&
        temp < 30 &&
        this.rng.next() < 0.0022
      ) {
        this.mushroomGrowth[i] = 0.28;
      }
    }

    this.tileCursor = (this.tileCursor + count) % size;
  }

  private updateCarcasses(deltaHours: number): void {
    for (let i = this.carcasses.length - 1; i >= 0; i--) {
      const c = this.carcasses[i];
      c.ageHours += deltaHours;

      const tx = Math.max(0, Math.min(this.width - 1, Math.floor(c.x)));
      const ty = Math.max(0, Math.min(this.height - 1, Math.floor(c.y)));
      const ti = ty * this.width + tx;

      const moistBoost = 0.6 + this.moisture[ti] * 1.1;
      const mushBoost = 1 + this.mushroomGrowth[ti] * 2.2;
      const decay = 0.032 * moistBoost * mushBoost * deltaHours;

      c.biomass -= decay;
      this.fertility[ti] = Math.min(1, this.fertility[ti] + decay * 0.28);

      if (
        this.mushroomGrowth[ti] < 0.9 &&
        isWalkableBiome(this.biomes[ti] as BiomeType) &&
        this.rng.next() < 0.03 * deltaHours
      ) {
        this.mushroomGrowth[ti] = Math.min(1, Math.max(0.32, this.mushroomGrowth[ti] + 0.22));
      }

      if (c.biomass <= 0) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx;
            const ny = ty + dy;
            if (nx >= 0 && ny >= 0 && nx < this.width && ny < this.height) {
              const ni = ny * this.width + nx;
              if (!isWaterBiome(this.biomes[ni] as BiomeType)) {
                this.fertility[ni] = Math.min(1, this.fertility[ni] + 0.08);
              }
            }
          }
        }
        this.decomposedCount++;
        this.onWorldEvent?.({ type: 'decompose', x: c.x, y: c.y, color: '#9ad8b6' });
        this.carcasses.splice(i, 1);
      }
    }
  }

  private rebuildSpatialGrid(): void {
    const len = this.spatialBuckets.length;
    for (let i = 0; i < len; i++) {
      this.spatialBuckets[i].length = 0;
    }
    const cols = this.spatialCols;
    const rows = this.spatialRows;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      const cx = Math.max(0, Math.min(cols - 1, Math.floor(e.x / SPATIAL_CELL)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor(e.y / SPATIAL_CELL)));
      this.spatialBuckets[cy * cols + cx].push(e);
    }
  }

  private queryNearbyInto(x: number, y: number, radius: number, out: Entity[]): void {
    out.length = 0;
    const minCx = Math.max(0, Math.floor((x - radius) / SPATIAL_CELL));
    const maxCx = Math.min(this.spatialCols - 1, Math.floor((x + radius) / SPATIAL_CELL));
    const minCy = Math.max(0, Math.floor((y - radius) / SPATIAL_CELL));
    const maxCy = Math.min(this.spatialRows - 1, Math.floor((y + radius) / SPATIAL_CELL));
    const r2 = radius * radius;
    const cols = this.spatialCols;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOff = cy * cols;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.spatialBuckets[rowOff + cx];
        for (let i = 0; i < bucket.length; i++) {
          const other = bucket[i];
          const dx = other.x - x;
          const dy = other.y - y;
          if (dx * dx + dy * dy <= r2) {
            out.push(other);
          }
        }
      }
    }
  }

  private updateEntities(dt: number, deltaHours: number): void {
    const toSpawn: Entity[] = [];
    const deadIds = new Set<number>();
    const nearbyScratch: Entity[] = [];
    const tick = this.time.tick;
    const largeScale = this.entities.length > 420;
    const rFull2 = this.lodRadiusFull * this.lodRadiusFull;
    const rMid2 = this.lodRadiusMid * this.lodRadiusMid;

    let lodFull = 0;
    let lodMid = 0;
    let lodFast = 0;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (deadIds.has(e.id)) continue;

      const def = speciesRegistry.get(e.speciesId);
      if (!def) continue;

      // Determine LOD tier based on distance to camera focus (regional scaling)
      const dxCam = e.x - this.lodCenterX;
      const dyCam = e.y - this.lodCenterY;
      const dCam2 = dxCam * dxCam + dyCam * dyCam;

      let lod: 0 | 1 | 2 = 0;
      if (largeScale) {
        if (dCam2 > rMid2) lod = 2;
        else if (dCam2 > rFull2) lod = 1;
      } else if (dCam2 > rMid2 * 1.4) {
        lod = 1;
      }
      e.lodTier = lod;

      if (lod === 0) lodFull++;
      else if (lod === 1) lodMid++;
      else lodFast++;

      // Cadence gating for Mid & Fast LOD tiers (exact time compensation!)
      if (lod === 1 && ((tick + e.id) & 1) !== 0) continue;
      if (lod === 2 && ((tick + e.id) & 3) !== 0) continue;

      const effDt = lod === 0 ? dt : lod === 1 ? dt * 2 : dt * 4;
      const effHours = lod === 0 ? deltaHours : lod === 1 ? deltaHours * 2 : deltaHours * 4;

      const genes = e.genes;
      const maxHp = e.maxHealth || def.maxHealth;
      const effSpeed = e.speed || def.speed;
      const effSense = getEffectiveSenseRadius(def, genes);
      const metabolicMult = getMetabolicTradeoff(genes);

      e.eatFlash = Math.max(0, e.eatFlash - effDt * 3);
      e.ageDays += effHours / 24;
      e.reproCooldown = Math.max(0, e.reproCooldown - effHours);

      const tx = Math.max(0, Math.min(this.width - 1, Math.floor(e.x)));
      const ty = Math.max(0, Math.min(this.height - 1, Math.floor(e.y)));
      const ti = ty * this.width + tx;
      const localTemp = this.getTileTemperature(ti);
      const localBiome = this.biomes[ti] as BiomeType;

      // Metabolic drain reflects real genetic trade-offs (size/speed/sense cost energy!)
      const localMoisture = this.moisture[ti];
      e.hunger = Math.min(1, e.hunger + def.hungerRate * 0.62 * metabolicMult * effHours);
      const dampRelief = localMoisture >= 0.68 ? 0.42 : localMoisture >= 0.52 ? 0.72 : 1;
      const heatLoad = localTemp > 30 ? 1.28 : 1;
      e.thirst = Math.min(
        1,
        e.thirst + def.thirstRate * 0.55 * heatLoad * dampRelief * (0.85 + genes.sizeMult * 0.15) * effHours
      );
      if (this.time.weather === WeatherType.Rain) {
        e.thirst = Math.max(0, e.thirst - 0.1 * effHours);
      } else if (def.group === DietGroup.Decomposer && localMoisture >= 0.45 && this.fertility[ti] >= 0.35) {
        // Decomposer beetles survive slowly on damp leaf litter / soil organic matter when no carcass is nearby
        e.hunger = Math.max(0, e.hunger - 0.03 * effHours);
      }

      const isNight = this.time.sunlight < 0.2;
      const prefersSleep =
        (def.activity === 'day' && isNight) || (def.activity === 'night' && !isNight);
      if (e.state === CreatureState.Rest) {
        e.energy = Math.min(1, e.energy + 0.19 * effHours);
      } else {
        e.energy = Math.max(0, e.energy - 0.022 * metabolicMult * effHours);
      }

      // Personal thermal comfort zone shaped by coldTolerance gene!
      const comfortMin = def.tempMin - genes.coldTolerance;
      const comfortMax = def.tempMax + (genes.coldTolerance < 0 ? Math.abs(genes.coldTolerance) : -genes.coldTolerance * 0.35);
      const tempUncomfortable = localTemp < comfortMin || localTemp > comfortMax;
      const tempExtreme = localTemp < comfortMin - 4 || localTemp > comfortMax + 5;

      // Environmental health effects & natural senescence
      let hpDelta = 0;
      let cause = '';
      if (e.hunger > 0.88) { hpDelta -= 3.8 * effHours; cause = 'Thiếu thức ăn / cạnh tranh'; }
      if (e.thirst > 0.88) { hpDelta -= 4.6 * effHours; cause = 'Thiếu nước ngọt'; }
      if (tempExtreme) { hpDelta -= 2.6 * effHours; cause = 'Thời tiết khắc nghiệt'; }
      if (e.hunger < 0.55 && e.thirst < 0.55 && e.energy > 0.2 && !tempExtreme) {
        hpDelta += 3.4 * effHours;
      }
      e.health = Math.max(0, Math.min(maxHp, e.health + hpDelta));

      // Senescence: aging organisms past 85% max lifespan have rising natural death probability
      let diedOfOldAge = e.ageDays >= def.maxAgeDays;
      if (!diedOfOldAge && e.ageDays > def.maxAgeDays * 0.85) {
        const ageRatio = (e.ageDays - def.maxAgeDays * 0.85) / (def.maxAgeDays * 0.15);
        if (this.rng.next() < ageRatio * 0.025 * effHours) {
          diedOfOldAge = true;
        }
      }

      if (e.health <= 0 || diedOfOldAge) {
        deadIds.add(e.id);
        this.deaths++;
        this.lastKnownCause.set(e.speciesId, diedOfOldAge ? 'Tuổi già tự nhiên' : cause || 'Tự nhiên');
        if (this.carcasses.length < MAX_CARCASSES_CAP) {
          this.carcasses.push({
            id: this.nextCarcassId++,
            speciesId: e.speciesId,
            x: e.x,
            y: e.y,
            biomass: def.nutrition * genes.sizeMult,
            maxBiomass: def.nutrition * genes.sizeMult,
            ageHours: 0,
          });
        }
        if (lod === 0) {
          this.onWorldEvent?.({ type: 'death', x: e.x, y: e.y, color: '#d08270' });
        }
        continue;
      }

      // Query nearby organisms (Fast LOD uses smaller radius for speed)
      const senseR = lod === 2 ? Math.min(6, effSense * 0.75) : effSense;
      this.queryNearbyInto(e.x, e.y, senseR, nearbyScratch);
      e.stateTimer -= effDt;

      // 1. Check predators to flee from
      let nearestPredator: Entity | null = null;
      let nearestPredDist = Infinity;
      if (def.group === DietGroup.Herbivore || def.group === DietGroup.Decomposer) {
        for (let k = 0; k < nearbyScratch.length; k++) {
          const other = nearbyScratch[k];
          if (other.id === e.id || deadIds.has(other.id)) continue;
          const oDef = speciesRegistry.get(other.speciesId);
          if (oDef && oDef.preyIds.includes(def.id)) {
            const d = Math.hypot(other.x - e.x, other.y - e.y);
            if (d < nearestPredDist && d < senseR * 0.85) {
              nearestPredDist = d;
              nearestPredator = other;
            }
          }
        }
      }

      if (nearestPredator) {
        e.state = CreatureState.Flee;
        const dx = e.x - nearestPredator.x;
        const dy = e.y - nearestPredator.y;
        const len = Math.hypot(dx, dy) || 1;
        e.targetX = this.clampX(e.x + (dx / len) * 5);
        e.targetY = this.clampY(e.y + (dy / len) * 5);
      } else if (
        (e.thirst > 0.46 && !(e.hunger > 0.72 && e.hunger > e.thirst)) ||
        (e.state === CreatureState.Drink && e.thirst > 0.12)
      ) {
        // Opportunistically graze a quick bite when standing directly on lush vegetation while not fatally parched
        if (
          def.eatsPlants &&
          e.hunger > 0.62 &&
          e.thirst < 0.86 &&
          this.plantIndex[ti] > 0 &&
          this.plantGrowth[ti] >= 0.22
        ) {
          const spId = this.getPlantSpeciesIdAt(ti);
          const pDef = spId ? speciesRegistry.get(spId) : undefined;
          const bite = Math.min(this.plantGrowth[ti], 0.16 * (0.8 + genes.sizeMult * 0.25) * effHours);
          this.plantGrowth[ti] -= bite;
          e.hunger = Math.max(0, e.hunger - bite * (pDef ? pDef.nutrition * 5.4 : 1.4));
          e.thirst = Math.max(0, e.thirst - bite * 0.45);
          e.eatFlash = 0.6;
          if (this.plantGrowth[ti] <= 0.05) {
            this.plantIndex[ti] = 0;
            this.plantGrowth[ti] = 0;
            this.plantHealth[ti] = 0;
          }
        }
        // 2. Seek fresh water (with wide scenting + moisture-gradient fallback)
        const waterTile = this.findNearestFreshWater(tx, ty, lod === 2 ? 12 : 16);
        if (waterTile) {
          const d = Math.hypot(waterTile.x + 0.5 - e.x, waterTile.y + 0.5 - e.y);
          if (d <= 1.55) {
            e.state = CreatureState.Drink;
            e.thirst = Math.max(0, e.thirst - 1.15 * effHours);
            e.eatFlash = 0.5;
          } else {
            e.state = CreatureState.SeekWater;
            e.targetX = waterTile.x + 0.5;
            e.targetY = waterTile.y + 0.5;
          }
        } else if (e.stateTimer <= 0) {
          // Move toward moister neighboring soil to discover distant rivers/lakes
          let bestMoist = localMoisture;
          let mx = tx;
          let my = ty;
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            const nx = Math.max(0, Math.min(this.width - 1, Math.round(tx + Math.cos(ang) * 6)));
            const ny = Math.max(0, Math.min(this.height - 1, Math.round(ty + Math.sin(ang) * 6)));
            const ni = ny * this.width + nx;
            if (isWalkableBiome(this.biomes[ni] as BiomeType) && this.moisture[ni] > bestMoist) {
              bestMoist = this.moisture[ni];
              mx = nx;
              my = ny;
            }
          }
          if (bestMoist > localMoisture + 0.03) {
            e.state = CreatureState.SeekWater;
            e.targetX = mx + 0.5;
            e.targetY = my + 0.5;
            e.stateTimer = 2.0;
          } else {
            this.pickWanderTarget(e, def);
          }
        }
      } else if (e.hunger > 0.4 || (def.group === DietGroup.Decomposer && e.hunger > 0.25)) {
        // 3. Find food with competition & genetic hunting advantage
        let handled = false;

        if (def.eatsCarcasses && this.carcasses.length > 0) {
          let bestC: Carcass | null = null;
          let bestDist = senseR + (lod === 2 ? 1 : 4);
          const scanLimit = lod === 2 ? Math.min(20, this.carcasses.length) : this.carcasses.length;
          for (let ci = 0; ci < scanLimit; ci++) {
            const c = this.carcasses[ci];
            const d = Math.hypot(c.x - e.x, c.y - e.y);
            if (d < bestDist) {
              bestDist = d;
              bestC = c;
            }
          }
          if (bestC) {
            handled = true;
            if (bestDist <= 1.1) {
              e.state =
                def.group === DietGroup.Decomposer ? CreatureState.Decompose : CreatureState.Eat;
              const bite = Math.min(bestC.biomass, 0.24 * effHours);
              bestC.biomass -= bite;
              e.hunger = Math.max(0, e.hunger - bite * 2.2);
              e.eatFlash = 0.7;
              if (def.group === DietGroup.Decomposer) {
                this.fertility[ti] = Math.min(1, this.fertility[ti] + bite * 0.45);
              }
            } else {
              e.state = CreatureState.SeekFood;
              e.targetX = bestC.x;
              e.targetY = bestC.y;
            }
          }
        }

        if (!handled && def.preyIds.length > 0 && (def.group !== DietGroup.Carnivore || e.hunger > 0.56)) {
          let bestPrey: Entity | null = null;
          let bestDist = senseR;
          for (let k = 0; k < nearbyScratch.length; k++) {
            const other = nearbyScratch[k];
            if (other.id === e.id || deadIds.has(other.id)) continue;
            if (def.preyIds.includes(other.speciesId)) {
              const d = Math.hypot(other.x - e.x, other.y - e.y);
              if (d < bestDist) {
                bestDist = d;
                bestPrey = other;
              }
            }
          }
          if (bestPrey) {
            handled = true;
            e.targetEntityId = bestPrey.id;
            if (bestDist <= 0.98) {
              // Natural selection during hunt: faster/larger predator wins; faster prey may escape!
              const predPower = (e.speed || def.speed) * (0.65 + genes.sizeMult * 0.35);
              const preyPower = (bestPrey.speed || 2) * (0.7 + bestPrey.genes.sizeMult * 0.3);
              const catchProb = Math.max(0.22, Math.min(0.82, 0.44 + (predPower - preyPower) * 0.24));

              if (this.rng.next() < catchProb) {
                const preyDef = speciesRegistry.get(bestPrey.speciesId);
                deadIds.add(bestPrey.id);
                this.deaths++;
                this.lastKnownCause.set(bestPrey.speciesId, `Bị ${def.name} săn`);
                const gained = (preyDef ? preyDef.nutrition : 0.5) * bestPrey.genes.sizeMult;
                e.hunger = Math.max(0, e.hunger - gained * 1.15);
                e.energy = Math.min(1, e.energy + 0.14);
                e.state = CreatureState.Eat;
                e.eatFlash = 1;
                if (this.carcasses.length < MAX_CARCASSES_CAP) {
                  this.carcasses.push({
                    id: this.nextCarcassId++,
                    speciesId: bestPrey.speciesId,
                    x: bestPrey.x,
                    y: bestPrey.y,
                    biomass: gained * 0.42,
                    maxBiomass: gained * 0.42,
                    ageHours: 0,
                  });
                }
                if (lod === 0) {
                  this.onWorldEvent?.({ type: 'eat', x: bestPrey.x, y: bestPrey.y, color: '#e57363' });
                }
              } else {
                // Prey slipped away with small energy drain
                bestPrey.energy = Math.max(0.05, bestPrey.energy - 0.12);
                e.energy = Math.max(0.05, e.energy - 0.08);
              }
            } else {
              e.state = CreatureState.Hunt;
              e.targetX = bestPrey.x;
              e.targetY = bestPrey.y;
            }
          }
        }

        if (!handled && def.eatsPlants) {
          const foodTile = this.findNearestPlantTile(
            tx,
            ty,
            Math.min(lod === 2 ? 5 : 8, Math.ceil(senseR))
          );
          if (foodTile) {
            handled = true;
            const d = Math.hypot(foodTile.x + 0.5 - e.x, foodTile.y + 0.5 - e.y);
            if (d <= 0.98) {
              e.state = CreatureState.Eat;
              const fIdx = foodTile.y * this.width + foodTile.x;
              const spId = this.getPlantSpeciesIdAt(fIdx);
              const pDef = spId ? speciesRegistry.get(spId) : undefined;
              // Competition: bigger organisms eat more per bite and deplete scarce tiles faster
              const bite = Math.min(this.plantGrowth[fIdx], 0.18 * (0.8 + genes.sizeMult * 0.25) * effHours);
              this.plantGrowth[fIdx] -= bite;
              e.hunger = Math.max(0, e.hunger - bite * (pDef ? pDef.nutrition * 5.4 : 1.4));
              // Fresh plants also supply small hydration to grazing herbivores/omnivores
              e.thirst = Math.max(0, e.thirst - bite * 0.42);
              e.eatFlash = 0.7;
              if (this.plantGrowth[fIdx] <= 0.05) {
                this.plantIndex[fIdx] = 0;
                this.plantGrowth[fIdx] = 0;
                this.plantHealth[fIdx] = 0;
              }
            } else {
              e.state = CreatureState.SeekFood;
              e.targetX = foodTile.x + 0.5;
              e.targetY = foodTile.y + 0.5;
            }
          }
        }

        if (!handled && e.stateTimer <= 0) {
          this.pickWanderTarget(e, def);
        }
      } else if (
        tempUncomfortable ||
        !def.preferredBiomes.includes(localBiome) && this.rng.next() < 0.05
      ) {
        // 4. Seek suitable habitat / thermal comfort zone
        const bestTile = this.findBetterHabitat(tx, ty, def, comfortMin, comfortMax);
        if (bestTile) {
          e.state = CreatureState.SeekHabitat;
          e.targetX = bestTile.x + 0.5;
          e.targetY = bestTile.y + 0.5;
          e.stateTimer = 2.6;
        } else if (e.stateTimer <= 0) {
          this.pickWanderTarget(e, def);
        }
      } else if (
        e.reproCooldown <= 0 &&
        e.ageDays >= Math.min(1.5, def.maxAgeDays * 0.12) &&
        e.hunger < 0.58 &&
        e.thirst < 0.58 &&
        e.health > maxHp * 0.52 &&
        this.entities.length + toSpawn.length < MAX_ENTITIES_CAP
      ) {
        // 5. Reproduction (genetic inheritance + mutation!)
        const isAsexual = e.sex === 'asexual';
        if (isAsexual) {
          const coolMult = 1 / Math.max(0.65, genes.fertilityMult);
          e.reproCooldown = def.reproCooldownHours * coolMult;
          e.hunger = Math.min(1, e.hunger + 0.16);
          e.offspringCount++;
          const childGenes = inheritGenes(this.rng, genes, null);
          toSpawn.push(this.createOffspring(e, def, childGenes));
        } else {
          let mate: Entity | null = null;
          let mateDist = senseR + 3;
          for (let k = 0; k < nearbyScratch.length; k++) {
            const other = nearbyScratch[k];
            if (other.id === e.id || deadIds.has(other.id)) continue;
            if (
              other.speciesId === e.speciesId &&
              other.sex !== e.sex &&
              other.reproCooldown <= 0 &&
              other.hunger < 0.65 &&
              other.thirst < 0.65
            ) {
              const d = Math.hypot(other.x - e.x, other.y - e.y);
              if (d < mateDist) {
                mateDist = d;
                mate = other;
              }
            }
          }
          if (mate) {
            if (mateDist <= 1.25) {
              const coolMult = 1 / Math.max(0.65, (genes.fertilityMult + mate.genes.fertilityMult) * 0.5);
              e.reproCooldown = def.reproCooldownHours * coolMult;
              mate.reproCooldown = def.reproCooldownHours * coolMult;
              e.hunger = Math.min(1, e.hunger + 0.16);
              e.offspringCount++;
              mate.offspringCount++;

              const childGenes = inheritGenes(this.rng, genes, mate.genes);
              toSpawn.push(this.createOffspring(e, def, childGenes, mate));
              if (lod === 0) {
                this.onWorldEvent?.({ type: 'birth', x: e.x, y: e.y, color: '#f3d77c' });
              }
            } else {
              e.state = CreatureState.Mate;
              e.targetX = mate.x;
              e.targetY = mate.y;
            }
          } else if (e.stateTimer <= 0) {
            this.pickWanderTarget(e, def);
          }
        }
      } else if (e.energy < 0.25 || (prefersSleep && e.hunger < 0.5 && e.thirst < 0.5)) {
        e.state = CreatureState.Rest;
        e.vx = 0;
        e.vy = 0;
      } else if (def.isSapient && e.tribeId && e.cognition) {
        // Sapient social role behaviors (patrol, build, gather, socialize, raid)
        const tribe = this.tribeSystem.getTribe(e.tribeId);
        if (tribe) {
          const activeWar = this.tribeSystem.wars.find(
            (w) => w.attackerTribeId === tribe.id || w.defenderTribeId === tribe.id
          );
          if (activeWar && (e.cognition.role === 'guard' || e.cognition.role === 'hunter' || e.cognition.role === 'leader')) {
            const enemyId =
              activeWar.attackerTribeId === tribe.id ? activeWar.defenderTribeId : activeWar.attackerTribeId;
            const enemy = this.tribeSystem.getTribe(enemyId);
            if (enemy) {
              e.state = CreatureState.Raid;
              e.targetX = enemy.homeX + this.rng.range(-2.5, 2.5);
              e.targetY = enemy.homeY + this.rng.range(-2.5, 2.5);
              e.stateTimer = 3.0;
              e.cognition.lastCommLabel = `Hướng về ${enemy.name}`;
              e.cognition.lastCommDay = this.time.day;
            }
          } else if (e.stateTimer <= 0) {
            const role = e.cognition.role;
            if (role === 'guard') {
              const ang = this.rng.range(0, Math.PI * 2);
              const rad = Math.max(2.5, tribe.territoryRadius * 0.55);
              e.state = CreatureState.Patrol;
              e.targetX = this.clampX(tribe.homeX + Math.cos(ang) * rad);
              e.targetY = this.clampY(tribe.homeY + Math.sin(ang) * rad);
              e.stateTimer = 3.5;
            } else if (role === 'builder') {
              e.state = CreatureState.Build;
              e.targetX = this.clampX(tribe.homeX + this.rng.range(-3.2, 3.2));
              e.targetY = this.clampY(tribe.homeY + this.rng.range(-3.2, 3.2));
              e.stateTimer = 3.2;
            } else if (role === 'elder') {
              e.state = CreatureState.Socialize;
              e.targetX = this.clampX(tribe.homeX + this.rng.range(-2.2, 2.2));
              e.targetY = this.clampY(tribe.homeY + this.rng.range(-2.2, 2.2));
              e.stateTimer = 3.0;
              // Share skills with any nearby tribe-mate
              const peer = nearbyScratch.find(
                (o) => o.id !== e.id && o.tribeId === tribe.id && o.cognition
              );
              if (peer?.cognition) {
                learnFromPeer(e.cognition, peer.cognition, this.time.day);
              }
            } else {
              e.state = CreatureState.Gather;
              const foodMem = e.cognition.memory.find((m) => m.kind === 'food');
              if (foodMem && this.rng.next() < 0.5) {
                e.targetX = this.clampX(foodMem.x + this.rng.range(-1.5, 1.5));
                e.targetY = this.clampY(foodMem.y + this.rng.range(-1.5, 1.5));
              } else {
                const ang = this.rng.range(0, Math.PI * 2);
                const rad = this.rng.range(2, Math.max(4, tribe.territoryRadius * 0.75));
                e.targetX = this.clampX(tribe.homeX + Math.cos(ang) * rad);
                e.targetY = this.clampY(tribe.homeY + Math.sin(ang) * rad);
              }
              e.stateTimer = 3.2;
              const gain = 0.25 * getToolGatherBonus(e.cognition.tool);
              tribe.resources.food = Math.min(240, tribe.resources.food + gain);
              rememberLocation(e.cognition, 'food', e.targetX, e.targetY, this.time.day, 'Bãi thức ăn');
            }
          }
        } else if (e.stateTimer <= 0) {
          this.pickWanderTarget(e, def);
        }
      } else if (e.stateTimer <= 0) {
        this.pickWanderTarget(e, def);
      }

      // Movement integration
      const isStationary =
        e.state === CreatureState.Eat ||
        e.state === CreatureState.Drink ||
        e.state === CreatureState.Rest ||
        e.state === CreatureState.Decompose;

      if (!isStationary) {
        const dx = e.targetX - e.x;
        const dy = e.targetY - e.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.18) {
          let speedMult = 1;
          if (e.state === CreatureState.Flee) speedMult = 1.45;
          else if (e.state === CreatureState.Hunt) speedMult = 1.32;
          else if (e.state === CreatureState.SeekHabitat) speedMult = 1.12;
          else if (e.state === CreatureState.Wander) speedMult = 0.65;

          const moveSpeed = effSpeed * speedMult * (e.energy < 0.2 ? 0.6 : 1);
          const stepX = (dx / dist) * moveSpeed * effDt;
          const stepY = (dy / dist) * moveSpeed * effDt;
          const nx = this.clampX(e.x + stepX);
          const ny = this.clampY(e.y + stepY);
          const nt = Math.floor(ny) * this.width + Math.floor(nx);
          const nextBiome = this.biomes[nt] as BiomeType;

          if (isWalkableBiome(nextBiome)) {
            e.x = nx;
            e.y = ny;
            e.vx = dx / dist;
            e.vy = dy / dist;
            if (Math.abs(stepX) > 0.002) e.facing = stepX >= 0 ? 1 : -1;
            if (lod === 0) e.walkPhase += Math.hypot(stepX, stepY) * 5.8;
          } else {
            const txOnly = Math.floor(ny) * this.width + Math.floor(e.x);
            const tyOnly = Math.floor(e.y) * this.width + Math.floor(nx);
            if (isWalkableBiome(this.biomes[tyOnly] as BiomeType)) {
              e.x = nx;
              e.facing = stepX >= 0 ? 1 : -1;
              if (lod === 0) e.walkPhase += Math.abs(stepX) * 5.8;
            } else if (isWalkableBiome(this.biomes[txOnly] as BiomeType)) {
              e.y = ny;
              if (lod === 0) e.walkPhase += Math.abs(stepY) * 5.8;
            } else {
              this.pickWanderTarget(e, def);
            }
          }
        } else if (e.state === CreatureState.Wander || e.state === CreatureState.SeekHabitat) {
          this.pickWanderTarget(e, def);
        }
      }
    }

    // Step autonomous tribes (social roles, shelter building, diplomacy, warfare)
    const deadBeforeTribes = deadIds.size;
    this.tribeSystem.step({
      width: this.width,
      height: this.height,
      day: this.time.day,
      deltaHours,
      biomes: this.biomes,
      elevation: this.elevation,
      moisture: this.moisture,
      fertility: this.fertility,
      plantIndex: this.plantIndex,
      plantGrowth: this.plantGrowth,
      entities: this.entities,
      carcasses: this.carcasses,
      rng: this.rng,
      deadIds,
      onNotify: (message, x, y, color) => {
        this.onWorldEvent?.({ type: 'tribe', x, y, color, label: message });
      },
      onHistory: (kind, title, detail, x, y, color) => {
        this.addWorldHistory(kind, title, detail, x, y, color);
      },
    });
    if (deadIds.size > deadBeforeTribes) {
      this.deaths += deadIds.size - deadBeforeTribes;
    }

    if (deadIds.size > 0) {
      this.entities = this.entities.filter((e) => !deadIds.has(e.id));
    }
    if (toSpawn.length > 0) {
      this.entities.push(...toSpawn);
      this.births += toSpawn.length;
    }

    // Recompute exact LOD tier counts after deaths and births
    let f = 0;
    let m = 0;
    let c = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const t = this.entities[i].lodTier ?? 0;
      if (t === 0) f++;
      else if (t === 1) m++;
      else c++;
    }
    this.lodFull = f;
    this.lodMid = m;
    this.lodFast = c;
  }

  private createOffspring(
    parent: Entity,
    def: {
      id: string;
      speed: number;
      maxHealth: number;
      reproCooldownHours: number;
      group: DietGroup;
      preferredBiomes: BiomeType[];
      allowedBiomes: BiomeType[];
      tempMin: number;
      tempMax: number;
      moistureMin: number;
      lightMin: number;
      maxAgeDays: number;
      senseRadius: number;
      hungerRate: number;
      thirstRate: number;
      nutrition: number;
      growthRate: number;
      preyIds: string[];
      eatsPlants: boolean;
      eatsCarcasses: boolean;
      activity: 'day' | 'night' | 'both';
      isSapient?: boolean;
      name: string;
      color: string;
      accentColor: string;
      description: string;
    },
    childGenes: Entity['genes'],
    mate?: Entity
  ): Entity {
    const maxHealth = getEffectiveMaxHealth(def, childGenes);
    const tribe = parent.tribeId ? this.tribeSystem.getTribe(parent.tribeId) : undefined;
    const cognition =
      def.isSapient && parent.cognition
        ? inheritCognition(
            this.rng,
            parent.cognition,
            mate?.cognition,
            this.time.day,
            tribe?.homeX ?? parent.x,
            tribe?.homeY ?? parent.y
          )
        : undefined;
    return {
      id: this.nextEntityId++,
      speciesId: def.id,
      x: this.clampX(parent.x + this.rng.range(-0.4, 0.4)),
      y: this.clampY(parent.y + this.rng.range(-0.4, 0.4)),
      vx: 0,
      vy: 0,
      targetX: parent.x,
      targetY: parent.y,
      facing: this.rng.next() > 0.5 ? 1 : -1,
      walkPhase: 0,
      hunger: 0.24,
      thirst: 0.24,
      energy: 0.92,
      health: maxHealth,
      maxHealth,
      speed: getEffectiveSpeed(def, childGenes),
      sex: assignSex(this.rng, def),
      fertilityTrait: childGenes.fertilityMult,
      offspringCount: 0,
      genes: childGenes,
      ageDays: 0,
      reproCooldown: def.reproCooldownHours * 0.9,
      generation: Math.max(parent.generation, mate?.generation ?? parent.generation) + 1,
      state: CreatureState.Wander,
      stateTimer: 1.5,
      targetEntityId: null,
      targetCarcassId: null,
      eatFlash: 0.85,
      lodTier: parent.lodTier ?? 0,
      tribeId: parent.tribeId ?? null,
      cognition,
    };
  }

  private findBetterHabitat(
    tx: number,
    ty: number,
    def: { preferredBiomes: BiomeType[]; allowedBiomes: BiomeType[] },
    comfortMin: number,
    comfortMax: number
  ): { x: number; y: number } | null {
    const curIdx = ty * this.width + tx;
    const curTemp = this.getTileTemperature(curIdx);
    const idealTemp = (comfortMin + comfortMax) * 0.5;
    let bestScore =
      (def.preferredBiomes.includes(this.biomes[curIdx] as BiomeType) ? 10 : 0) -
      Math.abs(curTemp - idealTemp);
    let best: { x: number; y: number } | null = null;

    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const dist = 4 + (k % 2) * 3;
      const nx = Math.max(0, Math.min(this.width - 1, Math.round(tx + Math.cos(ang) * dist)));
      const ny = Math.max(0, Math.min(this.height - 1, Math.round(ty + Math.sin(ang) * dist)));
      const ni = ny * this.width + nx;
      const b = this.biomes[ni] as BiomeType;
      if (!isWalkableBiome(b) || !def.allowedBiomes.includes(b)) continue;
      const nt = this.getTileTemperature(ni);
      const score = (def.preferredBiomes.includes(b) ? 10 : 0) - Math.abs(nt - idealTemp);
      if (score > bestScore + 1.5) {
        bestScore = score;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  private pickWanderTarget(e: Entity, def: { allowedBiomes: BiomeType[] }): void {
    e.state = CreatureState.Wander;
    e.stateTimer = this.rng.range(2.2, 5.2);
    for (let attempt = 0; attempt < 5; attempt++) {
      const tx = Math.floor(this.clampX(e.x + this.rng.range(-6, 6)));
      const ty = Math.floor(this.clampY(e.y + this.rng.range(-6, 6)));
      const b = this.biomes[ty * this.width + tx] as BiomeType;
      if (isWalkableBiome(b) && def.allowedBiomes.includes(b)) {
        e.targetX = tx + 0.5;
        e.targetY = ty + 0.5;
        return;
      }
    }
    e.targetX = e.x;
    e.targetY = e.y;
  }

  private findNearestFreshWater(tx: number, ty: number, radius: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD2 = Infinity;
    for (let r = 1; r <= radius; r++) {
      const yMin = Math.max(0, ty - r);
      const yMax = Math.min(this.height - 1, ty + r);
      const xMin = Math.max(0, tx - r);
      const xMax = Math.min(this.width - 1, tx + r);
      for (let x = xMin; x <= xMax; x++) {
        if (isFreshWaterBiome(this.biomes[yMin * this.width + x])) {
          const d2 = (x - tx) ** 2 + (yMin - ty) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = { x, y: yMin }; }
        }
        if (isFreshWaterBiome(this.biomes[yMax * this.width + x])) {
          const d2 = (x - tx) ** 2 + (yMax - ty) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = { x, y: yMax }; }
        }
      }
      for (let y = yMin; y <= yMax; y++) {
        if (isFreshWaterBiome(this.biomes[y * this.width + xMin])) {
          const d2 = (xMin - tx) ** 2 + (y - ty) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = { x: xMin, y }; }
        }
        if (isFreshWaterBiome(this.biomes[y * this.width + xMax])) {
          const d2 = (xMax - tx) ** 2 + (y - ty) ** 2;
          if (d2 < bestD2) { bestD2 = d2; best = { x: xMax, y }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  private findNearestPlantTile(tx: number, ty: number, radius: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestScore = -Infinity;
    const minY = Math.max(0, ty - radius);
    const maxY = Math.min(this.height - 1, ty + radius);
    const minX = Math.max(0, tx - radius);
    const maxX = Math.min(this.width - 1, tx + radius);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = y * this.width + x;
        if (this.plantIndex[i] === 0 || this.plantGrowth[i] < 0.22) continue;
        const spId = this.plantSpeciesList[this.plantIndex[i] - 1];
        if (spId === 'cactus') continue;
        const dist = Math.hypot(x - tx, y - ty);
        const pref = spId === 'bush' ? 1.4 : spId === 'grass' ? 1.15 : 0.7;
        const score = this.plantGrowth[i] * pref - dist * 0.16;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    return best;
  }

  private clampX(x: number): number {
    return Math.max(0.5, Math.min(this.width - 0.5, x));
  }

  private clampY(y: number): number {
    return Math.max(0.5, Math.min(this.height - 0.5, y));
  }

  /** User / API tool: Spawn any registered species (plant, animal, or mushroom) */
  public spawnSpecies(speciesId: string, x: number, y: number): boolean {
    const def = speciesRegistry.get(speciesId);
    if (!def) return false;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return false;
    const i = ty * this.width + tx;
    const biome = this.biomes[i] as BiomeType;
    if (!isWalkableBiome(biome)) return false;

    if (def.group === DietGroup.Plant) {
      this.plantIndex[i] = this.ensurePlantSpeciesIndex(def.id);
      this.plantGrowth[i] = 0.72;
      this.plantHealth[i] = 1;
      return true;
    }

    if (def.id === 'mushroom') {
      this.mushroomGrowth[i] = 0.85;
      return true;
    }

    if (this.entities.length >= MAX_ENTITIES_CAP + 200) return false;

    const lineageId = getRegionLineageId(tx + 0.5, ty + 0.5, this.width, this.height);
    const genes = createWildGenes(this.rng, def, biome, lineageId);
    const maxHealth = getEffectiveMaxHealth(def, genes);
    let tribeId: number | null = null;
    let cognition = undefined;
    if (def.isSapient) {
      let nearestTribe = this.tribeSystem.tribes.find(
        (t) => t.alive && t.speciesId === def.id && Math.hypot(t.homeX - (tx + 0.5), t.homeY - (ty + 0.5)) <= 16
      );
      if (!nearestTribe) {
        nearestTribe = this.tribeSystem.createTribe(this.rng, def.id, tx + 0.5, ty + 0.5, this.time.day);
      }
      tribeId = nearestTribe.id;
      cognition = createInitialCognition(
        this.rng,
        def.id,
        this.time.day,
        nearestTribe.homeX,
        nearestTribe.homeY
      );
    }

    this.entities.push({
      id: this.nextEntityId++,
      speciesId: def.id,
      x: tx + 0.5,
      y: ty + 0.5,
      vx: 0,
      vy: 0,
      targetX: tx + 0.5,
      targetY: ty + 0.5,
      facing: this.rng.next() > 0.5 ? 1 : -1,
      walkPhase: 0,
      hunger: 0.15,
      thirst: 0.15,
      energy: 0.95,
      health: maxHealth,
      maxHealth,
      speed: getEffectiveSpeed(def, genes),
      sex: assignSex(this.rng, def),
      fertilityTrait: genes.fertilityMult,
      offspringCount: 0,
      genes,
      ageDays: 0.5,
      reproCooldown: def.reproCooldownHours * 0.4,
      generation: 1,
      state: CreatureState.Wander,
      stateTimer: 1.5,
      targetEntityId: null,
      targetCarcassId: null,
      eatFlash: 0.9,
      lodTier: 0,
      tribeId,
      cognition,
    });
    if (!this.seenFaunaSpecies.has(def.id)) {
      this.addWorldHistory(
        'species_new',
        `Xuất hiện ${def.name}`,
        `Loài ${def.name} lần đầu xuất hiện tại (${tx}, ${ty}).`,
        tx + 0.5,
        ty + 0.5,
        def.accentColor
      );
    } else if (this.extinctSet.has(def.id)) {
      this.addWorldHistory(
        'species_new',
        `Tái sinh ${def.name}`,
        `Loài ${def.name} được đưa trở lại thế giới tại (${tx}, ${ty}).`,
        tx + 0.5,
        ty + 0.5,
        def.accentColor
      );
    }
    this.seenFaunaSpecies.add(def.id);
    this.extinctSet.delete(def.id);
    this.worldVersion++;
    this.onWorldEvent?.({ type: 'birth', x: tx + 0.5, y: ty + 0.5, color: def.accentColor });
    return true;
  }

  /** Creator Mode tool: sculpt terrain biome directly on the live map */
  public applyTerrainBrush(x: number, y: number, biomeKind: TerrainBrushType, radius = 2): number {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    let changed = 0;

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
        const i = ny * this.width + nx;
        changed++;

        if (biomeKind === 'water') {
          this.biomes[i] = BiomeType.Lake;
          this.elevation[i] = 0.25;
          this.moisture[i] = 1;
          this.plantIndex[i] = 0;
          this.plantGrowth[i] = 0;
          this.plantHealth[i] = 0;
          this.mushroomGrowth[i] = 0;
        } else if (biomeKind === 'beach') {
          this.biomes[i] = BiomeType.Beach;
          this.elevation[i] = 0.34;
          this.moisture[i] = 0.42;
          this.fertility[i] = 0.25;
          this.plantIndex[i] = 0;
          this.plantGrowth[i] = 0;
        } else if (biomeKind === 'meadow') {
          this.biomes[i] = BiomeType.Meadow;
          this.elevation[i] = 0.48;
          this.moisture[i] = Math.max(0.5, this.moisture[i]);
          this.fertility[i] = Math.max(0.6, this.fertility[i]);
          this.plantIndex[i] = this.ensurePlantSpeciesIndex('grass');
          this.plantGrowth[i] = Math.max(0.55, this.plantGrowth[i]);
          this.plantHealth[i] = 0.95;
        } else if (biomeKind === 'forest') {
          this.biomes[i] = BiomeType.Forest;
          this.elevation[i] = 0.56;
          this.moisture[i] = Math.max(0.62, this.moisture[i]);
          this.fertility[i] = Math.max(0.7, this.fertility[i]);
          this.plantIndex[i] = this.ensurePlantSpeciesIndex('oak');
          this.plantGrowth[i] = Math.max(0.7, this.plantGrowth[i]);
          this.plantHealth[i] = 0.95;
        } else if (biomeKind === 'desert') {
          this.biomes[i] = BiomeType.Desert;
          this.elevation[i] = 0.5;
          this.moisture[i] = 0.08;
          this.fertility[i] = 0.14;
          this.baseTemp[i] = Math.max(28, this.baseTemp[i]);
          this.plantIndex[i] = this.rng.next() < 0.2 ? this.ensurePlantSpeciesIndex('cactus') : 0;
          this.plantGrowth[i] = this.plantIndex[i] > 0 ? 0.6 : 0;
          this.plantHealth[i] = this.plantIndex[i] > 0 ? 0.9 : 0;
        } else if (biomeKind === 'mountain') {
          this.biomes[i] = BiomeType.Mountain;
          this.elevation[i] = 0.78;
          this.moisture[i] = 0.35;
          this.fertility[i] = 0.22;
          this.baseTemp[i] = Math.min(8, this.baseTemp[i]);
          this.plantIndex[i] = this.rng.next() < 0.25 ? this.ensurePlantSpeciesIndex('pine') : 0;
          this.plantGrowth[i] = this.plantIndex[i] > 0 ? 0.55 : 0;
          this.plantHealth[i] = this.plantIndex[i] > 0 ? 0.9 : 0;
        }
      }
    }

    if (changed > 0) this.worldVersion++;
    return changed;
  }

  /** Creator Mode tool: remove creatures and clear plants within radius */
  public applyEraseBrush(x: number, y: number, radius = 2.2): number {
    const before = this.entities.length;
    this.entities = this.entities.filter((e) => Math.hypot(e.x - x, e.y - y) > radius);
    const removed = before - this.entities.length;

    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const r = Math.ceil(radius);
    let clearedTiles = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
        const i = ny * this.width + nx;
        if (this.plantIndex[i] > 0 || this.mushroomGrowth[i] > 0) {
          this.plantIndex[i] = 0;
          this.plantGrowth[i] = 0;
          this.plantHealth[i] = 0;
          this.mushroomGrowth[i] = 0;
          clearedTiles++;
        }
      }
    }
    if (removed > 0 || clearedTiles > 0) {
      this.worldVersion++;
      this.checkExtinctions();
    }
    return removed + clearedTiles;
  }

  public setGlobalTempOffset(offset: number): void {
    this.globalTempOffset = Math.max(-12, Math.min(12, Math.round(offset * 10) / 10));
    this.worldVersion++;
  }

  public setWeather(weather: WeatherType): void {
    this.time.weather = weather;
    this.time.weatherTimer = 18;
    updateSolarAndTemp(this.time);
    this.worldVersion++;
  }

  public consumeSurvivalEnergy(cost: number): boolean {
    if (this.gameMode !== 'survival') return true;
    if (this.survivalEnergy < cost) return false;
    this.survivalEnergy = Math.max(0, this.survivalEnergy - cost);
    this.worldVersion++;
    return true;
  }

  public applyRainBrush(x: number, y: number, radius = 3): void {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
        const i = ny * this.width + nx;
        if (!isWaterBiome(this.biomes[i] as BiomeType)) {
          this.moisture[i] = Math.min(1, this.moisture[i] + 0.35);
          if (this.plantIndex[i] > 0) {
            this.plantHealth[i] = Math.min(1, this.plantHealth[i] + 0.25);
          }
        }
      }
    }
    this.onWorldEvent?.({ type: 'rain', x, y, color: '#7fc6f0' });
  }

  public applyFertilityBrush(x: number, y: number, radius = 2): void {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
        const i = ny * this.width + nx;
        if (isWalkableBiome(this.biomes[i] as BiomeType)) {
          this.fertility[i] = Math.min(1, this.fertility[i] + 0.4);
        }
      }
    }
  }

  public expandWorld(margin = 12): void {
    const newW = Math.min(192, this.width + margin * 2);
    const newH = Math.min(192, this.height + margin * 2);
    const offX = Math.floor((newW - this.width) / 2);
    const offY = Math.floor((newH - this.height) / 2);
    if (offX === 0 && offY === 0) return;

    const newSize = newW * newH;
    const biomes = new Uint8Array(newSize);
    const elevation = new Float32Array(newSize);
    const moisture = new Float32Array(newSize);
    const fertility = new Float32Array(newSize);
    const baseTemp = new Float32Array(newSize);
    const plantIndex = new Uint8Array(newSize);
    const plantGrowth = new Float32Array(newSize);
    const plantHealth = new Float32Array(newSize);
    const mushroomGrowth = new Float32Array(newSize);

    const scale = 1 / Math.max(20, Math.min(newW, newH) * 0.25);

    for (let y = 0; y < newH; y++) {
      for (let x = 0; x < newW; x++) {
        const ni = y * newW + x;
        const n = fbm2D(x * scale, y * scale, this.seed + 701, 4);
        const edgeDist = Math.min(x, y, newW - 1 - x, newH - 1 - y);
        const isEdge = edgeDist < 3;
        if (!isEdge && n > 0.62) {
          biomes[ni] = BiomeType.Meadow;
          elevation[ni] = 0.48;
          moisture[ni] = 0.5;
          fertility[ni] = 0.65;
          baseTemp[ni] = 18;
          plantIndex[ni] = this.ensurePlantSpeciesIndex('grass');
          plantGrowth[ni] = 0.45;
          plantHealth[ni] = 0.9;
        } else if (!isEdge && n > 0.54) {
          biomes[ni] = BiomeType.Beach;
          elevation[ni] = 0.34;
          moisture[ni] = 0.4;
          fertility[ni] = 0.25;
          baseTemp[ni] = 20;
        } else if (!isEdge && n > 0.42) {
          biomes[ni] = BiomeType.OceanShallow;
          elevation[ni] = 0.26;
          moisture[ni] = 1;
          fertility[ni] = 0.3;
          baseTemp[ni] = 16;
        } else {
          biomes[ni] = BiomeType.OceanDeep;
          elevation[ni] = 0.14;
          moisture[ni] = 1;
          fertility[ni] = 0.2;
          baseTemp[ni] = 14;
        }
      }
    }

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const oi = y * this.width + x;
        const ni = (y + offY) * newW + (x + offX);
        biomes[ni] = this.biomes[oi];
        elevation[ni] = this.elevation[oi];
        moisture[ni] = this.moisture[oi];
        fertility[ni] = this.fertility[oi];
        baseTemp[ni] = this.baseTemp[oi];
        plantIndex[ni] = this.plantIndex[oi];
        plantGrowth[ni] = this.plantGrowth[oi];
        plantHealth[ni] = this.plantHealth[oi];
        mushroomGrowth[ni] = this.mushroomGrowth[oi];
      }
    }

    for (const e of this.entities) {
      e.x += offX;
      e.y += offY;
      e.targetX += offX;
      e.targetY += offY;
    }
    for (const c of this.carcasses) {
      c.x += offX;
      c.y += offY;
    }

    this.width = newW;
    this.height = newH;
    this.biomes = biomes;
    this.elevation = elevation;
    this.moisture = moisture;
    this.fertility = fertility;
    this.baseTemp = baseTemp;
    this.plantIndex = plantIndex;
    this.plantGrowth = plantGrowth;
    this.plantHealth = plantHealth;
    this.mushroomGrowth = mushroomGrowth;
    this.tribeSystem.shiftWorld(offX, offY);
    this.initSpatialGrid();
    this.tileCursor = 0;
  }

  public getStats(): EcosystemStats {
    const size = this.width * this.height;
    let plants = 0;
    let grassTiles = 0;
    let treeTiles = 0;
    let mushrooms = 0;
    let landCount = 0;
    let sumMoist = 0;
    let sumFert = 0;
    let sumTemp = 0;

    const bySpecies: Record<string, number> = {};

    for (let i = 0; i < size; i++) {
      if (!isWaterBiome(this.biomes[i] as BiomeType)) {
        landCount++;
        sumMoist += this.moisture[i];
        sumFert += this.fertility[i];
        sumTemp += this.getTileTemperature(i);
      }
      if (this.plantIndex[i] > 0 && this.plantGrowth[i] > 0.1) {
        plants++;
        const spId = this.plantSpeciesList[this.plantIndex[i] - 1];
        if (spId) {
          bySpecies[spId] = (bySpecies[spId] ?? 0) + 1;
          if (spId === 'grass') grassTiles++;
          if (spId === 'oak' || spId === 'pine') treeTiles++;
        }
      }
      if (this.mushroomGrowth[i] > 0.18) {
        mushrooms++;
        bySpecies['mushroom'] = (bySpecies['mushroom'] ?? 0) + 1;
      }
    }

    let herbivores = 0;
    let carnivores = 0;
    let omnivores = 0;
    let animalDecomposers = 0;
    let maxGeneration = 1;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.generation > maxGeneration) maxGeneration = e.generation;
      bySpecies[e.speciesId] = (bySpecies[e.speciesId] ?? 0) + 1;
      const def = speciesRegistry.get(e.speciesId);
      if (!def) continue;
      if (def.group === DietGroup.Herbivore) herbivores++;
      else if (def.group === DietGroup.Carnivore) carnivores++;
      else if (def.group === DietGroup.Omnivore) omnivores++;
      else if (def.group === DietGroup.Decomposer) animalDecomposers++;
    }

    const aliveTribes = this.tribeSystem.tribes.filter((t) => t.alive);
    const denom = Math.max(1, landCount);
    let maxStageIdx = 0;
    let civCount = 0;
    let citiesCount = 0;
    let totalTerritoryTiles = 0;
    for (const t of aliveTribes) {
      const idx = CIV_STAGE_ORDER.indexOf(t.civStage ?? 'primitive');
      if (idx > maxStageIdx) maxStageIdx = idx;
      if (idx >= 4) civCount++;
      if (t.cityName || t.shelters.some((s) => s.type === 'city_hall')) citiesCount++;
      totalTerritoryTiles += Math.round(Math.PI * t.territoryRadius * t.territoryRadius);
    }
    totalTerritoryTiles = Math.min(landCount, totalTerritoryTiles);

    // Real environmental health index (0..100) from vegetation cover, moisture, fertility & biodiversity
    const plantRatio = Math.min(1, plants / Math.max(1, landCount * 0.72));
    const bioRatio = Math.min(1, (this.seenFaunaSpecies.size - this.extinctSet.size) / Math.max(1, this.seenFaunaSpecies.size));
    const envHealth = Math.round(
      Math.max(
        0,
        Math.min(
          100,
          (plantRatio * 34 + (sumMoist / denom) * 24 + (sumFert / denom) * 22 + bioRatio * 20)
        )
      )
    );

    return {
      plants,
      grassTiles,
      treeTiles,
      herbivores,
      carnivores,
      omnivores,
      decomposers: mushrooms + animalDecomposers,
      totalAnimals: this.entities.length,
      mushrooms,
      carcasses: this.carcasses.length,
      bySpecies,
      avgMoisture: sumMoist / denom,
      avgFertility: sumFert / denom,
      avgTemp: Math.round((sumTemp / denom) * 10) / 10,
      births: this.births,
      deaths: this.deaths,
      decomposedCount: this.decomposedCount,
      maxGeneration,
      extinctSpecies: Array.from(this.extinctSet),
      lodFull: this.lodFull,
      lodMid: this.lodMid,
      lodFast: this.lodFast,
      activeTribes: aliveTribes.length,
      sapientPop: this.entities.filter((e) => e.cognition !== undefined).length,
      activeWars: this.tribeSystem.wars.length,
      totalShelters: aliveTribes.reduce((sum, t) => sum + t.shelters.length, 0),
      totalTerritoryTiles,
      civilizationsCount: civCount,
      citiesCount,
      envHealth,
      maxCivStage: (CIV_STAGE_ORDER[maxStageIdx] ?? 'primitive') as CivilizationStage,
    };
  }

  private recordHistorySnapshot(): void {
    const s = this.getStats();
    this.history.push({
      day: this.time.day,
      hour: Math.floor(this.time.hourOfDay),
      plants: s.plants,
      herbivores: s.herbivores,
      carnivores: s.carnivores,
      omnivores: s.omnivores,
      decomposers: s.decomposers,
      carcasses: s.carcasses,
      avgMoisture: s.avgMoisture,
      avgTemp: s.avgTemp,
    });
    if (this.history.length > MAX_HISTORY_POINTS) {
      this.history.shift();
    }
    this.lastSnapshotHour = this.time.totalHours;
  }

  private recordTraitSnapshot(): void {
    this.traitHistory.push(computeTraitSnapshot(this.time.day, this.entities));
    if (this.traitHistory.length > MAX_TRAIT_HISTORY) {
      this.traitHistory.shift();
    }
    this.lastTraitHour = this.time.totalHours;
  }

  public serialize(customName?: string): SerializedWorld {
    const size = this.width * this.height;
    const elevU8 = new Uint8Array(size);
    const moistU8 = new Uint8Array(size);
    const fertU8 = new Uint8Array(size);
    const tempI8 = new Uint8Array(size);
    const pGrowthU8 = new Uint8Array(size);
    const pHealthU8 = new Uint8Array(size);
    const mushU8 = new Uint8Array(size);

    for (let i = 0; i < size; i++) {
      elevU8[i] = Math.round(Math.max(0, Math.min(1, this.elevation[i])) * 255);
      moistU8[i] = Math.round(Math.max(0, Math.min(1, this.moisture[i])) * 255);
      fertU8[i] = Math.round(Math.max(0, Math.min(1, this.fertility[i])) * 255);
      tempI8[i] = Math.round(Math.max(0, Math.min(255, this.baseTemp[i] + 50)));
      pGrowthU8[i] = Math.round(Math.max(0, Math.min(1, this.plantGrowth[i])) * 255);
      pHealthU8[i] = Math.round(Math.max(0, Math.min(1, this.plantHealth[i])) * 255);
      mushU8[i] = Math.round(Math.max(0, Math.min(1, this.mushroomGrowth[i])) * 255);
    }

    return {
      version: SAVE_SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      name: customName ?? this.name,
      width: this.width,
      height: this.height,
      seed: this.seed,
      nextEntityId: this.nextEntityId,
      nextCarcassId: this.nextCarcassId,
      time: { ...this.time },
      births: this.births,
      deaths: this.deaths,
      decomposedCount: this.decomposedCount,
      biomes: uint8ToBase64(this.biomes),
      elevation: uint8ToBase64(elevU8),
      moisture: uint8ToBase64(moistU8),
      fertility: uint8ToBase64(fertU8),
      baseTemp: uint8ToBase64(tempI8),
      plantIndex: uint8ToBase64(this.plantIndex),
      plantGrowth: uint8ToBase64(pGrowthU8),
      plantHealth: uint8ToBase64(pHealthU8),
      mushroomGrowth: uint8ToBase64(mushU8),
      plantSpeciesList: [...this.plantSpeciesList],
      entities: this.entities.map((e) => ({
        ...e,
        genes: { ...e.genes },
        cognition: e.cognition
          ? {
              ...e.cognition,
              skills: { ...e.cognition.skills },
              memory: e.cognition.memory.map((m) => ({ ...m })),
            }
          : undefined,
      })),
      carcasses: this.carcasses.map((c) => ({ ...c })),
      history: this.history.map((h) => ({ ...h })),
      traitHistory: this.traitHistory.map((t) => ({ day: t.day, bySpecies: { ...t.bySpecies } })),
      extinctionLog: this.extinctionLog.map((x) => ({ ...x })),
      densityPreset: this.densityPreset,
      tribes: this.tribeSystem.tribes.map((t) => ({
        ...t,
        resources: { ...t.resources },
        culture: { ...t.culture },
        shelters: t.shelters.map((sh) => ({ ...sh })),
        relations: Object.fromEntries(
          Object.entries(t.relations).map(([k, v]) => [k, { ...v }])
        ),
      })),
      wars: this.tribeSystem.wars.map((w) => ({ ...w })),
      warHistory: this.tribeSystem.warHistory.map((w) => ({ ...w })),
      tribeLogs: this.tribeSystem.logs.map((l) => ({ ...l })),
      nextTribeId: this.tribeSystem.nextTribeId,
      nextShelterId: this.tribeSystem.nextShelterId,
      nextWarId: this.tribeSystem.nextWarId,
      nextTribeLogId: this.tribeSystem.nextLogId,
      worldHistory: this.worldHistory.map((h) => ({ ...h })),
      nextHistoryId: this.nextHistoryId,
      gameMode: this.gameMode,
      globalTempOffset: this.globalTempOffset,
      survivalEnergy: this.survivalEnergy,
    };
  }

  public static deserialize(data: SerializedWorld): WorldEngine {
    if (
      !data ||
      (data.version !== 1 &&
        data.version !== 2 &&
        data.version !== 3 &&
        data.version !== SAVE_SCHEMA_VERSION)
    ) {
      throw new Error('Định dạng bản lưu không tương thích.');
    }
    const engine = Object.create(WorldEngine.prototype) as WorldEngine;
    engine.width = data.width;
    engine.height = data.height;
    engine.seed = data.seed;
    engine.name = data.name || 'Thế giới đã lưu';
    engine.densityPreset = data.densityPreset ?? 'balanced';
    engine.gameMode = data.gameMode ?? 'observer';
    engine.globalTempOffset = data.globalTempOffset ?? 0;
    engine.survivalEnergy = data.survivalEnergy ?? SURVIVAL_ENERGY_MAX;
    engine.worldVersion = 0;
    engine.rng = new SeededRandom((data.seed + data.time.tick) >>> 0);
    engine.nextEntityId = data.nextEntityId;
    engine.nextCarcassId = data.nextCarcassId;
    engine.time = { ...data.time };
    engine.births = data.births ?? 0;
    engine.deaths = data.deaths ?? 0;
    engine.decomposedCount = data.decomposedCount ?? 0;
    engine.plantSpeciesList = [...data.plantSpeciesList];
    engine.carcasses = data.carcasses.map((c) => ({ ...c }));
    engine.history = (data.history ?? []).map((h) => ({ ...h }));
    engine.traitHistory = (data.traitHistory ?? []).map((t) => ({
      day: t.day,
      bySpecies: { ...t.bySpecies },
    }));
    engine.extinctionLog = (data.extinctionLog ?? []).map((x) => ({ ...x }));
    engine.tribeSystem = new TribeSystem();
    if (data.tribes) {
      engine.tribeSystem.tribes = data.tribes.map((t) => ({
        ...t,
        resources: { ...t.resources },
        culture: { ...t.culture },
        shelters: t.shelters.map((sh) => ({ ...sh })),
        relations: Object.fromEntries(
          Object.entries(t.relations ?? {}).map(([k, v]) => [k, { ...v }])
        ),
      }));
    }
    engine.tribeSystem.wars = (data.wars ?? []).map((w) => ({ ...w }));
    engine.tribeSystem.warHistory = (data.warHistory ?? []).map((w) => ({ ...w }));
    engine.tribeSystem.logs = (data.tribeLogs ?? []).map((l) => ({ ...l }));
    engine.tribeSystem.nextTribeId = data.nextTribeId ?? engine.tribeSystem.tribes.length + 1;
    engine.tribeSystem.nextShelterId = data.nextShelterId ?? 1;
    engine.tribeSystem.nextWarId = data.nextWarId ?? 1;
    engine.tribeSystem.nextLogId = data.nextTribeLogId ?? 1;
    engine.worldHistory = (data.worldHistory ?? []).map((h) => ({ ...h }));
    engine.nextHistoryId = data.nextHistoryId ?? engine.worldHistory.length + 1;
    engine.seenFaunaSpecies = new Set();
    engine.extinctSet = new Set(engine.extinctionLog.map((x) => x.speciesId));
    engine.lastKnownCause = new Map();
    engine.tileCursor = 0;
    engine.lastSnapshotHour = data.time.totalHours;
    engine.lastTraitHour = data.time.totalHours;
    engine.lodCenterX = engine.width * 0.5;
    engine.lodCenterY = engine.height * 0.5;
    engine.lodRadiusFull = 28;
    engine.lodRadiusMid = 52;
    engine.lodFull = 0;
    engine.lodMid = 0;
    engine.lodFast = 0;
    engine.initSpatialGrid();

    const size = engine.width * engine.height;
    engine.biomes = base64ToUint8(data.biomes);
    const elevU8 = base64ToUint8(data.elevation);
    const moistU8 = base64ToUint8(data.moisture);
    const fertU8 = base64ToUint8(data.fertility);
    const tempI8 = base64ToUint8(data.baseTemp);
    engine.plantIndex = base64ToUint8(data.plantIndex);
    const pGrowthU8 = base64ToUint8(data.plantGrowth);
    const pHealthU8 = base64ToUint8(data.plantHealth);
    const mushU8 = base64ToUint8(data.mushroomGrowth);

    engine.elevation = new Float32Array(size);
    engine.moisture = new Float32Array(size);
    engine.fertility = new Float32Array(size);
    engine.baseTemp = new Float32Array(size);
    engine.plantGrowth = new Float32Array(size);
    engine.plantHealth = new Float32Array(size);
    engine.mushroomGrowth = new Float32Array(size);

    for (let i = 0; i < size; i++) {
      engine.elevation[i] = elevU8[i] / 255;
      engine.moisture[i] = moistU8[i] / 255;
      engine.fertility[i] = fertU8[i] / 255;
      engine.baseTemp[i] = tempI8[i] - 50;
      engine.plantGrowth[i] = pGrowthU8[i] / 255;
      engine.plantHealth[i] = pHealthU8[i] / 255;
      engine.mushroomGrowth[i] = mushU8[i] / 255;
    }

    // Backfill v1 saved entities seamlessly with genetics & sex
    engine.entities = data.entities.map((raw) => {
      const def = speciesRegistry.get(raw.speciesId);
      const lineageId = getRegionLineageId(raw.x, raw.y, engine.width, engine.height);
      const genes = raw.genes
        ? { ...raw.genes }
        : def
          ? createWildGenes(engine.rng, def, BiomeType.Meadow, lineageId)
          : {
              speedMult: 1,
              sizeMult: 1,
              metabolismMult: 1,
              senseMult: 1,
              fertilityMult: 1,
              coldTolerance: 0,
              coatHueShift: 0,
              lineageId,
            };
      engine.seenFaunaSpecies.add(raw.speciesId);
      return {
        ...raw,
        sex: raw.sex ?? (def ? assignSex(engine.rng, def) : 'male'),
        maxHealth: raw.maxHealth ?? (def ? getEffectiveMaxHealth(def, genes) : 40),
        speed: raw.speed ?? (def ? getEffectiveSpeed(def, genes) : 2),
        fertilityTrait: raw.fertilityTrait ?? genes.fertilityMult,
        offspringCount: raw.offspringCount ?? 0,
        genes,
        lodTier: 0,
      };
    });

    return engine;
  }
}
