import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Dropdown, Input, Modal, Popover } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type Role, type User } from '../api';
import { useToast } from '../components/ToastContext';
import {
  BellIcon,
  BookIcon,
  CalendarGridIcon,
  CalendarIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ClockIcon,
  GridIcon,
  HarmonyLogoMark,
  HistoryIcon,
  LayersIcon,
  LogOutIcon,
  MenuIcon,
  MusicNoteIcon,
  PinIcon,
  ReceiptIcon,
  RoomPianoIcon,
  SearchIcon,
  SlidersIcon,
  UserShieldIcon,
  UsersIcon,
  XIcon,
} from '../components/Icons';
import {
  formatDateTimeVi,
  formatDateVi,
  getInitials,
  NoticeBanner,
  roleNames,
  StatusPill,
  TableCardSkeleton,
  ThemeToggle,
  useConfirmAction,
} from '../components/UiPrimitives';

const TASK_TYPE_META: Record<string, { label: string; tone: 'brand' | 'peach' | 'coral' | 'mint' }> = {
  MAKEUP_EXPIRING_SOON: { label: 'Học bù', tone: 'brand' },
  PENDING_FUND_FOLLOWUP: { label: 'Tiền chờ', tone: 'peach' },
  CONSECUTIVE_ABSENCE: { label: 'Vắng liên tiếp', tone: 'coral' },
  SCHEDULE_CHANGE_NOTIFY: { label: 'Đổi lịch / Bảo trì', tone: 'mint' },
};

const TASK_STATUS_META: Record<string, { label: string; tone: 'peach' | 'cream' | 'mint' }> = {
  OPEN: { label: 'Mới', tone: 'peach' },
  IN_PROGRESS: { label: 'Đang xử lý', tone: 'cream' },
  RESOLVED: { label: 'Đã xong', tone: 'mint' },
};

interface NavEntry {
  to: string;
  label: string;
  mobileLabel: string;
  icon: ReactNode;
  roles: Role[];
  badgeKey?: 'pendingFunds' | 'approvals' | 'tasks';
}

interface NavGroup {
  title: string;
  items: NavEntry[];
}

interface DockItem {
  to: string;
  label: string;
  icon: ReactNode;
  isHome?: boolean;
  matchPrefixes?: string[];
}

const PIN_STORAGE_KEY = 'harmony.sidebarPinned';

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Tổng quan',
    items: [
      { to: '/app/overview', label: 'Trang chủ', mobileLabel: 'Trang chủ', icon: <GridIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER', 'STUDENT'] },
    ],
  },
  {
    title: 'Cổng học viên',
    items: [
      { to: '/app/my-schedule', label: 'Lịch học & Link lớp', mobileLabel: 'Lịch học', icon: <CalendarIcon />, roles: ['STUDENT'] },
      { to: '/app/my-progress', label: 'Hồ sơ tiến bộ', mobileLabel: 'Tiến bộ', icon: <MusicNoteIcon />, roles: ['STUDENT'] },
      { to: '/app/my-billing', label: 'Học bù & Biên nhận', mobileLabel: 'Biên nhận', icon: <ReceiptIcon />, roles: ['STUDENT'] },
    ],
  },
  {
    title: 'Học vụ',
    items: [
      { to: '/app/master-calendar', label: 'Lịch trung tâm', mobileLabel: 'Lịch', icon: <CalendarGridIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
      { to: '/app/classes', label: 'Lớp học', mobileLabel: 'Lớp học', icon: <BookIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
      { to: '/app/schedule', label: 'Lịch học', mobileLabel: 'Lịch học', icon: <CalendarIcon />, roles: ['TEACHER'] },
      { to: '/app/attendance', label: 'Điểm danh buổi học', mobileLabel: 'Điểm danh', icon: <CheckSquareIcon />, roles: ['MANAGER', 'TEACHER'] },
      { to: '/app/progress', label: 'Hồ sơ tiến bộ', mobileLabel: 'Tiến bộ', icon: <MusicNoteIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
      { to: '/app/students', label: 'Học viên & Ghi danh', mobileLabel: 'Học viên', icon: <UsersIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/makeup', label: 'Nghỉ & Trợ lý học bù', mobileLabel: 'Học bù', icon: <ClockIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/programs', label: 'Chương trình & Giáo trình', mobileLabel: 'Giáo trình', icon: <LayersIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
    ],
  },
  {
    title: 'Sổ sách',
    items: [
      { to: '/app/billing', label: 'Học phí & Phiếu thu', mobileLabel: 'Học phí', icon: <ReceiptIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/pending-funds', label: 'Tiền chờ xử lý', mobileLabel: 'Tiền chờ', icon: <ClockIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'], badgeKey: 'pendingFunds' },
    ],
  },
  {
    title: 'Cơ sở vật chất',
    items: [
      { to: '/app/rooms', label: 'Phòng đàn & Thiết bị', mobileLabel: 'Phòng đàn', icon: <RoomPianoIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      { to: '/app/tasks', label: 'Việc cần xử lý', mobileLabel: 'Việc', icon: <BellIcon size={18} />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'], badgeKey: 'tasks' },
      { to: '/app/approvals', label: 'Phê duyệt', mobileLabel: 'Phê duyệt', icon: <CheckSquareIcon />, roles: ['TEACHER'], badgeKey: 'approvals' },
      { to: '/app/accounts', label: 'Tài khoản', mobileLabel: 'Tài khoản', icon: <UserShieldIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/parameters', label: 'Tham số', mobileLabel: 'Tham số', icon: <SlidersIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/audit', label: 'Nhật ký', mobileLabel: 'Nhật ký', icon: <HistoryIcon />, roles: ['MANAGER'] },
    ],
  },
];

const DOCK_CONFIG: Record<Role, DockItem[]> = {
  MANAGER: [
    { to: '/app/master-calendar', label: 'Lịch trung tâm', icon: <CalendarGridIcon size={17} /> },
    { to: '/app/classes', label: 'Lớp học', icon: <BookIcon size={17} />, matchPrefixes: ['/app/classes'] },
    { to: '/app/overview', label: 'Trang chủ', icon: <GridIcon size={17} />, isHome: true, matchPrefixes: ['/app/overview', '/tai-khoan'] },
    { to: '/app/students', label: 'Học viên', icon: <UsersIcon size={17} />, matchPrefixes: ['/app/students'] },
    { to: '/app/tasks', label: 'Việc cần xử lý', icon: <BellIcon /> },
  ],
  ACADEMIC_STAFF: [
    { to: '/app/master-calendar', label: 'Lịch trung tâm', icon: <CalendarGridIcon size={17} /> },
    { to: '/app/classes', label: 'Lớp học', icon: <BookIcon size={17} />, matchPrefixes: ['/app/classes'] },
    { to: '/app/overview', label: 'Trang chủ', icon: <GridIcon size={17} />, isHome: true, matchPrefixes: ['/app/overview', '/tai-khoan'] },
    { to: '/app/students', label: 'Học viên', icon: <UsersIcon size={17} />, matchPrefixes: ['/app/students'] },
    { to: '/app/makeup', label: 'Học bù', icon: <ClockIcon size={17} /> },
  ],
  TEACHER: [
    { to: '/app/schedule', label: 'Lịch dạy', icon: <CalendarIcon size={17} /> },
    { to: '/app/classes', label: 'Lớp học', icon: <BookIcon size={17} />, matchPrefixes: ['/app/classes'] },
    { to: '/app/overview', label: 'Trang chủ', icon: <GridIcon size={17} />, isHome: true, matchPrefixes: ['/app/overview', '/tai-khoan'] },
    { to: '/app/attendance', label: 'Điểm danh', icon: <CheckSquareIcon size={17} /> },
    { to: '/app/progress', label: 'Tiến bộ', icon: <MusicNoteIcon size={17} /> },
  ],
  STUDENT: [
    { to: '/app/my-schedule', label: 'Lịch học', icon: <CalendarIcon size={17} /> },
    { to: '/app/overview', label: 'Trang chủ', icon: <GridIcon size={17} />, isHome: true, matchPrefixes: ['/app/overview', '/tai-khoan'] },
    { to: '/app/my-progress', label: 'Tiến bộ', icon: <MusicNoteIcon size={17} /> },
    { to: '/app/my-billing', label: 'Biên nhận', icon: <ReceiptIcon size={17} /> },
  ],
};

function readInitialPin(): boolean {
  try {
    return localStorage.getItem(PIN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function AppShell({
  user,
  onLogout,
  loggingOut,
  children,
}: {
  user: User;
  onLogout: () => void;
  loggingOut: boolean;
  children: ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirmAction = useConfirmAction();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(readInitialPin);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Record<string, unknown> | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');

  const pwMutation = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword }),
    onSuccess: (res) => {
      setPwOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwError('');
      qc.setQueryData<User | null>(['viewer'], (prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      void qc.invalidateQueries({ queryKey: ['viewer'] });
      toast({ message: 'Đổi mật khẩu thành công.', description: res.message });
    },
    onError: (err) => {
      setPwError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể đổi mật khẩu lúc này.');
    },
  });

  function submitPasswordChange() {
    setPwError('');
    if (!currentPassword) {
      setPwError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('Mật khẩu mới cần tối thiểu 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Mật khẩu xác nhận chưa trùng khớp.');
      return;
    }
    pwMutation.mutate();
  }

  const usesUnifiedNav = user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF';
  const sidebarFixed = usesUnifiedNav || sidebarPinned;
  const isSidebarExpanded = sidebarFixed || sidebarHovered || sidebarFocused;
  const dockHidden = (!usesUnifiedNav && isSidebarExpanded) || drawerOpen;

  const summary = useQuery({
    queryKey: ['dashboard-summary', user.id],
    queryFn: ({ signal }) => api.dashboardSummary(signal),
  });

  const notifTasksQuery = useQuery({
    queryKey: ['tasks'],
    queryFn: () => api.tasks(),
    enabled: user.role !== 'STUDENT' && notifOpen,
  });

  const searchResults = useQuery({
    queryKey: ['quick-search', searchTerm],
    queryFn: () => api.quickSearch(searchTerm),
    enabled: searchOpen && searchTerm.trim().length >= 2,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  function togglePinSidebar() {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PIN_STORAGE_KEY, String(next));
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  }

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => i.roles.includes(user.role)),
      })).filter((g) => g.items.length > 0),
    [user.role],
  );

  const flatItems = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);

  const breadcrumbTrail = useMemo((): { parent?: string; parentTo?: string; current: string } => {
    const p = location.pathname;
    if (p.startsWith('/app/classes/')) return { parent: 'Lớp học', parentTo: '/app/classes', current: 'Chi tiết lớp học' };
    if (p.startsWith('/app/students/')) return { parent: 'Học viên & Ghi danh', parentTo: '/app/students', current: 'Hồ sơ học viên' };
    if (p.startsWith('/app/teachers/')) return { parent: 'Tài khoản', parentTo: '/app/accounts', current: 'Hồ sơ giảng viên' };
    if (p.startsWith('/app/rooms/')) return { parent: 'Phòng đàn & Thiết bị', parentTo: '/app/rooms', current: 'Chi tiết phòng đàn' };
    const matched = flatItems.find((i) => i.to === p) ?? (p === '/tai-khoan' ? flatItems[0] : flatItems[0]);
    return { current: matched?.label ?? 'Trang chủ' };
  }, [flatItems, location.pathname]);

  const dockItems = useMemo(() => DOCK_CONFIG[user.role] ?? [], [user.role]);

  const mobileTabs = useMemo(() => {
    const mobileTabRoutes: Record<Role, string[]> = {
      MANAGER: ['/app/master-calendar', '/app/classes', '/app/overview', '/app/students', '/app/tasks'],
      ACADEMIC_STAFF: ['/app/master-calendar', '/app/classes', '/app/overview', '/app/students', '/app/makeup'],
      TEACHER: ['/app/schedule', '/app/classes', '/app/overview', '/app/attendance', '/app/progress'],
      STUDENT: ['/app/my-schedule', '/app/overview', '/app/my-progress', '/app/my-billing'],
    };
    const mapped = (mobileTabRoutes[user.role] ?? [])
      .map((route) => flatItems.find((item) => item.to === route))
      .filter((item): item is NavEntry => Boolean(item));
    return mapped.length > 0 ? mapped : flatItems.slice(0, 4);
  }, [flatItems, user.role]);

  const searchCopy = useMemo(() => {
    if (user.role === 'STUDENT') {
      return {
        trigger: 'Tìm lớp của tôi…',
        title: 'Tìm nhanh lớp học của tôi',
        placeholder: 'Nhập tên lớp học của bạn (tối thiểu 2 ký tự)…',
        hint: 'Gợi ý: thử tìm Piano hoặc Thanh nhạc.',
      };
    }
    if (user.role === 'TEACHER') {
      return {
        trigger: 'Tìm lớp dạy, chương trình…',
        title: 'Tìm nhanh lớp dạy & chương trình',
        placeholder: 'Nhập tên lớp, mã lớp (K12) hoặc bộ môn…',
        hint: 'Gợi ý: thử tìm Piano, Thanh nhạc hoặc K12.',
      };
    }
    return {
      trigger: 'Tìm học viên, lớp học…',
      title: 'Tìm kiếm nhanh trong trung tâm',
      placeholder: 'Nhập tối thiểu 2 ký tự: tên học viên, mã lớp (K12), bộ môn…',
      hint: 'Gợi ý: thử tìm Piano, K12 hoặc Minh An.',
    };
  }, [user.role]);

  const badgeCount = (key?: NavEntry['badgeKey']): number => {
    if (!key || !summary.data?.kpis) return 0;
    if (key === 'pendingFunds') return summary.data.kpis.pendingFundsCount ?? 0;
    if (key === 'approvals') return user.role === 'TEACHER' ? 0 : (summary.data.kpis.pendingApprovalsCount ?? 0);
    if (key === 'tasks') {
      return (summary.data.kpis.openTasksCount ?? 0) + (usesUnifiedNav ? summary.data.kpis.pendingApprovalsCount ?? 0 : 0);
    }
    return 0;
  };

  const bellAlertCount =
    user.role === 'STUDENT'
      ? (summary.data?.kpis?.pendingMakeupCount ?? 0)
      : (summary.data?.kpis?.openTasksCount ?? 0);

  const activeNotifTasks = useMemo(
    () => (notifTasksQuery.data ?? []).filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS'),
    [notifTasksQuery.data],
  );

  const isNavEntryActive = (entry: NavEntry) =>
    location.pathname === entry.to ||
    location.pathname.startsWith(`${entry.to}/`) ||
    (location.pathname === '/tai-khoan' && entry.to === '/app/overview') ||
    (location.pathname.startsWith('/app/teachers/') && entry.to === '/app/accounts');

  const renderNavContent = (inDrawer = false) => {
    const collapsed = !inDrawer && !isSidebarExpanded;
    return (
      <>
        <div className={inDrawer ? 'hm-drawer-head' : 'hm-sidebar-head'}>
          <Link to="/app/overview" className="hm-brand" aria-label="Harmony Trang chủ">
            <HarmonyLogoMark size={38} />
            <div className="hm-brand-text">
              <strong>Harmony</strong>
              <small>Trung tâm đào tạo âm nhạc</small>
            </div>
          </Link>
          {inDrawer ? (
            <button
              type="button"
              className="hm-drawer-close"
              aria-label="Đóng menu điều hướng"
              onClick={() => setDrawerOpen(false)}
            >
              <XIcon size={18} />
            </button>
          ) : !usesUnifiedNav && (
            <button
              type="button"
              className={`hm-pin-btn ${sidebarPinned ? 'active' : ''}`}
              aria-pressed={sidebarPinned}
              aria-label={sidebarPinned ? 'Bỏ ghim thanh điều hướng' : 'Ghim thanh điều hướng'}
              title={sidebarPinned ? 'Bỏ ghim (tự thu gọn)' : 'Ghim thanh điều hướng'}
              onClick={togglePinSidebar}
            >
              <PinIcon size={15} />
            </button>
          )}
        </div>

        <nav className="hm-nav-groups" aria-label="Điều hướng phân hệ">
          {visibleGroups.map((group) => (
            <div key={group.title} className="hm-nav-group">
              {group.title !== 'Tổng quan' && (
                <div className="hm-nav-group-label" aria-hidden={collapsed}>
                  {group.title}
                </div>
              )}
              <div className="hm-nav-list">
                {group.items.map((item) => {
                  const isActive = isNavEntryActive(item);
                  const count = badgeCount(item.badgeKey);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={collapsed ? item.label : undefined}
                      className={`hm-nav-item ${isActive ? 'active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <span className="hm-nav-item-main">
                        <span className="hm-nav-icon-wrap">
                          {item.icon}
                          {collapsed && count > 0 && <span className="hm-nav-badge-dot" />}
                        </span>
                        <span className="hm-nav-label">{item.label}</span>
                      </span>
                      {!collapsed && count > 0 && <span className="hm-nav-badge">{count}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="hm-sidebar-foot" title={collapsed ? `Không gian ${roleNames[user.role]?.toLowerCase()}` : undefined}>
          <UserShieldIcon size={18} />
          <div className="hm-sidebar-foot-text">
            <strong>Không gian {roleNames[user.role]?.toLowerCase()}</strong>
            <span>Vai trò: {roleNames[user.role]}</span>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className={`hm-shell ${sidebarFixed ? 'sidebar-pinned' : 'rail-mode'}${usesUnifiedNav ? ' hm-unified-navigation' : ''}`}>
      <a href="#main" className="hm-skip-link">
        Bỏ qua tới nội dung chính
      </a>

      <div
        className="hm-sidebar-anchor"
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        onFocus={() => setSidebarFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setSidebarFocused(false);
          }
        }}
      >
        <aside
          aria-label="Thanh điều hướng trái"
          className={`hm-sidebar ${isSidebarExpanded ? 'is-expanded' : 'is-collapsed'} ${
            !sidebarFixed && isSidebarExpanded ? 'is-hover-overlay' : ''
          }`}
        >
          {renderNavContent(false)}
        </aside>
      </div>

      {drawerOpen && (
        <div className="hm-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div
            className="hm-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent(true)}
          </div>
        </div>
      )}

      <div className="hm-main-col">
        <header className="hm-topbar">
          <div className="hm-topbar-left">
            <button
              type="button"
              className="hm-mobile-menu-btn"
              aria-label="Mở menu điều hướng"
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </button>
            <div className="hm-breadcrumb">
              <Link to="/" style={{ color: 'inherit' }}>
                Trung tâm âm nhạc
              </Link>
              <span>/</span>
              {breadcrumbTrail.parent && breadcrumbTrail.parentTo && (
                <>
                  <Link to={breadcrumbTrail.parentTo} style={{ color: 'inherit' }}>
                    {breadcrumbTrail.parent}
                  </Link>
                  <span>/</span>
                </>
              )}
              <strong>{breadcrumbTrail.current}</strong>
            </div>
          </div>

          <div className="hm-topbar-right">
            <button type="button" className="hm-search-trigger" onClick={() => setSearchOpen(true)}>
              <span className="hm-search-trigger-left">
                <SearchIcon />
                <span className="hm-search-trigger-text">{searchCopy.trigger}</span>
              </span>
              <span className="hm-kbd">⌘ K</span>
            </button>

            <ThemeToggle compact />

            {usesUnifiedNav ? (
              <Link to="/app/tasks" className="hm-icon-btn" aria-label="Việc cần xử lý">
                <BellIcon />
                {badgeCount('tasks') > 0 && <span className="hm-dot-alert" />}
              </Link>
            ) : (
            <Popover
              trigger="click"
              placement="bottomRight"
              arrow={false}
              open={notifOpen}
              onOpenChange={setNotifOpen}
              overlayClassName="hm-notif-popover"
              content={
                <div className="hm-notif-panel">
                  <div className="hm-notif-head">
                    <strong>{user.role === 'STUDENT' ? 'Thông báo học tập' : 'Thông báo & Việc cần xử lý'}</strong>
                    {bellAlertCount > 0 && <StatusPill tone="peach">{bellAlertCount} việc</StatusPill>}
                  </div>

                  {user.role === 'STUDENT' ? (
                    <div className="hm-notif-empty">
                      {(summary.data?.kpis?.pendingMakeupCount ?? 0) > 0 ? (
                        <>
                          <span>
                            Bạn hiện có <strong>{summary.data?.kpis?.pendingMakeupCount}</strong> quyền học bù chưa xếp lịch.
                          </span>
                          <button
                            type="button"
                            className="hm-btn-link"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate('/app/my-billing');
                            }}
                          >
                            Xem chi tiết quyền học bù →
                          </button>
                        </>
                      ) : (
                        <span>Hiện không có thông báo mới.</span>
                      )}
                    </div>
                  ) : notifTasksQuery.isPending ? (
                    <div style={{ padding: '12px 16px' }}>
                      <TableCardSkeleton rows={3} />
                    </div>
                  ) : notifTasksQuery.isError ? (
                    <div className="hm-notif-empty">
                      <span>Chưa tải được danh sách việc cần xử lý.</span>
                      <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => void notifTasksQuery.refetch()}>
                        Thử lại
                      </button>
                    </div>
                  ) : activeNotifTasks.length === 0 ? (
                    <div className="hm-notif-empty">
                      <span>Hiện không có việc cần xử lý.</span>
                    </div>
                  ) : (
                    <div className="hm-notif-list">
                      {activeNotifTasks.slice(0, 6).map((task) => {
                        const typeMeta = TASK_TYPE_META[String(task.taskType)] ?? { label: 'Nhắc việc', tone: 'brand' as const };
                        const statusMeta = TASK_STATUS_META[String(task.status)] ?? TASK_STATUS_META.OPEN;
                        return (
                          <button
                            key={String(task.id)}
                            type="button"
                            className="hm-notif-item"
                            onClick={() => {
                              setNotifOpen(false);
                              setSelectedTask(task);
                            }}
                          >
                            <div className="hm-notif-item-top">
                              <StatusPill tone={typeMeta.tone}>{typeMeta.label}</StatusPill>
                              <span className="hm-notif-item-meta">
                                {statusMeta.label}
                                {task.dueAt ? ` · Hạn ${formatDateVi(String(task.dueAt))}` : ''}
                              </span>
                            </div>
                            <span className="hm-notif-item-title">{String(task.title)}</span>
                            <span className="hm-notif-item-sub">
                              {task.studentName ? `${String(task.studentName)} · ` : ''}
                              {String(task.description ?? '')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="hm-notif-foot">
                    <button
                      type="button"
                      className="hm-btn hm-btn-primary hm-btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setNotifOpen(false);
                        navigate(user.role === 'STUDENT' ? '/app/my-billing' : '/app/tasks');
                      }}
                    >
                      {user.role === 'STUDENT' ? 'Xem Học bù & Biên nhận' : 'Hiển thị tất cả thông báo'}
                    </button>
                  </div>
                </div>
              }
            >
              <button
                type="button"
                className="hm-icon-btn"
                aria-label="Thông báo & Việc cần xử lý"
                aria-expanded={notifOpen}
              >
                <BellIcon />
                {bellAlertCount > 0 && <span className="hm-dot-alert" />}
              </button>
            </Popover>
            )}

            <span className="hm-user-divider" />

            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'catalogue',
                    label: 'Xem trang giới thiệu Harmony',
                    onClick: () => navigate('/'),
                  },
                  {
                    key: 'change-password',
                    label: 'Đổi mật khẩu',
                    onClick: () => {
                      setPwError('');
                      setPwOpen(true);
                    },
                  },
                  { type: 'divider' },
                  {
                    key: 'logout',
                    icon: <LogOutIcon size={15} />,
                    label: loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất',
                    danger: true,
                    onClick: () =>
                      confirmAction({
                        title: 'Đăng xuất khỏi Harmony?',
                        description: `Bạn đang đăng nhập bằng tài khoản ${user.name} (${user.email}). Bạn có muốn kết thúc phiên làm việc hiện tại?`,
                        confirmText: 'Đăng xuất',
                        danger: true,
                        onConfirm: onLogout,
                      }),
                  },
                ],
              }}
            >
              <button type="button" className="hm-user-trigger">
                <span className="hm-avatar">{getInitials(user.name)}</span>
                <span className="hm-user-meta">
                  <strong>{user.name}</strong>
                  <small>{roleNames[user.role]} trung tâm</small>
                </span>
                <ChevronDownIcon />
              </button>
            </Dropdown>
          </div>
        </header>

        <main id="main" className="hm-content" tabIndex={-1}>
          {user.mustChangePassword && (
            <NoticeBanner
              tone="peach"
              action={
                <button
                  type="button"
                  className="hm-btn hm-btn-secondary hm-btn-sm"
                  onClick={() => {
                    setPwError('');
                    setPwOpen(true);
                  }}
                >
                  Đổi mật khẩu ngay
                </button>
              }
            >
              Tài khoản đang sử dụng mật khẩu tạm thời. Vui lòng đổi sang mật khẩu riêng để bảo đảm an toàn truy cập.
            </NoticeBanner>
          )}
          {children}
        </main>
      </div>

      {/* Floating Bottom Center Dock (shown when left rail is collapsed) */}
      <nav
        className={`hm-floating-dock ${dockHidden ? 'is-hidden' : ''}`}
        aria-label="Thanh truy cập nhanh phía dưới"
        aria-hidden={dockHidden}
      >
        {dockItems.map((item) => {
          const isActive = item.matchPrefixes
            ? item.matchPrefixes.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))
            : location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              tabIndex={dockHidden ? -1 : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`hm-dock-item ${item.isHome ? 'is-home' : ''} ${isActive ? 'active' : ''}`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <nav className="hm-mobile-bottom-nav" aria-label="Điều hướng nhanh di động">
        {mobileTabs.map((tab) => {
          const isActive = isNavEntryActive(tab);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={isActive ? 'page' : undefined}
              className={`hm-bottom-tab ${isActive ? 'active' : ''}`}
            >
              {tab.icon}
              <span>{tab.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>

      <Modal
        open={searchOpen}
        onCancel={() => setSearchOpen(false)}
        footer={null}
        title={searchCopy.title}
        width={540}
      >
        <div className="hm-search-modal-stack">
          <input
            autoFocus
            aria-label={searchCopy.title}
            className="hm-input"
            placeholder={searchCopy.placeholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm.trim().length < 2 ? (
            <p className="hm-search-hint">{searchCopy.hint}</p>
          ) : searchResults.isPending ? (
            <TableCardSkeleton rows={3} />
          ) : (searchResults.data ?? []).length === 0 ? (
            <p className="hm-search-hint">Không tìm thấy kết quả phù hợp.</p>
          ) : (
            <div className="hm-search-results">
              {(searchResults.data ?? []).map((r, i) => (
                <button
                  key={`${r.route}-${i}`}
                  type="button"
                  className="hm-session-row hm-search-result-row"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchTerm('');
                    navigate(r.route);
                  }}
                >
                  <span className="hm-pill tone-brand">{r.type}</span>
                  <div className="hm-search-result-meta">
                    <strong>{r.title}</strong>
                    <span>{r.subtitle}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(selectedTask)}
        onCancel={() => setSelectedTask(null)}
        footer={null}
        title="Chi tiết việc cần xử lý"
        width={520}
      >
        {selectedTask && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 4 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <StatusPill tone={(TASK_TYPE_META[String(selectedTask.taskType)] ?? { tone: 'brand' as const }).tone}>
                {(TASK_TYPE_META[String(selectedTask.taskType)] ?? { label: 'Nhắc việc' }).label}
              </StatusPill>
              <StatusPill tone={(TASK_STATUS_META[String(selectedTask.status)] ?? TASK_STATUS_META.OPEN).tone}>
                {(TASK_STATUS_META[String(selectedTask.status)] ?? TASK_STATUS_META.OPEN).label}
              </StatusPill>
              {Boolean(selectedTask.referenceCode) && (
                <span style={{ fontSize: 12, color: 'var(--ink-3)', fontWeight: 600 }}>
                  Mã tham chiếu: {String(selectedTask.referenceCode)}
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 16, color: 'var(--ink-1)' }}>{String(selectedTask.title)}</strong>
              <p style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.5, margin: 0 }}>
                {String(selectedTask.description ?? '')}
              </p>
            </div>

            <div className="hm-task-detail-grid">
              <div>
                <span>Học viên</span>
                <strong>
                  {selectedTask.studentName
                    ? `${String(selectedTask.studentName)}${selectedTask.studentCode ? ` (${String(selectedTask.studentCode)})` : ''}`
                    : 'Không gắn học viên'}
                </strong>
              </div>
              <div>
                <span>SĐT liên hệ</span>
                <strong className="tabular">{String(selectedTask.contactPhone ?? '—')}</strong>
              </div>
              <div>
                <span>Phụ trách</span>
                <strong>{String(selectedTask.assignedStaffName ?? '—')}</strong>
              </div>
              <div>
                <span>Hạn xử lý</span>
                <strong className="tabular">
                  {selectedTask.dueAt ? formatDateTimeVi(String(selectedTask.dueAt)) : 'Chưa đặt hạn'}
                </strong>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span>Kết quả liên hệ gần nhất</span>
                <strong>{String(selectedTask.latestContactResult ?? 'Chưa ghi nhận')}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="hm-btn hm-btn-secondary" onClick={() => setSelectedTask(null)}>
                Đóng
              </button>
              <button
                type="button"
                className="hm-btn hm-btn-primary"
                onClick={() => {
                  setSelectedTask(null);
                  navigate('/app/tasks');
                }}
              >
                Mở bảng việc cần xử lý
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={pwOpen}
        onCancel={() => {
          setPwOpen(false);
          setPwError('');
        }}
        footer={null}
        title="Đổi mật khẩu tài khoản"
        width={440}
      >
        <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
          <div style={{ fontSize: 13, color: 'var(--ink-3)' }}>
            Tài khoản: <strong>{user.email}</strong>
          </div>
          <div>
            <label htmlFor="pw-current" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Mật khẩu hiện tại *
            </label>
            <Input.Password
              id="pw-current"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Nhập mật khẩu đang dùng"
            />
          </div>
          <div>
            <label htmlFor="pw-next" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Mật khẩu mới (tối thiểu 8 ký tự) *
            </label>
            <Input.Password
              id="pw-next"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nhập mật khẩu mới"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Xác nhận mật khẩu mới *
            </label>
            <Input.Password
              id="pw-confirm"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
            />
          </div>
          {pwError && <NoticeBanner tone="coral">{pwError}</NoticeBanner>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <Button onClick={() => setPwOpen(false)}>Đóng</Button>
            <Button type="primary" loading={pwMutation.isPending} onClick={submitPasswordChange}>
              Lưu mật khẩu mới
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
