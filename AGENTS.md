# 语灵勇者 — 给 Codex / Cursor Agent 的规则

这是一款给孩子学英语的 RPG。任务由 Claude Code 派发，你在自己的分支或 worktree 里完成，
用户只负责最后验收。完整背景见 `CLAUDE.md`（其中 subagent、skill、hook 相关部分只针对 Claude，可以忽略）
和 `design/GDD.md`。以下是硬规则。

## 必须遵守

- 用中文回复。只做原创内容：不用宝可梦或任何现有游戏的名字、角色、美术、画风。
- 技术栈：Phaser 4.2.1 + Vite 8 + TypeScript。Phaser 4 的 API 和 Phaser 3 不同，
  写 Phaser 代码前先读 `docs/engine-reference/web/phaser.md`。
- 内容源在 `assets/content-src/`（Excel 表格 + Ink 剧本），改完运行 `npm run content`。
  `public/content/` 是生成文件，**禁止手改**。
- 游戏数值放进设计表，不写死在代码里。
- 功能或素材有改动时，同步更新 `design/GDD.md` 和 `design/ASSETS.md`。
- 新美术先查 `design/ASSETS.md` 里的免费（CC0）素材包；出图走 `tools/art-gen/` 的流程，不另起一套。
- 不下载、不安装任何东西，不注册账号；需要的话停下来，在报告里说明。

## 分支和端口

- 只在派给你的分支或 worktree 里工作。**不要提交到 main，不要 push，不要合并**，合并由 Claude Code 负责。
- 不要打开或改动 `http://localhost:5174`，那是用户自己的游戏存档。
- **不要启动任何开发服务器或不会自己结束的进程**：`vite`、`npx vite`、`npm run dev`、`npm run server`、
  `npm run preview`、`vitest`（监视模式）、`node dist-server/main.js` 都不行。你的命令行会一直等它结束，整个任务就卡死了
  （2026-11-25 真的卡了一整夜）。看画面、点按钮由 Claude Code 验收，你不用开浏览器。
- 能用的检查：`npm run content`、`npx tsc --noEmit`、`npm test`（= `vitest run`，跑完自己结束）、`npm run build`、`npm run server:build`。
- 你是通过 `tools/agents/run-cursor.ps1` 启动的：它会立刻杀掉你开的开发服务器，15 分钟没有任何输出或文件变化、或总共超过 90 分钟就会停掉你。

## 完成标准

1. `npm run content` 成功。
2. `npm test` 全部通过。不许跳过或删除失败的测试，要修好根本原因。
3. 最后的回复就是交接报告，写清：改了哪些文件、做了什么、测试结果（通过数或失败输出）、
   还有什么没做或不确定的地方。不要写 `production/session-state/active.md`，那是 Claude 的本地文件。

## 常见任务的模板

- 新故事书或新区域：照 story-004（三只山羊）的写法——
  `tools/content/seed-billy-goats.mjs`、`assets/content-src/regions/billy_goats/`、
  `tests/unit/billy-goats.test.ts`、`production/epics/yuling-yongzhe/story-004-billy-goats-region.md`。
- 内容生成脚本统一放在 `tools/content/`，测试放在 `tests/unit/`（Vitest）。
- 任何会变长的列表，都在固定区域里滚动（`scrollList`），不要把面板撑大。
