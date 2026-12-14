/* Pet aptitude, names and releasing (GDD §8 资质). A pet the child hatches has its own aptitude: each starting stat is
   cfg.petStatRoll (0.5–1.0) of the species' table value (the table is the best possible), and one growth rate (成长率)
   in cfg.petGrowthRoll scales its per-level growth and what each attribute point gives. Pets without an aptitude
   (fairy-tale friends, the starter) get the species' own rate.
   2026-12-11: the table now also carries a species growth rate (`rate`, 0.85–1.24): the final 成长率 = species rate ×
   aptitude, so a 追击 wolf really grows faster than a 血盾 turtle instead of every pet showing 1.00. */
import { cfg, G } from '../data/content';
import type { PetDef, PetRole } from '../data/types';
import type { Rng } from '../rng';
import type { PetInstance, SaveData } from './save';

export type PetApt = NonNullable<PetInstance['apt']>;
const KEYS = ['hp', 'atk', 'def', 'spd'];
const r2 = (x: number) => Math.round(x * 100) / 100;
const within = (x: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, x));

/** a fresh aptitude: every starting stat and the growth rate rolled inside their config ranges */
export function rollApt(rng: Rng): PetApt {
  const roll = ([lo, hi]: [number, number]) => r2(lo + rng() * (hi - lo));
  return { stats: Object.fromEntries(KEYS.map(k => [k, roll(cfg().petStatRoll)])), rate: roll(cfg().petGrowthRoll) };
}
/** this pet's share of the table's starting value for one stat (1 = full). Old saves rolled 0.9–1.1: read inside the range. */
export function aptStat(p: PetInstance, k: string): number {
  const v = p.apt?.stats?.[k];
  return v === undefined ? 1 : within(v, cfg().petStatRoll);
}
/** the species' own growth rate (1 = the old standard); 1 for a table row that has none yet */
export const speciesRate = (base: string) => G().common.pets[base]?.rate ?? 1;
/** this pet's final growth rate: the species' `rate` × its own aptitude (0.70–1.00). Old saves kept one multiplier per
 *  stat: their mean, inside the range. */
export function growthRate(p: PetInstance): number {
  return r2(speciesRate(p.base) * aptRate(p));
}
/** the pet's own aptitude part of the growth rate (cfg.petGrowthRoll, 1 = full), without the species' rate — what
 *  the 资质 grade is judged on. Old saves kept one multiplier per stat: their mean, inside the range. */
export function aptRate(p: PetInstance): number {
  const a = p.apt;
  if (!a) return 1;
  if (typeof a.rate === 'number') return within(a.rate, cfg().petGrowthRoll);
  const g = Object.values(a.growth ?? {});
  return g.length ? within(r2(g.reduce((x, y) => x + y, 0) / g.length), cfg().petGrowthRoll) : 1;
}

/** 五大定位的名字（GDD §8）与细分流派的名字 */
export const ROLE_NAMES: Record<PetRole, string> = { physical: '物理攻击', magic: '魔法', defense: '防御', hp: '血量', support: '辅助' };
export const STYLE_NAMES: Record<string, string> = {
  combo: '连击', crit: '暴击', pierce: '破防', chase: '击杀追击',
  spell_combo: '法术连击', spell_crit: '法术暴击', spell_pen: '法术穿透', spell_aoe: '法术群攻',
  tank: '减伤', thorns: '反震', guard: '每回合护盾',
  lifesteal: '吸血', regen: '再生', bulwark: '血盾',
  heal: '治疗', shield: '护盾', atk_up: '加攻', spd_up: '加速', def_up: '加防', res_up: '加抗性',
};
/** "物理攻击 · 连击" — the main role only (for a short title) */
export const petMainRoleTag = (d: Pick<PetDef, 'role' | 'style'>) => `${ROLE_NAMES[d.role] ?? '宠物'} · ${STYLE_NAMES[d.style] ?? d.style}`;
/** "物理攻击 · 连击" for the pet card, the book and the evolution picker; a mixed pet reads
 *  "物理攻击 · 连击 / 血量 · 再生" (GDD §8 混合定位) */
export const petRoleTag = (d: Pick<PetDef, 'role' | 'style' | 'role2' | 'style2'>) => {
  const sub = d.role2 && d.style2 ? ` / ${ROLE_NAMES[d.role2] ?? ''} · ${STYLE_NAMES[d.style2] ?? d.style2}` : '';
  return petMainRoleTag(d) + sub;
};
/** a word for the whole roll: where its average sits between the lowest and the best possible (0..1) */
export function petGrade(apt: { stats: Record<string, number>; rate?: number }): string {
  const [slo, shi] = cfg().petStatRoll, [glo, ghi] = cfg().petGrowthRoll;
  const st = Object.values(apt.stats).map(v => (within(v, [slo, shi]) - slo) / (shi - slo));
  const gr = ((apt.rate ?? ghi) - glo) / (ghi - glo);
  const t = (st.reduce((a, b) => a + b, 0) / Math.max(1, st.length) + gr) / 2;
  return t >= 0.85 ? '极品' : t >= 0.6 ? '优秀' : t >= 0.35 ? '普通' : '一般';
}

/** the name shown for a pet: its own name, else the species' */
export const petName = (p: PetInstance) => p.name || G().common.pets[p.base]?.name || p.base;
/** give a pet its own name (trimmed, at most cfg.petNameMax characters); an empty name goes back to the species name */
export function renamePet(save: SaveData, uid: string, name: string) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '没有这只宠物' };
  const n = [...name.trim()].slice(0, cfg().petNameMax).join('');
  if (n) p.name = n; else delete p.name;
  return { ok: true, why: '' };
}
/** a fairy-tale friend (some region's storyPet, any form of its line) */
export function isStoryPet(base: string): boolean {
  const line = new Set<string>([base]);
  for (let grew = true; grew;) { // walk the evolution table both ways
    grew = false;
    for (const e of G().common.petEvolutions) if (line.has(e.from) !== line.has(e.to)) { line.add(e.from); line.add(e.to); grew = true; }
  }
  return G().regions.some(r => r.storyPet && line.has(r.storyPet));
}
/** let a pet go: never the one going first, a fairy-tale friend, or the last pet */
export function releasePet(save: SaveData, uid: string) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '没有这只宠物' };
  if (save.pets.length <= 1) return { ok: false, why: '只剩这一只了，留着它吧' };
  if (save.activePet === uid) return { ok: false, why: '首发的宠物不能放生，先换一只首发' };
  if (isStoryPet(p.base)) return { ok: false, why: '童话伙伴不能放生' };
  save.pets = save.pets.filter(x => x.uid !== uid);
  return { ok: true, why: `${petName(p)} 回到大自然去了` };
}
/** 星泉露 (2026-12-15): roll a pet's aptitude again (starting-stat shares and growth rate), keeping its level and points.
 *  A fairy-tale friend or the starter has no aptitude (it is already full) and cannot take one. */
export function rerollApt(save: SaveData, uid: string, rng: Rng) {
  const p = save.pets.find(x => x.uid === uid);
  if (!p) return { ok: false, why: '没有这只宠物', apt: null };
  if (!p.apt) return { ok: false, why: '这只宠物的资质已经是满的，不用星泉露', apt: null };
  p.apt = rollApt(rng);
  return { ok: true, why: '', apt: p.apt };
}
/** room for one more pet (cfg.petMax) */
export const petsFull = (save: SaveData) => save.pets.length >= cfg().petMax;
