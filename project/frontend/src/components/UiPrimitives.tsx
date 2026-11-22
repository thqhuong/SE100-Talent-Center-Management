import type { ReactNode } from 'react';
import { PianoWatermark } from './Icons';

export type Tone = 'brand' | 'mint' | 'peach' | 'cream' | 'coral' | 'rose' | 'neutral';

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

export function KpiCard({
  label,
  value,
  unit,
  hint,
  icon,
  variant = 'clean',
  tone = 'brand',
  progressPercent,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint: string;
  icon: ReactNode;
  variant?: 'hero' | 'clean';
  tone?: Tone;
  progressPercent?: number;
}) {
  if (variant === 'hero') {
    return (
      <div className="hm-kpi hm-kpi-hero">
        <div className="hm-kpi-top">
          <span>{label}</span>
          <span className="hm-kpi-hero-icon">{icon}</span>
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
        {typeof progressPercent === 'number' && (
          <div className="hm-progress-track" aria-hidden="true">
            <div className={`hm-progress-fill tone-${tone}`} style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
          </div>
        )}
      </div>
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
