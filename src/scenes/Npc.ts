/* One NPC: chat (an Ink knot), their quests (accept / turn in), their shop, and the bond with companions. */
import { showEquipCard } from '../ui/equipcard';
import { equipmentName } from '../core/forge/forge';
import Phaser from 'phaser';
import { C, Button, Bar, art, text, cardShape } from '../ui/kit';
import { enter, go, topBar, toast, gainsText, scrollList, tryAct } from './common';
import type { QuestDef } from '../core/data/types';
import { region, G, cfg } from '../core/data/content';
import { classOf } from '../core/progress/classes';
import { chooseClassDialog } from '../ui/classpick';
import { S, itemCount, type EquipInstance } from '../core/progress/save';
import { questStatus, questProgress, bond, bondLevel } from '../core/progress/quests';
import { priceOf, learnCheck } from '../core/progress/shop';
import type { Gains } from '../core/progress/adventure';
import { sfx } from '../core/audio';
import { showInfo, itemText, heroSkillText } from '../ui/info';
import { charArt, equipArt } from '../ui/actor';
import { gearFrame } from '../ui/gearframe';

const STATUS: Record<string, string> = { locked: '🔒 还不能接', available: '❗ 可以接', active: '进行中', ready: '✅ 可以交', done: '已完成' };

export class NpcScene extends Phaser.Scene {
  constructor() { super('Npc'); }
  create(d: { npc: string; msg?: string }) {
    enter(this);
    if (d.msg) { toast(this, d.msg, 'ok'); d.msg = undefined; }
    const s = S(), r = region(s.currentRegion), n = r.npcs[d.npc];
    topBar(this, { label: '← 村子', to: 'Hub' });
    const left = this.add.container(220, 330);
    left.add([cardShape(this, 340, 420, 30, C.surface, n.companion ? C.dust : C.line, { strokeW: 3 }), charArt(this, 0, -100, n.id, n.emoji, 150),
      text(this, 0, 10, n.name, 34, { display: true }), text(this, 0, 50, n.role, 18, { color: C.muted })]);
    if (n.companion) {
      const v = bond(r.id, n.id);
      left.add(text(this, 0, 100, `羁绊 Lv ${bondLevel(v)}  (${v})`, 20, { weight: 800, color: C.dust }));
      left.add(new Bar(this, 0, 130, 260, 18, C.dust).set((v % 30) / 30, false));
    }
    if (n.knot) left.add(new Button(this, 0, 175, { label: '💬 聊天', w: 220, h: 60, onClick: () => go(this, 'Story', { knot: n.knot, back: 'Npc', backData: { npc: n.id } }) }));
    // 书爷爷 (the first region's teacher) also picks and changes the class (GDD §5)
    if (n.id === 'chief' && !n.companion) left.add(new Button(this, 0, 110, { label: classOf(s) ? '🎓 转职' : '🎓 选职业', kind: 'alt', w: 220, h: 52, size: 20,
      onClick: async () => { if (s.adventure.level < cfg().classLevel) { toast(this, `${cfg().classLevel} 级才能选职业`, 'info'); return; } if (await chooseClassDialog(this)) this.scene.restart(d); } }));

    // the right column (quests, then the shop) scrolls when it is longer than the screen
    const quests = Object.values(r.quests).filter(q => q.giver === n.id);
    // the shop: potions and other items in the table's order, then gear by the level it needs
    const lv = (e: string) => e.startsWith('equip:') ? 1 + G().common.equipment[e.slice(6)].level : 0;
    const shop = n.shop.map((e, i) => ({ e, i })).sort((a, b) => lv(a.e) - lv(b.e) || a.i - b.i).map(x => x.e);
    type Row = { kind: 'head'; label: string } | { kind: 'quest'; q: typeof quests[number] } | { kind: 'shop'; entry: string };
    const rows: Row[] = [
      ...(quests.length ? [{ kind: 'head', label: '任务' } as Row, ...quests.map(q => ({ kind: 'quest', q }) as Row)] : []),
      ...(shop.length ? [{ kind: 'head', label: n.shop.every(e => e.startsWith('skill:')) ? '学技能（用学识积分 📖，学会马上就能用，点一行看详情）' : '商店（金币 🪙 或 学识积分 📖，点一行看详情）' } as Row, ...shop.map(entry => ({ kind: 'shop', entry }) as Row)] : []),
    ];
    const H_OF = { head: 50, quest: 108, shop: 66 } as const;
    const tops: number[] = []; let y = 100;
    for (const row of rows) { tops.push(y); y += H_OF[row.kind]; }
    scrollList(this, rows, { x: 430, y: 90, w: 830, h: 700 }, (row, i, layer) => {
      const top = tops[i];
      // a section title sits on its own strip, so the village scenery behind never shows through the words
      if (row.kind === 'head') { layer.add([cardShape(this, 760, 42, 14, C.surface, C.line, { strokeW: 2 }).setPosition(820, top + 24), text(this, 456, top + 24, row.label, 22, { display: true, align: 'left' }).setOrigin(0, 0.5)]); return; }
      if (row.kind === 'quest') { layer.add(this.questCard(row.q, top + 50, d)); return; }
      layer.add(this.shopRow(row.entry, top + 30, d));
    }, { key: n.id });
    if (!rows.length) text(this, 820, 300, `${n.name}：今天天气真好呀。`, 24, { color: C.muted });
  }
  private questCard(q: QuestDef, cy: number, d: { npc: string }) {
    const s = S(), r = region(s.currentRegion);
    const st = questStatus(s, r.id, q), prog = questProgress(s, r.id, q);
    const c = this.add.container(820, cy);
    c.add(cardShape(this, 760, 96, 20, st === 'ready' ? C.leafSoft : C.surface, C.line, { strokeW: 2 }));
    c.add(text(this, -360, -26, `${q.title}　${STATUS[st]}`, 22, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
    c.add(text(this, -360, 6, q.desc, 15, { color: C.muted, align: 'left', wrap: 540 }).setOrigin(0, 0.5));
    c.add(text(this, -360, 34, (st === 'active' || st === 'ready' ? `进度 ${prog}/${q.goal.n}　` : '') + '奖励：' + rewardText(q.reward), 15, { color: C.leaf, align: 'left', wrap: 540 }).setOrigin(0, 0.5));
    if (st === 'available') c.add(new Button(this, 300, 0, { label: '接受', w: 120, h: 56, size: 22, onClick: async () => {
      if (await tryAct(this, 'quest.accept', { regionId: r.id, questId: q.id })) { toast(this, '接下了任务：' + q.title, 'ok'); this.scene.restart(d); }
    } }));
    if (st === 'ready') c.add(new Button(this, 300, 0, { label: '交任务', w: 120, h: 56, size: 22, pulse: true, onClick: async () => {
      const g = await tryAct<Gains>(this, 'quest.turnIn', { regionId: r.id, questId: q.id });
      if (g) { toast(this, '完成！' + gainsText(g), 'ok'); this.scene.restart(d); }
    } }));
    return c;
  }
  /** one shop line: icon, name, what it does, the price buttons (potions can also be bought five at a time) */
  private shopRow(entry: string, cy: number, d: { npc: string }) {
    if (entry.startsWith('skill:')) return this.skillRow(entry, cy, d);
    const s = S(), p = priceOf(entry), isEq = entry.startsWith('equip:');
    const def = isEq ? G().common.equipment[entry.slice(6)] : G().common.items[entry];
    const c = this.add.container(820, cy);
    c.add(isEq ? gearFrame(this, 'white', 760, 60, { k: 1 }) : cardShape(this, 760, 60, 16, C.surface, C.line, { strokeW: 2 })); // the smith sells white gear: its plain frame
    c.add(isEq ? equipArt(this, -345, 0, entry.slice(6), 36) : art(this, -345, 0, def.emoji, 36));
    c.add(text(this, -315, -11, def.name + (isEq ? '' : `（有 ${itemCount(entry)}）`), 18, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
    const desc = isEq ? `Lv${G().common.equipment[entry.slice(6)].level} 可穿 · ${statText(G().common.equipment[entry.slice(6)].stats)}（商店款，属性固定 100%）` : G().common.items[entry].desc;
    const five = !isEq && !p.points && G().common.items[entry].kind === 'potion';
    // the line stops short of the price buttons (one button at 315, two from 205; each about 50 px either side)
    const room = (p.gold && (p.points || five) ? 205 : 315) - 55 - 10 - (-315);
    const line = text(this, -315, 13, desc, 13, { color: C.muted, align: 'left', wrap: room }).setOrigin(0, 0.5);
    if (line.height > 20) line.setFontSize(11).setY(14); // a long line still fits two small rows inside the card
    c.add(line);
    if (p.gold) c.add(new Button(this, p.points || five ? 205 : 315, 0, { label: `🪙${p.gold}`, kind: 'alt', w: 100, h: 44, size: 17, onClick: () => this.buy(entry, 'gold', d) }));
    if (five) c.add(new Button(this, 315, 0, { label: `×5 🪙${p.gold * 5}`, kind: 'alt', w: 110, h: 44, size: 16, onClick: () => this.buy(entry, 'gold', d, 5) }));
    if (p.points) c.add(new Button(this, 315, 0, { label: `📖${p.points}`, kind: 'alt', w: 100, h: 44, size: 17, onClick: () => this.buy(entry, 'points', d) }));
    // tap the row (not the price buttons): the real numbers
    c.setSize(760, 54).setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (ptr.worldX - 820 > 150) return;
      if (isEq) { void showEquipCard(this, s, { uid: '', base: entry.slice(6), quality: 'white', enhance: 0, affixes: [], shop: true }, '商店卖的是白色、没有附加属性的标准款：基础属性就是上面的数，买到的每一件都一样，不会浮动。'); return; }
      void showInfo(this, `${def.emoji} ${def.name}`, itemText(s, G().common.items[entry], itemCount(entry)));
    });
    return c;
  }
  /** one skill 书爷爷 teaches: learned straight away for study points (no scroll in the bag) */
  private skillRow(entry: string, cy: number, d: { npc: string }) {
    const s = S(), k = G().common.skills[entry.slice(6)], p = priceOf(entry), own = !!s.skills.owned[k.id], chk = learnCheck(s, k.id);
    const c = this.add.container(820, cy);
    c.add(cardShape(this, 760, 60, 16, C.surface, C.line, { strokeW: 2 }));
    c.add(art(this, -345, 0, k.emoji, 36));
    c.add(text(this, -315, -11, k.name + (own ? '（已学会）' : ''), 18, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
    const line = text(this, -315, 13, (k.weapon ? `${({ staff: '法杖', sword: '剑', blade: '短刀', hammer: '锤子', bow: '弓' } as Record<string, string>)[k.weapon] ?? k.weapon}技能 · ` : '') + k.desc, 13, { color: C.muted, align: 'left', wrap: 315 - 55 - 10 + 315 }).setOrigin(0, 0.5);
    if (line.height > 20) line.setFontSize(11).setY(14);
    c.add(line);
    if (own) c.add(text(this, 315, 0, '✅ 已学会', 17, { color: C.leaf, weight: 800 }));
    else c.add(new Button(this, 315, 0, { label: `学习 📖${p.points}`, kind: chk.ok ? 'go' : 'ghost', w: 130, h: 44, size: 16, onClick: () => this.buy(entry, 'points', d) }));
    if (own) c.setAlpha(0.75);
    c.setSize(760, 54).setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
      if (ptr.worldX - 820 > 240) return;
      void showInfo(this, `${k.emoji} ${k.name}`, heroSkillText(s, k, 1));
    });
    return c;
  }
  private async buy(entry: string, cur: 'gold' | 'points', d: { npc: string }, n = 1) {
    const r = await tryAct<{ equip: EquipInstance | null }>(this, 'shop.buy', { entry, currency: cur, n });
    if (!r) return;
    // bought equipment: its card with the comparison and 穿上 (GDD §7.1)
    const bought = r.equip ? S().inventory.equipment.find(x => x.uid === r.equip!.uid) : undefined;
    if (bought) {
      sfx.coin();
      const worn = await showEquipCard(this, S(), bought, '买到了！想换就点「穿上」，不穿也已经放进背包了。', { quiet: true });
      this.scene.restart({ ...d, msg: worn ? `穿上了 ${equipmentName(bought)}` : '买到了！装备放进背包了' });
      return;
    }
    const learnt = entry.startsWith('skill:') ? G().common.skills[entry.slice(6)].name : '';
    sfx.coin(); toast(this, learnt ? `学会了「${learnt}」！去英雄页把它放进技能栏` : n > 1 ? `买到了 ${n} 个！` : '买到了！', 'ok'); this.scene.restart(d);
  }
}

export function rewardText(r: { exp?: number; gold?: number; points?: number; items?: Record<string, number>; equip?: string[] }) {
  const p: string[] = [];
  if (r.exp) p.push(`经验 ${r.exp}`); if (r.gold) p.push(`🪙${r.gold}`); if (r.points) p.push(`📖${r.points}`);
  for (const [id, n] of Object.entries(r.items ?? {})) p.push(`${G().common.items[id]?.emoji ?? ''}${G().common.items[id]?.name ?? id}×${n}`);
  for (const e of r.equip ?? []) p.push(G().common.equipment[e]?.name ?? e);
  return p.join(' ');
}
export function statText(stats: Record<string, number>) {
  return Object.entries(stats).map(([k, v]) => {
    const a = G().common.attributes.find(x => x.id === k);
    return `${a?.name ?? k} +${a?.kind === 'percent' ? Math.round(v * 1000) / 10 + '%' : Math.round(v)}`;
  }).join('  ');
}
