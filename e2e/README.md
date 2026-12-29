# E2E — kịch bản demo

Playwright chạy các kịch bản ở PRD mục 43 trên BE thật, chỉ thao tác qua giao diện, với tài khoản mới tạo mỗi lần chạy:

| Test | Kịch bản |
|---|---|
| `tests/scenario-a.spec.ts` | A đăng ký → thêm kỹ năng React → đăng Find Teammate → B tìm "React" → xin vào → A chấp nhận → Space → chat realtime → F5 vẫn còn tin |
| `tests/scenario-b.spec.ts` | A đăng Find Study Group (HCMUTE, Cơ sở dữ liệu, HK1, Teacher A, lớp DB01-…) → B lọc đúng môn / lớp / giảng viên / học kỳ → xin vào → chấp nhận → Space → chat |
| `tests/scenario-h.spec.ts` | F14b: email ngoài trường bị từ chối → đăng ký bằng email HCMUTE, nhập mã → vào được cộng đồng nội bộ trường, hồ sơ có huy hiệu |
| `tests/scenario-j.spec.ts` | F16: B được mời bổ sung hồ sơ → thêm kỹ năng → Bảng tin gợi ý bài của A kèm lý do → A thấy B trong "Đồng đội phù hợp", mời → B chấp nhận → Space |

Mỗi test đăng ký bằng `e2e-*@student.hcmute.edu.vn`. Mã thật nằm trong email, nên test đặt mã đã biết vào database bằng `BE/src/db/e2e-signup-code.ts`. Để trống `SMTP_*` hoặc trỏ tới Mailpit khi chạy E2E, đừng dùng SMTP thật: mail sẽ gửi tới địa chỉ không có người nhận.

Test cũng fail nếu trang có lỗi JS hoặc API trả 5xx.

## Chạy

1. Database đã migrate và seed, BE chạy ở cổng 3000 (`cd BE && npm run dev`).
2. FE chạy ở cổng 5173 và gọi BE thật (`cd FE && npm run dev`, với `VITE_REAL_API_FEATURES` như `.env.example`).
3. Trong thư mục này:

   ```sh
   npm install
   npx playwright install chromium   # một lần; hoặc dùng trình duyệt có sẵn: PW_CHANNEL=msedge
   npm test                           # chạy 2 kịch bản
   npm run test:3x                    # mỗi kịch bản 3 lần liên tiếp (mốc tuần 7)
   npm run report                     # xem báo cáo HTML, có trace và video của test fail
   ```

Sau khi chạy, `global-teardown.ts` xóa các tài khoản có email bắt đầu bằng `e2e-` cùng bài viết và Space của họ. Đặt `E2E_KEEP_DATA=1` để giữ lại mà xem.

Biến môi trường:

| Biến | Ý nghĩa |
|---|---|
| `E2E_BASE_URL` | Địa chỉ FE, mặc định `http://localhost:5173` |
| `PW_CHANNEL` | Dùng trình duyệt có sẵn: `msedge`, `chrome` |
| `E2E_KEEP_DATA=1` | Không xóa dữ liệu sau khi chạy |
| `E2E_VIDEO=1`, `E2E_SLOWMO=300` | Quay video mọi lần chạy, chậm lại để người xem theo kịp — làm video dự phòng cho demo (`test-results/**/video.webm`) |
