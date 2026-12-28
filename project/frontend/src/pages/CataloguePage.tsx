import { useEffect, useState, type FormEvent } from 'react';
import { Button, Input, Select } from 'antd';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError, type Role, type User } from '../api';
import {
  ArrowRightIcon,
  BookIcon,
  CalendarGridIcon,
  CheckIcon,
  CheckSquareIcon,
  ClockIcon,
  DrumIcon,
  GuitarIcon,
  HarmonyLogoMark,
  MicrophoneIcon,
  MusicNoteIcon,
  ReceiptIcon,
  RoomPianoIcon,
  SparklesIcon,
  UsersIcon,
  VideoIcon,
  ViolinIcon,
} from '../components/Icons';
import { useToast } from '../components/ToastContext';
import HarmonyCopilot from '../components/HarmonyCopilot';
import {
  HeroBackground,
  HeroBgSwitcher,
  getNextHeroBgVariant,
  persistHeroBgVariant,
  resolveInitialHeroBg,
  type HeroBgVariant,
} from '../components/HeroBackground';
import { NoticeBanner, StatusPill, ThemeToggle } from '../components/UiPrimitives';

type HeroTab = 'makeup' | 'rooms' | 'progress';

const HERO_TABS: Array<{ key: HeroTab; label: string; count?: string; path: string }> = [
  { key: 'makeup', label: 'Trợ lý học bù', count: '6/6', path: 'app.harmony.edu.vn/tro-ly-hoc-bu' },
  { key: 'rooms', label: 'Phòng đàn & Lịch', count: '5 phòng', path: 'app.harmony.edu.vn/phong-dan' },
  { key: 'progress', label: 'Hồ sơ tiến bộ', count: '3 mức', path: 'app.harmony.edu.vn/ho-so-tien-bo' },
];

const FEED_EVENTS = [
  { title: 'Nguyễn Minh An · PN-CB1-K12', detail: 'Ghép học bù T02 → P-102', time: '2 phút', tone: '' },
  { title: 'Piano Cơ bản K15', detail: 'Giữ chỗ đàn cuối cùng (5/5)', time: '14 phút', tone: 'brand' },
  { title: 'Trần Gia Bình · TN-CB1-K02', detail: 'Mở phòng trực tuyến Meet', time: '28 phút', tone: '' },
  { title: 'Yêu cầu sửa sau chốt #04', detail: 'Chờ Quản lý phê duyệt', time: '1 giờ', tone: 'warn' },
  { title: 'Phòng P-106 · Yamaha P-125', detail: 'Báo kiểm tra pedal phím 36', time: '2 giờ', tone: 'warn' },
];

const SUPPORTED_DISCIPLINES = [
  { name: 'Piano', color: 'var(--subj-piano)', icon: <RoomPianoIcon size={19} /> },
  { name: 'Guitar', color: 'var(--subj-guitar)', icon: <GuitarIcon size={19} /> },
  { name: 'Trống', color: 'var(--subj-drums)', icon: <DrumIcon size={19} /> },
  { name: 'Thanh nhạc', color: 'var(--subj-vocal)', icon: <MicrophoneIcon size={19} /> },
  { name: 'Violin', color: 'var(--subj-violin)', icon: <ViolinIcon size={19} /> },
  { name: 'Và hơn thế nữa…', color: 'var(--brand)', icon: <MusicNoteIcon size={19} /> },
];

const ROLE_SHOWCASE: Record<
  Role,
  {
    title: string;
    subtitle: string;
    points: string[];
    metrics: Array<{ label: string; value: string }>;
  }
> = {
  MANAGER: {
    title: 'Kiểm soát toàn bộ phòng đàn, học phí và phê duyệt tập trung',
    subtitle:
      'Quản lý theo dõi doanh thu trọn khóa, khoản tiền chờ đối soát, công suất phòng học và duyệt mọi yêu cầu sửa điểm danh sau chốt kèm lịch sử đối chiếu Trước / Sau.',
    points: [
      'Cài đặt 12 tham số vận hành: trần lớp nhóm, đệm chuyển ca 10 phút, hạn bảo lưu 30 ngày.',
      'Phê duyệt hoặc từ chối đề xuất sửa sau chốt — tự thu hồi quyền học bù nếu chuyển sang Có mặt.',
      'Xem báo cáo tổng hợp lớp đang mở, tỉ lệ lấp đầy đàn và cấp tài khoản nhân sự.',
    ],
    metrics: [
      { label: 'Chế độ kiểm soát sửa sau chốt', value: 'Lưu vết 100%' },
      { label: 'Thời gian đối soát học phí', value: 'Giảm 75%' },
    ],
  },
  ACADEMIC_STAFF: {
    title: 'Ghi danh thu phí một chạm và xếp lịch bù không lo đụng phòng',
    subtitle:
      'Giáo vụ quầy tiếp nhận học viên mới, thu trọn khóa hoặc giữ tiền chờ xử lý, mở lớp và ghép lịch học bù qua Trợ lý 6 tiêu chí chỉ trong vài thao tác.',
    points: [
      'Kiểm tra sức chứa theo số đàn hoạt động tốt, tránh nhận quá chỗ ở từng buổi học.',
      'Ghi nhận đơn báo nghỉ, tự phân biệt báo trước ≥ 24h (có quyền bù) và báo muộn.',
      'Theo dõi danh sách chờ, nhu cầu tư vấn và bảng nhắc việc gọi phụ huynh.',
    ],
    metrics: [
      { label: 'Thao tác xếp 1 ca học bù', value: 'Dưới 20 giây' },
      { label: 'Xung đột phòng & giáo viên', value: '0 ca trùng' },
    ],
  },
  TEACHER: {
    title: 'Mở lớp giảng dạy, điểm danh và đánh giá kỹ năng nhạc cụ rõ ràng',
    subtitle:
      'Giảng viên chỉ xem đúng lịch dạy được giao, chốt sổ điểm danh theo buổi thực tế và ghi nhận nhận xét tiến bộ 3 mức cho từng kỹ năng cụ thể.',
    points: [
      'Xem trước giáo trình từng buổi và danh sách học viên chính thức lẫn học viên học bù.',
      'Đánh giá 3 mức (Chưa đánh giá – Đang luyện – Đạt) gắn với bài tập cụ thể như Hanón hay Gam.',
      'Gửi đề nghị chỉnh sửa có lý do lên Quản lý nếu phát hiện nhầm lẫn sau khi đã chốt sổ.',
    ],
    metrics: [
      { label: 'Thao tác chốt điểm danh & kỹ năng', value: '1 màn hình' },
      { label: 'Tác vụ không liên quan', value: 'Được ẩn gọn' },
    ],
  },
  STUDENT: {
    title: 'Theo dõi thời khóa biểu tuần, giáo trình và link học trực tuyến an toàn',
    subtitle:
      'Mỗi học viên và phụ huynh có cổng tra cứu riêng để xem lịch học chính, lịch học bù, lộ trình kỹ năng đã đạt và biên nhận học phí minh bạch.',
    points: [
      'Xem chi tiết chủ đề từng buổi học và tài liệu thực hành cần chuẩn bị trước khi đến lớp.',
      'Đường dẫn lớp trực tuyến (Meet/Zoom) chỉ hiển thị cho đúng học viên ghi danh hoặc có lịch bù hợp lệ.',
      'Theo dõi trạng thái quyền học bù còn hạn 30 ngày và toàn bộ phiếu thu học phí.',
    ],
    metrics: [
      { label: 'Bảo vệ link phòng trực tuyến', value: 'Theo từng học viên' },
      { label: 'Tra cứu tiến độ & biên nhận', value: 'Mọi lúc 24/7' },
    ],
  },
};

const PRICING_TIERS = [
  {
    name: 'Khởi đầu',
    desc: 'Phù hợp lớp nhạc nhỏ 1–3 phòng học đang cần chuẩn hóa lịch và học phí.',
    badge: '',
    features: [
      'Tối đa 5 phòng học & 120 học viên đang học',
      'Xếp lịch tự kiểm tra trùng phòng & giáo viên',
      'Ghi danh, phiếu thu trọn khóa & tiền chờ',
      'Cổng tra cứu riêng cho học viên & phụ huynh',
    ],
    featured: false,
  },
  {
    name: 'Chuyên nghiệp',
    desc: 'Lựa chọn chuẩn mực cho trung tâm âm nhạc 1 chi nhánh vận hành đầy đủ.',
    badge: 'Phổ biến nhất',
    features: [
      'Không giới hạn phòng đàn, bộ môn & học viên',
      'Trợ lý học bù 6 tiêu chí + xếp buổi bù 1:1',
      'Hồ sơ tiến bộ 3 mức & phê duyệt sửa sau chốt',
      'Quản lý thiết bị đàn hư & lịch trực tuyến Meet/Zoom',
    ],
    featured: true,
  },
  {
    name: 'Học viện',
    desc: 'Cho trung tâm quy mô lớn cần hỗ trợ nhập liệu danh mục & đào tạo nhân sự.',
    badge: '',
    features: [
      'Toàn bộ tính năng gói Chuyên nghiệp',
      'Hỗ trợ nhập sẵn giáo trình Piano, Thanh nhạc, Guitar…',
      'Đào tạo trực tiếp cho Quản lý, Giáo vụ & Giảng viên',
      'Kênh hỗ trợ ưu tiên trong khung giờ 08:00–21:00',
    ],
    featured: false,
  },
];

export default function CataloguePage({ user }: { user: User | null }) {
  const toast = useToast();
  const [heroTab, setHeroTab] = useState<HeroTab>('makeup');
  const [heroBg, setHeroBg] = useState<HeroBgVariant>(() => resolveInitialHeroBg());
  const [activeRole, setActiveRole] = useState<Role>('MANAGER');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function clearBgParamIfPresent() {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('bg')) {
      url.searchParams.delete('bg');
      window.history.replaceState({}, '', url.toString());
    }
  }

  function handleHeroBgChange(next: HeroBgVariant) {
    setHeroBg(next);
    persistHeroBgVariant(next);
    clearBgParamIfPresent();
  }

  function handleHeroSectionClick() {
    setHeroBg((prev) => {
      const next = getNextHeroBgVariant(prev);
      persistHeroBgVariant(next);
      return next;
    });
    clearBgParamIfPresent();
  }

  // B2B Demo Consultation Form State
  const [centerOrName, setCenterOrName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subjectCode, setSubjectCode] = useState('PIANO');
  const [centerScale, setCenterScale] = useState('3–6 phòng đàn · 80–250 học viên');
  const [notes, setNotes] = useState('');
  const [consultResult, setConsultResult] = useState<{ ok: boolean; text: string } | null>(null);

  const consultMutation = useMutation({
    mutationFn: () =>
      api.submitConsultation({
        studentName: centerOrName,
        phoneNumber,
        subjectCode,
        preferredTimeSlot: centerScale,
        notes,
      }),
    onSuccess: () => {
      setConsultResult({
        ok: true,
        text: 'Đã tiếp nhận thông tin đặt lịch demo. Đội ngũ Harmony sẽ liên hệ sắp xếp buổi giới thiệu phần mềm trong giờ làm việc.',
      });
      setCenterOrName('');
      setPhoneNumber('');
      setNotes('');
      toast({
        message: 'Gửi đăng ký lịch demo thành công.',
      });
    },
    onError: (err) => {
      setConsultResult({
        ok: false,
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể gửi đăng ký lúc này. Vui lòng thử lại.',
      });
    },
  });

  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.hm-lp-reveal'));
    if (els.length === 0) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      for (const el of els) el.classList.add('is-visible');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
    );

    for (const el of els) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  function handleDemoSubmit(e: FormEvent) {
    e.preventDefault();
    setConsultResult(null);
    consultMutation.mutate();
  }

  const currentHeroTab = HERO_TABS.find((t) => t.key === heroTab) ?? HERO_TABS[0];
  const currentRoleInfo = ROLE_SHOWCASE[activeRole];

  return (
    <div className="hm-lp-page">
      <HeroBackground variant={heroBg} />
      {/* Top Sticky Editorial Navbar (Preview 02) */}
      <header className="hm-lp-band hm-lp-header">
        <div className="hm-lp-container hm-lp-nav-inner">
          <Link to="/" className="hm-lp-brand" aria-label="Harmony — Phần mềm quản lý trung tâm âm nhạc">
            <HarmonyLogoMark size={36} />
            <div>
              <strong>Harmony</strong>
              <small>Quản lý trung tâm âm nhạc</small>
            </div>
          </Link>

          <nav className="hm-lp-nav-links" aria-label="Điều hướng chính">
            <a href="#tinh-nang" className="hm-lp-nav-link">
              Tính năng
            </a>
            <a href="#vai-tro" className="hm-lp-nav-link">
              4 vai trò
            </a>
            <a href="#bang-gia" className="hm-lp-nav-link">
              Gói triển khai
            </a>
            <a href="#dat-lich-demo" className="hm-lp-nav-link">
              Đặt lịch demo
            </a>
          </nav>

          <div className="hm-lp-nav-actions">
            <ThemeToggle compact />
            {user ? (
              <Link to="/app/overview" className="hm-lp-pill-btn size-m tone-ink">
                Mở không gian làm việc
                <ArrowRightIcon size={14} />
              </Link>
            ) : (
              <>
                <Link to="/dang-nhap" className="hm-lp-pill-btn size-m tone-ghost">
                  Đăng nhập
                </Link>
                <Link to="/dang-nhap" className="hm-lp-pill-btn size-m tone-ink">
                  Trải nghiệm ngay
                </Link>
              </>
            )}
            <button
              type="button"
              className="hm-lp-mobile-toggle"
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              <span className="hm-lp-burger" aria-hidden="true">
                <span />
                <span />
              </span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="hm-lp-mobile-drawer" role="dialog" aria-modal="true" aria-label="Menu điều hướng">
          <a href="#tinh-nang" className="hm-lp-nav-link" style={{ fontSize: 18, padding: '10px 4px' }} onClick={() => setMobileMenuOpen(false)}>
            Tính năng chuyên biệt
          </a>
          <a href="#vai-tro" className="hm-lp-nav-link" style={{ fontSize: 18, padding: '10px 4px' }} onClick={() => setMobileMenuOpen(false)}>
            Phân quyền 4 vai trò
          </a>
          <a href="#bang-gia" className="hm-lp-nav-link" style={{ fontSize: 18, padding: '10px 4px' }} onClick={() => setMobileMenuOpen(false)}>
            Gói triển khai
          </a>
          <a href="#dat-lich-demo" className="hm-lp-nav-link" style={{ fontSize: 18, padding: '10px 4px' }} onClick={() => setMobileMenuOpen(false)}>
            Đặt lịch demo
          </a>
          <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
            <Link
              to={user ? '/app/overview' : '/dang-nhap'}
              className="hm-lp-pill-btn size-l tone-ink"
              onClick={() => setMobileMenuOpen(false)}
            >
              {user ? 'Mở không gian làm việc' : 'Trải nghiệm bản mẫu ngay'}
              <ArrowRightIcon size={15} />
            </Link>
            <a
              href="#dat-lich-demo"
              className="hm-lp-pill-btn size-l tone-outline"
              onClick={() => setMobileMenuOpen(false)}
            >
              Đặt lịch tư vấn 1:1
            </a>
          </div>
        </div>
      )}

      <main id="main">
        {/* Section 1: Veloxa Preview 02 — Hero & Interactive App Showcase */}
        <section className="hm-lp-band hm-lp-hero-band" onClick={handleHeroSectionClick}>
          <div className="hm-lp-hero-glow" aria-hidden="true" />
          <div className="hm-lp-container hm-lp-hero-inner">
            <div className="hm-lp-hero-intro">
              <a href="#tinh-nang" className="hm-lp-announce-pill">
                <span className="hm-lp-announce-badge">Mới</span>
                <span>Lịch tổng đa lớp, Trợ lý học bù &amp; Lớp học trực tuyến</span>
                <ArrowRightIcon size={13} />
              </a>

              <h1 className="hm-lp-hero-title">
                Vận hành trung tâm âm nhạc <em>nhịp nhàng</em> từ phòng đàn đến sổ sách.
              </h1>

              <p className="hm-lp-hero-lead">
                Harmony là nền tảng quản lý chuyên sâu cho trường nhạc: kiểm tra sức chứa theo số đàn thực tế, xếp lịch học bù 6 tiêu chí, thu học phí trọn khóa và theo dõi tiến bộ từng buổi học.
              </p>

              <div className="hm-lp-hero-cta-group">
                <div className="hm-lp-hero-ctas">
                  <Link
                    to={user ? '/app/overview' : '/dang-nhap'}
                    className="hm-lp-pill-btn size-l tone-ink has-island"
                  >
                    <span>{user ? 'Vào không gian vận hành' : 'Trải nghiệm bản mẫu miễn phí'}</span>
                    <span className="hm-lp-btn-island" aria-hidden="true">
                      <ArrowRightIcon size={15} />
                    </span>
                  </Link>
                  <a href="#dat-lich-demo" className="hm-lp-pill-btn size-l tone-outline">
                    Đặt lịch tư vấn cho trung tâm
                  </a>
                </div>
                <p className="hm-lp-mono-caption">
                  Đủ 6 phân hệ cốt lõi · Dùng thử 4 vai trò ngay · Hỗ trợ lớp trực tiếp &amp; trực tuyến
                </p>
              </div>
            </div>

            {/* Centerpiece Interactive Browser Frame (Veloxa Preview 02) */}
            <div className="hm-lp-mockup-shell">
              <div className="hm-lp-mockup-window">
                <div className="hm-lp-titlebar">
                  <div className="hm-lp-win-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="hm-lp-win-address">
                    <CheckSquareIcon size={13} />
                    <span>{currentHeroTab.path}</span>
                  </div>
                  <div className="hm-lp-win-spacer" aria-hidden="true" />
                </div>

                <div className="hm-lp-app-body">
                  {/* Mockup Left Sidebar */}
                  <div className="hm-lp-app-side">
                    <div>
                      <div className="hm-lp-app-workspace">
                        <span className="hm-lp-ws-badge">H</span>
                        <div>
                          <strong>Harmony Demo</strong>
                          <small>Trung tâm mẫu · 6 phòng</small>
                        </div>
                      </div>

                      <div className="hm-lp-side-nav" role="tablist" aria-label="Xem nhanh các phân hệ Harmony">
                        {HERO_TABS.map((t) => (
                          <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={heroTab === t.key}
                            className={`hm-lp-side-tab ${heroTab === t.key ? 'active' : ''}`}
                            onClick={() => setHeroTab(t.key)}
                          >
                            <span className="hm-lp-side-tab-left">
                              {t.key === 'makeup' && <ClockIcon size={15} />}
                              {t.key === 'rooms' && <RoomPianoIcon size={15} />}
                              {t.key === 'progress' && <MusicNoteIcon size={15} />}
                              <span>{t.label}</span>
                            </span>
                            {t.count && <span className="hm-lp-side-count">{t.count}</span>}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="hm-lp-usage-box">
                      <span className="hm-lp-mono-caption">Công suất phòng đàn tuần này</span>
                      <strong>148 / 190 ca dạy</strong>
                      <div className="hm-lp-usage-bar" aria-hidden="true">
                        <div className="hm-lp-usage-fill" />
                      </div>
                    </div>
                  </div>

                  {/* Mockup Center Operations Canvas */}
                  <div className="hm-lp-app-main" role="tabpanel">
                    <div className="hm-lp-app-main-head">
                      <div>
                        <span className="hm-lp-mono-caption">HỌC VỤ / MÔ PHỎNG VẬN HÀNH</span>
                        <div className="hm-lp-app-main-title">
                          <h3>
                            {heroTab === 'makeup' && 'Xếp học bù ghép lớp · PN-CB1-K12'}
                            {heroTab === 'rooms' && 'Kiểm tra sức chứa nhạc cụ & Lịch'}
                            {heroTab === 'progress' && 'Hồ sơ tiến bộ · Lê Hà My (HV-03)'}
                          </h3>
                          <span className="hm-lp-live-chip">
                            <span className="hm-lp-live-dot" />
                            Hoạt động
                          </span>
                        </div>
                      </div>

                      <Link to="/dang-nhap" className="hm-lp-pill-btn size-m tone-brand">
                        Mở bản dùng thử
                      </Link>
                    </div>

                    {heroTab === 'makeup' && (
                      <div className="hm-lp-workflow-canvas">
                        <div className="hm-lp-flow-card">
                          <span className="hm-lp-flow-tag">
                            <span className="hm-lp-flow-icon">
                              <ClockIcon size={12} />
                            </span>
                            Bước 1 · Tiếp nhận báo nghỉ hợp lệ
                          </span>
                          <strong>Nguyễn Minh An (HV-01) · Buổi T02 Piano Cơ bản</strong>
                          <div className="hm-lp-flow-kv">
                            <div className="hm-lp-flow-pill-row">
                              <span>Thời gian báo</span>
                              <strong>Trước 30 giờ</strong>
                            </div>
                            <div className="hm-lp-flow-pill-row">
                              <span>Hạn học bù</span>
                              <strong>30 ngày</strong>
                            </div>
                          </div>
                        </div>

                        <div className="hm-lp-flow-connector">Quét tự động 6 tiêu chí ghép lớp</div>

                        <div className="hm-lp-flow-split">
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">
                              <span className="hm-lp-flow-icon">
                                <SparklesIcon size={12} />
                              </span>
                              Đề xuất tối ưu
                            </span>
                            <strong>Lớp PN-CB1-K14 · P-102</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--mint-fg)', fontWeight: 600 }}>
                              Đạt 6/6 tiêu chí · Còn 1/4 đàn tốt
                            </span>
                          </div>
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">
                              <span className="hm-lp-flow-icon">
                                <RoomPianoIcon size={12} />
                              </span>
                              Lớp đầy chỗ (loại trừ)
                            </span>
                            <strong>Lớp PN-CB1-K13 · P-102</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--coral-fg)', fontWeight: 600 }}>
                              4/4 chỗ đàn đã kín học viên
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {heroTab === 'rooms' && (
                      <div className="hm-lp-workflow-canvas">
                        <div className="hm-lp-flow-split">
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">P-101 · Piano điện</span>
                            <strong>5 / 5 đàn hoạt động tốt</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--mint-fg)' }}>Sẵn sàng lớp nhóm tối đa 5 HV</span>
                          </div>
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">P-102 · Roland FP-30X</span>
                            <strong>4 / 5 đàn hoạt động tốt</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--peach-fg)' }}>1 đàn chờ thay dây pedal · Giới hạn 4 chỗ</span>
                          </div>
                        </div>
                        <div className="hm-lp-flow-card">
                          <span className="hm-lp-flow-tag">P-301 &amp; Lớp trực tuyến</span>
                          <strong>Thanh nhạc không tính theo số micro · Đệm chuyển ca tự động 10 phút</strong>
                          <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                            Link Meet/Zoom chỉ cấp cho đúng học viên ghi danh hoặc được xếp bù vào buổi học đó.
                          </span>
                        </div>
                      </div>
                    )}

                    {heroTab === 'progress' && (
                      <div className="hm-lp-workflow-canvas">
                        <div className="hm-lp-flow-card">
                          <span className="hm-lp-flow-tag">Kỹ năng 01 · Piano Cơ bản</span>
                          <strong>Đọc nốt hai khóa Sol &amp; Fa · Hanón bài 1</strong>
                          <span style={{ fontSize: 12.5, color: 'var(--mint-fg)', fontWeight: 600 }}>
                            Mức hiện tại: Đạt · Đọc trôi chảy trên bài thị tấu số 1
                          </span>
                        </div>
                        <div className="hm-lp-flow-split">
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">Kỹ năng 02</span>
                            <strong>Giữ nhịp 4/4 (76 BPM)</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--mint-fg)', fontWeight: 600 }}>Buổi 1 Đang luyện → Buổi 2 Đạt</span>
                          </div>
                          <div className="hm-lp-flow-card">
                            <span className="hm-lp-flow-tag">Sửa sau chốt</span>
                            <strong>Cần Quản lý phê duyệt</strong>
                            <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>Lưu lịch sử nhận xét qua từng buổi</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mockup Right Feed */}
                  <div className="hm-lp-app-feed">
                    <div className="hm-lp-feed-head">
                      <strong style={{ fontSize: 13.5 }}>Hoạt động gần đây</strong>
                      <span className="hm-lp-live-chip">
                        <span className="hm-lp-live-dot" />
                        Trực tiếp
                      </span>
                    </div>
                    {FEED_EVENTS.map((ev) => (
                      <div key={ev.title} className="hm-lp-feed-item">
                        <span className={`hm-lp-feed-dot ${ev.tone}`} />
                        <div className="hm-lp-feed-meta">
                          <strong>{ev.title}</strong>
                          <span>{ev.detail}</span>
                        </div>
                        <span className="hm-lp-feed-time">{ev.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Supported Music Disciplines Strip */}
        <section className="hm-lp-band band-surface">
          <div className="hm-lp-container hm-lp-logos-inner hm-lp-reveal">
            <p className="hm-lp-mono-caption">Phù hợp cho các trung tâm chuyên về các lĩnh vực</p>
            <div className="hm-lp-logos-row">
              {SUPPORTED_DISCIPLINES.map((item) => (
                <div key={item.name} className="hm-lp-logo-mark">
                  <span className="hm-lp-discipline-icon" style={{ color: item.color }} aria-hidden="true">{item.icon}</span>
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Asymmetric Bento Features (Double-Bezel + Generated Studio Photo) */}
        <section id="tinh-nang" className="hm-lp-band">
          <div className="hm-lp-container hm-lp-section-inner hm-lp-reveal">
            <div className="hm-lp-section-head">
              <div>
                <span className="hm-lp-eyebrow">01 — Tính năng chuyên biệt</span>
                <h2 className="hm-lp-section-title">
                  Giải quyết đúng bài toán khó của <em>trường nhạc</em>.
                </h2>
              </div>
              <p className="hm-lp-section-lead">
                Thay vì dùng bảng tính rời rạc hay phần mềm trung tâm đại trà, Harmony bám sát sức chứa nhạc cụ, giáo trình từng buổi và lịch học bù ghép lớp.
              </p>
            </div>

            <div className="hm-lp-bento-grid">
              {/* Wide Card 1 with bespoke conservatory photography */}
              <div className="hm-lp-bezel-shell hm-lp-col-7">
                <div className="hm-lp-bezel-core">
                  <div className="hm-lp-studio-photo-wrap">
                    <img
                      src="/images/landing-music-studio.jpg"
                      alt="Không gian phòng đàn hiện đại tại trung tâm âm nhạc"
                    />
                    <div className="hm-lp-photo-caption">
                      <span>Kiểm tra sức chứa theo đàn hoạt động tốt ở từng phòng</span>
                      <StatusPill tone="mint">Sẵn sàng 5/5 đàn · Đệm 10 phút</StatusPill>
                    </div>
                  </div>
                  <div>
                    <div className="hm-lp-feature-icon" style={{ marginBottom: 12 }}>
                      <RoomPianoIcon size={20} />
                    </div>
                    <h3>Xếp lịch &amp; kiểm tra sức chứa đàn theo từng buổi</h3>
                    <p>
                      Mỗi phòng học được khai báo số lượng nhạc cụ tốt theo thời gian thực. Hệ thống chặn trùng lịch giảng viên, giữ đệm chuyển ca 10 phút và tách riêng quy tắc cho lớp Thanh nhạc hay trực tuyến.
                    </p>
                  </div>
                </div>
              </div>

              {/* Card 2: Make-up Assistant */}
              <div className="hm-lp-bezel-shell hm-lp-col-5">
                <div className="hm-lp-bezel-core">
                  <div>
                    <div className="hm-lp-feature-icon mint" style={{ marginBottom: 14 }}>
                      <SparklesIcon size={20} />
                    </div>
                    <h3>Trợ lý học bù 6 tiêu chí rõ ràng</h3>
                    <p>
                      Tự động lọc các buổi ghép lớp cùng bộ môn, cấp độ, chủ đề và còn chỗ trống — giải thích rõ lý do đạt hoặc không đạt trước khi Giáo vụ bấm xác nhận.
                    </p>
                  </div>

                  <div className="hm-lp-mini-checklist">
                    {[
                      ['1–2. Đúng bộ môn, cấp độ & chủ đề', 'Đạt'],
                      ['3–4. Cùng hình thức & còn chỗ đàn', 'Đạt'],
                      ['5–6. Không trùng lịch & trong hạn 30 ngày', 'Đạt'],
                    ].map(([label, badge]) => (
                      <div key={label} className="hm-lp-mini-check-row">
                        <span>{label}</span>
                        <StatusPill tone="mint">{badge}</StatusPill>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 3 */}
              <div className="hm-lp-bezel-shell hm-lp-col-4">
                <div className="hm-lp-bezel-core">
                  <div className="hm-lp-feature-icon" style={{ marginBottom: 4 }}>
                    <MusicNoteIcon size={20} />
                  </div>
                  <div>
                    <h3>Hồ sơ tiến bộ 3 mức</h3>
                    <p>
                      Ghi nhận đánh giá Chưa đánh giá – Đang luyện – Đạt theo từng kỹ năng và đoạn nhạc, nối liền lịch sử cả ở buổi học chính lẫn buổi học bù.
                    </p>
                  </div>
                </div>
              </div>

              {/* Card 4 */}
              <div className="hm-lp-bezel-shell hm-lp-col-4">
                <div className="hm-lp-bezel-core">
                  <div className="hm-lp-feature-icon peach" style={{ marginBottom: 4 }}>
                    <ReceiptIcon size={20} />
                  </div>
                  <div>
                    <h3>Học phí trọn khóa &amp; Tiền chờ</h3>
                    <p>
                      Thu đủ học phí gắn mã biên nhận ngay lúc ghi danh. Khoản đóng trước khi có lớp được theo dõi ở mục Tiền chờ, chờ phân bổ hoặc trình duyệt hoàn trả.
                    </p>
                  </div>
                </div>
              </div>

              {/* Card 5 */}
              <div className="hm-lp-bezel-shell hm-lp-col-4">
                <div className="hm-lp-bezel-core">
                  <div className="hm-lp-feature-icon mint" style={{ marginBottom: 4 }}>
                    <VideoIcon size={20} />
                  </div>
                  <div>
                    <h3>Lớp trực tuyến &amp; Lịch tổng</h3>
                    <p>
                      Quản lý song song lớp tại trung tâm và lớp Meet/Zoom. Mọi lịch học, lịch bù và lịch kiểm tra đàn quy tụ về một trang Lịch tổng đa bộ lọc.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Interactive 4-Role Switcher */}
        <section id="vai-tro" className="hm-lp-band band-surface">
          <div className="hm-lp-container hm-lp-section-inner hm-lp-reveal">
            <div className="hm-lp-section-head">
              <div>
                <span className="hm-lp-eyebrow">02 — Phân quyền 4 vai trò</span>
                <h2 className="hm-lp-section-title">
                  Đúng việc cho từng thành viên, <em>trọn vẹn</em> trên một hệ thống.
                </h2>
              </div>
              <div className="hm-lp-role-tabs" role="tablist" aria-label="Chọn vai trò xem tính năng">
                {(
                  [
                    ['MANAGER', 'Quản lý trung tâm'],
                    ['ACADEMIC_STAFF', 'Giáo vụ quầy'],
                    ['TEACHER', 'Giảng viên'],
                    ['STUDENT', 'Học viên & Phụ huynh'],
                  ] as Array<[Role, string]>
                ).map(([roleKey, label]) => (
                  <button
                    key={roleKey}
                    type="button"
                    role="tab"
                    aria-selected={activeRole === roleKey}
                    className={`hm-lp-role-tab ${activeRole === roleKey ? 'active' : ''}`}
                    onClick={() => setActiveRole(roleKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hm-lp-bezel-shell">
              <div className="hm-lp-bezel-core hm-lp-role-split" style={{ gap: 28 }}>
                <div>
                  <h3 style={{ fontSize: 22 }}>{currentRoleInfo.title}</h3>
                  <p>{currentRoleInfo.subtitle}</p>
                  <div className="hm-lp-check-list">
                    {currentRoleInfo.points.map((pt) => (
                      <div key={pt} className="hm-lp-check-item">
                        <span className="hm-lp-check-badge">
                          <CheckIcon size={13} />
                        </span>
                        <span>{pt}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 22 }}>
                    <Link to={user ? '/app/overview' : '/dang-nhap'} className="hm-lp-pill-btn size-m tone-ink">
                      Thử ngay không gian này
                      <ArrowRightIcon size={14} />
                    </Link>
                  </div>
                </div>

                <div className="hm-lp-role-metric-panel">
                  <span className="hm-lp-mono-caption">Hiệu quả vận hành thực tế</span>
                  {currentRoleInfo.metrics.map((m) => (
                    <div key={m.label} className="hm-lp-metric-card">
                      <span>{m.label}</span>
                      <strong>{m.value}</strong>
                    </div>
                  ))}
                  <div className="hm-lp-metric-card">
                    <span>Cổng trải nghiệm mẫu sẵn sàng</span>
                    <strong style={{ fontSize: 15, fontWeight: 600, color: 'var(--brand-soft-fg)' }}>
                      Có sẵn 4 vai trò để bấm thử ngay trên trang Đăng nhập
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Deployment Tiers (Contact for Pricing) */}
        <section id="bang-gia" className="hm-lp-band">
          <div className="hm-lp-container hm-lp-section-inner hm-lp-reveal">
            <div className="hm-lp-section-head">
              <div>
                <span className="hm-lp-eyebrow">03 — Gói triển khai</span>
                <h2 className="hm-lp-section-title">
                  Linh hoạt gói triển khai, <em>đồng hành</em> theo quy mô phòng đàn.
                </h2>
              </div>
              <p className="hm-lp-section-lead">
                Mỗi trung tâm có số lượng phòng đàn và nhu cầu nhập liệu khác nhau. Liên hệ đội ngũ Harmony để được tư vấn phương án phù hợp nhất.
              </p>
            </div>

            <div className="hm-lp-pricing-grid">
              {PRICING_TIERS.map((tier) => (
                <div key={tier.name} className={`hm-lp-bezel-shell ${tier.featured ? 'featured' : ''}`}>
                  <div className="hm-lp-bezel-core">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <h3 style={{ margin: 0 }}>{tier.name}</h3>
                        {tier.badge && <StatusPill tone="brand">{tier.badge}</StatusPill>}
                      </div>
                      <p style={{ marginTop: 8 }}>{tier.desc}</p>

                      <div className="hm-lp-price-num">
                        <strong>Liên hệ</strong>
                        <span>Báo giá theo quy mô phòng học</span>
                      </div>

                      <div className="hm-lp-check-list" style={{ marginTop: 18 }}>
                        {tier.features.map((feat) => (
                          <div key={feat} className="hm-lp-check-item" style={{ fontSize: 13.5 }}>
                            <span className="hm-lp-check-badge">
                              <CheckIcon size={12} />
                            </span>
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <a
                      href="#dat-lich-demo"
                      className={`hm-lp-pill-btn size-m ${tier.featured ? 'tone-brand' : 'tone-outline'}`}
                      style={{ width: '100%', marginTop: 12 }}
                    >
                      Nhận tư vấn gói {tier.name}
                      <ArrowRightIcon size={14} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 6: B2B Demo & Consultation Form */}
        <section id="dat-lich-demo" className="hm-lp-band band-surface">
          <div className="hm-lp-container hm-lp-section-inner hm-lp-reveal">
            <div className="hm-lp-demo-split">
              <div>
                <span className="hm-lp-eyebrow">04 — Đặt lịch tư vấn &amp; Demo</span>
                <h2 className="hm-lp-section-title">
                  Để lại thông tin, nhận bản chạy thử <em>theo đúng</em> trung tâm của bạn.
                </h2>
                <p className="hm-lp-section-lead" style={{ marginTop: 14 }}>
                  Đội ngũ Harmony sẽ thiết lập sẵn danh mục bộ môn, phòng đàn và mẫu giáo trình phù hợp để Ban giám đốc và Giáo vụ dùng thử trên dữ liệu quen thuộc.
                </p>

                <div className="hm-lp-check-list" style={{ marginTop: 22 }}>
                  <div className="hm-lp-check-item">
                    <span className="hm-lp-check-badge">
                      <CalendarGridIcon size={12} />
                    </span>
                    <span>Khảo sát miễn phí quy trình xếp lịch, thu phí &amp; học bù hiện tại</span>
                  </div>
                  <div className="hm-lp-check-item">
                    <span className="hm-lp-check-badge">
                      <BookIcon size={12} />
                    </span>
                    <span>Hỗ trợ nhập sẵn danh mục khóa học Piano, Thanh nhạc, Guitar, Violin, Trống</span>
                  </div>
                  <div className="hm-lp-check-item">
                    <span className="hm-lp-check-badge">
                      <UsersIcon size={12} />
                    </span>
                    <span>Hoặc bấm <Link to="/dang-nhap" style={{ fontWeight: 600 }}>Đăng nhập ngay</Link> để tự trải nghiệm 4 vai trò có sẵn</span>
                  </div>
                </div>
              </div>

              <div className="hm-lp-bezel-shell">
                <form className="hm-lp-bezel-core hm-lp-demo-form" onSubmit={handleDemoSubmit}>
                  <div>
                    <h3 style={{ margin: 0 }}>Đăng ký demo phần mềm Harmony</h3>
                    <p style={{ marginTop: 4 }}>Điền thông tin ngắn để đội ngũ liên hệ xếp lịch trình bày trực tiếp hoặc trực tuyến.</p>
                  </div>

                  <div>
                    <label htmlFor="c-name" className="hm-public-field-label">
                      Tên trung tâm / Người liên hệ *
                    </label>
                    <Input
                      id="c-name"
                      required
                      placeholder="Ví dụ: Trung tâm Âm nhạc Minh Tâm · Cô Thanh Thảo"
                      value={centerOrName}
                      onChange={(e) => setCenterOrName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="c-phone" className="hm-public-field-label">
                      Số điện thoại liên hệ *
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
                        Bộ môn đào tạo chính
                      </label>
                      <Select
                        id="c-subject"
                        style={{ width: '100%' }}
                        value={subjectCode}
                        onChange={setSubjectCode}
                        options={[
                          { value: 'PIANO', label: 'Đa bộ môn (Piano + Nhạc cụ)' },
                          { value: 'VOCAL', label: 'Thanh nhạc & Cảm thụ' },
                          { value: 'GUITAR', label: 'Guitar / Ukulele' },
                          { value: 'VIOLIN', label: 'Violin & Hòa tấu' },
                          { value: 'DRUMS', label: 'Trống & Ban nhạc' },
                        ]}
                      />
                    </div>
                    <div>
                      <label htmlFor="c-timeslot" className="hm-public-field-label">
                        Quy mô phòng &amp; học viên
                      </label>
                      <Input
                        id="c-timeslot"
                        value={centerScale}
                        onChange={(e) => setCenterScale(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="c-notes" className="hm-public-field-label">
                      Vấn đề cần Harmony ưu tiên giải quyết
                    </label>
                    <Input.TextArea
                      id="c-notes"
                      rows={2}
                      placeholder="Ví dụ: trùng phòng đàn giờ cao điểm, khó theo dõi quyền học bù hoặc ghi nhận tiến độ…"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  {consultResult && (
                    <NoticeBanner tone={consultResult.ok ? 'mint' : 'coral'}>{consultResult.text}</NoticeBanner>
                  )}

                  <Button type="primary" htmlType="submit" loading={consultMutation.isPending} size="large">
                    Gửi yêu cầu đặt lịch demo
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Veloxa Preview 04 — Dark CTA Showcase */}
        <section className="hm-lp-band">
          <div className="hm-lp-container hm-lp-cta-wrap hm-lp-reveal">
            <div className="hm-lp-cta-panel">
              <div className="hm-lp-cta-glow" aria-hidden="true" />
              <span className="hm-lp-cta-tag">05 — Sẵn sàng vận hành bài bản</span>
              <h2 className="hm-lp-cta-title">
                Để phòng đàn luôn kín lịch, học vụ luôn <em>nhịp nhàng</em>.
              </h2>
              <p className="hm-lp-cta-lead">
                Đăng nhập bản mẫu ngay với đầy đủ dữ liệu Piano, Thanh nhạc, Guitar, Violin và Trống — kiểm chứng mọi quy trình trước khi triển khai tại trung tâm của bạn.
              </p>
              <div className="hm-lp-hero-ctas">
                <Link
                  to={user ? '/app/overview' : '/dang-nhap'}
                  className="hm-lp-pill-btn size-l tone-brand has-island"
                >
                  <span>{user ? 'Mở không gian vận hành' : 'Trải nghiệm bản mẫu ngay'}</span>
                  <span className="hm-lp-btn-island" aria-hidden="true">
                    <ArrowRightIcon size={15} />
                  </span>
                </Link>
                <a href="#dat-lich-demo" className="hm-lp-pill-btn size-l tone-white">
                  Đặt lịch tư vấn
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Section 8: Veloxa Preview 04 — Multi-column Editorial Footer & Clipped Wordmark */}
      <footer className="hm-lp-band band-surface">
        <div className="hm-lp-container hm-lp-footer-inner">
          <div className="hm-lp-footer-top">
            <div>
              <Link to="/" className="hm-lp-brand" aria-label="Harmony">
                <HarmonyLogoMark size={34} />
                <div>
                  <strong>Harmony</strong>
                  <small>Phần mềm quản lý trung tâm âm nhạc</small>
                </div>
              </Link>
              <p className="hm-lp-footer-blurb">
                Nền tảng điều hành toàn diện cho trung tâm đào tạo nhạc cụ và thanh nhạc: lớp nhóm, kèm 1:1 và lớp học trực tuyến.
              </p>
            </div>

            <div className="hm-lp-footer-col">
              <h4>Sản phẩm</h4>
              <ul>
                <li><a href="#tinh-nang">Xếp lịch &amp; sức chứa đàn</a></li>
                <li><a href="#tinh-nang">Trợ lý học bù 6 tiêu chí</a></li>
                <li><a href="#tinh-nang">Hồ sơ tiến bộ 3 mức</a></li>
                <li><a href="#bang-gia">Gói triển khai</a></li>
              </ul>
            </div>

            <div className="hm-lp-footer-col">
              <h4>Vai trò sử dụng</h4>
              <ul>
                <li><a href="#vai-tro" onClick={() => setActiveRole('MANAGER')}>Quản lý trung tâm</a></li>
                <li><a href="#vai-tro" onClick={() => setActiveRole('ACADEMIC_STAFF')}>Giáo vụ quầy</a></li>
                <li><a href="#vai-tro" onClick={() => setActiveRole('TEACHER')}>Giảng viên bộ môn</a></li>
                <li><a href="#vai-tro" onClick={() => setActiveRole('STUDENT')}>Học viên &amp; Phụ huynh</a></li>
              </ul>
            </div>

            <div className="hm-lp-footer-col">
              <h4>Bắt đầu</h4>
              <ul>
                <li><Link to="/dang-nhap">Đăng nhập bản mẫu</Link></li>
                <li><a href="#dat-lich-demo">Đặt lịch demo 1:1</a></li>
                <li><a href="#tinh-nang">Xem mô phỏng trực tiếp</a></li>
              </ul>
            </div>
          </div>

          <div className="hm-lp-footer-bottom">
            <span>© 2026 Harmony · Giải pháp vận hành trung tâm đào tạo âm nhạc.</span>
            <span className="hm-lp-live-chip">
              <span className="hm-lp-live-dot" />
              Hỗ trợ triển khai 08:00 – 21:00 hằng ngày
            </span>
          </div>

          <div className="hm-lp-footer-wordmark" aria-hidden="true">
            HARMONY
          </div>
        </div>
      </footer>
      <HarmonyCopilot user={user} />
      <HeroBgSwitcher variant={heroBg} onChange={handleHeroBgChange} />
    </div>
  );
}
