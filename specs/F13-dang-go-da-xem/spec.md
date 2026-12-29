# F13 — Đang gõ và Đã xem trong chat

| | |
|---|---|
| **Trạng thái** | Đã triển khai (29/12) |
| **Ưu tiên** | P2 |
| **Ước lượng** | 2–3 ngày cho 1 BE + 1 FE |
| **Phụ thuộc** | F09 (chat realtime), F10 (nhắn tin riêng). Đã có: danh sách online / offline (`presence.service.ts`) |

## 1. Mục tiêu

Khi chat trong Space hoặc nhắn tin riêng, người dùng biết người kia **đang gõ** và tin của mình **đã được xem**. Nhờ đó cuộc trò chuyện có cảm giác "sống", không phải hỏi "đọc chưa?".

## 2. Phạm vi

**Trong phạm vi**
- Dòng "An đang gõ…" dưới khung chat, ở kênh Space, kênh cộng đồng và tin nhắn riêng.
- Tin nhắn riêng: dưới tin cuối cùng của mình hiện "Đã xem" khi người kia đã đọc tới đó.
- Kênh Space: dưới tin cuối hiện ảnh nhỏ (tối đa 5) của những người đã đọc tới tin đó, kèm "+N".

**Ngoài phạm vi**
- "Đã xem" cho từng tin riêng lẻ.
- Thời điểm xem chính xác.
- Tắt tính năng đã xem trong cài đặt.
- Thông báo đẩy.

## 3. User story

- **US-F13-01:** Là thành viên nhóm, tôi muốn thấy ai đang gõ, để chờ câu trả lời thay vì gửi tiếp.
- **US-F13-02:** Là người gửi tin riêng, tôi muốn biết bạn đã xem tin chưa.

## 4. Luật nghiệp vụ

- **BR-F13-01:** Ô nhập có chữ thì FE gửi `typing:start`, tối đa 1 lần mỗi 3 giây. Ô trống, gửi tin hoặc rời kênh thì gửi `typing:stop`.
- **BR-F13-02:** Server chỉ chuyển sự kiện gõ cho **người khác** trong cùng phòng kênh, và chỉ khi người gửi có quyền xem kênh. Kiểm quyền giống `channel:join` trong [`realtime.ts`](../../BE/src/services/realtime.ts). Riêng kênh cộng đồng cần quyền **gửi tin**, vì người chưa tham gia cũng xem trước được kênh. Server **không** lưu trạng thái gõ vào DB.
- **BR-F13-03:** FE tự ẩn "đang gõ" sau 6 giây không nhận thêm `typing:start`, phòng khi mất `typing:stop`. Khi người gõ đóng tab hoặc ngắt kết nối, server tự phát thôi gõ.
- **BR-F13-04:** Nhiều người gõ: "An đang gõ…", "An và Bình đang gõ…", "3 người đang gõ…".
- **BR-F13-05:** Mỗi người có một mốc "đọc tới" theo từng kênh. Mốc này cập nhật khi người đó mở kênh hoặc nhận tin mới lúc đang mở kênh và tab đang hiển thị (`document.visibilityState === 'visible'`). Mốc chỉ tăng, không lùi.
- **BR-F13-06:** Tin nhắn riêng đã có sẵn `readAtA` / `readAtB` trên `DirectConversation` ([`direct.service.ts`](../../BE/src/services/direct.service.ts)). Dùng lại, chỉ cần phát sự kiện realtime khi đổi.
- **BR-F13-07:** Chỉ thành viên ACTIVE của Space mới được tính vào danh sách đã xem. Người bị mời ra hoặc bị chặn thì biến mất khỏi danh sách.

## 5. Dữ liệu

| Dữ liệu | Ghi chú |
|---|---|
| Mốc đọc của kênh Space | Mới: bảng `channel_reads (channel_id, user_id, last_read_message_id, read_at)`, khóa chính `(channel_id, user_id)`. Migration Prisma mới |
| Mốc đọc tin nhắn riêng | Đã có: `read_at_a`, `read_at_b` |

## 6. Luồng chính

1. An và Bình cùng mở kênh `#general`. An gõ, Bình thấy "An đang gõ…".
2. An gửi tin, dòng "đang gõ" biến mất. Bình đang mở kênh nên mốc đọc của Bình nhảy tới tin đó. An thấy ảnh của Bình dưới tin.
3. Ở tin nhắn riêng: An gửi, Bình chưa mở. Bình mở cuộc trò chuyện → An thấy "Đã xem" ngay, không cần tải lại.

## 7. Tiêu chí nghiệm thu

- **AC-F13-01:** *Given* A và B cùng mở một kênh *When* A gõ *Then* B thấy "A đang gõ…" trong 1 giây; A không thấy chính mình.
- **AC-F13-02:** *Given* B đang thấy "A đang gõ…" *When* A xóa hết chữ, gửi tin, hoặc đóng tab *Then* dòng đó biến mất. Trường hợp đóng tab biến mất chậm nhất sau 6 giây.
- **AC-F13-03:** *Given* C không phải thành viên *When* C gửi `typing:start` cho kênh đó qua socket *Then* không ai nhận được, và ack trả lỗi.
- **AC-F13-04:** *Given* A gửi tin riêng cho B *When* B mở cuộc trò chuyện *Then* A thấy "Đã xem" dưới tin cuối, không cần tải lại.
- **AC-F13-05:** *Given* kênh có A, B, C *When* B đọc tới tin cuối, C chưa đọc *Then* dưới tin cuối chỉ có ảnh của B. C mở kênh thì có thêm ảnh C.
- **AC-F13-06:** *Given* B đang mở kênh nhưng ở tab khác *When* có tin mới *Then* mốc đọc của B **không** đổi, cho tới khi B quay lại tab.
- **AC-F13-07:** E2E: mở rộng kịch bản A (hoặc viết kịch bản I) với đang gõ và đã xem giữa 2 cửa sổ.

## 8. API và sự kiện realtime

| Loại | Tên | Mục đích |
|---|---|---|
| Socket gửi lên | `typing:start` / `typing:stop` `{ channelId }` | Báo đang gõ (ack lỗi nếu không có quyền) |
| Socket gửi xuống | `TYPING` `{ channelId, userId, fullName, typing: boolean }` | Gửi cho phòng kênh, trừ người gõ |
| HTTP | `POST /channels/{channelId}/read` `{ messageId }` | Cập nhật mốc đọc (chỉ tăng) |
| Socket gửi xuống | `CHANNEL_READ` `{ channelId, userId, messageId }` | Báo cho phòng kênh khi mốc đọc đổi |
| HTTP | `GET /channels/{channelId}/reads` | Danh sách mốc đọc lúc mở kênh |
| HTTP | `otherReadAt` trong `GET /me/conversations` và `GET /me/conversations/{id}` | Tin nhắn riêng: lần cuối người kia đọc |
| Socket gửi xuống | `DIRECT_READ` `{ conversationId, userId, readAt }` | Tin nhắn riêng: báo cho cả hai người khi một bên đọc tới tin mới |

Ghi các mục trên vào [`openapi.yaml`](../api/openapi.yaml), tag `F13`. Sự kiện socket mô tả trong spec F09.

## 9. Giao diện

- "đang gõ": một dòng chữ nhỏ màu `--color-text-muted` ngay trên ô nhập, có 3 chấm động. Tắt hiệu ứng khi `prefers-reduced-motion`. Dòng này có chiều cao cố định để khung chat không giật.
- "Đã xem" / ảnh người đã xem: căn phải dưới tin cuối. Ảnh nhỏ 16px, có `title` là tên người.
- Thêm `aria-live="polite"` cho dòng "đang gõ" để trình đọc màn hình đọc được.

## 10. Chia việc gợi ý

| Người | Việc |
|---|---|
| BE | Migration `channel_reads`; route `read` / `reads`; sự kiện socket `typing:*`, `TYPING`, `CHANNEL_READ`; test API và test socket |
| FE | Hook `useTyping(channelId)`, `useReadReceipts(channelId)`; hiển thị ở `ChatRoomPage` và `DirectChat`; test component |
| Test | Kịch bản E2E 2 cửa sổ (AC-F13-07) |

## 11. Câu hỏi còn mở

- **Q-F13-01:** Kênh đông (trên 50 người) có nên ẩn danh sách đã xem cho đỡ rối không? — *Đề xuất:* chỉ hiện số "Đã xem 37" khi trên 20 người. — *Chặn:* không. — Đã làm theo đề xuất.
- **Q-F13-02:** Kênh của cộng đồng có làm "đang gõ" và "đã xem" không? Mục 2 chỉ nói kênh Space và tin nhắn riêng, nhưng cộng đồng dùng chung khung chat và chung API kênh. — *Quyết định (29/12, trưởng nhóm):* làm "đang gõ" cho cộng đồng, chỉ người có quyền gửi tin mới phát được (BR-F13-02). Không làm "đã xem" vì cộng đồng quá đông.
- **Q-F13-03:** BR-F13-02 cho gửi sự kiện gõ khi có quyền **xem** kênh. Space đã đóng hoặc hai người đã hủy kết bạn thì vẫn xem được nhưng không gửi tin được. — *Quyết định (27/12, Huy Tuấn):* giữ BR-F13-02, kiểm tra quyền xem như `channel:join`. FE ẩn ô nhập khi không gửi được nên người dùng bình thường không phát sự kiện gõ.
- **Q-F13-04:** Tin nhắn riêng: A cần biết mốc đọc của B, cả sau khi F5, nhưng API cuộc trò chuyện hiện chỉ trả `unread` của chính người xem. Mốc đang có là thời gian (`readAtA` / `readAtB`), không phải mã tin như `CHANNEL_READ`. — *Quyết định (29/12, trưởng nhóm):* thêm trường `otherReadAt` vào cuộc trò chuyện, và phát sự kiện riêng `DIRECT_READ` `{ conversationId, userId, readAt }` cho cả hai người. Hai API `read` / `reads` của kênh chỉ dùng cho kênh Space.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 24/12/2026 | Tạo bản nháp (việc giao nhóm) | Trưởng nhóm |
| 27/12/2026 | Đưa spec vào repo, thêm câu hỏi Q-F13-02 đến Q-F13-04 sau khi đối chiếu với code | Huy Tuấn |
| 27/12/2026 | Khai báo API "đã xem" và sự kiện "đang gõ" trong `openapi.yaml` theo đề xuất ở Q-F13-02 và Q-F13-04 (chờ nhóm chốt); chốt Q-F13-03 | Huy Tuấn |
| 27/12/2026 | BE: bảng `channel_reads`, API `read` / `reads`, `otherReadAt`, sự kiện `CHANNEL_READ`, `DIRECT_READ`, `typing:*`, `TYPING`; test `read-typing.api.test.ts`. sau đó FE (`useTyping`, `useReadReceipts`, `ChatWorkspace`, `DirectChat`, `MessagesPage`), test `TypingAndRead.test.tsx` và E2E trong kịch bản A | Huy Tuấn |
| 28/12/2026 | Thêm "đang gõ" ở kênh cộng đồng (cần quyền gửi tin); server tự phát thôi gõ khi ngắt kết nối | Như Quỳnh |
| 29/12/2026 | Chốt Q-F13-02 và Q-F13-04; đã merge vào `dev` (#52, gồm #54) | Trưởng nhóm |
