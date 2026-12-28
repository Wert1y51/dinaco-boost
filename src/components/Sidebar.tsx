import React from 'react';
import { motion } from 'framer-motion';
import { LayoutGrid, Zap, Gamepad2, Cpu, AlertTriangle, Settings, RefreshCw } from 'lucide-react';
import { DinacoLogo } from './DinacoLogo';
import type { NavSection } from '../types';

interface Props {
  active: NavSection;
  onChange: (section: NavSection) => void;
  pendingCount: number;
  onRescan: () => void;
  isScanning: boolean;
}

const ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; isWarning?: boolean }> = [
  { id: 'dashboard', label: 'Обзор', icon: LayoutGrid },
  { id: 'boosts', label: 'Оптимизации', icon: Zap },
  { id: 'games', label: 'Мои игры', icon: Gamepad2 },
  { id: 'system', label: 'Система', icon: Cpu },
  { id: 'bios', label: 'Оптимизация BIOS', icon: AlertTriangle, isWarning: true },
  { id: 'settings', label: 'Настройки', icon: Settings },
];

export const Sidebar: React.FC<Props> = ({ active, onChange, pendingCount, onRescan, isScanning }) => {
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
        <button type="button" className="sidebar-mini-btn" onClick={onRescan} disabled={isScanning}>
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Сканирование…' : 'Обновить'}</span>
        </button>
      </div>
    </aside>
  );
};
