import mqtt, { type MqttClient } from 'mqtt';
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
} from '../types/game';

const MQTT_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
const TOPIC_PREFIX = 'boom-duelo-1v1/v2/rooms';
const HOST_STATE_KEY = 'boom_p2p_host_state_v2';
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

const SPECIAL_MODIFIERS: readonly BombModifier[] = [
  'double_detonator',
  'express',
  'blackout',
  'betting',
];

const DEFAULT_ROOM_CONFIG: RoomConfig = {
  totalBombs: 10,
  difficulty: 'mixto',
  turnSeconds: 30,
  category: 'Cultura General Mix',
  specialBombsEnabled: true,
  gadgetsEnabled: true,
};

type GuestAction =
  | { type: 'JOIN'; playerId: string; playerName: string; ts: number }
  | { type: 'CUT_WIRE'; playerId: string; wireIndex: number; ts: number }
  | {
      type: 'TIMEOUT';
      expectedRoundNumber: number;
      expectedActivePlayerId: string;
      ts: number;
    }
  | { type: 'ADVANCE'; ts: number }
  | { type: 'REMATCH'; ts: number }
  | { type: 'LEAVE'; playerId: string; ts: number }
  | {
      type: 'USE_GADGET';
      playerId: string;
      gadget: GadgetType;
      targetGadgetIndex?: number;
      ts: number;
    }
  | { type: 'PLACE_BET'; playerId: string; amount: number; ts: number }
  | { type: 'RESOLVE_BET_TIMEOUT'; roundNumber: number; ts: number }
  | { type: 'HOVER_WIRE'; playerId: string; wireIndex: number | null; ts: number }
  | { type: 'SEND_TAUNT'; playerId: string; text: string; ts: number };

interface RetainedStatePayload {
  room?: RoomState;
  hostNow?: number;
  error?: { targetPlayerId: string; message: string };
}

type RoomSubscriber = (room: RoomState | null, error?: string | null) => void;

let role: 'host' | 'guest' | null = null;
let activeRoomCode: string | null = null;
let mqttClient: MqttClient | null = null;
let currentRoom: RoomState | null = null;
let visibilityCleanup: (() => void) | null = null;
let hostHeartbeatTimer: number | null = null;
const subscribers = new Set<RoomSubscriber>();

function stateTopic(code: string): string {
  return `${TOPIC_PREFIX}/${normalizeCode(code)}/state`;
}

function actionsTopic(code: string): string {
  return `${TOPIC_PREFIX}/${normalizeCode(code)}/actions`;
}

function joinTopic(code: string): string {
  return `${TOPIC_PREFIX}/${normalizeCode(code)}/join`;
}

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

function randomGadget(): GadgetType {
  return ALL_GADGETS[Math.floor(Math.random() * ALL_GADGETS.length)];
}

function dealInitialGadgets(enabled: boolean): GadgetType[] {
  if (!enabled) return [];
  return [randomGadget(), randomGadget()];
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
    const candidates = SPECIAL_MODIFIERS.filter((m) => m !== previousModifier);
    const pool = candidates.length > 0 ? candidates : SPECIAL_MODIFIERS;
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
  modifier: BombModifier,
  supplyDropNotice: string | null = null
): RoundState {
  const wires = buildWiresForQuestion(question);

  if (modifier === 'double_detonator') {
    const falseWires = wires.filter((w) => !w.isCorrect);
    if (falseWires.length > 0) {
      const picked = falseWires[Math.floor(Math.random() * falseWires.length)];
      picked.isOverloaded = true;
    }
  }

  const introEndsAt = now + INTRO_CINEMATIC_MS;
  const effectiveTurnSeconds =
    modifier === 'express' ? Math.max(10, Math.round(config.turnSeconds / 2)) : config.turnSeconds;
  const modifierMultiplier = BOMB_MODIFIER_META[modifier].multiplier;

  let bettingPhase: RoundState['bettingPhase'] = null;
  let roundStartedAt = introEndsAt;
  let turnStartedAt = introEndsAt;
  let turnDeadline = introEndsAt + effectiveTurnSeconds * 1000;

  if (modifier === 'betting') {
    const bets: Record<string, number | null> = {};
    for (const pid of playerIds) {
      bets[pid] = null;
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
  if (!currentRoom || !activeRoomCode) return;
  saveHostSnapshot(currentRoom);

  if (mqttClient && mqttClient.connected) {
    const payload: RetainedStatePayload = {
      room: currentRoom,
      hostNow: Date.now(),
    };
    mqttClient.publish(stateTopic(activeRoomCode), JSON.stringify(payload), {
      qos: 1,
      retain: true,
    });
  }

  notifySubscribers(currentRoom, null);
}

function adjustTimestampsForGuest(room: RoomState, hostNow: number): RoomState {
  const offset = Date.now() - hostNow;
  if (!room.currentRound || Math.abs(offset) < 100) return room;
  const round: RoundState = { ...room.currentRound };
  round.introEndsAt = round.introEndsAt + offset;
  round.roundStartedAt = round.roundStartedAt + offset;
  round.turnStartedAt = round.turnStartedAt + offset;
  round.turnDeadline = round.turnDeadline + offset;
  if (round.resultEndsAt !== null) {
    round.resultEndsAt = round.resultEndsAt + offset;
  }
  if (round.bettingPhase) {
    round.bettingPhase = {
      ...round.bettingPhase,
      endsAt: round.bettingPhase.endsAt + offset,
    };
  }
  return { ...room, currentRound: round };
}

function cleanupConnection(): void {
  if (hostHeartbeatTimer !== null) {
    window.clearInterval(hostHeartbeatTimer);
    hostHeartbeatTimer = null;
  }
  if (visibilityCleanup) {
    visibilityCleanup();
    visibilityCleanup = null;
  }
  try {
    if (mqttClient) {
      mqttClient.end(true);
      mqttClient = null;
    }
  } catch {
    // Ignore cleanup errors
  }
  role = null;
  activeRoomCode = null;
}

function attachVisibilityReconnect(client: MqttClient): void {
  if (visibilityCleanup) {
    visibilityCleanup();
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      if (!client.connected) {
        try {
          client.reconnect();
        } catch {
          // Ignore reconnect errors
        }
      } else if (role === 'host' && currentRoom) {
        broadcastFromHost();
      }
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);
  visibilityCleanup = () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onVisible);
  };
}

function connectMqttClient(): Promise<MqttClient> {
  return new Promise((resolve, reject) => {
    const clientId = `boom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const client = mqtt.connect(MQTT_BROKER_URL, {
      clientId,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 1500,
      connectTimeout: 8000,
    });

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        client.end(true);
        reject(new Error('No se pudo conectar al servidor de salas. Revisa tu conexión.'));
      }
    }, 9000);

    client.once('connect', () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      attachVisibilityReconnect(client);
      resolve(client);
    });

    client.once('error', () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      client.end(true);
      reject(new Error('Error de red al conectar con el servidor de salas.'));
    });
  });
}

function sendGuestAction(action: GuestAction): void {
  if (!mqttClient || !activeRoomCode) return;
  mqttClient.publish(actionsTopic(activeRoomCode), JSON.stringify(action), { qos: 1 });
}

// --- Host authoritative mutations ---

function hostSendError(targetPlayerId: string, message: string): void {
  if (!mqttClient || !activeRoomCode || !mqttClient.connected) return;
  const payload: RetainedStatePayload = {
    error: { targetPlayerId, message },
  };
  mqttClient.publish(stateTopic(activeRoomCode), JSON.stringify(payload), { qos: 1 });
}

function hostApplyJoin(playerId: string, playerName: string): void {
  if (!currentRoom) return;

  const existing = currentRoom.players[playerId];
  if (existing) {
    existing.connected = true;
    existing.lastSeen = Date.now();
    broadcastFromHost();
    return;
  }

  const playerCount = Object.keys(currentRoom.players).length;
  if (playerCount >= 2) {
    hostSendError(playerId, 'Esa sala ya está llena.');
    return;
  }
  if (currentRoom.status !== 'waiting') {
    hostSendError(playerId, 'La partida ya ha empezado.');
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
    streak: 0,
    maxStreak: 0,
    gadgets: [],
  };

  currentRoom.players[playerId] = guestPlayer;
  if (!currentRoom.playerOrder.includes(playerId)) {
    currentRoom.playerOrder.push(playerId);
  }

  // Clear retained join message once processed
  if (mqttClient && activeRoomCode) {
    mqttClient.publish(joinTopic(activeRoomCode), '', { qos: 1, retain: true });
  }

  broadcastFromHost();
}

function applyGadgetEffectOnHost(
  room: RoomState,
  round: RoundState,
  playerId: string,
  rivalId: string,
  gadget: GadgetType
): boolean {
  switch (gadget) {
    case 'double_or_nothing':
      if (round.doubleOrNothingActive) return false;
      round.doubleOrNothingActive = true;
      round.doubleOrNothingBy = playerId;
      return true;
    case 'shield_fuse':
      if (round.shieldActiveFor === playerId) return false;
      round.shieldActiveFor = playerId;
      return true;
    case 'handcuffs':
      if (round.handcuffedPlayerId === rivalId) return false;
      round.handcuffedPlayerId = rivalId;
      return true;
    case 'remote_snip': {
      const safeUncut = round.wires.filter((w) => !w.cut && !w.isCorrect && !w.isOverloaded);
      if (safeUncut.length < 2) return false;
      const target = safeUncut[Math.floor(Math.random() * safeUncut.length)];
      target.cut = true;
      target.cutBy = playerId;
      target.result = 'remote';
      return true;
    }
    case 'adrenaline':
      return false;
  }
}

function hostApplyUseGadget(
  playerId: string,
  gadget: GadgetType,
  targetGadgetIndex?: number
): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  const now = Date.now();

  if (
    round.outcome !== 'playing' ||
    round.bettingPhase?.active ||
    now < round.introEndsAt - 200 ||
    round.activePlayerId !== playerId
  ) {
    return;
  }

  const player = currentRoom.players[playerId];
  const rivalId = getRivalId(currentRoom, playerId);
  const rival = rivalId ? currentRoom.players[rivalId] : null;
  if (!player || !rival || !rivalId) return;

  const gadgets = Array.isArray(player.gadgets) ? player.gadgets : [];
  const ownIdx = gadgets.indexOf(gadget);
  if (ownIdx === -1) return;

  if (gadget === 'adrenaline') {
    const rivalGadgets = Array.isArray(rival.gadgets) ? rival.gadgets : [];
    let stealIdx = -1;
    if (
      typeof targetGadgetIndex === 'number' &&
      targetGadgetIndex >= 0 &&
      targetGadgetIndex < rivalGadgets.length &&
      rivalGadgets[targetGadgetIndex] !== 'adrenaline'
    ) {
      stealIdx = targetGadgetIndex;
    } else {
      stealIdx = rivalGadgets.findIndex((g) => g !== 'adrenaline');
    }

    if (stealIdx === -1) return;
    const stolenGadget = rivalGadgets[stealIdx];
    const applied = applyGadgetEffectOnHost(currentRoom, round, playerId, rivalId, stolenGadget);
    if (!applied) return;

    gadgets.splice(ownIdx, 1);
    rivalGadgets.splice(stealIdx, 1);
    player.gadgets = gadgets;
    rival.gadgets = rivalGadgets;

    currentRoom.lastEvent = {
      type: 'gadget_used',
      byPlayerId: playerId,
      gadget: 'adrenaline',
      timestamp: now,
    };
    broadcastFromHost();
    return;
  }

  const applied = applyGadgetEffectOnHost(currentRoom, round, playerId, rivalId, gadget);
  if (!applied) return;

  gadgets.splice(ownIdx, 1);
  player.gadgets = gadgets;
  currentRoom.lastEvent = {
    type: 'gadget_used',
    byPlayerId: playerId,
    gadget,
    timestamp: now,
  };
  broadcastFromHost();
}

function finalizeBettingOnHost(room: RoomState, byPlayerId: string | null, now: number): void {
  const round = room.currentRound;
  if (!round || !round.bettingPhase || !round.bettingPhase.active) return;

  const playerIds = room.playerOrder.filter((id) => Boolean(room.players[id]));
  let totalAdded = 0;

  for (const pid of playerIds) {
    const rawBet = round.bettingPhase.bets[pid];
    const bet = typeof rawBet === 'number' && rawBet > 0 ? rawBet : 0;
    round.bettingPhase.bets[pid] = bet;
    const player = room.players[pid];
    if (player && bet > 0) {
      const deduction = Math.min(player.score, bet);
      player.score -= deduction;
      totalAdded += bet;
    }
  }

  round.pot += totalAdded;
  round.bettingPhase.active = false;
  round.roundStartedAt = now;
  round.turnStartedAt = now;
  round.turnDeadline = now + round.effectiveTurnSeconds * 1000;

  room.lastEvent = {
    type: 'bet_locked',
    byPlayerId,
    timestamp: now,
  };
}

function hostApplyPlaceBet(playerId: string, amount: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (!round.bettingPhase || !round.bettingPhase.active) return;
  if (!currentRoom.players[playerId]) return;
  if (!(BET_OPTIONS as readonly number[]).includes(amount)) return;

  round.bettingPhase.bets[playerId] = amount;

  const playerIds = currentRoom.playerOrder.filter((id) => Boolean(currentRoom?.players[id]));
  const allPlaced = playerIds.every(
    (pid) => round.bettingPhase!.bets[pid] !== null && round.bettingPhase!.bets[pid] !== undefined
  );

  if (allPlaced) {
    finalizeBettingOnHost(currentRoom, playerId, Date.now());
  }

  broadcastFromHost();
}

function hostApplyResolveBettingTimeout(roundNumber: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.roundNumber !== roundNumber || !round.bettingPhase || !round.bettingPhase.active) {
    return;
  }
  const now = Date.now();
  if (now < round.bettingPhase.endsAt - 200) return;

  finalizeBettingOnHost(currentRoom, null, now);
  broadcastFromHost();
}

function hostApplyCutWire(playerId: string, wireIndex: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  const now = Date.now();

  if (
    round.outcome !== 'playing' ||
    round.bettingPhase?.active ||
    now < round.introEndsAt - 200 ||
    round.activePlayerId !== playerId
  ) {
    return;
  }

  const wire = round.wires[wireIndex];
  if (!wire || wire.cut) return;

  const rivalId = getRivalId(currentRoom, playerId);
  if (!rivalId) return;

  const activePlayer = currentRoom.players[playerId];
  const rivalPlayer = currentRoom.players[rivalId];
  if (!activePlayer || !rivalPlayer) return;

  const isDeadly = wire.isCorrect || Boolean(wire.isOverloaded);
  const doubleMult = round.doubleOrNothingActive ? 2 : 1;

  if (!isDeadly) {
    wire.cut = true;
    wire.cutBy = playerId;
    wire.result = 'safe';

    activePlayer.safeCuts += 1;
    activePlayer.streak = (activePlayer.streak ?? 0) + 1;
    activePlayer.maxStreak = Math.max(activePlayer.maxStreak ?? 0, activePlayer.streak);

    const streakMult = getStreakMultiplier(activePlayer.streak);
    const points = Math.round(
      100 *
        DIFFICULTY_MULTIPLIERS[round.difficulty] *
        round.modifierMultiplier *
        streakMult *
        doubleMult
    );
    round.pot += points;

    round.doubleOrNothingActive = false;
    round.doubleOrNothingBy = null;
    round.hoverWireIndex = null;

    const remainingSafe = round.wires.filter(
      (w) => !w.cut && !w.isCorrect && !w.isOverloaded
    ).length;

    if (remainingSafe === 0) {
      const bonus = Math.round(300 * round.modifierMultiplier * doubleMult);
      const awarded = round.pot + bonus;
      round.outcome = 'defused';
      round.winnerId = playerId;
      round.loserId = null;
      round.awardedPoints = awarded;
      round.resultEndsAt = now + RESULT_DURATION_MS;
      round.shieldActiveFor = null;
      round.handcuffedPlayerId = null;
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
      if (round.handcuffedPlayerId === rivalId) {
        round.activePlayerId = playerId;
        round.handcuffedPlayerId = null;
      } else {
        round.activePlayerId = rivalId;
      }
      round.turnStartedAt = now;
      round.turnDeadline = now + round.effectiveTurnSeconds * 1000;
      currentRoom.lastEvent = {
        type: 'safe_cut',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      };
    }
  } else {
    if (round.shieldActiveFor === playerId) {
      wire.cut = true;
      wire.cutBy = playerId;
      wire.result = 'shielded';

      round.shieldActiveFor = null;
      round.doubleOrNothingActive = false;
      round.doubleOrNothingBy = null;
      round.hoverWireIndex = null;

      const remainingDeadly = round.wires.filter(
        (w) => !w.cut && (w.isCorrect || Boolean(w.isOverloaded))
      ).length;

      if (remainingDeadly === 0) {
        const awarded = round.pot;
        round.outcome = 'defused';
        round.winnerId = playerId;
        round.loserId = null;
        round.awardedPoints = awarded;
        round.resultEndsAt = now + RESULT_DURATION_MS;
        round.handcuffedPlayerId = null;
        activePlayer.score += awarded;
        activePlayer.defusals += 1;
        currentRoom.status = 'round_result';
      } else {
        if (round.handcuffedPlayerId === rivalId) {
          round.activePlayerId = playerId;
          round.handcuffedPlayerId = null;
        } else {
          round.activePlayerId = rivalId;
        }
        round.turnStartedAt = now;
        round.turnDeadline = now + round.effectiveTurnSeconds * 1000;
      }

      currentRoom.lastEvent = {
        type: 'shield_saved',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      };
    } else {
      wire.cut = true;
      wire.cutBy = playerId;
      wire.result = 'detonated';

      activePlayer.streak = 0;
      activePlayer.explosions += 1;

      const bonus = Math.round(200 * round.modifierMultiplier);
      const awarded = Math.round((round.pot + bonus) * doubleMult);

      round.outcome = 'exploded';
      round.loserId = playerId;
      round.winnerId = rivalId;
      round.triggeredWireIndex = wireIndex;
      round.awardedPoints = awarded;
      round.resultEndsAt = now + RESULT_DURATION_MS;
      round.doubleOrNothingActive = false;
      round.doubleOrNothingBy = null;
      round.shieldActiveFor = null;
      round.handcuffedPlayerId = null;
      round.hoverWireIndex = null;

      rivalPlayer.score += awarded;
      currentRoom.status = 'round_result';
      currentRoom.lastEvent = {
        type: 'exploded',
        byPlayerId: playerId,
        wireIndex,
        timestamp: now,
      };
    }
  }

  broadcastFromHost();
}

function hostApplyTimeout(expectedRoundNumber: number, expectedActivePlayerId: string): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (
    round.outcome !== 'playing' ||
    round.bettingPhase?.active ||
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

  const bombWire = round.wires.find((w) => w.isCorrect && !w.cut) ?? round.wires.find((w) => w.isCorrect);
  if (bombWire) {
    bombWire.result = 'detonated';
    round.triggeredWireIndex = bombWire.index;
  }

  activePlayer.streak = 0;
  activePlayer.explosions += 1;

  const doubleMult = round.doubleOrNothingActive ? 2 : 1;
  const bonus = Math.round(200 * round.modifierMultiplier);
  const awarded = Math.round((round.pot + bonus) * doubleMult);

  round.outcome = 'timeout';
  round.loserId = expectedActivePlayerId;
  round.winnerId = rivalId;
  round.awardedPoints = awarded;
  round.resultEndsAt = now + RESULT_DURATION_MS;
  round.doubleOrNothingActive = false;
  round.doubleOrNothingBy = null;
  round.shieldActiveFor = null;
  round.handcuffedPlayerId = null;
  round.hoverWireIndex = null;

  rivalPlayer.score += awarded;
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

  const nextRoundNumber = prevRound.roundNumber + 1;
  const nextIndex = prevRound.roundNumber;
  const nextQuestionId = currentRoom.questionDeckIds[nextIndex];
  const question =
    (nextQuestionId ? getQuestionById(nextQuestionId) : undefined) ??
    buildQuestionDeck(currentRoom.config.category, currentRoom.config.difficulty, 1)[0];

  const playerIds = currentRoom.playerOrder.filter((id) => Boolean(currentRoom?.players[id]));

  let supplyDropNotice: string | null = null;
  if (currentRoom.config.gadgetsEnabled && nextRoundNumber >= 3 && nextRoundNumber % 2 === 1) {
    let anyDealt = false;
    for (const pid of playerIds) {
      const p = currentRoom.players[pid];
      const currentGadgets = Array.isArray(p.gadgets) ? p.gadgets : [];
      if (currentGadgets.length < MAX_GADGET_SLOTS) {
        currentGadgets.push(randomGadget());
        p.gadgets = currentGadgets;
        anyDealt = true;
      }
    }
    if (anyDealt) {
      supplyDropNotice = '+1 GADGET EN LA BANDEJA';
    }
  }

  const modifier = pickBombModifier(
    nextRoundNumber,
    currentRoom.config.totalBombs,
    currentRoom.config.specialBombsEnabled,
    prevRound.modifier
  );

  const nextStarter = getRivalId(currentRoom, prevRound.startingPlayerId) ?? currentRoom.hostId;
  currentRoom.currentRound = createRoundState(
    nextRoundNumber,
    question,
    nextStarter,
    currentRoom.config,
    playerIds,
    now,
    modifier,
    supplyDropNotice
  );
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    modifier,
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
    p.streak = 0;
    p.maxStreak = 0;
    p.gadgets = dealInitialGadgets(currentRoom.config.gadgetsEnabled);
  }

  const deck = buildQuestionDeck(
    currentRoom.config.category,
    currentRoom.config.difficulty,
    currentRoom.config.totalBombs
  );
  const now = Date.now();
  const modifier = pickBombModifier(
    1,
    currentRoom.config.totalBombs,
    currentRoom.config.specialBombsEnabled
  );

  currentRoom.questionDeckIds = deck.map((q) => q.id);
  currentRoom.currentRound = createRoundState(
    1,
    deck[0],
    playerIds[0],
    currentRoom.config,
    playerIds,
    now,
    modifier,
    null
  );
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    modifier,
    timestamp: now,
  };

  broadcastFromHost();
}

function hostApplyHoverWire(playerId: string, wireIndex: number | null): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.activePlayerId !== playerId || round.outcome !== 'playing') return;
  if (round.hoverWireIndex === wireIndex) return;

  round.hoverWireIndex = wireIndex;
  broadcastFromHost();
}

function hostApplySendTaunt(playerId: string, text: string): void {
  if (!currentRoom) return;
  const player = currentRoom.players[playerId];
  const cleanText = text.trim().slice(0, 80);
  if (!player || !cleanText) return;

  const now = Date.now();
  currentRoom.lastTaunt = {
    id: `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fromPlayerId: playerId,
    fromPlayerName: player.name,
    text: cleanText,
    timestamp: now,
  };
  broadcastFromHost();
}

function attachHostMessageHandler(client: MqttClient, roomCode: string): void {
  const aTopic = actionsTopic(roomCode);
  const jTopic = joinTopic(roomCode);

  client.subscribe([aTopic, jTopic], { qos: 1 });

  // Periodic heartbeat while waiting so guests always discover the room even without broker retain
  if (hostHeartbeatTimer !== null) {
    window.clearInterval(hostHeartbeatTimer);
  }
  hostHeartbeatTimer = window.setInterval(() => {
    if (role === 'host' && currentRoom && currentRoom.status === 'waiting' && client.connected) {
      broadcastFromHost();
    }
  }, 2500);

  client.on('reconnect', () => {
    client.subscribe([aTopic, jTopic], { qos: 1 });
    broadcastFromHost();
  });

  client.on('message', (topic, payload) => {
    const raw = payload.toString('utf8').trim();
    if (!raw) return;

    let msg: GuestAction;
    try {
      msg = JSON.parse(raw) as GuestAction;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (topic === jTopic && msg.type === 'JOIN') {
      hostApplyJoin(msg.playerId, msg.playerName);
      return;
    }

    switch (msg.type) {
      case 'JOIN':
        hostApplyJoin(msg.playerId, msg.playerName);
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
      case 'USE_GADGET':
        hostApplyUseGadget(msg.playerId, msg.gadget, msg.targetGadgetIndex);
        break;
      case 'PLACE_BET':
        hostApplyPlaceBet(msg.playerId, msg.amount);
        break;
      case 'RESOLVE_BET_TIMEOUT':
        hostApplyResolveBettingTimeout(msg.roundNumber);
        break;
      case 'HOVER_WIRE':
        hostApplyHoverWire(msg.playerId, msg.wireIndex);
        break;
      case 'SEND_TAUNT':
        hostApplySendTaunt(msg.playerId, msg.text);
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
}

// --- Public Realtime API (MQTT-over-WSS) ---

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
  cleanupConnection();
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
        streak: 0,
        maxStreak: 0,
        gadgets: [],
      },
    },
    playerOrder: [playerId],
    questionDeckIds: [],
    currentRound: null,
  };

  const client = await connectMqttClient();
  mqttClient = client;
  role = 'host';
  activeRoomCode = roomCode;
  currentRoom = room;

  attachHostMessageHandler(client, roomCode);
  broadcastFromHost();

  return { roomCode, playerId };
}

export async function p2pJoinRoom(
  roomCode: string,
  playerName: string,
  existingPlayerId?: string
): Promise<{ roomCode: string; playerId: string }> {
  cleanupConnection();
  const normalized = normalizeCode(roomCode);
  const playerId = existingPlayerId ?? generatePlayerId();
  const trimmedName = playerName.trim();

  const client = await connectMqttClient();
  const sTopic = stateTopic(normalized);
  const aTopic = actionsTopic(normalized);
  const jTopic = joinTopic(normalized);

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let retryInterval: number | null = null;

    const clearTimers = () => {
      window.clearTimeout(notFoundTimer);
      if (retryInterval !== null) {
        window.clearInterval(retryInterval);
        retryInterval = null;
      }
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      clearTimers();
      client.end(true);
      reject(new Error(message));
    };

    const succeed = (syncedRoom: RoomState) => {
      if (settled) return;
      settled = true;
      clearTimers();
      mqttClient = client;
      role = 'guest';
      activeRoomCode = normalized;
      currentRoom = syncedRoom;
      notifySubscribers(syncedRoom, null);
      resolve();
    };

    const sendJoinPing = () => {
      if (settled || !client.connected) return;
      const joinMsg: GuestAction = {
        type: 'JOIN',
        playerId,
        playerName: trimmedName,
        ts: Date.now(),
      };
      const msgStr = JSON.stringify(joinMsg);
      client.publish(aTopic, msgStr, { qos: 1 });
      client.publish(jTopic, msgStr, { qos: 1, retain: true });
    };

    const notFoundTimer = window.setTimeout(() => {
      fail('No encontramos esa sala. Revisa el código.');
    }, 8000);

    client.on('reconnect', () => {
      client.subscribe(sTopic, { qos: 1 });
    });

    client.on('message', (topic, payload) => {
      if (topic !== sTopic) return;
      const raw = payload.toString('utf8').trim();
      if (!raw) {
        if (settled) {
          currentRoom = null;
          notifySubscribers(null, 'La sala se ha cerrado.');
        }
        return;
      }

      let parsed: RetainedStatePayload;
      try {
        parsed = JSON.parse(raw) as RetainedStatePayload;
      } catch {
        return;
      }
      if (!parsed) return;

      if (parsed.error && parsed.error.targetPlayerId === playerId) {
        fail(parsed.error.message);
        return;
      }

      if (!parsed.room) return;

      const synced = adjustTimestampsForGuest(parsed.room, parsed.hostNow ?? Date.now());

      if (settled) {
        currentRoom = synced;
        notifySubscribers(synced, null);
        return;
      }

      const alreadyIn = Boolean(synced.players[playerId]);
      const count = Object.keys(synced.players).length;

      if (alreadyIn) {
        succeed(synced);
        return;
      }

      if (count >= 2) {
        fail('Esa sala ya está llena.');
        return;
      }
      if (synced.status !== 'waiting') {
        fail('La partida ya ha empezado.');
        return;
      }

      // Room exists and has a slot open: ping host immediately to register us
      sendJoinPing();
    });

    // Subscribe to state topic and immediately send active JOIN ping + periodic retries
    client.subscribe(sTopic, { qos: 1 }, () => {
      sendJoinPing();
      retryInterval = window.setInterval(() => {
        sendJoinPing();
      }, 1200);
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

  if (snapshot && snapshot.code === normalized && snapshot.hostId === playerId) {
    try {
      cleanupConnection();
      const client = await connectMqttClient();
      mqttClient = client;
      role = 'host';
      activeRoomCode = normalized;
      currentRoom = snapshot;
      if (currentRoom.players[playerId]) {
        currentRoom.players[playerId].connected = true;
        currentRoom.players[playerId].lastSeen = Date.now();
      }
      attachHostMessageHandler(client, normalized);
      broadcastFromHost();
      return true;
    } catch {
      saveHostSnapshot(null);
      return false;
    }
  }

  try {
    await p2pJoinRoom(normalized, playerName, playerId);
    return true;
  } catch {
    return false;
  }
}

export async function p2pLeaveRoom(_roomCode: string, playerId: string): Promise<void> {
  if (role === 'guest' && mqttClient && activeRoomCode) {
    sendGuestAction({ type: 'LEAVE', playerId, ts: Date.now() });
  }
  if (role === 'host') {
    if (mqttClient && activeRoomCode && mqttClient.connected) {
      mqttClient.publish(stateTopic(activeRoomCode), '', { qos: 1, retain: true });
      mqttClient.publish(joinTopic(activeRoomCode), '', { qos: 1, retain: true });
    }
    saveHostSnapshot(null);
  }
  currentRoom = null;
  cleanupConnection();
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
  } else if (role === 'guest') {
    sendGuestAction({ type: 'CUT_WIRE', playerId, wireIndex, ts: Date.now() });
  }
}

export async function p2pHandleTurnTimeout(
  _roomCode: string,
  expectedRoundNumber: number,
  expectedActivePlayerId: string
): Promise<void> {
  if (role === 'host') {
    hostApplyTimeout(expectedRoundNumber, expectedActivePlayerId);
  } else if (role === 'guest') {
    sendGuestAction({
      type: 'TIMEOUT',
      expectedRoundNumber,
      expectedActivePlayerId,
      ts: Date.now(),
    });
  }
}

export async function p2pAdvanceToNextRound(_roomCode: string): Promise<void> {
  if (role === 'host') {
    hostApplyAdvance();
  } else if (role === 'guest') {
    sendGuestAction({ type: 'ADVANCE', ts: Date.now() });
  }
}

export async function p2pRequestRematch(_roomCode: string): Promise<void> {
  if (role === 'host') {
    hostApplyStartOrRematch();
  } else if (role === 'guest') {
    sendGuestAction({ type: 'REMATCH', ts: Date.now() });
  }
}

export async function p2pUseGadget(
  _roomCode: string,
  playerId: string,
  gadget: GadgetType,
  targetGadgetIndex?: number
): Promise<void> {
  if (role === 'host') {
    hostApplyUseGadget(playerId, gadget, targetGadgetIndex);
  } else if (role === 'guest') {
    sendGuestAction({
      type: 'USE_GADGET',
      playerId,
      gadget,
      targetGadgetIndex,
      ts: Date.now(),
    });
  }
}

export async function p2pPlaceBet(
  _roomCode: string,
  playerId: string,
  amount: number
): Promise<void> {
  if (role === 'host') {
    hostApplyPlaceBet(playerId, amount);
  } else if (role === 'guest') {
    sendGuestAction({ type: 'PLACE_BET', playerId, amount, ts: Date.now() });
  }
}

export async function p2pResolveBettingTimeout(
  _roomCode: string,
  roundNumber: number
): Promise<void> {
  if (role === 'host') {
    hostApplyResolveBettingTimeout(roundNumber);
  } else if (role === 'guest') {
    sendGuestAction({ type: 'RESOLVE_BET_TIMEOUT', roundNumber, ts: Date.now() });
  }
}

export async function p2pSetHoverWire(
  _roomCode: string,
  playerId: string,
  wireIndex: number | null
): Promise<void> {
  if (role === 'host') {
    hostApplyHoverWire(playerId, wireIndex);
  } else if (role === 'guest') {
    sendGuestAction({ type: 'HOVER_WIRE', playerId, wireIndex, ts: Date.now() });
  }
}

export async function p2pSendTaunt(
  _roomCode: string,
  playerId: string,
  text: string
): Promise<void> {
  if (role === 'host') {
    hostApplySendTaunt(playerId, text);
  } else if (role === 'guest') {
    sendGuestAction({ type: 'SEND_TAUNT', playerId, text, ts: Date.now() });
  }
}
