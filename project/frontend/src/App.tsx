import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Role, type User } from './api';
import { NoticeBanner } from './components/UiPrimitives';
import AppShell from './layouts/AppShell';
import CataloguePage from './pages/CataloguePage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import { ClassesPage, SchedulePage } from './pages/ClassesSchedulePages';
import { BillingPage, PendingFundsPage, StudentsPage } from './pages/StudentsBillingPages';
import { ProgramsPage, RoomsPage } from './pages/ProgramsRoomsPages';
import { AttendancePage, MakeupPage, ProgressPage } from './pages/TeachingMakeupPages';
import { AccountsPage, ApprovalsPage, AuditLogsPage, ParametersPage, TasksPage } from './pages/GovernancePages';
import { StudentBillingPage, StudentProgressPage, StudentSchedulePage } from './pages/StudentPortalPages';

function RoleGate({
  user,
  allowed,
  children,
}: {
  user: User;
  allowed: Role[];
  children: ReactNode;
}) {
  if (!allowed.includes(user.role)) {
    return (
      <NoticeBanner tone="coral">
        Tài khoản hiện tại không có quyền truy cập trang này.{' '}
        <Link to="/app/overview" style={{ fontWeight: 700, marginLeft: 6 }}>
          Về Tổng quan →
        </Link>
      </NoticeBanner>
    );
  }
  return <>{children}</>;
}

export default function App() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const viewer = useQuery({ queryKey: ['viewer'], queryFn: ({ signal }) => api.currentUser(signal) });
  const user = viewer.data ?? null;
  const [ending, setEnding] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  useEffect(() => {
    const sync = () => {
      client.removeQueries({ queryKey: ['me-schedule'] });
      client.removeQueries({ queryKey: ['dashboard-summary'] });
      void client.invalidateQueries({ queryKey: ['viewer'] });
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'harmony.session.changed') sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [client]);

  useEffect(() => {
    const titles: Record<string, string> = {
      '/': 'Chương trình đào tạo',
      '/dang-nhap': 'Đăng nhập',
      '/tai-khoan': 'Tổng quan',
      '/app/overview': 'Tổng quan',
      '/app/classes': 'Lớp học',
      '/app/schedule': 'Lịch học',
      '/app/attendance': 'Điểm danh buổi học',
      '/app/progress': 'Hồ sơ tiến bộ',
      '/app/students': 'Học viên & Ghi danh',
      '/app/makeup': 'Trợ lý học bù',
      '/app/programs': 'Chương trình & Giáo trình',
      '/app/billing': 'Học phí & Phiếu thu',
      '/app/pending-funds': 'Tiền chờ xử lý',
      '/app/rooms': 'Phòng đàn & Thiết bị',
      '/app/tasks': 'Bảng việc cần xử lý',
      '/app/approvals': 'Trung tâm phê duyệt',
      '/app/accounts': 'Quản lý tài khoản',
      '/app/parameters': 'Cấu hình 12 tham số',
      '/app/audit': 'Nhật ký hệ thống',
      '/app/my-schedule': 'Lịch học của tôi',
      '/app/my-progress': 'Tiến bộ của tôi',
      '/app/my-billing': 'Học bù & Biên nhận',
    };
    document.title = `${titles[location.pathname] ?? 'Harmony'} · Harmony`;
    window.scrollTo(0, 0);
  }, [location.pathname]);

  function changeUser(next: User | null) {
    void client.cancelQueries({ queryKey: ['viewer'] });
    client.clear();
    client.setQueryData(['viewer'], next);
    try {
      localStorage.setItem('harmony.session.changed', String(Date.now()));
    } catch {
      /* private browsers */
    }
    setLogoutError(false);
    navigate(next ? '/app/overview' : '/', { replace: true });
  }

  async function logout() {
    setEnding(true);
    setLogoutError(false);
    try {
      await api.logout();
      changeUser(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) changeUser(null);
      else setLogoutError(true);
    } finally {
      setEnding(false);
    }
  }

  const protectedShell = (node: ReactNode) => {
    if (viewer.isPending) {
      return (
        <div style={{ padding: 48, maxWidth: 540, margin: '0 auto' }}>
          <NoticeBanner>Đang xác thực phiên làm việc...</NoticeBanner>
        </div>
      );
    }
    if (viewer.isError) {
      return (
        <div style={{ padding: 48, maxWidth: 540, margin: '0 auto' }}>
          <NoticeBanner tone="coral" onRetry={() => void viewer.refetch()}>
            Chưa kết nối được với máy chủ. Hãy thử lại.
          </NoticeBanner>
        </div>
      );
    }
    if (!user) return <Navigate to="/dang-nhap" replace />;

    return (
      <AppShell user={user} onLogout={() => void logout()} loggingOut={ending}>
        {logoutError && <NoticeBanner tone="coral">Chưa thể đăng xuất. Hãy thử lại.</NoticeBanner>}
        {node}
      </AppShell>
    );
  };

  return (
    <Routes>
      <Route path="/" element={<CataloguePage user={user} />} />
      <Route
        path="/dang-nhap"
        element={
          viewer.isPending ? (
            <div style={{ padding: 48, maxWidth: 480, margin: '0 auto' }}>
              <NoticeBanner>Đang kiểm tra tài khoản...</NoticeBanner>
            </div>
          ) : user ? (
            <Navigate to="/app/overview" replace />
          ) : (
            <LoginPage onLogin={changeUser} />
          )
        }
      />

      <Route path="/tai-khoan" element={protectedShell(user ? <DashboardPage user={user} /> : null)} />
      <Route path="/app/overview" element={protectedShell(user ? <DashboardPage user={user} /> : null)} />

      {/* Student Portal */}
      <Route
        path="/app/my-schedule"
        element={protectedShell(user && <RoleGate user={user} allowed={['STUDENT']}><StudentSchedulePage /></RoleGate>)}
      />
      <Route
        path="/app/my-progress"
        element={protectedShell(user && <RoleGate user={user} allowed={['STUDENT']}><StudentProgressPage /></RoleGate>)}
      />
      <Route
        path="/app/my-billing"
        element={protectedShell(user && <RoleGate user={user} allowed={['STUDENT']}><StudentBillingPage /></RoleGate>)}
      />

      {/* Staff, Teacher, Manager Operations */}
      <Route
        path="/app/classes"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><ClassesPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/schedule"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><SchedulePage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/attendance"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'TEACHER']}><AttendancePage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/progress"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><ProgressPage /></RoleGate>)}
      />
      <Route
        path="/app/students"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><StudentsPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/makeup"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><MakeupPage /></RoleGate>)}
      />
      <Route
        path="/app/programs"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><ProgramsPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/billing"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><BillingPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/pending-funds"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><PendingFundsPage /></RoleGate>)}
      />
      <Route
        path="/app/rooms"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><RoomsPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/tasks"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><TasksPage /></RoleGate>)}
      />
      <Route
        path="/app/approvals"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'TEACHER']}><ApprovalsPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/accounts"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><AccountsPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/parameters"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><ParametersPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/audit"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER']}><AuditLogsPage /></RoleGate>)}
      />

      <Route
        path="*"
        element={
          <div style={{ padding: 64, textAlign: 'center', display: 'grid', gap: 16, justifyItems: 'center' }}>
            <h1>Không tìm thấy trang</h1>
            <Link to="/" className="hm-btn hm-btn-primary">
              Về trang chương trình
            </Link>
          </div>
        }
      />
    </Routes>
  );
}
