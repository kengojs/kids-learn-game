# Game Brief: 语灵勇者

<!-- Full design: design/GDD.md (the source of truth). This brief is the one-page summary the minimal-tier skills read. -->

## In your words
（原话，GDD §0：「孩子穿越到魔法世界成为勇者。在这里，你学会的英语就是你的魔力。」）

**Pitch:** 孩子穿越成魔法世界的勇者，战斗全靠答英语题出招，学会的英语就是魔力。

**Genre:** 回合制 RPG + 英语学习（像素风）

**Controls:** 触屏 / 鼠标点选；答题选择或输入 *(inferred)*

**Question:** 孩子会不会为了剧情和变强，每天主动打开来答题、复习？ *(inferred)*

**Hooks:** 变强的一切（等级、装备、技能、宠物）只能从学习里来；艾宾浩斯复习满 30 天才算「掌握」。

**Intent:**

## Look and references
- Look: 像素画风，主角 6 个形象，区域故事用 Ink 手写。每一章都是舞台过场（人物上场走位、表情，孩子点 / 拖 / 看准时机 / 跟读），见 GDD §10.2、§10.8。
- View: 2D · Camera: 固定视角 / 场景式 *(inferred)*

## First minute
选形象（6 个高清主角，可试武器）、起一个全服不重名的名字（可随机），进新手村，打第一场教学战：答对一道题才能出招，打出第一击。 *(inferred)*

## Challenge
新手村 Boss 是第一次真正的考验。乱打会输，输了提示「去修炼再来」，不会卡死剧情，之后靠复习和委托变强。 *(inferred)*

## Core loop
- 剧情推进 → 遇到战斗节点 → 答题出招 → 拿经验、金币、掉落
- 学习进度和复习节点 → 学识积分、魔法阶位 → 解锁技能和宠物
- 装备、强化、转生让孩子想接着玩

## Goal & fail state
- 通关各区域故事，变强到能打赢剧情节点战斗；输了不卡死，回去复习或刷委托再来。

## Features
- [x] 学习引擎与复习（Placement、Trial、learning） *(inferred from src)*
- [x] 回合制战斗（Battle、BattleEnd） *(inferred)*
- [x] 主角创建、剧情、NPC（CreateHero、Story、Npc） *(inferred)*
- [x] 探索与村庄（Explore、Hub） *(inferred)*
- [x] 装备与锻造（Hero、Forge） *(inferred)*
- [x] 订阅（7 天试用、到期锁定、mock 支付）
- [x] 第二区域（只加内容，不改代码）— 现有 xinxin_meadow、three_pigs 两个区域（原第三个 misty_forest 已删除）
- [x] 删除迷雾森林区域（misty_forest 内容、脚本引用与老存档兼容）
- [ ] 第三本童话书区域《杰克与魔豆》（按内容包流程：故事、探索、装备、Boss；只加内容不改代码）
- [ ] 主角换外观（换发型、衣服，不影响属性；GDD §3.2 / §14）

## Keep
-

## Avoid
-

## Out of scope
- 口语题（要语音评测服务）· 赛季制 · 联网对战 *(inferred)*

## Build order
1. 学习引擎（P1）→ 战斗（P2）→ 故事（P3）→ 成长与经济（P4）→ 锻造（P5）→ 订阅（P6）→ 第二区域（P7） *(from GDD §13)* → 删除迷雾森林（P8）→ 杰克与魔豆区域（P9）→ 主角换外观（P10）

---
**Who it's for / what they feel:** 小学阶段孩子，要的是冒险的成就感，而不是在做题。 *(inferred)*
