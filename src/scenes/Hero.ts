/* Hero sheet (stats, equipment, rebirth), skills, bag and pets. */
import Phaser from 'phaser';
import { titleBonus, titleName } from '../core/progress/titles';
import { hdBgBox, skillIconKey } from '../ui/hdart';
import { WOOD, halo } from '../ui/kit';
import { C, W, H, Button, Bar, art, text, cardShape, chip, pxFrame, pxBox, slotFrame } from '../ui/kit';
import { sfx } from '../core/audio';
import { PIXEL } from '../ui/pixel';
import { enter, go, topBar, toast, dialog, scrollList, qualityColor, qualityLabel, qualityName, pointsDialog, askText, tryAct } from './common';
import { accountDialog } from '../ui/settings';
import { aptRate, aptStat, growthRate, petGrade, petMainRoleTag, petName, petRoleTag } from '../core/progress/pets';
import { heroPointsFree, petPointsFree, resetCostText, petPointGain, pointStatIds, heroPointText } from '../core/progress/points';
import { coach, guideSeen, spotOf } from '../ui/guide';
import { skillPageGuideDue, SKILL_GUIDE_SKILL } from '../core/progress/guides';
import { evolutionsFrom, evolveMissing, canEvolveSome, petRoot } from '../core/progress/evolve';
import { sortEquip, sortItems } from '../core/progress/bag';
import { statText } from './Npc';
import { G, cfg } from '../core/data/content';
import { S, commit, heroAvatar, heroLook, itemCount, type EquipInstance } from '../core/progress/save';
import { wornSlotFor, heroStats, equipStats, SLOTS, fmt, ELEMENTS, petInstStats, attr, setProgress, wornBases, weaponType, physAtk, magicAtk, atkLine, setAffixProgress, wornPieces } from '../core/stats/stats';
import { wornSet, setTitle, setTierLines } from '../ui/setaffix';
import { expNeed, levelCap, rebirthCheck, eggFor } from '../core/progress/adventure';
import { blessed, heroNow, petNow, petMaxMp, vitLine } from '../core/progress/vitals';
import { equipCheck, sellPrice, itemSellPrice, hatchCheck, toggleLoadout, loadoutMax, skillUpCost, skillLevelCap } from '../core/progress/shop';
import { rankName, gateText } from '../core/learn/engine';
import { allSchools, commonSkills, learnCheck, rebirthed, schoolGroup, schoolSkills, skillNeeds, usableClass } from '../core/progress/classes';
import { petSkillIds } from '../core/progress/classes';
import { equipCard } from '../ui/equipcard';
import { bulkEligible, stonesFor, pieceLevel, equipmentName } from '../core/forge/forge';
import { showInfo, heroSkillText, skillSummary, itemText, equipText, skillLines, refMonster, monsterCombatant } from '../ui/info';
import { expectedDamage } from '../core/battle/battle';
import { storyPetRegion } from '../story/story';
import { charArt, equipArt } from '../ui/actor';
import { heroAura } from '../ui/aura';
import { wornAura } from '../core/forge/aura';
import { gearFrame } from '../ui/gearframe';
import { petDetail } from '../ui/petdetail';
import type { EquipSlot, Element, PetDef, SkillDef } from '../core/data/types';

const SLOT_NAME: Record<EquipSlot, string> = { weapon: '武器', head: '头', body: '身体', hands: '手', feet: '脚', acc1: '饰品一', acc2: '饰品二' };
export const equipName = (e: EquipInstance) => `${equipmentName(e)}${e.enhance ? ` +${e.enhance}` : ''}`;
const EL = (id: string) => G().common.elements.find(e => e.id === id)!;

/** the hero's picture as in battle and on the creation screen: the chosen look and colours holding the worn weapon type
   (the staff look has no suffix) */
const heroPic = (s: ReturnType<typeof S>) => { const wt = weaponType(s); return heroLook(s) + (wt === 'staff' ? '' : '@' + wt); };

export class HeroScene extends Phaser.Scene {
  constructor() { super('Hero'); }
  /** 加点引导 (GDD §6.1), once, while the first points wait: the 加点 button, what one point in each stat gives, and
      that a wrong choice can be reset (the village's 'points' step brought the child here) */
  private async pointsGuide(addBtn: Button) {
    if (!this.sys.isActive()) return;
    const name = (k: string) => G().common.attributes.find(a => a.id === k)?.name ?? k;
    await coach(this, [
      { spot: spotOf(addBtn, 8), say: '这里是「加点」：升级得到的属性点，点它加到勇者身上，勇者马上变强！' },
      { spot: null, say: `每加 1 点：\n${pointStatIds().map(k => `${name(k)} → ${heroPointText(k)}`).join('\n')}\n\n拿剑、锤的战士多加攻击和体力；拿法杖的魔法师多加魔力。加错了也能「重置」。宠物升级也有属性点，在宠物页给它加。` },
    ], 'points.hero');
  }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), a = s.adventure, st = heroStats(s);
    const av = G().common.avatars.find(x => x.id === heroAvatar(s));
    // the card reaches near the bottom so the hero's picture can be as roomy as on the creation screen (2026-12-03, user:
    // the hero page should look like the character choice): the whole figure, larger, with space round it
    const L = this.add.container(250, 440);
    L.add(cardShape(this, 440, 660, 30, C.surface, C.line, { strokeW: 3 }));
    const stage = PIXEL ? hdBgBox(this, 'portrait', 392, 216) : null; // the painted study behind the hero (hdart.ts)
    if (stage) { stage.setY(-210); L.add([stage, this.add.graphics().lineStyle(4, WOOD.outline, 1).strokeRect(-198, -320, 396, 220)]); }
    const aura = heroAura(this, wornAura(s), 160); // a whole set / all orange / all red glows round the hero (GDD §7.7)
    if (aura) L.add(aura.back.setPosition(0, -212));
    L.add([charArt(this, 0, -212, heroPic(s), av?.emoji ?? '🧒', 160), // the hero's own picture (falls back to the emoji)
      ...(aura ? [aura.front.setPosition(0, -212)] : []),
      text(this, 0, -80, s.profile?.heroName ?? '', 30, { display: true }),
      // the worn 故事屋 title (GDD §10.17) on the bottom edge of the picture; a tap opens the titles
      ...(s.tales?.title ? [new Button(this, 0, -122, { label: `🎖️ ${titleName(s.tales.title)} · 技能威力 +${Math.round(titleBonus(s) * 100)}%`, kind: 'alt', w: 300, h: 34, size: 15, onClick: () => go(this, 'Tales', { tab: 'titles' }) })] : []),
      // change the name / look for gold (GDD §5.0): the creation screen in edit mode
      new Button(this, 172, -80, { label: '✏️ 修改', kind: 'ghost', w: 96, h: 40, size: 15, onClick: () => go(this, 'CreateHero', { edit: true }) }),
      // the account (online-server-spec §1.2): set / change the password, log out; opposite the rename button so the
      // top bar's gold stays visible
      new Button(this, -172, -80, { label: '👤 账号', kind: 'ghost', w: 96, h: 40, size: 15, onClick: () => void this.account() }),
      text(this, 0, -44, `冒险等级 ${a.level} / ${levelCap(a)}${a.rebirth ? `　${a.rebirth} 转` : ''}${a.awakened ? '　已觉醒' : ''}`, 18, { weight: 800 }),
      new Bar(this, 0, -18, 320, 16, C.exp).set(a.exp / expNeed(a.level, a.rebirth), false),
      text(this, 0, 6, `经验 ${a.exp} / ${expNeed(a.level, a.rebirth)}　·　魔法阶位 ${rankName(s.rank)}`, 15, { color: C.muted })]);
    // base stats, then the physical set, then the spell set (GDD §5.3); more rows than fit, so they scroll in a fixed area
    // 攻击 shows as the two numbers a hit really uses: 物理攻击 (weapon) and 魔法攻击 (spells), each 攻击 + its point bonus
    const rows = ['hp', 'mp', 'patk', 'matk', 'def', 'spd', 'crit_rate', 'crit_dmg', 'combo_rate', 'combo_count', 'pierce_rate', 'pierce_depth',
      'splash_rate', 'splash_dmg', 'spell_crit_rate', 'spell_crit_dmg', 'spell_combo_rate', 'spell_combo_count',
      'counter_rate', 'res_all', 'debuff_res', 'ctrl_hit'];
    scrollList(this, rows, { x: 250 - 205, y: 440 + 24, w: 410, h: 140 }, (id, i, layer) => {
      const at = G().common.attributes.find(x => x.id === id)!;
      const v = id === 'patk' ? physAtk(st) : id === 'matk' ? magicAtk(st) : st[id];
      layer.add(text(this, 250 - 190 + (i % 2) * 200, 440 + 42 + Math.floor(i / 2) * 32, `${at.name}  ${fmt(id, v)}`, 17, { align: 'left' }).setOrigin(0, 0.5));
    }, { key: 'hero-stats' });
    L.add(text(this, 0, 204, vitLine(s), 15, { weight: 800, color: blessed(s) ? C.leaf : C.ink, wrap: 410 }));
    const elems = ELEMENTS.flatMap(e => [['dmg_' + e, st['dmg_' + e]], ['pen_' + e, st['pen_' + e]], ['res_' + e, st['res_' + e]]]).filter(([, v]) => (v as number) > 0);
    L.add(text(this, 0, 180, elems.length ? elems.map(([k, v]) => `${G().common.attributes.find(x => x.id === k)!.name} ${fmt(k as string, v as number)}`).join('  ') : '元素加成：无', 14, { color: C.dust, wrap: 400 }));
    const chk = rebirthCheck(s);
    // 加点 is always there (GDD §6.1): it opens the add-points window, shows the free points and pulses while there are
    // some; the free points are also written on the page right above it
    const free = heroPointsFree(s);
    L.add(text(this, 0, 230, free > 0 ? `✨ 还有 ${free} 个属性点没加` : '属性点都加好了', 15, { weight: 800, color: free > 0 ? C.leaf : C.muted }));
    const addBtn = new Button(this, 105, 290, { label: `✨ 加点（${free}）`, kind: free > 0 ? 'go' : 'alt', w: 190, h: 52, pulse: free > 0,
      onClick: async () => { await pointsDialog(this, s.profile?.heroName ?? '勇者', 'hero', () => heroPointsFree(S()), () => S().adventure.alloc ?? {}, () => resetCostText(S().adventure.level)); this.scene.restart(); } });
    L.add(addBtn);
    if (free > 0) this.time.delayedCall(400, () => void this.pointsGuide(addBtn));
    // 转生 shows near the cap or after a first rebirth (cfg.rebirthShowBefore, 2026-12-15: a new player had no use for it)
    if (a.rebirth > 0 || a.awakened || a.level >= levelCap(a) - (cfg().rebirthShowBefore ?? 10)) L.add(new Button(this, -105, 290, {
      label: chk.awakening ? '✨ 觉醒' : '🔄 转生', kind: chk.ok ? 'go' : 'ghost', w: 190, h: 52,
      onClick: () => (chk.ok ? this.rebirth() : toast(this, chk.needSage ? '觉醒需要达到最高魔法阶位「贤者」' : `到 ${levelCap(a)} 级才能${chk.awakening ? '觉醒' : '转生'}`, 'bad')),
    }));

    // equipment
    text(this, 880, 120, '装备（点一下看详情、卸下；去背包里穿）', 22, { display: true });
    SLOTS.forEach((slot, i) => {
      const uid = s.inventory.equipped[slot], e = uid ? s.inventory.equipment.find(x => x.uid === uid) : undefined;
      const x = 690 + (i % 2) * 380, y = 190 + Math.floor(i / 2) * 120;
      const c = this.add.container(x, y, [e ? gearFrame(this, e.quality, 360, 104, { k: 1 }) : cardShape(this, 360, 104, 20, C.surface, C.line, { strokeW: 3 }), text(this, -160, -34, SLOT_NAME[slot], 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)]);
      if (e) {
        c.add([equipArt(this, -130, 8, e, 48), text(this, -90, -10, `${equipName(e)}（${qualityName(e.quality)}）`, 19, { weight: 800, align: 'left', color: qualityColor(e.quality), wrap: 260 }).setOrigin(0, 0.5).setMaxLines(1),
          // equipment 3.0 pieces carry more lines: two rows of stats at most, the whole list is in the detail
          text(this, -90, 6, statText(equipStats(e)), 13, { color: C.muted, align: 'left', wrap: 260 }).setOrigin(0, 0).setMaxLines(2)]);
        c.setSize(360, 104).setInteractive({ useHandCursor: true }).on('pointerup', async () => {
          const i = await dialog(this, equipText(s, e), ['卸下', '关闭'], { title: `${G().common.equipment[e.base].emoji} ${equipName(e)}`, w: 900 });
          if (i === 0 && await tryAct(this, 'equip.remove', { slot })) this.scene.restart();
        });
      } else c.add(text(this, 0, 8, '空', 20, { color: C.line }));
    });
    // the eighth cell: the sets being worn and their tiers — 套装词条 (§6) first, then 草原新手套 / PvP sets (GDD §7.1)
    const sets = setProgress(wornBases(s));
    const affix = setAffixProgress(wornPieces(s)).sort((x, y) => y.count - x.count);
    const setRows: { s: string; on: boolean }[] = [
      ...affix.map(w => { const on = setTierLines(w.set, w.count, w.mul).filter(t => t.on).map(t => `${t.n}件`).join('、'); return { s: `${w.set.emoji}${w.set.name} ${w.count}/${cfg().setAffix?.maxPieces ?? 6}${on ? '　已激活 ' + on : '　(再穿 ' + (2 - w.count) + ' 件)'}`, on: !!on }; }),
      ...sets.map(p => { const on = p.tiers.filter(t => t.on).map(t => `${t.n}件：${statText(t.stats)}`).join('；'); return { s: `${p.set.emoji}${p.set.name} ${p.have}/${p.set.pieces.length}${on ? '　' + on : '　(再穿 ' + (p.tiers[0].n - p.have) + ' 件)'}`, on: !!on }; }),
    ];
    const sc = this.add.container(1070, 550, [cardShape(this, 360, 104, 20, C.surface, setRows.some(r => r.on) ? C.leaf : C.line, { strokeW: 3 }),
      text(this, -160, -34, '套装', 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)]);
    if (!setRows.length) sc.add(text(this, 0, 8, '没穿套装部件', 16, { color: C.line }));
    setRows.slice(0, 2).forEach((r, i) => sc.add(text(this, -160, -6 + i * 34, r.s, 14, { weight: 800, color: r.on ? C.leaf : C.muted, align: 'left', wrap: 330 }).setOrigin(0, 0.5)));
  }
  /** the 账号 window (shared with the 设置 panel, ui/settings.ts) */
  private async account() { await accountDialog(this); }

  private async rebirth() {
    const s = S(), chk = rebirthCheck(s);
    const ok = await dialog(this, `${chk.awakening ? '觉醒' : '转生'}后回到 1 级，等级上限变成 ${chk.nextCap}，获得永久属性（体力+${cfg().rebirthBonus.hp} 攻击+${cfg().rebirthBonus.atk} 防御+${cfg().rebirthBonus.def}）和一种元素抗性。
这一世加的属性点会清零，其中 ${Math.round(cfg().rebirthPointKeep * 100)}%（向下取整）变成永久的额外属性点。\n学识、装备、宠物、技能全部保留。`, ['选择抗性', '再想想'], { title: chk.awakening ? '✨ 觉醒' : '🔄 转生' });
    if (ok !== 0) return;
    const els = ELEMENTS.slice(0, 4), more = ELEMENTS.slice(4);
    let i = await dialog(this, '选一种元素抗性（+5%）', [...els.map(e => EL(e).emoji + EL(e).name), '更多…'], { w: 1100 });
    let el: Element = els[i];
    if (i === els.length) { i = await dialog(this, '选一种元素抗性（+5%）', more.map(e => EL(e).emoji + EL(e).name), { w: 900 }); el = more[i]; }
    if (el === undefined || !await tryAct(this, 'hero.rebirth', { element: el })) return;
    toast(this, chk.awakening ? '觉醒成功！' : '转生成功！', 'ok');
    this.scene.restart();
  }
}

/* 技能 page (GDD §5): the schools line on top (pick or change the 3 schools, from level 10), then 通用 skills, then
   every school (战士 / 法师 / 辅助) with its four tiers in a row, the picked ones first. A card shows what the
   skill does; learnt ones go in or out of the loadout and level up; the others show their first missing gate, or a
   学习 button once every gate is met. */
export class SkillsScene extends Phaser.Scene {
  constructor() { super('Skills'); }
  /** the guided skill's card and its 升级 button, and the loadout line (for the 换技能 / 升级 guides) */
  private guided: { card?: Phaser.GameObjects.Container; up?: Button; line?: Phaser.GameObjects.Text } = {};
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    this.guided = {};
    const s = S(), reborn = rebirthed(s);
    this.guided.line = text(this, 40, 122, `所有技能都能学，自由搭配　·　技能最高 Lv${skillLevelCap(s)}${reborn ? `（转生 ${s.adventure.rebirth} 次）` : ''}　·　出战 ${s.skills.loadout.length} / ${loadoutMax(s)}　·　📖 ${s.currencies.points}`, 19, { weight: 800, align: 'left' }).setOrigin(0, 0.5);
    // the page as rows: section heads and cards (four a row)
    type Row = { kind: 'head'; label: string; sub: string; y: number } | { kind: 'card'; k: SkillDef; x: number; y: number };
    const rows: Row[] = [];
    let y = 176;
    const section = (label: string, sub: string, skills: SkillDef[]) => {
      rows.push({ kind: 'head', label, sub, y }); y += 112;
      skills.forEach((k, i) => { rows.push({ kind: 'card', k, x: 180 + (i % 4) * 307, y: y + Math.floor(i / 4) * 168 }); });
      y += Math.ceil(skills.length / 4) * 168 + 4;
    };
    section('通用技能', '谁都能用，拿什么武器都行（在故事里学会）', commonSkills());
    // 2026-12-14: every school is open (skills-equipment-v3 §2): 物理, 魔法, 辅助, 控制 in table order
    for (const sc of allSchools()) section(`${sc.emoji} ${schoolGroup(sc)} · ${sc.name}`, sc.trait, schoolSkills(sc.id));
    scrollList(this, rows, { x: 20, y: 148, w: 1250, h: 640 }, (r, _i, layer) => {
      if (r.kind === 'head') {
        const t = text(this, 40, r.y, r.label, 22, { display: true, align: 'left' }).setOrigin(0, 0.5);
        layer.add([t, text(this, 40 + t.width + 16, r.y + 2, r.sub, 15, { color: C.muted, align: 'left' }).setOrigin(0, 0.5)]);
        return;
      }
      layer.add(this.card(r.k, r.x, r.y, layer));
    });
    if (skillPageGuideDue(s, guideSeen)) this.time.delayedCall(450, () => void this.skillGuides());
  }
  /** 换技能 and 技能升级 guides (GDD §5), each once, after the story gives 圣光: the card (tap → 出战 / 拿下), the loadout's
      size, then the 升级 button and what a level gives. The skill is in the 通用技能 row at the top, so it is on screen. */
  private async skillGuides() {
    const s = S(), k = G().common.skills[SKILL_GUIDE_SKILL], { card, up, line } = this.guided;
    if (!k || !card || !this.sys.isActive()) return;
    const inL = s.skills.loadout.includes(k.id), max = loadoutMax(s);
    await coach(this, [
      { spot: spotOf(card, 6), say: `这是新学会的${k.emoji}「${k.name}」。点一下技能卡，选「出战」就把它带进战斗，选「拿下」就换下来。${inL ? '它现在已经在出战了（卡片是金色的）。' : ''}` },
      { spot: line ? spotOf(line, 8) : null, say: `战斗里只能用「出战」的技能，最多 ${max} 个（现在 ${s.skills.loadout.length} / ${max}）。满了就先「拿下」一个不常用的，再让新技能「出战」。「${k.name}」能降低敌人的防御，打大灰狼（暗属性）时先用它，再用炎爆弹（火克暗）！` },
    ], 'skills.swap');
    if (!up || !this.sys.isActive()) return;
    const lv = s.skills.owned[k.id] ?? 1;
    await coach(this, [
      { spot: spotOf(up, 8), say: `「升级」用 📖 学识积分：每升 1 级，技能威力多 ${Math.round(cfg().skillLevelPower * 100)}%。升到 Lv${lv + 1} 要 📖${skillUpCost(s, k.id)}，你现在有 📖${s.currencies.points}。答题、复习单词都能得到学识积分，常用的技能先升级！` },
    ], 'skills.upgrade');
  }
  private card(k: SkillDef, x: number, y: number, layer: Phaser.GameObjects.Container) {
    const s = S(), own = s.skills.owned[k.id], inL = s.skills.loadout.includes(k.id), mine = usableClass(s, k);
    const chk = learnCheck(s, k.id), needs = skillNeeds(s, k);
    const c = this.add.container(x, y, [cardShape(this, 290, 156, 22, inL ? C.goldSoft : C.surface, inL ? C.sunShade : C.line, { strokeW: 3 }),
      art(this, -110, -42, skillIconKey(this, k.id) || k.emoji, 44), text(this, -80, -54, k.name + (own ? `  Lv${own}` : ''), 20, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
      text(this, -80, -28, `${k.tier ? `${k.tier} 级 · ` : ''}${EL(k.element).emoji}${EL(k.element).name} · ${k.target === 'all' ? '全体' : k.target === 'two' ? '打两个' : k.target === 'three' ? '打三个' : k.target === 'self' ? '自身' : k.target === 'ally' ? '队友' : k.target === 'ally2' ? '两个队友' : '单体'} · 🔷${k.mpCost}`, 14, { color: C.muted, align: 'left' }).setOrigin(0, 0.5),
      text(this, 0, 8, skillSummary(s, k), 14, { wrap: 260, color: own ? C.ink : C.muted })]);
    // tap the card: the full numbers (and every gate); a learnt skill of this class goes in or out of the loadout
    c.setSize(290, 120).setInteractive({ useHandCursor: true }).on('pointerup', async (p: Phaser.Input.Pointer) => {
      if (p.worldY - (y + layer.y) > 34) return; // the button row
      const gates = needs.map(n => `${n.ok ? '✅' : '❌'} ${n.what}`);
      if (k.learnPoints && !own) gates.push(`📖 学识积分 ${k.learnPoints}`);
      const info = heroSkillText(s, k, own || 1) + (gates.length ? '\n\n学习条件：\n' + gates.join('\n') : '');
      if (!own || !mine) { await showInfo(this, `${k.emoji} ${k.name}`, info); return; }
      const i = await dialog(this, heroSkillText(s, k), [inL ? '拿下' : '出战', '关闭'], { title: `${k.emoji} ${k.name}  Lv${own}`, w: 900 });
      if (i !== 0) return;
      if (!toggleLoadout(s, k.id)) toast(this, '技能栏满了，先拿下一个', 'bad'); else { commit(); this.scene.restart(); }
    });
    if (k.id === SKILL_GUIDE_SKILL) this.guided.card = c;
    if (own && mine) {
      const full = own >= skillLevelCap(s);
      const up = new Button(this, 70, 56, { label: full ? '已满级' : `升级 📖${skillUpCost(s, k.id)}`, kind: 'ghost', w: 140, h: 36, size: 15, onClick: async () => {
        if (full) { toast(this, `技能最高 Lv${skillLevelCap(s)}，每转生一次能多升 ${cfg().skillLevelCapPerRebirth} 级`, 'info'); return; }
        const r = await tryAct<{ level: number }>(this, 'skill.upgrade', { id: k.id });
        if (r) { toast(this, `${k.name} 升到 Lv${r.level}`, 'ok'); this.scene.restart(); }
      } });
      c.add(up);
      if (k.id === SKILL_GUIDE_SKILL) this.guided.up = up;
      c.add(text(this, -70, 56, inL ? '✅ 出战中' : '点一下看详情', 15, { color: inL ? C.leaf : C.muted, weight: 800 }));
    } else if (own) {
      c.add(text(this, 0, 56, '选了这个系才能用', 15, { color: C.muted, weight: 800 }));
      c.setAlpha(0.6);
    } else if (chk.ok && k.learnPoints && k.school) {
      c.add(text(this, -70, 56, '可以学了！', 15, { color: C.leaf, weight: 800 }));
      c.add(new Button(this, 70, 56, { label: `学习 📖${k.learnPoints}`, kind: 'go', w: 140, h: 36, size: 15, pulse: s.currencies.points >= k.learnPoints,
        onClick: async () => { const r = await tryAct<{ why: string }>(this, 'skill.learn', { id: k.id }); if (r) { toast(this, r.why, 'ok'); sfx.levelUp(); this.scene.restart(); } } }));
    } else {
      const miss = needs.find(n => !n.ok);
      c.add(text(this, 0, 56, miss ? `🔒 ${miss.what}` : k.learnPoints ? `🔒 书爷爷教（📖${k.learnPoints}）` : '🔒 剧情里学会', 14, { color: C.muted, weight: 800, wrap: 270 }));
      c.setAlpha(0.72);
    }
    return c;
  }
}

/* the bag as a grid of slots (like a farm game's inventory): tap a slot and its details and actions show in the
   panel on the right; empty slots are drawn too so the bag reads as a bag.
   The equipment tab has three columns: the hero wearing their gear on the left (tap a worn piece to see it or take
   it off), the gear in the bag in the middle, the chosen piece on the right. */
const SLOT = 104, SLOT_GAP = 8, BAG_COLS = 6, BAG_ROWS = 5, EQ_COLS = 4;
/** where each worn slot sits on the hero card (relative to its centre) */
const DOLL: Record<EquipSlot, [number, number]> = { head: [-118, -150], body: [-118, -50], feet: [-118, 50], weapon: [118, -150], hands: [118, -50], acc1: [118, 50], acc2: [0, 92] };
type BagEntry = { kind: 'equip'; e: EquipInstance } | { kind: 'item'; id: string; n: number };
export class BagScene extends Phaser.Scene {
  constructor() { super('Bag'); }
  private detail?: Phaser.GameObjects.Container;
  /** the scrolling view inside the detail panel (long equipment cards scroll instead of shrinking) */
  private detailScroll?: { destroy: () => void };
  private marks: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Container)[] = [];
  private detailAt = { x: 1010, w: 470 };
  create(d: { tab?: 'equip' | 'items'; sel?: string; page?: 'sets' | 'sell' | 'salvage'; filter?: number; order?: number } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    this.detailScroll = undefined;
    this.marks = [];
    if (d.page) {
      new Button(this, 160, 128, { label: '← 返回背包', w: 210, h: 50, onClick: () => this.scene.restart({ tab: 'equip' }) });
      if (d.page === 'sets') this.setBook();
      else this.cleanup(d.page);
      return;
    }
    const s = S(), tab = d.tab ?? 'equip';
    const eq = tab === 'equip', cols = eq ? EQ_COLS : BAG_COLS;
    this.detailAt = eq ? { x: 1058, w: 384 } : { x: 1010, w: 470 };
    const gx = (eq ? 412 : 70) + SLOT / 2, gy = (eq ? 280 : 196) + SLOT / 2, gridCx = gx + ((cols - 1) * (SLOT + SLOT_GAP)) / 2;
    new Button(this, gridCx - 110, 126, { label: `装备 ${s.inventory.equipment.length}`, emoji: '⚔️', kind: tab === 'equip' ? 'go' : 'alt', w: 200, h: 52, size: 22, onClick: () => this.scene.restart({ tab: 'equip' }) });
    new Button(this, gridCx + 110, 126, { label: `物品 ${Object.values(s.inventory.items).filter(n => n > 0).length}`, emoji: '🧪', kind: tab === 'items' ? 'go' : 'alt', w: 200, h: 52, size: 22, onClick: () => this.scene.restart({ tab: 'items' }) });
    const wornIds = Object.values(s.inventory.equipped);
    const filters = ['全部', '收藏', '套装', '武器', '防具', '饰品'], orders = ['品质', '等级'];
    const filter = d.filter ?? 0, order = d.order ?? 0;
    if (eq) {
      const controls: [string, object][] = [
        [filters[filter] + ' ▸', { ...d, filter: (filter + 1) % filters.length }],
        [orders[order] + ' ↓', { ...d, order: 1 - order }],
        ['套装图鉴', { page: 'sets' }], ['批量卖', { page: 'sell' }], ['批量拆', { page: 'salvage' }],
      ];
      controls.forEach(([label, data], i) => new Button(this, gridCx + (i - 2) * 89, 207,
        { label, kind: i === 0 && filter ? 'go' : 'alt', w: 86, h: 46, size: 16, onClick: () => this.scene.restart(data) }));
    }
    const gear = sortEquip(s.inventory.equipment.filter(e => {
      const def = G().common.equipment[e.base];
      return !wornIds.includes(e.uid) && [true, e.favorite, e.set || def.setId, def.slot === 'weapon', !['weapon', 'acc'].includes(def.slot), def.slot === 'acc'][filter];
    }));
    if (order) gear.sort((a, b) => pieceLevel(b) - pieceLevel(a));
    const entries: BagEntry[] = eq
      ? gear.map(e => ({ kind: 'equip' as const, e }))
      : sortItems(Object.keys(s.inventory.items).filter(id => s.inventory.items[id] > 0 && G().common.items[id])).map(id => ({ kind: 'item' as const, id, n: s.inventory.items[id] }));
    const keyOf = (b: BagEntry) => (b.kind === 'equip' ? b.e.uid : b.id);
    // the grid scrolls; empty slots fill the visible rows and the last row so it reads as a bag
    const cells: (BagEntry | null)[] = [...entries];
    while (cells.length < cols * (eq ? BAG_ROWS - 1 : BAG_ROWS) || cells.length % cols) cells.push(null);
    const worn: BagEntry[] = eq ? s.inventory.equipment.filter(e => wornIds.includes(e.uid)).map(e => ({ kind: 'equip' as const, e })) : [];
    let sel = [...entries, ...worn].find(b => keyOf(b) === d.sel) ?? entries[0] ?? worn[0];
    if (eq) this.doll(sel && keyOf(sel), b => { sel = b; this.marks.forEach(m => m.active && m.setVisible(false)); this.showDetail(b, tab); });
    scrollList(this, cells, { x: gx - SLOT / 2 - 6, y: gy - SLOT / 2 - 6, w: cols * (SLOT + SLOT_GAP) + 16, h: (eq ? BAG_ROWS - 1 : BAG_ROWS) * (SLOT + SLOT_GAP) + 4 }, (b, i, layer) => {
      const x = gx + (i % cols) * (SLOT + SLOT_GAP), y = gy + Math.floor(i / cols) * (SLOT + SLOT_GAP);
      const c = this.add.container(x, y, b?.kind === 'equip' ? [] : [this.slotShape(0, 0, false)]);
      if (!b) { c.setSize(SLOT, SLOT); layer.add(c); return; }
      const mark = this.slotShape(0, 0, true).setVisible(!!sel && keyOf(b) === keyOf(sel));
      this.marks.push(mark);
      c.add(mark);
      if (b.kind === 'equip') {
        // the piece's own spliced frame (gearframe.ts): its quality at a glance; the selection's gold shows round it
        c.add(gearFrame(this, b.e.quality, SLOT - 4, SLOT - 4, { k: 1 }));
        c.add(equipArt(this, 0, -2, b.e, 56));
        if (b.e.favorite || b.e.pendingRoll) c.add(text(this, -29, 30, b.e.favorite ? '⭐' : '💠', 20));
        if (b.e.enhance) c.add(text(this, SLOT / 2 - 20, -SLOT / 2 + 18, `+${b.e.enhance}`, 16, { weight: 900, color: C.sunShade }).setStroke(halo('#ffffff'), 4));
        if (wornIds.includes(b.e.uid)) c.add(chip(this, -SLOT / 2 + 28, -SLOT / 2 + 18, '穿着', 'full').setScale(0.72));
      } else {
        c.add(this.add.rectangle(0, SLOT / 2 - 12, SLOT - 28, 6, qualityColor(G().common.items[b.id].quality))); // same colour bar as equipment
        c.add(art(this, 0, -4, G().common.items[b.id].kind === 'gem' ? 'gem:' + b.id : G().common.items[b.id].emoji, 56));
        c.add(text(this, SLOT / 2 - 14, SLOT / 2 - 20, String(b.n), 20, { weight: 900 }).setOrigin(1, 0.5).setStroke(halo('#ffffff'), 5));
      }
      c.setSize(SLOT, SLOT).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        sel = b; sfx.tap();
        this.marks.forEach(m => m.active && m.setVisible(false)); mark.setVisible(true);
        this.tweens.add({ targets: c, scale: 1.08, duration: 80, yoyo: true });
        this.showDetail(b, tab);
      });
      layer.add(c);
    }, { key: tab + filter + order });
    if (!entries.length) text(this, gridCx, gy + 2 * (SLOT + SLOT_GAP), eq ? filter ? '没有符合条件的背包装备' : (worn.length ? '背包里没有别的装备了。\n打怪会掉落，铁匠那里也能买。' : '还没有装备。\n打怪会掉落，铁匠那里也能买。') : '背包是空的。', 20, { color: C.muted });
    this.showDetail(sel, tab);
  }
  private setBook() {
    const s = S();
    text(this, 724, 128, '套装图鉴   ·   绿装以上有机会出现套装词条，首领掉落概率更高', 21);
    const sets = Object.values(G().common.setAffixes);
    scrollList(this, sets, { x: 55, y: 180, w: 1170, h: 575 }, (set, i, layer) => {
      const y = 190 + i * 214, ws = wornSet(s, set.id), tiers = setTierLines(set, ws.count, ws.mul);
      const next = tiers.find(t => !t.on);
      const owned = s.inventory.equipment.filter(e => e.set?.id === set.id);
      const slots = new Set(owned.map(e => G().common.equipment[e.base].slot));
      const missing = SLOTS.filter(k => k === 'acc2' ? owned.filter(e => G().common.equipment[e.base].slot === 'acc').length < 2 : !slots.has(k === 'acc1' ? 'acc' : k));
      const lines = set.lines.map(id => G().common.dirLines[id].name).join('、');
      layer.add(cardShape(this, 1120, 202, 22, C.surface, C.line).setPosition(630, y + 101));
      layer.add(text(this, 98, y + 30, setTitle(ws) + '   ·   持有 ' + owned.length + ' 件   ·   ' + (next ? '再穿 ' + (next.n - ws.count) + ' 件激活下一档' : '全部激活'), 22, { weight: 800 }).setOrigin(0, .5));
      layer.add(text(this, 98, y + 66, '寻找方向线  ' + lines + '    |    未收集部位  ' + (missing.map(k => SLOT_NAME[k]).join('、') || '已集齐'), 16, { color: C.muted }).setOrigin(0, .5));
      tiers.forEach((t, j) => layer.add(text(this, 98, y + 101 + j * 34, (t.on ? '✓ ' : '○ ') + t.n + ' 件   ' + t.text, 18, { color: t.on ? C.leaf : C.ink }).setOrigin(0, .5)));
    }, { key: 'setBook' });
  }

  private cleanup(mode: 'sell' | 'salvage') {
    const s = S(), sell = mode === 'sell', verb = sell ? '出售' : '分解', unit = sell ? '金币' : '洗练石';
    const list = sortEquip(s.inventory.equipment.filter(e => bulkEligible(s, e) && (sell || stonesFor(e) > 0)));
    const value = (e: EquipInstance) => sell ? sellPrice(s, e.uid) : stonesFor(e);
    const chosen = new Set<string>(), marks: Phaser.GameObjects.Text[] = [];
    const summary = text(this, 620, 714, '', 22, { weight: 800 });
    const selected = () => list.filter(e => chosen.has(e.uid));
    const update = () => {
      marks.forEach((t, i) => t.setText(chosen.has(list[i].uid) ? '✓' : '○'));
      summary.setText('已选 ' + chosen.size + ' 件    可得 ' + selected().reduce((n, e) => n + value(e), 0) + ' ' + unit);
    };
    text(this, 740, 128, '批量' + verb + '   ·   仅列出未受保护的白、绿、蓝装，点选后可取消', 21);
    if (!list.length) text(this, 640, 398, '没有可以批量' + verb + '的装备', 24);
    scrollList(this, list, { x: 100, y: 182, w: 1080, h: 458 }, (e, i, layer) => {
      const y = 218 + i * 72;
      const mark = text(this, 160, y, '', 26, { color: C.leaf });
      marks.push(mark);
      layer.add([cardShape(this, 1010, 64, 18, C.surface, C.line).setPosition(632, y), mark, equipArt(this, 224, y, e, 48),
        text(this, 280, y, qualityName(e.quality) + '  Lv.' + pieceLevel(e) + '   ' + equipName(e), 20).setOrigin(0, .5),
        text(this, 1040, y, value(e) + ' ' + unit, 18),
        this.add.rectangle(632, y, 1010, 64, 0, 0).setInteractive().on('pointerup', () => {
          if (chosen.has(e.uid)) chosen.delete(e.uid); else chosen.add(e.uid);
          update();
        })]);
    }, { key: mode });
    update();
    new Button(this, 220, 714, { label: '全选 / 清空', w: 200, h: 56, onClick: () => {
      if (chosen.size === list.length) chosen.clear(); else list.forEach(e => chosen.add(e.uid));
      update();
    } });
    new Button(this, 1040, 714, { label: '确认' + verb, w: 200, h: 56, onClick: async () => {
      if (!chosen.size) return;
      const uids = [...chosen];
      if (await dialog(this, summary.text + '。' + verb + '后无法恢复。', ['取消', '确认' + verb]) !== 1) return;
      if (await tryAct(this, 'equip.bulk', { mode, uids })) this.scene.restart({ tab: 'equip' });
    } });
  }

  /** the hero card: the hero in the middle, the seven worn slots around, the main numbers underneath */
  private doll(selKey: string | undefined, pick: (b: BagEntry) => void) {
    const s = S(), st = heroStats(s), av = G().common.avatars.find(x => x.id === heroAvatar(s));
    const P = this.add.container(214, 448);
    P.add(cardShape(this, 352, 640, 30, C.surface, C.line, { shadow: 0 }));
    P.add(text(this, 0, -282, `${s.profile?.heroName ?? ''}  Lv ${s.adventure.level}`, 24, { display: true }));
    const stage = PIXEL ? hdBgBox(this, 'portrait', 124, 200) : null; // the painted study behind the hero (hdart.ts)
    const plate = stage ? stage.setY(-50) : this.add.graphics();
    if (plate instanceof Phaser.GameObjects.Graphics) { if (PIXEL) { plate.fillStyle(C.bg, 1); pxBox(plate, -62, -150, 124, 200, 30); } else plate.fillStyle(C.bg, 1).fillRoundedRect(-62, -150, 124, 200, 30); }
    const aura = heroAura(this, wornAura(s), 128);
    P.add([plate, ...(aura ? [aura.back.setPosition(0, -60)] : []), charArt(this, 0, -60, heroPic(s), av?.emoji ?? '🧒', 128), ...(aura ? [aura.front.setPosition(0, -60)] : [])]);
    const marks: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Container)[] = [];
    SLOTS.forEach(slot => {
      const [x, y] = DOLL[slot], uid = s.inventory.equipped[slot], e = uid ? s.inventory.equipment.find(z => z.uid === uid) : undefined;
      const c = this.add.container(x, y);
      const mark = this.slotShape(0, 0, true).setScale(0.8).setVisible(!!e && e.uid === selKey);
      marks.push(mark); this.marks.push(mark);
      c.add(e ? mark : [this.slotShape(0, 0, false).setScale(0.8), mark]);
      if (e) {
        c.add(gearFrame(this, e.quality, SLOT * 0.8 - 4, SLOT * 0.8 - 4, { k: 1 }));
        c.add(equipArt(this, 0, -1, e, 46));
        if (e.enhance) c.add(text(this, 26, -28, `+${e.enhance}`, 14, { weight: 900, color: C.sunShade }).setStroke(halo('#ffffff'), 4));
        c.setSize(84, 84).setInteractive({ useHandCursor: true }).on('pointerup', () => {
          sfx.tap(); pick({ kind: 'equip', e }); mark.setVisible(true);
          this.tweens.add({ targets: c, scale: 1.08, duration: 80, yoyo: true });
        });
      }
      c.add(text(this, 0, 52, SLOT_NAME[slot], 13, { color: C.muted, weight: 800 }));
      P.add(c);
    });
    // the main numbers, so a change of gear shows at once
    const rows: [string, string][] = [['hp', 'mp'], ['patk', 'matk'], ['def', 'spd']];
    rows.forEach(([a, b], i) => [a, b].forEach((id, j) => {
      const at = G().common.attributes.find(x => x.id === id);
      const now = heroNow(s), v = id === 'hp' ? `${now.hp}/${st.hp}` : id === 'mp' ? `${now.mp}/${st.mp}` : id === 'patk' ? physAtk(st) : id === 'matk' ? magicAtk(st) : fmt(id, st[id]);
      if (at) P.add(text(this, -140 + j * 150, 186 + i * 30, `${at.name}  ${v}`, 17, { align: 'left' }).setOrigin(0, 0.5));
    }));
    P.add(text(this, 0, 282, '点身上的装备可以看详情、卸下', 13, { color: C.muted }));
  }

  /** a slot: the sunken pixel slot (kit slotFrame), or with `on` the gold-edged chosen one */
  private slotShape(x: number, y: number, on: boolean) {
    const g = this.make.graphics({ x, y }, false), h = SLOT / 2;
    if (PIXEL) return slotFrame(g, 0, 0, SLOT, on ? 'selected' : 'default');
    if (on) {
      g.fillStyle(0xe0960f, 1); pxBox(g, -h - 4, -h - 4, SLOT + 8, SLOT + 8, 14);
      g.fillStyle(0xffd75e, 1); pxBox(g, -h, -h, SLOT, SLOT, 10);
      g.fillStyle(0xfff4cf, 1); pxBox(g, -h + 8, -h + 8, SLOT - 16, SLOT - 16, 0);
      return g;
    }
    g.fillStyle(C.line, 1).fillRoundedRect(-h, -h, SLOT, SLOT, 14).fillStyle(C.bg, 1).fillRoundedRect(-h + 3, -h + 3, SLOT - 6, SLOT - 6, 12);
    return g;
  }
  /** the panel on the right: big picture, name, what it does, and its buttons */
  private showDetail(b: BagEntry | undefined, tab: 'equip' | 'items', target?: EquipSlot) {
    this.detail?.destroy(); this.detailScroll?.destroy(); this.detailScroll = undefined;
    const s = S(), P = this.add.container(this.detailAt.x, 448), w = this.detailAt.w, h = 640;
    this.detail = P;
    P.add(cardShape(this, w, h, 30, C.surface, C.line, { shadow: 0 }));
    if (!b) { P.add(text(this, 0, 0, '点左边的格子\n看看里面是什么', 22, { color: C.muted })); return; }
    const btnY = h / 2 - 64;
    let title: string, sub: string, body: string, emoji: string, color: number = C.ink;
    if (b.kind === 'equip') {
      const e = b.e, def = G().common.equipment[e.base], worn = Object.values(s.inventory.equipped).includes(e.uid);
      emoji = def.emoji; title = equipName(e); color = e.quality === 'white' ? C.ink : qualityColor(e.quality); // white text would vanish on paper
      sub = `${qualityLabel(e.quality)} · ${SLOT_NAME[def.slot === 'acc' ? 'acc1' : def.slot]}${worn ? ' · 穿着' : ''}`;
      body = equipText(s, e);
      target ??= wornSlotFor(s, e);
      const pair = !worn && def.slot === 'acc';
      P.add(new Button(this, pair ? -90 : 0, btnY - 62, { label: e.favorite ? '★ 取消收藏' : '☆ 收藏保护', kind: 'alt', w: 160, h: 44, size: 17, onClick: async () => {
        if (await tryAct(this, 'equip.favorite', { uid: e.uid, favorite: !e.favorite })) this.scene.restart({ tab, sel: e.uid });
      } }));
      if (pair) P.add(new Button(this, 90, btnY - 62, { label: target === 'acc1' ? '改换饰品二' : '改换饰品一', kind: 'alt', w: 160, h: 44, size: 17, onClick: () => this.showDetail(b, tab, target === 'acc1' ? 'acc2' : 'acc1') }));
      if (worn) {
        const slot = Object.entries(s.inventory.equipped).find(([, u]) => u === e.uid)?.[0] as EquipSlot;
        P.add(new Button(this, 0, btnY, { label: '卸下', kind: 'alt', w: 180, h: 58, size: 22, onClick: async () => { if (await tryAct(this, 'equip.remove', { slot })) this.scene.restart({ tab, sel: e.uid }); } }));
      } else {
        const chk = equipCheck(s, e.uid);
        P.add(new Button(this, -w / 4 - 5, btnY, { label: '穿上', kind: chk.ok ? 'go' : 'ghost', w: w / 2 - 40, h: 58, size: 22, onClick: async () => {
          if (!chk.ok) { toast(this, chk.why, 'bad'); return; }
          if (await tryAct(this, 'equip.wear', { uid: e.uid, slot: target })) { toast(this, `穿上了 ${equipName(e)}`, 'ok'); this.scene.restart({ tab, sel: e.uid }); }
        } }));
        P.add(new Button(this, w / 4 + 5, btnY, { label: e.favorite ? "已保护" : e.pendingRoll ? "待选洗练" : `卖 🪙${sellPrice(s, e.uid)}`, kind: 'alt', w: w / 2 - 40, h: 58, size: 20, onClick: async () => {
          if (e.favorite || e.pendingRoll) { toast(this, '请先取消收藏或完成洗练选择', 'bad'); return; }
          if (e.enhance >= 3 || e.quality !== 'white') { const k = await dialog(this, `确定卖掉 ${equipName(e)} 吗？`, ['卖掉', '不卖']); if (k !== 0) return; }
          if (await tryAct(this, 'shop.sell', { uid: e.uid })) this.scene.restart({ tab });
        } }));
      }
    } else {
      const it = G().common.items[b.id];
      emoji = it.kind === 'gem' ? 'gem:' + b.id : it.emoji; title = it.name; sub = `拥有 ${b.n} 个`; body = itemText(s, it, b.n);
      // selling: a 卖 button next to the item's own button (or alone); more than one asks how many
      const each = itemSellPrice(b.id), hasUse = it.kind === 'book' || it.kind === 'egg' || it.kind === 'potion' || it.kind === 'refill';
      const useX = each ? -w / 4 - 5 : 0, useW = each ? w / 2 - 40 : 200;
      if (each) P.add(new Button(this, hasUse ? w / 4 + 5 : 0, btnY, { label: `卖 🪙${each}`, kind: 'alt', w: hasUse ? w / 2 - 40 : 200, h: 58, size: 20, onClick: async () => {
        let n = 1;
        if (b.n > 1) {
          const k = await dialog(this, `${it.name} 一个卖 🪙${each}，你有 ${b.n} 个。`, ['卖 1 个', `全卖 🪙${each * b.n}`, '不卖'], { title: '卖掉' });
          if (k === 2 || k < 0) return; n = k === 1 ? b.n : 1;
        } else if (it.quality !== 'white') { const k = await dialog(this, `确定卖掉 ${it.name} 吗？`, ['卖掉', '不卖']); if (k !== 0) return; }
        const r = await tryAct<{ n: number; gold: number }>(this, 'item.sell', { id: b.id, n });
        if (!r) return;
        sfx.coin(); toast(this, `卖掉 ${r.n} 个，得到 🪙${r.gold}`, 'ok');
        this.scene.restart(b.n - r.n > 0 ? { tab, sel: b.id } : { tab });
      } }));
      if (it.kind === 'book' || it.kind === 'egg') {
        P.add(new Button(this, useX, btnY, { label: it.kind === 'egg' ? '孵化' : '学习', emoji: it.kind === 'egg' ? '🥚' : '📖', kind: 'go', w: useW, h: 58, size: 22, onClick: async () => {
          if (it.kind === 'egg') { const c = hatchCheck(s, b.id); if (c.ok) go(this, 'Hatch', { egg: b.id }); else toast(this, c.why, 'bad'); return; } // hatching is a 5-question quiz
          const r = await tryAct<{ why: string }>(this, 'item.use', { id: b.id }); if (r) { toast(this, r.why, 'ok'); this.scene.restart({ tab }); }
        } }));
      } else if (it.kind === 'potion' || it.kind === 'refill') {
        P.add(text(this, 0, btnY - 50, it.kind === 'refill' ? vitLine(s) : '战斗中也能用（要先答对一道题）', 14, { color: C.muted, wrap: w - 40 }));
        P.add(new Button(this, useX, btnY, { label: '喝下', emoji: it.emoji, kind: 'go', w: useW, h: 58, size: 22, onClick: async () => {
          const r = await tryAct<{ why: string }>(this, 'item.use', { id: b.id }); if (r) { toast(this, r.why, 'ok'); sfx.heal(); this.scene.restart({ tab }); }
        } }));
      }
    }
    if (b.kind === 'equip') { // equipment: the sectioned card (威力, damage range, 主属性 / 附加 / 技能 / 传说)
      // full size in a fixed view between the panel top and the buttons; a long card scrolls (drag or wheel)
      const top = 448 - h / 2 + 22, room = btnY - 94 - (-h / 2 + 22);
      this.detailScroll = scrollList(this, [b.e], { x: this.detailAt.x - w / 2 + 14, y: top, w: w - 28, h: room }, (e, _i, layer) => {
        const { box } = equipCard(this, s, e, w - 20, { slot: target });
        box.setPosition(this.detailAt.x, top); layer.add(box);
      }, { key: 'detail:' + b.e.uid, depth: 5 });
      void title; void sub; void body; void color;
      P.setScale(0.97); this.tweens.add({ targets: P, scale: 1, duration: 140, ease: 'Back.out' });
      return;
    }
    // the picture on a little paper plate
    const plate = this.add.graphics();
    if (PIXEL) { plate.fillStyle(C.bg, 1); pxBox(plate, -70, -h / 2 + 36, 140, 140, 30); } else plate.fillStyle(C.bg, 1).fillCircle(0, -h / 2 + 106, 70);
    P.add([plate, art(this, 0, -h / 2 + 106, emoji, 96),
      text(this, 0, -h / 2 + 206, title, 28, { display: true, color }),
      text(this, 0, -h / 2 + 240, sub, 16, { color: C.muted })]);
    const t = text(this, 0, -h / 2 + 268, body, 16, { wrap: w - 70, align: 'left' }).setOrigin(0.5, 0);
    if (t.height > h - 390) t.setFontSize(14);
    P.add(t);
    P.setScale(0.97); this.tweens.add({ targets: P, scale: 1, duration: 140, ease: 'Back.out' });
  }
}

export class PetsScene extends Phaser.Scene {
  constructor() { super('Pets'); }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S();
    text(this, W / 2, 122, '宠物和你一起上场，每回合你给它下命令。「首发」的先上场，其他宠物可以在战斗中换上来。点卡片看详细数值。', 19, { color: C.muted });
    if (!s.pets.length) text(this, W / 2, 360, '还没有宠物。跟着主线走，村子里会有小伙伴跟上你。', 24, { color: C.muted });
    // two cards a row; the list scrolls, with the "not owned yet" chips under it
    scrollList(this, s.pets, { x: 20, y: 142, w: 1250, h: 568 }, (p, i, layer) => {
      const d = G().common.pets[p.base], active = s.activePet === p.uid;
      const x = 330 + (i % 2) * 620, y = 260 + Math.floor(i / 2) * 230;
      const tale = storyPetRegion(p.base);
      const ps = petInstStats(p).stats;
      const c = this.add.container(x, y, [cardShape(this, 600, 210, 24, active ? C.goldSoft : C.surface, active ? C.sunShade : C.line, { strokeW: 3 }), charArt(this, -220, -10, p.base, d.emoji, 110),
        text(this, -140, -76, `${petName(p)}  Lv ${p.level}${p.name ? `（${d.name}）` : ''}`, 26, { display: true, align: 'left' }).setOrigin(0, 0.5),
        text(this, 284, -98, petRoleTag(d), 14, { color: C.ink, weight: 900, align: 'right' }).setOrigin(1, 0.5),
        text(this, -140, -46, `${EL(d.element).emoji}${EL(d.element).name} · ❤️${petNow(p).hp}/${ps.hp} 🔷${petNow(p).mp}/${petMaxMp(p)} ${atkLine(ps)} 防${ps.def} 速${ps.spd}`, 15, { align: 'left' }).setOrigin(0, 0.5),
        // one skill per form (GDD §8.1): the line grows with each evolution
        text(this, -140, -22, `技能：${petSkillIds(p.base).map(id => G().common.skills[id].name).join('、')}`, 15, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
        text(this, -140, 2, `宠物特性：${statText(d.passive)}`, 15, { color: C.dust, align: 'left' }).setOrigin(0, 0.5),
        // aptitude at a glance (GDD §8 资质): hatched pets show their grade and growth rate; story friends are full
        text(this, -140, 26, p.apt ? `资质：${petGrade({ stats: p.apt.stats, rate: aptRate(p) })} · 成长率 ${growthRate(p).toFixed(2)}` : tale ? '资质：童话伙伴，满资质' : '资质：满资质', 15, { color: p.apt ? C.leaf : C.muted, weight: 800, align: 'left' }).setOrigin(0, 0.5)]);
      // 改名 and 放生: small buttons at the right end of the row. The row is laid out in slots that never touch:
      // 加点 -284..-156, 首发 -146..-26, 进化 -16..144, 改名 154..214, 放生 224..284 (the card's inside is ±284)
      c.add(new Button(this, 184, 70, { label: '改名', kind: 'alt', w: 60, h: 48, size: 17, onClick: async () => {
        const n = await askText(this, `给 ${petName(p)} 起个名字`, p.name ?? '', cfg().petNameMax, { hint: `最多 ${cfg().petNameMax} 个字；空着就叫回「${d.name}」`, placeholder: d.name });
        if (n === null) return;
        if (await tryAct(this, 'pet.rename', { uid: p.uid, name: n })) this.scene.restart();
      } }));
      if (!tale) c.add(new Button(this, 254, 70, { label: '放生', kind: 'alt', w: 60, h: 48, size: 17, onClick: async () => {
        if ((await dialog(this, `真的要放生 ${petName(p)}（Lv ${p.level}）吗？放生后就找不回来了。`, ['放生', '不了'], { title: '🕊️ 放生' })) !== 0) return;
        const r = await tryAct<{ why: string }>(this, 'pet.release', { uid: p.uid });
        if (r) { toast(this, r.why, 'ok'); this.scene.restart(); }
      } }));
      // 星泉露 (2026-12-15): roll the aptitude again, same level and points; only pets with an aptitude of their own
      if (p.apt) {
        const dew = s.inventory.items.star_dew ?? 0;
        c.add(new Button(this, 214, 30, { label: `⛲ 星泉露 ${dew}`, kind: dew > 0 ? 'alt' : 'ghost', w: 140, h: 28, size: 14, onClick: async () => {
          if (dew <= 0) { toast(this, '没有星泉露：地宫的怪偶尔掉，每 10 层的大奖励也给', 'bad'); return; }
          const old = petGrade({ stats: p.apt!.stats, rate: aptRate(p) });
          if ((await dialog(this, `用 1 瓶星泉露，重新随机 ${petName(p)} 的资质（初始属性和成长率）？\n现在是「${old}」，新的可能更好也可能更差；等级和加点不变。`, ['用星泉露', '不了'], { title: '⛲ 星泉露' })) !== 0) return;
          if (await tryAct(this, 'pet.reroll', { uid: p.uid })) {
            const np = S().pets.find(x => x.uid === p.uid)!;
            toast(this, `资质：${old} → ${petGrade({ stats: np.apt!.stats, rate: aptRate(np) })}（成长率 ${growthRate(np).toFixed(2)}）`, 'ok');
            this.scene.restart();
          }
        } }));
      }
      if (tale) { // fairy-tale friends wear a ribbon on the card
        const rib = PIXEL ? pxFrame(this.add.graphics(), -300, -118, 168, 32, 12, C.coral, 0x9e3526) : this.add.graphics().fillStyle(C.coral, 1).fillRoundedRect(-300, -118, 168, 30, 12);
        c.add([rib, text(this, -216, -103, `📖 童话伙伴`, 15, { weight: 900, color: 0xffffff })]);
      }
      layer.add(c);
      c.setSize(600, 210).setInteractive({ useHandCursor: true }).on('pointerup', (ptr: Phaser.Input.Pointer) => {
        if (ptr.worldY - (y + layer.y) > 40) return; // the button row
        const m = refMonster(s), vs = m ? { c: monsterCombatant(m), name: m.name, emoji: m.emoji, level: m.level } : undefined;
        const me = { stats: ps, element: d.element, maxHp: ps.hp, level: p.level, maxMp: petMaxMp(p) };
        const lines = [`【定位】${petRoleTag(d)}`, `❤️ 体力 ${ps.hp}　物理攻击 ${physAtk(ps)}　魔法攻击 ${magicAtk(ps)}　防御 ${ps.def}　速度 ${ps.spd}　魔力 ${petMaxMp(p)}`,
          `每升 1 级：${statText(Object.fromEntries(Object.entries(d.growth).map(([k, v]) => [k, Math.round(v * growthRate(p) * 10) / 10])))}`, `宠物特性：${statText(d.passive)}`];
        // pets from eggs (and later caught ones) have their own aptitude; story pets are the standard
        if (p.apt) {
          const pct = Object.keys(p.apt.stats).map(k => `${attr(k)?.name ?? k} ${Math.round(aptStat(p, k) * 100)}%`).join('　');
          lines.push(`资质（${petGrade({ stats: p.apt.stats, rate: aptRate(p) })}）　初值：${pct}（满值的 ${cfg().petStatRoll.map(v => v * 100).join('–')}%）`,
            `成长率 ${growthRate(p).toFixed(2)} = 物种基础 ${d.rate.toFixed(2)} × 自己的资质：越高，每升一级和每加一点长得越多`);
        } else lines.push(tale ? `资质：童话伙伴，满资质（初值 100%，成长率 ${d.rate.toFixed(2)}）` : `资质：满资质（初值 100%，成长率 ${d.rate.toFixed(2)}）`);
        if (vs) { const a = expectedDamage(me, vs.c, cfg().petAttackPower, d.element); lines.push(`普通攻击打 ${vs.emoji}${vs.name}：约 ${a.lo}–${a.hi}`); }
        // one skill per form on its evolution path: the newest last (GDD §8.1)
        for (const sk of petSkillIds(p.base).map(id => G().common.skills[id])) lines.push('', `宠物技能「${sk.emoji}${sk.name}」${sk.tier > 1 ? `（${sk.tier} 级，进化学会）` : ''}：`, ...skillLines(sk, 1, me, vs));
        const nextEvo = evolutionsFrom(p.base).map(e => G().common.pets[e.to]).filter(Boolean);
        if (nextEvo.length) lines.push('', `再进化一次会多学一个技能：${nextEvo.map(n => `${n.name} →「${G().common.skills[n.skill]?.name}」`).join('、')}`);
        // 宠物详情 (2026-12-12): a card that takes every stat apart; the old text is behind 技能详情
        petDetail(this, s, p, { title: '技能详情', open: () => void showInfo(this, `${d.emoji} ${petName(p)}  Lv ${p.level} · ${petMainRoleTag(d)}`, lines.join('\n')) });
      });
      const pf = petPointsFree(p); // shown only while there are free points
      if (pf > 0) c.add(new Button(this, -220, 70, { label: `✨ 加点（${pf}）`, kind: 'go', w: 128, h: 48, size: 18, pulse: true, onClick: async () => { // the server's answer replaces the save's pets with new objects: look the pet up again on every read
        const cur = () => S().pets.find(x => x.uid === p.uid) ?? p;
        await pointsDialog(this, d.name, p.uid, () => petPointsFree(cur()), () => cur().alloc ?? {}, () => resetCostText(cur().level), petPointGain(p)); this.scene.restart(); } }));
      c.add(new Button(this, -86, 70, { label: active ? '首发中' : '设为首发', kind: active ? 'ghost' : 'go', w: 120, h: 48, size: 19, onClick: async () => { if (!active && await tryAct(this, 'pet.setActive', { uid: p.uid })) this.scene.restart(); } }));
      // evolution (GDD §8.1): one button; the picker lists every line from this form
      const evos = evolutionsFrom(p.base);
      if (evos.length) {
        const ready = canEvolveSome(s, p.uid);
        c.add(new Button(this, 64, 70, { label: ready ? '🌟 可以进化！' : `🌟 进化${evos.length > 1 ? `（${evos.length} 条线）` : ''}`, kind: ready ? 'go' : 'alt', w: 160, h: 48, size: 17, pulse: ready, onClick: () => this.evolvePicker(p.uid) }));
      }
    });
    // pets that exist but are not owned yet: one button opens the 宠物图鉴 (a scrolling list, GDD §8)
    const missing = Object.values(G().common.pets).filter(d => petRoot(d.id) === d.id && !s.pets.some(p => petRoot(p.base) === d.id));
    if (missing.length) {
      const roots = Object.values(G().common.pets).filter(d => petRoot(d.id) === d.id).length, eggs = Object.values(G().common.items).filter(i => i.kind === 'egg').reduce((n, i) => n + itemCount(i.id), 0); // eggs in the bag (which pet is inside stays a secret)
      new Button(this, W / 2, H - 56, { label: `📖 宠物图鉴（${roots - missing.length} / ${roots}）${eggs ? `　🥚 有 ${eggs} 个蛋可以孵` : ''}`, kind: eggs ? 'go' : 'alt', w: 620, h: 60, size: 20, pulse: eggs > 0, onClick: () => this.petBook(missing) });
    }

  }

  /** 宠物图鉴: every pet not met yet and how to get it — its monster drops its egg, a level gift, or a story */
  private petBook(missing: PetDef[]) {
    const monsterRegion = (id: string) => G().regions.find(r => r.monsters[id]);
    const giftLevel = (egg: string) => G().common.levelRewards.find(r => r.items?.[egg])?.level;
    const how = (d: PetDef) => {
      const tr = storyPetRegion(d.id), e = eggFor(d.id), mr = monsterRegion(d.id);
      if (tr) return `讲完《${tr.name}》的故事`;
      if (mr) return `《${mr.name}》打败${mr.monsters[d.id].boss ? '首领' : ''}${mr.monsters[d.id].name}偶尔掉蛋${mr.monsters[d.id].boss ? '（很少见）' : ''}`;
      const lv = e ? giftLevel(e) : undefined;
      return lv ? `升到 ${lv} 级送蛋` : gateText(d.require) || '剧情获得';
    };
    const every = cfg().levelEggEvery;
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0.45).setInteractive().setDepth(1500);
    const box = this.add.container(W / 2, H / 2).setDepth(1501);
    box.add(cardShape(this, 1100, 720, 30, C.surface, C.line, { strokeW: 3, wood: true }));
    box.add(text(this, 0, -322, `📖 宠物图鉴　还没遇到 ${missing.length} 种`, 28, { display: true }));
    box.add(text(this, 0, -284, `每只怪物都可能掉自己的蛋；每升 ${every} 级还送一个前方地图的精英怪蛋`, 17, { color: C.muted, weight: 800 }));
    const top = H / 2 - 256, rowH = 76;
    const list = scrollList(this, missing, { x: W / 2 - 520, y: top, w: 1040, h: 560 }, (d, i, layer) => {
      const y = top + i * rowH + rowH / 2;
      const row = this.add.container(W / 2, y);
      row.add(this.add.rectangle(0, 0, 1010, rowH - 8, C.surface, 1).setStrokeStyle(2, C.line, 0.6));
      row.add(charArt(this, -455, 0, d.id, d.emoji, 58));
      row.add(text(this, -400, -14, `${d.name}`, 22, { weight: 900 }).setOrigin(0, 0.5));
      row.add(text(this, -400, 16, `${EL(d.element).emoji}${EL(d.element).name}　${petRoleTag(d)}　技能 ${G().common.skills[d.skill]?.emoji ?? ''}${G().common.skills[d.skill]?.name ?? ''}`, 15, { color: C.muted, weight: 800 }).setOrigin(0, 0.5));
      row.add(text(this, 490, 0, how(d), 18, { weight: 800, color: C.ink }).setOrigin(1, 0.5));
      layer.add(row);
    }, { key: 'petbook', depth: 1502 });
    const close = () => { list.destroy(); shade.destroy(); box.destroy(); btn.destroy(); };
    const btn = new Button(this, W / 2, H / 2 + 330, { label: '关闭', kind: 'alt', w: 200, h: 54, onClick: close }).setDepth(1503);
    shade.on('pointerup', close);
  }

  /** the evolution picker: one card per line (new form's picture, element, skill, what it needs); pick one */
  private evolvePicker(uid: string) {
    const s = S(), p = s.pets.find(x => x.uid === uid)!, evos = evolutionsFrom(p.base);
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x17323a, 0).setInteractive().setDepth(1500);
    this.tweens.add({ targets: shade, fillAlpha: 0.45, duration: 180 });
    const cw = 380, w = Math.max(560, evos.length * (cw + 24) + 40), h = 600;
    const box = this.add.container(W / 2, H / 2).setDepth(1501);
    const close = () => { shade.destroy(); box.destroy(); };
    box.add(cardShape(this, w, h, 30, C.surface, C.line, { shadow: 14, wood: true }));
    box.add(text(this, 0, -h / 2 + 44, `🌟 ${G().common.pets[p.base].name} 的进化${evos.length > 1 ? '：选一条路（选了就不能改）' : ''}`, 28, { display: true }));
    evos.forEach((e, i) => {
      const to = G().common.pets[e.to], el = EL(to.element), sk = G().common.skills[to.skill], miss = evolveMissing(s, uid, e.id);
      const x = (i - (evos.length - 1) / 2) * (cw + 24);
      const need = [`宠物 ${e.level} 级`, e.rebirth ? `主角 ${e.rebirth} 转` : '', ...Object.entries(e.items).map(([id, n]) => `${G().common.items[id]?.emoji ?? ''}${G().common.items[id]?.name ?? id} ×${n}`), e.gold ? `🪙 ${e.gold}` : '', e.points ? `${e.points} 学识积分` : ''].filter(Boolean).join('　');
      box.add([cardShape(this, cw, 440, 24, miss.length ? C.surface : C.goldSoft, miss.length ? C.line : C.sunShade, { strokeW: 3 }).setPosition(x, 4),
        charArt(this, x, -122, to.id, to.emoji, 150),
        text(this, x, -20, `${to.name}${e.line ? `（${e.line}）` : ''}`, 24, { display: true }),
        text(this, x, 14, `${el.emoji}${el.name}　${petRoleTag(to)}　技能「${sk.emoji}${sk.name}」`, 16, { weight: 800 }),
        text(this, x, 44, to.desc, 13, { color: C.muted, wrap: cw - 40 }),
        text(this, x, 104, `要：${need}`, 14, { wrap: cw - 40 }),
        text(this, x, 148, miss.length ? `还差：${miss.join('、')}` : '都够了！', 13, { color: miss.length ? C.coral : C.leaf, weight: 800, wrap: cw - 40 }),
        new Button(this, x, 190, { label: `进化成${to.name}`, kind: miss.length ? 'ghost' : 'go', w: 240, h: 54, size: 18, onClick: async () => {
          if (miss.length) { toast(this, '还差：' + miss.join('、'), 'bad'); return; }
          if (evos.length > 1 && (await dialog(this, `走「${e.line}」进化成 ${to.name}？选了以后不能换别的线。`, ['进化', '再想想'])) !== 0) return;
          if (!await tryAct(this, 'pet.evolve', { uid, evoId: e.id })) return;
          close(); sfx.levelUp(); toast(this, `进化成 ${to.name}！`, 'ok'); this.scene.restart();
        } })]);
    });
    box.add(new Button(this, 0, h / 2 - 32, { label: '关闭', kind: 'alt', w: 180, h: 50, size: 20, onClick: close }));
    box.setScale(0.8); this.tweens.add({ targets: box, scale: 1, duration: 200, ease: 'Back.out' });
    sfx.open();
  }
}
