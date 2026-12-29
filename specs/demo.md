# Kịch bản demo MVP

> Hai kịch bản ở PRD mục 43. Chạy được hai kịch bản này là chứng minh được giá trị cốt lõi của sản phẩm: tìm đúng người → vào nhóm → làm việc cùng nhau ngay.
> Thời lượng: khoảng 23 phút (mở đầu C: 4 phút, A: 5 phút, B: 5 phút, D quản trị: 5 phút, phần thêm: 4 phút). Mỗi bảng có cột **Màn hình phải thấy** để người bấm biết thao tác đã đúng chưa trước khi nói tiếp. Hết giờ thì bỏ phần thêm trước, rồi rút C còn bước 1–3, rồi rút D còn D2 và D4. Không bỏ hẳn D: đây là phần duy nhất cho thấy vai trò admin.

## 1. Chuẩn bị (trước buổi demo một ngày)

1. Lấy bản mới nhất: `git checkout main && git pull`.
2. Bật database và hộp thư giả: `docker compose up -d db mailpit`. Điền các dòng `SMTP_*` trong `BE/.env` theo mục "Xem mail trên máy (Mailpit)" ở README. Kịch bản A lấy mã đăng ký từ `http://localhost:8025`.
3. Đưa dữ liệu về trạng thái sạch: `cd BE && npm run db:reset` (xóa hết, chạy migration và seed).
4. Bật BE (`cd BE && npm run dev`) và FE (`cd FE && npm run dev`). FE dùng `VITE_REAL_API_FEATURES` như `.env.example`.
5. Chạy E2E một lần để chắc mọi thứ ổn: `cd e2e && npm test`. Mọi test phải `passed`.
6. Quay video dự phòng: `E2E_VIDEO=1 E2E_SLOWMO=300 npm test`. Lấy file `test-results/**/video.webm`, đổi tên theo kịch bản rồi để sẵn trên máy.
7. Chạy lại `cd BE && npm run db:reset` để xóa dữ liệu vừa tạo khi quay video.
8. Nạp dữ liệu đông người dùng cho kịch bản C: `cd BE && npm run db:seed:extra` (khoảng 30 người dùng, 85 bài, 12 nhóm có chat). Kịch bản A và B vẫn chạy được trên dữ liệu này. Bước 7 và 8 gộp được thành một lệnh: `cd BE && npm run db:demo`.

**Ngay trước khi demo:**

- Mở 2 cửa sổ trình duyệt cạnh nhau: một cửa sổ thường (người A) và một cửa sổ InPrivate / Ẩn danh (người B). Hai cửa sổ dùng cookie riêng, đăng nhập 2 tài khoản cùng lúc được.
- Mở sẵn một tab Mailpit `http://localhost:8025` để lấy mã đăng ký ở kịch bản A.
- Tắt thông báo hệ điều hành, phóng to chữ trình duyệt 110–125% cho người xem dễ đọc.
- Để sẵn video dự phòng.

## 2. Mở đầu: Kịch bản C — Một ngày trên UniSpace (khoảng 4 phút)

Làm trước A và B để người xem thấy sản phẩm khi đã có người dùng thật, rồi mới đi vào luồng chi tiết. Cần bước chuẩn bị 1.8.

**Tài khoản** (mật khẩu `demo1234`):
- A, cửa sổ thường: `phong.huynh@studyhub.vn` (Huỳnh Gia Phong, HCMUT).
- B, cửa sổ ẩn danh: `thao.ha@studyhub.vn` (Hà Phương Thảo, HCMUS).

**Dữ liệu có sẵn:**

| Nội dung | Tình trạng |
|---|---|
| Bài tuyển **Campus Market** của Phong (React, Node.js, MongoDB; cần Frontend × 1, Backend × 1; 3 tháng) | Đang tuyển, 3 yêu cầu chờ duyệt: Vũ Hồng Sơn, Võ Hương Giang, Phạm Anh Đức. Chưa có Space |
| Lời mời Thảo vào Campus Market | Đang chờ Thảo trả lời |
| Bài hỏi đáp "Overfitting dù đã dùng Dropout" của Trương Bảo Ngọc | 27 bình luận, 7 trả lời lồng nhau |
| Cộng đồng "Mobile Dev Việt Nam" | Sở thích, công khai, 10 thành viên |
| Space "Hệ điều hành · OS203.L03" (Phong là thành viên) | 22 tin nhắn, 4 tin trả lời, 2 kênh `#general` và `#tai-lieu` |

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 1 | A | Đăng nhập Phong → **Bảng tin**. Cuộn chậm qua 5–6 bài | Thẻ bài có nhãn loại (Câu hỏi, Chia sẻ, Tìm đồng đội, Tìm nhóm học, Tìm project), nhãn môn học và tên trường của tác giả | "Bảng tin ưu tiên bài cùng trường, cùng môn và hợp sở thích của mình." |
| 2 | A | Mở bài "Overfitting dù đã dùng Dropout" (gõ `overfitting` ở ô tìm trên đầu trang nếu không thấy) | Trang chi tiết bài, phần bình luận có trả lời lồng bên dưới bình luận gốc. Bấm **thích**: số tim tăng 1 | "Hỏi đáp theo môn, có trả lời lồng nhau như diễn đàn." |
| 3 | A | Thanh bên **Cộng đồng** → lọc **Sở thích** → mở **Mobile Dev Việt Nam** | Trang cộng đồng: mô tả, 10 thành viên, kênh chat | "Mỗi trường, mỗi môn có cộng đồng riêng. Cộng đồng trường chỉ sinh viên trường đó thấy." |
| 4 | A | Bấm chuông trên header | Chuông có số chưa đọc (khoảng 8). Danh sách có các dòng "… muốn tham gia Campus Market" | "Mọi yêu cầu và lời mời đều báo về chuông." |
| 5 | A | Bấm một thông báo "… muốn tham gia" (hoặc mở bài Campus Market) → nút **Yêu cầu tham gia (3)** | Hộp danh sách 3 người, mỗi người có kỹ năng, trường và lời nhắn | "Chủ nhóm xem kỹ năng người xin vào rồi mới quyết định." |
| 6 | A | **Chấp nhận** Võ Hương Giang | Dòng xanh "Đã nhận Võ Hương Giang…" và nhắc kênh `#general` vừa được tạo | "Nhận người đầu tiên là hệ thống tự tạo không gian nhóm, có sẵn kênh #general." |
| 7 | A | **Từ chối** Vũ Hồng Sơn → **Đóng** | Còn 1 yêu cầu chờ (Phạm Anh Đức) | "Người bị từ chối cũng nhận được thông báo." |
| 8 | B | Đăng nhập Thảo → thanh bên **Lời mời & yêu cầu** | Lời mời vào Campus Market từ Huỳnh Gia Phong, nút **Chấp nhận** và **Từ chối** | "Chủ nhóm cũng có thể chủ động mời người phù hợp." |
| 9 | B | **Chấp nhận** | Lời mời chuyển sang đã chấp nhận. Thanh bên mục **KHÔNG GIAN NHÓM** có thêm **Campus Market** | |
| 10 | A, B | Cả hai bấm **Campus Market** ở **KHÔNG GIAN NHÓM**. A gõ "Chào cả nhóm, tối nay họp kickoff nhé" → Enter. B trả lời "Ok anh" | Tin hiện ngay bên kia, không cần F5. Danh sách thành viên có Phong, Hương Giang, Thảo | "Ai được nhận cũng vào cùng một không gian, không phải lập nhóm Zalo riêng." |
| 11 | A | **KHÔNG GIAN NHÓM** → **Hệ điều hành · OS203.L03** | Khoảng 20 tin nhắn cũ, có tin trả lời (trích tin gốc ở trên). Danh sách kênh có `#general` và `#tai-lieu` | "Đây là nhóm học đã làm việc được vài tuần." |

**Lưu ý:** bước 6–10 thay đổi dữ liệu (Campus Market sẽ đủ người). Muốn tập lại thì chạy `cd BE && npm run db:demo`.

## 3. Kịch bản A — Project (khoảng 5 phút)

**Tài khoản:** tạo mới ngay trên sân khấu, mật khẩu `Demo@12345`:
- A, cửa sổ thường: `an.demo@student.hcmute.edu.vn`, tên "Trần Minh An".
- B, cửa sổ ẩn danh: `binh.demo@student.hcmute.edu.vn`, tên "Lê Thanh Bình".

Tên project dùng `StudyBuddy` (dữ liệu mẫu đã có bài "Expense Tracker", đừng dùng tên đó để khỏi lẫn).

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 1 | A | Vào `/register`. Điền **Họ và tên đầy đủ**, bỏ trống **Mã số SV**, **Email trường**, **Mật khẩu** và **Xác nhận mật khẩu**, tích ô đồng ý điều khoản → **Tạo tài khoản** | Gõ xong email thì bên dưới hiện tên trường HCMUTE. Bấm nút thì sang màn **Nhập mã xác minh** | "Chỉ sinh viên có email trường mới đăng ký được. Hệ thống nhận ra trường từ đuôi email." |
| 1b | A | Mở tab Mailpit `http://localhost:8025`, chép mã 6 số trong thư mới nhất → dán vào ô mã → **Xác nhận** | Chuyển sang trang onboarding, trường HCMUTE hiện sẵn và không sửa được | "Nhập đúng mã mới có tài khoản, nên ai trên UniSpace cũng là sinh viên thật của trường họ ghi." |
| 2 | A | Onboarding: **Ngành học** chọn Kỹ thuật phần mềm → **Hoàn tất** | Về **Bảng tin** | "Chọn ngành để hệ thống gợi ý đúng môn, đúng nhóm." |
| 3 | A | Avatar góc phải → **Hồ sơ của tôi** → **Chỉnh sửa hồ sơ**. Ô kỹ năng (gợi ý "vd: React, Figma, PostgreSQL") gõ `React` → **Thêm** → **Lưu** | "React" hiện trong danh sách kỹ năng đã thêm, lưu thành công | "Hồ sơ có kỹ năng để người khác tìm thấy mình." |
| 4 | A | **Bảng tin** → khung **Tạo bài viết nhanh** → hộp đăng bài. **Loại bài viết**: Tìm đồng đội / Project. Nội dung "Tìm teammate làm StudyBuddy, cần 1 bạn Frontend React". **Tên project** `StudyBuddy`. **Thêm công nghệ** gõ `React` → Enter. **Vai trò 1** gõ `Frontend` → **Đăng** | Thẻ bài mới ở đầu bảng tin, có tên project, công nghệ React, vai trò Frontend × 1, trạng thái Đang tuyển | "Bài tìm teammate có cấu trúc: project, công nghệ, vai trò, số người, không chỉ là một đoạn chữ." |
| 5 | B | Đăng ký và onboarding như bước 1–2, mã của B là thư mới nhất trong Mailpit (tên "Lê Thanh Bình") | Về **Bảng tin** | |
| 6 | B | Ô tìm kiếm trên đầu trang gõ `react` → Enter | Trang tìm kiếm có 4 tab kèm số: **Bài viết**, **Người**, **Cộng đồng**, **Nhóm**. Tab Bài viết có bài StudyBuddy (nếu không thấy ngay thì gõ `StudyBuddy`) | "Tìm một lần ra cả bài viết, người, cộng đồng, nhóm. Không phân biệt hoa thường hay dấu." |
| 7 | B | Tab **Người** → tìm Trần Minh An → quay về tab **Bài viết** | Thẻ người của An có kỹ năng React | "Tìm theo kỹ năng ra đúng người vừa thêm React vào hồ sơ." |
| 8 | B | Trên thẻ StudyBuddy: **Xin tham gia** → lời nhắn "Mình làm React được 1 năm" → **Gửi yêu cầu** | Thẻ hiện **Đang chờ duyệt** | |
| 9 | A | Không bấm gì, chỉ vào chuông | Chuông tự hiện **1** (không F5). Bấm chuông: "Lê Thanh Bình muốn tham gia…" | "Chủ nhóm được báo realtime." |
| 10 | A | Bấm thông báo đó → trang bài → **Yêu cầu tham gia (1)** → **Chấp nhận** → **Đóng** | Dòng xanh "Đã nhận Lê Thanh Bình…" và nhắc kênh `#general` | "Chấp nhận lần đầu thì hệ thống tự tạo không gian nhóm với kênh #general." |
| 11 | B | Chỉ vào chuông | Chuông hiện 1: "… đã nhận bạn vào …". Bấm vào là tới thẳng Space | |
| 12 | A, B | Cả hai thấy **StudyBuddy** ở **KHÔNG GIAN NHÓM** → bấm vào | Cùng một Space, ô nhập "Tin nhắn gửi vào #general" | |
| 13 | A, B | A gửi "Chào bạn, tuần này mình chốt ERD nhé". B trả lời "Ok, mình làm phần giao diện trước" | Tin hiện ngay bên kia trong khoảng 1 giây | "Chat realtime, không cần tải lại trang." |
| 14 | B | Nhấn F5 | Cả hai tin vẫn còn | "Tin nhắn được lưu, mất mạng hay tải lại không mất." |

**Nếu email đã dùng** (tập trước đó): đổi số trong email, ví dụ `an.demo2@student.hcmute.edu.vn`.

## 4. Kịch bản B — Study (khoảng 5 phút)

**Tài khoản:**
- A, cửa sổ thường: `lan@studyhub.vn` / `demo1234` (Nguyễn Thị Lan, HCMUTE, Kỹ thuật phần mềm).
- B, cửa sổ ẩn danh: `demo@studyhub.vn` / `demo1234` (Sinh viên Demo, HCMUTE, chưa vào nhóm nào), hoặc đăng ký mới như kịch bản A.

Dữ liệu mẫu đã có vài nhóm lớp `DB01` của giảng viên "Nguyễn Văn A". Bộ lọc giảng viên `teacher a` ở bước 3 tách được nhóm mới khỏi các nhóm đó.

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 1 | A | Đăng nhập Lan → **Tạo bài viết nhanh**. **Loại bài viết**: Tìm nhóm học. Nội dung "Tìm nhóm ôn thi Cơ sở dữ liệu lớp DB01". **Môn học**: Cơ sở dữ liệu. **Giảng viên** `Teacher A`. **Mã lớp** `DB01`. **Năm học** `2026-2027`. **Học kỳ** HK1. **Số bạn cần tìm** `3` → **Đăng** | Thẻ bài mới ở đầu bảng tin: "Cơ sở dữ liệu · DB01", Đang tuyển | "Nhóm học gắn đúng môn, đúng lớp, đúng giảng viên, đúng học kỳ." |
| 2 | B | Đăng nhập → thanh bên **Khám phá & Tìm kiếm** → tab **Nhóm** → **Bộ lọc nâng cao** | Hộp bộ lọc: Trường Đại học, môn, mã lớp, giảng viên, học kỳ | |
| 3 | B | **Trường Đại học**: HCMUTE. Môn gõ `co so du lieu` (không dấu). Mã lớp `db01`. Giảng viên `teacher a`. Học kỳ bấm **HK1** → **Áp dụng bộ lọc** | Đúng 1 thẻ: "Cơ sở dữ liệu · DB01", **Đang tuyển**, **0 / 3 thành viên**. Thanh địa chỉ chứa các bộ lọc | "Gõ không dấu, viết thường vẫn ra. Bộ lọc nằm trên URL, gửi link cho bạn là ra đúng kết quả." |
| 4 | B | **Xem và xin vào** → trên trang bài: **Xin tham gia** → **Gửi yêu cầu** | Thẻ hiện **Đang chờ duyệt** | |
| 5 | A | Chuông hiện 1 → mở bài → **Yêu cầu tham gia (1)** → **Chấp nhận** → **Đóng** | Dòng xanh "Đã nhận Sinh viên Demo…", nhắc kênh `#general` | |
| 6 | A, B | Cả hai vào nhóm "Cơ sở dữ liệu · DB01" ở **KHÔNG GIAN NHÓM**. A gửi "Tối nay ôn chương 3 nhé", B trả lời "Ok, mình chuẩn bị đề cương" | Tin hiện ngay hai bên | |
| 7 | B | Quay lại trang tìm kiếm (nút Back hoặc dán lại link bộ lọc) | Thẻ nhóm giờ là **1 / 3 thành viên**, nút đổi thành **Vào nhóm** | "Thông tin số chỗ cập nhật ngay, người đã vào thì đi thẳng vào nhóm." |

**Nếu bước 3 ra 2 thẻ trở lên:** bạn đã tập B trước đó mà chưa reset. Chạy `npm run db:demo`, hoặc dùng mã lớp khác như `DB02` ở cả bước 1 và 3.

## 5. Kịch bản D — Quản trị hệ thống (khoảng 5–6 phút)

**Tài khoản** (mật khẩu `demo1234`):
- A, cửa sổ thường: `admin@studyhub.vn` (Quản trị viên UniSpace).
- B, cửa sổ ẩn danh: `linh.hoang@studyhub.vn` (Hoàng Mỹ Linh, UIT). Linh không dùng ở kịch bản nào khác nên khóa thử không ảnh hưởng phần còn lại.

**Dữ liệu có sẵn sau bước chuẩn bị 1.8** (`db:seed:extra`):

| Nội dung | Tình trạng |
|---|---|
| Bài "BÁN ĐỀ THI CUỐI KỲ TẤT CẢ CÁC MÔN có đáp án 100%…" của *Shop Tài Liệu Giá Rẻ* (`spam.shop`, đã khóa) | 2 báo cáo chờ xử lý (Spam, Lừa đảo) |
| Bài "Tuyển cộng tác viên online làm tại nhà, thu nhập 500k/ngày…" của *Tuyển Dụng Online* (`fake.recruiter`, đã khóa) | 1 báo cáo chờ xử lý (Lừa đảo, của Bùi Thu Hương) |
| Space "Marketing căn bản · MKT201.K47" | 1 báo cáo chờ xử lý (Nội dung không phù hợp) |
| Bình luận "Mình inbox bạn rồi nhé." | 1 báo cáo **Đã xem**, 1 báo cáo **Bác bỏ** |
| Hai tài khoản `spam.shop`, `fake.recruiter` | 2 báo cáo **Đã xử lý** (đã khóa) |
| Cộng đồng "CTF & An toàn thông tin" của Đỗ Quốc Khánh | Chờ duyệt |

Trước khi bắt đầu, thanh bên admin phải hiện **1 mới** ở mục 2 và **5** ở mục 5. Nếu số khác, dữ liệu đã bị dùng: chạy lại `npm run db:demo`.

### D1. Sinh viên báo cáo vi phạm (1 phút)

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 1 | B | Đăng nhập Linh → **Bảng tin**. Cuộn tới bài "Tuyển cộng tác viên online làm tại nhà…" của *Tuyển Dụng Online* (khoảng bài thứ 4) | Góc phải đầu thẻ bài có chữ **Báo cáo** | "Bài của người khác thì có nút Báo cáo. Bài của chính mình thì không." |
| 2 | B | Bấm **Báo cáo** | Hộp thoại "Báo cáo bài viết của Tuyển Dụng Online": 5 lý do, ô mô tả, nút **Gửi báo cáo** đang mờ | "Phải chọn lý do mới gửi được." |
| 3 | B | Chọn **Khác** | Ô mô tả đổi thành "(bắt buộc)", nút gửi vẫn mờ | "Chọn Khác thì phải ghi rõ vấn đề." |
| 4 | B | Đổi sang **Lừa đảo**, gõ mô tả "Đòi đóng phí trước khi nhận việc" → **Gửi báo cáo** | Khung xanh "Đã gửi báo cáo. Cảm ơn bạn đã giúp cộng đồng an toàn hơn." → **Xong** | |
| 5 | B | Bấm **Báo cáo** lần nữa trên cùng bài → chọn **Spam, quảng cáo** → **Gửi báo cáo** | Dòng đỏ "Bạn đã báo cáo nội dung này, admin đang xem xét." → **Hủy** | "Mỗi người chỉ có một báo cáo đang mở cho một nội dung, không spam báo cáo được." |
| 6 | B | (Nói, không cần bấm) | | "Nút Báo cáo còn có ở bình luận của người khác, trên trang cá nhân người khác và trong menu bánh răng của nhóm (Báo cáo nhóm)." |

### D2. Tổng quan và xử lý báo cáo (1,5 phút)

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 7 | A | Đăng nhập admin → thanh bên trái **Quản trị hệ thống** | Mở thẳng **Tổng quan & Thống kê**. Thanh bên có 5 mục; mục 2 hiện **1 mới**, mục 5 hiện **6** (5 cũ + 1 của Linh) | "Admin có giao diện riêng. Sinh viên thường vào `/admin` sẽ bị chặn." |
| 8 | A | Chỉ lần lượt: 8 ô số liệu, biểu đồ **Bài đăng 7 ngày qua**, khung **Việc cần làm** | Ô **Báo cáo chờ xử lý** = 5, **Tài khoản bị khóa** = 2, **Cộng đồng**: 1 đang chờ duyệt | "Số liệu tính trực tiếp từ database. Các con số trên thanh bên cập nhật sau mỗi thao tác." |
| 9 | A | Trong **Việc cần làm** bấm **Báo cáo đang mở** | Trang **Xử lý báo cáo vi phạm**, tab **Đang mở (6)**. Dòng đầu là báo cáo của Hoàng Mỹ Linh vừa gửi | "Đây là hàng đợi của admin, mới nhất ở trên." |
| 10 | A | Bấm tên nội dung ở dòng "BÁN ĐỀ THI CUỐI KỲ…" | Bảng chi tiết bên phải: trích đoạn bài, tác giả Shop Tài Liệu Giá Rẻ, **2 báo cáo cho nội dung này**, ô hành động **Gỡ nội dung** chọn sẵn | "Admin thấy nội dung bị báo cáo và có bao nhiêu người cùng báo cáo." |
| 11 | A | Ô ghi chú gõ "Bán đề thi, vi phạm quy chế" → **Xử lý** → hộp **Gỡ nội dung?** → **Gỡ nội dung** | Cả 2 dòng BÁN ĐỀ THI rời tab Đang mở. Tab còn **(4)**, số trên thanh bên còn **4** | "Xử lý một báo cáo thì mọi báo cáo đang mở của cùng nội dung cũng được đóng, admin không phải làm lại từng cái." |
| 12 | B | F5 **Bảng tin** | Bài BÁN ĐỀ THI không còn | "Gỡ có hiệu lực ngay với mọi người." |
| 13 | A | Mở báo cáo "Marketing căn bản · MKT201.K47" (loại Nhóm) → **Đánh dấu đã xem** | Trạng thái đổi sang **Đã xem**, báo cáo vẫn ở tab Đang mở | "Đã xem nghĩa là có người đang kiểm tra, chưa kết luận." |
| 14 | A | Ghi chú "Đã xem kênh chat, không vi phạm" → **Bác bỏ** → hộp **Bác bỏ báo cáo?** → **Bác bỏ** | Báo cáo rời tab Đang mở, còn **(3)**. Bấm tab **Bác bỏ**: thấy báo cáo đó, có tên người xử lý, thời điểm và ghi chú | "Bác bỏ thì nội dung giữ nguyên. Mọi quyết định đều lưu lại ai làm, lúc nào, vì sao." |

### D3. Kiểm duyệt bài và cộng đồng (1,5 phút)

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 15 | A | Thanh bên **4 Quản lý bài & Kiểm duyệt** → ô tìm gõ `đề thi` → tab **Đã gỡ** | Dòng bài BÁN ĐỀ THI, trạng thái **Đã gỡ**, nút **Khôi phục** | "Đây là toàn bộ bài trên hệ thống, admin tìm và lọc được." |
| 16 | A | **Khôi phục** | Bài rời tab Đã gỡ. Tab **Tất cả** thấy nó **Đang hiển thị** | "Gỡ là xóa mềm, gỡ nhầm thì khôi phục được." |
| 17 | A | Trên dòng đó bấm **Gỡ bài** → hộp **Gỡ bài viết?** → **Gỡ bài** | Bài về lại trạng thái **Đã gỡ** | "Gỡ trực tiếp ở đây cũng phải xác nhận." |
| 18 | A | Xóa ô tìm, tab **Tất cả**, tích **Chỉ bài đang bị báo cáo** | Còn đúng 1 bài: "Tuyển cộng tác viên online…", cột báo cáo = **2** (Linh và Bùi Thu Hương) | "Lọc nhanh những bài đang có người báo cáo." |
| 19 | A | Thanh bên **2 Quản lý nhóm & Cộng đồng** → tab **Chờ duyệt (1)** | Dòng "CTF & An toàn thông tin", loại Sở thích, người tạo Đỗ Quốc Khánh, nút **Duyệt** và **Từ chối** | "Cộng đồng do sinh viên đề xuất phải được admin duyệt mới hiện ra." |
| 20 | A | **Duyệt** → hộp **Duyệt cộng đồng?** → **Duyệt** | Tab Chờ duyệt báo "Không có cộng đồng nào chờ duyệt". Chữ **1 mới** trên thanh bên biến mất | |
| 21 | B | Thanh bên **Cộng đồng** → lọc **Sở thích** | Thấy "CTF & An toàn thông tin" | "Vừa duyệt là sinh viên thấy ngay." |
| 22 | A | **Tạo cộng đồng** → Tên `Nghiên cứu khoa học sinh viên`, Loại **Sở thích**, Phạm vi **Công khai**, Mô tả "Chia sẻ đề tài NCKH" → **Tạo cộng đồng** | Cộng đồng mới ở tab **Đang hoạt động** | "Admin cũng tạo được cộng đồng chính thức." |
| 23 | A | Trên dòng vừa tạo: **Sửa** → đổi mô tả → **Lưu thay đổi**. Rồi **Lưu trữ** → xác nhận → tab **Đã lưu trữ** → **Khôi phục** → xác nhận | Cộng đồng về lại tab Đang hoạt động | "Lưu trữ thì ẩn với mọi người nhưng giữ thành viên, khôi phục được." |

### D4. Quản lý người dùng (1,5 phút)

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 24 | A | Thanh bên **3 Quản lý người dùng** | 5 ô đầu trang: **Tổng người dùng** (khoảng 30), **Hoạt động 7 ngày**, **Bị báo cáo (≥2)**, **Khóa / Banned** = 2, **Quản trị viên** = 1 | |
| 25 | A | Ô lọc **Trạng thái: Đã khóa** | 2 dòng: Shop Tài Liệu Giá Rẻ, Tuyển Dụng Online | "Hai tài khoản này bị khóa từ báo cáo vi phạm trước đó." |
| 26 | A | Giữ bộ lọc đó, bấm **Xuất CSV** ở góc phải đầu trang | Trình duyệt tải về `nguoi-dung-<ngày>.csv`. Mở bằng Excel: tiếng Việt đúng dấu, 2 dòng dữ liệu | "Xuất đúng những người đang lọc, không chỉ trang đang xem." |
| 27 | A | Trả về **Trạng thái: Tất cả**. Ô **Tất cả trường** → chọn UIT | Bảng chỉ còn người của UIT, thanh địa chỉ có `?university=uit` | "Lọc theo trường, gửi link là ra đúng danh sách." |
| 28 | A | Ô tìm gõ `linh` → **Xem chi tiết** trên dòng Hoàng Mỹ Linh | Ngăn bên phải: UIT, số bài = 2, 2 Space "Trí tuệ nhân tạo · AI301.O21" và "Code Arena", các bài gần nhất (ví dụ "useEffect chạy 2 lần trong dev") → đóng | "Trước khi khóa ai, admin xem được người đó hoạt động thế nào." |
| 29 | A | Dòng Linh: **Thêm thao tác** (dấu ba chấm) → **Tạm khóa 7 ngày** → hộp xác nhận ghi giờ hết hạn → **Tạm khóa 7 ngày** | Nhãn trạng thái đổi thành **Tạm khóa**, dòng dưới "Đến <ngày giờ>" | "Vi phạm nhẹ thì khóa có thời hạn. Hết hạn tài khoản tự mở, không cần admin nhớ." |
| 30 | B | Bấm sang trang khác hoặc F5 → bị chặn. Thử đăng nhập lại | Báo "Tài khoản của bạn bị tạm khóa đến <ngày giờ>." | |
| 31 | A | Nút ổ khóa trên dòng Linh, giờ là **Mở khóa tài khoản** → xác nhận | Nhãn **Tạm khóa** mất. B đăng nhập lại được | "Mở khóa sớm cũng được." |
| 32 | A | Xóa ô tìm. Tích ô chọn ở 2 dòng sinh viên bất kỳ (không phải admin) | Thanh **Đã chọn: 2 tài khoản** hiện trên bảng, có nút **Bỏ chọn** và **Khóa tạm thời 7 ngày** | |
| 33 | A | **Khóa tạm thời 7 ngày** → xác nhận | Thanh báo "Đã tạm khóa 2 tài khoản.", hai dòng hiện **Tạm khóa** | "Xử lý hàng loạt, ví dụ một nhóm tài khoản spam. Tài khoản của chính admin luôn được bỏ qua." |
| 34 | A | Mở khóa lại hai người đó bằng nút ổ khóa | | |
| 35 | A | Dòng Linh: **Thêm thao tác** → **Cấp quyền Quản trị viên** → **Cấp quyền**, rồi **Bỏ quyền Quản trị viên**. Tìm `admin`: các nút trên dòng của chính mình bị mờ, rê chuột thấy "Không thể thao tác trên tài khoản của chính bạn" | | "Admin không tự khóa hay tự bỏ quyền của mình được." |

### Lưu ý cho kịch bản D

- **Thiếu giờ:** bỏ bước 3, 6, 12, 21–23, 32–35.
- **Nếu bị hỏi "gỡ bài rồi báo cáo của bài Tuyển cộng tác viên thì sao":** mở báo cáo đó ở Xử lý báo cáo → **Gỡ nội dung**. Cả 2 báo cáo đóng cùng lúc như bước 11.
- **Nếu số trên thanh bên không đổi:** bấm sang mục khác rồi quay lại. Số tải lại theo mỗi thao tác, F5 cũng được.
- **Tập lại:** các bước 4, 11, 14, 17, 20, 22 thay đổi dữ liệu (bước 29–34 tự trả lại nếu làm đủ bước mở khóa). Chạy `cd BE && npm run db:demo`, sau đó kiểm tra thanh bên hiện **1 mới** và **5**.

## 6. Phần thêm, nếu còn thời gian (khoảng 4 phút)

### Gợi ý phù hợp (F16, 2 phút)

Ưu tiên phần này nếu chỉ còn thời gian cho một mục. Mật khẩu `demo1234`. Số liệu dưới đây là của dữ liệu ở bước chuẩn bị 1.8.

| # | Cửa sổ | Thao tác | Màn hình phải thấy | Nói |
|---|---|---|---|---|
| 1 | B | Đăng nhập `demo@studyhub.vn` → **Bảng tin**, chỉ vào mục **Gợi ý cho bạn** | 3 thẻ, trong đó Expense Tracker ghi **Rất phù hợp**, "Khớp 2/3 kỹ năng: React, PostgreSQL", "Trình độ phù hợp", "Cùng trường HCMUTE" | "Không cần tìm hay lọc, nhóm phù hợp hiện sẵn, và luôn nói rõ vì sao. Điểm tính theo luật cố định, không dùng AI." |
| 2 | A | Đăng nhập `minh@studyhub.vn` → bài Expense Tracker trên Bảng tin → **Xem đồng đội phù hợp** | Mục **Đồng đội phù hợp**, Sinh viên Demo đứng đầu, cùng các lý do như ở cửa sổ B | "Chủ nhóm cũng không phải ngồi chờ người xin vào." |
| 3 | A | Bấm **Mời** ở Sinh viên Demo → **Gửi lời mời** → **Xong** | Nút đổi thành **Đã mời**. Chuông bên B hiện số | |
| 4 | B | Bấm chuông → thông báo "Trần Quang Minh mời bạn vào Expense Tracker" → **Chấp nhận** | Vào thẳng Space Expense Tracker | "Từ gợi ý đến làm việc cùng nhau chỉ vài lần bấm." |

Nếu đã chạy kịch bản B bằng tài khoản Demo, thẻ nhóm học vừa vào sẽ không còn trong gợi ý. Đó là đúng.

### Khác (2 phút)

- **Trong chat:** trả lời một tin, sửa tin, gửi `**in đậm**` và `` `code` ``, đính kèm ảnh. Chủ nhóm xóa tin của thành viên.
- **Mất mạng:** tắt Wi-Fi ở cửa sổ B → banner "Đang kết nối lại…". Bên A gửi 2 tin. Bật Wi-Fi lại → B tự có đủ 2 tin, không trùng.
- **Quản lý nhóm:** bánh răng ở danh sách kênh → **Quản lý kênh** (tạo kênh `frontend`) → **Thành viên** → **Mời ra**. Màn chat bên kia đóng ngay.

## 7. Nếu có sự cố

| Sự cố | Cách xử lý |
|---|---|
| Trang báo lỗi tải dữ liệu, không đăng nhập được | Kiểm tra Docker đang chạy (`docker compose up -d db`), BE còn chạy (`http://localhost:3000/health`) |
| Tin nhắn không hiện realtime | F5 cửa sổ bên nhận. Tin đã lưu nên vẫn hiện. Nói tiếp, rồi kiểm tra lại BE sau buổi demo |
| Email đã dùng khi đăng ký | Đổi số trong email (`an.demo2@…`) |
| Không thấy thư chứa mã | Kiểm tra Mailpit đang chạy (`docker compose up -d mailpit`) và `BE/.env` có đủ các dòng `SMTP_*`. Nếu để trống `SMTP_*` thì mã in ở terminal BE |
| Báo phải chờ khi gửi lại mã | Mỗi email cách nhau 60 giây, tối đa 5 mã mỗi giờ. Dùng email khác cho nhanh (`an.demo2@…`) |
| Không kịp thời gian / máy hỏng | Chiếu video dự phòng ở bước 1.6 |

## 8. Sau buổi demo

Chạy `cd BE && npm run db:reset` nếu cần trả lại dữ liệu sạch, rồi `npm run db:seed:extra` nếu muốn giữ dữ liệu đông người dùng.
