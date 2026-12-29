import React from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Box,
  Coins,
  Gauge,
  Package,
  Trophy,
  Zap,
  ZapOff,
} from 'lucide-react';
import { BOMB_MODIFIER_META, type BombModifier } from '../types/game';

export interface BombIntroCinematicProps {
  modifier: BombModifier;
  roundNumber: number;
  totalBombs: number;
  supplyDropNotice?: string | null;
}

interface ModifierTheme {
  accentHex: string;
  borderClass: string;
  badgeBgClass: string;
  badgeTextClass: string;
  titleColorClass: string;
  stripeColor: string;
}

const MODIFIER_THEMES: Record<BombModifier, ModifierTheme> = {
  standard: {
    accentHex: '#A39E93',
    borderClass: 'border-[#575B66]',
    badgeBgClass: 'bg-[#3A3E47]',
    badgeTextClass: 'text-cream',
    titleColorClass: 'text-cream',
    stripeColor: '#575B66',
  },
  double_detonator: {
    accentHex: '#D62828',
    borderClass: 'border-wireRed',
    badgeBgClass: 'bg-wireRed',
    badgeTextClass: 'text-cream',
    titleColorClass: 'text-[#FF5A5A]',
    stripeColor: '#D62828',
  },
  express: {
    accentHex: '#E85D04',
    borderClass: 'border-safety',
    badgeBgClass: 'bg-safety',
    badgeTextClass: 'text-cream',
    titleColorClass: 'text-[#FF8C3B]',
    stripeColor: '#E85D04',
  },
  blackout: {
    accentHex: '#E09F3E',
    borderClass: 'border-[#4A4D56]',
    badgeBgClass: 'bg-[#1D1E22]',
    badgeTextClass: 'text-wireMustard',
    titleColorClass: 'text-cream',
    stripeColor: '#E09F3E',
  },
  betting: {
    accentHex: '#E09F3E',
    borderClass: 'border-wireMustard',
    badgeBgClass: 'bg-wireMustard',
    badgeTextClass: 'text-charcoal',
    titleColorClass: 'text-wireMustard',
    stripeColor: '#E09F3E',
  },
  golden_final: {
    accentHex: '#E6B84C',
    borderClass: 'border-[#E6B84C]',
    badgeBgClass: 'bg-[#E6B84C]',
    badgeTextClass: 'text-charcoal',
    titleColorClass: 'text-[#F5D276]',
    stripeColor: '#E6B84C',
  },
};

export const BombIntroCinematic: React.FC<BombIntroCinematicProps> = ({
  modifier,
  roundNumber,
  totalBombs,
  supplyDropNotice,
}) => {
  const meta = BOMB_MODIFIER_META[modifier];
  const theme = MODIFIER_THEMES[modifier];
  const paddedRound = String(roundNumber).padStart(2, '0');
  const paddedTotal = String(totalBombs).padStart(2, '0');

  return (
    <motion.div
      key={`cinematic-${roundNumber}-${modifier}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D0E10]/95 overflow-hidden select-none"
      role="status"
      aria-live="assertive"
    >
      {/* Modifier-specific ambient mechanical backdrop choreography */}
      {modifier === 'double_detonator' && (
        <>
          {/* Strobe warning border */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0.15, 0.9, 0.2, 0.6] }}
            transition={{ duration: 0.95, times: [0, 0.15, 0.3, 0.5, 0.72, 1] }}
            className="pointer-events-none absolute inset-3 border-4 border-wireRed rounded-[6px]"
          />
          {/* Left colliding red chevron */}
          <motion.div
            initial={{ x: '-110%', opacity: 0.4 }}
            animate={{ x: '-18%', opacity: 0.95 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.05 }}
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-1/2 h-28"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, #D62828 0px, #D62828 16px, #141518 16px, #141518 32px)',
              clipPath: 'polygon(0 0, 82% 0, 100% 50%, 82% 100%, 0 100%)',
            }}
          />
          {/* Right colliding red chevron */}
          <motion.div
            initial={{ x: '110%', opacity: 0.4 }}
            animate={{ x: '18%', opacity: 0.95 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.05 }}
            className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-1/2 h-28"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, #D62828 0px, #D62828 16px, #141518 16px, #141518 32px)',
              clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 18% 100%, 0 50%)',
            }}
          />
        </>
      )}

      {modifier === 'express' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {[14, 29, 46, 63, 78, 88].map((topPct, idx) => (
            <motion.div
              key={topPct}
              initial={{ x: '-120%', opacity: 0 }}
              animate={{ x: '140%', opacity: [0, 1, 1, 0] }}
              transition={{
                duration: 0.55,
                delay: idx * 0.065,
                ease: 'easeOut',
                repeat: 1,
              }}
              style={{ top: `${topPct}%` }}
              className={[
                'absolute left-0 h-2 rounded-full',
                idx % 2 === 0 ? 'w-72 bg-safety' : 'w-44 bg-[#F4A236]',
              ].join(' ')}
            />
          ))}
        </div>
      )}

      {modifier === 'blackout' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {[12, 27, 41, 58, 72, 85].map((topPct, idx) => (
            <motion.div
              key={topPct}
              initial={{ opacity: 0, scaleX: 0.4 }}
              animate={{
                opacity: [0, 0.9, 0.08, 0.75, 0, 0.35, 0],
                scaleX: [0.4, 1.05, 0.7, 1, 0.8],
              }}
              transition={{
                duration: 0.9,
                delay: idx * 0.04,
                times: [0, 0.15, 0.3, 0.48, 0.65, 0.82, 1],
              }}
              style={{ top: `${topPct}%` }}
              className={[
                'absolute inset-x-0',
                idx % 2 === 0 ? 'h-3 bg-wireMustard/35' : 'h-1.5 bg-wireRed/40',
              ].join(' ')}
            />
          ))}
        </div>
      )}

      {/* Main industrial cartridge card */}
      <motion.div
        initial={
          modifier === 'standard'
            ? { y: -110, scale: 0.94, opacity: 0 }
            : modifier === 'express'
              ? { x: -120, skewX: -8, opacity: 0 }
              : modifier === 'blackout'
                ? { scale: 0.96, opacity: 0 }
                : modifier === 'golden_final'
                  ? { scale: 0.84, opacity: 0 }
                  : { scale: 0.88, y: 24, opacity: 0 }
        }
        animate={
          modifier === 'blackout'
            ? {
                scale: 1,
                opacity: [0, 1, 0.2, 1, 0.15, 1],
              }
            : {
                x: 0,
                y: 0,
                skewX: 0,
                scale: 1,
                opacity: 1,
              }
        }
        transition={
          modifier === 'blackout'
            ? { duration: 0.65, times: [0, 0.18, 0.34, 0.54, 0.72, 1] }
            : { type: 'spring', stiffness: 360, damping: 24 }
        }
        className={[
          'relative w-full max-w-lg rounded-[8px] border-2 p-6 sm:p-8 bg-panel shadow-[0_12px_0_0_#07080A] overflow-hidden',
          theme.borderClass,
        ].join(' ')}
      >
        {/* Golden Final brushed metallic sheen sweep */}
        {modifier === 'golden_final' && (
          <motion.div
            initial={{ x: '-140%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 0.95, ease: 'easeInOut', delay: 0.12 }}
            className="pointer-events-none absolute inset-y-0 -left-16 w-40 -skew-x-12"
            style={{
              background:
                'linear-gradient(90deg, rgba(230,184,76,0) 0%, rgba(245,210,118,0.42) 50%, rgba(230,184,76,0) 100%)',
            }}
          />
        )}

        {/* Top mechanical hazard accent bar */}
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{
            backgroundImage: `repeating-linear-gradient(-45deg, ${theme.stripeColor} 0px, ${theme.stripeColor} 10px, #141518 10px, #141518 20px)`,
          }}
        />

        {/* Corner hardware rivets (animated lock-in for standard) */}
        {[
          'top-4 left-4',
          'top-4 right-4',
          'bottom-4 left-4',
          'bottom-4 right-4',
        ].map((pos, idx) => (
          <motion.span
            key={pos}
            initial={
              modifier === 'standard'
                ? { scale: 1.6, rotate: -90, opacity: 0 }
                : { scale: 1, opacity: 0.85 }
            }
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{
              delay: modifier === 'standard' ? 0.16 + idx * 0.06 : 0,
              duration: 0.2,
            }}
            className={`absolute ${pos} w-3 h-3 rounded-full bg-[#18191D] border border-[#474B54] flex items-center justify-center`}
          >
            <span className="w-1.5 h-[1.5px] bg-[#6D7280] rotate-45 block" />
          </motion.span>
        ))}

        {/* Round header telemetry */}
        <div className="flex items-center justify-between gap-3 pt-1 mb-5">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-muted bg-[#141518] border border-[#2F3239] px-2.5 py-1 rounded-[4px]">
            BOMBA {paddedRound} / {paddedTotal}
          </span>
          <span
            className={[
              'font-mono text-xs font-bold uppercase tracking-[0.16em] px-2.5 py-1 rounded-[4px] border border-[#121316]',
              theme.badgeBgClass,
              theme.badgeTextClass,
            ].join(' ')}
          >
            {meta.shortLabel}
          </span>
        </div>

        {/* Central Choreography Stage */}
        <div className="flex flex-col items-center text-center">
          {modifier === 'standard' && (
            <motion.div
              initial={{ y: -24, scale: 0.85 }}
              animate={{ y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.08 }}
              className="w-16 h-16 rounded-[6px] panel-recessed border-2 border-[#575B66] flex items-center justify-center mb-4"
            >
              <Box className="w-8 h-8 text-cream" strokeWidth={2.2} />
            </motion.div>
          )}

          {modifier === 'double_detonator' && (
            <motion.div
              initial={{ scale: 1.7, rotate: -10 }}
              animate={{ scale: [1.7, 0.92, 1.06, 1], rotate: 0 }}
              transition={{ duration: 0.42, delay: 0.08 }}
              className="relative mb-4 flex items-center gap-2 px-4 py-2 rounded-[6px] bg-wireRed border-2 border-[#121316] shadow-tactileRed"
            >
              <Zap className="w-7 h-7 text-cream fill-cream" strokeWidth={2.2} />
              <span className="font-display text-2xl tracking-wider text-cream">999V</span>
              <AlertTriangle className="w-6 h-6 text-[#FFD166]" strokeWidth={2.4} />
            </motion.div>
          )}

          {modifier === 'express' && (
            <div className="w-full max-w-xs mb-4">
              <div className="flex items-center justify-between text-xs font-mono text-[#FF8C3B] mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <Gauge className="w-4 h-4" /> TURBO
                </span>
                <span className="font-bold">x1.5 PUNTOS</span>
              </div>
              <div className="h-4 w-full panel-recessed rounded-[4px] p-0.5 overflow-hidden">
                <motion.div
                  initial={{ width: '6%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.58, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
                  className="h-full rounded-[2px] bg-safety"
                />
              </div>
            </div>
          )}

          {modifier === 'blackout' && (
            <div className="w-full max-w-xs mb-4">
              <div className="flex items-center justify-center gap-2 mb-2">
                <ZapOff className="w-6 h-6 text-wireMustard" strokeWidth={2.2} />
                <span className="font-mono text-sm font-bold uppercase tracking-widest text-wireMustard">
                  5s MEMORIA
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5 panel-recessed p-2 rounded-[4px]">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((bar) => (
                  <motion.div
                    key={bar}
                    initial={{ opacity: 1 }}
                    animate={{ opacity: bar < 5 ? [1, 0.2, 1, 0.1] : [1, 0.1, 0.08] }}
                    transition={{ duration: 0.85, delay: bar * 0.05 }}
                    className={[
                      'h-3 rounded-[2px]',
                      bar < 3 ? 'bg-wireRed' : 'bg-wireMustard',
                    ].join(' ')}
                  />
                ))}
              </div>
            </div>
          )}

          {modifier === 'betting' && (
            <div className="relative flex items-center justify-center gap-5 mb-4">
              {/* Rotating brass vault dial */}
              <motion.div
                initial={{ rotate: -160 }}
                animate={{ rotate: [-160, 18, 0] }}
                transition={{ duration: 0.72, ease: 'easeOut' }}
                className="w-16 h-16 rounded-full border-4 border-dashed border-wireMustard bg-[#18191D] flex items-center justify-center shadow-insetCase"
              >
                <Coins className="w-7 h-7 text-wireMustard" strokeWidth={2.2} />
              </motion.div>
              {/* Stacked brass chips drop */}
              <div className="flex flex-col items-start gap-1">
                {[0, 1, 2].map((chip) => (
                  <motion.div
                    key={chip}
                    initial={{ y: -28, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.14 + chip * 0.09, type: 'spring', stiffness: 400, damping: 22 }}
                    className="h-3.5 w-20 rounded-[3px] bg-wireMustard border-2 border-[#121316] flex items-center justify-center"
                  >
                    <span className="w-8 h-[2px] bg-[#121316]/60 block" />
                  </motion.div>
                ))}
                <span className="font-mono text-[11px] font-bold tracking-widest text-wireMustard mt-0.5">
                  APUESTA
                </span>
              </div>
            </div>
          )}

          {modifier === 'golden_final' && (
            <div className="relative flex flex-col items-center mb-4">
              <div className="w-16 h-16 rounded-[6px] bg-[#2C2414] border-2 border-[#E6B84C] flex items-center justify-center mb-2.5 shadow-insetCase">
                <Trophy className="w-8 h-8 text-[#F5D276]" strokeWidth={2.2} />
              </div>
              <motion.div
                initial={{ scale: 2.3, rotate: -14, opacity: 0 }}
                animate={{ scale: 1, rotate: -4, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.16 }}
                className="px-4 py-1 rounded-[4px] border-2 border-[#121316] bg-[#E6B84C] text-charcoal font-display text-lg tracking-[0.18em] shadow-[0_4px_0_0_#7D5E18]"
              >
                FINAL x2
              </motion.div>
            </div>
          )}

          {/* Title & Subtitle */}
          <motion.h2
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.22 }}
            className={[
              'font-display text-3xl sm:text-4xl uppercase tracking-wide leading-tight',
              theme.titleColorClass,
            ].join(' ')}
          >
            {meta.cinematicTitle}
          </motion.h2>

          <motion.p
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.18, duration: 0.22 }}
            className="mt-2 font-sans text-sm sm:text-base text-cream/90 font-medium max-w-md"
          >
            {meta.cinematicSubtitle}
          </motion.p>

          {/* Supply drop notice tag */}
          {supplyDropNotice && (
            <motion.div
              initial={{ y: 14, scale: 0.92, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              transition={{ delay: 0.28, type: 'spring', stiffness: 360, damping: 24 }}
              className="mt-5 inline-flex items-center gap-2 px-3.5 py-2 rounded-[5px] bg-[#162724] border-2 border-wireGreen text-cream font-mono text-xs uppercase tracking-wider shadow-tactileSm"
            >
              <Package className="w-4 h-4 text-wireGreen shrink-0" />
              <span>{supplyDropNotice}</span>
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
