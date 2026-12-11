import type { SkillEffect, Stats } from '../data/types';

/** who casts a support skill: what a flat shield or heal scales with */
export interface Caster { level?: number; maxHp: number; maxMp?: number; stats: Stats }

/** the caster stat a flat effect scales with: 'hp' = max 体力, 'mp' = max 魔力, anything else = that stat */
export function casterStat(from: Caster, stat: string): number {
  return stat === 'hp' ? from.maxHp : stat === 'mp' ? (from.maxMp ?? from.stats.mp ?? 0) : (from.stats[stat] ?? 0);
}

/** How big a shield or heal effect is (GDD §8.1, 2026-12-11).
    Pet skills carry `stat`: a fixed amount, flat + perLevel × the caster's level + ratio × the caster's `stat`, so a pet's
    shield and heal grow with the pet, not with the hero's gear-made HP (the old share of max HP was far too strong late).
    Effects without `stat` (hero skills) keep the old rule: `value` × the receiver's max HP.
    A heal adds the caster's 治疗加成 (heal_bonus). Example: supportAmount({ kind: 'heal', value: 0, stat: 'mp', flat: 20,
    perLevel: 3, ratio: 1 }, petUnit, hero.maxHp) */
export function supportAmount(fx: SkillEffect, from: Caster, targetMaxHp: number): number {
  const raw = fx.stat
    ? (fx.flat ?? 0) + (fx.perLevel ?? 0) * (from.level ?? 1) + (fx.ratio ?? 0) * casterStat(from, fx.stat)
    : targetMaxHp * fx.value;
  // 治疗加成 (heal_bonus) grows heals, 护盾增强 (shield_up) grows shields (GDD §8 辅助宠物)
  const mul = fx.kind === 'heal' ? 1 + (from.stats.heal_bonus ?? 0) : fx.kind === 'shield' ? 1 + (from.stats.shield_up ?? 0) : 1;
  return Math.max(0, Math.round(raw * mul));
}

/** "（基础 20 + 每级 3 + 魔力×1）" for a flat effect, '' for a share-of-HP one */
export function supportFormula(fx: SkillEffect, statName: (k: string) => string): string {
  if (!fx.stat) return '';
  const bits = [fx.flat ? `基础 ${fx.flat}` : '', fx.perLevel ? `每级 ${fx.perLevel}` : '', fx.ratio ? `${statName(fx.stat)}×${fx.ratio}` : ''].filter(Boolean);
  return bits.length ? `（${bits.join(' + ')}）` : '';
}
