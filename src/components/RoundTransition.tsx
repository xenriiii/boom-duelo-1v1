import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, TimerOff, Trophy } from 'lucide-react';
import type { RoomState } from '../types/game';
import { Avatar } from './Avatar';
import { InkStamp } from './Icons';
import { TactileButton } from './TactileButton';

export interface RoundTransitionProps {
  room: RoomState;
  currentPlayerId: string;
  isHost: boolean;
  onAdvanceRound: () => void;
  playClick: () => void;
}

const TRANSITION_DURATION_MS = 4000;

export const RoundTransition: React.FC<RoundTransitionProps> = ({
  room,
  currentPlayerId,
  isHost,
  onAdvanceRound,
  playClick,
}) => {
  const round = room.currentRound;
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!round) return;
    const endAt = round.resultEndsAt ?? Date.now() + TRANSITION_DURATION_MS;
    const startAt = endAt - TRANSITION_DURATION_MS;

    const update = () => {
      const now = Date.now();
      const remaining = Math.max(0, endAt - now);
      const total = Math.max(1, endAt - startAt);
      setProgress(Math.min(100, (remaining / total) * 100));
    };

    update();
    const id = window.setInterval(update, 50);
    return () => window.clearInterval(id);
  }, [round?.roundNumber, round?.resultEndsAt]);

  if (!round) return null;

  const isLastRound = round.roundNumber >= room.config.totalBombs;
  const winner = round.winnerId ? room.players[round.winnerId] : null;
  const loser = round.loserId ? room.players[round.loserId] : null;
  const youWon = round.winnerId === currentPlayerId;
  const youLost = round.loserId === currentPlayerId;

  const orderedPlayers = room.playerOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const correctWire = round.wires.find((w) => w.isCorrect);

  let headline = 'Ni un rasguño';
  let subline = winner
    ? `${winner.name} desactiva el módulo y se lleva el bote.`
    : 'Bomba desactivada con pulso de cirujano.';
  let accentBorder = 'border-wireGreen';
  let badgeIcon = <CheckCircle2 className="w-6 h-6 text-wireGreen shrink-0" />;
  let stampVariant: 'safe' | 'detonated' = 'safe';
  let stampLabel = 'DESACTIVADA';

  if (round.outcome === 'exploded') {
    headline = youLost ? 'Cable equivocado, amigo' : '¡Saltó por los aires!';
    subline = loser
      ? `${loser.name} cortó la respuesta correcta. ${winner ? `${winner.name} cobra el bote.` : ''}`
      : 'Alguien ha cortado el cable que no debía.';
    accentBorder = 'border-wireRed';
    badgeIcon = <Flame className="w-6 h-6 text-wireRed shrink-0" />;
    stampVariant = 'detonated';
    stampLabel = 'DETONADA';
  } else if (round.outcome === 'timeout') {
    headline = 'Se nos ha ido de las manos';
    subline = loser
      ? `A ${loser.name} se le agotó el tiempo. ${winner ? `${winner.name} se lleva los puntos.` : ''}`
      : 'El temporizador llegó a cero.';
    accentBorder = 'border-safety';
    badgeIcon = <TimerOff className="w-6 h-6 text-safety shrink-0" />;
    stampVariant = 'detonated';
    stampLabel = 'TIEMPO AGOTADO';
  } else if (round.outcome === 'defused') {
    headline = youWon ? 'Ni un rasguño' : 'Desactivación limpia';
    subline = winner
      ? `${winner.name} cortó el último cable seguro y se queda el bote íntegro.`
      : 'Los 3 cables falsos han caído sin detonar la bomba.';
  }

  return (
    <div
      className={`w-full max-w-2xl rounded-[8px] bg-[#1B1D22] border-2 ${accentBorder} p-4 sm:p-5 space-y-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.75)]`}
    >
      {/* Top verdict */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5">{badgeIcon}</div>
          <div>
            <h3 className="font-display text-xl sm:text-2xl uppercase tracking-wide text-cream leading-tight">
              {headline}
            </h3>
            <p className="text-sm text-muted mt-1">{subline}</p>
          </div>
        </div>

        <InkStamp variant={stampVariant} label={stampLabel} />
      </div>

      {/* Explanation & Correct Cable */}
      <div className="panel-recessed rounded-[5px] p-3.5 space-y-1.5">
        {correctWire && (
          <p className="font-mono text-[11px] uppercase tracking-wider text-safety">
            RESPUESTA CORRECTA (LA BOMBA):{' '}
            <span className="text-cream font-bold">{correctWire.text}</span>
          </p>
        )}
        <p className="text-sm text-cream/90 leading-relaxed">{round.explanation}</p>
      </div>

      {/* Points Awarded + Compact Scoreboard */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-[#25272C] border border-[#111215]">
          <Trophy className="w-4 h-4 text-wireMustard" />
          <span className="font-mono text-xs uppercase tracking-wider text-muted">
            {winner ? winner.name : 'Bote'}:
          </span>
          <span className="font-mono font-bold text-sm text-wireMustard">
            +{round.awardedPoints} PTS
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {orderedPlayers.map((p) => (
            <div
              key={p.id}
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border ${
                p.id === round.winnerId
                  ? 'bg-[#262B28] border-wireGreen/70'
                  : 'bg-[#202227] border-[#111215]'
              }`}
            >
              <Avatar shape={p.avatarShape} color={p.avatarColor} size="sm" />
              <span className="text-xs font-semibold text-cream max-w-[90px] truncate">
                {p.name}
              </span>
              <span className="font-mono font-bold text-xs text-safety tabular-nums">
                {p.score}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 4-second auto-advance progress bar */}
      <div className="space-y-2 pt-1">
        <div className="h-2 w-full rounded-[2px] bg-[#111215] overflow-hidden border border-[#2B2E36]">
          <div
            className={`h-full transition-[width] duration-75 ${
              round.outcome === 'defused' ? 'bg-wireGreen' : 'bg-safety'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {isLastRound ? 'Preparando dossier final...' : 'Cargando siguiente módulo...'}
          </span>

          {isHost && (
            <TactileButton
              variant="primary"
              size="sm"
              playClick={playClick}
              onClick={onAdvanceRound}
            >
              {isLastRound ? 'Ver resultado final' : 'Siguiente bomba'}
              <ArrowRight className="w-4 h-4" />
            </TactileButton>
          )}
        </div>
      </div>
    </div>
  );
};
