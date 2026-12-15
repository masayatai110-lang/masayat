export const ADMIN_EMAIL = 'masayatai110@gmail.com';
export const SHARED_WORKSPACE_ID = 'gili_clinic_main';

export type BuiltinModuleKey =
  | 'overview'
  | 'registration'
  | 'emr'
  | 'laboratory'
  | 'pharmacy'
  | 'cashier'
  | 'sheets'
  | 'admin';

export type ModuleKey = BuiltinModuleKey | `custom:${string}`;

export type PicRole = 'PIC' | 'Doctor' | 'Nurse' | 'Pharmacist' | 'Cashier' | 'Lab Analyst';

export type CustomMenuType = 'checklist' | 'board' | 'link';
export type CustomMenuIconKey =
  | 'FileText'
  | 'ClipboardCheck'
  | 'CalendarClock'
  | 'Link2'
  | 'Building2'
  | 'ShieldCheck'
  | 'HeartPulse'
  | 'BookOpen'
  | 'FolderKanban'
  | 'Bell';

export type MemberApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ClinicMemberRecord {
  id: string;
  uid: string;
  staffCode: string;
  displayName: string;
  picRole: PicRole;
  department: string;
  shiftLabel: string;
  role: 'staff' | 'admin';
  active: boolean;
  approvalStatus: MemberApprovalStatus;
  workspaceId: string;
}

export interface StaffMemberRecord {
  id: string;
  staffCode: string;
  email: string;
  fullName: string;
  picRole: PicRole;
  department: string;
  shiftLabel: string;
  pinHash: string;
  pinConfigured: boolean;
  active: boolean;
  ownerId?: string;
}

export interface ModuleOverrideRecord {
  id: string;
  moduleKey: 'registration' | 'emr' | 'laboratory' | 'pharmacy' | 'cashier' | 'sheets';
  customLabel: string;
  customDesc: string;
  allowedRoles: PicRole[];
  enabled: boolean;
  workspaceId?: string;
  ownerId?: string;
}

export interface CustomMenuRecord {
  id: string;
  title: string;
  shortLabel: string;
  description: string;
  icon: CustomMenuIconKey;
  menuType: CustomMenuType;
  allowedRoles: PicRole[];
  externalUrl: string;
  contentSummary: string;
  enabled: boolean;
  sortOrder: number;
  workspaceId?: string;
  ownerId?: string;
}

export interface CustomMenuEntryRecord {
  id: string;
  menuId: string;
  title: string;
  detail: string;
  tag: string;
  checked: boolean;
  updatedBy: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface ClinicSettingsRecord {
  adminEmail: string;
  adminPinHash: string;
  adminPinConfigured: boolean;
  requireStaffLoginOnStart: boolean;
  ownerId?: string;
}

export type VisitStatus = 'pending' | 'confirmed' | 'waiting' | 'engaged' | 'succeed';

export type RegistrationUnit =
  | 'outpatient'
  | 'outpatient_lab'
  | 'assistme'
  | 'emergency'
  | 'inpatient'
  | 'maternity'
  | 'healthy_visit'
  | 'promotive'
  | 'group_activities'
  | 'initial_queue'
  | 'queue_screening';

export type InvoiceCategory = 'payment' | 'debt' | 'booking_fee' | 'deposit';
export type PaymentMethod = 'Unpaid' | 'Cash' | 'QRIS' | 'Card' | 'Transfer' | 'Insurance';
export type InvoiceStatus = 'unpaid' | 'partial' | 'paid_off';

export type PrescriptionQueueType = 'today' | 'inpatient' | 'compounded';
export type PrescriptionStatus = 'incomplete' | 'dispensing' | 'completed';

export type LabSource = 'Outpatient' | 'Emergency Room' | 'Inpatient';
export type LabStatus = 'pending' | 'in_progress' | 'completed';

export interface PatientRecord {
  id: string;
  mrNumber: string;
  fullName: string;
  dob?: string;
  gender: 'Female' | 'Male' | 'Other';
  phone?: string;
  insurance: string;
  address?: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface RegistrationRecord {
  id: string;
  patientId: string;
  mrNumber: string;
  patientName: string;
  unit: RegistrationUnit;
  clinic: string;
  queueNo: number;
  visitDate: string;
  arrivalTime: string;
  doctorName: string;
  paymentMethod: string;
  status: VisitStatus;
  notes?: string;
  createdDateLabel?: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface EmrNoteRecord {
  id: string;
  patientId: string;
  mrNumber: string;
  patientName: string;
  doctorName: string;
  visitDate: string;
  chiefComplaint: string;
  vitalBp?: string;
  vitalHr?: string;
  vitalTemp?: string;
  vitalSpo2?: string;
  diagnosis: string;
  procedures: string[];
  medications: string[];
  clinicalNotes?: string;
  status: 'draft' | 'signed';
  workspaceId?: string;
  ownerId?: string;
}

export interface LabOrderRecord {
  id: string;
  patientId: string;
  mrNumber: string;
  patientName: string;
  orderNo: string;
  orderTime: string;
  visitDate: string;
  labType: string;
  source: LabSource;
  referringDoctor: string;
  status: LabStatus;
  resultSummary?: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface PrescriptionRecord {
  id: string;
  patientId: string;
  mrNumber: string;
  patientName: string;
  doctorName: string;
  queueType: PrescriptionQueueType;
  items: string[];
  status: PrescriptionStatus;
  visitDate: string;
  notes?: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface MedicationRecord {
  id: string;
  code: string;
  name: string;
  category: 'medication' | 'consumable' | 'compounded';
  unit: string;
  stock: number;
  minStock: number;
  price: number;
  depot: string;
  workspaceId?: string;
  ownerId?: string;
}

export interface InvoiceRecord {
  id: string;
  patientId: string;
  invoiceNo: string;
  mrNumber: string;
  patientName: string;
  doctorName: string;
  category: InvoiceCategory;
  visitDate: string;
  procedures: string[];
  medications: string[];
  totalAmount: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  workspaceId?: string;
  ownerId?: string;
}
