import React, { useState } from 'react';
import { MapPin, ScrollText, X } from 'lucide-react';
import { WorldEngine } from '../engine/simulation';
import { HISTORY_KIND_NAMES_VI, WorldHistoryEvent, WorldHistoryKind } from '../engine/types';

interface HistoryModalProps {
  engine: WorldEngine;
  onJumpToLocation: (x: number, y: number) => void;
  onClose: () => void;
}

type FilterKey = 'all' | 'civ' | 'war' | 'tribe' | 'species';

const FILTER_OPTIONS: Array<{ id: FilterKey; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'civ', label: 'Văn minh' },
  { id: 'war', label: 'Chiến tranh' },
  { id: 'tribe', label: 'Bộ tộc' },
  { id: 'species', label: 'Loài' },
];

const KIND_COLOR: Record<WorldHistoryKind, string> = {
  species_new: '#a8d873',
  species_extinct: '#f06454',
  tribe_found: '#8ad0f0',
  tribe_collapse: '#c7a291',
  migration: '#e8b66c',
  war: '#f06454',
  peace: '#f0be67',
  city: '#f5d27a',
  civ_advance: '#9be07a',
};

function matchesFilter(evt: WorldHistoryEvent, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'civ') return evt.kind === 'civ_advance' || evt.kind === 'city';
  if (filter === 'war') return evt.kind === 'war' || evt.kind === 'peace';
  if (filter === 'tribe') {
    return evt.kind === 'tribe_found' || evt.kind === 'tribe_collapse' || evt.kind === 'migration';
  }
  return evt.kind === 'species_new' || evt.kind === 'species_extinct';
}

export function HistoryModal({ engine, onJumpToLocation, onClose }: HistoryModalProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const events = engine.worldHistory.filter((evt) => matchesFilter(evt, filter));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Dòng thời gian lịch sử thế giới"
      onClick={onClose}
    >
      <div
        className="eco-panel w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#4a3e30]">
          <div className="flex items-center gap-2 min-w-0">
            <ScrollText className="w-4 h-4 text-[#f0be67] shrink-0" />
            <h2
              className="font-semibold text-base text-[#f7f0df] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Lịch sử thế giới
            </h2>
            <span className="font-mono tabular-nums text-xs text-[#a89a82] whitespace-nowrap">
              ({events.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="eco-btn p-1 shrink-0 cursor-pointer"
            aria-label="Đóng lịch sử thế giới"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-[#3b3126] flex flex-wrap items-center gap-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                filter === opt.id ? 'eco-btn-active' : 'eco-btn'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto eco-scroll flex-1">
          {events.length === 0 ? (
            <p className="text-xs text-[#a89a82] text-center py-8">
              Chưa có cột mốc nào trong danh mục này.
            </p>
          ) : (
            <div className="divide-y divide-[#342b21]">
              {events.map((evt) => (
                <div key={evt.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="font-mono tabular-nums text-[11px] text-[#a89a82] whitespace-nowrap shrink-0 w-20">
                      Năm {evt.year} · N{evt.day}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-medium text-[#f7f0df]"
                          style={{ color: KIND_COLOR[evt.kind] ?? '#f7f0df' }}
                        >
                          {HISTORY_KIND_NAMES_VI[evt.kind]}
                        </span>
                        <span className="text-[#f3ebd8] font-medium">{evt.title}</span>
                      </div>
                      <p className="text-[11px] text-[#c2b49b]">{evt.detail}</p>
                    </div>
                  </div>
                  {typeof evt.x === 'number' && typeof evt.y === 'number' && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToLocation(evt.x!, evt.y!);
                        onClose();
                      }}
                      className="eco-btn px-2 py-1 text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      aria-label={`Xem vị trí ${evt.title}`}
                    >
                      <MapPin className="w-3 h-3" />
                      Vị trí
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
