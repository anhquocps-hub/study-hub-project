# F09 — Realtime Chat

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 5) |
| **Ưu tiên** | P0 (Realtime text chat không được cắt) |
| **Người viết** | Trưởng nhóm (bản nháp đầu từ PRD và FE hiện có) |
| **Phụ trách** | BE: BE3 · FE: FE3 · Test: Tester |
| **Nguồn PRD** | Mục 7.2, 24, 43, 44 (Reliability), 45 |
| **Phụ thuộc** | F08 (Space, Channel, vai trò thành viên trong PR #16). F03 (kênh chat của community). F04 (`/uploads` cho ảnh và file) |

## 1. Mục tiêu

Sau khi nhóm hình thành (F07), thành viên trò chuyện ngay trong các kênh của Space mà không phải chuyển sang Messenger hay Discord. Đây là bước cuối của cả hai kịch bản A và B: **"A và B chat realtime"**.

FE đã có giao diện workspace chat và hook `useChat` chạy mock (`FE/src/features/chat`). Spec này định nghĩa API thật, sự kiện realtime và các yêu cầu về độ tin cậy.

## 2. Phạm vi

**Trong phạm vi**
- Gửi, nhận tin nhắn realtime trong kênh của Space và kênh của community.
- Tin nhắn có text, emoji (ký tự Unicode), Markdown cơ bản, ảnh, file, trả lời một tin khác.
- Sửa, xóa tin nhắn của mình. Owner / Moderator xóa tin của người khác.
- Tải lịch sử khi cuộn lên. Tin nhắn còn sau khi F5.
- Tự kết nối lại khi mất mạng, không mất và không lặp tin.
- Quyền đọc và gửi theo tư cách thành viên.

**Ngoài phạm vi**
- Đang nhập (typing), online / offline, đã xem: xem F13 (P2–P3, cắt đầu tiên).
- Tin nhắn 1-1: xem F10 (dùng lại hạ tầng của F09).
- Thả cảm xúc lên tin nhắn, ghim tin, tìm trong kênh, đếm tin chưa đọc.
- Tạo, sửa, xóa kênh và quản lý thành viên: xem F08.
- Voice / video call (ngoài MVP).

## 3. User story

- **US-F09-01:** Là thành viên nhóm, tôi muốn gửi tin và thấy tin của bạn khác hiện ngay không cần tải lại, để trao đổi như chat thật.
- **US-F09-02:** Là thành viên, tôi muốn gửi ảnh, file và trả lời đúng tin nhắn nào đó, để thảo luận rõ ràng.
- **US-F09-03:** Là thành viên, tôi muốn sửa hoặc xóa tin mình gửi nhầm.
- **US-F09-04:** Là owner hoặc moderator, tôi muốn xóa tin vi phạm của người khác.
- **US-F09-05:** Là người dùng có mạng chập chờn, tôi muốn tin không bị mất hay gửi trùng khi mạng có lại.

## 4. Luật nghiệp vụ

**Quyền**
- **BR-F09-01:** Quyền **đọc** kênh:
  - Kênh của Space: thành viên `ACTIVE` của Space.
  - Kênh của community: theo `canReadChat` của F03 (PR #16):
    - Thành viên đọc được.
    - Người chưa tham gia community `PUBLIC`, hoặc `SCHOOL_ONLY` cùng trường, được xem trước.
    - Community `PRIVATE`: chỉ thành viên.

  Không có quyền thì nhận 404.
- **BR-F09-02:** Quyền **gửi** tin: chỉ thành viên `ACTIVE`. Người xem trước community chỉ đọc. Space đã đóng (`CLOSED`): mọi người chỉ đọc.
- **BR-F09-03:** Người gửi sửa được tin của mình, không giới hạn thời gian, trừ khi kênh đã chỉ đọc (BR-F09-02). Tin đã sửa hiện "đã chỉnh sửa".
- **BR-F09-04:** Xóa tin:
  - Người gửi xóa được tin của mình.
  - Owner và Moderator xóa được tin của người khác (`message.deleteOthers` trong `group.policy.ts` của PR #16).
  - Xóa là xóa mềm: tin vẫn giữ chỗ với nội dung "Tin nhắn đã bị xóa", đính kèm ẩn đi, các tin trả lời nó vẫn còn.
- **BR-F09-05:** Khi một user bị kick, bị ban hoặc rời Space (F08), server ngắt user đó khỏi các kênh của Space ngay lập tức. Từ đó user không nhận thêm tin và không đọc được lịch sử.

**Nội dung**
- **BR-F09-06:** Nội dung 0–4000 ký tự, sau khi bỏ khoảng trắng đầu cuối. Được để trống chỉ khi có đính kèm. Tối đa 5 đính kèm mỗi tin, cùng giới hạn loại và dung lượng như BR-F04-04, upload trước qua `/uploads`.
- **BR-F09-07:** Hỗ trợ Markdown cơ bản: in đậm, in nghiêng, gạch ngang, code trong dòng, khối code, link. Không render HTML thô. FE phải làm sạch đầu ra trước khi hiển thị (constitution mục 4).
- **BR-F09-08:** Trả lời: `replyToId` phải là một tin trong **cùng kênh**. Tin trả lời hiện trích đoạn tin gốc (tối đa 100 ký tự); tin gốc đã xóa thì trích đoạn là "Tin nhắn đã bị xóa".

**Độ tin cậy**
- **BR-F09-09:** Gửi tin qua REST `POST /channels/{channelId}/messages`, **không** gửi qua socket. Socket chỉ để server đẩy sự kiện xuống. Như vậy chỉ có một đường ghi dữ liệu, dễ kiểm tra quyền và dễ test.
- **BR-F09-10:** Mỗi tin có `clientId` do FE tạo (UUID) khi bấm gửi. Server bảo đảm duy nhất theo (người gửi, `clientId`): gửi lại cùng `clientId` (do mạng lỗi, bấm lại) trả về đúng tin đã lưu, không tạo tin mới.
- **BR-F09-11:** Tin được lưu xong mới phát sự kiện realtime. Thứ tự tin trong kênh theo thời điểm server lưu.
- **BR-F09-12:** Khi kết nối lại sau khi mất mạng, FE lấy các tin bị lỡ bằng `GET /channels/{channelId}/messages?after={id tin mới nhất đang có}`. Gộp với tin đang hiển thị theo `id`, nên không có tin nào hiện hai lần.
- **BR-F09-13:** Lịch sử tải theo trang, 30 tin mỗi trang, mới nhất trước, bằng `before`. Mở kênh thì tải trang mới nhất và cuộn xuống cuối.
- **BR-F09-14:** Giới hạn tốc độ: một user gửi tối đa 10 tin trong 10 giây trên toàn hệ thống. Vượt thì nhận 429 và FE báo "Bạn gửi quá nhanh, thử lại sau giây lát".

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Nội dung `content` | Có, trừ khi có đính kèm | 0–4000 ký tự | BR-F09-06, BR-F09-07 |
| Mã phía client `clientId` | Có | UUID | BR-F09-10 |
| Trả lời `replyToId` | Không | tin cùng kênh | BR-F09-08 |
| Đính kèm `attachmentIds` | Không | ≤ 5, từ `/uploads` | |

## 6. Luồng chính

**Gửi và nhận (kịch bản A, B)**
1. A mở Space "Expense Tracker", kênh `#general`.
   - FE tải 30 tin mới nhất.
   - FE kết nối socket (nếu chưa) và gửi `channel:join`.
2. A gõ tin, bấm gửi.
   - FE hiện tin ngay với trạng thái "đang gửi".
   - FE gọi `POST /channels/{id}/messages` kèm `clientId`.
3. Server kiểm tra quyền, lưu tin, trả tin đã lưu cho A, rồi phát `MESSAGE_CREATED` tới mọi người trong kênh.
4. FE của A thay tin "đang gửi" bằng tin thật (khớp theo `clientId`). FE của B nhận sự kiện và thêm tin vào cuối kênh.

**Mất mạng**
1. Mạng của B mất 30 giây. Socket tự kết nối lại theo khoảng chờ tăng dần.
2. Kết nối lại xong, FE của B tham gia lại các kênh đang mở, gọi `?after=` để lấy tin bị lỡ, gộp theo `id`.
3. Tin B gửi trong lúc mất mạng hiện "Gửi thất bại — Thử lại". Bấm thử lại thì gửi lại **cùng** `clientId`.

## 7. Tiêu chí nghiệm thu

**Gửi, nhận, lưu trữ**
- **AC-F09-01:** *Given* A và B là thành viên Space, mở `#general` trên hai trình duyệt *When* A gửi "Xin chào" *Then* B thấy tin trong vòng 1 giây mà không tải lại trang.
- **AC-F09-02:** *Given* đã gửi vài tin *When* A và B F5 *Then* các tin vẫn hiện đúng thứ tự.
- **AC-F09-03:** *Given* A gửi tin với `clientId = X` *When* gửi lại đúng request đó (mô phỏng mạng lỗi) *Then* lần 2 trả về cùng `id` tin, kênh chỉ có 1 tin, B chỉ nhận 1 sự kiện.
- **AC-F09-04:** *Given* B mất kết nối socket trong lúc A gửi 3 tin *When* B kết nối lại *Then* B thấy đủ 3 tin, không tin nào bị lặp.
- **AC-F09-05:** *Given* kênh có 75 tin *When* mở kênh rồi cuộn lên tới đầu *Then* tải 3 trang (30, 30, 15), tin không trùng, thứ tự đúng.
- **AC-F09-06:** *Given* gửi tin rỗng không có đính kèm, hoặc nội dung 4001 ký tự *When* gửi *Then* nhận 400. *Given* tin chỉ có 1 ảnh, nội dung rỗng *When* gửi *Then* thành công.
- **AC-F09-07:** *Given* tin có `replyToId` của tin ở kênh khác *When* gửi *Then* nhận 400 với lỗi ở `replyToId`.

**Quyền**
- **AC-F09-08:** *Given* C không phải thành viên Space *When* C đọc lịch sử, gửi tin, hoặc `channel:join` kênh của Space *Then* REST nhận 404, socket trả lỗi qua ack, C không nhận sự kiện nào của kênh.
- **AC-F09-09:** *Given* D chưa tham gia community `PUBLIC` *When* D đọc kênh của community *Then* đọc được; D gửi tin thì nhận 403.
- **AC-F09-10:** *Given* Space đã `CLOSED` *When* thành viên gửi, sửa tin *Then* nhận 403; đọc lịch sử vẫn được.
- **AC-F09-11:** *Given* B đang mở kênh *When* owner kick B (F08) *Then* B không nhận thêm sự kiện của kênh, gọi lịch sử nhận 404.

**Sửa, xóa**
- **AC-F09-12:** *Given* A gửi tin *When* A sửa nội dung *Then* B thấy nội dung mới kèm "đã chỉnh sửa" qua sự kiện `MESSAGE_UPDATED`, không cần tải lại.
- **AC-F09-13:** *Given* tin của A *When* B (Member) sửa hoặc xóa *Then* nhận 403.
- **AC-F09-14:** *Given* tin của B *When* Moderator xóa *Then* mọi người thấy "Tin nhắn đã bị xóa" qua sự kiện `MESSAGE_DELETED`, đính kèm ẩn, các tin trả lời nó hiện trích đoạn "Tin nhắn đã bị xóa".

**An toàn**
- **AC-F09-15:** *Given* tin có nội dung `<img src=x onerror=alert(1)>` và `[bấm](javascript:alert(1))` *When* hiển thị *Then* không chạy script nào; thẻ HTML hiện dạng chữ, link `javascript:` không bấm được.
- **AC-F09-16:** *Given* một user gửi 11 tin trong 10 giây *Then* tin thứ 11 nhận 429.
- **AC-F09-17:** *Given* access token hết hạn khi đang kết nối socket *When* server ngắt với lỗi `AUTH_EXPIRED` *Then* FE tự refresh token rồi kết nối lại, người dùng không phải đăng nhập lại.

**End-to-end**
- **AC-F09-18:** Kịch bản A và B từ "Space được tạo" đến "chat realtime" chạy được trên 2 trình duyệt với BE thật (Tester).

## 8. API và sự kiện realtime

### 8.1. REST

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F09`:

| Method | Path | Mục đích |
|---|---|---|
| GET | `/channels/{channelId}/messages` | Lịch sử: `before` (cuộn lên) hoặc `after` (lấy tin bị lỡ), `limit` mặc định 30 |
| POST | `/channels/{channelId}/messages` | Gửi tin (BR-F09-09, BR-F09-10) |
| PATCH | `/messages/{messageId}` | Người gửi sửa |
| DELETE | `/messages/{messageId}` | Người gửi, Owner hoặc Moderator xóa |

### 8.2. Socket

Thư viện: **Socket.IO** (chốt Q-F09-01).
- **Đường dẫn:** `/socket.io` trên cùng server BE.
- **Xác thực:** khi bắt tay kết nối, bằng cookie `accessToken`. Token sai hoặc hết hạn thì server từ chối với lỗi `AUTH_EXPIRED`.
- **Payload:** mọi `message` trong sự kiện dùng đúng schema `Message` của `openapi.yaml`.

**Client gửi lên** (luôn có ack `{ ok: true }` hoặc `{ ok: false, error: { message, code } }`):

| Sự kiện | Payload | Ý nghĩa |
|---|---|---|
| `channel:join` | `{ channelId }` | Bắt đầu nhận sự kiện của kênh. Server kiểm tra quyền đọc (BR-F09-01) |
| `channel:leave` | `{ channelId }` | Ngừng nhận sự kiện của kênh |
| `typing:start` / `typing:stop` | `{ channelId }` | F13: báo đang gõ / thôi gõ. Kiểm tra quyền như `channel:join`, tối đa 20 lần / 10 giây mỗi người, không ghi database. Kênh cộng đồng cần quyền gửi tin |

**Server đẩy xuống** (tới mọi kết nối đã `channel:join` kênh đó):

| Sự kiện | Payload | Khi nào | PRD mục 24 |
|---|---|---|---|
| `MESSAGE_CREATED` | `{ message }` | Tin mới được lưu | MESSAGE_SENT, MESSAGE_RECEIVED |
| `MESSAGE_UPDATED` | `{ message }` | Tin được sửa | MESSAGE_EDITED |
| `MESSAGE_DELETED` | `{ channelId, messageId }` | Tin bị xóa | MESSAGE_DELETED |
| `CHANNEL_ACCESS_REVOKED` | `{ channelId, reason: "KICKED" \| "BANNED" \| "LEFT" \| "CHANNEL_DELETED" }` | User mất quyền đọc kênh (BR-F09-05) | — |
| `TYPING` | `{ channelId, userId, fullName, typing }` | F13: có người gõ / thôi gõ. Không gửi cho chính người gõ | TYPING_START, TYPING_STOP |
| `CHANNEL_READ` | `{ channelId, userId, messageId }` | F13: mốc đã đọc của một người trong kênh Space tăng | — |

PRD tách `MESSAGE_SENT` (phía người gửi) và `MESSAGE_RECEIVED` (phía người nhận). Ở đây người gửi đã có tin trong response REST, nên một sự kiện `MESSAGE_CREATED` cho mọi người là đủ; FE bỏ qua sự kiện trùng `clientId` với tin của chính mình. `USER_ONLINE`, `USER_OFFLINE`, `TYPING_START`, `TYPING_STOP` thuộc F13.

## 9. Giao diện

Đã có trong FE: `ChatWorkspace`, `ChatComposer`, `MessageItem`, hook `useChat` (mock). Việc còn lại:

- Thay mock trong `useChat` bằng REST và Socket.IO client. Gửi lạc quan (hiện ngay khi bấm), trạng thái "đang gửi" và "gửi thất bại — thử lại".
- Cuộn lên để tải tin cũ, giữ vị trí cuộn khi chèn tin cũ lên đầu. Có nút "Tin mới ↓" khi đang đọc tin cũ mà có tin mới tới.
- Menu trên mỗi tin: Trả lời, Sửa, Xóa (hiện theo quyền). Ô soạn hiện thanh "Đang trả lời …" có nút hủy.
- Đính kèm: chọn file, xem trước, thanh tiến độ upload. Ảnh hiện thu nhỏ, bấm để xem lớn.
- Render Markdown an toàn (BR-F09-07). Chọn emoji là tùy chọn; gõ emoji từ bàn phím luôn dùng được.
- Banner trạng thái kết nối: "Đang kết nối lại…" khi mất socket.
- Kênh chỉ đọc (xem trước community, Space đã đóng): thay ô soạn bằng thanh thông báo, như thanh "Tham gia để nhắn tin" của PR #7 cũ.
- Schema FE đổi theo `openapi.yaml`: bỏ `reactions` và kiểu đính kèm `code` / `link` (code dùng khối code Markdown, link nằm trong nội dung).

## 10. Câu hỏi còn mở

Không còn câu hỏi mở. Các quyết định đã chốt:

| Mã | Câu hỏi | Quyết định |
|---|---|---|
| Q-F09-01 | Dùng thư viện realtime nào? | Socket.IO: có sẵn room, tự kết nối lại, ack. Constitution mục 2 ghi theo |
| Q-F09-02 | Gửi tin qua socket hay REST? | REST (BR-F09-09). FE hiện có đã gọi `POST /channels/:id/messages` |
| Q-F09-03 | Có giữ thả cảm xúc trên tin nhắn như FE mock không? | Không trong MVP (PRD không yêu cầu) |

## 11. Trạng thái triển khai (tuần 5)

Đã làm:
- **BE:**
  - Bảng `messages`: `seq` tự tăng cho thứ tự lưu (BR-F09-11), duy nhất (người gửi, `clientId`) (BR-F09-10), xóa mềm. `uploads.message_id` cho đính kèm.
  - `message.service.ts`: quyền đọc / gửi theo Space hoặc community (BR-F09-01, 02), phân trang `before` / `after`, trả lời cùng kênh, đính kèm ≤ 5, sửa / xóa, giới hạn 10 tin / 10 giây (`429`, `code = RATE_LIMITED`; đếm trong bộ nhớ, một tiến trình BE).
  - `realtime.ts`: Socket.IO, xác thực bằng cookie (`AUTH_EXPIRED`), phòng `user:<id>` và `channel:<id>`. Người gửi nhận bản tin có `clientId`, người khác nhận `clientId = null`.
  - Kick / ban / rời nhóm / xóa kênh phát `CHANNEL_ACCESS_REVOKED` và đẩy socket ra khỏi phòng (BR-F09-05).
  - Test API `BE/src/test/api/message.api.test.ts`: AC-F09-01 → 14, 16, 17 (dùng `socket.io-client`).
- **FE:**
  - `chat-api.ts`: REST + một kết nối Socket.IO dùng chung; tự tham gia lại kênh khi kết nối lại; nghe `offline` / `online` của trình duyệt để báo và kết nối lại ngay; token hết hạn thì refresh rồi kết nối lại.
  - `useChannelMessages`: gửi lạc quan, "Gửi thất bại — Thử lại" cùng `clientId`, tải tin cũ khi cuộn lên (giữ vị trí cuộn), lấy tin bị lỡ bằng `after` khi kết nối lại, gộp theo `id`.
  - Markdown an toàn (`utils/markdown.tsx`): dựng React element, không chèn HTML; link chỉ nhận http(s) / mailto (AC-F09-15).
  - Trả lời, sửa, xóa (theo quyền), đính kèm ảnh / file (dùng lại upload F04), emoji, thanh "Tin mới ↓", banner "Đang kết nối lại…", kênh chỉ đọc.
  - Bỏ `reactions`, kiểu đính kèm `code` / `link`, typing (F13).
  - Test `FE/src/features/chat/__tests__/`.
- Đã chạy thử 2 trình duyệt với BE thật: tin tới bên kia khoảng 0,1 giây; F5 còn tin; mất mạng rồi có lại thì đủ tin, không lặp; bị mời ra thì màn chat đóng ngay.

Còn lại, có chủ đích:

| Mục | Lý do / khi nào làm |
|---|---|
| AC-F09-18 (E2E Playwright) | Tuần 7 |
| Giới hạn tốc độ dùng chung khi chạy nhiều tiến trình BE | Cần Redis; MVP chạy một tiến trình |
| Xem ảnh lớn trong app | Hiện mở ảnh ở tab mới |
| Thanh tiến độ upload | Hiện chỉ có trạng thái "Đang tải…" |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Tạo bản nháp từ PRD v1.0, FE `features/chat` và `group.policy.ts` của PR #16 | Trưởng nhóm |
| 21/12/2026 | Triển khai BE + FE, thêm mục 11 trạng thái triển khai | Trưởng nhóm |
| 27/12/2026 | Thêm sự kiện socket của F13 (đang gõ, đã xem) vào mục 8.2 | Huy Tuấn |
