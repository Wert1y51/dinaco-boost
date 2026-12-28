import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, ShieldCheck, ShieldAlert } from 'lucide-react';

interface Props {
  isAdmin: boolean;
  onRelaunchAdmin: () => void;
  hardwareTag?: string;
}

export const TitleBar: React.FC<Props> = ({ isAdmin, onRelaunchAdmin, hardwareTag }) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    window.dinaco?.isMaximized?.().then(setMaximized).catch(() => {});
    const off = window.dinaco?.onMaximized?.(setMaximized);
    return () => off?.();
  }, []);

  return (
    <header className="app-drag h-10 shrink-0 flex items-center justify-between px-4 bg-[#07090D]/90 border-b border-white/[0.06] select-none z-40">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#10E588] shadow-[0_0_8px_rgba(16,229,136,0.75)]" />
          <span className="font-display font-bold tracking-[0.14em] text-[12px] text-white/95 uppercase">
            Dinaco Boost
          </span>
          <span className="text-[10px] font-mono text-white/40 border border-white/10 rounded px-1.5 py-0.5 leading-none">
            v1.0
          </span>
        </div>
        {hardwareTag && (
          <span className="hidden md:inline-block text-[11px] font-mono text-white/40 truncate max-w-[380px]">
            {hardwareTag}
          </span>
        )}
      </div>

      <div className="app-no-drag flex items-center gap-2">
        {isAdmin ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10E588]/10 border border-[#10E588]/25 text-[#10E588] text-[11px] font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Администратор</span>
          </div>
        ) : (
          <button
            onClick={onRelaunchAdmin}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFB020]/12 border border-[#FFB020]/30 text-[#FFB020] hover:bg-[#FFB020]/20 text-[11px] font-medium transition-colors"
            title="Перезапустить Dinaco Boost с полными правами администратора для применения всех твиков HKLM и служб"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Запустить как Admin</span>
          </button>
        )}

        <div className="h-4 w-px bg-white/10 mx-1" />

        <button
          onClick={() => window.dinaco?.minimize()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.07] transition-colors"
          aria-label="Свернуть"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.dinaco?.toggleMaximize()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.07] transition-colors"
          aria-label="Развернуть"
        >
          {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={() => window.dinaco?.close()}
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-[#FF4560] transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
