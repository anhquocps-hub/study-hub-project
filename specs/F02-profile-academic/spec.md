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
- Danh mục trường, ngành, môn (dữ liệu seed).
- Onboarding sau đăng ký: chọn trường, ngành và các môn đang học.
- Xem hồ sơ của mình và của người khác; sửa hồ sơ của mình.
- Vòng "Độ hoàn thiện hồ sơ".

**Ngoài phạm vi**
- Tải ảnh đại diện lên: hiện chỉ đọc `avatarUrl`, chưa có cách đặt (xem Q-F02-02).
- Mục "Dự án" trên hồ sơ: luôn trả danh sách rỗng.
- Thêm trường, ngành, môn từ giao diện: danh mục chỉ đổi qua seed.
- Ẩn hồ sơ, chặn người dùng, theo dõi người dùng.

## 3. User story

- **US-F02-01:** Là sinh viên mới, tôi muốn chọn trường, ngành và môn đang học ngay sau khi đăng ký, để app gợi ý đúng cộng đồng và nhóm.
- **US-F02-02:** Là sinh viên, tôi muốn ghi kỹ năng kèm trình độ, sở thích và link GitHub, để người tìm teammate biết tôi làm được gì.
- **US-F02-03:** Là sinh viên, tôi muốn xem hồ sơ của người xin vào nhóm trước khi chấp nhận.

## 4. Luật nghiệp vụ

- **BR-F02-01:** Hồ sơ "hoàn tất" (`profileCompleted`) khi có cả trường và ngành. Chưa hoàn tất thì chỉ vào được `/onboarding` (BR-F01-07).
- **BR-F02-02:** Khi lưu thông tin học thuật ở onboarding:
  - Ngành phải thuộc trường đã chọn, môn phải thuộc ngành đã chọn; sai thì 400 kèm lỗi ở đúng trường.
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
- **BR-F02-07:** Độ hoàn thiện hồ sơ do FE tính trên 6 mục: trường và ngành, khóa, giới thiệu, kỹ năng, sở thích, có ít nhất một link.
- **BR-F02-08:** Khách chưa đăng nhập cũng xem được hồ sơ công khai; danh mục trường, ngành, môn không cần đăng nhập.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Trường, ngành | Có (để hoàn tất hồ sơ) | Ngành thuộc trường | |
| Môn đang học | Không | Tối đa 12, thuộc ngành | Chỉ sửa ở onboarding |
| Họ tên | Có | 2–50 ký tự | |
| MSSV | Không | ≤ 20 ký tự, chỉ chữ không dấu và số | Ẩn với người khác |
| Khóa | Không | ≤ 10 ký tự | |
| Giới thiệu | Không | ≤ 500 ký tự | |
| Kỹ năng | Không | ≤ 20, mỗi cái có trình độ | |
| Sở thích | Không | ≤ 10 | |
| GitHub / LinkedIn / Portfolio | Không | URL http(s) | |

## 6. Luồng chính

1. Đăng ký xong (F01), FE mở `/onboarding`. Người dùng chọn trường, sau đó chọn ngành (danh sách lọc theo trường), rồi các môn (lọc theo ngành).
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

## 9. Giao diện

- **`/onboarding`:** ba ô chọn nối nhau. Đổi trường thì xóa ngành và môn đã chọn.
- **`/profile/me` và `/users/:userId`:** phần đầu trang (tên, trường, ngành, khóa) cùng các mục Kỹ năng, Sở thích, Liên kết và Dự án. Mục nào trống thì hiện câu gợi ý. Trong lúc tải hiện khung xương (skeleton).
- **`/profile/edit`:** form có ô nhập kỹ năng kèm trình độ, ô sở thích dạng chip, vòng độ hoàn thiện và thanh nhắc lưu thay đổi.

## 10. Câu hỏi còn mở

- **Q-F02-01 (bảo mật):** `GET /users/:id` chỉ cần đăng nhập mà không cần quyền Admin. Endpoint trả email, MSSV và toàn bộ hồ sơ của bất kỳ ai, trái BR-F02-03. Chỉ trang quản trị dùng endpoint này. — *Đề xuất:* thêm `authorize(ADMIN)` vào route và viết test 403 cho người dùng thường. — *Chặn:* có, nên sửa trước khi demo hay triển khai thật.
- **Q-F02-02:** Không đặt được ảnh đại diện. `avatarUrl` không có trong `PATCH /profiles/me`, mọi người đều hiện chữ cái đầu. — *Đề xuất:* nhận `avatarUrl` từ `/uploads` (đã có ở F04). — *Chặn:* không.
- **Q-F02-03:** `PATCH /profiles/me` nhận `universityId` / `majorId` nhưng không kiểm tra chúng có tồn tại và ngành có thuộc trường không. Onboarding (`PUT /profiles/me/academic`) thì có kiểm. — *Đề xuất:* dùng chung phần kiểm tra của `AcademicService`. — *Chặn:* không.
- **Q-F02-04:** Nhóm `/profiles/*` và `/universities`, `/majors` chưa có trong `openapi.yaml`. — *Chặn:* không.
- **Q-F02-05:** Hồ sơ của tài khoản `BANNED` vẫn xem được. — *Đề xuất:* trả 404, giống cách F06 đã ẩn người bị khóa khỏi kết quả tìm kiếm. — *Chặn:* không.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
