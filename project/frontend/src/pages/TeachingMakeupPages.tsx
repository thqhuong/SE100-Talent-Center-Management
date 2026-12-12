import { useEffect, useState } from 'react';
import { Button, Input, InputNumber, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, type SkillLevel, type User } from '../api';
import { CheckIcon, PlusIcon, XIcon } from '../components/Icons';
import { useToast } from '../components/ToastContext';
import { printProgressDocument } from '../utils/printDocument';
import {
  CardGridSkeleton,
  classTypeLabel,
  EmptyState,
  formatClock,
  formatDateTimeVi,
  formatDateVi,
  makeupStatusMeta,
  modeLabel,
  NoticeBanner,
  PageHeader,
  SegmentedFilter,
  StatusPill,
  TableCardSkeleton,
  useConfirmAction,
} from '../components/UiPrimitives';

const LEVEL_OPTIONS: Array<{ value: SkillLevel; label: string }> = [
  { value: 'NOT_ASSESSED', label: 'Chưa đánh giá' },
  { value: 'PRACTICING', label: 'Đang luyện' },
  { value: 'ACHIEVED', label: 'Đạt' },
];

export function AttendancePage({ user }: { user: User }) {
  const [searchParams] = useSearchParams();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();

  const sessionsQuery = useQuery({ queryKey: ['weekly-schedule', 'att'], queryFn: () => api.weeklySchedule() });
  const [selectedSessionId, setSelectedSessionId] = useState(searchParams.get('sessionId') ?? '');

  useEffect(() => {
    const qId = searchParams.get('sessionId');
    if (qId) setSelectedSessionId(qId);
    else if (!selectedSessionId && (sessionsQuery.data ?? []).length > 0) {
      setSelectedSessionId(String(sessionsQuery.data![0].id));
    }
  }, [searchParams, sessionsQuery.data, selectedSessionId]);

  const rosterQuery = useQuery({
    queryKey: ['session-roster', selectedSessionId],
    queryFn: () => api.sessionRoster(selectedSessionId),
    enabled: Boolean(selectedSessionId),
  });

  const [draftEntries, setDraftEntries] = useState<
    Array<{
      studentId: string;
      studentName: string;
      studentCode: string;
      enrollmentId: string;
      entryType: string;
      makeupBookingId: string | null;
      hasValidLeaveNotice: boolean;
      leaveReason: string | null;
      status: 'PRESENT' | 'ABSENT';
      note: string;
      assessments: Array<{
        skillReferenceId: string;
        skillName: string;
        practiceSegment: string;
        level: SkillLevel;
        comment: string;
      }>;
    }>
  >([]);

  useEffect(() => {
    if (!rosterQuery.data) return;
    const rows = rosterQuery.data.roster.map((r) => ({
      studentId: String(r.studentId),
      studentName: String(r.studentName),
      studentCode: String(r.studentCode),
      enrollmentId: String(r.enrollmentId),
      entryType: String(r.entryType),
      makeupBookingId: r.makeupBookingId ? String(r.makeupBookingId) : null,
      hasValidLeaveNotice: Boolean(r.hasValidLeaveNotice),
      leaveReason: r.leaveReason ? String(r.leaveReason) : null,
      status: (r.attendanceStatus === 'ABSENT' ? 'ABSENT' : 'PRESENT') as 'PRESENT' | 'ABSENT',
      note: String(r.attendanceNote ?? ''),
      assessments: ((r.assessments as Array<Record<string, unknown>>) ?? []).map((a) => ({
        skillReferenceId: String(a.skillReferenceId),
        skillName: String(a.skillName),
        practiceSegment: String(a.practiceSegment ?? ''),
        level: (String(a.level ?? 'NOT_ASSESSED') as SkillLevel),
        comment: String(a.comment ?? ''),
      })),
    }));
    setDraftEntries(rows);
  }, [rosterQuery.data]);

  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);
  const [editModalStudent, setEditModalStudent] = useState<{ studentId: string; studentName: string; currentStatus: string } | null>(null);
  const [editProposedStatus, setEditProposedStatus] = useState<'PRESENT' | 'ABSENT'>('PRESENT');
  const [editReason, setEditReason] = useState('');

  const lockMutation = useMutation({
    mutationFn: () =>
      api.lockAttendance(
        selectedSessionId,
        draftEntries.map((e) => ({
          studentId: e.studentId,
          enrollmentId: e.enrollmentId,
          makeupBookingId: e.makeupBookingId,
          status: e.status,
          note: e.note,
          assessments: e.status === 'ABSENT' ? [] : e.assessments,
        })),
      ),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['session-roster', selectedSessionId] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['makeup-rights'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Chốt điểm danh & đánh giá thành công.',
        description: res.message,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể chốt điểm danh.' }),
  });

  const requestEditMutation = useMutation({
    mutationFn: () =>
      api.requestPostLockEdit(selectedSessionId, {
        editKind: 'ATTENDANCE',
        studentId: editModalStudent!.studentId,
        proposedStatus: editProposedStatus,
        reason: editReason,
      }),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setEditModalStudent(null);
      setEditReason('');
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Gửi đề nghị sửa điểm danh thành công.',
        description: res.message,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không gửi được đề nghị sửa.' }),
  });

  const session = rosterQuery.data?.session;
  const isLocked = session?.status === 'LOCKED';
  const isScheduled = session?.status === 'SCHEDULED';
  const isReadonly = !isScheduled;
  const canLock = user.role === 'TEACHER' || user.role === 'MANAGER';
  const sessionStatusLabel =
    session?.status === 'LOCKED'
      ? 'Hoàn thành'
      : session?.status === 'POSTPONED'
        ? 'Đã hoãn'
        : session?.status === 'CANCELLED'
          ? 'Đã hủy'
          : session?.status === 'REPLACED'
            ? 'Đã thay thế'
            : 'Sẵn sàng điểm danh';

  return (
    <>
      <PageHeader
        title="Điểm danh & Đánh giá tiến bộ buổi học"
        subtitle="Chốt Có mặt/Vắng và đánh giá 3 mức (Chưa đánh giá · Đang luyện · Đạt); học viên vắng không phát sinh đánh giá."
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-card" style={{ display: 'grid', gap: 18 }}>
        <div className="hm-toolbar" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%', flex: '1 1 280px' }}>
            <label htmlFor="att-session-select" style={{ fontSize: 13.5, fontWeight: 600 }}>Chọn buổi học:</label>
            <Select
              id="att-session-select"
              className="hm-select-responsive"
              value={selectedSessionId || undefined}
              onChange={(v) => { setSelectedSessionId(v); setFeedback(null); }}
              options={(sessionsQuery.data ?? []).map((s) => ({
                value: String(s.id),
                label: `${String(s.classCode)} · Buổi ${Number(s.sessionNumber)} (${formatClock(String(s.startTime))} ${formatDateVi(String(s.startTime))}) [${s.status === 'LOCKED' ? 'Hoàn thành' : 'Mở'}]`,
              }))}
            />
          </div>
          {session && (
            <StatusPill tone={isScheduled ? 'mint' : isLocked ? 'neutral' : 'peach'}>
              {sessionStatusLabel}
            </StatusPill>
          )}
        </div>

        {session && (
          <div className="hm-context-panel" style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' }}>
            <div>
              <strong>
                {String(session.className)} · Buổi {Number(session.sessionNumber)} ({String(session.topicTitle)})
              </strong>
              <div style={{ fontSize: 13, color: 'var(--ink-3)', marginTop: 2 }}>
                {formatClock(String(session.startTime))} – {formatClock(String(session.endTime))} · {formatDateVi(String(session.startTime))} · {String(session.roomName)} · GV: {String(session.teacherName)}
              </div>
            </div>
            {canLock && isScheduled && draftEntries.length > 0 && (
              <Button
                type="primary"
                loading={lockMutation.isPending}
                onClick={() =>
                  confirmAction({
                    title: 'Hoàn thành điểm danh & khóa sổ buổi học?',
                    description:
                      'Sau khi đánh dấu Hoàn thành, buổi học sẽ tự động cấp quyền học bù (nếu đủ điều kiện báo nghỉ) và mọi chỉnh sửa về sau cần trình Quản lý phê duyệt.',
                    confirmText: 'Hoàn thành buổi học',
                    onConfirm: () => lockMutation.mutateAsync(),
                  })
                }
              >
                Hoàn thành điểm danh & Lưu tiến bộ
              </Button>
            )}
          </div>
        )}

        {sessionsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void sessionsQuery.refetch()}>
            Chưa tải được danh sách buổi học.
          </NoticeBanner>
        ) : rosterQuery.isPending ? (
          <TableCardSkeleton rows={4} />
        ) : rosterQuery.isError ? (
          <NoticeBanner tone="coral">Bạn không có quyền truy cập buổi học này hoặc chưa tải được dữ liệu.</NoticeBanner>
        ) : draftEntries.length === 0 ? (
          <EmptyState title="Buổi học chưa có học viên ghi danh" />
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {draftEntries.map((entry, idx) => (
              <div
                key={entry.studentId}
                style={{
                  border: '1px solid var(--border-frame)',
                  borderRadius: 14,
                  padding: '16px 18px',
                  background: entry.status === 'ABSENT' ? 'var(--bg-canvas)' : 'var(--bg-surface)',
                  display: 'grid',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>{entry.studentName}</strong>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>{entry.studentCode}</span>
                    {entry.entryType === 'MAKEUP' && <StatusPill tone="brand">Học bù</StatusPill>}
                    {entry.hasValidLeaveNotice && <StatusPill tone="peach">Đã báo nghỉ ≥24h</StatusPill>}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <SegmentedFilter
                      ariaLabel={`Điểm danh cho ${entry.studentName}`}
                      disabled={isReadonly}
                      value={entry.status}
                      options={[
                        { value: 'PRESENT', label: 'Có mặt' },
                        { value: 'ABSENT', label: 'Vắng mặt' },
                      ]}
                      onChange={(nextStatus) => {
                        if (isReadonly) return;
                        setDraftEntries((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, status: nextStatus } : item)),
                        );
                      }}
                    />

                    {isLocked && canLock && (
                      <button
                        type="button"
                        className="hm-btn hm-btn-secondary hm-btn-sm"
                        onClick={() => {
                          setEditModalStudent({
                            studentId: entry.studentId,
                            studentName: entry.studentName,
                            currentStatus: entry.status,
                          });
                          setEditProposedStatus(entry.status === 'ABSENT' ? 'PRESENT' : 'ABSENT');
                        }}
                      >
                        Đề nghị sửa sau chốt
                      </button>
                    )}
                  </div>
                </div>

                {entry.status === 'ABSENT' ? (
                  <NoticeBanner tone="cream">
                    Học viên Vắng mặt không phát sinh đánh giá tiến bộ.{' '}
                    {entry.leaveReason ? `Lý do báo nghỉ: "${entry.leaveReason}".` : ''}
                  </NoticeBanner>
                ) : (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {entry.assessments.map((sk, skIdx) => (
                      <div key={sk.skillReferenceId} className="hm-skill-eval-row">
                        <div>
                          <strong style={{ fontSize: 13.5 }}>{sk.skillName}</strong>
                          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{sk.practiceSegment}</div>
                        </div>

                        <div
                          className="hm-level-group"
                          role="group"
                          aria-label={`Đánh giá kỹ năng ${sk.skillName} cho ${entry.studentName}`}
                        >
                          {LEVEL_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={isReadonly}
                              aria-pressed={sk.level === opt.value}
                              className={`hm-level-btn ${sk.level === opt.value ? `active-${opt.value}` : ''}`}
                              onClick={() => {
                                setDraftEntries((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          assessments: item.assessments.map((a, ai) =>
                                            ai === skIdx ? { ...a, level: opt.value } : a,
                                          ),
                                        }
                                      : item,
                                  ),
                                );
                              }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <Input
                          aria-label={`Nhận xét kỹ năng ${sk.skillName} cho ${entry.studentName}`}
                          disabled={isReadonly}
                          placeholder="Nhận xét chuyên môn ngắn…"
                          value={sk.comment}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftEntries((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      assessments: item.assessments.map((a, ai) =>
                                        ai === skIdx ? { ...a, comment: val } : a,
                                      ),
                                    }
                                  : item,
                              ),
                            );
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editModalStudent)}
        onCancel={() => setEditModalStudent(null)}
        footer={null}
        title="Gửi đề nghị sửa điểm danh sau chốt"
      >
        {editModalStudent && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <p>
              Học viên: <strong>{editModalStudent.studentName}</strong> (hiện tại: {editModalStudent.currentStatus === 'ABSENT' ? 'Vắng mặt' : 'Có mặt'})
            </p>
            <div>
              <label htmlFor="edit-proposed-status" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Đề nghị chuyển sang</label>
              <Select
                id="edit-proposed-status"
                style={{ width: '100%' }}
                value={editProposedStatus}
                onChange={setEditProposedStatus}
                options={[
                  { value: 'PRESENT', label: 'Có mặt (sẽ thu hồi quyền học bù chưa dùng nếu có)' },
                  { value: 'ABSENT', label: 'Vắng mặt' },
                ]}
              />
            </div>
            <label htmlFor="edit-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Lý do sửa sau chốt *</label>
            <Input.TextArea
              id="edit-reason"
              rows={3}
              placeholder="Nêu rõ lý do cần Quản lý phê duyệt…"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setEditModalStudent(null)}>Hủy</Button>
              <Button
                type="primary"
                disabled={!editReason.trim()}
                loading={requestEditMutation.isPending}
                onClick={() => requestEditMutation.mutate()}
              >
                Gửi Quản lý duyệt
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function ProgressPage() {
  const toast = useToast();
  const enrollmentsQuery = useQuery({ queryKey: ['enrollments-list'], queryFn: () => api.enrollments() });
  const [selEnrollmentId, setSelEnrollmentId] = useState('');

  const list = enrollmentsQuery.data ?? [];
  const activeId = selEnrollmentId || (list[0] ? String(list[0].id) : '');

  const progQuery = useQuery({
    queryKey: ['enrollment-progress', activeId],
    queryFn: () => api.enrollmentProgress(activeId),
    enabled: Boolean(activeId),
  });

  const LEVEL_BADGE: Record<string, { label: string; tone: 'neutral' | 'cream' | 'mint' }> = {
    NOT_ASSESSED: { label: 'Chưa đánh giá', tone: 'neutral' },
    PRACTICING: { label: 'Đang luyện', tone: 'cream' },
    ACHIEVED: { label: 'Đạt', tone: 'mint' },
  };

  return (
    <>
      <PageHeader
        title="Hồ sơ tiến bộ âm nhạc theo khóa"
        subtitle="Tổng hợp mức gần nhất đã chốt theo ngày buổi học thực tế (kể cả buổi học bù) và lịch sử đánh giá."
        actions={
          progQuery.data && (
            <button
              type="button"
              className="hm-btn hm-btn-secondary"
              onClick={() => {
                const opened = printProgressDocument(
                  progQuery.data.enrollment as Record<string, unknown>,
                  progQuery.data.summary as Array<Record<string, unknown>>,
                );
                if (!opened) {
                  toast({
                    message: 'Trình duyệt đã chặn cửa sổ in.',
                    description: 'Vui lòng cho phép mở popup để xem và xuất PDF Hồ sơ tiến bộ.',
                  });
                }
              }}
            >
              In / Xuất PDF Hồ sơ tiến bộ
            </button>
          )
        }
      />

      <div className="hm-card" style={{ display: 'grid', gap: 18 }}>
        <div className="hm-toolbar" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%', flex: '1 1 280px' }}>
            <label htmlFor="prog-enrollment-select" style={{ fontSize: 13.5, fontWeight: 600 }}>Chọn hồ sơ ghi danh:</label>
            <Select
              id="prog-enrollment-select"
              showSearch
              optionFilterProp="label"
              className="hm-select-responsive"
              value={activeId || undefined}
              onChange={setSelEnrollmentId}
              options={list.map((e) => ({
                value: String(e.id),
                label: `${String(e.studentName)} (${String(e.studentCode)}) · ${String(e.classCode)}`,
              }))}
            />
          </div>
          {progQuery.data && (
            <StatusPill tone="brand">
              {String(progQuery.data.enrollment.programName)} · {String(progQuery.data.enrollment.enrollmentCode)}
            </StatusPill>
          )}
        </div>

        {enrollmentsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void enrollmentsQuery.refetch()}>
            Chưa tải được danh sách ghi danh.
          </NoticeBanner>
        ) : progQuery.isPending ? (
          <CardGridSkeleton count={4} />
        ) : progQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void progQuery.refetch()}>
            Chưa tải được chi tiết hồ sơ tiến bộ.
          </NoticeBanner>
        ) : (
          <div className="hm-auto-cards-grid">
            {(progQuery.data?.summary ?? []).map((item) => {
              const badge = LEVEL_BADGE[String(item.currentLevel)] ?? LEVEL_BADGE.NOT_ASSESSED;
              const history = (item.history as Array<Record<string, unknown>>) ?? [];
              return (
                <div key={String(item.skillReferenceId)} className="hm-flat-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{String(item.skillName)}</strong>
                    <StatusPill tone={badge.tone}>{badge.label}</StatusPill>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                    Bài/đoạn luyện: <strong>{String(item.currentPracticeSegment)}</strong>
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--ink-3)' }}>{String(item.latestComment ?? '')}</p>
                  {history.length > 0 && (
                    <div style={{ borderTop: '1px solid var(--border-frame)', paddingTop: 10, display: 'grid', gap: 6 }}>
                      <strong style={{ fontSize: 12, color: 'var(--ink-label)' }}>LỊCH SỬ GHI NHẬN ({history.length})</strong>
                      {history.map((h) => (
                        <div key={String(h.assessmentId)} style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                          • {formatDateVi(String(h.actualSessionStartTime))} ({String(h.actualClassCode)} · Buổi {Number(h.sessionNumber)}):{' '}
                          <strong>{LEVEL_BADGE[String(h.level)]?.label}</strong> — {String(h.comment ?? '')}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

const CRITERIA_LABELS = [
  ['c1_subjectAndLevel', '1. Bộ môn & Cấp độ'],
  ['c2_equivalentTopic', '2. Chủ đề'],
  ['c3_matchingClassType', '3. Hình thức'],
  ['c4_roomAndSeatCapacity', '4. Sức chứa / Chỗ học'],
  ['c5_noStudentScheduleConflict', '5. Không trùng lịch'],
  ['c6_durationAndWithinExpiry', '6. Thời lượng & Hạn'],
] as const;

export function MakeupPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const [tab, setTab] = useState<'ASSISTANT' | 'LEAVES'>('ASSISTANT');
  const [selectedRightId, setSelectedRightId] = useState('');
  const [showRejected, setShowRejected] = useState(false);

  // Record Leave Modal
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveEnrollmentId, setLeaveEnrollmentId] = useState('');
  const [leaveSessionId, setLeaveSessionId] = useState('');
  const [leaveReportedAt, setLeaveReportedAt] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [leaveChannel, setLeaveChannel] = useState('Zalo phụ huynh');
  const [leaveReason, setLeaveReason] = useState('');

  // Private 1:1 Makeup Modal
  const [privateModalRight, setPrivateModalRight] = useState<Record<string, unknown> | null>(null);
  const [privTeacherId, setPrivTeacherId] = useState('');
  const [privRoomId, setPrivRoomId] = useState('');
  const [privOnlineUrl, setPrivOnlineUrl] = useState('https://meet.google.com/harmony-makeup-1on1');
  const [privStart, setPrivStart] = useState(() => {
    const d = new Date(Date.now() + 2 * 24 * 3600_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T14:00`;
  });

  // Late Leave Exception & Expiry Extension Modals
  const [lateLeaveTarget, setLateLeaveTarget] = useState<Record<string, unknown> | null>(null);
  const [lateLeaveReason, setLateLeaveReason] = useState('');
  const [extendTarget, setExtendTarget] = useState<Record<string, unknown> | null>(null);
  const [extendDays, setExtendDays] = useState(7);
  const [extendReason, setExtendReason] = useState('');

  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral' | 'peach'; text: string } | null>(null);
  const toast = useToast();

  const rightsQuery = useQuery({ queryKey: ['makeup-rights'], queryFn: () => api.makeupRights() });
  const leavesQuery = useQuery({ queryKey: ['leave-requests'], queryFn: () => api.leaveRequests() });
  const enrollmentsQuery = useQuery({ queryKey: ['enrollments-list'], queryFn: () => api.enrollments() });
  const scheduleQuery = useQuery({ queryKey: ['weekly-schedule', 'makeup'], queryFn: () => api.weeklySchedule() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });

  const rights = rightsQuery.data ?? [];
  const activeRightId =
    selectedRightId ||
    (rights.find((r) => r.status === 'PENDING_SLOT' && r.classType === 'GROUP')?.id as string) ||
    (rights.find((r) => r.status === 'PENDING_SLOT')?.id as string) ||
    (rights[0]?.id as string) ||
    '';

  const candidatesQuery = useQuery({
    queryKey: ['makeup-candidates', activeRightId],
    queryFn: () => api.makeupCandidates(activeRightId),
    enabled: Boolean(activeRightId),
  });

  const followupMutation = useMutation({
    mutationFn: (rightId: string) => api.followupMakeup(rightId),
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      navigate(`/app/tasks?taskId=${encodeURIComponent(result.taskId)}`);
    },
    onError: (err) => setFeedback({
      tone: 'coral',
      text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không mở được việc theo dõi học bù.',
    }),
  });

  const confirmMutation = useMutation({
    mutationFn: (targetSessionId: string) => api.confirmMakeup(activeRightId, targetSessionId),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['makeup-rights'] });
      void qc.invalidateQueries({ queryKey: ['makeup-candidates', activeRightId] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['me-schedule'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Xếp lịch học bù thành công.',
        description: res.message,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể xếp lịch bù.' }),
  });

  const privateMutation = useMutation({
    mutationFn: () => {
      const startDate = new Date(privStart);
      if (!privStart || Number.isNaN(startDate.getTime())) {
        throw new Error('Vui lòng chọn thời gian học bù hợp lệ.');
      }
      const isOnline = privateModalRight?.deliveryMode === 'ONLINE';
      return api.createPrivateMakeupSession(String(privateModalRight!.id), {
        teacherId: privTeacherId,
        roomId: isOnline ? null : privRoomId,
        onlineMeetingUrl: isOnline ? privOnlineUrl.trim() : undefined,
        startTime: startDate.toISOString(),
      });
    },
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setPrivateModalRight(null);
      void qc.invalidateQueries({ queryKey: ['makeup-rights'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['me-schedule'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Tạo buổi học bù 1:1 thành công.',
        description: res.message,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : err instanceof Error ? err.message : 'Không tạo được buổi bù 1:1.',
      }),
  });

  const leaveMutation = useMutation({
    mutationFn: () => {
      const reportedDate = new Date(leaveReportedAt);
      if (!leaveReportedAt || Number.isNaN(reportedDate.getTime())) {
        throw new Error('Vui lòng chọn thời điểm thực báo hợp lệ.');
      }
      return api.createLeaveRequest({
        enrollmentId: leaveEnrollmentId,
        originalSessionId: leaveSessionId,
        reportedAt: reportedDate.toISOString(),
        contactChannel: leaveChannel,
        reason: leaveReason,
      });
    },
    onSuccess: (res) => {
      setFeedback({ tone: res.meetsThreshold ? 'mint' : 'peach', text: res.message });
      setLeaveModal(false);
      setLeaveReason('');
      void qc.invalidateQueries({ queryKey: ['leave-requests'] });
      toast({
        message: 'Ghi nhận đơn báo nghỉ thành công.',
        description: res.message,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : err instanceof Error ? err.message : 'Không lưu được đơn báo nghỉ.',
      }),
  });

  const lateLeaveMut = useMutation({
    mutationFn: () => api.requestLateLeaveException(String(lateLeaveTarget!.id), lateLeaveReason),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setLateLeaveTarget(null);
      setLateLeaveReason('');
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({ message: 'Đã trình Quản lý duyệt ngoại lệ báo nghỉ muộn.', description: res.message });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không gửi được yêu cầu duyệt ngoại lệ.',
      }),
  });

  const extendMut = useMutation({
    mutationFn: () => api.requestMakeupExpiryExtension(String(extendTarget!.id), { extensionDays: extendDays, reason: extendReason }),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setExtendTarget(null);
      setExtendReason('');
      setExtendDays(7);
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({ message: 'Đã gửi đề nghị gia hạn quyền học bù.', description: res.message });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không gửi được đề nghị gia hạn.',
      }),
  });

  const releaseMut = useMutation({
    mutationFn: (rightId: string) => api.releaseMakeupBooking(rightId),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['makeup-rights'] });
      void qc.invalidateQueries({ queryKey: ['makeup-candidates'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['me-schedule'] });
      toast({ message: 'Đã hủy lịch học bù.', description: res.message });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể hủy lịch học bù.',
      }),
  });

  const activeRight = candidatesQuery.data?.makeupRight;
  const candidates = candidatesQuery.data?.candidates ?? [];
  const enrollments = (enrollmentsQuery.data ?? []).filter((e) => e.status === 'ACTIVE');
  const allSessions = scheduleQuery.data ?? [];
  const teachers = (catalogQuery.data?.teachers ?? []) as Array<Record<string, unknown>>;
  const rooms = ((roomsQuery.data ?? []) as Array<Record<string, unknown>>).filter(
    (r) => r.isActive !== false && r.maintenanceStatus === 'READY',
  );

  const selectedEnrollment = enrollments.find((e) => e.id === leaveEnrollmentId);
  const matchingSessions = selectedEnrollment
    ? allSessions.filter((s) => s.classId === selectedEnrollment.classId && s.status === 'SCHEDULED' && !s.isPrivateMakeupSession)
    : [];

  return (
    <>
      <PageHeader
        title="Báo nghỉ & Trợ lý học bù (6 tiêu chí)"
        subtitle="Lọc phương án ghép lớp cùng hình thức & chủ đề với giải thích rõ ràng, hoặc xếp buổi bù riêng cho lớp kèm 1:1."
        actions={
          <button
            type="button"
            className="hm-btn hm-btn-primary"
            onClick={() => {
              if (!leaveEnrollmentId && enrollments[0]) setLeaveEnrollmentId(String(enrollments[0].id));
              setLeaveModal(true);
            }}
          >
            <PlusIcon />
            Tiếp nhận báo nghỉ
          </button>
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-card" style={{ display: 'grid', gap: 18 }}>
        <SegmentedFilter
          ariaLabel="Chuyển chế độ Trợ lý học bù hoặc lịch sử báo nghỉ"
          value={tab}
          options={[
            { value: 'ASSISTANT', label: `Quyền & Trợ lý học bù (${rights.length})` },
            { value: 'LEAVES', label: `Lịch sử báo nghỉ (${(leavesQuery.data ?? []).length})` },
          ]}
          onChange={setTab}
        />

        {tab === 'ASSISTANT' ? (
          rightsQuery.isPending ? (
            <TableCardSkeleton rows={4} />
          ) : rightsQuery.isError ? (
            <NoticeBanner tone="coral" onRetry={() => void rightsQuery.refetch()}>
              Chưa tải được danh sách quyền học bù.
            </NoticeBanner>
          ) : (
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="hm-table-wrap">
              <table className="hm-table hm-table-responsive">
                <thead>
                  <tr>
                    <th>Học viên & Lớp gốc</th>
                    <th>Chủ đề vắng</th>
                    <th>Hạn quyền bù</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rights.map((r) => {
                    const st = String(r.status);
                    const booking = r.confirmedBooking as Record<string, unknown> | null;
                    return (
                      <tr key={String(r.id)} className={activeRightId === r.id ? 'row-recommended' : ''}>
                        <td data-label="Học viên & Lớp gốc">
                          <strong>{String(r.studentName)}</strong> ({String(r.studentCode)})
                          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                            {String(r.classCode)} · {classTypeLabel(String(r.classType))} · {modeLabel(String(r.deliveryMode))}
                          </div>
                        </td>
                        <td data-label="Chủ đề vắng">
                          <strong>{String(r.originalTopicTitle)}</strong>
                          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                            {String(r.originalTopicCode)} · Buổi {Number(r.originalSessionNumber)}
                          </div>
                        </td>
                        <td className="tabular" data-label="Hạn quyền bù">{formatDateVi(String(r.expiresAt))}</td>
                        <td data-label="Trạng thái">
                          {(() => {
                            const meta = makeupStatusMeta(st);
                            return <StatusPill tone={meta.tone}>{meta.label}</StatusPill>;
                          })()}
                          {booking && (
                            <div style={{ fontSize: 12, color: 'var(--mint-fg)', marginTop: 4 }}>
                              {String(booking.targetClassCode)} · {formatClock(String(booking.targetStartTime))} {formatDateVi(String(booking.targetStartTime))}
                            </div>
                          )}
                        </td>
                        <td data-label="Thao tác">
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() => {
                                setSelectedRightId(String(r.id));
                                setShowRejected(false);
                              }}
                            >
                              Tìm ca học bù
                            </button>
                            {st === 'PENDING_SLOT' && r.classType === 'ONE_ON_ONE' && (
                              <button
                                type="button"
                                className="hm-btn hm-btn-primary hm-btn-sm"
                                onClick={() => {
                                  setPrivateModalRight(r);
                                  if (teachers[0]) setPrivTeacherId(String(teachers[0].id));
                                  if (rooms[0]) setPrivRoomId(String(rooms[0].id));
                                  setPrivOnlineUrl('https://meet.google.com/harmony-makeup-1on1');
                                }}
                              >
                                Xếp bù 1:1 riêng
                              </button>
                            )}
                            {(st === 'PENDING_SLOT' || st === 'EXPIRED') && (
                              <button
                                type="button"
                                className="hm-btn hm-btn-secondary hm-btn-sm"
                                onClick={() => {
                                  setExtendTarget(r);
                                  setExtendDays(7);
                                  setExtendReason('');
                                }}
                              >
                                Xin gia hạn
                              </button>
                            )}
                            {st === 'SCHEDULED' && booking && new Date(String(booking.targetStartTime)).getTime() > Date.now() && (
                              <button
                                type="button"
                                className="hm-btn hm-btn-danger hm-btn-sm"
                                disabled={releaseMut.isPending}
                                onClick={() =>
                                  confirmAction({
                                    title: `Hủy lịch học bù của ${String(r.studentName)}?`,
                                    description: `Giải phóng chỗ bù tại ${String(booking.targetClassCode)} và trả quyền học bù về trạng thái Chờ xếp lịch.`,
                                    confirmText: 'Hủy lịch bù',
                                    danger: true,
                                    onConfirm: () => releaseMut.mutateAsync(String(r.id)),
                                  })
                                }
                              >
                                Hủy lịch bù
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {activeRight && (
              <div className="hm-context-panel" style={{ gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <strong style={{ fontSize: 16 }}>
                      Trợ lý học bù · {String(activeRight.studentName)} ({String(activeRight.classCode)})
                    </strong>
                    <div style={{ fontSize: 13, color: 'var(--ink-3)', marginTop: 2 }}>
                      Đối chiếu chủ đề <strong>{String(activeRight.originalTopicCode)}</strong> · {String(activeRight.originalTopicTitle)} · {modeLabel(String(activeRight.deliveryMode))} · Hạn {formatDateVi(String(activeRight.expiresAt))}
                    </div>
                  </div>
                  {activeRight.status === 'PENDING_SLOT' && !candidates.some((candidate) => candidate.isEligible) && (
                    <Button loading={followupMutation.isPending} onClick={() => followupMutation.mutate(activeRightId)}>
                      Mở việc theo dõi học bù
                    </Button>
                  )}
                </div>

                {candidates.length === 0 ? (
                  <EmptyState title="Chưa có buổi học tương lai nào để đối chiếu" />
                ) : (() => {
                  const eligibleCandidates = candidates.filter((c) => Boolean(c.isEligible));
                  const rejectedCandidates = candidates.filter((c) => !Boolean(c.isEligible));
                  const renderCandidateCard = (c: (typeof candidates)[number]) => {
                    const criteria = c.criteriaResults as Record<string, boolean>;
                    const isElig = Boolean(c.isEligible);
                    return (
                      <div
                        key={String(c.sessionId)}
                        style={{
                          padding: '14px 16px',
                          borderRadius: 12,
                          border: isElig ? '1.5px solid var(--border-brand-hover)' : '1px solid var(--border-frame)',
                          background: isElig ? 'var(--bg-active-row)' : 'var(--bg-surface)',
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              {c.priorityRank === 1 && <StatusPill tone="brand">Đề xuất ưu tiên #1</StatusPill>}
                              <strong>
                                {String(c.classCode)} · {String(c.className)} (Buổi {Number(c.sessionNumber)})
                              </strong>
                            </div>
                            <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 3 }}>
                              {formatClock(String(c.startTime))} – {formatClock(String(c.endTime))} · {formatDateVi(String(c.startTime))} · {String(c.roomName)} · GV: {String(c.teacherName)} · Còn <strong>{Number(c.remainingSeats)}/{Number(c.effectiveCapacity)}</strong> chỗ
                            </div>
                          </div>

                          {isElig && activeRight.status === 'PENDING_SLOT' && (
                            <Button
                              type="primary"
                              loading={confirmMutation.isPending}
                              onClick={() =>
                                confirmAction({
                                  title: 'Xác nhận ghép ca học bù?',
                                  description: `Xếp học viên ${String(activeRight.studentName)} vào lớp ${String(
                                    c.classCode,
                                  )} (Buổi ${Number(c.sessionNumber)} · ${formatClock(String(c.startTime))} ${formatDateVi(
                                    String(c.startTime),
                                  )}). Quyền học bù sẽ chuyển sang Đã xếp lịch.`,
                                  confirmText: 'Xác nhận ghép ca bù',
                                  onConfirm: () => confirmMutation.mutateAsync(String(c.sessionId)),
                                })
                              }
                            >
                              Xác nhận ghép ca bù này
                            </Button>
                          )}
                        </div>

                        <details>
                          <summary>Xem điều kiện và lý do</summary>
                          <div className="hm-criteria-row">
                          {CRITERIA_LABELS.map(([key, label]) => {
                            const ok = Boolean(criteria[key]);
                            return (
                              <span key={key} className={`hm-criterion-chip ${ok ? 'pass' : 'fail'}`}>
                                {ok ? <CheckIcon size={12} /> : <XIcon size={12} />}
                                {label}
                              </span>
                            );
                          })}
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: isElig ? 'var(--mint-fg)' : 'var(--coral-fg)' }}>
                            {String(c.explanationReason)}
                          </div>
                        </details>
                      </div>
                    );
                  };

                  return (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {eligibleCandidates.length === 0 ? (
                        <NoticeBanner tone="cream">
                          Chưa có ca học bù nhóm phù hợp. Xem lý do hoặc mở việc theo dõi để tìm ca sau.
                        </NoticeBanner>
                      ) : (
                        eligibleCandidates.map(renderCandidateCard)
                      )}

                      {rejectedCandidates.length > 0 && (
                        <>
                          <button
                            type="button"
                            className="hm-btn hm-btn-ghost hm-btn-sm hm-collapse-toggle"
                            aria-expanded={showRejected}
                            onClick={() => setShowRejected((v) => !v)}
                          >
                            {showRejected
                              ? `Ẩn ${rejectedCandidates.length} buổi không đạt tiêu chí`
                              : `Xem ${rejectedCandidates.length} buổi không đạt tiêu chí & lý do chi tiết`}
                          </button>
                          {showRejected && rejectedCandidates.map(renderCandidateCard)}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
          )
        ) : leavesQuery.isPending ? (
          <TableCardSkeleton rows={4} />
        ) : leavesQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void leavesQuery.refetch()}>
            Chưa tải được lịch sử báo nghỉ.
          </NoticeBanner>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Học viên & Lớp</th>
                  <th>Buổi xin nghỉ</th>
                  <th>Thời điểm thực báo vs Thời điểm nhập</th>
                  <th>Ngưỡng ≥ 24h</th>
                  <th>Lý do & Kênh báo</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {(leavesQuery.data ?? []).map((l) => (
                  <tr key={String(l.id)}>
                    <td data-label="Học viên & Lớp">
                      <strong>{String(l.studentName)}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(l.classCode)}</div>
                    </td>
                    <td data-label="Buổi xin nghỉ">
                      Buổi {Number(l.sessionNumber)} ({formatDateVi(String(l.sessionStartTime))})
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(l.topicTitle)}</div>
                    </td>
                    <td className="tabular" data-label="Thực báo vs Nhập">
                      <div>Thực báo: <strong>{formatDateTimeVi(String(l.reportedAt))}</strong></div>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>Giáo vụ nhập: {formatDateTimeVi(String(l.recordedAt))}</div>
                    </td>
                    <td data-label="Ngưỡng ≥ 24h">
                      <StatusPill tone={l.meetsNoticeThreshold ? 'mint' : 'coral'}>
                        Trước {Number(l.hoursBeforeSession)}h ({l.meetsNoticeThreshold ? 'Đạt' : 'Báo muộn'})
                      </StatusPill>
                    </td>
                    <td data-label="Lý do & Kênh báo">
                      <div>{String(l.reason)}</div>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(l.contactChannel)}</span>
                    </td>
                    <td data-label="Thao tác">
                      {!l.meetsNoticeThreshold && !l.makeupRight ? (
                        <button
                          type="button"
                          className="hm-btn hm-btn-secondary hm-btn-sm"
                          onClick={() => {
                            setLateLeaveTarget(l);
                            setLateLeaveReason('');
                          }}
                        >
                          Trình duyệt ngoại lệ
                        </button>
                      ) : l.makeupRight ? (
                        <StatusPill tone="mint">Đã cấp quyền bù</StatusPill>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>Đợi chốt buổi học</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Leave Modal */}
      <Modal open={leaveModal} onCancel={() => setLeaveModal(false)} footer={null} title="Tiếp nhận báo nghỉ học viên">
        <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
          <div>
            <label htmlFor="lv-enroll" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Ghi danh học viên *</label>
            <Select
              id="lv-enroll"
              style={{ width: '100%' }}
              value={leaveEnrollmentId || undefined}
              onChange={(v) => { setLeaveEnrollmentId(v); setLeaveSessionId(''); }}
              options={enrollments.map((e) => ({
                value: String(e.id),
                label: `${String(e.studentName)} · ${String(e.classCode)}`,
              }))}
            />
          </div>
          <div>
            <label htmlFor="lv-sess" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Buổi học xin nghỉ *</label>
            <Select
              id="lv-sess"
              style={{ width: '100%' }}
              value={leaveSessionId || undefined}
              onChange={setLeaveSessionId}
              options={matchingSessions.map((s) => ({
                value: String(s.id),
                label: `Buổi ${Number(s.sessionNumber)} · ${formatClock(String(s.startTime))} ${formatDateVi(String(s.startTime))}`,
              }))}
            />
          </div>
          <div className="hm-grid-2">
            <div>
              <label htmlFor="lv-time" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Thời điểm thực báo *</label>
              <input
                id="lv-time"
                type="datetime-local"
                className="hm-input"
                style={{ width: '100%' }}
                value={leaveReportedAt}
                onChange={(e) => setLeaveReportedAt(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="lv-channel" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Kênh tiếp nhận</label>
              <Input id="lv-channel" value={leaveChannel} onChange={(e) => setLeaveChannel(e.target.value)} />
            </div>
          </div>
          <label htmlFor="lv-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Lý do xin nghỉ</label>
          <Input.TextArea id="lv-reason" rows={2} placeholder="Lý do xin nghỉ…" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setLeaveModal(false)}>Đóng</Button>
            <Button
              type="primary"
              disabled={!leaveEnrollmentId || !leaveSessionId || !leaveReason.trim()}
              loading={leaveMutation.isPending}
              onClick={() => leaveMutation.mutate()}
            >
              Lưu đơn báo nghỉ
            </Button>
          </div>
        </div>
      </Modal>

      {/* Private 1:1 Makeup Modal */}
      <Modal
        open={Boolean(privateModalRight)}
        onCancel={() => setPrivateModalRight(null)}
        footer={null}
        title="Xếp buổi học bù riêng (Lớp 1:1)"
      >
        {privateModalRight && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <p>
              Học viên: <strong>{String(privateModalRight.studentName)}</strong> · Chủ đề:{' '}
              <strong>{String(privateModalRight.originalTopicTitle)}</strong> (Học phí: 0 ₫)
            </p>
            <label htmlFor="pm-teacher" style={{ fontSize: 13, fontWeight: 600 }}>Giảng viên phụ trách</label>
            <Select
              id="pm-teacher"
              style={{ width: '100%' }}
              value={privTeacherId || undefined}
              onChange={setPrivTeacherId}
              options={teachers.map((t) => ({ value: String(t.id), label: String(t.fullName) }))}
            />
            {privateModalRight.deliveryMode === 'ONLINE' ? (
              <>
                <label htmlFor="pm-online-url" style={{ fontSize: 13, fontWeight: 600 }}>Đường dẫn Meet/Zoom *</label>
                <Input
                  id="pm-online-url"
                  placeholder="https://meet.google.com/..."
                  value={privOnlineUrl}
                  onChange={(e) => setPrivOnlineUrl(e.target.value)}
                />
              </>
            ) : (
              <>
                <label htmlFor="pm-room" style={{ fontSize: 13, fontWeight: 600 }}>Phòng học</label>
                <Select
                  id="pm-room"
                  style={{ width: '100%' }}
                  value={privRoomId || undefined}
                  onChange={setPrivRoomId}
                  options={rooms.map((r) => ({ value: String(r.id), label: `${String(r.roomCode)} · ${String(r.name)}` }))}
                />
              </>
            )}
            <label htmlFor="pm-start" style={{ fontSize: 13, fontWeight: 600 }}>Thời gian học bù</label>
            <input
              id="pm-start"
              type="datetime-local"
              className="hm-input"
              style={{ width: '100%' }}
              value={privStart}
              onChange={(e) => setPrivStart(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setPrivateModalRight(null)}>Hủy</Button>
              <Button
                type="primary"
                disabled={
                  !privTeacherId ||
                  !privStart ||
                  (privateModalRight.deliveryMode === 'ONLINE' ? !privOnlineUrl.trim() : !privRoomId)
                }
                loading={privateMutation.isPending}
                onClick={() =>
                  confirmAction({
                    title: 'Xác nhận tạo buổi học bù riêng 1:1?',
                    description: `Mở buổi học bù riêng (0 ₫) cho học viên ${String(
                      privateModalRight.studentName,
                    )} với chủ đề "${String(privateModalRight.originalTopicTitle)}".`,
                    confirmText: 'Tạo lịch bù 1:1',
                    onConfirm: () => privateMutation.mutateAsync(),
                  })
                }
              >
                Xác nhận lịch bù riêng 1:1
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Late Leave Exception Modal */}
      <Modal
        open={Boolean(lateLeaveTarget)}
        onCancel={() => setLateLeaveTarget(null)}
        footer={null}
        title="Trình Quản lý duyệt ngoại lệ báo nghỉ muộn"
      >
        {lateLeaveTarget && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <p>
              Học viên: <strong>{String(lateLeaveTarget.studentName)}</strong> · {String(lateLeaveTarget.classCode)} (Buổi{' '}
              {Number(lateLeaveTarget.sessionNumber)} · báo trước {Number(lateLeaveTarget.hoursBeforeSession)}h)
            </p>
            <label htmlFor="ll-reason" style={{ fontSize: 13, fontWeight: 600 }}>Lý do trình duyệt ngoại lệ *</label>
            <Input.TextArea
              id="ll-reason"
              rows={3}
              placeholder="VD: Phụ huynh có giấy khám bệnh / lý do bất khả kháng…"
              value={lateLeaveReason}
              onChange={(e) => setLateLeaveReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setLateLeaveTarget(null)}>Hủy</Button>
              <Button type="primary" disabled={!lateLeaveReason.trim()} loading={lateLeaveMut.isPending} onClick={() => lateLeaveMut.mutate()}>
                Gửi Quản lý duyệt
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Makeup Expiry Extension Modal */}
      <Modal
        open={Boolean(extendTarget)}
        onCancel={() => setExtendTarget(null)}
        footer={null}
        title="Trình Quản lý duyệt gia hạn quyền học bù"
      >
        {extendTarget && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <p>
              Học viên: <strong>{String(extendTarget.studentName)}</strong> · {String(extendTarget.classCode)} · Hạn hiện tại:{' '}
              <strong>{formatDateVi(String(extendTarget.expiresAt))}</strong>
            </p>
            <div>
              <label htmlFor="ext-days" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Số ngày xin gia hạn thêm (1–30 ngày)
              </label>
              <InputNumber
                id="ext-days"
                min={1}
                max={30}
                value={extendDays}
                onChange={(v) => setExtendDays(Number(v ?? 7))}
                style={{ width: '100%' }}
              />
            </div>
            <label htmlFor="ext-reason" style={{ fontSize: 13, fontWeight: 600 }}>Lý do xin gia hạn *</label>
            <Input.TextArea
              id="ext-reason"
              rows={3}
              placeholder="VD: Tuần này chưa có lớp phù hợp cùng chủ đề để ghép ca bù…"
              value={extendReason}
              onChange={(e) => setExtendReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setExtendTarget(null)}>Hủy</Button>
              <Button type="primary" disabled={!extendReason.trim()} loading={extendMut.isPending} onClick={() => extendMut.mutate()}>
                Gửi Quản lý duyệt
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
