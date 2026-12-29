import Peer, { type DataConnection } from 'peerjs';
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

const PEER_PREFIX = 'boom-duelo-1v1-sala-';
const HOST_STATE_KEY = 'boom_p2p_host_state_v1';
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
  | { type: 'LEAVE'; playerId: string }
  | { type: 'PLACE_BET'; playerId: string; amount: number }
  | { type: 'RESOLVE_BET_TIMEOUT'; roundNumber: number }
  | { type: 'USE_GADGET'; playerId: string; gadget: GadgetType; targetGadgetIndex?: number }
  | { type: 'HOVER_WIRE'; playerId: string; wireIndex: number | null }
  | { type: 'TAUNT'; playerId: string; text: string };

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
    streak: 0,
    maxStreak: 0,
    gadgets: [],
  };

  currentRoom.players[playerId] = guestPlayer;
  if (!currentRoom.playerOrder.includes(playerId)) {
    currentRoom.playerOrder.push(playerId);
  }
  activeConn = conn;
  broadcastFromHost();
}

function finalizeBettingPhase(room: RoomState, byPlayerId: string | null, now: number): void {
  const round = room.currentRound;
  if (!round || !round.bettingPhase) return;

  const order = Array.isArray(room.playerOrder) ? room.playerOrder : Object.keys(room.players);
  for (const id of order) {
    const player = room.players[id];
    if (!player) continue;
    const rawBet = round.bettingPhase.bets[id];
    const bet = typeof rawBet === 'number' ? rawBet : 0;
    round.bettingPhase.bets[id] = bet;
    const deducted = Math.min(player.score, bet);
    player.score = Math.max(0, player.score - deducted);
    round.pot += bet;
  }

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
  if (round.outcome !== 'playing' || !round.bettingPhase || !round.bettingPhase.active) return;
  if (!(BET_OPTIONS as readonly number[]).includes(amount)) return;
  if (!currentRoom.players[playerId]) return;
  if (typeof round.bettingPhase.bets[playerId] === 'number') return;

  round.bettingPhase.bets[playerId] = amount;

  const order = Array.isArray(currentRoom.playerOrder)
    ? currentRoom.playerOrder
    : Object.keys(currentRoom.players);
  const allBet = order.every((id) => typeof round.bettingPhase?.bets[id] === 'number');

  if (allBet) {
    finalizeBettingPhase(currentRoom, playerId, Date.now());
  }

  broadcastFromHost();
}

function hostApplyResolveBettingTimeout(roundNumber: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (
    round.outcome !== 'playing' ||
    round.roundNumber !== roundNumber ||
    !round.bettingPhase ||
    !round.bettingPhase.active
  ) {
    return;
  }

  const now = Date.now();
  if (now < round.bettingPhase.endsAt - 250) return;

  finalizeBettingPhase(currentRoom, null, now);
  broadcastFromHost();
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

function hostApplyUseGadget(
  playerId: string,
  gadget: GadgetType,
  targetGadgetIndex?: number
): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.outcome !== 'playing' || round.bettingPhase?.active || round.activePlayerId !== playerId) {
    return;
  }

  const rivalId = getRivalId(currentRoom, playerId);
  if (!rivalId) return;

  const activePlayer = currentRoom.players[playerId];
  const rivalPlayer = currentRoom.players[rivalId];
  if (!activePlayer || !rivalPlayer) return;

  const playerGadgets = Array.isArray(activePlayer.gadgets) ? [...activePlayer.gadgets] : [];
  const gadgetIndex = playerGadgets.indexOf(gadget);
  if (gadgetIndex === -1) return;

  const now = Date.now();

  if (gadget === 'adrenaline') {
    const rivalGadgets = Array.isArray(rivalPlayer.gadgets) ? [...rivalPlayer.gadgets] : [];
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

    const stolen = rivalGadgets[stealIdx] as Exclude<GadgetType, 'adrenaline'>;
    const applied = applyNonAdrenalineGadget(stolen, playerId, rivalId, round);
    if (!applied) return;

    rivalGadgets.splice(stealIdx, 1);
    rivalPlayer.gadgets = rivalGadgets;
    playerGadgets.splice(gadgetIndex, 1);
    activePlayer.gadgets = playerGadgets;

    currentRoom.lastEvent = {
      type: 'gadget_used',
      byPlayerId: playerId,
      gadget: 'adrenaline',
      timestamp: now,
    };
    broadcastFromHost();
    return;
  }

  const applied = applyNonAdrenalineGadget(gadget, playerId, rivalId, round);
  if (!applied) return;

  playerGadgets.splice(gadgetIndex, 1);
  activePlayer.gadgets = playerGadgets;

  currentRoom.lastEvent = {
    type: 'gadget_used',
    byPlayerId: playerId,
    gadget,
    timestamp: now,
  };
  broadcastFromHost();
}

function hostApplyHoverWire(playerId: string, wireIndex: number | null): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.outcome !== 'playing' || round.activePlayerId !== playerId) return;
  if (round.hoverWireIndex === wireIndex) return;

  round.hoverWireIndex = wireIndex;
  broadcastFromHost();
}

function hostApplySendTaunt(playerId: string, text: string): void {
  if (!currentRoom) return;
  const cleanText = text.trim();
  if (!cleanText) return;
  const sender = currentRoom.players[playerId];
  if (!sender) return;

  const now = Date.now();
  currentRoom.lastTaunt = {
    id: `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    fromPlayerId: playerId,
    fromPlayerName: sender.name,
    text: cleanText,
    timestamp: now,
  };
  broadcastFromHost();
}

function hostApplyCutWire(playerId: string, wireIndex: number): void {
  if (!currentRoom || currentRoom.status !== 'playing' || !currentRoom.currentRound) return;
  const round = currentRoom.currentRound;
  if (round.outcome !== 'playing' || round.activePlayerId !== playerId) return;
  if (round.bettingPhase?.active) return;

  const now = Date.now();
  if (now < round.introEndsAt - 200) return;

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
  } else if (round.shieldActiveFor === playerId) {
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
      round.activePlayerId = rivalId;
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

  const bombWire =
    round.wires.find((w) => !w.cut && w.isCorrect) ??
    round.wires.find((w) => !w.cut && Boolean(w.isOverloaded)) ??
    round.wires.find((w) => w.isCorrect);
  if (bombWire) {
    bombWire.result = 'detonated';
    round.triggeredWireIndex = bombWire.index;
  }

  const doubleMult = round.doubleOrNothingActive ? 2 : 1;
  const bonus = Math.round(200 * round.modifierMultiplier);
  const awarded = Math.round((round.pot + bonus) * doubleMult);

  activePlayer.streak = 0;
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

  const nextRoundNumber = prevRound.roundNumber + 1;
  const nextIndex = prevRound.roundNumber;
  const nextQuestionId = currentRoom.questionDeckIds[nextIndex];
  const question =
    (nextQuestionId ? getQuestionById(nextQuestionId) : undefined) ??
    buildQuestionDeck(currentRoom.config.category, currentRoom.config.difficulty, 1)[0];

  const order = Array.isArray(currentRoom.playerOrder)
    ? currentRoom.playerOrder
    : Object.keys(currentRoom.players);

  let supplyDropNotice: string | null = null;
  if (currentRoom.config.gadgetsEnabled && nextRoundNumber >= 3 && nextRoundNumber % 2 === 1) {
    for (const id of order) {
      const player = currentRoom.players[id];
      if (!player) continue;
      const gadgets = Array.isArray(player.gadgets) ? [...player.gadgets] : [];
      if (gadgets.length < MAX_GADGET_SLOTS) {
        gadgets.push(pickRandomGadget());
        player.gadgets = gadgets;
      }
    }
    supplyDropNotice = '+1 GADGET EN LA BANDEJA';
  }

  const nextStarter = getRivalId(currentRoom, prevRound.startingPlayerId) ?? currentRoom.hostId;
  const nextRound = createRoundState(
    nextRoundNumber,
    question,
    nextStarter,
    currentRoom.config,
    order,
    now,
    prevRound.modifier,
    supplyDropNotice
  );
  currentRoom.currentRound = nextRound;
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    modifier: nextRound.modifier,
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

  const gadgetsEnabled = Boolean(currentRoom.config.gadgetsEnabled);
  for (const id of playerIds) {
    const p = currentRoom.players[id];
    p.score = 0;
    p.safeCuts = 0;
    p.explosions = 0;
    p.defusals = 0;
    p.streak = 0;
    p.maxStreak = 0;
    p.gadgets = dealInitialGadgets(gadgetsEnabled);
  }

  const deck = buildQuestionDeck(
    currentRoom.config.category,
    currentRoom.config.difficulty,
    currentRoom.config.totalBombs
  );
  const now = Date.now();
  const firstRound = createRoundState(
    1,
    deck[0],
    playerIds[0],
    currentRoom.config,
    playerIds,
    now,
    undefined,
    null
  );
  currentRoom.questionDeckIds = deck.map((q) => q.id);
  currentRoom.currentRound = firstRound;
  currentRoom.status = 'playing';
  currentRoom.lastEvent = {
    type: 'round_start',
    byPlayerId: null,
    modifier: firstRound.modifier,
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
        case 'PLACE_BET':
          hostApplyPlaceBet(msg.playerId, msg.amount);
          break;
        case 'RESOLVE_BET_TIMEOUT':
          hostApplyResolveBettingTimeout(msg.roundNumber);
          break;
        case 'USE_GADGET':
          hostApplyUseGadget(msg.playerId, msg.gadget, msg.targetGadgetIndex);
          break;
        case 'HOVER_WIRE':
          hostApplyHoverWire(msg.playerId, msg.wireIndex);
          break;
        case 'TAUNT':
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
        streak: 0,
        maxStreak: 0,
        gadgets: [],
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

export async function p2pPlaceBet(
  _roomCode: string,
  playerId: string,
  amount: number
): Promise<void> {
  if (role === 'host') {
    hostApplyPlaceBet(playerId, amount);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'PLACE_BET', playerId, amount } satisfies GuestMessage);
  }
}

export async function p2pResolveBettingTimeout(
  _roomCode: string,
  roundNumber: number
): Promise<void> {
  if (role === 'host') {
    hostApplyResolveBettingTimeout(roundNumber);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'RESOLVE_BET_TIMEOUT', roundNumber } satisfies GuestMessage);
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
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({
      type: 'USE_GADGET',
      playerId,
      gadget,
      targetGadgetIndex,
    } satisfies GuestMessage);
  }
}

export async function p2pSetHoverWire(
  _roomCode: string,
  playerId: string,
  wireIndex: number | null
): Promise<void> {
  if (role === 'host') {
    hostApplyHoverWire(playerId, wireIndex);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'HOVER_WIRE', playerId, wireIndex } satisfies GuestMessage);
  }
}

export async function p2pSendTaunt(
  _roomCode: string,
  playerId: string,
  text: string
): Promise<void> {
  if (role === 'host') {
    hostApplySendTaunt(playerId, text);
  } else if (role === 'guest' && activeConn && activeConn.open) {
    activeConn.send({ type: 'TAUNT', playerId, text } satisfies GuestMessage);
  }
}
