import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import { CLINIC_DOCTORS, TODAY_ISO } from '../../data/seedClinicData';
import { formatDisplayDate, formatRupiah } from '../../utils/formatters';
import { ModalSheet } from '../ModalSheet';

interface PharmacyViewProps {
  globalSearch: string;
}

type PharmacySection =
  | 'today_queue'
  | 'inpatient_queue'
  | 'medication'
  | 'compounded'
  | 'consumables'
  | 'defecta'
  | 'depot';

const PHARMACY_TABS: { key: PharmacySection; label: string }[] = [
  { key: 'today_queue', label: "Today's Queue" },
  { key: 'inpatient_queue', label: 'Inpatient Medication Queue' },
  { key: 'medication', label: 'Medication' },
  { key: 'compounded', label: 'Compounded' },
  { key: 'consumables', label: 'Consumable Supplies' },
  { key: 'defecta', label: 'Defecta' },
  { key: 'depot', label: 'Depot & Usage' },
];

export function PharmacyView({ globalSearch }: PharmacyViewProps) {
  const {
    prescriptions,
    medications,
    patients,
    addPrescription,
    updatePrescriptionStatus,
    adjustMedicationStock,
  } = useClinic();

  const [section, setSection] = useState<PharmacySection>('today_queue');
  const [queueTab, setQueueTab] = useState<'incomplete' | 'completed'>('incomplete');
  const [sortOrder, setSortOrder] = useState<'lifo' | 'fifo'>('lifo');
  const [statusFilter, setStatusFilter] = useState<'all' | 'incomplete' | 'dispensing'>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [localSearch, setLocalSearch] = useState('');

  const [showAddRxModal, setShowAddRxModal] = useState(false);
  const [rxPatientName, setRxPatientName] = useState(patients[0]?.fullName || 'Dara Adinda Permata');
  const [rxMrNumber, setRxMrNumber] = useState(patients[0]?.mrNumber || 'MR00000016');
  const [rxDoctor, setRxDoctor] = useState(CLINIC_DOCTORS[0]);
  const [rxType, setRxType] = useState<'today' | 'inpatient' | 'compounded'>('today');
  const [rxItemText, setRxItemText] = useState('Farsifen 400 (400 mg) 10 Tablet');

  const queryTerm = (localSearch || globalSearch).trim().toLowerCase();

  const filteredQueue = useMemo(() => {
    const isQueueSection = section === 'today_queue' || section === 'inpatient_queue';
    if (!isQueueSection) return [];

    const list = prescriptions.filter((rx) => {
      if (section === 'inpatient_queue' && rx.queueType !== 'inpatient') return false;
      if (section === 'today_queue' && rx.queueType === 'inpatient') return false;

      if (queueTab === 'incomplete' && rx.status === 'completed') return false;
      if (queueTab === 'completed' && rx.status !== 'completed') return false;

      if (queueTab === 'incomplete' && statusFilter !== 'all' && rx.status !== statusFilter) {
        return false;
      }

      if (selectedDate && rx.visitDate !== selectedDate) return false;

      if (queryTerm) {
        const match =
          rx.patientName.toLowerCase().includes(queryTerm) ||
          rx.mrNumber.toLowerCase().includes(queryTerm) ||
          rx.items.some((i) => i.toLowerCase().includes(queryTerm));
        if (!match) return false;
      }
      return true;
    });

    return sortOrder === 'fifo' ? [...list].reverse() : list;
  }, [prescriptions, section, queueTab, statusFilter, selectedDate, queryTerm, sortOrder]);

  const filteredInventory = useMemo(() => {
    return medications.filter((m) => {
      if (section === 'medication' && m.category !== 'medication') return false;
      if (section === 'consumables' && m.category !== 'consumable') return false;
      if (section === 'compounded' && m.category !== 'compounded') return false;
      if (section === 'defecta' && m.stock > m.minStock) return false;
      if (queryTerm) {
        return (
          m.name.toLowerCase().includes(queryTerm) ||
          m.code.toLowerCase().includes(queryTerm) ||
          m.depot.toLowerCase().includes(queryTerm)
        );
      }
      return true;
    });
  }, [medications, section, queryTerm]);

  const handleCycleDate = (dir: -1 | 1) => {
    if (!selectedDate) {
      setSelectedDate(dir < 0 ? '2026-12-05' : TODAY_ISO);
      return;
    }
    if (selectedDate === TODAY_ISO && dir < 0) setSelectedDate('2026-12-05');
    else if (selectedDate === '2026-12-05' && dir > 0) setSelectedDate(TODAY_ISO);
    else setSelectedDate('');
  };

  const handleCreateRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxPatientName.trim() || !rxMrNumber.trim() || !rxItemText.trim()) return;
    await addPrescription({
      patientId: `pat_${rxMrNumber.toLowerCase()}`,
      mrNumber: rxMrNumber.trim().toUpperCase(),
      patientName: rxPatientName.trim(),
      doctorName: rxDoctor,
      queueType: rxType,
      items: rxItemText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      status: 'incomplete',
      visitDate: TODAY_ISO,
      notes: 'Resep ditambahkan dari modul Farmasi.',
    });
    setShowAddRxModal(false);
  };

  const isQueueView = section === 'today_queue' || section === 'inpatient_queue';

  return (
    <div className="space-y-4">
      {/* Horizontal Pharmacy Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {PHARMACY_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSection(t.key)}
            className={`min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              section === t.key
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Queue View (Today's Queue & Inpatient Medication Queue) */}
      {isQueueView ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Header with Date Navigator & Add Prescription */}
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-6 border-b md:border-b-0 border-slate-200 pb-2 md:pb-0">
              <button
                type="button"
                onClick={() => setQueueTab('incomplete')}
                className={`pb-2 text-xs font-semibold tracking-wide border-b-2 transition-colors whitespace-nowrap ${
                  queueTab === 'incomplete'
                    ? 'border-sky-600 text-sky-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                INCOMPLETE
              </button>
              <button
                type="button"
                onClick={() => setQueueTab('completed')}
                className={`pb-2 text-xs font-semibold tracking-wide border-b-2 transition-colors whitespace-nowrap ${
                  queueTab === 'completed'
                    ? 'border-sky-600 text-sky-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                COMPLETED
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Date Stepper */}
              <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                <button
                  type="button"
                  onClick={() => handleCycleDate(-1)}
                  aria-label="Tanggal sebelumnya"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="px-2.5 text-xs font-medium text-sky-700 whitespace-nowrap"
                >
                  {selectedDate ? formatDisplayDate(selectedDate) : 'Semua Tanggal'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCycleDate(1)}
                  aria-label="Tanggal berikutnya"
                  className="min-h-[40px] min-w-[36px] flex items-center justify-center text-slate-600 hover:text-slate-900"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAddRxModal(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Prescription</span>
              </button>
            </div>
          </div>

          {/* Sort & Filter Toolbar */}
          <div className="px-4 sm:px-5 py-3 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Urutan Antrean</span>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'lifo' | 'fifo')}
                className="flex-1 min-h-[40px] px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="lifo">Terbaru di Atas (Default LIFO)</option>
                <option value="fifo">Terlama di Atas (FIFO)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap">Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="flex-1 min-h-[40px] px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="all">Semua Status</option>
                <option value="incomplete">Menunggu Disiapkan</option>
                <option value="dispensing">Sedang Diracik / Disiapkan</option>
              </select>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search patient name..."
                className="w-full min-h-[40px] pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {/* Queue Rows */}
          {filteredQueue.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">No queue data.</p>
              <p className="text-xs text-slate-500">
                Tidak ada resep pada tab atau tanggal ini. Klik "Add Prescription" untuk menambah resep baru.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredQueue.map((rx) => (
                <div
                  key={rx.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-medium text-sm text-slate-900">{rx.patientName}</span>
                      <span className="font-mono tabular-nums text-xs text-slate-500">{rx.mrNumber}</span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs text-slate-600">{rx.doctorName}</span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-xs text-slate-500">
                        {formatDisplayDate(rx.visitDate)}
                      </span>
                    </div>

                    <ul className="text-xs text-slate-700 space-y-0.5 pl-4 list-disc">
                      {rx.items.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>

                    {rx.notes && (
                      <p className="text-xs text-slate-500">{rx.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {rx.status === 'incomplete' && (
                      <button
                        type="button"
                        onClick={() => updatePrescriptionStatus(rx.id, 'dispensing')}
                        className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
                      >
                        Siapkan Obat
                      </button>
                    )}
                    {rx.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => updatePrescriptionStatus(rx.id, 'completed')}
                        className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                      >
                        Serahkan ke Pasien
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-md">
                        Completed
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Medication / Consumable / Defecta / Depot View */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {PHARMACY_TABS.find((t) => t.key === section)?.label}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {filteredInventory.length} item terdaftar · Pantau stok aman dan peringatan Defecta
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Cari obat atau kode..."
                className="w-full min-h-[42px] pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {filteredInventory.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Tidak ada item stok pada kategori ini.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Kode</th>
                      <th className="py-3 px-4">Nama Obat / BMHP</th>
                      <th className="py-3 px-4">Depot</th>
                      <th className="py-3 px-4 text-right">Harga Satuan</th>
                      <th className="py-3 px-4 text-right">Stok</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Penyesuaian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredInventory.map((med) => {
                      const isLow = med.stock <= med.minStock;
                      return (
                        <tr key={med.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">{med.code}</td>
                          <td className="py-3 px-4 font-medium text-slate-900">{med.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{med.depot}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-800 text-right">
                            {formatRupiah(med.price)}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-900 text-right">
                            {med.stock} {med.unit}
                          </td>
                          <td className="py-3 px-4">
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-rose-700 bg-rose-50 rounded-md">
                                <AlertTriangle className="w-3 h-3" />
                                Defecta (&le; {med.minStock})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-md">
                                Aman
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => adjustMedicationStock(med.id, -1)}
                                aria-label={`Kurangi stok ${med.name}`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center border border-slate-200 rounded-lg hover:bg-slate-100"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => adjustMedicationStock(med.id, 10)}
                                className="min-h-[36px] px-2.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                              >
                                +10 Restock
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stock Cards */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredInventory.map((med) => {
                  const isLow = med.stock <= med.minStock;
                  return (
                    <div key={med.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono tabular-nums text-[11px] text-slate-500">
                            {med.code} · {med.depot}
                          </div>
                          <div className="font-medium text-sm text-slate-900">{med.name}</div>
                        </div>
                        {isLow ? (
                          <span className="px-2 py-0.5 text-xs font-medium text-rose-700 bg-rose-50 rounded-md shrink-0">
                            Defecta
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-md shrink-0">
                            Aman
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-mono tabular-nums">{formatRupiah(med.price)}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          Stok: {med.stock} {med.unit}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => adjustMedicationStock(med.id, -1)}
                          className="flex-1 min-h-[44px] text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                        >
                          -1 Pakai
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustMedicationStock(med.id, 10)}
                          className="flex-1 min-h-[44px] text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg"
                        >
                          +10 Restock
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal: Add Prescription */}
      <ModalSheet
        open={showAddRxModal}
        onClose={() => setShowAddRxModal(false)}
        title="Tambah Resep Farmasi"
        subtitle="Masukkan item resep ke antrean farmasi klinik"
      >
        <form onSubmit={handleCreateRx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pasien *</label>
              <input
                type="text"
                required
                value={rxPatientName}
                onChange={(e) => setRxPatientName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. MR *</label>
              <input
                type="text"
                required
                value={rxMrNumber}
                onChange={(e) => setRxMrNumber(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dokter Penulis Resep</label>
              <select
                value={rxDoctor}
                onChange={(e) => setRxDoctor(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {CLINIC_DOCTORS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipe Antrean</label>
              <select
                value={rxType}
                onChange={(e) => setRxType(e.target.value as typeof rxType)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="today">Today&apos;s Queue (Rawat Jalan)</option>
                <option value="inpatient">Inpatient Medication Queue</option>
                <option value="compounded">Compounded (Racikan)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Daftar Obat (pisahkan dengan baris baru)
            </label>
            <textarea
              rows={4}
              required
              value={rxItemText}
              onChange={(e) => setRxItemText(e.target.value)}
              className="w-full p-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddRxModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
            >
              Simpan Resep
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
