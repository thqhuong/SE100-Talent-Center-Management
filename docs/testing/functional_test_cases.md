# Bộ ca kiểm thử chức năng — Harmony (đợt 2)

> **Người phụ trách:** Dương Nguyễn Phú Quý (24521489) · Issue #9 (mẫu và bộ ca), #12 (thực thi)
> Bộ 48 ca phiên bản 1.1 ngày 05/12/2026. [Kết quả kiểm tra ngày 27/12/2026](#5-nhật-ký-thực-thi-issue-12) trên Docker local ghi nhận 45 ca đạt và 3 ca còn lỗi.
> Bộ ca ban đầu dựa trên `develop@1fbf7cf`. Mục 5 ghi kết quả trên `develop@4ea5906` bằng Docker local. [Bản Live](https://harmony-music-center.vercel.app) cần được kiểm tra riêng.
> **Đặc tả liên quan:** [Chương 2](../report/dot2/chuong2/README.md)

## 1. Phạm vi và cách chạy

- 48 ca, phủ **4 vai trò** (Quản lý, Giáo vụ, Giảng viên, Học viên), **Use Case UC-02 → UC-06** và **11 tình huống biên** (mục 3).
- **Tài khoản:** dùng 5 nút tài khoản mẫu ở trang Đăng nhập — Quản lý (Bảo), Giáo vụ (Thu Hà), Giảng viên (Nam), Học viên An (Piano), Học viên Bình (Online). Người chạy tự đăng nhập; không ghi mật khẩu vào tài liệu này.
- **Dữ liệu mẫu** theo bộ seed của `develop` (`project/backend/prisma/seed.cjs`). Trước khi chạy, kiểm tra lại mã lớp, sĩ số và ngày buổi học; nếu seed đổi, cập nhật cột Dữ liệu.
- **Bản Live dùng chung với buổi demo:** sau mỗi ca có thay đổi dữ liệu, bấm **Hoàn tác** hoặc khôi phục như cột "Dọn dẹp". Ưu tiên chạy các ca ghi dữ liệu trên Docker local.
- **Ưu tiên:** Critical (sai thì mất tiền, sai quyền, mất dữ liệu) · High (sai nghiệp vụ lõi) · Medium (giao diện, tiện dụng).
- **Trạng thái:** `Chưa chạy` · `PASS` · `FAIL` (mở issue nhãn `bug`, ghi mã ca vào tiêu đề) · `Blocked` (chưa có tính năng/dữ liệu).
- **Ca đã biết sẽ FAIL trên mã hiện tại:** TC-MK-08 bước 1 (còn nút Hủy lịch học bù — khác biệt K1 ở README Chương 2). Vẫn chạy và ghi Bug Log để làm căn cứ sửa.

## 2. Mẫu ca kiểm thử

| Trường | Ý nghĩa |
| --- | --- |
| Mã | `TC-<nhóm>-<số>`; nhóm: AU đăng nhập · RB phân quyền · CL lớp và phòng · EN ghi danh và tiền · AT điểm danh và tiến bộ · MK báo nghỉ và học bù · AP phê duyệt · ST cổng Học viên · PA tham số |
| Tên | Hành vi cần kiểm chứng |
| Vai trò | Tài khoản mẫu dùng để chạy |
| Tiền điều kiện / Dữ liệu | Trạng thái cần có trước khi chạy, mã lớp, học viên, số tiền… |
| Các bước | Thao tác đánh số, đủ để người khác lặp lại |
| Kết quả mong đợi | Điều phải thấy trên giao diện và/hoặc dữ liệu |
| Liên kết | Use Case, luồng (A/E), tình huống biên (TB), góp ý |
| Ưu tiên | Critical / High / Medium |
| Dọn dẹp | Cách đưa dữ liệu về như cũ |
| Thực tế, Trạng thái, Bug | Điền khi chạy (bảng ở mục 5) |

## 3. Mười một tình huống biên

> Tổng hợp từ báo cáo đợt 1 (mục 4.2), kịch bản demo đợt 2 và góp ý lần 2.

| Mã | Tình huống biên | Kết quả đúng | Ca kiểm thử |
| --- | --- | --- | --- |
| TB01 | Hai quầy cùng xác nhận chỗ cuối của lớp | Chỉ một ghi danh; khoản tiền người sau vào Tiền chờ xử lý | TC-EN-05 |
| TB02 | Bấm đúp hoặc mất mạng khi xác nhận ghi danh | Chỉ một phiếu thu (khóa chống thu trùng) | TC-EN-06 |
| TB03 | Mã giao dịch ngân hàng đã dùng cho phiếu khác | Từ chối lập phiếu thứ hai | TC-EN-07 |
| TB04 | Phòng có đàn hỏng: sức chứa dùng được | Sĩ số tối đa = min(trần lớp, chỗ phòng, đàn tốt); Thanh nhạc không đếm micro | TC-CL-04, TC-CL-05 |
| TB05 | Đàn hỏng giữa khóa ngay trước giờ học | Báo số buổi bị ảnh hưởng, không khóa điểm danh | TC-CL-06 |
| TB06 | Lớp đầy vì có người học bù | Chỗ trống trừ cả lịch bù đã xác nhận; ghi danh/ghép bù bị chặn đúng lúc | TC-EN-04, TC-MK-06 |
| TB07 | Phụ huynh báo đúng hạn nhưng Giáo vụ nhập muộn | Xét ngưỡng theo giờ thực báo → Đạt | TC-MK-01 |
| TB08 | Báo nghỉ muộn dưới 24 giờ | Báo muộn; chốt Vắng không cấp quyền bù, trừ khi Quản lý duyệt ngoại lệ | TC-MK-02, TC-AT-05, TC-MK-09 |
| TB09 | Đã báo nghỉ nhưng vẫn đến học | Ghi Có mặt, không cấp quyền bù | TC-AT-06 |
| TB10 | Vắng buổi bù đã xác nhận | Hết lượt (`NO_SHOW`), không đổi lịch, không phát sinh bù nối tiếp | TC-MK-08 |
| TB11 | Sửa điểm danh Vắng → Có mặt sau khi đã cấp quyền bù | Sau khi Quản lý duyệt, quyền bù chưa dùng chuyển `REVOKED` | TC-AP-02 |

## 4. Các ca kiểm thử

### 4.1 Đăng nhập và tài khoản (AU) — UC-01

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-AU-01 | Đăng nhập đúng vai trò bằng tài khoản mẫu | Cả 5 tài khoản | Đang ở trang đăng nhập | 1. Bấm nút tài khoản mẫu<br>2. Bấm Đăng nhập<br>3. Lặp lại cho 5 tài khoản | Vào đúng màn hình đầu của vai trò; góc phải hiện đúng tên và vai trò (ví dụ "Trần Quốc Bảo · Quản lý trung tâm") | UC-01 | High | Đăng xuất |
| TC-AU-02 | Sai mật khẩu bị từ chối | — | Email hợp lệ, mật khẩu sai | 1. Nhập email Giáo vụ, mật khẩu sai<br>2. Bấm Đăng nhập | Báo lỗi chung, không lộ việc email có tồn tại; vẫn ở trang đăng nhập | UC-01 | High | — |
| TC-AU-03 | Khóa và Hoàn tác tài khoản nhân sự | Quản lý | Tài khoản Lê Thu Hà Đang hoạt động | 1. Mở Tài khoản (SC-24)<br>2. Bấm Khóa tài khoản ở Lê Thu Hà, xác nhận<br>3. Bấm Hoàn tác trên thông báo | Bước 2: có hộp xác nhận, trạng thái Đã khóa (đỏ); đăng nhập bằng Thu Hà ở tab khác bị từ chối. Bước 3: trở lại Đang hoạt động; Nhật ký có 2 dòng khóa/mở | U05 | Critical | Đảm bảo Thu Hà Đang hoạt động |
| TC-AU-04 | Cấp tài khoản Học viên và bắt đổi mật khẩu lần đầu | Giáo vụ, Học viên mới | Học viên vừa ghi danh ở TC-EN-01, chưa có tài khoản | 1. Giáo vụ mở hồ sơ học viên, bấm Cấp tài khoản cổng Học viên<br>2. Ghi lại email và mật khẩu tạm hiện ra<br>3. Đăng nhập bằng tài khoản đó<br>4. Đổi mật khẩu theo yêu cầu, đăng xuất, đăng nhập lại bằng mật khẩu mới | Bước 1: tạo tài khoản; bấm lần hai báo "đã có tài khoản". Bước 3: hiện yêu cầu đổi mật khẩu. Bước 4: đăng nhập được bằng mật khẩu mới, mật khẩu tạm không còn dùng được. Học viên chưa ghi danh thì bước 1 bị từ chối | UC-03 bước 9–10, UC-01 | Critical | Báo nhóm dev xóa tài khoản thử |

### 4.2 Phân quyền (RB) — mục 2.1.4

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-RB-01 | Menu Giảng viên ẩn mục tài chính và quản trị | Giảng viên (Nam) | — | 1. Đăng nhập<br>2. Xem thanh menu trái | Không có: Học phí & Phiếu thu, Tiền chờ xử lý, Phòng đàn & Thiết bị, Tài khoản, Tham số, Nhật ký. Ghi lại danh sách mục thật để cập nhật mục 2.1.4 | 2.1.4 | Critical | — |
| TC-RB-02 | Giảng viên gọi thẳng API tài chính bị từ chối | Giảng viên (Nam) | Đang đăng nhập Giảng viên | 1. Gõ thẳng `/app/billing` trên thanh địa chỉ<br>2. Mở DevTools → Network, quan sát lời gọi `/api/v1/receipts` | Không xem được dữ liệu; API trả 403 (hoặc chuyển trang), không trả danh sách phiếu thu | 2.1.4 | Critical | — |
| TC-RB-03 | Học viên chỉ thấy dữ liệu của mình | Học viên An | — | 1. Đăng nhập An<br>2. Xem menu<br>3. Gõ `/app/students` và `/app/billing` | Menu chỉ có các mục cổng Học viên; không thấy danh sách bạn cùng lớp hay sổ thu chi; truy cập thẳng bị chặn | 2.1.4, U12 | Critical | — |
| TC-RB-04 | Nhật ký chỉ Quản lý xem được | Giáo vụ, Quản lý | — | 1. Đăng nhập Giáo vụ, tìm mục Nhật ký, gõ `/app/audit`<br>2. Đăng nhập Quản lý, mở Nhật ký | Giáo vụ: không có menu, truy cập thẳng bị chặn. Quản lý: thấy các thao tác quan trọng (chốt điểm danh, sửa tham số, khóa tài khoản) | 2.1.4, U11 | High | — |

### 4.3 Mở lớp, phòng đàn (CL) — UC-02

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-CL-01 | Mở lớp tại trung tâm và sinh lịch | Giáo vụ | Chương trình Piano cơ bản; phòng và giảng viên trống vào 10:00 Chủ nhật tuần sau | 1. Lớp học → Tạo lớp mới (SC-07)<br>2. Chọn Piano cơ bản, bấm ✨ Gợi ý<br>3. Chọn Tại trung tâm, nhóm, phòng, giảng viên, 10:00 Chủ nhật tuần sau<br>4. Xác nhận mở lớp & Sinh lịch | Mã/tên gợi ý không trùng; tạo lớp Đang tuyển sinh kèm đủ số buổi đã chọn, mỗi buổi có mã chủ đề (`PN-CB1-T01`…); thông báo "Thêm lớp thành công" kèm Hoàn tác | UC-02 luồng chính | High | Bấm Hoàn tác |
| TC-CL-02 | Chặn buổi ngoài giờ hoạt động | Giáo vụ | Như TC-CL-01 | 1. Đặt buổi khai giảng 22:00<br>2. Bấm Xác nhận | Báo lỗi "Buổi #1: …", không tạo lớp; dữ liệu đã nhập vẫn còn | UC-02 E1 | High | — |
| TC-CL-03 | Lớp nhóm dưới sĩ số tối thiểu chờ Quản lý duyệt | Giáo vụ, Quản lý | Như TC-CL-01 | 1. Chọn lớp nhóm, nhập sĩ số tối thiểu = 1<br>2. Xác nhận mở lớp<br>3. Quản lý mở Phê duyệt | Bước 1: nhắc vàng "cần Quản lý duyệt". Bước 2: lớp được tạo nhưng ở trạng thái Chuẩn bị, chưa ghi danh được. Bước 3: có đề nghị mở lớp dưới sĩ số; duyệt xong lớp chuyển Đang tuyển sinh | UC-02 A2, UC-06 | High | Quản lý Từ chối rồi xóa lớp thử |
| TC-CL-04 | Sức chứa theo đàn dùng tốt | Quản lý | P-102 Roland FP-30X: 5 chỗ, 4/5 đàn tốt | 1. Phòng đàn & Thiết bị (SC-06)<br>2. Xem P-102 và lớp xếp ở P-102 | Hiển thị 4/5; lớp ở P-102 nhận tối đa 4 học viên | TB04 | High | — |
| TC-CL-05 | Ô số đàn tốt không vượt tổng; Thanh nhạc không đếm micro | Quản lý | P-102 tổng 5 đàn; P-301 Thanh nhạc | 1. Cập nhật đàn tốt P-102, gõ 9, bấm ra ngoài<br>2. Xem P-301 | Bước 1: ô tự về 5. Bước 2: sĩ số P-301 không bị giới hạn theo số micro | TB04 | Medium | Không lưu |
| TC-CL-06 | Đàn hỏng giữa khóa: báo buổi ảnh hưởng, không khóa điểm danh | Quản lý, Giảng viên | Lớp ở P-102 có buổi sắp tới với 4 người | 1. Giảm đàn tốt P-102 xuống 3, Lưu cập nhật<br>2. Đọc thông báo<br>3. Đăng nhập Giảng viên, mở điểm danh một buổi bị ảnh hưởng<br>4. Quay lại Quản lý, đưa về 4 | Bước 1–2: bảng hiện 3/5, thông báo nêu số buổi sắp tới thiếu đàn. Bước 3: vẫn điểm danh được. Bước 4: về 4/5 | TB05, UC-02 E5, góp ý nhóm 15 | High | Đưa về 4/5 |

### 4.4 Ghi danh và tiền (EN) — UC-03

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-EN-01 | Ghi danh và thu tiền mặt thành công | Giáo vụ | Học viên chưa học lớp đích; lớp Đang tuyển sinh còn chỗ, học phí 2.400.000 ₫ | 1. Học viên & Ghi danh → Ghi danh & Thu học phí (SC-12)<br>2. Chọn học viên, lớp<br>3. Tiền mặt, 2.400.000<br>4. Xác nhận | Đủ 5 dấu ✓; tạo mã GD và PT; học viên có tên trong lớp; sĩ số +1; Doanh thu đã ghi danh +2.400.000 | UC-03 luồng chính | Critical | Ghi lại mã GD/PT; báo nhóm dev để xóa dữ liệu thử |
| TC-EN-02 | Chặn ghi danh trùng lớp và trùng lịch | Giáo vụ | Đặng Khánh Vy (HV-06) đã học GT-CB1-K05 | 1. Mở cửa sổ ghi danh<br>2. Chọn Vy và GT-CB1-K05 | Điều kiện 2 và 4 hiện ✗ đỏ kèm lý do; không xác nhận được | UC-03 E1 | High | Đóng cửa sổ |
| TC-EN-03 | Chuyển khoản bắt buộc mã giao dịch | Giáo vụ | Như TC-EN-01 | 1. Chọn Chuyển khoản ngân hàng<br>2. Để trống Mã giao dịch, bấm Xác nhận | Ô Mã giao dịch có dấu bắt buộc; không gửi được khi trống (máy chủ cũng từ chối 400) | UC-03 A2 | High | Đóng cửa sổ |
| TC-EN-04 | Chỗ trống trừ cả người học bù | Giáo vụ | Lớp có buổi đã đủ người nhờ 1 lịch bù đã xác nhận (ví dụ PN-CB1-K13 còn 0/4) | 1. Mở ghi danh, chọn học viên khác và lớp đó | Điều kiện 3 "Còn chỗ trống trên toàn bộ lịch học" ✗; không ghi danh được | TB06 | Critical | Đóng cửa sổ |
| TC-EN-05 | Hai quầy giành chỗ cuối | Giáo vụ (2 trình duyệt) | Lớp còn đúng 1 chỗ; 2 học viên khác nhau đủ điều kiện | 1. Mở cửa sổ ghi danh ở 2 trình duyệt cho cùng lớp<br>2. Điền đủ ở cả hai<br>3. Bấm Xác nhận gần như cùng lúc | Chỉ 1 ghi danh thành công; bên còn lại báo lớp vừa hết chỗ (SC-25), khoản tiền xuất hiện ở Tiền chờ xử lý kèm việc nhắc; sĩ số không vượt trần | TB01, UC-03 E2 | Critical | Báo nhóm dev xóa dữ liệu thử |
| TC-EN-06 | Bấm đúp/mất mạng chỉ sinh một phiếu thu | Giáo vụ | Như TC-EN-01 | 1. Bật DevTools → Network: Slow 3G<br>2. Bấm Xác nhận hai lần liên tiếp<br>3. Tải lại trang Học phí & Phiếu thu | Chỉ 1 phiếu thu mới; lời gọi thứ hai trả lại cùng phiếu (cùng idempotencyKey) | TB02, UC-03 E3 | Critical | Như TC-EN-01 |
| TC-EN-07 | Mã giao dịch ngân hàng không dùng lại được | Giáo vụ | Một phiếu thu chuyển khoản đã có mã giao dịch X | 1. Ghi danh học viên khác bằng chuyển khoản với cùng mã X | Bị từ chối (409), báo mã giao dịch đã dùng; không tạo phiếu | TB03, UC-03 E4 | Critical | — |
| TC-EN-08 | Phân bổ tiền chờ sang lớp khác | Giáo vụ | Khoản chờ của Đặng Khánh Vy (lớp K13 hết chỗ); có lớp phù hợp còn chỗ | 1. Tiền chờ xử lý (SC-14) → Phân bổ sang lớp<br>2. Chọn lớp, xác nhận<br>3. Xem Học phí & Phiếu thu | Khoản chờ được gắn ghi danh; số dư tiền chờ giảm; doanh thu không bị cộng trùng; không tạo khoản thu mới | UC-03 A4 | High | Báo nhóm dev |
| TC-EN-09 | In phiếu thu học phí | Giáo vụ | Phiếu thu từ TC-EN-01 | 1. Học phí & Phiếu thu, chọn phiếu<br>2. Bấm In phiếu thu | Mở bản in có mã PT, người nộp, số tiền, lớp và lịch cam kết; không lỗi | SC-13, góp ý nhóm 15 | Medium | — |

### 4.5 Điểm danh và tiến bộ (AT) — UC-04

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-AT-01 | Giảng viên chỉ thấy buổi mình dạy | Giảng viên (Nam) | — | 1. Mở Lịch dạy (SC-15), xem tuần/tháng/danh sách | Chỉ có buổi của thầy Nam (cả tại trung tâm và trực tuyến); thẻ buổi có sĩ số | UC-04, 2.1.4 | High | — |
| TC-AT-02 | Vắng thì khóa đánh giá | Giảng viên (Nam) | Buổi chưa chốt có Nguyễn Minh An | 1. Mở điểm danh buổi (SC-16)<br>2. Chọn An = Vắng mặt | Ô mức và nhận xét của An thu gọn, khóa; hiện "Học viên Vắng mặt không phát sinh đánh giá tiến bộ" | UC-04 A1 | High | Không chốt |
| TC-AT-03 | Chốt buổi lưu điểm danh và đánh giá 3 mức | Giảng viên (Nam) | Buổi chưa chốt | 1. Chọn Có mặt, chấm Đang luyện/Đạt, nhận xét<br>2. Hoàn thành điểm danh & Lưu tiến bộ, xác nhận<br>3. Mở Hồ sơ tiến bộ của học viên (SC-17)<br>4. Thử chốt lại buổi | Thông báo "Đã chốt điểm danh…"; buổi Đã chốt; nút chấm bị khóa; Hồ sơ tiến bộ hiện mức mới nhất và dòng lịch sử. Bước 4: bị từ chối, hướng dẫn gửi đề nghị sửa sau chốt | UC-04 luồng chính, E2 | Critical | Không hoàn tác được — dùng buổi thử |
| TC-AT-04 | Đánh giá ở buổi bù ghi về hồ sơ khóa gốc | Giảng viên | An có lịch bù đã xác nhận ở lớp khác | 1. Chốt buổi bù, An Có mặt, chấm kỹ năng<br>2. Mở Hồ sơ tiến bộ của An | Đánh giá nằm trong hồ sơ theo mã ghi danh gốc, không tạo hồ sơ mới; quyền bù Đã sử dụng (`USED`) | UC-04 A2 | High | — |
| TC-AT-05 | Vắng có báo nghỉ muộn: không cấp quyền bù | Giảng viên, Giáo vụ | Đơn báo nghỉ "Báo muộn" cho buổi chưa chốt, chưa trình ngoại lệ | 1. Chốt buổi với học viên đó Vắng<br>2. Giáo vụ mở Nghỉ & Trợ lý học bù | Thông báo chốt không đếm quyền bù cho học viên này; không có quyền bù mới cho học viên–buổi đó | TB08 | High | — |
| TC-AT-06 | Đã báo nghỉ nhưng đến học | Giảng viên, Giáo vụ | Đơn báo nghỉ Đạt cho buổi chưa chốt | 1. Học viên có nhãn Đã báo nghỉ; chọn Có mặt, chốt<br>2. Giáo vụ xem quyền bù | Ghi Có mặt; không phát sinh quyền bù | TB09 | High | — |
| TC-AT-07 | Đề nghị sửa sau chốt | Giảng viên | Buổi đã chốt ở TC-AT-03 | 1. Bấm Đề nghị sửa sau chốt cho một học viên (SC-27)<br>2. Chọn trạng thái đề nghị, nhập lý do, gửi | Thông báo đã gửi đề nghị; dữ liệu gốc chưa đổi; đề nghị hiện ở Phê duyệt của Quản lý | UC-04 A4 → UC-06 | High | Quản lý Từ chối |
| TC-AT-08 | In hồ sơ tiến bộ | Giảng viên hoặc Giáo vụ | Học viên có đánh giá đã chốt | 1. Mở Hồ sơ tiến bộ của học viên<br>2. Bấm In hồ sơ tiến bộ | Mở bản in có kỹ năng, mức hiện tại và lịch sử nhận xét; không lỗi | SC-17 | Medium | — |

### 4.6 Báo nghỉ và học bù (MK) — UC-05

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-MK-01 | Báo đúng hạn nhưng nhập muộn vẫn Đạt | Giáo vụ | Buổi gốc 18:00 thứ Ba; phụ huynh nhắn 18:00 thứ Hai | 1. + Tiếp nhận báo nghỉ (SC-18)<br>2. Giờ thực báo 18:00 thứ Hai; nhập vào lúc 09:00 thứ Ba<br>3. Lưu | Lịch sử báo nghỉ hiện riêng "Thực báo" và "Giáo vụ nhập"; kết quả hợp lệ (báo trước 24h) | TB07, UC-05 (a) | Critical | Báo nhóm dev xóa đơn thử |
| TC-MK-02 | Báo nghỉ dưới 24 giờ là Báo muộn | Giáo vụ | Buổi gốc còn ít hơn 24 giờ | 1. Tiếp nhận báo nghỉ với giờ thực báo 10 giờ trước buổi | Kết quả "Báo muộn" (màu cảnh báo), gợi ý trình Quản lý duyệt ngoại lệ | TB08 | High | Như trên |
| TC-MK-03 | Chốt Vắng có báo nghỉ Đạt thì cấp 1 quyền bù | Giảng viên, Giáo vụ | Đơn báo nghỉ Đạt ở TC-MK-01 | 1. Giảng viên chốt buổi gốc, học viên Vắng<br>2. Giáo vụ xem quyền bù<br>3. Tiếp nhận báo nghỉ lần nữa cho cùng buổi | Có đúng 1 quyền Chờ xếp lịch, hạn 30 ngày từ giờ kết thúc buổi gốc; Bảng việc có việc xếp lịch bù. Bước 3: bị từ chối vì buổi đã có đơn | UC-04 quy tắc xét quyền bù, UC-05 E4 | Critical | — |
| TC-MK-04 | Trợ lý gợi ý đúng 6 tiêu chí và xếp hạng | Giáo vụ | Quyền bù Piano cơ bản của An | 1. Bấm Soi 6 tiêu chí (SC-19) | Buổi đạt đủ 6 chip xanh ở trên (Đề xuất ưu tiên #1, cùng giảng viên lớp gốc lên trước); có mục "Ẩn n buổi không đạt tiêu chí"; ví dụ K13 bị loại vì Sức chứa, GT-CB1-K05 bị loại vì Bộ môn & Chủ đề | UC-05 6 tiêu chí | High | — |
| TC-MK-05 | Lý do loại hiện ngay cạnh tên buổi | Giáo vụ | Như TC-MK-04 | 1. Mở danh sách buổi bị loại, đọc lướt | Lý do chính (ví dụ "Hết chỗ", "Trùng lịch") nằm cạnh tên buổi, không cần đọc cả dòng chip | Góp ý nhóm 7 | Medium | — |
| TC-MK-06 | Xác nhận ghép ca bù và kiểm tra lại chỗ | Giáo vụ (2 trình duyệt) | Buổi đề xuất còn đúng 1 chỗ; 2 quyền bù khác nhau cùng hợp với buổi đó | 1. Trình duyệt A xác nhận ghép buổi đó<br>2. Trình duyệt B (đã mở gợi ý từ trước) xác nhận cùng buổi | A: xác nhận thành công, quyền Đã có lịch, học viên có trong danh sách buổi và thấy lịch bù ở cổng Học viên. B: báo 409 kèm lý do, danh sách gợi ý làm mới | TB06, UC-05 E1 | Critical | Báo nhóm dev |
| TC-MK-07 | Tạo buổi bù riêng 1:1 không thu phí | Giáo vụ | Quyền bù của học viên lớp Kèm 1:1 | 1. Bấm xếp buổi bù 1:1 (SC-20)<br>2. Chọn giảng viên, phòng, giờ trong khung hoạt động, trong hạn<br>3. Xác nhận | Thông báo đã tạo buổi bù riêng; buổi mới chỉ hiện với đúng học viên và giảng viên; không phát sinh phiếu thu | UC-05 A1 | High | Báo nhóm dev |
| TC-MK-08 | Không đổi lịch bù; vắng buổi bù là hết lượt | Giáo vụ, Giảng viên | Quyền bù Đã có lịch | 1. Giáo vụ tìm thao tác đổi/hủy buổi bù đã xác nhận<br>2. Giảng viên chốt buổi bù, học viên Vắng<br>3. Giáo vụ xem quyền | Bước 1: không có thao tác đổi/hủy. Bước 3: quyền `NO_SHOW` (hết lượt), không có quyền bù mới cho buổi bù. *Dự kiến FAIL bước 1 trên mã hiện tại (nút Hủy lịch học bù, K1)* | TB10, UC-05 E2, Đ3 | Critical | — |
| TC-MK-09 | Ngoại lệ báo nghỉ muộn được duyệt thì cấp quyền bù | Giáo vụ, Quản lý | Đơn "Báo muộn" ở TC-MK-02 | 1. Giáo vụ bấm Trình ngoại lệ, nhập lý do<br>2. Trình lần nữa<br>3. Quản lý Phê duyệt & Áp dụng<br>4. Giáo vụ xem quyền bù | Bước 2: bị từ chối vì đã có đề nghị chờ. Bước 3: tóm tắt "đã cấp quyền học bù". Bước 4: có quyền Chờ xếp lịch cho buổi đó | TB08, UC-05 A2, UC-06 | High | Báo nhóm dev |

### 4.7 Phê duyệt (AP) — UC-06

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-AP-01 | Hiển thị đề nghị với khung Trước/Sau | Quản lý | Có ít nhất 1 đề nghị Chờ duyệt | 1. Mở Phê duyệt (SC-28) | Mỗi thẻ có nhãn Chờ duyệt, người đề nghị, thời điểm, lý do, khung TRƯỚC KHI SỬA và ĐỀ NGHỊ THAY ĐỔI, nút Từ chối và Phê duyệt & Áp dụng | UC-06 | High | — |
| TC-AP-02 | Duyệt Vắng → Có mặt thu hồi quyền bù chưa dùng | Giảng viên, Quản lý | Học viên có quyền bù Chờ xếp lịch từ TC-MK-03 | 1. Giảng viên đề nghị sửa Vắng → Có mặt<br>2. Quản lý Phê duyệt & Áp dụng<br>3. Giáo vụ xem quyền bù<br>4. Quản lý thử duyệt lại đề nghị đó (tab khác chưa tải lại) | Tóm tắt hệ quả nêu việc thu hồi; quyền bù `REVOKED`, không còn trong danh sách Chờ xếp lịch; điểm danh buổi gốc là Có mặt; Nhật ký có dòng duyệt. Bước 4: báo đề nghị đã được xử lý | TB11, UC-06 E1 | Critical | — |
| TC-AP-03 | Duyệt hoàn trả tiền chờ | Quản lý | Đề nghị hoàn trả 2.400.000 ₫ của Phạm Gia Huy (PT-2026-901) | 1. Phê duyệt & Áp dụng<br>2. Mở Tiền chờ xử lý và Học phí & Phiếu thu | Khoản chờ chuyển Đã hoàn trả, số dư về 0; Doanh thu đã ghi danh không đổi | UC-06, UC-03 A4 | Critical | Báo nhóm dev |
| TC-AP-04 | Khung Trước/Sau hiển thị nhãn tiếng Việt | Quản lý | Như TC-AP-01 | 1. Đọc tên trường trong khung Trước/Sau | Hiện "Học viên", "Kỹ năng", "Mức: Đạt", "Số dư còn lại"…; không còn `studentName`, `skillName`, `ACHIEVED`, `remainingBalance` | Góp ý nhóm 4, UC-06 E3 | Medium | — |

### 4.8 Cổng Học viên và lớp trực tuyến (ST) — UC-04

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-ST-01 | Học viên xem lịch, giáo trình, tiến bộ, học bù, biên nhận | Học viên An | An học Piano tại trung tâm | 1. Mở Lịch học & Giáo trình của tôi, bấm Giáo trình<br>2. Mở Hồ sơ tiến bộ của tôi<br>3. Mở Học bù & Biên nhận | Lịch học và lịch bù (nếu có); giáo trình có chủ đề từng buổi; kỹ năng và nhận xét đã chốt; quyền bù còn hạn và biên nhận học phí | U12, UC-04 | High | — |
| TC-ST-02 | Học viên lớp online lấy được link | Học viên Bình | Bình học TN-CB1-K02 trực tuyến | 1. Mở Lịch học của tôi<br>2. Kiểm tra Network trước khi bấm<br>3. Bấm Vào lớp trực tuyến | Trước khi bấm: dữ liệu lịch không chứa link. Sau khi bấm: gọi `/api/v1/me/sessions/:id/meeting-link`, link hiện trong hộp thoại | UC-04 bước 3–4 | Critical | — |
| TC-ST-03 | Người không thuộc lớp không lấy được link | Học viên An | An không học TN-CB1-K02, không có lịch bù ở lớp này | 1. Lấy id một buổi của TN-CB1-K02 (từ TC-ST-02)<br>2. Đăng nhập An, gọi `/api/v1/me/sessions/<id>/meeting-link` trên thanh địa chỉ | Bị từ chối (403), không trả link | UC-04 E4 | Critical | — |

### 4.9 Tham số (PA)

| Mã | Tên | Vai trò | Tiền điều kiện / Dữ liệu | Các bước | Kết quả mong đợi | Liên kết | Ưu tiên | Dọn dẹp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-PA-01 | Sửa tham số và Hoàn tác | Quản lý | Tham số số 5 Khoảng đệm phòng = 10 phút | 1. Tham số (SC-21) → Điều chỉnh tham số 5, nhập 15, Lưu, xác nhận<br>2. Bấm Hoàn tác trên thông báo | Bước 1: thông báo thành công có thanh đếm ngược, giá trị 15; Nhật ký ghi thay đổi. Bước 2: về 10 | U04 | High | Đảm bảo giá trị 10 |

## 5. Nhật ký thực thi (Issue #12)

Khi rà soát [PR #25](https://github.com/thqhuong/SE100-Talent-Center-Management/pull/25), Codex chạy kiểm thử tự động trên `develop@4ea5906` với PostgreSQL 16 và dữ liệu mẫu riêng. [Kịch bản API](../../scripts/qa/round1-api.mjs) kiểm tra 43 ca. Chromium 151 kiểm tra 5 ca giao diện và đối chiếu thêm họ tên, vai trò của TC-AU-01. Mỗi mã ca chỉ tính một lần.

Trạng thái áp dụng cho phần đã quan sát ở cột Thực tế. Các dòng API chỉ phản ánh hành vi máy chủ. Bản Live chưa được kiểm tra trong lượt này. Xem [vòng 1](./qa_round1_execution_log.md), [vòng 2](./qa_round2_regression_log.md) và [chi tiết các lỗi](./qa_round1_bug_log.md) để đối chiếu từng phiên bản.

Mỗi lỗi mở một issue nhãn `bug`, tiêu đề dạng `[TC-EN-05] …`, kèm bước tái hiện, ảnh chụp, kết quả mong đợi và thực tế.

| Mã | Ngày chạy | Cách kiểm | Người chạy | Thực tế | Trạng thái | Mã lỗi |
| --- | --- | --- | --- | --- | --- | --- |
| TC-AU-01 | 27/12/2026 | API + UI | Codex | Cả 5 tài khoản hiện đúng họ tên và vai trò ở thanh trên cùng. | PASS | — |
| TC-AU-02 | 27/12/2026 | API | Codex | Sai mật khẩu và email không tồn tại đều trả 401 cùng thông báo. | PASS | — |
| TC-AU-03 | 27/12/2026 | API | Codex | Khóa tài khoản Giáo vụ làm phiên cũ mất hiệu lực (401). Mở lại đăng nhập được (200), có 2 dòng nhật ký. | PASS | — |
| TC-AU-04 | 27/12/2026 | API | Codex | Chưa ghi danh nhận 400. Cấp lại không tạo tài khoản mới. Đổi mật khẩu xong, mật khẩu tạm nhận 401 và mật khẩu mới nhận 200. | PASS | — |
| TC-RB-01 | 27/12/2026 | UI | Codex | Menu của Nam có 9 mục, gồm Trang chủ, Lịch trung tâm, Lớp học, Lịch học, Điểm danh buổi học, Hồ sơ tiến bộ, Chương trình & Giáo trình, Việc cần xử lý và Phê duyệt. Không có 6 mục bị cấm. | PASS | — |
| TC-RB-02 | 27/12/2026 | API | Codex | Giảng viên gọi phiếu thu và tiền chờ đều nhận 403. Tổng quan ẩn doanh thu. | PASS | — |
| TC-RB-03 | 27/12/2026 | API | Codex | An bị từ chối ở 5 API nội bộ (403) và xem được 1 phiếu của mình. | PASS | — |
| TC-RB-04 | 27/12/2026 | API | Codex | Giáo vụ nhận 403. Quản lý đọc được 4 dòng nhật ký. | PASS | — |
| TC-CL-01 | 27/12/2026 | API | Codex | Lớp mở ở trạng thái ENROLLING, có 4 buổi T01–T04. Hoàn tác trả 200 và lớp biến mất. | PASS | — |
| TC-CL-02 | 27/12/2026 | API | Codex | Buổi 22 giờ bị chặn với mã 400 vì ngoài giờ hoạt động. | PASS | — |
| TC-CL-03 | 27/12/2026 | API | Codex | Lớp chờ duyệt ở trạng thái PREPARING, chưa ghi danh được. Duyệt xong chuyển sang ENROLLING. | PASS | — |
| TC-CL-04 | 27/12/2026 | API | Codex | P-102 có 4/5 đàn tốt, sức chứa hiệu dụng của K13 là 4. | PASS | — |
| TC-CL-05 | 27/12/2026 | API | Codex | Gửi 9 đàn tốt, máy chủ lưu 5/5. Lớp Thanh nhạc có 2 micro vẫn nhận tối đa 5 người. | PASS | — |
| TC-CL-06 | 27/12/2026 | API | Codex | Giảm xuống 3 đàn làm 1 buổi bị ảnh hưởng. Giảng viên vẫn mở được danh sách điểm danh. Đã trả về 4 đàn tốt. | PASS | — |
| TC-EN-01 | 27/12/2026 | API | Codex | GD-2026-0020 và PT-2026-0904 được tạo. Sĩ số tăng từ 2 lên 3, doanh thu tăng 2.400.000 ₫. | PASS | — |
| TC-EN-02 | 27/12/2026 | API | Codex | Kiểm tra trước ghi danh phát hiện trùng lớp và trùng lịch. Xác nhận bị từ chối (400). | PASS | — |
| TC-EN-03 | 27/12/2026 | API | Codex | Chuyển khoản thiếu mã đối soát bị từ chối (400). | PASS | — |
| TC-EN-04 | 27/12/2026 | API | Codex | K13 hết chỗ với 3 học viên chính thức và 1 học viên học bù. | PASS | — |
| TC-EN-05 | 27/12/2026 | API | Codex | Hà My ghi danh thành công. Khoản của Bình vào tiền chờ. Lớp còn 0 chỗ. | PASS | — |
| TC-EN-06 | 27/12/2026 | API | Codex | Hai lần gửi đồng thời và một lần thử lại cùng nhận PT-2026-0905. Chỉ thêm 1 phiếu. | PASS | — |
| TC-EN-07 | 27/12/2026 | API | Codex | Dùng lại mã chuyển khoản nhận 409. Số phiếu giữ nguyên ở 23. | PASS | — |
| TC-EN-08 | 27/12/2026 | API | Codex | Tiền chờ của Bình được phân bổ sang K15. Số dư về 0, giữ nguyên 25 phiếu. | PASS | — |
| TC-EN-09 | 27/12/2026 | UI | Codex | Bản in PT-2026-0904 của TC-EN-01 có lớp GT-CB1-K05, người nộp và 2.400.000 ₫ nhưng thiếu lịch cam kết. | FAIL | BUG-06 |
| TC-AT-01 | 27/12/2026 | API | Codex | Nam thấy 13 buổi của mình, đủ hai hình thức. Lọc theo giảng viên khác không lộ lịch. | PASS | — |
| TC-AT-02 | 27/12/2026 | API | Codex | Gửi đánh giá cho học viên vắng bị từ chối (400). Buổi vẫn ở trạng thái SCHEDULED. | PASS | — |
| TC-AT-03 | 27/12/2026 | API | Codex | Chốt thành công (201), hồ sơ có đánh giá mới. Chốt lại nhận 400. Giáo vụ nhận 403. | PASS | — |
| TC-AT-04 | 27/12/2026 | API | Codex | Dùng lịch bù có sẵn của Thảo Nhi tại K13. Quyền chuyển sang USED và hồ sơ theo ghi danh có nhận xét mới. | PASS | — |
| TC-AT-05 | 27/12/2026 | API | Codex | Báo muộn rồi chốt vắng không tạo quyền bù. | PASS | — |
| TC-AT-06 | 27/12/2026 | API | Codex | Hà My báo trước 48 giờ, có nhãn đã báo nghỉ. Sau khi chốt có mặt ở TC-AT-03, không phát sinh quyền bù. | PASS | — |
| TC-AT-07 | 27/12/2026 | API | Codex | Đề nghị sửa ở trạng thái PENDING, điểm danh vẫn PRESENT. Giảng viên khác nhận 403. | PASS | — |
| TC-AT-08 | 27/12/2026 | UI | Codex | Bản in của An ở K12 có kỹ năng, mức hiện tại, lịch sử nhận xét và trạng thái “Đang học”. | PASS | — |
| TC-MK-01 | 27/12/2026 | API | Codex | Khôi báo trước 26 giờ. Hệ thống dùng giờ thực báo và ghi nhận hợp lệ. | PASS | — |
| TC-MK-02 | 27/12/2026 | API | Codex | Bảo Ngọc báo trước 10 giờ. Hệ thống ghi nhận báo muộn. | PASS | — |
| TC-MK-03 | 27/12/2026 | API | Codex | Chốt vắng sinh 1 quyền PENDING_SLOT đến 26/01/2027 và 1 việc nhắc. Báo lại nhận 400. | PASS | — |
| TC-MK-04 | 27/12/2026 | API | Codex | Mỗi ứng viên có 6 tiêu chí. K14 xếp đầu, K13 bị loại vì hết chỗ, lớp Guitar khác bộ môn. | PASS | — |
| TC-MK-05 | 27/12/2026 | UI | Codex | Với quyền của An, lý do loại K13 buổi 2 chỉ hiện sau khi mở “Xem điều kiện và lý do”. | FAIL | BUG-04 |
| TC-MK-06 | 27/12/2026 | API | Codex | Cả An và Bình đạt 6 tiêu chí cho chỗ cuối của K15. Bình nhận 201 và thấy lịch, An nhận 409 vì hết chỗ. Sĩ số 5/5. | PASS | — |
| TC-MK-07 | 27/12/2026 | API | Codex | Tạo buổi 1:1 không tăng số phiếu. Mai Anh thấy buổi, Nam không thấy. Quyền chuyển sang SCHEDULED. | PASS | — |
| TC-MK-08 | 27/12/2026 | API | Codex | Hủy lịch đã xác nhận vẫn trả 201 và đưa quyền về PENDING_SLOT. Vắng buổi bù riêng chuyển sang NO_SHOW và không sinh thêm quyền. | FAIL | BUG-01 |
| TC-MK-09 | 27/12/2026 | API | Codex | Đề nghị ngoại lệ lần đầu nhận 201, gửi trùng nhận 400. Duyệt xong có quyền PENDING_SLOT. | PASS | — |
| TC-AP-01 | 27/12/2026 | API | Codex | Cả 4 đề nghị chờ duyệt có dữ liệu trước và sau, lý do, người gửi và thời điểm. | PASS | — |
| TC-AP-02 | 27/12/2026 | API | Codex | Duyệt đổi sang Có mặt thu hồi quyền bù (REVOKED). Duyệt lại bị từ chối (400). | PASS | — |
| TC-AP-03 | 27/12/2026 | API | Codex | Khoản hoàn chuyển sang REFUNDED, dư 0. Doanh thu giữ nguyên 58.800.000 ₫. | PASS | — |
| TC-AP-04 | 27/12/2026 | UI | Codex | Khung so sánh hiện “Học viên”, “Kỹ năng”, “Mức đánh giá · Đạt” và “Số dư” bằng tiếng Việt. | PASS | — |
| TC-ST-01 | 27/12/2026 | API | Codex | Cả 4 API học viên trả 200. Lịch của An có 8 buổi, mỗi buổi đều có chủ đề. | PASS | — |
| TC-ST-02 | 27/12/2026 | API | Codex | Lịch không chứa đường dẫn họp. Bình lấy đường dẫn riêng của buổi online thành công (200). | PASS | — |
| TC-ST-03 | 27/12/2026 | API | Codex | An gọi đường dẫn buổi online của Bình nhận 403, phản hồi không chứa đường dẫn. | PASS | — |
| TC-PA-01 | 27/12/2026 | API | Codex | Quản lý đổi đệm phòng từ 10 lên 15 phút và khôi phục về 10. Giáo vụ nhận 403. Có 2 dòng nhật ký. | PASS | — |
