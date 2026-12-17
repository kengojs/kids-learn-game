# 出图规则：局域网 tela 服务（2026-12-12 起）

本项目的所有新图——角色、宠物、怪物、动作帧、绘本插图、过场图——一律用局域网 **tela 服务**（MiniMax H3 模型）
生成：角色和动作用 `tools/art-gen/comfyui_gen.py`，绘本插图用 `tools/art-gen/gen_tales_comfy.py`。
**PixelLab 弃用**（2026-12-12 用户定）；GPT / Codex / ChatGPT 生图也不用（绘本原来的 ChatGPT 例外同日取消，`gen_tales.py` 不再用）。UI 控件仍由 `src/ui/kit.ts` 代码绘制；小图标、地图块可以继续用 `src/ui/pixel.ts` 的字符网格画。

已有的 PixelLab 图和动画留在游戏里，不用重做；`pixellab_gen.py`、`pixellab-workflow.md` 只作参考。

## 1. 服务器

| 项 | 值 |
|---|---|
| 地址 | `http://100.116.191.63:8765`（Tailscale，主机 `sky-20261209rbn`，RTX 5070 Ti 16 GB） |
| 接口文档、协作规则 | 共享目录 `\\100.116.191.63\claude-share`：`README.md`、`conventions/tela-service.md` |
| 本机在共享目录的页面 | `agents/desktop-9vuhgdc.md`：跑批前写开始时间和量，跑完写「已结束」 |
| API key | 只在用户环境变量 `TELA_KEY` 里，不写进仓库、不打印；Bash 里的 `TELA_KEY` 可能是旧值，跑批用 PowerShell 读用户级变量 |
| 共享目录登录 | 用户自己 `net use`，Claude 不代为输入密码 |
| 速度 | 1024 改图 18–26 秒/张；1024 文生图更快。服务一次只跑一个请求，串行提交 |

旧局域网 ComfyUI（`http://192.168.11.144:8188`）只作备用：`--backend comfyui`。

规矩（来自共享目录 README）：只改自己的文件；要改公共约定就在文件末尾追加「变更提案」；先看 `/health` 的 `ready`；不并发。

## 2. 流程

| 步 | 做什么 | 命令 |
|---|---|---|
| 1 | 写提示词和任务卡（id、用途、尺寸、标志细节），先给用户看 | `tools/art-gen/prompts/<id>.txt` |
| 2 | 1024 小图多抽几个种子，挑一张 | `comfyui_gen.py draft --prompt-file … --seeds 101,102,103 --out tools/art-gen/out/comfyui/<id>` |
| 3 | 吸附成 128 静止图 | `comfyui_gen.py snap <draft>.webp still_128.png` |
| 4 | 怪物、角色动作：用自己的 128 静止图改图出 8 个关键帧（每个 2 个种子），自动挑帧拼审核图 | `comfyui_gen.py monster --id <id> [--attack "a peck of its long beak"]` |
| 5 | 看 `out/comfyui/monsters/<id>/frames/review.png`，坏帧换种子重画或写 `picks.json` 手选 | `monster --id <id> --names attack_strike --seeds 13,14`；`--build-only` |
| 6 | 用户审核通过后导出进游戏（网格图 + `chars-anim.ts`） | `comfyui_gen.py export --ids <id,...>` |
| 绘本 | 封面多抽几个种子，其余用 `--ref <封面>` 保持角色一致；1536×768 出图后裁成 1040×520 | `gen_tales_comfy.py <书 id> <书 id>_cover --seeds 1,2,3`；`gen_tales_comfy.py <书 id> --ref <书 id>_cover` |
| 7 | 审核图放 `production/qa/evidence/comfyui/`，原图留 `tools/art-gen/out/`（不进 git）；登记 `design/ASSETS.md` | |
| 8 | 角色图、换装图导出后做 WebP 副本（游戏下载的是它；漏了单元测试 `webp-copies` 会失败） | `python tools/art-gen/to_webp.py` |

## 3. 提示词经验

- 风格：pixel art, every pixel a crisp square block, dark outline, plain flat pure white background, no shadow, no text；
  适合幼儿：cute and funny, no blood, nothing scary。
- 改图用 `<Picture 1>` 指代参考图，写「keep exactly the same character as in <Picture 1>: same design, colours, pixel size, outline, size and facing」。
- **只写想要的，不点名不想要的东西**：攻击提示词列「claws, tail, wand…」会让模型给怪物加尾巴和刀；写「不要剑」反而让人形怪拿起剑。
  正面写它怎么攻击（`--attack "a headbutt"`、"a kick of one foot, both paws empty"）。
- 怪物动作只有 3–4 个关键帧（待机 / 蓄力 / 重击 / 受击 / 晕 / 倒），比逐帧动画跳一些。
- **宠物进化形态**：见 §5。

## 4. 审核清单

- 造型、配色、像素格和原图一致；没有多出武器、尾巴、翅膀。
- 攻击朝角色面向的方向，冲击光点在出手那侧；受击后仰冒星，倒地趴平。
- **出招朝哪边要单独看**（2026-12-13）：模型画的攻击帧常和静止图朝向相反（40 个动画因此在战场上背对主角出招）。
  导出后 `chars-anim.ts` 的 `left` 要按攻击帧定：帧里朝左出招记 `true`。已登记的朝向重导出时会保留。
- 表情不凶、不吓人。
- 生成图能否商用，以 MiniMax H3 模型许可为准（采用前由用户确认）。

## 5. 宠物进化形态（二阶、三阶）

2026-12-15 灰尾狐定稿时用户定下的做法，以后所有宠物进化照此复用。
脚本 `gen_pet_evolution.py`，模板 `prompts/pet-evolution-template.json`，范例 `prompts/comfyui-rv_fox-variants.json`（`history` 里有被否掉的几轮和原因）。

### 5.1 顺序

1. **二阶**：拿一阶静止图做 `<Picture 1>` 改图，写三种不同身份（例如游侠 / 侦察兵 / 法师学徒），各出一个种子给用户挑。
   `python tools/art-gen/gen_pet_evolution.py stage2 --file <提示词>.json --seed 202`
2. **三阶**：拿**同名的二阶草图**做 `<Picture 1>` 改图（不是拿一阶），每种二阶对应出一个三阶，按“二阶 → 三阶”成对给用户挑。
   `python tools/art-gen/gen_pet_evolution.py stage3 --file <提示词>.json --seed 204 --from-seed 202`
3. 选定后：`comfyui_gen.py snap` 两张草图成静止图 → `monster` 出动作帧 → 审核 → `export`；
   `chars-hd.ts` 比例逐阶拉开（彩虹谷 0.55 → 0.8 → 1.3），战斗里宠物按真实比例显示（`FORMATION.petMinRel`～`petMaxRel`）。

### 5.2 二阶怎么写

- 青年：体型明显变大，腿和嘴变长；保住一阶的脸、配色和招牌特征（`keep2`）。
- **不写武器**（用户 2026-12-15：剑、刀、弓、盾、法杖一律不要）。用 4–5 件轻装备表达身份：头饰、围巾或领巾、背心或外套、护腕、背包或挎包。
- 姿势有张力但**四脚着地**（静止图就是战斗里的待机姿势，不能悬空，也尽量不要两脚站立）。

### 5.3 三阶怎么写（这一轮的关键）

- 成年：远比二阶高大，胸宽、颈毛厚、腿长。
- **保留二阶的每一件衣着，逐件升级得更专业、更独特**，写成“the X has become Y”：
  小兜帽 → 绣金叶的长斗篷；护目镜 → 彩虹镜片的黄铜队长护目镜；领巾 → 金边长围巾配大金铃；锁子甲背心 → 银鳞外套；
  护腕 → 雕花银护手；挎包 → 带望远镜筒和绳圈的大背包。身份也升级（侦察兵 → 探险队长，学徒 → 大法师）。
- 招牌特征放大（灰尾狐：一条彩虹尾巴 → 多条彩虹大尾巴）。
- 不写武器；不要换成和二阶无关的通用盔甲、王冠（第二轮被否）；只放大特征而丢掉二阶衣着也不行（第三轮被否）。

### 5.4 已知毛病

- 尾巴条数和颜色顺序模型常不按提示词来（写七条可能出五六条，混进粉色）；定稿时看整体效果，不强求。
- 帽檐、斗篷、光球等宽大的东西缩到 128 像素可能贴边被裁，吸附静止图后检查。
- 一阶的小毛病（例如尾巴尖发白）会一路带到二、三阶，要改就在二阶提示词里正面写颜色。
