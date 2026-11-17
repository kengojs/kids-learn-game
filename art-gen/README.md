# 像素图生成（Codex 出图 → 像素化）

用本机的 Codex CLI（已用 ChatGPT 账号登录，自带出图功能）生成图片，再用 `pixelize.py` 转成干净的像素图。

## 1. 出图

每张图写一个提示词文件放在 `prompts/`（参考 `prompts/hero.txt`：说明角色、姿势、像素风要求、纯绿色 #00FF00 背景、原创设计），然后：

```bash
codex exec --skip-git-repo-check -s workspace-write -o last.txt "$(cat prompts/hero.txt)"
```

Codex 会把图存到 `~/.codex/generated_images/…`，再按提示词复制到 `out/xxx_raw.png`。一张大约 1–2 分钟，用的是 ChatGPT 账号的额度。

## 2. 像素化

```bash
python pixelize.py out/hero_raw.png out/hero-256.png --size 256 --colors 32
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

## 4. 放进游戏

```bash
python export.py                # 1 倍像素、128×128 → game/public/assets/chars/，并生成 game/src/ui/chars-hd.ts
```

- 游戏在 Boot 里加载这些图，优先于手绘的 48 格图；大小按 `chars-hd.ts` 里相对主角的高度算。
- 图里角色朝左的，把 id 加进 `export.py` 的 `FACES_LEFT`（战斗里敌人要面向主角）。
