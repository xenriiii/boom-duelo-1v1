import React from 'react';

export interface LedTimerProps {
  secondsLeft: number;
  isUrgent: boolean;
  active: boolean;
}

export const LedTimer: React.FC<LedTimerProps> = ({ secondsLeft, isUrgent, active }) => {
  const clamped = Math.max(0, Math.floor(secondsLeft));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const secs = String(clamped % 60).padStart(2, '0');

  const ledColorClass = !active
    ? 'text-muted/40'
    : isUrgent
      ? 'led-text-red animate-led-urgent'
      : 'led-text-amber';

  return (
    <div
      className={`panel-recessed rounded-[5px] px-3 py-1.5 inline-flex flex-col items-center justify-center min-w-[104px] sm:min-w-[122px] ${
        isUrgent && active ? 'border-wireRed/80' : ''
      }`}
    >
      <div className="flex items-center gap-1.5 mb-0.5">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            !active ? 'bg-muted/30' : isUrgent ? 'bg-wireRed animate-ping' : 'bg-safety'
          }`}
        />
        <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted">
          DETONADOR
        </span>
      </div>
      <div
        className={`font-mono font-bold text-2xl sm:text-3xl leading-none tracking-[0.12em] tabular-nums select-none ${ledColorClass}`}
      >
        {mins}:{secs}
      </div>
    </div>
  );
};
