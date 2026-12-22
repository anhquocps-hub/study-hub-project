# Kịch bản demo MVP

> Hai kịch bản ở PRD mục 43. Chạy được hai kịch bản này là chứng minh được giá trị cốt lõi của sản phẩm: tìm đúng người → vào nhóm → làm việc cùng nhau ngay.
> Thời lượng: khoảng 12 phút (A: 5 phút, B: 5 phút, phần thêm: 2 phút).

## 1. Chuẩn bị (trước buổi demo một ngày)

1. Lấy bản mới nhất: `git checkout main && git pull`.
2. Bật database: `docker compose up -d db`.
3. Đưa dữ liệu về trạng thái sạch: `cd BE && npm run db:reset` (xóa hết, chạy migration và seed).
4. Bật BE (`cd BE && npm run dev`) và FE (`cd FE && npm run dev`). FE dùng `VITE_REAL_API_FEATURES` như `.env.example`.
5. Chạy E2E một lần để chắc mọi thứ ổn: `cd e2e && npm test`. Phải thấy `2 passed`.
6. Quay video dự phòng: `E2E_VIDEO=1 E2E_SLOWMO=300 npm test`. Lấy file `test-results/**/video.webm`, đổi tên theo kịch bản rồi để sẵn trên máy.
7. Chạy lại `cd BE && npm run db:reset` để xóa dữ liệu vừa tạo khi quay video.

**Ngay trước khi demo:**

- Mở 2 cửa sổ trình duyệt cạnh nhau: một cửa sổ thường (người A) và một cửa sổ InPrivate / Ẩn danh (người B). Hai cửa sổ dùng cookie riêng, đăng nhập 2 tài khoản cùng lúc được.
- Tắt thông báo hệ điều hành, phóng to chữ trình duyệt 110–125% cho người xem dễ đọc.
- Để sẵn video dự phòng.

## 2. Kịch bản A — Project (khoảng 5 phút)

Tài khoản: tạo mới ngay trên sân khấu, ví dụ `an.demo@student.hcmute.edu.vn` (A) và `binh.demo@student.hcmute.edu.vn` (B), mật khẩu `Demo@12345`.

| # | Cửa sổ | Thao tác | Nói |
|---|---|---|---|
| 1 | A | `/register`: điền tên, email, chọn HCMUTE, mật khẩu → **Tạo tài khoản**. Onboarding: chọn ngành Kỹ thuật phần mềm → **Hoàn tất** | "Sinh viên đăng ký bằng email trường, chọn trường và ngành để hệ thống gợi ý đúng nội dung." |
| 2 | A | Avatar → **Hồ sơ của tôi** → **Chỉnh sửa hồ sơ**: thêm kỹ năng React → **Lưu** | "Hồ sơ có kỹ năng, để người khác tìm thấy mình." |
| 3 | A | Bảng tin → **Tạo bài viết** → loại **Tìm đồng đội / Project**: tên project, công nghệ React, vai trò Frontend × 1 → **Đăng** | "Đăng bài tìm teammate có cấu trúc: project, công nghệ, vai trò, số người." |
| 4 | B | Đăng ký và onboarding như bước 1 | |
| 5 | B | Ô tìm kiếm trên đầu trang: gõ `react` → Enter. Chỉ vào 4 tab có số đếm; mở tab **Người** thấy A có kỹ năng React, quay về tab **Bài viết** | "Tìm một lần ra cả bài viết, người, cộng đồng, nhóm. Không phân biệt hoa thường hay có dấu." |
| 6 | B | Trên thẻ bài của A: **Xin tham gia** → viết lời nhắn → **Gửi yêu cầu**. Thẻ hiện "Đang chờ duyệt" | |
| 7 | A | Chuông trên header hiện số 1 ngay, không cần tải lại. Bấm chuông → bấm thông báo "… muốn tham gia" để mở bài → **Yêu cầu tham gia (1)** → **Chấp nhận** | "Chủ nhóm được báo realtime. Chấp nhận lần đầu thì hệ thống tự tạo không gian nhóm với kênh #general." |
| 7b | B | Chuông của B hiện 1: "… đã nhận bạn vào …". Bấm vào là tới thẳng Space | |
| 8 | A, B | Cả hai thấy nhóm mới ở thanh bên trái → bấm vào | |
| 9 | A, B | A gửi "Chào bạn, tuần này mình chốt ERD nhé" → tin hiện ngay bên B. B trả lời | "Chat realtime, không cần tải lại trang." |
| 10 | B | Nhấn F5 → tin nhắn vẫn còn | "Tin nhắn được lưu, mất mạng hay tải lại không mất." |

## 3. Kịch bản B — Study (khoảng 5 phút)

Tài khoản: `lan@studyhub.vn` (A, đã có hồ sơ) và tạo mới một tài khoản cho B (hoặc dùng `demo@studyhub.vn`). Mật khẩu tài khoản seed: `demo1234`.

| # | Cửa sổ | Thao tác | Nói |
|---|---|---|---|
| 1 | A | **Tạo bài viết** → loại **Tìm nhóm học**: trường HCMUTE, môn Cơ sở dữ liệu, năm học hiện tại, HK1, giảng viên `Teacher A`, mã lớp `DB01`, cần 3 bạn → **Đăng** | "Nhóm học gắn với đúng môn, đúng lớp, đúng giảng viên, đúng học kỳ." |
| 2 | B | **Khám phá & Tìm kiếm** → tab **Nhóm** → **Bộ lọc nâng cao**: trường HCMUTE, môn gõ `co so du lieu` (không dấu), mã lớp `DB01`, giảng viên `teacher a`, học kỳ HK1 → **Áp dụng** | "Gõ không dấu vẫn ra 'Cơ sở dữ liệu'. Các bộ lọc nằm trên URL, gửi link cho bạn là ra đúng kết quả." |
| 3 | B | Thẻ nhóm hiện 0 / 3 thành viên → **Xem và xin vào** → **Xin tham gia** → **Gửi yêu cầu** | |
| 4 | A | Mở bài → **Yêu cầu tham gia (1)** → **Chấp nhận** | |
| 5 | A, B | Vào nhóm từ thanh bên → chat qua lại | |
| 6 | B | Quay lại trang tìm kiếm: thẻ nhóm giờ là 1 / 3 và có nút **Vào nhóm** | |

## 4. Phần thêm, nếu còn thời gian (khoảng 2 phút)

- **Trong chat:** trả lời một tin, sửa tin, gửi `**in đậm**` và `` `code` ``, đính kèm ảnh. Chủ nhóm xóa tin của thành viên.
- **Mất mạng:** tắt Wi-Fi ở cửa sổ B → banner "Đang kết nối lại…". Bên A gửi 2 tin. Bật Wi-Fi lại → B tự có đủ 2 tin, không trùng.
- **Quản lý nhóm:** bánh răng ở danh sách kênh → **Quản lý kênh** (tạo kênh `frontend`) → **Thành viên** → **Mời ra**. Màn chat bên kia đóng ngay.
- **Admin:** đăng nhập `admin@studyhub.vn` → `/admin/users` → tìm, khóa / mở khóa tài khoản.

## 5. Nếu có sự cố

| Sự cố | Cách xử lý |
|---|---|
| Trang báo lỗi tải dữ liệu, không đăng nhập được | Kiểm tra Docker đang chạy (`docker compose up -d db`), BE còn chạy (`http://localhost:3000/health`) |
| Tin nhắn không hiện realtime | F5 cửa sổ bên nhận. Tin đã lưu nên vẫn hiện. Nói tiếp, rồi kiểm tra lại BE sau buổi demo |
| Email đã dùng khi đăng ký | Đổi số trong email (`an.demo2@…`) |
| Không kịp thời gian / máy hỏng | Chiếu video dự phòng ở bước 1.6 |

## 6. Sau buổi demo

Chạy `cd BE && npm run db:reset` nếu cần trả lại dữ liệu sạch.
