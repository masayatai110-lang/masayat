import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Plus,
  RotateCcw,
  Search,
  Settings,
} from 'lucide-react';
import { getRoleAccess } from '../../config/roleAccess';
import { useClinic } from '../../context/ClinicContext';
import { CLINIC_DOCTORS, TODAY_ISO } from '../../data/seedClinicData';
import { formatShortDate } from '../../utils/formatters';
import { ModalSheet } from '../ModalSheet';
import type { LabOrderRecord, LabSource, LabStatus } from '../../types/clinic';

interface LaboratoryViewProps {
  globalSearch: string;
}

const LAB_STATUS_UI: Record<LabStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-700' },
  in_progress: { label: 'In Progress', cls: 'bg-sky-50 text-sky-700' },
  completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' },
};

const LAB_TYPES = [
  'Complete Blood Count (CBC) & NS1 Antigen',
  'Electrolyte Panel & CRP Quantitative',
  'Urinalysis & Stool Routine',
  'Liver & Kidney Function Panel',
  'Malaria RDT & Blood Smear',
  'Rapid Blood Glucose & HbA1c',
];

export function LaboratoryView({ globalSearch }: LaboratoryViewProps) {
  const { labOrders, picRole, addLabOrder, updateLabStatus, patients } = useClinic();
  const roleAccess = getRoleAccess(picRole);

  const [orderDate, setOrderDate] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LabStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LabSource>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [groupByVisit, setGroupByVisit] = useState(false);

  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<LabOrderRecord | null>(null);
  const [resultInput, setResultInput] = useState('');

  // New Lab Order state
  const [formName, setFormName] = useState(patients[0]?.fullName || 'Dara Adinda Permata');
  const [formMr, setFormMr] = useState(patients[0]?.mrNumber || 'MR00000016');
  const [formLabType, setFormLabType] = useState(LAB_TYPES[0]);
  const [formSource, setFormSource] = useState<LabSource>('Outpatient');
  const [formDoctor, setFormDoctor] = useState(CLINIC_DOCTORS[0]);

  const queryTerm = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    const list = labOrders.filter((ord) => {
      if (orderDate && ord.visitDate !== orderDate) return false;
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && ord.source !== sourceFilter) return false;
      if (queryTerm) {
        const match =
          ord.patientName.toLowerCase().includes(queryTerm) ||
          ord.mrNumber.toLowerCase().includes(queryTerm) ||
          ord.orderNo.toLowerCase().includes(queryTerm) ||
          ord.labType.toLowerCase().includes(queryTerm);
        if (!match) return false;
      }
      return true;
    });
    if (groupByVisit) {
      return [...list].sort((a, b) => a.mrNumber.localeCompare(b.mrNumber));
    }
    return list;
  }, [labOrders, orderDate, statusFilter, sourceFilter, queryTerm, groupByVisit]);

  const handleResetFilters = () => {
    setOrderDate('');
    setStatusFilter('all');
    setSourceFilter('all');
    setLocalSearch('');
    setGroupByVisit(false);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formMr.trim()) return;
    await addLabOrder({
      patientId: `pat_${formMr.toLowerCase()}`,
      mrNumber: formMr.trim().toUpperCase(),
      patientName: formName.trim(),
      orderTime: new Date().toTimeString().slice(0, 5),
      visitDate: TODAY_ISO,
      labType: formLabType,
      source: formSource,
      referringDoctor: formDoctor,
      status: 'pending',
      resultSummary: '',
    });
    setShowNewModal(false);
  };

  const handleCompleteResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    await updateLabStatus(
      editingOrder.id,
      'completed',
      resultInput.trim() || 'Hasil dalam batas normal.'
    );
    setEditingOrder(null);
    setResultInput('');
  };

  return (
    <div className="space-y-4">
      {/* Header & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900">
              Laboratory Orders
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Laboratorium Klinik · {filtered.length} pemeriksaan terdaftar
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer select-none">
              <input
                type="checkbox"
                checked={groupByVisit}
                onChange={(e) => setGroupByVisit(e.target.checked)}
                className="accent-sky-600 rounded"
              />
              <span>Group by Visit</span>
            </label>

            {roleAccess.canManageLabSettings && (
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>

            {roleAccess.canCreateLabOrder && (
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Order Lab Baru</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Order Date</label>
            <input
              type="date"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | LabStatus)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Order Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | LabSource)}
              className="w-full min-h-[42px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">All Sources</option>
              <option value="Outpatient">Outpatient</option>
              <option value="Emergency Room">Emergency Room</option>
              <option value="Inpatient">Inpatient</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Search Patient / Order No.</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Patient name, MR No., Order No..."
                className="w-full min-h-[42px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Table + Mobile Cards */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FlaskConical className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">Tidak ada order laboratorium ditemukan</p>
            <p className="text-xs text-slate-500">Reset filter atau buat order laboratorium baru.</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-sky-50/60 text-xs font-medium text-slate-600">
                    <th className="py-3 px-4">Order Time</th>
                    <th className="py-3 px-4">Visit Date</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Order No.</th>
                    <th className="py-3 px-4">Lab Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Referring Doctor</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filtered.map((ord) => {
                    const st = LAB_STATUS_UI[ord.status];
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {ord.orderTime}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatShortDate(ord.visitDate)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{ord.patientName}</div>
                          <div className="font-mono tabular-nums text-xs text-slate-500">{ord.mrNumber}</div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                          {ord.orderNo}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 max-w-[240px]">
                          <div>{ord.labType}</div>
                          {ord.resultSummary && (
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {ord.resultSummary}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-md text-xs font-medium ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">{ord.source}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{ord.referringDoctor}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {ord.status === 'pending' && roleAccess.canProcessLabResults && (
                            <button
                              type="button"
                              onClick={() => updateLabStatus(ord.id, 'in_progress', 'Sampel diterima laboratorium')}
                              className="px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                            >
                              Proses Sampel
                            </button>
                          )}
                          {ord.status === 'in_progress' && roleAccess.canProcessLabResults && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOrder(ord);
                                setResultInput(ord.resultSummary || '');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
                            >
                              Input Hasil
                            </button>
                          )}
                          {ord.status !== 'completed' && !roleAccess.canProcessLabResults && (
                            <span className="text-xs text-slate-400">Menunggu Analis</span>
                          )}
                          {ord.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOrder(ord);
                                setResultInput(ord.resultSummary || '');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                            >
                              Lihat Hasil
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {filtered.map((ord) => {
                const st = LAB_STATUS_UI[ord.status];
                return (
                  <div key={ord.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono tabular-nums text-xs font-semibold text-sky-700">
                          {ord.orderNo}
                        </div>
                        <div className="font-medium text-sm text-slate-900 truncate">
                          {ord.patientName}
                        </div>
                        <div className="font-mono tabular-nums text-xs text-slate-500">
                          {ord.mrNumber} · {formatShortDate(ord.visitDate)} {ord.orderTime}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-md text-xs font-medium shrink-0 ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>

                    <div className="text-xs text-slate-700 font-medium">{ord.labType}</div>
                    <div className="text-xs text-slate-500">
                      {ord.source} · {ord.referringDoctor}
                    </div>
                    {ord.resultSummary && (
                      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        {ord.resultSummary}
                      </div>
                    )}

                    <div className="pt-1">
                      {ord.status === 'pending' && roleAccess.canProcessLabResults && (
                        <button
                          type="button"
                          onClick={() => updateLabStatus(ord.id, 'in_progress', 'Sampel diterima laboratorium')}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg"
                        >
                          Proses Sampel
                        </button>
                      )}
                      {ord.status === 'in_progress' && roleAccess.canProcessLabResults && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(ord);
                            setResultInput(ord.resultSummary || '');
                          }}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg"
                        >
                          Input Hasil Pemeriksaan
                        </button>
                      )}
                      {ord.status !== 'completed' && !roleAccess.canProcessLabResults && (
                        <div className="text-xs text-slate-400 py-1">Menunggu pemrosesan analis lab</div>
                      )}
                      {ord.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder(ord);
                            setResultInput(ord.resultSummary || '');
                          }}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg"
                        >
                          Lihat Hasil Lab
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

      {/* Modal: New Lab Order */}
      <ModalSheet
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Buat Order Laboratorium Baru"
        subtitle="Laboratorium Klinik · Gili Emergency Medical Clinic"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pasien *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. MR *</label>
              <input
                type="text"
                required
                value={formMr}
                onChange={(e) => setFormMr(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Panel Pemeriksaan</label>
            <select
              value={formLabType}
              onChange={(e) => setFormLabType(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {LAB_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sumber Unit</label>
              <select
                value={formSource}
                onChange={(e) => setFormSource(e.target.value as LabSource)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Outpatient">Outpatient</option>
                <option value="Emergency Room">Emergency Room</option>
                <option value="Inpatient">Inpatient</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dokter Pengirim</label>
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

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowNewModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Buat Order Lab
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Input / View Lab Result */}
      <ModalSheet
        open={Boolean(editingOrder)}
        onClose={() => setEditingOrder(null)}
        title={`Hasil Laboratorium · ${editingOrder?.orderNo || ''}`}
        subtitle={`${editingOrder?.patientName || ''} (${editingOrder?.mrNumber || ''})`}
      >
        <form onSubmit={handleCompleteResult} className="space-y-4">
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <span className="font-medium text-slate-800">Pemeriksaan:</span> {editingOrder?.labType}
            </div>
            <div className="mt-1">
              <span className="font-medium text-slate-800">Dokter Pengirim:</span> {editingOrder?.referringDoctor}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ringkasan Hasil Klinis</label>
            <textarea
              rows={4}
              value={resultInput}
              onChange={(e) => setResultInput(e.target.value)}
              readOnly={editingOrder?.status === 'completed' || !roleAccess.canProcessLabResults}
              placeholder="Contoh: Hb 13.4 g/dL, Leukosit 7.800/uL, Trombosit 240.000/uL..."
              className="w-full p-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditingOrder(null)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Tutup
            </button>
            {editingOrder?.status !== 'completed' && roleAccess.canProcessLabResults && (
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-4 h-4" />
                Simpan & Selesaikan
              </button>
            )}
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Lab Settings */}
      <ModalSheet
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        title="Pengaturan Laboratorium Klinik"
        subtitle="Daftar panel pemeriksaan aktif di Gili Emergency Medical Clinic"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          <div className="text-xs font-medium text-slate-600">Panel Pemeriksaan Tersedia:</div>
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {LAB_TYPES.map((panel) => (
              <li key={panel} className="px-3.5 py-2.5 text-xs text-slate-800 flex items-center justify-between">
                <span>{panel}</span>
                <span className="text-emerald-700 font-medium">Aktif</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setShowSettingsModal(false)}
            className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg"
          >
            Selesai
          </button>
        </div>
      </ModalSheet>
    </div>
  );
}
