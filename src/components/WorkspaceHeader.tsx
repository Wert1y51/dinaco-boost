import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Palette, ShieldAlert, Check, Search, Radio } from 'lucide-react';
import { THEME_CATALOG, type DinacoTheme } from './SilkWavesCanvas';
import type { NavSection } from '../types';

interface Props {
  active: NavSection;
  isAdmin: boolean;
  onRelaunchAdmin: () => void;
  theme: DinacoTheme;
  onThemeChange: (t: DinacoTheme) => void;
  gameFocus: boolean;
  gameFocusBusy: boolean;
  onToggleGameFocus: () => void;
  onOpenPalette: () => void;
}

const TITLES: Record<NavSection, string> = {
  dashboard: 'Обзор',
  boosts: 'Оптимизации',
  games: 'Мои игры',
  system: 'Система',
  bios: 'Оптимизация BIOS',
  settings: 'Настройки',
};

export const WorkspaceHeader: React.FC<Props> = ({
  active,
  isAdmin,
  onRelaunchAdmin,
  theme,
  onThemeChange,
  gameFocus,
  gameFocusBusy,
  onToggleGameFocus,
  onOpenPalette,
}) => {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const currentMeta = THEME_CATALOG.find((t) => t.id === theme) || THEME_CATALOG[0];

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <header className="titlebar app-drag">
      <h1 className="view-heading truncate">{TITLES[active]}</h1>

      <div className="app-no-drag flex items-center gap-2">
        {/* Quick Command Palette Trigger */}
        <button
          type="button"
          className="titlebar-pill"
          onClick={onOpenPalette}
          title="Быстрый поиск команд, игр и параметров (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 opacity-65" />
          <span className="hidden md:inline">Поиск</span>
          <kbd className="kbd-cap">Ctrl K</kbd>
        </button>

        {/* Live Session Game Focus Mode Toggle */}
        <button
          type="button"
          className="titlebar-pill"
          disabled={gameFocusBusy}
          onClick={onToggleGameFocus}
          style={
            gameFocus
              ? {
                  background: 'var(--status-ok-bg)',
                  borderColor: 'var(--status-ok-border)',
                  color: 'var(--status-ok)',
                }
              : undefined
          }
          title="Очистить ОЗУ, сбросить DNS и включить профиль высокой производительности"
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{gameFocusBusy ? 'Применение…' : gameFocus ? 'Игровой режим: вкл' : 'Игровой режим'}</span>
        </button>

        {!isAdmin && (
          <button
            type="button"
            className="titlebar-pill"
            onClick={onRelaunchAdmin}
            style={{
              background: 'var(--status-warn-bg)',
              borderColor: 'var(--status-warn-border)',
              color: 'var(--status-warn)',
            }}
            title="Перезапустить от имени администратора для применения всех твиков"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Admin</span>
          </button>
        )}

        <div className="relative" ref={popRef}>
          <button type="button" className="titlebar-pill" onClick={() => setOpen((v) => !v)}>
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ background: currentMeta.swatch, border: '1px solid rgba(255,255,255,0.28)' }}
            />
            <span className="hidden sm:inline">{currentMeta.name}</span>
            <Palette className="w-3.5 h-3.5 opacity-60" />
          </button>

          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.95 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                style={{ transformOrigin: 'top right' }}
                className="absolute right-0 mt-2 w-[252px] dinaco-modal-dialog p-2 z-50"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Тема оформления
                </div>
                <div className="space-y-0.5">
                  {THEME_CATALOG.map((t) => {
                    const isAct = t.id === theme;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onThemeChange(t.id);
                          setOpen(false);
                        }}
                        className="w-full px-2.5 py-2 rounded-[9px] flex items-center gap-2.5 text-left transition-colors"
                        style={{
                          background: isAct ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <span
                          className="w-7 h-7 rounded-[7px] shrink-0"
                          style={{ background: t.swatch, border: '1px solid var(--border-hairline)' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {t.name}
                          </div>
                          <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {t.desc}
                          </div>
                        </div>
                        {isAct && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};
