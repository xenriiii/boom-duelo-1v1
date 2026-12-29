import React, { useEffect, useState } from 'react';
import { Shield, Zap } from 'lucide-react';
import type { WireColor, WireState } from '../types/game';
import { InkStamp, SparkBurst, WireCuttersIcon } from './Icons';

export interface WireProps {
  wire: WireState;
  disabled: boolean;
  canCut: boolean;
  onCut: (index: number) => void;
  revealCorrect?: boolean;
  isRivalHovering?: boolean;
  onHoverChange?: (hovering: boolean) => void;
  blackoutStage?: 'visible' | 'flicker' | 'hidden';
  showOverloadFlash?: boolean;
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
  orange: {
    main: '#E85D04',
    highlight: '#FB923C',
    shadow: '#9A3B00',
    badgeText: 'C-05',
    label: 'NARANJA',
  },
  slate: {
    main: '#94A3B8',
    highlight: '#CBD5E1',
    shadow: '#475569',
    badgeText: 'C-06',
    label: 'ACERO',
  },
};

export const Wire: React.FC<WireProps> = ({
  wire,
  disabled,
  canCut,
  onCut,
  revealCorrect = false,
  isRivalHovering = false,
  onHoverChange,
  blackoutStage = 'visible',
  showOverloadFlash = false,
}) => {
  const [showSparks, setShowSparks] = useState(false);
  const palette = WIRE_PALETTE[wire.color];
  const isInteractive = canCut && !disabled && !wire.cut;
  const showBombReveal = revealCorrect && wire.isCorrect && !wire.cut;
  const showOverloadedReveal = revealCorrect && Boolean(wire.isOverloaded) && !wire.cut;
  const isOverloadFlashing = Boolean(showOverloadFlash && wire.isOverloaded && !wire.cut);
  const isTextHidden = blackoutStage === 'hidden' && !wire.cut && !revealCorrect;
  const isTextFlickering = blackoutStage === 'flicker' && !wire.cut && !revealCorrect;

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
    onHoverChange?.(false);
    onCut(wire.index);
  };

  const handleMouseEnter = () => {
    if (!isInteractive) return;
    onHoverChange?.(true);
  };

  const handleMouseLeave = () => {
    if (!isInteractive) return;
    onHoverChange?.(false);
  };

  const handleTouchStart = () => {
    if (!isInteractive) return;
    onHoverChange?.(true);
  };

  const containerStyle = wire.cut
    ? wire.result === 'detonated'
      ? 'bg-[#291416] border-wireRed'
      : wire.result === 'shielded'
        ? 'bg-[#192622] border-wireMustard'
        : wire.result === 'remote'
          ? 'bg-[#181B22] border-[#3B4254] opacity-80'
          : 'bg-[#1A1D1E] border-[#262A2D] opacity-85'
    : isOverloadFlashing
      ? 'bg-[#331215] border-wireRed shadow-[0_0_16px_rgba(214,40,40,0.45)]'
      : showBombReveal || showOverloadedReveal
        ? 'bg-[#2A1715] border-wireRed'
        : isRivalHovering && !isInteractive
          ? 'bg-[#261E18] border-safety/90 shadow-[0_0_12px_rgba(232,93,4,0.28)]'
          : 'bg-[#1D1F24] border-[#111215]';

  const ariaOptionText = isTextHidden ? 'etiqueta oculta por cortocircuito' : wire.text;

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      disabled={!isInteractive}
      aria-label={`Cable ${palette.label}: ${ariaOptionText}${wire.cut ? ' (cortado)' : ''}`}
      className={[
        'group relative w-full h-full min-h-0 flex flex-col justify-between text-left rounded-[6px] border-2 px-3.5 py-2.5 sm:px-4 sm:py-3 transition-all duration-150 select-none overflow-hidden',
        containerStyle,
        isInteractive
          ? 'cursor-pointer hover:bg-[#24272E] hover:border-safety/85 active:translate-y-[1px]'
          : 'cursor-default',
      ].join(' ')}
    >
      {/* Top Row: Wire code badge + Status stamps / Cutter action */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="px-2 py-0.5 rounded-[3px] font-mono text-xs font-bold tracking-wider text-cream border border-black/50 shrink-0"
            style={{ backgroundColor: palette.main }}
          >
            {palette.badgeText}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted/80 hidden xl:inline truncate">
            {palette.label}
          </span>
        </div>

        {/* Right status badge */}
        <div className="shrink-0 flex items-center justify-end gap-1.5">
          {wire.cut && wire.result === 'safe' && <InkStamp variant="safe" />}
          {wire.cut && wire.result === 'detonated' && <InkStamp variant="detonated" />}
          {wire.cut && wire.result === 'shielded' && (
            <span
              className="animate-stamp-slam inline-flex items-center gap-1 px-2 py-0.5 border-2 border-dashed border-wireMustard text-wireGreen bg-charcoal/95 rounded-[3px] font-display text-[11px] tracking-[0.12em] uppercase select-none -rotate-3"
              style={{ boxShadow: '0 0 0 1px rgba(224,159,62,0.45)' }}
            >
              <Shield className="w-3 h-3 text-wireMustard" />
              FUSIBLE
            </span>
          )}
          {wire.cut && wire.result === 'remote' && (
            <span
              className="animate-stamp-slam inline-flex items-center px-2 py-0.5 border-2 border-dashed border-[#608BF5]/80 text-[#93B4FA] bg-[#141822]/95 rounded-[3px] font-display text-[10px] tracking-[0.12em] uppercase select-none -rotate-2"
              style={{ boxShadow: '0 0 0 1px rgba(96,139,245,0.35)' }}
            >
              DESCARTADO
            </span>
          )}

          {isOverloadFlashing && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-wireRed text-cream border border-[#FFD166] font-mono text-[11px] font-bold uppercase tracking-wider animate-pulse shadow-sm">
              <Zap className="w-3 h-3 fill-current" />
              999V
            </span>
          )}

          {showBombReveal && <InkStamp variant="detonated" label="BOMBA" />}
          {showOverloadedReveal && !showBombReveal && (
            <InkStamp variant="detonated" label="999V" />
          )}

          {!wire.cut && isRivalHovering && !isInteractive && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-safety/20 border border-safety text-safety animate-pulse">
              <WireCuttersIcon className="w-3.5 h-3.5 -rotate-12" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                RIVAL DUDANDO
              </span>
            </span>
          )}

          {isInteractive && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#141518] border border-[#343842] text-muted group-hover:text-safety group-hover:border-safety/70 transition-colors">
              <WireCuttersIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:-rotate-12 group-hover:scale-110" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                CORTAR
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Middle Row: Large, super-readable option text */}
      <div className="flex-1 min-h-0 flex items-center py-1">
        {isTextHidden ? (
          <span className="font-mono font-bold text-sm sm:text-base tracking-[0.14em] text-wireMustard/80 uppercase leading-tight">
            CORTOCIRCUITO // ???
          </span>
        ) : (
          <span
            className={`font-sans font-bold text-base sm:text-lg lg:text-[19px] leading-tight break-words line-clamp-2 ${
              wire.cut && (wire.result === 'safe' || wire.result === 'remote')
                ? 'text-muted line-through decoration-2'
                : isTextFlickering
                  ? 'text-wireMustard animate-led-urgent'
                  : 'text-cream'
            }`}
          >
            {wire.text}
          </span>
        )}
      </div>

      {/* Bottom Row: Physical Wire Assembly across metallic terminals */}
      <div className="relative h-7 sm:h-8 w-full flex items-center shrink-0">
        {/* Left brass/steel terminal block */}
        <div className="w-4 h-6 rounded-[3px] bg-[#363A43] border-2 border-[#0D0E10] flex items-center justify-center shrink-0 z-10 shadow-sm">
          <div className="w-1.5 h-1.5 rounded-full bg-[#15161A] border border-[#5B606E]" />
        </div>

        {/* SVG Cable */}
        <div className="relative flex-1 h-7 sm:h-8 -mx-1">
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
        <div className="w-4 h-6 rounded-[3px] bg-[#363A43] border-2 border-[#0D0E10] flex items-center justify-center shrink-0 z-10 shadow-sm">
          <div className="w-1.5 h-1.5 rounded-full bg-[#15161A] border border-[#5B606E]" />
        </div>
      </div>
    </button>
  );
};
