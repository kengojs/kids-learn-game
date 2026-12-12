/* 宠物详情 (2026-12-12, user: tapping a pet shows its starting values, the points put in, resistances and exp).
   One card over the pet list: on the left the pet, its aptitude, growth rate, exp bar and points; on the right a table
   that takes each stat apart — 初值 (its own roll of the species' best) + 升级成长 + 加点 + 宠物特性 = 现在 —, then its
   resistance to every element (and what it is weak to) and its other attributes. 技能详情 opens the skills text. */
import Phaser from 'phaser';
import { C, W, H, Button, Bar, text, cardShape } from './kit';
import { charArt } from './actor';
import { sfx } from '../core/audio';
import { G, cfg } from '../core/data/content';
import type { PetInstance, SaveData } from '../core/progress/save';
import { aptRate, aptStat, growthRate, petGrade, petName, petRoleTag } from '../core/progress/pets';
import { petPointBonus, petPointsFree, petPointsTotal } from '../core/progress/points';
import { petInstStats, attr, ELEMENTS, fmt, weakTo } from '../core/stats/stats';
import { petNeed } from '../core/progress/adventure';
import { petMaxMp, petNow } from '../core/progress/vitals';

/** the rows of the stat table, in this order (a row shows only when the pet has that stat at all) */
const ROWS = ['hp', 'atk', 'patk', 'matk', 'def', 'spd', 'mp'];
const r1 = (x: number) => Math.round(x * 10) / 10;
const num = (x: number) => (Math.abs(x) < 0.05 ? '—' : String(r1(x)));

/** one stat taken apart: the species' best start, this pet's start, level growth, points, the species' passive, now */
export function petStatParts(p: PetInstance) {
  const d = G().common.pets[p.base], rate = growthRate(p), pts = petPointBonus(p), now = petInstStats(p).stats;
  return ROWS.map(k => {
    const best = d.stats[k] ?? 0, start = best * aptStat(p, k), grow = (d.growth[k] ?? 0) * rate * (p.level - 1);
    const point = pts[k] ?? 0, passive = d.passive[k] ?? 0, cur = k === 'mp' ? petMaxMp(p) : now[k] ?? 0;
    return { k, name: attr(k)?.name ?? k, best, start, grow, point, passive, now: cur };
  }).filter(r => r.best || r.grow || r.point || r.passive || r.now);
}

/** opens the detail card; `skills` is the 技能详情 text (title, body) shown by the button */
export function petDetail(scene: Phaser.Scene, save: SaveData, p: PetInstance, skills: { title: string; open: () => void }) {
  sfx.tap();
  const d = G().common.pets[p.base], ps = petInstStats(p).stats, el = G().common.elements.find(e => e.id === d.element);
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, C.ink, 0.5).setInteractive().setDepth(1400);
  const cw = 1180, ch = 720, box = scene.add.container(W / 2, H / 2).setDepth(1401);
  const close = () => { shade.destroy(); box.destroy(); };
  shade.on('pointerdown', close);
  box.add(cardShape(scene, cw, ch, 30, C.surface, C.line, { shadow: 14, wood: true }));
  box.add(text(scene, 0, -ch / 2 + 40, `${d.emoji} ${petName(p)}  Lv ${p.level}${p.name ? `（${d.name}）` : ''}`, 30, { display: true }));
  box.add(text(scene, 0, -ch / 2 + 76, petRoleTag(d), 16, { color: C.muted, weight: 800 }));

  // ---- left: the pet, aptitude, exp, points ----
  const LX = -cw / 2 + 190;
  box.add(charArt(scene, LX, -170, p.base, d.emoji, 150));
  const left: [string, number?][] = [
    [`${el?.emoji ?? ''} ${el?.name ?? ''}属性　❤️ ${petNow(p).hp}/${ps.hp}　🔷 ${petNow(p).mp}/${petMaxMp(p)}`],
    [p.apt ? `资质：${petGrade({ stats: p.apt.stats, rate: aptRate(p) })}` : '资质：满资质（童话伙伴 / 初始伙伴）', C.leaf],
    [`成长率 ${growthRate(p).toFixed(2)}（物种 ${(d.rate ?? 1).toFixed(2)} × 资质 ${aptRate(p).toFixed(2)}）`],
  ];
  let y = -60;
  for (const [s, color] of left) { box.add(text(scene, LX, y, s, 17, { weight: 800, color: color ?? C.ink, wrap: 330 })); y += 34; }
  // exp: this level's bar, and the level cap (a pet can be petLevelLead levels above the hero)
  const need = petNeed(p.level), cap = save.adventure.level + cfg().petLevelLead, atCap = p.level >= cap;
  const bar = new Bar(scene, LX, y + 8, 300, 22, C.sun).set(Math.min(1, p.exp / Math.max(1, need)));
  box.add([bar, text(scene, LX, y + 8, `经验 ${Math.floor(p.exp)} / ${need}`, 14, { weight: 900 })]);
  y += 40;
  box.add(text(scene, LX, y, atCap ? `已到上限 Lv ${cap}：勇者升级后才能再长` : `还差 ${Math.max(0, Math.ceil(need - p.exp))} 经验升 Lv ${p.level + 1}（上限 Lv ${cap}）`, 14, { color: atCap ? C.coral : C.muted, wrap: 330 }));
  y += 40;
  const spentPts = petPointsTotal(p) - petPointsFree(p);
  box.add(text(scene, LX, y, `属性点：已加 ${spentPts}，还剩 ${petPointsFree(p)}`, 17, { weight: 800, color: petPointsFree(p) > 0 ? C.coral : C.ink }));
  y += 30;
  const alloc = Object.entries(p.alloc ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${attr(k)?.name ?? k} ${n} 点`).join('、');
  box.add(text(scene, LX, y, alloc ? `加在：${alloc}` : '还没加过点', 14, { color: C.muted, wrap: 330 }));

  // ---- right: the stat table ----
  const TX = -cw / 2 + 400, cols = [0, 130, 270, 390, 490, 600], heads = ['属性', '初值', '升级成长', '加点', '宠物特性', '现在'];
  let ty = -ch / 2 + 120;
  heads.forEach((h, i) => box.add(text(scene, TX + cols[i], ty, h, 16, { weight: 900, color: C.muted }).setOrigin(0, 0.5)));
  ty += 30;
  for (const r of petStatParts(p)) {
    const startTxt = r.best ? `${num(r.start)}（满 ${num(r.best)}·${Math.round(aptStat(p, r.k) * 100)}%）` : '—';
    const cells = [r.name, startTxt, r.grow ? `+${num(r.grow)}` : '—', r.point ? `+${num(r.point)}` : '—', r.passive ? `+${num(r.passive)}` : '—', String(Math.round(r.now))];
    cells.forEach((c, i) => box.add(text(scene, TX + cols[i], ty, c, i === 1 ? 14 : 17, { weight: i === 0 || i === 5 ? 900 : 700, color: i === 5 ? C.blue : C.ink }).setOrigin(0, 0.5)));
    ty += 32;
  }
  box.add(text(scene, TX, ty + 2, `初值 = 这只宠物的资质 × 物种满值；每升 1 级按成长率长；加点和宠物特性另算。`, 13, { color: C.muted, align: 'left', wrap: 720 }).setOrigin(0, 0.5));

  // ---- resistances: every element, and what it is weak to ----
  ty += 40;
  box.add(text(scene, TX, ty, '元素抗性', 18, { weight: 900 }).setOrigin(0, 0.5));
  ty += 34;
  const weak = weakTo(d.element);
  ELEMENTS.forEach((e, i) => {
    const def = G().common.elements.find(x => x.id === e), v = (ps[`res_${e}`] ?? 0) + (ps.res_all ?? 0), x = TX + i * 102;
    box.add(cardShape(scene, 94, 54, 12, weak.includes(e) ? C.coralSoft : C.bg, weak.includes(e) ? C.coral : C.line, { strokeW: 2 }).setPosition(x + 47, ty + 8));
    box.add(text(scene, x + 47, ty - 4, `${def?.emoji ?? ''}${def?.name ?? e}`, 14, { weight: 800 }));
    box.add(text(scene, x + 47, ty + 18, weak.includes(e) ? `怕 · ${Math.round(v * 100)}%` : `${Math.round(v * 100)}%`, 14, { weight: 900, color: weak.includes(e) ? C.coral : v > 0 ? C.leaf : C.muted }));
  });
  ty += 48;
  box.add(text(scene, TX, ty, weak.length ? `被${weak.map(w => G().common.elements.find(x => x.id === w)?.name).join('、')}属性打会更疼；抗性越高，受到这种属性的伤害越少。` : '抗性越高，受到这种属性的伤害越少。', 13, { color: C.muted, wrap: 720, align: 'left' }).setOrigin(0, 0.5));

  // ---- other attributes (crit, lifesteal, …) ----
  ty += 34;
  const other = Object.entries(ps).filter(([k, v]) => v && !ROWS.includes(k) && !k.startsWith('res_')).map(([k, v]) => `${attr(k)?.name ?? k} ${fmt(k, v)}`);
  box.add(text(scene, TX, ty, `其他：${other.length ? other.join('　') : '没有'}`, 15, { weight: 800, wrap: 720, align: 'left' }).setOrigin(0, 0.5));

  box.add(new Button(scene, 150, ch / 2 - 52, { label: '关闭', kind: 'go', w: 200, h: 60, size: 24, onClick: close }));
  box.add(new Button(scene, -150, ch / 2 - 52, { label: '技能详情', emoji: '📜', kind: 'alt', w: 220, h: 60, size: 22, onClick: () => skills.open() }));
  box.setScale(0.9); scene.tweens.add({ targets: box, scale: 1, duration: 180, ease: 'Back.out' });
}
