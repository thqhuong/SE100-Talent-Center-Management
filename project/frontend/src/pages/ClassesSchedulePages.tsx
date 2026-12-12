import { useEffect, useMemo, useState } from 'react';
import { Button, Input, InputNumber, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import HarmonyCalendar, { getCalendarRange, type HarmonyCalEvent } from '../components/HarmonyCalendar';
import { CheckSquareIcon, EditIcon, PlusIcon, SparklesIcon, TrashIcon, VideoIcon } from '../components/Icons';
import { useToast } from '../components/ToastContext';
import {
  CalendarSkeleton,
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

function toLocalDatetimeInput(iso?: string | Date | null): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3 * 24 * 3600_000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ClassesPage({ user }: { user: User }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const canManage = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';

  const classesQuery = useQuery({ queryKey: ['classes'], queryFn: () => api.classes() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });

  const [modeFilter, setModeFilter] = useState<'ALL' | 'ONSITE' | 'ONLINE'>('ALL');
  const [editMode, setEditMode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  // Create class form
  const [programId, setProgramId] = useState('');
  const [customCode, setCustomCode] = useState<string | null>(null);
  const [customName, setCustomName] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'ONSITE' | 'ONLINE'>('ONSITE');
  const [classType, setClassType] = useState<'GROUP' | 'ONE_ON_ONE'>('GROUP');
  const [committedTuitionFee, setCommittedTuitionFee] = useState<number>(2400000);
  const [tuitionTouched, setTuitionTouched] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [onlineMeetingUrl, setOnlineMeetingUrl] = useState('https://meet.google.com/harmony-new-class');
  const [firstSessionStart, setFirstSessionStart] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 3600_000);
    d.setHours(18, 0, 0, 0);
    return toLocalDatetimeInput(d);
  });
  const [sessionsToGenerate, setSessionsToGenerate] = useState(4);
  const [minCapacity, setMinCapacity] = useState(2);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral' | 'peach'; text: string } | null>(null);

  // Edit class modal state
  const [editingClass, setEditingClass] = useState<Record<string, unknown> | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editTuition, setEditTuition] = useState<number>(0);
  const [editStatus, setEditStatus] = useState<string>('ENROLLING');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editRoomId, setEditRoomId] = useState('');
  const [editOnlineUrl, setEditOnlineUrl] = useState('');
  const [editMinCap, setEditMinCap] = useState<number>(2);
  const [editMaxCap, setEditMaxCap] = useState<number>(5);
  const [editStartDate, setEditStartDate] = useState('');
  const [shiftSessions, setShiftSessions] = useState(false);
  const [editError, setEditError] = useState('');

  const programs = (catalogQuery.data?.programs ?? []) as Array<Record<string, unknown>>;
  const teachers = (catalogQuery.data?.teachers ?? []) as Array<Record<string, unknown>>;
  const rooms = (roomsQuery.data ?? []) as Array<Record<string, unknown>>;
  const selectedProg = programs.find((p) => p.id === programId);

  // Sync default tuition suggestion whenever program or class type changes (unless manually edited)
  useEffect(() => {
    if (!selectedProg || tuitionTouched) return;
    const suggested =
      classType === 'ONE_ON_ONE'
        ? Number(selectedProg.defaultOneOnOneTuition ?? 6000000)
        : Number(selectedProg.defaultGroupTuition ?? 2400000);
    if (Number.isFinite(suggested) && suggested > 0) {
      setCommittedTuitionFee(suggested);
    }
  }, [selectedProg, classType, tuitionTouched]);

  function suggestCodeAndName() {
    const existingCodes = new Set((classesQuery.data ?? []).map((c) => String(c.classCode).toUpperCase()));
    const subjCode = String(selectedProg?.subjectCode ?? 'HM').slice(0, 3).toUpperCase();
    const progName = String(selectedProg?.name ?? 'Lớp Nhạc Harmony');
    const progShort = String(selectedProg?.levelCode ?? selectedProg?.code ?? '')
      .split('-')[1]
      ?.slice(0, 3)
      .toUpperCase() || (classType === 'ONE_ON_ONE' ? '11' : 'CB');

    let k = 13 + (classesQuery.data?.length ?? 0);
    let candidateCode = '';
    while (k < 200) {
      const modePart = deliveryMode === 'ONLINE' ? '-ONL' : '';
      const attempt = `${subjCode}-${progShort}${modePart}-K${k}`;
      if (!existingCodes.has(attempt)) {
        candidateCode = attempt;
        break;
      }
      k += 1;
    }

    const startDt = new Date(firstSessionStart);
    const weekdayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const slotText = !Number.isNaN(startDt.getTime())
      ? `${weekdayNames[startDt.getDay()]} ${String(startDt.getHours()).padStart(2, '0')}:00`
      : '';
    const modelText = classType === 'ONE_ON_ONE' ? 'Kèm 1:1' : 'Nhóm nhỏ';
    const modeText = deliveryMode === 'ONLINE' ? 'Online' : slotText;

    return {
      code: candidateCode,
      name: `${progName} · ${modelText}${modeText ? ` ${modeText}` : ''} · K${k}`,
    };
  }

  const suggestion = selectedProg ? suggestCodeAndName() : { code: '', name: '' };
  const classCode = customCode ?? suggestion.code;
  const name = customName ?? suggestion.name;
  const firstStart = new Date(firstSessionStart);
  const classDraft = {
    programId, classCode, name, deliveryMode, classType, committedTuitionFee,
    roomId: deliveryMode === 'ONSITE' ? roomId : null,
    teacherId,
    onlineMeetingUrl: deliveryMode === 'ONLINE' ? onlineMeetingUrl : undefined,
    firstSessionStart: Number.isNaN(firstStart.getTime()) ? '' : firstStart.toISOString(),
    sessionsToGenerate,
    minCapacity: classType === 'ONE_ON_ONE' ? 1 : minCapacity,
  };
  const draftKey = JSON.stringify(classDraft);
  const canPreview = Boolean(
    programId && classCode.trim() && name.trim() && teacherId && classDraft.firstSessionStart &&
    committedTuitionFee > 0 && (deliveryMode === 'ONSITE' ? roomId : onlineMeetingUrl.trim()),
  );
  const preview = useMutation({
    mutationFn: (draft: typeof classDraft) => api.previewClass(draft),
    onError: (err) => setFormError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không xem trước được lịch.'),
  });
  const currentPreview = preview.isSuccess && JSON.stringify(preview.variables) === draftKey ? preview.data : null;
  const canCreate = Boolean(currentPreview?.sessions.length && currentPreview.sessions.every((session) => !session.issue));
  const createMutation = useMutation({
    mutationFn: () => api.createClass(classDraft),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setModalOpen(false);
      setCustomCode(null);
      setCustomName(null);
      setTuitionTouched(false);
      preview.reset();
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      const createdId = res.courseClass?.id ? String(res.courseClass.id) : '';
      toast({
        message: 'Thêm lớp thành công.',
        description: res.message,
        undoSuccessMessage: 'Đã xóa lớp vừa tạo.',
        onUndo: createdId
          ? async () => {
              await api.deleteClass(createdId);
              void qc.invalidateQueries({ queryKey: ['classes'] });
              void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể mở lớp mới.');
      preview.reset();
    },
  });

  const updateMutation = useMutation({
    onMutate: () => ({
      id: editingClass ? String(editingClass.id) : '',
      shiftUpcomingSessions: shiftSessions,
    }),
    mutationFn: () =>
      api.updateClass(String(editingClass!.id), {
        classCode: editCode,
        name: editName,
        committedTuitionFee: editTuition,
        status: editStatus,
        teacherId: editTeacherId || undefined,
        roomId: editingClass?.deliveryMode === 'ONSITE' ? editRoomId || undefined : undefined,
        onlineMeetingUrl: editingClass?.deliveryMode === 'ONLINE' ? editOnlineUrl || undefined : undefined,
        minCapacity: editingClass?.classType === 'ONE_ON_ONE' ? 1 : editMinCap,
        maxCapacity: editingClass?.classType === 'ONE_ON_ONE' ? 1 : editMaxCap,
        startDate: editStartDate ? new Date(editStartDate).toISOString() : undefined,
        shiftUpcomingSessions: shiftSessions,
      }),
    onSuccess: (res, _vars, ctx) => {
      setFeedback({ tone: 'mint', text: res.message });
      setEditingClass(null);
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      const targetId = ctx?.id || (res.courseClass?.id ? String(res.courseClass.id) : '');
      const prevSnap = res.previousSnapshot;
      toast({
        message: 'Cập nhật thông tin lớp học thành công.',
        description: res.message,
        undoSuccessMessage: 'Đã khôi phục thông tin lớp học.',
        onUndo:
          targetId && prevSnap
            ? async () => {
                await api.updateClass(targetId, {
                  ...prevSnap,
                  shiftUpcomingSessions: Boolean(ctx?.shiftUpcomingSessions),
                });
                void qc.invalidateQueries({ queryKey: ['classes'] });
                void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
                void qc.invalidateQueries({ queryKey: ['master-calendar'] });
                void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
              }
            : undefined,
      });
    },
    onError: (err) => {
      setEditError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật thông tin lớp.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteClass(id),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Xóa lớp học thành công.',
        description: res.message,
        undoSuccessMessage: `Đã khôi phục lớp ${res.classCode}.`,
        onUndo: res.restorePayload
          ? async () => {
              await api.createClass(res.restorePayload!);
              void qc.invalidateQueries({ queryKey: ['classes'] });
              void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err, id) => {
      if (err instanceof ApiError && err.status === 409) {
        confirmAction({
          title: 'Không thể xóa vĩnh viễn lớp đã có ghi danh',
          description:
            err.serverMessage ||
            'Lớp đã phát sinh hồ sơ học viên hoặc lịch sử học bù. Bạn có muốn chuyển lớp sang trạng thái "Đã hủy" để giữ toàn vẹn dữ liệu kế toán?',
          confirmText: 'Chuyển sang Đã hủy',
          danger: true,
          onConfirm: () =>
            api.updateClass(id, { status: 'CANCELLED' }).then((res) => {
              setFeedback({ tone: 'peach', text: res.message });
              void qc.invalidateQueries({ queryKey: ['classes'] });
              void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
              const prevStatus = res.previousSnapshot?.status;
              toast({
                message: 'Đã chuyển lớp sang trạng thái Đã hủy.',
                undoSuccessMessage: 'Đã hoàn tác hủy lớp.',
                onUndo: prevStatus
                  ? async () => {
                      await api.updateClass(id, { status: prevStatus });
                      void qc.invalidateQueries({ queryKey: ['classes'] });
                      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
                      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
                      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
                    }
                  : undefined,
              });
            }),
        });
        return;
      }
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể xóa lớp học.',
      });
    },
  });

  function openEditModal(c: Record<string, unknown>) {
    const primaryRoom = c.primaryRoom as Record<string, unknown> | null;
    const primaryTeacher = c.primaryTeacher as Record<string, unknown> | null;
    setEditError('');
    setEditingClass(c);
    setEditCode(String(c.classCode ?? ''));
    setEditName(String(c.name ?? ''));
    setEditTuition(Number(c.committedTuitionFee ?? 0));
    setEditStatus(String(c.status ?? 'ENROLLING'));
    setEditTeacherId(String(primaryTeacher?.id ?? ''));
    setEditRoomId(String(primaryRoom?.id ?? ''));
    setEditOnlineUrl(String(c.onlineMeetingUrl ?? ''));
    setEditMinCap(Number(c.minCapacity ?? 2));
    setEditMaxCap(Number(c.maxCapacity ?? 5));
    setEditStartDate(toLocalDatetimeInput(c.startDate as string));
    setShiftSessions(false);
  }

  function handleDeleteClass(c: Record<string, unknown>) {
    const id = String(c.id);
    const code = String(c.classCode);
    const className = String(c.name);
    const enrolled = Number(c.enrollmentsCount ?? c.occupiedSeats ?? 0);

    if (enrolled > 0 || c.canHardDelete === false) {
      confirmAction({
        title: `Hủy lớp ${code}?`,
        description: `Lớp "${className}" hiện đã có ${enrolled} học viên ghi danh nên không thể xóa vĩnh viễn. Chuyển sang trạng thái "Đã hủy" sẽ giải phóng lịch phòng/giảng viên sắp tới và bảo toàn biên nhận tài chính.`,
        confirmText: 'Chuyển sang Đã hủy',
        danger: true,
        onConfirm: () =>
          api.updateClass(id, { status: 'CANCELLED' }).then((res) => {
            setFeedback({ tone: 'peach', text: res.message });
            void qc.invalidateQueries({ queryKey: ['classes'] });
            void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
            void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
          }),
      });
      return;
    }

    confirmAction({
      title: `Xóa vĩnh viễn lớp ${code}?`,
      description: `Lớp "${className}" chưa có học viên ghi danh. Thao tác này sẽ xóa vĩnh viễn lớp và toàn bộ buổi học nháp, không thể hoàn tác.`,
      confirmText: 'Xóa vĩnh viễn lớp',
      danger: true,
      onConfirm: () => deleteMutation.mutateAsync(id),
    });
  }

  const classes = useMemo(() => {
    const list = classesQuery.data ?? [];
    if (modeFilter === 'ALL') return list;
    return list.filter((c) => c.deliveryMode === modeFilter);
  }, [classesQuery.data, modeFilter]);

  return (
    <>
      <PageHeader
        title="Quản lý lớp học & Sinh lịch"
        subtitle="Kiểm tra sức chứa phòng đàn/nhạc cụ tốt, đệm chuyển ca 10 phút và khung giờ 08:00–21:00."
        actions={
          canManage && (
            <>
              <button
                type="button"
                className={`hm-btn ${editMode ? 'hm-btn-primary' : 'hm-btn-secondary'}`}
                onClick={() => setEditMode((v) => !v)}
              >
                <EditIcon size={16} />
                {editMode ? 'Xong chỉnh sửa' : 'Chỉnh sửa'}
              </button>
              <button
                type="button"
                className="hm-btn hm-btn-primary"
                onClick={() => {
                  setFormError('');
                  preview.reset();
                  setTuitionTouched(false);
                  const initProg = programId ? programs.find((p) => p.id === programId) : programs[0];
                  if (!programId && programs[0]) setProgramId(String(programs[0].id));
                  if (!teacherId && teachers[0]) setTeacherId(String(teachers[0].id));
                  if (!roomId && rooms[0]) setRoomId(String(rooms[0].id));
                  if (initProg) {
                    setCommittedTuitionFee(
                      classType === 'ONE_ON_ONE'
                        ? Number(initProg.defaultOneOnOneTuition ?? 6000000)
                        : Number(initProg.defaultGroupTuition ?? 2400000),
                    );
                  }
                  setModalOpen(true);
                }}
              >
                <PlusIcon />
                Tạo lớp & Sinh lịch
              </button>
            </>
          )
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}
      {editMode && (
        <NoticeBanner tone="brand">
          Đang bật chế độ chỉnh sửa lớp học — chọn “Chỉnh sửa” hoặc “Xóa lớp” ngay trên từng dòng lớp.
        </NoticeBanner>
      )}

      <div className="hm-card">
        <div className="hm-toolbar">
          <SegmentedFilter
            ariaLabel="Lọc lớp theo hình thức học"
            value={modeFilter}
            options={[
              { value: 'ALL', label: `Tất cả (${(classesQuery.data ?? []).length})` },
              {
                value: 'ONSITE',
                label: `Tại trung tâm (${(classesQuery.data ?? []).filter((c) => c.deliveryMode === 'ONSITE').length})`,
              },
              {
                value: 'ONLINE',
                label: `Trực tuyến (${(classesQuery.data ?? []).filter((c) => c.deliveryMode === 'ONLINE').length})`,
              },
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
            <table className={`hm-table hm-table-responsive ${editMode ? 'hm-table-compact' : ''}`}>
              <thead>
                <tr>
                  <th>Lớp & Chương trình</th>
                  <th>Hình thức</th>
                  <th>Phòng / Giảng viên</th>
                  <th>Sĩ số & Sức chứa đàn</th>
                  {canManage && <th>Học phí trọn khóa</th>}
                  <th>Trạng thái</th>
                  {canManage && editMode && <th>Thao tác</th>}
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
                    <tr
                      key={String(c.id)}
                      className="hm-clickable-row"
                      onClick={() => {
                        if (!editMode) navigate(`/app/classes/${String(c.id)}`);
                      }}
                    >
                      <td data-label="Lớp & Chương trình">
                        <div className="hm-class-cell">
                          <span className="hm-subj-bar" style={{ background: subjectColorVar(String(c.subjectCode)) }} />
                          <div>
                            <Link
                              to={`/app/classes/${String(c.id)}`}
                              className="hm-entity-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <strong>
                                {String(c.name)} ({String(c.classCode)})
                              </strong>
                            </Link>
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
                        {Boolean(c.limitingNote) && <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(c.limitingNote)}</div>}
                      </td>
                      {canManage && (
                        <td className="tabular" data-label="Học phí trọn khóa">
                          <strong>{c.committedTuitionFee != null ? formatVnd(Number(c.committedTuitionFee)) : '—'}</strong>
                        </td>
                      )}
                      <td data-label="Trạng thái">
                        <StatusPill
                          tone={
                            st === 'ONGOING'
                              ? 'mint'
                              : st === 'ENROLLING'
                                ? 'brand'
                                : st === 'PREPARING'
                                  ? 'cream'
                                  : st === 'CANCELLED'
                                    ? 'coral'
                                    : 'neutral'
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
                      {canManage && editMode && (
                        <td data-label="Thao tác" onClick={(e) => e.stopPropagation()}>
                          <div className="hm-row-actions-inline">
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() => openEditModal(c)}
                            >
                              <EditIcon size={14} />
                              Chỉnh sửa
                            </button>
                            <button
                              type="button"
                              className="hm-btn hm-btn-danger hm-btn-sm"
                              onClick={() => handleDeleteClass(c)}
                            >
                              <TrashIcon size={14} />
                              Xóa lớp
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Class Modal */}
      <Modal
        open={modalOpen}
        onCancel={() => { setModalOpen(false); preview.reset(); }}
        footer={null}
        width={860}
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
                onChange={(v) => {
                  setProgramId(v);
                  setTuitionTouched(false);
                }}
                options={programs.map((p) => ({
                  value: String(p.id),
                  label: `${String(p.name)} (${String(p.subjectName)} · ${String(p.levelName)})`,
                }))}
              />
            </div>

            <div>
              <div className="hm-form-label-row">
                <label htmlFor="cls-code" style={{ fontSize: 13, fontWeight: 600 }}>Mã lớp & Tên lớp hiển thị *</label>
                <button
                  type="button"
                  className="hm-btn-ai-suggest"
                  onClick={() => { setCustomCode(null); setCustomName(null); }}
                  disabled={!selectedProg}
                  title="Tự động gợi ý mã lớp và tên lớp không trùng lặp"
                >
                  <SparklesIcon size={14} />
                  <span>Gợi ý</span>
                </button>
              </div>
              <div className="hm-grid-2-uneven">
                <Input
                  id="cls-code"
                  aria-label="Mã lớp"
                  placeholder="VD: PN-CB1-K18"
                  value={classCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                />
                <Input
                  id="cls-name"
                  aria-label="Tên lớp hiển thị"
                  placeholder="VD: Piano Cơ bản · K18"
                  value={name}
                  onChange={(e) => setCustomName(e.target.value)}
                />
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
                  onChange={(v) => {
                    setClassType(v);
                    setTuitionTouched(false);
                  }}
                  options={[
                    { value: 'GROUP', label: 'Nhóm nhỏ (2–5 HV)' },
                    { value: 'ONE_ON_ONE', label: 'Kèm 1:1' },
                  ]}
                />
              </div>
            </div>

            <div>
              <label htmlFor="cls-tuition" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Học phí trọn khóa (₫) *
              </label>
              <InputNumber
                id="cls-tuition"
                style={{ width: '100%' }}
                min={100000}
                step={100000}
                value={committedTuitionFee}
                onChange={(v) => {
                  setTuitionTouched(true);
                  setCommittedTuitionFee(Number(v ?? 0));
                }}
              />
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 3 }}>
                Tham số chương trình chỉ là mức gợi ý ban đầu — bạn có thể điều chỉnh học phí riêng cho lớp này.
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
              <Button onClick={() => { setModalOpen(false); preview.reset(); }}>Hủy</Button>
              <Button disabled={!canPreview || createMutation.isPending} loading={preview.isPending}
                onClick={() => { setFormError(''); preview.mutate(classDraft); }}>
                Xem trước lịch
              </Button>
              <Button type="primary" disabled={!canCreate || preview.isPending} loading={createMutation.isPending}
                onClick={() => { setFormError(''); createMutation.mutate(); }}>
                Xác nhận mở lớp & Sinh lịch
              </Button>
            </div>
          </div>

          <aside className="hm-context-panel">
            <strong style={{ fontSize: 15 }}>Kiểm tra điều kiện mở lớp</strong>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', display: 'grid', gap: 8 }}>
              <div>• Chương trình: <strong>{selectedProg ? String(selectedProg.name) : 'Chưa chọn'}</strong></div>
              <div>
                • Học phí khóa này:{' '}
                <strong className="tabular">{committedTuitionFee > 0 ? formatVnd(committedTuitionFee) : '—'}</strong>
              </div>
              {currentPreview ? (
                <div aria-live="polite">
                  <p><strong>{currentPreview.sessions.length} buổi sẽ xếp</strong> · {currentPreview.committedSessionsCount} buổi cam kết của khóa</p>
                  {currentPreview.needsApproval && (
                    <NoticeBanner tone="cream">Cần Quản lý duyệt mức sĩ số tối thiểu để bắt đầu tuyển sinh.</NoticeBanner>
                  )}
                  <ol style={{ paddingInlineStart: 22, marginBlock: 8 }}>
                    {currentPreview.sessions.map((item) => (
                      <li key={item.sessionNumber} style={{ marginBottom: 8 }}>
                        <strong>{formatDateVi(item.startTime)} · {formatClock(item.startTime)}–{formatClock(item.endTime)}</strong>
                        <div>{item.topicTitle} · {item.effectiveCapacity} chỗ</div>
                        {item.issue && <div style={{ color: 'var(--coral-fg)' }}>{item.issue}</div>}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <p>Điền thông tin rồi xem trước lịch để kiểm tra phòng, giảng viên và sức chứa từng buổi.</p>
              )}
            </div>
          </aside>
        </div>
      </Modal>

      {/* Edit Class Modal */}
      <Modal
        open={Boolean(editingClass)}
        onCancel={() => setEditingClass(null)}
        footer={null}
        width={640}
        title={editingClass ? `Chỉnh sửa lớp ${String(editingClass.classCode)}` : ''}
      >
        {editingClass && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 8 }}>
            <div className="hm-grid-2-uneven">
              <div>
                <label htmlFor="ed-code" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mã lớp *</label>
                <Input id="ed-code" value={editCode} onChange={(e) => setEditCode(e.target.value)} />
              </div>
              <div>
                <label htmlFor="ed-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên lớp hiển thị *</label>
                <Input id="ed-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
            </div>

            <div className="hm-grid-2">
              <div>
                <label htmlFor="ed-tuition" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Học phí trọn khóa (₫) *</label>
                <InputNumber
                  id="ed-tuition"
                  style={{ width: '100%' }}
                  min={100000}
                  step={100000}
                  value={editTuition}
                  onChange={(v) => setEditTuition(Number(v ?? 0))}
                />
              </div>
              <div>
                <label htmlFor="ed-status" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Trạng thái lớp</label>
                <Select
                  id="ed-status"
                  style={{ width: '100%' }}
                  value={editStatus}
                  onChange={setEditStatus}
                  options={[
                    { value: 'PREPARING', label: 'Chờ duyệt mở' },
                    { value: 'ENROLLING', label: 'Đang tuyển sinh' },
                    { value: 'ONGOING', label: 'Đang học' },
                    { value: 'COMPLETED', label: 'Hoàn thành' },
                    { value: 'CANCELLED', label: 'Đã hủy' },
                  ]}
                />
              </div>
            </div>

            <div className="hm-grid-2">
              <div>
                <label htmlFor="ed-teacher" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Giảng viên chính</label>
                <Select
                  id="ed-teacher"
                  style={{ width: '100%' }}
                  value={editTeacherId || undefined}
                  onChange={setEditTeacherId}
                  options={teachers.map((t) => ({ value: String(t.id), label: String(t.fullName) }))}
                />
              </div>

              {editingClass.deliveryMode === 'ONSITE' ? (
                <div>
                  <label htmlFor="ed-room" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Phòng đàn</label>
                  <Select
                    id="ed-room"
                    style={{ width: '100%' }}
                    value={editRoomId || undefined}
                    onChange={setEditRoomId}
                    options={rooms.map((r) => ({
                      value: String(r.id),
                      label: `${String(r.roomCode)} · ${String(r.name)}`,
                    }))}
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="ed-url" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Link lớp trực tuyến</label>
                  <Input id="ed-url" value={editOnlineUrl} onChange={(e) => setEditOnlineUrl(e.target.value)} />
                </div>
              )}
            </div>

            <div className="hm-grid-3-form">
              <div>
                <label htmlFor="ed-start" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Ngày khai giảng</label>
                <input
                  id="ed-start"
                  type="datetime-local"
                  className="hm-input"
                  style={{ width: '100%' }}
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                />
              </div>
              {editingClass.classType === 'GROUP' && (
                <>
                  <div>
                    <label htmlFor="ed-min" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Sĩ số tối thiểu</label>
                    <InputNumber id="ed-min" min={1} max={10} style={{ width: '100%' }} value={editMinCap} onChange={(v) => setEditMinCap(Number(v ?? 2))} />
                  </div>
                  <div>
                    <label htmlFor="ed-max" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Sĩ số tối đa</label>
                    <InputNumber id="ed-max" min={1} max={10} style={{ width: '100%' }} value={editMaxCap} onChange={(v) => setEditMaxCap(Number(v ?? 5))} />
                  </div>
                </>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" checked={shiftSessions} onChange={(e) => setShiftSessions(e.target.checked)} />
              Tự động tịnh tiến lịch các buổi sắp diễn ra theo ngày khai giảng mới
            </label>

            {editError && <NoticeBanner tone="coral">{editError}</NoticeBanner>}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="hm-btn hm-btn-danger hm-btn-sm"
                onClick={() => {
                  const target = editingClass;
                  setEditingClass(null);
                  handleDeleteClass(target);
                }}
              >
                <TrashIcon size={14} />
                Xóa / Hủy lớp
              </button>

              <div style={{ display: 'flex', gap: 10 }}>
                <Button onClick={() => setEditingClass(null)}>Đóng</Button>
                <Button
                  type="primary"
                  loading={updateMutation.isPending}
                  onClick={() => {
                    setEditError('');
                    if (editStatus === 'CANCELLED' || shiftSessions) {
                      confirmAction({
                        title: editStatus === 'CANCELLED' ? `Xác nhận hủy lớp ${editCode}?` : `Xác nhận tịnh tiến lịch lớp ${editCode}?`,
                        description:
                          editStatus === 'CANCELLED'
                            ? 'Lớp sẽ chuyển sang Đã hủy và các buổi chưa diễn ra sẽ được hủy.'
                            : 'Thời gian các buổi sắp diễn ra sẽ thay đổi tương ứng theo ngày khai giảng mới (kiểm tra trùng phòng và giảng viên).',
                        confirmText: editStatus === 'CANCELLED' ? 'Hủy lớp' : 'Lưu & cập nhật lịch',
                        danger: editStatus === 'CANCELLED',
                        onConfirm: () => updateMutation.mutateAsync(),
                      });
                      return;
                    }
                    updateMutation.mutate();
                  }}
                >
                  Lưu thay đổi
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function SchedulePage({ user }: { user: User }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const canAdjust = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';

  const [calView, setCalView] = useState<'week' | 'month' | 'list'>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [calSelectedSession, setCalSelectedSession] = useState<Record<string, unknown> | null>(null);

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
  const toast = useToast();

  const range = useMemo(
    () => getCalendarRange(calView === 'month' ? 'month' : 'week', anchorDate),
    [calView, anchorDate],
  );

  const scheduleQuery = useQuery({
    queryKey: ['weekly-schedule', roomFilter, range.from.toISOString(), range.to.toISOString()],
    queryFn: () =>
      api.weeklySchedule({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        roomId: roomFilter || undefined,
      }),
  });
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });

  const adjustMutation = useMutation({
    onMutate: () =>
      selectedSession
        ? {
            sessionId: String(selectedSession.id),
            action: adjustAction,
            prev: {
              action: 'UPDATE' as const,
              roomId: selectedSession.roomId ? String(selectedSession.roomId) : undefined,
              teacherId: selectedSession.teacherId ? String(selectedSession.teacherId) : undefined,
              startTime: String(selectedSession.startTime),
              endTime: String(selectedSession.endTime),
              reason: 'Hoàn tác điều chỉnh buổi học',
            },
          }
        : null,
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
    onSuccess: (res, _vars, ctx) => {
      setAdjustSuccess(res.message);
      setSelectedSession(null);
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Cập nhật lịch buổi học thành công.',
        description: res.message,
        undoSuccessMessage: 'Đã hoàn tác điều chỉnh buổi học.',
        onUndo:
          ctx?.action === 'UPDATE' && ctx.sessionId
            ? async () => {
                await api.adjustSession(ctx.sessionId, ctx.prev);
                void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
                void qc.invalidateQueries({ queryKey: ['master-calendar'] });
                void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
              }
            : undefined,
      });
    },
    onError: (err) => {
      setAdjustErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể điều chỉnh buổi học.');
    },
  });

  const sessions = scheduleQuery.data ?? [];
  const rooms = (roomsQuery.data ?? []) as Array<Record<string, unknown>>;
  const teachers = (catalogQuery.data?.teachers ?? []) as Array<Record<string, unknown>>;

  const calEvents: HarmonyCalEvent[] = useMemo(
    () =>
      sessions.map((s) => ({
        id: String(s.id),
        title: `${String(s.classCode)} · Buổi ${Number(s.sessionNumber)}`,
        subtitle: `${String(s.topicTitle)} · ${String(s.roomName)} · ${String(s.teacherName)}`,
        startTime: String(s.startTime),
        endTime: String(s.endTime),
        tone: s.status === 'LOCKED' ? 'neutral' : s.status === 'POSTPONED' ? 'cream' : s.deliveryMode === 'ONLINE' ? 'brand' : 'mint',
        accentColor: subjectColorVar(String(s.subjectCode)),
        badgeText: s.status === 'LOCKED' ? 'Hoàn thành' : s.status === 'POSTPONED' ? 'Đã hoãn' : `${Number(s.occupiedSeats)}/${Number(s.effectiveCapacity)} chỗ`,
        raw: s,
      })),
    [sessions],
  );

  function openSessionModal(s: Record<string, unknown>) {
    setAdjustErr('');
    setSelectedSession(s);
    setAdjustRoomId(String(s.roomId ?? ''));
    setAdjustTeacherId(String(s.teacherId ?? ''));
    setAdjustAction('UPDATE');
    setAdjustReason('');
    setAdjustStart(toLocalDatetimeInput(String(s.startTime)));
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
        subtitle="Theo dõi thời khóa biểu theo tuần/tháng, kiểm tra sức chứa đàn thực tế và xử lý đổi phòng / dạy thay / hoãn buổi."
        actions={
          <SegmentedFilter
            ariaLabel="Chế độ xem lịch giảng dạy"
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
          <span className="hm-pill tone-brand tabular">{sessions.length} buổi trong khung đang xem</span>
        </div>

        {scheduleQuery.isPending ? (
          calView === 'list' ? <TableCardSkeleton rows={5} /> : <CalendarSkeleton />
        ) : scheduleQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void scheduleQuery.refetch()}>
            Chưa tải được lịch tuần.
          </NoticeBanner>
        ) : calView !== 'list' ? (
          <HarmonyCalendar
            events={calEvents}
            view={calView}
            anchorDate={anchorDate}
            onAnchorDateChange={setAnchorDate}
            onEventClick={(ev) => setCalSelectedSession(ev.raw as Record<string, unknown>)}
          />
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
                          <Link to={`/app/classes/${String(s.classId)}`} className="hm-entity-link">
                            <strong>
                              {String(s.className)} · Buổi {Number(s.sessionNumber)}
                            </strong>
                          </Link>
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

      <Modal
        open={Boolean(calSelectedSession)}
        onCancel={() => setCalSelectedSession(null)}
        footer={null}
        title={
          calSelectedSession
            ? `${String(calSelectedSession.className)} (${String(calSelectedSession.classCode)}) · Buổi ${Number(calSelectedSession.sessionNumber)}`
            : ''
        }
      >
        {calSelectedSession && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <div className="hm-context-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>
                  {formatClock(String(calSelectedSession.startTime))} – {formatClock(String(calSelectedSession.endTime))} ·{' '}
                  {formatDateVi(String(calSelectedSession.startTime))}
                </strong>
                <StatusPill
                  tone={
                    calSelectedSession.status === 'LOCKED'
                      ? 'neutral'
                      : calSelectedSession.status === 'POSTPONED'
                        ? 'cream'
                        : 'mint'
                  }
                >
                  {calSelectedSession.status === 'LOCKED'
                    ? 'Hoàn thành'
                    : calSelectedSession.status === 'POSTPONED'
                      ? 'Đã hoãn'
                      : 'Sắp diễn ra'}
                </StatusPill>
              </div>
              <div>Chủ đề: <strong>{String(calSelectedSession.topicTitle)}</strong></div>
              <div>Phòng / Giảng viên: {String(calSelectedSession.roomName)} · GV: {String(calSelectedSession.teacherName)}</div>
              <div>
                Sĩ số: {Number(calSelectedSession.occupiedSeats)}/{Number(calSelectedSession.effectiveCapacity)} chỗ (còn{' '}
                {Number(calSelectedSession.remainingSeats)})
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Link
                to={`/app/classes/${String(calSelectedSession.classId)}`}
                className="hm-btn hm-btn-secondary hm-btn-sm"
                onClick={() => setCalSelectedSession(null)}
              >
                Chi tiết lớp
              </Link>
              {(user.role === 'MANAGER' || user.role === 'TEACHER') && (
                <button
                  type="button"
                  className="hm-btn hm-btn-secondary hm-btn-sm"
                  onClick={() => {
                    const sid = String(calSelectedSession.id);
                    setCalSelectedSession(null);
                    navigate(`/app/attendance?sessionId=${encodeURIComponent(sid)}`);
                  }}
                >
                  <CheckSquareIcon size={14} />
                  Điểm danh
                </button>
              )}
              {calSelectedSession.deliveryMode === 'ONLINE' && (
                <button
                  type="button"
                  className="hm-btn hm-btn-primary hm-btn-sm"
                  onClick={() => {
                    const sid = String(calSelectedSession.id);
                    setCalSelectedSession(null);
                    void handleOpenLink(sid);
                  }}
                >
                  <VideoIcon size={14} />
                  Link học
                </button>
              )}
              {canAdjust && calSelectedSession.status === 'SCHEDULED' && (
                <button
                  type="button"
                  className="hm-btn hm-btn-primary hm-btn-sm"
                  onClick={() => {
                    const target = calSelectedSession;
                    setCalSelectedSession(null);
                    openSessionModal(target);
                  }}
                >
                  Điều chỉnh buổi
                </button>
              )}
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
