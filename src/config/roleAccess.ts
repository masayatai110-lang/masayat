import type {
  CustomMenuRecord,
  ModuleKey,
  ModuleOverrideRecord,
  PicRole,
} from '../types/clinic';

export type CustomizableBuiltinKey =
  | 'registration'
  | 'emr'
  | 'laboratory'
  | 'pharmacy'
  | 'cashier'
  | 'sheets';

export const DEFAULT_BUILTIN_LABELS: Record<
  CustomizableBuiltinKey,
  { label: string; shortLabel: string; desc: string }
> = {
  registration: { label: 'Registrasi', shortLabel: 'Registrasi', desc: 'Poli Umum, IGD & AssistMe' },
  emr: { label: 'Rekam Medis (EMR)', shortLabel: 'EMR', desc: 'Catatan SOAP & Tindakan' },
  laboratory: { label: 'Laboratorium Klinik', shortLabel: 'Lab', desc: 'Order & Hasil Pemeriksaan' },
  pharmacy: { label: 'Farmasi', shortLabel: 'Farmasi', desc: 'Antrean Resep & Defecta' },
  cashier: { label: 'Kasir & Pembayaran', shortLabel: 'Kasir', desc: 'Pembayaran & Tutup Buku' },
  sheets: { label: 'Google Sheets', shortLabel: 'Sheets', desc: 'Sinkronisasi & Laporan' },
};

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

export function getBuiltinModuleDisplay(
  key: CustomizableBuiltinKey,
  overrides: ModuleOverrideRecord[]
): { label: string; shortLabel: string; desc: string; enabled: boolean; allowedRoles: PicRole[] } {
  const def = DEFAULT_BUILTIN_LABELS[key];
  const ov = overrides.find((item) => item.moduleKey === key);
  const defaultRoles = (Object.keys(ROLE_ACCESS) as PicRole[]).filter((r) =>
    ROLE_ACCESS[r].allowedModules.includes(key)
  );
  if (!ov) {
    return {
      label: def.label,
      shortLabel: def.shortLabel,
      desc: def.desc,
      enabled: true,
      allowedRoles: defaultRoles,
    };
  }
  return {
    label: ov.customLabel || def.label,
    shortLabel: (ov.customLabel || def.shortLabel).slice(0, 14),
    desc: ov.customDesc || def.desc,
    enabled: ov.enabled,
    allowedRoles: ov.allowedRoles.length > 0 ? ov.allowedRoles : defaultRoles,
  };
}

export function getEffectiveRoleAccess(
  role: PicRole,
  overrides: ModuleOverrideRecord[],
  customMenus: CustomMenuRecord[],
  isAdminUnlocked: boolean
): RoleAccessConfig {
  const base = getRoleAccess(role);
  const builtinKeys: CustomizableBuiltinKey[] = [
    'registration',
    'emr',
    'laboratory',
    'pharmacy',
    'cashier',
    'sheets',
  ];

  const dynamicBuiltins: ModuleKey[] = builtinKeys.filter((key) => {
    const ov = overrides.find((item) => item.moduleKey === key);
    if (!ov) {
      return base.allowedModules.includes(key);
    }
    if (!ov.enabled) return false;
    return role === 'PIC' || ov.allowedRoles.includes(role);
  });

  const enabledCustomKeys: ModuleKey[] = [...customMenus]
    .filter((menu) => menu.enabled && (role === 'PIC' || menu.allowedRoles.includes(role)))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((menu) => `custom:${menu.id}` as ModuleKey);

  const allowedModules: ModuleKey[] = [
    'overview',
    ...dynamicBuiltins,
    ...enabledCustomKeys,
    ...(isAdminUnlocked ? (['admin'] as ModuleKey[]) : []),
  ];

  return {
    ...base,
    allowedModules,
    canAccessGoogleSheets: allowedModules.includes('sheets'),
    canOpenEmr: base.canOpenEmr && allowedModules.includes('emr'),
  };
}
