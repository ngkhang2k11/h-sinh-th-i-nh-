import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CloudRain,
  Compass,
  Eraser,
  Eye,
  Flag,
  FolderOpen,
  Globe2,
  Hammer,
  Layers,
  Map as MapIcon,
  Mountain,
  Pause,
  Play,
  Plus,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Thermometer,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { GroupPixelIcon, SeasonBadgeIcon, WeatherMiniDot } from './components/EcosystemIcons';
import { HistoryModal } from './components/HistoryModal';
import { InspectorPanel } from './components/InspectorPanel';
import { Minimap } from './components/Minimap';
import { SaveLoadModal } from './components/SaveLoadModal';
import { StatsDrawer } from './components/StatsDrawer';
import { TitleOverlay } from './components/TitleOverlay';
import { TribesDrawer } from './components/TribesDrawer';
import { WorldModal } from './components/WorldModal';
import { soundManager } from './engine/audio';
import { formatClock } from './engine/environment';
import { CameraState, WorldRenderer } from './engine/renderer';
import { SURVIVAL_COSTS, SURVIVAL_ENERGY_MAX, WorldEngine } from './engine/simulation';
import { speciesRegistry } from './engine/speciesRegistry';
import { hasAnySavedWorld } from './engine/storage';
import {
  DietGroup,
  EcosystemStats,
  Entity,
  GAME_MODE_NAMES_VI,
  GameMode,
  InteractionTool,
  OverlayMode,
  SEASON_NAMES_VI,
  Season,
  TERRAIN_BRUSH_NAMES_VI,
  TerrainBrushType,
  TileReadout,
  TimeSpeed,
  WEATHER_NAMES_VI,
  WeatherType,
  WorldDensityPreset,
} from './engine/types';

type AppMode = 'title' | 'playing';

interface HudSnapshot {
  day: number;
  year: number;
  hourOfDay: number;
  season: Season;
  weather: WeatherType;
  sunlight: number;
  ambientTemp: number;
  worldName: string;
  width: number;
  height: number;
  seed: number;
  stats: EcosystemStats;
  selectedTile: TileReadout | null;
  selectedEntity: Entity | null;
  versionTick: number;
}

const SPEED_OPTIONS: TimeSpeed[] = [1, 2, 4, 8];

const OVERLAY_OPTIONS: Array<{ id: OverlayMode; label: string }> = [
  { id: 'none', label: 'Địa hình' },
  { id: 'moisture', label: 'Độ ẩm' },
  { id: 'temperature', label: 'Nhiệt độ' },
  { id: 'fertility', label: 'Phì nhiêu' },
  { id: 'light', label: 'Ánh sáng' },
];

function createSnapshot(
  engine: WorldEngine,
  selectedTilePos: { x: number; y: number } | null,
  selectedEntityId: number | null,
  versionTick: number
): HudSnapshot {
  let entity: Entity | null = null;
  let tilePos = selectedTilePos;
  if (selectedEntityId !== null) {
    entity = engine.entities.find((e) => e.id === selectedEntityId) ?? null;
    if (entity) {
      tilePos = { x: Math.floor(entity.x), y: Math.floor(entity.y) };
    }
  }
  const tile = tilePos ? engine.getTileReadout(tilePos.x, tilePos.y) : null;

  return {
    day: engine.time.day,
    year: engine.time.year,
    hourOfDay: engine.time.hourOfDay,
    season: engine.time.season,
    weather: engine.time.weather,
    sunlight: engine.time.sunlight,
    ambientTemp: engine.time.ambientTemp,
    worldName: engine.name,
    width: engine.width,
    height: engine.height,
    seed: engine.seed,
    stats: engine.getStats(),
    selectedTile: tile,
    selectedEntity: entity ? { ...entity } : null,
    versionTick,
  };
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const initialGameMode = useMemo<GameMode>(() => {
    if (typeof window === 'undefined') return 'observer';
    const raw = new URLSearchParams(window.location.search).get('mode');
    if (raw === 'creator' || raw === 'survival' || raw === 'observer') return raw;
    return 'creator';
  }, []);

  const [mode, setMode] = useState<AppMode>(autostart ? 'playing' : 'title');
  const [gameMode, setGameMode] = useState<GameMode>(initialGameMode);
  const [speed, setSpeed] = useState<TimeSpeed>(1);
  const [lastActiveSpeed, setLastActiveSpeed] = useState<TimeSpeed>(1);
  const [overlay, setOverlay] = useState<OverlayMode>('none');
  const [tool, setTool] = useState<InteractionTool>('inspect');
  const [spawnSpeciesId, setSpawnSpeciesId] = useState<string>('rabbit');
  const [terrainBrush, setTerrainBrush] = useState<TerrainBrushType>('meadow');
  const [showSpawnPicker, setShowSpawnPicker] = useState(false);
  const [showTerrainPicker, setShowTerrainPicker] = useState(false);
  const [showClimateMenu, setShowClimateMenu] = useState(false);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [showOverlayMenu, setShowOverlayMenu] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [showStats, setShowStats] = useState(false);
  const [showTribes, setShowTribes] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showWorldModal, setShowWorldModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [followEntity, setFollowEntity] = useState(false);
  const [hasSave, setHasSave] = useState<boolean>(() => hasAnySavedWorld());
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  // Core decoupled engine & renderer refs (lazily created ONCE — never re-allocated on re-render!)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WorldEngine>(null as unknown as WorldEngine);
  if (!engineRef.current) {
    engineRef.current = new WorldEngine(96, 64, 42071, 'Đảo Xanh');
    engineRef.current.gameMode = initialGameMode;
  }
  const rendererRef = useRef<WorldRenderer>(null as unknown as WorldRenderer);
  if (!rendererRef.current) {
    rendererRef.current = new WorldRenderer();
  }
  const cameraRef = useRef<CameraState>({ x: 48, y: 32, zoom: 18 });

  // Live simulation control refs read inside RAF loop
  const modeRef = useRef<AppMode>(mode);
  const gameModeRef = useRef<GameMode>(gameMode);
  const speedRef = useRef<TimeSpeed>(speed);
  const overlayRef = useRef<OverlayMode>(overlay);
  const toolRef = useRef<InteractionTool>(tool);
  const spawnIdRef = useRef<string>(spawnSpeciesId);
  const terrainBrushRef = useRef<TerrainBrushType>(terrainBrush);
  const followRef = useRef<boolean>(followEntity);
  const selectedTileRef = useRef<{ x: number; y: number } | null>(null);
  const selectedEntityIdRef = useRef<number | null>(null);
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, camStartX: 0, camStartY: 0 });
  const versionTickRef = useRef<number>(0);

  const [hud, setHud] = useState<HudSnapshot>(() =>
    createSnapshot(engineRef.current, null, null, 0)
  );

  // Sync refs
  useEffect(() => {
    modeRef.current = mode;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = mode === 'title' ? 'title' : speed === 0 ? 'paused' : 'playing';
    }
  }, [mode, speed]);

  useEffect(() => {
    speedRef.current = speed;
    if (speed > 0) setLastActiveSpeed(speed);
  }, [speed]);

  useEffect(() => {
    overlayRef.current = overlay;
  }, [overlay]);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(() => {
    spawnIdRef.current = spawnSpeciesId;
  }, [spawnSpeciesId]);

  useEffect(() => {
    terrainBrushRef.current = terrainBrush;
  }, [terrainBrush]);

  useEffect(() => {
    gameModeRef.current = gameMode;
    engineRef.current.gameMode = gameMode;
    if (gameMode === 'observer') {
      setTool('inspect');
      setShowSpawnPicker(false);
      setShowTerrainPicker(false);
      setShowClimateMenu(false);
    } else if (gameMode === 'survival' && (tool === 'terrain' || tool === 'erase')) {
      setTool('inspect');
      setShowTerrainPicker(false);
      setShowClimateMenu(false);
    }
  }, [gameMode, tool]);

  useEffect(() => {
    followRef.current = followEntity;
  }, [followEntity]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const forceHudSync = useCallback(() => {
    versionTickRef.current++;
    setHud(
      createSnapshot(
        engineRef.current,
        selectedTileRef.current,
        selectedEntityIdRef.current,
        versionTickRef.current
      )
    );
  }, []);

  const attachWorldEvents = useCallback(
    (engine: WorldEngine) => {
      engine.onWorldEvent = (evt) => {
        if ((evt.type === 'extinction' || evt.type === 'tribe') && evt.label) {
          notify(evt.label);
          if (evt.color && evt.type === 'tribe') {
            rendererRef.current.spawnBurst(evt.x, evt.y, evt.color, 6);
          }
          return;
        }
        if (evt.color) {
          rendererRef.current.spawnBurst(
            evt.x,
            evt.y,
            evt.color,
            evt.type === 'birth' ? 7 : evt.type === 'rain' ? 10 : 5
          );
        }
      };
    },
    [notify]
  );

  // Attach initial world event listener
  useEffect(() => {
    attachWorldEvents(engineRef.current);
  }, [attachWorldEvents]);

  const handleStartGame = useCallback(() => {
    soundManager.playClick();
    setMode('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    soundManager.playClick();
    setSpeed((prev) => (prev === 0 ? lastActiveSpeed || 1 : 0));
  }, [lastActiveSpeed]);

  const handleCreateWorld = useCallback(
    (
      name: string,
      width: number,
      height: number,
      seed: number,
      density: WorldDensityPreset = 'balanced'
    ) => {
      const next = new WorldEngine(width, height, seed, name, density);
      next.gameMode = gameModeRef.current;
      attachWorldEvents(next);
      engineRef.current = next;
      rendererRef.current.invalidateCache();
      cameraRef.current = { x: width / 2, y: height / 2, zoom: width > 100 || density === 'large' ? 14 : 18 };
      selectedTileRef.current = null;
      selectedEntityIdRef.current = null;
      setFollowEntity(false);
      setSpeed(1);
      forceHudSync();
      soundManager.playSave();
      notify(
        `Đã tạo "${name}" (${width}×${height}, ${next.entities.length.toLocaleString('vi-VN')} cá thể).`
      );
    },
    [attachWorldEvents, forceHudSync, notify]
  );

  const handleExpandWorld = useCallback(
    (margin: number) => {
      const engine = engineRef.current;
      engine.expandWorld(margin);
      rendererRef.current.invalidateCache();
      cameraRef.current.x += margin;
      cameraRef.current.y += margin;
      if (selectedTileRef.current) {
        selectedTileRef.current = {
          x: selectedTileRef.current.x + margin,
          y: selectedTileRef.current.y + margin,
        };
      }
      forceHudSync();
      soundManager.playSave();
      notify(`Đã mở rộng bản đồ lên ${engine.width}×${engine.height}.`);
    },
    [forceHudSync, notify]
  );

  const handleLoadEngine = useCallback(
    (loaded: WorldEngine) => {
      attachWorldEvents(loaded);
      engineRef.current = loaded;
      setGameMode(loaded.gameMode ?? 'observer');
      rendererRef.current.invalidateCache();
      cameraRef.current = { x: loaded.width / 2, y: loaded.height / 2, zoom: 18 };
      selectedTileRef.current = null;
      selectedEntityIdRef.current = null;
      setFollowEntity(false);
      setHasSave(hasAnySavedWorld());
      setMode('playing');
      forceHudSync();
      soundManager.playSave();
    },
    [attachWorldEvents, forceHudSync]
  );

  const clampCamera = useCallback(() => {
    const engine = engineRef.current;
    const cam = cameraRef.current;
    cam.zoom = Math.max(7, Math.min(48, cam.zoom));
    cam.x = Math.max(2, Math.min(engine.width - 2, cam.x));
    cam.y = Math.max(2, Math.min(engine.height - 2, cam.y));
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      cameraRef.current.zoom *= factor;
      clampCamera();
    },
    [clampCamera]
  );

  // Main Canvas Resize & RAF Loop (mounted once!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const container = canvas.parentElement;
    let viewW = Math.max(1, container?.clientWidth || window.innerWidth || 1280);
    let viewH = Math.max(1, container?.clientHeight || window.innerHeight || 720);

    const resize = () => {
      const nextW = container?.clientWidth || window.innerWidth;
      const nextH = container?.clientHeight || window.innerHeight;
      if (nextW <= 0 || nextH <= 0) return;
      viewW = nextW;
      viewH = nextH;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      setViewportSize({ w: viewW, h: viewH });
    };

    resize();
    window.addEventListener('resize', resize);
    const ro =
      typeof ResizeObserver !== 'undefined' && container ? new ResizeObserver(resize) : null;
    if (ro && container) ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let tourAngle = 0;
    let lastPausedRenderKey = '';

    const loop = (now: number) => {
      const realDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const engine = engineRef.current;
      const cam = cameraRef.current;

      if (modeRef.current === 'title') {
        // Gentle live world camera tour
        tourAngle += realDt * 0.14;
        cam.x = engine.width * 0.5 + Math.cos(tourAngle) * (engine.width * 0.14);
        cam.y = engine.height * 0.5 + Math.sin(tourAngle * 0.85) * (engine.height * 0.12);
        cam.zoom = Math.max(15, Math.min(22, viewW / 64));
        engine.step(realDt * 0.85);
      } else {
        // Keyboard panning (WASD / Arrow keys)
        const panSpeed = (280 / cam.zoom) * realDt;
        const keys = keysRef.current;
        if (keys.has('w') || keys.has('arrowup')) {
          cam.y -= panSpeed;
          setFollowEntity(false);
        }
        if (keys.has('s') || keys.has('arrowdown')) {
          cam.y += panSpeed;
          setFollowEntity(false);
        }
        if (keys.has('a') || keys.has('arrowleft')) {
          cam.x -= panSpeed;
          setFollowEntity(false);
        }
        if (keys.has('d') || keys.has('arrowright')) {
          cam.x += panSpeed;
          setFollowEntity(false);
        }

        // Smooth camera follow if selected entity is being tracked
        if (followRef.current && selectedEntityIdRef.current !== null) {
          const target = engine.entities.find((e) => e.id === selectedEntityIdRef.current);
          if (target) {
            cam.x += (target.x - cam.x) * Math.min(1, realDt * 6);
            cam.y += (target.y - cam.y) * Math.min(1, realDt * 6);
          }
        }
        clampCamera();

        // Advance simulation at active speed
        const curSpeed = speedRef.current;
        if (curSpeed > 0) {
          engine.step(realDt * curSpeed);
        }
      }

      // Render frame (skip identical redraws while paused to save CPU/GPU on low-end devices)
      const isPausedPlaying = modeRef.current === 'playing' && speedRef.current === 0;
      const selTile = selectedTileRef.current;
      const hovTile = hoverTileRef.current;
      const renderKey = isPausedPlaying
        ? `${cam.x.toFixed(2)},${cam.y.toFixed(2)},${cam.zoom.toFixed(2)},${viewW}x${viewH},${overlayRef.current},${selTile ? `${selTile.x},${selTile.y}` : ''},${selectedEntityIdRef.current ?? ''},${hovTile ? `${hovTile.x},${hovTile.y}` : ''},${engine.time.tick},${engine.entities.length},${engine.carcasses.length},${engine.worldVersion},${versionTickRef.current}`
        : '';

      if (!isPausedPlaying || renderKey !== lastPausedRenderKey) {
        lastPausedRenderKey = renderKey;
        rendererRef.current.render(
          ctx,
          engine,
          cam,
          viewW,
          viewH,
          realDt,
          modeRef.current === 'title' ? 'none' : overlayRef.current,
          modeRef.current === 'title' ? null : selTile,
          modeRef.current === 'title' ? null : selectedEntityIdRef.current,
          modeRef.current === 'title' ? null : hovTile
        );
      }

      // Throttled HUD sync (~4.5 Hz) while active; skip while idle paused
      hudTimer += realDt;
      if (modeRef.current === 'playing' && !isPausedPlaying && hudTimer >= 0.22) {
        hudTimer = 0;
        versionTickRef.current++;
        setHud(
          createSnapshot(
            engine,
            selectedTileRef.current,
            selectedEntityIdRef.current,
            versionTickRef.current
          )
        );
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, [clampCamera]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();

      if (modeRef.current === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }

      if (e.key === 'Escape') {
        setShowStats(false);
        setShowTribes(false);
        setShowHistory(false);
        setShowWorldModal(false);
        setShowSaveModal(false);
        setShowSpawnPicker(false);
        setShowTerrainPicker(false);
        setShowClimateMenu(false);
        setShowModeMenu(false);
        setShowOverlayMenu(false);
        selectedTileRef.current = null;
        selectedEntityIdRef.current = null;
        setFollowEntity(false);
        forceHudSync();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePause();
        return;
      }

      if (k === '1') setSpeed(1);
      else if (k === '2') setSpeed(2);
      else if (k === '3') setSpeed(4);
      else if (k === '4') setSpeed(8);
      else if (k === '=' || k === '+') zoomBy(1.22);
      else if (k === '-') zoomBy(0.82);

      keysRef.current.add(k);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      dragRef.current.active = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
    };
  }, [forceHudSync, handleStartGame, handleTogglePause, zoomBy]);

  // Canvas pointer interactions (pan, zoom, inspect, spawn, rain, fertile)
  const applyToolAt = (worldX: number, worldY: number) => {
    const engine = engineRef.current;
    const tx = Math.floor(worldX);
    const ty = Math.floor(worldY);
    if (tx < 0 || ty < 0 || tx >= engine.width || ty >= engine.height) return;

    const currentTool = toolRef.current;
    const curMode = gameModeRef.current;

    if (currentTool === 'spawn' && curMode !== 'observer') {
      if (curMode === 'survival' && !engine.consumeSurvivalEnergy(SURVIVAL_COSTS.spawn)) {
        notify(`Cần ${SURVIVAL_COSTS.spawn} năng lượng can thiệp để thả loài.`);
        return;
      }
      const ok = engine.spawnSpecies(spawnIdRef.current, worldX, worldY);
      if (ok) {
        rendererRef.current.invalidateCache();
        soundManager.playSpawn();
        forceHudSync();
      } else {
        notify('Không thể thả loài này ở vùng nước hoặc ngoài bản đồ.');
      }
      return;
    }

    if (currentTool === 'erase' && curMode === 'creator') {
      const removed = engine.applyEraseBrush(worldX, worldY, 2.2);
      if (removed > 0) {
        rendererRef.current.invalidateCache();
        soundManager.playClick();
        forceHudSync();
      }
      return;
    }

    if (currentTool === 'terrain' && curMode === 'creator') {
      engine.applyTerrainBrush(worldX, worldY, terrainBrushRef.current, 2);
      rendererRef.current.invalidateCache();
      soundManager.playClick();
      forceHudSync();
      return;
    }

    if (currentTool === 'rain' && curMode !== 'observer') {
      if (curMode === 'survival' && !engine.consumeSurvivalEnergy(SURVIVAL_COSTS.rain)) {
        notify(`Cần ${SURVIVAL_COSTS.rain} năng lượng can thiệp để tạo mưa.`);
        return;
      }
      engine.applyRainBrush(worldX, worldY, 3);
      rendererRef.current.invalidateCache();
      soundManager.playTone(290, 0.08, 'sine', 0.03);
      forceHudSync();
      return;
    }

    if (currentTool === 'fertile' && curMode !== 'observer') {
      if (curMode === 'survival' && !engine.consumeSurvivalEnergy(SURVIVAL_COSTS.fertile)) {
        notify(`Cần ${SURVIVAL_COSTS.fertile} năng lượng can thiệp để bón phân.`);
        return;
      }
      engine.applyFertilityBrush(worldX, worldY, 2);
      rendererRef.current.invalidateCache();
      rendererRef.current.spawnBurst(worldX, worldY, '#99d16b', 6);
      soundManager.playSpawn();
      forceHudSync();
      return;
    }

    // Default: Inspect nearest creature or clicked tile
    let closest: Entity | null = null;
    let bestDist = 1.05;
    for (const ent of engine.entities) {
      const d = Math.hypot(ent.x - worldX, ent.y - worldY);
      if (d < bestDist) {
        bestDist = d;
        closest = ent;
      }
    }

    if (closest) {
      selectedEntityIdRef.current = closest.id;
      selectedTileRef.current = { x: Math.floor(closest.x), y: Math.floor(closest.y) };
    } else {
      selectedEntityIdRef.current = null;
      selectedTileRef.current = { x: tx, y: ty };
      setFollowEntity(false);
    }
    soundManager.playClick();
    forceHudSync();
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (modeRef.current !== 'playing') return;
    setShowOverlayMenu(false);
    setShowSpawnPicker(false);
    setShowTerrainPicker(false);
    setShowClimateMenu(false);
    setShowModeMenu(false);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (modeRef.current !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = rendererRef.current.screenToWorld(sx, sy, rect.width, rect.height, cameraRef.current);
    hoverTileRef.current = { x: Math.floor(world.x), y: Math.floor(world.y) };

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 5) {
        dragRef.current.moved = true;
        setFollowEntity(false);
        cameraRef.current.x = dragRef.current.camStartX - dx / cameraRef.current.zoom;
        cameraRef.current.y = dragRef.current.camStartY - dy / cameraRef.current.zoom;
        clampCamera();
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const moved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!moved && modeRef.current === 'playing') {
      const rect = e.currentTarget.getBoundingClientRect();
      const world = rendererRef.current.screenToWorld(
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width,
        rect.height,
        cameraRef.current
      );
      applyToolAt(world.x, world.y);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (modeRef.current !== 'playing') return;
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    zoomBy(factor);
  };

  const allSpecies = speciesRegistry.getAll();
  const activeSpawnDef = speciesRegistry.get(spawnSpeciesId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#153454]">
      {/* Isolated Full-Viewport Pixel Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="ecosystem-canvas"
        className={`pixel-canvas block w-full h-full ${
          mode === 'playing'
            ? tool === 'inspect'
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-crosshair'
            : ''
        }`}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={() => {
          hoverTileRef.current = null;
        }}
        onWheel={handleCanvasWheel}
      />

      {/* Title Screen Overlay */}
      {mode === 'title' && (
        <TitleOverlay
          hasSave={hasSave}
          selectedMode={gameMode}
          onSelectMode={(next) => {
            soundManager.playClick();
            setGameMode(next);
          }}
          onStart={handleStartGame}
          onOpenLoad={() => {
            setHasSave(hasAnySavedWorld());
            setShowSaveModal(true);
          }}
        />
      )}

      {/* Active World HUD */}
      {mode === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3 gap-2">
          {/* Top Perimeter Strip: World Clock, Season, Speed & File Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Environment Clock & Season */}
            <div className="eco-panel px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pointer-events-auto">
              <div className="flex items-center gap-1.5 font-medium text-[#f7f0df] whitespace-nowrap">
                <SeasonBadgeIcon season={hud.season} size={15} />
                <span>{SEASON_NAMES_VI[hud.season]}</span>
              </div>
              <span className="text-[#5e4f3e]" aria-hidden="true">|</span>
              <span className="font-mono tabular-nums text-[#f3ebd8] whitespace-nowrap">
                Ngày {hud.day}
              </span>
              <span className="font-mono tabular-nums text-[#f0be67] whitespace-nowrap">
                {formatClock(hud.hourOfDay)}
              </span>
              <span className="hidden sm:inline text-[#5e4f3e]" aria-hidden="true">|</span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[#d9ccb2] whitespace-nowrap">
                <WeatherMiniDot weather={hud.weather} />
                {WEATHER_NAMES_VI[hud.weather]}
              </span>
              <span className="hidden md:inline font-mono tabular-nums text-[#cbbda4] whitespace-nowrap">
                {hud.ambientTemp.toFixed(0)}°C
              </span>
              <span className="hidden lg:inline font-mono tabular-nums text-[#f0d88b] whitespace-nowrap">
                Nắng {Math.round(hud.sunlight * 100)}%
              </span>
            </div>

            {/* Playback & Utility Controls */}
            <div className="eco-panel p-1 flex flex-wrap items-center gap-1 pointer-events-auto">
              <button
                type="button"
                onClick={handleTogglePause}
                className={`px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  speed === 0 ? 'eco-btn-primary' : 'eco-btn'
                }`}
                aria-label={speed === 0 ? 'Tiếp tục mô phỏng' : 'Tạm dừng mô phỏng'}
              >
                {speed === 0 ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{speed === 0 ? 'Chạy' : 'Dừng'}</span>
              </button>

              <div className="flex items-center gap-0.5 pl-0.5" role="group" aria-label="Tốc độ thời gian">
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setSpeed(opt);
                    }}
                    className={`px-2 py-1.5 text-xs font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                      speed === opt ? 'eco-btn-active' : 'eco-btn'
                    }`}
                    aria-label={`Tốc độ ${opt}x`}
                  >
                    {opt}x
                  </button>
                ))}
              </div>

              <span className="w-px h-5 bg-[#4a3e30] mx-0.5 hidden sm:block" aria-hidden="true" />

              {/* Compact Game Mode Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setShowModeMenu((v) => !v);
                  }}
                  className="eco-btn px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Đổi chế độ chơi"
                  data-testid="mode-switcher"
                >
                  {gameMode === 'observer' ? (
                    <Eye className="w-3.5 h-3.5 text-[#8ad0f0]" />
                  ) : gameMode === 'creator' ? (
                    <Hammer className="w-3.5 h-3.5 text-[#f0be67]" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 text-[#9be07a]" />
                  )}
                  <span className="hidden md:inline">{GAME_MODE_NAMES_VI[gameMode]}</span>
                </button>
                {showModeMenu && (
                  <div className="eco-panel p-1.5 absolute right-0 top-full mt-1.5 flex flex-col gap-1 z-30 min-w-[140px]">
                    {(['observer', 'creator', 'survival'] as GameMode[]).map((gm) => (
                      <button
                        key={gm}
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setGameMode(gm);
                          setShowModeMenu(false);
                          notify(`Đã chuyển sang chế độ ${GAME_MODE_NAMES_VI[gm]}.`);
                        }}
                        className={`px-2.5 py-1.5 text-xs text-left whitespace-nowrap cursor-pointer ${
                          gameMode === gm ? 'eco-btn-active' : 'eco-btn'
                        }`}
                      >
                        {GAME_MODE_NAMES_VI[gm]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  setShowWorldModal(true);
                }}
                className="eco-btn px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="Quản lý và mở rộng thế giới"
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Thế giới</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  setHasSave(hasAnySavedWorld());
                  setShowSaveModal(true);
                }}
                className="eco-btn px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="Lưu và tải thế giới"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Lưu/Tải</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  soundManager.enabled = next;
                  setSoundOn(next);
                  if (next) soundManager.playClick();
                }}
                className="eco-btn p-1.5 cursor-pointer"
                aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Middle Layer: Right-edge Inspector Panel */}
          <div className="flex-1 flex items-start justify-end overflow-hidden py-1">
            {(hud.selectedTile || hud.selectedEntity) && (
              <InspectorPanel
                tile={hud.selectedTile}
                entity={hud.selectedEntity}
                tribe={
                  hud.selectedEntity?.tribeId
                    ? engineRef.current.tribeSystem.getTribe(hud.selectedEntity.tribeId) ?? null
                    : null
                }
                following={followEntity}
                onToggleFollow={() => setFollowEntity((v) => !v)}
                onClose={() => {
                  selectedTileRef.current = null;
                  selectedEntityIdRef.current = null;
                  setFollowEntity(false);
                  forceHudSync();
                }}
              />
            )}
          </div>

          {/* Toast Feedback */}
          {toast && (
            <div className="self-center eco-panel px-4 py-2 text-xs text-[#f7f0df] pointer-events-none">
              {toast}
            </div>
          )}

          {/* Bottom Dock: Population Strip + Tools + Overlay + Minimap */}
          <div className="flex flex-wrap items-end justify-between gap-2">
            {/* Left Cluster: Population Summary & Tools */}
            <div className="flex flex-col gap-1.5 max-w-full">
              {/* Interactive Tool Bar */}
              <div className="flex flex-wrap items-end gap-1.5 relative">
                <div className="eco-panel p-1 flex flex-wrap items-center gap-1 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setTool('inspect');
                      setShowSpawnPicker(false);
                      setShowTerrainPicker(false);
                      setShowClimateMenu(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      tool === 'inspect' ? 'eco-btn-active' : 'eco-btn'
                    }`}
                    aria-label="Công cụ kiểm tra ô và sinh vật"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Kiểm tra</span>
                  </button>

                  {gameMode !== 'observer' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setTool('spawn');
                          setShowSpawnPicker((v) => !v);
                          setShowTerrainPicker(false);
                          setShowClimateMenu(false);
                        }}
                        className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          tool === 'spawn' ? 'eco-btn-active' : 'eco-btn'
                        }`}
                        aria-label="Công cụ thả loài vào bản đồ"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{activeSpawnDef ? activeSpawnDef.name : 'Thả loài'}</span>
                      </button>

                      {gameMode === 'creator' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.playClick();
                              setTool('erase');
                              setShowSpawnPicker(false);
                              setShowTerrainPicker(false);
                              setShowClimateMenu(false);
                            }}
                            className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              tool === 'erase' ? 'eco-btn-active' : 'eco-btn'
                            }`}
                            aria-label="Công cụ xóa sinh vật và thực vật"
                          >
                            <Eraser className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Xóa</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              soundManager.playClick();
                              setTool('terrain');
                              setShowTerrainPicker((v) => !v);
                              setShowSpawnPicker(false);
                              setShowClimateMenu(false);
                            }}
                            className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              tool === 'terrain' ? 'eco-btn-active' : 'eco-btn'
                            }`}
                            aria-label="Công cụ tạo địa hình"
                          >
                            <Mountain className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{TERRAIN_BRUSH_NAMES_VI[terrainBrush]}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setTool('rain');
                          setShowSpawnPicker(false);
                          setShowTerrainPicker(false);
                          setShowClimateMenu(false);
                        }}
                        className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          tool === 'rain' ? 'eco-btn-active' : 'eco-btn'
                        }`}
                        aria-label="Công cụ tạo mưa cục bộ"
                      >
                        <CloudRain className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Mưa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setTool('fertile');
                          setShowSpawnPicker(false);
                          setShowTerrainPicker(false);
                          setShowClimateMenu(false);
                        }}
                        className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          tool === 'fertile' ? 'eco-btn-active' : 'eco-btn'
                        }`}
                        aria-label="Công cụ bón phân tăng độ phì nhiêu"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Đất màu</span>
                      </button>

                      {gameMode === 'creator' && (
                        <button
                          type="button"
                          onClick={() => {
                            soundManager.playClick();
                            setShowClimateMenu((v) => !v);
                            setShowSpawnPicker(false);
                            setShowTerrainPicker(false);
                            setShowOverlayMenu(false);
                          }}
                          className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            showClimateMenu ? 'eco-btn-active' : 'eco-btn'
                          }`}
                          aria-label="Điều chỉnh khí hậu và thời tiết"
                        >
                          <Thermometer className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">Khí hậu</span>
                        </button>
                      )}
                    </>
                  )}

                  {gameMode === 'survival' && (
                    <span
                      className="px-2 py-1 text-[11px] font-mono tabular-nums text-[#9be07a] whitespace-nowrap"
                      title={`Năng lượng can thiệp hồi chậm theo ngày. Chi phí: Mưa ${SURVIVAL_COSTS.rain} · Đất màu ${SURVIVAL_COSTS.fertile} · Thả loài ${SURVIVAL_COSTS.spawn}`}
                      data-testid="survival-energy"
                    >
                      NL {Math.round(engineRef.current.survivalEnergy)}/{SURVIVAL_ENERGY_MAX}
                    </span>
                  )}

                  <span className="w-px h-5 bg-[#4a3e30] mx-0.5" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setShowOverlayMenu((v) => !v);
                      setShowClimateMenu(false);
                      setShowTerrainPicker(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      overlay !== 'none' ? 'eco-btn-active' : 'eco-btn'
                    }`}
                    aria-label="Chuyển lớp phủ dữ liệu môi trường"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{OVERLAY_OPTIONS.find((o) => o.id === overlay)?.label}</span>
                  </button>
                </div>

                {/* Spawn Species Picker Popover */}
                {showSpawnPicker && gameMode !== 'observer' && (
                  <div className="eco-panel p-2 pointer-events-auto absolute bottom-full left-0 mb-1.5 w-72 max-w-[calc(100vw-24px)] z-30">
                    <div className="text-[11px] text-[#cbbda4] mb-1.5 px-1">
                      Chọn loài để thả (nhấp vào đất liền)
                    </div>
                    <div className="grid grid-cols-2 gap-1 max-h-56 overflow-y-auto eco-scroll">
                      {allSpecies.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => {
                            setSpawnSpeciesId(sp.id);
                            setTool('spawn');
                            setShowSpawnPicker(false);
                            soundManager.playClick();
                          }}
                          className={`px-2 py-1.5 text-xs text-left inline-flex items-center gap-1.5 cursor-pointer ${
                            spawnSpeciesId === sp.id ? 'eco-btn-active' : 'eco-btn'
                          }`}
                        >
                          <GroupPixelIcon group={sp.group} size={13} />
                          <span className="truncate">{sp.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Creator Terrain Sculpt Picker Popover */}
                {showTerrainPicker && gameMode === 'creator' && (
                  <div className="eco-panel p-2 pointer-events-auto absolute bottom-full left-24 mb-1.5 w-56 max-w-[calc(100vw-24px)] z-30">
                    <div className="text-[11px] text-[#cbbda4] mb-1.5 px-1">Chọn loại địa hình</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(['meadow', 'forest', 'desert', 'mountain', 'water', 'beach'] as TerrainBrushType[]).map(
                        (tb) => (
                          <button
                            key={tb}
                            type="button"
                            onClick={() => {
                              setTerrainBrush(tb);
                              setTool('terrain');
                              setShowTerrainPicker(false);
                              soundManager.playClick();
                            }}
                            className={`px-2 py-1.5 text-xs text-left whitespace-nowrap cursor-pointer ${
                              terrainBrush === tb ? 'eco-btn-active' : 'eco-btn'
                            }`}
                          >
                            {TERRAIN_BRUSH_NAMES_VI[tb]}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Creator Climate & Weather Popover */}
                {showClimateMenu && gameMode === 'creator' && (
                  <div className="eco-panel p-3 pointer-events-auto absolute bottom-full right-0 mb-1.5 w-64 max-w-[calc(100vw-24px)] z-30 space-y-2.5 text-xs">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#cbbda4]">
                        <span>Lệch nhiệt toàn cầu</span>
                        <span className="font-mono tabular-nums text-[#f0be67]">
                          {engineRef.current.globalTempOffset > 0 ? '+' : ''}
                          {engineRef.current.globalTempOffset}°C
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-10}
                        max={10}
                        step={1}
                        value={engineRef.current.globalTempOffset}
                        onChange={(e) => {
                          engineRef.current.setGlobalTempOffset(Number(e.target.value));
                          forceHudSync();
                        }}
                        className="w-full accent-[#d4a24e]"
                        aria-label="Điều chỉnh nhiệt độ toàn cầu"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] text-[#cbbda4]">Thời tiết hiện tại</div>
                      <div className="grid grid-cols-2 gap-1">
                        {(Object.keys(WEATHER_NAMES_VI) as WeatherType[]).map((wt) => (
                          <button
                            key={wt}
                            type="button"
                            onClick={() => {
                              engineRef.current.setWeather(wt);
                              soundManager.playClick();
                              forceHudSync();
                            }}
                            className={`px-2 py-1 text-[11px] text-left cursor-pointer ${
                              hud.weather === wt ? 'eco-btn-active' : 'eco-btn'
                            }`}
                          >
                            {WEATHER_NAMES_VI[wt]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Environmental Overlay Selector Popover */}
                {showOverlayMenu && (
                  <div className="eco-panel p-1.5 pointer-events-auto absolute bottom-full right-0 mb-1.5 flex flex-col gap-1 z-30 min-w-[132px]">
                    {OVERLAY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setOverlay(opt.id);
                          setShowOverlayMenu(false);
                          soundManager.playClick();
                        }}
                        className={`px-2.5 py-1.5 text-xs text-left whitespace-nowrap cursor-pointer ${
                          overlay === opt.id ? 'eco-btn-active' : 'eco-btn'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Population Counters Strip + Tribes Trigger */}
              <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setShowStats(true);
                  }}
                  className="eco-panel px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs hover:border-[#8c7557] transition-colors cursor-pointer text-left"
                  aria-label="Mở biểu đồ hệ sinh thái và danh sách loài"
                >
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Thực vật">
                    <GroupPixelIcon group={DietGroup.Plant} size={14} />
                    <span className="font-mono tabular-nums text-[#d8f0b8]">{hud.stats.plants}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Động vật ăn cỏ">
                    <GroupPixelIcon group={DietGroup.Herbivore} size={14} />
                    <span className="font-mono tabular-nums text-[#f5efe0]">{hud.stats.herbivores}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Động vật ăn thịt">
                    <GroupPixelIcon group={DietGroup.Carnivore} size={14} />
                    <span className="font-mono tabular-nums text-[#f2a48d]">{hud.stats.carnivores}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Động vật ăn tạp">
                    <GroupPixelIcon group={DietGroup.Omnivore} size={14} />
                    <span className="font-mono tabular-nums text-[#f0cc81]">{hud.stats.omnivores}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title="Nấm & sinh vật phân giải">
                    <GroupPixelIcon group={DietGroup.Decomposer} size={14} />
                    <span className="font-mono tabular-nums text-[#8de0cf]">{hud.stats.decomposers}</span>
                  </span>
                  <span className="text-[#5e4f3e]" aria-hidden="true">|</span>
                  <span
                    className="font-mono tabular-nums text-[#f7f0df] whitespace-nowrap"
                    data-testid="total-animals-count"
                    title="Tổng số cá thể động vật và sinh vật phân giải đang sống"
                  >
                    {hud.stats.totalAnimals.toLocaleString('vi-VN')} cá thể
                  </span>
                  <span className="text-[#5e4f3e] hidden sm:inline" aria-hidden="true">|</span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[#cbbda4] whitespace-nowrap">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Biểu đồ
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setShowTribes(true);
                  }}
                  className="eco-panel px-2.5 py-1.5 inline-flex items-center gap-1.5 text-xs hover:border-[#8c7557] transition-colors cursor-pointer whitespace-nowrap"
                  aria-label="Mở bảng bộ tộc, ngoại giao và chiến tranh"
                  data-testid="tribes-button"
                >
                  <Flag className="w-3.5 h-3.5 text-[#f0be67]" />
                  <span className="font-mono tabular-nums text-[#f7f0df]">
                    {hud.stats.activeTribes}
                  </span>
                  <span className="text-[#cbbda4]">Bộ tộc</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setShowHistory(true);
                  }}
                  className="eco-panel px-2.5 py-1.5 inline-flex items-center gap-1.5 text-xs hover:border-[#8c7557] transition-colors cursor-pointer whitespace-nowrap"
                  aria-label="Mở dòng thời gian lịch sử thế giới"
                  data-testid="history-button"
                >
                  <ScrollText className="w-3.5 h-3.5 text-[#8ad0f0]" />
                  <span className="text-[#cbbda4]">Lịch sử</span>
                </button>
              </div>
            </div>

            {/* Right Cluster: Zoom & Interactive Minimap */}
            <div className="flex flex-col items-end gap-1.5 ml-auto">
              <div className="flex items-center gap-1 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => zoomBy(0.82)}
                  className="eco-btn p-1.5 cursor-pointer"
                  aria-label="Thu nhỏ bản đồ"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => zoomBy(1.22)}
                  className="eco-btn p-1.5 cursor-pointer"
                  aria-label="Phóng to bản đồ"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cameraRef.current.x = engineRef.current.width / 2;
                    cameraRef.current.y = engineRef.current.height / 2;
                    setFollowEntity(false);
                  }}
                  className="eco-btn p-1.5 cursor-pointer"
                  aria-label="Đưa camera về trung tâm"
                >
                  <Compass className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowMinimap((v) => !v)}
                  className={`p-1.5 cursor-pointer ${showMinimap ? 'eco-btn-active' : 'eco-btn'}`}
                  aria-label={showMinimap ? 'Ẩn bản đồ con' : 'Hiện bản đồ con'}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              {showMinimap && (
                <div className="hidden sm:block">
                  <Minimap
                    engineRef={engineRef}
                    cameraRef={cameraRef}
                    viewportSize={viewportSize}
                    versionTick={hud.versionTick}
                    onJumpCamera={(wx, wy) => {
                      cameraRef.current.x = wx;
                      cameraRef.current.y = wy;
                      setFollowEntity(false);
                      clampCamera();
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showStats && (
        <StatsDrawer
          stats={hud.stats}
          history={engineRef.current.history}
          engine={engineRef.current}
          onClose={() => setShowStats(false)}
        />
      )}

      {showTribes && (
        <TribesDrawer
          engine={engineRef.current}
          onJumpToTribe={(wx, wy) => {
            cameraRef.current.x = wx;
            cameraRef.current.y = wy;
            cameraRef.current.zoom = Math.max(18, cameraRef.current.zoom);
            setFollowEntity(false);
            clampCamera();
          }}
          onClose={() => setShowTribes(false)}
        />
      )}

      {showHistory && (
        <HistoryModal
          engine={engineRef.current}
          onJumpToLocation={(wx, wy) => {
            cameraRef.current.x = wx;
            cameraRef.current.y = wy;
            cameraRef.current.zoom = Math.max(16, cameraRef.current.zoom);
            setFollowEntity(false);
            clampCamera();
          }}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showWorldModal && (
        <WorldModal
          currentWidth={hud.width}
          currentHeight={hud.height}
          currentSeed={hud.seed}
          currentName={hud.worldName}
          currentDensity={engineRef.current.densityPreset}
          onCreateWorld={handleCreateWorld}
          onExpandWorld={handleExpandWorld}
          onClose={() => setShowWorldModal(false)}
        />
      )}

      {showSaveModal && (
        <SaveLoadModal
          engine={engineRef.current}
          onLoadEngine={handleLoadEngine}
          onClose={() => {
            setHasSave(hasAnySavedWorld());
            setShowSaveModal(false);
          }}
          onNotify={notify}
        />
      )}
    </div>
  );
}
