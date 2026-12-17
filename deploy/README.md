# 语灵勇者 · 服务器部署流程

适用：CentOS / Rocky / 阿里云 Linux（systemd），已经有 Nginx 和 HTTPS 证书，游戏放在已有域名下的子路径
`https://你的域名/game/`。下面的 `你的域名` 都换成你自己的。

部署后的样子：

```
浏览器 / 安卓 App ──HTTPS──▶ Nginx（证书）
                               ├─ /game/       → /opt/yuling/current/web/   （网页游戏）
                               └─ /game/api/   → http://127.0.0.1:8787/api/ （Node 服务器，只听本机）
Node 服务器（systemd: yuling-server，用户 yuling）
  数据库  /var/lib/yuling/server.sqlite
  备份    /var/lib/yuling/backups/   （每天 03:30，保留 14 天）
  设置    /etc/yuling/server.env
  版本    /opt/yuling/releases/<版本名>/ ，/opt/yuling/current 指向正在用的那个
```

---

## 0. 本机打包（Windows，在项目目录）

```powershell
npm run deploy:pack
```

得到两个文件（都在 `release/`，不进 git）：

- `yuling-<版本>-<日期-时间>.tar.gz`：网页、服务器、部署脚本（约 340 MB，主要是美术和语音）
- `install.sh`：安装脚本（包里也有一份，单独放一份方便第一次用）

上传到服务器，例如：

```powershell
scp release\yuling-0.1.0-20261205-1750.tar.gz release\install.sh root@你的服务器:/root/
```

## 1. 服务器上第一次准备（只做一次）

1. **装 Node 24**（服务器用 Node 自带的 SQLite，需要 22.13 以上）：

   ```bash
   curl -fsSL https://rpm.nodesource.com/setup_24.x | sudo bash -
   sudo dnf install -y nodejs        # 老系统用 yum
   node -v                           # 应该是 v24.x
   ```

2. **SELinux 工具**（有 SELinux 的系统，安装脚本会用到；没有也能跑，会退回 chcon）：

   ```bash
   sudo dnf install -y policycoreutils-python-utils
   ```

3. **运行安装脚本**（第一次只建用户、目录、服务和设置文件，然后停下）：

   ```bash
   cd /root
   sudo bash install.sh yuling-0.1.0-20261205-1750.tar.gz
   ```

4. **检查设置** `/etc/yuling/server.env`。默认就是正式服务器该用的值；**不要**打开
   `SMS_PROVIDER=dev`、`DEV_CHEATS`、`MOCK_PURCHASE`、`ALLOW_LEGACY_IMPORT`（原因写在文件里）。
   **时区**：`yuling-server.service` 里固定了 `TZ=Asia/Shanghai`。“一天”（每日刷新、后台统计）都按服务器本机时区切，
   不要去掉这一行。后台统计的原始数据保留天数是 `ANALYTICS_RETENTION_DAYS`（默认 90）。

5. **配置 Nginx**：把 `/opt/yuling/current/deploy/nginx-game.conf` 里的几个 `location` 块，放进你域名
   已有的那个 `server { listen 443 ssl; ... }` 里面（或者存成 `/etc/nginx/conf.d/yuling-game.locations`，
   在那个 server 块里加一行 `include conf.d/yuling-game.locations;`）。子路径不是 `/game/` 的话，把文件里的
   `/game/` 全部换掉。这个文件也开了 gzip（脚本和内容表小约 70%），带哈希的脚本缓存一年、内容表每次校验、图片和语音缓存一天；
   **以前已经配过的，也要把新的 `location /game/` 块整个换上**。然后：

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

6. **再运行一次安装脚本**，这次会启动服务器并做健康检查：

   ```bash
   sudo bash install.sh yuling-0.1.0-20261205-1750.tar.gz
   ```

7. **检查**：

   ```bash
   curl https://你的域名/game/api/health        # {"ok":true,...}
   systemctl status yuling-server
   ```

   浏览器打开 `https://你的域名/game/`，应该看到登录页。

## 2. 以后每次更新

### 2.1 在服务器上从 git 部署（推荐，2026-12-17 起）

服务器上有一份项目的 git 仓库：`/data/kids-learn-game-main`（GitHub `kengojs/kids-learn-game` 的 main 分支）。
在本机把改动提交并推送到 GitHub，然后在服务器上运行一条命令：

```bash
cd /data/kids-learn-game-main && sudo bash deploy/update.sh
```

`deploy/update.sh` 会依次：

1. `git pull --ff-only` 拉取最新的 main（项目目录里有改过的文件时会停下来，不会覆盖）；
2. `package-lock.json` 变了（或还没有 `node_modules`）才运行 `npm ci`，走服务器的腾讯云 npm 镜像；
3. `npm run deploy:pack` 构建：内容表、类型检查、网页、服务器，包放在 `release/`（只留最新两个）；
4. `deploy/install.sh` 安装：切换 `current`、重启服务器、健康检查，新版本起不来会自动切回上一版。

线上已经是最新提交时会直接退出（记录在 `/opt/yuling/current/DEPLOYED_COMMIT`）。其他用法：

```bash
sudo bash deploy/update.sh --no-install   # 只拉取和构建，不动线上（先试一下能不能构建）
sudo bash deploy/update.sh --force        # 没有新提交也重新部署一次
```

一次大约 1 分钟（拉取几秒、`npm ci` 约 10 秒、构建约 45 秒），重启时游戏中断几秒。
**只部署已经提交并推送的内容**：本机还没提交的改动不会上线；如果线上跑的是没提交的版本，用这个方法会把它退回去。

服务器的 git 能连 GitHub（直接用 curl 打开 github.com 不通，但 git 可以）。连不上时用下面 2.2 的旧方法。

第一次准备这份仓库（只做一次；现在这份是 2026-12-17 用上传的压缩包对接 GitHub 做的）：

```bash
git clone --depth 1 https://github.com/kengojs/kids-learn-game.git /data/kids-learn-game-main
```

### 2.2 本机打包上传（备用）

```powershell
npm run deploy:pack
scp release\yuling-<新版本>.tar.gz root@你的服务器:/root/
```

```bash
sudo bash /opt/yuling/current/deploy/install.sh /root/yuling-<新版本>.tar.gz
```

脚本会：解包到新目录 → 切换 `current` → 重启服务器 → 健康检查。**新版本起不来会自动切回上一版**。
保留最近 5 个版本。数据库不动，存档、账号都保留。整包约 340 MB，本机上传慢时可以只传变了的文件。

## 3. 回退

```bash
sudo bash /opt/yuling/current/deploy/rollback.sh              # 回到上一个版本
sudo bash /opt/yuling/current/deploy/rollback.sh <版本名>     # 回到指定版本（ls /opt/yuling/releases）
```

只回退程序和网页，数据库不变。

## 4. 备份和恢复数据库

- 每天 03:30 自动备份到 `/var/lib/yuling/backups/`，保留 14 天（`systemctl list-timers yuling-backup.timer` 查看）。
- 手动备份：`sudo systemctl start yuling-backup.service`，结果看 `journalctl -u yuling-backup -n 5`
- **建议再把备份目录同步到另一台机器或对象存储**（只放在同一台服务器上，服务器坏了会一起丢）。
- 恢复：

  ```bash
  sudo systemctl stop yuling-server
  sudo -u yuling cp /var/lib/yuling/backups/server-<日期>.sqlite /var/lib/yuling/server.sqlite
  sudo rm -f /var/lib/yuling/server.sqlite-wal /var/lib/yuling/server.sqlite-shm
  sudo systemctl start yuling-server
  ```

- 只回滚某个玩家的存档：服务器里还保留每个账号最近的存档历史，
  `cd /var/lib/yuling && sudo -u yuling env SERVER_DB=/var/lib/yuling/server.sqlite node /opt/yuling/current/server/restore.js <手机号> <rev>`。

## 5. 日志和排错

```bash
journalctl -u yuling-server -f              # 实时日志
journalctl -u yuling-server -n 100          # 最近 100 行
systemctl restart yuling-server
```

| 现象 | 看哪里 |
|---|---|
| 网页 404 | Nginx 的 location 有没有放进 443 的 server 块；`ls /opt/yuling/current/web/index.html` |
| 网页打开但「网络断开」 | `curl http://127.0.0.1:8787/api/health`；`journalctl -u yuling-server` |
| Nginx 日志里 `Permission denied` / 502 | SELinux：`sudo setsebool -P httpd_can_network_connect 1`，`sudo restorecon -R /opt/yuling` |
| 好友、组队不及时 | `/game/api/events` 那段的 `proxy_buffering off` 是否生效 |

## 6. 登录短信（腾讯云短信）

验证码走腾讯云短信，和 en-admin 用同一个账号（SmsSdkAppId 1400881003）和签名「北京星辰永伴科技有限公司」，
验证码模板 ID **2802922**。在 `/etc/yuling/server.env` 里填：

```bash
SMS_PROVIDER=tencent
TENCENT_SMS_SECRET_ID=...        # 和 en-admin config 里 sms.secret-id 相同
TENCENT_SMS_SECRET_KEY=...       # sms.secret-key
TENCENT_SMS_APP_ID=1400881003
TENCENT_SMS_SIGN=北京星辰永伴科技有限公司
TENCENT_SMS_TEMPLATE=2802922
TENCENT_SMS_PARAMS={code}        # 模板若还有「分钟」变量，写 {code},5
```

`sudo chmod 600 /etc/yuling/server.env`，然后 `systemctl restart yuling-server`。缺任何一项，服务启动时会报出缺哪几个并退出。

验证码规则不变：6 位数字、5 分钟有效、同一号码 60 秒一次、一天 10 次、同一 IP 一小时 30 次、输错 5 次作废。
腾讯拒发时（模板未审核、余额不足、号码频控等）接口返回 502，验证码不入库，日志里有原因：
`journalctl -u yuling-server -n 50 | grep TencentSms`。

不填 `SMS_PROVIDER` 时仍是开发通道：验证码只打印在日志里（`grep DevSms`），不会发到手机。

## 7. 安卓安装包连这台服务器

```powershell
$env:VITE_API_BASE = "https://你的域名/game"; npm run cap:sync; Remove-Item Env:VITE_API_BASE
```

然后在 Android Studio 里打包（或 `android\gradlew assembleDebug`）。App 会请求 `https://你的域名/game/api/...`；
服务器总是允许 App 自己的来源（`https://localhost`），不用改 `CORS_ORIGINS`。服务器必须是 HTTPS。

## 8. 内测后台（监控）

后台接口在游戏服务器里（`/api/admin`，走已有的 `/game/api/` 转发），页面是另一个项目 `../yuling-admin` 构建出的静态文件，
放在 `/opt/yuling/admin-web/`（不在版本目录里，更新游戏不会动它）。

1. 构建并上传页面（在 yuling-admin 目录）：

   ```powershell
   $env:ADMIN_API_BASE = "/game/api/admin"; node ..\kids-game-learn\node_modules\vite\bin\vite.js build; Remove-Item Env:ADMIN_API_BASE
   scp -r dist\index.html dist\assets root@你的服务器:/opt/yuling/admin-web/
   ```

2. Nginx：把 `nginx-game.conf` 最后的 `/game-admin/` 两段放进同一个 server 块。
3. `/etc/yuling/server.env`：后台接口默认只回应内网和 Tailscale。服务器在公网、要从外面用时加
   `ADMIN_ALLOW_NETS=0.0.0.0/0,::/0`（靠密码、登录限流和审计保护），然后 `systemctl restart yuling-server`。
4. 建管理员（密码至少 12 位，命令会提示输入）：

   ```bash
   cd /var/lib/yuling && sudo -u yuling env SERVER_DB=/var/lib/yuling/server.sqlite node /opt/yuling/current/server/admin-cli.js create <名字> admin
   ```

   只读账号把 `admin` 换成 `viewer`；还有 `passwd`、`disable`、`enable`、`role`、`list`。

然后打开 `https://你的域名/game-admin/`。

## 9. 还没做的

真实支付、PostgreSQL、异地备份、监控告警（可以先用外部服务定时访问 `/game/api/health`），以及
未成年人相关的合规事项（实名、防沉迷、隐私政策、ICP 备案等，见 `docs/architecture/online-server-plan.md` §5）。
