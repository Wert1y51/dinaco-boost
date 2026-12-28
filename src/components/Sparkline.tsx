import React from 'react';

interface Props {
  data: number[];
  color?: string;
  height?: number;
  max?: number;
}

export const Sparkline: React.FC<Props> = ({
  data,
  color = '#38bdf8',
  height = 42,
  max,
}) => {
  const width = 220;
  const pts = data.length > 1 ? data : [0, ...data];
  const peak = max ?? Math.max(10, ...pts) * 1.15;
  const stepX = width / Math.max(1, pts.length - 1);

  const coords = pts.map((v, i) => {
    const x = i * stepX;
    const clamped = Math.max(0, Math.min(peak, v));
    const y = height - 4 - (clamped / peak) * (height - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${coords.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
  const gradId = `sp-${color.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" style={{ height }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
