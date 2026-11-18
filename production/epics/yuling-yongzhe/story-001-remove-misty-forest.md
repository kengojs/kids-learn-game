# Story 001: 删除迷雾森林区域

> **Epic**: 语灵勇者
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-18

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 8`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web (Vite 8.3.5, Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` Features item 8 and Goal & fail state, scoped to this story:*

- [x] `assets/content-src/regions/misty_forest/` 已删除；`npm run content` 后 `public/content/` 里没有 `misty_forest` 的任何数据
- [x] 内容脚本（`seed-content.mjs`、`patch-evolve-sets.mjs`、`patch-shop-potions.mjs`、`patch-item-quality.mjs`、`patch-five-systems.mjs` 等）不再引用 `misty_forest`；重跑脚本不会把它加回来
- [x] 存档里有迷雾森林进度或该区域装备（如 `owl_staff`、`moss_sword`、`night_dagger`）的老存档能正常读档、不崩溃；这些装备有明确的去处（保留为可用装备，或按规则折算），并写进 GDD
- [x] 村子 / 区域列表不再出现迷雾森林；区域解锁顺序连贯（小红帽 → 三只小猪 → 下一个区域）
- [x] 没有任何代码或内容再引用已删除的 id（构建校验、`npm run build` 的类型检查都通过）
- [x] `design/GDD.md`（§10.6 的 order 说明等）和 `design/ASSETS.md` 同步更新
- [x] `npm test` 通过（读 `misty_forest` 的测试要相应改掉）

---

## Implementation Notes

- 先 grep 全仓 `misty_forest` / `迷雾森林`，列出所有引用再动手
- 老存档兼容放在存档迁移框架里（`src/core/progress/save.ts`），不要在读档各处零散判断
- 区域专属的配音文件 / 美术如果只有迷雾森林在用，在 ASSETS.md 中标注移除

---

## Out of Scope

- Story 002：新增《杰克与魔豆》区域（会接手 order 3 的位置）

---

## Files

- `assets/content-src/regions/misty_forest/` — deleted (region.xlsx, story.ink)
- `assets/content-src/regions/three_pigs/region.xlsx` — forest gear moved in; mason / farmer shops
- `assets/content-src/common.xlsx` — 雾翅蛾 line no longer names the forest
- `tools/content/patch-remove-misty-forest.mjs` — new one-time patch
- `tools/content/seed-content.mjs`, `patch-shop-potions.mjs`, `patch-five-systems.mjs`, `patch-evolve-sets.mjs`, `patch-item-quality.mjs` — forest references removed
- `src/core/progress/save.ts` — save v3 migration
- `tests/unit/retire-misty-forest.test.ts` — new (4 tests)
- `tests/unit/storypet.test.ts`, `tests/unit/shop-potions.test.ts` — no longer use misty_forest
- `design/GDD.md`, `design/ASSETS.md`, `design/game-brief.md`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: waived at qa.level minimal (advisory) — a quick playtest note that an old save with misty_forest items still loads is recommended

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: `production/epics/yuling-yongzhe/story-002-jack-beanstalk-region.md`

---

## Completion Notes
**Completed**: 2026-11-18
**Criteria**: 7/7 passing (shops checked by unit test, not clicked through in the game)
**Deviations**: None
**Test Evidence**: waived at qa.level minimal; `npm test` 18 files / 144 tests pass incl. new `tests/unit/retire-misty-forest.test.ts`; screenshot `production/qa/evidence/story-001-remove-misty-forest/world-two-regions.jpg`
**Reviewed by**: self, no independent review

## Calls beyond the design
- Forest gear (7 pieces) moved to three_pigs; 泥瓦匠阿土 sells the 6 white ones, so 迷雾行者套 stays collectable (`tools/content/patch-remove-misty-forest.mjs`) · kept 2026-11-18
- 迷雾提灯 (orange) kept for owners only, no source any more · kept 2026-11-18
- 复苏铃 and 彩虹药水 sold by 李伯伯 instead of 护林员阿杉 (`tools/content/patch-shop-potions.mjs`) · kept 2026-11-18
- Forest NPC and monster art left in the repo, listed as unused in `design/ASSETS.md` · kept 2026-11-18
- Save v3 migration drops forest progress and its commissions; a save parked in the forest goes back to 新手草原 (`src/core/progress/save.ts`) · kept 2026-11-18
