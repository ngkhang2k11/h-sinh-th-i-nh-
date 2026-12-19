import React from 'react';
import { Eye, FolderOpen, Hammer, Play, Shield } from 'lucide-react';
import { GAME_MODE_NAMES_VI, GameMode } from '../engine/types';
import { LittleEcosystemCrest } from './EcosystemIcons';

interface TitleOverlayProps {
  hasSave: boolean;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  onStart: () => void;
  onOpenLoad: () => void;
}

const MODE_META: Array<{ id: GameMode; icon: React.ComponentType<{ className?: string }>; desc: string }> = [
  { id: 'observer', icon: Eye, desc: 'Quan sát & theo dõi lịch sử' },
  { id: 'creator', icon: Hammer, desc: 'Tạo địa hình, khí hậu & loài' },
  { id: 'survival', icon: Shield, desc: 'Can thiệp với năng lượng giới hạn' },
];

export function TitleOverlay({
  hasSave,
  selectedMode,
  onSelectMode,
  onStart,
  onOpenLoad,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
      {/* Focused scrim behind left title block so world remains crisp & bright */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(16, 20, 14, 0.86) 0%, rgba(16, 20, 14, 0.5) 40%, rgba(16, 20, 14, 0.08) 74%, rgba(16, 20, 14, 0.04) 100%)',
        }}
      />

      <div className="flex-1 flex items-center px-6 sm:px-14 relative z-10">
        <div className="max-w-md space-y-5 pointer-events-auto">
          <LittleEcosystemCrest className="w-[290px] sm:w-[360px] h-auto block drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]" />

          {/* Clean 3-mode selector */}
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Chọn chế độ chơi">
            {MODE_META.map(({ id, icon: Icon, desc }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selectedMode === id}
                title={desc}
                onClick={() => onSelectMode(id)}
                className={`px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  selectedMode === id ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {GAME_MODE_NAMES_VI[id]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="eco-btn-primary px-7 py-3 text-base font-semibold inline-flex items-center gap-2.5 whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Bắt đầu
            </button>

            {hasSave && (
              <button
                type="button"
                onClick={onOpenLoad}
                className="eco-btn px-4 py-3 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                Tải bản lưu
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Single flat, borderless control hint line with high-contrast scrim strip */}
      <div
        className="relative z-10 px-6 sm:px-14 pb-5 pt-6 text-center sm:text-left"
        style={{
          background: 'linear-gradient(to top, rgba(12, 16, 11, 0.72), transparent)',
        }}
      >
        <p className="text-xs font-medium text-[#f5ecd8] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          Kéo hoặc WASD để di chuyển · Cuộn để thu phóng · Nhấp ô để kiểm tra · Space tạm dừng
        </p>
      </div>
    </div>
  );
}
