/* Voice clips (Kokoro mp3s listed in the audio manifest) and synthesized sound effects.
   Clips are fetched and decoded on first use; after boot only the clips of the next few items in the child's
   learning queue are warmed (the bank has thousands of clips: warming them all kept the network and the dev
   server busy for minutes and held every decoded clip in memory). say('a', 'b') plays clips one after another and cancels
   whatever was playing; lines without a clip fall back to the device's speech synthesis. */
import Phaser from 'phaser';
import { S } from './progress/save';
import { initSynth, music } from './synth';
import { setHearable } from './learn/questions';
const muted = () => S().settings.muted;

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
  initSynth(ctx, muted, () => S().settings.music !== false);
  // listening questions need a voice: a clip, or the device's speech synthesis, and the sound on
  setHearable(text => !muted() && (!!manifest[text] || 'speechSynthesis' in window));
}
/** decode the clips for `texts` (those that have one) quietly, a few at a time, after the first screen is up */
export async function warmAudio(texts: string[]) {
  const have = [...new Set(texts)].filter(t => manifest[t]);
  for (let i = 0; i < have.length; i += 4) await Promise.all(have.slice(i, i + 4).map(load));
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

/** the clip key for `text` said in a story character's `voice` ("<voice>:<text>", tools/gen_audio.py), or the text
   itself (the narrator's clip, else the device voice) when that character has no clip for it */
export function voiced(text: string, voice?: string): string {
  const key = `${voice}:${text}`;
  return voice && manifest[key] ? key : text;
}
/** the words of a clip key (without a "<voice>:" in front), for the device voice */
const plain = (key: string) => key.replace(/^a[fm]_[a-z]+:/, '');

export function stopVoice() {
  token++;
  music.duck(false);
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
      gain.gain.value = muted() ? 0 : 1;
      src.connect(gain).connect(c.destination);
      src.onended = () => { if (current === src) current = null; resolve(); };
      current = src;
      src.start();
    });
  }
  if (!('speechSynthesis' in window) || muted()) return;
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(plain(text));
    u.lang = 'en-US'; u.rate = 0.85;
    u.onend = () => resolve(); u.onerror = () => resolve();
    setTimeout(resolve, 1200 + text.length * 120); // some WebViews never fire onend
    speechSynthesis.speak(u);
  });
}

export async function say(...texts: (string | string[])[]) {
  stopVoice();
  const t = token;
  music.duck(true); // the music steps back while English is spoken
  try {
    for (const text of texts.flat()) {
      if (t !== token) return;
      await playOne(text, t);
    }
  } finally { if (t === token) music.duck(false); }
}

/* ---- sound effects and music live in synth.ts ---- */
export { sfx, music } from './synth';
