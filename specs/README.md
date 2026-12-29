# Specs — phát triển theo đặc tả (spec-driven)

Mọi tính năng của UniSpace đi theo thứ tự: **spec → API contract → code → test**. Không viết code cho một tính năng khi spec của nó chưa ở trạng thái `Approved`.

```text
PRD (nguồn yêu cầu, giữ ngoài repo)
  └─▶ specs/Fxx-.../spec.md     ← cái gì và vì sao: user story, luật nghiệp vụ, tiêu chí nghiệm thu
        └─▶ specs/api/openapi.yaml  ← hợp đồng API duy nhất giữa FE và BE
              └─▶ specs/Fxx-.../plan.md + tasks.md  ← làm thế nào, chia việc
                    └─▶ PR code (trỏ về spec + AC)  ──▶  test đặt tên theo mã AC
```

## Cấu trúc thư mục

```text
specs/
├── README.md              # tài liệu này
├── constitution.md        # nguyên tắc chung mọi spec và mọi PR phải theo
├── lotrinh.md             # lộ trình 7 tuần hoàn thành MVP
├── _templates/            # mẫu để copy khi tạo spec mới
│   ├── spec.md
│   ├── plan.md
│   └── tasks.md
├── api/
│   └── openapi.yaml       # hợp đồng API (OpenAPI 3.1), CI lint ở mỗi PR
└── F05-recruitment-posts/ # một thư mục cho mỗi feature (F01–F09, F11, F11b, F12–F14, F14b, F16 đã có)
    ├── spec.md
    ├── plan.md            # tạo khi spec đã Approved
    └── tasks.md
```

## Quy trình

### 1. Viết spec (PR loại `docs(spec)`)

1. Tạo nhánh `docs/spec-fxx-ten-feature` từ `dev`.
2. Copy `_templates/spec.md` vào `specs/Fxx-ten-feature/spec.md`, điền theo PRD.
3. Thêm hoặc sửa endpoint tương ứng trong `api/openapi.yaml`, gắn tag `Fxx`.
4. Mở PR vào `dev`, trạng thái spec là `Review`. Mời ít nhất 1 FE, 1 BE và Tester cùng đọc.
5. Khi cả nhóm đồng ý: đổi trạng thái thành `Approved`, trưởng nhóm merge.

Spec chỉ nói **cái gì** và **luật nào**, không nói cách cài đặt. Tên bảng, thư viện, cấu trúc component thuộc về `plan.md`.

### 2. Lập kế hoạch

Sau khi spec `Approved`, người phụ trách BE và FE viết `plan.md` và `tasks.md` (copy từ `_templates/`). Mỗi task đủ nhỏ để làm trong 1 PR, ghi rõ AC nào nó đáp ứng. Có thể đưa vào cùng PR với task đầu tiên.

### 3. Code (PR loại `feat`, `fix`)

- Mỗi PR ghi trong mô tả: spec nào, task nào, AC nào (đã có sẵn trong mẫu PR).
- BE trả response đúng schema trong `openapi.yaml`. FE dùng type sinh từ `openapi.yaml` thay vì tự định nghĩa lại.
- Test đặt tên bắt đầu bằng mã AC, ví dụ `it('AC-F05-03: tự chuyển FULL khi đủ người', ...)`, để tra ngược từ spec ra test.

### 4. Khi yêu cầu thay đổi

Sửa spec **trước**, qua một PR riêng, rồi mới sửa code. Không sửa code lệch khỏi spec rồi để spec lỗi thời. Ghi thay đổi vào mục "Lịch sử" cuối spec.

## Trạng thái spec

| Trạng thái | Ý nghĩa |
|---|---|
| `Draft` | Đang viết, chưa cần review |
| `Review` | PR spec đang mở, chờ nhóm góp ý |
| `Approved` | Đã chốt, được phép code |
| `Implemented` | Code đã merge vào `dev`, mọi AC có test |
| `Deprecated` | Bị thay thế, ghi rõ bởi spec nào |

## Mã định danh

- Feature: `F00`–`F14`, theo kế hoạch MVP. Từ `F15` là phần làm thêm.
- Tiêu chí nghiệm thu: `AC-Fxx-nn` (ví dụ `AC-F05-03`).
- Luật nghiệp vụ: `BR-Fxx-nn` (ví dụ `BR-F07-02`).
- Câu hỏi còn mở: `Q-Fxx-nn`. Spec không được `Approved` khi còn câu hỏi chặn chưa trả lời.

## Danh mục spec

| Mã | Feature | Ưu tiên | Trạng thái |
|---|---|---|---|
| [F01](F01-authentication/spec.md) | Authentication | P1 | Đã triển khai (spec viết bù 22/12; giới hạn đăng nhập sai 24/12) |
| [F02](F02-profile-academic/spec.md) | Profile và dữ liệu học thuật | P1 | Đã triển khai (tuần 1, spec viết bù 22/12) |
| [F03](F03-community/spec.md) | Community | P0 | Đã triển khai (tuần 1, spec viết bù 22/12; quản lý thành viên 24/12) |
| [F04](F04-post-feed-comment/spec.md) | Post, Feed, Comment, Like, Upload | P1 | Đã triển khai (tuần 2) |
| [F05](F05-recruitment-posts/spec.md) | Find Teammate, Find Project, Find Study Group | P0 | Đã triển khai (tuần 3) |
| [F06](F06-search/spec.md) | Search | P0 | Đã triển khai (bản ngắn, tuần 6) |
| [F07](F07-join-request-space/spec.md) | Join Request, Invitation, tự tạo Space | P0 | Đã triển khai (tuần 4) |
| [F08](F08-space-channel-member/spec.md) | Space, Channel, quản lý thành viên | P1 | Đã triển khai (bản ngắn, tuần 5) |
| [F09](F09-realtime-chat/spec.md) | Realtime Chat | P0 | Đã triển khai (tuần 5) |
| F10 | Direct Message | P2 | Đã triển khai ngoài kế hoạch, chưa có spec riêng: nhắn tin 1-1 giữa bạn bè (trang `/messages`, `direct.service`) |
| [F11](F11-notifications/spec.md) | Notification (bản tối thiểu) | P2 | Đã triển khai (tuần 7) |
| [F11b](F11b-thong-bao-mo-rong/spec.md) | Thông báo mở rộng: bình luận, lượt thích, nhắc tên, kết quả báo cáo | P2 | Approved (29/12), chưa code; bắt đầu từ thông báo bình luận |
| [F12](F12-report-admin/spec.md) | Report và Admin | P2 | Đã triển khai (tuần 8) |
| [F14](F14-school-verification/spec.md) | Xác minh trường học (huy hiệu, cộng đồng nội bộ trường) | P1 | Đã triển khai (24/12), cách xác minh chuyển sang F14b |
| [F14b](F14b-dang-ky-email-truong/spec.md) | Đăng ký bằng email trường, Admin quản lý trường và ngành | P1 | Đã triển khai (29/12) |
| [F16](F16-goi-y-phu-hop/spec.md) | Gợi ý nhóm và đồng đội phù hợp | P2 | Đã triển khai (29/12) |
| [F13](F13-dang-go-da-xem/spec.md) | Online, Typing, Read receipt | P2–P3 | Đã triển khai (29/12): đang gõ, đã xem; danh sách thành viên online / offline có từ trước (`presence.service`) |

Spec F01, F02, F03 được viết bù sau khi đã có code nên mô tả **đúng hành vi hiện tại**. Chỗ code lệch PRD hoặc còn thiếu được ghi ở mục "Câu hỏi còn mở" của từng spec.

## Kiểm tra tự động

- CI job **API spec** chạy `redocly lint` trên `specs/api/openapi.yaml` ở mỗi PR. File không hợp lệ thì PR không merge được.
- Lint và xem trước tài liệu API trên máy (chạy ở thư mục gốc):

  ```sh
  npx @redocly/cli@2.80.0 lint
  npx @redocly/cli@2.80.0 preview-docs specs/api/openapi.yaml
  ```

- FE sinh type TypeScript từ spec (chạy ở thư mục gốc, ghi vào `FE/src/shared/api/schema.d.ts` theo `redocly.yaml`):

  ```sh
  npx openapi-typescript@7.13.0
  ```

  Khi FE bắt đầu dùng file này, thêm bước kiểm tra vào CI: sinh lại rồi báo lỗi nếu khác bản đã commit.
