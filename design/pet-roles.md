# 宠物定位体系（GDD §8 的基石文档）

> 2026-12-11 建立，2026-12-12 补充「加防 / 加抗性」辅助流派与「混合定位」。
> 这份文档是**以后新增宠物、新增流派、调整数值时的规矩**。改完照最后一节跑一遍，不要绕过它手改生成结果。

## 1. 为什么要定位

旧表里 331 个形态的初值几乎一样（体力 80–140、攻击 8–14），成长也都是「每级 2.x 攻 / 20 多血」，
除了换皮没有区别。现在每只宠物必须回答两个问题：

1. **它是哪一种宠物**（五大定位之一）；
2. **它靠什么赢**（定位下面的细分流派）。

这两个答案落在宠物表的三列（混合定位再加两列）：

| 列 | 含义 | 例子 |
|---|---|---|
| `role` | 主定位：`physical` / `magic` / `defense` / `hp` / `support` | `physical` |
| `style` | 主流派（见 §2） | `chase` |
| `rate` | 物种成长率 0.85–1.24；最终成长率 = `rate` × 资质（0.70–1.00） | `1.22` |
| `role2` | 副定位（混合定位才有，空 = 单一） | `hp` |
| `style2` | 副流派（混合定位才有，空 = 单一） | `lifesteal` |

## 2. 五大定位与流派

| 定位 | 流派 `style` | 一句话 | 初值偏向 | 被动（特性） |
|---|---|---|---|---|
| 物理攻击 | `combo` 连击 | 一下不够就多打几下 | 攻高、速快、血防低 | `combo_rate` + `combo_count` + 少量 `crit_rate` |
| | `crit` 暴击 | 一击要命 | 攻最高、血防最低 | `crit_rate` + `crit_dmg` |
| | `pierce` 破防 | 专治高防 | 攻高、防中、速慢 | `pierce_rate` + `pierce_depth` |
| | `chase` 击杀追击 | 打倒一个就扑向下一个 | 速最快、血防低 | `kill_chase`（击倒后对另一个敌人再打 70%） |
| 魔法 | `spell_combo` 法术连击 | 法术也能连 | 血防最低、`matk`/`mp` 高 | `spell_combo_rate` + `spell_combo_count` |
| | `spell_crit` 法术暴击 | 法术暴击 | 同上，`matk` 更高 | `spell_crit_rate` + `spell_crit_dmg` |
| | `spell_pen` 法术穿透 | 无视抗性 | 同上 | `pen_<元素>` |
| | `spell_aoe` 法术群攻 | 打一片 | 魔力最多 | 对应元素 `dmg_<元素>` + `mp_regen` |
| 防御 | `tank` 减伤 | 打不动 | 防最高、血厚、速慢 | `dmg_reduce` + `counter_rate` |
| | `thorns` 反震 | 打我你自己也疼 | 防高、血厚 | `thorns` + `counter_rate` |
| | `guard` 每回合护盾 | 每回合自己套盾 | 血防都高 | `turn_shield` + `res_all` |
| 血量 | `lifesteal` 吸血 | 打多少回多少 | 血厚、攻不低 | `lifesteal` |
| | `regen` 再生 | 每回合自己回血 | 血最厚、攻低 | `regen` |
| | `bulwark` 血盾 | 血条就是护盾 | 血最多、速最慢 | `dmg_reduce` + `res_all` |
| 辅助 | `heal` 治疗 | 给队友回血 | 攻最低、魔力高 | `heal_bonus` + `mp_regen` |
| | `shield` 护盾 | 给队友套盾 | 防中等、魔力高 | `shield_up` + `mp_regen` |
| | `atk_up` 加攻 | 全队打得更疼 | 攻低、魔力高 | `dmg_light` + `mp_regen` |
| | `spd_up` 加速 | 全队先出手 | 速最快、攻低 | `spd` + `mp_regen` |
| | `def_up` 加防 | 全队更抗打 | 防高、速慢 | `def` + `res_all` + `mp_regen` |
| | `res_up` 加抗性 | 全队抗元素 | 防中、魔力高 | `res_all` + `mp_regen` |

流派合计 20 个。**新增流派必须同时在 §6 的代码位置登记**（模板、被动、三阶技能、文档）。

## 3. 数值模型

### 3.1 一阶基准与乘数

一阶（初始形态）基准：体力 90 / 攻击 10 / 防御 6 / 速度 10 / 魔力 20；
每级成长基准：体力 22 / 攻击 2.8 / 防御 1.9 / 速度 0.65 / 魔力 2。

每个流派给 `stats` 和 `growth` 两组乘数（见 `tools/content/patch-pet-roles.mjs` 的 `PROTO`）。
实际一阶值 = 基准 × 流派乘数 × 体型系数；成长 = 成长基准 × 流派成长乘数 × 体型系数。

### 3.2 体型系数

每条进化线一个 0.85–1.35 的系数（脚本里的 `WEIGHT`），从旧表的体力形状换算：
首领和巨人更大，小野怪更小。它保证「同流派、同阶」的两只宠物仍有大小差别，
也是首领宠物比同地图野怪宠物强的来源。

### 3.3 进化倍率

| 形态 | 属性 | 成长 | 被动 |
|---|---|---|---|
| 一阶 | ×1 | ×1 | ×1 |
| 二阶（10 级） | ×1.65 | ×1.27 | ×1.3 |
| 三阶（30 级） | ×2.5 | ×1.65 | ×1.6 |

### 3.4 成长率

- 物种成长率 `rate`：由流派决定，写进宠物表每一行；范围 0.85–1.24
  （追击、加速最高；血盾、护盾最低）。
- 每只宠物自己的资质：初值 0.50–1.00（`cfg.petStatRoll`），成长率资质 0.70–1.00（`cfg.petGrowthRoll`）。
- **最终成长率 = 物种 `rate` × 资质**，同时乘每级成长和每点属性点收益（`growthRate`，§6）。

### 3.5 魔力与魔法攻击

- 每只宠物都有 `mp`；物理 / 防御 / 血量型保持旧公式水平（20 + 2 × (等级−1)），魔法 / 辅助型更高。
- 只有魔法型有 `matk`（魔法攻击）；法术伤害按 `攻击 + 魔法攻击` 算。
- 宠物最大魔力 `petMaxMp` 读自己的 `mp`，旧公式只作为下限（防止旧表行没有 `mp`）。

## 4. 混合定位

有些宠物天然是两条路的结合（会咬人的狼也耐打、看门的鹅也会给全队加防）。
混合定位的规则固定为：

1. **主 70% / 副 30%**：属性、成长、物种成长率都按这个比例逐项混合。
2. **被动叠加**：主流派被动取全值，副流派被动取一半；同一个键取较大的那个（不叠加到失控）。
3. **技能只按主流派**给三阶（见 §5），不额外塞副流派技能，避免一只宠物技能表爆炸。
4. **显示**：`物理攻击 · 连击 / 血量 · 再生`，主在前、副在后；卡面、详情、图鉴、进化、获得弹窗统一用这个格式。
5. **落库**：`role2` / `style2` 两列，空表示单一流派；旧存档不需要迁移，读表即生效。

示范线（`MIX`，见脚本）：

| 宠物 | 主 | 副 |
|---|---|---|
| 芽芽兔 | 物理 · 连击 | 血量 · 再生 |
| 火花狐 | 物理 · 暴击 | 魔法 · 法术暴击 |
| 砖砖 | 防御 · 每回合护盾 | 辅助 · 加防 |
| 大角山羊 | 物理 · 破防 | 防御 · 减伤 |
| 雾翅蛾 | 辅助 · 加速 | 魔法 · 法术群攻 |
| 小红帽 | 辅助 · 治疗 | 防御 · 每回合护盾 |

以后想给某条线加副定位：在 `MIX` 里加一行 `root: ['副定位', '副流派']`，重跑脚本即可。
**不要**为了「更强」乱加混合；混合是形象和玩法上的搭配，不是数值奖励。

## 5. 技能约定

- 每个流派三阶各一个主动技能，`cls = pet`，`tier` = 1 / 2 / 3。**分级规则（2026-12-12）**：物理攻击类（连击 / 暴击 /
  破防 / 追击 / 吸血）三阶都是单体，攻击系数逐阶升高；魔法类 1 阶单体小、2 阶全体、3 阶全体高；
  护盾 / 回血 / buff 类为 1 阶自己或一个队友、2 阶全队、3 阶一个队友（量大）。每个流派有自己的特效（`FX`），级别越高特效越大。`element`：
  - 物理 / 防御 / 血量：`none`（纯物理，不克制）；
  - 辅助：`light`；
  - 魔法：用本元素的法术（一阶单体基础技，水 `p_water1`、光 `p_light1`；二阶全体、三阶全体高）。
- 技能 id：`pet_<流派>_<阶>`（例：`pet_chase_2`）。童话伙伴保留剧情技能，不套用这套命名。
- 效果只从 §6 的键里选，不新增未登记的 `kind`。
- 宠物的进化学会：一阶 1 个、二阶 2 个、三阶 3 个（`petSkillIds` 自动沿进化线收集）。

## 6. 特性（被动键）字典

所有键直接写进宠物表 `passive{}`，`petInstStats` 会自动加到宠物属性上；战斗里在 `battle.ts` 读取。

| 键 | 含义 | 作用位置 |
|---|---|---|
| `combo_rate` / `combo_count` | 连击概率 / 最多几下 | `hit`（每下按 `comboHitMul` 伤害） |
| `crit_rate` / `crit_dmg` | 物理暴击率 / 暴击倍率 | `hit` |
| `pierce_rate` / `pierce_depth` | 破防概率 / 无视防御比例 | `hit` |
| `kill_chase` | 击杀追击（>0 即拥有，一次） | `hit` 末尾，对随机另一个敌人再打 70%（迷惑时在场上所有人里随机） |
| `spell_combo_rate` / `spell_combo_count` | 法术连击 | `hitStats`（法术） |
| `spell_crit_rate` / `spell_crit_dmg` | 法术暴击 | `hitStats`（法术） |
| `pen_<元素>` | 法术穿透（无视抗性） | `damageCore` |
| `dmg_<元素>` | 该元素伤害加成 | `damageCore` |
| `res_<元素>` / `res_all` | 元素抗性 / 全抗性 | `damageCore` |
| `dmg_reduce` | 受伤减免（上限 0.8） | `hit`，护盾吸收前 |
| `thorns` | 反震（按实际伤害反弹） | `hit`，扣血后 |
| `turn_shield` | 每回合护盾（按最大体力比例） | `beginRound` |
| `lifesteal` | 吸血（按造成的伤害） | `hit` 末尾 |
| `regen` | 每回合回复（按最大体力比例） | `beginRound` |
| `heal_bonus` | 治疗加成 | `supportAmount` |
| `shield_up` | 护盾增强 | `supportAmount` |
| `spd` / `def` | 固定速度 / 防御 | `petInstStats` |
| `mp_regen` | 每回合额外回魔 | `beginRound` |

状态类（技能效果，不是被动）：`atkUp` 加攻、`spdUp` 加速、`defUp` 加防、`resUp` 加抗性、
`cleanse` 解除负面、`stun` / `burn` / `atkDown` 负面。

## 7. 新增一只宠物 / 一条线

1. 宠物表和进化表照旧流程加行（id、名字、元素、图片、进化步骤）。
2. 在 `tools/content/patch-pet-roles.mjs` 的 `PLAN` 加 `root: ['定位', '流派']`；要混合再加 `MIX`。
3. 用 `node tools/content/patch-pet-roles.mjs` 生成数值、被动、技能（幂等，可重复跑）。
4. 用 `node tools/content/build-content.mjs` 校验（role / style / rate / 技能引用都会检查）。
5. 用 `node tools/content/pet-roster.mjs` 重新生成 [pet-roster.md](pet-roster.md)。
6. 跑 `tsc --noEmit` 与单元测试（重点 `tests/unit/pet-roles.test.ts`）。
7. 同步 GDD §8 的表格与说明；如果改动了机制，补一条实现说明。

## 8. 新增一个流派

1. `PROTO` 加模板（`role` / `stats` / `growth` / `rate`）。
2. `passiveOf` 加被动（只能用 §6 已登记的键；要新键就先在 `battle.ts` 实现、`attributes` 表登记）。
3. `SKILLS` 加三阶技能 id，`SKILL_ROW` 加三行技能，`FX` 加特效。
4. 把至少两条现有线改到新流派（`PLAN`），或在设计文档里说明为什么只有一条。
5. 跑脚本 + `build-content` + 测试；更新本文件的 §2 表。

## 9. 平衡提醒

- 同一阶、同流派的宠物强度应大致相当，差别来自体型系数（0.85–1.35）和资质，不是模板。
- 辅助宠物的攻击必须明显低于攻击型（通常 `atk` 6–9），它们的价值在技能和被动。
- 混合定位按 70/30 混合，**不会**让宠物超过同阶单一定位的 1.2 倍；如果超了，先查 `MIX` 是不是给了过强的副流派。
- 2026-12-12 起每级给 4 点属性点（原来 1 点，主角和宠物都是），怪物也按自己的等级随机加点：
  每级 4 点，**每场战斗重新抽四个 0–1 的权重再归一化**分到 体力 / 攻击 / 防御 / 速度（每项 0%–100%），
  **每点收益 = 玩家每点、不打折**（`cfg.monsterPointScale` = 1），1 级没有点（PvP 对手是玩家存档，不乘）。
  界面伤害预估用 `id + 等级` 的固定样本，战斗内以实际随机为准。
  调整点数或倍率时，用 `design/pet-100-report.md` 的方法重跑 `tests/unit/pet-level100.test.ts` 和
  `tests/unit/monster-points.test.ts`。
- 宠物数值变化不会改怪物难度（怪物用区域表自己的数），所以大改后要抽几场实战看手感。

## 10. 文件与测试

| 内容 | 位置 |
|---|---|
| 设计表 | `assets/content-src/common.xlsx`：`pets`、`skills`、`attributes` |
| 生成脚本 | `tools/content/patch-pet-roles.mjs` |
| 对照表生成 | `tools/content/pet-roster.mjs` → `design/pet-roster.md` |
| 规则代码 | `src/core/progress/pets.ts`（定位名、成长率）、`src/core/stats/stats.ts`、`src/core/progress/vitals.ts`、`src/core/battle/battle.ts`、`src/core/battle/support.ts` |
| 界面 | `src/scenes/Hero.ts`（卡片 / 详情 / 图鉴 / 进化）、`src/ui/storypet.ts`（获得弹窗）、`src/scenes/Battle.ts`（状态与技能按钮） |
| 测试 | `tests/unit/pet-roles.test.ts`、`tests/unit/pet-level100.test.ts`、`tests/unit/pet-aptitude.test.ts`、`tests/unit/pet-support-flat.test.ts`、`tests/unit/skill-classes.test.ts` |
| 100 级体检 | `design/pet-100-report.md`、`tests/unit/pet-level100.test.ts` |
| 设计说明 | GDD §8、本文档 |
