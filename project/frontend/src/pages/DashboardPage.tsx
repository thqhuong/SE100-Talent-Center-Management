import { useMemo, useState } from 'react';
import { Modal } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  BookIcon,
  CalendarIcon,
  CheckIcon,
  CheckSquareIcon,
  ChevronRightIcon,
  ClockIcon,
  PlusIcon,
  ReceiptIcon,
  RefreshIcon,
  RoomPianoIcon,
  ToolIcon,
  UsersIcon,
  VideoIcon,
} from '../components/Icons';
import {
  classTypeLabel,
  DashboardSkeleton,
  EmptyState,
  formatClock,
  formatDateVi,
  formatVnd,
  KpiCard,
  modeLabel,
  NoticeBanner,
  PageHeader,
  SegmentedFilter,
  StatusPill,
  subjectColorVar,
  type Tone,
} from '../components/UiPrimitives';

const OPS_TASK_TYPE_META: Record<string, { label: string; tone: Tone }> = {
  MAKEUP_EXPIRING_SOON: { label: 'Học bù', tone: 'brand' },
  PENDING_FUND_FOLLOWUP: { label: 'Tiền chờ', tone: 'peach' },
  CONSECUTIVE_ABSENCE: { label: 'Chuyên cần', tone: 'coral' },
  SCHEDULE_CHANGE_NOTIFY: { label: 'Bảo trì / Lịch', tone: 'mint' },
};

function getOpsTaskDueMeta(dueAt: unknown): { label: string; tone: Tone } | null {
  if (typeof dueAt !== 'string' || !dueAt.trim()) return null;
  const parsed = new Date(dueAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDue = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const diffDays = Math.round((startOfDue - startOfToday) / 86_400_000);
  const shortDate = `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  if (diffDays < 0) return { label: `Quá hạn · ${shortDate}`, tone: 'coral' };
  if (diffDays === 0) return { label: `Hôm nay · ${shortDate}`, tone: 'peach' };
  if (diffDays <= 2) return { label: `Gấp · ${shortDate}`, tone: 'peach' };
  return { label: `Hạn ${shortDate}`, tone: 'neutral' };
}

export default function DashboardPage({ user }: { user: User }) {
  const navigate = useNavigate();
  const [scheduleFilter, setScheduleFilter] = useState<'UPCOMING' | 'ALL'>('ALL');
  const [meetingInfo, setMeetingInfo] = useState<{ className: string; url: string; platform: string } | null>(null);
  const [meetingErr, setMeetingErr] = useState('');

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', user.id],
    queryFn: ({ signal }) => api.dashboardSummary(signal),
  });

  const data = summaryQuery.data;
  const isManager = user.role === 'MANAGER';
  const tasksQuery = useQuery({ queryKey: ['tasks'], queryFn: () => api.tasks(), enabled: isManager });
  const urgentTasks = (tasksQuery.data ?? [])
    .filter((task) => task.status === 'OPEN' || task.status === 'IN_PROGRESS')
    .sort((a, b) => String(a.dueAt ?? '9999').localeCompare(String(b.dueAt ?? '9999')))
    .slice(0, 4);

  const filteredTodaySessions = useMemo(() => {
    const list = data?.todaySessions ?? [];
    if (scheduleFilter === 'ALL') return list;
    const nowMs = Date.now();
    return list.filter((s) => new Date(s.endTime).getTime() >= nowMs);
  }, [data?.todaySessions, scheduleFilter]);

  async function openOnlineLink(sessionId: string) {
    setMeetingErr('');
    try {
      const res = await api.meetingLink(sessionId);
      setMeetingInfo({ className: res.className, url: res.onlineMeetingUrl, platform: res.platform });
    } catch (err) {
      setMeetingErr(
        err instanceof ApiError && err.serverMessage
          ? err.serverMessage
          : 'Không có quyền truy cập đường dẫn phòng học này.',
      );
    }
  }

  if (summaryQuery.isPending) {
    return <DashboardSkeleton />;
  }

  if (summaryQuery.isError || !data) {
    return (
      <NoticeBanner tone="coral" onRetry={() => void summaryQuery.refetch()}>
        Chưa tải được dữ liệu tổng quan. Vui lòng thử lại sau ít phút.
      </NoticeBanner>
    );
  }

  // STUDENT PORTAL DASHBOARD
  if (user.role === 'STUDENT') {
    const upcoming =
      data.upcomingSessions && data.upcomingSessions.length > 0
        ? data.upcomingSessions
        : data.nextSession
          ? [data.nextSession]
          : [];
    const next = upcoming[0] ?? null;
    const moreUpcoming = upcoming.slice(1);
    return (
      <>
        <PageHeader
          title={`Xin chào ${user.name}!`}
          subtitle={`Cổng học viên Harmony · ${data.dateLabel}`}
          actions={
            <Link to="/app/my-schedule" className="hm-btn hm-btn-primary">
              Xem toàn bộ lịch học
              <ArrowRightIcon />
            </Link>
          }
        />

        {meetingErr && <NoticeBanner tone="coral">{meetingErr}</NoticeBanner>}

        <div className="hm-card hm-card-tinted tone-brand">
          <div className="hm-card-head">
            <div>
              <h2>Buổi học sắp tới của bạn</h2>
              <p>Giáo trình và liên kết phòng học trực tuyến chỉ mở cho học viên có ghi danh hoặc lịch bù hợp lệ.</p>
            </div>
            <Link to="/app/my-progress" className="hm-btn hm-btn-secondary hm-btn-sm">
              Xem Hồ sơ tiến bộ
            </Link>
          </div>

          {!next ? (
            <EmptyState
              title="Hiện chưa có buổi học sắp tới"
              description="Nếu bạn mới báo nghỉ hoặc mới ghi danh, hãy kiểm tra lại danh sách lớp hoặc liên hệ Giáo vụ."
            />
          ) : (
            <div className="hm-student-upcoming-stack">
              <div className="hm-student-next-card">
                <div className="hm-student-next-info">
                  <div className="hm-student-next-meta">
                    <StatusPill tone={next.mode === 'ONLINE' ? 'brand' : 'mint'}>
                      {modeLabel(next.mode)}
                    </StatusPill>
                    <span className="hm-student-next-code">
                      {next.classCode} · {next.programName}
                    </span>
                  </div>
                  <strong className="hm-student-next-time tabular">
                    {formatClock(next.startsAt)} – {formatClock(next.endsAt)} · {formatDateVi(next.startsAt)}
                  </strong>
                  <span className="hm-student-next-topic">
                    Chủ đề: <strong>{next.topicTitle}</strong> · Giảng viên {next.teacherName}
                  </span>
                  <span className="hm-student-next-loc">Địa điểm: {next.location}</span>
                </div>

                <div className="hm-student-next-actions">
                  {next.mode === 'ONLINE' && (
                    <button
                      type="button"
                      className="hm-btn hm-btn-primary"
                      onClick={() => void openOnlineLink(next.id)}
                    >
                      <VideoIcon />
                      Vào lớp trực tuyến
                    </button>
                  )}
                  <Link to="/app/my-schedule" className="hm-btn hm-btn-secondary">
                    Xem giáo trình chi tiết
                  </Link>
                </div>
              </div>

              {moreUpcoming.length > 0 && (
                <div className="hm-upcoming-list">
                  {moreUpcoming.map((sess) => (
                    <div key={sess.id} className="hm-upcoming-mini-row">
                      <div>
                        <strong className="tabular">
                          {formatClock(sess.startsAt)} – {formatClock(sess.endsAt)} · {formatDateVi(sess.startsAt)}
                        </strong>
                        <span>
                          {sess.classCode} · {sess.topicTitle} · {sess.location}
                        </span>
                      </div>
                      <div className="hm-upcoming-mini-actions">
                        <StatusPill tone={sess.mode === 'ONLINE' ? 'brand' : 'mint'}>
                          {modeLabel(sess.mode)}
                        </StatusPill>
                        {sess.mode === 'ONLINE' && (
                          <button
                            type="button"
                            className="hm-btn hm-btn-secondary hm-btn-sm"
                            onClick={() => void openOnlineLink(sess.id)}
                          >
                            <VideoIcon size={14} />
                            Vào lớp
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="hm-kpi-grid">
          <KpiCard
            variant="solid"
            solidTone="brand"
            label="Lớp đang theo học"
            value={data.kpis.activeClassesCount ?? 0}
            unit="lớp"
            hint="Ghi danh chính thức hiệu lực"
            icon={<BookIcon size={20} />}
          />
          <KpiCard
            variant="solid"
            solidTone="mint"
            label="Buổi sắp tới"
            value={data.kpis.upcomingSessionsCount ?? 0}
            unit="buổi"
            hint="Bao gồm lịch chính & lịch bù"
            icon={<CalendarIcon size={18} />}
          />
          <KpiCard
            variant="solid"
            solidTone="peach"
            label="Quyền học bù"
            value={data.kpis.pendingMakeupCount ?? 0}
            unit="chờ xếp"
            hint={`${data.kpis.scheduledMakeupCount ?? 0} buổi bù đã xác nhận`}
            icon={<ClockIcon size={18} />}
          />
          <KpiCard
            variant="solid"
            solidTone="indigo"
            label="Phiếu thu học phí"
            value={data.recentReceiptsCount ?? 0}
            unit="phiếu"
            hint="Xem biên nhận trọn khóa"
            icon={<ReceiptIcon size={18} />}
          />
        </div>

        <Modal
          open={Boolean(meetingInfo)}
          onCancel={() => setMeetingInfo(null)}
          footer={null}
          title="Đường dẫn lớp học trực tuyến"
        >
          {meetingInfo && (
            <div className="hm-modal-stack">
              <p>
                Lớp: <strong>{meetingInfo.className}</strong> ({meetingInfo.platform})
              </p>
              <div className="hm-context-panel">
                <span className="hm-muted-xs">Đường dẫn lớp học trực tuyến của bạn:</span>
                <a href={meetingInfo.url} target="_blank" rel="noreferrer" className="hm-meeting-url">
                  {meetingInfo.url}
                </a>
              </div>
              <a href={meetingInfo.url} target="_blank" rel="noreferrer" className="hm-btn hm-btn-primary">
                <VideoIcon />
                Mở phòng học ngay
              </a>
            </div>
          )}
        </Modal>
      </>
    );
  }

  // TEACHER, ACADEMIC_STAFF, MANAGER DASHBOARD (Aligned 4-Tier Figma Layout)
  const isFinancialVisible = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';
  const collectedMillions = data.kpis.totalTuitionCollected
    ? (data.kpis.totalTuitionCollected / 1_000_000).toFixed(1).replace('.', ',')
    : '0';
  const sessionsList = filteredTodaySessions;
  const rooms = data.roomsStatus ?? [];
  const teachingCount = rooms.filter((r) => r.state === 'TEACHING').length;
  const readyCount = rooms.filter((r) => r.state === 'READY').length;
  const maintCount = rooms.filter((r) => r.state === 'MAINTENANCE').length;

  return (
    <>
      <PageHeader
        title={user.role === 'TEACHER' ? `Lịch giảng dạy hôm nay` : `Tổng quan vận hành hôm nay`}
        subtitle={`Chào ${user.name}! ${data.dateLabel} · ${(data.todaySessions ?? []).length} buổi học tại trung tâm & trực tuyến.`}
        actions={
          isFinancialVisible ? (
            <>
              <button type="button" className="hm-btn hm-btn-secondary" onClick={() => navigate('/app/classes')}>
                <PlusIcon />
                Tạo lớp
              </button>
              <button type="button" className="hm-btn hm-btn-primary" onClick={() => navigate('/app/students?enroll=1')}>
                <PlusIcon />
                Ghi danh học viên mới
              </button>
            </>
          ) : (
            <button type="button" className="hm-btn hm-btn-primary" onClick={() => navigate('/app/attendance')}>
              <CheckSquareIcon size={17} />
              Mở sổ điểm danh
            </button>
          )
        }
      />

      {isManager && (() => {
        const pendingApprovals = data.actionQueue?.pendingApprovalsCount ?? 0;
        const pendingFunds = data.actionQueue?.pendingFundsCount ?? 0;
        const pendingFundTotal = data.actionQueue?.pendingFundTotal ?? 0;
        const maintRooms = data.actionQueue?.maintenanceRoomsCount ?? 0;
        const openTasksCount = data.actionQueue?.openTasksCount ?? 0;
        const totalNeedsAttention = pendingApprovals + pendingFunds + openTasksCount;
        const isRefreshing = summaryQuery.isFetching || tasksQuery.isFetching;

        return (
          <section className="hm-card hm-ops-card" aria-labelledby="hm-ops-heading">
            <div className="hm-ops-head">
              <div className="hm-ops-title-group">
                <div className="hm-ops-title-row">
                  <h2 id="hm-ops-heading">Cần xử lý</h2>
                  <StatusPill tone={totalNeedsAttention > 0 ? 'peach' : 'mint'}>
                    <span className="tabular">
                      {totalNeedsAttention > 0 ? `${totalNeedsAttention} mục đang chờ` : 'Đã xử lý hết'}
                    </span>
                  </StatusPill>
                </div>
                <p>Phê duyệt ngoại lệ, đối soát tiền chờ và đầu việc sát hạn</p>
              </div>
              <div className="hm-ops-actions">
                <button
                  type="button"
                  className={`hm-ops-refresh-btn${isRefreshing ? ' is-spinning' : ''}`}
                  aria-label="Làm mới hàng đợi"
                  title="Làm mới hàng đợi"
                  disabled={isRefreshing}
                  onClick={() => {
                    void summaryQuery.refetch();
                    void tasksQuery.refetch();
                  }}
                >
                  <RefreshIcon size={15} />
                </button>
                <Link className="hm-ops-all-link" to="/app/tasks">
                  Mở bảng việc
                  <ArrowRightIcon size={14} />
                </Link>
              </div>
            </div>

            <div className="hm-ops-lanes">
              <Link className="hm-ops-lane" to="/app/tasks?tab=approvals">
                <span className="hm-icon-tile tone-brand hm-ops-lane-icon">
                  <CheckSquareIcon size={18} />
                </span>
                <div className="hm-ops-lane-body">
                  <div className="hm-ops-lane-top">
                    <strong className="hm-ops-lane-count tabular">{pendingApprovals}</strong>
                    <span className="hm-ops-lane-label">Yêu cầu chờ duyệt</span>
                  </div>
                  <span className="hm-ops-lane-sub">
                    {pendingApprovals > 0 ? 'Sửa sau chốt, hoàn tiền & ngoại lệ' : 'Không có đơn chờ duyệt'}
                  </span>
                </div>
                <ChevronRightIcon size={16} className="hm-ops-chevron" />
              </Link>

              <Link className="hm-ops-lane" to="/app/pending-funds">
                <span className="hm-icon-tile tone-peach hm-ops-lane-icon">
                  <ReceiptIcon size={18} />
                </span>
                <div className="hm-ops-lane-body">
                  <div className="hm-ops-lane-top">
                    <strong className="hm-ops-lane-count tabular">{pendingFunds}</strong>
                    <span className="hm-ops-lane-label">Khoản tiền chờ</span>
                  </div>
                  <span className="hm-ops-lane-sub">
                    {pendingFunds > 0 ? (
                      <>
                        Tổng <span className="tabular">{formatVnd(pendingFundTotal)}</span>
                      </>
                    ) : (
                      'Đã đối soát gọn'
                    )}
                  </span>
                </div>
                <ChevronRightIcon size={16} className="hm-ops-chevron" />
              </Link>

              <Link className="hm-ops-lane" to={maintRooms > 0 ? '/app/rooms' : '/app/tasks'}>
                <span className={`hm-icon-tile ${maintRooms > 0 ? 'tone-coral' : 'tone-mint'} hm-ops-lane-icon`}>
                  <ToolIcon size={18} />
                </span>
                <div className="hm-ops-lane-body">
                  <div className="hm-ops-lane-top">
                    <strong className="hm-ops-lane-count tabular">{maintRooms}</strong>
                    <span className="hm-ops-lane-label">Phòng cần kiểm tra</span>
                  </div>
                  <span className="hm-ops-lane-sub tabular">
                    {openTasksCount} đầu việc học vụ đang mở
                  </span>
                </div>
                <ChevronRightIcon size={16} className="hm-ops-chevron" />
              </Link>
            </div>

            <div className="hm-ops-list-wrap">
              <div className="hm-ops-subbar">
                <span>Đầu việc ưu tiên theo hạn xử lý</span>
                <span className="tabular">
                  {urgentTasks.length > 0
                    ? `Hiển thị ${urgentTasks.length}/${openTasksCount} việc mở`
                    : `${openTasksCount} việc mở`}
                </span>
              </div>

              {tasksQuery.isPending ? (
                <div className="hm-ops-rows" aria-busy="true" aria-label="Đang tải danh sách đầu việc">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="hm-ops-row-skel">
                      <span className="hm-ops-skel-pill" />
                      <span className="hm-ops-skel-text" />
                      <span className="hm-ops-skel-due" />
                    </div>
                  ))}
                </div>
              ) : tasksQuery.isError ? (
                <div className="hm-ops-feedback">
                  <NoticeBanner tone="coral" onRetry={() => void tasksQuery.refetch()}>
                    Chưa tải được danh sách đầu việc.
                  </NoticeBanner>
                </div>
              ) : urgentTasks.length === 0 ? (
                <div className="hm-ops-empty">
                  <span className="hm-ops-empty-icon">
                    <CheckIcon size={14} />
                  </span>
                  <span>Tất cả đầu việc học vụ hiện đã được xử lý gọn.</span>
                </div>
              ) : (
                <div className="hm-ops-rows">
                  {urgentTasks.map((task) => {
                    const taskId = String(task.id ?? '');
                    const taskType = typeof task.taskType === 'string' ? task.taskType : '';
                    const typeMeta = OPS_TASK_TYPE_META[taskType] ?? { label: 'Học vụ', tone: 'neutral' as Tone };
                    const title = typeof task.title === 'string' && task.title.trim() ? task.title : 'Đầu việc học vụ';
                    const studentName =
                      typeof task.studentName === 'string' && task.studentName.trim() ? task.studentName : 'Hệ thống';
                    const refCode = typeof task.referenceCode === 'string' ? task.referenceCode.trim() : '';
                    const latestNote =
                      typeof task.latestContactResult === 'string' ? task.latestContactResult.trim() : '';
                    const isInProgress = task.status === 'IN_PROGRESS';
                    const dueMeta = getOpsTaskDueMeta(task.dueAt);

                    return (
                      <Link
                        key={taskId}
                        className="hm-ops-row"
                        to={`/app/tasks?taskId=${encodeURIComponent(taskId)}`}
                      >
                        <div className="hm-ops-row-type">
                          <StatusPill tone={typeMeta.tone}>{typeMeta.label}</StatusPill>
                        </div>
                        <div className="hm-ops-row-main">
                          <strong className="hm-ops-row-title">{title}</strong>
                          <span className="hm-ops-row-meta">
                            <span>{studentName}</span>
                            {refCode && (
                              <>
                                <i aria-hidden="true">·</i>
                                <span className="hm-ops-ref">{refCode}</span>
                              </>
                            )}
                            {latestNote && (
                              <>
                                <i aria-hidden="true">·</i>
                                <span className="hm-ops-note">{latestNote}</span>
                              </>
                            )}
                          </span>
                        </div>
                        <div className="hm-ops-row-status">
                          <span className={`hm-ops-dot ${isInProgress ? 'is-progress' : 'is-open'}`} aria-hidden="true" />
                          <span>{isInProgress ? 'Đang theo dõi' : 'Mới'}</span>
                        </div>
                        <div className="hm-ops-row-due">
                          {dueMeta ? (
                            <StatusPill tone={dueMeta.tone}>
                              <span className="tabular">{dueMeta.label}</span>
                            </StatusPill>
                          ) : (
                            <span className="hm-ops-due-none">Chưa đặt hạn</span>
                          )}
                        </div>
                        <ChevronRightIcon size={16} className="hm-ops-chevron" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      <div className={isManager ? 'hm-kpi-grid-3' : 'hm-kpi-grid'}>
        <KpiCard
          variant="solid"
          solidTone="brand"
          label="Lớp đang hoạt động"
          value={data.kpis.ongoingClassesCount ?? 0}
          unit="lớp"
          hint={`${data.kpis.enrollingClassesCount ?? 0} lớp đang tuyển sinh`}
          icon={<RoomPianoIcon size={20} />}
        />
        <KpiCard
          variant="solid"
          solidTone="mint"
          label="Học viên đang theo học"
          value={data.kpis.activeStudentsCount ?? 0}
          unit="học viên"
          hint="Nhóm nhỏ 2–5 & Kèm 1:1"
          icon={<UsersIcon size={18} />}
        />
        {isFinancialVisible ? (
          <KpiCard
            variant="solid"
            solidTone="peach"
            label="Học phí đã ghi danh"
            value={collectedMillions}
            unit="triệu ₫"
            hint="Tổng lũy kế"
            icon={<ReceiptIcon size={18} />}
          />
        ) : (
          <KpiCard
            variant="solid"
            solidTone="peach"
            label="Buổi dạy hôm nay"
            value={(data.todaySessions ?? []).length}
            unit="ca dạy"
            hint="Hoàn thành điểm danh & đánh giá 3 mức"
            icon={<CalendarIcon size={18} />}
          />
        )}
        {!isManager && (
        <KpiCard
          variant="solid"
          solidTone="indigo"
          label="Việc chờ xử lý"
          value={data.kpis.totalActionItemsCount ?? 0}
          unit="việc"
          hint={`${data.kpis.pendingApprovalsCount ?? 0} yêu cầu cần duyệt`}
          icon={<AlertCircleIcon size={18} />}
        />
        )}
      </div>

      {/* Tier 3: 65/35 Asymmetric Split — Today's Schedule + Action Queue */}
      <div className={isManager ? undefined : 'hm-split-main'}>
        <section className="hm-card hm-card-col hm-card-tinted tone-brand">
          <div className="hm-card-head">
            <div>
              <h2>Lịch dạy hôm nay</h2>
              <p>{data.dateLabel}</p>
            </div>
            {Boolean(data.todaySessions?.length) && <SegmentedFilter
              ariaLabel="Lọc lịch dạy hôm nay"
              value={scheduleFilter}
              options={[
                { value: 'ALL', label: `Cả ngày (${(data.todaySessions ?? []).length})` },
                {
                  value: 'UPCOMING',
                  label: `Sắp tới (${(data.todaySessions ?? []).filter((s) => new Date(s.endTime).getTime() >= Date.now()).length})`,
                },
              ]}
              onChange={setScheduleFilter}
            />}
          </div>

          {sessionsList.length === 0 ? (
            <p>{data.todaySessions?.length ? 'Không còn buổi học nào sắp diễn ra.' : 'Hôm nay không có buổi học.'}</p>
          ) : (
            <>
              <div className="hm-session-table-head">
                <span>Thời gian</span>
                <span>Lớp học</span>
                <span>Hình thức & Sĩ số</span>
                <span>Giảng viên</span>
                <span>Phòng</span>
                <span />
              </div>
              <div className="hm-session-rows">
                {sessionsList.map((s, idx) => {
                  const seatNoun = s.deliveryMode === 'ONLINE' || s.subjectCode === 'VOCAL' ? 'chỗ học' : 'chỗ đàn';
                  const rowTarget =
                    user.role === 'ACADEMIC_STAFF'
                      ? `/app/classes/${s.classId}`
                      : `/app/attendance?sessionId=${encodeURIComponent(s.id)}`;
                  return (
                    <div
                      key={s.id}
                      className={`hm-session-row ${idx === 0 && s.status === 'SCHEDULED' ? 'highlight' : ''}`}
                      onClick={() => navigate(rowTarget)}
                    >
                      <div className="hm-time-cell">
                        <strong>{formatClock(s.startTime)}</strong>
                        <span>{formatClock(s.endTime)}</span>
                      </div>

                      <div className="hm-class-cell">
                        <span className="hm-subj-bar" style={{ background: subjectColorVar(s.subjectCode) }} />
                        <div className="hm-cell-min">
                          <Link
                            to={`/app/classes/${s.classId}`}
                            className="hm-entity-link"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <strong>{s.className}</strong>
                          </Link>
                          <span>
                            {classTypeLabel(s.classType)} · Buổi {s.sessionNumber}
                          </span>
                        </div>
                      </div>

                      <div className="hm-mode-cell">
                        <StatusPill tone={s.deliveryMode === 'ONLINE' ? 'brand' : 'mint'}>
                          {modeLabel(s.deliveryMode)}
                        </StatusPill>
                        <small>
                          {s.occupiedSeats}/{s.effectiveCapacity} {seatNoun}
                        </small>
                      </div>

                      <div className="hm-teacher-cell">{s.teacherName}</div>

                      <div className="hm-room-cell">
                        <strong>{s.roomCode}</strong>
                        <span className={s.status === 'LOCKED' ? 'hm-text-muted' : 'hm-text-mint'}>
                          {s.status === 'LOCKED' ? 'Hoàn thành' : 'Sẵn sàng'}
                        </span>
                      </div>

                      <ChevronRightIcon size={16} style={{ color: 'var(--ink-3)' }} />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <div className="hm-card-foot hm-mt-auto">
            <span />
            <Link to={isFinancialVisible ? '/app/master-calendar' : '/app/schedule'} className="hm-btn-link">
              Xem lịch tuần
              <ArrowRightIcon />
            </Link>
          </div>
        </section>

        {!isManager && <section className="hm-card hm-card-col hm-card-tinted tone-peach">
          <div className="hm-card-head">
            <div>
              <h2>Cần bạn xử lý</h2>
              <p>{isFinancialVisible ? 'Tổng hợp việc cần duyệt & đối soát trong ngày' : 'Theo dõi đề xuất & nhắc việc được giao'}</p>
            </div>
            <StatusPill tone="peach">{data.kpis.totalActionItemsCount ?? 0} việc</StatusPill>
          </div>

          <div className="hm-action-list">
            <div className="hm-action-item">
              <span className="hm-icon-tile tone-brand">
                <CheckSquareIcon />
              </span>
              <div className="hm-action-item-body">
                <strong>
                  {user.role === 'TEACHER'
                    ? `${data.actionQueue?.pendingApprovalsCount ?? 0} đề xuất của bạn`
                    : `${data.actionQueue?.pendingApprovalsCount ?? 0} yêu cầu chờ duyệt`}
                </strong>
                <p>
                  {'Đề xuất chỉnh sửa sau chốt & theo dõi trạng thái'}
                </p>
                <Link to="/app/approvals" className="hm-btn-link hm-link-mt">
                  Xem yêu cầu <ArrowRightIcon size={13} />
                </Link>
              </div>
            </div>

            {isFinancialVisible && (
              <div className="hm-action-item">
                <span className="hm-icon-tile tone-peach">
                  <ReceiptIcon />
                </span>
                <div className="hm-action-item-body">
                  <strong>{data.actionQueue?.pendingFundsCount ?? 0} khoản tiền chờ đối soát</strong>
                  <p>
                    Tổng tiền:{' '}
                    <span className="tabular">{formatVnd(data.actionQueue?.pendingFundTotal ?? 0)}</span>
                  </p>
                  <Link to="/app/pending-funds" className="hm-btn-link tone-peach hm-link-mt">
                    Đối soát <ArrowRightIcon size={13} />
                  </Link>
                </div>
              </div>
            )}

            <div className="hm-action-item">
              <span className="hm-icon-tile tone-coral">
                <ToolIcon />
              </span>
              <div className="hm-action-item-body">
                <strong>
                  {isFinancialVisible
                    ? `${data.actionQueue?.maintenanceRoomsCount ?? 0} phòng đang kiểm tra thiết bị`
                    : `${data.actionQueue?.openTasksCount ?? 0} nhắc việc đang mở`}
                </strong>
                <p>
                  {isFinancialVisible
                    ? `${data.actionQueue?.openTasksCount ?? 0} nhắc việc học vụ đang mở`
                    : `${data.actionQueue?.maintenanceRoomsCount ?? 0} phòng đang kiểm tra thiết bị`}
                </p>
                {isFinancialVisible ? (
                  <Link to="/app/rooms" className="hm-btn-link tone-coral hm-link-mt">
                    Kiểm tra <ArrowRightIcon size={13} />
                  </Link>
                ) : (
                  <Link to="/app/tasks" className="hm-btn-link tone-coral hm-link-mt">
                    Xem bảng việc <ArrowRightIcon size={13} />
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="hm-card-foot hm-mt-auto">
            <span />
            <button
              type="button"
              className="hm-btn-link"
              onClick={() => void summaryQuery.refetch()}
              title="Làm mới số liệu"
            >
              <RefreshIcon size={14} />
              Làm mới
            </button>
          </div>
        </section>}
      </div>

      {/* Tier 4: Live Room Capacity Strip */}
      <section className="hm-card hm-card-tinted tone-mint">
        <div className="hm-card-head">
          <div className="hm-rooms-head-group">
            <h2>Phòng đàn lúc này</h2>
            <div className="hm-rooms-legend">
              <span className="hm-legend-dot">
                <i style={{ background: 'var(--brand)' }} /> {teachingCount} đang dạy
              </span>
              <span className="hm-legend-dot">
                <i style={{ background: 'var(--mint-accent)' }} /> {readyCount} sẵn sàng
              </span>
              <span className="hm-legend-dot">
                <i style={{ background: 'var(--peach-accent)' }} /> {maintCount} cần kiểm tra
              </span>
            </div>
          </div>
          {isFinancialVisible && (
            <Link to="/app/rooms" className="hm-btn-link">
              Quản lý phòng <ArrowRightIcon size={13} />
            </Link>
          )}
        </div>

        <div className="hm-rooms-strip">
          {rooms.map((room) => {
            const tileContent = (
              <>
                <div>
                  <strong>{room.roomCode}</strong>
                  <span>
                    {room.state === 'TEACHING' && room.untilTime
                      ? `Đang dạy · đến ${formatClock(room.untilTime)}`
                      : room.state === 'MAINTENANCE'
                        ? 'Đang kiểm tra đàn'
                        : 'Sẵn sàng đón lớp'}
                  </span>
                </div>
                <RoomPianoIcon size={18} />
              </>
            );

            return isFinancialVisible ? (
              <button
                key={room.id}
                type="button"
                className={`hm-room-tile state-${room.state}`}
                onClick={() => navigate(`/app/rooms/${room.id}`)}
              >
                {tileContent}
              </button>
            ) : (
              <div key={room.id} className={`hm-room-tile state-${room.state}`}>
                {tileContent}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
