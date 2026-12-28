import React from 'react';
import { motion } from 'framer-motion';
import { LayoutGrid, Zap, Gamepad2, Cpu, AlertTriangle, Settings, RefreshCw } from 'lucide-react';
import { DinacoLogo } from './DinacoLogo';
import type { NavSection, TelemetrySnapshot } from '../types';

interface Props {
  active: NavSection;
  onChange: (section: NavSection) => void;
  pendingCount: number;
  onRescan: () => void;
  isScanning: boolean;
  telemetry?: TelemetrySnapshot | null;
  onJumpSystem?: (sub: 'monitor' | 'tools') => void;
}

const ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; isWarning?: boolean }> = [
  { id: 'dashboard', label: 'Обзор', icon: LayoutGrid },
  { id: 'boosts', label: 'Оптимизации', icon: Zap },
  { id: 'games', label: 'Мои игры', icon: Gamepad2 },
  { id: 'system', label: 'Система', icon: Cpu },
  { id: 'bios', label: 'Оптимизация BIOS', icon: AlertTriangle, isWarning: true },
  { id: 'settings', label: 'Настройки', icon: Settings },
];

function loadColor(pct: number): string {
  if (pct >= 88) return 'var(--status-err)';
  if (pct >= 72) return 'var(--status-warn)';
  return 'var(--accent)';
}

function tempColor(c: number | null | undefined): string {
  if (c === null || c === undefined) return 'var(--accent)';
  if (c >= 82) return 'var(--status-err)';
  if (c >= 70) return 'var(--status-warn)';
  return 'var(--accent)';
}

function pingColor(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return 'var(--accent)';
  if (ms > 85) return 'var(--status-err)';
  if (ms > 45) return 'var(--status-warn)';
  return 'var(--status-ok)';
}

export const Sidebar: React.FC<Props> = ({
  active,
  onChange,
  pendingCount,
  onRescan,
  isScanning,
  telemetry,
  onJumpSystem,
}) => {
  const cpuPct = telemetry?.cpuPercent ?? 0;
  const ramPct = telemetry?.ram.percent ?? 0;
  const gpuTemp = telemetry?.gpu?.temperature;
  const gpuUtil = telemetry?.gpu?.utilization ?? 0;
  const pingMs = telemetry?.ping.cloudflareMs;
  const pingBarPct = pingMs !== null && pingMs !== undefined ? Math.max(6, Math.min(100, Math.round((pingMs / 120) * 100))) : 0;

  return (
    <aside className="sidebar">
      <div className="sidebar-top app-drag">
        <div className="traffic-lights app-no-drag" role="group" aria-label="Управление окном">
          <button type="button" className="tl-btn tl-close" onClick={() => window.dinaco?.close()} title="Закрыть">
            <svg viewBox="0 0 12 12"><path d="M3.2 3.2l5.6 5.6M8.8 3.2L3.2 8.8" /></svg>
          </button>
          <button type="button" className="tl-btn tl-min" onClick={() => window.dinaco?.minimize()} title="Свернуть">
            <svg viewBox="0 0 12 12"><path d="M2.5 6h7" /></svg>
          </button>
          <button type="button" className="tl-btn tl-max" onClick={() => window.dinaco?.toggleMaximize()} title="Развернуть">
            <svg viewBox="0 0 12 12"><path d="M3.2 8.8V3.2h5.6v5.6H3.2z" /></svg>
          </button>
        </div>
      </div>

      <div className="brand-row app-drag">
        <DinacoLogo size={34} />
        <div className="min-w-0">
          <div className="brand-title">DINACO</div>
          <div className="brand-sub">Boost</div>
        </div>
      </div>

      <nav className="sidebar-nav scroller" aria-label="Навигация">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isAct = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={isAct ? 'page' : undefined}
              className="nav-item"
            >
              {isAct && (
                <motion.span
                  layoutId="dinaco-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
                  className="nav-active-pill"
                />
              )}
              <span
                className="nav-icon-wrap"
                style={item.isWarning ? { color: 'var(--status-warn)' } : undefined}
              >
                <Icon className="w-[17px] h-[17px]" />
              </span>
              <span className="nav-label">{item.label}</span>
              {item.id === 'boosts' && pendingCount > 0 && (
                <span className="nav-pill">{pendingCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {telemetry && (
          <div className="sidebar-hud" aria-label="Живые показатели ПК">
            <button
              type="button"
              className="sidebar-hud-cell"
              onClick={() => onJumpSystem?.('monitor')}
              title="Открыть мониторинг CPU"
            >
              <div className="sidebar-hud-top">
                <span className="sidebar-hud-label">CPU</span>
                <span className="sidebar-hud-val">{cpuPct}%</span>
              </div>
              <div className="hud-micro-track">
                <div className="hud-micro-fill" style={{ width: `${Math.max(4, cpuPct)}%`, background: loadColor(cpuPct) }} />
              </div>
            </button>

            <button
              type="button"
              className="sidebar-hud-cell"
              onClick={() => onJumpSystem?.('monitor')}
              title="Открыть мониторинг GPU"
            >
              <div className="sidebar-hud-top">
                <span className="sidebar-hud-label">GPU</span>
                <span className="sidebar-hud-val">
                  {gpuTemp !== null && gpuTemp !== undefined ? `${gpuTemp}°` : `${gpuUtil}%`}
                </span>
              </div>
              <div className="hud-micro-track">
                <div
                  className="hud-micro-fill"
                  style={{
                    width: `${Math.max(4, gpuTemp !== null && gpuTemp !== undefined ? Math.min(100, Math.round((gpuTemp / 95) * 100)) : gpuUtil)}%`,
                    background: tempColor(gpuTemp),
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              className="sidebar-hud-cell"
              onClick={() => onJumpSystem?.('monitor')}
              title="Открыть мониторинг ОЗУ"
            >
              <div className="sidebar-hud-top">
                <span className="sidebar-hud-label">ОЗУ</span>
                <span className="sidebar-hud-val">{ramPct}%</span>
              </div>
              <div className="hud-micro-track">
                <div className="hud-micro-fill" style={{ width: `${Math.max(4, ramPct)}%`, background: loadColor(ramPct) }} />
              </div>
            </button>

            <button
              type="button"
              className="sidebar-hud-cell"
              onClick={() => onJumpSystem?.('tools')}
              title="Открыть матрицу пинга серверов"
            >
              <div className="sidebar-hud-top">
                <span className="sidebar-hud-label">Пинг</span>
                <span className="sidebar-hud-val" style={pingMs !== null && pingMs !== undefined ? { color: pingColor(pingMs) } : undefined}>
                  {pingMs !== null && pingMs !== undefined ? `${pingMs} мс` : '—'}
                </span>
              </div>
              <div className="hud-micro-track">
                <div className="hud-micro-fill" style={{ width: `${pingBarPct}%`, background: pingColor(pingMs) }} />
              </div>
            </button>
          </div>
        )}

        <button type="button" className="sidebar-mini-btn" onClick={onRescan} disabled={isScanning}>
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Сканирование…' : 'Обновить'}</span>
        </button>
      </div>
    </aside>
  );
};
