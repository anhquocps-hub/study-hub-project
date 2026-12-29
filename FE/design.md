# UniSpace — Quy chuẩn thiết kế và cấu trúc Frontend

> Phiên bản: 1.9  
> Phạm vi: thư mục `FE/`  
> Công nghệ hiện tại: React 19, TypeScript, Vite, CSS Modules, shadcn/ui (Tailwind v4 tiền tố `tw:`)  
> Trạng thái: tài liệu chuẩn áp dụng cho mọi màn hình và thay đổi Frontend mới

## 1. Mục tiêu

Tài liệu này là nguồn tham chiếu chung cho UI/UX và cách tổ chức mã nguồn Frontend của UniSpace. Mọi thành viên cần tuân thủ để giao diện đồng nhất, mã nguồn dễ tìm, dễ kiểm thử và dễ mở rộng.

Luồng giá trị cốt lõi của sản phẩm:

`Sinh viên → Cộng đồng → Tìm người phù hợp → Lập nhóm → Cộng tác`

UniSpace kết hợp bảng tin học thuật kiểu mạng xã hội với không gian cộng tác theo nhóm, kênh trò chuyện và tài nguyên dùng chung.

## 2. Nguyên tắc thiết kế

1. **Rõ ràng về học thuật:** môn học, mã lớp, vai trò, kỹ năng và tiến độ phải được trình bày có cấu trúc; ưu tiên nhóm thông tin có nhãn; badge chỉ dành cho trạng thái.
2. **Tập trung và hiện đại:** nền trung tính, thẻ trắng (hoặc xám than ở theme tối), hạn chế khung và ô màu; hạn chế chi tiết trang trí gây nhiễu.
3. **Tương phản có chủ đích:** Xanh cổ vịt là màu nhấn duy nhất, chỉ dùng để nhấn hành động chính, trạng thái được chọn, liên kết và focus; không dùng tràn lan.
4. **Mật độ thông tin hợp lý:** thông tin dày nhưng phải quét nhanh được nhờ phân cấp chữ, khoảng cách và module độc lập.
5. **Nhất quán trước sáng tạo:** tái sử dụng token và component có sẵn trước khi tạo biến thể mới.
6. **Trạng thái luôn minh bạch:** mọi thao tác bất đồng bộ phải thể hiện loading, thành công, lỗi và trạng thái rỗng.
7. **Accessibility là yêu cầu bắt buộc:** giao diện phải dùng được bằng bàn phím, screen reader và trong chế độ giảm chuyển động.
8. **Không có gì giả:** không đặt nhãn trang trí mô phỏng hệ thống (mã tài liệu, "Sync", "CORE", "Đã đối soát SSO"), không đưa ra cam kết không có cơ sở, không hiện control bấm mà không làm gì. Tính năng chưa có thì không hiện; ngoại lệ duy nhất là nút "Sắp có" trong khu admin, có `aria-disabled` và tooltip.
9. **Một hành động chính trên mỗi màn hình:** cùng một hành động không xuất hiện hai lần trong cùng một khung nhìn; hành động phụ, ít dùng (sửa, xóa, báo cáo, đổi trạng thái) gom vào menu `⋯`.

## 3. Design tokens

Không hard-code màu, khoảng cách, radius hoặc shadow trong component. Token phải được khai báo tập trung bằng CSS custom properties và được sử dụng qua `var(...)`.

### 3.1. Màu nền và bề mặt

| Token | Giá trị | Mục đích |
|---|---:|---|
| `--color-surface-lowest` | `#1b1e21` / `#ffffff` | Ô nhập |
| `--color-surface` | `#17191c` / `#f7f7f5` | Nền chính của ứng dụng, sidebar |
| `--color-surface-low` | `#1d2023` / `#f3f3f0` | Khối phụ trên nền chính |
| `--color-surface-container` | `#212428` / `#ffffff` | Header, card, danh sách |
| `--color-surface-container-high` | `#2a2e33` / `#f0f0ed` | Ô tìm kiếm, hover, nhãn trung tính, code block |
| `--color-surface-bright` | `#343940` / `#e8e8e4` | Selected, dropdown, avatar chưa có ảnh |

### 3.2. Màu thương hiệu và hành động

Giá trị ghi theo dạng `tối / sáng`. Mọi cặp chữ–nền dưới đây đã tính đạt WCAG AA.

| Token | Giá trị | Mục đích |
|---|---:|---|
| `--color-primary` | `#67bfd0` / `#0d6d87` | CTA chính, link active, focus ring — **màu nhấn duy nhất** của sản phẩm |
| `--color-primary-hover` | `#83cddb` / `#0a596f` | Hover/active của CTA chính |
| `--color-on-primary` | `#10272d` / `#ffffff` | Chữ trên nền primary |
| `--color-primary-dim` | `rgba(103, 191, 208, 0.14)` / `rgba(13, 109, 135, 0.1)` | Nền badge, tab và mục điều hướng đang chọn |
| `--color-primary-glow` | vòng 3px màu primary nhạt | Viền sáng quanh mục đang chọn |

Bộ biến `--ui-*` (khung ứng dụng cũ lấy từ Figma) giữ tên cho CSS đang có, nhưng nền, chữ, viền và màu nhấn đều trỏ về `--color-*` / `--text-*`. Code mới dùng thẳng `--color-*` / `--text-*`; không thêm màu nhấn thứ hai. **Không dùng màu tím**; mã môn, vai trò phụ dùng `--ui-neutral-*` (xám).

### 3.3. Màu ngữ nghĩa

| Token | Giá trị | Ý nghĩa |
|---|---:|---|
| `--color-success` | `#86c9a4` / `#2b6749` | Thành công, online, đang tuyển |
| `--color-warning` | `#e5b567` / `#855008` | Chờ xử lý, sắp đến hạn |
| `--color-danger` | `#dc2626` | Lỗi, xóa, khóa, từ chối (nền nút: chữ trắng 4.8:1) |
| `--color-info` | `#67bfd0` / `#0d6d87` | Thông tin chuyên ngành, tài nguyên |
| `--color-like` | `#f08a9a` / `#c8384f` | Chỉ cho nút Thích đã bật |

Không truyền đạt trạng thái chỉ bằng màu sắc. Luôn kết hợp màu với icon, nhãn hoặc thông báo văn bản.

### 3.4. Màu chữ

| Token | Giá trị | Mục đích |
|---|---:|---|
| `--text-primary` | `#ececea` / `#262626` | Tiêu đề và nội dung chính |
| `--text-secondary` | `#b9bbbd` / `#50504d` | Mô tả và metadata |
| `--text-muted` | `#a3a7ac` / `#646460` | Placeholder, timestamp |
| `--text-accent` | `#7fcbd9` / `#0d6d87` | Mã môn học, hashtag, link nổi bật |

Tỷ lệ tương phản tối thiểu theo WCAG AA: `4.5:1` cho chữ thường và `3:1` cho chữ lớn hoặc thành phần UI.

## 4. Typography

Font mặc định:

```css
font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
```

Cỡ chữ là token trong `tokens.css`, viết `font-size: var(--font-size-md)`; không viết cỡ chữ bằng px trong component. **Nhỏ nhất 12px.**

| Token | Cỡ | Dùng cho | Line-height | Weight |
|---|---:|---|---:|---:|
| `--font-size-4xl` | `28px` | Số liệu lớn (thống kê) | `36px` | `600` |
| `--font-size-3xl` | `24px` | Page title (`h1`) | `32px` | `600` |
| `--font-size-2xl` | `20px` | Tiêu đề khối lớn | `28px` | `600` |
| `--font-size-xl` | `18px` | Section heading, tiêu đề hộp thoại | `26px` | `600` |
| `--font-size-lg` | `16px` | Card title, ô nhập (tránh iOS tự phóng to) | `24px` | `500–600` |
| `--font-size-reading` | `15px` | Nội dung bài viết trên bảng tin | `1.65` | `400` |
| `--font-size-md` | `14px` | Body | `21px` | `400` |
| `--font-size-sm` | `13px` | Metadata, code | `18px` | `400` |
| `--font-size-xs` | `12px` | Caption, badge, nhãn phụ | `16px` | `400–500` |

**Độ đậm chỉ có 3 mức:** `400` nội dung và metadata, `500` nhãn, tên người, nút, badge, `600` tiêu đề và mục đang chọn. Không dùng `700`. Mỗi khối (thẻ, dòng bảng, mục danh sách) chỉ một thứ in đậm; phân cấp phần còn lại bằng cỡ chữ và màu (`--text-secondary`, `--text-muted`).

**Không viết nhãn bằng chữ in hoa** (cả chuỗi lẫn `text-transform: uppercase`): viết hoa đầu câu, ví dụ "Vị trí cần tuyển", "Không gian nhóm". Chữ in hoa tiếng Việt có dấu khó đọc và làm giao diện nặng.

Trong component shadcn, `tw:text-xs/sm/base/lg` đã trỏ về 4 token `xs/md/lg/xl` ở trên.

Quy định:

- Mỗi trang chỉ có một `h1`; không bỏ cấp heading.
- Dùng semantic HTML (`h1`–`h6`, `p`, `label`) thay vì tạo phân cấp chỉ bằng kích thước chữ.
- Font mono (`JetBrains Mono, Consolas, monospace`) chỉ dùng cho code, mã môn/lớp, MSSV và con số cần thẳng cột; không dùng cho nhãn chữ thường.
- Nội dung tiếng Việt phải lưu bằng UTF-8 và hiển thị đúng dấu.

## 5. Spacing, kích thước và elevation

### 5.1. Spacing scale

| Token | Giá trị |
|---|---:|
| `--space-1` | `4px` |
| `--space-2` | `8px` |
| `--space-3` | `12px` |
| `--space-4` | `16px` |
| `--space-5` | `20px` |
| `--space-6` | `24px` |
| `--space-8` | `32px` |
| `--space-12` | `48px` |

Chỉ dùng giá trị thuộc scale. Ngoại lệ phải có lý do rõ ràng và được bổ sung thành token nếu lặp lại.

### 5.2. Radius

- Badge, chip, checkbox: `6px`.
- Input, button: `8px` (ô tìm, mục điều hướng: `10px`).
- Card, feed post, chat container: `12px`.
- Modal, dialog, popover: `16px`.
- Avatar người, status dot, pill: `9999px`. Avatar cộng đồng / nhóm bo vuông để phân biệt với người.

### 5.3. Border và shadow

```css
--border-default: 1px solid rgba(255, 255, 255, 0.08);
--border-active: 1px solid rgba(103, 191, 208, 0.5);
--shadow-card: 0 1px 2px rgba(0, 0, 0, 0.2);
--shadow-modal: 0 20px 40px -10px rgba(0, 0, 0, 0.6),
  0 0 0 1px rgba(255, 255, 255, 0.08);
```

Shadow không thay thế border hoặc phân cấp khoảng cách. Không dùng glow cho nội dung thông thường.

## 6. Layout và responsive

- Thiết kế theo hướng mobile-first.
- Container nội dung chính có chiều rộng tối đa `1280px`, căn giữa và có padding ngang.
- Feed nên giữ chiều rộng đọc khoảng `640–760px`.
- Không đặt chiều cao cố định cho vùng chứa nội dung động.
- Dùng CSS Grid cho bố cục trang; dùng Flexbox cho bố cục một chiều bên trong component.

Breakpoint tham chiếu:

| Tên | Từ | Hành vi chính |
|---|---:|---|
| Mobile | `0px` | Một cột, sidebar chuyển thành drawer |
| Tablet | `768px` | Có thể hiển thị navigation thu gọn |
| Desktop | `1024px` | Sidebar cố định + vùng nội dung |
| Wide | `1280px` | Có thể mở member/resource panel |

**Bảng dữ liệu:** khi khung chứa bảng hẹp hơn `740px`, mỗi dòng thành một khối, mỗi ô có nhãn tên cột: gắn `ref={useStackedTable()}` vào `<table>` (`shared/ui`) và đặt `container-type: inline-size` cho thẻ bọc bảng; cột thao tác đặt `data-label=""` để không có nhãn. Đo theo khung chứ không theo màn hình vì thanh trái cũng chiếm chỗ. Khung rộng hơn thì bảng rộng hơn khung thì cuộn ngang và cột cuối (thao tác) được ghim ở mép phải (`position: sticky`). Không đặt `min-width` cố định cho bảng.

Chỉ dùng 4 mốc trên trong `@media`: `max-width: 640px` (mobile), `min-width: 768px` / `max-width: 767px`, `min-width: 1024px` / `max-width: 1023px`, `max-width: 1279px`. Biến CSS không dùng được trong `@media` nên mốc được viết số trực tiếp.

**Màn hẹp:** nhóm thẻ phụ (gợi ý) và tab lọc nằm một hàng, vuốt ngang trong vùng riêng; ô số liệu xếp hai cột. Nút nổi (sáng/tối) không được đè lên nội dung. Phần mở ra bên dưới danh sách phải tự cuộn tới.

Component phải kiểm tra tối thiểu ở các độ rộng `360px`, `768px`, `1024px` và `1440px`. Không tạo horizontal scroll ngoài các vùng chủ đích như bảng hoặc code block.

## 7. Quy chuẩn component UI

### 7.1. Button

- Biến thể: `primary`, `secondary`, `ghost`, `danger`, `icon`.
- Một vùng giao diện chỉ nên có một CTA chính. Nút lặp lại trên từng thẻ của một lưới (ví dụ "Tham gia", "Vào cộng đồng") dùng nền `--ui-accent-dim`, không dùng nền đậm.
- Chiều cao tối thiểu `40px`; vùng chạm trên mobile tối thiểu `44 × 44px`.
- Icon-only button bắt buộc có `aria-label` và tooltip khi ý nghĩa không hiển nhiên.
- Trạng thái bắt buộc: default, hover, focus-visible, active, disabled, loading.

### 7.2. Input và form

- Mỗi control có label hiển thị; placeholder không thay thế label.
- Thông báo lỗi đặt sát trường, mô tả cách sửa và được liên kết bằng `aria-describedby`.
- Validate khi blur hoặc submit; không báo lỗi khi người dùng chưa tương tác.
- Trường bắt buộc phải có ký hiệu và mô tả rõ.
- MSSV và email giáo dục sau khi xác thực SSO là read-only.

### 7.3. Card và badge

- Card dùng cùng một cấu trúc: header, content, actions; viền `--ui-border-soft`, bo `--ui-radius-md`, bóng `--shadow-card`. Không lồng hộp có nền hoặc viền riêng trong card; ngăn các phần bằng khoảng trắng hoặc đường kẻ.
- Danh sách dòng ngắn (thành viên, trường) nằm trong một card, các dòng ngăn bằng đường kẻ, không tách mỗi dòng một card.
- Metadata phụ (loại, phạm vi, số thành viên) là chữ xám ngăn bằng dấu `•`; badge có màu chỉ dành cho trạng thái cần chú ý.
- Toàn bộ card chỉ clickable khi hành vi rõ ràng và vẫn hỗ trợ bàn phím.
- Badge dùng cho trạng thái hoặc metadata ngắn, không dùng thay paragraph.
- Badge trạng thái luôn có nhãn chữ, không chỉ có chấm màu.

### 7.3.1. Tab

- Tab lọc trong trang: chữ thường, tab đang chọn có nền `--ui-accent-dim` và chữ accent (giống mục đang mở ở thanh trái), không có khung bao quanh. Số đếm là chữ, không có ô màu.
- Tab gạch chân dùng khi tab đổi hẳn nội dung chính của trang (Tìm kiếm, Hồ sơ, Lời mời & yêu cầu).

### 7.4. Modal, popover và toast

- Modal phải khóa focus, đóng được bằng `Escape` khi an toàn và trả focus về phần tử đã mở nó.
- Hành động phá hủy cần xác nhận; nút xác nhận ghi rõ hành động, ví dụ `Xóa bài viết`.
- Popover đóng khi click ra ngoài hoặc nhấn `Escape`.
- Menu `⋯` (`DropdownMenu`) mở hộp thoại: bật hộp thoại trong `onCloseAutoFocus` của menu, sau khi đã đưa focus về nút `⋯`, để hộp thoại trả focus về đúng nút đó khi đóng (xem `PostCard`).
- Toast dùng cho phản hồi ngắn; lỗi cần người dùng xử lý không được tự biến mất quá nhanh.
- Không dùng modal lồng modal; riêng hộp xác nhận (`ConfirmDialog`) được mở chồng lên `Modal`.
- Dùng sẵn: `Modal` (Dialog của shadcn/ui), `ConfirmDialog` (AlertDialog: focus mặc định vào "Hủy", bấm ra ngoài không đóng), `DropdownMenu`, `Tooltip`, `Sheet` (ngăn trượt cho mobile).
- Toast: gọi `toast.success('Đã gửi báo cáo')` / `toast.error(...)` từ `shared/ui`; vùng hiện toast (`<Toaster />`) đã gắn ở `App`, góc dưới phải. Thao tác tạo/sửa/xóa thành công mà kết quả không tự hiện rõ (bài biến mất, chuyển trang) thì báo bằng toast.
- Mọi hộp thoại dùng Radix qua `shared/ui`; không dùng `<dialog>` + `showModal()`. Hộp thoại tự vẽ header/footer theo Figma dùng `DialogFrame` (`placement="center"` hoặc `"right"` cho ngăn trượt), tiêu đề bọc `<DialogFrameTitle asChild>`.
- Radix chỉ tự trả focus về `Dialog.Trigger`; hộp thoại mở bằng state/URL dùng `useReturnFocus()` (đã có sẵn trong `Modal`, `ConfirmDialog`, `DialogFrame`).
- Esc trong hộp thoại: phần tử có `aria-expanded="true"` (danh sách gợi ý) hoặc `data-escape-local` (ô nháp) chỉ đóng chính nó; popup con tự xử lý Esc (EmojiPicker) gắn `data-escape-captures` khi mở.

### 7.5. Loading, empty và error state

- Dùng skeleton cho danh sách/card; spinner cho hành động cục bộ ngắn.
- Empty state phải nói rõ vì sao rỗng và cung cấp hành động tiếp theo nếu có.
- Error state có thông báo dễ hiểu và nút thử lại khi phù hợp: dùng `ErrorState` (có `onRetry`).
- Trạng thái rỗng dùng `EmptyState` (tiêu đề, lời giải thích, hành động gợi ý); `Skeleton` cho khung đang tải.
- Không hiển thị raw exception hoặc thông tin kỹ thuật nhạy cảm cho người dùng.

## 8. Các mẫu giao diện chính

### 8.1. Header

Gồm logo, tìm kiếm, thông báo và menu tài khoản. Thông báo chưa đọc dùng badge số lượng. Menu tài khoản phải truy cập được bằng bàn phím.

### 8.2. Sidebar

Nút chính "Tạo bài viết" nằm cuối sidebar (dùng được từ mọi trang). Trên bảng tin chỉ có thêm ô gợi ý đăng bài, không lặp lại nút chính.

Các nhóm chính: Bảng tin, Lời mời & yêu cầu, Cộng đồng môn học, Không gian nhóm, Cài đặt và Trợ giúp. Trên mobile, sidebar chuyển thành drawer và có nút đóng rõ ràng.

Trang Khám phá (`/search`, tìm bài viết, bạn học, cộng đồng, nhóm) không có mục riêng ở thanh trái: chỉ mở khi người dùng tìm kiếm, qua ô tìm trên header (màn >640px, icon kính lúp trong ô là nút gửi, kèm nút icon "Bộ lọc nâng cao" có số bộ lọc đang áp dụng) hoặc icon tìm kiếm trên header (≤640px). Khi đang ở `/search`, ô header hiện từ khóa hiện tại và giữ tab + bộ lọc; màn ≤640px trang có ô nhập + nút lọc riêng vì header chỉ còn icon. Bảng tin không đặt ô lọc/bộ lọc riêng. Số trên 4 tab (Bài viết / Người / Cộng đồng / Nhóm) tính theo bộ lọc của chính tab đó và không đổi khi chuyển tab; tab không dùng một bộ lọc đang chọn (vd. Người với "Vai trò") có số viền đứt, tooltip và nhãn đọc màn hình "không lọc theo …".

### 8.3. Feed post

Thứ tự thông tin chuẩn:

1. Dòng một là tên tác giả; dòng hai là trường, khóa, cộng đồng (ổ khóa) và thời gian, tất cả là chữ xám ngăn bằng dấu `·`, không có ô màu. Bên phải là nút `⋯` (Sửa / Xóa / Ngừng tuyển cho chủ bài, Báo cáo cho người khác).
2. Tiêu đề bài; bài tuyển không có tiêu đề thì dùng tên project hoặc môn học. Trên danh sách, tiêu đề dẫn tới trang chi tiết. Bài tuyển có dòng "Tìm nhóm học" / "Tìm đồng đội" ngay dưới.
3. Nội dung mô tả.
4. Lưới thông tin hai cột (nhãn trên, giá trị dưới), ngăn với nội dung bằng đường kẻ, không có nền; mục chưa điền thì bỏ.
5. Số thành viên bằng chấm tròn kèm chữ (trên 10 người chỉ còn chữ), cùng hàng với CTA tham gia.
6. Hashtag dạng chữ; Thích, bình luận, chia sẻ bên trái, lưu bên phải.

Bảng tin rộng tối đa 720px, kết quả tìm kiếm tối đa 768px. Từ 1280px có cột "Gợi ý cho bạn" bên phải; hẹp hơn thì mục này nằm giữa ô đăng bài và danh sách bài.

Ghim bình luận: tác giả bài ghim tối đa 3 bình luận gốc (không ghim phản hồi) bằng nút chữ "Ghim" / "Bỏ ghim" ở dòng meta của bình luận. Bình luận đã ghim nằm trong nhóm "Bình luận đã ghim" (icon ghim) ngay dưới ô viết bình luận, theo thứ tự ghim, tách khỏi danh sách thường bằng đường kẻ và không lặp lại bên dưới. Tác giả bài thấy thêm "2/3"; khi đủ 3 thì nút "Ghim" ẩn ở các bình luận khác và tiêu đề nhóm ghi "bỏ ghim một bình luận để ghim bình luận khác". Ghim / bỏ ghim làm bình luận đổi chỗ nên focus đi theo nút ghim của nó; kết quả báo bằng toast.

### 8.4. Space và chat

Gồm channel sidebar, chat header, message stream và member/resource panel. Tin liên tiếp của cùng người gửi trong vòng 5 phút (không phải tin trả lời) được gộp: ẩn avatar và dòng tên, giờ gửi hiện ở lề khi rê chuột hoặc focus. Kênh cộng đồng chưa có tin: lời mời mở đầu nằm trong thẻ chào mừng, không thêm empty state thứ hai. Trên mobile, cột kênh ẩn và mở bằng nút "Kênh" (biểu tượng panel) dạng `Sheet` từ trái; ô tìm tin nhắn bật bằng nút kính lúp và hiện thành hàng riêng dưới thanh tiêu đề. Tin nhắn hỗ trợ Markdown, code block và attachment; nội dung do người dùng nhập phải được sanitize trước khi render HTML.

Khung chat (thanh tên kênh, tin nhắn, ô nhập) dùng chung nền `--ui-card`; cột kênh và cột thành viên dùng nền trang. Tin nhắn là chữ trơn, không có khối nền. Ô nhập tin nhắn có viền `--ui-border` để tách khỏi nền khung chat; focus thì viền đổi thành vòng accent bao cả ô chữ lẫn thanh công cụ. Trưởng nhóm / điều hành viên (Space và cộng đồng) thấy nút "+" cạnh tên nhóm kênh để tạo kênh (`CreateChannelDialog`: tên chuẩn hóa khi gõ, 2–32 ký tự a–z, 0–9, `-`); tạo xong kênh được thêm ngay vào danh sách và mở luôn. Thành viên thường không thấy nút này — không hiện nút rồi báo lỗi quyền.

Ghim tin nhắn (kênh Space và cộng đồng, không có ở tin nhắn riêng): Owner / Moderator ghim tối đa 3 tin mỗi kênh bằng "Ghim" / "Bỏ ghim" trong thanh thao tác của tin. Tin đã ghim có dòng "Đã ghim" (icon ghim, màu accent). Thanh "Tin đã ghim" nằm ngay dưới thanh tiêu đề kênh, mỗi tin một dòng (tên người gửi + trích đoạn một dòng); bấm dòng để cuộn tới tin (tải thêm tin cũ nếu cần) và nháy nền 2 giây. Nút "N ghim" trên thanh tiêu đề mở / thu gọn thanh này; chỉ hiện khi có tin ghim (màn ≤640px chỉ còn icon + số). Owner / Moderator thấy thêm "2/3" và "Bỏ ghim" trên từng dòng; đủ 3 thì nút "Ghim" ẩn và thanh ghi "bỏ ghim một tin để ghim tin khác". Ghim / bỏ ghim cập nhật realtime cho mọi người trong kênh.

### 8.4.1. Bạn bè và tin nhắn riêng

- Kết bạn đặt ở hồ sơ người khác (`FriendActions`): một nút chính theo trạng thái — "Kết bạn" → "Đã gửi lời mời · Hủy lời mời" → "Chấp nhận kết bạn / Từ chối" → khi đã là bạn: nút chính "Nhắn tin", nút phụ "Bạn bè ▾" chứa "Hủy kết bạn" (có xác nhận).
- Lời mời kết bạn nằm ở tab "Kết bạn" của "Lời mời & yêu cầu" (`/me/requests?tab=friends`), chia "Lời mời nhận được" / "Lời mời đã gửi". Thông báo kết bạn dẫn tới đây.
- Chỉ nhắn tin riêng với bạn bè. Trang `/messages`: danh sách cuộc trò chuyện bên trái (tin mới nhất lên đầu, tin chưa đọc in đậm + chấm accent), khung chat 1-1 bên phải (`DirectChat`, dùng chung luồng tin nhắn / realtime với chat nhóm). Màn ≤640px chỉ hiện một bên, khung chat có nút quay lại.
- Mục "Tin nhắn" ở thanh trái hiện số cuộc trò chuyện chưa đọc (thu gọn thì thành chấm nhỏ). Hủy kết bạn: vẫn đọc lại được tin cũ, ô nhập thay bằng dòng giải thích.

### 8.4.2. Tạo cộng đồng

Mở từ "Tạo cộng đồng" ở thanh trái hoặc nút chính của trang Cộng đồng. Loại cộng đồng chọn bằng thẻ có mô tả ngắn (Sở thích / Môn học / Trường); chỉ hiện ô Trường khi cần, mặc định trường của người tạo; Môn học bắt buộc mã môn. Cộng đồng trường cần Admin duyệt: tạo xong báo bằng toast, không chuyển trang. Các loại khác tạo xong mở thẳng cộng đồng mới.

### 8.5. Admin

Dashboard và bảng quản trị ưu tiên khả năng quét dữ liệu: filter rõ ràng, table header cố định khi cần, phân trang phía server và trạng thái thao tác minh bạch. Hành động khóa/xóa luôn yêu cầu xác nhận. Ô số liệu dùng màu chữ chính; chỉ con số đang cần xử lý (báo cáo chờ) mới có màu đỏ. Bảng không tô xen kẽ từng dòng.

## 9. Motion và accessibility

- Animation chuẩn: `150–250ms`, easing `ease-out` khi xuất hiện và `ease-in` khi biến mất.
- Chỉ animate `transform` và `opacity` khi có thể.
- Tôn trọng `prefers-reduced-motion: reduce`.
- Focus ring phải luôn nhìn thấy khi điều hướng bằng bàn phím.
- Vùng chạm tối thiểu `44×44px` trên màn hẹp và thiết bị cảm ứng: viết trong `@media (max-width: 640px), (pointer: coarse)` để giao diện desktop không bị thưa. Nút dùng chung (`Button` cỡ md) đã tự lên 44px. Link chữ nằm trong câu được miễn.
- Thứ tự tab phải theo thứ tự thị giác và logic.
- Ảnh nội dung có `alt`; ảnh trang trí dùng `alt=""`.
- Icon trang trí dùng `aria-hidden="true"`.
- Không dùng `div` có `onClick` thay cho `button` hoặc `a`.
- Form, dialog, navigation và status message phải có semantic/ARIA phù hợp.

## 10. Cấu trúc thư mục Frontend chuẩn

Áp dụng kiến trúc **feature-based**: mã nghiệp vụ nằm gần nhau theo tính năng; thành phần dùng chung thật sự mới đặt trong `shared`.

```text
FE/
├── public/                         # Tài nguyên tĩnh được phục vụ nguyên trạng
├── src/
│   ├── app/                        # Khởi tạo và cấu hình cấp ứng dụng
│   │   ├── App.tsx
│   │   ├── providers/              # Router, auth, query, theme providers
│   │   ├── routes/                 # Khai báo route và route guards
│   │   └── styles/                 # Global CSS, reset, tokens, fonts
│   ├── assets/                     # Ảnh, icon, font được bundler xử lý
│   ├── components/                 # Component bố cục dùng ở nhiều feature
│   │   ├── layout/                 # Header, Sidebar, PageShell
│   │   └── feedback/               # ErrorBoundary, AppLoader
│   ├── features/                   # Nghiệp vụ độc lập theo domain
│   │   ├── auth/
│   │   ├── feed/
│   │   ├── communities/
│   │   ├── spaces/
│   │   ├── chat/
│   │   ├── profiles/
│   │   └── admin/
│   ├── pages/                      # Composition cấp route, ít logic nghiệp vụ
│   ├── services/                   # Hạ tầng API dùng chung
│   │   ├── http-client.ts
│   │   └── endpoints.ts
│   ├── shared/                     # Khối tái sử dụng, không phụ thuộc feature
│   │   ├── ui/                     # Button, Input, Modal, Badge...
│   │   ├── hooks/
│   │   ├── lib/                    # Hàm tiện ích thuần
│   │   ├── constants/
│   │   └── types/
│   ├── test/                       # Test setup, mocks, fixtures dùng chung
│   ├── main.tsx                    # Entry point duy nhất
│   └── vite-env.d.ts
├── .env.example
├── design.md
├── package.json
├── tsconfig*.json
└── vite.config.ts
```

### 10.1. Cấu trúc một feature

Chỉ tạo thư mục khi thực sự có file tương ứng; không tạo cây thư mục rỗng.

```text
features/feed/
├── api/                            # Hàm gọi API riêng của feed
├── components/                     # Component chỉ dùng trong feed
├── hooks/                          # Hook nghiệp vụ của feed
├── model/                          # Types, schema, mapper, state
├── pages/                          # Trang thuộc feature nếu cần
├── utils/                          # Hàm thuần chỉ phục vụ feed
├── __tests__/                      # Test tích hợp của feature
└── index.ts                        # Public API của feature
```

### 10.2. Ranh giới phụ thuộc

Luồng phụ thuộc hợp lệ:

```text
app/pages → features → shared
     │           │         │
     └───────────┴────────→ services
```

Quy định:

- `shared` không import từ `features`, `pages` hoặc `app`.
- Feature không import file nội bộ của feature khác. Chỉ import từ public API (`index.ts`) hoặc chuyển phần dùng chung về `shared`.
- `pages` chỉ phối hợp layout và feature; không chứa API call hoặc logic nghiệp vụ phức tạp.
- `services` không import UI/component.
- Tránh circular dependency.
- Không tạo thư mục chung chung như `misc`, `common2`, `helpers-new`.

## 11. Quy ước đặt tên và file

| Loại | Quy ước | Ví dụ |
|---|---|---|
| Component | `PascalCase.tsx` | `PostCard.tsx` |
| Hook | `useCamelCase.ts` | `useFeedFilters.ts` |
| Utility/service | `kebab-case.ts` | `format-date.ts` |
| CSS Module | `ComponentName.module.css` | `PostCard.module.css` |
| Test | cùng tên + `.test` | `PostCard.test.tsx` |
| Type/interface | `PascalCase` | `RecruitmentPost` |
| Constant | `UPPER_SNAKE_CASE` | `MAX_UPLOAD_SIZE` |

Quy định bổ sung:

- Mỗi file component chính chỉ export một component chính.
- Ưu tiên named export trong module; component route có thể default export nếu lazy loading yêu cầu.
- Tên phải thể hiện nghiệp vụ, tránh `Data`, `Item`, `Thing`, `Manager` nếu không có ngữ cảnh.
- Boolean bắt đầu bằng `is`, `has`, `can`, `should`.
- Event handler nội bộ bắt đầu bằng `handle`; prop callback bắt đầu bằng `on`.
- Không viết tắt khó hiểu ngoài các từ phổ biến như `id`, `url`, `api`.

## 12. Quy chuẩn React và TypeScript

- Chỉ dùng function component và hooks.
- TypeScript ở chế độ `strict`; không dùng `any`. Dữ liệu ngoài hệ thống phải là `unknown` và được validate/narrow.
- Không lưu state có thể suy ra từ props hoặc state khác.
- Side effect phải nằm trong event handler hoặc `useEffect` có dependency đầy đủ.
- Không gọi API trực tiếp trong component trình bày.
- Tách component khi có trách nhiệm độc lập hoặc có khả năng tái sử dụng; không tách chỉ để giảm số dòng.
- Prop interface nhỏ, rõ nghĩa; ưu tiên composition thay vì nhiều cờ boolean.
- Dùng stable key từ dữ liệu, không dùng array index khi danh sách có thể thay đổi.
- Memoization (`useMemo`, `useCallback`, `memo`) chỉ dùng khi có lý do đo được hoặc cần ổn định reference.
- Cleanup subscription, timer và `AbortController` khi component unmount.

## 13. API, dữ liệu và bảo mật

- Base URL lấy từ `VITE_API_BASE_URL`; không hard-code URL môi trường trong feature.
- Mọi request đi qua HTTP client chung để thống nhất header, auth, timeout và xử lý lỗi.
- Định nghĩa request/response type; validate dữ liệu quan trọng tại boundary.
- Phân biệt lỗi mạng, lỗi xác thực, lỗi validation và lỗi server.
- Hủy request không còn cần thiết khi đổi route hoặc query.
- Không đưa secret vào biến `VITE_*`; mọi biến này có thể xuất hiện trong bundle trình duyệt.
- Không lưu access token dài hạn trong `localStorage` nếu hệ thống hỗ trợ secure HttpOnly cookie.
- Escape/sanitize nội dung người dùng; không dùng `dangerouslySetInnerHTML` với dữ liệu chưa được làm sạch.
- Không log token, mật khẩu, email đầy đủ hoặc dữ liệu cá nhân nhạy cảm.

## 14. CSS và tài nguyên

- Global CSS chỉ chứa reset, font, token và rule cấp ứng dụng.
- Style riêng của component dùng CSS Module.
- Component nền (nút, ô nhập, hộp thoại, menu, tooltip, tabs, sheet, toast, bảng…) lấy từ **shadcn/ui** trong `shared/ui/shadcn`, thêm bằng `npx shadcn@latest add <tên>` (cấu hình ở `components.json`). Feature không import thẳng từ `shared/ui/shadcn` mà dùng component bọc trong `shared/ui` (ví dụ `Button`, `Modal`, `ConfirmDialog`).
- Tailwind chỉ dùng trong `shared/ui`, luôn có tiền tố `tw:` (ví dụ `tw:bg-primary`). Màu shadcn trỏ về token UniSpace (`app/styles/tailwind.css`), không thêm màu mới ở đó.
- Thứ tự ưu tiên CSS: `global.css` (layer `base`) < class `tw:` (layer `utilities`) < CSS Module. Muốn chỉnh một component shadcn từ feature thì truyền `className` của CSS Module.
- Không dùng selector phụ thuộc sâu vào DOM của component khác.
- Không dùng `!important` trừ trường hợp tích hợp thư viện ngoài và phải có comment giải thích.
- Icon phải cùng một bộ, kích thước chuẩn `16`, `20`, `24px`.
- Ưu tiên SVG cho icon và logo; tối ưu ảnh raster, khai báo `width`/`height` để tránh layout shift.
- Ảnh ngoài vùng nhìn đầu tiên nên lazy-load.

## 15. Kiểm thử và tiêu chí hoàn thành

Ưu tiên kiểm thử hành vi người dùng thay vì chi tiết cài đặt.

Một thay đổi FE được coi là hoàn thành khi:

- TypeScript không có lỗi (`npm run typecheck`).
- Build thành công (`npm run build`).
- Có test cho logic hoặc luồng quan trọng khi hạ tầng test được thiết lập.
- Đã kiểm tra loading, empty, error, disabled và permission state liên quan.
- Đã kiểm tra responsive ở các breakpoint chuẩn.
- Có thể dùng bằng bàn phím và focus hiển thị đúng.
- Không hard-code design token hoặc dữ liệu môi trường.
- Nội dung tiếng Việt hiển thị đúng UTF-8.
- Không có lỗi hoặc warning mới trong console.
- `e2e/tests/ui-audit.spec.ts` đạt (chạy trong CI cùng E2E): tương phản AA bằng axe ở cả hai theme, không tràn ngang, không `uppercase`, không độ đậm 700, vùng chạm ≥ 44px ở 360px. Thêm trang mới quan trọng thì thêm vào danh sách trang của spec.

## 16. Quy trình thêm tính năng

1. Xác định feature sở hữu nghiệp vụ.
2. Định nghĩa type và API boundary.
3. Tái sử dụng component trong `shared/ui`; chỉ thêm component mới khi cần.
4. Xử lý đủ các trạng thái loading, empty, error và success.
5. Ghép feature vào page/route.
6. Kiểm tra accessibility, responsive, typecheck và build.
7. Cập nhật tài liệu này nếu phát sinh quy chuẩn dùng chung mới.

## 17. Quản trị tài liệu

- `FE/design.md` là nguồn quy chuẩn chính cho Frontend.
- Khi code hiện tại khác tài liệu, thay đổi mới phải hướng dần về tài liệu, không nhân rộng cấu trúc cũ.
- Thay đổi token, pattern UI hoặc ranh giới kiến trúc phải cập nhật tài liệu trong cùng pull request.
- Nếu cần ngoại lệ, ghi rõ lý do trong code review và giới hạn phạm vi ngoại lệ.

