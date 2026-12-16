/* Battle screen over core/battle. Each round:
   ① the acting order for the round is shown (speed decides, with a little luck);
   ② the child commands the hero (skill / potion / summon) — tap an enemy to change the target;
   ③ then the pet (attack / pet skill / defend / swap in another pet);
   ④ a hero skill asks the learning question: right = everyone acts as told; wrong = hero and pet only defend;
   ⑤ everyone acts in order, enemies on the intents (and targets) shown above their heads.
   Bodies are the characters' pixel pictures (else emoji); every move plays its skill effect. */
import Phaser from 'phaser';
import { C, W, H, Button, Bar, text, groundShadow, roundRect, cardShape, halo } from '../ui/kit';
import { floatText, flash, burst, impact } from '../ui/fx';
import { landHit } from '../ui/hitfeel';
import { actorBody, act, charArt, tintBody, setPose } from '../ui/actor';
import { heroAura } from '../ui/aura';
import { wornAura } from '../core/forge/aura';
import { playFx, MELEE_FX } from '../ui/skillfx';
import { skillIconKey } from '../ui/hdart';
import { askQuestion } from '../ui/question';
import { enter, go, toast, dialog, tryAct, WEAPON_ZH, gainsText } from './common';
import {
  createBattle, expectedDamage, isSpell, streakMul, beginRound, runRound, canUse, weaponOk, petSkillReady, intentText, intentEmoji, intentAims, skillWords, unit, heroOf, petOf, partyOf, bench,
  canSummon, summonsLeft, roundAsks, potionsLeft, living, livingAllies, hitsFoes, debuffsFoes, picksAlly, ME, nextEndlessWave,
  type Battle, type BEvent, type Unit, type Command, type Commands,
} from '../core/battle/battle';
import { nextQuestion, noteAnswer } from '../core/learn/engine';
import { G, cfg, findBattle } from '../core/data/content';
import type { BattleDef, SkillDef, WeaponType } from '../core/data/types';
import { S, heroLook } from '../core/progress/save';
import { potionOf } from '../core/progress/vitals';
import { recordAnswer } from './learning';
import { floorRoster, type DungeonRun } from '../core/progress/dungeon';
import type { BattleStartResult, BattleFinishResult } from '../core/actions/battle';
import { pkBattle, type PkFighter } from '../core/battle/pk';
import { supportAmount } from '../core/battle/support';
import type { Gains } from '../core/progress/adventure';
import { api, day, now, rng } from '../app';
import { music, sfx } from '../core/audio';
import { weakTo, atkLine } from '../core/stats/stats';
import { PIXEL, queueDmonArt, adoptDmonArt, dmonMissing, heightRel } from '../ui/pixel';
import { lookOf } from '../ui/scenery';
import { region } from '../core/data/content';
import { tileFieldTexture, battleKind, TILE_K } from '../ui/tilemap';
import { hdBg, bgScale } from '../ui/hdart';
import { dungeonBackground, dungeonArtReady } from '../ui/dungeonbg';
import { getLiveSession } from './Boot';
import { allySlots, enemyLayout, FORMATION, isCompact, isTight } from '../ui/formation';
import { ActionError, type ServerEvent } from '../core/api/api';
import { act as runAct, actFailText } from '../core/progress/act';
import { coach, guideSeen, guiding, spotOf, spotAround, type GuideStep } from '../ui/guide';

const TUTORIAL: Record<string, string> = {
  answer: '新手教学：选一个技能，然后回答古语题。答对 = 咒语放出来；答错 = 这回合放不出来。',
  element: '新手教学：属性克制！火克木。迷糊羊是木属性的，用 🔥 炎爆弹，伤害 ×1.5。宠物也会一起战斗哦！',
  intent: '新手教学：看敌人头上的图标和箭头。它要用 💥 技能打谁，谁就要小心——打你就用 🪨 岩甲术（加抗性），打宠物就让宠物防御！',
};
const EL = (id: string) => G().common.elements.find(e => e.id === id);
/* the fight fills the top ~460 px; the command panel and the question sit low and short underneath.
   Units stand in slanted rows (ui/formation.ts): heroes left, pets one column in front, monsters right. */
const PANEL = { top: 522, h: 274 }, QUESTION = { cx: W / 2, top: 470, w: 1240, h: 326 };
/** skill effects that are blows: the attacker runs up to its target for them (GDD §4.3) */
// MELEE_FX (the effects where the caster runs up and strikes) lives with the effects in ui/skillfx.ts
/** how far in front of the target a runner stops, and how long the run takes each way */
const MELEE_GAP = 120, MELEE_RUN_MS = 220;

/** `top` = the body's top edge (-size/2): the name, bars and the intent bubble sit above it */
interface View { c: Phaser.GameObjects.Container; body: Phaser.GameObjects.Container; hp: Bar; hpText: Phaser.GameObjects.Text; ring: Phaser.GameObjects.Graphics; mp?: Bar; status?: Phaser.GameObjects.Text; top?: number }

export class BattleScene extends Phaser.Scene {
  constructor() { super('Battle'); }
  private b!: Battle;
  private target = '';
  private views: Record<string, View> = {};
  private panel!: Phaser.GameObjects.Container;
  private enemyLayer!: Phaser.GameObjects.Container;
  private allyLayer!: Phaser.GameObjects.Container;
  private orderLayer!: Phaser.GameObjects.Container;
  private roundTxt!: Phaser.GameObjects.Text;
  /** the fight's name at the top (a 无尽 fight renames it each wave) */
  private titleTxt?: Phaser.GameObjects.Text;
  /** 无尽: the one small reward card of the last wave (top left, clicks pass through) */
  private waveCard?: Phaser.GameObjects.Container;
  private lastItem?: string;
  private busy = false;
  private cmds: Commands = {};
  private step: 'hero' | 'potion' | 'pet' | 'petPotion' | 'wait' = 'wait';

  /** run: a 地宫 fight (GDD §5.8) — the line-up comes from the floor, and the end screen offers the next fight */
  private run?: DungeonRun;
  /** battle.start's ticket: battle.finish settles the fight against it */
  private ticket = '';
  /** a PK fight (battle/pk.ts): the opponent the server built; null in every other fight */
  private pk: PkFighter | null = null;
  private ending = false;
  private heroDownSaid = false;
  /** party co-op: state comes from the push stream */
  private partyMode = false;
  private partyId = '';
  private partyRound = 0;
  private partyWaitTxt?: Phaser.GameObjects.Text;
  private partyUnsub?: () => void;
  private myOwner = '';
  private partySubmitted = false;
  private partyDeadline = 0;
  private partyDeadlineEvt?: Phaser.Time.TimerEvent;
  private partyTickEvt?: Phaser.Time.TimerEvent;
  private partyPlaying = false;
  /** 实时 PK (GDD §12.3.5): the party machinery, fed by the pvp* pushes; the foe is a player (or a 陪练勇者) */
  private pvpMode = false;
  private matchId = '';
  private pvpFoeDone = false;
  /** a question is on screen: pushes wait until it closes */
  private pvpAsking = false;
  /** this fight's first round is on screen (from the push or the snapshot) */
  private pvpRoundSeen = false;
  /** a 地宫 fight: fetch the floor's monster pictures first (they are not loaded at start-up) */
  preload() {
    const run = (this.sys.settings.data as { run?: DungeonRun } | undefined)?.run;
    if (run) queueDmonArt(this, floorRoster(run.floor).monsters);
  }
  /** the 地宫 monsters on the field whose pictures are not loaded yet (a team fight never went through preload, so they
      showed another, borrowed picture than the floor list did — 2026-12-12): load them now, then draw the enemies again */
  private dmonLoading = false;
  private ensureDmonArt() {
    if (!PIXEL || !this.b || this.dmonLoading) return;
    const miss = dmonMissing(this.b.enemies.map(e => e.id));
    if (!miss.length) return;
    this.dmonLoading = true;
    queueDmonArt(this, miss);
    this.load.once('complete', () => {
      this.dmonLoading = false;
      adoptDmonArt(this);
      if (this.sys.isActive() && this.b && !this.partyPlaying) { this.drawEnemies(); this.refresh(); }
    });
    this.load.start();
  }
  /** 首领挑战 (GDD §10.1.1): the boss battle and tier of this fight (solo) */
  private boss: { battle: string; tier: number } | null = null;
  create(d: { battle?: string; run?: DungeonRun; boss?: { battle: string; tier: number }; party?: boolean; partyId?: string; pk?: string; pvp?: string; pvpRound?: Extract<ServerEvent, { type: 'pvpRound' }> }) {
    adoptDmonArt(this);
    this.run = d.run;
    this.boss = d.boss ?? null;
    this.ticket = '';
    this.pk = null;
    this.ending = false;
    this.pvpMode = !!d.pvp;
    this.matchId = d.pvp ?? '';
    this.pvpFoeDone = false;
    this.pvpAsking = false;
    // the scene object is reused: the last fight's battle and "an animation is playing" must not leak into this one
    // (a stale battle made startPvp skip the first round's snapshot, so the child waited a whole round, 60 s, to get in)
    this.pvpRoundSeen = false;
    this.partyPlaying = false;
    this.partyMode = !!d.party || this.pvpMode;
    this.partyDeferred = [];
    this.partyBgDone = false;
    // the scene object is reused: HP left over from the last fight (same unit keys, e.g. the next party-dungeon fight) must go
    this.shown = {};
    // Phaser calls no shutdown() method by itself: hook the scene's shutdown event (drops the push listener and timers)
    this.events.once('shutdown', () => this.shutdown());
    this.partyId = d.partyId ?? '';
    this.myOwner = getLiveSession()?.getUserId() ?? '';
    if (this.pvpMode) { void this.startPvp(d.pvpRound); return; }
    if (this.partyMode) { void this.startParty(); return; }
    void this.start(d);
  }
  shutdown() {
    this.clearPartyTimers();
    this.partyUnsub?.();
    this.partyUnsub = undefined;
    // unlock unless we're still in a fighting party (e.g. left mid-fight → party null)
    const p = getLiveSession()?.getParty();
    if (!p || p.state !== 'fighting') getLiveSession()?.setPartyLocked(false);
  }

  private partyBgDone = false;
  /** co-op: dungeon parties use the cave tiles; region parties use the host region's painted field */
  private partyBackdrop() {
    if (this.partyBgDone || !this.b) return;
    this.partyBgDone = true;
    if (this.b.dungeon && PIXEL && dungeonArtReady(this)) {
      dungeonBackground(this, this.b.dungeon.floor, {
        wallH: 230,
        keepClear: [[FORMATION.heroX - 80, FORMATION.heroX + FORMATION.petAhead + 2 * FORMATION.stepX + 70]],
      });
    } else {
      const key = this.b.regionId + '_battle', painted = PIXEL ? hdBg(this, key) : '';
      if (painted) this.add.image(W / 2, H / 2, painted).setScale(bgScale(key)).setDepth(-8);
    }
    text(this, W / 2, 28, this.b.def.name, 28, { display: true }).setStroke(halo('#ffffff'), 6);
  }
  /** owner for partyOf / heroOf / … — party mode uses playerId, solo uses ME */
  private own() { return this.partyMode ? this.myOwner : ME; }

  /** co-op: wait for round pushes; commands go through partyCommand */
  private async startParty() {
    getLiveSession()?.setPartyLocked(true);
    const wait = text(this, W / 2, H / 2, '组队战斗准备中…', 26, { color: C.muted });
    this.partyUnsub = getLiveSession()?.onEvent(e => this.onPartyEvent(e));
    wait.destroy();
    enter(this, { stage: true });
    music.play('battle');
    this.roundTxt = text(this, W / 2, 60, '', 17, { color: C.muted }).setStroke(halo('#ffffff'), 4);
    // below the turn-order strip (y 96), not on it
    this.partyWaitTxt = text(this, W / 2, 136, '等待回合…', 18, { color: C.muted, weight: 800 }).setStroke(halo('#ffffff'), 4);
    this.orderLayer = this.add.container(0, 0);
    this.allyLayer = this.add.container(0, 0);
    this.enemyLayer = this.add.container(0, 0);
    this.panel = this.add.container(0, 0);
    new Button(this, 90, 36, {
      label: '离开', kind: 'ghost', w: 130, h: 46,
      onClick: async () => {
        // a mid-fight leave cannot be undone: ask first, with staying as the big button (party-dungeon-spec §1 输了 / 离开)
        const d = this.b?.dungeon;
        const later = d ? '，这一层后面的几场也不能参加了' : '';
        const i = await dialog(this, `离开后，这一场的奖励拿不到${later}，也不能再回到这支队伍。\n队友会接着打。真的要离开吗？`,
          ['继续战斗', '离开队伍'], { title: '要离开吗？' });
        if (i !== 1) return;
        try { await api.leaveParty(this.partyId); } catch { /* ignore */ }
        getLiveSession()?.setPartyLocked(false);
        go(this, 'Social', { tab: 'party' });
      },
    });
    // if the round push already fired before we subscribed, pull a snapshot now
    try {
      const snap = await api.getParty();
      if (snap.party) getLiveSession()?.handleServerEvent({ type: 'party', party: snap.party });
      if (snap.round && snap.round.partyId === (this.partyId || snap.party?.id)) {
        if (!this.partyId) this.partyId = snap.round.partyId;
        this.onPartyEvent(snap.round);
      }
    } catch { /* offline / no party: stay on wait label until a round arrives */ }
  }

  private clearPartyTimers() {
    this.partyDeadlineEvt?.remove(false);
    this.partyDeadlineEvt = undefined;
    this.partyTickEvt?.remove(false);
    this.partyTickEvt = undefined;
  }

  private partyWaitLabel(waiting: number, deadline = this.partyDeadline) {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (this.pvpMode) {
      if (this.partySubmitted) return this.pvpFoeDone ? '结算中…' : `等对手出招…（${left}s）`;
      return `${this.pvpFoeDone ? '对手已出招 · ' : ''}请出招（${left}s）`;
    }
    if (this.partySubmitted) {
      return waiting > 0 ? `等队友…（还剩 ${waiting} 人，倒计时 ${left}s）` : '结算中…';
    }
    return waiting > 0 ? `等 ${waiting} 人下指令…（${left}s）` : `本回合 · 倒计时 ${left}s`;
  }

  private armPartyDeadline(deadline: number, waiting: string[]) {
    this.clearPartyTimers();
    this.partyDeadline = deadline;
    const tick = () => {
      if (!this.sys.isActive() || !this.partyMode) return;
      this.partyWaitTxt?.setText(this.partyWaitLabel(waiting.length));
      if (Date.now() >= deadline) {
        // server will auto-defend; close the command panel
        this.panel?.removeAll(true);
        this.step = 'wait';
        this.partyWaitTxt?.setText('回合截止，按防御处理…');
      }
    };
    if (this.pvpMode) waiting = this.pvpFoeDone ? [] : ['foe'];
    tick();
    this.partyTickEvt = this.time.addEvent({ delay: 250, loop: true, callback: tick });
    const ms = Math.max(0, deadline - Date.now());
    this.partyDeadlineEvt = this.time.delayedCall(ms, () => {
      if (!this.sys.isActive() || this.partySubmitted || this.ending) return;
      this.qCtl?.close?.(); // a question still open closes with the round (the server guards for us)
      this.panel?.removeAll(true);
      this.step = 'wait';
      this.busy = false;
      this.partyWaitTxt?.setText('回合截止，按防御处理…');
    });
  }

  /** true while this scene is showing the party fight `id` (the online overlay uses it to pull members into a fight) */
  isPartyFight(id: string): boolean { return this.sys.isActive() && this.partyMode && this.partyId === id; }

  /** a round / end push that came while the last round's events were still playing: handled once they finish */
  private partyDeferred: ServerEvent[] = [];
  private onPartyEvent(e: ServerEvent) {
    if (!this.sys.isActive() || !this.partyMode) return;
    // the server sends `events` and the next `round` (or `end`) back to back: let the animation finish first
    if (this.partyPlaying && (e.type === 'round' || e.type === 'end')) { this.partyDeferred.push(e); return; }
    // the same round again (a reconnect snapshot) while my question is open: keep answering it
    if (e.type === 'round' && e.partyId === this.partyId && this.qCtl && e.round === this.partyRound) return;
    if (e.type === 'round' && e.partyId === this.partyId) {
      this.qCtl?.close?.(); // a newer round: last round's question is over
      this.b = e.battle as Battle;
      this.partyRound = e.round;
      // not on the waiting list = my orders are in (sent before, or auto-guard while I was offline): a reconnect
      // must not leave the old skill panel up, whose taps the server would refuse
      this.partySubmitted = !e.waiting.includes(this.myOwner);
      this.panel?.removeAll(true);
      this.cmds = {};
      this.busy = false;
      this.step = 'wait';
      this.views = {};
      this.allyLayer?.removeAll(true);
      this.enemyLayer?.removeAll(true);
      this.drawAllies();
      this.drawEnemies();
      this.ensureDmonArt();
      this.drawOrder();
      this.refresh();
      this.armPartyDeadline(e.deadline, e.waiting);
      this.roundTxt?.setText(`第 ${e.round} 回合`);
      this.partyBackdrop();
      // already dead / already submitted / past deadline → no panel
      if (this.ending || this.partyPlaying) return;
      if (Date.now() >= e.deadline) return;
      if (!e.waiting.includes(this.myOwner)) {
        this.partyWaitTxt?.setText(this.partyWaitLabel(e.waiting.length));
        return;
      }
      this.openPartyCommands();
    }
    if (e.type === 'submitted' && e.partyId === this.partyId) {
      this.partyWaitTxt?.setText(this.partyWaitLabel(e.waiting.length));
    }
    if (e.type === 'events' && e.partyId === this.partyId) {
      this.qCtl?.close?.(); // the round was settled without our answer (the clocks differ a little): drop the question
      this.clearPartyTimers();
      this.panel?.removeAll(true);
      this.step = 'wait';
      this.b = e.battle as Battle;
      void this.playPartyEvents(e.events as BEvent[]);
    }
    if (e.type === 'end' && e.partyId === this.partyId) {
      this.ending = true;
      this.clearPartyTimers();
      const r = e.mine.result as BattleFinishResult & {
        floor?: number; fight?: number; fights?: number;
        next?: { fight: number; fights: number } | null;
        floorReward?: { name: string; emoji: string; gains: Gains } | null;
        boss?: { tier: number; first: boolean; nextOpen: boolean };
      };
      // more fights coming: stay locked so the child cannot wander; round push returns to Battle
      if (!r?.next) getLiveSession()?.setPartyLocked(false);
      go(this, 'BattleEnd', {
        win: e.result === 'win',
        gains: r?.gains ?? undefined,
        vit: r?.vit,
        battle: this.b?.def?.id ?? '',
        advanced: !!r?.advanced,
        answered: this.b?.answered ?? 0,
        correct: this.b?.correct ?? 0,
        partyFloor: r?.floor,
        partyFight: r?.fight,
        partyFights: r?.fights,
        partyNext: r?.next ?? null,
        partyFloorReward: r?.floorReward ?? null,
        boss: this.b?.challenge ? { ...(r?.boss ?? { tier: this.b.challenge.tier, first: false, nextOpen: false }), battle: this.b.def.id, party: true } : undefined,
      });
    }
  }

  private async playPartyEvents(ev: BEvent[]) {
    this.partyPlaying = true;
    this.busy = true;
    try {
      // battle snap is post-round; walk events backwards so HP bars animate from the start of the round
      const hp: Record<string, number> = {};
      for (const u of [...this.b.allies, ...this.b.enemies]) hp[u.key] = u.hp;
      for (let i = ev.length - 1; i >= 0; i--) {
        const e = ev[i];
        if (e.k === 'hit' || e.k === 'burn') hp[e.to] = (hp[e.to] ?? 0) + e.amount;
        else if (e.k === 'heal') hp[e.to] = Math.max(0, (hp[e.to] ?? 0) - e.amount);
        else if (e.k === 'revive') hp[e.to] = 0;
      }
      this.shown = hp;
      await this.play(ev);
    } finally {
      this.partyPlaying = false;
      this.busy = false;
      this.refresh();
      for (const d of this.partyDeferred.splice(0)) { if (this.pvpMode) this.onPvpEvent(d); else this.onPartyEvent(d); }
    }
  }

  /** same hero → potion → pet flow as solo, keyed by myOwner */
  private openPartyCommands() {
    if (this.ending || this.partySubmitted || this.busy) return;
    const h = heroOf(this.b, this.own());
    this.drawOrder();
    this.refresh();
    if (!h.alive) {
      if (!this.heroDownSaid) { this.heroDownSaid = true; toast(this, `${h.name} 倒下了！宠物可以用回复药把勇者救醒——宠物也倒下就输了`, 'bad'); }
      this.toPet();
      return;
    }
    if (h.stun > 0) { toast(this, `${h.name} 晕住了，这回合动不了——宠物出手也要先答对题`, 'info'); this.toPet(); return; }
    this.heroPanel();
  }
  /** the server hands out the ticket for this fight (and rolls a 地宫 line-up) before anything is drawn */
  private async start(d: { battle?: string; run?: DungeonRun; pk?: string; boss?: { battle: string; tier: number } }) {
    const wait = text(this, W / 2, H / 2, '准备战斗…', 26, { color: C.muted });
    const args = d.pk ? { kind: 'pk', opponent: d.pk } : d.run ? { kind: 'dungeon', run: d.run } : d.boss ? { kind: 'boss', battleId: d.boss.battle, tier: d.boss.tier }
      : { kind: 'region', regionId: findBattle(d.battle!).region.id, battleId: d.battle };
    const r = await tryAct<BattleStartResult>(this, 'battle.start', args);
    if (!this.sys.isActive()) return;
    wait.destroy();
    if (!r) { if (d.pk) go(this, 'Social', { tab: 'rank', board: 'pk' }); else if (d.boss) go(this, 'BossChallenge', { battle: d.boss.battle }); else go(this, d.run ? 'Dungeon' : 'Hub', d.run ? { floor: d.run.floor } : undefined); return; }
    this.ticket = r.ticket.id;
    this.pk = r.pk ?? null;
    // a 首领挑战 fight: the server's BattleDef (tier, helpers) is the fight's own, not a dungeon line-up
    if (d.boss && r.def) { this.build({ battle: d.boss.battle }, null, r.def); return; }
    this.build(d, r.def ?? null);
  }
  private build(d: { battle?: string; run?: DungeonRun }, ddef: BattleDef | null, bossDef?: BattleDef) {
    const battleId = this.pk ? 'pk' : ddef?.id ?? d.battle!;
    // the dungeon is the boss den's dark tiles; elsewhere the painted field (hdart.ts) first — a boss fight in its own book's field
    const fieldRegion = bossDef ? findBattle(bossDef.id).region.id : S().currentRegion;
    const painted = PIXEL && !ddef ? hdBg(this, fieldRegion + '_battle') : '';
    const cave = ddef && PIXEL && dungeonArtReady(this); // the floor's own dungeon, built from the GPT pieces (dungeonbg.ts)
    const field = painted || cave || !PIXEL ? '' : tileFieldTexture(this, ddef ? 'den' : battleKind(battleId, lookOf(region(S().currentRegion).themeTags)), 'battle');
    enter(this, field || painted || cave ? { backdrop: false } : { stage: true });
    if (cave) dungeonBackground(this, d.run!.floor, { wallH: 230, keepClear: [[FORMATION.heroX - 80, FORMATION.heroX + FORMATION.petAhead + 2 * FORMATION.stepX + 70]] });
    if (painted) this.add.image(W / 2, H / 2, painted).setScale(bgScale(fieldRegion + '_battle')).setDepth(-8);
    else if (field) this.add.image(0, 0, field).setOrigin(0, 0).setScale(TILE_K).setDepth(-8);
    this.heroDownSaid = false;
    this.views = {}; this.busy = false; this.lastItem = undefined; this.cmds = {}; this.step = 'wait';
    this.b = this.pk ? pkBattle(S(), this.pk, rng) : createBattle(S(), battleId, rng, [], ddef ? { def: ddef, floor: d.run!.floor } : undefined, undefined, bossDef);
    if (ddef && !cave) this.add.rectangle(W / 2, H / 2, W, H, 0x140c26, 0.45).setDepth(-7); // no pieces: dim den tiles
    music.play(this.b.enemies.some(e => e.monster?.boss) ? 'boss' : 'battle');
    this.titleTxt = text(this, W / 2, 28, this.b.def.name, 28, { display: true }).setStroke(halo('#ffffff'), 6);
    this.roundTxt = text(this, W / 2, 60, '', 17, { color: C.muted }).setStroke(halo('#ffffff'), 4);
    new Button(this, 90, 36, { label: '撤退', kind: 'ghost', w: 130, h: 46, onClick: () => this.flee() });
    this.orderLayer = this.add.container(0, 0);
    this.allyLayer = this.add.container(0, 0);
    this.enemyLayer = this.add.container(0, 0);
    this.panel = this.add.container(0, 0);
    this.drawAllies();
    this.drawEnemies();
    this.ensureDmonArt();
    this.refresh();
    this.time.delayedCall(300, () => this.round());
  }

  /* ---- views ---- */
  private bar(c: Phaser.GameObjects.Container, y: number, w: number) {
    const hp = new Bar(this, 0, y, w, 17, C.hp), hpText = text(this, 0, y, '', 11, { weight: 800 }).setStroke(halo('#ffffff'), 3);
    c.add([hp, hpText]);
    return { hp, hpText };
  }
  private drawAllies() {
    for (const k of Object.keys(this.views)) if (unit(this.b, k)?.side === 'ally' || !unit(this.b, k)) { this.views[k].c.destroy(); delete this.views[k]; }
    this.allyLayer.removeAll(true);
    // a PK has the foe's party too: only the ones standing on my side are drawn here
    const parties = this.b.parties.filter(p => this.b.allies.some(u => u.key === p.hero));
    const solo = parties.length <= 1;
    const compact = isCompact(parties.length);
    const slots = allySlots(parties.length);
    const nameSz = solo ? 17 : (compact ? FORMATION.compactNameSize : 15);
    const barW = compact ? FORMATION.compactBarW : 130;
    parties.forEach((party, pi) => {
      const mine = party.owner === this.own();
      const h = this.b.allies.find(u => u.key === party.hero);
      if (!h) return;
      const { hero: hs, pet: ps } = slots[pi] ?? slots[slots.length - 1];
      const size = solo ? 112 : compact ? FORMATION.compactHero : (mine ? 100 : 90), top = -size / 2;
      const c = this.add.container(hs.x, hs.y), ring = this.add.graphics();
      const wt = party.weapon;
      const avatar = mine ? heroLook(S()) : (h.avatar || (h.id === 'hero' ? 'boy1' : h.id));
      const body = actorBody(this, avatar + (wt === 'staff' ? '' : '@' + wt), h.emoji, size);
      // top to bottom: status, name (a star = the hero I command in a party), HP, MP, body
      // my hero's outfit aura (GDD §7.7; other players' gear is not known here)
      const aura = mine && !this.pvpMode ? heroAura(this, wornAura(S()), size) : null;
      c.add([groundShadow(this, 0, size * 0.5 + 4, size * 1.05, size * 0.22), ring, ...(aura ? [aura.back] : []), body, ...(aura ? [aura.front] : []),
        text(this, 0, top - (compact ? 36 : 46), `${mine && !solo ? '★ ' : ''}${h.name}  Lv ${h.level}`, nameSz, { weight: 800, color: mine && !solo ? C.sunShade : C.ink }).setStroke(halo('#ffffff'), 5)]);
      const { hp, hpText } = this.bar(c, top - (compact ? 18 : 24), barW);
      const mp = new Bar(this, 0, top - (compact ? 4 : 8), barW, compact ? 10 : 12, C.mp); c.add(mp);
      const status = text(this, 0, top - (compact ? 52 : 68), '', compact ? 12 : 14, { color: C.blue, weight: 800 }).setStroke(halo('#ffffff'), 4); c.add(status);
      this.allyLayer.add(c);
      this.views[h.key] = { c, body, hp, hpText, ring, mp, status, top };
      this.hitArea(c, h, size + 40, size + 90);

      const pet = party.pet ? this.b.allies.find(u => u.key === party.pet) : undefined;
      if (pet && pet.alive) {
        // a pet with a picture stands at its true height beside its hero (capped), so evolved forms visibly grow
        const rel = heightRel(pet.id), shown = rel ? Math.max(FORMATION.petMinRel, Math.min(rel, solo ? FORMATION.petMaxRel : FORMATION.petMaxRelParty)) : 0;
        const psize = shown ? Math.round(size * shown) : solo ? 84 : compact ? FORMATION.compactPet : 72, ptop = -psize / 2;
        const pBarW = compact ? FORMATION.compactPetBarW : 110;
        const pc = this.add.container(ps.x, ps.y), pring = this.add.graphics();
        const pbody = shown ? actorBody(this, pet.id, pet.emoji, size * shown / rel!, { exact: true }) : actorBody(this, pet.id, pet.emoji, psize);
        const bob = this.add.container(0, 0, [pbody]);
        const el = EL(pet.element);
        pc.add([groundShadow(this, 0, psize * 0.5 + 4, psize * 1.1, psize * 0.24), pring, bob,
          // the pet stands right in front of its owner, on the same row: no owner label needed
          text(this, 0, ptop - (compact ? 34 : 44), `${el?.emoji ?? ''}${pet.name}  Lv ${pet.level}`, solo ? 15 : (compact ? 12 : 13), { weight: 800 }).setStroke(halo('#ffffff'), 5)]);
        const bars = this.bar(pc, ptop - (compact ? 18 : 24), pBarW);
        const pmp = new Bar(this, 0, ptop - (compact ? 4 : 8), pBarW, compact ? 10 : 12, C.mp); pc.add(pmp);
        const pstatus = text(this, 0, ptop - (compact ? 50 : 68), '', compact ? 11 : 13, { color: C.blue, weight: 800 }).setStroke(halo('#ffffff'), 4); pc.add(pstatus);
        this.allyLayer.add(pc);
        this.views[pet.key] = { c: pc, body: pbody, hp: bars.hp, hpText: bars.hpText, ring: pring, mp: pmp, status: pstatus, top: ptop };
        this.tweens.add({ targets: bob, y: -8, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.hitArea(pc, pet, psize + 50, psize + 90);
      }
    });
    // lower rows stand in front
    this.allyLayer.sort('y');
  }
  private hitArea(c: Phaser.GameObjects.Container, u: Unit, w: number, h: number) {
    c.setSize(w, h).setInteractive({ useHandCursor: true }).on('pointerup', () => toast(this, this.describe(u)));
  }
  private describe(u: Unit) {
    const s = u.stats, bits = [`❤️ ${u.hp}/${u.maxHp}`, u.side === 'ally' ? atkLine(s) : `攻 ${Math.round(s.atk)}`, `防 ${Math.round(s.def)}`, `速 ${Math.round(s.spd)}`];
    if (s.counter_rate) bits.push(`反击 ${Math.round(s.counter_rate * 100)}%`);
    if (s.combo_rate) bits.push(`连击 ${Math.round(s.combo_rate * 100)}%`);
    if (s.lifesteal) bits.push(`吸血 ${Math.round(s.lifesteal * 100)}%`);
    return `${u.name}：${bits.join(' · ')}`;
  }
  private drawEnemies() {
    for (const k of Object.keys(this.views)) if (!this.b.allies.some(a => a.key === k)) { this.views[k].c.destroy(); delete this.views[k]; }
    this.enemyLayer.removeAll(true);
    // 2026-12-12 (user: the monsters' formation stays the same all fight): every monster keeps the spot it started on;
    // a fallen one leaves its spot empty instead of the others moving up
    const list = this.b.enemies;
    this.aim();
    const col = Math.min(list.length, FORMATION.oneColumnMax);
    // more than 3 monsters (endless, party dungeon): the tight layout — name under the feet, bar on the head, one-line bubble
    const tight = isTight(list.length), TT = FORMATION.tight;
    const spots = enemyLayout(list.length, tight && list.length > FORMATION.oneColumnMax ? list.findIndex(e => e.monster?.boss) : -1);
    const crowd = list.length > FORMATION.oneColumnMax, compact = isCompact(col) || isCompact(this.b.parties.length);
    const barW = tight ? TT.barW : compact ? FORMATION.compactBarW : 130;
    list.forEach((e, i) => {
      if (!e.alive) return;
      const { x, y } = spots[i];
      const c = this.add.container(x, y);
      const ring = this.add.graphics();
      const size = tight ? (e.monster?.boss ? Math.max(spots[i].size, TT.boss) : spots[i].size)
        : e.monster?.boss
          ? (compact ? FORMATION.compactBoss : crowd ? 130 : 150)
          : (compact ? FORMATION.compactEnemy : crowd ? 88 : 104);
      const top = -size / 2;
      // a PK foe that is a player: their own hero look and weapon, like the heroes on my side
      const foeParty = e.role === 'hero' ? this.b.parties.find(p => p.hero === e.key) : undefined;
      const look = foeParty ? (e.avatar || 'boy1') + (foeParty.weapon === 'staff' ? '' : '@' + foeParty.weapon) : e.id;
      const body = actorBody(this, look, e.emoji, size, { flip: true });
      if (e.monster?.tint !== undefined) tintBody(body, e.monster.tint); // a 地宫 monster in a later round (floor 101+) changes colour
      const bob = this.add.container(0, 0, [body]);
      const el = EL(e.element);
      if (tight) {
        // name, level and element in one short line under the feet, shrunk to its width budget
        const name = text(this, 0, size * 0.5 + TT.nameDy, `${el?.emoji ?? ''}${e.name} Lv${e.level}`, TT.nameSize, { weight: 800 }).setStroke(halo('#ffffff'), 4);
        if (name.width > TT.nameW) name.setScale(TT.nameW / name.width);
        c.add([groundShadow(this, 0, size * 0.5 + 4, size * 1.05, size * 0.22), ring, bob, name]);
      } else {
        // above: (the intent bubble, drawn in refresh) name, HP; under the feet: element and what it fears
        c.add([groundShadow(this, 0, size * 0.5 + 4, size * 1.05, size * 0.22), ring, bob,
          text(this, 0, top - (compact ? 32 : 40), `${e.name}  Lv ${e.level}`, compact ? FORMATION.compactNameSize : 15, { weight: 800 }).setStroke(halo('#ffffff'), 5),
          text(this, 0, size * 0.5 + (compact ? 14 : 18), `${el?.emoji ?? ''}${el?.name ?? ''}${weakTo(e.element).length ? ` · 怕 ${weakTo(e.element).map(w => EL(w)?.emoji).join('')}` : ''}`, compact ? 11 : 13, { weight: 800, color: C.muted }).setStroke(halo('#ffffff'), 4)]);
      }
      const { hp, hpText } = this.bar(c, top + (tight ? TT.barDy : compact ? -16 : -20), barW);
      c.setSize(size + 50, size + 110).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (!e.alive) return;
        this.target = e.key; sfx.tap(); this.refresh();
        if (this.step === 'hero') this.heroPanel(); else if (this.step === 'potion') this.potionPanel('hero'); else if (this.step === 'pet') this.petPanel(); else if (this.step === 'petPotion') this.potionPanel('pet');
      });
      this.enemyLayer.add(c);
      this.views[e.key] = { c, body, hp, hpText, ring, top };
      this.tweens.add({ targets: bob, y: -6, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
    this.enemyLayer.sort('y');
  }
  private drawOrder(acting?: string) {
    this.orderLayer.removeAll(true);
    const keys = this.b.order.filter(k => unit(this.b, k)?.alive);
    if (!keys.length) return;
    const step = 54, x0 = W / 2 - ((keys.length - 1) * step) / 2;
    this.orderSpot = { x: x0 - 80, y: 70, w: (keys.length - 1) * step + 116, h: 52 }; // for the battle guide
    this.orderLayer.add(text(this, x0 - 40, 96, '出手', 14, { color: C.muted, weight: 800 }).setOrigin(1, 0.5));
    keys.forEach((k, i) => {
      const u = unit(this.b, k)!, x = x0 + i * step, on = k === acting;
      this.orderLayer.add(roundRect(this, 46, 40, 14, u.side === 'ally' ? C.leafSoft : C.coralSoft, on ? C.sunShade : u.side === 'ally' ? C.leaf : C.coral, on ? 4 : 2).setPosition(x, 96));
      this.orderLayer.add(charArt(this, x, 96, u.role === 'hero' ? (u.owner === this.own() ? heroLook(S()) : (u.avatar || heroLook(S()))) : u.id, u.emoji, 28));
      if (i < keys.length - 1) this.orderLayer.add(text(this, x + step / 2, 96, '›', 16, { color: C.muted }));
    });
  }
  /** HP shown on the bars while a round plays out, by unit key; empty = show the real HP */
  private shown: Record<string, number> = {};
  /** keep the target on a living enemy: when the chosen one falls, aim at the next (the biggest, as at the start), so
     the ring, the command panels' numbers and the next command all follow it */
  private aim() {
    const list = living(this.b);
    if (!list.some(e => e.key === this.target)) this.target = [...list].sort((a, b) => b.maxHp - a.maxHp)[0]?.key ?? '';
  }
  private refresh() {
    this.aim();
    const b = this.b, h = heroOf(b, this.own());
    this.roundTxt.setText(`第 ${b.round} 回合` + (b.def.waves.length > 1 ? ` · 第 ${b.wave + 1}/${b.def.waves.length} 波` : '') + `　🔷 魔力 ${h.mp}/${h.maxMp}`);
    for (const u of [...b.allies, ...b.enemies]) {
      const v = this.views[u.key];
      if (!v) continue;
      const hp = Math.max(0, Math.min(u.maxHp, this.shown[u.key] ?? u.hp));
      v.hp.set(hp / u.maxHp); v.hpText.setText(`${hp}/${u.maxHp}`);
      if (v.mp) v.mp.set(u.maxMp ? u.mp / u.maxMp : 0);
      v.ring.clear();
      if (u.side === 'enemy' && u.key === this.target && u.alive) v.ring.lineStyle(5, C.sun, 1).strokeCircle(0, 0, -(v.top ?? -52) * 1.3);
      if (u.side === 'ally' && v.status) {
        const st: string[] = [];
        if (u.shield > 0) st.push(`🛡️${u.shield}`);
        if (u.guard) st.push('防御中');
        if (u.atkDown > 0) st.push('🌀攻↓');
        if (u.atkDown < 0) st.push('⚔️攻↑');
        if (u.stun > 0) st.push('💫');
        if (u.burnTurns > 0) st.push('🔥');
        v.status.setText(st.join(' '));
      }
      if (u.side === 'enemy') {
        v.c.list.filter(o => o.name === 'intent').forEach(o => o.destroy());
        // a PK foe's next move is secret: a small status line instead of the intent bubble
        if (this.pvpMode && u.alive) {
          const st: string[] = [];
          if (u.shield > 0) st.push(`🛡️${u.shield}`);
          if (u.stun > 0) st.push('💫');
          if (u.burnTurns > 0) st.push('🔥');
          if (u.atkDown > 0) st.push('🌀攻↓');
          if (st.length) v.c.add(text(this, 0, (v.top ?? -52) - 58, st.join(' '), 14, { color: C.blue, weight: 800 }).setStroke(halo('#ffffff'), 4).setName('intent'));
        } else if (u.alive) {
          const aim = intentAims(u.intent) ? unit(b, u.aim) : undefined;
          const enemyN = b.enemies.length, tight = isTight(enemyN), TT = FORMATION.tight;
          const compact = tight || isCompact(Math.min(enemyN, FORMATION.oneColumnMax)) || isCompact(b.parties.length);
          // a skill attack: its name and target on top, what it does in small letters under (so 2–3 bubbles fit side by side)
          // compact (party dungeon): one short line only — icon + target, no skillWords subtitle
          // asleep (until hit) or confused: say so instead of the move it will not make as planned
          const sk = u.stun > 0 || u.sleep > 0 || u.confuse > 0 || compact ? null : u.intent?.kind === 'skill' ? u.intent : null;
          const it = u.stun > 0 ? '💫 眩晕中' : u.sleep > 0 ? (compact ? `😴 ${u.sleep}` : `😴 睡着了（${u.sleep} 回合，被打会醒）`) : u.confuse > 0 ? (compact ? `💫 ${u.confuse}` : `💫 迷惑中（${u.confuse} 回合）`)
            : compact ? `${intentEmoji(u.intent)}${aim?.alive ? ` → ${aim.emoji}` : ''}`
            : `${intentEmoji(u.intent)} ${u.intent?.kind === 'skill' ? (u.intent.name ?? '技能') : intentText(u.intent)}${aim?.alive ? ` → ${aim.emoji}` : ''}`;
          const extra = u.defUp && !compact ? '  🛡️防御中' : '';
          const danger = u.intent?.skill === 'heavy' || ['skill', 'charge', 'howl', 'sweep', 'drain'].includes(u.intent?.kind ?? ''); // big hits and boss moves show in red
          const T = v.top ?? -52, by = tight ? T + TT.bubbleDy : sk ? T - 78 : T - (compact ? 56 : 70);
          const y0 = sk ? T - 86 : by;
          const t = text(this, 0, y0, it + extra, compact ? 13 : 15, { weight: 800, color: danger ? C.coral : C.ink });
          // tight: the bubble keeps to its width budget so it never reaches the neighbour
          if (tight && t.width + 20 > TT.bubbleW) t.setScale((TT.bubbleW - 20) / t.width);
          const sub = sk ? text(this, 0, T - 66, skillWords(sk), 12, { weight: 800, color: C.muted }) : null;
          const w = tight ? Math.min(TT.bubbleW, t.displayWidth + 20) : Math.max(t.width, sub?.width ?? 0) + 26;
          const h = tight ? TT.bubbleH : sk ? 52 : (compact ? 32 : 38);
          const dx = Math.min(0, W - 8 - (v.c.x + w / 2)); // the rightmost monster's bubble stays on the screen
          const bub = this.add.container(dx, 0, [roundRect(this, w, h, tight ? 13 : 19, C.surface, danger ? C.coral : C.line, 2).setPosition(0, by), t, ...(sub ? [sub] : [])]);
          if (u.shadows) v.c.add(text(this, 0, (v.top ?? -52) - 88, '🌑 × ' + u.shadows + '  答对驱散', 15, { color: C.blue, weight: 800 }).setStroke(halo('#ffffff'), 4).setName('intent'));
          v.c.add(bub.setName('intent'));
        }
      }
    }
  }

  /* ---- turn flow ---- */
  private async round() {
    const ev = beginRound(this.b, rng);
    await this.play(ev);
    if (this.b.result) return this.end();
    this.cmds = {};
    this.drawOrder();
    this.refresh();
    const h = heroOf(this.b, this.own());
    // a fallen hero sits the rounds out; the pet fights on (the battle is lost only when both are down)
    if (!h.alive) { if (!this.heroDownSaid) { this.heroDownSaid = true; toast(this, `${h.name} 倒下了！宠物可以用回复药把勇者救醒——宠物也倒下就输了`, 'bad'); } this.toPet(); return; }
    if (h.stun > 0) { toast(this, `${h.name} 晕住了，这回合动不了——宠物出手也要先答对题`, 'info'); this.toPet(); return; }
    this.heroPanel();
  }

  private frame(title: string) {
    this.panel.removeAll(true);
    const P = this.panel;
    P.add(cardShape(this, 1240, PANEL.h, 30, C.surface, C.line, { strokeW: 3, wood: true }).setPosition(W / 2, PANEL.top + PANEL.h / 2));
    const tut = this.b.def.tutorial && TUTORIAL[this.b.def.tutorial];
    if (tut && this.step === 'hero') P.add([cardShape(this, 1160, 36, 16, C.goldSoft, C.sunShade, { strokeW: 2 }).setPosition(W / 2, PANEL.top + 30), text(this, W / 2, PANEL.top + 30, tut, 16, { weight: 800, color: C.sunInk, wrap: 1140 })]);
    else P.add(text(this, W / 2, PANEL.top + 32, title, 18, { weight: 800, color: C.ink }));
    return P;
  }
  /** the command buttons; `pic` is the picture shown left of the label (a skill's own icon, else its emoji) */
  private grid(items: { label: string; sub: string; ok: boolean; hot?: boolean; pic?: string; on: () => void }[], y0 = PANEL.top + 78) {
    const P = this.panel, cols = 4;
    items.forEach((x, i) => {
      const cx = W / 2 + ((i % cols) - (cols - 1) / 2) * 290, cy = y0 + Math.floor(i / cols) * 76; // rows clear the tip above, their own sub lines and the bottom buttons
      const btn = new Button(this, cx, cy, { label: x.label, emoji: x.pic, kind: x.ok ? (x.hot ? 'go' : 'alt') : 'ghost', w: 270, h: 54, size: 21, onClick: () => { if (x.ok && !this.busy) x.on(); else sfx.bad(); } });
      if (!x.ok) btn.setEnabled(false);
      P.add(btn);
      P.add(text(this, cx, cy + 42, x.sub, 13, { color: x.hot ? C.coral : C.muted, weight: 800 }));
    });
  }

  /** " · 约 30–33" for a hit on the chosen enemy, " · 护盾 80" / " · 回血 120" for support skills */
  private numbers(from: Unit, s: SkillDef, tgt?: Unit) {
    if (s.power > 0 && hitsFoes(s) && tgt && tgt.side === 'enemy') {
      const d = expectedDamage(from, tgt, s.power, s.element, s.effects.find(f => f.kind === 'pierce')?.value ?? 0, isSpell(s));
      return ` · 约 ${d.lo}–${d.hi}`;
    }
    const sh = s.effects.find(f => f.kind === 'shield'), he = s.effects.find(f => f.kind === 'heal');
    // the caster's own max HP stands in for the receiver's (hero skills); pet skills are a fixed amount anyway
    if (sh) return ` · 护盾 ${supportAmount(sh, from, from.maxHp)}`;
    if (he) return ` · 回血 ${supportAmount(he, from, from.maxHp)}`;
    const up = s.effects.find(f => f.kind === 'atkUp');
    if (up) return ` · 攻击 +${Math.round(up.value * 100)}%`;
    const fast = s.effects.find(f => f.kind === 'spdUp');
    if (fast) return ` · 速度 +${Math.round(fast.value * 100)}%`;
    const guard = s.effects.find(f => f.kind === 'defUp');
    if (guard) return ` · 防御 +${Math.round(guard.value * 100)}%`;
    const res = s.effects.find(f => f.kind === 'resUp');
    if (res) return ` · 抗性 +${Math.round(res.value * 100)}%`;
    const ctl = s.effects.find(f => f.kind === 'sleep' || f.kind === 'confuse' || f.kind === 'stun');
    if (ctl) return ` · ${ctl.chance !== undefined && ctl.chance < 1 ? `${Math.round(ctl.chance * 100)}% ` : ''}${ctl.kind === 'sleep' ? '昏睡' : ctl.kind === 'stun' ? '眩晕' : '迷惑'} ${ctl.turns ?? 1} 回合`;
    const weak = s.effects.find(f => f.kind === 'atkDown' || f.kind === 'defDown');
    if (weak) return ` · ${weak.kind === 'atkDown' ? '攻击' : '防御'} -${Math.round(weak.value * 100)}%`;
    return '';
  }

  /** ① the hero's command */
  private heroPanel() {
    this.step = 'hero';
    const o = this.own(), b = this.b, h = heroOf(b, o), party = partyOf(b, o), tgt = unit(b, this.target);
    const P = this.frame(`① ${h.name} 做什么？${tgt?.alive ? `　🎯 ${tgt.emoji} ${tgt.name}` : ''}（点敌人可以换目标）`);
    const items = party.skills.map(s => {
      const el = EL(s.element);
      const hot = !!tgt && hitsFoes(s) && !!el && el.beats.includes(tgt.element);
      // control and debuff skills have no power but go at the enemies
      const foes = s.power > 0 || debuffsFoes(s);
      const who = s.target === 'ally' ? ' · 选队友' : s.target === 'ally2' ? ' · 两个队友' : s.target === 'all' ? (foes ? ' · 全体' : ' · 全队') : s.target === 'two' ? ' · 打两个' : s.target === 'three' ? ' · 打三个' : '';
      return { label: s.name, pic: skillIconKey(this, s.id) || s.emoji, sub: `${s.mpCost ? '🔷' + s.mpCost : '不耗魔力'}${who}${this.numbers(h, s, tgt)}${hot ? ' · 克制！' : ''}`, ok: canUse(b, s, o), hot,
        ...(weaponOk(b, s, o) ? {} : { sub: `要拿${WEAPON_ZH[s.weapon as WeaponType]}才能用` }),
        on: () => void this.pickHero(picksAlly(s) ? 'ally' : 'enemy', t => ({ kind: 'skill', skill: s.id, target: t })) };
    });
    // 防御 (GDD §5.1): no question, no magic; the hero's defence doubles from the start of the round
    items.push({ label: '防御', pic: '🛡️', sub: '不答题 · 这回合受到的伤害大减', ok: true, hot: false, on: () => void this.setCmd('hero', { kind: 'defend' }) });
    this.grid(items);
    // bottom row: potions (their own page, so any number of kinds fit), summon
    const kinds = Object.entries(party.items).filter(([, n]) => n > 0);
    let potionBtn: Button | undefined;
    if (kinds.length) P.add(potionBtn = new Button(this, 170, PANEL.top + PANEL.h - 42, { label: `🧪 药水（${kinds.reduce((a, [, n]) => a + n, 0)} 瓶）`, kind: 'alt', w: 240, h: 42, size: 17, onClick: () => { if (!this.busy) this.potionPanel('hero'); } }));
    else P.add(text(this, 170, PANEL.top + PANEL.h - 56, '没有药水了', 16, { color: C.muted }));
    const pet = petOf(b, o);
    if ((!pet || !pet.alive) && canSummon(b, o)) {
      P.add(new Button(this, W - 190, PANEL.top + PANEL.h - 42, { label: `🐾 召唤宠物（剩 ${summonsLeft(b, o)} 次）`, kind: 'go', w: 300, h: 42, size: 17, onClick: () => { if (!this.busy) void this.pickSummon(k => { this.cmds[h.key] = k; this.toPet(); }); } }));
    }
    if (!this.partyMode) this.heroGuide(potionBtn); // a co-op round has a clock: no guide there
  }

  /* ---- 战斗引导 (GDD §5.1): spotlight guides the first time each part of a battle comes up (ui/guide.ts) ---- */
  private orderSpot?: { x: number; y: number; w: number; h: number };
  /** a unit's spot from its known size (drawn rings and shadows make container bounds far too big): name to feet */
  private unitSpot(v: View) {
    const top = v.top ?? -52;
    return { x: v.c.x - 90, y: v.c.y + top - 58, w: 180, h: -top * 2 + 84 };
  }
  /** two spots together */
  private join(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  /** where the command buttons sit */
  private gridSpot(rows = 2) { return { x: W / 2 - 590, y: PANEL.top + 44, w: 1180, h: rows * 76 - 4 }; }
  /** the first hero command ever: enemy, its intent, own side, turn order, skills, retreat; later, the first time
     HP is low with potions in the bag, the potion button */
  private heroGuide(potionBtn?: Button) {
    if (guiding()) return;
    const h = heroOf(this.b, this.own()), mine = this.views[h.key], pet = petOf(this.b, this.own()), pv = pet?.alive ? this.views[pet.key] : undefined;
    if (!guideSeen('battle')) {
      const foe = this.views[this.target], bubble = foe?.c.getByName('intent') as Phaser.GameObjects.Container | null;
      const steps: GuideStep[] = [];
      if (foe) steps.push({ spot: this.unitSpot(foe), say: '这是敌人。它头上的红条是体力，打到 0 就赢了！有好几个敌人时，点一下就能换攻击目标。' });
      const words = bubble?.list.filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text) ?? [];
      if (words.length) steps.push({ spot: spotAround(words, 14), say: '敌人头上的气泡告诉你：它下回合要做什么、要打谁。打得狠的时候要小心哦！' });
      if (mine) steps.push({ spot: pv ? this.join(this.unitSpot(mine), this.unitSpot(pv)) : this.unitSpot(mine), say: `这是你${pv ? '和宠物' : ''}。红条是体力，蓝条是魔力。用技能要花魔力，战斗之间不会自己回满。` });
      if (this.orderSpot) steps.push({ spot: this.orderSpot, say: '出手顺序：从左到右轮流出手，速度快的先动。' });
      steps.push({ spot: this.gridSpot(Math.ceil((partyOf(this.b, this.own()).skills.length + 1) / 4)), say: '在这里给勇者选技能。写着「克制！」的属性打这个敌人伤害更高！敌人要狠狠打你的时候，可以选 🛡️ 防御。' });
      steps.push({ spot: { x: 20, y: 10, w: 140, h: 54 }, say: '打不过可以点「撤退」，回村子练练、升了级再来。' });
      void coach(this, steps, 'battle');
      return;
    }
    if (potionBtn && h.hp < h.maxHp * 0.5 && !guideSeen('battle.potion'))
      void coach(this, [{ spot: spotOf(potionBtn, 8), say: '体力不多了！点「药水」喝一瓶。喝药也要先答对一道题，答错药水会留在包里。' }], 'battle.potion');
  }
  /** ① / ② the potion page, for the hero or the pet (they share the bag): every potion left, what it would do for
     the one using it, then whom to give it to. Either way the round asks one question first. */
  private potionPanel(who: 'hero' | 'pet') {
    this.step = who === 'hero' ? 'potion' : 'petPotion';
    const o = this.own(), b = this.b, u = who === 'hero' ? heroOf(b, o) : petOf(b, o)!, party = partyOf(b, o);
    const P = this.frame(who === 'hero' ? `① ${u.name} 喝哪瓶药？（要先答对一道题；答错药水留在包里）` : `② ${u.emoji} ${u.name} 用哪瓶药？（要先答对一道题；答错药水留在包里）`);
    // the hero has fallen: the pet can wake them with a 回复药 (a fallen pet never comes back in the fight)
    const down = who === 'pet' ? heroOf(b, o) : undefined, heroDown = !!down && !down.alive;
    const items = Object.keys(party.items).map(id => [id, potionsLeft(b, this.cmds, id, o, u.key)] as const).filter(([, n]) => n > 0).map(([id, n]) => {
      const it = G().common.items[id], v = potionOf(id);
      const bits = [v.cure ? '解除点燃、眩晕、攻击降低' : '',
        v.heal ? (v.heal >= 1 ? '体力回满' : `+${Math.round(u.maxHp * v.heal)}❤️`) : '', v.mp ? (v.mp >= 1 ? '魔力回满' : `+${Math.round(u.maxMp * v.mp)}🔷`) : ''].filter(Boolean);
      if (heroDown && v.heal) return { label: `${it.emoji} ${it.name}×${n}`, sub: `救醒勇者（${Math.round(Math.min(1, v.heal) * 100)}% 体力）`, ok: true, hot: true,
        on: () => this.setCmd(who, { kind: 'item', item: id, target: down!.key }) };
      return { label: `${it.emoji} ${it.name}×${n}`, sub: bits.join(' · '), ok: true,
        on: () => void this.pickHero('ally', t => ({ kind: 'item', item: id, target: t }), who) };
    });
    this.grid(items);
    P.add(new Button(this, 170, PANEL.top + PANEL.h - 42, { label: '← 回到技能', kind: 'ghost', w: 200, h: 42, size: 17, onClick: () => { if (!this.busy) { if (who === 'hero') this.heroPanel(); else this.petPanel(); } } }));
  }
  /** record a command for the hero (then on to the pet) or for the pet (then the round plays) */
  private setCmd(who: 'hero' | 'pet', c: Command) {
    const o = this.own();
    this.cmds[who === 'hero' ? heroOf(this.b, o).key : petOf(this.b, o)!.key] = c;
    sfx.tap();
    if (who === 'hero') this.toPet(); else void this.go();
  }
  private async pickHero(kind: 'ally' | 'enemy', make: (target?: string) => Command, who: 'hero' | 'pet' = 'hero') {
    let target: string | undefined = this.target;
    if (kind === 'ally') {
      const allies = livingAllies(this.b);
      if (allies.length > 1) {
        const i = await dialog(this, '给谁用？', [...allies.map(a => `${a.emoji} ${a.name}（${a.hp}/${a.maxHp}）`), '取消']);
        if (i >= allies.length) return;
        target = allies[i].key;
      } else target = allies[0]?.key;
    }
    this.setCmd(who, make(target));
  }
  private async pickSummon(done: (c: Command) => void) {
    const o = this.own();
    const list = bench(this.b, o);
    const i = await dialog(this, `换谁上场？（这场战斗还能召唤 ${summonsLeft(this.b, o)} 次）`, [...list.map(p => `${p.emoji} ${p.name} ${p.hp}/${p.maxHp}`), '取消'], { w: 960 });
    if (i >= list.length) return;
    done({ kind: 'summon', pet: list[i].uid! });
  }

  /** ② the pet's command (skipped when there is no pet that can act) */
  private toPet() {
    const pet = petOf(this.b, this.own());
    if (!pet || !pet.alive || pet.stun > 0) { if (pet?.alive && pet.stun > 0) toast(this, `${pet.name} 晕住了`, 'info'); void this.go(); return; }
    this.petPanel();
  }
  private petPanel() {
    this.step = 'pet';
    const o = this.own(), b = this.b, pet = petOf(b, o)!, tgt = unit(b, this.target);
    const P = this.frame(`② ${pet.emoji} ${pet.name} 做什么？（🔷 魔力 ${pet.mp}/${pet.maxMp}）${tgt?.alive ? `　🎯 ${tgt.emoji} ${tgt.name}` : ''}`);
    const set = (c: Command) => { this.cmds[pet.key] = c; sfx.tap(); void this.go(); };
    // one button per skill the pet knows (one more for each evolution, GDD §8.1)
    const skillRows = (pet.skills ?? (pet.skill ? [pet.skill] : [])).map(sk => {
      const el = EL(sk.element), ready = petSkillReady(pet, sk.id);
      const hot = !!tgt && hitsFoes(sk) && !!el && el.beats.includes(tgt.element);
      return { label: sk.name, pic: skillIconKey(this, sk.id) || sk.emoji, sub: `🔷${sk.mpCost}（剩 ${pet.mp}）` + (ready ? (sk.target === 'ally' ? ' · 选队友' : sk.target === 'all' ? (sk.power > 0 ? ' · 全体' : ' · 全队') : '') + this.numbers(pet, sk, tgt) + (hot ? ' · 克制！' : '') : ' · 魔力不够'), ok: ready, hot,
        on: async () => {
          if (sk.target !== 'ally') return set({ kind: 'petSkill', target: this.target, skill: sk.id });
          const allies = livingAllies(b);
          const i = await dialog(this, '给谁用？', [...allies.map(a => `${a.emoji} ${a.name}`), '取消']);
          if (i < allies.length) set({ kind: 'petSkill', target: allies[i].key, skill: sk.id });
        } };
    });
    this.grid([
      { label: '普通攻击', pic: '🐾', sub: `${EL(pet.element)?.emoji ?? ''} 打选中的敌人${tgt?.side === 'enemy' ? (() => { const d = expectedDamage(pet, tgt, cfg().petAttackPower, pet.element); return ` · 约 ${d.lo}–${d.hi}`; })() : ''}`, ok: true, on: () => set({ kind: 'attack', target: this.target }) },
      ...skillRows,
      { label: '防御', pic: '🛡️', sub: '这回合受到的伤害大减', ok: true, on: () => set({ kind: 'defend' }) },
      { label: '换宠物', pic: '🔄', sub: canSummon(b, o) ? `还能换 ${summonsLeft(b, o)} 次` : bench(b, o).length ? '次数用完了' : '没有别的宠物', ok: canSummon(b, o), on: () => void this.pickSummon(set) },
    ]);
    if (heroOf(b, o).alive && heroOf(b, o).stun <= 0) P.add(new Button(this, 170, PANEL.top + PANEL.h - 42, { label: '← 重选勇者', kind: 'ghost', w: 200, h: 42, size: 17, onClick: () => { if (!this.busy) { delete this.cmds[heroOf(b, o).key]; this.heroPanel(); } } }));
    // the pet can use a potion from the same bag (what the hero already took this round is not offered again)
    const left = Object.keys(partyOf(b, o).items).reduce((a, id) => a + Math.max(0, potionsLeft(b, this.cmds, id, o, pet.key)), 0);
    const heroDown = !heroOf(b, o).alive; // a 回复药 from the pet wakes the fallen hero
    if (left > 0) P.add(new Button(this, 420, PANEL.top + PANEL.h - 42, { label: heroDown ? `💖 救醒勇者（${left} 瓶药）` : `🧪 药水（${left} 瓶）`, kind: heroDown ? 'go' : 'alt', w: 240, h: 42, size: 17, pulse: heroDown, onClick: () => { if (!this.busy) this.potionPanel('pet'); } }));
    const hc = this.cmds[heroOf(b, o).key];
    if (hc) P.add(text(this, W / 2 + 160, PANEL.top + PANEL.h - 42, `勇者：${this.cmdText(hc)}`, 17, { color: C.muted, weight: 800 }));
    if (!this.partyMode && !guiding()) void coach(this, [{ spot: this.gridSpot(Math.ceil((skillRows.length + 3) / 4)), say: '现在给宠物下命令：🐾 普通攻击不花魔力，宠物技能更厉害，🛡️ 防御这回合少受伤害。' }], 'battle.pet');
  }
  private cmdText(c: Command) {
    const o = this.own(), b = this.b, t = 'target' in c && c.target ? unit(b, c.target) ?? Object.values(partyOf(b, o).pets).find(p => p.key === c.target) : undefined, on = t ? ` → ${t.emoji}` : '';
    if (c.kind === 'skill') { const s = partyOf(b, o).skills.find(x => x.id === c.skill); return `${s?.emoji ?? ''} ${s?.name ?? ''}${on}`; }
    if (c.kind === 'item') { const it = G().common.items[c.item]; return `${it.emoji} ${it.name}${on}`; }
    if (c.kind === 'summon') { const p = partyOf(b, o).pets[c.pet]; return `召唤 ${p.emoji} ${p.name}`; }
    if (c.kind === 'defend') return '🛡️ 防御';
    return '';
  }

  /** ③ question (for a hero skill) → ④ everyone acts (solo) or partyCommand (co-op) */
  private async go() {
    if (this.busy) return;
    if (this.pvpMode) { await this.submitPvpCommands(); return; }
    if (this.partyMode) { await this.submitPartyCommands(); return; }
    this.busy = true; this.step = 'wait';
    this.panel.removeAll(true);
    let correct = true;
    if (roundAsks(this.b, this.cmds, this.own())) correct = await this.ask();
    // the bars show each unit's HP as the events land (the engine has already applied the whole round)
    this.shown = Object.fromEntries([...this.b.allies, ...this.b.enemies].map(u => [u.key, u.hp]));
    const ev = runRound(this.b, this.cmds, { me: correct }, rng);
    // 答对连击: gear with streak_dmg makes each right answer in a row hit harder — say so once it is worth it
    const hero = heroOf(this.b, this.own()), streak = partyOf(this.b, this.own()).streak;
    if (correct && (hero.stats.streak_dmg ?? 0) > 0 && streak >= 2) toast(this, `🔥 答对连击 ×${streak}：伤害 +${Math.round((streakMul(this.b, hero) - 1) * 100)}%`, 'ok');
    await this.play(ev);
    this.busy = false;
    if (this.b.result) return this.end();
    this.round();
  }

  /* ---- 实时 PK (GDD §12.3.5) ---- */
  /** true while this scene shows the PK match `id` (the online overlay uses it) */
  isPvpFight(id: string): boolean { return this.sys.isActive() && this.pvpMode && this.matchId === id; }

  /** PK: wait for the round pushes (and pull the current one in case it came before we listened) */
  private async startPvp(round?: Extract<ServerEvent, { type: 'pvpRound' }>) {
    this.partyUnsub = getLiveSession()?.onEvent(e => this.onPvpEvent(e));
    enter(this, { stage: true });
    music.play('battle');
    this.roundTxt = text(this, W / 2, 60, '', 17, { color: C.muted }).setStroke(halo('#ffffff'), 4);
    this.partyWaitTxt = text(this, W / 2, 136, '对手进场中…', 18, { color: C.muted, weight: 800 }).setStroke(halo('#ffffff'), 4);
    this.orderLayer = this.add.container(0, 0);
    this.allyLayer = this.add.container(0, 0);
    this.enemyLayer = this.add.container(0, 0);
    this.panel = this.add.container(0, 0);
    new Button(this, 90, 36, {
      label: '认输', kind: 'ghost', w: 130, h: 46,
      onClick: async () => {
        const i = await dialog(this, '离开这场 PK 就算输了一场。真的要离开吗？', ['继续战斗', '离开'], { title: '要离开吗？' });
        if (i !== 1 || this.ending) return;
        try { await api.pvpLeave(this.matchId); } catch { go(this, 'Arena'); }
      },
    });
    // the overlay hands over the first round it already got: on screen at once, no wait for a round trip.
    // Not inside create(): the scene only counts as running once create() has returned
    await Promise.resolve();
    if (round?.matchId === this.matchId) this.onPvpEvent(round);
    if (this.pvpRoundSeen) return;
    try {
      const snap = await api.pvpCurrent();
      if (snap.round && snap.round.matchId === this.matchId && !this.pvpRoundSeen) this.onPvpEvent(snap.round);
      else if (!snap.match && !this.pvpRoundSeen) { toast(this, '这场 PK 已经结束了', 'info'); go(this, 'Arena'); }
    } catch { /* offline: the push brings the round when the stream is back */ }
  }

  private onPvpEvent(e: ServerEvent) {
    if (!this.sys.isActive() || !this.pvpMode) return;
    if (!('matchId' in e) || e.matchId !== this.matchId) return;
    // a question on screen, or the last round still playing: wait for it
    if ((this.pvpAsking && e.type !== 'pvpSubmitted') || (this.partyPlaying && (e.type === 'pvpRound' || e.type === 'pvpEnd'))) {
      // the round moved on (or the match ended) while our question was open: close it, the push plays after
      if (this.pvpAsking && !(e.type === 'pvpRound' && e.round <= this.partyRound)) this.qCtl?.close?.();
      this.partyDeferred.push(e); return;
    }
    if (e.type === 'pvpRound') {
      if (this.pvpRoundSeen && e.round < this.partyRound) return; // an older round (the snapshot after the push)
      this.pvpRoundSeen = true;
      this.b = e.battle as Battle;
      this.partyRound = e.round;
      // a reconnect re-sends the round: orders already in (mine, or the server's guard while I was away) stay in —
      // no command panel that would only be refused
      this.partySubmitted = !!e.meDone;
      this.panel?.removeAll(true);
      this.pvpFoeDone = e.foeDone;
      this.cmds = {};
      this.busy = false;
      this.step = 'wait';
      this.views = {};
      this.allyLayer?.removeAll(true);
      this.enemyLayer?.removeAll(true);
      this.drawAllies();
      this.drawEnemies();
      this.drawOrder();
      this.refresh();
      this.armPartyDeadline(e.deadline, []);
      this.partyBackdrop();
      if (e.afk > 0) toast(this, `已经 ${e.afk} 回合没出招了，连续 3 回合不出招就算输`, 'bad');
      if (this.ending || Date.now() >= e.deadline) return;
      if (this.partySubmitted) { this.partyWaitTxt?.setText(this.partyWaitLabel(0)); return; }
      // my side is down (only the pet / hero left counts): the server defends for me
      const h = heroOf(this.b, this.own()), pet = petOf(this.b, this.own());
      if (!h.alive && !pet?.alive) return;
      this.openPartyCommands();
    }
    if (e.type === 'pvpSubmitted') {
      this.pvpFoeDone = e.foeDone;
      this.partyWaitTxt?.setText(this.partyWaitLabel(0));
    }
    if (e.type === 'pvpEvents') {
      this.clearPartyTimers();
      this.panel?.removeAll(true);
      this.step = 'wait';
      this.b = e.battle as Battle;
      this.partyWaitTxt?.setText('');
      void this.playPartyEvents(e.events as BEvent[]);
    }
    if (e.type === 'pvpEnd') void this.endPvp(e);
  }

  /** the PK is over: what it did to my record, then back to the arena */
  private async endPvp(e: Extract<ServerEvent, { type: 'pvpEnd' }>) {
    if (this.ending) return;
    this.ending = true;
    this.clearPartyTimers();
    this.panel?.removeAll(true);
    this.partyWaitTxt?.setText('');
    if (e.result === 'win') sfx.good(); else sfx.bad();
    go(this, 'Arena', { result: { result: e.result, why: e.why, settle: e.settle } });
  }

  /** PK: a hero skill asks the server for the question; the pick goes with the orders and the server judges it */
  /** the open question (co-op / PK), so a round that ends without us can close it */
  private qCtl: { close?: () => void } | null = null;
  /** time ran out before the commands went: no question left on screen, the server guards for us this round */
  private roundTimedOut() {
    this.qCtl?.close?.();
    this.qCtl = null;
    this.panel?.removeAll(true);
    this.step = 'wait';
    this.busy = false;
    this.partyWaitTxt?.setText('回合截止，按防御处理…');
  }
  private async submitPvpCommands() {
    if (this.partySubmitted || this.ending) return;
    if (Date.now() >= this.partyDeadline) { this.panel.removeAll(true); this.step = 'wait'; this.partyWaitTxt?.setText('回合截止，按防御处理…'); return; }
    this.busy = true; this.step = 'wait';
    this.panel.removeAll(true);
    const cmds = this.cmds as Record<string, unknown>, round = this.partyRound;
    try {
      let sent = false;
      if (roundAsks(this.b, this.cmds, this.own())) {
        const q = await api.pvpQuestion(this.matchId, round);
        if (q && this.sys.isActive() && !this.ending) {
          this.pvpAsking = true;
          let failure: unknown = null;
          this.qCtl = {};
          const res = await askQuestion(this, q as unknown as Parameters<typeof askQuestion>[1], QUESTION, {
            deadline: this.partyDeadline, control: this.qCtl,
            judge: async picked => {
              try {
                const r = await api.pvpCommand(this.matchId, round, cmds, picked);
                this.partySubmitted = true; sent = true;
                return r.judge ?? { correct: true, answer: picked, reveal: '' };
              } catch (err) { failure = err; throw err; }
            },
          });
          this.pvpAsking = false;
          this.qCtl = null;
          if (res.timedOut && !sent) { this.roundTimedOut(); return; }
          if (res.failed) throw failure ?? new Error('judge failed');
        }
      }
      if (!sent) { await api.pvpCommand(this.matchId, round, cmds); this.partySubmitted = true; }
      this.partyWaitTxt?.setText(this.partyWaitLabel(0));
    } catch (err) {
      this.pvpAsking = false;
      toast(this, err instanceof ActionError ? (err.detail ?? err.code) : '出招没发出去', 'bad');
      if (!this.ending && !this.partySubmitted && Date.now() < this.partyDeadline && round === this.partyRound) this.openPartyCommands();
    } finally {
      this.busy = false;
      for (const d of this.partyDeferred.splice(0)) this.onPvpEvent(d);
    }
  }

  /** party: ask locally if needed (no recordAnswer / act), then partyCommand and wait */
  private async submitPartyCommands() {
    if (this.partySubmitted || this.ending) return;
    if (Date.now() >= this.partyDeadline) {
      this.panel.removeAll(true);
      this.step = 'wait';
      this.partyWaitTxt?.setText('回合截止，按防御处理…');
      return;
    }
    this.busy = true; this.step = 'wait';
    this.panel.removeAll(true);
    let answer: { itemId: string; source: string; questionType: string; correct: boolean; ms: number } | undefined;
    if (roundAsks(this.b, this.cmds, this.own())) {
      const q = nextQuestion(S(), day(), now(), rng, this.lastItem);
      if (q) {
        const round = this.partyRound;
        this.qCtl = {};
        const res = await askQuestion(this, q, QUESTION, { deadline: this.partyDeadline, control: this.qCtl });
        this.qCtl = null;
        this.lastItem = q.itemId;
        // the round clock ran out (or the round moved on) while the question was open: it is gone, the server
        // guards for us this round, and the next round's commands open with the next push
        if (res.timedOut || round !== this.partyRound) { this.roundTimedOut(); return; }
        // do NOT call recordAnswer / act — the server credits the answer inside partyCommand
        noteAnswer(q, res.correct); // 错题重出: a wrong one is asked again next round
        answer = { itemId: q.itemId, source: q.source, questionType: q.type, correct: res.correct, ms: Math.max(600, res.ms) };
      }
    }
    this.partySubmitted = true;
    this.partyWaitTxt?.setText(this.partyWaitLabel(1));
    try {
      await api.partyCommand(this.partyId, this.partyRound, this.cmds as Record<string, unknown>, answer);
    } catch (e) {
      this.partySubmitted = false;
      toast(this, e instanceof ActionError ? (e.detail ?? e.code) : '指令失败', 'bad');
      // reopen panel so the child can try again (unless the round already moved on)
      if (!this.ending && Date.now() < this.partyDeadline) this.openPartyCommands();
    } finally {
      this.busy = false;
    }
  }
  private async ask(): Promise<boolean> {
    const s = S();
    const q = nextQuestion(s, day(), now(), rng, this.lastItem);
    if (!q) return true;
    await coach(this, [{ spot: null, say: '答题时间！答对古语题，勇者的技能才能放出来；答错这回合就放不出来。看清楚再选，不着急！' }], 'battle.question');
    const res = await askQuestion(this, q, QUESTION);
    const correct = res.correct;
    this.lastItem = q.itemId;
    // the answer is credited on the server, but the fight does not wait for it: right / wrong is already known here, and
    // waiting stalled the round whenever the request queued behind a save upload (actions run in order, so
    // battle.finish still comes after every answer of the fight)
    void recordAnswer(this, q, correct, res.ms);
    return correct;
  }

  /** animate a list of battle events one after another */
  private async play(ev: BEvent[]) {
    const wait = (ms: number) => new Promise(r => this.time.delayedCall(ms, r));
    const posOf = (key: string) => { const v = this.views[key]; return v ? { x: v.c.x, y: v.c.y - 20 } : { x: W / 2, y: 252 }; };
    const bodyOf = (key: string) => this.views[key]?.body;
    // a melee attacker runs up to its target and stays there while the blow lands, then runs home (GDD §4.3)
    let away: { key: string; x: number; y: number } | undefined;
    const goHome = async () => {
      const a = away; away = undefined;
      const v = a && this.views[a.key];
      if (!a || !v?.c.active) return;
      v.c.setData('kx0', a.x); // knockback slides home here again (ui/hitfeel.ts)
      const faceLeft = a.x < v.c.x;
      setPose(v.body, 'walk', faceLeft);
      await new Promise<void>(r => this.tweens.add({ targets: v.c, x: a.x, y: a.y, duration: MELEE_RUN_MS, ease: 'Sine.inOut', onComplete: () => r() }));
      if (v.c.active) { v.c.setDepth(0); setPose(v.body, 'idle', !faceLeft); }
    };
    const runTo = async (key: string, target: { x: number; y: number }) => {
      const v = this.views[key];
      if (!v) return;
      const dir = target.x >= v.c.x ? 1 : -1;
      const x = target.x - dir * MELEE_GAP, y = target.y + 20; // posOf is 20 px above the container
      if (Math.abs(x - v.c.x) < 30) return; // already standing next to it (a counter-blow)
      if (!away || away.key !== key) away = { key, x: v.c.x, y: v.c.y };
      v.c.setDepth(5);
      setPose(v.body, 'walk', dir < 0);
      sfx.whoosh();
      await new Promise<void>(r => this.tweens.add({ targets: v.c, x, y, duration: MELEE_RUN_MS, ease: 'Sine.inOut', onComplete: () => r() }));
      v.c.setData('kx0', x); // a counter-blow knocks it back to where it stands now, not all the way home
    };
    /** the last attack shown: a combo attack plays it again (pose, swing and effect) before its blow lands */
    let lastCast: Extract<BEvent, { k: 'cast' }> | undefined;
    const swingAgain = async (c: Extract<BEvent, { k: 'cast' }>, target: string) => {
      const melee = MELEE_FX.includes(c.fx), from = posOf(c.who), to = posOf(target);
      const lag = act(this, bodyOf(c.who), melee ? 'attack' : 'cast', to.x >= from.x ? 1 : -1);
      if (melee) { sfx.swing(); await wait(lag || 110); } else { sfx.cast(c.element); if (lag) await wait(lag); }
      await playFx(this, c.fx, from, [to], c.element, { heavy: c.heavy, shine: unit(this.b, c.who)?.side === 'ally', skill: c.skill });
    };
    for (const e of ev) {
      let ms = 380;
      if (e.k === 'cast') lastCast = e;
      // 连击: every combo attack is a whole new attack on screen, not just one more number
      if (e.k === 'hit' && e.combo > 0 && lastCast?.who === e.from) await swingAgain(lastCast, e.to);
      // back home before anyone else acts or the field is redrawn
      if (away && (e.k === 'turn' || e.k === 'retreat' || e.k === 'enter' || e.k === 'summon' || e.k === 'wave' || e.k === 'phase' || e.k === 'end' || (e.k === 'cast' && e.who !== away.key))) await goHome();
      switch (e.k) {
        case 'turn': this.drawOrder(e.who); ms = 120; break;
        case 'cast': {
          const melee = MELEE_FX.includes(e.fx);
          if (melee && e.targets[0] && e.targets[0] !== e.who) await runTo(e.who, posOf(e.targets[0]));
          const from = posOf(e.who), to = e.targets.map(posOf);
          // drawn frames (PixelLab): the blow lands / the spell leaves on the pose's impact frame
          // 灰灰's fox fire (彩虹谷): Ash is not on the field, so the hero does not pose; a fox bubble names who cast it
          const fox = e.skill === 'fox_fire';
          if (fox) floatText(this, from.x - 60, from.y - 110, '🦊 灰灰：狐火！', C.coral);
          const lag = fox ? 0 : act(this, bodyOf(e.who), melee ? 'attack' : 'cast', (to[0]?.x ?? from.x) >= from.x ? 1 : -1);
          if (melee) { sfx.swing(); await wait(lag || 110); } // the lunge reaches the target
          else { sfx.cast(e.element); if (lag) await wait(lag); }
          // tier: higher skill levels get bigger effects; hostile: it goes at the other side (so it may shake the screen)
          const caster = unit(this.b, e.who), hostile = !!e.targets[0] && unit(this.b, e.targets[0])?.side !== caster?.side;
          await playFx(this, e.fx, from, to, e.element, { heavy: e.heavy, shine: caster?.side === 'ally', tier: e.tier, hostile, skill: e.skill });
          ms = 0;
          break;
        }
        case 'hit': {
          if (e.to in this.shown) this.shown[e.to] -= e.amount;
          const p = posOf(e.to), toAlly = unit(this.b, e.to)?.side === 'ally';
          ms = 260;
          const tag = (e.skill === 'fox_fire' ? '灰灰·狐火 ' : e.skill === 'rainbow_chime' ? '七彩铃铛 ' : e.skill === 'counter' ? '反击 ' : e.skill === 'splash_hit' ? '溅射 ' : '') + (e.crit ? '暴击 ' : '') + (e.counter > 1 ? '克制 ' : e.counter < 1 ? '被克 ' : '') + (e.pierce ? '破防 ' : '') + (e.combo ? '连击 ' : '');
          const strong = !!e.crit || e.counter > 1;
          const dir = toAlly ? -1 : 1, tv = this.views[e.to];
          if (strong) sfx.crit(); else if (toAlly) sfx.hurt(); else sfx.hit(); // three layers: low thump, mid crunch, high whoosh
          impact(this, p.x, p.y, toAlly ? C.coral : strong ? C.sun : 0xffffff, strong);
          act(this, bodyOf(e.to), 'hit', dir);
          // white flash → hit-stop → knockback, shake, chips and the bouncing number (ui/hitfeel.ts)
          await landHit(this, p.x, p.y, {
            target: tv?.c, body: tv?.body, dir, strong, toAlly,
            amount: `-${e.amount}` + (e.absorbed ? ` (挡 ${e.absorbed})` : ''), tag: tag.trim() || undefined,
            color: toAlly ? C.coral : strong ? C.sunShade : C.ink, chip: toAlly ? C.coral : strong ? C.sun : C.surface,
          });
          break;
        }
        case 'fizzle': { const p = posOf(e.who); floatText(this, p.x, p.y - 50, e.item ? '答错了，药没喝成…' : '答错了，咒语失败…', C.muted); toast(this, e.item ? '答错了：药水留在包里，勇者和宠物这回合只能防御' : '答错了：勇者和宠物这回合只能防御', 'bad'); sfx.bad(); break; }
        case 'shield': { const p = posOf(e.to); floatText(this, p.x, p.y - 50, `🛡️ 护盾 ${e.amount}`, C.blue); sfx.shield(); break; }
        case 'heal': { if (e.to in this.shown) this.shown[e.to] += e.amount; const p = posOf(e.to); floatText(this, p.x, p.y, `${e.why === 'lifesteal' ? '吸血 ' : ''}+${e.amount}`, C.leaf); if (!e.why) sfx.heal(); ms = e.why ? 250 : 380; break; }
        case 'mp': ms = 0; break;
        case 'item': sfx.heal(); break;
        case 'cure': { const p = posOf(e.to); floatText(this, p.x, p.y - 40, '🍵 清醒了', C.leaf); sfx.heal(); ms = 300; break; }
        case 'revive': {
          // 首领挑战: a helper with 复活 stands up again
          if (unit(this.b, e.to)?.side === 'enemy') {
            sfx.heal(); this.drawEnemies();
            const p = posOf(e.to); floatText(this, p.x, p.y - 40, `🔁 复活了 +${e.amount}`, C.coral);
            toast(this, `${unit(this.b, e.to)?.name ?? '帮手'} 又站起来了！`, 'bad');
            ms = 420; break;
          }
          // the pet woke the fallen hero with a 回复药: the hero stands up again (drawn fresh)
          sfx.heal();
          delete this.shown[e.to]; this.drawAllies(); this.heroDownSaid = false;
          const p = posOf(e.to); floatText(this, p.x, p.y - 40, `💖 醒过来了 +${e.amount}`, C.leaf);
          toast(this, `${unit(this.b, e.to)?.name ?? '勇者'} 被宠物救醒了！`, 'ok');
          ms = 420; break;
        }
        case 'counter': { const p = posOf(e.who); floatText(this, p.x, p.y - 60, '↩️ 反击！', C.dust); ms = 200; break; }
        case 'status': {
          const p = posOf(e.to);
          const label = { stun: '💫 眩晕', sleep: '😴 昏睡', confuse: '💫 迷惑', burn: '🔥 点燃', atkDown: '🌀 攻击降低', atkUp: '⚔️ 攻击提升', spdUp: '💨 速度提升', defUp: '🛡️ 防御提升', resUp: '🔮 抗性提升', defDown: '💔 防御降低', resDown: '🔻 抗性降低', defend: '🛡️ 防御', charge: '⏫ 蓄力！', howl: '📣 嚎叫！' }[e.what] ?? e.what;
          floatText(this, p.x, p.y - 40, label, C.dust);
          if (e.what === 'charge' || e.what === 'howl') sfx.charge(); else if (e.what === 'defend') sfx.shield(); else sfx.debuff();
          break;
        }
        case 'stunned': { const p = posOf(e.who); floatText(this, p.x, p.y - 40, '💫 动不了', C.dust); break; }
        case 'asleep': { const p = posOf(e.who); floatText(this, p.x, p.y - 40, '😴 睡着了', C.dust); break; }
        case 'confused': { const p = posOf(e.who); floatText(this, p.x, p.y - 40, '💫 分不清敌友！', C.coral); break; }
        case 'resist': { const p = posOf(e.who); floatText(this, p.x, p.y - 40, '🛡️ 抵抗！', C.leaf); break; }
        case 'endure': { const p = posOf(e.who); floatText(this, p.x, p.y - 40, '❤️ 永恒之心：坚持住！', C.coral); break; }
        case 'burn': { if (e.to in this.shown) this.shown[e.to] -= e.amount; const p = posOf(e.to); floatText(this, p.x, p.y, `🔥 -${e.amount}`, C.coral); break; }
        case 'die': {
          this.shown[e.who] = 0;
          const v = this.views[e.who], u = unit(this.b, e.who);
          sfx.ko();
          if (v) {
            // a drawn fall plays to its end before the body fades
            const fall = act(this, v.body, 'die', u?.side === 'ally' ? -1 : 1);
            burst(this, v.c.x, v.c.y, 16);
            this.tweens.add({ targets: v.c, alpha: u?.side === 'ally' ? 0.35 : 0, scale: fall ? 1 : 0.7, delay: fall, duration: 300 });
            if (fall) ms = Math.max(ms, fall);
          }
          if (u?.role === 'pet') toast(this, `${u.name} 累倒了${canSummon(this.b, u.owner) ? '，勇者可以召唤别的宠物' : ''}`, 'info');
          break;
        }
        case 'retreat': { const v = this.views[e.who]; if (v) this.tweens.add({ targets: v.c, x: v.c.x - 300, alpha: 0, duration: 300 }); await wait(300); break; }
        case 'enter': { delete this.shown[e.who]; this.drawAllies(); const u = unit(this.b, e.who)!; const v = this.views[e.who]; if (v) { v.c.setScale(0.3); this.tweens.add({ targets: v.c, scale: 1, duration: 350, ease: 'Back.out' }); } toast(this, `${u.emoji} ${u.name} 上场！`, 'ok'); sfx.whoosh(); break; }
        case 'summon': case 'wave': this.shown = Object.fromEntries(Object.entries(this.shown).filter(([k]) => unit(this.b, k)?.side === 'ally')); await wait(250); this.drawEnemies(); if (e.k === 'wave') { if (this.run?.mode !== 'endless') toast(this, `第 ${e.n} 波敌人来了！`); } else toast(this, '敌人召唤了帮手！'); break;
        case 'phase': flash(this); sfx.charge(); toast(this, this.b.def.fox?.shadows ? '七道影子挡住了攻击！答对一道题，灰灰就能驱散它们。' : '它被激怒了！进入第二阶段', 'bad'); break;
        case 'end': break;
      }
      this.refresh();
      if (ms) await wait(ms);
    }
    await goHome();
    this.shown = {};
    this.drawOrder();
    this.refresh();
  }

  private async flee() {
    if (this.b.result) return;
    const i = await dialog(this, (this.run?.mode === 'climb' && cfg().dungeon.winsPerFloor > 1 ? `撤退的话，这一层的连胜（${this.run.wins}/${cfg().dungeon.winsPerFloor}）要从头来。
` : '') + (this.pk ? '撤退算输一场（PK 输了不扣分，今天的次数已经用掉了）。' : '撤退不会损失金币和物品（体力和魔力保持现在的样子）。可以先去野外练练，或者复习一下古语再来。'), ['撤退', '继续战斗']);
    if (i === 0) { this.b.result = 'lose'; void this.end(); }
  }

  /** 无尽: settle the cleared wave and bring the next one into the fight; false = the server said no (the fight then ends
      as usual, so the win is still recorded or explained) */
  private async nextWave(potions: Record<string, number>, petVit: Record<string, { hp: number; mp: number }>): Promise<boolean> {
    const b = this.b, party = partyOf(b, this.own()), hero = heroOf(b);
    let r: (BattleFinishResult & { next: BattleStartResult }) | null = null;
    try {
      r = await runAct<BattleFinishResult & { next: BattleStartResult }>('battle.next', { ticketId: this.ticket, won: true, vit: { hp: hero.hp, mp: hero.mp }, petVit, potions, pets: party.entered });
    } catch (e) {
      if (!(e instanceof ActionError)) console.warn('[act] battle.next', e);
      return false;
    }
    if (!this.sys.isActive() || !r?.next?.def || !r.next.run) return false;
    this.ticket = r.next.ticket.id;
    this.run = r.next.run;
    const ev = nextEndlessWave(b, r.next.def, rng);
    this.titleTxt?.setText(b.def.name);
    this.ending = false;
    this.waveNotice(this.run.wins, gainsText(r.gains), !!r.dungeon?.record);
    await this.play(ev);
    void this.round();
    return true;
  }

  /** 无尽: one reward card per wave, in the top-left corner (clear of the enemies, their intents and the command
   *  panel), never interactive so it cannot take a tap meant for the fight; the next wave's card replaces it */
  private waveNotice(wave: number, gains: string, record: boolean) {
    this.waveCard?.destroy();
    const lines = [`♾️ 第 ${wave} 波打退了！${record ? '　🏅 新纪录' : ''}`, gains ? `奖励：${gains}` : '', `第 ${wave + 1} 波来了，怪物更强了`].filter(Boolean);
    const t = text(this, 0, 0, lines.join('\n'), 17, { weight: 800, wrap: 400 });
    const w = t.width + 32, h = t.height + 22;
    const c = this.add.container(20 + w / 2, 78 + h / 2, [cardShape(this, w, h, 16, C.leafSoft, C.leaf, { strokeW: 2 }), t]).setDepth(900).setAlpha(0);
    this.waveCard = c;
    this.tweens.add({ targets: c, alpha: 0.95, duration: 200 });
    this.tweens.add({ targets: c, alpha: 0, delay: 4200, duration: 500, onComplete: () => { c.destroy(); if (this.waveCard === c) this.waveCard = undefined; } });
    sfx.good();
  }

  /** PK: battle.finish adds the points for a win (nothing of the save is used up), then back to the PK board */
  private async endPk(won: boolean, hero: { hp: number; mp: number }, pets: string[]) {
    music.stop();
    let r: BattleFinishResult | null = null, why: string | undefined;
    try { r = await runAct<BattleFinishResult>('battle.finish', { ticketId: this.ticket, won, vit: { hp: hero.hp, mp: hero.mp }, petVit: {}, potions: {}, pets }); }
    catch (e) { if (!(e instanceof ActionError)) console.warn('[act] battle.finish', e); why = actFailText(e) ?? '没有连上服务器'; }
    if (!this.sys.isActive()) return;
    if (r?.won) sfx.levelUp();
    const name = this.pk?.name ?? '';
    const msg = r?.won ? `你打赢了 ${name}！
PK 积分 +${r.pk?.gain ?? 0}，现在 ${r.pk?.score ?? 0} 分。`
      : won ? `你打赢了 ${name}，可是这场没有记上：${why}`
        : `这次输给了 ${name}。PK 输了不扣分，练练再来！`;
    await dialog(this, msg, ['回 PK 挑战榜'], { title: r?.won ? '⚔️ PK 胜利' : '⚔️ PK 结束' });
    go(this, 'Social', { tab: 'rank', board: 'pk' });
  }
  /** battle.finish: the server settles the fight by the ticket (afterBattle, rewards, story, 地宫) with the same rules */
  private async end() {
    if (this.ending) return;
    this.ending = true;
    const s = S(), b = this.b, party = partyOf(b, this.own());
    // potions drunk: what the bag had minus what the party has left
    const potions: Record<string, number> = {};
    for (const [id, left] of Object.entries(party.items)) { const used = (s.inventory.items[id] ?? 0) - left; if (used > 0) potions[id] = used; }
    const petVit = Object.fromEntries(Object.entries(party.pets).map(([uid, u]) => [uid, { hp: u.hp, mp: u.mp }]));
    const hero = heroOf(b), won = b.result === 'win';
    if (this.pk) { void this.endPk(won, hero, party.entered); return; }
    // 无尽: a wave fell and nobody retreated — the next, stronger wave joins this same fight at once (battle.next settles
    // this wave and hands out the next one in one request)
    if (won && this.run?.mode === 'endless' && await this.nextWave(potions, petVit)) return;
    music.stop();
    // a win the server refuses (too few answers counted, too fast, ticket lost…) is not shown as a loss: the end card
    // says the fight was won but not recorded, and why
    let r: BattleFinishResult | null = null, refused: string | undefined;
    try {
      r = await runAct<BattleFinishResult>('battle.finish', { ticketId: this.ticket, won, vit: { hp: hero.hp, mp: hero.mp }, petVit, potions, pets: party.entered });
    } catch (e) {
      if (!(e instanceof ActionError)) console.warn('[act] battle.finish', e);
      const msg = actFailText(e);
      if (won) refused = msg ?? '没有连上服务器';
      else if (msg && this.sys.isActive()) toast(this, msg, 'bad');
    }
    if (!this.sys.isActive()) return;
    if (r?.won) {
      this.time.delayedCall(600, () => go(this, 'BattleEnd', { win: true, gains: r.gains, vit: r.vit, battle: b.def.id, advanced: r.advanced, answered: b.answered, correct: b.correct, run: r.run, dungeon: r.dungeon,
        boss: this.boss && r.boss ? { ...r.boss, battle: this.boss.battle } : undefined }));
    } else {
      // a loss (or a win the server did not count): the 地宫 run starts over
      this.time.delayedCall(400, () => go(this, 'BattleEnd', { win: false, refused, vit: r?.vit, battle: b.def.id, answered: b.answered, correct: b.correct, run: this.run,
        boss: this.boss ? { tier: this.boss.tier, first: false, nextOpen: false, battle: this.boss.battle } : undefined }));
    }
  }
}
