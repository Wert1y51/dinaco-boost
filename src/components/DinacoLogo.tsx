import React, { useId } from 'react';

interface Props {
  size?: number;
  className?: string;
}

/** Minimalist geometric Dinaco mark — white squircle with sculpted gray-white letter D */
export const DinacoLogo: React.FC<Props> = ({ size = 32, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const idBg = `dn-bg-${uid}`;
  const idMark = `dn-mark-${uid}`;
  const idBevel = `dn-bevel-${uid}`;
  const idStroke = `dn-stroke-${uid}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient id={idBg} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F1F4F8" />
        </linearGradient>
        <linearGradient id={idMark} x1="18" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D7DEE8" />
          <stop offset="0.48" stopColor="#AAB3C0" />
          <stop offset="1" stopColor="#7C8696" />
        </linearGradient>
        <linearGradient id={idBevel} x1="18" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#E6EBF2" stopOpacity="0.4" />
          <stop offset="1" stopColor="#647080" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id={idStroke} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="rgba(15,23,42,0.06)" />
          <stop offset="1" stopColor="rgba(15,23,42,0.14)" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="17" fill={`url(#${idBg})`} stroke={`url(#${idStroke})`} strokeWidth="1.25" />
      {/* Clean sculpted geometric letter D */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M21 17.5C21 16.67 21.67 16 22.5 16H31.8C41.4 16 47.5 22.3 47.5 32C47.5 41.7 41.4 48 31.8 48H22.5C21.67 48 21 47.33 21 46.5V17.5ZM29.4 24.4V39.6H31.6C36.6 39.6 39.1 36.7 39.1 32C39.1 27.3 36.6 24.4 31.6 24.4H29.4Z"
        fill={`url(#${idMark})`}
        stroke={`url(#${idBevel})`}
        strokeWidth="0.7"
      />
    </svg>
  );
};
