# 像素图生成

**新图一律用 PixelLab**（像素专用 AI，需账号和 `PIXELLAB_API_KEY`）：提示词写法、动作规则、审核清单和放进游戏的步骤见 [PixelLab 出图与提示词规则](pixellab-workflow.md)。`python pixellab_gen.py --character --prompt-file prompts/pixellab-<id>.txt --template cat --size 128 --view side --out out/pixellab/<id>` 直接出 8 方向透明像素角色，不用再跑 `pixelize.py`；用法和费用见脚本开头说明。

UI 图标和面板规范见 [像素美术图片制作流程](pixel-art-workflow.md)。

> 下面是**已停用**的旧流程（Codex CLI 出图 → `pixelize.py` 像素化），只为看懂已有的图怎么来的，不再用来出新图。

> `out/`（原图）和 `logs/` 不进 git，只在本机，记得自己备份；git 里只有导出到 `public/assets/` 的游戏用图（见 `design/ASSETS.md`「原图不进 git」）。

## 1. 出图

每张图写一个提示词文件放在 `prompts/`（参考 `prompts/hero.txt`：说明角色、姿势、像素风要求、纯绿色 #00FF00 背景、原创设计），然后：

```bash
codex exec --skip-git-repo-check -s workspace-write -o last.txt "$(cat prompts/hero.txt)"
```

Codex 会把图存到 `~/.codex/generated_images/…`，再按提示词复制到 `out/xxx_raw.png`。一张大约 1–2 分钟，用的是 ChatGPT 账号的额度。

## 2. 像素化

```bash
python pixelize.py out/hero_raw.png out/hero-256.png --size 256 --colors 32   # a preview; the -256 / @4x previews are not kept (only *_raw.png is)
```

- 去掉背景：从四边开始填充；纯色背景（绿色）连被围住的空隙也一起抠掉，绿色毛边也去掉。
- 量出模型画的"假像素"有多大（如 6 px），缩回它自己的像素格（如 90×126），再整数倍放大放进 SIZE×SIZE 的方格，脚站在底边。
- 颜色减到 COLORS 种（不抖动），边缘透明度变硬。
- 同时输出放大 4 倍的预览 `xxx@4x.png`。

参数：`--grid 6` 手动指定像素大小，`--grid 0` 不按格子直接缩放，`--tol` 背景颜色的容差。

## 3. 批量：全部角色一个画风

```bash
python gen.py --jobs 4          # 全部 47 个角色（已有的跳过；--force 重做；也可以只写几个 id）
python sheet.py                 # 全部结果拼成 out/_sheet.png
```

- `gen.py` 里的 `STYLE` 是共用的画风要求，`CHARS` 是每个角色一句描述和相对主角的大小。每次都把已确认的主角图 `out/hero_raw.png` 作为画风参考图一起发给 Codex，所以像素大小、描边、明暗、配色都一致。
- Codex 有时不能自己把图复制出来，`gen.py` 会从 `~/.codex/generated_images/<会话 id>/` 里取。日志在 `logs/<id>.txt`。
- 统一像素格：`pixelize.py … --grid 6 --up 2`（所有角色都按 6 px 一格缩回、再放大 2 倍），保证每张图的像素一样大。
- 47 张一共约 10 分钟（4 个同时跑）。
- 进化形态（2026-11-19）：`EVOS` 里每个形态写「前一个形态的图 id + 描述」，出图时多带一张参考图（前一个形态的 `out/<id>_raw.png`），让新形态一看就是同一只长大了；大小按初始形态每阶 +10%（最多 150%）。前一个形态还没画时这一张先跳过（`WAIT`），所以先跑全部二阶再跑三阶。

## 4. 放进游戏

```bash
python export.py                # 1 倍像素、128×128 → public/assets/chars/，并生成 src/ui/chars-hd.ts
```

- 游戏在 Boot 里加载这些图，优先于手绘的 48 格图；大小按 `chars-hd.ts` 里相对主角的高度算。
- 图里角色朝左的，把 id 加进 `export.py` 的 `FACES_LEFT`（战斗里敌人要面向主角）。

## 5. 装备图标和主角拿武器（2026-11-18）

```bash
python gen_items.py --jobs 4    # 装备图标（ITEMS，一件一张）+ 6 个主角形象 × 剑 / 短刀 / 锤 / 弓（已有的跳过）
python export.py                # 角色、主角拿武器的图，和 48×48 的装备图标一起导出
```

- 图标：`ITEMS` 里每件装备一句描述，以主角图为画风参考，绿色背景、单个物品、武器斜放；导出到 `public/assets/equip/<id>.png`（48×48，24 色），清单写进 `src/ui/equip-hd.ts`。
- 主角拿武器：以每个形象自己的原图为参考，只把星星法杖换成别的武器；导出成 `public/assets/chars/<形象>@<类型>.png`，`chars-hd.ts` 里的 id 是 `hero@sword` 这样。
- 新装备：在 `ITEMS` 加一行，`python gen_items.py item:<id>`，再 `python export.py`。

## 6. 村民走路帧（2026-11-18）

```bash
python gen_walk.py --jobs 4     # 村子里 14 个村民 × 2 张迈步图（已有的跳过；也可以只写 id，如 red_hood 或 red_hood@walk1）
python export.py                # 导出成 public/assets/chars/<id>@walk1.png / @walk2.png
```

- 参考图是每个村民自己的原图，只让腿和手臂换成迈步的样子，脸、衣服、拿的东西、大小和站位都不变。
- `export.py` 把每张迈步图左右挪动，让头（身体最上面 35%）和站立图对齐，走路时头不晃。
- 游戏里走路动画按「walk1 → 站 → walk2 → 站」播放；新村民在 `gen_walk.py` 的 `NPCS` 加上它的图 id。

## 7. 高清界面美术：图标、边框、背景（2026-11-19）

```bash
python gen_hd.py --jobs 5       # 全部（已有的跳过）；也可以写种类 icon / equip / frame / bg，或单个 id 如 icon:coin、bg:world
python export_hd.py             # 导出到 public/assets/hd/ 和 public/assets/equip/，并生成 src/ui/art-hd.ts
```

- 图标 `ICONS`（emoji → 文件名 + 描述）和装备（`gen_items.ITEMS` 的描述）：约 96×96 的细像素，参考图是确认过的 `out/hd/icon/coin_raw.png`（第一张，自己不带参考图）。导出 96×96、48 色、居中。
- 边框 `FRAMES`：一张空的九宫格边框；`export_hd.py` 抠掉绿底、裁到边框，从中心颜色往外量出四边的边框宽度，写进 `art-hd.ts`。
- 背景 `BGS`：3:2 的大图，裁成 16:10，缩回模型自己的像素格（约 640×400）；游戏里放大 2 倍。图里不画人物。
- 新增图标：在 `ICONS` 加一行 emoji，`python gen_hd.py icon:<名字>`，再 `python export_hd.py`。新区域：在 `BGS` 加 `<区域 id>_scenery` / `_battle` / `_village`。
- `export.py` 遇到已有高清原图的装备会跳过，不会把 96×96 图标覆盖回 48×48。

## 8. 地宫背景零件（2026-11-24）

```bash
python gen_dungeon.py --jobs 5  # 9 个零件（已有的跳过；也可以写 tex / prop 或 tex:wall、prop:torch）
python export_dungeon.py        # 导出到 public/assets/dungeon/，并生成 src/ui/dungeon-art.ts
```

- 地宫有 999 层，不画整张背景：游戏用代码（`src/ui/dungeonbg.ts`）把这些零件拼成每一层，按层号摆放、按主题染色。
- `tex`：正方形、能平铺的墙 / 地贴图，浅灰中性色；导出时按模型的像素格缩成 96×96 并转成灰度（染色才干净）。游戏里用镜像 2×2 平铺，模型画得不完全无缝也没关系。
- `prop`：单个物件、绿底；导出时抠图、裁边，按 `PROP_H` 定高度（零件尺寸是游戏里的一半，画面上放大 2 倍）。
- 石头部分都画成浅灰，方便染色；火焰、木头、苔藓保留自己的颜色。
- 加新零件：在 `PROPS` 加一行、`PROP_H` 写高度，`python gen_dungeon.py prop:<名字>`，再 `python export_dungeon.py`，然后在 `dungeonbg.ts` 里决定摆在哪。

## 9. 地宫怪物（2026-11-24）

每层 3 只、共 300 只（第 1–100 层），表在 `common.xlsx › dungeon_monsters`（`node tools/content/seed-dungeon-monsters.mjs` 生成，每行的 `desc` 就是画图提示）。

```
npm run content                       # 先把表编进 public/content/common.json
python gen_dmon.py --floors 1-100 --jobs 6   # 画 out/dmon/<id>_raw.png（已画的跳过；--force 重画）
python export_dmon.py                  # -> public/assets/dmon/<id>.png、src/ui/dmon-hd.ts 和对照图 out/dmon/_sheet.png
```

- 提示 = gen.py 的 STYLE（主角图做画风参考，约主角 70% 高）+ 生物和属性的外观 + 「原创、不像任何现有游戏或动画的怪物」。水属性的外观特意不要漩涡花纹（画出来太像别家的角色）。
- 看对照图时，太像别家有名怪物的（火焰尾巴的橙色蜥蜴、小蓝恐龙、蓝企鹅、黄色闪电兔、橙色飞龙、金角紫色小龙）在 gen_dmon.py 的 `AVOID` 里加一句更明确的外观，再 `python gen_dmon.py <id...> --force` 重画。
- 朝向由 export_dmon.py 按头的位置猜；猜错的 id 放进它的 `FLIP`。
- 以后再画第 101 层以后：在 seed 脚本里加层（还剩没用过的生物 × 属性组合），重跑上面三步。
