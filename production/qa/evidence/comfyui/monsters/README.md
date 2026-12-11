# 怪物战斗动作关键帧（MiniMax H3 改图，审核中）

日期：2026-12-10 至 12-11。状态：**只出审核图，没有放进游戏**（`public/`、`src/ui/chars-anim.ts` 都没动）。

- `<id>.webp`：每只怪物一张审核图，4 行 = idle / attack / hit / die，红线是地面。
- `overview_1..9.webp`：每张 6 只，快速总览。
- 原始关键帧、帧、帧条、GIF、`record.json` 在 `tools/art-gen/out/comfyui/monsters/<id>/`（不进 git）。

## 做法

`python tools/art-gen/comfyui_gen.py monster --id <id>`（默认 `--backend tela`）：

1. 现有 128 静止图放大 6 倍贴到 1024 白底（`ref_1024.png`），所以像素格已知（6 px）。
2. 8 个改图提示词（`tools/art-gen/prompts/comfyui-monster-edits.json`）× 2 个种子 = 每只 16 次改图。
3. 每个姿势按颜色直方图挑和原图最像的种子（`picks.json` 可手动覆盖），吸附回像素格、统一调色板，
   原图本身就是 base 帧；拼成 192 帧、帧条、GIF。敌人朝左（`--facing -1`）。

## 服务器

- ink_blot、sand_scorpion：旧局域网 ComfyUI（之后掉线）。
- 其余 48 只：新 tela 服务（`http://100.116.191.63:8765`），1024 改图 18–26 秒/张，48 只约 5 小时。

## 审核与返工

- 第一轮：idle / hit / die 几乎都好；**attack_strike 常凭空多出刀、弯月刃或尾巴**（提示词里的
  "weapon or body part (claws, fists, stinger, tail, wand…)" 被当成要画的东西）。
- 第二轮：提示词写"不要加刀、剑、尾巴……"——7 只修好（big_sun、cave_golem、dust_mole、fighting_tree、
  gem_beetle、kalidah、poppy_sprite），但人形怪反而**拿起了剑**（点名的东西更容易出现）。
- 第三轮：去掉所有武器词，改成正面写每只用什么攻击（`--attack`，默认 "a body slam with the body parts it
  already has"）：heat_mirage 喷火、jackal_chief 踢腿、jackal_thief 空手出拳、show_marionette 木拳、
  marsh_crane 啄、oil_jar 跳起撞、wind_mouse 头槌——全部正常。
- angry_camel 的蓄力帧手选 `attack_windup_11`（另一张长了翅膀）。被淘汰的帧在各自 `rejected/`。

## 已知限制

- 每个动作只有 3–4 个关键帧（没有中间帧），比 PixelLab 动画（idle 9 / attack 13 帧）跳。
- 少数攻击帧加了元素特效（frozen_pike 冰刺、heat_mirage 火焰），属于技能感，可接受但请审核。
- 生成图能否商用，以 MiniMax H3 模型许可为准，采用前需用户确认；项目规则（新动画用 PixelLab）未改。
