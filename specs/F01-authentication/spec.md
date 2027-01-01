# F01 — Xác thực tài khoản

| | |
|---|---|
| **Trạng thái** | Đã triển khai (viết bù 22/12, mô tả đúng code hiện tại) |
| **Ưu tiên** | P1 (bước đầu của cả hai kịch bản demo) |
| **Người viết** | Trưởng nhóm (viết bù) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Authentication |
| **Phụ thuộc** | Đuôi email của trường (F14b) để biết ai đăng ký được |

## 1. Mục tiêu

Sinh viên tạo tài khoản bằng email trường, đăng nhập và giữ phiên an toàn qua nhiều tab. Đây là bước "User A / User B đăng ký" mở đầu kịch bản A và B. Sau khi đăng ký, người dùng chuyển sang onboarding (F02).

## 2. Phạm vi

**Trong phạm vi**
- Đăng ký bằng email trường và mật khẩu, nhập mã gửi qua email. Luật chi tiết ở [F14b](../F14b-dang-ky-email-truong/spec.md).
- Đăng nhập, đăng xuất, tự gia hạn phiên, lấy người dùng hiện tại.
- Quên mật khẩu bằng mã OTP gửi qua email.
- Vai trò `USER` / `ADMIN`. Tài khoản bị khóa (`BANNED`) bị chặn ở mọi bước.
- Giới hạn đăng nhập sai: khóa tạm 15 phút sau 5 lần sai (BR-F01-11).

**Ngoài phạm vi**
- Đăng nhập SSO, Google hay Zalo: không làm. Giao diện không có nút nào cho các cách này.
- Đổi email đăng nhập, tự xóa tài khoản.
- Đăng nhập bằng số điện thoại, xác thực 2 lớp.
- Quản lý tài khoản của Admin (khóa, đổi vai trò). Phần này thuộc F12; hiện mới có trang `/admin/users`.

## 3. User story

- **US-F01-01:** Là sinh viên mới, tôi muốn đăng ký bằng email trường để bắt đầu tìm nhóm.
- **US-F01-02:** Là sinh viên, tôi muốn vẫn đăng nhập khi mở nhiều tab hay quay lại sau vài ngày, để không phải đăng nhập lại liên tục.
- **US-F01-03:** Là sinh viên quên mật khẩu, tôi muốn nhận mã OTP qua email để đặt mật khẩu mới.

## 4. Luật nghiệp vụ

- **BR-F01-01:** Email không phân biệt hoa thường, được cắt khoảng trắng và là duy nhất. Email trùng → 409 ở trường `email`.
- **BR-F01-02:** Mật khẩu dài 8–72 ký tự (72 là giới hạn của bcrypt), có ít nhất một chữ cái và một chữ số. FE và BE dùng chung luật này cho đăng ký và đặt lại mật khẩu. FE còn đòi hai ô mật khẩu phải khớp nhau.
- **BR-F01-03:** Đăng ký phải đồng ý điều khoản và dùng email của trường đang được hỗ trợ; trường lấy từ đuôi email. Gửi form thì nhận mã 6 số qua email, nhập đúng mã mới có tài khoản và được đăng nhập luôn, hồ sơ ở trạng thái `profileCompleted = false` (BR-F14b-01 → 08).
- **BR-F01-04:** Sai email hay sai mật khẩu đều nhận cùng thông báo "Email hoặc mật khẩu không chính xác." (401). BE luôn chạy so khớp mật khẩu, kể cả khi email không tồn tại, để thời gian phản hồi không lộ email nào có tài khoản.
- **BR-F01-05:** Phiên dùng hai cookie `httpOnly`: access token sống 15 phút, refresh token sống 7 ngày. Ngoài cookie, BE nhận cả header `Authorization: Bearer`.
- **BR-F01-06:** Mỗi refresh token chỉ dùng được một lần, dùng xong thì đổi sang token mới.
  - Nhiều tab cùng refresh trong vòng 15 giây vẫn được chấp nhận. Khoảng ân hạn này **chỉ** áp dụng cho token bị thay do xoay vòng (cột `rotated_at`); token bị thu hồi do đăng xuất, đặt lại mật khẩu hay khóa tài khoản hết dùng ngay.
  - Dùng lại một token đã bị xoay vòng quá 15 giây thì coi là bị đánh cắp: BE thu hồi mọi phiên của tài khoản.
  - FE gộp các request cùng gặp 401 thành đúng một lần refresh.
- **BR-F01-07:** `profileCompleted` là đúng khi người dùng có cả trường và ngành. Chưa đủ thì FE đưa về `/onboarding`.
- **BR-F01-08:** Tài khoản `BANNED` bị từ chối (403) khi đăng nhập, khi refresh và ở mọi API cần đăng nhập. BE kiểm trạng thái ở mỗi request, nên bị khóa giữa phiên cũng bị đẩy ra ngay; FE về trang đăng nhập và hiện lý do.
- **BR-F01-09:** Luồng quên mật khẩu:
  1. Gửi email: luôn trả cùng một câu, dù email có tồn tại hay không.
  2. Mã OTP có 6 chữ số, hết hạn sau 5 phút. Mỗi tài khoản xin mã tối đa 1 lần mỗi 60 giây và 5 mã mỗi giờ; quá giới hạn thì không gửi mã nhưng câu trả lời vẫn như cũ. Mã mới làm mã cũ hết hiệu lực.
  3. Nhập sai mã 5 lần thì mã bị hủy.
  4. Mã đúng thì đổi lấy reset token, hết hạn sau 10 phút và chỉ dùng một lần.
  5. Đặt mật khẩu mới xong thì mọi phiên đang mở của tài khoản bị thu hồi.
- **BR-F01-10:** Chỉ người dùng đã đăng nhập mới vào được các trang trong app. Khách vào sẽ bị đưa về `/login`. Trang quản trị chỉ dành cho `ADMIN`; người dùng thường nhận trang 403.
- **BR-F01-11:** Giới hạn đăng nhập sai (đếm trong bộ nhớ của tiến trình BE):
  1. Sai 5 lần với cùng email + IP trong 15 phút thì cặp đó bị khóa 15 phút. Khóa theo cặp, không theo riêng email, để người khác không cố ý nhập sai mà khóa được tài khoản của mình ở máy khác.
  2. Một IP sai 30 lần (với bất kỳ email nào) trong 15 phút thì IP đó bị khóa 15 phút. Lớp này bỏ qua địa chỉ loopback (máy dev, CI, hoặc reverse proxy cùng máy chưa bật `TRUST_PROXY`).
  3. Đang bị khóa thì từ chối luôn, kể cả khi mật khẩu đúng: 429, mã `LOGIN_LOCKED`, header `Retry-After`, câu "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau N phút hoặc dùng "Quên mật khẩu"."
  4. Còn ≤ 2 lần thử thì câu báo sai kèm "Còn N lần thử trước khi bị tạm khóa 15 phút."
  5. Đăng nhập đúng thì xóa bộ đếm của cặp email + IP.
  6. Ngưỡng đổi được bằng `LOGIN_MAX_FAILS`, `LOGIN_IP_MAX_FAILS`, `LOGIN_LOCK_MINUTES`. Đứng sau reverse proxy thì đặt `TRUST_PROXY` để BE lấy đúng IP người dùng. Chạy nhiều tiến trình BE thì mỗi tiến trình đếm riêng.
- **BR-F01-12:** Giới hạn thử mã OTP đặt lại mật khẩu (đếm trong bộ nhớ, riêng với BR-F01-11):
  1. Thử 10 lần với cùng email + IP, hoặc 30 lần từ một IP (với bất kỳ email nào), trong 15 phút thì bị khóa thử mã 15 phút. Lớp theo IP bỏ qua địa chỉ loopback như BR-F01-11.
  2. Đang bị khóa thì nhận 429, mã `OTP_LOCKED`, header `Retry-After`, kể cả khi mã đúng.
  3. Email không có tài khoản cũng bị đếm như thường. Mã đúng thì xóa bộ đếm của cặp email + IP.
- **BR-F01-13:** Chỉ trang UniSpace (`CLIENT_ORIGIN`) được dùng phiên đăng nhập của người dùng. Request ghi dữ liệu (POST, PUT, PATCH, DELETE) có `Origin` khác thì nhận 403, mã `ORIGIN_NOT_ALLOWED`; socket có `Origin` khác thì bị từ chối lúc kết nối. Không có `Origin` (curl, test) thì vẫn được chấp nhận.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Họ tên | Có | 2–50 ký tự | |
| Email | Có | Email của trường được hỗ trợ, duy nhất | Lưu chữ thường. Trường lấy từ đuôi email |
| Mật khẩu | Có | 8–72 ký tự | FE: thêm chữ cái và chữ số |
| Đồng ý điều khoản | Có | Phải là `true` | |

## 6. Luồng chính

1. Khách mở `/register`, điền form và bấm **Tạo tài khoản**.
2. BE gửi mã 6 số tới email trường. Khách nhập đúng mã thì BE tạo tài khoản kèm hồ sơ trống rồi gắn cookie phiên. FE chuyển sang `/onboarding` (F02).
3. Lần sau, người dùng đăng nhập ở `/login` và vào thẳng bảng tin, hoặc vào onboarding nếu hồ sơ còn thiếu.
4. Access token hết hạn thì FE tự gọi `/auth/refresh` rồi gửi lại request, người dùng không thấy gì. Refresh thất bại thì FE về `/login` với thông báo "phiên đã hết hạn".

## 7. Tiêu chí nghiệm thu

- **AC-F01-01:** *Given* form hợp lệ *When* gửi form và nhập đúng mã *Then* nhận 201 kèm người dùng có `profileCompleted = false`, cookie phiên được gắn và FE vào `/onboarding`.
- **AC-F01-02:** *Given* email đã có người dùng (khác hoa thường cũng tính) *When* đăng ký *Then* nhận 409 và lỗi hiện ở ô email.
- **AC-F01-03:** *Given* sai mật khẩu, hoặc email không tồn tại *When* đăng nhập *Then* nhận 401 với cùng một thông báo.
- **AC-F01-04:** *Given* tài khoản `BANNED` *When* đăng nhập đúng mật khẩu, hoặc đang dùng app *Then* nhận 403 và FE hiện lý do ở trang đăng nhập.
- **AC-F01-05:** *Given* access token đã hết hạn *When* nhiều request cùng gặp 401 *Then* FE chỉ refresh một lần, các request được gửi lại và thành công.
- **AC-F01-06:** *Given* refresh token đã bị thu hồi quá 15 giây *When* có người dùng lại nó *Then* nhận 401 và mọi phiên của tài khoản bị thu hồi.
- **AC-F01-07:** *Given* đã đăng xuất *When* gọi `/auth/me` *Then* nhận 401, và refresh token cũ không còn dùng được.
- **AC-F01-08:** *Given* email bất kỳ *When* gửi quên mật khẩu *Then* luôn nhận cùng một câu trả lời. Xin mã lần hai trong vòng 60 giây thì không có mã mới.
- **AC-F01-09:** *Given* mã OTP *When* nhập sai 5 lần *Then* mã bị hủy. Mã đúng thì nhận reset token; đặt mật khẩu xong thì đăng nhập được bằng mật khẩu mới, còn các phiên cũ đều bị thu hồi.
- **AC-F01-10:** *Given* khách chưa đăng nhập *When* mở một trang trong app *Then* bị đưa về `/login`. *Given* người dùng thường *When* mở `/admin` *Then* thấy trang 403.
- **AC-F01-11:** *Given* đã sai mật khẩu 4 lần *When* sai lần thứ 5 *Then* nhận 429 `LOGIN_LOCKED` kèm `Retry-After`; nhập đúng mật khẩu trong lúc khóa cũng nhận 429. Lần sai thứ 4 đã báo "Còn 1 lần thử".
- **AC-F01-12:** *Given* đã sai 4 lần *When* đăng nhập đúng *Then* bộ đếm về 0 (sai thêm 4 lần vẫn chỉ là 401).
- **AC-F01-13:** *Given* vừa đăng xuất, hoặc vừa đặt lại mật khẩu *When* dùng lại refresh token cũ (dù chưa tới 15 giây) *Then* nhận 401.
- **AC-F01-14:** *Given* gọi thẳng API *When* đăng ký với mật khẩu thiếu chữ số hoặc thiếu chữ cái *Then* nhận 400 ở đúng trường, không tạo tài khoản. Đặt lại mật khẩu với mật khẩu mới thiếu chữ số cũng nhận 400.
- **AC-F01-15:** *Given* tài khoản đã nhận 5 mã đặt lại mật khẩu trong một giờ *When* xin thêm *Then* nhận cùng câu trả lời nhưng không có mã mới. Mã cũ nhất đã quá một giờ thì xin được tiếp.
- **AC-F01-16:** *Given* đã thử mã OTP 10 lần với cùng email + IP *When* thử lần thứ 11 *Then* nhận 429 `OTP_LOCKED` kèm `Retry-After`, dù email có tài khoản hay không.
- **AC-F01-17:** *Given* đang đăng nhập *When* một trang web khác gửi request ghi dữ liệu tới BE *Then* nhận 403 `ORIGIN_NOT_ALLOWED`, không có gì thay đổi. Trang UniSpace vẫn gọi bình thường.
- **AC-F01-18:** *Given* đang đăng nhập *When* một trang web khác mở socket tới BE *Then* bị từ chối, không nhận được sự kiện nào.

## 8. API

Chi tiết ở [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F01`. `/auth/login` có thêm phản hồi 429 `LOGIN_LOCKED` (BR-F01-11), `/auth/verify-reset-otp` có 429 `OTP_LOCKED` (BR-F01-12).

| Method | Path | Mục đích |
|---|---|---|
| POST | `/auth/register` | Gửi form, nhận mã qua email (202) |
| POST | `/auth/register/resend` | Gửi lại mã |
| POST | `/auth/register/confirm` | Nhập mã, tạo tài khoản và đăng nhập luôn (201, trả `User`) |
| POST | `/auth/login` | Đăng nhập (200, trả `User`) |
| POST | `/auth/refresh` | Đổi refresh token lấy cặp token mới |
| POST | `/auth/logout` | Thu hồi refresh token, xóa cookie (204) |
| GET | `/auth/me` | Người dùng hiện tại `{ id, email, fullName, role, profileCompleted }` |
| POST | `/auth/forgot-password` | Gửi mã OTP qua email |
| POST | `/auth/verify-reset-otp` | Đổi mã OTP lấy `resetToken` |
| POST | `/auth/reset-password` | Đặt mật khẩu mới bằng `resetToken` |

## 9. Giao diện

- **`/register`:** form kèm thanh độ mạnh mật khẩu; email đúng đuôi thì hiện tên trường, sai đuôi thì hiện danh sách trường đang hỗ trợ. Gửi xong chuyển sang màn nhập mã.
- **`/login`:** link "Quên mật khẩu?", thông báo lỗi lần trước bị xóa khi gửi lại form. Sai nhiều lần thì hiện câu báo số lần còn lại, rồi câu tạm khóa của BE (BR-F01-11).
- **`/forgot-password`:**
  - Bước 1 nhập email.
  - Bước 2 có 6 ô OTP: gõ số tự nhảy sang ô sau, dán chuỗi thì chỉ lấy chữ số, nút "Gửi lại" khóa 60 giây, đồng hồ đếm ngược 5 phút.
  - Bước 3 đặt mật khẩu mới, xong thì hiện màn "Đã đặt lại mật khẩu" và nút đăng nhập.
- Trang đã đăng nhập mà vào `/login` hay `/forgot-password` thì bị chuyển đi.

## 10. Câu hỏi còn mở

- ~~**Q-F01-01:**~~ Đã xong: FE nối đủ bước nhập OTP (`/auth/verify-reset-otp`) và đặt mật khẩu mới.
- ~~**Q-F01-02:**~~ Đã xong 24/12: BE kiểm mật khẩu và MSSV như FE (BR-F01-02, AC-F01-14).
- ~~**Q-F01-03:**~~ Đã xong 24/12: 8 endpoint `/auth/*` có trong `openapi.yaml` (tag `F01`).
- ~~**Q-F01-04:**~~ Đã xong 24/12: BR-F01-11.
- ~~**Q-F01-05:**~~ Đã xong 24/12: `BE/src/test/api/auth.api.test.ts` bao phủ AC-F01-01 → 03, 06 → 09, 11 → 13; `login-throttle.test.ts` kiểm luật khóa. Viết test phát hiện lỗi token đã đăng xuất / đặt lại mật khẩu vẫn refresh được trong 15 giây, đã sửa (AC-F01-13, migration `refresh_token_rotated_at`).

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
| 24/12 | Giới hạn đăng nhập sai (BR-F01-11, AC-F01-11, 12); ân hạn refresh chỉ cho token xoay vòng (BR-F01-06, AC-F01-13); test API F01; đóng Q-F01-01, 04, 05 | Trưởng nhóm |
| 24/12 | BE kiểm luật mật khẩu và MSSV (BR-F01-02, AC-F01-14); thêm `/auth/*` vào OpenAPI; đóng Q-F01-02, 03 | Trưởng nhóm |
| 29/12 | Sửa phần ngoài phạm vi: nút SSO / Google / Zalo và ô "Ghi nhớ đăng nhập" đã gỡ khỏi giao diện; chốt không làm đổi email, tự xóa tài khoản, xác thực 2 lớp | Trưởng nhóm |
| 29/12 | Đăng ký bằng email trường, nhập mã mới có tài khoản (F14b): sửa BR-F01-03, AC-F01-01, luồng, API | Trưởng nhóm |
| 29/12 | Bỏ MSSV khỏi form đăng ký, lấy từ email trường (BR-F14b-22): sửa BR-F01-02, AC-F01-14 | Trưởng nhóm |
| 30/12 | Giới hạn 5 mã đặt lại mật khẩu mỗi giờ (BR-F01-09) và số lần thử mã (BR-F01-12, AC-F01-15, 16) | Trưởng nhóm |
| 30/12 | Chỉ nhận request ghi dữ liệu và socket từ trang UniSpace (BR-F01-13, AC-F01-17, 18) | Trưởng nhóm |
