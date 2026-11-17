/* Battles. TeamScene: pick up to 3 pets. BattleScene: turn-based fight against a wild pet or a gym trainer's team.
   Each turn the child picks a move (or uses a berry, or switches pet); the move lands only if they answer the
   English question that follows. Then the opponent attacks. Beat every opponent pet to win; BattleEndScene pays out. */
import Phaser from 'phaser';
import { C, W, Button, Card, Bar, art, text, panel, chip, roundRect, row, type Sized } from '../ui/kit';
import { burst, confetti, floatText, flash, wobble } from '../ui/fx';
import { petView, petAct, typeChip } from '../ui/pet';
import { Grumbo } from '../ui/grumbo';
import { enter, backButton, go, title } from './common';
import { U, word, petName, nameAt, ownedPets, petState, shuffle, useItem, itemCount, statsAt, trainerWins, zoneCleared } from '../core/rules';
import { fighter, ownFighter, hit, effectText, enemyMove, wildFor, pickWord, payWin, type Fighter, type Opponent, type Rewards } from '../core/battle';
import { progress, save } from '../core/save';
import { say, sfx } from '../core/audio';

const TEAM = 3;
const trainerOf = (o: Opponent) => (o.kind === 'trainer' ? U.trainers[o.id] : null);
const foeStage = (level: number) => (level >= 12 ? 1 : 0);
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** a trainer's face: Grumbo is drawn, everyone else is an emoji */
function trainerFace(scene: Phaser.Scene, x: number, y: number, emoji: string, size: number) {
  return emoji === 'grumbo' ? new Grumbo(scene, x, y, size / 170, 'grumpy') : art(scene, x, y, emoji, size);
}

export class TeamScene extends Phaser.Scene {
  constructor() { super('Team'); }
  create(d: { opp: Opponent }) {
    const opp = d.opp, t = trainerOf(opp), zone = U.zones[opp.zone];
    enter(this);
    backButton(this, '← 地图', () => go(this, 'Map'));
    if (t) {
      title(this, 110, `道馆挑战：${t.zh}`, trainerWins(opp.kind === 'trainer' ? opp.id : '') ? '已经赢过了，再赢一次也有奖励。' : `打赢 ${t.zh}，${zone.zh}就完成啦！`);
      const foes: Sized[] = [trainerFace(this, 0, 0, t.emoji, 90) as unknown as Sized,
        ...t.team.map(m => { const c = petView(this, 0, 0, m.pet, 80, { stage: foeStage(m.level) }); c.add(text(this, 0, 52, 'Lv ' + m.level, 16, { weight: 800, color: C.muted })); return c as unknown as Sized; })];
      row(foes, 18, W / 2);
      foes.forEach(o => ((o as unknown as Phaser.GameObjects.Container).y = 240));
    } else {
      title(this, 110, `${zone.emoji} ${zone.zh}的草丛`, `草丛里有动静……野生宠物 ${zone.wildLevel[0]}–${zone.wildLevel[1]} 级`);
      art(this, W / 2, 240, '🌿🌿🌿', 70);
    }
    text(this, W / 2, 312, `选最多 ${TEAM} 只宠物出战。答对英语题才能出招；属性克制伤害更高。`, 20, { color: C.muted });

    const owned = ownedPets().map(p => p.word);
    const picked = new Set(progress.team.filter(id => owned.includes(id)));
    if (!picked.size) owned.slice().sort((a, b) => petState(b)!.level - petState(a)!.level).slice(0, TEAM).forEach(id => picked.add(id));
    const startBtn: Button = new Button(this, W / 2, 712, {
      label: t ? '开始挑战！' : '出发！', w: 260, pulse: true,
      onClick: () => { progress.team = [...picked]; save(); go(this, 'Battle', { opp, team: [...picked] }); },
    });
    const cw = 158, gap = 14, total = owned.length * cw + (owned.length - 1) * gap;
    owned.forEach((id, i) => {
      const x = W / 2 - total / 2 + cw / 2 + i * (cw + gap), y = 490, st = petState(id)!;
      const c = this.add.container(x, y);
      const bg = this.add.graphics();
      const draw = () => {
        const on = picked.has(id);
        bg.clear().fillStyle(on ? C.sunShade : C.line, 1).fillRoundedRect(-cw / 2, -130 + 6, cw, 260, 22)
          .fillStyle(on ? C.goldSoft : C.surface, 1).fillRoundedRect(-cw / 2, -130, cw, 260, 22)
          .lineStyle(3, on ? C.sunShade : C.line, 1).strokeRoundedRect(-cw / 2, -130, cw, 260, 22);
        tick.setText(on ? '✓' : '');
      };
      const tick = text(this, -cw / 2 + 22, -108, '', 26, { color: C.sunShade });
      c.add([bg, tick, petView(this, 0, -58, id, 96), text(this, 0, 14, petName(id), 21, { display: true, wrap: cw - 10 }),
        text(this, 0, 44, `Lv ${st.level} · 体力 ${statsAt(id, st.level, st.stage).hp}`, 16, { color: C.muted, weight: 800 }), typeChip(this, 0, 78, petOfType(id), 15)]);
      draw();
      c.setSize(cw, 260).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (picked.has(id)) picked.delete(id); else if (picked.size < TEAM) picked.add(id); else { sfx.bad(); return; }
        sfx.tap(); draw(); startBtn.setEnabled(picked.size > 0);
      });
    });
    startBtn.setEnabled(picked.size > 0);
  }
}
const petOfType = (id: string) => U.pets.find(p => p.word === id)!.type;

export class BattleScene extends Phaser.Scene {
  private opp!: Opponent;
  private team: Fighter[] = [];
  private foes: Fighter[] = [];
  private beaten: Fighter[] = [];
  private me = 0; private foe = 0;
  private streak = 0; private last: string | null = null; private turn = 0; private token = 0;
  private meView?: Phaser.GameObjects.Container; private foeView?: Phaser.GameObjects.Container;
  private meInfo!: Phaser.GameObjects.Container; private foeInfo!: Phaser.GameObjects.Container;
  private actions!: Phaser.GameObjects.Container;
  private msg!: Phaser.GameObjects.Text;

  constructor() { super('Battle'); }

  create(d: { opp: Opponent; team: string[] }) {
    const t = trainerOf(d.opp);
    Object.assign(this, { opp: d.opp, me: 0, foe: 0, streak: 0, last: null, turn: 0, beaten: [] });
    this.team = d.team.map(ownFighter);
    this.foes = t ? t.team.map(m => fighter(m.pet, m.level, foeStage(m.level))) : [wildFor(d.opp.zone)];
    enter(this);
    backButton(this, d.opp.kind === 'wild' ? '← 逃跑' : '← 认输', () => go(this, 'Map'));
    panel(this, W / 2, 300, 1160, 440);
    panel(this, W / 2, 660, 1160, 230);
    if (t) trainerFace(this, 1150, 140, t.emoji, 80);
    this.meInfo = this.add.container(900, 445);
    this.foeInfo = this.add.container(330, 150);
    this.msg = this.add.text(90, 582, '', { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '26px', fontStyle: '800', color: hex(C.ink), resolution: 2, wordWrap: { width: 1100 } }).setOrigin(0, 0.5);
    this.actions = this.add.container(0, 0);
    this.showFoe();
    this.showMe();
    const first = this.foes[0];
    if (t) { this.say2(`${t.zh}：“${t.lines.intro}” 派出了 ${nameAt(first.id, first.stage)}！`); say(t.lines.intro, `Go, ${petName(this.team[0].id)}!`); }
    else { this.say2(`野生的 ${nameAt(first.id, first.stage)}（Lv ${first.level}）跳出来了！`); say(word(first.words[0]).sound, `Go, ${petName(this.team[0].id)}!`); }
    this.later(1800, () => this.choose());
  }

  private later(ms: number, fn: () => void) { const t = this.token; this.time.delayedCall(ms, () => { if (t === this.token && this.scene.isActive()) fn(); }); }
  private say2(s: string, color = C.ink) { this.msg.setText(s).setColor(hex(color)); }
  private get mine() { return this.team[this.me]; }
  private get enemy() { return this.foes[this.foe]; }

  /* ---- drawing ---- */
  private info(box: Phaser.GameObjects.Container, f: Fighter, name: string, mine: boolean) {
    box.removeAll(true);
    box.add(roundRect(this, 420, 96, 22, C.bg, C.line, 3));
    box.add(this.add.text(-190, -24, name, { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '26px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
    box.add(text(this, 150, -24, 'Lv ' + f.level, 22, { display: true, color: C.muted }));
    box.add(typeChip(this, 70, -24, f.type, 14));
    const color = f.hp / f.max > 0.5 ? C.leaf : f.hp / f.max > 0.2 ? C.sun : C.coral;
    box.add(new Bar(this, -40, 18, 280, 20, color).set(f.hp / f.max, false));
    box.add(text(this, 150, 18, `${f.hp}/${f.max}`, 18, { weight: 800, color: C.muted }));
    if (mine) { // team pips
      this.team.forEach((m, i) => box.add(this.add.graphics().fillStyle(m.hp > 0 ? C.leaf : C.line, 1).fillCircle(-180 + i * 22, 62, 8)));
      if (f.shield) box.add(this.add.image(190, 62, 'icon:umbrella').setDisplaySize(28, 28).setTint(C.blue));
    } else {
      this.foes.forEach((m, i) => box.add(this.add.graphics().fillStyle(m.hp > 0 ? C.coral : C.line, 1).fillCircle(-180 + i * 22, 62, 8)));
    }
  }
  private hpTo(box: Phaser.GameObjects.Container, f: Fighter, name: string, mine: boolean) { this.info(box, f, name, mine); }
  private showMe() {
    this.meView?.destroy();
    this.meView = petView(this, 300, 395, this.mine.id, 170);
    this.meView.setScale(0.2).setAlpha(0);
    this.tweens.add({ targets: this.meView, scale: 1, alpha: 1, duration: 350, ease: 'Back.out' });
    this.info(this.meInfo, this.mine, petName(this.mine.id), true);
  }
  private showFoe() {
    const f = this.enemy;
    this.foeView?.destroy();
    this.foeView = petView(this, 950, 240, f.id, 170, { stage: f.stage });
    this.foeView.setScale(0.2).setAlpha(0);
    this.tweens.add({ targets: this.foeView, scale: 1, alpha: 1, duration: 350, ease: 'Back.out' });
    this.info(this.foeInfo, f, nameAt(f.id, f.stage), false);
  }

  /* ---- choosing what to do ---- */
  private choose() {
    this.token++;
    this.actions.removeAll(true);
    this.say2(`${petName(this.mine.id)} 要做什么？`);
    this.mine.moves.forEach((id, i) => this.actions.add(this.moveButton(220 + (i % 2) * 270, 652 + Math.floor(i / 2) * 82, id)));
    const heals = Object.keys(U.items).filter(id => U.items[id].kind === 'heal' && itemCount(id) > 0);
    const bag = new Button(this, 830, 652, { label: '背包', emoji: '🎒', kind: 'alt', w: 210, h: 66, size: 24, onClick: () => this.bagMenu(heals) });
    bag.setEnabled(heals.length > 0);
    const others = this.team.filter((f, i) => i !== this.me && f.hp > 0);
    const sw = new Button(this, 830, 734, { label: '换宠物', emoji: '🔁', kind: 'alt', w: 210, h: 66, size: 24, onClick: () => this.switchMenu(false) });
    sw.setEnabled(others.length > 0);
    this.actions.add([bag, sw]);
    if (this.opp.kind === 'wild') this.actions.add(new Button(this, 1060, 652, { label: '逃跑', emoji: '🏃', kind: 'ghost', w: 190, h: 60, size: 22, onClick: () => go(this, 'Map') }));
  }

  private moveButton(x: number, y: number, id: string) {
    const m = U.moves[id], t = U.types[m.type];
    const c = this.add.container(x, y);
    const w = 256, h = 70;
    const face = this.add.container(0, 0);
    face.add([this.add.graphics().fillStyle(t.color, 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 18), roundRect(this, w, h, 18, C.surface, t.color, 4)]);
    face.add(m.icon ? this.add.image(-w / 2 + 34, 0, 'icon:' + m.icon).setDisplaySize(38, 38).setTint(t.color) : art(this, -w / 2 + 34, 0, m.emoji, 36));
    face.add(this.add.text(-w / 2 + 62, -12, m.zh, { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '24px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
    const sub = m.effect ? m.desc : `威力 ${m.power} · ${t.zh}`;
    face.add(this.add.text(-w / 2 + 62, 16, sub, { fontFamily: 'Nunito, "Microsoft YaHei"', fontSize: '15px', fontStyle: '700', color: hex(C.muted), resolution: 2 }).setOrigin(0, 0.5));
    c.add(face);
    c.setSize(w, h + 5).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => { face.y = 3; }).on('pointerout', () => { face.y = 0; });
    c.on('pointerup', () => { face.y = 0; sfx.tap(); this.quiz(id); });
    return c;
  }

  private bagMenu(heals: string[]) {
    this.actions.removeAll(true);
    this.say2('用哪个道具？用道具也算一回合。');
    const btns = heals.map(id => new Button(this, 0, 700, {
      label: `${U.items[id].zh} ×${itemCount(id)}`, emoji: U.items[id].emoji, kind: 'alt', w: 250, h: 70, size: 22,
      onClick: () => this.useHeal(id),
    }));
    btns.push(new Button(this, 0, 700, { label: '返回', kind: 'ghost', w: 140, h: 56, onClick: () => this.choose() }));
    row(btns as unknown as Sized[], 20, W / 2);
    this.actions.add(btns);
  }
  private useHeal(id: string) {
    if (!useItem(id)) return;
    this.token++;
    this.actions.removeAll(true);
    const f = this.mine, before = f.hp;
    f.hp = Math.min(f.max, f.hp + Math.round(f.max * U.items[id].value));
    sfx.pop(); burst(this, 300, 395, 12); floatText(this, 300, 300, '+' + (f.hp - before), C.leaf);
    this.say2(`${petName(f.id)} 吃了${U.items[id].zh}，回复了 ${f.hp - before} 点体力！`, C.leaf);
    petAct(this.meView!, 'happy');
    this.hpTo(this.meInfo, f, petName(f.id), true);
    this.later(1500, () => this.enemyTurn());
  }

  /** forced = the active pet fainted, so switching costs no turn */
  private switchMenu(forced: boolean) {
    this.actions.removeAll(true);
    this.say2(forced ? `${petName(this.mine.id)} 累倒了。换谁上场？` : '换谁上场？换宠物也算一回合。');
    const btns: Sized[] = [];
    this.team.forEach((f, i) => {
      if (i === this.me || f.hp <= 0) return;
      btns.push(new Button(this, 0, 700, {
        label: `${petName(f.id)}  ${f.hp}/${f.max}`, kind: 'alt', w: 280, h: 70, size: 22,
        onClick: () => {
          this.token++;
          this.me = i; this.streak = 0;
          this.showMe(); sfx.whoosh(); say(`Go, ${petName(f.id)}!`);
          this.say2(`去吧，${petName(f.id)}！`);
          this.actions.removeAll(true);
          this.later(1200, () => (forced ? this.choose() : this.enemyTurn()));
        },
      }) as unknown as Sized);
    });
    if (!forced) btns.push(new Button(this, 0, 700, { label: '返回', kind: 'ghost', w: 140, h: 56, onClick: () => this.choose() }) as unknown as Sized);
    row(btns, 20, W / 2);
    this.actions.add(btns as unknown as Phaser.GameObjects.GameObject[]);
  }

  /* ---- the English question that decides whether the move lands ---- */
  private quiz(moveId: string) {
    this.token++;
    this.actions.removeAll(true);
    const w = pickWord(this.last); this.last = w; this.turn++;
    const kinds = ['listen', 'sound', 'read'] as const;
    const kind = kinds[this.turn % kinds.length];
    const n = this.opp.kind === 'trainer' ? 4 : 3;
    const pool = Object.keys(U.words).filter(x => x !== w);
    const options = shuffle([w, ...shuffle(pool).slice(0, n - 1)]);
    const prompt = kind === 'listen' ? w : kind === 'sound' ? word(w).sound : null;
    const m = U.moves[moveId];
    this.say2(`${m.zh}！${{ listen: '听一听，是谁？', sound: '听叫声，是谁？', read: '读一读，是谁？' }[kind]}答对才能打中！`, C.blue);
    if (prompt) this.actions.add(new Button(this, 190, 700, { kind: 'round', emoji: '🔊', w: 84, size: 40, onClick: () => say(prompt) }));
    else { const t = text(this, 0, 0, w, 44, { display: true }); this.actions.add(this.add.container(190, 700, [roundRect(this, t.width + 50, 70, 20, C.bg, C.line, 3), t])); }
    let answered = false;
    const cw = 150, gap = 20, total = n * cw + (n - 1) * gap, cx = 700;
    const cards: Card[] = options.map((o, i) => new Card(this, cx - total / 2 + cw / 2 + i * (cw + gap), 700, cw, 116, { emoji: word(o).art, size: 80 }, card => {
      if (answered) return;
      answered = true;
      if (o === w) { card.setState('ok'); this.land(moveId, w); }
      else { card.setState('bad'); card.shake(); cards[options.indexOf(w)].setState('ok'); this.miss(w); }
    }));
    this.actions.add(cards);
    if (prompt) say(prompt);
  }

  private land(moveId: string, w: string) {
    this.token++;
    const me = this.mine, foe = this.enemy, m = U.moves[moveId];
    this.streak += 1 + (m.effect === 'combo' ? m.value : 0);
    sfx.good();
    say(w);
    const ownWord = me.words.includes(w);
    const h = hit(me, foe, moveId, { streak: this.streak, ownWord });
    let note = '';
    if (m.effect === 'boost') { me.boost = m.value; note = `下一击 ×${m.value}！`; }
    if (m.effect === 'shield') { me.shield = true; note = '撑起了小雨伞！'; }
    if (m.effect === 'heal') { const before = me.hp; me.hp = Math.min(me.max, me.hp + Math.round(me.max * m.value)); note = `回复了 ${me.hp - before} 点体力！`; }
    // dash at the foe and back
    petAct(this.meView!, 'attack');
    sfx.whoosh();
    this.tweens.add({ targets: this.meView, x: 760, y: 280, duration: 240, ease: 'Quad.in', yoyo: true, hold: 100 });
    this.later(260, () => {
      foe.hp = Math.max(0, foe.hp - h.damage);
      burst(this, 950, 240, 16); wobble(this, this.foeView!); petAct(this.foeView!, 'hit');
      floatText(this, 950, 150, '-' + h.damage, h.eff > 1 ? C.coral : C.sunShade);
      if (h.eff > 1) { flash(this); say('Super effective!'); }
      const bits = [`${petName(me.id)} 用了${m.zh}！`, effectText(h.eff), h.own ? '本命单词加成！' : '', h.combo ? `连对 ${this.streak}！` : '', note].filter(Boolean);
      this.say2(bits.join(' '), C.leaf);
      this.info(this.foeInfo, foe, nameAt(foe.id, foe.stage), false);
      this.info(this.meInfo, me, petName(me.id), true);
      this.later(1500, () => (foe.hp <= 0 ? this.foeFainted() : this.enemyTurn()));
    });
  }

  private miss(w: string) {
    this.token++;
    this.streak = 0;
    sfx.bad();
    this.say2(`没打中！正确答案是 ${w}（${word(w).zh}）。`, C.coral);
    say(w);
    this.later(2000, () => this.enemyTurn());
  }

  private enemyTurn() {
    this.token++;
    this.actions.removeAll(true);
    const foe = this.enemy, me = this.mine, moveId = enemyMove(foe), m = U.moves[moveId];
    sfx.whoosh();
    petAct(this.foeView!, 'attack');
    this.tweens.add({ targets: this.foeView, x: 480, y: 360, duration: 240, ease: 'Quad.in', yoyo: true, hold: 100 });
    this.later(260, () => {
      if (me.shield) {
        me.shield = false;
        this.say2(`${nameAt(foe.id, foe.stage)} 用了${m.zh}，被小雨伞挡住了！`, C.blue);
        this.info(this.meInfo, me, petName(me.id), true);
        return this.later(1400, () => this.choose());
      }
      const h = hit(foe, me, moveId, { enemy: true });
      me.hp = Math.max(0, me.hp - h.damage);
      sfx.bad(); burst(this, 300, 395, 10); wobble(this, this.meView!); petAct(this.meView!, 'hit');
      floatText(this, 300, 300, '-' + h.damage, C.coral);
      this.say2(`${nameAt(foe.id, foe.stage)} 用了${m.zh}！${effectText(h.eff)}`, C.coral);
      this.info(this.meInfo, me, petName(me.id), true);
      this.later(1400, () => (me.hp <= 0 ? this.meFainted() : this.choose()));
    });
  }

  private foeFainted() {
    const foe = this.enemy;
    this.beaten.push(foe);
    sfx.star(2);
    this.tweens.add({ targets: this.foeView, alpha: 0, y: '+=40', duration: 400 });
    this.say2(`${nameAt(foe.id, foe.stage)} 累倒了！`, C.leaf);
    if (this.foe + 1 < this.foes.length) {
      this.foe++;
      const t = trainerOf(this.opp)!;
      return this.later(1400, () => { this.showFoe(); this.say2(`${t.zh} 派出了 ${nameAt(this.enemy.id, this.enemy.stage)}！`); this.later(1300, () => this.choose()); });
    }
    this.later(1300, () => this.win());
  }
  private meFainted() {
    this.tweens.add({ targets: this.meView, alpha: 0, y: '+=40', duration: 400 });
    if (this.team.some(f => f.hp > 0)) return this.later(900, () => this.switchMenu(true));
    this.later(1200, () => go(this, 'BattleEnd', { won: false, opp: this.opp, team: this.team.map(f => f.id) }));
  }

  private win() {
    this.token++;
    this.actions.removeAll(true);
    const t = trainerOf(this.opp);
    const rewards = payWin(this.team.map(f => f.id), this.beaten, this.opp);
    this.team.forEach(() => petAct(this.meView!, 'happy'));
    sfx.win(); confetti(this);
    if (t) { this.say2(`${t.zh}：“${t.lines.win}”`, C.leaf); say(t.lines.win); } else { this.say2('打赢了！', C.leaf); say('You win!'); }
    this.time.delayedCall(2600, () => go(this, 'BattleEnd', { won: true, opp: this.opp, team: this.team.map(f => f.id), rewards }));
  }
}

export class BattleEndScene extends Phaser.Scene {
  constructor() { super('BattleEnd'); }
  create(d: { won: boolean; opp: Opponent; team: string[]; rewards?: Rewards }) {
    const t = trainerOf(d.opp), zone = U.zones[d.opp.zone];
    enter(this);
    backButton(this, '← 地图', () => go(this, 'Map'));
    panel(this, W / 2, 390, 1040, 590);
    const btns: Button[] = [];
    if (d.won && d.rewards) {
      const r = d.rewards;
      art(this, W / 2, 160, t ? '🏆' : '🎉', 80);
      text(this, W / 2, 230, t ? `打赢了 ${t.zh}！` : '打赢了！', 46, { display: true });
      const loot: Sized[] = [chip(this, 0, 0, `🪙 +${r.coins} 金币`, 'gold') as unknown as Sized, ...r.items.map(it => chip(this, 0, 0, `${U.items[it.id].emoji} ${U.items[it.id].zh} ×${it.n}`, 'ready') as unknown as Sized)];
      if (t && r.firstWin && d.opp.kind === 'trainer' && zone.gym === d.opp.id && zoneCleared(zone)) {
        const next = U.zones[d.opp.zone + 1];
        loot.push(chip(this, 0, 0, next ? `新区域开放：${next.emoji} ${next.zh}` : '全部区域完成！', 'full') as unknown as Sized);
      }
      row(loot, 14, W / 2);
      loot.forEach(o => ((o as unknown as Phaser.GameObjects.Container).y = 285));
      r.xp.forEach((x, i) => {
        const y = 360 + i * 92, c = this.add.container(W / 2, y);
        const st = petState(x.id)!;
        c.add([roundRect(this, 820, 82, 20, C.bg, C.line, 2), petView(this, -360, 0, x.id, 66)]);
        c.add(this.add.text(-310, -16, petName(x.id), { fontFamily: '"Baloo 2", "Microsoft YaHei"', fontSize: '24px', fontStyle: '800', color: hex(C.ink), resolution: 2 }).setOrigin(0, 0.5));
        const learned = x.learned.map(m => U.moves[m].zh).join('、');
        const sub = x.to > x.from ? `升级！Lv ${x.from} → ${x.to}` + (learned ? `，学会了 ${learned}` : '') : `Lv ${x.to}`;
        c.add(this.add.text(-310, 18, sub, { fontFamily: 'Nunito, "Microsoft YaHei"', fontSize: '17px', fontStyle: '800', color: hex(x.to > x.from ? C.leaf : C.muted), resolution: 2 }).setOrigin(0, 0.5));
        c.add(new Bar(this, 200, 0, 200, 16, C.dust).set(st.xp / (U.growth.xpBase + U.growth.xpStep * (st.level - 1)), false));
        if (r.evolveReady.includes(x.id)) c.add(chip(this, 200, -28, '可以进化！', 'ready'));
        if (x.to > x.from) this.time.delayedCall(600 + i * 300, () => { sfx.star(i); burst(this, W / 2 - 360, y, 10); });
      });
      if (r.xp.some(x => x.to > x.from)) this.time.delayedCall(500, () => say('Level up!'));
      confetti(this);
      if (d.opp.kind === 'wild') btns.push(new Button(this, 0, 728, { label: '再找一只', w: 220, pulse: true, onClick: () => go(this, 'Battle', { opp: d.opp, team: d.team }) }));
    } else {
      art(this, W / 2, 200, '💪', 90);
      text(this, W / 2, 290, '差一点点！', 50, { display: true });
      if (t) { text(this, W / 2, 350, `${t.zh}：“${t.lines.lose}”`, 22, { color: C.muted }); say(t.lines.lose); }
      text(this, W / 2, 430, '小提示：去农场复习单词，答得越准打得越狠；\n去草丛打野生宠物升级；带上克制对手属性的宠物。', 22, { color: C.muted, wrap: 860 });
      btns.push(new Button(this, 0, 728, { label: '再试一次', w: 220, pulse: true, onClick: () => go(this, 'Team', { opp: d.opp }) }));
    }
    btns.push(new Button(this, 0, 728, { label: '去农场', kind: 'alt', w: 180, onClick: () => go(this, 'Farm') }));
    btns.push(new Button(this, 0, 728, { label: '回地图', kind: 'alt', w: 180, onClick: () => go(this, 'Map') }));
    row(btns as unknown as Sized[], 22, W / 2);
    if (!d.won) sfx.bad();
  }
}
