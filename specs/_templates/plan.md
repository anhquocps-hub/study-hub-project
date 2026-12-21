# Fxx — Kế hoạch cài đặt

Spec: [spec.md](spec.md) (phải ở trạng thái `Approved`)

## 1. Database

Model Prisma thêm hoặc sửa, index, migration. Ghi rõ dữ liệu cũ bị ảnh hưởng thế nào.

## 2. Backend

| Thành phần | File | Ghi chú |
|---|---|---|
| Policy (luật thuần, có unit test) | `BE/src/policies/…` | BR-Fxx-… |
| Validation (Zod) | `BE/src/validations/…` | |
| Service | `BE/src/services/…` | transaction, khóa dòng nếu có |
| Controller + route | `BE/src/controllers/…`, `BE/src/routes/…` | |

## 3. Frontend

| Thành phần | File | Ghi chú |
|---|---|---|
| API client (type từ openapi) | `FE/src/features/…/api/` | |
| Hook | `FE/src/features/…/hooks/` | |
| Component / trang | `FE/src/features/…/components/`, `FE/src/pages/` | |

## 4. Kiểm thử

| AC | Loại test | Nơi đặt |
|---|---|---|
| AC-Fxx-01 | unit / API / component / thủ công | |

## 5. Rủi ro và cách xử lý

-

## 6. Thư viện mới (nếu có)

| Thư viện | Lý do | Phương án thay thế đã cân nhắc |
|---|---|---|
