import React, { useEffect, useRef, useState } from 'react';
import { Mouse, RotateCcw } from 'lucide-react';

export const MouseLabCard: React.FC = () => {
  const [liveHz, setLiveHz] = useState(0);
  const [peakHz, setPeakHz] = useState(0);
  const [avgMs, setAvgMs] = useState(0);
  const [clicks, setClicks] = useState(0);
  const [doubleClicks, setDoubleClicks] = useState(0);
  const [lastClickMs, setLastClickMs] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samplesRef = useRef<number[]>([]);
  const lastMoveTsRef = useRef<number>(0);
  const hzHistoryRef = useRef<number[]>(new Array(80).fill(0));
  const lastClickTsRef = useRef<number>(0);
  const idleTimerRef = useRef<number>(0);

  const drawGraph = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const data = hzHistoryRef.current;
    const peak = Math.max(1000, ...data);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#38bdf8';
    const lineColor = getComputedStyle(document.documentElement).getPropertyValue('--border-hairline').trim() || 'rgba(255,255,255,0.1)';

    // Subtle horizontal reference grid
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = dpr;
    for (const frac of [0.25, 0.5, 0.75]) {
      const y = h * frac;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Smooth waveform line
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = (i / (data.length - 1)) * w;
      const norm = Math.min(1, data[i] / (peak * 1.1));
      const y = h - norm * (h - 10 * dpr) - 4 * dpr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2 * dpr;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  useEffect(() => {
    drawGraph();
    const onResize = () => drawGraph();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const native = e.nativeEvent as PointerEvent;
    const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];
    let lastTs = lastMoveTsRef.current;

    for (const ev of events) {
      const ts = ev.timeStamp;
      if (lastTs > 0) {
        const dt = ts - lastTs;
        if (dt >= 0.08 && dt < 100) {
          samplesRef.current.push(dt);
          if (samplesRef.current.length > 48) samplesRef.current.shift();
        }
      }
      lastTs = ts;
    }
    lastMoveTsRef.current = lastTs;

    if (samplesRef.current.length >= 4) {
      const avg = samplesRef.current.reduce((a, b) => a + b, 0) / samplesRef.current.length;
      const hz = Math.min(8000, Math.round(1000 / Math.max(0.125, avg)));
      setLiveHz(hz);
      setAvgMs(+avg.toFixed(2));
      setPeakHz((p) => Math.max(p, hz));
      hzHistoryRef.current.push(hz);
      if (hzHistoryRef.current.length > 80) hzHistoryRef.current.shift();
      drawGraph();
    }

    setIsActive(true);
    window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setIsActive(false);
      lastMoveTsRef.current = 0;
    }, 350);
  };

  const handleReset = () => {
    samplesRef.current = [];
    lastMoveTsRef.current = 0;
    lastClickTsRef.current = 0;
    hzHistoryRef.current = new Array(80).fill(0);
    setLiveHz(0);
    setPeakHz(0);
    setAvgMs(0);
    setClicks(0);
    setDoubleClicks(0);
    setLastClickMs(null);
    drawGraph();
  };

  const handleSwitchClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const now = e.timeStamp;
    setClicks((c) => c + 1);
    if (lastClickTsRef.current > 0) {
      const diff = Math.round(now - lastClickTsRef.current);
      if (diff >= 0 && diff < 2000) {
        setLastClickMs(diff);
        if (diff > 0 && diff < 45) {
          setDoubleClicks((d) => d + 1);
        }
      }
    }
    lastClickTsRef.current = now;
  };

  return (
    <section className="dinaco-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Mouse className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Тест мыши и частоты опроса
            </h3>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Быстро поводите курсором по области ниже, чтобы измерить реальные Гц
            </p>
          </div>
        </div>
        <button type="button" onClick={handleReset} className="btn-mac-ghost btn-sm shrink-0">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Сброс</span>
        </button>
      </div>

      {/* Interactive Polling Pad */}
      <div
        onPointerMove={handlePointerMove}
        className="rounded-[12px] overflow-hidden relative cursor-crosshair select-none"
        style={{
          height: 152,
          background: 'var(--bg-inset)',
          border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border-hairline)'}`,
          transition: 'border-color 0.16s ease',
        }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
        <div className="absolute top-3 left-4 flex items-baseline gap-4 pointer-events-none">
          <div>
            <span className="text-[26px] font-bold tabular leading-none" style={{ color: 'var(--text-primary)' }}>
              {liveHz}
            </span>
            <span className="text-[12px] ml-1 font-medium" style={{ color: 'var(--text-muted)' }}>Гц</span>
          </div>
          <div className="text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>
            Пик: <strong style={{ color: 'var(--accent-text)' }}>{peakHz} Гц</strong>
          </div>
          <div className="text-[12px] tabular" style={{ color: 'var(--text-muted)' }}>
            Интервал: <strong style={{ color: 'var(--text-secondary)' }}>{avgMs ? `${avgMs} мс` : '—'}</strong>
          </div>
        </div>
        {liveHz === 0 && (
          <div
            className="absolute inset-0 flex items-center justify-center text-[12.5px] pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          >
            Вращайте курсор кругами внутри области (поддержка 125–8000 Гц)
          </div>
        )}
      </div>

      {/* Switch Double-Click Test */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1"
        style={{ borderTop: '1px solid var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-4 text-[12px] tabular" style={{ color: 'var(--text-secondary)' }}>
          <span>Клики: <strong style={{ color: 'var(--text-primary)' }}>{clicks}</strong></span>
          <span>Интервал: <strong style={{ color: 'var(--text-primary)' }}>{lastClickMs !== null ? `${lastClickMs} мс` : '—'}</strong></span>
          <span>
            Дабл-клик (&lt;45 мс):{' '}
            <strong style={{ color: doubleClicks > 0 ? 'var(--status-err)' : 'var(--status-ok)' }}>
              {doubleClicks}
            </strong>
          </span>
        </div>
        <button
          type="button"
          onMouseDown={handleSwitchClick}
          className="btn-mac-secondary btn-sm shrink-0"
        >
          Проверка клика (ЛКМ)
        </button>
      </div>
    </section>
  );
};
