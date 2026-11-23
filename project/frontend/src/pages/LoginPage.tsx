import { useState, type FormEvent } from 'react';
import { Button, Input } from 'antd';
import { Link } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { HarmonyLogoMark, PianoWatermark } from '../components/Icons';
import { NoticeBanner, ThemeToggle } from '../components/UiPrimitives';

const DEMO_ACCOUNTS = [
  { key: 'manager', label: 'Quản lý (Bảo)' },
  { key: 'staff', label: 'Giáo vụ (Thu Hà)' },
  { key: 'teacher', label: 'Giảng viên (Nam)' },
  { key: 'an', label: 'Học viên An (Piano)' },
  { key: 'binh', label: 'Học viên Bình (Online)' },
];

export default function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeDemoKey, setActiveDemoKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const user = await api.login(email.trim(), password);
      onLogin(user);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 401
          ? 'Email hoặc mật khẩu chưa đúng. Hãy kiểm tra lại thông tin đăng nhập.'
          : 'Không thể đăng nhập lúc này. Hãy kiểm tra kết nối và thử lại.',
      );
    } finally {
      setBusy(false);
    }
  }

  const activeDemoLabel = DEMO_ACCOUNTS.find((a) => a.key === activeDemoKey)?.label;

  return (
    <div className="hm-login-wrap">
      <aside className="hm-login-aside" aria-label="Giới thiệu Harmony">
        <div className="hm-login-aside-bg" aria-hidden="true" />
        <Link to="/" className="hm-brand hm-login-brand" aria-label="Trang chủ Harmony">
          <div className="hm-login-logo-box">
            <HarmonyLogoMark size={38} />
          </div>
          <div>
            <strong>Harmony</strong>
            <small>Trung tâm đào tạo âm nhạc</small>
          </div>
        </Link>

        <div className="hm-login-aside-copy">
          <h2 className="hm-login-hero-title">Mỗi ngày, một giai điệu mới.</h2>
          <p>
            Không gian điều hành học vụ, xếp lịch phòng đàn, thu học phí, ghi nhận tiến bộ âm nhạc và lớp học trực tuyến cho bốn vai trò tại Harmony.
          </p>
        </div>

        <div className="hm-login-aside-foot">
          <span>Trung tâm Đào tạo Âm nhạc Harmony</span>
          <PianoWatermark />
        </div>
      </aside>

      <main id="main" className="hm-login-main">
        <section className="hm-login-card">
          <Link to="/" className="hm-login-mobile-brand" aria-label="Về trang Chương trình Harmony">
            <HarmonyLogoMark size={34} />
            <div>
              <strong>Harmony</strong>
              <small>Trung tâm đào tạo âm nhạc</small>
            </div>
          </Link>

          <div style={{ marginBottom: 22 }}>
            <div className="hm-login-card-top">
              <Link to="/" className="hm-btn-link">
                ← Quay lại trang Chương trình
              </Link>
              <ThemeToggle compact />
            </div>
            <h1 className="hm-login-card-title">Đăng nhập Harmony</h1>
            <p style={{ marginTop: 4, fontSize: 14, color: 'var(--ink-3)' }}>
              Sử dụng tài khoản nội bộ hoặc tài khoản học viên được trung tâm cấp.
            </p>
          </div>

          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }} aria-busy={busy}>
            <div>
              <label htmlFor="email" style={{ display: 'block', fontSize: 13.5, fontWeight: 600, marginBottom: 6 }}>
                Email
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                required
                placeholder="ten@harmony.test"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setActiveDemoKey(null);
                }}
                disabled={busy}
              />
            </div>

            <div>
              <label htmlFor="password" style={{ display: 'block', fontSize: 13.5, fontWeight: 600, marginBottom: 6 }}>
                Mật khẩu
              </label>
              <Input.Password
                id="password"
                autoComplete="current-password"
                required
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setActiveDemoKey(null);
                }}
                disabled={busy}
              />
            </div>

            {error && <NoticeBanner tone="coral">{error}</NoticeBanner>}

            <Button type="primary" htmlType="submit" loading={busy} block style={{ height: 44, marginTop: 4 }}>
              Đăng nhập
            </Button>
          </form>

          {import.meta.env.VITE_DEMO_HINTS === 'true' && (
            <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border-row)' }}>
              <strong style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                Chọn nhanh tài khoản kiểm thử (mật khẩu mẫu điền sẵn):
              </strong>
              <div className="hm-demo-grid" role="group" aria-label="Tài khoản kiểm thử">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.key}
                    type="button"
                    aria-pressed={activeDemoKey === acc.key}
                    className={`hm-demo-chip ${activeDemoKey === acc.key ? 'active' : ''}`}
                    disabled={busy}
                    onClick={() => {
                      setEmail(`${acc.key}@harmony.test`);
                      setPassword('HarmonyDemo2026!');
                      setActiveDemoKey(acc.key);
                      setError('');
                    }}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
              {activeDemoLabel && (
                <p className="hm-demo-feedback" role="status">
                  Đã điền thông tin tài khoản <strong>{activeDemoLabel}</strong>. Nhấn “Đăng nhập” để vào hệ thống.
                </p>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
