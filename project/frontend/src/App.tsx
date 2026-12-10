import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Role, type User } from './api';
import { AppBootSkeleton, NoticeBanner } from './components/UiPrimitives';
import AppShell from './layouts/AppShell';
import CataloguePage from './pages/CataloguePage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import { ClassesPage, SchedulePage } from './pages/ClassesSchedulePages';
import { BillingPage, PendingFundsPage, StudentsPage } from './pages/StudentsBillingPages';
import { ProgramsPage, RoomsPage } from './pages/ProgramsRoomsPages';
import { AttendancePage, MakeupPage, ProgressPage } from './pages/TeachingMakeupPages';
import { AccountsPage, ApprovalsPage, AuditLogsPage, ParametersPage, TasksPage, WorkQueuePage } from './pages/GovernancePages';
import { ClassDetailPage, RoomDetailPage, StudentDetailPage, TeacherDetailPage } from './pages/DetailPages';
import MasterCalendarPage from './pages/MasterCalendarPage';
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
  const approvalParams = new URLSearchParams(location.search);
  approvalParams.set('tab', approvalParams.get('approval') === 'history' ? 'history' : 'approvals');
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
      '/': 'Phần mềm quản lý trung tâm âm nhạc',
      '/dang-nhap': 'Đăng nhập',
      '/tai-khoan': 'Tổng quan',
      '/app/overview': 'Trang chủ',
      '/app/master-calendar': 'Lịch trung tâm',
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
    const resolvedTitle =
      titles[location.pathname] ??
      (location.pathname.startsWith('/app/classes/')
        ? 'Chi tiết lớp học'
        : location.pathname.startsWith('/app/students/')
          ? 'Hồ sơ học viên'
          : location.pathname.startsWith('/app/teachers/')
            ? 'Hồ sơ giảng viên'
            : location.pathname.startsWith('/app/rooms/')
              ? 'Chi tiết phòng đàn'
              : 'Harmony');
    document.title = `${resolvedTitle} · Harmony`;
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
      return <AppBootSkeleton />;
    }
    if (viewer.isError) {
      return (
        <div style={{ padding: 48, maxWidth: 540, margin: '0 auto' }}>
          <NoticeBanner tone="coral" onRetry={() => void viewer.refetch()}>
            Không thể tải hệ thống lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.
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
            <AppBootSkeleton />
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
        path="/app/master-calendar"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><MasterCalendarPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/classes"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><ClassesPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/classes/:id"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER', 'STUDENT']}><ClassDetailPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/students/:id"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><StudentDetailPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/teachers/:id"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><TeacherDetailPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/rooms/:id"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}><RoomDetailPage user={user} /></RoleGate>)}
      />
      <Route
        path="/app/schedule"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}>{user.role === 'TEACHER' ? <SchedulePage user={user} /> : (
          <Navigate replace to={{ pathname: '/app/master-calendar', search: location.search, hash: location.hash }} />
        )}</RoleGate>)}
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
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF']}><StudentsPage /></RoleGate>)}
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
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}>{user.role === 'TEACHER' ? <TasksPage /> : <WorkQueuePage user={user} />}</RoleGate>)}
      />
      <Route
        path="/app/approvals"
        element={protectedShell(user && <RoleGate user={user} allowed={['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']}>{user.role === 'TEACHER' ? <ApprovalsPage user={user} /> : (
          <Navigate replace to={{ pathname: '/app/tasks', search: `?${approvalParams.toString()}`, hash: location.hash }} />
        )}</RoleGate>)}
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
          <main className="hm-not-found">
            <h1>Không tìm thấy trang</h1>
            <Link to="/" className="hm-btn hm-btn-primary">
              Về trang giới thiệu
            </Link>
          </main>
        }
      />
    </Routes>
  );
}
