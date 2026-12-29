import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Plus,
  Radio,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import { BombCaseLogo, ScrewHead } from './Icons';
import { TactileButton } from './TactileButton';

export interface LobbyProps {
  initialRoomCode?: string;
  onCreateRoom: (playerName: string) => Promise<void>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  isFirebaseConfigured: boolean;
  playClick: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  initialRoomCode = '',
  onCreateRoom,
  onJoinRoom,
  loading,
  error,
  isFirebaseConfigured,
  playClick,
}) => {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('boom_player_name') || '';
    } catch {
      return '';
    }
  });
  const [roomCode, setRoomCode] = useState<string>(initialRoomCode.toUpperCase());
  const [localError, setLocalError] = useState<string | null>(null);
  const [showManual, setShowManual] = useState<boolean>(false);

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode]);

  const persistName = (trimmed: string) => {
    try {
      localStorage.setItem('boom_player_name', trimmed);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCreate = async () => {
    const trimmed = playerName.trim();
    if (!trimmed) {
      setLocalError('Pon tu nombre de artificiero antes de abrir maletín.');
      return;
    }
    setLocalError(null);
    persistName(trimmed);
    await onCreateRoom(trimmed);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const trimmedCode = roomCode.trim().toUpperCase();
    if (!trimmedName) {
      setLocalError('Escribe tu apodo para entrar en la sala.');
      return;
    }
    if (trimmedCode.length < 4) {
      setLocalError('Introduce un código de sala válido.');
      return;
    }
    setLocalError(null);
    persistName(trimmedName);
    await onJoinRoom(trimmedCode, trimmedName);
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-lg panel-bevel rounded-[8px] overflow-hidden relative">
        {/* Top hazard trim */}
        <div className="h-3 w-full hazard-stripes border-b-2 border-[#121316]" />

        {/* Corner screws */}
        <ScrewHead className="absolute top-5 left-3" rotation={25} />
        <ScrewHead className="absolute top-5 right-3" rotation={110} />
        <ScrewHead className="absolute bottom-3 left-3" rotation={75} />
        <ScrewHead className="absolute bottom-3 right-3" rotation={145} />

        <div className="px-6 sm:px-8 pt-7 pb-8">
          {/* Header / Brand Plate */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-[3px] bg-[#16171A] border border-[#343740] mb-3">
              <Radio className="w-3.5 h-3.5 text-safety" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                UNIDAD DE DESACTIVACIÓN // 1V1
              </span>
            </div>

            <div className="flex items-center justify-center gap-3 mb-2">
              <BombCaseLogo className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
              <div className="text-left">
                <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-cream leading-none">
                  ¡BOOM!
                </h1>
                <p className="font-display text-sm sm:text-base tracking-[0.18em] text-safety uppercase mt-0.5">
                  DUELO 1v1
                </p>
              </div>
            </div>

            <p className="text-sm text-muted max-w-sm mt-1">
              Cortar cables nunca fue tan tenso. Cinco respuestas son falsas y seguras; una es la
              correcta y hace saltar todo por los aires.
            </p>
          </div>

          {/* Connection mode indicator */}
          {!isFirebaseConfigured && (
            <div className="mb-5 px-3 py-2 rounded-[5px] bg-[#18221F] border border-wireGreen/50 flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-2 font-mono uppercase tracking-wider text-wireGreen">
                <span className="w-2 h-2 rounded-full bg-wireGreen animate-pulse" />
                SERVIDOR EN TIEMPO REAL ACTIVO
              </span>
              <span className="font-mono text-[10px] text-muted">SIN REGISTRO</span>
            </div>
          )}

          {/* Error plate */}
          {displayError && (
            <div
              role="alert"
              className="mb-5 px-3.5 py-2.5 rounded-[5px] bg-[#2B1416] border-2 border-wireRed text-xs text-cream flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-wireRed shrink-0" />
              <span>{displayError}</span>
            </div>
          )}

          {/* Nickname Field */}
          <div className="mb-6">
            <label
              htmlFor="player-name"
              className="block font-mono text-[11px] uppercase tracking-[0.16em] text-muted mb-1.5"
            >
              Tu apodo de artificiero
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => {
                setPlayerName(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="Ej. El Cirujano"
              autoComplete="nickname"
              className="w-full px-3.5 py-3 rounded-[5px] panel-recessed text-cream placeholder:text-muted/45 font-sans font-semibold text-base focus:outline-none focus:border-safety transition-colors"
            />
          </div>

          {/* Create Room Section */}
          <div className="mb-6">
            <TactileButton
              variant="primary"
              size="lg"
              fullWidth
              disabled={loading}
              playClick={playClick}
              onClick={handleCreate}
            >
              <Plus className="w-5 h-5" />
              {loading ? 'Montando maletín...' : 'Crear Sala'}
            </TactileButton>
          </div>

          {/* Divider */}
          <div className="relative flex items-center justify-center my-6">
            <div className="w-full border-t-2 border-dashed border-[#363942]" />
            <span className="px-3 bg-panel font-mono text-[10px] uppercase tracking-[0.22em] text-muted shrink-0">
              O ENTRA CON CÓDIGO
            </span>
            <div className="w-full border-t-2 border-dashed border-[#363942]" />
          </div>

          {/* Join Room Section */}
          <form onSubmit={handleJoin} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="room-code"
                type="text"
                maxLength={6}
                value={roomCode}
                onChange={(e) => {
                  setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                  if (localError) setLocalError(null);
                }}
                placeholder="CÓDIGO"
                aria-label="Código de sala"
                className="flex-1 px-3.5 py-3 rounded-[5px] panel-recessed font-mono font-bold text-lg tracking-[0.28em] uppercase text-center text-cream placeholder:text-muted/40 focus:outline-none focus:border-safety transition-colors"
              />
              <TactileButton
                type="submit"
                variant="secondary"
                size="lg"
                disabled={loading}
                playClick={playClick}
                className="sm:w-auto w-full"
              >
                Unirse
                <ArrowRight className="w-4 h-4" />
              </TactileButton>
            </div>
          </form>

          {/* Instructions / Manual de Artificiero */}
          <div className="mt-7 pt-5 border-t border-[#32353C]">
            <button
              type="button"
              onClick={() => {
                playClick();
                setShowManual((prev) => !prev);
              }}
              aria-expanded={showManual}
              className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#1C1E22] hover:bg-[#22252A] border border-[#363942] flex items-center justify-between gap-2 transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-cream font-bold">
                <BookOpen className="w-4 h-4 text-safety" />
                Instrucciones // Manual de Artificiero
              </span>
              {showManual ? (
                <ChevronUp className="w-4 h-4 text-muted" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted" />
              )}
            </button>

            {showManual && (
              <div className="mt-3 p-4 rounded-[5px] panel-recessed space-y-3 text-xs leading-relaxed text-cream/90">
                <div className="flex items-start gap-2.5">
                  <Scissors className="w-4 h-4 text-wireGreen shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">Corta las falsas:</strong> Cada bomba tiene 6
                    cables. <span className="text-wireGreen font-semibold">5 son falsos</span>{' '}
                    (seguros) y <span className="text-wireRed font-semibold">1 es el verdadero</span>{' '}
                    (detona la bomba). Por turnos, corta un cable que creas que es falso.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-wireMustard shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">Bote y desactivación:</strong> Cada cable seguro
                    suma <span className="font-mono text-cream">+100 pts</span> al bote (×1 Fácil,
                    ×1.5 Medio, ×2 Difícil) y pasa el turno. Quien corte el{' '}
                    <span className="text-wireGreen font-semibold">último cable falso</span>{' '}
                    desactiva la bomba y se lleva el bote completo{' '}
                    <span className="font-mono text-wireGreen">+300 pts</span>.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <Zap className="w-4 h-4 text-wireRed shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">¡BOOM! o sin tiempo:</strong> Si cortas el cable
                    verdadero o el reloj llega a <span className="font-mono text-wireRed">00:00</span>
                    , te explota en la cara y tu rival se queda el bote{' '}
                    <span className="font-mono text-safety">+200 pts</span>.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-wireMustard shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">5 Módulos Especiales:</strong>{' '}
                    <em>Doble Detonador</em> (un cable con pico de 999V al inicio, ×2),{' '}
                    <em>Express</em> (mitad de tiempo, ×1.5), <em>Cortocircuito</em> (etiquetas se
                    apagan a los 5s, ×1.5), <em>Bomba de Apuesta</em> (apuesta puntos al bote) y{' '}
                    <em>Dorada Final</em> (última ronda ×2).
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <Wrench className="w-4 h-4 text-wireGreen shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">Caja de Gadgets (Buckshot Roulette):</strong>{' '}
                    <em>Cortacables Remoto</em> (descarta un falso), <em>Gancho Adrenalina</em>{' '}
                    (roba y usa un gadget rival), <em>Fusible Escudo</em> (absorbe una explosión),{' '}
                    <em>Doble o Nada</em> (×2 riesgo/premio) y <em>Esposas</em> (repites turno si
                    aciertas).
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <Flame className="w-4 h-4 text-safety shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">Sangre Fría y Walkie-Talkie:</strong> Encadena
                    cortes seguros para subir tu multiplicador de racha (×1.2 / ×1.5 / ×2.0) y usa
                    el <em>Walkie-Talkie</em> para meter presión psicológica mientras ves sobre qué
                    cable duda tu rival.
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-safety shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-cream">Cómo invitar:</strong> Pulsa{' '}
                    <em>Crear Sala</em>, copia el enlace o el código de 4 letras y mándaselo a tu
                    rival por WhatsApp o Discord. En cuanto entre, elige las bombas y dadle caña.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-muted/80">
              <span>5 CABLES FALSOS = A SALVO</span>
              <span>1 CABLE CORRECTO = BOOM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
