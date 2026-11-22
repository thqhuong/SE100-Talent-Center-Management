import { useState } from 'react';
import { Modal } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError, type Session } from '../api';
import { VideoIcon } from '../components/Icons';
import {
  EmptyState,
  formatClock,
  formatDateVi,
  formatVnd,
  modeLabel,
  NoticeBanner,
  PageHeader,
  StatusPill,
  subjectColorVar,
} from '../components/UiPrimitives';

const LEVEL_META: Record<string, { label: string; tone: 'neutral' | 'cream' | 'mint' }> = {
  NOT_ASSESSED: { label: 'Chưa đánh giá', tone: 'neutral' },
  PRACTICING: { label: 'Đang luyện', tone: 'cream' },
  ACHIEVED: { label: 'Đạt', tone: 'mint' },
};

export function StudentSchedulePage() {
  const query = useQuery({ queryKey: ['me-schedule'], queryFn: ({ signal }) => api.schedule(signal) });
  const [selected, setSelected] = useState<Session | null>(null);
  const [meetingInfo, setMeetingInfo] = useState<{ className: string; url: string; platform: string } | null>(null);
  const [linkError, setLinkError] = useState('');

  async function openOnline(sessionId: string) {
    setLinkError('');
    try {
      const res = await api.meetingLink(sessionId);
      setMeetingInfo({ className: res.className, url: res.onlineMeetingUrl, platform: res.platform });
    } catch (e) {
      setLinkError(e instanceof ApiError && e.serverMessage ? e.serverMessage : 'Không có quyền mở phòng trực tuyến.');
    }
  }

  return (
    <>
      <PageHeader
        title="Lịch học & Giáo trình của tôi"
        subtitle="Xem thời gian, phòng đàn hoặc mở đường dẫn lớp trực tuyến (chỉ cấp cho lớp bạn đã ghi danh)."
      />
      {linkError && <NoticeBanner tone="coral">{linkError}</NoticeBanner>}

      <div className="hm-card">
        {query.isPending ? (
          <NoticeBanner>Đang tải lịch học cá nhân...</NoticeBanner>
        ) : query.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void query.refetch()}>
            Chưa tải được lịch học.
          </NoticeBanner>
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState title="Bạn chưa có buổi học nào" description="Hãy liên hệ Giáo vụ để kiểm tra ghi danh của bạn." />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Lớp & Chủ đề buổi học</th>
                  <th>Hình thức</th>
                  <th>Địa điểm / Giảng viên</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {(query.data ?? []).map((s) => (
                  <tr key={s.id} className={s.status === 'SCHEDULED' ? 'row-recommended' : ''}>
                    <td className="tabular" data-label="Thời gian">
                      <strong>
                        {formatClock(s.startsAt)} – {formatClock(s.endsAt)}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(s.startsAt)}</div>
                    </td>
                    <td data-label="Lớp & Chủ đề">
                      <div className="hm-class-cell">
                        <span className="hm-subj-bar" style={{ background: subjectColorVar(s.subjectCode) }} />
                        <div>
                          <strong>
                            {s.className} · Buổi {s.sessionNumber}
                          </strong>
                          <span>{s.topicTitle}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Hình thức">
                      <StatusPill tone={s.mode === 'ONLINE' ? 'brand' : 'mint'}>{modeLabel(s.mode)}</StatusPill>
                      {s.isPrivateMakeupSession && (
                        <div style={{ marginTop: 4 }}>
                          <StatusPill tone="peach">Buổi bù riêng 1:1</StatusPill>
                        </div>
                      )}
                    </td>
                    <td data-label="Địa điểm / Giảng viên">
                      <strong style={{ display: 'block' }}>{s.location}</strong>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>GV: {s.teacherName}</span>
                    </td>
                    <td data-label="Thao tác">
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => setSelected(s)}>
                          Giáo trình
                        </button>
                        {s.mode === 'ONLINE' && (
                          <button
                            type="button"
                            className="hm-btn hm-btn-primary hm-btn-sm"
                            onClick={() => void openOnline(s.id)}
                          >
                            <VideoIcon size={14} />
                            Vào lớp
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

      <Modal open={Boolean(selected)} onCancel={() => setSelected(null)} footer={null} title="Chi tiết giáo trình buổi học">
        {selected && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <div className="hm-context-panel">
              <strong>
                {selected.className} · Buổi {selected.sessionNumber}
              </strong>
              <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                {formatClock(selected.startsAt)} – {formatClock(selected.endsAt)} · {formatDateVi(selected.startsAt)}
              </span>
            </div>
            <div>
              <strong style={{ display: 'block', marginBottom: 4 }}>Chủ đề ({selected.topicCode})</strong>
              <p>{selected.topicTitle}</p>
            </div>
            {selected.topicObjective && (
              <div>
                <strong style={{ display: 'block', marginBottom: 4 }}>Mục tiêu buổi học</strong>
                <p style={{ color: 'var(--ink-2)' }}>{selected.topicObjective}</p>
              </div>
            )}
            {selected.practiceMaterials && (
              <div>
                <strong style={{ display: 'block', marginBottom: 4 }}>Bài luyện tập tham chiếu</strong>
                <p style={{ color: 'var(--ink-2)' }}>{selected.practiceMaterials}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(meetingInfo)} onCancel={() => setMeetingInfo(null)} footer={null} title="Liên kết lớp học trực tuyến">
        {meetingInfo && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <p>
              Bạn đã được xác thực quyền tham gia lớp <strong>{meetingInfo.className}</strong> ({meetingInfo.platform}).
            </p>
            <div className="hm-context-panel">
              <a href={meetingInfo.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700, wordBreak: 'break-all' }}>
                {meetingInfo.url}
              </a>
            </div>
            <a href={meetingInfo.url} target="_blank" rel="noreferrer" className="hm-btn hm-btn-primary">
              <VideoIcon />
              Mở phòng họp Meet/Zoom
            </a>
          </div>
        )}
      </Modal>
    </>
  );
}

export function StudentProgressPage() {
  const query = useQuery({ queryKey: ['me-progress'], queryFn: () => api.myProgress() });
  const enrollments = query.data ?? [];

  return (
    <>
      <PageHeader
        title="Hồ sơ tiến bộ âm nhạc của tôi"
        subtitle="Tổng hợp theo từng khóa học với 3 mức đánh giá: Chưa đánh giá · Đang luyện · Đạt."
      />
      {query.isPending ? (
        <NoticeBanner>Đang tải hồ sơ tiến bộ…</NoticeBanner>
      ) : query.isError ? (
        <NoticeBanner tone="coral" onRetry={() => void query.refetch()}>
          Chưa tải được hồ sơ tiến bộ âm nhạc.
        </NoticeBanner>
      ) : enrollments.length === 0 ? (
        <div className="hm-card">
          <EmptyState title="Chưa có dữ liệu tiến bộ âm nhạc" />
        </div>
      ) : (
        enrollments.map((en) => {
          const skills = (en.skills as Array<Record<string, unknown>>) ?? [];
          return (
            <section key={String(en.enrollmentId)} className="hm-card" style={{ display: 'grid', gap: 16 }}>
              <div className="hm-card-head" style={{ marginBottom: 0 }}>
                <div>
                  <h2>
                    {String(en.className)} ({String(en.enrollmentCode)})
                  </h2>
                  <p>
                    {String(en.programName)} · {String(en.subjectName)}
                  </p>
                </div>
                <StatusPill tone="brand">{modeLabel(String(en.deliveryMode))}</StatusPill>
              </div>

              <div className="hm-auto-cards-grid-sm">
                {skills.map((sk) => {
                  const meta = LEVEL_META[String(sk.currentLevel)] ?? LEVEL_META.NOT_ASSESSED;
                  const history = (sk.history as Array<Record<string, unknown>>) ?? [];
                  return (
                    <div key={String(sk.skillReferenceId)} className="hm-context-panel">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 15 }}>{String(sk.skillName)}</strong>
                        <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                      </div>
                      <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                        Bài luyện: {String(sk.currentPracticeSegment)}
                      </span>
                      <p style={{ fontSize: 13, color: 'var(--ink-3)' }}>{String(sk.latestComment ?? '')}</p>
                      {history.length > 0 && (
                        <div style={{ borderTop: '1px solid var(--border-frame)', paddingTop: 8, fontSize: 12, color: 'var(--ink-3)' }}>
                          Ghi nhận gần nhất: {formatDateVi(String(history[0].actualSessionStartTime))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </>
  );
}

export function StudentBillingPage() {
  const makeupQuery = useQuery({ queryKey: ['me-makeup'], queryFn: () => api.myMakeupRights() });
  const receiptsQuery = useQuery({ queryKey: ['me-receipts'], queryFn: () => api.myReceipts() });

  const rights = makeupQuery.data ?? [];
  const receipts = receiptsQuery.data ?? [];

  return (
    <>
      <PageHeader
        title="Quyền học bù & Biên nhận điện tử"
        subtitle="Theo dõi trạng thái quyền học bù còn hạn và các phiếu thu học phí trọn khóa đã xác nhận."
      />

      <div className="hm-split-2col">
        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Quyền học bù của tôi</h2>
              <p>Hạn sử dụng 30 ngày kể từ cuối buổi gốc.</p>
            </div>
          </div>
          {makeupQuery.isPending ? (
            <NoticeBanner>Đang tải quyền học bù…</NoticeBanner>
          ) : makeupQuery.isError ? (
            <NoticeBanner tone="coral" onRetry={() => void makeupQuery.refetch()}>
              Chưa tải được danh sách quyền học bù.
            </NoticeBanner>
          ) : rights.length === 0 ? (
            <EmptyState title="Bạn chưa có quyền học bù nào" />
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {rights.map((r) => {
                const orig = r.originalSession as Record<string, unknown>;
                const topic = orig?.topic as Record<string, unknown>;
                const bookings = (r.bookings as Array<Record<string, unknown>>) ?? [];
                const activeBooking = bookings[0];
                const targetSess = activeBooking?.targetSession as Record<string, unknown> | undefined;
                const statusStr = String(r.status);
                return (
                  <div key={String(r.id)} className="hm-context-panel">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{String(topic?.title ?? 'Buổi học bù')}</strong>
                      <StatusPill
                        tone={
                          statusStr === 'SCHEDULED'
                            ? 'mint'
                            : statusStr === 'PENDING_SLOT'
                              ? 'peach'
                              : statusStr === 'REVOKED'
                                ? 'coral'
                                : 'neutral'
                        }
                      >
                        {statusStr === 'PENDING_SLOT'
                          ? 'Chờ Giáo vụ xếp ca'
                          : statusStr === 'SCHEDULED'
                            ? 'Đã xếp lịch bù'
                            : statusStr === 'REVOKED'
                              ? 'Đã thu hồi'
                              : statusStr}
                      </StatusPill>
                    </div>
                    <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>
                      Hạn sử dụng: {formatDateVi(String(r.expiresAt))}
                    </span>
                    {targetSess && (
                      <div style={{ fontSize: 13, color: 'var(--mint-fg)', fontWeight: 600 }}>
                        Lịch bù mới: {formatClock(String(targetSess.startTime))} · {formatDateVi(String(targetSess.startTime))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="hm-card">
          <div className="hm-card-head">
            <div>
              <h2>Biên nhận học phí điện tử</h2>
              <p>Chứng từ thu đủ trọn khóa.</p>
            </div>
          </div>
          {receiptsQuery.isPending ? (
            <NoticeBanner>Đang tải biên nhận điện tử…</NoticeBanner>
          ) : receiptsQuery.isError ? (
            <NoticeBanner tone="coral" onRetry={() => void receiptsQuery.refetch()}>
              Chưa tải được biên nhận học phí.
            </NoticeBanner>
          ) : receipts.length === 0 ? (
            <EmptyState title="Chưa có biên nhận học phí" />
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {receipts.map((rc) => (
                <div key={String(rc.id)} className="hm-context-panel">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{String(rc.receiptCode)}</strong>
                    <StatusPill tone="mint">{formatVnd(Number(rc.amount))}</StatusPill>
                  </div>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                    Lớp: {String(rc.className ?? '')} ({String(rc.enrollmentCode ?? '')})
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                    Ngày lập: {formatDateVi(String(rc.issuedAt))} ·{' '}
                    {rc.paymentMethod === 'BANK_TRANSFER' ? `Chuyển khoản (${String(rc.bankReference ?? '')})` : 'Tiền mặt'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
