/* Quests, learning progress, world map, and the paywall. */
import Phaser from 'phaser';
import { C, W, H, Button, Bar, art, text, cardShape, chip } from '../ui/kit';
import { enter, go, topBar, toast, gainsText, paged, MENU_BOX } from './common';
import { hdBg } from '../ui/hdart';
import { PIXEL } from '../ui/pixel';
import { rewardText } from './Npc';
import { G, region, knowledgeItem, findMonster, bandIdx } from '../core/data/content';
import { S, commit, regionState, nowMs } from '../core/progress/save';
import { questStatus, questProgress, claimCommission, rollCommissions, regionOpen } from '../core/progress/quests';
import { summary, masteredCount, rankName, nextRank, ladderOf, stageName, queue, bandProgress, isAssumed } from '../core/learn/engine';
import { daysLeft, purchase, locked } from '../core/progress/subscription';
import { api, day, now, rng } from '../app';
import type { Kind } from '../core/data/types';

const QS: Record<string, string> = { locked: '🔒', available: '❗ 去找 TA 接', active: '进行中', ready: '✅ 去交', done: '✔ 完成' };

export class QuestsScene extends Phaser.Scene {
  constructor() { super('Quests'); }
  create() {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), r = region(s.currentRegion), rs = regionState(r.id);
    // main story
    text(this, 330, 115, '主线', 24, { display: true });
    r.chapters.forEach((c, i) => {
      const done = i < rs.chapter, cur = i === rs.chapter;
      this.add.container(330, 165 + i * 58, [cardShape(this, 560, 50, 16, done ? C.leafSoft : cur ? C.goldSoft : C.surface, C.line, { strokeW: 2 }),
        text(this, -260, 0, `${done ? '✔' : cur ? '▶' : '·'} 第 ${i + 1} 章 ${c.title}`, 19, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
        text(this, 260, 0, c.battle ? `推荐 ${c.recLevel} 级` : '', 15, { color: C.muted, align: 'right' }).setOrigin(1, 0.5)]);
    });
    // side quests
    const side = Object.values(r.quests);
    text(this, 330, 165 + r.chapters.length * 58 + 20, '支线', 24, { display: true });
    side.forEach((q, i) => {
      const st = questStatus(s, r.id, q), y = 165 + r.chapters.length * 58 + 70 + i * 52;
      if (y > H - 30) return;
      this.add.container(330, y, [cardShape(this, 560, 46, 14, st === 'ready' ? C.leafSoft : C.surface, C.line, { strokeW: 2 }),
        text(this, -260, 0, `${q.title}（${r.npcs[q.giver].name}）`, 17, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
        text(this, 260, 0, (st === 'active' ? `${questProgress(s, r.id, q)}/${q.goal.n} ` : '') + QS[st], 15, { color: st === 'ready' ? C.leaf : C.muted, align: 'right' }).setOrigin(1, 0.5)]);
    });
    // commissions
    text(this, 950, 115, '今日委托（每天刷新）', 24, { display: true });
    rollCommissions(s).forEach((c, i) => {
      const m = findMonster(c.target), t = G().regions.flatMap(x => x.commissions).find(x => x.id === c.id)!;
      const box = this.add.container(950, 220 + i * 150, [cardShape(this, 580, 136, 22, c.claimed ? C.bg : C.surface, C.line, { strokeW: 3 }), art(this, -240, -10, m.emoji, 56),
        text(this, -190, -36, `讨伐 ${m.name} ×${c.n}`, 22, { weight: 800, align: 'left' }).setOrigin(0, 0.5),
        text(this, -190, -4, `奖励：${rewardText(t.reward)}`, 15, { color: C.leaf, align: 'left', wrap: 300 }).setOrigin(0, 0.5),
        new Bar(this, -60, 34, 260, 16, C.leaf).set(c.done / c.n, false), text(this, 100, 34, `${c.done}/${c.n}`, 15, { weight: 800 })]);
      if (!c.claimed) box.add(new Button(this, 210, 0, { label: c.done >= c.n ? '领取' : '未完成', kind: c.done >= c.n ? 'go' : 'ghost', w: 120, h: 54, size: 20, onClick: () => {
        const g = claimCommission(s, c.id, rng); if (!g) { toast(this, '还没打够', 'bad'); return; }
        commit(); toast(this, '领取：' + gainsText(g), 'ok'); this.scene.restart();
      } }));
      else box.add(text(this, 210, 0, '已领取', 18, { color: C.muted }));
    });
  }
}

export class LearnScene extends Phaser.Scene {
  constructor() { super('Learn'); }
  create(d: { kind?: Kind } = {}) {
    enter(this);
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S(), sum = summary(s, day()), kind = d.kind ?? 'word';
    // rank card
    const nr = nextRank(s);
    const card = this.add.container(330, 250, [cardShape(this, 580, 260, 28, C.dustSoft, C.dust, { strokeW: 3 }), text(this, 0, -100, `🔮 魔法阶位：${rankName(s.rank)}`, 30, { display: true, color: C.dust })]);
    // the rank counts what was learnt here (not the easier items only checked as already known)
    const mw = masteredCount(s, { kind: 'word' }, true), ms = masteredCount(s, { kind: 'sentence' }, true), mg = masteredCount(s, { kind: 'grammar' }, true);
    if (nr) {
      card.add(text(this, 0, -60, `下一阶：${nr.name}（${nr.reward}）`, 17, { color: C.ink, wrap: 540 }));
      [['单词', mw, nr.words], ['句型', ms, nr.sentences], ['语法', mg, nr.grammar]].forEach(([n, v, need], i) => {
        card.add(text(this, -250, -20 + i * 40, `${n} ${v}/${need}`, 18, { weight: 800, align: 'left' }).setOrigin(0, 0.5));
        card.add(new Bar(this, 80, -20 + i * 40, 320, 18, C.dust).set(Math.min(1, (v as number) / Math.max(1, need as number)), false));
      });
    } else card.add(text(this, 0, -20, '已经是最高阶位！', 22));
    card.add(text(this, 0, 108, '核心词：学完阶梯 + 复习满 30 天；其他词：学完 + 隔天复习一次', 14, { color: C.muted }));
    // daily progress
    const prog = this.add.container(330, 560, [cardShape(this, 580, 300, 28, C.surface, C.line, { strokeW: 3 })]);
    const start = bandIdx(s.learn.band), bp = bandProgress(s);
    prog.add(text(this, 0, -110, `🎯 起点：${bp[start].band.name}（${bp[start].band.grades}）`, 22, { display: true }));
    prog.add(text(this, 0, -82, `学习中 ${sum.learning}　复习中 ${sum.reviewing}　已掌握 ${sum.mastered}`, 16, { weight: 800, color: C.ink }));
    // the start band and its neighbours: how much of each is mastered
    bp.slice(Math.max(0, start - 1), Math.max(0, start - 1) + 3).forEach((p, i) => {
      const y = -48 + i * 32, here = bandIdx(p.band.id) === start;
      prog.add(text(this, -265, y, p.band.name, 16, { weight: 800, align: 'left', color: here ? C.leaf : C.ink }).setOrigin(0, 0.5));
      prog.add(new Bar(this, -50, y, 180, 16, here ? C.leaf : C.dust).set(p.total ? p.mastered / p.total : 0, false));
      prog.add(text(this, 265, y, p.assumed ? `${p.mastered}/${p.total} · 待抽查 ${p.assumed}` : `${p.mastered}/${p.total}`, 13, { color: C.muted, align: 'right' }).setOrigin(1, 0.5));
    });
    const due = queue(s, day(), now()).filter(p => p.source === 'review' || p.source === 'longterm').length;
    prog.add(text(this, 0, 54, due ? `今天有 ${due} 个到期复习，会先出它们` : '今天没有到期的复习，会出新内容', 15, { weight: 800, color: due ? C.coral : C.leaf }));
    prog.add(new Button(this, -120, 108, { label: '场景试炼', emoji: '✨', w: 220, h: 54, size: 20, pulse: true, onClick: () => go(this, 'Trial', { back: 'Learn' }) }));
    prog.add(new Button(this, 130, 108, { label: '重新定级', kind: 'ghost', w: 180, h: 50, size: 18, onClick: () => go(this, 'Placement', { next: 'Learn' }) }));
    // attribution the licences ask for (full text in public/CREDITS.txt)
    text(this, 58, 718, '例句：Tatoeba（CC BY 2.0 FR）', 12, { color: C.muted, align: 'left' }).setOrigin(0, 0.5);
    text(this, 58, 736, '词典：ECDICT（MIT）· 配音：Kokoro', 12, { color: C.muted, align: 'left' }).setOrigin(0, 0.5);
    // item list
    (['word', 'sentence', 'grammar'] as Kind[]).forEach((k, i) => new Button(this, 760 + i * 170, 112, { label: { word: '单词', sentence: '句型', grammar: '语法' }[k], kind: k === kind ? 'go' : 'alt', w: 150, h: 50, onClick: () => this.scene.restart({ kind: k }) }));
    // hardest-first is no use to a child: the start band first, then up, then the easier bands
    const all = (G().knowledge[kind === 'word' ? 'words' : kind === 'sentence' ? 'sentences' : 'grammar'] as { id: string; band: string; order: number }[]);
    const rel = (b: string) => { const d = bandIdx(b) - bandIdx(s.learn.band); return d >= 0 ? d : 100 - d; };
    const items = [...all].sort((x, y) => rel(x.band) - rel(y.band) || x.order - y.order);
    paged(this, items, 10, (it, i, layer) => {
      const k = knowledgeItem(it.id)!, st = s.knowledge[it.id];
      const band = G().knowledge.bands.find(b => b.id === k.band)?.name ?? '';
      const name = (k.kind === 'word' ? `${k.emoji} ${k.en}  ${k.zh}` : k.kind === 'sentence' ? `${k.en}  ${k.zh}` : `${k.title}`) + (k.kind === 'word' && k.core ? ' ★' : '');
      let status = isAssumed(s, k) ? '大概会 · 待抽查' : '还没学', color = C.muted;
      if (st?.mastered) { status = st.assumed ? '✔ 早就会了' : st.rusty ? '已掌握 · 有点生疏' : '✔ 已掌握'; color = st.rusty ? C.sunShade : C.leaf; }
      else if (st?.review) { status = `复习 ${st.review.node}/5 · ${st.review.dueDay <= day() ? '今天到期' : `${st.review.dueDay - day()} 天后`}`; color = C.sunShade; }
      else if (st) { status = `第 ${st.stage}/${ladderOf(k)} 阶 · ${stageName(k, st.stage)}`; color = C.blue; }
      layer.add(this.add.container(960, 175 + i * 52, [cardShape(this, 600, 46, 14, C.surface, C.line, { strokeW: 2 }),
        text(this, -285, 0, name, 17, { weight: 800, align: 'left', wrap: 360 }).setOrigin(0, 0.5), text(this, 285, 0, `${band} · ${status}`, 14, { color, align: 'right' }).setOrigin(1, 0.5)]));
    }, 712, 960); // the page arrows sit under the list (the list is on the right half)
  }
}

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }
  create() {
    enter(this, { region: false });
    topBar(this, { label: '← 村子', to: 'Hub' });
    const s = S();
    // the painted world map (hdart.ts) inside the window, faded so the region cards stay easy to read
    const map = PIXEL ? hdBg(this, 'world') : '';
    if (map) {
      const iw = MENU_BOX.w - 52, ih = MENU_BOX.h - 52, tex = this.textures.get(map).getSourceImage(), k = iw / tex.width, ch = ih / k;
      this.add.image(MENU_BOX.x, MENU_BOX.y, map).setCrop(0, (tex.height - ch) / 2, tex.width, ch).setScale(k).setAlpha(0.55);
    }
    text(this, W / 2, 120, '🗺️ 语灵大陆 · 勇者冒险日记', 34, { display: true }).setStroke('#fff1d2', 8); // readable over the map
    G().regions.forEach((r, i) => {
      const open = regionOpen(s, r.id), rs = regionState(r.id), here = s.currentRegion === r.id;
      const x = W / 2 + (i - (G().regions.length - 1) / 2) * 420;
      const c = this.add.container(x, 400, [cardShape(this, 380, 380, 30, open ? C.surface : C.bg, here ? C.sunShade : C.line, { strokeW: here ? 5 : 3 }), art(this, 0, -110, open ? r.emoji : '🔒', 100),
        text(this, 0, -20, r.name, 30, { display: true }), text(this, 0, 20, `推荐 ${r.recLevel[0]}–${r.recLevel[1]} 级`, 17, { color: C.muted }),
        text(this, 0, 70, open ? r.desc : `先通关「${region(r.unlockAfter).name}」`, 15, { color: C.muted, wrap: 330 })]);
      if (rs.cleared) c.add(chip(this, 0, 130, '日记已写好 ✔', 'full'));
      if (open && !here) c.add(new Button(this, 0, 150, { label: '前往', w: 180, h: 56, onClick: () => { s.currentRegion = r.id; commit(); go(this, 'Hub'); } }));
      if (here) c.add(chip(this, 0, 160, '你在这里', 'gold'));
    });
  }
}

export class PaywallScene extends Phaser.Scene {
  constructor() { super('Paywall'); }
  create(d: { back?: boolean } = {}) {
    enter(this, { region: false });
    const s = S(), sub = s.subscription;
    const expired = locked();
    text(this, W / 2, 100, expired ? '免费体验结束啦' : '会员', 44, { display: true });
    text(this, W / 2, 160, expired ? '订阅后就能继续冒险。你的等级、装备、宠物和学习进度都保存着，一个也不会少。' : `当前：${sub.status === 'trial' ? '免费体验' : 'VIP'}，还剩 ${daysLeft(nowMs())} 天`, 22, { color: C.muted, wrap: 1000 });
    text(this, W / 2, 210, 'VIP 只是 App 的使用权：不卖装备、不卖金币、不卖属性。', 18, { color: C.leaf, weight: 800 });
    G().common.plans.forEach((p, i) => {
      const x = W / 2 + (i - 1) * 340;
      this.add.container(x, 420, [cardShape(this, 300, 280, 30, C.surface, C.line, { strokeW: 3 }), text(this, 0, -90, p.name, 34, { display: true }), text(this, 0, -40, `${p.days} 天`, 22, { color: C.muted }),
        text(this, 0, 10, `价格：${p.price}`, 22, { weight: 800 }),
        new Button(this, 0, 90, { label: '模拟购买', w: 200, h: 64, onClick: async () => {
          await purchase(api, p.id, p.days); commit();
          toast(this, `已开通${p.name}（模拟支付）`, 'ok');
          this.time.delayedCall(800, () => go(this, s.profile ? 'Hub' : 'CreateHero'));
        } })]);
    });
    text(this, W / 2, 600, '这是模拟支付：不会扣任何钱。正式版会接入应用商店 / 微信 / 支付宝，并由家长确认。', 16, { color: C.muted });
    if (d.back && !expired) new Button(this, W / 2, 680, { label: '← 返回', kind: 'alt', w: 200, h: 60, onClick: () => go(this, 'Hub') });
  }
}
