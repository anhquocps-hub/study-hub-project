# Constitution — nguyên tắc chung của UniSpace

Tài liệu này là luật nền cho mọi spec, plan và PR. Spec của từng feature không được trái với tài liệu này; muốn đổi thì sửa tài liệu này trước, qua PR riêng.

## 1. Sản phẩm

- **Giá trị cốt lõi:** Discover → Find → Connect → Collaborate. Sinh viên tìm đúng người để học hoặc làm project, rồi có ngay không gian để cộng tác.
- **Thước đo MVP:** hai kịch bản demo chạy ổn định end-to-end.
  - **Kịch bản A (Project):** A đăng ký → tạo profile có skill React → đăng Find Teammate → B tìm "React" → thấy bài → Request Join → A chấp nhận → Space tự tạo → A và B chat realtime.
  - **Kịch bản B (Study):** A đăng Find Study Group (HCMUTE, CSDL, 2026–2027, HK1, giảng viên, lớp DB01) → B tìm đúng môn và lớp → Request Join → chấp nhận → Space → chat realtime.
- **Ưu tiên khi thiếu thời gian:** P0 (Community, Find Teammate, Find Study Group, Search, Realtime Chat) không bao giờ bị cắt. Thứ tự cắt: Read receipt → Typing → Online → nhiều loại reaction → Share/Repost → thông báo nâng cao → file trong DM → thống kê nâng cao.
- **Ngoài phạm vi MVP:** voice/video call, chia sẻ màn hình, gợi ý bằng AI (AI matching/recommendation; gợi ý theo luật cố định là F16), custom role kiểu Discord, Kanban, tài liệu cộng tác, lịch nâng cao, xác thực bằng email trường, private channel.

## 2. Công nghệ

| Lớp | Lựa chọn |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, React Hook Form + Zod, CSS Modules |
| Backend | Node.js 22, Express 5, TypeScript, Prisma 6, Zod |
| Database | PostgreSQL |
| Realtime | Socket.IO, chỉ để server đẩy sự kiện; ghi dữ liệu luôn qua REST (spec F09) |
| Test | Vitest + Testing Library (FE), test chạy bằng `tsx` trên PostgreSQL thật (BE) |
| CI | GitHub Actions: typecheck, test, build, lint API spec, kiểm tra conflict |

Thêm thư viện mới phải ghi lý do trong `plan.md` của feature.

## 3. API

1. **Contract-first:** endpoint phải có trong `specs/api/openapi.yaml` trước khi code. BE trả đúng schema; FE không tự định nghĩa lại kiểu dữ liệu đã có trong spec.
2. **Đặt tên:** đường dẫn là danh từ số nhiều, chữ thường, gạch ngang (`/join-requests`). Trường JSON dạng `camelCase`. Enum viết `UPPER_SNAKE_CASE`, khớp với Prisma.
3. **Xác thực:** BE đặt access token và refresh token vào cookie httpOnly (`accessToken`, `refreshToken`); FE gửi request kèm cookie (`credentials: 'include'`). Header `Authorization: Bearer` vẫn được chấp nhận cho công cụ test. Endpoint cần đăng nhập ghi `security` trong OpenAPI.
4. **Lỗi:** mọi lỗi trả về schema `Error` chung: `{ "message": string, "fieldErrors": { [field]: string } }`. Câu `message` bằng tiếng Việt, hiển thị được ngay cho người dùng; `fieldErrors` dùng để hiện lỗi dưới từng ô nhập.
5. **Mã HTTP:** 400 dữ liệu sai, 401 chưa đăng nhập, 403 không có quyền, 404 không tồn tại hoặc không được xem, 409 xung đột trạng thái (đã gửi rồi, hết chỗ…), 422 không dùng.
6. **Phân trang:** danh sách dài (feed, search, tin nhắn, thông báo) dùng cursor: query `cursor`, `limit` (mặc định 20, tối đa 50); response `{ items, nextCursor }`, `nextCursor = null` khi hết.
7. **Thời gian:** chuỗi ISO 8601 UTC. FE tự đổi sang giờ Việt Nam khi hiển thị.

## 4. Bảo mật và phân quyền

- Mật khẩu hash ở BE. Không bao giờ trả `passwordHash`, token hay mã OTP trong response.
- Kiểm tra quyền ở BE cho **mọi** thao tác; FE ẩn nút chỉ để trải nghiệm tốt hơn, không phải lớp bảo vệ.
- User chỉ sửa, xóa nội dung của chính mình, trừ Moderator/Owner trong Space và Admin trên toàn hệ thống.
- Validate mọi input bằng Zod ở BE. File upload phải kiểm tra loại và dung lượng.
- Nội dung người dùng nhập phải được làm sạch trước khi render thành HTML.
- Thao tác đổi trạng thái có thể bị gọi đồng thời (chấp nhận thành viên, tạo Space, gửi OTP) phải chạy trong transaction và khóa dòng liên quan.

## 5. Giao diện

- Theo [FE/design.md](../FE/design.md): design tokens, component chuẩn, cấu trúc thư mục feature-based.
- Tiếng Việt, desktop-first nhưng dùng được trên trình duyệt điện thoại.
- Mọi màn hình có đủ trạng thái: đang tải, rỗng, lỗi (có nút thử lại).
- Hành động phá hủy (xóa, kick, ban, đóng) luôn có hộp xác nhận.

## 6. Chất lượng

- **Mỗi AC có ít nhất một test** tự động hoặc test case thủ công của Tester, tên chứa mã AC.
- Luật nghiệp vụ thuần (tính trạng thái, kiểm tra quyền) viết thành hàm riêng có unit test, như `BE/src/policies/`.
- Thay đổi database phải có migration Prisma được commit; không dùng `db push` trên nhánh chung.
- PR chỉ merge khi CI xanh và không còn conflict.

## 7. Định nghĩa "Xong" cho một feature

1. Spec ở trạng thái `Implemented`, mọi AC đều có test và test đều qua.
2. Endpoint trong `openapi.yaml` khớp với code.
3. FE chạy với API thật (không còn mock) cho feature đó.
4. Tester đã chạy test case thủ công trên `dev`.
5. Không còn bug blocker hoặc critical liên quan.
