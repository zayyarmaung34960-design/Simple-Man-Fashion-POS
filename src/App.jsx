import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  ArrowLeftRight,
  Users,
  UserCheck,
  Wallet,
  Settings,
  BookOpen,
  LogOut,
  Wifi,
  WifiOff,
  Menu,
  X,
  Phone,
} from 'lucide-react';
import { useAuth } from './contexts/AuthContext.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import LockScreen from './components/LockScreen.jsx';
import NotificationBell from './components/NotificationBell.jsx';
import FounderPanel from './pages/FounderPanel.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import POSPage from './pages/POSPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import ExchangePage from './pages/ExchangePage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import HRPayrollPage from './pages/HRPayrollPage.jsx';
import LedgerExpensesPage from './pages/LedgerExpensesPage.jsx';
import SettingsAuditPage from './pages/SettingsAuditPage.jsx';
import UserGuidePage from './pages/UserGuidePage.jsx';
import { ROLE_LABELS, SUPPORT_CONTACT } from './config/constants.js';

export default function App() {
  const {
    firebaseUser,
    userProfile,
    shop,
    globalConfig,
    loading,
    isOnline,
    lockState,
    logout,
    isFounder,
    isOwner,
    can,
  } = useAuth();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = useMemo(() => {
    const items = [
      { id: 'dashboard', label: 'ပင်မ (Home)', icon: LayoutDashboard },
      { id: 'pos', label: 'POS အရောင်း', icon: ShoppingBag },
      { id: 'inventory', label: 'စတော့ (Stock)', icon: Package },
      { id: 'exchange', label: 'Size လဲ/အမ်း', icon: ArrowLeftRight },
      { id: 'customers', label: 'VIP ဖောက်သည်', icon: Users },
      { id: 'hr', label: 'ဝန်ထမ်း / လစာ', icon: UserCheck },
    ];
    if (can('canViewLedger') || can('canRecordExpenses') || can('canSubmitDailyReport')) {
      items.push({ id: 'ledger', label: 'Master Ledger', icon: Wallet });
    }
    if (isOwner || can('canManageHolidays')) {
      items.push({ id: 'settings', label: isOwner ? 'ဆက်တင် & Audit' : 'ဆိုင်ပိတ်ရက်', icon: Settings });
    }
    items.push({ id: 'guide', label: 'အသုံးပြုနည်း', icon: BookOpen });
    return items;
  }, [isOwner, can]);

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 text-white flex flex-col items-center justify-center gap-3 p-4">
        <div className="w-12 h-12 rounded-2xl bg-navy-800 border border-sand-400/50 flex items-center justify-center font-extrabold text-sand-200 text-xl animate-pulse">
          MF
        </div>
        <p className="text-sm text-sand-200">Simple Man Fashion POS ဖွင့်နေပါသည်...</p>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) return <LoginScreen />;
  if (isFounder) return <FounderPanel />;
  if (lockState.locked) return <LockScreen />;

  const expiryDaysLeft = shop?.expiryDate?.toDate
    ? Math.ceil((shop.expiryDate.toDate().getTime() - Date.now()) / 86400000)
    : null;

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardPage onNavigate={setActiveTab} />;
      case 'pos': return <POSPage />;
      case 'inventory': return <InventoryPage />;
      case 'exchange': return <ExchangePage />;
      case 'customers': return <CustomersPage />;
      case 'hr': return <HRPayrollPage />;
      case 'ledger': return (can('canViewLedger') || can('canRecordExpenses') || can('canSubmitDailyReport')) ? <LedgerExpensesPage /> : <POSPage />;
      case 'settings': return (isOwner || can('canManageHolidays')) ? <SettingsAuditPage /> : <POSPage />;
      case 'guide': return <UserGuidePage />;
      default: return <DashboardPage onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="app-shell bg-slate-100 flex flex-col lg:flex-row">
      {/* Tablet/Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-navy-950 text-white shrink-0 min-h-screen sticky top-0 h-screen">
        <div className="p-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-navy-800 border border-sand-400/50 flex items-center justify-center font-extrabold text-sand-200">
              MF
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-sm truncate">{shop?.shopName || 'Simple Man Fashion'}</h1>
              <p className="text-[11px] text-sand-300 font-mono">{shop?.shopCode}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active ? 'bg-sand-500 text-navy-950 font-bold' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="text-[11px] text-sand-300 flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5" />
            <span>သက်တမ်းတိုး: {globalConfig.founderPhone || SUPPORT_CONTACT.phone}</span>
          </div>
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{userProfile.displayName}</p>
            <p className="text-[11px] text-slate-400 truncate">{ROLE_LABELS[userProfile.role]}</p>
          </div>
          <button onClick={logout} className="w-full py-2 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5">
            <LogOut className="w-4 h-4" /> ထွက်မည် (Sign Out)
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-navy-900 lg:bg-white text-white lg:text-navy-900 border-b border-slate-200 px-3 sm:px-4 py-2.5 sticky top-0 z-30 safe-top">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button onClick={() => setDrawerOpen(true)} className="lg:hidden p-1.5 rounded-lg bg-white/10">
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{navItems.find((n) => n.id === activeTab)?.label || 'POS'}</p>
                <p className="text-[11px] opacity-75 truncate lg:hidden">{shop?.shopName} • {userProfile.displayName}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {expiryDaysLeft !== null && expiryDaysLeft <= 7 && (
                <span className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 lg:text-amber-800 text-[11px] font-bold">
                  {expiryDaysLeft} ရက်ကျန်
                </span>
              )}
              <NotificationBell />
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                isOnline ? 'bg-emerald-500/20 text-emerald-200 lg:bg-emerald-50 lg:text-emerald-700' : 'bg-amber-500/20 text-amber-200 lg:bg-amber-100 lg:text-amber-800'
              }`}>
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 max-w-7xl w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {/* Phone Bottom Navigation (Automatically hidden while virtual keyboard is open) */}
      <nav className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 safe-bottom grid grid-cols-5">
        {[
          { id: 'dashboard', label: 'ပင်မ', icon: LayoutDashboard },
          { id: 'pos', label: 'POS', icon: ShoppingBag },
          { id: 'inventory', label: 'စတော့', icon: Package },
          { id: 'hr', label: 'ဝန်ထမ်း', icon: UserCheck },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-semibold ${active ? 'text-navy-900' : 'text-slate-400'}`}>
              <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-navy-900' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button onClick={() => setDrawerOpen(true)} className="flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-semibold text-slate-500">
          <Menu className="w-5 h-5 mb-0.5" />
          <span>မီနူး</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/60 flex">
          <div className="w-72 max-w-[85vw] bg-navy-950 text-white h-full flex flex-col shadow-2xl">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">{shop?.shopName}</p>
                <p className="text-[11px] text-sand-300">{userProfile.displayName} ({userProfile.role})</p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} onClick={() => { setActiveTab(item.id); setDrawerOpen(false); }} className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${activeTab === item.id ? 'bg-sand-500 text-navy-950 font-bold' : 'text-slate-300 hover:bg-white/10'}`}>
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-white/10 space-y-2.5">
              <p className="text-[11px] text-sand-300 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> Ph/Viber: {globalConfig.founderPhone || SUPPORT_CONTACT.phone}
              </p>
              <button onClick={logout} className="w-full py-2.5 rounded-xl bg-red-600/20 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5">
                <LogOut className="w-4 h-4" /> ထွက်မည် (Sign Out)
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}
    </div>
  );
}
