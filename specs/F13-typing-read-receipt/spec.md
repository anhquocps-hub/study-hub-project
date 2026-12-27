# F13 — Đang gõ và Đã xem trong chat

| | |
|---|---|
| **Trạng thái** | Review |
| **Ưu tiên** | P2 |
| **Ước lượng** | 2–3 ngày cho 1 BE + 1 FE |
| **Phụ thuộc** | F09 (chat realtime), F10 (nhắn tin riêng). Đã có: danh sách online / offline (`presence.service.ts`) |

## 1. Mục tiêu

Khi chat trong Space hoặc nhắn tin riêng, người dùng biết người kia **đang gõ** và tin của mình **đã được xem**. Nhờ đó cuộc trò chuyện có cảm giác "sống", không phải hỏi "đọc chưa?".

## 2. Phạm vi

**Trong phạm vi**
- Dòng "An đang gõ…" dưới khung chat, ở kênh Space lẫn tin nhắn riêng.
- Tin nhắn riêng: dưới tin cuối cùng của mình hiện "Đã xem" khi người kia đã đọc tới đó.
- Kênh cộng đồng: chỉ có "đang gõ", không có "đã xem".
- Kênh Space: dưới tin cuối hiện ảnh nhỏ (tối đa 5) của những người đã đọc tới tin đó, kèm "+N".

**Ngoài phạm vi**
- "Đã xem" trong kênh cộng đồng (đông người).
- "Đã xem" cho từng tin riêng lẻ.
- Thời điểm xem chính xác.
- Tắt tính năng đã xem trong cài đặt.
- Thông báo đẩy.

## 3. User story

- **US-F13-01:** Là thành viên nhóm, tôi muốn thấy ai đang gõ, để chờ câu trả lời thay vì gửi tiếp.
- **US-F13-02:** Là người gửi tin riêng, tôi muốn biết bạn đã xem tin chưa.

## 4. Luật nghiệp vụ

- **BR-F13-01:** Ô nhập có chữ thì FE gửi `typing:start`, tối đa 1 lần mỗi 3 giây. Ô trống, gửi tin hoặc rời kênh thì gửi `typing:stop`.
- **BR-F13-02:** Server chỉ chuyển sự kiện gõ cho **người khác** trong cùng phòng kênh, và chỉ khi người gõ đã `channel:join` kênh đó và có quyền **gửi tin** (người xem trước cộng đồng, bạn bè đã hủy kết bạn thì không). Kiểm quyền trong [`realtime.ts`](../../BE/src/services/realtime.ts). Server **không** lưu trạng thái gõ vào DB.
- **BR-F13-03:** FE tự ẩn "đang gõ" sau 6 giây không nhận thêm `typing:start`, phòng khi mất `typing:stop`. Khi người gõ rời kênh hoặc ngắt kết nối, server tự báo ngừng gõ.
- **BR-F13-04:** Nhiều người gõ: "An đang gõ…", "An và Bình đang gõ…", "3 người đang gõ…".
- **BR-F13-05:** Mỗi người có một mốc "đọc tới" theo từng kênh. Mốc này cập nhật khi người đó mở kênh hoặc nhận tin mới lúc đang mở kênh và tab đang hiển thị (`document.visibilityState === 'visible'`). Mốc chỉ tăng, không lùi. Mốc là **tin cuối đã hiện** ở máy người đọc, không phải giờ gọi API, để tin tới cùng lúc không bị tính nhầm là đã đọc.
- **BR-F13-06:** Tin nhắn riêng đã có sẵn `readAtA` / `readAtB` trên `DirectConversation` ([`direct.service.ts`](../../BE/src/services/direct.service.ts)). Dùng lại: mốc là `createdAt` của tin đọc tới, phát sự kiện realtime khi đổi.
- **BR-F13-07:** Chỉ thành viên ACTIVE của Space mới được tính vào danh sách đã xem. Người bị mời ra hoặc bị chặn thì biến mất khỏi danh sách ngay, không cần tải lại.
- **BR-F13-08:** Danh sách đã xem không tính chính mình và người gửi tin cuối. Trên 20 người thì chỉ hiện số: "Đã xem 37".

## 5. Dữ liệu

| Dữ liệu | Ghi chú |
|---|---|
| Mốc đọc của kênh Space | Mới: bảng `channel_reads (channel_id, user_id, last_read_message_id, last_read_seq, read_at)`, khóa chính `(channel_id, user_id)`. Migration Prisma mới |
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
| Socket gửi xuống | `CHANNEL_READ` `{ channelId, user: { id, fullName, avatarUrl }, messageId }` | Báo cho phòng kênh khi mốc đọc đổi. `messageId = null`: người này không còn trong nhóm, `user` chỉ có `id` |
| HTTP | `GET /channels/{channelId}/reads` | Danh sách mốc đọc lúc mở kênh |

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

Không còn câu hỏi mở. Các quyết định:

| Mã | Câu hỏi | Quyết định |
|---|---|---|
| Q-F13-01 | Kênh đông có nên ẩn danh sách đã xem không? | Trên 20 người chỉ hiện số "Đã xem 37" (BR-F13-08) |
| Q-F13-02 | Kênh cộng đồng có áp dụng không? | Có "đang gõ", không có "đã xem" |
| Q-F13-03 | Ai được báo "đang gõ"? | Người có quyền gửi tin, không phải mọi người xem được kênh (BR-F13-02) |

## Lịch sử

| Ngày | Thay đổi |
|---|---|
| 24/12/2026 | Bản nháp |
| 27/12/2026 | Chốt Q-F13-01 → 03, thêm BR-F13-08, làm rõ mốc đọc và sự kiện `CHANNEL_READ` |
