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

export const BOMB_COUNT_OPTIONS = [5, 7, 10, 15, 20] as const;
export type BombCountOption = (typeof BOMB_COUNT_OPTIONS)[number];

export const TURN_SECONDS_OPTIONS = [10, 15, 20, 30] as const;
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
  options: [QuestionOption, QuestionOption, QuestionOption, QuestionOption];
  explanation: string;
}

export type WireColor = 'red' | 'blue' | 'mustard' | 'green';

export const WIRE_COLORS: WireColor[] = ['red', 'blue', 'mustard', 'green'];

export interface WireState {
  index: number;
  color: WireColor;
  text: string;
  isCorrect: boolean;
  cut: boolean;
  cutBy: string | null;
  result: 'safe' | 'detonated' | null;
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
}

export interface RoomConfig {
  totalBombs: BombCountOption;
  difficulty: RoomDifficulty;
  turnSeconds: TurnSecondsOption;
  category: Category;
}

export type RoomStatus = 'waiting' | 'playing' | 'round_result' | 'finished';

export type RoundOutcome = 'playing' | 'exploded' | 'timeout' | 'defused';

export interface RoundState {
  roundNumber: number;
  questionId: string;
  category: Category;
  difficulty: QuestionDifficulty;
  question: string;
  explanation: string;
  wires: WireState[];
  pot: number;
  activePlayerId: string;
  startingPlayerId: string;
  turnStartedAt: number;
  turnDeadline: number;
  outcome: RoundOutcome;
  loserId: string | null;
  winnerId: string | null;
  awardedPoints: number;
  triggeredWireIndex: number | null;
  resultEndsAt: number | null;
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
  lastEvent?: {
    type: 'safe_cut' | 'exploded' | 'timeout' | 'defused' | 'round_start' | 'game_over';
    byPlayerId: string | null;
    wireIndex?: number;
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
}
