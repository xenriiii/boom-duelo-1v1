import coreQuestions from '../data/questions.json';
import {
  WIRE_COLORS,
  type Category,
  type Question,
  type RoomDifficulty,
  type WireState,
} from '../types/game';

/**
 * Modular registry of question banks.
 * To add new question packs in the future, import the JSON file and append it here.
 */
const QUESTION_BANKS: Question[][] = [coreQuestions as Question[]];

let cachedQuestions: Question[] | null = null;
let cachedQuestionMap: Map<string, Question> | null = null;

function ensureCache(): { list: Question[]; map: Map<string, Question> } {
  if (!cachedQuestions || !cachedQuestionMap) {
    const list: Question[] = [];
    const map = new Map<string, Question>();

    for (const bank of QUESTION_BANKS) {
      for (const question of bank) {
        if (!map.has(question.id)) {
          list.push(question);
          map.set(question.id, question);
        }
      }
    }

    cachedQuestions = list;
    cachedQuestionMap = map;
  }

  return { list: cachedQuestions, map: cachedQuestionMap };
}

/**
 * Returns a flat array of all loaded questions across every registered bank.
 */
export function getAllQuestions(): Question[] {
  return [...ensureCache().list];
}

/**
 * Looks up a single question by its unique ID.
 */
export function getQuestionById(id: string): Question | undefined {
  return ensureCache().map.get(id);
}

/**
 * Non-mutating Fisher-Yates shuffle.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Builds a shuffled question deck of `count` unique questions matching the room configuration.
 * 1. Filter by difficulty (or use all questions when difficulty === 'mixto').
 * 2. Prioritize questions from the selected category (shuffled).
 * 3. Top up from other categories of the same difficulty if needed (no duplicates).
 * 4. Top up from the remaining global pool if still fewer than `count` (no duplicates).
 */
export function buildQuestionDeck(
  category: Category,
  difficulty: RoomDifficulty,
  count: number
): Question[] {
  if (count <= 0) {
    return [];
  }

  const allQuestions = getAllQuestions();
  const difficultyPool =
    difficulty === 'mixto'
      ? allQuestions
      : allQuestions.filter((q) => q.difficulty === difficulty);

  const deck: Question[] = [];
  const usedIds = new Set<string>();

  const appendUnique = (candidates: Question[]) => {
    for (const q of candidates) {
      if (deck.length >= count) {
        break;
      }
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        deck.push(q);
      }
    }
  };

  // Step 2: Matching category within the chosen difficulty
  const primaryMatches = shuffleArray(
    difficultyPool.filter((q) => q.category === category)
  );
  appendUnique(primaryMatches);

  // Step 3: Other categories within the same difficulty
  if (deck.length < count) {
    const sameDifficultyFallback = shuffleArray(
      difficultyPool.filter((q) => q.category !== category)
    );
    appendUnique(sameDifficultyFallback);
  }

  // Step 4: Remaining global pool (edge case if count exceeds difficulty pool size)
  if (deck.length < count) {
    const globalFallback = shuffleArray(allQuestions);
    appendUnique(globalFallback);
  }

  return deck.slice(0, count);
}

/**
 * Shuffles a question's 4 options and maps them onto the 4 bomb wires.
 */
export function buildWiresForQuestion(question: Question): WireState[] {
  const shuffledOptions = shuffleArray(question.options);

  return WIRE_COLORS.map((color, index) => {
    const option = shuffledOptions[index];
    return {
      index,
      color,
      text: option.text,
      isCorrect: option.isCorrect,
      cut: false,
      cutBy: null,
      result: null,
    };
  });
}
