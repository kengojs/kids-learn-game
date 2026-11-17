# 米洛农场（早期原型，已停用）

语灵勇者之前的第一版原型，留作参考，不再开发。正式游戏在项目根目录（`src/`、`public/`）。

- `milo-farm-prototype.html`：最早的单文件原型（用 `art/cutout/` 的图）。
- `app/`：第二版（Vite + Phaser），`npm --prefix prototypes/milo-farm/app run dev`，端口 5173。
- `art/`、`img/`、`audio/`、`content/`：这两版用的美术、图标、配音和关卡数据。
- `tools/process_art.py`：处理 `art/raw` 的抠图脚本（在本文件夹里运行）。
