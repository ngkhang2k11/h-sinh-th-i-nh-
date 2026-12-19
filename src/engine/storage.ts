import { WorldEngine } from './simulation';
import { SEASON_NAMES_VI, SerializedWorld } from './types';

export interface SaveSlotMeta {
  slotId: string;
  name: string;
  savedAt: string;
  day: number;
  seasonLabel: string;
  width: number;
  height: number;
  seed: number;
  entityCount: number;
}

const STORAGE_PREFIX = 'little_ecosystem_save_';
export const SAVE_SLOT_IDS = ['slot_1', 'slot_2', 'slot_3'] as const;

export function getSaveSlotKey(slotId: string): string {
  return `${STORAGE_PREFIX}${slotId}`;
}

export function listSaveSlots(): Array<{ slotId: string; meta: SaveSlotMeta | null }> {
  return SAVE_SLOT_IDS.map((slotId) => {
    try {
      const raw = localStorage.getItem(getSaveSlotKey(slotId));
      if (!raw) return { slotId, meta: null };
      const parsed = JSON.parse(raw) as SerializedWorld;
      return {
        slotId,
        meta: {
          slotId,
          name: parsed.name || 'Thế giới đã lưu',
          savedAt: parsed.savedAt,
          day: parsed.time?.day ?? 1,
          seasonLabel: parsed.time?.season ? SEASON_NAMES_VI[parsed.time.season] : 'Xuân',
          width: parsed.width,
          height: parsed.height,
          seed: parsed.seed,
          entityCount: parsed.entities?.length ?? 0,
        },
      };
    } catch {
      return { slotId, meta: null };
    }
  });
}

export function hasAnySavedWorld(): boolean {
  return listSaveSlots().some((s) => s.meta !== null);
}

export function saveWorldToSlot(slotId: string, engine: WorldEngine, customName?: string): SaveSlotMeta {
  const data = engine.serialize(customName);
  localStorage.setItem(getSaveSlotKey(slotId), JSON.stringify(data));
  return {
    slotId,
    name: data.name,
    savedAt: data.savedAt,
    day: data.time.day,
    seasonLabel: SEASON_NAMES_VI[data.time.season],
    width: data.width,
    height: data.height,
    seed: data.seed,
    entityCount: data.entities.length,
  };
}

export function loadWorldFromSlot(slotId: string): WorldEngine {
  const raw = localStorage.getItem(getSaveSlotKey(slotId));
  if (!raw) {
    throw new Error('Ô lưu này đang trống.');
  }
  const parsed = JSON.parse(raw) as SerializedWorld;
  return WorldEngine.deserialize(parsed);
}

export function deleteSaveSlot(slotId: string): void {
  localStorage.removeItem(getSaveSlotKey(slotId));
}

export function exportWorldAsJson(engine: WorldEngine): void {
  const data = engine.serialize();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = data.name.toLowerCase().replace(/[^a-z0-9_-]+/gi, '_');
  a.download = `little-ecosystem-${safeName}-ngay${data.time.day}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedWorldJson(jsonText: string): WorldEngine {
  const parsed = JSON.parse(jsonText) as SerializedWorld;
  return WorldEngine.deserialize(parsed);
}
