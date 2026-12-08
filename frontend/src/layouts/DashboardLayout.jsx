import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Coins,
  Command,
  Factory,
  FileText,
  Globe,
  HandCoins,
  Handshake,
  HeartHandshake,
  History,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Network,
  Package,
  QrCode,
  Recycle,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Truck,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useThemeLang } from '../context/ThemeLangContext';
import { useOfflineSync } from '../hooks/useOfflineSync';
import api from '../services/api';

function getNavGroups(role, t) {
  if (role === 'super_admin' || role === 'cluster_admin') {
    const groups = [
      {
        title: 'Overview',
        items: [
          { to: '/admin/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
          { to: '/admin/action-centre', label: t.nav.actionCentre, icon: Zap },
        ],
      },
      {
        title: 'Sales',
        items: [
          { to: '/admin/customers', label: t.nav.customers, icon: Users },
          { to: '/admin/products', label: 'Products', icon: Package },
          { to: '/admin/orders', label: t.nav.orders, icon: ShoppingCart },
          { to: '/admin/quotations', label: t.nav.quotations, icon: Handshake },
        ],
      },
      {
        title: 'Supply Chain',
        items: [
          { to: '/admin/inventory', label: t.nav.inventory, icon: Boxes },
          { to: '/admin/procurement', label: t.nav.procurement, icon: ClipboardList },
          { to: '/admin/suppliers', label: t.nav.suppliers, icon: Truck },
        ],
      },
      {
        title: 'Manufacturing',
        items: [
          { to: '/admin/production', label: t.nav.production, icon: Factory },
          { to: '/admin/kanban', label: t.nav.workOrders, icon: Kanban },
          { to: '/admin/quality', label: t.nav.quality, icon: ShieldCheck },
          { to: '/admin/collaboration', label: t.nav.collaboration, icon: Handshake },
          { to: '/admin/swarm-network', label: 'Cluster Network', icon: Network },
          { to: '/admin/digital-twin', label: 'Digital Twin', icon: Factory },
          { to: '/admin/crisis-simulator', label: 'Crisis Simulator', icon: Zap },
        ],
      },
      {
        title: 'Workforce',
        items: [
          { to: '/admin/artisans', label: t.nav.artisans, icon: Users },
          { to: '/admin/attendance', label: t.nav.attendance, icon: CheckSquare },
          { to: '/admin/payments', label: t.nav.payments, icon: HandCoins },
        ],
      },
      {
        title: 'Sustainability',
        items: [
          { to: '/admin/waste', label: t.nav.materialRecovery, icon: Recycle },
          { to: '/admin/circular-marketplace', label: t.nav.materialExchange, icon: Package },
        ],
      },
      {
        title: 'Management',
        items: [
          ...(role === 'super_admin' ? [{ to: '/admin/clusters', label: t.nav.clusters, icon: Globe }] : []),
          { to: '/admin/passports', label: 'Product Passports', icon: QrCode },
          { to: '/admin/reports', label: t.nav.reports, icon: BarChart3 },
          { to: '/admin/settings', label: t.nav.settings, icon: Settings },
        ],
      },
    ];
    return groups;
  }

  if (role === 'artisan') {
    return [
      {
        title: 'My Work',
        items: [
          { to: '/artisan/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
          { to: '/artisan/tasks', label: t.nav.myTasks, icon: ClipboardList },
          { to: '/artisan/attendance', label: t.nav.attendance, icon: CheckSquare },
          { to: '/artisan/voice', label: t.nav.voiceAssistant, icon: Mic },
          { to: '/artisan/quality', label: t.nav.qualityUpload, icon: ShieldCheck },
        ],
      },
      {
        title: 'Earnings & Profile',
        items: [
          { to: '/artisan/earnings', label: t.nav.earnings, icon: Coins },
          { to: '/artisan/prosperity', label: t.nav.prosperity, icon: HeartHandshake },
          { to: '/artisan/profile', label: t.nav.profile, icon: User },
        ],
      },
    ];
  }

  if (role === 'customer') {
    return [
      {
        title: 'Orders',
        items: [
          { to: '/customer/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
          { to: '/customer/catalogue', label: t.nav.catalogue, icon: ShoppingBag },
          { to: '/customer/place-order', label: t.nav.placeOrder, icon: ShoppingCart },
          { to: '/customer/tracking', label: t.nav.orderTracking, icon: Truck },
          { to: '/customer/invoices', label: t.nav.invoices, icon: FileText },
          { to: '/customer/verify', label: t.nav.verification, icon: QrCode },
        ],
      },
    ];
  }

  if (role === 'supplier') {
    return [
      {
        title: 'Supply',
        items: [
          { to: '/supplier/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
          { to: '/supplier/catalogue', label: t.nav.materialCatalogue, icon: Package },
          { to: '/supplier/requests', label: t.nav.procurementRequests, icon: ClipboardList },
          { to: '/supplier/payments', label: t.nav.paymentRecords, icon: Coins },
        ],
      },
    ];
  }

  return [];
}

export default function DashboardLayout() {
  const { user, logout, socket } = useAuth();
  const { darkMode, toggleDarkMode, lang, setLang, t } = useThemeLang();
  const { isOnline, pendingCount, syncing, syncNow } = useOfflineSync();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState('');
  const [assistantReply, setAssistantReply] = useState(null);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const navigate = useNavigate();

  const askAssistant = async (e) => {
    e?.preventDefault?.();
    if (!assistantQuery.trim()) return;
    setAssistantBusy(true);
    try {
      const res = await api.post('/assistant/query', { query: assistantQuery });
      setAssistantReply(res.data.data);
    } catch {
      setAssistantReply({ answer: 'Unable to query ERP records right now.', metrics: [] });
    } finally {
      setAssistantBusy(false);
    }
  };

  const navGroups = useMemo(() => getNavGroups(user?.role, t), [user?.role, t]);
  const flatItems = useMemo(() => navGroups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.title }))), [navGroups]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const bump = () => setUnreadCount((c) => c + 1);
    socket.on('notification:new', bump);
    socket.on('disruption:reported', bump);
    socket.on('recovery:executed', bump);
    return () => {
      socket.off('notification:new', bump);
      socket.off('disruption:reported', bump);
      socket.off('recovery:executed', bump);
    };
  }, [socket]);

  const filteredNav = flatItems.filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase()));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#faf8f4] dark:bg-[#0c0f14]">
      {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 ${
          collapsed ? 'w-20' : 'w-64'
        } bg-white dark:bg-[#131820] border-r border-stone-200 dark:border-zinc-800 flex flex-col transition-all duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-stone-200 dark:border-zinc-800">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#14532d] text-white flex items-center justify-center font-bold text-sm shrink-0 border border-amber-500/40">
              GF
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">{t.appName}</div>
                <div className="text-[10px] text-amber-700 dark:text-amber-400 uppercase tracking-wider font-semibold">
                  {user?.role?.replace('_', ' ')}
                </div>
              </div>
            )}
          </Link>
          <button
            className="hidden lg:inline-flex p-1 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 text-slate-500"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button className="lg:hidden p-1" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    title={item.label}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-emerald-50 text-[#14532d] dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60'
                          : 'text-slate-600 hover:bg-stone-100 dark:text-zinc-300 dark:hover:bg-zinc-800/70'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-stone-200 dark:border-zinc-800">
          {!collapsed && (
            <div className="px-3 py-2 rounded-lg bg-stone-50 dark:bg-zinc-800/70 mb-2">
              <div className="text-xs font-semibold truncate">{user?.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                {user?.clusterId?.name || user?.email}
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center lg:justify-start gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg font-medium"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{t.common.logout}</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-[#131820] border-b border-stone-200 dark:border-zinc-800 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-900 text-xs text-slate-500 hover:border-[#14532d] min-w-[180px] sm:min-w-[260px]"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="flex-1 text-left truncate">Jump to module...</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700">
                <Command className="w-2.5 h-2.5" />K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {['super_admin', 'cluster_admin'].includes(user?.role) && (
              <>
                <button
                  onClick={() => setAssistantOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#14532d] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold"
                  title="Ask ERP Assistant"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Assistant</span>
                </button>
                <Link
                  to="/admin/notifications"
                  onClick={() => setUnreadCount(0)}
                  className="relative p-2 rounded-lg border border-stone-200 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 rounded-full bg-amber-600 text-white text-[10px] font-bold">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              </>
            )}

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-50 text-[#14532d] dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isOnline ? t.common.online : t.common.offline}</span>
              {pendingCount > 0 && (
                <button onClick={syncNow} className="ml-1 inline-flex items-center gap-1 underline font-semibold">
                  <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                  {pendingCount}
                </button>
              )}
            </div>

            <button
              onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-zinc-800"
            >
              {lang === 'en' ? 'தமிழ்' : 'ENG'}
            </button>

            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-stone-200 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {assistantOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setAssistantOpen(false)}>
          <div className="w-full max-w-md bg-white dark:bg-[#131820] h-full p-5 flex flex-col gap-4 shadow-2xl border-l border-stone-200 dark:border-zinc-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Bot className="w-4 h-4 text-[#14532d]" /> Explainable ERP Assistant
              </div>
              <button onClick={() => setAssistantOpen(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Ask grounded operational questions. Every answer cites authorized cluster records without inventing prices or wages.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Which orders are delayed or at risk?',
                'Which raw materials are running low?',
                'Summarize pending quality inspections',
                'How many artisan wages await approval?',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setAssistantQuery(sample)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-stone-100 dark:bg-zinc-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-left"
                >
                  {sample}
                </button>
              ))}
            </div>
            <form onSubmit={askAssistant} className="flex gap-2">
              <input
                value={assistantQuery}
                onChange={(e) => setAssistantQuery(e.target.value)}
                placeholder="Ask about orders, stock, quality, payroll..."
                className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent text-xs"
              />
              <button
                type="submit"
                disabled={assistantBusy}
                className="px-3.5 py-2 rounded-lg bg-[#14532d] text-white text-xs font-semibold disabled:opacity-60"
              >
                {assistantBusy ? '...' : 'Ask'}
              </button>
            </form>
            <div className="flex-1 overflow-y-auto space-y-3 text-xs">
              {assistantReply && (
                <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white whitespace-pre-line">{assistantReply.answer}</div>
                  {assistantReply.records?.length > 0 && (
                    <div className="space-y-1 pt-2 border-t border-emerald-200 dark:border-emerald-900">
                      <div className="text-[11px] font-semibold text-slate-500">Supporting Records:</div>
                      {assistantReply.records.slice(0, 5).map((r, i) => (
                        <div key={i} className="text-[11px] text-slate-700 dark:text-zinc-300">
                          • {r.orderNumber || r.materialCode || r.reportNumber || r.paymentNumber || r.eventCode || r.village || r.name || JSON.stringify(r)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {paletteOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-20 p-4" onClick={() => setPaletteOpen(false)}>
          <div className="card-surface max-w-lg w-full p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-stone-200 dark:border-zinc-800 pb-2">
              <Search className="w-4 h-4 text-[#14532d]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Orders, Inventory, Production Planning, Quality..."
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-xs text-slate-400">ESC</button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    onClick={() => {
                      navigate(item.to);
                      setPaletteOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-left text-xs font-medium"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-[#14532d]" />
                      {item.label}
                    </span>
                    <span className="text-[10px] text-slate-400">{item.group}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
