# F11b — Thông báo mở rộng: bình luận, lượt thích, nhắc tên, kết quả báo cáo

| | |
|---|---|
| **Trạng thái** | Approved (29/12, trưởng nhóm) |
| **Ưu tiên** | P2 |
| **Ước lượng** | 3 ngày cho 1 BE + 1 FE |
| **Phụ thuộc** | F11 bản tối thiểu (đã có chuông, bảng `notifications`, realtime), F04 (bình luận, lượt thích, nhắc tên), F12 (báo cáo) |

## 1. Mục tiêu

Hiện chuông chỉ báo yêu cầu tham gia, lời mời và kết bạn. Người đăng bài không biết có ai bình luận hay thích bài, bị nhắc tên cũng không hay. Người gửi báo cáo không biết admin đã xử lý chưa. Feature này bổ sung các loại thông báo đó và thêm trang xem toàn bộ thông báo.

## 2. Phạm vi

**Trong phạm vi**
- Thông báo mới:
  - Bình luận bài của tôi.
  - Trả lời bình luận của tôi.
  - Thích bài của tôi (gộp nhiều lượt).
  - Nhắc tên tôi trong bài viết.
  - Báo cáo của tôi đã được xử lý.
- Trang `/notifications`:
  - Xem toàn bộ thông báo, cuộn để tải thêm (API đã có phân trang cursor).
  - Lọc "Chưa đọc".
  - Nút "Đánh dấu tất cả đã đọc".
- Bấm thông báo thì đi tới đúng bài, và cuộn tới bình luận nếu có.

**Ngoài phạm vi**
- Email hoặc thông báo đẩy của trình duyệt.
- Cài đặt tắt từng loại thông báo.
- Thông báo tin nhắn chat (đã có dấu chưa đọc ở thanh trái).
- Xóa thông báo.
- Nhắc tên trong bình luận: hiện chỉ bài viết (`PostMention`) và tin nhắn (`MessageMention`) lưu người được nhắc, bình luận thì chưa.

## 3. User story

- **US-F11b-01:** Là người đăng bài, tôi muốn biết khi có người bình luận hoặc thích, để trả lời kịp.
- **US-F11b-02:** Là người bị nhắc tên, tôi muốn được báo, để không bỏ lỡ câu hỏi dành cho mình.
- **US-F11b-03:** Là người gửi báo cáo, tôi muốn biết admin đã xử lý, để yên tâm là báo cáo có tác dụng.

## 4. Luật nghiệp vụ

- **BR-F11b-01:** Không tự báo cho chính mình: tự bình luận bài mình, tự thích, tự nhắc tên mình thì không tạo thông báo.
- **BR-F11b-02:** Trả lời một bình luận báo cho người viết bình luận đó (`REPLY_CREATED`). Nếu người đó cũng là chủ bài thì chỉ gửi **một** thông báo, loại `REPLY_CREATED`. Người được trả lời không còn xem được bài (đã rời cộng đồng) thì không báo.
- **BR-F11b-03:** Lượt thích được **gộp**. Nếu chủ bài còn thông báo `POST_LIKED` chưa đọc cho cùng bài, cập nhật thông báo đó thay vì tạo mới, ghi người thích gần nhất và tổng số. Hai lượt thích cùng lúc cũng chỉ ra một thông báo. Ví dụ: "Bình và 4 người khác đã thích bài của bạn". Bỏ thích thì không xóa thông báo. Tổng số là số người đang thích bài lúc báo, không tính chủ bài; thông báo được cập nhật thì lên đầu danh sách.
- **BR-F11b-04:** Nhắc tên trong bài viết tạo `MENTIONED` cho mỗi người được nhắc, **chỉ khi** người đó xem được nội dung. Ví dụ: không báo nếu bài nằm trong cộng đồng riêng tư mà người đó không phải thành viên. Sửa bài thêm người được nhắc thì chỉ báo người mới.
- **BR-F11b-05:** Khi admin xử lý hoặc bác bỏ báo cáo, mỗi người đã báo cáo nội dung đó nhận `REPORT_RESOLVED`, kèm kết quả: "đã xử lý" hoặc "không vi phạm". **Không** lộ tên admin: lưu `actorId = null` nên API trả `actor: null`, và giao diện không ghi là tài khoản đã bị xóa. **Không** kèm ghi chú nội bộ. Xử lý một báo cáo thì đóng mọi báo cáo đang mở của nội dung đó nên báo cho tất cả; bác bỏ chỉ đóng một báo cáo nên chỉ báo người gửi báo cáo đó. Việc này đóng Q-F12-01.
- **BR-F11b-06:** Bình luận hoặc bài bị xóa: thông báo cũ vẫn còn, nhưng bấm vào thì hiện "Nội dung không còn nữa". Không trả lỗi 500.
- **BR-F11b-07:** Mọi thông báo mới đi qua `notifyUser` ([`notification.service.ts`](../../BE/src/services/notification.service.ts)), nên realtime và số chưa đọc trên chuông tự cập nhật như các loại hiện có. `notifyUser` cần nhận `actorId: string | null` cho `REPORT_RESOLVED`. **Ngoại lệ:** `POST_LIKED` dùng hàm riêng, vì `notifyUser` chỉ tạo mới. Hàm này cập nhật thông báo chưa đọc hoặc tạo mới trong một transaction có khóa, rồi vẫn phát `NOTIFICATION_CREATED`. Lưu thông báo **sau** khi giao dịch chính thành công. Tạo thông báo lỗi thì không được làm hỏng thao tác chính.

## 5. Dữ liệu

Không cần bảng mới. Trường `type` của `Notification` thêm các giá trị: `COMMENT_CREATED`, `REPLY_CREATED`, `POST_LIKED`, `MENTIONED`, `REPORT_RESOLVED`.

| Loại | `data` lưu lại lúc tạo |
|---|---|
| COMMENT_CREATED / REPLY_CREATED | `postId`, `commentId`, `excerpt` (60 ký tự đầu) |
| POST_LIKED | `postId`, `excerpt`, `count` |
| MENTIONED | `postId`, `excerpt` |
| REPORT_RESOLVED | `targetType`, `outcome: RESOLVED / REJECTED`, `label` (tên nội dung) |

Cập nhật chú thích trường `type` trong `schema.prisma` và `UserNotificationType`.

## 6. Luồng chính

1. Bình bình luận bài của An. Chuông của An hiện ngay "Bình đã bình luận: 'Mình làm được phần…'".
2. An bấm vào thông báo → đi tới `/posts/:id#comment-:commentId`, bình luận được tô sáng 2 giây.
3. Linh báo cáo một bài. Admin xử lý → chuông của Linh hiện "Báo cáo của bạn về bài '…' đã được xử lý".

## 7. Tiêu chí nghiệm thu

- **AC-F11b-01:** *Given* B bình luận bài của A *Then* A có 1 thông báo `COMMENT_CREATED` qua realtime. A tự bình luận bài mình thì không có.
- **AC-F11b-02:** *Given* C trả lời bình luận của B trên bài của A *Then* B nhận `REPLY_CREATED`, A nhận `COMMENT_CREATED`. Nếu B chính là A thì A chỉ nhận 1 thông báo.
- **AC-F11b-03:** *Given* 3 người lần lượt thích bài của A, A chưa mở chuông *Then* A chỉ có 1 thông báo, `count = 3`, tên người thích gần nhất.
- **AC-F11b-04:** *Given* bài trong cộng đồng riêng tư nhắc tên D (không phải thành viên) và E (thành viên) *Then* chỉ E nhận `MENTIONED`.
- **AC-F11b-05:** *Given* B và C cùng báo cáo một bài *When* admin gỡ nội dung *Then* B và C mỗi người nhận 1 `REPORT_RESOLVED` với `outcome = RESOLVED` và `actor` là `null`.
- **AC-F11b-06:** *Given* thông báo trỏ tới bình luận đã bị xóa *When* bấm vào *Then* trang bài hiện "Nội dung không còn nữa", không lỗi.
- **AC-F11b-07:** Trang `/notifications`: cuộn tải thêm, lọc chưa đọc, "Đánh dấu tất cả đã đọc" làm số trên chuông về 0. Có các trạng thái đang tải, rỗng, lỗi.

## 8. API

Thêm một endpoint: `GET /comments/{commentId}`, để khi mở từ thông báo FE biết bình luận nằm ở luồng nào và đã bị xóa chưa. Còn lại dùng lại `GET /me/notifications` (cursor) và `POST /me/notifications/read` (đánh dấu đã đọc) hiện có. Cần thêm:
- Bộ lọc `?unread=true`.
- Các `type` mới trong schema của [`openapi.yaml`](../api/openapi.yaml), tag `F11`.

Chỗ phát sự kiện bình luận đã được đánh dấu sẵn, xem comment `BR-F04-15` trong [`comment.service.ts`](../../BE/src/services/comment.service.ts).

## 9. Giao diện

- Chuông: giữ nguyên, có thêm biểu tượng nhỏ theo loại (bình luận, tim, @, cờ). Biểu tượng chỉ là phụ, chữ vẫn nói rõ loại thông báo.
- Thêm link "Xem tất cả" ở cuối danh sách chuông, dẫn tới `/notifications`.
- Trang `/notifications`: danh sách một cột, tối đa 720px. Thông báo chưa đọc có nền nhạt và chấm màu, kèm chữ "Chưa đọc" cho trình đọc màn hình.
- Thêm hàm dựng câu và link cho từng loại mới trong [`notification-schemas.ts`](../../FE/src/features/notifications/model/notification-schemas.ts).

## 10. Chia việc gợi ý

| Người | Việc |
|---|---|
| BE 1 | Thông báo bình luận, trả lời, thích (gộp), nhắc tên; test API |
| BE 2 | `REPORT_RESOLVED` trong `report.service.ts`, bộ lọc `unread`; OpenAPI |
| FE | Câu chữ và link các loại mới, trang `/notifications`, tô sáng bình luận theo `#comment-id`; test component |

## 11. Câu hỏi còn mở

- **Q-F11b-01:** Người theo dõi bài (đã bình luận trước đó) có nhận thông báo khi có bình luận mới không? — *Đề xuất:* chưa làm, chỉ báo chủ bài và người được trả lời. — *Chặn:* không.

## 12. Trạng thái triển khai

- **BE:** thông báo bình luận, trả lời, thích, nhắc tên trong bài, kết quả báo cáo; `?unread=true`; `GET /comments/{commentId}`. Test: `notification.api.test.ts`, `admin.api.test.ts`, `post.api.test.ts`.
- **FE:** câu chữ, biểu tượng và link cho các loại mới; "Xem tất cả" ở chuông; trang `/notifications`; mở từ thông báo thì cuộn tới và tô sáng bình luận. Test: `NotificationBell.test.tsx`, `NotificationCenter.test.tsx`, `PostDetailPage.test.tsx`.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 24/12/2026 | Tạo bản nháp, giao việc nhóm | Trưởng nhóm |
| 27/12/2026 | Đưa spec vào repo; khai báo `COMMENT_CREATED`, `commentId`, `excerpt` trong `openapi.yaml` | Huy Tuấn |
| 29/12/2026 | Sửa theo review: `REPORT_RESOLVED` không lưu admin, `POST_LIKED` có hàm gộp riêng, bỏ nhắc tên trong bình luận khỏi bản đầu; duyệt spec | Trưởng nhóm |
| 01/01/2027 | Triển khai BE và FE (mục 12). Bổ sung so với bản duyệt, cần nhóm xác nhận ở PR code: `GET /comments/{commentId}`; không báo người được trả lời đã rời cộng đồng; cách tính tổng số lượt thích; ai được báo khi bác bỏ báo cáo | Huy Tuấn |
