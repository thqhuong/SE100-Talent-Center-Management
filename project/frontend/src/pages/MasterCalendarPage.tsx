import { useMemo, useState } from 'react';
import { Modal, Select } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { ScheduleAdjustmentDialog } from './ClassesSchedulePages';
import HarmonyCalendar, { getCalendarRange, type HarmonyCalEvent } from '../components/HarmonyCalendar';
import { ArrowRightIcon, FilterIcon } from '../components/Icons';
import {
  CalendarSkeleton,
  EmptyState,
  formatClock,
  formatDateVi,
  modeLabel,
  NoticeBanner,
  PageHeader,
  SegmentedFilter,
  StatusPill,
  subjectColorVar,
  TableCardSkeleton,
  type Tone,
} from '../components/UiPrimitives';

type MasterCategory = 'CLASS_SESSION' | 'MAKEUP_SESSION' | 'FACILITY_MAINTENANCE' | 'ACTION_TASK';

const CATEGORY_META: Array<{
  key: MasterCategory;
  label: string;
  tone: Tone;
  accent: string;
}> = [
  { key: 'CLASS_SESSION', label: 'Lịch dạy', tone: 'brand', accent: 'var(--brand)' },
  { key: 'MAKEUP_SESSION', label: 'Học bù', tone: 'mint', accent: 'var(--mint-accent)' },
  { key: 'FACILITY_MAINTENANCE', label: 'Bảo trì', tone: 'coral', accent: 'var(--coral-accent)' },
  { key: 'ACTION_TASK', label: 'Nhắc việc & Đổi lịch', tone: 'peach', accent: 'var(--peach-accent)' },
];

export default function MasterCalendarPage({ user }: { user: User }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [calView, setCalView] = useState<'week' | 'month' | 'list'>(() => {
    const view = searchParams.get('view');
    return view === 'month' || view === 'list' ? view : 'week';
  });
  const [anchorDate, setAnchorDate] = useState(() => {
    const supplied = new Date(searchParams.get('date') ?? searchParams.get('from') ?? '');
    return Number.isNaN(supplied.getTime()) ? new Date() : supplied;
  });
  const canAdjust = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';
  const [adjustment, setAdjustment] = useState<Record<string, unknown> | null>(null);
  const [meeting, setMeeting] = useState<{ className: string; onlineMeetingUrl: string } | null>(null);
  const [meetingError, setMeetingError] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<Set<MasterCategory>>(
    () => new Set(['CLASS_SESSION', 'MAKEUP_SESSION', 'FACILITY_MAINTENANCE', 'ACTION_TASK']),
  );
  const [roomId, setRoomId] = useState(() => searchParams.get('roomId') ?? '');
  const [teacherId, setTeacherId] = useState(() => searchParams.get('teacherId') ?? '');
  const [subjectCode, setSubjectCode] = useState(() => searchParams.get('subjectCode') ?? '');
  const [selectedEvent, setActiveEvent] = useState<{
    id: string;
    category: MasterCategory;
    title: string;
    subtitle: string;
    startTime: string;
    endTime: string;
    allDay: boolean;
    status: string;
    sessionId?: string;
    sessionNumber?: number;
    classCode?: string | null;
    roomId?: string | null;
    teacherId?: string | null;
    subjectCode?: string | null;
    roomName?: string | null;
    teacherName?: string | null;
    deliveryMode?: string | null;
    route: string;
    description?: string | null;
  } | null>(null);

  const range = useMemo(
    () => getCalendarRange(calView === 'month' ? 'month' : 'week', anchorDate),
    [calView, anchorDate],
  );

  const query = useQuery({
    queryKey: ['master-calendar', range.from.toISOString(), range.to.toISOString(), roomId, teacherId, subjectCode],
    queryFn: () =>
      api.masterCalendar({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        roomId: roomId || undefined,
        teacherId: teacherId || undefined,
        subjectCode: subjectCode || undefined,
      }),
  });

  function toggleCategory(cat: MasterCategory) {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }

  const allEvents = query.data?.events ?? [];
  const linkedSession = searchParams.get('sessionId');
  const activeEvent = selectedEvent ?? (linkedSession ? allEvents.find((event) => event.sessionId === linkedSession) : null);
  function closeEvent() {
    setActiveEvent(null);
    if (linkedSession) {
      const next = new URLSearchParams(searchParams);
      next.delete('sessionId');
      setSearchParams(next, { replace: true });
    }
  }
  const filteredEvents = useMemo(
    () => allEvents.filter((ev) => selectedCategories.has(ev.category)),
    [allEvents, selectedCategories],
  );

  const calEvents: HarmonyCalEvent[] = useMemo(
    () =>
      filteredEvents.map((ev) => {
        const meta = CATEGORY_META.find((m) => m.key === ev.category);
        return {
          id: ev.id,
          title: ev.title,
          subtitle: ev.subtitle,
          startTime: ev.startTime,
          endTime: ev.endTime,
          allDay: ev.allDay,
          tone: meta?.tone ?? 'brand',
          accentColor:
            ev.category === 'CLASS_SESSION' && ev.subjectCode
              ? subjectColorVar(ev.subjectCode)
              : meta?.accent,
          badgeText:
            ev.status === 'LOCKED'
              ? 'Hoàn thành'
              : ev.category === 'MAKEUP_SESSION'
                ? 'Học bù'
                : ev.category === 'FACILITY_MAINTENANCE'
                  ? 'Bảo trì'
                  : ev.category === 'ACTION_TASK'
                    ? 'Nhắc việc'
                    : undefined,
          raw: ev,
        };
      }),
    [filteredEvents],
  );

  const counts = query.data?.counts ?? {
    CLASS_SESSION: 0,
    MAKEUP_SESSION: 0,
    FACILITY_MAINTENANCE: 0,
    ACTION_TASK: 0,
  };
  const rooms = query.data?.filters.rooms ?? [];
  const teachers = query.data?.filters.teachers ?? [];
  const subjects = query.data?.filters.subjects ?? [];

  return (
    <>
      <PageHeader
        title="Lịch trung tâm"
        subtitle="Theo dõi đồng bộ lịch học chính khóa, lịch học bù, lịch bảo trì cơ sở vật chất và nhắc việc vận hành theo bộ lọc."
        actions={
          <SegmentedFilter
            ariaLabel="Chế độ xem lịch tổng"
            value={calView}
            options={[
              { value: 'week', label: 'Theo tuần' },
              { value: 'month', label: 'Theo tháng' },
              { value: 'list', label: 'Danh sách' },
            ]}
            onChange={setCalView}
          />
        }
      />

      <div className="hm-card" style={{ display: 'grid', gap: 14 }}>
        <div className="hm-toolbar" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--ink-2)' }}>
              <FilterIcon size={15} />
              Hiển thị:
            </span>
            <div className="hm-master-filter-bar" role="group" aria-label="Bộ lọc loại lịch">
              {CATEGORY_META.map((cat) => {
                const isActive = selectedCategories.has(cat.key);
                return (
                  <button
                    key={cat.key}
                    type="button"
                    aria-pressed={isActive}
                    className={`hm-master-chip tone-${cat.tone} ${isActive ? 'active' : ''}`}
                    onClick={() => toggleCategory(cat.key)}
                  >
                    <span>{cat.label}</span>
                    <span className="hm-chip-count tabular">{counts[cat.key] ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedCategories.size < CATEGORY_META.length && (
            <button
              type="button"
              className="hm-btn-link"
              onClick={() => setSelectedCategories(new Set(['CLASS_SESSION', 'MAKEUP_SESSION', 'FACILITY_MAINTENANCE', 'ACTION_TASK']))}
            >
              Chọn tất cả
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Select
            aria-label="Lọc theo bộ môn"
            style={{ width: 170 }}
            value={subjectCode}
            onChange={setSubjectCode}
            options={[
              { value: '', label: 'Tất cả bộ môn' },
              ...subjects.map((s) => ({ value: s.code, label: s.name })),
            ]}
          />
          <Select
            aria-label="Lọc theo phòng đàn"
            style={{ width: 210 }}
            value={roomId}
            onChange={setRoomId}
            options={[
              { value: '', label: 'Tất cả phòng đàn' },
              ...rooms.map((r) => ({ value: r.id, label: `${r.roomCode} · ${r.name}` })),
            ]}
          />
          {user.role !== 'TEACHER' && (
            <Select
              aria-label="Lọc theo giảng viên"
              style={{ width: 210 }}
              value={teacherId}
              onChange={setTeacherId}
              options={[
                { value: '', label: 'Tất cả giảng viên' },
                ...teachers.map((t) => ({ value: t.id, label: t.fullName })),
              ]}
            />
          )}
          <span className="hm-pill tone-brand tabular" style={{ marginLeft: 'auto' }}>
            {filteredEvents.length} sự kiện đang hiển thị
          </span>
        </div>

        {query.isPending ? (
          calView === 'list' ? <TableCardSkeleton rows={5} /> : <CalendarSkeleton />
        ) : query.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void query.refetch()}>
            Chưa tải được dữ liệu lịch tổng.
          </NoticeBanner>
        ) : calView === 'list' ? (
          filteredEvents.length === 0 ? (
            <EmptyState title="Không có lịch nào khớp bộ lọc đang chọn" />
          ) : (
            <div className="hm-table-wrap">
              <table className="hm-table hm-table-responsive">
                <thead>
                  <tr>
                    <th>Loại sự kiện</th>
                    <th>Thời gian</th>
                    <th>Nội dung</th>
                    <th>Địa điểm / Phụ trách</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.map((ev) => {
                    const meta = CATEGORY_META.find((m) => m.key === ev.category);
                    return (
                      <tr key={ev.id} className="hm-clickable-row" onClick={() => setActiveEvent(ev)}>
                        <td data-label="Loại sự kiện">
                          <StatusPill tone={meta?.tone ?? 'brand'}>{meta?.label ?? ev.category}</StatusPill>
                        </td>
                        <td className="tabular" data-label="Thời gian">
                          <strong>{ev.allDay ? 'Cả ngày' : `${formatClock(ev.startTime)} – ${formatClock(ev.endTime)}`}</strong>
                          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(ev.startTime)}</div>
                        </td>
                        <td data-label="Nội dung">
                          <strong>{ev.title}</strong>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>{ev.subtitle}</div>
                        </td>
                        <td data-label="Địa điểm / Phụ trách">
                          <div>{ev.roomName ?? '—'}</div>
                          {ev.deliveryMode && <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{modeLabel(ev.deliveryMode)}</span>}
                        </td>
                        <td data-label="Thao tác" onClick={(e) => e.stopPropagation()}>
                          <Link to={ev.route} className="hm-btn hm-btn-secondary hm-btn-sm">
                            Mở chi tiết
                            <ArrowRightIcon size={13} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <HarmonyCalendar
            events={calEvents}
            view={calView}
            anchorDate={anchorDate}
            onAnchorDateChange={setAnchorDate}
            onEventClick={(calEv) => { setMeetingError(''); setActiveEvent(calEv.raw as typeof selectedEvent); }}
            emptyText="Không có lịch học, học bù, bảo trì hoặc nhắc việc nào khớp bộ lọc trong khung thời gian này."
          />
        )}
      </div>

      <Modal
        open={Boolean(activeEvent)}
        onCancel={closeEvent}
        footer={null}
        title={activeEvent?.title ?? ''}
      >
        {activeEvent && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <StatusPill tone={CATEGORY_META.find((m) => m.key === activeEvent.category)?.tone ?? 'brand'}>
                {CATEGORY_META.find((m) => m.key === activeEvent.category)?.label}
              </StatusPill>
              {activeEvent.status === 'LOCKED' && <StatusPill tone="neutral">Hoàn thành</StatusPill>}
              {activeEvent.status === 'POSTPONED' && <StatusPill tone="cream">Đã hoãn</StatusPill>}
            </div>

            <div className="hm-context-panel">
              <div>
                <strong>Thời gian:</strong>{' '}
                {activeEvent.allDay
                  ? `Cả ngày · ${formatDateVi(activeEvent.startTime)}`
                  : `${formatClock(activeEvent.startTime)} – ${formatClock(activeEvent.endTime)} · ${formatDateVi(activeEvent.startTime)}`}
              </div>
              <div>
                <strong>Chi tiết:</strong> {activeEvent.subtitle}
              </div>
              {activeEvent.description && (
                <div>
                  <strong>Mô tả:</strong> {activeEvent.description}
                </div>
              )}
            </div>

            {meetingError && <NoticeBanner tone="coral">{meetingError}</NoticeBanner>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
              {activeEvent.sessionId && user.role !== 'ACADEMIC_STAFF' && (
                <Link className="hm-btn hm-btn-secondary" to={`/app/attendance?sessionId=${encodeURIComponent(activeEvent.sessionId)}`}>
                  Điểm danh
                </Link>
              )}
              {activeEvent.sessionId && activeEvent.deliveryMode === 'ONLINE' && (
                <button type="button" className="hm-btn hm-btn-secondary" onClick={async () => {
                  if (!activeEvent.sessionId) return;
                  try {
                    setMeeting(await api.meetingLink(activeEvent.sessionId));
                    closeEvent();
                  } catch (err) {
                    setMeetingError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không mở được link học.');
                  }
                }}>Link học</button>
              )}
              {canAdjust && activeEvent.sessionId && activeEvent.status === 'SCHEDULED' && (
                <button type="button" className="hm-btn hm-btn-secondary" onClick={() => {
                  setAdjustment({ ...activeEvent, id: activeEvent.sessionId });
                  closeEvent();
                }}>Điều chỉnh buổi</button>
              )}
              <button
                type="button"
                className="hm-btn hm-btn-primary"
                onClick={() => {
                  const dest = activeEvent.route;
                  closeEvent();
                  navigate(dest);
                }}
              >
                Đi tới trang xử lý
                <ArrowRightIcon />
              </button>
            </div>
          </div>
        )}
      </Modal>
      {adjustment && <ScheduleAdjustmentDialog session={adjustment} onClose={() => setAdjustment(null)} />}
      <Modal open={Boolean(meeting)} onCancel={() => setMeeting(null)} footer={null} title={meeting?.className}>
        {meeting && <a href={meeting.onlineMeetingUrl} target="_blank" rel="noreferrer">Mở link học trực tuyến</a>}
      </Modal>
    </>
  );
}
