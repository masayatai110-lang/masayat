import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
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
  SEED_EMR_NOTES,
  SEED_INVOICES,
  SEED_LAB_ORDERS,
  SEED_MEDICATIONS,
  SEED_PATIENTS,
  SEED_PRESCRIPTIONS,
  SEED_REGISTRATIONS,
} from '../data/seedClinicData';
import type {
  EmrNoteRecord,
  InvoiceRecord,
  InvoiceStatus,
  LabOrderRecord,
  LabStatus,
  MedicationRecord,
  PatientRecord,
  PaymentMethod,
  PicRole,
  PrescriptionRecord,
  PrescriptionStatus,
  RegistrationRecord,
  VisitStatus,
} from '../types/clinic';

interface ClinicContextValue {
  authReady: boolean;
  user: User | null;
  workspaceToken: string | null;
  isCloudMode: boolean;
  isSigningIn: boolean;
  cloudSeeded: boolean;
  picRole: PicRole;
  setPicRole: (role: PicRole) => void;
  signIn: () => Promise<void>;
  connectWorkspace: () => Promise<string | null>;
  clearWorkspaceToken: () => void;
  signOut: () => Promise<void>;
  seedCloudWorkspace: () => Promise<void>;
  authHelpNotice: AuthErrorGuidance | null;
  dismissAuthHelpNotice: () => void;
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

  const isCloudMode = Boolean(authReady && user);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Save local workspace when offline / preview mode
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
          })
        );
      } catch {
        // ignore quota
      }
    }
  }, [isCloudMode, patients, registrations, emrNotes, labOrders, prescriptions, medications, invoices]);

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

  // Ensure staff profile & check cloud seed sentinel when signed in
  useEffect(() => {
    if (!authReady || !user) return;

    const uid = user.uid;
    const ensureProfile = async () => {
      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid,
            displayName: user.displayName || 'Clinic Staff',
            picRole: 'PIC',
            branch: 'Gili Emergency Medical Clinic (Gili Trawangan)',
            role: 'staff',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
            ownerId: uid,
            email: user.email || 'staff@giliclinic.id',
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
        console.error('Profile sync notice:', err);
      }
    };
    void ensureProfile();
  }, [authReady, user]);

  // Real-time Firestore listeners (strictly gated on authReady && user, bounded limit(50))
  useEffect(() => {
    if (!authReady || !user) {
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

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, cloudSeeded]);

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
    setPatients(SEED_PATIENTS);
    setRegistrations(SEED_REGISTRATIONS);
    setEmrNotes(SEED_EMR_NOTES);
    setLabOrders(SEED_LAB_ORDERS);
    setPrescriptions(SEED_PRESCRIPTIONS);
    setMedications(SEED_MEDICATIONS);
    setInvoices(SEED_INVOICES);
    showToast('Keluar dari akun cloud. Kembali ke mode demo lokal.');
  };

  const setPicRole = (role: PicRole) => {
    setPicRoleState(role);
    if (isCloudMode && user) {
      updateDoc(doc(db, 'users', user.uid), {
        picRole: role,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`));
    }
    showToast(`Peran aktif diubah ke ${role}`);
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

      batch.set(metaRef, {
        seeded: true,
        ownerId: uid,
        createdAt: ts,
        updatedAt: ts,
      });

      await batch.commit();
      setCloudSeeded(true);
      showToast('Data awal klinik berhasil disimpan ke Firestore.');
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
      id: user ? `${user.uid}_${cleanId}` : cleanId,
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
        isSigningIn,
        cloudSeeded,
        picRole,
        setPicRole,
        signIn,
        connectWorkspace,
        clearWorkspaceToken,
        signOut,
        seedCloudWorkspace,
        authHelpNotice,
        dismissAuthHelpNotice,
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
