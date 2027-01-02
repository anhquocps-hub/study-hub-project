# UniSpace

Monorepo đơn giản gồm React (`FE`), Node.js/Express (`BE`) và PostgreSQL. Docker Compose chạy database, kèm hộp thư thử Mailpit nếu cần, trong giai đoạn phát triển.

## Yêu cầu

- Node.js 22.12 trở lên và npm
- Docker Desktop hoặc Docker Engine có Compose

## Khởi chạy

1. Chạy PostgreSQL tại thư mục gốc:

   ```sh
   docker compose up -d db
   ```

2. Mở terminal cho BE:

   ```sh
   cd BE
   cp .env.example .env
   npm install
   npx prisma migrate deploy
   npm run db:generate
   npm run db:seed
   npm run dev
   ```

3. Mở terminal khác cho FE:

   ```sh
   cd FE
   cp .env.example .env
   npm install
   npm run dev
   ```

4. Mở `http://localhost:5173` và đăng nhập bằng một tài khoản ở bảng dưới. Có thể kiểm tra API trực tiếp tại `http://localhost:3000/health`.

`FE/.env.example` bật API thật cho mọi tính năng (`VITE_REAL_API_FEATURES`). Muốn xem giao diện với dữ liệu giả, không cần BE, thì để trống dòng đó.

Trên PowerShell, dùng `Copy-Item .env.example .env` thay cho `cp` nếu cần. Nếu PowerShell chặn `npm.ps1`, dùng `npm.cmd` thay cho `npm`.

## Xem mail trên máy (Mailpit)

Mặc định `BE/.env` để trống SMTP nên mã OTP chỉ in ra terminal BE. Muốn xem mail như người dùng nhận:

1. Tại thư mục gốc: `docker compose up -d mailpit`.
2. Điền vào các dòng `SMTP_*` có sẵn trong `BE/.env`, rồi khởi động lại BE:

   ```sh
   SMTP_HOST=localhost
   SMTP_PORT=1025
   SMTP_USER=dev
   SMTP_PASS=dev
   SMTP_FROM="UniSpace <no-reply@unispace.local>"
   ```

3. Mở `http://localhost:8025`. Mail quên mật khẩu và mã đăng ký đều vào đây, kể cả gửi tới địa chỉ không có thật như `22520001@gm.uit.edu.vn`. Không có mail nào ra ngoài Internet.

Đã điền SMTP mà Mailpit chưa chạy thì mail không gửi được: trang quên mật khẩu vẫn báo đã gửi, lỗi chỉ hiện ở terminal BE. Muốn quay lại in mã ra terminal, để trống các dòng `SMTP_*`. Mail trong Mailpit mất khi container bị xóa hoặc khởi động lại.

## Database và migration

Chạy các lệnh sau trong `BE`. Với DB mới, `npx prisma migrate deploy` tạo bảng và áp dụng các migration đã commit.

Nếu DB đã có các bảng **đúng theo schema của dev trước PR #15** nhưng chưa có lịch sử Prisma Migrate (ví dụ tạo bằng `db push`), sao lưu DB, rồi ghi nhận migration tạo bảng trước khi triển khai:

```sh
npx prisma migrate resolve --applied 20261127083152_add_reset_otp_attempts
npx prisma migrate deploy
```

Migration tiếp theo bổ sung các trường OTP còn thiếu. Với DB đã áp dụng migration của PR #15, chỉ chạy `npx prisma migrate deploy`. Kiểm tra schema và lịch sử riêng nếu DB có migration tự tạo.


## Tài khoản demo (sau `npm run db:seed`)

Mật khẩu chung: `demo1234`.

| Email | Vai trò trong dữ liệu mẫu |
|---|---|
| `minh@studyhub.vn` | Chủ nhóm Expense Tracker (đã có Space với Khoa và vài tin nhắn) |
| `khoa@studyhub.vn` | Thành viên Expense Tracker |
| `lan@studyhub.vn` | Đăng bài tìm nhóm ôn Cơ sở dữ liệu lớp DB01 |
| `demo@studyhub.vn` | Sinh viên chưa vào nhóm nào |
| `admin@studyhub.vn` | Quản trị viên (khu `/admin`: tổng quan, báo cáo vi phạm, kiểm duyệt bài, cộng đồng, người dùng) |

Sau `npm run db:seed:extra` có thêm 25 tài khoản `<tên>@studyhub.vn` ở 5 trường, cùng mật khẩu, ví dụ:

| Email | Vai trò trong dữ liệu mẫu |
|---|---|
| `phong.huynh@studyhub.vn`, `an.nguyen@studyhub.vn` | Có bài tuyển, yêu cầu tham gia đang chờ duyệt và Space có tin nhắn |
| `khanh.do@studyhub.vn` | Chủ cộng đồng "CTF & An toàn thông tin" đang chờ admin duyệt |
| `uyen.lam@studyhub.vn` | Sinh viên UEH (ngành kinh tế) |
| `yen.to@studyhub.vn`, `kiet.tang@studyhub.vn` | Chưa hoàn tất hồ sơ, đăng nhập sẽ vào onboarding |
| `spam.shop@studyhub.vn`, `fake.recruiter@studyhub.vn` | Bị khóa, có bài spam và bị báo cáo |

Kịch bản demo và cách chuẩn bị trước buổi demo: [specs/demo.md](specs/demo.md).

## Lệnh database (trong `BE`)

| Lệnh | Việc làm |
|---|---|
| `npm run db:seed` | Thêm dữ liệu mẫu; chạy lại nhiều lần không tạo trùng |
| `npm run db:seed:extra` | Chạy sau `db:seed`: thêm khoảng 25 người dùng, 70 bài, 240 bình luận, 12 Space có chat, yêu cầu tham gia, lời mời, thông báo, báo cáo. Chạy lại không tạo trùng. `db:reset` không chạy lệnh này |
| `npm run db:reset` | **Xóa sạch** database, chạy lại migration và seed — dùng trước buổi demo |
| `npm run db:demo` | **Xóa sạch** database rồi chạy `db:reset` và `db:seed:extra`: dữ liệu đầy đủ cho mọi kịch bản demo. Khác với `db:seed:demo` (chỉ dựng dữ liệu quay video chặn thành viên) |
| `npm run db:reindex` | Dựng lại chỉ mục tìm kiếm (F06) |
| `npm run db:cleanup-e2e` | Xóa tài khoản và dữ liệu do E2E tạo (email bắt đầu bằng `e2e-`) |

## Kiểm thử

| Phần | Lệnh | Ghi chú |
|---|---|---|
| FE | `cd FE && npm run typecheck && npm test && npm run build` | Vitest chạy với API giả |
| BE unit | `cd BE && npm run typecheck && npm test` | Không cần database |
| BE API | `cd BE && npx tsx --test src/test/api/*.test.ts` | Cần database đã seed và BE đang chạy |
| E2E | `cd e2e && npm install && npx playwright install chromium && npm test` | Cần BE và FE đang chạy, FE gọi BE thật. Xem [e2e/README.md](e2e/README.md) |

CI (`.github/workflows/ci.yml`) chạy tất cả các bước trên cho mọi Pull Request vào `dev` và `main`.

Test FE nhạy với việc máy bận. Đừng chạy cùng lúc với build hay test BE, nếu không vài test có debounce có thể quá thời gian chờ.

## Cấu hình

- `BE/.env`: `DATABASE_URL`, `PORT`, `CLIENT_ORIGIN` (địa chỉ FE; đặt sai thì mọi thao tác ghi bị 403 `ORIGIN_NOT_ALLOWED` và chat không kết nối được).
- `FE/.env`: `VITE_API_BASE_URL`.
- `deploy/`: chạy BE trên server bằng Docker, FE trên Vercel. Xem [deploy/README.md](deploy/README.md).
- `compose.yaml`: tài khoản PostgreSQL mặc định chỉ dành cho phát triển cục bộ. Đổi thông tin này và `DATABASE_URL` tương ứng trước khi dùng ở môi trường khác.

Database được lưu trong Docker volume `postgres_data` để dữ liệu vẫn còn sau khi dừng container. Chạy `docker compose down` để dừng dịch vụ mà vẫn giữ dữ liệu.

## Phát triển theo spec

Dự án làm theo kiểu spec-driven: mỗi tính năng có spec được duyệt trước, rồi mới viết code theo spec đó.

```text
spec.md (Approved) → specs/api/openapi.yaml → code BE + FE → test theo mã AC
```

- Quy trình, trạng thái spec và danh mục feature: [specs/README.md](specs/README.md).
- Nguyên tắc chung (API, bảo mật, chất lượng): [specs/constitution.md](specs/constitution.md).
- Hợp đồng API: [specs/api/openapi.yaml](specs/api/openapi.yaml). Xem dạng tài liệu trên máy bằng `npx @redocly/cli@2.80.0 preview-docs specs/api/openapi.yaml`.

Không mở PR code cho một tính năng khi spec của nó chưa `Approved`.

## Quy trình làm việc với Git

Dự án sử dụng hai nhánh cố định:

- `main`: phiên bản ổn định, đã được kiểm thử và sẵn sàng triển khai.
- `dev`: nhánh tích hợp các tính năng đang phát triển.

Mỗi tính năng hoặc bản sửa lỗi phải được thực hiện trên một nhánh riêng. Không commit trực tiếp vào `dev` hoặc `main`.

Luồng làm việc chuẩn:

```text
feature/* → Pull Request vào dev → kiểm thử trên dev → Pull Request dev vào main
```

### 1. Tạo nhánh feature từ `dev`

Cập nhật nhánh `dev` trước khi bắt đầu:

```sh
git switch dev
git pull origin dev
git switch -c feature/ten-tinh-nang
```

Quy ước đặt tên nhánh:

- Tính năng mới: `feature/ten-tinh-nang`
- Sửa lỗi: `fix/ten-loi`
- Cập nhật tài liệu: `docs/noi-dung`
- Công việc kỹ thuật: `chore/noi-dung`

Tên nhánh viết thường, không dấu và dùng dấu gạch ngang, ví dụ `feature/create-study-group`.

### 2. Phát triển và commit

Chỉ đưa vào commit những file thuộc phạm vi công việc. Trước khi commit, kiểm tra thay đổi:

```sh
git status
git diff
git add <duong-dan-file>
git commit -m "feat: add study group creation"
```

Commit message nên ngắn gọn và sử dụng tiền tố phù hợp:

- `feat:` thêm tính năng.
- `fix:` sửa lỗi.
- `docs:` cập nhật tài liệu.
- `refactor:` tái cấu trúc nhưng không thay đổi hành vi.
- `test:` thêm hoặc sửa kiểm thử.
- `chore:` công việc cấu hình hoặc bảo trì.

### 3. Đồng bộ với `dev`

Trước khi mở Pull Request, cập nhật thay đổi mới nhất từ `dev` và giải quyết conflict trên nhánh feature:

```sh
git fetch origin
git merge origin/dev
```

Sau đó chạy kiểm tra cho cả phần bị ảnh hưởng. Với FE hoặc BE, thực hiện trong thư mục tương ứng:

```sh
npm run typecheck
npm run build
```

Nếu dự án đã có test cho phần thay đổi, phải chạy toàn bộ test liên quan trước khi push.

### 4. Tạo Pull Request từ feature vào `dev`

Push nhánh lên remote:

```sh
git push -u origin feature/ten-tinh-nang
```

Tạo Pull Request với:

- Nhánh nguồn: `feature/ten-tinh-nang`.
- Nhánh đích: `dev`.
- Tiêu đề mô tả ngắn gọn thay đổi.
- Nội dung gồm mục tiêu, thay đổi chính, cách kiểm thử và ảnh giao diện nếu có.

Pull Request chỉ được merge khi:

- CI và các lệnh kiểm tra đều thành công.
- Không còn conflict.
- Đã được review và phê duyệt.
- Các góp ý bắt buộc đã được xử lý.

Sau khi merge, xóa nhánh feature trên remote và local nếu không còn sử dụng.

### 5. Kiểm thử trên `dev`

Nhánh `dev` là nơi kiểm thử tích hợp giữa FE, BE và database. Trước khi phát hành, cần kiểm tra:

- Typecheck, build và automated test đều thành công.
- Luồng nghiệp vụ mới hoạt động đúng.
- Các chức năng hiện có không bị ảnh hưởng.
- Migration và dữ liệu kiểm thử hoạt động đúng nếu có thay đổi database.
- Không có lỗi mới trong console hoặc log server.
- Giao diện đã được kiểm tra responsive và các trạng thái loading, empty, error.

Nếu phát hiện lỗi, tạo nhánh `fix/*` mới từ `dev`, sửa lỗi và mở Pull Request trở lại `dev`. Không sửa trực tiếp trên `dev`.

### 6. Tạo Pull Request từ `dev` vào `main`

Khi `dev` đã ổn định và hoàn tất kiểm thử, tạo Pull Request:

- Nhánh nguồn: `dev`.
- Nhánh đích: `main`.

Pull Request phát hành cần ghi rõ:

- Danh sách tính năng và lỗi đã sửa.
- Thay đổi cấu hình hoặc migration cần lưu ý.
- Kết quả kiểm thử.
- Hướng dẫn triển khai hoặc rollback nếu có.

Chỉ merge vào `main` sau khi CI thành công, kiểm thử được xác nhận và Pull Request được phê duyệt. Ưu tiên merge bằng **Squash and merge** cho nhánh feature và dùng một chiến lược nhất quán cho Pull Request phát hành.

### 7. Cập nhật local sau khi merge

```sh
git switch main
git pull origin main
git switch dev
git pull origin dev
```

Không merge `main` ngược vào `dev` nếu không có thay đổi riêng trên `main`. Nếu có hotfix trực tiếp từ `main`, phải tạo Pull Request đồng bộ hotfix đó trở lại `dev` ngay sau khi phát hành.

## CI trên GitHub Actions

Mỗi Pull Request vào `dev` hoặc `main` tự động chạy hai workflow trong `.github/workflows/`:

| Workflow | Check | Nội dung |
|---|---|---|
| `pr-check.yml` | **Branch rules & merge conflicts** | Thử merge PR vào nhánh đích. Khi có conflict, GitHub hiển thị trên PR và chờ giải quyết trước khi chạy workflow. PR vào `main` chỉ được mở từ `dev` hoặc `hotfix/*`. |
| `ci.yml` | **Frontend** | `npm ci`, `typecheck`, `test`, `build` trong `FE`. |
| `ci.yml` | **Backend** | `npm ci`, `prisma validate`, `db:generate`, `typecheck`, `test`, `build` trong `BE`. |
| `ci.yml` | **API spec** | `redocly lint` kiểm tra `specs/api/openapi.yaml` hợp lệ. |
| `ci.yml` | **CI passed** | Chỉ xanh khi Frontend, Backend và API spec đều xanh. |

`ci.yml` cũng chạy lại sau mỗi lần merge vào `dev` hoặc `main` để chắc chắn nhánh vẫn sạch.

Nếu check đỏ: bấm **Details** cạnh check trong PR để xem lỗi, sửa trên nhánh feature, rồi push lại; CI sẽ tự chạy lại.

### Branch protection (cấu hình một lần trong Settings → Branches)

Cho cả `dev` và `main`:

- Bắt buộc merge qua Pull Request, cấm push trực tiếp và force push.
- Bắt buộc các status check **CI passed** và **Branch rules & merge conflicts** phải xanh.
- `main`: nhánh phải cập nhật với `main` trước khi merge. Không bắt buộc người duyệt; nhóm trưởng kiểm tra `dev` rồi tự merge vào `main` (dùng **Create a merge commit**, không squash).
