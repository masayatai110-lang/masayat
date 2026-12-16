import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { isInAppWebView, isTopLevelWindow } from '../lib/firebase';
import { ADMIN_EMAIL, type ClinicMemberRecord, type PicRole } from '../types/clinic';
import { ClinicLogo } from './ClinicLogo';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ModalSheet } from './ModalSheet';

interface StaffAuthModalProps {
  open: boolean;
  onClose: () => void;
  asLockScreen?: boolean;
  initialTab?: 'staff' | 'admin';
}

const CLINICAL_ROLES: { value: Exclude<PicRole, 'PIC'>; label: string; defaultDept: string }[] = [
  { value: 'Doctor', label: 'Dokter (Medis & EMR)', defaultDept: 'Poli Umum & IGD' },
  { value: 'Nurse', label: 'Perawat (Triase & Tindakan)', defaultDept: 'IGD & Keperawatan' },
  { value: 'Pharmacist', label: 'Apoteker / Farmasi', defaultDept: 'Instalasi Farmasi' },
  { value: 'Cashier', label: 'Kasir & Admisi', defaultDept: 'Admisi & Kasir' },
  { value: 'Lab Analyst', label: 'Analis Laboratorium', defaultDept: 'Laboratorium Klinik' },
];

export function StaffAuthModal({
  open,
  onClose,
  asLockScreen = false,
  initialTab = 'staff',
}: StaffAuthModalProps) {
  const {
    authReady,
    user,
    isCloudAdmin,
    isAdminMode,
    isSigningIn,
    clinicMembers,
    memberContacts,
    currentMember,
    ownMember,
    ownPinConfigured,
    pinUnlocked,
    memberLookupDone,
    needsOnboarding,
    isMemberPending,
    isMemberRejected,
    isMemberDisabled,
    isUnverifiedEmail,
    activeSessionEmail,
    picRole,
    authHelpNotice,
    dismissAuthHelpNotice,
    completeStaffOnboarding,
    updateOwnProfile,
    activateMemberPin,
    verifyMemberPin,
    switchBackToAdmin,
    lockScreen,
    exportAllToExcel,
    signIn,
    signInRedirect,
    signOut,
  } = useClinic();

  const showRedirectOption = isTopLevelWindow() && !isInAppWebView();

  const [portalTab, setPortalTab] = useState<'staff' | 'admin'>(initialTab);
  const [staffAuthMode, setStaffAuthMode] = useState<'login' | 'register'>('login');
  const [emailFilter, setEmailFilter] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [showChangeOwnPin, setShowChangeOwnPin] = useState(false);

  // Onboarding & Profile state
  const [displayName, setDisplayName] = useState('');
  const [staffCode, setStaffCode] = useState('');
  const [selectedRole, setSelectedRole] = useState<Exclude<PicRole, 'PIC'>>('Doctor');
  const [department, setDepartment] = useState('Poli Umum & IGD');
  const [shiftLabel, setShiftLabel] = useState('Shift Pagi (07:00 - 15:00)');
  const [phone, setPhone] = useState('');
  const [onboardingPin, setOnboardingPin] = useState('');
  const [onboardingPinConfirm, setOnboardingPinConfirm] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setPortalTab(initialTab);
      setFormError(null);
      setPinInput('');
      setPinConfirm('');
      setShowProfileEditor(false);
      setShowChangeOwnPin(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (currentMember) {
      setDisplayName(currentMember.displayName);
      setStaffCode(currentMember.staffCode);
      setDepartment(currentMember.department);
      setShiftLabel(currentMember.shiftLabel);
    } else if (user) {
      setDisplayName((prev) => (prev.trim() ? prev : user.displayName || ''));
      const autoCode = `STF-${user.uid.slice(0, 4).toUpperCase()}`;
      setStaffCode((prev) => (prev.trim() ? prev : autoCode));
    }
  }, [currentMember, user]);

  const approvedMembers = useMemo(() => {
    const activeApproved = clinicMembers.filter(
      (m) => m.active && m.approvalStatus === 'approved'
    );
    if (isCloudAdmin) {
      return activeApproved;
    }
    return ownMember ? [ownMember] : [];
  }, [clinicMembers, isCloudAdmin, ownMember]);

  const filteredMembers = useMemo(() => {
    const q = emailFilter.trim().toLowerCase();
    if (!q) return approvedMembers;
    return approvedMembers.filter((m) => {
      const contactEmail = (memberContacts[m.uid]?.email || '').toLowerCase();
      return (
        contactEmail.includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.staffCode.toLowerCase().includes(q) ||
        m.picRole.toLowerCase().includes(q)
      );
    });
  }, [approvedMembers, emailFilter, memberContacts]);

  const selectedMember: ClinicMemberRecord | null = useMemo(() => {
    if (!isCloudAdmin) {
      return ownMember;
    }
    const found = approvedMembers.find((m) => m.uid === selectedUid);
    if (found) return found;
    return currentMember || approvedMembers[0] || null;
  }, [isCloudAdmin, ownMember, approvedMembers, selectedUid, currentMember]);

  useEffect(() => {
    if (selectedMember && selectedMember.uid !== selectedUid) {
      setSelectedUid(selectedMember.uid);
    }
  }, [selectedMember, selectedUid]);

  const selectedContact = selectedMember ? memberContacts[selectedMember.uid] : undefined;
  const selectedEmail =
    selectedContact?.email ||
    (selectedMember?.uid === user?.uid ? user?.email || '' : '') ||
    `${selectedMember?.staffCode?.toLowerCase() || 'staf'}@giliclinic.id`;
  const selectedPinConfigured = selectedMember
    ? selectedMember.uid === user?.uid
      ? ownPinConfigured
      : Boolean(selectedContact?.pinConfigured && selectedContact?.pinHash)
    : false;

  const isCheckingProfile = Boolean(
    !authReady || (user && user.emailVerified && !isCloudAdmin && !memberLookupDone)
  );

  const handleSelectQuickMember = (m: ClinicMemberRecord) => {
    setSelectedUid(m.uid);
    const email = memberContacts[m.uid]?.email || '';
    if (email) {
      setEmailFilter(email);
    }
    setPinInput('');
    setPinConfirm('');
    setFormError(null);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;
    setFormError(null);

    if (!selectedPinConfigured || showChangeOwnPin) {
      if (pinInput.trim().length < 4 || pinInput.trim().length > 16) {
        setFormError('PIN pribadi wajib 4–16 karakter.');
        return;
      }
      if (pinInput.trim() !== pinConfirm.trim()) {
        setFormError('Konfirmasi PIN baru tidak sama.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await activateMemberPin(selectedMember.uid, pinInput);
        if (!res.ok) {
          setFormError(res.error || 'Gagal mengaktifkan PIN.');
          return;
        }
        setPinInput('');
        setPinConfirm('');
        setShowChangeOwnPin(false);
        if (!asLockScreen) onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyMemberPin(selectedMember.uid, pinInput);
      if (!res.ok) {
        setFormError(res.error || 'PIN tidak valid.');
        return;
      }
      setPinInput('');
      if (!asLockScreen) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanPin = onboardingPin.trim();
    if (cleanPin.length < 4 || cleanPin.length > 16) {
      setFormError('Buat PIN pribadi 4–16 karakter untuk keamanan perangkat.');
      return;
    }
    if (cleanPin !== onboardingPinConfirm.trim()) {
      setFormError('Konfirmasi PIN pribadi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await completeStaffOnboarding({
        staffCode,
        displayName,
        picRole: selectedRole,
        department,
        shiftLabel,
        phone,
        pin: cleanPin,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal mengaktifkan profil.');
        return;
      }
      if (!asLockScreen) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await updateOwnProfile({
        displayName,
        department,
        shiftLabel,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal memperbarui profil.');
        return;
      }
      setShowProfileEditor(false);
      if (!asLockScreen) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const renderPinAndQuickPickBlock = () => {
    if (!selectedMember) return null;
    const isCreatingPin = !selectedPinConfigured || showChangeOwnPin;

    return (
      <form onSubmit={handlePinSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Alamat Email Tenaga Kerja (Wajib)
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={isCloudAdmin ? emailFilter : selectedEmail}
              readOnly={!isCloudAdmin}
              onChange={(e) => {
                if (isCloudAdmin) {
                  setEmailFilter(e.target.value);
                  setFormError(null);
                }
              }}
              placeholder={selectedEmail || 'nama@giliclinic.id'}
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-medium text-slate-500">
              Pilih cepat akun email terdaftar:
            </span>
            {isCloudAdmin && emailFilter && (
              <button
                type="button"
                onClick={() => setEmailFilter('')}
                className="text-[11px] font-medium text-sky-700 hover:underline"
              >
                Tampilkan semua
              </button>
            )}
          </div>
          <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filteredMembers.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-500 text-center">
                Tidak ada akun terdaftar yang cocok dengan &ldquo;{emailFilter}&rdquo;.
              </div>
            ) : (
              filteredMembers.map((m) => {
                const isSelected = m.uid === selectedMember.uid;
                const emailLabel =
                  memberContacts[m.uid]?.email ||
                  (m.uid === user?.uid ? user?.email || '' : '') ||
                  `${m.staffCode.toLowerCase()}@giliclinic.id`;
                return (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => handleSelectQuickMember(m)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-sky-50/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 truncate text-xs">
                      <span
                        className={
                          isSelected
                            ? 'font-semibold text-sky-800'
                            : 'font-medium text-slate-800'
                        }
                      >
                        {m.displayName}
                      </span>
                      <span className="text-slate-400"> · {m.picRole}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 truncate max-w-[165px] shrink-0">
                      {emailLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Staff Summary Card */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3 space-y-1">
          <div className="text-xs text-slate-800 leading-snug">
            <span className="font-semibold text-slate-900">{selectedMember.displayName}</span>
            <span className="text-slate-500">
              {' '}
              · {selectedMember.staffCode} · {selectedMember.department}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-slate-600">Status PIN: </span>
            {isCreatingPin ? (
              <span className="font-medium text-amber-700">
                Aktivasi pertama — buat PIN 4–16 karakter
              </span>
            ) : (
              <span className="font-medium text-emerald-700">
                PIN sudah aktif — masukkan PIN pribadi Anda
              </span>
            )}
          </div>
        </div>

        {isCreatingPin ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Buat PIN Pribadi Baru (4–16 karakter)
              </label>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Contoh: 123456"
                required
                minLength={4}
                maxLength={16}
                autoComplete="new-password"
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Konfirmasi PIN Baru
              </label>
              <input
                type="password"
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value)}
                placeholder="Ketik ulang PIN baru"
                required
                minLength={4}
                maxLength={16}
                autoComplete="new-password"
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              PIN Pribadi Tenaga Kerja (4–16 karakter)
            </label>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Masukkan PIN Anda"
              required
              minLength={4}
              maxLength={16}
              autoComplete="current-password"
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-sky-600"
            />
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-600 rounded-xl hover:bg-sky-700 disabled:opacity-60 transition-colors"
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>
              {submitting
                ? 'Memverifikasi...'
                : isCreatingPin
                  ? 'Aktifkan PIN & Masuk'
                  : 'Masuk ke Dashboard'}
            </span>
          </button>
          {showChangeOwnPin && (
            <button
              type="button"
              onClick={() => {
                setShowChangeOwnPin(false);
                setPinInput('');
                setPinConfirm('');
              }}
              className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50"
            >
              Batal
            </button>
          )}
        </div>
      </form>
    );
  };

  const renderStaffTab = () => {
    if (isCheckingProfile) {
      return (
        <div className="py-10 text-center space-y-2">
          <Cloud className="w-7 h-7 text-sky-600 mx-auto animate-pulse" />
          <div className="text-sm font-medium text-slate-800">
            Menghubungkan ke data klinik terpadu...
          </div>
          <p className="text-xs text-slate-500">
            Memeriksa akun Google & sinkronisasi Cloud Firestore
          </p>
        </div>
      );
    }

    if (!user) {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setStaffAuthMode('login');
                setFormError(null);
              }}
              className={`min-h-[38px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                staffAuthMode === 'login'
                  ? 'bg-sky-50 text-sky-800 border-sky-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Masuk Tenaga Kerja
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffAuthMode('register');
                setFormError(null);
              }}
              className={`min-h-[38px] px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                staffAuthMode === 'register'
                  ? 'bg-sky-50 text-sky-800 border-sky-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          {staffAuthMode === 'login' ? (
            <div className="space-y-4">
              <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <Smartphone className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>Masuk Tenaga Kerja (Sudah Terdaftar)</span>
                </div>
                <p className="leading-relaxed">
                  Masuk dengan email Google Anda yang sudah disetujui Admin Klinik, lalu buka dashboard dengan PIN pribadi (4–16 karakter) dari perangkat mana saja.
                </p>
              </div>

              <GoogleSignInButton
                onClick={() => {
                  void signIn();
                }}
                disabled={isSigningIn}
                label={isSigningIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Email Google Tenaga Kerja'}
                className="w-full"
              />

              {showRedirectOption && (
                <button
                  type="button"
                  onClick={() => {
                    void signInRedirect();
                  }}
                  disabled={isSigningIn}
                  className="w-full min-h-[38px] px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50/70 border border-sky-200 rounded-xl hover:bg-sky-100 disabled:opacity-60 transition-colors"
                >
                  Login Mode Redirect (Jika Pop-up Diblokir di Safari / Vercel)
                </button>
              )}

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setStaffAuthMode('register')}
                  className="text-xs font-medium text-sky-700 hover:underline"
                >
                  Belum punya akun? Daftar sebagai Dokter, Perawat, Farmasi, Kasir, atau Lab →
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-xl space-y-1 text-xs text-slate-700">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <UserPlus className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>Pendaftaran Tenaga Kerja Klinik Baru</span>
                </div>
                <p className="leading-relaxed">
                  Pilih peran profesi Anda (Dokter, Perawat, Farmasi, Kasir, atau Analis Lab), lengkapi data, lalu verifikasi email Google untuk dikirim ke Admin Klinik.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Profesi Tenaga Kerja *
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => {
                      const next = e.target.value as Exclude<PicRole, 'PIC'>;
                      setSelectedRole(next);
                      const found = CLINICAL_ROLES.find((r) => r.value === next);
                      if (found) setDepartment(found.defaultDept);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  >
                    {CLINICAL_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: apt. Rina Sari"
                    maxLength={120}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit / Bagian
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    maxLength={80}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Buat PIN (4–16 karakter)
                  </label>
                  <input
                    type="password"
                    value={onboardingPin}
                    onChange={(e) => {
                      setOnboardingPin(e.target.value);
                      setOnboardingPinConfirm(e.target.value);
                    }}
                    placeholder="Contoh: 123456"
                    maxLength={16}
                    autoComplete="new-password"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <GoogleSignInButton
                onClick={() => {
                  void signIn();
                }}
                disabled={isSigningIn}
                label={isSigningIn ? 'Menghubungkan Google...' : 'Daftar & Verifikasi Email Google'}
                className="w-full"
              />

              {showRedirectOption && (
                <button
                  type="button"
                  onClick={() => {
                    void signInRedirect();
                  }}
                  disabled={isSigningIn}
                  className="w-full min-h-[38px] px-3 py-2 text-xs font-medium text-sky-700 bg-sky-50/70 border border-sky-200 rounded-xl hover:bg-sky-100 disabled:opacity-60 transition-colors"
                >
                  Daftar via Mode Redirect (Safari / Vercel)
                </button>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 text-center leading-relaxed">
            Khusus Admin hanya 1 akun utama. Seluruh data pasien, EMR, lab, farmasi, dan kasir dari semua perangkat tersinkron ke Cloud klinik.
          </p>
        </div>
      );
    }

    if (isUnverifiedEmail) {
      return (
        <div className="space-y-4">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Email Belum Terverifikasi</span>
            </div>
            <p>
              Akun <span className="font-mono">{user.email}</span> belum terverifikasi. Gunakan akun Google dengan email terverifikasi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            <span>Ganti Akun Google</span>
          </button>
        </div>
      );
    }

    if (isMemberPending && ownMember) {
      return (
        <div className="space-y-4">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <Clock className="w-4 h-4 shrink-0 text-amber-700" />
              <span>Pendaftaran Menunggu Persetujuan Admin</span>
            </div>
            <p className="leading-relaxed">
              Terima kasih, pendaftaran Anda telah diterima dan sedang menunggu persetujuan Admin Klinik ({ADMIN_EMAIL}).
              Dashboard akan terbuka otomatis setelah Admin menyetujui akun Anda.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Email Google</span>
              <span className="font-mono text-slate-900 truncate">{user.email}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nama Lengkap</span>
              <span className="font-medium text-slate-900">{ownMember.displayName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Kode & Peran</span>
              <span className="font-mono text-slate-900">
                {ownMember.staffCode} · {ownMember.picRole}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar / Ganti Akun Google</span>
          </button>
        </div>
      );
    }

    if (isMemberRejected || isMemberDisabled) {
      return (
        <div className="space-y-4">
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>
                {isMemberRejected ? 'Pendaftaran Akun Tidak Disetujui' : 'Akses Akun Dinonaktifkan'}
              </span>
            </div>
            <p>
              Akun <span className="font-mono">{user.email}</span> saat ini belum diizinkan mengakses data klinik. Hubungi Admin ({ADMIN_EMAIL}) untuk mengaktifkan kembali.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar & Ganti Akun</span>
          </button>
        </div>
      );
    }

    if (needsOnboarding) {
      return (
        <form onSubmit={handleOnboardingSubmit} className="space-y-3">
          <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-950 space-y-1">
            <div className="flex items-center gap-2 font-semibold">
              <UserPlus className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Pendaftaran Mandiri Tenaga Kerja</span>
            </div>
            <p>
              Email <span className="font-mono font-medium">{user.email}</span> terverifikasi.
              Lengkapi data tugas & buat PIN pribadi agar Admin dapat menyetujui akses Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap & Gelar *
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Contoh: dr. Arya Wijaya"
                required
                maxLength={120}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Peran Tugas Klinik *
              </label>
              <select
                value={selectedRole}
                onChange={(e) => {
                  const next = e.target.value as Exclude<PicRole, 'PIC'>;
                  setSelectedRole(next);
                  const found = CLINICAL_ROLES.find((r) => r.value === next);
                  if (found) setDepartment(found.defaultDept);
                }}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              >
                {CLINICAL_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kode Staf *</label>
              <input
                type="text"
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value)}
                placeholder="DOC-01"
                required
                minLength={2}
                maxLength={32}
                className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shift *</label>
              <input
                type="text"
                value={shiftLabel}
                onChange={(e) => setShiftLabel(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              No. WhatsApp / Telepon (Opsional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+62 812..."
              maxLength={32}
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Buat PIN Pribadi (4–16 karakter) *
              </label>
              <input
                type="password"
                value={onboardingPin}
                onChange={(e) => setOnboardingPin(e.target.value)}
                placeholder="Contoh: 123456"
                required
                minLength={4}
                maxLength={16}
                autoComplete="new-password"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Konfirmasi PIN *
              </label>
              <input
                type="password"
                value={onboardingPinConfirm}
                onChange={(e) => setOnboardingPinConfirm(e.target.value)}
                placeholder="Ketik ulang PIN"
                required
                minLength={4}
                maxLength={16}
                autoComplete="new-password"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={() => void signOut()}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Ganti Email
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Mengirim Pendaftaran...' : 'Daftar & Ajukan Persetujuan Admin'}</span>
            </button>
          </div>
        </form>
      );
    }

    // Active member or Admin workstation switching
    const shouldShowPinLoginDirectly =
      isCloudAdmin || asLockScreen || !pinUnlocked || showChangeOwnPin;

    return (
      <div className="space-y-4">
        {shouldShowPinLoginDirectly && !showProfileEditor ? (
          renderPinAndQuickPickBlock()
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-2 font-semibold">
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Sesi Tenaga Kerja Terpadu Aktif</span>
              </div>
              <div className="font-mono text-[11px] text-emerald-800 truncate">
                {activeSessionEmail} · {currentMember?.staffCode || 'STF'} · Peran: {picRole}
              </div>
            </div>

            {currentMember && (
              <form onSubmit={handleProfileUpdate} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Tampilan
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    maxLength={120}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      required
                      maxLength={80}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
                    <input
                      type="text"
                      value={shiftLabel}
                      onChange={(e) => setShiftLabel(e.target.value)}
                      required
                      maxLength={80}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Footer Utility Actions for signed-in users */}
        <div className="pt-3 border-t border-slate-200 space-y-2">
          {!asLockScreen && currentMember && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowProfileEditor((prev) => !prev)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                {showProfileEditor ? 'Kembali ke Daftar PIN' : 'Edit Profil Saya'}
              </button>
              {!isCloudAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileEditor(false);
                    setShowChangeOwnPin(true);
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Ubah PIN Pribadi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    lockScreen();
                    onClose();
                  }}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Kunci Layar</span>
                </button>
              )}
            </div>
          )}

          {!asLockScreen && (
            <button
              type="button"
              onClick={() => {
                exportAllToExcel();
              }}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Rekap Excel (.xlsx)</span>
            </button>
          )}

          {isCloudAdmin && (
            <button
              type="button"
              onClick={async () => {
                setStaffAuthMode('register');
                await signOut();
              }}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
            >
              <UserPlus className="w-4 h-4" />
              <span>Daftar Tenaga Kerja Baru (Dokter, Farmasi, dll.)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void signOut();
              if (!asLockScreen) onClose();
            }}
            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Akun Google ({user.email})</span>
          </button>
        </div>
      </div>
    );
  };

  const renderAdminTab = () => {
    if (isCloudAdmin) {
      return (
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Akun Admin Tunggal Aktif (1 Akun)</span>
            </div>
            <p className="leading-relaxed">
              Login Admin hanya menggunakan 1 akun utama (<span className="font-mono font-medium">{ADMIN_EMAIL}</span>) dengan izin penuh menyetujui pendaftaran tenaga kerja, mereset PIN staf, serta mengatur menu custom lintas perangkat.
            </p>
          </div>

          {(!isAdminMode || asLockScreen) && (
            <button
              type="button"
              onClick={() => {
                switchBackToAdmin();
                if (!asLockScreen) onClose();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Masuk ke Mode Admin &amp; PIC Klinik</span>
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                exportAllToExcel();
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Ekspor Semua Data (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void signOut();
                if (!asLockScreen) onClose();
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Google Admin</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
            <span>Login Admin Klinik (Hanya 1 Akun)</span>
          </div>
          <p className="leading-relaxed">
            Akses Admin hanya tersedia untuk 1 akun tunggal (<span className="font-mono font-medium text-slate-900">{ADMIN_EMAIL}</span>) guna menyetujui pendaftaran tenaga kerja, mereset PIN staf, mengatur menu custom, dan ekspor laporan. Pendaftaran Admin baru tidak tersedia; dokter, perawat, farmasi, kasir, dan analis lab menggunakan tab <strong>Login Tenaga Kerja</strong>.
          </p>
        </div>

        {user ? (
          <div className="space-y-2.5">
            <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              Saat ini perangkat terhubung sebagai tenaga kerja (<span className="font-mono">{user.email}</span>). Hanya akun Admin tunggal (<span className="font-mono">{ADMIN_EMAIL}</span>) yang dapat masuk di tab ini.
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                await signIn();
              }}
              disabled={isSigningIn}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Ganti ke Akun Google Admin</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <GoogleSignInButton
              onClick={() => {
                void signIn();
              }}
              disabled={isSigningIn}
              label={isSigningIn ? 'Menghubungkan Admin...' : 'Masuk dengan Email Google Admin'}
              className="w-full"
            />
            {showRedirectOption && (
              <button
                type="button"
                onClick={() => {
                  void signInRedirect();
                }}
                disabled={isSigningIn}
                className="w-full min-h-[38px] px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-60 transition-colors"
              >
                Masuk Admin Mode Redirect (Safari / Vercel)
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const portalBody = (
    <div className="space-y-4">
      {/* Segmented Tabs matching Gili Emergency Portal */}
      <div
        role="tablist"
        aria-label="Mode Login Portal Klinik"
        className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'staff'}
          onClick={() => {
            setPortalTab('staff');
            setFormError(null);
          }}
          className={`min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all ${
            portalTab === 'staff'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-4 h-4 shrink-0" />
          <span>Login Tenaga Kerja</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'admin'}
          onClick={() => {
            setPortalTab('admin');
            setFormError(null);
          }}
          className={`min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all ${
            portalTab === 'admin'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Login Email Admin</span>
        </button>
      </div>

      {authHelpNotice && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold">{authHelpNotice.title}</span>
            <button
              type="button"
              onClick={dismissAuthHelpNotice}
              className="text-[11px] font-medium underline shrink-0"
            >
              Tutup
            </button>
          </div>
          <p className="leading-relaxed">{authHelpNotice.message}</p>
          {(authHelpNotice.code || authHelpNotice.currentHost) && (
            <div className="px-2.5 py-1.5 bg-amber-100/70 border border-amber-200 rounded-lg font-mono text-[11px] text-amber-950 break-all">
              Kode: {authHelpNotice.code || '-'}
              {authHelpNotice.currentHost ? ` · Domain: ${authHelpNotice.currentHost}` : ''}
            </div>
          )}
          {authHelpNotice.canOfferRedirect && (
            <button
              type="button"
              onClick={() => {
                void signInRedirect();
              }}
              disabled={isSigningIn}
              className="w-full min-h-[38px] px-3 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-60 transition-colors"
            >
              {isSigningIn ? 'Mengalihkan ke Google...' : 'Login Mode Redirect (Safari / Vercel)'}
            </button>
          )}
          <p className="text-[11px] text-amber-800">
            Safari iPhone / Vercel: pastikan domain aktif sudah terdaftar di Firebase Authorized Domains dan buka di browser Safari/Chrome reguler.
          </p>
        </div>
      )}

      {formError && (
        <div className="px-3.5 py-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
          {formError}
        </div>
      )}

      {portalTab === 'staff' ? renderStaffTab() : renderAdminTab()}
    </div>
  );

  if (asLockScreen) {
    return (
      <div className="min-h-viewport bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
            <ClinicLogo className="w-10 h-10 shrink-0" />
            <div>
              <h1 className="font-display text-base font-bold text-slate-900">
                Gili Emergency Medical Clinic
              </h1>
              <p className="text-xs text-slate-500">
                Portal Login Email Tenaga Kerja &amp; Admin Klinik
              </p>
            </div>
          </div>
          {portalBody}
        </div>
      </div>
    );
  }

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Gili Emergency Medical Clinic"
      subtitle="Portal Login Email Tenaga Kerja & Admin Klinik"
      maxWidthClass="max-w-md"
    >
      {portalBody}
    </ModalSheet>
  );
}
