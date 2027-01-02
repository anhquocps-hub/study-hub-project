#!/usr/bin/env bash
# Khôi phục từ một bản sao lưu. THAY THẾ toàn bộ database và file upload hiện tại.
# Dùng: ./restore.sh backups/20270102-030000
set -euo pipefail
cd "$(dirname "$0")"
src=${1:?Dùng: ./restore.sh backups/<thư mục>}
[ -s "$src/db.dump" ] && [ -s "$src/uploads.tar.gz" ] || { echo "Thiếu db.dump hoặc uploads.tar.gz trong $src" >&2; exit 1; }
gzip -t "$src/uploads.tar.gz"

read -r -p "Dữ liệu hiện tại sẽ bị thay bằng $src. Gõ KHOIPHUC để tiếp tục: " answer
[ "$answer" = KHOIPHUC ] || { echo "Đã hủy."; exit 1; }

docker compose stop be
# Một transaction: lỗi giữa chừng thì database giữ nguyên như cũ.
docker compose exec -T db pg_restore -U unispace -d unispace --clean --if-exists --no-owner --single-transaction < "$src/db.dump"
docker compose run --rm -T --no-deps be sh -c 'find /app/uploads -mindepth 1 -delete && tar xzf - -C /app/uploads' < "$src/uploads.tar.gz"
# Chạy lại migration, phòng khi bản sao lưu cũ hơn code hiện tại.
docker compose up -d
echo "Đã khôi phục từ $src"
