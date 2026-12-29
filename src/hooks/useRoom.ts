import { useEffect, useMemo, useState } from 'react';
import { onDisconnect, onValue, ref, serverTimestamp, update } from 'firebase/database';
import { db, getServerNow, isFirebaseConfigured } from '../lib/firebase';
import { subscribeP2PRoom } from '../lib/p2pRoom';
import { advanceToNextRound, resolveBettingTimeout } from '../lib/roomService';
import type { RoomState } from '../types/game';

export interface UseRoomResult {
  room: RoomState | null;
  loading: boolean;
  error: string | null;
  isRivalDisconnected: boolean;
}

export function useRoom(roomCode: string | null, playerId: string | null): UseRoomResult {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(roomCode));
  const [error, setError] = useState<string | null>(null);

  const normalizedCode = roomCode ? roomCode.trim().toUpperCase() : null;

  // Subscribe to room state in Realtime Database
  useEffect(() => {
    if (!normalizedCode) {
      setRoom(null);
      setLoading(false);
      setError(null);
      return;
    }

    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      setError(null);
      const unsubscribeP2P = subscribeP2PRoom(normalizedCode, (data, err) => {
        setRoom(data);
        setLoading(false);
        setError(err ?? null);
      });
      return () => {
        unsubscribeP2P();
      };
    }

    setLoading(true);
    setError(null);

    const roomRef = ref(db, `rooms/${normalizedCode}`);
    const unsubscribe = onValue(
      roomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setRoom(null);
          setLoading(false);
          setError('La sala ya no existe.');
          return;
        }

        const data = snapshot.val() as RoomState;
        setRoom(data);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[useRoom] Error en suscripción de sala:', err);
        setLoading(false);
        setError('Error de conexión con la sala. Reintentando...');
      }
    );

    return () => {
      unsubscribe();
    };
  }, [normalizedCode]);

  // Manage Firebase presence (.info/connected + onDisconnect)
  useEffect(() => {
    if (!normalizedCode || !playerId || !db) return;

    const database = db;
    const connectedRef = ref(database, '.info/connected');
    const playerRef = ref(database, `rooms/${normalizedCode}/players/${playerId}`);

    let active = true;

    const unsubscribe = onValue(connectedRef, (snapshot) => {
      if (!active || snapshot.val() !== true) return;

      onDisconnect(playerRef)
        .update({
          connected: false,
          lastSeen: serverTimestamp(),
        })
        .then(() => {
          if (!active) return;
          return update(playerRef, {
            connected: true,
            lastSeen: serverTimestamp(),
          });
        })
        .catch(() => {
          // Ignore transient disconnect registration errors
        });
    });

    return () => {
      active = false;
      unsubscribe();
      onDisconnect(playerRef)
        .cancel()
        .catch(() => {
          // Ignore cancel errors on unmount
        });
    };
  }, [normalizedCode, playerId]);

  // Auto-advance from round_result after resultEndsAt
  const roomStatus = room?.status;
  const roundNumber = room?.currentRound?.roundNumber ?? null;
  const resultEndsAt = room?.currentRound?.resultEndsAt ?? null;
  const bettingActive = room?.currentRound?.bettingPhase?.active ?? false;
  const bettingEndsAt = room?.currentRound?.bettingPhase?.endsAt ?? null;
  const hostId = room?.hostId ?? null;

  useEffect(() => {
    if (!normalizedCode || !playerId || roomStatus !== 'round_result' || !resultEndsAt) {
      return;
    }

    const isHost = hostId === playerId;
    const fallbackDelayMs = isHost ? 0 : 1000;
    const delayMs = Math.max(0, resultEndsAt - getServerNow() + fallbackDelayMs);

    const timerId = window.setTimeout(() => {
      advanceToNextRound(normalizedCode).catch((err) => {
        console.warn('[useRoom] Error al avanzar de ronda:', err);
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [normalizedCode, playerId, roomStatus, roundNumber, resultEndsAt, hostId]);

  // Auto-resolve bettingPhase after bettingPhase.endsAt
  useEffect(() => {
    if (
      !normalizedCode ||
      !playerId ||
      roomStatus !== 'playing' ||
      !roundNumber ||
      !bettingActive ||
      !bettingEndsAt
    ) {
      return;
    }

    const isHost = hostId === playerId;
    const fallbackDelayMs = isHost ? 0 : 1000;
    const delayMs = Math.max(0, bettingEndsAt - getServerNow() + fallbackDelayMs);

    const timerId = window.setTimeout(() => {
      resolveBettingTimeout(normalizedCode, roundNumber).catch((err) => {
        console.warn('[useRoom] Error al resolver fase de apuesta:', err);
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [normalizedCode, playerId, roomStatus, roundNumber, bettingActive, bettingEndsAt, hostId]);

  const isRivalDisconnected = useMemo(() => {
    if (!room || !playerId || !room.players) return false;
    const rival = Object.values(room.players).find((p) => p.id !== playerId);
    return Boolean(rival && rival.connected === false);
  }, [room, playerId]);

  return {
    room,
    loading,
    error,
    isRivalDisconnected,
  };
}
