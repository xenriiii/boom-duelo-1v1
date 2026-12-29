import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Coins,
  Flame,
  Link2,
  LogOut,
  Shield,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  BOMB_MODIFIER_META,
  DIFFICULTY_LABELS,
  getStreakMultiplier,
  type BombModifier,
  type GadgetType,
  type Player,
  type RoomState,
} from '../types/game';
import { getServerNow } from '../lib/firebase';
import { Avatar } from './Avatar';
import { BettingPanel } from './BettingPanel';
import { BombIntroCinematic } from './BombIntroCinematic';
import { GadgetTray } from './GadgetTray';
import { ScrewHead } from './Icons';
import { LedTimer } from './LedTimer';
import { RoundTransition } from './RoundTransition';
import { TactileButton } from './TactileButton';
import { WalkieTalkie } from './WalkieTalkie';
import { Wire } from './Wire';

export interface BombBoardProps {
  room: RoomState;
  currentPlayerId: string;
  secondsLeft: number;
  isUrgent: boolean;
  isRivalDisconnected: boolean;
  onCutWire: (index: number) => void;
  onAdvanceRound: () => void;
  onUseGadget: (gadget: GadgetType, targetGadgetIndex?: number) => void;
  onPlaceBet: (amount: number) => void;
  onHoverWire: (wireIndex: number | null) => void;
  onSendTaunt: (text: string) => void;
  onLeave: () => void;
  playClick: () => void;
}

const YOUR_TURN_PHRASES = [
  'Sujeta el café, te toca',
  'A ver quién suda antes',
  'Pulso firme, corta un cable falso',
  'Tu turno: no toques la correcta',
];

const MODIFIER_CHROME: Record<
  BombModifier,
  {
    caseBorder: string;
    topStrip: string;
    plateBg: string;
    badge: string;
  }
> = {
  standard: {
    caseBorder: '',
    topStrip: 'hazard-stripes',
    plateBg: 'bg-[#1C1E23] border-[#111215]',
    badge: 'bg-[#292C33] text-muted border-[#111215]',
  },
  double_detonator: {
    caseBorder: 'ring-2 ring-wireRed/60',
    topStrip: 'bg-gradient-to-r from-[#8E1919] via-wireRed to-[#8E1919]',
    plateBg: 'bg-[#241618] border-wireRed/80',
    badge: 'bg-wireRed/25 text-[#FF8A8A] border-wireRed/70',
  },
  express: {
    caseBorder: 'ring-1 ring-safety/60',
    topStrip: 'hazard-stripes',
    plateBg: 'bg-[#241C16] border-safety/80',
    badge: 'bg-safety/25 text-[#FFB074] border-safety/70',
  },
  blackout: {
    caseBorder: 'ring-1 ring-wireMustard/50',
    topStrip: 'bg-gradient-to-r from-[#1A1B1E] via-[#E09F3E] to-[#1A1B1E]',
    plateBg: 'bg-[#1E1C16] border-wireMustard/75',
    badge: 'bg-wireMustard/20 text-wireMustard border-wireMustard/60',
  },
  betting: {
    caseBorder: 'ring-1 ring-wireMustard/60',
    topStrip: 'bg-gradient-to-r from-[#855817] via-wireMustard to-[#855817]',
    plateBg: 'bg-[#231E15] border-wireMustard/80',
    badge: 'bg-wireMustard/25 text-[#F4C97A] border-wireMustard/70',
  },
  golden_final: {
    caseBorder: 'ring-2 ring-[#F4C97A]/80 shadow-[0_0_28px_rgba(224,159,62,0.22)]',
    topStrip: 'bg-gradient-to-r from-[#855817] via-[#F4C97A] to-[#855817]',
    plateBg: 'bg-gradient-to-r from-[#262014] via-[#2E2616] to-[#262014] border-[#E09F3E]',
    badge: 'bg-[#E09F3E]/30 text-[#FDE68A] border-[#F4C97A]',
  },
};

export const BombBoard: React.FC<BombBoardProps> = ({
  room,
  currentPlayerId,
  secondsLeft,
  isUrgent,
  isRivalDisconnected,
  onCutWire,
  onAdvanceRound,
  onUseGadget,
  onPlaceBet,
  onHoverWire,
  onSendTaunt,
  onLeave,
  playClick,
}) => {
  const round = room.currentRound;
  const [fxState, setFxState] = useState<'none' | 'explode' | 'defuse'>('none');
  const [now, setNow] = useState<number>(() => getServerNow());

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

  // 100ms ticker for intro cinematic, betting transition, 999V flash, and blackout memory bar
  useEffect(() => {
    if (room.status !== 'playing' || !round || round.outcome !== 'playing') {
      setNow(getServerNow());
      return;
    }

    setNow(getServerNow());
    const id = window.setInterval(() => {
      setNow(getServerNow());
    }, 100);
    return () => window.clearInterval(id);
  }, [room.status, round?.roundNumber, round?.outcome]);

  if (!round) return null;

  const isHost = room.hostId === currentPlayerId;
  const isPlaying = room.status === 'playing' && round.outcome === 'playing';
  const isInIntro = isPlaying && now < round.introEndsAt;
  const isInBetting = isPlaying && !isInIntro && Boolean(round.bettingPhase?.active);
  const isLiveAction = isPlaying && !isInIntro && !isInBetting;
  const isMyTurn = isLiveAction && round.activePlayerId === currentPlayerId;

  const orderedPlayers = room.playerOrder
    .map((id) => room.players[id])
    .filter((p): p is Player => Boolean(p));

  const myPlayer = room.players[currentPlayerId] ?? null;
  const rivalPlayer = orderedPlayers.find((p) => p.id !== currentPlayerId) ?? null;
  const activePlayer = room.players[round.activePlayerId];

  const cutCount = round.wires.filter((w) => w.cut).length;
  const uncutWiresCount = round.wires.length - cutCount;
  const turnPhrase =
    YOUR_TURN_PHRASES[(round.roundNumber + cutCount) % YOUR_TURN_PHRASES.length];

  const moduleSerial = `MOD-${String(round.roundNumber).padStart(2, '0')}`;
  const difficultyLabel = DIFFICULTY_LABELS[round.difficulty].toUpperCase();
  const modifierMeta = BOMB_MODIFIER_META[round.modifier];
  const chrome = MODIFIER_CHROME[round.modifier];

  // Double Detonator 999V flash (first 2.6s after intro)
  const showOverloadFlash =
    isLiveAction &&
    round.modifier === 'double_detonator' &&
    now >= round.introEndsAt &&
    now < round.introEndsAt + 2600;

  // Blackout Cortocircuito stage
  let blackoutStage: 'visible' | 'flicker' | 'hidden' = 'visible';
  let blackoutRemainingMs = 5000;
  if (round.modifier === 'blackout' && room.status !== 'round_result' && isLiveAction) {
    const elapsed = Math.max(0, now - round.roundStartedAt);
    blackoutRemainingMs = Math.max(0, 5000 - elapsed);
    if (elapsed >= 5000) {
      blackoutStage = 'hidden';
    } else if (elapsed >= 3500) {
      blackoutStage = 'flicker';
    }
  }

  const shieldActiveForMe = round.shieldActiveFor === currentPlayerId;
  const rivalHandcuffed = Boolean(rivalPlayer && round.handcuffedPlayerId === rivalPlayer.id);

  const hasActiveStatusEffects =
    isLiveAction &&
    (round.doubleOrNothingActive || Boolean(round.shieldActiveFor) || Boolean(round.handcuffedPlayerId));

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-3 sm:px-5 py-5 sm:py-7 relative overflow-hidden">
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
          chrome.caseBorder
        } ${fxState === 'explode' ? 'animate-screen-shake' : ''}`}
      >
        {/* Top modifier trim */}
        <div className={`h-3 w-full border-b-2 border-[#121316] ${chrome.topStrip}`} />

        {/* 4 Corner Rivets / Screws */}
        <ScrewHead className="absolute top-5 left-2.5 sm:left-3 z-10" rotation={20} />
        <ScrewHead className="absolute top-5 right-2.5 sm:right-3 z-10" rotation={115} />
        <ScrewHead className="absolute bottom-2.5 left-2.5 sm:left-3 z-10" rotation={65} />
        <ScrewHead className="absolute bottom-2.5 right-2.5 sm:right-3 z-10" rotation={150} />

        <div className="px-4 sm:px-7 pt-5 pb-6 space-y-3.5">
          {/* Compact 1v1 Scoreboard Header with Medidor de Sangre Fría (Racha) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pr-10 sm:pr-0">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {orderedPlayers.map((player) => {
                const isTurn = isLiveAction && round.activePlayerId === player.id;
                const isYou = player.id === currentPlayerId;
                const streak = player.streak ?? 0;
                const streakMult = getStreakMultiplier(streak);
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
                        <span className="font-sans font-bold text-xs sm:text-sm text-cream truncate max-w-[80px] sm:max-w-[110px]">
                          {player.name}
                        </span>
                        {isYou && (
                          <span className="font-mono text-[9px] text-safety uppercase">
                            (TÚ)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono font-bold text-xs text-wireMustard leading-none tabular-nums">
                          {player.score} PTS
                        </span>
                        {streak >= 2 && (
                          <span
                            title={`Sangre fría: racha de ${streak} cortes seguros (x${streakMult})`}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] font-mono text-[9px] font-bold leading-none border ${
                              streakMult >= 2
                                ? 'bg-wireRed/25 text-[#FF9B9B] border-wireRed/70'
                                : streakMult >= 1.5
                                  ? 'bg-safety/25 text-[#FFB074] border-safety/70'
                                  : 'bg-wireMustard/20 text-wireMustard border-wireMustard/60'
                            }`}
                          >
                            <Flame className="w-2.5 h-2.5 fill-current" />
                            {streak} · x{streakMult}
                          </span>
                        )}
                      </div>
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

          {/* Riveted Serial Plate + Modifier Badge + Timer + Pot */}
          <div
            className={`rounded-[6px] border-2 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3 ${chrome.plateBg}`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-[3px] bg-[#292C33] border border-[#111215]">
                  <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-[0.14em] text-cream uppercase">
                    {moduleSerial} // {difficultyLabel}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-[3px] border font-mono text-[10px] font-bold uppercase tracking-[0.12em] ${chrome.badge}`}
                >
                  {modifierMeta.shortLabel}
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
              <LedTimer secondsLeft={secondsLeft} isUrgent={isUrgent} active={isLiveAction} />
            </div>
          </div>

          {/* Active Turn Indicator Bar */}
          {isLiveAction && (
            <div
              className={`rounded-[5px] px-3.5 py-2 border-2 flex items-center justify-between gap-2 ${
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

          {/* Active Gadget Effects Strip */}
          {hasActiveStatusEffects && (
            <div className="flex flex-wrap items-center gap-2">
              {round.doubleOrNothingActive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-wireRed/20 border border-wireRed/70 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF9B9B]">
                  <Zap className="w-3 h-3" />
                  DOBLE O NADA ACTIVO (×2)
                </span>
              )}
              {round.shieldActiveFor && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-wireGreen/20 border border-wireGreen/70 font-mono text-[10px] font-bold uppercase tracking-wider text-wireGreen">
                  <Shield className="w-3 h-3" />
                  FUSIBLE ESCUDO:{' '}
                  {round.shieldActiveFor === currentPlayerId
                    ? 'TÚ'
                    : room.players[round.shieldActiveFor]?.name ?? 'RIVAL'}
                </span>
              )}
              {round.handcuffedPlayerId && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-wireMustard/20 border border-wireMustard/70 font-mono text-[10px] font-bold uppercase tracking-wider text-wireMustard">
                  <Link2 className="w-3 h-3" />
                  ESPOSADO:{' '}
                  {round.handcuffedPlayerId === currentPlayerId
                    ? 'TÚ'
                    : room.players[round.handcuffedPlayerId]?.name ?? 'RIVAL'}
                </span>
              )}
            </div>
          )}

          {/* Module Cartridge Swap Container */}
          <AnimatePresence mode="wait">
            {isInIntro ? (
              <motion.div
                key={`intro-${round.roundNumber}`}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
              >
                <BombIntroCinematic
                  modifier={round.modifier}
                  roundNumber={round.roundNumber}
                  totalBombs={room.config.totalBombs}
                  supplyDropNotice={round.supplyDropNotice}
                />
              </motion.div>
            ) : isInBetting && myPlayer ? (
              <motion.div
                key={`betting-${round.roundNumber}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <BettingPanel
                  round={round}
                  myPlayer={myPlayer}
                  rivalPlayer={rivalPlayer}
                  onPlaceBet={onPlaceBet}
                  playClick={playClick}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`play-${round.roundNumber}`}
                initial={{ opacity: 0, y: 16, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -16, scale: 0.985 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                {/* Blackout Cortocircuito Voltage / Memory Bar */}
                {round.modifier === 'blackout' && isLiveAction && (
                  <div className="rounded-[5px] bg-[#16171A] border border-wireMustard/60 px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                      <span className="inline-flex items-center gap-1.5 text-wireMustard font-bold">
                        <Zap className="w-3.5 h-3.5" />
                        {blackoutStage === 'hidden'
                          ? 'APAGÓN ACTIVO // CORTA DE MEMORIA'
                          : blackoutStage === 'flicker'
                            ? 'TENSIÓN INESTABLE // ¡MEMORIZA!'
                            : 'RESERVA DE VOLTAJE // MEMORIZA LOS CABLES'}
                      </span>
                      <span className="text-cream tabular-nums font-bold">
                        {(blackoutRemainingMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#262830] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-100 ${
                          blackoutStage === 'hidden'
                            ? 'bg-wireRed'
                            : blackoutStage === 'flicker'
                              ? 'bg-safety animate-pulse'
                              : 'bg-wireMustard'
                        }`}
                        style={{ width: `${Math.min(100, (blackoutRemainingMs / 5000) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Question Plate */}
                <div className="rounded-[6px] bg-panelBeige text-[#16171A] border-2 border-[#0E0F12] px-4 py-3.5 sm:px-5 sm:py-4 shadow-tactileSm relative">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#4E4A42]">
                      ENUNCIADO DEL MÓDULO
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-wireRed">
                      <AlertTriangle className="w-3 h-3" />
                      {round.modifier === 'double_detonator'
                        ? 'EVITA CORRECTA Y 999V'
                        : 'EVITA LA CORRECTA'}
                    </span>
                  </div>
                  <p className="font-sans font-extrabold text-sm sm:text-base leading-snug text-[#141518]">
                    {round.question}
                  </p>
                </div>

                {/* 6 Physical Wires */}
                <div className="space-y-2">
                  {round.wires.map((wire) => (
                    <Wire
                      key={`${round.roundNumber}-${wire.index}`}
                      wire={wire}
                      disabled={!isLiveAction}
                      canCut={isMyTurn}
                      onCut={onCutWire}
                      revealCorrect={room.status === 'round_result'}
                      isRivalHovering={!isMyTurn && isLiveAction && round.hoverWireIndex === wire.index}
                      onHoverChange={(hovering) =>
                        onHoverWire(hovering ? wire.index : null)
                      }
                      blackoutStage={blackoutStage}
                      showOverloadFlash={showOverloadFlash}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Buckshot-style Gadget Tray */}
          {room.config.gadgetsEnabled && myPlayer && isLiveAction && (
            <GadgetTray
              myPlayer={myPlayer}
              rivalPlayer={rivalPlayer}
              isMyTurn={isMyTurn}
              canUseGadgets={isLiveAction}
              uncutWiresCount={uncutWiresCount}
              doubleOrNothingActive={round.doubleOrNothingActive}
              shieldActiveForMe={shieldActiveForMe}
              rivalHandcuffed={rivalHandcuffed}
              onUseGadget={onUseGadget}
              playClick={playClick}
            />
          )}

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

          {/* Walkie-Talkie Taunts */}
          {(room.status === 'playing' || room.status === 'round_result') && (
            <WalkieTalkie
              lastTaunt={room.lastTaunt}
              currentPlayerId={currentPlayerId}
              onSendTaunt={onSendTaunt}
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
