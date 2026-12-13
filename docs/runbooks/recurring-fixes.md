# 反复修改问题处理流程（Runbook）

> 整理日期：2026-12-13。来源：2026-11-25 ~ 2026-12-13 的 git 历史。
> 用法：再遇到下面同类问题时，先找到对应章节，按「流程」一步步做，按「回归清单」逐项验证。
> 改完后如果流程本身变了（新增脚本、目标值变了），回来更新本文件。

## 0. 总览：最近反复改的问题

| # | 问题 | 改了几次 | 相关提交 |
|---|---|---|---|
| A | **数值平衡**（剧情难度、体系/职业平衡、加点收益） | 6+ 次，且有来回改 | `faef7761` 职业平衡 → `7c8a4925` 魔力点 +2→+1 → `0ffcfacb` 体系技能 ×1.38 → `08ea939a` 剧情 16–30 级模拟调难度 + 魔力点又回 +2 → `d9a5e18a` 目标降低重调 |
| B | **战斗站位 / 朝向 / 标签重叠** | 4 次 | `5524656c` 斜排站位 → `1927a38e` 6–10 只怪两排、标签不重叠 → `3f2f09b2` 105 个怪物朝向错 |
| C | **答题判定与题型混出** | 3+ 次 | `820a0d40` 连词成句大小写 → `42777ad0` 三类混出、积分、语法错位 → `66763e26` 错题重做 |
| D | **UI 点击区域 / 列表** | 2+ 次 | `4a29213a` 首领挑战行只能点左上角 1/4 → `a680a019` 重叠修复 |

通用规则（每类都适用）：

1. **数值一律在表里**（`assets/content-src/*.xlsx` 或 config 表），不在代码里写死；改表用**幂等补丁脚本** `tools/content/patch-*.mjs`，不要手改 xlsx。
2. 改完必须：`npm run content` → `npm test` → 更新 `design/GDD.md`（美术改动还要 `design/ASSETS.md`）→ 起游戏 `game-5181` 让用户验收（见 §5）。
3. **xlsx 是二进制**：不要做任何换行符转换；Python 文本模式会翻转 LF/CRLF，改文本文件后看 `git diff` 是不是整文件变了。
4. 提交信息带 GDD 章节号（`Design: design/GDD.md §5.9`），写清「用户原话 / 目标值 / 改前改后数据」，方便下次回看为什么这么改。

---

## A. 数值平衡（最常反复的问题）

### A.1 反复的原因（先读这个，避免再踩）

- **目标值是用户拍板的，会变**：剧情难度 12-12 定「答对 80% 时 小怪 85% / 首领 50%」，12-13 改成「答对 70% 时 小怪 95% / 首领 80%」。**每次先跟用户确认目标值和前提**（答对率、满装/白装、是否满加点）。
- **多个补丁脚本改同一个格子**：`heroPointStats.mp`（魔力点收益）先后被 `patch-hero-points-split.mjs`、`patch-class-balance.mjs`、`patch-school-balance.mjs` 写过。重跑旧脚本会把新值改回去 → 这就是魔力点 +2 → +1 → +2 来回的原因之一。**改一个值时，grep 所有写这个 key 的补丁脚本，一起改成新值。**
- **调一处会连带别处**：首领抗控对**所有**首领生效（前 5 本书、地宫、首领挑战、组队首领）；魔力点收益同时影响法系宠物和 PK 法师；剧情首领加强后首领挑战（困难/噩梦/地狱）跟着变难；地宫借剧情首领要先除 `storyMul`。
- **测试注释里的目标值会过期**：例如 `tests/unit/story-balance.test.ts` 顶部注释，改目标时一并改。

### A.2 涉及文件

| 类别 | 文件 | 说明 |
|---|---|---|
| 设计 | `design/GDD.md` §5.9（剧情难度与体系平衡）、§5.5（技能）、§5（职业平衡）、§6.1（属性点） | 目标值、改前改后数据、用户原话 |
| 数据源 | `assets/content-src/common.xlsx`（skills / config / equipment 表）、`assets/content-src/regions/<id>/region.xlsx`（monsters 表 `stats{}` `res{}` `storyMul{}`） | 只用补丁脚本改 |
| 补丁脚本 | `tools/content/patch-story-balance.mjs`（剧情怪系数，读 `story-balance.json`） | 从 `base` 原值乘系数，可重复跑 |
| | `tools/content/story-balance.json` | `factors`（每本书 mob / boss / bossAtk）、`bossNoRes`、`base`（原始 stats，**不要删**） |
| | `tools/content/patch-school-balance.mjs` | 魔力点 `MP_POINT`、`MAGE_TIER2`、`BOSS_CONTROL`、`WIND_CRIT` |
| | `tools/content/patch-class-balance.mjs`、`patch-hero-points-split.mjs`、`patch-skill-power-up.mjs`、`patch-points4.mjs` | 旧的平衡脚本，**里面也写 heroPointStats / 技能威力，要保持一致** |
| 模拟器 | `tools/balance/story-sim.ts` | 用真实战斗规则模拟；`SIM` 是固定假设（技能 5 级、药 ×3 等） |
| 代码 | `src/core/battle/battle.ts`（`bossControl()`、护盾、连击）、`src/core/progress/points.ts`（加点）、`src/core/progress/dungeon.ts`（`unStory`、`scaleMonster`）、`src/core/data/types.ts` | 只有规则变化才动代码 |
| 测试 | `tests/unit/story-balance.test.ts`、`school-balance.test.ts`、`class-balance.test.ts`、`skill-classes.test.ts`、`spell-stats.test.ts`、`wizard-oz.test.ts` | |
| 调参/报告（默认不跑） | `tests/unit/story-balance.tune.test.ts`（`SIM_TUNE=1`）、`story-balance.report.test.ts`（`SIM_REPORT=1`） | 很慢（tune 最长 2 小时） |
| 报告产物 | `production/qa/story-balance.md` | 每书每体系通过率 |

### A.3 修改流程

**A.3.1 剧情怪「太难 / 太简单」**

1. 和用户确认：哪几本书 / 等级段、答对率前提（现为 70%）、目标通过率（现为 小怪 95% / 首领 80%）、首领要不要抗性。
2. 先出现状报告：
   ```powershell
   $env:SIM_REPORT=1; npx vitest run tests/unit/story-balance.report.test.ts
   ```
   （可选 `$env:SIM_ACC="0.7,1"`、`$env:SIM_MIN=16`、`$env:SIM_N=200`；看 `production/qa/story-balance.md`）
3. 找新系数（慢，后台跑）：
   ```powershell
   $env:SIM_TUNE=1; $env:SIM_ACC=0.7; $env:SIM_MOB=0.95; $env:SIM_BOSS=0.8; $env:SIM_OUT="story-tune.json"; npx vitest run tests/unit/story-balance.tune.test.ts
   ```
   - 只搜 `recLevel ≥ SIM_MIN`（默认 16）的书；首领攻击取 `max(首领k, 小怪k)`。
4. 把结果抄进 `tools/content/story-balance.json` 的 `factors`（**保留 `base`**），然后：
   ```powershell
   node tools/content/patch-story-balance.mjs
   npm run content
   ```
5. 若改了目标值：同步改 `story-balance.tune.test.ts` / `report.test.ts` 的默认值、`story-balance.test.ts` 的通过率断言区间和**顶部注释**。
6. 再跑第 2 步出最终报告，把表格更新到 GDD §5.9。
7. 跑 §A.4 回归清单。

**A.3.2 体系 / 职业 / 加点不平衡**

1. 先用报告看 9 个体系（剑 刀 锤 弓 火 水 风 土 雷）各自的 小怪 / 首领 通过率，定位是「输出」「生存」「控制」还是「元素克制」问题（元素克制造成的单场低通过率之前决定**不压**）。
2. 改值写在一个新的或已有的幂等补丁脚本里（写入固定值，不要「乘一下」，这样跑两次结果一样）。
3. **grep 所有写同一个 key 的旧补丁脚本**，一起改成新值，并在注释里写日期和原因：
   ```powershell
   Select-String -Path tools/content/patch-*.mjs -Pattern "heroPointStats|power|mpCost|bossControl"
   ```
4. `npm run content` → 重出报告 → 对比改前改后 → 写进 GDD（§5.9 / §6.1 / §5.5）。
5. 检查连带影响（A.1 第三条）：宠物加点、PK 复制技能（`class-balance.test.ts` 有 PK 复制断言）、地宫、首领挑战。

### A.4 回归清单

- [ ] `npm run content` 无报错；`npm test` 全绿（含 `story-balance` / `school-balance` / `class-balance` / `skill-classes`）
- [ ] `story-balance.test.ts`：16 级以前的书 `factors` 为空（没被误改）
- [ ] 地宫借首领强度没变（`floorMonster('jackal_chief', …)` 断言）
- [ ] 首领 `bossAtk ≥ mob`；`bossNoRes` 的书首领 `res` 为空、小怪抗性保留
- [ ] 报告 `production/qa/story-balance.md` 已重新生成，平均值落在目标附近（±3%）
- [ ] 旧补丁脚本重跑不会改回旧值（抽一个：跑 `node tools/content/patch-class-balance.mjs` 后 `git diff assets/content-src/common.xlsx` 应无变化或只是重写）
- [ ] 游戏里手测：16 级存档打一场阿里巴巴小怪和首领；看伤害数字、首领眩晕/灼烧是否减半
- [ ] GDD 表格、用户原话、日期已更新

---

## B. 战斗站位 / 朝向 / 标签重叠

### B.1 涉及文件

| 文件 | 说明 |
|---|---|
| `src/ui/formation.ts` | 站位：斜排、宠物在主人前、4+ 只怪两列、6–10 只两排 5 个、首领在中间 |
| `src/scenes/Battle.ts` | 名字、血条、意图气泡的位置；场景复用时重置显示血量 |
| `src/ui/actor.ts`（`actorBody`）、`src/ui/pixel.ts`（`facesLeft`、`adoptDmonArt`） | 敌方在右侧镜像，除非图本身朝左 |
| `src/ui/chars-anim.ts`（`left`）、`src/ui/chars-hd.ts`、`src/ui/dmon-hd.ts` | 朝向标记；**有动画帧的角色以帧的 `left` 为准** |
| `tools/art-gen/export.py`（`FACES_LEFT`）、`export_dmon.py`（`FLIP`）、`comfyui_gen.py`、`tools/art-gen/pixellab-anim.json` | 导出时的朝向；重导出会保留已登记的朝向 |
| `tools/art-gen/tela-workflow.md` | 审图清单：检查攻击帧朝哪边出招 |
| 测试 | `tests/unit/battle-facing.test.ts`、`tests/unit/battle-formation.test.ts`（矩形不重叠、在回合条下方） |

### B.2 修改流程

1. **新增 / 重导出怪物或宠物动画后**：按 `tela-workflow.md` 审图，确认**攻击帧**的出招方向（tela 生成的帧常常和静止图方向相反），帧朝左出招 → `chars-anim.ts` 记 `left: true`。
2. 地宫怪物静止图头部方向猜错 → `export_dmon.py` 的 `FLIP`；进化宠物形态朝左 → `export.py` 的 `FACES_LEFT`。
3. 修好后把该 id 加进 `battle-facing.test.ts` 对应列表。
4. 站位或标签问题：改 `formation.ts`，在 `battle-formation.test.ts` 加对应怪物数量（1–10、带首领、组队 2–3 人带宠物）的矩形不重叠用例。
5. 截前后对比图，存 `production/qa/evidence/battle-facing/` 或 `battle-formation/`。
6. 更新 GDD（战斗站位/朝向）和 ASSETS.md。

### B.3 回归清单

- [ ] `battle-facing.test.ts`、`battle-formation.test.ts` 通过
- [ ] 游戏里看：单人 1/3/5 只怪；组队 2–3 人带宠物；地宫 6–10 只怪 + 首领层；所有敌人面朝勇者
- [ ] 怪物出招动画方向和静止图一致（不是背对勇者出招）
- [ ] 名字、血条、气泡互不重叠，不压回合条
- [ ] 连续两场战斗（场景复用）第二场血量从满开始

---

## C. 答题判定与题型

### C.1 涉及文件

| 文件 | 说明 |
|---|---|
| `src/core/learn/questions.ts` | 出题与判题（`checkArrange` / `sameTile` 大小写不敏感、语法错位 `fixedOf` / `wrongSpot`） |
| `src/core/learn/engine.ts` | 出题顺序（`nextQuestion` / `kindOrder`，`mixRun` 三类混出）、积分倍率 |
| `src/ui/question.ts`、`src/scenes/Trial.ts` | 题目界面、详解卡、试炼回显 |
| `common.xlsx` config：`mixRun`、`points`、`pointsDifficulty`、`dailyNewCap` 等 | 用 `patch-1212-mix-points.mjs`、`patch-1213-points-up.mjs` 这类脚本改 |
| `assets/content-src/knowledge*.xlsx`、语法题库 | 题目内容本身 |
| 测试 | `tests/unit/p1.test.ts`（判题）、`mix-points-1212.test.ts`（混出、积分）、`grammar-bank.test.ts` |

### C.2 修改流程

1. **先写一个能复现的失败用例**（如 The/the 互换被判错），确认在旧代码上失败。
2. 修判题时，**界面回显和判题用同一个比较函数**（`Trial.ts` 和 `questions.ts` 都用 `sameTile`），避免判对但显示错。
3. 积分 / 混出参数只改 config，脚本写固定值（可重复跑）。
4. 更新 GDD §4（§4.2 / §4.4 / §4.6）。

### C.3 回归清单

- [ ] 判题测试通过；首字母大写、标点、同词多次出现的句子都能任意顺序判对
- [ ] 连续答题：同一类不超过 `mixRun` 道就换类
- [ ] 答错语法题能指出错在哪个词和正确写法；详解卡每个 ✘ 下有说明
- [ ] 积分：答对至少给 `min`；复习「额外」轮不是 0
- [ ] 图片选项和图片提示显示中文

---

## D. UI 点击区域 / 列表

### D.1 要点

- **Phaser Container 的点击区域是从中心算的**：`setInteractive(new Rectangle(0,0,w,h))` 只盖到卡片左上 1/4，还会伸进上一行。应写 `new Rectangle(w/2, h/2, w, h)`（或按容器原点换算）。
- 可能变长的列表一律放固定区域滚动（`scrollList`），不要撑大面板；选中一项后**保持滚动位置**。
- 相关：`src/scenes/BossChallenge.ts`、`src/ui/kit.ts`、`src/ui/info.ts`、`src/ui/equipcard.ts`。

### D.2 回归清单

- [ ] 整行任何位置都能点中，且不会点到相邻行
- [ ] 列表滚到底部再选，不跳回顶部
- [ ] 点已选中的行无副作用；悬停变暗
- [ ] 手机尺寸（`resize_window` mobile）下文字、按钮不重叠

---

## 5. 每次改完的统一交付步骤

```powershell
npm run content
```
```powershell
npm test
```

1. 改到界面或战斗表现的，截图存 `production/qa/evidence/<主题>/`。
2. 更新 `design/GDD.md`（以及美术改动的 `design/ASSETS.md`）。
3. 用 Browser pane `preview_start` 名称 `game-5181`（http://[::1]:5181/）启动游戏并保持运行，告诉用户看哪里；**不要碰用户自己的 http://localhost:5174 存档**。
4. 用户验收后再提交（提交信息：Conventional Commits + `Design: design/GDD.md §x.x` + 改前改后数据）。
