#!/usr/bin/env bash
# Sao lưu database và file upload vào deploy/backups, giữ 7 ngày.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
partial="backups/.partial-$stamp"
trap 'rm -rf "$partial"' EXIT
mkdir "$partial"

docker compose exec -T db pg_dump -U unispace -d unispace -Fc > "$partial/db.dump"
docker compose exec -T be tar czf - -C /app/uploads . > "$partial/uploads.tar.gz"

# Chỉ đổi sang tên chính thức khi cả hai phần đã xong, để không nhầm bản dở dang là bản tốt.
mv "$partial" "backups/$stamp"
find backups -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +7 -exec rm -rf {} +
echo "Đã sao lưu: deploy/backups/$stamp"
