/* The cutscene stage (GDD §10.8): a wide painted picture (stage_<region>_<name>, 1920 x 800) the camera pans across,
   with the story's characters as pixel people walking, turning, hopping and showing feelings in bubbles, and the
   moments where the child acts (tap, drag, a timing tap). Directions come from Ink tags (src/story/stage.ts).
   Everything lives in one container (`root`) that slides left and right, so the screen's buttons and dialogue box
   never move. */
import Phaser from 'phaser';
import { W, H, C, art, text, cardShape, groundShadow, Button } from './kit';
import { charArt, setPose, act } from './actor';
import { paintValley, rainbowArc } from './rainbow';
import { hdBg, bgScale } from './hdart';
import { PIXEL } from './pixel';
import { sfx, say, stopVoice } from '../core/audio';
import { speakerInfo } from '../story/story';
import { cfg, region } from '../core/data/content';
import { STAGE_W, GROUND_Y, camFor, settle, type Direction } from '../story/stage';
import type { SaveData } from '../core/progress/save';

/** how tall a character stands on the stage */
const SIZE = 168;
/** walking speed, stage px per second (running is twice as fast) */
const WALK = 300;

interface Actor { c: Phaser.GameObjects.Container; face: Phaser.GameObjects.Container; left: boolean; mark?: Phaser.GameObjects.Container }

/** "English ｜ 中文" → both halves (a copy of Story's splitLine, kept here so ui/ does not import a scene) */
const split = (s: string) => { const i = s.indexOf('｜'); return i < 0 ? { en: '', zh: s.trim() } : { en: s.slice(0, i).trim(), zh: s.slice(i + 1).trim() }; };

export class Stage {
  /** the sliding world: picture, props and characters */
  readonly root: Phaser.GameObjects.Container;
  private actors = new Map<string, Actor>();
  private props = new Map<string, Phaser.GameObjects.Container>();
  private ground = GROUND_Y;
  private prompt?: Phaser.GameObjects.Container;
  /** true while a stage is open (the Story scene then lays its dialogue box out for it) */
  open = false;
  /** set when the scene is leaving: every running direction stops waiting */
  private dead = false;
  /** 快进演出 (GDD §10.8): directions jump to where they end, nothing is played and nothing waits for the child */
  private fast = false;
  /** stopped or fast-forwarding: an interaction or animation in progress gives up and leaves the end state */
  private get stopped() { return this.dead || this.fast; }

  constructor(private scene: Phaser.Scene, private regionId: string, private save: () => SaveData, private onOpen: (open: boolean) => void) {
    this.root = scene.add.container(0, 0).setDepth(-5).setVisible(false);
    scene.events.once('shutdown', () => { this.dead = true; });
  }

  /** clean-ups for the interaction now waiting on the child (its touch areas, hand, rings); run by kill() */
  private onKill = new Set<() => void>();
  /** run `fn` if the stage is killed while an interaction waits; returns the call that unregisters it */
  private untilKill(fn: () => void) { this.onKill.add(fn); return () => { this.onKill.delete(fn); }; }

  /** stop everything (skip, leaving): a waiting tap / drag / timing game is torn down too, so its full-screen
     touch area never stays behind to swallow the next buttons */
  kill() {
    this.dead = true; this.clearPrompt();
    const fs = [...this.onKill]; this.onKill.clear();
    for (const f of fs) f();
  }

  /** switch to 快进演出: a tap / drag / timing moment waiting on the child is torn down, and every direction from
     here on (the rest of a beat now playing too) jumps to its end */
  fastForward() {
    if (this.fast) return;
    this.fast = true; this.clearPrompt();
    const fs = [...this.onKill]; this.onKill.clear();
    for (const f of fs) f();
  }

  /** play directions one after another; resolves when the last has finished (interactive ones wait for the child).
     In 快进演出 the rest are settled at once (story/stage.ts settle). */
  async run(ds: Direction[]) {
    for (let i = 0; i < ds.length; i++) {
      if (this.dead) return;
      if (this.fast) { this.instant(settle(ds.slice(i))); return; }
      await this.one(ds[i]);
    }
  }

  /** settled directions (stage / unstage / place / face / cam / prop / unprop / leave), applied with no animation */
  private instant(ds: Direction[]) {
    const s = this.scene;
    for (const d of ds) {
      if (this.dead) return;
      switch (d.op) {
        case 'stage': this.openStage(d.name, d.ground); this.root.setAlpha(1); break;
        case 'unstage': this.root.setVisible(false); this.open = false; this.onOpen(false); break;
        case 'place': {
          const isNew = !this.actors.has(d.who), a = this.actor(d.who);
          s.tweens.killTweensOf(a.c); a.c.y = this.ground - SIZE / 2; a.c.x = d.x;
          this.turn(a, d.faceLeft ?? (isNew ? d.x > STAGE_W / 2 : a.left));
          break;
        }
        case 'face': this.turn(this.actor(d.who), d.left); break;
        case 'cam': s.tweens.killTweensOf(this.root); this.root.x = -camFor(d.x, W); break;
        case 'prop': {
          this.props.get(d.id)?.destroy();
          const p = art(s, d.x, this.ground - 34, d.emoji, 76);
          this.root.add(p); this.props.set(d.id, p);
          break;
        }
        case 'unprop': this.props.get(d.id)?.destroy(); this.props.delete(d.id); break;
        case 'leave': this.actors.get(d.who)?.c.destroy(); this.actors.delete(d.who); break;
        default: break;
      }
    }
  }

  /** a new stage picture (# stage): clears the characters and props; the caller fades it in */
  private openStage(name0: string, ground?: number) {
    const s = this.scene;
    this.ground = ground ?? GROUND_Y;
    this.root.removeAll(true); this.actors.clear(); this.props.clear();
    const name = `stage_${this.regionId}_${name0}`, key = PIXEL ? hdBg(s, name) : '';
    if (key) {
      const bg = s.add.image(0, 0, key).setOrigin(0, 0).setScale(bgScale(name));
      this.root.add(bg);
      if (this.regionId === 'rainbow_valley') {
        paintValley(bg, this.save().regions[this.regionId]);
        if (name0 === 'hill') this.root.add(rainbowArc(s.add.graphics(), 910, 510));
      }
    }
    else { // no picture: a plain sky and meadow, so the stage still works
      const g = s.add.graphics();
      g.fillGradientStyle(C.skyTop, C.skyTop, 0xcdeccf, 0xcdeccf, 1).fillRect(0, 0, STAGE_W, H);
      g.fillStyle(0x8fcf72, 1).fillRect(0, this.ground - 30, STAGE_W, H - this.ground + 30);
      this.root.add(g);
    }
    this.root.setPosition(0, 0).setVisible(true).setAlpha(0);
    this.open = true; this.onOpen(true);
  }

  /** the character standing on the stage, if any */
  has(who: string) { return this.open && this.actors.has(who); }

  /** pan so `who` is on screen (the speaker of a line); marks them with a little ▼ while they talk */
  focus(who: string | null) {
    for (const a of this.actors.values()) a.mark?.setVisible(false);
    if (!who || !this.open) return;
    const a = this.actors.get(who);
    if (!a) return;
    const sx = a.c.x + this.root.x;
    if (sx < 160 || sx > W - 160) this.pan(a.c.x);
    if (!a.mark) {
      a.mark = this.scene.add.container(0, -SIZE / 2 - 34, [text(this.scene, 0, 0, '▼', 26, { color: C.sun, weight: 900 }).setStroke('#4b2a14', 6)]);
      a.c.add(a.mark);
      this.scene.tweens.add({ targets: a.mark, y: a.mark.y - 10, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    a.mark.setVisible(true);
  }

  private wait(ms: number) { return new Promise<void>(res => this.scene.time.delayedCall(ms, res)); }
  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>(res => { this.scene.tweens.add({ ...cfg, onComplete: () => res() }); });
  }

  private pan(x: number, ms?: number) {
    const to = -camFor(x, W);
    const d = ms ?? Math.max(250, Math.abs(to - this.root.x) * 1.1);
    this.scene.tweens.killTweensOf(this.root);
    return this.tween({ targets: this.root, x: to, duration: d, ease: 'Sine.inOut' });
  }

  private actor(who: string): Actor {
    const got = this.actors.get(who);
    if (got) return got;
    const mon = region(this.regionId).monsters[who]; // a monster can act on a stage too (by its monster id)
    const info = mon ? { id: mon.id, emoji: mon.emoji, name: mon.name } : speakerInfo(this.regionId, who, this.save()) ?? { id: who, emoji: '❔', name: who };
    const c = this.scene.add.container(0, this.ground - SIZE / 2);
    const face = charArt(this.scene, 0, 0, info.id, info.emoji, SIZE);
    c.add([groundShadow(this.scene, 0, SIZE / 2 - 6, SIZE * 0.6, 20, 0.22), face]);
    this.root.add(c);
    const a: Actor = { c, face, left: false };
    this.actors.set(who, a);
    if (!face.getData('pose')) this.scene.tweens.add({ targets: face, y: -6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' }); // emoji bodies breathe
    return a;
  }

  private turn(a: Actor, left: boolean) { a.left = left; setPose(a.face, 'idle', left); if (!a.face.getData('pose')) a.face.setScale(left ? -1 : 1, 1); }

  private async walk(a: Actor, x: number, fast: boolean) {
    const dist = Math.abs(x - a.c.x);
    if (dist < 2) return;
    a.left = x < a.c.x;
    setPose(a.face, 'walk', a.left);
    if (!a.face.getData('pose')) a.face.setScale(a.left ? -1 : 1, 1);
    const ms = (dist / (fast ? WALK * 2 : WALK)) * 1000;
    // the camera keeps the walker on screen
    const end = x + this.root.x;
    if (end < 120 || end > W - 120) this.pan(x, ms);
    await this.tween({ targets: a.c, x, duration: ms, ease: 'Linear' });
    setPose(a.face, 'idle', a.left);
  }

  private async one(d: Direction) {
    const s = this.scene;
    switch (d.op) {
      case 'stage':
        this.openStage(d.name, d.ground);
        await this.tween({ targets: this.root, alpha: 1, duration: 350 });
        return;
      case 'unstage':
        await this.tween({ targets: this.root, alpha: 0, duration: 300 });
        this.root.setVisible(false); this.open = false; this.onOpen(false);
        return;
      case 'enter': {
        const a = this.actor(d.who);
        a.c.x = d.from === 'left' ? -this.root.x - 120 : -this.root.x + W + 120;
        return this.walk(a, d.x, false);
      }
      case 'place': {
        const a = this.actor(d.who);
        a.c.x = d.x;
        this.turn(a, d.faceLeft ?? d.x > STAGE_W / 2);
        return;
      }
      case 'walk': return this.walk(this.actor(d.who), d.x, d.fast);
      case 'face': this.turn(this.actor(d.who), d.left); return this.wait(150);
      case 'exit': {
        const a = this.actor(d.who);
        await this.walk(a, d.to === 'left' ? -this.root.x - 160 : -this.root.x + W + 160, d.fast);
        a.c.destroy(); this.actors.delete(d.who);
        return;
      }
      case 'emote': return this.emote(this.actor(d.who), d.mark);
      case 'jump': {
        const a = this.actor(d.who);
        sfx.pop();
        await this.tween({ targets: a.c, y: a.c.y - 46, duration: 170, yoyo: true, ease: 'Quad.out' });
        return;
      }
      case 'shake': s.cameras.main.shake(320, 0.012); return this.wait(320);
      case 'cam': return this.pan(d.x);
      case 'wait': return this.wait(d.s * 1000);
      case 'prop': {
        this.props.get(d.id)?.destroy();
        const p = art(s, d.x, this.ground - 34, d.emoji, 76);
        p.setScale(0); this.root.add(p); this.props.set(d.id, p);
        await this.tween({ targets: p, scale: 1, duration: 260, ease: 'Back.out' });
        return;
      }
      case 'unprop': {
        const p = this.props.get(d.id);
        this.props.delete(d.id);
        if (p) await this.tween({ targets: p, scale: 0, duration: 200, onComplete: () => p.destroy() } as never);
        return;
      }
      case 'tap': return this.tap(d.target, d.prompt);
      case 'drag': return this.drag(d.prop, d.target, d.prompt);
      case 'timing': return d.kind === 'dodge' ? this.dodge(d.mover, d.who, d.prompt) : this.flap(d.who, d.prompt);
      case 'leave': this.actors.get(d.who)?.c.destroy(); this.actors.delete(d.who); return;
    }
  }

  /** a bubble over a character's head: "!" "?" "♥" "💧" or any emoji */
  private async emote(a: Actor, mark: string) {
    const s = this.scene;
    const isText = /^[!?！？♥♪…]+$/.test(mark);
    const inner = isText ? text(s, 0, -2, mark.replace('♥', '❤'), 34, { weight: 900, color: mark.includes('♥') ? C.coral : C.ink }) : art(s, 0, 0, mark, 40);
    const b = s.add.container(SIZE * 0.32, -SIZE / 2 - 26, [cardShape(s, 64, 58, 22, C.surface, C.line, { strokeW: 3, shadow: 3, gloss: 0 }), inner]);
    a.c.add(b);
    b.setScale(0);
    sfx.pop();
    await this.tween({ targets: b, scale: 1, duration: 200, ease: 'Back.out' });
    await this.wait(750);
    s.tweens.add({ targets: b, alpha: 0, y: b.y - 12, duration: 250, onComplete: () => b.destroy() });
  }

  /* ---- things the child does ---- */

  /** the instruction banner at the top (English read aloud, Chinese under it) */
  private showPrompt(line: string, sub = '') {
    this.clearPrompt();
    const s = this.scene, { en, zh } = split(line);
    const box = s.add.container(W / 2, 150).setDepth(60);
    box.add(cardShape(s, 900, 120, 26, C.goldSoft, C.sunShade, { strokeW: 4, shadow: 6 }));
    box.add(text(s, 30, -18, '👆 ' + (en || zh), 32, { display: true, wrap: 780 }));
    box.add(text(s, 30, 30, sub || (en ? zh : ''), 20, { color: C.muted, weight: 800 }));
    if (en) { box.add(new Button(s, -400, 0, { emoji: '🔊', kind: 'alt', w: 64, h: 64, onClick: () => say(en) })); say(en); }
    box.setScale(0.85); s.tweens.add({ targets: box, scale: 1, duration: 220, ease: 'Back.out' });
    this.prompt = box;
    return box;
  }
  private clearPrompt() { this.prompt?.destroy(); this.prompt = undefined; }
  private subline(t: string) { const tx = this.prompt?.list[2] as Phaser.GameObjects.Text | undefined; tx?.setText(t); }

  /** a bouncing hand over a thing to tap / drag */
  private hand(x: number, y: number) {
    const h = art(this.scene, x, y, '👆', 54).setAngle(180);
    this.root.add(h);
    this.scene.tweens.add({ targets: h, y: y - 16, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    return h;
  }

  private thing(id: string): Phaser.GameObjects.Container | null {
    return this.actors.get(id)?.c ?? this.props.get(id) ?? null;
  }

  private async tap(target: string, prompt: string) {
    const t = this.thing(target);
    if (!t) return; // a missing target never blocks the story
    await this.pan(t.x);
    this.showPrompt(prompt);
    const top = t.y - (this.actors.has(target) ? SIZE / 2 + 40 : 80);
    const hand = this.hand(t.x, top);
    const glow = this.scene.add.ellipse(t.x, t.y + (this.actors.has(target) ? SIZE / 2 - 6 : 30), 150, 40, C.sun, 0.45);
    this.root.addAt(glow, this.root.getIndex(t));
    this.scene.tweens.add({ targets: glow, alpha: 0.15, duration: 500, yoyo: true, repeat: -1 });
    const zone = this.scene.add.zone(t.x, t.y, 200, this.actors.has(target) ? SIZE + 40 : 160).setInteractive({ useHandCursor: true });
    this.root.add(zone);
    let off = () => {};
    await new Promise<void>(res => {
      zone.once('pointerup', () => res());
      off = this.untilKill(() => { zone.destroy(); hand.destroy(); glow.destroy(); res(); });
    });
    off();
    if (this.stopped) return;
    sfx.good();
    zone.destroy(); hand.destroy(); glow.destroy(); this.clearPrompt();
    await this.tween({ targets: t, y: t.y - 30, duration: 140, yoyo: true, ease: 'Quad.out' });
  }

  private async drag(propId: string, target: string, prompt: string) {
    const p = this.props.get(propId), a = this.actors.get(target);
    if (!p || !a) return;
    await this.pan((p.x + a.c.x) / 2);
    this.showPrompt(prompt);
    const home = { x: p.x, y: p.y };
    const hand = this.hand(p.x, p.y - 70);
    const ring = this.scene.add.ellipse(a.c.x, a.c.y, SIZE + 30, SIZE + 30).setStrokeStyle(5, C.sun, 0.9);
    this.root.add(ring);
    this.scene.tweens.add({ targets: ring, scale: 1.08, duration: 500, yoyo: true, repeat: -1 });
    const s = this.scene;
    // a screen-wide catcher: a press near the prop picks it up (hit-testing a small container nested in the sliding
    // stage missed real presses, so the grab is measured by distance instead)
    const catcher = s.add.zone(W / 2, H / 2, W, H).setInteractive({ useHandCursor: true }).setDepth(55);
    let off = () => {};
    // the press in stage coordinates: ptr.x/y are screen pixels, which differ from the game's 1280×800 world when the
    // camera is zoomed for a sharp high-DPI picture (zoom 2 on phones and retina screens — the basket could not be grabbed)
    const at = (ptr: Phaser.Input.Pointer) => { const w = s.cameras.main.getWorldPoint(ptr.x, ptr.y); return { x: w.x - this.root.x, y: w.y }; };
    await new Promise<void>(res => {
      let held = false;
      const down = (ptr: Phaser.Input.Pointer) => {
        const q = at(ptr);
        if (Phaser.Math.Distance.Between(q.x, q.y, p.x, p.y) > 90) return;
        held = true; hand.setVisible(false); p.setScale(1.15); sfx.pop();
      };
      const move = (ptr: Phaser.Input.Pointer) => { if (held) { const q = at(ptr); p.setPosition(q.x, q.y); } };
      const up = (ptr: Phaser.Input.Pointer) => {
        if (!held) return;
        held = false; p.setScale(1);
        if (ptr?.x !== undefined) { const q = at(ptr); p.setPosition(q.x, q.y); }
        if (Phaser.Math.Distance.Between(p.x, p.y, a.c.x, a.c.y) < SIZE * 0.75) {
          s.input.off('pointermove', move); s.input.off('pointerup', up);
          res();
        } else { s.tweens.add({ targets: p, x: home.x, y: home.y, duration: 220, ease: 'Quad.out' }); hand.setVisible(true); }
      };
      catcher.on('pointerdown', down);
      s.input.on('pointermove', move); s.input.on('pointerup', up);
      s.events.once('shutdown', () => { s.input.off('pointermove', move); s.input.off('pointerup', up); });
      off = this.untilKill(() => {
        s.input.off('pointermove', move); s.input.off('pointerup', up);
        catcher.destroy(); hand.destroy(); ring.destroy(); res();
      });
    });
    off();
    catcher.destroy();
    if (this.stopped) { if (!this.dead) { this.props.delete(propId); p.destroy(); } return; } // fast: the prop was handed over
    sfx.good();
    hand.destroy(); ring.destroy(); this.clearPrompt();
    this.props.delete(propId);
    await this.tween({ targets: p, x: a.c.x, y: a.c.y, scale: 0, duration: 260, onComplete: () => p.destroy() } as never);
    await this.emote(a, '♥');
  }

  /** a big invisible tap area over the whole screen (for the timing games) */
  private screenTap(onTap: () => void) {
    const z = this.scene.add.zone(W / 2, H / 2, W, H).setInteractive().setDepth(55);
    z.on('pointerdown', onTap);
    z.once('destroy', this.untilKill(() => z.destroy()));
    return z;
  }

  /** look out: `mover` charges at `who`; tap while the closing ring is green and `who` hops over it.
     No tap in time: a soft bump (💫) and the charge starts again. */
  private async dodge(moverId: string, whoId: string, prompt: string) {
    const s = this.scene, m = this.actor(moverId), w = this.actor(whoId);
    const start = m.c.x, dir = Math.sign(w.c.x - start) || -1;
    await this.pan(w.c.x + dir * -300);
    this.showPrompt(prompt, '圈圈变绿的时候点一下！');
    for (let tries = 0; ; tries++) {
      if (this.stopped) return;
      const RUN = cfg().dodgeMs, GREEN = cfg().dodgeGreen; // the charge time (ms); the green window is the part after GREEN
      const ring = s.add.graphics(); this.root.add(ring);
      let t0 = s.time.now, done: 'ok' | 'miss' | null = null, lockUntil = 0;
      this.turn(m, dir < 0);
      setPose(m.face, 'walk', dir < 0);
      const charge = s.tweens.add({ targets: m.c, x: w.c.x - dir * 70, duration: RUN, ease: 'Quad.in' });
      const zone = this.screenTap(() => {
        if (done || s.time.now < lockUntil) return;
        const k = (s.time.now - t0) / RUN;
        if (k >= GREEN) done = 'ok';
        else { lockUntil = s.time.now + 400; this.subline('还没到，等圈圈变绿！'); sfx.tap(); }
      });
      await new Promise<void>(res => {
        const ev = s.time.addEvent({ delay: 16, loop: true, callback: () => {
          const k = Math.min(1, (s.time.now - t0) / RUN);
          const r = 190 - 130 * k, green = k >= GREEN;
          ring.clear().lineStyle(8, green ? C.leaf : 0xffffff, 0.95).strokeCircle(w.c.x, w.c.y, r)
            .lineStyle(4, C.leaf, 0.6).strokeCircle(w.c.x, w.c.y, 60);
          if (done || k >= 1 || this.stopped) { ev.remove(); if (!done) done = 'miss'; res(); }
        } });
      });
      zone.destroy(); ring.destroy();
      if (this.stopped) { charge.stop(); if (!this.dead) { m.c.x = start; setPose(m.face, 'idle', dir < 0); } return; }
      if (done === 'ok') {
        charge.stop();
        sfx.good();
        // a hop over, while the charger runs on past
        s.tweens.add({ targets: w.c, y: w.c.y - 150, duration: 300, yoyo: true, ease: 'Quad.out' });
        await this.tween({ targets: m.c, x: w.c.x + dir * 280, duration: 600, ease: 'Linear' });
        setPose(m.face, 'idle', dir < 0);
        this.clearPrompt();
        await this.emote(w, '!');
        return;
      }
      // missed: a soft bump, then back off and try again
      charge.stop();
      setPose(m.face, 'idle', dir < 0);
      act(s, w.face, 'hit', dir);
      sfx.bad();
      await this.emote(w, '💫');
      this.subline(tries ? '慢慢来，圈圈变绿再点！' : '差一点！圈圈变绿的时候点一下');
      await this.walk(m, start, true);
      this.turn(m, dir < 0);
      t0 = s.time.now;
    }
  }

  /** `who` hops up and down; tap at the top of a hop and they flap up high. Early or late taps just say so. */
  private async flap(whoId: string, prompt: string) {
    const s = this.scene, a = this.actor(whoId), y0 = a.c.y;
    await this.pan(a.c.x);
    this.showPrompt(prompt, '跳到最高的时候点一下！');
    const star = art(s, a.c.x, y0 - 150, '⭐', 40).setAlpha(0.35);
    this.root.add(star);
    const hop = s.tweens.add({ targets: a.c, y: y0 - 110, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.out' });
    await new Promise<void>(res => {
      const zone = this.screenTap(() => {
        const top = (y0 - a.c.y) / 110; // 0 on the ground … 1 at the top
        if (top >= 0.7) { zone.destroy(); res(); }
        else { this.subline(top > 0.4 ? '再高一点点！等跳到最高' : '等一等，跳到最高再点！'); sfx.tap(); }
      });
      s.events.once('shutdown', () => res());
      const off = this.untilKill(() => res());
      zone.once('destroy', off);
      // the star lights up near the top of every hop
      const ev = s.time.addEvent({ delay: 30, loop: true, callback: () => { if (!star.active) { ev.remove(); return; } star.setAlpha((y0 - a.c.y) / 110 >= 0.7 ? 1 : 0.35); } });
    });
    hop.stop(); star.destroy();
    if (this.stopped) { if (!this.dead) a.c.y = y0; return; }
    sfx.good();
    this.clearPrompt();
    // up, a little flutter, and back down
    await this.tween({ targets: a.c, y: y0 - 230, duration: 450, ease: 'Quad.out' });
    s.tweens.add({ targets: a.face, scaleY: 0.9, duration: 120, yoyo: true, repeat: 3 });
    await this.emote(a, '♪');
    await this.tween({ targets: a.c, y: y0, duration: 900, ease: 'Sine.inOut' });
  }
}

/** stop the voice and the stage when the child skips */
export const stopStage = (st?: Stage) => { stopVoice(); st?.kill(); };
