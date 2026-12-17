#!/usr/bin/env bash
# 语灵勇者: update the live game from git on the server, in one command (deploy/README.md §2). Run as root inside the
# server's git checkout of the project (e.g. /data/kids-learn-game-main):
#   sudo bash deploy/update.sh              # pull main, install packages, build, install the new release
#   sudo bash deploy/update.sh --no-install # pull and build only (try a build without touching the live game)
#   sudo bash deploy/update.sh --force      # install even when main has not moved since the live release
# Steps: git pull --ff-only → npm ci (only when package-lock.json changed or node_modules is missing) → npm run
# deploy:pack (content tables, typecheck, web, server) → deploy/install.sh (switch, restart, health check, and back to
# the previous release by itself if the new one does not start). Only what is committed and pushed is deployed.
set -euo pipefail

INSTALL=1 FORCE=0
for a in "$@"; do
  case "$a" in
    --no-install) INSTALL=0 ;;
    --force) FORCE=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "不认识的参数：$a（--no-install / --force / --help）" >&2; exit 2 ;;
  esac
done

say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ "$(id -u)" = 0 ] || die "请用 root 运行（sudo bash deploy/update.sh）"
[ -d .git ] || die "$ROOT 不是 git 仓库：在服务器上的项目目录里运行"
STAMP=/opt/yuling/current/DEPLOYED_COMMIT

say "拉取最新代码"
[ -z "$(git status --porcelain --untracked-files=no)" ] || { git status --short --untracked-files=no; die "项目目录里有改过的文件，先处理（git checkout -- . 丢掉）再运行"; }
OLD_LOCK="$(git rev-parse HEAD:package-lock.json 2>/dev/null || true)"
git pull --ff-only
HEAD_SHA="$(git rev-parse HEAD)"
git log --oneline -1
if [ "$INSTALL" = 1 ] && [ "$FORCE" = 0 ] && [ -f "$STAMP" ] && [ "$(cat "$STAMP")" = "$HEAD_SHA" ]; then
  echo "线上已经是这个版本（$(git log --oneline -1 | cut -c1-60)），不用部署。要重新部署加 --force"
  exit 0
fi

if [ ! -d node_modules ] || [ "$OLD_LOCK" != "$(git rev-parse HEAD:package-lock.json)" ]; then
  say "安装依赖（npm ci）"
  npm ci --no-audit --no-fund
else
  echo "依赖没变，跳过 npm ci"
fi

say "构建发布包（内容表、类型检查、网页、服务器）"
npm run deploy:pack
PKG="$(ls -1t release/yuling-*.tar.gz | head -n 1)"
[ -f "$PKG" ] || die "没有找到构建出的发布包"
# release/ keeps only the newest two packages (each is about 340 MB)
ls -1t release/yuling-*.tar.gz | tail -n +3 | xargs -r rm -f
echo "发布包：$PKG"

if [ "$INSTALL" = 0 ]; then
  echo "只构建（--no-install），线上没有改动。要上线：sudo bash deploy/install.sh $PKG"
  exit 0
fi

say "安装新版本"
bash deploy/install.sh "$PKG"
echo "$HEAD_SHA" > "$STAMP"
say "完成：线上是 $(git log --oneline -1 | cut -c1-80)"
