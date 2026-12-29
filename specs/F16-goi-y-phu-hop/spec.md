# F16 — Gợi ý nhóm và đồng đội phù hợp

| | |
|---|---|
| **Trạng thái** | Đã triển khai (29/12) |
| **Ưu tiên** | P2 (ngoài kế hoạch MVP ban đầu) |
| **Người viết** | Như Quỳnh |
| **Phụ thuộc** | F02 (kỹ năng, trình độ, môn đang học), F05 (bài tuyển), F06 (thẻ nhóm và thẻ người), F07 (xin vào, lời mời) |

## 1. Mục tiêu

Hiện sinh viên phải tự tìm và tự lọc. F16 đưa sẵn nhóm và người phù hợp, **kèm lý do**, để bước "Find" trong Discover → Find → Connect → Collaborate nhanh hơn. Điểm tính theo luật cố định, không dùng AI, nên lúc nào cũng giải thích được vì sao có gợi ý.

## 2. Phạm vi

**Trong phạm vi**
- **Nhóm cho tôi:** mục "Gợi ý cho bạn" ở đầu Bảng tin.
- **Đồng đội cho nhóm tôi:** danh sách người phù hợp trong trang chi tiết bài tuyển, chỉ chủ bài thấy, có nút "Mời".
- Lối vào để cập nhật môn đang học sau onboarding.

**Ngoài phạm vi**
- AI, học theo hành vi người dùng.
- Gợi ý đồng đội khi chưa có bài tuyển, gợi ý kết bạn, gợi ý cộng đồng.
- Thông báo hay email gợi ý, nút "Không quan tâm".
- Đổi thứ tự Bảng tin (BR-F04-09 giữ nguyên).

## 3. User story

- **US-F16-01:** Là sinh viên, tôi muốn thấy các nhóm hợp với kỹ năng và môn học của mình ngay khi mở app, để không phải tự lọc.
- **US-F16-02:** Là chủ bài tuyển, tôi muốn thấy ai hợp với nhóm mình và mời họ luôn, để không phải ngồi chờ người xin vào.
- **US-F16-03:** Là người xem gợi ý, tôi muốn biết vì sao được gợi ý, để tự quyết định có tin hay không.

## 4. Luật nghiệp vụ

### 4.1. Chấm điểm

Bài project không ghi môn học; bài nhóm học không ghi kỹ năng và trình độ. Vì vậy có hai bảng điểm, mỗi bảng cộng lại 100.

| Tiêu chí | Project | Nhóm học | Cách tính |
|---|---|---|---|
| Kỹ năng | 70 | – | 70 × số tech khớp / tổng số tech của bài |
| Trình độ | 15 | – | 15 × tỉ lệ kỹ năng **đã khớp** có trình độ từ mức thấp nhất bài yêu cầu trở lên |
| Môn học | – | 75 | Đang học môn của nhóm |
| Trường | 15 | 25 | Project: cùng trường với chủ bài. Nhóm học: cùng trường ghi trên bài |

- **BR-F16-01:** Project phải khớp ít nhất 1 kỹ năng, nhóm học phải cùng môn. Chỉ cùng trường thì không gợi ý.
- **BR-F16-02:** Tiêu chí bài không ghi thì bỏ khỏi cả tử và mẫu. Ví dụ bài không ghi trình độ: điểm = tổng × 100 / 85.
- **BR-F16-03:** Điểm làm tròn tới số nguyên. Dưới 25 thì ẩn, từ 70 là "Rất phù hợp", còn lại là "Phù hợp".
- **BR-F16-04:** Điểm cao trước. Bằng điểm thì:
  - Nhóm: bài mới hơn trước.
  - Người: ai có bài "Tìm project" mà chủ bài xem được thì lên trước, rồi tới cùng ngành với chủ bài, rồi theo `id` để thứ tự ổn định.
- **BR-F16-05:** So tên kỹ năng không phân biệt hoa thường, dấu, khoảng trắng, `.`, `-`, `_`. Các tên sau là một: `node` = `nodejs`, `reactjs` = `react`, `postgres` = `postgresql`, `ts` = `typescript`, `js` = `javascript`, `golang` = `go`, `dotnet` = `.net`. `C`, `C++`, `C#` là ba kỹ năng khác nhau.
- **BR-F16-06:** Chỉ nêu lý do đúng. "Trình độ phù hợp" chỉ hiện khi **mọi** kỹ năng đã khớp đều đạt. Không hiện điểm số trên giao diện.
- **BR-F16-07:** Môn học so theo tên bỏ dấu, vì mỗi trường có bản ghi môn riêng. Cùng tên môn nhưng khác trường thì vẫn được gợi ý, chỉ mất điểm trường.

### 4.2. Ai và bài nào được gợi ý

- **BR-F16-08 — Nhóm cho tôi:** chỉ bài đang `RECRUITING` mà tôi có quyền xem (BR-F04-06). Bỏ:
  - bài của mình, bài của chủ đã bị khóa tài khoản;
  - nhóm tôi đã vào hoặc đã chặn tôi;
  - bài tôi đang xin vào hoặc từng bị từ chối;
  - bài đang có lời mời chờ tôi trả lời.
- **BR-F16-09 — Đồng đội cho nhóm tôi:** chỉ tài khoản sinh viên đang hoạt động. Bỏ:
  - chính chủ bài, thành viên của nhóm, người bị chặn khỏi nhóm;
  - người đang xin vào hoặc từng bị từ chối;
  - người đang được mời hoặc đã từ chối lời mời.
- **BR-F16-10:** Bài trong cộng đồng chỉ gợi ý thành viên đang hoạt động của cộng đồng đó, vì người ngoài không mở được bài.
- **BR-F16-11:** Chỉ chủ bài xem được danh sách đồng đội. Không trả email, MSSV hay danh sách môn của người khác; lý do về môn chỉ nói tới môn của chính nhóm đó.

## 5. Dữ liệu

Dùng dữ liệu đã có, người dùng không phải nhập thêm: kỹ năng, trình độ, trường, ngành (hồ sơ F02), môn đang học (F02), thông tin tuyển (F05). Gợi ý tính lại mỗi lần gọi, không lưu.

## 6. Luồng chính

**Nhóm cho tôi**
1. Lan mở Bảng tin, thấy "Gợi ý cho bạn" với bài Expense Tracker: "Phù hợp", "Khớp 1/3 kỹ năng: React", "Trình độ phù hợp", "Cùng trường HCMUTE".
2. Lan bấm vào thẻ, xem bài tuyển và gửi yêu cầu tham gia (F07). Lần sau mở Bảng tin, bài này không còn trong gợi ý.

**Đồng đội cho nhóm tôi**
1. Minh mở bài tuyển của mình, thấy mục "Đồng đội phù hợp".
2. Minh bấm "Mời" ở một người, nhập lời nhắn rồi gửi (F07). Thẻ chuyển thành "Đã mời".

**Hồ sơ còn trống**
1. An chưa có kỹ năng và chưa chọn môn nên không có gợi ý. Mục gợi ý mời An bổ sung, kèm liên kết tới đúng chỗ sửa.

## 7. Tiêu chí nghiệm thu

**Chấm điểm**
- **AC-F16-01:** *Given* bài cần 4 kỹ năng, tôi có 3, đủ trình độ, cùng trường *Then* 83 điểm, `fit = HIGH`, lý do khớp 3/4 kèm đúng tên kỹ năng.
- **AC-F16-02:** *Given* bài Expense Tracker (React, .NET, PostgreSQL; Beginner / Intermediate; HCMUTE) *Then* tài khoản Demo được 77, Lan được 53, Khoa không được gợi ý.
- **AC-F16-03:** *Given* bài không ghi trình độ *Then* không bị trừ điểm và không có lý do trình độ.
- **AC-F16-04:** *Then* "NodeJS" khớp "Node.js"; "C" không khớp "C++" hay "C#".
- **AC-F16-05:** *Given* nhóm học cùng môn *Then* cùng trường được 100, khác trường được 75. Khác môn thì không gợi ý.

**Quyền và lọc**
- **AC-F16-06:** *Given* từng trường hợp phải bỏ ở BR-F16-08 *When* gọi gợi ý nhóm *Then* bài đó không xuất hiện.
- **AC-F16-07:** *Given* bài hợp với tôi nằm trong cộng đồng tôi chưa vào *Then* bài không xuất hiện và không lộ tên.
- **AC-F16-08:** *Given* từng trường hợp phải bỏ ở BR-F16-09, BR-F16-10 *When* chủ bài gọi gợi ý đồng đội *Then* người đó không xuất hiện.
- **AC-F16-09:** *Given* tôi không phải chủ bài *When* gọi gợi ý đồng đội *Then* nhận 403. Response cho chủ bài không có email, MSSV.

**Giao diện**
- **AC-F16-10:** *Given* hồ sơ chưa có kỹ năng hoặc môn học *Then* `missing` ghi đúng phần thiếu; nếu không có gợi ý nào thì hiện lời mời bổ sung kèm liên kết.
- **AC-F16-11:** *Given* API gợi ý lỗi *Then* Bảng tin vẫn hiện bài viết bình thường, mục gợi ý có nút thử lại.
- **AC-F16-12:** E2E: A đăng bài cần React → B có React thấy bài kèm lý do; A thấy B, bấm Mời → B chấp nhận và vào Space.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F16`:

| Method | Path | Mục đích |
|---|---|---|
| GET | `/suggestions/groups` | Nhóm phù hợp với người đang đăng nhập |
| GET | `/posts/{postId}/suggested-members` | Người phù hợp với bài tuyển, chỉ chủ bài |

Hai endpoint trả danh sách đầu bảng theo `limit` (mặc định 6, tối đa 20), không phân trang. Bài `FULL` hoặc `CLOSED` trả danh sách rỗng.

## 9. Giao diện

- **"Gợi ý cho bạn"** nằm ngay dưới ô đăng bài: 3 thẻ, nút "Xem thêm" mở đủ 6.
- **"Đồng đội phù hợp"** nằm dưới bài tuyển, chỉ khi người xem là chủ bài và bài đang tuyển. Bài tuyển của mình trên Bảng tin có liên kết "Xem đồng đội phù hợp".
- Câu lý do: "Khớp 3/4 kỹ năng: React, Docker, PostgreSQL" · "Trình độ phù hợp" · "Cùng môn Cơ sở dữ liệu" (với người: "Đang học Cơ sở dữ liệu") · "Cùng trường HCMUTE".
- **Trạng thái:** đang tải (khung chờ), lỗi (báo gọn kèm "Thử lại"), hồ sơ trống (mời bổ sung). Hồ sơ đủ mà không có nhóm hợp thì ẩn cả mục.
- Trang Sửa hồ sơ có liên kết "Cập nhật môn đang học" tới `/onboarding`.

## 10. Câu hỏi còn mở

Không có câu hỏi chặn. Trọng số ở mục 4.1 do nhóm tự đặt, sẽ chỉnh sau khi hỏi người dùng thử.

| Câu hỏi | Quyết định |
|---|---|
| Có trái với `constitution.md` không? | Không. Gợi ý **bằng AI** vẫn ngoài phạm vi; F16 dùng luật cố định |
| Gợi ý đồng đội khi chưa có bài tuyển? | Không làm: chưa biết nhóm cần gì thì chỉ tìm được người giống mình |
| Hiện điểm số? | Không, chỉ hiện nhãn và lý do |
| Người giỏi hơn mức bài yêu cầu? | Vẫn tính là phù hợp |
| Môn trùng tên khác trường? | Vẫn tính cùng môn (BR-F16-07) |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 28/12/2026 | Tạo bản đầu kèm OpenAPI; luật chấm điểm `match.policy.ts` | Như Quỳnh |
| 28/12/2026 | Xong API, giao diện và E2E (kịch bản J). Đo với 300 bài, 1.000 tài khoản trên máy local: p95 dưới 50 ms | Như Quỳnh |
| 29/12/2026 | Duyệt và merge vào `dev` (#56); mục "Đồng đội phù hợp" chỉ tự cuộn tới một lần cho mỗi lần bấm liên kết | Trưởng nhóm |
