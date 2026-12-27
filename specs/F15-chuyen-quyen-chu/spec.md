# F15 — Chuyển quyền chủ cộng đồng và chủ Space

| | |
|---|---|
| **Trạng thái** | Review (27/12, code đi kèm trên nhánh `feature/f15-chuyen-quyen-chu`) |
| **Ưu tiên** | P2 |
| **Ước lượng** | 2 ngày cho 1 BE + 1 FE |
| **Phụ thuộc** | F03 (thành viên cộng đồng), F08 (thành viên Space), F11 (thông báo) |
| **Đóng câu hỏi** | Q-F03-05 (chưa có chuyển quyền chủ cộng đồng); mục "Ngoài phạm vi: chuyển quyền Owner" của F08 |

## 1. Mục tiêu

Hiện chủ cộng đồng và chủ Space **không rời được** nhóm của mình ([`space.service.ts` → `leave`](../../BE/src/services/space.service.ts) trả 400), cũng không giao lại được cho ai. Khi trưởng nhóm bận hoặc ra trường, nhóm bị bỏ trống. Feature này cho chủ nhóm chuyển quyền cho một thành viên khác, rồi rời nhóm nếu muốn.

## 2. Phạm vi

**Trong phạm vi**
- Chủ chuyển quyền cho một thành viên ACTIVE: người nhận thành OWNER, chủ cũ thành MODERATOR.
- Làm cho cả cộng đồng lẫn Space tự tạo.
- Có hộp xác nhận, người được nhận quyền nhận thông báo.
- Sau khi chuyển, chủ cũ rời được nhóm như thành viên thường.
- Admin chuyển quyền hộ cộng đồng từ trang quản trị, khi chủ đã bị khóa hoặc bỏ đi.

**Ngoài phạm vi**
- Người nhận phải bấm đồng ý mới thành chủ (chuyển là có hiệu lực ngay).
- Nhiều chủ cùng lúc.
- Chuyển quyền Space sinh ra từ bài tuyển (xem Q-F15-01).
- Tự chuyển quyền khi chủ bị khóa.

## 3. User story

- **US-F15-01:** Là chủ cộng đồng sắp ra trường, tôi muốn giao cộng đồng cho một bạn khóa dưới, để cộng đồng tiếp tục hoạt động.
- **US-F15-02:** Là admin, tôi muốn chuyển chủ cho cộng đồng có chủ đã bị khóa, để cộng đồng không bị bỏ trống.

## 4. Luật nghiệp vụ

- **BR-F15-01:** Chỉ OWNER hiện tại hoặc Admin hệ thống được chuyển quyền. MODERATOR và MEMBER gọi thì nhận 403.
- **BR-F15-02:** Người nhận phải là thành viên **ACTIVE** của chính nhóm đó, không bị chặn, tài khoản không bị khóa. Sai một điều kiện thì nhận 400 với mã rõ ràng: `NOT_MEMBER`, `USER_BANNED` (bị chặn khỏi nhóm, hoặc tài khoản bị khóa). Chuyển cho chính mình, hoặc cho người đang là chủ, nhận 400 `ALREADY_OWNER`.
- **BR-F15-03:** Chuyển quyền chạy trong **một giao dịch**:
  - Người nhận thành `OWNER`, chủ cũ thành `MODERATOR`.
  - Với Space, cập nhật thêm `spaces.owner_id`.
  - Lúc nào cũng có **đúng một** OWNER, kể cả khi hai yêu cầu chuyển gửi cùng lúc. Dùng `SELECT … FOR UPDATE` hoặc điều kiện `where role = OWNER`.
  - Rời nhóm, mời ra, chặn và đổi vai trò không bao giờ tác động lên OWNER, kể cả khi người đó vừa được trao quyền giữa chừng.
- **BR-F15-04:** Cộng đồng giữ nguyên `created_by_id`, vì đây là lịch sử người tạo. Mọi kiểm quyền phải dựa trên **vai trò OWNER** trong `community_members`, không dựa vào `created_by_id`.
  - Hiện [`community.service.ts`](../../BE/src/services/community.service.ts) có chỗ dùng `createdById` để kiểm tra người trong cuộc (khoảng dòng 162). Phải chuyển sang kiểm vai trò.
  - Kiểm lại cả `cleanup-e2e.ts`, file này xóa cộng đồng theo người tạo.
- **BR-F15-05:** Sau khi chuyển:
  - Người nhận nhận thông báo `OWNERSHIP_TRANSFERRED`.
  - Cả nhóm nhận sự kiện realtime để giao diện đổi nhãn "Chủ cộng đồng" ngay, không cần tải lại.
- **BR-F15-06:** Chủ cũ giờ là MODERATOR, rời nhóm theo luật thường. Hộp xác nhận nói rõ: "Bạn sẽ thành Điều hành viên và có thể rời nhóm sau đó."
- **BR-F15-07:** Ghi nhật ký quản trị khi Admin chuyển hộ, giống các thao tác admin khác ở F12.

## 5. Dữ liệu

Không cần bảng mới. Có thể ghi nhật ký vào bảng audit của F12 nếu có, nếu không thì chỉ ghi log.

## 6. Luồng chính

1. An (chủ) mở tab Thành viên → menu "⋯" trên dòng của Bình → **Chuyển quyền chủ**.
2. Hộp xác nhận: "Chuyển quyền chủ CLB Lập trình Web cho Lê Thanh Bình? Bạn sẽ thành Điều hành viên." → **Chuyển quyền**.
3. Danh sách cập nhật: Bình có nhãn "Chủ cộng đồng", An có nhãn "Điều hành viên". Bình nhận thông báo.
4. An bấm **Rời cộng đồng** → rời được.

## 7. Tiêu chí nghiệm thu

- **AC-F15-01:** *Given* A là OWNER, B là MEMBER *When* A chuyển quyền cho B *Then* B là OWNER, A là MODERATOR, nhóm có đúng 1 OWNER. B nhận thông báo.
- **AC-F15-02:** *Given* MODERATOR gọi chuyển quyền *Then* 403. Chuyển cho người ngoài nhóm, người bị chặn, tài khoản bị khóa hoặc chính mình thì nhận 400 với mã tương ứng.
- **AC-F15-03:** *Given* A gửi 2 yêu cầu chuyển cho B và C gần như cùng lúc *Then* chỉ một yêu cầu thành công, nhóm có đúng 1 OWNER.
- **AC-F15-04:** *Given* A đã chuyển quyền *When* A rời nhóm *Then* rời được (Space: 204; cộng đồng: 200 kèm cộng đồng sau khi rời, giữ như F03). Trước khi chuyển, A rời thì vẫn 400 như cũ.
- **AC-F15-05:** *Given* Space tự tạo của A *When* A chuyển cho B *Then* `owner_id` là B. B tạo kênh, mời và mời ra được; A không đổi được cài đặt chỉ chủ mới có quyền.
- **AC-F15-06:** *Given* chủ cộng đồng bị khóa *When* Admin chuyển quyền cho một MODERATOR *Then* thành công, có dòng nhật ký quản trị.
- **AC-F15-07:** *Given* B đang mở trang cộng đồng *When* A chuyển quyền cho B *Then* giao diện của B hiện các nút của chủ mà không cần tải lại.

## 8. API

| Method | Path | Mục đích |
|---|---|---|
| POST | `/communities/{id}/transfer-ownership` `{ userId }` | Chủ hoặc Admin chuyển quyền cộng đồng → 200 kèm danh sách vai trò mới |
| POST | `/spaces/{id}/transfer-ownership` `{ userId }` | Chủ chuyển quyền Space tự tạo → 200, cùng dạng. Admin không chuyển hộ Space |

Ghi vào [`openapi.yaml`](../api/openapi.yaml), tag `F03` / `F08`. Phản hồi: `{ members: [{ id, role }] }`, gồm những người vừa đổi vai trò, chủ mới đứng đầu.

Sự kiện realtime: `GROUP_ROLE_CHANGED { groupType: "COMMUNITY" | "SPACE", groupId }`, gửi tới các kênh của nhóm và phòng riêng của từng thành viên. Người chỉ mở tab Thành viên không ở trong kênh nào nên cần cả hai; mỗi kết nối chỉ nhận một lần.

## 9. Giao diện

- Tab Thành viên ([`CommunityMembers.tsx`](../../FE/src/pages/CommunityMembers.tsx)): thêm mục "Chuyển quyền chủ" vào menu của từng thành viên, chỉ chủ mới thấy. Dùng `ConfirmDialog`, nút chính kiểu danger.
- Space: thêm mục tương tự trong danh sách thành viên ở menu bánh răng → **Thành viên**.
- Admin ([`CommunityManager.tsx`](../../FE/src/features/admin/components/CommunityManager.tsx)): nút "Đổi chủ" mở hộp chọn thành viên có ô tìm kiếm.
- Sau khi chuyển: hiện toast "Đã chuyển quyền cho …", danh sách cập nhật theo phản hồi API.

## 10. Chia việc gợi ý

| Người | Việc |
|---|---|
| BE | 2 route, giao dịch chuyển quyền, đổi kiểm quyền từ `createdById` sang vai trò, thông báo và sự kiện realtime; test API (gồm AC-F15-03 gửi song song) |
| FE | Menu và hộp xác nhận ở cộng đồng, Space, Admin; cập nhật khi có sự kiện realtime; test component |
| Test | Mở rộng E2E kịch bản G: chuyển quyền rồi rời cộng đồng |

## 11. Câu hỏi còn mở

- **Q-F15-01:** Space sinh ra từ bài tuyển gắn với chủ bài (`recruitment.owner_id`), và số chỗ được tính theo chủ (`takesSeat` trong [`membership.service.ts`](../../BE/src/services/membership.service.ts)). Có cho chuyển quyền loại Space này không? — *Đề xuất:* chưa, chỉ Space tự tạo. Nút bị mờ, rê chuột hiện lý do. — *Chặn:* không. — *Đang làm theo đề xuất:* BE trả 400 `RECRUITMENT_SPACE`, FE ghi thêm lý do dưới danh sách cho màn cảm ứng.
- **Q-F15-02:** Mỗi người có tối đa 10 Space tự tạo đang mở (F08). Nhận quyền chủ có tính vào giới hạn này không? — *Đang làm:* vẫn cho nhận dù đã đủ 10, nhưng Space nhận về được tính khi người đó tạo Space mới. — *Chặn:* không.

## 12. Trạng thái triển khai

- BE: `BE/src/services/ownership.service.ts`. F12 chưa có bảng nhật ký quản trị nên BR-F15-07 ghi dòng `[admin-audit]` ra log của server.
- `cleanup-e2e.ts` vẫn xóa cộng đồng theo người tạo, Space theo chủ: các tài khoản E2E chỉ chuyển quyền cho nhau nên không sót dữ liệu.
- Danh sách cộng đồng của Admin có thêm trường `owner` (chủ hiện tại).
- Test: `BE/src/test/api/ownership.api.test.ts`, `FE/src/pages/CommunityOwnership.test.tsx`, `SpaceSettings.test.tsx`, `admin-pages.test.tsx`, E2E kịch bản G.

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 24/12 | Bản nháp, giao việc cho nhóm | Trưởng nhóm |
| 27/12 | Bổ sung mã lỗi, dạng phản hồi, nơi nhận sự kiện, Q-F15-02 và mục triển khai; chuyển sang Review | Phụ trách F15 |
