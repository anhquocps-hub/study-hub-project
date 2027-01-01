# F14 — Xác minh trường học

| | |
|---|---|
| **Trạng thái** | Đã triển khai (24/12); cách xác minh thay bằng đăng ký bằng email trường ([F14b](../F14b-dang-ky-email-truong/spec.md), 29/12) |
| **Ưu tiên** | P1 |
| **Người viết** | Trưởng nhóm |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Community (cộng đồng nội bộ trường), mục Admin |
| **Phụ thuộc** | F01 (tài khoản, gửi mail OTP), F02 (trường trong hồ sơ), F03 (cộng đồng `SCHOOL_ONLY`, tạo cộng đồng), F12 (trang quản trị) |

## 1. Mục tiêu

Trước đây trường trong hồ sơ là do người dùng **tự chọn**: ai chọn UIT cũng vào được cộng đồng nội bộ của UIT. F14 dùng mã gửi qua **email do trường cấp** để chứng minh người dùng thuộc trường, và dùng kết quả đó để mở cộng đồng nội bộ trường và cộng đồng gắn tên trường.

Xác minh chứng minh **người dùng thuộc trường**, không chứng minh MSSV. MSSV vẫn là thông tin tự khai (F02).

> **Từ 29/12 (F14b):** việc nhập mã diễn ra ngay lúc đăng ký, nên ai có tài khoản mới cũng đã xác minh. Trang `/profile/verify-school`, các API `/me/school-verification*`, nút thu hồi của Admin và bảng `school_email_challenges` đã bỏ. Spec này còn giữ huy hiệu và luật vào cộng đồng gắn trường.

## 2. Phạm vi

**Trong phạm vi**
- Huy hiệu "Đã xác minh" ở hồ sơ, danh sách thành viên cộng đồng, kết quả tìm người.
- Cộng đồng `SCHOOL_ONLY` chỉ nhận người đã xác minh đúng trường đó (thành viên cũ giữ nguyên).
- Cộng đồng chung của trường (`UNIVERSITY`) chỉ Admin tạo; cộng đồng do người dùng tạo mà gắn trường thì phải đã xác minh trường đó và chờ Admin duyệt.
- Admin: trang "Trường" sửa tên miền email của từng trường; xem email trường đã xác minh trong ngăn chi tiết người dùng.

**Ngoài phạm vi**
- Xác minh bằng ảnh thẻ sinh viên (Admin duyệt): không làm.
- Kiểm tra MSSV có thật ở trường: không có nguồn dữ liệu để đối chiếu.
- Xác minh lại định kỳ (ví dụ mỗi năm): chưa làm, xác minh không hết hạn.

## 3. User story

- **US-F14-01:** Là sinh viên, tôi muốn xác minh mình học ở trường để vào được cộng đồng nội bộ của trường.
- **US-F14-02:** Là sinh viên, tôi muốn người khác thấy hồ sơ của tôi đã được xác minh trường.
- **US-F14-03:** Là Admin, tôi muốn khai báo tên miền email của từng trường.

## 4. Luật nghiệp vụ

- **BR-F14-01:** Người dùng được coi là đã xác minh khi có bản ghi `SchoolVerification` **và** trường trong bản ghi trùng `User.universityId`. Bản ghi được tạo lúc đăng ký (BR-F14b-06); người dùng không tự đổi được trường.
- **BR-F14-02, 03:** Thay bằng BR-F14b-01 (đuôi email) và BR-F14b-05 (luật của mã).
- **BR-F14-04:** Một email trường chỉ thuộc một tài khoản (409). Email trường chỉ chủ tài khoản và Admin thấy; API công khai chỉ trả `schoolVerified: true/false`.
- **BR-F14-05:** Tham gia cộng đồng `SCHOOL_ONLY` cần cùng trường **và** đã xác minh trường đó; chưa xác minh → 403 `SCHOOL_NOT_VERIFIED`, `joinBlocker = NOT_VERIFIED`. Admin không cần xác minh. Thành viên đã vào từ trước vẫn giữ nguyên.
- **BR-F14-06:** Cộng đồng `UNIVERSITY` chỉ Admin tạo (người khác → 403 `UNIVERSITY_ADMIN_ONLY`). Người dùng tạo cộng đồng gắn trường (loại `SUBJECT`, hoặc mức `SCHOOL_ONLY`) thì trường phải là trường mình **đã xác minh** (nếu không → 403 `SCHOOL_NOT_VERIFIED`) và cộng đồng ở trạng thái `PENDING_APPROVAL` cho tới khi Admin duyệt. Cộng đồng không gắn trường có hiệu lực ngay.
- **BR-F14-07:** Admin sửa tên miền email của trường (tối đa 5, viết thường, bỏ `@` đầu). Đổi tên miền không ảnh hưởng người đã xác minh. Muốn chặn một người thì khóa tài khoản (F12).

## 5. Dữ liệu

| Bảng / cột | Ý nghĩa |
|---|---|
| `universities.email_domains` | Mảng tên miền email sinh viên. Rỗng = chưa nhận đăng ký |
| `school_verifications` | Mỗi người tối đa một dòng: `user_id` (unique), `university_id`, `email` (unique), `verified_at` |

Seed: tên miền 6 trường mẫu (uit `gm.uit.edu.vn`, hcmus `student.hcmus.edu.vn`, hcmut `hcmut.edu.vn`, hcmute `student.hcmute.edu.vn`, ueh `st.ueh.edu.vn`, ussh `hcmussh.edu.vn`); chỉ điền khi trường chưa có tên miền. Tài khoản mẫu `@studyhub.vn` được đánh dấu đã xác minh. Mỗi trường có một cộng đồng chung do Admin tạo.

## 6. Luồng chính

1. Sinh viên đăng ký bằng email trường (F14b) → hồ sơ có huy hiệu "Đã xác minh" ngay.
2. Mở cộng đồng nội bộ của trường mình → "Tham gia" là vào được. Trường khác → màn khóa, ghi rõ lý do.
3. Tài khoản có từ trước F14b mà không dùng email trường: màn khóa ghi "Tài khoản chưa xác minh trường", không có cách xác minh thêm.

## 7. Tiêu chí nghiệm thu

- **AC-F14-01 → 06:** Thay bằng AC-F14b-01 → 06.
- **AC-F14-07:** Người dùng tạo `UNIVERSITY` → 403; tạo `SUBJECT` gắn trường khi chưa xác minh → 403; đã xác minh → 201, `PENDING_APPROVAL`; cộng đồng sở thích không gắn trường → `ACTIVE`.
- **AC-F14-08:** Admin xem số người đã xác minh theo trường, sửa tên miền (sai định dạng → 400), thấy email trường trong danh sách người dùng.

Test: `BE/src/test/api/school-verification.api.test.ts` (AC-F14-07, 08), `BE/src/test/api/community.api.test.ts` (BR-F14-05), `BE/src/test/community.policy.test.ts`, `FE/src/pages/OnboardingPage.test.tsx`, e2e `e2e/tests/scenario-h.spec.ts`.

## 8. API

Có trong `specs/api/openapi.yaml` (tag F14):

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/admin/universities` | Danh sách trường, tên miền, số người đã xác minh |
| PATCH | `/admin/universities/{id}` | `{ emailDomains }` |

Thêm vào dữ liệu có sẵn: `schoolVerified` ở hồ sơ, thành viên cộng đồng, kết quả tìm người; `joinBlocker` ở cộng đồng; `schoolVerification { email, verifiedAt }` ở danh sách và chi tiết người dùng của Admin.

## 9. Giao diện

- Huy hiệu: icon kèm chữ "Đã xác minh" ở hồ sơ; chỉ icon (có nhãn cho trình đọc màn hình) ở danh sách thành viên và kết quả tìm người.
- Hộp thoại "Tạo cộng đồng": chỉ còn loại Sở thích / Môn học, ghi chú "Cộng đồng chung của cả trường do quản trị viên UniSpace tạo". Cộng đồng gắn trường hiện thông báo cần duyệt, hoặc cảnh báo và khóa nút tạo khi tài khoản chưa xác minh trường.
- Admin: mục "Trường" (`/admin/universities`); ngăn chi tiết người dùng có dòng "Xác minh trường" kèm email.

## 10. Câu hỏi còn mở

- **Q-F14-01:** Đối chiếu tên miền 29/12: hcmute, hcmus, hcmut, ussh khớp tài liệu các trường công bố; uit do trưởng nhóm xác nhận. Còn **ueh** `st.ueh.edu.vn` là dự đoán, cần kiểm tra trước khi deploy (Admin sửa được trên giao diện). Đuôi của hcmut và ussh được dùng chung với cán bộ nên chỉ chứng minh là người của trường, không chắc là sinh viên.
- **Q-F14-02:** Khi deploy cần dịch vụ gửi mail có SPF/DKIM; gửi từ SMTP cá nhân dễ bị mail trường chặn hoặc đẩy vào Spam.
- **Q-F14-03:** Chưa giới hạn số lần gửi theo IP (đã có giới hạn theo email).

## Lịch sử

| Ngày | Nội dung | Người sửa |
|---|---|---|
| 24/12 | Tạo spec, triển khai đủ BE / FE / test / e2e H | Trưởng nhóm |
| 29/12 | Thêm trường mẫu USSH; đối chiếu tên miền các trường (Q-F14-01) | Trưởng nhóm |
| 29/12 | F14b: xác minh gộp vào lúc đăng ký; bỏ trang xác minh riêng, API `/me/school-verification*`, thu hồi xác minh | Trưởng nhóm |
