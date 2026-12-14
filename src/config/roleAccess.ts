import type { ModuleKey, PicRole } from '../types/clinic';

export interface RoleAccessConfig {
  role: PicRole;
  badgeText: string;
  scopeDescription: string;
  allowedModules: ModuleKey[];
  defaultModule: ModuleKey;
  overviewMetrics: ('queue' | 'cashier' | 'pharmacy' | 'lab')[];
  showPatientFlow: boolean;
  canAccessGoogleSheets: boolean;
  canCreateRegistration: boolean;
  canExportRegistration: boolean;
  canOpenEmr: boolean;
  canSignEmr: boolean;
  canPrescribeFromEmr: boolean;
  canBillFromEmr: boolean;
  canOrderLabFromEmr: boolean;
  canCreateLabOrder: boolean;
  canProcessLabResults: boolean;
  canManageLabSettings: boolean;
}

export const ROLE_ACCESS: Record<PicRole, RoleAccessConfig> = {
  PIC: {
    role: 'PIC',
    badgeText: 'Akses Penuh',
    scopeDescription: 'Semua modul klinik, laporan keuangan, dan Google Sheets',
    allowedModules: ['overview', 'registration', 'emr', 'laboratory', 'pharmacy', 'cashier', 'sheets'],
    defaultModule: 'overview',
    overviewMetrics: ['queue', 'cashier', 'pharmacy', 'lab'],
    showPatientFlow: true,
    canAccessGoogleSheets: true,
    canCreateRegistration: true,
    canExportRegistration: true,
    canOpenEmr: true,
    canSignEmr: true,
    canPrescribeFromEmr: true,
    canBillFromEmr: true,
    canOrderLabFromEmr: true,
    canCreateLabOrder: true,
    canProcessLabResults: true,
    canManageLabSettings: true,
  },
  Doctor: {
    role: 'Doctor',
    badgeText: 'Medis & EMR',
    scopeDescription: 'Antrean pasien, Rekam Medis (EMR), resep, dan hasil lab',
    allowedModules: ['overview', 'registration', 'emr', 'laboratory'],
    defaultModule: 'overview',
    overviewMetrics: ['queue', 'lab'],
    showPatientFlow: true,
    canAccessGoogleSheets: false,
    canCreateRegistration: false,
    canExportRegistration: false,
    canOpenEmr: true,
    canSignEmr: true,
    canPrescribeFromEmr: true,
    canBillFromEmr: false,
    canOrderLabFromEmr: true,
    canCreateLabOrder: true,
    canProcessLabResults: false,
    canManageLabSettings: false,
  },
  Nurse: {
    role: 'Nurse',
    badgeText: 'Keperawatan',
    scopeDescription: 'Registrasi, triase tanda vital (draft EMR), dan order lab',
    allowedModules: ['overview', 'registration', 'emr', 'laboratory'],
    defaultModule: 'overview',
    overviewMetrics: ['queue', 'lab'],
    showPatientFlow: true,
    canAccessGoogleSheets: false,
    canCreateRegistration: true,
    canExportRegistration: false,
    canOpenEmr: true,
    canSignEmr: false,
    canPrescribeFromEmr: false,
    canBillFromEmr: false,
    canOrderLabFromEmr: true,
    canCreateLabOrder: true,
    canProcessLabResults: false,
    canManageLabSettings: false,
  },
  Pharmacist: {
    role: 'Pharmacist',
    badgeText: 'Farmasi',
    scopeDescription: 'Antrean resep, racikan, defecta, dan stok obat',
    allowedModules: ['overview', 'pharmacy'],
    defaultModule: 'overview',
    overviewMetrics: ['pharmacy'],
    showPatientFlow: false,
    canAccessGoogleSheets: false,
    canCreateRegistration: false,
    canExportRegistration: false,
    canOpenEmr: false,
    canSignEmr: false,
    canPrescribeFromEmr: false,
    canBillFromEmr: false,
    canOrderLabFromEmr: false,
    canCreateLabOrder: false,
    canProcessLabResults: false,
    canManageLabSettings: false,
  },
  Cashier: {
    role: 'Cashier',
    badgeText: 'Kasir & Admisi',
    scopeDescription: 'Pendaftaran pasien, pembayaran, tagihan, dan tutup buku',
    allowedModules: ['overview', 'registration', 'cashier'],
    defaultModule: 'overview',
    overviewMetrics: ['queue', 'cashier'],
    showPatientFlow: true,
    canAccessGoogleSheets: false,
    canCreateRegistration: true,
    canExportRegistration: true,
    canOpenEmr: false,
    canSignEmr: false,
    canPrescribeFromEmr: false,
    canBillFromEmr: false,
    canOrderLabFromEmr: false,
    canCreateLabOrder: false,
    canProcessLabResults: false,
    canManageLabSettings: false,
  },
  'Lab Analyst': {
    role: 'Lab Analyst',
    badgeText: 'Analis Lab',
    scopeDescription: 'Pemrosesan sampel dan input hasil pemeriksaan laboratorium',
    allowedModules: ['overview', 'laboratory'],
    defaultModule: 'overview',
    overviewMetrics: ['lab'],
    showPatientFlow: false,
    canAccessGoogleSheets: false,
    canCreateRegistration: false,
    canExportRegistration: false,
    canOpenEmr: false,
    canSignEmr: false,
    canPrescribeFromEmr: false,
    canBillFromEmr: false,
    canOrderLabFromEmr: false,
    canCreateLabOrder: true,
    canProcessLabResults: true,
    canManageLabSettings: true,
  },
};

export function getRoleAccess(role: PicRole): RoleAccessConfig {
  return ROLE_ACCESS[role] ?? ROLE_ACCESS.PIC;
}
