# PixelLab 出图与提示词规则

本项目的新角色、宠物、怪物和动作帧一律用 **PixelLab** 生成（`tools/art-gen/pixellab_gen.py`），不再用 GPT / Codex 生图。
UI 控件仍由 `src/ui/kit.ts` 代码绘制。

密钥只放在环境变量 `PIXELLAB_API_KEY` 里，不写进文件、不打印、不在对话里要。

## 1. 流程总览

| 步 | 做什么 | 产出 |
|---|---|---|
| 1 | 写任务卡（下文 §2），确定 id、用途、尺寸、模板、视角、标志细节 | 任务卡写在提示词文件头部的注释里，或直接告诉用户 |
| 2 | 按 §3 拼静态图提示词，存 `tools/art-gen/prompts/pixellab-<id>.txt` | 提示词文件 |
| 3 | `--balance` 看余额，报预计花费，**先给用户看提示词再生成** | — |
| 4 | `--character` 生成 8 方向角色，看东向（`east.png`）原尺寸和 ×4 放大 | `tools/art-gen/out/pixellab/<id>/` |
| 5 | 用户认可静态图后，按 §4 逐个做动作 | `anim/<动作>/east_NN.png` |
| 6 | 每个动作出对比图 / GIF 给用户审，不满意就改提示词重做（§6） | `production/qa/evidence/<id>/` |
| 7 | `export_pixellab_anim.py` 放进游戏，登记 `design/ASSETS.md` 和 GDD | 静态图、帧表、`src/ui/chars-anim.ts` |

## 2. 任务卡

```text
id:        leaf_star_fox            （小写下划线，和表格里的 id 一致）
用途:      宠物 / 英雄 / 剧情角色 / 怪物 / NPC
尺寸:      128（宠物、怪物）｜ 64–96（小怪、NPC）
模板:      mannequin（人形）｜ cat / dog / bear / horse / lion（四足）
视角:      side（战斗、图鉴）｜ low top-down（地图走动）
标志细节:  尾巴尖金星、头顶叶芽       （动作里必须每帧保留，见 §4）
动作:      idle walk attack cast hit （游戏只认这 5 个名字）
元素/配色: 土系；奶油白 + 焦糖橙 + 青绿领巾
```

## 3. 静态图提示词

### 3.1 结构（按这个顺序写，逗号分隔，一行英文）

```text
<主体一句话>, original design, <体型>, <颜色与材质>, <脸和表情>, <服装/配件>, <标志细节>, <姿势>, <固定风格尾>
```

- **主体一句话**：`cute original <类别> for a kids English learning RPG, a <体型形容> <物种/职业>`。
- **只写看得见的东西**：颜色、形状、数量。不写性格、背景故事、"可爱的感觉"这类画不出来的词。
- **标志细节写具体**：位置 + 形状 + 颜色，例如 `big bushy tail with a glowing golden star at the tip`。这一项会在动作提示词里再次点名。
- **颜色 3–4 个主色**，用常见色名（cream white, caramel orange, teal），不写 hex；PixelLab 对色名更稳。
- **原创**：不出现任何现有游戏、动画的名字或角色；物种用真实动物或泛称（fox cub, slime, little knight）。
- 不要写 `pixel art`、尺寸、`8 directions`，这些由参数决定。

### 3.2 固定风格尾（每条静态图提示词末尾原样粘贴）

```text
chubby chibi proportions, warm storybook colours, dark coffee brown outline, light from top-left, clean readable silhouette, transparent background
```

英雄和人形角色把 `chubby chibi proportions` 换成 `big head chibi proportions, full body`。

### 3.3 各类模板

**宠物 / 四足怪物**（`--template cat|dog|bear|horse|lion --size 128 --view side`）

```text
cute original pet companion for a kids English learning RPG, a small round fluffy <动物> cub on four short legs, <主色> fur, <副色> <部位>, big shiny <颜色> eyes, happy open smile, <头部配件>, <标志细节>, small <颜色> neckerchief, <固定风格尾>
```

**英雄 / 人形**（`--template mannequin --size 128 --view side`）

```text
cute chibi child hero for a kids English learning RPG, original design, young <职业> about 8 years old, <发型发色>, warm smile, <上衣> with <腰带>, <鞋>, holding <武器与发光部位>, idle standing pose, <固定风格尾>
```

**怪物（敌方）**：同宠物模板，把 `happy open smile` 换成 `mischievous grin` 或 `grumpy face`，不画血腥、獠牙特写等吓人元素（玩家是孩子）。

**NPC**：同英雄模板，换成具体身份（`kind old baker with a white apron`），`holding` 换成职业道具。

## 4. 动作

### 4.1 选模式

| 动作 | 模式 | 命令要点 | 大约花费 |
|---|---|---|---|
| idle 待机 | skeleton-v3 + 模板动作 | `--anim-mode skeleton-v3 --anim-template <模板里的 idle>` | ~3 次生成 |
| walk 行走 | skeleton-v3 + 模板动作 | 同上，选 walk 模板 | ~3 次 |
| attack 攻击 | v3 文字动作 | `--anim-action "<提示词>" --frames 10–12` | ~4–5 次 |
| cast 施法 | v3 文字动作 | `--frames 12–14` | ~4–5 次 |
| hit 受击 | v3 文字动作 | `--frames 8–10` | ~4–5 次 |

- **不要用纯 template 模式**：它会丢小细节（星芽狐尾巴上的星星就丢了）。
- 模板名不对时，接口的 422 报错会列出该模板能用的动作名，照着改。
- 服务器会忽略 `animation_name`，同一角色的新动作可能覆盖旧文件夹：每次都传 `--anim-name <新文件夹>`，必要时用 `--fetch-animations <角色id> --group <组id> --anim-name <名字>` 重新下载（免费）。
- v3 动作帧是 160×160，128 的角色居中、四周各留 16 px，比例不变。

### 4.2 动作提示词结构

```text
<夸张的动作描述：预备 → 主动作 → 收尾>, <表情>, <特效位置>; energetic cartoon motion with clear anticipation and follow-through; keep <标志细节> in every frame
```

规则（都来自星芽狐的重做经验）：

1. **写夸张、写三段**：先蓄力（crouches low / leans back），再主动作（springs forward lunging far to the right），最后回到起始姿势（lands and hops back to the starting pose）。动作写小了出来几乎不动。
2. **方向写死**：角色朝右（east），攻击写 `to the right`。
3. **每条都以 `keep <标志细节> in every frame` 结尾**，不然中间帧会丢。
4. **特效不能挡脸**：施法写 `the magic glow appears in front of its mouth / above its head, small, never covering the face`。
5. **受击要看得出疼**：写 `frowning, eyes squeezed, mouth open in an "ouch", knocked back to the left, then recovers`。不要写 `closes its eyes`，会被画成一脸满足。
6. 不写血、伤口、哭，保持儿童向。

### 4.3 动作模板（宠物，角色朝右）

```text
attack: big exaggerated pounce attack: crouches low with ears pinned back and tail raised, springs forward lunging far to the right with front paws stretched out, mouth open, lands and hops back to the starting pose; energetic cartoon motion with clear anticipation and follow-through; keep <标志细节> in every frame

cast:   casts a magic spell: rears up on its hind legs, <标志细节> glows brighter, a small swirl of <元素色> sparkles gathers in front of its mouth and shoots to the right, never covering the face, then settles back down; energetic cartoon motion with clear anticipation and follow-through; keep <标志细节> in every frame

hit:    gets hit from the right: frowning, eyes squeezed, mouth open in an "ouch", ears flat, knocked back to the left with its body squashed, wobbles, then recovers to the starting pose; clear cartoon reaction; keep <标志细节> in every frame
```

英雄把 `ears / tail / paws` 换成 `arms / staff / feet`，攻击写 `swings the <武器> in a big arc to the right`。

## 5. 文件与命名

| 东西 | 位置 |
|---|---|
| 静态图提示词 | `tools/art-gen/prompts/pixellab-<id>.txt` |
| 动作提示词 | `tools/art-gen/prompts/pixellab-<id>-<动作>.txt`（idle/walk 用模板时不用写） |
| 原始输出（不提交） | `tools/art-gen/out/pixellab/<id>/`：`<方向>.png`、`anim/<文件夹>/<方向>_NN.png` |
| 审核图 | `production/qa/evidence/<id>/`：对比图、GIF、游戏截图 |
| 进游戏 | `python tools/art-gen/export_pixellab_anim.py --id <id> --src tools/art-gen/out/pixellab/<id> --rel 0.6 --poses idle=<文件夹>:8,walk=<文件夹>:12,attack=<文件夹>:18,cast=<文件夹>:16,hit=<文件夹>:18` |

## 6. 审核清单（每个静态图和动作都过一遍）

- [ ] 原尺寸和 ×4 最近邻放大各看一次；浅色、深色背景都看。
- [ ] 轮廓清楚，描边是深咖啡色，光从左上来，没有杂色和半透明脏边。
- [ ] 标志细节每一帧都在。
- [ ] 动作幅度够大，能一眼认出是哪个动作；最后一帧回到起始姿势附近。
- [ ] 特效不挡脸；受击表情是"疼"，不是"舒服"。
- [ ] 脚底不漂移（对比图里画一条底线检查）。
- [ ] 和已有角色放在一起比例合适（`--rel`，宠物 0.55–0.8）。
- [ ] 不像任何现有游戏或动画的角色。

不合格就只重做那一个动作：改提示词（加强写得不够的那一段），保存新提示词文件，再生成一次。每次重做前告诉用户预计花费。

## 7. 花费与额度

- 生成前先 `python tools/art-gen/pixellab_gen.py --balance`，并告诉用户这一步大约用几次。
- 角色：`1 + ceil(尺寸² × 8 / 65536)` 次（128 → 3 次）。
- 动作：skeleton-v3 约 3 次，v3 文字动作约 4–5 次。
- 一个完整宠物（静态 + 5 个动作）约 20–25 次；有重做再加。
- 购买套餐、升级订阅都要用户自己操作。
