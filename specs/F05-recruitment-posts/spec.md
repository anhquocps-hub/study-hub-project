# F05 — Bài tìm người: Find Teammate, Find Study Group, Find Project

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 3) |
| **Ưu tiên** | P0 (không được cắt) |
| **Người viết** | Trưởng nhóm (bản nháp đầu từ PRD) |
| **Phụ trách** | BE: BE2 · FE: FE2 · Test: Tester |
| **Nguồn PRD** | Mục 13, 15, 16, 17, 18, 33, 34, 35, 43 |
| **Phụ thuộc** | [F04](../F04-post-feed-comment/spec.md) (model Post, feed). F02 (danh sách môn học, bắt buộc theo BR-F05-11). Model `Recruitment`, `ProjectRequirement`, `StudyGroupDetail` và `recruitment.policy.ts` trong PR #16 |

## 1. Mục tiêu

Cho sinh viên đăng bài tìm người **có cấu trúc**, thay cho bài viết tự do dễ trôi và khó tìm. Đây là bước "đăng Find Teammate" trong kịch bản A và "đăng Find Study Group" trong kịch bản B. Dữ liệu có cấu trúc ở đây là đầu vào cho Search (F06) và Join Request (F07).

## 2. Phạm vi

**Trong phạm vi**
- Tạo bài ba loại: `FIND_TEAMMATE`, `FIND_STUDY_GROUP`, `FIND_PROJECT`, kèm thông tin có cấu trúc.
- Xem chi tiết bài và thông tin tuyển.
- Trạng thái tuyển `RECRUITING` / `FULL` / `CLOSED`: owner đóng và mở lại bài.
- Sửa thông tin tuyển khi bài còn tuyển.
- Thẻ bài tuyển hiển thị trên feed và trang chi tiết.

**Ngoài phạm vi**
- Gửi và duyệt yêu cầu tham gia, lời mời, tạo Space: xem F07.
- Tìm kiếm và lọc bài: xem F06.
- Bài `GENERAL`, `QUESTION`, comment, like, ảnh đính kèm, xóa bài: xem F04.
- Gợi ý người phù hợp bằng AI (ngoài MVP).

## 3. User story

- **US-F05-01:** Là sinh viên có ý tưởng project, tôi muốn đăng bài nêu rõ tech stack, vai trò cần tuyển, trình độ và thời lượng, để đúng người tìm thấy và xin vào.
- **US-F05-02:** Là sinh viên đang học một môn, tôi muốn đăng bài tìm nhóm học ghi rõ trường, môn, năm học, học kỳ, giảng viên, lớp, để bạn cùng lớp tìm ra.
- **US-F05-03:** Là sinh viên chưa có project, tôi muốn đăng bài giới thiệu kỹ năng và vai trò mong muốn, để chủ project chủ động liên hệ hoặc mời.
- **US-F05-04:** Là chủ bài tuyển, tôi muốn đóng bài khi không tuyển nữa và mở lại khi cần, để không nhận thêm yêu cầu ngoài ý muốn.

## 4. Luật nghiệp vụ

- **BR-F05-01:** `FIND_TEAMMATE` và `FIND_STUDY_GROUP` là **bài tuyển**: mỗi bài có đúng một bản ghi tuyển (`Recruitment`) với `kind` lần lượt là `PROJECT` và `STUDY_GROUP`. `FIND_PROJECT` **không phải bài tuyển**: không có trạng thái, không có nút xin vào.
- **BR-F05-02:** `maxMembers` là số chỗ cần tuyển, **không tính owner**.
  - Với `FIND_TEAMMATE`: `maxMembers` = tổng `count` của các vai trò cần tuyển, hệ thống tự tính, người dùng không nhập riêng.
  - Với `FIND_STUDY_GROUP`: người dùng nhập.
  - Giới hạn: từ 1 đến 20.
- **BR-F05-03:** Bài tuyển mới luôn ở trạng thái `RECRUITING`.
- **BR-F05-04:** `acceptedCount` là số thành viên đang ở trong nhóm, không tính owner. Khi `acceptedCount` đạt `maxMembers`, trạng thái tự chuyển `FULL`. Khi giảm xuống dưới `maxMembers` (có người rời, bị kick) và bài chưa `CLOSED`, trạng thái tự về `RECRUITING`. (Hành động làm thay đổi `acceptedCount` thuộc F07 và F08.)
- **BR-F05-05:** Không ai đặt `FULL` bằng tay. Owner chỉ được:
  - **Đóng:** từ `RECRUITING` hoặc `FULL` sang `CLOSED`.
  - **Mở lại:** từ `CLOSED` sang `RECRUITING`, chỉ khi `acceptedCount < maxMembers`.
  - Khớp với `canOwnerSetStatus` trong PR #16.
- **BR-F05-06:** Chỉ owner sửa được thông tin tuyển. Không được giảm `maxMembers` xuống dưới `acceptedCount`. Không được đổi loại bài sau khi tạo.
- **BR-F05-07:** Study Group mặc định lấy trường và ngành từ profile của người đăng; người đăng được đổi sang trường hoặc ngành khác (nhóm học liên trường).
- **BR-F05-08:** Năm học có dạng `YYYY-YYYY`, năm sau lớn hơn năm trước đúng 1 (ví dụ `2026-2027`). Học kỳ là một trong `HK1`, `HK2`, `HE`.
- **BR-F05-09:** Tech stack và kỹ năng được chuẩn hóa khi lưu: bỏ khoảng trắng thừa, không trùng lặp (so sánh không phân biệt hoa thường), giữ cách viết của lần nhập đầu tiên.
- **BR-F05-10:** Nhóm học mặc định **theo lớp** (`classBased = true`): bắt buộc giảng viên và mã lớp. Người đăng có thể chọn "Không theo lớp cụ thể" (`classBased = false`), khi đó giảng viên và mã lớp bỏ trống. (Chốt Q-F05-01.)
- **BR-F05-11:** Môn học của nhóm học được **chọn từ danh sách môn** của ngành đã chọn (F02). Nếu môn chưa có trong danh sách, người đăng nhập tên môn mới; hệ thống tạo môn đó và gắn vào ngành, trừ khi đã có môn trùng tên (so sánh không dấu, không phân biệt hoa thường), khi đó dùng môn sẵn có. (Chốt Q-F05-02.)
- **BR-F05-12:** Thẻ bài hiện số thành viên **có cộng owner**: "X/Y thành viên", với X = `acceptedCount + 1`, Y = `maxMembers + 1`. Form vẫn hỏi "Cần thêm bao nhiêu bạn?". (Chốt Q-F05-03.)

## 5. Dữ liệu

Phần chung mọi bài do [F04](../F04-post-feed-comment/spec.md) định nghĩa: nội dung mô tả `content` (bắt buộc, 10–5000 ký tự), tag, đính kèm, community đăng vào `communityId` (tùy chọn).

### 5.1. Find Teammate (`FIND_TEAMMATE`)

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Tên project `projectName` | Có | 3–100 ký tự | Cũng là tên Space khi tạo (F07) |
| Mô tả | Có | dùng `content` của bài | |
| Tech stack `techStack` | Có | 1–10 mục, mỗi mục 1–30 ký tự | Ví dụ: React, .NET, PostgreSQL |
| Vai trò cần tuyển `roles` | Có | 1–5 dòng, mỗi dòng `{ role: 1–30 ký tự, count: 1–10 }` | Ví dụ: Frontend × 1, Backend × 1 |
| Trình độ `levels` | Không | tập con của `BEGINNER`, `INTERMEDIATE`, `ADVANCED` | Chọn nhiều, ví dụ Beginner / Intermediate |
| Thời lượng `duration` | Không | tối đa 50 ký tự | Ví dụ: "2 tháng" |

### 5.2. Find Study Group (`FIND_STUDY_GROUP`)

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Trường `universityId` | Có | phải tồn tại | Mặc định từ profile |
| Ngành `majorId` | Không | phải thuộc trường đã chọn | Mặc định từ profile |
| Môn học `subjectId` hoặc `newSubjectName` | Có, đúng một trong hai | `subjectId` thuộc ngành đã chọn; `newSubjectName` 2–100 ký tự | BR-F05-11 |
| Năm học `academicYear` | Có | BR-F05-08 | |
| Học kỳ `semester` | Có | `HK1`, `HK2`, `HE` | |
| Theo lớp cụ thể `classBased` | Có | true / false, mặc định true | BR-F05-10 |
| Giảng viên `teacher` | Có khi `classBased = true` | 2–100 ký tự | Phải bỏ trống khi `classBased = false` |
| Lớp `classCode` | Có khi `classBased = true` | 2–20 ký tự | Ví dụ: DB01. Phải bỏ trống khi `classBased = false` |
| Mục tiêu `goal` | Không | tối đa 200 ký tự | Ví dụ: Ôn giữa kỳ |
| Lịch học `schedule` | Không | tối đa 200 ký tự | Ví dụ: T3 / T5 — 20:00 |
| Hình thức `learningMode` | Có | `ONLINE`, `OFFLINE`, `HYBRID` | Mặc định `ONLINE` |
| Số thành viên cần tuyển `maxMembers` | Có | 1–20, không tính owner | BR-F05-12 |
| Mô tả | Có | dùng `content` của bài | |

### 5.3. Find Project (`FIND_PROJECT`)

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Kỹ năng `skills` | Có | 1–10 dòng `{ name: 1–30 ký tự, level?: BEGINNER / INTERMEDIATE / ADVANCED }` | Ví dụ: React — Intermediate |
| Vai trò mong muốn `desiredRole` | Có | 1–30 ký tự | Ví dụ: Frontend |
| Thời gian có thể tham gia `availableTime` | Không | tối đa 100 ký tự | Ví dụ: "10 giờ/tuần" |
| Mô tả | Có | dùng `content` của bài | |

## 6. Luồng chính

**Đăng Find Teammate (kịch bản A)**
1. User bấm "Tạo bài viết", chọn loại "Tìm đồng đội / Project".
2. Form hiện các trường ở mục 5.1. Thêm và xóa dòng vai trò; tổng số chỗ hiện ngay bên dưới.
3. User bấm "Đăng". BE kiểm tra dữ liệu, tạo bài và bản ghi tuyển trong cùng một transaction.
4. Bài xuất hiện đầu feed của người đăng với thẻ bài tuyển, trạng thái "Đang tuyển".

**Đăng Find Study Group (kịch bản B)**
1. User chọn loại "Tìm nhóm học". Trường và ngành điền sẵn từ profile.
2. User chọn môn, năm học, học kỳ, nhập giảng viên, lớp, mục tiêu, lịch, hình thức, số người.
3. Đăng như trên.

**Đóng và mở lại bài**
1. Owner mở menu trên bài, chọn "Ngừng tuyển". Hộp xác nhận hiện ra, owner xác nhận.
2. Trạng thái thành "Đã đóng". Nút xin vào biến mất với người khác.
3. Owner chọn "Mở lại tuyển": thành công nếu còn chỗ, nếu không thì báo "Nhóm đã đủ người".

## 7. Tiêu chí nghiệm thu

**Tạo bài**
- **AC-F05-01:** *Given* user đã đăng nhập *When* gửi bài `FIND_TEAMMATE` hợp lệ với vai trò Frontend × 1 và Backend × 1 *Then* nhận 201, bài có `recruitment.status = RECRUITING`, `recruitment.maxMembers = 2`, `recruitment.acceptedCount = 0`.
- **AC-F05-02:** *Given* bài `FIND_TEAMMATE` thiếu `projectName`, hoặc `techStack` rỗng, hoặc `roles` rỗng *When* gửi *Then* nhận 400, `fieldErrors` chỉ đúng các trường lỗi, không tạo bài nào.
- **AC-F05-03:** *Given* một dòng vai trò có `count = 0` hoặc tổng `count` vượt 20 *When* gửi *Then* nhận 400 với lỗi ở `roles`.
- **AC-F05-04:** *Given* user có profile ở HCMUTE, ngành CNTT *When* gửi bài `FIND_STUDY_GROUP` hợp lệ (CSDL, `2026-2027`, `HK1`, giảng viên Nguyễn Văn A, lớp DB01, online, 4 người) *Then* nhận 201 và đọc lại bài thấy đủ các trường đúng như đã gửi.
- **AC-F05-05:** *Given* bài `FIND_STUDY_GROUP` có `academicYear = "2026-2028"` hoặc `semester = "HK3"` *When* gửi *Then* nhận 400 với lỗi ở đúng trường đó.
- **AC-F05-06:** *Given* `majorId` không thuộc `universityId` đã chọn *When* gửi *Then* nhận 400 với lỗi ở `majorId`.
- **AC-F05-06a:** *Given* `classBased = true` và thiếu `teacher` hoặc `classCode` *When* gửi *Then* nhận 400 với lỗi ở trường thiếu. *Given* `classBased = false` và có `classCode` *When* gửi *Then* nhận 400 với lỗi ở `classCode`.
- **AC-F05-06b:** *Given* ngành CNTT đã có môn "Cơ sở dữ liệu" *When* đăng nhóm học với `newSubjectName = "co so du lieu"` *Then* bài dùng môn "Cơ sở dữ liệu" sẵn có, không tạo môn mới. *Given* môn "Kiểm thử phần mềm" chưa có *When* đăng với `newSubjectName` đó *Then* môn mới được tạo, gắn vào ngành CNTT, và xuất hiện trong danh sách môn của ngành.
- **AC-F05-06c:** *Given* gửi cả `subjectId` và `newSubjectName`, hoặc không gửi cái nào *When* đăng *Then* nhận 400 với lỗi ở `subjectId`.
- **AC-F05-07:** *Given* bài `FIND_PROJECT` hợp lệ *When* gửi *Then* nhận 201, bài có `seeking` đầy đủ và `recruitment = null`.
- **AC-F05-08:** *Given* `techStack = ["React", " react ", "Node"]` *When* tạo bài *Then* lưu thành `["React", "Node"]`.
- **AC-F05-09:** *Given* chưa đăng nhập *When* gửi tạo bài *Then* nhận 401.

**Trạng thái tuyển**
- **AC-F05-10:** *Given* bài tuyển đang `RECRUITING` *When* owner đóng *Then* trạng thái là `CLOSED`.
- **AC-F05-11:** *Given* bài `CLOSED` và `acceptedCount < maxMembers` *When* owner mở lại *Then* trạng thái là `RECRUITING`.
- **AC-F05-12:** *Given* bài `CLOSED` và `acceptedCount = maxMembers` *When* owner mở lại *Then* nhận 409 với thông báo nhóm đã đủ người, trạng thái giữ `CLOSED`.
- **AC-F05-13:** *Given* user không phải owner *When* đóng, mở lại hoặc sửa bài tuyển *Then* nhận 403, dữ liệu không đổi.
- **AC-F05-14:** *Given* bài `FIND_PROJECT` *When* gọi đóng hoặc mở lại *Then* nhận 404 (bài này không có thông tin tuyển).

**Sửa**
- **AC-F05-15:** *Given* bài có `acceptedCount = 2` *When* owner sửa để `maxMembers` thành 1 *Then* nhận 409, dữ liệu không đổi.
- **AC-F05-16:** *Given* bài `FULL` với `maxMembers = 2` *When* owner tăng lên 3 *Then* lưu thành công và trạng thái tự về `RECRUITING`.

**Hiển thị**
- **AC-F05-17:** *Given* bài `FIND_TEAMMATE` trên feed *Then* thẻ bài hiện theo thứ tự ở design.md mục 8.3: tác giả, trường, thời gian → tên project → mô tả → tech stack, vai trò × số lượng, trình độ, thời lượng → tiến độ "đã có X/Y" → hành động.
- **AC-F05-18:** *Given* bài `FIND_STUDY_GROUP` *Then* thẻ bài hiện trường, môn, năm học, học kỳ, giảng viên và lớp (hoặc "Không theo lớp"), lịch, hình thức và tiến độ.
- **AC-F05-18a:** *Given* bài có `maxMembers = 4`, `acceptedCount = 1` *Then* thẻ bài hiện "2/5 thành viên".
- **AC-F05-19:** *Given* bài `CLOSED` hoặc `FULL` *Then* thẻ bài hiện nhãn trạng thái tương ứng ("Đã đóng" / "Đã đủ người") và người khác không thấy nút xin vào.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F05`:

| Method | Path | Mục đích |
|---|---|---|
| POST | `/posts` | Tạo bài (phần bài tuyển và Find Project do F05 định nghĩa) |
| GET | `/posts/{postId}` | Xem chi tiết bài kèm thông tin tuyển |
| PATCH | `/posts/{postId}/recruitment` | Owner sửa thông tin tuyển |
| POST | `/posts/{postId}/recruitment/close` | Owner đóng bài tuyển |
| POST | `/posts/{postId}/recruitment/reopen` | Owner mở lại bài tuyển |

## 9. Giao diện

- **Form tạo bài:** dùng lại `PostFormModal` hiện có, thêm phần trường riêng theo loại bài.
  - Vai trò là danh sách dòng có thêm/xóa.
  - Tech stack và kỹ năng nhập dạng chip (dùng lại `ChipEditor` của profile).
  - Lỗi hiện dưới từng ô từ `fieldErrors`.
- **Thẻ bài tuyển (`RecruitmentCard`):** nhúng trong `PostCard`, theo design.md mục 8.3. Tiến độ "đã có X/Y" dạng thanh.
- **Menu owner:** "Sửa thông tin tuyển", "Ngừng tuyển" / "Mở lại tuyển", có hộp xác nhận (`ConfirmDialog`).
- **Trạng thái:** đang tải (skeleton thẻ), lỗi đăng bài (giữ nguyên dữ liệu đã nhập trong form).

## 10. Câu hỏi còn mở

Không còn câu hỏi mở. Các quyết định đã chốt:

| Mã | Câu hỏi | Quyết định |
|---|---|---|
| Q-F05-01 | Giảng viên và lớp có bắt buộc không? | Bắt buộc khi nhóm theo lớp; có lựa chọn "Không theo lớp cụ thể" (BR-F05-10). Mục tiêu và lịch tùy chọn |
| Q-F05-02 | Môn học là chữ tự do hay chọn từ danh sách? | Chọn từ danh sách môn của ngành, cho phép tạo môn mới có chống trùng (BR-F05-11). **F02 phải có Subject trước Sprint 2.** Model `StudyGroupDetail.subject` (chữ) trong PR #16 cần đổi sang `subjectId` |
| Q-F05-03 | `maxMembers` có tính owner không? | Không tính; thẻ bài hiện tổng có cộng owner (BR-F05-12) |
| Q-F05-04 | Lưu thông tin Find Project ở đâu? | Bảng `ProjectSeeking` gắn 1-1 với Post, BE chi tiết trong `plan.md` |
| Q-F05-05 | Sửa bài tuyển khi đã có thành viên? | Được, trừ giảm số chỗ dưới số người đã nhận (BR-F05-06) |

**Ảnh hưởng tới code FE hiện có:** schema bài viết trong `FE/src/features/posts/model/post-schemas.ts` đang lưu thông tin tuyển dạng chữ (`techStack: string`, `roles: string`, `slotsFilled`…) và nhóm học dưới `course`. Khi nối API thật, FE đổi sang cấu trúc trong `openapi.yaml` (`recruitment.project`, `recruitment.studyGroup`, `seeking`).

## 11. Trạng thái triển khai (tuần 3)

Đã làm:
- **BE:** tạo bài 5 loại, `PATCH /posts/{postId}/recruitment`, đóng / mở lại, bộ lọc `subjectId` trên feed, BR-F04-09 điều kiện 3 dùng môn đang học thật.
  - Đổi model của PR #16: `StudyGroupDetail.subjectId` (thay chữ), `semester` dạng enum, `classBased`, `ProjectRequirement.levels`, thêm bảng `project_seekings`.
  - Test API `BE/src/test/api/recruitment.api.test.ts` phủ AC-F05-01 → 08, 10 → 16.
- **FE:** form theo loại bài (`RecruitmentFields.tsx`), thẻ bài PROJECT / STUDY_GROUP / Find Project, nhãn trạng thái, nút "Ngừng tuyển" (có xác nhận) và "Mở lại tuyển" cho chủ bài.
  - Mock API giữ cùng cấu trúc với BE.
  - Test `FE/src/features/posts/__tests__/recruitment.test.tsx`.

Còn lại, có chủ đích:

| Mục | Lý do / khi nào làm |
|---|---|
| Sửa phần Find Project (`seeking`) sau khi đăng | openapi chưa có endpoint; form khóa phần này khi sửa |
| Đổi loại bài khi sửa | Không cho phép (BR-F04-07); form hiện loại bài dạng chữ |
| Nút xin vào và ẩn nút khi `CLOSED` / `FULL` (AC-F05-19 vế sau) | Thuộc F07 (tuần 4). `acceptedCount` hiện chỉ tăng khi có thành viên Space |
| Tech stack dùng `ChipEditor` của profile | Dùng ô chip riêng gọn hơn trong form; hành vi tương tự |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Tạo bản nháp từ PRD v1.0 và model của PR #16 | Trưởng nhóm |
| 21/12/2026 | Chốt Q-F05-01…05 theo đề xuất: thêm BR-F05-10…12, AC-F05-06a…c, AC-F05-18a; nội dung bài tối thiểu 10 ký tự theo F04 | Trưởng nhóm |
| 21/12/2026 | Thêm mục 11 trạng thái triển khai | Trưởng nhóm |
