/* Forge: enhance (rate shown, failure breaks the item unless a guard gem covers it), reroll (lock affixes,
   each lock doubles the cost) and synthesis (3 → 1 of the next quality, or from shards). */
import Phaser from 'phaser';
import { equipArt } from '../ui/actor';
import { C, W, Button, text, cardShape } from '../ui/kit';
import { flash, confetti } from '../ui/fx';
import { enter, topBar, toast, dialog, paged, qualityColor, qualityName } from './common';
import { equipName } from './Hero';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, commit, itemCount } from '../core/progress/save';
import { equipStats } from '../core/stats/stats';
import { forgeUnlocked, enhance, enhanceRate, enhanceCost, gemCovers, reroll, rerollCost, synthCheck, synthesize, synthesizeShards, shardSynthCost, QUALITIES } from '../core/forge/forge';
import { rng } from '../app';
import type { Slot } from '../core/data/types';

type Tab = 'enhance' | 'reroll' | 'synth';
const SLOT_ZH: Record<Slot, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc: '饰品' };

export class ForgeScene extends Phaser.Scene {
  constructor() { super('Forge'); }
  private sel: string | null = null;
  private picks: string[] = [];
  private gem: string | null = null;
  create(d: { tab?: Tab; sel?: string | null; picks?: string[]; gem?: string | null } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), tab = d.tab ?? 'enhance';
    this.sel = d.sel ?? null; this.picks = d.picks ?? []; this.gem = d.gem ?? null;
    if (!forgeUnlocked(s)) {
      text(this, W / 2, 330, `🔒 冒险等级达到 ${cfg().forgeUnlockLevel} 级后，铁匠大熊会教你强化、洗练和合成。`, 26, { wrap: 900 });
      text(this, W / 2, 400, `你现在 ${s.adventure.level} 级。`, 22, { color: C.muted });
      return;
    }
    (['enhance', 'reroll', 'synth'] as Tab[]).forEach((t, i) => new Button(this, W / 2 + (i - 1) * 220, 112, { label: { enhance: '🔨 强化', reroll: '💠 洗练', synth: '⚗️ 合成' }[t], kind: t === tab ? 'go' : 'alt', w: 200, h: 54, onClick: () => this.scene.restart({ tab: t }) }));
    const list = s.inventory.equipment;
    const restart = (extra: object = {}) => this.scene.restart({ tab, sel: this.sel, picks: this.picks, gem: this.gem, ...extra });
    // item list on the left
    paged(this, list, 6, (e, i, layer) => {
      const picked = tab === 'synth' ? this.picks.includes(e.uid) : this.sel === e.uid;
      const y = 200 + i * 86;
      const c = this.add.container(300, y, [cardShape(this, 520, 76, 18, picked ? C.goldSoft : C.surface, qualityColor(e.quality), { strokeW: 3 }), equipArt(this, -220, 0, e.base, 40),
        text(this, -185, -12, `${equipName(e)}（${qualityName(e.quality)}）`, 19, { weight: 800, align: 'left', color: qualityColor(e.quality) }).setOrigin(0, 0.5),
        text(this, -185, 14, statText(equipStats(e)), 13, { color: C.muted, align: 'left', wrap: 400 }).setOrigin(0, 0.5)]);
      c.setSize(520, 76).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (tab === 'synth') { this.picks = this.picks.includes(e.uid) ? this.picks.filter(x => x !== e.uid) : [...this.picks, e.uid].slice(-3); }
        else this.sel = e.uid;
        restart();
      });
      layer.add(c);
    }, 750);
    if (!list.length) text(this, 300, 300, '背包里还没有装备', 22, { color: C.muted });
    const R = this.add.container(940, 420);
    R.add(cardShape(this, 620, 560, 30, C.surface, C.line, { strokeW: 3 }));
    const e = list.find(x => x.uid === this.sel);

    if (tab === 'enhance') {
      if (!e) { R.add(text(this, 0, 0, '← 先选一件装备', 26, { color: C.muted })); return; }
      const target = e.enhance + 1, rate = enhanceRate(target), cost = enhanceCost(e);
      R.add([equipArt(this, 0, -210, e.base, 80), text(this, 0, -140, `${equipName(e)} → +${target}`, 30, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -85, `成功率 ${Math.round(rate * 100)}%`, 44, { display: true, color: rate >= 0.7 ? C.leaf : rate >= 0.3 ? C.sunShade : C.coral }),
        text(this, 0, -35, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　🪨 强化石 ×${cost.stones}（有 ${itemCount('forge_stone')}）`, 18),
        text(this, 0, -5, '失败会碎成合成材料，没有保底。放保护宝石：失败时不碎（宝石用掉）。', 15, { color: C.coral, wrap: 560 })]);
      const gems = G().common.gems.filter(g => itemCount(g.id) > 0);
      const opts = [null, ...gems.map(g => g.id)];
      opts.forEach((g, i) => {
        const it = g ? G().common.items[g] : null, covers = gemCovers(g, target);
        R.add(new Button(this, (i - (opts.length - 1) / 2) * 140, 60, { label: it ? `${it.emoji}×${itemCount(g!)}` : '不用宝石', kind: this.gem === g ? 'go' : 'alt', w: 130, h: 50, size: 17, onClick: () => { this.gem = g; restart(); } }));
        if (g) R.add(text(this, (i - (opts.length - 1) / 2) * 140, 95, covers ? `保护到+${G().common.gems.find(x => x.id === g)!.protectTo > 999 ? '∞' : G().common.gems.find(x => x.id === g)!.protectTo}` : '保护不到', 13, { color: covers ? C.leaf : C.muted }));
      });
      if (!gems.length) R.add(text(this, 0, 95, '没有保护宝石（杂货婶婶那里能用金币或学识积分买）', 14, { color: C.muted }));
      R.add(new Button(this, 0, 190, { label: '🔨 强化', w: 260, h: 76, onClick: async () => {
        if (rate < 1 && !gemCovers(this.gem, target)) { const k = await dialog(this, `成功率 ${Math.round(rate * 100)}%，失败装备会碎掉。确定强化吗？`, ['强化', '算了']); if (k !== 0) return; }
        const r = enhance(s, e.uid, this.gem, rng);
        if (!r.ok) { toast(this, r.why, 'bad'); return; }
        commit();
        if (r.result === 'success') { confetti(this); toast(this, `强化成功！+${r.level}`, 'ok'); restart(); }
        else if (r.result === 'protected') { toast(this, '失败了……保护宝石保住了装备', 'info'); this.gem = null; restart(); }
        else { flash(this); toast(this, `装备碎了，得到 ${r.shards} 个碎片`, 'bad'); restart({ sel: null }); }
      } }));
    }

    if (tab === 'reroll') {
      if (!e) { R.add(text(this, 0, 0, '← 先选一件装备', 26, { color: C.muted })); return; }
      R.add(text(this, 0, -230, `${equipName(e)} 的词条`, 28, { display: true, color: qualityColor(e.quality) }));
      if (!e.affixes.length) R.add(text(this, 0, -150, '白色装备没有词条。绿色以上才有。', 20, { color: C.muted }));
      e.affixes.forEach((a, i) => {
        R.add(text(this, -120, -170 + i * 60, statText({ [a.attr]: a.value }), 22, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
        R.add(new Button(this, 200, -170 + i * 60, { label: a.locked ? '🔒 已锁' : '🔓 锁住', kind: a.locked ? 'go' : 'alt', w: 120, h: 46, size: 17, onClick: () => { a.locked = !a.locked; commit(); restart(); } }));
      });
      const cost = rerollCost(e);
      R.add(text(this, 0, 130, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　💠 洗练石 ×${cost.stones}（有 ${itemCount('reroll_stone')}）\n每锁一条，消耗翻倍`, 17));
      R.add(new Button(this, 0, 210, { label: '💠 洗练', w: 260, h: 72, onClick: () => { const r = reroll(s, e.uid, rng); if (!r.ok) toast(this, r.why!, 'bad'); else { commit(); toast(this, '洗练完成', 'ok'); restart(); } } }));
    }

    if (tab === 'synth') {
      R.add(text(this, 0, -240, '3 件同部位、同品质 → 1 件高一品质的随机装备', 19, { weight: 800 }));
      const chk = synthCheck(s, this.picks);
      R.add(text(this, 0, -195, `已选 ${this.picks.length} / 3` + (chk.ok ? `　成功率 ${Math.round(chk.rate * 100)}%` : this.picks.length === 3 ? `　${chk.why}` : ''), 22, { color: chk.ok ? C.leaf : C.muted, weight: 800 }));
      R.add(text(this, 0, -160, '失败会失去其中 1 件，另外 2 件还给你。', 15, { color: C.coral }));
      R.add(new Button(this, 0, -100, { label: '⚗️ 合成', kind: chk.ok ? 'go' : 'ghost', w: 240, h: 64, onClick: () => {
        const r = synthesize(s, this.picks, rng);
        if (!r.ok) { toast(this, r.why!, 'bad'); return; }
        commit();
        if (r.success) { confetti(this); toast(this, `合成成功：${equipName(r.item!)}（${qualityName(r.item!.quality)}）`, 'ok'); }
        else toast(this, '合成失败，失去了 1 件', 'bad');
        restart({ picks: [] });
      } }));
      // from shards
      R.add(text(this, 0, -20, '用碎片合成（装备碎掉得到的材料）', 19, { weight: 800 }));
      const qs = QUALITIES.filter(q => G().common.synthRates[q] !== undefined && itemCount('shard_' + q) > 0);
      if (!qs.length) R.add(text(this, 0, 20, '还没有碎片', 16, { color: C.muted }));
      qs.slice(0, 3).forEach((q, i) => {
        const need = shardSynthCost(q);
        R.add(text(this, -280, 30 + i * 80, `${qualityName(q)}色碎片 ${itemCount('shard_' + q)} / ${need}　成功率 ${Math.round(G().common.synthRates[q] * 100)}%`, 16, { align: 'left' }).setOrigin(0, 0.5));
        (['weapon', 'body', 'acc'] as Slot[]).forEach((slot, j) => R.add(new Button(this, 60 + j * 85, 30 + i * 80, { label: SLOT_ZH[slot], kind: 'alt', w: 80, h: 44, size: 16, onClick: () => {
          const r = synthesizeShards(s, q, slot, rng);
          if (!r.ok) { toast(this, r.why!, 'bad'); return; }
          commit(); toast(this, r.success ? `合成成功：${equipName(r.item!)}` : `失败，损失 ${r.lost} 个碎片`, r.success ? 'ok' : 'bad'); restart();
        } })));
      });
    }
  }
}
