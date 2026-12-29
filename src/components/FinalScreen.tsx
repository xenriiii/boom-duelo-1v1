import React from 'react';
import { Award, Flame, Home, RotateCcw, Scissors, ShieldCheck, Zap } from 'lucide-react';
import type { RoomState } from '../types/game';
import { Avatar } from './Avatar';
import { InkStamp, ScrewHead } from './Icons';
import { TactileButton } from './TactileButton';

export interface FinalScreenProps {
  room: RoomState;
  currentPlayerId: string;
  onRematch: () => void;
  onLeave: () => void;
  playClick: () => void;
}

export const FinalScreen: React.FC<FinalScreenProps> = ({
  room,
  currentPlayerId,
  onRematch,
  onLeave,
  playClick,
}) => {
  const isHost = room.hostId === currentPlayerId;
  const players = room.playerOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const sorted = [...players].sort((a, b) => b.score - a.score);
  const topPlayer = sorted[0];
  const secondPlayer = sorted[1];
  const isTie = Boolean(topPlayer && secondPlayer && topPlayer.score === secondPlayer.score);
  const youWon = !isTie && topPlayer?.id === currentPlayerId;

  let bannerTitle = 'Empate técnico';
  let bannerSubtitle = 'Ninguno ha querido soltar los alicates. Toca desempate.';
  let stampLabel = 'EMPATE';
  let stampVariant: 'safe' | 'detonated' = 'safe';

  if (!isTie && topPlayer) {
    bannerTitle = youWon ? '¡Victoria de artificiero!' : `Gana ${topPlayer.name}`;
    bannerSubtitle = youWon
      ? 'Has salido del taller con las manos intactas y el marcador a favor.'
      : 'Esta vez te ha tocado barrer la pólvora. Pide revancha.';
    stampLabel = youWon ? 'CAMPEÓN' : 'FIN DEL DUELO';
    stampVariant = youWon ? 'safe' : 'detonated';
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-2xl panel-bevel rounded-[8px] overflow-hidden relative">
        <div className="h-3 w-full hazard-stripes border-b-2 border-[#121316]" />

        <ScrewHead className="absolute top-5 left-3" rotation={30} />
        <ScrewHead className="absolute top-5 right-3" rotation={120} />
        <ScrewHead className="absolute bottom-3 left-3" rotation={80} />
        <ScrewHead className="absolute bottom-3 right-3" rotation={160} />

        <div className="px-5 sm:px-8 pt-7 pb-8 space-y-6">
          {/* Winner Banner */}
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[3px] bg-[#16171A] border border-[#32353D]">
              <Award className="w-4 h-4 text-wireMustard" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                INFORME FINAL // {room.config.totalBombs} BOMBAS
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl uppercase tracking-wide text-cream leading-tight">
              {bannerTitle}
            </h1>

            <p className="text-sm text-muted max-w-md">{bannerSubtitle}</p>

            <div className="pt-1">
              <InkStamp variant={stampVariant} label={stampLabel} className="text-sm px-3.5 py-1" />
            </div>
          </div>

          {/* Side-by-Side Stat Dossier */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {players.map((player) => {
              const isWinner = !isTie && topPlayer?.id === player.id;
              const isYou = player.id === currentPlayerId;

              return (
                <div
                  key={player.id}
                  className={`rounded-[6px] p-4 border-2 space-y-4 ${
                    isWinner
                      ? 'bg-[#282B31] border-wireMustard'
                      : 'bg-[#1D1F24] border-[#111215]'
                  }`}
                >
                  {/* Player Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        shape={player.avatarShape}
                        color={player.avatarColor}
                        size="md"
                        connected={player.connected}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-base text-cream truncate">
                            {player.name}
                          </span>
                          {isYou && (
                            <span className="font-mono text-[9px] px-1.5 py-0.5 rounded-[3px] bg-safety/20 text-safety border border-safety/40 shrink-0">
                              TÚ
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                          {isWinner ? 'GANADOR' : isTie ? 'EMPATE' : 'FINALISTA'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Final Score LED Box */}
                  <div className="panel-recessed rounded-[5px] py-2.5 px-3 flex items-baseline justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                      PUNTUACIÓN
                    </span>
                    <span
                      className={`font-mono font-bold text-2xl tabular-nums ${
                        isWinner ? 'led-text-amber' : 'text-cream'
                      }`}
                    >
                      {player.score}
                    </span>
                  </div>

                  {/* Dossier Stats */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-[#2C2F38]">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <Scissors className="w-3.5 h-3.5 text-wireGreen" />
                        Cables seguros cortados
                      </span>
                      <span className="font-mono font-bold text-cream tabular-nums">
                        {player.safeCuts}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-[#2C2F38]">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <ShieldCheck className="w-3.5 h-3.5 text-safety" />
                        Bombas desactivadas
                      </span>
                      <span className="font-mono font-bold text-cream tabular-nums">
                        {player.defusals}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-[#2C2F38]">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <Flame className="w-3.5 h-3.5 text-wireRed" />
                        Bombas explotadas
                      </span>
                      <span className="font-mono font-bold text-cream tabular-nums">
                        {player.explosions}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1">
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        <Zap className="w-3.5 h-3.5 text-wireMustard" />
                        Mejor racha
                      </span>
                      <span className="font-mono font-bold text-wireMustard tabular-nums">
                        {player.maxStreak ?? 0}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            {isHost ? (
              <TactileButton
                variant="primary"
                size="lg"
                fullWidth
                playClick={playClick}
                onClick={onRematch}
              >
                <RotateCcw className="w-5 h-5" />
                Revancha
              </TactileButton>
            ) : (
              <div className="flex-1 panel-recessed rounded-[5px] py-3 px-4 text-center">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                  Esperando a que el anfitrión lance la revancha...
                </p>
              </div>
            )}

            <TactileButton
              variant="secondary"
              size="lg"
              playClick={playClick}
              onClick={onLeave}
              className="sm:w-auto w-full shrink-0"
            >
              <Home className="w-4 h-4" />
              Salir al Inicio
            </TactileButton>
          </div>
        </div>
      </div>
    </div>
  );
};
