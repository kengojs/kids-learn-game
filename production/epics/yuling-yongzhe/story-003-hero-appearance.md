# Story 003: 主角换外观（发型、衣服）

> **Epic**: 语灵勇者
> **Status**: Ready
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: [set by /dev-story when implementation begins]

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 10`（GDD §3.2「形象可以后续换外观，不影响属性」，§14「以后可以加发型和衣服」）

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web (Vite 8.3.5, Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` Features item 10, scoped to this story:*

- [ ] 有一个换外观入口（英雄页或菜单），可以分别选**发型**和**衣服**，选的时候能预览
- [ ] 换好后，所有画主角的地方（村子、探索、战斗、英雄页、剧情）都显示新外观，包括走路帧
- [ ] 外观写进存档；没有外观字段的老存档读档后得到默认外观（等于当前形象），不崩溃
- [ ] 换外观前后，主角所有属性（攻、防、体力、速度等）完全不变
- [ ] 发型、衣服的可选列表来自配置表（数据驱动，不写死在代码里）
- [ ] 画新图前先查 `design/ASSETS.md` 里的 CC0 素材包，需要下载的先问；新素材登记到 ASSETS.md；GDD §3.2 写明规则
- [ ] 每个改动过的界面留存截图到 `production/qa/evidence/`

---

## Implementation Notes

- 现有 6 个形象共用一套身体、只换发色（GDD §14），新外观在这套身体上叠发型层和衣服层
- 存档字段加在存档迁移框架里（`src/core/progress/save.ts`）
- 外观只影响绘制，不进 `src/core/stats/` 的属性计算

---

## Out of Scope

- Story 001 / 002：区域相关改动
- 外观的获取方式（商店卖、剧情送）不在本故事；本故事里所有外观直接可选

---

## Files

- `src/ui/px48.ts`、`src/ui/chars-hd.ts`、`src/ui/actor.ts`（主角绘制）
- `src/scenes/Hero.ts`（换外观入口）
- `src/core/progress/save.ts`、`src/core/data/types.ts`
- `assets/content-src/common.xlsx`（外观配置表）
- `design/GDD.md`、`design/ASSETS.md`
- `tests/unit/`（存档迁移、属性不变）

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: UI
**Required evidence**: a retained screenshot of each screen touched, in `production/qa/evidence/` (not waived at qa.level minimal)

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None
