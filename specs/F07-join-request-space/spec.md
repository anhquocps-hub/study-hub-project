# F07 — Join Request, Invitation và tự tạo Space

| | |
|---|---|
| **Trạng thái** | Đã triển khai (tuần 4) |
| **Ưu tiên** | P0 (Join Request không được cắt) |
| **Người viết** | Trưởng nhóm (bản nháp đầu từ PRD) |
| **Phụ trách** | BE: BE2 (request, invitation) + BE3 (tạo Space) · FE: FE2 · Test: Tester |
| **Nguồn PRD** | Mục 14, 19, 20, 22, 23, 33, 34, 43 |
| **Phụ thuộc** | F05 (bài tuyển). F08 (Space, SpaceMember, Channel trong PR #16). F11 (thông báo, có thể làm sau) |

## 1. Mục tiêu

Biến "tôi thấy bài và muốn vào" thành "tôi đã là thành viên của nhóm và có chỗ để chat". Đây là các bước Request Join → Owner Accept → Space tự tạo trong cả hai kịch bản A và B.

## 2. Phạm vi

**Trong phạm vi**
- User gửi, hủy yêu cầu tham gia một bài tuyển.
- Owner xem danh sách yêu cầu, chấp nhận hoặc từ chối.
- Owner mời một user vào bài tuyển của mình; user chấp nhận hoặc từ chối; owner hủy lời mời.
- Tự tạo Space và kênh `#general` khi nhận thành viên đầu tiên; thêm thành viên vào Space có sẵn ở các lần sau.
- Cập nhật `acceptedCount` và trạng thái `FULL` của bài tuyển.

**Ngoài phạm vi**
- Comment và DM (cũng là cách liên hệ nhưng không đổi trạng thái thành viên): xem F04, F10.
- Quản lý thành viên trong Space (đổi vai trò, kick, ban, rời): xem F08. F08 phải cập nhật `acceptedCount` theo BR-F05-04.
- Gửi thông báo: F07 chỉ phát sự kiện (mục 4, BR-F07-10); F11 lo việc hiển thị.
- Xin vào community `PRIVATE`: xem F03.

## 3. User story

- **US-F07-01:** Là sinh viên thấy bài tuyển phù hợp, tôi muốn gửi yêu cầu tham gia kèm lời nhắn ngắn, để owner biết tôi là ai.
- **US-F07-02:** Là owner, tôi muốn xem danh sách người xin vào kèm profile, rồi chấp nhận hoặc từ chối, để chọn đúng người.
- **US-F07-03:** Là owner, tôi muốn nhóm có ngay chỗ chat khi nhận người đầu tiên, mà không phải tự tạo.
- **US-F07-04:** Là owner, tôi muốn mời một bạn tôi thấy phù hợp (ví dụ từ bài Find Project), để không phải chờ họ tự tìm thấy bài.
- **US-F07-05:** Là người gửi yêu cầu, tôi muốn biết yêu cầu đang chờ, được nhận hay bị từ chối, và hủy được nếu đổi ý.

## 4. Luật nghiệp vụ

**Yêu cầu tham gia (Join Request)**
- **BR-F07-01:** Chỉ "Request to Join" và chấp nhận lời mời mới làm thay đổi tư cách thành viên. Comment hay DM thì không.
- **BR-F07-02:** User **không** gửi được yêu cầu khi gặp một trong các trường hợp sau, kiểm tra theo đúng thứ tự (khớp `joinRequestBlocker` trong PR #16):

  | Thứ tự | Trường hợp | Mã lỗi |
  |---|---|---|
  | 1 | Là owner bài | `OWNER` |
  | 2 | Đã là thành viên | `ALREADY_MEMBER` |
  | 3 | Bài không ở trạng thái `RECRUITING` | `NOT_RECRUITING` |
  | 4 | Đang có yêu cầu `PENDING` | `ALREADY_PENDING` |
  | 5 | Yêu cầu trước đã bị `REJECTED` | `REJECTED_BEFORE` |

- **BR-F07-03:** Mỗi user có tối đa một yêu cầu cho mỗi bài tuyển. Yêu cầu đã `CANCELLED` có thể gửi lại; lần gửi lại đưa yêu cầu về `PENDING` với lời nhắn mới.
- **BR-F07-04:** Người gửi chỉ hủy được yêu cầu đang `PENDING`.
- **BR-F07-05:** Chỉ owner bài tuyển chấp nhận hoặc từ chối được, và chỉ với yêu cầu `PENDING`. Chấp nhận yêu cầu khi bài không còn `RECRUITING` thì bị từ chối với lỗi 409.

**Lời mời (Invitation)**
- **BR-F07-06:** Owner chỉ mời được khi bài đang `RECRUITING`. Không mời được chính mình, người đã là thành viên, hay người đang có lời mời `PENDING` của bài đó.
- **BR-F07-07:** Nếu người được mời đang có yêu cầu `PENDING` với bài này, hệ thống không tạo lời mời; trả 409 và gợi ý owner chấp nhận yêu cầu đó.
- **BR-F07-08:** Người được mời chấp nhận lời mời thì trở thành thành viên, như khi owner chấp nhận một yêu cầu (áp dụng BR-F07-09). Chấp nhận khi bài không còn `RECRUITING` thì bị từ chối với lỗi 409. Lời mời `DECLINED` hoặc `CANCELLED` có thể được gửi lại.

**Nhận thành viên và tự tạo Space**
- **BR-F07-09:** Mỗi lần nhận thành viên (chấp nhận yêu cầu hoặc chấp nhận lời mời) chạy trong **một transaction**, có khóa dòng bản ghi tuyển:
  1. Nếu bài **chưa có Space**: tạo Space, đặt tên theo `spaceNameFor` của PR #16:
     - Project: tên project.
     - Nhóm học có lớp: "Môn · Lớp".
     - Nhóm học không có lớp: "Nhóm học Môn".

     Thêm owner với vai trò `OWNER`. Tạo kênh `#general` (mặc định, `isDefault = true`). Liên kết Space với bài tuyển.
  2. Thêm người được nhận vào Space với vai trò `MEMBER`.
  3. Tăng `acceptedCount`, tính lại trạng thái theo BR-F05-04. Bài sang `FULL` khi đủ người.
  4. Một bài tuyển chỉ có tối đa **một** Space. Hai lần chấp nhận gần như đồng thời không được tạo hai Space, và không được nhận quá `maxMembers`.
- **BR-F07-10:** Sau khi transaction thành công, phát sự kiện cho F11:

  | Sự kiện | Gửi cho |
  |---|---|
  | `JOIN_REQUEST_CREATED` | owner |
  | `JOIN_REQUEST_ACCEPTED` | người gửi yêu cầu |
  | `JOIN_REQUEST_REJECTED` | người gửi yêu cầu |
  | `INVITATION_CREATED` | người được mời |
  | `INVITATION_ACCEPTED` | owner |

  Khi F11 chưa có, sự kiện được ghi log và bỏ qua; không làm hỏng thao tác chính.
- **BR-F07-11:** Khi bài sang `FULL` hoặc `CLOSED`, các yêu cầu và lời mời `PENDING` **giữ nguyên** nhưng không chấp nhận được (BR-F07-05, BR-F07-08). Khi bài mở lại `RECRUITING`, chúng chấp nhận được trở lại. (Xem Q-F07-01.)
- **BR-F07-12:** Ai thấy được gì:
  - Danh sách yêu cầu của một bài: chỉ owner xem được.
  - Yêu cầu của chính mình: người gửi xem được.
  - `spaceId` trên bài tuyển: chỉ owner và thành viên thấy; người khác nhận `null`.
- **BR-F07-13:** Người đang bị ban khỏi Space của bài tuyển không gửi được yêu cầu (trả `REJECTED_BEFORE`) và không được mời. Gỡ ban (F08) thì hết chặn.

## 5. Dữ liệu

| Trường | Bắt buộc | Ràng buộc | Ghi chú |
|---|---|---|---|
| Lời nhắn khi xin vào `message` | Không | tối đa 500 ký tự | Ví dụ: "Mình biết React 1 năm, rảnh tối T3–T5" |
| Lời nhắn khi mời `message` | Không | tối đa 500 ký tự | |
| Trạng thái yêu cầu | — | `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED` | |
| Trạng thái lời mời | — | `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED` | |

## 6. Luồng chính

**Xin vào và được nhận (kịch bản A, B)**
1. User B mở bài tuyển đang `RECRUITING`, bấm "Xin tham gia", nhập lời nhắn (tùy chọn), gửi.
2. Nút đổi thành "Đang chờ duyệt" kèm lựa chọn "Hủy yêu cầu".
3. Owner A mở "Yêu cầu tham gia" trên bài: thấy B, lời nhắn, tóm tắt profile (trường, skill), link xem profile.
4. A bấm "Chấp nhận".
   - Nếu là người đầu tiên: hệ thống tạo Space tên "Expense Tracker" có kênh `#general`, A là Owner, B là Member.
5. Phía B: nút đổi thành "Vào nhóm", mở thẳng Space.
6. Tiến độ trên thẻ bài tăng (ví dụ 1/2). Khi đủ người, nhãn thành "Đã đủ người".

**Mời (US-F07-04)**
1. Owner A xem profile hoặc bài Find Project của C, bấm "Mời vào nhóm", chọn bài tuyển của mình (nếu có nhiều bài), gửi.
2. C thấy lời mời trong mục "Lời mời", bấm "Chấp nhận" → trở thành thành viên Space như bước 4 ở trên.

## 7. Tiêu chí nghiệm thu

**Gửi và hủy yêu cầu**
- **AC-F07-01:** *Given* bài đang `RECRUITING` và B chưa từng gửi *When* B gửi yêu cầu *Then* nhận 201, yêu cầu ở `PENDING`, xem lại bài thấy `viewer.joinRequestStatus = PENDING`.
- **AC-F07-02:** *Given* lần lượt từng trường hợp ở BR-F07-02 *When* gửi yêu cầu *Then* nhận 409 với `code` tương ứng (`OWNER` là 403) và thông báo tiếng Việt khớp `JOIN_BLOCKER_MESSAGES`.
- **AC-F07-03:** *Given* B có yêu cầu `PENDING` *When* B hủy *Then* yêu cầu thành `CANCELLED`; B gửi lại được và yêu cầu về `PENDING` (vẫn chỉ có 1 bản ghi).
- **AC-F07-04:** *Given* yêu cầu đã `ACCEPTED` hoặc `REJECTED` *When* B hủy *Then* nhận 409.

**Chấp nhận, từ chối, tự tạo Space**
- **AC-F07-05:** *Given* bài chưa có Space và có yêu cầu `PENDING` của B *When* owner chấp nhận *Then* có đúng 1 Space mới, tên đúng BR-F07-09, có kênh `#general` mặc định, owner là `OWNER`, B là `MEMBER`; response trả `spaceId`; bài có `acceptedCount = 1`.
- **AC-F07-06:** *Given* bài đã có Space và yêu cầu `PENDING` của C *When* owner chấp nhận *Then* không tạo Space mới, C được thêm vào Space cũ, `acceptedCount` tăng 1.
- **AC-F07-07:** *Given* `maxMembers = 2` và `acceptedCount = 1` *When* owner chấp nhận thêm 1 người *Then* bài thành `FULL`; chấp nhận thêm yêu cầu khác thì nhận 409.
- **AC-F07-08:** *Given* bài chưa có Space, có hai yêu cầu `PENDING` *When* owner chấp nhận cả hai gần như cùng lúc (2 request song song) *Then* chỉ có 1 Space, cả hai đều là thành viên, `acceptedCount = 2`.
- **AC-F07-09:** *Given* `maxMembers = 1`, có hai yêu cầu `PENDING` *When* chấp nhận cả hai song song *Then* đúng 1 lần thành công, lần kia nhận 409, `acceptedCount = 1`.
- **AC-F07-10:** *Given* yêu cầu `PENDING` *When* owner từ chối *Then* yêu cầu thành `REJECTED`, không thêm thành viên; người đó không gửi lại được (`REJECTED_BEFORE`).
- **AC-F07-11:** *Given* user không phải owner *When* chấp nhận, từ chối hoặc xem danh sách yêu cầu của bài *Then* nhận 403.
- **AC-F07-12:** *Given* bài `CLOSED` có yêu cầu `PENDING` *When* owner chấp nhận *Then* nhận 409; owner mở lại bài rồi chấp nhận thì thành công.

**Lời mời**
- **AC-F07-13:** *Given* bài `RECRUITING` *When* owner mời C *Then* nhận 201, C thấy lời mời `PENDING` trong danh sách lời mời của mình.
- **AC-F07-14:** *Given* C có lời mời `PENDING` *When* C chấp nhận *Then* C thành thành viên Space (tạo Space nếu là người đầu tiên, như AC-F07-05), `acceptedCount` tăng 1.
- **AC-F07-15:** *Given* C đang có yêu cầu `PENDING` với bài *When* owner mời C *Then* nhận 409, không tạo lời mời.
- **AC-F07-16:** *Given* lời mời `PENDING` *When* C từ chối, hoặc owner hủy *Then* lời mời thành `DECLINED` hoặc `CANCELLED`, không ai được thêm vào Space; owner mời lại được.
- **AC-F07-17:** *Given* owner mời chính mình hoặc mời người đã là thành viên *When* gửi *Then* nhận 409.
- **AC-F07-17a:** *Given* D đang bị ban khỏi Space của bài *When* D gửi yêu cầu, hoặc owner mời D *Then* lần lượt nhận 409 `REJECTED_BEFORE` và 409.

**Quyền xem**
- **AC-F07-18:** *Given* bài đã có Space *When* người ngoài nhóm xem bài *Then* `recruitment.spaceId = null`; owner và thành viên thấy `spaceId` thật.

**End-to-end (Tester chạy trên 2 trình duyệt)**
- **AC-F07-19:** Kịch bản A từ bước "B thấy bài" đến "Space được tạo" chạy được hoàn toàn trên giao diện với BE thật, không cần F5 thủ công ở phía owner để thấy kết quả (có thể F5 ở phía B cho đến khi F11 có thông báo realtime).

## 8. API

Endpoint trong [`specs/api/openapi.yaml`](../api/openapi.yaml), tag `F07`:

| Method | Path | Mục đích |
|---|---|---|
| POST | `/posts/{postId}/join-requests` | Gửi (hoặc gửi lại) yêu cầu tham gia |
| DELETE | `/posts/{postId}/join-requests/me` | Hủy yêu cầu của mình |
| GET | `/posts/{postId}/join-requests` | Owner xem danh sách yêu cầu |
| GET | `/me/join-requests` | Xem các yêu cầu mình đã gửi |
| POST | `/join-requests/{requestId}/accept` | Owner chấp nhận |
| POST | `/join-requests/{requestId}/reject` | Owner từ chối |
| POST | `/posts/{postId}/invitations` | Owner mời một user |
| DELETE | `/invitations/{invitationId}` | Owner hủy lời mời |
| GET | `/me/invitations` | Xem lời mời mình nhận |
| POST | `/invitations/{invitationId}/accept` | Người được mời chấp nhận |
| POST | `/invitations/{invitationId}/decline` | Người được mời từ chối |

## 9. Giao diện

- **Nút trên thẻ bài tuyển** (tách riêng với Like), đổi theo `recruitment.viewer` và `recruitment.status`:

  | Tình huống | Nút |
  |---|---|
  | Chưa gửi hoặc đã hủy | "Xin tham gia" |
  | Đang chờ | "Đang chờ duyệt" + "Hủy yêu cầu" |
  | Bị từ chối | "Đã bị từ chối" (không bấm được) |
  | Đã là thành viên | "Vào nhóm" |
  | Là owner | "Yêu cầu tham gia (n)" |
  | Bài `FULL` / `CLOSED` | Nhãn trạng thái, không có nút |

- **Hộp xin tham gia:** ô lời nhắn tối đa 500 ký tự, có bộ đếm.
- **Trang / panel "Yêu cầu tham gia" của owner:** tab Đang chờ / Đã xử lý; mỗi dòng có avatar, tên, trường, skill, lời nhắn, thời gian, nút Chấp nhận / Từ chối (từ chối có hộp xác nhận).
- **Mục "Lời mời"** của user: danh sách lời mời đang chờ, nút Chấp nhận / Từ chối.
- **Nút "Mời vào nhóm"** trên trang profile và bài Find Project: chỉ hiện khi người xem có ít nhất một bài tuyển đang `RECRUITING`.

## 10. Câu hỏi còn mở

Không còn câu hỏi mở. Các quyết định đã chốt:

| Mã | Câu hỏi | Quyết định |
|---|---|---|
| Q-F07-01 | Bài `FULL` / `CLOSED` thì yêu cầu, lời mời đang chờ xử lý thế nào? | Giữ nguyên, khóa chấp nhận cho đến khi bài mở lại (BR-F07-11) |
| Q-F07-02 | Người bị từ chối có được gửi lại không? | Không, trong MVP. Owner vẫn mời được người đó |
| Q-F07-03 | Thành viên rời hoặc bị kick có trả lại chỗ không? | Có, bài tự về `RECRUITING` nếu chưa `CLOSED` (BR-F05-04). F08 dùng chung hàm cập nhật số chỗ với F07 |
| Q-F07-04 | Người bị ban khỏi Space thì sao? | Không gửi yêu cầu lại được, owner không mời lại được cho đến khi gỡ ban (BR-F07-13) |

## 11. Trạng thái triển khai (tuần 4)

Đã làm:
- **BE:** đủ 11 endpoint ở mục 8 (`membership.routes.ts`, `membership.service.ts`).
  - Nhận thành viên chạy trong transaction, khóa dòng `recruitments` (`SELECT … FOR UPDATE`): chấp nhận song song chỉ tạo 1 Space, không vượt số chỗ (AC-F07-08, 09).
  - Space tạo ở lần nhận đầu: tên theo `spaceNameFor`, owner là `OWNER`, kênh `general` mặc định.
  - Lỗi 409 kèm `code` máy đọc được (`OWNER`, `ALREADY_MEMBER`, `NOT_RECRUITING`, `ALREADY_PENDING`, `REJECTED_BEFORE`, `BANNED`, `FULL`, `REQUEST_PENDING`, `ALREADY_INVITED`).
  - `Recruitment.pendingRequestCount` cho owner. `JoinRequest` / `Invitation` thêm `title` và `user.skills`.
  - Kick / ban / rời Space (F08) gọi `syncSeatsOfSpace`: bài `FULL` trả lại chỗ (Q-F07-03).
  - Sự kiện thông báo hiện chỉ ghi log (`services/events.ts`), F11 sẽ nối vào.
  - Test API `BE/src/test/api/membership.api.test.ts` phủ AC-F07-01 → 18 và 17a.
- **FE:**
  - `JoinAction` trên thẻ bài: Xin tham gia (lời nhắn ≤ 500 ký tự), Đang chờ duyệt + Hủy, Đã bị từ chối, nhận / từ chối lời mời, Vào nhóm.
  - `JoinRequestsModal` cho owner: tab Đang chờ / Đã xử lý, chấp nhận, từ chối có xác nhận.
  - `InviteDialog`: nút "Mời vào nhóm" ở hồ sơ người khác và thẻ Find Project, chỉ hiện khi mình có bài đang tuyển.
  - Trang `/me/requests` (menu "Lời mời & yêu cầu").
  - Mock API cùng luật với BE. Test `FE/src/features/posts/__tests__/membership.test.tsx`.

Còn lại, có chủ đích:

| Mục | Lý do / khi nào làm |
|---|---|
| Thông báo trong app cho các sự kiện F07 | F11; hiện chỉ ghi log sự kiện |
| Số lời mời đang chờ trên menu | Làm cùng F11 (chuông thông báo) |

## Lịch sử

| Ngày | Thay đổi | Người |
|---|---|---|
| 21/12/2026 | Tạo bản nháp từ PRD v1.0, model và `recruitment.policy.ts` của PR #16 | Trưởng nhóm |
| 21/12/2026 | Chốt Q-F07-01…04 theo đề xuất: thêm BR-F07-13, AC-F07-17a | Trưởng nhóm |
| 21/12/2026 | Triển khai BE + FE, thêm mục 11 trạng thái triển khai | Trưởng nhóm |
