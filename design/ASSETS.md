# 像素素材库登记

## 使用规则：先找素材，没有再自己画

需要新的图（地图块、道具、怪物、特效、界面、音效、音乐）时，按下面的顺序来：

1. **先查本表里的可用素材库**（A 类优先），看有没有能直接用、或者换个颜色就能用的。
2. **有就复用**：放大时只用整数倍、最近邻采样，并且换成本游戏的调色板，让风格保持统一。在本文件末尾的「已采用素材」里登记，写清来源、许可和用在了哪里。
3. **没有才自己生成**：用 `src/ui/pixel.ts` 里的字符网格画像素图，或者让 emoji 自动像素化。
4. **例外：故事主角和童话伙伴一律手绘**（比如小红帽、外婆、狼和以后每个童话的伙伴），保证独一无二，不和别的游戏撞脸。
5. 任何素材**下载前都要先问用户**，说明文件名、来源和大小。下载后以包里的许可文件为准，网页上的说明可能会变。
6. 不用宝可梦等游戏的知识产权素材，也不用仿制品。

## 装备系统 2.0（2026-11-25）

本次没有新增或下载素材。套装图标沿用装备底子的现有图标，宝石使用本项目既有 emoji 像素化显示；装备品质光效和传说额外粒子由 `src/ui/loot.ts` 代码绘制。新增宝石和装备均为原创中文名与数据，不引入外部美术。

## 像素美术系统审核稿（2026-11-27）

- 「潮径信使」是原创分层审核样例。Codex 内置图像生成工具提供参考图，`tools/art-gen/export_layered_hero.py` 绘制并导出 16 张透明部件帧条、锚点清单和两套造型的审核图至 `public/assets/pixel-art-review/`。提示词保存在 `tools/art-gen/prompts/tidepath-courier.txt`。
- 同目录的 `preview.js` 在审核页按清单叠加帧条，支持切换造型和预览动作。
- 高清审核版由原创参考图整理成 192×216 透明源图，再用 `tools/art-gen/courier_detail.py` 拆层、配色和摆姿。该尺寸与色板专用于细节审核。
- 动作审核版由同一源图导出 28 张透明帧条，每条 25 帧，单帧 224×216。两套服装各有独立的躯干、肩片、上臂袖、前臂袖和袖口。手型、披风和法术特效分层保存。
- 骨骼审核版沿用原创潮径信使的头发、脸部和披风，重绘独立四肢和装备裁片。`tools/art-gen/export_courier_rig.py` 导出 `courier-rig-atlas.png` 、`courier-rig.json` 和 `courier-rig-review.png` 至 `public/assets/pixel-art-review/`。
- 完整裁片审核新增 `courier-anatomy-study.png`、`courier-costume-study.png` 和 `courier-parts-corrections.png`。使用内置 imagegen 以原创潮径信使为参照生成，提示词放在 `tools/art-gen/prompts/`。这些参考图在审核页集中查看。
- `courier_generated_parts.py` 从三张生成图中裁出部件并配准到审核骨骼。出件由 `export_courier_rig.py` 写入 `courier-rig-generated` 图集、JSON 和拆件图。完整头部、无袖衣身和手套使用补绘版本；短剑、基础短裤和脚部沿用原样例。
- `export_spine_skill_demo.py` 把配准裁片交给已安装的 Genielabs Spine Animation AI。输出放在 `public/assets/pixel-art-review/spine-skill/`，包含骨骼 JSON、图集、纹理和官方预览 HTML。沿用潮径信使原有图层。
- 原图版通过 `--reference-image` 读取原始潮径信使 PNG，归一到 192 像素高后裁成 8 个区块，使用技能导出至 `public/assets/pixel-art-review/spine-original/`。原画的头发、头部及其他叠层已合并在源像素里，审核版侧重保持原画及展示动作。
- 同目录的 `color-mask.png` 与 Spine 图集逐像素对齐，`color-palettes.json` 记录六个颜色区域和预设。林间、暮紫同时烘焙为 Spine 的原生皮肤；审核页自定义颜色实时重算图集。
- 原图版的武器槽另有 `courier-short-sword` 裁片，来自项目已有的原创短剑图。原色、林间和暮紫皮肤共用它，灯光蒙版作用于提灯裁片。
- `export_courier_sequence.py` 从原图 Spine 导出采样暮紫信使的短剑动作并绘制像素剑光，在 `public/assets/pixel-art-review/sword-sequence/` 导出透明 PNG、精灵图、时长表和展示用 GIF。

- 原创学徒法师概念图由 Codex 内置图像生成工具生成，经 `tools/art-gen/pixelize.py` 按约 48×64 角色网格、20 色缩成主体 45×66 的像素图。
- 导出位置：`public/assets/hero-customizer-preview/hero.png`。仅由根目录 `pixel-art-system-preview.html` 加载，作为英雄系统展示样例；不替换或覆盖 `public/assets/chars/` 中的现有主角图，不接入正式游戏流程。
- 原始生成图仅保存在本机 `tools/art-gen/out/hero_customizer_preview_raw.png`（`out/` 不进 Git）；无需下载外部素材。
- 完整规格见 `design/pixel-art-system.md`，包括功能 UI 状态与通知、角色部件分层/锚点、英雄换装、剧情表演动作、怪物攻击预警和资产验收规则。角色部分仍待审核；第 4 节 UI 套件已于 2026-11-27 定稿并接入游戏。

## 奶油绘本像素 UI 套件（2026-11-27，先海军蓝后改奶油）

- 按钮、面板、页签、物品槽、开关、复选框、进度条、滚动条、NEW 角标全部由 `src/ui/kit.ts` 用奶油绘本 UI 色板（18 色，见 `design/pixel-art-system.md` 4.3）代码绘制，不用图片，无外部素材。
- 不再使用的图片：`public/assets/hd/frame/` 里的木框羊皮纸九宫格（panel、card、slot、btn_gold、btn_cream）。文件暂时保留，启动时不再加载。
- 以后的 UI 图标 / 特殊边框按 `tools/art-gen/pixel-art-workflow.md`「UI 套件与图标」出图，`pixelize.py --palette ui` 锁定到该色板。

## PixelLab 试用（2026-11-28，未接入游戏）

- 用户注册了 PixelLab（https://www.pixellab.ai）试用账号（40 次生成），API Token 存在本机用户环境变量 `PIXELLAB_API_KEY`，不进 git。
- 脚本 `tools/art-gen/pixellab_gen.py`：`--character` 走 `create-character-v3`（文字生成朝南图再转 8 方向，可继续做骨骼动画，64 px 用 2 次）；不加则走 `create-image-pixflux` 单图（1 次）；`--fetch <id>` 免费重新下载已有角色；`--balance` 查余额。每次出图旁边写同名 `.json` 记录提示词、参数、种子和用量。
- 首个样例：原创学徒小勇者，提示词 `tools/art-gen/prompts/pixellab-hero-test.txt`，种子 101，64×64、侧视角。原图在 `tools/art-gen/out/pixellab/`（不进 git），对比图在 `production/qa/evidence/pixellab-test/`。v3 八方向一致、线条干净；pixflux 单图噪点多，不采用。
- 宠物样例（2026-11-28）：原创星尾叶芽小狐（奶油毛、焦糖耳尖、头顶叶芽、尾尖金星、青色领巾），提示词 `tools/art-gen/prompts/pixellab-pet-test.txt`，`--template cat`（四足骨骼，可做动画），种子 202，128×128、侧视角，用 3 次生成。原图 `tools/art-gen/out/pixellab/pet_test_v3/`，对比图 `production/qa/evidence/pixellab-test/pet-*.png`。尺寸与现有 `chars/` 宠物一致（128×128），8 方向一致。
- 宠物动作（2026-11-28，只做朝东一个方向）：`cat` 骨骼自带的模板只有 idle、walk-4/6/8-frames、running、jump、sitting、eating 等，没有攻击。待机 `--anim-template idle`（8 帧，2 次）、行走 `walk-8-frames`（8 帧，2 次）、攻击用 v3 文字动作 `--anim-action`（8 帧 + 首帧，4 次；画布变成 160×160）。帧在 `tools/art-gen/out/pixellab/pet_test_v3/anim/{idle,walk,attack}/east_NN.png`，预览 `production/qa/evidence/pixellab-test/pet-anim-frames.png` 和 `pet-*.gif`。问题：模板动画会丢细节（待机全程、行走后半段尾尖金星消失）。
- 攻击重做（2026-11-28）：提示词写明蓄力、扑出、张嘴咬、甩出星尾光弧、落地回位，并要求每帧保留尾尖金星，`tools/art-gen/prompts/pixellab-pet-attack.txt`，10 帧 + 首帧，4 次，160×160。帧在 `anim/attack2/`，对比 `production/qa/evidence/pixellab-test/pet-attack-compare.png`、`pet-attack2.gif`。前冲明显、带光弧，采用此版；旧版 `anim/attack/` 留作对照。
- 待机重做（2026-11-28）：同一个 `idle` 模板改用 `--anim-mode skeleton-v3`（在角色自己的骨骼上重画），8 帧，3 次，画布 160×160。尾尖金星每帧都在，配色贴近原图，采用此版。帧在 `anim/idle2/`，对比 `production/qa/evidence/pixellab-test/pet-idle-compare.png`、`pet-idle2.gif`；旧版 `anim/idle/` 留作对照。服务器会忽略 `animation_name`，脚本按 `--anim-name` 命名文件夹。
- 行走重做（2026-11-28）：`walk-8-frames` + `--anim-mode skeleton-v3`，8 帧，3 次，160×160，金星每帧都在，采用此版。帧 `anim/walk2/`，对比 `pet-walk-compare.png`、`pet-walk2.gif`；旧版 `anim/walk/` 留作对照。
- 释放魔法（2026-11-28）：v3 文字动作，提示词 `tools/art-gen/prompts/pixellab-pet-cast.txt`，12 帧 + 首帧，5 次，160×160。尾尖金星闪亮 → 聚能光球 → 向前射出星形魔法弹 → 回位。帧 `anim/cast/`，预览 `pet-cast-frames.png`、`pet-cast.gif`。不足：第 5–8 帧光球盖在脸上，不在嘴前。
- 受击（2026-11-28）：v3 文字动作，提示词 `tools/art-gen/prompts/pixellab-pet-hurt.txt`，8 帧 + 首帧，4 次，160×160。被击中 → 闭眼后仰、白色冲击闪光 → 回位，金星每帧都在。帧 `anim/hurt/`，预览 `pet-hurt-frames.png`、`pet-hurt.gif`。不足：闭眼表情偏“眯眼满足”，痛的感觉弱，后退幅度小（游戏里可叠加抖动和红闪补强）。试用额度剩 7/40。
- **放进游戏（2026-11-28）**：小狐作为新宠物「星芽狐」`leaf_star_fox` 加入（见 GDD §8）。`tools/art-gen/export_pixellab_anim.py` 导出静止图 `public/assets/chars/leaf_star_fox.png`（朝东那张，整体下移 6 px 让脚靠近底边）和动作网格图 `public/assets/chars/anim/leaf_star_fox.png`（1280×1120，49 帧：idle2 / walk2 / attack2 / cast / hurt，每帧同样下移 6 px），并生成 `src/ui/chars-anim.ts`（登记表 `tools/art-gen/pixellab-anim.json`）。游戏截图证据 `production/qa/evidence/pixellab-test/game-*.{jpg,png}`。
- 没有替换 `public/assets/chars/` 里已有的任何图片。生成图能否商用以 PixelLab 使用条款为准，正式采用前由用户确认。

## A 类：CC0（不用署名，可以商用），优先使用

| 素材库 | 链接 | 格子尺寸 | 内容 | 用在哪里 |
|---|---|---|---|---|
| Ninja Adventure（作者 pixel-boy） | https://pixel-boy.itch.io/ninja-adventure-asset-pack | 16×16 | 角色、怪物、地图块、界面、特效、音乐、音效 | **首选**。风格可爱、内容全，适合做地图、怪物、特效、音效和背景音乐 |
| Kenney Tiny Town | https://kenney.nl/assets/tiny-town | 16×16 | 村庄、野外的地图块（约 130 个文件） | 村子和草地地图 |
| Kenney Tiny Dungeon | https://kenney-assets.itch.io/tiny-dungeon | 16×16 | 地牢地图块、武器、道具、角色 | 室内和洞穴、道具图标 |
| Tiny Creatures（作者 Clint Bellanger） | https://clintbellanger.itch.io/tiny-creatures | 16×16 | 怪物和动物，和 Kenney Tiny 系列风格一致 | 补充小动物和怪物 |
| Kenney 全部素材 | https://kenney.nl/assets | 多种 | 大量 CC0 素材，包括界面和音效 | 界面音效、按钮音效 |
| OpenGameArt 上的 CC0 素材 | https://opengameart.org/content/orthogonal-fantasy-32x-rpg-graphics-cc0-or-cc-by 等 | 多为 32×32 | 零散的素材包，质量参差不齐 | 要逐个挑；同时标了 CC-BY 的，选用 CC0 那一份 |
| itch.io 上的 CC0 目录 | https://itch.io/game-assets/assets-cc0 、https://itch.io/c/965867/cc0-assets 、https://itch.io/c/3621170/cc0-tilesets | — | 目录 | 按关键词查找 |

## B 类：要署名或有附加条件，尽量不用

| 素材库 | 链接 | 许可 | 说明 |
|---|---|---|---|
| LPC 角色生成器 | https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator | CC-BY-SA 3.0 / GPL 3.0 | 每位作者都要署名，改过的素材也要用同样的许可公开；画风偏写实，不搭 |
| MinZinn 角色 | https://minzinn.itch.io/free-character-placeholder | CC-BY 4.0 | 32×32 人物，用了要署名作者 |

## C 类：免费版不能商用，不使用

| 素材库 | 链接 | 说明 |
|---|---|---|
| Sprout Lands（作者 Cup Nooble） | https://cupnooble.itch.io/sprout-lands-asset-pack | 免费版只能用于非商业项目；付费高级版（3.99 美元以上）可以商用，但都不能把素材再次分发 |

## 导航目录

- awesome-pixel-art：https://github.com/Siilwyn/awesome-pixel-art （像素画资源清单，包括工具、教程和素材）
- 别人整理的素材链接清单：https://gist.github.com/benfrankel/5332a90d681506292e973eab4efa91e8 （里面有些素材免费但不是 CC0）

## 已下载的素材包

### Ninja Adventure（2026-11-17 下载）

- **位置**：`assets/vendor/ninja-adventure/pack/Ninja Adventure - Asset Pack/`。下载的是 89 MB 的 zip，解压后 109 MB，共 2234 个文件。这只是素材的原始来源，不会被游戏直接加载；要用哪张图，就复制到 `public/assets/` 再登记。
- **许可**：包里的 `LICENSE.txt` 是 CC0 1.0 全文，`README.md` 写明可以商用、不用署名。作者是 Pixel-boy 和 AAA。我们自愿在游戏的制作人员名单里致谢一句。
- **画风**：16×16 的大头 Q 版，粗黑描边，颜色明快。我们自己画的角色是 32×32，所以它的角色放到我们的游戏里会小一号。道具、地图块和特效按 2 倍或 4 倍整数放大都能直接用。

| 目录 | 内容 | 对应我们的需求 | 建议 |
|---|---|---|---|
| `Items/`（约 140 张，16×16） | 食物、药水（LifePot、WaterPot、MilkPot）、金币、宝箱、钥匙、宝石、卷轴、书、工具、武器 | 道具和装备图标，现在多数是 emoji 自动转成的像素图 | **优先替换**：金币、宝箱、钥匙、药水、宝石、卷轴，以及背包里的物品 |
| `Ui/Skill Icon/`（121 张，有可用和不可用两种状态） | 各属性的魔法书（火、冰、雷、风、草、岩、光、暗）、治疗、火球、护盾、攻防提升等 | 技能图标、属性图标 | **优先替换**：技能按钮和属性标签 |
| `FX/`（约 100 个） | 元素特效动画（火焰、冰、雷、水、草、岩、爆炸）、斩击、魔法光环、护盾、粒子（叶子、雨、雪、火花）、投射物（火球、能量球） | 战斗技能特效，现在火球、光束、波浪还是平滑的矢量图形 | **优先替换**：解决「技能特效不是像素风」这个遗留问题 |
| `Actor/Monster/`（约 70 种，包括换色版） | 史莱姆、蘑菇、蝴蝶、猫头鹰、熊、蛇、鼹鼠、蝙蝠、章鱼、灯笼怪、幽灵、骷髅、小龙等，每种有 4 方向走路图和头像 | 以后各区域的野怪 | 新区域的怪物先从这里挑，放大 2 倍，或者以它为底稿重画成 32 格 |
| `Actor/Boss/`（20 只，较大） | 巨型史莱姆、巨蛙、天狗、龙、巨型浣熊等 | 区域头目 | 可以直接用作头目 |
| `Actor/Animal/`（约 25 种） | 猫、狗、鸡、牛、猪、青蛙、马、驴、猴、鹦鹉、浣熊、狮子、野猪 | 第一区的泥巴猪、小鸡皮皮，以及村里的小动物 | 当作村庄里的背景小动物；第一区已经手绘的角色不替换 |
| `Actor/Character/`（约 90 个，16×16，每个有 38×38 头像） | 村民、老爷爷、老奶奶、妇女、男孩、小孩、公主、骑士、武士、各种忍者、商人、和尚等 | 以后区域的 NPC，以及对话头像 | 次要 NPC 直接用，可以用它的头像；故事主角仍然手绘 |
| `Backgrounds/Tilesets/`（19 张） | 草地、自然（树、石头、花）、房屋、室内、地面、水、沙漠、地牢、废墟 | 探索地图、村子、室内，现在是代码画的再像素化 | 以后做格子地图时用；现在的场景暂时不动 |
| `Backgrounds/Animated/` | 花、水面波纹、瀑布、旗子、风车 | 场景里的小动画 | 点缀用 |
| `Ui/`（Dialog、Emote、Receptacle、Theme） | 对话框、选项框、是和否按钮、表情气泡（30 个）、心形血量、木纹界面主题 | 对话框、NPC 头顶的表情 | **表情气泡**可以直接用；对话框和按钮已经由 `kit.ts` 统一画，不替换 |
| `Ui/Font/` | 1 个 TTF 字体和 2 张位图字体 | — | 只有英文字母，不用（字体决定保持圆体） |
| `Audio/`（96 MB） | 41 首音乐（村庄、冒险、战斗、洞穴、梦境、胜利等）、15 段短曲（升级、胜利、失败、发现秘密）、132 个音效（菜单、打击、魔法、跳跃、生物叫声、提示） | 现在的背景音乐和音效都是 `synth.ts` 合成的 | 可以替换成真实音乐和音效。要注意总大小，只挑要用的几首，最好转成体积更小的格式 |

**包里没有、仍然要自己画的**：小红帽、外婆、大灰狼（包里只有鬣狗和狮子）、绵羊（晕晕羊）、各个童话伙伴，以及我们的主角。

## 已采用素材

每用一个素材加一行：素材、来源包、许可、本地路径、用在哪里。代码里的对照表在 `src/ui/packart.ts`：`ICONS` 是表情符号对应的图标，`SHEETS` 是特效图的帧尺寸。只在像素模式下加载，`?px=0` 时不加载。

| 素材 | 来源包 | 许可 | 本地路径 | 用在哪里 |
|---|---|---|---|---|
| 技能图标 13 个（Spell 里的 Fireball、DefenseUpgrade、BookThunder、Explosion、WaterCanon、BookWind、Camouflage、OrbLight、Cut、OrbWater、Mist、OrbDarkness，以及 Job & Action 里的 Sing） | Ninja Adventure | CC0 | `public/assets/na/icon/spell_*.png`、`act_sing.png` | 替换 🔥🛡️⚡💥🌊🌪️🌿✨🍃🫧🌫️🌑🎵，也替换 💧（水属性，和 🫧 共用 OrbWater）：技能卡、技能按钮、属性标签、文字里的图标 |
| 道具图标 17 个（LifePot、Medipack、WaterPot、MilkPot、Rock、Dice 8、Scroll、ScrollPlant、ScrollIce、Coin2 的第一帧、Book、feather、GoldKey、LittleTreasureChest 的第一帧、Bag、Hammer、Nut、MagicWand） | Ninja Adventure | CC0 | `public/assets/na/icon/*.png` | 替换 🧪🍶🔷🥛🪨💠📜📗📘🪙📖🪶🔑🎁🎒🔨🌰🪄：背包、签到、顶部金币和学识积分、锻造 |
| 技能特效 24 套（元素特效：Explosion、Flam、Thunder、Water、Plant、PlantB、Rock；魔法特效：Aura、Spark、Spirit、Shield 蓝色和黄色、Circle 白色和橙色；攻击特效：SlashCurved、SlashDoubleCurved、Claw、ClawDouble、CutX、CircularSlash；烟雾 Smoke；投射物：Fireball、PlantSpike、Rock） | Ninja Adventure | CC0 | `public/assets/na/fx/*.png` | 战斗技能特效，见 `skillfx.ts` 的 `PFX`，按 3–5 倍整数放大 |
| 地图块 6 张（TilesetFloor、TilesetNature、TilesetHouse、TilesetFloorDetail、TilesetWater、TilesetElement） | Ninja Adventure | CC0 | `public/assets/na/tiles/*.png` | 村子、战斗背景、探索场景和室内（`tilemap.ts`）：草地（浅色和深色）、泥土路、池塘、树、枯树、树桩、石堆、小屋、货箱、栅栏、花草、地板 |
| 角色图 48 张（主角 6 个、村民、三只小猪、全部怪物和宠物） | 自己生成：本机 Codex（ChatGPT 账号）出图 + `tools/art-gen/pixelize.py` 像素化 | 自制，原创设计 | `public/assets/chars/*.png`，对照表 `src/ui/chars-hd.ts` | 村子、战斗、剧情、头像里的全部角色（替换 48×48 手绘，见 GDD「AI 出图的角色」） |
| 装备图标 26 张（原来 18 件装备 + 新武器 8 件：木剑、苔石剑、荆棘短刀、夜风短刀、木槌、砖块锤、芦苇弓、稻草弓），2026-11-18 | 自己生成：本机 Codex 出图（以主角图为画风参考）+ `pixelize.py` 切成 48×48、24 色；脚本 `tools/art-gen/gen_items.py` | 自制，原创设计 | `public/assets/equip/<装备 id>.png`，清单 `src/ui/equip-hd.ts` | 背包、身上格子、装备卡、商店、锻造（优先于 `px48-icons.ts` 的手绘图标） |
| 主角拿武器 24 张（6 个形象 × 剑 / 短刀 / 锤 / 弓），2026-11-18 | 自己生成：同上，以每个形象自己的图为参考，只换手里的武器 | 自制，原创设计 | `public/assets/chars/<形象>@<类型>.png`，对照表 `src/ui/chars-hd.ts` | 战斗里按主角身上武器的类型显示 |
| 村民走路帧 28 张（村子里的 14 个村民 × 2 张迈步图），2026-11-18 | 自己生成：本机 Codex 出图（以每个村民自己的原图为参考，只改腿和手臂）+ `pixelize.py` + `export.py` 切成 128×128，头部和站立图对齐；脚本 `tools/art-gen/gen_walk.py` | 自制，原创设计（CC0 包里的走路图是 16×16 小人，和现有村民不是同一个角色） | `public/assets/chars/<村民 id>@walk1.png`、`@walk2.png`，对照表 `src/ui/chars-hd.ts`；对照总图 `production/qa/evidence/2026-11-18-npc-walk.png` | 村子里村民闲逛时的走路动画 |
| 宠物进化形态 11 张（森语兔、雷耳兔、炎尾狐、烈焰狐、日冕狐、浪花蛙、潮音蛙、雷鸣蛙、云翼蛾、风暴蛾、月光蛾），2026-11-18 | 自己生成：本机 Codex 出图（主角图为画风参考，`tools/art-gen/gen.py` 的 CHARS）+ `pixelize.py` + `export.py` 切成 128×128 | 自制，原创设计（先查过 ASSETS 里的 CC0 包，没有合适的宠物进化图） | `public/assets/chars/<宠物 id>.png`，对照表 `src/ui/chars-hd.ts`；对照总图 `production/qa/evidence/2026-11-18-pet-evolutions.png` | 宠物页、进化选择窗、战斗 |
| 怪物宠物和童话伙伴的进化形态 54 张（24 只怪物 + 小红帽、砖砖、金蛋母鸡，各二阶 `<id>_2`、三阶 `<id>_3`，如怒蹄兔 / 岩拳兔、夜啸狼 / 星夜狼王、红帽旅人 / 红帽骑士），2026-11-19 | 自己生成：本机 Codex（ChatGPT 账号）出图，两张参考图：主角图定画风、前一个形态的图定长相（二阶参考初始形态，三阶参考二阶）；`tools/art-gen/gen.py` 的 `EVOS`，`pixelize.py` + `export.py` 切成 128×128 | 自制，原创设计（先查过 ASSETS 里的 CC0 包，没有这些角色的进化图） | `public/assets/chars/<形态 id>.png`，对照表 `src/ui/chars-hd.ts` | 宠物页、图鉴、进化选择窗、孵蛋、战斗 |
| 高清界面美术第一批（2026-11-19）：界面 / 道具 / 技能 / 元素图标约 85 个（96×96）、装备图标 35 个（96×96，替换 48×48）、九宫格边框 5 个（木框大窗、纸卡片、金色按钮、纸按钮、背包格）、背景 11 张（3 个区域 × 剧情 / 战斗 / 村子、世界地图、主角小书房） | 自己生成：本机 Codex（ChatGPT 账号）出图；图标都以确认过的金币图标为画风参考；脚本 `tools/art-gen/gen_hd.py`，导出 `export_hd.py` | 自制，原创设计（先看过 CC0 包：Ninja Adventure 的图标是 16×16、界面主题是橙白配色，清晰度和风格都不够） | `public/assets/hd/icon/`、`hd/frame/`、`hd/bg/`、`public/assets/equip/`，清单 `src/ui/art-hd.ts`；原图 `tools/art-gen/out/hd/` | 全部界面图标、文字里的图标、面板 / 卡片 / 按钮 / 背包格的边框、剧情和菜单背景、战斗背景、村子地图、世界页 |
| 高清美术第二批（2026-11-19）：剧情章节场景图 20 张、探索场景图 11 张（空场景，640×400）、探索物件图标 32 个（96×96） | 自己生成：本机 Codex（ChatGPT 账号）出图，图标以金币图标为画风参考；`tools/art-gen/gen_hd.py` 的 `STORY`、`EXPLORE`、`ICONS`，导出 `export_hd.py` | 自制，原创设计（CC0 包里没有这些童话场景） | `public/assets/hd/bg/story_*.png`、`ex_*.png`，`public/assets/hd/icon/`，清单 `src/ui/art-hd.ts` | 剧情对话画面的背景、探索场景的背景和可以点的物件 |
| 通关动画背景 `clear_xinxin_meadow`（2026-11-23）：外婆的茅草屋、花环、彩虹、林间小路，下半部分空草地 | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_hd.py` 的 `CLEAR`，导出 `export_hd.py` | 自制，原创设计 | `public/assets/hd/bg/clear_xinxin_meadow.png`，清单 `src/ui/art-hd.ts` | 小红帽讲完后的 5 秒过关动画（`src/scenes/Clear.ts`，GDD §10.7） |
| 过场舞台宽背景 3 张（2026-11-23）：`stage_xinxin_meadow_forest`（森林小路、大橡树、野花丛）、`stage_xinxin_meadow_cottage_room`（外婆家一整间屋子：门、床、蓝色衣柜）、`stage_xinxin_meadow_village_green`（村子草地、树桩、栅栏、小山坡） | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_hd.py` 的 `STAGES`，导出 `export_hd.py` 从 3:2 原图中间切一条 2.4:1 的横条，存成 640×267，游戏里放大 3 倍成 1920×800（1.5 屏宽，镜头左右移动） | 自制，原创设计（先看过 CC0 包：Ninja Adventure 只有 16×16 地图块，拼不出这种画风的整幅童话场景） | `public/assets/hd/bg/stage_*.png`，清单 `src/ui/art-hd.ts`；原图 `tools/art-gen/out/hd/bg/stage_*_raw.png` | 小红帽第 3、4 章和皮皮羁绊小剧场的过场动画（`src/ui/stage.ts`，GDD §10.8）。表情气泡现在是代码画的白色小框 + 图标；Ninja Adventure 的 `Ui/Emote`（CC0，30 个）以后可以换上 |
| 过场舞台宽背景又 16 张（2026-11-24）：小红帽 `home_lane`（家门口小路、红信箱）`meadow_path`（草地、小木桥、白桦）；三只小猪 `farm_road`（猪妈妈家、水井、路牌）`straw_house`（稻草人、草房子、草垛）`stick_house`（树枝房、柴堆）`brick_house`（苹果树、砖房）`brick_room`（砖房里：门、壁炉吊锅、饭桌）；杰克 `poor_farm`（破屋、空菜园、旧牛棚、土路）`market`（面包摊、水井、水果摊、帽子摊、大树长椅）`beanstalk_yard`（杰克家、豆藤、栅栏）`beanstalk_climb`（豆藤叶子上、脚下云和农田）`cloud_road`（云路、远处城堡）`giant_kitchen`（大橱柜、烤炉、大桌子、汤锅）`giant_hall`（壁炉、大桌子、大椅子、窗）`harp_room`（楼梯、月亮窗、小桌、警报铃）`happy_farm`（新房子、菜园、树桩、红谷仓、彩虹）；文件名都是 `stage_<区域>_<名字>` | 同上一行（Codex 出图，`gen_hd.py` 的 `STAGES`，`export_hd.py` 导出） | 自制，原创设计 | 同上一行 | 三个故事其余所有章节的过场动画（GDD §10.8「其余章节」） |
| 地宫背景零件 9 张（2026-11-24）：可平铺的石砖墙、石板地（96×96，存成灰度，游戏里按主题染色），拱门（通往楼下的台阶）、石柱、墙上火把、挂旗、水晶簇、发光蘑菇、碎石堆（抠图） | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_dungeon.py`，导出 `export_dungeon.py`（贴图按模型的像素格缩小、转灰度；零件 `pixelize.py` 抠绿底、32 色）。一共约 49 KB | 自制，原创设计（先看过 CC0 包：Kenney Tiny Dungeon 和 Ninja Adventure 的地牢块都是 16×16，和现在的高清画风对不上） | `public/assets/dungeon/*.png`，尺寸表 `src/ui/dungeon-art.ts`；原图 `tools/art-gen/out/dungeon/`；对照图 `production/qa/evidence/dungeon-bg/0_gpt_pieces.png` | 地宫 999 层的战斗背景和地宫页背景：`src/ui/dungeonbg.ts` 用代码拼（墙和地面镜像平铺、零件按层号摆放、6 种主题染色、火光闪烁、水晶发光、浮尘、暗角），不存整张背景图（GDD §5.8） |
| 地宫怪物 300 只（2026-11-24）：第 1–100 层每层 3 只独特怪物（56 种原创生物 × 7 种属性的组合，可爱又有点凶） | 自己生成：本机 Codex（ChatGPT 账号）出图，以主角图为画风参考，提示里要求原创、不像任何现有游戏或动画的怪物；`tools/art-gen/gen_dmon.py`，导出 `export_dmon.py`（`pixelize.py` 抠绿底、128×128、32 色）。约 300 × 15 KB | 自制，原创设计（先看过 CC0 包：没有和现在高清画风一致、数量够 300 只的怪物） | `public/assets/dmon/<id>.png`，列表 `src/ui/dmon-hd.ts`；原图 `tools/art-gen/out/dmon/`；对照图 `production/qa/evidence/dungeon-monsters/` | 地宫战斗和地宫页的怪物卡；只在打开那一层时加载（`pixel.ts` queueDmonArt）；101 层以后同一张图换颜色（GDD §5.8） |
| 许可说明 | Ninja Adventure | CC0 | `public/CREDITS.txt` 里注明作者和 CC0 链接（包里的 `LICENSE.txt` 全文在 `assets/vendor/ninja-adventure/`；2026-11-18 起不再另外复制到 `public/assets/na/`） | 随游戏一起发布，注明出处 |

**金色按钮、纸按钮两个九宫格边框（2026-11-19 起不再使用）**：按钮改成 `kit.ts` 代码画的简洁像素按钮（矮按钮上花边会压字），图片和清单条目保留没删。

**装备拼接边框零件 16 张（2026-11-25）**：普通、套装、橙装、红装四套，每套角、边条、顶上徽记、宝石钉。先看过 CC0 包：Ninja Adventure 的 `Ui/Theme` 是橙白配色，和这种按品质区分的华丽边框对不上，所以照地宫背景的做法自己出图。自己生成：本机 Codex（ChatGPT 账号）出图，`tools/art-gen/gen_frames.py`（每套画一张完整的方框、一个徽记、一颗宝石钉），`export_frames.py` 抠绿底、像素化，把方框切成左上角和一段上边条，一共约 20 KB。自制，原创设计。放在 `public/assets/gear/<套>_<零件>.png`，尺寸表 `src/ui/gear-art.ts`，原图 `tools/art-gen/out/frames/`。用在全部装备界面：`src/ui/gearframe.ts` 用代码把它们拼成任意大小的框（GDD §7.6）。

**装备外观图标约 2000 个（2026-11-25）**：普通防具 1200（4 部位 × 10 级档 × 皮 / 布 / 钢各 10）、武器 150（5 种 × 30）、饰品 30、橙装池 100、红装池 100、90 个系列套装各 5 件 450。先看过 CC0 包：Ninja Adventure 的装备是 16×16，数量也远不够，所以自己出图。自己生成：本机 Codex（ChatGPT 账号）出图，以游戏已有的 6 个装备图标拼成的图为画风参考；`tools/art-gen/gen_looks.py` 每张画 10 个（套装 5 个），共 248 张；`export_looks.py` 切图、像素化成 96 × 96、48 色。自制，原创设计。放在 `public/assets/looks/<名字>.png`（每张一条），清单 `src/core/data/looks.ts`，原图 `tools/art-gen/out/looks/`（不进 git）。用在全部装备图标上（GDD §7.7），只在要显示时加载。现状：185 / 248 张已画并切好（约 1715 个图标，约 14 MB），缺第 4–10 系列的 63 张套装图（GPT 额度用完，待补）。

**魔法宝箱和获得装备特效（2026-11-25）没有用图片**：探索场景的宝箱（关着 / 打开、发光、开箱光柱）和「获得装备！」的光芒、光环都由 `src/ui/loot.ts` 用代码画，装备图沿用已有的装备图标（`equipArt`）。没有新增素材文件。

**魔法宝箱的图（2026-11-26，宝箱关卡，用户觉得代码画的宝箱太丑）**：CC0 包里只有 16×16 的小宝箱（Ninja Adventure）和 96×96 的阿里巴巴物件图标，放在场景正中放大都不好看，所以用 `tools/art-gen/` 的 Codex 出图，不下载新东西，造型自己设计。
- `public/assets/hd/chest/magic_chest.png`（关着）和 `magic_chest_open.png`（打开：盖子掀开，满箱金币宝石，金光和星星冒出来），192×192，48 色，箱子站在底边。樱桃红木板、金包角和金箍、紫色和青色宝石，正面圆形金锁上一颗发光的蓝色星星宝石。
- 打开的那张以关着的那张作参考图，所以是同一个箱子。出图和导出：`python tools/art-gen/gen_chest.py`（原图在 `tools/art-gen/out/hd/chest/`，不进 git）。
- 游戏里 `hdart.ts` 加载（`chest:closed` / `chest:open`），`loot.ts` 的 `chestArt` 用图，开箱时换成打开的图并弹一下；图没加载到时还是用代码画的宝箱。

**界面边框没有用素材包**：看过 `Ui/Theme/Theme Wood`（九宫格面板、按钮、分页标签、背包格），颜色是橙色配白色，和想要的羊皮纸木框差得远，所以面板、按钮、分页标签和背包格都由 `kit.ts`（`woodFrame`）、`common.ts`（菜单标签）和背包界面用代码画。

**职业技能的图标（2026-11-21）**：战士 / 魔法师的 36 个体系技能和 14 个宠物进化技能没有新画图，用表情符号（剑、刀、锤、弓、五种元素）自动转像素，Ninja Adventure 技能图标里有的会自动替换；出招特效用现有的 `fx`（slash、fireball、lightning、wave、gust、crack 等）。职业图标 ⚔️ 战士、🔮 魔法师同样自动转像素。

**宠物新技能的图标（2026-11-19）**：🌑 暗影咬、🌙 夜啸、🌩️ 雷暴 用 emoji 和现有特效（slash、mist、lightning）。宠物表 `art` 列（借图，代码 `borrowArt`，`src/ui/pixel.ts`）现在只是后备：形态有自己的图就用自己的。

**还在用自己画或自动生成的**：新药品（2026-11-18，GDD §5.7）💖 大回复药、💧 魔力水、🍵 清心茶、🔔 复苏铃、🌈 彩虹药水，都是 emoji 自动转像素（没有新画图，以后可换成 Ninja Adventure `Items/` 里的药水图标）；🔹 碎片、⏳ 忘却沙漏、💎 进化石（2026-11-18 新增，emoji 自动转像素）、🧺 篮子、🧁 蛋糕、🐇（手绘）；（💚💙💜🧡 保护宝石已在 2026-11-18 删除）🌸 花开爆裂、🌱 种子、🥚 蛋。装备图标现在用上表的 AI 出图（26 件，手绘 48×48 留作后备）；村子里的 4 栋小屋已改成自己画的 48×48 高清像素（角色现在用上表的 AI 出图，48×48 手绘作为后备）（`px48.ts`、`px48-icons.ts`，见 GDD「高清像素」），地图上的小屋不再用 TilesetHouse 的房子（货箱、篮子、栅栏仍用）。「花开爆裂」「泡泡」两个技能特效仍用原来的画法（已经像素化）。

## 原图不进 git，app 自带全部资源（2026-11-24）

- `tools/art-gen/out/`（Codex 出图的 `*_raw.png` 原图和预览，约 1.3 GB）和 `tools/art-gen/logs/` 只留在本机，
  不进 git（`.gitignore`）。git 里保存的是导出后的游戏用图 `public/assets/`。原图丢了也不影响游戏，
  只是以后要重新导出或重画时得重新出图，所以要自己备份这个文件夹。
- **上 app 的时候，静态资源都打包进 app 里**：`npm run build` 把 `public/` 下的图片、配音、内容表一起放进 `dist/`，
  `npm run cap:sync` 再把 `dist/` 整个复制进 Android 工程。游戏运行时从 app 自己的包里读资源，
  不需要把这些资源部署到服务器上。

## 清理掉的旧资产（2026-11-18）

不影响当前版本，删掉了这些（在 git 里的可以从提交历史找回）：

| 删了什么 | 大小 | 原因 |
|---|---|---|
| `public/assets/spine/` 20 个 Spine 骨骼（monsterspine819 占位素材，无授权），以及 `spines` 表、加载代码、`@esotericsoftware/spine-phaser-v4` 依赖、`tools/content/spine3to4.mjs`、`assets/content-src/spine/TEST-ONLY.md` | 1.1 MB | 这些角色都有 256 高清图并且总是优先，Spine 从不显示，但启动时全部加载 |
| `assets/vendor/rive/`（rive.js、rive.wasm 等） | 2.8 MB | 代码里没有用到 |
| `public/audio/knowledge/` 里 16 条不在 `manifest.json` 的配音 | 0.3 MB | 剧情台词改过后留下的旧录音 |
| `tools/art-gen/out/` 的 `*-256.png`、`*-256@4x.png` 预览、`_test/`、`_sheet.png` | 3.5 MB | 出图时的中间预览；导出只读 `*_raw.png`（全部保留），需要时用 `pixelize.py` 重新生成 |
| `public/assets/na/LICENSE.txt` | — | CC0 全文的副本，署名改写在 `public/CREDITS.txt` |

**第三区《杰克与魔豆》的图（2026-11-18，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些童话角色，所以按用户要求直接用 GPT 出图。角色和怪物 20 张：`jack`、`harp`、`baker`、`peddler`、`jack_mom`、`old_man`、`cow`、`gold_hen`、`lady`、`wife`、`sky_giant`，以及 `field_rat`、`road_goat`、`bean_sprout`、`vine_snake`、`cloud_lamb`、`storm_cloud`、`soup_pot`、`giant_hound`、`guard_goose`，放在 `public/assets/chars/<id>.png`。故事里的「巨人」(`giant`) 和「母鸡」(`hen`) 用 `sky_giant`、`gold_hen` 的同一张图（`export.py` 的 `SAME_AS`）。走路帧 6 张：`jack`、`baker`、`peddler` 各有 `@walk1` 和 `@walk2`；金竖琴是飘着的，所以没画走路帧。装备图标 9 张放在 `public/assets/equip/<id>.png`：`leaf_cap`、`bean_staff`、`vine_vest`、`pod_bow`、`cloud_boots`、`jack_axe`、`cloud_dagger`、`spoon_hammer`、`harp_pendant`。原图在 `tools/art-gen/out/`。杰克妈妈的 id 改成了 `jack_mom`，免得和主角妈妈 `mom` 共用一张图。

**第四区《三只山羊过桥》的图（2026-11-24，故事 004，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：先查了 CC0 包（Ninja Adventure 等），里面没有山羊三兄弟、桥下巨怪这些童话角色，也没有合适的舞台宽图，所以照前三本的做法用 GPT 出图，不下载新东西。
- 角色和怪物 16 张（`public/assets/chars/<id>.png`）：`goat_s`、`goat_m`、`big_goat`、`miller`、`ferryman`、`bird`、`bridge_troll`，以及 `grass_locust`、`river_crab`、`pebble_imp`、`ember_fly`、`spark_hog`、`mist_wisp`、`bridge_bat`、`river_pike`、`stone_ram`。故事里的大角 `goat_b` 和巨怪 `troll` 用 `big_goat`、`bridge_troll` 的同一张图（`export.py` 的 `SAME_AS`）。
- 进化形态 22 张：上面 10 只怪和 `big_goat` 各有 `_2`、`_3`（`gen.py` 的 `EVOS`）。
- 走路帧 8 张：`goat_s`、`goat_m`、`miller`、`ferryman` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件（`public/assets/equip/<id>.png`，48×48 和高清 96×96）：`horn_helm`、`shepherd_staff`、`wool_vest`、`reed_longbow`、`hoof_boots`、`troll_knife`、`river_hammer`、`horn_sword`、`bridge_bell`。
- 高清背景（`public/assets/hd/bg/`）：区域三张 `billy_goats_scenery` / `_battle` / `_village`，章节画 `story_billy_goats_g1` … `g8`，探索场景 `ex_billy_goats_dry_hill` / `river_path` / `bridge_planks` / `under_bridge` / `troll_gate`，结尾画 `clear_billy_goats`，舞台 5 张 `stage_billy_goats_hillside` / `river_path` / `old_bridge` / `under_bridge` / `green_meadow`。
- 探索物件的高清图标 14 个（`public/assets/hd/icon/`）：太阳、落叶、木桥、小船、鱼、鸟窝、芦苇、老鼠、绳子、床、画、灯、头盔、木板。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/goats-batch.sh`。

**第五区《不来梅的城市乐队》的图（2026-11-24，故事 005，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有老驴子、浣熊强盗这些童话角色，也没有合适的舞台宽图，照前几本的做法用 GPT 出图，不下载新东西。
- 角色和怪物 17 张（`public/assets/chars/<id>.png`）：`donkey_bard`、`dog`、`cat`、`rooster`、`old_farmer`、`bread_aunt`、`pot_tinker`、`raccoon_chief`，以及 `sack_mouse`、`straw_scare`、`lantern_moth`、`night_owl`、`wild_boar`、`thunder_drum`、`raccoon_thief`、`brass_horn`、`guard_bear`。故事里的老驴子 `donkey` 和强盗头子 `raccoon_boss` 用 `donkey_bard`、`raccoon_chief` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `donkey_bard` 各有 `_2`、`_3`。
- 走路帧 8 张：`dog`、`cat`、`bread_aunt`、`pot_tinker` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`drum_hat`、`conductor_baton`、`band_coat`、`horn_bow`、`march_boots`、`cat_claw`、`bell_hammer`、`rooster_sword`、`golden_whistle`。
- 高清背景：区域三张 `bremen_band_scenery` / `_battle` / `_village`，章节画 `story_bremen_band_m1` … `m9`，探索场景 `ex_bremen_band_farm_barn` / `village_street` / `night_forest` / `cottage_yard` / `robber_room`，结尾画 `clear_bremen_band`，舞台 7 张 `stage_bremen_band_farm_yard` / `country_road` / `village_fence` / `farm_gate` / `dark_forest` / `robber_cottage` / `cottage_room`。
- 探索物件的高清图标 21 个：马、胡萝卜、水桶、纸箱、月亮、云、松树、狐狸、熊、小路、小木屋、屋顶、旧钥匙、鼓、吉他、油灯、椅子、桌子、蛋糕、袜子、蜡烛（已有同名图的直接沿用）。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/bremen-batch.sh`。

**第六区《阿里巴巴与四十大盗》的图（2026-11-24，故事 006，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些童话角色和沙漠小城舞台，照前几本的做法用 GPT 出图，不下载新东西；造型全部自己设计，不用任何电影或动画的样子。
- 角色和怪物 16 张：`marjana`、`ali`、`kasim`、`spice_granny`、`coppersmith`、`oil_merchant`、`jackal_chief`，以及 `sand_scorpion`、`dust_devil`、`date_monkey`、`sun_lizard`、`gem_beetle`、`angry_camel`、`jackal_thief`、`cave_golem`、`oil_jar`。故事里的首领 `jackal_boss` 用 `jackal_chief` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `marjana` 各有 `_2`、`_3`。
- 走路帧 8 张：`ali`、`marjana`、`spice_granny`、`coppersmith` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`desert_hood`、`chalk_staff`、`merchant_robe`、`palm_bow`、`sand_sandals`、`curved_dagger`、`jar_hammer`、`scimitar`、`sesame_ring`。
- 高清背景：区域三张 `ali_baba_scenery` / `_battle` / `_village`，章节画 `story_ali_baba_a1` … `a10`，探索场景 `ex_ali_baba_treasure_cave` / `town_market` / `town_street` / `jar_yard` / `cave_inside`，结尾画 `clear_ali_baba`，舞台 6 张 `stage_ali_baba_rocky_hill` / `cave_door` / `town_street` / `house_yard` / `feast_hall` / `treasure_cave`。
- 探索物件的高清图标 12 个：宝箱、戒指、弯刀、圆面饼、米饭、骆驼、橄榄、粉笔、陶罐、倒油、银子、罐盖。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/ali-batch.sh`。

**第七区《丑小鸭》的图（2026-11-24，故事 007，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些童话角色和四季湖边舞台，照前几本的做法用 GPT 出图，不下载新东西。
- 角色和怪物 18 张：`little_swan`、`grey_duckling`、`mama_duck`、`cottage_cat`、`cottage_hen`、`cottage_granny`、`beaver_carpenter`、`white_swan`，以及 `pond_frog`、`bully_turkey`、`mud_eel`、`marsh_crane`、`autumn_leaf`、`rain_cloud`、`frost_fox`、`big_hound`、`frozen_pike`、`blizzard_spirit`。故事里的 `young_swan`、`farm_turkey`、`snow_boss` 用 `little_swan`、`bully_turkey`、`blizzard_spirit` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `little_swan` 各有 `_2`、`_3`。
- 走路帧 8 张：`mama_duck`、`cottage_cat`、`cottage_granny`、`beaver_carpenter` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`feather_cap`、`reed_wand`、`down_vest`、`swan_bow`、`pond_boots`、`ice_dagger`、`frost_hammer`、`north_sword`、`swan_charm`。
- 高清背景：区域三张 `ugly_duckling_scenery` / `_battle` / `_village`，章节画 `story_ugly_duckling_d1` … `d9`，探索场景 `ex_ugly_duckling_pond_nest` / `night_reeds` / `old_cottage` / `frozen_lake` / `snow_field`，结尾画 `clear_ugly_duckling`，舞台 9 张 `stage_ugly_duckling_pond_nest` / `duck_farm` / `night_reeds` / `marsh` / `old_cottage` / `autumn_lake` / `frozen_lake` / `snow_field` / `spring_lake`。
- 探索物件的高清图标 11 个：青蛙、猫头鹰、围巾、茶杯、毛线、灰猫、雪人、冰块、雪花、郁金香、玉米。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/duck-batch.sh`。

**第八区《后羿射日》的图（2026-11-24，故事 008，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些神话角色和古代中国村子舞台，照前几本的做法用 GPT 出图，不下载新东西；造型自己设计（简单的古代中国衣服）。
- 角色和怪物 16 张：`jade_rabbit`、`houyi`、`change_e`、`herb_auntie`、`bow_smith`、`mountain_sage`、`big_sun`，以及 `cinder_sprite`、`crack_turtle`、`dust_mole`、`heat_mirage`、`flame_bird`、`storm_ox`、`thirst_bat`、`kunlun_tiger`、`gold_crow`。故事里的 `sun_boy`、`moon_rabbit` 用 `big_sun`、`jade_rabbit` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `jade_rabbit` 各有 `_2`、`_3`。
- 走路帧 8 张：`houyi`、`change_e`、`herb_auntie`、`bow_smith` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`sun_hat`、`moon_staff`、`cloud_robe`、`red_bow`、`star_shoes`、`jade_knife`、`sky_hammer`、`sunset_sword`、`moon_pendant`。
- 高清背景：区域三张 `houyi_suns_scenery` / `_battle` / `_village`，章节画 `story_houyi_suns_h1` … `h9`，探索场景 `ex_houyi_suns_dry_village` / `kunlun_path` / `star_sky` / `dry_field` / `mountain_top`，结尾画 `clear_houyi_suns`，舞台 7 张 `stage_houyi_suns_dry_village` / `houyi_home` / `kunlun_path` / `sun_hill` / `dry_field` / `mountain_top` / `moon_yard`。
- 探索物件的高清图标 9 个：陶杯、团扇、老虎、高山、小河、落日、满月、兔子、月饼（已有同名图的直接沿用）。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/houyi-batch.sh`。

**第九区《木偶奇遇记》的图（2026-11-24，故事 009，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些童话角色，照前几本的做法用 GPT 出图，不下载新东西；造型照 1883 年原书（面包皮帽子、花纸外衣），不用任何电影或动画的样子。
- 角色和怪物 19 张：`talking_cricket`、`pinocchio`、`geppetto`、`fairy_snail`、`toy_maker`、`blue_fairy`、`liar_fox`、`liar_cat`、`real_boy`、`great_shark`，以及 `wood_termite`、`ink_blot`、`coin_magpie`、`wind_mouse`、`candy_imp`、`sea_crab`、`jelly_glow`、`show_marionette`、`candy_coach`。故事里的 `cricket_friend`、`shark_boss` 用 `talking_cricket`、`great_shark` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `talking_cricket` 各有 `_2`、`_3`。
- 走路帧 8 张：`pinocchio`、`geppetto`、`fairy_snail`、`toy_maker` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`school_cap`、`pencil_wand`、`paper_coat`、`chestnut_bow`、`wooden_shoes`、`carving_knife`、`mallet_hammer`、`cricket_sword`、`truth_badge`。
- 高清背景：区域三张 `pinocchio_scenery` / `_battle` / `_village`，章节画 `story_pinocchio_p1` … `p10`，探索场景 `ex_pinocchio_wood_shop` / `miracle_field` / `fairy_house` / `sea_shore` / `shark_belly`，结尾画 `clear_pinocchio`，舞台 8 张 `stage_pinocchio_wood_shop` / `puppet_theater` / `miracle_field` / `forest_path` / `fairy_house` / `toyland` / `sea_shore` / `shark_belly`。
- 探索物件的高清图标 7 个：糖、蜗牛、帆船、贝壳、旧帽子、瓶子、驴耳朵。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/pino-batch.sh`。

**第十区《绿野仙踪》的图（2026-11-24，故事 010，用 `tools/art-gen/` 的 Codex 出图，和其他角色同一画风）**：CC0 包里没有这些童话角色，照前几本的做法用 GPT 出图，不下载新东西；造型照 1900 年原书：多萝西穿**银鞋子**、蓝白格子裙，西方女巫只有一只眼、皮肤是普通颜色、拿伞，不用 1939 年电影或任何动画的样子（没有红宝石鞋、没有绿皮肤女巫）。
- 角色和怪物 20 张：`cowardly_lion`、`dorothy`、`toto`、`straw_man`、`tin_man`、`north_witch`、`south_witch`、`oz_wizard`、`munchkin_cook`、`gate_guard`、`west_witch`，以及 `tornado_imp`、`field_crow`、`poppy_sprite`、`grey_wolf`、`black_bee`、`river_sprite`、`fighting_tree`、`kalidah`、`winged_monkey`。故事里的 `lion_friend`、`witch_boss` 用 `cowardly_lion`、`west_witch` 的同一张图（`SAME_AS`）。
- 进化形态 22 张：10 只怪和 `cowardly_lion` 各有 `_2`、`_3`。
- 走路帧 10 张：`dorothy`、`straw_man`、`tin_man`、`munchkin_cook`、`gate_guard` 各有 `@walk1` / `@walk2`。
- 装备图标 9 件：`munchkin_hat`、`emerald_wand`、`gingham_dress`、`straw_staff`、`silver_shoes`、`tin_axe`、`oil_hammer`、`lion_sword`、`golden_cap`。
- 高清背景：区域三张 `wizard_oz_scenery` / `_battle` / `_village`，章节画 `story_wizard_oz_z1` … `z12`，探索场景 `ex_wizard_oz_kansas_farm` / `corn_field` / `yellow_road` / `emerald_city` / `witch_castle`，结尾画 `clear_wizard_oz`，舞台 9 张 `stage_wizard_oz_kansas_farm` / `munchkin_land` / `corn_field` / `yellow_road` / `poppy_field` / `emerald_city` / `throne_room` / `west_land` / `witch_castle`（出图前先用占位图）。
- 探索物件和道具的高清图标 18 个：龙卷风、红心、脚、国王、油罐、黄砖、猴子、脑子、王冠、腿、热气球、盆栽、小黑狗、银鞋子、宝宝、农夫、雨云、风。
- 原图在 `tools/art-gen/out/`，出图批处理 `tools/art-gen/oz-batch.sh`；第六到第十本第一次出图时 Codex 图片额度用完，很多图没画出来，`tools/art-gen/redo-books.sh` 把五本的批处理重跑一遍（已经画好的会跳过）再导出（2026-11-24 22:05 起重画，一轮补齐，五本没有缺图）。之后逐张核对了朝向：往左看的人物、怪物和进化形态都记在 `export.py` 的 FACES_LEFT（date_monkey、great_shark、ali、houyi 往右看，不在里面：两次核对对比过，ali 和 houyi 看走路帧往右迈；frozen_pike_3、spark_hog_3、wind_mouse_2、wind_mouse_3 也往右看），`tests/unit/story-stage-actors.test.ts` 钉住了这些朝向。对照图 `production/qa/evidence/story-qa-fixes/dispute_*.png`。

**迷雾森林删除后暂时不用的图（2026-11-18，故事 001）**：区域删了，图先留着（以后的童话区域可以拿来用）：村民蘑蘑 `momo`、护林员阿杉 `ranger`、木匠爷爷 `tinker`（含 `@walk1/@walk2` 走路帧），怪物雾蘑菇 `mist_shroom`、火蝙蝠 `ember_bat`、溪水獭 `river_otter`、石壳龟 `stone_turtle`、雷羽枭 `storm_owl`、影子熊 `shadow_cub`、回声树精 `echo_treant`（都在 `public/assets/chars/`）。森林的 7 件装备图标仍在用（装备搬到了三只小猪）。

## 学习内容数据和配音（2026-11-17 下载）

原始文件放在项目根目录的 `assets/raw-data/`（约 200MB，解压后），**不随游戏发布**。导入工具 `tools/content/import-bank.mjs` 只读取它们，把选中的词和句子写进 `assets/content-src/knowledge/bank-ecdict.xlsx`。署名写在 `public/CREDITS.txt`（随游戏发布）和学习页底部一行。

| 数据 | 来源 | 许可 | 文件 | 用在哪里 |
|---|---|---|---|---|
| ECDICT 英汉词典 | https://github.com/skywind3000/ECDICT | MIT（`assets/raw-data/ECDICT-LICENSE`） | `ecdict.csv` | 单词、简短中文释义（会缩短）、考试标签（中考 / 高考 / 四级 / 六级 / 雅思）、词频排名、不规则变形 |
| Tatoeba 例句 | https://tatoeba.org （downloads.tatoeba.org/exports/per_language） | CC BY 2.0 FR，**要署名** | `eng_sentences.tsv`、`cmn_sentences.tsv`、`eng-cmn_links.tsv` | 单词例句和句型题（英文和中文原样使用）；句子 id 保留为 `s:t<Tatoeba 编号>` |
| Kokoro-82M 语音模型 + 配音 af_heart、am_michael、af_bella、am_adam、bf_emma、af_sarah | https://huggingface.co/hexgrad/Kokoro-82M | Apache-2.0 | 本机 Hugging Face 缓存 | `tools/gen_audio.py` 生成全部英文语音（环境 `~/.venvs/milo-tts` 装的是显卡版 PyTorch 2.14.1+cu130，BSD-3-Clause，2026-11-17 安装；每分钟约 600 条） |

导入时的筛选（适合孩子）：去掉粗俗、色情、毒品类单词；例句去掉涉及暴力、死亡、烟酒、宗教、政治、犯罪等内容的句子；只用简体中文翻译；句中不能有人名；例句的中文要和单词释义有相同的字（过滤翻译不对应的句子）。

---
最后核对日期：2026-11-17（Ninja Adventure、ECDICT 已按下载包里的许可文件核实；Tatoeba 和 Kokoro 的许可根据官网说明；其他素材库的许可只根据网页说明）
