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
└── F05-recruitment-posts/ # một thư mục cho mỗi feature (F04–F09, F11 đã có)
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

- Feature: `F00`–`F14`, theo kế hoạch MVP.
- Tiêu chí nghiệm thu: `AC-Fxx-nn` (ví dụ `AC-F05-03`).
- Luật nghiệp vụ: `BR-Fxx-nn` (ví dụ `BR-F07-02`).
- Câu hỏi còn mở: `Q-Fxx-nn`. Spec không được `Approved` khi còn câu hỏi chặn chưa trả lời.

## Danh mục spec

| Mã | Feature | Ưu tiên | Trạng thái |
|---|---|---|---|
| F01 | Authentication | P1 | Chưa viết (code đã có, viết bù) |
| F02 | Profile và dữ liệu học thuật | P1 | Chưa viết (code một phần, viết bù) |
| F03 | Community | P0 | Chưa viết (PR #16 đang mở, viết bù) |
| [F04](F04-post-feed-comment/spec.md) | Post, Feed, Comment, Like, Upload | P1 | `Review` (không còn câu hỏi mở) |
| [F05](F05-recruitment-posts/spec.md) | Find Teammate, Find Project, Find Study Group | P0 | `Review` (không còn câu hỏi mở) |
| [F06](F06-search/spec.md) | Search | P0 | Đã triển khai (bản ngắn, tuần 6) |
| [F07](F07-join-request-space/spec.md) | Join Request, Invitation, tự tạo Space | P0 | `Review` (không còn câu hỏi mở) |
| [F08](F08-space-channel-member/spec.md) | Space, Channel, quản lý thành viên | P1 | Đã triển khai (bản ngắn, tuần 5) |
| [F09](F09-realtime-chat/spec.md) | Realtime Chat | P0 | Đã triển khai (tuần 5) |
| F10 | Direct Message | P2 | Chưa viết |
| [F11](F11-notifications/spec.md) | Notification (bản tối thiểu) | P2 | Đã triển khai (tuần 7) |
| F12 | Report và Admin | P2 | Chưa viết |
| F13 | Online, Typing, Read receipt | P2–P3 | Chưa viết |

Với tính năng đã có code (F01, F02, F03), spec viết bù phải mô tả **đúng hành vi hiện tại**. Chỗ nào code lệch PRD thì ghi vào "Câu hỏi còn mở" để nhóm quyết định sửa code hay sửa spec.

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
