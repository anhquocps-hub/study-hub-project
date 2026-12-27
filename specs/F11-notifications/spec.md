# F11 — Thông báo (bản tối thiểu)

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 7) |
| **Ưu tiên** | P2 (mục "Nếu còn thời gian" trong `lotrinh.md`) |
| **Người viết** | Trưởng nhóm (bản ngắn) |
| **Phụ trách** | Trưởng nhóm |
| **Nguồn PRD** | Mục Notification |
| **Phụ thuộc** | F07 (yêu cầu tham gia, lời mời, Space), F09 (kết nối Socket.IO) |

## 1. Mục tiêu

Chủ nhóm biết ngay khi có người xin vào; người xin biết ngay khi được nhận hay bị từ chối, không phải tự vào "Yêu cầu của tôi" để xem. Trong kịch bản demo A, chủ bài thấy chuông nhảy số lúc người kia bấm "Xin tham gia".

## 2. Phạm vi

**Trong phạm vi:** các loại thông báo ở BR-F11-01 (F07, kết bạn, lời mời vào Space, cộng đồng riêng tư), đẩy realtime qua socket sẵn có, chuông trên header với số chưa đọc, danh sách 20 thông báo mới nhất, đánh dấu đã đọc từng cái hoặc tất cả.

**Ngoài phạm vi:** thông báo bình luận / like / mention / tin nhắn, email hoặc push trình duyệt, cài đặt tắt thông báo, trang danh sách đầy đủ (API đã phân trang nhưng FE chỉ hiện trang đầu), xóa thông báo.

## 4. Luật nghiệp vụ

- **BR-F11-01:** Các sự kiện sinh thông báo, người nhận và nơi bấm vào sẽ đến:

  | Loại | Khi nào | Người nhận | Bấm vào |
  |---|---|---|---|
  | `JOIN_REQUEST_CREATED` | Có người gửi yêu cầu tham gia | Chủ bài tuyển | Trang bài viết |
  | `JOIN_REQUEST_ACCEPTED` | Chủ bài chấp nhận | Người xin | Space vừa vào |
  | `JOIN_REQUEST_REJECTED` | Chủ bài từ chối | Người xin | Yêu cầu của tôi |
  | `INVITATION_CREATED` | Chủ bài mời một người | Người được mời | Yêu cầu của tôi |
  | `INVITATION_ACCEPTED` | Người được mời nhận lời | Chủ bài | Space |
  | `FRIEND_REQUEST_CREATED` | Có người gửi lời mời kết bạn | Người được mời | Lời mời kết bạn |
  | `FRIEND_REQUEST_ACCEPTED` | Lời mời kết bạn được chấp nhận | Người gửi | Hồ sơ người kia |
  | `SPACE_INVITE_CREATED` | Được mời vào Space | Người được mời | Yêu cầu của tôi |
  | `SPACE_INVITE_ACCEPTED` | Người được mời vào Space | Người mời | Space |
  | `COMMUNITY_JOIN_REQUESTED` | Có người xin vào cộng đồng riêng tư (F03, BR-F03-13) | Chủ và điều hành viên | Tab Thành viên của cộng đồng |
  | `COMMUNITY_JOIN_APPROVED` | Yêu cầu vào cộng đồng được duyệt | Người xin | Trang cộng đồng |
  | `OWNERSHIP_TRANSFERRED` | Được trao quyền chủ cộng đồng hoặc Space (F15) | Chủ mới | Tab Thành viên của cộng đồng, hoặc Space |

- **BR-F11-02:** Không tự thông báo cho chính mình. Mỗi người chỉ đọc và đánh dấu được thông báo của mình; id của người khác gửi lên bị bỏ qua.
- **BR-F11-03:** Thông báo lưu bản chụp tên nhóm, id bài, id Space và id cộng đồng (`communityId`) lúc tạo, nên vẫn đọc được khi bài đổi tên hay bị xóa.
- **BR-F11-04:** Lưu và đẩy thông báo chạy nền sau khi nghiệp vụ F07 đã thành công. Lỗi thông báo chỉ ghi log, không làm hỏng yêu cầu tham gia.
- **BR-F11-05:** Socket nối lại (mất mạng, đổi tài khoản) thì FE tải lại danh sách để không sót thông báo.

## 7. Tiêu chí nghiệm thu

- **AC-F11-01:** B xin vào bài của A → A thấy chuông tăng số và thông báo mới lên đầu danh sách mà không tải lại trang. A chấp nhận → B nhận `JOIN_REQUEST_ACCEPTED` có `spaceId`.
- **AC-F11-02:** Chuông hiện số chưa đọc (quá 9 thì "9+"). Bấm chuông mở danh sách có người, tên nhóm và thời gian. Danh sách trống thì hiện "Chưa có thông báo nào.". Escape hoặc bấm ra ngoài thì đóng.
- **AC-F11-03:** Từ chối và lời mời cũng sinh đúng loại thông báo cho đúng người. Người thứ ba không thấy thông báo của người khác.
- **AC-F11-04:** Bấm một thông báo thì nó được đánh dấu đã đọc và đi tới nơi theo BR-F11-01. "Đánh dấu đã đọc tất cả" đưa số về 0. `ids` sai định dạng → 400; chưa đăng nhập → 401.

## 8. API

Xem tag F11 trong `specs/api/openapi.yaml`:

- `GET /me/notifications?cursor=&limit=` → `{ items, nextCursor, unreadCount }`
- `POST /me/notifications/read` với `{ ids?: uuid[] }`; bỏ `ids` là đọc tất cả → `{ unreadCount }`
- Socket: sự kiện `NOTIFICATION_CREATED` `{ notification, unreadCount }` gửi vào phòng `user:<id>`

## 10. Thiết kế

- **BE:** bảng `notifications`, gồm `user_id`, `type`, `actor_id`, `data` JSON (postId, spaceId, groupName), `read_at` và chỉ mục `(user_id, created_at)`. `membership.service` gọi `publishEvent`, rồi `notification.service.notify` lưu bản ghi và `emitToUser`. Seed gọi `flushEvents()` để chờ các việc chạy nền xong.
- **FE:** `features/notifications` gồm schema, API thật / mock, hook `useNotifications` và component `NotificationBell` trong `AppLayout`. Socket dùng chung với chat qua `onUserEvent`, còn `setRealtimeUser` kết nối lại khi đổi tài khoản.

## 11. Trạng thái triển khai (tuần 7)

- BE: `src/test/api/notification.api.test.ts` kiểm AC-F11-01, 03, 04.
- FE: `features/notifications/__tests__/NotificationBell.test.tsx` kiểm AC-F11-01, 02, 04.
- E2E: kịch bản A kiểm chuông của A lúc B xin vào, và chuông của B lúc được nhận.

## Lịch sử

- 22/12: bản đầu, triển khai cùng tuần 7.
- 24/12: bổ sung các loại thông báo đã có (kết bạn, lời mời Space) và hai loại cộng đồng mới; thông báo có thêm trường `communityId`. Test: `community-members.api.test.ts`, kịch bản E2E G.
- 27/12: thêm `OWNERSHIP_TRANSFERRED` (F15).
