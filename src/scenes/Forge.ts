/* Forge: enhance (rate shown; a failure never breaks the piece: up to +enhanceSafeLevel nothing is lost, above it
   the piece drops a level), reroll (lock affixes, each lock doubles the cost), synthesis (3 → 1 of the next quality,
   or shards → 1 of the same quality; a pop-up shows what was made) and salvage (a piece → shards).
   The list on the left filters by quality and slot, and scrolls (drag or wheel); clicking a piece keeps the place. */
import Phaser from 'phaser';
import { equipArt } from '../ui/actor';
import { gearFrame } from '../ui/gearframe';
import { C, W, Button, text, cardShape, art } from '../ui/kit';
import { flash, confetti } from '../ui/fx';
import { enter, topBar, toast, dialog, scrollList, qualityColor, qualityLabel, qualityName, tryAct } from './common';
import { showEquipCard } from '../ui/equipcard';
import { synthFx } from '../ui/synthfx';
import { equipName } from './Hero';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, itemCount, type EquipInstance } from '../core/progress/save';
import { equipStats } from '../core/stats/stats';
import { featureOpen, featureLockText } from '../core/progress/features';
import { forgeUnlocked, enhanceRate, enhanceCost, failLevel, rerollCost, synthCheck, synthLost, synthShardsFor, shardsFor, QUALITIES } from '../core/forge/forge';
import type { Quality, Slot } from '../core/data/types';

type Tab = 'enhance' | 'reroll' | 'synth' | 'salvage' | 'socket';
const SLOT_ZH: Record<Slot, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc: '饰品' };

export class ForgeScene extends Phaser.Scene {
  constructor() { super('Forge'); }
  private sel: string | null = null;
  private picks: string[] = [];
  create(d: { tab?: Tab; sel?: string | null; picks?: string[]; scroll?: number; qf?: Quality | ''; sf?: Slot | ''; msg?: string } = {}) {
    enter(this);
    if (d.msg) { toast(this, d.msg, 'ok'); d.msg = undefined; }
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), tab = d.tab === 'socket' && !featureOpen(s, 'socket') ? 'enhance' : d.tab ?? 'enhance';
    this.sel = d.sel ?? null; this.picks = d.picks ?? [];
    if (!forgeUnlocked(s)) {
      text(this, W / 2, 330, `🔒 ${featureLockText('forge')}。`, 26, { wrap: 900 });
      return;
    }
    // 💎 镶嵌 opens one book after the rest of the forge (GDD §2.4); a closed tab is not shown
    const tabs = (['enhance', 'reroll', 'synth', 'salvage', 'socket'] as Tab[]).filter(t => t !== 'socket' || featureOpen(s, 'socket'));
    tabs.forEach((t, i) => new Button(this, W / 2 + (i - (tabs.length - 1) / 2) * 176, 112, { label: { enhance: '🔨 强化', reroll: '💠 洗练', synth: '⚗️ 合成', salvage: '🧩 分解', socket: '💎 镶嵌' }[t], kind: t === tab ? 'go' : 'alt', w: 160, h: 54, onClick: () => this.scene.restart({ tab: t }) }));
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
      const c = this.add.container(300, y, [gearFrame(this, e.quality, 520, 76, { k: 1, ...(picked ? { fill: C.goldSoft } : {}) }), equipArt(this, -220, 0, e, 40),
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
      R.add([gearFrame(this, e.quality, 104, 104, { k: 1, fx: 'full' }).setPosition(0, -210), equipArt(this, 0, -210, e, 80), text(this, 0, -140, `${equipName(e)} → +${target}`, 30, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -85, `成功率 ${Math.round(rate * 100)}%`, 44, { display: true, color: rate >= 0.7 ? C.leaf : rate >= 0.3 ? C.sunShade : C.coral }),
        text(this, 0, -35, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　🪨 强化石 ×${cost.stones}（有 ${itemCount('forge_stone')}）`, 18),
        text(this, 0, 10, failLevel(e.enhance) < e.enhance ? `失败会掉回 +${failLevel(e.enhance)}（装备不会碎）` : '失败也不会掉级，只用掉金币和强化石', 18, { color: failLevel(e.enhance) < e.enhance ? C.coral : C.leaf, wrap: 560, weight: 800 }),
        text(this, 0, 50, `+${cfg().enhanceSafeLevel} 以内失败不掉级；更高的失败掉 ${cfg().enhanceFailDrop} 级。装备永远不会碎。`, 14, { color: C.muted, wrap: 560 })]);
      R.add(new Button(this, 0, 170, { label: '🔨 强化', w: 260, h: 76, onClick: async () => {
        if (rate < 1 && failLevel(e.enhance) < e.enhance) { const k = await dialog(this, `成功率 ${Math.round(rate * 100)}%，失败会掉回 +${failLevel(e.enhance)}。确定强化吗？`, ['强化', '算了']); if (k !== 0) return; }
        const r = await tryAct<{ result: 'success' | 'kept' | 'dropped'; level: number }>(this, 'forge.enhance', { uid: e.uid });
        if (!r) return;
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
        R.add(new Button(this, 200, -170 + i * 60, { label: a.locked ? '🔒 已锁' : '🔓 锁住', kind: a.locked ? 'go' : 'alt', w: 120, h: 46, size: 17, onClick: async () => { if (await tryAct(this, 'forge.lock', { uid: e.uid, index: i, locked: !a.locked })) restart(); } }));
      });
      const cost = rerollCost(e);
      R.add(text(this, 0, 130, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　💠 洗练石 ×${cost.stones}（有 ${itemCount('reroll_stone')}）\n每锁一条，消耗翻倍`, 17));
      R.add(new Button(this, 0, 210, { label: '💠 洗练', w: 260, h: 72, onClick: async () => { if (await tryAct(this, 'forge.reroll', { uid: e.uid })) { toast(this, '洗练完成', 'ok'); restart(); } } }));
    }

    if (tab === 'synth') {
      R.add(text(this, 0, -240, '3 件同部位、同品质 + 同色碎片 → 1 件高一品质的装备', 19, { weight: 800 }));
      const chk = synthCheck(s, this.picks);
      R.add(text(this, 0, -195, `已选 ${this.picks.length} / 3` + (chk.ok ? `　要 ${chk.shards} 个碎片　成功率 ${Math.round(chk.rate * 100)}%` : this.picks.length === 3 ? `　${chk.why}` : ''), 22, { color: chk.ok ? C.leaf : C.muted, weight: 800 }));
      R.add(text(this, 0, -160, `做出来的装备不会比放进去的 3 件好（按 3 件的平均等级）。失败会失去其中 ${synthLost()} 件，碎片也会用掉。`, 15, { color: C.coral, wrap: 600 }));
      R.add(new Button(this, 0, -100, { label: '⚗️ 合成', kind: chk.ok ? 'go' : 'ghost', w: 240, h: 64, onClick: async () => {
        if (!chk.ok) { toast(this, this.picks.length === 3 ? chk.why! : '先选 3 件装备', 'bad'); return; }
        const pieces = this.picks.map(uid => s.inventory.equipment.find(x => x.uid === uid)).filter((x): x is EquipInstance => !!x).map(x => ({ ...x }));
        const r = await tryAct<{ success: boolean; item?: EquipInstance; lost?: number }>(this, 'forge.synthesize', { uids: this.picks });
        if (!r) return;
        let msg = '';
        // 合成特效 (2026-12-12): the pieces spin into a magic circle; success = light pillar, failure = smoke and broken bits
        await synthFx(this, pieces, r.success ? { success: true, made: r.item!.quality, name: `${equipName(r.item!)}（${qualityLabel(r.item!.quality)}）` } : { success: false, lost: r.lost ?? 1 });
        if (r.success) { confetti(this); if (await showEquipCard(this, s, r.item!, `⚗️ 合成成功！得到 ${equipName(r.item!)}（${qualityLabel(r.item!.quality)} · ${SLOT_ZH[G().common.equipment[r.item!.base].slot]}）`, { quiet: true })) msg = `穿上了 ${equipName(r.item!)}`; }
        else toast(this, `合成失败，失去了 ${r.lost} 件`, 'bad');
        restart({ picks: [], msg });
      } }));
      R.add(text(this, 0, -20, '碎片：' + QUALITIES.map(q => `${qualityName(q)} ${itemCount('shard_' + q)}`).join('　'), 17, { weight: 800, color: C.muted }));
      R.add(text(this, 0, 20, `要几个碎片看 3 件的平均等级：${[1, 8, 16].map(l => `${l} 级 ${synthShardsFor([l])} 个`).join('、')}……碎片来自「分解」，颜色越好、等级越高分得越多。`, 15, { color: C.muted, wrap: 600 }));
    }

    if (tab === 'salvage') {
      if (!e) { R.add(text(this, 0, 0, '← 选一件不要的装备', 26, { color: C.muted })); return; }
      const worn = Object.values(s.inventory.equipped).includes(e.uid), n = shardsFor(e);
      R.add([gearFrame(this, e.quality, 104, 104, { k: 1, fx: 'full' }).setPosition(0, -170), equipArt(this, 0, -170, e, 80), text(this, 0, -100, `${equipName(e)}（${qualityName(e.quality)}）`, 28, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -40, `分解后得到 ${qualityLabel(e.quality)}碎片 ×${n}`, 24, { weight: 800 }),
        text(this, 0, 0, `等级每 ${cfg().salvageLevelStep} 级多 1 个，颜色越好翻得越多（${qualityLabel(e.quality)} ×${cfg().salvageQualityMul[e.quality] ?? 1}）。合成同色装备时要用。分解后装备就没有了。`, 15, { color: C.muted, wrap: 560 })]);
      R.add(new Button(this, 0, 120, { label: worn ? '穿着的不能分解' : '🧩 分解', kind: worn ? 'ghost' : 'go', w: 280, h: 72, onClick: async () => {
        if ((await dialog(this, `把「${equipName(e)}」分解成 ${n} 个碎片吗？`, ['分解', '算了'])) !== 0) return;
        const r = await tryAct<{ quality: Quality; shards: number }>(this, 'forge.salvage', { uid: e.uid });
        if (!r) return;
        toast(this, `得到 ${qualityLabel(r.quality)}碎片 ×${r.shards}`, 'ok'); restart({ sel: null });
      } }));
    }

    if (tab === 'socket') {
      if (!e) { R.add(text(this, 0, -120, '← 先选一件装备，再镶嵌或拆下宝石', 24, { color: C.muted })); }
      else {
        R.add([gearFrame(this, e.quality, 96, 96, { k: 1, fx: 'full' }).setPosition(0, -220), equipArt(this, 0, -220, e, 72), text(this, 0, -158, equipName(e), 25, { display: true, color: qualityColor(e.quality) })]);
        const slots = e.sockets ?? [];
        if (!slots.length) R.add(text(this, 0, -80, '这件装备没有宝石孔。', 21, { color: C.muted }));
        slots.forEach((gemId, i) => {
          const gem = gemId ? G().common.gems[gemId] : undefined;
          const y = -100 + i * 78;
          if (gemId) R.add(art(this, -280, y, 'gem:' + gemId, 44));
          R.add(text(this, -250, y, `孔 ${i+1}：${gem?.name ?? '空孔'}`, 18, { align: 'left', color: gem ? C.leaf : C.muted }).setOrigin(0, 0.5));
          if (gemId) R.add(new Button(this, 180, y, { label: '拆下（不损坏）', kind: 'alt', w: 180, h: 48, size: 15, onClick: async () => { if (await tryAct(this, 'gem.remove', { uid: e.uid, socket: i })) restart(); } }));
          else {
            // the child picks which gem: the best grade of each kind in the bag (at most 4 buttons in the dialog)
            const owned = Object.values(G().common.gems).filter(g => itemCount(g.id) > 0).sort((a, b) => b.level - a.level);
            const choices = owned.filter((g, k) => owned.findIndex(x => x.id.replace(/_\d+$/, '') === g.id.replace(/_\d+$/, '')) === k).slice(0, 4);
            R.add(new Button(this, 180, y, { label: choices.length ? '💎 镶入宝石' : '没有宝石', kind: choices.length ? 'go' : 'ghost', w: 200, h: 48, size: 15, onClick: async () => {
              if (!choices.length) return;
              const desc = (id: string) => statText(G().common.gems[id].stats);
              const pick = await dialog(this, `镶进孔 ${i + 1} 的是哪一颗？\n` + choices.map(g => `${g.name}：${desc(g.id)}`).join('\n'), [...choices.map(g => g.name), '算了']);
              if (pick < 0 || pick >= choices.length) return;
              if (await tryAct(this, 'gem.socket', { uid: e.uid, socket: i, gemId: choices[pick].id })) restart();
            } }));
          }
        });
      }
      const gemIds = Object.keys(G().common.gems).filter(id => itemCount(id) > 0);
      R.add(text(this, 0, 135, gemIds.length ? `背包宝石：${gemIds.map(id => `${G().common.gems[id].name} ×${itemCount(id)}`).join('　')}` : '背包里还没有宝石', 15, { color: C.muted, wrap: 560 }));
      const mergeId = gemIds.find(id => itemCount(id) >= cfg().gemUpgradeCount && !!G().common.gems[`${id.replace(/_\d+$/, '')}_${G().common.gems[id].level + 1}`]);
      R.add(new Button(this, 0, 220, { label: mergeId ? `合成 ${G().common.gems[mergeId].name}（${cfg().gemUpgradeCount} 合 1）` : '集齐 3 颗同级宝石后可合成', kind: mergeId ? 'go' : 'ghost', w: 380, h: 58, size: 16, onClick: async () => {
        if (!mergeId) return;
        const r = await tryAct<{ gem: string }>(this, 'gem.merge', { gemId: mergeId });
        if (r) { toast(this, `合成了 ${G().common.gems[r.gem].name}`, 'ok'); restart(); }
      } }));
    }
  }
}
