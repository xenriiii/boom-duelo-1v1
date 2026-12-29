import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BombBoard } from './components/BombBoard';
import { FinalScreen } from './components/FinalScreen';
import { Lobby } from './components/Lobby';
import { SoundToggle } from './components/SoundToggle';
import { WaitingRoom } from './components/WaitingRoom';
import { useRoom } from './hooks/useRoom';
import { useTimer } from './hooks/useTimer';
import { isFirebaseConfigured } from './lib/firebase';
import {
  advanceToNextRound,
  clearSession,
  createRoom,
  cutWire,
  getStoredSession,
  handleTurnTimeout,
  joinRoom,
  leaveRoom,
  reconnectRoom,
  requestRematch,
  startGame,
  updateRoomConfig,
} from './lib/roomService';
import { soundEngine } from './lib/soundEngine';
import type { RoomConfig } from './types/game';

function getSalaFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('sala') ?? '';
    return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  } catch {
    return '';
  }
}

function syncSalaUrl(code: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('sala', code);
    } else {
      url.searchParams.delete('sala');
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // Ignore history API errors in restricted environments
  }
}

const playClick = () => {
  soundEngine.playClick();
};

export const App: React.FC = () => {
  const [initialRoomCode, setInitialRoomCode] = useState<string>(() => getSalaFromUrl());
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasInitializedEventRef = useRef<boolean>(false);
  const lastEventTimestampRef = useRef<number | null>(null);
  const lastTickKeyRef = useRef<string | null>(null);

  // Automatic session reconnection on mount
  useEffect(() => {
    const urlCode = getSalaFromUrl();
    const session = getStoredSession();

    if (!session) {
      if (urlCode) {
        setInitialRoomCode(urlCode);
      }
      return;
    }

    // If URL explicitly requests a different room than stored session, prioritize the URL param
    if (urlCode && urlCode !== session.roomCode) {
      setInitialRoomCode(urlCode);
      return;
    }

    let cancelled = false;
    setReconnecting(true);

    reconnectRoom(session.roomCode, session.playerId)
      .then((ok) => {
        if (cancelled) return;
        if (ok) {
          setRoomCode(session.roomCode);
          setPlayerId(session.playerId);
        } else if (urlCode) {
          setInitialRoomCode(urlCode);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setReconnecting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep browser URL cleanly synced with active room code
  useEffect(() => {
    if (roomCode) {
      syncSalaUrl(roomCode);
    }
  }, [roomCode]);

  // Reset event tracking whenever we switch rooms
  useEffect(() => {
    hasInitializedEventRef.current = false;
    lastEventTimestampRef.current = null;
    lastTickKeyRef.current = null;
  }, [roomCode]);

  const { room, loading: roomLoading, error: roomError, isRivalDisconnected } = useRoom(
    roomCode,
    playerId
  );

  // If the room disappeared (deleted or invalid), return cleanly to Lobby
  useEffect(() => {
    if (roomCode && !roomLoading && !room && roomError) {
      clearSession();
      setRoomCode(null);
      setPlayerId(null);
      setActionError(roomError);
      syncSalaUrl(null);
    }
  }, [roomCode, roomLoading, room, roomError]);

  const activeRound = room?.currentRound ?? null;
  const timerActive =
    room?.status === 'playing' &&
    Boolean(activeRound) &&
    activeRound?.outcome === 'playing';
  const timerDeadline = activeRound?.turnDeadline ?? null;

  const onTurnTimeout = useCallback(() => {
    if (!room?.code || !room.currentRound) return;
    handleTurnTimeout(
      room.code,
      room.currentRound.roundNumber,
      room.currentRound.activePlayerId
    ).catch((err) => {
      console.warn('[App] Error al procesar timeout del turno:', err);
    });
  }, [room?.code, room?.currentRound]);

  const { secondsLeft, isUrgent } = useTimer(timerDeadline, timerActive, onTurnTimeout);

  // Play clock tick sounds during active turns (urgent beep in last 5 seconds)
  useEffect(() => {
    if (!timerActive || !activeRound || secondsLeft <= 0) {
      lastTickKeyRef.current = null;
      return;
    }

    const tickKey = `${activeRound.roundNumber}-${activeRound.turnStartedAt}-${secondsLeft}`;
    if (lastTickKeyRef.current === tickKey) return;
    lastTickKeyRef.current = tickKey;

    if (secondsLeft <= 5) {
      soundEngine.playTick(true);
    } else {
      soundEngine.playTick(false);
    }
  }, [timerActive, activeRound?.roundNumber, activeRound?.turnStartedAt, secondsLeft]);

  // Play synchronized sound effects on room.lastEvent changes (ignoring stale initial event)
  useEffect(() => {
    if (!room) return;

    const event = room.lastEvent;
    if (!hasInitializedEventRef.current) {
      hasInitializedEventRef.current = true;
      lastEventTimestampRef.current = event?.timestamp ?? null;
      return;
    }

    if (!event || event.timestamp === lastEventTimestampRef.current) {
      return;
    }

    lastEventTimestampRef.current = event.timestamp;

    switch (event.type) {
      case 'safe_cut':
        soundEngine.playWireSnip();
        soundEngine.playSafeCut();
        break;
      case 'exploded':
        soundEngine.playWireSnip();
        soundEngine.playExplosion();
        break;
      case 'timeout':
        soundEngine.playExplosion();
        break;
      case 'defused':
        soundEngine.playWireSnip();
        soundEngine.playDefuse();
        break;
      case 'round_start':
        soundEngine.playModuleSwap();
        break;
      case 'game_over':
        soundEngine.playFanfare();
        break;
    }
  }, [room]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) {
      soundEngine.playClick();
    }
  }, []);

  const handleCreateRoom = useCallback(async (playerName: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const result = await createRoom(playerName);
      setRoomCode(result.roomCode);
      setPlayerId(result.playerId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo crear la sala. Inténtalo de nuevo.';
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  }, []);

  const handleJoinRoom = useCallback(async (code: string, playerName: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const result = await joinRoom(code, playerName);
      setRoomCode(result.roomCode);
      setPlayerId(result.playerId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo entrar en la sala. Inténtalo de nuevo.';
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  }, []);

  const handleLeave = useCallback(() => {
    const currentCode = roomCode;
    const currentId = playerId;

    setRoomCode(null);
    setPlayerId(null);
    setActionError(null);
    setInitialRoomCode('');
    syncSalaUrl(null);

    if (currentCode && currentId) {
      leaveRoom(currentCode, currentId).catch((err) => {
        console.warn('[App] Error al salir de la sala:', err);
      });
    } else {
      clearSession();
    }
  }, [roomCode, playerId]);

  const handleUpdateConfig = useCallback(
    (config: Partial<RoomConfig>) => {
      if (!roomCode) return;
      updateRoomConfig(roomCode, config).catch((err) => {
        console.warn('[App] Error al actualizar configuración:', err);
      });
    },
    [roomCode]
  );

  const handleStartGame = useCallback(() => {
    if (!roomCode) return;
    startGame(roomCode).catch((err) => {
      const message =
        err instanceof Error ? err.message : 'No se pudo iniciar la partida.';
      setActionError(message);
    });
  }, [roomCode]);

  const handleCutWire = useCallback(
    (wireIndex: number) => {
      if (!roomCode || !playerId) return;
      cutWire(roomCode, playerId, wireIndex).catch((err) => {
        console.warn('[App] Error al cortar cable:', err);
      });
    },
    [roomCode, playerId]
  );

  const handleAdvanceRound = useCallback(() => {
    if (!roomCode) return;
    advanceToNextRound(roomCode).catch((err) => {
      console.warn('[App] Error al avanzar de ronda:', err);
    });
  }, [roomCode]);

  const handleRematch = useCallback(() => {
    if (!roomCode) return;
    requestRematch(roomCode).catch((err) => {
      console.warn('[App] Error al iniciar revancha:', err);
    });
  }, [roomCode]);

  const renderContent = () => {
    if (reconnecting || (roomCode && roomLoading && !room)) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center px-4">
          <div className="panel-bevel rounded-[8px] px-7 py-6 flex flex-col items-center gap-3 text-center max-w-xs w-full">
            <Loader2 className="w-8 h-8 text-safety animate-spin" />
            <p className="font-display text-base uppercase tracking-wider text-cream">
              {reconnecting ? 'Reconectando a tu sala...' : 'Abriendo maletín...'}
            </p>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted">
              SINCRONIZANDO SEÑAL
            </p>
          </div>
        </div>
      );
    }

    if (!roomCode || !playerId || !room) {
      return (
        <Lobby
          initialRoomCode={initialRoomCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          loading={actionLoading}
          error={actionError}
          isFirebaseConfigured={isFirebaseConfigured}
          playClick={playClick}
        />
      );
    }

    if (room.status === 'waiting') {
      return (
        <WaitingRoom
          room={room}
          currentPlayerId={playerId}
          onUpdateConfig={handleUpdateConfig}
          onStartGame={handleStartGame}
          onLeave={handleLeave}
          playClick={playClick}
        />
      );
    }

    if (room.status === 'finished') {
      return (
        <FinalScreen
          room={room}
          currentPlayerId={playerId}
          onRematch={handleRematch}
          onLeave={handleLeave}
          playClick={playClick}
        />
      );
    }

    return (
      <BombBoard
        room={room}
        currentPlayerId={playerId}
        secondsLeft={secondsLeft}
        isUrgent={isUrgent}
        isRivalDisconnected={isRivalDisconnected}
        onCutWire={handleCutWire}
        onAdvanceRound={handleAdvanceRound}
        onLeave={handleLeave}
        playClick={playClick}
      />
    );
  };

  return (
    <div className="min-h-screen w-full relative">
      <SoundToggle muted={muted} onToggle={handleToggleMute} />
      {renderContent()}
    </div>
  );
};

export default App;
