import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Coins, Lock } from 'lucide-react';
import {
  BET_OPTIONS,
  BETTING_DURATION_MS,
  DIFFICULTY_LABELS,
  type Player,
  type RoundState,
} from '../types/game';

export interface BettingPanelProps {
  round: RoundState;
  myPlayer: Player;
  rivalPlayer: Player | null;
  onPlaceBet: (amount: number) => void;
  playClick: () => void;
}

export const BettingPanel: React.FC<BettingPanelProps> = ({
  round,
  myPlayer,
  rivalPlayer,
  onPlaceBet,
  playClick,
}) => {
  const bettingPhase = round.bettingPhase;
  const endsAt = bettingPhase?.endsAt ?? Date.now();

  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, endsAt - Date.now())
  );

  useEffect(() => {
    const update = () => {
      setRemainingMs(Math.max(0, endsAt - Date.now()));
    };
    update();
    const id = window.setInterval(update, 50);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const bets = bettingPhase?.bets ?? {};
  const myBet = bets[myPlayer.id] ?? null;
  const rivalBet = rivalPlayer ? (bets[rivalPlayer.id] ?? null) : null;

  const myLocked = myBet !== null && myBet !== undefined;
  const rivalLocked = rivalBet !== null && rivalBet !== undefined;

  const progressPct = Math.min(
    100,
    Math.max(0, (remainingMs / BETTING_DURATION_MS) * 100)
  );
  const remainingSec = Math.ceil(remainingMs / 1000);
  const isUrgent = remainingMs <= 3000;

  const handleSelectBet = (amount: number) => {
    if (myLocked) return;
    if (amount > 0 && amount > myPlayer.score) return;
    playClick();
    onPlaceBet(amount);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="panel-bevel rounded-[8px] overflow-hidden border-2 border-wireMustard"
    >
      {/* Top brass hazard strip */}
      <div
        className="h-2 w-full"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-45deg, #E09F3E 0px, #E09F3E 10px, #141518 10px, #141518 20px)',
        }}
      />

      <div className="p-4 sm:p-6 space-y-5">
        {/* Header + Countdown */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#2D2312] border border-wireMustard text-wireMustard font-mono text-[11px] font-bold uppercase tracking-[0.16em] mb-2">
              <Coins className="w-3.5 h-3.5" />
              <span>BOMBA DE APUESTA // PUJA CIEGA</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl uppercase tracking-wide text-cream">
              ¿CUÁNTO PONES EN EL BOTE?
            </h3>
            <p className="mt-1 font-mono text-xs uppercase tracking-wider text-muted">
              {round.category} · DIFICULTAD {DIFFICULTY_LABELS[round.difficulty]}
            </p>
          </div>

          {/* Digital countdown module */}
          <div className="panel-recessed rounded-[6px] px-4 py-2.5 flex items-center gap-3 self-start sm:self-center">
            <Clock
              className={[
                'w-5 h-5',
                isUrgent ? 'text-wireRed animate-led-urgent' : 'text-wireMustard',
              ].join(' ')}
            />
            <div className="text-right">
              <div className="font-mono text-[10px] uppercase tracking-widest text-muted">
                CIERRE EN
              </div>
              <div
                className={[
                  'font-mono text-2xl font-bold leading-none tabular-nums',
                  isUrgent ? 'led-text-red animate-led-urgent' : 'led-text-amber',
                ].join(' ')}
              >
                0:{String(remainingSec).padStart(2, '0')}
              </div>
            </div>
          </div>
        </div>

        {/* Countdown progress bar */}
        <div className="h-3 w-full panel-recessed rounded-[4px] p-0.5 overflow-hidden">
          <div
            className={[
              'h-full rounded-[2px] transition-[width] duration-75',
              isUrgent ? 'bg-wireRed' : 'bg-wireMustard',
            ].join(' ')}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Player bankroll telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[5px] bg-[#18191D] border border-[#30333B]">
          <span className="font-mono text-xs uppercase tracking-wider text-muted">
            TU MARCADOR ACTUAL
          </span>
          <span className="font-mono text-base sm:text-lg font-bold text-cream tabular-nums">
            {myPlayer.score.toLocaleString('es-ES')} PTS
          </span>
        </div>

        {/* 4 Tactile Bet Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {BET_OPTIONS.map((amount) => {
            const cantAfford = amount > 0 && amount > myPlayer.score;
            const isSelected = myLocked && myBet === amount;
            const isDisabled = myLocked || cantAfford;

            return (
              <button
                key={amount}
                type="button"
                disabled={isDisabled}
                onClick={() => handleSelectBet(amount)}
                className={[
                  'relative rounded-[6px] px-3 py-4 border-2 border-[#121316] flex flex-col items-center justify-center gap-1 transition-transform duration-75 select-none',
                  isSelected
                    ? 'bg-wireMustard text-charcoal shadow-none translate-y-[2px] ring-2 ring-cream'
                    : isDisabled
                      ? 'bg-[#1B1D22] text-muted/50 opacity-50 cursor-not-allowed translate-y-[2px]'
                      : amount === 0
                        ? 'bg-panelLight text-cream shadow-tactile hover:bg-[#3A3E47] active:translate-y-[3px] active:shadow-none cursor-pointer'
                        : 'bg-[#2C2519] text-wireMustard shadow-tactile hover:bg-[#3A301F] hover:border-wireMustard active:translate-y-[3px] active:shadow-none cursor-pointer',
                ].join(' ')}
              >
                <span className="font-display text-2xl leading-none tabular-nums">
                  {amount === 0 ? '0' : `+${amount}`}
                </span>
                <span
                  className={[
                    'font-mono text-[10px] font-bold uppercase tracking-widest',
                    isSelected ? 'text-charcoal' : 'text-muted',
                  ].join(' ')}
                >
                  {isSelected
                    ? 'FIJADA'
                    : cantAfford
                      ? 'SIN FONDOS'
                      : amount === 0
                        ? 'PASAR (0 PTS)'
                        : 'PUNTOS'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Confirmation LEDs for You & Rival */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div className="panel-recessed rounded-[5px] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={[
                  'w-2.5 h-2.5 rounded-full shrink-0',
                  myLocked ? 'bg-wireGreen' : 'bg-wireMustard animate-led-urgent',
                ].join(' ')}
              />
              <span className="font-mono text-xs uppercase tracking-wider text-cream truncate">
                TÚ ({myPlayer.name})
              </span>
            </div>
            <span
              className={[
                'inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider shrink-0',
                myLocked ? 'text-wireGreen' : 'text-wireMustard',
              ].join(' ')}
            >
              {myLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>{myBet} PTS</span>
                </>
              ) : (
                <span>ELIGIENDO...</span>
              )}
            </span>
          </div>

          <div className="panel-recessed rounded-[5px] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={[
                  'w-2.5 h-2.5 rounded-full shrink-0',
                  rivalLocked ? 'bg-wireGreen' : 'bg-wireMustard animate-led-urgent',
                ].join(' ')}
              />
              <span className="font-mono text-xs uppercase tracking-wider text-cream truncate">
                RIVAL ({rivalPlayer?.name ?? '—'})
              </span>
            </div>
            <span
              className={[
                'inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider shrink-0',
                rivalLocked ? 'text-wireGreen' : 'text-muted',
              ].join(' ')}
            >
              {rivalLocked ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>APUESTA FIJADA</span>
                </>
              ) : (
                <span>ESPERANDO...</span>
              )}
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  );
};
