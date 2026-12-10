import { useState } from 'react';
import { Button, Input, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { PlusIcon } from '../components/Icons';
import { useToast } from '../components/ToastContext';
import {
  approvalTypeLabel,
  auditActionLabel,
  CardGridSkeleton,
  EmptyState,
  formatDateTimeVi,
  formatDateVi,
  formatVnd,
  NoticeBanner,
  PageHeader,
  roleNames,
  SegmentedFilter,
  StatusPill,
  TableCardSkeleton,
  useConfirmAction,
} from '../components/UiPrimitives';

const snapshotLabels: Record<string, string> = {
  studentName: 'Học viên', classCode: 'Mã lớp', sessionNumber: 'Buổi học',
  enrolledCount: 'Đã ghi danh', minCapacity: 'Sĩ số tối thiểu', requiredMinCapacity: 'Ngưỡng theo quy định',
  status: 'Trạng thái', note: 'Ghi chú', skillName: 'Kỹ năng', level: 'Mức đánh giá', comment: 'Nhận xét',
  receiptCode: 'Số phiếu', remainingBalance: 'Số dư', refundAmount: 'Số tiền hoàn trả',
  hoursBeforeSession: 'Báo trước (giờ)', requiredNoticeHours: 'Yêu cầu báo trước (giờ)',
  appliedMakeupExpiryDays: 'Thời hạn học bù (ngày)', extensionDays: 'Số ngày gia hạn', expiresAt: 'Hạn học bù',
};

const snapshotStates: Record<string, string> = {
  PREPARING: 'Chuẩn bị', ENROLLING: 'Đang tuyển sinh', ONGOING: 'Đang học',
  PRESENT: 'Có mặt', ABSENT: 'Vắng', NOT_ASSESSED: 'Chưa đánh giá', PRACTICING: 'Đang luyện', ACHIEVED: 'Đạt',
  PENDING: 'Chờ xử lý', REFUNDED: 'Đã hoàn trả', NO_MAKEUP_RIGHT: 'Chưa có quyền học bù',
  PENDING_SLOT: 'Chờ xếp lịch', EXPIRED: 'Hết hạn',
};

function snapshotValue(key: string, value: unknown) {
  if (value == null || value === '') return '—';
  if (key === 'refundAmount' || key === 'remainingBalance') return formatVnd(Number(value));
  if (key === 'expiresAt') return formatDateTimeVi(String(value));
  if (key === 'status' || key === 'level') return snapshotStates[String(value)] ?? 'Chưa xác định';
  return String(value);
}

function approvalEffect(kind: string, before: Record<string, unknown> | null, proposed: Record<string, unknown> | null) {
  switch (kind) {
    case 'POST_LOCK_ATTENDANCE_EDIT':
      return before?.status === 'ABSENT' && proposed?.status === 'PRESENT'
        ? 'Cập nhật thành Có mặt và thu hồi quyền học bù còn hiệu lực của buổi này nếu có.'
        : 'Cập nhật điểm danh đã chốt.';
    case 'POST_LOCK_ASSESSMENT_EDIT': return 'Cập nhật mức đánh giá hoặc nhận xét và ghi lịch sử.';
    case 'UNDER_MIN_CAPACITY_CLASS':
      return proposed?.status === 'ONGOING' ? 'Chuyển lớp sang Đang học.' : 'Cho phép lớp bắt đầu tuyển sinh với sĩ số tối thiểu đã đề nghị.';
    case 'PENDING_FUND_REFUND': return 'Ghi nhận hoàn trả trong sổ, đưa số dư về 0 và đóng việc đối soát.';
    case 'LATE_LEAVE_MAKEUP_EXCEPTION': return 'Cấp quyền học bù cho buổi đã báo nghỉ muộn.';
    case 'MAKEUP_EXPIRY_EXTENSION': return 'Gia hạn quyền học bù theo số ngày đã đề nghị.';
    default: return '';
  }
}

function parseSnap(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function ApprovalsPage({ user, embeddedHistory }: { user: User; embeddedHistory?: boolean }) {
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const [searchParams, setSearchParams] = useSearchParams();
  const approvalsQuery = useQuery({ queryKey: ['approvals'], queryFn: () => api.approvals() });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const decideMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      api.decideApproval(id, decision, notes[id] ?? ''),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.effectSummary || 'Đã lưu quyết định phê duyệt.' });
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void qc.invalidateQueries({ queryKey: ['pending-funds'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['receipts'] });
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['class-detail'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['makeup-rights'] });
      toast({
        message: 'Đã lưu quyết định phê duyệt.',
        description: res.effectSummary || undefined,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không xử lý được yêu cầu.' }),
  });

  const approvals = approvalsQuery.data ?? [];
  const requested = approvals.find((item) => item.id === searchParams.get('approvalId'));
  const showHistory = requested ? requested.status !== 'PENDING' : embeddedHistory ?? (searchParams.get('approval') === 'history');
  const list = approvals.filter((item) => (item.status !== 'PENDING') === showHistory);
  if (requested) list.sort((left, right) => Number(right.id === requested.id) - Number(left.id === requested.id));

  return (
    <>
      {embeddedHistory === undefined && (
        <PageHeader title="Phê duyệt" subtitle="Xem lý do và hệ quả trước khi quyết định." />
      )}

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      {embeddedHistory === undefined && <SegmentedFilter
        ariaLabel="Trạng thái yêu cầu phê duyệt"
        value={showHistory ? 'history' : 'pending'}
        options={[{ value: 'pending', label: 'Chờ duyệt' }, { value: 'history', label: 'Lịch sử' }]}
        onChange={(value) => {
          const next = new URLSearchParams(searchParams);
          next.delete('approvalId');
          next.set('approval', value);
          setSearchParams(next);
        }}
      />}
      <div style={{ display: 'grid', gap: 16 }}>
        {approvalsQuery.isPending ? (
          <CardGridSkeleton count={3} />
        ) : approvalsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void approvalsQuery.refetch()}>
            Chưa tải được danh sách phê duyệt.
          </NoticeBanner>
        ) : list.length === 0 ? (
          <div className="hm-card">
            <EmptyState title="Không có yêu cầu phê duyệt nào" />
          </div>
        ) : (
          list.map((a) => {
            const before = parseSnap(a.beforeSnapshot);
            const proposed = parseSnap(a.proposedSnapshot);
            const st = String(a.status);
            const kind = String(a.approvalType);
            const title = kind === 'UNDER_MIN_CAPACITY_CLASS'
              ? (proposed?.status === 'ONGOING' ? 'Đề nghị khai giảng sớm' : 'Đề nghị đặt sĩ số tối thiểu dưới ngưỡng')
              : approvalTypeLabel(kind);
            const effect = approvalEffect(kind, before, proposed);
            return (
              <section key={String(a.id)} className="hm-card" style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <StatusPill tone={st === 'PENDING' ? 'peach' : st === 'APPROVED' ? 'mint' : 'coral'}>
                        {st === 'PENDING' ? 'Chờ duyệt' : st === 'APPROVED' ? 'Đã duyệt' : 'Từ chối'}
                      </StatusPill>
                      <strong>{title}</strong>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-3)', marginTop: 4 }}>
                      Người đề nghị: {String(a.requestedByName)} · {formatDateTimeVi(String(a.createdAt))}
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: 14, color: 'var(--ink-1)' }}>
                  <strong>Lý do:</strong> {String(a.reason)}
                </p>

                {(before || proposed) && (
                  <div className="hm-diff-grid">
                    <div className="hm-diff-box">
                      <strong style={{ display: 'block', marginBottom: 6, color: 'var(--ink-label)' }}>TRƯỚC KHI SỬA</strong>
                      {before &&
                        Object.entries(before).map(([k, v]) => (
                          snapshotLabels[k] ? <div key={k}>{snapshotLabels[k]} · <strong>{snapshotValue(k, v)}</strong></div> : null
                        ))}
                    </div>
                    <div className="hm-diff-box proposed">
                      <strong style={{ display: 'block', marginBottom: 6, color: 'var(--brand-soft-fg)' }}>ĐỀ NGHỊ THAY ĐỔI</strong>
                      {proposed &&
                        Object.entries(proposed).map(([k, v]) => (
                          snapshotLabels[k] ? <div key={k}>{snapshotLabels[k]} · <strong>{snapshotValue(k, v)}</strong></div> : null
                        ))}
                    </div>
                  </div>
                )}

                {st === 'PENDING' && effect && <NoticeBanner tone="brand">{effect}</NoticeBanner>}
                {st === 'PENDING' && isManager ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Input
                      aria-label={`Ghi chú phê duyệt cho yêu cầu của ${String(a.requestedByName)}`}
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Ghi chú duyệt của Quản lý…"
                      value={notes[String(a.id)] ?? ''}
                      onChange={(e) => setNotes((p) => ({ ...p, [String(a.id)]: e.target.value }))}
                    />
                    <Button
                      danger
                      loading={decideMut.isPending}
                      onClick={() =>
                        confirmAction({
                          title: 'Từ chối yêu cầu phê duyệt?',
                          description: `Yêu cầu "${title}" từ ${String(a.requestedByName)} sẽ bị từ chối và không áp dụng thay đổi.`,
                          confirmText: 'Từ chối yêu cầu',
                          danger: true,
                          onConfirm: () => decideMut.mutateAsync({ id: String(a.id), decision: 'REJECTED' }),
                        })
                      }
                    >
                      Từ chối
                    </Button>
                    <Button
                      type="primary"
                      loading={decideMut.isPending}
                      onClick={() =>
                        confirmAction({
                          title: 'Phê duyệt & áp dụng thay đổi?',
                          description: effect || `Áp dụng yêu cầu "${title}" của ${String(a.requestedByName)}.`,
                          confirmText: 'Phê duyệt & Áp dụng',
                          onConfirm: () => decideMut.mutateAsync({ id: String(a.id), decision: 'APPROVED' }),
                        })
                      }
                    >
                      Phê duyệt & Áp dụng
                    </Button>
                  </div>
                ) : (
                  Boolean(a.reviewerNote) && (
                    <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                      Ghi chú xử lý ({String(a.reviewedByName ?? '')}): <strong>{String(a.reviewerNote)}</strong>
                    </div>
                  )
                )}
              </section>
            );
          })
        )}
      </div>
    </>
  );
}

export function WorkQueuePage({ user }: { user: User }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = requestedTab === 'approvals' || requestedTab === 'history' ? requestedTab : 'open';

  return (
    <>
      <PageHeader title="Việc cần xử lý" />
      <SegmentedFilter
        ariaLabel="Trạng thái việc cần xử lý"
        value={tab}
        options={[
          { value: 'open', label: 'Việc đang mở' },
          { value: 'approvals', label: 'Chờ duyệt' },
          { value: 'history', label: 'Lịch sử' },
        ]}
        onChange={(value) => setSearchParams({ tab: value })}
      />
      {tab !== 'approvals' && <TasksPage history={tab === 'history'} />}
      {tab !== 'open' && (
        <section aria-label={tab === 'history' ? 'Lịch sử phê duyệt' : 'Yêu cầu chờ duyệt'}>
          {tab === 'history' && <h2>Phê duyệt đã xử lý</h2>}
          <ApprovalsPage user={user} embeddedHistory={tab === 'history'} />
        </section>
      )}
    </>
  );
}

export function TasksPage({ history }: { history?: boolean }) {
  const [searchParams] = useSearchParams();
  const taskId = searchParams.get('taskId');
  const qc = useQueryClient();
  const toast = useToast();
  const tasksQuery = useQuery({ queryKey: ['tasks'], queryFn: () => api.tasks() });
  const [filter, setFilter] = useState('ALL');
  const [editTask, setEditTask] = useState<Record<string, unknown> | null>(null);
  const [contactNote, setContactNote] = useState('');
  const [nextStatus, setNextStatus] = useState('RESOLVED');
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const updateMut = useMutation({
    onMutate: () => ({
      id: String(editTask!.id),
      prevStatus: String(editTask!.status ?? 'OPEN'),
      prevContactResult: String(editTask!.latestContactResult ?? ''),
    }),
    mutationFn: () => api.updateTask(String(editTask!.id), { status: nextStatus, latestContactResult: contactNote }),
    onSuccess: (_res, _vars, ctx) => {
      setEditTask(null);
      setContactNote('');
      setFeedback({ tone: 'mint', text: 'Đã cập nhật tiến độ xử lý nhắc việc.' });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Cập nhật nhắc việc thành công.',
        undoSuccessMessage: 'Đã hoàn tác cập nhật nhắc việc.',
        onUndo: ctx?.id
          ? async () => {
              await api.updateTask(ctx.id, {
                status: ctx.prevStatus,
                latestContactResult: ctx.prevContactResult,
              });
              void qc.invalidateQueries({ queryKey: ['tasks'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật nhắc việc.',
      }),
  });

  const allTasks = (tasksQuery.data ?? []).filter((task) => {
    if (taskId) return task.id === taskId;
    return history === undefined || (task.status === 'RESOLVED') === history;
  });
  const tasks = allTasks.filter((t) => filter === 'ALL' || t.taskType === filter);

  return (
    <>
      {history === undefined && <PageHeader title="Bảng việc cần xử lý & Nhật ký liên hệ" />}
      {history && <h2>Việc đã hoàn tất</h2>}
      {taskId && <Link className="hm-btn-link" to="/app/tasks">Xem tất cả đầu việc</Link>}

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-card" style={{ display: 'grid', gap: 16 }}>
        <SegmentedFilter
          ariaLabel="Lọc đầu việc theo loại"
          value={filter}
          options={[
            { value: 'ALL', label: `Tất cả (${allTasks.length})` },
            {
              value: 'MAKEUP_EXPIRING_SOON',
              label: `Học bù (${allTasks.filter((t) => t.taskType === 'MAKEUP_EXPIRING_SOON').length})`,
            },
            {
              value: 'PENDING_FUND_FOLLOWUP',
              label: `Tiền chờ (${allTasks.filter((t) => t.taskType === 'PENDING_FUND_FOLLOWUP').length})`,
            },
            {
              value: 'CONSECUTIVE_ABSENCE',
              label: `Vắng liên tiếp (${allTasks.filter((t) => t.taskType === 'CONSECUTIVE_ABSENCE').length})`,
            },
            {
              value: 'SCHEDULE_CHANGE_NOTIFY',
              label: `Đổi lịch / Bảo trì (${allTasks.filter((t) => t.taskType === 'SCHEDULE_CHANGE_NOTIFY').length})`,
            },
          ]}
          onChange={setFilter}
        />

        {tasksQuery.isPending ? (
          <TableCardSkeleton rows={4} />
        ) : tasksQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void tasksQuery.refetch()}>
            Chưa tải được bảng việc cần xử lý.
          </NoticeBanner>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="Hiện không có việc cần xử lý"
            description="Hiện chưa có đầu việc hoặc nhắc việc nào được giao cho bạn."
          />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Đầu việc</th>
                  <th>Học viên / SĐT</th>
                  <th>Kết quả liên hệ</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={String(t.id)}>
                    <td data-label="Đầu việc">
                      <strong>{String(t.title)}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(t.description)}</div>
                      {t.taskType === 'PENDING_FUND_FOLLOWUP' && (
                        <Link className="hm-btn-link" to={`/app/pending-funds?receipt=${encodeURIComponent(String(t.referenceCode))}`}>
                          Mở khoản tiền · {String(t.referenceCode)}
                        </Link>
                      )}
                    </td>
                    <td data-label="Học viên / SĐT">
                      <div>{String(t.studentName ?? 'Hệ thống')}</div>
                      <span style={{ fontSize: 12, color: 'var(--brand-soft-fg)' }}>{String(t.contactPhone ?? '')}</span>
                    </td>
                    <td style={{ maxWidth: 240, fontSize: 13 }} data-label="Kết quả liên hệ">{String(t.latestContactResult ?? 'Chưa ghi nhận')}</td>
                    <td data-label="Trạng thái">
                      <StatusPill tone={t.status === 'OPEN' ? 'peach' : t.status === 'IN_PROGRESS' ? 'cream' : 'mint'}>
                        {t.status === 'OPEN' ? 'Mới' : t.status === 'IN_PROGRESS' ? 'Đang xử lý' : 'Đã xong'}
                      </StatusPill>
                    </td>
                    <td data-label="Thao tác">
                      {t.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          className="hm-btn hm-btn-secondary hm-btn-sm"
                          onClick={() => {
                            setEditTask(t);
                            setContactNote(String(t.latestContactResult ?? ''));
                            setNextStatus(String(t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED'));
                          }}
                        >
                          Cập nhật kết quả
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={Boolean(editTask)} onCancel={() => setEditTask(null)} footer={null} title="Ghi nhận kết quả liên hệ / xử lý">
        {editTask && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <strong>{String(editTask.title)}</strong>
            <label htmlFor="tk-status" style={{ fontSize: 13, fontWeight: 600 }}>Trạng thái xử lý</label>
            <Select
              id="tk-status"
              style={{ width: '100%' }}
              value={nextStatus}
              onChange={setNextStatus}
              options={[
                { value: 'OPEN', label: 'Mới' },
                { value: 'IN_PROGRESS', label: 'Đang theo dõi' },
                { value: 'RESOLVED', label: 'Đã hoàn tất xử lý' },
              ]}
            />
            <label htmlFor="tk-note" style={{ fontSize: 13, fontWeight: 600 }}>Kết quả liên hệ / xử lý</label>
            <Input.TextArea
              id="tk-note"
              rows={3}
              placeholder="Ghi chú nội dung đã trao đổi với phụ huynh / giảng viên…"
              value={contactNote}
              onChange={(e) => setContactNote(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setEditTask(null)}>Đóng</Button>
              <Button type="primary" loading={updateMut.isPending} onClick={() => updateMut.mutate()}>
                Lưu cập nhật
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function AccountsPage({ user }: { user: User }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: () => api.accounts() });

  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ACADEMIC_STAFF' | 'TEACHER' | 'MANAGER'>('TEACHER');
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const createMut = useMutation({
    mutationFn: () => api.createStaffAccount({ fullName, email, role }),
    onSuccess: (res) => {
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setFeedback({ tone: 'mint', text: `Đã cấp tài khoản ${String(res.account.email)} · Mật khẩu tạm: ${res.temporaryPassword}` });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      const createdId = res.account?.id ? String(res.account.id) : '';
      toast({
        message: 'Cấp tài khoản nhân sự thành công.',
        description: String(res.account.email ?? ''),
        undoSuccessMessage: 'Đã khóa tài khoản vừa cấp.',
        onUndo: createdId
          ? async () => {
              await api.toggleAccountStatus(createdId, false);
              void qc.invalidateQueries({ queryKey: ['accounts'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cấp tài khoản mới.',
      }),
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.toggleAccountStatus(id, isActive),
    onSuccess: (_res, { id, isActive }) => {
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      toast({
        message: isActive ? 'Mở khóa tài khoản thành công.' : 'Khóa tài khoản thành công.',
        undoSuccessMessage: isActive ? 'Đã khóa lại tài khoản.' : 'Đã mở khóa lại tài khoản.',
        onUndo: async () => {
          await api.toggleAccountStatus(id, !isActive);
          void qc.invalidateQueries({ queryKey: ['accounts'] });
        },
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật trạng thái tài khoản.',
      }),
  });

  return (
    <>
      <PageHeader
        title="Quản lý Tài khoản & Phân quyền 4 vai trò"
        subtitle="Quản lý tài khoản Quản lý, Giáo vụ, Giảng viên và Học viên; thu hồi phiên ngay khi khóa tài khoản."
        actions={
          isManager && (
            <button type="button" className="hm-btn hm-btn-primary" onClick={() => setCreateOpen(true)}>
              <PlusIcon />
              Cấp tài khoản nhân sự
            </button>
          )
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-card">
        {accountsQuery.isPending ? (
          <TableCardSkeleton rows={5} />
        ) : accountsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void accountsQuery.refetch()}>
            Chưa tải được danh sách tài khoản.
          </NoticeBanner>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Họ tên & Mã</th>
                  <th>Email đăng nhập</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                  {isManager && <th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {(accountsQuery.data ?? []).map((acc) => {
                  const detailRoute = acc.staffId
                    ? `/app/teachers/${String(acc.staffId)}`
                    : acc.studentId
                      ? `/app/students/${String(acc.studentId)}`
                      : null;
                  return (
                    <tr
                      key={String(acc.id)}
                      className={detailRoute ? 'hm-clickable-row' : undefined}
                      onClick={() => {
                        if (detailRoute) navigate(detailRoute);
                      }}
                    >
                      <td data-label="Họ tên & Mã">
                        {detailRoute ? (
                          <Link
                            to={detailRoute}
                            className="hm-entity-link"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <strong>{String(acc.fullName)}</strong>
                          </Link>
                        ) : (
                          <strong>{String(acc.fullName)}</strong>
                        )}
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(acc.code)}</div>
                      </td>
                      <td data-label="Email đăng nhập">{String(acc.email)}</td>
                      <td data-label="Vai trò">
                        <StatusPill tone={acc.role === 'MANAGER' ? 'brand' : acc.role === 'STUDENT' ? 'mint' : 'peach'}>
                          {roleNames[String(acc.role)] ?? String(acc.role)}
                        </StatusPill>
                      </td>
                      <td data-label="Trạng thái">
                        <StatusPill tone={acc.isActive ? 'mint' : 'coral'}>
                          {acc.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                        </StatusPill>
                      </td>
                      {isManager && (
                        <td data-label="Thao tác" onClick={(e) => e.stopPropagation()}>
                          {acc.id !== user.id && (
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() =>
                                confirmAction({
                                  title: acc.isActive
                                    ? `Khóa tài khoản ${String(acc.fullName)}?`
                                    : `Mở khóa tài khoản ${String(acc.fullName)}?`,
                                  description: acc.isActive
                                    ? `Tài khoản ${String(acc.email)} (${roleNames[String(acc.role)] ?? String(acc.role)}) sẽ bị khóa và thu hồi toàn bộ phiên đăng nhập ngay lập tức.`
                                    : `Khôi phục quyền đăng nhập cho tài khoản ${String(acc.email)}.`,
                                  confirmText: acc.isActive ? 'Khóa tài khoản' : 'Mở khóa',
                                  danger: Boolean(acc.isActive),
                                  onConfirm: () => toggleMut.mutateAsync({ id: String(acc.id), isActive: !acc.isActive }),
                                })
                              }
                            >
                              {acc.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
                            </button>
                          )}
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

      <Modal open={createOpen} onCancel={() => setCreateOpen(false)} footer={null} title="Cấp tài khoản nhân sự mới">
        <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
          <label htmlFor="acc-name" style={{ fontSize: 13, fontWeight: 600 }}>Họ và tên *</label>
          <Input id="acc-name" placeholder="Họ và tên *" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <label htmlFor="acc-email" style={{ fontSize: 13, fontWeight: 600 }}>Email đăng nhập *</label>
          <Input id="acc-email" placeholder="Email đăng nhập *" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="acc-role" style={{ fontSize: 13, fontWeight: 600 }}>Vai trò</label>
          <Select
            id="acc-role"
            value={role}
            onChange={setRole}
            options={[
              { value: 'TEACHER', label: 'Giảng viên' },
              { value: 'ACADEMIC_STAFF', label: 'Giáo vụ' },
              { value: 'MANAGER', label: 'Quản lý' },
            ]}
          />
          <Button type="primary" loading={createMut.isPending} onClick={() => createMut.mutate()}>
            Tạo tài khoản
          </Button>
        </div>
      </Modal>
    </>
  );
}

const MECH_LABEL: Record<string, { label: string; tone: 'brand' | 'mint' | 'peach' }> = {
  COMMITMENT_SNAPSHOT: { label: 'Cam kết theo hồ sơ', tone: 'brand' },
  OPERATIONAL_DATE: { label: 'Điều kiện vận hành', tone: 'mint' },
  REMINDER_THRESHOLD: { label: 'Ngưỡng nhắc việc', tone: 'peach' },
};

export function ParametersPage({ user }: { user: User }) {
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const paramsQuery = useQuery({ queryKey: ['parameters'], queryFn: () => api.parameters() });

  const [editParam, setEditParam] = useState<Record<string, unknown> | null>(null);
  const [val, setVal] = useState('');
  const [rule, setRule] = useState('');
  const [msg, setMsg] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const saveMut = useMutation({
    onMutate: () => ({
      id: String(editParam!.id),
      prevVal: String(editParam!.expectedValue ?? ''),
      prevRule: String(editParam!.shortRule ?? ''),
    }),
    mutationFn: () => api.updateParameter(String(editParam!.id), { expectedValue: val, shortRule: rule }),
    onSuccess: (res, _vars, ctx) => {
      setMsg({ tone: 'mint', text: res.message });
      setEditParam(null);
      void qc.invalidateQueries({ queryKey: ['parameters'] });
      toast({
        message: 'Cập nhật tham số nghiệp vụ thành công.',
        description: res.message,
        undoSuccessMessage: 'Đã hoàn tác tham số về giá trị trước đó.',
        onUndo: ctx?.id
          ? async () => {
              await api.updateParameter(ctx.id, {
                expectedValue: ctx.prevVal,
                shortRule: ctx.prevRule,
              });
              void qc.invalidateQueries({ queryKey: ['parameters'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setMsg({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật tham số.',
      }),
  });

  return (
    <>
      <PageHeader
        title="Cấu hình 12 Tham số nghiệp vụ"
        subtitle="Mỗi tham số tuân theo 1 trong 3 cơ chế hiệu lực nhằm bảo toàn cam kết lớp và hồ sơ đã thu phí."
      />

      {msg && <NoticeBanner tone={msg.tone}>{msg.text}</NoticeBanner>}

      <div className="hm-card">
        {paramsQuery.isPending ? (
          <TableCardSkeleton rows={6} />
        ) : paramsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void paramsQuery.refetch()}>
            Chưa tải được cấu hình tham số.
          </NoticeBanner>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tham số & Phạm vi</th>
                  <th>Giá trị đang áp dụng</th>
                  <th>Cơ chế hiệu lực</th>
                  <th>Quy tắc áp dụng</th>
                  {isManager && <th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {(paramsQuery.data ?? []).map((p) => {
                  const mech = MECH_LABEL[String(p.effectMechanism)] ?? MECH_LABEL.COMMITMENT_SNAPSHOT;
                  return (
                    <tr key={String(p.id)}>
                      <td className="tabular" data-label="STT">
                        <strong>{Number(p.paramOrder)}</strong>
                      </td>
                      <td data-label="Tham số & Phạm vi">
                        <strong>{String(p.paramName)}</strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(p.scopeAndUnit)}</div>
                      </td>
                      <td data-label="Giá trị đang áp dụng">
                        <strong>{String(p.expectedValue)}</strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>Hiệu lực từ: {formatDateVi(String(p.effectiveFrom))}</div>
                      </td>
                      <td data-label="Cơ chế hiệu lực">
                        <StatusPill tone={mech.tone}>{mech.label}</StatusPill>
                      </td>
                      <td style={{ maxWidth: 320, fontSize: 13 }} data-label="Quy tắc áp dụng">{String(p.shortRule)}</td>
                      {isManager && (
                        <td data-label="Thao tác">
                          <button
                            type="button"
                            className="hm-btn hm-btn-secondary hm-btn-sm"
                            onClick={() => {
                              setEditParam(p);
                              setVal(String(p.expectedValue));
                              setRule(String(p.shortRule));
                            }}
                          >
                            Điều chỉnh
                          </button>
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

      <Modal open={Boolean(editParam)} onCancel={() => setEditParam(null)} footer={null} title="Chỉnh sửa tham số nghiệp vụ">
        {editParam && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <strong>{String(editParam.paramName)}</strong>
            <label htmlFor="param-val" style={{ fontSize: 13, fontWeight: 600 }}>Giá trị áp dụng</label>
            <Input id="param-val" value={val} onChange={(e) => setVal(e.target.value)} />
            <label htmlFor="param-rule" style={{ fontSize: 13, fontWeight: 600 }}>Quy tắc chi tiết</label>
            <Input.TextArea id="param-rule" rows={2} value={rule} onChange={(e) => setRule(e.target.value)} />
            <Button
              type="primary"
              loading={saveMut.isPending}
              onClick={() =>
                confirmAction({
                  title: 'Lưu thay đổi tham số nghiệp vụ?',
                  description: `Tham số "${String(editParam.paramName)}" sẽ cập nhật sang giá trị mới "${val}". Các hồ sơ mới hoặc ngày vận hành tiếp theo sẽ áp dụng quy tắc này.`,
                  confirmText: 'Lưu thay đổi',
                  onConfirm: () => saveMut.mutateAsync(),
                })
              }
            >
              Lưu thay đổi
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}

export function AuditLogsPage() {
  const logsQuery = useQuery({ queryKey: ['audit-logs'], queryFn: () => api.auditLogs() });

  return (
    <>
      <PageHeader
        title="Nhật ký vận hành & Kiểm toán"
        subtitle="Ghi nhận mọi thao tác chốt điểm danh, thu học phí, chuyển tiền chờ, phê duyệt sửa sau chốt và cấu hình tham số."
      />

      <div className="hm-card">
        {logsQuery.isPending ? (
          <TableCardSkeleton rows={6} />
        ) : logsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void logsQuery.refetch()}>
            Chưa tải được nhật ký kiểm toán.
          </NoticeBanner>
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Người thực hiện</th>
                  <th>Hành động</th>
                  <th>Nội dung chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {(logsQuery.data ?? []).map((log) => (
                  <tr key={String(log.id)}>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }} data-label="Thời gian">
                      {formatDateTimeVi(String(log.createdAt))}
                    </td>
                    <td data-label="Người thực hiện">
                      <strong>{String(log.actorName)}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                        {roleNames[String(log.actorRole)] ?? String(log.actorRole)}
                      </div>
                    </td>
                    <td data-label="Hành động">
                      <StatusPill tone="brand">{auditActionLabel(String(log.action))}</StatusPill>
                    </td>
                    <td style={{ fontSize: 13 }} data-label="Nội dung chi tiết">{String(log.summary)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
