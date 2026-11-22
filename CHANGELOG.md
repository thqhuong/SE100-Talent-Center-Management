# Changelog — SE100 Talent Center Management

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [Unreleased]

### Added
- URL-synchronized filter state (`subject`, `mode`, `type`), program open-class schedule table, and direct consultation jump CTA on the public catalogue (`/`).
- Student portal multi-session upcoming list (`upcomingSessions`) with direct `"Vào lớp"` quick action above KPI strip.
- Search input and status segmented filter (`Tất cả`, `Đã ghi danh`, `Tiền chờ xử lý`) on the Billing & Receipts page.
- Expandable collapse toggle (`aria-expanded`) separating eligible vs ineligible makeup candidates in `/app/makeup`.
- Centralized theme palette module (`theme/palette.ts`), semantic spacing/danger/rose/scrim tokens (`tokens.css`), and Vietnamese UI status/audit enum helpers (`UiPrimitives.tsx`).
- Accessible mobile navigation drawer dialog (close button, `Escape` handling, scroll lock), skip link, and responsive card-row tables (`.hm-table-responsive`) under `<= 768px`.

### Changed
- Scoped backend dashboard approvals and financial indicators strictly by role (`TEACHER` excluded from other teachers' approvals and held funds; confirmed enrolled tuition isolated from unallocated funds).
- Compacted desktop sidebar geometry so all 16 Manager routes fit within `900px` viewport height without scroll clipping.
- Tightened mobile bottom navigation bar breakpoint to `<= 640px` with `12px` labels, explicit role routes, and `>= 44px` mobile tap targets.
- Unified Figma/SVG logo mark & studio piano illustration geometry (`<clipPath>`, accurate black-key placement), high-contrast WCAG AA white-on-purple text (`--brand-sub-on-solid: #F5F1FE`), and React Router v7 future flags.
- Updated repository initialization baseline with GitFlow branch structure and Dev Company standards.

### Fixed
- Filtered public catalogue programs cleanly by class type (`GROUP` vs `ONE_ON_ONE`) and displayed `6.000.000 ₫` for dedicated 1:1 programs (`PIANO-11`).
- Prevented mobile horizontal overflow (`375px`) on `/` filter groups and `/app/my-schedule` table action buttons (`"Vào lớp"`).
- Fixed role-gated dead/403 navigation links (Staff schedule rows -> `/app/schedule`, Staff `/app/approvals`, Teacher non-interactive room tiles & `/app/tasks` link).
- Wired `htmlFor`/`id`/`aria-label`, `aria-pressed`, locked attendance disabled states, query error retries, and mutation error banners across all screens.

---

## [0.1.0-dot1] - 2026-10-14

### Added
- Báo cáo tiến độ Đợt 1: Khảo sát hiện trạng, bài toán, phạm vi nghiệp vụ và đặc tả yêu cầu (SRS).
- Sơ đồ phân tích Use Case tổng quát và kịch bản nghiệp vụ mở lớp, ghi danh, thu phí, điểm danh.
- Bộ từ điển nghiệp vụ và bảng ma trận truy vết yêu cầu (FR/NFR/Business Rules).
