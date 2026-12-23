# Chương 2. Phân tích hệ thống — Bản thảo

> **Người phụ trách:** Dương Nguyễn Phú Quý (24521489) · Issue #9 (đã gộp #3), chuẩn bị cho #12
> **Cập nhật:** 05/12/2026 · **Trạng thái:** Bản thảo chờ nhóm rà soát, chưa ghép vào Word Master.

## 1. Nguồn đối chiếu

| Nguồn | Dùng để |
| --- | --- |
| [Khung báo cáo cuối kỳ](../report_dot2_skeleton.md) | Cấu trúc mục 2.1–2.5, mã UC-02 đến UC-05 |
| Mã nguồn nhánh `develop` (commit `1fbf7cf`, 05/12/2026) | API, vai trò được phép, trạng thái (`enum`), thứ tự xử lý trong máy chủ, mã lỗi, tên Controller/Service |
| [Sơ đồ liên kết màn hình](../../../diagrams/SCREEN_FLOW_AND_INVENTORY.md) | Mã màn hình `SC-01` → `SC-28` |
| [Đặc tả ERD](../../../diagrams/DATABASE_ERD_SPECIFICATION.md) | Tên bảng và quan hệ |
| Báo cáo tiến độ đợt 1 bản v7 (18 trang) | Đối tượng nghiệp vụ, 12 tham số, 6 tiêu chí Trợ lý học bù |
| Bộ kịch bản demo đợt 2 (28 ảnh chụp, 30/11/2026) | Nhãn nút, dữ liệu mẫu, hành vi trên giao diện |
| Phiếu góp ý báo cáo lần 2 (5 góp ý của nhóm 4, 6, 7, 15) | Luồng ngoại lệ và ca kiểm thử bổ sung |

**Nguyên tắc:** khi đợt 2 khác đợt 1, chương này theo **đợt 2**. Khi mã nguồn khác quyết định nghiệp vụ nhóm đã chốt, đặc tả giữ quyết định và ghi rõ ở ô "Khác biệt với bản cài đặt" của mục liên quan.

## 2. Danh mục Use Case trọng tâm

| Mục | Mã | Use Case | Tác nhân chính | Phân hệ | Tệp |
| --- | --- | --- | --- | --- | --- |
| 2.1 | — | Sơ đồ Use Case tổng quát và phân quyền 4 vai trò | — | — | [2.1](./2.1_usecase_va_phan_quyen.md) |
| 2.2 | UC-02 | Mở lớp và xếp lịch | Giáo vụ | 2. Mở lớp & xếp lịch | [2.2](./2.2_UC02_mo_lop_xep_lich.md) |
| 2.3 | UC-03 | Ghi danh, lập phiếu thu học phí và cấp tài khoản | Giáo vụ | 3. Tiếp nhận, ghi danh & học phí | [2.3](./2.3_UC03_ghi_danh_thu_phi.md) |
| 2.4 | UC-04 | Điểm danh và đánh giá tiến bộ (gồm Học viên xem giáo trình, vào lớp trực tuyến) | Giảng viên | 4. Giáo trình, buổi học & tiến bộ | [2.4](./2.4_UC04_diem_danh_tien_bo.md) |
| 2.5 | UC-05 | Xét quyền học bù và Trợ lý học bù 6 tiêu chí | Giáo vụ | 5. Báo nghỉ & Trợ lý học bù | [2.5](./2.5_UC05_tro_ly_hoc_bu.md) |
| 2.6 | UC-06 | Phê duyệt ngoại lệ và sửa sau chốt (đặc tả bổ sung, ngoài khung) | Quản lý | 6. Quản trị & theo dõi | [2.6](./2.6_UC06_phe_duyet.md) |
| Phụ lục | — | Bộ ca kiểm thử chức năng | — | — | [functional_test_cases.md](../../../testing/functional_test_cases.md) |

UC-01 (Đăng nhập, đổi mật khẩu lần đầu) chỉ có trong sơ đồ tổng quát, không đặc tả chi tiết. Các Use Case nối thành chuỗi nghiệp vụ lõi: mở lớp → ghi danh → học và điểm danh → nghỉ và học bù → duyệt ngoại lệ.

## 3. Điểm điều chỉnh so với đợt 1

| # | Đợt 1 (v7) | Đợt 2 (chương này) | Căn cứ |
| --- | --- | --- | --- |
| Đ1 | 3 vai trò nội bộ; cổng Học viên/phụ huynh ngoài phạm vi | **4 vai trò**: thêm Học viên đăng nhập xem lịch, giáo trình, tiến bộ, biên nhận, học bù; thêm Khách truy cập ở trang công khai | Khung báo cáo cuối kỳ, màn hình `/app/my-*` |
| Đ2 | Chỉ học tại trung tâm | Lớp **trực tuyến** (Meet/Zoom); link lớp chỉ trả cho người có quyền | `GET /me/sessions/:id/meeting-link` |
| Đ3 | Được đổi lịch bù nếu báo trước đủ ngưỡng, nhả lịch cũ, giữ hạn | **Mỗi quyền bù chỉ xếp lịch 1 lần**, không hủy để chọn lại; vắng buổi bù thì mất lượt (`NO_SHOW`). Chỉ khi trung tâm hoãn buổi thì quyền trở lại Chờ xếp lịch | Trả lời góp ý nhóm 6; nhóm chốt 04/12/2026. **Mã nguồn còn `release-booking`, cần gỡ** (mục 2.5.2) |
| Đ4 | Mức tiến bộ: Chưa đánh giá – Đang luyện – Đạt | Giữ nguyên 3 mức; mã `NOT_ASSESSED` / `PRACTICING` / `ACHIEVED` | `SkillProgressLevel` trong `schema.prisma` |

## 4. Khác biệt giữa đặc tả và mã nguồn cần nhóm sản phẩm xử lý

| # | Nội dung | Mục | Người nhận đề xuất |
| --- | --- | --- | --- |
| K1 | API `POST /makeup-rights/:id/release-booking` và nút **Hủy lịch học bù** cho phép đổi lịch bù, trái Đ3 | 2.5.2 | Huy |
| K2 | Duyệt sửa Có mặt → Vắng chưa loại đánh giá của buổi và chưa xét cấp quyền bù | 2.6.1 | Huy |
| K3 | Phê duyệt chưa kiểm tra dữ liệu gốc có bị đổi sau lúc gửi đề nghị | 2.6.1 | Hướng |

## 5. Quy ước sơ đồ

- Viết bằng Mermaid theo AGENTS.md: Use Case dùng `flowchart`, Activity dùng `flowchart TD`, Sequence dùng `sequenceDiagram`, trạng thái dùng `stateDiagram-v2`.
- Activity: hình thoi là điểm quyết định; nút đôi `(( ))` là bắt đầu/kết thúc; nhánh lỗi tô đỏ nhạt, nhánh cần chú ý tô vàng.
- Sequence: giao diện ghi mã màn hình `SC-xx`; `API` là Controller NestJS với đường dẫn `/api/v1/...`; `Service` là lớp nghiệp vụ trong mã nguồn; `DB` là PostgreSQL.
- Mã lỗi theo mã nguồn: phần lớn lỗi nghiệp vụ trả `400`, sai vai trò hoặc không thuộc phạm vi trả `403`, xung đột dữ liệu đồng thời trả `409`.
