import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Link2,
  LogOut,
  Swords,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { ASSETS, AVATAR_PRESETS } from '../data/gameAssets';
import { usePlatform } from '../context/PlatformContext';
import { processAvatarFile } from '../lib/avatarUpload';
import { buildApiUrl } from '../lib/apiBase';
import {
  isFirebaseAuthEnabled,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
} from '../lib/firebaseAuth';
import { AvatarDisplay, SafeImage } from '../components/AvatarDisplay';
import { BrandLogo } from '../components/BrandLogo';
import { ErrorBanner } from '../components/StateViews';

interface GoogleOAuthStatus {
  firebaseConfigured?: boolean;
  directGoogleConfigured: boolean;
  ready: boolean;
  mode?: 'firebase' | 'direct' | 'unconfigured';
}

export const LoginPage: React.FC = () => {
  const {
    language,
    currentUser,
    players,
    onlinePlayerIds,
    authRedirectError,
    clearAuthRedirectError,
    signOut,
    updateProfile,
    completeOAuthExchange,
    signInWithFirebaseGoogle,
    setActivePage,
  } = usePlatform();

  const isMn = language === 'mn';

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [setUsername, setSetUsername] = useState(currentUser?.username ?? '');
  const [setStandoffId, setSetStandoffId] = useState(currentUser?.standoffId ?? '');
  const [setRegion, setSetRegion] = useState(currentUser?.region ?? 'Ulaanbaatar');
  const [setAvatar, setSetAvatar] = useState(currentUser?.avatarUrl ?? AVATAR_PRESETS[0].url);

  const setFileRef = useRef<HTMLInputElement | null>(null);

  const [googleStatus, setGoogleStatus] = useState<GoogleOAuthStatus | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [preferDirectGoogle, setPreferDirectGoogle] = useState(false);
  const [showDirectGoogleRetry, setShowDirectGoogleRetry] = useState(false);
  const popupWatchRef = useRef<number | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const popupTimeoutRef = useRef<number | null>(null);
  const firebaseAbortRef = useRef<AbortController | null>(null);
  const oauthHandledRef = useRef(false);

  const authCallbacksRef = useRef({
    completeOAuthExchange,
    setActivePage,
    isMn,
  });
  authCallbacksRef.current = {
    completeOAuthExchange,
    setActivePage,
    isMn,
  };

  const formatOAuthError = (rawErr: string, mn: boolean): string => {
    const cbHint = `${window.location.origin}/auth/callback`;
    if (rawErr === 'email_unverified') {
      return mn
        ? 'Google бүртгэлийн имэйл баталгаажаагүй байна. Имэйлээ баталгаажуулаад дахин оролдоно уу.'
        : 'Your Google account must have a verified email address.';
    }
    if (rawErr === 'oauth_denied') {
      return mn ? 'Google нэвтрэлт цуцлагдлаа.' : 'Google authorization was cancelled.';
    }
    if (rawErr === 'account_banned') {
      return mn
        ? 'Таны бүртгэл модератороор түр хаагдсан байна.'
        : 'This account is suspended by platform moderation.';
    }
    if (rawErr.startsWith('token_exchange')) {
      return mn
        ? `Google OAuth баталгаажуулалт амжилтгүй (${rawErr}). Redirect URI дээр "${cbHint}" хаяг бүртгэгдсэн эсэхийг шалгана уу.`
        : `Google token exchange failed (${rawErr}). Verify "${cbHint}" is saved in your Google OAuth Redirect URIs.`;
    }
    if (rawErr === 'missing_config') {
      return mn
        ? 'Google OAuth тохиргоо дутуу байна.'
        : 'Google OAuth configuration is missing on the server.';
    }
    return (
      rawErr ||
      (mn ? 'Google нэвтрэлт амжилтгүй боллоо.' : 'Google authentication did not complete.')
    );
  };

  const clearPopupTimers = () => {
    if (popupWatchRef.current !== null) {
      window.clearInterval(popupWatchRef.current);
      popupWatchRef.current = null;
    }
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (popupTimeoutRef.current !== null) {
      window.clearTimeout(popupTimeoutRef.current);
      popupTimeoutRef.current = null;
    }
  };

  const cancelGoogleSignIn = () => {
    clearPopupTimers();
    if (firebaseAbortRef.current) {
      firebaseAbortRef.current.abort();
      firebaseAbortRef.current = null;
    }
    setGoogleLoading(false);
    if (googleStatus?.directGoogleConfigured) {
      setShowDirectGoogleRetry(true);
    }
  };

  useEffect(() => {
    return () => {
      clearPopupTimers();
      firebaseAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (authRedirectError) {
      setError(formatOAuthError(authRedirectError, isMn));
      clearAuthRedirectError();
    }
  }, [authRedirectError, clearAuthRedirectError, isMn]);

  const handleAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccessMsg(null);
    const processed = await processAvatarFile(file, isMn);
    if (!processed.ok) {
      setError(processed.error);
      return;
    }
    setter(processed.dataUrl);
  };

  useEffect(() => {
    if (currentUser) {
      setSetUsername(currentUser.username);
      setSetStandoffId(currentUser.standoffId);
      setSetRegion(currentUser.region);
      setSetAvatar(currentUser.avatarUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const loadGoogleStatus = async () => {
    try {
      const res = await fetch(buildApiUrl('/api/auth/google/status'));
      if (res.ok) {
        const data = (await res.json()) as GoogleOAuthStatus;
        setGoogleStatus(data);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  useEffect(() => {
    void loadGoogleStatus();
  }, []);

  const handleOAuthSuccessCode = (oneTimeCode: string) => {
    if (oauthHandledRef.current) return;
    oauthHandledRef.current = true;
    clearPopupTimers();
    setGoogleLoading(true);

    const {
      completeOAuthExchange: exchangeCode,
      setActivePage: navigateTo,
      isMn: mn,
    } = authCallbacksRef.current;

    void exchangeCode(oneTimeCode)
      .then((res) => {
        if (!res.ok) {
          oauthHandledRef.current = false;
          setError(
            res.error ??
              (mn ? 'Google нэвтрэлт амжилтгүй боллоо.' : 'Failed to complete Google sign-in.')
          );
        } else {
          setShowDirectGoogleRetry(false);
          setSuccessMsg(
            mn ? 'Google бүртгэлээр амжилттай нэвтэрлээ.' : 'Signed in with Google.'
          );
          navigateTo('play');
        }
      })
      .catch(() => {
        oauthHandledRef.current = false;
        setError(
          mn
            ? 'Google нэвтрэлт баталгаажуулахад сүлжээний алдаа гарлаа.'
            : 'Network error completing Google sign-in.'
        );
      })
      .finally(() => {
        setGoogleLoading(false);
      });
  };

  const handleOAuthFailure = (rawErr: string) => {
    if (oauthHandledRef.current) return;
    oauthHandledRef.current = true;
    clearPopupTimers();
    setGoogleLoading(false);
    setError(formatOAuthError(rawErr, authCallbacksRef.current.isMn));
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const trustedOrigins = new Set([
        window.location.origin,
        'https://ais-dev-lpo6xje3bz75uqjq43r3c2-452745344105.asia-northeast1.run.app',
        'https://ais-pre-lpo6xje3bz75uqjq43r3c2-452745344105.asia-northeast1.run.app',
      ]);
      const isLocalOrigin =
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:');
      if (!trustedOrigins.has(origin) && !isLocalOrigin) {
        return;
      }

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && typeof event.data.oneTimeCode === 'string') {
        handleOAuthSuccessCode(event.data.oneTimeCode);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        const rawErr = typeof event.data.error === 'string' ? event.data.error : '';
        handleOAuthFailure(rawErr);
      }
    };

    window.addEventListener('message', handleMessage);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('mf_oauth_channel');
        bc.onmessage = (event) => {
          if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && typeof event.data.oneTimeCode === 'string') {
            handleOAuthSuccessCode(event.data.oneTimeCode);
          } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
            const rawErr = typeof event.data.error === 'string' ? event.data.error : '';
            handleOAuthFailure(rawErr);
          }
        };
      }
    } catch {
      // Ignore BroadcastChannel unavailability
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      bc?.close();
    };
  }, []);

  const launchDirectGooglePopup = async () => {
    setError(null);
    setSuccessMsg(null);
    setShowDirectGoogleRetry(false);
    oauthHandledRef.current = false;

    const isTopLevelWindow = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    // Outside iframe (mobile Safari / standalone tab): direct full-page redirect works reliably
    if (isTopLevelWindow) {
      setGoogleLoading(true);
      try {
        const res = await fetch(buildApiUrl('/api/auth/google/url?flow=redirect'));
        const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
        if (!res.ok || !data.ok || !data.url) {
          setGoogleLoading(false);
          setError(
            isMn
              ? 'Google нэвтрэлт одоогоор тохируулагдаагүй байна.'
              : data.error ?? 'Google Sign-In is unavailable.'
          );
          void loadGoogleStatus();
          return;
        }
        window.location.assign(data.url);
      } catch {
        setGoogleLoading(false);
        setError(
          isMn ? 'Google нэвтрэлт эхлүүлэхэд алдаа гарлаа.' : 'Could not initialize Google Sign-In.'
        );
      }
      return;
    }

    // Inside iframe: open popup synchronously on user gesture
    const popup = window.open(
      'about:blank',
      'standoff2_faceit_google_oauth',
      'width=520,height=680'
    );
    if (!popup) {
      setShowDirectGoogleRetry(true);
      setError(
        isMn
          ? 'Хөтөч popup цонхыг хаалаа. Popup зөвшөөрөөд дахин оролдоно уу.'
          : 'Popup was blocked by your browser. Allow popups for this site and try again.'
      );
      return;
    }

    setGoogleLoading(true);
    clearPopupTimers();
    try {
      const res = await fetch(buildApiUrl('/api/auth/google/url?flow=popup'));
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        pollToken?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        popup.close();
        setGoogleLoading(false);
        setError(
          isMn
            ? 'Google нэвтрэлт одоогоор тохируулагдаагүй байна.'
            : data.error ?? 'Google Sign-In is unavailable.'
        );
        void loadGoogleStatus();
        return;
      }

      popup.location.replace(data.url);

      const pollOnce = async (): Promise<boolean> => {
        if (!data.pollToken || oauthHandledRef.current) return false;
        try {
          const pollRes = await fetch(
            buildApiUrl(`/api/auth/google/poll?pollToken=${encodeURIComponent(data.pollToken)}`)
          );
          if (!pollRes.ok) return false;
          const pollData = (await pollRes.json()) as {
            ready?: boolean;
            oneTimeCode?: string;
            error?: string;
          };
          if (pollData.ready) {
            if (pollData.oneTimeCode) {
              handleOAuthSuccessCode(pollData.oneTimeCode);
            } else if (pollData.error) {
              handleOAuthFailure(pollData.error);
            }
            return true;
          }
        } catch {
          // Ignore transient poll errors
        }
        return false;
      };

      if (data.pollToken) {
        pollIntervalRef.current = window.setInterval(() => {
          void pollOnce();
        }, 1200);
      }

      popupWatchRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (popupWatchRef.current !== null) {
            window.clearInterval(popupWatchRef.current);
            popupWatchRef.current = null;
          }
          // One final grace poll after popup closes in case postMessage/COOP severed window.opener
          window.setTimeout(() => {
            void pollOnce().then((resolved) => {
              if (!resolved && !oauthHandledRef.current) {
                clearPopupTimers();
                setGoogleLoading(false);
              }
            });
          }, 800);
        }
      }, 450);

      popupTimeoutRef.current = window.setTimeout(() => {
        if (!oauthHandledRef.current) {
          clearPopupTimers();
          setGoogleLoading(false);
          setShowDirectGoogleRetry(true);
          setError(
            isMn
              ? 'Google нэвтрэлт хэт удаан хүлээгдлээ. Дахин оролдоно уу.'
              : 'Google sign-in timed out. Please try again.'
          );
        }
      }, 90_000);
    } catch {
      popup.close();
      clearPopupTimers();
      setGoogleLoading(false);
      setError(
        isMn ? 'Google нэвтрэлт эхлүүлэхэд алдаа гарлаа.' : 'Could not initialize Google Sign-In.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    if (preferDirectGoogle || !isFirebaseAuthEnabled()) {
      await launchDirectGooglePopup();
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setShowDirectGoogleRetry(false);
    firebaseAbortRef.current?.abort();
    const controller = new AbortController();
    firebaseAbortRef.current = controller;
    setGoogleLoading(true);
    try {
      const popupResult = await signInWithGooglePopup(controller.signal, 25_000);
      if (popupResult.ok === true) {
        const sessionRes = await signInWithFirebaseGoogle(popupResult.idToken);
        if (!sessionRes.ok) {
          setError(
            sessionRes.error ??
              (isMn ? 'Google нэвтрэлт баталгаажуулалт амжилтгүй.' : 'Google sign-in failed.')
          );
          return;
        }
        setSuccessMsg(
          isMn ? 'Google бүртгэлээр амжилттай нэвтэрлээ.' : 'Signed in with Google.'
        );
        setActivePage('play');
        return;
      }

      const code = popupResult.code ?? '';
      const isUserCancel =
        code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';

      const isTopLevelWindow = (() => {
        try {
          return window.self === window.top;
        } catch {
          return false;
        }
      })();

      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        setError(
          isMn
            ? `Энэ домайн (${host}) Firebase Auth дээр зөвшөөрөгдөөгүй байна. Firebase Console -> Authentication -> Settings -> Authorized domains хэсэгт "${host}" хаягийг нэмнэ үү.`
            : popupResult.error
        );
        return;
      }

      if (code === 'auth/popup-blocked' && isTopLevelWindow) {
        const redirectRes = await signInWithGoogleRedirect();
        if (redirectRes.ok) {
          return;
        }
      }

      if (!isUserCancel && googleStatus?.directGoogleConfigured) {
        setPreferDirectGoogle(true);
        setShowDirectGoogleRetry(true);
        setError(
          isMn
            ? 'Google нэвтрэх цонх хариу өгөхгүй байгаа тул доорх "Шууд Google-ээр нэвтрэх" товчийг дарж үргэлжлүүлнэ үү.'
            : 'Firebase popup did not complete on this browser. Click below to continue with Direct Google OAuth.'
        );
      } else {
        setError(
          code === 'auth/popup-timeout'
            ? isMn
              ? 'Google нэвтрэх цонх удаан хүлээгдлээ. Дахин оролдоно уу.'
              : 'Google sign-in popup timed out. Please try again.'
            : popupResult.error
        );
      }
    } catch {
      setError(
        isMn ? 'Google нэвтрэлт эхлүүлэхэд алдаа гарлаа.' : 'Could not initialize Google Sign-In.'
      );
    } finally {
      if (firebaseAbortRef.current === controller) {
        firebaseAbortRef.current = null;
      }
      setGoogleLoading(false);
    }
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await updateProfile({
        username: setUsername,
        standoffId: setStandoffId,
        region: setRegion,
        avatarUrl: setAvatar,
      });
      if (!res.ok) {
        setError(res.error ?? (isMn ? 'Тохиргоо хадгалж чадсангүй.' : 'Could not save settings.'));
      } else {
        setSuccessMsg(isMn ? 'Профайлын тохиргоо хадгалагдлаа.' : 'Profile settings saved.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#26262b]">
        <div>
          <div className="text-overline text-[#FF5500]">
            {currentUser
              ? isMn
                ? 'БҮРТГЭЛИЙН ТОХИРГОО'
                : 'ACCOUNT SETTINGS'
              : isMn
              ? 'GOOGLE НЭВТРЭЛТ'
              : 'GOOGLE AUTHENTICATION'}
          </div>
          <h2 className="font-display text-2xl font-bold text-[#f8fafc] mt-0.5">
            {currentUser
              ? isMn
                ? 'Профайл ба Тохиргоо'
                : 'Account Settings'
              : 'MONGOL FACEIT'}
          </h2>
        </div>

        <div className="text-xs text-[#94a3b8]">
          {isMn ? 'Төлөв:' : 'Auth Status:'}{' '}
          <span className={currentUser ? 'text-[#60d480] font-semibold' : 'text-[#f8fafc] font-semibold'}>
            {currentUser
              ? isMn
                ? `Нэвтэрсэн (${currentUser.username})`
                : `Authenticated (${currentUser.username})`
              : isMn
              ? 'Нэвтрээгүй'
              : 'Not Signed In'}
          </span>
        </div>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onDismiss={() => {
            setError(null);
            setShowDirectGoogleRetry(false);
          }}
        />
      )}

      {showDirectGoogleRetry && (
        <div className="surface-panel flex flex-wrap items-center justify-between gap-3 p-3.5 border-[#ff5500]/45">
          <span className="text-xs text-[#cbd5e1]">
            {isMn
              ? 'Шууд Google OAuth цонхоор нэвтрэх боломжтой:'
              : 'Direct Google OAuth sign-in is available:'}
          </span>
          <button
            type="button"
            disabled={googleLoading}
            onClick={() => void launchDirectGooglePopup()}
            className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {googleLoading
              ? isMn
                ? 'Холбогдож байна...'
                : 'Connecting...'
              : isMn
              ? 'Google OAuth цонх нээх'
              : 'Continue with Direct Google'}
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-4 rounded-xl bg-[#60d480]/10 border border-[#60d480]/35 text-sm text-[#60d480]">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {!currentUser && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left / Top Visual Faction Showcase Card */}
            <div className="lg:col-span-5 surface-panel relative overflow-hidden min-h-[300px] sm:min-h-[360px] lg:min-h-[460px] flex flex-col justify-end">
              <SafeImage
                src={ASSETS.charCompetitiveCt}
                alt="MONGOL FACEIT Standoff 2 operator"
                fallbackLabel="MONGOL FACEIT"
                className="absolute inset-0 w-full h-full object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/50 to-transparent"
              />
              <div
                aria-hidden="true"
                className="top-accent-line absolute top-0 inset-x-0 h-[2px]"
              />

              <div className="relative z-10 p-6 sm:p-7 space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-[1.08] text-balance">
                  {isMn ? 'Монголын Standoff 2' : "Mongolia's Standoff 2"}
                  <br />
                  {isMn ? 'өрсөлдөөнт талбар' : 'competitive arena'}
                </h2>
                <p className="text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">
                  {isMn
                    ? 'Custom лобби · ELO чансаа · Баг & клан · Тэмцээн'
                    : 'Custom lobbies · ELO ranks · clans · tournaments'}
                </p>
              </div>
            </div>

            {/* Right / Bottom Brand & Google Sign-In Panel */}
            <div className="lg:col-span-7 surface-panel p-6 sm:p-7 flex flex-col justify-between gap-6 relative overflow-hidden">
              <div
                className="top-accent-line absolute top-0 inset-x-0 h-[2px]"
                aria-hidden="true"
              />

              {/* Brand Lockup Header */}
              <div className="flex items-center gap-4 pb-5 border-b border-[#26262b]">
                <BrandLogo compact size="lg" />
                <div className="min-w-0">
                  <div className="text-xs text-[#94a3b8] font-medium">
                    {isMn ? 'Standoff 2 өрсөлдөөнт платформ' : 'Standoff 2 Competitive Arena'}
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide uppercase text-white leading-tight mt-0.5">
                    MONGOL <span className="text-[#FF5500]">FACEIT</span>
                  </div>
                </div>
              </div>

              {/* Inner Auth Card */}
              <div className="surface-sunken p-5 sm:p-6 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-[0.18em] text-[#94a3b8]">
                    {isMn ? 'GOOGLE-ЭЭР НЭВТРЭХ' : 'SIGN IN WITH GOOGLE'}
                  </div>
                  <p className="text-sm text-[#cbd5e1] leading-relaxed">
                    {isMn
                      ? 'Таны MONGOL FACEIT бүртгэл Google имэйлтэй тань шууд холбогддог. Тусдаа нууц үг эсвэл бүртгэл үүсгэх шаардлагагүй.'
                      : 'Your MONGOL FACEIT account connects directly to your Google profile. No separate password or extra registration required.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void handleGoogleSignIn()}
                  className="cta-primary w-full py-3.5 px-5 rounded-xl bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white font-display text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-3 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                      />
                    </svg>
                  </span>
                  <span>
                    {googleLoading
                      ? isMn
                        ? 'Google-тэй холбогдож байна...'
                        : 'Connecting with Google...'
                      : isMn
                      ? 'GOOGLE-ЭЭР НЭВТРЭХ'
                      : 'SIGN IN WITH GOOGLE'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {googleLoading && (
                  <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={cancelGoogleSignIn}
                      className="text-[#94a3b8] hover:text-white underline cursor-pointer"
                    >
                      {isMn ? 'Цуцлах' : 'Cancel'}
                    </button>
                    {googleStatus?.directGoogleConfigured && !preferDirectGoogle && (
                      <>
                        <span aria-hidden="true" className="text-[#475569]">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            cancelGoogleSignIn();
                            setPreferDirectGoogle(true);
                            void launchDirectGooglePopup();
                          }}
                          className="text-[#FF5500] hover:text-[#ff7b33] font-semibold cursor-pointer"
                        >
                          {isMn ? 'Шууд Google OAuth-аар нэвтрэх' : 'Use Direct Google OAuth'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                <p className="text-center text-xs text-[#94a3b8] leading-relaxed">
                  {isMn
                    ? 'Нэвтэрснээр та платформын шударга тоглолтын дүрэм болон үйлчилгээний нөхцөлийг зөвшөөрнө.'
                    : 'By signing in you agree to the platform fair-play rules and terms of service.'}
                </p>

                {/* Live Community Proof from Real Database */}
                <div className="pt-4 border-t border-[#1f1f24] space-y-2.5">
                  {players.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {players.slice(0, 4).map((p) => (
                        <AvatarDisplay
                          key={p.id}
                          src={p.avatarUrl}
                          alt={p.username}
                          size="xs"
                          frameId={p.equippedFrameId}
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono-tabular text-[#cbd5e1]">
                    <Users className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
                    <span>
                      {isMn
                        ? `Нийт ${players.length} бүртгэлтэй тоглогч · ${onlinePlayerIds.length} онлайн`
                        : `${players.length} registered players · ${onlinePlayerIds.length} online`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Links Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setActivePage('play')}
              className="surface-panel surface-panel-hover p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-[#f8fafc]">
                <Swords className="w-4 h-4 text-[#FF5500] shrink-0" />
                <span>{isMn ? 'Бүх Standoff 2 Лобби үзэх' : 'Browse Standoff 2 Lobbies'}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActivePage('rankings')}
              className="surface-panel surface-panel-hover p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-[#f8fafc]">
                <Trophy className="w-4 h-4 text-[#FF5500] shrink-0" />
                <span>{isMn ? 'Монголын Топ ELO Чансаа' : 'Mongolia ELO Leaderboard'}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-[#94a3b8] shrink-0" />
            </button>
          </div>
        </div>
      )}

      {currentUser && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleSettingsSubmit(e)}
            className="p-6 surface-panel space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#f8fafc]">
                  {isMn ? 'Бүртгэлийн тохиргоо' : 'Account Settings'}
                </h2>
                <p className="text-xs text-[#94a3b8] mt-1">
                  {isMn ? 'Google хаяг:' : 'Signed in via Google as'}{' '}
                  <span className="text-[#f8fafc] font-semibold">{currentUser.email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="btn-danger-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isMn ? 'Гарах' : 'Sign Out'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-username" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                  {isMn ? 'Тоглогчийн нэр' : 'Username'}
                </label>
                <input
                  id="set-username"
                  type="text"
                  required
                  value={setUsername}
                  onChange={(e) => setSetUsername(e.target.value)}
                  className="input-arena w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-so2" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                  {isMn ? 'Standoff 2 Тоглогчийн ID' : 'Standoff 2 Player ID'}
                </label>
                <input
                  id="set-so2"
                  type="text"
                  required
                  value={setStandoffId}
                  onChange={(e) => setSetStandoffId(e.target.value)}
                  className="input-arena w-full px-3.5 py-2.5 text-sm font-mono-tabular"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-region" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                  {isMn ? 'Хот / Бүс' : 'Mongolia Region'}
                </label>
                <select
                  id="set-region"
                  value={setRegion}
                  onChange={(e) => setSetRegion(e.target.value)}
                  className="input-arena w-full px-3.5 py-2.5 text-sm"
                >
                  <option value="Ulaanbaatar">Ulaanbaatar</option>
                  <option value="Darkhan">Darkhan</option>
                  <option value="Erdenet">Erdenet</option>
                  <option value="Choibalsan">Choibalsan</option>
                  <option value="Khovd">Khovd</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-xs font-semibold text-[#cbd5e1]">
                {isMn ? 'Профайлын зураг (Өөрийн зураг эсвэл аватар)' : 'Profile Avatar (Custom Photo or Preset)'}
              </div>
              <div className="surface-sunken flex flex-col sm:flex-row sm:items-center gap-3 p-3.5">
                <AvatarDisplay src={setAvatar} alt={setUsername || currentUser.username} size="lg" />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={setFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleAvatarUpload(e, setSetAvatar)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setFileRef.current?.click()}
                      className="cta-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Зураг оруулах' : 'Upload Photo'}</span>
                    </button>
                    <span className="text-[11px] text-[#64748b]">PNG, JPG, WEBP, GIF</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link2 className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                    <input
                      type="url"
                      value={setAvatar.startsWith('https://') ? setAvatar : ''}
                      onChange={(e) =>
                        setSetAvatar(e.target.value || currentUser.avatarUrl)
                      }
                      placeholder={
                        isMn ? 'Эсвэл https:// зургийн холбоос оруулах' : 'Or paste https:// image URL'
                      }
                      className="input-arena flex-1 px-3 py-1.5 text-xs placeholder-[#64748b]"
                    />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = setAvatar === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSetAvatar(preset.url)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#ff5500]/15 border-[#ff5500]'
                          : 'bg-[#0b0b0d] border-[#26262b] hover:border-[#3d3d46]'
                      }`}
                    >
                      <AvatarDisplay src={preset.url} alt={preset.label} size="md" />
                      <span className="text-[11px] text-[#cbd5e1] truncate w-full text-center">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="cta-primary px-6 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white font-display text-sm font-bold tracking-wide cursor-pointer whitespace-nowrap"
            >
              {submitting
                ? isMn
                  ? 'Хадгалж байна...'
                  : 'Saving...'
                : isMn
                ? 'Тохиргоо хадгалах'
                : 'Save Profile Settings'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
