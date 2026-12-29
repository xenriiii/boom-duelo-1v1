import { get, ref, runTransaction, set, update } from 'firebase/database';
import { db, getServerNow, isFirebaseConfigured } from './firebase';
import {
  p2pAdvanceToNextRound,
  p2pCreateRoom,
  p2pCutWire,
  p2pHandleTurnTimeout,
  p2pJoinRoom,
  p2pLeaveRoom,
  p2pPlaceBet,
  p2pReconnectRoom,
  p2pRequestRematch,
  p2pResolveBettingTimeout,
  p2pSendTaunt,
  p2pSetHoverWire,
  p2pStartGame,
  p2pUpdateRoomConfig,
  p2pUseGadget,
} from './p2pRoom';
import { buildQuestionDeck, buildWiresForQuestion, getQuestionById } from './questionLoader';
import {
  ALL_GADGETS,
  BET_OPTIONS,
  BETTING_DURATION_MS,
  BOMB_MODIFIER_META,
  DIFFICULTY_MULTIPLIERS,
  INTRO_CINEMATIC_MS,
  MAX_GADGET_SLOTS,
  getStreakMultiplier,
  type AvatarShape,
  type BombModifier,
  type GadgetType,
  type Player,
  type Question,
  type RoomConfig,
  type RoomState,
  type RoundState,
  type TauntMessage,
} from '../types/game';

const SESSION_STORAGE_KEY = 'boom_duelo_session_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 4;
const RESULT_DURATION_MS = 4000;

const SPECIAL_MODIFIERS: BombModifier[] = [
  'double_detonator',
  'express',
  'blackout',
  'betting',
];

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
  turnSeconds: 30,
  category: 'Cultura General Mix',
  specialBombsEnabled: true,
  gadgetsEnabled: true,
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

function pickRandomGadget(): GadgetType {
  return ALL_GADGETS[Math.floor(Math.random() * ALL_GADGETS.length)];
}

function dealInitialGadgets(gadgetsEnabled: boolean): GadgetType[] {
  if (!gadgetsEnabled) return [];
  return [pickRandomGadget(), pickRandomGadget()];
}

function pickBombModifier(
  roundNumber: number,
  totalBombs: number,
  specialBombsEnabled: boolean,
  previousModifier?: BombModifier
): BombModifier {
  if (!specialBombsEnabled) return 'standard';
  if (roundNumber === totalBombs) return 'golden_final';
  if (roundNumber === 1) return 'standard';
  if (Math.random() < 0.65) {
    const pool = SPECIAL_MODIFIERS.filter((m) => m !== previousModifier);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return 'standard';
}

function createRoundState(
  roundNumber: number,
  question: Question,
  startingPlayerId: string,
  config: RoomConfig,
  playerIds: string[],
  now: number,
  previousModifier?: BombModifier,
  supplyDropNotice: string | null = null
): RoundState {
  const modifier = pickBombModifier(
    roundNumber,
    config.totalBombs,
    Boolean(config.specialBombsEnabled),
    previousModifier
  );
  const modifierMultiplier = BOMB_MODIFIER_META[modifier].multiplier;
  const effectiveTurnSeconds =
    modifier === 'express'
      ? Math.max(10, Math.round(config.turnSeconds / 2))
      : config.turnSeconds;

  const wires = buildWiresForQuestion(question);
  if (modifier === 'double_detonator') {
    const safeCandidates = wires.filter((w) => !w.isCorrect);
    if (safeCandidates.length > 0) {
      const overloaded = safeCandidates[Math.floor(Math.random() * safeCandidates.length)];
      overloaded.isOverloaded = true;
    }
  }

  const introEndsAt = now + INTRO_CINEMATIC_MS;
  let bettingPhase: RoundState['bettingPhase'] = null;
  let roundStartedAt = introEndsAt;
  let turnStartedAt = introEndsAt;
  let turnDeadline = introEndsAt + effectiveTurnSeconds * 1000;

  if (modifier === 'betting') {
    const bets: Record<string, number | null> = {};
    for (const id of playerIds) {
      bets[id] = null;
    }
    const bettingEndsAt = introEndsAt + BETTING_DURATION_MS;
    bettingPhase = {
      active: true,
      bets,
      endsAt: bettingEndsAt,
    };
    roundStartedAt = bettingEndsAt;
    turnStartedAt = bettingEndsAt;
    turnDeadline = bettingEndsAt + effectiveTurnSeconds * 1000;
  }

  return {
    roundNumber,
    questionId: question.id,
    category: question.category,
    difficulty: question.difficulty,
    modifier,
    modifierMultiplier,
    effectiveTurnSeconds,
    question: question.question,
    explanation: question.explanation,
    wires,
    pot: 0,
    activePlayerId: startingPlayerId,
    startingPlayerId,
    introEndsAt,
    roundStartedAt,
    turnStartedAt,
    turnDeadline,
    doubleOrNothingActive: false,
    doubleOrNothingBy: null,
    shieldActiveFor: null,
    handcuffedPlayerId: null,
    bettingPhase,
    hoverWireIndex: null,
    outcome: 'playing',
    loserId: null,
    winnerId: null,
    awardedPoints: 0,
    triggeredWireIndex: null,
    resultEndsAt: null,
    supplyDropNotice,
  };
}

function finalizeBettingPhaseInRoom(
  room: RoomState,
  byPlayerId: string | null,
  now: number
): RoomState {
  const round = room.currentRound;
  if (!round || !round.bettingPhase) return room;

  const order = Array.isArray(room.playerOrder)
    ? room.playerOrder
    : Object.keys(room.players ?? {});

  const updatedPlayers: Record<string, Player> = { ...room.players };
  const updatedBets: Record<string, number | null> = { ...(round.bettingPhase.bets ?? {}) };
  let newPot = round.pot;

  for (const id of order) {
    const player = updatedPlayers[id];
    if (!player) continue;
    const rawBet = updatedBets[id];
    const bet = typeof rawBet === 'number' ? rawBet : 0;
    updatedBets[id] = bet;
    const deducted = Math.min(player.score, bet);
    updatedPlayers[id] = {
      ...player,
      score: Math.max(0, player.score - deducted),
    };
    newPot += bet;
  }

  return {
    ...room,
    players: updatedPlayers,
    currentRound: {
      ...round,
      pot: newPot,
      roundStartedAt: now,
      turnStartedAt: now,
      turnDeadline: now + round.effectiveTurnSeconds * 1000,
      bettingPhase: {
        ...round.bettingPhase,
        active: false,
        bets: updatedBets,
      },
    },
    lastEvent: {
      type: 'bet_locked',
      byPlayerId,
      timestamp: now,
    },
  };
}

function applyNonAdrenalineGadget(
  gadget: Exclude<GadgetType, 'adrenaline'>,
  playerId: string,
  rivalId: string,
  round: RoundState
): boolean {
  switch (gadget) {
    case 'double_or_nothing': {
      if (round.doubleOrNothingActive) return false;
      round.doubleOrNothingActive = true;
      round.doubleOrNothingBy = playerId;
      return true;
    }
    case 'shield_fuse': {
      if (round.shieldActiveFor === playerId) return false;
      round.shieldActiveFor = playerId;
      return true;
    }
    case 'handcuffs': {
      if (round.handcuffedPlayerId === rivalId) return false;
      round.handcuffedPlayerId = rivalId;
      return true;
    }
    case 'remote_snip': {
      const safeUncut = round.wires.filter((w) => !w.cut && !w.isCorrect && !w.isOverloaded);
      if (safeUncut.length < 2) return false;
      const chosen = safeUncut[Math.floor(Math.random() * safeUncut.length)];
      chosen.cut = true;
      chosen.cutBy = playerId;
      chosen.result = 'remote';
      if (round.hoverWireIndex === chosen.index) {
        round.hoverWireIndex = null;
      }
      return true;
    }
  }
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
    streak: 0,
    maxStreak: 0,
    gadgets: [],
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

  const stored = getStoredSession();
  const existingPlayerId = stored && stored.roomCode === code ? stored.playerId : null;
  const candidatePlayerId = generatePlayerId();

  let assignedPlayerId = candidatePlayerId;
  let errorMessage: string | null = null;

  const roomRef = ref(database, `rooms/${code}`);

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
      streak: 0,
      maxStreak: 0,
      gadgets: [],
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
    const gadgetsEnabled = Boolean(room.config.gadgetsEnabled);

    const resetPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(room.players)) {
      resetPlayers[id] = {
        ...player,
        score: 0,
        safeCuts: 0,
        explosions: 0,
        defusals: 0,
        streak: 0,
        maxStreak: 0,
        gadgets: dealInitialGadgets(gadgetsEnabled),
      };
    }

    const firstRound = createRoundState(
      1,
      deck[0],
      startingPlayerId,
      room.config,
      order,
      now,
      undefined,
      null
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
        modifier: firstRound.modifier,
        timestamp: now,
      },
    };
  });

  if (errorMessage) {
    throw new Error(errorMessage);
  }
}

export async function placeBet(
  roomCode: string,
  playerId: string,
  amount: number
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pPlaceBet(roomCode, playerId, amount);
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
    if (round.outcome !== 'playing' || !round.bettingPhase || !round.bettingPhase.active) {
      return;
    }
    if (!(BET_OPTIONS as readonly number[]).includes(amount)) {
      return;
    }
    if (!room.players?.[playerId]) {
      return;
    }

    const existingBets: Record<string, number | null> = { ...(round.bettingPhase.bets ?? {}) };
    if (typeof existingBets[playerId] === 'number') {
      return;
    }

    existingBets[playerId] = amount;

    const updatedRoom: RoomState = {
      ...room,
      currentRound: {
        ...round,
        bettingPhase: {
          ...round.bettingPhase,
          bets: existingBets,
        },
      },
    };

    const order = Array.isArray(room.playerOrder)
      ? room.playerOrder
      : Object.keys(room.players ?? {});
    const allBet = order.every((id) => typeof existingBets[id] === 'number');

    if (allBet) {
      return finalizeBettingPhaseInRoom(updatedRoom, playerId, getServerNow());
    }

    return updatedRoom;
  });
}

export async function resolveBettingTimeout(
  roomCode: string,
  roundNumber: number
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pResolveBettingTimeout(roomCode, roundNumber);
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
      round.roundNumber !== roundNumber ||
      !round.bettingPhase ||
      !round.bettingPhase.active ||
      now < round.bettingPhase.endsAt - 250
    ) {
      return;
    }

    return finalizeBettingPhaseInRoom(room, null, now);
  });
}

export async function useGadget(
  roomCode: string,
  playerId: string,
  gadget: GadgetType,
  targetGadgetIndex?: number
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pUseGadget(roomCode, playerId, gadget, targetGadgetIndex);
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
    if (
      round.outcome !== 'playing' ||
      round.bettingPhase?.active ||
      round.activePlayerId !== playerId
    ) {
      return;
    }

    const rivalId = getRivalId(room, playerId);
    if (!rivalId || !room.players?.[playerId] || !room.players?.[rivalId]) {
      return;
    }

    const activePlayer: Player = {
      ...room.players[playerId],
      gadgets: Array.isArray(room.players[playerId].gadgets)
        ? [...room.players[playerId].gadgets]
        : [],
    };
    const rivalPlayer: Player = {
      ...room.players[rivalId],
      gadgets: Array.isArray(room.players[rivalId].gadgets)
        ? [...room.players[rivalId].gadgets]
        : [],
    };

    const gadgetIndex = activePlayer.gadgets.indexOf(gadget);
    if (gadgetIndex === -1) {
      return;
    }

    const clonedRound: RoundState = {
      ...round,
      wires: Array.isArray(round.wires) ? round.wires.map((w) => ({ ...w })) : [],
    };
    const now = getServerNow();

    if (gadget === 'adrenaline') {
      let stealIdx = -1;
      if (
        typeof targetGadgetIndex === 'number' &&
        targetGadgetIndex >= 0 &&
        targetGadgetIndex < rivalPlayer.gadgets.length &&
        rivalPlayer.gadgets[targetGadgetIndex] !== 'adrenaline'
      ) {
        stealIdx = targetGadgetIndex;
      } else {
        stealIdx = rivalPlayer.gadgets.findIndex((g) => g !== 'adrenaline');
      }
      if (stealIdx === -1) {
        return;
      }

      const stolen = rivalPlayer.gadgets[stealIdx] as Exclude<GadgetType, 'adrenaline'>;
      const applied = applyNonAdrenalineGadget(stolen, playerId, rivalId, clonedRound);
      if (!applied) {
        return;
      }

      rivalPlayer.gadgets.splice(stealIdx, 1);
      activePlayer.gadgets.splice(gadgetIndex, 1);

      return {
        ...room,
        players: {
          ...room.players,
          [playerId]: activePlayer,
          [rivalId]: rivalPlayer,
        },
        currentRound: clonedRound,
        lastEvent: {
          type: 'gadget_used',
          byPlayerId: playerId,
          gadget: 'adrenaline',
          timestamp: now,
        },
      };
    }

    const applied = applyNonAdrenalineGadget(gadget, playerId, rivalId, clonedRound);
    if (!applied) {
      return;
    }

    activePlayer.gadgets.splice(gadgetIndex, 1);

    return {
      ...room,
      players: {
        ...room.players,
        [playerId]: activePlayer,
      },
      currentRound: clonedRound,
      lastEvent: {
        type: 'gadget_used',
        byPlayerId: playerId,
        gadget,
        timestamp: now,
      },
    };
  });
}

export async function setHoverWire(
  roomCode: string,
  playerId: string,
  wireIndex: number | null
): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    await p2pSetHoverWire(roomCode, playerId, wireIndex);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);
  const roundRef = ref(database, `rooms/${code}/currentRound`);

  await runTransaction(roundRef, (round: RoundState | null) => {
    if (!round || round.outcome !== 'playing' || round.activePlayerId !== playerId) {
      return;
    }
    if (round.hoverWireIndex === wireIndex) {
      return;
    }
    return {
      ...round,
      hoverWireIndex: wireIndex,
    };
  });
}

export async function sendTaunt(
  roomCode: string,
  playerId: string,
  text: string
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText) return;
  if (!isFirebaseConfigured || !db) {
    await p2pSendTaunt(roomCode, playerId, cleanText);
    return;
  }
  const database = requireDb();
  const code = normalizeRoomCode(roomCode);

  const playerSnap = await get(ref(database, `rooms/${code}/players/${playerId}/name`));
  const fromPlayerName =
    playerSnap.exists() && typeof playerSnap.val() === 'string'
      ? (playerSnap.val() as string)
      : 'Artificiero';

  const now = getServerNow();
  const taunt: TauntMessage = {
    id: `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fromPlayerId: playerId,
    fromPlayerName,
    text: cleanText,
    timestamp: now,
  };

  await set(ref(database, `rooms/${code}/lastTaunt`), taunt);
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
    if (round.bettingPhase?.active) {
      return;
    }

    const now = getServerNow();
    if (now < round.introEndsAt - 200) {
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

    const updatedPlayers: Record<string, Player> = {
      ...room.players,
      [playerId]: { ...room.players[playerId] },
      [rivalId]: { ...room.players[rivalId] },
    };

    const isDeadly = targetWire.isCorrect || Boolean(targetWire.isOverloaded);
    const doubleMult = round.doubleOrNothingActive ? 2 : 1;

    if (!isDeadly) {
      targetWire.cut = true;
      targetWire.cutBy = playerId;
      targetWire.result = 'safe';

      updatedPlayers[playerId].safeCuts += 1;
      updatedPlayers[playerId].streak = (updatedPlayers[playerId].streak ?? 0) + 1;
      updatedPlayers[playerId].maxStreak = Math.max(
        updatedPlayers[playerId].maxStreak ?? 0,
        updatedPlayers[playerId].streak
      );

      const diffMult = DIFFICULTY_MULTIPLIERS[round.difficulty] ?? 1;
      const streakMult = getStreakMultiplier(updatedPlayers[playerId].streak);
      const points = Math.round(
        100 * diffMult * round.modifierMultiplier * streakMult * doubleMult
      );
      const newPot = round.pot + points;

      const remainingSafe = wires.filter(
        (w) => !w.cut && !w.isCorrect && !w.isOverloaded
      ).length;

      if (remainingSafe === 0) {
        const bonus = Math.round(300 * round.modifierMultiplier * doubleMult);
        const awardedPoints = newPot + bonus;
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
            doubleOrNothingActive: false,
            doubleOrNothingBy: null,
            shieldActiveFor: null,
            handcuffedPlayerId: null,
            hoverWireIndex: null,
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

      const handcuffsTriggered = round.handcuffedPlayerId === rivalId;
      const nextActivePlayerId = handcuffsTriggered ? playerId : rivalId;

      return {
        ...room,
        players: updatedPlayers,
        currentRound: {
          ...round,
          wires,
          pot: newPot,
          activePlayerId: nextActivePlayerId,
          handcuffedPlayerId: handcuffsTriggered ? null : round.handcuffedPlayerId,
          doubleOrNothingActive: false,
          doubleOrNothingBy: null,
          hoverWireIndex: null,
          turnStartedAt: now,
          turnDeadline: now + round.effectiveTurnSeconds * 1000,
        },
        lastEvent: {
          type: 'safe_cut',
          byPlayerId: playerId,
          wireIndex,
          timestamp: now,
        },
      };
    }

    // Deadly wire cut: check Fusible Escudo
    if (round.shieldActiveFor === playerId) {
      targetWire.cut = true;
      targetWire.cutBy = playerId;
      targetWire.result = 'shielded';

      const remainingDeadly = wires.filter(
        (w) => !w.cut && (w.isCorrect || Boolean(w.isOverloaded))
      ).length;

      if (remainingDeadly === 0) {
        const awardedPoints = round.pot;
        updatedPlayers[playerId].score += awardedPoints;
        updatedPlayers[playerId].defusals += 1;

        return {
          ...room,
          status: 'round_result',
          players: updatedPlayers,
          currentRound: {
            ...round,
            wires,
            shieldActiveFor: null,
            doubleOrNothingActive: false,
            doubleOrNothingBy: null,
            handcuffedPlayerId: null,
            hoverWireIndex: null,
            outcome: 'defused',
            winnerId: playerId,
            loserId: null,
            awardedPoints,
            resultEndsAt: now + RESULT_DURATION_MS,
          },
          lastEvent: {
            type: 'shield_saved',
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
          shieldActiveFor: null,
          doubleOrNothingActive: false,
          doubleOrNothingBy: null,
          hoverWireIndex: null,
          activePlayerId: rivalId,
          turnStartedAt: now,
          turnDeadline: now + round.effectiveTurnSeconds * 1000,
        },
        lastEvent: {
          type: 'shield_saved',
          byPlayerId: playerId,
          wireIndex,
          timestamp: now,
        },
      };
    }

    // Real explosion!
    targetWire.cut = true;
    targetWire.cutBy = playerId;
    targetWire.result = 'detonated';

    updatedPlayers[playerId].streak = 0;
    const bonus = Math.round(200 * round.modifierMultiplier);
    const awardedPoints = Math.round((round.pot + bonus) * doubleMult);
    updatedPlayers[rivalId].score += awardedPoints;
    updatedPlayers[playerId].explosions += 1;

    return {
      ...room,
      status: 'round_result',
      players: updatedPlayers,
      currentRound: {
        ...round,
        wires,
        doubleOrNothingActive: false,
        doubleOrNothingBy: null,
        shieldActiveFor: null,
        handcuffedPlayerId: null,
        hoverWireIndex: null,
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
      round.bettingPhase?.active ||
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
    const bombWireIndex =
      wires.findIndex((w) => !w.cut && w.isCorrect) !== -1
        ? wires.findIndex((w) => !w.cut && w.isCorrect)
        : wires.findIndex((w) => !w.cut && Boolean(w.isOverloaded)) !== -1
          ? wires.findIndex((w) => !w.cut && Boolean(w.isOverloaded))
          : wires.findIndex((w) => w.isCorrect);

    if (bombWireIndex >= 0) {
      wires[bombWireIndex].result = 'detonated';
    }

    const doubleMult = round.doubleOrNothingActive ? 2 : 1;
    const bonus = Math.round(200 * round.modifierMultiplier);
    const awardedPoints = Math.round((round.pot + bonus) * doubleMult);

    const updatedPlayers: Record<string, Player> = {
      ...room.players,
      [expectedActivePlayerId]: {
        ...room.players[expectedActivePlayerId],
        streak: 0,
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
        doubleOrNothingActive: false,
        doubleOrNothingBy: null,
        shieldActiveFor: null,
        handcuffedPlayerId: null,
        hoverWireIndex: null,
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

    const nextRoundNumber = round.roundNumber + 1;
    const updatedPlayers: Record<string, Player> = { ...room.players };
    let supplyDropNotice: string | null = null;

    if (room.config.gadgetsEnabled && nextRoundNumber >= 3 && nextRoundNumber % 2 === 1) {
      for (const id of order) {
        const player = updatedPlayers[id];
        if (!player) continue;
        const gadgets = Array.isArray(player.gadgets) ? [...player.gadgets] : [];
        if (gadgets.length < MAX_GADGET_SLOTS) {
          gadgets.push(pickRandomGadget());
        }
        updatedPlayers[id] = {
          ...player,
          gadgets,
        };
      }
      supplyDropNotice = '+1 GADGET EN LA BANDEJA';
    }

    const nextRound = createRoundState(
      nextRoundNumber,
      nextQuestion,
      nextStartingPlayerId,
      room.config,
      order,
      now,
      round.modifier,
      supplyDropNotice
    );

    return {
      ...room,
      status: 'playing',
      players: updatedPlayers,
      currentRound: nextRound,
      lastEvent: {
        type: 'round_start',
        byPlayerId: null,
        modifier: nextRound.modifier,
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
    const gadgetsEnabled = Boolean(room.config.gadgetsEnabled);
    const resetPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(room.players ?? {})) {
      resetPlayers[id] = {
        ...player,
        score: 0,
        safeCuts: 0,
        explosions: 0,
        defusals: 0,
        streak: 0,
        maxStreak: 0,
        gadgets: dealInitialGadgets(gadgetsEnabled),
      };
    }

    const firstRound = createRoundState(
      1,
      deck[0],
      order[0],
      room.config,
      order,
      now,
      undefined,
      null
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
        modifier: firstRound.modifier,
        timestamp: now,
      },
    };
  });
}
