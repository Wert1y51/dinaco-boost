import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, Loader2, ShieldAlert, RotateCcw } from 'lucide-react';
import type { TweakProgressEvent, ExecutionSummary } from '../types';

interface Props {
  open: boolean;
  mode: 'apply' | 'revert';
  events: TweakProgressEvent[];
  summary: ExecutionSummary | null;
  total: number;
  onClose: () => void;
  onRelaunchAdmin: () => void;
}

export const ExecutionModal: React.FC<Props> = ({
  open,
  mode,
  events,
  summary,
  total,
  onClose,
  onRelaunchAdmin,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events.length]);

  const latestMap = new Map<string, TweakProgressEvent>();
  for (const e of events) latestMap.set(e.tweakId, e);
  const rows = Array.from(latestMap.values());
  const finished = rows.filter((r) => r.status !== 'running').length;
  const pct = total > 0 ? Math.round((finished / total) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ background: 'rgba(4, 7, 13, 0.56)', backdropFilter: 'blur(12px)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="w-full max-w-xl dinaco-modal-dialog overflow-hidden"
          >
        <div className="px-5 py-4 flex items-center justify-between gap-3" style={{ borderBottom: '1px solid var(--border-hairline)' }}>
          <div>
            <h3 className="text-[15px] font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              {summary ? (
                <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--status-ok)' }} />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
              )}
              <span>
                {summary
                  ? mode === 'apply' ? 'Оптимизация завершена' : 'Откат завершён'
                  : mode === 'apply' ? 'Применение оптимизаций…' : 'Выполнение отката…'}
              </span>
            </h3>
            <p className="text-[11.5px] mt-0.5 tabular" style={{ color: 'var(--text-muted)' }}>
              {finished} из {total} ({pct}%)
            </p>
          </div>
          {summary && <button onClick={onClose} className="btn-mac-primary btn-sm">Готово</button>}
        </div>

        <div className="dinaco-progress-track" style={{ borderRadius: 0, height: 3 }}>
          <div className="dinaco-progress-fill" style={{ width: `${summary ? 100 : pct}%` }} />
        </div>

        <div ref={scrollRef} className="max-h-[300px] overflow-y-auto scroller px-5 py-3 space-y-1.5">
          {rows.map((row) => (
            <div
              key={row.tweakId}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl"
              style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {row.status === 'running' && <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />}
                {row.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--status-ok)' }} />}
                {row.status === 'skipped_admin' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--status-warn)' }} />}
                {row.status === 'error' && <XCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--status-err)' }} />}
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>{row.title}</div>
                  {row.message && row.status !== 'running' && (
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{row.message}</div>
                  )}
                </div>
              </div>
              <span className="text-[11px] tabular shrink-0" style={{ color: 'var(--text-muted)' }}>
                {row.durationMs ? `${row.durationMs} мс` : ''}
              </span>
            </div>
          ))}
        </div>

        {summary && (
          <div className="px-5 py-4 space-y-3" style={{ borderTop: '1px solid var(--border-hairline)', background: 'var(--bg-inset)' }}>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl py-2" style={{ background: 'var(--status-ok-bg)', border: '1px solid var(--status-ok-border)' }}>
                <div className="text-[18px] font-bold tabular" style={{ color: 'var(--status-ok)' }}>{summary.appliedCount}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{mode === 'apply' ? 'Применено' : 'Откачено'}</div>
              </div>
              <div className="rounded-xl py-2" style={{ background: 'var(--status-warn-bg)', border: '1px solid var(--status-warn-border)' }}>
                <div className="text-[18px] font-bold tabular" style={{ color: 'var(--status-warn)' }}>{summary.skippedAdminCount}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Нужен Admin</div>
              </div>
              <div className="rounded-xl py-2" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-hairline)' }}>
                <div className="text-[18px] font-bold tabular" style={{ color: 'var(--text-primary)' }}>{summary.errorCount}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Ошибок</div>
              </div>
            </div>

            {summary.skippedAdminCount > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5" style={{ background: 'var(--status-warn-bg)', border: '1px solid var(--status-warn-border)' }}>
                <span className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--status-warn)' }}>
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Часть твиков требует прав администратора.
                </span>
                <button onClick={onRelaunchAdmin} className="btn-mac-primary btn-sm shrink-0">Перезапустить</button>
              </div>
            )}

            {summary.rebootRecommended && (
              <div className="flex items-center gap-2 text-[12px] rounded-xl px-3.5 py-2" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)', border: '1px solid var(--border-strong)' }}>
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Рекомендуется перезагрузить ПК позже для полного эффекта.</span>
              </div>
            )}
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
