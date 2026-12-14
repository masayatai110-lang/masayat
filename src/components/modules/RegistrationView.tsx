import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Plus,
  QrCode,
  Search,
  Stethoscope,
} from 'lucide-react';
import { getRoleAccess } from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import { CLINIC_DOCTORS, TODAY_ISO } from '../../data/seedClinicData';
import { exportRowsToCsv, formatShortDate } from '../../utils/formatters';
import { ModalSheet } from '../ModalSheet';
import type { ModuleKey, RegistrationUnit, VisitStatus } from '../../types/clinic';

interface RegistrationViewProps {
  globalSearch: string;
  onNavigateModule: (mod: ModuleKey) => void;
  onOpenEmrPatient: (mrNumber: string) => void;
}

const UNIT_TABS: { key: RegistrationUnit; label: string }[] = [
  { key: 'outpatient', label: 'Outpatient Clinic' },
  { key: 'outpatient_lab', label: 'Outpatient Lab' },
  { key: 'assistme', label: 'AntriCepat / AssistMe' },
  { key: 'emergency', label: 'Emergency Room' },
  { key: 'inpatient', label: 'Inpatient Care' },
  { key: 'maternity', label: 'Maternity Care' },
  { key: 'healthy_visit', label: 'Healthy Visit' },
  { key: 'promotive', label: 'Promotive Preventive' },
  { key: 'group_activities', label: 'Group Activities' },
  { key: 'initial_queue', label: 'Initial Queue' },
  { key: 'queue_screening', label: 'Queue Screening' },
];

const STATUS_OPTIONS: { key: 'all' | VisitStatus; label: string; style: string }[] = [
  { key: 'all', label: 'All', style: 'text-slate-700' },
  { key: 'pending', label: 'Pending', style: 'text-rose-700' },
  { key: 'confirmed', label: 'Confirmed', style: 'text-amber-700' },
  { key: 'waiting', label: 'Waiting', style: 'text-violet-700' },
  { key: 'engaged', label: 'Engaged', style: 'text-sky-700' },
  { key: 'succeed', label: 'Succeed', style: 'text-emerald-700' },
];

const STATUS_BADGE: Record<VisitStatus, { label: string; cls: string; next?: VisitStatus; nextLabel?: string }> = {
  pending: { label: 'Pending', cls: 'bg-rose-50 text-rose-700', next: 'confirmed', nextLabel: 'Confirm' },
  confirmed: { label: 'Confirmed', cls: 'bg-amber-50 text-amber-700', next: 'waiting', nextLabel: 'Check-In' },
  waiting: { label: 'Waiting', cls: 'bg-violet-50 text-violet-700', next: 'engaged', nextLabel: 'Engage' },
  engaged: { label: 'Engaged', cls: 'bg-sky-50 text-sky-700', next: 'succeed', nextLabel: 'Complete' },
  succeed: { label: 'Succeed', cls: 'bg-emerald-50 text-emerald-700' },
};

export function RegistrationView({
  globalSearch,
  onNavigateModule,
  onOpenEmrPatient,
}: RegistrationViewProps) {
  const { registrations, picRole, addRegistration, updateRegistrationStatus } = useClinic();
  const roleAccess = getRoleAccess(picRole);

  const [selectedUnit, setSelectedUnit] = useState<'all' | RegistrationUnit>('all');
  const [visitDate, setVisitDate] = useState<string>('');
  const [doctorFilter, setDoctorFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [poliFilter, setPoliFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VisitStatus>('all');
  const [localSearch, setLocalSearch] = useState('');

  const [showNewModal, setShowNewModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // New Registration Form State
  const [formName, setFormName] = useState('');
  const [formMr, setFormMr] = useState(`MR${Math.floor(10000000 + Math.random() * 89999999)}`);
  const [formGender, setFormGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [formPhone, setFormPhone] = useState('');
  const [formUnit, setFormUnit] = useState<RegistrationUnit>('outpatient');
  const [formClinic, setFormClinic] = useState('Umum');
  const [formDoctor, setFormDoctor] = useState(CLINIC_DOCTORS[0]);
  const [formPayment, setFormPayment] = useState('Self-Pay');
  const [formDate, setFormDate] = useState(TODAY_ISO);
  const [formNotes, setFormNotes] = useState('');

  const queryTerm = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return registrations.filter((reg) => {
      if (selectedUnit !== 'all' && reg.unit !== selectedUnit) return false;
      if (visitDate && reg.visitDate !== visitDate) return false;
      if (doctorFilter !== 'all' && reg.doctorName !== doctorFilter) return false;
      if (paymentFilter !== 'all' && reg.paymentMethod !== paymentFilter) return false;
      if (poliFilter !== 'all' && reg.clinic !== poliFilter) return false;
      if (statusFilter !== 'all' && reg.status !== statusFilter) return false;
      if (queryTerm) {
        const match =
          reg.patientName.toLowerCase().includes(queryTerm) ||
          reg.mrNumber.toLowerCase().includes(queryTerm) ||
          reg.doctorName.toLowerCase().includes(queryTerm) ||
          reg.clinic.toLowerCase().includes(queryTerm);
        if (!match) return false;
      }
      return true;
    });
  }, [
    registrations,
    selectedUnit,
    visitDate,
    doctorFilter,
    paymentFilter,
    poliFilter,
    statusFilter,
    queryTerm,
  ]);

  const handleCreateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formMr.trim()) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    await addRegistration({
      patientName: formName.trim(),
      mrNumber: formMr.trim().toUpperCase(),
      gender: formGender,
      insurance: formPayment,
      phone: formPhone.trim(),
      unit: formUnit,
      clinic: formClinic,
      visitDate: formDate,
      arrivalTime: `${hh}:${mm}`,
      doctorName: formDoctor,
      paymentMethod: formPayment,
      status: 'waiting',
      notes: formNotes.trim(),
    });
    setShowNewModal(false);
    setFormName('');
    setFormMr(`MR${Math.floor(10000000 + Math.random() * 89999999)}`);
    setFormNotes('');
  };

  const handleExport = () => {
    exportRowsToCsv(
      'gili-clinic-registrations.csv',
      ['Queue No', 'Status', 'Visit Date', 'Arrival Time', 'Clinic', 'MR Number', 'Patient Name', 'Doctor', 'Payment'],
      filtered.map((r) => [
        r.queueNo,
        r.status,
        r.visitDate,
        r.arrivalTime,
        r.clinic,
        r.mrNumber,
        r.patientName,
        r.doctorName,
        r.paymentMethod,
      ])
    );
  };

  return (
    <div className="space-y-4">
      {/* Horizontal Unit Strip (Mobile-friendly & Desktop clean) */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedUnit('all')}
          className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            selectedUnit === 'all'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          Semua Unit
        </button>
        {UNIT_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSelectedUnit(tab.key)}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selectedUnit === tab.key
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
        {roleAccess.allowedModules.includes('laboratory') && (
          <button
            type="button"
            onClick={() => onNavigateModule('laboratory')}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg text-sky-700 bg-sky-50 hover:bg-sky-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Laboratory (Moved)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Main Toolbar & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900">
              {selectedUnit === 'all'
                ? 'Antrean Pendaftaran Pasien'
                : UNIT_TABS.find((t) => t.key === selectedUnit)?.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menampilkan {filtered.length} kunjungan · Klik status untuk memajukan antrean
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {roleAccess.canCreateRegistration && (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>QR Online Booking</span>
              </button>
            )}

            {roleAccess.canExportRegistration && (
              <button
                type="button"
                onClick={handleExport}
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export</span>
              </button>
            )}

            {roleAccess.canCreateRegistration && (
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>New Registration</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Visit Date</label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Medical Personnel</label>
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            >
              <option value="all">All Medical Personnel</option>
              {CLINIC_DOCTORS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Payment Method</label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            >
              <option value="all">All Payment Methods</option>
              <option value="Self-Pay">Self-Pay</option>
              <option value="BPJS Kesehatan">BPJS Kesehatan</option>
              <option value="Travel Insurance">Travel Insurance</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Poli / Clinic</label>
            <select
              value={poliFilter}
              onChange={(e) => setPoliFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            >
              <option value="all">All Poly</option>
              <option value="Umum">Umum</option>
              <option value="IGD / Emergency">IGD / Emergency</option>
              <option value="Laboratorium">Laboratorium</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Cari Pasien / No. RM</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Nama atau MR..."
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>
        </div>

        {/* Visit Status Filter Segmented Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          {STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`min-h-[36px] px-3 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : `bg-white border-slate-200 hover:bg-slate-50 ${opt.style}`
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          {(visitDate || doctorFilter !== 'all' || paymentFilter !== 'all' || poliFilter !== 'all' || statusFilter !== 'all' || localSearch) && (
            <button
              type="button"
              onClick={() => {
                setVisitDate('');
                setDoctorFilter('all');
                setPaymentFilter('all');
                setPoliFilter('all');
                setStatusFilter('all');
                setLocalSearch('');
              }}
              className="min-h-[36px] px-3 py-1 text-xs font-medium text-sky-700 hover:underline whitespace-nowrap shrink-0"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Data Table (Desktop) + Responsive Cards (Mobile) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Tidak ada data kunjungan yang sesuai filter.</p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter tanggal atau tambahkan registrasi pasien baru.
            </p>
            {roleAccess.canCreateRegistration && (
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="mt-4 min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
              >
                <Plus className="w-4 h-4" />
                New Registration
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Visited Date</th>
                    <th className="py-3 px-4">Arrival</th>
                    <th className="py-3 px-4 text-right">No</th>
                    <th className="py-3 px-4">Clinic</th>
                    <th className="py-3 px-4">Patient & MR</th>
                    <th className="py-3 px-4">Medical Personnel</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filtered.map((reg) => {
                    const st = STATUS_BADGE[reg.status];
                    return (
                      <tr key={reg.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatShortDate(reg.visitDate)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {reg.arrivalTime}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-900 text-right">
                          {reg.queueNo}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {reg.clinic}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{reg.patientName}</div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums">
                            {reg.mrNumber} · <span className="font-sans">{reg.paymentMethod}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">{reg.doctorName}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {st.next && (
                              <button
                                type="button"
                                onClick={() => updateRegistrationStatus(reg.id, st.next!)}
                                className="px-2.5 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors"
                              >
                                {st.nextLabel}
                              </button>
                            )}
                            {roleAccess.canOpenEmr && (
                              <button
                                type="button"
                                onClick={() => onOpenEmrPatient(reg.mrNumber)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                              >
                                <Stethoscope className="w-3.5 h-3.5" />
                                EMR
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (HP) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filtered.map((reg) => {
                const st = STATUS_BADGE[reg.status];
                return (
                  <div key={reg.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-500">
                            #{reg.queueNo}
                          </span>
                          <span className="font-medium text-sm text-slate-900 truncate">
                            {reg.patientName}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {reg.mrNumber} · {formatShortDate(reg.visitDate)} {reg.arrivalTime}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-md text-xs font-medium shrink-0 ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{reg.clinic}</span>
                      <span aria-hidden="true">·</span>
                      <span>{reg.doctorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{reg.paymentMethod}</span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {st.next && (
                        <button
                          type="button"
                          onClick={() => updateRegistrationStatus(reg.id, st.next!)}
                          className="flex-1 min-h-[44px] px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                        >
                          {st.nextLabel}
                        </button>
                      )}
                      {roleAccess.canOpenEmr && (
                        <button
                          type="button"
                          onClick={() => onOpenEmrPatient(reg.mrNumber)}
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          Buka EMR
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal: New Registration */}
      <ModalSheet
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Pendaftaran Pasien Baru"
        subtitle="Gili Emergency Medical Clinic (Gili Trawangan)"
      >
        <form onSubmit={handleCreateRegistration} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap Pasien *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Contoh: Dara Adinda Permata"
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. Rekam Medis (MR) *</label>
              <input
                type="text"
                required
                value={formMr}
                onChange={(e) => setFormMr(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Kelamin</label>
              <select
                value={formGender}
                onChange={(e) => setFormGender(e.target.value as 'Female' | 'Male' | 'Other')}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Female">Female / Perempuan</option>
                <option value="Male">Male / Laki-laki</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. Telepon / WhatsApp</label>
              <input
                type="tel"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="+62 812..."
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Kunjungan</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Layanan</label>
              <select
                value={formUnit}
                onChange={(e) => {
                  const u = e.target.value as RegistrationUnit;
                  setFormUnit(u);
                  if (u === 'emergency') setFormClinic('IGD / Emergency');
                  else if (u === 'outpatient_lab') setFormClinic('Laboratorium');
                  else setFormClinic('Umum');
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {UNIT_TABS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dokter / Tenaga Medis</label>
              <select
                value={formDoctor}
                onChange={(e) => setFormDoctor(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {CLINIC_DOCTORS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Metode Pembayaran</label>
              <select
                value={formPayment}
                onChange={(e) => setFormPayment(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Self-Pay">Self-Pay / Mandiri</option>
                <option value="Travel Insurance">Travel Insurance</option>
                <option value="BPJS Kesehatan">BPJS Kesehatan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Keluhan Awal</label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Ringkasan keluhan..."
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowNewModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Simpan Pendaftaran
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: QR Online Booking AssistMe */}
      <ModalSheet
        open={showQrModal}
        onClose={() => setShowQrModal(false)}
        title="QR Online Booking · AntriCepat / AssistMe"
        subtitle="Scan dari HP pasien untuk registrasi mandiri di Gili Emergency Medical Clinic"
        maxWidthClass="max-w-md"
      >
        <div className="text-center space-y-4">
          <div className="inline-flex p-4 bg-white border border-slate-200 rounded-xl">
            <svg viewBox="0 0 120 120" className="w-40 h-40" aria-label="QR Code AntriCepat">
              <rect width="120" height="120" fill="#FFFFFF" />
              <rect x="8" y="8" width="32" height="32" rx="4" fill="#0F172A" />
              <rect x="14" y="14" width="20" height="20" rx="2" fill="#FFFFFF" />
              <rect x="19" y="19" width="10" height="10" fill="#0284C7" />
              <rect x="80" y="8" width="32" height="32" rx="4" fill="#0F172A" />
              <rect x="86" y="14" width="20" height="20" rx="2" fill="#FFFFFF" />
              <rect x="91" y="19" width="10" height="10" fill="#0284C7" />
              <rect x="8" y="80" width="32" height="32" rx="4" fill="#0F172A" />
              <rect x="14" y="86" width="20" height="20" rx="2" fill="#FFFFFF" />
              <rect x="19" y="91" width="10" height="10" fill="#0284C7" />
              <path d="M50 12H62V24H50V12ZM50 32H70V44H50V32ZM12 50H32V62H12V50ZM44 50H72V64H44V50ZM80 50H108V62H80V50ZM50 72H64V88H50V72ZM74 72H94V86H74V72ZM98 72H110V108H98V72ZM52 96H84V110H52V96Z" fill="#0F172A" />
            </svg>
          </div>
          <div className="text-xs text-slate-600 leading-relaxed">
            Pasien dapat memindai kode QR di meja resepsionis untuk mengambil nomor antrean Poli Umum maupun IGD tanpa antre formulir kertas.
          </div>
          <button
            type="button"
            onClick={() => setShowQrModal(false)}
            className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
          >
            Tutup
          </button>
        </div>
      </ModalSheet>
    </div>
  );
}
