import React, { useState } from 'react';
import { ShieldCheck, RotateCcw, Download, Upload, Undo2, AlertTriangle, Check, RefreshCw, ExternalLink } from 'lucide-react';
import { THEME_CATALOG, type DinacoTheme } from '../components/SilkWavesCanvas';
import type { HistoryEntry, TweakItem, UpdateInfo } from '../types';

interface Props {
  isAdmin: boolean;
  history: HistoryEntry[];
  tweaks: TweakItem[];
  theme: DinacoTheme;
  onThemeChange: (t: DinacoTheme) => void;
  smoothScroll: boolean;
  onToggleSmoothScroll: () => void;
  perfMode: boolean;
  onTogglePerfMode: () => void;
  updateInfo: UpdateInfo | null;
  appVersion: string;
  onCheckUpdates: () => Promise<void>;
  onInstallUpdate: (url: string) => Promise<void>;
  onCreateRestorePoint: () => Promise<void>;
  onRevertAll: () => void;
  onRevertOne: (id: string) => void;
  onExportProfile: () => Promise<void>;
  onImportProfile: () => Promise<void>;
  onRelaunchAdmin: () => void;
}

export const SettingsView: React.FC<Props> = ({
  isAdmin,
  history,
  tweaks,
  theme,
  onThemeChange,
  smoothScroll,
  onToggleSmoothScroll,
  perfMode,
  onTogglePerfMode,
  updateInfo,
  appVersion,
  onCheckUpdates,
  onInstallUpdate,
  onCreateRestorePoint,
  onRevertAll,
  onRevertOne,
  onExportProfile,
  onImportProfile,
  onRelaunchAdmin,
}) => {
  const [creatingRp, setCreatingRp] = useState(false);
  const [checkingUpd, setCheckingUpd] = useState(false);
  const [installingUpd, setInstallingUpd] = useState(false);
  const appliedIds = new Set(tweaks.filter((t) => t.applied).map((t) => t.id));

  return (
    <div className="space-y-7 pb-8">
      {/* 4 Themes Gallery */}
      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold px-1" style={{ color: 'var(--text-primary)' }}>
          Тема оформления
        </h2>
        <div className="grid grid-cols-2 gap-3.5">
          {THEME_CATALOG.map((t) => {
            const act = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onThemeChange(t.id)}
                className="dinaco-card dinaco-card-hover p-3 text-left flex flex-col gap-3"
                style={{
                  borderColor: act ? 'var(--accent)' : 'var(--border-hairline)',
                  boxShadow: act ? '0 0 0 2px var(--accent-soft)' : undefined,
                }}
              >
                <div
                  className="w-full h-20 rounded-xl relative overflow-hidden"
                  style={{ background: t.swatch, border: '1px solid var(--border-hairline)' }}
                >
                  {act && (
                    <span
                      className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
                      style={{ background: '#ffffff', color: '#090c18' }}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="px-1">
                  <div className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t.name}
                  </div>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {t.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="inset-list mt-3">
          <div className="inset-row">
            <div>
              <div className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Плавный скролл</div>
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Мягкая инерционная прокрутка страниц</div>
            </div>
            <button type="button" onClick={onToggleSmoothScroll} className={`mac-toggle ${smoothScroll ? 'is-on' : ''}`}>
              <span className="mac-toggle-thumb" />
            </button>
          </div>
          <div className="inset-row">
            <div>
              <div className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Упростить анимации</div>
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Остановить движение фоновых волн для экономии GPU</div>
            </div>
            <button type="button" onClick={onTogglePerfMode} className={`mac-toggle ${perfMode ? 'is-on' : ''}`}>
              <span className="mac-toggle-thumb" />
            </button>
          </div>
        </div>
      </section>

      {/* Auto-Updates */}
      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold px-1" style={{ color: 'var(--text-primary)' }}>
          Обновления
        </h2>
        <div className="dinaco-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Dinaco Boost v{appVersion}
              </span>
              {updateInfo?.hasUpdate ? (
                <span className="status-badge warn">Доступна v{updateInfo.latestVersion}</span>
              ) : updateInfo?.ok ? (
                <span className="status-badge done">Актуальная версия</span>
              ) : null}
            </div>
            <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {updateInfo?.error
                ? updateInfo.error
                : updateInfo?.hasUpdate
                  ? 'Найдено новое обновление на GitHub Releases.'
                  : 'Автопроверка обновлений через github.com/Wert1y51/dinaco-boost'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {updateInfo?.hasUpdate && updateInfo.downloadUrl && (
              <button
                type="button"
                disabled={installingUpd}
                onClick={async () => {
                  setInstallingUpd(true);
                  try { await onInstallUpdate(updateInfo.downloadUrl!); } finally { setInstallingUpd(false); }
                }}
                className="btn-mac-primary btn-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{installingUpd ? 'Загрузка…' : 'Обновить'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={checkingUpd}
              onClick={async () => {
                setCheckingUpd(true);
                try { await onCheckUpdates(); } finally { setCheckingUpd(false); }
              }}
              className="btn-mac-secondary btn-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpd ? 'animate-spin' : ''}`} />
              <span>{checkingUpd ? 'Проверка…' : 'Проверить'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.dinaco?.openExternal(updateInfo?.releaseUrl || 'https://github.com/Wert1y51/dinaco-boost')}
              className="btn-mac-ghost btn-sm"
              title="Открыть на GitHub"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Safety */}
      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold px-1" style={{ color: 'var(--text-primary)' }}>
          Восстановление
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div className="dinaco-card p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'var(--status-ok-bg)', color: 'var(--status-ok)' }}>
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Точка восстановления Windows</div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Резервный снимок перед твиками</div>
              </div>
            </div>
            {isAdmin ? (
              <button
                type="button"
                disabled={creatingRp}
                onClick={async () => {
                  setCreatingRp(true);
                  try { await onCreateRestorePoint(); } finally { setCreatingRp(false); }
                }}
                className="btn-mac-primary btn-sm"
              >
                {creatingRp ? 'Создание…' : 'Создать снимок'}
              </button>
            ) : (
              <button type="button" onClick={onRelaunchAdmin} className="btn-mac-secondary btn-sm" style={{ color: 'var(--status-warn)' }}>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Запустить как Admin</span>
              </button>
            )}
          </div>

          <div className="dinaco-card p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'var(--status-err-bg)', color: 'var(--status-err)' }}>
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Откат изменений</div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Активно параметров: {tweaks.filter((t) => t.applied).length}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onRevertAll} className="btn-mac-secondary btn-sm" style={{ color: 'var(--status-err)' }}>Откатить всё</button>
              <button type="button" onClick={onExportProfile} className="btn-mac-ghost btn-sm"><Download className="w-3.5 h-3.5" /><span>Экспорт</span></button>
              <button type="button" onClick={onImportProfile} className="btn-mac-ghost btn-sm"><Upload className="w-3.5 h-3.5" /><span>Импорт</span></button>
            </div>
          </div>
        </div>
      </section>

      {/* History */}
      {history.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[14px] font-semibold px-1" style={{ color: 'var(--text-primary)' }}>
            История изменений
          </h2>
          <div className="inset-list max-h-[280px] overflow-y-auto scroller">
            {history.map((h) => (
              <div key={h.id} className="inset-row">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>{h.title}</div>
                  <div className="text-[11px] tabular" style={{ color: 'var(--text-muted)' }}>
                    {new Date(h.timestamp).toLocaleString('ru-RU')}
                  </div>
                </div>
                {h.action === 'apply' && h.tweakId && appliedIds.has(h.tweakId) && (
                  <button type="button" onClick={() => onRevertOne(h.tweakId!)} className="btn-mac-ghost btn-sm shrink-0">
                    <Undo2 className="w-3 h-3" /> Откатить
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
