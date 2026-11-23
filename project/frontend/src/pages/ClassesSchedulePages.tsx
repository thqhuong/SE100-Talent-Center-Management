import { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { CheckSquareIcon, PlusIcon, VideoIcon } from '../components/Icons';
import {
  classTypeLabel,
  EmptyState,
  formatClock,
  formatDateVi,
  formatVnd,
  modeLabel,
  NoticeBanner,
  PageHeader,
  SegmentedFilter,
  StatusPill,
  subjectColorVar,
  TableCardSkeleton,
  useConfirmAction,
} from '../components/UiPrimitives';

export function ClassesPage({ user }: { user: User }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canManage = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';

  const classesQuery = useQuery({ queryKey: ['classes'], queryFn: () => api.classes() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });

  const [modeFilter, setModeFilter] = useState<'ALL' | 'ONSITE' | 'ONLINE'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  // Create class form
  const [programId, setProgramId] = useState('');
  const [classCode, setClassCode] = useState('');
  const [name, setName] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'ONSITE' | 'ONLINE'>('ONSITE');
  const [classType, setClassType] = useState<'GROUP' | 'ONE_ON_ONE'>('GROUP');
  const [roomId, setRoomId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [onlineMeetingUrl, setOnlineMeetingUrl] = useState('https://meet.google.com/harmony-new-class');
  const [firstSessionStart, setFirstSessionStart] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 3600_000);
    d.setHours(18, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
  });
  const [sessionsToGenerate, setSessionsToGenerate] = useState(4);
  const [minCapacity, setMinCapacity] = useState(2);
  const [formError, setFormError] = useState('');
  const [createdMsg, setCreatedMsg] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      api.createClass({
        programId,
        classCode,
        name,
        deliveryMode,
        classType,
        roomId: deliveryMode === 'ONSITE' ? roomId : null,
        teacherId,
        onlineMeetingUrl: deliveryMode === 'ONLINE' ? onlineMeetingUrl : undefined,
        firstSessionStart: new Date(firstSessionStart).toISOString(),
        sessionsToGenerate,
        minCapacity: classType === 'ONE_ON_ONE' ? 1 : minCapacity,
      }),
    onSuccess: (res) => {
      setCreatedMsg(res.message);
      setModalOpen(false);
      setClassCode('');
      setName('');
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể mở lớp mới.');
    },
  });

  const classes = useMemo(() => {
    const list = classesQuery.data ?? [];
    if (modeFilter === 'ALL') return list;
    return list.filter((c) => c.deliveryMode === modeFilter);
  }, [classesQuery.data, modeFilter]);

  const programs = (catalogQuery.data?.programs ?? []) as Array<Record<string, unknown>>;
  const teachers = (catalogQuery.data?.teachers ?? []) as Array<Record<string, unknown>>;
  const rooms = (roomsQuery.data ?? []) as Array<Record<string, unknown>>;
  const selectedProg = programs.find((p) => p.id === programId);

  return (
    <>
      <PageHeader
        title="Quản lý lớp học & Sinh lịch"
        subtitle="Kiểm tra sức chứa phòng đàn/nhạc cụ tốt, đệm chuyển ca 10 phút và khung giờ 08:00–21:00."
        actions={
          canManage && (
            <button
              type="button"
              className="hm-btn hm-btn-primary"
              onClick={() => {
                setFormError('');
                if (!programId && programs[0]) setProgramId(String(programs[0].id));
                if (!teacherId && teachers[0]) setTeacherId(String(teachers[0].id));
                if (!roomId && rooms[0]) setRoomId(String(rooms[0].id));
                setModalOpen(true);
              }}
            >
              <PlusIcon />
              Tạo lớp & Sinh lịch
            </button>
          )
        }
      />

      {createdMsg && <NoticeBanner tone="mint">{createdMsg}</NoticeBanner>}

      <div className="hm-card">
        <div className="hm-toolbar">
          <SegmentedFilter
            ariaLabel="Lọc lớp theo hình thức học"
            value={modeFilter}
            options={[
              { value: 'ALL', label: `Tất cả (${(classesQuery.data ?? []).length})` },
              { value: 'ONSITE', label: 'Tại trung tâm' },
              { value: 'ONLINE', label: 'Trực tuyến' },
            ]}
            onChange={setModeFilter}
          />
          <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => navigate('/app/schedule')}>
            Mở lịch tuần trung tâm
          </button>
        </div>

        {classesQuery.isPending ? (
          <TableCardSkeleton rows={5} />
        ) : classesQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void classesQuery.refetch()}>
            Chưa tải được danh sách lớp học.
          </NoticeBanner>
        ) : classes.length === 0 ? (
          <EmptyState title="Chưa có lớp học nào trong bộ lọc này" />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Lớp & Chương trình</th>
                  <th>Hình thức</th>
                  <th>Phòng / Giảng viên</th>
                  <th>Sĩ số & Sức chứa đàn</th>
                  {canManage && <th>Học phí trọn khóa</th>}
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => {
                  const occupied = Number(c.occupiedSeats ?? 0);
                  const effCap = Number(c.effectiveCapacity ?? c.maxCapacity ?? 5);
                  const remaining = Number(c.minRemainingSeats ?? 0);
                  const primaryRoom = c.primaryRoom as Record<string, unknown> | null;
                  const primaryTeacher = c.primaryTeacher as Record<string, unknown> | null;
                  const st = String(c.status);
                  return (
                    <tr key={String(c.id)}>
                      <td data-label="Lớp & Chương trình">
                        <div className="hm-class-cell">
                          <span className="hm-subj-bar" style={{ background: subjectColorVar(String(c.subjectCode)) }} />
                          <div>
                            <strong>
                              {String(c.name)} ({String(c.classCode)})
                            </strong>
                            <span>
                              {String(c.programName)} · {classTypeLabel(String(c.classType))} · {Number(c.scheduledSessionsCount)} buổi đã xếp
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Hình thức">
                        <StatusPill tone={c.deliveryMode === 'ONLINE' ? 'brand' : 'mint'}>
                          {modeLabel(String(c.deliveryMode))}
                        </StatusPill>
                      </td>
                      <td data-label="Phòng / Giảng viên">
                        <strong style={{ display: 'block' }}>
                          {c.deliveryMode === 'ONLINE' ? 'Phòng trực tuyến' : String(primaryRoom?.name ?? 'Chưa gán')}
                        </strong>
                        <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                          GV: {String(primaryTeacher?.fullName ?? 'Chưa phân công')}
                        </span>
                      </td>
                      <td className="tabular" data-label="Sĩ số & Sức chứa">
                        <strong>
                          {occupied}/{effCap} học viên
                        </strong>
                        <div style={{ fontSize: 12, color: remaining > 0 ? 'var(--mint-fg)' : 'var(--coral-fg)' }}>
                          {remaining > 0 ? `Còn ${remaining} chỗ toàn khóa` : 'Đã kín chỗ'}
                        </div>
                      </td>
                      {canManage && (
                        <td className="tabular" data-label="Học phí trọn khóa">
                          <strong>{c.committedTuitionFee != null ? formatVnd(Number(c.committedTuitionFee)) : '—'}</strong>
                        </td>
                      )}
                      <td data-label="Trạng thái">
                        <StatusPill
                          tone={
                            st === 'ONGOING' ? 'mint' : st === 'ENROLLING' ? 'brand' : st === 'PREPARING' ? 'cream' : 'neutral'
                          }
                        >
                          {st === 'ONGOING'
                            ? 'Đang học'
                            : st === 'ENROLLING'
                              ? 'Đang tuyển sinh'
                              : st === 'PREPARING'
                                ? 'Chờ duyệt mở'
                                : st === 'COMPLETED'
                                  ? 'Hoàn thành'
                                  : st === 'CANCELLED'
                                    ? 'Đã hủy'
                                    : st}
                        </StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        footer={null}
        width={820}
        title="Tạo lớp mới & Sinh lịch tự động"
      >
        <div className="hm-split-2col" style={{ paddingTop: 10 }}>
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label htmlFor="cls-prog" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Chương trình đào tạo *</label>
              <Select
                id="cls-prog"
                style={{ width: '100%' }}
                value={programId || undefined}
                onChange={(v) => setProgramId(v)}
                options={programs.map((p) => ({
                  value: String(p.id),
                  label: `${String(p.name)} (${String(p.subjectName)} · ${String(p.levelName)})`,
                }))}
              />
            </div>

            <div className="hm-grid-2-uneven">
              <div>
                <label htmlFor="cls-code" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mã lớp *</label>
                <Input id="cls-code" placeholder="VD: PN-CB1-K18" value={classCode} onChange={(e) => setClassCode(e.target.value)} />
              </div>
              <div>
                <label htmlFor="cls-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên lớp hiển thị *</label>
                <Input id="cls-name" placeholder="VD: Piano Cơ bản · K18" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </div>

            <div className="hm-grid-2">
              <div>
                <label htmlFor="cls-mode" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Hình thức</label>
                <Select
                  id="cls-mode"
                  style={{ width: '100%' }}
                  value={deliveryMode}
                  onChange={(v) => setDeliveryMode(v)}
                  options={[
                    { value: 'ONSITE', label: 'Tại trung tâm' },
                    { value: 'ONLINE', label: 'Trực tuyến (Meet/Zoom)' },
                  ]}
                />
              </div>
              <div>
                <label htmlFor="cls-type" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mô hình lớp</label>
                <Select
                  id="cls-type"
                  style={{ width: '100%' }}
                  value={classType}
                  onChange={(v) => setClassType(v)}
                  options={[
                    { value: 'GROUP', label: 'Nhóm nhỏ (2–5 HV)' },
                    { value: 'ONE_ON_ONE', label: 'Kèm 1:1' },
                  ]}
                />
              </div>
            </div>

            <div className="hm-grid-2">
              <div>
                <label htmlFor="cls-teacher" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Giảng viên phụ trách *</label>
                <Select
                  id="cls-teacher"
                  style={{ width: '100%' }}
                  value={teacherId || undefined}
                  onChange={setTeacherId}
                  options={teachers.map((t) => ({ value: String(t.id), label: String(t.fullName) }))}
                />
              </div>

              {deliveryMode === 'ONSITE' ? (
                <div>
                  <label htmlFor="cls-room" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Phòng đàn *</label>
                  <Select
                    id="cls-room"
                    style={{ width: '100%' }}
                    value={roomId || undefined}
                    onChange={setRoomId}
                    options={rooms.map((r) => ({
                      value: String(r.id),
                      label: `${String(r.roomCode)} · ${String(r.name)}`,
                    }))}
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="cls-url" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Link phòng học Online *</label>
                  <Input id="cls-url" value={onlineMeetingUrl} onChange={(e) => setOnlineMeetingUrl(e.target.value)} />
                </div>
              )}
            </div>

            <div className="hm-grid-3-form">
              <div>
                <label htmlFor="cls-start" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Buổi khai giảng *</label>
                <input
                  id="cls-start"
                  type="datetime-local"
                  className="hm-input"
                  style={{ width: '100%' }}
                  value={firstSessionStart}
                  onChange={(e) => setFirstSessionStart(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="cls-count" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Số buổi sinh lịch</label>
                <InputNumber id="cls-count" min={1} max={24} style={{ width: '100%' }} value={sessionsToGenerate} onChange={(v) => setSessionsToGenerate(Number(v ?? 4))} />
              </div>
              {classType === 'GROUP' && (
                <div>
                  <label htmlFor="cls-mincap" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Sĩ số tối thiểu</label>
                  <InputNumber id="cls-mincap" min={1} max={5} style={{ width: '100%' }} value={minCapacity} onChange={(v) => setMinCapacity(Number(v ?? 2))} />
                </div>
              )}
            </div>

            {formError && <NoticeBanner tone="coral">{formError}</NoticeBanner>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <Button onClick={() => setModalOpen(false)}>Hủy</Button>
              <Button type="primary" loading={createMutation.isPending} onClick={() => { setFormError(''); createMutation.mutate(); }}>
                Xác nhận mở lớp & Sinh lịch
              </Button>
            </div>
          </div>

          <aside className="hm-context-panel">
            <strong style={{ fontSize: 15 }}>Kiểm tra điều kiện mở lớp</strong>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', display: 'grid', gap: 8 }}>
              <div>• Chương trình: <strong>{selectedProg ? String(selectedProg.name) : 'Chưa chọn'}</strong></div>
              <div>
                • Học phí cam kết:{' '}
                <strong className="tabular">
                  {selectedProg
                    ? formatVnd(
                        classType === 'ONE_ON_ONE'
                          ? Number(selectedProg.defaultOneOnOneTuition)
                          : Number(selectedProg.defaultGroupTuition),
                      )
                    : '—'}
                </strong>
              </div>
              <div>• Khung giờ hợp lệ: <strong>08:00 – 21:00</strong></div>
              <div>• Đệm phòng & chuyển ca GV: <strong>10 phút</strong></div>
              {classType === 'GROUP' && minCapacity < 2 && (
                <NoticeBanner tone="cream">
                  Sĩ số tối thiểu {'<'} 2 sẽ tự tạo yêu cầu Quản lý duyệt ngoại lệ.
                </NoticeBanner>
              )}
            </div>
          </aside>
        </div>
      </Modal>
    </>
  );
}

export function SchedulePage({ user }: { user: User }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const canAdjust = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';

  const [roomFilter, setRoomFilter] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<Record<string, unknown> | null>(null);
  const [adjustRoomId, setAdjustRoomId] = useState('');
  const [adjustTeacherId, setAdjustTeacherId] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustAction, setAdjustAction] = useState<'UPDATE' | 'POSTPONE_AND_REPLACE'>('UPDATE');
  const [adjustStart, setAdjustStart] = useState('');
  const [adjustErr, setAdjustErr] = useState('');
  const [adjustSuccess, setAdjustSuccess] = useState('');

  const [meetingInfo, setMeetingInfo] = useState<{ className: string; url: string } | null>(null);

  const scheduleQuery = useQuery({
    queryKey: ['weekly-schedule', roomFilter],
    queryFn: () => api.weeklySchedule(roomFilter ? { roomId: roomFilter } : undefined),
  });
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });

  const adjustMutation = useMutation({
    mutationFn: () => {
      if (!selectedSession) throw new Error('No session');
      const startDt = new Date(adjustStart);
      const endDt = new Date(startDt.getTime() + 60 * 60_000);
      return api.adjustSession(String(selectedSession.id), {
        action: adjustAction,
        roomId: adjustRoomId || undefined,
        teacherId: adjustTeacherId || undefined,
        startTime: startDt.toISOString(),
        endTime: endDt.toISOString(),
        reason: adjustReason || 'Điều phối phòng/giảng viên',
      });
    },
    onSuccess: (res) => {
      setAdjustSuccess(res.message);
      setSelectedSession(null);
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setAdjustErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể điều chỉnh buổi học.');
    },
  });

  const sessions = scheduleQuery.data ?? [];
  const rooms = (roomsQuery.data ?? []) as Array<Record<string, unknown>>;
  const teachers = (catalogQuery.data?.teachers ?? []) as Array<Record<string, unknown>>;

  function openSessionModal(s: Record<string, unknown>) {
    setAdjustErr('');
    setSelectedSession(s);
    setAdjustRoomId(String(s.roomId ?? ''));
    setAdjustTeacherId(String(s.teacherId ?? ''));
    setAdjustAction('UPDATE');
    setAdjustReason('');
    const d = new Date(String(s.startTime));
    const pad = (n: number) => String(n).padStart(2, '0');
    setAdjustStart(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
  }

  async function handleOpenLink(sessionId: string) {
    try {
      const res = await api.meetingLink(sessionId);
      setMeetingInfo({ className: res.className, url: res.onlineMeetingUrl });
    } catch (e) {
      setAdjustSuccess('');
      setAdjustErr(e instanceof ApiError && e.serverMessage ? e.serverMessage : 'Không có quyền lấy link online.');
    }
  }

  return (
    <>
      <PageHeader
        title="Lịch học & Điều phối phòng đàn"
        subtitle="Theo dõi các buổi trong tuần, kiểm tra sức chứa đàn thực tế và xử lý đổi phòng / dạy thay / hoãn buổi."
      />

      {adjustSuccess && <NoticeBanner tone="mint">{adjustSuccess}</NoticeBanner>}

      <div className="hm-card">
        <div className="hm-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label htmlFor="sch-room-filter" style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Lọc theo phòng:</label>
            <Select
              id="sch-room-filter"
              style={{ width: 220 }}
              value={roomFilter}
              onChange={setRoomFilter}
              options={[
                { value: '', label: 'Tất cả phòng & Online' },
                ...rooms.map((r) => ({ value: String(r.id), label: `${String(r.roomCode)} · ${String(r.name)}` })),
              ]}
            />
          </div>
          <span className="hm-pill tone-brand tabular">{sessions.length} buổi trong khung tuần</span>
        </div>

        {scheduleQuery.isPending ? (
          <TableCardSkeleton rows={5} />
        ) : scheduleQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void scheduleQuery.refetch()}>
            Chưa tải được lịch tuần.
          </NoticeBanner>
        ) : sessions.length === 0 ? (
          <EmptyState title="Không có buổi học nào trong bộ lọc này" />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Ngày & Giờ</th>
                  <th>Lớp & Chủ đề</th>
                  <th>Hình thức & Sĩ số</th>
                  <th>Giảng viên & Phòng</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={String(s.id)} className={s.hasEquipmentWarning ? 'row-recommended' : ''}>
                    <td className="tabular" data-label="Ngày & Giờ">
                      <strong>
                        {formatClock(String(s.startTime))} – {formatClock(String(s.endTime))}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(String(s.startTime))}</div>
                    </td>
                    <td data-label="Lớp & Chủ đề">
                      <div className="hm-class-cell">
                        <span className="hm-subj-bar" style={{ background: subjectColorVar(String(s.subjectCode)) }} />
                        <div>
                          <strong>
                            {String(s.className)} · Buổi {Number(s.sessionNumber)}
                          </strong>
                          <span>{String(s.topicTitle)}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Hình thức & Sĩ số">
                      <StatusPill tone={s.deliveryMode === 'ONLINE' ? 'brand' : 'mint'}>
                        {modeLabel(String(s.deliveryMode))}
                      </StatusPill>
                      <div style={{ fontSize: 12, color: s.hasEquipmentWarning ? 'var(--coral-fg)' : 'var(--ink-3)', marginTop: 4 }}>
                        {Number(s.occupiedSeats)}/{Number(s.effectiveCapacity)} {s.deliveryMode === 'ONLINE' || s.subjectCode === 'VOCAL' ? 'chỗ học' : 'chỗ đàn'} (còn {Number(s.remainingSeats)})
                      </div>
                    </td>
                    <td data-label="Giảng viên & Phòng">
                      <strong style={{ display: 'block' }}>{String(s.roomName)}</strong>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(s.teacherName)}</span>
                    </td>
                    <td data-label="Trạng thái">
                      <StatusPill
                        tone={
                          s.status === 'LOCKED' ? 'neutral' : s.status === 'POSTPONED' ? 'cream' : 'mint'
                        }
                      >
                        {s.status === 'LOCKED' ? 'Hoàn thành' : s.status === 'POSTPONED' ? 'Đã hoãn' : 'Sắp diễn ra'}
                      </StatusPill>
                    </td>
                    <td data-label="Thao tác">
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {(user.role === 'MANAGER' || user.role === 'TEACHER') && (
                          <button
                            type="button"
                            className="hm-btn hm-btn-secondary hm-btn-sm"
                            onClick={() => navigate(`/app/attendance?sessionId=${encodeURIComponent(String(s.id))}`)}
                          >
                            <CheckSquareIcon size={14} />
                            Điểm danh
                          </button>
                        )}
                        {s.deliveryMode === 'ONLINE' && (
                          <button
                            type="button"
                            className="hm-btn hm-btn-primary hm-btn-sm"
                            onClick={() => void handleOpenLink(String(s.id))}
                          >
                            <VideoIcon size={14} />
                            Link học
                          </button>
                        )}
                        {canAdjust && s.status === 'SCHEDULED' && (
                          <button
                            type="button"
                            className="hm-btn hm-btn-ghost hm-btn-sm"
                            onClick={() => openSessionModal(s)}
                          >
                            Điều chỉnh
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(selectedSession)}
        onCancel={() => setSelectedSession(null)}
        footer={null}
        width={620}
        title={selectedSession ? `Điều chỉnh buổi ${Number(selectedSession.sessionNumber)} · ${String(selectedSession.classCode)}` : ''}
      >
        {selectedSession && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 8 }}>
            <SegmentedFilter
              ariaLabel="Hình thức điều chỉnh buổi học"
              value={adjustAction}
              options={[
                { value: 'UPDATE', label: 'Đổi phòng / Dạy thay / Đổi giờ' },
                { value: 'POSTPONE_AND_REPLACE', label: 'Hoãn & Xếp buổi thay thế' },
              ]}
              onChange={setAdjustAction}
            />

            {selectedSession.deliveryMode === 'ONSITE' && (
              <div>
                <label htmlFor="adj-room" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Phòng đàn</label>
                <Select
                  id="adj-room"
                  style={{ width: '100%' }}
                  value={adjustRoomId}
                  onChange={setAdjustRoomId}
                  options={rooms.map((r) => ({ value: String(r.id), label: `${String(r.roomCode)} · ${String(r.name)}` }))}
                />
              </div>
            )}

            <div>
              <label htmlFor="adj-teacher" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Giảng viên đứng lớp</label>
              <Select
                id="adj-teacher"
                style={{ width: '100%' }}
                value={adjustTeacherId}
                onChange={setAdjustTeacherId}
                options={teachers.map((t) => ({ value: String(t.id), label: String(t.fullName) }))}
              />
            </div>

            <div>
              <label htmlFor="adj-start" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Thời gian bắt đầu</label>
              <input
                id="adj-start"
                type="datetime-local"
                className="hm-input"
                style={{ width: '100%' }}
                value={adjustStart}
                onChange={(e) => setAdjustStart(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="adj-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Lý do điều chỉnh</label>
              <Input
                id="adj-reason"
                placeholder="VD: Đổi sang phòng P-102 do bảo trì hoặc GV báo bận…"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />
            </div>

            {adjustErr && <NoticeBanner tone="coral">{adjustErr}</NoticeBanner>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setSelectedSession(null)}>Đóng</Button>
              <Button
                type="primary"
                loading={adjustMutation.isPending}
                onClick={() => {
                  setAdjustErr('');
                  confirmAction({
                    title:
                      adjustAction === 'POSTPONE_AND_REPLACE'
                        ? 'Xác nhận hoãn và xếp buổi thay thế?'
                        : 'Xác nhận lưu điều chỉnh buổi học?',
                    description:
                      adjustAction === 'POSTPONE_AND_REPLACE'
                        ? `Buổi ${Number(selectedSession.sessionNumber)} của lớp ${String(selectedSession.classCode)} sẽ chuyển sang "Đã hoãn" và tạo buổi thay thế cùng nhắc việc thông báo học viên.`
                        : `Thay đổi phòng đàn / giảng viên / thời gian cho buổi ${Number(selectedSession.sessionNumber)} lớp ${String(selectedSession.classCode)} và ghi nhật ký thông báo.`,
                    confirmText: adjustAction === 'POSTPONE_AND_REPLACE' ? 'Hoãn & tạo buổi mới' : 'Lưu điều chỉnh',
                    danger: adjustAction === 'POSTPONE_AND_REPLACE',
                    onConfirm: () => adjustMutation.mutateAsync(),
                  });
                }}
              >
                Lưu điều chỉnh
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(meetingInfo)} onCancel={() => setMeetingInfo(null)} footer={null} title="Liên kết buổi học trực tuyến">
        {meetingInfo && (
          <div style={{ display: 'grid', gap: 12 }}>
            <p>
              Lớp: <strong>{meetingInfo.className}</strong>
            </p>
            <div className="hm-context-panel">
              <a href={meetingInfo.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700, wordBreak: 'break-all' }}>
                {meetingInfo.url}
              </a>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
