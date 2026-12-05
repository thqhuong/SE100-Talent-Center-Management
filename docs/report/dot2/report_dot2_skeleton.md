# KHUNG BÁO CÁO CUỐI KỲ — CHUẨN 5 CHƯƠNG OOAD

> **Tài liệu khung tích hợp (Master Report Skeleton)**  
> **Quy định trình bày:** Khổ giấy A4 dọc toàn bộ (kể cả trang sơ đồ), Font Times New Roman 12pt (bảng 11pt), tuân thủ khung 5 chương chuẩn OOAD.  
> **Phân công thực hiện:** Nhóm **Hướng, Huy, Khang** phụ trách toàn bộ sản phẩm **UI (Figma & Frontend React)** và **Backend (NestJS & PostgreSQL)** để cung cấp màn hình, kiến trúc và bằng chứng thực nghiệm. Nhóm **Hoàng, Quý, Đại** phụ trách biên soạn toàn bộ nội dung **Báo cáo cuối kỳ 5 chương**, vẽ các sơ đồ UML/ERD và thực hiện **Kiểm thử phần mềm**.

---

# CHƯƠNG 1: TỔNG QUAN ĐỀ TÀI
*(Biên tập chính: **Đào Phúc Đại - 24520244** | Tham vấn nội dung & nghiệm thu: **Trần Hữu Quốc Hướng - 24520644**)*

## 1.1 Hiện trạng và khó khăn thực tế
- Mô hình hoạt động của trung tâm đào tạo âm nhạc (dạy nhạc cụ cá nhân Piano, Trống, Guitar, Violin và Thanh nhạc; hình thức lớp nhóm 2–5 học viên và kèm 1:1, trực tiếp tại trung tâm và trực tuyến qua Meet/Zoom).
- Bất cập của quản lý rời rạc trên sổ/bảng tính: xung đột lịch phòng đàn/thiết bị, khó đối soát học phí – tiền chờ xử lý, thất thoát thông tin tiến bộ kỹ năng âm nhạc giữa các giảng viên và tốn công dò tìm ca học bù phù hợp.

## 1.2 Giới thiệu đề tài, phạm vi và quy định nghiệp vụ
- **Quy mô lựa chọn:** Trung tâm đào tạo âm nhạc 01 chi nhánh, vận hành qua ứng dụng Web cho 4 vai trò: *Quản lý*, *Giáo vụ*, *Giảng viên* và *Học viên* (cùng cổng thông tin chương trình công khai cho *Khách*).
- **6 Phân hệ chức năng:** (1) Danh mục & tài nguyên; (2) Mở lớp & xếp lịch; (3) Tiếp nhận, ghi danh & học phí; (4) Giáo trình, buổi học & Hồ sơ tiến bộ âm nhạc; (5) Báo nghỉ & Trợ lý học bù; (6) Quản trị, phân quyền & theo dõi.
- **Biểu mẫu chứng từ & 12 Tham số nghiệp vụ chuẩn:** Phiếu thu học phí, Lịch cam kết khóa học, Hồ sơ tiến bộ âm nhạc, Phiếu xác nhận lịch học bù; Bảng 12 tham số và cơ chế áp dụng hiệu lực.

---

# CHƯƠNG 2: PHÂN TÍCH HỆ THỐNG (ANALYSIS)
*(Phụ trách trọn gói: **Dương Nguyễn Phú Quý - 24521489**)*

## 2.1 Sơ đồ Use Case tổng quát và Phân quyền tác nhân
- Sơ đồ Use Case tổng quát và Ma trận phân quyền RBAC theo 4 vai trò (*Quản lý, Giáo vụ, Giảng viên, Học viên*).

## 2.2 Đặc tả nghiệp vụ 1: Mở lớp, Xếp lịch và Điều phối sức chứa phòng đàn
- **2.2.1 Đặc tả chi tiết Use Case `UC-02: Mở lớp và Xếp lịch`** (Tác nhân, Điều kiện trước, Luồng sự kiện chính, Luồng rẽ nhánh khi thiếu nhạc cụ tốt / trùng lịch giảng viên giữa lớp online và tại trung tâm).
- **2.2.2 Sơ đồ Hoạt động (Activity Diagram) & Thuyết minh.**
- **2.2.3 Sơ đồ Trình tự (Sequence Diagram) & Thuyết minh.**

## 2.3 Đặc tả nghiệp vụ 2: Tiếp nhận Ghi danh, Thu học phí trọn khóa và Cấp tài khoản
- **2.3.1 Đặc tả chi tiết Use Case `UC-03: Ghi danh và Lập phiếu thu học phí`** (Giao dịch nguyên tử, kiểm tra chỗ trống, chống tạo trùng phiếu thu, ghi nhận `Tiền chờ xử lý` khi lớp vừa hết chỗ và kích hoạt cấp tài khoản học viên).
- **2.3.2 Sơ đồ Hoạt động (Activity Diagram) & Thuyết minh.**
- **2.3.3 Sơ đồ Trình tự (Sequence Diagram) & Thuyết minh.**

## 2.4 Đặc tả nghiệp vụ 3: Xem giáo trình, Điểm danh và Cập nhật Hồ sơ tiến bộ âm nhạc
- **2.4.1 Đặc tả chi tiết Use Case `UC-04: Điểm danh buổi học và Đánh giá tiến bộ kỹ năng`** (Học viên xem giáo trình/mở link lớp online theo quyền; Giảng viên điểm danh, khóa đánh giá khi Vắng, đánh giá 3 mức *Chưa đánh giá – Đang luyện – Đạt*, quy trình duyệt sửa sau chốt).
- **2.4.2 Sơ đồ Hoạt động (Activity Diagram) & Thuyết minh.**
- **2.4.3 Sơ đồ Trình tự (Sequence Diagram) & Thuyết minh.**

## 2.5 Đặc tả nghiệp vụ 4: Xét quyền học bù và Sử dụng Trợ lý học bù (6 tiêu chí)
- **2.5.1 Đặc tả chi tiết Use Case `UC-05: Tìm kiếm và Xác nhận lịch bù qua Trợ lý học bù`** (Đối chiếu giờ thực báo nghỉ với ngưỡng 24h, hạn bù 30 ngày, bộ lọc 6 tiêu chí có giải thích lý do Đề xuất/Loại, xếp bù ghép nhóm hoặc tạo buổi bù riêng 1:1).
- **2.5.2 Sơ đồ Hoạt động (Activity Diagram) & Thuyết minh.**
- **2.5.3 Sơ đồ Trình tự (Sequence Diagram) & Thuyết minh.**

---

# CHƯƠNG 3: THIẾT KẾ HỆ THỐNG (DESIGN)

## 3.1 Thiết kế Cơ sở dữ liệu (Database Design)
*(Phụ trách trọn gói: **Nguyễn Văn Hoàng - 23520355** | Nguồn chuẩn: [`docs/diagrams/DATABASE_ERD_SPECIFICATION.md`](../../diagrams/DATABASE_ERD_SPECIFICATION.md))*
- **3.1.1 Sơ đồ Thực thể – Liên kết (ERD) và Lược đồ Quan hệ.**
- **3.1.2 Đặc tả chi tiết các bảng dữ liệu chính** (Cấu trúc cột, kiểu dữ liệu, khóa chính/ngoại, ràng buộc toàn vẹn và cơ chế lưu Snapshot cam kết).

## 3.2 Thiết kế Giao diện Người dùng (UI Design & Screen Flow)
*(Thiết kế Figma & lập trình UI: **Trần Hữu Quốc Hướng, Nguyễn Tuấn Khang, Nguyễn Lê Đức Huy** | Chụp ảnh, tổng hợp & viết thuyết minh báo cáo: **Đào Phúc Đại - 24520244**)*
- **3.2.1 Sơ đồ liên kết màn hình tổng thể (Screen Flow / Navigation Map `SC-03`) & Khung điều hướng 4 vai trò (`SC-01`, `SC-02`)** — *(UI: **Trần Hữu Quốc Hướng**)*.
- **3.2.2 Giao diện Cụm 1: Chương trình công khai, Phòng đàn, Mở lớp, Xếp lịch, Ghi danh – Thu phí & Tiền chờ (`P-01`, `P-02`, `SC-06` $\rightarrow$ `SC-14`, `SC-25`, `SC-26`)** — *(UI: **Nguyễn Tuấn Khang**)*.
- **3.2.3 Giao diện Cụm 2: Giáo trình, Cổng Học viên, Điểm danh, Hồ sơ tiến bộ âm nhạc & Trợ lý học bù (`SC-04`, `SC-05`, `L-01` $\rightarrow$ `L-03`, `SC-15` $\rightarrow$ `SC-20`)** — *(UI: **Nguyễn Lê Đức Huy**)*.
- **3.2.4 Giao diện Cụm 3: Quản lý Tài khoản, Cấu hình 12 Tham số, Bảng việc cần xử lý, Báo cáo đối soát & Phê duyệt ngoại lệ (`SC-21` $\rightarrow$ `SC-24`, `SC-27`, `SC-28`)** — *(UI: **Trần Hữu Quốc Hướng**)*.

## 3.3 Thiết kế Lớp (Class Diagram)
*(Phụ trách trọn gói: **Nguyễn Văn Hoàng - 23520355**)*
- **3.3.1 Sơ đồ Lớp tổng thể (Class Diagram)** theo kiến trúc Controller – Service – Domain/Entity của Backend.
- **3.3.2 Đặc tả thuộc tính và phương thức từng lớp cốt lõi.**

## 3.4 Thiết kế Kiến trúc (Architecture Design)
*(Biên soạn & vẽ sơ đồ: **Đào Phúc Đại - 24520244** | Tham vấn kiến trúc: **Trần Hữu Quốc Hướng - 24520644**)*
- Sơ đồ kiến trúc phân tầng ba lớp (React TypeScript SPA $\leftrightarrow$ NestJS Modular Monolith API $\leftrightarrow$ PostgreSQL ACID Database), cơ chế bảo vệ link lớp online và kiểm soát giao dịch đồng thời.

---

# CHƯƠNG 4: XÂY DỰNG, KIỂM THỬ VÀ TRIỂN KHAI ỨNG DỤNG (IMPLEMENTATION & TESTING)
*(Phụ trách chính: **Đào Phúc Đại - 24520244** | Bổ sung bảng kết quả kiểm thử: **Dương Nguyễn Phú Quý & Nguyễn Văn Hoàng**)*

## 4.1 Tổng quan công nghệ sử dụng
- Frontend: React 18, TypeScript, Vite, Ant Design v5, CSS Design Tokens, TanStack Query.
- Backend: NestJS 11, TypeScript, Prisma 6 ORM, HTTP-only Session Cookie (`scrypt`) & RBAC Guards.
- Cơ sở dữ liệu & Hạ tầng: PostgreSQL 16, Docker Compose (dev/production + Caddy) và Vercel Services + Neon Postgres.

## 4.2 Sơ đồ Thành phần (Component Diagram)
- Sơ đồ kết nối giữa các Module nghiệp vụ của NestJS và các thành phần giao diện.

## 4.3 Sơ đồ Triển khai (Deployment Diagram)
- Mô hình triển khai máy trạm Quầy Giáo vụ, Thiết bị của Giảng viên/Học viên, Máy chủ Ứng dụng (NestJS) và Máy chủ CSDL (PostgreSQL).

## 4.4 Kịch bản và Kết quả Kiểm thử phần mềm
- Bảng tổng hợp các ca kiểm thử chức năng (Quý), kiểm thử dữ liệu & phục hồi CSDL (Hoàng) và kiểm thử độc lập toàn luồng (Đại).

## 4.5 Bảng phân công công việc nhóm
- Ma trận phân công nhiệm vụ và sản phẩm bàn giao của 6 thành viên.

---

# CHƯƠNG 5: TỔNG KẾT
*(Biên soạn: **Đào Phúc Đại - 24520244** | Duyệt cuối: **Trần Hữu Quốc Hướng - 24520644**)*

## 5.1 Kết quả đạt được
- Hoàn thiện hệ thống Figma Interactive Prototype và ứng dụng Web hoàn chỉnh (UI + Backend) trên máy chủ nhóm.
- Hoàn thiện cuốn Báo cáo cuối kỳ 5 chương, Hướng dẫn sử dụng và bộ bằng chứng kiểm thử.
- Liên kết Figma Prototype, kho mã nguồn GitHub và Video Demo.

## 5.2 Ưu điểm và hạn chế hiện tại
- Ưu điểm về tính chặt chẽ nghiệp vụ âm nhạc (sức chứa nhạc cụ, Hồ sơ tiến bộ âm nhạc, Trợ lý học bù 6 tiêu chí, bảo vệ link lớp online).
- Hạn chế trong phạm vi học kỳ.

## 5.3 Hướng phát triển trong tương lai
- Mở rộng mô hình chuỗi nhiều chi nhánh, tích hợp cổng thanh toán tự động và lưu trữ âm thanh/video bài tập.
