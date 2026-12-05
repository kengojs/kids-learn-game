#!/usr/bin/env bash
# 语灵勇者: install or update a release on the server (deploy/README.md). Run as root:
#   sudo bash install.sh /root/yuling-0.1.0-20261205-1800.tar.gz
# First run: makes the yuling user, folders and /etc/yuling/server.env, installs the services, then stops so you can
# check server.env; run the same command again to start. Later runs: unpack, switch, restart, health check.
# Releases live in /opt/yuling/releases/<name>; /opt/yuling/current points at the live one; the last 5 are kept.
set -euo pipefail

PKG="${1:?usage: sudo bash install.sh <package.tar.gz>}"
APP=/opt/yuling
DATA=/var/lib/yuling
ETC=/etc/yuling
PORT_CHECK="${PORT_CHECK:-8787}"

say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "请用 root 运行（sudo bash install.sh ...）"
[ -f "$PKG" ] || die "找不到安装包 $PKG"
command -v node >/dev/null || die "没有 Node。先装 Node 24（见 deploy/README.md 第 1 步）"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || die "Node 版本太旧（$(node -v)），需要 22.13 以上，建议 24"
command -v curl >/dev/null || die "没有 curl（dnf install -y curl）"

say "用户和目录"
id yuling >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /sbin/nologin yuling
mkdir -p "$APP/releases" "$DATA/backups" "$ETC"
chown yuling:yuling "$DATA" "$DATA/backups"
chmod 755 "$APP" "$APP/releases"

NAME="$(basename "$PKG" .tar.gz)"
DEST="$APP/releases/$NAME"
say "解包到 $DEST"
rm -rf "$DEST.tmp"
mkdir -p "$DEST.tmp"
tar -xzf "$PKG" -C "$DEST.tmp" --strip-components=1
[ -f "$DEST.tmp/server/main.js" ] && [ -f "$DEST.tmp/web/index.html" ] || die "安装包内容不对（缺 server/main.js 或 web/index.html）"
rm -rf "$DEST"
mv "$DEST.tmp" "$DEST"
chmod -R a+rX "$DEST"

say "服务文件"
install -m 644 "$DEST/deploy/yuling-server.service" /etc/systemd/system/yuling-server.service
install -m 644 "$DEST/deploy/yuling-backup.service" /etc/systemd/system/yuling-backup.service
install -m 644 "$DEST/deploy/yuling-backup.timer" /etc/systemd/system/yuling-backup.timer
FIRST=0
if [ ! -f "$ETC/server.env" ]; then
  install -m 640 -o root -g yuling "$DEST/deploy/server.env.example" "$ETC/server.env"
  FIRST=1
fi

say "切换 current → $NAME"
PREV="$(readlink -f "$APP/current" 2>/dev/null || true)"
ln -sfn "$DEST" "$APP/current.new"
mv -Tf "$APP/current.new" "$APP/current"

# SELinux (CentOS / Rocky / Alibaba Cloud Linux): Nginx may read the web files and connect to the Node server
if command -v getenforce >/dev/null && [ "$(getenforce)" != "Disabled" ]; then
  say "SELinux"
  if command -v semanage >/dev/null; then
    semanage fcontext -a -t httpd_sys_content_t "$APP/releases(/.*)?" 2>/dev/null \
      || semanage fcontext -m -t httpd_sys_content_t "$APP/releases(/.*)?"
    restorecon -R "$APP"
  else
    chcon -R -t httpd_sys_content_t "$APP/releases"
  fi
  setsebool -P httpd_can_network_connect 1
fi

systemctl daemon-reload
systemctl enable --now yuling-backup.timer >/dev/null

if [ "$FIRST" = 1 ]; then
  say "第一次安装：已生成 $ETC/server.env"
  echo "请先检查里面的设置（尤其不要打开 SMS_PROVIDER=dev / DEV_CHEATS / MOCK_PURCHASE），"
  echo "再把 deploy/nginx-game.conf 加进 Nginx，然后重新运行：sudo bash install.sh $PKG"
  exit 0
fi

say "重启服务"
systemctl enable yuling-server >/dev/null
systemctl restart yuling-server
ok=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT_CHECK/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
if [ "$ok" != 1 ]; then
  journalctl -u yuling-server -n 30 --no-pager || true
  if [ -n "$PREV" ] && [ -d "$PREV" ] && [ "$PREV" != "$DEST" ]; then
    echo "新版本没起来，切回上一版 $PREV"
    ln -sfn "$PREV" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
    systemctl restart yuling-server
  fi
  die "健康检查失败（上面是最近的日志）"
fi
curl -fsS "http://127.0.0.1:$PORT_CHECK/api/health"; echo

say "清理旧版本（保留最近 5 个和当前版本）"
CUR="$(readlink -f "$APP/current")"
ls -1dt "$APP"/releases/*/ 2>/dev/null | sed 's:/$::' | tail -n +6 | while read -r old; do
  [ "$(readlink -f "$old")" = "$CUR" ] || { rm -rf "$old"; echo "删除 $old"; }
done

say "完成：$NAME 已上线"
