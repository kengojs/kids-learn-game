/* Asset credits. CC BY assets (game-icons.net) require this attribution to stay in the shipped app. */
import Phaser from 'phaser';
import { C, W, text, panel } from '../ui/kit';
import { enter, backButton, go } from './common';

const LINES = [
  '角色与动物插画：AI 生成（ChatGPT），已标注 AIGC',
  '图标：Microsoft Fluent Emoji（MIT 许可）',
  '技能图标：Lorc、Delapouite、Rihlsul，来自 game-icons.net（CC BY 3.0）',
  '英语配音：Kokoro TTS（Apache 2.0）',
  '游戏引擎：Phaser（MIT） · 记忆算法：ts-fsrs（MIT） · 剧情：Ink / inkjs（MIT）',
  '动画：Rive 运行库（MIT） · Lottie（lottie-web，MIT）',
  '字体：Baloo 2、Nunito（SIL Open Font License）',
];

export class CreditsScene extends Phaser.Scene {
  constructor() { super('Credits'); }
  create() {
    enter(this);
    backButton(this, '← 地图', () => go(this, 'Map'));
    panel(this, W / 2, 400, 1000, 560);
    text(this, W / 2, 170, '素材与许可', 44, { display: true });
    LINES.forEach((l, i) => text(this, W / 2, 250 + i * 58, l, 22, { color: i % 2 ? C.ink : C.ink }));
  }
}
