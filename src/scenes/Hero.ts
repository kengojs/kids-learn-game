/* Hero sheet (stats, equipment, rebirth), skills, bag and pets. */
import Phaser from 'phaser';
import { C, W, H, Button, Bar, art, text, cardShape, chip, pxFrame, pxBox } from '../ui/kit';
import { sfx } from '../core/audio';
import { PIXEL } from '../ui/pixel';
import { enter, topBar, toast, dialog, scrollList, qualityColor, qualityName, pointsDialog } from './common';
import { heroPointsFree, petPointsFree, allocHero, allocPet, resetPoints, resetCostText } from '../core/progress/points';
import { evolutionsFrom, evolveMissing, evolve, canEvolveSome, petRoot } from '../core/progress/evolve';
import { sortEquip, sortItems } from '../core/progress/bag';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, commit, heroAvatar, type EquipInstance } from '../core/progress/save';
import { heroStats, equipStats, SLOTS, fmt, ELEMENTS, petInstStats, attr, setProgress, wornBases } from '../core/stats/stats';
import { expNeed, levelCap, rebirthCheck, rebirth } from '../core/progress/adventure';
import { blessed, heroNow, petNow, petMaxMp, vitLine } from '../core/progress/vitals';
import { equip, unequip, equipCheck, sell, sellPrice, useItem, toggleLoadout, loadoutMax, upgradeSkill, skillUpCost } from '../core/progress/shop';
import { rankName, gateText, gateMet } from '../core/learn/engine';
import { equipCard } from '../ui/equipcard';
import { showInfo, heroSkillText, skillSummary, itemText, equipText, skillLines, refMonster, monsterCombatant, rollGrade } from '../ui/info';
import { expectedDamage } from '../core/battle/battle';
import { storyPetRegion } from '../story/story';
import { charArt, equipArt } from '../ui/actor';
import type { EquipSlot, Element } from '../core/data/types';

const SLOT_NAME: Record<EquipSlot, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc1: '饰品', acc2: '饰品' };
export const equipName = (e: EquipInstance) => `${G().common.equipment[e.base].name}${e.enhance ? ` +${e.enhance}` : ''}`;
const EL = (id: string) => G().common.elements.find(e => e.id === id)!;

export class HeroScene extends Phaser.Scene {
  constructor() { super('Hero'); }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), a = s.adventure, st = heroStats(s);
    const av = G().common.avatars.find(x => x.id === heroAvatar(s));
    const L = this.add.container(250, 420);
    L.add([cardShape(this, 440, 620, 30, C.surface, C.line, { strokeW: 3 }), art(this, 0, -240, av?.emoji ?? '🧒', 120),
      text(this, 0, -160, s.profile?.heroName ?? '', 30, { display: true }),
      text(this, 0, -122, `冒险等级 ${a.level} / ${levelCap(a)}${a.rebirth ? `　${a.rebirth} 转` : ''}${a.awakened ? '　已觉醒' : ''}`, 18, { weight: 800 }),
      new Bar(this, 0, -94, 320, 16, C.exp).set(a.exp / expNeed(a.level, a.rebirth), false),
      text(this, 0, -70, `经验 ${a.exp} / ${expNeed(a.level, a.rebirth)}　·　魔法阶位 ${rankName(s.rank)}`, 15, { color: C.muted })]);
    const rows = ['hp', 'mp', 'atk', 'def', 'spd', 'crit_rate', 'crit_dmg', 'combo_rate', 'combo_count', 'pierce_rate', 'pierce_depth'];
    rows.forEach((id, i) => {
      const at = G().common.attributes.find(x => x.id === id)!;
      L.add(text(this, -190 + (i % 2) * 200, -30 + Math.floor(i / 2) * 32, `${at.name}  ${fmt(id, st[id])}`, 17, { align: 'left' }).setOrigin(0, 0.5));
    });
    L.add(text(this, 0, 205, vitLine(s), 15, { weight: 800, color: blessed(s) ? C.leaf : C.ink, wrap: 410 }));
    const elems = ELEMENTS.flatMap(e => [['dmg_' + e, st['dmg_' + e]], ['res_' + e, st['res_' + e]]]).filter(([, v]) => (v as number) > 0);
    L.add(text(this, 0, 172, elems.length ? elems.map(([k, v]) => `${G().common.attributes.find(x => x.id === k)!.name} ${fmt(k as string, v as number)}`).join('  ') : '元素加成：无', 14, { color: C.dust, wrap: 400 }));
    const chk = rebirthCheck(s);
    // 加点 shows only while there are free points (GDD §6.1); the rebirth button then sits alone in the middle
    const free = heroPointsFree(s);
    if (free > 0) L.add(new Button(this, 105, 250, { label: `✨ 加点（${free}）`, kind: 'go', w: 190, h: 60, pulse: true,
      onClick: async () => { await pointsDialog(this, s.profile?.heroName ?? '勇者', () => heroPointsFree(s), () => s.adventure.alloc ?? {}, k => allocHero(s, k), () => resetPoints(s, null), () => resetCostText(s.adventure.level)); this.scene.restart(); } }));
    L.add(new Button(this, free > 0 ? -105 : 0, 250, {
      label: chk.awakening ? '✨ 觉醒' : '🔄 转生', kind: chk.ok ? 'go' : 'ghost', w: 190, h: 60,
      onClick: () => (chk.ok ? this.rebirth() : toast(this, chk.needSage ? '觉醒需要达到最高魔法阶位「贤者」' : `到 ${levelCap(a)} 级才能${chk.awakening ? '觉醒' : '转生'}`, 'bad')),
    }));

    // equipment
    text(this, 880, 120, '装备（点一下看详情、卸下；去背包里穿）', 22, { display: true });
    SLOTS.forEach((slot, i) => {
      const uid = s.inventory.equipped[slot], e = uid ? s.inventory.equipment.find(x => x.uid === uid) : undefined;
      const x = 690 + (i % 2) * 380, y = 190 + Math.floor(i / 2) * 120;
      const c = this.add.container(x, y, [cardShape(this, 360, 104, 20, C.surface, e ? qualityColor(e.quality) : C.line, { strokeW: 3 }), text(this, -160, -34, SLOT_NAME[slot], 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)]);
      if (e) {
        c.add([equipArt(this, -130, 8, e.base, 48), text(this, -90, -6, `${equipName(e)}（${qualityName(e.quality)}）`, 19, { weight: 800, align: 'left', color: qualityColor(e.quality) }).setOrigin(0, 0.5),
          text(this, -90, 22, statText(equipStats(e)), 13, { color: C.muted, align: 'left', wrap: 260 }).setOrigin(0, 0.5)]);
        c.setSize(360, 104).setInteractive({ useHandCursor: true }).on('pointerup', async () => {
          const i = await dialog(this, equipText(s, e), ['卸下', '关闭'], { title: `${G().common.equipment[e.base].emoji} ${equipName(e)}`, w: 900 });
          if (i === 0) { unequip(s, slot); commit(); this.scene.restart(); }
        });
      } else c.add(text(this, 0, 8, '空', 20, { color: C.line }));
    });
    // the eighth cell: the sets being worn and their tiers (GDD §7.1)
    const sets = setProgress(wornBases(s));
    const sc = this.add.container(1070, 550, [cardShape(this, 360, 104, 20, C.surface, sets.some(p => p.tiers.some(t => t.on)) ? C.leaf : C.line, { strokeW: 3 }),
      text(this, -160, -34, '套装', 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)]);
    if (!sets.length) sc.add(text(this, 0, 8, '没穿套装部件', 16, { color: C.line }));
    sets.slice(0, 2).forEach((p, i) => {
      const on = p.tiers.filter(t => t.on).map(t => `${t.n}件：${statText(t.stats)}`).join('；');
      sc.add(text(this, -160, -6 + i * 34, `${p.set.emoji}${p.set.name} ${p.have}/${p.set.pieces.length}${on ? '　' + on : '　(再穿 ' + (p.tiers[0].n - p.have) + ' 件)'}`, 14, { weight: 800, color: on ? C.leaf : C.muted, align: 'left', wrap: 330 }).setOrigin(0, 0.5));
    });
  }
  private async rebirth() {
    const s = S(), chk = rebirthCheck(s);
    const ok = await dialog(this, `${chk.awakening ? '觉醒' : '转生'}后回到 1 级，等级上限变成 ${chk.nextCap}，获得永久属性（体力+${cfg().rebirthBonus.hp} 攻击+${cfg().rebirthBonus.atk} 防御+${cfg().rebirthBonus.def}）和一种元素抗性。
这一世加的属性点会清零，其中 ${Math.round(cfg().rebirthPointKeep * 100)}%（向下取整）变成永久的额外属性点。\n学识、装备、宠物、技能全部保留。`, ['选择抗性', '再想想'], { title: chk.awakening ? '✨ 觉醒' : '🔄 转生' });
    if (ok !== 0) return;
    const els = ELEMENTS.slice(0, 4), more = ELEMENTS.slice(4);
    let i = await dialog(this, '选一种元素抗性（+5%）', [...els.map(e => EL(e).emoji + EL(e).name), '更多…'], { w: 1100 });
    let el: Element = els[i];
    if (i === els.length) { i = await dialog(this, '选一种元素抗性（+5%）', more.map(e => EL(e).emoji + EL(e).name), { w: 900 }); el = more[i]; }
    rebirth(s, el); commit();
    toast(this, '转生成功！', 'ok');
    this.scene.restart();
  }
}

export class SkillsScene extends Phaser.Scene {
  constructor() { super('Skills'); }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S();
    text(this, W / 2, 122, `出战技能 ${s.skills.loadout.length} / ${loadoutMax(s)}（升级多给技能栏，最多 ${cfg().loadoutMax} 格）　点卡片看详情、放上/拿下`, 20, { weight: 800 });
    const heroSkills = Object.values(G().common.skills).filter(k => !Object.values(G().common.pets).some(p => p.skill === k.id));
    scrollList(this, heroSkills, { x: 20, y: 148, w: 1250, h: 640 }, (k, i, layer) => {
      const own = s.skills.owned[k.id], inL = s.skills.loadout.includes(k.id);
      const x = 180 + (i % 4) * 307, y = 235 + Math.floor(i / 4) * 175;
      const c = this.add.container(x, y, [cardShape(this, 290, 160, 22, inL ? C.goldSoft : C.surface, inL ? C.sunShade : C.line, { strokeW: 3 }),
        art(this, -110, -40, k.emoji, 44), text(this, -80, -50, k.name + (own ? `  Lv${own}` : ''), 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
        text(this, -80, -24, `${EL(k.element).emoji}${EL(k.element).name} · ${k.target === 'all' ? '群体' : k.target === 'self' ? '自身' : '单体'} · 🔷${k.mpCost}`, 14, { color: C.muted, align: 'left' }).setOrigin(0, 0.5),
        text(this, 0, 12, skillSummary(s, k), 14, { wrap: 260, color: own ? C.ink : C.muted })]);
      // tap the card: the full numbers, and (for skills you have) put it in or take it out of the loadout
      c.setSize(290, 120).setInteractive({ useHandCursor: true }).on('pointerup', async (p: Phaser.Input.Pointer) => {
        if (own && p.y - (y + layer.y) > 30) return; // the upgrade button row
        if (!own) { await showInfo(this, `${k.emoji} ${k.name}`, heroSkillText(s, k, 1)); return; }
        const i = await dialog(this, heroSkillText(s, k), [inL ? '拿下' : '出战', '关闭'], { title: `${k.emoji} ${k.name}  Lv${own}`, w: 900 });
        if (i !== 0) return;
        if (!toggleLoadout(s, k.id)) toast(this, '技能栏满了，先拿下一个', 'bad'); else { commit(); this.scene.restart(); }
      });
      if (own) {
        c.add(new Button(this, 70, 56, { label: `升级 📖${skillUpCost(s, k.id)}`, kind: 'ghost', w: 140, h: 38, size: 15, onClick: () => { if (upgradeSkill(s, k.id)) { commit(); toast(this, `${k.name} 升到 Lv${s.skills.owned[k.id]}`, 'ok'); this.scene.restart(); } else toast(this, '学识积分不够', 'bad'); } }));
        c.add(text(this, -70, 56, inL ? '✅ 出战中' : '点一下看详情', 15, { color: inL ? C.leaf : C.muted, weight: 800 }));
      } else {
        const lr = G().common.levelRewards.find(r => r.skill === k.id);
        const book = Object.values(G().common.items).find(it => it.kind === 'book' && it.value.skill === k.id);
        c.add(text(this, 0, 56, lr ? `🔒 ${lr.level} 级学会` : book ? `🔒 技能书（${book.points} 学识积分）` : '🔒 剧情里学会', 15, { color: C.muted, weight: 800 }));
        c.setAlpha(0.7);
      }
      layer.add(c);
    });
  }
}

/* the bag as a grid of slots (like a farm game's inventory): tap a slot and its details and actions show in the
   panel on the right; empty slots are drawn too so the bag reads as a bag.
   The equipment tab has three columns: the hero wearing their gear on the left (tap a worn piece to see it or take
   it off), the gear in the bag in the middle, the chosen piece on the right. */
const SLOT = 104, SLOT_GAP = 8, BAG_COLS = 6, BAG_ROWS = 5, EQ_COLS = 4;
/** where each worn slot sits on the hero card (relative to its centre) */
const DOLL: Record<EquipSlot, [number, number]> = { head: [-118, -150], body: [-118, -50], feet: [-118, 50], weapon: [118, -150], hands: [118, -50], acc1: [118, 50], acc2: [0, 92] };
type BagEntry = { kind: 'equip'; e: EquipInstance } | { kind: 'item'; id: string; n: number };
export class BagScene extends Phaser.Scene {
  constructor() { super('Bag'); }
  private detail?: Phaser.GameObjects.Container;
  private marks: Phaser.GameObjects.Graphics[] = [];
  private detailAt = { x: 1010, w: 470 };
  create(d: { tab?: 'equip' | 'items'; sel?: string } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    this.marks = [];
    const s = S(), tab = d.tab ?? 'equip';
    const eq = tab === 'equip', cols = eq ? EQ_COLS : BAG_COLS;
    this.detailAt = eq ? { x: 1058, w: 384 } : { x: 1010, w: 470 };
    const gx = (eq ? 412 : 70) + SLOT / 2, gy = 196 + SLOT / 2, gridCx = gx + ((cols - 1) * (SLOT + SLOT_GAP)) / 2;
    new Button(this, gridCx - 110, 126, { label: `装备 ${s.inventory.equipment.length}`, emoji: '⚔️', kind: tab === 'equip' ? 'go' : 'alt', w: 200, h: 52, size: 22, onClick: () => this.scene.restart({ tab: 'equip' }) });
    new Button(this, gridCx + 110, 126, { label: `物品 ${Object.values(s.inventory.items).filter(n => n > 0).length}`, emoji: '🧪', kind: tab === 'items' ? 'go' : 'alt', w: 200, h: 52, size: 22, onClick: () => this.scene.restart({ tab: 'items' }) });
    const wornIds = Object.values(s.inventory.equipped);
    const entries: BagEntry[] = eq
      ? sortEquip(s.inventory.equipment.filter(e => !wornIds.includes(e.uid))).map(e => ({ kind: 'equip' as const, e }))
      : sortItems(Object.keys(s.inventory.items).filter(id => s.inventory.items[id] > 0 && G().common.items[id])).map(id => ({ kind: 'item' as const, id, n: s.inventory.items[id] }));
    const keyOf = (b: BagEntry) => (b.kind === 'equip' ? b.e.uid : b.id);
    // the grid scrolls; empty slots fill the visible rows and the last row so it reads as a bag
    const cells: (BagEntry | null)[] = [...entries];
    while (cells.length < cols * BAG_ROWS || cells.length % cols) cells.push(null);
    const worn: BagEntry[] = eq ? s.inventory.equipment.filter(e => wornIds.includes(e.uid)).map(e => ({ kind: 'equip' as const, e })) : [];
    let sel = [...entries, ...worn].find(b => keyOf(b) === d.sel) ?? entries[0] ?? worn[0];
    if (eq) this.doll(sel && keyOf(sel), b => { sel = b; this.marks.forEach(m => m.active && m.setVisible(false)); this.showDetail(b, tab); });
    scrollList(this, cells, { x: gx - SLOT / 2 - 6, y: gy - SLOT / 2 - 6, w: cols * (SLOT + SLOT_GAP) + 16, h: BAG_ROWS * (SLOT + SLOT_GAP) + 4 }, (b, i, layer) => {
      const x = gx + (i % cols) * (SLOT + SLOT_GAP), y = gy + Math.floor(i / cols) * (SLOT + SLOT_GAP);
      const c = this.add.container(x, y, [this.slotShape(0, 0, false)]);
      if (!b) { c.setSize(SLOT, SLOT); layer.add(c); return; }
      const mark = this.slotShape(0, 0, true).setVisible(!!sel && keyOf(b) === keyOf(sel));
      this.marks.push(mark);
      c.add(mark);
      if (b.kind === 'equip') {
        const def = G().common.equipment[b.e.base];
        c.add(this.add.rectangle(0, SLOT / 2 - 12, SLOT - 28, 6, qualityColor(b.e.quality))); // the quality colour along the bottom
        c.add(equipArt(this, 0, -4, b.e.base, 56)); void def;
        if (b.e.enhance) c.add(text(this, SLOT / 2 - 20, -SLOT / 2 + 18, `+${b.e.enhance}`, 16, { weight: 900, color: C.sunShade }).setStroke('#ffffff', 4));
        if (wornIds.includes(b.e.uid)) c.add(chip(this, -SLOT / 2 + 28, -SLOT / 2 + 18, '穿着', 'full').setScale(0.72));
      } else {
        c.add(this.add.rectangle(0, SLOT / 2 - 12, SLOT - 28, 6, qualityColor(G().common.items[b.id].quality))); // same colour bar as equipment
        c.add(art(this, 0, -4, G().common.items[b.id].emoji, 56));
        c.add(text(this, SLOT / 2 - 14, SLOT / 2 - 20, String(b.n), 20, { weight: 900 }).setOrigin(1, 0.5).setStroke('#ffffff', 5));
      }
      c.setSize(SLOT, SLOT).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        sel = b; sfx.tap();
        this.marks.forEach(m => m.active && m.setVisible(false)); mark.setVisible(true);
        this.tweens.add({ targets: c, scale: 1.08, duration: 80, yoyo: true });
        this.showDetail(b, tab);
      });
      layer.add(c);
    }, { key: tab });
    if (!entries.length) text(this, gridCx, gy + 2 * (SLOT + SLOT_GAP), eq ? (worn.length ? '背包里没有别的装备了。\n打怪会掉落，铁匠那里也能买。' : '还没有装备。\n打怪会掉落，铁匠那里也能买。') : '背包是空的。', 20, { color: C.muted });
    this.showDetail(sel, tab);
  }
  /** the hero card: the hero in the middle, the seven worn slots around, the main numbers underneath */
  private doll(selKey: string | undefined, pick: (b: BagEntry) => void) {
    const s = S(), st = heroStats(s), av = G().common.avatars.find(x => x.id === heroAvatar(s));
    const P = this.add.container(214, 448);
    P.add(cardShape(this, 352, 640, 30, C.surface, C.line, { shadow: 0 }));
    P.add(text(this, 0, -282, `${s.profile?.heroName ?? ''}  Lv ${s.adventure.level}`, 24, { display: true }));
    const plate = this.add.graphics();
    if (PIXEL) { plate.fillStyle(0xe4c288, 1); pxBox(plate, -62, -150, 124, 200, 30); } else plate.fillStyle(C.bg, 1).fillRoundedRect(-62, -150, 124, 200, 30);
    P.add([plate, charArt(this, 0, -60, heroAvatar(s), av?.emoji ?? '🧒', 128)]);
    const marks: Phaser.GameObjects.Graphics[] = [];
    SLOTS.forEach(slot => {
      const [x, y] = DOLL[slot], uid = s.inventory.equipped[slot], e = uid ? s.inventory.equipment.find(z => z.uid === uid) : undefined;
      const c = this.add.container(x, y);
      const mark = this.slotShape(0, 0, true).setScale(0.8).setVisible(!!e && e.uid === selKey);
      marks.push(mark); this.marks.push(mark);
      c.add([this.slotShape(0, 0, false).setScale(0.8), mark]);
      if (e) {
        c.add(this.add.rectangle(0, 30, 54, 5, qualityColor(e.quality)));
        c.add(equipArt(this, 0, -3, e.base, 46));
        if (e.enhance) c.add(text(this, 26, -28, `+${e.enhance}`, 14, { weight: 900, color: C.sunShade }).setStroke('#ffffff', 4));
        c.setSize(84, 84).setInteractive({ useHandCursor: true }).on('pointerup', () => {
          sfx.tap(); pick({ kind: 'equip', e }); mark.setVisible(true);
          this.tweens.add({ targets: c, scale: 1.08, duration: 80, yoyo: true });
        });
      }
      c.add(text(this, 0, 52, SLOT_NAME[slot], 13, { color: C.muted, weight: 800 }));
      P.add(c);
    });
    // the main numbers, so a change of gear shows at once
    const rows: [string, string][] = [['hp', 'atk'], ['def', 'spd'], ['crit_rate', 'mp']];
    rows.forEach(([a, b], i) => [a, b].forEach((id, j) => {
      const at = G().common.attributes.find(x => x.id === id);
      const now = heroNow(s), v = id === 'hp' ? `${now.hp}/${st.hp}` : id === 'mp' ? `${now.mp}/${st.mp}` : fmt(id, st[id]);
      if (at) P.add(text(this, -140 + j * 150, 186 + i * 30, `${at.name}  ${v}`, 17, { align: 'left' }).setOrigin(0, 0.5));
    }));
    P.add(text(this, 0, 282, '点身上的装备可以看详情、卸下', 13, { color: C.muted }));
  }

  /** a slot: a sunken paper square (or, with `on`, the yellow frame that marks the chosen one) */
  private slotShape(x: number, y: number, on: boolean) {
    const g = this.make.graphics({ x, y }, false), h = SLOT / 2;
    if (on) {
      g.fillStyle(0xe0960f, 1); pxBox(g, -h - 4, -h - 4, SLOT + 8, SLOT + 8, 14);
      g.fillStyle(0xffd75e, 1); pxBox(g, -h, -h, SLOT, SLOT, 10);
      g.fillStyle(0xfff4cf, 1); pxBox(g, -h + 8, -h + 8, SLOT - 16, SLOT - 16, 0);
      return g;
    }
    if (PIXEL) {
      g.fillStyle(0x9a6a3a, 1); pxBox(g, -h, -h, SLOT, SLOT, 10);
      g.fillStyle(0xe4c288, 1); pxBox(g, -h + 4, -h + 4, SLOT - 8, SLOT - 8, 0);
      g.fillStyle(0xc9a265, 1).fillRect(-h + 4, -h + 4, SLOT - 8, 4).fillRect(-h + 4, -h + 4, 4, SLOT - 8); // inner shadow, top and left
    } else g.fillStyle(C.line, 1).fillRoundedRect(-h, -h, SLOT, SLOT, 14).fillStyle(C.bg, 1).fillRoundedRect(-h + 3, -h + 3, SLOT - 6, SLOT - 6, 12);
    return g;
  }
  /** the panel on the right: big picture, name, what it does, and its buttons */
  private showDetail(b: BagEntry | undefined, tab: 'equip' | 'items') {
    this.detail?.destroy();
    const s = S(), P = this.add.container(this.detailAt.x, 448), w = this.detailAt.w, h = 640;
    this.detail = P;
    P.add(cardShape(this, w, h, 30, C.surface, C.line, { shadow: 0 }));
    if (!b) { P.add(text(this, 0, 0, '点左边的格子\n看看里面是什么', 22, { color: C.muted })); return; }
    const btnY = h / 2 - 64;
    let title: string, sub: string, body: string, emoji: string, color: number = C.ink;
    if (b.kind === 'equip') {
      const e = b.e, def = G().common.equipment[e.base], worn = Object.values(s.inventory.equipped).includes(e.uid);
      emoji = def.emoji; title = equipName(e); color = e.quality === 'white' ? C.ink : qualityColor(e.quality); // white text would vanish on paper
      sub = `${qualityName(e.quality)}色 · ${SLOT_NAME[def.slot === 'acc' ? 'acc1' : def.slot]}${worn ? ' · 穿着' : ''}`;
      body = equipText(s, e);
      if (worn) {
        const slot = Object.entries(s.inventory.equipped).find(([, u]) => u === e.uid)?.[0] as EquipSlot;
        P.add(new Button(this, 0, btnY, { label: '卸下', kind: 'alt', w: 180, h: 58, size: 22, onClick: () => { unequip(s, slot); commit(); this.scene.restart({ tab, sel: e.uid }); } }));
      } else {
        const chk = equipCheck(s, e.uid);
        P.add(new Button(this, -w / 4 - 5, btnY, { label: '穿上', kind: chk.ok ? 'go' : 'ghost', w: w / 2 - 40, h: 58, size: 22, onClick: () => {
          const r = equip(s, e.uid);
          if (!r.ok) toast(this, r.why, 'bad'); else { commit(); toast(this, `穿上了 ${equipName(e)}`, 'ok'); this.scene.restart({ tab, sel: e.uid }); }
        } }));
        P.add(new Button(this, w / 4 + 5, btnY, { label: `卖 🪙${sellPrice(s, e.uid)}`, kind: 'alt', w: w / 2 - 40, h: 58, size: 20, onClick: async () => {
          if (e.enhance >= 3 || e.quality !== 'white') { const k = await dialog(this, `确定卖掉 ${equipName(e)} 吗？`, ['卖掉', '不卖']); if (k !== 0) return; }
          sell(s, e.uid); commit(); this.scene.restart({ tab });
        } }));
      }
    } else {
      const it = G().common.items[b.id];
      emoji = it.emoji; title = it.name; sub = `拥有 ${b.n} 个`; body = itemText(s, it, b.n);
      if (it.kind === 'book' || it.kind === 'egg') {
        P.add(new Button(this, 0, btnY, { label: it.kind === 'egg' ? '孵化' : '学习', emoji: it.kind === 'egg' ? '🥚' : '📖', kind: 'go', w: 200, h: 58, size: 22, onClick: () => {
          const r = useItem(s, b.id); toast(this, r.why, r.ok ? 'ok' : 'bad'); if (r.ok) { commit(); this.scene.restart({ tab }); }
        } }));
      } else if (it.kind === 'potion' || it.kind === 'refill') {
        P.add(text(this, 0, btnY - 50, it.kind === 'refill' ? vitLine(s) : '战斗中也能用（要先答对一道题）', 14, { color: C.muted, wrap: w - 40 }));
        P.add(new Button(this, 0, btnY, { label: '喝下', emoji: it.emoji, kind: 'go', w: 200, h: 58, size: 22, onClick: () => {
          const r = useItem(s, b.id); toast(this, r.why, r.ok ? 'ok' : 'bad'); if (r.ok) { sfx.heal(); commit(); this.scene.restart({ tab }); }
        } }));
      }
    }
    if (b.kind === 'equip') { // equipment: the sectioned card (威力, damage range, 主属性 / 附加 / 技能 / 传说)
      const { box, h: ch } = equipCard(this, s, b.e, w - 20);
      const room = btnY - 44 - (-h / 2 + 22), k = Math.min(1, room / ch);
      box.setPosition(0, -h / 2 + 22).setScale(k); P.add(box);
      void title; void sub; void body; void color;
      P.setScale(0.97); this.tweens.add({ targets: P, scale: 1, duration: 140, ease: 'Back.out' });
      return;
    }
    // the picture on a little paper plate
    const plate = this.add.graphics();
    if (PIXEL) { plate.fillStyle(0xe4c288, 1); pxBox(plate, -70, -h / 2 + 36, 140, 140, 30); } else plate.fillStyle(C.bg, 1).fillCircle(0, -h / 2 + 106, 70);
    P.add([plate, art(this, 0, -h / 2 + 106, emoji, 96),
      text(this, 0, -h / 2 + 206, title, 28, { display: true, color }),
      text(this, 0, -h / 2 + 240, sub, 16, { color: C.muted })]);
    const t = text(this, 0, -h / 2 + 268, body, 16, { wrap: w - 70, align: 'left' }).setOrigin(0.5, 0);
    if (t.height > h - 390) t.setFontSize(14);
    P.add(t);
    P.setScale(0.97); this.tweens.add({ targets: P, scale: 1, duration: 140, ease: 'Back.out' });
  }
}

export class PetsScene extends Phaser.Scene {
  constructor() { super('Pets'); }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S();
    text(this, W / 2, 122, '宠物和你一起上场，每回合你给它下命令。「首发」的先上场，其他宠物可以在战斗中换上来。点卡片看详细数值。', 19, { color: C.muted });
    if (!s.pets.length) text(this, W / 2, 360, '还没有宠物。跟着主线走，村子里会有小伙伴跟上你。', 24, { color: C.muted });
    // two cards a row; the list scrolls, with the "not owned yet" chips under it
    scrollList(this, s.pets, { x: 20, y: 142, w: 1250, h: 568 }, (p, i, layer) => {
      const d = G().common.pets[p.base], active = s.activePet === p.uid;
      const x = 330 + (i % 2) * 620, y = 260 + Math.floor(i / 2) * 230;
      const tale = storyPetRegion(p.base);
      const ps = petInstStats(p).stats;
      const c = this.add.container(x, y, [cardShape(this, 600, 210, 24, active ? C.goldSoft : C.surface, active ? C.sunShade : C.line, { strokeW: 3 }), charArt(this, -220, -10, p.base, d.emoji, 110),
        text(this, -140, -70, `${d.name}  Lv ${p.level}`, 26, { display: true, align: 'left' }).setOrigin(0, 0.5),
        text(this, -140, -36, `${EL(d.element).emoji}${EL(d.element).name} · ❤️${petNow(p).hp}/${ps.hp} 🔷${petNow(p).mp}/${petMaxMp(p.level)} 攻${ps.atk} 防${ps.def} 速${ps.spd} · 技能「${G().common.skills[d.skill].name}」`, 15, { align: 'left' }).setOrigin(0, 0.5),
        text(this, -140, -10, `宠物被动：${statText(d.passive)}`, 15, { color: C.dust, align: 'left' }).setOrigin(0, 0.5),
        text(this, -140, 16, d.desc, 14, { color: C.muted, align: 'left', wrap: 420 }).setOrigin(0, 0.5)]);
      if (tale) { // fairy-tale friends wear a ribbon on the card
        const rib = PIXEL ? pxFrame(this.add.graphics(), -300, -118, 168, 32, 12, C.coral, 0x9e3526) : this.add.graphics().fillStyle(C.coral, 1).fillRoundedRect(-300, -118, 168, 30, 12);
        c.add([rib, text(this, -216, -103, `📖 童话伙伴`, 15, { weight: 900, color: 0xffffff })]);
      }
      layer.add(c);
      c.setSize(600, 210).setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
        if (ptr.y - (y + layer.y) > 40) return; // the button row
        const m = refMonster(s), vs = m ? { c: monsterCombatant(m), name: m.name, emoji: m.emoji, level: m.level } : undefined;
        const me = { stats: ps, element: d.element, maxHp: ps.hp }, sk = G().common.skills[d.skill];
        const lines = [`❤️ 体力 ${ps.hp}　攻击 ${ps.atk}　防御 ${ps.def}　速度 ${ps.spd}`,
          `每升 1 级：${statText(Object.fromEntries(Object.entries(d.growth).map(([k, v]) => [k, v * (p.apt?.growth[k] ?? 1)])))}`, `宠物被动：${statText(d.passive)}`];
        // pets from eggs (and later caught ones) have their own aptitude; story pets are the standard
        if (p.apt) {
          const pct = (o: Record<string, number>) => Object.entries(o).map(([k, v]) => { const n = Math.round((v - 1) * 100); return `${attr(k)?.name ?? k}${n > 0 ? '+' : ''}${n}%`; }).join(' ');
          lines.push(`资质　初始：${pct(p.apt.stats)}（${rollGrade(Object.values(p.apt.stats))}）`, `　　　成长：${pct(p.apt.growth)}（${rollGrade(Object.values(p.apt.growth))}）`);
        } else if (tale) lines.push('资质：童话伙伴，标准资质');
        if (vs) { const a = expectedDamage(me, vs.c, cfg().petAttackPower, d.element); lines.push(`普通攻击打 ${vs.emoji}${vs.name}：约 ${a.lo}–${a.hi}`); }
        lines.push('', `宠物技能「${sk.emoji}${sk.name}」：`, ...skillLines(sk, 1, me, vs));
        void showInfo(this, `${d.emoji} ${d.name}  Lv ${p.level}`, lines.join('\n'));
      });
      const pf = petPointsFree(p); // shown only while there are free points
      if (pf > 0) c.add(new Button(this, -205, 70, { label: `✨ 加点（${pf}）`, kind: 'go', w: 150, h: 52, size: 18, pulse: true, onClick: async () => { await pointsDialog(this, d.name, () => petPointsFree(p), () => p.alloc ?? {}, k => allocPet(p, k), () => resetPoints(s, p.uid), () => resetCostText(p.level)); this.scene.restart(); } }));
      c.add(new Button(this, -40, 70, { label: active ? '首发中' : '设为首发', kind: active ? 'ghost' : 'go', w: 150, h: 52, size: 20, onClick: () => { s.activePet = p.uid; commit(); this.scene.restart(); } }));
      // evolution (GDD §8.1): one button; the picker lists every line from this form
      const evos = evolutionsFrom(p.base);
      if (evos.length) {
        const ready = canEvolveSome(s, p.uid);
        c.add(new Button(this, 160, 70, { label: ready ? '🌟 可以进化！' : `🌟 进化${evos.length > 1 ? `（${evos.length} 条线）` : ''}`, kind: ready ? 'go' : 'alt', w: 220, h: 52, size: 18, pulse: ready, onClick: () => this.evolvePicker(p.uid) }));
      }
    });
    // pets that exist but are not owned yet
    const missing = Object.values(G().common.pets).filter(d => petRoot(d.id) === d.id && !s.pets.some(p => petRoot(p.base) === d.id));
    if (missing.length) {
      const how = (d: (typeof missing)[number]) => { const tr = storyPetRegion(d.id); return tr ? `讲完《${tr.name}》` : gateText(d.require) || '剧情获得'; };
      const items = missing.map(d => chip(this, 0, 0, `${d.emoji} ${d.name}：${how(d)}`, gateMet(s, d.require) && !storyPetRegion(d.id) ? 'full' : 'wait'));
      items.forEach((c, i) => c.setPosition(W / 2 + (i - (items.length - 1) / 2) * 300, H - 60));
    }

  }

  /** the evolution picker: one card per line (new form's picture, element, skill, what it needs); pick one */
  private evolvePicker(uid: string) {
    const s = S(), p = s.pets.find(x => x.uid === uid)!, evos = evolutionsFrom(p.base);
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
    this.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
    const cw = 380, w = Math.max(560, evos.length * (cw + 24) + 40), h = 600;
    const box = this.add.container(W / 2, H / 2).setDepth(1501);
    const close = () => { shade.destroy(); box.destroy(); };
    box.add(cardShape(this, w, h, 30, C.surface, C.line, { shadow: 14, wood: true }));
    box.add(text(this, 0, -h / 2 + 44, `🌟 ${G().common.pets[p.base].name} 的进化${evos.length > 1 ? '：选一条路（选了就不能改）' : ''}`, 28, { display: true }));
    evos.forEach((e, i) => {
      const to = G().common.pets[e.to], el = EL(to.element), sk = G().common.skills[to.skill], miss = evolveMissing(s, uid, e.id);
      const x = (i - (evos.length - 1) / 2) * (cw + 24);
      const need = [`宠物 ${e.level} 级`, e.rebirth ? `主角 ${e.rebirth} 转` : '', ...Object.entries(e.items).map(([id, n]) => `${G().common.items[id]?.emoji ?? ''}${G().common.items[id]?.name ?? id} ×${n}`), e.gold ? `🪙 ${e.gold}` : '', e.points ? `${e.points} 学识积分` : ''].filter(Boolean).join('　');
      box.add([cardShape(this, cw, 440, 24, miss.length ? C.surface : C.goldSoft, miss.length ? C.line : C.sunShade, { strokeW: 3 }).setPosition(x, 4),
        charArt(this, x, -122, to.id, to.emoji, 150),
        text(this, x, -20, `${to.name}${e.line ? `（${e.line}）` : ''}`, 24, { display: true }),
        text(this, x, 14, `${el.emoji}${el.name}　技能「${sk.emoji}${sk.name}」`, 16, { weight: 800 }),
        text(this, x, 44, to.desc, 13, { color: C.muted, wrap: cw - 40 }),
        text(this, x, 104, `要：${need}`, 14, { wrap: cw - 40 }),
        text(this, x, 148, miss.length ? `还差：${miss.join('、')}` : '都够了！', 13, { color: miss.length ? C.coral : C.leaf, weight: 800, wrap: cw - 40 }),
        new Button(this, x, 190, { label: `进化成${to.name}`, kind: miss.length ? 'ghost' : 'go', w: 240, h: 54, size: 18, onClick: async () => {
          if (miss.length) { toast(this, '还差：' + miss.join('、'), 'bad'); return; }
          if (evos.length > 1 && (await dialog(this, `走「${e.line}」进化成 ${to.name}？选了以后不能换别的线。`, ['进化', '再想想'])) !== 0) return;
          const r = evolve(s, uid, e.id);
          if (!r.ok) { toast(this, r.why, 'bad'); return; }
          commit(); close(); sfx.levelUp(); toast(this, `进化成 ${to.name}！`, 'ok'); this.scene.restart();
        } })]);
    });
    box.add(new Button(this, 0, h / 2 - 32, { label: '关闭', kind: 'alt', w: 180, h: 50, size: 20, onClick: close }));
    box.setScale(0.8); this.tweens.add({ targets: box, scale: 1, duration: 200, ease: 'Back.out' });
    sfx.open();
  }
}
