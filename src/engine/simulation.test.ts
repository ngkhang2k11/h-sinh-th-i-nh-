import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSunlight, createInitialTimeState, updateSolarAndTemp } from './environment';
import { inheritGenes } from './genetics';
import { SeededRandom } from './prng';
import { SURVIVAL_COSTS, SURVIVAL_ENERGY_MAX, WorldEngine } from './simulation';
import { speciesRegistry } from './speciesRegistry';
import {
  getToolCombatBonus,
  getToolDefenseBonus,
  getToolGatherBonus,
  getTribeAttackForce,
  getTribeDefenseScore,
  inheritCognition,
  learnFromPeer,
  rememberLocation,
} from './tribes';
import {
  BiomeType,
  CreatureState,
  DietGroup,
  IndividualCognition,
  SAVE_SCHEMA_VERSION,
  Season,
  SerializedWorld,
  WeatherType,
  isWalkableBiome,
} from './types';

test('deterministic seeded world contains all core biomes and ecosystem groups', () => {
  const w1 = new WorldEngine(64, 48, 42071, 'Test');
  const w2 = new WorldEngine(64, 48, 42071, 'Test');

  // Same seed produces identical terrain
  assert.deepEqual(w1.biomes, w2.biomes);

  const biomeSet = new Set<BiomeType>();
  for (let i = 0; i < w1.biomes.length; i++) {
    biomeSet.add(w1.biomes[i] as BiomeType);
  }

  assert.ok(biomeSet.has(BiomeType.OceanDeep) || biomeSet.has(BiomeType.OceanShallow), 'must have ocean');
  assert.ok(biomeSet.has(BiomeType.Lake) || biomeSet.has(BiomeType.River), 'must have river or lake');
  assert.ok(biomeSet.has(BiomeType.Forest), 'must have forest');
  assert.ok(biomeSet.has(BiomeType.Meadow), 'must have meadow');
  assert.ok(biomeSet.has(BiomeType.Desert), 'must have desert');
  assert.ok(biomeSet.has(BiomeType.Mountain) || biomeSet.has(BiomeType.SnowPeak), 'must have mountain');

  const stats = w1.getStats();
  assert.ok(stats.plants > 100, 'should have abundant plants');
  assert.ok(stats.herbivores > 0, 'should have herbivores');
  assert.ok(stats.carnivores > 0, 'should have carnivores');
  assert.ok(stats.omnivores > 0, 'should have omnivores');
  assert.ok(stats.decomposers > 0, 'should have decomposers');
});

test('day/night cycle and four seasons advance correctly', () => {
  const time = createInitialTimeState();
  const noonSun = computeSunlight(12, Season.Summer, WeatherType.Clear);
  const nightSun = computeSunlight(2, Season.Summer, WeatherType.Clear);
  assert.ok(noonSun > 0.9, 'noon sunlight should be bright');
  assert.ok(nightSun < 0.12, 'night sunlight should be dim');

  const seenSeasons = new Set<Season>();
  for (let d = 0; d < 26; d++) {
    time.totalHours = d * 24 + 12;
    updateSolarAndTemp(time);
    seenSeasons.add(time.season);
  }
  assert.equal(seenSeasons.size, 4, 'must cycle through all four seasons');
});

test('plants grow when watered and lit, and wither when drought-stressed', () => {
  const engine = new WorldEngine(48, 36, 12345);
  let wetIdx = -1;
  let dryIdx = -1;

  for (let i = 0; i < engine.biomes.length; i++) {
    if (engine.biomes[i] === BiomeType.Meadow) {
      if (wetIdx === -1) wetIdx = i;
      else if (dryIdx === -1) {
        dryIdx = i;
        break;
      }
    }
  }
  assert.ok(wetIdx >= 0 && dryIdx >= 0);

  const grassIdx = engine.ensurePlantSpeciesIndex('grass');
  engine.plantIndex[wetIdx] = grassIdx;
  engine.plantGrowth[wetIdx] = 0.4;
  engine.plantHealth[wetIdx] = 0.9;
  engine.moisture[wetIdx] = 0.85;
  engine.fertility[wetIdx] = 0.85;
  engine.baseTemp[wetIdx] = 20;

  engine.plantIndex[dryIdx] = grassIdx;
  engine.plantGrowth[dryIdx] = 0.4;
  engine.plantHealth[dryIdx] = 0.9;
  engine.moisture[dryIdx] = 0.02;
  engine.baseTemp[dryIdx] = 22;

  engine.time.totalHours = 12;
  engine.time.weather = WeatherType.Clear;
  updateSolarAndTemp(engine.time);

  // Force dry tile biome to desert temporarily so groundwater target doesn't rehydrate it quickly
  engine.biomes[dryIdx] = BiomeType.Desert;

  for (let s = 0; s < 32; s++) {
    engine.moisture[wetIdx] = 0.85;
    engine.moisture[dryIdx] = 0.02;
    engine.step(0.15);
  }

  assert.ok(engine.plantGrowth[wetIdx] > 0.4, 'watered lit plant should grow');
  assert.ok(engine.plantHealth[dryIdx] < 0.9, 'dry plant should lose health');
});

test('carcass decomposition restores soil fertility', () => {
  const engine = new WorldEngine(48, 36, 54321);
  let tileIdx = -1;
  for (let i = 0; i < engine.biomes.length; i++) {
    if (engine.biomes[i] === BiomeType.Forest) {
      tileIdx = i;
      break;
    }
  }
  assert.ok(tileIdx >= 0);
  const tx = tileIdx % engine.width;
  const ty = Math.floor(tileIdx / engine.width);

  engine.fertility[tileIdx] = 0.2;
  engine.moisture[tileIdx] = 0.75;
  engine.mushroomGrowth[tileIdx] = 0.8;
  engine.carcasses.push({
    id: 999,
    speciesId: 'rabbit',
    x: tx + 0.5,
    y: ty + 0.5,
    biomass: 0.4,
    maxBiomass: 0.4,
    ageHours: 0,
  });

  const beforeFert = engine.fertility[tileIdx];
  for (let s = 0; s < 25; s++) {
    engine.step(0.2);
  }
  assert.ok(engine.fertility[tileIdx] > beforeFert, 'decomposition should enrich soil fertility');
});

test('extensible species registry allows registering and spawning new species', () => {
  speciesRegistry.register({
    id: 'badger_test',
    name: 'Lửng thử nghiệm',
    group: DietGroup.Omnivore,
    color: '#555555',
    accentColor: '#ffffff',
    preferredBiomes: [BiomeType.Forest],
    allowedBiomes: [BiomeType.Forest, BiomeType.Meadow],
    tempMin: -5,
    tempMax: 35,
    moistureMin: 0.1,
    lightMin: 0,
    speed: 2.0,
    maxHealth: 45,
    maxAgeDays: 20,
    senseRadius: 8,
    hungerRate: 0.04,
    thirstRate: 0.04,
    nutrition: 0.6,
    reproCooldownHours: 30,
    growthRate: 1,
    preyIds: ['beetle'],
    eatsPlants: true,
    eatsCarcasses: true,
    activity: 'both',
    description: 'Loài thử nghiệm khả năng mở rộng.',
  });

  const engine = new WorldEngine(48, 36, 777);
  let spawnPos: { x: number; y: number } | null = null;
  for (let i = 0; i < engine.biomes.length; i++) {
    if (isWalkableBiome(engine.biomes[i] as BiomeType)) {
      spawnPos = { x: (i % engine.width) + 0.5, y: Math.floor(i / engine.width) + 0.5 };
      break;
    }
  }
  assert.ok(spawnPos);
  const ok = engine.spawnSpecies('badger_test', spawnPos.x, spawnPos.y);
  assert.equal(ok, true);
  assert.ok(engine.entities.some((e) => e.speciesId === 'badger_test'));
});

test('save/load serialization round-trip preserves exact world state', () => {
  const engine = new WorldEngine(48, 36, 99999, 'Đảo Lưu Trữ');
  for (let i = 0; i < 10; i++) engine.step(0.2);

  const saved = engine.serialize();
  const json = JSON.stringify(saved);
  const loaded = WorldEngine.deserialize(JSON.parse(json));

  assert.equal(loaded.name, 'Đảo Lưu Trữ');
  assert.equal(loaded.seed, 99999);
  assert.equal(loaded.width, engine.width);
  assert.equal(loaded.height, engine.height);
  assert.equal(loaded.time.tick, engine.time.tick);
  assert.equal(loaded.entities.length, engine.entities.length);
  assert.deepEqual(loaded.biomes, engine.biomes);
});

test('expandWorld grows dimensions while preserving existing center tiles and shifting entities', () => {
  const engine = new WorldEngine(48, 36, 31415);
  const sampleBiome = engine.biomes[18 * 48 + 24];
  const entCount = engine.entities.length;
  const firstEntX = engine.entities[0].x;

  engine.expandWorld(8);
  assert.equal(engine.width, 64);
  assert.equal(engine.height, 52);
  assert.equal(engine.biomes[(18 + 8) * 64 + (24 + 8)], sampleBiome);
  assert.equal(engine.entities.length, entCount);
  assert.equal(engine.entities[0].x, firstEntX + 8);
});

test('individuals receive unique IDs, valid sex, speed, maxHealth, and genes', () => {
  const engine = new WorldEngine(64, 48, 24680, 'Gen Test');
  assert.ok(engine.entities.length > 30);

  const ids = new Set<number>();
  let sawMale = false;
  let sawFemale = false;
  let sawAsexual = false;

  for (const e of engine.entities) {
    assert.ok(!ids.has(e.id), 'entity IDs must be unique');
    ids.add(e.id);
    assert.ok(e.speed > 0 && Number.isFinite(e.speed));
    assert.ok(e.maxHealth > 0 && Number.isFinite(e.maxHealth));
    assert.ok(e.fertilityTrait >= 0.65 && e.fertilityTrait <= 1.45);
    assert.ok(e.genes && e.genes.lineageId.length === 2);
    assert.ok(e.genes.speedMult >= 0.65 && e.genes.speedMult <= 1.45);
    assert.ok(e.genes.sizeMult >= 0.7 && e.genes.sizeMult <= 1.4);
    if (e.speciesId === 'beetle') {
      assert.equal(e.sex, 'asexual');
      sawAsexual = true;
    } else {
      assert.ok(e.sex === 'male' || e.sex === 'female');
      if (e.sex === 'male') sawMale = true;
      if (e.sex === 'female') sawFemale = true;
    }
  }
  assert.ok(sawMale && sawFemale, 'vertebrates should have male and female sexes');
  assert.ok(sawAsexual, 'beetles should be asexual');
});

test('trait inheritance blends parents with small bounded mutations', () => {
  const rng = new SeededRandom(13579);
  const pA = {
    speedMult: 0.9,
    sizeMult: 0.95,
    metabolismMult: 0.9,
    senseMult: 1.0,
    fertilityMult: 1.0,
    coldTolerance: -2.0,
    coatHueShift: -8,
    lineageId: 'SW',
  };
  const pB = {
    speedMult: 1.25,
    sizeMult: 1.2,
    metabolismMult: 1.1,
    senseMult: 1.15,
    fertilityMult: 1.2,
    coldTolerance: 3.0,
    coatHueShift: 10,
    lineageId: 'NE',
  };

  let mutatedCount = 0;
  for (let i = 0; i < 60; i++) {
    const child = inheritGenes(rng, pA, pB, 0.5, 0.08);
    assert.ok(child.speedMult >= 0.65 && child.speedMult <= 1.45);
    assert.ok(child.sizeMult >= 0.7 && child.sizeMult <= 1.4);
    assert.ok(child.coldTolerance >= -7 && child.coldTolerance <= 7);
    assert.equal(child.lineageId, 'SW');
    if (child.speedMult < 0.9 || child.speedMult > 1.25) mutatedCount++;
  }
  assert.ok(mutatedCount > 0, 'bounded mutations should occasionally drift outside parent range');
});

test('SeekHabitat triggers when local temperature is outside comfort zone', () => {
  const engine = new WorldEngine(48, 36, 11223);
  const rabbit = engine.entities.find((e) => e.speciesId === 'rabbit');
  assert.ok(rabbit, 'need a rabbit for habitat test');

  // Isolate the rabbit from predators during the thermal comfort test
  engine.entities = [rabbit];
  engine.time.totalHours = 12;
  updateSolarAndTemp(engine.time);

  // Make rabbit healthy, hydrated, and well-fed so SeekHabitat takes priority over Eat/Drink
  rabbit.hunger = 0.05;
  rabbit.thirst = 0.05;
  rabbit.energy = 0.9;
  rabbit.reproCooldown = 50;
  rabbit.stateTimer = 0;

  const tx = Math.floor(rabbit.x);
  const ty = Math.floor(rabbit.y);
  // Heat the local 3x3 patch strongly while farther tiles remain comfortable
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = Math.max(0, Math.min(engine.width - 1, tx + dx));
      const ny = Math.max(0, Math.min(engine.height - 1, ty + dy));
      engine.baseTemp[ny * engine.width + nx] = 52;
    }
  }
  engine.setLodFocus(rabbit.x, rabbit.y, 28);

  let enteredSeekHabitat = false;
  for (let i = 0; i < 20; i++) {
    engine.step(0.1);
    const currentState: CreatureState = rabbit.state;
    if (currentState === CreatureState.SeekHabitat) {
      enteredSeekHabitat = true;
      break;
    }
  }
  assert.ok(enteredSeekHabitat, 'organism should switch to SeekHabitat under extreme temperature');
});

test('species extinction is detected and recorded in extinctionLog', () => {
  const engine = new WorldEngine(48, 36, 44556);
  // Keep only a single wolf and drive it to starvation
  const wolves = engine.entities.filter((e) => e.speciesId === 'wolf');
  assert.ok(wolves.length > 0, 'world should spawn wolves');
  engine.entities = engine.entities.filter((e) => e.speciesId !== 'wolf');
  const lastWolf = wolves[0];
  lastWolf.health = 1;
  lastWolf.hunger = 1;
  lastWolf.thirst = 1;
  engine.entities.push(lastWolf);

  let notifiedExtinction = false;
  engine.onWorldEvent = (evt) => {
    if (evt.type === 'extinction') notifiedExtinction = true;
  };

  for (let i = 0; i < 40; i++) {
    engine.step(0.2);
    if (engine.extinctionLog.some((x) => x.speciesId === 'wolf')) break;
  }

  const stats = engine.getStats();
  assert.ok(engine.extinctionLog.some((x) => x.speciesId === 'wolf'), 'wolf extinction must be logged');
  assert.ok(stats.extinctSpecies.includes('wolf'));
  assert.equal(notifiedExtinction, true, 'extinction event callback should fire');
});

test('regional divergence reports subpopulations across map quadrants', () => {
  const engine = new WorldEngine(96, 64, 42071, 'Divergence', 'large');
  const regions = engine.getRegionalDivergence('rabbit');
  assert.ok(regions.length >= 2, 'large world should have rabbit subpopulations in multiple regions');
  for (const r of regions) {
    assert.ok(r.count > 0);
    assert.ok(r.avgSpeed > 0.5 && r.avgSpeed < 1.6);
    assert.ok(r.label.length > 0);
  }
});

test('large world preset supports 1000+ individuals with LOD tiers and long-term stability', () => {
  const t0 = performance.now();
  const engine = new WorldEngine(96, 64, 42071, 'Đại Đảo', 'large');
  assert.ok(
    engine.entities.length >= 1000,
    `expected >= 1000 starting individuals, got ${engine.entities.length}`
  );

  engine.setLodFocus(24, 32, 16);
  // Simulate >3 game days (600 * 0.25s clamped step * 0.55 h/s ≈ 82.5 game hours => Day 4+)
  for (let s = 0; s < 600; s++) {
    engine.step(0.25);
  }
  const elapsedMs = performance.now() - t0;

  assert.ok(engine.time.day >= 4, `expected simulation to reach day 4+, got day ${engine.time.day}`);
  assert.equal(
    engine.lodFull + engine.lodMid + engine.lodFast,
    engine.entities.length,
    'LOD tier counts must sum to active entity count'
  );
  assert.ok(engine.lodFull > 0 && engine.lodMid > 0 && engine.lodFast > 0, `expected all LOD tiers active, got full=${engine.lodFull} mid=${engine.lodMid} fast=${engine.lodFast}`);
  assert.ok(engine.births > 0 || engine.deaths > 0, 'long-term simulation should produce real births or deaths');
  assert.ok(engine.traitHistory.length >= 1, 'evolution trait history should be recorded');
  assert.ok(elapsedMs < 10000, `large simulation should stay responsive (took ${elapsedMs.toFixed(0)}ms)`);

  for (const e of engine.entities) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), 'positions must stay finite');
    assert.ok(Number.isFinite(e.health) && Number.isFinite(e.hunger) && Number.isFinite(e.thirst));
    assert.ok(e.x >= 0 && e.x <= engine.width && e.y >= 0 && e.y <= engine.height);
    assert.ok(e.genes && Number.isFinite(e.genes.speedMult));
  }
});

test('save/load v2 preserves genetics and loads legacy v1 saves cleanly', () => {
  const engine = new WorldEngine(48, 36, 77711, 'Tiến Hóa', 'balanced');
  for (let i = 0; i < 20; i++) engine.step(0.3);

  const v2 = engine.serialize();
  assert.equal(v2.version, SAVE_SCHEMA_VERSION);
  assert.equal(v2.densityPreset, 'balanced');
  const loadedV2 = WorldEngine.deserialize(JSON.parse(JSON.stringify(v2)));
  assert.deepEqual(loadedV2.entities[0].genes, engine.entities[0].genes);
  assert.equal(loadedV2.entities[0].sex, engine.entities[0].sex);
  assert.equal(loadedV2.entities[0].offspringCount, engine.entities[0].offspringCount);

  // Legacy v1 compatibility (missing genes/sex/maxHealth/speed/traitHistory/extinctionLog)
  const legacyV1: SerializedWorld = {
    ...v2,
    version: 1,
    traitHistory: undefined,
    extinctionLog: undefined,
    densityPreset: undefined,
    entities: v2.entities.map((e) => {
      const stripped = { ...e } as Partial<typeof e>;
      delete stripped.genes;
      delete stripped.sex;
      delete stripped.maxHealth;
      delete stripped.speed;
      delete stripped.fertilityTrait;
      delete stripped.offspringCount;
      return stripped as typeof e;
    }),
  };
  const loadedV1 = WorldEngine.deserialize(legacyV1);
  assert.equal(loadedV1.entities.length, engine.entities.length);
  assert.ok(loadedV1.entities[0].genes && loadedV1.entities[0].genes.speedMult >= 0.65);
  assert.ok(loadedV1.entities[0].sex === 'male' || loadedV1.entities[0].sex === 'female' || loadedV1.entities[0].sex === 'asexual');
  assert.ok(loadedV1.entities[0].speed > 0);
});

// ==================== PHASE 3: INTELLIGENT SPECIES & TRIBES ====================

test('world seeds independent sapient tribes with leaders, roles, shelters, and cognition', () => {
  const small = new WorldEngine(48, 36, 42071, 'Small', 'balanced');
  const large = new WorldEngine(96, 64, 42071, 'Large', 'large');

  assert.ok(small.tribeSystem.tribes.length >= 3, `expected >= 3 tribes on small world, got ${small.tribeSystem.tribes.length}`);
  assert.ok(large.tribeSystem.tribes.length >= 4, `expected >= 4 tribes on large world, got ${large.tribeSystem.tribes.length}`);

  const ids = new Set<number>();
  const names = new Set<string>();
  const speciesSeen = new Set<string>();

  for (const t of large.tribeSystem.tribes) {
    assert.ok(!ids.has(t.id), 'tribe IDs must be unique');
    ids.add(t.id);
    assert.ok(!names.has(t.name), 'tribe names should be unique');
    names.add(t.name);
    speciesSeen.add(t.speciesId);
    assert.ok(t.leaderId !== null, 'each seeded tribe should have a leader');
    assert.ok(t.shelters.length >= 1, 'each tribe should start with a shelter');
    assert.ok(t.resources.food > 0 && t.resources.wood > 0);
    assert.ok(t.culture.customName.length > 0);

    const members = large.entities.filter((e) => e.tribeId === t.id);
    assert.ok(members.length >= 4, `tribe ${t.name} should have >= 4 members`);
    for (const m of members) {
      assert.ok(m.cognition, 'sapient member must have cognition');
      assert.ok(m.cognition.intelligence >= 0.35 && m.cognition.intelligence <= 1);
      assert.ok(m.cognition.memory.length >= 1, 'member should remember home shelter');
    }
  }
  assert.ok(speciesSeen.size >= 2 || speciesSeen.has('folk'), 'sapient species should be seeded');
  const stats = large.getStats();
  assert.equal(stats.activeTribes, large.tribeSystem.tribes.filter((t) => t.alive).length);
  assert.ok(stats.sapientPop >= 16);
});

test('peer learning and intergenerational inheritance transfer skills and memories', () => {
  const rng = new SeededRandom(55123);
  const teacher: IndividualCognition = {
    intelligence: 0.9,
    role: 'elder',
    tool: 'spear',
    skills: { foraging: 0.85, hunting: 0.78, crafting: 0.65, combat: 0.8, building: 0.6 },
    memory: [{ kind: 'food', x: 18, y: 24, day: 2, label: 'Bãi quả' }],
    socialTrust: 0.8,
    lastCommLabel: 'Nhập tộc',
    lastCommDay: 1,
  };
  const learner: IndividualCognition = {
    intelligence: 0.6,
    role: 'gatherer',
    tool: 'none',
    skills: { foraging: 0.2, hunting: 0.15, crafting: 0.15, combat: 0.15, building: 0.15 },
    memory: [],
    socialTrust: 0.5,
    lastCommLabel: 'Nhập tộc',
    lastCommDay: 1,
  };

  const didLearn = learnFromPeer(teacher, learner, 3);
  assert.equal(didLearn, true);
  assert.ok(learner.skills.foraging > 0.2, 'learner foraging should improve');
  assert.ok(learner.skills.combat > 0.15, 'learner combat should improve');
  assert.ok(learner.memory.some((m) => m.kind === 'food' && m.x === 18 && m.y === 24), 'food memory should be shared');
  assert.ok(learner.socialTrust > 0.5);

  rememberLocation(teacher, 'water', 30, 12, 4, 'Bờ sông');
  assert.ok(teacher.memory.some((m) => m.kind === 'water'));

  const child = inheritCognition(rng, teacher, learner, 5, 10, 10);
  assert.ok(child.memory.some((m) => m.kind === 'shelter' && m.x === 10 && m.y === 10));
  assert.ok(child.memory.some((m) => m.kind === 'food' || m.kind === 'water'), 'child should inherit a key resource spot');
  assert.ok(child.skills.foraging > 0.15, 'child should inherit baseline foraging mastery');
  assert.equal(child.lastCommLabel, 'Học từ cha mẹ');
});

test('tool crafting and shelter construction consume resources and boost bonuses', () => {
  const engine = new WorldEngine(64, 48, 88221, 'Craft Test', 'balanced');
  const tribe = engine.tribeSystem.tribes[0];
  const members = engine.entities.filter((e) => e.tribeId === tribe.id);
  const hunter = members.find((m) => m.cognition && m.cognition.role === 'hunter') ?? members[0];
  assert.ok(hunter && hunter.cognition);

  hunter.cognition.tool = 'none';
  hunter.cognition.role = 'hunter';
  tribe.resources.wood = 20;
  tribe.resources.stone = 12;
  tribe.resources.food = 25;

  const beforeDefense = getTribeDefenseScore(tribe, members);
  const crafted = engine.tribeSystem.tryCraftTool(tribe, hunter, 2);
  assert.equal(crafted, 'spear');
  assert.equal(tribe.resources.wood, 18);
  assert.equal(tribe.resources.stone, 11);
  assert.ok(getToolCombatBonus('spear') > getToolCombatBonus('none'));
  assert.ok(getToolGatherBonus('basket') > getToolGatherBonus('none'));
  assert.ok(getToolDefenseBonus('shield') > getToolDefenseBonus('none'));

  const ctx = {
    width: engine.width,
    height: engine.height,
    day: 2,
    deltaHours: 3,
    biomes: engine.biomes,
    elevation: engine.elevation,
    moisture: engine.moisture,
    fertility: engine.fertility,
    plantIndex: engine.plantIndex,
    plantGrowth: engine.plantGrowth,
    entities: engine.entities,
    carcasses: engine.carcasses,
    rng: new SeededRandom(999),
    deadIds: new Set<number>(),
  };

  const woodBeforeBuild = tribe.resources.wood;
  const shelter = engine.tribeSystem.tryConstructShelter(tribe, members, ctx);
  assert.ok(shelter !== null, 'tribe with abundant wood/stone should construct a shelter');
  assert.ok(tribe.resources.wood < woodBeforeBuild, 'construction must consume wood');
  assert.ok(isWalkableBiome(engine.biomes[shelter.y * engine.width + shelter.x] as BiomeType));
  assert.ok(getTribeDefenseScore(tribe, members) >= beforeDefense);
});

test('emergent diplomacy drives trade, alliances, disputes, and logistics-gated warfare with treaties', () => {
  const engine = new WorldEngine(64, 48, 33445, 'Diplomacy Test', 'balanced');
  assert.ok(engine.tribeSystem.tribes.length >= 2);
  const a = engine.tribeSystem.tribes[0];
  const b = engine.tribeSystem.tribes[1];
  const mA = engine.entities.filter((e) => e.tribeId === a.id);
  const mB = engine.entities.filter((e) => e.tribeId === b.id);
  const deadIds = new Set<number>();

  const makeCtx = (day: number) => ({
    width: engine.width,
    height: engine.height,
    day,
    deltaHours: 3,
    biomes: engine.biomes,
    elevation: engine.elevation,
    moisture: engine.moisture,
    fertility: engine.fertility,
    plantIndex: engine.plantIndex,
    plantGrowth: engine.plantGrowth,
    entities: engine.entities,
    carcasses: engine.carcasses,
    rng: new SeededRandom(4400 + day),
    deadIds,
  });

  // 1. Peace + surplus + cooperation => trade and alliance
  a.homeX = 12; a.homeY = 12;
  b.homeX = 48; b.homeY = 36;
  a.resources.food = 40; a.resources.wood = 30;
  b.resources.food = 40; b.resources.wood = 30;
  a.culture.cooperation = 0.85; b.culture.cooperation = 0.85;
  a.diplomacyCooldownHours = 0; b.diplomacyCooldownHours = 0;
  engine.tribeSystem.setRelation(a, b, 25, 'peace', 'Test hòa bình', 1);

  for (let d = 1; d <= 10; d++) {
    a.diplomacyCooldownHours = 0;
    b.diplomacyCooldownHours = 0;
    engine.tribeSystem.evaluatePairDiplomacy(a, b, mA, mB, makeCtx(d));
  }
  assert.ok(a.totalTrades > 0 && b.totalTrades > 0, 'surplus tribes should trade resources');
  assert.equal(a.relations[b.id].status, 'alliance', 'sustained cooperation and trade should form alliance');

  // 2. Border overlap + scarcity + high aggression => dispute -> deliberate war
  a.homeX = 24; a.homeY = 24;
  b.homeX = 29; b.homeY = 24;
  a.territoryRadius = 11; b.territoryRadius = 11;
  a.culture.aggression = 0.9; b.culture.aggression = 0.85;
  a.resources.food = 12; b.resources.food = 6;
  engine.tribeSystem.setRelation(a, b, -30, 'border_dispute', 'Tranh chấp biên giới', 12);

  // Ensure attacker has >= 3 combat-capable fighters
  assert.ok(getTribeAttackForce(mA).length >= 3, 'tribe A should have >= 3 fighters');

  for (let d = 12; d <= 20; d++) {
    engine.tribeSystem.evaluatePairDiplomacy(a, b, mA, mB, makeCtx(d));
    if (engine.tribeSystem.wars.length > 0) break;
  }
  assert.equal(engine.tribeSystem.wars.length, 1, 'disputed aggressive tribes with logistics should declare war');
  const war = engine.tribeSystem.wars[0];
  assert.equal(a.relations[b.id].status, 'war');

  // 3. Step war until resolution (real food spent, exhaustion, treaty)
  const carcassesBefore = engine.carcasses.length;
  for (let s = 0; s < 40; s++) {
    const day = 21 + Math.floor(s / 4);
    engine.tribeSystem.step({ ...makeCtx(day), deltaHours: 3.1 });
    if (engine.tribeSystem.warHistory.length > 0) break;
  }
  assert.ok(engine.tribeSystem.warHistory.length >= 1, 'war must conclude with a peace treaty record');
  assert.equal(a.relations[b.id].status, 'truce', 'post-war relation must enter truce');
  assert.ok(war.attackerFoodSpent > 0 || war.defenderFoodSpent > 0, 'war must consume food logistics');
  assert.ok(deadIds.size >= 0 && engine.carcasses.length >= carcassesBefore);
});

test('expandWorld shifts tribe homes and shelters, and v3 save/load round-trips cleanly', () => {
  const engine = new WorldEngine(64, 48, 60606, 'Tribe Save Test', 'balanced');
  for (let i = 0; i < 30; i++) engine.step(0.25);

  const firstTribe = engine.tribeSystem.tribes[0];
  const origHomeX = firstTribe.homeX;
  const origShelterX = firstTribe.shelters[0].x;

  engine.expandWorld(6);
  assert.equal(firstTribe.homeX, origHomeX + 6);
  assert.equal(firstTribe.shelters[0].x, origShelterX + 6);

  const v3 = engine.serialize();
  assert.equal(v3.version, SAVE_SCHEMA_VERSION);
  assert.ok(Array.isArray(v3.tribes) && v3.tribes.length >= 3);

  const loaded = WorldEngine.deserialize(JSON.parse(JSON.stringify(v3)));
  assert.equal(loaded.tribeSystem.tribes.length, engine.tribeSystem.tribes.length);
  assert.equal(loaded.tribeSystem.tribes[0].homeX, firstTribe.homeX);
  assert.equal(loaded.tribeSystem.tribes[0].name, firstTribe.name);

  const loadedSapient = loaded.entities.find((e) => e.tribeId === firstTribe.id);
  assert.ok(loadedSapient && loadedSapient.cognition, 'sapient cognition and tribeId must persist');

  // Legacy v2 save without tribe fields loads safely
  const legacyV2: SerializedWorld = {
    ...v3,
    version: 2,
    tribes: undefined,
    wars: undefined,
    warHistory: undefined,
    tribeLogs: undefined,
  };
  const loadedV2 = WorldEngine.deserialize(legacyV2);
  assert.equal(loadedV2.tribeSystem.tribes.length, 0);
});

test('multiple tribes coexist autonomously across 8+ simulated days without NaN or errors', () => {
  const engine = new WorldEngine(96, 64, 42071, 'Coexist', 'large');
  assert.ok(engine.tribeSystem.tribes.length >= 4);

  // 8+ game days: 1200 * 0.3s * 0.55 h/s ≈ 198h ≈ 8.25 days
  engine.setLodFocus(48, 32, 18);
  for (let i = 0; i < 1200; i++) {
    engine.step(0.3);
  }

  const stats = engine.getStats();
  assert.ok(engine.time.day >= 8, `expected day >= 8, got ${engine.time.day}`);
  assert.ok(stats.activeTribes >= 2, `expected >= 2 surviving tribes, got ${stats.activeTribes}`);
  assert.ok(stats.totalShelters >= 4, `expected tribes to build/keep shelters, got ${stats.totalShelters}`);
  assert.ok(engine.tribeSystem.logs.length >= 5, 'autonomous tribes should produce real chronicle logs');

  for (const t of engine.tribeSystem.tribes) {
    assert.ok(Number.isFinite(t.resources.food) && Number.isFinite(t.resources.wood));
    assert.ok(Number.isFinite(t.homeX) && Number.isFinite(t.homeY));
  }
});

// ==================== PHASE 4: CIVILIZATION, WORLD HISTORY & MODES ====================

test('civilization advances through all 6 stages organically with laws, techs, cities, and history', () => {
  const engine = new WorldEngine(64, 48, 70707, 'Civ Test', 'balanced');
  const prosper = engine.tribeSystem.tribes[0];
  const lagging = engine.tribeSystem.tribes[1];
  const members = engine.entities.filter((e) => e.tribeId === prosper.id);
  assert.ok(prosper && lagging && members.length >= 4);

  const historyEvents: string[] = [];
  const makeCtx = (day: number) => ({
    width: engine.width,
    height: engine.height,
    day,
    deltaHours: 3,
    biomes: engine.biomes,
    elevation: engine.elevation,
    moisture: engine.moisture,
    fertility: engine.fertility,
    plantIndex: engine.plantIndex,
    plantGrowth: engine.plantGrowth,
    entities: engine.entities,
    carcasses: engine.carcasses,
    rng: new SeededRandom(9000 + day),
    deadIds: new Set<number>(),
    onHistory: (kind: string, title: string, detail: string, x?: number, y?: number, color?: string) => {
      historyEvents.push(kind);
      engine.addWorldHistory(kind as Parameters<typeof engine.addWorldHistory>[0], title, detail, x, y, color);
    },
  });

  // Start lagging tribe poor so not all tribes are forced to advance
  lagging.resources.knowledge = 2;
  lagging.resources.food = 6;
  lagging.resources.wood = 2;
  lagging.resources.stone = 1;

  // Give prosper real resources & knowledge progressively across days
  prosper.resources.food = 60;
  prosper.resources.wood = 90;
  prosper.resources.stone = 60;
  prosper.totalTrades = 6;

  // Push through stages via real buildings + tech unlocks
  const ensureBuilding = (type: typeof prosper.shelters[number]['type']) => {
    if (!prosper.shelters.some((s) => s.type === type)) {
      prosper.shelters.push({
        id: engine.tribeSystem.nextShelterId++,
        type,
        x: Math.floor(prosper.homeX) + prosper.shelters.length % 3,
        y: Math.floor(prosper.homeY) + Math.floor(prosper.shelters.length / 3),
        hp: 100,
        maxHp: 100,
        builtDay: 2,
      });
    }
  };

  prosper.resources.knowledge = 12;
  ensureBuilding('granary');
  engine.tribeSystem.evaluateTechnologies(prosper, members, makeCtx(2));
  assert.equal(engine.tribeSystem.evaluateCivilizationStage(prosper, members, makeCtx(2)), 'tribal');

  prosper.resources.knowledge = 28;
  ensureBuilding('watchtower');
  ensureBuilding('totem');
  engine.tribeSystem.evaluateTechnologies(prosper, members, makeCtx(4));
  assert.equal(engine.tribeSystem.evaluateCivilizationStage(prosper, members, makeCtx(4)), 'settled');
  assert.ok(prosper.law && prosper.law !== 'customary', 'settled tribe should adopt a written law');

  prosper.resources.knowledge = 46;
  ensureBuilding('farm');
  engine.tribeSystem.evaluateTechnologies(prosper, members, makeCtx(6));
  assert.equal(engine.tribeSystem.evaluateCivilizationStage(prosper, members, makeCtx(6)), 'agricultural');
  assert.ok(prosper.techs?.includes('agriculture'));

  prosper.resources.knowledge = 75;
  ensureBuilding('city_hall');
  prosper.cityName = 'Lam Giang';
  engine.tribeSystem.evaluateTechnologies(prosper, members, makeCtx(9));
  assert.equal(engine.tribeSystem.evaluateCivilizationStage(prosper, members, makeCtx(9)), 'civilization');
  assert.ok(prosper.techs?.includes('writing'));

  prosper.resources.knowledge = 120;
  ensureBuilding('workshop');
  engine.tribeSystem.evaluateTechnologies(prosper, members, makeCtx(12));
  assert.equal(engine.tribeSystem.evaluateCivilizationStage(prosper, members, makeCtx(12)), 'technological');
  assert.ok(prosper.techs?.includes('bronze_tools'));

  // Lagging tribe stayed primitive — not all tribes are forced to highest stage
  assert.equal(lagging.civStage, 'primitive');
  assert.ok(historyEvents.includes('civ_advance'));

  const stats = engine.getStats();
  assert.equal(stats.maxCivStage, 'technological');
  assert.ok(stats.civilizationsCount >= 1);
  assert.ok(stats.citiesCount >= 1);
  assert.ok(stats.totalTerritoryTiles > 0);
  assert.ok(stats.envHealth >= 0 && stats.envHealth <= 100);
});

test('creator brushes modify terrain, erase entities, and adjust global climate', () => {
  const engine = new WorldEngine(48, 36, 51515, 'Creator Test', 'balanced');
  engine.gameMode = 'creator';

  // Terrain brush: forest -> desert -> water
  const changedDesert = engine.applyTerrainBrush(24, 18, 'desert', 1);
  assert.ok(changedDesert > 0);
  const idx = 18 * engine.width + 24;
  assert.equal(engine.biomes[idx], BiomeType.Desert);
  assert.ok(engine.moisture[idx] <= 0.1);

  const changedWater = engine.applyTerrainBrush(24, 18, 'water', 1);
  assert.ok(changedWater > 0);
  assert.equal(engine.biomes[idx], BiomeType.Lake);
  assert.equal(engine.moisture[idx], 1);

  // Climate controls
  const baseTemp = engine.getTileTemperature(idx);
  engine.setGlobalTempOffset(8);
  assert.equal(engine.getTileTemperature(idx), Math.round((baseTemp + 8) * 10) / 10);
  engine.setWeather(WeatherType.Rain);
  assert.equal(engine.time.weather, WeatherType.Rain);

  // Erase brush
  const target = engine.entities[0];
  const beforeCount = engine.entities.length;
  const erased = engine.applyEraseBrush(target.x, target.y, 1.5);
  assert.ok(erased >= 1);
  assert.ok(engine.entities.length < beforeCount);
});

test('survival mode enforces intervention energy budget and recharges slowly over time', () => {
  const engine = new WorldEngine(48, 36, 61616, 'Survival Test', 'balanced');
  engine.gameMode = 'survival';
  engine.survivalEnergy = 30;

  assert.equal(engine.consumeSurvivalEnergy(SURVIVAL_COSTS.spawn), true);
  assert.equal(engine.survivalEnergy, 5);
  // Cannot afford rain (12) now
  assert.equal(engine.consumeSurvivalEnergy(SURVIVAL_COSTS.rain), false);
  assert.equal(engine.survivalEnergy, 5);

  // Advance several game steps so energy regenerates
  for (let i = 0; i < 60; i++) engine.step(0.5);
  assert.ok(engine.survivalEnergy > 5 && engine.survivalEnergy <= SURVIVAL_ENERGY_MAX);
});

test('world history records events and v4 save/load round-trips cleanly with v3 compatibility', () => {
  const engine = new WorldEngine(64, 48, 81818, 'History Save', 'balanced');
  // Seeded tribes immediately recorded in worldHistory
  assert.ok(engine.worldHistory.some((h) => h.kind === 'tribe_found'));

  engine.gameMode = 'survival';
  engine.globalTempOffset = -3;
  engine.survivalEnergy = 62;
  engine.addWorldHistory('city', 'Thành phố Lam Giang', 'Xây dựng tại (20, 20)', 20, 20, '#f5d27a');

  const v4 = engine.serialize();
  assert.equal(v4.version, SAVE_SCHEMA_VERSION);
  assert.equal(v4.version, 4);

  const loaded = WorldEngine.deserialize(JSON.parse(JSON.stringify(v4)));
  assert.equal(loaded.gameMode, 'survival');
  assert.equal(loaded.globalTempOffset, -3);
  assert.equal(loaded.survivalEnergy, 62);
  assert.ok(loaded.worldHistory.some((h) => h.kind === 'city' && h.title === 'Thành phố Lam Giang'));

  // Legacy v3 save without Phase 4 fields loads safely
  const legacyV3: SerializedWorld = {
    ...v4,
    version: 3,
    worldHistory: undefined,
    gameMode: undefined,
    globalTempOffset: undefined,
    survivalEnergy: undefined,
  };
  const loadedV3 = WorldEngine.deserialize(legacyV3);
  assert.equal(loadedV3.gameMode, 'observer');
  assert.equal(loadedV3.globalTempOffset, 0);
  assert.equal(loadedV3.survivalEnergy, SURVIVAL_ENERGY_MAX);
});
