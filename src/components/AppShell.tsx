import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Bell,
  Bot,
  CalendarDays,
  Clapperboard,
  MessageCircle,
  ChevronDown,
  Clock,
  CreditCard,
  FileBarChart,
  Flame,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  SearchCheck,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { BilingualPillToggle } from './BilingualPillToggle';
import { BrandLogo } from './Logo';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiFetch } from '../lib/apiClient';

interface NavGroup {
  id: string;
  labelRw: string;
  labelEn: string;
  items: Array<{
    to: string;
    labelRw: string;
    labelEn: string;
    icon: typeof LayoutDashboard;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    labelRw: 'Incamake',
    labelEn: 'Overview',
    items: [
      {
        to: '/channels/analyzer',
        labelRw: 'Isesengura rya Shene',
        labelEn: 'AI Channel Analysis',
        icon: Activity,
      },
      { to: '/how-to-use', labelRw: 'Uko Wakoresha', labelEn: 'How to Use', icon: BookOpen },
      { to: '/dashboard', labelRw: 'Ahabanza', labelEn: 'Dashboard', icon: LayoutDashboard },
      { to: '/channels', labelRw: 'Shene Zanjye', labelEn: 'My Channels', icon: Tv },
    ],
  },
  {
    id: 'protection',
    labelRw: 'Kurinda Shene',
    labelEn: 'Channel Protection',
    items: [
      {
        to: '/reused-content',
        labelRw: 'Amashusho Yasubiwemo',
        labelEn: 'Reused Content',
        icon: ShieldAlert,
      },
      {
        to: '/copyright-center',
        labelRw: 'Ikigo cya Copyright',
        labelEn: 'Copyright Center',
        icon: ShieldCheck,
      },
    ],
  },
  {
    id: 'growth',
    labelRw: 'Iterambere & SEO',
    labelEn: 'Growth & SEO',
    items: [
      {
        to: '/growth-optimizer',
        labelRw: 'Kuzamura Shene',
        labelEn: 'Growth Optimizer',
        icon: TrendingUp,
      },
      { to: '/upload-time', labelRw: 'Igihe cyo Gushyiraho', labelEn: 'Upload Timing', icon: Clock },
      { to: '/seo-studio', labelRw: 'Sitidiyo ya SEO', labelEn: 'SEO Studio', icon: SearchCheck },
      {
        to: '/thumbnail-studio',
        labelRw: 'Sitidiyo ya Thumbnail',
        labelEn: 'Thumbnail Studio',
        icon: ImageIcon,
      },
    ],
  },
  {
    id: 'strategy',
    labelRw: 'Igenamigambi & Raporo',
    labelEn: 'Strategy & Reports',
    items: [
      { to: '/trends', labelRw: 'Ibigezweho', labelEn: 'Trends & News', icon: Flame },
      { to: '/competitors', labelRw: 'Abo Muhanganye', labelEn: 'Competitors', icon: Users },
      {
        to: '/content-planner',
        labelRw: 'Gahunda y’Ibikorwa',
        labelEn: 'Content Planner',
        icon: CalendarDays,
      },
      { to: '/creator-workspace', labelRw: 'Aho Utegura Video', labelEn: 'Creator Workspace', icon: Clapperboard },
      { to: '/ai-assistant', labelRw: 'Umufasha wa AI', labelEn: 'AI Assistant', icon: Bot },
      { to: '/community-studio', labelRw: 'Abareba & Ibitekerezo', labelEn: 'Audience & Comments', icon: MessageCircle },
      { to: '/reports', labelRw: 'Raporo', labelEn: 'Reports', icon: FileBarChart },
    ],
  },
  {
    id: 'admin',
    labelRw: 'Ubuyobozi',
    labelEn: 'Administration',
    items: [
      { to: '/admin', labelRw: 'Admin Dashboard', labelEn: 'Admin Dashboard', icon: LayoutDashboard },
      { to: '/admin/whatsapp', labelRw: 'WhatsApp Business', labelEn: 'WhatsApp Business', icon: MessageCircle },
    ],
  },
  {
    id: 'account',
    labelRw: 'Konti & Kwishyura',
    labelEn: 'Account & Billing',
    items: [
      {
        to: '/billing',
        labelRw: 'Kwishyura & Ifatabuguzi',
        labelEn: 'Billing & Plan',
        icon: CreditCard,
      },
      { to: '/notifications', labelRw: 'Amakuru & Imenyesha', labelEn: 'Notifications', icon: Bell },
      { to: '/settings', labelRw: 'Igenamiterere', labelEn: 'Settings', icon: Settings },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeGroupId =
    NAV_GROUPS.find((g) => g.items.some((item) => item.to === location.pathname))?.id || 'overview';
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    protection: true,
    growth: true,
    strategy: true,
    account: true,
    admin: true,
    [activeGroupId]: true,
  });

  const { activeChannel, youtubeStatus, user, notifications, exitWorkspace, aiLanguage } =
    useWorkspace();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) { setIsAdmin(false); return; }
    apiFetch('/api/admin/status').then(async (response) => {
      if (!response.ok) return false;
      const data = await response.json() as { isAdmin?: boolean };
      return data.isAdmin === true;
    }).then((allowed) => { if (active) setIsAdmin(allowed); }).catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [user?.uid]);
  const isEn = aiLanguage === 'en';

  const unreadCount = notifications.filter((n) => !n.read).length;

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSignOut = async () => {
    await exitWorkspace();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0A101E] border-r border-slate-800/80 w-68">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <Link
          to="/dashboard"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
        >
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-100 rounded-md"
          aria-label={isEn ? 'Close menu' : 'Funga menu'}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-slate-800/80 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">
            {isEn ? 'Active Channel' : 'Shene Ikoreshwa'}
          </span>
          <Link
            to="/channels"
            onClick={() => setMobileOpen(false)}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
          >
            {activeChannel ? (isEn ? 'Switch' : 'Hindura') : isEn ? 'Connect' : 'Huza Shene'}
          </Link>
        </div>
        <div className="text-sm font-medium text-slate-100 truncate">
          {activeChannel
            ? activeChannel.title
            : isEn
              ? 'No channel connected'
              : 'Nta shene irahuzwa'}
        </div>
        {activeChannel && (
          <div className="text-xs text-slate-400 flex items-center gap-1.5 min-w-0">
            <span className="truncate min-w-0">{activeChannel.handle}</span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="shrink-0 whitespace-nowrap">
              {youtubeStatus.connected
                ? isEn
                  ? 'OAuth Connected'
                  : 'OAuth Yahujwe'
                : activeChannel.isAuthorized
                  ? isEn
                    ? 'Authorized'
                    : 'Yemejwe'
                  : isEn
                    ? 'Public Data'
                    : 'Amakuru Rusange'}
            </span>
          </div>
        )}
      </div>

      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-3"
        aria-label={isEn ? 'Platform menu' : "Menu y'urubuga"}
      >
        {NAV_GROUPS.filter((group) => group.id !== 'admin' || isAdmin).map((group) => {
          const isOpen = openGroups[group.id] ?? true;
          return (
            <div key={group.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
                aria-expanded={isOpen}
              >
                <span>{isEn ? group.labelEn : group.labelRw}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-0' : '-rotate-90'}`}
                />
              </button>
              {isOpen && (
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <li key={item.to}>
                        <Link
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-blue-600/15 text-blue-300 border border-blue-500/25'
                              : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className="w-5 h-5 shrink-0 text-white"
                            />
                            <span className="truncate">{isEn ? item.labelEn : item.labelRw}</span>
                          </span>
                          {item.to === '/notifications' && unreadCount > 0 && (
                            <span className="text-xs font-mono tabular-nums text-blue-400">
                              {unreadCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-2 shrink-0">
        <div className="px-2.5 py-1.5 text-xs text-slate-400 truncate">
          {user?.email || (isEn ? 'Verified Account' : 'Konti Yemejwe')}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800/60 transition-colors"
        >
          <LogOut className="w-5 h-5 text-white" />
          <span>{isEn ? 'Sign Out' : 'Sohoka'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-16 py-2 px-4 sm:px-8 border-b border-slate-800/80 bg-[#0A101E]/85 backdrop-blur-md sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              aria-label={isEn ? 'Open menu' : 'Fungura menu'}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-400 truncate">
                Menu / <span className="text-slate-200">{title}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <BilingualPillToggle />
            {action}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1380px] w-full mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50">{title}</h1>
            {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
