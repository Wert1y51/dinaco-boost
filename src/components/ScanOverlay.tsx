import React from 'react';
import { motion } from 'framer-motion';
import { DinacoLogo } from './DinacoLogo';
import type { ScanProgress } from '../types';

interface Props {
  progress: ScanProgress;
}

export const ScanOverlay: React.FC<Props> = ({ progress }) => (
  <motion.div
    initial={{ opacity: 1 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0, scale: 1.02 }}
    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
    className="boot-veil"
  >
    <div className="boot-veil-inner">
      <div className="boot-veil-logo">
        <DinacoLogo size={52} />
      </div>
      <div className="boot-veil-brand">DINACO BOOST</div>
      <div className="w-full mt-1 space-y-2">
        <div className="dinaco-progress-track">
          <div className="dinaco-progress-fill" style={{ width: `${progress.percent}%` }} />
        </div>
        <div className="flex items-center justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
          <span className="truncate pr-2">{progress.label || 'Анализ системы…'}</span>
          <span className="tabular font-semibold shrink-0" style={{ color: 'var(--accent-text)' }}>
            {progress.percent}%
          </span>
        </div>
      </div>
    </div>
  </motion.div>
);
