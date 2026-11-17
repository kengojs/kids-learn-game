/* Player progress, kept in localStorage. Inside the Capacitor app the WebView's storage persists between
   launches; move to @capacitor/preferences if the OS clearing it ever becomes a problem. */

export interface PetSave {
  stage: number; level: number; xp: number;
  /** hat item id worn by the pet */
  hat?: string;
  /** v1 saves: stardust, turned into xp on load */
  dust?: number;
}
/** a ts-fsrs card as stored: dates are ISO strings */
export type StoredCard = Record<string, unknown> & { dueAt: string; lastReviewAt: string | null; stability: number };

export interface Progress {
  stars: Record<number, number>;
  pets: Record<string, PetSave>;
  cards: Record<string, StoredCard>;
  /** "skip a day" demo button: days added to the real clock */
  dayOffset: number;
  coins: number;
  /** item id -> count (hats: 1 once bought) */
  items: Record<string, number>;
  /** trainer id -> wins */
  trainers: Record<string, number>;
  /** last team taken into battle */
  team: string[];
  muted: boolean;
}

const KEY = 'milo-farm-app-v1';
const blank = (): Progress => ({ stars: {}, pets: {}, cards: {}, dayOffset: 0, coins: 0, items: {}, trainers: {}, team: [], muted: false });

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
  } catch { /* private mode or corrupt data: start fresh */ }
  return blank();
}

export let progress: Progress = load();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* storage full or blocked */ } }
export function resetProgress() { progress = blank(); save(); }

export const DAY = 86_400_000;
export function now() { return new Date(Date.now() + progress.dayOffset * DAY); }
export function today() { return Math.floor(now().getTime() / DAY); }
