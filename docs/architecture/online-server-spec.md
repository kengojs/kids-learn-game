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
| `POST /api/auth/password-login`（2026-12-05） | `{ phone, password }` | 同 login，多 `hasPassword` | 400 `bad_phone` / `no_password`（没账号或没设密码，回答一样）/ `bad_password`（带 `triesLeft`）；429 `locked`（带 `retryAfterMs`） |
| `POST /api/auth/password`（2026-12-05，要登录） | `{ password }` | `{ ok: true }` | 422 `weak_password` |
| `POST /api/auth/resume` | — | 同上（带 `hasPassword`） | 401 `kicked` / `expired` / `invalid` |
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
- 短信经 `SmsSender` 接口发送。`DevSms`（默认）把验证码打印在服务器日志里，并在 `SMS_PROVIDER=dev` 时放进返回的 `devCode`（方便本机测试）；`SMS_PROVIDER=tencent` 用 `TencentSms`（`server/sms/tencent.ts`，腾讯云短信 API 2021-01-11，TC3 签名，无 SDK 依赖，与 en-admin 同一账号与签名，验证码模板 2802922）。腾讯拒发时抛 502，验证码不入库。
  **真实短信服务商以后接，需要用户开账号，不在本期做。**
- 第一次用某手机号登录即自动注册账号。

**密码登录（2026-12-05，用户要求）**
- 密码是可选的：账号仍然只能用手机号 + 验证码创建；登录后在勇者页「账号」里设置或修改密码（`POST /api/auth/password`，要登录，不问旧密码）。忘了密码 = 用验证码登录后重设。
- 规则 6–20 个字符（emoji、汉字各算一个），什么字符都可以，不能全是空格（`src/core/api/password.ts`，客户端和服务器共用）。
- 库里只存 scrypt 加盐哈希（`passwords` 表：`scrypt$盐$哈希`），比对用恒定时间。
- 同一账号连续输错 5 次，密码登录锁 15 分钟（验证码登录不受影响）；输对或重设密码清零。
- 没有账号和没设密码都回答 `no_password`，不暴露号码是否注册过。登录成功和验证码登录一样：发新 token、顶掉旧会话。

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

### 1.6 部署开关（2026-12-05，部署前的代码准备）

服务器（`server/main.ts`）全部用环境变量配置；不设时都是本机开发的安全默认值：

| 变量 | 默认 | 作用 |
|---|---|---|
| `PORT` / `HOST` | 8787 / `::1` | `::1` 只有本机能连；要让别的机器连，设 `HOST=::` 或 `0.0.0.0`，前面放反向代理 |
| `CORS_ORIGINS` | 空 | 另外允许跨域调用的网页来源（逗号分隔）。App 自己的来源（`https://localhost`、`capacitor://localhost`，`server/http.ts` 的 `APP_ORIGINS`）总是允许；别的来源预检返回 403 |
| `TRUST_PROXY` | 关 | `1` = 在一层反向代理后面：验证码的 IP 限流用代理加的 `X-Forwarded-For` 最后一项（前面的可能是客户端伪造的） |
| `MOCK_PURCHASE` | 关（`DEV_CHEATS=1` 时开） | 开 = `POST /api/purchase` 不付钱就给会员；关 = 403 `purchase_disabled`，付费界面提示「支付还没开通」。接真实支付前正式服务器必须关 |
| `ALLOW_LEGACY_IMPORT` | 关 | `1` = 账号的第一份存档整份采用客户端的（只给旧本地存档迁移用）；关 = 只取白名单字段 |
| `SMS_PROVIDER=dev` | — | 验证码放进返回值（只限测试）；没开 `DEV_CHEATS` 时启动会打印警告 |
| `SMS_PROVIDER=tencent` | — | 真实短信；需要 `TENCENT_SMS_SECRET_ID/SECRET_KEY/APP_ID/SIGN/TEMPLATE`，可选 `TENCENT_SMS_PARAMS`（逗号分隔，`{code}` 换成验证码）、`TENCENT_SMS_REGION`（ap-guangzhou）；缺项启动即退出 |

客户端：网页版接口地址是页面旁边的 `api`（开发时 `/api`，放在 `https://域名/game/` 下时就是 `/game/api`）；安卓包没有代理，打包时用 `VITE_API_BASE=https://域名/game npm run cap:sync` 写入完整地址（`src/app.ts` 的 `apiBase`，会补上 `/api`）。
健康检查 `GET /api/health`（不要登录、不要客户端版本）给部署脚本和监控用。服务器打包成只依赖 Node 的单个目录（SSR 构建把 ts-fsrs 打进去）。
**部署流程、脚本和 Nginx 配置在 `deploy/`（`deploy/README.md`）**：`npm run deploy:pack` 打包，服务器上 `install.sh` 安装或更新（失败自动切回上一版）、`rollback.sh` 回退，systemd 服务 `yuling-server`，每日备份 `yuling-backup.timer`（`deploy/backup.mjs`，`VACUUM INTO`，保留 14 天）。
安卓包的页面来源是 `https://localhost`，WebView 不允许它调用 `http://` 的地址（混合内容），所以**安卓包要连的服务器必须是 HTTPS**。

部署结构（建议）：反向代理（Nginx / Caddy）负责 HTTPS 证书，把 `/api` 转给 `HOST=::1` 的 Node 服务器、加 `X-Forwarded-For`，并托管 `dist/` 里的网页；服务器设 `TRUST_PROXY=1`。
还没做：真实短信、真实支付、PostgreSQL、数据库每日备份、进程守护和监控（见 §4）。测试 `tests/unit/server-deploy.test.ts`。

## 2. 第二期：服务器算结果（2026-11-25 派发；主力 Cursor，Codex 复查，Claude 验收）

目标：**所有会产生或消耗东西的操作都由服务器用同一套规则算**。客户端改本地数据、伪造请求都拿不到东西。
战斗过程仍在客户端跑（流畅），服务器只认「开战票据 + 结算」，并做合理性检查；整场战斗重算以后再做。

### 2.1 总体做法

- **动作表** `src/core/actions/`（新，客户端和服务器共用，不依赖 Phaser）：
  ```ts
  export interface ActCtx { rng: Rng; now: number; day: number; dev: boolean }
  export type Action = (s: SaveData, args: any, ctx: ActCtx) => unknown;   // 返回给客户端的 result
  export const ACTIONS: Record<string, Action>;
  export class ActError extends Error { constructor(public code: string, public detail?: string) }
  ```
  每个动作：先**检查参数和条件**（类型、存在、拥有、够不够、领过没有），不通过就 `throw new ActError('…')`，**不改存档**；
  通过后调用 `src/core/` / `src/story/` 里**现有的规则函数**（不要另写一份规则）。动作必须是同步函数。
- **规则函数用全局存档**（`regionState`、`addItem` 等读 `S()`）。所以执行动作的唯一入口 `runAction(save, name, args, ctx)` 必须：
  深拷贝存档 → `setSave(拷贝)` → 执行 → 成功则返回拷贝，失败则存档原样不动。服务器单线程、动作同步，所以安全。
- **接口**（Claude 已写进 `src/core/api/api.ts`，不许改签名）：
  `act(name, args, baseRev) → { rev, updatedAt, save, result }`；`POST /api/act`，请求体 `{ name, args, baseRev }`。
  失败：409 `conflict`（带 `server`，同第一期）、422 `{ error: 'bad_action', code, detail }` → `ActionError`、
  402 `locked`（订阅过期，见 2.5）→ `ActionError('locked')`。
- **服务器**（`server/routes/act.ts`、`server/content.ts`）：启动时从 `CONTENT_DIR`（默认 `public/content`）读内容表并 `setContent`，再 `initFsrs()`（长期复习的排程器）后才开始接请求（`prepareServerRules`；2026-11-26 修：以前没初始化，掌握词 / 长期复习的答题一律报错丢失，答题数不够，打赢的战斗被当成没打赢，测试 `tests/unit/server-rules-ready.test.ts`）。战斗明明打赢、服务器却没记上时，结算页显示「打赢了，但没记上」和原因，不再写「这次没打赢」
  （同 `tests/unit/helpers.ts` 的 `loadTestContent`）。每次动作：取存档 → `migrate` → 做「日常整理」（2.4）→ `runAction`，
  随机数用 `makeRng(crypto.randomInt(2 ** 32))` → 存成新的一次写入（`rev + 1`，进历史）→ 返回。
- **客户端**：`src/core/progress/act.ts` 导出 `act(name, args)`：
  - 和第一期的上传排在**同一条队列**里（先把排队的 PUT 传完，再发动作；动作在路上时新的 PUT 等它），这样 `baseRev` 永远对。
  - 成功后用 `replaceSave(next)` **原地替换**当前存档对象的内容（不是换一个新对象），场景里早先拿到的 `const s = S()` 仍然有效。
  - 409 → 同第一期（拉服务器存档、提示、回村子），不自动重发动作。断网 → 同第一期遮罩，**动作不自动重发**（返回失败，界面恢复按钮）。
  - 界面：动作在路上时挡住点击（同一个透明遮罩即可，超过 400 ms 才显示小转圈），避免连点。
  - mock（`VITE_API=mock`、单元测试）的 `act` 在本地用同一个 `runAction` 执行。
- 场景里所有「`规则函数(S(), …)` + `commit()`」改成 `await act('名字', 参数)`，用返回的 `result` 显示（获得了什么、成功失败）。
  调试作弊按钮（村子菜单里 +1000 金币等）改成 `debug.grant` 动作，**只有服务器 `DEV_CHEATS=1` 时可用**。

### 2.2 动作清单（第一批，全部要做）

| 动作 | 参数 | 用的规则函数（现有） | 服务器额外检查 |
|---|---|---|---|
| `battle.start` | `{ kind:'region', regionId, battleId }` 或 `{ kind:'dungeon' }` | 地宫：`dungeonBattle(run, rng)` 由**服务器**抽怪 | 关卡：区域已开、该战斗是当前章节的战斗或以前赢过（可重打）；地宫已解锁。生成票据存进 `s.online.ticket`（见下），返回票据（含地宫怪物名单） |
| `battle.finish` | `{ ticketId, won, vit:{hp,mp}, potions:{id:n}, pets:[uid] }` | 照 `Battle.ts` 现在结束时的顺序：`afterBattle`、`battleRewards`、`recordBattle`、`dungeonWin`、`claimFloorReward` | 见 2.3 |
| `learn.answer` | `{ itemId, source, questionType, correct, ms }` | `answer()` | 题目存在；`ms ≥ cfg.actMinAnswerMs`（默认 600）；每分钟最多 `cfg.actMaxAnswersPerMin`（默认 40） |
| `explore.chest` / `explore.finish` | `{ regionId, exploreId, index }` / `{ regionId, exploreId }` | `openChest` / `finishExplore` | 探索属于已开区域；宝箱没开过 |
| `story.tags` | `{ regionId, knot, tags:[{tag,arg}] }` | `applyTags` | 每个 tag 必须出现在该区域故事内容的这个 knot 里（服务器读内容表核对），否则 `bad_tag` |
| `story.finish` | `{ regionId, knot, vars }` | `finishReading` / `bondSceneSeen`，存 `vars` | knot 存在；章节顺序不能跳 |
| `village.rest` | `{ regionId }` | `fillAll`，记 `rested:<knot>` | 当前章节已读、下一步是这一章的战斗、这一章还没休息过（`restOpen`，GDD §3.5） |
| `storyPet.claim` | `{ regionId }` | `grantStoryPet` | 区域已通关 |
| `checkin.claim` | `{}` | `checkIn` | 用服务器的日期（2.4） |
| `quest.accept` / `quest.turnIn` | `{ regionId, questId }` | `acceptQuest` / `turnIn` | 状态对 |
| `commission.claim` | `{ id }` | `claimCommission` | |
| `shop.buy` / `shop.sell` / `item.sell` / `item.use` | `{ entry, currency, n }` / `{ uid }` / `{ id, n }` / `{ id }` | `buy` / `sell` / `sellItem` / `useItem` | `n` 是 1–99 的整数 |
| `equip.wear` / `equip.remove` | `{ uid }` / `{ slot }` | `equip` / `unequip` | |
| `forge.enhance` / `forge.reroll` / `forge.salvage` / `forge.synthesize` | `{ uid }` / `{ uid }` / `{ uid }` / `{ uids }` | `enhance` / `reroll` / `salvage` / `synthesize` | |
| `gem.socket` / `gem.remove` / `gem.merge` | `{ uid, socket, gemId }` / `{ uid, socket }` / `{ gemId }` | `socketGem` / `removeGem` / `mergeGems` | |
| `egg.hatch` | `{ id, allRight }` | `hatchEgg` | `allRight` 只在最近 5 分钟内最后 `cfg.hatchQuestions` 次 `learn.answer` 都答对时才算 true |
| `pet.evolve` / `pet.rename` / `pet.release` / `pet.setActive` | `{ uid, evoId }` / `{ uid, name }` / `{ uid }` / `{ uid }` | `evolve` / `renamePet` / `releasePet` / 设 `activePet` | 名字 1–8 个字 |
| `points.alloc` / `points.reset` | `{ target:'hero'\|uid, stat }` / `{ target }` | `allocHero` / `allocPet` / `resetPoints` | |
| `hero.rebirth` / `class.choose` / `skill.learn` / `skill.upgrade` | `{ element }` / `{ cls }` / `{ id }` / `{ id }` | `rebirth` / `chooseClass` / `learnSkill` / `upgradeSkill` | |
| `vitals.drink` / `vitals.fillAll` | `{ id }` / `{}` | `drinkOutside` / `fillAll` | |
| `profile.create` / `profile.edit` | `{ heroName, avatar }` / `{ heroName?, avatar }` | `CreateHero.ts` 现在的逻辑（含改名扣金币、全服唯一名） | create 只在还没有 profile 时 |
| `debug.grant` | `{ gold?, points? }` | | 只在 `DEV_CHEATS=1` |

已有的 `purchase`（订阅）、`claimName` 不变。上面没列、但实际在场景里改存档产出东西的地方，照同样方式补成动作，并在交接报告里列出来。

### 2.3 战斗票据和结算检查

- 票据 `s.online.ticket = { id, kind, regionId?, battleId?, floor?, roster?, startedAt, answersAtStart }`（`answersAtStart` = 当时 `s.stats.answered`）。
  `s.online` 是**服务器专用字段**，客户端写不进去（2.4 白名单）。新的 `battle.start` 覆盖旧票据。
- `battle.finish` 检查，任何一条不过就 `ActError`，票据作废：
  1. `ticketId` 等于当前票据；票据不超过 `cfg.ticketMaxMinutes`（默认 30）分钟。
  2. 本场答题数 `s.stats.answered - answersAtStart ≥ 敌人总数`（战斗靠答题出手，赢了至少每个敌人一题）。
  3. 用时 `now - startedAt ≥ 本场答题数 × cfg.actMinAnswerMs`。
  4. 赢的话：英雄等级 ≥ 战斗推荐等级 − `cfg.actMaxUnderLevel`（默认 8）。地宫按层数对应的等级。
  5. `pets` 都是自己的宠物、不超过上阵数；`potions` 自己有，扣掉。`vit` 夹在 0 到最大值之间。
- **击杀数由服务器根据票据算**（赢 = 这场战斗 / 地宫名单的敌人全部击杀），客户端发来的击杀不认。输了只做 `afterBattle`（和现在一样，地宫的倒下规则照旧）。
- 返回 `result` = 现在 `BattleEnd` 需要的东西（`gains`、升级、地宫奖励等），`BattleEnd` 场景照它显示。

### 2.4 `PUT /api/save` 字段白名单、日常整理

- 第二期起，`PUT /api/save` **只接受这些字段**，其余一律用服务器那份（客户端改了也无效，不报错）：
  `settings`（但 `clockOffsetDays` 用服务器的值；只有 `DEV_CHEATS=1` 才接受客户端的）、`skills.loadout`（只能是已拥有的技能、不超过 `skills.slots`）、
  `currentRegion`（只能是已开放的区域）、`learn.grade` / `learn.band` / `learn.placed`、`regions[*].vars`、`savedAt`。
- 白名单合并写在服务器一个函数里 `mergeClientSave(server, client)`，有单测；不合法的值直接丢弃，用服务器的。
- **日常整理**：每次 `GET /api/save` 和每个动作前，服务器用**自己的日期**（忽略存档里的 `clockOffsetDays`，除非 `DEV_CHEATS=1`）跑
  `rollCommissions`、清理过期票据。客户端 `Boot.ts` 里的 `rollCommissions(s); commit()` 删掉。
- 结算和规则里用到的「今天」「现在」在服务器上一律来自服务器时钟（测试里可注入）。

### 2.5 订阅

- 订阅过期时（服务器按自己的订阅记录判断，同 `GET /api/subscription`），**所有动作**返回 402 `locked`。
  这和现在客户端一致：`locked()` 时 `go()` 把每个界面都送去付费页。`purchase` 不是动作，照常可用。

### 2.6 配置（数据驱动，写进 `common.xlsx` 的 config，经 `npm run content` 生成）

`actMinAnswerMs`（600）、`actMaxAnswersPerMin`（40）、`actMaxUnderLevel`（8）、`ticketMaxMinutes`（30）、`hatchQuestions`（按孵蛋场景现在的题数）。
加配置用 `tools/content/` 里的补丁脚本方式（参考 `patch-spell-stats.mjs`），不要手改生成的 JSON。

### 2.7 测试（`tests/unit/server-act*.test.ts`、`tests/unit/online-act*.test.ts`）

- 每个动作至少一个「正常成功」测试（通过服务器 `createApp` + 内存 Store 调用，或直接 `runAction`）。
- 作弊 / 异常（每条一个测试）：领过的签到 / 宝箱 / 任务再领被拒；没有票据结算；票据不对；答题太快；等级差太多；
  伪造击杀无效；用没有的药水；伪造 `allRight`；改 `clockOffsetDays` 刷签到无效；PUT 里改金币 / 装备 / 等级被忽略；
  `debug.grant` 在非开发模式被拒；失败的动作不改存档、不加 `rev`。
- 客户端：`act` 和上传排同一队列（PUT 在路上时发动作会等它）、`replaceSave` 原地替换后旧引用看到新值、409 / 断网 / 被顶号时动作的处理。

### 2.8 完成标准

`npm run content`、`npx tsc --noEmit`、`npm test` 全部通过；`npm run server` + 游戏能完整玩一遍：
登录 → 签到 → 打一场仗拿奖励 → 强化一件装备 → 商店买东西 → 孵蛋 → 刷新页面，数据都在。GDD §12 更新（动作表、白名单、检查规则）。

## 3. 第三期：联机功能（2026-11-25 派发；主力 Cursor（auto 模型），Codex 复查，Claude 验收）

三件事：**好友**、**排行榜**、**组队打怪**。服务器仍然是唯一能改存档的地方（第二期的规则全部照旧）。

### 3.0 共同要求

- **孩子安全**：没有任何自由文字聊天、私信、头像上传。玩家之间只看得到**勇者名字、头像、冒险等级、是否在线**。
  手机号、userId 以外的账号信息永远不出服务器（接口里的玩家 id 用 `playerId` = 现有的 userId 即可，但不返回手机号）。
- 一个玩家用一个对外的「名片」：`PlayerCard { playerId, name, avatar, level, online }`（`name` = `profile.heroName`，`avatar` = `profile.avatar`，
  `level` = `adventure.level`；`online` 见 3.4）。
- 所有新接口都要登录（`Authorization: Bearer`），被顶号的 token 一律 401（同第一期）。
- 规则不重写：组队战斗用 `src/core/battle/battle.ts` 的 `createBattle`（`friends` 参数）、`beginRound`、`runRound`；结算用
  `afterBattle(save, b, owner)`、`battleRewards`、`recordBattle`、`storyBattleWon`；答题用第二期 `learn.answer` 动作的同一套检查。
  需要给规则函数加 `owner` 参数时，默认值保持原行为，原有测试照样通过。
- 新的调参项全部进 `common.xlsx › config`（补丁脚本 `tools/content/patch-social-config.mjs`）：

  | key | 值 | 意思 |
  |---|---|---|
  | `friendMax` | 50 | 好友上限 |
  | `friendReqPerDay` | 20 | 每天最多发出的好友申请 |
  | `friendPendingMax` | 20 | 待处理的申请最多几条（超出的旧申请自动过期） |
  | `rankTop` | 50 | 排行榜显示前几名 |
  | `partyMax` | 3 | 一队最多几人（含队长） |
  | `partyRoundSec` | 60 | 每回合等队员下指令的最长秒数，超时按「防御」 |
  | `partyDropSec` | 30 | 推送断开多久算掉线（掉线的人每回合自动「防御」） |
  | `partyInviteMin` | 5 | 邀请几分钟后失效 |
  | `partyIdleMin` | 10 | 队伍多久没开打 / 没人操作就解散 |

### 3.1 接口约定（Cursor 写进 `src/core/api/api.ts`，`http.ts` 和 `mock.ts` 都实现；签名按这里）

```ts
export interface PlayerCard { playerId: string; name: string; avatar: string; level: number; online: boolean }
export interface FriendList { friends: PlayerCard[]; incoming: PlayerCard[]; outgoing: PlayerCard[] }
export type RankBoard = 'dungeon' | 'endless' | 'pk'; // pk: PK 挑战榜 (GDD §12.3.3); rank 0 rows = players with no PK points yet
export type RankPeriod = 'day' | 'all';
export type RankScope = 'all' | 'friends';
export interface RankRow { rank: number; value: number; player: PlayerCard }
export interface RankPage { board: RankBoard; period: RankPeriod; scope: RankScope; rows: RankRow[]; me: RankRow | null }
export interface PartyMember { player: PlayerCard; ready: boolean; connected: boolean }
export interface PartyView {
  id: string; hostId: string; battle: { kind: 'region'; regionId: string; battleId: string; name: string; recLevel: number };
  members: PartyMember[]; state: 'lobby' | 'fighting' | 'over';
}
/** one server push (SSE `event:` name = type) */
export type ServerEvent =
  | { type: 'hello'; serverTime: number }
  | { type: 'friends'; list: FriendList }                       // 名单有变化（新申请、对方同意、上下线）
  | { type: 'invite'; inviteId: string; from: PlayerCard; party: PartyView; expiresAt: number }
  | { type: 'party'; party: PartyView | null }                  // 队伍有变化；null = 我已不在队伍里
  | { type: 'round'; partyId: string; round: number; battle: unknown; deadline: number; waiting: string[] } // 新回合：整场战斗状态
  | { type: 'submitted'; partyId: string; waiting: string[] }   // 谁还没下指令（playerId）
  | { type: 'events'; partyId: string; events: unknown[]; battle: unknown } // 这回合的结果（BEvent[]）和之后的状态
  | { type: 'end'; partyId: string; result: 'win' | 'lose'; mine: ActResult }  // 我的结算：新存档、rev、BattleFinishResult
  | { type: 'save'; rev: number; updatedAt: number; save: unknown } // 服务器在别处改了我的存档（例如组队里答题）
  | { type: 'kicked' };                                         // 账号在别处登录，推送结束

// Api 新增：
getFriends(): Promise<FriendList>;
requestFriend(name: string): Promise<{ ok: true }>;          // 按勇者名字；错误码见 3.2
respondFriend(playerId: string, accept: boolean): Promise<{ ok: true }>;
removeFriend(playerId: string): Promise<{ ok: true }>;
getRank(board: RankBoard, period: RankPeriod, scope: RankScope): Promise<RankPage>;
createParty(regionId: string, battleId: string): Promise<PartyView>;
inviteToParty(partyId: string, playerId: string): Promise<{ ok: true }>;
answerInvite(inviteId: string, accept: boolean): Promise<PartyView | null>;
leaveParty(partyId: string): Promise<{ ok: true }>;
startParty(partyId: string): Promise<{ ok: true }>;          // 只有队长；所有人 ready 才能开
setReady(partyId: string, ready: boolean): Promise<{ ok: true }>;
partyCommand(partyId: string, round: number, cmds: Record<string, unknown>, answer?: { itemId: string; source: string; questionType: string; correct: boolean; ms: number }): Promise<{ ok: true }>;
/** open the push stream; calls onEvent for each event until close() or the server ends it */
openEvents(onEvent: (e: ServerEvent) => void, onClose: (why: 'closed' | 'kicked' | 'error') => void): { close(): void };
```

错误统一用 `ActionError(code, detail)`（HTTP 422 / 403 / 404 / 409），`detail` 是给孩子看的中文。

### 3.2 好友

- 路由：`GET /api/friends`、`POST /api/friends/request {name}`、`POST /api/friends/respond {playerId, accept}`、`DELETE /api/friends/:playerId`。
- 按**勇者名字**（`names` 表，和创建角色的名字检查同一张表，大小写 / 全半角按现有 `name_key` 规则）找人。错误码：
  `no_player`「没有叫这个名字的勇者」、`self`、`already_friends`、`already_sent`、`friend_full`（任一方满 `friendMax`）、`too_many_requests`（当天超 `friendReqPerDay`，按服务器日期）。
- 对方已经向我发过申请时，我再申请 = 直接成为好友。拒绝不通知对方（对方的「已发出」里悄悄消失）。删除是双向的。
- 表：`friends(a, b, since)`（a<b 存一行）、`friend_requests(from_id, to_id, at)`；都进 `Store` 接口，内存库测试。
- 每次变化给双方在线的推送流发 `friends` 事件（整份名单）。

### 3.3 排行榜

- 两个榜：`dungeon` = 地宫闯关最高层（`dungeon.cleared`），`endless` = 无尽最长连胜（`dungeon.endlessBest`）。
- 两个周期：`all`（历史最好）和 `day`（**服务器日期**当天打出的最好成绩；`day_key` 用第二期日常整理的同一个日期函数）。
- 两个范围：`all` 全服、`friends` 我和我的好友。
- 写入时机：服务器上任何动作 / 组队结算之后，比较新旧存档的这两个数，变大才写（`rank(board, period_key, player_id, value, at)`，`period_key` = `'all'` 或日期）。
  服务器启动时用现有存档补一次 `all`（只增不减）。
- 排序：值大在前；同值先达到的在前（`at` 小）。`rows` 取前 `rankTop`；`me` 总是带上（不在榜上则 `null`）。值为 0 的不上榜。
- 路由：`GET /api/rank?board=&period=&scope=`。

### 3.4 推送流和在线

- `GET /api/events`：`text/event-stream`，每条 `event: <type>\ndata: <json>\n\n`；连上先发 `hello`；每 15 秒发一行注释 `: ping` 保活。
  **token 放 `Authorization` 头**，所以客户端**不用 `EventSource`**，用 `fetch` 读 `ReadableStream` 自己按行解析（`http.ts` 已有带 token 的 fetch）。
- 一个账号同时只保留一条流：新流打开时关掉旧流。账号被顶号时给旧流发 `kicked` 然后关闭。
- `online` = 这个玩家现在有一条打开的推送流。上线 / 下线时给在线的好友发 `friends`。
- 断线重连：客户端 1s、2s、5s、10s 重试（同第一期 `RETRY_MS`）；重连后服务器补发当前的 `party`（和进行中的 `round`），客户端按状态恢复。
- 服务器端用一个 `Hub`（`server/hub.ts`）管理 `playerId → 流`，`createApp` 注入，测试可直接读推送。

### 3.5 组队打怪

**流程**
1. 队长在村子的「组队」页选一场**自己已经打开的**区域战斗（和 `battle.start` 同样的检查：区域开放、这场仗已解锁），`createParty` → 队伍进 `lobby`，队长 `ready`。
2. 队长从好友列表里**只能邀请在线好友**；对方任何场景下都会弹出邀请框（「XX 邀请你一起打 YY」[一起去] [下次吧]），`partyInviteMin` 分钟失效。
   一个人同时只能在一个队伍里；正在单人战斗中的人也能收到邀请，但要打完才能加入（`busy`）。
3. 加入者点「准备好了」；所有人 ready 后队长「开打」→ `fighting`，服务器 `createBattle(队长存档, battleId, rng, 其他队员 [{save, owner: playerId}])`，
   **owner 一律用 playerId**（队长也是，不用 `ME`）。
4. 每回合：服务器 `beginRound` → 给全队推 `round`（整场状态 + 截止时间 + 还在等谁）。
   每个人只给**自己 owner 的单位**下指令（`partyCommand`，`round` 必须是当前回合，单位 key 必须属于自己，否则 `not_yours` / `stale_round`）。
   需要答题的指令（`needsQuestion`）必须带 `answer`：服务器对**这个人的存档**跑和 `learn.answer` 完全相同的检查和记分（速度、频率、itemId、source 由服务器重算），
   结果决定 `correct[unitKey]`，并给他推 `save`。
   所有**在线且活着**的人都提交了，或到了 `partyRoundSec` → 没提交的人的勇者按 `{kind:'defend'}`、宠物按 `defend` → `runRound` → 推 `events`。
5. 打完（`b.result`）→ 每个人分别结算到**自己的存档**（一次写入、rev+1）：
   - `afterBattle(save, b, playerId)`（血量魔力按他自己单位的剩余）；
   - 赢了：`battleRewards`（击杀数用这场的怪物名单，同第二期票据规则）、`recordBattle`；
     `storyBattleWon` **只对「这场仗正是他主线下一场」的人**调用（不能帮人跳章节；做不到判断时就只给队长调）；
   - 输了：只有 `afterBattle`；
   - 推 `end`（`mine` = 他自己的 `{rev, updatedAt, save, result}`），然后更新排行榜（3.3）。
6. 结算后队伍回到 `lobby`（可以再打一次），或 `partyIdleMin` 没动静解散。

**掉线、离开、顶号**
- 推送流断开超过 `partyDropSec` 的人算掉线：每回合自动防御，不等他；重连回来接着下指令。
- 战斗中主动离开（`leaveParty`）= 他的单位留在场上自动防御，结算时他**只拿 `afterBattle`，不拿奖励**。
- 全队都掉线 / 离开 → 战斗作废（谁也不结算、不扣东西），队伍解散。
- 队长离开 lobby → 队伍解散并通知所有人；战斗中队长离开不影响战斗。
- 被顶号的人等同掉线。
- 组队战斗中，客户端**不上传存档、不发其他动作**（Battle 场景期间 `act()` 队列只走 `partyCommand`）；服务器的 `save` / `end` 推送用 `replaceSave` + 更新 rev。

**防作弊**（服务器测试都要有）：给别人的单位下指令、旧回合的指令、没 `answer` 却声称答对、同一回合交两次（第二次 `already_sent`）、
没被邀请就加入、邀请过期、离线好友邀请、不是好友邀请、队长以外的人 `startParty`、没 ready 就开打、超员。

**客户端画面**
- 村子顶栏加一个按钮「👥 伙伴」（放得下的位置，按钮用 `kit.ts` 的 `Button`），打开新场景 `Social`：三个页签 **好友 / 排行榜 / 组队**。
  - 好友：输入名字加好友（`askText`），收到的申请 [同意] [拒绝]，好友列表（在线的亮绿点），删除要二次确认。
  - 排行榜：榜（地宫闯关 / 无尽连胜）× 周期（今天 / 总榜）× 范围（全服 / 好友）切换；前 50 名 + 底部固定一行「我」。
  - 组队：选战斗（只列已打开的区域战斗）→ 建队 → 邀请在线好友 → 队员列表和 ready 状态 → 开打。
  - **长列表都在固定区域里滚动（`scrollList`），不撑大面板。**
- 邀请弹框放在一直存在的 `OnlineOverlay` 场景里，任何场景都能弹。
- 战斗：复用 `Battle.ts` 的画面，加一个「组队模式」驱动：状态和回合结果来自推送，不在本地 `runRound`；
  画面显示所有队员的勇者和宠物（名字标在头上）、本回合倒计时、「等 XX 下指令…」；我答完题后显示「等队友…」。
  结算画面用 `end` 里我的结果，复用 `BattleEnd`。
- `mock.ts`（`VITE_API=mock`）：好友和排行榜返回空列表，组队相关接口返回 `ActionError('offline', '单机模式不能组队')`，`openEvents` 只发 `hello`。

### 3.6 测试（`tests/unit/server-social*.test.ts`、`server-rank*.test.ts`、`server-party*.test.ts`、`online-social*.test.ts`）

- 服务器用 `createApp` + 内存 Store + 注入时钟 / 随机数；推送用 `Hub` 直接读，或真起 `node:http` 用 fetch 读流。
- 好友：3.2 每个错误码；互相申请直接成好友；删除双向；上下线推 `friends`。
- 排行榜：动作后上榜、只增不减、`day` 跨天清零、同值按时间、`friends` 范围、`me`、启动补榜。
- 组队：两人、三人完整打赢一场，每人存档都拿到奖励且 rev 各加一；超时自动防御；掉线 / 离开 / 全员掉线作废；3.5 防作弊全部；
  `storyBattleWon` 不帮人跳章节。
- 客户端：`http.ts` 的流解析（分块到达、一条消息跨两块、注释行、断开重连）；`save` / `end` 推送更新存档和 rev。

### 3.7 完成标准

`npm run content`、`npx tsc --noEmit`、`npm test`（现有 576 个 + 新测试）全部通过；GDD §12 加「联机：好友、排行榜、组队」一节；
`AGENTS.md` 规则照旧（不安装、不提交到 main、不 push、不合并、**不启动也不留下任何开发服务器**）。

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
