import {
  ArrowRight,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  Pill,
  Stethoscope,
} from 'lucide-react';
import { getRoleAccess } from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import { formatDisplayDate, formatRupiah } from '../../utils/formatters';
import type { ModuleKey } from '../../types/clinic';

interface OverviewViewProps {
  onSelectModule: (mod: ModuleKey) => void;
  onOpenEmrPatient: (mrNumber: string) => void;
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'text-rose-700 bg-rose-50' },
  confirmed: { label: 'Confirmed', cls: 'text-amber-700 bg-amber-50' },
  waiting: { label: 'Waiting', cls: 'text-violet-700 bg-violet-50' },
  engaged: { label: 'Engaged', cls: 'text-sky-700 bg-sky-50' },
  succeed: { label: 'Succeed', cls: 'text-emerald-700 bg-emerald-50' },
};

export function OverviewView({ onSelectModule, onOpenEmrPatient }: OverviewViewProps) {
  const {
    registrations,
    invoices,
    prescriptions,
    medications,
    labOrders,
    picRole,
    user,
    isCloudMode,
    cloudSeeded,
    seedCloudWorkspace,
    signIn,
  } = useClinic();

  const roleAccess = getRoleAccess(picRole);

  const activeVisits = registrations.filter((r) => r.status !== 'succeed');
  const unpaidInvoices = invoices.filter((i) => i.status !== 'paid_off');
  const unpaidTotal = unpaidInvoices.reduce((acc, i) => acc + (i.totalAmount - i.paidAmount), 0);
  const lowStockMeds = medications.filter((m) => m.stock <= m.minStock);
  const pendingRx = prescriptions.filter((p) => p.status !== 'completed');
  const pendingLab = labOrders.filter((l) => l.status !== 'completed');

  const quickLaunchers = [
    { key: 'registration' as ModuleKey, title: 'Registrasi Pasien', desc: 'Poli Umum, IGD & AssistMe', icon: ClipboardList },
    { key: 'emr' as ModuleKey, title: 'Rekam Medis (EMR)', desc: 'Catatan SOAP & Tindakan', icon: Stethoscope },
    { key: 'laboratory' as ModuleKey, title: 'Laboratorium', desc: 'Order & Hasil Pemeriksaan', icon: FlaskConical },
    { key: 'pharmacy' as ModuleKey, title: 'Farmasi & Stok', desc: 'Antrean Resep & Defecta', icon: Pill },
    { key: 'cashier' as ModuleKey, title: 'Kasir & Tagihan', desc: 'Pembayaran & Tutup Buku', icon: CreditCard },
    { key: 'sheets' as ModuleKey, title: 'Google Sheets', desc: 'Sinkronisasi & Laporan', icon: FileSpreadsheet },
  ].filter((card) => roleAccess.allowedModules.includes(card.key));

  const metricGridClass =
    roleAccess.overviewMetrics.length === 1
      ? 'grid-cols-1'
      : roleAccess.overviewMetrics.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-2 lg:grid-cols-4';

  const launcherGridClass =
    quickLaunchers.length <= 1
      ? 'grid-cols-1'
      : quickLaunchers.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : quickLaunchers.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6';

  return (
    <div className="space-y-6">
      {/* Welcome & Cloud Prompt */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900">
            Operasional Klinik Hari Ini
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Peran aktif: <span className="font-medium text-slate-800">{picRole}</span> ({roleAccess.badgeText}) · {roleAccess.scopeDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {roleAccess.canAccessGoogleSheets && (
            <button
              type="button"
              onClick={() => onSelectModule('sheets')}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Google Sheets</span>
            </button>
          )}
          {!isCloudMode ? (
            <button
              type="button"
              onClick={signIn}
              className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap"
            >
              Sinkronkan ke Cloud (Google)
            </button>
          ) : !cloudSeeded ? (
            <button
              type="button"
              onClick={seedCloudWorkspace}
              className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
            >
              Inisialisasi Data Klinik ke Firestore
            </button>
          ) : (
            <div className="text-xs text-slate-500">
              Terhubung sebagai <span className="font-medium text-slate-800">{user?.email}</span>
            </div>
          )}
        </div>
      </div>

      {/* Role-Filtered Metric Strip */}
      <section aria-label="Ringkasan metrik klinik" className={`bg-white border border-slate-200 rounded-xl grid ${metricGridClass} divide-y sm:divide-y-0 sm:divide-x divide-slate-200`}>
        {roleAccess.overviewMetrics.includes('queue') && (
          <button
            type="button"
            onClick={() => onSelectModule('registration')}
            className="p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Antrean Kunjungan Aktif</div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {activeVisits.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Dari {registrations.length} total registrasi
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('cashier') && (
          <button
            type="button"
            onClick={() => onSelectModule('cashier')}
            className="p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Tagihan Belum Lunas</div>
            <div className="mt-2 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-900 truncate">
              {formatRupiah(unpaidTotal)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {unpaidInvoices.length} invoice menunggu pembayaran
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('pharmacy') && (
          <button
            type="button"
            onClick={() => onSelectModule('pharmacy')}
            className="p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Antrean Farmasi & Defecta</div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {pendingRx.length}
              <span className="text-sm font-normal text-slate-400"> resep</span>
            </div>
            <div className="mt-1 text-xs text-amber-700">
              {lowStockMeds.length} item stok menipis
            </div>
          </button>
        )}

        {roleAccess.overviewMetrics.includes('lab') && (
          <button
            type="button"
            onClick={() => onSelectModule('laboratory')}
            className="p-4 sm:p-5 text-left hover:bg-slate-50 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">Order Laboratorium</div>
            <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
              {pendingLab.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Dari {labOrders.length} total pemeriksaan
            </div>
          </button>
        )}
      </section>

      {/* Role-Filtered Quick Module Launchers */}
      <section aria-label="Akses cepat modul" className={`grid ${launcherGridClass} gap-3`}>
        {quickLaunchers.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelectModule(card.key)}
              className="min-h-[44px] bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-sky-300 hover:bg-sky-50/40 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 text-sky-700 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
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
          );
        })}
      </section>

      {/* Live Patient Flow List (Shown for Queue-Facing Roles) */}
      {roleAccess.showPatientFlow && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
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

          <div className="divide-y divide-slate-200">
            {registrations.slice(0, 5).map((reg) => {
              const st = STATUS_STYLE[reg.status] || STATUS_STYLE.pending;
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
                    <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${st.cls}`}>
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
        </section>
      )}
    </div>
  );
}
