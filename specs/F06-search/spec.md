# F06 — Tìm kiếm

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 6) |
| **Ưu tiên** | P0 (kịch bản demo A và B, PRD mục 43) |
| **Người viết** | Trưởng nhóm (bản ngắn theo `lotrinh.md`) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục 27 (Search), 43 (MVP Success Criteria), 44 (Search phải phân trang) |
| **Phụ thuộc** | F04 (bài viết, quyền xem bài), F05 (bài tuyển), F07 (Space, thành viên), F02 (hồ sơ, môn học) |

## 1. Mục tiêu

Sinh viên tìm được bài tuyển, bạn học, cộng đồng và nhóm theo từ khóa, trường, môn, lớp, giảng viên, học kỳ hoặc kỹ năng. Đây là bước "User B search React → thấy project" và "search đúng môn / lớp → thấy group" trong hai kịch bản demo.

## 2. Phạm vi

**Trong phạm vi:** một trang `/search` với 4 tab (Bài viết, Người, Cộng đồng, Nhóm), số kết quả trên từng tab, bộ lọc nâng cao theo PRD mục 27, phân trang, tìm không dấu.

**Ngoài phạm vi:** xếp theo độ liên quan (hiện mới nhất trước), gợi ý khi gõ, lịch sử tìm kiếm, tìm trong tin nhắn chat, lọc vai trò ở tab Người (hồ sơ chưa có vai trò).

## 4. Luật nghiệp vụ

- **BR-F06-01:** Từ khóa không phân biệt hoa thường, có dấu hay không dấu ("co so du lieu" ra "Cơ sở dữ liệu"; `đ` = `d`). Gõ nhiều từ thì mọi từ phải có mặt, không cần liền nhau.
- **BR-F06-02:** Chỉ trả những gì người xem được thấy: bài theo BR-F04-06 (không bài đã xóa, không bài trong cộng đồng riêng tư mà người xem không ở trong); người dùng đang hoạt động (không gồm Admin, không lộ email); cộng đồng đang hoạt động.
- **BR-F06-03:** Bộ lọc không áp dụng cho tab đang chọn bị bỏ qua, FE báo "n bộ lọc không áp dụng cho tab …".

  | Bộ lọc | Bài viết | Người | Cộng đồng | Nhóm |
  |---|---|---|---|---|
  | Trường, môn | ✓ | ✓ | ✓ | ✓ |
  | Ngành, kỹ năng, công nghệ, trình độ | ✓ | ✓ | | ✓ |
  | Lớp, giảng viên, học kỳ, vai trò, trạng thái | ✓ | | | ✓ |
  | Loại bài | ✓ | | | |

- **BR-F06-04:** Cách so khớp từng bộ lọc:
  - **Môn:** tên không dấu khớp một phần, hoặc đúng mã môn (`IT204`).
  - **Lớp:** khớp một phần, không phân biệt hoa thường.
  - **Giảng viên:** không dấu, khớp một phần.
  - **Kỹ năng / công nghệ:** so trọn tên, không phân biệt hoa thường ("reac" không ra "React").
  - **Vai trò:** vai trò gõ tự do của bài ("Backend .NET", "UI/UX Designer") được xếp vào 7 nhóm FRONTEND … TESTER.
  - **Trình độ:** ở tab Người, nếu có lọc kỹ năng thì trình độ phải là trình độ của chính kỹ năng đó.
- **BR-F06-05:** Nhóm = một bài tuyển (FIND_TEAMMATE, FIND_STUDY_GROUP) cùng nhóm của nó. Số thành viên tính như `acceptedCount` (không tính owner). Chỉ owner và thành viên thấy `spaceId` (BR-F07-12); người khác mở bài tuyển để xin vào.
- **BR-F06-06:** Mới nhất trước, phân trang bằng cursor như bảng tin. `counts` đếm cả 4 tab với cùng từ khóa và bộ lọc.

## 7. Tiêu chí nghiệm thu

Test: `BE/src/test/api/search.api.test.ts` (AC-F06-01 → 10), `BE/src/test/search-index.test.ts`, `FE/src/pages/SearchPage.test.tsx`.

- **AC-F06-01/02:** Bài có "Cơ sở dữ liệu nâng cao" tìm ra bằng "co so du lieu", "CƠ SỞ", "nâng cao"; thêm một từ không có thì không ra.
- **AC-F06-03:** Hai bài nhóm học cùng môn khác lớp / giảng viên / học kỳ: mỗi bộ lọc chỉ ra đúng bài khớp.
- **AC-F06-04:** Bài tìm teammate lọc được theo công nghệ, vai trò, trình độ; "reac" không ra "React".
- **AC-F06-05:** 5 bài, `limit=2`: 3 trang, đủ 5 bài, không lặp, mới nhất trước; `counts.posts = 5` ở mọi trang.
- **AC-F06-06:** Bài đã xóa và bài trong cộng đồng riêng tư không hiện với người ngoài, không tính vào `counts`.
- **AC-F06-07:** Sửa hồ sơ thêm kỹ năng thì tìm ra ngay; lọc kỹ năng + trình độ đúng; không có email.
- **AC-F06-08:** Cộng đồng tìm không dấu; cộng đồng đã lưu trữ không hiện.
- **AC-F06-09:** Tab Nhóm: thành viên thấy `spaceId` và nút "Vào nhóm"; người ngoài thấy `spaceId = null` và nút "Xem và xin vào".
- **AC-F06-10:** Tham số sai → 400; chưa đăng nhập → 401.

## 8. API

`GET /search` trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F06`. Trả `{ items, nextCursor, counts }`.

## 10. Thiết kế

- Mỗi bảng `posts`, `users`, `communities` có cột `search_text`: chữ đã bỏ dấu, viết thường, ghép từ các trường liên quan. Riêng bài tuyển thì ghép cả tên project, công nghệ, vai trò, môn, lớp, giảng viên, trường.
- `posts.facets` và `users.facets` là khóa lọc chính xác: `skill:react`, `role:FRONTEND`, `level:BEGINNER`, và `skill:react@ADVANCED` cho người.
- `study_group_details.teacher_key` là tên giảng viên đã bỏ dấu.
- `BE/src/services/search-index.ts` dựng các cột trên. Mọi chỗ ghi dữ liệu liên quan đều gọi hàm này: đăng ký, sửa hồ sơ, lưu hồ sơ học thuật, tạo / sửa bài, sửa thông tin tuyển, tạo / sửa cộng đồng.
- Dữ liệu có từ trước được dựng chỉ mục khi server khởi động (bản ghi nào `search_text` còn rỗng). `npm run db:reindex` dựng lại toàn bộ.

## 11. Trạng thái triển khai (tuần 6)

- **BE:**
  - `search.service.ts`, `search-index.ts`, `search.validation.ts`.
  - Migration `f06_search`.
  - Seed dựng chỉ mục ở bước cuối.
- **FE:**
  - Trang tìm kiếm đã có sẵn từ trước, nay chuyển sang BE thật (`search` trong `VITE_REAL_API_FEATURES`).
  - Thẻ nhóm dẫn tới Space (thành viên) hoặc bài tuyển (người ngoài).
  - Tab Người bỏ lọc vai trò.
- **Kịch bản demo:** chạy trọn trên trình duyệt với BE thật, tài khoản mới, chỉ thao tác qua giao diện, 2 lần liên tiếp không lỗi.
  - **Kịch bản A:** đăng ký, onboarding, thêm kỹ năng React, đăng Find Teammate. Người kia tìm "react", thấy bài, xin vào. Chủ bài chấp nhận, Space được tạo, hai bên chat (tin tới sau khoảng 0,1 giây), F5 vẫn còn tin.
  - **Kịch bản B:** đăng Find Study Group (HCMUTE, Cơ sở dữ liệu, 2026-2027 HK1, Teacher A, mã lớp riêng). Người kia lọc "co so du lieu" + mã lớp + "teacher a" + HK1, ra đúng 1 nhóm, xin vào. Chủ bài chấp nhận, hai bên chat, F5 vẫn còn tin.

Còn lại, có chủ đích:

| Mục | Lý do / khi nào làm |
|---|---|
| Xếp theo độ liên quan | MVP xếp mới nhất trước; cần thì dùng `pg_trgm` / full-text của Postgres |
| Index cho `search_text` (`pg_trgm`) | Dữ liệu demo nhỏ, `LIKE '%…%'` đủ nhanh; thêm khi dữ liệu lớn |
| Lọc vai trò ở tab Người | Hồ sơ chưa có trường vai trò (F02) |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Bản ngắn theo `lotrinh.md`, cùng lúc triển khai BE + FE | Trưởng nhóm |
