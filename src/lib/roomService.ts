import { get, ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow, isFirebaseConfigured } from './firebase';
import {
  p2pAdvanceToNextRound,
  p2pCreateRoom,
  p2pCutWire,
  p2pHandleTurnTimeout,
  p2pJoinRoom,
  p2pLeaveRoom,
  p2pReconnectRoom,
  p2pRequestRematch,
  p2pStartGame,
  p2pUpdateRoomConfig,
} from './p2pRoom';
import { buildQuestionDeck, buildWiresForQuestion, getQuestionById } from './questionLoader';
import {
  DIFFICULTY_MULTIPLIERS,
  type AvatarShape,
  type Player,
  type Question,
  type RoomConfig,
  type RoomState,
  type RoundState,
} from '../types/game';

const SESSION_STORAGE_KEY = 'boom_duelo_session_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 4;
const RESULT_DURATION_MS = 4000;

const AVATAR_COLORS = ['#E85D04', '#2A9D8F', '#E09F3E', '#D62828', '#1D4ED8'] as const;
const AVATAR_SHAPES: readonly AvatarShape[] = [
  'circle',
  'square',
  'triangle',
  'diamond',
  'hexagon',
];

const DEFAULT_ROOM_CONFIG: RoomConfig = {
  totalBombs: 10,
  difficulty: 'mixto',
  turnSeconds: 15,
  category: 'Cultura General Mix',
};

export interface StoredSession {
  roomCode: string;
  playerId: string;
  playerName: string;
}

export function getStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      parsed.roomCode.trim().length > 0 &&
      typeof parsed.playerId === 'string' &&
      parsed.playerId.trim().length > 0 &&
      typeof parsed.playerName === 'string' &&
      parsed.playerName.trim().length > 0
    ) {
      return {
        roomCode: parsed.roomCode.trim().toUpperCase(),
        playerId: parsed.playerId.trim(),
        playerName: parsed.playerName.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(roomCode: string, playerId: string, playerName: string): void {
  try {
    const session: StoredSession = {
      roomCode: normalizeRoomCode(roomCode),
      playerId,
      playerName: playerName.trim(),
    };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function requireDb() {
  if (!db) {
    throw new Error(
      'Firebase no está configurado. Añade tus credenciales en el archivo .env para jugar online.'
    );
  }
  return db;
}

function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

function generatePlayerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `p_${Date.now().toString(36)}_${rand}`;
}

function generatePlayerAvatar(existingPlayers: Player[] = []): {
  avatarColor: string;
  avatarShape: AvatarShape;
} {
  const usedColors = new Set(existingPlayers.map((p) => p.avatarColor));
  const usedShapes = new Set(existingPlayers.map((p) => p.avatarShape));

  const availableColors = AVATAR_COLORS.filter((c) => !usedColors.has(c));
  const availableShapes = AVATAR_SHAPES.filter((s) => !usedShapes.has(s));

  const colorPool = availableColors.length > 0 ? availableColors : AVATAR_COLORS;
  const shapePool = availableShapes.length > 0 ? availableShapes : AVATAR_SHAPES;

  const avatarColor = colorPool[Math.floor(Math.random() * colorPool.length)];
  const avatarShape = shapePool[Math.floor(Math.random() * shapePool.length)];

  return { avatarColor, avatarShape };
}

function getRivalId(room: RoomState, playerId: string): string | null {
  const order = Array.isArray(room.playerOrder) ? room.playerOrder : Object.keys(room.players ?? {});
  return order.find((id) => id !== playerId) ?? null;
}

function createRoundState(
  roundNumber: number,
  question: Question,
  startingPlayerId: string,
  turnSeconds: number,
  now: number
): RoundState {
  return {
    roundNumber,
    questionId: question.id,
    category: question.category,
    difficulty: question.difficulty,
    question: question.question,
    explanation: question.explanation,
    wires: buildWiresForQuestion(question),
    pot: 0,
    activePlayerId: startingPlayerId,
    startingPlayerId,
    turnStartedAt: now,
    turnDeadline: now + turnSeconds * 1000,
    outcome: 'playing',
    loserId: null,
    winnerId: null,
    awardedPoints: 0,
    triggeredWireIndex: null,
    resultEndsAt: null,
  };
}

export async function createRoom(
  playerName: string
): Promise<{ roomCode: string; playerId: string }> {
  const cleanName = playerName.trim();
  if (!cleanName) {
    throw new Error('Escribe tu nombre antes de crear una sala.');
  }
  if (!isFirebaseConfigured || !db) {
    const result = await p2pCreateRoom(cleanName);
    saveSession(result.roomCode, result.playerId, cleanName);
    return result;
  }
  const database = requireDb();

  let roomCode = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = generateRoomCode();
    const snap = await get(ref(database, `rooms/${candidate}`));
    if (!snap.exists()) {
      roomCode = candidate;
      break;
    }
  }

  if (!roomCode) {
    throw new Error('No se pudo generar un código de sala único. Inténtalo de nuevo.');
  }

  const playerId = generatePlayerId();
  const now = getServerNow();
  const { avatarColor, avatarShape } = generatePlayerAvatar();

  const hostPlayer: Player = {
    id: playerId,
    name: cleanName,
    avatarColor,
    avatarShape,
    isHost: true,
    connected: true,
    lastSeen: now,
    score: 0,
    safeCuts: 0,
    explosions: 0,
    defusals: 0,
  };

  const roomState: RoomState = {
    code: roomCode,
    hostId: playerId,
    status: 'waiting',
    createdAt: now,
    config: { ...DEFAULT_ROOM_CONFIG },
    players: {
      [playerId]: hostPlayer,
    },
    playerOrder: [playerId],
    questionDeckIds: [],
    currentRound: null,
  };

  await set(ref(database, `rooms/${roomCode}`), roomState);
  saveSession(roomCode, playerId, cleanName);

  return { roomCode, playerId };
}

export async function joinRoom(
  roomCode: string,
  playerName: string
): Promise<{ roomCode: string; playerId: string }> {
  const code = normalizeRoomCode(roomCode);
  const cleanName = playerName.trim();

  if (!code) {
    throw new Error('Introduce un código de sala.');
  }
  if (!cleanName) {
    throw new Error('Escribe tu nombre antes de unirte.');
  }
  if (!isFirebaseConfigured || !db) {
    const result = await p2pJoinRoom(code, cleanName);
    saveSession(result.roomCode, result.playerId, cleanName);
    return result;
  }
  const database = requireDb();
  if (!cleanName) {
    throw new Error('Escribe tu nombre antes de unirte.');
  }

  const stored = getStoredSession();
  const existingPlayerId = stored && stored.roomCode === code ? stored.playerId : null;
  const candidatePlayerId = generatePlayerId();

  let assignedPlayerId = candidatePlayerId;
  let errorMessage: string | null = null;

  const roomRef = ref(database, `rooms/${code}`);

  // Pre-check existence because RTDB runTransaction can receive null on initial cache miss
  const initialSnap = await get(roomRef);
  if (!initialSnap.exists()) {
    throw new Error('No encontramos esa sala. Revisa el código.');
  }

  const result = await runTransaction(roomRef, (current: RoomState | null) => {
    if (!current) {
      errorMessage = 'No encontramos esa sala. Revisa el código.';
      return;
    }

    const players = current.players ?? {};
    const now = getServerNow();

    // Allow rejoining if this browser already belongs to the room
    if (existingPlayerId && players[existingPlayerId]) {
      assignedPlayerId = existingPlayerId;
      players[existingPlayerId] = {
        ...players[existingPlayerId],
        name: cleanName,
        connected: true,
        lastSeen: now,
      };
      current.players = players;
      return current;
    }

    if (current.status !== 'waiting') {
      errorMessage = 'La partida ya ha empezado.';
      return;
    }

    const existingList = Object.values(players);
    if (existingList.length >= 2) {
      errorMessage = 'Esa sala ya está llena.';
      return;
    }

    const { avatarColor, avatarShape } = generatePlayerAvatar(existingList);
    assignedPlayerId = candidatePlayerId;

    const guestPlayer: Player = {
      id: candidatePlayerId,
      name: cleanName,
      avatarColor,
      avatarShape,
      isHost: false,
      connected: true,
      lastSeen: now,
      score: 0,
      safeCuts: 0,
      explosions: 0,
      defusals: 0,
    };

    const currentOrder = Array.isArray(current.playerOrder)
      ? [...current.playerOrder]
      : Object.keys(players);

    if (!currentOrder.includes(candidatePlayerId)) {
      currentOrder.push(candidatePlayerId);
    }

    current.players = {
      ...players,
      [candidatePlayerId]: guestPlayer,
    };
    current.playerOrder = currentOrder;

    return current;
  });

  if (errorMessage) {
    throw new Error(errorMessage);
  }

  if (!result.committed) {
    throw new Error('No se pudo unir a la sala. Inténtalo de nuevo.');
  }

  saveSession(code, assignedPlayerId, cleanName);
  return { roomCode: code, playerId: assignedPlayerId };
}

export async function reconnectRoom(roomCode: string, playerId: string): Promise<boolean> {
  const code = normalizeRoomCode(roomCode);
  if (!code || !playerId) {
    clearSession();
    return false;
  }
  if (!isFirebaseConfigured || !db) {
    const session = getStoredSession();
    const ok = await p2pReconnectRoom(code, playerId, session?.playerName ?? 'Artificiero');
    if (!ok) clearSession();
    return ok;
  }

  try {
    const snap = await get(ref(db, `rooms/${code}`));
    if (!snap.exists()) {
      clearSession();
      return false;
    }

    const room = snap.val() as RoomState;
    if (!room.players || !room.players[playerId]) {
      clearSession();
      return false;
    }

    await update(ref(db, `rooms/${code}/players/${playerId}`), {
      connected: true,
      lastSeen: getServerNow(),
    });

    return true;
  } catch {
    return false;
  }
}

export async function leaveRoom(roomCode: string, playerId: string): Promise<void> {
  clearSession();
  if (!roomCode || !playerId) return;
  if (!isFirebaseConfigured || !db) {
    await p2pLeaveRoom(roomCode, playerId);
    return;
  }

  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(db, `rooms/${code}`);

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room || !room.players || !room.players[playerId]) {
      return room;
    }

    if (room.status === 'waiting') {
      const updatedPlayers = { ...room.players };
      delete updatedPlayers[playerId];

      const remainingIds = (Array.isArray(room.playerOrder)
        ? room.playerOrder
        : Object.keys(room.players)
      ).filter((id) => id !== playerId && Boolean(updatedPlayers[id]));

      if (remainingIds.length === 0) {
        return null;
      }

      const nextHostId = room.hostId === playerId ? remainingIds[0] : room.hostId;
      if (updatedPlayers[nextHostId]) {
        updatedPlayers[nextHostId] = {
          ...updatedPlayers[nextHostId],
          isHost: true,
        };
      }

      return {
        ...room,
        hostId: nextHostId,
        players: updatedPlayers,
        playerOrder: remainingIds,
      };
    }

    return {
      ...room,
      players: {
        ...room.players,
        [playerId]: {
          ...room.players[playerId],
          connected: false,
          lastSeen: getServerNow(),
        },
      },
    };
  });
}

export async function updateRoomConfig(
  roomCode: string,
  config: Partial<RoomConfig>
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pUpdateRoomConfig(roomCode, config);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);

  await runTransaction(ref(database, `rooms/${code}`), (room: RoomState | null) => {
    if (!room || room.status !== 'waiting') {
      return;
    }

    return {
      ...room,
      config: {
        ...room.config,
        ...config,
      },
    };
  });
}

export async function startGame(roomCode: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pStartGame(roomCode);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(database, `rooms/${code}`);

  let errorMessage: string | null = null;

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room) {
      errorMessage = 'La sala no existe.';
      return;
    }
    if (room.status !== 'waiting') {
      return;
    }

    const order = Array.isArray(room.playerOrder)
      ? room.playerOrder
      : Object.keys(room.players ?? {});

    if (order.length < 2) {
      errorMessage = 'Se necesitan 2 jugadores para empezar la partida.';
      return;
    }

    const deck = buildQuestionDeck(
      room.config.category,
      room.config.difficulty,
      room.config.totalBombs
    );

    if (deck.length === 0) {
      errorMessage = 'No se encontraron preguntas para esta configuración.';
      return;
    }

    const now = getServerNow();
    const startingPlayerId = order[0];
    const firstRound = createRoundState(
      1,
      deck[0],
      startingPlayerId,
      room.config.turnSeconds,
      now
    );

    const resetPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(room.players)) {
      resetPlayers[id] = {
        ...player,
        score: 0,
        safeCuts: 0,
        explosions: 0,
        defusals: 0,
      };
    }

    return {
      ...room,
      status: 'playing',
      players: resetPlayers,
      playerOrder: order,
      questionDeckIds: deck.map((q) => q.id),
      currentRound: firstRound,
      lastEvent: {
        type: 'round_start',
        byPlayerId: null,
        timestamp: now,
      },
    };
  });

  if (errorMessage) {
    throw new Error(errorMessage);
  }
}

export async function cutWire(
  roomCode: string,
  playerId: string,
  wireIndex: number
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pCutWire(roomCode, playerId, wireIndex);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(database, `rooms/${code}`);

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room || room.status !== 'playing' || !room.currentRound) {
      return;
    }

    const round = room.currentRound;
    if (round.outcome !== 'playing' || round.activePlayerId !== playerId) {
      return;
    }

    const wires = Array.isArray(round.wires) ? round.wires.map((w) => ({ ...w })) : [];
    const targetWire = wires[wireIndex];
    if (!targetWire || targetWire.cut) {
      return;
    }

    const rivalId = getRivalId(room, playerId);
    if (!rivalId || !room.players[playerId] || !room.players[rivalId]) {
      return;
    }

    const now = getServerNow();
    const updatedPlayers: Record<string, Player> = {
      ...room.players,
      [playerId]: { ...room.players[playerId] },
      [rivalId]: { ...room.players[rivalId] },
    };

    if (!targetWire.isCorrect) {
      targetWire.cut = true;
      targetWire.cutBy = playerId;
      targetWire.result = 'safe';

      const multiplier = DIFFICULTY_MULTIPLIERS[round.difficulty] ?? 1;
      const points = Math.round(100 * multiplier);
      const newPot = round.pot + points;
      updatedPlayers[playerId].safeCuts += 1;

      const uncutCount = wires.filter((w) => !w.cut).length;

      if (uncutCount === 1) {
        const awardedPoints = newPot + 300;
        updatedPlayers[playerId].score += awardedPoints;
        updatedPlayers[playerId].defusals += 1;

        return {
          ...room,
          status: 'round_result',
          players: updatedPlayers,
          currentRound: {
            ...round,
            wires,
            pot: newPot,
            outcome: 'defused',
            winnerId: playerId,
            loserId: null,
            awardedPoints,
            resultEndsAt: now + RESULT_DURATION_MS,
          },
          lastEvent: {
            type: 'defused',
            byPlayerId: playerId,
            wireIndex,
            timestamp: now,
          },
        };
      }

      return {
        ...room,
        players: updatedPlayers,
        currentRound: {
          ...round,
          wires,
          pot: newPot,
          activePlayerId: rivalId,
          turnStartedAt: now,
          turnDeadline: now + room.config.turnSeconds * 1000,
        },
        lastEvent: {
          type: 'safe_cut',
          byPlayerId: playerId,
          wireIndex,
          timestamp: now,
        },
      };
    }

    // Wire is the correct answer -> DETONATED!
    targetWire.cut = true;
    targetWire.cutBy = playerId;
    targetWire.result = 'detonated';

    const awardedPoints = round.pot + 200;
    updatedPlayers[rivalId].score += awardedPoints;
    updatedPlayers[playerId].explosions += 1;

    return {
      ...room,
      status: 'round_result',
      players: updatedPlayers,
      currentRound: {
        ...round,
        wires,
        outcome: 'exploded',
        loserId: playerId,
        winnerId: rivalId,
        triggeredWireIndex: wireIndex,
        awardedPoints,
        resultEndsAt: now + RESULT_DURATION_MS,
      },
      lastEvent: {
        type: 'exploded',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      },
    };
  });
}

export async function handleTurnTimeout(
  roomCode: string,
  expectedRoundNumber: number,
  expectedActivePlayerId: string
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pHandleTurnTimeout(roomCode, expectedRoundNumber, expectedActivePlayerId);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(database, `rooms/${code}`);

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room || room.status !== 'playing' || !room.currentRound) {
      return;
    }

    const round = room.currentRound;
    const now = getServerNow();

    if (
      round.outcome !== 'playing' ||
      round.roundNumber !== expectedRoundNumber ||
      round.activePlayerId !== expectedActivePlayerId ||
      now < round.turnDeadline - 150
    ) {
      return;
    }

    const rivalId = getRivalId(room, expectedActivePlayerId);
    if (!rivalId || !room.players[expectedActivePlayerId] || !room.players[rivalId]) {
      return;
    }

    const wires = Array.isArray(round.wires) ? round.wires.map((w) => ({ ...w })) : [];
    const bombWireIndex = wires.findIndex((w) => w.isCorrect);
    if (bombWireIndex >= 0) {
      wires[bombWireIndex].result = 'detonated';
    }

    const awardedPoints = round.pot + 200;
    const updatedPlayers: Record<string, Player> = {
      ...room.players,
      [expectedActivePlayerId]: {
        ...room.players[expectedActivePlayerId],
        explosions: room.players[expectedActivePlayerId].explosions + 1,
      },
      [rivalId]: {
        ...room.players[rivalId],
        score: room.players[rivalId].score + awardedPoints,
      },
    };

    return {
      ...room,
      status: 'round_result',
      players: updatedPlayers,
      currentRound: {
        ...round,
        wires,
        outcome: 'timeout',
        loserId: expectedActivePlayerId,
        winnerId: rivalId,
        triggeredWireIndex: bombWireIndex >= 0 ? bombWireIndex : null,
        awardedPoints,
        resultEndsAt: now + RESULT_DURATION_MS,
      },
      lastEvent: {
        type: 'timeout',
        byPlayerId: expectedActivePlayerId,
        timestamp: now,
      },
    };
  });
}

export async function advanceToNextRound(roomCode: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pAdvanceToNextRound(roomCode);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(database, `rooms/${code}`);

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room || room.status !== 'round_result' || !room.currentRound) {
      return;
    }

    const round = room.currentRound;
    const now = getServerNow();

    if (round.roundNumber >= room.config.totalBombs) {
      return {
        ...room,
        status: 'finished',
        lastEvent: {
          type: 'game_over',
          byPlayerId: null,
          timestamp: now,
        },
      };
    }

    const deckIds = Array.isArray(room.questionDeckIds) ? room.questionDeckIds : [];
    const nextQuestionId = deckIds[round.roundNumber];
    let nextQuestion = nextQuestionId ? getQuestionById(nextQuestionId) : undefined;

    if (!nextQuestion) {
      const fallback = buildQuestionDeck(room.config.category, room.config.difficulty, 1);
      nextQuestion = fallback[0];
    }

    if (!nextQuestion) {
      return {
        ...room,
        status: 'finished',
        lastEvent: {
          type: 'game_over',
          byPlayerId: null,
          timestamp: now,
        },
      };
    }

    const order = Array.isArray(room.playerOrder)
      ? room.playerOrder
      : Object.keys(room.players ?? {});
    const nextStartingPlayerId =
      order.find((id) => id !== round.startingPlayerId) ?? order[0];

    const nextRound = createRoundState(
      round.roundNumber + 1,
      nextQuestion,
      nextStartingPlayerId,
      room.config.turnSeconds,
      now
    );

    return {
      ...room,
      status: 'playing',
      currentRound: nextRound,
      lastEvent: {
        type: 'round_start',
        byPlayerId: null,
        timestamp: now,
      },
    };
  });
}

export async function requestRematch(roomCode: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pRequestRematch(roomCode);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roomRef = ref(database, `rooms/${code}`);

  await runTransaction(roomRef, (room: RoomState | null) => {
    if (!room) {
      return;
    }

    const order = Array.isArray(room.playerOrder)
      ? room.playerOrder
      : Object.keys(room.players ?? {});

    if (order.length < 2) {
      return;
    }

    const deck = buildQuestionDeck(
      room.config.category,
      room.config.difficulty,
      room.config.totalBombs
    );

    if (deck.length === 0) {
      return;
    }

    const now = getServerNow();
    const resetPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(room.players ?? {})) {
      resetPlayers[id] = {
        ...player,
        score: 0,
        safeCuts: 0,
        explosions: 0,
        defusals: 0,
      };
    }

    const firstRound = createRoundState(
      1,
      deck[0],
      order[0],
      room.config.turnSeconds,
      now
    );

    return {
      ...room,
      status: 'playing',
      players: resetPlayers,
      playerOrder: order,
      questionDeckIds: deck.map((q) => q.id),
      currentRound: firstRound,
      lastEvent: {
        type: 'round_start',
        byPlayerId: null,
        timestamp: now,
      },
    };
  });
}
