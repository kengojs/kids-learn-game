/* Level player. Also runs review sessions ("feeding" pets): same engine, steps generated from due words. */
import Phaser from 'phaser';
import { C, Bar, Button, panel, roundRect } from '../ui/kit';
import { Guide } from '../ui/guide';
import { burst } from '../ui/fx';
import { enter, backButton, go } from './common';
import { STEPS, type StepCtx } from '../steps/steps';
import type { ReviewStep } from '../core/types';
import { U, shuffle, ownedPets, dueWords, grantLevel } from '../core/rules';
import { save } from '../core/save';
import { say, sfx } from '../core/audio';

export interface LevelData { mode: 'level' | 'review'; level?: number; practice?: boolean }
export interface ReviewResults { practice: boolean; results: Record<string, { right: number; wrong: number }> }

const PRAISE = ['Great! 太棒了！', 'Awesome! 真厉害！', 'Yay! 答对啦！', 'Super! 好极了！'];
export const AREA = { x: 60, y: 92, w: 1160, h: 540, cx: 640, cy: 362 };

export class LevelScene extends Phaser.Scene {
  private data_!: LevelData;
  private steps: ReviewStep[] = [];
  private i = 0;
  private mistakes = 0;
  private streak = 0;
  private results: ReviewResults['results'] = {};
  private token = 0;
  private layer!: Phaser.GameObjects.Container;
  private bar!: Bar;
  private guide!: Guide;
  private feedback!: Phaser.GameObjects.Text;
  private goBtn!: Button;
  private onGo: (() => void) | null = null;

  constructor() { super('Level'); }

  create(data: LevelData) {
    this.data_ = data;
    this.i = 0; this.mistakes = 0; this.streak = 0; this.results = {};
    if (data.mode === 'level') this.steps = U.levels[data.level!].steps;
    else this.steps = this.reviewSteps(!!data.practice);
    if (!this.steps.length) return go(this, 'Farm');

    enter(this);
    const review = data.mode === 'review';
    backButton(this, review ? '← 农场' : '← 地图', () => go(this, review ? 'Farm' : 'Map'));
    this.bar = new Bar(this, 720, 44, 1000, 22, C.leaf);
    panel(this, AREA.cx, AREA.cy, AREA.w, AREA.h);
    this.layer = this.add.container(0, 0);
    this.guide = new Guide(this, 100, 712, 130);
    this.add.container(590, 712, [roundRect(this, 780, 84, 22, C.surface, C.line, 3)]);
    this.feedback = this.add.text(220, 712, '', { fontFamily: '"Baloo 2", "Microsoft YaHei", sans-serif', fontSize: '28px', fontStyle: '800', color: '#17323a', resolution: 2, wordWrap: { width: 740 } }).setOrigin(0, 0.5);
    this.goBtn = new Button(this, 1124, 712, { label: '继续', w: 190, h: 72, pulse: true, onClick: () => this.onGo ? this.onGo() : this.next() });
    if (review) say('Time to eat!');
    this.time.delayedCall(review ? 900 : 0, () => this.renderStep());
  }

  /** each due word gets a listen question and a spelling question, shuffled together */
  private reviewSteps(practice: boolean): ReviewStep[] {
    const pool = practice ? ownedPets().map(p => p.word) : dueWords();
    const words = shuffle(pool).slice(0, U.review.maxWords);
    const steps: ReviewStep[] = [];
    words.forEach(w => {
      this.results[w] = { right: 0, wrong: 0 };
      const others = shuffle(Object.keys(U.words).filter(x => x !== w)).slice(0, 2);
      steps.push({ type: 'listen', answer: w, options: shuffle([w, ...others]), review: w });
      const extra = shuffle('abcdefghijklmnopqrstuvwxyz'.split('').filter(ch => !w.includes(ch)))[0];
      steps.push({ type: 'spell', word: w, extra, feed: true, review: w });
    });
    return shuffle(steps);
  }

  private renderStep() {
    const id = ++this.token;
    const step = this.steps[this.i];
    this.layer.removeAll(true);
    this.bar.set(this.i / this.steps.length);
    this.onGo = null;
    this.goBtn.setLabel('继续').setEnabled(step.type === 'story');
    this.setFeedback(step.type === 'story' ? '听一听，然后点“继续”' : "Let's go! 你可以的！", C.ink);
    this.guide.pose(step.type === 'story' ? (this.i === 0 ? 'wave' : 'idle') : 'point');
    let missed = false;
    const ctx: StepCtx = {
      scene: this, layer: this.layer, area: AREA, feed: this.data_.mode === 'review',
      alive: () => id === this.token,
      later: (ms, fn) => { this.time.delayedCall(ms, () => { if (id === this.token) fn(); }); },
      cheer: at => { sfx.pop(); if (at) burst(this, at.x, at.y, 10); this.guide.happy(); this.setFeedback(PRAISE[Math.floor(Math.random() * PRAISE.length)], C.leaf); },
      miss: card => {
        this.mistakes++; missed = true; this.streak = 0;
        this.setFeedback('Oops! 再试一次', C.coral);
        sfx.bad(); this.guide.oops(); card?.shake(); card?.setState('bad');
        if (card) this.time.delayedCall(450, () => card.active && card.state_ === 'bad' && card.setState('idle'));
      },
      done: (msg, at) => {
        if (id !== this.token) return;
        if (step.review) this.results[step.review][missed ? 'wrong' : 'right']++;
        if (!missed) this.streak++;
        let t = msg ?? PRAISE[Math.floor(Math.random() * PRAISE.length)];
        if (this.streak >= 3) t += `  连对 ${this.streak} 题`;
        this.setFeedback(t, C.leaf);
        sfx.good(); burst(this, at?.x ?? AREA.cx, at?.y ?? AREA.cy - 80); this.guide.happy();
        this.goBtn.setEnabled(true);
      },
      setGo: (label, fn) => { this.goBtn.setLabel(label).setEnabled(true); this.onGo = fn; },
      advance: () => this.next(),
    };
    STEPS[step.type](ctx, step as never);
  }

  private setFeedback(s: string, color: number) { this.feedback.setText(s).setColor('#' + color.toString(16).padStart(6, '0')); }

  private next() {
    this.i++;
    if (this.i < this.steps.length) return this.renderStep();
    if (this.data_.mode === 'review') {
      return go(this, 'ReviewResult', { practice: !!this.data_.practice, results: this.results } satisfies ReviewResults);
    }
    const lv = this.data_.level!;
    const stars = this.mistakes === 0 ? 3 : this.mistakes <= 2 ? 2 : 1;
    const reward = grantLevel(lv, stars);
    save();
    go(this, 'Result', { level: lv, stars, ...reward });
  }
}
