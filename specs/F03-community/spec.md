# F03 — Cộng đồng

| | |
|---|---|
| **Trạng thái** | Đã triển khai (viết bù 22/12, mô tả đúng code hiện tại) |
| **Ưu tiên** | P0 |
| **Người viết** | Trưởng nhóm (viết bù) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Community |
| **Phụ thuộc** | F01 (tài khoản), F02 (trường của người dùng cho cộng đồng nội bộ trường). Dùng lại kênh và chat của F09; bài viết trong cộng đồng thuộc F04 |

## 1. Mục tiêu

Sinh viên tham gia cộng đồng theo trường, theo môn học hoặc theo sở thích, để hỏi đáp và gặp người cùng học trước khi lập nhóm. Cộng đồng là nơi đông người và mở; Space (F07, F08) là nhóm nhỏ, kín, tạo ra khi tuyển được người.

## 2. Phạm vi

**Trong phạm vi**
- 3 loại cộng đồng: `UNIVERSITY` (trường), `SUBJECT` (môn), `INTEREST` (sở thích).
- 3 mức hiển thị: `PUBLIC`, `SCHOOL_ONLY`, `PRIVATE`.
- Danh sách "Đã tham gia" / "Khám phá", lọc theo loại, tìm theo tên.
- Tham gia, gửi yêu cầu, hủy yêu cầu, rời cộng đồng.
- Phòng chat của cộng đồng với kênh `#general`, dùng chung màn chat của F09.
- BE: tạo, sửa, lưu trữ cộng đồng; duyệt, kick, đổi vai trò thành viên.

**Ngoài phạm vi**
- Giao diện tạo cộng đồng, cài đặt cộng đồng và quản lý thành viên: BE đã có API nhưng FE chưa có màn hình. Nút "Tạo cộng đồng" ở thanh trái ghi "Sắp có" (xem Q-F03-01).
- Admin duyệt cộng đồng trường đang chờ: chưa có API (xem Q-F03-02).
- Chặn thành viên (ban): có quyền `member.ban` trong ma trận nhưng chưa có API.
- Chuyển quyền chủ cộng đồng.

## 3. User story

- **US-F03-01:** Là sinh viên, tôi muốn vào cộng đồng của môn đang học để hỏi bài và tìm bạn cùng nhóm.
- **US-F03-02:** Là sinh viên, tôi muốn xem trước một cộng đồng công khai trước khi tham gia.
- **US-F03-03:** Là chủ cộng đồng riêng tư, tôi muốn duyệt người xin vào.

## 4. Luật nghiệp vụ

- **BR-F03-01:** Mức hiển thị quyết định cách vào:

  | Mức | Ai tham gia được | Vào ngay? | Người ngoài xem trước chat |
  |---|---|---|---|
  | `PUBLIC` | Mọi người | Có | Được |
  | `SCHOOL_ONLY` | Chỉ sinh viên cùng trường | Có | Chỉ người cùng trường |
  | `PRIVATE` | Mọi người | Không, chờ chủ hoặc mod duyệt | Không |

- **BR-F03-02:** Chỉ thành viên `ACTIVE` mới gửi tin trong chat. Người đang chờ duyệt hay đang xem trước thì chỉ đọc (nếu được phép xem). Sinh viên khác trường bấm tham gia cộng đồng `SCHOOL_ONLY` thì nhận 403, nút hiện bị khóa kèm lý do.
- **BR-F03-03:** Tham gia lần hai (đã là thành viên hoặc đang chờ) → 409, số thành viên không đổi. Người bị chặn (`BANNED`) → 403.
- **BR-F03-04:** Chủ cộng đồng (`OWNER`) không rời được cộng đồng của mình. Hủy yêu cầu khi không có yêu cầu nào đang chờ → 400.
- **BR-F03-05:** Vai trò và quyền dùng chung ma trận với Space (`group.policy`):

  | Hành động | OWNER | MODERATOR | MEMBER |
  |---|---|---|---|
  | Sửa thông tin, lưu trữ cộng đồng | ✓ | | |
  | Đổi vai trò thành viên | ✓ | | |
  | Duyệt yêu cầu, kick thành viên | ✓ | ✓ | |

  Thêm hai điều kiện:
  - Muốn kick, duyệt hay đổi vai trò một người thì phải có cấp cao hơn người đó (mod không kick được owner).
  - Admin hệ thống được sửa và lưu trữ mọi cộng đồng.
- **BR-F03-06:** Cộng đồng `UNIVERSITY` do người dùng thường tạo sẽ ở trạng thái `PENDING_APPROVAL`: chỉ người tạo và Admin xem được, người khác nhận 404. Admin tạo thì có hiệu lực ngay. Cộng đồng `SUBJECT` và `INTEREST` có hiệu lực ngay.
- **BR-F03-07:** Không được có hai cộng đồng trùng loại, trùng trường và trùng tên (so tên không phân biệt hoa thường, có dấu hay không, khoảng trắng hay gạch nối) → 409. Cộng đồng `UNIVERSITY` và `SUBJECT` phải gắn trường; `SCHOOL_ONLY` cũng phải gắn trường.
- **BR-F03-08:** Lưu trữ không xóa dữ liệu, chỉ ẩn cộng đồng (404 với mọi người), và giải phóng tên để dùng lại.
- **BR-F03-09:** Tạo cộng đồng thì người tạo thành `OWNER` và có sẵn kênh `#general`.
- **BR-F03-10:** Danh sách thành viên chỉ thành viên mới xem được, và không bao giờ có email hay mật khẩu. Danh sách người đang chờ chỉ owner và mod xem được.
- **BR-F03-11:** Tab "Khám phá" chỉ hiện cộng đồng đang hoạt động mà tôi chưa tham gia, tối đa 100 kết quả, xếp theo tên. Từ khóa tìm không dấu trên tên, mã môn và tên trường.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Tên | Có | 3–80 ký tự, có ít nhất một chữ hoặc số | Duy nhất theo loại + trường |
| Loại | Có | `UNIVERSITY` / `SUBJECT` / `INTEREST` | Không đổi được sau khi tạo |
| Mức hiển thị | Có | `PUBLIC` (mặc định) / `SCHOOL_ONLY` / `PRIVATE` | |
| Trường | Khi loại khác `INTEREST` hoặc mức là `SCHOOL_ONLY` | | |
| Mã môn | Không | ≤ 20 ký tự | Hiện làm nhãn ở thanh trái |
| Mô tả | Không | ≤ 1000 ký tự | |
| Ảnh đại diện | Không | URL http(s) | |

## 6. Luồng chính

1. Ở `/communities`, tab **Khám phá**, lọc theo loại hoặc gõ tên.
2. Bấm **Tham gia**: vào ngay, cộng đồng hiện ở thanh trái. Với cộng đồng riêng tư thì bấm **Gửi yêu cầu tham gia**; nút đổi thành "Đang chờ duyệt", bấm lại để hủy.
3. Mở `/communities/:id` để vào phòng chat. Người chưa tham gia mà được xem trước thì thấy dải "Bạn đang xem trước cộng đồng" và nút tham gia.
4. Muốn rời thì bấm **Rời cộng đồng** và xác nhận.

## 7. Tiêu chí nghiệm thu

- **AC-F03-01:** *Given* cộng đồng `PUBLIC` *When* tham gia *Then* nhận 200 và trở thành thành viên. Tham gia lần hai thì nhận 409, số thành viên giữ nguyên.
- **AC-F03-02:** *Given* cộng đồng `SCHOOL_ONLY` *When* sinh viên trường khác tham gia *Then* nhận 403.
- **AC-F03-03:** *Given* cộng đồng `PRIVATE` *When* tham gia *Then* ở trạng thái chờ duyệt và không đọc được chat. Owner hoặc mod duyệt xong thì đọc và gửi được.
- **AC-F03-04:** *Given* moderator *When* kick owner *Then* nhận 403.
- **AC-F03-05:** *Given* thành viên *When* xem danh sách thành viên *Then* không có email hay mật khẩu.
- **AC-F03-06:** *Given* owner *When* rời cộng đồng của mình *Then* nhận 400.
- **AC-F03-07:** *Given* người dùng thường *When* tạo cộng đồng `UNIVERSITY` *Then* cộng đồng ở trạng thái chờ duyệt, và người khác mở thì nhận 404.
- **AC-F03-08:** *Given* đã có cộng đồng cùng loại, cùng trường, tên chỉ khác hoa thường hoặc dấu *When* tạo *Then* nhận 409.
- **AC-F03-09:** *Given* cộng đồng đã lưu trữ *When* bất kỳ ai mở *Then* nhận 404, và tạo mới cùng tên thì được.

## 8. API

Chưa có trong [`specs/api/openapi.yaml`](../api/openapi.yaml) (xem Q-F03-03).

| Method | Path | Mục đích |
|---|---|---|
| GET | `/communities?scope=joined\|discover&type=&q=` | Danh sách |
| POST | `/communities` | Tạo (chưa có giao diện) |
| GET | `/communities/:id` | Chi tiết (khách cũng xem được nếu công khai) |
| GET | `/communities/:id/chat` | Phòng chat: kênh, thành viên, quyền của tôi |
| PATCH | `/communities/:id` | Sửa thông tin (owner, Admin) |
| DELETE | `/communities/:id` | Lưu trữ (owner, Admin) |
| POST | `/communities/:id/join` | Tham gia hoặc gửi yêu cầu |
| DELETE | `/communities/:id/join-request` | Hủy yêu cầu đang chờ |
| DELETE | `/communities/:id/membership` | Rời cộng đồng |
| GET | `/communities/:id/members?status=ACTIVE\|PENDING` | Thành viên / người chờ, phân trang cursor |
| PATCH | `/communities/:id/members/:userId` | `{status:'ACTIVE'}` để duyệt, `{role}` để đổi vai trò |
| DELETE | `/communities/:id/members/:userId` | Kick thành viên hoặc từ chối người chờ |

## 9. Giao diện

- **`/communities`:**
  - Tab "Đã tham gia" / "Khám phá", lọc theo loại, ô tìm kiếm; tất cả lưu trên URL (`?tab=&type=&q=`).
  - Thẻ cộng đồng có nhãn mức hiển thị và nút tham gia theo BR-F03-01.
- **`/communities/:id`:** màn chat của F09, kèm dải xem trước khi chưa là thành viên, hoặc màn chặn khi là cộng đồng riêng tư.
- **Thanh trái:** mục "Cộng đồng" liệt kê cộng đồng đã tham gia, nhãn là mã môn, tên trường hoặc "Sở thích".

## 10. Câu hỏi còn mở

- **Q-F03-01:** FE chưa có màn tạo cộng đồng, cài đặt cộng đồng và duyệt / kick thành viên, dù BE đã đủ API. Hiện cộng đồng chỉ đến từ seed, nên cộng đồng `PRIVATE` không có ai duyệt yêu cầu được từ giao diện. — *Đề xuất:* làm màn tạo và tab "Thành viên" trong cài đặt, dùng lại màn cài đặt Space của F08. — *Chặn:* không (không có trong kịch bản demo).
- **Q-F03-02:** Chưa có API để Admin duyệt hay từ chối cộng đồng `PENDING_APPROVAL`, nên cộng đồng trường do người dùng tạo sẽ chờ mãi. — *Đề xuất:* gộp vào F12. — *Chặn:* không.
- **Q-F03-03:** Nhóm `/communities/*` chưa có trong `openapi.yaml`. — *Chặn:* không.
- **Q-F03-04:** Test API mới bao phủ AC-F03-01, 02, 04, 05. — *Đề xuất:* viết thêm test cho AC-F03-03, 06, 07, 08, 09. — *Chặn:* không.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
