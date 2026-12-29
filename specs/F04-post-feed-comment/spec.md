# F04 — Bài viết, Feed, Bình luận, Like

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 2, phần còn lại có chủ đích ở mục 11) |
| **Ưu tiên** | P1 |
| **Người viết** | Trưởng nhóm (bản nháp đầu từ PRD và FE hiện có) |
| **Phụ trách** | BE: BE1 · FE: FE1 · Test: Tester |
| **Nguồn PRD** | Mục 12, 13, 14, 44 (phân trang, bảo mật) |
| **Phụ thuộc** | F02 (trường, môn, skill, interests của user để lọc feed). F03 (community và quyền xem). F05 mở rộng phần bài tuyển |

## 1. Mục tiêu

Cho sinh viên đăng, xem, bình luận và thích bài viết, với một bảng tin ưu tiên nội dung liên quan tới trường, môn học, community và kỹ năng của họ. Đây là bước **Discover** trong core loop, và là nơi bài tuyển (F05) xuất hiện để người khác tìm thấy.

FE đã có giao diện và mock cho phần này (`FE/src/features/posts`). Spec giữ các endpoint FE đang gọi, và chuẩn hóa dữ liệu theo `openapi.yaml`.

## 2. Phạm vi

**Trong phạm vi**
- Tạo, xem, sửa, xóa bài. Năm loại bài; F04 lo phần chung và bài `GENERAL`, `QUESTION`.
- Tag, ảnh và file đính kèm bài viết. Upload file dùng chung cho cả chat (F09).
- Bảng tin trang chủ theo luật (rule-based), bảng tin của một community, bài của một người.
- Bình luận và trả lời bình luận (1 cấp), sửa, xóa.
- Like (một loại reaction duy nhất), bật / tắt.

**Ngoài phạm vi**
- Share / Repost (P2), nhiều loại reaction (P3), xếp hạng feed nâng cao (P3).
- Thông tin tuyển và nút xin vào: F05, F07.
- Tìm kiếm có bộ lọc: F06. F04 chỉ có lọc đơn giản theo community, tác giả, môn.
- Report bài và bình luận: F12.
- Thông báo: F04 chỉ phát sự kiện (BR-F04-14).

## 3. User story

- **US-F04-01:** Là sinh viên, tôi muốn đăng bài hoặc câu hỏi kèm ảnh, file và tag, để chia sẻ kiến thức và hỏi bài.
- **US-F04-02:** Là sinh viên, tôi muốn trang chủ hiện bài từ community tôi tham gia, trường tôi học, môn tôi đang học và công nghệ tôi quan tâm, để không phải lục tìm.
- **US-F04-03:** Là sinh viên, tôi muốn bình luận và trả lời bình luận, để trao đổi ngay dưới bài.
- **US-F04-04:** Là tác giả, tôi muốn sửa hoặc xóa bài và bình luận của mình.
- **US-F04-05:** Là sinh viên, tôi muốn bấm thích bài viết.

## 4. Luật nghiệp vụ

**Bài viết**
- **BR-F04-01:** Nội dung bài 10–5000 ký tự, là văn bản thuần (giữ xuống dòng). FE hiển thị dạng text, tự nhận đường link; không render HTML từ nội dung.
- **BR-F04-02:** Tiêu đề `title` tùy chọn, tối đa 150 ký tự. Bài tuyển dùng tên project hoặc môn học làm tiêu đề hiển thị (F05).
- **BR-F04-03:** Tag: tối đa 8, mỗi tag 1–30 ký tự, chỉ gồm chữ, số và `. _ + -`; bỏ dấu `#` ở đầu; không trùng lặp (không phân biệt hoa thường). Khớp hàm `normalizeTag` của FE.
- **BR-F04-04:** Đính kèm: tối đa 4 ảnh (JPEG, PNG, WebP, GIF, mỗi ảnh ≤ 5 MB) và 3 file (PDF, DOCX, PPTX, XLSX, ZIP, mỗi file ≤ 10 MB) mỗi bài. File phải được upload trước qua `/uploads` bởi chính người đăng, và chưa gắn vào bài hay tin nhắn nào khác.
- **BR-F04-05:** Đăng vào community: người đăng phải là thành viên community đó (F03).
- **BR-F04-06:** Ai xem được bài:
  - Bài không thuộc community: mọi user đã đăng nhập.
  - Bài trong community (mọi mức hiển thị): chỉ thành viên, và tác giả (BR-F03-12, từ 24/12).

  Người không có quyền xem bài trong community đang hoạt động nhận 403 `COMMUNITY_MEMBERS_ONLY` (kèm tên community để mời tham gia); bài đã xóa hoặc community đã lưu trữ thì 404.
- **BR-F04-07:** Chỉ tác giả sửa được bài. Không đổi được loại bài và community sau khi tạo. Bài đã sửa hiện "đã chỉnh sửa".
- **BR-F04-08:** Tác giả hoặc Admin xóa được bài. Xóa là xóa mềm: bài biến mất khỏi mọi danh sách, gọi xem trả 404. Bình luận và like của bài cũng ẩn theo. Nếu bài tuyển đã có Space, Space **vẫn hoạt động**, chỉ mất liên kết tới bài nguồn.

**Bảng tin**
- **BR-F04-09:** Bảng tin trang chủ gồm các bài mà người xem có quyền xem (BR-F04-06) và thỏa **ít nhất một** điều kiện:
  1. Thuộc community người xem đã tham gia.
  2. Tác giả cùng trường với người xem.
  3. Là bài nhóm học của môn người xem đang học.
  4. Có tag hoặc tech stack trùng với skill hoặc interest của người xem.
  5. Do chính người xem đăng.

  Sắp xếp mới nhất trước. Không chấm điểm hay xếp hạng trong MVP.
- **BR-F04-10:** Nếu người xem chưa có trường, môn, community, skill hay interest nào (vừa đăng ký), bảng tin hiện mọi bài người đó xem được, mới nhất trước.
- **BR-F04-11:** Mọi danh sách bài và bình luận phân trang bằng cursor (constitution mục 3.6), mặc định 20 mục. Bài mới đăng trong lúc đang cuộn không làm lặp hay mất bài ở trang sau.

**Bình luận và like**
- **BR-F04-12:** Bình luận 1–2000 ký tự, văn bản thuần. Chỉ có 1 cấp trả lời: trả lời một phản hồi thì phản hồi mới gắn vào bình luận gốc. Bình luận gốc sắp **mới nhất trước** (bình luận vừa gửi hiện trên cùng, như FE); phản hồi sắp cũ nhất trước.
- **BR-F04-13:** Tác giả sửa được bình luận của mình. Tác giả hoặc Admin xóa được. Xóa bình luận gốc còn phản hồi thì giữ chỗ với nội dung "Bình luận đã bị xóa" và giữ các phản hồi; không còn phản hồi thì ẩn hẳn.
- **BR-F04-14:** Mỗi user like một bài tối đa một lần; bấm lại là bỏ like. `likeCount` và `commentCount` luôn khớp dữ liệu thật (không tính bình luận đã xóa).
- **BR-F04-15:** Sau khi lưu thành công, phát sự kiện cho F11:

  | Sự kiện | Gửi cho | Ghi chú |
  |---|---|---|
  | `COMMENT_CREATED` | tác giả bài | không gửi nếu tự bình luận bài mình |
  | `REPLY_CREATED` | tác giả bình luận gốc | không gửi nếu tự trả lời mình |
- **BR-F04-16:** Gắn thẻ bạn bè trong bài viết:
  - Gõ `@` trong ô nội dung → gợi ý người theo tên (`GET /users/search`): chỉ thông tin công khai, không có chính mình và tài khoản bị khóa, người cùng trường xếp trước.
  - Bài lưu danh sách người được gắn thẻ (`mentionIds`, tối đa 20). Khi gửi, FE chỉ giữ người mà "@Tên" còn trong nội dung.
  - Thẻ bài hiện "@Tên" thành liên kết tới trang cá nhân. Thông báo cho người được gắn thẻ thuộc F11.
- **BR-F04-17:** Dọn dữ liệu tạm. File đã upload mà không gắn vào bài hay tin nhắn nào sau `UPLOAD_ORPHAN_HOURS` giờ (mặc định 24) thì bị xóa cả bản ghi lẫn file; file đã gắn rồi bị gỡ khỏi bài khi sửa bài cũng tính là mồ côi. File nằm trong thư mục upload mà không có bản ghi, cũ hơn cùng mốc, cũng bị xóa. Không đụng tới ảnh hồ sơ (`uploads/profile`, F02 tự xóa ảnh cũ khi đổi). Cùng lúc xóa đăng ký chờ nhập mã quá 24 giờ (F14b) và mã đặt lại mật khẩu (F01) đã hết hạn quá một ngày. Việc dọn chạy khi BE khởi động, rồi mỗi giờ một lần; chạy tay bằng `npm run uploads:cleanup`.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Loại `type` | Có | `GENERAL`, `QUESTION`, `FIND_TEAMMATE`, `FIND_PROJECT`, `FIND_STUDY_GROUP` | Không đổi sau khi tạo |
| Tiêu đề `title` | Không | ≤ 150 ký tự | BR-F04-02 |
| Nội dung `content` | Có | 10–5000 ký tự | BR-F04-01 |
| Tag `tags` | Không | ≤ 8, BR-F04-03 | |
| Đính kèm `attachmentIds` | Không | BR-F04-04 | id trả về từ `/uploads` |
| Community `communityId` | Không | BR-F04-05 | Không đổi sau khi tạo |
| Bình luận `content` | Có | 1–2000 ký tự | |
| Trả lời `parentId` | Không | id một bình luận của cùng bài | BR-F04-12 |

## 6. Luồng chính

**Đăng bài**
1. User bấm "Tạo bài viết", chọn loại, nhập nội dung, thêm tag và đính kèm (file upload ngay khi chọn, có thanh tiến độ), bấm "Đăng".
2. Bài hiện đầu bảng tin của người đăng.

**Xem bảng tin**
1. Trang chủ tải 20 bài đầu theo BR-F04-09. Cuộn tới cuối thì tải tiếp.
2. Mỗi bài hiện tác giả, trường, thời gian, nội dung (rút gọn nếu dài), ảnh, tag, số like, số bình luận.

**Bình luận**
1. User mở bài, viết bình luận, gửi. Bình luận hiện ngay ở cuối danh sách.
2. User bấm "Trả lời" dưới một bình luận, gửi phản hồi.

## 7. Tiêu chí nghiệm thu

**Bài viết**
- **AC-F04-01:** *Given* user đã đăng nhập *When* tạo bài `GENERAL` có nội dung 10 ký tự, 2 tag và 1 ảnh đã upload *Then* nhận 201, bài có đúng tag, có 1 đính kèm loại ảnh, `likeCount = 0`, `commentCount = 0`, `likedByMe = false`.
- **AC-F04-02:** *Given* nội dung 9 ký tự, hoặc 9 tag, hoặc tag có khoảng trắng ở giữa *When* tạo bài *Then* nhận 400, `fieldErrors` chỉ đúng trường lỗi.
- **AC-F04-03:** *Given* `tags = ["#React", "react", "Node.js"]` *When* tạo bài *Then* lưu thành `["React", "Node.js"]`.
- **AC-F04-04:** *Given* id đính kèm do user khác upload, hoặc đã gắn vào bài khác *When* tạo bài *Then* nhận 400 với lỗi ở `attachmentIds`.
- **AC-F04-05:** *Given* user không phải thành viên community X *When* đăng bài vào X *Then* nhận 403.
- **AC-F04-06:** *Given* bài trong community (kể cả `PUBLIC`) *When* người ngoài community gọi xem bài *Then* nhận 403 `COMMUNITY_MEMBERS_ONLY` kèm `details.community`; bài cũng không có trong bảng tin hay danh sách bài của tác giả mà người đó xem.
- **AC-F04-07:** *Given* tác giả sửa nội dung bài *When* lưu *Then* nội dung đổi, `updatedAt > createdAt`, loại bài và community giữ nguyên dù request có gửi giá trị khác.
- **AC-F04-08:** *Given* user không phải tác giả *When* sửa bài *Then* nhận 403. *When* xóa bài và không phải Admin *Then* nhận 403.
- **AC-F04-09:** *Given* bài tuyển đã có Space *When* tác giả xóa bài *Then* gọi xem bài nhận 404, Space vẫn mở được và thành viên vẫn chat được.

**Bảng tin**
- **AC-F04-10:** *Given* Lan (HCMUTE, đang học CSDL, interest React) và các bài: (a) bài của người cùng trường, (b) bài nhóm học CSDL của trường khác, (c) bài tag React của trường khác, (d) bài tag Flutter của trường khác ngoài community của Lan *When* Lan mở trang chủ *Then* thấy (a), (b), (c), không thấy (d).
- **AC-F04-11:** *Given* user mới chưa có dữ liệu học thuật, skill, interest, community *When* mở trang chủ *Then* thấy mọi bài user đó được xem, mới nhất trước.
- **AC-F04-12:** *Given* có 45 bài phù hợp *When* tải lần lượt 3 trang, mỗi trang 20 *Then* nhận 20, 20, 5 bài, không trùng, `nextCursor` của trang cuối là `null`.
- **AC-F04-13:** *Given* đang ở trang 1 thì có bài mới đăng *When* tải trang 2 *Then* trang 2 không lặp bài nào của trang 1.
- **AC-F04-14:** *Given* `GET /posts?communityId=X` *Then* chỉ trả bài thuộc community X (nếu người xem có quyền xem X). `GET /posts?authorId=U` chỉ trả bài của U mà người xem có quyền xem.

**Bình luận và like**
- **AC-F04-15:** *Given* bài có bình luận gốc C *When* B trả lời C, rồi A trả lời phản hồi của B *Then* cả hai phản hồi có `parentId = C`, `C.replyCount = 2`, `commentCount` của bài tăng 3 (tính cả C).
- **AC-F04-16:** *Given* bình luận gốc C có 2 phản hồi *When* tác giả xóa C *Then* C vẫn hiện với nội dung "Bình luận đã bị xóa", 2 phản hồi còn nguyên, `commentCount` giảm 1.
- **AC-F04-17:** *Given* user không phải tác giả bình luận *When* sửa *Then* nhận 403. *When* xóa và không phải Admin *Then* nhận 403.
- **AC-F04-18:** *Given* B chưa like bài *When* B like hai lần liên tiếp *Then* sau lần 1: `likedByMe = true`, `likeCount` tăng 1; sau lần 2: `likedByMe = false`, `likeCount` về như cũ.
- **AC-F04-19:** *Given* hai user like cùng lúc *When* cả hai request xong *Then* `likeCount` tăng đúng 2.

**Upload**
- **AC-F04-20:** *Given* ảnh PNG 2 MB *When* upload *Then* nhận 201 với `id`, `url`, `kind = IMAGE`. *Given* file 11 MB hoặc file `.exe` *When* upload *Then* nhận 400.
- **AC-F04-21:** *Given* nội dung bài chứa `<script>alert(1)</script>` *When* xem bài trên FE *Then* chuỗi hiện nguyên văn dạng chữ, không chạy script.

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F04` (tạo và xem bài dùng chung với F05):

| Method | Path | Mục đích |
|---|---|---|
| GET | `/posts` | Bảng tin trang chủ, hoặc lọc theo `communityId`, `authorId`, `subjectId` |
| POST | `/posts` | Tạo bài |
| GET | `/posts/{postId}` | Xem chi tiết |
| PATCH | `/posts/{postId}` | Tác giả sửa phần chung (tiêu đề, nội dung, tag, đính kèm) |
| DELETE | `/posts/{postId}` | Tác giả hoặc Admin xóa |
| POST | `/posts/{postId}/like` | Bật / tắt like |
| GET | `/posts/{postId}/comments` | Danh sách bình luận gốc, hoặc phản hồi của một bình luận (`parentId`) |
| POST | `/posts/{postId}/comments` | Bình luận hoặc trả lời |
| PATCH | `/comments/{commentId}` | Tác giả sửa bình luận |
| DELETE | `/comments/{commentId}` | Tác giả hoặc Admin xóa bình luận |
| POST | `/uploads` | Upload ảnh hoặc file (dùng cho bài viết và tin nhắn) |

## 9. Giao diện

Đã có trong FE: `FeedPage`, `PostDetailPage`, `PostCard`, `PostFormModal`, `CommentSection`, `CommentItem`, `CommentComposer`, `ConfirmDialog`. Việc còn lại:

- Đổi schema FE sang cấu trúc trong `openapi.yaml`: `author.universityName` thay `headline`; đính kèm; `isEdited`.
- Thêm chọn và xem trước ảnh / file trong `PostFormModal`, thanh tiến độ upload, nút gỡ.
- Lưới ảnh trong `PostCard`, danh sách file có tên và dung lượng.
- Bình luận đã xóa hiện dạng mờ "Bình luận đã bị xóa".

## 10. Câu hỏi còn mở

Không còn câu hỏi mở. Các quyết định đã chốt:

| Mã | Câu hỏi | Quyết định |
|---|---|---|
| Q-F04-01 | Tác giả bài có xóa được bình luận người khác dưới bài mình không? | Không trong MVP; dùng report (F12) |
| Q-F04-02 | Bài viết có hỗ trợ Markdown không? | Không; văn bản thuần có nhận link (BR-F04-01). Markdown chỉ dùng trong chat (F09) |

## 11. Trạng thái triển khai (tuần 2)

Đã làm: mọi endpoint ở mục 8, bảng tin theo BR-F04-09/10, xóa mềm, giữ chỗ bình luận đã xóa, upload ảnh / file và hiển thị trên FE. Test API: `BE/src/test/api/post.api.test.ts` phủ AC-F04-01 → 08, 10, 12, 13, 15 → 20.

Tuần 3 (F05) đã xong tạo bài `FIND_*` và BR-F04-09 điều kiện 3 (so theo `subjectId` của bài nhóm học).

Còn lại, có chủ đích:

| Mục | Lý do / khi nào làm |
|---|---|
| AC-F04-09 (xóa bài tuyển vẫn giữ Space) | Cần F05 + F07 |
| Thông báo khi được gắn thẻ (BR-F04-16) | F11 bản tối thiểu (tuần 7) chỉ gồm sự kiện của F07; dữ liệu đã có ở bảng `post_mentions` |
| BR-F04-15 (sự kiện cho F11) | Ngoài phạm vi F11 bản tối thiểu; đã đánh dấu chỗ phát sự kiện trong `comment.service.ts` |
| Thanh tiến độ upload | FE hiện "Đang tải…" cho từng file, chưa có phần trăm |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Tạo bản nháp từ PRD v1.0 và FE `features/posts` hiện có | Trưởng nhóm |
| 21/12/2026 | BR-F04-12: bình luận gốc mới nhất trước (giữ hành vi FE). Thêm mục 11 trạng thái triển khai | Trưởng nhóm |
| 21/12/2026 | Thêm BR-F04-16 gắn thẻ bạn bè (@tên) và nút chèn emoji trong form bài viết | Trưởng nhóm |
| 22/12/2026 | Đổi trạng thái thành Đã triển khai; cập nhật mục 11 sau khi có F11 bản tối thiểu | Trưởng nhóm |
| 24/12/2026 | BR-F04-06 / AC-F04-06: bài trong community chỉ thành viên xem, người ngoài nhận 403 `COMMUNITY_MEMBERS_ONLY` (BR-F03-12) | Trưởng nhóm |
| 24/12/2026 | BR-F04-17: dọn file upload mồ côi và mã hết hạn (`BE/src/services/cleanup.service.ts`, test `cleanup.api.test.ts`) | Trưởng nhóm |
