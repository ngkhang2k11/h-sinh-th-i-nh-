import React from 'react';
import { Crosshair, X } from 'lucide-react';
import { speciesRegistry } from '../engine/speciesRegistry';
import {
  BIOME_NAMES_VI,
  Entity,
  GROUP_NAMES_VI,
  ROLE_NAMES_VI,
  SEX_NAMES_VI,
  STATE_NAMES_VI,
  TileReadout,
  TOOL_NAMES_VI,
  TribeState,
} from '../engine/types';
import { GroupPixelIcon } from './EcosystemIcons';

interface InspectorPanelProps {
  tile: TileReadout | null;
  entity: Entity | null;
  tribe?: TribeState | null;
  following: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
}

function MeterBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#c9bba3]">{label}</span>
        <span className="font-mono tabular-nums text-[#f3ebd8]">{pct}%</span>
      </div>
      <div className="h-1.5 bg-[#1b1611] border border-[#473c2f] overflow-hidden">
        <div
          className="h-full transition-[width] duration-150"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export function InspectorPanel({
  tile,
  entity,
  tribe,
  following,
  onToggleFollow,
  onClose,
}: InspectorPanelProps) {
  if (!tile && !entity) return null;

  const entityDef = entity ? speciesRegistry.get(entity.speciesId) : undefined;
  const plantDef = tile?.plantSpeciesId ? speciesRegistry.get(tile.plantSpeciesId) : undefined;

  return (
    <aside
      className="eco-panel w-68 max-w-[calc(100vw-24px)] max-h-[70vh] overflow-y-auto eco-scroll p-3 space-y-3 pointer-events-auto text-xs"
      aria-label="Bảng thông tin ô và sinh vật"
    >
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#4a3e30]">
        <div className="min-w-0">
          <h2 className="font-semibold text-sm text-[#f7f0df] truncate" style={{ fontFamily: 'var(--font-display)' }}>
            {entityDef ? entityDef.name : tile ? BIOME_NAMES_VI[tile.biome] : ''}
          </h2>
          <p className="text-[11px] text-[#b8a991]">
            {entityDef && entity
              ? `#${entity.id} · ${SEX_NAMES_VI[entity.sex]} · Thế hệ ${entity.generation}`
              : tile
                ? `Tọa độ (${tile.tx}, ${tile.ty})`
                : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="eco-btn p-1 shrink-0"
          aria-label="Đóng bảng thông tin"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {entity && entityDef && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[#f0be67] font-medium">
              <GroupPixelIcon group={entityDef.group} size={14} />
              {STATE_NAMES_VI[entity.state]}
            </span>
            <button
              type="button"
              onClick={onToggleFollow}
              className={`px-2 py-1 text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                following ? 'eco-btn-active' : 'eco-btn'
              }`}
              aria-label={following ? 'Dừng theo dõi sinh vật' : 'Theo dõi sinh vật'}
            >
              <Crosshair className="w-3 h-3" />
              {following ? 'Đang bám' : 'Theo dõi'}
            </button>
          </div>

          <div className="space-y-2">
            <MeterBar
              label={`Máu (${Math.round(entity.health)}/${entity.maxHealth})`}
              value={entity.health / Math.max(1, entity.maxHealth || entityDef.maxHealth)}
              color="#78b856"
            />
            <MeterBar label="Độ no" value={1 - entity.hunger} color="#d99a43" />
            <MeterBar label="Nước uống" value={1 - entity.thirst} color="#58b0de" />
            <MeterBar label="Năng lượng" value={entity.energy} color="#a48ed6" />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#403528] text-[11px]">
            <div>
              <span className="text-[#a89a82] block">Tuổi</span>
              <span className="font-mono tabular-nums text-[#f3ebd8]">
                {entity.ageDays.toFixed(1)} / {entityDef.maxAgeDays} ng
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Tốc độ</span>
              <span className="font-mono tabular-nums text-[#f3ebd8]">
                {(entity.speed || entityDef.speed).toFixed(2)} ô/s
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Sinh sản</span>
              <span className="font-mono tabular-nums text-[#f3ebd8]">
                {entity.offspringCount} con ({Math.round(entity.fertilityTrait * 100)}%)
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Nhóm</span>
              <span className="text-[#f3ebd8]">{GROUP_NAMES_VI[entityDef.group]}</span>
            </div>
          </div>

          {entity.genes && (
            <div className="pt-2 border-t border-[#403528] space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#d8c9ac]">Đặc điểm di truyền</span>
                <span className="font-mono text-[#a89a82]">Dòng {entity.genes.lineageId}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Gen tốc độ</span>
                  <span className="font-mono tabular-nums text-[#f0be67]">
                    {Math.round(entity.genes.speedMult * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Kích thước</span>
                  <span className="font-mono tabular-nums text-[#d8f0b8]">
                    {Math.round(entity.genes.sizeMult * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Giác quan</span>
                  <span className="font-mono tabular-nums text-[#8ad0f0]">
                    {Math.round(entity.genes.senseMult * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Chịu lạnh</span>
                  <span className="font-mono tabular-nums text-[#e6c5a3]">
                    {entity.genes.coldTolerance >= 0 ? '+' : ''}
                    {entity.genes.coldTolerance.toFixed(1)}°C
                  </span>
                </div>
              </div>
            </div>
          )}

          {entity.cognition && (
            <div className="pt-2 border-t border-[#403528] space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#f0be67] flex items-center gap-1.5">
                  {tribe && (
                    <span
                      className="w-2.5 h-2.5 inline-block border border-black/40"
                      style={{ backgroundColor: tribe.color }}
                    />
                  )}
                  {tribe ? tribe.name : 'Cá thể tự do'}
                </span>
                <span className="font-mono tabular-nums text-[#a89a82]">
                  IQ {Math.round(entity.cognition.intelligence * 100)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Vai trò</span>
                  <span className="text-[#f3ebd8]">{ROLE_NAMES_VI[entity.cognition.role]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Công cụ</span>
                  <span className="text-[#9fd0c7]">{TOOL_NAMES_VI[entity.cognition.tool]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Hái lượm</span>
                  <span className="font-mono tabular-nums text-[#d8f0b8]">
                    {Math.round(entity.cognition.skills.foraging * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#a89a82]">Chiến đấu</span>
                  <span className="font-mono tabular-nums text-[#f2a48d]">
                    {Math.round(entity.cognition.skills.combat * 100)}%
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-[#bdb099]">
                Giao tiếp: <span className="text-[#f3ebd8]">{entity.cognition.lastCommLabel}</span>
              </div>
              <div className="text-[11px] text-[#a89a82]">
                Trí nhớ ({entity.cognition.memory.length}):{' '}
                <span className="text-[#cbbda4]">
                  {entity.cognition.memory[0]?.label ?? 'Trống'}
                </span>
              </div>
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-[#bdb099]">{entityDef.description}</p>
        </div>
      )}

      {tile && (
        <div className={`space-y-2 ${entity ? 'pt-2 border-t border-[#4a3e30]' : ''}`}>
          {entity && (
            <div className="flex items-center justify-between text-[11px] text-[#cbbda4]">
              <span>Nền: {BIOME_NAMES_VI[tile.biome]}</span>
              <span className="font-mono tabular-nums">
                ({tile.tx}, {tile.ty})
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
            <div>
              <span className="text-[#a89a82] block">Nhiệt độ</span>
              <span className="font-mono tabular-nums text-[#f3ebd8]">{tile.temperature.toFixed(1)}°C</span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Ánh sáng</span>
              <span className="font-mono tabular-nums text-[#f3ebd8]">{Math.round(tile.light * 100)}%</span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Độ ẩm đất</span>
              <span className="font-mono tabular-nums text-[#8ad0f0]">{Math.round(tile.moisture * 100)}%</span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Độ phì nhiêu</span>
              <span className="font-mono tabular-nums text-[#a8d873]">{Math.round(tile.fertility * 100)}%</span>
            </div>
          </div>

          {plantDef && (
            <div className="pt-2 border-t border-[#403528] space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#c9e6a5] font-medium">{plantDef.name}</span>
                <span className="font-mono tabular-nums text-[#cbbda4]">
                  {Math.round(tile.plantGrowth * 100)}% trưởng thành
                </span>
              </div>
              <MeterBar label="Sức sống thực vật" value={tile.plantHealth} color="#76b84b" />
            </div>
          )}

          {tile.hasMushroom && (
            <div className="pt-1.5 border-t border-[#403528] flex items-center justify-between text-[11px]">
              <span className="text-[#eb9b8e]">Nấm phân giải</span>
              <span className="font-mono tabular-nums text-[#cbbda4]">
                {Math.round(tile.mushroomGrowth * 100)}%
              </span>
            </div>
          )}

          {tile.carcass && (
            <div className="pt-1.5 border-t border-[#403528] space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#e2a88a] font-medium">Xác đang phân hủy</span>
                <span className="font-mono tabular-nums text-[#cbbda4]">
                  {Math.round((tile.carcass.biomass / Math.max(0.01, tile.carcass.maxBiomass)) * 100)}%
                </span>
              </div>
              <MeterBar
                label="Sinh khối còn lại"
                value={tile.carcass.biomass / Math.max(0.01, tile.carcass.maxBiomass)}
                color="#c97d63"
              />
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
