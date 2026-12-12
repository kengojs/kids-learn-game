/* Dev page (fxlab.html): plays any battle skill effect at skill level 1–4 on stand-in units, so the tiered effects
   (src/ui/skillfx.ts, GDD §5.5 / §8.1 技能特效) can be looked at without a fight. Not part of the game build.
   window.fxlab.play(fx, tier, element) is there for scripted checks. */
import Phaser from 'phaser';
import { makeFxTextures } from '../ui/fx';
import { makeSkillTextures, playFx, FX_NAMES, SKILL_FX_NAMES, MELEE_FX, type Pt } from '../ui/skillfx';

const W = 1280, H = 720;
const CASTER: Pt = { x: 300, y: 420 }, ALLY: Pt = { x: 170, y: 520 };
const FOES: Pt[] = [{ x: 860, y: 330 }, { x: 1000, y: 450 }, { x: 860, y: 570 }];
/** effects that land on teammates (buffs, shields, heals) rather than on enemies */
const FRIENDLY = /^(buff_|pet_(tank|thorns|guard|bulwark|heal|regen|shield)$|heal$|shield$)/;

class FxLab extends Phaser.Scene {
  constructor() { super('fxlab'); }
  create() {
    makeFxTextures(this); makeSkillTextures(this);
    this.add.rectangle(W / 2, H / 2, W, H, 0xd9f0c8);
    this.add.rectangle(W / 2, H - 60, W, 120, 0xb7dc9a);
    const body = (p: Pt, color: number, label: string) => {
      this.add.ellipse(p.x, p.y + 44, 90, 22, 0x000000, 0.15);
      this.add.circle(p.x, p.y, 40, color).setStrokeStyle(4, 0x3e1f0e);
      this.add.text(p.x, p.y + 64, label, { fontSize: '18px', color: '#3e1f0e', fontStyle: 'bold' }).setOrigin(0.5);
    };
    body(CASTER, 0xffc93a, '施法者'); body(ALLY, 0x7cc4ff, '队友');
    FOES.forEach((p, i) => body(p, 0xff8370, `敌人 ${i + 1}`));
  }
  /** play `fx` at `tier`: one or all enemies (per `all`), or the teammates for a friendly effect */
  play(fx: string, tier: number, element: string, all: boolean) {
    const friendly = FRIENDLY.test(fx);
    const targets = friendly ? (all ? [CASTER, ALLY] : [ALLY]) : all ? FOES : [FOES[1]];
    return playFx(this, fx, CASTER, targets, element, { tier, hostile: !friendly, shine: MELEE_FX.includes(fx) });
  }
  /** play the effect that skill `id` has of its own (src/ui/skillfx-spec.ts); `friendly` = it lands on the team */
  playSkill(id: string, tier: number, element: string, all: boolean, friendly = false) {
    const targets = friendly ? (all ? [CASTER, ALLY] : [ALLY]) : all ? FOES : [FOES[1]];
    return playFx(this, '', CASTER, targets, element, { tier, hostile: !friendly, skill: id });
  }
}

const scene = new FxLab();
const game = new Phaser.Game({ type: Phaser.AUTO, width: W, height: H, parent: 'game', backgroundColor: '#d9f0c8', scene, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY } });

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pick = $<HTMLSelectElement>('fx');
for (const n of [...FX_NAMES].sort()) pick.add(new Option(n, n));
// every skill of the table gets its own effect: pick one here to see exactly what plays in a fight
const skillPick = $<HTMLSelectElement>('skill');
skillPick.add(new Option('（用旧特效）', ''));
for (const id of [...SKILL_FX_NAMES].sort()) skillPick.add(new Option(id, id));
const run = () => {
  const tier = Number($<HTMLSelectElement>('tier').value), el = $<HTMLSelectElement>('el').value, all = $<HTMLInputElement>('all').checked;
  if (skillPick.value) void scene.playSkill(skillPick.value, tier, el, all, $<HTMLInputElement>('friend').checked);
  else void scene.play(pick.value, tier, el, all);
};
$('go').addEventListener('click', run);
window.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); run(); } });
/** snap(fx, tier, element, all, ms): play, then freeze the frame `ms` later (for screenshots); resume() goes on */
const snap = async (fx: string, tier = 1, element = 'none', all = false, ms = 300) => {
  game.resume(); void scene.play(fx, tier, element, all);
  await new Promise(r => setTimeout(r, ms)); game.pause();
};
/** snapSkill(id, tier, element, all, friendly, ms): the same for a skill's own effect */
const snapSkill = async (id: string, tier = 1, element = 'none', all = false, friendly = false, ms = 300) => {
  game.resume(); void scene.playSkill(id, tier, element, all, friendly);
  await new Promise(r => setTimeout(r, ms)); game.pause();
};
(window as unknown as { fxlab: unknown }).fxlab = {
  play: (fx: string, tier = 1, element = 'none', all = false) => scene.play(fx, tier, element, all),
  playSkill: (id: string, tier = 1, element = 'none', all = false, friendly = false) => scene.playSkill(id, tier, element, all, friendly),
  snap, snapSkill, resume: () => game.resume(), names: FX_NAMES, skills: SKILL_FX_NAMES,
};
