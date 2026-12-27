# Nhật ký kiểm thử hồi quy — Vòng 2 (issue #12)

> Người chạy: Dương Nguyễn Phú Quý · Ngày chạy: 20/12/2026 · Đối chiếu với [Bug Log vòng 1](./qa_round1_bug_log.md) và [nhật ký vòng 1](./qa_round1_execution_log.md).

## 1. Môi trường và phạm vi

| Mục | Giá trị |
| --- | --- |
| Mã nguồn | `develop` tại `f1c43d8`: đã gộp PR #20 (ghi danh, tiền chờ, phê duyệt), #21 (xem trước lịch, theo dõi học bù), #22 (điều hướng Quản lý) |
| Chưa gộp | PR #17 (Khang, issue #6) và PR #18 (Huy, issue #7) vẫn mở. Các bản sửa trong hai PR này **chưa** được kiểm vòng này |
| Cách dựng | `docker compose down -v && docker compose up --build -d --wait`, dữ liệu seed sạch |
| Công cụ | `scripts/qa/round1-api.mjs` (thêm ca `K3-check`; ngày tạo dữ liệu nay tính theo ngày chạy) và trình duyệt cho các lỗi giao diện |
| Bằng chứng | `docs/testing/evidence/qa-round2/api-results.json` |
| Bản Live | Vẫn phục vụ `assets/index-7jMKprD7.js`, giống ngày 10/12 → chưa kiểm trên Live (ENV-01) |

**Thay đổi ở kịch bản:** dữ liệu seed sinh buổi học theo ngày chạy. Vòng 1 ghi cứng các ngày tháng 12, nên chạy lại sau ngày đó thì TC-MK-07 báo "Thời gian buổi bù riêng phải ở tương lai." Đây là lỗi của kịch bản, không phải của sản phẩm. Kịch bản nay dùng hàm `at(ngày, giờ)` tính từ hôm nay.

## 2. Kết quả chạy lại 48 ca

| Kết quả | Vòng 1 (10/12) | Vòng 2 (20/12) |
| --- | ---: | ---: |
| Ca API PASS | 42 | 42 |
| Ca API FAIL | 1 (TC-MK-08) | 1 (TC-MK-08) |
| Ca giao diện FAIL | 3 (TC-MK-05, TC-AP-04, TC-EN-09) | 2 (TC-MK-05, TC-EN-09) |
| **Tổng PASS / 48** | **44** | **45** |

Không có ca nào đang PASS bị hỏng sau khi gộp PR #20–#22.

## 3. Trạng thái từng lỗi

| Mã | Vòng 2 | Cách kiểm | Kết quả thực tế |
| --- | --- | --- | --- |
| BUG-01 (K1) | **Còn lỗi** | API, TC-MK-08 | `release-booking` vẫn trả 201 "Đã hủy lịch học bù…", quyền về PENDING_SLOT |
| BUG-02 (K2) | **Còn lỗi** | API, `K2-check` | Duyệt Có mặt → Vắng: 201, `effectSummary` rỗng, 2 đánh giá của buổi vẫn còn |
| BUG-03 (K3) | **Sửa một phần** | API, `K3-check` | Đã sửa: duyệt đề nghị có "Trước" đã cũ bị chặn: 409 "Điểm danh đã thay đổi. Hãy kiểm tra lại đề nghị.". Còn lỗi: vẫn nhận đề nghị trùng khi đề nghị trước cho cùng ô điểm danh còn chờ (B trùng A, D trùng C đều 201). Đề nghị cũ bị chặn vẫn nằm ở tab Chờ duyệt, Quản lý phải tự bấm Từ chối. PR #18 có nêu "chặn gửi trùng yêu cầu PENDING" nhưng chưa gộp |
| BUG-04 | **Còn lỗi** | UI | Lý do loại nay bị ẩn sau nút "▸ Xem điều kiện và lý do". Phải bấm mới thấy, càng xa yêu cầu "lý do nằm cạnh tên buổi" |
| BUG-05 | **Đã sửa** | UI | Khung Trước/Sau hiện "Học viên · …", "Mức đánh giá · Đạt", "Trạng thái · Đang tuyển sinh"; tab Lịch sử không còn tên trường tiếng Anh |
| BUG-06 | **Còn lỗi** | UI | Bản in phiếu thu PT-2026-0906 vẫn không có số buổi, ngày khai giảng hay lịch học; `printDocument.ts` không đổi |
| BUG-07 | **Còn lỗi** | Mã nguồn | `printDocument.ts:224` vẫn in thẳng `enrollment.status`; tệp không đổi từ vòng 1 |
| BUG-08 | **Còn lỗi** | UI | Dòng của Lý Bảo Trâm vẫn hiện `NO_SHOW` |
| BUG-09 | **Còn lỗi** | UI | Đăng nhập rồi mở `/app` vẫn báo "Không tìm thấy trang" |
| ENV-01 | **Còn** | HTTP | Bản Live vẫn là `index-7jMKprD7.js` |

## 4. Việc tiếp theo

- **Huy (#7):** BUG-01, BUG-02, BUG-04, BUG-07, BUG-08, và phần chặn đề nghị trùng của BUG-03. Khi PR #18 gộp vào `develop`, chạy lại `node scripts/qa/round1-api.mjs` và các ca TC-MK-05, TC-MK-08.
- **Khang (#6):** BUG-06. PR #17 chưa có phần in phiếu thu, theo mục "Not covered" của PR.
- **Hướng (#11):** triển khai lại bản Live từ `develop` (ENV-01) và xử lý BUG-09. Sau đó QA chạy TC-RB-01, TC-AU-04, TC-MK-08 trên Live.
