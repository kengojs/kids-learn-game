/* Hero skill schools (GDD §5 技能). 2026-12-12: there are no classes and no class change any more. From
   level 10 a hero picks one of the 15 schools (4 战士, 5 魔法师, 6 辅助), a second from 15 and a third from 25
   (cfg.schoolSlotLevels, by the best level reached, so a rebirth keeps them). Taking a school into a free slot is free;
   forgetting one costs cfg.schoolForgetCost (study points and gold) and wipes that school's learnt skills and levels.
   Only the chosen schools' skills are learnt and used. A rebirth gives no schools of its own; it raises the skill
   level cap instead (shop.ts skillLevelCap). Each school has four tiers, learnt in order, each needing an adventure level (10 / 20 / 30 / 40) and study
   points. Pets know the skill of every form on their evolution path: one more skill per evolution. */
import { cfg, G } from '../data/content';
import type { HeroClass, SkillDef, SkillSchool } from '../data/types';
import type { SaveData } from './save';

export const classDef = (id: HeroClass) => cfg().classes.find(c => c.id === id);
/** the hero was reborn at least once */
export const rebirthed = (save: SaveData) => (save.adventure.rebirth ?? 0) > 0;
/** the 3 schools the hero picked (empty until picked) */
export const chosenSchools = (save: SaveData) => save.skills.schools ?? [];
export const schoolsOf = (cls: HeroClass | 'support'): SkillSchool[] => cfg().skillSchools.filter(s => s.cls === cls);
export const allSchools = (): SkillSchool[] => cfg().skillSchools;
/** the schools a hero may pick: every one (辅助 too, 2026-12-12) */
export const pickableSchools = (_save?: SaveData): SkillSchool[] => cfg().skillSchools;
export const schoolOf = (sk: SkillDef) => cfg().skillSchools.find(s => s.id === sk.school);
export const schoolName = (id: string) => cfg().skillSchools.find(s => s.id === id)?.name ?? id;
/** the four skills of a school, tier 1 → 4 */
export const schoolSkills = (school: string) => Object.values(G().common.skills).filter(k => k.school === school && k.cls !== 'pet').sort((a, b) => a.tier - b.tier);
/** 通用 skills: the hero's own, whatever the schools (武器敲击, 火球术, 岩石护盾, 圣光). The fairy-tale partners' skills
   are school-less too but have no tier, so they are not the hero's. */
export const commonSkills = () => Object.values(G().common.skills).filter(k => k.cls === '' && (k.tier as unknown) !== '');
/** the most schools a hero can ever have (one per cfg.schoolSlotLevels entry) */
export const schoolSlotsMax = () => cfg().schoolSlotLevels.length;
/** how many schools this hero may have now: one per cfg.schoolSlotLevels level reached (best level, kept by a rebirth) */
export const schoolSlots = (save: SaveData) => {
  const lv = Math.max(save.adventure.level, save.adventure.bestLevel ?? 0);
  return cfg().schoolSlotLevels.filter(l => lv >= l).length;
};
/** the level that opens the next school slot (undefined when all are open) */
export const nextSlotLevel = (save: SaveData) => cfg().schoolSlotLevels[schoolSlots(save)];
/** the hero may pick a school at all (the first slot is open) */
export const schoolsOpen = (save: SaveData) => schoolSlots(save) > 0;
/** a slot is free: the hero should pick a school now */
export const schoolsDue = (save: SaveData) => chosenSchools(save).length < schoolSlots(save);

/** this skill may be used: a 通用 skill always, a school skill only when its school is one of the 3 picked */
export function usableClass(save: SaveData, sk?: SkillDef) {
  if (!sk || sk.cls === 'pet') return false;
  if (!sk.cls) return true;
  return !!sk.school && chosenSchools(save).includes(sk.school);
}

/** the gates of one skill, each with whether it is met (for the skills page) */
export function skillNeeds(save: SaveData, sk: SkillDef) {
  const out: { what: string; ok: boolean }[] = [];
  if (sk.cls && sk.cls !== 'pet') {
    out.push({ what: `选了「${schoolName(sk.school)}」系`, ok: chosenSchools(save).includes(sk.school) });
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
/** learn a school skill on the skills page: the gates, then its study points */
export function learnSkill(save: SaveData, id: string) {
  const chk = learnCheck(save, id);
  if (!chk.ok) return chk;
  const cost = G().common.skills[id].learnPoints;
  if (save.currencies.points < cost) return { ok: false, why: `学识积分不够（要 ${cost}）` };
  save.currencies.points -= cost; save.skills.owned[id] = 1;
  return { ok: true, why: `学会了「${G().common.skills[id].name}」！` };
}

/** take a school into a free slot (free of charge) */
export function addSchool(save: SaveData, id: string) {
  const sc = allSchools().find(x => x.id === id);
  if (!sc) return { ok: false as const, why: '没有这个系' };
  const have = chosenSchools(save), slots = schoolSlots(save);
  if (have.includes(id)) return { ok: false as const, why: '已经选了这个系' };
  if (have.length >= slots) {
    const next = nextSlotLevel(save);
    return { ok: false as const, why: slots === 0 ? `${cfg().schoolSlotLevels[0]} 级才能选系` : next ? `${next} 级才能再选一个系，或者先遗忘一个` : '系选满了，先遗忘一个' };
  }
  save.skills.schools = [...have, id];
  return { ok: true as const, why: `选了「${sc.name}」系！` };
}

/** what forgetting a school costs (cfg.schoolForgetCost) */
export const forgetCost = () => cfg().schoolForgetCost;
/** forget a school: pay study points and gold; its learnt skills (and their levels) are gone and leave the loadout,
 *  and the slot is free for another school */
export function forgetSchool(save: SaveData, id: string) {
  if (!chosenSchools(save).includes(id)) return { ok: false as const, why: '没有选这个系' };
  const c = forgetCost();
  if (save.currencies.points < c.points) return { ok: false as const, why: `学识积分不够（要 ${c.points}）` };
  if (save.currencies.gold < c.gold) return { ok: false as const, why: `金币不够（要 ${c.gold}）` };
  save.currencies.points -= c.points; save.currencies.gold -= c.gold;
  save.skills.schools = chosenSchools(save).filter(x => x !== id);
  const gone = schoolSkills(id).map(k => k.id);
  for (const k of gone) delete save.skills.owned[k];
  save.skills.loadout = save.skills.loadout.filter(k => !gone.includes(k));
  if (!save.skills.loadout.length) save.skills.loadout = ['strike'];
  return { ok: true as const, why: `遗忘了「${schoolName(id)}」系，可以再选一个新系` };
}

/** a pet's skills: the skill of every form from its first form to this one (one more per evolution) */
export function petSkillIds(base: string): string[] {
  const path = [base];
  for (let id = base, e; (e = G().common.petEvolutions.find(x => x.to === id));) { id = e.from; path.unshift(id); }
  const ids = path.map(id => G().common.pets[id]?.skill).filter((x): x is string => !!x && !!G().common.skills[x]);
  return [...new Set(ids)];
}
