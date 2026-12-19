import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function isValidFirebaseConfig(): boolean {
  return Boolean(
    firebaseConfig &&
      typeof firebaseConfig.apiKey === 'string' &&
      firebaseConfig.apiKey.length > 0 &&
      typeof firebaseConfig.projectId === 'string' &&
      firebaseConfig.projectId.length > 0 &&
      firebaseConfig.projectId !== 'remixed-project-id'
  );
}

let cachedAuth: Auth | null = null;

export function isFirebaseAuthEnabled(): boolean {
  return isValidFirebaseConfig();
}

export function getFirebaseClientAuth(): Auth | null {
  if (!isValidFirebaseConfig()) return null;
  if (cachedAuth) return cachedAuth;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function consumeFirebaseRedirectResult(): Promise<
  { ok: true; idToken: string } | { ok: false; error?: string; code?: string }
> {
  const auth = getFirebaseClientAuth();
  if (!auth) return { ok: false };
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return { ok: false };
    const idToken = await result.user.getIdToken();
    return { ok: true, idToken };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const message =
      err instanceof Error && err.message ? err.message : 'Redirect sign-in failed.';
    return { ok: false, code, error: message };
  }
}

export async function signInWithGooglePopup(
  signal?: AbortSignal,
  timeoutMs: number = 25_000
): Promise<{ ok: true; idToken: string } | { ok: false; error: string; code?: string }> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    return {
      ok: false,
      code: 'firebase_unconfigured',
      error: 'Firebase Authentication is not configured.',
    };
  }

  if (signal?.aborted) {
    return { ok: false, code: 'auth/cancelled-popup-request', error: 'Sign-in cancelled.' };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const initialUid = auth.currentUser?.uid ?? null;

  return new Promise((resolve) => {
    let settled = false;
    let timeoutTimer: number | null = null;
    let unsubscribeAuth: (() => void) | null = null;

    const finish = (
      result: { ok: true; idToken: string } | { ok: false; error: string; code?: string }
    ) => {
      if (settled) return;
      settled = true;
      if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
      if (unsubscribeAuth) unsubscribeAuth();
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve(result);
    };

    const onAbort = () => {
      finish({
        ok: false,
        code: 'auth/cancelled-popup-request',
        error: 'Google sign-in was cancelled.',
      });
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    timeoutTimer = window.setTimeout(() => {
      finish({
        ok: false,
        code: 'auth/popup-timeout',
        error: 'Google sign-in popup timed out before responding.',
      });
    }, timeoutMs);

    // Fallback listener: in mobile/partitioned browsers, signInWithPopup's promise can stall
    // even after Firebase completes auth state update in the background.
    unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (settled || !user) return;
      if (initialUid === null || user.uid !== initialUid) {
        void user
          .getIdToken()
          .then((idToken) => finish({ ok: true, idToken }))
          .catch(() => {});
      }
    });

    signInWithPopup(auth, provider)
      .then(async (credential) => {
        const idToken = await credential.user.getIdToken();
        finish({ ok: true, idToken });
      })
      .catch((err: unknown) => {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          finish({ ok: false, code, error: 'Google sign-in popup was closed before completing.' });
          return;
        }
        if (code === 'auth/popup-blocked') {
          finish({
            ok: false,
            code,
            error: 'Popup was blocked by your browser. Allow popups for this site and try again.',
          });
          return;
        }
        if (code === 'auth/unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          finish({
            ok: false,
            code,
            error: host
              ? `Unauthorized domain (${host}). Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains.`
              : 'This domain is not authorized for Firebase Google Sign-In yet.',
          });
          return;
        }
        const message =
          err instanceof Error && err.message ? err.message : 'Google Sign-In failed.';
        finish({ ok: false, code, error: message });
      });
  });
}

export async function signInWithGoogleRedirect(): Promise<{ ok: true } | { ok: false; error: string; code?: string }> {
  const auth = getFirebaseClientAuth();
  if (!auth) {
    return {
      ok: false,
      code: 'firebase_unconfigured',
      error: 'Firebase Authentication is not configured.',
    };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithRedirect(auth, provider);
    return { ok: true };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const message =
      err instanceof Error && err.message ? err.message : 'Google redirect sign-in failed.';
    return { ok: false, code, error: message };
  }
}

export async function signOutFirebaseClient(): Promise<void> {
  const auth = getFirebaseClientAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Ignore client Firebase sign-out errors
  }
}
