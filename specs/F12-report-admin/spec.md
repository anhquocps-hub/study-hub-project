# F12 — Báo cáo vi phạm và Quản trị hệ thống

| | |
|---|---|
| **Trạng thái** | Approved (23/12, trưởng nhóm) |
| **Ưu tiên** | P2 (trước đây cắt khỏi MVP trong `lotrinh.md`, làm lại tuần 8) |
| **Người viết** | Trưởng nhóm |
| **Phụ trách** | Trưởng nhóm (BE, FE, test) |
| **Nguồn PRD** | Mục 7.1 (vai trò Admin), 30 (Moderation & Report), 31 (Admin Dashboard) |
| **Phụ thuộc** | F01 (vai trò, khóa tài khoản), F03 (cộng đồng chờ duyệt), F04 (bài viết, bình luận, xóa mềm), F08 (đóng Space) |

## 1. Mục tiêu

Sinh viên báo cáo được nội dung xấu (bài viết, bình luận, người dùng, nhóm). Admin có một khu quản trị đầy đủ để xem số liệu hệ thống, xử lý báo cáo, gỡ bài vi phạm, duyệt cộng đồng mới và quản lý người dùng. Đây là kịch bản D trong `specs/demo.md`.

## 2. Phạm vi

**Trong phạm vi**
- Nút "Báo cáo" trên bài viết, bình luận, trang cá nhân người khác và trong Space.
- Trang **Tổng quan & Thống kê**: các con số theo PRD mục 31, cộng bài đăng 7 ngày qua.
- Trang **Xử lý báo cáo vi phạm**: lọc theo trạng thái và loại, xem nội dung bị báo cáo, đánh dấu đã xem, xử lý kèm hành động (gỡ nội dung, khóa tác giả, đóng Space), bác bỏ.
- Trang **Quản lý bài & Kiểm duyệt**: tìm bài (kể cả bài đã gỡ), lọc bài đang bị báo cáo, gỡ và khôi phục bài.
- Trang **Quản lý nhóm & Cộng đồng**: danh sách mọi cộng đồng theo trạng thái, duyệt hoặc từ chối cộng đồng chờ duyệt, lưu trữ và khôi phục, admin tạo và sửa cộng đồng (dùng API F03 sẵn có).
- Trang **Quản lý người dùng** (đã có): ô thống kê đầu trang và phần hoạt động trong ô chi tiết dùng dữ liệu thật. Bổ sung ngày 23/12: lọc theo trường, xuất CSV, tạm khóa 7 ngày (từng người và hàng loạt).

**Ngoài phạm vi**
- Thông báo cho tác giả khi báo cáo được xử lý, gửi email. (Thông báo cho người báo cáo: xem [F11b](../F11b-thong-bao-mo-rong/spec.md), BR-F11b-05.)
- Xóa cứng dữ liệu, nhật ký thao tác admin (audit log), phân quyền admin nhiều cấp.
- Để sau, gợi ý từ PR #35 (đã đóng): `GET /me/reports` cho sinh viên xem lại báo cáo mình đã gửi; trang danh sách Space cho admin (`GET /admin/spaces`) và đóng Space trực tiếp không qua báo cáo.
- Để sau, đã gỡ khỏi giao diện cho tới khi làm: reset mật khẩu hộ, gửi inbox admin (cần F10), gậy cảnh cáo và gửi cảnh báo hàng loạt (cần luật tính gậy), xác thực thẻ sinh viên (chưa có dữ liệu thẻ), thông báo hệ thống, admin thêm người dùng.
- Gỡ bình luận từ trang kiểm duyệt bài: bình luận chỉ được gỡ qua báo cáo.
- Biểu đồ thống kê theo khoảng thời gian tùy chọn.

## 3. User story

- **US-F12-01:** Là sinh viên, tôi muốn báo cáo bài viết, bình luận, người dùng hay nhóm vi phạm để admin xử lý.
- **US-F12-02:** Là admin, tôi muốn xem nhanh số liệu hệ thống và số báo cáo đang chờ.
- **US-F12-03:** Là admin, tôi muốn xem từng báo cáo cùng nội dung bị báo cáo, rồi xử lý hoặc bác bỏ.
- **US-F12-04:** Là admin, tôi muốn tìm và gỡ bài vi phạm, khôi phục khi gỡ nhầm.
- **US-F12-05:** Là admin, tôi muốn duyệt cộng đồng trường do sinh viên đề xuất, lưu trữ cộng đồng không còn dùng.
- **US-F12-06:** Là admin, tôi muốn lọc người dùng theo trường, xuất danh sách ra CSV và tạm khóa người vi phạm nhẹ trong 7 ngày thay vì khóa hẳn.

## 4. Luật nghiệp vụ

### Gửi báo cáo

- **BR-F12-01:** Người báo cáo phải nhìn thấy được đối tượng:
  - Bài viết: chưa bị gỡ và người báo cáo được xem (cùng luật hiển thị của F04).
  - Bình luận: chưa bị xóa và bài của nó người báo cáo được xem.
  - Người dùng: tồn tại.
  - Space: người báo cáo đang là thành viên.
  Không thỏa thì trả 404.
- **BR-F12-02:** Không báo cáo chính mình hay nội dung của chính mình: 400.
- **BR-F12-03:** Mỗi người chỉ có một báo cáo đang mở (`PENDING` hoặc `REVIEWED`) cho cùng một đối tượng. Gửi lại thì nhận 409 `ALREADY_REPORTED`. Báo cáo cũ đã xử lý hoặc bị bác bỏ thì được gửi báo cáo mới.
- **BR-F12-04:** Lý do là một trong `SPAM`, `HARASSMENT`, `INAPPROPRIATE`, `SCAM`, `OTHER`. Mô tả tối đa 500 ký tự, bắt buộc khi lý do là `OTHER`.

### Xử lý báo cáo

- **BR-F12-05:** Chuyển trạng thái theo `BE/src/policies/report.policy.ts`: `PENDING` → `REVIEWED`, `RESOLVED`, `REJECTED`; `REVIEWED` → `RESOLVED`, `REJECTED`. `RESOLVED` và `REJECTED` là trạng thái cuối. Chuyển sai trả 409.
- **BR-F12-06:** Xử lý (`RESOLVED`) phải chọn một hành động hợp với loại đối tượng:

  | Loại | Hành động được chọn |
  |---|---|
  | Người dùng | `NONE`, `REMOVE_CONTENT` (gỡ ảnh đại diện và ảnh bìa, BR-F12-20), `BAN_USER` (khóa người đó) |
  | Bài viết, bình luận | `NONE`, `REMOVE_CONTENT` (gỡ nội dung), `BAN_USER` (khóa tác giả) |
  | Space | `NONE`, `CLOSE_SPACE` (đóng nhóm) |

  Chọn hành động không hợp lệ trả 400. Hành động chạy cùng transaction với việc đổi trạng thái.
- **BR-F12-07:** Xử lý một báo cáo thì mọi báo cáo khác đang mở của **cùng đối tượng** cũng chuyển `RESOLVED`, cùng hành động và ghi chú. Bác bỏ chỉ áp dụng cho đúng báo cáo đó.
- **BR-F12-08:** Admin không tự khóa mình qua báo cáo (400, giống F01).
- **BR-F12-09:** Lưu người xử lý, thời điểm, hành động và ghi chú (tối đa 500 ký tự) trên báo cáo.

### Kiểm duyệt bài viết

- **BR-F12-10:** Gỡ bài là xóa mềm như F04 (bài biến mất khỏi bảng tin, tìm kiếm, trang chi tiết). Khôi phục đưa bài trở lại như cũ. Gỡ bài đã gỡ hay khôi phục bài chưa gỡ trả 409.

### Quản lý cộng đồng

- **BR-F12-11:** Chỉ cộng đồng `PENDING_APPROVAL` mới được duyệt (→ `ACTIVE`) hoặc từ chối (→ `REJECTED`). Chỉ `ACTIVE` mới lưu trữ được (→ `ARCHIVED`). Chỉ `ARCHIVED` mới khôi phục được (→ `ACTIVE`). Sai trạng thái trả 409.
- **BR-F12-12:** Khôi phục mà tên đã bị một cộng đồng đang hoạt động khác cùng loại và cùng trường dùng mất thì trả 409, admin phải đổi tên cộng đồng kia trước.

### Chung

- **BR-F12-13:** Mọi endpoint `/admin/*` chỉ cho `ADMIN`. Người dùng thường nhận 403, chưa đăng nhập nhận 401.
- **BR-F12-14:** "Người dùng hoạt động" là người có phiên đăng nhập mới (đăng nhập hoặc làm mới phiên) trong 7 ngày qua.

### Quản lý người dùng

- **BR-F12-15:** Khóa tài khoản có thể kèm thời hạn `durationDays` (số nguyên 1–30). Không có thời hạn là khóa vĩnh viễn, như trước. Mở khóa hay khóa vĩnh viễn thì xóa thời hạn. Khóa qua xử lý báo cáo (`BAN_USER`) luôn vĩnh viễn. Giao diện chỉ dùng mức 7 ngày.
- **BR-F12-16:** Hết thời hạn thì tài khoản tự mở: kiểm tra khi đăng nhập, làm mới phiên, mỗi request đã xác thực, và trước khi trả danh sách, chi tiết, thống kê người dùng cho admin. Luật thuần nằm trong `policies/user.policy.ts`.
- **BR-F12-17:** `GET /users` lọc thêm theo `universityId`. Xuất CSV xuất mọi người khớp bộ lọc hiện tại (không chỉ trang đang xem), các cột: họ tên, email, MSSV, trường, vai trò, trạng thái, khóa đến, ngày tạo.
- **BR-F12-18:** Thao tác hàng loạt bỏ qua tài khoản của chính admin và báo lại số người đã khóa, số người bỏ qua.
- **BR-F12-19:** Khóa tài khoản (vĩnh viễn, tạm thời hay qua `BAN_USER`) thu hồi mọi phiên đăng nhập của người đó, nên không làm mới phiên được nữa. Lấy từ PR #35.
- **BR-F12-20:** Admin gỡ được ảnh đại diện hoặc ảnh bìa vi phạm của bất kỳ ai (`DELETE /admin/users/{userId}/avatar|cover`), ở ngăn chi tiết người dùng, có hỏi lại. File ảnh bị xóa hẳn, hồ sơ quay về ảnh mặc định, tài khoản vẫn hoạt động và người đó vẫn tải ảnh khác lên được. Xử lý báo cáo hồ sơ bằng `REMOVE_CONTENT` gỡ cả hai ảnh. Không có ảnh thì vẫn trả 204; người dùng không tồn tại → 404.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Loại đối tượng | Có | `USER`, `POST`, `COMMENT`, `SPACE` | |
| Mã đối tượng | Có | uuid | |
| Lý do | Có | BR-F12-04 | |
| Mô tả | Khi lý do `OTHER` | ≤ 500 ký tự | |
| Hành động xử lý | Khi xử lý | BR-F12-06 | Lưu lại trên báo cáo |
| Ghi chú xử lý | Không | ≤ 500 ký tự | |

## 6. Luồng chính

1. Sinh viên bấm **Báo cáo** trên một bài → chọn lý do, viết mô tả → **Gửi báo cáo** → thấy "Đã gửi báo cáo".
2. Admin mở **Tổng quan & Thống kê**, thấy số báo cáo đang chờ tăng.
3. Admin mở **Xử lý báo cáo vi phạm** → bấm một báo cáo → xem nội dung bị báo cáo, các báo cáo khác cùng đối tượng → chọn hành động, ghi chú → **Xử lý**. Hoặc **Bác bỏ**.
4. Bài bị gỡ không còn trên bảng tin. Ở **Quản lý bài & Kiểm duyệt**, admin lọc "Đã gỡ" để thấy và khôi phục nếu gỡ nhầm.
5. Ở **Quản lý nhóm & Cộng đồng**, admin lọc "Chờ duyệt" → **Duyệt** hoặc **Từ chối**.

## 7. Tiêu chí nghiệm thu

- **AC-F12-01:** *Given* B xem được bài của A *When* B gửi báo cáo bài đó *Then* nhận 201, báo cáo ở `PENDING`. Gửi lại lần nữa *Then* 409 `ALREADY_REPORTED`.
- **AC-F12-02:** *Given* bài nằm trong cộng đồng riêng tư B không ở trong *When* B báo cáo *Then* 404. Báo cáo bài của chính mình hoặc chính mình *Then* 400. Lý do `OTHER` mà không có mô tả *Then* 400.
- **AC-F12-03:** *Given* người dùng thường *When* gọi bất kỳ `/admin/*` *Then* 403. Chưa đăng nhập *Then* 401.
- **AC-F12-04:** *Given* admin *When* mở thống kê *Then* thấy tổng người dùng, người dùng hoạt động 7 ngày, bị khóa, tổng bài, tổng cộng đồng, cộng đồng chờ duyệt, tổng Space, báo cáo đang chờ và số bài từng ngày trong 7 ngày qua. Gửi thêm một báo cáo thì số báo cáo đang chờ tăng 1.
- **AC-F12-05:** *Given* hai người cùng báo cáo một bài *When* admin xử lý một báo cáo với `REMOVE_CONTENT` *Then* bài bị gỡ (404 ở trang chi tiết với người thường) và cả hai báo cáo đều `RESOLVED`.
- **AC-F12-06:** *Given* báo cáo bài *When* admin xử lý với `BAN_USER` *Then* tác giả bị khóa và không gọi API được nữa. Xử lý báo cáo người dùng với `CLOSE_SPACE` *Then* 400.
- **AC-F12-07:** *Given* báo cáo đã `RESOLVED` *When* admin bác bỏ hoặc xử lý lại *Then* 409. Bác bỏ một báo cáo `PENDING` *Then* `REJECTED`, báo cáo khác của cùng đối tượng vẫn mở.
- **AC-F12-08:** *Given* admin *When* lọc báo cáo theo trạng thái và loại *Then* chỉ ra đúng báo cáo khớp, kèm nội dung đối tượng (tiêu đề hoặc trích đoạn, tác giả, đã bị gỡ chưa) và số báo cáo đang mở của cùng đối tượng.
- **AC-F12-09:** *Given* admin *When* gỡ một bài từ trang kiểm duyệt *Then* bài biến mất khỏi bảng tin, lọc "Đã gỡ" thấy bài. Khôi phục *Then* bài trở lại bảng tin. Gỡ lại bài đã gỡ *Then* 409.
- **AC-F12-10:** *Given* cộng đồng trường do sinh viên tạo (`PENDING_APPROVAL`) *When* admin duyệt *Then* cộng đồng `ACTIVE`, mọi người xem được. Duyệt lần nữa *Then* 409. Từ chối cộng đồng chờ duyệt khác *Then* `REJECTED`: người khác nhận 404, người tạo vẫn mở được và thấy trạng thái bị từ chối.
- **AC-F12-11:** *Given* cộng đồng `ACTIVE` *When* admin lưu trữ rồi khôi phục *Then* lần lượt `ARCHIVED` rồi `ACTIVE`, giữ thành viên.
- **AC-F12-12:** *Given* admin mở chi tiết một người dùng *Then* thấy số bài, số Space, số báo cáo nhắm vào người đó, các Space đang tham gia và bài gần nhất.
- **AC-F12-14:** *Given* admin *When* khóa B với `durationDays: 7` *Then* B nhận 403, có `bannedUntil` sau 7 ngày và mọi phiên đăng nhập của B bị thu hồi. *When* thời hạn đã qua *Then* B đăng nhập được và trạng thái về `ACTIVE`. `durationDays` ngoài 1–30, hoặc gửi kèm `ACTIVE` *Then* 400.
- **AC-F12-15:** *Given* admin *When* gọi `GET /users?universityId=uit` *Then* chỉ ra người dùng của UIT.
- **AC-F12-16 (FE):** Chọn trường ở bộ lọc thì bảng chỉ còn người của trường đó. **Xuất CSV** tải về tệp có đủ người khớp bộ lọc. Chọn nhiều hàng rồi **Khóa tạm thời 7 ngày** có hộp xác nhận, khóa mọi người đã chọn trừ chính mình.
- **AC-F12-17:** *Given* B có ảnh đại diện và ảnh bìa *When* admin gỡ ảnh đại diện *Then* 204, hồ sơ B có `avatarUrl = null`, ảnh bìa giữ nguyên, file ảnh bị xóa khỏi đĩa. Người thường gọi → 403; người dùng không tồn tại → 404.
- **AC-F12-18:** *Given* báo cáo hồ sơ B *When* admin xử lý bằng `REMOVE_CONTENT` *Then* báo cáo `RESOLVED`, B mất cả hai ảnh, tài khoản B vẫn đăng nhập được.
- **AC-F12-19 (FE):** Ngăn chi tiết người dùng có khối "Ảnh hồ sơ" với nút "Gỡ ảnh" cho ảnh đang có (hỏi lại trước khi gỡ). Ở hàng chờ báo cáo, báo cáo hồ sơ có lựa chọn "Gỡ ảnh hồ sơ".
- **AC-F12-13 (FE):** Mỗi trang admin có đủ trạng thái đang tải, rỗng, lỗi có nút thử lại. Mọi thao tác gỡ, khóa, đóng, từ chối, lưu trữ đều có hộp xác nhận.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F12`:

| Method | Path | Mục đích |
|---|---|---|
| POST | `/reports` | Sinh viên gửi báo cáo |
| GET | `/admin/stats` | Số liệu tổng quan |
| GET | `/admin/reports` | Danh sách báo cáo, lọc `status` (`OPEN` = chờ + đã xem), `targetType`, phân trang cursor, kèm số đếm theo trạng thái |
| POST | `/admin/reports/{reportId}/review` | Đánh dấu đã xem |
| POST | `/admin/reports/{reportId}/resolve` | Xử lý: `{ action, note? }` |
| POST | `/admin/reports/{reportId}/reject` | Bác bỏ: `{ note? }` |
| GET | `/admin/posts` | Danh sách bài, lọc `q`, `type`, `status` (`VISIBLE`, `REMOVED`), `reported` |
| POST | `/admin/posts/{postId}/remove` | Gỡ bài |
| POST | `/admin/posts/{postId}/restore` | Khôi phục bài |
| GET | `/admin/communities` | Danh sách cộng đồng, lọc `q`, `type`, `status` |
| POST | `/admin/communities/{communityId}/approve` | Duyệt |
| POST | `/admin/communities/{communityId}/reject` | Từ chối |
| POST | `/admin/communities/{communityId}/archive` | Lưu trữ |
| POST | `/admin/communities/{communityId}/restore` | Khôi phục |
| GET | `/admin/users/{userId}/activity` | Số liệu, Space và bài gần nhất của một người |
| DELETE | `/admin/users/{userId}/avatar`, `/admin/users/{userId}/cover` | Gỡ ảnh hồ sơ vi phạm (BR-F12-20) |
| GET | `/users` | Danh sách người dùng (đã có từ trước, nay ghi vào hợp đồng): `page`, `limit`, `search`, `role`, `status`, thêm `universityId` |
| PATCH | `/users/{userId}/status` | Khóa, mở khóa (đã có): `{ status, durationDays? }`, trả thêm `bannedUntil` |

Admin tạo và sửa cộng đồng bằng `POST /communities` và `PATCH /communities/{id}` của F03 (admin tạo cộng đồng trường thì có hiệu lực ngay, BR-F03-06).

## 9. Giao diện

- **Nút Báo cáo:** chữ "Báo cáo" trên thẻ bài (bài của người khác), cạnh nút trả lời ở bình luận của người khác, trên trang cá nhân người khác và trong phần cài đặt Space. Bấm mở hộp thoại: chọn lý do, mô tả, **Gửi báo cáo**. Gửi xong hiện "Đã gửi báo cáo. Cảm ơn bạn đã giúp cộng đồng an toàn hơn."; trùng thì hiện lỗi từ BE.
- **Khu quản trị:** thanh bên có 5 mục, tất cả đều hoạt động. Số trên mục "Xử lý báo cáo vi phạm" và "Quản lý nhóm & Cộng đồng" là số đang chờ thật, lấy từ `/admin/stats`.
- **Tổng quan & Thống kê:** lưới ô số liệu, biểu đồ cột bài đăng 7 ngày, lối tắt tới báo cáo và cộng đồng đang chờ.
- **Xử lý báo cáo:** tab trạng thái có số đếm, lọc loại; mỗi dòng có loại, lý do, người báo cáo, thời gian, trạng thái. Bấm dòng mở bảng chi tiết bên phải có nội dung đối tượng, liên kết tới nội dung, chọn hành động, ghi chú và các nút.
- **Kiểm duyệt bài:** ô tìm kiếm, lọc loại bài, trạng thái, chỉ bài bị báo cáo; bảng có tác giả, trích đoạn, cộng đồng, lượt thích, bình luận, số báo cáo, nút **Gỡ bài** hoặc **Khôi phục**.
- **Cộng đồng:** tab trạng thái, lọc loại, ô tìm; nút **Tạo cộng đồng**, **Sửa**, **Duyệt**, **Từ chối**, **Lưu trữ**, **Khôi phục** theo trạng thái.

## 10. Câu hỏi còn mở

- **Q-F12-01:** Có báo cho người báo cáo kết quả xử lý không? — *Đã chốt ở F11b:* có, loại `REPORT_RESOLVED` (BR-F11b-05).
- **Q-F12-02:** Đếm "người dùng hoạt động" theo phiên đăng nhập 7 ngày có đủ không, hay cần theo dõi lần truy cập cuối? — *Đề xuất:* dùng phiên đăng nhập cho MVP — *Chặn Approved:* không.

Q-F03-02 (admin duyệt cộng đồng trường) được giải quyết bằng BR-F12-11.

## 11. Trạng thái triển khai (tuần 8)

- **Dữ liệu:** migration `f12_report_moderation` thêm enum `ModerationAction`, cột `reports.action` và khóa ngoại `handled_by_id`.
- **BE:** `services/report.service.ts`, `services/admin.service.ts`, `routes/admin.routes.ts`. Luật thuần nằm trong `policies/report.policy.ts` (BR-F12-02..05) và `policies/community.policy.ts` (BR-F12-11).
- **Test BE:** unit `report.policy.test.ts`, `community.policy.test.ts`; API `src/test/api/admin.api.test.ts` kiểm AC-F12-01..12.
- **FE:** `features/reports` (nút và hộp thoại Báo cáo, gắn ở thẻ bài, bình luận, trang cá nhân, menu cài đặt Space) và `features/admin` (4 trang `/admin/overview`, `/admin/reports`, `/admin/posts`, `/admin/communities`). `/admin` chuyển tới Tổng quan. Trang Quản lý người dùng lấy 5 ô thống kê từ `/admin/stats` và khối hoạt động từ `/admin/users/:id/activity`.
- **Test FE:** `features/admin/__tests__/admin-pages.test.tsx` (AC-F12-04, 06..10), `features/reports/__tests__/ReportDialog.test.tsx` (AC-F12-01, 02), `admin-users-api.test.ts` (AC-F12-04, 12).
- **Chế độ mock:** `src/test/mock-moderation.ts` là kho chung, nên báo cáo gửi ở mock hiện ngay trong khu quản trị.
- **Quản lý người dùng (bổ sung 23/12):** migration `f12_temporary_ban` thêm cột `users.banned_until`. Luật thuần `policies/user.policy.ts` (BR-F12-15, 16), mở khóa hết hạn ở `services/ban.service.ts` (đăng nhập, làm mới phiên, middleware xác thực, danh sách, chi tiết, thống kê). FE: bộ lọc trường (`?university=`), nút **Xuất CSV** (`model/csv.ts`), mục **Tạm khóa 7 ngày** trong menu Thêm thao tác, nút **Khóa tạm thời 7 ngày** ở thanh hàng loạt; nhãn trạng thái **Tạm khóa** kèm hạn. Test: `user.policy.test.ts`, API AC-F12-14, 15, FE `UserManagementPage.test.tsx` (AC-F12-16), `csv.test.ts`.
- **Đã gỡ khỏi giao diện, để sau:** khối "Tác vụ can thiệp" trong ngăn chi tiết (reset mật khẩu, gửi inbox admin, gậy cảnh cáo), nút "Gửi cảnh báo" và "Xác thực thẻ SV" ở thanh hàng loạt, nút "Thông báo hệ thống" và "Thêm người dùng" ở đầu trang.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 23/12 | Tạo spec, chốt phạm vi: đủ 4 mục quản trị và nút Báo cáo | Trưởng nhóm |
| 23/12 | Triển khai BE, FE và test. AC-F12-10 sửa lại: người tạo vẫn thấy cộng đồng bị từ chối (giữ hành vi F03) | Trưởng nhóm |
| 23/12 | Thêm US-F12-06, BR-F12-15..18, AC-F12-14..16: lọc theo trường, xuất CSV, tạm khóa 7 ngày. Ghi `GET /users`, `PATCH /users/{userId}/status` vào hợp đồng. Gỡ các nút chỉ có giao diện | Trưởng nhóm |
| 23/12 | Đối chiếu PR #35 (BE của T46n, làm trước khi có spec): lấy thu hồi phiên khi khóa (BR-F12-19) và sửa `RUN` của API test theo `process.pid`; ghi `/me/reports`, `/admin/spaces` vào phần để sau; đóng PR #35 | Trưởng nhóm |
| 24/12 | Thêm mục "6. Trường & xác minh" (tên miền email của trường) và thu hồi xác minh trường trong ngăn chi tiết người dùng — xem F14 (BR-F14-07, AC-F14-08) | Trưởng nhóm |
| 24/12 | Admin gỡ ảnh hồ sơ vi phạm: endpoint riêng và `REMOVE_CONTENT` cho báo cáo hồ sơ (BR-F12-06, BR-F12-20, AC-F12-17 → 19) | Trưởng nhóm |
| 27/12 | Đóng Q-F12-01: người báo cáo nhận kết quả xử lý (F11b, BR-F11b-05) | Huy Tuấn |
| 29/12 | Mục "Trường & xác minh" đổi tên thành "Trường", thêm trường và quản lý ngành; bỏ thu hồi xác minh — xem F14b | Trưởng nhóm |
