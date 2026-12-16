import React, { useState } from 'react';
import {
  ClipboardList,
  Cloud,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Pill,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { ClinicLogo } from './ClinicLogo';
import { CustomMenuIcon } from './CustomIcon';
import { ModalSheet } from './ModalSheet';
import {
  getBuiltinModuleDisplay,
  getEffectiveRoleAccess,
  type CustomizableBuiltinKey,
} from '../config/roleAccess';
import { useClinic } from '../context/ClinicContext';
import type { ModuleKey, PicRole } from '../types/clinic';

interface AppShellProps {
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onOpenAuthModal: (tab?: 'staff' | 'admin') => void;
  children: React.ReactNode;
}

interface ResolvedNavItem {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  renderIcon: (className: string) => React.ReactNode;
  isCustom?: boolean;
}

const BUILTIN_ORDER: CustomizableBuiltinKey[] = [
  'registration',
  'emr',
  'laboratory',
  'pharmacy',
  'cashier',
  'sheets',
];

const BUILTIN_ICONS: Record<CustomizableBuiltinKey, React.ComponentType<{ className?: string }>> = {
  registration: ClipboardList,
  emr: Stethoscope,
  laboratory: FlaskConical,
  pharmacy: Pill,
  cashier: CreditCard,
  sheets: FileSpreadsheet,
};

const MOBILE_PREFERRED_TABS: ModuleKey[] = [
  'registration',
  'emr',
  'laboratory',
  'pharmacy',
  'cashier',
];

const PIC_ROLES: PicRole[] = ['PIC', 'Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];

export function AppShell({
  activeModule,
  onSelectModule,
  globalSearch,
  onGlobalSearchChange,
  onOpenAuthModal,
  children,
}: AppShellProps) {
  const {
    user,
    isCloudAdmin,
    isSigningIn,
    cloudSeeded,
    picRole,
    setPicRole,
    canSwitchPreviewRole,
    currentMember,
    workstationMember,
    activeSessionEmail,
    isAdminMode,
    moduleOverrides,
    customMenus,
    exportAllToExcel,
    switchBackToAdmin,
    lockScreen,
    signIn,
    signInRedirect,
    signOut,
    seedCloudWorkspace,
    authHelpNotice,
    dismissAuthHelpNotice,
    toastMessage,
    clinicMembers,
    registrations,
    invoices,
    medications,
  } = useClinic();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleAccess = getEffectiveRoleAccess(picRole, moduleOverrides, customMenus, isAdminMode);

  const builtinNavItems: ResolvedNavItem[] = BUILTIN_ORDER.filter((key) =>
    roleAccess.allowedModules.includes(key)
  ).map((key) => {
    const display = getBuiltinModuleDisplay(key, moduleOverrides);
    const Icon = BUILTIN_ICONS[key];
    return {
      key,
      label: display.label,
      shortLabel: display.shortLabel,
      renderIcon: (className) => <Icon className={className} />,
    };
  });

  const customNavItems: ResolvedNavItem[] = [...customMenus]
    .filter(
      (menu) =>
        menu.enabled && roleAccess.allowedModules.includes(`custom:${menu.id}` as ModuleKey)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((menu) => ({
      key: `custom:${menu.id}` as ModuleKey,
      label: menu.title,
      shortLabel: menu.shortLabel || menu.title.slice(0, 14),
      renderIcon: (className) => <CustomMenuIcon iconKey={menu.icon} className={className} />,
      isCustom: true,
    }));

  const visibleNavItems: ResolvedNavItem[] = [
    {
      key: 'overview',
      label: 'Ringkasan Klinik',
      shortLabel: 'Ringkasan',
      renderIcon: (className) => <LayoutDashboard className={className} />,
    },
    ...builtinNavItems,
    ...customNavItems,
    ...(roleAccess.allowedModules.includes('admin')
      ? [
          {
            key: 'admin' as ModuleKey,
            label: 'Admin & Pengawasan',
            shortLabel: 'Admin',
            renderIcon: (className: string) => <Settings className={className} />,
          },
        ]
      : []),
  ];

  const preferredPicItems = MOBILE_PREFERRED_TABS.map((key) =>
    visibleNavItems.find((item) => item.key === key)
  ).filter((item): item is ResolvedNavItem => Boolean(item));

  const mobileBottomItems: ResolvedNavItem[] =
    picRole === 'PIC' && preferredPicItems.length >= 2
      ? preferredPicItems.slice(0, 5)
      : visibleNavItems.slice(0, 5);

  const mobileGridColsClass =
    mobileBottomItems.length <= 1
      ? 'grid-cols-1'
      : mobileBottomItems.length === 2
        ? 'grid-cols-2'
        : mobileBottomItems.length === 3
          ? 'grid-cols-3'
          : mobileBottomItems.length === 4
            ? 'grid-cols-4'
            : 'grid-cols-5';

  const activeQueueCount = registrations.filter((r) => r.status !== 'succeed').length;
  const unpaidCount = invoices.filter((i) => i.status !== 'paid_off').length;
  const defectaCount = medications.filter((m) => m.stock <= m.minStock).length;
  const pendingMemberCount = clinicMembers.filter((m) => m.approvalStatus === 'pending').length;

  const getBadgeCount = (key: ModuleKey) => {
    if (key === 'registration') return activeQueueCount;
    if (key === 'cashier') return unpaidCount;
    if (key === 'pharmacy') return defectaCount;
    if (key === 'admin') return pendingMemberCount;
    return 0;
  };

  const activeLabel =
    visibleNavItems.find((n) => n.key === activeModule)?.label ?? 'Gili Emergency Medical Clinic';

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
                  {item.renderIcon(
                    `w-4 h-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-400'}`
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 ? (
                  <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0">
                    {count}
                  </span>
                ) : item.isCustom ? (
                  <span className="text-[11px] font-medium text-slate-400 shrink-0">
                    Custom
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Unified Multi-Device Profile & Cloud Footer */}
        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800">
              <span className="truncate">
                {currentMember ? currentMember.displayName : isAdminMode ? 'Admin Klinik' : picRole}
              </span>
              <span className="text-[11px] font-normal text-sky-700 shrink-0">
                {roleAccess.badgeText}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-600 truncate">
              {activeSessionEmail || '-'}
            </p>
            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenAuthModal('staff')}
                className="flex-1 py-1.5 px-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors truncate"
              >
                {isCloudAdmin ? 'Ganti Staf (PIN)' : 'Profil & PIN'}
              </button>
              {isCloudAdmin && workstationMember ? (
                <button
                  type="button"
                  onClick={switchBackToAdmin}
                  className="flex-1 py-1.5 px-2 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors truncate"
                >
                  Mode Admin
                </button>
              ) : isAdminMode ? (
                <button
                  type="button"
                  onClick={() => onSelectModule('admin')}
                  className="flex-1 py-1.5 px-2 text-[11px] font-medium text-slate-900 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors truncate"
                >
                  Kelola Menu
                </button>
              ) : (
                <button
                  type="button"
                  onClick={lockScreen}
                  className="flex-1 py-1.5 px-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors truncate"
                >
                  Kunci PIN
                </button>
              )}
            </div>
          </div>

          <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
              <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Cloud Terpadu Aktif</span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              Sinkron real-time di semua perangkat
            </p>
            <button
              type="button"
              onClick={() => {
                exportAllToExcel();
              }}
              className="w-full py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Ekspor Excel (.xlsx)</span>
            </button>
          </div>

          {isCloudAdmin && !cloudSeeded && (
            <button
              type="button"
              onClick={() => void seedCloudWorkspace()}
              className="w-full py-2 px-3 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
            >
              Muat Data Contoh ke Cloud
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 h-14 lg:h-16 px-4 lg:px-6 flex items-center justify-between gap-3 lg:gap-6">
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

          {/* Zone 3: Staff Role, Profile & Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            {canSwitchPreviewRole ? (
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
            ) : (
              <div
                className="hidden sm:flex items-center gap-1.5 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-sky-800"
                title="Peran tugas Anda di klinik"
              >
                <UserCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span className="truncate max-w-[140px]">
                  {currentMember ? `${currentMember.staffCode} · ${picRole}` : picRole}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenAuthModal('staff')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Portal Akun, Profil & Ganti Staf (PIN)"
            >
              <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="hidden sm:inline max-w-[150px] truncate">
                {currentMember ? currentMember.displayName : activeSessionEmail || 'Portal'}
              </span>
            </button>

            {isCloudAdmin && workstationMember && (
              <button
                type="button"
                onClick={switchBackToAdmin}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
                title="Kembali ke Mode Admin & PIC"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Mode Admin</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={lockScreen}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                title="Kunci Layar Portal PIN"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                title={`Keluar Google (${user.email})`}
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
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

      {/* Mobile Drawer Menu */}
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
                    <span className="flex items-center gap-3 min-w-0">
                      {item.renderIcon('w-4 h-4 shrink-0')}
                      <span className="truncate">{item.label}</span>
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
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">
                    {currentMember
                      ? `${currentMember.displayName} (${currentMember.picRole})`
                      : `Peran: ${picRole}`}
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 truncate">
                    {activeSessionEmail || '-'}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenAuthModal('staff');
                      }}
                      className="min-h-[40px] px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                    >
                      {isCloudAdmin ? 'Ganti Staf (PIN)' : 'Profil & PIN'}
                    </button>
                    {isCloudAdmin && workstationMember ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          switchBackToAdmin();
                        }}
                        className="min-h-[40px] px-2.5 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg"
                      >
                        Mode Admin
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void signOut();
                        }}
                        className="min-h-[40px] px-2.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
                      >
                        Keluar Google
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      exportAllToExcel();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    <span>Ekspor Rekap Excel (.xlsx)</span>
                  </button>
                </div>

                {canSwitchPreviewRole && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Peran Tampilan Aktif (PIC / Admin)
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
                )}

                {isCloudAdmin && !cloudSeeded && (
                  <button
                    type="button"
                    onClick={() => {
                      void seedCloudWorkspace();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg"
                  >
                    Muat Data Contoh ke Cloud
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Navigasi cepat HP"
      >
        <div className={`grid ${mobileGridColsClass} h-16 items-center`}>
          {mobileBottomItems.map((item) => {
            const active = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectModule(item.key)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-sky-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.renderIcon(`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`)}
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap truncate max-w-full px-0.5">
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

            {(authHelpNotice.code || authHelpNotice.currentHost) && (
              <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg font-mono text-xs text-amber-950 break-all">
                Kode: {authHelpNotice.code || '-'}
                {authHelpNotice.currentHost ? ` · Domain: ${authHelpNotice.currentHost}` : ''}
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs text-slate-600">
              <div className="font-semibold text-slate-800">Tips cepat Safari iPhone / Vercel:</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Buka langsung di <strong>Safari / Chrome</strong> (hindari browser di dalam WhatsApp atau Instagram).
                </li>
                <li>
                  Di iPhone: buka <strong>Pengaturan → Safari</strong> dan matikan <strong>Blokir Pop-up</strong> agar jendela login Google bisa terbuka.
                </li>
                <li>
                  Pastikan menggunakan domain produksi Vercel yang sudah terdaftar di <strong>Firebase Console → Authentication → Authorized domains</strong>.
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={dismissAuthHelpNotice}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Tutup
              </button>
              {authHelpNotice.canOfferRedirect && (
                <button
                  type="button"
                  onClick={() => {
                    void signInRedirect();
                  }}
                  disabled={isSigningIn}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 disabled:opacity-60"
                >
                  {isSigningIn ? 'Mengalihkan...' : 'Login Mode Redirect'}
                </button>
              )}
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
