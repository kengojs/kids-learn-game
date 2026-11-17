/* Rive characters drawn on a <canvas> laid over the Phaser canvas (Phaser DOM element).
   A character is only used when its .riv file has the state machine and trigger inputs listed in RIVES;
   otherwise tryCreate resolves null and the caller keeps its PNG fallback. That way a half-finished
   .riv never breaks the game. */
import Phaser from 'phaser';
import { Rive, RuntimeLoader } from '@rive-app/canvas';

RuntimeLoader.setWasmUrl('assets/rive/rive.wasm'); // bundled copy, never the CDN
Rive.suppressDeprecationWarnings = ['default-state-machine'];

/** expected structure of each character file */
const RIVES: Record<string, { src: string; stateMachine: string; triggers: string[] }> = {
  milo: { src: 'assets/rive/milo.riv', stateMachine: 'State Machine 1', triggers: ['correct', 'wrong'] },
};

/** characters whose file failed the check: not retried until the app restarts */
const rejected = new Set<string>();

export class RiveActor {
  private constructor(private dom: Phaser.GameObjects.DOMElement, private rive: Rive, private machine: string) {}

  static tryCreate(scene: Phaser.Scene, x: number, y: number, size: number, id: string): Promise<RiveActor | null> {
    const spec = RIVES[id];
    if (!spec || rejected.has(id) || !scene.game.domContainer) return Promise.resolve(null);
    return fetch(spec.src, { method: 'HEAD' }).then(r => {
      if (!r.ok) { rejected.add(id); return null; }
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size * 2;
      canvas.style.width = canvas.style.height = size + 'px';
      canvas.style.pointerEvents = 'none';
      const dom = scene.add.dom(x, y, canvas);
      return new Promise<RiveActor | null>(resolve => {
        const giveUp = (why: string) => { rejected.add(id); console.info('[rive] ' + id + ' not used: ' + why); rive.cleanup(); dom.destroy(); resolve(null); };
        const rive: Rive = new Rive({
          src: spec.src, canvas, autoplay: false, // the state machine is started only after checking it exists
          onLoad: () => {
            if (!rive.stateMachineNames.includes(spec.stateMachine)) return giveUp('no state machine "' + spec.stateMachine + '"');
            rive.play(spec.stateMachine); // inputs are only readable once the machine is instanced
            const names = (rive.stateMachineInputs(spec.stateMachine) ?? []).map(i => i.name);
            const missing = spec.triggers.filter(t => !names.includes(t));
            if (missing.length) return giveUp('missing inputs ' + missing.join(', '));
            rive.resizeDrawingSurfaceToCanvas();
            resolve(new RiveActor(dom, rive, spec.stateMachine));
          },
          onLoadError: () => giveUp('load error'),
        });
      });
    }).catch(() => null);
  }
  fire(trigger: string) { (this.rive.stateMachineInputs(this.machine) ?? []).find(i => i.name === trigger)?.fire(); }
  destroy() { this.rive.cleanup(); this.dom.destroy(); }
}
