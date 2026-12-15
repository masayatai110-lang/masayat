import type {
  ClinicMemberRecord,
  CustomMenuEntryRecord,
  CustomMenuRecord,
  EmrNoteRecord,
  InvoiceRecord,
  LabOrderRecord,
  MedicationRecord,
  PatientRecord,
  PrescriptionRecord,
  RegistrationRecord,
} from '../types/clinic';

export interface ExcelSheetSpec {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
}

export interface ClinicExportBundle {
  patients: PatientRecord[];
  registrations: RegistrationRecord[];
  emrNotes: EmrNoteRecord[];
  labOrders: LabOrderRecord[];
  prescriptions: PrescriptionRecord[];
  medications: MedicationRecord[];
  invoices: InvoiceRecord[];
  clinicMembers: ClinicMemberRecord[];
  customMenus: CustomMenuRecord[];
  customMenuEntries: CustomMenuEntryRecord[];
  exportedBy: string;
  storageModeLabel: string;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(index: number): string {
  let num = index + 1;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

function sanitizeSheetTitle(raw: string, used: Set<string>): string {
  const cleaned = raw
    .replace(/[\[\]:*?/\\]/g, ' ')
    .trim()
    .slice(0, 31) || 'Sheet';
  let candidate = cleaned;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function buildWorksheetXml(sheet: ExcelSheetSpec): string {
  const allRows: (string | number | boolean | null | undefined)[][] = [
    sheet.headers,
    ...sheet.rows,
  ];
  const colWidths = sheet.headers.map((h, colIdx) => {
    let maxLen = String(h ?? '').length;
    for (let r = 0; r < sheet.rows.length; r += 1) {
      const val = String(sheet.rows[r]?.[colIdx] ?? '');
      if (val.length > maxLen) maxLen = val.length;
    }
    return Math.min(48, Math.max(12, maxLen + 3));
  });

  const colsXml = colWidths
    .map(
      (width, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const rowsXml = allRows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const isHeader = rIdx === 0;
      const styleAttr = isHeader ? ' s="1"' : '';
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
          if (typeof cell === 'number' && Number.isFinite(cell) && !isHeader) {
            return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
          }
          const text = cell === null || cell === undefined ? '' : String(cell);
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function buildZipStore(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

export function downloadMultiSheetXlsx(sheets: ExcelSheetSpec[], filename: string): void {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const normalizedSheets = sheets.map((s) => ({
    ...s,
    name: sanitizeSheetTitle(s.name, usedNames),
  }));

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${normalizedSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${normalizedSheets
      .map(
        (sheet, i) =>
          `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${normalizedSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('\n  ')}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    ...normalizedSheets.map((sheet, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(sheet)),
    })),
  ];

  const zipBytes = buildZipStore(entries);
  const blobBuffer = zipBytes.buffer.slice(
    zipBytes.byteOffset,
    zipBytes.byteOffset + zipBytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([blobBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportClinicWorkbookXlsx(bundle: ClinicExportBundle): string {
  const nowIso = new Date().toISOString();
  const datePart = nowIso.slice(0, 10);
  const paidRevenue = bundle.invoices
    .filter((i) => i.status === 'paid_off')
    .reduce((acc, i) => acc + i.paidAmount, 0);
  const unpaidTotal = bundle.invoices
    .filter((i) => i.status !== 'paid_off')
    .reduce((acc, i) => acc + (i.totalAmount - i.paidAmount), 0);
  const lowStockCount = bundle.medications.filter((m) => m.stock <= m.minStock).length;

  const sheets: ExcelSheetSpec[] = [
    {
      name: 'Ringkasan Pengawasan',
      headers: ['Indikator / Informasi', 'Nilai', 'Keterangan'],
      rows: [
        ['Nama Klinik', 'Gili Emergency Medical Clinic', 'Gili Trawangan'],
        ['Waktu Ekspor File Excel', nowIso, 'Arsip Rekap Terpadu (.xlsx)'],
        ['Diekspor Oleh (Email)', bundle.exportedBy, 'Sesi Google terverifikasi'],
        ['Penyimpanan Data', bundle.storageModeLabel, 'Data gabungan seluruh perangkat di Cloud'],
        ['Total Pasien Terdaftar', bundle.patients.length, 'Data Master Pasien'],
        ['Total Registrasi Kunjungan', bundle.registrations.length, 'Semua unit layanan'],
        ['Kunjungan Masih Aktif', bundle.registrations.filter((r) => r.status !== 'succeed').length, 'Belum selesai / pulang'],
        ['Total Catatan EMR', bundle.emrNotes.length, `${bundle.emrNotes.filter((e) => e.status === 'signed').length} selesai ditandatangani`],
        ['Total Order Laboratorium', bundle.labOrders.length, `${bundle.labOrders.filter((l) => l.status !== 'completed').length} menunggu/diproses`],
        ['Total Antrean Resep', bundle.prescriptions.length, `${bundle.prescriptions.filter((p) => p.status !== 'completed').length} belum selesai`],
        ['Item Farmasi Menipis (Defecta)', lowStockCount, `Dari ${bundle.medications.length} item katalog`],
        ['Total Pendapatan Lunas (IDR)', paidRevenue, 'Akumulasi invoice lunas'],
        ['Total Tagihan Belum Lunas (IDR)', unpaidTotal, `${bundle.invoices.filter((i) => i.status !== 'paid_off').length} invoice`],
        ['Tenaga Kerja Terhubung', bundle.clinicMembers.filter((m) => m.active).length, `${bundle.clinicMembers.length} total akun aktif/tercatat`],
      ],
    },
    {
      name: 'Registrasi',
      headers: [
        'No. Antrean',
        'Tanggal',
        'Jam Datang',
        'No. RM',
        'Nama Pasien',
        'Unit',
        'Poli',
        'Dokter',
        'Penjamin',
        'Status',
        'Catatan',
      ],
      rows: bundle.registrations.map((r) => [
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
        r.notes || '',
      ]),
    },
    {
      name: 'Data Pasien',
      headers: ['No. RM', 'Nama Lengkap', 'Gender', 'Tgl Lahir', 'Telepon', 'Penjamin', 'Alamat'],
      rows: bundle.patients.map((p) => [
        p.mrNumber,
        p.fullName,
        p.gender,
        p.dob || '-',
        p.phone || '-',
        p.insurance,
        p.address || 'Gili Trawangan',
      ]),
    },
    {
      name: 'Rekam Medis (EMR)',
      headers: [
        'Tanggal',
        'No. RM',
        'Nama Pasien',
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
      rows: bundle.emrNotes.map((e) => [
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
    },
    {
      name: 'Laboratorium',
      headers: [
        'No. Order',
        'Tanggal',
        'Jam',
        'No. RM',
        'Pasien',
        'Jenis Pemeriksaan',
        'Asal Unit',
        'Dokter Pengirim',
        'Status',
        'Hasil',
      ],
      rows: bundle.labOrders.map((l) => [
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
    },
    {
      name: 'Resep Farmasi',
      headers: ['Tanggal', 'No. RM', 'Pasien', 'Dokter', 'Jenis Antrean', 'Daftar Obat', 'Status', 'Catatan'],
      rows: bundle.prescriptions.map((rx) => [
        rx.visitDate,
        rx.mrNumber,
        rx.patientName,
        rx.doctorName,
        rx.queueType,
        rx.items.join('; '),
        rx.status,
        rx.notes || '',
      ]),
    },
    {
      name: 'Stok Obat & Alkes',
      headers: ['Kode', 'Nama Item', 'Kategori', 'Satuan', 'Stok', 'Min. Stok', 'Harga (IDR)', 'Depot'],
      rows: bundle.medications.map((m) => [
        m.code,
        m.name,
        m.category,
        m.unit,
        m.stock,
        m.minStock,
        m.price,
        m.depot,
      ]),
    },
    {
      name: 'Kasir & Tagihan',
      headers: [
        'No. Invoice',
        'Tanggal',
        'No. RM',
        'Pasien',
        'Dokter',
        'Kategori',
        'Total (IDR)',
        'Terbayar (IDR)',
        'Sisa (IDR)',
        'Metode',
        'Status',
      ],
      rows: bundle.invoices.map((inv) => [
        inv.invoiceNo,
        inv.visitDate,
        inv.mrNumber,
        inv.patientName,
        inv.doctorName,
        inv.category,
        inv.totalAmount,
        inv.paidAmount,
        Math.max(0, inv.totalAmount - inv.paidAmount),
        inv.paymentMethod,
        inv.status,
      ]),
    },
    {
      name: 'Tenaga Kerja & Menu',
      headers: [
        'Kode Staf',
        'Nama Lengkap',
        'Peran',
        'Unit',
        'Jadwal Shift',
        'Status Akun',
        'Aktif',
      ],
      rows: [
        ...bundle.clinicMembers.map((m) => [
          m.staffCode,
          m.displayName,
          m.picRole,
          m.department,
          m.shiftLabel,
          m.role === 'admin' ? 'Admin Klinik' : 'Staf Terdaftar',
          m.active
            ? 'Aktif (Disetujui)'
            : m.approvalStatus === 'pending'
              ? 'Menunggu Persetujuan'
              : 'Ditolak / Nonaktif',
        ]),
        ['---', '---', '---', '---', '---', '---', '---'],
        ...bundle.customMenus.map((m) => [
          `MENU-${m.sortOrder}`,
          m.title,
          m.allowedRoles.join(', '),
          m.description,
          `${bundle.customMenuEntries.filter((e) => e.menuId === m.id).length} item`,
          m.menuType,
          m.enabled ? 'Aktif' : 'Nonaktif',
        ]),
      ],
    },
  ];

  const filename = `Gili-Clinic-Rekap-Pengawasan-${datePart}.xlsx`;
  downloadMultiSheetXlsx(sheets, filename);
  return filename;
}
