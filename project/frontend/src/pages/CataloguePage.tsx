import { useMemo, useState, type FormEvent } from 'react';
import { Button, Input, Modal, Select } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError, type ClassType, type DeliveryMode, type Program, type User } from '../api';
import { ArrowRightIcon, HarmonyLogoMark, StudioPianoArt } from '../components/Icons';
import {
  formatDateVi,
  formatVnd,
  modeLabel,
  NoticeBanner,
  SegmentedFilter,
  StatusPill,
  subjectTone,
} from '../components/UiPrimitives';

export default function CataloguePage({ user }: { user: User | null }) {
  const programsQuery = useQuery({
    queryKey: ['public-programs'],
    queryFn: ({ signal }) => api.publicPrograms(signal),
  });

  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | DeliveryMode>('ALL');
  const [classTypeFilter, setClassTypeFilter] = useState<ClassType>('GROUP');
  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);

  // Consultation form state
  const [studentName, setStudentName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subjectCode, setSubjectCode] = useState('PIANO');
  const [preferredTimeSlot, setPreferredTimeSlot] = useState('Chiều tối trong tuần (17:30–20:30)');
  const [notes, setNotes] = useState('');
  const [consultResult, setConsultResult] = useState<{ ok: boolean; text: string } | null>(null);

  const consultMutation = useMutation({
    mutationFn: () =>
      api.submitConsultation({
        studentName,
        phoneNumber,
        subjectCode,
        preferredTimeSlot,
        notes,
      }),
    onSuccess: (res) => {
      setConsultResult({ ok: true, text: res.message });
      setStudentName('');
      setPhoneNumber('');
      setNotes('');
    },
    onError: (err) => {
      setConsultResult({
        ok: false,
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể gửi nhu cầu tư vấn lúc này.',
      });
    },
  });

  const programs = programsQuery.data ?? [];

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of programs) map.set(p.subjectCode, p.subject);
    return [{ value: 'ALL', label: 'Tất cả bộ môn' }, ...Array.from(map.entries()).map(([value, label]) => ({ value, label }))];
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (subjectFilter !== 'ALL' && p.subjectCode !== subjectFilter) return false;
      if (modeFilter !== 'ALL' && !p.deliveryModes.includes(modeFilter)) return false;
      return true;
    });
  }, [programs, subjectFilter, modeFilter]);

  function handleConsult(e: FormEvent) {
    e.preventDefault();
    setConsultResult(null);
    consultMutation.mutate();
  }

  return (
    <div className="hm-public-site">
      <header className="hm-public-header">
        <div className="hm-public-container hm-public-header-inner">
          <Link to="/" className="hm-brand" style={{ padding: 0 }} aria-label="Harmony Trung tâm Âm nhạc">
            <HarmonyLogoMark size={38} />
            <div>
              <strong>Harmony</strong>
              <small>Trung tâm đào tạo âm nhạc</small>
            </div>
          </Link>

          <nav className="hm-public-nav" aria-label="Điều hướng cổng khách">
            <a href="#chuong-trinh" className="nav-text">
              Chương trình
            </a>
            <a href="#tu-van" className="nav-text">
              Đăng ký tư vấn
            </a>
            {user ? (
              <Link to="/app/overview" className="hm-btn hm-btn-primary">
                Vào không gian học tập
                <ArrowRightIcon />
              </Link>
            ) : (
              <Link to="/dang-nhap" className="hm-btn hm-btn-primary">
                Đăng nhập
                <ArrowRightIcon />
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main id="main">
        {/* Section 1: Editorial Hero (2-line max headline, flat surface art, single primary CTA) */}
        <section className="hm-public-container hm-public-hero">
          <div className="hm-anim-rise">
            <h1>Học nhạc bài bản từ buổi đầu.</h1>
            <p className="hero-lead">
              Chương trình Piano, Thanh nhạc, Guitar, Violin và Trống theo lớp nhóm nhỏ 2–5 học viên hoặc kèm 1:1 tại phòng cách âm và lớp trực tuyến.
            </p>
            <div className="hm-public-hero-actions">
              <a href="#chuong-trinh" className="hm-btn hm-btn-primary">
                Tra cứu chương trình & học phí
                <ArrowRightIcon />
              </a>
              <a href="#tu-van" className="hm-btn hm-btn-secondary">
                Đặt lịch tư vấn chọn lớp
              </a>
            </div>
          </div>

          <div className="hm-anim-rise hm-anim-delay-1">
            <StudioPianoArt />
          </div>
        </section>

        {/* Section 2: Surface Band — Live Program & Tuition Finder */}
        <section id="chuong-trinh" className="hm-public-band band-surface">
          <div className="hm-public-container">
            <div className="hm-public-band-head">
              <div>
                <h2>Tra cứu chương trình đào tạo</h2>
                <p>Chọn bộ môn, hình thức học và mô hình lớp để xem ngay giáo trình, lịch khai giảng và học phí trọn khóa 24 buổi.</p>
              </div>
              <span className="hm-pill tone-brand tabular">{filteredPrograms.length} chương trình phù hợp</span>
            </div>

            <div className="hm-finder-controls">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <SegmentedFilter
                  value={subjectFilter}
                  options={subjectOptions}
                  onChange={setSubjectFilter}
                />
                <SegmentedFilter
                  value={modeFilter}
                  options={[
                    { value: 'ALL', label: 'Mọi hình thức' },
                    { value: 'ONSITE', label: 'Tại trung tâm' },
                    { value: 'ONLINE', label: 'Trực tuyến' },
                  ]}
                  onChange={setModeFilter}
                />
              </div>

              <SegmentedFilter
                value={classTypeFilter}
                options={[
                  { value: 'GROUP', label: 'Lớp nhóm (2–5 HV)' },
                  { value: 'ONE_ON_ONE', label: 'Lớp kèm 1:1' },
                ]}
                onChange={setClassTypeFilter}
              />
            </div>

            {programsQuery.isPending ? (
              <NoticeBanner>Đang tải danh mục chương trình...</NoticeBanner>
            ) : programsQuery.isError ? (
              <NoticeBanner tone="coral" onRetry={() => void programsQuery.refetch()}>
                Chưa tải được danh mục chương trình. Hãy kiểm tra kết nối máy chủ.
              </NoticeBanner>
            ) : filteredPrograms.length === 0 ? (
              <NoticeBanner>Không có chương trình nào khớp bộ lọc đang chọn.</NoticeBanner>
            ) : (
              <div className="hm-program-list">
                {filteredPrograms.map((prog) => {
                  const tuition =
                    classTypeFilter === 'ONE_ON_ONE' ? prog.defaultOneOnOneTuition : prog.defaultGroupTuition;
                  const matchingOpen = prog.openClasses.filter(
                    (c) =>
                      (modeFilter === 'ALL' || c.deliveryMode === modeFilter) &&
                      c.classType === classTypeFilter,
                  );
                  return (
                    <article key={prog.id} className="hm-program-card hm-anim-rise">
                      <div className="hm-program-card-top">
                        <StatusPill tone={subjectTone(prog.subjectCode)}>{prog.subject}</StatusPill>
                        <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink-3)' }}>
                          Cấp độ {prog.level}
                        </span>
                      </div>

                      <div>
                        <h3>{prog.name}</h3>
                        <p style={{ marginTop: 6 }}>{prog.description}</p>
                      </div>

                      <div className="hm-program-specs">
                        <div>
                          <span>Học phí trọn khóa</span>
                          <strong>{formatVnd(tuition)}</strong>
                        </div>
                        <div>
                          <span>Thời lượng chuẩn</span>
                          <strong>
                            {prog.defaultSessionsCount} buổi · {prog.defaultDurationMinutes}p
                          </strong>
                        </div>
                        <div>
                          <span>Hình thức học</span>
                          <strong>{prog.deliveryModes.map(modeLabel).join(' · ')}</strong>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13.5, color: 'var(--ink-3)' }}>
                          {matchingOpen.length > 0
                            ? `${matchingOpen.length} lớp đang mở (${matchingOpen[0].classCode} · khai giảng ${formatDateVi(matchingOpen[0].startDate)})`
                            : 'Mở lớp mới theo nhu cầu đăng ký'}
                        </span>
                        <button
                          type="button"
                          className="hm-btn hm-btn-secondary hm-btn-sm"
                          onClick={() => setSelectedProgram(prog)}
                        >
                          Xem giáo trình & lớp mở
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Section 3: Canvas Band — Live Consultation Form connected to PostgreSQL */}
        <section id="tu-van" className="hm-public-band">
          <div className="hm-public-container hm-public-consult-split">
            <div>
              <h2 style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.35rem)', fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.025em' }}>
                Để lại nhu cầu, Giáo vụ xếp lớp phù hợp.
              </h2>
              <p style={{ marginTop: 14, color: 'var(--ink-2)', lineHeight: 1.65 }}>
                Mỗi lớp tại trung tâm đều kiểm tra đủ nhạc cụ thực tế theo phòng đàn trước khi khai giảng. Sau khi ghi danh thành công, học viên được cấp tài khoản xem lịch, giáo trình từng buổi, tiến bộ âm nhạc và đường dẫn học trực tuyến riêng.
              </p>
              <div style={{ marginTop: 24, display: 'grid', gap: 12 }}>
                <div className="hm-card" style={{ padding: '16px 20px' }}>
                  <strong style={{ display: 'block', fontSize: 15 }}>Quyền lợi học viên minh bạch</strong>
                  <span style={{ fontSize: 14, color: 'var(--ink-3)' }}>
                    Báo nghỉ trước 24 giờ được cấp quyền học bù trong 30 ngày tại lớp cùng cấp độ và hình thức.
                  </span>
                </div>
                <div className="hm-card" style={{ padding: '16px 20px' }}>
                  <strong style={{ display: 'block', fontSize: 15 }}>Đã có tài khoản học viên?</strong>
                  <span style={{ fontSize: 14, color: 'var(--ink-3)' }}>
                    Đăng nhập ngay để xem lịch học cá nhân và liên kết Meet/Zoom của lớp bạn.
                  </span>
                </div>
              </div>
            </div>

            <form className="hm-card" onSubmit={handleConsult} style={{ display: 'grid', gap: 16 }}>
              <div>
                <h3 style={{ fontSize: 20, fontWeight: 700 }}>Đăng ký tư vấn xếp lớp</h3>
                <p style={{ fontSize: 13.5, color: 'var(--ink-3)', marginTop: 4 }}>
                  Thông tin gửi trực tiếp vào danh sách chờ tư vấn của Giáo vụ.
                </p>
              </div>

              <div>
                <label htmlFor="c-name" style={{ display: 'block', fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>
                  Họ tên học viên *
                </label>
                <Input
                  id="c-name"
                  required
                  placeholder="Ví dụ: Nguyễn Minh Khang"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="c-phone" style={{ display: 'block', fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>
                  Số điện thoại phụ huynh / liên hệ *
                </label>
                <Input
                  id="c-phone"
                  required
                  placeholder="0903 xxx xxx"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>Bộ môn quan tâm</label>
                  <Select
                    style={{ width: '100%' }}
                    value={subjectCode}
                    onChange={setSubjectCode}
                    options={[
                      { value: 'PIANO', label: 'Piano' },
                      { value: 'VOCAL', label: 'Thanh nhạc' },
                      { value: 'GUITAR', label: 'Guitar' },
                      { value: 'VIOLIN', label: 'Violin' },
                      { value: 'DRUMS', label: 'Trống' },
                    ]}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>Khung giờ mong muốn</label>
                  <Input
                    value={preferredTimeSlot}
                    onChange={(e) => setPreferredTimeSlot(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>Ghi chú thêm</label>
                <Input.TextArea
                  rows={2}
                  placeholder="Độ tuổi, trình độ hiện tại hoặc nhu cầu học tại trung tâm / online..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {consultResult && (
                <NoticeBanner tone={consultResult.ok ? 'mint' : 'coral'}>{consultResult.text}</NoticeBanner>
              )}

              <Button
                type="primary"
                htmlType="submit"
                loading={consultMutation.isPending}
                style={{ height: 44 }}
              >
                Gửi nhu cầu tư vấn
              </Button>
            </form>
          </div>
        </section>
      </main>

      <footer className="hm-public-footer">
        <div className="hm-public-container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <span>
            <strong>Harmony</strong> · Trung tâm đào tạo âm nhạc (Nhạc cụ & Thanh nhạc)
          </span>
          <span>Giờ mở cửa: 08:00 – 21:00 · Thứ Hai đến Chủ nhật</span>
        </div>
      </footer>

      <Modal
        open={Boolean(selectedProgram)}
        onCancel={() => setSelectedProgram(null)}
        footer={null}
        width={680}
        title={selectedProgram ? `${selectedProgram.name} · Cấp độ ${selectedProgram.level}` : ''}
      >
        {selectedProgram && (
          <div style={{ display: 'grid', gap: 18, paddingTop: 8 }}>
            <p style={{ color: 'var(--ink-2)' }}>{selectedProgram.description}</p>

            <div>
              <strong style={{ display: 'block', marginBottom: 8 }}>Chủ đề giáo trình mẫu ({selectedProgram.topics.length} buổi đầu)</strong>
              <div style={{ display: 'grid', gap: 8 }}>
                {selectedProgram.topics.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-frame)',
                    }}
                  >
                    <strong style={{ fontSize: 13.5 }}>
                      Buổi {t.sessionOrder}: {t.title}
                    </strong>
                    {t.objective && (
                      <p style={{ fontSize: 12.5, color: 'var(--ink-3)', marginTop: 2 }}>{t.objective}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <strong style={{ display: 'block', marginBottom: 8 }}>Kỹ năng theo dõi trong Hồ sơ tiến bộ</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {selectedProgram.skills.map((s) => (
                  <span key={s.id} className="hm-pill tone-brand">
                    {s.skillName}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
