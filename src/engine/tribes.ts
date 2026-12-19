import { SeededRandom } from './prng';
import { speciesRegistry } from './speciesRegistry';
import {
  ActiveWar,
  BiomeType,
  Carcass,
  CIV_STAGE_NAMES_VI,
  CIV_STAGE_ORDER,
  CivilizationStage,
  Entity,
  IndividualCognition,
  isWalkableBiome,
  LAW_NAMES_VI,
  MemoryEntry,
  MemoryKind,
  RelationStatus,
  SHELTER_NAMES_VI,
  ShelterType,
  TECH_NAMES_VI,
  TechId,
  TOOL_NAMES_VI,
  ToolType,
  TribeCulture,
  TribeEventLog,
  TribeLaw,
  TribeRelation,
  TribeRole,
  TribeShelter,
  TribeState,
  WarRecord,
  WorldHistoryKind,
} from './types';

const CITY_NAME_PREFIXES = [
  'Bình An',
  'Mộc Thành',
  'Thạch Sơn',
  'Lam Giang',
  'Thiên Mộc',
  'Hòa Quang',
  'Cổ Lâm',
  'Ngọc Tuyền',
  'Đông Khê',
  'Thanh Vân',
];

export function getCivStageIndex(stage?: CivilizationStage): number {
  const idx = CIV_STAGE_ORDER.indexOf(stage ?? 'primitive');
  return idx >= 0 ? idx : 0;
}

export function chooseTribeLaw(culture: TribeCulture): TribeLaw {
  if (culture.aggression >= 0.6) return 'martial';
  if (culture.cooperation >= 0.66) return 'communal';
  if (culture.toolCraft >= 0.62) return 'scholarly';
  if (culture.curiosity >= 0.6) return 'mercantile';
  if (culture.tradition >= 0.65) return 'conservation';

  // Pick the strongest cultural axis so settled civilizations always adopt a codified law
  const ranked: Array<{ law: TribeLaw; value: number }> = [
    { law: 'communal', value: culture.cooperation },
    { law: 'scholarly', value: culture.toolCraft },
    { law: 'mercantile', value: culture.curiosity },
    { law: 'conservation', value: culture.tradition },
    { law: 'martial', value: culture.aggression },
  ];
  ranked.sort((a, b) => b.value - a.value);
  return ranked[0].law;
}

const TRIBE_NAMES_FOLK = [
  'Tộc Lá Xanh',
  'Tộc Sông Bạc',
  'Tộc Gió Bắc',
  'Tộc Đá Đỏ',
  'Tộc Nắng Sớm',
  'Tộc Sồi Già',
  'Tộc Suối Nguồn',
  'Tộc Thung Lũng',
];

const TRIBE_NAMES_APE = [
  'Bầy Đá Mây',
  'Bầy Đỉnh Sương',
  'Bầy Rừng Sâu',
  'Bầy Vách Cao',
  'Bầy Hẻm Đỏ',
  'Bầy Thông Xanh',
];

const TRIBE_COLORS = [
  '#4f9e69',
  '#4a8ec2',
  '#d46a4a',
  '#c9a243',
  '#966bc2',
  '#3fa19b',
  '#d16d88',
  '#7e9c46',
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function pickCultureCustom(culture: TribeCulture): string {
  if (culture.aggression > 0.65) return 'Chiến binh giữ bờ cõi';
  if (culture.cooperation > 0.68) return 'Đoàn kết chia sẻ';
  if (culture.toolCraft > 0.65) return 'Khéo tay chế tác';
  if (culture.curiosity > 0.65) return 'Thám hiểm & du cư';
  if (culture.tradition > 0.65) return 'Tôn kính trưởng lão';
  return 'Cân bằng tự nhiên';
}

export function createTribeCulture(rng: SeededRandom, speciesId: string): TribeCulture {
  const aggBias = speciesId === 'ape' ? 0.08 : 0;
  const craftBias = speciesId === 'folk' ? 0.1 : -0.05;
  const culture: TribeCulture = {
    aggression: clamp(0.32 + aggBias + rng.range(-0.18, 0.32), 0.1, 0.92),
    cooperation: clamp(0.54 + rng.range(-0.22, 0.28), 0.15, 0.95),
    curiosity: clamp(0.48 + rng.range(-0.2, 0.3), 0.15, 0.95),
    tradition: clamp(0.5 + rng.range(-0.2, 0.28), 0.15, 0.95),
    toolCraft: clamp(0.45 + craftBias + rng.range(-0.18, 0.3), 0.12, 0.95),
    customName: '',
  };
  culture.customName = pickCultureCustom(culture);
  return culture;
}

export function createInitialCognition(
  rng: SeededRandom,
  speciesId: string,
  day: number,
  homeX: number,
  homeY: number,
  role: TribeRole = 'gatherer'
): IndividualCognition {
  const baseInt = speciesId === 'folk' ? 0.72 : 0.6;
  return {
    intelligence: clamp(baseInt + rng.range(-0.14, 0.2), 0.35, 1),
    role,
    tool: rng.next() < 0.2 ? 'stick' : 'none',
    skills: {
      foraging: clamp(0.25 + rng.range(0, 0.25), 0.05, 1),
      hunting: clamp(0.2 + rng.range(0, 0.22), 0.05, 1),
      crafting: clamp(0.18 + rng.range(0, 0.2), 0.05, 1),
      combat: clamp(0.2 + rng.range(0, 0.2), 0.05, 1),
      building: clamp(0.18 + rng.range(0, 0.2), 0.05, 1),
    },
    memory: [
      { kind: 'shelter', x: Math.round(homeX), y: Math.round(homeY), day, label: 'Nơi cư trú bộ tộc' },
    ],
    socialTrust: clamp(0.55 + rng.range(-0.15, 0.25), 0.2, 1),
    lastCommLabel: 'Nhập tộc',
    lastCommDay: day,
  };
}

/** Inherit intelligence, baseline cultural knowledge, and home memory across generations */
export function inheritCognition(
  rng: SeededRandom,
  parentA: IndividualCognition,
  parentB: IndividualCognition | undefined,
  day: number,
  homeX: number,
  homeY: number
): IndividualCognition {
  const b = parentB ?? parentA;
  const blend = (x: number, y: number, scale = 0.06) => {
    const raw = (x + y) * 0.5 + (rng.next() < 0.3 ? (rng.next() - 0.5) * scale * 2 : 0);
    return clamp(Math.round(raw * 100) / 100, 0.05, 1);
  };
  const baseMem: MemoryEntry[] = [
    { kind: 'shelter', x: Math.round(homeX), y: Math.round(homeY), day, label: 'Lều quê hương' },
  ];
  const inheritedSpot = parentA.memory.find((m) => m.kind === 'food' || m.kind === 'water');
  if (inheritedSpot) {
    baseMem.push({ ...inheritedSpot, day });
  }
  return {
    intelligence: clamp(
      Math.round((((parentA.intelligence + b.intelligence) * 0.5) + rng.range(-0.04, 0.05)) * 100) / 100,
      0.35,
      1
    ),
    role: 'gatherer',
    tool: 'none',
    skills: {
      // Intergenerational knowledge transfer (children inherit ~55% of parents' learned mastery)
      foraging: blend(parentA.skills.foraging * 0.58, b.skills.foraging * 0.58, 0.05),
      hunting: blend(parentA.skills.hunting * 0.55, b.skills.hunting * 0.55, 0.05),
      crafting: blend(parentA.skills.crafting * 0.55, b.skills.crafting * 0.55, 0.05),
      combat: blend(parentA.skills.combat * 0.55, b.skills.combat * 0.55, 0.05),
      building: blend(parentA.skills.building * 0.55, b.skills.building * 0.55, 0.05),
    },
    memory: baseMem,
    socialTrust: clamp(0.6 + rng.range(-0.1, 0.2), 0.2, 1),
    lastCommLabel: 'Học từ cha mẹ',
    lastCommDay: day,
  };
}

/** Add or refresh a remembered location/event (capped at 8 memories) */
export function rememberLocation(
  cog: IndividualCognition,
  kind: MemoryKind,
  x: number,
  y: number,
  day: number,
  label: string,
  relatedTribeId?: number
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const idx = cog.memory.findIndex(
    (m) => m.kind === kind && Math.hypot(m.x - rx, m.y - ry) <= 3
  );
  const entry: MemoryEntry = { kind, x: rx, y: ry, day, label, relatedTribeId };
  if (idx >= 0) {
    cog.memory[idx] = entry;
  } else {
    cog.memory.unshift(entry);
    if (cog.memory.length > 8) cog.memory.pop();
  }
}

/** Peer-to-peer communication & knowledge sharing between tribe-mates */
export function learnFromPeer(
  teacher: IndividualCognition,
  learner: IndividualCognition,
  day: number
): boolean {
  const gain = 0.035 + teacher.intelligence * 0.04;
  let learned = false;
  const keys: Array<keyof IndividualCognition['skills']> = [
    'foraging',
    'hunting',
    'crafting',
    'combat',
    'building',
  ];
  for (const k of keys) {
    if (teacher.skills[k] > learner.skills[k] + 0.05) {
      learner.skills[k] = clamp(
        Math.round((learner.skills[k] + (teacher.skills[k] - learner.skills[k]) * gain * 3.2) * 100) / 100,
        0,
        1
      );
      learned = true;
    }
  }
  // Share one helpful food/water/danger memory
  const shared = teacher.memory.find((m) => m.kind === 'food' || m.kind === 'water' || m.kind === 'danger');
  if (shared) {
    rememberLocation(learner, shared.kind, shared.x, shared.y, day, shared.label, shared.relatedTribeId);
    learned = true;
  }
  if (learned) {
    teacher.lastCommLabel = 'Truyền kỹ năng';
    teacher.lastCommDay = day;
    learner.lastCommLabel = 'Học hỏi đồng loại';
    learner.lastCommDay = day;
    learner.socialTrust = clamp(learner.socialTrust + 0.04, 0, 1);
  }
  return learned;
}

export function getToolGatherBonus(tool: ToolType): number {
  if (tool === 'plow') return 2.15;
  if (tool === 'basket') return 1.55;
  if (tool === 'stick') return 1.18;
  return 1;
}

export function getToolCombatBonus(tool: ToolType): number {
  if (tool === 'iron_spear') return 2.05;
  if (tool === 'spear') return 1.55;
  if (tool === 'shield') return 1.2;
  if (tool === 'stick') return 1.18;
  return 1;
}

export function getToolDefenseBonus(tool: ToolType): number {
  if (tool === 'shield') return 1.65;
  if (tool === 'iron_spear') return 1.45;
  if (tool === 'spear') return 1.22;
  if (tool === 'stick') return 1.1;
  return 1;
}

export function getTribeDefenseScore(tribe: TribeState, members: readonly Entity[]): number {
  let score = 1.5;
  for (const s of tribe.shelters) {
    if (s.type === 'watchtower') score += 3.2;
    else if (s.type === 'city_hall') score += 4.2;
    else if (s.type === 'workshop') score += 1.5;
    else if (s.type === 'hut') score += 0.9;
    else if (s.type === 'granary') score += 0.5;
    else if (s.type === 'market') score += 0.7;
    else if (s.type === 'farm') score += 0.4;
    else if (s.type === 'totem') score += 0.8;
  }
  if (tribe.law === 'martial') score *= 1.18;
  if (tribe.techs?.includes('masonry')) score += 2.2;
  if (tribe.techs?.includes('engineering')) score += 3.0;
  for (const m of members) {
    const tool = m.cognition?.tool ?? 'none';
    const role = m.cognition?.role;
    if (role === 'guard' || role === 'leader' || role === 'hunter') {
      score += 1.0 * getToolDefenseBonus(tool);
    }
  }
  return Math.round(score * 10) / 10;
}

export function getTribeAttackForce(members: readonly Entity[]): Entity[] {
  return members.filter((m) => {
    const role = m.cognition?.role;
    return (
      m.health > m.maxHealth * 0.35 &&
      (role === 'hunter' || role === 'guard' || role === 'scout' || role === 'leader')
    );
  });
}

export interface TribeStepContext {
  width: number;
  height: number;
  day: number;
  deltaHours: number;
  biomes: Uint8Array;
  elevation: Float32Array;
  moisture: Float32Array;
  fertility: Float32Array;
  plantIndex: Uint8Array;
  plantGrowth: Float32Array;
  entities: Entity[];
  carcasses: Carcass[];
  rng: SeededRandom;
  deadIds: Set<number>;
  onLog?: (log: TribeEventLog) => void;
  onNotify?: (message: string, x: number, y: number, color: string) => void;
  onHistory?: (
    kind: WorldHistoryKind,
    title: string,
    detail: string,
    x?: number,
    y?: number,
    color?: string
  ) => void;
}

export class TribeSystem {
  public tribes: TribeState[] = [];
  public wars: ActiveWar[] = [];
  public warHistory: WarRecord[] = [];
  public logs: TribeEventLog[] = [];

  public nextTribeId = 1;
  public nextShelterId = 1;
  public nextWarId = 1;
  public nextLogId = 1;

  private diplomacyTickAcc = 0;

  public reset(): void {
    this.tribes = [];
    this.wars = [];
    this.warHistory = [];
    this.logs = [];
    this.nextTribeId = 1;
    this.nextShelterId = 1;
    this.nextWarId = 1;
    this.nextLogId = 1;
    this.diplomacyTickAcc = 0;
  }

  public addLog(
    day: number,
    kind: TribeEventLog['kind'],
    tribeName: string,
    message: string
  ): void {
    this.logs.unshift({
      id: this.nextLogId++,
      day,
      kind,
      tribeName,
      message,
    });
    if (this.logs.length > 60) this.logs.pop();
  }

  private pickTribeName(speciesId: string, usedNames: Set<string>, idFallback: number): string {
    const pool = speciesId === 'ape' ? TRIBE_NAMES_APE : TRIBE_NAMES_FOLK;
    for (const candidate of pool) {
      if (!usedNames.has(candidate)) return candidate;
    }
    return speciesId === 'ape' ? `Bầy Núi #${idFallback}` : `Tộc Rừng #${idFallback}`;
  }

  public createTribe(
    rng: SeededRandom,
    speciesId: string,
    homeX: number,
    homeY: number,
    day: number,
    customName?: string,
    initialFood = 18
  ): TribeState {
    const id = this.nextTribeId++;
    const used = new Set(this.tribes.map((t) => t.name));
    const name = customName || this.pickTribeName(speciesId, used, id);
    const color = TRIBE_COLORS[(id - 1) % TRIBE_COLORS.length];
    const culture = createTribeCulture(rng, speciesId);

    const tribe: TribeState = {
      id,
      name,
      speciesId,
      color,
      homeX,
      homeY,
      territoryRadius: 9,
      leaderId: null,
      foundedDay: day,
      resources: {
        food: initialFood,
        wood: 12,
        stone: 6,
        knowledge: 4,
      },
      shelters: [
        {
          id: this.nextShelterId++,
          type: 'hut',
          x: Math.floor(homeX),
          y: Math.floor(homeY),
          hp: 60,
          maxHp: 60,
          builtDay: day,
        },
      ],
      culture,
      relations: {},
      diplomacyCooldownHours: 8,
      migrateCooldownHours: 36,
      warsWon: 0,
      warsLost: 0,
      totalTrades: 0,
      alive: true,
      civStage: 'primitive',
      law: 'customary',
      techs: ['fire'],
      cityName: null,
    };

    // Initialize neutral relations with existing tribes
    for (const other of this.tribes) {
      if (!other.alive) continue;
      const startScore = other.speciesId === speciesId ? 8 : -6;
      tribe.relations[other.id] = {
        targetTribeId: other.id,
        score: startScore,
        status: 'peace',
        reason: other.speciesId === speciesId ? 'Cùng loài, chưa có xung đột' : 'Khác loài, còn dè chừng',
        truceUntilDay: 0,
        lastChangedDay: day,
        warId: null,
      };
      other.relations[tribe.id] = {
        targetTribeId: tribe.id,
        score: startScore,
        status: 'peace',
        reason: other.speciesId === speciesId ? 'Cùng loài, chưa có xung đột' : 'Khác loài, còn dè chừng',
        truceUntilDay: 0,
        lastChangedDay: day,
        warId: null,
      };
    }

    this.tribes.push(tribe);
    this.addLog(day, 'found', name, `${name} lập trại tại (${Math.floor(homeX)}, ${Math.floor(homeY)}).`);
    return tribe;
  }

  public getTribe(tribeId: number | null | undefined): TribeState | undefined {
    if (!tribeId) return undefined;
    return this.tribes.find((t) => t.id === tribeId && t.alive);
  }

  public getMembersMap(entities: readonly Entity[]): Map<number, Entity[]> {
    const map = new Map<number, Entity[]>();
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.tribeId) continue;
      let arr = map.get(e.tribeId);
      if (!arr) {
        arr = [];
        map.set(e.tribeId, arr);
      }
      arr.push(e);
    }
    return map;
  }

  public getRelation(a: TribeState, bId: number): TribeRelation | undefined {
    return a.relations[bId];
  }

  public setRelation(a: TribeState, b: TribeState, score: number, status: RelationStatus, reason: string, day: number, truceUntilDay = 0, warId: number | null = null): void {
    const clamped = clamp(Math.round(score), -100, 100);
    a.relations[b.id] = {
      targetTribeId: b.id,
      score: clamped,
      status,
      reason,
      truceUntilDay: truceUntilDay || a.relations[b.id]?.truceUntilDay || 0,
      lastChangedDay: day,
      warId,
    };
    b.relations[a.id] = {
      targetTribeId: a.id,
      score: clamped,
      status,
      reason,
      truceUntilDay: truceUntilDay || b.relations[a.id]?.truceUntilDay || 0,
      lastChangedDay: day,
      warId,
    };
  }

  /** Assign leader, elders, gatherers, hunters, builders, guards, and scouts dynamically */
  public assignRolesAndLeader(tribe: TribeState, members: Entity[], day: number): void {
    if (members.length === 0) {
      tribe.leaderId = null;
      return;
    }

    // Choose leader by intelligence + combat + age wisdom
    let bestLeader = members[0];
    let bestScore = -1;
    for (const m of members) {
      const cog = m.cognition;
      if (!cog) continue;
      const sc =
        cog.intelligence * 2.1 +
        cog.skills.combat * 0.7 +
        cog.skills.foraging * 0.4 +
        cog.socialTrust * 0.9 +
        Math.min(0.6, m.ageDays * 0.04);
      if (sc > bestScore) {
        bestScore = sc;
        bestLeader = m;
      }
    }
    tribe.leaderId = bestLeader.id;

    // Sort remaining by role suitability
    const others = members.filter((m) => m.id !== bestLeader.id);
    if (bestLeader.cognition) {
      bestLeader.cognition.role = 'leader';
    }

    const needFood = tribe.resources.food < members.length * 2.5;
    const needDefense = this.wars.some(
      (w) => w.attackerTribeId === tribe.id || w.defenderTribeId === tribe.id
    );
    const total = others.length;

    others.forEach((m, idx) => {
      const cog = m.cognition;
      if (!cog) return;
      const def = speciesRegistry.get(m.speciesId);
      if (def && m.ageDays > def.maxAgeDays * 0.68 && idx % 3 === 0) {
        cog.role = 'elder';
      } else if (needDefense && idx < Math.max(2, Math.ceil(total * 0.42))) {
        cog.role = idx % 3 === 0 ? 'hunter' : 'guard';
      } else if (needFood) {
        cog.role = idx % 4 === 0 ? 'hunter' : 'gatherer';
      } else {
        const mod = idx % 6;
        if (mod === 0 || mod === 1) cog.role = 'gatherer';
        else if (mod === 2) cog.role = 'hunter';
        else if (mod === 3) cog.role = 'builder';
        else if (mod === 4) cog.role = 'guard';
        else cog.role = 'scout';
      }

      // Ensure home memory is fresh
      if (day - cog.lastCommDay > 2) {
        rememberLocation(cog, 'shelter', tribe.homeX, tribe.homeY, day, tribe.name);
      }
    });
  }

  /** Craft or upgrade a tool for a tribe member using stockpiled wood/stone & unlocked techs */
  public tryCraftTool(tribe: TribeState, member: Entity, day: number): ToolType | null {
    const cog = member.cognition;
    if (!cog) return null;

    const hasBronze = tribe.techs?.includes('bronze_tools') ?? false;
    const hasAgri = tribe.techs?.includes('agriculture') ?? false;

    // Upgrade existing tools when higher technology is unlocked
    if (
      hasBronze &&
      (cog.role === 'hunter' || cog.role === 'guard' || cog.role === 'leader') &&
      cog.tool !== 'iron_spear' &&
      cog.tool !== 'shield' &&
      tribe.resources.wood >= 2 &&
      tribe.resources.stone >= 3
    ) {
      tribe.resources.wood -= 2;
      tribe.resources.stone -= 3;
      cog.tool = 'iron_spear';
      cog.skills.crafting = clamp(cog.skills.crafting + 0.08, 0, 1);
      cog.lastCommLabel = `Rèn ${TOOL_NAMES_VI.iron_spear}`;
      cog.lastCommDay = day;
      return 'iron_spear';
    }

    if (
      hasAgri &&
      cog.role === 'gatherer' &&
      cog.tool !== 'plow' &&
      tribe.resources.wood >= 2 &&
      tribe.resources.stone >= 2
    ) {
      tribe.resources.wood -= 2;
      tribe.resources.stone -= 2;
      cog.tool = 'plow';
      cog.skills.crafting = clamp(cog.skills.crafting + 0.06, 0, 1);
      cog.lastCommLabel = `Chế ${TOOL_NAMES_VI.plow}`;
      cog.lastCommDay = day;
      return 'plow';
    }

    if (cog.tool !== 'none') return null;

    if (
      (cog.role === 'hunter' || cog.role === 'guard' || cog.role === 'leader') &&
      tribe.resources.wood >= 2 &&
      tribe.resources.stone >= 1
    ) {
      tribe.resources.wood -= 2;
      tribe.resources.stone -= 1;
      cog.tool = cog.role === 'guard' ? 'shield' : 'spear';
      cog.skills.crafting = clamp(cog.skills.crafting + 0.06, 0, 1);
      cog.lastCommLabel = `Chế ${TOOL_NAMES_VI[cog.tool]}`;
      cog.lastCommDay = day;
      return cog.tool;
    }

    if (cog.role === 'gatherer' && tribe.resources.wood >= 2) {
      tribe.resources.wood -= 2;
      cog.tool = 'basket';
      cog.skills.crafting = clamp(cog.skills.crafting + 0.05, 0, 1);
      cog.lastCommLabel = `Chế ${TOOL_NAMES_VI[cog.tool]}`;
      cog.lastCommDay = day;
      return cog.tool;
    }

    if (tribe.resources.wood >= 1) {
      tribe.resources.wood -= 1;
      cog.tool = 'stick';
      cog.lastCommLabel = `Chế ${TOOL_NAMES_VI.stick}`;
      cog.lastCommDay = day;
      return 'stick';
    }
    return null;
  }

  /** Unlock technologies organically when real knowledge, buildings, and resources permit */
  public evaluateTechnologies(tribe: TribeState, members: Entity[], ctx: TribeStepContext): TechId[] {
    if (!tribe.techs) tribe.techs = ['fire'];
    const unlocked: TechId[] = [];
    const k = tribe.resources.knowledge;
    const has = (t: TechId) => tribe.techs!.includes(t);
    const hasShelter = (st: ShelterType) => tribe.shelters.some((s) => s.type === st);

    const tryUnlock = (id: TechId, condition: boolean) => {
      if (!has(id) && condition) {
        tribe.techs!.push(id);
        unlocked.push(id);
        this.addLog(ctx.day, 'learn', tribe.name, `${tribe.name} mở khóa công nghệ ${TECH_NAMES_VI[id]}.`);
      }
    };

    tryUnlock('stone_tools', k >= 8 && tribe.resources.stone >= 4);
    tryUnlock('pottery', k >= 16 && hasShelter('granary'));
    tryUnlock('agriculture', k >= 28 && hasShelter('granary') && tribe.resources.food >= 20);
    tryUnlock('masonry', k >= 36 && tribe.resources.stone >= 10 && tribe.shelters.length >= 4);
    tryUnlock('writing', k >= 52 && hasShelter('totem'));
    tryUnlock('bronze_tools', k >= 68 && has('stone_tools') && tribe.resources.stone >= 12);
    tryUnlock('irrigation', k >= 84 && has('agriculture') && hasShelter('farm'));
    tryUnlock('engineering', k >= 110 && has('masonry') && hasShelter('workshop') && members.length >= 7);

    return unlocked;
  }

  /** Advance tribe civilization through all 6 stages when real conditions are met */
  public evaluateCivilizationStage(tribe: TribeState, members: Entity[], ctx: TribeStepContext): CivilizationStage {
    const current: CivilizationStage = tribe.civStage ?? 'primitive';
    const curIdx = getCivStageIndex(current);
    if (!tribe.techs) tribe.techs = ['fire'];

    const hasShelter = (st: ShelterType) => tribe.shelters.some((s) => s.type === st);
    const k = tribe.resources.knowledge;
    let next: CivilizationStage = current;

    if (curIdx < 1 && tribe.shelters.length >= 2 && k >= 10 && members.length >= 4) {
      next = 'tribal';
    } else if (curIdx === 1 && tribe.shelters.length >= 4 && k >= 24 && members.length >= 5) {
      next = 'settled';
    } else if (curIdx === 2 && hasShelter('granary') && (hasShelter('farm') || tribe.techs.includes('agriculture')) && k >= 38) {
      next = 'agricultural';
    } else if (curIdx === 3 && hasShelter('city_hall') && tribe.techs.includes('writing') && k >= 64) {
      next = 'civilization';
    } else if (curIdx === 4 && hasShelter('workshop') && tribe.techs.includes('bronze_tools') && k >= 105 && tribe.totalTrades >= 4) {
      next = 'technological';
    }

    if (next !== current) {
      tribe.civStage = next;
      // Establish a real written law once settled/agricultural+
      if (getCivStageIndex(next) >= 2 && (!tribe.law || tribe.law === 'customary')) {
        tribe.law = chooseTribeLaw(tribe.culture);
      }
      const msg = `${tribe.name} bước vào thời kỳ ${CIV_STAGE_NAMES_VI[next]}${tribe.law ? ` (${LAW_NAMES_VI[tribe.law]})` : ''}.`;
      this.addLog(ctx.day, 'learn', tribe.name, msg);
      ctx.onHistory?.('civ_advance', `${tribe.name}: ${CIV_STAGE_NAMES_VI[next]}`, msg, tribe.homeX, tribe.homeY, tribe.color);
      ctx.onNotify?.(`${tribe.name} đạt ${CIV_STAGE_NAMES_VI[next]}!`, tribe.homeX, tribe.homeY, '#f0be67');
    }

    return tribe.civStage ?? 'primitive';
  }

  /** Build a new hut, granary, watchtower, totem, farm, market, city_hall, or workshop near tribe home */
  public tryConstructShelter(
    tribe: TribeState,
    members: Entity[],
    ctx: TribeStepContext
  ): TribeShelter | null {
    if (tribe.shelters.length >= 13) return null;

    const huts = tribe.shelters.filter((s) => s.type === 'hut').length;
    const granaries = tribe.shelters.filter((s) => s.type === 'granary').length;
    const towers = tribe.shelters.filter((s) => s.type === 'watchtower').length;
    const totems = tribe.shelters.filter((s) => s.type === 'totem').length;
    const farms = tribe.shelters.filter((s) => s.type === 'farm').length;
    const markets = tribe.shelters.filter((s) => s.type === 'market').length;
    const cityHalls = tribe.shelters.filter((s) => s.type === 'city_hall').length;
    const workshops = tribe.shelters.filter((s) => s.type === 'workshop').length;
    const techs = tribe.techs ?? [];

    let desired: ShelterType | null = null;
    if (members.length >= huts * 5 + 2 && tribe.resources.wood >= 6) desired = 'hut';
    else if (granaries < 1 && tribe.resources.food >= 16 && tribe.resources.wood >= 5 && tribe.resources.stone >= 2) desired = 'granary';
    else if (towers < 1 && tribe.resources.wood >= 5 && tribe.resources.stone >= 4) desired = 'watchtower';
    else if (totems < 1 && tribe.resources.knowledge >= 10 && tribe.resources.wood >= 4 && tribe.resources.stone >= 3) desired = 'totem';
    else if (farms < 2 && techs.includes('agriculture') && tribe.resources.wood >= 5 && tribe.resources.stone >= 2) desired = 'farm';
    else if (markets < 1 && getCivStageIndex(tribe.civStage) >= 2 && tribe.resources.wood >= 6 && tribe.resources.stone >= 4) desired = 'market';
    else if (cityHalls < 1 && getCivStageIndex(tribe.civStage) >= 3 && tribe.resources.wood >= 10 && tribe.resources.stone >= 8 && tribe.resources.knowledge >= 50) desired = 'city_hall';
    else if (workshops < 1 && cityHalls >= 1 && tribe.resources.wood >= 8 && tribe.resources.stone >= 8 && tribe.resources.knowledge >= 75) desired = 'workshop';
    else if (towers < 2 && tribe.resources.wood >= 5 && tribe.resources.stone >= 4) desired = 'watchtower';
    else if (huts < 4 && tribe.resources.wood >= 6) desired = 'hut';

    if (!desired) return null;

    const costWood = desired === 'city_hall' ? 10 : desired === 'workshop' ? 8 : desired === 'hut' || desired === 'market' ? 6 : desired === 'totem' ? 4 : 5;
    const costStone = desired === 'hut' ? 0 : desired === 'city_hall' || desired === 'workshop' ? 8 : desired === 'granary' || desired === 'farm' ? 2 : desired === 'totem' ? 3 : 4;
    if (tribe.resources.wood < costWood || tribe.resources.stone < costStone) return null;

    // Pick a walkable empty tile within 2..6 tiles of home
    let spot: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = ctx.rng.range(0, Math.PI * 2);
      const dist = ctx.rng.range(1.6, desired === 'city_hall' ? 3.5 : 5.6);
      const sx = Math.max(2, Math.min(ctx.width - 3, Math.round(tribe.homeX + Math.cos(ang) * dist)));
      const sy = Math.max(2, Math.min(ctx.height - 3, Math.round(tribe.homeY + Math.sin(ang) * dist)));
      const bi = ctx.biomes[sy * ctx.width + sx] as BiomeType;
      if (!isWalkableBiome(bi)) continue;
      const occupied = this.tribes.some(
        (t) => t.alive && t.shelters.some((sh) => Math.hypot(sh.x - sx, sh.y - sy) < 1.5)
      );
      if (!occupied) {
        spot = { x: sx, y: sy };
        break;
      }
    }
    if (!spot) return null;

    tribe.resources.wood -= costWood;
    tribe.resources.stone -= costStone;
    const maxHp =
      desired === 'city_hall' ? 180 : desired === 'watchtower' ? 110 : desired === 'workshop' ? 120 : desired === 'granary' || desired === 'market' ? 85 : 65;
    const shelter: TribeShelter = {
      id: this.nextShelterId++,
      type: desired,
      x: spot.x,
      y: spot.y,
      hp: maxHp,
      maxHp,
      builtDay: ctx.day,
    };
    tribe.shelters.push(shelter);
    tribe.territoryRadius = Math.min(
      18,
      8 + Math.floor(tribe.shelters.length * 0.85) + Math.floor(members.length * 0.14) + (desired === 'city_hall' ? 2 : 0)
    );

    // Real terrain enrichment for farms!
    if (desired === 'farm') {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(ctx.width - 1, spot.x + dx));
          const ny = Math.max(0, Math.min(ctx.height - 1, spot.y + dy));
          const ni = ny * ctx.width + nx;
          if (isWalkableBiome(ctx.biomes[ni] as BiomeType)) {
            ctx.fertility[ni] = Math.min(1, ctx.fertility[ni] + 0.25);
          }
        }
      }
    }

    if (desired === 'city_hall') {
      const cityName = CITY_NAME_PREFIXES[(tribe.id - 1) % CITY_NAME_PREFIXES.length];
      tribe.cityName = cityName;
      const msg = `${tribe.name} xây dựng thành phố ${cityName} tại (${spot.x}, ${spot.y}).`;
      this.addLog(ctx.day, 'build', tribe.name, msg);
      ctx.onHistory?.('city', `Thành phố ${cityName}`, msg, spot.x + 0.5, spot.y + 0.5, tribe.color);
      ctx.onNotify?.(`Thành phố ${cityName} được lập!`, spot.x + 0.5, spot.y + 0.5, '#f0be67');
    } else {
      this.addLog(
        ctx.day,
        'build',
        tribe.name,
        `${tribe.name} dựng ${SHELTER_NAMES_VI[desired]} tại (${spot.x}, ${spot.y}).`
      );
      ctx.onNotify?.(`${tribe.name} dựng ${SHELTER_NAMES_VI[desired]}`, spot.x + 0.5, spot.y + 0.5, tribe.color);
    }
    return shelter;
  }

  /** Step high-level tribe economy, knowledge, migration, splits, merges, diplomacy, and wars */
  public step(ctx: TribeStepContext): void {
    this.diplomacyTickAcc += ctx.deltaHours;
    if (this.diplomacyTickAcc < 3.0) return; // Run strategic AI every 3 game hours for low CPU cost
    const elapsedHours = this.diplomacyTickAcc;
    this.diplomacyTickAcc = 0;

    const membersMap = this.getMembersMap(ctx.entities);

    // 1. Check collapse & maintain active tribes (iterate snapshot so splits don't falsely collapse)
    const tribesSnapshot = [...this.tribes];
    for (const tribe of tribesSnapshot) {
      if (!tribe.alive) continue;
      const members = membersMap.get(tribe.id) ?? [];
      if (members.length === 0) {
        tribe.alive = false;
        this.addLog(ctx.day, 'collapse', tribe.name, `${tribe.name} đã tan rã.`);
        ctx.onHistory?.('tribe_collapse', `${tribe.name} tan rã`, `${tribe.name} không còn thành viên sống sót.`, tribe.homeX, tribe.homeY, tribe.color);
        continue;
      }

      tribe.diplomacyCooldownHours = Math.max(0, tribe.diplomacyCooldownHours - elapsedHours);
      tribe.migrateCooldownHours = Math.max(0, tribe.migrateCooldownHours - elapsedHours);

      this.assignRolesAndLeader(tribe, members, ctx.day);

      // Tribe passive sustenance & resource gathering scaled by real member count, buildings, laws & techs
      const granaryBonus = tribe.shelters.some((s) => s.type === 'granary') ? 0.72 : 1;
      const totemBonus = tribe.shelters.some((s) => s.type === 'totem') ? 1.45 : 1;
      const workshopBonus = tribe.shelters.some((s) => s.type === 'workshop') ? 1.55 : 1;
      const farmCount = tribe.shelters.filter((s) => s.type === 'farm').length;
      const irrigationMult = tribe.techs?.includes('irrigation') ? 1.45 : 1;
      const lawFoodMult = tribe.law === 'communal' ? 1.12 : 1;
      const lawKnowMult = tribe.law === 'scholarly' ? 1.38 : 1;

      const foodGain =
        members.reduce((sum, m) => {
          const r = m.cognition?.role;
          const toolB = getToolGatherBonus(m.cognition?.tool ?? 'none');
          const skill = m.cognition?.skills.foraging ?? 0.2;
          if (r === 'gatherer') return sum + (0.22 + skill * 0.24) * toolB;
          if (r === 'hunter') return sum + (0.14 + (m.cognition?.skills.hunting ?? 0.2) * 0.22);
          return sum + 0.04;
        }, 0) * lawFoodMult +
        farmCount * 1.15 * irrigationMult;
      const woodGain = members.reduce((sum, m) => {
        const r = m.cognition?.role;
        return r === 'builder' || r === 'gatherer' ? sum + 0.24 : sum + 0.04;
      }, 0);
      const stoneGain = members.reduce((sum, m) => {
        const r = m.cognition?.role;
        return r === 'builder' || r === 'scout' ? sum + 0.14 : sum + 0.025;
      }, 0);

      tribe.resources.food = clamp(
        tribe.resources.food + foodGain * (elapsedHours / 3) - members.length * 0.15 * granaryBonus * (elapsedHours / 3),
        0,
        180
      );
      tribe.resources.wood = clamp(tribe.resources.wood + woodGain * (elapsedHours / 3), 0, 160);
      tribe.resources.stone = clamp(tribe.resources.stone + stoneGain * (elapsedHours / 3), 0, 120);
      tribe.resources.knowledge = clamp(
        tribe.resources.knowledge + (0.09 * members.length * totemBonus * workshopBonus * lawKnowMult) * (elapsedHours / 3),
        0,
        240
      );

      // Feed hungry members gently from tribal food stockpile (real sharing!)
      for (const m of members) {
        if (m.hunger > 0.65 && tribe.resources.food >= 2.2) {
          tribe.resources.food -= 1.0;
          m.hunger = Math.max(0.15, m.hunger - 0.28);
          if (m.cognition) {
            m.cognition.lastCommLabel = 'Nhận lương thực tộc';
            m.cognition.lastCommDay = ctx.day;
          }
        }
      }

      // Inter-member communication & peer learning
      if (members.length >= 2) {
        const teacher = members.find((m) => m.cognition?.role === 'elder' || m.cognition?.role === 'leader') ?? members[0];
        const learner = members[Math.floor(ctx.rng.next() * members.length)];
        if (teacher.id !== learner.id && teacher.cognition && learner.cognition) {
          learnFromPeer(teacher.cognition, learner.cognition, ctx.day);
        }
      }

      // Craft or upgrade tools for members
      for (const m of members) {
        if (m.cognition && ctx.rng.next() < 0.25) {
          const crafted = this.tryCraftTool(tribe, m, ctx.day);
          if (crafted) break;
        }
      }

      // Construct shelters & advanced civilization buildings autonomously
      if (ctx.rng.next() < 0.35) {
        this.tryConstructShelter(tribe, members, ctx);
      }

      // Real tech research & 6-stage civilization progression
      this.evaluateTechnologies(tribe, members, ctx);
      this.evaluateCivilizationStage(tribe, members, ctx);

      // Migration when local food is critically low
      if (tribe.resources.food < 5 && tribe.migrateCooldownHours <= 0 && members.length >= 2) {
        this.tryMigrate(tribe, members, ctx);
      }

      // Tribe split when overpopulated and prosperous
      if (members.length >= 14 && tribe.resources.food >= 22 && this.tribes.filter((t) => t.alive).length < 8) {
        const child = this.trySplit(tribe, members, ctx);
        if (child) {
          const moved = members.filter((m) => m.tribeId === child.id);
          const stayed = members.filter((m) => m.tribeId === tribe.id);
          membersMap.set(child.id, moved);
          membersMap.set(tribe.id, stayed);
        }
      }

      tribe.culture.customName = pickCultureCustom(tribe.culture);
    }

    // 2. Evaluate merges, diplomacy, trade, alliances, border disputes & wars
    const aliveTribes = this.tribes.filter((t) => t.alive);
    for (let i = 0; i < aliveTribes.length; i++) {
      const a = aliveTribes[i];
      const mA = membersMap.get(a.id) ?? [];
      if (mA.length === 0) continue;

      for (let j = i + 1; j < aliveTribes.length; j++) {
        const b = aliveTribes[j];
        const mB = membersMap.get(b.id) ?? [];
        if (mB.length === 0) continue;

        this.evaluatePairDiplomacy(a, b, mA, mB, ctx);
      }
    }

    // 3. Step active wars (real casualties, logistics, exhaustion, treaties)
    this.stepActiveWars(membersMap, ctx);
  }

  private tryMigrate(tribe: TribeState, members: Entity[], ctx: TribeStepContext): void {
    let bestX = tribe.homeX;
    let bestY = tribe.homeY;
    let bestRichness = -1;

    for (let k = 0; k < 10; k++) {
      const ang = ctx.rng.range(0, Math.PI * 2);
      const dist = ctx.rng.range(12, 26);
      const nx = Math.max(4, Math.min(ctx.width - 5, Math.round(tribe.homeX + Math.cos(ang) * dist)));
      const ny = Math.max(4, Math.min(ctx.height - 5, Math.round(tribe.homeY + Math.sin(ang) * dist)));
      const ni = ny * ctx.width + nx;
      if (!isWalkableBiome(ctx.biomes[ni] as BiomeType)) continue;
      let richness = ctx.fertility[ni] * 2 + ctx.moisture[ni];
      if (ctx.plantIndex[ni] > 0) richness += ctx.plantGrowth[ni] * 2;
      if (richness > bestRichness) {
        bestRichness = richness;
        bestX = nx + 0.5;
        bestY = ny + 0.5;
      }
    }

    if (Math.hypot(bestX - tribe.homeX, bestY - tribe.homeY) < 8) return;
    tribe.homeX = bestX;
    tribe.homeY = bestY;
    tribe.migrateCooldownHours = 72;
    for (const m of members) {
      m.targetX = bestX + ctx.rng.range(-2, 2);
      m.targetY = bestY + ctx.rng.range(-2, 2);
      if (m.cognition) {
        rememberLocation(m.cognition, 'shelter', bestX, bestY, ctx.day, `${tribe.name} (mới)`);
      }
    }
    const migMsg = `${tribe.name} di cư đến (${Math.floor(bestX)}, ${Math.floor(bestY)}) để tìm nguồn thức ăn.`;
    this.addLog(ctx.day, 'migrate', tribe.name, migMsg);
    ctx.onHistory?.('migration', `${tribe.name} di cư`, migMsg, bestX, bestY, tribe.color);
  }

  private trySplit(tribe: TribeState, members: Entity[], ctx: TribeStepContext): TribeState | null {
    let destX = -1;
    let destY = -1;
    for (let attempt = 0; attempt < 20; attempt++) {
      const ang = ctx.rng.range(0, Math.PI * 2);
      const dist = ctx.rng.range(15, 28);
      const nx = Math.max(4, Math.min(ctx.width - 5, Math.round(tribe.homeX + Math.cos(ang) * dist)));
      const ny = Math.max(4, Math.min(ctx.height - 5, Math.round(tribe.homeY + Math.sin(ang) * dist)));
      if (!isWalkableBiome(ctx.biomes[ny * ctx.width + nx] as BiomeType)) continue;
      const farEnough = this.tribes.every(
        (t) => !t.alive || Math.hypot(t.homeX - nx, t.homeY - ny) >= 12
      );
      if (farEnough) {
        destX = nx + 0.5;
        destY = ny + 0.5;
        break;
      }
    }
    if (destX < 0) return null;

    const splitCount = Math.floor(members.length * 0.4);
    const movers = members.filter((m) => m.id !== tribe.leaderId).slice(0, splitCount);
    if (movers.length < 4) return null;

    const childFood = Math.round(tribe.resources.food * 0.35);
    tribe.resources.food -= childFood;
    const child = this.createTribe(ctx.rng, tribe.speciesId, destX, destY, ctx.day, undefined, childFood);
    child.culture.cooperation = clamp(tribe.culture.cooperation + ctx.rng.range(-0.1, 0.1), 0.1, 0.95);
    child.culture.aggression = clamp(tribe.culture.aggression + ctx.rng.range(-0.1, 0.12), 0.1, 0.95);
    child.culture.customName = pickCultureCustom(child.culture);

    for (const m of movers) {
      m.tribeId = child.id;
      m.targetX = destX + ctx.rng.range(-2, 2);
      m.targetY = destY + ctx.rng.range(-2, 2);
      if (m.cognition) {
        rememberLocation(m.cognition, 'shelter', destX, destY, ctx.day, child.name);
      }
    }
    this.setRelation(tribe, child, 42, 'alliance', 'Cùng gốc chia tách', ctx.day);
    const splitMsg = `${tribe.name} chia tách lập ra ${child.name} (${movers.length} thành viên).`;
    this.addLog(ctx.day, 'split', tribe.name, splitMsg);
    ctx.onHistory?.('tribe_found', `Lập ${child.name}`, splitMsg, destX, destY, child.color);
    ctx.onNotify?.(`${tribe.name} tách lập ${child.name}`, destX, destY, child.color);
    return child;
  }

  public evaluatePairDiplomacy(
    a: TribeState,
    b: TribeState,
    mA: Entity[],
    mB: Entity[],
    ctx: TribeStepContext
  ): void {
    if (!a.relations[b.id]) {
      const start = a.speciesId === b.speciesId ? 6 : -6;
      this.setRelation(a, b, start, 'peace', 'Tiếp xúc ban đầu', ctx.day);
    }
    const rel = a.relations[b.id];
    if (rel.status === 'war') return;

    const dist = Math.hypot(a.homeX - b.homeX, a.homeY - b.homeY);
    const borderOverlap = dist < a.territoryRadius + b.territoryRadius + 2;

    // Peaceful merge when two allied/friendly small tribes of the same species are close
    if (
      a.speciesId === b.speciesId &&
      rel.score >= 30 &&
      dist <= 22 &&
      mA.length <= 5 &&
      mB.length <= 5 &&
      ctx.rng.next() < 0.12
    ) {
      const host = mA.length >= mB.length ? a : b;
      const guest = host.id === a.id ? b : a;
      const guestMembers = host.id === a.id ? mB : mA;
      for (const gm of guestMembers) {
        gm.tribeId = host.id;
        if (gm.cognition) rememberLocation(gm.cognition, 'shelter', host.homeX, host.homeY, ctx.day, host.name);
      }
      host.resources.food += guest.resources.food;
      host.resources.wood += guest.resources.wood;
      host.resources.stone += guest.resources.stone;
      host.resources.knowledge += guest.resources.knowledge * 0.5;
      host.shelters.push(...guest.shelters);
      guest.alive = false;
      const mergeMsg = `${guest.name} hợp nhất hòa bình vào ${host.name}.`;
      this.addLog(ctx.day, 'merge', host.name, mergeMsg);
      ctx.onHistory?.('tribe_collapse', `${guest.name} hợp nhất`, mergeMsg, host.homeX, host.homeY, host.color);
      ctx.onNotify?.(`${guest.name} hợp nhất vào ${host.name}`, host.homeX, host.homeY, host.color);
      return;
    }

    // Truce countdown
    if (rel.status === 'truce' && ctx.day < rel.truceUntilDay) return;

    // Emergent pressure score driven strictly by real geography, resources, and culture
    let delta = 0;
    let reason = rel.reason;

    if (borderOverlap) {
      const friction = (a.culture.aggression + b.culture.aggression) * 3.8;
      delta -= friction;
      reason = 'Tranh chấp lãnh thổ chồng lấn';
    } else if (a.culture.cooperation + b.culture.cooperation > 1.0) {
      delta += 2.2;
      reason = 'Tôn trọng ranh giới';
    }

    // Scarcity vs surplus dynamics
    const scarceA = a.resources.food < mA.length * 1.4;
    const scarceB = b.resources.food < mB.length * 1.4;
    if (scarceA || scarceB) {
      if (a.culture.aggression > 0.55 || b.culture.aggression > 0.55) {
        delta -= 4.2;
        reason = 'Khan hiếm tài nguyên gây căng thẳng';
      }
    } else if (a.resources.food > 16 && b.resources.food > 16) {
      // Mutual trade opportunity!
      if (rel.score > -10 && (a.diplomacyCooldownHours <= 0 || b.diplomacyCooldownHours <= 0)) {
        const marketBonus =
          (a.shelters.some((s) => s.type === 'market') ? 2 : 0) +
          (b.shelters.some((s) => s.type === 'market') ? 2 : 0) +
          (a.law === 'mercantile' || b.law === 'mercantile' ? 1 : 0);
        const traded = Math.min(4 + marketBonus, Math.floor(Math.min(a.resources.wood, b.resources.food) * 0.2));
        if (traded >= 1) {
          a.resources.wood -= traded;
          a.resources.food += traded;
          b.resources.food -= traded;
          b.resources.wood += traded;
          a.totalTrades++;
          b.totalTrades++;
          a.diplomacyCooldownHours = 18;
          b.diplomacyCooldownHours = 18;
          delta += 7 + (marketBonus > 0 ? 2 : 0);
          reason = 'Trao đổi lương thực và gỗ';
          this.addLog(ctx.day, 'trade', a.name, `${a.name} giao thương cùng ${b.name} (${traded} tài nguyên).`);
        }
      }
    }

    const nextScore = clamp(rel.score + delta, -100, 100);
    let nextStatus: RelationStatus = rel.status === 'truce' ? 'peace' : rel.status;

    if (nextScore >= 50) {
      nextStatus = 'alliance';
      if (rel.status !== 'alliance') {
        this.addLog(ctx.day, 'alliance', a.name, `${a.name} và ${b.name} ký liên minh.`);
      }
    } else if (nextScore >= 18) {
      nextStatus = 'trade';
    } else if (nextScore <= -20 && nextScore > -45) {
      nextStatus = borderOverlap ? 'border_dispute' : 'rivalry';
      if (rel.status !== 'border_dispute' && nextStatus === 'border_dispute') {
        this.addLog(ctx.day, 'dispute', a.name, `${a.name} và ${b.name} phát sinh tranh chấp biên giới.`);
      }
    } else if (nextScore > -20 && nextScore < 18) {
      nextStatus = 'peace';
    }

    // Deliberate AI war declaration check (never random/meaningless!)
    if (nextScore <= -45 && ctx.day >= rel.truceUntilDay) {
      const attacker = a.culture.aggression >= b.culture.aggression ? a : b;
      const defender = attacker.id === a.id ? b : a;
      const attM = attacker.id === a.id ? mA : mB;
      const defM = attacker.id === a.id ? mB : mA;
      const attFighters = getTribeAttackForce(attM);
      const force = attFighters.length;
      const attPower = attFighters.reduce(
        (s, m) => s + (1 + (m.cognition?.skills.combat ?? 0.2)) * getToolCombatBonus(m.cognition?.tool ?? 'none'),
        0
      );
      const defScore = getTribeDefenseScore(defender, defM);
      const hasLogistics = attacker.resources.food >= 8 && force >= 3;
      const boldEnough = attPower * (1.05 + attacker.culture.aggression * 0.85) >= defScore * 0.55;

      if (hasLogistics && boldEnough && !this.wars.some((w) => w.attackerTribeId === attacker.id || w.defenderTribeId === attacker.id)) {
        this.declareWar(attacker, defender, attM, defM, reason || 'Cạnh tranh tài nguyên & lãnh thổ', ctx);
        return;
      }
    }

    this.setRelation(a, b, nextScore, nextStatus, reason, ctx.day, rel.truceUntilDay, null);
  }

  public declareWar(
    attacker: TribeState,
    defender: TribeState,
    attMembers: Entity[],
    defMembers: Entity[],
    cause: string,
    ctx: TribeStepContext
  ): ActiveWar {
    const war: ActiveWar = {
      id: this.nextWarId++,
      attackerTribeId: attacker.id,
      defenderTribeId: defender.id,
      startedDay: ctx.day,
      cause,
      attackerForce: getTribeAttackForce(attMembers).length,
      defenderForce: getTribeAttackForce(defMembers).length,
      attackerDefense: getTribeDefenseScore(attacker, attMembers),
      defenderDefense: getTribeDefenseScore(defender, defMembers),
      attackerFoodSpent: 0,
      defenderFoodSpent: 0,
      attackerCasualties: 0,
      defenderCasualties: 0,
      exhaustion: 0,
      lastBattleDay: ctx.day - 1,
    };
    this.wars.push(war);
    this.setRelation(attacker, defender, -75, 'war', cause, ctx.day, 0, war.id);
    const warMsg = `${attacker.name} tuyên chiến với ${defender.name}: ${cause}.`;
    this.addLog(ctx.day, 'war', attacker.name, warMsg);
    ctx.onHistory?.('war', `Chiến tranh: ${attacker.name} vs ${defender.name}`, warMsg, attacker.homeX, attacker.homeY, '#f06454');
    ctx.onNotify?.(`${attacker.name} tuyên chiến ${defender.name}`, attacker.homeX, attacker.homeY, '#eb5d4d');
    return war;
  }

  private stepActiveWars(membersMap: Map<number, Entity[]>, ctx: TribeStepContext): void {
    const remaining: ActiveWar[] = [];
    for (const war of this.wars) {
      const att = this.getTribe(war.attackerTribeId);
      const def = this.getTribe(war.defenderTribeId);
      if (!att || !def) {
        continue;
      }
      const attM = (membersMap.get(att.id) ?? []).filter((m) => !ctx.deadIds.has(m.id));
      const defM = (membersMap.get(def.id) ?? []).filter((m) => !ctx.deadIds.has(m.id));
      const attFighters = getTribeAttackForce(attM);
      const defFighters = getTribeAttackForce(defM);

      war.attackerForce = attFighters.length;
      war.defenderForce = defFighters.length;
      war.attackerDefense = getTribeDefenseScore(att, attM);
      war.defenderDefense = getTribeDefenseScore(def, defM);

      // Run one tactical skirmish per game day
      if (ctx.day > war.lastBattleDay && attFighters.length > 0 && defFighters.length > 0) {
        war.lastBattleDay = ctx.day;

        // Burn real campaign logistics food
        const attFoodCost = Math.min(att.resources.food, Math.max(2, attFighters.length * 0.65));
        const defFoodCost = Math.min(def.resources.food, Math.max(1.5, defFighters.length * 0.4));
        att.resources.food -= attFoodCost;
        def.resources.food -= defFoodCost;
        war.attackerFoodSpent = Math.round((war.attackerFoodSpent + attFoodCost) * 10) / 10;
        war.defenderFoodSpent = Math.round((war.defenderFoodSpent + defFoodCost) * 10) / 10;

        // Calculate real force power including weapons, skills, and fortification defense
        const attPower = attFighters.reduce(
          (s, m) => s + (1 + (m.cognition?.skills.combat ?? 0.2)) * getToolCombatBonus(m.cognition?.tool ?? 'none'),
          0
        );
        const defPower =
          defFighters.reduce(
            (s, m) => s + (1 + (m.cognition?.skills.combat ?? 0.2)) * getToolDefenseBonus(m.cognition?.tool ?? 'none'),
            0
          ) +
          def.shelters.filter((sh) => sh.type === 'watchtower').length * 2.1;

        const attLossRoll = ctx.rng.next() < defPower / Math.max(1, attPower + defPower) * 0.8 ? 1 : 0;
        const defLossRoll = ctx.rng.next() < attPower / Math.max(1, attPower + defPower) * 0.8 ? 1 : 0;

        if (attLossRoll > 0 && attFighters.length > 0) {
          const victim = attFighters[Math.floor(ctx.rng.next() * attFighters.length)];
          ctx.deadIds.add(victim.id);
          war.attackerCasualties++;
          ctx.carcasses.push({
            id: Math.floor(ctx.rng.next() * 1e9),
            speciesId: victim.speciesId,
            x: victim.x,
            y: victim.y,
            biomass: 0.65,
            maxBiomass: 0.65,
            ageHours: 0,
          });
        }
        if (defLossRoll > 0 && defFighters.length > 0) {
          const victim = defFighters[Math.floor(ctx.rng.next() * defFighters.length)];
          ctx.deadIds.add(victim.id);
          war.defenderCasualties++;
          ctx.carcasses.push({
            id: Math.floor(ctx.rng.next() * 1e9),
            speciesId: victim.speciesId,
            x: victim.x,
            y: victim.y,
            biomass: 0.65,
            maxBiomass: 0.65,
            ageHours: 0,
          });
        }

        // Survivors gain real combat experience & enemy memories
        for (const f of attFighters) {
          if (f.cognition && !ctx.deadIds.has(f.id)) {
            f.cognition.skills.combat = clamp(f.cognition.skills.combat + 0.05, 0, 1);
            rememberLocation(f.cognition, 'enemy_tribe', def.homeX, def.homeY, ctx.day, def.name, def.id);
          }
        }
        for (const f of defFighters) {
          if (f.cognition && !ctx.deadIds.has(f.id)) {
            f.cognition.skills.combat = clamp(f.cognition.skills.combat + 0.05, 0, 1);
            rememberLocation(f.cognition, 'enemy_tribe', att.homeX, att.homeY, ctx.day, att.name, att.id);
          }
        }

        war.exhaustion = Math.min(100, war.exhaustion + 24 + (attLossRoll + defLossRoll) * 14);
        this.addLog(
          ctx.day,
          'battle',
          att.name,
          `Giao tranh ${att.name} (tổn thất ${war.attackerCasualties}) vs ${def.name} (tổn thất ${war.defenderCasualties}).`
        );
      }

      // Check war resolution & peace treaty conditions using post-battle surviving fighters
      const attAliveFighters = attFighters.filter((f) => !ctx.deadIds.has(f.id)).length;
      const defAliveFighters = defFighters.filter((f) => !ctx.deadIds.has(f.id)).length;
      const attOut = attAliveFighters <= 1 || att.resources.food < 2;
      const defOut = defAliveFighters <= 1 || def.resources.food < 2;
      const exhausted = war.exhaustion >= 100 || ctx.day - war.startedDay >= 6;

      if (attOut || defOut || exhausted) {
        let winnerName = 'Hòa giải';
        let foodLooted = 0;
        let outcome = 'Kiệt sức đôi bên, ký hòa ước';

        if (defOut && !attOut || (exhausted && war.defenderCasualties >= war.attackerCasualties + 2)) {
          winnerName = att.name;
          att.warsWon++;
          def.warsLost++;
          foodLooted = Math.round(def.resources.food * (defOut ? 0.45 : 0.25));
          def.resources.food -= foodLooted;
          att.resources.food += foodLooted;
          att.territoryRadius = Math.min(16, att.territoryRadius + 1);
          def.territoryRadius = Math.max(6, def.territoryRadius - 1);
          outcome = `${att.name} thắng thế, thu chiến lợi phẩm ${foodLooted} lương thực`;
        } else if (attOut && !defOut || (exhausted && war.attackerCasualties >= war.defenderCasualties + 2)) {
          winnerName = def.name;
          def.warsWon++;
          att.warsLost++;
          outcome = `${def.name} phòng thủ thành công, buộc rút quân`;
        }

        this.warHistory.unshift({
          id: war.id,
          attackerName: att.name,
          defenderName: def.name,
          startedDay: war.startedDay,
          endedDay: ctx.day,
          cause: war.cause,
          winnerName,
          outcome,
          attackerCasualties: war.attackerCasualties,
          defenderCasualties: war.defenderCasualties,
          foodLooted,
        });
        if (this.warHistory.length > 24) this.warHistory.pop();

        this.setRelation(
          att,
          def,
          -15,
          'truce',
          `Hòa ước sau chiến tranh (${winnerName})`,
          ctx.day,
          ctx.day + 8,
          null
        );
        const peaceMsg = `Hòa ước: ${att.name} - ${def.name}. ${outcome}.`;
        this.addLog(ctx.day, 'peace', att.name, peaceMsg);
        ctx.onHistory?.('peace', `Hòa ước: ${att.name} - ${def.name}`, peaceMsg, (att.homeX + def.homeX) * 0.5, (att.homeY + def.homeY) * 0.5, '#f0be67');
        ctx.onNotify?.(`Hòa ước: ${att.name} - ${def.name}`, (att.homeX + def.homeX) * 0.5, (att.homeY + def.homeY) * 0.5, '#f0be67');
      } else {
        remaining.push(war);
      }
    }
    this.wars = remaining;
  }

  /** Shift tribe homes and shelters cleanly when world expands */
  public shiftWorld(offsetX: number, offsetY: number): void {
    for (const t of this.tribes) {
      t.homeX += offsetX;
      t.homeY += offsetY;
      for (const sh of t.shelters) {
        sh.x += offsetX;
        sh.y += offsetY;
      }
    }
  }
}
