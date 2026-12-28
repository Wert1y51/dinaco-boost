import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Crosshair,
  Flame,
  ShieldCheck,
  Zap,
  Cpu,
  Monitor,
  MemoryStick,
  HardDrive,
  Wifi,
  Shield,
  MousePointerClick,
  Info,
} from 'lucide-react';
import type { TweakItem, BoostPreset } from '../types';

interface Props {
  presets: BoostPreset[];
  tweaks: TweakItem[];
  isAdmin: boolean;
  onApplyIds: (ids: string[]) => void;
  onRevertIds: (ids: string[]) => void;
  onApplyPreset: (preset: BoostPreset) => void;
}

const CAT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  cpu: Cpu,
  gpu: Monitor,
  ram: MemoryStick,
  storage: HardDrive,
  network: Wifi,
  privacy: Shield,
  input: MousePointerClick,
};

const PRESET_ICONS = {
  esports: Crosshair,
  max_fps: Flame,
  debloat: ShieldCheck,
  ultimate: Zap,
};

const CLEAN_CATS = [
  { id: 'all', label: 'Все' },
  { id: 'recommended', label: 'Рекомендуем' },
  { id: 'gpu', label: 'GPU и FPS' },
  { id: 'cpu', label: 'Процессор' },
  { id: 'network', label: 'Сеть и пинг' },
  { id: 'ram', label: 'Память' },
  { id: 'storage', label: 'Диск' },
  { id: 'privacy', label: 'Система' },
  { id: 'input', label: 'Отклик' },
];

export const BoostsView: React.FC<Props> = ({
  presets,
  tweaks,
  isAdmin,
  onApplyIds,
  onRevertIds,
  onApplyPreset,
}) => {
  const [activeCat, setActiveCat] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [openInfo, setOpenInfo] = useState<string | null>(null);

  const tweakMap = useMemo(() => new Map(tweaks.map((t) => [t.id, t])), [tweaks]);
  const appliedTotal = useMemo(() => tweaks.filter((t) => t.applied).length, [tweaks]);
  const pendingRecIds = useMemo(() => tweaks.filter((t) => t.recommended && !t.applied).map((t) => t.id), [tweaks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tweaks.filter((t) => {
      if (activeCat === 'recommended' && !t.recommended) return false;
      if (activeCat !== 'all' && activeCat !== 'recommended' && t.category !== activeCat) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.technicalDetail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tweaks, activeCat, query]);

  return (
    <div className="space-y-6 pb-8">
      {/* 4 Presets */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {presets.map((preset) => {
          const Icon = PRESET_ICONS[preset.id as keyof typeof PRESET_ICONS] || Zap;
          const total = preset.tweakIds.length;
          const activeCnt = preset.tweakIds.filter((id) => tweakMap.get(id)?.applied).length;
          const pending = total - activeCnt;
          const pct = total > 0 ? Math.round((activeCnt / total) * 100) : 0;

          return (
            <div
              key={preset.id}
              className="dinaco-card dinaco-card-hover p-4 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11.5px] font-medium tabular" style={{ color: 'var(--text-muted)' }}>
                    {pct}%
                  </span>
                </div>
                <div>
                  <div className="text-[15px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    {preset.title}
                  </div>
                  <p className="text-[12px] leading-snug mt-1" style={{ color: 'var(--text-muted)' }}>
                    {preset.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onApplyPreset(preset)}
                disabled={pending === 0}
                className={pending === 0 ? 'btn-mac-ghost btn-sm w-full' : 'btn-mac-primary btn-sm w-full'}
              >
                {pending === 0 ? 'Активен' : `Применить (${pending})`}
              </button>
            </div>
          );
        })}
      </section>

      {/* Clean Filter Bar */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[12.5px] tabular whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
              Активно <strong style={{ color: 'var(--text-primary)' }}>{appliedTotal}</strong> из {tweaks.length}
            </span>
            {pendingRecIds.length > 0 && (
              <button
                type="button"
                onClick={() => onApplyIds(pendingRecIds)}
                className="btn-mac-primary btn-sm shrink-0"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Применить рекомендуемые ({pendingRecIds.length})</span>
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск…"
              className="w-full h-9 pl-9 pr-3 rounded-[10px] text-[12.5px] focus:outline-none"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scroller">
          {CLEAN_CATS.map((tab) => {
            const act = activeCat === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCat(tab.id)}
                className="relative px-3 py-1.5 rounded-[10px] text-[12.5px] font-medium shrink-0 transition-colors"
                style={{
                  color: act ? 'var(--accent-text)' : 'var(--text-muted)',
                }}
              >
                {act && (
                  <motion.span
                    layoutId="boost-cat-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
                    className="absolute inset-0 rounded-[10px] pointer-events-none"
                    style={{
                      background: 'var(--accent-soft)',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Clean 2-Column Hone-Style Cards (Zero Clutter) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {filtered.map((t) => {
          const CatIcon = CAT_ICONS[t.category] || Zap;
          const isInfoOpen = openInfo === t.id;
          const showAdmin = t.requiresAdmin && !isAdmin && !t.applied;

          return (
            <article
              key={t.id}
              className="dinaco-card p-5 flex flex-col gap-3"
              style={{
                borderColor: t.applied
                  ? 'color-mix(in srgb, var(--accent) 32%, var(--border-hairline))'
                  : 'var(--border-hairline)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      background: t.applied ? 'var(--accent-soft)' : 'var(--bg-inset)',
                      color: t.applied ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    <CatIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {t.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      {showAdmin ? (
                        <span className="text-[11px] font-medium" style={{ color: 'var(--status-warn)' }}>
                          Нужны права Admin
                        </span>
                      ) : t.recommended ? (
                        <span className="text-[11px] font-medium" style={{ color: 'var(--accent-text)' }}>
                          Рекомендуем
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setOpenInfo(isInfoOpen ? null : t.id)}
                        className="inline-flex items-center gap-1 text-[11px] opacity-60 hover:opacity-100 transition-opacity"
                        style={{ color: 'var(--text-muted)' }}
                        title="Технические детали"
                      >
                        <Info className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (t.applied ? onRevertIds([t.id]) : onApplyIds([t.id]))}
                  className={`mac-toggle mt-0.5 ${t.applied ? 'is-on' : ''}`}
                  title={t.applied ? 'Отключить' : 'Включить'}
                >
                  <span className="mac-toggle-thumb" />
                </button>
              </div>

              <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {t.description}
              </p>

              <AnimatePresence>
                {isInfoOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div
                      className="px-3 py-2 rounded-xl text-[11px] break-all"
                      style={{
                        fontFamily: '"JetBrains Mono", Consolas, monospace',
                        background: 'var(--bg-inset)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      {t.technicalDetail}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </article>
          );
        })}
      </section>

      {filtered.length === 0 && (
        <div className="dinaco-card p-10 text-center text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
          Ничего не найдено.
        </div>
      )}
    </div>
  );
};
