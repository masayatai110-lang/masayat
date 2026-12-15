import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Database,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  LayoutGrid,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_BUILTIN_LABELS,
  getBuiltinModuleDisplay,
  type CustomizableBuiltinKey,
} from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import {
  ADMIN_EMAIL,
  type ClinicMemberRecord,
  type CustomMenuIconKey,
  type CustomMenuRecord,
  type CustomMenuType,
  type MemberApprovalStatus,
  type ModuleKey,
  type PicRole,
} from '../../types/clinic';
import { CUSTOM_MENU_ICONS, CustomMenuIcon } from '../CustomIcon';
import { ModalSheet } from '../ModalSheet';

interface AdminMenuViewProps {
  onNavigateModule: (mod: ModuleKey) => void;
}

const ALL_ROLES: PicRole[] = ['PIC', 'Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];
const STAFF_ONLY_ROLES: PicRole[] = ['Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];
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
    user,
    isAdminMode,
    cloudSeeded,
    activeSessionEmail,
    clinicMembers,
    memberContacts,
    customMenus,
    moduleOverrides,
    lastExcelExportAt,
    exportAllToExcel,
    seedCloudWorkspace,
    saveCustomMenu,
    deleteCustomMenu,
    saveModuleOverride,
    resetModuleOverrides,
    approveClinicMember,
    rejectClinicMember,
    updateClinicMember,
    deleteClinicMember,
    resetMemberPin,
  } = useClinic();

  const pendingMembersCount = clinicMembers.filter((m) => m.approvalStatus === 'pending').length;
  const [tab, setTab] = useState<'custom' | 'builtin' | 'members'>(
    pendingMembersCount > 0 ? 'members' : 'custom'
  );
  const [memberFilter, setMemberFilter] = useState<'all' | 'pending' | 'approved' | 'inactive'>('all');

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

  // Member Editor Modal State
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | undefined>(undefined);
  const [memberCode, setMemberCode] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<PicRole>('Doctor');
  const [memberDept, setMemberDept] = useState('Poli Umum & IGD');
  const [memberShift, setMemberShift] = useState('Shift Pagi (07:00 - 15:00)');
  const [memberActive, setMemberActive] = useState(true);
  const [memberApprovalStatus, setMemberApprovalStatus] = useState<MemberApprovalStatus>('approved');

  // Delete confirmation Modal
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'menu' | 'member';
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
          Masuk dengan akun Google Admin ({ADMIN_EMAIL}) untuk mengubah menu custom, mengatur akses peran, atau mengelola anggota tim.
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
    setBuiltinRoles(
      info.allowedRoles.includes('PIC') ? info.allowedRoles : ['PIC', ...info.allowedRoles]
    );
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

  const openEditMemberModal = (m: ClinicMemberRecord) => {
    setEditingMemberId(m.id);
    setMemberCode(m.staffCode);
    setMemberName(m.displayName);
    setMemberRole(m.picRole);
    setMemberDept(m.department);
    setMemberShift(m.shiftLabel);
    setMemberActive(m.active);
    setMemberApprovalStatus(m.approvalStatus || (m.active ? 'approved' : 'pending'));
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMemberId) return;
    await updateClinicMember(editingMemberId, {
      staffCode: memberCode,
      displayName: memberName,
      picRole: memberRole,
      department: memberDept,
      shiftLabel: memberShift,
      active: memberActive,
      approvalStatus: memberActive ? 'approved' : memberApprovalStatus,
    });
    setMemberModalOpen(false);
  };

  const toggleRoleInList = (
    role: PicRole,
    list: PicRole[],
    setter: (next: PicRole[]) => void
  ) => {
    if (role === 'PIC') return;
    if (list.includes(role)) {
      setter(list.filter((r) => r !== role));
    } else {
      setter([...list, role]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header & Unified Cloud Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Admin Sistem, Menu Custom & Pengawasan Data Terpadu
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Admin aktif:{' '}
              <span className="font-medium text-emerald-700">
                {activeSessionEmail || ADMIN_EMAIL}
              </span>
              {' · '}Semua perangkat tenaga kerja langsung bergabung dan menyinkronkan data ke satu Cloud Firestore klinik.
            </p>
            <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-emerald-600 inline" />
              <span>Cloud Terpadu Aktif · Pendaftaran mandiri terbuka untuk staf terverifikasi</span>
              {lastExcelExportAt ? ` · Ekspor Excel terakhir pukul ${lastExcelExportAt}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!cloudSeeded && (
            <button
              type="button"
              onClick={() => void seedCloudWorkspace()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors"
            >
              <Database className="w-4 h-4" />
              <span>Muat Data Contoh Klinik</span>
            </button>
          )}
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
          onClick={() => setTab('members')}
          className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors ${
            tab === 'members'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Pengawasan Pegawai ({clinicMembers.length})</span>
          {pendingMembersCount > 0 && (
            <span
              className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                tab === 'members'
                  ? 'bg-amber-300 text-slate-900'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pendingMembersCount} Baru
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: CUSTOM MENUS */}
      {tab === 'custom' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Tambahkan menu custom (checklist SOP, papan jadwal/info, atau tautan portal) yang otomatis muncul di semua perangkat sesuai peran staf.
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

          {customMenus.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-900">Belum ada menu custom</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Klik &ldquo;Tambah Menu Custom&rdquo; untuk membuat halaman SOP atau jadwal baru yang langsung tampil di seluruh perangkat staf.
              </p>
            </div>
          ) : (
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
          )}
        </div>
      )}

      {/* TAB 2: BUILT-IN MODULE CUSTOMIZER */}
      {tab === 'builtin' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600">
              Ubah nama menu bawaan atau atur peran mana saja yang boleh mengakses modul tersebut di seluruh perangkat.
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
                      Peran diizinkan:{' '}
                      <span className="font-medium">{info.allowedRoles.join(', ')}</span>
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

      {/* TAB 3: SUPERVISED MULTI-DEVICE CLINIC MEMBERS */}
      {tab === 'members' && (() => {
        const pendingMembers = clinicMembers.filter((m) => m.approvalStatus === 'pending');
        const approvedActiveMembers = clinicMembers.filter(
          (m) => m.active && m.approvalStatus === 'approved'
        );
        const inactiveOrRejectedMembers = clinicMembers.filter(
          (m) => !m.active && m.approvalStatus !== 'pending'
        );

        const filteredMembers = clinicMembers.filter((m) => {
          if (memberFilter === 'pending') return m.approvalStatus === 'pending';
          if (memberFilter === 'approved') return m.active && m.approvalStatus === 'approved';
          if (memberFilter === 'inactive') return !m.active && m.approvalStatus !== 'pending';
          return true;
        });

        return (
          <div className="space-y-4">
            <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-xl text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">
                Pengawasan Pendaftaran Mandiri Tenaga Kerja (Akun Admin Tunggal: {ADMIN_EMAIL})
              </div>
              <p>
                Hanya terdapat 1 akun Admin utama ({ADMIN_EMAIL}). Dokter, Perawat, Farmasi, Kasir, dan Analis Lab mendaftar mandiri sebagai tenaga kerja dan berstatus{' '}
                <strong>Menunggu Persetujuan</strong> sampai Anda klik{' '}
                <strong>Setujui &amp; Aktifkan</strong>.
              </p>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-amber-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Menunggu Persetujuan</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-amber-700">
                  {pendingMembers.length}
                </div>
              </div>
              <div className="bg-white border border-emerald-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Pegawai Aktif Diizinkan</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700">
                  {approvedActiveMembers.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Ditolak / Dinonaktifkan</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-700">
                  {inactiveOrRejectedMembers.length}
                </div>
              </div>
            </div>

            {/* Pending Registration Queue */}
            {pendingMembers.length > 0 && (
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-amber-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Pendaftaran Baru Menunggu Persetujuan Admin ({pendingMembers.length})</span>
                  </div>
                </div>
                <div className="divide-y divide-amber-200 bg-white">
                  {pendingMembers.map((m) => {
                    const contact = memberContacts[m.uid];
                    return (
                      <div
                        key={m.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-sky-700">
                              {m.staffCode}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-semibold text-sm text-slate-900">{m.displayName}</span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-xs font-medium text-slate-700">
                              Mengajukan peran: {m.picRole}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap gap-x-2 gap-y-0.5">
                            {contact?.email && (
                              <span className="font-mono text-slate-800">{contact.email}</span>
                            )}
                            {contact?.phone && (
                              <>
                                <span>·</span>
                                <span className="font-mono">{contact.phone}</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{m.department}</span>
                            <span>·</span>
                            <span>{m.shiftLabel}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void approveClinicMember(m.id)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Setujui &amp; Aktifkan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditMemberModal(m)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Ubah Peran</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void rejectClinicMember(m.id)}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filter Strip */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'all', label: `Semua (${clinicMembers.length})` },
                  { key: 'pending', label: `Menunggu (${pendingMembers.length})` },
                  { key: 'approved', label: `Aktif (${approvedActiveMembers.length})` },
                  { key: 'inactive', label: `Nonaktif / Ditolak (${inactiveOrRejectedMembers.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setMemberFilter(f.key)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    memberFilter === f.key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredMembers.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                <Users className="w-7 h-7 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-900">
                  Tidak ada data pegawai pada filter ini
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Pegawai yang mendaftar mandiri menggunakan email Google akan langsung tercatat di daftar pengawasan ini.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                {filteredMembers.map((m) => {
                  const isSelf = m.uid === user?.uid;
                  const contact = memberContacts[m.uid];
                  const statusLabel = m.active
                    ? 'Aktif (Disetujui)'
                    : m.approvalStatus === 'pending'
                      ? 'Menunggu Persetujuan'
                      : m.approvalStatus === 'rejected'
                        ? 'Ditolak'
                        : 'Nonaktif';
                  const statusCls = m.active
                    ? 'text-emerald-700'
                    : m.approvalStatus === 'pending'
                      ? 'text-amber-700'
                      : 'text-rose-700';

                  return (
                    <div
                      key={m.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-sky-700">
                            {m.staffCode}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-medium text-sm text-slate-900">{m.displayName}</span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-xs font-medium text-slate-700">{m.picRole}</span>
                          {m.role === 'admin' && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="text-xs font-semibold text-amber-700">Admin</span>
                            </>
                          )}
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className={`text-xs font-semibold ${statusCls}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-x-2 gap-y-0.5">
                          {contact?.email && (
                            <>
                              <span className="font-mono text-slate-700">{contact.email}</span>
                              <span>·</span>
                            </>
                          )}
                          <span>{m.department}</span>
                          <span>·</span>
                          <span>{m.shiftLabel}</span>
                          <span>·</span>
                          <span className={contact?.pinConfigured ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                            {contact?.pinConfigured ? 'PIN Aktif' : 'PIN Belum Diatur'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isSelf && !m.active && (
                          <button
                            type="button"
                            onClick={() => void approveClinicMember(m.id)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{m.approvalStatus === 'pending' ? 'Setujui' : 'Aktifkan'}</span>
                          </button>
                        )}
                        {!isSelf && m.active && (
                          <button
                            type="button"
                            onClick={() => void rejectClinicMember(m.id)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Nonaktifkan</span>
                          </button>
                        )}
                        {m.active && contact?.pinConfigured && (
                          <button
                            type="button"
                            onClick={() => void resetMemberPin(m.uid)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                            title="Reset PIN agar pegawai membuat PIN baru"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset PIN</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditMemberModal(m)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                type: 'member',
                                id: m.id,
                                label: m.displayName,
                              })
                            }
                            aria-label={`Hapus akses ${m.displayName}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-rose-600 border border-rose-200 rounded-lg hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Modal: Add/Edit Custom Menu */}
      <ModalSheet
        open={menuModalOpen}
        onClose={() => setMenuModalOpen(false)}
        title={editingMenuId ? 'Edit Menu Custom' : 'Tambah Menu Custom Website'}
        subtitle="Muncul di sidebar & dashboard semua perangkat sesuai peran yang dipilih"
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
        subtitle="Ubah nama menu atau peran yang dapat mengakses di seluruh perangkat"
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

      {/* Modal: Edit Joined Clinic Member */}
      <ModalSheet
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title="Ubah Peran & Status Tenaga Kerja"
        subtitle="Perubahan langsung tersinkron ke perangkat staf bersangkutan"
      >
        <form onSubmit={handleSaveMember} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kode Staf</label>
              <input
                type="text"
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                required
                minLength={2}
                maxLength={32}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Peran Sistem</label>
              <select
                value={memberRole}
                disabled={editingMemberId === user?.uid}
                onChange={(e) => setMemberRole(e.target.value as PicRole)}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600 disabled:bg-slate-50"
              >
                {(editingMemberId === user?.uid ? ['PIC' as PicRole] : STAFF_ONLY_ROLES).map((r) => (
                  <option key={r} value={r}>
                    {r === 'PIC' ? 'PIC (Admin Tunggal)' : r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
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
                value={memberDept}
                onChange={(e) => setMemberDept(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jadwal Shift</label>
              <input
                type="text"
                value={memberShift}
                onChange={(e) => setMemberShift(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status Persetujuan Admin
              </label>
              <select
                value={memberActive ? 'approved' : memberApprovalStatus}
                onChange={(e) => {
                  const val = e.target.value as MemberApprovalStatus;
                  setMemberApprovalStatus(val);
                  setMemberActive(val === 'approved');
                }}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
              >
                <option value="approved">Disetujui &amp; Aktif</option>
                <option value="pending">Menunggu Persetujuan</option>
                <option value="rejected">Ditolak / Nonaktif</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={memberActive}
                onChange={(e) => {
                  const next = e.target.checked;
                  setMemberActive(next);
                  setMemberApprovalStatus(next ? 'approved' : 'rejected');
                }}
                className="rounded border-slate-300 text-sky-600"
              />
              <span>Akun aktif (izinkan akses dashboard)</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMemberModalOpen(false)}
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
                  } else {
                    void deleteClinicMember(confirmDelete.id);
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
