// F-11: meal variety. Pure functions, shared by dal.ts (builds the payload) and
// the mock. An LLM seed would make output repeatable, the opposite of what we want,
// so variety comes from varying the prompt: the app draws one random `seed`, and
// a seeded PRNG turns it into this run's themes. The seed and the drawn themes are
// stored in generation_jobs.request, so a run can be replayed and debugged.
// n8n uses the same seed for its random pick among the model's candidates.

import {
  DEFAULT_VARIETY_LEVEL,
  MAX_AVOID_NAMES,
  MAX_MEAL_NAME_LENGTH,
  MAX_VARIETY_LEVEL,
  VARIETY_AVOID_DAYS,
} from "@/lib/constants";
import type { MealSlot } from "@/lib/types";

/** Bump when the theme lists below change, so old job requests stay explainable. */
export const VARIETY_THEMES_VERSION = 2; // 2 = F-16: cuisines by region, bold themes, twists

export const SEASONS = ["winter", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];

type Conflict = "meat" | "fish" | "dairy" | "egg" | "gluten" | "fried";

/** `bold`: unusual for a Polish family table, left out at the two classic levels (F-16). */
type Theme = { text: string; has?: Conflict[]; bold?: true };

/** Which diet tags rule out a theme that contains this kind of food. */
const CONFLICTS: Record<Conflict, string[]> = {
  meat: ["vegetarian", "vegan"],
  fish: ["vegetarian", "vegan"],
  dairy: ["vegan", "dairy_free"],
  egg: ["vegan"],
  gluten: ["gluten_free"],
  fried: ["low_fat"],
};

// F-16: cuisines by distance from a Polish family table. The variety level sets
// how often each group is drawn (CUISINE_WEIGHTS).
const POLISH_CUISINES: Theme[] = [
  { text: "cuisine: Polish home cooking" },
  { text: "cuisine: Polish, regional or old-fashioned" },
  { text: "cuisine: Polish, a lighter modern take" },
];

const NEAR_CUISINES: Theme[] = [
  { text: "cuisine: Italian" },
  { text: "cuisine: Greek" },
  { text: "cuisine: Spanish" },
  { text: "cuisine: French bistro" },
  { text: "cuisine: Hungarian" },
  { text: "cuisine: Czech" },
  { text: "cuisine: Ukrainian" },
  { text: "cuisine: Georgian" },
  { text: "cuisine: Scandinavian" },
];

const FAR_CUISINES: Theme[] = [
  { text: "cuisine: Turkish" },
  { text: "cuisine: Middle Eastern" },
  { text: "cuisine: Indian" },
  { text: "cuisine: Thai" },
  { text: "cuisine: Vietnamese" },
  { text: "cuisine: Chinese" },
  { text: "cuisine: Japanese" },
  { text: "cuisine: Korean" },
  { text: "cuisine: Mexican" },
  { text: "cuisine: North African" },
  { text: "cuisine: Peruvian" },
  { text: "cuisine: Caribbean" },
];

/** [Polish, near, far] weight per variety level 0…4. */
const CUISINE_WEIGHTS: [number, number, number][] = [
  [1, 0, 0],
  [0.7, 0.3, 0],
  [0.45, 0.3, 0.25],
  [0.15, 0.4, 0.45],
  [0, 0.25, 0.75],
];
const CUISINE_GROUPS = [POLISH_CUISINES, NEAR_CUISINES, FAR_CUISINES];

/** Level 4 (Wild) only: a third theme per slot. */
const TWISTS: Theme[] = [
  { text: "twist: fusion of two cuisines" },
  { text: "twist: an ingredient most Poles rarely cook with" },
  { text: "twist: street food style" },
  { text: "twist: a bold spice blend" },
  { text: "twist: something fermented or pickled" },
  { text: "twist: an unexpected sweet and savoury pairing" },
];

/** Marker for "draw from the cuisine groups by level weight". */
const CUISINES: Theme[] = [];

const BREAKFAST_BASES: Theme[] = [
  { text: "main ingredient: eggs", has: ["egg"] },
  { text: "main ingredient: oats or porridge" },
  { text: "main ingredient: millet, buckwheat or other groats" },
  { text: "main ingredient: bread (sandwiches, toast)", has: ["gluten"] },
  { text: "main ingredient: pancakes, crêpes or fritters", has: ["gluten", "egg"] },
  { text: "main ingredient: cottage cheese or twarożek", has: ["dairy"] },
  { text: "main ingredient: yoghurt or kefir", has: ["dairy"] },
  { text: "main ingredient: tofu", bold: true },
  { text: "main ingredient: beans, chickpeas or hummus", bold: true },
  { text: "main ingredient: fruit" },
  { text: "main ingredient: vegetables" },
  { text: "main ingredient: rice or semolina" },
];

const BREAKFAST_STYLES: Theme[] = [
  { text: "style: sweet" },
  { text: "style: savoury" },
  { text: "style: warm, cooked" },
  { text: "style: cold, no cooking" },
  { text: "style: baked" },
  { text: "style: quick, under 10 minutes" },
];

const DINNER_PROTEINS: Theme[] = [
  { text: "main protein: chicken", has: ["meat"] },
  { text: "main protein: turkey", has: ["meat"] },
  { text: "main protein: pork", has: ["meat"] },
  { text: "main protein: beef", has: ["meat"] },
  { text: "main protein: minced meat", has: ["meat"] },
  { text: "main protein: white fish", has: ["fish"] },
  { text: "main protein: salmon or other oily fish", has: ["fish"] },
  { text: "main protein: lentils" },
  { text: "main protein: chickpeas" },
  { text: "main protein: beans" },
  { text: "main protein: tofu or tempeh", bold: true },
  { text: "main protein: eggs", has: ["egg"] },
  { text: "main protein: cheese", has: ["dairy"] },
  { text: "main protein: mushrooms" },
];

const DINNER_METHODS: Theme[] = [
  { text: "method: baked in the oven" },
  { text: "method: stewed or braised" },
  { text: "method: stir-fried" },
  { text: "method: grilled or pan-seared" },
  { text: "method: hearty soup" },
  { text: "method: one-pot" },
  { text: "method: pasta or noodles", has: ["gluten"] },
  { text: "method: dumplings or pierogi", has: ["gluten"] },
  { text: "method: stuffed vegetables" },
  { text: "method: casserole or zapiekanka" },
  { text: "method: rice or groats bowl" },
  { text: "method: breaded and fried", has: ["fried", "gluten"] },
];

const SUPPER_FORMATS: Theme[] = [
  { text: "format: salad" },
  { text: "format: cream soup" },
  { text: "format: sandwiches or toast", has: ["gluten"] },
  { text: "format: wrap or tortilla", has: ["gluten"] },
  { text: "format: cold plate with spreads and vegetables" },
  { text: "format: baked vegetables" },
  { text: "format: egg dish", has: ["egg"] },
  { text: "format: savoury pancakes or fritters", has: ["gluten", "egg"] },
  { text: "format: bowl with groats or rice" },
  { text: "format: cottage cheese or twarożek plate", has: ["dairy"] },
  { text: "format: light pasta", has: ["gluten"] },
  { text: "format: stuffed vegetables" },
];

/**
 * Two pools per slot: each slot gets one theme from each. Dinner draws its
 * second theme from cuisines or methods (coin flip) so a cuisine doesn't pin
 * every dinner.
 */
const SLOT_POOLS: Record<MealSlot, [Theme[], Theme[][]]> = {
  breakfast: [BREAKFAST_BASES, [BREAKFAST_STYLES]],
  dinner: [DINNER_PROTEINS, [CUISINES, DINNER_METHODS]],
  supper: [SUPPER_FORMATS, [CUISINES]],
};

export type SlotInspiration = {
  slot: MealSlot;
  position: number;
  themes: string[];
};

export type VarietyHints = {
  /** Unsigned 32-bit. Drives the theme draw here and the candidate pick in n8n. */
  seed: number;
  /**
   * F-16: 0 Classic … 4 Wild (`menus.variety_level`). Steers the theme draw here
   * and a style line in the n8n prompt. Optional on the wire for older callers.
   */
  level?: number;
  themes_version: number;
  season: Season;
  /** Display names planned in the last VARIETY_AVOID_DAYS days, favorites excepted. */
  avoid_names: string[];
  inspiration: SlotInspiration[];
};

/** mulberry32: small, fast, good enough to shuffle theme lists. Returns [0, 1). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * XOR-ed into the seed for the candidate pick, so the pick doesn't replay the
 * theme draw's random sequence. n8n "Pick unique names" uses the same value.
 */
export const PICK_SALT = 0x9e3779b9;

export function newVarietySeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Poland, northern hemisphere. Months are 0-based (Date#getMonth). */
export function seasonFor(date: Date): Season {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "autumn";
}

export function normalizeVarietyLevel(value: unknown) {
  const level = Math.round(Number(value));
  if (!Number.isFinite(level)) return DEFAULT_VARIETY_LEVEL;
  return Math.min(MAX_VARIETY_LEVEL, Math.max(0, level));
}

function allowed(pool: Theme[], dietTags: string[], level: number) {
  const tags = new Set(dietTags);
  const ok = pool.filter(
    (theme) =>
      !(level <= 1 && theme.bold) &&
      !(theme.has ?? []).some((c) => CONFLICTS[c].some((tag) => tags.has(tag))),
  );
  return ok.length > 0 ? ok : pool;
}

function shuffled<T>(items: T[], random: () => number) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function cuisineGroup(level: number, random: () => number) {
  const weights = CUISINE_WEIGHTS[level];
  let roll = random();
  for (let i = 0; i < weights.length; i += 1) {
    if (weights[i] > 0 && roll < weights[i]) return CUISINE_GROUPS[i];
    roll -= weights[i];
  }
  return CUISINE_GROUPS[weights.findLastIndex((w) => w > 0)];
}

/**
 * Draws themes for each empty slot. Deterministic for the same seed, slots,
 * diet tags, level and VARIETY_THEMES_VERSION. Within one run a pool is drawn
 * without replacement, so two dinners on the same menu get different themes.
 */
export function drawInspiration(input: {
  seed: number;
  empty: { slot: MealSlot; position: number }[];
  dietTags: string[];
  level?: number;
}): SlotInspiration[] {
  const level = normalizeVarietyLevel(input.level ?? DEFAULT_VARIETY_LEVEL);
  const random = mulberry32(input.seed);
  const decks = new Map<Theme[], { cards: Theme[]; next: number }>();
  const draw = (pool: Theme[]): string => {
    if (pool === CUISINES) return draw(cuisineGroup(level, random));
    let deck = decks.get(pool);
    if (!deck || deck.next >= deck.cards.length) {
      deck = { cards: shuffled(allowed(pool, input.dietTags, level), random), next: 0 };
      decks.set(pool, deck);
    }
    return deck.cards[deck.next++].text;
  };

  return input.empty.map(({ slot, position }) => {
    const [first, seconds] = SLOT_POOLS[slot];
    const second = seconds[Math.floor(random() * seconds.length)];
    const themes = [draw(first), draw(second)];
    if (level === MAX_VARIETY_LEVEL) themes.push(draw(TWISTS));
    return { slot, position, themes };
  });
}

/** Trims, caps length, drops duplicates (case/space-insensitive), keeps order, caps count. */
export function normalizeAvoidNames(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ").slice(0, MAX_MEAL_NAME_LENGTH);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_AVOID_NAMES) break;
  }
  return out;
}

export function avoidSince(now: Date) {
  return new Date(now.getTime() - VARIETY_AVOID_DAYS * 24 * 60 * 60 * 1000);
}

export function buildVarietyHints(input: {
  seed: number;
  now: Date;
  empty: { slot: MealSlot; position: number }[];
  dietTags: string[];
  recentNames: string[];
  level?: number;
}): VarietyHints {
  return {
    seed: input.seed >>> 0,
    level: normalizeVarietyLevel(input.level ?? DEFAULT_VARIETY_LEVEL),
    themes_version: VARIETY_THEMES_VERSION,
    season: seasonFor(input.now),
    avoid_names: normalizeAvoidNames(input.recentNames),
    inspiration: drawInspiration(input),
  };
}
