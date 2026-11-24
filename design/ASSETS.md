# 像素素材库登记

## 使用规则：先找素材，没有再自己画

需要新的图（地图块、道具、怪物、特效、界面、音效、音乐）时，按下面的顺序来：

1. **先查本表里的可用素材库**（A 类优先），看有没有能直接用、或者换个颜色就能用的。
2. **有就复用**：放大时只用整数倍、最近邻采样，并且换成本游戏的调色板，让风格保持统一。在本文件末尾的「已采用素材」里登记，写清来源、许可和用在了哪里。
3. **没有才自己生成**：用 `src/ui/pixel.ts` 里的字符网格画像素图，或者让 emoji 自动像素化。
4. **例外：故事主角和童话伙伴一律手绘**（比如小红帽、外婆、狼和以后每个童话的伙伴），保证独一无二，不和别的游戏撞脸。
5. 任何素材**下载前都要先问用户**，说明文件名、来源和大小。下载后以包里的许可文件为准，网页上的说明可能会变。
6. 不用宝可梦等游戏的知识产权素材，也不用仿制品。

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
| 许可说明 | Ninja Adventure | CC0 | `public/CREDITS.txt` 里注明作者和 CC0 链接（包里的 `LICENSE.txt` 全文在 `assets/vendor/ninja-adventure/`；2026-11-18 起不再另外复制到 `public/assets/na/`） | 随游戏一起发布，注明出处 |

**金色按钮、纸按钮两个九宫格边框（2026-11-19 起不再使用）**：按钮改成 `kit.ts` 代码画的简洁像素按钮（矮按钮上花边会压字），图片和清单条目保留没删。

**界面边框没有用素材包**：看过 `Ui/Theme/Theme Wood`（九宫格面板、按钮、分页标签、背包格），颜色是橙色配白色，和想要的羊皮纸木框差得远，所以面板、按钮、分页标签和背包格都由 `kit.ts`（`woodFrame`）、`common.ts`（菜单标签）和背包界面用代码画。

**职业技能的图标（2026-11-21）**：战士 / 魔法师的 36 个体系技能和 14 个宠物进化技能没有新画图，用表情符号（剑、刀、锤、弓、五种元素）自动转像素，Ninja Adventure 技能图标里有的会自动替换；出招特效用现有的 `fx`（slash、fireball、lightning、wave、gust、crack 等）。职业图标 ⚔️ 战士、🔮 魔法师同样自动转像素。

**宠物新技能的图标（2026-11-19）**：🌑 暗影咬、🌙 夜啸、🌩️ 雷暴 用 emoji 和现有特效（slash、mist、lightning）。宠物表 `art` 列（借图，代码 `borrowArt`，`src/ui/pixel.ts`）现在只是后备：形态有自己的图就用自己的。

**还在用自己画或自动生成的**：新药品（2026-11-18，GDD §5.7）💖 大回复药、💧 魔力水、🍵 清心茶、🔔 复苏铃、🌈 彩虹药水，都是 emoji 自动转像素（没有新画图，以后可换成 Ninja Adventure `Items/` 里的药水图标）；🔹 碎片、⏳ 忘却沙漏、💎 进化石（2026-11-18 新增，emoji 自动转像素）、🧺 篮子、🧁 蛋糕、🐇（手绘）；（💚💙💜🧡 保护宝石已在 2026-11-18 删除）🌸 花开爆裂、🌱 种子、🥚 蛋。装备图标现在用上表的 AI 出图（26 件，手绘 48×48 留作后备）；村子里的 4 栋小屋已改成自己画的 48×48 高清像素（角色现在用上表的 AI 出图，48×48 手绘作为后备）（`px48.ts`、`px48-icons.ts`，见 GDD「高清像素」），地图上的小屋不再用 TilesetHouse 的房子（货箱、篮子、栅栏仍用）。「花开爆裂」「泡泡」两个技能特效仍用原来的画法（已经像素化）。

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
