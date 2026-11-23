import { useMemo, useState, type FormEvent } from 'react';
import { Button, Input, Modal, Select } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError, type ClassType, type DeliveryMode, type Program, type User } from '../api';
import { ArrowRightIcon, HarmonyLogoMark, StudioPianoArt } from '../components/Icons';
import {
  CardGridSkeleton,
  classTypeLabel,
  formatDateVi,
  formatVnd,
  modeLabel,
  NoticeBanner,
  SegmentedFilter,
  StatusPill,
  subjectTone,
  ThemeToggle,
} from '../components/UiPrimitives';

function getSupportedClassTypes(p: Program): ClassType[] {
  if (p.supportedClassTypes && p.supportedClassTypes.length > 0) return p.supportedClassTypes;
  if (p.code.endsWith('-11') || p.name.includes('1:1')) return ['ONE_ON_ONE'];
  return ['GROUP', 'ONE_ON_ONE'];
}

export default function CataloguePage({ user }: { user: User | null }) {
  const [searchParams, setSearchParams] = useSearchParams();

  const subjectFilter = (searchParams.get('subject') ?? 'ALL').toUpperCase();
  const rawMode = (searchParams.get('mode') ?? 'ALL').toUpperCase();
  const modeFilter: 'ALL' | DeliveryMode = rawMode === 'ONSITE' || rawMode === 'ONLINE' ? rawMode : 'ALL';
  const rawType = (searchParams.get('type') ?? 'ALL').toUpperCase();
  const classTypeFilter: 'ALL' | ClassType =
    rawType === 'GROUP' || rawType === 'ONE_ON_ONE' ? rawType : 'ALL';

  function updateFilterParam(key: 'subject' | 'mode' | 'type', value: string) {
    const next = new URLSearchParams(searchParams);
    if (value === 'ALL') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  }

  const programsQuery = useQuery({
    queryKey: ['public-programs'],
    queryFn: ({ signal }) => api.publicPrograms(signal),
  });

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
      if (classTypeFilter !== 'ALL' && !getSupportedClassTypes(p).includes(classTypeFilter)) return false;
      return true;
    });
  }, [programs, subjectFilter, modeFilter, classTypeFilter]);

  function handleConsult(e: FormEvent) {
    e.preventDefault();
    setConsultResult(null);
    consultMutation.mutate();
  }

  function jumpToConsult(prog: Program) {
    setSubjectCode(prog.subjectCode);
    setNotes(`Quan tâm chương trình ${prog.name} (${prog.code}).`);
    setSelectedProgram(null);
    window.setTimeout(() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('tu-van')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      document.getElementById('c-name')?.focus();
    }, 60);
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
            <ThemeToggle compact />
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
              <div className="hm-finder-group">
                <SegmentedFilter
                  ariaLabel="Lọc theo bộ môn"
                  value={subjectFilter}
                  options={subjectOptions}
                  onChange={(v) => updateFilterParam('subject', v)}
                />
                <SegmentedFilter
                  ariaLabel="Lọc theo hình thức học"
                  value={modeFilter}
                  options={[
                    { value: 'ALL', label: 'Mọi hình thức' },
                    { value: 'ONSITE', label: 'Tại trung tâm' },
                    { value: 'ONLINE', label: 'Trực tuyến' },
                  ]}
                  onChange={(v) => updateFilterParam('mode', v)}
                />
              </div>

              <SegmentedFilter
                ariaLabel="Lọc theo mô hình lớp"
                value={classTypeFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả mô hình' },
                  { value: 'GROUP', label: 'Lớp nhóm (2–5 HV)' },
                  { value: 'ONE_ON_ONE', label: 'Lớp kèm 1:1' },
                ]}
                onChange={(v) => updateFilterParam('type', v)}
              />
            </div>

            {programsQuery.isPending ? (
              <CardGridSkeleton count={4} />
            ) : programsQuery.isError ? (
              <NoticeBanner tone="coral" onRetry={() => void programsQuery.refetch()}>
                Chưa tải được danh mục chương trình. Hãy kiểm tra kết nối máy chủ.
              </NoticeBanner>
            ) : filteredPrograms.length === 0 ? (
              <NoticeBanner>Không có chương trình nào khớp bộ lọc đang chọn.</NoticeBanner>
            ) : (
              <div className="hm-program-list">
                {filteredPrograms.map((prog) => {
                  const supportedTypes = getSupportedClassTypes(prog);
                  const onlyOneOnOne = supportedTypes.length === 1 && supportedTypes[0] === 'ONE_ON_ONE';
                  const showOneOnOneFee = classTypeFilter === 'ONE_ON_ONE' || onlyOneOnOne;
                  const tuition = showOneOnOneFee ? prog.defaultOneOnOneTuition : prog.defaultGroupTuition;
                  const tuitionLabel = showOneOnOneFee
                    ? 'Học phí kèm 1:1'
                    : classTypeFilter === 'ALL'
                      ? 'Học phí lớp nhóm'
                      : 'Học phí trọn khóa';
                  const matchingOpen = prog.openClasses.filter(
                    (c) =>
                      (modeFilter === 'ALL' || c.deliveryMode === modeFilter) &&
                      (classTypeFilter === 'ALL' || c.classType === classTypeFilter),
                  );
                  const enrollingOpen = matchingOpen.filter((c) => c.status === 'ENROLLING');
                  const ongoingOpen = matchingOpen.filter((c) => c.status === 'ONGOING');
                  const statusSummary =
                    enrollingOpen.length > 0
                      ? `${enrollingOpen.length} lớp đang mở ghi danh (${enrollingOpen[0].classCode} · khai giảng ${formatDateVi(enrollingOpen[0].startDate)})`
                      : ongoingOpen.length > 0
                        ? `${ongoingOpen.length} lớp đang học (${ongoingOpen[0].classCode} · mở lớp mới theo nhu cầu)`
                        : 'Mở lớp mới theo nhu cầu đăng ký';
                  return (
                    <article key={prog.id} className="hm-program-card hm-anim-rise">
                      <div className="hm-program-card-top">
                        <StatusPill tone={subjectTone(prog.subjectCode)}>{prog.subject}</StatusPill>
                        <span className="hm-program-level-label">
                          Cấp độ {prog.level}
                        </span>
                      </div>

                      <div>
                        <h3>{prog.name}</h3>
                        <p className="hm-program-desc">{prog.description}</p>
                      </div>

                      <div className="hm-program-specs">
                        <div>
                          <span>{tuitionLabel}</span>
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

                      <div className="hm-program-card-footer">
                        <span className="hm-program-open-note">{statusSummary}</span>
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
              <h2 className="hm-public-consult-title">
                Để lại nhu cầu, Giáo vụ xếp lớp phù hợp.
              </h2>
              <p className="hm-public-consult-lead">
                Mỗi lớp tại trung tâm đều kiểm tra đủ nhạc cụ thực tế theo phòng đàn trước khi khai giảng. Sau khi ghi danh thành công, học viên được cấp tài khoản xem lịch, giáo trình từng buổi, tiến bộ âm nhạc và đường dẫn học trực tuyến riêng.
              </p>
              <ul className="hm-info-list">
                <li>
                  <strong>Quyền lợi học viên minh bạch</strong>
                  <span>
                    Báo nghỉ trước 24 giờ được cấp quyền học bù trong 30 ngày tại lớp cùng cấp độ và hình thức.
                  </span>
                </li>
                <li>
                  <strong>Đã có tài khoản học viên?</strong>
                  <span>
                    <Link to="/dang-nhap">Đăng nhập ngay</Link> để xem lịch học cá nhân và liên kết Meet/Zoom của lớp bạn.
                  </span>
                </li>
              </ul>
            </div>

            <form className="hm-card hm-consult-form" onSubmit={handleConsult}>
              <div>
                <h3 className="hm-consult-form-title">Đăng ký tư vấn xếp lớp</h3>
                <p className="hm-consult-form-sub">
                  Thông tin gửi trực tiếp vào danh sách chờ tư vấn của Giáo vụ.
                </p>
              </div>

              <div>
                <label htmlFor="c-name" className="hm-public-field-label">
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
                <label htmlFor="c-phone" className="hm-public-field-label">
                  Số điện thoại phụ huynh / liên hệ *
                </label>
                <Input
                  id="c-phone"
                  required
                  placeholder="0903 …"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>

              <div className="hm-form-grid-2">
                <div>
                  <label htmlFor="c-subject" className="hm-public-field-label">
                    Bộ môn quan tâm
                  </label>
                  <Select
                    id="c-subject"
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
                  <label htmlFor="c-timeslot" className="hm-public-field-label">
                    Khung giờ mong muốn
                  </label>
                  <Input
                    id="c-timeslot"
                    value={preferredTimeSlot}
                    onChange={(e) => setPreferredTimeSlot(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="c-notes" className="hm-public-field-label">
                  Ghi chú thêm
                </label>
                <Input.TextArea
                  id="c-notes"
                  rows={2}
                  placeholder="Độ tuổi, trình độ hiện tại hoặc nhu cầu học tại trung tâm / online…"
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
              >
                Gửi nhu cầu tư vấn
              </Button>
            </form>
          </div>
        </section>
      </main>

      <footer className="hm-public-footer">
        <div className="hm-public-container hm-public-footer-inner">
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
          <div className="hm-modal-stack">
            <p className="hm-modal-lead">{selectedProgram.description}</p>

            <div>
              <strong className="hm-modal-section-title">
                Lớp đang mở & lịch học hiện có ({selectedProgram.openClasses.length})
              </strong>
              {selectedProgram.openClasses.length === 0 ? (
                <p className="hm-modal-empty">
                  Chưa có lớp cố định đang mở; trung tâm sẽ xếp lịch theo nhu cầu tư vấn.
                </p>
              ) : (
                <div className="hm-modal-list">
                  {selectedProgram.openClasses.map((c) => (
                    <div key={c.id} className="hm-modal-open-row">
                      <div>
                        <strong>
                          {c.classCode} · {c.name}
                        </strong>
                        <p>
                          {classTypeLabel(c.classType)} · {modeLabel(c.deliveryMode)} · Khai giảng {formatDateVi(c.startDate)} ·{' '}
                          <span className="tabular">
                            {c.occupiedSeats}/{c.maxCapacity} chỗ học
                          </span>{' '}
                          · <span className="tabular">{formatVnd(c.tuitionFee)}</span>
                        </p>
                      </div>
                      <StatusPill tone={c.status === 'ENROLLING' ? 'brand' : 'mint'}>
                        {c.status === 'ENROLLING' ? 'Mở ghi danh' : 'Đang học'}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <strong className="hm-modal-section-title">
                Chủ đề giáo trình mẫu ({selectedProgram.topics.length} buổi đầu)
              </strong>
              <div className="hm-modal-list">
                {selectedProgram.topics.map((t) => (
                  <div key={t.id} className="hm-modal-topic">
                    <strong>
                      Buổi {t.sessionOrder}: {t.title}
                    </strong>
                    {t.objective && <p>{t.objective}</p>}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <strong className="hm-modal-section-title">Kỹ năng theo dõi trong Hồ sơ tiến bộ</strong>
              <div className="hm-pill-wrap">
                {selectedProgram.skills.map((s) => (
                  <span key={s.id} className="hm-pill tone-brand">
                    {s.skillName}
                  </span>
                ))}
              </div>
            </div>

            <div className="hm-modal-cta-row">
              <button
                type="button"
                className="hm-btn hm-btn-primary"
                onClick={() => jumpToConsult(selectedProgram)}
              >
                Đăng ký tư vấn chương trình này
                <ArrowRightIcon />
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
