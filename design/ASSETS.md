# 像素素材库登记

## 使用规则

1. **新图用局域网 tela 服务生成**（2026-12-12 起，用户定）：角色、宠物、怪物、动作帧、绘本插图和过场图都用 `tools/art-gen/comfyui_gen.py`（MiniMax H3，`http://100.116.191.63:8765`），按 `tools/art-gen/tela-workflow.md` 写提示词、出图和审核；**PixelLab 弃用**，不再生成新图，已有的 PixelLab 图和动画留在游戏里。小图标、地图块可以继续用 `src/ui/pixel.ts` 的字符网格画。不用 GPT / Codex / ChatGPT 生图（绘本插图原来的 ChatGPT 例外也取消，2026-12-12 用户定）。
2. **故事主角和童话伙伴要独一无二**（比如小红帽、外婆、狼和以后每个童话的伙伴）：提示词写清原创特征，并逐一检查不和别的游戏撞脸。
3. 每用一个新素材，在本文件末尾的「已采用素材」里登记，写清来源、许可和用在了哪里。
4. 任何素材**下载前都要先问用户**，说明文件名、来源和大小。下载后以包里的许可文件为准，网页上的说明可能会变。
5. 不用宝可梦等游戏的知识产权素材，也不用仿制品。

## 装备系统 2.0（2026-11-25）

2026-12-15 新增法暴连方向线，复用装备卡与元素套装纹章。前期装备主属性曲线、属性上限、洗练池和方向线由 tools/content/patch-1215-dual-rates.mjs 写入 common.xlsx。

2026-12-15 装备 3.1 沿用现有装备图、品质框和套装纹章。收藏及待选洗练用星标与洗练石标识。装备详情按来源逐条着色，洗练行用紫色，重复属性仅在最后一行显示合计差值。属性行内的增减箭头、套装图鉴和整理页使用现有 UI 组件。草环、雷鸣靴、月影戒沿用原图及战斗表现，无新增图片或音频。数据由 tools/content/patch-1215-gear31.mjs 更新 common.xlsx。

2026-12-14 装备 3.0 第 5 步：11 套套装词条的纹章暂用 emoji（🗡️🌪️💥🔥💧🍃⚡🌿🛡️🔨🌙），10 件新传说沿用现有装备底子的图标，没有新增或下载素材；纹章和传说外观在第 6 步用 tela 出图。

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

## PixelLab 战斗动作和特效（2026-12-03，试做已进游戏）

- 用户已买 PixelLab 套餐 Tier 1 Pixel Apprentice（2000 次生成）。试做共用 **57 次**；之后重做三处毛病（主角施法、主角受击、暴躁兔待机）用 18 次；主角其他 9 个造型实际用 297 次（含断网时失败但已扣的约 18 次）；换长剑 / 双短刀 / 长弓和修毛病又用 242 次（见下），剩 **1386**。
- 用 `pixellab_gen.py --animate-image` 把游戏里现有的静止图垫到 192×192 做动作（外观不变，静止图不改动），特效用 `--vfx`（lite）。
- 实际花费：192 画布上 8 帧动作 5 次、10 帧 6 次、12 帧 7 次；特效每个 1 次。
- **暴躁兔 `angry_bunny`**：idle 8 帧、attack 12 帧（第 7 帧出拳火花）、hit 10 帧、die 10 帧（晕倒趴下），共 24 次。提示词 `tools/art-gen/prompts/pixellab-angry_bunny-*.txt`。待机 2026-12-03 重做（帧 `anim/idle2/`，5 次）：每帧都保持同一个朝向，原来那版中途会转成侧身。
- **主角法杖造型 `hero`**：idle 8 帧、attack 12 帧（杖头第 8 帧打中）、cast 12 帧（第 5 帧放出）、hit 10 帧、die 10 帧（跌坐），共 31 次。提示词 `pixellab-hero-*.txt`。2026-12-03 重做施法（`anim/cast2/`，7 次：法杖向右平伸，光只在杖头，脸每帧都露着）和受击（`anim/hit2/`，6 次：大声喊疼、后仰、胸前冒白色小星星），原来那版施法的光挡住了脸、受击幅度太小。新旧对比图 `production/qa/evidence/pixellab-battle/redo-*.png`。不足：没有 walk（地图上走路用待机帧快放代替）。法杖造型是用原来朝左的静止图做的，待机时稍微朝左看（其他造型都先翻成朝右再做）。
- **主角其他 9 个造型（2026-12-03）**：男孩 `hero@sword` / `@blade` / `@hammer` / `@bow`，女孩 `hero:avatar_02`（法杖）和它的 4 种武器。每个 idle 8 帧、attack 12 帧、cast 12 帧、hit 10 帧、die 10 帧，约 31 次。做之前先把静止图左右翻成朝右（`tools/art-gen/gen_hero_looks.sh`，翻好的图在 `out/pixellab/<造型>/still-east.png`），导出时 `public/assets/chars/<造型文件>.png` 换成这张朝右的图。提示词 `tools/art-gen/prompts/pixellab-<造型>-<动作>.txt`（`hero_avatar_02` 写作文件名），沿用重做验证过的写法；攻击按武器分：剑大弧斜砍、短刀连划、锤举过头砸下、弓拉弦射箭（每个造型的出手帧写在 `pixellab-anim.json`）。审核图 `production/qa/evidence/pixellab-battle/look-<造型>.png`。（第一版的毛病已在下一条修掉。）
- **朝向修正和芽芽兔（2026-12-03，用户反馈）**：水洼蛙、雷角牛、小灰狼原来按「正面」没翻，结果在战场上背对主角；不重新生成，改用它们已有的朝西帧导出（`export_pixellab_anim.py --dir west`，`chars-anim.ts` 里记 `left: true`，游戏按朝左的图处理，敌人那边就面向主角）。宠物芽芽兔原来没有动作帧，重新生成：先把静止图翻成朝右（宠物不翻转，要面向敌人），idle / attack / cast / hit / die 5 个动作共 31 次，剩 **1151**。战斗截图 `production/qa/evidence/monster-anim/battle-ridge-all-at-once-red-blue-bars.png`（三只怪一起出场、红血条蓝魔力条）、`battle-mud-frog-faces-hero.png`、`battle-den-wolves-face-hero.png`。教训：`chars-hd.ts` 的朝左标记和「正面」判断都不可靠，每张静止图都要先看一眼再决定翻不翻。
- **怪物：小红帽 8 个（2026-12-03，用户选「前 3 个区域先做」，共 24 个怪物约 576 次）**：暴躁兔（重做全部动作）、迷糊羊、火尾狐、水洼蛙、泥巴猪、雷角牛、小灰狼、大灰狼，每个 idle 8 帧、attack 12 帧、hit 10 帧、die 10 帧，约 24 次，共 192 次，加水洼蛙重做待机和攻击 12 次（第一次水滴中途消失、攻击没跳回原地），剩 **1182**。朝左的静止图（兔、羊、狐、两只狼）先翻成朝右，正面的（蛙、猪、牛）不翻（`gen_hero_looks.sh` 里写 `<id>:noflip`），导出时游戏静止图换成 `out/pixellab/<id>/still-east.png`。提示词 `tools/art-gen/prompts/pixellab-<id>-<动作>.txt`（由同一套四句模板写成：待机循环、攻击后回到原位、从右边挨打往左退、晕倒倒地不动）。逐帧审核图 `production/qa/evidence/monster-anim/frames-xinxin-{1,2}.png`，战斗截图 `battle-fox-pounce.jpg`、`battle-sheep-ram.jpg`（怪物面向主角扑过去）。旧的暴躁兔帧在 `out/pixellab/angry_bunny/anim_old/`。三只小猪、杰克与魔豆 16 个怪物的提示词已写好（约 384 次），等这批验收。
- **怪物：三只小猪 6 个、杰克与魔豆 10 个（2026-12-04）**：风滚草、竹节虫、呼呼小狼、小偷鸦、暴躁蜂、Boss 呼呼大狼；偷菜鼠、路边羊、魔豆苗、藤蛇、云朵羊、乌云、汤锅、巨人猎犬、守门鹅、Boss 天空巨人。每个 idle 8 帧、attack 12 帧、hit 10 帧、die 10 帧（24 次），两个 Boss 另加 **cast 12 帧**（7 次，前爪拍地 / 跺脚双拳砸地，不画光；Boss 的群体技能播施法动作），共 398 次。正面或已朝右的不翻（风滚草、魔豆苗、乌云、汤锅、守门鹅，`:noflip`），其余先翻成朝右，导出时游戏静止图换成 `out/pixellab/<id>/still-east.png`。提示词 `tools/art-gen/prompts/pixellab-<id>-<动作>.txt`；出手帧写在 `pixellab-anim.json`。逐帧审核图 `production/qa/evidence/monster-anim/frames-{pigs-1,pigs-2,jack-1,jack-2,jack-3}.png`。审核后重做 3 个（18 次，新帧在 `anim/<动作>2/`，对比 `redo-sky_giant-guard_goose.png`）：天空巨人施法（第一版第 6、7 帧整个人被闪光吞掉）、天空巨人晕倒（第一版一直站着没倒）、守门鹅待机（第一版中途收起翅膀、循环接不上）。小偷鸦受击帧里飞出的红色碎片像血，用脚本擦掉（不花次数，原帧 `out/pixellab/thief_crow/anim_old/hit/`）。剩 **735**。**修小毛病（2026-12-04，用户要求，30 次，剩 705）**：呼呼大狼待机（`anim/idle2/`，第一版中途从趴伏站直）、路边羊待机（`idle2/`，第一版抬前身转正面）——提示词写明腿、身体、头每帧保持第一帧的姿势和高度；汤锅晕倒（`die2/`，火灭、汤没了、冒烟；仍然没翻倒，但看得出被打败）；天空巨人施法第三版（`cast3/`，一直朝右、最后一帧回到起始姿势，跺脚时冒白色云团）；第一章 Boss 大灰狼补施法（`faded_wolf/anim/cast/`，12 帧，双爪举起再砸地，第 7 帧整个人被白光吞掉，用第 6 帧替换，原帧 `anim_old/cast/`）。对比图 `redo-minor-fixes.png`。测试 `tests/unit/pixellab-anim.test.ts` 检查前三章每个怪物都有 4 个动作、每章 Boss 都有施法。
- **怪物：三只山羊过桥 10 个、不来梅的城市乐队 10 个（2026-12-05，用户同意先做第 4、5 章）**：秃草蝗、河边大螃蟹、滚石精、火萤虫、电刺猬、河雾精、桥洞蝙蝠、大嘴狗鱼、石头公羊、Boss 桥下巨怪；粮袋鼠、稻草人精、灯笼蛾、夜猫子鸮、林中野猪、雷鼓精、浣熊小贼、铜号怪、守门黑熊、Boss 浣熊强盗头子。每个 idle 8 帧、attack 12 帧、hit 10 帧、die 10 帧，两个 Boss 另加 cast 12 帧（巨怪用法杖砸地、浣熊头子举起赃物袋砸地，不画光），共 494 次，剩 **211**。朝左的先翻成朝右（秃草蝗、火萤虫、电刺猬、大嘴狗鱼、桥下巨怪、粮袋鼠、林中野猪、浣熊小贼、铜号怪、浣熊头子），正面或已朝右的不翻（`:noflip`）。提示词由 `pixellab-<id>-<动作>.txt` 同一套模板写成；出手帧写在 `pixellab-anim.json`。逐帧审核图 `production/qa/evidence/monster-anim/frames-{goats-1,goats-2,bremen-1,bremen-2}.png`。审核意见：17 个直接可用；河边大螃蟹晕倒（最后一帧还站着）、雷鼓精晕倒（没倒下，只是鼓槌掉了）、大嘴狗鱼攻击（几乎不往前冲，水花中途消失）用户同意后重做（19 次，剩 **192**，新帧在 `anim/die2/`、`anim/attack2/`，对比 `redo-ch45.png`）：螃蟹、雷鼓精晕倒改成翻倒后一直躺着不动（提示词写明「最后四帧躺着不动、不再站起来」）；狗鱼攻击改成水花留在原地、身体伸直跳出去咬（出手第 8 帧），最后一帧还是平躺的，攻击完会跳回待机姿势。第 6–10 章（50 个怪物，约 1240 次）余额不够，要先续费。测试 `tests/unit/pixellab-anim.test.ts` 改成检查前五章。
- **换武器和修毛病（2026-12-03，用户要求）**：剑改成**长剑**（剑身约长一倍，高过头顶），短刀改成**双手各一把短刀**，弓改成**长弓**（从头顶到膝盖）。做法：用 PixelLab「改图」`pixellab_gen.py --edit-image`（edit-image-pixen，每张 1 次）在现有静止图上只换武器，人不变，提示词 `tools/art-gen/prompts/pixellab-edit-{sword,blade,bow}.txt`，男孩女孩共 6 张（6 次），对比图 `production/qa/evidence/hero-looks/weapon-edits-before-after.png`；再用改好的图重做这 6 个造型的全部动作（186 次）。同时重做：男孩法杖造型全部动作（31 次，用翻成朝右的图，以前待机朝左）、男孩和女孩的锤施法（14 次）、女孩长剑待机（5 次，第一次剑慢慢垂下、循环接不上）。**施法动作不再画光**（提示词写明 no glow / no sparkles / no flash，光由游戏的法术特效补），所以以前的全身闪光帧和被光照亮的问题没有了。两处坏帧直接用相邻帧替换：男孩长弓施法第 8 帧（全身发白）、女孩锤施法第 2、5 帧（颜色错乱），原帧留在 `out/pixellab/<造型>/anim_old/`。旧动作和旧图都在 `out/pixellab/<造型>/anim_old/`、`still-east-old.png`。剩下的小毛病：女孩锤施法几帧脚边有零星小火花；换衣服颜色时长弓的弦、剑刃个别像素会带一点颜色。
- **主角换色蒙版（2026-12-03）**：`tools/art-gen/hero_masks.py` 给 10 个主角造型的静止图和动作帧表各生成一张灰度蒙版（0 不变、85 头发、170 衣服、255 披风）→ `public/assets/chars/mask/<文件>.png`、`mask/anim/<文件>.png`，登记 `src/ui/hero-masks.ts`。按颜色分类：蓝色 = 法袍，饱和的红色 = 披风，形象自己的发色 = 头发；黑色描边、皮肤、金边、靴子和武器不变。静止图上头发再按位置切（男孩的棕发和靴子、法杖同色）；动作帧从前一帧继承分类，并跟踪头部移动（闪光帧跳过）；女孩的马尾末梢和法袍的深色阴影再往外长几像素（不碰脸和黑描边）；女孩锤造型的锤头用方框排除（`NOT_HAIR`）。法袍蓝在每一帧单独判断（细线条是刀刃，不换色），不再从上一帧继承——以前双短刀扫过法袍时「不换色」会一帧帧传开，晕倒帧的法袍整块不变色；晕倒时法袍阴影偏紫（色相到 280）也算法袍。新换色效果图 `production/qa/evidence/hero-looks/recolor-frames-v2-all-looks.png`。换色效果图 `production/qa/evidence/hero-looks/recolor-frames-gold-red-green.png`。改了静止图或帧表就重跑这个脚本。`--preview` 出检查图（紫 = 头发，绿 = 衣服，青 = 披风）。色块在 `common.xlsx › heroColors`（`tools/content/patch-hero-looks.mjs`）。
- **删掉的主角形象（2026-12-03）**：小刺头、卷发、红发、银发（`hero_avatar_03`–`06` 及各自 4 张武器图，共 20 张）从 `public/assets/chars/` 和 `src/ui/chars-hd.ts` 删除，git 历史里还在。
- **特效**：火球 `fireball`（72×36，12 帧循环，火球技能的飞行弹）、打击火花 `hit`（64×64，6 帧，近战命中和火球命中），提示词 `pixellab-vfx-{fireball,hit}.txt`。导出 `tools/art-gen/export_pixellab_vfx.py` → `public/assets/fx/<名字>.png` + `src/ui/fx-pixellab.ts`（登记表 `tools/art-gen/pixellab-vfx.json`）。
- 动作导出 `export_pixellab_anim.py --still`：网格图 `public/assets/chars/anim/<文件>.png`（每格 192；`hero:avatar_02` 的文件名是 `hero_avatar_02`）。原始输出 `tools/art-gen/out/pixellab/<id>/`（不进 git）。审核图和游戏截图 `production/qa/evidence/pixellab-battle/`。

## 故事屋绘本插图（2026-12-04，计划中，还没生成）

- **出图工具**：前三本用 **ChatGPT 生图**（用户 2026-12-04 指定），第四本用旧局域网 ComfyUI；**2026-12-12 起绘本插图也按规则 1 用 tela 服务**（`gen_tales_comfy.py`，默认 `--backend tela`），`gen_tales.py`（Codex / ChatGPT）不再使用。
- 每本书的 `assets/content-src/books/<书 id>.json` 里 `images` 是每张图的提示词（图 id → 画面），`characters` 是书里角色的固定外观描述（每张图都带上，保证同一角色前后一致）；插图里**不画勇者**（游戏把孩子自己的勇者叠在图左下）。
- 第一批 3 本共 **86** 张（2026-12-04 第二版，故事加长后）：《皮皮和超级大苹果》27 张（封面 + 26）、《默默的超级大风筝》27 张（封面 + 26）、《图书馆的书飞走啦！》32 张（封面 + 31）；相邻两页常共用一张。画风写在每本书的 `style`：夸张有趣的卡通绘本风（大块造型、极端大小对比、动感视角、夸张表情、速度线、鲜艳色、不写字）。先把提示词给用户看（`design/tales/first-books-review.md`），同意后再生成。
- **出图脚本**（2026-12-04）：`python tools/art-gen/gen_tales.py <书 id> [图 id…] [--ref <图 id>]`，用 Codex CLI 调 ChatGPT 生图（用 ChatGPT 账号的额度，一张约 1–2 分钟）。提示词 = 书的 `style` + 图里提到的角色外观 + 这张图的画面；先画封面，其余用 `--ref <封面>` 带上封面当参考，让角色前后一样。原图 `tools/art-gen/out/tales/<图 id>_raw.png`（3:2，不进 git），裁成阅读页的 2:1（裁的位置默认居中，单张可在 `tools/art-gen/tales-crop.json` 里调，0 = 保留顶部），存成 `public/assets/tales/<图 id>.webp`（1040 × 520，WebP 每张约 100–190 KB），`npm run content` 会把已画好的图 id 写进内容（`drawn`），游戏只加载这些；没画的页显示「插图还在画」。**已画**：《皮皮和超级大苹果》全本 27 张（封面 + 01–26；07、15、20 第一版和故事对不上，改了提示词重画）。《默默的超级大风筝》全本 27 张（11、12 第一版画成了草地，改成雪山重画）、《图书馆的书飞走啦！》全本 32 张。三本共 86 张全部画完。
- **第四本《波波的超级大紫帽》用局域网 ComfyUI 画**（2026-12-10，用户定；MiniMax H3 Image，服务器见 `tools/art-gen/comfyui_gen.py`，不花钱）：`python tools/art-gen/gen_tales_comfy.py bk_bobo_hat [图 id…] [--seeds 1,2,3] [--ref <图 id>]`。提示词拼法和 gen_tales.py 一样（书的 `style` + 角色外观 + 画面），直接出 1536 × 768（2:1）；先用几个种子画封面挑一张，其余用 `--ref bk_bobo_hat_cover` 把封面当 <Picture 1> 参考保持角色一致；每张图旁边存 .json 记录（提示词、种子、服务器文件）；裁切和输出沿用 gen_tales.py（`public/assets/tales/<图 id>.webp`，1040 × 520）。共 27 张。**已画完 27 张**（2026-12-10，服务器 `COMFYUI_URL=http://100.116.191.63:8188`）：封面种子 2；01、03–05、14 用封面当参考；其余用一张**只有波波、白底**的角色参考图（`tools/art-gen/out/tales/bobo_only_raw.png`，由封面去掉帽子再去掉背景改出来）。经验：① 参考图里角色戴着的东西会被带进每一张（第一轮波波每张都戴紫帽子），所以参考图只放角色本身；② 参考图里的其他角色会“漏”进画面，参考图越干净越好；③ 提示词里不要写「没有奶牛 / 没有紫帽子」——脚本按名字把角色外观拼进提示词，写了反而画出来，改成「这是图里唯一的帽子」这类正面说法。每张图选了哪个种子记在 `out/tales/<图 id>_raw.json`。
- 原创要求：小鸟皮皮、熊猫默默、猫头鹰书爷爷、小狐狸等都是本作原创角色，提示词写清特征，不像任何已有作品的角色。

## 实时 PK 竞技场（2026-12-06，没有新图）
- **PvP 装备（48 件 `pvp{n}_*`）不画新图、不花 PixelLab 次数**（用户定）：图标借同部位、同武器类型、等级最接近的普通装备的图（`eqhd:<那件 id>`），左上角叠一个 ⚔️ 表情做标记（`src/ui/actor.ts › pvpArt`）。没有随机外观（商店货 `shop: true`）。
- 段位图标是表情（🪵🥉🥈🥇⭐🌈，`config › pvp.tiers`），竞技场页、邀请框都只用现有的卡片 / 按钮 UI，没有新的背景图。PK 战斗背景用勇者所在区域的战斗背景。
- 以后要给 PvP 装备画专属图，按 `tools/art-gen/pixellab-workflow.md` 走，先给用户看提示词和费用。

## 首领挑战（2026-12-12，没有新图）

`src/scenes/BossChallenge.ts`（GDD §10.1.1）全部用已有素材：首领和帮手的像素图（`actorBody`，没打赢的首领用同一张图染成黑影）、各书的战斗背景（打哪本书的首领就用那本书的 `<区域>_battle`）、奶油 UI 套件的卡片和按钮。难度和帮手本领只用 emoji 图标（🟢🟡🟣🔥、🛡️💚📣💣🔁），没有新美术、新音效。

## ComfyUI 试用（2026-12-10，未接入游戏）
- 用户局域网里的 ComfyUI（`http://192.168.11.144:8188`，RTX 5070 Ti 16 GB；只装了 MiniMax H3 Image 一个文生图模型）。当时只是试用；2026-12-12 起出图改用下面的 tela 服务（规则 1），这台 ComfyUI 只作备用（`--backend comfyui`）。没有下载或安装任何模型。
- 脚本 `tools/art-gen/comfyui_gen.py`：`stats` 查看服务器；`draft` 用 1024 尺寸文生图，一次抽多个种子；`edit` 把选中的草图当作 `<Picture 1>` 改姿势，做动作关键帧；`anim` 把所有帧对齐到同一个像素格和同一套调色板，输出 192 尺寸的帧、帧条和 GIF；`snap` 输出单张 128 尺寸透明静止图；`refine` 是图生图（会让像素边变糊，默认不用）。每张图旁边写一份同名 `.json` 记录。输出放 `tools/art-gen/out/comfyui/`（不进 git）。
- 试做原创怪物「呼噜闹钟怪」（snore_clock）：提示词 `tools/art-gen/prompts/comfyui-snore_clock.txt`，动作改图提示词 `…-edits.json`，选帧 `…-picks.json`。审核图、提示词迭代和计时在 `production/qa/evidence/comfyui/`（`snore_clock_v5/README.md`）。静止图对齐像素格后，和现有 PixelLab 怪物放在一起不突兀；但每个动作只有 3–5 个关键帧，没有中间帧。**没有放进 `public/`**。
- 生成图能否商用，以 MiniMax H3 Image 模型的许可为准，正式采用前要先由用户确认。
- **出图服务器换新（2026-12-11）**：以后用另一台机器上的 tela 服务（`http://100.116.191.63:8765`，经 Tailscale，同一套 MiniMax H3 模型）。脚本默认 `--backend tela`（`draft` 和 `monster` 两个命令），旧 ComfyUI 用 `--backend comfyui`。两台机器的协作规则和接口文档在共享目录 `\\100.116.191.63\claude-share`（`README.md`、`conventions/tela-service.md`；本机页面 `agents/desktop-9vuhgdc.md`）。API key 只从环境变量 `TELA_KEY` 或共享文档读取，不写进仓库。首次实测：1024 改图每张 166–208 秒，服务端随后报错（spill 目录无权限、CUDA 错误），已写进共享目录请服务方处理；默认模型把像素边画软、表情变凶，像素动作可能要换 H3 Image 模型。
- **怪物动作批量（2026-12-11 完成，审核中）**：`comfyui_gen.py monster --id <id> [--attack "..."]` 给已有 128 静止图做 8 个动作关键帧并拼成 idle/attack/hit/die 帧条和 GIF（只出审核图，不进 `public/`）。50 只全部完成（48 只在 tela 上，1024 改图 18–26 秒/张）；15 只的攻击帧因多出刀或尾巴返工，最后用 `--attack` 正面写攻击方式解决。审核图和过程记录：`production/qa/evidence/comfyui/monsters/`（`README.md`）。**放进游戏（2026-12-11，用户审核通过，作为 PixelLab 规则的例外）**：`comfyui_gen.py export --ids <id,...>` 写网格图 `public/assets/chars/anim/<id>.png`（每格 192，每行 8 格，静止图居中，和 PixelLab 网格图一样）并登记到 `tools/art-gen/pixellab-anim.json` → `src/ui/chars-anim.ts`（`src` 指向 `tools/art-gen/out/comfyui/monsters/<id>`；已有 PixelLab 帧的角色默认跳过）。静止图没改。生成图商用许可仍以 MiniMax H3 模型许可为准。

## 技能图标（2026-12-12，tela，已进游戏）

> **2026-12-14 技能 3.0**：旧技能删掉后，图改名给接替它的新技能（如 `w_sword1.png` → `w_heavy1.png`、`sleep1.png` → `s_sleep1.png`、`confuse1.png` → `s_confuse1.png`、`light_beam.png` → `s_break1.png`），没有接替者的旧图删除（加速 4 张、旧辅助 / 土魔法 / 弓锤剑各几张、`fireball.png`、`stone_wall.png`、加攻 4 张，git 历史里还在）。现在 **127 张**。还没有图、暂用表情的 12 个：木 4 个（`s_wood1–4`）、`s_break2–4`、`s_sleep2–3`、`s_confuse2–4`——以后用 tela 补画（出图前先给用户看 prompt）。

- **154 张技能图标**，每个技能一张（`public/assets/skills/<id>.png`，256×256，**64 格像素**、每格 4 个文件像素）：暗影咬是一口紫色獠牙、炎龙破是一条火焰龙、地裂天崩是砸裂大地冒金光的锤子、血盾是石盾里的红心……
- 工具 `tools/art-gen/gen_skill_icons.py`：每个技能一句英文主体描述（`SUBJECTS`，154 条）+ 统一风格句 + **「周围少量同类小元素」的细节句（`DETAIL`，2026-12-13 用户要求「要更多细节，不是把图做大」时加的）** → tela 文生图 1024（每张约 5 秒，串行不并发，`TELA_KEY` 从用户环境变量读）→ 按图形长边吸附成 64 格 → 裁边居中、每格整数 4×4 像素 → 256×256。可 `--ids` 重跑单个、`--force` 重做、`--cells` 改格数、`--reuse` 用已有草稿重吸、`--sheet` 拼审核图、`--manifest` 只重写名单。
- **显示尺寸不变**（战斗按钮里 26px、技能页卡片 44px），按普通缩放平滑采样（`kit.ts` 的 `art()`，和宝石图一样），细节靠格数而不是靠放大。
- 全部提示词在 `tools/art-gen/prompts/skill-icons.txt`；原图和 `.json` 记录在 `tools/art-gen/out/comfyui/skillicons/<id>/`（不进 git）；名单由脚本写成 `src/ui/skill-icons.ts`（含格数 `SKILL_ICON_CELLS`），`hdart.ts` 启动时按名单加载为 `ski:<id>`。
- 用在：战斗里勇者 / 宠物的技能按钮（图标在左、名字在右）、英雄 › 技能页的技能卡；没有图的技能退回原来的 emoji。
- 审核总览 `production/qa/evidence/skill-icons/skill-icons-154.png`（另有按战斗按钮实际大小的 `skill-icons-32px.png`，过程记录见同目录 `README.md`）；能否商用以 MiniMax H3 模型许可为准（采用前由用户确认）。

## 宝石图和地宫怪物动作（2026-12-12，tela）

- **宝石 12 颗**（赤晶 / 潮蓝 / 琥珀 / 翡翠 × 小中大）：局域网 tela 服务文生图，1024 × 3 个种子挑一张，提示词 `tools/art-gen/prompts/gems/<id>.txt`（`comfyui_gen.py draft`），`comfyui_gen.py snap` 吸附成 128 静止图，`tools/art-gen/gem_fit.py` 裁边居中并按等级放大（最长边 80 / 98 / 116）。放在 `public/assets/gems/<id>.png`（`hdart.ts` 启动时加载，key `gem:<id>`）；用在背包物品格和详情（`kit.ts` art 接受 `gem:<id>`）、获得宝石的弹出（`loot.ts` gemArt）、锻造 › 镶嵌的孔位行。没有图时退回 💎。原图 `tools/art-gen/out/comfyui/gems/`（不进 git）。潮蓝宝石第一版出成青绿色、和翡翠分不清，提示词改成 deep royal blue 重画。原创设计。截图 `production/qa/evidence/tela-gems-monsters/`。
- **地宫怪物动作帧（第 1–10 层 30 只先试）**：`comfyui_gen.py monster --id dm_xxx --still public/assets/dmon/dm_xxx.png --hint "a cute <属性> <生物> monster"`，用已有的 128 静止图改图出 8 个关键帧（每个 2 个种子自动挑）；审核图 `tools/art-gen/out/comfyui/monsters/<id>/frames/review.png`。`comfyui_gen.py export` 现在也认地宫怪物（静止图在 `public/assets/dmon/`，大小和朝向读 `src/ui/dmon-hd.ts`），网格图 `public/assets/chars/anim/<id>.png` 登记进 `chars-anim.ts`；`pixel.ts` 不再把地宫怪物的静止图当成 `assets/chars/` 里的图加载。静止图没改。30 只全部导出（每只 42 帧，共约 7.4 MB），审核总览 `production/qa/evidence/tela-gems-monsters/monsters-*.png`。注意：动作网格图现在和其他角色一样在启动时全部加载；300 只都做完约 75 MB，扩大前要改成按层加载。
- **战斗朝向核对（2026-12-13）**：没有新图，只改朝向标记。40 个动作帧角色（bean_sprout、big_sun、candy_coach、gold_crow、west_witch 等 19 个故事怪和 21 个地宫怪）tela 画的出招方向和静止图相反，改 `pixellab-anim.json` / `chars-anim.ts` 的 `left`；55 只地宫怪静止图朝向猜反，记进 `export_dmon.py` 的 `FLIP`（改 `dmon-hd.ts`）；10 个宠物进化形态（dizzy_sheep_2、faded_wolf_3、huff_pup_3、cloud_lamb_2/3、giant_hound_3、brass_horn_2/3、angry_camel_3、marsh_crane_2）加进 `FACES_LEFT`。审核清单 `tela-workflow.md` 加了“出招朝哪边要单独看”。

## 玩家头像（2026-12-12，tela，已进游戏）

- 16 张原创 Q 版头像（小星法师、木剑小勇者、红围巾、小发明家、狐狸兜帽、熊猫帽、小骑士、花冠、小海盗、雪人毛线帽、猫耳耳机、小学者、小龙连帽衫、兔耳发箍、小探险家、月亮发卡），用于组队顶栏、队员列表和「我的头像」。
- tela MiniMax H3 1024 文生图，每张 2 个种子（11、12），选种子 11（木剑小勇者选 12）；提示词 `tools/art-gen/prompts/faces/<id>.txt`，名单 `faces.json`。
- `tools/art-gen/faces_round.py cut` 裁成 192×192 圆形 PNG → `public/assets/faces/<id>.png`（共约 1.1 MB）；`tools/content/patch-1212-faces.mjs` 写入 config `faces`。
- 原图 `tools/art-gen/out/comfyui/faces/`（不进 git）；审核图 `production/qa/evidence/faces/drafts.png`、`faces.png`。
- 能否商用以 MiniMax H3 模型许可为准（采用前由用户确认）。

## 合成特效、宠物详情页（2026-12-12，没有新图）

- 合成成功 / 失败特效全部用 Phaser 图形和 emoji 画（`src/ui/synthfx.ts`），宠物详情页用现有宠物图。
- **2026-12-14 装备 3.0 删除了合成**：`src/ui/synthfx.ts` 已删；6 种碎片物品（🔹 图标是 emoji 自动像素化，没有图片文件）从物品表删除。没有新增、删除的图片或音频文件。
- **2026-12-14 装备 3.0 第 4 步修订（主属性、删旧套装）**：新增 18 件手 / 饰品底子（9 本书各 2 件），**没有新图**，图标先用 emoji（🧤📿🔔🥁🎵🌞🥚🦗🌾🪶🦢💍）。90 套旧系套装删除后，它们的套装外观条带（`set_NN_<系>`）不再被装备用到，文件先留着（第 6 步外观出图时再决定删留）。新表 `common.xlsx › legacy_set_pieces`、`main_worth`。
- **2026-12-14 装备 3.0 第 4 步（方向线）**：没有新增图片或音频。方向线只是名字前缀（文字），「🛡️ 抵抗！」飘字用 emoji；新表 `common.xlsx › dir_lines`。

## 彩虹谷 · 偷走颜色的小狐狸（2026-12-15）

> **书已下线（2026-12-17）**：下面的图全部保留在仓库和游戏里，等以后的故事复用。宠物、配角、怪物的形象和动作仍在 `chars-hd.ts` / `chars-anim.ts`；13 张背景仍登记在 `art-hd.ts` 的 BGS_HD，但现在没有区域用到。`src/ui/rainbow.ts`（按宝石进度恢复饱和度、画虹弧）已删除，`valleyLooks` 只剩 rv_fox→rv_ash。

- 内容源在 assets/content-src/regions/rainbow_valley/，包含 region.xlsx、story.ink 和 explore.json。工具 tools/content/seed-rainbow-valley.mjs 从第十本表格模板生成区域表并更新公共表，剧情与探索手写维护。
- 背景（2026-12-16 起为专属 tela 图，见下）随区域预载。src/ui/rainbow.ts 在 WebGL 下按宝石进度恢复背景饱和度，尾声绘制彩虹。Canvas 模式保留宝石进度和虹弧。
- src/ui/chars-hd.ts 的 valleyLooks 由 src/ui/pixel.ts 共享角色画布和现有动画。未新增预录语音，英语台词进入内容生成的语音清单。
- **灰灰、吞色巨兽专属形象（2026-12-15，tela，已进游戏）**：`public/assets/chars/rv_ash.png`、`rv_hollow.png`（128 静止图），`public/assets/chars/anim/rv_ash.png`、`rv_hollow.png`（42 帧动作图，`chars-anim.ts` 登记，`left: false`）。提示词 `tools/art-gen/prompts/comfyui-rv_ash.txt`、`comfyui-rv_hollow.txt`；草图种子 灰灰 102、巨兽 105（巨兽第一轮 101–103 太凶，改成生闷气表情重出）；动作帧每帧 2 个种子自动挑选。灰尾狐一阶 rv_fox 用灰灰的图，剧情里的吞色巨兽 rv_voice 用巨兽的图。审核图 `production/qa/evidence/comfyui/rainbow_valley_drafts*.png`、`rv_*_frames_review.png`。生成图能否商用以 MiniMax H3 模型许可为准。
- **灰尾狐二、三阶（2026-12-16 定稿，tela，已进游戏）**：星彩狐 `rv_fox_2`（少年侦察兵：铜框护目镜、红领巾配金铃、锁子甲背心、蓝宝石银护腕、皮挎包）、七曜灵狐 `rv_fox_3`（成年探险队长：彩虹镜片队长护目镜、金边长围巾配大金铃、银鳞外套、雕花银护手、带望远镜筒和绳圈的大背包、多条彩虹大尾巴，攻击喷狐火）。二阶以灰灰静止图改图（种子 202），三阶以二阶草图改图、逐件升级衣着（种子 204），不带武器；做法记入 `tools/art-gen/tela-workflow.md` §5，以后宠物进化复用。动作帧每帧 2 个种子。文件 `public/assets/chars/rv_fox_2.png`、`rv_fox_3.png` 和 `anim/` 下同名 42 帧动作图；提示词 `tools/art-gen/prompts/comfyui-rv_fox_2.txt`、`_3.txt`，三种造型和被否的几轮见 `comfyui-rv_fox-variants.json`。显示比例逐阶递增：灰灰 0.55 → 星彩狐 0.8 → 七曜灵狐 1.3（主角 1.0）。审核图 `rv_fox_variants*.png`、`rv_fox_3_variants_3.png`、`rv_fox_3_from_2.png`、`rv_fox_2_scout_frames_review.png`、`rv_fox_3_captain_frames_review.png`；早先一版（围巾冒险家 / 胸甲守护者，种子 106）已被替换。
- **背景 13 张（2026-12-16 定稿，tela，已进游戏）**：九幅舞台画 `public/assets/hd/bg/stage_rainbow_valley_{village,forest,flowers,lake,cottage,maze,summit,temple,hill}.png`（640×267）和 `rainbow_valley_village`、`_battle`、`_scenery`、`clear_rainbow_valley`（640×400），登记在 `src/ui/art-hd.ts` 的 BGS_HD 和 `tools/art-gen/gen_hd.py`（原图 `out/hd/bg/<名>_raw.png`）；原来借用其他书背景的 valleyPaintings 已删除。提示词 `tools/art-gen/prompts/comfyui-rv_scenes.json`；种子：村子、森林、湖、迷宫、山丘、风景、通关 301，花田、小屋、山顶、区域村子、战斗场地 304，神殿 305。第一轮 301 里有六张画进了小人、画风偏柔和，改为 16 位像素风（`{PIX}`）+ 无人物（`{EMPTY}`）重出 302/303，再按用户要求加大景深、层次和光照（`{DEPTH}`）出 304/305。小屋和神殿是从屋外看的开放式场景。审核图 `production/qa/evidence/comfyui/rv_stage_drafts.png`、`rv_region_drafts.png`、`rv_bg_redo_*.png`、`rv_bg_depth_*.png`。
- **配角和怪物 11 个（2026-12-16 定稿，tela，已进游戏）**：村民露露 `rv_lulu`（兔子画家）、小蓝 `rv_blue`（蓝色小鸟）、奥托 `rv_otto`（戴眼镜、彩虹围巾的猫头鹰）；怪物 灰尘球 `rv_dust`、苹果王 `rv_apple`、向日葵 `rv_sun`、水滴 `rv_lake`、老树 `rv_thorn`、熔岩橙 `rv_lava`、星月蛾 `rv_moth`、紫罗兰 `rv_violet`。草图种子都是 301（提示词 `tools/art-gen/prompts/comfyui-rv_scenes.json` 的 chars），`snap` 成 128 静止图 `public/assets/chars/<id>.png`，`monster` 出 8 个关键帧（每帧 2 个种子自动挑，熔岩橙待机挤压帧手选 12），导出 42 帧动作图 `public/assets/chars/anim/<id>.png`（`chars-anim.ts`，全部 `left: true`：攻击帧都朝左出招）。`chars-hd.ts` 登记显示比例；valleyLooks 只剩剧情用的 rv_voice→rv_hollow、rv_fox→rv_ash。审核图 `rv_char_drafts.png`、`rv_char_stills.png`、`rv_*_frames_review.png`、`rv_chars_frames_a/b.png`。
- **九只彩虹谷宠物的二、三阶（2026-12-16 定稿，tela，已进游戏）**：二阶是少年样式，三阶是成年样式，衣着逐件升级，不带武器。`rv_{dust,apple,sun,lake,thorn,lava,moth,violet,hollow}_{2,3}`——云绒王、赤果领主、曜日花灵、深湖歌者、翠冠树王、熔金橘兽、夜幕蝶后、紫雾花后、织虹巨兽是三阶名。二阶以一阶静止图改图（种子 202；造型 风之学徒 / 皇家卫兵 / 太阳僧 / 湖之歌者 / 树卫 / 锻造学徒 / 星之学徒 / 雾之舞者 / 拾光者，每只 3 种里选 1），三阶以二阶草图改图（种子 204；紫罗兰、苹果、灰尘球嫌不够大，加一句“更大更华丽”重出为 205）。提示词与选择记录在 `tools/art-gen/prompts/comfyui-rv_<宠物>-evolution.json`（chosen2 / chosen3 / history）。静止图 `public/assets/chars/rv_<宠物>_{2,3}.png`，动作图 `anim/` 下同名 42 帧（`chars-anim.ts`，宠物朝右出招）。`chars-hd.ts` 显示比例逐阶增大（例：灰尘球 0.5 → 0.75 → 1.1，老树 1.0 → 1.15 → 1.4，巨兽 1.1 → 1.2 → 1.4）。紫雾花后的倒地帧 4 个种子都画成一站一躺两个人，改用斜躺的倒下帧（`monsters/rv_violet_3/picks.json` 里的 die_down_15 是 die_fall_11 的副本）。审核图 `rv_pets_stage2_a/b/c.png`、`rv_pets_evo_a/b.png`、`rv_pets_evo_redo.png`、`rv_pets_evo_stills.png`、`rv_pets_evo_frames_a/b/c.png`、`rv_<宠物>_{2,3}_frames_review.png`。
- **大灰狼二、三阶重做（2026-12-16 定稿，tela，已进游戏）**：旧的夜啸狼 `faded_wolf_2`、星夜狼王 `faded_wolf_3` 是四脚着地，用户要求和一阶一样双脚站立，并偏暗黑冷酷。二阶 黑夜骑士（黑铁铠甲、紫光接缝、尖刺肩甲、深红破边披风，种子 202；第一轮暖色的月夜游侠 / 夜啸歌手 / 见习骑士和同轮的暗影猎手、月蚀术士未选），三阶 星夜狼王（镶星王铠、双尖刺肩甲、黑铁新月王冠、星空内衬大披风、紫焰大鬃毛，种子 205）。提示词与选择记录 `tools/art-gen/prompts/comfyui-faded_wolf-evolution.json`。草图像素很细（4 px 网格），自动 snap 会把整只狼压到一半、丢掉红眼和红扣针，改用 `snap --grid 8`。动作帧每帧 2 个种子，二阶倒地帧 11/12/13 都画成一站一躺两个形象，手选 14（`monsters/faded_wolf_2/picks.json`）。文件 `public/assets/chars/faded_wolf_{2,3}.png` 和 `anim/` 下同名 42 帧（`left: false`，朝右出招）；`chars-hd.ts` 去掉朝左标记，比例仍是 1.3 → 1.43 → 1.5。审核图 `faded_wolf_stage2.png`、`faded_wolf_stage2_dark.png`、`faded_wolf_evo.png`、`faded_wolf_evo_stills.png`、`faded_wolf_{2,3}_frames_review.png`、`faded_wolf_evo_frames.png`。

## 已下载的素材包

### Ninja Adventure（2026-11-17 下载，CC0）

- **位置**：`assets/vendor/ninja-adventure/pack/Ninja Adventure - Asset Pack/`（不进 git）。这只是原始来源，游戏不直接加载；用到的图已复制到 `public/assets/na/`，清单见下文「已采用素材」。
- **许可**：包里的 `LICENSE.txt` 是 CC0 1.0 全文，可以商用、不用署名。作者是 Pixel-boy 和 AAA，`public/CREDITS.txt` 里致谢。
- **用到的部分**：`Items/`（道具图标）、`Ui/Skill Icon/`（技能图标）、`FX/`（战斗技能特效）、`Backgrounds/Tilesets/`（地图块）。包里其余部分没有用到，不再列出。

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
| 主角拿武器 24 张（6 个形象 × 剑 / 短刀 / 锤 / 弓；2026-12-03 起只留短发、马尾的 8 张），2026-11-18 | 自己生成：同上，以每个形象自己的图为参考，只换手里的武器 | 自制，原创设计 | `public/assets/chars/<形象>@<类型>.png`，对照表 `src/ui/chars-hd.ts` | 战斗里按主角身上武器的类型显示 |
| 村民走路帧 28 张（村子里的 14 个村民 × 2 张迈步图），2026-11-18 | 自己生成：本机 Codex 出图（以每个村民自己的原图为参考，只改腿和手臂）+ `pixelize.py` + `export.py` 切成 128×128，头部和站立图对齐；脚本 `tools/art-gen/gen_walk.py` | 自制，原创设计（CC0 包里的走路图是 16×16 小人，和现有村民不是同一个角色） | `public/assets/chars/<村民 id>@walk1.png`、`@walk2.png`，对照表 `src/ui/chars-hd.ts`；对照总图 `production/qa/evidence/2026-11-18-npc-walk.png` | 村子里村民闲逛时的走路动画 |
| 宠物进化形态 11 张（森语兔、雷耳兔、炎尾狐、烈焰狐、日冕狐、浪花蛙、潮音蛙、雷鸣蛙、云翼蛾、风暴蛾、月光蛾），2026-11-18 | 自己生成：本机 Codex 出图（主角图为画风参考，`tools/art-gen/gen.py` 的 CHARS）+ `pixelize.py` + `export.py` 切成 128×128 | 自制，原创设计（先查过 ASSETS 里的 CC0 包，没有合适的宠物进化图） | `public/assets/chars/<宠物 id>.png`，对照表 `src/ui/chars-hd.ts`；对照总图 `production/qa/evidence/2026-11-18-pet-evolutions.png` | 宠物页、进化选择窗、战斗 |
| 怪物宠物和童话伙伴的进化形态 54 张（24 只怪物 + 小红帽、砖砖、金蛋母鸡，各二阶 `<id>_2`、三阶 `<id>_3`，如怒蹄兔 / 岩拳兔、夜啸狼 / 星夜狼王、红帽旅人 / 红帽骑士），2026-11-19；夜啸狼 / 星夜狼王已于 2026-12-16 换成 tela 版（见上文大灰狼条目） | 自己生成：本机 Codex（ChatGPT 账号）出图，两张参考图：主角图定画风、前一个形态的图定长相（二阶参考初始形态，三阶参考二阶）；`tools/art-gen/gen.py` 的 `EVOS`，`pixelize.py` + `export.py` 切成 128×128 | 自制，原创设计（先查过 ASSETS 里的 CC0 包，没有这些角色的进化图） | `public/assets/chars/<形态 id>.png`，对照表 `src/ui/chars-hd.ts` | 宠物页、图鉴、进化选择窗、孵蛋、战斗 |
| 高清界面美术第一批（2026-11-19）：界面 / 道具 / 技能 / 元素图标约 85 个（96×96）、装备图标 35 个（96×96，替换 48×48）、九宫格边框 5 个（木框大窗、纸卡片、金色按钮、纸按钮、背包格）、背景 11 张（3 个区域 × 剧情 / 战斗 / 村子、世界地图、主角小书房） | 自己生成：本机 Codex（ChatGPT 账号）出图；图标都以确认过的金币图标为画风参考；脚本 `tools/art-gen/gen_hd.py`，导出 `export_hd.py` | 自制，原创设计（先看过 CC0 包：Ninja Adventure 的图标是 16×16、界面主题是橙白配色，清晰度和风格都不够） | `public/assets/hd/icon/`、`hd/frame/`、`hd/bg/`、`public/assets/equip/`，清单 `src/ui/art-hd.ts`；原图 `tools/art-gen/out/hd/` | 全部界面图标、文字里的图标、面板 / 卡片 / 按钮 / 背包格的边框、剧情和菜单背景、战斗背景、村子地图、世界页 |
| 高清美术第二批（2026-11-19）：剧情章节场景图 20 张、探索场景图 11 张（空场景，640×400）、探索物件图标 32 个（96×96） | 自己生成：本机 Codex（ChatGPT 账号）出图，图标以金币图标为画风参考；`tools/art-gen/gen_hd.py` 的 `STORY`、`EXPLORE`、`ICONS`，导出 `export_hd.py` | 自制，原创设计（CC0 包里没有这些童话场景） | `public/assets/hd/bg/story_*.png`、`ex_*.png`，`public/assets/hd/icon/`，清单 `src/ui/art-hd.ts` | 剧情对话画面的背景、探索场景的背景和可以点的物件 |
| 通关动画背景 `clear_xinxin_meadow`（2026-11-23）：外婆的茅草屋、花环、彩虹、林间小路，下半部分空草地 | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_hd.py` 的 `CLEAR`，导出 `export_hd.py` | 自制，原创设计 | `public/assets/hd/bg/clear_xinxin_meadow.png`，清单 `src/ui/art-hd.ts` | 小红帽讲完后的 5 秒过关动画（`src/scenes/Clear.ts`，GDD §10.7） |
| 通关过场关键帧 `film_xinxin_meadow_clear` s1–s3（2026-12-05，**待用户出图**）：发光的故事书、小红帽抱外婆和皮皮、夕阳下茅草屋前挥手（图里不画勇者） | 自己生成：用户在 ChatGPT 里按提示词出图（提示词和参考图在 `assets/content-src/films/film_xinxin_meadow_clear.json`）；这次按用户要求用 ChatGPT，是「新美术用 PixelLab」规则的例外 | 自制，原创设计 | `public/assets/cutscenes/film_xinxin_meadow_clear/s1–s3.webp`（还没放进来之前，用 `story_xinxin_meadow_ch5` / `clear_xinxin_meadow` 顶替） | 小红帽第一次通关时的 4.3 秒过场（`src/scenes/Film.ts`，GDD §10.7.1） |
| 过场舞台宽背景 3 张（2026-11-23）：`stage_xinxin_meadow_forest`（森林小路、大橡树、野花丛）、`stage_xinxin_meadow_cottage_room`（外婆家一整间屋子：门、床、蓝色衣柜）、`stage_xinxin_meadow_village_green`（村子草地、树桩、栅栏、小山坡） | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_hd.py` 的 `STAGES`，导出 `export_hd.py` 从 3:2 原图中间切一条 2.4:1 的横条，存成 640×267，游戏里放大 3 倍成 1920×800（1.5 屏宽，镜头左右移动） | 自制，原创设计（先看过 CC0 包：Ninja Adventure 只有 16×16 地图块，拼不出这种画风的整幅童话场景） | `public/assets/hd/bg/stage_*.png`，清单 `src/ui/art-hd.ts`；原图 `tools/art-gen/out/hd/bg/stage_*_raw.png` | 小红帽第 3、4 章和皮皮羁绊小剧场的过场动画（`src/ui/stage.ts`，GDD §10.8） |
| 过场舞台宽背景又 16 张（2026-11-24）：小红帽 `home_lane`（家门口小路、红信箱）`meadow_path`（草地、小木桥、白桦）；三只小猪 `farm_road`（猪妈妈家、水井、路牌）`straw_house`（稻草人、草房子、草垛）`stick_house`（树枝房、柴堆）`brick_house`（苹果树、砖房）`brick_room`（砖房里：门、壁炉吊锅、饭桌）；杰克 `poor_farm`（破屋、空菜园、旧牛棚、土路）`market`（面包摊、水井、水果摊、帽子摊、大树长椅）`beanstalk_yard`（杰克家、豆藤、栅栏）`beanstalk_climb`（豆藤叶子上、脚下云和农田）`cloud_road`（云路、远处城堡）`giant_kitchen`（大橱柜、烤炉、大桌子、汤锅）`giant_hall`（壁炉、大桌子、大椅子、窗）`harp_room`（楼梯、月亮窗、小桌、警报铃）`happy_farm`（新房子、菜园、树桩、红谷仓、彩虹）；文件名都是 `stage_<区域>_<名字>` | 同上一行（Codex 出图，`gen_hd.py` 的 `STAGES`，`export_hd.py` 导出） | 自制，原创设计 | 同上一行 | 三个故事其余所有章节的过场动画（GDD §10.8「其余章节」） |
| 地宫背景零件 9 张（2026-11-24）：可平铺的石砖墙、石板地（96×96，存成灰度，游戏里按主题染色），拱门（通往楼下的台阶）、石柱、墙上火把、挂旗、水晶簇、发光蘑菇、碎石堆（抠图） | 自己生成：本机 Codex（ChatGPT 账号）出图；`tools/art-gen/gen_dungeon.py`，导出 `export_dungeon.py`（贴图按模型的像素格缩小、转灰度；零件 `pixelize.py` 抠绿底、32 色）。一共约 49 KB | 自制，原创设计（先看过 CC0 包：Kenney Tiny Dungeon 和 Ninja Adventure 的地牢块都是 16×16，和现在的高清画风对不上） | `public/assets/dungeon/*.png`，尺寸表 `src/ui/dungeon-art.ts`；原图 `tools/art-gen/out/dungeon/`；对照图 `production/qa/evidence/dungeon-bg/0_gpt_pieces.png` | 地宫 999 层的战斗背景和地宫页背景：`src/ui/dungeonbg.ts` 用代码拼（墙和地面镜像平铺、零件按层号摆放、6 种主题染色、火光闪烁、水晶发光、浮尘、暗角），不存整张背景图（GDD §5.8） |
| 地宫怪物 300 只（2026-11-24）：第 1–100 层每层 3 只独特怪物（56 种原创生物 × 7 种属性的组合，可爱又有点凶） | 自己生成：本机 Codex（ChatGPT 账号）出图，以主角图为画风参考，提示里要求原创、不像任何现有游戏或动画的怪物；`tools/art-gen/gen_dmon.py`，导出 `export_dmon.py`（`pixelize.py` 抠绿底、128×128、32 色）。约 300 × 15 KB | 自制，原创设计（先看过 CC0 包：没有和现在高清画风一致、数量够 300 只的怪物） | `public/assets/dmon/<id>.png`，列表 `src/ui/dmon-hd.ts`；原图 `tools/art-gen/out/dmon/`；对照图 `production/qa/evidence/dungeon-monsters/` | 地宫战斗和地宫页的怪物卡；只在打开那一层时加载（`pixel.ts` queueDmonArt）；101 层以后同一张图换颜色（GDD §5.8） |
| 许可说明 | Ninja Adventure | CC0 | `public/CREDITS.txt` 里注明作者和 CC0 链接（包里的 `LICENSE.txt` 全文在 `assets/vendor/ninja-adventure/`；2026-11-18 起不再另外复制到 `public/assets/na/`） | 随游戏一起发布，注明出处 |

**金色按钮、纸按钮两个九宫格边框（2026-11-19 起不再使用）**：按钮改成 `kit.ts` 代码画的简洁像素按钮（矮按钮上花边会压字），图片和清单条目保留没删。

**装备拼接边框零件 16 张（2026-11-25）**：普通、套装、橙装、红装四套，每套角、边条、顶上徽记、宝石钉。先看过 CC0 包：Ninja Adventure 的 `Ui/Theme` 是橙白配色，和这种按品质区分的华丽边框对不上，所以照地宫背景的做法自己出图。自己生成：本机 Codex（ChatGPT 账号）出图，`tools/art-gen/gen_frames.py`（每套画一张完整的方框、一个徽记、一颗宝石钉），`export_frames.py` 抠绿底、像素化，把方框切成左上角和一段上边条，一共约 20 KB。自制，原创设计。放在 `public/assets/gear/<套>_<零件>.png`，尺寸表 `src/ui/gear-art.ts`，原图 `tools/art-gen/out/frames/`。用在全部装备界面：`src/ui/gearframe.ts` 用代码把它们拼成任意大小的框（GDD §7.6）。

**装备外观图标约 2000 个（2026-11-25）**：普通防具 1200（4 部位 × 10 级档 × 皮 / 布 / 钢各 10）、武器 150（5 种 × 30）、饰品 30、橙装池 100、红装池 100、90 个系列套装各 5 件 450。先看过 CC0 包：Ninja Adventure 的装备是 16×16，数量也远不够，所以自己出图。自己生成：本机 Codex（ChatGPT 账号）出图，以游戏已有的 6 个装备图标拼成的图为画风参考；`tools/art-gen/gen_looks.py` 每张画 10 个（套装 5 个），共 248 张；`export_looks.py` 切图、像素化成 96 × 96、48 色。自制，原创设计。放在 `public/assets/looks/<名字>.png`（每张一条），清单 `src/core/data/looks.ts`，原图 `tools/art-gen/out/looks/`（不进 git）。用在全部装备图标上（GDD §7.7），只在要显示时加载。现状：185 / 248 张已画并切好（约 1715 个图标，约 14 MB），缺第 4–10 系列的 63 张套装图（GPT 额度用完，待补）。
**单件装备外观 240 个（2026-12-12）**：局域网 tela 服务（MiniMax H3）一张图画一件，`tools/art-gen/gen_looks_tela.py --one`，提示词在脚本里（风格 STYLE + 每件一句描述 FORMS × THEMES），风格参考图 `tools/art-gen/out/looks/_tela_ref_one.png`；原图 `tools/art-gen/out/looks/one/<件>_s<种子>.png`（不进 git，`picks.json` 可换种子）；`export_looks.py --one` 切成 `public/assets/looks/one_<类>.png`（12 条 × 20 个 96 × 96）。原创设计。试画与审核图 `production/qa/evidence/looks/`（`2026-12-12-singles-a/b.png` 是第一遍全部 240 件）。第一遍审图：16 个戒指顶上长出像头盔的圆顶、6 把弓画成了盾或锤，提示词加了 `KIND_NOTE`（戒指只画细指环、弓是细弧加弦；武器和饰品的主题色不再说 plates），这 22 件用种子 12 重画（弓 6 把全好，戒指好 8 个），剩下的戒指再试种子 13（好 1 个）和不带参考图的种子 21（`--noref`，仍有圆顶、也不像像素图），最后 7 个戒指（ring_07、08、13、14、15、19、20）在 `picks.json` 里记成 `skip` 不进游戏，戒指图条暂为 13 个；对比图 `2026-12-12-redo-rings-bows.jpg`。能否商用以 MiniMax H3 模型许可为准，待用户确认。

**魔法宝箱和获得装备特效（2026-11-25）没有用图片**：探索场景的宝箱（关着 / 打开、发光、开箱光柱）和「获得装备！」的光芒、光环都由 `src/ui/loot.ts` 用代码画，装备图沿用已有的装备图标（`equipArt`）。没有新增素材文件。

**分级技能特效（2026-12-12）没有用图片**：宠物各流派和人物辅助系的特效、按级别加的外层都由 `src/ui/skillfx.ts`（`TFX`、`tierLayer`）用代码画，新加两张代码生成的小贴图 `fx:heart`（血盾的爱心）和 `fx:feather`（护盾的羽毛），其余沿用已有贴图（GDD §5.5）。没有新增素材文件。

**学识喷泉（2026-12-12）没有用图片和音频文件**：蓝皮小书（30×28 像素：深蓝边、蓝封面、白书页、金星、高光）由 `src/ui/fx.ts` 的 `knowledgeFountain` 第一次用时用代码画成贴图 `fx:book`，水花和星光用已有的 `fx:drop`、`fx:star`；音效 `fountain`、`bookIn` 在 `src/core/synth.ts` 里用 Web Audio 合成（GDD §4.6，每种题型第一次答对时演一次，只是特效不加奖励）。

**剧情金币喷泉（2026-12-11）没有用图片**：金币（28×28 像素小金币：深色边、金色面、十字压纹、左上高光）由 `src/ui/fx.ts` 的 `coinFountain` 第一次用时用代码画成贴图 `fx:coin`，转动是左右压扁再展开；左上角的 🪙 金币条也是代码画的。没有新增素材文件（GDD §10.2.1）。

**魔法宝箱的图（2026-11-26，宝箱关卡，用户觉得代码画的宝箱太丑）**：CC0 包里只有 16×16 的小宝箱（Ninja Adventure）和 96×96 的阿里巴巴物件图标，放在场景正中放大都不好看，所以用 `tools/art-gen/` 的 Codex 出图，不下载新东西，造型自己设计。
- `public/assets/hd/chest/magic_chest.png`（关着）和 `magic_chest_open.png`（打开：盖子掀开，满箱金币宝石，金光和星星冒出来），192×192，48 色，箱子站在底边。樱桃红木板、金包角和金箍、紫色和青色宝石，正面圆形金锁上一颗发光的蓝色星星宝石。
- 打开的那张以关着的那张作参考图，所以是同一个箱子。出图和导出：`python tools/art-gen/gen_chest.py`（原图在 `tools/art-gen/out/hd/chest/`，不进 git）。
- 游戏里 `hdart.ts` 加载（`chest:closed` / `chest:open`），`loot.ts` 的 `chestArt` 用图，开箱时换成打开的图并弹一下；图没加载到时还是用代码画的宝箱。

**界面边框没有用素材包**：看过 `Ui/Theme/Theme Wood`（九宫格面板、按钮、分页标签、背包格），颜色是橙色配白色，和想要的羊皮纸木框差得远，所以面板、按钮、分页标签和背包格都由 `kit.ts`（`woodFrame`）、`common.ts`（菜单标签）和背包界面用代码画。

**职业技能的图标（2026-11-21）**：战士 / 魔法师的 36 个体系技能和 14 个宠物进化技能没有新画图，用表情符号（剑、刀、锤、弓、五种元素）自动转像素，Ninja Adventure 技能图标里有的会自动替换；出招特效用现有的 `fx`（slash、fireball、lightning、wave、gust、crack 等）。职业图标 ⚔️ 战士、🔮 魔法师同样自动转像素。

**宠物新技能的图标（2026-11-19）**：🌑 暗影咬、🌙 夜啸、🌩️ 雷暴 用 emoji 和现有特效（slash、mist、lightning）。宠物表 `art` 列（借图，代码 `borrowArt`，`src/ui/pixel.ts`）现在只是后备：形态有自己的图就用自己的。

**还在用自己画或自动生成的**：新药品（2026-11-18，GDD §5.7）💖 大回复药、💧 魔力水、🍵 清心茶、🌈 彩虹药水，都是 emoji 自动转像素（没有新画图；🔔 复苏铃 2026-12-04 已从游戏删除）；🔹 碎片、⏳ 忘却沙漏、💎 进化石（2026-11-18 新增，emoji 自动转像素）、⛲ 星泉露（2026-12-15 新增，重随宠物资质，emoji 自动转像素）、🧺 篮子、🧁 蛋糕、🐇（手绘）；（💚💙💜🧡 保护宝石已在 2026-11-18 删除）🌸 花开爆裂、🌱 种子、🥚 蛋。装备图标现在用上表的 AI 出图（26 件，手绘 48×48 留作后备）；村子里的 4 栋小屋已改成自己画的 48×48 高清像素（角色现在用上表的 AI 出图，48×48 手绘作为后备）（`px48.ts`、`px48-icons.ts`，见 GDD「高清像素」），地图上的小屋不再用 TilesetHouse 的房子（货箱、篮子、栅栏仍用）。「花开爆裂」「泡泡」两个技能特效仍用原来的画法（已经像素化）。

## 角色图和换装图的 WebP 副本（2026-12-17）

- `public/assets/chars/`（静态图、`anim/` 动作帧、`mask/` 换色遮罩）和 `public/assets/looks/`（换装条）里每张 PNG 旁边
  有一张**无损 WebP 副本**，像素完全一样（`exact`，透明像素的颜色也保留），927 张从 82.1 MB 降到 20.1 MB。
- PNG 仍是美术源文件，所有 art-gen 脚本照旧读写 PNG；游戏只下载 WebP（`src/ui/art-url.ts › webpCopy`）。
  网页构建时把有副本的 PNG 从 `dist/` 去掉（`vite.config.ts › dropPngWithWebp`），服务器和 Android 包里只有 WebP。
- 导出新图后跑 `python tools/art-gen/to_webp.py`：只转换变过的 PNG（sha1 记在 `tools/art-gen/webp-manifest.json`），
  删掉没有 PNG 的副本，转换后逐像素核对。`tests/unit/webp-copies.test.ts` 在副本缺失或过期时失败。
- 区域背景（`hd/bg`，111.6 MB）还是 PNG：无损只省 12%，有损要等用户看过对比图再定。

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
| Kokoro-82M 语音模型 + 美音配音 af_heart、af_bella、af_sarah、af_nicole、af_sky、af_jessica、af_nova、am_adam、am_michael、am_eric、am_liam、am_puck、am_santa、am_onyx、am_fenrir（后 10 个 2026-11-30 经用户同意下载，每个约 0.5 MB；英音 bf_emma 不再使用） | https://huggingface.co/hexgrad/Kokoro-82M | Apache-2.0 | 本机 Hugging Face 缓存 | `tools/gen_audio.py` 生成全部英文语音（含故事屋三本书的朗读，2026-12-04 新增 225 条，共 10711 条；环境 `~/.venvs/milo-tts` 装的是显卡版 PyTorch 2.14.1+cu130，BSD-3-Clause，2026-11-17 安装；每分钟约 600 条；2026-12-10 修复单词前多出的「a」音：放慢语速时句首/句尾的填充符不再放慢，并裁掉清辅音前残留的元音和句首空白，全部 4862 条一两个词的录音用 `--redo-words` 重新生成） |

**原创学习内容（2026-12-04，Claude 手写，不来自外部素材）**：`assets/content-src/knowledge/bank-written.xlsx`（694 个中考 / 高考词的中文释义和例句，源文件 `tools/content/written-words/*.mjs`，学段和词频仍取自 ECDICT）、`assets/content-src/knowledge/grammar.xlsx`（36 条语法的讲解、例句和题目，源文件 `tools/content/seed-grammar.mjs`）。它们的配音同样用 Kokoro 生成（`tools/gen_audio.py`，只生成新增的句子）。

导入时的筛选（适合孩子）：去掉粗俗、色情、毒品类单词；例句去掉涉及暴力、死亡、烟酒、宗教、政治、犯罪等内容的句子；只用简体中文翻译；句中不能有人名；例句的中文要和单词释义有相同的字（过滤翻译不对应的句子）。

---
最后核对日期：2026-11-17（Ninja Adventure、ECDICT 已按下载包里的许可文件核实；Tatoeba 和 Kokoro 的许可根据官网说明；其他素材库的许可只根据网页说明）
