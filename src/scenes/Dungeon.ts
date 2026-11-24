/* 地宫挑战 (GDD §5.8): pick a floor (1 .. one past the highest cleared), see its monsters, and start a run:
     ⚔️ 闯关 — winsPerFloor wins in a row clear the floor and open the next;
     ♾️ 无尽 — the floor's monsters again and again until the child retreats.
   The fights themselves are the normal Battle scene (data.run carries the run); BattleEnd offers 下一战 / 撤退. */
import Phaser from 'phaser';
import { C, W, H, Button, text, cardShape } from '../ui/kit';
import { actorBody } from '../ui/actor';
import { dungeonBackground, dungeonArtReady, dungeonTheme } from '../ui/dungeonbg';
import { PIXEL } from '../ui/pixel';
import { enter, go, topBar, toast } from './common';
import { cfg, findMonster } from '../core/data/content';
import { S } from '../core/progress/save';
import { dungeonOf, dungeonUnlocked, topFloor, floorLevel, floorRoster, enemiesOn, type DungeonMode } from '../core/progress/dungeon';

export class DungeonScene extends Phaser.Scene {
  constructor() { super('Dungeon'); }
  create(d: { floor?: number } = {}) {
    const s = S(), dc = cfg().dungeon, rec = dungeonOf(s);
    // behind it all: the picked floor's own dungeon (dungeonbg.ts), else the village
    const shown = Math.max(1, Math.min(topFloor(s), d.floor ?? topFloor(s))), cave = PIXEL && dungeonArtReady(this);
    enter(this, cave ? { backdrop: false } : {});
    if (cave) dungeonBackground(this, shown, { wallH: 330 });
    topBar(this, { label: '← 村子', to: 'Hub', keepBackdrop: cave });
    // one paper panel (a little see-through over the dungeon), so the small grey lines read on any background
    this.add.container(W / 2, 470, [cardShape(this, 1180, 648, 30, C.surface, C.line, { strokeW: 3, wood: true })]).setAlpha(cave ? 0.9 : 1);
    text(this, W / 2, 118, cave ? `🏰 语灵地宫 · ${dungeonTheme(shown).name}` : '🏰 语灵地宫', 40, { display: true }).setStroke('#fff8e6', 6);
    if (!dungeonUnlocked(s)) {
      text(this, W / 2, 330, `🔒 冒险等级达到 ${dc.unlockLevel} 级后，地宫的大门才会打开。`, 26, { wrap: 900 });
      text(this, W / 2, 390, `你现在 ${s.adventure.level} 级。`, 22, { color: C.muted });
      return;
    }
    const top = topFloor(s), floor = Math.max(1, Math.min(top, d.floor ?? top));
    text(this, W / 2, 178, `已通关：第 ${rec.cleared} / ${dc.floors} 层　　♾️ 无尽最佳：连胜 ${rec.endlessBest} 场${rec.endlessBest ? `（第 ${rec.endlessFloor} 层）` : ''}`, 19, { color: C.muted, weight: 800 });

    // floor picker: −10 / −1 / the floor / +1 / +10, and a jump to the highest open floor
    const pick = this.add.container(W / 2, 256);
    pick.add(cardShape(this, 760, 104, 26, C.surface, C.line, { strokeW: 3 }));
    pick.add(text(this, 0, -16, `第 ${floor} 层`, 38, { display: true }));
    pick.add(text(this, 0, 24, `怪物 Lv ${floorLevel(floor)} · 每场 ${enemiesOn(floor)} 只${floor === top && floor > rec.cleared ? ' · 新的一层' : ''}`, 16, { color: C.muted }));
    const to = (f: number) => this.scene.restart({ floor: Math.max(1, Math.min(top, f)) });
    ([[-300, '−10', -10], [-200, '−1', -1], [200, '+1', 1], [300, '+10', 10]] as const).forEach(([x, label, step]) => {
      const ok = floor + step >= 1 && floor + step <= top;
      pick.add(new Button(this, x, 0, { label, kind: ok ? 'alt' : 'ghost', w: 84, h: 60, size: 22, onClick: () => (ok ? to(floor + step) : toast(this, step > 0 ? '先打通这一层，才能去更深的地方' : '已经是最上面一层了', 'bad')) }));
    });
    if (floor !== top) new Button(this, W / 2 + 470, 256, { label: `最深 ${top} 层`, kind: 'alt', w: 150, h: 50, size: 17, onClick: () => to(top) });

    // this floor's monsters (always the same kinds on a floor); a boss floor shows its boss
    const roster = floorRoster(floor), lv = floorLevel(floor);
    const show = [...roster.monsters.map(id => ({ id, boss: false })), ...(roster.boss ? [{ id: roster.boss, boss: true }] : [])];
    text(this, W / 2, 336, roster.boss ? `本层怪物 · 👑 首领层：每 ${dc.winsPerFloor} 场的最后一场是首领` : '本层怪物', 18, { weight: 800 });
    show.forEach((x, i) => {
      const m = findMonster(x.id), cx = W / 2 + (i - (show.length - 1) / 2) * 190;
      const c = this.add.container(cx, 432);
      c.add(cardShape(this, 170, 168, 20, x.boss ? C.goldSoft : C.surface, x.boss ? C.sunShade : C.line, { strokeW: 2 }));
      const body = actorBody(this, m.id, m.emoji, x.boss ? 78 : 66); body.y = -14; c.add(body);
      c.add(text(this, 0, 46, `${x.boss ? '👑 ' : ''}${m.name}`, 16, { weight: 800 }));
      c.add(text(this, 0, 68, `Lv ${lv}`, 13, { color: C.muted }));
    });

    // the two modes
    const mode = (x: number, m: DungeonMode, head: string, desc: string, label: string) => {
      const c = this.add.container(x, 640);
      c.add(cardShape(this, 500, 190, 26, m === 'climb' ? C.goldSoft : C.leafSoft, m === 'climb' ? C.sunShade : C.leaf, { strokeW: 3 }));
      c.add(text(this, 0, -62, head, 28, { display: true }));
      c.add(text(this, 0, -14, desc, 16, { wrap: 440, color: C.ink }));
      c.add(new Button(this, 0, 52, { label, w: 240, h: 60, size: 22, pulse: m === 'climb' && floor > rec.cleared, onClick: () => go(this, 'Battle', { run: { mode: m, floor, wins: 0 } }) }));
    };
    mode(W / 2 - 270, 'climb', '⚔️ 闯关模式', `连续赢 ${dc.winsPerFloor} 场就通过这一层，打开下一层。\n中途输了或撤退，要从第 1 场重新来。`, '开始闯关');
    mode(W / 2 + 270, 'endless', '♾️ 无尽模式', '一直挑战这一层的怪物，打多少场都行，\n想停就撤退。每场的奖励都照常拿。', '开始无尽');
    text(this, W / 2, H - 42, '地宫的战斗和野外一样：经验、金币、掉落照拿，体力和魔力会带到下一场，记得带药。', 15, { color: C.muted });
  }
}
