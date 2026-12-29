import Peer, { type DataConnection } from 'peerjs';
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

const PEER_PREFIX = 'boom-duelo-1v1-sala-';
const HOST_STATE_KEY = 'boom_p2p_host_state_v1';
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

const PEER_OPTIONS = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

type GuestMessage =
  | { type: 'JOIN'; playerId: string; playerName: string }
  | { type: 'CUT_WIRE'; playerId: string; wireIndex: number }
  | { type: 'TIMEOUT'; expectedRoundNumber: number; expectedActivePlayerId: string }
  | { type: 'ADVANCE' }
  | { type: 'REMATCH' }
  | { type: 'LEAVE'; playerId: string };

type HostMessage =
  | { type: 'STATE'; room: RoomState; hostNow: number }
  | { type: 'ERROR'; message: string };

type RoomSubscriber = (room: RoomState | null, error?: string | null) => void;

let role: 'host' | 'guest' | null = null;
let peer: Peer | null = null;
let activeConn: DataConnection | null = null;
let currentRoom: RoomState | null = null;
const subscribers = new Set<RoomSubscriber>();

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function generatePlayerId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function generateAvatar(existingPlayers: Player[] = []): {
  avatarColor: string;
  avatarShape: AvatarShape;
} {
  const usedColors = new Set(existingPlayers.map((p) => p.avatarColor));
  const usedShapes = new Set(existingPlayers.map((p) => p.avatarShape));
  const colorPool = AVATAR_COLORS.filter((c) => !usedColors.has(c));
  const shapePool = AVATAR_SHAPES.filter((s) => !usedShapes.has(s));
  const colors = colorPool.length > 0 ? colorPool : AVATAR_COLORS;
  const shapes = shapePool.length > 0 ? shapePool : AVATAR_SHAPES;
  return {
    avatarColor: colors[Math.floor(Math.random() * colors.length)],
    avatarShape: shapes[Math.floor(Math.random() * shapes.length)],
  };
}

function getRivalId(room: RoomState, playerId: string): string | null {
  const order = Array.isArray(room.playerOrder) ? room.playerOrder : Object.keys(room.players);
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

function saveHostSnapshot(room: RoomState | null): void {
  try {
    if (room) {
      window.localStorage.setItem(HOST_STATE_KEY, JSON.stringify(room));
    } else {
      window.localStorage.removeItem(HOST_STATE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadHostSnapshot(): RoomState | null {
  try {
    const raw = window.localStorage.getItem(HOST_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

function notifySubscribers(room: RoomState | null, error: string | null = null): void {
  const clone = room ? (JSON.parse(JSON.stringify(room)) as RoomState) : null;
  subscribers.forEach((cb) => cb(clone, error));
}

function broadcastFromHost(): void {
  if (!currentRoom) return;
  saveHostSnapshot(currentRoom);
  if (activeConn && activeConn.open) {
    const msg: HostMessage = {
      type: 'STATE',
      room: currentRoom,
      hostNow: Date.now(),
    };
    activeConn.send(msg);
  }
  notifySubscribers(currentRoom, null);
}

function adjustTimestampsForGuest(room: RoomState, hostNow: number): RoomState {
  const offset = Date.now() - hostNow;
  if (!room.currentRound || Math.abs(offset) < 100) return room;
  const round = { ...room.currentRound };
  round.turnStartedAt = round.turnStartedAt + offset;
  round.turnDeadline = round.turnDeadline + offset;
  if (round.resultEndsAt !== null) {
    round.resultEndsAt = round.resultEndsAt + offset;
  }
  return { ...room, currentRound: round };
}

function cleanupPeer(): void {
  try {
    if (activeConn) {
      activeConn.close();
      activeConn = null;
    }
    if (peer) {
      peer.destroy();
      peer = null;
    }
  } catch {
    // Ignore cleanup errors
  }
  role = null;
}

// --- Host authoritative mutations ---

function hostApplyJoin(playerId: string, playerName: string, conn: DataConnection): void {
  if (!currentRoom) {
    conn.send({ type: 'ERROR', message: 'La sala ya no existe.' } satisfies HostMessage);
    return;
  }

  const existing = currentRoom.players[playerId];
  if (existing) {
    existing.connected = true;
    existing.lastSeen = Date.now();
    activeConn = conn;
    broadcastFromHost();
    return;
  }

  const playerCount = Object.keys(currentRoom.players).length;
  if (playerCount >= 2) {
    conn.send({ type: 'ERROR', message: 'Esa sala ya está llena.' } satisfies HostMessage);
    return;
  }

  if (currentRoom.status !== 'waiting') {
    conn.send({ type: 'ERROR', message: 'La partida ya ha empezado.' } satisfies HostMessage);
    return;
  }

  const avatar = generateAvatar(Object.values(currentRoom.players));
  const guestPlayer: Player = {
    id: playerId,
    name: playerName.trim(),
    avatarColor: avatar.avatarColor,
    avatarShape: avatar.avatarShape,
    isHost: false,
    connected: true,
    lastSeen: Date.now(),
    score: 0,
    safeCuts: 0,
    explosions: 0,
    defusals: 0,
  };

  currentRoom.players[playerId] = guestPlayer;
  if (!currentRoom.playerOrder.includes(playerId)) {
    currentRoom.playerOrder.push(playerId);
  }
  activeConn = conn;
  broadcastFromHost();
}

function hostApplyCutWire(playerId: string, wireIndex: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.outcome !== 'playing' || round.activePlayerId !== playerId) return;

  const wire = round.wires[wireIndex];
  if (!wire || wire.cut) return;

  const rivalId = getRivalId(currentRoom, playerId);
  if (!rivalId) return;

  const now = Date.now();
  const activePlayer = currentRoom.players[playerId];
  const rivalPlayer = currentRoom.players[rivalId];
  if (!activePlayer || !rivalPlayer) return;

  if (!wire.isCorrect) {
    wire.cut = true;
    wire.cutBy = playerId;
    wire.result = 'safe';

    const points = Math.round(100 * DIFFICULTY_MULTIPLIERS[round.difficulty]);
    round.pot += points;
    activePlayer.safeCuts += 1;

    const uncutCount = round.wires.filter((w) => !w.cut).length;
    if (uncutCount <= 1) {
      const awarded = round.pot + 300;
      round.outcome = 'defused';
      round.winnerId = playerId;
      round.loserId = null;
      round.awardedPoints = awarded;
      round.resultEndsAt = now + RESULT_DURATION_MS;
      activePlayer.score += awarded;
      activePlayer.defusals += 1;
      currentRoom.status = 'round_result';
      currentRoom.lastEvent = {
        type: 'defused',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      };
    } else {
      round.activePlayerId = rivalId;
      round.turnStartedAt = now;
      round.turnDeadline = now + currentRoom.config.turnSeconds * 1000;
      currentRoom.lastEvent = {
        type: 'safe_cut',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      };
    }
  } else {
    wire.cut = true;
    wire.cutBy = playerId;
    wire.result = 'detonated';

    const awarded = round.pot + 200;
    round.outcome = 'exploded';
    round.loserId = playerId;
    round.winnerId = rivalId;
    round.triggeredWireIndex = wireIndex;
    round.awardedPoints = awarded;
    round.resultEndsAt = now + RESULT_DURATION_MS;
    rivalPlayer.score += awarded;
    activePlayer.explosions += 1;
    currentRoom.status = 'round_result';
    currentRoom.lastEvent = {
      type: 'exploded',
      byPlayerId: playerId,
      wireIndex,
      timestamp: now,
    };
  }

  broadcastFromHost();
}

function hostApplyTimeout(expectedRoundNumber: number, expectedActivePlayerId: string): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (
    round.outcome !== 'playing' ||
    round.roundNumber !== expectedRoundNumber ||
    round.activePlayerId !== expectedActivePlayerId
  ) {
    return;
  }

  const now = Date.now();
  if (now < round.turnDeadline - 250) return;

  const rivalId = getRivalId(currentRoom, expectedActivePlayerId);
  if (!rivalId) return;

  const activePlayer = currentRoom.players[expectedActivePlayerId];
  const rivalPlayer = currentRoom.players[rivalId];
  if (!activePlayer || !rivalPlayer) return;

  const bombWire = round.wires.find((w) => w.isCorrect);
  if (bombWire) {
    bombWire.result = 'detonated';
    round.triggeredWireIndex = bombWire.index;
  }

  const awarded = round.pot + 200;
  round.outcome = 'timeout';
  round.loserId = expectedActivePlayerId;
  round.winnerId = rivalId;
  round.awardedPoints = awarded;
  round.resultEndsAt = now + RESULT_DURATION_MS;
  rivalPlayer.score += awarded;
  activePlayer.explosions += 1;
  currentRoom.status = 'round_result';
  currentRoom.lastEvent = {
    type: 'timeout',
    byPlayerId: expectedActivePlayerId,
    timestamp: now,
  };

  broadcastFromHost();
}

function hostApplyAdvance(): void {
  if (!currentRoom || currentRoom.status !== 'round_result' || !currentRoom.currentRound) return;
  const now = Date.now();
  const prevRound = currentRoom.currentRound;

  if (prevRound.roundNumber >= currentRoom.config.totalBombs) {
    currentRoom.status = 'finished';
    currentRoom.lastEvent = {
      type: 'game_over',
      byPlayerId: null,
      timestamp: now,
    };
    broadcastFromHost();
    return;
  }

  const nextIndex = prevRound.roundNumber;
  const nextQuestionId = currentRoom.questionDeckIds[nextIndex];
  const question =
    (nextQuestionId ? getQuestionById(nextQuestionId) : undefined) ??
    buildQuestionDeck(currentRoom.config.category, currentRoom.config.difficulty, 1)[0];

  const nextStarter = getRivalId(currentRoom, prevRound.startingPlayerId) ?? currentRoom.hostId;
  currentRoom.currentRound = createRoundState(
    prevRound.roundNumber + 1,
    question,
    nextStarter,
    currentRoom.config.turnSeconds,
    now
  );
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    timestamp: now,
  };

  broadcastFromHost();
}

function hostApplyStartOrRematch(): void {
  if (!currentRoom) return;
  const playerIds = currentRoom.playerOrder.filter((id) => Boolean(currentRoom?.players[id]));
  if (playerIds.length < 2) {
    throw new Error('Se necesitan 2 jugadores para iniciar la partida.');
  }

  for (const id of playerIds) {
    const p = currentRoom.players[id];
    p.score = 0;
    p.safeCuts = 0;
    p.explosions = 0;
    p.defusals = 0;
  }

  const deck = buildQuestionDeck(
    currentRoom.config.category,
    currentRoom.config.difficulty,
    currentRoom.config.totalBombs
  );
  const now = Date.now();
  currentRoom.questionDeckIds = deck.map((q) => q.id);
  currentRoom.currentRound = createRoundState(
    1,
    deck[0],
    playerIds[0],
    currentRoom.config.turnSeconds,
    now
  );
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    timestamp: now,
  };

  broadcastFromHost();
}

function attachHostListeners(hostPeer: Peer): void {
  hostPeer.on('connection', (conn) => {
    conn.on('data', (raw) => {
      const msg = raw as GuestMessage;
      if (!msg || typeof msg !== 'object') return;
      switch (msg.type) {
        case 'JOIN':
          hostApplyJoin(msg.playerId, msg.playerName, conn);
          break;
        case 'CUT_WIRE':
          hostApplyCutWire(msg.playerId, msg.wireIndex);
          break;
        case 'TIMEOUT':
          hostApplyTimeout(msg.expectedRoundNumber, msg.expectedActivePlayerId);
          break;
        case 'ADVANCE':
          hostApplyAdvance();
          break;
        case 'REMATCH':
          hostApplyStartOrRematch();
          break;
        case 'LEAVE':
          if (currentRoom && currentRoom.players[msg.playerId]) {
            if (currentRoom.status === 'waiting') {
              delete currentRoom.players[msg.playerId];
              currentRoom.playerOrder = currentRoom.playerOrder.filter((id) => id !== msg.playerId);
            } else {
              currentRoom.players[msg.playerId].connected = false;
              currentRoom.players[msg.playerId].lastSeen = Date.now();
            }
            broadcastFromHost();
          }
          break;
      }
    });

    conn.on('close', () => {
      if (!currentRoom) return;
      const guestId = currentRoom.playerOrder.find((id) => id !== currentRoom?.hostId);
      if (guestId && currentRoom.players[guestId]) {
        currentRoom.players[guestId].connected = false;
        currentRoom.players[guestId].lastSeen = Date.now();
        broadcastFromHost();
      }
    });
  });
}

// --- Public P2P Room API ---

export function subscribeP2PRoom(roomCode: string, cb: RoomSubscriber): () => void {
  subscribers.add(cb);
  if (currentRoom && currentRoom.code === normalizeCode(roomCode)) {
    cb(JSON.parse(JSON.stringify(currentRoom)) as RoomState, null);
  }
  return () => {
    subscribers.delete(cb);
  };
}

export async function p2pCreateRoom(
  playerName: string
): Promise<{ roomCode: string; playerId: string }> {
  cleanupPeer();
  const trimmedName = playerName.trim();
  const roomCode = generateRoomCode();
  const playerId = generatePlayerId();
  const avatar = generateAvatar();

  const room: RoomState = {
    code: roomCode,
    hostId: playerId,
    status: 'waiting',
    createdAt: Date.now(),
    config: { ...DEFAULT_ROOM_CONFIG },
    players: {
      [playerId]: {
        id: playerId,
        name: trimmedName,
        avatarColor: avatar.avatarColor,
        avatarShape: avatar.avatarShape,
        isHost: true,
        connected: true,
        lastSeen: Date.now(),
        score: 0,
        safeCuts: 0,
        explosions: 0,
        defusals: 0,
      },
    },
    playerOrder: [playerId],
    questionDeckIds: [],
    currentRound: null,
  };

  await new Promise<void>((resolve, reject) => {
    const newPeer = new Peer(`${PEER_PREFIX}${roomCode}`, PEER_OPTIONS);
    const timeout = window.setTimeout(() => {
      newPeer.destroy();
      reject(new Error('No se pudo abrir la sala P2P. Comprueba tu conexión e inténtalo de nuevo.'));
    }, 10000);

    newPeer.on('open', () => {
      window.clearTimeout(timeout);
      peer = newPeer;
      role = 'host';
      currentRoom = room;
      attachHostListeners(newPeer);
      broadcastFromHost();
      resolve();
    });

    newPeer.on('error', (err) => {
      window.clearTimeout(timeout);
      newPeer.destroy();
      reject(new Error(`Error de red al crear sala (${err.type}). Inténtalo de nuevo.`));
    });
  });

  return { roomCode, playerId };
}

export async function p2pJoinRoom(
  roomCode: string,
  playerName: string,
  existingPlayerId?: string
): Promise<{ roomCode: string; playerId: string }> {
  cleanupPeer();
  const normalized = normalizeCode(roomCode);
  const playerId = existingPlayerId ?? generatePlayerId();
  const trimmedName = playerName.trim();

  await new Promise<void>((resolve, reject) => {
    const guestPeer = new Peer(PEER_OPTIONS);
    let settled = false;

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      guestPeer.destroy();
      reject(new Error(message));
    };

    const timeout = window.setTimeout(() => {
      fail('No encontramos esa sala. Revisa el código o comprueba que el anfitrión siga conectado.');
    }, 10000);

    guestPeer.on('open', () => {
      const conn = guestPeer.connect(`${PEER_PREFIX}${normalized}`, { reliable: true });

      conn.on('open', () => {
        conn.send({
          type: 'JOIN',
          playerId,
          playerName: trimmedName,
        } satisfies GuestMessage);
      });

      conn.on('data', (raw) => {
        const msg = raw as HostMessage;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'ERROR') {
          fail(msg.message);
          return;
        }

        if (msg.type === 'STATE') {
          const synced = adjustTimestampsForGuest(msg.room, msg.hostNow);
          currentRoom = synced;
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            peer = guestPeer;
            activeConn = conn;
            role = 'guest';
            notifySubscribers(synced, null);
            resolve();
          } else {
            notifySubscribers(synced, null);
          }
        }
      });

      conn.on('close', () => {
        if (currentRoom && currentRoom.players[currentRoom.hostId]) {
          currentRoom.players[currentRoom.hostId].connected = false;
          notifySubscribers(currentRoom, null);
        }
      });

      conn.on('error', () => {
        fail('No se pudo conectar con la sala. Revisa el código.');
      });
    });

    guestPeer.on('error', (err) => {
      if (err.type === 'peer-unavailable') {
        fail('No encontramos esa sala. Revisa el código.');
      } else {
        fail(`Error de conexión (${err.type}). Inténtalo de nuevo.`);
      }
    });
  });

  return { roomCode: normalized, playerId };
}

export async function p2pReconnectRoom(
  roomCode: string,
  playerId: string,
  playerName: string
): Promise<boolean> {
  const normalized = normalizeCode(roomCode);
  const snapshot = loadHostSnapshot();

  // If this browser was the host of this room, restore host peer & snapshot
  if (snapshot && snapshot.code === normalized && snapshot.hostId === playerId) {
    try {
      cleanupPeer();
      await new Promise<void>((resolve, reject) => {
        const restoredPeer = new Peer(`${PEER_PREFIX}${normalized}`, PEER_OPTIONS);
        const timeout = window.setTimeout(() => {
          restoredPeer.destroy();
          reject(new Error('Timeout'));
        }, 8000);

        restoredPeer.on('open', () => {
          window.clearTimeout(timeout);
          peer = restoredPeer;
          role = 'host';
          currentRoom = snapshot;
          if (currentRoom.players[playerId]) {
            currentRoom.players[playerId].connected = true;
            currentRoom.players[playerId].lastSeen = Date.now();
          }
          attachHostListeners(restoredPeer);
          broadcastFromHost();
          resolve();
        });

        restoredPeer.on('error', () => {
          window.clearTimeout(timeout);
          restoredPeer.destroy();
          reject(new Error('Restore failed'));
        });
      });
      return true;
    } catch {
      saveHostSnapshot(null);
      return false;
    }
  }

  // Otherwise try reconnecting as guest
  try {
    await p2pJoinRoom(normalized, playerName, playerId);
    return true;
  } catch {
    return false;
  }
}

export async function p2pLeaveRoom(_roomCode: string, playerId: string): Promise<void> {
  if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'LEAVE', playerId } satisfies GuestMessage);
  }
  if (role === 'host') {
    saveHostSnapshot(null);
  }
  currentRoom = null;
  cleanupPeer();
  notifySubscribers(null, null);
}

export async function p2pUpdateRoomConfig(
  _roomCode: string,
  config: Partial<RoomConfig>
): Promise<void> {
  if (role !== 'host' || !currentRoom) return;
  currentRoom.config = { ...currentRoom.config, ...config };
  broadcastFromHost();
}

export async function p2pStartGame(_roomCode: string): Promise<void> {
  if (role !== 'host' || !currentRoom) return;
  hostApplyStartOrRematch();
}

export async function p2pCutWire(
  _roomCode: string,
  playerId: string,
  wireIndex: number
): Promise<void> {
  if (role === 'host') {
    hostApplyCutWire(playerId, wireIndex);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'CUT_WIRE', playerId, wireIndex } satisfies GuestMessage);
  }
}

export async function p2pHandleTurnTimeout(
  _roomCode: string,
  expectedRoundNumber: number,
  expectedActivePlayerId: string
): Promise<void> {
  if (role === 'host') {
    hostApplyTimeout(expectedRoundNumber, expectedActivePlayerId);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({
      type: 'TIMEOUT',
      expectedRoundNumber,
      expectedActivePlayerId,
    } satisfies GuestMessage);
  }
}

export async function p2pAdvanceToNextRound(_roomCode: string): Promise<void> {
  if (role === 'host') {
    hostApplyAdvance();
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'ADVANCE' } satisfies GuestMessage);
  }
}

export async function p2pRequestRematch(_roomCode: string): Promise<void> {
  if (role === 'host') {
    hostApplyStartOrRematch();
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'REMATCH' } satisfies GuestMessage);
  }
}
