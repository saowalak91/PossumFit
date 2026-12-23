import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarHeart,
  LayoutDashboard,
  LogOut,
  Moon,
  Scale,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { apiRequest, clearToken, getToken } from './api/client';
import { User } from './types';
import { AuthPage } from './components/AuthPage';
import { DashboardPage } from './components/DashboardPage';
import { FoodDiaryPage } from './components/FoodDiaryPage';
import { WeightTrackingPage } from './components/WeightTrackingPage';
import { ReportsPage } from './components/ReportsPage';
import { AiAssistantPage } from './components/AiAssistantPage';
import { ProfilePage } from './components/ProfilePage';
import { SettingsPage } from './components/SettingsPage';
import { CyclePage } from './components/CyclePage';
import { Logo } from './components/Logo';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'ภาพรวม', icon: LayoutDashboard },
  { id: 'diary', label: 'บันทึกอาหาร', icon: BookOpen },
  { id: 'weight', label: 'น้ำหนัก', icon: Scale },
  { id: 'cycle', label: 'รอบเดือน', icon: CalendarHeart },
  { id: 'reports', label: 'รายงาน', icon: BarChart3 },
  { id: 'ai', label: 'ผู้ช่วย AI', icon: Sparkles },
  { id: 'profile', label: 'ข้อมูลส่วนตัว', icon: UserIcon },
];

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [gender, setGender] = useState<User['gender'] | undefined>(undefined); // undefined = still loading
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('possumfit_dark') === 'true');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('possumfit_dark', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiRequest<User>('/auth/me')
      .then(setUser)
      .catch(() => clearToken())
      .finally(() => setCheckingAuth(false));
  }, []);

  // Login and account updates return the user without gender, so read it from /auth/me.
  useEffect(() => {
    if (!user?.id) return;
    apiRequest<User>('/auth/me')
      .then((u) => setGender(u.gender ?? null))
      .catch(() => undefined);
  }, [user?.id]);

  // Hidden for men, and while loading so it does not flash; shown when no profile yet.
  const showCycle = gender === 'female' || gender === null;
  const navItems = NAV_ITEMS.filter((item) => item.id !== 'cycle' || showCycle);

  useEffect(() => {
    if (activeTab === 'cycle' && !showCycle) setActiveTab('dashboard');
  }, [activeTab, showCycle]);

  const handleLogout = () => {
    clearToken();
    setUser(null);
    setGender(undefined);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        กำลังตรวจสอบสิทธิ์การใช้งาน...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onSuccess={setUser} />;
  }

  // Pill tabs for the top bar on phones and tablets
  const navButton = (item: (typeof NAV_ITEMS)[number]) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => setActiveTab(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-full text-sm transition ${
          active
            ? 'bg-emerald-900 text-emerald-50 font-semibold dark:bg-emerald-200 dark:text-emerald-950'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4" />
        {item.label}
      </button>
    );
  };

  // Rows for the dark green sidebar on large screens
  const sideButton = (item: (typeof NAV_ITEMS)[number]) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => setActiveTab(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`w-full min-h-11 flex items-center gap-3 px-4 rounded-2xl text-[15px] text-left transition ${
          active
            ? 'bg-slate-50 text-emerald-900 font-semibold'
            : 'text-emerald-100 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        {item.label}
      </button>
    );
  };

  const iconButtonDark =
    'w-10 h-10 rounded-full flex items-center justify-center text-emerald-100 hover:bg-white/10 hover:text-white transition';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 lg:flex lg:items-start lg:gap-6 lg:p-6">
      {/* Sidebar: large screens */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-6 h-[calc(100vh-3rem)] bg-emerald-900 dark:bg-emerald-950 rounded-[1.75rem] p-4">
        <button
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2.5 px-3 pt-2 pb-6"
        >
          <Logo className="w-9 h-9" />
          <span className="font-serif font-bold text-xl tracking-tight text-emerald-50">PossumFit</span>
        </button>

        <nav aria-label="เมนูหลัก" className="flex flex-col gap-1">
          {navItems.map(sideButton)}
        </nav>

        <div className="mt-auto pt-4 border-t border-white/10 flex items-center gap-1">
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex-1 min-w-0 flex items-center gap-2.5 px-2 py-1.5 rounded-2xl text-left transition ${
              activeTab === 'settings' ? 'bg-slate-50 text-emerald-900' : 'text-emerald-50 hover:bg-white/10'
            }`}
            aria-label={`ตั้งค่าบัญชีของ ${user.displayName}`}
            title={`${user.displayName} · ${user.email}`}
          >
            <span className="w-9 h-9 shrink-0 rounded-full bg-emerald-200 text-emerald-900 flex items-center justify-center font-bold text-sm">
              {user.displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="truncate text-sm font-medium">{user.displayName}</span>
          </button>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={iconButtonDark}
            aria-label={darkMode ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
          >
            {darkMode ? <Sun className="w-5 h-5 text-amber-300" /> : <Moon className="w-5 h-5" />}
          </button>
          <button onClick={handleLogout} className={iconButtonDark} aria-label="ออกจากระบบ" title="ออกจากระบบ">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </aside>

      {/* Top bar: phones and tablets */}
      <header className="lg:hidden sticky top-0 z-30 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button onClick={() => setActiveTab('dashboard')} className="flex items-center gap-2.5 shrink-0">
            <Logo className="w-9 h-9" />
            <span className="font-serif font-bold text-xl tracking-tight">PossumFit</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="w-10 h-10 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label={darkMode ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
            >
              {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition ${
                activeTab === 'settings'
                  ? 'bg-emerald-900 text-emerald-50 ring-4 ring-emerald-900/20'
                  : 'bg-emerald-200 text-emerald-900 hover:ring-4 hover:ring-emerald-200/60'
              }`}
              aria-label={`ตั้งค่าบัญชีของ ${user.displayName}`}
              title={`${user.displayName} · ${user.email}`}
            >
              {user.displayName.slice(0, 1).toUpperCase()}
            </button>
            <button
              onClick={handleLogout}
              className="w-10 h-10 rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab bar: scrolls horizontally */}
        <nav aria-label="เมนูหลัก" className="no-scrollbar overflow-x-auto border-t border-slate-200/70 dark:border-slate-800">
          <div className="flex gap-1 px-3 py-2 w-max">{navItems.map(navButton)}</div>
        </nav>
      </header>

      <main className="flex-1 min-w-0 max-w-6xl mx-auto w-full p-4 sm:p-6 lg:p-0 lg:pt-2">
        {activeTab === 'dashboard' && <DashboardPage user={user} showCycle={showCycle} onNavigate={setActiveTab} />}
        {activeTab === 'diary' && <FoodDiaryPage />}
        {activeTab === 'weight' && <WeightTrackingPage />}
        {activeTab === 'cycle' && showCycle && <CyclePage />}
        {activeTab === 'reports' && <ReportsPage />}
        {activeTab === 'ai' && <AiAssistantPage onNavigate={setActiveTab} />}
        {activeTab === 'profile' && <ProfilePage onSaved={(p) => setGender(p.gender)} />}
        {activeTab === 'settings' && (
          <SettingsPage
            user={user}
            onUserUpdated={setUser}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode(!darkMode)}
          />
        )}
      </main>
    </div>
  );
}

export default App;
