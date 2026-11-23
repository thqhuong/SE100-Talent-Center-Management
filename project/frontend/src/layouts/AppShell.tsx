import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Dropdown, Modal } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, type Role, type User } from '../api';
import {
  BellIcon,
  BookIcon,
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
  ReceiptIcon,
  RoomPianoIcon,
  SearchIcon,
  SlidersIcon,
  UserShieldIcon,
  UsersIcon,
  XIcon,
} from '../components/Icons';
import { getInitials, roleNames, TableCardSkeleton } from '../components/UiPrimitives';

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

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Tổng quan',
    items: [
      { to: '/app/overview', label: 'Tổng quan', mobileLabel: 'Tổng quan', icon: <GridIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER', 'STUDENT'] },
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
      { to: '/app/classes', label: 'Lớp học', mobileLabel: 'Lớp học', icon: <BookIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
      { to: '/app/schedule', label: 'Lịch học', mobileLabel: 'Lịch học', icon: <CalendarIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'] },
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
      { to: '/app/tasks', label: 'Bảng việc cần xử lý', mobileLabel: 'Bảng việc', icon: <BellIcon size={18} />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'], badgeKey: 'tasks' },
      { to: '/app/approvals', label: 'Phê duyệt', mobileLabel: 'Phê duyệt', icon: <CheckSquareIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'], badgeKey: 'approvals' },
      { to: '/app/accounts', label: 'Tài khoản', mobileLabel: 'Tài khoản', icon: <UserShieldIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/parameters', label: 'Tham số', mobileLabel: 'Tham số', icon: <SlidersIcon />, roles: ['MANAGER', 'ACADEMIC_STAFF'] },
      { to: '/app/audit', label: 'Nhật ký', mobileLabel: 'Nhật ký', icon: <HistoryIcon />, roles: ['MANAGER'] },
    ],
  },
];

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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const summary = useQuery({
    queryKey: ['dashboard-summary', user.id],
    queryFn: ({ signal }) => api.dashboardSummary(signal),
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

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => i.roles.includes(user.role)),
      })).filter((g) => g.items.length > 0),
    [user.role],
  );

  const flatItems = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);
  const activeItem =
    flatItems.find((i) => location.pathname === i.to) ??
    (location.pathname === '/tai-khoan' ? flatItems[0] : flatItems[0]);

  const mobileTabs = useMemo(() => {
    const mobileTabRoutes: Record<Role, string[]> = {
      MANAGER: ['/app/overview', '/app/schedule', '/app/approvals', '/app/rooms'],
      ACADEMIC_STAFF: ['/app/overview', '/app/students', '/app/schedule', '/app/makeup'],
      TEACHER: ['/app/overview', '/app/attendance', '/app/progress', '/app/schedule'],
      STUDENT: ['/app/overview', '/app/my-schedule', '/app/my-progress', '/app/my-billing'],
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
    if (key === 'approvals') return summary.data.kpis.pendingApprovalsCount ?? 0;
    if (key === 'tasks') return summary.data.kpis.openTasksCount ?? 0;
    return 0;
  };

  const totalAlertCount = summary.data?.kpis?.totalActionItemsCount ?? 0;

  const renderNavContent = (inDrawer = false) => (
    <>
      <div className={inDrawer ? 'hm-drawer-head' : undefined}>
        <Link to="/app/overview" className="hm-brand" aria-label="Harmony Tổng quan">
          <HarmonyLogoMark size={38} />
          <div>
            <strong>Harmony</strong>
            <small>Trung tâm đào tạo âm nhạc</small>
          </div>
        </Link>
        {inDrawer && (
          <button
            type="button"
            className="hm-drawer-close"
            aria-label="Đóng menu điều hướng"
            onClick={() => setDrawerOpen(false)}
          >
            <XIcon size={18} />
          </button>
        )}
      </div>

      <nav className="hm-nav-groups" aria-label="Điều hướng phân hệ">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            {group.title !== 'Tổng quan' && <div className="hm-nav-group-label">{group.title}</div>}
            <div className="hm-nav-list">
              {group.items.map((item) => {
                const isActive =
                  location.pathname === item.to ||
                  (location.pathname === '/tai-khoan' && item.to === '/app/overview');
                const count = badgeCount(item.badgeKey);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`hm-nav-item ${isActive ? 'active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="hm-nav-item-main">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {count > 0 && <span className="hm-nav-badge">{count}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="hm-sidebar-foot">
        <UserShieldIcon size={18} />
        <div>
          <strong>Không gian {roleNames[user.role]?.toLowerCase()}</strong>
          <span>Vai trò: {roleNames[user.role]}</span>
        </div>
      </div>
    </>
  );

  return (
    <div className="hm-shell">
      <a href="#main" className="hm-skip-link">
        Bỏ qua tới nội dung chính
      </a>

      <aside className="hm-sidebar">{renderNavContent(false)}</aside>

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
              <strong>{activeItem?.label ?? 'Tổng quan'}</strong>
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

            <button
              type="button"
              className="hm-icon-btn"
              aria-label="Bảng việc cần xử lý"
              onClick={() =>
                navigate(user.role === 'STUDENT' ? '/app/my-billing' : '/app/tasks')
              }
            >
              <BellIcon />
              {totalAlertCount > 0 && <span className="hm-dot-alert" />}
            </button>

            <span className="hm-user-divider" />

            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'catalogue',
                    label: 'Xem Cổng Chương trình công khai',
                    onClick: () => navigate('/'),
                  },
                  { type: 'divider' },
                  {
                    key: 'logout',
                    icon: <LogOutIcon size={15} />,
                    label: loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất',
                    danger: true,
                    onClick: onLogout,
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
          {children}
        </main>
      </div>

      <nav className="hm-mobile-bottom-nav" aria-label="Điều hướng nhanh di động">
        {mobileTabs.map((tab) => {
          const isActive =
            location.pathname === tab.to ||
            (location.pathname === '/tai-khoan' && tab.to === '/app/overview');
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
    </div>
  );
}
