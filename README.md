<div align="center">

<img src="./docs/assets/readme/harmony-logo.svg" width="76" height="76" alt="Harmony Logo" />

<h1>Harmony</h1>

<p><strong>Hệ thống Quản lý Trung tâm Đào tạo Âm nhạc</strong> — <em>Vận hành nhịp nhàng từ phòng đàn đến sổ sách.</em></p>

<p>Đồ án môn SE100 — Phương pháp Phát triển Phần mềm Hướng đối tượng · Khoa Công nghệ Phần mềm · UIT (ĐHQG TP.HCM)</p>

<p>
  <a href="https://harmony-music-center.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-harmony--music--center-7450D5?style=flat-square" alt="Live Demo" /></a>
  <a href="https://github.com/thqhuong/SE100-Talent-Center-Management/actions/workflows/starter.yml?query=branch%3Adevelop"><img src="https://github.com/thqhuong/SE100-Talent-Center-Management/actions/workflows/starter.yml/badge.svg?branch=develop" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Database-PostgreSQL_16_%C2%B7_30_Models_%C2%B7_18_Enums-334155?style=flat-square" alt="Database" />
  <img src="https://img.shields.io/badge/Tests-35_Unit_%2B_Docker_E2E-0F766E?style=flat-square" alt="Tests" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-475569?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React_18-1E1B4B?style=flat-square&logo=react&logoColor=white" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-334155?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Ant_Design_v5-7450D5?style=flat-square&logo=antdesign&logoColor=white" alt="Ant Design v5" />
  <img src="https://img.shields.io/badge/NestJS_11-1E1B4B?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 11" />
  <img src="https://img.shields.io/badge/Prisma_6-334155?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 6" />
  <img src="https://img.shields.io/badge/Docker-7450D5?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

<p>
  <a href="https://harmony-music-center.vercel.app">Trải nghiệm Live</a> ·
  <a href="#điểm-khác-biệt-cốt-lõi">Điểm khác biệt</a> ·
  <a href="#khám-phá-giao-diện">Giao diện</a> ·
  <a href="#kiến-trúc-hệ-thống">Kiến trúc</a> ·
  <a href="#khởi-chạy-nhanh">Khởi chạy nhanh</a> ·
  <a href="#kiểm-thử-và-chất-lượng">Kiểm thử</a> ·
  <a href="#nhóm-thực-hiện">Nhóm thực hiện</a>
</p>

<br />

<img src="./docs/assets/readme/01-landing-hero.png" alt="Giao diện trang chủ Harmony" width="100%" />

</div>

<br />

## Tổng quan sản phẩm

**Harmony** là nền tảng web quản lý trọn vòng đời đào tạo của một chi nhánh trung tâm âm nhạc (các bộ môn nhạc cụ Piano, Guitar, Trống, Organ, Violin và Thanh nhạc). Hệ thống vận hành đồng thời lớp học **Tại trung tâm (Onsite)** và **Trực tuyến (Online Meet/Zoom)** trên một nguồn dữ liệu duy nhất, phục vụ trực tiếp **4 vai trò đã đăng nhập** (*Quản lý, Giáo vụ, Giảng viên, Học viên*) cùng **Cổng công khai** giới thiệu chương trình và tiếp nhận nhu cầu tư vấn.

| 6 Phân hệ nghiệp vụ | 4 Vai trò + Cổng công khai | 30 Bảng · 18 Enums | 12 Tham số quản trị |
| :--- | :--- | :--- | :--- |
| Danh mục & tài nguyên, mở lớp & xếp lịch, ghi danh & học phí, điểm danh & tiến bộ, nghỉ & học bù, quản trị & đối soát. | Phân tách rõ quyền hạn trên cả giao diện lẫn máy chủ cho Quản lý, Giáo vụ, Giảng viên, Học viên và Khách. | Lược đồ PostgreSQL 16 chuẩn hóa trên Prisma 6, hỗ trợ giao dịch nguyên tử, khóa đồng thời và nhật ký truy vết. | Chính sách vận hành cấu hình linh hoạt theo 3 cơ chế hiệu lực, không gán cứng con số trong mã nguồn. |

## Điểm khác biệt cốt lõi

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Sức chứa theo thiết bị thật</strong><br />
      Phân biệt nhạc cụ cá nhân (<code>min(Trần lớp, Phòng, Đàn tốt)</code>) với Thanh nhạc (tính theo sức chứa người & hệ thống âm thanh chung, không lấy số micro làm trần học viên).
    </td>
    <td width="50%" valign="top">
      <strong>Ghi danh 1 chạm & Chống tranh chấp chỗ cuối</strong><br />
      Giao dịch nguyên tử kèm PostgreSQL Advisory Lock, khóa chống thu trùng (idempotency) và mã chuyển khoản duy nhất; khi hết chỗ cuối, tiền thực nhận tự rẽ nhánh sang <strong>Tiền chờ xử lý</strong>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Hồ sơ tiến bộ âm nhạc 3 mức định tính</strong><br />
      Ghi nhận theo ba mức <em>Chưa đánh giá · Đang luyện · Đạt</em> gắn với kỹ năng và bài luyện chuẩn; tổng hợp theo ngày buổi học thực tế và giữ lịch sử bất biến nối về ghi danh gốc.
    </td>
    <td width="50%" valign="top">
      <strong>Trợ lý học bù lọc 6 tiêu chí minh bạch</strong><br />
      Đối chiếu đồng thời bộ môn/cấp độ, chủ đề tương đương, hình thức học, chỗ trống & thiết bị tốt, lịch cá nhân và hạn 30 ngày; giải thích rõ lý do đạt hoặc loại từng ca đề xuất.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Phê duyệt sau chốt đối chiếu Trước – Sau</strong><br />
      Không cho phép ghi đè dữ liệu sau khi buổi học đã chốt; mọi đề nghị chỉnh sửa đi kèm bản so sánh Trước – Sau, phát hiện bản chụp cũ và xử lý dây chuyền quyền học bù.
    </td>
    <td width="50%" valign="top">
      <strong>Bảo vệ link Online & Harmony Copilot chuẩn RBAC</strong><br />
      Đường dẫn Meet/Zoom chỉ hiển thị cho đúng giảng viên và học viên có quyền tại buổi học; trợ lý <strong>Harmony Copilot</strong> tiền kiểm quyền phía máy chủ trước khi truy vấn (dữ liệu cục bộ + tùy chọn Gemini API).
    </td>
  </tr>
</table>

## Khám phá giao diện

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/02-manager-overview.png" alt="Không gian Quản lý" width="100%" />
      <br />
      <b>Không gian Quản lý</b><br />
      <sub>Tổng quan vận hành, việc cần xử lý &amp; chỉ số lớp / học viên / học phí</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/03-rooms-equipment.png" alt="Phòng đàn và Thiết bị" width="100%" />
      <br />
      <b>Phòng đàn &amp; Thiết bị</b><br />
      <sub>Sức chứa theo nhạc cụ dùng tốt &amp; trạng thái bảo trì</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/04-enroll-onetouch.png" alt="Ghi danh và Thu phí một chạm" width="100%" />
      <br />
      <b>Ghi danh &amp; Thu phí 1 chạm</b><br />
      <sub>Kiểm tra trực tiếp 5 điều kiện giữ chỗ trước khi xác nhận</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/05-attendance-progress.png" alt="Điểm danh và Tiến bộ ba mức" width="100%" />
      <br />
      <b>Điểm danh &amp; Tiến bộ 3 mức</b><br />
      <sub>Khóa đánh giá khi vắng, đánh giá định tính theo kỹ năng</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/06-makeup-assistant.png" alt="Trợ lý học bù sáu tiêu chí" width="100%" />
      <br />
      <b>Trợ lý học bù 6 tiêu chí</b><br />
      <sub>Xếp hạng phương án đề xuất &amp; minh bạch lý do từng buổi</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/readme/07-student-online.png" alt="Cổng Học viên và liên kết trực tuyến" width="100%" />
      <br />
      <b>Cổng Học viên</b><br />
      <sub>Lịch cá nhân, giáo trình &amp; bảo vệ link phòng học Meet/Zoom</sub>
    </td>
  </tr>
</table>

<details>
<summary><b>Xem thêm: Trung tâm Phê duyệt sửa sau chốt đối chiếu Trước – Sau</b></summary>
<br />
<p align="center">
  <img src="./docs/assets/readme/08-manager-approvals-diff.png" alt="Trung tâm Phê duyệt sửa sau chốt đối chiếu Trước – Sau" width="100%" />
  <br />
  <sub>So sánh trực quan trạng thái trước khi sửa và đề nghị thay đổi, kiểm tra bản chụp gốc và ghi nhận lý do duyệt/từ chối.</sub>
</p>
</details>

## Phân vai và Tham số quản trị

| Vai trò | Phạm vi truy cập | Nghiệp vụ tiêu biểu |
| :--- | :--- | :--- |
| **Quản lý** | Toàn hệ thống | Thiết lập chương trình, phòng đàn, 12 tham số, tài khoản; phê duyệt ngoại lệ & sửa sau chốt; báo cáo đối soát và nhật ký truy vết. |
| **Giáo vụ** | Vận hành học vụ & thu chi | Mở lớp, xếp lịch 24 buổi, đổi phòng/dạy thay; tư vấn, ghi danh thu phí 1 chạm, xử lý tiền chờ; báo nghỉ & điều phối Trợ lý học bù. |
| **Giảng viên** | Buổi học được phân công | Xem lịch dạy & giáo trình; điểm danh, đánh giá tiến bộ 3 mức, truy cập link Meet/Zoom của buổi dạy và gửi đề nghị sửa sau chốt. |
| **Học viên** | Dữ liệu cá nhân | Xem lịch học, giáo trình từng buổi, link Meet/Zoom hiệu lực, Hồ sơ tiến bộ âm nhạc, lịch sử học bù và biên nhận học phí của mình. |
| **Khách** | Cổng công khai | Khám phá các chương trình đang tuyển sinh và gửi yêu cầu tư vấn / đặt lịch dùng thử. |

<details>
<summary><b>Xem đầy đủ 12 tham số nghiệp vụ và 3 cơ chế hiệu lực</b></summary>
<br />

Hệ thống áp dụng 3 cơ chế hiệu lực rõ ràng để tránh sửa chính sách gây ảnh hưởng hồi tố: **Cam kết theo lớp / ghi danh** (chụp giá trị tại thời điểm tạo), **Điều kiện vận hành** (áp dụng từ ngày hiệu lực) và **Ngưỡng nhắc việc** (dùng khi quét cảnh báo).

| STT | Tên tham số | Phạm vi và đơn vị | Giá trị mặc định | Cơ chế hiệu lực |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Sĩ số tối đa mỗi lớp | Nhóm nhỏ / kèm 1:1 (học viên) | Nhóm: 5; 1:1: 1 | Cam kết theo lớp |
| 2 | Sĩ số tối thiểu mở lớp | Nhóm nhỏ / kèm 1:1 (học viên) | Nhóm: 2; 1:1: 1 | Cam kết theo lớp |
| 3 | Số buổi tiêu chuẩn một khóa | Toàn bộ chương trình (buổi) | 24 buổi | Cam kết theo lớp |
| 4 | Thời lượng mỗi buổi học | Toàn bộ chương trình (phút) | 60 phút | Cam kết theo lớp |
| 5 | Khoảng đệm sử dụng phòng | Phòng học trực tiếp (phút) | 10 phút | Điều kiện vận hành |
| 6 | Thời gian chuyển ca giảng viên | Lịch dạy giảng viên (phút) | 10 phút | Điều kiện vận hành |
| 7 | Khung giờ mở cửa trung tâm | Toàn chi nhánh (giờ trong ngày) | 08:00 – 21:00 | Điều kiện vận hành |
| 8 | Học phí mặc định trọn khóa | Nhóm nhỏ / kèm 1:1 (đồng) | 2.400.000 / 6.000.000 | Cam kết theo ghi danh |
| 9 | Ngưỡng báo nghỉ tối thiểu | Trước giờ bắt đầu buổi (giờ) | 24 giờ | Cam kết theo ghi danh |
| 10 | Thời hạn sử dụng quyền bù | Từ cuối buổi học gốc (ngày) | 30 ngày | Cam kết theo ghi danh |
| 11 | Ngưỡng nhắc quyền bù sắp hết hạn | Trước ngày hết hạn (ngày) | 7 ngày | Ngưỡng nhắc việc |
| 12 | Ngưỡng nhắc vắng liên tiếp | Buổi chính thức liên tiếp (buổi) | 3 buổi | Ngưỡng nhắc việc |

</details>

## Kiến trúc hệ thống

```mermaid
flowchart LR
  subgraph client["Tầng trình bày (Client SPA)"]
    web["React 18 · TypeScript\nAnt Design v5 · TanStack Query"]
  end

  subgraph api["Tầng ứng dụng (NestJS 11 Modular Monolith)"]
    auth["Auth & RBAC Guards\n(Session băm + Đổi mật khẩu lần đầu)"]
    modules["6 Phân hệ nghiệp vụ\n(Sức chứa · Lớp · Ghi danh · Tiến bộ · Học bù · Quản trị)"]
    copilot["Harmony Copilot\n(Tiền kiểm phân quyền phía máy chủ)"]
  end

  subgraph data["Tầng dữ liệu & Hạ tầng"]
    db[("PostgreSQL 16 + Prisma 6\n(30 Models · 18 Enums · Advisory Locks)")]
    gemini["Gemini API\n(Tùy chọn, tự dự phòng cục bộ)"]
    infra["Docker Compose / Vercel + Neon"]
  end

  web -->|"REST API / HTTPS"| auth
  auth --> modules
  auth --> copilot
  modules --> db
  copilot -->|"Chỉ đọc đúng quyền"| db
  copilot -.->|"Tùy chọn GEMINI_API_KEY"| gemini
  db --- infra
```

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, Ant Design v5, TanStack Query, React Router v6 |
| **Backend** | NestJS 11 (Modular Monolith) trên Node.js 22, TypeScript |
| **Database & ORM** | PostgreSQL 16, Prisma 6 (`30 models`, `18 enums`, Advisory Locks, AuditLog) |
| **Kiểm thử & CI** | Node test runner (`tsx --test`), Docker Compose E2E, GitHub Actions |
| **Triển khai** | Vercel + Neon PostgreSQL (trực tuyến HTTPS) & Docker Compose (cục bộ / self-host) |

```text
.
├── project/
│   ├── frontend/          # Giao diện React 18 + Ant Design v5 + calendar layout tests
│   └── backend/           # Máy chủ NestJS 11, Prisma 6 (schema/migrations/seed) & unit tests
├── docs/                  # Đề tài, đặc tả ERD, Screen Flow, kế hoạch & ảnh tài liệu
├── deploy/                # Hướng dẫn và cấu hình triển khai máy chủ dùng chung (nhánh develop)
└── .github/workflows/     # Pipeline CI kiểm tra kiểu dữ liệu, unit tests & Docker E2E sạch
```

## Khởi chạy nhanh

### Cách 1 — Trải nghiệm trực tuyến ngay

Mở **[harmony-music-center.vercel.app](https://harmony-music-center.vercel.app)** để dùng thử đầy đủ cổng công khai và cả 4 vai trò trên dữ liệu mẫu mà không cần cài đặt.

### Cách 2 — Chạy cục bộ bằng Docker (1 lệnh)

Yêu cầu: đã cài **Git** và **Docker Desktop** (Linux containers đang chạy).

```powershell
git clone --branch develop https://github.com/thqhuong/SE100-Talent-Center-Management.git se100
cd se100
docker compose up --build -d --wait
```

- Ứng dụng web: **`http://localhost:3000`**
- Kiểm tra sức khỏe API: **`http://localhost:3000/api/v1/health`**

### Tài khoản dùng thử

Tất cả tài khoản mẫu trên môi trường demo/phát triển dùng chung mật khẩu **`HarmonyDemo2026!`**:

| Vai trò | Email đăng nhập | Kịch bản thử nhanh |
| :--- | :--- | :--- |
| **Quản lý** | `manager@harmony.test` | Xem tổng quan vận hành, phòng đàn, 12 tham số, nhật ký và phê duyệt Trước – Sau. |
| **Giáo vụ** | `staff@harmony.test` | Mở lớp mới, ghi danh 1 chạm, xử lý tiền chờ và lọc Trợ lý học bù 6 tiêu chí. |
| **Giảng viên** | `teacher@harmony.test` | Điểm danh buổi dạy, đánh giá 3 mức tiến bộ (khóa khi vắng) và gửi đề nghị sửa sau chốt. |
| **Học viên An** | `an@harmony.test` | Học viên **tại trung tâm** (Onsite) — xem lịch học, giáo trình và Hồ sơ tiến bộ cá nhân. |
| **Học viên Bình** | `binh@harmony.test` | Học viên **trực tuyến** (Online) — kiểm chứng bảo vệ link Meet/Zoom và từ chối RBAC ở Copilot. |

<details>
<summary><b>Cấu hình nâng cao, Gemini Copilot và xử lý sự cố thường gặp</b></summary>
<br />

- **Bật chế độ Gemini cho Harmony Copilot *(tùy chọn)*:** đặt biến môi trường `GEMINI_API_KEY` (và tùy chọn `GEMINI_MODEL`, mặc định `gemini-3.5-flash-lite`). Khi không đặt khóa hoặc mất kết nối, Copilot tự động chuyển sang chế độ đọc dữ liệu trực tiếp cục bộ có tiền kiểm quyền.
- **Dừng, mở lại và gỡ container:**
  - Tạm dừng (giữ dữ liệu volume): `docker compose stop`
  - Mở lại nhanh: `docker compose up -d --wait`
  - Dừng và gỡ container (vẫn giữ volume `pgdata`): `docker compose down`
- **Cổng `3000` đang bận:** trên PowerShell chạy `$env:WEB_PORT='3002'`, chạy lại `docker compose up -d --wait` rồi mở `http://localhost:3002`.
- **Docker không kết nối được engine:** mở Docker Desktop, xác nhận chế độ Linux containers và thử `docker info`.
- **Dịch vụ chưa sẵn sàng:** kiểm tra bằng `docker compose ps -a` và `docker compose logs --tail=50 init api web`. Dịch vụ `init` kết thúc với mã `0` là bình thường (chạy migration và nạp dữ liệu mẫu).

</details>

## Kiểm thử và chất lượng

| Lớp kiểm chứng | Lệnh / Quy trình | Phạm vi xác minh |
| :--- | :--- | :--- |
| **Backend Unit Tests** | `npm --prefix project/backend run test:unit` | **35 tests** gồm 24 ca cho 4 dịch vụ lõi (`RoomCapacity`, `EnrollmentBilling`, `MusicProgress`, `MakeupAssistant`) và 11 ca cho `Harmony Copilot` (tiền kiểm quyền & tra cứu). |
| **Frontend Unit Tests** | `npm --prefix project/frontend run test:unit` | Kiểm thử bố cục lưới lịch tuần (`calendarLayout.test.mjs`) bảo đảm căn chỉnh thời gian và tránh chồng lấp. |
| **Clean Docker E2E & CI** | GitHub Actions (`.github/workflows/starter.yml`) | Dựng mới 3 bộ chứa từ CSDL rỗng, kiểm chứng cách ly quyền 4 vai trò, luồng ghi danh – điểm danh – học bù – phê duyệt và tính không trùng lặp khi khởi động lại. |
| **QA chức năng & CSDL** | Bộ 48 TCs + `pg_dump` / `pg_restore` | Đạt **45/48** ca kiểm thử thủ công qua 11 tình huống biên (tranh chấp chỗ cuối, chống thu trùng, sức chứa đàn hỏng...) và xác minh sao lưu – phục hồi PostgreSQL 16 nguyên vẹn. |

## Tài liệu đồ án

- **Đặc tả & Thiết kế:** [Phạm vi đề tài](./docs/DE_TAI.md) · [Đặc tả ERD](./docs/diagrams/DATABASE_ERD_SPECIFICATION.md) · [Screen Flow & Danh mục màn hình](./docs/diagrams/SCREEN_FLOW_AND_INVENTORY.md) · [Lược đồ Prisma](./project/backend/prisma/schema.prisma)
- **Kế hoạch & Học phần:** [Kế hoạch & phân công toàn đồ án](./docs/planning/2026-11-04/README.md) · [Đề cương môn SE100](./SE100.md)
- **Triển khai & Quy ước:** [Hướng dẫn triển khai máy chủ (GitHub)](https://github.com/thqhuong/SE100-Talent-Center-Management/blob/develop/deploy/README.md) · [Quy trình đóng góp](./CONTRIBUTING.md) · [Nhật ký thay đổi](./CHANGELOG.md) · [Chỉ dẫn AI Agent](./AGENTS.md) · [Giấy phép MIT](./LICENSE)

## Nhóm thực hiện

| MSSV | Họ và tên | Vai trò | Phần việc chính |
| :---: | :--- | :--- | :--- |
| `24520644` | **Trần Hữu Quốc Hướng** | Trưởng nhóm · UI & Backend | Kiến trúc dùng chung, xác thực/RBAC 4 vai trò, bảo vệ link online, phê duyệt, Harmony Copilot, CI/CD & triển khai. |
| `24520763` | **Nguyễn Tuấn Khang** | Thành viên · UI & Backend | Phòng đàn & thiết bị, mở lớp xếp lịch 24 buổi, kiểm tra sức chứa, ghi danh thu phí 1 chạm & tiền chờ xử lý. |
| `24520680` | **Nguyễn Lê Đức Huy** | Thành viên · UI & Backend | Chương trình & giáo trình, điểm danh, Hồ sơ tiến bộ 3 mức, báo nghỉ, Trợ lý học bù 6 tiêu chí & cổng học viên. |
| `23520355` | **Nguyễn Văn Hoàng** | Thành viên · Báo cáo & Kiểm thử | Thiết kế CSDL (Mục 3.1), đối chiếu 30 bảng Prisma, thiết kế lớp (Mục 3.3), dữ liệu mẫu & kiểm thử backup/restore. |
| `24521489` | **Dương Nguyễn Phú Quý** | Thành viên · Báo cáo & Kiểm thử | Phân tích hướng đối tượng Chương 2 (Use Case, Activity, Sequence, State) & thực thi bộ 48 test cases hồi quy. |
| `24520244` | **Đào Phúc Đại** | Thành viên · Báo cáo & Kiểm thử | Tổng hợp Báo cáo cuối kỳ 5 chương A4 dọc (Ch.1, 3.2, 3.4, Ch.4, Ch.5), hướng dẫn sử dụng & kiểm thử độc lập E2E. |

---

<div align="center">
  <sub>Đồ án môn học <b>SE100 — Phương pháp Phát triển Phần mềm Hướng đối tượng</b> · Trường Đại học Công nghệ Thông tin (UIT – ĐHQG TP.HCM)<br />Phát hành theo <a href="./LICENSE">Giấy phép MIT</a> · © 2026 Harmony Team</sub>
</div>
