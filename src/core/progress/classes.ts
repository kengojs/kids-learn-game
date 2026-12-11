/* Hero classes and skill learning (GDD §5 职业与技能). Up to cfg.classLevel everyone has the 通用 skills only; then
   the hero picks 战士 or 魔法师 (free the first time, cfg.classChangePoints study points to change later; skills of
   the other class stay learnt but cannot be used). Each school has four tiers, learnt in order, each needing only an
   adventure level (10 / 20 / 30 / 40, 2026-12-03: no words-learnt gate any more) and study points.
   Pets know the skill of every form on their evolution path: one more skill per evolution. */
import { cfg, G } from '../data/content';
import type { HeroClass, SkillDef, SkillSchool } from '../data/types';
import type { SaveData } from './save';

export const classOf = (save: SaveData): HeroClass => save.skills.cls ?? '';
export const classDef = (id: HeroClass) => cfg().classes.find(c => c.id === id);
/** 2026-12-12: after a rebirth the hero may learn any 3 schools (including the 辅助 ones), whatever the class */
export const rebirthed = (save: SaveData) => (save.adventure.rebirth ?? 0) > 0;
/** the 3 schools a reborn hero picked (empty until picked) */
export const chosenSchools = (save: SaveData) => save.skills.schools ?? [];
export const schoolsOf = (cls: HeroClass | 'support'): SkillSchool[] => cfg().skillSchools.filter(s => s.cls === cls);
export const allSchools = (): SkillSchool[] => cfg().skillSchools;
export const schoolOf = (sk: SkillDef) => cfg().skillSchools.find(s => s.id === sk.school);
export const schoolName = (id: string) => cfg().skillSchools.find(s => s.id === id)?.name ?? id;
/** the four skills of a school, tier 1 → 4 */
export const schoolSkills = (school: string) => Object.values(G().common.skills).filter(k => k.school === school && k.cls !== 'pet').sort((a, b) => a.tier - b.tier);
/** 通用 skills: the hero's own, whatever the class (武器敲击, 火球术, 岩石护盾, 圣光). The fairy-tale partners' skills
   are class-less too but have no tier, so they are not the hero's. */
export const commonSkills = () => Object.values(G().common.skills).filter(k => k.cls === '' && (k.tier as unknown) !== '');
/** the hero may pick a class now (level reached, none picked yet) */
export const classDue = (save: SaveData) => !classOf(save) && save.adventure.level >= cfg().classLevel;

/** pick (or change) the class. The first pick is free; a change costs cfg.classChangePoints. Skills of the other
   class leave the loadout (they stay learnt for a change back). */
export function chooseClass(save: SaveData, cls: 'warrior' | 'mage') {
  const cur = classOf(save);
  if (save.adventure.level < cfg().classLevel) return { ok: false, why: `${cfg().classLevel} 级才能选职业` };
  if (cur === cls) return { ok: false, why: '已经是这个职业了' };
  const cost = cur ? cfg().classChangePoints : 0;
  if (save.currencies.points < cost) return { ok: false, why: `转职要 ${cost} 学识积分` };
  save.currencies.points -= cost;
  save.skills.cls = cls;
  save.skills.loadout = save.skills.loadout.filter(id => usableClass(save, G().common.skills[id]));
  if (!save.skills.loadout.length) save.skills.loadout = ['strike'];
  return { ok: true, why: `成为了${classDef(cls)?.name}！`, cost };
}

/** this skill belongs to the hero's class (or to everyone). A reborn hero instead uses the 3 schools they picked;
 *  the 辅助 schools are only open after a rebirth (2026-12-12). */
export function usableClass(save: SaveData, sk?: SkillDef) {
  if (!sk || sk.cls === 'pet') return false;
  if (!sk.cls) return true;
  if (rebirthed(save)) return !!sk.school && chosenSchools(save).includes(sk.school);
  return sk.cls === classOf(save);
}

/** the gates of one skill, each with whether it is met (for the skills page) */
export function skillNeeds(save: SaveData, sk: SkillDef) {
  const out: { what: string; ok: boolean }[] = [];
  if (sk.cls && sk.cls !== 'pet') {
    if (rebirthed(save)) out.push({ what: `转生后选的「${schoolName(sk.school)}」系（最多 3 个）`, ok: chosenSchools(save).includes(sk.school) });
    else if (sk.cls === 'support') out.push({ what: '转生后才能学辅助系', ok: false });
    else out.push({ what: `${classDef(sk.cls)?.name}`, ok: classOf(save) === sk.cls });
  }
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
/** learn a class skill on the skills page: the gates, then its study points */
export function learnSkill(save: SaveData, id: string) {
  const chk = learnCheck(save, id);
  if (!chk.ok) return chk;
  const cost = G().common.skills[id].learnPoints;
  if (save.currencies.points < cost) return { ok: false, why: `学识积分不够（要 ${cost}）` };
  save.currencies.points -= cost; save.skills.owned[id] = 1;
  return { ok: true, why: `学会了「${G().common.skills[id].name}」！` };
}

/** 转生后重选 3 个系（免费，随时可改）：必须是 3 个已知的系；换掉某个系时，它已经学会的技能留在记录里，
 *  但只有选中的系能在战斗里用（loadout 会被重新过滤） */
export function pickSchools(save: SaveData, ids: string[]) {
  if (!rebirthed(save)) return { ok: false as const, why: '转生后才能自己选系' };
  const all = new Set(cfg().skillSchools.map(s => s.id));
  const list = [...new Set(ids)].filter(x => all.has(x));
  if (list.length !== 3) return { ok: false as const, why: '要选 3 个系' };
  save.skills.schools = list;
  save.skills.loadout = save.skills.loadout.filter(id => usableClass(save, G().common.skills[id]));
  if (!save.skills.loadout.length) save.skills.loadout = ['strike'];
  return { ok: true as const, why: `已选：${list.map(schoolName).join('、')}` };
}

/** a pet's skills: the skill of every form from its first form to this one (one more per evolution) */
export function petSkillIds(base: string): string[] {
  const path = [base];
  for (let id = base, e; (e = G().common.petEvolutions.find(x => x.to === id));) { id = e.from; path.unshift(id); }
  const ids = path.map(id => G().common.pets[id]?.skill).filter((x): x is string => !!x && !!G().common.skills[x]);
  return [...new Set(ids)];
}
