import React from 'react';
import { Zap, ChevronRight, Check } from 'lucide-react';
import type { ScanResult, TelemetrySnapshot, NavSection } from '../types';

interface Props {
  scan: ScanResult;
  telemetry: TelemetrySnapshot | null;
  onSmartBoost: () => void;
  onApplyIds: (ids: string[]) => void;
  onNavigate: (section: NavSection) => void;
}

export const DashboardView: React.FC<Props> = ({
  scan,
  telemetry,
  onSmartBoost,
  onApplyIds,
  onNavigate,
}) => {
  const { hardware, scores, insights, stats } = scan;
  const pendingInsights = insights.filter((i) => i.pendingCount > 0);
  const doneCount = insights.length - pendingInsights.length;
  const hwSummary = [
    hardware.cpu.shortName,
    `${hardware.gpu.shortName}${hardware.gpu.vramGb ? ` (${hardware.gpu.vramGb} ГБ)` : ''}`,
    `${hardware.ram.totalGb} ГБ${hardware.ram.speedMhz ? ` ${hardware.ram.speedMhz} МГц` : ''}`,
    hardware.display?.width && hardware.display?.refreshHz
      ? `${hardware.display.width}×${hardware.display.height} ${hardware.display.refreshHz} Гц`
      : null,
  ].filter(Boolean).join(' · ');

  return (
    <div className="space-y-5 pb-8">
      {/* 1. Grounded Summary Panel (no eyebrow above heading) */}
      <section className="dinaco-hero flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl min-w-0">
          <h2 className="text-[26px] font-bold tracking-[-0.025em] leading-[1.18]" style={{ color: 'var(--text-primary)' }}>
            {stats.recommendedPending > 0
              ? `Доступно оптимизаций: ${stats.recommendedPending}`
              : 'Система оптимизирована'}
          </h2>
          <p className="text-[12.5px] mt-1.5 tabular truncate" style={{ color: 'var(--text-muted)' }}>
            {hwSummary}
          </p>
          <div className="mt-4 max-w-sm space-y-1.5">
            <div className="flex items-center justify-between text-[12px] tabular">
              <span style={{ color: 'var(--text-secondary)' }}>Состояние системы</span>
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {scores.overall}%
              </span>
            </div>
            <div className="dinaco-progress-track">
              <div className="dinaco-progress-fill" style={{ width: `${scores.overall}%` }} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button type="button" onClick={onSmartBoost} className="btn-mac-primary">
            <Zap className="w-4 h-4" />
            <span>{stats.recommendedPending > 0 ? 'Оптимизировать ПК' : 'Проверить снова'}</span>
          </button>
          <button type="button" onClick={() => onNavigate('boosts')} className="btn-mac-secondary">
            <span>Все параметры</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 2. Unified Hairline Telemetry Strip (replaces 4 generic boxes) */}
      <section className="telemetry-strip" aria-label="Живая телеметрия">
        <button type="button" onClick={() => onNavigate('system')} className="telemetry-cell">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Процессор</div>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-[22px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
              {telemetry?.cpuPercent ?? 0}
            </span>
            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>%</span>
          </div>
        </button>

        <button type="button" onClick={() => onNavigate('system')} className="telemetry-cell">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Память ОЗУ</div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-[22px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
              {telemetry?.ram.percent ?? 0}
            </span>
            <span className="text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>
              % {telemetry ? `· ${telemetry.ram.usedGb} ГБ` : ''}
            </span>
          </div>
        </button>

        <button type="button" onClick={() => onNavigate('system')} className="telemetry-cell">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Видеокарта</div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-[22px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
              {telemetry?.gpu?.temperature !== null && telemetry?.gpu?.temperature !== undefined
                ? `${telemetry.gpu.temperature}°`
                : `${telemetry?.gpu?.utilization ?? 0}%`}
            </span>
            <span className="text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>
              {telemetry?.gpu?.utilization !== null && telemetry?.gpu?.utilization !== undefined
                ? `· ${telemetry.gpu.utilization}%`
                : ''}
            </span>
          </div>
        </button>

        <button type="button" onClick={() => onNavigate('system')} className="telemetry-cell">
          <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Пинг 1.1.1.1</div>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-[22px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
              {telemetry?.ping.cloudflareMs ?? '—'}
            </span>
            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>мс</span>
          </div>
        </button>
      </section>

      {/* 3. Scannable Action List (replaces 2x2 generic cards) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Рекомендации для вашей конфигурации
          </h3>
          {doneCount > 0 && (
            <span className="text-[12px] inline-flex items-center gap-1" style={{ color: 'var(--status-ok)' }}>
              <Check className="w-3.5 h-3.5" /> Выполнено: {doneCount}
            </span>
          )}
        </div>

        {pendingInsights.length === 0 ? (
          <div className="dinaco-card px-5 py-6 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Все рекомендованные параметры для вашего железа уже применены.
          </div>
        ) : (
          <div className="inset-list">
            {pendingInsights.map((ins) => (
              <div key={ins.id} className="inset-row items-start sm:items-center flex-col sm:flex-row">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {ins.badge}
                    </span>
                    <span className="status-badge muted tabular">{ins.impactLabel}</span>
                  </div>
                  <p className="text-[12.5px] leading-relaxed max-w-[68ch]" style={{ color: 'var(--text-secondary)' }}>
                    {ins.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyIds(ins.tweakIds)}
                  className="btn-mac-secondary btn-sm shrink-0"
                >
                  Применить ({ins.pendingCount})
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
