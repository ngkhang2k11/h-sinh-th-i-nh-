import React, { useState } from 'react';
import { Expand, Shuffle, X } from 'lucide-react';

import { WorldDensityPreset } from '../engine/types';

interface WorldModalProps {
  currentWidth: number;
  currentHeight: number;
  currentSeed: number;
  currentName: string;
  currentDensity: WorldDensityPreset;
  onCreateWorld: (
    name: string,
    width: number,
    height: number,
    seed: number,
    density: WorldDensityPreset
  ) => void;
  onExpandWorld: (margin: number) => void;
  onClose: () => void;
}

const SIZE_PRESETS = [
  { label: 'Nhỏ (64×48)', width: 64, height: 48, note: 'Siêu mượt cho máy yếu' },
  { label: 'Vừa (96×64)', width: 96, height: 64, note: 'Cân bằng (Khuyên dùng)' },
  { label: 'Lớn (128×96)', width: 128, height: 96, note: 'Địa hình rộng rãi' },
];

const DENSITY_PRESETS: Array<{ id: WorldDensityPreset; label: string; note: string }> = [
  { id: 'balanced', label: 'Cân bằng', note: '~100–250 cá thể' },
  { id: 'dense', label: 'Đông đúc', note: '~540 cá thể' },
  { id: 'large', label: 'Quy mô lớn', note: '1.000+ cá thể (LOD)' },
];

export function WorldModal({
  currentWidth,
  currentHeight,
  currentSeed,
  currentName,
  currentDensity,
  onCreateWorld,
  onExpandWorld,
  onClose,
}: WorldModalProps) {
  const [name, setName] = useState(currentName || 'Đảo Xanh');
  const [seedInput, setSeedInput] = useState(String(Math.floor(Math.random() * 899999) + 100000));
  const [sizeIdx, setSizeIdx] = useState(1);
  const [density, setDensity] = useState<WorldDensityPreset>(currentDensity);

  const canExpand = currentWidth < 176 && currentHeight < 176;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý và tạo thế giới"
      onClick={onClose}
    >
      <div className="eco-panel w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#4e4234]">
          <h2 className="text-base font-semibold text-[#f7f0df]" style={{ fontFamily: 'var(--font-display)' }}>
            Thế giới & Mở rộng bản đồ
          </h2>
          <button type="button" onClick={onClose} className="eco-btn p-1.5" aria-label="Đóng hộp thoại thế giới">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto eco-scroll space-y-4 text-xs">
          {/* Expand existing world */}
          <div className="p-3 bg-[#262019] border border-[#4a3e30] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#f3ebd8]">Bản đồ hiện tại</span>
              <span className="font-mono tabular-nums text-[#a8d873]">
                {currentWidth} × {currentHeight} ô · Seed {currentSeed}
              </span>
            </div>
            <p className="text-[11px] text-[#b2a38b]">
              Mở rộng thêm đại dương và đảo mới ra xung quanh mà vẫn giữ nguyên toàn bộ sinh vật đang sống.
            </p>
            <button
              type="button"
              disabled={!canExpand}
              onClick={() => {
                onExpandWorld(12);
                onClose();
              }}
              className="eco-btn w-full py-2 px-3 inline-flex items-center justify-center gap-2 font-medium disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Expand className="w-3.5 h-3.5" />
              {canExpand
                ? `Mở rộng lên ${Math.min(192, currentWidth + 24)} × ${Math.min(192, currentHeight + 24)}`
                : 'Đã đạt kích thước tối đa'}
            </button>
          </div>

          <div className="border-t border-[#42372a] pt-4 space-y-3">
            <h3 className="font-medium text-[#e9dec5]">Tạo thế giới ngẫu nhiên mới</h3>

            <label className="block space-y-1">
              <span className="text-[#b8a991]">Tên thế giới</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32}
                className="w-full px-3 py-2 bg-[#1a1511] border border-[#544636] text-[#f3ebd8] focus:outline-none focus:border-[#e2a84b]"
              />
            </label>

            <div className="space-y-1">
              <span className="text-[#b8a991] block">Mã hạt giống (Seed)</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
                  className="flex-1 px-3 py-2 bg-[#1a1511] border border-[#544636] text-[#f3ebd8] font-mono tabular-nums focus:outline-none focus:border-[#e2a84b]"
                />
                <button
                  type="button"
                  onClick={() => setSeedInput(String(Math.floor(Math.random() * 899999) + 100000))}
                  className="eco-btn px-3 py-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  aria-label="Ngẫu nhiên hóa seed"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Ngẫu nhiên
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[#b8a991] block">Kích thước bản đồ</span>
              <div className="grid grid-cols-1 gap-1.5">
                {SIZE_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSizeIdx(idx)}
                    className={`px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                      sizeIdx === idx ? 'eco-btn-active' : 'eco-btn'
                    }`}
                  >
                    <span className="font-medium">{preset.label}</span>
                    <span className="text-[11px] opacity-80">{preset.note}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[#b8a991] block">Mật độ quần thể ban đầu</span>
              <div className="grid grid-cols-1 gap-1.5">
                {DENSITY_PRESETS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDensity(d.id)}
                    className={`px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                      density === d.id ? 'eco-btn-active' : 'eco-btn'
                    }`}
                  >
                    <span className="font-medium">{d.label}</span>
                    <span className="text-[11px] opacity-80">{d.note}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const preset = SIZE_PRESETS[sizeIdx];
                const parsedSeed = Number(seedInput) || Math.floor(Math.random() * 999999);
                onCreateWorld(
                  name.trim() || 'Đảo Mới',
                  preset.width,
                  preset.height,
                  parsedSeed,
                  density
                );
                onClose();
              }}
              className="eco-btn-primary w-full py-2.5 px-4 font-semibold text-sm cursor-pointer"
            >
              Tạo thế giới mới
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
