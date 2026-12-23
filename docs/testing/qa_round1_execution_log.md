# Nhật ký thực thi kiểm thử chức năng — Vòng 1 (issue #12)

> Người chạy: Dương Nguyễn Phú Quý · Ngày chạy: 10/12/2026 · Bộ ca: `docs/testing/functional_test_cases.md` (48 ca, nằm trong PR #19, nhánh `docs/chuong2-usecase-testcases`).
> Nhật ký này ghi theo mã ca để không sửa tệp của PR #19. Khi PR #19 được gộp, chép cột "Kết quả" và "Bug" vào mục 5 của tệp ca kiểm thử.

## 1. Môi trường

| Mục | Giá trị |
| --- | --- |
| Mã nguồn | `develop` tại commit `1fbf7cf` (mới nhất tại thời điểm chạy, chưa có bản sửa lỗi nào từ #6/#7) |
| Cách dựng | `docker compose down -v && docker compose up --build -d --wait`; dữ liệu seed sạch trước mỗi lượt chạy |
| Địa chỉ | `http://127.0.0.1:3000` (web) → proxy `/api/v1` sang api:3001; PostgreSQL 16 |
| Tài khoản | 5 tài khoản mẫu trong README (`manager@`, `staff@`, `teacher@`, `an@`, `binh@harmony.test`) và `teacher.mai@harmony.test` |
| Công cụ | `scripts/qa/round1-api.mjs` cho 43 ca kiểm được qua API; trình duyệt cho 7 ca giao diện |
| Bằng chứng | `docs/testing/evidence/qa-round1/api-results.json` (kết quả máy của lượt chạy cuối) |

**Vì sao không chạy trên bản Live.** Bản `harmony-music-center.vercel.app` đang phục vụ gói `assets/index-7jMKprD7.js`. Gói này không có màn Đổi mật khẩu, lệnh `release-booking` hay các nút In, tức là bản build cũ hơn `develop`. Kiểm thử trên Live sẽ báo sai lệch không đúng với mã hiện tại. Việc cập nhật bản Live thuộc issue #11 (Hướng).

Cách chạy lại:

```powershell
docker compose down -v; docker compose up --build -d --wait
```

```powershell
node scripts/qa/round1-api.mjs docs/testing/evidence/qa-round1/api-results.json
```

Kịch bản chạy tuần tự vì ca sau dùng dữ liệu ca trước tạo ra. Cần dựng lại dữ liệu sạch trước mỗi lần chạy.

## 2. Tổng hợp

| Kết quả | Số ca | Mã ca |
| --- | ---: | --- |
| PASS | 44 | Các ca còn lại |
| FAIL | 4 | TC-MK-08, TC-MK-05, TC-AP-04, TC-EN-09 |
| BLOCKED / chưa chạy | 0 | — |

Ngoài 48 ca, vòng này ghi thêm bằng chứng chạy thật cho hai khác biệt K2 và K3 trong `docs/report/dot2/chuong2/README.md`. Vòng này cũng ghi 4 lỗi nhỏ phát hiện khi đi qua giao diện. Tất cả nằm trong [Bug Log](./qa_round1_bug_log.md).

## 3. Kết quả từng ca

Cột "Cách" ghi API (chạy bằng kịch bản) hoặc UI (thao tác trên trình duyệt). Ca có cả hai thì kết quả lấy theo cả hai.

### 3.1 Đăng nhập, tài khoản (AU) và phân quyền (RB)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-AU-01 | API | PASS | 5 tài khoản đăng nhập đúng vai trò: MANAGER, ACADEMIC_STAFF, TEACHER, STUDENT, STUDENT | — |
| TC-AU-02 | API | PASS | Email đúng + mật khẩu sai và email không tồn tại đều trả 401 cùng câu "Email hoặc mật khẩu chưa đúng." | — |
| TC-AU-03 | API | PASS | Khóa tài khoản Giáo vụ: đăng nhập mới bị 401 "Tài khoản không hoạt động.", phiên cũ cũng bị 401; mở lại đăng nhập được; nhật ký có 2 dòng `TOGGLE_ACCOUNT_STATUS` | — |
| TC-AU-04 | API | PASS | Học viên chưa ghi danh bị từ chối cấp tài khoản; học viên vừa ghi danh được cấp, lần hai trả `alreadyExists`; lần đầu đăng nhập `mustChangePassword=true`; sau khi đổi, mật khẩu tạm bị 401, mật khẩu mới vào được | — |
| TC-RB-01 | UI | PASS | Menu Giảng viên: Trang chủ, Lịch tổng, Lớp học, Lịch học, Điểm danh buổi học, Hồ sơ tiến bộ, Chương trình & Giáo trình, Bảng việc cần xử lý, Phê duyệt. Không có mục tài chính hay quản trị | — |
| TC-RB-02 | API | PASS | Giảng viên gọi `/receipts` và `/pending-funds` đều nhận 403; trang tổng quan không trả doanh thu | — |
| TC-RB-03 | API | PASS | Học viên gọi `/students`, `/receipts`, `/classes`, `/pending-funds`, `/approvals` đều nhận 403; `/me/receipts` chỉ trả phiếu của An | — |
| TC-RB-04 | API | PASS | Giáo vụ gọi `/audit-logs` nhận 403; Quản lý nhận 200 | — |

### 3.2 Mở lớp, phòng đàn (CL)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-CL-01 | API | PASS | Mở lớp Piano tại P-101, trạng thái Đang tuyển sinh, sinh 4 buổi gắn chủ đề T01–T04; Hoàn tác xóa được lớp | — |
| TC-CL-02 | API | PASS | Buổi bắt đầu 22:00 bị chặn: "Buổi #1: Buổi học phải nằm trọn trong khung giờ hoạt động 08:00–21:00." | — |
| TC-CL-03 | API | PASS | Sĩ số tối thiểu 1 → lớp ở trạng thái Chuẩn bị, có đề nghị duyệt; chưa duyệt thì ghi danh bị chặn; duyệt xong lớp chuyển Đang tuyển sinh | — |
| TC-CL-04 | API | PASS | P-102 có 4/5 đàn tốt; K13 ở P-102 có sức chứa hiệu dụng 4, chú thích "min(Trần lớp 5, Phòng 5, Đàn tốt 4) = 4" | — |
| TC-CL-05 | API | PASS | Gửi 9 đàn tốt cho phòng có 5 đàn → lưu 5/5; lớp Thanh nhạc ở P-301 có sức chứa 5, không bị giới hạn theo 2 micro | — |
| TC-CL-06 | API | PASS | Hạ P-102 xuống 3 đàn tốt → `affectedSessionsCount=1`; Giảng viên vẫn mở được danh sách điểm danh K13 buổi 2 | — |

### 3.3 Ghi danh, thu phí (EN)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-EN-01 | API | PASS | Ghi danh GT-CB1-K05 bằng tiền mặt: có mã GD và PT, sĩ số tăng 1, doanh thu tăng 2.400.000 ₫ | — |
| TC-EN-02 | API | PASS | Học viên Vy: điều kiện 2 "Đã ghi danh (GD-2026-16)", điều kiện 4 báo trùng lịch; xác nhận bị 400 | — |
| TC-EN-03 | API | PASS | Chuyển khoản thiếu mã giao dịch: "Chuyển khoản ngân hàng bắt buộc nhập mã giao dịch đối soát." | — |
| TC-EN-04 | API | PASS | K13 hết chỗ: "Đã xếp: 3 chính thức + 1 học bù" trên sức chứa 4 | — |
| TC-EN-05 | API | PASS | Hai quầy cùng giành chỗ cuối: một quầy `ENROLLED_AND_RECEIPT_ISSUED`, quầy kia `MOVED_TO_PENDING_FUND`; tiền chờ tăng 1; lớp còn 0 chỗ | — |
| TC-EN-06 | API | PASS | Gửi đồng thời 2 lần + gửi lại 1 lần cùng khóa chống trùng → cả 3 trả cùng một phiếu; số phiếu chỉ tăng 1 | — |
| TC-EN-07 | API | PASS | Dùng lại mã giao dịch: 409 "Mã giao dịch ngân hàng … đã được ghi nhận tại phiếu …"; không sinh phiếu | — |
| TC-EN-08 | API | PASS | Phân bổ khoản tiền chờ của TC-EN-05 sang lớp khác: 201, tiền chờ thành ALLOCATED, số dư 0, không sinh phiếu mới | — |
| TC-EN-09 | UI | **FAIL** | Bản in có mã PT, ngày, người nộp, hình thức, học viên, mã ghi danh, lớp, số tiền và chữ ký. **Thiếu lịch cam kết** (số buổi, ngày khai giảng, lịch học) | BUG-06 |

### 3.4 Điểm danh, tiến bộ (AT)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-AT-01 | API | PASS | GV Nam thấy 13 buổi của mình (cả tại trung tâm và online), không có buổi của người khác; truyền `teacherId` của GV khác không lộ dữ liệu | — |
| TC-AT-02 | UI + API | PASS | UI: chọn Vắng cho An thì các ô mức và nhận xét biến mất, hiện "Học viên Vắng mặt không phát sinh đánh giá tiến bộ.". API: gửi đánh giá kèm Vắng bị 400, buổi vẫn chưa chốt | — |
| TC-AT-03 | API | PASS | Chốt K12 buổi 3 thành công; chốt lại bị 400; hồ sơ tiến bộ có đánh giá mới; Giáo vụ gọi chốt bị 403 | — |
| TC-AT-04 | API | PASS | Thảo Nhi học bù tại K13: đánh giá ghi về ghi danh gốc K14; quyền bù thành USED | — |
| TC-AT-05 | API | PASS | Chốt Vắng cho người báo nghỉ muộn: `grantedMakeupCount=0`, không có quyền bù | — |
| TC-AT-06 | API | PASS | Học viên đã báo nghỉ được gắn nhãn trên danh sách điểm danh; có mặt khi chốt thì không được cấp quyền bù | — |
| TC-AT-07 | API | PASS | Đề nghị sửa sau chốt: dữ liệu gốc giữ nguyên, đề nghị hiện ở Phê duyệt; GV không phụ trách gửi bị 403 | — |
| TC-AT-08 | UI | PASS | Bản in hồ sơ tiến bộ có kỹ năng, mức hiện tại, đoạn luyện và lịch sử nhận xét. Lỗi nhỏ: dòng "Trạng thái ghi danh: ACTIVE" chưa dịch | BUG-07 (nhỏ) |

Ghi chú: bộ duyệt trong ứng dụng chặn cửa sổ bật lên, nên với TC-AT-08 và TC-EN-09, nội dung bản in được đọc bằng cách chặn lời gọi `window.open` và lấy HTML gửi vào cửa sổ in. Khi nộp minh chứng, nên chụp thêm màn hình bản in thật trên Chrome.

### 3.5 Nghỉ và học bù (MK)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-MK-01 | API | PASS | Báo nghỉ trước 26 giờ nhưng nhập sau giờ học: `meetsThreshold=true`; lưu riêng giờ báo và giờ nhập | — |
| TC-MK-02 | API | PASS | Báo nghỉ trước 10 giờ: "Đã lưu báo nghỉ muộn (10h < 24h)…", `meetsThreshold=false` | — |
| TC-MK-03 | API | PASS | Chốt Vắng → đúng 1 quyền bù PENDING_SLOT, hạn = cuối buổi gốc + 30 ngày; có việc nhắc; báo nghỉ lặp bị 400 | — |
| TC-MK-04 | API | PASS | Trợ lý gợi ý #1 K14 buổi 3, #2 K15 buổi 2; K13 bị loại vì hết chỗ; GT bị loại vì khác bộ môn; mỗi buổi đủ 6 tiêu chí | — |
| TC-MK-05 | UI | **FAIL** | Lý do loại nằm ở dòng đỏ "Loại: …" **bên dưới** 6 chip tiêu chí, không nằm cạnh tên buổi | BUG-04 |
| TC-MK-06 | API | PASS | Hai quầy cùng xác nhận chỗ bù cuối K15 buổi 2: một bên 201, bên kia 409; buổi 5/5; An thấy lịch bù trên cổng | — |
| TC-MK-07 | API | PASS | Buổi bù riêng 1:1 cho Bảo Trâm: không sinh phiếu thu; chỉ GV Mai Anh thấy; quyền SCHEDULED | — |
| TC-MK-08 | API | **FAIL** | Bước 1: gọi `release-booking` cho lịch bù đã xác nhận trả 201 "Đã hủy lịch học bù và trả quyền học bù về trạng thái Chờ xếp lịch." Vẫn đổi được lịch bù, trái quyết định Đ3. Bước 2–3 đạt: vắng buổi bù 1:1 thì quyền thành NO_SHOW, không sinh quyền mới | BUG-01 (K1) |
| TC-MK-09 | API | PASS | Trình ngoại lệ báo nghỉ muộn; trình lặp bị 400; Quản lý duyệt thì cấp quyền PENDING_SLOT | — |

### 3.6 Phê duyệt (AP), cổng Học viên (ST), tham số (PA)

| Mã | Cách | Kết quả | Kết quả thực tế | Bug |
| --- | --- | --- | --- | --- |
| TC-AP-01 | API | PASS | 4 đề nghị chờ duyệt đều có Trước/Sau, lý do, người gửi và thời điểm | — |
| TC-AP-02 | API | PASS | Duyệt Vắng → Có mặt: "…thu hồi quyền học bù chưa dùng.", quyền thành REVOKED; duyệt lần hai bị 400 | — |
| TC-AP-03 | API | PASS | Duyệt hoàn tiền chờ: REFUNDED, số dư 0, doanh thu không đổi | — |
| TC-AP-04 | UI | **FAIL** | Khung Trước/Sau vẫn hiện tên trường gốc: `studentName`, `skillName`, `level: ACHIEVED`, `remainingBalance`, `classCode`, `status: PENDING_SLOT`… | BUG-05 |
| TC-ST-01 | UI + API | PASS | An có menu 4 mục của cổng Học viên; lịch tuần có chủ đề từng buổi; hồ sơ tiến bộ theo khóa; quyền bù và 2 biên nhận | — |
| TC-ST-02 | API | PASS | Lịch không chứa link; Bình lấy link riêng được (`https://meet.google.com/…`) | — |
| TC-ST-03 | API | PASS | An lấy link lớp online của Bình: 403, không lộ link | — |
| TC-PA-01 | API | PASS | Quản lý đổi khoảng đệm phòng 10 → 15 phút rồi khôi phục; Giáo vụ sửa bị 403; có dòng nhật ký | — |

## 4. Bằng chứng cho các khác biệt K2, K3

| Khác biệt | Cách thử | Kết quả |
| --- | --- | --- |
| K2: duyệt Có mặt → Vắng sau chốt | Sau TC-AT-07, Quản lý duyệt đề nghị đổi An ở K12 buổi 3 từ Có mặt sang Vắng | Duyệt 201 với `effectSummary` rỗng; điểm danh thành ABSENT. Bản ghi đánh giá ở buổi đó vẫn còn: danh sách điểm danh hiện 2 đánh giá. Màn Hồ sơ tiến bộ không còn hiện chúng. Không có thông báo hệ quả nào cho Quản lý → BUG-02 |
| K3: duyệt trên dữ liệu đã cũ | An ở K12 buổi 3 đang Vắng. Tạo đề nghị A và B cùng "→ Có mặt", rồi duyệt A. Tiếp theo tạo C và D cùng "→ Vắng", duyệt D, rồi duyệt C và B | Đề nghị trùng B được nhận khi A còn chờ. C được duyệt (201) dù "Trước" ghi Có mặt mà thực tế đã là Vắng. B cũng được duyệt (201) dù "Trước" đã sai. Máy chủ không so dữ liệu gốc → BUG-03 |

## 5. Phạm vi chưa phủ

- **Kiểm thử hồi quy** cho các bug trên chưa chạy được, vì chưa có bản sửa từ #6 (Khang) và #7 (Huy). Khi có commit sửa, chạy lại kịch bản và các ca giao diện tương ứng.
- **Bản Live** chưa được kiểm, lý do ở mục 1. Cần chạy lại TC-RB-01, TC-AU-04, TC-MK-08 trên Live sau khi #11 cập nhật bản triển khai.
- Các ca kiểm qua API chứng minh quy tắc ở máy chủ. Riêng phần hiển thị của TC-EN-05, TC-MK-06, TC-CL-06 trên giao diện chưa được chụp màn hình.
