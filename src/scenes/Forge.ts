/* Forge: enhance (rate shown; a failure never breaks the piece: up to +enhanceSafeLevel nothing is lost, above it
   the piece drops a level), reroll (equipment 3.0: wash the 洗练 lines; lock up to the colour's lockMax, each lock
   adds one share of the cost) and salvage (a green or better piece → 洗练石). Synthesis and shards are gone.
   The list on the left filters by quality and slot, and scrolls (drag or wheel); clicking a piece keeps the place. */
import Phaser from 'phaser';
import { equipArt } from '../ui/actor';
import { gearFrame } from '../ui/gearframe';
import { C, W, Button, text, cardShape, art } from '../ui/kit';
import { flash, confetti } from '../ui/fx';
import { enter, topBar, toast, dialog, scrollList, qualityColor, qualityName, tryAct } from './common';
import { equipName } from './Hero';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, itemCount } from '../core/progress/save';
import { equipStats, fmt, attr } from '../core/stats/stats';
import { featureOpen, featureLockText } from '../core/progress/features';
import { lineRange, forgeUnlocked, enhanceRate, enhanceCost, failLevel, rerollCost, stonesFor, lockCap, lineAttrsOf, QUALITIES } from '../core/forge/forge';
import type { Quality, Slot } from '../core/data/types';

type Tab = 'enhance' | 'reroll' | 'salvage' | 'socket';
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
    const tabs = (['enhance', 'reroll', 'salvage', 'socket'] as Tab[]).filter(t => t !== 'socket' || featureOpen(s, 'socket'));
    tabs.forEach((t, i) => new Button(this, W / 2 + (i - (tabs.length - 1) / 2) * 176, 112, { label: { enhance: '🔨 强化', reroll: '💠 洗练', salvage: '🧩 分解', socket: '💎 镶嵌' }[t], kind: t === tab ? 'go' : 'alt', w: 160, h: 54, onClick: () => this.scene.restart({ tab: t }) }));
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
      const picked = this.sel === e.uid;
      const y = 285 + i * 86;
      const c = this.add.container(300, y, [gearFrame(this, e.quality, 520, 76, { k: 1, ...(picked ? { fill: C.goldSoft } : {}) }), equipArt(this, -220, 0, e, 40),
        text(this, -185, -20, `${e.pendingRoll ? "待选择 · " : ""}${equipName(e)}（${qualityName(e.quality)}）`, 19, { weight: 800, align: 'left', color: qualityColor(e.quality) }).setOrigin(0, 0.5),
        // equipment 3.0 pieces carry more lines: at most two rows of stats, so they stay inside the row
        text(this, -185, -4, statText(equipStats(e)), 13, { color: C.muted, align: 'left', wrap: 440 }).setOrigin(0, 0).setMaxLines(2)]);
      c.setSize(520, 76).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.sel = e.uid;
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
      R.add(text(this, 0, -235, `${equipName(e)} 的洗练属性`, 28, { display: true, color: qualityColor(e.quality) }));
      const lines = e.rerolls ?? [], cap = lockCap(e.quality), locked = lines.filter(a => a.locked).length;
      R.add(text(this, 0, -195, lines.length ? `${qualityName(e.quality)}色：${lines.length} 条洗练，最多锁 ${cap} 条（已锁 ${locked}）` : '', 17, { color: C.muted, weight: 800 }));
      if (!lines.length) R.add(text(this, 0, -130, '白色装备没有洗练属性。绿色以上才有。\n（词条是掉落时定好的，不能洗。）', 20, { color: C.muted, wrap: 560 }));
      // its 方向线 (§3): the line's attributes come ×3 as often in a wash; rows of them are green
      const line = e.dir ? G().common.dirLines[e.dir.id] : undefined, own = lineAttrsOf(e);
      const fits = (k: string) => own.includes(k) || (k.startsWith('dmg_') && own.some(x => x.startsWith('dmg_')));
      if (line && lines.length) R.add(text(this, 0, -166, `方向线「${line.name}」：${own.map(k => attr(k)?.name ?? k).join('、')} 更容易洗出来（×${cfg().dirLine.rerollWeight}）`, 15, { color: C.leaf, weight: 800, wrap: 560 }));
      const range = (id: string, v: number) => {
        const [lo, hi] = lineRange(e, id);
        if (lo == null) return '';
        if (lo === hi) return '固定 ' + fmt(id, lo);
        const stars = Math.max(1, Math.min(5, 1 + Math.floor(5 * (v - lo) / (hi - lo))));
        return fmt(id, lo) + ' ～ ' + fmt(id, hi) + '   ' + '★'.repeat(stars);
      };
      if (e.pendingRoll) {
        R.add(text(this, 0, -126, '原属性                      →                     新属性', 19, { weight: 800 }));
        lines.forEach((old, i) => {
          const y = -85 + i * 57;
          [old, e.pendingRoll![i]].forEach((a, j) => {
            const x = j ? 144 : -144;
            R.add(text(this, x, y, (a.locked ? '🔒 ' : '') + statText({ [a.attr]: a.value }), 18, { color: fits(a.attr) ? C.leaf : C.ink }));
            R.add(text(this, x, y + 22, range(a.attr, a.value), 14, { color: C.muted }));
          });
        });
        R.add(text(this, 0, 150, '材料已消耗。离开后可回来继续选择。', 16, { color: C.muted }));
        [false, true].forEach(accept => R.add(new Button(this, accept ? 140 : -140, 213, {
          label: accept ? '使用新属性' : '保留原属性', kind: accept ? 'go' : 'alt', w: 240, h: 60,
          onClick: async () => { if (await tryAct(this, 'forge.choose', { uid: e.uid, accept })) restart(); },
        })));
        return;
      }
      lines.forEach((a, i) => {
        R.add(text(this, -250, -98 + i * 58, range(a.attr, a.value), 14, { align: 'left', color: C.muted }).setOrigin(0, .5));
        const y = -120 + i * 58, full = !a.locked && locked >= cap;
        R.add(text(this, -250, y, `${statText({ [a.attr]: a.value })}${fits(a.attr) ? '  ✦对口' : ''}`, 22, { weight: 800, align: 'left', color: fits(a.attr) ? C.leaf : C.ink }).setOrigin(0, 0.5));
        R.add(new Button(this, 210, y, { label: a.locked ? '🔒 已锁' : '🔓 锁住', kind: a.locked ? 'go' : full ? 'ghost' : 'alt', w: 120, h: 46, size: 17, onClick: async () => {
          if (full) { toast(this, cap ? `${qualityName(e.quality)}色最多锁 ${cap} 条` : `${qualityName(e.quality)}色不能锁`, 'bad'); return; }
          if (await tryAct(this, 'forge.lock', { uid: e.uid, index: i, locked: !a.locked })) restart();
        } }));
      });
      if (lines.length) {
        const cost = rerollCost(e);
        R.add(text(this, 0, 120, `🪙 ${cost.gold}（有 ${s.currencies.gold}）　💠 洗练石 ×${cost.stones}（有 ${itemCount('reroll_stone')}）\n每锁一条，多付一份（锁 1 条 ×2，锁 2 条 ×3）`, 17));
        R.add(new Button(this, 0, 210, { label: '💠 洗练', w: 260, h: 72, onClick: async () => { if (await tryAct(this, 'forge.reroll', { uid: e.uid, preview: true })) { restart(); } } }));
      }
    }

    if (tab === 'salvage') {
      if (!e) { R.add(text(this, 0, 0, '← 选一件不要的装备', 26, { color: C.muted })); return; }
      const worn = Object.values(s.inventory.equipped).includes(e.uid), n = stonesFor(e);
      R.add([gearFrame(this, e.quality, 104, 104, { k: 1, fx: 'full' }).setPosition(0, -170), equipArt(this, 0, -170, e, 80), text(this, 0, -100, `${equipName(e)}（${qualityName(e.quality)}）`, 28, { display: true, color: qualityColor(e.quality) }),
        text(this, 0, -40, n ? `分解后得到 💠 洗练石 ×${n}` : '白色装备不能分解（掉落时会自动卖掉）', 24, { weight: 800 }),
        text(this, 0, 0, '等级越高、颜色越好，洗练石越多。镶着的宝石会退回背包。分解后装备就没有了。', 15, { color: C.muted, wrap: 560 })]);
      const can = !worn && !e.favorite && !e.pendingRoll && n > 0;
      R.add(new Button(this, 0, 120, { label: e.favorite ? '收藏中' : e.pendingRoll ? '请先选择洗练结果' : worn ? '穿着的不能分解' : n ? '🧩 分解' : '不能分解', kind: can ? 'go' : 'ghost', w: 280, h: 72, onClick: async () => {
        if (!can) return;
        if ((await dialog(this, `把「${equipName(e)}」分解成 ${n} 个洗练石吗？`, ['分解', '算了'])) !== 0) return;
        const r = await tryAct<{ stones: number }>(this, 'forge.salvage', { uid: e.uid });
        if (!r) return;
        toast(this, `得到 💠 洗练石 ×${r.stones}`, 'ok'); restart({ sel: null });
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
