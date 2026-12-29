export type Category =
  | 'Cultura General Mix'
  | 'Cine y Series'
  | 'Videojuegos'
  | 'Deportes'
  | 'Historia y Geografía'
  | 'Ciencia y Curiosidades';

export const CATEGORIES: Category[] = [
  'Cultura General Mix',
  'Cine y Series',
  'Videojuegos',
  'Deportes',
  'Historia y Geografía',
  'Ciencia y Curiosidades',
];

export type QuestionDifficulty = 'facil' | 'medio' | 'dificil';
export type RoomDifficulty = QuestionDifficulty | 'mixto';

export const DIFFICULTY_LABELS: Record<RoomDifficulty, string> = {
  facil: 'Fácil',
  medio: 'Medio',
  dificil: 'Difícil',
  mixto: 'Mixto',
};

export const DIFFICULTY_MULTIPLIERS: Record<QuestionDifficulty, number> = {
  facil: 1,
  medio: 1.5,
  dificil: 2,
};

export type BombModifier =
  | 'standard'
  | 'double_detonator'
  | 'express'
  | 'blackout'
  | 'betting'
  | 'golden_final';

export const BOMB_MODIFIER_META: Record<
  BombModifier,
  {
    label: string;
    shortLabel: string;
    cinematicTitle: string;
    cinematicSubtitle: string;
    description: string;
    multiplier: number;
  }
> = {
  standard: {
    label: 'Módulo Estándar',
    shortLabel: 'ESTÁNDAR',
    cinematicTitle: 'MÓDULO ESTÁNDAR',
    cinematicSubtitle: '5 cables falsos · 1 detonador',
    description: '5 cables falsos seguros y 1 cable verdadero que detona.',
    multiplier: 1,
  },
  double_detonator: {
    label: 'Doble Detonador',
    shortLabel: 'DOBLE DETONADOR x2',
    cinematicTitle: '¡DOBLE DETONADOR!',
    cinematicSubtitle: 'Atento al pico de 999V · 4 cables seguros',
    description: '1 respuesta verdadera + 1 cable sobrecargado (999V al inicio). 4 seguros.',
    multiplier: 2,
  },
  express: {
    label: 'Bomba Express',
    shortLabel: 'EXPRESS x1.5',
    cinematicTitle: 'BOMBA EXPRESS',
    cinematicSubtitle: 'Mitad de tiempo · Pulso de acero',
    description: 'Mitad de tiempo por turno. Reflejos puros y premio x1.5.',
    multiplier: 1.5,
  },
  blackout: {
    label: 'Cortocircuito',
    shortLabel: 'CORTOCIRCUITO x1.5',
    cinematicTitle: 'CORTOCIRCUITO',
    cinematicSubtitle: 'Las etiquetas se apagan a los 5s · ¡Memoriza!',
    description: 'Las etiquetas parpadean y se apagan a los 5 segundos. ¡Memoria pura!',
    multiplier: 1.5,
  },
  betting: {
    label: 'Bomba de Apuesta',
    shortLabel: 'APUESTA',
    cinematicTitle: 'BOMBA DE APUESTA',
    cinematicSubtitle: 'Pon tus puntos sobre la mesa antes de verla',
    description: 'Ambos apostáis puntos al bote antes de descubrir la pregunta.',
    multiplier: 1,
  },
  golden_final: {
    label: 'Bomba Dorada Final',
    shortLabel: 'DORADA FINAL x2',
    cinematicTitle: 'BOMBA DORADA FINAL',
    cinematicSubtitle: 'Todo vale el DOBLE · Última oportunidad',
    description: 'Última ronda de la partida: todo vale el DOBLE para remontar.',
    multiplier: 2,
  },
};

export type GadgetType =
  | 'remote_snip'
  | 'adrenaline'
  | 'shield_fuse'
  | 'double_or_nothing'
  | 'handcuffs';

export const ALL_GADGETS: GadgetType[] = [
  'remote_snip',
  'adrenaline',
  'shield_fuse',
  'double_or_nothing',
  'handcuffs',
];

export const GADGET_META: Record<
  GadgetType,
  { name: string; shortName: string; description: string; badge: string }
> = {
  remote_snip: {
    name: 'Cortacables Remoto',
    shortName: 'REMOTO',
    description: 'Elimina 1 cable falso al azar sin dar puntos ni pasar turno (req. ≥3 cables).',
    badge: 'DESCARTA',
  },
  adrenaline: {
    name: 'Gancho Adrenalina',
    shortName: 'GANCHO',
    description: 'Roba 1 gadget de la bandeja del rival y lo activa al instante.',
    badge: 'ROBA',
  },
  shield_fuse: {
    name: 'Fusible Escudo',
    shortName: 'FUSIBLE',
    description: 'Si tu siguiente corte explota, el fusible absorbe el golpe y te salvas.',
    badge: 'ESCUDO',
  },
  double_or_nothing: {
    name: 'Palanca Doble o Nada',
    shortName: 'DOBLE x2',
    description: 'Tu siguiente corte duplica el bote si aciertas… o el premio del rival si explotas.',
    badge: 'RIESGO x2',
  },
  handcuffs: {
    name: 'Esposas de Turno',
    shortName: 'ESPOSAS',
    description: 'Encadena al rival: si cortas un cable seguro, vuelves a cortar tú.',
    badge: '2x TURNO',
  },
};

export const TAUNT_PRESETS = [
  'Yo no cortaría ese...',
  'Ese cable huele a quemado',
  'Te tiembla el pulso',
  'Confía, corta ese',
  'Sujeta el café',
] as const;

export const BET_OPTIONS = [0, 100, 250, 500] as const;

export const INTRO_CINEMATIC_MS = 2800;
export const BETTING_DURATION_MS = 10000;
export const MAX_GADGET_SLOTS = 3;

export function getStreakMultiplier(streak: number): number {
  if (streak >= 5) return 2;
  if (streak >= 3) return 1.5;
  if (streak >= 2) return 1.2;
  return 1;
}

export const BOMB_COUNT_OPTIONS = [5, 7, 10, 15, 20] as const;
export type BombCountOption = (typeof BOMB_COUNT_OPTIONS)[number];

export const TURN_SECONDS_OPTIONS = [20, 30, 45, 60] as const;
export type TurnSecondsOption = (typeof TURN_SECONDS_OPTIONS)[number];

export interface QuestionOption {
  text: string;
  isCorrect: boolean;
}

export interface Question {
  id: string;
  category: Category;
  difficulty: QuestionDifficulty;
  question: string;
  options: [
    QuestionOption,
    QuestionOption,
    QuestionOption,
    QuestionOption,
    QuestionOption,
    QuestionOption,
  ];
  explanation: string;
}

export type WireColor = 'red' | 'blue' | 'mustard' | 'green' | 'orange' | 'slate';

export const WIRE_COLORS: WireColor[] = ['red', 'blue', 'mustard', 'green', 'orange', 'slate'];

export interface WireState {
  index: number;
  color: WireColor;
  text: string;
  isCorrect: boolean;
  isOverloaded?: boolean;
  cut: boolean;
  cutBy: string | null;
  result: 'safe' | 'detonated' | 'shielded' | 'remote' | null;
}

export type AvatarShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon';

export interface Player {
  id: string;
  name: string;
  avatarColor: string;
  avatarShape: AvatarShape;
  isHost: boolean;
  connected: boolean;
  lastSeen: number;
  score: number;
  safeCuts: number;
  explosions: number;
  defusals: number;
  streak: number;
  maxStreak: number;
  gadgets: GadgetType[];
}

export interface RoomConfig {
  totalBombs: BombCountOption;
  difficulty: RoomDifficulty;
  turnSeconds: TurnSecondsOption;
  category: Category;
  specialBombsEnabled: boolean;
  gadgetsEnabled: boolean;
}

export type RoomStatus = 'waiting' | 'playing' | 'round_result' | 'finished';

export type RoundOutcome = 'playing' | 'exploded' | 'timeout' | 'defused';

export interface BettingPhaseState {
  active: boolean;
  bets: Record<string, number | null>;
  endsAt: number;
}

export interface RoundState {
  roundNumber: number;
  questionId: string;
  category: Category;
  difficulty: QuestionDifficulty;
  modifier: BombModifier;
  modifierMultiplier: number;
  effectiveTurnSeconds: number;
  question: string;
  explanation: string;
  wires: WireState[];
  pot: number;
  activePlayerId: string;
  startingPlayerId: string;
  introEndsAt: number;
  roundStartedAt: number;
  turnStartedAt: number;
  turnDeadline: number;
  doubleOrNothingActive: boolean;
  doubleOrNothingBy: string | null;
  shieldActiveFor: string | null;
  handcuffedPlayerId: string | null;
  bettingPhase: BettingPhaseState | null;
  hoverWireIndex: number | null;
  outcome: RoundOutcome;
  loserId: string | null;
  winnerId: string | null;
  awardedPoints: number;
  triggeredWireIndex: number | null;
  resultEndsAt: number | null;
  supplyDropNotice?: string | null;
}

export interface TauntMessage {
  id: string;
  fromPlayerId: string;
  fromPlayerName: string;
  text: string;
  timestamp: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  status: RoomStatus;
  createdAt: number;
  config: RoomConfig;
  players: Record<string, Player>;
  playerOrder: string[];
  questionDeckIds: string[];
  currentRound: RoundState | null;
  lastTaunt?: TauntMessage;
  lastEvent?: {
    type:
      | 'safe_cut'
      | 'exploded'
      | 'timeout'
      | 'defused'
      | 'round_start'
      | 'game_over'
      | 'gadget_used'
      | 'shield_saved'
      | 'bet_locked';
    byPlayerId: string | null;
    wireIndex?: number;
    gadget?: GadgetType;
    modifier?: BombModifier;
    timestamp: number;
  };
}

export interface SoundEffects {
  playClick: () => void;
  playWireSnip: () => void;
  playTick: (urgent?: boolean) => void;
  playSafeCut: () => void;
  playExplosion: () => void;
  playDefuse: () => void;
  playFanfare: () => void;
  playModuleSwap: () => void;
  playWalkieTalkie: () => void;
  playGadget: (gadget: GadgetType) => void;
  playBombIntro: (modifier: BombModifier) => void;
  playShieldSave: () => void;
  playBetLock: () => void;
}
