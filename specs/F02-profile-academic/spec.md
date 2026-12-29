# F02 — Hồ sơ và dữ liệu học thuật

| | |
|---|---|
| **Trạng thái** | Đã triển khai (viết bù 22/12, mô tả đúng code hiện tại) |
| **Ưu tiên** | P1 (kịch bản A: B tìm thấy A nhờ kỹ năng React) |
| **Người viết** | Trưởng nhóm (viết bù) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Profile, dữ liệu học thuật (trường, ngành, môn) |
| **Phụ thuộc** | F01 (tài khoản). Được dùng bởi F03 (cộng đồng nội bộ trường), F05 (chọn môn), F06 (tìm người theo kỹ năng) |

## 1. Mục tiêu

Mỗi sinh viên có hồ sơ cho biết học trường nào, ngành gì, đang học môn nào và giỏi kỹ năng gì, để người khác tìm thấy và quyết định có rủ vào nhóm hay không. Trong kịch bản A, A thêm kỹ năng React và B tìm "React" ở tab Người thì ra A.

## 2. Phạm vi

**Trong phạm vi**
- Danh mục trường, ngành, môn (dữ liệu seed). Trường và ngành Admin sửa được ở trang quản trị ([F14b](../F14b-dang-ky-email-truong/spec.md)).
- Onboarding sau đăng ký: chọn ngành và các môn đang học; trường lấy theo email đã đăng ký.
- Xem hồ sơ của mình và của người khác; sửa hồ sơ của mình.
- Vòng "Độ hoàn thiện hồ sơ".
- Ảnh đại diện và ảnh bìa: tải lên (cắt ảnh ở trình duyệt), gỡ ảnh.
- Tab "Bài viết" trên hồ sơ, và tab "Đã lưu" (bài đã lưu của chính mình).

**Ngoài phạm vi**
- Mục "Dự án" trên hồ sơ: luôn trả danh sách rỗng.
- Thêm môn vào danh mục từ giao diện (trừ môn người dùng tạo khi đăng bài, BR-F05-11). Người dùng tự đổi trường.
- Ẩn hồ sơ, chặn người dùng, theo dõi người dùng.

## 3. User story

- **US-F02-01:** Là sinh viên mới, tôi muốn chọn ngành và môn đang học ngay sau khi đăng ký, để app gợi ý đúng cộng đồng và nhóm.
- **US-F02-02:** Là sinh viên, tôi muốn ghi kỹ năng kèm trình độ, sở thích và link GitHub, để người tìm teammate biết tôi làm được gì.
- **US-F02-03:** Là sinh viên, tôi muốn xem hồ sơ của người xin vào nhóm trước khi chấp nhận.

## 4. Luật nghiệp vụ

- **BR-F02-01:** Hồ sơ "hoàn tất" (`profileCompleted`) khi có cả trường và ngành. Chưa hoàn tất thì chỉ vào được `/onboarding` (BR-F01-07).
- **BR-F02-02:** Khi lưu thông tin học thuật ở onboarding:
  - Trường không đổi được, `universityId` nếu có gửi thì bị bỏ qua (BR-F14b-11).
  - Ngành phải đang mở và thuộc trường của mình (ngành đã ẩn mà mình đang học thì giữ được, BR-F14b-19), môn phải thuộc ngành đã chọn; sai thì 400 kèm lỗi ở đúng trường.
  - Chọn tối đa 12 môn; môn trùng được gộp lại.
  - Lưu lần sau thì danh sách môn mới thay hẳn danh sách cũ.
- **BR-F02-03:** Hồ sơ của người khác không có MSSV (trả `null`). Chỉ chính chủ và Admin thấy MSSV. Email không bao giờ có trong hồ sơ.
- **BR-F02-04:** Giới hạn khi sửa hồ sơ:
  - Kỹ năng: tối đa 20, mỗi kỹ năng có trình độ `BEGINNER` / `INTERMEDIATE` / `ADVANCED`.
  - Sở thích: tối đa 10.
  - Giới thiệu: tối đa 500 ký tự. Khóa: tối đa 10 ký tự (ví dụ `K21`).
  - Link GitHub, LinkedIn, Portfolio phải bắt đầu bằng `http://` hoặc `https://`.
- **BR-F02-05:** `PATCH /profiles/me` chỉ đổi những trường được gửi lên. Gửi `null` cho MSSV, khóa hoặc một link nghĩa là xóa giá trị đó.
- **BR-F02-06:** Lưu hồ sơ hay lưu thông tin học thuật xong thì chỉ mục tìm kiếm của người đó được cập nhật ngay (F06). Tìm theo kỹ năng và trình độ dựa vào dữ liệu này.
- **BR-F02-07:** Độ hoàn thiện hồ sơ do FE tính trên 6 mục: ngành, khóa, giới thiệu, kỹ năng, sở thích, có ít nhất một link.
- **BR-F02-08:** Khách chưa đăng nhập cũng xem được hồ sơ công khai; danh mục trường, ngành, môn không cần đăng nhập.
- **BR-F02-09:** Hồ sơ có tab **Giới thiệu | Bài viết**, hồ sơ của chính mình có thêm **Đã lưu** (chỉ chủ hồ sơ thấy). Tab "Bài viết" chỉ có bài người xem được xem (bài cộng đồng: chỉ thành viên, BR-F03-12). `/saved` chuyển sang `/profile/me?tab=saved`.
- **BR-F02-10:** Ảnh đại diện và ảnh bìa:
  - Chỉ chủ hồ sơ đổi hay gỡ được. Nhận JPEG, PNG, WebP, tối đa 5 MB; không nhận GIF (ảnh được cắt bằng canvas nên ảnh động thành ảnh tĩnh).
  - FE cắt ảnh trước khi gửi: avatar vuông 512×512, ảnh bìa 3:1 (1500×500), xuất WebP.
  - BE lưu ở `uploads/profile/`, phục vụ ở `/files/profile/...`, không tạo bản ghi `Upload`. Đổi ảnh mới hay gỡ ảnh thì file cũ bị xóa.
  - Gỡ ảnh thì quay về mặc định: chữ cái đầu tên, dải màu.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Trường | Có | Theo đuôi email lúc đăng ký | Chỉ để xem |
| Ngành | Có (để hoàn tất hồ sơ) | Thuộc trường, đang mở | |
| Môn đang học | Không | Tối đa 12, thuộc ngành | Chỉ sửa ở onboarding |
| Họ tên | Có | 2–50 ký tự | |
| MSSV | Không | ≤ 20 ký tự, chỉ chữ không dấu và số | Ẩn với người khác |
| Khóa | Không | ≤ 10 ký tự | |
| Giới thiệu | Không | ≤ 500 ký tự | |
| Kỹ năng | Không | ≤ 20, mỗi cái có trình độ | |
| Sở thích | Không | ≤ 10 | |
| GitHub / LinkedIn / Portfolio | Không | URL http(s) | |
| Ảnh đại diện `avatarUrl` / ảnh bìa `coverUrl` | Không | JPEG, PNG, WebP ≤ 5 MB | Chỉ đặt qua `PUT /profiles/me/avatar\|cover` |

## 6. Luồng chính

1. Đăng ký xong (F01), FE mở `/onboarding`. Trường hiện sẵn, người dùng chọn ngành (danh sách của trường đó), rồi các môn (lọc theo ngành).
2. Bấm **Hoàn tất**: FE gọi `PUT /profiles/me/academic`, BE đánh dấu hồ sơ hoàn tất, FE vào bảng tin.
3. Ở `/profile/me`, bấm **Chỉnh sửa hồ sơ** để mở `/profile/edit`. Sửa xong thì lưu; còn thay đổi chưa lưu thì thanh dưới trang nhắc.
4. Người khác xem hồ sơ ở `/users/:userId`, mở từ tên tác giả, thành viên hay kết quả tìm kiếm.

## 7. Tiêu chí nghiệm thu

- **AC-F02-01:** *Given* chọn trường và ngành *When* xin danh sách môn *Then* chỉ nhận môn của ngành đó. Ngành thuộc trường khác thì nhận danh sách rỗng; thiếu ngành thì 400.
- **AC-F02-02:** *Given* người dùng mới *When* lưu onboarding hợp lệ *Then* `profileCompleted = true` và đọc lại đúng các môn đã chọn.
- **AC-F02-03:** *Given* ngành không thuộc trường, hoặc môn không thuộc ngành, hoặc hơn 12 môn *When* lưu *Then* nhận 400 với lỗi ở `majorId` / `subjectIds`.
- **AC-F02-04:** *Given* chưa đăng nhập *When* đọc hoặc lưu thông tin học thuật *Then* nhận 401.
- **AC-F02-05:** *Given* người B xem hồ sơ của A *When* `GET /profiles/:userId` *Then* `studentId` là `null` và không có email. A xem hồ sơ của chính mình thì thấy MSSV.
- **AC-F02-06:** *Given* link không bắt đầu bằng http(s), hoặc 21 kỹ năng *When* lưu hồ sơ *Then* nhận 400 với lỗi ở đúng trường.
- **AC-F02-07:** *Given* A thêm kỹ năng React *When* B tìm "React" ở tab Người *Then* thấy A, kèm kỹ năng React (kịch bản A, kiểm bằng E2E).
- **AC-F02-08:** *Given* A tải ảnh đại diện PNG *When* B xem hồ sơ A *Then* thấy `avatarUrl` mới và tải được ảnh. A đổi ảnh khác thì file ảnh cũ bị xóa; gỡ ảnh thì `avatarUrl = null`.
- **AC-F02-09:** *Given* ảnh GIF, PDF, đuôi file không khớp loại, hoặc trên 5 MB *When* tải lên *Then* nhận 400 và hồ sơ không đổi. Chưa đăng nhập thì 401.
- **AC-F02-10:** *Given* A đổi ảnh đại diện *Then* avatar trên header đổi ngay, không cần tải lại trang (kịch bản F).
- **AC-F02-11:** *Given* B xem hồ sơ A *Then* không có tab "Đã lưu" và không có nút đổi ảnh. A mở `/saved` thì vào tab "Đã lưu" trong hồ sơ.
- **AC-F02-12:** *Given* người dùng thường (kể cả xem chính mình) *When* `GET /users/:id` *Then* nhận 403, không lộ email hay MSSV. Chưa đăng nhập thì 401. Admin nhận 200 kèm email (trang quản trị).

## 8. API

Endpoint của trường, ngành, môn và thông tin học thuật đã có trong [`specs/api/openapi.yaml`](../api/openapi.yaml) (tag `F02`). Nhóm hồ sơ thì chưa có (xem Q-F02-04).

| Method | Path | Mục đích |
|---|---|---|
| GET | `/universities` | Danh mục trường |
| GET | `/majors?universityId=` | Ngành, lọc theo trường |
| GET | `/subjects?universityId=&majorId=` | Môn của một ngành |
| GET | `/profiles/me/academic` | Trường, ngành, môn đang học của tôi |
| PUT | `/profiles/me/academic` | Lưu onboarding |
| GET | `/profiles/me` | Hồ sơ của tôi |
| PATCH | `/profiles/me` | Sửa hồ sơ của tôi (chỉ trường được gửi) |
| GET | `/profiles/:userId` | Hồ sơ người khác (không cần đăng nhập) |
| PUT | `/profiles/me/avatar` · `/profiles/me/cover` | Đặt ảnh đại diện / ảnh bìa (multipart, trường `file`), trả hồ sơ |
| DELETE | `/profiles/me/avatar` · `/profiles/me/cover` | Gỡ ảnh, trả hồ sơ |

## 9. Giao diện

- **`/onboarding`:** trường chỉ để xem, rồi tới ô chọn ngành và danh sách môn. Đổi ngành thì xóa môn đã chọn.
- **`/profile/me` và `/users/:userId`:** phần đầu trang (ảnh bìa 3:1, ảnh đại diện, tên, trường, ngành, khóa), bên dưới là các tab (BR-F02-09). Tab Giới thiệu gồm Kỹ năng, Sở thích, Liên kết và Dự án; mục nào trống thì hiện câu gợi ý. Trong lúc tải hiện khung xương (skeleton).
  - Hồ sơ của mình: nút máy ảnh ở góc avatar và nút "Đổi ảnh bìa" (luôn hiện, không chỉ khi rê chuột). Chưa có ảnh thì bấm là mở chọn ảnh; có ảnh rồi thì menu "Tải ảnh mới lên" / "Gỡ ảnh" (có xác nhận).
  - Hộp thoại cắt ảnh: kéo hoặc phím mũi tên để chọn vùng, thanh trượt hoặc phím +/− để phóng to.
- **Menu avatar trên header:** "Hồ sơ của tôi", "Bài đã lưu".
- **`/profile/edit`:** form có ô nhập kỹ năng kèm trình độ, ô sở thích dạng chip, vòng độ hoàn thiện và thanh nhắc lưu thay đổi.

## 10. Câu hỏi còn mở

- ~~**Q-F02-01 (bảo mật):**~~ Đã sửa 24/12: `GET /users/:id` thêm `authorize(ADMIN)`, test AC-F02-12.
- ~~**Q-F02-02:** Không đặt được ảnh đại diện.~~ — *Đã xử lý 24/12:* BR-F02-10.
- ~~**Q-F02-03:** `PATCH /profiles/me` không kiểm tra trường và ngành.~~ — *Đã xử lý 29/12:* không nhận `universityId` nữa, ngành dùng chung phần kiểm tra với onboarding (F14b).
- **Q-F02-04:** Nhóm `/profiles/*` (trừ `/profiles/me/academic`) chưa có trong `openapi.yaml`. — *Chặn:* không.
- **Q-F02-05:** Hồ sơ của tài khoản `BANNED` vẫn xem được. — *Đề xuất:* trả 404, giống cách F06 đã ẩn người bị khóa khỏi kết quả tìm kiếm. — *Chặn:* không.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
| 24/12 | Đóng Q-F02-01: `GET /users/:id` chỉ Admin (AC-F02-12) | Trưởng nhóm |
| 24/12 | Ảnh đại diện, ảnh bìa (BR-F02-10); tab Bài viết / Đã lưu trên hồ sơ (BR-F02-09); AC-F02-08 → 11 | Trưởng nhóm |
| 29/12 | Trường lấy theo email đăng ký, không tự đổi được; Admin quản lý trường và ngành (F14b); đóng Q-F02-03 | Trưởng nhóm |
