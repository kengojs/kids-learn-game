/* Listening to the child read a line aloud (GDD §10.8 "# speak"). Uses the browser's own speech recogniser
   (Chrome: webkitSpeechRecognition — the sound is sent to the browser maker's server to be recognised). Where there is
   none (Firefox, the Android WebView without a plugin) or the microphone is refused, canListen() is false / listen()
   resolves null, and the scene falls back to an "I said it" button, so a child is never stuck. */

type Rec = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; abort(): void;
};
type RecCtor = new () => Rec;

const ctor = (): RecCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** true when this browser has a speech recogniser */
export const canListen = () => !!ctor();

let live: Rec | null = null;

/** Listen once (up to `ms`) and resolve with everything heard (several guesses), [] when nothing was heard, or null
   when listening is impossible here (no recogniser, microphone refused, no network). */
export function listen(ms = 6000): Promise<string[] | null> {
  const C = ctor();
  if (!C) return Promise.resolve(null);
  stopListening();
  return new Promise(resolve => {
    const r = new C();
    live = r;
    r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
    const heard: string[] = [];
    let done = false;
    const finish = (v: string[] | null) => { if (done) return; done = true; clearTimeout(timer); if (live === r) live = null; resolve(v); };
    r.onresult = e => {
      for (let i = 0; i < e.results.length; i++) for (let j = 0; j < e.results[i].length; j++) heard.push(e.results[i][j].transcript);
    };
    r.onerror = e => finish(e.error === 'no-speech' || e.error === 'aborted' ? heard : null);
    r.onend = () => finish(heard);
    const timer = setTimeout(() => { try { r.abort(); } catch { /* gone */ } finish(heard); }, ms);
    try { r.start(); } catch { finish(null); }
  });
}

/** stop listening (leaving the scene, skipping) */
export function stopListening() {
  try { live?.abort(); } catch { /* already stopped */ }
  live = null;
}
