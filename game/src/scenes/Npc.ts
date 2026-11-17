/* One NPC: chat (an Ink knot), their quests (accept / turn in), their shop, and the bond with companions. */
import { showEquipCard } from '../ui/equipcard';
import Phaser from 'phaser';
import { C, Button, Bar, art, text, cardShape } from '../ui/kit';
import { enter, go, topBar, toast, gainsText, qualityColor } from './common';
import { region, G } from '../core/data/content';
import { S, commit, itemCount } from '../core/progress/save';
import { questStatus, questProgress, acceptQuest, turnIn, bond, bondLevel } from '../core/progress/quests';
import { buy, priceOf } from '../core/progress/shop';
import { rng } from '../app';
import { sfx } from '../core/audio';
import { showInfo, itemText } from '../ui/info';
import { charArt, equipArt } from '../ui/actor';

const STATUS: Record<string, string> = { locked: '🔒 还不能接', available: '❗ 可以接', active: '进行中', ready: '✅ 可以交', done: '已完成' };

export class NpcScene extends Phaser.Scene {
  constructor() { super('Npc'); }
  create(d: { npc: string }) {
    enter(this);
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

    // quests
    let y = 120;
    const quests = Object.values(r.quests).filter(q => q.giver === n.id);
    if (quests.length) { text(this, 440, y, '任务', 24, { display: true, align: 'left' }).setOrigin(0, 0.5); y += 40; }
    for (const q of quests) {
      const st = questStatus(s, r.id, q), prog = questProgress(s, r.id, q);
      const c = this.add.container(820, y + 50);
      c.add(cardShape(this, 760, 96, 20, st === 'ready' ? C.leafSoft : C.surface, C.line, { strokeW: 2 }));
      c.add(text(this, -360, -26, `${q.title}　${STATUS[st]}`, 22, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
      c.add(text(this, -360, 6, q.desc, 15, { color: C.muted, align: 'left', wrap: 540 }).setOrigin(0, 0.5));
      c.add(text(this, -360, 34, (st === 'active' || st === 'ready' ? `进度 ${prog}/${q.goal.n}　` : '') + '奖励：' + rewardText(q.reward), 15, { color: C.leaf, align: 'left', wrap: 540 }).setOrigin(0, 0.5));
      if (st === 'available') c.add(new Button(this, 300, 0, { label: '接受', w: 120, h: 56, size: 22, onClick: () => { acceptQuest(s, r.id, q.id); commit(); toast(this, '接下了任务：' + q.title, 'ok'); this.scene.restart(d); } }));
      if (st === 'ready') c.add(new Button(this, 300, 0, { label: '交任务', w: 120, h: 56, size: 22, pulse: true, onClick: () => { const g = turnIn(s, r.id, q.id, rng); commit(); toast(this, '完成！' + gainsText(g), 'ok'); this.scene.restart(d); } }));
      y += 108;
    }
    // shop
    if (n.shop.length) {
      text(this, 440, y + 10, '商店（金币 🪙 或 学识积分 📖，点一行看详情）', 24, { display: true, align: 'left' }).setOrigin(0, 0.5); y += 50;
      n.shop.forEach((entry, i) => {
        const p = priceOf(entry);
        const isEq = entry.startsWith('equip:');
        const def = isEq ? G().common.equipment[entry.slice(6)] : G().common.items[entry];
        const yy = y + i * (n.shop.length > 7 ? 58 : 66);
        const c = this.add.container(820, yy + 26);
        c.add(cardShape(this, 760, n.shop.length > 7 ? 54 : 60, 16, C.surface, isEq ? qualityColor('white') : C.line, { strokeW: 2 }));
        c.add(isEq ? equipArt(this, -345, 0, entry.slice(6), 36) : art(this, -345, 0, def.emoji, 36));
        c.add(text(this, -315, -11, def.name + (isEq ? '' : `（有 ${itemCount(entry)}）`), 18, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
        const [rlo, rhi] = G().common.config.equipRoll;
        const desc = isEq ? `Lv${G().common.equipment[entry.slice(6)].level} 可穿 · ${statText(G().common.equipment[entry.slice(6)].stats)}（每件 ${Math.round(rlo * 100)}%–${Math.round(rhi * 100)}% 浮动）` : G().common.items[entry].desc;
        c.add(text(this, -315, 13, desc, 13, { color: C.muted, align: 'left', wrap: 480 }).setOrigin(0, 0.5));
        if (p.gold) c.add(new Button(this, p.points ? 205 : 315, 0, { label: `🪙${p.gold}`, kind: 'alt', w: 100, h: 44, size: 17, onClick: () => this.buy(entry, 'gold', d) }));
        if (p.points) c.add(new Button(this, 315, 0, { label: `📖${p.points}`, kind: 'alt', w: 100, h: 44, size: 17, onClick: () => this.buy(entry, 'points', d) }));
        // tap the row (not the price buttons): the real numbers
        c.setSize(760, 54).setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
          if (ptr.x - 820 > 150) return;
          if (isEq) { void showEquipCard(this, s, { uid: '', base: entry.slice(6), quality: 'white', enhance: 0, affixes: [] }, '商店卖的是白色、没有附加属性的基础款。上面是标准数值，买到的每一件基础属性都会上下浮动。'); return; }
          void showInfo(this, `${def.emoji} ${def.name}`, itemText(s, G().common.items[entry], itemCount(entry)));
        });
      });
    }
    if (!quests.length && !n.shop.length) text(this, 820, 300, `${n.name}：今天天气真好呀。`, 24, { color: C.muted });
  }
  private buy(entry: string, cur: 'gold' | 'points', d: { npc: string }) {
    const r = buy(S(), entry, cur, rng);
    if (!r.ok) { toast(this, r.why, 'bad'); return; }
    commit(); sfx.coin(); toast(this, '买到了！', 'ok'); this.scene.restart(d);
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
