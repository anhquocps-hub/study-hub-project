# F01 — Xác thực tài khoản

| | |
|---|---|
| **Trạng thái** | Đã triển khai (viết bù 22/12, mô tả đúng code hiện tại) |
| **Ưu tiên** | P1 (bước đầu của cả hai kịch bản demo) |
| **Người viết** | Trưởng nhóm (viết bù) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Authentication |
| **Phụ thuộc** | Dữ liệu trường đại học (F02) cho ô chọn trường lúc đăng ký |

## 1. Mục tiêu

Sinh viên tạo tài khoản bằng email, đăng nhập và giữ phiên an toàn qua nhiều tab. Đây là bước "User A / User B đăng ký" mở đầu kịch bản A và B. Sau khi đăng ký, người dùng chuyển sang onboarding (F02).

## 2. Phạm vi

**Trong phạm vi**
- Đăng ký bằng email và mật khẩu, chọn trường, nhập MSSV nếu muốn.
- Đăng nhập, đăng xuất, tự gia hạn phiên, lấy người dùng hiện tại.
- Quên mật khẩu bằng mã OTP gửi qua email.
- Vai trò `USER` / `ADMIN`. Tài khoản bị khóa (`BANNED`) bị chặn ở mọi bước.

**Ngoài phạm vi**
- Đăng nhập SSO, Google hay Zalo: nút hiển thị nhưng không làm gì.
- "Ghi nhớ đăng nhập": ô hiển thị nhưng không đổi hành vi.
- Xác minh email khi đăng ký, đăng nhập bằng số điện thoại, xác thực 2 lớp.
- Quản lý tài khoản của Admin (khóa, đổi vai trò). Phần này thuộc F12; hiện mới có trang `/admin/users`.

## 3. User story

- **US-F01-01:** Là sinh viên mới, tôi muốn đăng ký bằng email trường để bắt đầu tìm nhóm.
- **US-F01-02:** Là sinh viên, tôi muốn vẫn đăng nhập khi mở nhiều tab hay quay lại sau vài ngày, để không phải đăng nhập lại liên tục.
- **US-F01-03:** Là sinh viên quên mật khẩu, tôi muốn nhận mã OTP qua email để đặt mật khẩu mới.

## 4. Luật nghiệp vụ

- **BR-F01-01:** Email không phân biệt hoa thường, được cắt khoảng trắng và là duy nhất. Email trùng → 409 ở trường `email`.
- **BR-F01-02:** Mật khẩu dài 8–72 ký tự (72 là giới hạn của bcrypt). FE còn đòi phải có chữ cái và chữ số, và hai ô mật khẩu phải khớp nhau.
- **BR-F01-03:** Đăng ký phải đồng ý điều khoản và chọn một trường có thật. Đăng ký xong thì đăng nhập luôn, hồ sơ ở trạng thái `profileCompleted = false`.
- **BR-F01-04:** Sai email hay sai mật khẩu đều nhận cùng thông báo "Email hoặc mật khẩu không chính xác." (401). BE luôn chạy so khớp mật khẩu, kể cả khi email không tồn tại, để thời gian phản hồi không lộ email nào có tài khoản.
- **BR-F01-05:** Phiên dùng hai cookie `httpOnly`: access token sống 15 phút, refresh token sống 7 ngày. Ngoài cookie, BE nhận cả header `Authorization: Bearer`.
- **BR-F01-06:** Mỗi refresh token chỉ dùng được một lần, dùng xong thì đổi sang token mới.
  - Nhiều tab cùng refresh trong vòng 15 giây vẫn được chấp nhận.
  - Dùng lại một token đã bị thu hồi quá 15 giây thì coi là bị đánh cắp: BE thu hồi mọi phiên của tài khoản.
  - FE gộp các request cùng gặp 401 thành đúng một lần refresh.
- **BR-F01-07:** `profileCompleted` là đúng khi người dùng có cả trường và ngành. Chưa đủ thì FE đưa về `/onboarding`.
- **BR-F01-08:** Tài khoản `BANNED` bị từ chối (403) khi đăng nhập, khi refresh và ở mọi API cần đăng nhập. BE kiểm trạng thái ở mỗi request, nên bị khóa giữa phiên cũng bị đẩy ra ngay; FE về trang đăng nhập và hiện lý do.
- **BR-F01-09:** Luồng quên mật khẩu:
  1. Gửi email: luôn trả cùng một câu, dù email có tồn tại hay không.
  2. Mã OTP có 6 chữ số, hết hạn sau 5 phút. Mỗi tài khoản xin mã tối đa 1 lần mỗi 60 giây; mã mới làm mã cũ hết hiệu lực.
  3. Nhập sai mã 5 lần thì mã bị hủy.
  4. Mã đúng thì đổi lấy reset token, hết hạn sau 10 phút và chỉ dùng một lần.
  5. Đặt mật khẩu mới xong thì mọi phiên đang mở của tài khoản bị thu hồi.
- **BR-F01-10:** Chỉ người dùng đã đăng nhập mới vào được các trang trong app. Khách vào sẽ bị đưa về `/login`. Trang quản trị chỉ dành cho `ADMIN`; người dùng thường nhận trang 403.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Họ tên | Có | 2–50 ký tự | |
| Email | Có | Định dạng email, duy nhất | Lưu chữ thường |
| Mật khẩu | Có | 8–72 ký tự | FE: thêm chữ cái và chữ số |
| Trường | Có | Phải có trong danh mục | |
| MSSV | Không | Tối đa 20 ký tự, chỉ chữ không dấu và số | Chỉ chính chủ và Admin xem được (BR-F02-03) |
| Đồng ý điều khoản | Có | Phải là `true` | |

## 6. Luồng chính

1. Khách mở `/register`, điền form và bấm **Tạo tài khoản**.
2. BE tạo tài khoản kèm hồ sơ trống rồi gắn cookie phiên. FE chuyển sang `/onboarding` (F02).
3. Lần sau, người dùng đăng nhập ở `/login` và vào thẳng bảng tin, hoặc vào onboarding nếu hồ sơ còn thiếu.
4. Access token hết hạn thì FE tự gọi `/auth/refresh` rồi gửi lại request, người dùng không thấy gì. Refresh thất bại thì FE về `/login` với thông báo "phiên đã hết hạn".

## 7. Tiêu chí nghiệm thu

- **AC-F01-01:** *Given* form hợp lệ *When* đăng ký *Then* nhận 201 kèm người dùng có `profileCompleted = false`, cookie phiên được gắn và FE vào `/onboarding`.
- **AC-F01-02:** *Given* email đã có người dùng (khác hoa thường cũng tính) *When* đăng ký *Then* nhận 409 và lỗi hiện ở ô email.
- **AC-F01-03:** *Given* sai mật khẩu, hoặc email không tồn tại *When* đăng nhập *Then* nhận 401 với cùng một thông báo.
- **AC-F01-04:** *Given* tài khoản `BANNED` *When* đăng nhập đúng mật khẩu, hoặc đang dùng app *Then* nhận 403 và FE hiện lý do ở trang đăng nhập.
- **AC-F01-05:** *Given* access token đã hết hạn *When* nhiều request cùng gặp 401 *Then* FE chỉ refresh một lần, các request được gửi lại và thành công.
- **AC-F01-06:** *Given* refresh token đã bị thu hồi quá 15 giây *When* có người dùng lại nó *Then* nhận 401 và mọi phiên của tài khoản bị thu hồi.
- **AC-F01-07:** *Given* đã đăng xuất *When* gọi `/auth/me` *Then* nhận 401, và refresh token cũ không còn dùng được.
- **AC-F01-08:** *Given* email bất kỳ *When* gửi quên mật khẩu *Then* luôn nhận cùng một câu trả lời. Xin mã lần hai trong vòng 60 giây thì không có mã mới.
- **AC-F01-09:** *Given* mã OTP *When* nhập sai 5 lần *Then* mã bị hủy. Mã đúng thì nhận reset token; đặt mật khẩu xong thì đăng nhập được bằng mật khẩu mới, còn các phiên cũ đều bị thu hồi.
- **AC-F01-10:** *Given* khách chưa đăng nhập *When* mở một trang trong app *Then* bị đưa về `/login`. *Given* người dùng thường *When* mở `/admin` *Then* thấy trang 403.

## 8. API

Chưa có trong [`specs/api/openapi.yaml`](../api/openapi.yaml) (xem Q-F01-03).

| Method | Path | Mục đích |
|---|---|---|
| POST | `/auth/register` | Đăng ký và đăng nhập luôn (201, trả `User`) |
| POST | `/auth/login` | Đăng nhập (200, trả `User`) |
| POST | `/auth/refresh` | Đổi refresh token lấy cặp token mới |
| POST | `/auth/logout` | Thu hồi refresh token, xóa cookie (204) |
| GET | `/auth/me` | Người dùng hiện tại `{ id, email, fullName, role, profileCompleted }` |
| POST | `/auth/forgot-password` | Gửi mã OTP qua email |
| POST | `/auth/verify-reset-otp` | Đổi mã OTP lấy `resetToken` |
| POST | `/auth/reset-password` | Đặt mật khẩu mới bằng `resetToken` |

## 9. Giao diện

- **`/register`:** form kèm thanh độ mạnh mật khẩu.
- **`/login`:** link "Quên mật khẩu?", thông báo lỗi lần trước bị xóa khi gửi lại form.
- **`/forgot-password`:**
  - Bước 1 nhập email.
  - Bước 2 có 6 ô OTP: gõ số tự nhảy sang ô sau, dán chuỗi thì chỉ lấy chữ số, nút "Gửi lại" khóa 60 giây, đồng hồ đếm ngược 5 phút.
- Trang đã đăng nhập mà vào `/login` hay `/forgot-password` thì bị chuyển đi.

## 10. Câu hỏi còn mở

- **Q-F01-01:** Ở bước 2, nút **Xác nhận & Tiếp tục** chưa gọi `/auth/verify-reset-otp` và chưa có màn đặt mật khẩu mới. BE đã làm đủ luồng nhưng FE mới xong bước gửi mã. — *Đề xuất:* nối nốt 2 bước, khoảng nửa ngày. — *Chặn Approved:* không (không nằm trong kịch bản demo).
- **Q-F01-02:** BE chỉ kiểm độ dài mật khẩu và chưa kiểm MSSV lúc đăng ký. FE thì đòi chữ cái + chữ số, và MSSV chỉ gồm chữ và số. Gọi thẳng API thì vượt được hai luật này. — *Đề xuất:* BE dùng chung luật với FE. — *Chặn:* không.
- **Q-F01-03:** Nhóm `/auth/*` chưa có trong `openapi.yaml`. — *Đề xuất:* bổ sung khi rảnh, theo đúng bảng mục 8. — *Chặn:* không.
- **Q-F01-04:** Chưa có giới hạn số lần thử đăng nhập theo IP. — *Đề xuất:* thêm rate limit trước khi triển khai thật. — *Chặn:* không.
- **Q-F01-05:** BE chưa có test API cho F01. Hiện mới có test FE (đăng nhập, khóa tài khoản, hết phiên, OTP) và E2E (đăng ký) bao phủ. — *Đề xuất:* viết test API cho AC-F01-02, 03, 06, 09. — *Chặn:* không.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
