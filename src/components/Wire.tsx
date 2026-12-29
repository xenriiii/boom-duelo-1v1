import React, { useEffect, useState } from 'react';
import type { WireColor, WireState } from '../types/game';
import { InkStamp, SparkBurst, WireCuttersIcon } from './Icons';

export interface WireProps {
  wire: WireState;
  disabled: boolean;
  canCut: boolean;
  onCut: (index: number) => void;
  revealCorrect?: boolean;
}

const WIRE_PALETTE: Record<
  WireColor,
  { main: string; highlight: string; shadow: string; badgeText: string; label: string }
> = {
  red: {
    main: '#D62828',
    highlight: '#F06A6A',
    shadow: '#7E1313',
    badgeText: 'C-01',
    label: 'ROJO',
  },
  blue: {
    main: '#1D4ED8',
    highlight: '#608BF5',
    shadow: '#102B78',
    badgeText: 'C-02',
    label: 'AZUL',
  },
  mustard: {
    main: '#E09F3E',
    highlight: '#F4C97A',
    shadow: '#855817',
    badgeText: 'C-03',
    label: 'MOSTAZA',
  },
  green: {
    main: '#2A9D8F',
    highlight: '#61CFC1',
    shadow: '#165850',
    badgeText: 'C-04',
    label: 'VERDE',
  },
};

export const Wire: React.FC<WireProps> = ({
  wire,
  disabled,
  canCut,
  onCut,
  revealCorrect = false,
}) => {
  const [showSparks, setShowSparks] = useState(false);
  const palette = WIRE_PALETTE[wire.color];
  const isInteractive = canCut && !disabled && !wire.cut;
  const showBombReveal = revealCorrect && wire.isCorrect && !wire.cut;

  useEffect(() => {
    if (wire.cut) {
      setShowSparks(true);
      const timer = window.setTimeout(() => setShowSparks(false), 480);
      return () => window.clearTimeout(timer);
    }
    setShowSparks(false);
  }, [wire.cut]);

  const handleClick = () => {
    if (!isInteractive) return;
    onCut(wire.index);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!isInteractive}
      aria-label={`Cable ${palette.label}: ${wire.text}${wire.cut ? ' (cortado)' : ''}`}
      className={[
        'group relative w-full text-left rounded-[6px] border-2 p-3 sm:p-3.5 transition-all duration-150 select-none overflow-hidden',
        wire.cut
          ? wire.result === 'detonated'
            ? 'bg-[#291416] border-wireRed'
            : 'bg-[#1A1D1E] border-[#262A2D] opacity-85'
          : showBombReveal
            ? 'bg-[#2A1715] border-wireRed'
            : 'bg-[#1D1F24] border-[#111215]',
        isInteractive
          ? 'cursor-pointer hover:bg-[#24272E] hover:border-safety/80 active:translate-y-[1px]'
          : 'cursor-default',
      ].join(' ')}
    >
      {/* Top label plate + cutter badge */}
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="mt-0.5 px-1.5 py-0.5 rounded-[3px] font-mono text-[10px] font-bold tracking-wider text-cream border border-black/50 shrink-0"
            style={{ backgroundColor: palette.main }}
          >
            {palette.badgeText}
          </span>
          <span
            className={`font-sans font-bold text-sm sm:text-base leading-snug break-words ${
              wire.cut && wire.result === 'safe'
                ? 'text-muted line-through decoration-2'
                : 'text-cream'
            }`}
          >
            {wire.text}
          </span>
        </div>

        {/* Right status badge */}
        <div className="shrink-0 flex items-center gap-1.5">
          {wire.cut && wire.result === 'safe' && <InkStamp variant="safe" />}
          {wire.cut && wire.result === 'detonated' && <InkStamp variant="detonated" />}
          {showBombReveal && <InkStamp variant="detonated" label="ERA LA BOMBA" />}
          {isInteractive && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[#141518] border border-[#343842] text-muted group-hover:text-safety group-hover:border-safety/70 transition-colors">
              <WireCuttersIcon className="w-4 h-4 transition-transform duration-150 group-hover:-rotate-12 group-hover:scale-110" />
              <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider">
                CORTAR
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Physical Wire Assembly across metallic terminals */}
      <div className="relative h-9 w-full flex items-center">
        {/* Left brass/steel terminal block */}
        <div className="w-5 h-7 rounded-[3px] bg-[#363A43] border-2 border-[#0D0E10] flex items-center justify-center shrink-0 z-10 shadow-sm">
          <div className="w-2 h-2 rounded-full bg-[#15161A] border border-[#5B606E]" />
        </div>

        {/* SVG Cable */}
        <div className="relative flex-1 h-9 -mx-1">
          <svg
            viewBox="0 0 320 36"
            preserveAspectRatio="none"
            className={`w-full h-full overflow-visible transition-transform duration-150 ${
              isInteractive ? 'group-hover:scale-y-110 group-active:scale-y-95' : ''
            }`}
            aria-hidden="true"
          >
            {!wire.cut ? (
              <g>
                {/* Drop shadow on recessed metal */}
                <path
                  d="M 0 21 Q 160 25 320 21"
                  fill="none"
                  stroke="rgba(0,0,0,0.65)"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
                {/* Outer cable casing */}
                <path
                  d="M 0 18 Q 160 22 320 18"
                  fill="none"
                  stroke={palette.shadow}
                  strokeWidth="11"
                  strokeLinecap="round"
                />
                {/* Main insulated jacket */}
                <path
                  d="M 0 18 Q 160 22 320 18"
                  fill="none"
                  stroke={palette.main}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                />
                {/* Specular ridge */}
                <path
                  d="M 4 15.6 Q 160 19.6 316 15.6"
                  fill="none"
                  stroke={palette.highlight}
                  strokeOpacity="0.65"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g>
                {/* Left retracted end */}
                <path
                  d="M 0 19 Q 68 20 128 29"
                  fill="none"
                  stroke="rgba(0,0,0,0.6)"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 0 17 Q 68 18 128 27"
                  fill="none"
                  stroke={palette.shadow}
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 0 17 Q 68 18 128 27"
                  fill="none"
                  stroke={palette.main}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                {/* Exposed copper filaments left */}
                <path d="M 129 27 L 141 25" stroke="#D97736" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M 129 28 L 140 31" stroke="#F4A236" strokeWidth="1.5" strokeLinecap="round" />

                {/* Right retracted end */}
                <path
                  d="M 320 19 Q 252 17 192 9"
                  fill="none"
                  stroke="rgba(0,0,0,0.6)"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 320 17 Q 252 15 192 7"
                  fill="none"
                  stroke={palette.shadow}
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M 320 17 Q 252 15 192 7"
                  fill="none"
                  stroke={palette.main}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                />
                {/* Exposed copper filaments right */}
                <path d="M 191 7 L 179 5" stroke="#D97736" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M 191 8 L 180 12" stroke="#F4A236" strokeWidth="1.5" strokeLinecap="round" />
              </g>
            )}
          </svg>

          {/* Spark burst at cut point */}
          {showSparks && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
              <SparkBurst
                color={wire.result === 'detonated' ? 'crimson' : 'amber'}
                className="w-16 h-16 animate-spark-pop"
              />
            </div>
          )}
        </div>

        {/* Right brass/steel terminal block */}
        <div className="w-5 h-7 rounded-[3px] bg-[#363A43] border-2 border-[#0D0E10] flex items-center justify-center shrink-0 z-10 shadow-sm">
          <div className="w-2 h-2 rounded-full bg-[#15161A] border border-[#5B606E]" />
        </div>
      </div>
    </button>
  );
};
