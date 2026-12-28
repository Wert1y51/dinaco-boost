import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  LayoutGrid,
  Zap,
  Gamepad2,
  Cpu,
  Settings,
  Play,
  RefreshCw,
  Palette,
  Activity,
  CornerDownLeft,
  Check,
  Radio,
  AlertTriangle,
} from 'lucide-react';
import { THEME_CATALOG, type DinacoTheme } from './SilkWavesCanvas';
import type { GameItem, NavSection, TweakItem } from '../types';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  activeBadge?: string;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  nav: NavSection;
  onNavigate: (section: NavSection, sysSub?: 'cleaner' | 'startup' | 'monitor' | 'tools' | 'hardware') => void;
  games: GameItem[];
  onLaunchGame: (game: GameItem) => void;
  tweaks: TweakItem[];
  onToggleTweak: (tweak: TweakItem) => void;
  gameFocus: boolean;
  onToggleGameFocus: () => void;
  onTrimRam: () => void;
  onRescan: () => void;
  theme: DinacoTheme;
  onThemeChange: (t: DinacoTheme) => void;
}

export const CommandPalette: React.FC<Props> = ({
  open,
  onClose,
  onNavigate,
  games,
  onLaunchGame,
  tweaks,
  onToggleTweak,
  gameFocus,
  onToggleGameFocus,
  onTrimRam,
  onRescan,
  theme,
  onThemeChange,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const items: PaletteAction[] = [
      {
        id: 'act_focus',
        group: 'Быстрые действия',
        label: gameFocus ? 'Выключить игровой режим' : 'Включить игровой режим',
        hint: 'Очистка ОЗУ, DNS и профиль питания',
        icon: Radio,
        activeBadge: gameFocus ? 'Вкл' : undefined,
        run: () => onToggleGameFocus(),
      },
      {
        id: 'act_ram',
        group: 'Быстрые действия',
        label: 'Очистить оперативную память (ОЗУ)',
        hint: 'EmptyWorkingSet',
        icon: Activity,
        run: () => onTrimRam(),
      },
      {
        id: 'act_ping',
        group: 'Быстрые действия',
        label: 'Тест пинга и мыши (Гц)',
        hint: 'Система → Тесты',
        icon: Activity,
        run: () => onNavigate('system', 'tools'),
      },
      {
        id: 'act_scan',
        group: 'Быстрые действия',
        label: 'Пересканировать систему',
        hint: 'Железо, параметры и игры',
        icon: RefreshCw,
        run: () => onRescan(),
      },
      // Navigation
      { id: 'nav_dash', group: 'Разделы', label: 'Обзор', hint: 'Ctrl+1', icon: LayoutGrid, run: () => onNavigate('dashboard') },
      { id: 'nav_boosts', group: 'Разделы', label: 'Оптимизации', hint: 'Ctrl+2', icon: Zap, run: () => onNavigate('boosts') },
      { id: 'nav_games', group: 'Разделы', label: 'Мои игры', hint: 'Ctrl+3', icon: Gamepad2, run: () => onNavigate('games') },
      { id: 'nav_sys', group: 'Разделы', label: 'Система', hint: 'Ctrl+4', icon: Cpu, run: () => onNavigate('system') },
      { id: 'nav_hw', group: 'Разделы', label: 'Паспорт железа', hint: 'Система → Железо', icon: Cpu, run: () => onNavigate('system', 'hardware') },
      { id: 'nav_bios', group: 'Разделы', label: 'Оптимизация BIOS', hint: 'Ctrl+5 · Осторожно', icon: AlertTriangle, run: () => onNavigate('bios') },
      { id: 'nav_set', group: 'Разделы', label: 'Настройки', hint: 'Ctrl+6', icon: Settings, run: () => onNavigate('settings') },
    ];

    for (const g of games) {
      items.push({
        id: `game_${g.id}`,
        group: 'Игры',
        label: `Запустить ${g.name}`,
        hint: g.source || g.engine,
        icon: Play,
        run: () => onLaunchGame(g),
      });
    }

    for (const t of THEME_CATALOG) {
      items.push({
        id: `theme_${t.id}`,
        group: 'Темы',
        label: `Тема: ${t.name}`,
        hint: t.desc,
        icon: Palette,
        activeBadge: theme === t.id ? 'Активна' : undefined,
        run: () => onThemeChange(t.id),
      });
    }

    for (const tw of tweaks) {
      items.push({
        id: `tw_${tw.id}`,
        group: 'Параметры',
        label: tw.title,
        hint: tw.technicalDetail,
        icon: tw.applied ? Check : Zap,
        activeBadge: tw.applied ? 'Вкл' : undefined,
        run: () => onToggleTweak(tw),
      });
    }

    return items;
  }, [gameFocus, games, tweaks, theme, onNavigate, onLaunchGame, onToggleTweak, onToggleGameFocus, onTrimRam, onRescan, onThemeChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Curated compact default view without dumping all 68 tweaks
      return actions.filter((a) => a.group !== 'Параметры').slice(0, 14);
    }
    return actions
      .filter((a) => `${a.label} ${a.hint || ''} ${a.group}`.toLowerCase().includes(q))
      .slice(0, 20);
  }, [actions, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, selectedIdx, onClose]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIdx}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx]);

  const grouped = useMemo(() => {
    const groups: Array<{ title: string; items: Array<PaletteAction & { flatIdx: number }> }> = [];
    let flatIdx = 0;
    for (const item of filtered) {
      let g = groups.find((x) => x.title === item.group);
      if (!g) {
        g = { title: item.group, items: [] };
        groups.push(g);
      }
      g.items.push({ ...item, flatIdx });
      flatIdx++;
    }
    return groups;
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4"
          style={{ background: 'rgba(4, 7, 13, 0.48)', backdropFilter: 'blur(8px)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="w-full max-w-[580px] dinaco-modal-dialog overflow-hidden"
            role="dialog"
            aria-label="Быстрые команды"
          >
            {/* Search Input */}
            <div
              className="flex items-center gap-3 px-4 h-[52px]"
              style={{ borderBottom: '1px solid var(--border-hairline)' }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Команда, игра, параметр или тема…"
                className="flex-1 bg-transparent text-[14px] focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              <kbd className="kbd-cap">Esc</kbd>
            </div>

            {/* Results */}
            <div ref={listRef} className="max-h-[360px] overflow-y-auto scroller p-2">
              {grouped.length === 0 ? (
                <div className="py-10 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Ничего не найдено по запросу «{query}»
                </div>
              ) : (
                grouped.map((g) => (
                  <div key={g.title} className="mb-1.5 last:mb-0">
                    <div
                      className="px-2.5 py-1.5 text-[11px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {g.title}
                    </div>
                    {g.items.map((item) => {
                      const Icon = item.icon;
                      const isSel = item.flatIdx === selectedIdx;
                      return (
                        <button
                          key={item.id}
                          data-idx={item.flatIdx}
                          type="button"
                          onMouseEnter={() => setSelectedIdx(item.flatIdx)}
                          onClick={() => {
                            item.run();
                            onClose();
                          }}
                          className="w-full px-2.5 py-2 rounded-[9px] flex items-center gap-3 text-left transition-colors"
                          style={{
                            background: isSel ? 'var(--accent-soft)' : 'transparent',
                          }}
                        >
                          <span className="shrink-0 flex items-center" style={{ color: isSel ? 'var(--accent-text)' : 'var(--text-muted)' }}>
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[13px] font-medium truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.label}
                            </div>
                            {item.hint && (
                              <div
                                className="text-[11px] truncate"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {item.hint}
                              </div>
                            )}
                          </div>
                          {item.activeBadge && (
                            <span className="status-badge done shrink-0">{item.activeBadge}</span>
                          )}
                          {isSel && (
                            <span className="shrink-0 opacity-60 flex items-center" style={{ color: 'var(--text-secondary)' }}>
                              <CornerDownLeft className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer hint */}
            <div
              className="px-4 py-2 flex items-center justify-between text-[11px]"
              style={{
                borderTop: '1px solid var(--border-hairline)',
                background: 'var(--bg-inset)',
                color: 'var(--text-muted)',
              }}
            >
              <span>↑↓ навигация · Enter выполнить</span>
              <span>Ctrl+1–5 разделы</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
