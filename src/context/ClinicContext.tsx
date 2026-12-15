import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  classifyAuthError,
  clearAccessToken,
  db,
  getAccessToken,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutClinic,
  testConnection,
  type AuthErrorGuidance,
} from '../lib/firebase';
import {
  SEED_CUSTOM_MENUS,
  SEED_CUSTOM_MENU_ENTRIES,
  SEED_EMR_NOTES,
  SEED_INVOICES,
  SEED_LAB_ORDERS,
  SEED_MEDICATIONS,
  SEED_PATIENTS,
  SEED_PRESCRIPTIONS,
  SEED_REGISTRATIONS,
  SEED_STAFF_MEMBERS,
} from '../data/seedClinicData';
import {
  ADMIN_EMAIL,
  type ClinicSettingsRecord,
  type CustomMenuEntryRecord,
  type CustomMenuRecord,
  type EmrNoteRecord,
  type InvoiceRecord,
  type InvoiceStatus,
  type LabOrderRecord,
  type LabStatus,
  type MedicationRecord,
  type ModuleOverrideRecord,
  type PatientRecord,
  type PaymentMethod,
  type PicRole,
  type PrescriptionRecord,
  type PrescriptionStatus,
  type RegistrationRecord,
  type StaffMemberRecord,
  type VisitStatus,
} from '../types/clinic';
import {
  hashPin,
  isValidEmail,
  normalizeEmail,
  sanitizeExternalUrl,
  toSafeSlugId,
  verifyPin,
} from '../utils/authCrypto';
import { exportClinicWorkbookXlsx } from '../utils/excelExport';

interface ClinicContextValue {
  authReady: boolean;
  user: User | null;
  workspaceToken: string | null;
  isCloudMode: boolean;
  isCloudAdmin: boolean;
  isSigningIn: boolean;
  cloudSeeded: boolean;
  picRole: PicRole;
  setPicRole: (role: PicRole) => void;
  canSwitchPreviewRole: boolean;
  signIn: () => Promise<void>;
  connectWorkspace: () => Promise<string | null>;
  clearWorkspaceToken: () => void;
  signOut: () => Promise<void>;
  seedCloudWorkspace: () => Promise<void>;
  authHelpNotice: AuthErrorGuidance | null;
  dismissAuthHelpNotice: () => void;
  staffMembers: StaffMemberRecord[];
  activeStaff: StaffMemberRecord | null;
  activeSessionEmail: string | null;
  isAdminMode: boolean;
  isScreenLocked: boolean;
  clinicSettings: ClinicSettingsRecord;
  moduleOverrides: ModuleOverrideRecord[];
  customMenus: CustomMenuRecord[];
  customMenuEntries: CustomMenuEntryRecord[];
  lastExcelExportAt: string | null;
  exportAllToExcel: () => string;
  lockScreen: () => void;
  loginStaff: (
    email: string,
    pin: string
  ) => Promise<{ ok: boolean; error?: string; needsPinSetup?: boolean; staff?: StaffMemberRecord }>;
  setupStaffPinAndLogin: (staffId: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  logoutStaff: () => void;
  loginLocalAdmin: (email: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  setupLocalAdminPin: (email: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  logoutLocalAdmin: () => void;
  updateRequireStaffLogin: (required: boolean) => Promise<void>;
  saveStaffMember: (
    staff: Omit<StaffMemberRecord, 'id' | 'pinHash' | 'pinConfigured'> & { id?: string; newPin?: string }
  ) => Promise<void>;
  resetStaffPin: (staffId: string) => Promise<void>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  clearAllStaffMembers: () => Promise<void>;
  saveModuleOverride: (override: Omit<ModuleOverrideRecord, 'id'>) => Promise<void>;
  resetModuleOverrides: () => Promise<void>;
  saveCustomMenu: (menu: Omit<CustomMenuRecord, 'id'> & { id?: string }) => Promise<string>;
  deleteCustomMenu: (menuId: string) => Promise<void>;
  saveCustomMenuEntry: (entry: Omit<CustomMenuEntryRecord, 'id'> & { id?: string }) => Promise<void>;
  toggleCustomMenuEntry: (entryId: string, checked: boolean) => Promise<void>;
  deleteCustomMenuEntry: (entryId: string) => Promise<void>;
  patients: PatientRecord[];
  registrations: RegistrationRecord[];
  emrNotes: EmrNoteRecord[];
  labOrders: LabOrderRecord[];
  prescriptions: PrescriptionRecord[];
  medications: MedicationRecord[];
  invoices: InvoiceRecord[];
  toastMessage: string | null;
  showToast: (msg: string) => void;
  addRegistration: (
    payload: Omit<RegistrationRecord, 'id' | 'patientId' | 'queueNo'> & {
      gender: 'Female' | 'Male' | 'Other';
      insurance: string;
      phone?: string;
    }
  ) => Promise<void>;
  updateRegistrationStatus: (id: string, status: VisitStatus) => Promise<void>;
  saveEmrNote: (note: Omit<EmrNoteRecord, 'id'> & { id?: string }) => Promise<void>;
  addLabOrder: (order: Omit<LabOrderRecord, 'id' | 'orderNo'>) => Promise<void>;
  updateLabStatus: (id: string, status: LabStatus, resultSummary?: string) => Promise<void>;
  addPrescription: (rx: Omit<PrescriptionRecord, 'id'>) => Promise<void>;
  updatePrescriptionStatus: (id: string, status: PrescriptionStatus) => Promise<void>;
  adjustMedicationStock: (id: string, delta: number) => Promise<void>;
  addInvoice: (inv: Omit<InvoiceRecord, 'id' | 'invoiceNo'>) => Promise<void>;
  settleInvoice: (id: string, paidAmount: number, method: PaymentMethod, status: InvoiceStatus) => Promise<void>;
}

const ClinicContext = createContext<ClinicContextValue | null>(null);

const LOCAL_STORAGE_KEY = 'gili_clinic_workspace_v1';

function loadLocalState() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return null;
}

const DEFAULT_CLINIC_SETTINGS: ClinicSettingsRecord = {
  adminEmail: ADMIN_EMAIL,
  adminPinHash: '',
  adminPinConfigured: false,
  requireStaffLoginOnStart: true,
};

function hydrateStaffList(rawList: unknown): StaffMemberRecord[] {
  if (!Array.isArray(rawList)) {
    return SEED_STAFF_MEMBERS;
  }
  if (rawList.length === 0) {
    return [];
  }
  return (rawList as Partial<StaffMemberRecord>[]).map((item, idx) => {
    const seedMatch =
      SEED_STAFF_MEMBERS.find((s) => s.id === item.id || s.staffCode === item.staffCode) ??
      SEED_STAFF_MEMBERS[idx];
    return {
      id: item.id || seedMatch?.id || `stf_${idx}`,
      staffCode: item.staffCode || seedMatch?.staffCode || `STF-${idx + 1}`,
      email:
        item.email ||
        seedMatch?.email ||
        `${(item.staffCode || `staff${idx + 1}`).toLowerCase()}@giliclinic.id`,
      fullName: item.fullName || seedMatch?.fullName || 'Tenaga Kerja Klinik',
      picRole: item.picRole || seedMatch?.picRole || 'Nurse',
      department: item.department || seedMatch?.department || 'Unit Klinik',
      shiftLabel: item.shiftLabel || seedMatch?.shiftLabel || 'Shift Pagi',
      pinHash: item.pinHash || '',
      pinConfigured: Boolean(item.pinConfigured),
      active: item.active !== undefined ? Boolean(item.active) : true,
      ownerId: item.ownerId,
    };
  });
}

export function ClinicProvider({ children }: { children: React.ReactNode }) {
  const initialLocal = loadLocalState();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() => getAccessToken());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);
  const [picRole, setPicRoleState] = useState<PicRole>('PIC');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [authHelpNotice, setAuthHelpNotice] = useState<AuthErrorGuidance | null>(null);

  const [staffMembers, setStaffMembers] = useState<StaffMemberRecord[]>(() =>
    hydrateStaffList(initialLocal?.staffMembers)
  );
  const [moduleOverrides, setModuleOverrides] = useState<ModuleOverrideRecord[]>(
    initialLocal?.moduleOverrides ?? []
  );
  const [customMenus, setCustomMenus] = useState<CustomMenuRecord[]>(
    initialLocal?.customMenus ?? SEED_CUSTOM_MENUS
  );
  const [customMenuEntries, setCustomMenuEntries] = useState<CustomMenuEntryRecord[]>(
    initialLocal?.customMenuEntries ?? SEED_CUSTOM_MENU_ENTRIES
  );
  const [clinicSettings, setClinicSettings] = useState<ClinicSettingsRecord>(() => ({
    adminEmail: initialLocal?.clinicSettings?.adminEmail || ADMIN_EMAIL,
    adminPinHash: initialLocal?.clinicSettings?.adminPinHash || '',
    adminPinConfigured: Boolean(initialLocal?.clinicSettings?.adminPinConfigured),
    requireStaffLoginOnStart: true,
    ownerId: initialLocal?.clinicSettings?.ownerId,
  }));
  const [lastExcelExportAt, setLastExcelExportAt] = useState<string | null>(
    initialLocal?.lastExcelExportAt ?? null
  );

  // In-memory session identity state (never persisted in localStorage/sessionStorage)
  const [activeStaffId, setActiveStaffId] = useState<string | null>(null);
  const [isAdminLocalUnlocked, setIsAdminLocalUnlocked] = useState(false);
  const [adminLocalEmail, setAdminLocalEmail] = useState<string | null>(null);
  const [manualLockScreen, setManualLockScreen] = useState<boolean>(true);

  const [patients, setPatients] = useState<PatientRecord[]>(initialLocal?.patients ?? SEED_PATIENTS);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>(
    initialLocal?.registrations ?? SEED_REGISTRATIONS
  );
  const [emrNotes, setEmrNotes] = useState<EmrNoteRecord[]>(initialLocal?.emrNotes ?? SEED_EMR_NOTES);
  const [labOrders, setLabOrders] = useState<LabOrderRecord[]>(initialLocal?.labOrders ?? SEED_LAB_ORDERS);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>(
    initialLocal?.prescriptions ?? SEED_PRESCRIPTIONS
  );
  const [medications, setMedications] = useState<MedicationRecord[]>(
    initialLocal?.medications ?? SEED_MEDICATIONS
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(initialLocal?.invoices ?? SEED_INVOICES);

  // Cloud Firestore persistence is strictly restricted to the verified Admin email
  const isCloudAdmin = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      normalizeEmail(user.email || '') === ADMIN_EMAIL
  );
  const isCloudMode = isCloudAdmin;
  const isAdminMode = isAdminLocalUnlocked || isCloudAdmin;
  const activeStaff = staffMembers.find((s) => s.id === activeStaffId && s.active) ?? null;
  const activeSessionEmail = isCloudAdmin
    ? user?.email || ADMIN_EMAIL
    : isAdminLocalUnlocked
      ? adminLocalEmail || clinicSettings.adminEmail || ADMIN_EMAIL
      : activeStaff?.email || null;
  const canSwitchPreviewRole = isAdminMode;
  const isScreenLocked =
    manualLockScreen || (!activeStaff && !isAdminMode);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Save local workspace on Local Host when not using Admin Cloud storage
  useEffect(() => {
    if (!isCloudMode) {
      try {
        localStorage.setItem(
          LOCAL_STORAGE_KEY,
          JSON.stringify({
            patients,
            registrations,
            emrNotes,
            labOrders,
            prescriptions,
            medications,
            invoices,
            staffMembers,
            moduleOverrides,
            customMenus,
            customMenuEntries,
            clinicSettings,
            lastExcelExportAt,
          })
        );
      } catch {
        // ignore quota
      }
    }
  }, [
    isCloudMode,
    patients,
    registrations,
    emrNotes,
    labOrders,
    prescriptions,
    medications,
    invoices,
    staffMembers,
    moduleOverrides,
    customMenus,
    customMenuEntries,
    clinicSettings,
    lastExcelExportAt,
  ]);

  // Boot testConnection & auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        clearAccessToken();
        setWorkspaceToken(null);
      } else {
        setWorkspaceToken(getAccessToken());
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // When Google user is Admin email, ensure profile + cloud listeners; otherwise keep local host mode
  useEffect(() => {
    if (!authReady || !user) return;

    const emailNorm = normalizeEmail(user.email || '');
    if (emailNorm === ADMIN_EMAIL && user.emailVerified) {
      setManualLockScreen(false);
      setPicRoleState('PIC');
      const uid = user.uid;
      const ensureAdminProfile = async () => {
        try {
          const userRef = doc(db, 'users', uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid,
              displayName: user.displayName || 'Admin Klinik',
              picRole: 'PIC',
              branch: 'Gili Emergency Medical Clinic (Gili Trawangan)',
              role: 'admin',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
              ownerId: uid,
              email: user.email || ADMIN_EMAIL,
              phone: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const data = userSnap.data();
            if (data?.picRole) setPicRoleState(data.picRole as PicRole);
          }

          const metaSnap = await getDoc(doc(db, 'clinicMeta', `${uid}_seed`));
          setCloudSeeded(metaSnap.exists());
        } catch (err) {
          console.error('Admin profile sync notice:', err);
        }
      };
      void ensureAdminProfile();
    } else {
      // Non-admin Google email: match against clinic staff roster without touching Firestore cloud storage
      const matched = staffMembers.find(
        (s) => s.active && normalizeEmail(s.email) === emailNorm
      );
      if (matched) {
        setActiveStaffId(matched.id);
        setPicRoleState(matched.picRole);
        setManualLockScreen(false);
      }
    }
  }, [authReady, user, staffMembers]);

  // Real-time Firestore listeners (strictly gated on verified Admin email)
  useEffect(() => {
    if (!isCloudAdmin || !user) {
      return;
    }

    const uid = user.uid;
    const unsubs: (() => void)[] = [];

    const bindCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(collection(db, colName), where('ownerId', '==', uid), limit(50));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          if (rows.length > 0 || cloudSeeded) {
            setter(rows);
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubs.push(unsub);
    };

    bindCollection<PatientRecord>('patients', setPatients);
    bindCollection<RegistrationRecord>('registrations', setRegistrations);
    bindCollection<EmrNoteRecord>('emrNotes', setEmrNotes);
    bindCollection<LabOrderRecord>('labOrders', setLabOrders);
    bindCollection<PrescriptionRecord>('prescriptions', setPrescriptions);
    bindCollection<MedicationRecord>('medications', setMedications);
    bindCollection<InvoiceRecord>('invoices', setInvoices);
    bindCollection<StaffMemberRecord>('staffMembers', setStaffMembers);
    bindCollection<ModuleOverrideRecord>('moduleOverrides', setModuleOverrides);
    bindCollection<CustomMenuRecord>('customMenus', setCustomMenus);
    bindCollection<CustomMenuEntryRecord>('customMenuEntries', setCustomMenuEntries);

    const settingsUnsub = onSnapshot(
      doc(db, 'clinicSettings', `${uid}_settings`),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as ClinicSettingsRecord;
          setClinicSettings({
            adminEmail: data.adminEmail || ADMIN_EMAIL,
            adminPinHash: data.adminPinHash || '',
            adminPinConfigured: Boolean(data.adminPinConfigured),
            requireStaffLoginOnStart: true,
            ownerId: data.ownerId,
          });
        }
      },
      (error) => {
        console.error('Clinic settings listener notice:', error);
      }
    );
    unsubs.push(settingsUnsub);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isCloudAdmin, user, cloudSeeded]);

  const dismissAuthHelpNotice = useCallback(() => {
    setAuthHelpNotice(null);
  }, []);

  const signIn = async () => {
    setIsSigningIn(true);
    setAuthHelpNotice(null);
    try {
      const { accessToken } = await signInWithGoogle();
      setWorkspaceToken(accessToken);
      showToast('Berhasil masuk dengan akun Google klinik.');
    } catch (error) {
      console.error('Sign in failed:', error);
      const guidance = classifyAuthError(error);
      if (guidance.shouldShowGuide) {
        setAuthHelpNotice(guidance);
      }
      showToast(guidance.message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const connectWorkspace = async (): Promise<string | null> => {
    setIsSigningIn(true);
    setAuthHelpNotice(null);
    try {
      const { accessToken } = await signInWithGoogle();
      setWorkspaceToken(accessToken);
      if (accessToken) {
        showToast('Akses Google Sheets & Drive berhasil terhubung.');
      } else {
        showToast('Token akses Google Sheets belum diterima. Silakan coba lagi.');
      }
      return accessToken;
    } catch (error) {
      console.error('Google Workspace sign in failed:', error);
      const guidance = classifyAuthError(error);
      if (guidance.shouldShowGuide) {
        setAuthHelpNotice(guidance);
      }
      showToast(guidance.message);
      return null;
    } finally {
      setIsSigningIn(false);
    }
  };

  const clearWorkspaceToken = useCallback(() => {
    clearAccessToken();
    setWorkspaceToken(null);
  }, []);

  const signOut = async () => {
    await signOutClinic();
    setWorkspaceToken(null);
    setCloudSeeded(false);
    setActiveStaffId(null);
    setIsAdminLocalUnlocked(false);
    setAdminLocalEmail(null);
    setManualLockScreen(true);
    setPatients(SEED_PATIENTS);
    setRegistrations(SEED_REGISTRATIONS);
    setEmrNotes(SEED_EMR_NOTES);
    setLabOrders(SEED_LAB_ORDERS);
    setPrescriptions(SEED_PRESCRIPTIONS);
    setMedications(SEED_MEDICATIONS);
    setInvoices(SEED_INVOICES);
    setStaffMembers(SEED_STAFF_MEMBERS);
    setCustomMenus(SEED_CUSTOM_MENUS);
    setCustomMenuEntries(SEED_CUSTOM_MENU_ENTRIES);
    setModuleOverrides([]);
    setClinicSettings(DEFAULT_CLINIC_SETTINGS);
    showToast('Keluar dari akun cloud. Silakan login kembali dengan email.');
  };

  const setPicRole = (role: PicRole) => {
    if (!isAdminMode) {
      showToast('Peran terkunci sesuai email tenaga kerja yang login.');
      return;
    }
    setPicRoleState(role);
    if (isCloudMode && user) {
      updateDoc(doc(db, 'users', user.uid), {
        picRole: role,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
    }
    showToast(`Peran aktif diubah ke ${role}`);
  };

  const lockScreen = () => {
    setActiveStaffId(null);
    setIsAdminLocalUnlocked(false);
    setAdminLocalEmail(null);
    setManualLockScreen(true);
    showToast('Layar klinik dikunci. Wajib login menggunakan email.');
  };

  const exportAllToExcel = useCallback(() => {
    const exportedBy = activeSessionEmail || clinicSettings.adminEmail || ADMIN_EMAIL;
    const storageModeLabel = isCloudAdmin
      ? `Cloud Admin (${ADMIN_EMAIL}) + Backup Excel Lokal`
      : 'Local Host File Excel (.xlsx)';
    const filename = exportClinicWorkbookXlsx({
      patients,
      registrations,
      emrNotes,
      labOrders,
      prescriptions,
      medications,
      invoices,
      staffMembers,
      customMenus,
      customMenuEntries,
      exportedBy,
      storageModeLabel,
    });
    const ts = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    setLastExcelExportAt(ts);
    showToast(`File Excel "${filename}" berhasil diunduh ke Local Host.`);
    return filename;
  }, [
    activeSessionEmail,
    clinicSettings.adminEmail,
    isCloudAdmin,
    patients,
    registrations,
    emrNotes,
    labOrders,
    prescriptions,
    medications,
    invoices,
    staffMembers,
    customMenus,
    customMenuEntries,
    showToast,
  ]);

  const loginStaff: ClinicContextValue['loginStaff'] = async (emailInput, pin) => {
    const emailNorm = normalizeEmail(emailInput);
    if (!isValidEmail(emailNorm)) {
      return { ok: false, error: 'Masukkan alamat email tenaga kerja yang valid.' };
    }
    const target = staffMembers.find(
      (s) => s.active && normalizeEmail(s.email) === emailNorm
    );
    if (!target) {
      return {
        ok: false,
        error: `Email "${emailNorm}" tidak terdaftar sebagai tenaga kerja aktif.`,
      };
    }
    if (!target.pinConfigured || !target.pinHash) {
      return { ok: false, needsPinSetup: true, staff: target };
    }
    const valid = await verifyPin(pin, target.pinHash);
    if (!valid) {
      return { ok: false, error: 'PIN tidak sesuai dengan akun email tersebut.' };
    }
    setActiveStaffId(target.id);
    setPicRoleState(target.picRole);
    setManualLockScreen(false);
    showToast(`Selamat bertugas, ${target.fullName} (${target.email}).`);
    return { ok: true, staff: target };
  };

  const setupStaffPinAndLogin: ClinicContextValue['setupStaffPinAndLogin'] = async (
    staffId,
    newPin
  ) => {
    const cleanPin = newPin.trim();
    if (cleanPin.length < 4 || cleanPin.length > 16) {
      return { ok: false, error: 'PIN harus terdiri dari 4 hingga 16 karakter.' };
    }
    const target = staffMembers.find((s) => s.id === staffId && s.active);
    if (!target) {
      return { ok: false, error: 'Data tenaga kerja tidak ditemukan.' };
    }
    const hashed = await hashPin(cleanPin);
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'staffMembers', target.id), {
          pinHash: hashed,
          pinConfigured: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffMembers/${target.id}`);
      }
    } else {
      setStaffMembers((prev) =>
        prev.map((s) =>
          s.id === target.id ? { ...s, pinHash: hashed, pinConfigured: true } : s
        )
      );
    }
    setActiveStaffId(target.id);
    setPicRoleState(target.picRole);
    setManualLockScreen(false);
    showToast(`PIN aktif untuk ${target.email}. Selamat bertugas!`);
    return { ok: true };
  };

  const logoutStaff = () => {
    setActiveStaffId(null);
    if (!isAdminMode) {
      setManualLockScreen(true);
    }
    showToast('Sesi email tenaga kerja ditutup.');
  };

  const loginLocalAdmin: ClinicContextValue['loginLocalAdmin'] = async (emailInput, pin) => {
    const emailNorm = normalizeEmail(emailInput);
    const expectedAdminEmail = normalizeEmail(clinicSettings.adminEmail || ADMIN_EMAIL);
    if (!isValidEmail(emailNorm)) {
      return { ok: false, error: 'Masukkan alamat email Admin yang valid.' };
    }
    if (emailNorm !== expectedAdminEmail && emailNorm !== ADMIN_EMAIL) {
      return {
        ok: false,
        error: `Akses Admin hanya diizinkan untuk email Admin (${expectedAdminEmail}).`,
      };
    }
    if (!clinicSettings.adminPinConfigured || !clinicSettings.adminPinHash) {
      return { ok: false, error: 'PIN Admin Local Host belum dibuat.' };
    }
    const valid = await verifyPin(pin, clinicSettings.adminPinHash);
    if (!valid) {
      return { ok: false, error: 'PIN Admin Local Host tidak sesuai.' };
    }
    setIsAdminLocalUnlocked(true);
    setAdminLocalEmail(emailNorm);
    setPicRoleState('PIC');
    setManualLockScreen(false);
    showToast(`Mode Admin Local Host aktif (${emailNorm}).`);
    return { ok: true };
  };

  const setupLocalAdminPin: ClinicContextValue['setupLocalAdminPin'] = async (
    emailInput,
    newPin
  ) => {
    const emailNorm = normalizeEmail(emailInput);
    const expectedAdminEmail = normalizeEmail(clinicSettings.adminEmail || ADMIN_EMAIL);
    if (!isValidEmail(emailNorm)) {
      return { ok: false, error: 'Masukkan alamat email Admin yang valid.' };
    }
    if (emailNorm !== expectedAdminEmail && emailNorm !== ADMIN_EMAIL) {
      return {
        ok: false,
        error: `Email Admin harus menggunakan ${expectedAdminEmail}.`,
      };
    }
    const cleanPin = newPin.trim();
    if (cleanPin.length < 6 || cleanPin.length > 32) {
      return { ok: false, error: 'PIN/Password Admin minimal 6 karakter.' };
    }
    const hashed = await hashPin(cleanPin);
    const nextSettings: ClinicSettingsRecord = {
      adminEmail: expectedAdminEmail,
      adminPinHash: hashed,
      adminPinConfigured: true,
      requireStaffLoginOnStart: true,
    };
    if (isCloudMode && user) {
      try {
        await setDoc(doc(db, 'clinicSettings', `${user.uid}_settings`), {
          adminEmail: expectedAdminEmail,
          adminPinHash: hashed,
          adminPinConfigured: true,
          requireStaffLoginOnStart: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clinicSettings/${user.uid}_settings`);
      }
    } else {
      setClinicSettings(nextSettings);
    }
    setIsAdminLocalUnlocked(true);
    setAdminLocalEmail(emailNorm);
    setPicRoleState('PIC');
    setManualLockScreen(false);
    showToast(`PIN Admin tersimpan untuk ${emailNorm}. Mode Admin aktif.`);
    return { ok: true };
  };

  const logoutLocalAdmin = () => {
    setIsAdminLocalUnlocked(false);
    setAdminLocalEmail(null);
    if (!activeStaff && !isCloudAdmin) {
      setManualLockScreen(true);
    }
    showToast('Keluar dari Mode Admin Local Host.');
  };

  const updateRequireStaffLogin = async (required: boolean) => {
    const nextReq = true || required;
    if (isCloudMode && user) {
      try {
        await setDoc(doc(db, 'clinicSettings', `${user.uid}_settings`), {
          adminEmail: clinicSettings.adminEmail || ADMIN_EMAIL,
          adminPinHash: clinicSettings.adminPinHash,
          adminPinConfigured: clinicSettings.adminPinConfigured,
          requireStaffLoginOnStart: nextReq,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clinicSettings/${user.uid}_settings`);
      }
    } else {
      setClinicSettings((prev) => ({ ...prev, requireStaffLoginOnStart: nextReq }));
    }
    showToast('Login email diwajibkan untuk semua pengguna klinik.');
  };

  const saveStaffMember: ClinicContextValue['saveStaffMember'] = async (payload) => {
    const existing = payload.id ? staffMembers.find((s) => s.id === payload.id) : undefined;
    const id = existing
      ? existing.id
      : isCloudMode && user
        ? `${user.uid}_${toSafeSlugId(payload.staffCode, 'stf')}`
        : toSafeSlugId(payload.staffCode, 'stf');
    const cleanCode = payload.staffCode.trim().replace(/[^a-zA-Z0-9_\-]/g, '').toUpperCase();
    const cleanEmail = normalizeEmail(payload.email);
    const hasNewPin = Boolean(payload.newPin && payload.newPin.trim().length >= 4);
    const pinHash = hasNewPin
      ? await hashPin(payload.newPin!.trim())
      : existing?.pinHash || '';
    const pinConfigured = hasNewPin ? true : Boolean(existing?.pinConfigured);

    if (isCloudMode && user) {
      try {
        const docRef = doc(db, 'staffMembers', id);
        if (existing) {
          await updateDoc(docRef, {
            staffCode: cleanCode,
            email: cleanEmail,
            fullName: payload.fullName.trim(),
            picRole: payload.picRole,
            department: payload.department.trim(),
            shiftLabel: payload.shiftLabel.trim(),
            pinHash,
            pinConfigured,
            active: payload.active,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            staffCode: cleanCode,
            email: cleanEmail,
            fullName: payload.fullName.trim(),
            picRole: payload.picRole,
            department: payload.department.trim(),
            shiftLabel: payload.shiftLabel.trim(),
            pinHash,
            pinConfigured,
            active: payload.active,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `staffMembers/${id}`);
      }
    } else {
      const nextRecord: StaffMemberRecord = {
        id,
        staffCode: cleanCode,
        email: cleanEmail,
        fullName: payload.fullName.trim(),
        picRole: payload.picRole,
        department: payload.department.trim(),
        shiftLabel: payload.shiftLabel.trim(),
        pinHash,
        pinConfigured,
        active: payload.active,
      };
      setStaffMembers((prev) =>
        existing ? prev.map((s) => (s.id === id ? nextRecord : s)) : [...prev, nextRecord]
      );
    }
    showToast(`Data tenaga kerja ${payload.fullName.trim()} (${cleanEmail}) disimpan.`);
  };

  const resetStaffPin = async (staffId: string) => {
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'staffMembers', staffId), {
          pinHash: '',
          pinConfigured: false,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffMembers/${staffId}`);
      }
    } else {
      setStaffMembers((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, pinHash: '', pinConfigured: false } : s))
      );
    }
    showToast('PIN tenaga kerja direset. Staf dapat membuat PIN baru saat login.');
  };

  const deleteStaffMember = async (staffId: string) => {
    if (isCloudMode && user) {
      try {
        await deleteDoc(doc(db, 'staffMembers', staffId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffMembers/${staffId}`);
      }
    } else {
      setStaffMembers((prev) => prev.filter((s) => s.id !== staffId));
    }
    if (activeStaffId === staffId) setActiveStaffId(null);
    showToast('Akun tenaga kerja dihapus.');
  };

  const clearAllStaffMembers = async () => {
    if (staffMembers.length === 0) return;
    if (isCloudMode && user) {
      try {
        const batch = writeBatch(db);
        staffMembers.forEach((s) => {
          batch.delete(doc(db, 'staffMembers', s.id));
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'staffMembers');
      }
    } else {
      setStaffMembers([]);
    }
    setActiveStaffId(null);
    showToast('Semua akun tenaga kerja terdaftar telah dihapus.');
  };

  const saveModuleOverride: ClinicContextValue['saveModuleOverride'] = async (override) => {
    const id =
      isCloudMode && user ? `${user.uid}_mod_${override.moduleKey}` : `mod_${override.moduleKey}`;
    const existing = moduleOverrides.find((m) => m.moduleKey === override.moduleKey);
    const roles = override.allowedRoles.length > 0 ? override.allowedRoles : ['PIC' as PicRole];
    if (isCloudMode && user) {
      try {
        const docRef = doc(db, 'moduleOverrides', id);
        if (existing) {
          await updateDoc(docRef, {
            customLabel: override.customLabel.trim(),
            customDesc: override.customDesc.trim(),
            allowedRoles: roles,
            enabled: override.enabled,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            moduleKey: override.moduleKey,
            customLabel: override.customLabel.trim(),
            customDesc: override.customDesc.trim(),
            allowedRoles: roles,
            enabled: override.enabled,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `moduleOverrides/${id}`);
      }
    } else {
      const next: ModuleOverrideRecord = {
        id,
        moduleKey: override.moduleKey,
        customLabel: override.customLabel.trim(),
        customDesc: override.customDesc.trim(),
        allowedRoles: roles,
        enabled: override.enabled,
      };
      setModuleOverrides((prev) =>
        existing
          ? prev.map((m) => (m.moduleKey === override.moduleKey ? next : m))
          : [...prev, next]
      );
    }
    showToast(`Pengaturan menu "${override.customLabel.trim()}" diperbarui.`);
  };

  const resetModuleOverrides = async () => {
    if (isCloudMode && user) {
      try {
        const batch = writeBatch(db);
        moduleOverrides.forEach((m) => {
          batch.delete(doc(db, 'moduleOverrides', m.id));
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'moduleOverrides');
      }
    } else {
      setModuleOverrides([]);
    }
    showToast('Susunan menu bawaan dikembalikan ke pengaturan awal klinik.');
  };

  const saveCustomMenu: ClinicContextValue['saveCustomMenu'] = async (menu) => {
    const existing = menu.id ? customMenus.find((m) => m.id === menu.id) : undefined;
    const id = existing
      ? existing.id
      : isCloudMode && user
        ? `${user.uid}_${toSafeSlugId(menu.shortLabel || menu.title, 'menu')}`
        : toSafeSlugId(menu.shortLabel || menu.title, 'menu');
    const safeUrl = menu.menuType === 'link' ? sanitizeExternalUrl(menu.externalUrl) || '' : '';
    const roles = menu.allowedRoles.length > 0 ? menu.allowedRoles : (['PIC'] as PicRole[]);

    if (isCloudMode && user) {
      try {
        const docRef = doc(db, 'customMenus', id);
        if (existing) {
          await updateDoc(docRef, {
            title: menu.title.trim(),
            shortLabel: menu.shortLabel.trim(),
            description: menu.description.trim(),
            icon: menu.icon,
            menuType: menu.menuType,
            allowedRoles: roles,
            externalUrl: safeUrl,
            contentSummary: menu.contentSummary.trim(),
            enabled: menu.enabled,
            sortOrder: menu.sortOrder,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            title: menu.title.trim(),
            shortLabel: menu.shortLabel.trim(),
            description: menu.description.trim(),
            icon: menu.icon,
            menuType: menu.menuType,
            allowedRoles: roles,
            externalUrl: safeUrl,
            contentSummary: menu.contentSummary.trim(),
            enabled: menu.enabled,
            sortOrder: menu.sortOrder,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `customMenus/${id}`);
      }
    } else {
      const next: CustomMenuRecord = {
        id,
        title: menu.title.trim(),
        shortLabel: menu.shortLabel.trim(),
        description: menu.description.trim(),
        icon: menu.icon,
        menuType: menu.menuType,
        allowedRoles: roles,
        externalUrl: safeUrl,
        contentSummary: menu.contentSummary.trim(),
        enabled: menu.enabled,
        sortOrder: menu.sortOrder,
      };
      setCustomMenus((prev) =>
        existing ? prev.map((m) => (m.id === id ? next : m)) : [...prev, next]
      );
    }
    showToast(`Menu custom "${menu.title.trim()}" berhasil disimpan.`);
    return id;
  };

  const deleteCustomMenu = async (menuId: string) => {
    if (isCloudMode && user) {
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'customMenus', menuId));
        customMenuEntries
          .filter((e) => e.menuId === menuId)
          .forEach((e) => batch.delete(doc(db, 'customMenuEntries', e.id)));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `customMenus/${menuId}`);
      }
    } else {
      setCustomMenus((prev) => prev.filter((m) => m.id !== menuId));
      setCustomMenuEntries((prev) => prev.filter((e) => e.menuId !== menuId));
    }
    showToast('Menu custom dihapus.');
  };

  const saveCustomMenuEntry: ClinicContextValue['saveCustomMenuEntry'] = async (entry) => {
    const existing = entry.id ? customMenuEntries.find((e) => e.id === entry.id) : undefined;
    const id = existing
      ? existing.id
      : isCloudMode && user
        ? `${user.uid}_${toSafeSlugId(entry.title, 'cme')}`
        : toSafeSlugId(entry.title, 'cme');
    const updater = activeStaff?.fullName || (isAdminMode ? 'Admin / PIC' : picRole);

    if (isCloudMode && user) {
      try {
        const docRef = doc(db, 'customMenuEntries', id);
        if (existing) {
          await updateDoc(docRef, {
            title: entry.title.trim(),
            detail: entry.detail.trim(),
            tag: entry.tag.trim(),
            checked: entry.checked,
            updatedBy: updater,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            menuId: entry.menuId,
            title: entry.title.trim(),
            detail: entry.detail.trim(),
            tag: entry.tag.trim(),
            checked: entry.checked,
            updatedBy: updater,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `customMenuEntries/${id}`);
      }
    } else {
      const next: CustomMenuEntryRecord = {
        id,
        menuId: entry.menuId,
        title: entry.title.trim(),
        detail: entry.detail.trim(),
        tag: entry.tag.trim(),
        checked: entry.checked,
        updatedBy: updater,
      };
      setCustomMenuEntries((prev) =>
        existing ? prev.map((e) => (e.id === id ? next : e)) : [next, ...prev]
      );
    }
    showToast(`Item "${entry.title.trim()}" disimpan.`);
  };

  const toggleCustomMenuEntry = async (entryId: string, checked: boolean) => {
    const updater = activeStaff?.fullName || (isAdminMode ? 'Admin / PIC' : picRole);
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'customMenuEntries', entryId), {
          checked,
          updatedBy: updater,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `customMenuEntries/${entryId}`);
      }
    } else {
      setCustomMenuEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, checked, updatedBy: updater } : e))
      );
    }
  };

  const deleteCustomMenuEntry = async (entryId: string) => {
    if (isCloudMode && user) {
      try {
        await deleteDoc(doc(db, 'customMenuEntries', entryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `customMenuEntries/${entryId}`);
      }
    } else {
      setCustomMenuEntries((prev) => prev.filter((e) => e.id !== entryId));
    }
    showToast('Item dihapus.');
  };

  // Explicit user-triggered seed to Firestore (guarded by clinicMeta sentinel)
  const seedCloudWorkspace = async () => {
    if (!user) return;
    const uid = user.uid;
    try {
      const metaRef = doc(db, 'clinicMeta', `${uid}_seed`);
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists()) {
        setCloudSeeded(true);
        showToast('Data klinik sudah tersinkron di cloud.');
        return;
      }

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      SEED_PATIENTS.forEach((p) => {
        batch.set(doc(db, 'patients', `${uid}_${p.id}`), {
          mrNumber: p.mrNumber,
          fullName: p.fullName,
          dob: p.dob || '',
          gender: p.gender,
          phone: p.phone || '',
          insurance: p.insurance,
          address: p.address || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_REGISTRATIONS.forEach((r) => {
        batch.set(doc(db, 'registrations', `${uid}_${r.id}`), {
          patientId: `${uid}_${r.patientId}`,
          mrNumber: r.mrNumber,
          patientName: r.patientName,
          unit: r.unit,
          clinic: r.clinic,
          queueNo: r.queueNo,
          visitDate: r.visitDate,
          arrivalTime: r.arrivalTime,
          doctorName: r.doctorName,
          paymentMethod: r.paymentMethod,
          status: r.status,
          notes: r.notes || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_EMR_NOTES.forEach((e) => {
        batch.set(doc(db, 'emrNotes', `${uid}_${e.id}`), {
          patientId: `${uid}_${e.patientId}`,
          mrNumber: e.mrNumber,
          patientName: e.patientName,
          doctorName: e.doctorName,
          visitDate: e.visitDate,
          chiefComplaint: e.chiefComplaint,
          vitalBp: e.vitalBp || '',
          vitalHr: e.vitalHr || '',
          vitalTemp: e.vitalTemp || '',
          vitalSpo2: e.vitalSpo2 || '',
          diagnosis: e.diagnosis,
          procedures: e.procedures,
          medications: e.medications,
          clinicalNotes: e.clinicalNotes || '',
          status: e.status,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_LAB_ORDERS.forEach((l) => {
        batch.set(doc(db, 'labOrders', `${uid}_${l.id}`), {
          patientId: `${uid}_${l.patientId}`,
          mrNumber: l.mrNumber,
          patientName: l.patientName,
          orderNo: l.orderNo,
          orderTime: l.orderTime,
          visitDate: l.visitDate,
          labType: l.labType,
          source: l.source,
          referringDoctor: l.referringDoctor,
          status: l.status,
          resultSummary: l.resultSummary || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_PRESCRIPTIONS.forEach((rx) => {
        batch.set(doc(db, 'prescriptions', `${uid}_${rx.id}`), {
          patientId: `${uid}_${rx.patientId}`,
          mrNumber: rx.mrNumber,
          patientName: rx.patientName,
          doctorName: rx.doctorName,
          queueType: rx.queueType,
          items: rx.items,
          status: rx.status,
          visitDate: rx.visitDate,
          notes: rx.notes || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_MEDICATIONS.forEach((m) => {
        batch.set(doc(db, 'medications', `${uid}_${m.id}`), {
          code: m.code,
          name: m.name,
          category: m.category,
          unit: m.unit,
          stock: m.stock,
          minStock: m.minStock,
          price: m.price,
          depot: m.depot,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_INVOICES.forEach((inv) => {
        batch.set(doc(db, 'invoices', `${uid}_${inv.id}`), {
          patientId: `${uid}_${inv.patientId}`,
          invoiceNo: inv.invoiceNo,
          mrNumber: inv.mrNumber,
          patientName: inv.patientName,
          doctorName: inv.doctorName,
          category: inv.category,
          visitDate: inv.visitDate,
          procedures: inv.procedures,
          medications: inv.medications,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          paymentMethod: inv.paymentMethod,
          status: inv.status,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_STAFF_MEMBERS.forEach((s) => {
        batch.set(doc(db, 'staffMembers', `${uid}_${s.id}`), {
          staffCode: s.staffCode,
          email: s.email,
          fullName: s.fullName,
          picRole: s.picRole,
          department: s.department,
          shiftLabel: s.shiftLabel,
          pinHash: s.pinHash,
          pinConfigured: s.pinConfigured,
          active: s.active,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_CUSTOM_MENUS.forEach((m) => {
        batch.set(doc(db, 'customMenus', `${uid}_${m.id}`), {
          title: m.title,
          shortLabel: m.shortLabel,
          description: m.description,
          icon: m.icon,
          menuType: m.menuType,
          allowedRoles: m.allowedRoles,
          externalUrl: m.externalUrl,
          contentSummary: m.contentSummary,
          enabled: m.enabled,
          sortOrder: m.sortOrder,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_CUSTOM_MENU_ENTRIES.forEach((e) => {
        batch.set(doc(db, 'customMenuEntries', `${uid}_${e.id}`), {
          menuId: `${uid}_${e.menuId}`,
          title: e.title,
          detail: e.detail,
          tag: e.tag,
          checked: e.checked,
          updatedBy: e.updatedBy,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      batch.set(metaRef, {
        seeded: true,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });

      await batch.commit();
      setCloudSeeded(true);
      showToast('Data awal klinik berhasil disimpan ke Cloud Admin.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'clinicMeta');
    }
  };

  const ensurePatientDoc = (
    mrNumber: string,
    patientName: string,
    extra?: { gender?: 'Female' | 'Male' | 'Other'; insurance?: string; phone?: string }
  ): { patientId: string; isNew: boolean; patientObj: PatientRecord } => {
    const existing = patients.find((p) => p.mrNumber === mrNumber || p.fullName.toLowerCase() === patientName.toLowerCase());
    if (existing) {
      return { patientId: existing.id, isNew: false, patientObj: existing };
    }
    const cleanId = `pat_${mrNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString().slice(-4)}`;
    const newPat: PatientRecord = {
      id: isCloudMode && user ? `${user.uid}_${cleanId}` : cleanId,
      mrNumber,
      fullName: patientName,
      gender: extra?.gender || 'Female',
      insurance: extra?.insurance || 'Self-Pay',
      phone: extra?.phone || '',
      dob: '',
      address: 'Gili Trawangan',
    };
    return { patientId: newPat.id, isNew: true, patientObj: newPat };
  };

  const addRegistration: ClinicContextValue['addRegistration'] = async (payload) => {
    const queueNo =
      registrations.filter((r) => r.visitDate === payload.visitDate).length + 1;
    const { patientId, isNew, patientObj } = ensurePatientDoc(payload.mrNumber, payload.patientName, {
      gender: payload.gender,
      insurance: payload.insurance,
      phone: payload.phone,
    });
    const regId = `reg_${Date.now()}`;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const ts = serverTimestamp();
        if (isNew) {
          batch.set(doc(db, 'patients', patientId), {
            mrNumber: patientObj.mrNumber,
            fullName: patientObj.fullName,
            dob: '',
            gender: patientObj.gender,
            phone: patientObj.phone || '',
            insurance: patientObj.insurance,
            address: patientObj.address || 'Gili Trawangan',
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        batch.set(doc(db, 'registrations', regId), {
          patientId,
          mrNumber: payload.mrNumber,
          patientName: payload.patientName,
          unit: payload.unit,
          clinic: payload.clinic,
          queueNo,
          visitDate: payload.visitDate,
          arrivalTime: payload.arrivalTime,
          doctorName: payload.doctorName,
          paymentMethod: payload.paymentMethod,
          status: payload.status,
          notes: payload.notes || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `registrations/${regId}`);
      }
    } else {
      if (isNew) setPatients((prev) => [patientObj, ...prev]);
      setRegistrations((prev) => [
        {
          id: regId,
          patientId,
          mrNumber: payload.mrNumber,
          patientName: payload.patientName,
          unit: payload.unit,
          clinic: payload.clinic,
          queueNo,
          visitDate: payload.visitDate,
          arrivalTime: payload.arrivalTime,
          doctorName: payload.doctorName,
          paymentMethod: payload.paymentMethod,
          status: payload.status,
          notes: payload.notes,
        },
        ...prev,
      ]);
    }
    showToast(`Pendaftaran ${payload.patientName} (#${queueNo}) berhasil ditambahkan.`);
  };

  const updateRegistrationStatus = async (id: string, status: VisitStatus) => {
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'registrations', id), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `registrations/${id}`);
      }
    } else {
      setRegistrations((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    }
    showToast(`Status kunjungan diperbarui menjadi ${status}.`);
  };

  const saveEmrNote: ClinicContextValue['saveEmrNote'] = async (note) => {
    const { patientId, isNew, patientObj } = ensurePatientDoc(note.mrNumber, note.patientName);
    const noteId = note.id || `emr_${Date.now()}`;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const ts = serverTimestamp();
        if (isNew) {
          batch.set(doc(db, 'patients', patientId), {
            mrNumber: patientObj.mrNumber,
            fullName: patientObj.fullName,
            dob: '',
            gender: patientObj.gender,
            phone: '',
            insurance: patientObj.insurance,
            address: 'Gili Trawangan',
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        if (note.id) {
          batch.update(doc(db, 'emrNotes', note.id), {
            chiefComplaint: note.chiefComplaint,
            vitalBp: note.vitalBp || '',
            vitalHr: note.vitalHr || '',
            vitalTemp: note.vitalTemp || '',
            vitalSpo2: note.vitalSpo2 || '',
            diagnosis: note.diagnosis,
            procedures: note.procedures,
            medications: note.medications,
            clinicalNotes: note.clinicalNotes || '',
            status: note.status,
            updatedAt: ts,
          });
        } else {
          batch.set(doc(db, 'emrNotes', noteId), {
            patientId,
            mrNumber: note.mrNumber,
            patientName: note.patientName,
            doctorName: note.doctorName,
            visitDate: note.visitDate,
            chiefComplaint: note.chiefComplaint,
            vitalBp: note.vitalBp || '',
            vitalHr: note.vitalHr || '',
            vitalTemp: note.vitalTemp || '',
            vitalSpo2: note.vitalSpo2 || '',
            diagnosis: note.diagnosis,
            procedures: note.procedures,
            medications: note.medications,
            clinicalNotes: note.clinicalNotes || '',
            status: note.status,
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `emrNotes/${noteId}`);
      }
    } else {
      if (isNew) setPatients((prev) => [patientObj, ...prev]);
      if (note.id) {
        setEmrNotes((prev) => prev.map((e) => (e.id === note.id ? { ...e, ...note, patientId } : e)));
      } else {
        setEmrNotes((prev) => [{ ...note, id: noteId, patientId }, ...prev]);
      }
    }
    showToast(`Rekam medis ${note.patientName} tersimpan.`);
  };

  const addLabOrder: ClinicContextValue['addLabOrder'] = async (order) => {
    const { patientId, isNew, patientObj } = ensurePatientDoc(order.mrNumber, order.patientName);
    const orderId = `lab_${Date.now()}`;
    const orderNo = `LAB-${new Date().getFullYear().toString().slice(-2)}12-${String(labOrders.length + 16).padStart(3, '0')}`;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const ts = serverTimestamp();
        if (isNew) {
          batch.set(doc(db, 'patients', patientId), {
            mrNumber: patientObj.mrNumber,
            fullName: patientObj.fullName,
            dob: '',
            gender: patientObj.gender,
            phone: '',
            insurance: patientObj.insurance,
            address: 'Gili Trawangan',
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        batch.set(doc(db, 'labOrders', orderId), {
          patientId,
          mrNumber: order.mrNumber,
          patientName: order.patientName,
          orderNo,
          orderTime: order.orderTime,
          visitDate: order.visitDate,
          labType: order.labType,
          source: order.source,
          referringDoctor: order.referringDoctor,
          status: order.status,
          resultSummary: order.resultSummary || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `labOrders/${orderId}`);
      }
    } else {
      if (isNew) setPatients((prev) => [patientObj, ...prev]);
      setLabOrders((prev) => [{ ...order, id: orderId, orderNo, patientId }, ...prev]);
    }
    showToast(`Order lab ${orderNo} untuk ${order.patientName} dibuat.`);
  };

  const updateLabStatus = async (id: string, status: LabStatus, resultSummary?: string) => {
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'labOrders', id), {
          status,
          resultSummary: resultSummary ?? '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `labOrders/${id}`);
      }
    } else {
      setLabOrders((prev) =>
        prev.map((l) =>
          l.id === id ? { ...l, status, resultSummary: resultSummary ?? l.resultSummary } : l
        )
      );
    }
    showToast(`Status pemeriksaan lab diperbarui.`);
  };

  const addPrescription: ClinicContextValue['addPrescription'] = async (rx) => {
    const { patientId, isNew, patientObj } = ensurePatientDoc(rx.mrNumber, rx.patientName);
    const rxId = `rx_${Date.now()}`;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const ts = serverTimestamp();
        if (isNew) {
          batch.set(doc(db, 'patients', patientId), {
            mrNumber: patientObj.mrNumber,
            fullName: patientObj.fullName,
            dob: '',
            gender: patientObj.gender,
            phone: '',
            insurance: patientObj.insurance,
            address: 'Gili Trawangan',
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        batch.set(doc(db, 'prescriptions', rxId), {
          patientId,
          mrNumber: rx.mrNumber,
          patientName: rx.patientName,
          doctorName: rx.doctorName,
          queueType: rx.queueType,
          items: rx.items,
          status: rx.status,
          visitDate: rx.visitDate,
          notes: rx.notes || '',
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `prescriptions/${rxId}`);
      }
    } else {
      if (isNew) setPatients((prev) => [patientObj, ...prev]);
      setPrescriptions((prev) => [{ ...rx, id: rxId, patientId }, ...prev]);
    }
    showToast(`Resep untuk ${rx.patientName} masuk antrean farmasi.`);
  };

  const updatePrescriptionStatus = async (id: string, status: PrescriptionStatus) => {
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'prescriptions', id), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `prescriptions/${id}`);
      }
    } else {
      setPrescriptions((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    }
    showToast(`Status resep diperbarui.`);
  };

  const adjustMedicationStock = async (id: string, delta: number) => {
    const item = medications.find((m) => m.id === id);
    if (!item) return;
    const nextStock = Math.max(0, item.stock + delta);
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'medications', id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medications/${id}`);
      }
    } else {
      setMedications((prev) => prev.map((m) => (m.id === id ? { ...m, stock: nextStock } : m)));
    }
    showToast(`Stok ${item.name} diperbarui (${nextStock} ${item.unit}).`);
  };

  const addInvoice: ClinicContextValue['addInvoice'] = async (inv) => {
    const { patientId, isNew, patientObj } = ensurePatientDoc(inv.mrNumber, inv.patientName);
    const invId = `inv_${Date.now()}`;
    const invoiceNo = `INV-202612-${String(invoices.length + 10).padStart(2, '0')}`;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const batch = writeBatch(db);
        const ts = serverTimestamp();
        if (isNew) {
          batch.set(doc(db, 'patients', patientId), {
            mrNumber: patientObj.mrNumber,
            fullName: patientObj.fullName,
            dob: '',
            gender: patientObj.gender,
            phone: '',
            insurance: patientObj.insurance,
            address: 'Gili Trawangan',
            ownerId: uid,
            createdAt: ts,
            updatedAt: ts,
          });
        }
        batch.set(doc(db, 'invoices', invId), {
          patientId,
          invoiceNo,
          mrNumber: inv.mrNumber,
          patientName: inv.patientName,
          doctorName: inv.doctorName,
          category: inv.category,
          visitDate: inv.visitDate,
          procedures: inv.procedures,
          medications: inv.medications,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          paymentMethod: inv.paymentMethod,
          status: inv.status,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `invoices/${invId}`);
      }
    } else {
      if (isNew) setPatients((prev) => [patientObj, ...prev]);
      setInvoices((prev) => [{ ...inv, id: invId, invoiceNo, patientId }, ...prev]);
    }
    showToast(`Tagihan ${invoiceNo} untuk ${inv.patientName} dibuat.`);
  };

  const settleInvoice = async (
    id: string,
    paidAmount: number,
    method: PaymentMethod,
    status: InvoiceStatus
  ) => {
    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'invoices', id), {
          paidAmount,
          paymentMethod: method,
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `invoices/${id}`);
      }
    } else {
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id ? { ...inv, paidAmount, paymentMethod: method, status } : inv
        )
      );
    }
    showToast(`Pembayaran berhasil diproses (${method}).`);
  };

  return (
    <ClinicContext.Provider
      value={{
        authReady,
        user,
        workspaceToken,
        isCloudMode,
        isCloudAdmin,
        isSigningIn,
        cloudSeeded,
        picRole,
        setPicRole,
        canSwitchPreviewRole,
        signIn,
        connectWorkspace,
        clearWorkspaceToken,
        signOut,
        seedCloudWorkspace,
        authHelpNotice,
        dismissAuthHelpNotice,
        staffMembers,
        activeStaff,
        activeSessionEmail,
        isAdminMode,
        isScreenLocked,
        clinicSettings,
        moduleOverrides,
        customMenus,
        customMenuEntries,
        lastExcelExportAt,
        exportAllToExcel,
        lockScreen,
        loginStaff,
        setupStaffPinAndLogin,
        logoutStaff,
        loginLocalAdmin,
        setupLocalAdminPin,
        logoutLocalAdmin,
        updateRequireStaffLogin,
        saveStaffMember,
        resetStaffPin,
        deleteStaffMember,
        clearAllStaffMembers,
        saveModuleOverride,
        resetModuleOverrides,
        saveCustomMenu,
        deleteCustomMenu,
        saveCustomMenuEntry,
        toggleCustomMenuEntry,
        deleteCustomMenuEntry,
        patients,
        registrations,
        emrNotes,
        labOrders,
        prescriptions,
        medications,
        invoices,
        toastMessage,
        showToast,
        addRegistration,
        updateRegistrationStatus,
        saveEmrNote,
        addLabOrder,
        updateLabStatus,
        addPrescription,
        updatePrescriptionStatus,
        adjustMedicationStock,
        addInvoice,
        settleInvoice,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
