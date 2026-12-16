import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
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
  connectGoogleWorkspace,
  consumeRedirectAuthResult,
  db,
  getAccessToken,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signInWithGoogleRedirect,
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
} from '../data/seedClinicData';
import {
  ADMIN_EMAIL,
  SHARED_WORKSPACE_ID,
  type ClinicMemberRecord,
  type CustomMenuEntryRecord,
  type CustomMenuRecord,
  type EmrNoteRecord,
  type InvoiceRecord,
  type InvoiceStatus,
  type LabOrderRecord,
  type LabStatus,
  type MedicationRecord,
  type MemberApprovalStatus,
  type ModuleOverrideRecord,
  type PatientRecord,
  type PaymentMethod,
  type PicRole,
  type PrescriptionRecord,
  type PrescriptionStatus,
  type RegistrationRecord,
  type VisitStatus,
} from '../types/clinic';
import {
  hashPin,
  normalizeEmail,
  sanitizeExternalUrl,
  toSafeSlugId,
  verifyPin,
} from '../utils/authCrypto';
import { exportClinicWorkbookXlsx } from '../utils/excelExport';

interface OnboardingInput {
  staffCode: string;
  displayName: string;
  picRole: Exclude<PicRole, 'PIC'>;
  department: string;
  shiftLabel: string;
  phone?: string;
  pin?: string;
}

export interface MemberContactInfo {
  email: string;
  phone?: string;
  pinHash?: string;
  pinConfigured?: boolean;
}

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
  signInRedirect: () => Promise<void>;
  connectWorkspace: () => Promise<string | null>;
  clearWorkspaceToken: () => void;
  signOut: () => Promise<void>;
  seedCloudWorkspace: () => Promise<void>;
  authHelpNotice: AuthErrorGuidance | null;
  dismissAuthHelpNotice: () => void;
  clinicMembers: ClinicMemberRecord[];
  memberContacts: Record<string, MemberContactInfo>;
  currentMember: ClinicMemberRecord | null;
  ownMember: ClinicMemberRecord | null;
  workstationMember: ClinicMemberRecord | null;
  ownPinConfigured: boolean;
  pinUnlocked: boolean;
  memberLookupDone: boolean;
  needsOnboarding: boolean;
  isMemberPending: boolean;
  isMemberRejected: boolean;
  isMemberDisabled: boolean;
  isUnverifiedEmail: boolean;
  activeSessionEmail: string | null;
  isAdminMode: boolean;
  isScreenLocked: boolean;
  moduleOverrides: ModuleOverrideRecord[];
  customMenus: CustomMenuRecord[];
  customMenuEntries: CustomMenuEntryRecord[];
  lastExcelExportAt: string | null;
  exportAllToExcel: () => string;
  completeStaffOnboarding: (input: OnboardingInput) => Promise<{ ok: boolean; error?: string }>;
  updateOwnProfile: (input: {
    displayName: string;
    department: string;
    shiftLabel: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  activateMemberPin: (memberUid: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  verifyMemberPin: (memberUid: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  resetMemberPin: (memberUid: string) => Promise<void>;
  switchBackToAdmin: () => void;
  lockScreen: () => void;
  approveClinicMember: (memberId: string, overrideRole?: PicRole) => Promise<void>;
  rejectClinicMember: (memberId: string) => Promise<void>;
  updateClinicMember: (
    memberId: string,
    payload: {
      staffCode: string;
      displayName: string;
      picRole: PicRole;
      department: string;
      shiftLabel: string;
      active: boolean;
      approvalStatus?: MemberApprovalStatus;
    }
  ) => Promise<void>;
  deleteClinicMember: (memberId: string) => Promise<void>;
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

function makeSharedDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function ClinicProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() => getAccessToken());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);
  const [picRole, setPicRoleState] = useState<PicRole>('Doctor');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [authHelpNotice, setAuthHelpNotice] = useState<AuthErrorGuidance | null>(null);

  const [ownMember, setOwnMember] = useState<ClinicMemberRecord | null>(null);
  const [workstationMember, setWorkstationMember] = useState<ClinicMemberRecord | null>(null);
  const [ownPinHash, setOwnPinHash] = useState('');
  const [ownPinConfigured, setOwnPinConfigured] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [manualLock, setManualLock] = useState(false);
  const [memberLookupDone, setMemberLookupDone] = useState(false);

  const [clinicMembers, setClinicMembers] = useState<ClinicMemberRecord[]>([]);
  const [memberContacts, setMemberContacts] = useState<Record<string, MemberContactInfo>>({});
  const fetchedContactUidsRef = useRef<Set<string>>(new Set());
  const [moduleOverrides, setModuleOverrides] = useState<ModuleOverrideRecord[]>([]);
  const [customMenus, setCustomMenus] = useState<CustomMenuRecord[]>([]);
  const [customMenuEntries, setCustomMenuEntries] = useState<CustomMenuEntryRecord[]>([]);
  const [lastExcelExportAt, setLastExcelExportAt] = useState<string | null>(null);

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [emrNotes, setEmrNotes] = useState<EmrNoteRecord[]>([]);
  const [labOrders, setLabOrders] = useState<LabOrderRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [medications, setMedications] = useState<MedicationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);

  const isCloudAdmin = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      normalizeEmail(user.email || '') === ADMIN_EMAIL
  );
  const isUnverifiedEmail = Boolean(authReady && user && !user.emailVerified);
  const effectiveMemberApproval: MemberApprovalStatus | null = ownMember
    ? ownMember.approvalStatus || (ownMember.active ? 'approved' : 'pending')
    : null;
  const isActiveMember = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      (isCloudAdmin ||
        (ownMember && ownMember.active && effectiveMemberApproval === 'approved'))
  );
  const needsOnboarding = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      !isCloudAdmin &&
      memberLookupDone &&
      !ownMember
  );
  const isMemberPending = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      !isCloudAdmin &&
      ownMember &&
      effectiveMemberApproval === 'pending'
  );
  const isMemberRejected = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      !isCloudAdmin &&
      ownMember &&
      effectiveMemberApproval === 'rejected'
  );
  const isMemberDisabled = Boolean(
    authReady &&
      user &&
      user.emailVerified &&
      !isCloudAdmin &&
      ownMember &&
      !ownMember.active &&
      effectiveMemberApproval === 'approved'
  );

  const currentMember = workstationMember || ownMember;
  const isCloudMode = isActiveMember;
  const isAdminMode = Boolean(isCloudAdmin && !workstationMember);
  const activeSessionEmail =
    (workstationMember && memberContacts[workstationMember.uid]?.email) || user?.email || null;
  const canSwitchPreviewRole = isAdminMode;
  const isScreenLocked = Boolean(
    !isActiveMember || manualLock || (!isCloudAdmin && !pinUnlocked)
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Boot connection check & Firebase Auth listener
  useEffect(() => {
    let active = true;
    void testConnection();
    void consumeRedirectAuthResult()
      .then(({ user: redirectUser, accessToken }) => {
        if (!active) return;
        if (accessToken) {
          setWorkspaceToken(accessToken);
        }
        if (redirectUser) {
          showToast('Berhasil masuk dengan akun Google klinik.');
        }
      })
      .catch((error) => {
        if (!active) return;
        console.error('Redirect sign in failed:', error);
        const guidance = classifyAuthError(error);
        if (guidance.shouldShowGuide) {
          setAuthHelpNotice(guidance);
        }
        showToast(guidance.message);
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        adminProvisionAttemptedRef.current = null;
        fetchedContactUidsRef.current.clear();
        clearAccessToken();
        setWorkspaceToken(null);
        setOwnMember(null);
        setWorkstationMember(null);
        setOwnPinHash('');
        setOwnPinConfigured(false);
        setPinUnlocked(false);
        setManualLock(false);
        setMemberLookupDone(false);
        setCloudSeeded(false);
        setClinicMembers([]);
        setMemberContacts({});
        setPatients([]);
        setRegistrations([]);
        setEmrNotes([]);
        setLabOrders([]);
        setPrescriptions([]);
        setMedications([]);
        setInvoices([]);
        setModuleOverrides([]);
        setCustomMenus([]);
        setCustomMenuEntries([]);
      } else {
        setWorkspaceToken(getAccessToken());
        setWorkstationMember(null);
        setPinUnlocked(false);
        setManualLock(false);
        setMemberLookupDone(false);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [showToast]);

  const adminProvisionAttemptedRef = useRef<string | null>(null);

  const ensureUserAndPrivateDocs = useCallback(
    async (params: {
      uid: string;
      displayName: string;
      email: string;
      picRole: PicRole;
      role: 'staff' | 'admin';
      phone?: string;
      pinHash?: string;
      pinConfigured?: boolean;
    }) => {
      const { uid, displayName, email, picRole, role, phone, pinHash, pinConfigured } = params;
      const safeUserName = displayName.trim().slice(0, 100) || 'Staf Klinik';
      const safeEmail = (email || ADMIN_EMAIL).trim().slice(0, 160);
      const safePhone = typeof phone === 'string' ? phone.trim().slice(0, 32) : undefined;
      const safePinHash = typeof pinHash === 'string' ? pinHash.slice(0, 160) : undefined;
      const branch = 'Gili Emergency Medical Clinic (Gili Trawangan)';

      // 1. /users/{uid}
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      const expectedUserKeys = [
        'uid',
        'displayName',
        'picRole',
        'branch',
        'role',
        'createdAt',
        'updatedAt',
      ];
      const validPicRoles = ['PIC', 'Doctor', 'Nurse', 'Pharmacist', 'Cashier', 'Lab Analyst'];
      if (!userSnap.exists()) {
        const ts = serverTimestamp();
        await setDoc(userRef, {
          uid,
          displayName: safeUserName,
          picRole,
          branch,
          role,
          createdAt: ts,
          updatedAt: ts,
        });
      } else {
        const uData = userSnap.data();
        const uKeys = Object.keys(uData);
        const isSchemaValid =
          expectedUserKeys.every((k) => uKeys.includes(k)) &&
          uKeys.every((k) => expectedUserKeys.includes(k)) &&
          uData.uid === uid &&
          typeof uData.displayName === 'string' &&
          uData.displayName.length >= 1 &&
          typeof uData.branch === 'string' &&
          uData.branch.length >= 1 &&
          validPicRoles.includes(uData.picRole) &&
          (uData.role === 'staff' || uData.role === 'admin') &&
          Boolean(uData.createdAt) &&
          Boolean(uData.updatedAt);

        if (!isSchemaValid || (role === 'staff' && (uData.role !== 'staff' || uData.picRole !== picRole))) {
          await deleteDoc(userRef);
          const ts = serverTimestamp();
          await setDoc(userRef, {
            uid,
            displayName: safeUserName,
            picRole,
            branch,
            role,
            createdAt: ts,
            updatedAt: ts,
          });
        } else if (role === 'admin' && (uData.role !== 'admin' || uData.picRole !== picRole || uData.displayName !== safeUserName)) {
          await updateDoc(userRef, {
            displayName: safeUserName,
            picRole,
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
        } else if (uData.displayName !== safeUserName) {
          await updateDoc(userRef, {
            displayName: safeUserName,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // 2. /users/{uid}/private/contact
      const contactRef = doc(db, 'users', uid, 'private', 'contact');
      const contactSnap = await getDoc(contactRef);
      const requiredContactKeys = ['ownerId', 'email', 'createdAt', 'updatedAt'];
      const allowedContactKeys = [
        'ownerId',
        'email',
        'phone',
        'pinHash',
        'pinConfigured',
        'createdAt',
        'updatedAt',
      ];
      if (!contactSnap.exists()) {
        const ts = serverTimestamp();
        await setDoc(contactRef, {
          ownerId: uid,
          email: safeEmail,
          phone: safePhone ?? '',
          pinHash: safePinHash ?? '',
          pinConfigured: Boolean(pinConfigured && safePinHash),
          createdAt: ts,
          updatedAt: ts,
        });
      } else {
        const cData = contactSnap.data();
        const cKeys = Object.keys(cData);
        const isContactValid =
          requiredContactKeys.every((k) => cKeys.includes(k)) &&
          cKeys.every((k) => allowedContactKeys.includes(k)) &&
          cData.ownerId === uid &&
          typeof cData.email === 'string' &&
          cData.email.length >= 3 &&
          (!('pinHash' in cData) || typeof cData.pinHash === 'string') &&
          (!('pinConfigured' in cData) || typeof cData.pinConfigured === 'boolean') &&
          Boolean(cData.createdAt) &&
          Boolean(cData.updatedAt);

        const existingPinHash = typeof cData.pinHash === 'string' ? cData.pinHash.slice(0, 160) : '';
        const existingPinConfigured = Boolean(cData.pinConfigured && existingPinHash);
        const nextPinHash = safePinHash !== undefined ? safePinHash : existingPinHash;
        const nextPinConfigured =
          pinConfigured !== undefined ? Boolean(pinConfigured && nextPinHash) : existingPinConfigured;

        if (!isContactValid) {
          await deleteDoc(contactRef);
          const ts = serverTimestamp();
          await setDoc(contactRef, {
            ownerId: uid,
            email: safeEmail,
            phone: safePhone ?? (typeof cData.phone === 'string' ? cData.phone.slice(0, 32) : ''),
            pinHash: nextPinHash,
            pinConfigured: nextPinConfigured,
            createdAt: ts,
            updatedAt: ts,
          });
        } else {
          const nextPhone = safePhone ?? (typeof cData.phone === 'string' ? cData.phone.slice(0, 32) : '');
          if (
            cData.email !== safeEmail ||
            cData.phone !== nextPhone ||
            (cData.pinHash || '') !== nextPinHash ||
            Boolean(cData.pinConfigured) !== nextPinConfigured
          ) {
            await updateDoc(contactRef, {
              email: safeEmail,
              phone: nextPhone,
              pinHash: nextPinHash,
              pinConfigured: nextPinConfigured,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    },
    []
  );

  // Listen to current user's /clinicMembers/{uid} doc (read-only listener)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }

    const uid = user.uid;
    const memberRef = doc(db, 'clinicMembers', uid);

    const unsub = onSnapshot(
      memberRef,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as Omit<ClinicMemberRecord, 'id'> & {
            approvalStatus?: MemberApprovalStatus;
          };
          const data: ClinicMemberRecord = {
            id: snap.id,
            ...raw,
            approvalStatus: raw.approvalStatus || (raw.active ? 'approved' : 'pending'),
          };
          setOwnMember(data);
          setMemberLookupDone(true);
          if (!workstationMember) {
            if (isCloudAdmin) {
              setPicRoleState((prev) => prev || 'PIC');
            } else {
              setPicRoleState(data.picRole);
            }
          }
        } else {
          setOwnMember(null);
          setMemberLookupDone(true);
          if (isCloudAdmin && !workstationMember) {
            setPicRoleState('PIC');
          }
        }
      },
      (error) => {
        setMemberLookupDone(true);
        handleFirestoreError(error, OperationType.GET, `clinicMembers/${uid}`);
      }
    );

    return unsub;
  }, [authReady, user, isCloudAdmin, workstationMember]);

  // Listen to current user's /users/{uid}/private/contact doc for Cloud PIN status
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }
    const uid = user.uid;
    const contactRef = doc(db, 'users', uid, 'private', 'contact');
    const unsub = onSnapshot(
      contactRef,
      (snap) => {
        if (snap.exists()) {
          const c = snap.data();
          const hash = typeof c.pinHash === 'string' ? c.pinHash : '';
          const configured = Boolean(c.pinConfigured && hash);
          setOwnPinHash(hash);
          setOwnPinConfigured(configured);
          setMemberContacts((prev) => ({
            ...prev,
            [uid]: {
              email: typeof c.email === 'string' ? c.email : user.email || '',
              phone: typeof c.phone === 'string' ? c.phone : '',
              pinHash: hash,
              pinConfigured: configured,
            },
          }));
        } else {
          setOwnPinHash('');
          setOwnPinConfigured(false);
        }
      },
      () => {
        // Private contact doc may not exist before onboarding completes
      }
    );
    return unsub;
  }, [authReady, user]);

  // Auto-provision or migrate Admin member & profile once outside onSnapshot
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !isCloudAdmin || !memberLookupDone) {
      return;
    }
    const uid = user.uid;
    const needsAdminCreate = !ownMember;
    const needsAdminApprovalBackfill = Boolean(
      ownMember &&
        (ownMember.approvalStatus !== 'approved' ||
          !ownMember.active ||
          ownMember.role !== 'admin')
    );
    if (!needsAdminCreate && !needsAdminApprovalBackfill) {
      return;
    }
    if (adminProvisionAttemptedRef.current === `${uid}_${needsAdminCreate ? 'c' : 'u'}`) {
      return;
    }
    adminProvisionAttemptedRef.current = `${uid}_${needsAdminCreate ? 'c' : 'u'}`;

    const run = async () => {
      try {
        const displayName = (user.displayName || 'Admin Klinik').trim().slice(0, 120) || 'Admin Klinik';
        const memberRef = doc(db, 'clinicMembers', uid);
        const existingMember = await getDoc(memberRef);
        if (!existingMember.exists()) {
          const ts = serverTimestamp();
          await setDoc(memberRef, {
            uid,
            staffCode: 'ADM-01',
            displayName,
            picRole: 'PIC',
            department: 'Manajemen Klinik',
            shiftLabel: 'Akses Penuh 24 Jam',
            role: 'admin',
            active: true,
            approvalStatus: 'approved',
            workspaceId: SHARED_WORKSPACE_ID,
            createdAt: ts,
            updatedAt: ts,
          });
        } else {
          const raw = existingMember.data();
          if (raw.approvalStatus !== 'approved' || !raw.active || raw.role !== 'admin') {
            await updateDoc(memberRef, {
              role: 'admin',
              active: true,
              approvalStatus: 'approved',
              updatedAt: serverTimestamp(),
            });
          }
        }
        await ensureUserAndPrivateDocs({
          uid,
          displayName,
          email: user.email || ADMIN_EMAIL,
          picRole: 'PIC',
          role: 'admin',
        });
      } catch (err) {
        console.error('Admin member provisioning notice:', err);
      }
    };

    void run();
  }, [authReady, user, isCloudAdmin, memberLookupDone, ownMember, ensureUserAndPrivateDocs]);

  // Real-time unified shared Cloud Firestore listeners across all devices and active staff
  useEffect(() => {
    if (!isActiveMember || !user) {
      return;
    }

    const unsubs: (() => void)[] = [];

    const bindSharedCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(
        collection(db, colName),
        where('workspaceId', '==', SHARED_WORKSPACE_ID),
        limit(100)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          setter(rows);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubs.push(unsub);
    };

    bindSharedCollection<PatientRecord>('patients', setPatients);
    bindSharedCollection<RegistrationRecord>('registrations', setRegistrations);
    bindSharedCollection<EmrNoteRecord>('emrNotes', setEmrNotes);
    bindSharedCollection<LabOrderRecord>('labOrders', setLabOrders);
    bindSharedCollection<PrescriptionRecord>('prescriptions', setPrescriptions);
    bindSharedCollection<MedicationRecord>('medications', setMedications);
    bindSharedCollection<InvoiceRecord>('invoices', setInvoices);

    const membersQuery = query(
      collection(db, 'clinicMembers'),
      where('workspaceId', '==', SHARED_WORKSPACE_ID),
      limit(100)
    );
    const membersUnsub = onSnapshot(
      membersQuery,
      (snap) => {
        const rows = snap.docs.map((d) => {
          const raw = d.data() as Omit<ClinicMemberRecord, 'id'> & {
            approvalStatus?: MemberApprovalStatus;
          };
          return {
            id: d.id,
            ...raw,
            approvalStatus: raw.approvalStatus || (raw.active ? 'approved' : 'pending'),
          } as ClinicMemberRecord;
        });
        setClinicMembers(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'clinicMembers');
      }
    );
    unsubs.push(membersUnsub);

    bindSharedCollection<ModuleOverrideRecord>('moduleOverrides', setModuleOverrides);
    bindSharedCollection<CustomMenuRecord>('customMenus', setCustomMenus);
    bindSharedCollection<CustomMenuEntryRecord>('customMenuEntries', setCustomMenuEntries);

    const metaUnsub = onSnapshot(
      doc(db, 'clinicMeta', `${SHARED_WORKSPACE_ID}_seed`),
      (snap) => {
        setCloudSeeded(snap.exists());
      },
      (error) => {
        console.error('Clinic meta listener notice:', error);
      }
    );
    unsubs.push(metaUnsub);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isActiveMember, user]);

  // Admin-only contact & PIN metadata lookup from /users/{uid}/private/contact for staff oversight & workstation PIN switch
  useEffect(() => {
    if (!isCloudAdmin || clinicMembers.length === 0) {
      return;
    }
    const missing = clinicMembers.filter((m) => !fetchedContactUidsRef.current.has(m.uid));
    if (missing.length === 0) {
      return;
    }
    missing.forEach((m) => fetchedContactUidsRef.current.add(m.uid));

    const loadContacts = async () => {
      const updates: Record<string, MemberContactInfo> = {};
      await Promise.all(
        missing.map(async (m) => {
          try {
            const snap = await getDoc(doc(db, 'users', m.uid, 'private', 'contact'));
            if (snap.exists()) {
              const c = snap.data();
              const hash = typeof c.pinHash === 'string' ? c.pinHash : '';
              updates[m.uid] = {
                email: typeof c.email === 'string' ? c.email : '',
                phone: typeof c.phone === 'string' ? c.phone : '',
                pinHash: hash,
                pinConfigured: Boolean(c.pinConfigured && hash),
              };
            }
          } catch {
            // Skip if contact doc does not exist yet
          }
        })
      );
      if (Object.keys(updates).length > 0) {
        setMemberContacts((prev) => ({ ...prev, ...updates }));
      }
    };

    void loadContacts();
  }, [isCloudAdmin, clinicMembers]);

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

  const signInRedirect = async () => {
    setIsSigningIn(true);
    setAuthHelpNotice(null);
    try {
      await signInWithGoogleRedirect();
    } catch (error) {
      console.error('Redirect sign in failed:', error);
      const guidance = classifyAuthError(error);
      if (guidance.shouldShowGuide) {
        setAuthHelpNotice(guidance);
      }
      showToast(guidance.message);
      setIsSigningIn(false);
    }
  };

  const connectWorkspace = async (): Promise<string | null> => {
    setIsSigningIn(true);
    setAuthHelpNotice(null);
    try {
      const { accessToken } = await connectGoogleWorkspace();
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
    setOwnMember(null);
    setWorkstationMember(null);
    setOwnPinHash('');
    setOwnPinConfigured(false);
    setPinUnlocked(false);
    setManualLock(false);
    setMemberLookupDone(false);
    setCloudSeeded(false);
    showToast('Keluar dari akun cloud. Silakan masuk kembali dengan email Google.');
  };

  const setPicRole = (role: PicRole) => {
    if (!isAdminMode) {
      showToast('Peran terkunci sesuai profil tenaga kerja Anda.');
      return;
    }
    setPicRoleState(role);
    showToast(`Pratinjau peran diubah ke ${role}`);
  };

  const exportAllToExcel = useCallback(() => {
    const exportedBy = activeSessionEmail || ADMIN_EMAIL;
    const filename = exportClinicWorkbookXlsx({
      patients,
      registrations,
      emrNotes,
      labOrders,
      prescriptions,
      medications,
      invoices,
      clinicMembers,
      customMenus,
      customMenuEntries,
      exportedBy,
      storageModeLabel: 'Cloud Firestore Terpadu Multi-Device',
    });
    const ts = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    setLastExcelExportAt(ts);
    showToast(`File Excel "${filename}" berhasil diunduh.`);
    return filename;
  }, [
    activeSessionEmail,
    patients,
    registrations,
    emrNotes,
    labOrders,
    prescriptions,
    medications,
    invoices,
    clinicMembers,
    customMenus,
    customMenuEntries,
    showToast,
  ]);

  const completeStaffOnboarding: ClinicContextValue['completeStaffOnboarding'] = async (input) => {
    if (!user || !user.emailVerified) {
      return { ok: false, error: 'Silakan masuk terlebih dahulu dengan akun Google terverifikasi.' };
    }
    const cleanName = input.displayName.trim();
    if (!cleanName) {
      return { ok: false, error: 'Masukkan nama lengkap Anda.' };
    }
    const cleanPin = (input.pin || '').trim();
    if (cleanPin && (cleanPin.length < 4 || cleanPin.length > 16)) {
      return { ok: false, error: 'PIN pribadi harus terdiri dari 4–16 karakter.' };
    }
    const cleanCodeRaw = input.staffCode
      .trim()
      .replace(/[^a-zA-Z0-9_\-]/g, '')
      .toUpperCase();
    const staffCode =
      cleanCodeRaw.length >= 2
        ? cleanCodeRaw.slice(0, 32)
        : `STF-${user.uid.slice(0, 4).toUpperCase()}`;
    const cleanDept = input.department.trim() || 'Unit Operasional Klinik';
    const cleanShift = input.shiftLabel.trim() || 'Shift Reguler';

    try {
      const uid = user.uid;
      const memberRef = doc(db, 'clinicMembers', uid);
      const existingMember = await getDoc(memberRef);
      if (!existingMember.exists()) {
        const ts = serverTimestamp();
        await setDoc(memberRef, {
          uid,
          staffCode,
          displayName: cleanName.slice(0, 120),
          picRole: input.picRole,
          department: cleanDept.slice(0, 80),
          shiftLabel: cleanShift.slice(0, 80),
          role: 'staff',
          active: false,
          approvalStatus: 'pending',
          workspaceId: SHARED_WORKSPACE_ID,
          createdAt: ts,
          updatedAt: ts,
        });
      }
      const hashedPin = cleanPin ? await hashPin(cleanPin) : undefined;
      await ensureUserAndPrivateDocs({
        uid,
        displayName: cleanName,
        email: user.email || '',
        picRole: input.picRole,
        role: 'staff',
        phone: input.phone || '',
        pinHash: hashedPin,
        pinConfigured: Boolean(hashedPin),
      });
      if (hashedPin) {
        setPinUnlocked(true);
      }
      showToast(`Pendaftaran ${cleanName} dikirim. Menunggu persetujuan Admin Klinik.`);
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `clinicMembers/${user.uid}`);
      return { ok: false, error: 'Gagal menyimpan profil ke Cloud.' };
    }
  };

  const updateOwnProfile: ClinicContextValue['updateOwnProfile'] = async (input) => {
    const activeTarget = currentMember;
    if (!user || !activeTarget) {
      return { ok: false, error: 'Sesi pengguna belum aktif.' };
    }
    const targetUid = activeTarget.uid;
    const cleanName = input.displayName.trim();
    const cleanDept = input.department.trim();
    const cleanShift = input.shiftLabel.trim();
    if (!cleanName || !cleanDept || !cleanShift) {
      return { ok: false, error: 'Nama, unit, dan jadwal shift wajib diisi.' };
    }
    try {
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      batch.update(doc(db, 'clinicMembers', targetUid), {
        displayName: cleanName.slice(0, 120),
        department: cleanDept.slice(0, 80),
        shiftLabel: cleanShift.slice(0, 80),
        updatedAt: ts,
      });
      batch.update(doc(db, 'users', targetUid), {
        displayName: cleanName.slice(0, 100),
        updatedAt: ts,
      });
      await batch.commit();
      if (workstationMember && workstationMember.uid === targetUid) {
        setWorkstationMember({
          ...workstationMember,
          displayName: cleanName.slice(0, 120),
          department: cleanDept.slice(0, 80),
          shiftLabel: cleanShift.slice(0, 80),
        });
      }
      showToast('Profil tenaga kerja berhasil diperbarui.');
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `clinicMembers/${targetUid}`);
      return { ok: false, error: 'Gagal memperbarui profil.' };
    }
  };

  const activateMemberPin: ClinicContextValue['activateMemberPin'] = async (memberUid, newPin) => {
    if (!user || !user.emailVerified) {
      return { ok: false, error: 'Silakan masuk terlebih dahulu dengan akun Google terverifikasi.' };
    }
    if (memberUid !== user.uid && !isCloudAdmin) {
      return { ok: false, error: 'Hanya pemilik akun atau Admin Klinik yang dapat mengatur PIN.' };
    }
    const trimmed = newPin.trim();
    if (trimmed.length < 4 || trimmed.length > 16) {
      return { ok: false, error: 'PIN pribadi harus terdiri dari 4–16 karakter.' };
    }
    try {
      const hashed = await hashPin(trimmed);
      const contactRef = doc(db, 'users', memberUid, 'private', 'contact');
      const contactSnap = await getDoc(contactRef);
      if (!contactSnap.exists()) {
        if (memberUid === user.uid) {
          await ensureUserAndPrivateDocs({
            uid: memberUid,
            displayName: ownMember?.displayName || user.displayName || 'Staf Klinik',
            email: user.email || '',
            picRole: ownMember?.picRole || (isCloudAdmin ? 'PIC' : 'Doctor'),
            role: isCloudAdmin ? 'admin' : 'staff',
            pinHash: hashed,
            pinConfigured: true,
          });
        } else {
          return {
            ok: false,
            error: 'Pegawai belum menyelesaikan login Cloud pertamanya. Minta pegawai masuk dari perangkatnya sekali.',
          };
        }
      } else {
        await updateDoc(contactRef, {
          pinHash: hashed,
          pinConfigured: true,
          updatedAt: serverTimestamp(),
        });
      }

      setMemberContacts((prev) => ({
        ...prev,
        [memberUid]: {
          email: prev[memberUid]?.email || (memberUid === user.uid ? user.email || '' : ''),
          phone: prev[memberUid]?.phone || '',
          pinHash: hashed,
          pinConfigured: true,
        },
      }));

      if (memberUid === user.uid) {
        setOwnPinHash(hashed);
        setOwnPinConfigured(true);
        setWorkstationMember(null);
        setPinUnlocked(true);
        setManualLock(false);
        setPicRoleState(isCloudAdmin ? 'PIC' : ownMember?.picRole || 'Doctor');
        showToast('PIN pribadi berhasil diaktifkan.');
      } else {
        const target = clinicMembers.find((m) => m.uid === memberUid);
        if (target && target.active) {
          setWorkstationMember(target);
          setPicRoleState(target.picRole);
          setPinUnlocked(true);
          setManualLock(false);
          showToast(`PIN diaktifkan. Masuk sebagai ${target.displayName} (${target.picRole}).`);
        } else {
          showToast('PIN berhasil diaktifkan.');
        }
      }
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${memberUid}/private/contact`);
      return { ok: false, error: 'Gagal menyimpan PIN ke Cloud.' };
    }
  };

  const verifyMemberPin: ClinicContextValue['verifyMemberPin'] = async (memberUid, pin) => {
    if (!user || !user.emailVerified) {
      return { ok: false, error: 'Silakan masuk terlebih dahulu dengan akun Google terverifikasi.' };
    }
    const trimmed = pin.trim();
    if (!trimmed) {
      return { ok: false, error: 'Masukkan PIN pribadi Anda.' };
    }
    try {
      let storedHash =
        memberUid === user.uid ? ownPinHash : memberContacts[memberUid]?.pinHash || '';
      if (!storedHash) {
        const snap = await getDoc(doc(db, 'users', memberUid, 'private', 'contact'));
        if (snap.exists()) {
          const c = snap.data();
          storedHash = typeof c.pinHash === 'string' ? c.pinHash : '';
        }
      }
      if (!storedHash) {
        return {
          ok: false,
          error: 'PIN belum diaktifkan. Gunakan form aktivasi PIN 4–16 karakter terlebih dahulu.',
        };
      }
      const match = await verifyPin(trimmed, storedHash);
      if (!match) {
        return {
          ok: false,
          error: 'PIN tidak sesuai. Periksa kembali atau minta Admin reset PIN Anda.',
        };
      }

      if (memberUid === user.uid) {
        setWorkstationMember(null);
        setPinUnlocked(true);
        setManualLock(false);
        setPicRoleState(isCloudAdmin ? 'PIC' : ownMember?.picRole || 'Doctor');
        showToast('PIN terverifikasi. Selamat bertugas!');
      } else {
        const target = clinicMembers.find((m) => m.uid === memberUid);
        if (!target || !target.active || target.approvalStatus !== 'approved') {
          return {
            ok: false,
            error: 'Akun tenaga kerja ini belum disetujui atau sedang dinonaktifkan.',
          };
        }
        setWorkstationMember(target);
        setPicRoleState(target.picRole);
        setPinUnlocked(true);
        setManualLock(false);
        showToast(`Masuk sebagai ${target.displayName} (${target.picRole}).`);
      }
      return { ok: true };
    } catch (err) {
      console.error('PIN verification failed:', err);
      return { ok: false, error: 'Gagal memverifikasi PIN di Cloud.' };
    }
  };

  const resetMemberPin = async (memberUid: string) => {
    if (!isCloudAdmin) {
      showToast('Hanya Admin Klinik yang dapat mereset PIN tenaga kerja.');
      return;
    }
    const target = clinicMembers.find((m) => m.uid === memberUid);
    try {
      const contactRef = doc(db, 'users', memberUid, 'private', 'contact');
      const snap = await getDoc(contactRef);
      if (snap.exists()) {
        await updateDoc(contactRef, {
          pinHash: '',
          pinConfigured: false,
          updatedAt: serverTimestamp(),
        });
      }
      setMemberContacts((prev) => ({
        ...prev,
        [memberUid]: {
          email: prev[memberUid]?.email || '',
          phone: prev[memberUid]?.phone || '',
          pinHash: '',
          pinConfigured: false,
        },
      }));
      if (memberUid === user?.uid) {
        setOwnPinHash('');
        setOwnPinConfigured(false);
      }
      showToast(
        `PIN ${target?.displayName || 'pegawai'} direset. Staf dapat membuat PIN baru saat masuk berikutnya.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${memberUid}/private/contact`);
    }
  };

  const switchBackToAdmin = useCallback(() => {
    if (!isCloudAdmin) return;
    setWorkstationMember(null);
    setPicRoleState('PIC');
    setManualLock(false);
    showToast('Kembali ke Mode Admin & PIC Klinik.');
  }, [isCloudAdmin, showToast]);

  const lockScreen = useCallback(() => {
    setManualLock(true);
    if (!isCloudAdmin) {
      setPinUnlocked(false);
    }
    setWorkstationMember(null);
    showToast('Layar portal dikunci. Silakan masuk dengan akun tenaga kerja atau Admin.');
  }, [isCloudAdmin, showToast]);

  const approveClinicMember = async (memberId: string, overrideRole?: PicRole) => {
    if (!isCloudAdmin) {
      showToast('Hanya Admin klinik yang dapat menyetujui pendaftaran pegawai.');
      return;
    }
    const target = clinicMembers.find((m) => m.id === memberId);
    if (!target) return;
    const isSelfAdmin = target.uid === user?.uid;
    const requestedPicRole = overrideRole || target.picRole;
    const nextPicRole: PicRole = isSelfAdmin
      ? 'PIC'
      : requestedPicRole === 'PIC'
        ? 'Doctor'
        : requestedPicRole;
    const nextRole: 'staff' | 'admin' = isSelfAdmin ? 'admin' : 'staff';
    try {
      await updateDoc(doc(db, 'clinicMembers', memberId), {
        picRole: nextPicRole,
        role: nextRole,
        active: true,
        approvalStatus: 'approved',
        updatedAt: serverTimestamp(),
      });
      showToast(`${target.displayName} disetujui dan langsung aktif.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `clinicMembers/${memberId}`);
    }
  };

  const rejectClinicMember = async (memberId: string) => {
    if (!isCloudAdmin) {
      showToast('Hanya Admin klinik yang dapat menolak pendaftaran pegawai.');
      return;
    }
    if (memberId === user?.uid) {
      showToast('Akun Admin utama tidak dapat ditolak.');
      return;
    }
    const target = clinicMembers.find((m) => m.id === memberId);
    if (!target) return;
    try {
      await updateDoc(doc(db, 'clinicMembers', memberId), {
        active: false,
        approvalStatus: 'rejected',
        updatedAt: serverTimestamp(),
      });
      showToast(`Akses ${target.displayName} ditolak / dinonaktifkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `clinicMembers/${memberId}`);
    }
  };

  const updateClinicMember: ClinicContextValue['updateClinicMember'] = async (memberId, payload) => {
    if (!isCloudAdmin) {
      showToast('Hanya Admin klinik yang dapat mengubah peran atau status anggota.');
      return;
    }
    const target = clinicMembers.find((m) => m.id === memberId);
    if (!target) return;
    const isSelfAdmin = target.uid === user?.uid;
    if (!isSelfAdmin && payload.picRole === 'PIC') {
      showToast('Akun Admin hanya 1 akun utama saja. Pegawai hanya dapat memakai peran tenaga kerja.');
      return;
    }
    const cleanCode =
      payload.staffCode.trim().replace(/[^a-zA-Z0-9_\-]/g, '').toUpperCase() || target.staffCode;
    const nextPicRole: PicRole = isSelfAdmin ? 'PIC' : payload.picRole;
    const nextRole: 'staff' | 'admin' = isSelfAdmin ? 'admin' : 'staff';
    const nextActive = isSelfAdmin ? true : payload.active;
    const nextApproval: MemberApprovalStatus = nextActive
      ? 'approved'
      : payload.approvalStatus ||
        (target.approvalStatus === 'pending' ? 'pending' : 'rejected');

    try {
      await updateDoc(doc(db, 'clinicMembers', memberId), {
        staffCode: cleanCode.slice(0, 32),
        displayName: payload.displayName.trim().slice(0, 120),
        picRole: nextPicRole,
        department: payload.department.trim().slice(0, 80),
        shiftLabel: payload.shiftLabel.trim().slice(0, 80),
        role: nextRole,
        active: nextActive,
        approvalStatus: nextApproval,
        updatedAt: serverTimestamp(),
      });
      showToast(`Profil ${payload.displayName.trim()} diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `clinicMembers/${memberId}`);
    }
  };

  const deleteClinicMember = async (memberId: string) => {
    if (!isCloudAdmin) return;
    if (memberId === user?.uid) {
      showToast('Akun Admin utama tidak dapat dihapus.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'clinicMembers', memberId));
      showToast('Akses anggota klinik dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `clinicMembers/${memberId}`);
    }
  };

  const saveModuleOverride: ClinicContextValue['saveModuleOverride'] = async (override) => {
    if (!user || !isCloudAdmin) return;
    const id = `mod_${override.moduleKey}`;
    const existing = moduleOverrides.find((m) => m.moduleKey === override.moduleKey);
    const roles = override.allowedRoles.length > 0 ? override.allowedRoles : (['PIC'] as PicRole[]);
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Pengaturan menu "${override.customLabel.trim()}" diperbarui untuk semua perangkat.`);
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `moduleOverrides/${id}`
      );
    }
  };

  const resetModuleOverrides = async () => {
    if (!user || !isCloudAdmin) return;
    try {
      const batch = writeBatch(db);
      moduleOverrides.forEach((m) => {
        batch.delete(doc(db, 'moduleOverrides', m.id));
      });
      await batch.commit();
      showToast('Susunan menu bawaan dikembalikan ke pengaturan awal klinik.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'moduleOverrides');
    }
  };

  const saveCustomMenu: ClinicContextValue['saveCustomMenu'] = async (menu) => {
    if (!user || !isCloudAdmin) return '';
    const existing = menu.id ? customMenus.find((m) => m.id === menu.id) : undefined;
    const id = existing
      ? existing.id
      : `${toSafeSlugId(menu.shortLabel || menu.title, 'menu')}_${Math.random().toString(36).slice(2, 5)}`;
    const safeUrl = menu.menuType === 'link' ? sanitizeExternalUrl(menu.externalUrl) || '' : '';
    const roles = menu.allowedRoles.length > 0 ? menu.allowedRoles : (['PIC'] as PicRole[]);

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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Menu custom "${menu.title.trim()}" tersinkron ke semua perangkat.`);
      return id;
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `customMenus/${id}`
      );
    }
  };

  const deleteCustomMenu = async (menuId: string) => {
    if (!user || !isCloudAdmin) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'customMenus', menuId));
      customMenuEntries
        .filter((e) => e.menuId === menuId)
        .forEach((e) => batch.delete(doc(db, 'customMenuEntries', e.id)));
      await batch.commit();
      showToast('Menu custom dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customMenus/${menuId}`);
    }
  };

  const saveCustomMenuEntry: ClinicContextValue['saveCustomMenuEntry'] = async (entry) => {
    if (!user || !isActiveMember) return;
    const existing = entry.id ? customMenuEntries.find((e) => e.id === entry.id) : undefined;
    const id = existing
      ? existing.id
      : `${toSafeSlugId(entry.title, 'cme')}_${Math.random().toString(36).slice(2, 5)}`;
    const updater = currentMember?.displayName || user.displayName || picRole;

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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Item "${entry.title.trim()}" tersimpan di Cloud.`);
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `customMenuEntries/${id}`
      );
    }
  };

  const toggleCustomMenuEntry = async (entryId: string, checked: boolean) => {
    if (!user || !isActiveMember) return;
    const updater = currentMember?.displayName || user.displayName || picRole;
    try {
      await updateDoc(doc(db, 'customMenuEntries', entryId), {
        checked,
        updatedBy: updater,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customMenuEntries/${entryId}`);
    }
  };

  const deleteCustomMenuEntry = async (entryId: string) => {
    if (!user || !isActiveMember) return;
    try {
      await deleteDoc(doc(db, 'customMenuEntries', entryId));
      showToast('Item dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customMenuEntries/${entryId}`);
    }
  };

  // Explicit Admin-triggered seed to unified shared Firestore workspace
  const seedCloudWorkspace = async () => {
    if (!user || !isCloudAdmin) return;
    const uid = user.uid;
    try {
      const metaRef = doc(db, 'clinicMeta', `${SHARED_WORKSPACE_ID}_seed`);
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists()) {
        setCloudSeeded(true);
        showToast('Data klinik terpadu sudah tersedia di Cloud.');
        return;
      }

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      SEED_PATIENTS.forEach((p) => {
        batch.set(doc(db, 'patients', p.id), {
          mrNumber: p.mrNumber,
          fullName: p.fullName,
          dob: p.dob || '',
          gender: p.gender,
          phone: p.phone || '',
          insurance: p.insurance,
          address: p.address || '',
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_REGISTRATIONS.forEach((r) => {
        batch.set(doc(db, 'registrations', r.id), {
          patientId: r.patientId,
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_EMR_NOTES.forEach((e) => {
        batch.set(doc(db, 'emrNotes', e.id), {
          patientId: e.patientId,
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_LAB_ORDERS.forEach((l) => {
        batch.set(doc(db, 'labOrders', l.id), {
          patientId: l.patientId,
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_PRESCRIPTIONS.forEach((rx) => {
        batch.set(doc(db, 'prescriptions', rx.id), {
          patientId: rx.patientId,
          mrNumber: rx.mrNumber,
          patientName: rx.patientName,
          doctorName: rx.doctorName,
          queueType: rx.queueType,
          items: rx.items,
          status: rx.status,
          visitDate: rx.visitDate,
          notes: rx.notes || '',
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_MEDICATIONS.forEach((m) => {
        batch.set(doc(db, 'medications', m.id), {
          code: m.code,
          name: m.name,
          category: m.category,
          unit: m.unit,
          stock: m.stock,
          minStock: m.minStock,
          price: m.price,
          depot: m.depot,
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_INVOICES.forEach((inv) => {
        batch.set(doc(db, 'invoices', inv.id), {
          patientId: inv.patientId,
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_CUSTOM_MENUS.forEach((m) => {
        batch.set(doc(db, 'customMenus', m.id), {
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      SEED_CUSTOM_MENU_ENTRIES.forEach((e) => {
        batch.set(doc(db, 'customMenuEntries', e.id), {
          menuId: e.menuId,
          title: e.title,
          detail: e.detail,
          tag: e.tag,
          checked: e.checked,
          updatedBy: e.updatedBy,
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      batch.set(metaRef, {
        seeded: true,
        workspaceId: SHARED_WORKSPACE_ID,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });

      await batch.commit();
      setCloudSeeded(true);
      showToast('Data awal klinik berhasil disimpan ke Cloud terpadu.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'clinicMeta');
    }
  };

  const ensurePatientDoc = (
    mrNumber: string,
    patientName: string,
    extra?: { gender?: 'Female' | 'Male' | 'Other'; insurance?: string; phone?: string }
  ): { patientId: string; isNew: boolean; patientObj: PatientRecord } => {
    const existing = patients.find(
      (p) =>
        p.mrNumber === mrNumber ||
        p.fullName.toLowerCase() === patientName.toLowerCase()
    );
    if (existing) {
      return { patientId: existing.id, isNew: false, patientObj: existing };
    }
    const cleanId = makeSharedDocId(
      `pat_${mrNumber.toLowerCase().replace(/[^a-z0-9]/g, '') || 'px'}`
    );
    const newPat: PatientRecord = {
      id: cleanId,
      mrNumber,
      fullName: patientName,
      gender: extra?.gender || 'Female',
      insurance: extra?.insurance || 'Self-Pay',
      phone: extra?.phone || '',
      dob: '',
      address: 'Gili Trawangan',
      workspaceId: SHARED_WORKSPACE_ID,
    };
    return { patientId: newPat.id, isNew: true, patientObj: newPat };
  };

  const addRegistration: ClinicContextValue['addRegistration'] = async (payload) => {
    if (!user || !isActiveMember) return;
    const queueNo =
      registrations.filter((r) => r.visitDate === payload.visitDate).length + 1;
    const { patientId, isNew, patientObj } = ensurePatientDoc(
      payload.mrNumber,
      payload.patientName,
      {
        gender: payload.gender,
        insurance: payload.insurance,
        phone: payload.phone,
      }
    );
    const regId = makeSharedDocId('reg');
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
          workspaceId: SHARED_WORKSPACE_ID,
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
        workspaceId: SHARED_WORKSPACE_ID,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });
      await batch.commit();
      showToast(`Pendaftaran ${payload.patientName} (#${queueNo}) tersimpan ke Cloud.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `registrations/${regId}`);
    }
  };

  const updateRegistrationStatus = async (id: string, status: VisitStatus) => {
    if (!user || !isActiveMember) return;
    const existing = registrations.find((r) => r.id === id);
    if (existing?.status === 'succeed' && !isAdminMode) {
      showToast('Kunjungan yang sudah selesai hanya dapat diubah oleh Admin.');
      return;
    }
    try {
      await updateDoc(doc(db, 'registrations', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(`Status kunjungan diperbarui menjadi ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `registrations/${id}`);
    }
  };

  const saveEmrNote: ClinicContextValue['saveEmrNote'] = async (note) => {
    if (!user || !isActiveMember) return;
    const { patientId, isNew, patientObj } = ensurePatientDoc(
      note.mrNumber,
      note.patientName
    );
    const existingNote = note.id ? emrNotes.find((e) => e.id === note.id) : undefined;
    // Non-admins cannot overwrite an already-signed note; create a new follow-up note instead
    const canUpdateExisting = Boolean(
      existingNote && (existingNote.status !== 'signed' || isAdminMode)
    );
    const noteId = canUpdateExisting ? existingNote!.id : makeSharedDocId('emr');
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      }
      if (canUpdateExisting) {
        batch.update(doc(db, 'emrNotes', noteId), {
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
          workspaceId: SHARED_WORKSPACE_ID,
          ownerId: uid,
          createdAt: ts,
          updatedAt: ts,
        });
      }
      await batch.commit();
      showToast(
        existingNote && !canUpdateExisting
          ? `Catatan lanjutan EMR untuk ${note.patientName} disimpan ke Cloud.`
          : `Rekam medis ${note.patientName} tersimpan ke Cloud.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `emrNotes/${noteId}`);
    }
  };

  const addLabOrder: ClinicContextValue['addLabOrder'] = async (order) => {
    if (!user || !isActiveMember) return;
    const { patientId, isNew, patientObj } = ensurePatientDoc(
      order.mrNumber,
      order.patientName
    );
    const orderId = makeSharedDocId('lab');
    const orderNo = `LAB-${new Date().getFullYear().toString().slice(-2)}12-${String(labOrders.length + 16).padStart(3, '0')}`;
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
          workspaceId: SHARED_WORKSPACE_ID,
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
        workspaceId: SHARED_WORKSPACE_ID,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });
      await batch.commit();
      showToast(`Order lab ${orderNo} untuk ${order.patientName} dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `labOrders/${orderId}`);
    }
  };

  const updateLabStatus = async (id: string, status: LabStatus, resultSummary?: string) => {
    if (!user || !isActiveMember) return;
    const existing = labOrders.find((l) => l.id === id);
    if (existing?.status === 'completed' && !isAdminMode) {
      showToast('Hasil lab yang sudah selesai hanya dapat diubah oleh Admin.');
      return;
    }
    try {
      await updateDoc(doc(db, 'labOrders', id), {
        status,
        resultSummary: resultSummary ?? '',
        updatedAt: serverTimestamp(),
      });
      showToast('Status pemeriksaan lab diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `labOrders/${id}`);
    }
  };

  const addPrescription: ClinicContextValue['addPrescription'] = async (rx) => {
    if (!user || !isActiveMember) return;
    const { patientId, isNew, patientObj } = ensurePatientDoc(rx.mrNumber, rx.patientName);
    const rxId = makeSharedDocId('rx');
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
          workspaceId: SHARED_WORKSPACE_ID,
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
        workspaceId: SHARED_WORKSPACE_ID,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });
      await batch.commit();
      showToast(`Resep untuk ${rx.patientName} masuk antrean farmasi.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `prescriptions/${rxId}`);
    }
  };

  const updatePrescriptionStatus = async (id: string, status: PrescriptionStatus) => {
    if (!user || !isActiveMember) return;
    const existing = prescriptions.find((p) => p.id === id);
    if (existing?.status === 'completed' && !isAdminMode) {
      showToast('Resep yang sudah selesai diserahkan hanya dapat diubah oleh Admin.');
      return;
    }
    try {
      await updateDoc(doc(db, 'prescriptions', id), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast('Status resep diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `prescriptions/${id}`);
    }
  };

  const adjustMedicationStock = async (id: string, delta: number) => {
    if (!user || !isActiveMember) return;
    const item = medications.find((m) => m.id === id);
    if (!item) return;
    const nextStock = Math.max(0, item.stock + delta);
    try {
      await updateDoc(doc(db, 'medications', id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
      showToast(`Stok ${item.name} diperbarui (${nextStock} ${item.unit}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `medications/${id}`);
    }
  };

  const addInvoice: ClinicContextValue['addInvoice'] = async (inv) => {
    if (!user || !isActiveMember) return;
    const { patientId, isNew, patientObj } = ensurePatientDoc(inv.mrNumber, inv.patientName);
    const invId = makeSharedDocId('inv');
    const invoiceNo = `INV-202612-${String(invoices.length + 10).padStart(2, '0')}`;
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
          workspaceId: SHARED_WORKSPACE_ID,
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
        workspaceId: SHARED_WORKSPACE_ID,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });
      await batch.commit();
      showToast(`Tagihan ${invoiceNo} untuk ${inv.patientName} dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invoices/${invId}`);
    }
  };

  const settleInvoice = async (
    id: string,
    paidAmount: number,
    method: PaymentMethod,
    status: InvoiceStatus
  ) => {
    if (!user || !isActiveMember) return;
    const existing = invoices.find((inv) => inv.id === id);
    if (existing?.status === 'paid_off' && !isAdminMode) {
      showToast('Invoice yang sudah lunas hanya dapat diubah oleh Admin.');
      return;
    }
    try {
      await updateDoc(doc(db, 'invoices', id), {
        paidAmount,
        paymentMethod: method,
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pembayaran berhasil diproses (${method}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invoices/${id}`);
    }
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
        signInRedirect,
        connectWorkspace,
        clearWorkspaceToken,
        signOut,
        seedCloudWorkspace,
        authHelpNotice,
        dismissAuthHelpNotice,
        clinicMembers,
        memberContacts,
        currentMember,
        ownMember,
        workstationMember,
        ownPinConfigured,
        pinUnlocked,
        memberLookupDone,
        needsOnboarding,
        isMemberPending,
        isMemberRejected,
        isMemberDisabled,
        isUnverifiedEmail,
        activeSessionEmail,
        isAdminMode,
        isScreenLocked,
        moduleOverrides,
        customMenus,
        customMenuEntries,
        lastExcelExportAt,
        exportAllToExcel,
        completeStaffOnboarding,
        updateOwnProfile,
        activateMemberPin,
        verifyMemberPin,
        resetMemberPin,
        switchBackToAdmin,
        lockScreen,
        approveClinicMember,
        rejectClinicMember,
        updateClinicMember,
        deleteClinicMember,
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
