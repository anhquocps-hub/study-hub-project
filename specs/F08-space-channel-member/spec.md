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

**Ngoài phạm vi:** chuyển quyền Owner; gỡ chặn; mở lại nhóm đã đóng; kênh riêng tư; sắp xếp kênh bằng kéo thả (API có `position` nhưng FE chưa dùng).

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

## 7. Tiêu chí nghiệm thu

- **AC-F08-01:** *Given* Owner mở "Thành viên" *When* bấm "Mời ra" một Member và xác nhận *Then* người đó biến khỏi danh sách; màn chat của họ hiện "Bạn đã bị mời ra khỏi nhóm này".
- **AC-F08-02:** *Given* Member mở menu cài đặt *Then* không có "Quản lý kênh", không có nút quản lý cạnh thành viên; có "Rời nhóm".
- **AC-F08-03:** *Given* Owner tạo kênh tên có dấu *Then* báo lỗi tên; tên hợp lệ thì kênh hiện ở thanh kênh.
- **AC-F08-04:** *Given* Member rời nhóm *Then* về bảng tin, nhóm biến khỏi thanh bên trái.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F08`: `/me/spaces`, `/spaces/{spaceId}` (GET, PATCH), `/close`, `/membership`, `/members`, `/members/{userId}` (PATCH, DELETE), `/members/{userId}/ban`, `/channels` (GET, POST), `/channels/{channelId}` (PATCH, DELETE).

`ChatRoom` có thêm `viewerRole` và `canPost` để FE ẩn / hiện nút theo quyền.

## 9. Giao diện

Nút bánh răng ở đầu danh sách kênh (`SpaceSettings.tsx`): Thành viên, Quản lý kênh (Owner / Moderator), Đóng nhóm (Owner), Rời nhóm (không phải Owner). Thao tác xóa / chặn / rời đều có hộp xác nhận.

## 11. Trạng thái triển khai (tuần 5)

- **BE:** có từ PR #16; tuần 4 thêm trả chỗ cho bài tuyển, tuần 5 thêm thu hồi quyền kênh qua socket và `viewerRole` / `canPost`.
- **FE:** `features/chat/api/space-api.ts` (+ mock), `components/SpaceSettings.tsx`. Test `features/chat/__tests__/SpaceSettings.test.tsx`.
- Thanh bên trái tự tải lại danh sách nhóm khi được nhận vào nhóm (F07) hoặc rời nhóm (`shared/lib/rooms-events.ts`).

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Bản ngắn theo `lotrinh.md`, cùng lúc nối FE | Trưởng nhóm |
