/* One-shot Lottie effects (content-src/fx/*.json, e.g. from LottieFiles) played on a DOM layer over the game. */
import Phaser from 'phaser';
import lottie from 'lottie-web/build/player/lottie_light';

export function playLottie(scene: Phaser.Scene, name: string, x: number, y: number, size: number) {
  if (!scene.game.domContainer) return;
  const div = document.createElement('div');
  div.style.width = div.style.height = size + 'px';
  div.style.pointerEvents = 'none';
  const dom = scene.add.dom(x, y, div).setDepth(1002);
  const anim = lottie.loadAnimation({ container: div, renderer: 'svg', loop: false, autoplay: true, path: `assets/fx/${name}.json` });
  const end = () => { anim.destroy(); dom.destroy(); };
  anim.addEventListener('complete', end);
  anim.addEventListener('data_failed', end);
  scene.events.once('shutdown', end);
}
