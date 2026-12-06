import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckSquare,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api, setAuthToken } from './lib/api';
import type { Client, OfficeSettings, Profile } from './shared/types';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { OwnersView } from './components/OwnersView';
import { UnitsView } from './components/UnitsView';
import { DealsView } from './components/DealsView';
import { TasksAndActivityView } from './components/TasksAndActivityView';
import { AIMatchView } from './components/AIMatchView';
import { SettingsView } from './components/SettingsView';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls';

type TabId = 'dashboard' | 'clients' | 'owners' | 'units' | 'deals' | 'tasks' | 'ai' | 'settings';

export default function App() {
  const [bootLoading, setBootLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [office, setOffice] = useState<OfficeSettings>({
    name: 'مكتب آل عقل للتسويق والاستثمار العقاري',
    phone: '',
    address: '',
    logo_url: '/src/assets/images/alaql_brand_logo_1796560099250.jpg',
    updated_at: '',
  });
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [overdueTasksCount, setOverdueTasksCount] = useState(0);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // Cross-tab actions
  const [aiPrefillClient, setAiPrefillClient] = useState<Client | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const loadAppContext = async () => {
    const [pList, dash] = await Promise.all([api.getProfiles(), api.getDashboard()]);
    setProfiles(pList);
    setOverdueTasksCount(dash.kpis.overdueTasksCount);
  };

  useEffect(() => {
    (async () => {
      try {
        const status = await api.getAuthStatus();
        setNeedsBootstrap(status.needsBootstrap);
        setOffice(status.office);
      } finally {
        setBootLoading(false);
      }
    })();
  }, []);

  const handleAuthenticated = async (user: Profile, off: OfficeSettings) => {
    setCurrentUser(user);
    setOffice(off);
    setNeedsBootstrap(false);
    await loadAppContext();
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setProfiles([]);
    setActiveTab('dashboard');
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        جاري تحميل نظام مكتب آل عقل...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView
          needsBootstrap={needsBootstrap}
          office={office}
          onAuthenticated={handleAuthenticated}
        />
        <OfflineBanner />
      </>
    );
  }

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'clients', label: 'العملاء', icon: Users },
    { id: 'owners', label: 'الملاك', icon: UserCheck },
    { id: 'units', label: 'الوحدات', icon: Building2 },
    { id: 'deals', label: 'الديلز', icon: Handshake },
    { id: 'tasks', label: 'المهام والنشاط', icon: CheckSquare, badge: overdueTasksCount },
    { id: 'ai', label: 'خانة الـAI', icon: Sparkles },
    { id: 'settings', label: 'الإعدادات', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || currentUser.role === 'admin');

  const navigate = (tab: string) => {
    const t = tab as TabId;
    if (t === 'settings' && currentUser.role !== 'admin') return;
    setActiveTab(t);
    setMobileMoreOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-e border-slate-200 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          {!logoFailed && office.logo_url ? (
            <img
              src={office.logo_url}
              alt={office.name}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-accent)] flex items-center justify-center font-display text-sm font-bold shrink-0">
              آل عقل
            </div>
          )}
          <div className="min-w-0">
            <span className="block font-display text-sm font-bold text-slate-900 truncate">
              {office.name}
            </span>
            <span className="block text-[11px] text-slate-500">
              {currentUser.role === 'admin' ? 'مدير المكتب' : 'موظف مبيعات'}
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 truncate">{currentUser.full_name}</div>
            <div className="text-[11px] text-slate-500 truncate">{currentUser.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-6">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden flex items-center gap-2 min-w-0">
              {!logoFailed && office.logo_url ? (
                <img
                  src={office.logo_url}
                  alt={office.name}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <Briefcase className="w-5 h-5 text-[var(--brand-primary)] shrink-0" />
              )}
              <span className="font-display text-sm font-bold text-slate-900 truncate">
                {office.name}
              </span>
            </div>
            <span className="hidden lg:inline font-display text-sm font-bold text-slate-900 whitespace-nowrap">
              {visibleNav.find((n) => n.id === activeTab)?.label || 'الرئيسية'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="تسجيل الخروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 px-4 lg:px-8 py-5 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView currentUser={currentUser} onNavigate={navigate} />
          )}
          {activeTab === 'clients' && (
            <ClientsView
              currentUser={currentUser}
              profiles={profiles}
              onSuggestUnitsForClient={(client) => {
                setAiPrefillClient(client);
                setActiveTab('ai');
              }}
            />
          )}
          {activeTab === 'owners' && <OwnersView currentUser={currentUser} />}
          {activeTab === 'units' && (
            <UnitsView
              currentUser={currentUser}
              initialSelectedUnitId={selectedUnitId}
              onClearInitialUnit={() => setSelectedUnitId(null)}
            />
          )}
          {activeTab === 'deals' && <DealsView currentUser={currentUser} profiles={profiles} />}
          {activeTab === 'tasks' && (
            <TasksAndActivityView
              currentUser={currentUser}
              profiles={profiles}
              onTasksChanged={loadAppContext}
            />
          )}
          {activeTab === 'ai' && (
            <AIMatchView
              prefillClient={aiPrefillClient}
              onClearPrefill={() => setAiPrefillClient(null)}
              onOpenUnit={(unitId) => {
                setSelectedUnitId(unitId);
                setActiveTab('units');
              }}
            />
          )}
          {activeTab === 'settings' && currentUser.role === 'admin' && (
            <SettingsView
              currentUser={currentUser}
              office={office}
              profiles={profiles}
              onRefresh={loadAppContext}
              onOfficeUpdated={setOffice}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<= 15% mobile height) */}
      <nav
        aria-label="التنقل الرئيسي"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
              activeTab === 'dashboard' ? 'text-[var(--brand-primary)]' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span>الرئيسية</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('clients')}
            className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
              activeTab === 'clients' ? 'text-[var(--brand-primary)]' : 'text-slate-500'
            }`}
          >
            <Users className="w-5 h-5 mb-0.5" />
            <span>العملاء</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('units')}
            className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
              activeTab === 'units' ? 'text-[var(--brand-primary)]' : 'text-slate-500'
            }`}
          >
            <Building2 className="w-5 h-5 mb-0.5" />
            <span>الوحدات</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('ai')}
            className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
              activeTab === 'ai' ? 'text-[var(--brand-accent)]' : 'text-slate-500'
            }`}
          >
            <Sparkles className="w-5 h-5 mb-0.5" />
            <span>AI مطابقة</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            className={`relative flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
              ['owners', 'deals', 'tasks', 'settings'].includes(activeTab)
                ? 'text-[var(--brand-primary)]'
                : 'text-slate-500'
            }`}
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>المزيد</span>
            {overdueTasksCount > 0 && (
              <span className="absolute top-1.5 end-3 rounded-full bg-red-600 text-white text-[9px] px-1 tabular-nums">
                {overdueTasksCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 pb-8 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3" />
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="font-display font-bold text-sm text-slate-900">أقسام إضافية</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-2 text-slate-500 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate('owners')}
                className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-800"
              >
                <UserCheck className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>الملاك</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('deals')}
                className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-800"
              >
                <Handshake className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>الديلز</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('tasks')}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-800"
              >
                <span className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[var(--brand-primary)]" />
                  <span>المهام والنشاط</span>
                </span>
                {overdueTasksCount > 0 && (
                  <span className="text-red-600 font-bold tabular-nums">{overdueTasksCount}</span>
                )}
              </button>
              {currentUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-800"
                >
                  <Settings className="w-4 h-4 text-[var(--brand-primary)]" />
                  <span>الإعدادات</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <OfflineBanner />
    </div>
  );
}
