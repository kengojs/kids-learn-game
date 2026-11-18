/* Forge: enhance (rate shown; a failure never breaks the piece: up to +enhanceSafeLevel nothing is lost, above it
   the piece drops a level), reroll (lock affixes, each lock doubles the cost), synthesis (3 → 1 of the next quality,
   or shards → 1 of the same quality; a pop-up shows what was made) and salvage (a piece → shards).
   The list on the left filters by quality and slot, and scrolls (drag or wheel); clicking a piece keeps the place. */
import Phaser from 'phaser';
import { equipArt } from '../ui/actor';
import { C, W, Button, text, cardShape } from '../ui/kit';
import { flash, confetti } from '../ui/fx';
import { enter, topBar, toast, dialog, scrollList, qualityColor, qualityName } from './common';
import { showEquipCard } from '../ui/equipcard';
import { equipName } from './Hero';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, commit, itemCount } from '../core/progress/save';
import { equipStats } from '../core/stats/stats';
import { forgeUnlocked, enhance, enhanceRate, enhanceCost, failLevel, reroll, rerollCost, synthCheck, synthesize, synthesizeShards, shardSynthCost, synthLost, salvage, shardsFor, QUALITIES } from '../core/forge/forge';
import { rng } from '../app';
import type { Quality, Slot } from '../core/data/types';

type Tab = 'enhance' | 'reroll' | 'synth' | 'salvage';
const SLOT_ZH: Record<Slot, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc: '饰品' };

export class ForgeScene extends Phaser.Scene {
  constructor() { super('Forge'); }
  private sel: string | null = null;
  private picks: string[] = [];
  create(d: { tab?: Tab; sel?: string | null; picks?: string[]; scroll?: number; qf?: Quality | ''; sf?: Slot | '' } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), tab = d.tab ?? 'enhance';
    this.sel = d.sel ?? null; this.picks = d.picks ?? [];
    if (!forgeUnlocked(s)) {
      text(this, W / 2, 330, `🔒 冒险等级达到 ${cfg().forgeUnlockLevel} 级后，铁匠大熊会教你强化、洗练和合成。`, 26, { wrap: 900 });
      text(this, W / 2, 400, `你现在 ${s.adventure.level} 级。`, 22, { color: C.muted });
      return;
    }
    (['enhance', 'reroll', 'synth', 'salvage'] as Tab[]).forEach((t, i) => new Button(this, W / 2 + (i - 1.5) * 200, 112, { label: { enhance: '🔨 强化', reroll: '💠 洗练', synth: '⚗️ 合成', salvage: '🧩 分解' }[t], kind: t === tab ? 'go' : 'alt', w: 180, h: 54, onClick: () => this.scene.restart({ tab: t }) }));
    // filters: quality and slot (two rows of chips over the list); '' = all
    const qf = d.qf ?? '', sf = d.sf ?? '';
    const list = s.inventory.equipment.filter(e => (!qf || e.quality === qf) && (!sf || G().common.equipment[e.base].slot === sf));
    let lister: { offset: () => number } | null = null;
    const restart = (extra: object = {}) => this.scene.restart({ tab, sel: this.sel, picks: this.picks, qf, sf, scroll: lister?.offset() ?? 0, ...extra });
    ([['', '全部'], ...QUALITIES.map(q => [q, qualityName(q)])] as [Quality | '', string][]).forEach(([q, label], i) => new Button(this, 300 + (i - 3) * 74, 170, {
      label, kind: q === qf ? 'go' : 'alt', w: 68, h: 40, size: 16, onClick: () => restart({ qf: q, scroll: 0 }) }));
    ([['', '全部'], ...(Object.keys(SLOT_ZH) as Slot[]).map(sl => [sl, SLOT_ZH[sl]])] as [Slot | '', string][]).forEach(([sl, label], i) => new Button(this, 300 + (i - 3) * 74, 218, {
      label, kind: sl === sf ? 'go' : 'alt', w: 68, h: 40, size: 16, onClick: () => restart({ sf: sl, scroll: 0 }) }));
    // item list on the left: clicking a piece keeps the scroll place
    lister = scrollList(this, list, { x: 30, y: 244, w: 552, h: 520 }, (e, i, layer) => {
      const picked = tab === 'synth' ? this.picks.includes(e.uid) : this.sel === e.uid;
      const y = 285 + i * 86;
      const c = this.add.container(300, y, [cardShape(this, 520, 76, 18, picked ? C.goldSoft : C.surface, qualityColor(e.quality), { strokeW: 3 }), equipArt(this, -220, 0, e.base, 40),
        text(this, -185, -12, `${equipName(e)}（${qualityName(e.quality)}）`, 19, { weight: 800, align: 'left', color: qualityColor(e.quality) }).setOrigin(0, 0.5),
        text(this, -185, 14, statText(equipStats(e)), 13, { color: C.muted, align: 'left', wrap: 400 }).setOrigin(0, 0.5)]);
      c.setSize(520, 76).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (tab === 'synth') { this.picks = this.picks.includes(e.uid) ? this.picks.filter(x => x !== e.uid) : [...this.picks, e.uid].slice(-3); }
        else this.sel = e.uid;
        restart();
      });
      layer.add(c);
    }, { start: d.scroll ?? 0 });
    if (!list.length) text(this, 300, 360, s.inventory.equipment.length ? '没有符合筛选的装备' : '背包里还没有装备', 22, { color: C.muted });
    const R = this.add.container(940, 420);
    R.add(cardShape(this, 620, 560, 30, C.surface, C.line, { strokeW: 3 }));
    const e = list.find(x => x.uid === this.sel);

    if (tab === 'enhance') {
      if (!e) { R.add(text(this, 0, 0, '← 先选一件装备', 26, { color: C.muted })); return; }
      const target = e.enhance + 1, rate = enhanceRate(target), cost = enhanceCost(e);
      R.add([equipArt(this, 0, -210, e.base, 80), text(this, 0, -140, `${equipName(e)} → +${target}`, 30, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -85, `成功率 ${Math.round(rate * 100)}%`, 44, { display: true, color: rate >= 0.7 ? C.leaf : rate >= 0.3 ? C.sunShade : C.coral }),
        text(this, 0, -35, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　🪨 强化石 ×${cost.stones}（有 ${itemCount('forge_stone')}）`, 18),
        text(this, 0, 10, failLevel(e.enhance) < e.enhance ? `失败会掉回 +${failLevel(e.enhance)}（装备不会碎）` : '失败也不会掉级，只用掉金币和强化石', 18, { color: failLevel(e.enhance) < e.enhance ? C.coral : C.leaf, wrap: 560, weight: 800 }),
        text(this, 0, 50, `+${cfg().enhanceSafeLevel} 以内失败不掉级；更高的失败掉 ${cfg().enhanceFailDrop} 级。装备永远不会碎。`, 14, { color: C.muted, wrap: 560 })]);
      R.add(new Button(this, 0, 170, { label: '🔨 强化', w: 260, h: 76, onClick: async () => {
        if (rate < 1 && failLevel(e.enhance) < e.enhance) { const k = await dialog(this, `成功率 ${Math.round(rate * 100)}%，失败会掉回 +${failLevel(e.enhance)}。确定强化吗？`, ['强化', '算了']); if (k !== 0) return; }
        const r = enhance(s, e.uid, rng);
        if (!r.ok) { toast(this, r.why, 'bad'); return; }
        commit();
        if (r.result === 'success') { confetti(this); toast(this, `强化成功！+${r.level}`, 'ok'); }
        else if (r.result === 'kept') toast(this, `没成功……等级没变，还是 +${r.level}`, 'info');
        else { flash(this); toast(this, `失败了，掉回 +${r.level}`, 'bad'); }
        restart();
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
      R.add(text(this, 0, -160, `失败会失去其中 ${synthLost()} 件，其余的还给你。`, 15, { color: C.coral }));
      R.add(new Button(this, 0, -100, { label: '⚗️ 合成', kind: chk.ok ? 'go' : 'ghost', w: 240, h: 64, onClick: async () => {
        const r = synthesize(s, this.picks, rng);
        if (!r.ok) { toast(this, r.why!, 'bad'); return; }
        commit();
        if (r.success) { confetti(this); await showEquipCard(this, s, r.item!, `⚗️ 合成成功！得到 ${equipName(r.item!)}（${qualityName(r.item!.quality)}色 · ${SLOT_ZH[G().common.equipment[r.item!.base].slot]}）`); }
        else toast(this, `合成失败，失去了 ${r.lost} 件`, 'bad');
        restart({ picks: [] });
      } }));
      // from shards
      R.add(text(this, 0, -20, '用碎片合成：做出同品质的装备，一定成功（碎片来自「分解」）', 18, { weight: 800 }));
      const qs = QUALITIES.filter(q => itemCount('shard_' + q) > 0);
      if (!qs.length) R.add(text(this, 0, 20, '还没有碎片', 16, { color: C.muted }));
      qs.slice(0, 3).forEach((q, i) => {
        const need = shardSynthCost(q), y = 25 + i * 84;
        R.add(text(this, 0, y, `${qualityName(q)}色碎片 ${itemCount('shard_' + q)} / ${need} → 1 件${qualityName(q)}色装备　选部位：`, 16, { weight: 800, color: itemCount('shard_' + q) >= need ? C.ink : C.muted }));
        (Object.keys(SLOT_ZH) as Slot[]).forEach((slot, j) => R.add(new Button(this, (j - 2.5) * 92, y + 38, { label: SLOT_ZH[slot], kind: 'alt', w: 84, h: 42, size: 16, onClick: async () => {
          const r = synthesizeShards(s, q, slot, rng);
          if (!r.ok) { toast(this, r.why!, 'bad'); return; }
          commit();
          if (r.success) { confetti(this); await showEquipCard(this, s, r.item!, `⚗️ 合成成功！${qualityName(q)}色碎片 ×${need} 变成了 ${equipName(r.item!)}（${qualityName(r.item!.quality)}色 · ${SLOT_ZH[slot]}）`); }
          restart();
        } })));
      });
    }

    if (tab === 'salvage') {
      if (!e) { R.add(text(this, 0, 0, '← 选一件不要的装备', 26, { color: C.muted })); return; }
      const worn = Object.values(s.inventory.equipped).includes(e.uid), n = shardsFor(e);
      R.add([equipArt(this, 0, -170, e.base, 80), text(this, 0, -100, `${equipName(e)}（${qualityName(e.quality)}）`, 28, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -40, `分解后得到 ${qualityName(e.quality)}色碎片 ×${n}`, 24, { weight: 800 }),
        text(this, 0, 0, '碎片可以在「合成」里换一件同品质的装备。分解后装备就没有了。', 15, { color: C.muted, wrap: 560 })]);
      R.add(new Button(this, 0, 120, { label: worn ? '穿着的不能分解' : '🧩 分解', kind: worn ? 'ghost' : 'go', w: 280, h: 72, onClick: async () => {
        if ((await dialog(this, `把「${equipName(e)}」分解成 ${n} 个碎片吗？`, ['分解', '算了'])) !== 0) return;
        const r = salvage(s, e.uid);
        if (!r.ok) { toast(this, r.why, 'bad'); return; }
        commit(); toast(this, `得到 ${qualityName(r.quality)}色碎片 ×${r.shards}`, 'ok'); restart({ sel: null });
      } }));
    }
  }
}
