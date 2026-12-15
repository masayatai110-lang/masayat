import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { ADMIN_EMAIL } from '../types/clinic';
import { normalizeEmail } from '../utils/authCrypto';
import { ClinicLogo } from './ClinicLogo';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ModalSheet } from './ModalSheet';

interface StaffAuthModalProps {
  open: boolean;
  onClose: () => void;
  asLockScreen?: boolean;
  initialTab?: 'staff' | 'admin';
}

export function StaffAuthModal({
  open,
  onClose,
  asLockScreen = false,
  initialTab = 'staff',
}: StaffAuthModalProps) {
  const {
    staffMembers,
    activeStaff,
    activeSessionEmail,
    isAdminMode,
    isCloudAdmin,
    isSigningIn,
    user,
    clinicSettings,
    loginStaff,
    setupStaffPinAndLogin,
    logoutStaff,
    loginLocalAdmin,
    setupLocalAdminPin,
    logoutLocalAdmin,
    exportAllToExcel,
    signIn,
    signOut,
  } = useClinic();

  const activeList = useMemo(() => staffMembers.filter((s) => s.active), [staffMembers]);
  const expectedAdminEmail = normalizeEmail(clinicSettings.adminEmail || ADMIN_EMAIL);

  const [tab, setTab] = useState<'staff' | 'admin'>(initialTab);
  const [staffEmail, setStaffEmail] = useState<string>(
    activeStaff?.email || activeList[0]?.email || ''
  );
  const [staffPin, setStaffPin] = useState('');
  const [staffConfirmPin, setStaffConfirmPin] = useState('');

  const [adminEmail, setAdminEmail] = useState<string>(expectedAdminEmail);
  const [adminPin, setAdminPin] = useState('');
  const [adminConfirmPin, setAdminConfirmPin] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedTypedEmail = normalizeEmail(staffEmail);
  const matchedStaff = useMemo(
    () => activeList.find((s) => normalizeEmail(s.email) === normalizedTypedEmail) ?? null,
    [activeList, normalizedTypedEmail]
  );
  const needsStaffPinSetup = Boolean(matchedStaff && !matchedStaff.pinConfigured);

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (!matchedStaff) {
        setFormError('Email tidak terdaftar sebagai tenaga kerja aktif.');
        return;
      }
      if (needsStaffPinSetup) {
        if (staffPin.trim() !== staffConfirmPin.trim()) {
          setFormError('Konfirmasi PIN tidak sama.');
          return;
        }
        const res = await setupStaffPinAndLogin(matchedStaff.id, staffPin);
        if (!res.ok) {
          setFormError(res.error || 'Gagal mengaktifkan PIN.');
          return;
        }
        setStaffPin('');
        setStaffConfirmPin('');
        onClose();
      } else {
        const res = await loginStaff(staffEmail, staffPin);
        if (!res.ok) {
          setFormError(res.error || 'Email atau PIN tidak sesuai.');
          return;
        }
        setStaffPin('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (!clinicSettings.adminPinConfigured) {
        if (adminPin.trim() !== adminConfirmPin.trim()) {
          setFormError('Konfirmasi PIN/Password Admin tidak sama.');
          return;
        }
        const res = await setupLocalAdminPin(adminEmail, adminPin);
        if (!res.ok) {
          setFormError(res.error || 'Gagal menyimpan PIN Admin.');
          return;
        }
        setAdminPin('');
        setAdminConfirmPin('');
        onClose();
      } else {
        const res = await loginLocalAdmin(adminEmail, adminPin);
        if (!res.ok) {
          setFormError(res.error || 'Email atau PIN Admin salah.');
          return;
        }
        setAdminPin('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const portalBody = (
    <div className="space-y-4">
      {/* Tab Switcher */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setTab('staff');
            setFormError(null);
          }}
          className={`min-h-[40px] flex items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
            tab === 'staff'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Login Tenaga Kerja</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('admin');
            setFormError(null);
          }}
          className={`min-h-[40px] flex items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
            tab === 'admin'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Login Email Admin</span>
        </button>
      </div>

      {user && !isCloudAdmin && (
        <div className="px-3.5 py-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-2">
          <div className="min-w-0">
            Akun Google <span className="font-semibold">{user.email}</span> bukan email Admin Cloud.
            Data tetap disimpan secara lokal & dapat diekspor ke Excel.
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="text-xs font-semibold text-amber-900 underline shrink-0"
          >
            Keluar Google
          </button>
        </div>
      )}

      {formError && (
        <div className="px-3.5 py-2.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
          {formError}
        </div>
      )}

      {tab === 'staff' ? (
        <form onSubmit={handleStaffSubmit} className="space-y-3.5">
          {activeStaff && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-sky-50 border border-sky-200 rounded-lg text-xs">
              <div className="min-w-0">
                <span className="text-slate-600">Sesi aktif: </span>
                <strong className="text-slate-900">{activeStaff.fullName}</strong>{' '}
                <span className="text-slate-500">({activeStaff.email})</span>
              </div>
              <button
                type="button"
                onClick={logoutStaff}
                className="text-rose-700 font-medium hover:underline shrink-0"
              >
                Keluar
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alamat Email Tenaga Kerja (Wajib)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                list="staff-email-datalist"
                value={staffEmail}
                onChange={(e) => {
                  setStaffEmail(e.target.value);
                  setStaffPin('');
                  setStaffConfirmPin('');
                  setFormError(null);
                }}
                placeholder="nama.staf@giliclinic.id"
                required
                autoComplete="email"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
              />
              <datalist id="staff-email-datalist">
                {activeList.map((st) => (
                  <option key={st.id} value={st.email}>
                    {st.fullName} ({st.picRole})
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          {/* Quick Directory Picker (Unboxed hairline grid) */}
          {activeList.length === 0 ? (
            <div className="px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-2">
              <div className="font-semibold text-slate-800">
                Belum ada akun tenaga kerja terdaftar
              </div>
              <p>
                Masuk melalui tab <strong>Login Email Admin</strong> untuk mendaftarkan email tenaga kerja klinik terlebih dahulu.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTab('admin');
                  setFormError(null);
                }}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                Buka Login Email Admin →
              </button>
            </div>
          ) : (
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1.5">
                Pilih cepat akun email terdaftar:
              </div>
              <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {activeList.map((st) => {
                  const isSelected = normalizeEmail(st.email) === normalizedTypedEmail;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setStaffEmail(st.email);
                        setStaffPin('');
                        setStaffConfirmPin('');
                        setFormError(null);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected ? 'bg-sky-50 text-sky-900' : 'bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="truncate font-medium">
                        {st.fullName} <span className="font-normal text-slate-500">· {st.picRole}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 truncate max-w-[165px]">
                        {st.email}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedStaff ? (
            <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-0.5">
              <div>
                <span className="font-semibold text-slate-900">{matchedStaff.fullName}</span>
                {' · '}
                <span>{matchedStaff.staffCode}</span>
                {' · '}
                <span>{matchedStaff.department}</span>
              </div>
              <div>
                Status PIN:{' '}
                <span
                  className={
                    matchedStaff.pinConfigured
                      ? 'text-emerald-700 font-medium'
                      : 'text-amber-700 font-medium'
                  }
                >
                  {matchedStaff.pinConfigured
                    ? 'PIN aktif — masukkan PIN pribadi Anda'
                    : 'Aktivasi pertama — buat PIN 4–16 karakter'}
                </span>
              </div>
            </div>
          ) : normalizedTypedEmail.includes('@') ? (
            <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              Email belum terdaftar pada daftar tenaga kerja. Minta Admin mendaftarkan email ini terlebih dahulu.
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {needsStaffPinSetup
                ? 'Buat PIN Pribadi Baru (4–16 karakter)'
                : 'Masukkan PIN Tenaga Kerja'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete={needsStaffPinSetup ? 'new-password' : 'current-password'}
              value={staffPin}
              onChange={(e) => setStaffPin(e.target.value)}
              placeholder="Contoh: 123456"
              required
              minLength={4}
              maxLength={16}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>

          {needsStaffPinSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Konfirmasi PIN Baru
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={staffConfirmPin}
                onChange={(e) => setStaffConfirmPin(e.target.value)}
                placeholder="Ulangi PIN"
                required
                minLength={4}
                maxLength={16}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !matchedStaff}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 disabled:opacity-60 transition-colors"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {submitting
                ? 'Memverifikasi Email & PIN...'
                : needsStaffPinSetup
                  ? 'Aktifkan PIN & Masuk Dashboard'
                  : 'Masuk dengan Email Staf'}
            </span>
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">
              Akses Admin & Pengawasan Data Klinik
            </div>
            <p>
              Penyimpanan Cloud Firestore hanya dibuka untuk email Admin{' '}
              <span className="font-mono font-medium text-slate-800">{expectedAdminEmail}</span>.
              Login Local Host Admin juga dapat mengunduh rekap penuh dalam format Excel (`.xlsx`).
            </p>
          </div>

          {isAdminMode ? (
            <div className="space-y-3">
              <div className="px-3.5 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                Status: <strong>Mode Admin Aktif</strong>{' '}
                <span>
                  ({activeSessionEmail || expectedAdminEmail} ·{' '}
                  {isCloudAdmin ? 'Cloud Admin Terverifikasi' : 'Local Host Admin'})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportAllToExcel();
                  }}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Ekspor Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={logoutLocalAdmin}
                  className="min-h-[42px] px-4 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                >
                  Kunci Mode Admin
                </button>
              </div>
              {!asLockScreen && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700"
                >
                  Lanjut ke Workspace Admin
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Admin Resmi (Wajib)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder={expectedAdminEmail}
                    required
                    autoComplete="email"
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {clinicSettings.adminPinConfigured
                    ? 'PIN / Password Admin Local Host'
                    : 'Buat PIN Admin Local Host Pertama Kali (min. 6 karakter)'}
                </label>
                <input
                  type="password"
                  autoComplete={
                    clinicSettings.adminPinConfigured ? 'current-password' : 'new-password'
                  }
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  required
                  minLength={6}
                  maxLength={32}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              {!clinicSettings.adminPinConfigured && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Konfirmasi PIN Admin
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={adminConfirmPin}
                    onChange={(e) => setAdminConfirmPin(e.target.value)}
                    placeholder="Ulangi PIN Admin"
                    required
                    minLength={6}
                    maxLength={32}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Memverifikasi...'
                    : clinicSettings.adminPinConfigured
                      ? 'Masuk Admin (Local Host)'
                      : 'Simpan PIN & Masuk Admin'}
                </span>
              </button>
            </form>
          )}

          {!isCloudAdmin && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-[11px] text-slate-500 text-center">
                Sinkronisasi Cloud Firestore khusus email Admin ({expectedAdminEmail})
              </div>
              <GoogleSignInButton
                onClick={() => {
                  void signIn();
                }}
                disabled={isSigningIn}
                label={
                  isSigningIn
                    ? 'Menghubungkan...'
                    : `Masuk Cloud Email Admin (${expectedAdminEmail})`
                }
                className="w-full"
              />
            </div>
          )}
        </div>
      )}

      <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed text-center">
        Login email wajib untuk seluruh pengguna. Penyimpanan cloud terpusat khusus email Admin;
        perangkat lokal & pengawasan disimpan dalam berkas Excel (.xlsx).
      </div>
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
                Portal Login Email Tenaga Kerja & Admin Klinik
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
      title="Login Email Tenaga Kerja & Admin"
      subtitle="Gili Emergency Medical Clinic · Gili Trawangan"
      maxWidthClass="max-w-md"
    >
      {portalBody}
    </ModalSheet>
  );
}

