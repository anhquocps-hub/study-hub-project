# F14 — Xác minh trường học

| | |
|---|---|
| **Trạng thái** | Đã triển khai (24/12) |
| **Ưu tiên** | P1 |
| **Người viết** | Trưởng nhóm |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Community (cộng đồng nội bộ trường), mục Admin |
| **Phụ thuộc** | F01 (tài khoản, gửi mail OTP), F02 (trường trong hồ sơ), F03 (cộng đồng `SCHOOL_ONLY`, tạo cộng đồng), F12 (trang quản trị) |

## 1. Mục tiêu

Trước đây trường trong hồ sơ là do người dùng **tự chọn**: ai chọn UIT cũng vào được cộng đồng nội bộ của UIT. F14 cho người dùng chứng minh mình thuộc trường bằng cách nhận mã qua **email do trường cấp**, và dùng kết quả đó để mở cộng đồng nội bộ trường và cộng đồng gắn tên trường.

Xác minh chứng minh **người dùng thuộc trường**, không chứng minh MSSV. MSSV vẫn là thông tin tự khai (F02).

## 2. Phạm vi

**Trong phạm vi**
- Trang "Xác minh trường" `/profile/verify-school`: nhập email trường → nhận mã 6 số → nhập mã → đã xác minh; gỡ xác minh.
- Huy hiệu "Đã xác minh" ở hồ sơ, danh sách thành viên cộng đồng, kết quả tìm người.
- Cộng đồng `SCHOOL_ONLY` chỉ nhận người đã xác minh đúng trường đó (thành viên cũ giữ nguyên).
- Cộng đồng chung của trường (`UNIVERSITY`) chỉ Admin tạo; cộng đồng do người dùng tạo mà gắn trường thì phải đã xác minh trường đó và chờ Admin duyệt.
- Admin: trang "Trường & xác minh" sửa tên miền email của từng trường; xem email trường đã xác minh và thu hồi xác minh trong ngăn chi tiết người dùng.

**Ngoài phạm vi**
- Xác minh bằng ảnh thẻ sinh viên (Admin duyệt): không làm.
- Kiểm tra MSSV có thật ở trường: không có nguồn dữ liệu để đối chiếu.
- Xác minh email đăng nhập lúc đăng ký: vẫn chưa có (đăng ký bằng email trường **không** tự động được tính là đã xác minh).
- Xác minh lại định kỳ (ví dụ mỗi năm): chưa làm, xác minh không hết hạn.

## 3. User story

- **US-F14-01:** Là sinh viên, tôi muốn xác minh mình học ở trường để vào được cộng đồng nội bộ của trường.
- **US-F14-02:** Là sinh viên, tôi muốn người khác thấy hồ sơ của tôi đã được xác minh trường.
- **US-F14-03:** Là Admin, tôi muốn khai báo tên miền email của từng trường và thu hồi xác minh khi có gian lận.

## 4. Luật nghiệp vụ

- **BR-F14-01:** Người dùng được coi là đã xác minh khi có bản ghi `SchoolVerification` **và** trường trong bản ghi trùng `User.universityId`. Đổi trường trong hồ sơ thì huy hiệu ẩn đi; quay lại trường cũ thì xác minh cũ có hiệu lực lại.
- **BR-F14-02:** Email trường phải có **đúng** một tên miền trong `University.emailDomains` của trường đang chọn (không nhận tên miền con, ví dụ `x.student.hcmute.edu.vn`). Trường chưa có tên miền → 400 `SCHOOL_UNSUPPORTED`. Chưa chọn trường → 400 `NO_UNIVERSITY`.
- **BR-F14-03:** Mã 6 số, băm trước khi lưu, hiệu lực 10 phút, sai tối đa 5 lần (sai lần thứ 5 thì mã hết hiệu lực, 400 `CODE_EXPIRED`). Mỗi lần gửi mã mới làm mã cũ hết hiệu lực. Gửi lại phải cách 60 giây (429 `RESEND_COOLDOWN`), tối đa 5 lần mỗi giờ (429 `TOO_MANY_CODES`); 429 có header `Retry-After`. Khi dev chưa cấu hình SMTP, mã được in ra terminal BE.
- **BR-F14-04:** Một email trường chỉ xác minh cho một tài khoản (409). Gỡ xác minh hoặc Admin thu hồi thì email được giải phóng. Email trường chỉ chủ tài khoản (bản che `a***@…`) và Admin (đầy đủ) thấy; API công khai chỉ trả `schoolVerified: true/false`.
- **BR-F14-05:** Tham gia cộng đồng `SCHOOL_ONLY` cần cùng trường **và** đã xác minh trường đó; chưa xác minh → 403 `SCHOOL_NOT_VERIFIED`, `joinBlocker = NOT_VERIFIED`. Admin không cần xác minh. Thành viên đã vào từ trước vẫn giữ nguyên.
- **BR-F14-06:** Cộng đồng `UNIVERSITY` chỉ Admin tạo (người khác → 403 `UNIVERSITY_ADMIN_ONLY`). Người dùng tạo cộng đồng gắn trường (loại `SUBJECT`, hoặc mức `SCHOOL_ONLY`) thì trường phải là trường mình **đã xác minh** (nếu không → 403 `SCHOOL_NOT_VERIFIED`) và cộng đồng ở trạng thái `PENDING_APPROVAL` cho tới khi Admin duyệt. Cộng đồng không gắn trường có hiệu lực ngay.
- **BR-F14-07:** Admin sửa tên miền email của trường (tối đa 5, viết thường, bỏ `@` đầu). Đổi tên miền không ảnh hưởng người đã xác minh. Admin thu hồi xác minh của một người: 204, chưa có thì 404.

## 5. Dữ liệu

| Bảng / cột | Ý nghĩa |
|---|---|
| `universities.email_domains` | Mảng tên miền email sinh viên. Rỗng = chưa hỗ trợ xác minh |
| `school_verifications` | Mỗi người tối đa một dòng: `user_id` (unique), `university_id`, `email` (unique), `verified_at` |
| `school_email_challenges` | Mã đang chờ: `user_id`, `university_id`, `email`, `code_hash`, `attempts`, `expires_at`. Giữ 1 ngày để đếm số lần gửi |

Seed: tên miền 6 trường mẫu (uit `gm.uit.edu.vn`, hcmus `student.hcmus.edu.vn`, hcmut `hcmut.edu.vn`, hcmute `student.hcmute.edu.vn`, ueh `st.ueh.edu.vn`, ussh `hcmussh.edu.vn`); chỉ điền khi trường chưa có tên miền. Tài khoản mẫu `@studyhub.vn` được đánh dấu đã xác minh. Mỗi trường có một cộng đồng chung do Admin tạo.

## 6. Luồng chính

1. Sinh viên mở cộng đồng nội bộ trường khi chưa xác minh → màn khóa, nút "Xác minh trường để tham gia" dẫn tới `/profile/verify-school?next=/communities/:id`. Hồ sơ của chủ tài khoản chưa xác minh cũng có liên kết "Xác minh trường".
2. Nhập email trường → "Gửi mã xác minh" → màn nhập mã: email đã che, đồng hồ hết hạn, "Gửi lại mã (60s)", "Dùng email khác".
3. Nhập đúng mã → thông báo "Đã xác minh bạn là sinh viên …" → quay về trang `next` (nếu có) hoặc hiện trạng thái đã xác minh, kèm "Gỡ xác minh" (có hỏi lại).

## 7. Tiêu chí nghiệm thu

- **AC-F14-01:** *Given* sinh viên HCMUTE chưa xác minh *When* gửi mã tới email `@student.hcmute.edu.vn` và nhập đúng mã *Then* trạng thái là `VERIFIED`, hồ sơ có `schoolVerified = true` (người khác cũng thấy). Nhập sai thì báo "Còn N lần thử".
- **AC-F14-02:** *Given* email sai đuôi (gmail, trường khác, tên miền con) *Then* 400 ở trường `email`; trường chưa có tên miền → `SCHOOL_UNSUPPORTED`.
- **AC-F14-03:** Gửi lại trong 60 giây → 429 kèm `Retry-After`; gửi mã mới thì mã cũ không dùng được.
- **AC-F14-04:** Sai 5 lần → `CODE_EXPIRED`, trạng thái về `NONE`.
- **AC-F14-05:** Email đã xác minh cho người khác → 409; người đó gỡ xác minh thì email dùng lại được.
- **AC-F14-06:** Đổi trường → mất huy hiệu; tham gia cộng đồng nội bộ trường mới → 403 `SCHOOL_NOT_VERIFIED`.
- **AC-F14-07:** Người dùng tạo `UNIVERSITY` → 403; tạo `SUBJECT` gắn trường khi chưa xác minh → 403; đã xác minh → 201, `PENDING_APPROVAL`; cộng đồng sở thích không gắn trường → `ACTIVE`.
- **AC-F14-08:** Admin xem số người đã xác minh theo trường, sửa tên miền (sai định dạng → 400), thấy email trường trong danh sách người dùng và thu hồi xác minh.

Test: `BE/src/test/api/school-verification.api.test.ts` (AC-F14-01 → 08), `BE/src/test/community.policy.test.ts`, `FE/src/pages/SchoolVerificationPage.test.tsx`, e2e `e2e/tests/scenario-h.spec.ts`.

## 8. API

Có trong `specs/api/openapi.yaml` (tag F14):

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/me/school-verification` | Trạng thái: `NONE` / `PENDING` / `VERIFIED`, trường, tên miền, email đã che, thời hạn mã, lúc được gửi lại |
| POST | `/me/school-verification/email` | `{ email }`, gửi mã |
| POST | `/me/school-verification/confirm` | `{ code }`, nhập mã |
| DELETE | `/me/school-verification` | Gỡ xác minh |
| GET | `/admin/universities` | Danh sách trường, tên miền, số người đã xác minh |
| PATCH | `/admin/universities/{id}` | `{ emailDomains }` |
| DELETE | `/admin/users/{id}/school-verification` | Thu hồi xác minh |

Thêm vào dữ liệu có sẵn: `schoolVerified` ở hồ sơ, thành viên cộng đồng, kết quả tìm người; `joinBlocker` ở cộng đồng; `schoolVerification { email, verifiedAt }` ở danh sách và chi tiết người dùng của Admin.

## 9. Giao diện

- `/profile/verify-school`: một thẻ theo 3 trạng thái; trường chưa hỗ trợ hoặc hồ sơ chưa có trường thì hiện lời nhắc tương ứng. 6 ô nhập mã co lại vừa màn 360px.
- Huy hiệu: icon kèm chữ "Đã xác minh" ở hồ sơ; chỉ icon (có nhãn cho trình đọc màn hình) ở danh sách thành viên và kết quả tìm người.
- Hộp thoại "Tạo cộng đồng": chỉ còn loại Sở thích / Môn học, ghi chú "Cộng đồng chung của cả trường do quản trị viên UniSpace tạo". Cộng đồng gắn trường hiện thông báo cần duyệt, hoặc cảnh báo kèm liên kết "Xác minh trường" và khóa nút tạo khi chưa xác minh.
- Sửa hồ sơ: đổi trường khi đã xác minh thì hiện gợi ý "Đổi trường sẽ mất huy hiệu…".
- Admin: mục "6. Trường & xác minh" (`/admin/universities`); ngăn chi tiết người dùng có dòng "Xác minh trường" và nút "Thu hồi xác minh".

## 10. Câu hỏi còn mở

- **Q-F14-01:** Đối chiếu tên miền 29/12: hcmute, hcmus, hcmut, ussh khớp tài liệu các trường công bố; uit do trưởng nhóm xác nhận. Còn **ueh** `st.ueh.edu.vn` là dự đoán, cần kiểm tra trước khi deploy (Admin sửa được trên giao diện). Đuôi của hcmut và ussh được dùng chung với cán bộ nên chỉ chứng minh là người của trường, không chắc là sinh viên.
- **Q-F14-02:** Khi deploy cần dịch vụ gửi mail có SPF/DKIM; gửi từ SMTP cá nhân dễ bị mail trường chặn hoặc đẩy vào Spam.
- **Q-F14-03:** Chưa giới hạn số lần gửi theo IP (đã có giới hạn theo tài khoản).

## Lịch sử

| Ngày | Nội dung | Người sửa |
|---|---|---|
| 24/12 | Tạo spec, triển khai đủ BE / FE / test / e2e H | Trưởng nhóm |
| 29/12 | Thêm trường mẫu USSH; đối chiếu tên miền các trường (Q-F14-01) | Trưởng nhóm |
