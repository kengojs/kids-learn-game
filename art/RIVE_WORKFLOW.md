# Milo 的 Rive 制作流程

记录 2026-11-15 在 Rive Editor 0.9.642 中实际操作过的步骤，后续制作动作时沿用。

## 导入角色与参考图

1. 打开 Rive Editor 并登录。
2. 在 Assets 面板点 `+` → `Upload`，导入 `art/svg/milo-idle.svg`。
3. 将 Assets 面板中的 `milo-idle` 拖到 Artboard。SVG 会作为一个组导入，路径位于组内。
4. 对 `milo-happy.svg`、`milo-oops.svg`、`milo-wave.svg`、`milo-point.svg` 重复上传；这些文件留在 Assets 面板作为参考，不要拖到画板。
5. 在 Animate 模式中把角色放到画板中央。选择整个角色组可查看/设置位置与缩放。

## 创建 Timeline

1. 在左侧 Animations 面板点 `+`，选择 `Timeline`。
2. 新时间轴会出现在列表及下方标签栏。双击列表中的名称，按 `Ctrl+A` 输入目标名称，再按 `Enter`。
3. 重复创建所需动作。已验证 `idle`、`oops`、`happy`、`wave` 可分别创建并改名。

## 已完成的 idle 呼吸关键帧

在 `idle` 时间轴中选中整个 `milo-idle` 组，给 Scale Y 属性添加关键帧：

| 时间 | Scale Y |
|---|---:|
| 0 帧 | 100% |
| 15 帧 | 103% |
| 30 帧 | 100% |

添加方式：在右侧属性面板点 Scale Y 行的菱形键帧按钮；移动下方时间指针到目标帧，再编辑 Scale Y 数值并回车。该动画以整组垂直轻微缩放表现呼吸。时间轴工具栏的循环图标已启用。角色原 SVG 为单组多路径，目前尚未拆成语义部件。

## 当前完成的动画与状态机

- `happy`：Milo 整组做起跳回落（约第 0、9、20 帧的 Y 位置关键帧）。
- `wave`：Milo 整组加入旋转摆动关键帧，表现挥手时的身体摇摆。
- `oops`：Milo 整组加入反向旋转关键帧，表现惊讶/失误反应。
- 状态机 `Milo`：idle 为默认状态，包含 happy、oops；`correct` 触发器连接 idle → happy，`wrong` 触发器连接 idle → oops，并各自有回到 idle 的转换。
- 状态机多余的空 Layer 2 已删除，保留 Layer 1。
- 已重新导出覆盖 `art/rive/milo.riv`。

动作关键帧通过先选中层级中的 `milo-idle` 整组，在目标 Timeline 上点属性菱形建立首帧，然后移动时间指针、编辑右侧 Position/Rotation 数值建立后续帧。检查时间刻度与播放头位置后再输入数值，避免把关键帧放错帧。

## 仍需完善

1. 原 SVG 作为整体导入，尚未拆成头、身体、尾巴、耳朵、手等独立语义部件，因此当前三个动作是整组变换的简化表现，不是独立肢体动画。
2. `happy`、`oops`、`wave` 需在预览中逐一检查关键帧时长和姿势；`wave` 目前是整组摇摆，后续可改为单独手臂摆动。
3. 尚未实测触发器播放及自动回到 idle 的完整行为。

## 导出

1. 从文件菜单的 Export 导出运行时 `.riv`，保存到 `art/rive/milo.riv`。
   - 实际路径：文件菜单 → Export → 将鼠标悬停在 Export 行以展开子菜单 → For Runtime (.riv) → 确认弹窗 → 在另存为对话框输入完整目标路径并保存。

