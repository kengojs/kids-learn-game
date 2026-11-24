# Story 004: 第四本童话书区域《三只山羊过桥》

> **Epic**: 语灵勇者
> **Status**: In Progress
> **Layer**: Feature
> **Type**: Config/Data
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-24

## Context

**GDD**: `design/game-brief.md`, `design/GDD.md` §10.1 / §10.2 / §10.4 / §10.5 / §10.8
**Requirement**: `Brief MVP feature 9`（内容包流程，只加内容不改代码）；用户 2026-11-24 选定的 7 本新童话里的第 1 本

**Engine**: Web (Vite 8, Phaser 4.2.1) | **Risk**: MEDIUM

---

## Acceptance Criteria

- [ ] 内容包 `assets/content-src/regions/billy_goats/`（`region.xlsx`、`story.ink`、`explore.json`），由 `tools/content/seed-billy-goats.mjs` 生成表格，**不改 `src/` 代码**
- [ ] 蓝本：挪威民间故事《三只山羊嘎啦嘎啦》（公有领域），文字自己改写；巨怪不会被伤害，最后和大家和好
- [ ] 8 章：① 山坡上的草吃光了 ② 去桥的路 ③ 小山羊过桥 ④ 中山羊过桥 ⑤ 桥下的秘密 ⑥ 大山羊上路 ⑦ 首领：桥下巨怪 ⑧ 故事讲完了；每章（尾声除外）有战斗门槛，第 7 章打两阶段首领
- [ ] 每章 `# stage` 过场，至少一处 tap / drag / timing / speak；全区四种都用到
- [ ] 分支剧情：至少 4 个走偏结局（带 `# fail:` 原因），变量带到结尾
- [ ] 至少 3 个探索场景，find / choose / spell 都用到；主题词：大小对比（small / big / bigger / biggest）、过桥、河、草
- [ ] 怪物 6–10 种，1–2 只精英；一套区域装备；委托 3–5 个；NPC 3–6 人，2 个能买东西
- [ ] 推荐等级 10–12（2026-11-24 改成 3 级一本），`order 4`，讲完《杰克与魔豆》解锁
- [ ] 童话伙伴「大角山羊」：土属性，技能「🐐 顶角冲锋」（打一个敌人，降低它的防御）
- [ ] 新角色、怪物、装备、舞台用 `tools/art-gen/` 出图（先查 ASSETS.md 里的 CC0 素材）
- [ ] `npm run content`、`npm test` 通过；GDD 新增一节，ASSETS.md 登记新图

## Files

- `tools/content/seed-billy-goats.mjs`（新）
- `assets/content-src/regions/billy_goats/`（新）
- `assets/content-src/common.xlsx`（伙伴、技能、套装）
- `tests/unit/billy-goats.test.ts`（新）
- `tools/art-gen/` 出图清单，`public/assets/` 新图
- `design/GDD.md`、`design/ASSETS.md`

## Dependencies

- Depends on: story-002（杰克与魔豆）
- Unlocks: story-005
