import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Play, FolderSearch, Plus, Copy, Check, RotateCcw, Gamepad2, Zap } from 'lucide-react';
import type { GameItem } from '../types';

const GAME_ICON_FILES: Record<string, string> = {
  fortnite: 'fortnite.jpg',
  minecraft: 'minecraft.jpg',
  roblox: 'roblox.jpg',
  cs2: 'cs2.jpg',
  valorant: 'valorant.png',
  apex: 'apex.jpg',
  gtav: 'gtav.jpg',
  cyberpunk: 'cyberpunk.jpg',
  dota2: 'dota2.jpg',
  rust: 'rust.jpg',
  warzone: 'warzone.jpg',
  pubg: 'pubg.jpg',
  overwatch2: 'overwatch2.jpg',
  r6s: 'r6s.png',
  eldenring: 'eldenring.jpg',
  lol: 'lol.jpg',
};

function resolveGameIcon(game: GameItem): string | null {
  if (game.iconKey && GAME_ICON_FILES[game.iconKey]) {
    return `./game-icons/${GAME_ICON_FILES[game.iconKey]}`;
  }
  const baseId = game.id.split('_')[0];
  if (GAME_ICON_FILES[baseId]) {
    return `./game-icons/${GAME_ICON_FILES[baseId]}`;
  }
  return game.iconDataUrl || null;
}

const GameIcon: React.FC<{ game: GameItem; size?: 'sm' | 'lg' }> = ({ game, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);
  const src = resolveGameIcon(game);
  const isValorant = game.iconKey === 'valorant' || game.id.startsWith('valorant');
  const dims = size === 'lg' ? 'w-12 h-12 rounded-[12px]' : 'w-10 h-10 rounded-[10px]';

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${dims} flex items-center justify-center shrink-0`}
        style={{
          background: 'var(--bg-inset)',
          color: 'var(--accent-text)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <Gamepad2 className={size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <div
      className={`${dims} overflow-hidden shrink-0 flex items-center justify-center`}
      style={{
        background: isValorant ? '#12151C' : 'var(--bg-inset)',
        border: '1px solid var(--border-hairline)',
        padding: isValorant ? 6 : 0,
      }}
    >
      <img
        src={src}
        alt={game.name}
        draggable={false}
        onError={() => setFailed(true)}
        className={isValorant ? 'w-full h-full object-contain' : 'w-full h-full object-cover'}
      />
    </div>
  );
};

interface Props {
  games: GameItem[];
  onOptimizeGame: (payload: { exePath: string | null; exeName: string; gpuHighPerf: boolean; disableFso: boolean; highPriorityIfeo: boolean }) => Promise<void>;
  onOptimizeAllGames: () => Promise<void>;
  onRevertGame: (payload: { exePath: string | null; exeName: string }) => Promise<void>;
  onBoostLaunch: (game: GameItem) => Promise<void>;
  onAddCustomGame: () => Promise<void>;
  onApplyRecommendedTweaks: (ids: string[]) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', text: string) => void;
}

export const GamesView: React.FC<Props> = ({
  games,
  onOptimizeGame,
  onOptimizeAllGames,
  onRevertGame,
  onBoostLaunch,
  onAddCustomGame,
  onApplyRecommendedTweaks,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>(games[0]?.id || '');
  const [customExeMap, setCustomExeMap] = useState<Record<string, string>>({});
  const [toggles, setToggles] = useState({ gpuHighPerf: true, disableFso: true, highPriorityIfeo: true });
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyAll, setBusyAll] = useState(false);

  useEffect(() => {
    if (!games.find((g) => g.id === selectedId) && games[0]) {
      setSelectedId(games[0].id);
    }
  }, [games, selectedId]);

  const selected = games.find((g) => g.id === selectedId) || games[0];

  useEffect(() => {
    if (selected) {
      const anyActive =
        selected.optimizations.gpuHighPerf ||
        selected.optimizations.disableFso ||
        selected.optimizations.highPriorityIfeo;
      setToggles(anyActive ? { ...selected.optimizations } : { gpuHighPerf: true, disableFso: true, highPriorityIfeo: true });
    }
  }, [selected?.id, selected?.optimizations.gpuHighPerf, selected?.optimizations.disableFso, selected?.optimizations.highPriorityIfeo]);

  const effectiveExe = selected ? customExeMap[selected.id] || selected.exePath : null;

  const pickExe = async () => {
    if (!selected) return;
    const res = await window.dinaco.pickGameExe();
    if (res.ok && res.exePath) {
      setCustomExeMap((prev) => ({ ...prev, [selected.id]: res.exePath! }));
      onNotify('info', `Выбран файл: ${res.exePath}`);
    }
  };

  const handleCopy = async () => {
    if (!selected?.launchOptions) return;
    try {
      await navigator.clipboard.writeText(selected.launchOptions);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      onNotify('success', 'Параметры запуска скопированы');
    } catch {}
  };

  const handleApply = async () => {
    if (!selected || !effectiveExe) return;
    setBusy(true);
    try {
      await onOptimizeGame({
        exePath: effectiveExe,
        exeName: effectiveExe.split(/[\\/]/).pop() || selected.exeName,
        ...toggles,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRevert = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await onRevertGame({
        exePath: effectiveExe,
        exeName: (effectiveExe || selected.exeName).split(/[\\/]/).pop() || selected.exeName,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Установленные игры ({games.length})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {games.length > 1 && (
            <button
              type="button"
              disabled={busyAll}
              onClick={async () => {
                setBusyAll(true);
                try { await onOptimizeAllGames(); } finally { setBusyAll(false); }
              }}
              className="btn-mac-secondary btn-sm"
            >
              <Zap className="w-3.5 h-3.5" style={{ color: 'var(--accent-text)' }} />
              <span>{busyAll ? 'Оптимизация…' : 'Оптимизировать все'}</span>
            </button>
          )}
          <button type="button" onClick={onAddCustomGame} className="btn-mac-primary btn-sm">
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить игру (.exe)</span>
          </button>
        </div>
      </div>

      {games.length === 0 ? (
        <div className="dinaco-card p-12 text-center space-y-4">
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}
          >
            <Gamepad2 className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>
              Установленные игры не найдены автоматически
            </h3>
            <p className="text-[13px] mt-1 max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              Добавьте исполняемый файл `.exe` любой игры вручную — Dinaco Boost настроит профиль GPU, отключит FSO и повысит приоритет CPU.
            </p>
          </div>
          <button type="button" onClick={onAddCustomGame} className="btn-mac-primary">
            <Plus className="w-4 h-4" />
            <span>Выбрать .exe игры</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Installed Games List */}
          <div className="xl:col-span-4 space-y-2">
            {games.map((g) => {
              const isAct = selected?.id === g.id;
              const optimized = g.optimizations.gpuHighPerf || g.optimizations.disableFso || g.optimizations.highPriorityIfeo;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className="relative w-full text-left dinaco-card dinaco-card-hover p-3.5 flex items-center gap-3 overflow-hidden"
                  style={{
                    borderColor: isAct ? 'var(--border-strong)' : 'var(--border-hairline)',
                  }}
                >
                  {isAct && (
                    <motion.span
                      layoutId="game-active-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
                      className="absolute inset-0 pointer-events-none rounded-[13px]"
                      style={{ background: 'var(--accent-soft)' }}
                    />
                  )}
                  <div className="relative z-10 shrink-0">
                    <GameIcon game={g} size="sm" />
                  </div>
                  <div className="relative z-10 flex-1 min-w-0">
                    <div className="text-[13.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {g.name}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {g.source || g.engine} · {g.genre}
                    </div>
                  </div>
                  {optimized && <span className="relative z-10 status-dot online" title="Оптимизирована" />}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onAddCustomGame}
              className="w-full rounded-2xl p-3.5 flex items-center justify-center gap-2 text-[12.5px] font-semibold transition-colors"
              style={{
                border: '1px dashed var(--border-strong)',
                color: 'var(--text-secondary)',
                background: 'transparent',
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Добавить ещё игру (.exe)</span>
            </button>
          </div>

          {/* Game Inspector */}
          {selected && (
            <motion.section
              key={selected.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="xl:col-span-8 dinaco-card p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4" style={{ borderBottom: '1px solid var(--border-hairline)' }}>
                <div className="flex items-center gap-3.5 min-w-0">
                  <GameIcon game={selected} size="lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="status-badge done">{selected.source || 'Установлена'}</span>
                      <span className="status-badge active">{selected.engine}</span>
                      <span className="text-[11.5px] font-semibold" style={{ color: 'var(--status-ok)' }}>{selected.fpsGainEstimate}</span>
                    </div>
                    <h2 className="text-[22px] font-bold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
                      {selected.name}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onBoostLaunch({ ...selected, exePath: effectiveExe })}
                  className="btn-mac-primary shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Запустить</span>
                </button>
              </div>

              <div className="rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5" style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}>
                <div className="min-w-0">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Путь к игре (.exe)
                  </div>
                  <div className="text-[12px] truncate mt-0.5" style={{ fontFamily: '"JetBrains Mono", Consolas, monospace', color: 'var(--text-secondary)' }} title={effectiveExe || ''}>
                    {effectiveExe || 'Не указан'}
                  </div>
                </div>
                <button type="button" onClick={pickExe} className="btn-mac-secondary btn-sm shrink-0">
                  <FolderSearch className="w-3.5 h-3.5" />
                  <span>Изменить</span>
                </button>
              </div>

              <div className="inset-list" style={{ boxShadow: 'none' }}>
                {[
                  { key: 'gpuHighPerf' as const, title: 'Максимальный профиль GPU', desc: 'DirectX High Performance (GpuPreference=2)' },
                  { key: 'disableFso' as const, title: 'Отключить оптимизации во весь экран (FSO)', desc: 'Эксклюзивный полный экран + HighDPI' },
                  { key: 'highPriorityIfeo' as const, title: 'Высокий приоритет CPU (IFEO)', desc: 'CpuPriorityClass=3 (требует права Admin)' },
                ].map((opt) => (
                  <div key={opt.key} className="inset-row">
                    <div>
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>{opt.title}</div>
                      <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>{opt.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setToggles((p) => ({ ...p, [opt.key]: !p[opt.key] }))}
                      className={`mac-toggle ${toggles[opt.key] ? 'is-on' : ''}`}
                    >
                      <span className="mac-toggle-thumb" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleApply} disabled={busy || !effectiveExe} className="btn-mac-primary btn-sm">
                  <Check className="w-3.5 h-3.5" />
                  <span>{busy ? 'Сохранение…' : 'Сохранить настройки игры'}</span>
                </button>
                <button type="button" onClick={handleRevert} disabled={busy} className="btn-mac-secondary btn-sm">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить</span>
                </button>
                <button
                  type="button"
                  onClick={() => onApplyRecommendedTweaks(selected.recommendedSystemTweaks)}
                  className="btn-mac-ghost btn-sm"
                  style={{ color: 'var(--accent-text)' }}
                >
                  Системные параметры ({selected.recommendedSystemTweaks.length})
                </button>
              </div>

              {selected.launchOptions && (
                <div className="rounded-xl px-4 py-3" style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Параметры запуска</span>
                    <button type="button" onClick={handleCopy} className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--accent-text)' }}>
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Скопировано' : 'Копировать'}</span>
                    </button>
                  </div>
                  <code className="text-[11.5px] break-all" style={{ fontFamily: '"JetBrains Mono", Consolas, monospace', color: 'var(--text-primary)' }}>
                    {selected.launchOptions}
                  </code>
                </div>
              )}

              <div>
                <h3 className="text-[12.5px] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                  Советы по графике под ваше железо
                </h3>
                <div className="inset-list" style={{ boxShadow: 'none' }}>
                  {selected.inGameRecommendations.map((tip) => (
                    <div key={tip.setting} className="inset-row">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>{tip.setting}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{tip.note}</div>
                      </div>
                      <span className="status-badge active shrink-0">{tip.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.section>
          )}
        </div>
      )}
    </div>
  );
};
