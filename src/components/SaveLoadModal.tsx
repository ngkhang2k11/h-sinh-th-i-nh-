import React, { useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react';
import { WorldEngine } from '../engine/simulation';
import {
  deleteSaveSlot,
  exportWorldAsJson,
  listSaveSlots,
  loadWorldFromSlot,
  parseImportedWorldJson,
  SaveSlotMeta,
  saveWorldToSlot,
} from '../engine/storage';

interface SaveLoadModalProps {
  engine: WorldEngine;
  onLoadEngine: (loaded: WorldEngine) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function SaveLoadModal({ engine, onLoadEngine, onClose, onNotify }: SaveLoadModalProps) {
  const [slots, setSlots] = useState<Array<{ slotId: string; meta: SaveSlotMeta | null }>>(() =>
    listSaveSlots()
  );
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refreshSlots = () => setSlots(listSaveSlots());

  const handleSave = (slotId: string) => {
    try {
      saveWorldToSlot(slotId, engine);
      refreshSlots();
      setError(null);
      onNotify('Đã lưu thế giới vào trình duyệt.');
    } catch {
      setError('Không thể lưu bản đồ (bộ nhớ trình duyệt đầy). Hãy thử xuất tệp JSON.');
    }
  };

  const handleLoad = (slotId: string) => {
    try {
      const loaded = loadWorldFromSlot(slotId);
      onLoadEngine(loaded);
      onNotify(`Đã tải "${loaded.name}" (Ngày ${loaded.time.day}).`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bản lưu.');
    }
  };

  const handleDelete = (slotId: string) => {
    deleteSaveSlot(slotId);
    refreshSlots();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const loaded = parseImportedWorldJson(text);
      onLoadEngine(loaded);
      onNotify(`Đã nhập thế giới "${loaded.name}".`);
      onClose();
    } catch {
      setError('Tệp JSON không hợp lệ hoặc phiên bản không tương thích.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Lưu và tải thế giới"
      onClick={onClose}
    >
      <div className="eco-panel w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#4e4234]">
          <h2 className="text-base font-semibold text-[#f7f0df]" style={{ fontFamily: 'var(--font-display)' }}>
            Lưu & Tải thế giới
          </h2>
          <button type="button" onClick={onClose} className="eco-btn p-1.5" aria-label="Đóng hộp thoại lưu và tải">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {error && (
            <div className="p-2.5 bg-[#4a2320] border border-[#a1483f] text-[#ffd9d4] text-[11px]">
              {error}
            </div>
          )}

          <div className="space-y-2">
            {slots.map(({ slotId, meta }, idx) => (
              <div
                key={slotId}
                className="p-3 bg-[#262019] border border-[#4a3e30] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-[#f3ebd8] truncate">
                      {meta ? meta.name : `Ô lưu ${idx + 1} (Trống)`}
                    </div>
                    {meta ? (
                      <div className="text-[11px] text-[#b2a38b] font-mono tabular-nums">
                        Ngày {meta.day} · {meta.seasonLabel} · {meta.width}×{meta.height} ·{' '}
                        {meta.entityCount} loài
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#8d7f6a]">Chưa có dữ liệu</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSave(slotId)}
                    className="eco-btn flex-1 py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Lưu vào ô {idx + 1}
                  </button>
                  {meta && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleLoad(slotId)}
                        className="eco-btn-active flex-1 py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Tải
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(slotId)}
                        className="eco-btn py-1.5 px-2 text-[#e0897c]"
                        aria-label={`Xóa ô lưu ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#42372a] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                exportWorldAsJson(engine);
                onNotify('Đã tải xuống tệp JSON bản đồ.');
              }}
              className="eco-btn py-2 px-3 inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="eco-btn py-2 px-3 inline-flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Nhập JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
