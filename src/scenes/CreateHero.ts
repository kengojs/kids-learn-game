/* Hero creation (GDD §5.0): pick one of the looks (a boy or a girl; big breathing preview, try each weapon on it),
   the colours of its hair, robe and cape (common.heroColors, recoloured through masks: ui/recolor.ts) and a name.
   Names follow the rules in core/progress/names.ts and are unique across players: the backend (api.checkNames /
   claimName) says whether one is free, and random names are only ever picked from free ones.
   With { edit: true } (from the hero page) the same screen changes the name and look for gold (cfg.renameGold /
   cfg.avatarChangeGold). The name appears in the story ({hero} in Ink). */
import Phaser from 'phaser';
import { RES } from '../ui/hdart';
import { C, Button, Card, text, cardShape, css } from '../ui/kit';
import { enter, title, go, toast, tryAct } from './common';
import { G, cfg } from '../core/data/content';
import { weaponType } from '../core/stats/stats';
import { S, heroAvatar, cleanColors, lookId, COLOR_PARTS } from '../core/progress/save';
import { cleanName, nameProblem, randomNames, newPlayerId, profileChangeCost, type NameRules } from '../core/progress/names';
import { NameTakenError } from '../core/api/api';
import { api, rng } from '../app';
import { charArt } from '../ui/actor';

/** the weapon pictures the preview can try on ('staff' = the plain picture) */
const WEAPONS: [string, string][] = [['staff', '🪄 法杖'], ['sword', '🗡️ 剑'], ['blade', '🔪 短刀'], ['hammer', '🔨 锤'], ['bow', '🏹 弓']];
const rules = (): NameRules => ({ min: cfg().nameMin, max: cfg().nameMax, banned: G().common.names.banned });

export class CreateHeroScene extends Phaser.Scene {
  constructor() { super('CreateHero'); }
  create(data: { edit?: boolean } = {}) {
    enter(this, { region: false });
    const s = S(), edit = !!data.edit && !!s.profile;
    title(this, 60, edit ? '修改勇者' : '创建你的勇者', edit
      ? `换名字 🪙${cfg().renameGold}　换形象 🪙${cfg().avatarChangeGold}　（你有 🪙${s.currencies.gold}）`
      : `语灵大陆在召唤你！选一个形象，再起个名字吧。前 ${cfg().trialDays} 天免费体验。`);
    if (edit) new Button(this, 90, 50, { label: '← 返回', kind: 'ghost', w: 130, h: 48, size: 18, onClick: () => go(this, 'Hero') });

    const avatars = G().common.avatars;
    let avatar = edit ? heroAvatar(s) : avatars[0].id, weapon: string = edit ? weaponType(s) : 'staff';
    const colors = edit ? cleanColors(s.profile!.colors) : [0, 0, 0];
    const offered = avatars.map(a => a.id);

    /* ---- left: the big preview ---- */
    this.add.container(330, 400, [cardShape(this, 440, 520, 30, C.surface, C.line, { strokeW: 3 })]);
    let big: Phaser.GameObjects.Container | null = null;
    const lookName = text(this, 330, 538, '', 26, { display: true });
    const showBig = () => {
      big?.destroy();
      const a = avatars.find(x => x.id === avatar)!;
      big = charArt(this, 330, 360, lookId(avatar, colors) + (weapon === 'staff' ? '' : '@' + weapon), a.emoji, 260);
      lookName.setText(a.name);
    };
    // the weapon being tried has a blue ring round its button
    const ring = this.add.graphics().setDepth(5);
    const mark = (i: number) => ring.clear().lineStyle(4, C.blue, 1).strokeRoundedRect(330 + (i - 2) * 82 - 42, 596 - 26, 84, 52, 24);
    WEAPONS.forEach(([id, label], i) => new Button(this, 330 + (i - 2) * 82, 596, {
      label, kind: 'ghost', w: 78, h: 44, size: 14,
      onClick: () => { weapon = id; mark(i); showBig(); },
    }));
    mark(Math.max(0, WEAPONS.findIndex(([id]) => id === weapon)));
    text(this, 330, 634, edit ? '试试不同的武器（只是看看，不会改变装备）' : '选一种武器，出发时送你一把新手武器', 14, { color: C.muted });

    /* ---- right: the looks ---- */
    const cards: Card[] = [], faces: Phaser.GameObjects.Container[] = [];
    avatars.forEach((a, i) => {
      const x = 860 + (i - (avatars.length - 1) / 2) * 150, y = 190;
      const c = new Card(this, x, y, 136, 150, {}, () => {
        avatar = a.id; cards.forEach(k => k.setState('idle')); c.setState('sel'); showBig(); refreshCost();
      });
      c.add(text(this, 0, 56, a.name, 16, { color: C.muted }));
      if (a.id === avatar) c.setState('sel');
      cards.push(c);
    });
    // the looks' small pictures, in the chosen colours
    const showFaces = () => avatars.forEach((a, i) => {
      faces[i]?.destroy();
      faces[i] = charArt(this, 0, -8, lookId(a.id, colors), a.emoji, 104);
      cards[i].add(faces[i]);
    });

    /* ---- right: the colours (a row of swatches per part; slot 0 = the picture's own colour) ---- */
    const PART_NAME: Record<string, string> = { hair: '头发', clothes: '衣服', cape: '披风' };
    COLOR_PARTS.forEach((part, row) => {
      const list = G().common.heroColors[part] ?? [], y = 310 + row * 50;
      text(this, 668, y, PART_NAME[part], 18, { color: C.ink });
      const rings = this.add.graphics().setDepth(5);
      const ringAt = (slot: number) => rings.clear().lineStyle(4, C.blue, 1).strokeCircle(730 + slot * 46, y, 21);
      list.forEach((sw, slot) => {
        const x = 730 + slot * 46;
        const dot = this.add.circle(x, y, 16, sw.color ? parseInt(sw.color.slice(1), 16) : 0xffffff).setStrokeStyle(2, C.line);
        if (!sw.color) text(this, x, y, '原', 14, { color: C.muted });
        dot.setInteractive({ useHandCursor: true }).on('pointerup', () => {
          colors[row] = slot; ringAt(slot); showBig(); showFaces(); refreshCost();
        });
      });
      ringAt(colors[row]);
    });
    showBig();
    showFaces();

    /* ---- right: the name ---- */
    const NY = 500;
    this.add.container(860, NY, [cardShape(this, 400, 76, 22, C.surface, C.line, { strokeW: 3 })]);
    const input = document.createElement('input');
    input.maxLength = rules().max + 4; // room for a stray space or symbol; cleanName drops them
    input.placeholder = `输入名字（${rules().min}–${rules().max} 个字）`;
    if (edit) input.value = s.profile!.heroName;
    Object.assign(input.style, { width: '360px', height: '56px', font: '700 28px Nunito, "Microsoft YaHei", sans-serif', border: 'none', outline: 'none', textAlign: 'center', background: 'transparent', color: css(C.ink) });
    // under the RES camera zoom (main.ts) Phaser shifts a DOM element by (zoom - 1) × half its size; move it back
    this.add.dom(860 + ((RES - 1) * 180) / RES, NY + ((RES - 1) * 28) / RES, input);
    this.add.container(860, NY + 58, [cardShape(this, 380, 30, 14, C.surface, C.surface, { strokeW: 0 })]).setAlpha(0.85); // keeps the hint readable over the trees
    const status = text(this, 860, NY + 58, '名字不能和别的勇者重复', 16, { color: C.muted });
    const say = (msg: string, kind: 'ok' | 'bad' | 'info') => status.setText(msg).setColor(kind === 'ok' ? '#2f8a3e' : kind === 'bad' ? '#c0392b' : '#6b7c80');

    // a check per change, after a short pause; an older answer that arrives late is ignored
    let seq = 0, timer = 0;
    const check = async (): Promise<boolean> => {
      const my = ++seq, name = cleanName(input.value);
      const bad = nameProblem(name, rules());
      if (bad) { say(bad, 'bad'); return false; }
      if (edit && name === s.profile!.heroName) { say('这是你现在的名字', 'info'); return true; }
      say('正在查看名字有没有人用…', 'info');
      try {
        const free = (await api.checkNames([name]))[name];
        if (my === seq) say(free ? `✓「${name}」可以用` : `「${name}」已经有勇者用了，换一个吧`, free ? 'ok' : 'bad');
        return free;
      } catch { if (my === seq) say('现在查不了名字，等一下再试', 'bad'); return false; }
    };
    // a plain timer (not the scene clock), so the check also runs while the game loop is throttled
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => { if (this.sys.isActive()) { void check(); refreshCost(); } }, 400);
    });
    this.events.once('shutdown', () => clearTimeout(timer));

    new Button(this, 860, NY + 104, { label: '🎲 随机起名', kind: 'ghost', w: 200, h: 48, size: 18, onClick: async () => {
      say('正在想名字…', 'info');
      const picks = randomNames(rng, G().common.names, rules(), 12);
      try {
        const free = await api.checkNames(picks), name = picks.find(n => free[n]);
        if (!name) { say('想到的名字都有人用了，再点一次', 'bad'); return; }
        input.value = name; seq++; say(`✓「${name}」可以用`, 'ok'); refreshCost();
      } catch { say('现在查不了名字，等一下再试', 'bad'); }
    } });

    /* ---- go ---- */
    let busy = false;
    const goBtn = new Button(this, 860, 720, { label: edit ? '确定' : '出发！', w: 280, h: 72, pulse: !edit, onClick: async () => {
      if (busy) return;
      const name = cleanName(input.value);
      const bad = nameProblem(name, rules());
      if (bad) { say(bad, 'bad'); toast(this, bad, 'bad'); return; }
      const cost = edit ? profileChangeCost(s, { name, avatar, colors }, cfg(), offered) : { gold: 0, rename: true, look: true };
      if (edit && !cost.rename && !cost.look) { go(this, 'Hero'); return; }
      if (cost.gold > s.currencies.gold) { toast(this, `金币不够（要 🪙${cost.gold}）`, 'bad'); return; }
      busy = true; goBtn.setEnabled(false);
      const playerId = s.profile?.playerId || newPlayerId();
      try {
        if (cost.rename) await api.claimName(playerId, name);
      } catch (e) {
        busy = false; goBtn.setEnabled(true);
        if (e instanceof NameTakenError) { say(`「${name}」已经有勇者用了，换一个吧`, 'bad'); toast(this, '这个名字刚被别人用了', 'bad'); }
        else toast(this, '现在连不上，等一下再试', 'bad');
        return;
      }
      const r = edit ? await tryAct<{ gold: number }>(this, 'profile.edit', { heroName: name, avatar, colors })
        : await tryAct(this, 'profile.create', { heroName: name, avatar, colors, playerId, weapon });
      if (!this.sys.isActive()) return;
      if (!r) { busy = false; goBtn.setEnabled(true); return; }
      if (edit) {
        toast(this, cost.gold ? `修改好了（花了 🪙${cost.gold}）` : '修改好了', 'ok');
        go(this, 'Hero');
        return;
      }
      go(this, 'Placement', { next: 'Story' }); // then pick a grade and find the start
    } });
    const refreshCost = () => {
      if (!edit) return;
      const c = profileChangeCost(s, { name: cleanName(input.value) || s.profile!.heroName, avatar, colors }, cfg(), offered);
      goBtn.setLabel(c.gold ? `确定（🪙${c.gold}）` : '确定');
    };
    refreshCost();
  }
}
