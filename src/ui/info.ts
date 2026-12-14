/* Detail popups with the real numbers: what a skill does (damage against a monster of your level, shield and
   heal amounts, effects), what an item does (heal amount for your current max HP …), and an equipment piece's
   stats broken down (base × quality × enhance, affixes) and compared with what you are wearing. */
import Phaser from 'phaser';
import { G, region } from '../core/data/content';
import type { SkillDef, ItemDef, Stats, MonsterDef, Element } from '../core/data/types';
import type { SaveData, EquipInstance } from '../core/progress/save';
import { heroStats, equipStats, enhanceMul, pieceBase, fmt, attr, setOf, setProgress, wornBases, monsterStats } from '../core/stats/stats';
import { expectedDamage, isSpell, hitsFoes, type Combatant } from '../core/battle/battle';
import { skillPowerMul } from '../core/progress/shop';
import { supportAmount, supportFormula, type Caster } from '../core/battle/support';
import { featureOpen, featureLockText } from '../core/progress/features';
import { pieceLevel } from '../core/forge/forge';
import { dialog } from '../scenes/common';
import { setTierLines, setTitle, wornSet } from './setaffix';

const EL = (id: string) => G().common.elements.find(e => e.id === id);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
const statLine = (s: Stats) => Object.entries(s).filter(([, v]) => v).map(([k, v]) => `${attr(k)?.name ?? k} ${v > 0 ? '+' : ''}${fmt(k, v)}`).join('　');

export const showInfo = (scene: Phaser.Scene, title: string, body: string) => dialog(scene, body, ['知道了'], { title, w: 900 });

/** a monster to measure skills against: the current region's ordinary monster closest to the hero's level */
export function refMonster(save: SaveData): MonsterDef | undefined {
  const lv = save.adventure.level;
  const list = Object.values(region(save.currentRegion).monsters).filter(m => !m.boss);
  return list.sort((a, b) => Math.abs(a.level - lv) - Math.abs(b.level - lv) || b.level - a.level)[0];
}
export const monsterCombatant = (m: MonsterDef): Combatant => ({ stats: monsterStats(m), element: m.element });

/** one line per fact: power, damage numbers, effects. `from` = the caster's stats, `vs` = who it is measured against */
export function skillLines(s: SkillDef, level: number, from: Combatant & Caster, vs?: { c: Combatant; name: string; emoji: string; level?: number }): string[] {
  const el = EL(s.element), power = s.power * skillPowerMul(level);
  // control and debuff skills have no power but still go at the enemies (battle.ts useSkill)
  const control = s.power <= 0 && s.effects.some(f => ['sleep', 'confuse', 'stun', 'atkDown', 'defDown', 'burn'].includes(f.kind));
  const lines = [`${el?.emoji ?? ''}${el?.name ?? ''}属性 · ${s.target === 'all' ? (s.power > 0 ? '打全体敌人' : control ? '对全体敌人' : '给全队每个人') : s.target === 'single' ? (s.power > 0 ? '打一个敌人' : '对一个敌人') : s.target === 'two' ? '打两个敌人（选中的和随机另一个）' : s.target === 'three' ? '打三个敌人（选中的和随机另两个）' : s.target === 'ally' ? '给一个队友' : s.target === 'ally2' ? '给两个队友（选中的和另一个）' : '给自己'} · ${s.mpCost ? `耗 ${s.mpCost} 魔力` : '不耗魔力'}${s.cooldown ? ` · 冷却 ${s.cooldown} 回合` : ''}`];
  const pierce = s.effects.find(f => f.kind === 'pierce')?.value ?? 0;
  if (s.power > 0 && hitsFoes(s)) {
    // a spell hits with 攻击 + 魔法攻击, everything else with 攻击 + 物理攻击 (the hero's points, GDD §6.1)
    const spell = isSpell(s), atk = from.stats.atk + ((spell ? from.stats.matk : from.stats.patk) ?? 0);
    lines.push(`威力 ${Math.round(power * 100)}%（${spell ? '魔法攻击' : '物理攻击'} ${Math.round(atk)} 的 ${power.toFixed(2)} 倍，再看对方防御）${level > 1 ? `　Lv${level} 威力 +${Math.round((skillPowerMul(level) - 1) * 100)}%` : ''}`);
    if (vs) {
      const d = expectedDamage(from, vs.c, power, s.element, pierce, spell);
      const tag = d.ctr > 1 ? '　克制！伤害 ×' + d.ctr : d.ctr < 1 ? '　被抵抗 ×' + d.ctr : '';
      lines.push(`打 ${vs.emoji}${vs.name}${vs.level ? `（Lv${vs.level}，防御 ${Math.round(vs.c.stats.def ?? 0)}）` : ''}：约 ${d.lo}–${d.hi}${s.target === 'all' ? '（每个敌人）' : s.target === 'two' || s.target === 'three' ? '（每个）' : ''}，暴击约 ${d.crit}${tag}`);
    }
  }
  for (const f of s.effects) {
    const chance = f.chance !== undefined && f.chance < 1 ? `${Math.round(f.chance * 100)}% 几率` : '';
    if (f.kind === 'pierce') lines.push(`穿透：无视 ${pct(f.value)} 防御`);
    if (f.kind === 'stun') lines.push(`${chance}晕住敌人 ${f.turns ?? 1} 回合`);
    if (f.kind === 'burn') lines.push(`${chance}点燃 ${f.turns ?? 2} 回合，每回合掉 ${pct(f.value)} 最大体力${vs ? `（${vs.name}约 ${Math.max(1, Math.round((vs.c.stats.hp ?? 0) * f.value))}）` : ''}`);
    // pet skills: a fixed amount from the pet's level and one of its stats; hero skills: a share of max HP
    const how = supportFormula(f, k => attr(k)?.name ?? k);
    if (f.kind === 'shield') lines.push(f.stat ? `护盾 ${supportAmount(f, from, from.maxHp)} 点${how}，挡 ${f.turns ?? 2} 回合` : `护盾：最大体力的 ${pct(f.value)} ≈ ${supportAmount(f, from, from.maxHp)} 点，挡 ${f.turns ?? 2} 回合`);
    if (f.kind === 'heal') lines.push(f.stat ? `回复 ${supportAmount(f, from, from.maxHp)} 点体力${how}` : `回复最大体力的 ${pct(f.value)} ≈ ${supportAmount(f, from, from.maxHp)} 点`);
    if (f.kind === 'resDown') lines.push(`${chance}降低敌人元素抗性 ${pct(f.value)}，${f.turns ?? 2} 回合（魔法打它更痛）`);
    if (f.kind === 'defDown') lines.push(`${chance}降低敌人防御 ${pct(f.value)}，${f.turns ?? 2} 回合`);
    if (f.kind === 'atkDown') lines.push(`${chance}降低敌人攻击 ${pct(f.value)}，${f.turns ?? 2} 回合`);
    if (f.kind === 'cleanse') lines.push('解除眩晕、昏睡、迷惑、点燃、攻击降低和防御降低');
    if (f.kind === 'atkUp') lines.push(`攻击提高 ${pct(f.value)}，${f.turns ?? 2} 回合`);
    if (f.kind === 'spdUp') lines.push(`速度提高 ${pct(f.value)}，${f.turns ?? 2} 回合（更快出手）`);
    if (f.kind === 'defUp') lines.push(`防御提高 ${pct(f.value)}，${f.turns ?? 2} 回合（受到的物理和法术伤害都会变少）`);
    if (f.kind === 'resUp') lines.push(`元素抗性提高 ${pct(f.value)}，${f.turns ?? 2} 回合（克制属性的伤害也会变少）`);
    if (f.kind === 'sleep') lines.push(`${chance}昏睡 ${f.turns ?? 1} 回合（每个目标单独判）：睡着不能行动，被攻击会醒`);
    if (f.kind === 'confuse') lines.push(`${chance}迷惑 ${f.turns ?? 1} 回合（每个目标单独判）：分不清敌友，每回合随机攻击场上的任何人`);
    if (f.kind === 'mp') lines.push(`回复 ${f.value} 魔力`);
    if (f.kind === 'combo') lines.push(`这一招的连击率 +${pct(f.value)}（更容易多打一下）`);
    if (f.kind === 'multi') lines.push(`多段：分 ${f.value} 下打，每下都能暴击（总伤害不变）`);
    if (f.kind === 'crit') lines.push(`这一招的暴击率 +${pct(f.value)}`);
  }
  if (s.desc) lines.push(s.desc);
  return lines;
}

/** the hero's skill against the reference monster, for the skills screen and skill books */
export function heroSkillText(save: SaveData, s: SkillDef, level = save.skills.owned[s.id] ?? 1) {
  const st = heroStats(save), m = refMonster(save);
  const from = { stats: st, element: 'none' as Element, maxHp: st.hp };
  const lines = skillLines(s, level, from, m ? { c: monsterCombatant(m), name: m.name, emoji: m.emoji, level: m.level } : undefined);
  if (save.skills.owned[s.id]) lines.push(`下一级威力 ×${skillPowerMul(level + 1).toFixed(2)}`);
  return lines.join('\n');
}

export function itemText(save: SaveData, it: ItemDef, count?: number) {
  const st = heroStats(save), v = it.value as Record<string, number | string>, lines: string[] = [];
  if (count !== undefined) lines.push(`拥有 ${count} 个`);
  if (typeof v.heal === 'number' && it.kind === 'potion') lines.push('勇者倒下时，宠物可以用它把勇者救醒（宠物倒下只能换别的宠物上场）');
  if (typeof v.heal === 'number') lines.push(v.heal >= 1 ? `体力回满（你现在的最大体力 ${Math.round(st.hp)}）` : `回复 ${pct(v.heal)} 体力 ≈ ${Math.round(st.hp * v.heal)} 点（按你现在的最大体力 ${Math.round(st.hp)}）`);
  if (typeof v.mp === 'number') lines.push(v.mp >= 1 ? `魔力回满（你现在的最大魔力 ${Math.round(st.mp)}）` : `回复 ${pct(v.mp)} 魔力 ≈ ${Math.round(st.mp * v.mp)} 点（按你现在的最大魔力 ${Math.round(st.mp)}）`);
  if (v.cure) lines.push('解除点燃、眩晕、攻击降低');
  if (typeof v.pool === 'number') lines.push(`喝下后存起 ${v.pool} 点恢复力：每场战斗结束，自动给勇者、再给宠物补满体力和魔力（体力、魔力共用这 ${v.pool} 点），用完为止；可以叠加喝`);
  if (it.kind === 'potion') lines.push(v.cure ? '只能在战斗里用，要先答对一道题；可以给自己或宠物用' : '战斗里喝要先答对一道题（答错药水留在包里）；可以给自己或宠物用');
  if (typeof v.protectTo === 'number') lines.push(v.protectTo >= 9999 ? '强化任何等级失败时，装备都不会碎' : `强化到 +${v.protectTo} 以内失败时，装备不会碎`);
  if (typeof v.skill === 'string') { const s = G().common.skills[v.skill]; if (s) lines.push(`学会技能「${s.emoji}${s.name}」：`, heroSkillText(save, s, 1)); }
  if (it.kind === 'egg') lines.push('🥚 里面是谁？孵出来才知道！'); // a mystery egg never names its pet (GDD §8)
  if (!lines.some(l => l.includes(it.desc))) lines.push(it.desc);
  if (it.kind === 'gem' && !featureOpen(save, 'socket')) lines.push(`🔒 ${featureLockText('socket')}`); // GDD §2.4
  const price = [it.price ? `🪙${it.price}` : '', it.points ? `📖${it.points}` : ''].filter(Boolean).join(' 或 ');
  if (price) lines.push(`商店价格：${price}`);
  return lines.join('\n');
}

/** a word for a set of multipliers around 1 (equipment rolls, pet aptitude) */
export function rollGrade(ms: number[]) {
  const avg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 1;
  return avg >= 1.1 ? '极品' : avg >= 1.04 ? '优秀' : avg > 0.96 ? '普通' : '一般';
}
/** base × its own roll × quality × enhance, then affixes; and the change against what is worn in that slot */
export function equipText(save: SaveData, e: EquipInstance) {
  const def = G().common.equipment[e.base], q = G().common.qualities.find(x => x.id === e.quality)!;
  const total = equipStats(e), lines: string[] = [];
  const mul = q.statMul * enhanceMul(e.enhance);
  const base: Stats = Object.fromEntries(Object.entries(pieceBase(e)).map(([k, v]) => [k, v * mul]));
  const lvOk = save.adventure.level >= pieceLevel(e);
  lines.push(`装备等级 ${pieceLevel(e)}（穿戴要求：冒险等级 ${pieceLevel(e)} 级）${lvOk ? ' ✓' : `（你现在 ${save.adventure.level} 级，还穿不了）`}`);
  lines.push(`${q.name}色（基础属性 ×${q.statMul}）${e.enhance ? `　强化 +${e.enhance}（×${enhanceMul(e.enhance).toFixed(2)}）` : ''}`);
  lines.push(`基础：${statLine(base) || '无'}`);
  if (e.dir?.rows.length) lines.push(`方向线「${G().common.dirLines?.[e.dir.id]?.name ?? ''}」：${e.dir.rows.map(a => `${attr(a.attr)?.name ?? a.attr} +${fmt(a.attr, a.value)}`).join('　')}`);
  if (e.set && G().common.setAffixes?.[e.set.id]) {
    const ws = wornSet(save, e.set.id);
    lines.push(`套装：${setTitle(ws)}　${attr(e.set.row.attr)?.name ?? e.set.row.attr} +${fmt(e.set.row.attr, e.set.row.value)}`);
    lines.push(setTierLines(ws.set, ws.count, ws.mul).map(t => `${t.on ? '✓' : ''}${t.n} 件 ${t.text}`).join('　'));
  }
  if (e.affixes.length) lines.push(`词条：${e.affixes.map(a => `${attr(a.attr)?.name ?? a.attr} +${fmt(a.attr, a.value)}`).join('　')}`);
  if (e.rerolls?.length) lines.push(`洗练：${e.rerolls.map(a => `${attr(a.attr)?.name ?? a.attr} +${fmt(a.attr, a.value)}${a.locked ? '🔒' : ''}`).join('　')}`);
  lines.push(`合计：${statLine(total) || '无'}`);
  const set = setOf(e.base);
  if (set) { const have = setProgress(wornBases(save)).find(p => p.set.id === set.id)?.have ?? 0; lines.push(`套装：${set.emoji}${set.name}（已穿 ${have} / ${set.pieces.length}）　${Object.entries(set.bonus).map(([n, st]) => `${have >= Number(n) ? '✓' : ''}${n} 件 ${statLine(st)}`).join('　')}`); }
  const slot = def.slot === 'acc' ? 'acc1' : def.slot; // rings compare with the first ring slot
  const wornUid = save.inventory.equipped[slot as keyof typeof save.inventory.equipped];
  if (wornUid && wornUid !== e.uid) {
    const worn = save.inventory.equipment.find(x => x.uid === wornUid);
    if (worn) {
      const ws = equipStats(worn), diff: Stats = {};
      for (const k of new Set([...Object.keys(total), ...Object.keys(ws)])) { const d = (total[k] ?? 0) - (ws[k] ?? 0); if (Math.abs(d) > 1e-6) diff[k] = d; }
      lines.push(`换掉身上的「${G().common.equipment[worn.base].name}${worn.enhance ? ' +' + worn.enhance : ''}」：${statLine(diff) || '属性一样'}`);
    }
  } else if (wornUid === e.uid) lines.push('正穿在身上');
  return lines.join('\n');
}

/** one short line for a skill card: its damage against the reference monster, or its shield / heal amount */
export function skillSummary(save: SaveData, s: SkillDef) {
  const st = heroStats(save), m = refMonster(save), power = s.power * skillPowerMul(save.skills.owned[s.id] ?? 1);
  const bits: string[] = [];
  if (s.power > 0 && hitsFoes(s) && m) {
    const d = expectedDamage({ stats: st, element: 'none' }, monsterCombatant(m), power, s.element, s.effects.find(f => f.kind === 'pierce')?.value ?? 0, isSpell(s));
    bits.push(`打${m.name}约 ${d.lo}–${d.hi}${s.target === 'all' ? '（全体）' : s.target === 'two' ? '（两个）' : s.target === 'three' ? '（三个）' : ''}`);
  }
  for (const f of s.effects) {
    if (f.kind === 'shield') bits.push(`护盾约 ${supportAmount(f, { level: save.adventure.level, maxHp: st.hp, maxMp: st.mp, stats: st }, st.hp)}`);
    if (f.kind === 'heal') bits.push(`回血约 ${supportAmount(f, { level: save.adventure.level, maxHp: st.hp, maxMp: st.mp, stats: st }, st.hp)}`);
    if (f.kind === 'stun') bits.push(`${f.chance !== undefined && f.chance < 1 ? Math.round(f.chance * 100) + '% ' : ''}晕 ${f.turns ?? 1} 回合`);
    if (f.kind === 'burn') bits.push(`点燃 ${f.turns ?? 2} 回合`);
    if (f.kind === 'pierce') bits.push(`无视 ${pct(f.value)} 防御`);
    if (f.kind === 'defDown') bits.push('减防');
    if (f.kind === 'resDown') bits.push('减抗');
    if (f.kind === 'atkDown') bits.push(`${f.chance !== undefined && f.chance < 1 ? Math.round(f.chance * 100) + '% ' : ''}降攻`);
    if (f.kind === 'combo') bits.push(`连击 +${pct(f.value)}`);
    if (f.kind === 'multi') bits.push(`${f.value} 段`);
    if (f.kind === 'crit') bits.push(`暴击 +${pct(f.value)}`);
    if (f.kind === 'cleanse') bits.push('解除负面状态');
    if (f.kind === 'atkUp') bits.push(`攻击 +${pct(f.value)}`);
    if (f.kind === 'spdUp') bits.push(`速度 +${pct(f.value)}`);
    if (f.kind === 'defUp') bits.push(`防御 +${pct(f.value)}`);
    if (f.kind === 'resUp') bits.push(`抗性 +${pct(f.value)}`);
    if (f.kind === 'sleep') bits.push(`${f.chance !== undefined && f.chance < 1 ? Math.round(f.chance * 100) + '% ' : ''}昏睡 ${f.turns ?? 1} 回合`);
    if (f.kind === 'confuse') bits.push(`${f.chance !== undefined && f.chance < 1 ? Math.round(f.chance * 100) + '% ' : ''}迷惑 ${f.turns ?? 1} 回合`);
  }
  return bits.length ? bits.join(' · ') : s.desc;
}
