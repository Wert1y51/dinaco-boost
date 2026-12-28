import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, RefreshCw, Trash2, XCircle, ShieldCheck, Activity } from 'lucide-react';
import { Sparkline } from '../components/Sparkline';
import { MouseLabCard } from '../components/MouseLabCard';
import type { JunkItem, StartupItem, TelemetrySnapshot, HardwareInfo, ServerPingResult } from '../types';

export type SystemSubTab = 'cleaner' | 'startup' | 'monitor' | 'tools' | 'hardware';

interface Props {
  subTab: SystemSubTab;
  onSubTabChange: (t: SystemSubTab) => void;
  junk: { items: JunkItem[]; totalMb: number };
  startup: StartupItem[];
  telemetry: TelemetrySnapshot | null;
  hardware: HardwareInfo;
  historyCpu: number[];
  historyRam: number[];
  historyGpu: number[];
  historyPing: number[];
  onCleanJunk: (targetIds: string[]) => Promise<void>;
  onToggleStartup: (item: StartupItem, enabled: boolean) => Promise<void>;
  onTrimRam: () => Promise<void>;
  onKillProcess: (pid: number, name: string) => Promise<void>;
}

export const SystemView: React.FC<Props> = ({
  subTab,
  onSubTabChange,
  junk,
  startup,
  telemetry,
  hardware,
  historyCpu,
  historyRam,
  historyGpu,
  historyPing,
  onCleanJunk,
  onToggleStartup,
  onTrimRam,
  onKillProcess,
}) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(junk.items.map((i) => i.id)));
  const [includeRecycle, setIncludeRecycle] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [trimming, setTrimming] = useState(false);

  useEffect(() => {
    setSelected((prev) => {
      const validIds = new Set(junk.items.map((i) => i.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
      }
      for (const item of junk.items) {
        if (!prev.has(item.id) && item.sizeMb > 0) next.add(item.id);
      }
      return next;
    });
  }, [junk.items]);

  // Server Ping Matrix state
  const [pingResults, setPingResults] = useState<ServerPingResult[] | null>(null);
  const [pingBusy, setPingBusy] = useState(false);

  const selectedMb = junk.items.filter((i) => selected.has(i.id)).reduce((s, i) => s + i.sizeMb, 0);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const runServerPing = async () => {
    setPingBusy(true);
    try {
      const res = await window.dinaco.pingServers();
      setPingResults(res);
    } finally {
      setPingBusy(false);
    }
  };

  const bestPingMs = pingResults?.find((r) => r.avgMs !== null)?.avgMs ?? null;

  return (
    <div className="space-y-5 pb-8">
      {/* Segmented Control */}
      <div
        className="inline-flex flex-wrap p-1 rounded-[11px] gap-1"
        style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
      >
        {(
          [
            ['cleaner', `Очистка (${Math.round(junk.totalMb)} МБ)`],
            ['startup', `Автозагрузка (${startup.filter((s) => s.enabled).length})`],
            ['monitor', 'Мониторинг'],
            ['tools', 'Тесты'],
            ['hardware', 'Железо'],
          ] as Array<[SystemSubTab, string]>
        ).map(([id, label]) => {
          const isAct = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSubTabChange(id)}
              className="relative px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition-colors tabular"
              style={{ color: isAct ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              {isAct && (
                <motion.span
                  layoutId="sys-subtab-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
                  className="absolute inset-0 rounded-[8px] pointer-events-none"
                  style={{
                    background: 'var(--bg-card)',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.16)',
                    border: '1px solid var(--border-hairline)',
                  }}
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {/* ===== CLEANER ===== */}
      {subTab === 'cleaner' && (
        <div className="space-y-4">
          <section className="dinaco-hero flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[12px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Временные файлы и кэш шейдеров
              </div>
              <div className="text-[32px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
                {selectedMb.toFixed(1)} <span className="text-[14px] font-medium" style={{ color: 'var(--text-muted)' }}>МБ</span>
              </div>
              <p className="text-[12px] mt-1.5" style={{ color: 'var(--text-secondary)' }}>
                Занятые программами файлы пропускаются автоматически.
              </p>
            </div>
            <button
              type="button"
              disabled={cleaning || (selected.size === 0 && !includeRecycle)}
              onClick={async () => {
                const ids = Array.from(selected);
                if (includeRecycle) ids.push('recycle_bin');
                setCleaning(true);
                try { await onCleanJunk(ids); } finally { setCleaning(false); }
              }}
              className="btn-mac-primary shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span>{cleaning ? 'Очистка…' : 'Очистить выбранное'}</span>
            </button>
          </section>

          <div className="inset-list">
            {junk.items.map((item) => {
              const isSel = selected.has(item.id);
              return (
                <button key={item.id} type="button" onClick={() => toggle(item.id)} className="w-full text-left inset-row">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0"
                      style={{
                        background: isSel ? 'var(--accent)' : 'var(--bg-inset)',
                        border: `1px solid ${isSel ? 'var(--accent)' : 'var(--border-strong)'}`,
                        color: '#06090e',
                      }}
                    >
                      {isSel && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{item.title}</div>
                      <div className="text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {item.description} · {item.files} файлов
                      </div>
                    </div>
                  </div>
                  <span className="status-badge warn tabular shrink-0">{item.sizeMb.toFixed(1)} МБ</span>
                </button>
              );
            })}

            <button type="button" onClick={() => setIncludeRecycle((v) => !v)} className="w-full text-left inset-row">
              <div className="flex items-center gap-3">
                <span
                  className="w-[18px] h-[18px] rounded-[5px] flex items-center justify-center shrink-0"
                  style={{
                    background: includeRecycle ? '#ef4444' : 'var(--bg-inset)',
                    border: `1px solid ${includeRecycle ? '#ef4444' : 'var(--border-strong)'}`,
                    color: '#fff',
                  }}
                >
                  {includeRecycle && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <div>
                  <div className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--status-err)' }} />
                    Корзина Windows
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Очистить без восстановления</div>
                </div>
              </div>
              <span className="status-badge muted">Опционально</span>
            </button>
          </div>
        </div>
      )}

      {/* ===== STARTUP ===== */}
      {subTab === 'startup' && (
        <div className="inset-list">
          {startup.map((item) => (
            <div key={`${item.scope}_${item.name}`} className="inset-row">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{item.name}</span>
                  <span className="status-badge muted">{item.scope}</span>
                  {item.impact === 'high' && <span className="status-badge warn">Тяжёлая</span>}
                </div>
                <div className="text-[11px] truncate mt-0.5" style={{ fontFamily: '"JetBrains Mono", Consolas, monospace', color: 'var(--text-muted)' }} title={item.command}>
                  {item.command}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleStartup(item, !item.enabled)}
                className={`mac-toggle ${item.enabled ? 'is-on' : ''}`}
              >
                <span className="mac-toggle-thumb" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ===== MONITOR ===== */}
      {subTab === 'monitor' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] tabular" style={{ color: 'var(--text-muted)' }}>
              Аптайм системы: {telemetry?.uptimeHours ?? 0} ч
            </span>
            <button
              type="button"
              disabled={trimming}
              onClick={async () => {
                setTrimming(true);
                try { await onTrimRam(); } finally { setTrimming(false); }
              }}
              className="btn-mac-primary btn-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${trimming ? 'animate-spin' : ''}`} />
              <span>{trimming ? 'Очистка ОЗУ…' : 'Очистить ОЗУ'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="dinaco-card p-4">
              <div className="flex justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
                <span>CPU</span><span>{hardware.cpu.cores}C/{hardware.cpu.threads}T</span>
              </div>
              <div className="text-[28px] font-bold tabular mt-1" style={{ color: 'var(--text-primary)' }}>
                {telemetry?.cpuPercent ?? 0}<span className="text-[13px] ml-0.5" style={{ color: 'var(--text-muted)' }}>%</span>
              </div>
              <div className="mt-2"><Sparkline data={historyCpu} color="#38bdf8" height={44} max={100} /></div>
            </div>
            <div className="dinaco-card p-4">
              <div className="flex justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
                <span>ОЗУ</span><span className="tabular">{telemetry ? `${telemetry.ram.usedGb}/${telemetry.ram.totalGb} ГБ` : '—'}</span>
              </div>
              <div className="text-[28px] font-bold tabular mt-1" style={{ color: 'var(--text-primary)' }}>
                {telemetry?.ram.percent ?? 0}<span className="text-[13px] ml-0.5" style={{ color: 'var(--text-muted)' }}>%</span>
              </div>
              <div className="mt-2"><Sparkline data={historyRam} color="#22c55e" height={44} max={100} /></div>
            </div>
            <div className="dinaco-card p-4">
              <div className="flex justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
                <span>GPU</span><span className="tabular">{telemetry?.gpu?.temperature !== null && telemetry?.gpu?.temperature !== undefined ? `${telemetry.gpu.temperature}°C` : hardware.gpu.vendor}</span>
              </div>
              <div className="text-[28px] font-bold tabular mt-1" style={{ color: 'var(--text-primary)' }}>
                {telemetry?.gpu?.utilization ?? 0}<span className="text-[13px] ml-0.5" style={{ color: 'var(--text-muted)' }}>%</span>
              </div>
              <div className="mt-2"><Sparkline data={historyGpu} color="#0ea5e9" height={44} max={100} /></div>
            </div>
            <div className="dinaco-card p-4">
              <div className="flex justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
                <span>Пинг 1.1.1.1</span><span className="tabular">8.8.8.8: {telemetry?.ping.googleMs ?? '—'}</span>
              </div>
              <div className="text-[28px] font-bold tabular mt-1" style={{ color: 'var(--text-primary)' }}>
                {telemetry?.ping.cloudflareMs ?? '—'}<span className="text-[13px] ml-1" style={{ color: 'var(--text-muted)' }}>мс</span>
              </div>
              <div className="mt-2"><Sparkline data={historyPing} color="#f59e0b" height={44} /></div>
            </div>
          </div>

          <div className="inset-list overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }} className="text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-4 font-semibold">Процесс</th>
                  <th className="py-2.5 px-3 font-semibold">PID</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Память</th>
                  <th className="py-2.5 px-3 font-semibold text-right">CPU (с)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Действие</th>
                </tr>
              </thead>
              <tbody>
                {(telemetry?.processes || []).map((p) => (
                  <tr key={p.pid} style={{ borderBottom: '1px solid var(--border-hairline)' }} className="hover:bg-[var(--bg-inset)]">
                    <td className="py-2.5 px-4">
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>{p.name}</div>
                      {p.detail && <div className="text-[11px] truncate max-w-[260px]" style={{ color: 'var(--text-muted)' }}>{p.detail}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>{p.pid}</td>
                    <td className="py-2.5 px-3 text-[12.5px] font-semibold text-right tabular" style={{ color: 'var(--accent-text)' }}>{p.ramMb.toFixed(1)} МБ</td>
                    <td className="py-2.5 px-3 text-[12px] text-right tabular" style={{ color: 'var(--text-secondary)' }}>{p.cpuSec.toFixed(1)}</td>
                    <td className="py-2.5 px-4 text-right">
                      {p.protected ? (
                        <span className="status-badge muted">Система</span>
                      ) : (
                        <button type="button" onClick={() => onKillProcess(p.pid, p.name)} className="status-badge err inline-flex items-center gap-1 cursor-pointer">
                          <XCircle className="w-3 h-3" /> Закрыть
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===== CUSTOM LABS / TOOLS ===== */}
      {subTab === 'tools' && (
        <div className="space-y-4">
          <MouseLabCard />

          {/* Multi-Region Game Server Ping & Jitter Matrix */}
          <section className="dinaco-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Activity className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
                <div>
                  <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Задержка и джиттер до игровых серверов
                  </h3>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    По 3 TCP-замера до регионов EU/US и основных DNS
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={pingBusy}
                onClick={runServerPing}
                className="btn-mac-primary btn-sm shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pingBusy ? 'animate-spin' : ''}`} />
                <span>{pingBusy ? 'Измерение…' : pingResults ? 'Обновить замеры' : 'Проверить серверы'}</span>
              </button>
            </div>

            {!pingResults ? (
              <div
                className="py-7 text-center text-[13px] rounded-[10px]"
                style={{ background: 'var(--bg-inset)', color: 'var(--text-muted)' }}
              >
                Нажмите «Проверить серверы», чтобы сравнить пинг и стабильность маршрутов.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {pingResults.map((row) => {
                  const isBest = bestPingMs !== null && row.avgMs === bestPingMs;
                  const barPct = row.avgMs !== null ? Math.min(100, Math.max(4, (row.avgMs / 160) * 100)) : 0;
                  const latColor =
                    row.avgMs === null ? 'var(--status-err)' :
                    row.avgMs <= 45 ? 'var(--status-ok)' :
                    row.avgMs <= 90 ? 'var(--status-warn)' : 'var(--status-err)';

                  return (
                    <div
                      key={row.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center gap-3"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="sm:w-[220px] shrink-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {row.region}
                          </span>
                          {isBest && <span className="status-badge done">Лучший</span>}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{row.detail}</div>
                      </div>

                      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-inset)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${barPct}%`, background: latColor }}
                        />
                      </div>

                      <div className="sm:w-[190px] flex items-center justify-between sm:justify-end gap-4 text-[12px] tabular shrink-0">
                        <span style={{ color: 'var(--text-muted)' }}>
                          {row.jitterMs !== null ? `±${row.jitterMs} мс` : `${row.lossPct}% потерь`}
                        </span>
                        <span className="font-semibold w-[56px] text-right" style={{ color: latColor }}>
                          {row.avgMs !== null ? `${row.avgMs} мс` : 'Таймаут'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===== HARDWARE (FLAT MACOS SYSTEM INFO — ZERO NESTED CARDS) ===== */}
      {subTab === 'hardware' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Процессор</h3>
              <div className="spec-row"><span className="spec-label">Модель</span><span className="spec-value">{hardware.cpu.shortName}</span></div>
              <div className="spec-row"><span className="spec-label">Ядра / Потоки</span><span className="spec-value tabular">{hardware.cpu.cores}C / {hardware.cpu.threads}T</span></div>
              <div className="spec-row"><span className="spec-label">Базовая частота</span><span className="spec-value tabular">{hardware.cpu.maxClockGhz ? `${hardware.cpu.maxClockGhz} ГГц` : '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Кэш L2 / L3</span><span className="spec-value tabular">{hardware.cpu.l2CacheMb ? `${hardware.cpu.l2CacheMb} МБ` : '—'} / {hardware.cpu.l3CacheMb ? `${hardware.cpu.l3CacheMb} МБ` : '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Схема питания</span><span className="spec-value">{hardware.powerPlanLabel}</span></div>
            </div>

            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Видеокарта и дисплей</h3>
              <div className="spec-row"><span className="spec-label">Модель</span><span className="spec-value">{hardware.gpu.name}</span></div>
              <div className="spec-row"><span className="spec-label">Видеопамять VRAM</span><span className="spec-value tabular">{hardware.gpu.vramGb ? `${hardware.gpu.vramGb} ГБ` : '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Дисплей</span><span className="spec-value tabular">{hardware.display?.width ? `${hardware.display.width}×${hardware.display.height} · ${hardware.display.refreshHz} Гц` : '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Драйвер</span><span className="spec-value tabular">{hardware.gpu.driverVersion || '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Дата драйвера</span><span className="spec-value tabular">{hardware.gpu.driverDate || '—'}</span></div>
            </div>

            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Оперативная память</h3>
              <div className="spec-row"><span className="spec-label">Объём</span><span className="spec-value tabular">{hardware.ram.totalGb} ГБ</span></div>
              <div className="spec-row"><span className="spec-label">Частота</span><span className="spec-value tabular">{hardware.ram.speedMhz ? `${hardware.ram.speedMhz} МГц` : '—'}</span></div>
              <div className="spec-row"><span className="spec-label">Модули / Режим</span><span className="spec-value tabular">{hardware.ram.sticks} шт. · {hardware.ram.channelLabel || (hardware.ram.sticks >= 2 ? 'Dual Channel' : 'Single')}</span></div>
              <div className="spec-row"><span className="spec-label">Производитель</span><span className="spec-value">{hardware.ram.manufacturer || '—'}</span></div>
            </div>

            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Накопитель</h3>
              <div className="spec-row"><span className="spec-label">Модель</span><span className="spec-value">{hardware.storage.primaryName}</span></div>
              <div className="spec-row"><span className="spec-label">Тип / Шина</span><span className="spec-value">{hardware.storage.mediaType} · {hardware.storage.busType}</span></div>
              <div className="spec-row"><span className="spec-label">Состояние</span><span className="spec-value">{hardware.storage.healthStatus || 'Healthy'}</span></div>
              <div className="spec-row"><span className="spec-label">Свободно на C:</span><span className="spec-value tabular">{hardware.storage.freeGb} ГБ</span></div>
            </div>

            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Плата и система</h3>
              <div className="spec-row"><span className="spec-label">Материнская плата</span><span className="spec-value">{hardware.motherboard.manufacturer} {hardware.motherboard.product}</span></div>
              <div className="spec-row"><span className="spec-label">Версия BIOS</span><span className="spec-value tabular">{hardware.motherboard.biosVersion || '—'}</span></div>
              <div className="spec-row"><span className="spec-label">ОС</span><span className="spec-value">{hardware.os.caption} ({hardware.os.build})</span></div>
            </div>

            <div className="dinaco-card p-5">
              <h3 className="text-[13.5px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Сеть</h3>
              <div className="spec-row"><span className="spec-label">Адаптер</span><span className="spec-value">{hardware.network.primaryName}</span></div>
              <div className="spec-row"><span className="spec-label">Скорость линка</span><span className="spec-value tabular">{hardware.network.linkSpeed || '—'}</span></div>
              <div className="spec-row"><span className="spec-label">VPN-адаптеры</span><span className="spec-value">{hardware.network.vpnCount > 0 ? hardware.network.vpnNames.join(', ') : 'Не найдены'}</span></div>
            </div>
          </div>

          <div className="dinaco-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              <span className="text-[12.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>Параметры ядра Windows</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`status-badge ${hardware.flags?.hagsEnabled ? 'done' : 'warn'}`}>HAGS: {hardware.flags?.hagsEnabled ? 'Вкл' : 'Выкл'}</span>
              <span className={`status-badge ${hardware.flags?.gameModeEnabled ? 'done' : 'warn'}`}>Game Mode: {hardware.flags?.gameModeEnabled ? 'Вкл' : 'Выкл'}</span>
              <span className={`status-badge ${hardware.flags?.vbsEnabled ? 'warn' : 'done'}`}>VBS: {hardware.flags?.vbsEnabled ? 'Активна' : 'Выкл'}</span>
              <span className="status-badge muted">{hardware.isLaptop ? 'Ноутбук' : 'Настольный ПК'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
