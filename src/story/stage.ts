/* Cutscene stage directions (GDD §10.8), with no Phaser in here so they can be tested.
   A story line's Ink tags can carry directions; they are played in order BEFORE the line's text is shown:
     # stage: forest [660]        open the wide stage picture stage_<region>_forest (ground line at y 660, optional)
     # unstage                    back to the chapter picture with big portraits
     # enter: lulu 400 [right]    walk in from the left (or right) edge to x = 400 (stage x, 0 … 1920)
     # place: wolf 1500 [left]    stand there at once (facing left / right)
     # walk: lulu 900             walk to x = 900        # run: bull 300   the same, fast
     # face: lulu left            turn                   # exit: wolf right [fast]  walk (run) off that side
     # emote: lulu !              a bubble over the head (! ? ♥ 💧 💢 ♪ … or any emoji)
     # jump: pipi                 a hop                  # shake   the screen shakes
     # cam: 960                   pan so x = 960 is in the middle (the camera also follows whoever speaks)
     # wait: 0.5                  a pause in seconds
     # prop: basket 🧺 700        put a thing on the ground   # unprop: basket
   Things the child does (never a fail: a miss just tries again):
     # tap: door Knock on the door! ｜ 敲敲门！            tap a character or prop
     # drag: feather pipi Give Pipi the feather. ｜ 把羽毛给皮皮。  drag a prop onto a character
     # timing: dodge bull hero Jump! ｜ 跳！               tap when the ring closes: bull charges, hero hops aside
     # timing: flap pipi Flap! ｜ 拍翅膀！                  tap when pipi is at the top of a hop: he flies higher
   Read aloud, on a line spoken by the hero:  # speak    → the child says the line's English into the microphone. */
import type { Tag } from './story';

export type Direction =
  | { op: 'stage'; name: string; ground?: number }
  | { op: 'unstage' }
  | { op: 'enter'; who: string; x: number; from: 'left' | 'right' }
  | { op: 'place'; who: string; x: number; faceLeft?: boolean }
  | { op: 'walk'; who: string; x: number; fast: boolean }
  | { op: 'face'; who: string; left: boolean }
  | { op: 'exit'; who: string; to: 'left' | 'right'; fast: boolean }
  | { op: 'emote'; who: string; mark: string }
  | { op: 'jump'; who: string }
  | { op: 'shake' }
  | { op: 'cam'; x: number }
  | { op: 'wait'; s: number }
  | { op: 'prop'; id: string; emoji: string; x: number }
  | { op: 'unprop'; id: string }
  | { op: 'tap'; target: string; prompt: string }
  | { op: 'drag'; prop: string; target: string; prompt: string }
  | { op: 'timing'; kind: 'dodge'; mover: string; who: string; prompt: string }
  | { op: 'timing'; kind: 'flap'; who: string; prompt: string }
  /** only made by settle() for 快进演出: the character is gone at once (the end of an # exit) */
  | { op: 'leave'; who: string };

/** the tags that are stage directions (the rest are rewards, battles, checkpoints …) */
export const STAGE_TAGS = new Set(['stage', 'unstage', 'enter', 'place', 'walk', 'run', 'face', 'exit', 'emote', 'jump', 'shake', 'cam', 'wait', 'prop', 'unprop', 'tap', 'drag', 'timing']);
/** the tags that wait for the child */
export const INTERACTIVE = new Set(['tap', 'drag', 'timing']);

/** the stage width in stage pixels: the 640 × 267 picture shown 3 × (export_hd.py) */
export const STAGE_W = 1920;
/** where feet stand when the stage tag gives no ground line */
export const GROUND_Y = 700;

const num = (s: string | undefined, what: string, tag: Tag) => {
  const n = Number(s);
  if (s === undefined || !Number.isFinite(n)) throw new Error(`# ${tag.tag}: ${tag.arg} — ${what} must be a number`);
  return n;
};
const side = (s: string | undefined, def: 'left' | 'right') => (s === 'left' || s === 'right' ? s : def);

/** one tag → its direction, or null when the tag is not a stage direction. Throws on a malformed direction (the
   content build calls this for every tag, so a typo stops the build instead of the game).
   Example: parseDirection({ tag: 'walk', arg: 'lulu 900' }) → { op: 'walk', who: 'lulu', x: 900, fast: false } */
export function parseDirection(t: Tag): Direction | null {
  if (!STAGE_TAGS.has(t.tag)) return null;
  const [a, b, c] = t.arg.split(/\s+/).filter(Boolean);
  const rest = (n: number) => t.arg.split(/\s+/).filter(Boolean).slice(n).join(' ');
  const need = (v: string | undefined, what: string) => { if (!v) throw new Error(`# ${t.tag}: missing ${what}`); return v; };
  switch (t.tag) {
    case 'stage': return { op: 'stage', name: need(a, 'stage name'), ground: b === undefined ? undefined : num(b, 'ground', t) };
    case 'unstage': return { op: 'unstage' };
    case 'enter': return { op: 'enter', who: need(a, 'who'), x: num(b, 'x', t), from: side(c, 'left') };
    case 'place': return { op: 'place', who: need(a, 'who'), x: num(b, 'x', t), faceLeft: c === 'left' ? true : c === 'right' ? false : undefined };
    case 'walk': case 'run': return { op: 'walk', who: need(a, 'who'), x: num(b, 'x', t), fast: t.tag === 'run' };
    case 'face': return { op: 'face', who: need(a, 'who'), left: need(b, 'left or right') === 'left' };
    case 'exit': return { op: 'exit', who: need(a, 'who'), to: side(b, 'right'), fast: c === 'fast' };
    case 'emote': return { op: 'emote', who: need(a, 'who'), mark: need(b, 'mark') };
    case 'jump': return { op: 'jump', who: need(a, 'who') };
    case 'shake': return { op: 'shake' };
    case 'cam': return { op: 'cam', x: num(a, 'x', t) };
    case 'wait': return { op: 'wait', s: num(a, 'seconds', t) };
    case 'prop': return { op: 'prop', id: need(a, 'id'), emoji: need(b, 'emoji'), x: num(c, 'x', t) };
    case 'unprop': return { op: 'unprop', id: need(a, 'id') };
    case 'tap': return { op: 'tap', target: need(a, 'target'), prompt: need(rest(1), 'prompt') };
    case 'drag': return { op: 'drag', prop: need(a, 'prop'), target: need(b, 'target'), prompt: need(rest(2), 'prompt') };
    case 'timing':
      if (a === 'dodge') return { op: 'timing', kind: 'dodge', mover: need(b, 'mover'), who: need(c, 'who'), prompt: need(rest(3), 'prompt') };
      if (a === 'flap') return { op: 'timing', kind: 'flap', who: need(b, 'who'), prompt: need(rest(2), 'prompt') };
      throw new Error(`# timing: unknown kind ${a} (dodge / flap)`);
  }
  return null;
}

/** a beat's stage directions, in order */
export const directionsOf = (tags: Tag[]) => tags.map(parseDirection).filter((d): d is Direction => d !== null);

/** 快进演出 (GDD §10.8): a beat's directions reduced to where they end, with nothing played — walks, entrances and
   exits jump to their end, and bubbles, hops, shakes, waits and the child's tap / drag / timing moments are left out
   (a dragged prop is simply gone). Only stage / unstage / place / face / cam / prop / unprop / leave remain.
   Example: settle([enter lulu 400, emote lulu !, exit wolf right]) → [place lulu 400, leave wolf] */
export function settle(ds: Direction[]): Direction[] {
  const out: Direction[] = [];
  for (const d of ds) {
    switch (d.op) {
      case 'stage': case 'unstage': case 'place': case 'face': case 'cam': case 'prop': case 'unprop': case 'leave': out.push(d); break;
      case 'enter': out.push({ op: 'place', who: d.who, x: d.x, faceLeft: d.from === 'right' }); break;
      case 'walk': out.push({ op: 'place', who: d.who, x: d.x }); break;
      case 'exit': out.push({ op: 'leave', who: d.who }); break;
      case 'drag': out.push({ op: 'unprop', id: d.prop }); break;
      default: break; // emote, jump, shake, wait, tap, timing: a performance, skipped
    }
  }
  return out;
}

/** the characters and props a direction refers to (for the content build's checks) */
export function namesIn(d: Direction): { who: string[]; props: string[] } {
  switch (d.op) {
    case 'enter': case 'place': case 'walk': case 'face': case 'exit': case 'emote': case 'jump': return { who: [d.who], props: [] };
    case 'tap': return { who: [], props: [] }; // a character or a prop: checked at run time
    case 'drag': return { who: [], props: [d.prop] };
    case 'timing': return { who: d.kind === 'dodge' ? [d.mover, d.who] : [d.who], props: [] };
    default: return { who: [], props: [] };
  }
}

/** where the camera's left edge goes so x is in the middle of a w-wide screen, kept inside the stage */
export const camFor = (x: number, w: number, stageW = STAGE_W) => Math.max(0, Math.min(stageW - w, Math.round(x - w / 2)));

/* ---- read-aloud (# speak) ---- */

const words = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

/** How much of the target sentence was heard: the share of its words found in what the recogniser heard (0 … 1).
   Lenient on purpose for children: order, extra words and capitals don't matter.
   Example: heardShare('What big eyes you have!', ['what big eye you have']) → 0.8 */
export function heardShare(target: string, heard: string[]): number {
  const want = words(target);
  if (!want.length) return 1;
  let best = 0;
  for (const h of heard) {
    const got = new Set(words(h));
    const n = want.filter(w => got.has(w)).length / want.length;
    best = Math.max(best, n);
  }
  return best;
}

/** the read-aloud knobs (cfg.speakPass / speakTries, GDD §10.8): the share of words that counts as said, and the
   tries after which the line counts as said anyway, so a child is never stuck. Passed in: the content build imports
   this file and has no content loaded. */
export interface SpeakTuning { speakPass: number; speakTries: number }

/** the verdict for one try: 'ok' (said), 'retry' (try again), 'pass' (not heard, but let through) */
export function speakVerdict(target: string, heard: string[], tryNo: number, t: SpeakTuning): 'ok' | 'retry' | 'pass' {
  if (heardShare(target, heard) >= t.speakPass) return 'ok';
  return tryNo >= t.speakTries ? 'pass' : 'retry';
}

// Existing paintings shared by the valley. Both the content validator and loader resolve these names.
export const valleyPaintings: Record<string, string> = {
  stage_rainbow_valley_village: 'stage_xinxin_meadow_village_green',
  stage_rainbow_valley_forest: 'stage_xinxin_meadow_forest',
  stage_rainbow_valley_flowers: 'stage_wizard_oz_poppy_field',
  stage_rainbow_valley_lake: 'stage_ugly_duckling_spring_lake',
  stage_rainbow_valley_cottage: 'stage_xinxin_meadow_cottage_room',
  stage_rainbow_valley_maze: 'stage_bremen_band_dark_forest',
  stage_rainbow_valley_summit: 'stage_houyi_suns_mountain_top',
  stage_rainbow_valley_temple: 'stage_jack_beanstalk_harp_room',
  stage_rainbow_valley_hill: 'stage_billy_goats_green_meadow',
  rainbow_valley_village: 'billy_goats_village',
  rainbow_valley_battle: 'billy_goats_battle',
  rainbow_valley_scenery: 'billy_goats_scenery',
  clear_rainbow_valley: 'clear_billy_goats',
};
