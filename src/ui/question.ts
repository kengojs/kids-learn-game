/* Draws one learning-engine Question and waits for the answer. `choice` = tap one card; `arrange` =
   tap tiles into the answer row (tap a placed tile to take it back); it checks itself when the row is
   full. A wrong answer shows the correct one before continuing. No time limit.
   「🤔 不认识」 in the header: the child doesn't know it — counts as wrong for learning and battle, but shows the
   answer kindly (no buzz) so guessing is never needed.
   Layout: in a low, wide area (the battle) the prompt goes on the left and the answers on the right, so the
   question stays short and the fight above stays in view. Everything is laid out top-down and sized to fit, so
   long sentences wrap instead of overlapping or shrinking to nothing:
   - the prompt (title, picture, English, Chinese) steps its fonts down until it fits its column;
   - long text options get one wide card per row, their font fitted to the card;
   - word tiles keep a readable size and wrap onto several rows; placed words flow into an answer box the same
     way. Letter tiles (spelling) keep one slot per letter.
   - a sentence taken apart (gloss) shows each word as a little card with its meaning underneath;
   - a focus word is drawn in colour with a line under it, so "what does X mean here" points at X. */
import Phaser from 'phaser';
import { PIXEL } from './pixel';
import { C, W, H, Card, Button, art, text, txt, roundRect, cardShape, inset, PU } from './kit';
import { say, sfx } from '../core/audio';
import { checkArrange, type Question } from '../core/learn/questions';
import { stageName as stageNameOf } from '../core/learn/engine';
import { knowledgeItem } from '../core/data/content';
import { burst } from './fx';
import { letterLand, letterTap, slotPulse, spellWin, spellFail, choiceRight, choiceWrong, choiceReveal, wordLand } from './spellfx';

/** unknown = the child tapped 不认识 (counts as a wrong answer, shown kindly) */
export interface Answer { correct: boolean; ms: number; unknown?: boolean; /** the judge could not be reached (PK): nothing was judged */ failed?: boolean;
  /** the round's clock ran out (or the round moved on) before an answer: the question was closed, nothing was answered */ timedOut?: boolean }
/** the server's verdict on a picked answer (实时 PK: the phone is not told the answer before) */
export interface Verdict { correct: boolean; answer: string; reveal: string; say?: string }
/** askQuestion options: `judge` sends the pick away (a choice card, the tiles joined by q.joiner, '' for 不认识) */
export interface AskOpts {
  judge?: (picked: string) => Promise<Verdict>;
  /** co-op / PK round end (epoch ms): the question closes by itself then, answered or not (resolves with timedOut) */
  deadline?: number;
  /** filled in by askQuestion: `close()` shuts the question at once (the round moved on), resolving with timedOut */
  control?: { close?: () => void };
}
const SOURCE: Record<string, [string, number]> = {
  new: ['新咒语', C.sun], check: ['老朋友？', C.leaf], learning: ['学习中', C.blue], review: ['复习节点', C.dust], longterm: ['长期复习', C.dust], practice: ['练习', C.muted], extra: ['加练', C.muted], drill: ['句子加练', C.leaf],
};

/** width of a string in a body-font size, without keeping the text object */
function measure(scene: Phaser.Scene, s: string, size: number, display = true) {
  const t = scene.make.text({ text: s, style: txt(size, { display }) }, false);
  const w = t.width; t.destroy();
  return w;
}

/** lay widths out in rows no wider than maxW; returns each item's row and x centre (rows centred on 0) */
function flow(widths: number[], maxW: number, gap: number) {
  const rows: number[][] = [[]];
  let used = 0;
  widths.forEach((w, i) => {
    const cur = rows[rows.length - 1];
    if (cur.length && used + gap + w > maxW) { rows.push([i]); used = w; } else { cur.push(i); used += (cur.length > 1 ? gap : 0) + w; }
  });
  const pos: { row: number; x: number }[] = [];
  rows.forEach((r, ri) => {
    const total = r.reduce((s, i) => s + widths[i], 0) + gap * (r.length - 1);
    let x = -total / 2;
    r.forEach(i => { pos[i] = { row: ri, x: x + widths[i] / 2 }; x += widths[i] + gap; });
  });
  return { pos, rows: rows.length };
}

export function askQuestion(scene: Phaser.Scene, q0: Question, area = { cx: W / 2, top: 345, w: 1200, h: 445 }, opts: AskOpts = {}): Promise<Answer> {
  const q: Question = { ...q0 };
  // dev-only test hook: window.__auto = true / false answers every question right / wrong at once
  const auto = import.meta.env.DEV ? (window as unknown as { __auto?: boolean }).__auto : undefined;
  if (auto !== undefined && opts.judge) {
    // a judged question: send a pick anyway (the first card / the tiles as dealt) and take the verdict
    const pick = q0.mode === 'choice' ? q0.options?.[0] ?? '' : (q0.tiles ?? []).slice(0, q0.need ?? q0.tiles?.length).join(q0.joiner ?? ' ');
    return opts.judge(pick).then(v => ({ correct: v.correct, ms: 1000 }), () => ({ correct: false, ms: 1000, failed: true }));
  }
  if (auto !== undefined) return new Promise(r => scene.time.delayedCall(150, () => r({ correct: auto, ms: 1000 })));
  return new Promise(res => {
    const t0 = Date.now();
    const layer = scene.add.container(0, 0).setDepth(500);
    // resolves once; the round clock (deadline) or the caller (control.close) can end the question early
    let settled = false, clock: Phaser.Time.TimerEvent | undefined;
    const resolve = (a: Answer) => { if (settled) return; settled = true; clock?.remove(false); if (opts.control) opts.control.close = undefined; res(a); };
    const timeUp = () => {
      if (settled) return;
      done = true;
      if (layer.active) layer.destroy();
      resolve({ correct: false, ms: Date.now() - t0, timedOut: true });
    };
    if (opts.control) opts.control.close = timeUp;
    if (opts.deadline) clock = scene.time.delayedCall(Math.max(0, opts.deadline - Date.now()), () => { if (!judging) timeUp(); });
    const { cx, top, w, h } = area;
    const side = h < 400 && w >= 1000;
    const left = cx - w / 2, bottom = top + h - 18;
    const L = side ? { cx: left + 245, w: 450 } : { cx, w };
    const R = side ? { cx: left + 490 + (w - 510) / 2, w: w - 510 } : { cx, w };
    layer.add(cardShape(scene, w, h, 30, C.surface, C.line, { strokeW: 3, wood: true }).setPosition(cx, top + h / 2));
    if (side) { const d = scene.add.graphics(); for (let yy = top + 30; yy < top + h - 30; yy += 16) d.fillStyle(C.line, 1).fillRect(left + 486, yy, 4, 8); layer.add(d); }

    // header: where the question comes from, and the speaker
    const [srcName, srcColor] = q.type === 'place' ? ['小测', C.blue] : SOURCE[q.source] ?? ['', C.muted];
    const item = knowledgeItem(q.itemId), stageName = item ? stageNameOf(item, q.stage) : '';
    layer.add(text(scene, left + 40, top + 38, q.type === 'place' ? srcName : `${srcName} · ${stageName}`, 16, { color: srcColor, weight: 800, align: 'left' }).setOrigin(0, 0.5));
    const p = q.prompt;
    if (p.speak) {
      layer.add(new Button(scene, side ? L.cx + L.w / 2 - 40 : cx + w / 2 - 60, top + 44, { kind: 'round', emoji: '🔊', w: side ? 54 : 64, size: side ? 26 : 30, onClick: () => say(p.speak!) }));
      scene.time.delayedCall(250, () => say(p.speak!));
    }

    // the prompt, top-down; step the sizes down until it fits (the left column in the battle, else the upper part)
    const promptBottom = side ? bottom : top + h * 0.5;
    const pw = side ? L.w - 40 : w - 160;
    const wordBig = q.kind === 'word' && q.stage <= 2;
    const LEVELS = [
      { title: side ? 22 : 24, en: wordBig ? 44 : 30, zh: side ? 20 : 24, ex: side ? 16 : 18, pic: 1 },
      { title: 20, en: wordBig ? 38 : 26, zh: 18, ex: 15, pic: 0.85 },
      { title: 19, en: wordBig ? 32 : 22, zh: 17, ex: 14, pic: 0.7 },
      { title: 18, en: wordBig ? 28 : 20, zh: 16, ex: 13, pic: 0.6 },
    ];
    let promptObjs: Phaser.GameObjects.GameObject[] = [], y = 0, glossFx: Phaser.GameObjects.GameObject[][] = [];
    /** the sentence as word cards with their meanings; returns the bottom */
    const glossRow = (gl: { en: string; zh: string }[], size: number, y0: number, out: Phaser.GameObjects.GameObject[]) => {
      const zhSize = Math.max(12, Math.round(size * 0.55)), pad = 14;
      const widths = gl.map(g => Math.max(measure(scene, g.en, size), measure(scene, g.zh.split('；')[0], zhSize, false)) + pad * 2);
      const { pos, rows } = flow(widths, pw, 8), rowH = size + zhSize + 26;
      gl.forEach((g, i) => {
        const x = L.cx + pos[i].x, yy = y0 + pos[i].row * (rowH + 8) + rowH / 2;
        const card = roundRect(scene, widths[i], rowH, 12, C.surface, C.line, 2).setPosition(x, yy);
        const en = text(scene, x, yy - zhSize / 2 - 2, g.en, size, { display: true });
        const zh = text(scene, x, yy + size / 2 + 2, g.zh.split('；')[0] || ' ', zhSize, { color: C.muted, weight: 800 });
        out.push(card, en, zh);
        // the cards pop in one after another, so the sentence reads as built from its words
        glossFx.push([card, en, zh]);
      });
      return y0 + rows * (rowH + 8);
    };
    /** an English line with one word in colour and underlined; returns the bottom */
    const focusLine = (en: string, focus: string, size: number, y0: number, out: Phaser.GameObjects.GameObject[]) => {
      const toks = en.split(/\s+/), key = focus.toLowerCase();
      const widths = toks.map(t => measure(scene, t, size));
      const { pos, rows } = flow(widths, pw, size * 0.32), rowH = size * 1.35;
      toks.forEach((t, i) => {
        const hot = t.toLowerCase().replace(/[^a-z']/g, '').replace(/'s$/, '') === key;
        const x = L.cx + pos[i].x, yy = y0 + pos[i].row * rowH + rowH / 2;
        out.push(text(scene, x, yy, t, size, { display: true, color: hot ? C.coral : C.ink }));
        if (hot) out.push(scene.add.rectangle(x, yy + size * 0.58, widths[i], 4, C.coral));
      });
      return y0 + rows * rowH;
    };
    for (let li = 0; li < LEVELS.length; li++) {
      const lv = LEVELS[li];
      promptObjs.forEach(o => o.destroy()); promptObjs = []; glossFx = [];
      y = side ? top + 62 : top + 60;
      const put = (o: Phaser.GameObjects.Text, gap: number) => { o.setOrigin(0.5, 0).setY(y); promptObjs.push(o); y += o.height + gap; };
      put(text(scene, L.cx - (side && p.speak ? 24 : 0), 0, q.title, lv.title, { display: true, wrap: side ? pw - (p.speak ? 60 : 0) : w - 200 }), 8);
      // a grammar tip (💡) reads as a hint, not small print
      if (p.explain) put(text(scene, L.cx, 0, p.explain, p.explain.startsWith('💡') ? lv.ex + 2 : lv.ex, p.explain.startsWith('💡') ? { color: C.blue, weight: 800, wrap: pw } : { color: C.muted, wrap: pw }), 8);
      if (p.emoji || (p.listen && !p.emoji)) {
        const sz = Math.round((side && !p.en ? 84 : q.mode === 'choice' ? 64 : 48) * lv.pic);
        promptObjs.push(art(scene, L.cx, y + sz / 2, p.emoji ?? '👂', sz)); y += sz + 8;
      }
      if (p.gloss?.length) y = glossRow(p.gloss, lv.en * 0.72, y, promptObjs) + 8;
      if (p.en && p.focus) y = focusLine(p.en, p.focus, lv.en, y, promptObjs) + 6;
      else if (p.en) put(text(scene, L.cx, 0, p.en, lv.en, { display: true, wrap: pw }), 6);
      if (p.zh) put(text(scene, L.cx, 0, p.zh, lv.zh, { color: C.muted, wrap: pw }), 4);
      if (y <= promptBottom) break;
    }
    promptObjs.forEach(o => layer.add(o));
    glossFx.forEach((objs, i) => objs.forEach(o => { (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0); scene.tweens.add({ targets: o, alpha: 1, duration: 200, delay: 120 + i * 90 }); }));
    const answerTop = side ? top + 26 : Math.min(y + 10, promptBottom);
    // 不认识: next to the 🔊 in the header row (not on a brand-new word: its meaning is already on screen)
    const idkX = side ? L.cx + L.w / 2 - (p.speak ? 130 : 70) : cx + w / 2 - (p.speak ? 180 : 90);
    // 📖 讲解: the grammar point's lesson card, any time during the question
    if (q.lesson) layer.add(new Button(scene, q.source !== 'new' ? idkX - 130 : idkX, top + 40, { label: '讲解', emoji: '📖', kind: 'ghost', w: 120, h: 42, size: 16, onClick: () => { if (!done) lessonCard(scene, q.lesson!); } }));
    if (q.source !== 'new') {
    layer.add(new Button(scene, idkX, top + 40, { label: '不认识', emoji: '🤔', kind: 'ghost', w: 120, h: 42, size: 16, onClick: () => {
      if (done || judging) return;
      unknown = true;
      void judged_('', () => { showAnswer(); finish(false); });
    } }));
    }

    let done = false;
    let unknown = false;
    /** a pick is on its way to the judge: no second pick meanwhile */
    let judging = false;
    /** with a judge, ask it first (the verdict fills in q.answer / reveal / say), then go on; without one, go on */
    const judged_ = async (picked: string, then: () => void) => {
      if (!opts.judge) { then(); return; }
      judging = true;
      try {
        const v = await opts.judge(picked);
        q.answer = v.answer; q.reveal = v.reveal; q.say = v.say;
      } catch {
        done = true; layer.destroy(); resolve({ correct: false, ms: Date.now() - t0, failed: true });
        return;
      } finally { judging = false; }
      if (layer.active) then();
    };
    let showAnswer = () => {};
    /** extra time a right answer's show needs before the question closes (the spelling wave) */
    let winMs = 0;
    const finish = (correct: boolean, at?: { x: number; y: number }, picked?: string) => {
      if (done) return; done = true;
      const ms = Date.now() - t0;
      if (correct && q.detail) {
        // 详解 (grammar / tense): a right answer also gets the reason, and the full explanation one tap away
        sfx.good(); if (at) burst(scene, at.x, at.y, 12);
        if (q.say) say(q.say);
        const textW = w - 100 - 300 - 30;
        const msg = text(scene, 0, 0, `✔ 答对了！${q.reveal}`, 22, { weight: 800, wrap: textW, color: C.ink, align: 'left' }).setOrigin(0, 0);
        if (msg.height > 64) msg.setFontSize(18);
        const whyT = q.why ? text(scene, 0, 0, `💡 为什么：${q.why}`, 19, { weight: 800, wrap: textW, color: C.blue, align: 'left' }).setOrigin(0, 0) : undefined;
        if (whyT && whyT.height > 56) whyT.setFontSize(16);
        const boxH = Math.max(80, msg.height + (whyT ? whyT.height + 8 : 0) + 26);
        const box = scene.add.container(cx, top + h - 12 - boxH / 2).setDepth(501);
        msg.setPosition(-w / 2 + 50, -boxH / 2 + 13);
        whyT?.setPosition(-w / 2 + 50, -boxH / 2 + 13 + msg.height + 8);
        box.add([roundRect(scene, w - 50, boxH, 20, C.leafSoft, C.leaf, 3), msg, ...(whyT ? [whyT] : [])]);
        box.add(new Button(scene, w / 2 - 125, 0, { label: '继续', kind: 'go', w: 160, h: 56, size: 24, onClick: () => { box.destroy(); layer.destroy(); resolve({ correct, ms }); } }));
        box.add(new Button(scene, w / 2 - 270, 0, { label: '详解', emoji: '📖', kind: 'alt', w: 130, h: 56, size: 20, onClick: () => lessonCard(scene, q.detail!) }));
        layer.add(box);
      } else if (correct) {
        sfx.good(); if (at) burst(scene, at.x, at.y, 12);
        if (q.say) say(q.say);
        scene.time.delayedCall(700 + winMs, () => { layer.destroy(); resolve({ correct, ms }); });
      } else {
        if (unknown) sfx.tap(); else sfx.bad();
        // the right answer, and (grammar) why: what was wrong with the picked sentence, or the reason for the answer
        const wrongWhy = picked !== undefined ? q.whyOf?.[picked] : undefined;
        const why = wrongWhy ? `❌ 你选的句子：${wrongWhy}` : q.why ? `💡 为什么：${q.why}` : '';
        const btnW = q.lesson || q.detail ? 300 : 160, textW = w - 100 - btnW - 30;
        const msg = text(scene, 0, 0, `${unknown ? '没关系，记住它：' : '正确答案：'}${q.reveal}`, 22, { weight: 800, wrap: textW, color: C.ink, align: 'left' }).setOrigin(0, 0);
        if (msg.height > 64) msg.setFontSize(18);
        const whyT = why ? text(scene, 0, 0, why, 19, { weight: 800, wrap: textW, color: C.blue, align: 'left' }).setOrigin(0, 0) : undefined;
        if (whyT && whyT.height > 56) whyT.setFontSize(16);
        const boxH = Math.max(80, msg.height + (whyT ? whyT.height + 8 : 0) + 26);
        const box = scene.add.container(cx, top + h - 12 - boxH / 2).setDepth(501);
        msg.setPosition(-w / 2 + 50, -boxH / 2 + 13);
        whyT?.setPosition(-w / 2 + 50, -boxH / 2 + 13 + msg.height + 8);
        box.add([roundRect(scene, w - 50, boxH, 20, C.coralSoft, C.coral, 3), msg, ...(whyT ? [whyT] : [])]);
        box.add(new Button(scene, w / 2 - 125, 0, { label: '知道了', w: 160, h: 56, size: 24, onClick: () => { box.destroy(); layer.destroy(); resolve({ correct, ms, unknown }); } }));
        const card = q.detail ?? q.lesson;
        if (card) box.add(new Button(scene, w / 2 - 270, 0, { label: q.detail ? '详解' : '讲解', emoji: '📖', kind: 'alt', w: 130, h: 56, size: 20, onClick: () => lessonCard(scene, card) }));
        layer.add(box);
        if (q.say) say(q.say);
      }
    };

    if (q.mode === 'choice') {
      const opts = q.options!;
      const emoji = !!q.optionsAreEmoji;
      const gap = side ? 20 : 26, rgap = side ? 14 : 20;
      const fs = side ? 24 : 28;
      const tws = emoji ? [] : opts.map(o => measure(scene, o, fs));
      const cw = emoji ? (side ? 150 : 170) : Math.min(R.w - 40, Math.max(150, ...tws) + 56);
      const perRow = Math.max(1, Math.min(opts.length, Math.floor((R.w - 40 + gap) / (cw + gap))));
      const rows = Math.ceil(opts.length / perRow);
      const room = bottom - answerTop - 10;
      const ch = emoji ? (side ? 140 : 156) :Math.max(52, Math.min(side ? 80 : 90, room / rows - rgap));
      const y0 = (answerTop + bottom) / 2 + 4 - ((rows - 1) * (ch + rgap)) / 2;
      const cards: Card[] = [];
      opts.forEach((o, i) => {
        const r = Math.floor(i / perRow), c = i % perRow, n = Math.min(perRow, opts.length - r * perRow);
        const x = R.cx + (c - (n - 1) / 2) * (cw + gap);
        const size = emoji ? (side ? 72 : 80) : Math.max(15, Math.min(fs, Math.floor(fs * (cw - 36) / tws[i])));
        const card = new Card(scene, x, y0 + r * (ch + rgap), cw, ch, emoji ? { emoji: o, size, caption: q.optionsZh?.[i] } : { label: o, size }, k => {
          if (done || judging) return;
          void judged_(o, () => {
          const ok = o === q.answer;
          k.setState(ok ? 'ok' : 'bad');
          if (ok) choiceRight(scene, k);
          else { k.shake(); choiceWrong(scene, k); const right = cards[opts.indexOf(q.answer)]; if (right) { right.setState('ok'); choiceReveal(scene, right); } }
          finish(ok, { x: k.x, y: k.y }, o);
          });
        });
        cards.push(card); layer.add(card);
      });
      showAnswer = () => { const right = cards[opts.indexOf(q.answer)]; if (right) { right.setState('ok'); choiceReveal(scene, right); } };
      return;
    }

    const tiles = q.tiles!, need = q.need ?? tiles.length;
    const placed: { i: number; card: Card }[] = [];
    const home: { x: number; y: number }[] = [];
    const hint = text(scene, R.cx, side ? top + 40 : answerTop + 4, '', 15, { color: C.muted });
    layer.add(hint);
    let reflow = () => {};
    let check = { x: R.cx, y: top + h / 2 };
    // spelling hooks (letter tiles only): a letter lands, and the word is judged
    let landed = (_k: number, _card: Card) => {};
    let judged = (_ok: boolean) => {};
    let tapped = (_card: Card, _back: boolean) => {};
    const tap = (i: number, card: Card, back: () => void) => {
      if (done || judging) return;
      const at = placed.findIndex(pp => pp.i === i);
      if (at >= 0) { tapped(card, true); placed.splice(at, 1); back(); reflow(); sfx.tap(); return; }
      if (placed.length >= need) return;
      tapped(card, false); placed.push({ i, card }); sfx.tap(); reflow(); landed(placed.length - 1, card);
      if (placed.length === need) {
        const picked = placed.map(pp => tiles[pp.i]);
        void judged_(picked.join(q.joiner ?? ' '), () => {
          const ok = checkArrange(q, picked);
          scene.time.delayedCall(220, () => { placed.forEach(pp => pp.card.setState(ok ? 'ok' : 'bad')); judged(ok); finish(ok, check); });
        });
      }
    };
    const areaTop = (side ? top + 58 : answerTop + 22), areaH = bottom - areaTop;

    if (q.joiner === '') {
      // letters: one slot per letter above a single tray row
      hint.setText('点字母放进格子；点格子里的字母拿回来');
      // slots and tray as one block, centred in the answer column
      const th = 76, mid = (areaTop + bottom) / 2 + 6, slotY = mid - (th + 22) / 2, trayY = mid + (th + 22) / 2;
      const slotW = Math.min((R.w - 60) / need, 84);
      const slotX = (k: number) => R.cx + (k - (need - 1) / 2) * slotW;
      const slots = scene.add.graphics(); layer.add(slots);
      for (let k = 0; k < need; k++) {
        if (PIXEL) inset(slots, Math.round((slotX(k) - slotW / 2 + 4) / PU) * PU, Math.round((slotY - th / 2) / PU) * PU, Math.round((slotW - 8) / PU) * PU, th); // a sunken pixel slot
        else slots.lineStyle(3, C.line, 1).strokeRoundedRect(slotX(k) - slotW / 2 + 4, slotY - th / 2, slotW - 8, th, 14);
      }
      const total = tiles.length * 72 + (tiles.length - 1) * 14, scale = Math.min(1, (R.w - 50) / total);
      check = { x: R.cx, y: slotY };
      // the next empty slot glows; each letter lands with a pop, light and a climbing note; the whole word cheers or shakes
      const pulse = slotPulse(scene, layer, slotW - 8, th);
      const slotScale = (c: Card) => Math.min(1, (slotW - 10) / c.cw);
      reflow = () => {
        placed.forEach((pp, k) => scene.tweens.add({ targets: pp.card, x: slotX(k), y: slotY, scale: slotScale(pp.card), duration: 160 }));
        if (placed.length < need && !done) pulse.move(slotX(placed.length), slotY); else pulse.hide();
      };
      reflow();
      tapped = (card, back) => letterTap(scene, card, back);
      landed = (k, card) => letterLand(scene, card, k, slotX(k), slotY, slotScale(card));
      judged = ok => {
        pulse.hide();
        const cards = placed.map(pp => pp.card), wordW = slotW * need;
        if (ok) winMs = spellWin(scene, cards, check, wordW, th); else spellFail(scene, cards, check, wordW);
      };
      let x = R.cx - (total * scale) / 2;
      tiles.forEach((t, i) => {
        const hx = x + (72 * scale) / 2; x += (72 + 14) * scale;
        home[i] = { x: hx, y: trayY };
        const card: Card = new Card(scene, hx, trayY, 72, th, { label: t, size: 40 }, () => tap(i, card, () => scene.tweens.add({ targets: card, x: home[i].x, y: home[i].y, scale, duration: 160 })));
        if (scale < 1) { scene.tweens.killTweensOf(card); card.setScale(scale).setAlpha(1); }
        layer.add(card);
      });
      return;
    }

    // words: readable tiles that wrap; the answer box above holds as many rows as the tray
    hint.setText(`点词块放进框里，排成句子（${need} 块）；点框里的词块拿回来`);
    let k = 1, th = 0, fs = 0, gap = 0, widths: number[] = [], tray = flow([], 1, 1), boxRows = 1;
    for (; k >= 0.55; k -= 0.05) {
      th = Math.round((side ? 52 : 62) * k); fs = Math.round((side ? 24 : 26) * k); gap = Math.round(10 * k);
      widths = tiles.map(t => Math.max(Math.round(54 * k), measure(scene, t, fs) + Math.round(28 * k)));
      tray = flow(widths, R.w - 40, gap);
      const need_ = [...widths].sort((a, b) => b - a).slice(0, need); // the answer can never take more rows than this
      boxRows = Math.max(1, flow(need_, R.w - 70, gap).rows);
      if ((tray.rows + boxRows) * (th + gap) + 34 <= areaH) break;
    }
    const trayTop = bottom - tray.rows * (th + gap) + gap;
    const boxTop = areaTop, boxBot = trayTop - 16, boxH = boxBot - boxTop;
    const box = scene.add.graphics(); layer.add(box);
    box.fillStyle(C.surface, 0.35).fillRoundedRect(R.cx - (R.w - 40) / 2, boxTop, R.w - 40, boxH, 14);
    for (let xx = R.cx - (R.w - 40) / 2 + 12; xx < R.cx + (R.w - 40) / 2 - 12; xx += 18) { box.fillStyle(C.line, 1).fillRect(xx, boxTop, 9, 3).fillRect(xx, boxBot - 3, 9, 3); }
    const rowY0 = boxTop + boxH / 2 - ((boxRows - 1) * (th + gap)) / 2;
    check = { x: R.cx, y: boxTop + boxH / 2 };
    landed = (_k, card) => wordLand(scene, card, () => placed.some(pp => pp.card === card));
    judged = ok => { const cards = placed.map(pp => pp.card); if (ok) winMs = spellWin(scene, cards, check, R.w - 70, boxH); else spellFail(scene, cards, check, R.w - 70); };
    reflow = () => {
      const f = flow(placed.map(pp => widths[pp.i]), R.w - 70, gap);
      placed.forEach((pp, j) => scene.tweens.add({ targets: pp.card, x: R.cx + f.pos[j].x, y: rowY0 + Math.min(f.pos[j].row, boxRows - 1) * (th + gap), duration: 160 }));
    };
    tiles.forEach((t, i) => {
      home[i] = { x: R.cx + tray.pos[i].x, y: trayTop + th / 2 + tray.pos[i].row * (th + gap) };
      const card: Card = new Card(scene, home[i].x, home[i].y, widths[i], th, { label: t, size: fs }, () => tap(i, card, () => scene.tweens.add({ targets: card, x: home[i].x, y: home[i].y, duration: 160 })));
      layer.add(card);
    });
  });
}

/** the 📖 讲解 card of a grammar point: the lines step their size down until they fit the card. The 口诀 line is
    highlighted, ✔ / ✘ lines are green. Closes on its button or a tap outside. */
function lessonCard(scene: Phaser.Scene, lesson: { title: string; lines: string[] }) {
  sfx.tap();
  const shade = scene.add.rectangle(W / 2, H / 2, W, H, C.ink, 0.45).setInteractive().setDepth(1600);
  const cw = Math.min(980, W - 120), maxH = Math.min(640, H - 60), inner = cw - 110, head = 92, foot = 100;
  // lay the lines out from y = 0, stepping the size down until they fit; then size the card to them
  let objs: Phaser.GameObjects.Text[] = [], used = 0;
  for (let size = 22; size >= 14; size -= 1) {
    objs.forEach(o => o.destroy()); objs = []; used = 0;
    for (const line of lesson.lines) {
      const key = line.startsWith('口诀'), ok = line.startsWith('✔'), bad = line.startsWith('✘'), head = line.startsWith('【'), why = line.startsWith('为什么'), plain = key || ok || bad || head || why || line.startsWith('　');
      const t = text(scene, -inner / 2, used, (plain ? '' : '• ') + line, key || head ? size + 1 : size,
        { wrap: inner, align: 'left', weight: key || head || why ? 900 : 700, color: key ? C.coral : ok ? C.leaf : bad ? C.coral : why || head ? C.blue : C.ink }).setOrigin(0, 0);
      objs.push(t); used += t.height + Math.round(size * 0.55);
    }
    if (used <= maxH - head - foot) break;
  }
  const ch = Math.max(380, Math.min(maxH, used + head + foot));
  const box = scene.add.container(W / 2, H / 2).setDepth(1601);
  box.add(cardShape(scene, cw, ch, 30, C.surface, C.line, { shadow: 14, wood: true }));
  box.add(text(scene, 0, -ch / 2 + 46, `📖 ${lesson.title}`, 30, { display: true, wrap: inner }));
  objs.forEach(o => o.setY(o.y - ch / 2 + head));
  box.add(objs);
  const close = () => { shade.destroy(); box.destroy(); };
  box.add(new Button(scene, 0, ch / 2 - 52, { label: '知道了', kind: 'go', w: 200, h: 60, size: 24, onClick: close }));
  shade.on('pointerdown', close);
  box.setScale(0.85); scene.tweens.add({ targets: box, scale: 1, duration: 180, ease: 'Back.out' });
}
