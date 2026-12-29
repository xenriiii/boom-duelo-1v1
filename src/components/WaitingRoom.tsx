import React, { useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  BOMB_COUNT_OPTIONS,
  CATEGORIES,
  DIFFICULTY_LABELS,
  TURN_SECONDS_OPTIONS,
  type RoomConfig,
  type RoomDifficulty,
  type RoomState,
} from '../types/game';
import { Avatar } from './Avatar';
import { ScrewHead } from './Icons';
import { TactileButton } from './TactileButton';

export interface WaitingRoomProps {
  room: RoomState;
  currentPlayerId: string;
  onUpdateConfig: (config: Partial<RoomConfig>) => void;
  onStartGame: () => void;
  onLeave: () => void;
  playClick: () => void;
}

const DIFFICULTIES: RoomDifficulty[] = ['facil', 'medio', 'dificil', 'mixto'];

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  room,
  currentPlayerId,
  onUpdateConfig,
  onStartGame,
  onLeave,
  playClick,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = room.hostId === currentPlayerId;
  const orderedPlayers = room.playerOrder
    .map((id) => room.players[id])
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const canStart = isHost && orderedPlayers.length >= 2;

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for older mobile browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    if (which === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleCopyCode = () => {
    copyText(room.code, 'code');
  };

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?sala=${room.code}`;
    copyText(shareUrl, 'link');
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-2xl panel-bevel rounded-[8px] overflow-hidden relative">
        <div className="h-3 w-full hazard-stripes border-b-2 border-[#121316]" />

        <ScrewHead className="absolute top-5 left-3" rotation={15} />
        <ScrewHead className="absolute top-5 right-3" rotation={105} />
        <ScrewHead className="absolute bottom-3 left-3" rotation={60} />
        <ScrewHead className="absolute bottom-3 right-3" rotation={140} />

        <div className="px-5 sm:px-8 pt-6 pb-7 space-y-6">
          {/* Top bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pr-10 sm:pr-0">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                SALA DE PREPARACIÓN
              </p>
              <h2 className="font-display text-xl sm:text-2xl uppercase tracking-wide text-cream">
                Prepara el maletín
              </h2>
            </div>

            <TactileButton
              variant="ghost"
              size="sm"
              playClick={playClick}
              onClick={onLeave}
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </TactileButton>
          </div>

          {/* Room Code LED Display + Copy Controls */}
          <div className="panel-recessed rounded-[6px] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left">
              <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-muted mb-1">
                CÓDIGO DE SALA
              </span>
              <div className="font-mono font-bold text-3xl sm:text-4xl tracking-[0.28em] led-text-amber select-all">
                {room.code}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <TactileButton
                variant={copiedCode ? 'success' : 'secondary'}
                size="sm"
                playClick={playClick}
                onClick={handleCopyCode}
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedCode ? 'Copiado' : 'Copiar código'}
              </TactileButton>

              <TactileButton
                variant={copiedLink ? 'success' : 'secondary'}
                size="sm"
                playClick={playClick}
                onClick={handleCopyLink}
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                {copiedLink ? 'Copiado' : 'Copiar enlace'}
              </TactileButton>
            </div>
          </div>

          {/* 2-Slot Player Roster */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Users className="w-4 h-4 text-safety" />
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                Artificieros ({orderedPlayers.length}/2)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1].map((slotIndex) => {
                const player = orderedPlayers[slotIndex];
                if (!player) {
                  return (
                    <div
                      key={`empty-${slotIndex}`}
                      className="rounded-[6px] panel-recessed border-dashed border-[#3B3F4A] p-3.5 flex items-center gap-3"
                    >
                      <div className="w-11 h-11 rounded-[5px] bg-[#1C1E23] border-2 border-[#2A2D35] flex items-center justify-center shrink-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-safety animate-pulse" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm uppercase tracking-wide text-muted">
                          Esperando rival...
                        </p>
                        <p className="font-mono text-[10px] text-muted/65 uppercase tracking-wider">
                          Comparte el código o enlace
                        </p>
                      </div>
                    </div>
                  );
                }

                const isYou = player.id === currentPlayerId;
                return (
                  <div
                    key={player.id}
                    className={`rounded-[6px] p-3.5 border-2 flex items-center gap-3 ${
                      isYou
                        ? 'bg-[#2B2E35] border-safety/70'
                        : 'bg-[#202227] border-[#121316]'
                    }`}
                  >
                    <Avatar
                      shape={player.avatarShape}
                      color={player.avatarColor}
                      size="md"
                      connected={player.connected}
                      showConnectionDot
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm sm:text-base text-cream truncate">
                          {player.name}
                        </span>
                        {isYou && (
                          <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded-[3px] bg-safety/20 text-safety border border-safety/40 shrink-0">
                            TÚ
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        {player.isHost ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-wireMustard">
                            <Shield className="w-3 h-3" />
                            ANFITRIÓN
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                            INVITADO
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hardware Selector Switches */}
          <div className="rounded-[6px] bg-[#1D1F24] border-2 border-[#121316] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2E313A]">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-safety" />
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-cream">
                  Panel de Configuración
                </span>
              </div>
              {!isHost && (
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  SOLO ANFITRIÓN
                </span>
              )}
            </div>

            {/* Bomb count */}
            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted mb-2">
                Número de bombas
              </span>
              <div className="grid grid-cols-5 gap-2">
                {BOMB_COUNT_OPTIONS.map((count) => {
                  const active = room.config.totalBombs === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        playClick();
                        onUpdateConfig({ totalBombs: count });
                      }}
                      className={[
                        'py-2 rounded-[4px] border-2 font-mono font-bold text-sm transition-transform duration-75',
                        active
                          ? 'bg-safety text-cream border-[#121316] shadow-tactileSm'
                          : 'bg-[#25272C] text-muted border-[#121316] hover:text-cream',
                        !isHost ? 'cursor-default opacity-80' : 'cursor-pointer active:translate-y-[2px]',
                      ].join(' ')}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty & Turn Seconds */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted mb-2">
                  Dificultad
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {DIFFICULTIES.map((diff) => {
                    const active = room.config.difficulty === diff;
                    return (
                      <button
                        key={diff}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          playClick();
                          onUpdateConfig({ difficulty: diff });
                        }}
                        className={[
                          'py-2 px-2 rounded-[4px] border-2 font-mono text-xs uppercase font-bold transition-transform duration-75',
                          active
                            ? 'bg-safety text-cream border-[#121316] shadow-tactileSm'
                            : 'bg-[#25272C] text-muted border-[#121316] hover:text-cream',
                          !isHost ? 'cursor-default opacity-80' : 'cursor-pointer active:translate-y-[2px]',
                        ].join(' ')}
                      >
                        {DIFFICULTY_LABELS[diff]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted mb-2">
                  Tiempo por turno
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {TURN_SECONDS_OPTIONS.map((secs) => {
                    const active = room.config.turnSeconds === secs;
                    return (
                      <button
                        key={secs}
                        type="button"
                        disabled={!isHost}
                        onClick={() => {
                          playClick();
                          onUpdateConfig({ turnSeconds: secs });
                        }}
                        className={[
                          'py-2 px-2 rounded-[4px] border-2 font-mono text-xs font-bold transition-transform duration-75',
                          active
                            ? 'bg-safety text-cream border-[#121316] shadow-tactileSm'
                            : 'bg-[#25272C] text-muted border-[#121316] hover:text-cream',
                          !isHost ? 'cursor-default opacity-80' : 'cursor-pointer active:translate-y-[2px]',
                        ].join(' ')}
                      >
                        {secs}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Category */}
            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted mb-2">
                Categoría de preguntas
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CATEGORIES.map((category) => {
                  const active = room.config.category === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        playClick();
                        onUpdateConfig({ category });
                      }}
                      className={[
                        'py-2 px-3 rounded-[4px] border-2 text-left text-xs font-semibold transition-transform duration-75 flex items-center justify-between gap-2',
                        active
                          ? 'bg-safety text-cream border-[#121316] shadow-tactileSm'
                          : 'bg-[#25272C] text-muted border-[#121316] hover:text-cream',
                        !isHost ? 'cursor-default opacity-80' : 'cursor-pointer active:translate-y-[2px]',
                      ].join(' ')}
                    >
                      <span className="truncate">{category}</span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          active ? 'bg-cream' : 'bg-[#121316]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hardware Toggle Switches: Special Bombs & Gadgets */}
            <div className="pt-2 border-t border-[#2E313A] space-y-2.5">
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                Modificadores tácticos
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Módulos Especiales Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={room.config.specialBombsEnabled}
                  disabled={!isHost}
                  onClick={() => {
                    playClick();
                    onUpdateConfig({
                      specialBombsEnabled: !room.config.specialBombsEnabled,
                    });
                  }}
                  className={[
                    'rounded-[5px] border-2 p-3 text-left transition-all duration-100 flex items-start justify-between gap-2.5',
                    room.config.specialBombsEnabled
                      ? 'bg-[#28241C] border-wireMustard/80'
                      : 'bg-[#17181C] border-[#121316]',
                    !isHost
                      ? 'cursor-default opacity-85'
                      : 'cursor-pointer hover:border-wireMustard active:translate-y-[1px]',
                  ].join(' ')}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Sparkles
                        className={`w-3.5 h-3.5 shrink-0 ${
                          room.config.specialBombsEnabled ? 'text-wireMustard' : 'text-muted'
                        }`}
                      />
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-cream">
                        Módulos Especiales
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted">
                      Doble Detonador, Express, Cortocircuito, Apuesta y Dorada Final.
                    </p>
                  </div>

                  {/* Physical Toggle Pill / Guest Status Badge */}
                  {isHost ? (
                    <span
                      className={`shrink-0 mt-0.5 w-11 h-6 rounded-full border-2 border-[#0E0F12] p-0.5 flex items-center transition-colors ${
                        room.config.specialBombsEnabled
                          ? 'bg-wireMustard justify-end'
                          : 'bg-[#25272C] justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-cream border border-[#121316] shadow-sm" />
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-[3px] font-mono text-[10px] font-bold uppercase tracking-wider border ${
                        room.config.specialBombsEnabled
                          ? 'bg-wireMustard/20 text-wireMustard border-wireMustard/60'
                          : 'bg-[#25272C] text-muted border-[#343842]'
                      }`}
                    >
                      {room.config.specialBombsEnabled ? 'ON' : 'OFF'}
                    </span>
                  )}
                </button>

                {/* Caja de Gadgets Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={room.config.gadgetsEnabled}
                  disabled={!isHost}
                  onClick={() => {
                    playClick();
                    onUpdateConfig({
                      gadgetsEnabled: !room.config.gadgetsEnabled,
                    });
                  }}
                  className={[
                    'rounded-[5px] border-2 p-3 text-left transition-all duration-100 flex items-start justify-between gap-2.5',
                    room.config.gadgetsEnabled
                      ? 'bg-[#1D2724] border-wireGreen/80'
                      : 'bg-[#17181C] border-[#121316]',
                    !isHost
                      ? 'cursor-default opacity-85'
                      : 'cursor-pointer hover:border-wireGreen active:translate-y-[1px]',
                  ].join(' ')}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Wrench
                        className={`w-3.5 h-3.5 shrink-0 ${
                          room.config.gadgetsEnabled ? 'text-wireGreen' : 'text-muted'
                        }`}
                      />
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-cream">
                        Caja de Gadgets
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted">
                      Estilo Buckshot Roulette: 2 al inicio + 1 cada 2 rondas.
                    </p>
                  </div>

                  {isHost ? (
                    <span
                      className={`shrink-0 mt-0.5 w-11 h-6 rounded-full border-2 border-[#0E0F12] p-0.5 flex items-center transition-colors ${
                        room.config.gadgetsEnabled
                          ? 'bg-wireGreen justify-end'
                          : 'bg-[#25272C] justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-cream border border-[#121316] shadow-sm" />
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-[3px] font-mono text-[10px] font-bold uppercase tracking-wider border ${
                        room.config.gadgetsEnabled
                          ? 'bg-wireGreen/20 text-wireGreen border-wireGreen/60'
                          : 'bg-[#25272C] text-muted border-[#343842]'
                      }`}
                    >
                      {room.config.gadgetsEnabled ? 'ON' : 'OFF'}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Start Game Action */}
          <div className="pt-1">
            {isHost ? (
              <TactileButton
                variant="primary"
                size="lg"
                fullWidth
                disabled={!canStart}
                playClick={playClick}
                onClick={onStartGame}
              >
                <Play className="w-5 h-5 fill-current" />
                {canStart ? 'Iniciar Partida' : 'Esperando al segundo jugador...'}
              </TactileButton>
            ) : (
              <div className="panel-recessed rounded-[5px] py-3.5 px-4 text-center">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                  Esperando a que el anfitrión pulse el botón de inicio...
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
