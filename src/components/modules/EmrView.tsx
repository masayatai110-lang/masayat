import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Pill,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { getRoleAccess } from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import { CLINIC_DOCTORS, TODAY_ISO } from '../../data/seedClinicData';
import { formatDisplayDate } from '../../utils/formatters';
import { EmrEmptyIllustration } from '../ClinicLogo';
import type { ModuleKey } from '../../types/clinic';

interface EmrViewProps {
  globalSearch: string;
  selectedMrFromExternal?: string | null;
  onNavigateModule: (mod: ModuleKey) => void;
}

export function EmrView({
  globalSearch,
  selectedMrFromExternal,
  onNavigateModule,
}: EmrViewProps) {
  const {
    patients,
    registrations,
    emrNotes,
    picRole,
    saveEmrNote,
    addPrescription,
    addLabOrder,
    addInvoice,
    showToast,
  } = useClinic();
  const roleAccess = getRoleAccess(picRole);

  const [dateFilter, setDateFilter] = useState<'today' | 'archive' | 'all' | 'empty_demo'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMr, setSelectedMr] = useState<string>(
    selectedMrFromExternal || emrNotes[0]?.mrNumber || 'MR122605349'
  );

  // Sync external click (e.g. from Overview or Registration)
  useEffect(() => {
    if (selectedMrFromExternal) {
      setSelectedMr(selectedMrFromExternal);
      setDateFilter('all');
    }
  }, [selectedMrFromExternal]);

  const combinedSearch = (searchQuery || globalSearch).trim().toLowerCase();

  const queueList = useMemo(() => {
    if (dateFilter === 'empty_demo') return [];
    return registrations.filter((reg) => {
      if (dateFilter === 'today' && reg.visitDate !== TODAY_ISO) return false;
      if (dateFilter === 'archive' && reg.visitDate !== '2026-12-05') return false;
      if (combinedSearch) {
        return (
          reg.patientName.toLowerCase().includes(combinedSearch) ||
          reg.mrNumber.toLowerCase().includes(combinedSearch) ||
          reg.paymentMethod.toLowerCase().includes(combinedSearch)
        );
      }
      return true;
    });
  }, [registrations, dateFilter, combinedSearch]);

  const activePatient = useMemo(() => {
    return (
      patients.find((p) => p.mrNumber === selectedMr) ||
      patients[0] || {
        id: 'pat_temp',
        mrNumber: selectedMr,
        fullName: 'Dara Adinda Permata',
        gender: 'Female' as const,
        insurance: 'Self-Pay',
      }
    );
  }, [patients, selectedMr]);

  const activeNote = useMemo(() => {
    return emrNotes.find((n) => n.mrNumber === selectedMr);
  }, [emrNotes, selectedMr]);

  // Editable SOAP form state
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [vitalBp, setVitalBp] = useState('120/80 mmHg');
  const [vitalHr, setVitalHr] = useState('80 bpm');
  const [vitalTemp, setVitalTemp] = useState('36.7 °C');
  const [vitalSpo2, setVitalSpo2] = useState('99%');
  const [diagnosis, setDiagnosis] = useState('');
  const [procedures, setProcedures] = useState<string[]>(['Doctor Consultation']);
  const [medications, setMedications] = useState<string[]>([]);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [doctorName, setDoctorName] = useState(CLINIC_DOCTORS[0]);

  const [newProcedure, setNewProcedure] = useState('');
  const [newMedication, setNewMedication] = useState('');

  useEffect(() => {
    if (activeNote) {
      setChiefComplaint(activeNote.chiefComplaint);
      setVitalBp(activeNote.vitalBp || '120/80 mmHg');
      setVitalHr(activeNote.vitalHr || '80 bpm');
      setVitalTemp(activeNote.vitalTemp || '36.7 °C');
      setVitalSpo2(activeNote.vitalSpo2 || '99%');
      setDiagnosis(activeNote.diagnosis);
      setProcedures(activeNote.procedures);
      setMedications(activeNote.medications);
      setClinicalNotes(activeNote.clinicalNotes || '');
      setDoctorName(activeNote.doctorName);
    } else {
      const regMatch = registrations.find((r) => r.mrNumber === selectedMr);
      setChiefComplaint(regMatch?.notes || 'Konsultasi medis umum');
      setVitalBp('120/80 mmHg');
      setVitalHr('82 bpm');
      setVitalTemp('36.8 °C');
      setVitalSpo2('99%');
      setDiagnosis('Observation / General Check-up');
      setProcedures(['Doctor Consultation']);
      setMedications([]);
      setClinicalNotes('');
      setDoctorName(regMatch?.doctorName || CLINIC_DOCTORS[0]);
    }
  }, [activeNote, selectedMr, registrations]);

  const handleSave = async (status: 'draft' | 'signed') => {
    if (!chiefComplaint.trim() || !diagnosis.trim()) {
      showToast('Lengkapi keluhan utama dan diagnosis terlebih dahulu.');
      return;
    }
    await saveEmrNote({
      id: activeNote?.id,
      patientId: activePatient.id,
      mrNumber: activePatient.mrNumber,
      patientName: activePatient.fullName,
      doctorName,
      visitDate: activeNote?.visitDate || TODAY_ISO,
      chiefComplaint: chiefComplaint.trim(),
      vitalBp,
      vitalHr,
      vitalTemp,
      vitalSpo2,
      diagnosis: diagnosis.trim(),
      procedures,
      medications,
      clinicalNotes,
      status,
    });
  };

  const handleSendToPharmacy = async () => {
    if (medications.length === 0) {
      showToast('Tambahkan minimal 1 obat sebelum mengirim ke Farmasi.');
      return;
    }
    await addPrescription({
      patientId: activePatient.id,
      mrNumber: activePatient.mrNumber,
      patientName: activePatient.fullName,
      doctorName,
      queueType: 'today',
      items: medications,
      status: 'incomplete',
      visitDate: TODAY_ISO,
      notes: `Dari EMR · Diagnosis: ${diagnosis}`,
    });
  };

  const handleSendToLab = async () => {
    await addLabOrder({
      patientId: activePatient.id,
      mrNumber: activePatient.mrNumber,
      patientName: activePatient.fullName,
      orderTime: new Date().toTimeString().slice(0, 5),
      visitDate: TODAY_ISO,
      labType: 'Complete Blood Count (CBC)',
      source: 'Outpatient',
      referringDoctor: doctorName,
      status: 'pending',
      resultSummary: '',
    });
  };

  const handleSendToCashier = async () => {
    const baseTotal = procedures.length * 175000 + medications.length * 45000 || 175000;
    await addInvoice({
      patientId: activePatient.id,
      mrNumber: activePatient.mrNumber,
      patientName: activePatient.fullName,
      doctorName,
      category: 'payment',
      visitDate: TODAY_ISO,
      procedures,
      medications,
      totalAmount: baseTotal,
      paidAmount: 0,
      paymentMethod: 'Unpaid',
      status: 'unpaid',
    });
    onNavigateModule('cashier');
  };

  return (
    <div className="space-y-4">
      {/* Top Filter & Status Legend Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Pasien / No. RM / Asuransi..."
              className="w-full min-h-[42px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
            aria-label="Filter tanggal antrean EMR"
            className="min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">Semua Tanggal</option>
            <option value="today">Hari Ini (14/12/2026)</option>
            <option value="archive">05/12/2026</option>
            <option value="empty_demo">Simulasi Antrean Kosong</option>
          </select>
        </div>

        {/* Clean Unboxed Status Legend (Zero-pill discipline) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-violet-500" aria-hidden="true" />
            Waiting
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-600" aria-hidden="true" />
            Engaged
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
            Succeed
          </span>
        </div>
      </div>

      {/* Main Split: Patient Queue + Clinical SOAP Record */}
      {queueList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <EmrEmptyIllustration />
          <h3 className="font-display text-base font-semibold text-slate-900">
            No patient for today
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Gunakan kolom pencarian di atas atau pilih "Semua Tanggal" untuk membuka rekam medis pasien yang tersedia.
          </p>
          <button
            type="button"
            onClick={() => {
              setDateFilter('all');
              setSearchQuery('');
            }}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
          >
            Tampilkan Semua Pasien
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Queue Panel */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-slate-900">
                Antrean Pasien ({queueList.length})
              </span>
            </div>

            <div className="divide-y divide-slate-200 max-h-[340px] lg:max-h-[620px] overflow-y-auto">
              {queueList.map((reg) => {
                const isSelected = reg.mrNumber === selectedMr;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setSelectedMr(reg.mrNumber)}
                    className={`w-full min-h-[56px] px-4 py-3 text-left transition-colors flex items-center justify-between gap-3 ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {reg.patientName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5 truncate">
                        {reg.mrNumber} · <span className="font-sans">{reg.clinic}</span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-600 capitalize shrink-0">
                      {reg.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clinical SOAP Workspace */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
            {/* Patient Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {activePatient.fullName}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    {activePatient.mrNumber}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activePatient.gender} · {activePatient.insurance} ·{' '}
                  {formatDisplayDate(activeNote?.visitDate || TODAY_ISO)}
                </p>
              </div>

              <div className="text-xs font-medium text-slate-700">
                Status:{' '}
                <span className={activeNote?.status === 'signed' ? 'text-emerald-700' : 'text-amber-700'}>
                  {activeNote?.status === 'signed' ? 'Signed & Final' : 'Draft Konsultasi'}
                </span>
              </div>
            </div>

            {/* Vitals Grid */}
            <div>
              <div className="text-xs font-medium text-slate-600 mb-2">Tanda Vital (Vitals)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Tekanan Darah</label>
                  <input
                    type="text"
                    value={vitalBp}
                    onChange={(e) => setVitalBp(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Nadi (HR)</label>
                  <input
                    type="text"
                    value={vitalHr}
                    onChange={(e) => setVitalHr(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Suhu Tubuh</label>
                  <input
                    type="text"
                    value={vitalTemp}
                    onChange={(e) => setVitalTemp(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">SpO2</label>
                  <input
                    type="text"
                    value={vitalSpo2}
                    onChange={(e) => setVitalSpo2(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Chief Complaint & Diagnosis */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Keluhan Utama (Subjective)
                </label>
                <textarea
                  rows={3}
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Diagnosis (ICD-10 / Assessment)
                  </label>
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Dokter Pemeriksa</label>
                  <select
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {CLINIC_DOCTORS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Procedures & Medications Lists */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">Tindakan Medis (Procedures)</div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {procedures.map((proc, idx) => (
                    <li key={`${proc}-${idx}`} className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-md">
                      <span className="truncate">{proc}</span>
                      <button
                        type="button"
                        aria-label="Hapus tindakan"
                        onClick={() => setProcedures((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newProcedure}
                    onChange={(e) => setNewProcedure(e.target.value)}
                    placeholder="Tambah tindakan..."
                    className="flex-1 min-h-[40px] px-2.5 text-xs border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newProcedure.trim()) return;
                      setProcedures((prev) => [...prev, newProcedure.trim()]);
                      setNewProcedure('');
                    }}
                    className="min-h-[40px] px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-800"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">Terapi Obat (Medications)</div>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {medications.map((med, idx) => (
                    <li key={`${med}-${idx}`} className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-md">
                      <span className="truncate">{med}</span>
                      <button
                        type="button"
                        aria-label="Hapus obat"
                        onClick={() => setMedications((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMedication}
                    onChange={(e) => setNewMedication(e.target.value)}
                    placeholder="Contoh: Farsifen 400 (400 mg)..."
                    className="flex-1 min-h-[40px] px-2.5 text-xs border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newMedication.trim()) return;
                      setMedications((prev) => [...prev, newMedication.trim()]);
                      setNewMedication('');
                    }}
                    className="min-h-[40px] px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-800"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Clinical Notes */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Klinis / Plan</label>
              <textarea
                rows={2}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Instruksi observasi atau edukasi pasien..."
                className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            {/* Action Bar (Integrated Clinical Routing) */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {roleAccess.canPrescribeFromEmr && (
                  <button
                    type="button"
                    onClick={handleSendToPharmacy}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Pill className="w-3.5 h-3.5 text-sky-600" />
                    Kirim ke Farmasi
                  </button>
                )}
                {roleAccess.canOrderLabFromEmr && (
                  <button
                    type="button"
                    onClick={handleSendToLab}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-sky-600" />
                    Order Lab
                  </button>
                )}
                {roleAccess.canBillFromEmr && (
                  <button
                    type="button"
                    onClick={handleSendToCashier}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                    Buat Tagihan Kasir
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!roleAccess.canSignEmr && (
                  <span className="text-[11px] text-slate-500">
                    Finalisasi diagnosis & resep dilakukan oleh Dokter / PIC
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleSave('draft')}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Simpan Draft
                </button>
                {roleAccess.canSignEmr && (
                  <button
                    type="button"
                    onClick={() => handleSave('signed')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Simpan & Finalisasi
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
