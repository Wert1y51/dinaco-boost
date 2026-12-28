import React from 'react';
import { motion } from 'framer-motion';

interface Props {
  score: number;
  potential: number;
  size?: number;
}

export const ScoreGauge: React.FC<Props> = ({ score, potential, size = 212 }) => {
  const stroke = 12;
  const r = (size - stroke * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;
  const arcFraction = 0.75; // 270 degree gauge
  const arcLen = circ * arcFraction;
  const currentDash = arcLen * (Math.max(0, Math.min(100, score)) / 100);
  const potentialDash = arcLen * (Math.max(0, Math.min(100, potential)) / 100);

  const tone =
    score >= 82 ? '#10E588' : score >= 58 ? '#00D4FF' : '#FFB020';

  const statusText =
    score >= 85
      ? 'Максимум'
      : score >= 68
        ? 'Хорошо'
        : score >= 45
          ? 'Есть резерв'
          : 'Нужен буст';

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        <defs>
          <linearGradient id="dinaco-gauge-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#007CF0" />
            <stop offset="55%" stopColor="#00D4FF" />
            <stop offset="100%" stopColor="#10E588" />
          </linearGradient>
          <filter id="gauge-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Tick ring */}
        <circle
          cx={cx}
          cy={cy}
          r={r + 10}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
          strokeDasharray="2 7"
          transform={`rotate(135 ${cx} ${cy})`}
        />

        {/* Track */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arcLen} ${circ}`}
          transform={`rotate(135 ${cx} ${cy})`}
        />

        {/* Potential shadow arc */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="#10E588"
          strokeOpacity="0.24"
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ strokeDasharray: `0 ${circ}` }}
          animate={{ strokeDasharray: `${potentialDash} ${circ}` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          transform={`rotate(135 ${cx} ${cy})`}
        />

        {/* Active score arc */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="url(#dinaco-gauge-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          filter="url(#gauge-glow)"
          initial={{ strokeDasharray: `0 ${circ}` }}
          animate={{ strokeDasharray: `${currentDash} ${circ}` }}
          transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
          transform={`rotate(135 ${cx} ${cy})`}
        />
      </svg>

      {/* Center Readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none pt-1">
        <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/40">
          Dinaco Index
        </span>
        <span className="font-display font-extrabold text-[54px] leading-none tracking-tight text-white tabular mt-1">
          {score}
        </span>
        <span
          className="text-[11px] font-semibold mt-1.5 px-2.5 py-0.5 rounded-full border"
          style={{
            color: tone,
            borderColor: `${tone}44`,
            backgroundColor: `${tone}16`,
          }}
        >
          {statusText}
        </span>
        {potential > score && (
          <span className="text-[10.5px] font-mono text-white/45 mt-2 tabular">
            Потенциал: <span className="text-[#10E588] font-semibold">{potential}</span>/100
          </span>
        )}
      </div>
    </div>
  );
};
