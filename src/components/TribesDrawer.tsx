import React, { useState } from 'react';
import { Flag, Swords, X } from 'lucide-react';
import { WorldEngine } from '../engine/simulation';
import { speciesRegistry } from '../engine/speciesRegistry';
import {
  CIV_STAGE_NAMES_VI,
  LAW_NAMES_VI,
  RELATION_NAMES_VI,
  ROLE_NAMES_VI,
  SHELTER_NAMES_VI,
  TECH_NAMES_VI,
  TOOL_NAMES_VI,
  TribeRole,
  TribeState,
} from '../engine/types';

interface TribesDrawerProps {
  engine: WorldEngine;
  onJumpToTribe: (x: number, y: number) => void;
  onClose: () => void;
}

const RELATION_COLOR: Record<string, string> = {
  peace: '#cbbda4',
  trade: '#8ad0f0',
  alliance: '#9be07a',
  rivalry: '#f0b867',
  border_dispute: '#e88b55',
  war: '#f06454',
  truce: '#d9c48a',
};

export function TribesDrawer({ engine, onJumpToTribe, onClose }: TribesDrawerProps) {
  const [tab, setTab] = useState<'tribes' | 'diplomacy' | 'wars'>('tribes');

  const sys = engine.tribeSystem;
  const aliveTribes = sys.tribes.filter((t) => t.alive);
  const membersMap = sys.getMembersMap(engine.entities);
  const totalSapient = Array.from(membersMap.values()).reduce((s, arr) => s + arr.length, 0);
  const totalShelters = aliveTribes.reduce((s, t) => s + t.shelters.length, 0);
  const civCount = aliveTribes.filter(
    (t) => t.civStage === 'civilization' || t.civStage === 'technological'
  ).length;
  const cityCount = aliveTribes.filter((t) => !!t.cityName).length;

  // Build unique tribe pairs for diplomacy view
  const pairs: Array<{ a: TribeState; b: TribeState; score: number; status: string; reason: string }> = [];
  for (let i = 0; i < aliveTribes.length; i++) {
    for (let j = i + 1; j < aliveTribes.length; j++) {
      const a = aliveTribes[i];
      const b = aliveTribes[j];
      const rel = a.relations[b.id];
      pairs.push({
        a,
        b,
        score: rel?.score ?? 0,
        status: rel?.status ?? 'peace',
        reason: rel?.reason ?? 'Chưa có tiếp xúc đáng kể',
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Xã hội, bộ tộc và chiến tranh"
      onClick={onClose}
    >
      <div
        className="eco-panel w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#4a3e30] gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-wrap">
            <h2
              className="font-semibold text-base text-[#f7f0df] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Bộ tộc &amp; Xã hội
            </h2>
            <div className="flex items-center gap-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'tribes'}
                onClick={() => setTab('tribes')}
                className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                  tab === 'tribes' ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                Bộ tộc
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'diplomacy'}
                onClick={() => setTab('diplomacy')}
                className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                  tab === 'diplomacy' ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                Ngoại giao
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'wars'}
                onClick={() => setTab('wars')}
                className={`px-2.5 py-1 text-xs whitespace-nowrap cursor-pointer ${
                  tab === 'wars' ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                Chiến tranh &amp; Biên niên
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="eco-btn p-1 shrink-0 cursor-pointer"
            aria-label="Đóng bảng bộ tộc"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto eco-scroll text-xs">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-[#231d16] border border-[#453a2d] p-2.5">
              <div className="text-[11px] text-[#a89a82]">Bộ tộc sống</div>
              <div className="font-mono tabular-nums text-sm text-[#f7f0df] font-medium">
                {aliveTribes.length}
              </div>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] p-2.5">
              <div className="text-[11px] text-[#a89a82]">Dân số thông minh</div>
              <div className="font-mono tabular-nums text-sm text-[#f0be67] font-medium">
                {totalSapient}
              </div>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] p-2.5">
              <div className="text-[11px] text-[#a89a82]">Văn minh / Thành phố</div>
              <div className="font-mono tabular-nums text-sm text-[#9be07a] font-medium">
                {civCount} / {cityCount}
              </div>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] p-2.5">
              <div className="text-[11px] text-[#a89a82]">Công trình / Chiến tranh</div>
              <div className="font-mono tabular-nums text-sm text-[#f07664] font-medium">
                {totalShelters} / {sys.wars.length}
              </div>
            </div>
          </div>

          {tab === 'tribes' && (
            <div className="space-y-3">
              {aliveTribes.length === 0 ? (
                <p className="text-[#a89a82] py-4 text-center">
                  Hiện chưa có bộ tộc nào đang hoạt động. Thả thêm Người rừng hoặc Khỉ núi để hình thành bộ tộc.
                </p>
              ) : (
                aliveTribes.map((tribe) => {
                  const members = membersMap.get(tribe.id) ?? [];
                  const spDef = speciesRegistry.get(tribe.speciesId);
                  const roleCounts: Partial<Record<TribeRole, number>> = {};
                  const toolCounts: Record<string, number> = {};
                  for (const m of members) {
                    if (m.cognition) {
                      roleCounts[m.cognition.role] = (roleCounts[m.cognition.role] ?? 0) + 1;
                      if (m.cognition.tool !== 'none') {
                        toolCounts[m.cognition.tool] = (toolCounts[m.cognition.tool] ?? 0) + 1;
                      }
                    }
                  }
                  const shelterSummary = [
                    'hut',
                    'granary',
                    'watchtower',
                    'totem',
                    'farm',
                    'market',
                    'city_hall',
                    'workshop',
                  ]
                    .map((t) => {
                      const n = tribe.shelters.filter((s) => s.type === t).length;
                      return n > 0 ? `${SHELTER_NAMES_VI[t as keyof typeof SHELTER_NAMES_VI]}: ${n}` : null;
                    })
                    .filter(Boolean)
                    .join(' · ');

                  const stageName = CIV_STAGE_NAMES_VI[tribe.civStage ?? 'primitive'];
                  const lawName = LAW_NAMES_VI[tribe.law ?? 'customary'];
                  const techList = (tribe.techs ?? ['fire']).map((id) => TECH_NAMES_VI[id]).join(', ');

                  return (
                    <div
                      key={tribe.id}
                      className="bg-[#231d16] border border-[#4a3e30] p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 shrink-0 border border-black/40"
                            style={{ backgroundColor: tribe.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <h3 className="font-semibold text-sm text-[#f7f0df] truncate">
                              {tribe.name}
                              {tribe.cityName ? (
                                <span className="text-[#f5d27a] font-normal text-xs ml-1.5">
                                  · ★ {tribe.cityName}
                                </span>
                              ) : null}
                            </h3>
                            <p className="text-[11px] text-[#b8a991]">
                              <span className="text-[#9be07a]">{stageName}</span> · {spDef?.name ?? tribe.speciesId} · Thủ lĩnh #{tribe.leaderId ?? '—'} · Dân số{' '}
                              <span className="font-mono tabular-nums text-[#f3ebd8]">{members.length}</span> · Lãnh thổ{' '}
                              <span className="font-mono tabular-nums text-[#f3ebd8]">R{tribe.territoryRadius}</span>
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToTribe(tribe.homeX, tribe.homeY);
                            onClose();
                          }}
                          className="eco-btn px-2 py-1 text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          aria-label={`Xem trại ${tribe.name}`}
                        >
                          <Flag className="w-3 h-3" />
                          Đến trại
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1 border-t border-[#3b3126]">
                        <div>
                          <span className="text-[#a89a82] block">Lương thực</span>
                          <span className="font-mono tabular-nums text-[#f0cc81]">
                            {Math.round(tribe.resources.food)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#a89a82] block">Gỗ</span>
                          <span className="font-mono tabular-nums text-[#d8c099]">
                            {Math.round(tribe.resources.wood)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#a89a82] block">Đá</span>
                          <span className="font-mono tabular-nums text-[#c4ccd0]">
                            {Math.round(tribe.resources.stone)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#a89a82] block">Tri thức</span>
                          <span className="font-mono tabular-nums text-[#8ad0f0]">
                            {Math.round(tribe.resources.knowledge)}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#cbbda4] space-y-1 pt-1 border-t border-[#3b3126]">
                        <div>
                          <span className="text-[#a89a82]">Tập quán: </span>
                          <span className="text-[#f0be67]">{tribe.culture.customName}</span>
                          <span className="text-[#786855]"> · </span>
                          <span className="text-[#a89a82]">Luật: </span>
                          <span className="text-[#e8dfd0]">{lawName}</span>
                        </div>
                        <div>
                          <span className="text-[#a89a82]">Công trình: </span>
                          <span>{shelterSummary || 'Chưa dựng'}</span>
                        </div>
                        <div>
                          <span className="text-[#a89a82]">Công nghệ: </span>
                          <span className="text-[#8ad0f0]">{techList}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[#bdb099]">
                          {(Object.entries(roleCounts) as Array<[TribeRole, number]>).map(([r, n]) => (
                            <span key={r} className="font-mono tabular-nums">
                              {ROLE_NAMES_VI[r]}: {n}
                            </span>
                          ))}
                        </div>
                        {Object.keys(toolCounts).length > 0 && (
                          <div className="text-[#9fd0c7]">
                            Công cụ:{' '}
                            {Object.entries(toolCounts)
                              .map(([t, n]) => `${TOOL_NAMES_VI[t as keyof typeof TOOL_NAMES_VI]} (${n})`)
                              .join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'diplomacy' && (
            <div className="space-y-3">
              {pairs.length === 0 ? (
                <p className="text-[#a89a82] py-4 text-center">
                  Cần ít nhất 2 bộ tộc để quan sát quan hệ ngoại giao.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#4a3e30] text-[11px] text-[#a89a82]">
                        <th className="py-1.5 pr-2 font-medium">Quan hệ</th>
                        <th className="py-1.5 px-2 font-medium">Trạng thái</th>
                        <th className="py-1.5 px-2 font-medium text-right">Điểm</th>
                        <th className="py-1.5 pl-2 font-medium">Nguyên nhân</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pairs.map((p) => (
                        <tr key={`${p.a.id}-${p.b.id}`} className="border-b border-[#342b21] text-[11px]">
                          <td className="py-2 pr-2 text-[#f3ebd8] whitespace-nowrap">
                            <span
                              className="inline-block w-2 h-2 mr-1 align-middle"
                              style={{ backgroundColor: p.a.color }}
                            />
                            {p.a.name}
                            <span className="text-[#786855] mx-1">↔</span>
                            <span
                              className="inline-block w-2 h-2 mr-1 align-middle"
                              style={{ backgroundColor: p.b.color }}
                            />
                            {p.b.name}
                          </td>
                          <td
                            className="py-2 px-2 font-medium whitespace-nowrap"
                            style={{ color: RELATION_COLOR[p.status] ?? '#f3ebd8' }}
                          >
                            {RELATION_NAMES_VI[p.status as keyof typeof RELATION_NAMES_VI] ?? p.status}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#f3ebd8]">
                            {p.score > 0 ? `+${p.score}` : p.score}
                          </td>
                          <td className="py-2 pl-2 text-[#b8a991]">{p.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'wars' && (
            <div className="space-y-4">
              {sys.wars.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-medium text-[#f07664] flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5" />
                    Chiến tranh đang diễn ra
                  </h3>
                  {sys.wars.map((w) => {
                    const att = sys.getTribe(w.attackerTribeId);
                    const def = sys.getTribe(w.defenderTribeId);
                    return (
                      <div key={w.id} className="bg-[#2a1d19] border border-[#6e3a30] p-3 space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between text-[#f7f0df] font-medium">
                          <span>
                            {att?.name ?? 'Bộ tộc'} vs {def?.name ?? 'Bộ tộc'}
                          </span>
                          <span className="font-mono tabular-nums text-[#f0be67]">
                            Kiệt sức {Math.round(w.exhaustion)}%
                          </span>
                        </div>
                        <div className="text-[#d9b8ae]">Nguyên nhân: {w.cause}</div>
                        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[#cbbda4]">
                          <div>
                            Công: {w.attackerForce} quân · Đã chi {w.attackerFoodSpent} lương · Mất {w.attackerCasualties}
                          </div>
                          <div>
                            Thủ: {w.defenderForce} quân (PT {w.defenderDefense}) · Mất {w.defenderCasualties}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {sys.warHistory.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="font-medium text-[#f0be67]">Lịch sử xung đột &amp; hòa ước</h3>
                  {sys.warHistory.map((wh) => (
                    <div key={wh.id} className="bg-[#231d16] border border-[#453a2d] p-2.5 text-[11px] space-y-0.5">
                      <div className="flex justify-between text-[#f3ebd8]">
                        <span>
                          {wh.attackerName} vs {wh.defenderName}
                        </span>
                        <span className="font-mono tabular-nums text-[#a89a82]">
                          Ngày {wh.startedDay}–{wh.endedDay}
                        </span>
                      </div>
                      <div className="text-[#cbbda4]">{wh.outcome}</div>
                      <div className="font-mono tabular-nums text-[#b8a991]">
                        Tổn thất: {wh.attackerCasualties} / {wh.defenderCasualties}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <h3 className="font-medium text-[#d8c9ac]">Biên niên xã hội gần đây</h3>
                {sys.logs.length === 0 ? (
                  <p className="text-[#a89a82]">Chưa có sự kiện nào.</p>
                ) : (
                  <div className="space-y-1 max-h-60 overflow-y-auto eco-scroll">
                    {sys.logs.slice(0, 24).map((l) => (
                      <div
                        key={l.id}
                        className="flex items-start gap-2 py-1 border-b border-[#342b21] text-[11px]"
                      >
                        <span className="font-mono tabular-nums text-[#a89a82] shrink-0">
                          N{l.day}
                        </span>
                        <span className="text-[#e8dfd0]">{l.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
