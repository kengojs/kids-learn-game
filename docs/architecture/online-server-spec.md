# 语灵勇者 · 网游服务器开发大纲与要求（2026-11-25）

> 依据：[online-server-plan.md](online-server-plan.md) 和用户 2026-11-25 的决定：
> 1. **同一账号只能一处在玩，新登录把旧的顶下线**；没有游客，**必须登录才能玩**，**存档只在服务器**。
> 2. 部署先不考虑（只在本机跑）。
> 3. 登录用**手机号 + 验证码**。
> 4. **断网不能玩**。
> 5. 三期全部开发：Claude 写大纲和要求、派给 Codex 和 Cursor 写代码、Claude 验收。
>
> 本文是给开发者（Codex、Cursor）的**要求**，验收按第 7 节逐条核对。共同规则见仓库根目录 `AGENTS.md`。

## 0. 技术约束（所有任务都适用）

- **不安装任何依赖**（`AGENTS.md`）。服务器只用 Node 24 自带模块：`node:http`、`node:crypto`、`node:sqlite`、`node:fs`；
  打包用已安装的 Vite（`vite build --ssr`），测试用已安装的 Vitest。需要新依赖时停下，在报告里说明。
- 服务器和客户端都用 TypeScript。服务器**直接 import `src/core/` 的代码**（存档版本、迁移、以后的游戏规则），不复制。
- 数据库：现在用 `node:sqlite`，所有读写经过 `Store` 接口（`server/store/types.ts`），以后部署时加 PostgreSQL 实现，不改业务代码。
  测试用内存库（`:memory:`）。
- 时间、随机数、短信发送都可注入（`createApp({ store, clock, rng, sms, config })`），测试不依赖真实时间和网络。
- 测试文件放 `tests/unit/`（vitest 只扫这里）：服务器的叫 `server-*.test.ts`，客户端联网的叫 `online-*.test.ts`。
- 端口：服务器 `8787`（`[::1]`）；客户端开发服务器用派活时给的端口。**不要碰 `http://localhost:5174`**。
- 所有给孩子看的文字用中文，简短友好。

## 1. 第一期：账号、顶号、服务器存档、断线（现在派发）

### 1.1 接口约定（Claude 已写进 `src/core/api/api.ts`，两边都按它写，不许改签名）

所有接口在 `/api` 下，JSON 请求和返回。除登录相关外都要带 `Authorization: Bearer <token>`。
每个请求都带 `X-Client-Version: <SAVE_VERSION>`，低于服务器的 `minClientVersion` 时返回 **426**。

| 接口 | 请求 | 成功 | 失败（`{ error, message, ... }`） |
|---|---|---|---|
| `POST /api/auth/send-code` | `{ phone }` | `{ retryAfterMs, devCode? }` | 400 `bad_phone`；429 `rate_limited`（带 `retryAfterMs`） |
| `POST /api/auth/login` | `{ phone, code }` | `{ userId, token, phone }`（phone 打码：`138****5678`） | 400 `bad_code` / `expired_code`；429 `too_many_attempts` |
| `POST /api/auth/resume` | — | 同上 | 401 `kicked` / `expired` / `invalid` |
| `POST /api/auth/logout` | — | `{ ok: true }` | |
| `GET /api/session/ping` | — | `{ serverTime }` | 401（同上） |
| `GET /api/save` | — | `{ version, rev, updatedAt, data }`；没有存档 **204** | |
| `PUT /api/save` | `{ baseRev, data }` | `{ rev, updatedAt }` | 409 `conflict`（带 `server` 整份存档）；413 `too_large`；422 `bad_save` |
| `GET /api/subscription`、`POST /api/purchase`、`GET /api/content/manifest`、`POST /api/learn/events`、`GET /api/report/summary?days=`、`POST /api/names/check`、`POST /api/names/claim` | 同 GDD §12.3 | | 名字被占 409 `name_taken` |

客户端把这些失败转成 `api.ts` 里的错误类：`AuthError(code)`、`OfflineError`（连不上 / 超时）、`ClientTooOldError(minVersion)`、
`SmsError(code, retryAfterMs?)`、`ConflictError(server)`、`NameTakenError`、`SaveTooNewError`（已有）。

### 1.2 规则

**手机号和验证码**
- 手机号：中国大陆 11 位，`^1[3-9]\d{9}$`。
- 验证码 6 位数字，5 分钟有效，**库里只存哈希**；同一手机号 60 秒内不能重发、每天最多 10 条；同一 IP 每小时最多 30 条。
- 一个验证码最多试 5 次，错满作废；用过即作废。
- 短信经 `SmsSender` 接口发送。现在只有 `DevSms`：把验证码打印在服务器日志里，并在 `SMS_PROVIDER=dev` 时放进返回的 `devCode`（方便本机测试）。
  **真实短信服务商以后接，需要用户开账号，不在本期做。**
- 第一次用某手机号登录即自动注册账号。

**会话和顶号**
- 登录成功发一个随机 token（32 字节），库里存哈希，30 天不用失效（每次请求顺延）。
- **一个账号同时只有一个有效会话**：新登录让旧会话失效，旧 token 之后任何请求都返回 401 `kicked`。
- 客户端每 **10 秒** `ping` 一次；发现 `kicked` 立刻停下（见 1.4）。

**存档**
- 每个账号一份存档，带 `rev`（每次写入 +1）。`PUT` 时 `baseRev` 不等于当前 `rev` → 409，并把服务器那份带回去。
- 服务器用 `src/core/progress/save.ts` 的 `migrate` 检查存档：版本比服务器新 → 422；能迁移就存迁移后的版本。整份 JSON 上限 1 MB。
- **历史**：每次写入都留旧版本，保留最近 50 次，再加最近 30 天每天最后一份。命令行恢复：
  `npm run server:restore -- <手机号> <rev>`（会把那份存成新的一次写入，不删历史）。

**客户端（必须登录、只在服务器存档、断网不能玩）**
- 启动：内容加载完 → 有 token 就 `resume`，没有或失效 → **登录页**。登录后 `GET /api/save`：
  - 有存档 → 用它进游戏；
  - 没有存档，但这台设备上有旧的本地存档 `yuling:save` → 问「把这台设备上的进度带到这个账号吗？」：带 → 迁移后 `PUT` 上去，成功后把本地那份改名为 `yuling:save:uploaded`（不删）；不带 → 新存档；
  - 都没有 → 新存档 → 创建英雄。
- **不再把存档写进 localStorage**；localStorage 只存 token。
- `commit()` 后**立刻**上传（同一时间只有一个上传在路上，期间的改动合并成下一次）；409 → 重新拉服务器存档、提示「进度已从服务器同步」、回到村子。
- **断网**：上传失败、ping 失败或浏览器 `offline` 事件 → 全屏遮罩「网络断开了，正在重新连接…」，挡住所有点击；按 1、2、5、10、10… 秒重试；
  连上后先把没传上去的存档传上去，再撤掉遮罩。
- **被顶号**：全屏对话框「你的账号在另一台设备上登录了」，按钮「重新登录」→ 清 token → 登录页。之后不再上传任何东西。
- **客户端太旧（426）**：停在「请更新游戏」页。存档版本比客户端新（已有的 `SaveTooNewError`）同样停下。
- 登录页：手机号输入、「获取验证码」（60 秒倒计时）、验证码输入、「登录」；错误用 toast 显示中文原因；开发模式下把 `devCode` 显示成小字提示。
- 英雄页加「退出登录」按钮（确认后 `logout` → 登录页）。
- `src/app.ts` 默认用真接口（`createHttpApi`），`VITE_API=mock` 时用 mock（单元测试和没开服务器时）。
  `vite.config.ts` 开发代理：`/api` → `http://[::1]:8787`。

### 1.3 任务 A（Codex）：服务器

分支 `feat/server-core`，worktree `../kids-game-learn-server`。**只改**：`server/**`、`tests/unit/server-*.test.ts`、`package.json`（只加 scripts）、`.gitignore`（加 `server/data/`、`dist-server/`）、GDD §12.3。

- 结构：`server/main.ts`（读环境变量、开 8787）、`server/app.ts`（`createApp(deps)` 返回 `(req, res) => void`，方便测试直接调）、
  `server/routes/`、`server/store/{types,sqlite}.ts`、`server/sms/{types,dev}.ts`、`server/restore.ts`、`server/vite.config.ts`（SSR 打包到 `dist-server/`）。
- scripts：`server:build`、`server`（build 后 `node dist-server/main.js`，`SMS_PROVIDER=dev`）、`server:restore`。
- 实现 1.1 的全部接口和 1.2 的服务器规则；订阅、学习记录、报告、名字的行为照 `src/core/api/mock.ts` 现在的逻辑搬到服务器。
- 测试至少覆盖：手机号格式、验证码过期 / 错 5 次 / 60 秒重发 / 每日上限、登录自动注册、**新登录后旧 token 返回 kicked**、
  token 30 天失效、存档读写和 rev、409 带回服务器存档、存档太大、版本太新、426、历史保留规则和 restore、名字唯一。
- 不做：真实短信、部署、PostgreSQL 实现（只留接口）。

### 1.4 任务 B（Cursor）：客户端

分支 `feat/client-online`，worktree `../kids-game-learn-client`。**只改**：`src/**`（不改 `src/core/api/api.ts` 的签名）、`vite.config.ts`、`tests/unit/online-*.test.ts`、GDD 相关章节。

- `src/core/api/http.ts`：`createHttpApi({ baseUrl, getToken, clientVersion, fetchImpl, timeoutMs })` 实现 `Api`，把 HTTP 状态和网络错误转成 1.1 的错误类。
- `src/core/progress/sync.ts` 按 1.2「客户端」重写（不写 localStorage 存档、立刻上传、合并、409、断网遮罩、被顶号、ping）。
  网络状态和上传逻辑写成不依赖 Phaser 的模块，界面只订阅状态，方便单测。
- `src/scenes/Login.ts`（新）、`Boot.ts` 的启动流程、断网遮罩和被顶号对话框（放 `src/ui/`，任何场景之上）、英雄页退出登录、旧本地存档上传对话框。
  界面沿用现有 `kit.ts` 的按钮、`common.ts` 的 `askText` / `dialog` / `toast`，像素风一致。
- 测试（用假的 Api，不开服务器）：立刻上传、上传中合并、409 重新拉取、断网后排队并在恢复后上传、被顶号后不再上传、426 停下、旧本地存档上传流程。
- 不做：服务器代码、`package.json`。

### 1.5 任务 A、B 的交接和验收（Claude）

1. 各自分支的 `npm run content`、`npx tsc --noEmit`、`npm test` 全过。
2. Claude 先审两边的 diff（再请另一个模型复审），合进 main。
3. 本机同时开服务器（8787）和游戏（5181，`[::1]`），在浏览器里走一遍：登录、创建英雄、玩一场、刷新还在、另开一个标签登录同一手机号 → 第一个标签被顶下线、
   停掉服务器 → 断网遮罩、重开服务器 → 自动恢复、`server:restore` 回滚一份存档。每一步截图存 `production/qa/evidence/online-phase1/`。

## 2. 第二期：服务器算结果（第一期验收后派发）

- 新接口 `POST /api/act { name, args, baseRev } → { rev, save, result }`：服务器取出存档，用 `src/core/` 里**同一个函数**、服务器的随机数执行，存回去，返回新存档和结果。
  客户端调用处从「本地改存档 + `commit()`」改成 `await act(name, args)`，再用返回的存档。
- 第一批动作：战斗结算（带每题作答记录，服务器检查题数、用时、等级是否合理再发奖励）、开宝箱、签到、任务奖励、首领首胜、
  强化 / 洗练 / 镶嵌 / 合成 / 分解、商店买卖、孵蛋、宠物进化、转生、加点、技能学习。
- 这些动作开启后，`PUT /api/save` 只接受**不产生资源**的字段（设置、剧情进度、阵容等）；动作清单和字段白名单在第二期要求里写清。
- 服务器启动时读 `public/content/` 的内容表（和测试用的 `loadTestContent` 同样方式）。
- 分工预定：Codex 写服务器动作和测试；Cursor 改客户端调用处；Claude 定动作清单、字段白名单并验收。

## 3. 第三期：联机功能（第二期验收后派发）

- 好友（按玩家名字加好友、同意 / 拒绝）、排行榜（地宫最深层、无尽最长连胜，每日 / 总榜）。
- 组队打怪：服务器推送用 **SSE**（`text/event-stream`，Node 自带，不用装 WebSocket 库）+ 普通请求发指令；战斗规则已经支持多个队伍（按 owner 分）。
- 具体要求在第二期验收后写。

## 4. 不在本计划内（以后单独决定）

- 部署和云服务器、真实短信服务商、PostgreSQL 上线、ICP 备案、实名认证和防沉迷、版号、真实支付。每一项都要用户先同意（涉及购买或开账号）。

## 7. 第一期验收清单

- [ ] 没登录进不了游戏；验证码规则全部按 1.2。
- [ ] 同一手机号第二处登录 → 第一处 10 秒内弹出「你的账号在另一台设备上登录了」，之后不再写存档。
- [ ] localStorage 里没有存档（只有 token 和改名后的旧存档）。
- [ ] 每次 `commit()` 都在约 1 秒内写到服务器；刷新页面进度不丢。
- [ ] 断开服务器 → 遮罩挡住操作；恢复 → 自动续上，断网期间的最后一份存档被传上去。
- [ ] 旧本地存档能带进新账号，带完本地那份改名保留。
- [ ] 409、426、存档太新都有正确的提示和处理。
- [ ] `server:restore` 能把存档回滚到指定 rev。
- [ ] 全部测试通过；GDD §12 更新；截图证据齐全。
