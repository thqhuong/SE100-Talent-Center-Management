# SƠ ĐỒ LIÊN KẾT MÀN HÌNH (`SC-03`) & ĐẶC TẢ BỐ CỤC ĐÔI DESKTOP – MOBILE CHO 28 MÀN HÌNH

> Phân công và lịch hiện hành của toàn đồ án nằm trong [sáu phiếu Word ngày 04/11](../planning/2026-11-04/README.md). Các tên và mốc trong bản này thuộc kế hoạch trước.

> **Mục đích:** Chuẩn hóa **Sơ đồ liên kết màn hình (Screen Flow)** và **Bố cục riêng biệt cho cả Desktop (`1440x900`) lẫn Mobile (`390x844`)** trên toàn bộ 28 màn hình (`SC-01` $\rightarrow$ `SC-28`), phục vụ trực tiếp cho buổi trình chiếu Figma ngày **24/11/2026** và **Mục 3.2 Báo cáo Đợt 2**.

---

## 1. Sơ đồ Liên kết Màn hình Tổng thể (`SC-03` — Áp dụng cho cả Desktop & Mobile)

*(Nguồn sơ đồ: [`docs/diagrams/screen_flow.mmd`](./screen_flow.mmd))*

```mermaid
flowchart TD
    %% Core Entry & App Shell
    SC01["SC-01 (D/M): Đăng nhập & Chọn Vai trò Demo"] --> SC02["SC-02 (D/M): Khung Điều hướng Đa Thiết bị<br/>• Desktop (1440x900): Left Sidebar + Top Header<br/>• Mobile (390x844): Top App Bar + Bottom Navigation Bar 3 vai trò"]

    %% Cluster 1: Danh mục, Phòng đàn & Mở lớp, Xếp lịch (Nguyễn Tuấn Khang)
    subgraph C1["CỤM 1: DANH MỤC, PHÒNG ĐÀN & MỞ LỚP, XẾP LỊCH (Khang)"]
        SC04["SC-04 (D/M): Chương trình đào tạo, Cấp độ & 24 Chủ đề"]
        SC05["SC-05 (D/M): Kỹ năng & Bài luyện tham chiếu"]
        SC06["SC-06 (D/M): Phòng đàn, Sức chứa & Thiết bị / Bảo trì"]
        SC07["SC-07 (D/M): Tạo Lớp mới (Nhóm 2-5 / Kèm 1:1) & Sinh 24 buổi"]
        SC08["SC-08 (D/M): Lịch tuần Trung tâm & Cảnh báo xung đột"]
        SC09["SC-09 (D/M): Điều chỉnh buổi học (Đổi phòng/Dạy thay/Hoãn)"]

        SC04 --> SC05
        SC04 --> SC07
        SC06 --> SC07
        SC07 -->|"Bấm Sinh lịch 24 buổi"| SC08
        SC08 -->|"Xử lý báo bận / bảo trì"| SC09
    end

    %% Cluster 2: Quầy Tiếp nhận, Ghi danh - Thu phí & Tiền chờ (Nguyễn Lê Đức Huy)
    subgraph C2["CỤM 2: QUẦY TIẾP NHẬN, GHI DANH - THU PHÍ & TIỀN CHỜ (Huy)"]
        SC10["SC-10 (D/M): Tra cứu & Hồ sơ Học viên + Người liên hệ"]
        SC11["SC-11 (D/M): Nhu cầu Tư vấn & Danh sách chờ (Waitlist)"]
        SC12["SC-12 (D/M): Biểu mẫu Ghi danh & Thu học phí một chạm"]
        SC13["SC-13 (D/M): Phiếu thu học phí & Lịch cam kết giao HV"]
        SC14["SC-14 (D/M): Quản lý Tiền chờ xử lý, Phân bổ & Hoàn trả"]

        SC10 -->|"Chưa chốt / Lớp đầy"| SC11
        SC10 -->|"Chọn lớp còn chỗ"| SC12
        SC11 -->|"Khi lớp có chỗ trống"| SC12
        SC12 -->|"Hợp lệ & Đủ chỗ"| SC13
        SC12 -->|"Lớp hết chỗ / Lệch tiền"| SC14
    end

    %% Cluster 3: Điểm danh, Hồ sơ tiến bộ âm nhạc & Trợ lý học bù (Dương Nguyễn Phú Quý)
    subgraph C3["CỤM 3: ĐIỂM DANH, HỒ SƠ TIẾN BỘ & TRỢ LÝ HỌC BÙ (Quý)"]
        SC15["SC-15 (D/M): Lịch dạy Giảng viên & Danh sách buổi học"]
        SC16["SC-16 (D/M): Điểm danh & Đánh giá Tiến bộ trong buổi"]
        SC17["SC-17 (D/M): Tổng hợp Hồ sơ tiến bộ âm nhạc theo khóa"]
        SC18["SC-18 (D/M): Tiếp nhận Báo nghỉ & Xét cấp Quyền học bù"]
        SC19["SC-19 (D/M): Trợ lý học bù — Lọc 6 tiêu chí có giải thích"]
        SC20["SC-20 (D/M): Modal / Bottom Sheet Xếp buổi bù riêng 1:1"]

        SC15 -->|"Mở buổi được giao"| SC16
        SC16 -->|"Xem lịch sử / Sau chốt"| SC17
        SC18 -->|"Chốt Vắng + Đủ ĐK >= 24h"| SC19
        SC16 -->|"Đối chiếu báo nghỉ khi chốt Vắng"| SC18
        SC19 -->|"Lớp 1:1 / Không có lớp ghép"| SC20
        SC19 -->|"Xác nhận lịch bù"| SC15
    end

    %% Cluster 4: Quản trị 12 Tham số, Bảng việc & Báo cáo (Nguyễn Văn Hoàng)
    subgraph C4["CỤM 4: QUẢN TRỊ 12 THAM SỐ, BẢNG VIỆC & BÁO CÁO (Hoàng)"]
        SC21["SC-21 (D/M): Cấu hình 12 Tham số & 3 Cơ chế hiệu lực"]
        SC22["SC-22 (D/M): Bảng việc cần xử lý & Lịch sử liên hệ"]
        SC23["SC-23 (D/M): Báo cáo & Đối soát theo phân quyền"]
        SC24["SC-24 (D/M): Quản lý Tài khoản & Phân quyền RBAC"]
    end

    %% Cluster 5: Giao diện Ngoại lệ & Phê duyệt Quản lý (Đào Phúc Đại)
    subgraph C5["CỤM 5: GIAO DIỆN NGOẠI LỆ & PHÊ DUYỆT QUẢN LÝ (Đại)"]
        SC25["SC-25 (D/M): Cảnh báo Tranh chấp chỗ đàn cuối giữa 2 quầy"]
        SC26["SC-26 (D/M): Tra cứu Mã chuyển khoản sau mất mạng"]
        SC27["SC-27 (D/M): Đề nghị & Quản lý Duyệt sửa sau chốt"]
        SC28["SC-28 (D/M): Trung tâm Duyệt Ngoại lệ của Quản lý"]
    end

    %% Navigation from App Shell
    SC02 --> SC04
    SC02 --> SC10
    SC02 --> SC15
    SC02 --> SC21
    SC02 --> SC22
    SC02 --> SC23
    SC02 --> SC24

    %% Cross-Cluster Exception & Approval Links
    SC07 -.->|"Chưa đủ sĩ số tối thiểu (1 < 2)"| SC28
    SC12 -.->|"Quầy khác vừa nhận chỗ cuối"| SC25
    SC25 -.->|"Chuyển lưu khoản tiền đã nhận"| SC14
    SC12 -.->|"Mất phản hồi / Trùng mã NH"| SC26
    SC26 -.->|"Mở lại phiếu gốc đã lưu"| SC13
    SC16 -.->|"Giảng viên đề nghị sửa sau chốt"| SC27
    SC17 -.->|"Quản lý duyệt sửa sau chốt"| SC27
    SC19 -.->|"Xin gia hạn > 30 ngày / Ngoại lệ"| SC28
    SC14 -.->|"Trình duyệt hoàn trả tiền chờ"| SC28
    SC09 -.->|"Sinh việc thông báo đổi lịch"| SC22
    SC19 -.->|"Nhắc quyền bù <= 7 ngày"| SC22
```

---

## 2. Bảng Đặc tả Chi tiết Bố cục Desktop (`1440x900`) & Bố cục Mobile (`390x844`) cho 28 Màn hình

Mỗi màn hình `SC-xx` trên Figma bắt buộc có **2 Frame đặt cạnh nhau**: `SC-xx-D` (Desktop) và `SC-xx-M` (Mobile Layout riêng):

| Mã MH | Tên màn hình | Phụ trách | Bố cục Desktop (`SC-xx-D` — `1440x900`) | Bố cục Mobile riêng (`SC-xx-M` — `390x844`) | Màn hình đích |
| :---: | :--- | :---: | :--- | :--- | :---: |
| `SC-01` | Đăng nhập & Chọn Vai trò | Hướng | Split-screen 2 cột: Trái là Banner thương hiệu âm nhạc Harmony, Phải là Form đăng nhập + 3 nút chọn nhanh Vai trò Demo. | 1 cột dọc gọn gàng: Logo ở đỉnh, Form đăng nhập ở giữa, 3 thẻ chọn nhanh Vai trò Demo xếp dọc ở đáy màn hình. | `SC-02` |
| `SC-02` | Khung điều hướng App Shell | Hướng | Sidebar trái cố định (`256px`) + Header trên (`64px`) + Vùng làm việc 12 cột (`1184px`). | Top App Bar (`56px`, nút `☰` Drawer + Tiêu đề) + Vùng cuộn 4 cột (`358px`) + **Bottom Navigation Bar (`64px`)** 4–5 tab theo từng vai trò. | `SC-04`..`SC-28` |
| `SC-03` | Sơ đồ Screen Flow tổng thể | Hướng | Bản đồ luồng liên kết toàn bộ 28 màn hình trình bày trên Canvas lớn để mở đầu buổi báo cáo. | Danh mục điều hướng nhanh (Interactive Index) cho phép nhảy tới bất kỳ màn hình Mobile nào khi demo. | Tất cả |
| `SC-04` | Chương trình & 24 Chủ đề | Khang | Master-Detail 2 cột: Cột trái danh sách Chương trình/Cấp độ; Cột phải bảng 24 buổi chủ đề & thông số học phí/thời lượng. | Danh sách Thẻ Chương trình; bấm vào mở Accordion / Màn hình con hiển thị 24 chủ đề dạng danh sách dọc rút gọn. | `SC-05`, `SC-07` |
| `SC-05` | Kỹ năng & Bài luyện tham chiếu | Khang | Bảng quản lý danh mục kỹ năng (`Đọc nốt`, `Giữ nhịp`, `Phối hợp hai tay`) kèm bài luyện tham chiếu trên cùng 1 trang. | Danh sách Thẻ Kỹ năng dọc + Nút nổi (`+ Thêm kỹ năng`) mở Bottom Sheet nhập liệu. | `SC-04` |
| `SC-06` | Phòng đàn, Sức chứa & Thiết bị | Khang | Lưới Card phòng đàn 3 cột + Bảng thiết bị chi tiết & Lịch bảo trì bên dưới. | Danh sách Thẻ Phòng đàn 1 cột (hiển thị rõ Badge `5/5 đàn Piano tốt`), nút bấm nhanh "Báo hỏng / Bảo trì" mở Bottom Sheet. | `SC-08`, `SC-09` |
| `SC-07` | Tạo Lớp mới & Sinh 24 buổi | Khang | Form 2 cột (Thông tin lớp + Cấu hình ca/phòng/giảng viên) + Bảng xem trước 24 buổi ngay bên dưới. | Biểu mẫu chia theo bước dọc (Stepper 1 cột: Chọn chương trình $\rightarrow$ Chọn lịch/phòng) + Nút ghim đáy `Sinh lịch 24 buổi`. | `SC-08`, `SC-28` |
| `SC-08` | Lịch tuần & Cảnh báo xung đột | Khang | Lưới lịch 7 ngày $\times$ khung giờ (`Week Calendar Grid`) hiển thị nhiều phòng đàn; đánh dấu đỏ buổi vi phạm đệm 10p/thiếu đàn. | Thanh chọn Thứ/Ngày ngang (`Day Strip`: T2..CN) + Danh sách ca học theo trục thời gian dọc (`Agenda View`) + Banner cảnh báo buổi xung đột ở đầu trang. | `SC-09`, `SC-12` |
| `SC-09` | Điều chỉnh buổi học trong khóa | Khang | Drawer rộng bên phải (`760px`) cho phép chọn Đổi phòng / Đổi giờ / Dạy thay / Hoãn & Xếp buổi thay thế kèm kiểm tra sức chứa. | Màn hình di động toàn trang (Full-screen Sub-view) với 4 nút Tab chuyển đổi phương án xử lý và nút xác nhận ghim đáy. | `SC-08`, `SC-22` |
| `SC-10` | Hồ sơ Học viên & Người liên hệ | Huy | Thanh tìm kiếm lớn + Bảng kết quả bên trái + Panel chi tiết Học viên (`HV-2026-0012`) & Phụ huynh đại diện bên phải. | Ô tìm kiếm SĐT/Mã HV ở đỉnh + Thẻ tóm tắt Học viên & Phụ huynh (có nút gọi điện nhanh `📞 0909.123.456`) + Các tab vuốt ngang (Ghi danh, Đóng phí, Học bù). | `SC-11`, `SC-12` |
| `SC-11` | Nhu cầu Tư vấn & Danh sách chờ | Huy | Bảng Danh sách chờ theo thứ tự thời gian kèm cột trạng thái liên hệ và nút tiếp nhận/bỏ qua. | Danh sách Thẻ Chờ lớp đánh số thứ tự `#1, #2, #3` rõ ràng; thao tác vuốt hoặc bấm mở Bottom Sheet ghi kết quả gọi điện. | `SC-12`, `SC-28` |
| `SC-12` | Ghi danh & Thu phí một chạm | Huy | Bố cục 2 cột tại quầy: Trái chọn Học viên & Lớp (hiển thị chỗ trống 24 buổi); Phải là Box Thu học phí trọn khóa (`2.400.000đ`), nhập mã NH & xác nhận nguyên tử. | Bố cục 1 cột dọc có **Thanh tổng tiền & nút `Xác nhận Ghi danh & Thu phí` ghim cố định ở đáy màn hình (`Sticky Footer`)**. | `SC-13`, `SC-25`, `SC-26`, `SC-14` |
| `SC-13` | Phiếu thu học phí & Lịch cam kết | Huy | Khung xem trước bản in A4/A5 chứa Phiếu thu `PT-202611-0089` và bảng lịch 24 buổi. | Thẻ Biên nhận Điện tử (Digital Receipt Card) tối ưu cho màn hình dọc điện thoại, có nút "Chia sẻ / Xuất PDF phiếu thu". | `SC-15` |
| `SC-14` | Quản lý Tiền chờ xử lý & Hoàn trả | Huy | Bảng theo dõi các khoản tiền chờ, số dư còn lại và nút Phân bổ đổi lớp / Trình duyệt hoàn trả. | Danh sách Thẻ Tiền chờ xử lý hiển thị nổi bật số tiền `2.400.000 VND`, lý do chờ và 2 nút hành động rõ ràng ở đáy thẻ. | `SC-13`, `SC-28` |
| `SC-15` | Lịch dạy Giảng viên & Buổi học | Quý | Lịch tuần giảng dạy trên máy tính + Danh sách học viên chính thức & học bù của ca đang chọn. | **Màn hình Mobile chủ lực của Giảng viên tại phòng đàn:** Hiển thị thẻ "Ca dạy hiện tại / Sắp tới" ngay đầu màn hình + Danh sách học viên để bấm vào điểm danh ngay. | `SC-16`, `SC-17` |
| `SC-16` | Điểm danh & Đánh giá Tiến bộ buổi học | Quý | Bảng rộng: Cột điểm danh (`Có mặt`/`Vắng`) + Cột chọn kỹ năng, nhập bài luyện, chọn mức (`Chưa đánh giá` – `Đang luyện` – `Đạt`) và nhận xét. | **Thẻ Học viên Mở rộng Cảm ứng (`Expandable Touch Cards`)**: Nút gạt lớn `[Có mặt] / [Vắng]`. Học viên `Có mặt` xổ xuống 3 nút chọn mức to rõ bằng ngón cái cho từng kỹ năng + Nút `Chốt buổi học` ghim đáy. | `SC-17`, `SC-18`, `SC-27` |
| `SC-17` | Hồ sơ tiến bộ âm nhạc theo khóa | Quý | Bố cục tổng hợp các kỹ năng bên trên + Bảng lịch sử đánh giá chi tiết qua các buổi học bên dưới. | Thẻ Tổng hợp Tiến bộ từng Kỹ năng (Badge màu nổi bật) + Trục thời gian dọc (`Vertical Timeline`) hiển thị lịch sử nhận xét của giảng viên qua từng buổi. | `SC-27` |
| `SC-18` | Tiếp nhận Báo nghỉ & Xét quyền bù | Quý | Form nhập báo nghỉ bên trái (tách `Thời điểm thực báo` và `Thời điểm nhập`) + Bảng danh sách Quyền học bù bên phải. | Form nhập nhanh báo nghỉ 1 cột + Thẻ trạng thái Quyền học bù (`Chờ bố trí`, hạn `05/12/2026`) có nút lớn `Mở Trợ lý học bù`. | `SC-19` |
| `SC-19` | **Trợ lý học bù (6 tiêu chí)** | Quý | Bảng đối chiếu lớn hiển thị 6 cột tiêu chí + cột Giải thích lý do Đề xuất (`Piano C`) hoặc Loại (`Piano A`, `Piano B`). | **Danh sách Thẻ Phương án Học bù (`Candidate Cards`)**: Mỗi lớp là 1 Card hiển thị **6 Chip tiêu chí (`✓`/`✗`)**, hộp giải thích lý do rõ ràng và nút `Xác nhận chọn ca bù này`. | `SC-15`, `SC-20`, `SC-28` |
| `SC-20` | Xếp buổi bù riêng 1:1 | Quý | Centered Modal (`640px`) chọn phòng trống, giảng viên và khung giờ 60 phút (học phí `0đ`). | **Bottom Sheet trượt từ đáy lên** (`390px` rộng) cho phép chọn ngày, giờ, phòng trống P-102 và bấm xác nhận. | `SC-19` |
| `SC-21` | Cấu hình 12 Tham số nghiệp vụ | Hoàng | Bảng 12 tham số chia theo 3 nhóm cơ chế hiệu lực kèm cột sửa giá trị và ngày hiệu lực. | 3 Tab lọc theo Cơ chế hiệu lực (`Cam kết hồ sơ` | `Vận hành` | `Nhắc việc`) + Danh sách Thẻ Tham số dọc dễ đọc trên điện thoại. | `SC-08` |
| `SC-22` | Bảng việc cần xử lý & Liên hệ | Hoàng | Bố cục 4 cột Kanban / Bảng lọc theo 4 loại việc tồn + Panel ghi nhận lịch sử gọi điện bên phải. | Thanh Chip lọc ngang (`Tất cả (4)`, `Vắng 3 buổi`, `Hạn bù <=7 ngày`, `Đổi lịch`, `Tiền chờ`) + Thẻ Việc cần làm có nút gọi điện và mở Bottom Sheet lưu kết quả liên hệ. | `SC-17`, `SC-19` |
| `SC-23` | Báo cáo & Đối soát theo quyền | Hoàng | 4 Thẻ KPI lớn ở trên + Biểu đồ & Bảng đối soát chi tiết nhiều cột ở dưới. | Lưới 2x2 Thẻ KPI thu gọn ở đầu trang + Danh sách Thẻ Tổng hợp theo lớp/khoản thu (ẩn doanh thu toàn chi nhánh nếu là Giáo vụ). | `SC-23` |
| `SC-24` | Quản lý Tài khoản & Phân quyền | Hoàng | Bảng danh sách nhân sự nội bộ + Ma trận phân quyền RBAC trực quan. | Danh sách Thẻ Nhân sự (Mã, Tên, Badge Vai trò, Chuyên môn dạy) + Bottom Sheet chỉnh sửa quyền/trạng thái. | `SC-24` |
| `SC-25` | Cảnh báo Tranh chấp chỗ đàn cuối | Đại | Centered Alert Modal (`560px`) nổi trên màn hình `SC-12-D` khi Quầy 1 vừa lấy chỗ thứ 5/5. | **Bottom Sheet Cảnh báo Đỏ (`390px`)** trượt lên trên `SC-12-M` với 2 nút hành động lớn: `Chuyển vào Tiền chờ xử lý` và `Đưa vào Danh sách chờ`. | `SC-14`, `SC-11` |
| `SC-26` | Tra cứu sau mất mạng / Chống thu trùng | Đại | Centered Modal (`560px`) báo trùng mã giao dịch `VCB-20261102-998877` và dẫn tới phiếu gốc. | **Bottom Sheet Cảnh báo Chống Thu Trùng** hiển thị tóm tắt Phiếu thu gốc `PT-202611-0089` và nút `Mở lại Phiếu thu gốc`. | `SC-13` |
| `SC-27` | Đề nghị & Duyệt sửa sau chốt | Đại | Giao diện so sánh 2 cột song song (`Trước khi sửa` vs `Đề nghị sửa`) + Hộp cảnh báo hệ quả thu hồi quyền bù. | Giao diện 2 Thẻ xếp chồng (`Thẻ gốc` ở trên $\rightarrow$ mũi tên $\rightarrow$ `Thẻ đề nghị sửa` ở dưới) + Hộp cảnh báo hệ quả + 2 nút ghim đáy `[Từ chối]` / `[Phê duyệt]` cho Quản lý duyệt ngay trên điện thoại. | `SC-16`, `SC-17` |
| `SC-28` | Trung tâm Duyệt Ngoại lệ Quản lý | Đại | Bảng danh sách yêu cầu duyệt ngoại lệ bên trái + Chi tiết căn cứ phê duyệt bên phải. | **Màn hình Phê duyệt Nhanh trên Mobile cho Quản lý:** Danh sách Thẻ Yêu cầu chờ duyệt (Mở lớp < 2 HV, Gia hạn bù, Hoàn trả tiền chờ) với thao tác duyệt nhanh 1 chạm kèm ghi chú. | `SC-07`, `SC-14`, `SC-19` |
