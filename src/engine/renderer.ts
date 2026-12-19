import { getDayNightTint } from './environment';
import { WorldEngine } from './simulation';
import { speciesRegistry } from './speciesRegistry';
import { getSpriteAtlas } from './sprites';
import {
  BiomeType,
  CreatureState,
  Entity,
  isFreshWaterBiome,
  isWaterBiome,
  OverlayMode,
  Season,
  WeatherType,
} from './types';

export interface CameraState {
  /** World tile coordinate at center of viewport */
  x: number;
  y: number;
  /** Pixels per tile (tile size on screen) */
  zoom: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const PARTICLE_POOL_SIZE = 160;
const TERRAIN_PX = 4; // Crisp 4x4 texels per tile on offscreen terrain cache
const FLORA_PX = 16;  // Crisp 16x16 pixel-art flora layer cache

function tileHash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  return (n & 255) / 255;
}

function getBiomeBaseRGB(biome: BiomeType, season: Season): [number, number, number] {
  switch (biome) {
    case BiomeType.OceanDeep:
      return [28, 74, 122];
    case BiomeType.OceanShallow:
      return [58, 134, 174];
    case BiomeType.Lake:
      return season === Season.Winter ? [154, 202, 218] : [64, 152, 184];
    case BiomeType.River:
      return season === Season.Winter ? [146, 196, 212] : [72, 162, 198];
    case BiomeType.Beach:
      return season === Season.Winter ? [210, 208, 194] : [222, 199, 144];
    case BiomeType.Meadow:
      if (season === Season.Spring) return [122, 174, 82];
      if (season === Season.Summer) return [102, 158, 68];
      if (season === Season.Autumn) return [158, 146, 78];
      return [198, 214, 216];
    case BiomeType.Forest:
      if (season === Season.Spring) return [86, 138, 66];
      if (season === Season.Summer) return [70, 118, 54];
      if (season === Season.Autumn) return [114, 98, 56];
      return [170, 188, 188];
    case BiomeType.Desert:
      return season === Season.Winter ? [216, 190, 134] : [228, 188, 114];
    case BiomeType.Mountain:
      return season === Season.Winter ? [146, 154, 160] : [126, 122, 114];
    case BiomeType.SnowPeak:
      return [234, 242, 246];
    default:
      return [98, 138, 70];
  }
}

export class WorldRenderer {
  private particles: Particle[] = [];
  private particleCursor = 0;
  private weatherTime = 0;
  private clouds: Array<{ x: number; y: number; w: number; h: number; speed: number }> = [];

  // Offscreen cached terrain canvas (single fast drawImage blit!)
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D | null;
  private terrainImageData: ImageData | null = null;

  // Offscreen cached static flora canvas (eliminates 2000+ per-frame drawImage calls!)
  private floraCanvas: HTMLCanvasElement;
  private floraCtx: CanvasRenderingContext2D | null;

  private cachedW = 0;
  private cachedH = 0;
  private cachedSeason: Season | null = null;
  private cachedOverlay: OverlayMode | null = null;
  private cachedSeed = -1;
  private terrainRefreshAccum = 0;
  private cacheDirty = true;

  constructor() {
    this.terrainCanvas = document.createElement('canvas');
    this.terrainCtx = this.terrainCanvas.getContext('2d');
    this.floraCanvas = document.createElement('canvas');
    this.floraCtx = this.floraCanvas.getContext('2d');

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: '#fff',
      });
    }
    for (let i = 0; i < 7; i++) {
      this.clouds.push({
        x: (i * 21) % 100,
        y: (i * 17 + 9) % 100,
        w: 6 + (i % 4) * 2.8,
        h: 3 + (i % 2) * 1.4,
        speed: 0.35 + (i % 3) * 0.14,
      });
    }
  }

  public spawnBurst(x: number, y: number, color: string, count = 6): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 0.6 + Math.random() * 1.1;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 0.8;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.size = 2 + Math.floor(Math.random() * 2);
      p.color = color;
    }
  }

  public invalidateCache(): void {
    this.cacheDirty = true;
  }

  public screenToWorld(
    screenX: number,
    screenY: number,
    viewW: number,
    viewH: number,
    camera: CameraState
  ): { x: number; y: number } {
    return {
      x: camera.x + (screenX - viewW / 2) / camera.zoom,
      y: camera.y + (screenY - viewH / 2) / camera.zoom,
    };
  }

  private rebuildTerrainAndFloraCaches(engine: WorldEngine, overlay: OverlayMode): void {
    const w = engine.width;
    const h = engine.height;
    const cw = w * TERRAIN_PX;
    const ch = h * TERRAIN_PX;

    if (this.cachedW !== w || this.cachedH !== h || !this.terrainImageData) {
      this.terrainCanvas.width = cw;
      this.terrainCanvas.height = ch;
      this.terrainImageData = this.terrainCtx?.createImageData(cw, ch) ?? null;
      this.floraCanvas.width = w * FLORA_PX;
      this.floraCanvas.height = h * FLORA_PX;
      this.cachedW = w;
      this.cachedH = h;
    }

    const img = this.terrainImageData;
    const tCtx = this.terrainCtx;
    const fCtx = this.floraCtx;
    if (!img || !tCtx || !fCtx) return;

    const data = img.data;
    const season = engine.time.season;

    // 1. Bake terrain tile colors with crisp pixel shoreline, alpine ridges & subtle texture
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const biome = engine.biomes[i] as BiomeType;
        const hash = tileHash(x, y);

        let r = 0;
        let g = 0;
        let b = 0;

        if (overlay === 'moisture') {
          if (isWaterBiome(biome)) {
            r = 33; g = 95; b = 158;
          } else {
            const m = engine.moisture[i];
            r = 210 - m * 175;
            g = 165 - m * 40;
            b = 88 + m * 145;
          }
        } else if (overlay === 'temperature') {
          const t = engine.getTileTemperature(i);
          const norm = Math.max(0, Math.min(1, (t + 15) / 55));
          r = 45 + norm * 200;
          g = 120 + (0.5 - Math.abs(norm - 0.5)) * 130;
          b = 220 - norm * 175;
        } else if (overlay === 'fertility') {
          if (isWaterBiome(biome)) {
            r = 29; g = 60; b = 82;
          } else {
            const f = engine.fertility[i];
            r = 158 - f * 96;
            g = 120 + f * 72;
            b = 82 - f * 32;
          }
        } else if (overlay === 'light') {
          const l = engine.getTileLight(i);
          r = 22 + l * 228;
          g = 32 + l * 206;
          b = 56 + l * 100;
        } else {
          const [br, bg, bb] = getBiomeBaseRGB(biome, season);
          const delta = (hash - 0.5) * 11;
          r = br + delta;
          g = bg + delta;
          b = bb + delta;

          // Subtle exposed soil where meadow/forest grass was grazed bare
          if (
            (biome === BiomeType.Meadow || biome === BiomeType.Forest) &&
            engine.plantIndex[i] === 0 &&
            season !== Season.Winter
          ) {
            r = r * 0.65 + 124 * 0.35;
            g = g * 0.65 + 96 * 0.35;
            b = b * 0.65 + 62 * 0.35;
          }

          // Lush riverbank darkening for wet fertile earth next to rivers/lakes
          if (!isWaterBiome(biome)) {
            const adjFresh =
              (x > 0 && isFreshWaterBiome(engine.biomes[i - 1])) ||
              (x < w - 1 && isFreshWaterBiome(engine.biomes[i + 1])) ||
              (y > 0 && isFreshWaterBiome(engine.biomes[i - w])) ||
              (y < h - 1 && isFreshWaterBiome(engine.biomes[i + w]));
            if (adjFresh) {
              r *= 0.88;
              g *= 0.94;
              b *= 0.86;
            }
          }
        }

        const cr = Math.max(0, Math.min(255, Math.round(r)));
        const cg = Math.max(0, Math.min(255, Math.round(g)));
        const cb = Math.max(0, Math.min(255, Math.round(b)));

        const isLandAbove = y > 0 && !isWaterBiome(engine.biomes[i - w]);
        const isShoreFoam = overlay === 'none' && biome === BiomeType.OceanShallow && isLandAbove;
        const isCliffBot =
          overlay === 'none' &&
          (biome === BiomeType.Mountain || biome === BiomeType.SnowPeak) &&
          y < h - 1 &&
          engine.biomes[i + w] !== BiomeType.Mountain &&
          engine.biomes[i + w] !== BiomeType.SnowPeak;
        const isSnowBorder =
          overlay === 'none' &&
          biome === BiomeType.SnowPeak &&
          y < h - 1 &&
          engine.biomes[i + w] === BiomeType.Mountain;
        const isDesertDune = overlay === 'none' && biome === BiomeType.Desert && hash > 0.58;
        const isRockSpec = overlay === 'none' && biome === BiomeType.Mountain && hash > 0.45;
        const isFlower =
          overlay === 'none' &&
          season === Season.Spring &&
          biome === BiomeType.Meadow &&
          engine.plantIndex[i] > 0 &&
          hash > 0.9;

        for (let py = 0; py < TERRAIN_PX; py++) {
          const rowStart = ((y * TERRAIN_PX + py) * cw + x * TERRAIN_PX) * 4;
          for (let px = 0; px < TERRAIN_PX; px++) {
            const p = rowStart + px * 4;
            let tr = cr;
            let tg = cg;
            let tb = cb;

            if (isShoreFoam && py === 0) {
              tr = 216; tg = 242; tb = 252;
            } else if (isCliffBot && py === TERRAIN_PX - 1) {
              tr = 74; tg = 70; tb = 66;
            } else if (isSnowBorder && py === TERRAIN_PX - 1 && (px + x) % 2 === 0) {
              tr = 178; tg = 192; tb = 198;
            } else if (isDesertDune && py === 1 && px >= 1 && px <= 2) {
              tr = Math.min(255, cr + 16);
              tg = Math.min(255, cg + 12);
              tb = Math.min(255, cb + 6);
            } else if (isRockSpec && ((px === 1 && py === 1) || (px === 2 && py === 2))) {
              tr = Math.min(255, cr + 26);
              tg = Math.min(255, cg + 25);
              tb = Math.min(255, cb + 24);
            } else if (isFlower && px === 2 && py === 1) {
              tr = 248; tg = 218; tb = 112;
            } else if (overlay === 'none' && !isWaterBiome(biome) && (px + py) % 3 === 0 && hash > 0.6) {
              tr = Math.max(0, cr - 7);
              tg = Math.max(0, cg - 6);
              tb = Math.max(0, cb - 5);
            }

            data[p] = tr;
            data[p + 1] = tg;
            data[p + 2] = tb;
            data[p + 3] = 255;
          }
        }
      }
    }
    tCtx.putImageData(img, 0, 0);

    // 2. Bake ALL static flora & mushrooms into one single offscreen canvas!
    fCtx.clearRect(0, 0, this.floraCanvas.width, this.floraCanvas.height);
    if (overlay === 'none') {
      fCtx.imageSmoothingEnabled = false;
      const atlas = getSpriteAtlas();
      const oakSprite = atlas.oak[season];
      const pineSprite = atlas.pine[season];
      const bushSprite = atlas.bush[season];
      const grassSprite = atlas.grass[season];
      const cactusSprite = atlas.cactus;
      const mushSprite = atlas.mushroom;

      for (let y = 0; y < h; y++) {
        const sy = y * FLORA_PX;
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const sx = x * FLORA_PX;

          const pIdx = engine.plantIndex[i];
          if (pIdx > 0 && engine.plantGrowth[i] > 0.14) {
            const spId = engine.plantSpeciesList[pIdx - 1];
            const g = engine.plantGrowth[i];

            if (spId === 'grass') {
              fCtx.globalAlpha = 0.55 + g * 0.45;
              fCtx.drawImage(grassSprite, sx, sy, FLORA_PX, FLORA_PX);
              fCtx.globalAlpha = 1;
            } else if (spId === 'bush') {
              const s = Math.round(FLORA_PX * (0.58 + g * 0.42));
              fCtx.drawImage(bushSprite, sx + ((FLORA_PX - s) >> 1), sy + FLORA_PX - s, s, s);
            } else if (spId === 'oak') {
              const s = Math.round(FLORA_PX * (0.78 + g * 0.5));
              fCtx.fillStyle = 'rgba(0,0,0,0.22)';
              fCtx.fillRect(sx + 3, sy + 12, 10, 3);
              fCtx.drawImage(oakSprite, sx + ((FLORA_PX - s) >> 1), sy + FLORA_PX - s, s, s);
            } else if (spId === 'pine') {
              const s = Math.round(FLORA_PX * (0.74 + g * 0.48));
              fCtx.fillStyle = 'rgba(0,0,0,0.22)';
              fCtx.fillRect(sx + 4, sy + 12, 8, 3);
              fCtx.drawImage(pineSprite, sx + ((FLORA_PX - s) >> 1), sy + FLORA_PX - s, s, s);
            } else if (spId === 'cactus') {
              const s = Math.round(FLORA_PX * (0.62 + g * 0.38));
              fCtx.drawImage(cactusSprite, sx + ((FLORA_PX - s) >> 1), sy + FLORA_PX - s, s, s);
            } else {
              const def = speciesRegistry.get(spId);
              if (def) {
                const s = Math.round(FLORA_PX * (0.62 + g * 0.38));
                fCtx.drawImage(
                  atlas.getCustomSprite(def.id, def.color, def.accentColor),
                  sx + ((FLORA_PX - s) >> 1),
                  sy + FLORA_PX - s,
                  s,
                  s
                );
              }
            }
          }

          const mush = engine.mushroomGrowth[i];
          if (mush > 0.2) {
            const ms = Math.max(6, Math.round(FLORA_PX * (0.42 + mush * 0.28)));
            fCtx.drawImage(mushSprite, sx + 1, sy + FLORA_PX - ms, ms, ms);
          }
        }
      }
    }

    this.cachedSeason = season;
    this.cachedOverlay = overlay;
    this.cachedSeed = engine.seed;
    this.cacheDirty = false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: WorldEngine,
    camera: CameraState,
    viewW: number,
    viewH: number,
    realDt: number,
    overlay: OverlayMode,
    selectedTile: { x: number; y: number } | null,
    selectedEntityId: number | null,
    hoverTile: { x: number; y: number } | null
  ): void {
    this.weatherTime += realDt;
    this.terrainRefreshAccum += realDt;

    const season = engine.time.season;
    const refreshInterval = overlay === 'none' ? 1.0 : 0.45;
    if (
      this.cacheDirty ||
      this.cachedW !== engine.width ||
      this.cachedH !== engine.height ||
      this.cachedSeason !== season ||
      this.cachedOverlay !== overlay ||
      this.cachedSeed !== engine.seed ||
      this.terrainRefreshAccum >= refreshInterval
    ) {
      this.rebuildTerrainAndFloraCaches(engine, overlay);
      this.terrainRefreshAccum = 0;
    }

    const atlas = getSpriteAtlas();
    const zoom = camera.zoom;
    const dayNight = getDayNightTint(engine.time.hourOfDay, season);

    ctx.imageSmoothingEnabled = false;

    // Deep ocean backdrop outside map bounds
    ctx.fillStyle = '#153454';
    ctx.fillRect(0, 0, viewW, viewH);

    const originX = Math.floor(viewW / 2 - camera.x * zoom);
    const originY = Math.floor(viewH / 2 - camera.y * zoom);
    const worldDrawW = Math.round(engine.width * zoom);
    const worldDrawH = Math.round(engine.height * zoom);

    // 1. Single blit of baked terrain
    ctx.drawImage(this.terrainCanvas, 0, 0, this.terrainCanvas.width, this.terrainCanvas.height, originX, originY, worldDrawW, worldDrawH);

    // 2. Single blit of baked flora & mushrooms (only 1 draw call!)
    if (overlay === 'none' && zoom >= 6) {
      ctx.drawImage(this.floraCanvas, 0, 0, this.floraCanvas.width, this.floraCanvas.height, originX, originY, worldDrawW, worldDrawH);
    }

    const startX = Math.max(0, Math.floor(camera.x - viewW / (2 * zoom)) - 1);
    const endX = Math.min(engine.width - 1, Math.ceil(camera.x + viewW / (2 * zoom)) + 1);
    const startY = Math.max(0, Math.floor(camera.y - viewH / (2 * zoom)) - 1);
    const endY = Math.min(engine.height - 1, Math.ceil(camera.y + viewH / (2 * zoom)) + 1);

    // 3. Subtle animated water shimmer highlights (sampled sparsely for speed)
    if (overlay === 'none' && zoom >= 10) {
      ctx.fillStyle =
        season === Season.Winter ? 'rgba(245, 250, 255, 0.4)' : 'rgba(195, 238, 252, 0.34)';
      for (let y = startY; y <= endY; y += 2) {
        for (let x = startX; x <= endX; x += 2) {
          const i = y * engine.width + x;
          if (!isWaterBiome(engine.biomes[i] as BiomeType)) continue;
          const wave = Math.sin(this.weatherTime * 2.1 + x * 0.9 + y * 0.7);
          if (wave > 0.68) {
            ctx.fillRect(
              Math.floor(originX + x * zoom + zoom * 0.2),
              Math.floor(originY + y * zoom + zoom * 0.45),
              Math.max(3, Math.floor(zoom * 0.38)),
              Math.max(1, Math.floor(zoom * 0.12))
            );
          }
        }
      }
    }

    // 4. Draw carcasses
    for (let i = 0; i < engine.carcasses.length; i++) {
      const c = engine.carcasses[i];
      if (c.x < startX - 1 || c.x > endX + 1 || c.y < startY - 1 || c.y > endY + 1) continue;
      const sx = Math.floor(originX + c.x * zoom);
      const sy = Math.floor(originY + c.y * zoom);
      const size = Math.max(7, Math.round(zoom * (0.48 + (c.biomass / Math.max(0.01, c.maxBiomass)) * 0.42)));
      ctx.drawImage(atlas.carcass, sx - (size >> 1), sy - (size >> 1), size, size);
    }

    // 4b. Draw independent tribe territories & shelters (huts, granaries, watchtowers, totems)
    const aliveTribes = engine.tribeSystem.tribes.filter((t) => t.alive);
    if (aliveTribes.length > 0 && overlay === 'none') {
      const dayTime = getDayNightTint(engine.time.hourOfDay, season);
      for (let ti = 0; ti < aliveTribes.length; ti++) {
        const tribe = aliveTribes[ti];
        const hx = Math.floor(originX + tribe.homeX * zoom);
        const hy = Math.floor(originY + tribe.homeY * zoom);
        const radPx = tribe.territoryRadius * zoom;

        // Subtle dashed territory ring
        ctx.save();
        ctx.strokeStyle = tribe.color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = Math.max(1.2, Math.min(2.2, zoom * 0.08));
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(hx, hy, radPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Draw each built shelter
        for (let si = 0; si < tribe.shelters.length; si++) {
          const sh = tribe.shelters[si];
          const sx = Math.floor(originX + (sh.x + 0.5) * zoom);
          const sy = Math.floor(originY + (sh.y + 0.5) * zoom);
          if (sx < -40 || sy < -40 || sx > viewW + 40 || sy > viewH + 40) continue;

          // Warm night campfire glow beside huts
          if (dayTime.nightFactor > 0.25 && sh.type === 'hut') {
            ctx.fillStyle = `rgba(245, 166, 66, ${(0.22 * dayTime.nightFactor).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(sx, sy + Math.floor(zoom * 0.2), zoom * 1.15, 0, Math.PI * 2);
            ctx.fill();
          }

          const spr = atlas.shelters.get(sh.type);
          const scale =
            sh.type === 'city_hall'
              ? 1.55
              : sh.type === 'watchtower' || sh.type === 'workshop'
                ? 1.32
                : sh.type === 'farm'
                  ? 1.24
                  : 1.18;
          const sz = Math.max(10, Math.round(zoom * scale));
          if (spr) {
            ctx.drawImage(spr, sx - (sz >> 1), sy - Math.floor(sz * 0.72), sz, sz);
          }

          // Banner swatch dot representing tribe color
          ctx.fillStyle = tribe.color;
          ctx.fillRect(sx + Math.floor(sz * 0.25), sy - Math.floor(sz * 0.68), Math.max(3, Math.floor(zoom * 0.24)), Math.max(3, Math.floor(zoom * 0.24)));
        }

        // Tribe / City name label at camp center when zoomed nicely
        if (zoom >= 11) {
          ctx.font = 'bold 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          const labelY = hy - Math.round(zoom * 1.1);
          const displayLabel = tribe.cityName ? `★ ${tribe.cityName} · ${tribe.name}` : tribe.name;
          ctx.fillStyle = 'rgba(20, 16, 12, 0.82)';
          const tw = ctx.measureText(displayLabel).width + 8;
          ctx.fillRect(hx - tw / 2, labelY - 9, tw, 13);
          ctx.fillStyle = tribe.cityName ? '#f5d27a' : '#f5eedc';
          ctx.fillText(displayLabel, hx, labelY + 1);
        }
      }
    }

    // Update engine camera LOD focus so offscreen or distant regions run lightweight simulation
    const rawLodRadius = Math.max(viewW, viewH) / (2 * Math.max(6, zoom)) + 4;
    const lodFullRadius =
      engine.entities.length > 550
        ? Math.min(20, Math.max(12, rawLodRadius * 0.45))
        : Math.min(34, rawLodRadius);
    engine.setLodFocus(camera.x, camera.y, lodFullRadius);

    // 5. Draw entities (Y-sorted when zoomed in / reasonable count)
    const visibleEntities: Entity[] = [];
    for (let i = 0; i < engine.entities.length; i++) {
      const e = engine.entities[i];
      if (e.x >= startX - 1 && e.x <= endX + 1 && e.y >= startY - 1 && e.y <= endY + 1) {
        visibleEntities.push(e);
      }
    }
    const fastEntityMode = zoom < 10 || visibleEntities.length > 280;
    if (!fastEntityMode) {
      visibleEntities.sort((a, b) => a.y - b.y);
    }

    for (let i = 0; i < visibleEntities.length; i++) {
      const e = visibleEntities[i];
      const def = speciesRegistry.get(e.speciesId);
      if (!def) continue;

      const sx = Math.floor(originX + e.x * zoom);
      const sy = Math.floor(originY + e.y * zoom);

      if (fastEntityMode) {
        const dot = Math.max(3, Math.round(zoom * 0.45));
        ctx.fillStyle = def.color;
        ctx.fillRect(sx - (dot >> 1), sy - (dot >> 1), dot, dot);
        if (e.id === selectedEntityId) {
          ctx.strokeStyle = '#f5c75d';
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - dot, sy - dot, dot * 2, dot * 2);
        }
        continue;
      }

      const geneScale = e.genes ? 0.78 + e.genes.sizeMult * 0.24 : 1;
      const baseScale =
        (e.speciesId === 'beetle'
          ? 0.72
          : e.speciesId === 'rabbit'
            ? 0.9
            : e.speciesId === 'deer' || e.speciesId === 'wolf'
              ? 1.18
              : 1.02) * geneScale;
      const size = Math.max(8, Math.round(zoom * baseScale));
      const hop =
        e.state === CreatureState.Rest ? 0 : Math.abs(Math.sin(e.walkPhase)) * Math.max(1, zoom * 0.14);
      const flashBoost = e.eatFlash > 0 ? Math.sin(e.eatFlash * Math.PI) * 2 : 0;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(
        sx - Math.floor(size * 0.36),
        sy + Math.floor(size * 0.18),
        Math.floor(size * 0.72),
        Math.max(2, Math.floor(size * 0.16))
      );

      if (e.id === selectedEntityId) {
        ctx.strokeStyle = '#f5c75d';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          sx - Math.floor(size * 0.58),
          sy - Math.floor(size * 0.68),
          Math.floor(size * 1.16),
          Math.floor(size * 1.08)
        );
      }

      const sprite =
        atlas.animals.get(e.speciesId) ?? atlas.getCustomSprite(def.id, def.color, def.accentColor);
      ctx.save();
      ctx.translate(sx, Math.round(sy - hop - flashBoost));
      if (e.facing < 0) ctx.scale(-1, 1);
      ctx.drawImage(sprite, -(size >> 1), -Math.floor(size * 0.65), size, size);
      ctx.restore();

      if (zoom >= 14) {
        if (e.cognition?.role === 'leader') {
          ctx.fillStyle = '#f5c75d';
          ctx.fillRect(sx - 3, Math.round(sy - size * 0.94), 6, 3);
        } else if (e.state === CreatureState.Raid) {
          ctx.fillStyle = '#f04f3d';
          ctx.fillRect(sx - 2, Math.round(sy - size * 0.9), 4, 4);
        } else if (e.state === CreatureState.Hunt) {
          ctx.fillStyle = '#eb5d4d';
          ctx.fillRect(sx - 2, Math.round(sy - size * 0.88), 4, 4);
        } else if (e.state === CreatureState.Flee) {
          ctx.fillStyle = '#f2ce59';
          ctx.fillRect(sx - 2, Math.round(sy - size * 0.88), 4, 4);
        } else if (e.state === CreatureState.Drink || e.state === CreatureState.SeekWater) {
          ctx.fillStyle = '#6ec4f2';
          ctx.fillRect(sx - 2, Math.round(sy - size * 0.88), 4, 4);
        } else if (e.state === CreatureState.SeekHabitat) {
          ctx.fillStyle = '#9fe08b';
          ctx.fillRect(sx - 2, Math.round(sy - size * 0.88), 4, 4);
        } else if (e.cognition && e.cognition.tool !== 'none') {
          ctx.fillStyle = e.cognition.tool === 'spear' ? '#d9dde0' : '#cfa05e';
          ctx.fillRect(sx + Math.floor(size * 0.34), Math.round(sy - size * 0.2), 3, 5);
        }
      }
    }

    // 6. Selection & hover cursors
    if (hoverTile && hoverTile.x >= 0 && hoverTile.y >= 0 && hoverTile.x < engine.width && hoverTile.y < engine.height) {
      ctx.strokeStyle = 'rgba(246, 238, 215, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        Math.floor(originX + hoverTile.x * zoom) + 0.5,
        Math.floor(originY + hoverTile.y * zoom) + 0.5,
        Math.ceil(zoom) - 1,
        Math.ceil(zoom) - 1
      );
    }
    if (selectedTile) {
      ctx.strokeStyle = '#f0be67';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.floor(originX + selectedTile.x * zoom) + 1,
        Math.floor(originY + selectedTile.y * zoom) + 1,
        Math.ceil(zoom) - 2,
        Math.ceil(zoom) - 2
      );
    }

    // 7. Drifting soft pixel clouds
    if (overlay === 'none' && dayNight.nightFactor < 0.7) {
      ctx.fillStyle =
        engine.time.weather === WeatherType.Cloudy || engine.time.weather === WeatherType.Rain
          ? 'rgba(22, 30, 42, 0.16)'
          : 'rgba(255, 252, 240, 0.065)';
      for (const cl of this.clouds) {
        const cx = ((cl.x + this.weatherTime * cl.speed) % (engine.width + 20)) - 10;
        const cy = (cl.y / 100) * engine.height;
        ctx.fillRect(
          Math.floor(originX + cx * zoom),
          Math.floor(originY + cy * zoom),
          Math.ceil(cl.w * zoom),
          Math.ceil(cl.h * zoom)
        );
      }
    }

    // 8. Pooled event particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += realDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(originX + p.x * zoom), Math.floor(originY + p.y * zoom), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 9. Weather precipitation
    const weather = engine.time.weather;
    if (weather === WeatherType.Rain) {
      ctx.fillStyle = 'rgba(176, 224, 250, 0.5)';
      const drops = Math.min(80, Math.floor(viewW / 16));
      for (let i = 0; i < drops; i++) {
        const rx = ((i * 173 + this.weatherTime * 190) % (viewW + 40)) - 20;
        const ry = ((i * 97 + this.weatherTime * 540) % (viewH + 30)) - 15;
        ctx.fillRect(Math.floor(rx), Math.floor(ry), 2, 10);
      }
    } else if (weather === WeatherType.Snow) {
      ctx.fillStyle = 'rgba(242, 248, 255, 0.78)';
      const flakes = Math.min(64, Math.floor(viewW / 20));
      for (let i = 0; i < flakes; i++) {
        const rx = ((i * 149 + Math.sin(this.weatherTime + i) * 28 + this.weatherTime * 22) % (viewW + 20)) - 10;
        const ry = ((i * 113 + this.weatherTime * 68) % (viewH + 20)) - 10;
        ctx.fillRect(Math.floor(rx), Math.floor(ry), 3, 3);
      }
    } else if (season === Season.Autumn && dayNight.nightFactor < 0.6) {
      ctx.fillStyle = 'rgba(222, 134, 58, 0.68)';
      for (let i = 0; i < 12; i++) {
        const lx = (i * 211 + this.weatherTime * 34 + Math.sin(this.weatherTime * 2 + i) * 24) % viewW;
        const ly = (i * 127 + this.weatherTime * 26) % viewH;
        ctx.fillRect(Math.floor(lx), Math.floor(ly), 4, 3);
      }
    }

    // 10. Day/Night ambient tint + fireflies
    if (overlay === 'none' && dayNight.a > 0.01) {
      ctx.fillStyle = `rgba(${dayNight.r}, ${dayNight.g}, ${dayNight.b}, ${dayNight.a.toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      if (dayNight.nightFactor > 0.4) {
        for (let i = 0; i < 14; i++) {
          const pulse = 0.4 + 0.6 * Math.sin(this.weatherTime * 2.8 + i * 1.7);
          const fx = (i * 271 + Math.sin(this.weatherTime * 0.6 + i) * 36) % viewW;
          const fy = (i * 163 + Math.cos(this.weatherTime * 0.5 + i) * 24) % viewH;
          ctx.fillStyle = `rgba(248, 224, 120, ${(pulse * dayNight.nightFactor * 0.85).toFixed(3)})`;
          ctx.fillRect(Math.floor(fx), Math.floor(fy), 3, 3);
        }
      }
    }
  }
}
