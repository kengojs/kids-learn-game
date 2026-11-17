/* Voice clips (Kokoro mp3s listed in the audio manifest) and synthesized sound effects.
   Clips are fetched and decoded on first use (and warmed in the background after boot), so the game does
   not wait for 60 decodes before showing the map. say('a', 'b') plays clips one after another and cancels
   whatever was playing; lines without a clip fall back to the device's speech synthesis. */
import Phaser from 'phaser';
import { progress } from './save';

let game: Phaser.Game;
let base = '';
let manifest: Record<string, string> = {};
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let token = 0;
let current: AudioBufferSourceNode | null = null;

function ctx(): AudioContext | null {
  const sm = game?.sound as Phaser.Sound.WebAudioSoundManager | undefined;
  return sm && 'context' in sm ? sm.context : null;
}

export function initAudio(g: Phaser.Game, m: Record<string, string>, folder: string) {
  game = g; manifest = m; base = folder;
}
/** decode every clip quietly, a few at a time, after the first screen is up */
export async function warmAudio() {
  const texts = Object.keys(manifest);
  for (let i = 0; i < texts.length; i += 4) await Promise.all(texts.slice(i, i + 4).map(load));
}
function load(text: string): Promise<AudioBuffer | null> {
  let p = buffers.get(text);
  if (!p) {
    const file = manifest[text], c = ctx();
    p = !file || !c ? Promise.resolve(null)
      : fetch(base + file.split('/').pop()).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => c.decodeAudioData(b)).catch(() => null);
    buffers.set(text, p);
  }
  return p;
}

export function stopVoice() {
  token++;
  try { current?.stop(); } catch { /* already stopped */ }
  current = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

async function playOne(text: string, t: number): Promise<void> {
  const buf = await load(text), c = ctx();
  if (t !== token) return;
  if (buf && c) {
    if (c.state === 'suspended') await c.resume().catch(() => undefined);
    return new Promise(resolve => {
      const src = c.createBufferSource();
      src.buffer = buf;
      const gain = c.createGain();
      gain.gain.value = progress.muted ? 0 : 1;
      src.connect(gain).connect(c.destination);
      src.onended = () => { if (current === src) current = null; resolve(); };
      current = src;
      src.start();
    });
  }
  if (!('speechSynthesis' in window) || progress.muted) return;
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 0.85;
    u.onend = () => resolve(); u.onerror = () => resolve();
    setTimeout(resolve, 1200 + text.length * 120); // some WebViews never fire onend
    speechSynthesis.speak(u);
  });
}

export async function say(...texts: (string | string[])[]) {
  stopVoice();
  const t = token;
  for (const text of texts.flat()) {
    if (t !== token) return;
    await playOne(text, t);
  }
}

/* ---- sound effects: tiny synth so no extra files are needed ---- */
function tone(f: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, f2?: number) {
  const c = ctx();
  if (!c || progress.muted) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
export const sfx = {
  tap: () => tone(660, 0, 0.08, 'triangle', 0.12),
  pop: () => tone(520, 0, 0.12, 'sine', 0.2, 880),
  good: () => { tone(660, 0, 0.12, 'triangle'); tone(880, 0.1, 0.18, 'triangle'); },
  bad: () => tone(240, 0, 0.25, 'sawtooth', 0.08, 160),
  star: (i: number) => tone(880 + i * 220, 0, 0.2, 'triangle', 0.15),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.16)),
  whoosh: () => tone(300, 0, 0.25, 'sine', 0.12, 900),
  rain: () => { for (let i = 0; i < 6; i++) tone(1200 + Math.random() * 800, i * 0.05, 0.05, 'sine', 0.05); },
};
