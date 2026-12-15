import React, { useState } from 'react';
import {
  Check,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  LayoutGrid,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DEFAULT_BUILTIN_LABELS,
  getBuiltinModuleDisplay,
  type CustomizableBuiltinKey,
} from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import {
  ADMIN_EMAIL,
  type CustomMenuIconKey,
  type CustomMenuRecord,
  type CustomMenuType,
  type ModuleKey,
  type PicRole,
  type StaffMemberRecord,
} from '../../types/clinic';
import { CUSTOM_MENU_ICONS, CustomMenuIcon } from '../CustomIcon';
import { ModalSheet } from '../ModalSheet';

interface AdminMenuViewProps {
  onNavigateModule: (mod: ModuleKey) => void;
}

const ALL_ROLES: PicRole[] = ['PIC', 'Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];
const BUILTIN_KEYS: CustomizableBuiltinKey[] = [
  'registration',
  'emr',
  'laboratory',
  'pharmacy',
  'cashier',
  'sheets',
];

export function AdminMenuView({ onNavigateModule }: AdminMenuViewProps) {
  const {
    isAdminMode,
    isCloudAdmin,
    activeSessionEmail,
    clinicSettings,
    staffMembers,
    customMenus,
    moduleOverrides,
    lastExcelExportAt,
    exportAllToExcel,
    logoutLocalAdmin,
    saveCustomMenu,
    deleteCustomMenu,
    saveModuleOverride,
    resetModuleOverrides,
    saveStaffMember,
    resetStaffPin,
    deleteStaffMember,
    clearAllStaffMembers,
  } = useClinic();

  const [tab, setTab] = useState<'custom' | 'builtin' | 'staff'>('custom');

  // Custom Menu Editor Modal State
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenuId, setEditingMenuId] = useState<string | undefined>(undefined);
  const [menuTitle, setMenuTitle] = useState('');
  const [menuShortLabel, setMenuShortLabel] = useState('');
  const [menuDesc, setMenuDesc] = useState('');
  const [menuIcon, setMenuIcon] = useState<CustomMenuIconKey>('ClipboardCheck');
  const [menuType, setMenuType] = useState<CustomMenuType>('checklist');
  const [menuRoles, setMenuRoles] = useState<PicRole[]>(['PIC', 'Doctor', 'Nurse']);
  const [menuUrl, setMenuUrl] = useState('');
  const [menuSummary, setMenuSummary] = useState('');
  const [menuEnabled, setMenuEnabled] = useState(true);
  const [menuOrder, setMenuOrder] = useState(1);

  // Built-in Module Editor Modal State
  const [builtinModalKey, setBuiltinModalKey] = useState<CustomizableBuiltinKey | null>(null);
  const [builtinLabel, setBuiltinLabel] = useState('');
  const [builtinDesc, setBuiltinDesc] = useState('');
  const [builtinRoles, setBuiltinRoles] = useState<PicRole[]>(['PIC']);
  const [builtinEnabled, setBuiltinEnabled] = useState(true);

  // Staff Editor Modal State
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | undefined>(undefined);
  const [staffCode, setStaffCode] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<PicRole>('Doctor');
  const [staffDept, setStaffDept] = useState('Poli Umum & IGD');
  const [staffShift, setStaffShift] = useState('Shift Pagi (07:00 - 15:00)');
  const [staffNewPin, setStaffNewPin] = useState('');
  const [staffActive, setStaffActive] = useState(true);

  // Delete confirmation Modal
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'menu' | 'staff' | 'staff_all';
    id: string;
    label: string;
  } | null>(null);

  if (!isAdminMode) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto space-y-3">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="font-display text-base font-semibold text-slate-900">
          Akses Admin Terkunci
        </h2>
        <p className="text-sm text-slate-600">
          Silakan masuk menggunakan PIN Admin Local Host atau akun Google Admin untuk mengubah menu dan daftar tenaga kerja.
        </p>
      </div>
    );
  }

  const openNewMenuModal = () => {
    setEditingMenuId(undefined);
    setMenuTitle('');
    setMenuShortLabel('');
    setMenuDesc('');
    setMenuIcon('ClipboardCheck');
    setMenuType('checklist');
    setMenuRoles(['PIC', 'Doctor', 'Nurse']);
    setMenuUrl('');
    setMenuSummary('');
    setMenuEnabled(true);
    setMenuOrder(customMenus.length + 1);
    setMenuModalOpen(true);
  };

  const openEditMenuModal = (menu: CustomMenuRecord) => {
    setEditingMenuId(menu.id);
    setMenuTitle(menu.title);
    setMenuShortLabel(menu.shortLabel);
    setMenuDesc(menu.description);
    setMenuIcon(menu.icon);
    setMenuType(menu.menuType);
    setMenuRoles(menu.allowedRoles);
    setMenuUrl(menu.externalUrl);
    setMenuSummary(menu.contentSummary);
    setMenuEnabled(menu.enabled);
    setMenuOrder(menu.sortOrder);
    setMenuModalOpen(true);
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveCustomMenu({
      id: editingMenuId,
      title: menuTitle,
      shortLabel: menuShortLabel || menuTitle.slice(0, 16),
      description: menuDesc,
      icon: menuIcon,
      menuType,
      allowedRoles: menuRoles.includes('PIC') ? menuRoles : ['PIC', ...menuRoles],
      externalUrl: menuUrl,
      contentSummary: menuSummary,
      enabled: menuEnabled,
      sortOrder: Number(menuOrder) || 1,
    });
    setMenuModalOpen(false);
  };

  const openBuiltinModal = (key: CustomizableBuiltinKey) => {
    const info = getBuiltinModuleDisplay(key, moduleOverrides);
    setBuiltinModalKey(key);
    setBuiltinLabel(info.label);
    setBuiltinDesc(info.desc);
    setBuiltinRoles(info.allowedRoles.includes('PIC') ? info.allowedRoles : ['PIC', ...info.allowedRoles]);
    setBuiltinEnabled(info.enabled);
  };

  const handleSaveBuiltin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!builtinModalKey) return;
    await saveModuleOverride({
      moduleKey: builtinModalKey,
      customLabel: builtinLabel,
      customDesc: builtinDesc,
      allowedRoles: builtinRoles.includes('PIC') ? builtinRoles : ['PIC', ...builtinRoles],
      enabled: builtinEnabled,
    });
    setBuiltinModalKey(null);
  };

  const openNewStaffModal = () => {
    setEditingStaffId(undefined);
    setStaffCode('');
    setStaffEmail('');
    setStaffName('');
    setStaffRole('Doctor');
    setStaffDept('Poli Umum & IGD');
    setStaffShift('Shift Pagi (07:00 - 15:00)');
    setStaffNewPin('');
    setStaffActive(true);
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (st: StaffMemberRecord) => {
    setEditingStaffId(st.id);
    setStaffCode(st.staffCode);
    setStaffEmail(st.email || '');
    setStaffName(st.fullName);
    setStaffRole(st.picRole);
    setStaffDept(st.department);
    setStaffShift(st.shiftLabel);
    setStaffNewPin('');
    setStaffActive(st.active);
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveStaffMember({
      id: editingStaffId,
      staffCode,
      email: staffEmail,
      fullName: staffName,
      picRole: staffRole,
      department: staffDept,
      shiftLabel: staffShift,
      active: staffActive,
      newPin: staffNewPin.trim() || undefined,
    });
    setStaffModalOpen(false);
  };

  const toggleRoleInList = (role: PicRole, list: PicRole[], setter: (next: PicRole[]) => void) => {
    if (role === 'PIC') return; // PIC always has access
    if (list.includes(role)) {
      setter(list.filter((r) => r !== role));
    } else {
      setter([...list, role]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header & Policy Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Admin Sistem, Menu Custom & Pengawasan Data
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Sesi:{' '}
              <span className="font-medium text-emerald-700">
                {isCloudAdmin
                  ? `Cloud Admin (${activeSessionEmail || ADMIN_EMAIL})`
                  : `Local Host Admin (${activeSessionEmail || clinicSettings.adminEmail || ADMIN_EMAIL})`}
              </span>
              {' · '}Penyimpanan Cloud khusus email Admin ({ADMIN_EMAIL}), backup lokal tersedia dalam Excel (.xlsx).
            </p>
            <p className="text-[11px] text-slate-500">
              Kebijakan akses: Login Email Wajib Aktif untuk seluruh staf
              {lastExcelExportAt ? ` · Ekspor Excel terakhir pukul ${lastExcelExportAt}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              exportAllToExcel();
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ekspor Semua Data (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={logoutLocalAdmin}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Sesi Admin</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('custom')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors ${
            tab === 'custom'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Menu Custom Website ({customMenus.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('builtin')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors ${
            tab === 'builtin'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Menu Bawaan per Peran</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors ${
            tab === 'staff'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Tenaga Kerja & PIN ({staffMembers.length})</span>
        </button>
      </div>

      {/* TAB 1: CUSTOM MENUS */}
      {tab === 'custom' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Tambahkan halaman menu custom (checklist SOP, papan jadwal/info, atau tautan portal) dan pilih peran staf yang dapat melihatnya.
            </p>
            <button
              type="button"
              onClick={openNewMenuModal}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Menu Custom</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...customMenus]
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((menu) => (
                <div
                  key={menu.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                        <CustomMenuIcon iconKey={menu.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display text-sm font-semibold text-slate-900 truncate">
                            {menu.title}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span
                            className={`text-xs font-medium ${
                              menu.enabled ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {menu.enabled ? 'Aktif' : 'Disembunyikan'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {menu.description || 'Menu custom klinik'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-400 shrink-0">
                      #{menu.sortOrder}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div>
                      Tipe:{' '}
                      <span className="font-medium text-slate-800">
                        {menu.menuType === 'checklist'
                          ? 'Checklist / SOP'
                          : menu.menuType === 'board'
                            ? 'Papan Jadwal & Info'
                            : 'Tautan Eksternal'}
                      </span>
                    </div>
                    <div>
                      Peran:{' '}
                      <span className="font-medium text-slate-800">
                        {menu.allowedRoles.join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigateModule(`custom:${menu.id}`)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 rounded-lg hover:bg-sky-100"
                    >
                      Buka Menu
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditMenuModal(menu)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({ type: 'menu', id: menu.id, label: menu.title })
                        }
                        aria-label={`Hapus menu ${menu.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-rose-600 border border-rose-200 rounded-lg hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 2: BUILT-IN MODULE CUSTOMIZER */}
      {tab === 'builtin' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Ubah nama menu bawaan atau atur peran mana saja yang boleh mengakses modul tersebut secara berkala.
            </p>
            <button
              type="button"
              onClick={() => void resetModuleOverrides()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset ke Default</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {BUILTIN_KEYS.map((key) => {
              const info = getBuiltinModuleDisplay(key, moduleOverrides);
              return (
                <div
                  key={key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {info.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">({key})</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-medium ${
                          info.enabled ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {info.enabled ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">{info.desc}</div>
                    <div className="text-[11px] text-slate-600">
                      Peran diizinkan: <span className="font-medium">{info.allowedRoles.join(', ')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openBuiltinModal(key)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Atur Menu & Peran</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: STAFF ACCOUNTS & PINS */}
      {tab === 'staff' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Kelola email login tenaga kerja klinik, unit jaga, peran akses, serta aktivasi/reset PIN masing-masing staf.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {staffMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDelete({
                      type: 'staff_all',
                      id: 'all',
                      label: `semua (${staffMembers.length}) akun tenaga kerja terdaftar`,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Semua Akun</span>
                </button>
              )}
              <button
                type="button"
                onClick={openNewStaffModal}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambah Tenaga Kerja</span>
              </button>
            </div>
          </div>

          {staffMembers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">
                Belum ada akun tenaga kerja terdaftar
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Seluruh akun contoh telah dihapus. Klik &ldquo;Tambah Tenaga Kerja&rdquo; untuk mendaftarkan email staf klinik Anda yang sebenarnya.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {staffMembers.map((st) => (
              <div
                key={st.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-sky-700">
                      {st.staffCode}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-medium text-sm text-slate-900">{st.fullName}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs font-medium text-slate-600">{st.picRole}</span>
                    {!st.active && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-rose-700">Nonaktif</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
                    <span className="font-mono text-slate-700">{st.email || 'Belum ada email'}</span>
                    <span>·</span>
                    <span>{st.department}</span>
                    <span>·</span>
                    <span>{st.shiftLabel}</span>
                    <span>·</span>
                    <span className={st.pinConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                      {st.pinConfigured ? 'PIN aktif' : 'Menunggu aktivasi PIN pertama'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditStaffModal(st)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void resetStaffPin(st.id)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Reset PIN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({ type: 'staff', id: st.id, label: st.fullName })
                    }
                    aria-label={`Hapus ${st.fullName}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center text-rose-600 border border-rose-200 rounded-lg hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* Modal: Add/Edit Custom Menu */}
      <ModalSheet
        open={menuModalOpen}
        onClose={() => setMenuModalOpen(false)}
        title={editingMenuId ? 'Edit Menu Custom' : 'Tambah Menu Custom Website'}
        subtitle="Muncul di sidebar & dashboard sesuai peran yang dipilih"
      >
        <form onSubmit={handleSaveMenu} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Judul Menu</label>
              <input
                type="text"
                value={menuTitle}
                onChange={(e) => setMenuTitle(e.target.value)}
                placeholder="Contoh: SOP Evakuasi Laut"
                required
                maxLength={80}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Label Singkat (HP)
              </label>
              <input
                type="text"
                value={menuShortLabel}
                onChange={(e) => setMenuShortLabel(e.target.value)}
                placeholder="Contoh: Evakuasi"
                required
                maxLength={24}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi Singkat</label>
            <input
              type="text"
              value={menuDesc}
              onChange={(e) => setMenuDesc(e.target.value)}
              placeholder="Keterangan singkat yang tampil di kartu dashboard"
              maxLength={200}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipe Halaman</label>
              <select
                value={menuType}
                onChange={(e) => setMenuType(e.target.value as CustomMenuType)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="checklist">Checklist / SOP</option>
                <option value="board">Papan Jadwal & Info</option>
                <option value="link">Tautan Portal Eksternal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ikon Menu</label>
              <select
                value={menuIcon}
                onChange={(e) => setMenuIcon(e.target.value as CustomMenuIconKey)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                {CUSTOM_MENU_ICONS.map((ic) => (
                  <option key={ic.key} value={ic.key}>
                    {ic.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Urutan Tampil</label>
              <input
                type="number"
                min={1}
                max={999}
                value={menuOrder}
                onChange={(e) => setMenuOrder(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          {menuType === 'link' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                URL Tautan (wajib https://)
              </label>
              <input
                type="url"
                value={menuUrl}
                onChange={(e) => setMenuUrl(e.target.value)}
                placeholder="https://..."
                maxLength={300}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Panduan / Catatan Halaman
            </label>
            <textarea
              rows={2}
              value={menuSummary}
              onChange={(e) => setMenuSummary(e.target.value)}
              placeholder="Instruksi atau SOP yang tampil di bagian atas halaman menu..."
              maxLength={1000}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Peran Tenaga Kerja yang Dapat Mengakses
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_ROLES.map((role) => {
                const checked = role === 'PIC' || menuRoles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={role === 'PIC'}
                    onClick={() => toggleRoleInList(role, menuRoles, setMenuRoles)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
                      checked
                        ? 'bg-sky-50 border-sky-300 text-sky-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>{role}</span>
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={menuEnabled}
              onChange={(e) => setMenuEnabled(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Tampilkan menu ini di sistem</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMenuModalOpen(false)}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Simpan Menu Custom
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Edit Built-in Module */}
      <ModalSheet
        open={Boolean(builtinModalKey)}
        onClose={() => setBuiltinModalKey(null)}
        title={`Atur Menu: ${builtinModalKey ? DEFAULT_BUILTIN_LABELS[builtinModalKey].label : ''}`}
        subtitle="Ubah nama menu atau peran yang dapat mengakses secara berkala"
      >
        <form onSubmit={handleSaveBuiltin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Tampilan Menu</label>
            <input
              type="text"
              value={builtinLabel}
              onChange={(e) => setBuiltinLabel(e.target.value)}
              required
              maxLength={60}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi Kartu</label>
            <input
              type="text"
              value={builtinDesc}
              onChange={(e) => setBuiltinDesc(e.target.value)}
              maxLength={160}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Peran yang Diizinkan
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_ROLES.map((role) => {
                const checked = role === 'PIC' || builtinRoles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={role === 'PIC'}
                    onClick={() => toggleRoleInList(role, builtinRoles, setBuiltinRoles)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
                      checked
                        ? 'bg-sky-50 border-sky-300 text-sky-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>{role}</span>
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={builtinEnabled}
              onChange={(e) => setBuiltinEnabled(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Aktifkan modul ini</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBuiltinModalKey(null)}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Simpan Perubahan
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Add/Edit Staff Member */}
      <ModalSheet
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editingStaffId ? 'Edit Tenaga Kerja' : 'Tambah Akun Tenaga Kerja'}
        subtitle="Setiap tenaga kerja masuk menggunakan Email terdaftar dan PIN pribadi"
      >
        <form onSubmit={handleSaveStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kode Staf (huruf/angka)
              </label>
              <input
                type="text"
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value)}
                placeholder="Contoh: DOC-03"
                required
                minLength={2}
                maxLength={32}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Peran Sistem</label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as PicRole)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email Login Staf (Wajib)
            </label>
            <input
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="nama.staf@giliclinic.id"
              required
              maxLength={120}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap & Gelar</label>
            <input
              type="text"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Contoh: dr. Wayan Pratama"
              required
              maxLength={120}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit / Bagian</label>
              <input
                type="text"
                value={staffDept}
                onChange={(e) => setStaffDept(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jadwal Shift</label>
              <input
                type="text"
                value={staffShift}
                onChange={(e) => setStaffShift(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {editingStaffId
                ? 'Setel PIN Baru (opsional, kosongkan jika tetap)'
                : 'PIN Awal (opsional — jika kosong, staf buat PIN saat login pertama)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={staffNewPin}
              onChange={(e) => setStaffNewPin(e.target.value)}
              placeholder="4–16 karakter"
              minLength={4}
              maxLength={16}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={staffActive}
              onChange={(e) => setStaffActive(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            <span>Akun aktif (dapat digunakan untuk login)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Simpan Data Staf
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Confirm Deletion */}
      <ModalSheet
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Konfirmasi Hapus"
        maxWidthClass="max-w-sm"
      >
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Apakah Anda yakin ingin menghapus <strong>{confirmDelete.label}</strong>? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDelete.type === 'menu') {
                    void deleteCustomMenu(confirmDelete.id);
                  } else if (confirmDelete.type === 'staff_all') {
                    void clearAllStaffMembers();
                  } else {
                    void deleteStaffMember(confirmDelete.id);
                  }
                  setConfirmDelete(null);
                }}
                className="min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
