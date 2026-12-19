import React, { useState } from 'react';
import { X } from 'lucide-react';
import { WorldEngine } from '../engine/simulation';
import { speciesRegistry } from '../engine/speciesRegistry';
import {
  CIV_STAGE_NAMES_VI,
  DietGroup,
  EcosystemStats,
  GROUP_NAMES_VI,
  PopulationSnapshot,
} from '../engine/types';
import { GroupPixelIcon } from './EcosystemIcons';

interface StatsDrawerProps {
  stats: EcosystemStats;
  history: PopulationSnapshot[];
  engine: WorldEngine;
  onClose: () => void;
}

function buildPolyline(
  len: number,
  getValue: (idx: number) => number,
  minVal: number,
  maxVal: number,
  width: number,
  height: number
): string {
  if (len < 2) return '';
  const span = Math.max(0.01, maxVal - minVal);
  const pts: string[] = [];
  for (let i = 0; i < len; i++) {
    const x = (i / (len - 1)) * width;
    const y = height - ((getValue(i) - minVal) / span) * (height - 10) - 5;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function StatsDrawer({ stats, history, engine, onClose }: StatsDrawerProps) {
  const [tab, setTab] = useState<'population' | 'evolution'>('population');
  const [selectedSpecies, setSelectedSpecies] = useState<string>('rabbit');

  const faunaMax = Math.max(
    10,
    ...history.map((h) => Math.max(h.herbivores, h.carnivores, h.omnivores, h.carcasses))
  );
  const w = 360;
  const h = 104;

  const allSpecies = speciesRegistry.getAll();
  const faunaSpecies = allSpecies.filter((s) => s.group !== DietGroup.Plant && s.speed > 0);
  const regional = engine.getRegionalDivergence(selectedSpecies);

  const traitSeries = engine.traitHistory.filter((t) => t.bySpecies[selectedSpecies]);
  const latestTrait = traitSeries[traitSeries.length - 1]?.bySpecies[selectedSpecies];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Biểu đồ và tiến hóa hệ sinh thái"
      onClick={onClose}
    >
      <div
        className="eco-panel w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#4e4234]">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-[#f7f0df]" style={{ fontFamily: 'var(--font-display)' }}>
              Sinh thái & Tiến hóa
            </h2>
            <div className="flex items-center gap-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'population'}
                onClick={() => setTab('population')}
                className={`px-2.5 py-1 text-xs cursor-pointer whitespace-nowrap ${
                  tab === 'population' ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                Quần thể
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'evolution'}
                onClick={() => setTab('evolution')}
                className={`px-2.5 py-1 text-xs cursor-pointer whitespace-nowrap ${
                  tab === 'evolution' ? 'eco-btn-active' : 'eco-btn'
                }`}
              >
                Di truyền & Tiến hóa
              </button>
            </div>
          </div>

          <button type="button" onClick={onClose} className="eco-btn p-1.5" aria-label="Đóng biểu đồ">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto eco-scroll space-y-4 text-xs">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pb-3 border-b border-[#3e3429]">
            <div>
              <span className="text-[#a89a82] block">Tổng cá thể</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#f7f0df]">
                {stats.totalAnimals}
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Thế hệ cao nhất</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#f0be67]">
                F{stats.maxGeneration}
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Sinh ra</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#a8d873]">
                {stats.births}
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Tử vong</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#e28574]">
                {stats.deaths}
              </span>
            </div>
            <div>
              <span className="text-[#a89a82] block">Tuyệt chủng</span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#e66f51]">
                {stats.extinctSpecies.length}
              </span>
            </div>
          </div>

          {/* Civilization & Environment Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pb-3 border-b border-[#3e3429]">
            <div className="bg-[#231d16] border border-[#453a2d] px-2.5 py-2">
              <span className="text-[#a89a82] block">Dân số bộ tộc</span>
              <span className="font-mono tabular-nums text-sm text-[#f0be67] font-medium">
                {stats.sapientPop} ({stats.activeTribes} tộc)
              </span>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] px-2.5 py-2">
              <span className="text-[#a89a82] block">Diện tích lãnh thổ</span>
              <span className="font-mono tabular-nums text-sm text-[#8ad0f0] font-medium">
                {stats.totalTerritoryTiles.toLocaleString('vi-VN')} ô²
              </span>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] px-2.5 py-2">
              <span className="text-[#a89a82] block">Văn minh / Cao nhất</span>
              <span className="font-mono tabular-nums text-sm text-[#f5d27a] font-medium">
                {stats.civilizationsCount} · {CIV_STAGE_NAMES_VI[stats.maxCivStage]}
              </span>
            </div>
            <div className="bg-[#231d16] border border-[#453a2d] px-2.5 py-2">
              <span className="text-[#a89a82] block">Sức khỏe môi trường</span>
              <span
                className="font-mono tabular-nums text-sm font-medium"
                style={{
                  color:
                    stats.envHealth >= 70
                      ? '#9be07a'
                      : stats.envHealth >= 45
                        ? '#f0be67'
                        : '#f06454',
                }}
              >
                {stats.envHealth}% ({stats.avgTemp.toFixed(0)}°C)
              </span>
            </div>
          </div>

          {tab === 'population' && (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="font-medium text-[#e9dec5]">Biến động quần thể động vật</span>
                  <div className="flex items-center gap-3 text-[11px] text-[#c7b9a1]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#f2e8cf] inline-block" /> Ăn cỏ
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#e66f51] inline-block" /> Ăn thịt
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#e3b254] inline-block" /> Ăn tạp
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#c48d7e] inline-block" /> Xác
                    </span>
                  </div>
                </div>
                <div className="bg-[#1b1611] border border-[#4a3e30] p-2">
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 block" preserveAspectRatio="none">
                    <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="#2f271e" strokeWidth="1" />
                    <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="#2f271e" strokeWidth="1" />
                    <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="#2f271e" strokeWidth="1" />
                    {history.length >= 2 && (
                      <>
                        <polyline
                          fill="none"
                          stroke="#f2e8cf"
                          strokeWidth="2"
                          points={buildPolyline(history.length, (i) => history[i].herbivores, 0, faunaMax, w, h)}
                        />
                        <polyline
                          fill="none"
                          stroke="#e66f51"
                          strokeWidth="2"
                          points={buildPolyline(history.length, (i) => history[i].carnivores, 0, faunaMax, w, h)}
                        />
                        <polyline
                          fill="none"
                          stroke="#e3b254"
                          strokeWidth="2"
                          points={buildPolyline(history.length, (i) => history[i].omnivores, 0, faunaMax, w, h)}
                        />
                        <polyline
                          fill="none"
                          stroke="#c48d7e"
                          strokeWidth="1.5"
                          strokeDasharray="3,2"
                          points={buildPolyline(history.length, (i) => history[i].carcasses, 0, faunaMax, w, h)}
                        />
                      </>
                    )}
                  </svg>
                </div>
              </div>

              <div>
                <h3 className="font-medium text-[#e9dec5] mb-2">
                  Danh sách loài đã đăng ký ({allSpecies.length})
                </h3>
                <div className="overflow-x-auto border border-[#42372a]">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#2a231c] text-[#b8a991] text-[11px]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Loài</th>
                        <th className="py-2 px-3 font-medium">Nhóm</th>
                        <th className="py-2 px-3 font-medium">Ngưỡng nhiệt</th>
                        <th className="py-2 px-3 font-medium text-right">Số lượng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#362d23]">
                      {allSpecies.map((sp) => {
                        const cnt = stats.bySpecies[sp.id] ?? 0;
                        const isExtinct = stats.extinctSpecies.includes(sp.id);
                        return (
                          <tr key={sp.id} className="hover:bg-[#2a231c]/70">
                            <td className="py-2 px-3">
                              <span className="inline-flex items-center gap-2 text-[#f3ebd8] font-medium">
                                <GroupPixelIcon group={sp.group} size={14} />
                                {sp.name}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[#cbbda4]">{GROUP_NAMES_VI[sp.group]}</td>
                            <td className="py-2 px-3 text-[#a89a82] font-mono tabular-nums text-[11px]">
                              {sp.tempMin}°C → {sp.tempMax}°C
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono tabular-nums ${
                                isExtinct ? 'text-[#e66f51]' : 'text-[#f3ebd8]'
                              }`}
                            >
                              {isExtinct ? 'Tuyệt chủng' : cnt}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[11px] text-[#9e9078]">
                  LOD mô phỏng thực tế: Gần camera {stats.lodFull} · Trung bình {stats.lodMid} · Từ xa {stats.lodFast} cá thể.
                </p>
              </div>
            </>
          )}

          {tab === 'evolution' && (
            <>
              {/* Species Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                {faunaSpecies.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSelectedSpecies(sp.id)}
                    className={`px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      selectedSpecies === sp.id ? 'eco-btn-active' : 'eco-btn'
                    }`}
                  >
                    <GroupPixelIcon group={sp.group} size={13} />
                    {sp.name}
                  </button>
                ))}
              </div>

              {/* Trait Drift Graph */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="font-medium text-[#e9dec5]">
                    Xu hướng chọn lọc tự nhiên (TB đặc điểm theo ngày)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] text-[#c7b9a1]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#f0be67] inline-block" /> Tốc độ
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#a8d873] inline-block" /> Kích thước
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-0.5 bg-[#70c4f0] inline-block" /> Giác quan
                    </span>
                  </div>
                </div>
                <div className="bg-[#1b1611] border border-[#4a3e30] p-2">
                  {traitSeries.length < 2 ? (
                    <div className="h-24 flex items-center justify-center text-[#9e9078] text-[11px]">
                      Đang tích lũy dữ liệu tiến hóa qua các thế hệ (hãy tăng tốc 4x–8x để quan sát biến đổi).
                    </div>
                  ) : (
                    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-24 block" preserveAspectRatio="none">
                      <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="#383026" strokeWidth="1" strokeDasharray="3,3" />
                      <polyline
                        fill="none"
                        stroke="#f0be67"
                        strokeWidth="2"
                        points={buildPolyline(
                          traitSeries.length,
                          (i) => traitSeries[i].bySpecies[selectedSpecies].avgSpeed,
                          0.75,
                          1.35,
                          w,
                          h
                        )}
                      />
                      <polyline
                        fill="none"
                        stroke="#a8d873"
                        strokeWidth="2"
                        points={buildPolyline(
                          traitSeries.length,
                          (i) => traitSeries[i].bySpecies[selectedSpecies].avgSize,
                          0.75,
                          1.35,
                          w,
                          h
                        )}
                      />
                      <polyline
                        fill="none"
                        stroke="#70c4f0"
                        strokeWidth="2"
                        points={buildPolyline(
                          traitSeries.length,
                          (i) => traitSeries[i].bySpecies[selectedSpecies].avgSense,
                          0.75,
                          1.35,
                          w,
                          h
                        )}
                      />
                    </svg>
                  )}
                </div>
                {latestTrait && (
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[#cbbda4]">
                    <span>
                      Tốc độ TB:{' '}
                      <strong className="font-mono tabular-nums text-[#f0be67]">
                        {Math.round(latestTrait.avgSpeed * 100)}%
                      </strong>
                    </span>
                    <span>
                      Kích thước TB:{' '}
                      <strong className="font-mono tabular-nums text-[#a8d873]">
                        {Math.round(latestTrait.avgSize * 100)}%
                      </strong>
                    </span>
                    <span>
                      Giác quan TB:{' '}
                      <strong className="font-mono tabular-nums text-[#70c4f0]">
                        {Math.round(latestTrait.avgSense * 100)}%
                      </strong>
                    </span>
                    <span>
                      Chịu lạnh TB:{' '}
                      <strong className="font-mono tabular-nums text-[#e6c5a3]">
                        {latestTrait.avgColdTolerance >= 0 ? '+' : ''}
                        {latestTrait.avgColdTolerance.toFixed(1)}°C
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Regional Divergence */}
              <div>
                <h3 className="font-medium text-[#e9dec5] mb-2">
                  Phân hóa quần thể theo vùng địa lý
                </h3>
                {regional.length === 0 ? (
                  <p className="text-[11px] text-[#a89a82]">Không còn cá thể nào của loài này.</p>
                ) : (
                  <div className="overflow-x-auto border border-[#42372a]">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#2a231c] text-[#b8a991] text-[11px]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Khu vực</th>
                          <th className="py-2 px-3 font-medium text-right">Số lượng</th>
                          <th className="py-2 px-3 font-medium text-right">Tốc độ</th>
                          <th className="py-2 px-3 font-medium text-right">Kích thước</th>
                          <th className="py-2 px-3 font-medium text-right">Chịu lạnh</th>
                          <th className="py-2 px-3 font-medium text-right">Thế hệ TB</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#362d23] font-mono tabular-nums text-[11px]">
                        {regional.map((r) => (
                          <tr key={r.regionId} className="hover:bg-[#2a231c]/70">
                            <td className="py-2 px-3 font-sans text-[#f3ebd8] font-medium">{r.label}</td>
                            <td className="py-2 px-3 text-right text-[#f3ebd8]">{r.count}</td>
                            <td className="py-2 px-3 text-right text-[#f0be67]">{Math.round(r.avgSpeed * 100)}%</td>
                            <td className="py-2 px-3 text-right text-[#a8d873]">{Math.round(r.avgSize * 100)}%</td>
                            <td className="py-2 px-3 text-right text-[#e6c5a3]">
                              {r.avgColdTolerance >= 0 ? '+' : ''}
                              {r.avgColdTolerance.toFixed(1)}°C
                            </td>
                            <td className="py-2 px-3 text-right text-[#cbbda4]">F{r.avgGeneration}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Extinction Log */}
              {engine.extinctionLog.length > 0 && (
                <div>
                  <h3 className="font-medium text-[#e66f51] mb-1.5">Lịch sử tuyệt chủng</h3>
                  <div className="space-y-1">
                    {engine.extinctionLog.map((ev, idx) => (
                      <div
                        key={`${ev.speciesId}-${idx}`}
                        className="px-3 py-2 bg-[#331c1a] border border-[#6e3530] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[#ffd8d1] font-medium">
                          {ev.speciesName} (Ngày {ev.day}, Năm {ev.year})
                        </span>
                        <span className="text-[#dba9a2]">{ev.cause}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
