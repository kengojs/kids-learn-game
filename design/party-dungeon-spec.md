# 组队挑战地宫 — 开发说明（2026-11-25）

用户原话：组队玩法是，加到一个队伍后，可以挑战地宫。组队挑战怪物数量成倍增长，怪物数量是两倍以上，
最多 10 只怪物，5 个一行最多站两行。组队最多五人，五个英雄加五个宠物。60 秒倒计时，超过倒计时自动防御。
组队挑战地宫按照队伍最低层数计算，挑战成功后都可以算通过一层挑战。组队挑战地宫经验增加，按照怪物数量计算。

在第三期组队（`server/party.ts`、`src/scenes/Social.ts`、`Battle.ts` 组队模式、GDD §12.3.2）上加一种
**组队战斗目标：地宫**。区域战斗的组队保持不变。

## 1. 规则

| 项 | 规则 |
|---|---|
| 队伍人数 | `partyMax` 3 → **5**（`tools/content/patch-social-config.mjs` 改值并重跑）。5 个勇者 + 各自 1 只上场宠物 = 最多 10 个我方单位。 |
| 谁能进 | 每个队员都要 `dungeonUnlocked`（冒险等级 ≥ `dungeon.unlockLevel`）。队长建队时查自己；有人入队 / 开打时查所有人，不够的拒绝：`dungeon_locked`，「XX 还没到 N 级，不能进地宫」。 |
| 哪一层 | **队伍里最低的那一层**：每人的 `topFloor(save)`（= 已通关 + 1，不超过 `floors`）取最小值。大厅里实时显示「第 N 层（按队伍最低层）」，有人进出就重算。开打时定下来，存进战斗。 |
| 一场 = 一层 | 组队地宫**只打一场**，赢了就算这一层通过（不是单人闯关的 3 连胜）。boss 层（`bossFloor`）这一场里有 boss。 |
| 怪物数量 | `n = min(enemiesMax, 掷出的 enemiesMin..enemiesMax × max(mulMin, 队伍人数))`。默认 `mulMin` 2、`enemiesMax` 10，所以 2 人 4–6 只、3 人 6–9 只、4 人 8–10 只、5 人 10 只。怪物从这层的 3 种里轮流取（可以重复），boss 层第一只换成 boss。等级 = `floorLevel(floor)`。数值放进设计表 `dungeon.party = { mulMin: 2, enemiesMax: 10 }`（新脚本 `tools/content/patch-party-dungeon.mjs`，照 `patch-endless.mjs` 的写法，只加这个键）。 |
| 回合 | 和现有组队一样：每回合 `partyRoundSec`（60）秒倒计时，到时没下指令的自动防御；掉线超过 `partyDropSec` 自动防御。 |
| 赢了 | 每个拿奖励的队员（没中途离开的）：① `battleRewards` 照常——**每个人都拿全部被打倒怪物的经验、金币和掉落**（怪越多经验越多，这就是「经验按怪物数量计算」，不平分）；② `dungeonOf(save).cleared = max(cleared, floor)`；③ 这一层是他**第一次**通过（floor > 原来的 cleared）时，再给 `claimFloorReward`（和单人闯关第一次通关一样）。已经过了这层的高层队员只拿 ①。不推进主线（不要调 `storyBattleWon`）。排行榜照常从存档更新（`updateRanksFromSave`，地宫最高层会因此上涨）。 |
| 输了 / 离开 | 和现有组队一样：输了只 `afterBattle`；中途离开只 `afterBattle`，不拿奖励，不算通过。 |
| 结束后 | 回到大厅（现有逻辑）。层数按新的存档重算（大家都过了，下一场自动是下一层）。 |

## 2. 服务器

- `PartyView.battle` 改成联合类型：`{ kind: 'region'; regionId; battleId; name; recLevel }` 或
  `{ kind: 'dungeon'; floor: number; name: string; recLevel: number }`（`src/core/api/api.ts`）。dungeon 的 floor / name / recLevel 每次 `view()` 按当前队员重算。
- 建队：`POST /api/party` 接受 `{ kind: 'dungeon' }`（不带 regionId / battleId）。原来的 `{ regionId, battleId }` 不变。
  客户端 `createParty` 加一个方法 `createDungeonParty()`（http.ts、mock.ts 都加；mock 返回 `ActionError('offline')` 和现在一样）。
- 开打（`startParty`）：dungeon 队伍 → 用纯函数 `partyDungeonBattle(floor, size, rng)`（放 `src/core/progress/dungeon.ts`，导出、写单测）造 `BattleDef`，
  名字「🏰 组队地宫 第 N 层」；然后 `createBattle(hostSave, def.id, rng, others, { def, floor }, hostId)`。
- 结算（`settle`）：按 §1「赢了」。`end` 推送的 `mine.result` 里加 `floor`、`floorReward`（`claimFloorReward` 的返回或 null），客户端结算页要用。
- 组队地宫不占单人地宫的 run / ticket（`onlineOf(save).run` 不动）。
- 所有新错误码走现有 `PartyError` → 前端 toast。

## 3. 客户端

- **伙伴 → 组队** 页：列表最上面加一行「🏰 组队挑战地宫（按队伍最低层）」+「建队」按钮；队长等级不够时这一行灰掉并写「N 级开放」。下面照旧是区域战斗。
- **大厅**：dungeon 队伍标题显示「🏰 组队地宫 · 第 N 层」，N 随队员变化。人数上限文字跟 `partyMax`。5 个成员的列表要放得下（用现有 scrollList 或缩小行高，不要撑出面板）。邀请好友的选择框要能列出所有在线好友（现在最多 3 个，改成可滚动或分页）。
- **战斗**：组队 + `b.dungeon` 时，背景用 `dungeonBackground(this, floor, …)`（和单人地宫一样），不用区域背景。
- **结算页**（`BattleEnd`，组队 `end` 走 `OnlineOverlay`/`Battle` 现有路径）：赢了写「第 N 层通过！」，有 `floorReward` 时照单人闯关第一次通关的样子列出来。

## 4. 站位（`src/ui/formation.ts`）

现在一列最多 3 排。改成：
- 我方：1–5 个勇者各占一排，宠物在自己前面一列（同一排）。
- 敌方：**5 只以内一列**；6–10 只**前一列 5 只、后一列放剩下的**（「5 个一行，最多两行」）。
- 排数 > 3 时整体变紧凑：行距、斜度按排数缩小，使最上面一排的气泡不碰到顶部出手条（y ≈ 116），最下面一排脚下不碰到指令面板（y 522）。数值仍写在 `FORMATION` 里（例如 `rowYMin`、`rowYMax`），不要散落魔法数。
- 紧凑时单位缩小（勇者约 76、宠物约 60、怪物约 72，boss 约 110），名字字号、血条宽度跟着变小；敌人意图气泡在紧凑时只显示一行短的（图标 + 目标），说明文字不显示。
- `tests/unit/battle-formation.test.ts` 补：5 排、10 只怪都有自己的位置、都在场内、相互不重叠（中心距离至少一个单位宽度的一半）。

## 5. 测试（Vitest，`tests/unit/`）

- `partyDungeonBattle`：2–5 人时怪物数量符合公式、最多 10、boss 层有 boss、等级 = 层等级。
- 队伍层数 = 最低 `topFloor`；有人进出后重算。
- 有人等级不够：建队 / 入队 / 开打被拒（`dungeon_locked`）。
- 结算赢：每个队员 `cleared` 至少到 floor；只有第一次过这层的人拿 `floorReward`；每个人拿到全部怪物的经验（拿 4 只怪的战斗和 8 只怪的战斗比，经验更多）；主线不动；离开的人什么都不拿。
- `partyMax` 5：第 6 个人被拒（`party_full`）。
- 现有 `server-party*.test.ts`、`online-social*.test.ts` 全部仍通过。

## 6. 文档

- GDD §12.3.2「组队打怪」后面加「组队挑战地宫」一段（规则表要点、数值键、代码和测试位置），§5.8 地宫里加一句指过去；§5.1 站位一段改成新的排法。
