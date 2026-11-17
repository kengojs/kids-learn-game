/* Pet farm, pet detail (stats, moves, evolution, XP candy, hats), and the results after feeding (a review session). */
import Phaser from 'phaser';
import { C, W, Button, Bar, art, text, panel, chip, dots, roundRect, row, type Sized } from '../ui/kit';
import { confetti, burst, floatText } from '../ui/fx';
import { petView, petAct, stageTitle, typeChip } from '../ui/pet';
import { playLottie } from '../ui/lottie';
import { enter, backButton, go, title, coinPill } from './common';
import type { ReviewResults } from './Level';
import {
  U, word, petOf, petState, petName, nameAt, nextStage, canEvolve, evolve, ownedPets, dueWords, petWordsText, petMemory,
  xpNeed, statsAt, movesAt, addXp, petsOfWord, itemCount, feedItem, setHat, addCoins, recipeCheck,
} from '../core/rules';
import { memoryLevel, memoryLabel, maxMemoryLevel, dueAt, whenText, isDue, review, Rating } from '../core/memory';
import { progress, save } from '../core/save';
import { say, sfx } from '../core/audio';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function statusChip(scene: Phaser.Scene, x: number, y: number, id: string) {
  if (canEvolve(id)) return chip(scene, x, y, '可以进化！', 'ready');
  const hungry = petOf(id).words.some(isDue);
  if (hungry) return chip(scene, x, y, '饿了', 'hungry');
  const next = Math.min(...petOf(id).words.map(w => dueAt(w)?.getTime() ?? Infinity));
  return chip(scene, x, y, '下次喂：' + whenText(Number.isFinite(next) ? new Date(next) : null), 'wait');
}
function xpBar(scene: Phaser.Scene, x: number, y: number, id: string, width: number) {
  const st = petState(id)!;
  const c = scene.add.container(x, y);
  const max = st.level >= U.growth.maxLevel;
  c.add(new Bar(scene, 0, 0, width, 14, C.dust).set(max ? 1 : st.xp / xpNeed(st.level), false));
  c.add(text(scene, 0, 20, max ? `Lv ${st.level} 满级` : `Lv ${st.level} · 经验 ${st.xp}/${xpNeed(st.level)}`, 15, { color: C.dust, weight: 800 }));
  return c;
}

export class FarmScene extends Phaser.Scene {
  constructor() { super('Farm'); }
  create(d: { note?: string } = {}) {
    enter(this);
    backButton(this, '← 地图', () => go(this, 'Map'));
    coinPill(this, W - 400, 44);
    new Button(this, W - 150, 44, {
      label: '⏩ 演示：过一天', kind: 'ghost', w: 200, h: 48, size: 18,
      onClick: () => { progress.dayOffset++; save(); sfx.pop(); this.scene.restart({ note: `已快进到第 ${progress.dayOffset + 1} 天` }); },
    });
    if (d.note) chip(this, W / 2, 44, d.note, 'wait');
    const owned = ownedPets(), due = dueWords();
    title(this, 110, '宠物农场', !owned.length ? '先去地图闯关，学会的动物会住进农场。'
      : due.length ? `${due.length} 个单词该复习了。复习能喂宠物经验和金币。` : '大家都吃饱了。按时回来复习，宠物才能长大。自由练习也有一点经验。');
    const feed = new Button(this, 0, 222, { label: `喂食复习（${due.length}）`, w: 250, pulse: due.length > 0, onClick: () => go(this, 'Level', { mode: 'review', practice: false }) });
    feed.setEnabled(due.length > 0);
    const btns: Sized[] = [feed];
    if (owned.length) btns.push(new Button(this, 0, 222, { label: '自由练习', kind: 'alt', w: 180, onClick: () => go(this, 'Level', { mode: 'review', practice: true }) }));
    const canFuse = U.recipes.some(r => recipeCheck(r).ok);
    btns.push(new Button(this, 0, 222, { label: '合成屋', emoji: '⚗️', kind: canFuse ? 'go' : 'alt', pulse: canFuse, w: 180, onClick: () => go(this, 'Fusion') }));
    btns.push(new Button(this, 0, 222, { label: '商城', emoji: '🛒', kind: 'alt', w: 160, onClick: () => go(this, 'Shop', { back: 'Farm' }) }));
    row(btns, 16, W / 2);

    const n = U.pets.length, cw = Math.min(214, (1180 - (n - 1) * 12) / n), gap = 12, total = n * cw + (n - 1) * gap;
    U.pets.forEach((p, i) => {
      const x = W / 2 - total / 2 + cw / 2 + i * (cw + gap), y = 490;
      const id = p.word, own = !!petState(id);
      const card = panel(this, x, y, cw, 340);
      if (!own) {
        card.setAlpha(0.85);
        card.add([petView(this, 0, -90, id, 100, { locked: true }), text(this, 0, 6, '???', 26, { display: true, color: C.muted }),
          text(this, 0, 44, p.unlockLevel !== null ? `学完第 ${p.unlockLevel + 1} 关领养` : '在合成屋\n合成获得', 16, { color: C.muted, wrap: cw - 16 })]);
        if (p.unlockLevel === null) card.setInteractive({ useHandCursor: true }).on('pointerup', () => go(this, 'Fusion'));
        return;
      }
      card.add([
        petView(this, 0, -100, id, 110),
        text(this, 0, -12, petName(id), 23, { display: true, wrap: cw - 12 }),
        typeChip(this, 0, 22, p.type, 14),
        xpBar(this, 0, 58, id, cw - 36),
        text(this, 0, 104, `${p.words.join(' + ')} · ${stageTitle(id)}`, 14, { color: C.muted }),
        dots(this, 0, 128, petMemory(id), maxMemoryLevel()),
        statusChip(this, 0, 152, id),
      ]);
      card.setInteractive({ useHandCursor: true }).on('pointerup', () => { sfx.tap(); go(this, 'Pet', { w: id }); });
    });
  }
}

export class PetScene extends Phaser.Scene {
  constructor() { super('Pet'); }
  create(d: { w: string; note?: string }) {
    const id = d.w, p = petOf(id), st = petState(id)!, nx = nextStage(id);
    enter(this);
    backButton(this, '← 农场', () => go(this, 'Farm'));
    coinPill(this, W - 150, 44);
    panel(this, W / 2, 400, 1180, 620);
    // left: the pet, its words, stats and moves
    const pv = petView(this, 330, 210, id, 200);
    petAct(pv, 'happy');
    pv.setInteractive({ useHandCursor: true }).on('pointerup', () => { petAct(pv, 'happy'); say(...p.words.map(w => word(w).intro)); });
    text(this, 330, 345, petName(id), 40, { display: true });
    const wt = text(this, 300, 388, petWordsText(id), 20, { color: C.muted });
    new Button(this, 300 + wt.width / 2 + 36, 388, { kind: 'round', emoji: '🔊', w: 48, size: 24, onClick: () => say(...p.words.map(w => word(w).intro)) });
    const s = statsAt(id, st.level, st.stage);
    const statRow: Sized[] = [typeChip(this, 0, 0, p.type, 16) as unknown as Sized, chip(this, 0, 0, `体力 ${s.hp}`, 'full'), chip(this, 0, 0, `攻击 ${s.atk}`, 'hungry'), chip(this, 0, 0, `防御 ${s.def}`, 'wait')];
    row(statRow, 10, 330);
    statRow.forEach(o => ((o as unknown as Phaser.GameObjects.Container).y = 430));
    xpBar(this, 330, 468, id, 360);
    movesAt(id, st.level).forEach((m, i) => {
      const mv = U.moves[m], t = U.types[mv.type];
      const c = this.add.container(190 + (i % 2) * 280, 545 + Math.floor(i / 2) * 64);
      c.add([roundRect(this, 266, 56, 16, C.surface, t.color, 3),
        mv.icon ? this.add.image(-104, 0, 'icon:' + mv.icon).setDisplaySize(32, 32).setTint(t.color) : art(this, -104, 0, mv.emoji, 30)]);
      c.add(this.add.text(-80, -10, mv.zh, { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '20px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
      c.add(this.add.text(-80, 14, mv.effect ? mv.desc : `威力 ${mv.power}`, { fontFamily: 'Nunito, "Microsoft YaHei"', fontSize: '14px', fontStyle: '700', color: hex(C.muted), resolution: 2 }).setOrigin(0, 0.5));
    });
    const nextMove = p.learnset.find(l => l.level > st.level);
    if (nextMove) text(this, 330, 678, `Lv ${nextMove.level} 学会：${U.moves[nextMove.move].zh}`, 16, { color: C.muted });

    // right: evolution, candy, hats
    const sx = 900;
    const stageChips: Sized[] = U.stages.map((sg, i) => chip(this, 0, 0, `${sg.title} ${'★'.repeat(i + 1)}`, i === st.stage ? 'gold' : 'wait'));
    row(stageChips, 12, sx);
    stageChips.forEach(c => ((c as unknown as Phaser.GameObjects.Container).y = 130));
    const weakest = p.words.slice().sort((a, b) => memoryLevel(a) - memoryLevel(b))[0];
    text(this, sx, 172, `记忆等级 ${petMemory(id)}：${memoryLabel(weakest)}`, 20, { weight: 800 });
    dots(this, sx, 202, petMemory(id), maxMemoryLevel());
    if (d.note) chip(this, sx, 236, d.note, 'full');
    if (!nx) text(this, sx, 330, '已经是最终形态啦！\n继续按时复习，让它一直记得你。', 24, { color: C.muted });
    else {
      const req = (y: number, ok: boolean, title: string, sub: string, emoji: string) => {
        const c = this.add.container(sx, y);
        c.add([roundRect(this, 460, 76, 18, ok ? C.leafSoft : C.bg, ok ? C.leaf : C.line, 3), art(this, -190, 0, ok ? '✨' : emoji, 36)]);
        c.add(this.add.text(-160, -13, title, { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '22px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
        c.add(this.add.text(-160, 16, sub, { fontFamily: 'Nunito, "Microsoft YaHei"', fontSize: '15px', fontStyle: '700', color: hex(C.muted), resolution: 2 }).setOrigin(0, 0.5));
        if (ok) c.add(text(this, 200, 0, '✓', 32, { color: C.leaf }));
      };
      const lvOk = st.level >= nx.level, memOk = petMemory(id) >= nx.memory;
      const soonest = Math.min(...p.words.map(w => dueAt(w)?.getTime() ?? Infinity));
      req(285, lvOk, `等级 ${st.level} / ${nx.level}`, '对战、复习、经验糖都能长经验', '⚔️');
      req(370, memOk, `记忆等级 ${petMemory(id)} / ${nx.memory}`, memOk ? '记得很牢' : `下次复习：${whenText(Number.isFinite(soonest) ? new Date(soonest) : null)}。按时复习答对会升级`, '🔒');
      const btn: Button = new Button(this, sx, 460, {
        label: `进化 → ${nameAt(id, st.stage + 1)}`, w: 440, h: 70, pulse: true, onClick: () => {
          if (!evolve(id)) return;
          btn.setEnabled(false);
          sfx.whoosh();
          playLottie(this, 'evolve', 330, 210, 420);
          this.tweens.add({ targets: pv, scale: 0.7, angle: -20, duration: 380, yoyo: true, onComplete: () => { pv.setScale(1.3); this.tweens.add({ targets: pv, scale: 1, duration: 400, ease: 'Back.out' }); } });
          this.time.delayedCall(900, () => { sfx.win(); confetti(this); burst(this, 330, 210, 24); say('Wow! ' + petName(id) + '!'); });
          this.time.delayedCall(2200, () => this.scene.restart({ w: id }));
        },
      });
      btn.setEnabled(canEvolve(id));
    }
    // XP candy
    const candy = Object.keys(U.items).find(k => U.items[k].kind === 'xp');
    if (candy) {
      const it = U.items[candy];
      const b = new Button(this, sx - 120, 552, {
        label: `${it.zh} ×${itemCount(candy)}`, emoji: it.emoji, kind: 'alt', w: 220, h: 60, size: 20,
        onClick: () => {
          const r = feedItem(id, candy);
          if (!r) return;
          sfx.pop(); floatText(this, 330, 150, `+${it.value} 经验`, C.dust); petAct(pv, 'happy');
          const note = r.to > r.from ? `升级！Lv ${r.from} → ${r.to}` + (r.learned.length ? `，学会 ${r.learned.map(m => U.moves[m].zh).join('、')}` : '') : '';
          if (note) say('Level up!');
          this.time.delayedCall(500, () => this.scene.restart({ w: id, note }));
        },
      });
      b.setEnabled(itemCount(candy) > 0);
      new Button(this, sx + 130, 552, { label: '去商城', emoji: '🛒', kind: 'ghost', w: 170, h: 52, size: 20, onClick: () => go(this, 'Shop', { back: 'Pet', w: id }) });
    }
    // hats
    const hats = Object.keys(U.items).filter(k => U.items[k].kind === 'hat' && itemCount(k) > 0);
    text(this, sx, 615, hats.length ? '装扮（点一下戴上 / 摘下）' : '在商城买帽子，给宠物戴上', 17, { color: C.muted });
    if (hats.length) {
      const hb: Sized[] = hats.map(h => new Button(this, 0, 665, {
        emoji: U.items[h].emoji, kind: st.hat === h ? 'go' : 'alt', w: 64, h: 56, size: 32,
        onClick: () => { setHat(id, st.hat === h ? null : h); this.scene.restart({ w: id }); },
      }) as unknown as Sized);
      row(hb, 10, sx);
    }
  }
}

export class ReviewResultScene extends Phaser.Scene {
  constructor() { super('ReviewResult'); }
  create(d: ReviewResults) {
    enter(this);
    backButton(this, '← 农场', () => go(this, 'Farm'));
    panel(this, W / 2, 390, 940, 580);
    art(this, W / 2, 165, '🦊✨', 90);
    text(this, W / 2, 245, 'Yummy!', 52, { display: true });
    const g = U.growth;
    let coinsGot = 0;
    const ups: string[] = [];
    Object.entries(d.results).forEach(([w, r], i) => {
      const xp = r.right * (d.practice ? g.xpPerPractice : g.xpPerReview);
      let note = '自由练习';
      if (!d.practice) {
        const grade = review(w, r.right, r.wrong);
        note = grade === Rating.Good ? `记忆变牢了！下次：${whenText(dueAt(w))}`
          : grade === Rating.Hard ? `差一点，${whenText(dueAt(w))}再练` : `有点忘了，${whenText(dueAt(w))}再练一次`;
        coinsGot += r.right * g.coinsPerReview;
      }
      const pets = petsOfWord(w);
      pets.forEach(id => { const x = addXp(id, xp); if (x.to > x.from) ups.push(`${petName(id)} 升到 Lv ${x.to}`); });
      const y = 325 + i * 86, c = this.add.container(W / 2, y);
      c.add([roundRect(this, 740, 76, 20, C.bg, C.line, 2), art(this, -320, 0, word(w).art, 54)]);
      c.add(this.add.text(-275, -14, `${w} ${word(w).zh}`, { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '24px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
      c.add(this.add.text(-275, 17, note, { fontFamily: 'Nunito, "Microsoft YaHei"', fontSize: '16px', fontStyle: '700', color: hex(C.muted), resolution: 2 }).setOrigin(0, 0.5));
      c.add(text(this, 270, 0, `+${xp} 经验`, 24, { display: true, color: C.dust }));
      c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, x: { from: W / 2 + 40, to: W / 2 }, duration: 300, delay: 300 + i * 200 });
    });
    if (coinsGot) addCoins(coinsGot);
    const sum: Sized[] = [];
    if (coinsGot) sum.push(chip(this, 0, 0, `🪙 +${coinsGot} 金币`, 'gold'));
    ups.forEach(u => sum.push(chip(this, 0, 0, u, 'full')));
    if (sum.length) { row(sum, 12, W / 2); sum.forEach(o => ((o as unknown as Phaser.GameObjects.Container).y = 640)); }
    new Button(this, W / 2, 728, { label: '回农场', w: 220, pulse: true, onClick: () => go(this, 'Farm') });
    sfx.win(); confetti(this);
    this.time.delayedCall(400, () => say('Yummy!', ...(ups.length ? ['Level up!'] : [])));
  }
}
