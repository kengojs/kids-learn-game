/* The equipment card (GDD §7.1; equipment 3.0 §10): what a piece is, in sections a child can scan.
   - header: picture, name in its quality colour, quality · slot, its level and the level it needs;
   - 对比: inline differences for attributes on this piece only;
     no 战力 number (§10);
   - weapons: the damage range of a plain hit on a monster of this area (the weapon's spread widens the hit's swing);
   - 固定: 主属性 (base stats), 方向线 (its theme rows) and 词条 (fixed affixes); 可洗: 洗练 (the reroll layer, 🔒 = locked);
     宝石孔, 传说特效 (a legendary's fixed effect and its story), 套装 (the set it belongs to and its tiers);
   - footer: enhance level, the sell price.
   Used in the bag panel and as a pop-up (shop rows, rewards). */
import Phaser from 'phaser';
import { G } from '../core/data/content';
import type { SaveData, EquipInstance, EquipAffix } from '../core/progress/save';
import { heroStats, compareRows, wornSlotFor, enhanceMul, pieceBase, fmt, attr, setOf, setProgress, wornBases } from '../core/stats/stats';
import { expectedDamage } from '../core/battle/battle';
import { C, W, H, Button, text } from './kit';
import { refMonster, monsterCombatant } from './info';
import { qualityColor, qualityLabel, tryAct, scrollList, toast } from '../scenes/common';
import { equipCheck } from '../core/progress/shop';
import { sfx } from '../core/audio';
import { equipArt } from './actor';
import { setTierLines, setTitle, wornSet } from './setaffix';
import { equipmentName, pieceLevel } from '../core/forge/forge';
import { gearFrame } from './gearframe';

const SLOT: Record<string, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc: '饰品' };
const WTYPE_ZH: Record<string, string> = { staff: '法杖', sword: '剑', blade: '短刀', hammer: '锤子', bow: '弓' };
const sign = (id: string, v: number) => `${v < 0 ? '−' : '+'}${fmt(id, Math.abs(v))}`;

/** the card's content, drawn top-down from y = 0 into a container `w` wide; returns the container and its height */
export function equipCard(scene: Phaser.Scene, save: SaveData, e: EquipInstance, w: number, opts: { slot?: import("../core/data/types").EquipSlot; price?: number } = {}) {
  const def = G().common.equipment[e.base], q = G().common.qualities.find(x => x.id === e.quality)!;
  const box = scene.add.container(0, 0), L = -w / 2 + 22, R = w / 2 - 22;
  let y = 0;
  const qc = e.quality === 'white' ? C.ink : qualityColor(e.quality);

  // header
  box.add(gearFrame(scene, e.quality, 86, 86, { k: 1 }).setPosition(L + 43, y + 45)); // its quality's spliced frame (gearframe.ts)
  box.add(equipArt(scene, L + 43, y + 45, e, 58));
  const name = text(scene, L + 100, y + 18, `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`, 24, { display: true, color: qc, align: 'left', wrap: w - 140 }).setOrigin(0, 0.5);
  name.setScale(Math.min(1, 42 / name.height));
  box.add(name);
  box.add(text(scene, L + 100, y + 50, `${qualityLabel(e.quality)}${def.effectId || (def.special && Object.keys(def.special).length) ? ' · 传说' : ''} · ${SLOT[def.slot]}${def.wtype ? `（${WTYPE_ZH[def.wtype]}）` : ''}`, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5));
  // 装备等级: one level for its lines, its costs and wearing it (user 2026-12-14)
  const need = pieceLevel(e), ok = save.adventure.level >= need;
  box.add(text(scene, L + 100, y + 76, ok ? `Lv${need} 可穿 ✓` : `要 Lv${need} 才能穿（你 Lv${save.adventure.level}）`, 15, { color: ok ? C.leaf : C.coral, weight: 800, align: 'left' }).setOrigin(0, 0.5));
  y += 104;
  const rule = () => { const g = scene.add.graphics(); g.fillStyle(C.line, 1).fillRect(L, y, R - L, 2); box.add(g); y += 12; };
  rule();

  const slot = opts.slot ?? wornSlotFor(save, e);
  const uid = save.inventory.equipped[slot];
  const wearing = !!e.uid && uid === e.uid;
  const worn = !wearing && uid ? save.inventory.equipment.find(x => x.uid === uid) : undefined;
  const diffs = new Map((worn ? compareRows(e, worn) : []).filter(r => r.better).map(r => [r.id, r]));
  const position = def.slot === 'acc' ? (slot === 'acc1' ? '饰品一 · ' : '饰品二 · ') : '';
  const status = wearing ? '✓ 正穿在身上' : worn ? '对比 ' + equipmentName(worn) : '空位';
  const target = text(scene, L, y, position + status, 14, { color: wearing ? C.leaf : C.muted, align: 'left', wrap: R - L }).setOrigin(0);
  box.add(target); y += target.height + 8;

  // weapons: what a plain hit does here, with this weapon in hand
  const m = refMonster(save);
  if (def.slot === 'weapon' && m) {
    const d = expectedDamage({ stats: heroStats(save, e, slot), element: 'none' }, monsterCombatant(m), 1, 'none');
    box.add(text(scene, L, y + 10, `伤害 ${d.lo}–${d.hi}`, 22, { display: true, align: 'left' }).setOrigin(0, 0.5));
    box.add(text(scene, R, y + 10, `打${m.emoji}${m.name} 普通一击`, 14, { color: C.muted, align: 'right' }).setOrigin(1, 0.5));
    y += 34;
  }
  rule();

  type Line = { id?: string; s: string; color?: number; small?: string };
  const section = (title: string, color: number, lines: Line[]) => {
    if (!lines.length) return;
    box.add(text(scene, L, y + 10, title, 17, { display: true, color, align: 'left' }).setOrigin(0, 0.5)); y += 26;
    for (const l of lines) {
      const diff = l.id && diffs.get(l.id);
      let right = R;
      if (l.small) {
        const tag = text(scene, R, y + 10, l.small, 13, { color: C.muted }).setOrigin(1, 0.5);
        box.add(tag); right -= tag.width + 8;
      }
      if (diff) {
        // Each difference compares whole pieces, even when several layers give the same stat.
        diffs.delete(diff.id);
        const delta = parseFloat(fmt(diff.id, diff.after)) - parseFloat(fmt(diff.id, diff.now));
        const suffix = attr(diff.id)?.kind === 'percent' ? '%' : '';
        const arrow = delta > 0 ? '↑' : '↓';
        const change = text(scene, right, y + 10, arrow + Math.round(Math.abs(delta) * 10) / 10 + suffix, 15,
          { color: diff.better > 0 ? C.leaf : C.coral, weight: 800 }).setOrigin(1, 0.5);
        box.add(change); right -= change.width + 6;
      }
      const t = text(scene, L + 10, y, `· ${l.s}`, 16, { color: l.color ?? C.ink, align: 'left', wrap: right - L - 10 }).setOrigin(0);
      box.add(t);
      y += Math.max(24, t.height + 6);
    }
    y += 6;
  };
  // 固定 (§10): 主属性 (the base's stats × quality × enhance), 方向线 (its theme rows) and 词条 (set when it dropped)
  const mul = q.statMul * enhanceMul(e.enhance), own = pieceBase(e);
  const line = (a: EquipAffix, color: number) => ({ id: a.attr, s: `${a.tier ? '★'.repeat(Math.min(6, a.tier)) + ' ' : ''}${sign(a.attr, a.value)} ${attr(a.attr)?.name ?? a.attr}${a.locked ? ' 🔒' : ''}`, color });
  const dir = e.dir ? G().common.dirLines?.[e.dir.id] : undefined;
  const fixed: Line[] = [
    ...Object.keys(own).map(k => ({ id: k, s: `${sign(k, own[k] * mul)} ${attr(k)?.name ?? k}`, small: '主属性' })),
    ...(e.dir?.rows ?? []).map(a => ({ ...line(a, C.leaf), small: `方向线·${dir?.name ?? ''}` })),
    ...(e.set && G().common.setAffixes?.[e.set.id] ? [{ ...line(e.set.row, C.sun), small: `套装·${G().common.setAffixes[e.set.id].emoji}${G().common.setAffixes[e.set.id].name}` }] : []),
    ...e.affixes.map(a => ({ ...line(a, C.blue), small: '词条' })),
  ];
  section('固定', C.ink, fixed);
  // 可洗: 洗练 (washed in the forge; 🔒 kept on the next wash)
  section('可洗（在锻造屋洗练）', C.dust, (e.rerolls ?? []).map(a => line(a, C.dust)));
  const socketLines = (e.sockets ?? []).flatMap((gemId, i): Line[] => {
    const gem = gemId ? G().common.gems[gemId] : null;
    if (!gem) return [{ s: `孔 ${i + 1}：空孔`, color: C.muted }];
    return Object.entries(gem.stats).map(([id, v], j) => ({
      id, s: (j ? '' : `孔 ${i + 1}：${gem.name}  `) + (attr(id)?.name ?? id) + ' ' + sign(id, v),
      color: qualityColor('green'),
    }));
  });
  section('宝石孔', C.leaf, socketLines.length ? socketLines : [{ s:'没有宝石孔', color:C.muted }]);
  if (def.effectId || (def.special && Object.keys(def.special).length)) {
    section('传说特效', qualityColor('orange'), [
      ...Object.entries(def.special).map(([k, v]) => ({ id: k, s: `${sign(k, v)} ${attr(k)?.name ?? k}`, color: qualityColor('orange') })),
      // a relic's play effect is told in its lore line (the effect id is for the battle engine, not for children)
      { s: def.effectId ? `✨ ${def.lore}` : def.lore, color: def.effectId ? qualityColor('orange') : C.muted },
    ]);
  }
  // 套装词条 (§6): the set this piece carries, how many the hero wears, and its 2 / 4 / 6-piece effects at that tier
  if (e.set && G().common.setAffixes?.[e.set.id]) {
    const ws = wornSet(save, e.set.id);
    section(`套装：${setTitle(ws)}`, C.leaf, setTierLines(ws.set, ws.count, ws.mul).map(t => ({ s: `${t.on ? '✓ ' : ''}${t.n} 件：${t.text}`, color: t.on ? C.leaf : C.muted })));
  }
  // 套装 (草原新手套, PvP sets): the set this piece is in, how many different pieces are worn, and each tier (reached ones bright)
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
  if (!e.affixes.length && e.quality === 'white') { box.add(text(scene, L, y + 8, '白色装备没有方向线、词条和洗练；绿色起颜色越好条数越多', 13, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)); y += 24; }
  rule();

  // footer
  // (the sell price is on the 卖 button next to the card, so it is only written here when asked for)
  const foot = [e.shop ? '商店款' : '', e.enhance ? `强化 +${e.enhance}` : '', opts.price ? `卖 🪙${opts.price}` : ''].filter(Boolean).join('　');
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
export function showEquipCard(scene: Phaser.Scene, save: SaveData, e: EquipInstance, note = '', opts: { wear?: boolean; quiet?: boolean; slot?: "acc1" | "acc2" } = {}): Promise<boolean> {
  return new Promise<boolean>(resolve => {
    const w = 560;
    const shade = scene.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
    scene.tweens.add({ targets: shade, fillAlpha: 0.4, duration: 180 });
    const { box: card, h: ch } = equipCard(scene, save, e, w - 24, opts); // narrower than the frame, so even the thick vine border keeps clear of the text
    const noteT = note ? text(scene, 0, 0, note, 14, { color: C.muted, wrap: w - 60 }) : null;
    const room = Math.min(ch, H - 220);
    const h = room + 60 + (noteT ? noteT.height + 12 : 0) + 80;
    const box = scene.add.container(W / 2, H / 2).setDepth(1501);
    box.add(gearFrame(scene, e.quality, w, h, { k: 2, crest: true, fx: 'full' })); // 套装 / 橙 / 红 each have their own frame
    const top = (H - h) / 2 + 30;
    const list = scrollList(scene, [card], { x: (W - w) / 2 + 8, y: top, w: w - 16, h: room },
      (c, _, layer) => layer.add(c.setPosition(W / 2, top)), { depth: 1502, start: 0 });
    if (noteT) { noteT.setPosition(0, -h / 2 + 30 + room + 10 + noteT.height / 2); box.add(noteT); }
    const close = (worn: boolean) => { list.destroy(); shade.destroy(); box.destroy(); resolve(worn); };
    const inBag = !!e.uid && save.inventory.equipment.some(x => x.uid === e.uid);
    const canWear = opts.wear !== false && inBag && !Object.values(save.inventory.equipped).includes(e.uid);
    let busy = false;
    if (!canWear) box.add(new Button(scene, 0, h / 2 - 50, { label: '知道了', kind: 'go', w: 200, h: 58, size: 22, onClick: () => { if (!busy) close(false); } }));
    else {
      const chk = equipCheck(save, e.uid);

      box.add(new Button(scene, -160, h / 2 - 50, { label: '穿上', kind: chk.ok ? 'go' : 'ghost', w: 210, h: 58, size: 22, onClick: async () => {
        if (!chk.ok) { toast(scene, chk.why, 'bad'); return; }
        if (busy) return; busy = true;
        const ok = await tryAct(scene, 'equip.wear', { uid: e.uid, slot: opts.slot });
        busy = false;
        if (!ok) return;
        if (!opts.quiet) toast(scene, `穿上了 ${equipmentName(e)}`, 'ok');
        close(true);
      } }));
      box.add(new Button(scene, 160, h / 2 - 50, { label: '先放背包', kind: 'alt', w: 210, h: 58, size: 22, onClick: () => { if (!busy) close(false); } }));
    }
    if (canWear && G().common.equipment[e.base].slot === 'acc') {
      const other = (opts.slot ?? wornSlotFor(save, e)) === 'acc1' ? 'acc2' : 'acc1';
      box.add(new Button(scene, 0, h / 2 - 50, { label: other === 'acc1' ? '换到一' : '换到二', w: 94, h: 54, size: 16, onClick: () => {
        if (busy) return;
        list.destroy(); shade.destroy(); box.destroy();
        resolve(showEquipCard(scene, save, e, note, { ...opts, slot: other }));
      } }));
    }
    sfx.open();
  });
}
