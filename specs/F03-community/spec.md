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
- Tạo cộng đồng (hộp thoại "Tạo cộng đồng" ở thanh trái và trang `/communities`).
- Tab **Thành viên** trên trang cộng đồng: chủ / điều hành viên duyệt hoặc từ chối yêu cầu, chủ đổi vai trò, chủ / điều hành viên mời thành viên ra, chủ chặn / bỏ chặn.
- **Cài đặt cộng đồng** (chỉ chủ): sửa tên, mô tả, mức hiển thị; lưu trữ cộng đồng.
- Thông báo khi có người xin vào cộng đồng riêng tư và khi được duyệt (F11).
- Admin duyệt / từ chối cộng đồng gắn trường đang chờ (trang quản trị, F12). Cộng đồng chung của mỗi trường do Admin tạo (F14).

**Ngoài phạm vi**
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
  | `SCHOOL_ONLY` | Chỉ sinh viên cùng trường **đã xác minh trường** (F14, BR-F14-05) | Có | Chỉ người cùng trường đã xác minh |
  | `PRIVATE` | Mọi người | Không, chờ chủ hoặc mod duyệt | Không |

- **BR-F03-02:** Chỉ thành viên `ACTIVE` mới gửi tin trong chat. Người đang chờ duyệt hay đang xem trước thì chỉ đọc (nếu được phép xem). Sinh viên khác trường bấm tham gia cộng đồng `SCHOOL_ONLY` thì nhận 403, nút hiện bị khóa kèm lý do. Cùng trường nhưng chưa xác minh thì nhận 403 `SCHOOL_NOT_VERIFIED`, nút đổi thành "Xác minh trường để tham gia" (F14). Cộng đồng trả `joinBlocker` (`BANNED` / `OTHER_SCHOOL` / `NOT_VERIFIED` / null) để FE hiện đúng lời nhắc.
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
- **BR-F03-06:** (Sửa 24/12 theo F14, BR-F14-06) Cộng đồng `UNIVERSITY` (cộng đồng chung của trường) **chỉ Admin tạo**; người khác → 403 `UNIVERSITY_ADMIN_ONLY`. Cộng đồng người dùng tạo mà gắn trường (`SUBJECT`, hoặc mức `SCHOOL_ONLY`) phải gắn đúng trường người đó đã xác minh (không thì 403 `SCHOOL_NOT_VERIFIED`) và ở trạng thái `PENDING_APPROVAL`: chỉ người tạo và Admin xem được, người khác nhận 404. Cộng đồng không gắn trường và cộng đồng Admin tạo có hiệu lực ngay.
- **BR-F03-07:** Không được có hai cộng đồng trùng loại, trùng trường và trùng tên (so tên không phân biệt hoa thường, có dấu hay không, khoảng trắng hay gạch nối) → 409. Cộng đồng `UNIVERSITY` và `SUBJECT` phải gắn trường; `SCHOOL_ONLY` cũng phải gắn trường.
- **BR-F03-08:** Lưu trữ không xóa dữ liệu, chỉ ẩn cộng đồng (404 với mọi người), và giải phóng tên để dùng lại.
- **BR-F03-09:** Tạo cộng đồng thì người tạo thành `OWNER` và có sẵn kênh `#general`.
- **BR-F03-10:** Danh sách thành viên chỉ thành viên mới xem được, và không bao giờ có email hay mật khẩu. Danh sách người đang chờ chỉ owner và mod xem được.
- **BR-F03-11:** Tab "Khám phá" chỉ hiện cộng đồng đang hoạt động mà tôi chưa tham gia, tối đa 100 kết quả, xếp theo tên. Từ khóa tìm không dấu trên tên, mã môn và tên trường.
- **BR-F03-12:** Bài viết trong cộng đồng chỉ thành viên xem được, kể cả cộng đồng `PUBLIC` hay cùng trường (chat vẫn xem trước được như cũ):
  - Người ngoài không thấy bài trong bảng tin, trang cá nhân, tìm kiếm hay danh sách đã lưu; mở link bài thì nhận 403 `COMMUNITY_MEMBERS_ONLY` kèm `details.community {id, name}` để giao diện mời tham gia. Người ngoài chỉ biết số bài (`postCount`).
  - Tác giả luôn xem được bài của mình, kể cả sau khi rời cộng đồng. Người rời cộng đồng mất quyền xem bài, kể cả bài đã lưu.
  - Bài cộng đồng chỉ chia sẻ được bằng sao chép liên kết; gửi vào chat nhận 400 `COMMUNITY_POST` (thẻ xem trước sẽ lộ nội dung).
  - Gắn thẻ `@` chỉ giữ người là thành viên cộng đồng; người ngoài bị bỏ qua, không báo lỗi.
- **BR-F03-13:** Có người xin vào cộng đồng `PRIVATE` thì chủ và mọi điều hành viên nhận thông báo `COMMUNITY_JOIN_REQUESTED`; được duyệt thì người xin nhận `COMMUNITY_JOIN_APPROVED`. Bị từ chối thì không báo. Gửi thông báo chạy nền, lỗi không làm hỏng thao tác chính.
- **BR-F03-14:** Chi tiết cộng đồng trả kèm `myRole` (vai trò của người xem, `null` nếu chưa tham gia) và `pendingCount` (số yêu cầu đang chờ; chỉ người duyệt được mới nhận số thật, còn lại 0). FE dựa vào đây để hiện tab Thành viên, số trên tab và nút cài đặt.
- **BR-F03-15:** Đổi mức hiển thị từ `PRIVATE` sang mức khác không tự duyệt các yêu cầu đang chờ; người quản lý vẫn duyệt hoặc từ chối như thường.
- **BR-F03-16:** Chỉ chủ cộng đồng chặn được (`member.ban`), áp dụng cho thành viên hoặc người đang chờ duyệt, không tự chặn mình. Người bị chặn có trạng thái `BANNED`, về vai trò `MEMBER`, không tính vào số thành viên, nhận `joinBlocker = BANNED`, không xem trước được bài và chat kể cả ở cộng đồng công khai, và bị đẩy khỏi kênh chat ngay (`CHANNEL_ACCESS_REVOKED`, lý do `BANNED`). Xin vào lại → 403. Danh sách `BANNED` chỉ chủ xem. Bỏ chặn xóa bản ghi, người đó xin vào lại như người mới. Mời ra khỏi cộng đồng `PRIVATE` cũng đẩy khỏi kênh chat (lý do `KICKED`).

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

**Quản lý thành viên (chủ / điều hành viên)**
1. Có người xin vào cộng đồng riêng tư: chuông thông báo "… xin tham gia cộng đồng X". Bấm vào thì mở `/communities/:id?tab=members`.
2. Tab **Thành viên** có số yêu cầu đang chờ. Mục "Yêu cầu tham gia" ở đầu, mỗi người có nút **Duyệt** / **Từ chối**. Duyệt xong người đó chuyển xuống danh sách thành viên và nhận thông báo.
3. Menu "⋯" cạnh thành viên: chủ có "Đặt làm điều hành viên" / "Gỡ quyền điều hành"; chủ và điều hành viên có "Mời ra khỏi cộng đồng" (hỏi lại trước). Menu chỉ có những mục người xem được làm với người đó.
4. Chủ bấm nút bánh răng **Cài đặt cộng đồng** để sửa tên, mô tả, mức hiển thị, hoặc **Lưu trữ…** (hỏi lại; lưu xong về `/communities`).

## 7. Tiêu chí nghiệm thu

- **AC-F03-01:** *Given* cộng đồng `PUBLIC` *When* tham gia *Then* nhận 200 và trở thành thành viên. Tham gia lần hai thì nhận 409, số thành viên giữ nguyên.
- **AC-F03-02:** *Given* cộng đồng `SCHOOL_ONLY` *When* sinh viên trường khác tham gia *Then* nhận 403.
- **AC-F03-03:** *Given* cộng đồng `PRIVATE` *When* tham gia *Then* ở trạng thái chờ duyệt và không đọc được chat. Owner hoặc mod duyệt xong thì đọc và gửi được.
- **AC-F03-04:** *Given* moderator *When* kick owner *Then* nhận 403.
- **AC-F03-05:** *Given* thành viên *When* xem danh sách thành viên *Then* không có email hay mật khẩu.
- **AC-F03-06:** *Given* owner *When* rời cộng đồng của mình *Then* nhận 400.
- **AC-F03-07:** (Sửa 24/12) *Given* người dùng đã xác minh trường *When* tạo cộng đồng `SUBJECT` của trường mình *Then* cộng đồng ở trạng thái chờ duyệt, và người khác mở thì nhận 404. Tạo `UNIVERSITY` → 403 (AC-F14-07).
- **AC-F03-08:** *Given* đã có cộng đồng cùng loại, cùng trường, tên chỉ khác hoa thường hoặc dấu *When* tạo *Then* nhận 409.
- **AC-F03-09:** *Given* cộng đồng đã lưu trữ *When* bất kỳ ai mở *Then* nhận 404, và tạo mới cùng tên thì được.
- **AC-F03-10:** *Given* bài trong cộng đồng `PUBLIC` X *When* người chưa tham gia X mở bài, bình luận, thích hoặc lưu *Then* nhận 403 `COMMUNITY_MEMBERS_ONLY`; bài không có trong bảng tin, danh sách bài và tìm kiếm của người đó, nhưng `postCount` của X vẫn đếm bài. Tham gia xong thì xem và bình luận được ngay.
- **AC-F03-11:** *Given* thành viên rời X *Then* không còn xem được bài của X (kể cả bài đã lưu), trừ bài do chính mình đăng.
- **AC-F03-12:** *Given* bài trong cộng đồng *When* chia sẻ vào chat *Then* nhận 400 `COMMUNITY_POST`.
- **AC-F03-13:** *Given* cộng đồng `PRIVATE` *When* B xin vào *Then* chủ nhận thông báo `COMMUNITY_JOIN_REQUESTED`, `pendingCount` = 1; chủ duyệt thì B nhận `COMMUNITY_JOIN_APPROVED`, thành `MEMBER` với `myRole` = `MEMBER`, `pendingCount` của B là 0.
- **AC-F03-14:** *Given* B đang chờ *When* chủ từ chối (DELETE) *Then* nhận 204, B về `NONE`, không có thông báo, và B gửi lại yêu cầu được.
- **AC-F03-15:** *Given* thành viên thường *When* xem danh sách chờ hoặc duyệt *Then* 403. Điều hành viên thấy `pendingCount`, duyệt được, nhưng đổi vai trò thì 403.
- **AC-F03-16:** *Given* hai điều hành viên *When* người này mời người kia ra *Then* 403; mời thành viên thường thì 204. Chủ tự hạ vai trò của mình thì 403.
- **AC-F03-17:** *Given* thành viên thường *When* sửa cộng đồng *Then* 403. Chủ đổi `PRIVATE` → `PUBLIC` thì yêu cầu đang chờ vẫn còn (`pendingCount` giữ nguyên).
- **AC-F03-18 (FE):** Tab Thành viên chỉ thành viên thấy; người thường không có mục yêu cầu, menu thao tác hay nút cài đặt. Duyệt / từ chối / đổi vai trò / mời ra cập nhật danh sách và số trên tab ngay, không tải lại trang. Kịch bản E2E G chạy hết luồng.
- **AC-F03-19:** *Given* B là thành viên cộng đồng công khai X *When* chủ chặn B *Then* 204; B thấy `membership = NONE`, `joinBlocker = BANNED`, mở chat X nhận 403, xin vào lại nhận 403; B có trong `?status=BANNED`, không còn trong danh sách thành viên. Chặn lần hai → 409.
- **AC-F03-20:** *Given* điều hành viên hay thành viên thường *When* chặn ai đó hoặc xem `?status=BANNED` *Then* 403. Chủ tự chặn mình → 400. Chủ chặn người đang chờ thì `pendingCount` giảm và người đó không xin lại được. Điều hành viên bị chặn về vai trò `MEMBER`.
- **AC-F03-21:** *Given* B bị chặn *When* chủ bỏ chặn *Then* 204, `joinBlocker = null`, B tham gia lại được. Bỏ chặn người không bị chặn → 404; người bị chặn tự bỏ chặn → 403.
- **AC-F03-22 (FE):** Chỉ chủ thấy mục "Đã chặn", mục "Chặn khỏi cộng đồng" trong menu thành viên và menu của yêu cầu đang chờ (đều hỏi lại). Người bị chặn mở cộng đồng thấy màn khóa nêu lý do và nút "Bạn đã bị chặn" bị khóa.

## 8. API

Đã có trong [`specs/api/openapi.yaml`](../api/openapi.yaml) (tag `F03`).

| Method | Path | Mục đích |
|---|---|---|
| GET | `/communities?scope=joined\|discover&type=&q=` | Danh sách |
| POST | `/communities` | Tạo; người tạo thành `OWNER` |
| GET | `/communities/:id` | Chi tiết (khách cũng xem được nếu công khai), kèm `myRole`, `pendingCount` |
| GET | `/communities/:id/chat` | Phòng chat: kênh, thành viên, quyền của tôi |
| PATCH | `/communities/:id` | Sửa thông tin (owner, Admin) |
| DELETE | `/communities/:id` | Lưu trữ (owner, Admin) |
| POST | `/communities/:id/join` | Tham gia hoặc gửi yêu cầu |
| DELETE | `/communities/:id/join-request` | Hủy yêu cầu đang chờ |
| DELETE | `/communities/:id/membership` | Rời cộng đồng |
| GET | `/communities/:id/members?status=ACTIVE\|PENDING\|BANNED&q=` | Thành viên / người chờ, phân trang cursor; `q` lọc theo tên (gợi ý `@` khi đăng bài trong cộng đồng, có phân biệt dấu) |
| PATCH | `/communities/:id/members/:userId` | `{status:'ACTIVE'}` để duyệt, `{role}` để đổi vai trò |
| DELETE | `/communities/:id/members/:userId` | Kick thành viên hoặc từ chối người chờ |
| POST | `/communities/:id/members/:userId/ban` | Chặn (chỉ chủ, BR-F03-16) |
| DELETE | `/communities/:id/members/:userId/ban` | Bỏ chặn (chỉ chủ) |

## 9. Giao diện

- **`/communities`:**
  - Tab "Đã tham gia" / "Khám phá", lọc theo loại, ô tìm kiếm; tất cả lưu trên URL (`?tab=&type=&q=`).
  - Thẻ cộng đồng có nhãn mức hiển thị và nút tham gia theo BR-F03-01.
- **`/communities/:id`:** đầu trang có tên cộng đồng và hai tab **Bài viết** | **Chat** (`?tab=posts|chat`). Mặc định: môn học / trường mở Bài viết, sở thích mở Chat; nhớ tab lần trước theo từng cộng đồng.
  - Tab Bài viết (thành viên): khung đăng bài chọn sẵn cộng đồng, danh sách bài của cộng đồng. Người chưa tham gia: màn khóa "Có N bài viết trong cộng đồng" và nút tham gia; tham gia xong thấy bài ngay.
  - Tab Chat: màn chat của F09, kèm dải xem trước khi chưa là thành viên.
  - Tab **Thành viên** (`?tab=members`, chỉ thành viên thấy): mục "Yêu cầu tham gia" (chủ / điều hành viên), danh sách thành viên có nhãn vai trò, ô tìm theo tên, menu "⋯" theo quyền. Tab hiện số yêu cầu đang chờ (nền đỏ, trình đọc màn hình đọc "N yêu cầu đang chờ duyệt"). Phím mũi tên, Home, End đổi giữa 3 tab.
  - Nút bánh răng **Cài đặt cộng đồng** cạnh các tab, chỉ chủ thấy.
  - Màn hẹp: nút Duyệt / Từ chối xuống dòng dưới tên, mọi vùng chạm ≥ 44px.
  - Cộng đồng riêng tư hay khác trường: màn chặn như cũ, có thêm số bài viết.
- **Khung đăng bài:** mục "Đăng ở" chọn Bảng tin (công khai) hoặc một cộng đồng đã tham gia; chọn cộng đồng thì hiện "Chỉ thành viên X xem được bài này." và gợi ý `@` chỉ trong cộng đồng đó.
- **Thẻ bài:** bài cộng đồng có chip ổ khóa + tên cộng đồng (link tới cộng đồng). Mở link bài khi chưa tham gia: màn "Bài này chỉ dành cho thành viên X" kèm link tới cộng đồng.
- **Thanh trái:** mục "Cộng đồng" liệt kê cộng đồng đã tham gia, nhãn là mã môn, tên trường hoặc "Sở thích".

## 10. Câu hỏi còn mở

- ~~**Q-F03-01:**~~ Đã xong 24/12: hộp thoại tạo cộng đồng, tab Thành viên, cài đặt cộng đồng.
- ~~**Q-F03-02:**~~ Đã xong: Admin duyệt / từ chối ở trang quản trị cộng đồng (F12, BR-F12-11).
- ~~**Q-F03-03:**~~ Đã xong 24/12: nhóm `/communities/*` có trong `openapi.yaml`.
- **Q-F03-04:** Test API bao phủ AC-F03-01 → 05, 13 → 17, 19 → 21. — *Đề xuất:* viết thêm test cho AC-F03-06, 07, 08, 09. — *Chặn:* không.
- ~~**Q-F03-05:**~~ Chặn thành viên đã xong 24/12 (BR-F03-16); chuyển quyền chủ cộng đồng làm ở [F15](../F15-chuyen-quyen-chu/spec.md).

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 22/12 | Viết bù theo code hiện tại | Trưởng nhóm |
| 24/12 | Bài viết theo cộng đồng chỉ thành viên xem (BR-F03-12, AC-F03-10 → 12), tab Bài viết / Chat | Trưởng nhóm |
| 24/12 | Quản lý thành viên và cài đặt cộng đồng (BR-F03-13 → 15, AC-F03-13 → 18), cập nhật phạm vi theo code, đóng Q-F03-01 → 03 | Trưởng nhóm |
| 24/12 | Xác minh trường (F14): `SCHOOL_ONLY` cần đã xác minh, `UNIVERSITY` chỉ Admin tạo, cộng đồng gắn trường chờ duyệt (sửa BR-F03-01, 02, 06, AC-F03-07) | Trưởng nhóm |
| 24/12 | Chặn / bỏ chặn thành viên (BR-F03-16, AC-F03-19 → 22) | Trưởng nhóm |
| 27/12 | Chuyển quyền chủ cộng đồng: xem F15, đóng Q-F03-05 | Phụ trách F15 |
