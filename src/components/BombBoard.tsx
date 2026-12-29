import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Coins, LogOut, WifiOff } from 'lucide-react';
import { DIFFICULTY_LABELS, type RoomState } from '../types/game';
import { Avatar } from './Avatar';
import { ScrewHead } from './Icons';
import { LedTimer } from './LedTimer';
import { RoundTransition } from './RoundTransition';
import { TactileButton } from './TactileButton';
import { Wire } from './Wire';

export interface BombBoardProps {
  room: RoomState;
  currentPlayerId: string;
  secondsLeft: number;
  isUrgent: boolean;
  isRivalDisconnected: boolean;
  onCutWire: (index: number) => void;
  onAdvanceRound: () => void;
  onLeave: () => void;
  playClick: () => void;
}

const YOUR_TURN_PHRASES = [
  'Sujeta el café, te toca',
  'A ver quién suda antes',
  'Pulso firme, corta un cable falso',
  'Tu turno: no toques la correcta',
];

export const BombBoard: React.FC<BombBoardProps> = ({
  room,
  currentPlayerId,
  secondsLeft,
  isUrgent,
  isRivalDisconnected,
  onCutWire,
  onAdvanceRound,
  onLeave,
  playClick,
}) => {
  const round = room.currentRound;
  const [fxState, setFxState] = useState<'none' | 'explode' | 'defuse'>('none');

  const outcome = round?.outcome ?? 'playing';
  const roundNumber = round?.roundNumber ?? 0;

  useEffect(() => {
    if (!round) return;
    if (outcome === 'exploded' || outcome === 'timeout') {
      setFxState('explode');
      const timer = window.setTimeout(() => setFxState('none'), 750);
      return () => window.clearTimeout(timer);
    }
    if (outcome === 'defused') {
      setFxState('defuse');
      const timer = window.setTimeout(() => setFxState('none'), 650);
      return () => window.clearTimeout(timer);
    }
    setFxState('none');
  }, [outcome, roundNumber]);

  if (!round) return null;

  const isHost = room.hostId === currentPlayerId;
  const isPlaying = room.status === 'playing' && round.outcome === 'playing';
  const isMyTurn = isPlaying && round.activePlayerId === currentPlayerId;

  const orderedPlayers = room.playerOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const activePlayer = room.players[round.activePlayerId];
  const cutCount = round.wires.filter((w) => w.cut).length;
  const turnPhrase =
    YOUR_TURN_PHRASES[(round.roundNumber + cutCount) % YOUR_TURN_PHRASES.length];

  const moduleSerial = `MOD-${String(round.roundNumber).padStart(2, '0')}`;
  const difficultyLabel = DIFFICULTY_LABELS[round.difficulty].toUpperCase();

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-3 sm:px-5 py-6 sm:py-8 relative overflow-hidden">
      {/* Screen-level micro-interaction flash overlays */}
      {fxState === 'explode' && (
        <>
          <div className="pointer-events-none fixed inset-0 z-40 bg-safety/25 transition-opacity duration-300" />
          <div className="pointer-events-none fixed left-1/2 top-1/2 z-40 w-44 h-44 rounded-full border-safety animate-shockwave" />
        </>
      )}
      {fxState === 'defuse' && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-wireGreen/20 transition-opacity duration-300" />
      )}

      {/* Main Physical Briefcase */}
      <div
        className={`w-full max-w-2xl panel-bevel rounded-[8px] overflow-hidden relative ${
          fxState === 'explode' ? 'animate-screen-shake' : ''
        }`}
      >
        {/* Top hazard stripe trim */}
        <div className="h-3 w-full hazard-stripes border-b-2 border-[#121316]" />

        {/* 4 Corner Rivets / Screws */}
        <ScrewHead className="absolute top-5 left-2.5 sm:left-3 z-10" rotation={20} />
        <ScrewHead className="absolute top-5 right-2.5 sm:right-3 z-10" rotation={115} />
        <ScrewHead className="absolute bottom-2.5 left-2.5 sm:left-3 z-10" rotation={65} />
        <ScrewHead className="absolute bottom-2.5 right-2.5 sm:right-3 z-10" rotation={150} />

        <div className="px-4 sm:px-7 pt-5 pb-6 space-y-4">
          {/* Compact 1v1 Scoreboard Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pr-10 sm:pr-0">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {orderedPlayers.map((player) => {
                const isTurn = isPlaying && round.activePlayerId === player.id;
                const isYou = player.id === currentPlayerId;
                return (
                  <div
                    key={player.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[5px] border-2 transition-colors ${
                      isTurn
                        ? 'bg-[#2C2F37] border-safety'
                        : 'bg-[#1C1E23] border-[#111215]'
                    }`}
                  >
                    <Avatar
                      shape={player.avatarShape}
                      color={player.avatarColor}
                      size="sm"
                      connected={player.connected}
                      showConnectionDot
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-sans font-bold text-xs sm:text-sm text-cream truncate max-w-[82px] sm:max-w-[115px]">
                          {player.name}
                        </span>
                        {isYou && (
                          <span className="font-mono text-[9px] text-safety uppercase">
                            (TÚ)
                          </span>
                        )}
                      </div>
                      <span className="block font-mono font-bold text-xs text-wireMustard leading-none mt-0.5 tabular-nums">
                        {player.score} PTS
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <TactileButton
              variant="ghost"
              size="sm"
              playClick={playClick}
              onClick={onLeave}
              aria-label="Abandonar partida"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </TactileButton>
          </div>

          {/* Rival disconnected alert banner */}
          {isRivalDisconnected && (
            <div
              role="status"
              className="rounded-[5px] bg-[#2B1A12] border-2 border-safety px-3 py-2 flex items-center gap-2.5 text-xs text-cream"
            >
              <WifiOff className="w-4 h-4 text-safety shrink-0" />
              <span>
                Tu rival ha perdido la conexión temporalmente. Esperando a que vuelva a entrar...
              </span>
            </div>
          )}

          {/* Riveted Serial Plate + Timer + Pot */}
          <div className="rounded-[6px] bg-[#1C1E23] border-2 border-[#111215] p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-[3px] bg-[#292C33] border border-[#111215]">
                <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-[0.14em] text-cream uppercase">
                  {moduleSerial} // DIFICULTAD: {difficultyLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted uppercase tracking-wider">
                <span>
                  BOMBA {round.roundNumber}/{room.config.totalBombs}
                </span>
                <span>•</span>
                <span className="text-cream/85">{round.category}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              {/* Pot counter */}
              <div className="panel-recessed rounded-[5px] px-3 py-1.5 flex flex-col items-center justify-center">
                <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
                  <Coins className="w-3 h-3 text-wireMustard" />
                  BOTE
                </span>
                <span className="font-mono font-bold text-lg sm:text-xl text-wireMustard leading-tight tabular-nums">
                  {round.pot} <span className="text-[10px] text-muted">PTS</span>
                </span>
              </div>

              {/* Recessed LED Timer */}
              <LedTimer secondsLeft={secondsLeft} isUrgent={isUrgent} active={isPlaying} />
            </div>
          </div>

          {/* Active Turn Indicator Bar */}
          {isPlaying && (
            <div
              className={`rounded-[5px] px-3.5 py-2.5 border-2 flex items-center justify-between gap-2 ${
                isMyTurn
                  ? 'bg-safety text-cream border-[#121316]'
                  : 'bg-[#1D1F24] text-muted border-[#2C3039]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isMyTurn ? 'bg-cream animate-pulse' : 'bg-muted/60'
                  }`}
                />
                <span className="font-display text-sm sm:text-base uppercase tracking-wide truncate">
                  {isMyTurn
                    ? turnPhrase
                    : `Esperando a ${activePlayer?.name ?? 'tu rival'}...`}
                </span>
              </div>
              <span
                className={`font-mono text-[10px] uppercase tracking-wider shrink-0 ${
                  isMyTurn ? 'text-cream/90' : 'text-muted/80'
                }`}
              >
                {isMyTurn ? 'CORTA UN FALSO' : 'TURNO RIVAL'}
              </span>
            </div>
          )}

          {/* Module Cartridge Swap Container */}
          <AnimatePresence mode="wait">
            <motion.div
              key={round.roundNumber}
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -18, scale: 0.985 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3.5"
            >
              {/* Question Plate */}
              <div className="rounded-[6px] bg-panelBeige text-[#16171A] border-2 border-[#0E0F12] px-4 py-4 sm:px-5 sm:py-4 shadow-tactileSm relative">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#4E4A42]">
                    ENUNCIADO DEL MÓDULO
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-wireRed">
                    <AlertTriangle className="w-3 h-3" />
                    EVITA LA CORRECTA
                  </span>
                </div>
                <p className="font-sans font-extrabold text-base sm:text-lg leading-snug text-[#141518]">
                  {round.question}
                </p>
              </div>

              {/* 4 Physical Wires */}
              <div className="space-y-2.5">
                {round.wires.map((wire) => (
                  <Wire
                    key={`${round.roundNumber}-${wire.index}`}
                    wire={wire}
                    disabled={!isPlaying}
                    canCut={isMyTurn}
                    onCut={onCutWire}
                    revealCorrect={room.status === 'round_result'}
                  />
                ))}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Round Result Panel */}
          {room.status === 'round_result' && (
            <RoundTransition
              room={room}
              currentPlayerId={currentPlayerId}
              isHost={isHost}
              onAdvanceRound={onAdvanceRound}
              playClick={playClick}
            />
          )}
        </div>

        {/* Bottom muted hazard strip */}
        <div className="h-2 w-full hazard-stripes-muted border-t-2 border-[#121316]" />
      </div>
    </div>
  );
};
