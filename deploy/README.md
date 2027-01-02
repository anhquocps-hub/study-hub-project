# Deploy UniSpace: FE trên Vercel, BE trên Azure VM

```
https://unispace-khaki.vercel.app               → Vercel (FE)
https://unispace.eastasia.cloudapp.azure.com    → VM: Caddy (HTTPS) → BE → PostgreSQL 17
```

FE và BE đang khác tên miền nên cần `COOKIE_SAME_SITE=none`, và **Safari chặn cookie đăng nhập**: dùng Chrome. Muốn chạy được trên Safari thì cần tên miền riêng, đặt FE ở `app.` và BE ở `api.` rồi đổi sang `COOKIE_SAME_SITE=lax`.

Chỉ chạy **một** container BE: danh sách đang online và bộ đếm đăng nhập sai nằm trong bộ nhớ.

## 1. Chuẩn bị

- VM Ubuntu LTS, khoảng 2 GB RAM (máy 1 GB cần thêm 2 GB swap để build được), IP tĩnh.
- Mở cổng 80, 443 cho mọi nơi; cổng 22 chỉ cho IP của người quản trị. Không mở 5432, 3000.
- Đặt DNS name label cho IP của VM trên Azure để có địa chỉ `<tên>.<vùng>.cloudapp.azure.com`. Làm trước khi khởi động để Caddy xin được chứng chỉ.
- Gmail dùng riêng để gửi mã: bật xác minh 2 bước rồi tạo mật khẩu ứng dụng. Gmail giới hạn số mail gửi mỗi ngày.
- Cài Docker Engine có Compose: <https://docs.docker.com/engine/install/ubuntu/>.

## 2. Chạy BE trên VM

```sh
git clone -b main <địa chỉ repo> unispace
cd unispace/deploy
cp .env.example .env
chmod 600 .env
nano .env                        # điền hết các dòng trống
docker compose up -d --build
docker compose ps                # be, db phải là healthy
```

Kiểm tra: `https://<API_DOMAIN>/health` trả về `{"status":"ok","database":"connected"}`.

## 3. Dữ liệu ban đầu (một lần)

Tạo trường, ngành, môn học, tài khoản admin và vài tài khoản mẫu. Mật khẩu chung là `SEED_PASSWORD` trong `.env`:

```sh
docker compose exec be node dist/db/seed.js
```

Muốn có thêm nội dung để demo: `docker compose exec be node dist/db/seed-extra.js`.

Seed không đổi mật khẩu của tài khoản đã có, nên phải đặt `SEED_PASSWORD` trước lần chạy đầu. **Không** chạy `db:reset`, `db:demo` (xóa sạch dữ liệu) hay `db:seed:demo` (mật khẩu cố định trong repo) trên server.

## 4. FE trên Vercel

- Root Directory `FE`, nhánh production `main`.
- Biến môi trường, đặt trước khi build:
  - `VITE_API_BASE_URL=https://<API_DOMAIN>`
  - `VITE_USE_MOCK_API=false`
- Khi chưa nối GitHub, deploy bằng tay: chạy `npx vercel deploy --prod` trong thư mục `FE`.

Bản xem trước của PR mở được giao diện nhưng không gọi được API, vì BE chỉ nhận request từ `CLIENT_ORIGIN`.

## 5. Cập nhật phiên bản

```sh
cd unispace/deploy
./backup.sh
git pull
docker compose up -d --build
```

Migration chạy tự động trước khi BE khởi động. Migration lỗi thì BE mới không chạy: xem `docker compose logs migrate`.

Quay lại bản cũ: `git checkout <commit cũ>` rồi `docker compose up -d --build`. Migration không tự lùi; nếu code cũ không hợp schema mới thì khôi phục bản sao lưu đã tạo ở trên.

## 6. Sao lưu và khôi phục

`./backup.sh` lưu database và file upload vào `deploy/backups/`, giữ 7 ngày. Chạy lúc 3 giờ sáng mỗi ngày bằng `crontab -e`:

```
0 3 * * * /home/<user>/unispace/deploy/backup.sh >> /home/<user>/unispace-backup.log 2>&1
```

Bản sao lưu nằm cùng máy với dữ liệu, nên cần chép ra nơi khác, ví dụ từ máy cá nhân: `scp -r <user>@<ip>:unispace/deploy/backups .`

Khôi phục (**thay thế toàn bộ dữ liệu hiện tại**): `./restore.sh backups/<thư mục>`.

## 7. Lỗi thường gặp

| Hiện tượng | Kiểm tra |
|---|---|
| Không có HTTPS | DNS name label trên Azure có đúng `API_DOMAIN` không, cổng 80/443 đã mở chưa, `docker compose logs caddy` |
| Thao tác ghi bị 403 `ORIGIN_NOT_ALLOWED`, chat không kết nối | `CLIENT_ORIGIN` phải đúng địa chỉ FE |
| Không nhận được mã đăng ký | `docker compose logs be`, mục thư đã gửi trong Gmail, thư mục spam |
| Đổi `POSTGRES_PASSWORD` rồi BE không kết nối được | Biến này chỉ có tác dụng khi tạo database lần đầu |
