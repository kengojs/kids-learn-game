/* The equipment card (GDD §7.1): what a piece is and how good it is, in sections a child can scan.
   - header: picture, name in its quality colour, quality · slot, the level it needs;
   - 威力 (one big number: every stat × its weight in the attributes table) and how it compares with what is worn there;
   - weapons: the damage range of a plain hit on a monster of this area (the weapon's spread widens the hit's swing);
   - 主属性 (base stats, with this piece's own roll), 附加属性 / 技能属性 (random affixes, split by the attribute's `card`),
     传说特效 (a legendary's fixed effect and its story), 套装 (the set it belongs to and its tiers);
   - footer: enhance level, the roll's grade, the sell price.
   Used in the bag panel and as a pop-up (shop rows, rewards). */
import Phaser from 'phaser';
import { G, cfg } from '../core/data/content';
import type { SaveData, EquipInstance } from '../core/progress/save';
import { heroStats, equipScore, wornSlotFor, enhanceMul, pieceBase, fmt, attr, setOf, setProgress, wornBases, pieceDiff } from '../core/stats/stats';
import { expectedDamage } from '../core/battle/battle';
import { equipLevel } from '../core/progress/adventure';
import { C, W, H, Button, text } from './kit';
import { refMonster, monsterCombatant, rollGrade } from './info';
import { qualityColor, qualityLabel, tryAct, toast } from '../scenes/common';
import { pieceLean, LEAN_NAME } from '../core/forge/forge';
import { equipCheck } from '../core/progress/shop';
import { sfx } from '../core/audio';
import { equipArt } from './actor';
import { equipmentName } from '../core/forge/forge';
import { gearFrame } from './gearframe';

const SLOT: Record<string, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc: '饰品' };
const WTYPE_ZH: Record<string, string> = { staff: '法杖', sword: '剑', blade: '短刀', hammer: '锤子', bow: '弓' };
const sign = (id: string, v: number) => `${v < 0 ? '−' : '+'}${fmt(id, Math.abs(v))}`;

/** the card's content, drawn top-down from y = 0 into a container `w` wide; returns the container and its height */
export function equipCard(scene: Phaser.Scene, save: SaveData, e: EquipInstance, w: number, opts: { price?: number } = {}) {
  const def = G().common.equipment[e.base], q = G().common.qualities.find(x => x.id === e.quality)!;
  const box = scene.add.container(0, 0), L = -w / 2 + 22, R = w / 2 - 22;
  let y = 0;
  const qc = e.quality === 'white' ? C.ink : qualityColor(e.quality);

  // header
  box.add(gearFrame(scene, e.quality, 86, 86, { k: 1 }).setPosition(L + 43, y + 45)); // its quality's spliced frame (gearframe.ts)
  box.add(equipArt(scene, L + 43, y + 45, e, 58));
  const name = text(scene, L + 100, y + 18, `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`, 24, { display: true, color: qc, align: 'left', wrap: w - 140 }).setOrigin(0, 0.5);
  box.add(name);
  box.add(text(scene, L + 100, y + 50, `${qualityLabel(e.quality)}${def.effectId || (def.special && Object.keys(def.special).length) ? ' · 传说' : ''} · ${SLOT[def.slot]}${def.wtype ? `（${WTYPE_ZH[def.wtype]}）` : ''}${pieceLean(e) ? ` · ${LEAN_NAME[pieceLean(e)!]}装备` : ''}`, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5));
  const need = equipLevel(e.base), ok = save.adventure.level >= need;
  box.add(text(scene, L + 100, y + 76, ok ? `Lv${need} 可穿 ✓` : `要 Lv${need} 才能穿（你 Lv${save.adventure.level}）`, 15, { color: ok ? C.leaf : C.coral, weight: 800, align: 'left' }).setOrigin(0, 0.5));
  y += 104;
  const rule = () => { const g = scene.add.graphics(); g.fillStyle(C.line, 1).fillRect(L, y, R - L, 2); box.add(g); y += 12; };
  rule();

  // 威力 and the comparison with what is worn in that slot
  const score = equipScore(e);
  box.add(text(scene, L, y + 12, '威力', 15, { color: C.muted, weight: 800, align: 'left' }).setOrigin(0, 0.5));
  box.add(text(scene, L, y + 46, String(score), 40, { display: true, align: 'left' }).setOrigin(0, 0.5));
  const slot = wornSlotFor(save, e), wornUid = save.inventory.equipped[slot];
  const worn = wornUid && wornUid !== e.uid ? save.inventory.equipment.find(x => x.uid === wornUid) : undefined;
  let cmp = '', cmpColor = C.muted;
  if (wornUid === e.uid) cmp = '正穿在身上';
  else if (worn) { const d = score - equipScore(worn); cmp = d > 0 ? `比身上的强 +${d}` : d < 0 ? `比身上的弱 −${-d}` : '和身上的一样'; cmpColor = d > 0 ? C.leaf : d < 0 ? C.coral : C.muted; }
  else cmp = '这个位置还空着';
  box.add(text(scene, R, y + 46, cmp, 17, { color: cmpColor, weight: 800, align: 'right' }).setOrigin(1, 0.5));
  y += 74;

  // 对比 (GDD §7.1): the piece it would replace is named here; each attribute's gain / loss against it is written
  // right after that attribute's line below (pieceDiff), green better, red worse
  const diff = pieceDiff(save, e), used = new Set<string>();
  if (worn) {
    box.add(text(scene, L, y + 10, `对比身上的：${equipmentName(worn)}${worn.enhance ? ` +${worn.enhance}` : ''}（威力 ${equipScore(worn)}）`, 15, { color: C.muted, weight: 800, align: 'left', wrap: w - 44 }).setOrigin(0, 0.5));
    y += 28;
  }
  /** the change for attribute k, once per attribute (the first line that names it carries it) */
  const delta = (k: string) => {
    const d = diff[k];
    if (d === undefined || used.has(k)) return undefined;
    used.add(k);
    return { s: `${d > 0 ? '▲' : '▼'}${fmt(k, Math.abs(d))}`, color: d * (attr(k)?.score ?? 1) > 0 ? C.leaf : C.coral };
  };

  // weapons: what a plain hit does here, with this weapon in hand
  const m = refMonster(save);
  if (def.slot === 'weapon' && m) {
    const d = expectedDamage({ stats: heroStats(save, e), element: 'none' }, monsterCombatant(m), 1, 'none');
    box.add(text(scene, L, y + 10, `伤害 ${d.lo}–${d.hi}`, 22, { display: true, align: 'left' }).setOrigin(0, 0.5));
    box.add(text(scene, R, y + 10, `打${m.emoji}${m.name} 普通一击`, 14, { color: C.muted, align: 'right' }).setOrigin(1, 0.5));
    y += 34;
  }
  rule();

  type Line = { s: string; color?: number; small?: string; delta?: { s: string; color: number } };
  const section = (title: string, color: number, lines: Line[]) => {
    if (!lines.length) return;
    box.add(text(scene, L, y + 10, title, 17, { display: true, color, align: 'left' }).setOrigin(0, 0.5)); y += 26;
    for (const l of lines) {
      // top-anchored: a line that wraps grows downwards (centred, it grew up over the section title)
      const t = text(scene, L + 14, y, `· ${l.s}`, 16, { color: l.color ?? C.ink, align: 'left', wrap: w - (l.small ? 130 : 60) - (l.delta ? 70 : 0) }).setOrigin(0, 0);
      box.add(t);
      // the change against the worn piece sits right after the attribute (on the line's last row when it wraps)
      if (l.delta) box.add(text(scene, L + 14 + t.width + 10, y + t.height - 2, l.delta.s, 16, { color: l.delta.color, weight: 800, align: 'left' }).setOrigin(0, 1));
      if (l.small) box.add(text(scene, R, y + 10, l.small, 13, { color: C.muted, align: 'right' }).setOrigin(1, 0.5));
      y += Math.max(24, t.height + 6);
    }
    y += 6;
  };
  // 主属性: this piece's own base (roll, random cut) × quality × enhance; its random extra base stats marked 随机 (GDD §7.1)
  const mul = q.statMul * enhanceMul(e.enhance), own = pieceBase(e);
  section('主属性', C.ink, [
    ...Object.keys(def.stats).map(k => {
      const r = e.roll?.[k] ?? 1, pct = Math.round((r - 1) * 100);
      return { s: `${sign(k, own[k] * mul)} ${attr(k)?.name ?? k}`, small: pct ? `品相 ${pct > 0 ? '+' : ''}${pct}%` : '', delta: delta(k) };
    }),
    ...Object.keys(e.extra ?? {}).filter(k => !(k in def.stats)).map(k => ({ s: `${sign(k, own[k] * mul)} ${attr(k)?.name ?? k}`, color: C.leaf, small: '随机', delta: delta(k) })),
  ]);
  const aff = (card: string) => e.affixes.filter(a => (attr(a.attr)?.card || 'bonus') === card)
    .map(a => ({ s: `${a.tier ? '★'.repeat(Math.min(6, a.tier)) + ' ' : ''}${sign(a.attr, a.value)} ${attr(a.attr)?.name ?? a.attr}${a.locked ? ' 🔒' : ''}`,
      color: a.elite ? qualityColor('orange') : C.blue, small: a.elite ? '极品' : '', delta: delta(a.attr) }));
  section('附加属性', C.blue, [...aff('main'), ...aff('bonus')]);
  section('技能属性', C.dust, aff('skill'));
  const socketLines = (e.sockets ?? []).map((gemId, i) => {
    const gem = gemId ? G().common.gems[gemId] : null;
    return { s: `孔 ${i + 1}：${gem ? `${gem.name}（${Object.entries(gem.stats).map(([k,v]) => `${attr(k)?.name ?? k} +${fmt(k,v)}`).join('、')}）` : '空孔'}`, color: gem ? qualityColor('green') : C.muted };
  });
  section('宝石孔', C.leaf, socketLines.length ? socketLines : [{ s:'没有宝石孔', color:C.muted }]);
  if (def.effectId || (def.special && Object.keys(def.special).length)) {
    section('传说特效', qualityColor('orange'), [
      ...Object.entries(def.special).map(([k, v]) => ({ s: `${sign(k, v)} ${attr(k)?.name ?? k}`, color: qualityColor('orange'), delta: delta(k) })),
      // a relic's play effect is told in its lore line (the effect id is for the battle engine, not for children)
      { s: def.effectId ? `✨ ${def.lore}` : def.lore, color: def.effectId ? qualityColor('orange') : C.muted },
    ]);
  }
  // what changes that no line above names: stats only the worn piece has (lost when it comes off) and gem stats
  section('换下后还会变', C.muted, Object.keys(diff).filter(k => !used.has(k)).map(k => ({ s: attr(k)?.name ?? k, color: C.muted, delta: delta(k) })));
  // 套装: the set this piece is in, how many different pieces are worn, and each tier (reached ones bright)
  const set = setOf(e.base);
  if (set) {
    const worn = wornBases(save), have = setProgress(worn).find(p => p.set.id === set.id)?.have ?? 0;
    const names = set.pieces.map(p => `${worn.includes(p) ? '✓' : '·'}${G().common.equipment[p]?.name ?? p}`).join('  ');
    section(`套装：${set.emoji}${set.name}（已穿 ${have} / ${set.pieces.length}）`, C.leaf, [
      { s: names, color: C.muted },
      ...Object.entries(set.bonus).map(([n, st]) => ({ s: `${n} 件：${Object.entries(st).map(([k, v]) => `${attr(k)?.name ?? k} ${sign(k, v)}`).join('、')}`, color: have >= Number(n) ? C.leaf : C.line })),
      ...(set.school ? [{ s: `${have >= 2 ? '已激活：' : '2 件激活：'}${set.direction}技能伤害 +${Math.round((set.skillDamage ?? 0)*100)}%${have >= 4 ? `，耗魔 −${Math.round((set.manaReduce ?? 0)*100)}%` : ''}${have >= 5 ? `，${Math.round((set.specialChance ?? 0)*100)}% 几率多打一下` : ''}`, color: have >= 2 ? C.leaf : C.muted }] : []),
    ]);
  }
  if (!e.affixes.length && e.quality === 'white') { box.add(text(scene, L, y + 8, '这件没有附加属性；白色最多 1 条，颜色越好越多', 13, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)); y += 24; }
  rule();

  // footer
  const grade = rollGrade(Object.keys(def.stats).map(k => e.roll?.[k] ?? 1));
  const [lo, hi] = cfg().equipRoll;
  // (the sell price is on the 卖 button next to the card, so it is only written here when asked for)
  const foot = [e.shop ? '品相：标准（商店款：基础属性 100%，不浮动）' : `品相：${e.roll ? grade : '标准'}（基础属性 ${Math.round(lo * 100)}–${Math.round(hi * 100)}% 浮动）`, e.enhance ? `强化 +${e.enhance}` : '', opts.price ? `卖 🪙${opts.price}` : ''].filter(Boolean).join('　');
  const ft = text(scene, L, y + 4, foot, 14, { color: C.muted, align: 'left', wrap: w - 44 }).setOrigin(0, 0);
  box.add(ft);
  y += ft.height + 10;
  return { box, h: y };
}

/** the card as a pop-up. A piece in the bag that is not worn gets 穿上 (equip.wear; grey with the reason when the level
    is too low) and 先放背包; anything else (worn, a shop preview without uid, or `opts.wear === false`) gets 知道了.
    Resolves when it is closed, with whether the piece was put on; `quiet` leaves the 穿上了 toast to the caller (a scene
    that restarts right after).
 *  @example const worn = await showEquipCard(this, S(), loot, '装备已经放进背包。') */
export function showEquipCard(scene: Phaser.Scene, save: SaveData, e: EquipInstance, note = '', opts: { wear?: boolean; quiet?: boolean } = {}) {
  return new Promise<boolean>(resolve => {
    const w = 560;
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
    scene.tweens.add({ targets: shade, fillAlpha: 0.4, duration: 180 });
    const { box: card, h: ch } = equipCard(scene, save, e, w - 24); // narrower than the frame, so even the thick vine border keeps clear of the text
    const noteT = note ? text(scene, 0, 0, note, 14, { color: C.muted, wrap: w - 60 }) : null;
    const h = ch + 60 + (noteT ? noteT.height + 12 : 0) + 80;
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(gearFrame(scene, e.quality, w, h, { k: 2, crest: true, fx: 'full' })); // 套装 / 橙 / 红 each have their own frame
    card.setY(-h / 2 + 30); box.add(card);
    if (noteT) { noteT.setPosition(0, -h / 2 + 30 + ch + 10 + noteT.height / 2); box.add(noteT); }
    const close = (worn: boolean) => { shade.destroy(); box.destroy(); resolve(worn); };
    const inBag = !!e.uid && save.inventory.equipment.some(x => x.uid === e.uid);
    const canWear = opts.wear !== false && inBag && !Object.values(save.inventory.equipped).includes(e.uid);
    if (!canWear) box.add(new Button(scene, 0, h / 2 - 50, { label: '知道了', kind: 'go', w: 200, h: 58, size: 22, onClick: () => close(false) }));
    else {
      const chk = equipCheck(save, e.uid);
      let busy = false;
      box.add(new Button(scene, -120, h / 2 - 50, { label: '穿上', kind: chk.ok ? 'go' : 'ghost', w: 210, h: 58, size: 22, onClick: async () => {
        if (!chk.ok) { toast(scene, chk.why, 'bad'); return; }
        if (busy) return; busy = true;
        const ok = await tryAct(scene, 'equip.wear', { uid: e.uid });
        busy = false;
        if (!ok) return;
        if (!opts.quiet) toast(scene, `穿上了 ${equipmentName(e)}`, 'ok');
        close(true);
      } }));
      box.add(new Button(scene, 120, h / 2 - 50, { label: '先放背包', kind: 'alt', w: 210, h: 58, size: 22, onClick: () => close(false) }));
    }
    const fit = Math.min(1, (H - 40) / h); // very long cards shrink to fit the screen
    box.setScale(0.8 * fit); scene.tweens.add({ targets: box, scale: fit, duration: 200, ease: 'Back.out' });
    sfx.open();
  });
}
