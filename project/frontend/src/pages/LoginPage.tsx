import { useState, type FormEvent } from 'react';
import { Button, Input } from 'antd';
import { Link } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { HarmonyLogoMark, PianoWatermark } from '../components/Icons';
import { NoticeBanner } from '../components/UiPrimitives';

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

  return (
    <div className="hm-login-wrap">
      <aside className="hm-login-aside">
        <Link to="/" className="hm-brand" style={{ color: '#FFFFFF', padding: 0 }}>
          <div style={{ background: 'rgba(255,255,255,0.16)', borderRadius: 12, padding: 2 }}>
            <HarmonyLogoMark size={38} />
          </div>
          <div>
            <strong>Harmony</strong>
            <small style={{ color: 'rgba(255,255,255,0.82)' }}>Ươm mầm giai điệu</small>
          </div>
        </Link>

        <div>
          <h1>Mỗi ngày, một giai điệu mới.</h1>
          <p>
            Không gian điều hành học vụ, xếp lịch phòng đàn, thu học phí, ghi nhận tiến bộ âm nhạc và lớp học trực tuyến cho bốn vai trò tại Harmony.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>
            Trung tâm Đào tạo Âm nhạc · SE100
          </span>
          <PianoWatermark />
        </div>
      </aside>

      <main className="hm-login-main">
        <section className="hm-login-card">
          <div style={{ marginBottom: 22 }}>
            <Link to="/" className="hm-btn-link" style={{ marginBottom: 12 }}>
              ← Quay lại trang Chương trình
            </Link>
            <h2 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>Đăng nhập Harmony</h2>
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
                onChange={(e) => setEmail(e.target.value)}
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
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </div>

            {error && <NoticeBanner tone="coral">{error}</NoticeBanner>}

            <Button type="primary" htmlType="submit" loading={busy} block style={{ height: 44, marginTop: 4 }}>
              Đăng nhập
            </Button>
          </form>

          {import.meta.env.DEV && import.meta.env.VITE_DEMO_HINTS === 'true' && (
            <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border-row)' }}>
              <strong style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                Chọn nhanh tài khoản kiểm thử (mật khẩu mẫu điền sẵn):
              </strong>
              <div className="hm-demo-grid">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.key}
                    type="button"
                    className="hm-demo-chip"
                    disabled={busy}
                    onClick={() => {
                      setEmail(`${acc.key}@harmony.test`);
                      setPassword('HarmonyDemo2026!');
                      setError('');
                    }}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
