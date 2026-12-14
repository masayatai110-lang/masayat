import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import {
  appendSheetValues,
  clearSheetValues,
  createClinicSpreadsheet,
  extractSpreadsheetId,
  getSheetValues,
  getSpreadsheetMetadata,
  listUserSpreadsheets,
  overwriteSheetValues,
  WorkspaceAuthError,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from '../../lib/googleSheets';
import { GoogleSignInButton } from '../GoogleSignInButton';
import { ModalSheet } from '../ModalSheet';

interface GoogleSheetsViewProps {
  globalSearch: string;
}

type ClinicDatasetKey =
  | 'registrations'
  | 'patients'
  | 'emrNotes'
  | 'labOrders'
  | 'medications'
  | 'invoices';

const DATASET_OPTIONS: { key: ClinicDatasetKey; label: string; suggestedTab: string }[] = [
  { key: 'registrations', label: 'Registrasi & Antrean', suggestedTab: 'Registrasi' },
  { key: 'patients', label: 'Data Master Pasien', suggestedTab: 'Pasien' },
  { key: 'emrNotes', label: 'Rekam Medis (EMR)', suggestedTab: 'EMR' },
  { key: 'labOrders', label: 'Order Laboratorium', suggestedTab: 'Laboratorium' },
  { key: 'medications', label: 'Stok & Obat Farmasi', suggestedTab: 'Farmasi' },
  { key: 'invoices', label: 'Kasir & Tagihan', suggestedTab: 'Kasir' },
];

type PendingMutation =
  | {
      type: 'overwrite' | 'append';
      datasetKey: ClinicDatasetKey;
      datasetLabel: string;
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      headers: string[];
      dataRows: (string | number)[][];
    }
  | {
      type: 'clear';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      existingRowCount: number;
    }
  | {
      type: 'append_manual';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      rowValues: string[];
    };

export function GoogleSheetsView({ globalSearch }: GoogleSheetsViewProps) {
  const {
    user,
    workspaceToken,
    isSigningIn,
    connectWorkspace,
    clearWorkspaceToken,
    showToast,
    patients,
    registrations,
    emrNotes,
    labOrders,
    medications,
    invoices,
  } = useClinic();

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [manualUrlInput, setManualUrlInput] = useState('');

  const [selectedMeta, setSelectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [activeTabTitle, setActiveTabTitle] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [rowSearch, setRowSearch] = useState('');

  const [selectedDataset, setSelectedDataset] = useState<ClinicDatasetKey>('registrations');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSheetTitle, setNewSheetTitle] = useState('Gili Emergency Medical Clinic - Laporan');
  const [creatingSheet, setCreatingSheet] = useState(false);

  const [showAddRowModal, setShowAddRowModal] = useState(false);
  const [manualRowCells, setManualRowCells] = useState<string[]>([]);

  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [executingMutation, setExecutingMutation] = useState(false);

  const handleApiError = useCallback(
    (err: unknown, fallbackMsg: string) => {
      if (err instanceof WorkspaceAuthError) {
        if (err.status === 401) {
          clearWorkspaceToken();
        }
        setSheetError(err.message);
        showToast(err.message);
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMsg;
      setSheetError(msg);
      showToast(msg);
    },
    [clearWorkspaceToken, showToast]
  );

  const fetchDriveFiles = useCallback(
    async (token: string, queryText?: string) => {
      setLoadingFiles(true);
      setSheetError(null);
      try {
        const files = await listUserSpreadsheets(token, queryText);
        setDriveFiles(files);
      } catch (err) {
        handleApiError(err, 'Gagal memuat daftar Google Sheets dari Drive.');
      } finally {
        setLoadingFiles(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (workspaceToken) {
      void fetchDriveFiles(workspaceToken);
    }
  }, [workspaceToken, fetchDriveFiles]);

  const loadTabContent = useCallback(
    async (token: string, spreadsheetId: string, tabTitle: string) => {
      setLoadingSheet(true);
      setSheetError(null);
      try {
        const values = await getSheetValues(token, spreadsheetId, tabTitle);
        setSheetRows(values);
      } catch (err) {
        handleApiError(err, `Gagal membaca tab "${tabTitle}".`);
      } finally {
        setLoadingSheet(false);
      }
    },
    [handleApiError]
  );

  const openSpreadsheetById = useCallback(
    async (rawInput: string) => {
      if (!workspaceToken) return;
      const spreadsheetId = extractSpreadsheetId(rawInput);
      if (!spreadsheetId) {
        showToast('Masukkan ID atau URL Google Sheets yang valid.');
        return;
      }
      setLoadingSheet(true);
      setSheetError(null);
      try {
        const meta = await getSpreadsheetMetadata(workspaceToken, spreadsheetId);
        setSelectedMeta(meta);
        const firstTab = meta.sheets[0]?.title || '';
        setActiveTabTitle(firstTab);
        if (firstTab) {
          const matchedDataset = DATASET_OPTIONS.find(
            (d) => d.suggestedTab.toLowerCase() === firstTab.toLowerCase()
          );
          if (matchedDataset) setSelectedDataset(matchedDataset.key);
          await loadTabContent(workspaceToken, meta.spreadsheetId, firstTab);
        } else {
          setSheetRows([]);
        }
      } catch (err) {
        handleApiError(err, 'Gagal membuka metadata spreadsheet.');
      } finally {
        setLoadingSheet(false);
      }
    },
    [workspaceToken, loadTabContent, handleApiError, showToast]
  );

  const handleSelectTab = async (tabTitle: string) => {
    if (!workspaceToken || !selectedMeta) return;
    setActiveTabTitle(tabTitle);
    const matchedDataset = DATASET_OPTIONS.find(
      (d) => d.suggestedTab.toLowerCase() === tabTitle.toLowerCase()
    );
    if (matchedDataset) {
      setSelectedDataset(matchedDataset.key);
    }
    await loadTabContent(workspaceToken, selectedMeta.spreadsheetId, tabTitle);
  };

  const buildDatasetRows = useCallback(
    (key: ClinicDatasetKey): { headers: string[]; rows: (string | number)[][] } => {
      switch (key) {
        case 'registrations':
          return {
            headers: [
              'No. Antrean',
              'Tanggal Kunjungan',
              'Jam Datang',
              'No. RM',
              'Nama Pasien',
              'Unit',
              'Poli',
              'Dokter',
              'Penjamin',
              'Status',
            ],
            rows: registrations.map((r) => [
              r.queueNo,
              r.visitDate,
              r.arrivalTime,
              r.mrNumber,
              r.patientName,
              r.unit,
              r.clinic,
              r.doctorName,
              r.paymentMethod,
              r.status,
            ]),
          };
        case 'patients':
          return {
            headers: ['No. RM', 'Nama Lengkap', 'Gender', 'Tgl Lahir', 'Telepon', 'Penjamin', 'Alamat'],
            rows: patients.map((p) => [
              p.mrNumber,
              p.fullName,
              p.gender,
              p.dob || '-',
              p.phone || '-',
              p.insurance,
              p.address || 'Gili Trawangan',
            ]),
          };
        case 'emrNotes':
          return {
            headers: [
              'Tanggal',
              'No. RM',
              'Pasien',
              'Dokter',
              'Keluhan Utama',
              'TD',
              'Nadi',
              'Suhu',
              'SpO2',
              'Diagnosis',
              'Tindakan',
              'Obat',
              'Status',
            ],
            rows: emrNotes.map((e) => [
              e.visitDate,
              e.mrNumber,
              e.patientName,
              e.doctorName,
              e.chiefComplaint,
              e.vitalBp || '-',
              e.vitalHr || '-',
              e.vitalTemp || '-',
              e.vitalSpo2 || '-',
              e.diagnosis,
              e.procedures.join('; '),
              e.medications.join('; '),
              e.status,
            ]),
          };
        case 'labOrders':
          return {
            headers: [
              'No. Order',
              'Tanggal',
              'Jam',
              'No. RM',
              'Pasien',
              'Pemeriksaan',
              'Asal Unit',
              'Dokter Pengirim',
              'Status',
              'Hasil',
            ],
            rows: labOrders.map((l) => [
              l.orderNo,
              l.visitDate,
              l.orderTime,
              l.mrNumber,
              l.patientName,
              l.labType,
              l.source,
              l.referringDoctor,
              l.status,
              l.resultSummary || '-',
            ]),
          };
        case 'medications':
          return {
            headers: ['Kode', 'Nama Item', 'Kategori', 'Satuan', 'Stok', 'Min. Stok', 'Harga (IDR)', 'Depot'],
            rows: medications.map((m) => [
              m.code,
              m.name,
              m.category,
              m.unit,
              m.stock,
              m.minStock,
              m.price,
              m.depot,
            ]),
          };
        case 'invoices':
          return {
            headers: [
              'No. Invoice',
              'Tanggal',
              'No. RM',
              'Pasien',
              'Dokter',
              'Kategori',
              'Total (IDR)',
              'Terbayar (IDR)',
              'Metode',
              'Status',
            ],
            rows: invoices.map((inv) => [
              inv.invoiceNo,
              inv.visitDate,
              inv.mrNumber,
              inv.patientName,
              inv.doctorName,
              inv.category,
              inv.totalAmount,
              inv.paidAmount,
              inv.paymentMethod,
              inv.status,
            ]),
          };
      }
    },
    [registrations, patients, emrNotes, labOrders, medications, invoices]
  );

  const handleCreateSpreadsheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceToken || !newSheetTitle.trim()) return;
    setCreatingSheet(true);
    setSheetError(null);
    try {
      const created = await createClinicSpreadsheet(workspaceToken, newSheetTitle.trim());
      setShowCreateModal(false);
      setSelectedMeta(created);
      const firstTab = created.sheets[0]?.title || 'Registrasi';
      setActiveTabTitle(firstTab);
      setSelectedDataset('registrations');
      setSheetRows([]);
      showToast(`Spreadsheet "${created.title}" berhasil dibuat di Google Drive.`);
      void fetchDriveFiles(workspaceToken);
    } catch (err) {
      handleApiError(err, 'Gagal membuat spreadsheet baru.');
    } finally {
      setCreatingSheet(false);
    }
  };

  const requestSyncConfirmation = (mode: 'overwrite' | 'append') => {
    if (!selectedMeta || !activeTabTitle) return;
    const option = DATASET_OPTIONS.find((d) => d.key === selectedDataset)!;
    const { headers, rows } = buildDatasetRows(selectedDataset);
    setPendingMutation({
      type: mode,
      datasetKey: selectedDataset,
      datasetLabel: option.label,
      spreadsheetId: selectedMeta.spreadsheetId,
      spreadsheetTitle: selectedMeta.title,
      sheetTitle: activeTabTitle,
      headers,
      dataRows: rows,
    });
  };

  const requestClearConfirmation = () => {
    if (!selectedMeta || !activeTabTitle) return;
    setPendingMutation({
      type: 'clear',
      spreadsheetId: selectedMeta.spreadsheetId,
      spreadsheetTitle: selectedMeta.title,
      sheetTitle: activeTabTitle,
      existingRowCount: sheetRows.length,
    });
  };

  const openManualAddRow = () => {
    const colHeaders = sheetRows[0] && sheetRows[0].length > 0 ? sheetRows[0] : ['Kolom 1', 'Kolom 2', 'Kolom 3'];
    setManualRowCells(colHeaders.map(() => ''));
    setShowAddRowModal(true);
  };

  const handleSubmitManualRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeta || !activeTabTitle) return;
    setShowAddRowModal(false);
    setPendingMutation({
      type: 'append_manual',
      spreadsheetId: selectedMeta.spreadsheetId,
      spreadsheetTitle: selectedMeta.title,
      sheetTitle: activeTabTitle,
      rowValues: manualRowCells,
    });
  };

  const handleConfirmMutation = async () => {
    if (!workspaceToken || !pendingMutation) return;
    setExecutingMutation(true);
    setSheetError(null);
    try {
      if (pendingMutation.type === 'overwrite') {
        const allRows = [pendingMutation.headers, ...pendingMutation.dataRows];
        const res = await overwriteSheetValues(
          workspaceToken,
          pendingMutation.spreadsheetId,
          pendingMutation.sheetTitle,
          allRows
        );
        showToast(
          `${res.updatedRows} baris (${pendingMutation.datasetLabel}) berhasil ditulis ke tab "${pendingMutation.sheetTitle}".`
        );
      } else if (pendingMutation.type === 'append') {
        const hasHeaderAlready = sheetRows.length > 0;
        const rowsToAppend = hasHeaderAlready
          ? pendingMutation.dataRows
          : [pendingMutation.headers, ...pendingMutation.dataRows];
        const res = await appendSheetValues(
          workspaceToken,
          pendingMutation.spreadsheetId,
          pendingMutation.sheetTitle,
          rowsToAppend
        );
        showToast(
          `${res.updatedRows} baris berhasil ditambahkan ke tab "${pendingMutation.sheetTitle}".`
        );
      } else if (pendingMutation.type === 'append_manual') {
        await appendSheetValues(
          workspaceToken,
          pendingMutation.spreadsheetId,
          pendingMutation.sheetTitle,
          [pendingMutation.rowValues]
        );
        showToast(`1 baris baru ditambahkan ke tab "${pendingMutation.sheetTitle}".`);
      } else if (pendingMutation.type === 'clear') {
        await clearSheetValues(
          workspaceToken,
          pendingMutation.spreadsheetId,
          pendingMutation.sheetTitle
        );
        showToast(`Isi tab "${pendingMutation.sheetTitle}" berhasil dikosongkan.`);
      }

      const targetId = pendingMutation.spreadsheetId;
      const targetTab = pendingMutation.sheetTitle;
      setPendingMutation(null);
      await loadTabContent(workspaceToken, targetId, targetTab);
    } catch (err) {
      handleApiError(err, 'Gagal memperbarui Google Sheets.');
      setPendingMutation(null);
    } finally {
      setExecutingMutation(false);
    }
  };

  const tableHeaders = useMemo(() => {
    if (sheetRows.length === 0) return [];
    return sheetRows[0];
  }, [sheetRows]);

  const filteredTableRows = useMemo(() => {
    if (sheetRows.length <= 1) return [];
    const data = sheetRows.slice(1);
    const term = (rowSearch || globalSearch).trim().toLowerCase();
    if (!term) return data;
    return data.filter((row) => row.some((cell) => cell.toLowerCase().includes(term)));
  }, [sheetRows, rowSearch, globalSearch]);

  if (!workspaceToken) {
    return (
      <div className="max-w-2xl mx-auto mt-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Hubungkan Google Sheets Klinik
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {user
                  ? `Akun ${user.email} sedang aktif. Silakan masuk ulang dengan Google untuk mengotorisasi sesi akses Google Sheets & Drive.`
                  : 'Masuk dengan akun Google untuk membaca, membuat, dan menyinkronkan data registrasi, pasien, EMR, lab, farmasi, dan kasir ke Google Sheets.'}
              </p>
            </div>
          </div>

          {sheetError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {sheetError}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <GoogleSignInButton
              onClick={() => void connectWorkspace()}
              disabled={isSigningIn}
              label={isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Drive Picker & Create New */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900">
              Integrasi Google Sheets
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Terhubung sebagai {user?.email || 'Akun Google'} · Pilih spreadsheet dari Drive atau buat baru
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4 shrink-0" />
              <span>Buat Spreadsheet Klinik</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchDriveFiles(workspaceToken, driveSearch)}
              disabled={loadingFiles}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loadingFiles ? 'animate-spin' : ''}`} />
              <span>Muat Ulang Drive</span>
            </button>
          </div>
        </div>

        {/* Open by URL/ID + Search Drive */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchDriveFiles(workspaceToken, driveSearch);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="Cari nama spreadsheet di Google Drive..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
            >
              Cari
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void openSpreadsheetById(manualUrlInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualUrlInput}
              onChange={(e) => setManualUrlInput(e.target.value)}
              placeholder="Tempel URL atau ID Google Sheets..."
              className="flex-1 min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>Buka</span>
            </button>
          </form>
        </div>

        {sheetError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between gap-3">
            <span>{sheetError}</span>
            <GoogleSignInButton
              onClick={() => void connectWorkspace()}
              disabled={isSigningIn}
              label="Masuk Ulang"
              className="h-9 text-xs px-3"
            />
          </div>
        )}
      </div>

      {/* Main Split: Spreadsheet List + Selected Sheet Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Drive Spreadsheet List */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              File Google Sheets ({driveFiles.length})
            </h3>
          </div>

          <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
            {loadingFiles ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Memuat daftar spreadsheet dari Google Drive...
              </div>
            ) : driveFiles.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada spreadsheet ditemukan. Klik "Buat Spreadsheet Klinik" untuk memulai.
              </div>
            ) : (
              driveFiles.map((file) => {
                const isSelected = selectedMeta?.spreadsheetId === file.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => void openSpreadsheetById(file.id)}
                    className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium truncate ${
                          isSelected ? 'text-sky-800' : 'text-slate-900'
                        }`}
                      >
                        {file.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                        {file.modifiedTime
                          ? `Diubah ${new Date(file.modifiedTime).toLocaleDateString('id-ID')}`
                          : file.id}
                      </div>
                    </div>
                    <FileSpreadsheet
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isSelected ? 'text-sky-600' : 'text-emerald-600'
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Active Spreadsheet Viewer & Clinic Sync Controls */}
        <section className="lg:col-span-8 space-y-4 min-w-0">
          {!selectedMeta ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-800">
                Pilih spreadsheet di sebelah kiri
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Anda dapat melihat isi tab secara langsung, menyinkronkan data klinik (Registrasi, Pasien, EMR, Lab, Farmasi, Kasir), atau membuat file baru.
              </p>
            </div>
          ) : (
            <>
              {/* Selected Spreadsheet Header + Tabs */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                      {selectedMeta.title}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      ID: {selectedMeta.spreadsheetId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        activeTabTitle &&
                        void loadTabContent(workspaceToken, selectedMeta.spreadsheetId, activeTabTitle)
                      }
                      disabled={loadingSheet}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSheet ? 'animate-spin' : ''}`} />
                      <span>Segarkan Tab</span>
                    </button>
                    <a
                      href={selectedMeta.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 whitespace-nowrap"
                    >
                      <span>Buka di Sheets</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {/* Dynamic Sheet Tabs from Metadata */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-slate-200 pt-3">
                  {selectedMeta.sheets.map((tab) => {
                    const active = tab.title === activeTabTitle;
                    return (
                      <button
                        key={tab.sheetId}
                        type="button"
                        onClick={() => void handleSelectTab(tab.title)}
                        className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tab.title}
                      </button>
                    );
                  })}
                </div>

                {/* Clinic Data Sync Controls */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Data Klinik untuk Disinkronkan ke Tab "{activeTabTitle}"
                      </label>
                      <select
                        value={selectedDataset}
                        onChange={(e) => setSelectedDataset(e.target.value as ClinicDatasetKey)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
                      >
                        {DATASET_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:pt-5 shrink-0">
                      <button
                        type="button"
                        onClick={() => requestSyncConfirmation('overwrite')}
                        className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Timpa Isi Tab</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestSyncConfirmation('append')}
                        className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Tambah Baris</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openManualAddRow}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah 1 Baris Manual</span>
                      </button>
                      <button
                        type="button"
                        onClick={requestClearConfirmation}
                        disabled={sheetRows.length === 0}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Kosongkan Tab</span>
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {sheetRows.length} baris terbaca di "{activeTabTitle}"
                    </div>
                  </div>
                </div>
              </div>

              {/* Sheet Data Table Preview */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs font-semibold text-slate-800">
                    Pratinjau Data Tab: {activeTabTitle}
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={rowSearch}
                      onChange={(e) => setRowSearch(e.target.value)}
                      placeholder="Filter baris di tab ini..."
                      className="w-full min-h-[36px] pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>

                {loadingSheet ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Membaca sel dari Google Sheets...
                  </div>
                ) : sheetRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Tab "{activeTabTitle}" masih kosong. Gunakan tombol "Timpa Isi Tab" atau "Tambah Baris" di atas untuk mengisi data klinik.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[460px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2.5 font-mono text-[11px] font-medium text-slate-400 border-r border-slate-200 w-10">
                            #
                          </th>
                          {tableHeaders.map((header, idx) => (
                            <th
                              key={idx}
                              className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap border-r border-slate-200 last:border-r-0"
                            >
                              {header || `Kolom ${idx + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredTableRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={tableHeaders.length + 1}
                              className="px-4 py-6 text-center text-slate-500"
                            >
                              Tidak ada baris yang cocok dengan pencarian.
                            </td>
                          </tr>
                        ) : (
                          filteredTableRows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono tabular-nums text-[11px] text-slate-400 border-r border-slate-200">
                                {rIdx + 2}
                              </td>
                              {tableHeaders.map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-3 py-2 text-slate-700 whitespace-nowrap border-r border-slate-200 last:border-r-0 max-w-[260px] truncate"
                                  title={row[cIdx] || ''}
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Modal: Create New Clinic Spreadsheet */}
      <ModalSheet
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Buat Spreadsheet Klinik Baru"
        subtitle="Otomatis membuat tab Registrasi, Pasien, EMR, Laboratorium, Farmasi, dan Kasir"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateSpreadsheet} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama File Google Sheets *
            </label>
            <input
              type="text"
              required
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingSheet}
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
            >
              {creatingSheet ? 'Membuat...' : 'Buat Spreadsheet'}
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* Modal: Add 1 Manual Row */}
      <ModalSheet
        open={showAddRowModal}
        onClose={() => setShowAddRowModal(false)}
        title={`Tambah Baris Baru · ${activeTabTitle}`}
        subtitle={selectedMeta?.title}
      >
        <form onSubmit={handleSubmitManualRow} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
            {manualRowCells.map((val, idx) => (
              <div key={idx}>
                <label className="block text-[11px] font-medium text-slate-600 mb-1 truncate">
                  {sheetRows[0]?.[idx] || `Kolom ${idx + 1}`}
                </label>
                <input
                  type="text"
                  value={val}
                  onChange={(e) =>
                    setManualRowCells((prev) => prev.map((c, i) => (i === idx ? e.target.value : c)))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddRowModal(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
            >
              Lanjutkan
            </button>
          </div>
        </form>
      </ModalSheet>

      {/* MANDATORY Explicit Confirmation Dialog for Mutating / Destructive Google Sheets Operations */}
      <ModalSheet
        open={Boolean(pendingMutation)}
        onClose={() => !executingMutation && setPendingMutation(null)}
        title="Konfirmasi Perubahan Google Sheets"
        subtitle={pendingMutation?.spreadsheetTitle}
        maxWidthClass="max-w-md"
      >
        {pendingMutation && (
          <div className="space-y-4">
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                {pendingMutation.type === 'overwrite' && (
                  <>
                    <div className="font-semibold">
                      Timpa seluruh isi tab "{pendingMutation.sheetTitle}"?
                    </div>
                    <p>
                      Seluruh data lama di tab <strong>{pendingMutation.sheetTitle}</strong> pada file{' '}
                      <strong>{pendingMutation.spreadsheetTitle}</strong> akan dihapus dan diganti dengan{' '}
                      <strong>{pendingMutation.dataRows.length} baris</strong> data{' '}
                      <strong>{pendingMutation.datasetLabel}</strong> (beserta 1 baris header).
                    </p>
                  </>
                )}
                {pendingMutation.type === 'append' && (
                  <>
                    <div className="font-semibold">
                      Tambahkan {pendingMutation.dataRows.length} baris ke tab "{pendingMutation.sheetTitle}"?
                    </div>
                    <p>
                      Sebanyak <strong>{pendingMutation.dataRows.length} baris</strong> data{' '}
                      <strong>{pendingMutation.datasetLabel}</strong> akan ditambahkan di bagian bawah tab{' '}
                      <strong>{pendingMutation.sheetTitle}</strong>.
                    </p>
                  </>
                )}
                {pendingMutation.type === 'append_manual' && (
                  <>
                    <div className="font-semibold">
                      Tambahkan 1 baris baru ke tab "{pendingMutation.sheetTitle}"?
                    </div>
                    <p>
                      Data baru ({pendingMutation.rowValues.filter(Boolean).length} sel terisi) akan ditambahkan ke spreadsheet{' '}
                      <strong>{pendingMutation.spreadsheetTitle}</strong>.
                    </p>
                  </>
                )}
                {pendingMutation.type === 'clear' && (
                  <>
                    <div className="font-semibold text-rose-800">
                      Kosongkan seluruh isi tab "{pendingMutation.sheetTitle}"?
                    </div>
                    <p>
                      Sebanyak <strong>{pendingMutation.existingRowCount} baris</strong> di tab{' '}
                      <strong>{pendingMutation.sheetTitle}</strong> pada file{' '}
                      <strong>{pendingMutation.spreadsheetTitle}</strong> akan dihapus permanen.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => setPendingMutation(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={executingMutation}
                onClick={() => void handleConfirmMutation()}
                className={`min-h-[44px] px-5 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-60 ${
                  pendingMutation.type === 'clear'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                {executingMutation ? 'Memproses...' : 'Konfirmasi & Jalankan'}
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
