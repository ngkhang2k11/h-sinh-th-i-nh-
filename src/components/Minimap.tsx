import React, { useEffect, useRef } from 'react';
import { CameraState } from '../engine/renderer';
import { WorldEngine } from '../engine/simulation';
import { BiomeType, DietGroup } from '../engine/types';
import { speciesRegistry } from '../engine/speciesRegistry';

interface MinimapProps {
  engineRef: React.MutableRefObject<WorldEngine>;
  cameraRef: React.MutableRefObject<CameraState>;
  viewportSize: { w: number; h: number };
  versionTick: number;
  onJumpCamera: (worldX: number, worldY: number) => void;
}

const BIOME_RGB: Record<BiomeType, [number, number, number]> = {
  [BiomeType.OceanDeep]: [28, 72, 118],
  [BiomeType.OceanShallow]: [56, 128, 168],
  [BiomeType.Lake]: [64, 148, 178],
  [BiomeType.River]: [72, 158, 194],
  [BiomeType.Beach]: [218, 196, 142],
  [BiomeType.Meadow]: [110, 163, 78],
  [BiomeType.Forest]: [68, 114, 56],
  [BiomeType.Desert]: [224, 184, 112],
  [BiomeType.Mountain]: [126, 122, 114],
  [BiomeType.SnowPeak]: [230, 238, 242],
};

export function Minimap({ engineRef, cameraRef, viewportSize, versionTick, onJumpCamera }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheKeyRef = useRef<string>('');
  const draggingRef = useRef(false);

  const mapW = 148;
  const mapH = Math.max(82, Math.round((engineRef.current.height / engineRef.current.width) * mapW));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = engineRef.current;
    const key = `${engine.seed}_${engine.width}x${engine.height}`;

    // Bake minimap terrain once per seed/dimension using ImageData
    if (!bgCanvasRef.current || cacheKeyRef.current !== key) {
      const bg = document.createElement('canvas');
      bg.width = engine.width;
      bg.height = engine.height;
      const bCtx = bg.getContext('2d');
      if (bCtx) {
        const img = bCtx.createImageData(engine.width, engine.height);
        const d = img.data;
        for (let i = 0; i < engine.biomes.length; i++) {
          const rgb = BIOME_RGB[engine.biomes[i] as BiomeType] ?? [110, 163, 78];
          const p = i * 4;
          d[p] = rgb[0];
          d[p + 1] = rgb[1];
          d[p + 2] = rgb[2];
          d[p + 3] = 255;
        }
        bCtx.putImageData(img, 0, 0);
      }
      bgCanvasRef.current = bg;
      cacheKeyRef.current = key;
    }

    const cam = cameraRef.current;
    const cw = canvas.width;
    const ch = canvas.height;
    const sx = cw / engine.width;
    const sy = ch / engine.height;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgCanvasRef.current, 0, 0, cw, ch);

    // Plot fauna dots
    for (let i = 0; i < engine.entities.length; i++) {
      const e = engine.entities[i];
      const def = speciesRegistry.get(e.speciesId);
      if (!def) continue;
      ctx.fillStyle =
        def.group === DietGroup.Carnivore
          ? '#ff6b52'
          : def.group === DietGroup.Herbivore
            ? '#f8f3e3'
            : def.group === DietGroup.Omnivore
              ? '#e6b86a'
              : '#6ee0cc';
      ctx.fillRect(Math.floor(e.x * sx), Math.floor(e.y * sy), 2, 2);
    }

    // Camera viewport frame
    const halfTileW = viewportSize.w / (2 * cam.zoom);
    const halfTileH = viewportSize.h / (2 * cam.zoom);
    const vx = (cam.x - halfTileW) * sx;
    const vy = (cam.y - halfTileH) * sy;
    const vw = halfTileW * 2 * sx;
    const vh = halfTileH * 2 * sy;
    ctx.strokeStyle = '#f5d27a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, vw, vh);
  }, [engineRef, cameraRef, viewportSize, versionTick, mapW, mapH]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const engine = engineRef.current;
    onJumpCamera(nx * engine.width, ny * engine.height);
  };

  return (
    <div className="eco-panel p-1.5 pointer-events-auto">
      <div className="flex items-center justify-between text-[11px] text-[#cbbda4] mb-1 px-0.5">
        <span className="font-medium">Bản đồ con</span>
        <span className="font-mono tabular-nums text-[#a89a82]">
          {engineRef.current.width}×{engineRef.current.height}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={mapW}
        height={mapH}
        className="pixel-canvas block cursor-crosshair border border-[#4a3e30]"
        aria-label="Bản đồ con điều hướng thế giới"
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          handlePointer(e);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) handlePointer(e);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
      />
    </div>
  );
}
