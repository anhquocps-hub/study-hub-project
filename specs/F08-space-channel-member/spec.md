# F08 — Space, kênh và thành viên

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 5) |
| **Ưu tiên** | P0 (rời nhóm, mời ra); P1 (kênh, vai trò, chặn, đóng nhóm) |
| **Người viết** | Trưởng nhóm (bản ngắn theo `lotrinh.md`; BE có từ PR #16) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục 22, 23 |
| **Phụ thuộc** | F07 (Space tạo khi nhận thành viên đầu tiên). F09 (thu hồi quyền kênh qua socket) |

## 1. Mục tiêu

Sau khi nhóm hình thành (F07), chủ nhóm quản lý kênh và thành viên ngay trong Space; thành viên tự rời được. Đây là bản ngắn: luật nằm trong `BE/src/policies/group.policy.ts` (có unit test) và được mô tả lại ở đây.

## 2. Phạm vi

**Trong phạm vi:** xem thành viên; đổi vai trò Member ↔ Moderator; mời ra (kick); chặn (ban); rời nhóm; tạo, đổi tên, xóa kênh; đóng nhóm.

**Trong phạm vi (mở rộng 24/12):** tự tạo Space không cần bài tuyển; mời bạn bè; link mời; trang `/spaces`.

**Ngoài phạm vi:** chuyển quyền Owner (làm ở [F15](../F15-chuyen-quyen-chu/spec.md)); gỡ chặn; mở lại nhóm đã đóng; kênh riêng tư; sắp xếp kênh bằng kéo thả (API có `position` nhưng FE chưa dùng).

## 4. Luật nghiệp vụ

- **BR-F08-01:** Quyền theo vai trò (`group.policy.ts`):

  | Thao tác | Owner | Moderator | Member |
  |---|---|---|---|
  | Tạo / đổi tên kênh | ✓ | ✓ | |
  | Xóa kênh | ✓ | kênh do mình tạo | |
  | Mời ra | ✓ | ✓ | |
  | Chặn, đổi vai trò, đóng nhóm, sửa tên nhóm | ✓ | | |
  | Xóa tin của người khác (F09) | ✓ | ✓ | |

- **BR-F08-02:** Mời ra, chặn, đổi vai trò chỉ áp dụng với người **cấp thấp hơn** mình.
- **BR-F08-03:** Kênh `general` (mặc định) không xóa được. Tên kênh 2–32 ký tự: chữ thường không dấu, số, dấu gạch ngang; không trùng trong Space.
- **BR-F08-04:** Owner không rời nhóm được; muốn kết thúc thì đóng nhóm.
- **BR-F08-05:** Mời ra, chặn, rời nhóm: trả lại chỗ cho bài tuyển (bài `FULL` về `RECRUITING`, Q-F07-03) và người đó mất quyền xem kênh ngay (`CHANNEL_ACCESS_REVOKED`, BR-F09-05). Người bị chặn không xin vào / được mời lại (BR-F07-13).
- **BR-F08-06:** Đóng nhóm: mọi kênh chỉ còn đọc (BR-F09-02), bài tuyển chuyển `CLOSED`, không mở lại được.
- **BR-F08-07:** Ai cũng tự tạo được Space (không gắn bài tuyển), tối đa **10** Space tự tạo còn mở mỗi người. Người tạo là Owner, có sẵn kênh `#general`.
- **BR-F08-08:** Owner / Moderator mời được **bạn bè** vào Space; người được mời nhận / từ chối ở "Lời mời & yêu cầu" (thông báo `SPACE_INVITE_CREATED`, người mời nhận `SPACE_INVITE_ACCEPTED` khi được nhận). Người bị chặn không mời được; Space đóng không mời được.
- **BR-F08-09:** Owner / Moderator tạo **link mời** (hết hạn 1 ngày / 7 ngày / không hết hạn; giới hạn lượt hoặc không) và thu hồi được. Ai có link và đã đăng nhập đều vào được, không cần là bạn bè. Thành viên mở lại link không tốn lượt. Người bị chặn không vào được.
- **BR-F08-10:** Mời và link mời chặn ở **50** thành viên mỗi Space (tính cả lời mời đang chờ khi mời). Người vào bằng lời mời Space hoặc link **không chiếm chỗ** của bài tuyển: `acceptedCount` / `maxMembers` (BR-F05-04) chỉ đếm người vào qua bài tuyển (`SpaceMember.joinedVia = RECRUITMENT`).

## 7. Tiêu chí nghiệm thu

- **AC-F08-01:** *Given* Owner mở "Thành viên" *When* bấm "Mời ra" một Member và xác nhận *Then* người đó biến khỏi danh sách; màn chat của họ hiện "Bạn đã bị mời ra khỏi nhóm này".
- **AC-F08-02:** *Given* Member mở menu cài đặt *Then* không có "Quản lý kênh", không có nút quản lý cạnh thành viên; có "Rời nhóm".
- **AC-F08-03:** *Given* Owner tạo kênh tên có dấu *Then* báo lỗi tên; tên hợp lệ thì kênh hiện ở thanh kênh.
- **AC-F08-04:** *Given* Member rời nhóm *Then* về bảng tin, nhóm biến khỏi thanh bên trái.

- **AC-F08-05:** *Given* người dùng bấm "+" cạnh "Không gian nhóm" *When* nhập tên hợp lệ và tạo *Then* vào thẳng nhóm mới, nhóm hiện ở thanh bên và ở `/spaces` với nhãn "Tự tạo".
- **AC-F08-06:** *Given* Owner mời một người bạn *When* người đó bấm "Vào nhóm" ở "Lời mời & yêu cầu" *Then* họ thành Member; người không phải bạn bè không hiện trong danh sách mời.
- **AC-F08-07:** *Given* link mời còn hạn *When* người khác mở `/join/<mã>` và bấm "Tham gia nhóm" *Then* họ vào nhóm; link đã thu hồi / hết hạn / hết lượt thì trang nói rõ lý do và không có nút tham gia.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F08`: `/me/spaces`, `/spaces/{spaceId}` (GET, PATCH), `/close`, `/membership`, `/members`, `/members/{userId}` (PATCH, DELETE), `/members/{userId}/ban`, `/channels` (GET, POST), `/channels/{channelId}` (PATCH, DELETE).

Mở rộng: `POST /spaces`, `/me/spaces/overview`, `/spaces/{spaceId}/invite-candidates`, `/spaces/{spaceId}/invites`, `/me/space-invites`, `/space-invites/{inviteId}/accept|decline`, `/spaces/{spaceId}/invite-links`, `/invite-links/{linkId}`, `/invites/{code}`, `/invites/{code}/join`.

`ChatRoom` có thêm `viewerRole` và `canPost` để FE ẩn / hiện nút theo quyền.

## 9. Giao diện

Nút bánh răng ở đầu danh sách kênh (`SpaceSettings.tsx`): Thành viên, Quản lý kênh (Owner / Moderator), Đóng nhóm (Owner), Rời nhóm (không phải Owner). Thao tác xóa / chặn / rời đều có hộp xác nhận. "Mời thành viên" (Owner / Moderator) mở hộp thoại hai tab: Bạn bè (chọn nhiều, tìm theo tên) và Link mời (tạo, sao chép, thu hồi).

Nút "+" cạnh "Không gian nhóm" ở thanh bên mở "Tạo không gian nhóm"; "Xem tất cả nhóm" mở `/spaces` (tab Đang hoạt động / Đã đóng, thẻ nhóm có số thành viên, số người online, tin gần nhất). `/join/:code` xem trước nhóm rồi tham gia; khách được đưa qua đăng nhập rồi quay lại.

## 11. Trạng thái triển khai (tuần 5)

- **BE:** có từ PR #16; tuần 4 thêm trả chỗ cho bài tuyển, tuần 5 thêm thu hồi quyền kênh qua socket và `viewerRole` / `canPost`.
- **FE:** `features/chat/api/space-api.ts` (+ mock), `components/SpaceSettings.tsx`. Test `features/chat/__tests__/SpaceSettings.test.tsx`.
- Thanh bên trái tự tải lại danh sách nhóm khi được nhận vào nhóm (F07) hoặc rời nhóm (`shared/lib/rooms-events.ts`).

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Bản ngắn theo `lotrinh.md`, cùng lúc nối FE | Trưởng nhóm |
| 24/12/2026 | Tự tạo Space, mời bạn bè, link mời, trang `/spaces` (BR-F08-07..10, AC-F08-05..07). Test: `BE/src/test/api/space-invite.api.test.ts`, `FE/src/features/chat/__tests__/SpaceInvites.test.tsx`, e2e kịch bản D | Trưởng nhóm |
