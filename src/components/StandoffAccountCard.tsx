import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Gamepad2,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlink,
  Upload,
  UserCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { processAvatarFile } from '../lib/avatarUpload';
import { StandoffAccount, StandoffAvailableStats } from '../types/platform';
import { AvatarDisplay } from './AvatarDisplay';

interface StandoffAccountCardProps {
  profileUserId: string;
  defaultUid?: string;
  isOwnProfile: boolean;
  isMn: boolean;
  linkedAccount: StandoffAccount | null;
}

export const StandoffAccountCard: React.FC<StandoffAccountCardProps> = ({
  defaultUid = '',
  isOwnProfile,
  isMn,
  linkedAccount,
}) => {
  const {
    standoffAccountProvider,
    connectStandoffAccount,
    refreshStandoffAccount,
    disconnectStandoffAccount,
  } = usePlatform();

  const providerConfigured = Boolean(standoffAccountProvider.providerConfigured);

  const [uidInput, setUidInput] = useState(linkedAccount?.gameUid ?? defaultUid ?? '');
  const [connectTab, setConnectTab] = useState<'provider' | 'manual'>(
    providerConfigured ? 'provider' : 'manual'
  );
  const [manualNickname, setManualNickname] = useState(
    linkedAccount && linkedAccount.sourceType === 'manual' ? linkedAccount.nickname : ''
  );
  const [manualAvatarUrl, setManualAvatarUrl] = useState(linkedAccount?.avatarUrl ?? '');
  const [editingManual, setEditingManual] = useState(false);

  const [busyAction, setBusyAction] = useState<
    'connect' | 'manual' | 'refresh' | 'disconnect' | null
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const cleanUid = uidInput.trim();
  const isUidValid = /^\d{5,15}$/.test(cleanUid);

  const isLinkedVerified = Boolean(
    linkedAccount && linkedAccount.verifiedStatus === 'verified'
  );
  const isLinkedManual = Boolean(linkedAccount && linkedAccount.sourceType === 'manual');

  const handleCopyUid = (uid: string) => {
    navigator.clipboard?.writeText(uid).catch(() => {});
    setCopiedUid(true);
    window.setTimeout(() => setCopiedUid(false), 1600);
  };

  const handleManualAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError(null);
    const processed = await processAvatarFile(file, isMn);
    if (!processed.ok) {
      setStatusError(processed.error);
      return;
    }
    setManualAvatarUrl(processed.dataUrl);
  };

  const handleConnectProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusSuccess(null);

    if (!isUidValid) {
      setStatusError(
        isMn
          ? 'Standoff 2 UID буруу форматтай байна (5–15 оронтой тоо оруулна уу).'
          : 'Invalid UID format. Enter 5–15 digits (numbers only).'
      );
      return;
    }

    setBusyAction('connect');
    try {
      const res = await connectStandoffAccount({
        gameUid: cleanUid,
        mode: 'provider',
      });
      if (res.ok) {
        setStatusSuccess(
          isMn
            ? 'Standoff 2 бүртгэл албан ёсны үйлчилгээгээр баталгаажиж холбогдлоо.'
            : 'Standoff 2 account connected via authorized provider.'
        );
      } else {
        setStatusError(
          res.error ??
            (isMn
              ? 'Статистикийн үйлчилгээ боломжгүй байна. "Миний UID" табаар бодит UID-аа оруулна уу.'
              : 'Statistics provider unavailable. Use "Submit Player ID" to link your real UID.')
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusSuccess(null);

    if (!isUidValid) {
      setStatusError(
        isMn
          ? 'Standoff 2 UID буруу форматтай байна (5–15 оронтой тоо).'
          : 'Invalid UID format. Enter 5–15 digits (numbers only).'
      );
      return;
    }
    const cleanNick = manualNickname.trim();
    if (cleanNick.length < 2 || cleanNick.length > 32) {
      setStatusError(
        isMn
          ? 'Тоглоомын хоч нэр 2–32 тэмдэгт байх ёстой.'
          : 'Standoff 2 nickname must be 2–32 characters.'
      );
      return;
    }

    setBusyAction('manual');
    try {
      const res = await connectStandoffAccount({
        gameUid: cleanUid,
        mode: 'manual',
        nickname: cleanNick,
        avatarUrl: manualAvatarUrl.trim() || undefined,
      });
      if (res.ok) {
        setEditingManual(false);
        setStatusSuccess(
          isMn
            ? 'Таны Standoff 2 ID хадгалагдлаа (Баталгаажаагүй төлөвт — Модератор скриншотоор баталгаажуулна).'
            : 'Your Standoff 2 Player ID was saved (marked Unverified until moderation review).'
        );
      } else {
        setStatusError(
          res.error ??
            (isMn
              ? 'Бүртгэл холбоход алдаа гарлаа.'
              : 'Could not save Standoff 2 profile.')
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefresh = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    setBusyAction('refresh');
    try {
      const res = await refreshStandoffAccount();
      if (res.ok) {
        setStatusSuccess(
          isMn
            ? 'Standoff 2 бүртгэлийн мэдээлэл албан ёсны API-аас шинэчлэгдлээ.'
            : 'Standoff 2 account refreshed from authorized provider.'
        );
      } else {
        setStatusError(
          res.error ??
            (isMn
              ? 'Зөвшөөрөгдсөн гадаад API тохируулагдаагүй байна.'
              : 'Statistics provider unavailable.')
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveManualEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusSuccess(null);
    const cleanNick = manualNickname.trim();
    if (cleanNick.length < 2 || cleanNick.length > 32) {
      setStatusError(
        isMn ? 'Хоч нэр 2–32 тэмдэгт байх ёстой.' : 'Nickname must be 2–32 characters.'
      );
      return;
    }
    setBusyAction('manual');
    try {
      const res = await refreshStandoffAccount({
        nickname: cleanNick,
        avatarUrl: manualAvatarUrl.trim(),
      });
      if (res.ok) {
        setEditingManual(false);
        setStatusSuccess(
          isMn
            ? 'Профайл шинэчлэгдлээ (Баталгаажаагүй төлөвт).'
            : 'Profile updated (remains Unverified).'
        );
      } else {
        setStatusError(res.error ?? (isMn ? 'Шинэчлэл амжилтгүй.' : 'Update failed.'));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    setBusyAction('disconnect');
    try {
      const res = await disconnectStandoffAccount();
      if (res.ok) {
        setEditingManual(false);
        setStatusSuccess(
          isMn
            ? 'Standoff 2 бүртгэлийн холболт салгагдлаа.'
            : 'Standoff 2 account disconnected.'
        );
      } else {
        setStatusError(
          res.error ??
            (isMn ? 'Салгахад алдаа гарлаа.' : 'Failed to disconnect Standoff 2 account.')
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const statEntries = (stats: StandoffAvailableStats) => {
    const items: { label: string; value: string }[] = [];
    if (typeof stats.playerLevel === 'number') {
      items.push({ label: isMn ? 'Тоглоомын түвшин' : 'Player Level', value: `Lv.${stats.playerLevel}` });
    }
    if (typeof stats.rankOrRating === 'string' && stats.rankOrRating.trim()) {
      items.push({ label: isMn ? 'Цол / Рэйтинг' : 'Rank / Rating', value: stats.rankOrRating });
    }
    if (typeof stats.matchesPlayed === 'number') {
      items.push({ label: isMn ? 'Нийт тоглолт' : 'Matches', value: String(stats.matchesPlayed) });
    }
    if (typeof stats.wins === 'number') {
      items.push({ label: isMn ? 'Хожил' : 'Wins', value: String(stats.wins) });
    }
    if (typeof stats.winRatePct === 'number') {
      items.push({ label: isMn ? 'Хожлын хувь' : 'Win Rate', value: `${stats.winRatePct}%` });
    }
    if (typeof stats.kdRatio === 'number') {
      items.push({ label: 'K/D', value: stats.kdRatio.toFixed(2) });
    }
    if (typeof stats.kills === 'number') {
      items.push({ label: isMn ? 'Устгал' : 'Kills', value: String(stats.kills) });
    }
    if (typeof stats.deaths === 'number') {
      items.push({ label: isMn ? 'Үхэл' : 'Deaths', value: String(stats.deaths) });
    }
    if (typeof stats.headshotPct === 'number') {
      items.push({ label: 'HS %', value: `${stats.headshotPct}%` });
    }
    return items;
  };

  const realStats = linkedAccount ? statEntries(linkedAccount.availableStats ?? {}) : [];

  return (
    <section className="surface-panel p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#26262b]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#FF5500]/15 border border-[#FF5500]/35 flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4 text-[#FF5500]" />
          </div>
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-white">
              STANDOFF 2 ACCOUNT
            </h3>
            <p className="text-[11px] text-[#94a3b8]">
              {providerConfigured
                ? isMn
                  ? `Зөвшөөрөгдсөн API: ${standoffAccountProvider.providerName ?? 'Идэвхтэй'}`
                  : `Authorized Provider: ${standoffAccountProvider.providerName ?? 'Active'}`
                : isMn
                ? 'Бодит UID холболт · Axlebolt-ийн нээлттэй API байхгүй тул модератор скриншотоор баталгаажуулна'
                : 'Real Player ID linking · Verified via screenshot moderation (no unverified or fake stats)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {linkedAccount ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/12 border border-emerald-500/35 text-emerald-400 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isMn ? 'Холбогдсон' : 'Connected'}
              </span>

              {isLinkedVerified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FF5500]/12 border border-[#FF5500]/40 text-[#FF5500] whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {linkedAccount.sourceType === 'provider'
                    ? isMn
                      ? 'Баталгаажсан (Албан ёсны API)'
                      : 'Verified (Official API)'
                    : isMn
                    ? 'Баталгаажсан (Модератор)'
                    : 'Verified (Moderation)'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/35 text-amber-300 whitespace-nowrap">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {isMn ? 'Хэрэглэгч оруулсан · Баталгаажаагүй' : 'User-Submitted · Unverified'}
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[#94a3b8]">
              {isMn ? 'Холбогдоогүй' : 'Not connected'}
            </span>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {statusError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <span>{statusError}</span>
        </div>
      )}

      {statusSuccess && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>{statusSuccess}</span>
        </div>
      )}

      {/* CONNECTED STATE */}
      {linkedAccount && (
        <div className="space-y-4">
          <div className="surface-sunken flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {linkedAccount.avatarUrl ? (
                <AvatarDisplay src={linkedAccount.avatarUrl} alt={linkedAccount.nickname} size="lg" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-[#131316] border border-[#26262b] flex items-center justify-center font-display font-bold text-base text-[#FF5500] shrink-0">
                  {linkedAccount.nickname.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-lg font-bold text-white truncate">
                    {linkedAccount.nickname}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      isLinkedVerified ? 'text-[#FF5500]' : 'text-amber-300'
                    }`}
                  >
                    {linkedAccount.sourceType === 'provider'
                      ? linkedAccount.providerName || 'Authorized Provider'
                      : isLinkedVerified
                      ? isMn
                        ? 'Бодит UID · Админ баталгаажуулсан'
                        : 'Real UID · Admin Verified'
                      : isMn
                      ? 'Хэрэглэгч оруулсан (Баталгаажаагүй)'
                      : 'User-Submitted (Unverified)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#94a3b8]">
                  <button
                    type="button"
                    onClick={() => handleCopyUid(linkedAccount.gameUid)}
                    className="inline-flex items-center gap-1.5 font-mono-tabular text-white hover:text-[#FF5500] transition-colors cursor-pointer"
                  >
                    <span>UID: {linkedAccount.gameUid}</span>
                    {copiedUid ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#94a3b8]" />
                    )}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isMn ? 'Шинэчлэгдсэн:' : 'Last updated:'}{' '}
                    <span className="text-[#cbd5e1]">
                      {new Date(linkedAccount.updatedAt).toLocaleString(isMn ? 'mn-MN' : 'en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {isOwnProfile && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {providerConfigured && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRefresh()}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg disabled:opacity-50 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {busyAction === 'refresh' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF5500]" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#FF5500]" />
                    )}
                    <span>{isMn ? 'Шинэчлэх' : 'Refresh'}</span>
                  </button>
                )}

                {isLinkedManual && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => {
                      setManualNickname(linkedAccount.nickname);
                      setManualAvatarUrl(linkedAccount.avatarUrl ?? '');
                      setEditingManual((prev) => !prev);
                    }}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg disabled:opacity-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{isMn ? 'Засах' : 'Edit'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDisconnect()}
                  className="btn-danger-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg disabled:opacity-50 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {busyAction === 'disconnect' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlink className="w-3.5 h-3.5" />
                  )}
                  <span>{isMn ? 'Салгах' : 'Disconnect'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Inline Manual Edit Form */}
          {isOwnProfile && editingManual && (
            <form
              onSubmit={(e) => void handleSaveManualEdit(e)}
              className="surface-sunken p-4 border-[#FF5500]/35 space-y-3"
            >
              <div className="text-xs font-bold text-white">
                {isMn
                  ? 'Standoff 2 профайл засах (Засвар хийвэл дахин баталгаажуулалт шаардана)'
                  : 'Edit Standoff 2 Profile (Resets status to Unverified)'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#94a3b8] mb-1">
                    {isMn ? 'Standoff 2 Хоч нэр *' : 'Standoff 2 Nickname *'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={manualNickname}
                    onChange={(e) => setManualNickname(e.target.value)}
                    placeholder={isMn ? 'Тоглоомын бодит нэр' : 'In-game nickname'}
                    className="input-arena w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94a3b8] mb-1">
                    {isMn ? 'Аватар зураг (сонголтоор)' : 'Avatar Image URL (optional)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleManualAvatarUpload(e)}
                      className="hidden"
                    />
                    <input
                      type="url"
                      value={manualAvatarUrl.startsWith('data:') ? '' : manualAvatarUrl}
                      onChange={(e) => setManualAvatarUrl(e.target.value)}
                      placeholder="https://..."
                      className="input-arena flex-1 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-secondary px-2.5 py-2 rounded-lg text-xs cursor-pointer"
                      title={isMn ? 'Зураг оруулах' : 'Upload photo'}
                    >
                      <Upload className="w-3.5 h-3.5 text-[#FF5500]" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingManual(false)}
                  className="btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                >
                  {isMn ? 'Болих' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="cta-primary px-4 py-1.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-xs font-bold text-white cursor-pointer"
                >
                  {busyAction === 'manual'
                    ? isMn
                      ? 'Хадгалж байна...'
                      : 'Saving...'
                    : isMn
                    ? 'Хадгалах'
                    : 'Save Profile'}
                </button>
              </div>
            </form>
          )}

          {/* Available Statistics (Verified External API only; never invented) */}
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#94a3b8]">
              {isMn ? 'Гадаад тоглоомын статистик' : 'External Game Statistics'}
            </div>

            {realStats.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {realStats.map((stat) => (
                  <div
                    key={stat.label}
                    className="surface-sunken p-3"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">
                      {stat.label}
                    </div>
                    <div className="font-display text-base font-bold font-mono-tabular text-white mt-0.5">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="surface-sunken p-3.5 text-xs text-[#94a3b8] flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#FF5500] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">
                    {isMn
                      ? 'Гадаад статистик үйлчилгээ боломжгүй:'
                      : 'Statistics provider unavailable:'}
                  </span>{' '}
                  {isMn
                    ? 'Axlebolt-ийн албан ёсны API холбогдоогүй тул хуурамч тоо үүсгэхгүй. Таны бодит тоглолтын ELO болон K/D статистик зөвхөн MONGOL FACEIT-ийн баталгаажсан тоглолтуудаас тооцогдоно.'
                    : 'No authorized external Standoff 2 stats API is connected. Unavailable values are omitted—only verified MONGOL FACEIT match stats are recorded.'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NOT CONNECTED STATE */}
      {!linkedAccount && !isOwnProfile && (
        <p className="text-xs text-[#94a3b8]">
          {isMn
            ? 'Энэ тоглогч Standoff 2 бүртгэлээ хараахан холбоогүй байна.'
            : 'This player has not linked a Standoff 2 account yet.'}
        </p>
      )}

      {!linkedAccount && isOwnProfile && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-white">
                {isMn ? 'Standoff 2 ID Холбох' : 'Connect Standoff 2'}
              </div>
              <p className="text-xs text-[#94a3b8]">
                {isMn
                  ? 'Тоглоомын бодит UID-аа оруулж холбоно уу. Бид хэзээ ч тоглоомын нууц үг, имэйл нууц үг эсвэл нэвтрэх токен шаардахгүй.'
                  : 'Link using your real Standoff 2 player UID only. We never ask for passwords or session tokens.'}
              </p>
            </div>

            {providerConfigured && (
              <div className="segmented-shell inline-flex items-center gap-1 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setConnectTab('manual')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectTab === 'manual'
                      ? 'bg-[#FF5500] text-white'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Миний UID' : 'Submit Player ID'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConnectTab('provider')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectTab === 'provider'
                      ? 'bg-[#FF5500] text-white'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Албан ёсны API' : 'Authorized API'}</span>
                </button>
              </div>
            )}
          </div>

          {providerConfigured && connectTab === 'provider' ? (
            <form
              onSubmit={(e) => void handleConnectProvider(e)}
              className="surface-sunken p-4 flex flex-col sm:flex-row gap-2.5"
            >
              <div className="flex-1">
                <label htmlFor="so2-uid-input" className="sr-only">
                  Standoff 2 UID
                </label>
                <input
                  id="so2-uid-input"
                  type="text"
                  inputMode="numeric"
                  value={uidInput}
                  onChange={(e) => setUidInput(e.target.value)}
                  placeholder={
                    isMn ? 'Standoff 2 UID (ж.нь: 214890312)' : 'Enter Standoff 2 UID (e.g. 214890312)'
                  }
                  className="input-arena w-full px-3.5 py-2.5 text-sm font-mono-tabular placeholder-[#64748b]"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="cta-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white font-display text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'connect' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>{isMn ? 'API-аар холбох' : 'Connect'}</span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => void handleConnectManual(e)}
              className="surface-sunken p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[#94a3b8] mb-1">
                    {isMn ? 'Standoff 2 UID *' : 'Standoff 2 Player UID *'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={uidInput}
                    onChange={(e) => setUidInput(e.target.value)}
                    placeholder="214890312"
                    className="input-arena w-full px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94a3b8] mb-1">
                    {isMn ? 'Standoff 2 Хоч нэр *' : 'Standoff 2 Nickname *'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={manualNickname}
                    onChange={(e) => setManualNickname(e.target.value)}
                    placeholder={isMn ? 'Тоглоомын хоч нэр' : 'In-game nickname'}
                    className="input-arena w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94a3b8] mb-1">
                    {isMn ? 'Профайлын зураг (сонголтоор)' : 'Avatar URL or Photo (optional)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleManualAvatarUpload(e)}
                      className="hidden"
                    />
                    <input
                      type="url"
                      value={manualAvatarUrl.startsWith('data:') ? '' : manualAvatarUrl}
                      onChange={(e) => setManualAvatarUrl(e.target.value)}
                      placeholder="https://..."
                      className="input-arena flex-1 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-secondary px-2.5 py-2 rounded-lg text-xs cursor-pointer"
                      title={isMn ? 'Зураг оруулах' : 'Upload image'}
                    >
                      <Upload className="w-3.5 h-3.5 text-[#FF5500]" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-amber-300">
                  {isMn
                    ? 'Хадгалсны дараа "Баталгаажуулалт" табаар тоглоомын профилын скриншот илгээж баталгаажуулна уу.'
                    : 'Marked Unverified until reviewed via the Verification tab with your in-game profile screenshot.'}
                </span>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="cta-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {busyAction === 'manual' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isMn ? 'Миний Standoff 2 ID хадгалах' : 'Save Player ID'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {uidInput.trim().length > 0 && !isUidValid && (
            <p className="text-[11px] text-amber-400">
              {isMn
                ? 'UID нь 5–15 оронтой зөвхөн тоо байх ёстой.'
                : 'UID must be 5–15 numeric digits.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
