#!/usr/bin/env bash
# 语灵勇者: go back to an earlier release (deploy/README.md). Run as root:
#   sudo bash /opt/yuling/current/deploy/rollback.sh            # the release before the current one
#   sudo bash /opt/yuling/current/deploy/rollback.sh <name>     # a named one (ls /opt/yuling/releases)
# Only the program and web files go back; the database stays as it is (a database backup is restored by hand,
# see backup.mjs).
set -euo pipefail
APP=/opt/yuling
[ "$(id -u)" = 0 ] || { echo "请用 root 运行" >&2; exit 1; }
CUR="$(readlink -f "$APP/current")"
if [ -n "${1:-}" ]; then
  TARGET="$APP/releases/$1"
else
  TARGET="$(ls -1dt "$APP"/releases/*/ | sed 's:/$::' | while read -r d; do [ "$(readlink -f "$d")" = "$CUR" ] || { echo "$d"; break; }; done)"
fi
[ -n "$TARGET" ] && [ -d "$TARGET" ] || { echo "找不到要回退的版本" >&2; ls -1t "$APP/releases"; exit 1; }
echo "当前：$CUR"
echo "回退到：$TARGET"
ln -sfn "$TARGET" "$APP/current.new"
mv -Tf "$APP/current.new" "$APP/current"
systemctl restart yuling-server
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8787/api/health >/dev/null 2>&1; then echo "已回退，服务正常"; exit 0; fi
  sleep 1
done
journalctl -u yuling-server -n 30 --no-pager
exit 1
