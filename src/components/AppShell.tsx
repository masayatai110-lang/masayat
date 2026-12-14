import React, { useState } from 'react';
import {
  Activity,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Pill,
  Search,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { ClinicLogo } from './ClinicLogo';
import { ModalSheet } from './ModalSheet';
import { getRoleAccess } from '../config/roleAccess';
import { useClinic } from '../context/ClinicContext';
import type { ModuleKey, PicRole } from '../types/clinic';

interface AppShellProps {
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: ModuleKey; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Ringkasan Klinik', shortLabel: 'Ringkasan', icon: LayoutDashboard },
  { key: 'registration', label: 'Registrasi', shortLabel: 'Registrasi', icon: ClipboardList },
  { key: 'emr', label: 'Rekam Medis (EMR)', shortLabel: 'EMR', icon: Stethoscope },
  { key: 'laboratory', label: 'Laboratorium Klinik', shortLabel: 'Lab', icon: FlaskConical },
  { key: 'pharmacy', label: 'Farmasi', shortLabel: 'Farmasi', icon: Pill },
  { key: 'cashier', label: 'Kasir & Pembayaran', shortLabel: 'Kasir', icon: CreditCard },
  { key: 'sheets', label: 'Google Sheets', shortLabel: 'Sheets', icon: FileSpreadsheet },
];

const MOBILE_BOTTOM_TABS: ModuleKey[] = ['registration', 'emr', 'laboratory', 'pharmacy', 'cashier'];

const PIC_ROLES: PicRole[] = ['PIC', 'Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];

export function AppShell({
  activeModule,
  onSelectModule,
  globalSearch,
  onGlobalSearchChange,
  children,
}: AppShellProps) {
  const {
    user,
    isCloudMode,
    isSigningIn,
    cloudSeeded,
    picRole,
    setPicRole,
    signIn,
    signOut,
    seedCloudWorkspace,
    authHelpNotice,
    dismissAuthHelpNotice,
    toastMessage,
    registrations,
    invoices,
    medications,
  } = useClinic();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleAccess = getRoleAccess(picRole);
  const visibleNavItems = NAV_ITEMS.filter((item) => roleAccess.allowedModules.includes(item.key));

  const mobileBottomKeys: ModuleKey[] =
    picRole === 'PIC'
      ? MOBILE_BOTTOM_TABS
      : visibleNavItems.slice(0, 5).map((item) => item.key);

  const mobileGridColsClass =
    mobileBottomKeys.length <= 2
      ? 'grid-cols-2'
      : mobileBottomKeys.length === 3
        ? 'grid-cols-3'
        : mobileBottomKeys.length === 4
          ? 'grid-cols-4'
          : 'grid-cols-5';

  const activeQueueCount = registrations.filter((r) => r.status !== 'succeed').length;
  const unpaidCount = invoices.filter((i) => i.status !== 'paid_off').length;
  const defectaCount = medications.filter((m) => m.stock <= m.minStock).length;

  const getBadgeCount = (key: ModuleKey) => {
    if (key === 'registration') return activeQueueCount;
    if (key === 'cashier') return unpaidCount;
    if (key === 'pharmacy') return defectaCount;
    return 0;
  };

  const activeLabel = NAV_ITEMS.find((n) => n.key === activeModule)?.label ?? 'Gili Emergency Medical Clinic';

  return (
    <div className="min-h-viewport bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-viewport">
        <div className="px-5 h-16 border-b border-slate-200 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectModule('overview')}
            className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-sky-600 rounded-lg"
          >
            <ClinicLogo className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-900 leading-tight truncate">
                Gili Emergency
              </div>
              <div className="text-[11px] text-slate-500 truncate">Gili Trawangan</div>
            </div>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama klinik">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.key;
            const count = getBadgeCount(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectModule(item.key)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-50 text-sky-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && (
                  <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Sync / Staff Footer Card */}
        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800">
              <span className="truncate">{picRole}</span>
              <span className="text-[11px] font-normal text-sky-700 shrink-0">
                {roleAccess.badgeText}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
              {roleAccess.scopeDescription}
            </p>
          </div>

          <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
              <Activity className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="truncate">
                {isCloudMode ? 'Firestore Cloud Aktif' : 'Mode Penyimpanan Lokal'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 truncate">
              {user ? user.email : 'Masuk akun Google untuk sinkronisasi'}
            </p>
          </div>

          {isCloudMode && !cloudSeeded && (
            <button
              type="button"
              onClick={seedCloudWorkspace}
              className="w-full py-2 px-3 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
            >
              Simpan Data Contoh ke Cloud
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar (3-zone contract, <=56px on mobile) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 h-14 lg:h-16 px-4 lg:px-6 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand / Active Module */}
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => onSelectModule('overview')}
              className="lg:hidden flex items-center gap-2 min-h-[40px]"
              aria-label="Ke ringkasan klinik"
            >
              <ClinicLogo className="w-7 h-7 shrink-0" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm lg:text-base font-semibold text-slate-900 truncate whitespace-nowrap">
                {activeLabel}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate whitespace-nowrap">
                Gili Emergency Medical Clinic · Gili Trawangan
              </p>
            </div>
          </div>

          {/* Zone 2: Global Search (Desktop) */}
          <div className="hidden md:flex flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Cari pasien, No. RM, dokter, atau invoice..."
                aria-label="Pencarian cepat klinik"
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Zone 3: Staff Role & Auth Action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <UserCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={picRole}
                onChange={(e) => setPicRole(e.target.value as PicRole)}
                aria-label="Pilih peran staf"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                {PIC_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {user ? (
              <button
                type="button"
                onClick={signOut}
                className="min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user.displayName || user.email}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={signIn}
                disabled={isSigningIn}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk Cloud'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu klinik"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Mobile Quick Search strip */}
        <div className="md:hidden px-4 py-2.5 bg-white border-b border-slate-200">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="Cari pasien, No. RM, atau invoice..."
              aria-label="Pencarian cepat HP"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Drawer Menu (Ringkasan, Peran Staf, Cloud Sync) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 backdrop-blur-xs flex justify-end overscroll-contain"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] bg-white h-full border-l border-slate-200 flex flex-col p-4 pt-safe pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <ClinicLogo className="w-7 h-7" />
                <span className="font-display text-sm font-bold text-slate-900">
                  Menu Klinik
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-1 flex-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-sky-50 text-sky-700' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {getBadgeCount(item.key) > 0 && (
                      <span className="font-mono tabular-nums text-xs text-slate-500">
                        {getBadgeCount(item.key)}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="pt-4 mt-4 border-t border-slate-200 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Peran Staf Aktif (PIC)
                  </label>
                  <select
                    value={picRole}
                    onChange={(e) => setPicRole(e.target.value as PicRole)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                  >
                    {PIC_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {isCloudMode && !cloudSeeded && (
                  <button
                    type="button"
                    onClick={() => {
                      void seedCloudWorkspace();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg"
                  >
                    Simpan Data Contoh ke Cloud
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Tab Bar (Role-Adapted, Thumb Zone) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Navigasi cepat HP"
      >
        <div className={`grid ${mobileGridColsClass} h-16 items-center`}>
          {mobileBottomKeys.map((key) => {
            const item = NAV_ITEMS.find((n) => n.key === key)!;
            const Icon = item.icon;
            const active = activeModule === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectModule(key)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-sky-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-intrusive Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 bg-slate-900 text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl border border-slate-800 max-w-sm"
        >
          {toastMessage}
        </div>
      )}

      {/* Browser / iPhone Safari Login Assistance Modal */}
      <ModalSheet
        open={Boolean(authHelpNotice)}
        onClose={dismissAuthHelpNotice}
        title={authHelpNotice?.title || 'Panduan Login Browser'}
        subtitle="Kompatibilitas Safari iPhone & Browser"
        maxWidthClass="max-w-md"
      >
        {authHelpNotice && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">{authHelpNotice.message}</p>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs text-slate-600">
              <div className="font-semibold text-slate-800">Tips cepat Safari iPhone / macOS:</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Buka langsung di <strong>Safari / Chrome</strong> (hindari browser di dalam WhatsApp atau Instagram).
                </li>
                <li>
                  Di iPhone: buka <strong>Pengaturan → Safari</strong> dan matikan <strong>Blokir Pop-up</strong> agar jendela login Google bisa terbuka.
                </li>
                <li>
                  Gunakan tab reguler (bukan mode Pribadi / Incognito) agar sesi cloud tersimpan.
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={dismissAuthHelpNotice}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Tutup
              </button>
              {!authHelpNotice.isInApp && (
                <button
                  type="button"
                  onClick={() => {
                    void signIn();
                  }}
                  disabled={isSigningIn}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60"
                >
                  {isSigningIn ? 'Menghubungkan...' : 'Coba Login Lagi'}
                </button>
              )}
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
