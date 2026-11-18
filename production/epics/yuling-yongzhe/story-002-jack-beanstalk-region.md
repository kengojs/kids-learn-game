# Story 002: 第三本童话书区域《杰克与魔豆》

> **Epic**: 语灵勇者
> **Status**: Ready
> **Layer**: Feature
> **Type**: Config/Data
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: [set by /dev-story when implementation begins]

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 9`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web (Vite 8.3.5, Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` Features item 9 (内容包流程，只加内容不改代码) and Goal & fail state, scoped to this story:*

- [ ] 新区域内容包 `assets/content-src/regions/jack_beanstalk/`（`region.xlsx`、`story.ink`、`explore.json`），**不改 `src/` 代码**
- [ ] 一条主线 5 章，按《杰克与魔豆》（英国民间故事，公有领域）的情节分段；每章有战斗节点，最后一章打多阶段 Boss（巨人）；讲完 Boss 正好讲完整个故事
- [ ] Ink 台词写成 `English ｜ 中文`，前几章英文短、越往后越长；故事关键词进单词表（标签 `story`）
- [ ] 至少 1 个探索场景，用到 `find`、`choose`、`spell` 三种步骤，台词带朗读
- [ ] 怪物 6–10 种（各有元素、弱点、抗性、意图、掉落），1–2 只精英，区域特色装备一套，委托 3–5 种，NPC 3–6 人
- [ ] 区域表填 `storyPet`：通关送一个贴合故事的童话伙伴，技能也贴合故事
- [ ] 排在三只小猪之后（`order 3`，讲完三只小猪解锁）；推荐等级接在三只小猪之后
- [ ] 吓人的情节改温和；所有文字自己改写，不用现成译本，也不用迪士尼等改编版里的造型、名字和独有情节
- [ ] `npm run content` 构建校验通过、`npm test` 通过；从开场到 Boss 完整可玩，输了不卡死
- [ ] `design/GDD.md` 新增一节「第三区：杰克与魔豆」；新素材登记到 `design/ASSETS.md`；画新图前先查 ASSETS.md 里的 CC0 素材包，需要下载的先问

---

## Implementation Notes

- 照 `three_pigs` 内容包的结构抄一份再改，GDD §10.1 模板定数量，§10.2 定写法，§10.4 定探索数据，§10.5 可选分支剧情
- 如果发现新区域非改代码不可，停下来说明原因，不要悄悄改

---

## Out of Scope

- Story 001：删除迷雾森林（必须先做完，腾出 order 3）
- Story 003：主角换外观

---

## Files

- `assets/content-src/regions/jack_beanstalk/region.xlsx`
- `assets/content-src/regions/jack_beanstalk/story.ink`
- `assets/content-src/regions/jack_beanstalk/explore.json`
- `public/assets/`（新怪物 / NPC 像素图）、`public/audio/`（配音）
- `design/GDD.md`、`design/ASSETS.md`

---

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

**Story Type**: Config/Data
**Required evidence**: smoke check pass (`npm run content` + `npm test`); playthrough screenshots in `production/qa/evidence/` recommended

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: `production/epics/yuling-yongzhe/story-001-remove-misty-forest.md`
- Unlocks: None
