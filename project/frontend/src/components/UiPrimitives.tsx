import type { ReactNode } from 'react';
import { App as AntApp } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../theme/ThemeContext';
import { ArrowLeftIcon, MoonIcon, PianoWatermark, SunIcon } from './Icons';

export type Tone = 'brand' | 'mint' | 'peach' | 'cream' | 'coral' | 'rose' | 'neutral';
export type SolidKpiTone = 'brand' | 'mint' | 'peach' | 'indigo';

export const roleNames: Record<string, string> = {
  MANAGER: 'Quản lý',
  ACADEMIC_STAFF: 'Giáo vụ',
  TEACHER: 'Giảng viên',
  STUDENT: 'Học viên',
};

export function modeLabel(mode: string) {
  if (mode === 'ONLINE') return 'Trực tuyến';
  if (mode === 'ONSITE') return 'Tại trung tâm';
  return mode;
}

export function classTypeLabel(t: string) {
  return t === 'ONE_ON_ONE' ? 'Kèm 1:1' : 'Nhóm nhỏ';
}

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export function classStatusMeta(status?: string): StatusMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'ENROLLING':
      return { label: 'Đang tuyển sinh', tone: 'brand' };
    case 'ONGOING':
      return { label: 'Đang học', tone: 'mint' };
    case 'PREPARING':
      return { label: 'Chờ duyệt mở', tone: 'cream' };
    case 'COMPLETED':
      return { label: 'Hoàn thành', tone: 'neutral' };
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'coral' };
    default:
      return { label: status ?? '—', tone: 'neutral' };
  }
}

export function consultationStatusMeta(status?: string): StatusMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'CONSULTING':
      return { label: 'Đang tư vấn', tone: 'peach' };
    case 'ENROLLED':
      return { label: 'Đã ghi danh', tone: 'mint' };
    case 'CLOSED':
      return { label: 'Đã đóng', tone: 'neutral' };
    default:
      return { label: status ?? '—', tone: 'neutral' };
  }
}

export function waitlistStatusMeta(status?: string): StatusMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'WAITING':
      return { label: 'Đang chờ chỗ', tone: 'cream' };
    case 'NOTIFIED':
      return { label: 'Đã báo mở lớp', tone: 'brand' };
    case 'ENROLLED':
      return { label: 'Đã ghi danh', tone: 'mint' };
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'neutral' };
    default:
      return { label: status ?? '—', tone: 'neutral' };
  }
}

export function pendingFundStatusMeta(status?: string): StatusMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'PENDING':
      return { label: 'Chờ xử lý', tone: 'peach' };
    case 'ALLOCATED':
      return { label: 'Đã phân bổ', tone: 'mint' };
    case 'REFUNDED':
      return { label: 'Đã hoàn trả', tone: 'neutral' };
    default:
      return { label: status ?? '—', tone: 'neutral' };
  }
}

export function makeupStatusMeta(status?: string): StatusMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'PENDING_SLOT':
      return { label: 'Chờ xếp lịch', tone: 'peach' };
    case 'SCHEDULED':
      return { label: 'Đã xếp lịch bù', tone: 'mint' };
    case 'USED':
      return { label: 'Đã học bù', tone: 'mint' };
    case 'EXPIRED':
      return { label: 'Đã hết hạn', tone: 'neutral' };
    case 'REVOKED':
      return { label: 'Đã thu hồi', tone: 'coral' };
    default:
      return { label: status ?? '—', tone: 'neutral' };
  }
}

const APPROVAL_TYPE_LABELS: Record<string, string> = {
  POST_LOCK_ATTENDANCE_EDIT: 'Đề nghị sửa điểm danh sau chốt',
  POST_LOCK_ASSESSMENT_EDIT: 'Đề nghị sửa đánh giá tiến bộ sau chốt',
  PENDING_FUND_REFUND: 'Đề nghị hoàn trả tiền chờ xử lý',
  UNDER_MIN_CAPACITY_CLASS: 'Đề nghị mở lớp dưới sĩ số tối thiểu',
  LATE_LEAVE_MAKEUP_EXCEPTION: 'Đề nghị duyệt ngoại lệ báo nghỉ muộn',
  MAKEUP_EXPIRY_EXTENSION: 'Đề nghị gia hạn quyền học bù',
};

export function approvalTypeLabel(kind?: string): string {
  const key = (kind ?? '').toUpperCase();
  return APPROVAL_TYPE_LABELS[key] ?? (kind || 'Yêu cầu phê duyệt');
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  SEED_INITIALIZE: 'Khởi tạo dữ liệu',
  LOCK_SESSION: 'Chốt sổ buổi học',
  LOCK_ATTENDANCE_AND_ASSESSMENTS: 'Chốt điểm danh & tiến bộ',
  REQUEST_POST_LOCK_EDIT: 'Trình sửa sau chốt',
  CREATE_PROGRAM: 'Thêm chương trình',
  ADD_PROGRAM_TOPIC: 'Thêm chủ đề giáo trình',
  ADD_SKILL_REFERENCE: 'Thêm kỹ năng tham chiếu',
  UPDATE_SKILL_REFERENCE: 'Cập nhật kỹ năng tham chiếu',
  DELETE_SKILL_REFERENCE: 'Xóa / ẩn kỹ năng tham chiếu',
  RESTORE_SKILL_REFERENCE: 'Khôi phục kỹ năng tham chiếu',
  CREATE_ROOM: 'Thêm phòng đàn mới',
  ADD_ROOM_EQUIPMENT: 'Thêm thiết bị phòng đàn',
  UPDATE_ROOM: 'Cập nhật phòng đàn',
  UPDATE_ROOM_EQUIPMENT: 'Cập nhật thiết bị',
  CREATE_CLASS: 'Mở lớp & sinh lịch',
  UPDATE_CLASS: 'Cập nhật thông tin lớp học',
  CANCEL_CLASS: 'Hủy lớp học',
  DELETE_CLASS: 'Xóa lớp chưa ghi danh',
  ADJUST_SESSION: 'Điều chỉnh buổi học',
  POSTPONE_REPLACE_SESSION: 'Hoãn & bù buổi học',
  CREATE_STUDENT: 'Tạo hồ sơ học viên',
  UPDATE_STUDENT: 'Cập nhật hồ sơ học viên',
  ADD_WAITLIST: 'Thêm danh sách chờ',
  ENROLLMENT_TO_PENDING_FUND: 'Chuyển tiền chờ xử lý',
  CONFIRM_ENROLLMENT_AND_RECEIPT: 'Ghi danh & thu học phí',
  ALLOCATE_PENDING_FUND: 'Phân bổ tiền chờ',
  REQUEST_PENDING_FUND_REFUND: 'Trình duyệt hoàn tiền chờ',
  UPDATE_PARAMETER: 'Cập nhật tham số',
  UPDATE_ACTION_TASK: 'Cập nhật nhắc việc',
  APPROVAL_APPROVED: 'Phê duyệt yêu cầu',
  APPROVAL_REJECTED: 'Từ chối yêu cầu',
  CREATE_STAFF_ACCOUNT: 'Cấp tài khoản nhân sự',
  PROVISION_STUDENT_ACCOUNT: 'Cấp tài khoản học viên',
  TOGGLE_ACCOUNT_STATUS: 'Đổi trạng thái tài khoản',
  CHANGE_PASSWORD: 'Đổi mật khẩu tài khoản',
  RECORD_LEAVE_REQUEST: 'Tiếp nhận báo nghỉ',
  REQUEST_LATE_LEAVE_EXCEPTION: 'Trình ngoại lệ báo nghỉ muộn',
  REQUEST_MAKEUP_EXPIRY_EXTENSION: 'Trình gia hạn quyền bù',
  CONFIRM_MAKEUP_BOOKING: 'Xếp lịch học bù',
  RELEASE_MAKEUP_BOOKING: 'Hủy lịch học bù',
  CREATE_PRIVATE_MAKEUP_SESSION: 'Tạo buổi bù 1:1',
};

export function auditActionLabel(action?: string): string {
  const key = (action ?? '').toUpperCase();
  return AUDIT_ACTION_LABELS[key] ?? (action || 'Thao tác hệ thống');
}

export function subjectColorVar(code?: string): string {
  switch ((code ?? '').toUpperCase()) {
    case 'PIANO':
      return 'var(--subj-piano)';
    case 'VOCAL':
      return 'var(--subj-vocal)';
    case 'GUITAR':
      return 'var(--subj-guitar)';
    case 'VIOLIN':
      return 'var(--subj-violin)';
    case 'DRUMS':
      return 'var(--subj-drums)';
    default:
      return 'var(--brand)';
  }
}

export function subjectTone(code?: string): Tone {
  switch ((code ?? '').toUpperCase()) {
    case 'PIANO':
      return 'brand';
    case 'VOCAL':
      return 'mint';
    case 'GUITAR':
      return 'peach';
    case 'VIOLIN':
      return 'rose';
    case 'DRUMS':
      return 'cream';
    default:
      return 'neutral';
  }
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

const tz = 'Asia/Ho_Chi_Minh';
const clockFmt = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: tz });
const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: tz });
const weekdayDateFmt = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: tz });
const fullDateTimeFmt = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: tz,
});

export function formatClock(iso: string | Date): string {
  return clockFmt.format(new Date(iso));
}

export function formatDateVi(iso: string | Date): string {
  return dateFmt.format(new Date(iso));
}

export function formatWeekdayDate(iso: string | Date): string {
  return weekdayDateFmt.format(new Date(iso));
}

export function formatDateTimeVi(iso: string | Date): string {
  return fullDateTimeFmt.format(new Date(iso));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="hm-page-header">
      <div className="hm-page-header-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="hm-page-actions">{actions}</div>}
    </div>
  );
}

export function BackButton({
  fallbackTo = '/app/overview',
  label = 'Quay lại',
}: {
  fallbackTo?: string;
  label?: string;
}) {
  const navigate = useNavigate();
  function handleBack() {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }
  return (
    <div className="hm-back-bar">
      <button type="button" className="hm-back-btn" onClick={handleBack}>
        <ArrowLeftIcon size={16} />
        <span>{label}</span>
      </button>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  unit,
  hint,
  icon,
  variant = 'clean',
  tone = 'brand',
  solidTone = 'brand',
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint: string;
  icon: ReactNode;
  variant?: 'hero' | 'solid' | 'clean';
  tone?: Tone;
  solidTone?: SolidKpiTone;
}) {
  if (variant === 'hero' || variant === 'solid') {
    const resolvedSolidTone: SolidKpiTone =
      variant === 'hero'
        ? 'brand'
        : solidTone;
    return (
      <div className={`hm-kpi hm-kpi-solid tone-${resolvedSolidTone}`}>
        <div className="hm-kpi-top">
          <span>{label}</span>
          <span className="hm-kpi-solid-icon">{icon}</span>
        </div>
        <div className="hm-kpi-val">
          <strong>{value}</strong>
          {unit && <span>{unit}</span>}
        </div>
        <div className="hm-kpi-foot">
          <p>{hint}</p>
          <PianoWatermark className="hm-kpi-watermark" />
        </div>
      </div>
    );
  }
  return (
    <div className="hm-kpi hm-kpi-clean">
      <div className="hm-kpi-top">
        <span>{label}</span>
        <span className={`hm-icon-tile tone-${tone}`}>{icon}</span>
      </div>
      <div className="hm-kpi-val">
        <strong>{value}</strong>
        {unit && <span>{unit}</span>}
      </div>
      <div className="hm-kpi-foot">
        <p>{hint}</p>
      </div>
    </div>
  );
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';
  return (
    <button
      type="button"
      className={`hm-theme-toggle ${compact ? 'compact' : ''}`}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      {isDark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
      {!compact && <span>{isDark ? 'Giao diện sáng' : 'Giao diện tối'}</span>}
    </button>
  );
}

export function InlineSkeleton({ width = '100%', height = 14 }: { width?: string | number; height?: number }) {
  return <span className="hm-skel" aria-hidden="true" style={{ width, height }} />;
}

export function TableCardSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="hm-skel-stack" role="status" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="hm-skel-row">
          <span className="hm-skel hm-skel-line w-75" />
          <span className="hm-skel hm-skel-line w-60" />
          <span className="hm-skel hm-skel-line w-75" />
          <span className="hm-skel hm-skel-line w-45" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="hm-auto-cards-grid" role="status" aria-label="Đang tải danh sách">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="hm-skel-card">
          <span className="hm-skel hm-skel-line w-30" />
          <span className="hm-skel hm-skel-line lg w-75" />
          <span className="hm-skel hm-skel-line" />
          <span className="hm-skel hm-skel-block" style={{ height: 56 }} />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="hm-skel-stack" role="status" aria-label="Đang tải tổng quan">
      <div className="hm-skel-card">
        <span className="hm-skel hm-skel-line lg w-45" />
        <span className="hm-skel hm-skel-line w-60" />
      </div>
      <div className="hm-skel-kpi-grid">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="hm-skel-card" style={{ minHeight: 120 }}>
            <span className="hm-skel hm-skel-line w-60" />
            <span className="hm-skel hm-skel-line lg w-45" />
            <span className="hm-skel hm-skel-line sm w-75" />
          </div>
        ))}
      </div>
      <div className="hm-split-main">
        <div className="hm-skel-card">
          <span className="hm-skel hm-skel-line lg w-45" />
          <TableCardSkeleton rows={4} />
        </div>
        <div className="hm-skel-card">
          <span className="hm-skel hm-skel-line lg w-60" />
          <span className="hm-skel hm-skel-block" style={{ height: 74 }} />
          <span className="hm-skel hm-skel-block" style={{ height: 74 }} />
        </div>
      </div>
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="hm-skel-card" role="status" aria-label="Đang tải lịch">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span className="hm-skel hm-skel-line lg w-30" />
        <span className="hm-skel hm-skel-line lg w-30" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 10 }}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="hm-skel hm-skel-block" style={{ height: 180 }} />
        ))}
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="hm-skel-stack" role="status" aria-label="Đang tải chi tiết">
      <span className="hm-skel hm-skel-line" style={{ width: 110, height: 32 }} />
      <div className="hm-skel-card">
        <span className="hm-skel hm-skel-line lg w-45" />
        <span className="hm-skel hm-skel-line w-60" />
      </div>
      <div className="hm-skel-kpi-grid">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="hm-skel-card" style={{ minHeight: 96 }}>
            <span className="hm-skel hm-skel-line w-45" />
            <span className="hm-skel hm-skel-line lg w-60" />
          </div>
        ))}
      </div>
      <div className="hm-skel-card">
        <TableCardSkeleton rows={5} />
      </div>
    </div>
  );
}

export function AppBootSkeleton() {
  return (
    <div style={{ padding: '48px 24px', maxWidth: 960, margin: '0 auto' }}>
      <DashboardSkeleton />
    </div>
  );
}

export function StatusPill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return <span className={`hm-pill tone-${tone}`}>{children}</span>;
}

export function SegmentedFilter<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className="hm-segmented" role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          disabled={disabled}
          className={`hm-seg-btn ${value === opt.value ? 'active' : ''}`}
          onClick={() => !disabled && onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function NoticeBanner({
  children,
  tone = 'neutral',
  action,
  onRetry,
}: {
  children: ReactNode;
  tone?: Tone;
  action?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className={`hm-notice tone-${tone}`} role={tone === 'coral' ? 'alert' : 'status'}>
      <div className="hm-notice-body">{children}</div>
      {(action || onRetry) && (
        <div className="hm-notice-actions">
          {action}
          {onRetry && (
            <button type="button" className="hm-btn-link" onClick={onRetry}>
              Thử lại
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="hm-empty">
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export interface ConfirmActionOptions {
  title: string;
  description: ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown> | void;
}

export function useConfirmAction() {
  const { modal } = AntApp.useApp();

  return function confirmAction({
    title,
    description,
    confirmText = 'Xác nhận',
    cancelText = 'Hủy bỏ',
    danger = false,
    onConfirm,
  }: ConfirmActionOptions) {
    modal.confirm({
      title,
      content: description,
      okText: confirmText,
      cancelText,
      centered: true,
      maskClosable: true,
      okButtonProps: { danger },
      onOk: () => onConfirm(),
    });
  };
}
