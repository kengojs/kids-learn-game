# 技能图标和逐个技能的特效（2026-12-12，2026-12-13 加细节）

## 图标

- 154 个技能各一张像素图标，`public/assets/skills/<id>.png`，由 `tools/art-gen/gen_skill_icons.py` 用局域网 tela 服务（MiniMax H3）生成。
- 每张：文生图 1024（实测 4.5–6.0 秒/张，串行不并发，153 张约 13 分钟）→ 按图形长边吸附成 **64 格**（每格 4 个文件像素）→ 256×256 透明画布。
- 提示词 = 该技能一句主体描述（`SUBJECTS`）+ 统一风格句（`STYLE`）+ **细节句（`DETAIL`：周围少量同类小元素）** + 尺寸句（`SIZE`）。2026-12-13 用户要求「要更多细节，不是把图做大」，因此加密到 64 格并在模板里加小元素；显示尺寸（按钮 26px / 技能卡 44px）保持不变，平滑缩放。
- 全部提示词：`tools/art-gen/prompts/skill-icons.txt`。原图和 `.json` 记录在 `tools/art-gen/out/comfyui/skillicons/<id>/`（不进 git）。
- 审核图：
  - `skill-icons-154.png`：154 张的编号总览（11 列）。
  - `skill-icons-26px.png`：按战斗按钮里的实际大小（26px）铺开看，确认小尺寸下还能认出。
- 重做某一张：`python tools/art-gen/gen_skill_icons.py --ids <id> --force --seed 407`，然后 `--manifest` 和 `--sheet`。
- 名单：脚本写 `src/ui/skill-icons.ts`（含 `SKILL_ICON_CELLS`），游戏 `hdart.ts` 按名单加载为 `ski:<id>`。

## 特效

- 每个技能一条配置在 `src/ui/skillfx-spec.ts`（组合 50 种、配色、专属符号、强度；`all` 技能另有 12 种大场景之一），渲染在 `src/ui/skillfx.ts` 的 `MOTIF` / `SCENE_FX` / `playSpec`。
- 预览：`npm run dev` 后打开 `/fxlab.html`，选「技能」下拉里的任意 id（勾「全体」「打队友」看大场景和友方版），或控制台 `fxlab.playSkill('m_fire3', 3, 'fire')` / `fxlab.snapSkill(...)`。
- 校验：`tests/unit/skill-fx-unique.test.ts`（154 条配置齐全、没有两个技能外观相同、全体必有场景而其他没有、motif/场景都在名单里）、`tests/unit/skill-icons.test.ts`（154 张图存在、128×128、名单与技能表一致）。
- 还没有的是「战斗里实际打一场」的截图：本会话按项目规则没有启动开发服务器，需要人开 `fxlab.html` 或打一场看一下。
