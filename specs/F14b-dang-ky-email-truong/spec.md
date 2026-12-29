# F14b — Đăng ký bằng email trường

| | |
|---|---|
| **Trạng thái** | Đã triển khai (29/12) |
| **Ưu tiên** | P1 |
| **Người viết** | Trưởng nhóm |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Authentication, mục Admin |
| **Phụ thuộc** | F01 (đăng ký), F02 (trường, ngành), F14 (đuôi email trường), F12 (trang quản trị) |

## 1. Mục tiêu

UniSpace chỉ dành cho sinh viên các trường được hỗ trợ. Hiện ai cũng đăng ký được bằng email bất kỳ và tự chọn trường, muốn chứng minh thì phải xác minh trường ở một trang riêng. F14b gộp hai việc làm một: đăng ký bằng email trường, nhập mã gửi tới email đó là có tài khoản và được tính là sinh viên trường đó.

## 2. Phạm vi

**Trong phạm vi**
- Chỉ nhận đăng ký khi đuôi email thuộc một trường Admin đã thêm. Trường được nhận ra từ đuôi email.
- Mã 6 số gửi tới email trường. Nhập đúng mã thì tài khoản mới được tạo.
- Admin thêm trường mới: tên, tên viết tắt, đuôi email.
- Sinh viên chọn ngành từ danh sách của trường, như hiện tại.
- Admin quản lý danh sách ngành của từng trường: thêm, đổi tên, xóa.

**Ngoài phạm vi**
- Form đề nghị thêm trường và hàng chờ duyệt.
- Admin quản lý môn học. Xóa trường, gộp trường.
- Đăng nhập SSO, đổi email đăng nhập.
- Khôi phục tài khoản khi sinh viên không còn dùng được email trường (ví dụ sau tốt nghiệp): vẫn đăng nhập được, nhưng quên mật khẩu thì không lấy lại được.

**Thay thế trong spec khác** (sửa cùng PR code)

| Spec | Thay đổi |
|---|---|
| F01 | BR-F01-03: không chọn trường lúc đăng ký, không đăng nhập luôn mà phải nhập mã. AC-F01-01 đổi theo |
| F02 | Phạm vi: danh mục trường và ngành sửa được ở trang quản trị; người dùng không tự đổi được trường |
| F14 | Bỏ trang `/profile/verify-school`, các API `/me/school-verification*` và nút thu hồi xác minh. Giữ huy hiệu và luật vào cộng đồng nội bộ trường (BR-F14-05, 06) |

## 3. User story

- **US-F14b-01:** Là sinh viên, tôi muốn đăng ký bằng email trường và được nhận ra trường ngay, để không phải xác minh thêm lần nữa.
- **US-F14b-02:** Là sinh viên, tôi muốn biết mọi người trên UniSpace đều là sinh viên thật của trường họ ghi.
- **US-F14b-03:** Là Admin, tôi muốn thêm trường và đuôi email để sinh viên trường đó đăng ký được, không cần sửa code.
- **US-F14b-04:** Là Admin, tôi muốn thêm, đổi tên, xóa ngành của từng trường mà không làm thay đổi hồ sơ của sinh viên đang học ngành đó.

## 4. Luật nghiệp vụ

**Đăng ký**
- **BR-F14b-01:** Phần sau `@` của email phải trùng **đúng** một đuôi trong `University.emailDomains`, không nhận tên miền con. Không trùng → 400 `SCHOOL_EMAIL_REQUIRED` ở ô `email`: "Chỉ nhận email sinh viên của các trường được hỗ trợ." Không gửi mã, không lưu gì.
- **BR-F14b-02:** Trường lấy theo đuôi email. BE bỏ qua `universityId` nếu client có gửi.
- **BR-F14b-03:** Gửi form hợp lệ thì BE lưu một **đăng ký chờ** và gửi mã, **chưa** tạo tài khoản. Mật khẩu được băm trước khi lưu. Đăng ký chờ quá 24 giờ thì bị dọn.
- **BR-F14b-04:** Mỗi lần gửi form trả về một `signupId` ngẫu nhiên. Nhập mã phải kèm đúng `signupId` đó. Nhờ vậy, người khác gửi form bằng email của mình không thể khiến mình xác nhận nhầm tài khoản mang mật khẩu của họ.
- **BR-F14b-05:** Mã theo luật của F14: 6 số, băm trước khi lưu, hiệu lực 10 phút, sai tối đa 5 lần. Gửi lại cách nhau 60 giây, tối đa 5 mã mỗi giờ cho một email, tính cả khi gửi form lại từ đầu. Quá giới hạn → 429 kèm `Retry-After`.
- **BR-F14b-06:** Nhập đúng mã thì trong một transaction: tạo tài khoản, hồ sơ, bản ghi `SchoolVerification`, xóa đăng ký chờ. Sau đó đăng nhập luôn và vào `/onboarding`.
- **BR-F14b-07:** Email đã có tài khoản → 409, như BR-F01-01. Hai đăng ký chờ cùng email thì ai nhập đúng mã trước sẽ có tài khoản, người sau nhận 409.
- **BR-F14b-22:** Form đăng ký không hỏi MSSV. Phần trước `@` toàn chữ số (6–12 số) thì BE lưu luôn làm MSSV; email đặt theo tên thì MSSV để trống. BE bỏ qua `studentId` nếu client có gửi. Sinh viên sửa hoặc điền MSSV trong hồ sơ (F02).
- **BR-F14b-08:** Gửi mail lỗi → 503 "Chưa gửi được mã, vui lòng thử lại", và lần gửi đó không bị tính vào giới hạn.

**Đăng nhập và tài khoản có sẵn**
- **BR-F14b-09:** Chỉ kiểm tra đuôi email lúc đăng ký. Vì không có cách tạo tài khoản nào khác, người không có email trường cũng không đăng nhập được. Tài khoản mẫu `@studyhub.vn` và Admin tạo bằng seed vẫn đăng nhập bình thường.
- **BR-F14b-10:** Admin bỏ một đuôi thì chỉ chặn đăng ký mới. Tài khoản đã có không bị ảnh hưởng; muốn chặn một người thì dùng khóa tài khoản (F12).
- **BR-F14b-11:** Người dùng không tự đổi được trường. `PATCH /profiles/me` và `PUT /profiles/me/academic` không nhận `universityId`.

**Admin thêm trường**
- **BR-F14b-12:** Bắt buộc: tên (5–120 ký tự), tên viết tắt (2–12 chữ cái không dấu hoặc số, không trùng, không đổi được về sau vì dùng làm mã trường và hiện trên thẻ bài), 1–5 đuôi email. Form này không có ô ngành, ngành thêm sau ở danh sách ngành (BR-F14b-15).
- **BR-F14b-13:** Một đuôi chỉ thuộc một trường → trùng thì 409 `DOMAIN_TAKEN` kèm tên trường đang dùng. Không nhận đuôi công cộng (`gmail.com`, `outlook.com`, `yahoo.com`, `icloud.com`…) → 400 `PUBLIC_EMAIL_DOMAIN`. Áp dụng cả khi sửa đuôi của trường có sẵn.
- **BR-F14b-14:** Thêm trường thì tạo luôn cộng đồng chung "Sinh viên <tên viết tắt>" (`UNIVERSITY`, `SCHOOL_ONLY`, Admin là chủ), trong cùng transaction.

**Ngành**
- **BR-F14b-15:** Sinh viên chọn ngành từ danh sách của trường, không gõ tự do. Trường **chưa có ngành nào** thì chưa mở đăng ký: đuôi email của trường được xử lý như trường chưa hỗ trợ (BR-F14b-01), trang Admin hiện nhãn "Chưa có ngành, chưa mở đăng ký". Nếu vẫn mở thì sinh viên sẽ kẹt ở bước hoàn tất hồ sơ.
- **BR-F14b-16:** Admin xem ngành của từng trường kèm số sinh viên, và thêm ngành mới (2–80 ký tự). Trùng tên ngành đang mở của trường, không phân biệt hoa thường → 409 `MAJOR_EXISTS`. Ngành mới được gắn mọi môn hiện có của trường.
- **BR-F14b-17:** Đổi tên chỉ áp dụng cho **người chọn ngành từ sau đó**: danh sách hiện tên mới, sinh viên và bài đăng đang dùng ngành cũ giữ tên cũ. Hệ thống tạo ngành mới kèm các môn của ngành cũ, và ẩn ngành cũ khỏi danh sách chọn. Ngành chưa ai dùng thì sửa thẳng tên.
- **BR-F14b-18:** Xóa ngành theo cùng nguyên tắc: ngành đang có người dùng thì chỉ bị ẩn khỏi danh sách chọn, sinh viên cũ giữ nguyên; ngành chưa ai dùng thì xóa hẳn. Không xóa được ngành đang mở cuối cùng của trường → 409 `LAST_MAJOR`.
- **BR-F14b-19:** Sinh viên đang ở ngành đã ẩn sửa phần khác của hồ sơ thì ngành không đổi. Muốn đổi thì chọn một ngành đang mở, và không chọn lại được ngành đã ẩn.
- **BR-F14b-20:** Ngành đã ẩn và ngành mới là hai ngành riêng khi tìm kiếm và gợi ý đồng đội. Bộ lọc vẫn hiện ngành đã ẩn, kèm chữ "(cũ)", chừng nào còn người dùng.
- **BR-F14b-21:** Form đăng bài tìm nhóm học chỉ hiện và chỉ nhận ngành đang mở, không có ngoại lệ cho sinh viên đang ở ngành đã ẩn. Với người đó, ô ngành để trống để tự chọn. Bài đã đăng với ngành cũ thì giữ nguyên, sửa phần khác của bài không bắt đổi ngành.

## 5. Dữ liệu

| Bảng | Thay đổi |
|---|---|
| `signup_challenges` (mới) | `id`, `signup_token_hash`, `email`, `full_name`, `password_hash`, `student_id`, `code_hash`, `attempts`, `expires_at`, `sent_at` (mảng các lần gửi), `created_at`. Index `email`, `created_at`. Trường tính lại từ đuôi email lúc nhập mã |
| `majors` | Thêm `archived_at`: có giá trị nghĩa là ngành đã ẩn khỏi danh sách chọn |
| `school_verifications` | Giữ nguyên, được ghi lúc nhập đúng mã |
| `school_email_challenges` | Bỏ, vì không còn trang xác minh riêng |

Tài khoản tự đăng ký trước F14b bằng email ngoài trường vẫn đăng nhập được, nhưng không có cách xác minh trường. Đây chỉ là dữ liệu trên máy dev: chạy `npm run db:demo` để làm sạch.

## 6. Luồng chính

1. Khách mở `/register`, nhập họ tên, email trường, mật khẩu. Đuôi email khớp thì dưới ô email hiện "ĐH Công nghệ Thông tin (UIT)".
2. Bấm **Tạo tài khoản** → màn nhập mã: "Đã gửi mã tới 2\*\*\*@gm.uit.edu.vn", gửi lại, dùng email khác.
3. Nhập đúng mã → `/onboarding`: trường hiện sẵn, không sửa được; chọn ngành và môn → vào bảng tin.

**Luồng phụ:** trường chưa được hỗ trợ thì dưới ô email hiện lỗi kèm danh sách các trường đang hỗ trợ.

## 7. Tiêu chí nghiệm thu

- **AC-F14b-01:** *Given* `22520001@gm.uit.edu.vn` *When* gửi form và nhập đúng mã *Then* 201, có cookie phiên, trường là UIT, `schoolVerified = true`, FE vào `/onboarding`.
- **AC-F14b-02:** *When* đăng ký bằng `a@gmail.com`, hoặc `a@x.gm.uit.edu.vn` *Then* 400 `SCHOOL_EMAIL_REQUIRED`, không có mail nào được gửi.
- **AC-F14b-03:** *Given* đã gửi form nhưng chưa nhập mã *When* đăng nhập *Then* 401 như email không tồn tại.
- **AC-F14b-04:** *When* nhập sai mã 5 lần, hoặc quá 10 phút *Then* mã hết hiệu lực, không có tài khoản nào được tạo. Gửi lại trong 60 giây → 429.
- **AC-F14b-05:** *Given* A và B cùng gửi form với một email *When* A nhập mã của mình *Then* tài khoản mang mật khẩu của A. Dùng mã của B với `signupId` của A → 400.
- **AC-F14b-06:** *When* gửi `universityId` khác lúc đăng ký hoặc sửa hồ sơ *Then* trường không đổi.
- **AC-F14b-07:** *Given* Admin thêm trường mới với đuôi `sv.truongx.edu.vn` và đã thêm một ngành *Then* sinh viên có đuôi đó đăng ký được ngay và vào được cộng đồng chung của trường. Đuôi trùng → 409, đuôi công cộng → 400; người dùng thường gọi API → 403.
- **AC-F14b-08:** *Given* trường mới chưa có ngành *When* sinh viên trường đó đăng ký *Then* 400 `SCHOOL_EMAIL_REQUIRED`. Admin thêm ngành "Báo chí" *Then* đăng ký được và chọn được ngành đó.
- **AC-F14b-09:** *Given* tài khoản mẫu `demo@studyhub.vn` và Admin *Then* vẫn đăng nhập được bằng mật khẩu.
- **AC-F14b-10:** *Given* Admin bỏ đuôi của trường *Then* người đã có tài khoản vẫn đăng nhập được, người mới không đăng ký được.
- **AC-F14b-11:** *Given* An học "Hệ thống thông tin" *When* Admin đổi tên thành "Hệ thống thông tin quản lý" *Then* hồ sơ của An vẫn ghi tên cũ; Bình đăng ký sau đó chỉ thấy tên mới trong danh sách.
- **AC-F14b-12:** *When* xóa ngành đang có người học *Then* ngành không còn trong danh sách chọn, hồ sơ người đang học không đổi. Xóa ngành cuối cùng → 409. Thêm trùng tên → 409. Người dùng thường gọi API → 403.
- **AC-F14b-13:** *Given* An đang ở ngành đã ẩn *When* An sửa phần giới thiệu *Then* lưu được và ngành giữ nguyên. Người khác gửi thẳng mã ngành đã ẩn → 400.
- **AC-F14b-14:** *Given* An đang ở ngành đã ẩn *When* An mở form đăng bài tìm nhóm học *Then* ô ngành trống và danh sách không có ngành cũ. Gửi thẳng mã ngành cũ → 400.
- **AC-F14b-15:** *Given* ngành cũ còn người dùng *Then* bộ lọc tìm kiếm có ngành đó kèm chữ "(cũ)", lọc ra đúng người của ngành cũ; onboarding và form hồ sơ không hiện.
- **AC-F14b-16:** *When* đăng ký bằng `22520001@gm.uit.edu.vn` *Then* form không có ô MSSV, hồ sơ có MSSV `22520001`. Email đặt theo tên như `an.nguyen@…` *Then* MSSV để trống.

## 8. API

Chi tiết ở [`openapi.yaml`](../api/openapi.yaml):

| Method | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/auth/register` | **Đổi:** trả 202 `{ signupId, email (đã che), expiresAt, resendAt }`; bỏ `universityId` |
| POST | `/auth/register/resend` | `{ signupId }`, gửi mã mới |
| POST | `/auth/register/confirm` | `{ signupId, code }`, trả 201 `User` và cookie phiên |
| GET | `/universities` | Thêm `emailDomains` để FE nhận ra trường khi gõ email |
| POST | `/admin/universities` | `{ name, shortName, emailDomains }` |
| GET, POST | `/admin/universities/{id}/majors` | Danh sách ngành kèm số sinh viên; thêm ngành `{ name }` |
| PATCH, DELETE | `/admin/majors/{id}` | Đổi tên `{ name }` (BR-F14b-17); xóa hoặc ẩn (BR-F14b-18) |
| PUT | `/profiles/me/academic` | Bỏ `universityId`, còn `{ majorId, subjectIds }` |
| PATCH | `/profiles/me` | Bỏ `universityId`; `majorId` phải là ngành đang mở của trường mình |

## 9. Giao diện

- `/register`: bỏ ô chọn trường; nhãn ô email là "Email trường". Màn nhập mã dùng lại 6 ô OTP của trang quên mật khẩu.
- `/onboarding` và sửa hồ sơ: trường chỉ để xem; ô chọn ngành giữ như hiện tại.
- Admin "Trường & xác minh" đổi tên thành "Trường", có nút "Thêm trường" mở hộp thoại 3 ô. Thêm xong thì mở luôn danh sách ngành của trường đó. Mỗi trường có nút "Ngành" để thêm, đổi tên, xóa; hộp thoại đổi tên và xóa ghi rõ "N sinh viên hiện tại vẫn giữ ngành cũ".
- Mọi màn dùng được ở 360px, có trạng thái đang gửi và lỗi.

## 10. Kiểm thử và demo

- Test API và E2E đang đăng ký bằng `@example.com`: đổi sang `e2e-*@student.hcmute.edu.vn`, thêm bước nhập mã; `db:cleanup-e2e` lọc theo tiền tố `e2e-`. Không chạy các test này khi `BE/.env` trỏ tới SMTP thật.
- E2E kịch bản H (xác minh trường) đổi thành kịch bản đăng ký bằng email trường.
- `demo.md` kịch bản A: thêm bước lấy mã ở Mailpit, chuẩn bị thêm `docker compose up -d mailpit`. Kịch bản B, C, D dùng tài khoản mẫu, không đổi.

Test: `BE/src/test/api/signup.api.test.ts` (AC-F14b-01 → 05, 07, 08, 10, 16), `BE/src/test/student-id.test.ts` (16), `university.api.test.ts` (07, 11 → 15), `school-verification.api.test.ts` (06), `FE/src/pages/RegisterPage.test.tsx`, `OnboardingPage.test.tsx`, `AdminUniversitiesPage.test.tsx`, `recruitment.test.tsx` (14), e2e `scenario-h.spec.ts`.

## 11. Câu hỏi còn mở

Không có câu hỏi chặn.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 29/12/2026 | Tạo bản nháp: chỉ nhận email trường, Admin thêm trường và quản lý danh sách ngành | Trưởng nhóm |
| 29/12/2026 | Triển khai đủ BE, FE, test, E2E; `signup_challenges` không lưu `university_id`, dùng `sent_at` để đếm lần gửi | Trưởng nhóm |
| 29/12/2026 | Bỏ ô MSSV ở form đăng ký, lấy từ email trường (BR-F14b-22, AC-F14b-16) | Trưởng nhóm |
