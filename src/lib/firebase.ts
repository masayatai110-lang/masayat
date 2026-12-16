import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_DOMAIN = firebaseConfig.authDomain;

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function createCompatibleAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createCompatibleAuth();

// Standard Google Sign-In provider (no sensitive Drive/Sheets scopes on initial app login)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Elevated Google Workspace provider used ONLY when explicitly connecting Google Sheets & Drive
export const workspaceGoogleProvider = new GoogleAuthProvider();
workspaceGoogleProvider.setCustomParameters({ prompt: 'consent select_account' });
WORKSPACE_SCOPES.forEach((scope) => {
  workspaceGoogleProvider.addScope(scope);
});

// In-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isSigningIn) {
    cachedAccessToken = null;
  }
});

export function isTopLevelWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

export function isInAppWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|WhatsApp|TikTok|BytedanceWebview|WebView/i.test(
    ua
  );
}

export interface AuthErrorGuidance {
  code: string;
  title: string;
  message: string;
  shouldShowGuide: boolean;
  isInApp: boolean;
  canOfferRedirect: boolean;
  currentHost?: string;
}

export function classifyAuthError(error: unknown): AuthErrorGuidance {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMessage =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const inApp = isInAppWebView();
  const topLevel = isTopLevelWindow();

  if (inApp) {
    return {
      code: code || 'in_app_webview',
      title: 'Buka di Safari atau Chrome',
      message:
        'Login Google tidak diizinkan dari browser di dalam aplikasi (seperti WhatsApp atau Instagram). Ketuk ikon Safari / Chrome atau menu titik tiga lalu pilih "Buka di Safari" / "Open in Browser".',
      shouldShowGuide: true,
      isInApp: true,
      canOfferRedirect: false,
      currentHost: host,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      title: 'Domain Belum Diotorisasi di Firebase',
      message: `Domain "${host || '-'}" belum terdaftar pada Authorized Domains di Firebase Console (Project: ${FIREBASE_PROJECT_ID}). Pastikan Anda menambahkan hostname persis "${host}" ke Authentication → Settings → Authorized domains.`,
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: false,
      currentHost: host,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      title: 'Pop-up Login Diblokir Browser',
      message:
        'Browser memblokir jendela login Google. Izinkan pop-up atau gunakan tombol "Login Mode Redirect" di bawah ini.',
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: topLevel,
      currentHost: host,
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      title: 'Jendela Login Ditutup / Terhambat',
      message:
        'Proses pop-up login Google tertutup sebelum selesai (sering terjadi di Safari iPhone atau jika pop-up diblokir). Jika bukan Anda yang menutupnya, gunakan tombol "Login Mode Redirect" di bawah ini.',
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: topLevel,
      currentHost: host,
    };
  }

  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return {
      code,
      title: 'Penyimpanan Browser Dibatasi',
      message:
        'Mode browsing privat atau pengaturan privasi browser membatasi login Google. Silakan buka di tab Safari atau Chrome reguler.',
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: topLevel,
      currentHost: host,
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      title: 'Provider Login Google Belum Aktif',
      message: `Sign-in Google belum diaktifkan pada project Firebase "${FIREBASE_PROJECT_ID}". Aktifkan Google Provider di Firebase Console → Authentication → Sign-in method.`,
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: false,
      currentHost: host,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      title: 'Koneksi Jaringan Terputus',
      message:
        'Tidak dapat menghubungi server autentikasi Google/Firebase. Periksa koneksi internet Anda atau coba gunakan mode Redirect.',
      shouldShowGuide: true,
      isInApp: false,
      canOfferRedirect: topLevel,
      currentHost: host,
    };
  }

  return {
    code: code || 'unknown',
    title: `Login Google Gagal (${code || 'error'})`,
    message: rawMessage
      ? `Gagal masuk pada domain "${host || '-'}": ${rawMessage}`
      : 'Proses login dibatalkan atau gagal. Silakan coba lagi atau gunakan Login Mode Redirect.',
    shouldShowGuide: true,
    isInApp: false,
    canOfferRedirect: topLevel,
    currentHost: host,
  };
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function consumeRedirectAuthResult(): Promise<{
  user: User | null;
  accessToken: string | null;
}> {
  const result = await getRedirectResult(auth);
  if (!result) {
    return { user: null, accessToken: cachedAccessToken };
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedAccessToken = credential.accessToken;
  }
  return { user: result.user, accessToken: cachedAccessToken };
}

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  isSigningIn = true;
  try {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      // On standalone Vercel/mobile Safari where popups are blocked, seamlessly hand off to redirect flow
      if (code === 'auth/popup-blocked' && isTopLevelWindow() && !isInAppWebView()) {
        await signInWithRedirect(auth, googleProvider);
        return new Promise<never>(() => {
          // Browser navigates to Google OAuth redirect page
        });
      }
      throw err;
    }
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithGoogleRedirect(): Promise<void> {
  isSigningIn = true;
  try {
    await signInWithRedirect(auth, googleProvider);
  } finally {
    isSigningIn = false;
  }
}

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, workspaceGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutClinic(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
