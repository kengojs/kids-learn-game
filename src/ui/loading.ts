/* The HTML loading screen (index.html #boot): a label and a progress bar above the game canvas. Boot shows it while the
   game starts; after a login it comes back (the login page removed it) and stays up until the first screen has loaded
   its pictures and drawn itself, so the child never looks at an empty screen. */

const STYLE = 'position:fixed;inset:0;z-index:10;background:linear-gradient(#bfe6ff,#e2f5dc);display:grid;place-items:center;'
  + 'font:700 20px system-ui,sans-serif;color:#55737a;text-align:center';

/** the overlay, made again when it was removed earlier (e.g. before the login page) */
function overlay(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('boot');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'boot';
  el.setAttribute('style', STYLE);
  el.innerHTML = '<div><div id="boot-label"></div><div id="boot-bar" style="width:min(60vw,360px);height:12px;margin:14px auto 0;'
    + 'border-radius:6px;background:#ffffffaa;overflow:hidden"><i id="boot-fill" style="display:block;width:0;height:100%;'
    + 'background:#6cc06a;transition:width .2s"></i></div></div>';
  document.body.appendChild(el);
  return el;
}

let shown = 0; // the bar never goes back while one loading run lasts

/** set the loading screen's label and bar (0..1); false when it is not showing (and `make` was not asked) */
export function loadingNote(label: string, frac: number, make = false): boolean {
  const el = make ? overlay() : (typeof document === 'undefined' ? null : document.getElementById('boot'));
  if (!el) return false;
  const l = document.getElementById('boot-label'), f = document.getElementById('boot-fill');
  shown = Math.max(shown, Math.max(0, Math.min(1, frac)));
  if (l) l.textContent = label;
  if (f) f.style.width = Math.round(shown * 100) + '%';
  return true;
}

/** show the loading screen again from an empty bar (after the login page) */
export function showLoading(label: string, frac = 0): void {
  shown = 0;
  loadingNote(label, frac, true);
}

/** whether the loading screen is up */
export const loadingShown = () => typeof document !== 'undefined' && !!document.getElementById('boot');

/** take the loading screen away */
export function hideLoading(): void {
  if (typeof document !== 'undefined') document.getElementById('boot')?.remove();
  shown = 0;
}

/** "label 42%": the percent shown next to a label */
export const pct = (label: string, frac: number) => `${label} ${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;

let handOff = false;
/** keep the loading screen up across the move to the first screen: that screen's preload shows its own progress on it
   (loadingPreload) and its create takes it away */
export function handLoadingTo(_game: unknown): void { handOff = loadingShown(); }

/** called at the start of every scene's preload (main.ts): when the loading screen was handed over, show the loader's
   progress on it and take it away once the scene has drawn itself */
export function loadingPreload(scene: {
  load: { on(e: 'progress', f: (v: number) => void): unknown; off(e: 'progress', f: (v: number) => void): unknown };
  events: { once(e: string, f: () => void): unknown };
}): void {
  if (!handOff) return;
  handOff = false;
  const from = shown;
  const onProgress = (v: number) => loadingNote(pct('正在布置场景…', v), from + (1 - from) * v);
  scene.load.on('progress', onProgress);
  scene.events.once('create', () => { scene.load.off('progress', onProgress); hideLoading(); });
}
