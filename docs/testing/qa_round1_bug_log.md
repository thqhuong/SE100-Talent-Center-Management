# Bug Log — Kiểm thử chức năng vòng 1 (issue #12)

> Người ghi: Dương Nguyễn Phú Quý · Ngày: 10/12/2026 · Môi trường: Docker local, `develop@1fbf7cf`, dữ liệu seed sạch. Chi tiết từng ca ở [nhật ký thực thi](./qa_round1_execution_log.md).
> Mức độ: **Major** = sai quy tắc nghiệp vụ đã chốt; **Minor** = sai hiển thị, không sai dữ liệu; **Trivial** = chỉ ảnh hưởng thẩm mỹ.
> Người xử lý ghi theo phân công ngày 04/11. Mục chưa rõ người nhận để trưởng nhóm phân.
> Bảng dưới ghi trạng thái tại [vòng 2 ngày 20/12](./qa_round2_regression_log.md). Xem [kết quả đối chiếu ngày 27/12](./qa_round2_regression_log.md#5-đối-chiếu-khi-rà-soát-pr-25-ngày-27122026) cho bản đã gộp #17 và #18.

## Tổng hợp

| Mã | Tóm tắt | Mức độ | Ca liên quan | Đề xuất người xử lý | Trạng thái (20/12, `develop@f1c43d8`) |
| --- | --- | --- | --- | --- | --- |
| BUG-01 | Lịch bù đã xác nhận vẫn hủy được (K1) | Major | TC-MK-08 | Huy (#7) | Còn lỗi |
| BUG-02 | Duyệt sửa Có mặt → Vắng không xử lý hệ quả (K2) | Major | TC-AT-07, K2 | Huy (#7) | Còn lỗi |
| BUG-03 | Phê duyệt không kiểm tra dữ liệu gốc đã đổi, nhận đề nghị trùng (K3) | Major | K3 | Trưởng nhóm phân | Sửa một phần: chặn dữ liệu cũ, còn nhận đề nghị trùng |
| BUG-04 | Lý do loại buổi bù không nằm cạnh tên buổi | Minor | TC-MK-05 | Huy (#7) | Còn lỗi |
| BUG-05 | Khung Trước/Sau hiện tên trường tiếng Anh | Minor | TC-AP-04 | Trưởng nhóm phân | Đã sửa (PR #20) |
| BUG-06 | Phiếu thu in thiếu lịch cam kết | Minor | TC-EN-09 | Khang (#6) | Còn lỗi |
| BUG-07 | Bản in hồ sơ tiến bộ hiện "ACTIVE" | Trivial | TC-AT-08 | Huy (#7) | Còn lỗi |
| BUG-08 | Danh sách quyền bù hiện "NO_SHOW" | Minor | TC-MK-08 | Huy (#7) | Còn lỗi |
| BUG-09 | Đường dẫn `/app` báo "Không tìm thấy trang" | Trivial | — | Hướng | Còn lỗi |
| ENV-01 | Bản Live chạy build cũ hơn `develop` | Chặn kiểm thử trên Live | Toàn bộ | Hướng (#11) | Còn lỗi |

## Chi tiết

### BUG-01 — Lịch bù đã xác nhận vẫn hủy được (K1)

- **Quy tắc:** quyết định Đ3 (đợt 2): không đổi lịch bù. Đã xác nhận buổi bù thì vắng buổi đó là hết lượt.
- **Bước tái hiện:** xác nhận một lịch bù (ví dụ An vào K15 buổi 2) → gọi `POST /api/v1/makeup-rights/:id/release-booking`, hoặc bấm "Hủy lịch học bù" ở màn Nghỉ & Trợ lý học bù.
- **Thực tế:** 201 "Đã hủy lịch học bù và trả quyền học bù về trạng thái Chờ xếp lịch."; quyền về PENDING_SLOT và có thể xếp lại buổi khác.
- **Mong đợi:** không có thao tác hủy hay đổi lịch bù đã xác nhận; API từ chối.
- **Vị trí mã:** `backend/src/modules/makeup-assistant/makeup-assistant.controller.ts:726`; nút ở `frontend/src/pages/TeachingMakeupPages.tsx:841`; nhãn `RELEASE_MAKEUP_BOOKING` ở `frontend/src/components/UiPrimitives.tsx:161`.

### BUG-02 — Duyệt sửa Có mặt → Vắng không xử lý hệ quả (K2)

- **Bước tái hiện:** chốt K12 buổi 3 với An Có mặt, có đánh giá kỹ năng → Giảng viên đề nghị đổi An sang Vắng → Quản lý duyệt.
- **Thực tế:** 201, `effectSummary` rỗng; điểm danh thành ABSENT. Hai bản ghi đánh giá ở buổi đó vẫn nằm trên danh sách điểm danh của buổi. Màn Hồ sơ tiến bộ không còn hiện chúng, nhưng không có thông báo nào. Cũng không xét quyền bù cho buổi vắng này.
- **Mong đợi (cần nhóm chốt):** khi đổi sang Vắng, xử lý rõ đánh giá của buổi đó (gỡ hoặc giữ kèm ghi chú). Báo hệ quả trong `effectSummary` giống chiều ngược lại ("…thu hồi quyền học bù chưa dùng"). Nêu rõ có cấp quyền bù hay không.
- **Vị trí mã:** nhánh `POST_LOCK_ATTENDANCE_EDIT` trong `backend/src/modules/governance/governance.controller.ts` (khối từ dòng 170).

### BUG-03 — Phê duyệt không kiểm tra dữ liệu gốc (K3)

- **Bước tái hiện:** An ở K12 buổi 3 đang Vắng. Gửi hai đề nghị A, B cùng "→ Có mặt", duyệt A. Gửi C, D cùng "→ Vắng", duyệt D. Sau đó duyệt C, rồi duyệt B.
- **Thực tế:** B được tạo dù A còn chờ cho cùng ô điểm danh. C và B đều được duyệt (201), dù khung "Trước" của chúng đã không còn đúng với dữ liệu thật. Ví dụ tương tự trên seed: đề nghị mở lớp GT-CB1-K05 dưới sĩ số vẫn ghi `enrolledCount: 2`, trong khi lớp đã đủ 5/5.
- **Mong đợi:** trước khi áp dụng, so dữ liệu hiện tại với `beforeSnapshot`. Nếu khác thì từ chối hoặc yêu cầu Quản lý xem lại. Không nhận đề nghị mới khi đã có đề nghị chờ cho cùng đối tượng.
- **Vị trí mã:** `backend/src/modules/governance/governance.controller.ts` (`decision`, dòng 170 trở đi).

### BUG-04 — Lý do loại buổi bù không nằm cạnh tên buổi

- **Màn:** Nghỉ & Trợ lý học bù → Soi 6 tiêu chí → "Xem … buổi không đạt tiêu chí".
- **Thực tế:** mỗi thẻ có tên buổi, 6 chip tiêu chí, rồi mới tới dòng đỏ "Loại: …" ở cuối thẻ.
- **Mong đợi (góp ý nhóm 7):** lý do chính ngắn ("Hết chỗ", "Trùng lịch", "Khác chủ đề") đặt ngay cạnh tên buổi.

### BUG-05 — Khung Trước/Sau hiện tên trường tiếng Anh

- **Màn:** Phê duyệt (Quản lý).
- **Thực tế:** `studentName: …`, `skillName: …`, `level: ACHIEVED`, `remainingBalance: 2400000`, `status: PENDING_SLOT`, `action: GRANT_MAKEUP_RIGHT`.
- **Mong đợi (góp ý nhóm 4, UC-06 E3):** nhãn tiếng Việt ("Học viên", "Kỹ năng", "Mức: Đạt", "Số dư còn lại: 2.400.000 ₫"…).
- **Vị trí mã:** `frontend/src/pages/GovernancePages.tsx:83` (hiển thị thẳng `parseSnap`).

### BUG-06 — Phiếu thu in thiếu lịch cam kết

- **Màn:** Học phí & Phiếu thu → Xem phiếu → In / Xuất PDF phiếu thu.
- **Thực tế:** có mã PT, ngày lập, người nộp, hình thức thu, học viên, mã ghi danh, lớp, nhân viên thu, số tiền và chữ ký. Không có số buổi cam kết, ngày khai giảng hay lịch học.
- **Mong đợi (TC-EN-09, SC-13):** có lịch cam kết của khóa để phụ huynh đối chiếu.
- **Vị trí mã:** `printReceiptDocument` trong `frontend/src/utils/printDocument.ts:130`.

### BUG-07 — Bản in hồ sơ tiến bộ hiện "ACTIVE"

- **Thực tế:** "Trạng thái ghi danh: ACTIVE".
- **Mong đợi:** "Đang học" (hoặc nhãn tiếng Việt tương ứng).
- **Vị trí mã:** `frontend/src/utils/printDocument.ts:224`.

### BUG-08 — Danh sách quyền bù hiện "NO_SHOW"

- **Màn:** Nghỉ & Trợ lý học bù → Quyền & Trợ lý học bù.
- **Thực tế:** sau khi học viên vắng buổi bù, cột Trạng thái hiện chữ `NO_SHOW`. Các trạng thái khác đều đã có nhãn ("Chờ xếp lịch", "Đã học bù", "Đã thu hồi").
- **Mong đợi:** nhãn tiếng Việt, ví dụ "Vắng buổi bù — hết lượt".

### BUG-09 — `/app` báo "Không tìm thấy trang"

- **Bước:** đăng nhập rồi mở `http://localhost:3000/app`.
- **Thực tế:** trang "Không tìm thấy trang".
- **Mong đợi:** chuyển sang `/app/overview`.

### ENV-01 — Bản Live lệch `develop`

- `harmony-music-center.vercel.app` phục vụ gói `assets/index-7jMKprD7.js`. Gói này không có màn Đổi mật khẩu, lệnh `release-booking` hay nút In, tức là build cũ hơn `develop@1fbf7cf`.
- Ảnh hưởng: vòng 1 phải chạy trên Docker local. Video demo và buổi vấn đáp cũng sẽ lệch với mã nộp nếu bản Live không được cập nhật.
- Đề xuất: Hướng triển khai lại từ `develop` (issue #11), rồi báo QA để chạy lại TC-RB-01, TC-AU-04, TC-MK-08 trên Live.
