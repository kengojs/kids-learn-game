/* Hero skill schools (GDD §5.5; design/skills-equipment-v3.md §2, 2026-12-14). There are no classes, no school slots
   and no forgetting: every one of the 12 schools (重击 / 连击 / 横扫, 火 / 水 / 风 / 雷, 土 抗性加攻 / 木 治护 /
   破甲, 昏睡 / 混乱) is open to every hero, and the loadout mixes them freely. Each school has four tiers, learnt in order, each
   needing an adventure level (10 / 20 / 30 / 40) and study points. A rebirth raises the skill level cap
   (shop.ts skillLevelCap). Pets know the skill of every form on their evolution path: one more skill per evolution. */
import { cfg, G } from '../data/content';
import type { HeroClass, SkillDef, SkillSchool } from '../data/types';
import type { SaveData } from './save';

export const classDef = (id: HeroClass) => cfg().classes.find(c => c.id === id);
/** the hero was reborn at least once */
export const rebirthed = (save: SaveData) => (save.adventure.rebirth ?? 0) > 0;
export const allSchools = (): SkillSchool[] => cfg().skillSchools;
export const schoolOf = (sk: SkillDef) => cfg().skillSchools.find(s => s.id === sk.school);
export const schoolName = (id: string) => cfg().skillSchools.find(s => s.id === id)?.name ?? id;
/** a school's group for the skills page: 物理 / 魔法 / 辅助 / 控制 */
export const schoolGroup = (sc: SkillSchool) => sc.group ?? (sc.cls === 'warrior' ? '物理' : sc.cls === 'mage' ? '魔法' : '辅助');
/** the four skills of a school, tier 1 → 4 */
export const schoolSkills = (school: string) => Object.values(G().common.skills).filter(k => k.school === school && k.cls !== 'pet').sort((a, b) => a.tier - b.tier);
/** 通用 skills: the hero's own, whatever the schools (普通攻击 only, since 2026-12-14). The fairy-tale partners' skills
   are school-less too but have no tier, so they are not the hero's. */
export const commonSkills = () => Object.values(G().common.skills).filter(k => k.cls === '' && (k.tier as unknown) !== '');

/** this skill may be used by the hero: any hero skill (no classes or school slots any more); never a pet's */
export function usableClass(_save: SaveData, sk?: SkillDef) {
  return !!sk && sk.cls !== 'pet';
}

/** the gates of one skill, each with whether it is met (for the skills page) */
export function skillNeeds(save: SaveData, sk: SkillDef) {
  const out: { what: string; ok: boolean }[] = [];
  if (sk.tier > 1) {
    const prev = schoolSkills(sk.school).find(k => k.tier === sk.tier - 1);
    if (prev) out.push({ what: `先学会「${prev.name}」`, ok: !!save.skills.owned[prev.id] });
  }
  if (sk.unlockLevel > 1) out.push({ what: `冒险 ${sk.unlockLevel} 级`, ok: save.adventure.level >= sk.unlockLevel });
  return out;
}

/** can the hero learn this skill now? (study points are checked when paying) */
export function learnCheck(save: SaveData, id: string) {
  const sk = G().common.skills[id];
  if (!sk || sk.cls === 'pet') return { ok: false, why: '没有这个技能' };
  if (save.skills.owned[id]) return { ok: false, why: '已经学会了' };
  const miss = skillNeeds(save, sk).find(n => !n.ok);
  if (miss) return { ok: false, why: `还需要：${miss.what}` };
  return { ok: true, why: '' };
}
/** learn a school skill on the skills page: the gates, then its study points */
export function learnSkill(save: SaveData, id: string) {
  const chk = learnCheck(save, id);
  if (!chk.ok) return chk;
  const cost = G().common.skills[id].learnPoints;
  if (save.currencies.points < cost) return { ok: false, why: `学识积分不够（要 ${cost}）` };
  save.currencies.points -= cost; save.skills.owned[id] = 1;
  return { ok: true, why: `学会了「${G().common.skills[id].name}」！` };
}

/** a pet's skills: the skill of every form from its first form to this one (one more per evolution) */
export function petSkillIds(base: string): string[] {
  const path = [base];
  for (let id = base, e; (e = G().common.petEvolutions.find(x => x.to === id));) { id = e.from; path.unshift(id); }
  const ids = path.map(id => G().common.pets[id]?.skill).filter((x): x is string => !!x && !!G().common.skills[x]);
  return [...new Set(ids)];
}
