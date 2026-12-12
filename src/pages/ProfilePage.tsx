import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Crown,
  Edit3,
  Flame,
  Link2,
  MessageSquare,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Swords,
  Trophy,
  Upload,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { ASSETS, AVATAR_PRESETS, STANDOFF_MAPS } from '../data/gameAssets';
import {
  ACHIEVEMENTS_CATALOG,
  INVENTORY_CATALOG,
  MISSIONS_CATALOG,
  computeLevelInfo,
} from '../data/esportsCatalog';
import { usePlatform } from '../context/PlatformContext';
import { processAvatarFile } from '../lib/avatarUpload';
import {
  getKdRatio,
  getModeMeta,
  getRankTier,
  getWinRate,
  isModerator,
  isOwnerAdmin,
  isPlayerVip,
} from '../types/platform';
import { AvatarDisplay, SafeImage } from '../components/AvatarDisplay';
import { MapPerformanceChart } from '../components/MapPerformanceChart';
import { RankBadge } from '../components/RankBadge';
import { StandoffAccountCard } from '../components/StandoffAccountCard';
import { EmptyState, ErrorBanner } from '../components/StateViews';

type ProfileTab = 'overview' | 'matches' | 'progression' | 'inventory' | 'verification';

export const ProfilePage: React.FC = () => {
  const {
    language,
    currentUser,
    players,
    teams,
    matches,
    inspectedPlayerId,
    xpTransactions,
    playerMissions,
    playerInventory,
    verificationRequests,
    standoffAccounts,
    friendIds,
    updateProfile,
    setActivePage,
    setActiveMatchById,
    claimMission,
    equipInventoryItem,
    submitPlayerVerification,
    sendFriendRequest,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [copiedId, setCopiedId] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'verified' | 'pending_verification'>('all');
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);
  const [draftAvatar, setDraftAvatar] = useState('');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);
  const [invCategory, setInvCategory] = useState<'all' | 'badge' | 'frame' | 'trophy' | 'decoration'>('all');
  const [verifyStandoffId, setVerifyStandoffId] = useState('');
  const [verifyProofUrl, setVerifyProofUrl] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [hoveredEloIdx, setHoveredEloIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const verifyFileRef = useRef<HTMLInputElement | null>(null);
  const isMn = language === 'mn';

  const profile = useMemo(() => {
    if (inspectedPlayerId) {
      return players.find((p) => p.id === inspectedPlayerId) ?? currentUser;
    }
    return currentUser;
  }, [inspectedPlayerId, players, currentUser]);

  if (!profile) {
    return (
      <EmptyState
        title={isMn ? 'Тоглогчийн профайл сонгогдоогүй байна' : 'No Player Profile Selected'}
        description={
          isMn
            ? 'Өөрийн ELO үзүүлэлт, тоглолтын түүх болон багийн мэдээллийг харахын тулд нэвтэрнэ үү, эсвэл Чансаа хэсгээс тоглогч сонгоно уу.'
            : 'Sign in to view your Standoff 2 competitive rating, match history, and team roster, or select any player from the Rankings leaderboard.'
        }
        actionLabel={isMn ? 'Google-ээр нэвтрэх' : 'Sign In with Google'}
        onAction={() => setActivePage('login')}
      />
    );
  }

  const isOwnProfile = currentUser?.id === profile.id;
  const playerTeam = teams.find((t) => t.id === profile.teamId) ?? null;
  const winRate = getWinRate(profile.wins, profile.matchesPlayed);
  const kd = getKdRatio(profile.kills, profile.deaths);
  const rankTier = getRankTier(profile.elo);
  const rankGlowRgb =
    rankTier === 'Mongol Challenger'
      ? '255, 85, 0'
      : rankTier === 'Master'
      ? '192, 132, 252'
      : rankTier === 'Diamond'
      ? '56, 189, 248'
      : rankTier === 'Platinum'
      ? '45, 212, 191'
      : rankTier === 'Gold'
      ? '255, 204, 0'
      : '161, 161, 170';
  const levelInfo = computeLevelInfo(profile.xp ?? 0);
  const equippedBadge = profile.equippedBadgeId
    ? INVENTORY_CATALOG.find((x) => x.id === profile.equippedBadgeId) ?? null
    : null;
  const showcasedTrophies = (profile.showcaseTrophyIds ?? [])
    .map((id) => INVENTORY_CATALOG.find((x) => x.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const ownedItems = playerInventory.filter((inv) => inv.playerId === profile.id);
  const myVerificationReqs = verificationRequests.filter((v) => v.playerId === profile.id);
  const linkedStandoffAccount = standoffAccounts.find((a) => a.userId === profile.id) ?? null;

  const playerRankPosition =
    [...players]
      .filter((p) => !p.isBanned)
      .sort((a, b) => b.elo - a.elo)
      .findIndex((p) => p.id === profile.id) + 1;

  const losses = Math.max(0, profile.matchesPlayed - profile.wins);

  const playerMatches = matches
    .filter((m) => m.players.some((slot) => slot.playerId === profile.id))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filteredMatches = playerMatches.filter((m) => {
    if (historyFilter === 'all') return true;
    return m.status === historyFilter;
  });

  const verifiedPlayerMatches = playerMatches.filter(
    (m) => m.status === 'verified' && m.teamAScore !== null && m.teamBScore !== null
  );

  const recentForm = verifiedPlayerMatches.slice(0, 5).map((m) => {
    const slot = m.players.find((s) => s.playerId === profile.id);
    const teamAWon = (m.teamAScore ?? 0) > (m.teamBScore ?? 0);
    const won = slot
      ? (slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon)
      : false;
    return { id: m.id, won };
  });

  let winStreak = 0;
  for (const m of verifiedPlayerMatches) {
    const slot = m.players.find((s) => s.playerId === profile.id);
    const teamAWon = (m.teamAScore ?? 0) > (m.teamBScore ?? 0);
    const won = slot
      ? (slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon)
      : false;
    if (won) winStreak += 1;
    else break;
  }

  const totalAssists = playerMatches.reduce((sum, m) => {
    const slot = m.players.find((s) => s.playerId === profile.id);
    return sum + (slot?.assists ?? 0);
  }, 0);

  const lastActivityIso = playerMatches[0]?.createdAt ?? profile.lastSeenAt ?? null;
  const lastPlayedLabel = lastActivityIso
    ? new Date(lastActivityIso).toLocaleDateString(isMn ? 'mn-MN' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '—';

  const peakElo = Math.max(
    profile.elo,
    ...(profile.recentEloHistory.length > 0 ? profile.recentEloHistory : [profile.elo])
  );

  // Next Rank Division progression using exact platform getRankTier boundaries
  const tierBrackets = [
    { min: 0, max: 1150, nextName: 'Gold' },
    { min: 1150, max: 1400, nextName: 'Platinum' },
    { min: 1400, max: 1650, nextName: 'Diamond' },
    { min: 1650, max: 1900, nextName: 'Master' },
    { min: 1900, max: 2200, nextName: 'Mongol Challenger' },
  ];
  const currentBracket = tierBrackets.find((b) => profile.elo < b.max) ?? null;
  const nextTierName = currentBracket ? currentBracket.nextName : null;
  const eloToNext = currentBracket ? Math.max(0, currentBracket.max - profile.elo) : 0;
  const tierProgressPct = currentBracket
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(
            ((profile.elo - currentBracket.min) / (currentBracket.max - currentBracket.min)) * 100
          )
        )
      )
    : 100;

  // SVG ELO trend path calculation
  const history = profile.recentEloHistory.length > 0 ? profile.recentEloHistory : [profile.elo];
  const netEloDelta = history.length > 1 ? history[history.length - 1] - history[0] : 0;
  const minElo = Math.min(...history) - 20;
  const maxElo = Math.max(...history) + 20;
  const range = Math.max(40, maxElo - minElo);
  const svgPoints = history
    .map((val, i) => {
      const x = history.length === 1 ? 150 : (i / (history.length - 1)) * 300;
      const y = 76 - ((val - minElo) / range) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const handleCopyId = () => {
    navigator.clipboard?.writeText(profile.standoffId).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const openAvatarEditor = () => {
    setAvatarError(null);
    setAvatarSuccess(null);
    setDraftAvatar(profile.avatarUrl);
    setCustomUrlInput(profile.avatarUrl.startsWith('https://') ? profile.avatarUrl : '');
    setAvatarEditorOpen((prev) => !prev);
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarSuccess(null);
    const processed = await processAvatarFile(file, isMn);
    if (!processed.ok) {
      setAvatarError(processed.error);
      return;
    }
    setDraftAvatar(processed.dataUrl);
    setCustomUrlInput('');
  };

  const handleVerifyFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const processed = await processAvatarFile(file, isMn);
    if (!processed.ok) {
      setActionMsg({ ok: false, text: processed.error });
      return;
    }
    setVerifyProofUrl(processed.dataUrl);
  };

  const handleSaveAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    setAvatarError(null);
    setAvatarSuccess(null);
    const targetAvatar = (customUrlInput.trim() || draftAvatar).trim();
    if (!targetAvatar) {
      setAvatarError(isMn ? 'Зураг сонгоно уу.' : 'Please select or upload an avatar image.');
      return;
    }
    setAvatarSaving(true);
    try {
      const res = await updateProfile({ avatarUrl: targetAvatar });
      if (!res.ok) {
        setAvatarError(res.error ?? (isMn ? 'Зураг хадгалж чадсангүй.' : 'Failed to save avatar.'));
      } else {
        setAvatarSuccess(isMn ? 'Профайлын зураг шинэчлэгдлээ.' : 'Profile photo updated.');
        setAvatarEditorOpen(false);
      }
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleToggleTrophy = async (itemId: string) => {
    const current = profile.showcaseTrophyIds ?? [];
    const next = current.includes(itemId)
      ? current.filter((x) => x !== itemId)
      : [...current, itemId].slice(0, 3);
    const res = await equipInventoryItem({ slot: 'trophies', trophyIds: next });
    setActionMsg({
      ok: res.ok,
      text: res.ok ? (isMn ? 'Цомын самбар шинэчлэгдлээ.' : 'Showcased trophies updated.') : res.error ?? 'Failed.',
    });
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyProofUrl.trim()) {
      setActionMsg({ ok: false, text: isMn ? 'Профайлын скриншот оруулна уу.' : 'Screenshot proof is required.' });
      return;
    }
    setVerifyBusy(true);
    const res = await submitPlayerVerification({
      standoffId: (verifyStandoffId || profile.standoffId).trim(),
      proofImageUrl: verifyProofUrl.trim(),
      verificationCode: `SO2-${profile.mongolFaceitId ?? 'MN'}`,
    });
    setVerifyBusy(false);
    setActionMsg({
      ok: res.ok,
      text: res.ok
        ? isMn
          ? 'Баталгаажуулах хүсэлт модератор руу илгээгдлээ.'
          : 'Verification request submitted for moderator review.'
        : res.error ?? 'Submission failed.',
    });
    if (res.ok) setVerifyProofUrl('');
  };

  return (
    <div className="space-y-5">
      {inspectedPlayerId && inspectedPlayerId !== currentUser?.id && (
        <button
          type="button"
          onClick={() => setActivePage('rankings')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a3a3a3] hover:text-[#f1f1f1] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isMn ? 'Монгол Чансаа руу буцах' : 'Back to Mongolia Rankings'}</span>
        </button>
      )}

      {avatarSuccess && (
        <div className="p-3.5 rounded-xl bg-[#0f1f0f] border border-[#60d480]/35 text-xs text-[#60d480] flex items-center justify-between gap-3">
          <span>{avatarSuccess}</span>
          <button
            type="button"
            onClick={() => setAvatarSuccess(null)}
            className="text-[#a3a3a3] hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {actionMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionMsg.ok
              ? 'bg-[#0f1f0f] border-[#60d480]/35 text-[#60d480]'
              : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-[#a3a3a3] hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Player Overview Header Card */}
      <section
        className={`relative surface-panel overflow-hidden ${
          profile.equippedDecorationId === 'deco_steppe_banner'
            ? 'border-[#FF5500]/65 shadow-[0_20px_50px_-30px_rgba(255,85,0,0.45)]'
            : ''
        }`}
      >
        <div
          className="relative z-20 h-[2px] w-full"
          style={{
            background: isPlayerVip(profile)
              ? 'linear-gradient(90deg, rgba(255,204,0,0.12) 0%, #ffcc00 50%, rgba(255,204,0,0.12) 100%)'
              : isModerator(profile)
              ? 'linear-gradient(90deg, rgba(56,189,248,0.12) 0%, #38bdf8 50%, rgba(56,189,248,0.12) 100%)'
              : 'linear-gradient(90deg, rgba(255,85,0,0.12) 0%, #FF5500 50%, rgba(255,85,0,0.12) 100%)',
          }}
          aria-hidden="true"
        />
        <SafeImage
          src={ASSETS.heroArena}
          alt="Player profile backdrop"
          fallbackLabel=""
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hidden md:block absolute inset-y-0 right-0 w-80 pointer-events-none select-none"
        >
          <SafeImage
            src={ASSETS.charCompetitiveCt}
            alt=""
            fallbackLabel=""
            className="w-full h-full object-cover object-top opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#131316] via-[#131316]/70 to-transparent" />
        </div>
        <div className="arena-grid-bg absolute inset-0 opacity-30 pointer-events-none" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#131316]/92 to-[#131316]/80 pointer-events-none" />

        <div className="relative z-10 p-5 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0 flex-1">
              <div
                className={`relative shrink-0 self-start rounded-full ${
                  profile.isOnline ? 'ring-2 ring-[#60d480]/75 ring-offset-2 ring-offset-[#09090b]' : ''
                }`}
              >
                <AvatarDisplay
                  src={profile.avatarUrl}
                  alt={profile.username}
                  size="xl"
                  frameId={profile.equippedFrameId}
                />
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={openAvatarEditor}
                    title={isMn ? 'Зураг солих' : 'Change Photo'}
                    aria-label={isMn ? 'Зураг солих' : 'Change Photo'}
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#ff5500] hover:bg-[#ff6a1f] border-2 border-[#09090b] text-white flex items-center justify-center shadow cursor-pointer transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A1A1AA]">
                  <span className="font-mono-tabular font-bold uppercase tracking-wider text-[#FF5500]">
                    LEVEL {levelInfo.level}
                  </span>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#F4F4F6]">
                    {isMn ? 'Байр' : 'Rank'} #{playerRankPosition > 0 ? playerRankPosition : '—'}
                  </span>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <span className="font-semibold text-[#D4D4D8]">
                    {profile.region || 'MN'}
                  </span>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <span className="font-mono-tabular text-[#A1A1AA]">
                    {profile.mongolFaceitId ?? 'MF-000000'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight truncate">
                    {profile.username}
                  </h2>
                  {profile.isVerifiedPlayer && (
                    <span
                      title={isMn ? 'Баталгаажсан Standoff 2 тоглогч' : 'Verified Standoff 2 Account'}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#60d480]"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>{isMn ? 'Баталгаажсан' : 'Verified'}</span>
                    </span>
                  )}
                  {isPlayerVip(profile) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-[#ffcc00]">
                      <Crown className="w-3.5 h-3.5" />
                      <span>
                        {profile.isPremium || (profile.premiumExpiresAt ?? 0) > Date.now()
                          ? 'PREMIUM'
                          : 'VIP'}
                      </span>
                    </span>
                  )}
                  {isOwnerAdmin(profile) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[#ff5500]">
                      <Shield className="w-3.5 h-3.5" />
                      <span>ADMIN</span>
                    </span>
                  )}
                  {isModerator(profile) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-bold text-[#38bdf8]">
                      <Shield className="w-3.5 h-3.5" />
                      <span>MOD</span>
                    </span>
                  )}
                  {profile.customTitle && (
                    <span className="text-xs font-mono-tabular font-bold text-[#ff5500]">
                      [{profile.customTitle}]
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A1A1AA]">
                  {linkedStandoffAccount || profile.standoffId ? (
                    <>
                      <button
                        type="button"
                        onClick={handleCopyId}
                        className="inline-flex items-center gap-1.5 font-mono-tabular text-[#D4D4D8] hover:text-white cursor-pointer"
                      >
                        <span>SO2 UID: {linkedStandoffAccount?.gameUid ?? profile.standoffId}</span>
                        {copiedId ? (
                          <Check className="w-3.5 h-3.5 text-[#60d480]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        )}
                      </button>
                      <span aria-hidden="true" className="text-[#525252]">
                        ·
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#94a3b8]">
                        {isMn ? 'Standoff 2 UID холбогдоогүй' : 'Standoff 2 UID not linked'}
                      </span>
                      <span aria-hidden="true" className="text-[#525252]">
                        ·
                      </span>
                    </>
                  )}
                  <span className="inline-flex items-center gap-1 text-[#94a3b8]">
                    <Clock className="w-3.5 h-3.5 text-[#94a3b8]" />
                    <span>
                      {isMn ? 'Сүүлийн идэвх:' : 'Last played:'}{' '}
                      <span className="font-mono-tabular text-[#E4E4E7]">{lastPlayedLabel}</span>
                    </span>
                  </span>
                  {equippedBadge && (
                    <>
                      <span aria-hidden="true" className="text-[#525252]">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#FF5500] font-semibold">
                        <Award className="w-3.5 h-3.5" />
                        <span>{isMn ? equippedBadge.nameMn : equippedBadge.nameEn}</span>
                      </span>
                    </>
                  )}
                </div>

                {/* XP Progress Bar */}
                <div className="pt-1.5 max-w-md space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#A1A1AA]">
                    <span>
                      {levelInfo.xp.toLocaleString()} XP
                    </span>
                    <span>
                      {levelInfo.xpIntoLevel}/{levelInfo.xpNeededForNext} XP → Lv.{levelInfo.level + 1}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#FF5500] to-[#ff7b33] transition-all duration-300"
                      style={{ width: `${levelInfo.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Rank & ELO Rating Inset Box */}
            <div
              tabIndex={0}
              className="elo-rank-card-glow lg:min-w-[238px] rounded-xl bg-[#0b0b0e]/95 border border-[#27272e] px-5 py-4 flex lg:flex-col items-center lg:items-stretch justify-between gap-3.5 shrink-0 overflow-hidden cursor-default focus:outline-none"
              style={
                {
                  '--glow-rgb': rankGlowRgb,
                  backgroundImage: `radial-gradient(circle at top right, rgba(${rankGlowRgb}, 0.14), transparent 65%)`,
                } as React.CSSProperties
              }
            >
              <div className="flex items-center lg:justify-between gap-2.5">
                <span className="rank-emblem-hover inline-flex">
                  <RankBadge elo={profile.elo} size="md" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E4E4E7]">
                  {rankTier}
                </span>
              </div>

              <div className="text-right lg:text-left">
                <div
                  className="font-display text-3xl sm:text-[38px] font-bold font-mono-tabular leading-none"
                  style={{ color: `rgb(${rankGlowRgb})` }}
                >
                  {profile.elo}
                  <span className="text-xs font-semibold text-[#A1A1AA] ml-1.5">ELO</span>
                </div>
                <div className="text-[11px] font-mono-tabular text-[#A1A1AA] mt-1.5">
                  {isMn ? 'Дээд' : 'Peak'} {peakElo} · {profile.wins}W-{losses}L
                </div>
              </div>

              <div className="hidden lg:block pt-2 border-t border-[#202027] space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#A1A1AA]">
                  <span className="uppercase tracking-wider">
                    {nextTierName ? `→ ${nextTierName}` : isMn ? 'Дээд зэрэглэл' : 'Top Division'}
                  </span>
                  <span className="text-[#E4E4E7] font-semibold">
                    {nextTierName
                      ? isMn
                        ? `${eloToNext} ELO дутуу`
                        : `${eloToNext} ELO left`
                      : 'MAX TIER'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${tierProgressPct}%`,
                      background: `linear-gradient(90deg, rgb(${rankGlowRgb}), #ffcc00)`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isOwnProfile && currentUser && !friendIds.includes(profile.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await sendFriendRequest(profile.id);
                    setActionMsg({
                      ok: res.ok,
                      text: res.ok
                        ? isMn
                          ? 'Найзын хүсэлт илгээгдлээ.'
                          : 'Friend request sent.'
                        : res.error ?? 'Failed.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-[#f1f1f1] cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#FF5500]" />
                  <span>{isMn ? 'Найз нэмэх' : 'Add Friend'}</span>
                </button>
              )}
              {!isOwnProfile && currentUser && (
                <button
                  type="button"
                  onClick={() => setActivePage('social')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-[#f1f1f1] cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Чат' : 'Message'}</span>
                </button>
              )}
              {isOwnProfile && (
                <>
                  <button
                    type="button"
                    onClick={openAvatarEditor}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-[#f1f1f1] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#ff5500]" />
                    <span>{isMn ? 'Зураг солих' : 'Change Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('login')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-[#f1f1f1] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isMn ? 'Бүртгэл засах' : 'Edit Account'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setActivePage('play')}
                className="cta-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white font-display text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>{isMn ? 'Тоглох' : 'Play Now'}</span>
              </button>
            </div>

            {showcasedTrophies.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#d4d4d4]">
                <span className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
                  {isMn ? 'Цомууд:' : 'Trophies:'}
                </span>
                {showcasedTrophies.map((t) => (
                  <span key={t.id} className="inline-flex items-center gap-1 font-semibold text-white">
                    <Trophy className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{isMn ? t.nameMn : t.nameEn}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Profile Sub-Navigation Bar */}
      <div className="max-w-full overflow-x-auto pb-1">
        <div className="segmented-shell inline-flex items-center gap-1">
          {(
            [
              { id: 'overview' as ProfileTab, label: isMn ? 'Ерөнхий' : 'Overview' },
              {
                id: 'matches' as ProfileTab,
                label: isMn ? `Тоглолтууд (${playerMatches.length})` : `Matches (${playerMatches.length})`,
              },
              ...(isOwnProfile
                ? [
                    { id: 'progression' as ProfileTab, label: isMn ? 'Даалгавар & XP' : 'Missions & XP' },
                    {
                      id: 'inventory' as ProfileTab,
                      label: isMn ? `Инвентар (${ownedItems.length})` : `Inventory (${ownedItems.length})`,
                    },
                    { id: 'verification' as ProfileTab, label: isMn ? 'Баталгаажуулалт' : 'Verification' },
                  ]
                : [
                    {
                      id: 'inventory' as ProfileTab,
                      label: isMn ? `Шагнал (${ownedItems.length})` : `Awards (${ownedItems.length})`,
                    },
                  ]),
            ]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#FF5500] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Custom Avatar Editor */}
      {isOwnProfile && avatarEditorOpen && (
        <form
          onSubmit={(e) => void handleSaveAvatar(e)}
          className="p-5 sm:p-6 surface-panel border-[#ff5500]/45 space-y-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#f1f1f1]">
                {isMn ? 'Профайлын зураг солих' : 'Change Profile Avatar'}
              </h3>
              <p className="text-xs text-[#a3a3a3] mt-0.5">
                {isMn
                  ? 'Өөрийн төхөөрөмжөөс зураг оруулах, зургийн холбоос тавих эсвэл бэлэн аватараас сонгоно уу.'
                  : 'Upload a custom image from your device, paste an https:// URL, or pick a preset avatar.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAvatarEditorOpen(false)}
              className="p-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#26262b] text-[#a1a1aa] hover:text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {avatarError && (
            <ErrorBanner message={avatarError} onDismiss={() => setAvatarError(null)} />
          )}

          <div className="surface-sunken flex flex-col sm:flex-row sm:items-center gap-4 p-4">
            <AvatarDisplay
              src={customUrlInput.trim() || draftAvatar || profile.avatarUrl}
              alt={profile.username}
              size="xl"
            />
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleAvatarFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Компьютер / Утаснаас зураг оруулах' : 'Upload Photo from Device'}</span>
                </button>
                <span className="text-[11px] text-[#94a3b8]">
                  PNG, JPG, WEBP, GIF
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Link2 className="w-3.5 h-3.5 text-[#a3a3a3] shrink-0" />
                <input
                  type="url"
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="input-arena flex-1 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#d4d4d4] mb-2">
              {isMn ? 'Эсвэл бэлэн аватаруудаас сонгох' : 'Or Choose a Preset Avatar'}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {AVATAR_PRESETS.map((preset) => {
                const selected = !customUrlInput.trim() && draftAvatar === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCustomUrlInput('');
                      setDraftAvatar(preset.url);
                    }}
                    className={`p-2 rounded-lg border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#ff5500]/15 border-[#ff5500]'
                        : 'bg-[#0b0b0d] border-[#26262b] hover:border-[#3f3f46]'
                    }`}
                  >
                    <AvatarDisplay src={preset.url} alt={preset.label} size="md" />
                    <span className="text-[11px] text-[#d4d4d4] truncate w-full text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#26262b]">
            <button
              type="button"
              onClick={() => setAvatarEditorOpen(false)}
              className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {isMn ? 'Болих' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={avatarSaving}
              className="cta-primary px-5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white font-display text-xs font-bold tracking-wide cursor-pointer"
            >
              {avatarSaving
                ? isMn
                  ? 'Хадгалж байна...'
                  : 'Saving...'
                : isMn
                ? 'Зураг хадгалах'
                : 'Save Photo'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Unified 6-Column Competitive Metrics Command Strip */}
          <section className="surface-panel grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#222229] overflow-hidden">
            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'Чансааны байр' : 'Leaderboard'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-white mt-1.5">
                #{playerRankPosition > 0 ? playerRankPosition : '—'}
              </div>
              <div className="text-[11px] text-[#94a3b8] mt-1">
                {profile.region || 'MN'} {isMn ? 'бүс' : 'Region'}
              </div>
            </div>

            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'Одоогийн ELO' : 'ELO Rating'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#FF5500] mt-1.5">
                {profile.elo}
              </div>
              <div className="text-[11px] text-[#D4D4D8] mt-1 truncate">{rankTier}</div>
            </div>

            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'Түвшин & XP' : 'Level & XP'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-white mt-1.5">
                Lv.{levelInfo.level}
              </div>
              <div className="text-[11px] font-mono-tabular text-[#A1A1AA] mt-1">
                {levelInfo.xp.toLocaleString()} XP
              </div>
            </div>

            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'K/D харьцаа' : 'K/D Ratio'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-white mt-1.5">
                {kd}
              </div>
              <div className="text-[11px] font-mono-tabular text-[#A1A1AA] mt-1">
                {profile.kills}K / {profile.deaths}D / {totalAssists}A
              </div>
            </div>

            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'Хожлын хувь' : 'Win Rate'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#60d480] mt-1.5">
                {winRate}%
              </div>
              <div className="text-[11px] font-mono-tabular text-[#A1A1AA] mt-1">
                {profile.wins}W – {losses}L ({profile.matchesPlayed})
              </div>
            </div>

            <div className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {isMn ? 'Хожлын цуврал' : 'Win Streak'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#ffcc00] mt-1.5 inline-flex items-center gap-1.5">
                <Flame className="w-5 h-5 text-[#FF5500]" />
                <span>{winStreak}</span>
              </div>
              <div className="text-[11px] font-mono-tabular text-[#ffcc00] mt-1">
                {(profile.coins ?? 0).toLocaleString()} FP
              </div>
            </div>
          </section>

          {/* Asymmetric 2-Column Overview Grid: ELO/Wallet Left (8 cols) + Account IDs & Clan Right (4 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: ELO Trend + Wallet & Boosters */}
            <section className="lg:col-span-8 surface-panel p-5 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-display text-lg font-bold text-white">
                      {isMn ? 'Сүүлийн идэвх & ELO өсөлт' : 'Recent Activity & ELO Performance'}
                    </h3>
                    {history.length > 1 && (
                      <span
                        className={`text-xs font-mono-tabular font-bold ${
                          netEloDelta >= 0 ? 'text-[#60d480]' : 'text-[#ff6b6b]'
                        }`}
                      >
                        {netEloDelta >= 0 ? `+${netEloDelta}` : netEloDelta} ELO
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {isMn
                      ? `Сүүлийн ${history.length} баталгаажсан тоглолтын өөрчлөлт`
                      : `Last ${history.length} rated snapshots`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {hoveredEloIdx !== null && history[hoveredEloIdx] !== undefined && (
                    <span className="text-xs font-mono-tabular font-bold text-[#FF5500] bg-[#17120e] border border-[#FF5500]/30 px-2.5 py-0.5 rounded-md">
                      #{hoveredEloIdx + 1}: {history[hoveredEloIdx]} ELO
                    </span>
                  )}
                  {recentForm.length > 0 && (
                    <div className="flex items-center gap-1 text-[11px] font-mono-tabular">
                      <span className="text-[#A1A1AA] mr-1">{isMn ? 'Форм:' : 'Form:'}</span>
                      {recentForm.map((item) => (
                        <span
                          key={item.id}
                          className={`w-5 h-5 rounded flex items-center justify-center font-bold ${
                            item.won
                              ? 'bg-[#60d480]/15 text-[#60d480]'
                              : 'bg-[#ff2b2b]/15 text-[#ff6b6b]'
                          }`}
                        >
                          {item.won ? 'W' : 'L'}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="text-xs font-mono-tabular text-[#ffcc00] font-semibold">
                    {isMn ? 'Дээд:' : 'Peak:'} {peakElo} ELO
                  </span>
                </div>
              </div>

              <div
                className="h-36 w-full bg-[#0b0b0d] rounded-xl border border-[#26262b] p-3.5 flex flex-col justify-between"
                onMouseLeave={() => setHoveredEloIdx(null)}
              >
                <svg viewBox="0 0 300 84" className="w-full h-24 overflow-visible" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff5500" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#ff5500" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1="16" x2="300" y2="16" stroke="#222222" strokeDasharray="3 3" />
                  <line x1="0" y1="42" x2="300" y2="42" stroke="#222222" strokeDasharray="3 3" />
                  <line x1="0" y1="68" x2="300" y2="68" stroke="#222222" strokeDasharray="3 3" />
                  {history.length > 1 && (
                    <>
                      <polygon fill="url(#eloAreaGrad)" points={`0,82 ${svgPoints} 300,82`} />
                      <polyline
                        fill="none"
                        stroke="#ff5500"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        points={svgPoints}
                      />
                    </>
                  )}
                  {history.map((val, i) => {
                    const x = history.length === 1 ? 150 : (i / (history.length - 1)) * 300;
                    const y = 76 - ((val - minElo) / range) * 64;
                    const isLast = i === history.length - 1;
                    const isActive = hoveredEloIdx === i;
                    return (
                      <g
                        key={i}
                        onMouseEnter={() => setHoveredEloIdx(i)}
                        className="cursor-pointer"
                      >
                        {(isLast || isActive) && (
                          <circle cx={x} cy={y} r="8" fill="#ff5500" fillOpacity={isActive ? '0.32' : '0.22'} />
                        )}
                        <circle
                          cx={x}
                          cy={y}
                          r={isActive ? '4.8' : isLast ? '3.8' : '3'}
                          fill={isActive || isLast ? '#ffffff' : '#ff5500'}
                        />
                        <circle cx={x} cy={y} r="14" fill="transparent" />
                      </g>
                    );
                  })}
                </svg>
                <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#A1A1AA] pt-1">
                  <span>
                    {isMn ? 'Доод:' : 'Low:'} {Math.min(...history)}
                  </span>
                  <span className="text-[#F4F4F6] font-semibold">
                    {isMn ? 'Одоо:' : 'Current:'} {profile.elo} ELO
                  </span>
                </div>
              </div>

              {/* Integrated Wallet & Boosters Bar */}
              <div className="pt-3 border-t border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#ffcc00]/10 border border-[#ffcc00]/25 flex items-center justify-center shrink-0">
                      <Coins className="w-4 h-4 text-[#ffcc00]" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        {isMn ? 'Faceit Оноо' : 'Balance'}
                      </div>
                      <div className="text-xs font-bold font-mono-tabular text-[#ffcc00]">
                        {(profile.coins ?? 0).toLocaleString()} FP
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                        isPlayerVip(profile)
                          ? 'bg-[#ffcc00]/10 border-[#ffcc00]/25 text-[#ffcc00]'
                          : 'bg-[#09090B] border-[#27272A] text-[#71717A]'
                      }`}
                    >
                      <Crown className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        {isMn ? 'Гишүүнчлэл' : 'Membership'}
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          isPlayerVip(profile) ? 'text-[#ffcc00]' : 'text-[#A1A1AA]'
                        }`}
                      >
                        {isPlayerVip(profile)
                          ? profile.vipExpiresAt
                            ? new Date(profile.vipExpiresAt).toLocaleDateString(
                                isMn ? 'mn-MN' : 'en-US',
                                { month: 'short', day: 'numeric' }
                              )
                            : 'VIP Active'
                          : isMn
                          ? 'Энгийн'
                          : 'Standard'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#ff5500]/10 border border-[#ff5500]/25 flex items-center justify-center shrink-0">
                      <Zap className="w-4 h-4 text-[#ff5500]" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        {isMn ? '2x ELO Эрх' : '2x ELO Wins'}
                      </div>
                      <div className="text-xs font-bold font-mono-tabular text-[#ff5500]">
                        {profile.doubleEloMatches ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#60d480]/10 border border-[#60d480]/25 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4 text-[#60d480]" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        {isMn ? 'ELO Хамгаалалт' : 'ELO Shield'}
                      </div>
                      <div className="text-xs font-bold font-mono-tabular text-[#60d480]">
                        {profile.eloShieldMatches ?? 0}
                      </div>
                    </div>
                  </div>
                </div>

                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setActivePage('shop')}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C1C1F] hover:bg-[#ff5500] border border-[#27272A] hover:border-[#ff5500] text-xs font-bold text-[#F4F4F6] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{isMn ? 'Дэлгүүр' : 'Shop'}</span>
                  </button>
                )}
              </div>
            </section>

            {/* Right Column: Account Identifiers + Clan / Team */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              {/* Account & Identifiers Card */}
              <section className="surface-panel p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-white">
                  {isMn ? 'Бүртгэл & Таних дугаар' : 'Account & Identifiers'}
                </h3>
                <div className="divide-y divide-[#26262b] text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#94a3b8]">MF ID</span>
                    <span className="font-mono-tabular font-semibold text-white">
                      {profile.mongolFaceitId ?? 'MF-000000'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#94a3b8]">Standoff 2 UID</span>
                    {linkedStandoffAccount || profile.standoffId ? (
                      <button
                        type="button"
                        onClick={handleCopyId}
                        className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#F4F4F6] hover:text-[#FF5500] cursor-pointer"
                      >
                        <span>{linkedStandoffAccount?.gameUid ?? profile.standoffId}</span>
                        {copiedId ? (
                          <Check className="w-3 h-3 text-[#60d480]" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#94a3b8]" />
                        )}
                      </button>
                    ) : (
                      <span className="text-[#94a3b8]">—</span>
                    )}
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#A1A1AA]">
                      {isMn ? 'Баталгаажуулалт' : 'Verification'}
                    </span>
                    <span
                      className={`font-semibold ${
                        profile.isVerifiedPlayer ||
                        linkedStandoffAccount?.verifiedStatus === 'verified'
                          ? 'text-[#60d480]'
                          : 'text-[#fbbf24]'
                      }`}
                    >
                      {profile.isVerifiedPlayer ||
                      linkedStandoffAccount?.verifiedStatus === 'verified'
                        ? isMn
                          ? 'Баталгаажсан'
                          : 'Verified'
                        : isMn
                        ? 'Хүлээгдэж буй'
                        : 'Unverified'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#A1A1AA]">{isMn ? 'Бүс нутаг' : 'Region'}</span>
                    <span className="font-semibold text-white">{profile.region || 'MN'}</span>
                  </div>
                </div>
              </section>

              {/* Team / Clan Affiliation Card */}
              <section className="surface-panel flex-1 p-5 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-white mb-3">
                    {isMn ? 'Баг / Клан' : 'Clan & Team'}
                  </h3>
                  {playerTeam ? (
                    <div className="surface-sunken space-y-2.5 p-3.5">
                      <div className="flex items-center gap-3">
                        <AvatarDisplay src={playerTeam.emblemUrl} alt={playerTeam.name} size="md" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            [{playerTeam.tag}] {playerTeam.name}
                          </div>
                          <div className="text-xs text-[#A1A1AA] font-mono-tabular">
                            {playerTeam.wins}W – {playerTeam.losses}L · {playerTeam.memberIds.length}/5{' '}
                            {isMn ? 'гишүүн' : 'Roster'}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[#A1A1AA]">
                        {isMn ? 'Үүрэг:' : 'Role:'}{' '}
                        <span className="text-white font-semibold">
                          {playerTeam.captainId === profile.id
                            ? isMn
                              ? 'Багийн ахлагч'
                              : 'Captain'
                            : isMn
                            ? 'Үндсэн тоглогч'
                            : 'Roster'}
                        </span>
                      </p>
                    </div>
                  ) : (
                    <div className="text-xs text-[#A1A1AA] leading-relaxed p-3.5 rounded-xl bg-[#0b0b0d] border border-dashed border-[#26262b]">
                      {isMn
                        ? 'Чөлөөт тоглогч — одоогоор 5v5 багт харьяалагдаагүй байна.'
                        : 'Free agent — not currently assigned to a 5v5 competitive roster.'}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActivePage('teams')}
                  className="group mt-4 w-full py-2.5 px-3 rounded-lg bg-[#19191d] hover:bg-[#ff5500] border border-[#2a2a30] hover:border-[#ff5500] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#ff5500] group-hover:text-white" />
                  <span>
                    {playerTeam
                      ? isMn
                        ? 'Багийн бүрэлдэхүүн харах'
                        : 'View Team Roster'
                      : isMn
                      ? 'Баг хайх эсвэл үүсгэх'
                      : 'Browse or Create Team'}
                  </span>
                </button>
              </section>
            </div>
          </div>

          {/* Standoff 2 Account Linking Card */}
          <StandoffAccountCard
            profileUserId={profile.id}
            defaultUid={profile.standoffId}
            isOwnProfile={isOwnProfile}
            isMn={isMn}
            linkedAccount={linkedStandoffAccount}
          />

          {/* Map Performance Bar Chart */}
          <MapPerformanceChart playerId={profile.id} matches={playerMatches} isMn={isMn} />

          {/* Achievement Badges Showcase Strip */}
          <section className="surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {isMn ? 'Амжилтын Тэмдэг & Шагналууд' : 'Achievement Badges'}
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {isMn
                    ? `${(profile.unlockedAchievementIds ?? []).length}/${ACHIEVEMENTS_CATALOG.length} амжилт нээгдсэн`
                    : `${(profile.unlockedAchievementIds ?? []).length}/${ACHIEVEMENTS_CATALOG.length} milestones unlocked`}
                </p>
              </div>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setActiveTab('progression')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF5500] hover:text-[#ff7b33] cursor-pointer"
                >
                  <span>{isMn ? 'Бүх даалгавар' : 'View All'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ACHIEVEMENTS_CATALOG.map((ach) => {
                const unlocked = (profile.unlockedAchievementIds ?? []).includes(ach.id);
                const rewardItem = INVENTORY_CATALOG.find((i) => i.id === ach.rewardItemId);
                const achRgb = unlocked
                  ? rewardItem?.rarity === 'legendary'
                    ? '255, 204, 0'
                    : rewardItem?.rarity === 'epic'
                    ? '192, 132, 252'
                    : '96, 212, 128'
                  : '255, 85, 0';

                return (
                  <div
                    key={ach.id}
                    tabIndex={0}
                    style={{ '--ach-rgb': achRgb } as React.CSSProperties}
                    className={`achievement-badge-glow surface-sunken p-3.5 flex items-center gap-3 cursor-default focus:outline-none ${
                      unlocked ? 'border-[#60d480]/35' : 'border-white/8 opacity-85'
                    }`}
                  >
                    <div
                      className={`badge-emblem-glow w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        unlocked
                          ? 'bg-[#0f1f14] border-[#60d480]/45 text-[#60d480]'
                          : 'bg-[#131318] border-[#26262e] text-[#94a3b8]'
                      }`}
                    >
                      {unlocked ? <Trophy className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        {isMn ? ach.titleMn : ach.titleEn}
                      </div>
                      <div className="text-[11px] text-[#94a3b8] line-clamp-1 mt-0.5">
                        {isMn ? ach.descMn : ach.descEn}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
                        <span className="text-[#FF5500] font-semibold">+{ach.xpReward} XP</span>
                        <span className={unlocked ? 'text-[#60d480] font-bold' : 'text-[#71717A]'}>
                          {unlocked ? (isMn ? 'Нээгдсэн' : 'Unlocked') : isMn ? 'Хаалттай' : 'Locked'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Matches Preview (Latest 5) */}
          <section className="surface-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-[#27272A] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {isMn ? 'Сүүлийн тоглолтууд' : 'Recent Matches'}
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {isMn
                    ? `Сүүлийн ${Math.min(5, playerMatches.length)} тоглолтын хураангуй`
                    : `Latest ${Math.min(5, playerMatches.length)} matches played`}
                </p>
              </div>
              {playerMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('matches')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF5500] hover:text-[#ff7b33] cursor-pointer"
                >
                  <span>
                    {isMn
                      ? `Бүх тоглолт (${playerMatches.length})`
                      : `View All Matches (${playerMatches.length})`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {playerMatches.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="text-sm text-[#A1A1AA]">
                  {isMn
                    ? `${profile.username} тоглогчид тоглолтын түүх алга.`
                    : `No matches recorded yet for ${profile.username}.`}
                </div>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setActivePage('play')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{isMn ? 'Анхны тоглолтоо эхлүүлэх' : 'Play Your First Match'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#26262b] bg-[#0d0d0f] text-overline">
                      <th className="py-3 px-5">{isMn ? 'Тоглолт' : 'Match'}</th>
                      <th className="py-3 px-4">{isMn ? 'Горим' : 'Mode'}</th>
                      <th className="py-3 px-4">{isMn ? 'Мап' : 'Map'}</th>
                      <th className="py-3 px-4">{isMn ? 'Үр дүн' : 'Result'}</th>
                      <th className="py-3 px-4 text-right">K / D / A</th>
                      <th className="py-3 px-5 text-right">ELO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202026] text-sm">
                    {playerMatches.slice(0, 5).map((m) => {
                      const slot = m.players.find((s) => s.playerId === profile.id);
                      const mapMeta = STANDOFF_MAPS.find((mp) => mp.name === m.mapName);
                      const modeMeta = getModeMeta(m.mode, language);
                      const teamAWon = (m.teamAScore ?? 0) > (m.teamBScore ?? 0);
                      const won =
                        m.teamAScore !== null && m.teamBScore !== null && slot
                          ? (slot.teamSide === 'A' && teamAWon) ||
                            (slot.teamSide === 'B' && !teamAWon)
                          : null;

                      return (
                        <tr key={m.id} className="hover:bg-[#19191c] transition-colors">
                          <td className="py-3.5 px-5">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMatchById(m.id);
                                setActivePage('play');
                              }}
                              className="font-mono-tabular text-xs font-bold text-[#F4F4F6] hover:text-[#ff5500] cursor-pointer"
                            >
                              {m.matchCode}
                            </button>
                            <div className="text-xs text-[#94a3b8] truncate max-w-[200px]">
                              {m.teamAName} vs {m.teamBName}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-[#D4D4D8]">
                            {modeMeta.short}
                          </td>
                          <td className="py-3.5 px-4 text-[#D4D4D8] text-xs">
                            <div className="flex items-center gap-2">
                              {mapMeta?.imageUrl && (
                                <div className="w-8 h-6 rounded overflow-hidden border border-[#26262b] shrink-0 hidden sm:block">
                                  <SafeImage
                                    src={mapMeta.imageUrl}
                                    alt={mapMeta.name}
                                    fallbackLabel={mapMeta.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <span>{m.mapName ?? 'Veto'}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-xs">
                            {m.teamAScore !== null && m.teamBScore !== null ? (
                              <span
                                className={
                                  won ? 'font-bold text-[#60d480]' : 'font-bold text-[#ff6b6b]'
                                }
                              >
                                {won ? (isMn ? 'ХОЖИЛ' : 'WIN') : isMn ? 'ЯЛАГДАЛ' : 'LOSS'} ·{' '}
                                {m.teamAScore}:{m.teamBScore}
                              </span>
                            ) : (
                              <span className="text-[#ffcc00] font-semibold">
                                {isMn ? 'Идэвхтэй' : 'Active'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#D4D4D8]">
                            {slot ? `${slot.kills} / ${slot.deaths} / ${slot.assists}` : '—'}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-tabular text-xs font-bold">
                            {slot && slot.eloDelta !== 0 ? (
                              <span
                                className={
                                  slot.eloDelta > 0 ? 'text-[#60d480]' : 'text-[#ef4444]'
                                }
                              >
                                {slot.eloDelta > 0 ? `+${slot.eloDelta}` : slot.eloDelta}
                              </span>
                            ) : (
                              <span className="text-[#94a3b8]">0</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* DEDICATED FULL MATCH HISTORY TAB */}
      {activeTab === 'matches' && (
        <section className="surface-panel overflow-hidden">
          <div className="px-5 py-4 border-b border-[#242429] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                {isMn ? 'Тоглолтын бүрэн түүх' : 'Complete Match History'}
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                {isMn
                  ? `Нийт ${filteredMatches.length} тоглолт харуулж байна`
                  : `Showing ${filteredMatches.length} matches`}
              </p>
            </div>
            <div className="segmented-shell">
              {[
                { id: 'all' as const, label: isMn ? 'Бүгд' : 'All' },
                { id: 'verified' as const, label: isMn ? 'Баталгаажсан' : 'Verified' },
                { id: 'pending_verification' as const, label: isMn ? 'Хүлээгдэж буй' : 'Pending' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setHistoryFilter(item.id)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    historyFilter === item.id
                      ? 'bg-[#ff5500] text-white'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="text-sm text-[#A1A1AA]">
                {isMn
                  ? `${profile.username} тоглогчид тохирох тоглолт олдсонгүй.`
                  : `No matches match the current filter for ${profile.username}.`}
              </div>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setActivePage('play')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Анхны тоглолтоо эхлүүлэх' : 'Play Your First Match'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#27272A] bg-[#0d0d0f] text-overline">
                    <th className="py-3 px-5">{isMn ? 'Тоглолт' : 'Match'}</th>
                    <th className="py-3 px-4">{isMn ? 'Горим' : 'Mode'}</th>
                    <th className="py-3 px-4">{isMn ? 'Мап' : 'Map'}</th>
                    <th className="py-3 px-4">{isMn ? 'Үр дүн' : 'Result'}</th>
                    <th className="py-3 px-4 text-right">K / D / A</th>
                    <th className="py-3 px-4 text-right">ELO</th>
                    <th className="py-3 px-5 text-right">{isMn ? 'Огноо / Төлөв' : 'Date / Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222226] text-sm">
                  {filteredMatches.map((m) => {
                    const slot = m.players.find((s) => s.playerId === profile.id);
                    const mapMeta = STANDOFF_MAPS.find((mp) => mp.name === m.mapName);
                    const modeMeta = getModeMeta(m.mode, language);
                    const teamAWon = (m.teamAScore ?? 0) > (m.teamBScore ?? 0);
                    const won =
                      m.teamAScore !== null && m.teamBScore !== null && slot
                        ? (slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon)
                        : null;

                    return (
                      <tr key={m.id} className="hover:bg-[#19191c] transition-colors">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMatchById(m.id);
                              setActivePage('play');
                            }}
                            className="font-mono-tabular text-xs font-bold text-[#F4F4F6] hover:text-[#ff5500] cursor-pointer"
                          >
                            {m.matchCode}
                          </button>
                          <div className="text-xs text-[#A1A1AA] truncate max-w-[200px]">
                            {m.teamAName} vs {m.teamBName}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-[#D4D4D8]">
                          {modeMeta.label}
                        </td>
                        <td className="py-3.5 px-4 text-[#D4D4D8] text-xs">
                          <div className="flex items-center gap-2">
                            {mapMeta?.imageUrl && (
                              <div className="w-8 h-6 rounded overflow-hidden border border-[#27272A] shrink-0 hidden sm:block">
                                <SafeImage
                                  src={mapMeta.imageUrl}
                                  alt={mapMeta.name}
                                  fallbackLabel={mapMeta.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <span>{m.mapName ?? 'Veto'}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs">
                          {m.teamAScore !== null && m.teamBScore !== null ? (
                            <span
                              className={won ? 'text-[#60d480] font-bold' : 'text-[#ff2b2b] font-bold'}
                            >
                              {won ? (isMn ? 'ХОЖИЛ' : 'WIN') : isMn ? 'ЯЛАГДАЛ' : 'LOSS'} ·{' '}
                              {m.teamAScore}:{m.teamBScore}
                            </span>
                          ) : (
                            <span className="text-[#ffcc00] font-semibold">
                              {isMn ? 'Идэвхтэй' : 'Active'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-xs text-[#D4D4D8]">
                          {slot ? `${slot.kills} / ${slot.deaths} / ${slot.assists}` : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-bold">
                          {slot && slot.eloDelta !== 0 ? (
                            <span className={slot.eloDelta > 0 ? 'text-[#60d480]' : 'text-[#ff2b2b]'}>
                              {slot.eloDelta > 0 ? `+${slot.eloDelta}` : slot.eloDelta}
                            </span>
                          ) : (
                            <span className="text-[#71717A]">0</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right text-xs">
                          <div className="font-mono-tabular text-[#D4D4D8]">
                            {new Date(m.createdAt).toLocaleDateString(isMn ? 'mn-MN' : 'en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                          <div className="text-[11px] text-[#71717A] capitalize">
                            {m.status.replace('_', ' ')}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* PROGRESSION TAB: Missions, Achievements & Server-Side XP Log */}
      {activeTab === 'progression' && isOwnProfile && (
        <div className="space-y-6">
          <section className="surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {isMn ? 'Өдөр & 7 Хоногийн Даалгаврууд' : 'Daily & Weekly Missions'}
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  {isMn
                    ? 'Зөвхөн модератороор баталгаажсан тоглолтын үр дүн даалгаварт тооцогдоно.'
                    : 'Only moderator-verified match statistics count toward mission progress.'}
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-[#FF5500] font-bold">
                Lv.{levelInfo.level} · {levelInfo.xp} XP
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {MISSIONS_CATALOG.map((m) => {
                const entry = playerMissions.find((pm) => pm.missionId === m.id);
                const progress = entry?.progress ?? 0;
                const pct = Math.min(100, Math.round((progress / m.targetValue) * 100));
                const canClaim = progress >= m.targetValue && !entry?.claimedAt;
                const claimed = Boolean(entry?.claimedAt);
                const lockedPremium = m.premiumOnly && !isPlayerVip(profile);

                return (
                  <div key={m.id} className="surface-sunken p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                          {m.cadence === 'daily' ? (isMn ? 'Өдрийн' : 'Daily') : isMn ? '7 хоногийн' : 'Weekly'}
                          {m.premiumOnly ? ' · Premium' : ''}
                        </div>
                        <h4 className="text-sm font-bold text-white mt-0.5">{isMn ? m.titleMn : m.titleEn}</h4>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">{isMn ? m.descMn : m.descEn}</p>
                      </div>
                      <div className="text-right text-xs font-mono-tabular shrink-0">
                        <div className="text-[#FF5500] font-bold">+{m.xpReward} XP</div>
                        <div className="text-[#ffcc00]">+{m.fpReward} FP</div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#A1A1AA]">
                        <span>
                          {progress} / {m.targetValue}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#1f1f24] overflow-hidden">
                        <div className="h-full bg-[#FF5500]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      {claimed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#60d480]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isMn ? 'Авсан' : 'Claimed'}</span>
                        </span>
                      ) : lockedPremium ? (
                        <button
                          type="button"
                          onClick={() => setActivePage('shop')}
                          className="px-3 py-1.5 rounded-lg bg-[#19191d] border border-[#2a2a30] text-xs text-[#ffcc00] font-semibold cursor-pointer"
                        >
                          {isMn ? 'Premium шаардлагатай' : 'Requires Premium'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canClaim}
                          onClick={async () => {
                            const res = await claimMission(m.id);
                            setActionMsg({
                              ok: res.ok,
                              text: res.ok
                                ? isMn
                                  ? `+${m.xpReward} XP болон +${m.fpReward} FP олгогдлоо.`
                                  : `Claimed +${m.xpReward} XP and +${m.fpReward} FP.`
                                : res.error ?? 'Failed.',
                            });
                          }}
                          className="cta-primary px-3.5 py-1.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:bg-[#1e1e24] disabled:text-[#71717A] text-white text-xs font-bold cursor-pointer"
                        >
                          {isMn ? 'Шагнал авах' : 'Claim Reward'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Achievements */}
          <section className="surface-panel p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              {isMn ? 'Амжилтууд (Achievements)' : 'Achievement Milestones'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACHIEVEMENTS_CATALOG.map((ach) => {
                const unlocked = (profile.unlockedAchievementIds ?? []).includes(ach.id);
                const rewardItem = INVENTORY_CATALOG.find((i) => i.id === ach.rewardItemId);
                const achRgb = unlocked
                  ? rewardItem?.rarity === 'legendary'
                    ? '255, 204, 0'
                    : rewardItem?.rarity === 'epic'
                    ? '192, 132, 252'
                    : '96, 212, 128'
                  : '255, 85, 0';
                return (
                  <div
                    key={ach.id}
                    tabIndex={0}
                    style={{ '--ach-rgb': achRgb } as React.CSSProperties}
                    className={`achievement-badge-glow surface-sunken p-4 flex items-center justify-between gap-3 cursor-default focus:outline-none ${
                      unlocked
                        ? 'border-[#60d480]/40'
                        : 'opacity-85'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`badge-emblem-glow w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          unlocked
                            ? 'bg-[#0f1f14] border-[#60d480]/45 text-[#60d480]'
                            : 'bg-[#131318] border-[#26262e] text-[#94a3b8]'
                        }`}
                      >
                        {unlocked ? <Trophy className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{isMn ? ach.titleMn : ach.titleEn}</div>
                        <div className="text-xs text-[#A1A1AA] mt-0.5">{isMn ? ach.descMn : ach.descEn}</div>
                        {rewardItem && (
                          <div className="text-[11px] text-[#FF5500] mt-1">
                            {isMn ? 'Шагнал:' : 'Unlocks:'} {isMn ? rewardItem.nameMn : rewardItem.nameEn} (+{ach.xpReward} XP)
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold shrink-0 ${
                        unlocked ? 'text-[#60d480]' : 'text-[#71717A]'
                      }`}
                    >
                      {unlocked ? (isMn ? 'Нээгдсэн' : 'Unlocked') : isMn ? 'Хаалттай' : 'Locked'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* XP Transaction Log */}
          <section className="surface-panel overflow-hidden">
            <div className="p-4 border-b border-[#242429] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                {isMn ? 'XP Гүйлгээний Түүх' : 'XP Transaction History'}
              </h3>
              <span className="text-xs font-mono-tabular text-[#A1A1AA]">
                {xpTransactions.length} {isMn ? 'бичлэг' : 'entries'}
              </span>
            </div>
            {xpTransactions.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#A1A1AA]">
                {isMn ? 'Одоогоор XP гүйлгээ бүртгэгдээгүй байна.' : 'No XP transactions recorded yet.'}
              </div>
            ) : (
              <div className="divide-y divide-[#202025]">
                {xpTransactions.map((tx) => (
                  <div key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="text-white font-semibold">{tx.reason}</div>
                      <div className="text-[#71717A] font-mono-tabular">
                        {new Date(tx.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <span className="font-mono-tabular font-bold text-[#FF5500]">+{tx.amount} XP</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* INVENTORY & AWARDS TAB */}
      {activeTab === 'inventory' && (
        <section className="surface-panel p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                {isMn ? 'Тоглогчийн Инвентар & Шагналууд' : 'Player Inventory & Collectible Awards'}
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                {isMn
                  ? 'Зөвхөн платформын дижитал цол, хүрээ, медаль болон цомууд (бодит мөнгө эсвэл тоглоомын скин биш).'
                  : 'Digital platform badges, profile frames, medals, and trophies only (no real-money items or in-game skins).'}
              </p>
            </div>
            <div className="segmented-shell flex-wrap">
              {(
                [
                  { id: 'all', label: isMn ? 'Бүгд' : 'All' },
                  { id: 'badge', label: isMn ? 'Тэмдэг' : 'Badges' },
                  { id: 'frame', label: isMn ? 'Хүрээ' : 'Frames' },
                  { id: 'trophy', label: isMn ? 'Цом & Медаль' : 'Trophies & Medals' },
                  { id: 'decoration', label: isMn ? 'Чимэглэл' : 'Decorations' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setInvCategory(cat.id)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    invCategory === cat.id ? 'bg-[#FF5500] text-white' : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {ownedItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#94a3b8]">
              {isMn ? 'Одоогоор эзэмшсэн шагнал алга байна.' : 'No collectible awards unlocked yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {ownedItems
                .map((entry) => ({
                  entry,
                  def: INVENTORY_CATALOG.find((d) => d.id === entry.itemId),
                }))
                .filter((x): x is { entry: typeof x.entry; def: NonNullable<typeof x.def> } => Boolean(x.def))
                .filter(({ def }) => {
                  if (invCategory === 'all') return true;
                  if (invCategory === 'trophy') {
                    return def.category === 'trophy' || def.category === 'medal' || def.category === 'seasonal';
                  }
                  return def.category === invCategory;
                })
                .map(({ entry, def }) => {
                  const isEquipped =
                    (def.category === 'badge' && profile.equippedBadgeId === def.id) ||
                    (def.category === 'frame' && profile.equippedFrameId === def.id) ||
                    (def.category === 'decoration' && profile.equippedDecorationId === def.id) ||
                    ((def.category === 'trophy' || def.category === 'medal' || def.category === 'seasonal') &&
                      (profile.showcaseTrophyIds ?? []).includes(def.id));

                  const rarityColor =
                    def.rarity === 'legendary'
                      ? '#ffcc00'
                      : def.rarity === 'epic'
                      ? '#c084fc'
                      : def.rarity === 'rare'
                      ? '#38bdf8'
                      : '#FF5500';

                  const rarityRgb =
                    def.rarity === 'legendary'
                      ? '255, 204, 0'
                      : def.rarity === 'epic'
                      ? '192, 132, 252'
                      : def.rarity === 'rare'
                      ? '56, 189, 248'
                      : '255, 85, 0';

                  return (
                    <div
                      key={entry.id}
                      style={{ '--ach-rgb': rarityRgb } as React.CSSProperties}
                      className={`achievement-badge-glow surface-sunken overflow-hidden flex flex-col justify-between gap-3 ${
                        isEquipped ? 'border-[#FF5500]' : ''
                      }`}
                    >
                      <div className="h-[2px] w-full" style={{ backgroundColor: rarityColor }} aria-hidden="true" />
                      <div className="px-4 pt-2 pb-1 space-y-1.5 flex-1">
                        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider">
                          <span className="font-bold" style={{ color: rarityColor }}>
                            {def.rarity}
                          </span>
                          <span className="text-[#94a3b8] font-mono-tabular">
                            {new Date(entry.acquiredAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white">{isMn ? def.nameMn : def.nameEn}</div>
                        <p className="text-xs text-[#A1A1AA]">{isMn ? def.descMn : def.descEn}</p>
                        <div className="text-[11px] text-[#94a3b8]">
                          {isMn ? 'Эх сурвалж:' : 'Source:'} {entry.source}
                        </div>
                      </div>

                      {isOwnProfile && (
                        <div className="px-4 pb-4 flex justify-end pt-2 border-t border-[#1f1f24]">
                          {def.category === 'badge' || def.category === 'frame' || def.category === 'decoration' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const slot = def.category as 'badge' | 'frame' | 'decoration';
                                const res = await equipInventoryItem({
                                  slot,
                                  itemId: isEquipped ? null : def.id,
                                });
                                setActionMsg({
                                  ok: res.ok,
                                  text: res.ok
                                    ? isEquipped
                                      ? isMn
                                        ? 'Арилгалаа.'
                                        : 'Unequipped.'
                                      : isMn
                                      ? 'Профайлд зүүлээ.'
                                      : 'Equipped on profile.'
                                    : res.error ?? 'Failed.',
                                });
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                isEquipped
                                  ? 'bg-[#19191d] border border-[#2a2a30] text-white'
                                  : 'bg-[#FF5500] hover:bg-[#ff6a1f] text-white'
                              }`}
                            >
                              {isEquipped ? (isMn ? 'Тайлах' : 'Unequip') : isMn ? 'Зүүх' : 'Equip'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleTrophy(def.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                isEquipped
                                  ? 'bg-[#19191d] border border-[#2a2a30] text-[#FF5500]'
                                  : 'bg-[#FF5500] hover:bg-[#ff6a1f] text-white'
                              }`}
                            >
                              {isEquipped
                                ? isMn
                                  ? 'Онцлохоос хасах'
                                  : 'Remove Showcase'
                                : isMn
                                ? 'Профайлд онцлох'
                                : 'Showcase (Max 3)'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* STANDOFF 2 VERIFICATION TAB */}
      {activeTab === 'verification' && isOwnProfile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {isMn ? 'Standoff 2 Бүртгэл Баталгаажуулалт' : 'Standoff 2 Player Verification'}
              </h3>
              {profile.isVerifiedPlayer ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#60d480]">
                  <ShieldCheck className="w-4 h-4" />
                  {isMn ? 'Баталгаажсан' : 'Verified'}
                </span>
              ) : (
                <span className="text-xs text-[#A1A1AA]">{isMn ? 'Баталгаажаагүй' : 'Unverified'}</span>
              )}
            </div>

            <div className="surface-sunken p-3.5 text-xs text-[#A1A1AA] space-y-1.5">
              <div>
                <strong className="text-white">
                  {isMn ? 'Google Нэвтрэлт:' : 'Google Account:'}
                </strong>{' '}
                {isMn ? 'Баталгаажсан холболт' : 'Verified sign-in active'}
              </div>
              <p>
                {isMn
                  ? 'Анхаар: Google-ээр нэвтрэх нь Standoff 2 ID-г автоматаар баталгаажуулахгүй. Standoff 2 профайлын зургаа доор илгээж админаар шалгуулна уу.'
                  : 'Note: Signing in with Google does NOT automatically verify your Standoff 2 account. Submit your in-game profile screenshot with your verification code below for admin review.'}
              </p>
            </div>

            {!profile.isVerifiedPlayer && (
              <form onSubmit={handleSubmitVerification} className="space-y-3">
                <div className="p-3 rounded-lg bg-[#0b0b0d] border border-[#FF5500]/30 flex items-center justify-between text-xs">
                  <span className="text-[#A1A1AA]">{isMn ? 'Баталгаажуулах код:' : 'Verification Code:'}</span>
                  <span className="font-mono-tabular font-bold text-[#FF5500]">
                    SO2-{profile.mongolFaceitId ?? 'MN'}
                  </span>
                </div>
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Standoff 2 ID</label>
                  <input
                    type="text"
                    value={verifyStandoffId || profile.standoffId}
                    onChange={(e) => setVerifyStandoffId(e.target.value)}
                    className="input-arena w-full px-3 py-2 text-sm font-mono-tabular"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-xs text-[#A1A1AA]">
                    {isMn ? 'Standoff 2 Профайл Скриншот' : 'Standoff 2 Profile Screenshot Proof'}
                  </label>
                  <input
                    ref={verifyFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleVerifyFileChange(e)}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => verifyFileRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#FF5500]" />
                      {isMn ? 'Зураг сонгох' : 'Upload Screenshot'}
                    </button>
                    <input
                      type="url"
                      value={verifyProofUrl.startsWith('data:') ? '' : verifyProofUrl}
                      onChange={(e) => setVerifyProofUrl(e.target.value)}
                      placeholder={isMn ? 'Эсвэл https:// зургийн холбоос...' : 'Or paste https:// screenshot URL...'}
                      className="input-arena flex-1 min-w-[200px] px-3 py-2 text-xs"
                    />
                  </div>
                  {verifyProofUrl && (
                    <div className="surface-sunken p-2 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#60d480]">
                        {isMn ? 'Скриншот хавсаргагдлаа:' : 'Screenshot attached and ready:'}
                      </div>
                      <img
                        src={verifyProofUrl}
                        alt="Verification proof preview"
                        referrerPolicy="no-referrer"
                        className="max-h-44 rounded object-contain bg-black"
                      />
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={verifyBusy || !verifyProofUrl}
                  className="cta-primary px-4 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  {verifyBusy
                    ? isMn
                      ? 'Илгээж байна...'
                      : 'Submitting...'
                    : isMn
                    ? 'Баталгаажуулалт илгээх'
                    : 'Submit for Review'}
                </button>
              </form>
            )}
          </section>

          <section className="lg:col-span-5 surface-panel p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              {isMn ? 'Хүсэлтийн Түүх' : 'Verification History'}
            </h3>
            {myVerificationReqs.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                {isMn ? 'Өмнө нь баталгаажуулах хүсэлт илгээгээгүй байна.' : 'No verification submissions yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {myVerificationReqs.map((vr) => (
                  <div key={vr.id} className="surface-sunken p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-bold text-white">ID: {vr.standoffId}</span>
                      <span
                        className={`font-bold uppercase ${
                          vr.status === 'approved'
                            ? 'text-[#60d480]'
                            : vr.status === 'rejected'
                            ? 'text-[#ef4444]'
                            : 'text-[#ffcc00]'
                        }`}
                      >
                        {vr.status}
                      </span>
                    </div>
                    <div className="text-[#A1A1AA]">Code: {vr.verificationCode}</div>
                    {vr.reviewNote && <div className="text-[#D4D4D8]">{vr.reviewNote}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
