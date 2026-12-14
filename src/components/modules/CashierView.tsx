import React, { useMemo, useState } from 'react';
import {
  BookCheck,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import { CLINIC_DOCTORS, TODAY_ISO } from '../../data/seedClinicData';
import { exportRowsToCsv, formatDisplayDate, formatRupiah } from '../../utils/formatters';
import { ModalSheet } from '../ModalSheet';
import type { InvoiceCategory, InvoiceRecord, PaymentMethod } from '../../types/clinic';

interface CashierViewProps {
  globalSearch: string;
}

const CASHIER_TABS: { key: 'all' | InvoiceCategory; label: string }[] = [
  { key: 'all', label: 'Payment' },
  { key: 'debt', label: 'Debt & Receivables' },
  { key: 'booking_fee', label: 'Booking Fee' },
  { key: 'deposit', label: 'Deposit' },
];

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'QRIS', 'Card', 'Transfer', 'Insurance'];

export function CashierView({ globalSearch }: CashierViewProps) {
  const { invoices, patients, addInvoice, settleInvoice } = useClinic();

  const [categoryTab, setCategoryTab] = useState<'all' | InvoiceCategory>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [payingInvoice, setPayingInvoice] = useState<InvoiceRecord | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('QRIS');
  const [payAmount, setPayAmount] = useState<number>(0);

  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceRecord | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showCloseBookModal, setShowCloseBookModal] = useState(false);
  const [showRanapModal, setShowRanapModal] = useState(false);

  // New Invoice form state
  const [invPatientName, setInvPatientName] = useState(patients[0]?.fullName || 'Dara Adinda Permata');
  const [invMrNumber, setInvMrNumber] = useState(patients[0]?.mrNumber || 'MR00000016');
  const [invDoctor, setInvDoctor] = useState(CLINIC_DOCTORS[0]);
  const [invCategory, setInvCategory] = useState<InvoiceCategory>('payment');
  const [invProcText, setInvProcText] = useState('Doctor Consultation');
  const [invMedText, setInvMedText] = useState('Farsifen 400 (400 mg) 10 Tablet');
  const [invTotal, setInvTotal] = useState<number>(250000);

  const queryTerm = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (categoryTab === 'debt' && inv.status === 'paid_off' && inv.category !== 'debt') return false;
      if (categoryTab === 'booking_fee' && inv.category !== 'booking_fee') return false;
      if (categoryTab === 'deposit' && inv.category !== 'deposit') return false;

      if (startDate && inv.visitDate < startDate) return false;
      if (endDate && inv.visitDate > endDate) return false;

      if (queryTerm) {
        const match =
          inv.patientName.toLowerCase().includes(queryTerm) ||
          inv.mrNumber.toLowerCase().includes(queryTerm) ||
          inv.doctorName.toLowerCase().includes(queryTerm) ||
          inv.invoiceNo.toLowerCase().includes(queryTerm);
        if (!match) return false;
      }
      return true;
    });
  }, [invoices, categoryTab, startDate, endDate, queryTerm]);

  const closeBookSummary = useMemo(() => {
    const paid = invoices.filter((i) => i.status === 'paid_off');
    const unpaid = invoices.filter((i) => i.status !== 'paid_off');
    const byMethod: Record<string, number> = {};
    paid.forEach((i) => {
      byMethod[i.paymentMethod] = (byMethod[i.paymentMethod] || 0) + i.paidAmount;
    });
    return {
      totalCollected: paid.reduce((acc, i) => acc + i.paidAmount, 0),
      totalReceivable: unpaid.reduce((acc, i) => acc + (i.totalAmount - i.paidAmount), 0),
      paidCount: paid.length,
      unpaidCount: unpaid.length,
      byMethod,
    };
  }, [invoices]);

  const handleOpenPay = (inv: InvoiceRecord) => {
    setPayingInvoice(inv);
    setPayAmount(inv.totalAmount - inv.paidAmount);
    setPayMethod('QRIS');
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    const totalPaid = payingInvoice.paidAmount + payAmount;
    const nextStatus = totalPaid >= payingInvoice.totalAmount ? 'paid_off' : 'partial';
    await settleInvoice(payingInvoice.id, Math.min(totalPaid, payingInvoice.totalAmount), payMethod, nextStatus);
    setPayingInvoice(null);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invPatientName.trim() || !invMrNumber.trim()) return;
    await addInvoice({
      patientId: `pat_${invMrNumber.toLowerCase()}`,
      mrNumber: invMrNumber.trim().toUpperCase(),
      patientName: invPatientName.trim(),
      doctorName: invDoctor,
      category: invCategory,
      visitDate: TODAY_ISO,
      procedures: invProcText.split('\n').map((s) => s.trim()).filter(Boolean),
      medications: invMedText.split('\n').map((s) => s.trim()).filter(Boolean),
      totalAmount: Math.max(0, Number(invTotal) || 0),
      paidAmount: 0,
      paymentMethod: 'Unpaid',
      status: 'unpaid',
    });
    setShowNewModal(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      'gili-clinic-cashier.csv',
      ['Invoice No', 'Visit Date', 'MR Number', 'Patient Name', 'Doctor', 'Total', 'Paid', 'Method', 'Status'],
      filtered.map((inv) => [
        inv.invoiceNo,
        inv.visitDate,
        inv.mrNumber,
        inv.patientName,
        inv.doctorName,
        inv.totalAmount,
        inv.paidAmount,
        inv.paymentMethod,
        inv.status,
      ])
    );
  };

  return (
    <div className="space-y-4">
      {/* Horizontal Cashier Sub-Nav */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {CASHIER_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setCategoryTab(t.key)}
            className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              categoryTab === t.key
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search & Cashier Actions Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search for patient name, doctor or invoice"
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCloseBookModal(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 bg-white border border-sky-200 rounded-lg hover:bg-sky-50 whitespace-nowrap"
            >
              <BookCheck className="w-4 h-4 shrink-0" />
              <span>Close Book</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Payment</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRanapModal(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <span>Preview Ranap</span>
            </button>
          </div>
        </div>

        {/* Date Range Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            {(startDate || endDate || localSearch) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setLocalSearch('');
                }}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 rounded-lg hover:bg-sky-100"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Invoice Ledger List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada tagihan atau transaksi yang sesuai filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {/* Desktop Column Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <div className="col-span-2">Invoice</div>
              <div className="col-span-2">Full Name of Patient</div>
              <div className="col-span-5">Remarks (Medical Personnel, Procedure & Medication)</div>
              <div className="col-span-1 text-right">Total</div>
              <div className="col-span-2 text-right">Actions</div>
            </div>

            {filtered.map((inv) => {
              const isPaid = inv.status === 'paid_off';
              return (
                <div
                  key={inv.id}
                  className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start hover:bg-slate-50/70 transition-colors"
                >
                  {/* Invoice & Date */}
                  <div className="lg:col-span-2 space-y-1">
                    <div className="text-xs text-slate-500">{formatDisplayDate(inv.visitDate)}</div>
                    <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {inv.mrNumber}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-400">
                      {inv.invoiceNo}
                    </div>
                  </div>

                  {/* Patient Name */}
                  <div className="lg:col-span-2">
                    <div className="text-sm font-medium text-slate-900">{inv.patientName}</div>
                    <div className="text-xs text-slate-500 capitalize mt-0.5">
                      {inv.category.replace('_', ' ')}
                    </div>
                  </div>

                  {/* Remarks */}
                  <div className="lg:col-span-5 space-y-2 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-slate-500">Medical Personnel</span>
                      <span className="col-span-2 font-medium text-slate-800">{inv.doctorName}</span>
                    </div>

                    {inv.procedures.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-slate-500">Procedure</span>
                        <div className="col-span-2 text-slate-700 space-y-0.5">
                          {inv.procedures.map((p, i) => (
                            <div key={i}>{p}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {inv.medications.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        <span className="text-slate-500">Medication</span>
                        <div className="col-span-2 text-slate-700 space-y-0.5">
                          {inv.medications.map((m, i) => (
                            <div key={i}>{m}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-slate-500">Payment Method</span>
                      <span className="col-span-2 text-slate-800 font-medium">{inv.paymentMethod}</span>
                    </div>
                  </div>

                  {/* Total Amount */}
                  <div className="lg:col-span-1 lg:text-right flex lg:block items-center justify-between border-t lg:border-t-0 pt-2 lg:pt-0 border-slate-100">
                    <span className="text-xs text-slate-500 lg:hidden">Total Tagihan</span>
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {formatRupiah(inv.totalAmount)}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="lg:col-span-2 flex lg:justify-end items-center gap-2">
                    {isPaid ? (
                      <>
                        <span className="px-3 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg whitespace-nowrap">
                          Paid Off
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptInvoice(inv)}
                          aria-label={`Cetak kwitansi ${inv.patientName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenPay(inv)}
                        className="w-full lg:w-auto min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap"
                      >
                        Pay
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Settle Payment */}
      <ModalSheet
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        title={`Proses Pembayaran · ${payingInvoice?.invoiceNo || ''}`}
        subtitle={`${payingInvoice?.patientName || ''} (${payingInvoice?.mrNumber || ''})`}
      >
        {payingInvoice && (
          <form onSubmit={handleConfirmPayment} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex items-center justify-between">
              <span className="text-xs text-slate-600">Sisa Tagihan</span>
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
                {formatRupiah(payingInvoice.totalAmount - payingInvoice.paidAmount)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Metode Pembayaran</label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`min-h-[42px] px-2 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      payMethod === m
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Pembayaran (IDR)</label>
              <input
                type="number"
                min={1000}
                max={payingInvoice.totalAmount - payingInvoice.paidAmount}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-4 h-4" />
                Konfirmasi Lunas
              </button>
            </div>
          </form>
        )}
      </ModalSheet>

      {/* Modal: Receipt / Kwitansi */}
      <ModalSheet
        open={Boolean(receiptInvoice)}
        onClose={() => setReceiptInvoice(null)}
        title="Kwitansi Pembayaran Resmi"
        subtitle="Gili Emergency Medical Clinic · Gili Trawangan"
        maxWidthClass="max-w-md"
      >
        {receiptInvoice && (
          <div className="space-y-4 text-xs">
            <div className="border-b border-slate-200 pb-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">No. Invoice</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {receiptInvoice.invoiceNo}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pasien</span>
                <span className="font-medium text-slate-900">
                  {receiptInvoice.patientName} ({receiptInvoice.mrNumber})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Dokter</span>
                <span className="text-slate-800">{receiptInvoice.doctorName}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Rincian Tindakan & Obat</div>
              {[...receiptInvoice.procedures, ...receiptInvoice.medications].map((item, idx) => (
                <div key={idx} className="text-slate-600">
                  · {item}
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
              <div>
                <div className="text-slate-500">Dibayar via {receiptInvoice.paymentMethod}</div>
                <div className="text-emerald-700 font-semibold">LUNAS (PAID OFF)</div>
              </div>
              <div className="font-mono tabular-nums text-base font-bold text-slate-900">
                {formatRupiah(receiptInvoice.paidAmount)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReceiptInvoice(null)}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg"
            >
              Tutup Kwitansi
            </button>
          </div>
        )}
      </ModalSheet>

      {/* Modal: New Payment / Invoice */}
      <ModalSheet
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Buat Tagihan / Pembayaran Baru"
        subtitle="Gili Emergency Medical Clinic · Kasir"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pasien *</label>
              <input
                type="text"
                required
                value={invPatientName}
                onChange={(e) => setInvPatientName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. MR *</label>
              <input
                type="text"
                required
                value={invMrNumber}
                onChange={(e) => setInvMrNumber(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
              <select
                value={invCategory}
                onChange={(e) => setInvCategory(e.target.value as InvoiceCategory)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="payment">Payment (Pembayaran Umum)</option>
                <option value="debt">Debt & Receivables (Piutang)</option>
                <option value="booking_fee">Booking Fee</option>
                <option value="deposit">Deposit Rawat Inap</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tenaga Medis</label>
              <select
                value={invDoctor}
                onChange={(e) => setInvDoctor(e.target.value)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Tindakan (1 per baris)</label>
              <textarea
                rows={3}
                value={invProcText}
                onChange={(e) => setInvProcText(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Obat (1 per baris)</label>
              <textarea
                rows={3}
                value={invMedText}
                onChange={(e) => setInvMedText(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Total Tagihan (IDR)</label>
            <input
              type="number"
              min={0}
              required
              value={invTotal}
              onChange={(e) => setInvTotal(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
            />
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
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
            >
              Buat Tagihan
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Close Book (Tutup Buku Kasir) */}
      <ModalSheet
        open={showCloseBookModal}
        onClose={() => setShowCloseBookModal(false)}
        title="Ringkasan Tutup Buku Kasir (Close Book)"
        subtitle="Rekapitulasi penerimaan dan piutang Gili Emergency Medical Clinic"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5">
              <div className="text-emerald-700 font-medium">Total Terbayar ({closeBookSummary.paidCount})</div>
              <div className="font-mono tabular-nums text-base font-bold text-emerald-900 mt-1">
                {formatRupiah(closeBookSummary.totalCollected)}
              </div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5">
              <div className="text-rose-700 font-medium">Piutang ({closeBookSummary.unpaidCount})</div>
              <div className="font-mono tabular-nums text-base font-bold text-rose-900 mt-1">
                {formatRupiah(closeBookSummary.totalReceivable)}
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {Object.entries(closeBookSummary.byMethod).map(([method, amt]) => (
              <div key={method} className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-600">{method}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatRupiah(amt)}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCloseBookModal(false)}
            className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg"
          >
            Selesai
          </button>
        </div>
      </ModalSheet>

      {/* Modal: Preview Ranap */}
      <ModalSheet
        open={showRanapModal}
        onClose={() => setShowRanapModal(false)}
        title="Preview Tagihan Rawat Inap & Observasi"
        subtitle="Daftar deposit dan tindakan pasien observasi aktif"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3 text-xs">
          {invoices
            .filter((i) => i.category === 'deposit' || i.procedures.some((p) => p.includes('IV')))
            .map((i) => (
              <div key={i.id} className="border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900">{i.patientName}</div>
                  <div className="font-mono tabular-nums text-slate-500">
                    {i.mrNumber} · {i.invoiceNo}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatRupiah(i.totalAmount)}
                  </div>
                  <div className={i.status === 'paid_off' ? 'text-emerald-700' : 'text-amber-700'}>
                    {i.status === 'paid_off' ? 'Paid Off' : 'Pending'}
                  </div>
                </div>
              </div>
            ))}
          <button
            type="button"
            onClick={() => setShowRanapModal(false)}
            className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg"
          >
            Tutup Preview
          </button>
        </div>
      </ModalSheet>
    </div>
  );
}
