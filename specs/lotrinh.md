# Lộ trình hoàn thành MVP (làm một mình)

> Cập nhật: 21/12/2026. Từ ngày này dự án do một người làm hết, không chia việc theo vai trò FE1–3 / BE1–3 / Tester như PRD mục 41.

## Nguyên tắc

- **Làm trọn từng tính năng một**: BE, FE, test, rồi mới sang tính năng tiếp theo. Không làm song song nhiều phần dở dang.
- **Mỗi tính năng một PR vào `dev`**: CI là người kiểm tra. Tự merge khi CI xanh. Cuối tuần release `dev` → `main` bằng merge commit.
- **Spec**: dùng spec đã có (F04, F05, F07, F09). F06 và F08 có bản ngắn, viết khi bắt đầu làm. Không viết bù spec F01–F03.
- **Mốc cứng**: hết tuần 6, hai kịch bản demo A và B (PRD mục 43) chạy trọn vẹn trên BE thật.

## Phạm vi

| Nhóm | Tính năng |
|---|---|
| **Giữ** | Auth (F01), hồ sơ và dữ liệu học thuật (F02), community (F03), bài viết + bình luận + like + upload (F04), bài tuyển (F05), tìm kiếm (F06), xin vào nhóm + tự tạo Space (F07), Space + kênh + thành viên (F08), chat realtime (F09) |
| **Nếu còn thời gian** | Thông báo (F11): đã làm ở tuần 7, gồm 5 loại sự kiện của F07. Báo cáo vi phạm và khu quản trị (F12): làm thêm ở tuần 8 |
| **Cắt** | Ban đầu cắt đang nhập và đã xem (F13). Ngoài kế hoạch nhưng đã làm sau tuần 8: F13, nhắn tin 1-1 giữa bạn bè (F10), danh sách online / offline, chia sẻ và lưu bài |

## Lộ trình 7 tuần

| Tuần | Làm trọn | Xong khi |
|---|---|---|
| 1 · 22–28/12 | Merge PR #19. Nối community với BE thật. BE thêm môn học (Subject, MajorSubject), `GET /subjects`, `GET/PUT /profiles/me/academic` để bật onboarding. Seed dữ liệu demo | Người dùng mới: đăng ký → onboarding → vào community, tất cả trên BE thật |
| 2 · 29/12–04/01 | **F04** BE bài viết, bình luận, like, upload. Nối bảng tin | Hai tài khoản thấy bài và bình luận của nhau, F5 vẫn còn dữ liệu |
| 3 · 05–11/01 | **F05** Bài tìm teammate / tìm nhóm học: BE, form, thẻ bài | Đăng được 2 bài mẫu ở PRD mục 15 và 17 |
| 4 · 12–18/01 | **F07** Xin vào nhóm, chấp nhận / từ chối, tự tạo Space, lời mời | Chấp nhận lần đầu tạo đúng 1 Space có kênh #general; lần sau không tạo thêm |
| 5 · 19–25/01 | **F09** Chat Socket.IO, nối `useChat`. **F08** nối kênh và thành viên Space | Chat realtime giữa hai trình duyệt, F5 vẫn còn tin nhắn |
| 6 · 26/01–01/02 | **F06** Tìm kiếm không dấu. Chạy thử 2 kịch bản từ đầu đến cuối | Kịch bản A và B chạy trọn vẹn |
| 7 · 02–07/02 | Chỉ sửa bug. E2E Playwright cho 2 kịch bản. Chuẩn bị demo | Chạy 2 kịch bản 3 lần liên tiếp không lỗi |

## Nếu trễ

Cắt theo thứ tự: tuần 7 (E2E) → tìm không dấu (giữ tìm có dấu) → lời mời (F07, giữ xin vào nhóm) → sửa / xóa tin nhắn. Không cắt tuần 1–5.

## Theo dõi

| Tuần | Trạng thái | PR |
|---|---|---|
| 1 | Xong 21/12 | #19, #20, #21 |
| 2 | Xong 21/12 | #25 |
| 3 | Xong 21/12 | #27 |
| 4 | Xong 21/12 | #29 |
| 5 | Xong 21/12 | #31 |
| 6 | Xong 21/12 | #33 |
| 7 | Xong 22/12 | #36 |
