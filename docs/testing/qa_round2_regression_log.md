# Nhật ký kiểm thử hồi quy — Vòng 2 (issue #12)

> Người chạy: Dương Nguyễn Phú Quý · Ngày chạy: 20/12/2026 · Đối chiếu với [Bug Log vòng 1](./qa_round1_bug_log.md) và [nhật ký vòng 1](./qa_round1_execution_log.md).

## 1. Môi trường và phạm vi

| Mục | Giá trị |
| --- | --- |
| Mã nguồn | `develop` tại `f1c43d8`: đã gộp PR #20 (ghi danh, tiền chờ, phê duyệt), #21 (xem trước lịch, theo dõi học bù), #22 (điều hướng Quản lý) |
| Chưa gộp | Ngày 20/12, PR #17 (Khang, issue #6) và PR #18 (Huy, issue #7) vẫn mở. Mục 5 đối chiếu riêng sau khi gộp |
| Cách dựng | Docker Compose trên máy cá nhân với dữ liệu mẫu sạch |
| Công cụ | [Kịch bản tại thời điểm gửi PR](https://github.com/thqhuong/SE100-Talent-Center-Management/blob/2b7712f8333adc7da6e3b6834c0408c5550532f2/scripts/qa/round1-api.mjs) và trình duyệt cho các lỗi giao diện |
| Bằng chứng | [Kết quả API gốc ngày 20/12](./evidence/qa-round2/api-results.json) |
| Bản Live | Vẫn phục vụ `assets/index-7jMKprD7.js`, giống ngày 10/12 → chưa kiểm trên Live (ENV-01) |

Dữ liệu mẫu sinh buổi học theo ngày chạy. Vòng 1 dùng các ngày cố định trong tháng 12 nên TC-MK-07 có thể báo “Thời gian buổi bù riêng phải ở tương lai.” Vòng 2 tính ngày tạo buổi theo ngày chạy để tránh lỗi này.

## 2. Kết quả 48 ca do người chạy ghi nhận

| Kết quả | Vòng 1 (10/12) | Vòng 2 (20/12) |
| --- | ---: | ---: |
| Ca API PASS | 42 | 42 |
| Ca API FAIL | 1 (TC-MK-08) | 1 (TC-MK-08) |
| Ca giao diện PASS | 2 | 3 |
| Ca giao diện FAIL | 3 (TC-MK-05, TC-AP-04, TC-EN-09) | 2 (TC-MK-05, TC-EN-09) |
| **Tổng PASS / 48** | **44** | **45** |

Tệp JSON ngày 20/12 ghi 42 PASS, 2 FAIL và 1 INFO. Trong đó chỉ 43 dòng có mã `TC-*` thuộc bộ 48 ca. Hai dòng bổ sung là `K3-check` (FAIL) và `K2-check` (INFO). TC-AP-04 chuyển từ FAIL sang PASS sau khi sửa nhãn ở màn Phê duyệt.

Lượt chạy này chưa xác minh được tên của 5 tài khoản trong TC-AU-01 vì kịch bản ghi `undefined`. Ở TC-MK-06, Khôi đã bị loại trước khi tranh chỗ với An. Nhật ký cũng thiếu quan sát trực tiếp cho TC-RB-01 và TC-AT-08. Mục 5 ghi nhận kết quả kiểm tra lại các điểm này.

## 3. Trạng thái từng lỗi

| Mã | Vòng 2 | Cách kiểm | Kết quả thực tế |
| --- | --- | --- | --- |
| BUG-01 (K1) | **Còn lỗi** | API, TC-MK-08 | `release-booking` vẫn trả 201 "Đã hủy lịch học bù…", quyền về PENDING_SLOT |
| BUG-02 (K2) | **Còn lỗi** | API, `K2-check` | Duyệt Có mặt → Vắng: 201, `effectSummary` rỗng, 2 đánh giá của buổi vẫn còn |
| BUG-03 (K3) | **Sửa một phần** | API, `K3-check` | Đã sửa: duyệt đề nghị có "Trước" đã cũ bị chặn: 409 "Điểm danh đã thay đổi. Hãy kiểm tra lại đề nghị.". Còn lỗi: vẫn nhận đề nghị trùng khi đề nghị trước cho cùng ô điểm danh còn chờ (B trùng A, D trùng C đều 201). Đề nghị cũ bị chặn vẫn nằm ở tab Chờ duyệt, Quản lý phải tự bấm Từ chối. PR #18 có nêu "chặn gửi trùng yêu cầu PENDING" nhưng chưa gộp |
| BUG-04 | **Còn lỗi** | UI | Lý do loại nay bị ẩn sau nút "▸ Xem điều kiện và lý do". Phải bấm mới thấy, càng xa yêu cầu "lý do nằm cạnh tên buổi" |
| BUG-05 | **Đã sửa** | UI | Khung Trước/Sau hiện "Học viên · …", "Mức đánh giá · Đạt", "Trạng thái · Đang tuyển sinh"; tab Lịch sử không còn tên trường tiếng Anh |
| BUG-06 | **Còn lỗi** | UI | Bản in PT-2026-0906 thiếu lịch cam kết. Lượt này dùng phiếu khác với PT-2026-0903 do TC-EN-01 tạo |
| BUG-07 | **Còn lỗi** | Mã nguồn | `printDocument.ts:224` vẫn in thẳng `enrollment.status`; tệp không đổi từ vòng 1 |
| BUG-08 | **Còn lỗi** | UI | Dòng của Lý Bảo Trâm vẫn hiện `NO_SHOW` |
| BUG-09 | **Còn lỗi** | UI | Đăng nhập rồi mở `/app` vẫn báo "Không tìm thấy trang" |
| ENV-01 | **Còn** | HTTP | Bản Live vẫn là `index-7jMKprD7.js` |

## 4. Kế hoạch tại ngày 20/12

- **Huy (#7):** BUG-01, BUG-02, BUG-04, BUG-07, BUG-08, và phần chặn đề nghị trùng của BUG-03. Khi PR #18 gộp vào `develop`, chạy lại `node scripts/qa/round1-api.mjs` và các ca TC-MK-05, TC-MK-08.
- **Khang (#6):** BUG-06. PR #17 chưa có phần in phiếu thu, theo mục "Not covered" của PR.
- **Hướng (#11):** triển khai lại bản Live từ `develop` (ENV-01) và xử lý BUG-09. Sau đó QA chạy TC-RB-01, TC-AU-04, TC-MK-08 trên Live.

## 5. Đối chiếu khi rà soát PR #25 ngày 27/12/2026

Codex chạy [kịch bản đã sửa](../../scripts/qa/round1-api.mjs) và kiểm tra giao diện bằng Chromium 151 trên hai môi trường Docker có dữ liệu mẫu độc lập. Cả `f1c43d8` và `4ea5906` đều đạt **42/43 ca API và 3/5 ca giao diện**. Ba ca còn lỗi là TC-MK-08 (vẫn hủy được lịch bù), TC-MK-05 (lý do loại bị ẩn) và TC-EN-09 (phiếu thu thiếu lịch cam kết). Xem [kết quả theo từng mã trên 4ea5906](./functional_test_cases.md#5-nhật-ký-thực-thi-issue-12).

| Phép kiểm | Kết quả đối chiếu |
| --- | --- |
| TC-AU-01 và TC-RB-01 | Đọc `user.name` và kiểm tra họ tên, vai trò của 5 tài khoản trên giao diện. Menu của Nam có 9 mục và ẩn đủ 6 mục tài chính, quản trị |
| TC-MK-06 | Tạo quyền bù chủ đề T02 cho Bình ở một lớp riêng. An và Bình đều đạt 6 tiêu chí trước khi hai phiên Giáo vụ xác nhận chỗ cuối ở K15 buổi 2. Một bên nhận 201, bên kia nhận 409 vì hết chỗ. Sĩ số dừng ở 5/5 |
| TC-AT-08 và TC-EN-09 | Mở cửa sổ in thật của An ở K12 và phiếu do TC-EN-01 tạo (PT-2026-0904). Bản in tiến bộ có kỹ năng, mức hiện tại và lịch sử. Nhãn `ACTIVE` ở bản cũ thành “Đang học” trên `4ea5906` (BUG-07). Phiếu thu vẫn thiếu lịch |
| K2-check | Cả hai bản duyệt đổi Có mặt sang Vắng với mã 201. Phần tóm tắt hệ quả trống và 2 đánh giá vẫn còn trên danh sách điểm danh |
| K3-check | Gửi B khi A còn chờ. Bản `f1c43d8` nhận B (201), bản `4ea5906` chặn B ngay khi gửi (400) |
| K3-stale | Trên `f1c43d8`, duyệt A rồi duyệt B bị chặn (409). Với dữ liệu sạch trên `4ea5906`, B không được tạo nên kịch bản ghi BLOCKED. Khi nâng bản cũ lên `4ea5906` và giữ B đang chờ, máy chủ trả 409 “Điểm danh đã thay đổi”, giữ điểm danh Có mặt và B ở trạng thái PENDING |

Sau khi nhóm gộp các PR #25–#30, Codex chạy lại trên `develop@fa18a18` lúc 20 giờ 07 ngày 27/12. Kết quả vẫn là 45/48 với cùng ba ca lỗi. Trong lần chạy này An nhận chỗ cuối, Bình nhận 409. Dù thứ tự phản hồi thay đổi, sĩ số vẫn là 5/5.

K2 và K3 là các phép kiểm bổ sung ngoài 48 ca. Lượt đối chiếu chỉ dùng Docker local. Việc kiểm tra sau khi triển khai Live vẫn thuộc [issue #12](https://github.com/thqhuong/SE100-Talent-Center-Management/issues/12).

Để chạy lại phần API, chọn tên dự án Compose mới và cổng còn trống. Kịch bản tạo ghi danh, phiếu thu và dữ liệu điểm danh trong môi trường thử.

```powershell
$env:WEB_PORT = '33257'
$env:QA_URL = "http://127.0.0.1:$env:WEB_PORT"
$env:QA_ORIGIN = "http://localhost:$env:WEB_PORT"
$project = 'harmony-qa-' + (Get-Date -Format 'yyyyMMddHHmmss')
docker compose -p $project up --build -d --wait
if ($LASTEXITCODE -eq 0) {
    node scripts/qa/round1-api.mjs "$project.json"
}
```

Dùng `docker compose -p $project down` sau khi đối chiếu giao diện. Tham số `-v` sẽ xóa cả dữ liệu của dự án thử đó.
