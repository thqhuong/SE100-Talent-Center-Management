# Definition of Done (DoD) Cuối kỳ & Lịch Sprint Hoàn thành (28/11/2026 – 15/12/2026)

> **Ngày lập:** 28/11/2026 (Asia/Ho_Chi_Minh)  
> **Mục tiêu:** Đưa đồ án **Harmony — Phần mềm quản lý trung tâm đào tạo âm nhạc (SE100)** đạt 100% chuẩn nghiệm thu cuối kỳ vào mốc bàn giao nội bộ **22:00 ngày 11/12/2026** (sẵn sàng từ **12/12/2026**), hoàn tất tập vấn đáp trước **15/12/2026** (dự phòng 11 ngày trước hạn tạm tính **26/12/2026**).  
> **Tham chiếu:** [Phân công sáu phiếu](./README.md) · [Lịch bàn giao chung](./MILESTONES.md) · [Kiến trúc nền tảng](./FOUNDATION_BLUEPRINT.md) · [Bảng theo dõi](./TRACKING.md)

---

## 1. Ảnh chụp Đánh giá Tiến độ Thực tế (Tính đến 28/11/2026)

| Mảng công việc | Ước lượng | Hiện trạng thực tế ghi nhận | Khoảng trống cần đóng |
| --- | :---: | --- | --- |
| **Backend + PostgreSQL** (`NestJS 11 + Prisma 6`) | **~88%** | 27 models / 16 enums trong `schema.prisma`, 9 controllers / 71 endpoints, 6 domain services, seed 1.670 dòng, `tsc --noEmit` 0 lỗi. | Thiếu đổi mật khẩu, 2 nhánh `ApprovalRequest` (`LATE_LEAVE_MAKEUP_EXCEPTION`, `MAKEUP_EXPIRY_EXTENSION`), lazy-expire quyền bù, sinh mã an toàn đồng thời, xử lý `CENTER_POSTPONED` khi hoãn buổi, siết RBAC API và CRUD sửa HV / thêm phòng. |
| **Frontend UI** (`React 18 + TS + AntD 5`) | **~85%** | 24 routes đủ 4 vai trò + Landing Page, Lịch tổng tuần/tháng, 4 trang chi tiết, Dark mode, Responsive, Toast + Undo, `tsc --noEmit` 0 lỗi. | Thiếu giao diện đổi mật khẩu, nút gửi ngoại lệ báo nghỉ muộn / gia hạn quyền bù / hủy lịch bù, In/Xuất PDF Phiếu thu & Hồ sơ tiến bộ, sửa hồ sơ HV và thêm phòng/thiết bị. |
| **Git, Deploy & CI/CD** | **~50%** | Đã deploy thử Vercel + Neon (`harmony-music-center.vercel.app`) và có `compose.production.yaml`. Code mới nằm trên nhánh cục bộ `feat/harmony-ux-v2`, `origin/develop` vẫn ở starter `aa8c3ae` (04/11). | Chốt commit trên `feat/harmony-ux-v2`, hợp nhất lên `develop`/`main` khi sẵn sàng, nâng cấp CI chạy `tsc` + Unit Tests + `check-full-product.mjs`. |
| **Kiểm thử (Unit / E2E / QA / DB)** | **~25%** | Có script E2E API `scripts/check-full-product.mjs` (8 kịch bản). | Chưa có Unit Tests (`*.spec.ts`), chưa có bộ Functional Test Cases + Bug Log, chưa có biên bản kiểm thử Backup/Restore PostgreSQL (`pg_dump`/`pg_restore`). |
| **Báo cáo Cuối kỳ 5 chương & UML** | **~10%** | Chỉ có dàn ý `docs/report/dot2/report_dot2_skeleton.md` (còn thông tin tech stack cũ). `DATABASE_ERD_SPECIFICATION.md` thiếu 6 bảng mới; Screen Flow cũ 3 vai trò. | Chưa có Chương 2 (UC/Activity/Sequence), ERD 27 bảng, Class Diagram Mục 3.3, Component/Deployment Mục 4.2–4.3, User Manual và bản ghép Word/PDF chuẩn A4 dọc. |
| **Quản trị nhóm, Đợt 2 & Labs** | **~45%** | Hoàn thành bộ kịch bản demo Đợt 2 28 bước (`presentations/lan-2/index.html`, 28 screenshots). `TRACKING.md` trống, `labs/` rỗng, lịch sử git chỉ ghi nhận 1 tài khoản commit. | **Cảnh báo nhân sự:** Quý vắng mặt trong kịch bản Đợt 2; cần chốt ngay khả năng đảm nhận Chương 2 + Test Cases hoặc kích hoạt phương án chia tải dự phòng. |

---

## 2. Definition of Done (DoD) Sản phẩm Cuối kỳ SE100 — 5 Cổng Nghiệm thu

Sản phẩm cuối kỳ chỉ được nghiệm thu **HOÀN THÀNH (DONE)** khi đạt đủ toàn bộ các điều kiện kiểm chứng dưới đây:

### Gate 1 — Sản phẩm Phần mềm & Nghiệp vụ (App Completeness)
- [ ] Đủ **6 phân hệ, 4 vai trò + Cổng công khai**, chạy thông suốt hai nhánh **Tại trung tâm (Onsite)** và **Trực tuyến (Online Meet/Zoom)**.
- [ ] Có API `POST /api/v1/auth/change-password` và giao diện đổi mật khẩu (cảnh báo nhắc đổi mật khẩu tạm khi `mustChangePassword = true`).
- [ ] Hoàn thiện đủ **6/6 loại `ApprovalType`**, bao gồm luồng trình & duyệt `LATE_LEAVE_MAKEUP_EXCEPTION` và `MAKEUP_EXPIRY_EXTENSION`.
- [ ] Có chức năng **In / Xuất PDF (Print View A4 sạch)** cho **Phiếu thu học phí điện tử** và **Hồ sơ tiến bộ âm nhạc theo khóa**.
- [ ] Xử lý đủ biên nghiệp vụ: tự động/lazy-expire `MakeupRight` quá hạn + tạo `ActionTask` nhắc trước hạn; `POSTPONE_AND_REPLACE` chuyển `MakeupBooking` → `CENTER_POSTPONED` và trả quyền bù về `PENDING_SLOT`; `allocatePendingFund` kiểm tra trùng lịch & giữ phần dư nếu còn; sinh mã `PT-/GD-` an toàn đồng thời; đọc tham số động từ `SystemParameter`; siết RBAC API (`GET /rooms`, `/enrollments`, `/students/:id`); có `PATCH /students/:id`, hủy lịch bù (`RELEASED`) và thêm phòng/thiết bị.
- [ ] Không còn lỗi UI/Console/HTTP 500 trên Desktop (`1440×900`) và Mobile (`390×844`).

### Gate 2 — Chất lượng Mã nguồn, Kiểm thử & CI/CD (Quality & Verification)
- [ ] Backend & Frontend đạt **0 lỗi TypeScript** (`tsc --noEmit`) và **build production thành công** (`npm run build`).
- [ ] Có **Unit Tests tự động (tối thiểu 24 test cases PASS)** cho 4 Domain Services lõi: `RoomCapacityService`, `EnrollmentBillingService`, `MusicProgressService`, `MakeupAssistantService`.
- [ ] **E2E Script (`scripts/check-full-product.mjs`) mở rộng PASS 100%**, phủ cả: RBAC học viên bị chặn `/rooms`, đổi mật khẩu, xin duyệt nghỉ muộn ngoại lệ, xin gia hạn quyền bù, hủy lịch bù `release-booking`, và kiểm thử đồng thời `Promise.all`.
- [ ] **GitHub Actions CI chạy xanh** (typecheck + unit test + Docker clean start + `check-starter.mjs` + `check-full-product.mjs` + production build).
- [ ] **Kiểm thử Thủ công (QA):** Tối thiểu **35 Test Cases** phủ 4 vai trò và 11 tình huống biên, **100% ca Critical/High PASS**, **0 lỗi Blocker/Critical** còn mở.

### Gate 3 — Triển khai, Dữ liệu & Tái lập (Deployment & Ops)
- [ ] Hợp nhất code hoàn chỉnh vào `develop` và `main`, gắn tag **`v1.0.0`**, mở quyền GitHub cho Giảng viên, không lộ secret.
- [ ] Kiểm thử cài đặt thành công từ bản clone sạch (`git clone` → `docker compose up --build -d --wait`) theo `README.md` (có biên bản xác nhận).
- [ ] Bản **Live** ổn định, `/api/v1/health` trả `200 OK`, dữ liệu giữ nguyên sau khởi động lại.
- [ ] Có **Biên bản Backup & Restore PostgreSQL** (`pg_dump` → `pg_restore` sang CSDL thử → đăng nhập & đối chiếu khớp số liệu).

### Gate 4 — Cuốn Báo cáo Cuối kỳ 5 Chương Chuẩn OOAD (Zero Drift với Code)
- [ ] Đủ **5 chương + Tài liệu tham khảo + Phụ lục ký hiệu UML + Hướng dẫn sử dụng theo 4 vai trò**.
- [ ] **100% trang khổ A4 dọc** (cả DOCX và PDF, kể cả trang sơ đồ), font Times New Roman 12pt, mục lục tự động, không vỡ bảng/tràn lề.
- [ ] Khớp **100%** với phiên bản `v1.0.0`:
  - **Chương 1:** Phạm vi 4 vai trò, Onsite + Online, 6 phân hệ, 12 tham số.
  - **Chương 2:** Use Case tổng quát, Ma trận RBAC 4 vai trò, Đặc tả 4–5 Use Case chính, Activity & Sequence Diagrams kèm thuyết minh.
  - **Chương 3:** 3.1 ERD & đặc tả đủ **27 bảng** khớp `schema.prisma`; 3.2 Screen Flow 4 vai trò + ảnh chụp UI thật (Desktop/Mobile); 3.3 Class Diagram (`Controller–Service–Entity`); 3.4 Kiến trúc 3 tầng.
  - **Chương 4:** 4.1 Công nghệ đúng thực tế (`React 18, TS, AntD 5, TanStack Query, NestJS 11, Prisma 6, PostgreSQL 16, Docker`); 4.2 Component Diagram; 4.3 Deployment Diagram; 4.4 Tổng hợp kết quả Kiểm thử; 4.5 Phân công thực tế 6 thành viên.
  - **Chương 5:** Kết quả đạt được, Link GitHub, Link bản Live, Link Video Demo, Thông tin liên hệ SV phụ trách, Ưu/Khuyết điểm, Hướng phát triển.

### Gate 5 — Video Demo Cuối kỳ & Sẵn sàng Vấn đáp (A4 — 50% + A1/A3)
- [ ] **Video Demo Cuối kỳ** (≥ 1080p, âm thanh rõ, quay trên bản `v1.0.0` đủ 4 vai trò + 6 phân hệ + 5 tình huống biên + in chứng từ + đổi mật khẩu), chế độ Public/Unlisted mở được bằng ẩn danh.
- [ ] **Ngân hàng Q&A Vấn đáp (≥ 20 câu)** + hoàn thành **1 buổi Mock Defense (vấn đáp thử)** toàn nhóm.
- [ ] Đã rà soát hoàn thành **6 bài Lab thực hành (A3 — 20%)** và **3 lần đóng góp ý kiến nhóm khác (5% QT)**.

---

## 3. Lịch Sprint Hoàn thành (28/11/2026 – 15/12/2026)

Nhịp kiểm tra tiến độ: **20:30 Thứ Tư (02/12, 09/12)** và **20:30 Chủ nhật (29/11, 06/12, 13/12)** — cập nhật bằng chứng vào [TRACKING.md](./TRACKING.md).

### Sprint 0 — Ổn định Git, Chốt Nhân sự & Khởi động Tài liệu (28/11 – 29/11)
| Thành viên | Đầu việc | Hạn 22:00 CN 29/11 |
| --- | --- | --- |
| **Hướng** | Commit phần sửa kỹ năng còn dở trên `feat/harmony-ux-v2`, đưa `develop` lên trạng thái đồng bộ, chốt tình trạng tham gia của **Quý** và cập nhật bảng theo dõi. | Repo đồng bộ; chốt phân công Chương 2. |
| **Khang & Huy** | Pull bản mới, chạy thử Docker local, nhận danh sách bug/gap P0-P1 để bắt đầu code sáng 30/11. | Xác nhận chạy local OK. |
| **Hoàng** | Đối chiếu 27 bảng trong `schema.prisma` với `DATABASE_ERD_SPECIFICATION.md` (21 bảng); lập danh sách bổ sung ERD & Class Diagram. | Danh mục diff 27 bảng + danh sách lớp. |
| **Quý** *(hoặc dự phòng)* | Xác nhận tiến độ Chương 2; chốt 4–5 Use Case cốt lõi & khung 35–40 Functional Test Cases. | Danh mục UC + template Test Cases. |
| **Đại** | Sửa lỗi tech stack trong `report_dot2_skeleton.md`, dựng khung Word Master 5 chương A4 dọc & danh mục màn hình cần chụp. | Word Master sẵn sàng ghép. |

> **Phương án dự phòng nếu Quý (24521489) không thể tiếp tục Chương 2 & Test Cases:**  
> Vì App đã đạt ~88%, **Khang** nhận Chương 2 phần Mở lớp – Ghi danh – Thu phí, **Huy** nhận Chương 2 phần Điểm danh – Tiến bộ – Học bù, và **Đại + Hoàng** chia đôi bộ 35–40 Functional Test Cases (mỗi người ~18 ca) sau mốc Feature Freeze 03/12.

### Sprint 1 — Hoàn thiện 100% App, Test Tự động & Bản thảo Tài liệu Lõi (30/11 – 04/12)
> **Cổng cứng:** **Feature Freeze lúc 22:00 Thứ Năm 03/12/2026.** Sau mốc này không thêm tính năng mới.

| Thành viên | Đầu việc | Hạn 22:00 T6 04/12 |
| --- | --- | --- |
| **Hướng** | API + UI Đổi mật khẩu (`mustChangePassword`), nhánh duyệt `LATE_LEAVE_MAKEUP_EXCEPTION`, siết RBAC API, đọc tham số động `SystemParameter`, nâng cấp CI GitHub Actions (`tsc` + unit test + full E2E). | CI xanh trên `develop`. |
| **Khang** | Fix `allocatePendingFund` (trùng lịch + số dư còn lại), sinh mã `PT-/GD-` an toàn đồng thời, fix `adjustSession` (`CENTER_POSTPONED` + check sức chứa phòng), `PATCH /students/:id`, thêm phòng/thiết bị, In/PDF Phiếu thu, Unit Tests `RoomCapacityService` & `EnrollmentBillingService`. | Luồng lớp/thu phí hoàn chỉnh; ≥ 10 unit tests PASS. |
| **Huy** | Gửi duyệt `LATE_LEAVE_MAKEUP_EXCEPTION` & `MAKEUP_EXPIRY_EXTENSION`, lazy-expire quyền bù + nhắc việc, hủy/đổi lịch bù (`RELEASED`), In/PDF Hồ sơ tiến bộ, Unit Tests `MusicProgressService` & `MakeupAssistantService`. | Luồng học/bù hoàn chỉnh; ≥ 10 unit tests PASS. |
| **Hoàng** | Hoàn thành **Mục 3.1** (ERD 27 bảng khớp `schema.prisma`) & **Mục 3.3** (Class Diagram + đặc tả); chuẩn bị bộ dữ liệu kiểm thử & kịch bản `pg_dump`/`pg_restore`. | Mục 3.1 & 3.3 bàn giao cho Đại. |
| **Quý** *(hoặc nhóm dự phòng)* | Hoàn thành **Chương 2** (Use Case tổng quát, Ma trận RBAC 4 vai trò, Đặc tả 4–5 UC, Activity & Sequence Diagrams + thuyết minh) và bộ **35–40 Test Cases**. | Trọn vẹn Chương 2 bàn giao cho Đại. |
| **Đại** | Viết **Chương 1**, **Mục 3.4**, **Chương 4 (4.1–4.3)**, cập nhật `SCREEN_FLOW_AND_INVENTORY.md` 4 vai trò, chụp bộ ảnh UI sau Feature Freeze cho **Mục 3.2**, viết bản nháp **Hướng dẫn sử dụng**. | Xong Chương 1, 3.2, 3.4, 4.1–4.3 & User Manual nháp. |

### Sprint 2 — Deploy Live, Kiểm thử Toàn diện, Bug-Fix & Ghép Báo cáo V1 (05/12 – 09/12)
- **T7 05/12 – CN 06/12 (Mốc 06/12):** Hướng deploy bản Feature Freeze lên Server Live; Quý (hoặc nhóm QA) chạy 35–40 Test Cases; Hoàng chạy kiểm thử toàn vẹn & Backup/Restore PostgreSQL (`pg_dump`/`pg_restore`); Đại kiểm thử clone sạch Docker + E2E 4 vai trò → Chốt **Bug Log vòng 1** lúc **22:00 CN 06/12**.
- **T2 07/12 – T3 08/12:** Hướng, Khang, Huy xử lý 100% lỗi Blocker/Critical/Major; Hoàng, Quý, Đại kiểm thử hồi quy và chốt bảng số liệu kiểm thử cho Mục 4.4.
- **T4 09/12:** Đại ghép hoàn chỉnh **Báo cáo Cuối kỳ V1 đủ 5 chương (DOCX + PDF)** lúc **22:00 T4 09/12**; Hướng kiểm tra chéo với code.

### Sprint 3 — Release `v1.0.0`, Video Demo, Nghiệm thu DoD & Tập Vấn đáp (10/12 – 15/12)
- **T5 10/12:** Code Freeze, merge `develop` → `main`, tag **`v1.0.0`**, kiểm tra CI xanh; cả nhóm quay **Video Demo Cuối kỳ** trên bản `v1.0.0`.
- **T6 11/12 (Mốc bàn giao nội bộ 22:00):** Xuất bản Video Demo (Public/Unlisted); Đại + Hoàng + Quý chốt Chương 5 (gắn link GitHub, Live, Video, liên hệ SV), rà 100% trang A4 dọc DOCX/PDF và xuất **Release Package v1.0.0**.
- **T7 12/12 (Mốc Sẵn sàng):** Họp nghiệm thu toàn nhóm theo **5 Cổng DoD**, kiểm tra đủ 6 Labs A3 và 3 lần góp ý 5% QT.
- **CN 13/12 – T3 15/12 (Chốt giữa tháng 12):** Hoàn thiện nốt chỉnh sửa nhỏ (nếu có), lập **Ngân hàng ≥ 20 câu hỏi vấn đáp OOAD & Kỹ thuật** và tổ chức **1 buổi Mock Defense (20:00 T3 15/12)**, dư 11 ngày đệm tới hạn tạm tính 26/12.
