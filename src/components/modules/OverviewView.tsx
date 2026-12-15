import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Pill,
  Settings,
  Stethoscope,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import clinicHeroPhoto from '../../assets/images/clinic_hero_dashboard_1797306086345.jpg';
import {
  getBuiltinModuleDisplay,
  getEffectiveRoleAccess,
  type CustomizableBuiltinKey,
} from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import type { ModuleKey } from '../../types/clinic';
import { formatDisplayDate, formatRupiah } from '../../utils/formatters';
import { CustomMenuIcon } from '../CustomIcon';

interface OverviewViewProps {
  onSelectModule: (mod: ModuleKey) => void;
  onOpenEmrPatient: (mrNumber: string) => void;
  onOpenAuthModal: (tab?: 'staff' | 'admin') => void;
}

const STATUS_META: {
  key: 'pending' | 'confirmed' | 'waiting' | 'engaged' | 'succeed';
  label: string;
  textCls: string;
  barCls: string;
}[] = [
  { key: 'pending', label: 'Pending', textCls: 'text-rose-700', barCls: 'bg-rose-500' },
  { key: 'confirmed', label: 'Confirmed', textCls: 'text-amber-700', barCls: 'bg-amber-500' },
  { key: 'waiting', label: 'Waiting', textCls: 'text-violet-700', barCls: 'bg-violet-500' },
  { key: 'engaged', label: 'Engaged', textCls: 'text-sky-700', barCls: 'bg-sky-600' },
  { key: 'succeed', label: 'Succeed', textCls: 'text-emerald-700', barCls: 'bg-emerald-600' },
];

const BUILTIN_ICONS: Record<CustomizableBuiltinKey, React.ComponentType<{ className?: string }>> = {
  registration: ClipboardList,
  emr: Stethoscope,
  laboratory: FlaskConical,
  pharmacy: Pill,
  cashier: CreditCard,
  sheets: FileSpreadsheet,
};

export function OverviewView({
  onSelectModule,
  onOpenEmrPatient,
  onOpenAuthModal,
}: OverviewViewProps) {
  const {
    patients,
    registrations,
    emrNotes,
    invoices,
    prescriptions,
    medications,
    labOrders,
    clinicMembers,
    memberContacts,
    currentMember,
    activeSessionEmail,
    isAdminMode,
    isCloudAdmin,
    moduleOverrides,
    customMenus,
    picRole,
    cloudSeeded,
    lastExcelExportAt,
    exportAllToExcel,
    approveClinicMember,
    rejectClinicMember,
    seedCloudWorkspace,
  } = useClinic();

  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const roleAccess = getEffectiveRoleAccess(picRole, moduleOverrides, customMenus, isAdminMode);

  const activeVisits = registrations.filter((r) => r.status !== 'succeed');
  const completedVisits = registrations.filter((r) => r.status === 'succeed');
  const waitingVisits = registrations.filter((r) => r.status === 'waiting' || r.status === 'engaged');
  const draftEmrCount = emrNotes.filter((n) => n.status === 'draft').length;
  const unpaidInvoices = invoices.filter((i) => i.status !== 'paid_off');
  const unpaidTotal = unpaidInvoices.reduce((acc, i) => acc + (i.totalAmount - i.paidAmount), 0);
  const paidTodayTotal = invoices
    .filter((i) => i.status === 'paid_off')
    .reduce((acc, i) => acc + i.paidAmount, 0);
  const lowStockMeds = medications.filter((m) => m.stock <= m.minStock);
  const pendingRx = prescriptions.filter((p) => p.status !== 'completed');
  const pendingLab = labOrders.filter((l) => l.status !== 'completed');
  const activeMembersCount = clinicMembers.filter((m) => m.active).length;
  const pendingMembers = clinicMembers.filter((m) => m.approvalStatus === 'pending');

  const totalRegistrations = registrations.length;
  const completionPct =
    totalRegistrations > 0 ? Math.round((completedVisits.length / totalRegistrations) * 100) : 0;

  const builtinCards = (
    ['registration', 'emr', 'laboratory', 'pharmacy', 'cashier', 'sheets'] as CustomizableBuiltinKey[]
  )
    .filter((key) => roleAccess.allowedModules.includes(key))
    .map((key) => {
      const display = getBuiltinModuleDisplay(key, moduleOverrides);
      const Icon = BUILTIN_ICONS[key];
      return {
        key: key as ModuleKey,
        title: display.label,
        desc: display.desc,
        iconNode: <Icon className="w-4 h-4" />,
        isCustom: false,
      };
    });

  const customCards = [...customMenus]
    .filter((menu) => menu.enabled && (picRole === 'PIC' || menu.allowedRoles.includes(picRole)))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((menu) => ({
      key: `custom:${menu.id}` as ModuleKey,
      title: menu.title,
      desc: menu.description || 'Menu custom klinik',
      iconNode: <CustomMenuIcon iconKey={menu.icon} className="w-4 h-4" />,
      isCustom: true,
    }));

  const quickLaunchers = [
    ...builtinCards,
    ...customCards,
    ...(isAdminMode
      ? [
          {
            key: 'admin' as ModuleKey,
            title: 'Admin & Menu Custom',
            desc: 'Atur menu berkala & anggota klinik',
            iconNode: <Settings className="w-4 h-4" />,
            isCustom: false,
          },
        ]
      : []),
  ];

  const metricGridClass =
    roleAccess.overviewMetrics.length === 1
      ? 'grid-cols-1'
      : roleAccess.overviewMetrics.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  const launcherGridClass =
    quickLaunchers.length <= 1
      ? 'grid-cols-1'
      : quickLaunchers.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : quickLaunchers.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const renderStaffFocusMessage = () => {
    if (picRole === 'Doctor') {
      return `${waitingVisits.length} pasien menunggu pemeriksaan · ${draftEmrCount} catatan EMR draft · ${pendingLab.length} order lab aktif.`;
    }
    if (picRole === 'Nurse') {
      return `${activeVisits.length} pasien dalam alur kunjungan · ${draftEmrCount} triase / vital draft aktif.`;
    }
    if (picRole === 'Pharmacist') {
      return `${pendingRx.length} antrean resep perlu disiapkan · ${lowStockMeds.length} item obat/alkes mendekati stok minimum.`;
    }
    if (picRole === 'Cashier') {
      return `${unpaidInvoices.length} tagihan belum lunas (${formatRupiah(unpaidTotal)}) · Total transaksi lunas ${formatRupiah(paidTodayTotal)}.`;
    }
    if (picRole === 'Lab Analyst') {
      return `${pendingLab.length} order pemeriksaan menunggu pemrosesan & input hasil laboratorium.`;
    }
    return `${activeMembersCount} pegawai aktif · ${pendingMembers.length} menunggu persetujuan · ${customMenus.filter((m) => m.enabled).length} menu custom aktif.`;
  };

  return (
    <div className="space-y-6">
      {/* Editorial Coastal Clinic Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-600">
              <span className="text-sky-700 font-semibold">
                {picRole} · {roleAccess.badgeText}
              </span>
              {currentMember && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">{currentMember.staffCode}</span>
                </>
              )}
              {activeSessionEmail && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700 truncate">{activeSessionEmail}</span>
                </>
              )}
            </div>

            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {currentMember
                  ? `Selamat Bertugas, ${currentMember.displayName}`
                  : isAdminMode
                    ? 'Pusat Kendali Admin & PIC Klinik'
                    : 'Operasional Klinik Terpadu'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
                {currentMember
                  ? `${currentMember.department} · ${currentMember.shiftLabel}`
                  : roleAccess.scopeDescription}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-xs sm:text-sm text-slate-700">
              <UserCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>{renderStaffFocusMessage()}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                exportAllToExcel();
              }}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Unduh Excel Terpadu (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuthModal('staff')}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Profil & Akun</span>
            </button>

            {isAdminMode && (
              <button
                type="button"
                onClick={() => onSelectModule('admin')}
                className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>Kelola Menu & Tim</span>
              </button>
            )}

            {isCloudAdmin && !cloudSeeded && (
              <button
                type="button"
                onClick={() => void seedCloudWorkspace()}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>Muat Data Awal Klinik ke Cloud</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Hero Visual */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 min-h-[220px] lg:min-h-0 bg-gradient-to-br from-sky-900 via-teal-900 to-slate-950">
          {!heroImageFailed ? (
            <img
              src={clinicHeroPhoto}
              alt="Gili Emergency Medical Clinic Gili Trawangan"
              referrerPolicy="no-referrer"
              onError={() => setHeroImageFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center opacity-20">
              <svg viewBox="0 0 120 120" className="w-28 h-28 text-sky-200 fill-current" aria-hidden="true">
                <rect x="48" y="18" width="24" height="84" rx="4" />
                <rect x="18" y="48" width="84" height="24" rx="4" />
              </svg>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20" />

          <div className="relative h-full p-5 flex flex-col justify-between text-white">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-sky-100">
              <span>Gili Trawangan · Layanan 24 Jam</span>
              <span className="font-mono tabular-nums">{completionPct}% Kunjungan Selesai</span>
            </div>

            <div className="space-y-1.5 pt-14">
              <div className="text-xs font-medium text-sky-200">
                Penyimpanan Cloud Terpadu Multi-Perangkat
              </div>
              <div className="font-display text-base sm:text-lg font-semibold leading-snug">
                Sinkronisasi Real-Time Semua Aktivitas Klinik
              </div>
              <p className="text-xs text-slate-200/90">
                Seluruh aktivitas dari laptop, tablet, dan HP staf langsung tergabung menjadi satu basis data klinik terpadu di Cloud.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Admin Supervision Banner: Pending Employee Registrations */}
      {isAdminMode && (
        <section
          aria-label="Pengawasan pendaftaran pegawai"
          className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
            pendingMembers.length > 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  pendingMembers.length > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-sky-50 text-sky-700'
                }`}
              >
                {pendingMembers.length > 0 ? (
                  <Clock className="w-4 h-4" />
                ) : (
                  <Users className="w-4 h-4" />
                )}
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900">
                  {pendingMembers.length > 0
                    ? `${pendingMembers.length} Pendaftaran Akun Pegawai Menunggu Persetujuan`
                    : 'Pengawasan Pegawai Terdaftar'}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {pendingMembers.length > 0
                    ? 'Pegawai mendaftar sendiri dari perangkat mereka. Setujui akun yang valid sebelum mereka mengakses data klinik.'
                    : `${activeMembersCount} pegawai aktif disetujui dari total ${clinicMembers.length} akun terdaftar di klinik.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectModule('admin')}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Kelola Pengawasan Pegawai</span>
            </button>
          </div>

          {pendingMembers.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {pendingMembers.map((m) => {
                const contact = memberContacts[m.uid];
                return (
                  <div
                    key={m.id}
                    className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-mono font-semibold text-sky-700">{m.staffCode}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-semibold text-sm text-slate-900">{m.displayName}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-medium text-amber-800">Peran: {m.picRole}</span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                        {contact?.email && (
                          <span className="font-mono text-slate-700">{contact.email}</span>
                        )}
                        <span>·</span>
                        <span>{m.department}</span>
                        <span>·</span>
                        <span>{m.shiftLabel}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void approveClinicMember(m.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectClinicMember(m.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Role-Adapted KPI Cards */}
      <section aria-label="Ringkasan metrik klinik" className={`grid ${metricGridClass} gap-4`}>
        {roleAccess.overviewMetrics.includes('queue') && (
          <button
            type="button"
            onClick={() => onSelectModule('registration')}
            className="bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-sky-300 transition-colors flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Antrean Kunjungan Aktif</span>
              <ClipboardList className="w-4 h-4 text-sky-600 shrink-0" />
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
                {activeVisits.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Dari {registrations.length} total registrasi · {patients.length} pasien terdaftar
              </div>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 rounded-full transition-all"
                style={{
                  width: `${
                    totalRegistrations > 0
                      ? Math.max(8, Math.round((activeVisits.length / totalRegistrations) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('cashier') && (
          <button
            type="button"
            onClick={() => onSelectModule('cashier')}
            className="bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-sky-300 transition-colors flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Tagihan Belum Lunas</span>
              <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-900 truncate">
                {formatRupiah(unpaidTotal)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {unpaidInvoices.length} invoice menunggu · Lunas: {formatRupiah(paidTodayTotal)}
              </div>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{
                  width: `${
                    paidTodayTotal + unpaidTotal > 0
                      ? Math.max(
                          8,
                          Math.round((paidTodayTotal / (paidTodayTotal + unpaidTotal)) * 100)
                        )
                      : 100
                  }%`,
                }}
              />
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('pharmacy') && (
          <button
            type="button"
            onClick={() => onSelectModule('pharmacy')}
            className="bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-sky-300 transition-colors flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Farmasi & Stok Defecta</span>
              <Pill className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
                {pendingRx.length}
                <span className="text-sm font-normal text-slate-400"> resep</span>
              </div>
              <div className="mt-1 text-xs text-amber-700">
                {lowStockMeds.length} item obat/alkes di bawah stok minimum
              </div>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all"
                style={{
                  width: `${
                    medications.length > 0
                      ? Math.min(100, Math.max(8, Math.round((lowStockMeds.length / medications.length) * 100)))
                      : 0
                  }%`,
                }}
              />
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('lab') && (
          <button
            type="button"
            onClick={() => onSelectModule('laboratory')}
            className="bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-sky-300 transition-colors flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Order Laboratorium</span>
              <FlaskConical className="w-4 h-4 text-violet-600 shrink-0" />
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900">
                {pendingLab.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Menunggu hasil dari {labOrders.length} total order
              </div>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-violet-600 rounded-full transition-all"
                style={{
                  width: `${
                    labOrders.length > 0
                      ? Math.max(8, Math.round(((labOrders.length - pendingLab.length) / labOrders.length) * 100))
                      : 100
                  }%`,
                }}
              />
            </div>
          </button>
        )}
      </section>

      {/* Supervision & Queue Status Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Status Distribution */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Distribusi Status Kunjungan Pasien
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemantauan alur layanan terpadu dari pendaftaran hingga billing
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-700">
              {totalRegistrations} Total
            </span>
          </div>

          <div className="space-y-3">
            {STATUS_META.map((st) => {
              const count = registrations.filter((r) => r.status === st.key).length;
              const pct = totalRegistrations > 0 ? Math.round((count / totalRegistrations) * 100) : 0;
              return (
                <div key={st.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${st.textCls}`}>{st.label}</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {count} pasien · {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${st.barCls} rounded-full transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Data Supervision & Unified Cloud Archive Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Data Klinik Terpadu & Rekap Excel
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gabungan real-time seluruh aktivitas staf dari semua perangkat
                </p>
              </div>
              <Cloud className="w-5 h-5 shrink-0 text-emerald-600" />
            </div>

            <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Email Sesi Aktif</span>
                <span className="font-mono text-slate-900 truncate max-w-[210px]">
                  {activeSessionEmail || '-'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Penyimpanan Cloud</span>
                <span className="font-medium text-emerald-700">
                  Cloud Terpadu Multi-Device (Aktif)
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Total Rekaman Terpadu</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {registrations.length} Kunjungan · {emrNotes.length} EMR · {invoices.length} Invoice
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Ekspor Excel Terakhir</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {lastExcelExportAt || 'Belum diekspor sesi ini'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                exportAllToExcel();
              }}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Simpan Rekap Excel (.xlsx)</span>
            </button>

            {roleAccess.canAccessGoogleSheets && (
              <button
                type="button"
                onClick={() => onSelectModule('sheets')}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                Google Sheets
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Role-Filtered Quick Module Launchers (Built-in + Custom Menus) */}
      <section aria-label="Akses cepat modul" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-800">
            Akses Cepat Modul ({quickLaunchers.length})
          </h3>
          <span className="text-xs text-slate-500">Disesuaikan dengan peran {picRole}</span>
        </div>
        <div className={`grid ${launcherGridClass} gap-3`}>
          {quickLaunchers.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelectModule(card.key)}
              className="min-h-[44px] bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-sky-300 hover:bg-sky-50/40 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    card.isCustom
                      ? 'bg-sky-50 text-sky-700 border border-sky-200'
                      : 'bg-slate-100 text-sky-700'
                  }`}
                >
                  {card.iconNode}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold text-slate-900 truncate">
                    {card.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{card.desc}</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </section>

      {/* Live Patient Flow List (Shown for Queue-Facing Roles) */}
      {roleAccess.showPatientFlow && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Alur Kunjungan Pasien Terbaru
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {roleAccess.canOpenEmr
                  ? 'Klik pasien untuk membuka Rekam Medis Elektronik secara langsung'
                  : 'Pantau antrean pasien aktif untuk proses administrasi dan kasir'}
              </p>
            </div>
            {roleAccess.allowedModules.includes('registration') && (
              <button
                type="button"
                onClick={() => onSelectModule('registration')}
                className="text-xs font-medium text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0"
              >
                Lihat Semua Registrasi
              </button>
            )}
          </div>

          {registrations.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <p>Belum ada kunjungan pasien tercatat di Cloud terpadu.</p>
              {roleAccess.canCreateRegistration && (
                <button
                  type="button"
                  onClick={() => onSelectModule('registration')}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
                >
                  Buat Registrasi Pasien Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {registrations.slice(0, 5).map((reg) => {
                const st = STATUS_META.find((s) => s.key === reg.status) || STATUS_META[0];
                return (
                  <div
                    key={reg.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono tabular-nums text-xs font-medium text-slate-500">
                          #{reg.queueNo}
                        </span>
                        <span className="font-medium text-sm text-slate-900">{reg.patientName}</span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-xs text-slate-600">
                          {reg.mrNumber}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{reg.clinic}</span>
                        <span aria-hidden="true">·</span>
                        <span>{reg.doctorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDisplayDate(reg.visitDate)} {reg.arrivalTime}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`text-xs font-semibold ${st.textCls}`}>
                        {st.label}
                      </span>
                      {roleAccess.canOpenEmr ? (
                        <button
                          type="button"
                          onClick={() => onOpenEmrPatient(reg.mrNumber)}
                          className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          Buka EMR
                        </button>
                      ) : roleAccess.allowedModules.includes('cashier') ? (
                        <button
                          type="button"
                          onClick={() => onSelectModule('cashier')}
                          className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          Ke Kasir
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
