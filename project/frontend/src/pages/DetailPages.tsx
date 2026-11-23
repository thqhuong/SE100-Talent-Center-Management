import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import { api, ApiError, type SkillLevel, type User } from '../api';
import { useToast } from '../components/ToastContext';
import {
  BookIcon,
  CalendarIcon,
  CheckSquareIcon,
  ClockIcon,
  RoomPianoIcon,
  TrashIcon,
  UsersIcon,
} from '../components/Icons';
import {
  BackButton,
  classStatusMeta,
  classTypeLabel,
  DetailPageSkeleton,
  EmptyState,
  formatClock,
  formatDateTimeVi,
  formatDateVi,
  formatVnd,
  KpiCard,
  makeupStatusMeta,
  modeLabel,
  NoticeBanner,
  PageHeader,
  pendingFundStatusMeta,
  roleNames,
  StatusPill,
  subjectColorVar,
  subjectTone,
  useConfirmAction,
} from '../components/UiPrimitives';

const LEVEL_LABEL: Record<SkillLevel | string, { label: string; tone: 'neutral' | 'cream' | 'mint' }> = {
  NOT_ASSESSED: { label: 'Chưa đánh giá', tone: 'neutral' },
  PRACTICING: { label: 'Đang luyện', tone: 'cream' },
  ACHIEVED: { label: 'Đạt', tone: 'mint' },
};

export function ClassDetailPage({ user }: { user: User }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const canManage = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral' | 'peach'; text: string } | null>(null);

  const detailQuery = useQuery({
    queryKey: ['class-detail', id],
    queryFn: () => api.classDetail(id),
    enabled: Boolean(id),
  });

  const deleteMut = useMutation({
    mutationFn: () => api.deleteClass(id),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      navigate('/app/classes', { replace: true });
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
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        confirmAction({
          title: 'Chuyển lớp sang Đã hủy?',
          description:
            err.serverMessage ||
            'Lớp đã phát sinh ghi danh hoặc điểm danh nên không thể xóa vĩnh viễn. Bạn có muốn chuyển lớp sang Đã hủy?',
          confirmText: 'Chuyển sang Đã hủy',
          danger: true,
          onConfirm: () => cancelMut.mutateAsync(),
        });
        return;
      }
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể xóa lớp học.',
      });
    },
  });

  const cancelMut = useMutation({
    mutationFn: () => api.updateClass(id, { status: 'CANCELLED' }),
    onSuccess: (res) => {
      setFeedback({ tone: 'peach', text: res.message });
      void qc.invalidateQueries({ queryKey: ['class-detail', id] });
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
              void qc.invalidateQueries({ queryKey: ['class-detail', id] });
              void qc.invalidateQueries({ queryKey: ['classes'] });
              void qc.invalidateQueries({ queryKey: ['weekly-schedule'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể hủy lớp học.',
      }),
  });

  if (detailQuery.isPending) {
    return <DetailPageSkeleton />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <>
        <BackButton fallbackTo={user.role === 'STUDENT' ? '/app/my-schedule' : '/app/classes'} />
        <NoticeBanner tone="coral" onRetry={() => void detailQuery.refetch()}>
          {detailQuery.error instanceof ApiError && detailQuery.error.serverMessage
            ? detailQuery.error.serverMessage
            : 'Không tìm thấy hoặc không có quyền truy cập lớp học này.'}
        </NoticeBanner>
      </>
    );
  }

  const cls = detailQuery.data.courseClass;
  const seat = detailQuery.data.seatSummary;
  const sessions = detailQuery.data.sessions;
  const enrollments = detailQuery.data.enrollments;
  const topics = detailQuery.data.topics;
  const stMeta = classStatusMeta(String(cls.status));
  const primaryRoom = cls.primaryRoom as Record<string, unknown> | null;
  const primaryTeacher = cls.primaryTeacher as Record<string, unknown> | null;

  return (
    <>
      <BackButton fallbackTo={user.role === 'STUDENT' ? '/app/my-schedule' : '/app/classes'} />

      <PageHeader
        title={`${String(cls.name)} (${String(cls.classCode)})`}
        subtitle={`${String(cls.programName)} · ${classTypeLabel(String(cls.classType))} · ${modeLabel(String(cls.deliveryMode))}`}
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusPill tone={stMeta.tone}>{stMeta.label}</StatusPill>
            {canManage && String(cls.status) !== 'CANCELLED' && (
              <button
                type="button"
                className="hm-btn hm-btn-danger hm-btn-sm"
                onClick={() => {
                  const canHard = Boolean(cls.canHardDelete);
                  confirmAction({
                    title: canHard
                      ? `Xóa vĩnh viễn lớp ${String(cls.classCode)}?`
                      : `Hủy lớp ${String(cls.classCode)}?`,
                    description: canHard
                      ? 'Lớp chưa có học viên ghi danh. Thao tác này xóa lớp và các buổi học nháp khỏi hệ thống.'
                      : 'Lớp đã có học viên ghi danh nên sẽ được chuyển sang trạng thái Đã hủy để bảo toàn lịch sử học phí.',
                    confirmText: canHard ? 'Xóa vĩnh viễn' : 'Chuyển sang Đã hủy',
                    danger: true,
                    onConfirm: () => (canHard ? deleteMut.mutateAsync() : cancelMut.mutateAsync()),
                  });
                }}
              >
                <TrashIcon size={14} />
                {cls.canHardDelete ? 'Xóa lớp' : 'Hủy lớp'}
              </button>
            )}
          </div>
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-kpi-grid">
        <KpiCard
          variant="solid"
          solidTone="brand"
          label="Sĩ số & Sức chứa đàn"
          value={`${Number(seat.regularCount ?? 0)}/${Number(seat.effectiveCapacity ?? cls.maxCapacity ?? 5)}`}
          unit="chỗ"
          hint={`Còn ${Number(seat.minRemainingSeats ?? 0)} chỗ khả dụng toàn khóa`}
          icon={<UsersIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="mint"
          label={cls.committedTuitionFee != null ? 'Học phí trọn khóa' : 'Thời lượng cam kết'}
          value={
            cls.committedTuitionFee != null
              ? formatVnd(Number(cls.committedTuitionFee))
              : `${Number(cls.committedSessionsCount)} buổi`
          }
          hint={`${Number(cls.committedSessionsCount)} buổi · ${Number(cls.committedDurationMinutes)} phút/buổi`}
          icon={<BookIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="peach"
          label={cls.deliveryMode === 'ONLINE' ? 'Phòng trực tuyến' : 'Phòng đàn chính'}
          value={cls.deliveryMode === 'ONLINE' ? 'Online' : String(primaryRoom?.roomCode ?? '—')}
          hint={
            cls.deliveryMode === 'ONLINE'
              ? 'Meet / Zoom được bảo vệ theo ghi danh'
              : String(primaryRoom?.name ?? 'Chưa gán phòng')
          }
          icon={<RoomPianoIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="indigo"
          label="Ngày khai giảng"
          value={formatDateVi(String(cls.startDate))}
          hint={primaryTeacher ? `GV: ${String(primaryTeacher.fullName)}` : 'Chưa gán giảng viên'}
          icon={<CalendarIcon size={18} />}
        />
      </div>

      {user.role !== 'STUDENT' && (
        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Học viên đã ghi danh ({enrollments.length})</h2>
              <p>{String(seat.limitingNote ?? '')}</p>
            </div>
            {primaryTeacher && (
              <Link to={`/app/teachers/${String(primaryTeacher.id)}`} className="hm-btn hm-btn-secondary hm-btn-sm">
                Hồ sơ GV: {String(primaryTeacher.fullName)}
              </Link>
            )}
          </div>
          {enrollments.length === 0 ? (
            <EmptyState title="Lớp hiện chưa có học viên ghi danh" />
          ) : (
            <div className="hm-table-wrap">
              <table className="hm-table hm-table-responsive">
                <thead>
                  <tr>
                    <th>Mã ghi danh</th>
                    <th>Học viên</th>
                    <th>Ngày ghi danh</th>
                    {cls.committedTuitionFee != null && <th>Học phí cam kết</th>}
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {enrollments.map((e) => (
                    <tr key={String(e.id)}>
                      <td className="hm-mono" data-label="Mã ghi danh">{String(e.enrollmentCode)}</td>
                      <td data-label="Học viên">
                        <Link to={`/app/students/${String(e.studentId)}`} className="hm-entity-link">
                          <strong>{String(e.studentName)}</strong>
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(e.studentCode)}</div>
                      </td>
                      <td data-label="Ngày ghi danh">{formatDateVi(String(e.enrolledAt))}</td>
                      {cls.committedTuitionFee != null && (
                        <td className="tabular" data-label="Học phí cam kết">
                          <strong>{e.agreedTuitionFee != null ? formatVnd(Number(e.agreedTuitionFee)) : '—'}</strong>
                        </td>
                      )}
                      <td data-label="Trạng thái">
                        <StatusPill tone={e.status === 'ACTIVE' ? 'mint' : 'neutral'}>
                          {e.status === 'ACTIVE' ? 'Đang theo học' : String(e.status)}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <div className="hm-split-main">
        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Danh sách buổi học ({sessions.length})</h2>
              <p>Theo dõi tiến độ thực tế của từng buổi và truy cập nhanh sổ điểm danh / phòng đàn.</p>
            </div>
          </div>
          {sessions.length === 0 ? (
            <EmptyState title="Chưa có buổi học nào" />
          ) : (
            <div className="hm-table-wrap">
              <table className="hm-table hm-table-responsive">
                <thead>
                  <tr>
                    <th>Buổi & Thời gian</th>
                    <th>Chủ đề</th>
                    <th>Phòng & Giảng viên</th>
                    <th>Trạng thái</th>
                    {user.role !== 'STUDENT' && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={String(s.id)}>
                      <td className="tabular" data-label="Buổi & Thời gian">
                        <strong>
                          Buổi {Number(s.sessionNumber)} · {formatClock(String(s.startTime))} – {formatClock(String(s.endTime))}
                        </strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(String(s.startTime))}</div>
                      </td>
                      <td data-label="Chủ đề">
                        <div className="hm-class-cell">
                          <span className="hm-subj-bar" style={{ background: subjectColorVar(String(cls.subjectCode)) }} />
                          <div>
                            <strong>{String(s.topicTitle)}</strong>
                            <span>{String(s.topicCode)}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Phòng & Giảng viên">
                        {s.roomId ? (
                          <Link to={`/app/rooms/${String(s.roomId)}`} className="hm-entity-link">
                            <strong>{String(s.roomName)}</strong>
                          </Link>
                        ) : (
                          <strong>{String(s.roomName)}</strong>
                        )}
                        <div>
                          <Link to={`/app/teachers/${String(s.teacherId)}`} className="hm-entity-link" style={{ fontSize: 12 }}>
                            {String(s.teacherName)}
                          </Link>
                        </div>
                      </td>
                      <td data-label="Trạng thái">
                        <StatusPill
                          tone={
                            s.status === 'LOCKED'
                              ? 'neutral'
                              : s.status === 'POSTPONED'
                                ? 'cream'
                                : s.status === 'CANCELLED'
                                  ? 'coral'
                                  : 'mint'
                          }
                        >
                          {s.status === 'LOCKED'
                            ? 'Hoàn thành'
                            : s.status === 'POSTPONED'
                              ? 'Đã hoãn'
                              : s.status === 'CANCELLED'
                                ? 'Đã hủy'
                                : 'Sắp diễn ra'}
                        </StatusPill>
                      </td>
                      {user.role !== 'STUDENT' && (
                        <td data-label="Thao tác">
                          {(user.role === 'MANAGER' || user.role === 'TEACHER') && s.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() => navigate(`/app/attendance?sessionId=${encodeURIComponent(String(s.id))}`)}
                            >
                              <CheckSquareIcon size={14} />
                              Điểm danh
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Giáo trình chương trình ({topics.length})</h2>
              <p>Các chủ đề chuẩn áp dụng cho lớp.</p>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {topics.map((t) => (
              <div key={t.id} className="hm-flat-item">
                <strong>
                  Buổi {t.sessionOrder}: {t.title}
                </strong>
                {t.objective && <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{t.objective}</span>}
                {t.practiceMaterials && <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{t.practiceMaterials}</span>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

export function StudentDetailPage({ user }: { user: User }) {
  const { id = '' } = useParams();
  const detailQuery = useQuery({
    queryKey: ['student-detail', id],
    queryFn: () => api.studentDetail(id),
    enabled: Boolean(id),
  });

  if (detailQuery.isPending) return <DetailPageSkeleton />;

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <>
        <BackButton fallbackTo="/app/students" />
        <NoticeBanner tone="coral" onRetry={() => void detailQuery.refetch()}>
          Không tìm thấy hồ sơ học viên này.
        </NoticeBanner>
      </>
    );
  }

  const st = detailQuery.data.student;
  const contacts = (st.contacts as Array<Record<string, unknown>>) ?? [];
  const account = st.account as Record<string, unknown> | null;
  const enrollments = detailQuery.data.enrollments;
  const receipts = detailQuery.data.receipts;
  const pendingFunds = detailQuery.data.pendingFunds;
  const makeupRights = detailQuery.data.makeupRights;
  const isFinanceVisible = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';

  return (
    <>
      <BackButton fallbackTo="/app/students" />

      <PageHeader
        title={`${String(st.fullName)} (${String(st.studentCode)})`}
        subtitle={
          account
            ? `Tài khoản cổng học viên: ${String(account.email)}`
            : 'Chưa kích hoạt tài khoản cổng học viên'
        }
        actions={
          <StatusPill tone={st.isActive ? 'mint' : 'coral'}>
            {st.isActive ? 'Đang hoạt động' : 'Đã khóa'}
          </StatusPill>
        }
      />

      <div className="hm-split-main">
        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Thông tin liên hệ & Ghi chú học tập</h2>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            {contacts.length === 0 ? (
              <EmptyState title="Chưa có thông tin người liên hệ" />
            ) : (
              contacts.map((c) => (
                <div key={String(c.id)} className="hm-flat-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{String(c.fullName)}</strong>
                    <StatusPill tone={c.isPrimary ? 'brand' : 'neutral'}>{String(c.relationship)}</StatusPill>
                  </div>
                  <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>SĐT: {String(c.phoneNumber)}</span>
                  {Boolean(c.email) && <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>Email: {String(c.email)}</span>}
                </div>
              ))
            )}
            {Boolean(st.learningNotes) && (
              <div className="hm-context-panel">
                <strong>Ghi chú chuyên môn</strong>
                <span style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>{String(st.learningNotes)}</span>
              </div>
            )}
          </div>
        </section>

        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Quyền học bù ({makeupRights.length})</h2>
              <p>Các buổi báo nghỉ hợp lệ và lịch học bù đã xếp.</p>
            </div>
          </div>
          {makeupRights.length === 0 ? (
            <EmptyState title="Chưa có quyền học bù nào" />
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {makeupRights.map((mr) => {
                const meta = makeupStatusMeta(String(mr.status));
                const booking = mr.booking as Record<string, unknown> | null;
                return (
                  <div key={String(mr.id)} className="hm-flat-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{String(mr.originalTopicTitle)}</strong>
                      <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                    </div>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>
                      Lớp {String(mr.classCode)} · Hạn dùng {formatDateVi(String(mr.expiresAt))}
                    </span>
                    {booking && (
                      <span style={{ fontSize: 12.5, color: 'var(--mint-fg)', fontWeight: 600 }}>
                        Đã xếp vào {String(booking.targetClassCode)} ({formatClock(String(booking.targetStartTime))}{' '}
                        {formatDateVi(String(booking.targetStartTime))})
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="hm-card">
        <div className="hm-card-head">
          <div>
            <h2>Lớp đã ghi danh & Hồ sơ tiến bộ ({enrollments.length})</h2>
          </div>
        </div>
        {enrollments.length === 0 ? (
          <EmptyState title="Học viên chưa ghi danh lớp nào" />
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {enrollments.map((e) => {
              const skills = (e.skills as Array<Record<string, unknown>>) ?? [];
              return (
                <div key={String(e.id)} className="hm-context-panel">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <Link to={`/app/classes/${String(e.classId)}`} className="hm-entity-link">
                        <strong style={{ fontSize: 16 }}>
                          {String(e.className)} ({String(e.classCode)})
                        </strong>
                      </Link>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>
                        {String(e.programName)} · Mã ghi danh: {String(e.enrollmentCode)} · Có mặt{' '}
                        {Number(e.presentCount)} buổi · Vắng {Number(e.absentCount)} buổi
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <StatusPill tone={e.deliveryMode === 'ONLINE' ? 'brand' : 'mint'}>
                        {modeLabel(String(e.deliveryMode))}
                      </StatusPill>
                      {e.agreedTuitionFee != null && (
                        <StatusPill tone="neutral">{formatVnd(Number(e.agreedTuitionFee))}</StatusPill>
                      )}
                    </div>
                  </div>
                  {skills.length > 0 && (
                    <div className="hm-auto-cards-grid-sm">
                      {skills.map((sk) => {
                        const lv = LEVEL_LABEL[String(sk.level)] ?? LEVEL_LABEL.NOT_ASSESSED;
                        return (
                          <div key={String(sk.skillReferenceId)} className="hm-flat-item" style={{ background: 'var(--bg-surface)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                              <strong>{String(sk.skillName)}</strong>
                              <StatusPill tone={lv.tone}>{lv.label}</StatusPill>
                            </div>
                            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>Bài: {String(sk.practiceSegment)}</span>
                            {Boolean(sk.comment) && <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{String(sk.comment)}</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {isFinanceVisible && (
        <div className="hm-split-2col">
          <section className="hm-card">
            <div className="hm-card-head">
              <div>
                <h2>Phiếu thu học phí ({receipts.length})</h2>
              </div>
            </div>
            {receipts.length === 0 ? (
              <EmptyState title="Chưa có phiếu thu nào" />
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {receipts.map((rc) => (
                  <div key={String(rc.id)} className="hm-flat-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{String(rc.receiptCode)}</strong>
                      <StatusPill tone="mint">{formatVnd(Number(rc.amount))}</StatusPill>
                    </div>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>
                      Lớp {String(rc.classCode)} · {formatDateTimeVi(String(rc.issuedAt))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="hm-card">
            <div className="hm-card-head">
              <div>
                <h2>Khoản tiền chờ xử lý ({pendingFunds.length})</h2>
              </div>
            </div>
            {pendingFunds.length === 0 ? (
              <EmptyState title="Không có khoản tiền chờ" />
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {pendingFunds.map((pf) => {
                  const meta = pendingFundStatusMeta(String(pf.status));
                  return (
                    <div key={String(pf.id)} className="hm-flat-item">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{String(pf.receiptCode)}</strong>
                        <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                      </div>
                      <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600 }}>
                        Còn lại: {formatVnd(Number(pf.remainingBalance))}
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>{String(pf.reason)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export function TeacherDetailPage({ user }: { user: User }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const detailQuery = useQuery({
    queryKey: ['teacher-detail', id],
    queryFn: () => api.teacherDetail(id),
    enabled: Boolean(id),
  });

  if (detailQuery.isPending) return <DetailPageSkeleton />;

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <>
        <BackButton fallbackTo="/app/accounts" />
        <NoticeBanner tone="coral" onRetry={() => void detailQuery.refetch()}>
          Không tìm thấy hồ sơ giảng viên / nhân sự này.
        </NoticeBanner>
      </>
    );
  }

  const teacher = detailQuery.data.teacher;
  const qualifications = detailQuery.data.qualifications;
  const assignedClasses = detailQuery.data.assignedClasses;
  const sessions = detailQuery.data.sessions;

  return (
    <>
      <BackButton fallbackTo="/app/accounts" />

      <PageHeader
        title={`${String(teacher.fullName)} (${String(teacher.staffCode)})`}
        subtitle={`${roleNames[String(teacher.role)] ?? String(teacher.role)}${
          teacher.email ? ` · ${String(teacher.email)}` : ''
        }${teacher.phoneNumber ? ` · ${String(teacher.phoneNumber)}` : ''}`}
        actions={
          <StatusPill tone={teacher.isActive ? 'mint' : 'coral'}>
            {teacher.isActive ? 'Đang công tác' : 'Đã khóa'}
          </StatusPill>
        }
      />

      <div className="hm-kpi-grid-3">
        <KpiCard
          variant="solid"
          solidTone="brand"
          label="Lớp phụ trách"
          value={assignedClasses.length}
          unit="lớp"
          hint="Bao gồm nhóm nhỏ & kèm 1:1"
          icon={<BookIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="mint"
          label="Chuyên môn bộ môn"
          value={qualifications.length}
          unit="chứng nhận"
          hint="Điều kiện kiểm tra khi mở lớp"
          icon={<CheckSquareIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="indigo"
          label="Thời gian chuyển ca"
          value={Number(teacher.transitionBufferMinutes ?? 10)}
          unit="phút"
          hint="Đệm bắt buộc giữa 2 ca dạy"
          icon={<ClockIcon size={18} />}
        />
      </div>

      <div className="hm-split-main">
        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Lớp đang giảng dạy ({assignedClasses.length})</h2>
            </div>
          </div>
          {assignedClasses.length === 0 ? (
            <EmptyState title="Chưa phân công lớp dạy nào" />
          ) : (
            <div className="hm-auto-cards-grid-sm">
              {assignedClasses.map((cls) => {
                const stMeta = classStatusMeta(String(cls.status));
                return (
                  <Link
                    key={String(cls.id)}
                    to={`/app/classes/${String(cls.id)}`}
                    className="hm-flat-item hm-entity-card-link"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <StatusPill tone={subjectTone(String(cls.subjectCode))}>{String(cls.subjectName)}</StatusPill>
                      <StatusPill tone={stMeta.tone}>{stMeta.label}</StatusPill>
                    </div>
                    <strong>
                      {String(cls.name)} ({String(cls.classCode)})
                    </strong>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>
                      {modeLabel(String(cls.deliveryMode))} · {Number(cls.enrolledCount)} HV · {Number(cls.sessionsCount)} buổi được giao
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Chuyên môn giảng dạy</h2>
            </div>
          </div>
          {qualifications.length === 0 ? (
            <EmptyState title="Chưa khai báo chuyên môn bộ môn" />
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {qualifications.map((q) => (
                <div key={String(q.id)} className="hm-flat-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{String(q.subjectName)}</strong>
                    <StatusPill tone={subjectTone(String(q.subjectCode))}>{String(q.levelName)}</StatusPill>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="hm-card">
        <div className="hm-card-head">
          <div>
            <h2>Lịch các buổi giảng dạy ({sessions.length})</h2>
          </div>
        </div>
        {sessions.length === 0 ? (
          <EmptyState title="Chưa có buổi dạy nào" />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Lớp & Chủ đề</th>
                  <th>Phòng / Hình thức</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={String(s.id)}>
                    <td className="tabular" data-label="Thời gian">
                      <strong>
                        {formatClock(String(s.startTime))} – {formatClock(String(s.endTime))}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(String(s.startTime))}</div>
                    </td>
                    <td data-label="Lớp & Chủ đề">
                      <Link to={`/app/classes/${String(s.classId)}`} className="hm-entity-link">
                        <strong>
                          {String(s.className)} · Buổi {Number(s.sessionNumber)}
                        </strong>
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(s.topicTitle)}</div>
                    </td>
                    <td data-label="Phòng / Hình thức">
                      {s.roomId ? (
                        <Link to={`/app/rooms/${String(s.roomId)}`} className="hm-entity-link">
                          {String(s.roomName)}
                        </Link>
                      ) : (
                        <span>{String(s.roomName)}</span>
                      )}
                    </td>
                    <td data-label="Trạng thái">
                      <StatusPill tone={s.status === 'LOCKED' ? 'neutral' : s.status === 'POSTPONED' ? 'cream' : 'mint'}>
                        {s.status === 'LOCKED' ? 'Hoàn thành' : s.status === 'POSTPONED' ? 'Đã hoãn' : 'Sắp diễn ra'}
                      </StatusPill>
                    </td>
                    <td data-label="Thao tác">
                      {(user.role === 'MANAGER' || user.role === 'TEACHER') && (
                        <button
                          type="button"
                          className="hm-btn hm-btn-secondary hm-btn-sm"
                          onClick={() => navigate(`/app/attendance?sessionId=${encodeURIComponent(String(s.id))}`)}
                        >
                          Điểm danh
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export function RoomDetailPage({ user }: { user: User }) {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'peach' | 'coral'; text: string } | null>(null);

  const detailQuery = useQuery({
    queryKey: ['room-detail', id],
    queryFn: () => api.roomDetail(id),
    enabled: Boolean(id),
  });

  const toggleStatusMut = useMutation({
    onMutate: () => {
      const rm = detailQuery.data?.room;
      return {
        prevStatus: String(rm?.maintenanceStatus ?? 'READY'),
        prevNote: String(rm?.maintenanceNote ?? ''),
      };
    },
    mutationFn: (nextStatus: 'READY' | 'MAINTENANCE') =>
      api.updateRoom(id, {
        maintenanceStatus: nextStatus,
        maintenanceNote: nextStatus === 'MAINTENANCE' ? 'Bảo trì & kiểm tra thiết bị phòng đàn' : '',
      }),
    onSuccess: (res: unknown, _vars, ctx) => {
      const r = res as { affectedFutureSessions?: number };
      setFeedback({
        tone: r.affectedFutureSessions ? 'peach' : 'mint',
        text: r.affectedFutureSessions
          ? `Đã cập nhật trạng thái phòng. Có ${r.affectedFutureSessions} buổi tương lai cần điều phối phòng.`
          : 'Đã cập nhật trạng thái phòng đàn.',
      });
      void qc.invalidateQueries({ queryKey: ['room-detail', id] });
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Cập nhật trạng thái phòng đàn thành công.',
        undoSuccessMessage: 'Đã hoàn tác trạng thái phòng đàn.',
        onUndo: ctx
          ? async () => {
              await api.updateRoom(id, {
                maintenanceStatus: ctx.prevStatus,
                maintenanceNote: ctx.prevNote,
              });
              void qc.invalidateQueries({ queryKey: ['room-detail', id] });
              void qc.invalidateQueries({ queryKey: ['rooms'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật phòng đàn.',
      }),
  });

  if (detailQuery.isPending) return <DetailPageSkeleton />;

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <>
        <BackButton fallbackTo="/app/rooms" />
        <NoticeBanner tone="coral" onRetry={() => void detailQuery.refetch()}>
          Không tìm thấy thông tin phòng học này.
        </NoticeBanner>
      </>
    );
  }

  const room = detailQuery.data.room;
  const equipments = detailQuery.data.equipments;
  const sessions = detailQuery.data.sessions;
  const isMaint = room.maintenanceStatus !== 'READY';
  const totalBroken = equipments.reduce((acc, e) => acc + Number(e.brokenQuantity ?? 0), 0);

  return (
    <>
      <BackButton fallbackTo="/app/rooms" />

      <PageHeader
        title={`${String(room.roomCode)} · ${String(room.name)}`}
        subtitle={`Trần người tối đa: ${Number(room.maxHumanCapacity)} · Đệm giữa 2 ca: ${Number(room.bufferMinutes)} phút${
          room.maintenanceNote ? ` · ${String(room.maintenanceNote)}` : ''
        }`}
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusPill tone={isMaint ? 'peach' : 'mint'}>{isMaint ? 'Đang bảo trì' : 'Sẵn sàng đón lớp'}</StatusPill>
            {isManager && (
              <button
                type="button"
                className={`hm-btn ${isMaint ? 'hm-btn-primary' : 'hm-btn-danger'} hm-btn-sm`}
                onClick={() => {
                  const next = isMaint ? 'READY' : 'MAINTENANCE';
                  confirmAction({
                    title: next === 'MAINTENANCE' ? `Chuyển phòng ${String(room.roomCode)} sang bảo trì?` : `Mở lại phòng ${String(room.roomCode)}?`,
                    description:
                      next === 'MAINTENANCE'
                        ? 'Phòng sẽ tạm ngưng nhận lịch mới và cảnh báo các buổi đã xếp tại phòng này.'
                        : 'Phòng sẽ trở lại trạng thái Sẵn sàng đón lớp.',
                    confirmText: next === 'MAINTENANCE' ? 'Chuyển bảo trì' : 'Mở lại phòng',
                    danger: next === 'MAINTENANCE',
                    onConfirm: () => toggleStatusMut.mutateAsync(next),
                  });
                }}
              >
                {isMaint ? 'Đưa phòng hoạt động lại' : 'Bật chế độ bảo trì'}
              </button>
            )}
          </div>
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-kpi-grid-3">
        <KpiCard
          variant="solid"
          solidTone="brand"
          label="Sức chứa phòng"
          value={Number(room.maxHumanCapacity)}
          unit="người"
          hint={`Khoảng đệm giữa ca ${Number(room.bufferMinutes)} phút`}
          icon={<UsersIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone={totalBroken > 0 ? 'peach' : 'mint'}
          label="Thiết bị cần sửa"
          value={totalBroken}
          unit="thiết bị"
          hint={`${equipments.length} hạng mục nhạc cụ & âm thanh`}
          icon={<RoomPianoIcon size={18} />}
        />
        <KpiCard
          variant="solid"
          solidTone="indigo"
          label="Buổi học đã xếp"
          value={sessions.length}
          unit="buổi"
          hint="Bao gồm lịch sắp tới tại phòng"
          icon={<CalendarIcon size={18} />}
        />
      </div>

      <section className="hm-card">
        <div className="hm-card-head">
          <div>
            <h2>Danh sách thiết bị & Nhạc cụ ({equipments.length})</h2>
          </div>
        </div>
        <div className="hm-table-wrap">
          <table className="hm-table hm-table-responsive">
            <thead>
              <tr>
                <th>Thiết bị</th>
                <th>Bộ môn</th>
                <th>Cơ chế tính sức chứa</th>
                <th>Sử dụng tốt</th>
                <th>Hỏng / Cần bảo trì</th>
              </tr>
            </thead>
            <tbody>
              {equipments.map((eq) => (
                <tr key={String(eq.id)}>
                  <td data-label="Thiết bị">
                    <strong>{String(eq.equipmentName)}</strong>
                  </td>
                  <td data-label="Bộ môn">{String(eq.subjectName)}</td>
                  <td data-label="Cơ chế tính">
                    <StatusPill tone={eq.isIndividualUnit ? 'brand' : 'mint'}>
                      {eq.isIndividualUnit ? '1 HV / 1 nhạc cụ' : 'Âm thanh chung'}
                    </StatusPill>
                  </td>
                  <td className="tabular" data-label="Sử dụng tốt">
                    <strong>
                      {Number(eq.goodQuantity)}/{Number(eq.totalQuantity)} tốt
                    </strong>
                  </td>
                  <td className="tabular" data-label="Hỏng / Bảo trì">
                    <StatusPill tone={Number(eq.brokenQuantity) > 0 ? 'coral' : 'mint'}>
                      {Number(eq.brokenQuantity)} hỏng
                    </StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hm-card">
        <div className="hm-card-head">
          <div>
            <h2>Lịch sử & Kế hoạch sử dụng phòng ({sessions.length})</h2>
          </div>
        </div>
        {sessions.length === 0 ? (
          <EmptyState title="Chưa có buổi học nào tại phòng này" />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Lớp & Chủ đề</th>
                  <th>Giảng viên</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={String(s.id)}>
                    <td className="tabular" data-label="Thời gian">
                      <strong>
                        {formatClock(String(s.startTime))} – {formatClock(String(s.endTime))}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(String(s.startTime))}</div>
                    </td>
                    <td data-label="Lớp & Chủ đề">
                      <Link to={`/app/classes/${String(s.classId)}`} className="hm-entity-link">
                        <strong>
                          {String(s.className)} ({String(s.classCode)}) · Buổi {Number(s.sessionNumber)}
                        </strong>
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(s.topicTitle)}</div>
                    </td>
                    <td data-label="Giảng viên">
                      <Link to={`/app/teachers/${String(s.teacherId)}`} className="hm-entity-link">
                        {String(s.teacherName)}
                      </Link>
                    </td>
                    <td data-label="Trạng thái">
                      <StatusPill tone={s.status === 'LOCKED' ? 'neutral' : s.status === 'POSTPONED' ? 'cream' : 'mint'}>
                        {s.status === 'LOCKED' ? 'Hoàn thành' : s.status === 'POSTPONED' ? 'Đã hoãn' : 'Sắp diễn ra'}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
