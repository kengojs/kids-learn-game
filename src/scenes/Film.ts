/* Film: a 3–5 second 过场动画 made of a few painted keyframes (GDD §10.7.1). Each shot's picture is panned / zoomed
   from its `from` camera to its `to` camera and cross-faded into the next; a caption (English read aloud, Chinese
   underneath) sits at the bottom, sparkles drift over it, and a shot may bring in the player's own hero. Everything
   comes from the film's data (assets/content-src/films/<id>.json); a shot whose picture is not drawn yet shows its
   fallback hd background. A tap skips it when the film is skippable. At the end it goes on to `next`.
   Usage: go(scene, 'Film', { film: 'film_xinxin_meadow_clear', next: 'Clear', nextData: { region } }) */
import Phaser from 'phaser';
import { W, H, text } from '../ui/kit';
import { burst } from '../ui/fx';
import { charArt } from '../ui/actor';
import { hdBg } from '../ui/hdart';
import { enter, go } from './common';
import { sfx, say } from '../core/audio';
import { G } from '../core/data/content';
import { S } from '../core/progress/save';
import { clearCast } from '../story/story';
import { camAt, filmMs, shotStarts } from '../story/film';
import type { FilmDef, FilmShot } from '../core/data/types';

type FilmData = { film: string; next?: string; nextData?: object };
const picKey = (f: FilmDef, s: FilmShot) => `film:${f.id}:${s.id}`;

export class FilmScene extends Phaser.Scene {
  constructor() { super('Film'); }
  private left = false;
  private next = 'Hub';
  private nextData?: object;

  preload() {
    const f = G().common.films.find(x => x.id === (this.scene.settings.data as FilmData).film);
    for (const s of f?.shots ?? []) if (s.src && !this.textures.exists(picKey(f!, s))) this.load.image(picKey(f!, s), s.src);
  }

  create(d: FilmData) {
    enter(this, { backdrop: false });
    this.left = false;
    this.next = d.next ?? 'Hub'; this.nextData = d.nextData;
    const f = G().common.films.find(x => x.id === d.film);
    if (!f) { this.leave(); return; }
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000).setDepth(-20);
    const starts = shotStarts(f), fade = f.crossfadeMs;
    let prev: Phaser.GameObjects.Image | null = null;
    f.shots.forEach((s, i) => this.time.delayedCall(starts[i], () => { prev = this.shot(f, s, i, prev, fade); }));

    if (f.skippable) {
      text(this, W - 20, H - 20, '点一下跳过', 18, { color: 0xffffff }).setOrigin(1, 1).setDepth(30).setAlpha(0.75);
      this.input.once('pointerdown', () => this.leave());
      this.input.keyboard?.once('keydown', () => this.leave());
    }
    this.time.delayedCall(filmMs(f), () => this.leave());
  }

  /** one shot: its picture fades in over the last one and moves from `from` to `to`; caption, hero, sparkles */
  private shot(f: FilmDef, s: FilmShot, i: number, prev: Phaser.GameObjects.Image | null, fade: number) {
    const key = s.src && this.textures.exists(picKey(f, s)) ? picKey(f, s) : hdBg(this, s.fallback ?? '');
    let img: Phaser.GameObjects.Image | null = null;
    if (key) {
      const src = this.textures.get(key).getSourceImage(), cover = Math.max(W / src.width, H / src.height);
      img = this.add.image(W / 2, H / 2, key).setDepth(-10 + i).setAlpha(i === 0 ? 1 : 0);
      const place = (k: number) => { const c = camAt(s.from, s.to, k); img!.setScale(cover * c.zoom).setPosition(W / 2 + c.x, H / 2 + c.y); };
      place(0);
      const p = { k: 0 };
      this.tweens.add({ targets: p, k: 1, duration: s.ms + (i < f.shots.length - 1 ? fade : 0), ease: 'Sine.inOut', onUpdate: () => place(p.k) });
      if (i > 0) this.tweens.add({ targets: img, alpha: 1, duration: fade });
    }
    if (prev) { const old = prev; this.tweens.add({ targets: old, alpha: 0, duration: fade, delay: fade, onComplete: () => old.destroy() }); }
    if (i > 0) sfx.whoosh();

    // caption: English large (read aloud), Chinese under it
    if (s.en) {
      const en = text(this, W / 2, H - 120, s.en, 44, { display: true, color: 0xffffff }).setStroke('#3a2a4a', 10).setDepth(20).setAlpha(0);
      const zh = text(this, W / 2, H - 68, s.zh ?? '', 26, { display: true, color: 0xfff6d8 }).setStroke('#3a2a4a', 7).setDepth(20).setAlpha(0);
      this.tweens.add({ targets: [en, zh], alpha: 1, duration: 200 });
      this.tweens.add({ targets: [en, zh], alpha: 0, duration: 200, delay: Math.max(200, s.ms - 200), onComplete: () => { en.destroy(); zh.destroy(); } });
      say(s.en);
    }
    // the player's own hero hops in (the pictures leave room for every look)
    if (s.hero) {
      const me = clearCast(S().currentRegion, S())[0], h = s.hero;
      const body = charArt(this, h.x, H + h.size, me.id, me.emoji, h.size).setDepth(15);
      this.tweens.add({ targets: body, y: h.y, delay: h.delayMs, duration: 380, ease: 'Back.out', onStart: () => sfx.pop(),
        onComplete: () => this.tweens.add({ targets: body, y: h.y - 18, duration: 240, yoyo: true, repeat: -1, repeatDelay: 300 }) });
    }
    if (f.sparkles) burst(this, W * (0.3 + 0.4 * ((i * 37) % 10) / 10), H * 0.4, 12, 18);
    return img;
  }

  private leave() {
    if (this.left) return;
    this.left = true;
    go(this, this.next, this.nextData);
  }
}
