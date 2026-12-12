// Word-problem generators for math routines.
//
// Both generators take the routine's seeded `next(max)` (returns 1..max) so the
// questions stay the same for a given routine + date, exactly like the other
// math operations.

export type Next = (max: number) => number;

export interface MathChoice {
  /** "a" | "b" | "c" | "d" */
  letter: string;
  text: string;
}

export interface WordProblem {
  id: string;
  prompt: string;
  /** Number for typed answers, or the correct letter ("a"-"d") for multiple choice. */
  answer: number | string;
  /** Shown next to the answer box, e.g. "square feet". */
  unit?: string;
  /** Present for multiple-choice questions. */
  choices?: MathChoice[];
  /** Shown after a wrong answer on multiple-choice questions. */
  hint?: string;
}

const pick = <T,>(next: Next, list: readonly T[]): T => list[next(list.length) - 1];
const between = (next: Next, min: number, max: number) => min + next(max - min + 1) - 1;

const NAMES = ["Ben", "Noah", "Maya", "Ava", "Leo", "Lily", "Sam", "Ivy", "Max", "Zoe"] as const;

// ---------------------------------------------------------------------------
// Area word problems
//   1. "Not covered": big rectangle minus a smaller rectangle on top of it.
//   2. "Combined": add the areas of two separate plots.
// ---------------------------------------------------------------------------

const COVER_SCENES = [
  { owner: (n: string) => `${n} is painting a mural on a rectangular classroom wall.`, base: "wall", cover: "mural", unit: "feet" },
  { owner: (n: string) => `${n} is putting a rug on a rectangular bedroom floor.`, base: "floor", cover: "rug", unit: "feet" },
  { owner: (n: string) => `${n} is building a patio in a rectangular backyard.`, base: "yard", cover: "patio", unit: "feet" },
  { owner: (n: string) => `${n} is pinning a poster on a rectangular bulletin board.`, base: "bulletin board", cover: "poster", unit: "inches" },
  { owner: (n: string) => `${n} is laying a tablecloth on a rectangular table.`, base: "table", cover: "tablecloth", unit: "inches" },
] as const;

const PLOT_SCENES = [
  { crops: ["carrots", "potatoes"], place: "garden plot" },
  { crops: ["tomatoes", "beans"], place: "garden plot" },
  { crops: ["lettuce", "peppers"], place: "garden bed" },
  { crops: ["sunflowers", "tulips"], place: "flower bed" },
] as const;

const coveredProblem = (next: Next, id: string): WordProblem => {
  const scene = pick(next, COVER_SCENES);
  const name = pick(next, NAMES);
  const long = between(next, 8, 15);
  const wide = between(next, 6, long - 1);
  // The cover is always a bit smaller than the surface in both directions.
  const coverLong = long - between(next, 1, 3);
  const coverWide = Math.max(2, wide - between(next, 1, 3));
  const unit = scene.unit;
  const sq = `square ${unit}`;
  return {
    id,
    prompt: `${scene.owner(name)} The ${scene.base} is ${long} ${unit} long and ${wide} ${unit} wide. The ${scene.cover} will be ${coverLong} ${unit} long and ${coverWide} ${unit} wide. How many ${sq} of the ${scene.base} will not be covered by the ${scene.cover}?`,
    answer: long * wide - coverLong * coverWide,
    unit: sq,
  };
};

const combinedProblem = (next: Next, id: string): WordProblem => {
  const scene = pick(next, PLOT_SCENES);
  const name = pick(next, NAMES);
  const [first, second] = scene.crops;
  const long = between(next, 3, 10);
  const wide = between(next, 2, long - 1);
  const rectArea = long * wide;
  const rectText = `${name} plants ${first} in a rectangular ${scene.place} that is ${long} feet long and ${wide} feet wide.`;

  if (next(2) === 1) {
    // Rectangle + square
    const side = between(next, 2, 8);
    return {
      id,
      prompt: `${rectText} ${name} plants ${second} in a square ${scene.place} with a side length of ${side} feet. How many square feet are planted with ${first} and ${second}?`,
      answer: rectArea + side * side,
      unit: "square feet",
    };
  }
  // Rectangle + rectangle
  const long2 = between(next, 3, 10);
  const wide2 = between(next, 2, long2 - 1);
  return {
    id,
    prompt: `${rectText} ${name} plants ${second} in a second rectangular ${scene.place} that is ${long2} feet long and ${wide2} feet wide. How many square feet are planted with ${first} and ${second}?`,
    answer: rectArea + long2 * wide2,
    unit: "square feet",
  };
};

export const makeAreaWordQuestion = (next: Next, id: string): WordProblem =>
  next(2) === 1 ? coveredProblem(next, id) : combinedProblem(next, id);

// ---------------------------------------------------------------------------
// "Which problem matches this equation?" (multiple choice)
//   Randomly gives a multiplication equation (6 × 4 = ☐) or a division
//   equation (24 ÷ 3 = ☐). The wrong choices use the same numbers with the
//   other operations, so she has to read what the story is actually asking.
// ---------------------------------------------------------------------------

const THINGS = [
  { item: "bananas", group: "bunch", groups: "bunches", holder: "bowl", holders: "bowls" },
  { item: "apples", group: "bag", groups: "bags", holder: "basket", holders: "baskets" },
  { item: "stickers", group: "sheet", groups: "sheets", holder: "envelope", holders: "envelopes" },
  { item: "pencils", group: "box", groups: "boxes", holder: "cup", holders: "cups" },
  { item: "cookies", group: "tray", groups: "trays", holder: "plate", holders: "plates" },
  { item: "marbles", group: "bag", groups: "bags", holder: "jar", holders: "jars" },
] as const;

const LETTERS = ["a", "b", "c", "d"] as const;

interface Option { text: string; correct: boolean }

const shuffle = <T,>(next: Next, list: T[]): T[] => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = next(i + 1) - 1;
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const toQuestion = (next: Next, id: string, equation: string, options: Option[], hint: string): WordProblem => {
  const ordered = shuffle(next, options);
  const choices = ordered.map((option, index) => ({ letter: LETTERS[index], text: option.text }));
  const answer = LETTERS[ordered.findIndex((option) => option.correct)];
  return { id, prompt: `Which problem can be solved using the equation ${equation}?`, answer, choices, hint };
};

const MULTIPLY_HINT = "Multiply when you have equal groups and want the total. Look for \"each\" and \"in all\".";
const DIVIDE_HINT = "Divide when you split a total into equal groups. Look for \"equal number\" or \"in each\".";

export const makeEquationQuestion = (next: Next, id: string, name: string): WordProblem => {
  const thing = pick(next, THINGS);
  const { item, group, groups, holder, holders } = thing;
  const a = between(next, 2, 9);
  let b = between(next, 2, 9);
  if (b === a) b = a === 9 ? 2 : a + 1;
  const product = a * b;

  if (next(2) === 1) {
    // a × b = ☐  (equal groups -> total)
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    return toQuestion(next, id, `${a} × ${b} = ☐`, [
      { correct: true, text: `${name} buys ${b} ${groups} of ${item}. Each ${group} has ${a} ${item}. How many ${item} does ${name} buy?` },
      { correct: false, text: `${name} buys ${product} ${item}. ${name} puts an equal number of ${item} into ${b} ${holders}. How many ${item} are in each ${holder}?` },
      { correct: false, text: `${name} has ${a} ${item} on Monday and ${b} ${item} on Tuesday. How many ${item} does ${name} have in all?` },
      { correct: false, text: `${name} has ${hi} ${item}. ${name} gives ${lo} ${item} to a friend. How many ${item} does ${name} have left?` },
    ], MULTIPLY_HINT);
  }

  // product ÷ b = ☐  (total split into equal groups)
  const sharing = next(2) === 1;
  return toQuestion(next, id, `${product} ÷ ${b} = ☐`, [
    {
      correct: true,
      text: sharing
        ? `${name} buys ${product} ${item}. ${name} puts an equal number of ${item} into ${b} ${holders}. How many ${item} are in each ${holder}?`
        : `${name} has ${product} ${item}. ${name} puts ${b} ${item} in each ${holder}. How many ${holders} does ${name} fill?`,
    },
    { correct: false, text: `${name} buys ${product} ${groups} of ${item}. Each ${group} has ${b} ${item}. How many ${item} does ${name} buy?` },
    { correct: false, text: `${name} has ${product} ${item}. ${name} gives ${b} ${item} to a friend. How many ${item} does ${name} have left?` },
    { correct: false, text: `${name} has ${product} ${item} on Monday and ${b} ${item} on Tuesday. How many ${item} does ${name} have in all?` },
  ], DIVIDE_HINT);
};

// ---------------------------------------------------------------------------
// Multiply / divide word problems (typed answer)
//   One-step: equal groups (×), sharing equally (÷), how many groups (÷).
//   Two-step: multiply then add, multiply then subtract, divide then add.
// ---------------------------------------------------------------------------

export const makeMulDivWordQuestion = (next: Next, id: string, name: string): WordProblem => {
  const { item, group, groups, holder, holders } = pick(next, THINGS);
  const a = between(next, 2, 9);
  const b = between(next, 2, 9);
  const kind = next(6);

  const make = (prompt: string, answer: number, unit: string = item): WordProblem => ({ id, prompt, answer, unit });

  if (kind === 1) {
    return make(`${name} buys ${a} ${groups} of ${item}. Each ${group} has ${b} ${item}. How many ${item} does ${name} buy in all?`, a * b);
  }
  if (kind === 2) {
    return make(`${name} has ${a * b} ${item} to share equally among ${b} ${holders}. How many ${item} go in each ${holder}?`, a);
  }
  if (kind === 3) {
    return make(`${name} has ${a * b} ${item}. ${name} puts ${b} ${item} in each ${holder}. How many ${holders} does ${name} fill?`, a, holders);
  }
  if (kind === 4) {
    const extra = between(next, 2, 20);
    return make(`${name} has ${a} ${groups} of ${item} with ${b} ${item} in each ${group}. Then ${name} gets ${extra} more ${item}. How many ${item} does ${name} have now?`, a * b + extra);
  }
  if (kind === 5) {
    const taken = between(next, 1, Math.min(20, a * b - 1));
    return make(`${name} buys ${a} ${groups} of ${item}, with ${b} ${item} in each ${group}. ${name} gives ${taken} ${item} to friends. How many ${item} does ${name} have left?`, a * b - taken);
  }
  const more = between(next, 2, 9);
  return make(`${name} puts ${a * b} ${item} equally into ${b} ${holders}. Then ${name} adds ${more} more ${item} to each ${holder}. How many ${item} are in each ${holder} now?`, a + more);
};
