# 像素美术图片制作流程

规则见 `design/pixel-art-system.md`。主角、剧情核心角色和标志性怪物优先做原创轮廓。每批先完成一个代表样例，再按相同规格扩展。

## 1. 写素材任务单

在 `prompts/` 保存所用提示词。任务单记录用途、对象 ID、画布、色板、朝向、光源、透明要求、必需图层、动作、锚点和验收背景。人形参考包围框为 48×64，动作帧可留出更大的透明画布。UI 尺寸以 320×200 逻辑画面为参考。

| 素材 | 生成参考图时明确要求 | 像素出件 |
|---|---|---|
| 功能 UI | 按 `design/pixel-art-system.md` 第 4 节：奶油绘本 UI 色板（18 色）、阶梯角、凸起/内陷两种体积，不出文字 | 控件多数由 `src/ui/kit.ts` 代码绘制；需要出图的只有图标和特殊边框，导出 16×16 / 12×12 图标与九宫格。文字、数值、各交互状态由界面组合（见下文「UI 套件与图标」） |
| 英雄 | 一名角色的完整参考姿势，明确头发、衣服、武器和左上光照 | 依槽位绘制身体、前后发、眼睛、服装、武器、饰品。每帧沿用脚底原点，武器跟随握点 |
| 剧情角色 | 人物正侧朝向、典型神情和轮廓 | 身体动作与脸部分层。按任务单制作待机、说话、受击、倒地和死亡等适用动作 |
| 怪物 | 一种物种的轮廓、支撑点和预警姿势 | 按物种定义骨架及锚点，分开绘制预警、攻击、受击、眩晕和死亡等动作及特效 |

## UI 套件与图标

UI 规则以 `design/pixel-art-system.md` 第 4 节为准。按钮、面板、页签、物品槽、开关、进度条等常用控件已由 `src/ui/kit.ts` 按规则直接绘制，**不再为它们出图**；需要生成的是物品/功能图标和少量特殊边框（宝箱揭晓卡、Boss 弹窗等）。

### 出图步骤

1. **先列清单**：写明这批图标或边框用在哪个界面、哪个控件里（4.1 的场景表），同组数量和尺寸一起定。
2. **提示词**：在 `prompts/ui-<批次>.txt` 保存，固定包含下面的模板，再加具体对象：

   ```text
   pixel art game UI icon sheet, original design, <对象列表>,
   each icon on its own 16x16 cell, centred, same visual size, same baseline,
   strict cream storybook palette: #3b2414 #fbf3e0 #ead8b4 #c9a26b #9a7448 #fff7e6
   #fffaf0 #4a2e1a #8a6a48 #f3e3c3 #7a4e2e #c9443a #e8892b #f5c242 #6aa443 #2fa3b8,
   1px #3b2414 outline, light from top-left, stepped pixel corners,
   flat colours, no gradient, no dithering, no anti-aliasing, no text,
   transparent background
   ```

   边框/面板加：`raised = light top and left edge + 2px dark lip at bottom; inset = dark top and left edge, light bottom and right; panel frame 4px: coffee outline, 2px caramel band, coffee inner line, cream paper inside, 1px gold rivets at the corners`。
3. **缩到网格并锁色**：

   ```powershell
   python tools/art-gen/pixelize.py tools/art-gen/out/ui_icons_raw.png tools/art-gen/out/ui_icons.png --size 16 --grid 0 --palette ui
   ```

   `--palette ui` 把每个像素映射到 奶油绘本 UI 色板中最近的颜色（无抖动）。映射后仍要人工检查：被映射错的材质（如皮肤落到棕色）改画，不加色板外颜色。
4. **切图**：图标按 16×16（或 12×12）格切开，放 `public/assets/ui/icons/<id>.png`；边框按 4.5 的九宫格边距记录到清单，放 `public/assets/ui/<component>/<id>.png`。
5. **登记**：在 `design/ASSETS.md` 记录来源、提示词文件和用途。

### UI 出件自检（每批都过一遍）

- 同组图标画布一样大、主体占满 10–12/16 px、底边对齐、描边同为 1 px `#3b2414`。
- 只有奶油绘本 UI 色板里的颜色；没有渐变、抖动、半透明边缘和孤立杂色像素；高光在左上。
- 原尺寸和 ×4 最近邻放大各看一次；16→48 只能整数 ×3，否则重画。
- 放进真实界面（槽位 18×18、按钮 14 高）看默认、悬停、按下、选中、禁用、锁定、NEW 都清楚。
- 在 1280×800 和手机横屏下各截一张图，存进 `production/qa/evidence/<批次>/`。

## 2. 出参考图并缩到目标像素范围

> 新角色、宠物、怪物和动作帧已改用 PixelLab，流程见 [pixellab-workflow.md](pixellab-workflow.md)。本节和第 3、4 节记录的是潮径信使样例当时的做法。

用内置图像生成工具出原创参考图，部件类素材要求透明背景。选择一张构图与光照一致的参考，复制到本地 `tools/art-gen/out/<id>_raw.png`。先用既有脚本做尺寸和调色试样。以下命令从仓库根目录执行。

```powershell
python tools/art-gen/pixelize.py tools/art-gen/out/tidepath_courier_raw.png tools/art-gen/out/tidepath_courier_study.png --size 68 --grid 0 --colors 24
```

缩图用于检查原生尺寸下的轮廓与色阶。按固定像素网格绘制正式可组合部件时，直接输出整数像素，保留统一透明画布与锚点。单独裁切每个部件会丢失对齐关系。

## 3. 导出部件、帧与清单

在同一帧序列中绘制各槽位。清单按绘制顺序记录部件文件、兼容模板、调色通道和适用动作，并逐帧提供锚点。命中帧以清单记录为准。缺少特定组合或动作时，在审核材料中标出。

```powershell
python tools/art-gen/export_layered_hero.py
```

样例「潮径信使」用 224×216 帧画布容纳站姿和武器动作。脚底锚点固定在 (86, 201)，高清审核使用保留更多色阶的透明源图 `tools/art-gen/source/tidepath-courier.png`，切层与动作姿势由 `courier_detail.py` 定义。索引从 0 开始，每张部件帧条由左向右包含相同的 25 帧。输出在 `public/assets/pixel-art-review/`，其中 `manifest.json` 列出 17 个槽位、28 张部件帧条、待机／普攻／施法／受击事件及两套组合。清单记录普攻和施法的每帧时长，肩片、上臂袖、前臂袖和袖口跟随服装，手型跟随武器，配件下方有各自完整的底层。逐帧检查服装的躯干与肩片、上臂袖与前臂袖、前臂袖与袖口以及袖口与手掌之间的覆盖。

## 4. 审核与验收

也可运行 `python tools/art-gen/export_courier_rig.py` 导出同一角色的实时骨骼样例。骨骼数据中 `offset` 是关节相对父骨骼的偏移，裁片的 `pivot` 是关节在裁片内的坐标，允许位于裁片外。审核页按动作关键姿势插值关节的局部角度，服装跟随相同的父骨骼。该样例使用刚性裁片旋转，布料变形和脚底反向动力学可在正式制作中另行评估。

骨骼出图先生成完整底层，再单独生成覆盖层。潮径信使用 `prompts/tidepath-rig-anatomy.txt` 和 `prompts/tidepath-rig-costume.txt`，以同一角色参考图固定视角、比例与色板。每块素材独立检查完整外轮廓，例如头皮与下颌、无披风时的衣领和肩背、袖子下面的手臂，以及足够叠住相邻图层的关节余量。完成后分别检查脱帽、脱外套和弯肘。图集中出现衣袖和躯干连在一起、头部附带衣领等情况时，单独重画对应裁片。参考图需经过统一像素格、独立裁切、配准和动作复验后才能换入动画。

审核页的新素材集使用 `courier_generated_parts.py` 的配准表。大件用绑定姿势中的目标区域定位，袖子和裤腿以两个关节为端点并保留重叠余量。运行 `export_courier_rig.py` 可重导出新旧两套图集；审核时在相同动作进度切换素材集，查看接缝与遮挡差异。

安装 Genielabs 的 Spine Animation AI 后，可运行 `python tools/art-gen/export_spine_skill_demo.py`。该脚本使用已配准的独立 PNG，依次调用技能的骨骼、图集和预览脚本。审核页的 `#spine-skill` 入口能本地播放导出的待机和短剑普攻；技能生成的官方播放器页面需要访问其 CDN。

使用原始提灯信使出图时，运行 `python tools/art-gen/export_spine_skill_demo.py --reference-image tools/art-gen/out/tidepath_courier_raw.png`。原图切片按布料和关节轮廓定位，恢复站姿时，每个像素必须与归一后的原图一致。输出另放在 `spine-original/`，审核入口为 `#spine-original`。

原图版用 `courier_skin_masks.py` 按原图位置和配色标记可换色的像素，再将蒙版放入各裁片的图集区域。新增调色预设后重新导出，原生 Spine 皮肤沿用同一骨骼和动画；审核页的实时颜色选择沿用蒙版布局和原始透明边缘。

- 在原生尺寸和最近邻整数倍放大下查看，确认浅、深背景中的轮廓、1 像素描边和左上受光。
- 对比同一个动作的两套换装。检查脚底是否漂移、武器是否脱手、发饰是否遮眼、受击和命中轮廓是否清楚，并逐帧检查镜像与非对称部件。
- 检查每个帧条的帧数、单帧大小、透明边缘、色板和动作事件。UI 另检查默认、焦点、选中、按下、禁用以及通知的遮挡关系。
- 提交审核图、部件图与清单，并在 `design/ASSETS.md` 记录来源和用途。审核样例用 `review.png` 展示两套造型的待机、起手、命中、施法释放和受击。该批次只制作英雄样例，其他三类仍待出件。
