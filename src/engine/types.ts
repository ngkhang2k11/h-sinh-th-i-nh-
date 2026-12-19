export enum BiomeType {
  OceanDeep = 0,
  OceanShallow = 1,
  Lake = 2,
  River = 3,
  Beach = 4,
  Meadow = 5,
  Forest = 6,
  Desert = 7,
  Mountain = 8,
  SnowPeak = 9,
}

export enum Season {
  Spring = 'spring',
  Summer = 'summer',
  Autumn = 'autumn',
  Winter = 'winter',
}

export enum WeatherType {
  Clear = 'clear',
  Cloudy = 'cloudy',
  Rain = 'rain',
  Snow = 'snow',
  Heatwave = 'heatwave',
}

export enum DietGroup {
  Plant = 'plant',
  Herbivore = 'herbivore',
  Carnivore = 'carnivore',
  Omnivore = 'omnivore',
  Decomposer = 'decomposer',
}

export enum CreatureState {
  Wander = 'wander',
  SeekFood = 'seek_food',
  SeekWater = 'seek_water',
  Hunt = 'hunt',
  Flee = 'flee',
  Eat = 'eat',
  Drink = 'drink',
  Rest = 'rest',
  Mate = 'mate',
  Decompose = 'decompose',
  SeekHabitat = 'seek_habitat',
  Gather = 'gather',
  Build = 'build',
  Patrol = 'patrol',
  Socialize = 'socialize',
  Trade = 'trade',
  Raid = 'raid',
}

export type SexType = 'male' | 'female' | 'asexual';

export type WorldDensityPreset = 'balanced' | 'dense' | 'large';

export interface OrganismGenes {
  /** Movement speed multiplier (0.65..1.45) */
  speedMult: number;
  /** Body size & max HP multiplier (0.7..1.4) */
  sizeMult: number;
  /** Base metabolism rate multiplier (0.7..1.35) */
  metabolismMult: number;
  /** Vision / sensing range multiplier (0.7..1.4) */
  senseMult: number;
  /** Fertility / litter chance multiplier (0.65..1.45) */
  fertilityMult: number;
  /** Temperature comfort shift in °C (-7..+7; positive thrives colder, negative warmer) */
  coldTolerance: number;
  /** Subtle coat color shift for visible evolutionary drift (-24..+24) */
  coatHueShift: number;
  /** Starting regional lineage marker (NW/NE/SW/SE) */
  lineageId: string;
}

export interface ExtinctionEvent {
  speciesId: string;
  speciesName: string;
  day: number;
  year: number;
  cause: string;
}

export interface TraitHistoryPoint {
  day: number;
  bySpecies: Record<
    string,
    {
      count: number;
      avgSpeed: number;
      avgSize: number;
      avgSense: number;
      avgFertility: number;
      avgColdTolerance: number;
      avgGeneration: number;
    }
  >;
}

export interface RegionalTraitSummary {
  regionId: string;
  label: string;
  count: number;
  avgSpeed: number;
  avgSize: number;
  avgSense: number;
  avgColdTolerance: number;
  avgGeneration: number;
}

export type OverlayMode = 'none' | 'moisture' | 'temperature' | 'fertility' | 'light';

export type InteractionTool = 'inspect' | 'spawn' | 'erase' | 'terrain' | 'rain' | 'fertile';

export type GameMode = 'observer' | 'creator' | 'survival';

export type TerrainBrushType = 'meadow' | 'forest' | 'desert' | 'mountain' | 'water' | 'beach';

export type TimeSpeed = 0 | 1 | 2 | 4 | 8;

export interface SpeciesDefinition {
  id: string;
  name: string;
  group: DietGroup;
  color: string;
  accentColor: string;
  /** Preferred biomes where this species thrives or naturally spawns */
  preferredBiomes: BiomeType[];
  /** Tolerable biomes (can walk or grow slowly) */
  allowedBiomes: BiomeType[];
  /** Optimal temperature range in Celsius */
  tempMin: number;
  tempMax: number;
  /** Minimum soil moisture (0..1) for plants/decomposers or hydration comfort */
  moistureMin: number;
  /** Minimum light (0..1) for growth */
  lightMin: number;
  /** Movement speed in tiles/sec (0 for immobile plants/mushrooms) */
  speed: number;
  /** Base max health */
  maxHealth: number;
  /** Base max lifespan in game days */
  maxAgeDays: number;
  /** Vision / sensing radius in tiles */
  senseRadius: number;
  /** Energy cost per game hour (animals) */
  hungerRate: number;
  /** Thirst gain per game hour (animals) */
  thirstRate: number;
  /** Nutritional value when eaten */
  nutrition: number;
  /** Reproduction cooldown in game hours */
  reproCooldownHours: number;
  /** Growth or spread rate multiplier */
  growthRate: number;
  /** Species IDs that this animal can prey on / eat (for carnivores/omnivores) */
  preyIds: string[];
  /** Can eat plant tiles/bushes */
  eatsPlants: boolean;
  /** Can consume carcasses */
  eatsCarcasses: boolean;
  /** Active primarily during day, night, or both */
  activity: 'day' | 'night' | 'both';
  /** Can develop communication, memory, tools, culture, and form independent tribes */
  isSapient?: boolean;
  /** Short Vietnamese description */
  description: string;
}

export type TribeRole =
  | 'leader'
  | 'gatherer'
  | 'hunter'
  | 'builder'
  | 'guard'
  | 'scout'
  | 'elder';

export type ToolType = 'none' | 'stick' | 'spear' | 'basket' | 'shield' | 'plow' | 'iron_spear';

export type MemoryKind = 'food' | 'water' | 'danger' | 'enemy_tribe' | 'shelter' | 'trade';

export interface MemoryEntry {
  kind: MemoryKind;
  x: number;
  y: number;
  day: number;
  label: string;
  relatedTribeId?: number;
}

export interface IndividualSkills {
  foraging: number; // 0..1
  hunting: number; // 0..1
  crafting: number; // 0..1
  combat: number; // 0..1
  building: number; // 0..1
}

export interface IndividualCognition {
  intelligence: number; // 0.35..1
  role: TribeRole;
  tool: ToolType;
  skills: IndividualSkills;
  memory: MemoryEntry[];
  socialTrust: number; // 0..1
  lastCommLabel: string;
  lastCommDay: number;
}

export type ShelterType =
  | 'hut'
  | 'granary'
  | 'watchtower'
  | 'totem'
  | 'farm'
  | 'market'
  | 'city_hall'
  | 'workshop';

export type CivilizationStage =
  | 'primitive'
  | 'tribal'
  | 'settled'
  | 'agricultural'
  | 'civilization'
  | 'technological';

export type TribeLaw =
  | 'customary'
  | 'communal'
  | 'mercantile'
  | 'martial'
  | 'scholarly'
  | 'conservation';

export type TechId =
  | 'fire'
  | 'stone_tools'
  | 'pottery'
  | 'agriculture'
  | 'masonry'
  | 'writing'
  | 'bronze_tools'
  | 'irrigation'
  | 'engineering';

export type WorldHistoryKind =
  | 'species_new'
  | 'species_extinct'
  | 'tribe_found'
  | 'tribe_collapse'
  | 'migration'
  | 'war'
  | 'peace'
  | 'city'
  | 'civ_advance';

export interface WorldHistoryEvent {
  id: number;
  day: number;
  year: number;
  kind: WorldHistoryKind;
  title: string;
  detail: string;
  x?: number;
  y?: number;
  color?: string;
}

export interface TribeShelter {
  id: number;
  type: ShelterType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  builtDay: number;
}

export interface TribeCulture {
  aggression: number; // 0..1
  cooperation: number; // 0..1
  curiosity: number; // 0..1
  tradition: number; // 0..1
  toolCraft: number; // 0..1
  customName: string;
}

export type RelationStatus =
  | 'peace'
  | 'trade'
  | 'alliance'
  | 'rivalry'
  | 'border_dispute'
  | 'war'
  | 'truce';

export interface TribeRelation {
  targetTribeId: number;
  score: number; // -100..100
  status: RelationStatus;
  reason: string;
  truceUntilDay: number;
  lastChangedDay: number;
  warId: number | null;
}

export interface TribeResources {
  food: number;
  wood: number;
  stone: number;
  knowledge: number;
}

export interface TribeState {
  id: number;
  name: string;
  speciesId: string;
  color: string;
  homeX: number;
  homeY: number;
  territoryRadius: number;
  leaderId: number | null;
  foundedDay: number;
  resources: TribeResources;
  shelters: TribeShelter[];
  culture: TribeCulture;
  relations: Record<number, TribeRelation>;
  diplomacyCooldownHours: number;
  migrateCooldownHours: number;
  warsWon: number;
  warsLost: number;
  totalTrades: number;
  alive: boolean;
  civStage?: CivilizationStage;
  law?: TribeLaw;
  techs?: TechId[];
  cityName?: string | null;
}

export interface ActiveWar {
  id: number;
  attackerTribeId: number;
  defenderTribeId: number;
  startedDay: number;
  cause: string;
  attackerForce: number;
  defenderForce: number;
  attackerDefense: number;
  defenderDefense: number;
  attackerFoodSpent: number;
  defenderFoodSpent: number;
  attackerCasualties: number;
  defenderCasualties: number;
  exhaustion: number; // 0..100
  lastBattleDay: number;
}

export interface WarRecord {
  id: number;
  attackerName: string;
  defenderName: string;
  startedDay: number;
  endedDay: number;
  cause: string;
  winnerName: string; // or 'Hòa giải'
  outcome: string;
  attackerCasualties: number;
  defenderCasualties: number;
  foodLooted: number;
}

export interface TribeEventLog {
  id: number;
  day: number;
  kind:
    | 'found'
    | 'build'
    | 'trade'
    | 'alliance'
    | 'dispute'
    | 'war'
    | 'battle'
    | 'peace'
    | 'migrate'
    | 'split'
    | 'merge'
    | 'collapse'
    | 'learn';
  tribeName: string;
  message: string;
}

export interface Entity {
  id: number;
  speciesId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  facing: -1 | 1;
  walkPhase: number;
  hunger: number; // 0 = full, 1 = starving
  thirst: number; // 0 = hydrated, 1 = dehydrated
  energy: number; // 0 = exhausted, 1 = rested
  health: number; // 0..maxHealth
  ageDays: number;
  reproCooldown: number; // game hours remaining
  generation: number;
  sex: SexType;
  maxHealth: number;
  speed: number;
  fertilityTrait: number;
  offspringCount: number;
  genes: OrganismGenes;
  state: CreatureState;
  stateTimer: number;
  targetEntityId: number | null;
  targetCarcassId: number | null;
  eatFlash: number; // visual bounce timer
  lodTier?: 0 | 1 | 2; // 0=full near camera, 1=mid, 2=coarse offscreen
  tribeId?: number | null;
  cognition?: IndividualCognition;
}

export interface Carcass {
  id: number;
  speciesId: string;
  x: number;
  y: number;
  biomass: number; // remaining decomposable mass (0..maxBiomass)
  maxBiomass: number;
  ageHours: number;
}

export interface PopulationSnapshot {
  day: number;
  hour: number;
  plants: number;
  herbivores: number;
  carnivores: number;
  omnivores: number;
  decomposers: number;
  carcasses: number;
  avgMoisture: number;
  avgTemp: number;
}

export interface WorldConfig {
  width: number;
  height: number;
  seed: number;
}

export interface WorldTimeState {
  tick: number;
  totalHours: number;
  day: number;
  hourOfDay: number; // 0..24
  season: Season;
  dayInSeason: number; // 0..DAYS_PER_SEASON-1
  year: number;
  sunlight: number; // 0..1
  ambientTemp: number; // Celsius
  weather: WeatherType;
  weatherTimer: number; // game hours left
}

export interface TileReadout {
  tx: number;
  ty: number;
  biome: BiomeType;
  elevation: number;
  moisture: number;
  fertility: number;
  temperature: number;
  light: number;
  plantSpeciesId: string | null;
  plantGrowth: number; // 0..1
  plantHealth: number; // 0..1
  hasMushroom: boolean;
  mushroomGrowth: number;
  carcass: Carcass | null;
}

export interface EcosystemStats {
  plants: number;
  grassTiles: number;
  treeTiles: number;
  herbivores: number;
  carnivores: number;
  omnivores: number;
  decomposers: number;
  totalAnimals: number;
  mushrooms: number;
  carcasses: number;
  bySpecies: Record<string, number>;
  avgMoisture: number;
  avgFertility: number;
  avgTemp: number;
  births: number;
  deaths: number;
  decomposedCount: number;
  maxGeneration: number;
  extinctSpecies: string[];
  lodFull: number;
  lodMid: number;
  lodFast: number;
  activeTribes: number;
  sapientPop: number;
  activeWars: number;
  totalShelters: number;
  totalTerritoryTiles: number;
  civilizationsCount: number;
  citiesCount: number;
  envHealth: number;
  maxCivStage: CivilizationStage;
}

export interface SerializedWorld {
  version: number;
  savedAt: string;
  name: string;
  width: number;
  height: number;
  seed: number;
  nextEntityId: number;
  nextCarcassId: number;
  time: WorldTimeState;
  births: number;
  deaths: number;
  decomposedCount: number;
  biomes: string; // base64 Uint8Array
  elevation: string; // base64 Uint8Array (0..255)
  moisture: string; // base64 Uint8Array (0..255)
  fertility: string; // base64 Uint8Array (0..255)
  baseTemp: string; // base64 Int8Array (-40..60)
  plantIndex: string; // base64 Uint8Array (0 = none, 1+ = plantSpeciesList idx)
  plantGrowth: string; // base64 Uint8Array (0..255)
  plantHealth: string; // base64 Uint8Array (0..255)
  mushroomGrowth: string; // base64 Uint8Array (0..255)
  plantSpeciesList: string[];
  entities: Entity[];
  carcasses: Carcass[];
  history: PopulationSnapshot[];
  traitHistory?: TraitHistoryPoint[];
  extinctionLog?: ExtinctionEvent[];
  densityPreset?: WorldDensityPreset;
  tribes?: TribeState[];
  wars?: ActiveWar[];
  warHistory?: WarRecord[];
  tribeLogs?: TribeEventLog[];
  nextTribeId?: number;
  nextShelterId?: number;
  nextWarId?: number;
  nextTribeLogId?: number;
  worldHistory?: WorldHistoryEvent[];
  nextHistoryId?: number;
  gameMode?: GameMode;
  globalTempOffset?: number;
  survivalEnergy?: number;
}

export const DAYS_PER_SEASON = 6;
export const HOURS_PER_DAY = 24;
export const SAVE_SCHEMA_VERSION = 4;

export const BIOME_NAMES_VI: Record<BiomeType, string> = {
  [BiomeType.OceanDeep]: 'Biển sâu',
  [BiomeType.OceanShallow]: 'Biển nông',
  [BiomeType.Lake]: 'Hồ nước ngọt',
  [BiomeType.River]: 'Sông',
  [BiomeType.Beach]: 'Bờ cát',
  [BiomeType.Meadow]: 'Đồng cỏ',
  [BiomeType.Forest]: 'Rừng',
  [BiomeType.Desert]: 'Sa mạc',
  [BiomeType.Mountain]: 'Núi đá',
  [BiomeType.SnowPeak]: 'Đỉnh tuyết',
};

export const SEASON_NAMES_VI: Record<Season, string> = {
  [Season.Spring]: 'Xuân',
  [Season.Summer]: 'Hạ',
  [Season.Autumn]: 'Thu',
  [Season.Winter]: 'Đông',
};

export const WEATHER_NAMES_VI: Record<WeatherType, string> = {
  [WeatherType.Clear]: 'Quang đãng',
  [WeatherType.Cloudy]: 'Nhiều mây',
  [WeatherType.Rain]: 'Mưa',
  [WeatherType.Snow]: 'Tuyết rơi',
  [WeatherType.Heatwave]: 'Nắng nóng',
};

export const STATE_NAMES_VI: Record<CreatureState, string> = {
  [CreatureState.Wander]: 'Đi dạo',
  [CreatureState.SeekFood]: 'Tìm thức ăn',
  [CreatureState.SeekWater]: 'Tìm nước',
  [CreatureState.Hunt]: 'Săn mồi',
  [CreatureState.Flee]: 'Chạy trốn',
  [CreatureState.Eat]: 'Đang ăn',
  [CreatureState.Drink]: 'Uống nước',
  [CreatureState.Rest]: 'Nghỉ ngơi',
  [CreatureState.Mate]: 'Sinh sản',
  [CreatureState.Decompose]: 'Phân giải xác',
  [CreatureState.SeekHabitat]: 'Tìm môi trường',
  [CreatureState.Gather]: 'Thu thập tài nguyên',
  [CreatureState.Build]: 'Xây nơi cư trú',
  [CreatureState.Patrol]: 'Bảo vệ lãnh thổ',
  [CreatureState.Socialize]: 'Giao tiếp & học hỏi',
  [CreatureState.Trade]: 'Giao thương',
  [CreatureState.Raid]: 'Tác chiến',
};

export const ROLE_NAMES_VI: Record<TribeRole, string> = {
  leader: 'Thủ lĩnh',
  gatherer: 'Thu thập',
  hunter: 'Thợ săn',
  builder: 'Thợ xây',
  guard: 'Vệ binh',
  scout: 'Trinh sát',
  elder: 'Trưởng lão',
};

export const TOOL_NAMES_VI: Record<ToolType, string> = {
  none: 'Tay không',
  stick: 'Gậy gỗ',
  spear: 'Giáo đá',
  basket: 'Giỏ hái',
  shield: 'Khiên gỗ',
  plow: 'Cày gỗ đồng',
  iron_spear: 'Giáo kim loại',
};

export const SHELTER_NAMES_VI: Record<ShelterType, string> = {
  hut: 'Lều cư trú',
  granary: 'Kho lương',
  watchtower: 'Tháp canh',
  totem: 'Trụ tri thức',
  farm: 'Nông trại',
  market: 'Chợ giao thương',
  city_hall: 'Thành phố',
  workshop: 'Xưởng công nghệ',
};

export const CIV_STAGE_ORDER: CivilizationStage[] = [
  'primitive',
  'tribal',
  'settled',
  'agricultural',
  'civilization',
  'technological',
];

export const CIV_STAGE_NAMES_VI: Record<CivilizationStage, string> = {
  primitive: 'Nguyên thủy',
  tribal: 'Bộ lạc',
  settled: 'Định cư',
  agricultural: 'Nông nghiệp',
  civilization: 'Văn minh',
  technological: 'Công nghệ',
};

export const LAW_NAMES_VI: Record<TribeLaw, string> = {
  customary: 'Tập quán cũ',
  communal: 'Công hữu chia sẻ',
  mercantile: 'Luật giao thương',
  martial: 'Quân luật giữ bờ cõi',
  scholarly: 'Hiến chương tri thức',
  conservation: 'Bảo tồn thiên nhiên',
};

export const TECH_NAMES_VI: Record<TechId, string> = {
  fire: 'Dùng lửa',
  stone_tools: 'Công cụ đá',
  pottery: 'Đồ gốm tích trữ',
  agriculture: 'Nông nghiệp',
  masonry: 'Xây dựng đá',
  writing: 'Chữ viết',
  bronze_tools: 'Luyện kim',
  irrigation: 'Thủy lợi',
  engineering: 'Kỹ thuật công trình',
};

export const HISTORY_KIND_NAMES_VI: Record<WorldHistoryKind, string> = {
  species_new: 'Loài mới',
  species_extinct: 'Tuyệt chủng',
  tribe_found: 'Lập bộ tộc',
  tribe_collapse: 'Tan rã',
  migration: 'Di cư',
  war: 'Chiến tranh',
  peace: 'Hòa bình',
  city: 'Thành phố',
  civ_advance: 'Văn minh',
};

export const GAME_MODE_NAMES_VI: Record<GameMode, string> = {
  observer: 'Quan sát',
  creator: 'Sáng tạo',
  survival: 'Sinh tồn',
};

export const TERRAIN_BRUSH_NAMES_VI: Record<TerrainBrushType, string> = {
  meadow: 'Đồng cỏ',
  forest: 'Rừng',
  desert: 'Sa mạc',
  mountain: 'Núi đá',
  water: 'Hồ nước',
  beach: 'Bờ cát',
};

export const RELATION_NAMES_VI: Record<RelationStatus, string> = {
  peace: 'Hòa bình',
  trade: 'Giao thương',
  alliance: 'Liên minh',
  rivalry: 'Cạnh tranh',
  border_dispute: 'Tranh chấp biên giới',
  war: 'Chiến tranh',
  truce: 'Hòa ước',
};

export const SEX_NAMES_VI: Record<SexType, string> = {
  male: 'Đực',
  female: 'Cái',
  asexual: 'Vô tính',
};

export const GROUP_NAMES_VI: Record<DietGroup, string> = {
  [DietGroup.Plant]: 'Thực vật',
  [DietGroup.Herbivore]: 'Ăn cỏ',
  [DietGroup.Carnivore]: 'Ăn thịt',
  [DietGroup.Omnivore]: 'Ăn tạp',
  [DietGroup.Decomposer]: 'Phân giải',
};

export function isWaterBiome(biome: BiomeType): boolean {
  return (
    biome === BiomeType.OceanDeep ||
    biome === BiomeType.OceanShallow ||
    biome === BiomeType.Lake ||
    biome === BiomeType.River
  );
}

export function isFreshWaterBiome(biome: BiomeType): boolean {
  return biome === BiomeType.Lake || biome === BiomeType.River;
}

export function isWalkableBiome(biome: BiomeType): boolean {
  return (
    biome === BiomeType.Beach ||
    biome === BiomeType.Meadow ||
    biome === BiomeType.Forest ||
    biome === BiomeType.Desert ||
    biome === BiomeType.Mountain
  );
}
