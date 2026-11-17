# Milo 农场：出图提示词

用于通义万相、即梦或本地 ComfyUI。生成的图片放进 `art/raw/`，再运行 `tools/process_art.py` 自动抠图、裁切、转 SVG。

## 统一风格（每条提示词都带上）

> flat vector illustration, children's picture book style, thick clean dark outlines, solid flat colors, no gradients, no texture, soft rounded shapes, cute, friendly, full body, centered, plain white background

中文版：
> 扁平矢量插画，儿童绘本风格，粗而干净的深色描边，纯色平涂，无渐变，无纹理，圆润可爱，全身，居中，纯白背景

**为什么要"扁平、粗描边、无渐变"**：这样 vtracer 转出来的 SVG 色块少、路径干净，导入 Rive 后好拆分和绑定。写实或带光影的图转矢量会变成上千个碎块。

反向提示词：
> realistic, 3d render, photo, gradient, shading, texture, text, watermark, multiple characters, cropped, background scenery

## 1. 先定 Milo 的设定图（最重要）

> character turnaround sheet of a small orange fox cub named Milo, big round eyes, cream belly, white tail tip, wearing a small green scarf, front view, side view, back view, [统一风格]

挑一张最满意的作为**参考图**，后面所有 Milo 的图都用它做参考（即梦的"角色参考"、通义万相的"参考图"、ComfyUI 的 IP-Adapter），保证长得一样。

## 2. Milo 的动作（Rive 状态各需一张参考）

| 文件名 | 提示词（加上统一风格和参考图） | 对应 Rive 状态 |
|---|---|---|
| `milo-idle.png` | Milo standing, smiling, arms relaxed | 待机 |
| `milo-happy.png` | Milo jumping with joy, arms up, eyes closed smiling | 答对 |
| `milo-oops.png` | Milo tilting head, confused, one paw scratching head | 答错 |
| `milo-wave.png` | Milo waving hello with one paw | 打招呼 |
| `milo-point.png` | Milo pointing to the side with one paw | 引导点击 |

## 3. 动物（同一风格，各一张）

| 文件名 | 提示词 |
|---|---|
| `cat.png` | a cute grey tabby kitten sitting |
| `dog.png` | a cute brown puppy with floppy ears sitting |
| `duck.png` | a cute yellow duckling standing |
| `pig.png` | a cute pink piglet standing |
| `cow.png` | a cute black and white calf standing |
| `farmer.png` | a friendly farmer with straw hat and overalls, smiling |

## 4. 场景（不抠图，直接当背景用）

场景图放到 `art/scenes/`，不要放进 `art/raw/`。提示词去掉 "plain white background"，改成宽幅 16:9：

- `farm.png`：sunny farm with green hills, red barn, wooden fence, blue sky
- `barn-inside.png`：inside a cozy red barn, hay bales, warm light
- `night.png`：farm at night, moon, stars, sleeping barn

## 5. 处理和检查

```
~/.venvs/milo-tts/Scripts/python tools/process_art.py
```

产出：
- `art/cutout/*.png`：透明背景、512×512，可以直接替换原型里的表情图
- `art/svg/*.svg`：导入 Rive 用

检查要点：每个 SVG 用浏览器打开看一眼，路径太碎就回去重新出图，加强"flat、no gradient"。
