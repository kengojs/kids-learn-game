/* Every sound in the game except the voice clips is synthesized here with Web Audio, so there are no sound or
   music files to download or license:
   - sfx: short effects (taps, hits, spells by element, rewards, fanfares) built from oscillators and noise;
   - music: looping background tracks made from a few lines of data per mood (village, story, explore, battle,
     boss). A track is chords + bass + an arpeggio or pad + a melody that is generated once from a seed (so a
     track always plays the same tune) + drums for the fights. It is scheduled a little ahead of time.
   Routing: effects and music have their own gain, both into one compressor. While a voice line plays the music
   ducks, so the English stays clear. `muted` silences everything; `musicOn` only the music. */

type Ctx = AudioContext;
let getCtx: () => Ctx | null = () => null;
let isMuted = () => false;
let musicWanted = () => true;

let bus: { ctx: Ctx; out: AudioNode; sfx: GainNode; music: GainNode; noise: AudioBuffer } | null = null;
function B() {
  const c = getCtx();
  if (!c) return null;
  if (bus?.ctx === c) return bus;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
  const sfx = c.createGain(), music = c.createGain();
  sfx.gain.value = 0.9; music.gain.value = 0;
  sfx.connect(comp); music.connect(comp);
  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  bus = { ctx: c, out: comp, sfx, music, noise };
  return bus;
}

export function initSynth(ctx: () => Ctx | null, muted: () => boolean, musicOn: () => boolean) {
  getCtx = ctx; isMuted = muted; musicWanted = musicOn;
}

/* ---------------- building blocks ---------------- */
interface ToneOpts { type?: OscillatorType; vol?: number; to?: number; attack?: number; detune?: number; dest?: AudioNode; filter?: number }
/** one note: frequency f at time `at` (seconds from now, or absolute with `abs`) for `dur` seconds */
function note(f: number, at: number, dur: number, o: ToneOpts = {}, abs = false) {
  const b = B();
  if (!b) return;
  const c = b.ctx, t0 = abs ? at : c.currentTime + at, vol = o.vol ?? 0.15;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(f, t0);
  if (o.detune) osc.detune.value = o.detune;
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  const a = o.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(a + 0.01, dur));
  let node: AudioNode = osc;
  if (o.filter) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.filter; osc.connect(lp); node = lp; }
  node.connect(g).connect(o.dest ?? b.sfx);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
interface NoiseOpts { vol?: number; type?: BiquadFilterType; freq?: number; to?: number; q?: number; attack?: number; dest?: AudioNode }
function noise(at: number, dur: number, o: NoiseOpts = {}, abs = false) {
  const b = B();
  if (!b) return;
  const c = b.ctx, t0 = abs ? at : c.currentTime + at;
  const src = c.createBufferSource(); src.buffer = b.noise; src.loop = true;
  const f = c.createBiquadFilter(); f.type = o.type ?? 'lowpass'; f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.freq ?? 2000, t0);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  const g = c.createGain(), a = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(o.dest ?? b.sfx);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
}
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const can = () => !isMuted() && !!B();
/** a chord or run of midi notes, `gap` seconds apart */
function run(notes: number[], gap: number, dur: number, o: ToneOpts = {}, at = 0) { notes.forEach((n, i) => note(hz(n), at + i * gap, dur, o)); }

/** one blow landing, as three layers played together so it reads as a single sound:
   - low: a thump, a sine dropping fast plus low rumble noise (the weight of the hit);
   - mid: a crunch, band-passed noise and a few short crackles (something cracking);
   - high: a whoosh of air, high-passed noise that swells and fades (the speed of the swing).
   power 1 = a normal hit, ~1.6 = a crit or a super-effective hit; dark = the hero's side getting hurt (lower, duller). */
function smack(power: number, dark = false) {
  const p = Math.min(2, Math.max(0.6, power)), lo = dark ? 0.8 : 1;
  // low: thump
  note(130 * lo, 0, 0.16 + 0.08 * p, { vol: 0.34 * p, to: 42 * lo });
  noise(0, 0.12 + 0.06 * p, { vol: 0.2 * p, freq: 260 * lo, to: 70, q: 0.8 });
  // mid: crunch and crackles
  noise(0.004, 0.07 + 0.03 * p, { vol: 0.2 * p, type: 'bandpass', freq: (dark ? 900 : 1400), to: 500, q: 1.4 });
  const cracks = p > 1.2 ? 4 : 2;
  for (let i = 0; i < cracks; i++) noise(0.012 + i * 0.022, 0.018, { vol: 0.12 * p, type: 'bandpass', freq: (dark ? 1500 : 2200) + i * 350, q: 4 });
  // high: whoosh of air
  noise(0, 0.18 + 0.1 * p, { vol: (dark ? 0.035 : 0.055) * p, type: 'highpass', freq: 3200, to: 8500, attack: 0.02 });
}

/* ---------------- effects ---------------- */
export const sfx = {
  tap: () => { if (!can()) return; note(1100, 0, 0.06, { type: 'triangle', vol: 0.09, to: 800 }); noise(0, 0.03, { vol: 0.04, type: 'highpass', freq: 4000 }); },
  pop: () => { if (!can()) return; note(420, 0, 0.12, { vol: 0.18, to: 920 }); },
  open: () => { if (!can()) return; run([72, 79], 0.06, 0.18, { type: 'triangle', vol: 0.08 }); noise(0, 0.18, { vol: 0.03, type: 'bandpass', freq: 1500, to: 5000 }); },
  page: () => { if (!can()) return; noise(0, 0.14, { vol: 0.05, type: 'bandpass', freq: 900, to: 3500, q: 0.8 }); },
  good: () => { if (!can()) return; run([72, 76, 79], 0.07, 0.22, { type: 'triangle', vol: 0.14 }); note(hz(84), 0.21, 0.35, { vol: 0.08 }); },
  bad: () => { if (!can()) return; note(330, 0, 0.16, { type: 'triangle', vol: 0.13, to: 220 }); note(262, 0.13, 0.24, { type: 'triangle', vol: 0.11, to: 180 }); },
  star: (i: number) => { if (!can()) return; note(hz(79 + i * 2), 0, 0.25, { type: 'triangle', vol: 0.13 }); },
  coin: () => { if (!can()) return; note(hz(83), 0, 0.08, { type: 'square', vol: 0.06 }); note(hz(88), 0.07, 0.3, { type: 'square', vol: 0.06 }); },
  found: () => { if (!can()) return; run([84, 88, 91, 96], 0.045, 0.3, { vol: 0.08 }); },
  rustle: () => { if (!can()) return; for (let i = 0; i < 3; i++) noise(i * 0.06, 0.09, { vol: 0.06, type: 'bandpass', freq: 2500 + i * 600, q: 2 }); },
  letter: (i: number) => { if (!can()) return; note(hz(72 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16][i % 10]), 0, 0.16, { type: 'triangle', vol: 0.12 }); },
  unlock: () => { if (!can()) return; noise(0, 0.04, { vol: 0.2, type: 'highpass', freq: 3000 }); noise(0.09, 0.05, { vol: 0.2, type: 'highpass', freq: 2200 }); run([79, 84, 88], 0.08, 0.4, { vol: 0.1 }, 0.15); },
  stamp: () => { if (!can()) return; note(140, 0, 0.18, { vol: 0.35, to: 60 }); noise(0, 0.08, { vol: 0.12, freq: 900 }); run([84, 91], 0.09, 0.5, { vol: 0.08 }, 0.12); },
  step: () => { if (!can()) return; run([67, 72, 76, 79], 0.08, 0.25, { type: 'triangle', vol: 0.12 }); note(hz(84), 0.32, 0.6, { vol: 0.1 }); },
  whoosh: () => { if (!can()) return; noise(0, 0.3, { vol: 0.12, type: 'bandpass', freq: 400, to: 2400, q: 1.5, attack: 0.08 }); },
  rain: () => { if (!can()) return; for (let i = 0; i < 8; i++) note(1200 + Math.random() * 900, i * 0.04, 0.05, { vol: 0.05 }); },
  win: () => { if (!can()) return; // a short victory tune with a bass under it
    const mel = [72, 72, 72, 76, 79, 77, 79, 84], at = [0, 0.12, 0.24, 0.36, 0.6, 0.72, 0.84, 1.0];
    mel.forEach((n, i) => note(hz(n), at[i], i === 7 ? 0.8 : 0.16, { type: 'square', vol: 0.06, filter: 3500 }));
    [48, 53, 55, 60].forEach((n, i) => note(hz(n), i * 0.3, 0.3, { type: 'triangle', vol: 0.14 }));
    run([72, 76, 79, 84], 0.02, 1.2, { vol: 0.05 }, 1.0);
  },
  lose: () => { if (!can()) return; [67, 66, 65, 64].forEach((n, i) => note(hz(n), i * 0.28, 0.32, { type: 'triangle', vol: 0.11 })); note(hz(48), 1.1, 0.9, { type: 'triangle', vol: 0.1 }); },
  /** 学识喷泉: a rising whoosh of water, a magic chime run and bright bubbles, then a held chord */
  fountain: () => { if (!can()) return;
    noise(0, 0.7, { vol: 0.1, type: 'bandpass', freq: 300, to: 3800, q: 1.2, attack: 0.12 });
    run([67, 71, 74, 79, 83, 86, 91], 0.055, 0.35, { type: 'triangle', vol: 0.09 }, 0.1);
    for (let i = 0; i < 7; i++) note(700 + Math.random() * 1100, 0.3 + i * 0.07, 0.07, { vol: 0.06, to: 1600 + Math.random() * 900 });
    [79, 83, 86, 91].forEach(n => note(hz(n), 0.55, 1.1, { vol: 0.05, attack: 0.05 }));
    noise(0.5, 0.9, { vol: 0.035, type: 'highpass', freq: 6500 });
  },
  /** one book of the fountain landing in the counter */
  bookIn: (i: number) => { if (!can()) return; note(hz(84 + (i % 5) * 2), 0, 0.12, { type: 'triangle', vol: 0.06 }); },
  levelUp: () => { if (!can()) return; run([60, 64, 67, 72, 76, 79, 84], 0.06, 0.3, { type: 'triangle', vol: 0.1 }); run([84, 88, 91], 0, 0.9, { vol: 0.06 }, 0.45); noise(0.4, 0.6, { vol: 0.04, type: 'highpass', freq: 6000 }); },
  /* battle */
  swing: () => { if (!can()) return; noise(0, 0.16, { vol: 0.14, type: 'bandpass', freq: 600, to: 3000, q: 2 }); },
  /* hits: the three-layer smack (low thump + mid crunch + high whoosh) */
  hit: () => { if (!can()) return; smack(1); },
  crit: () => { if (!can()) return; smack(1.6); note(hz(96), 0.03, 0.35, { type: 'triangle', vol: 0.06 }); note(hz(91), 0.03, 0.35, { type: 'triangle', vol: 0.05 }); },
  hurt: () => { if (!can()) return; smack(1.1, true); },
  heal: () => { if (!can()) return; run([76, 79, 83, 88], 0.07, 0.4, { vol: 0.09 }); noise(0, 0.5, { vol: 0.03, type: 'highpass', freq: 5000 }); },
  shield: () => { if (!can()) return; note(hz(79), 0, 0.5, { type: 'triangle', vol: 0.1 }); note(hz(79), 0, 0.5, { type: 'triangle', vol: 0.08, detune: 14 }); note(hz(86), 0.05, 0.45, { vol: 0.06 }); },
  debuff: () => { if (!can()) return; note(hz(64), 0, 0.3, { type: 'sawtooth', vol: 0.05, to: hz(57), filter: 1400 }); },
  ko: () => { if (!can()) return; note(500, 0, 0.35, { type: 'triangle', vol: 0.14, to: 120 }); run([88, 91, 96], 0.05, 0.25, { vol: 0.05 }, 0.25); },
  charge: () => { if (!can()) return; note(110, 0, 0.6, { type: 'sawtooth', vol: 0.06, to: 330, filter: 900, attack: 0.2 }); },
  /** a spell, by element */
  cast: (element: string) => {
    if (!can()) return;
    switch (element) {
      case 'fire': noise(0, 0.45, { vol: 0.2, freq: 300, to: 2400, attack: 0.05 }); for (let i = 0; i < 5; i++) noise(0.05 + i * 0.07, 0.03, { vol: 0.12, type: 'highpass', freq: 3000 }); break;
      case 'water': for (let i = 0; i < 6; i++) note(300 + i * 90 + Math.random() * 80, i * 0.05, 0.08, { vol: 0.12, to: 900 + i * 120 }); break;
      case 'thunder': noise(0, 0.06, { vol: 0.35, type: 'highpass', freq: 2000 }); noise(0.05, 0.7, { vol: 0.25, freq: 400, to: 80 }); note(70, 0.04, 0.6, { vol: 0.2, to: 40 }); break;
      case 'wind': noise(0, 0.55, { vol: 0.16, type: 'bandpass', freq: 500, to: 3200, q: 3, attack: 0.15 }); break;
      case 'earth': note(90, 0, 0.35, { vol: 0.35, to: 40 }); noise(0.02, 0.4, { vol: 0.18, freq: 500, to: 120 }); break;
      case 'light': run([84, 88, 91, 96], 0.04, 0.5, { vol: 0.07 }); noise(0, 0.5, { vol: 0.04, type: 'highpass', freq: 7000 }); break;
      case 'dark': note(hz(45), 0, 0.6, { type: 'sawtooth', vol: 0.08, to: hz(33), filter: 700 }); note(hz(46), 0, 0.6, { type: 'sawtooth', vol: 0.06, to: hz(34), filter: 700 }); break;
      default: sfx.swing();
    }
  },
};

/* ---------------- music ---------------- */
/** a track: tempo, key, a chord loop (each chord = scale degrees from the root), and which parts play */
interface Track {
  bpm: number; root: number; scale: number[]; chords: number[][]; seed: number;
  lead: OscillatorType; leadVol: number; bell?: boolean; arp?: boolean; pad?: boolean; drums?: 0 | 1 | 2; bass: 'soft' | 'pulse' | 'drive'; swing?: number;
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10];
const TRACKS: Record<string, Track> = {
  village: { bpm: 104, root: 60, scale: MAJOR, chords: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7]], seed: 3, lead: 'triangle', leadVol: 0.07, bell: true, arp: true, bass: 'soft', swing: 0.12 },
  story: { bpm: 76, root: 65, scale: MAJOR, chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]], seed: 8, lead: 'sine', leadVol: 0.06, bell: true, pad: true, bass: 'soft' },
  explore: { bpm: 92, root: 62, scale: DORIAN, chords: [[0, 2, 4], [3, 5, 7], [0, 2, 4], [4, 6, 8]], seed: 21, lead: 'triangle', leadVol: 0.06, arp: true, bass: 'soft', drums: 1, swing: 0.1 },
  battle: { bpm: 138, root: 57, scale: MINOR, chords: [[0, 2, 4], [5, 7, 9], [2, 4, 6], [6, 8, 10]], seed: 5, lead: 'square', leadVol: 0.045, arp: true, bass: 'pulse', drums: 2 },
  boss: { bpm: 150, root: 50, scale: MINOR, chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]], seed: 13, lead: 'sawtooth', leadVol: 0.035, arp: true, pad: true, bass: 'drive', drums: 2 },
};

/** a fixed little melody per track: 8 bars of eighth notes, chord tones on the strong beats, steps between */
function compose(t: Track) {
  let s = t.seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const rhythms = [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 0], [1, 1, 1, 0, 1, 0, 0, 0], [1, 0, 1, 1, 1, 0, 1, 0], [1, 0, 0, 0, 1, 1, 1, 0]];
  const bars: (number | null)[][] = [];
  let deg = 4;
  const motif = [0, 1, 2, 3].map(() => rhythms[Math.floor(rnd() * rhythms.length)]);
  for (let bar = 0; bar < 8; bar++) {
    const chord = t.chords[bar % t.chords.length], rhythm = motif[bar % 4], line: (number | null)[] = [];
    for (let i = 0; i < 8; i++) {
      if (!rhythm[i]) { line.push(null); continue; }
      if (i % 4 === 0) { const ct = chord[Math.floor(rnd() * 3)] + (rnd() < 0.5 ? 7 : 0); deg = ct; }
      else deg += rnd() < 0.5 ? 1 : -1;
      deg = Math.max(2, Math.min(13, deg));
      line.push(deg);
    }
    if (bar % 4 === 3) { line[6] = null; line[7] = null; line[4] = t.chords[bar % t.chords.length][0] + 7; } // phrases end resting on the chord
    bars.push(line);
  }
  return bars;
}
const degHz = (t: Track, deg: number, oct = 0) => hz(t.root + 12 * (Math.floor(deg / 7) + oct) + t.scale[((deg % 7) + 7) % 7]);

class MusicPlayer {
  private name = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private step = 0;          // eighth notes since the start
  private melody: (number | null)[][] = [];
  private ducked = false;
  private gen = 0;

  play(name: string) {
    if (name === this.name) { this.level(); return; }
    this.name = name;
    this.gen++;
    const b = B();
    if (!b) return;
    // fade the old one out, then start the new one from its first bar
    b.music.gain.cancelScheduledValues(b.ctx.currentTime);
    b.music.gain.setTargetAtTime(0.0001, b.ctx.currentTime, 0.12);
    const g = this.gen;
    setTimeout(() => { if (g === this.gen) this.start(); }, 380);
  }
  stop() { this.name = ''; this.gen++; const b = B(); if (b) b.music.gain.setTargetAtTime(0.0001, b.ctx.currentTime, 0.15); if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  /** while a voice line plays the music goes quiet */
  duck(on: boolean) { this.ducked = on; this.level(); }
  /** the music volume for the current state (muted, music off, ducked) */
  level() {
    const b = B();
    if (!b) return;
    const v = isMuted() || !musicWanted() || !this.name ? 0.0001 : this.ducked ? 0.18 : 1;
    b.music.gain.setTargetAtTime(v * 0.55, b.ctx.currentTime, this.ducked ? 0.08 : 0.4);
  }
  private start() {
    const b = B(), t = TRACKS[this.name];
    if (!b || !t) return;
    this.melody = compose(t);
    this.step = 0;
    this.nextTime = b.ctx.currentTime + 0.1;
    this.level();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 60);
  }
  private tick() {
    const b = B(), t = TRACKS[this.name];
    if (!b || !t) return;
    // waits for the first tap to unlock audio; in the background (app switched away, tab hidden) it rests
    if (b.ctx.state !== 'running' || (typeof document !== 'undefined' && document.hidden)) { this.nextTime = b.ctx.currentTime + 0.1; return; }
    const eighth = 60 / t.bpm / 2;
    if (this.nextTime < b.ctx.currentTime - 0.5) this.nextTime = b.ctx.currentTime + 0.05; // after the tab slept, carry on from now
    while (this.nextTime < b.ctx.currentTime + 0.25) {
      if (!isMuted() && musicWanted()) this.play8th(t, this.step, this.nextTime + (this.step % 2 ? (t.swing ?? 0) * eighth : 0));
      this.nextTime += eighth;
      this.step++;
    }
  }
  private play8th(t: Track, n: number, at: number) {
    const b = B()!, dest = b.music, beat = 60 / t.bpm, i = n % 8, bar = Math.floor(n / 8) % 8, chord = t.chords[bar % t.chords.length];
    // bass
    if (t.bass === 'soft' && (i === 0 || i === 4)) note(degHz(t, chord[i === 0 ? 0 : 2], -2), at, beat * 1.8, { type: 'triangle', vol: 0.16, dest }, true);
    if (t.bass === 'pulse') note(degHz(t, chord[0], -2), at, beat * 0.45, { type: 'triangle', vol: i % 2 ? 0.1 : 0.16, dest }, true);
    if (t.bass === 'drive') { note(degHz(t, chord[0], -2), at, beat * 0.42, { type: 'sawtooth', vol: 0.06, filter: 500, dest }, true); note(degHz(t, chord[0], -3), at, beat * 0.42, { type: 'sine', vol: 0.14, dest }, true); }
    // pad: the whole chord, held for the bar
    if (t.pad && i === 0) for (const d of chord) note(degHz(t, d, 0), at, beat * 4, { type: 'triangle', vol: 0.03, attack: 0.4, filter: 1600, dest }, true);
    // arpeggio
    if (t.arp) { const d = chord[[0, 1, 2, 1][Math.floor(i / 2) % 4]] + (i % 2 ? 7 : 0); note(degHz(t, d, 0), at, beat * 0.4, { type: t.bell ? 'sine' : 'triangle', vol: 0.035, dest }, true); }
    // melody (a music-box bell gets a quiet octave on top)
    const m = this.melody[bar]?.[i];
    if (m !== null && m !== undefined) {
      note(degHz(t, m, 0), at, beat * 0.9, { type: t.lead, vol: t.leadVol, filter: t.lead === 'square' || t.lead === 'sawtooth' ? 2600 : undefined, dest }, true);
      if (t.bell) note(degHz(t, m, 1), at, beat * 0.6, { type: 'sine', vol: t.leadVol * 0.35, dest }, true);
    }
    // drums
    if (t.drums) {
      if (i === 0 || i === 4 || (t.drums === 2 && i === 6)) note(120, at, 0.16, { vol: t.drums === 2 ? 0.3 : 0.16, to: 45, dest }, true);
      if (t.drums === 2 && (i === 2 || i === 6)) noise(at, 0.12, { vol: 0.09, type: 'bandpass', freq: 1800, dest }, true);
      if (i % 2 === 1 || t.drums === 2) noise(at, 0.035, { vol: t.drums === 2 ? 0.035 : 0.025, type: 'highpass', freq: 7000, dest }, true);
    }
  }
}
export const music = new MusicPlayer();
