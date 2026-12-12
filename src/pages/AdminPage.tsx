import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  ExternalLink,
  Eye,
  Flag,
  Gift,
  History,
  Image as ImageIcon,
  Lock,
  Newspaper,
  Play,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Sparkles,
  Swords,
  Terminal,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { INVENTORY_CATALOG } from '../data/esportsCatalog';
import { STANDOFF_MAPS } from '../data/gameAssets';
import {
  MatchMode,
  OWNER_ADMIN_EMAIL,
  PlayerMatchStatInput,
  getKdRatio,
  getModeMeta,
  getWinRate,
  isModerator,
  isOwnerAdmin,
  isPlayerVip,
  isStaffMember,
} from '../types/platform';
import { EmptyState, ErrorBanner } from '../components/StateViews';
import { AvatarDisplay, SafeImage } from '../components/AvatarDisplay';
import { RankBadge } from '../components/RankBadge';
import { OwnerSystemTabs } from '../components/admin/OwnerSystemTabs';
import { AiModeratorTab } from '../components/admin/AiModeratorTab';

type AdminTab =
  | 'matches'
  | 'verifications'
  | 'reports'
  | 'ai_moderator'
  | 'users'
  | 'tournaments'
  | 'seasons'
  | 'premium'
  | 'news'
  | 'leaderboard'
  | 'commands'
  | 'audit';

interface NavGroup {
  groupLabel: string;
  items: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    highlight?: boolean;
    staff: boolean;
  }[];
}

export const AdminPage: React.FC = () => {
  const {
    language,
    currentUser,
    players,
    teams,
    matches,
    lobbies,
    reports,
    tournaments,
    seasons,
    subscriptions,
    verificationRequests,
    news,
    adminCommandLogs,
    adminAuditLogs,
    aiModeratorConfig,
    aiModerationLogs,
    verifyMatchResult,
    resolveMatchDispute,
    resolveMatchCancelRequest,
    cancelMatch,
    resolveReport,
    togglePlayerBan,
    updatePlayerRole,
    adjustPlayerElo,
    grantAdminXpOrAward,
    createTournament,
    approveTournamentTeam,
    disqualifyTournamentTeam,
    setTournamentMvp,
    startTournamentBracket,
    advanceTournamentMatchup,
    deleteTournament,
    createSeason,
    startSeason,
    endSeason,
    authorizePremium,
    reviewPlayerVerification,
    publishNews,
    deleteNews,
    runAdminCommand,
    updateAiModeratorConfig,
    scanTextWithAiModerator,
    analyzeReportWithAi,
    analyzeMatchWithAi,
    runAiModeratorSweep,
    resolveAiModerationLog,
    analyzePlayerWithAi,
    performAiPlayerAction,
    setActivePage,
    openPlayerProfile,
  } = usePlatform();

  const [tab, setTab] = useState<AdminTab>('matches');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null);

  // User Directory & Role state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'staff' | 'players'>('all');
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);

  // Grant XP / Award state
  const [awardPlayerId, setAwardPlayerId] = useState('');
  const [awardXp, setAwardXp] = useState('100');
  const [awardItemId, setAwardItemId] = useState('');
  const [awardReason, setAwardReason] = useState('Community Tournament Bonus');
  const [awardBusy, setAwardBusy] = useState(false);

  // Match Verification & Dispute state
  const [matchStatusFilter, setMatchStatusFilter] = useState<
    'all' | 'action_needed' | 'live' | 'verified' | 'cancelled'
  >('all');
  const [matchSearch, setMatchSearch] = useState('');
  const [lightboxProof, setLightboxProof] = useState<{ url: string; title: string } | null>(null);
  const [expandedMatchStatsId, setExpandedMatchStatsId] = useState<string | null>(null);
  const [matchScoreEdits, setMatchScoreEdits] = useState<
    Record<string, { scoreA: string; scoreB: string }>
  >({});
  const [matchMvpEdits, setMatchMvpEdits] = useState<Record<string, string>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [cancelNotes, setCancelNotes] = useState<Record<string, string>>({});
  const [confirmModCancelId, setConfirmModCancelId] = useState<string | null>(null);
  const [modCancelBusyId, setModCancelBusyId] = useState<string | null>(null);
  const [matchStatsEdits, setMatchStatsEdits] = useState<
    Record<string, Record<string, { kills: string; deaths: string; assists: string }>>
  >({});

  // Verification Review & Report filters
  const [verifFilter, setVerifFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [verifSearch, setVerifSearch] = useState('');
  const [verifNotes, setVerifNotes] = useState<Record<string, string>>({});
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'closed'>('open');
  const [aiAuditBusyId, setAiAuditBusyId] = useState<string | null>(null);
  const [aiTriageBusyId, setAiTriageBusyId] = useState<string | null>(null);

  // Tournament Creation & Management state
  const [tourTitle, setTourTitle] = useState('');
  const [tourFormat, setTourFormat] = useState('5v5 Single Elimination');
  const [tourMode, setTourMode] = useState<MatchMode>('tournament_5v5');
  const [tourBracketType, setTourBracketType] = useState<
    'single_elimination' | 'double_elimination'
  >('single_elimination');
  const [tourRegMode, setTourRegMode] = useState<'team' | 'solo' | 'both'>('team');
  const [tourMaxTeams, setTourMaxTeams] = useState<number>(8);
  const [tourPrize, setTourPrize] = useState('1,000,000 MNT');
  const [tourLogoUrl, setTourLogoUrl] = useState('svg:ember');
  const [tourDeadline, setTourDeadline] = useState('');
  const [tourStartsAt, setTourStartsAt] = useState('');
  const [tourRequireApproval, setTourRequireApproval] = useState(false);
  const [tourDescription, setTourDescription] = useState('');
  const [tourRules, setTourRules] = useState('');
  const [confirmDeleteTourId, setConfirmDeleteTourId] = useState<string | null>(null);
  const [dqInputs, setDqInputs] = useState<Record<string, { teamId: string; reason: string }>>({});
  const [tourMvpInputs, setTourMvpInputs] = useState<Record<string, string>>({});
  const [matchupScores, setMatchupScores] = useState<
    Record<string, { scoreA: string; scoreB: string }>
  >({});

  useEffect(() => {
    if (!lightboxProof) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxProof(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxProof]);

  const isMn = language === 'mn';
  const isAdmin = isOwnerAdmin(currentUser);
  const canModerate = isStaffMember(currentUser);

  if (!canModerate) {
    return (
      <div className="max-w-xl mx-auto py-10">
        <div className="surface-panel overflow-hidden">
          <div className="top-accent-line h-[2px] w-full" aria-hidden="true" />
          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#ff2b2b]/10 border border-[#ff2b2b]/35 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-[#FF5500]" />
              </div>
              <div>
                <div className="text-overline text-[#FF5500]">
                  {isMn ? 'ХАНДАЛТ ХЯЗГААРЛАГДСАН' : 'ACCESS RESTRICTED'}
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  {isMn ? 'Админ & Модератор Самбар' : 'Admin & Moderator Console'}
                </h2>
              </div>
            </div>

            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              {isMn
                ? `Энэ самбарт зөвхөн Эзэмшигч Админ (${OWNER_ADMIN_EMAIL}) болон Админы эрх олгосон Модераторууд хандана.`
                : `This workspace is restricted to the Owner Admin (${OWNER_ADMIN_EMAIL}) and assigned Moderators.`}
            </p>

            {currentUser && (
              <div className="surface-sunken px-4 py-3 text-xs text-[#D4D4D8] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#A1A1AA]">
                  {isMn ? 'Одоогийн нэвтэрсэн бүртгэл' : 'Signed-in account'}
                </span>
                <span className="font-mono-tabular text-white font-semibold">
                  {currentUser.username} · {currentUser.email}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => setActivePage('login')}
                  className="cta-primary px-4 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {isMn ? 'Нэвтрэх' : 'Sign In'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActivePage('home')}
                className="px-4 py-2.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                {isMn ? 'Нүүр хуудас руу буцах' : 'Back to Home'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const moderatorCount = players.filter((p) => isModerator(p)).length;
  const staffAllowedTabs: AdminTab[] = [
    'matches',
    'verifications',
    'reports',
    'ai_moderator',
    'users',
    'tournaments',
  ];
  const effectiveTab: AdminTab =
    !isAdmin && !staffAllowedTabs.includes(tab) ? 'matches' : tab;

  const pendingMatches = matches.filter((m) => m.status === 'pending_verification');
  const disputedMatches = matches.filter((m) => m.status === 'disputed');
  const cancelRequestedMatches = matches.filter(
    (m) => m.status !== 'verified' && m.status !== 'cancelled' && Boolean(m.cancelRequestedBy)
  );
  const pendingVerifications = verificationRequests.filter((v) => v.status === 'pending');
  const openReports = reports.filter((r) => r.status === 'open');
  const pendingCheckouts = subscriptions.filter((s) => s.status === 'pending_payment');
  const liveMatches = matches.filter(
    (m) => m.status === 'draft' || m.status === 'ready' || m.status === 'in_progress'
  );
  const verifiedMatchesList = matches.filter((m) => m.status === 'verified');
  const cancelledMatchesList = matches.filter((m) => m.status === 'cancelled');
  const openLobbiesCount = lobbies.filter(
    (l) => l.status === 'waiting' || l.status === 'ready_check'
  ).length;
  const activeTournamentsCount = tournaments.filter(
    (t) => t.status === 'open' || t.status === 'live'
  ).length;
  const verifiedPlayersCount = players.filter((p) => p.isVerifiedPlayer).length;

  const flaggedAiDecisions = new Set([
    'warn',
    'block',
    'auto_mute',
    'warn_player',
    'suspend_player',
    'escalate_staff',
    'flag_dispute',
    'cancel_match',
  ]);
  const unreviewedAiCount = aiModerationLogs.filter(
    (l) => l.status === 'completed' && flaggedAiDecisions.has(l.decision) && !l.reviewedByStaff
  ).length;
  const pendingUnscannedCount =
    openReports.filter((r) => !r.aiTriage).length +
    matches.filter(
      (m) => (m.status === 'pending_verification' || m.status === 'disputed') && !m.aiAnalysis
    ).length;

  const actionNeededIds = new Set([
    ...pendingMatches.map((m) => m.id),
    ...disputedMatches.map((m) => m.id),
    ...cancelRequestedMatches.map((m) => m.id),
  ]);

  const urgentMatchCount = actionNeededIds.size;
  const totalUrgentActions =
    urgentMatchCount +
    pendingVerifications.length +
    openReports.length +
    (isAdmin ? pendingCheckouts.length : 0);

  const jumpToNextUrgent = () => {
    if (urgentMatchCount > 0) {
      setTab('matches');
      setMatchStatusFilter('action_needed');
      return;
    }
    if (pendingVerifications.length > 0) {
      setTab('verifications');
      setVerifFilter('pending');
      return;
    }
    if (openReports.length > 0) {
      setTab('reports');
      setReportFilter('open');
      return;
    }
    if (isAdmin && pendingCheckouts.length > 0) {
      setTab('premium');
    }
  };

  const matchSearchQ = matchSearch.trim().toLowerCase();
  const filteredQueueMatches = matches.filter((m) => {
    const matchesStatus =
      matchStatusFilter === 'action_needed'
        ? actionNeededIds.has(m.id)
        : matchStatusFilter === 'live'
        ? m.status === 'draft' || m.status === 'ready' || m.status === 'in_progress'
        : matchStatusFilter === 'verified'
        ? m.status === 'verified'
        : matchStatusFilter === 'cancelled'
        ? m.status === 'cancelled'
        : true;
    if (!matchesStatus) return false;
    if (!matchSearchQ) return true;
    return (
      m.matchCode.toLowerCase().includes(matchSearchQ) ||
      m.teamAName.toLowerCase().includes(matchSearchQ) ||
      m.teamBName.toLowerCase().includes(matchSearchQ) ||
      (m.mapName ?? '').toLowerCase().includes(matchSearchQ) ||
      m.players.some((p) => p.username.toLowerCase().includes(matchSearchQ))
    );
  });

  const verifSearchQ = verifSearch.trim().toLowerCase();
  const filteredVerifications = verificationRequests.filter((req) => {
    if (verifFilter !== 'all' && req.status !== verifFilter) return false;
    if (!verifSearchQ) return true;
    return (
      req.username.toLowerCase().includes(verifSearchQ) ||
      req.standoffId.includes(verifSearch.trim()) ||
      req.mongolFaceitId.toLowerCase().includes(verifSearchQ) ||
      req.verificationCode.toLowerCase().includes(verifSearchQ)
    );
  });

  const filteredReports = reports.filter((rep) => {
    if (reportFilter === 'open') return rep.status === 'open';
    if (reportFilter === 'closed') return rep.status !== 'open';
    return true;
  });

  const filteredUsers = players.filter((p) => {
    const q = userSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.username.toLowerCase().includes(q) ||
      p.standoffId.includes(userSearch.trim()) ||
      (p.mongolFaceitId ?? '').toLowerCase().includes(q) ||
      (p.email ?? '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (roleFilter === 'staff') return isStaffMember(p);
    if (roleFilter === 'players') return !isStaffMember(p);
    return true;
  });

  const getTeamLabel = (teamId: string | null): string => {
    if (!teamId) return 'TBD';
    const found = teams.find((t) => t.id === teamId);
    return found ? `[${found.tag}] ${found.name}` : 'Unknown Team';
  };

  const handleVerifyMatch = async (matchId: string, approved: boolean) => {
    setAdminError(null);
    setAdminSuccess(null);
    const match = matches.find((m) => m.id === matchId);
    if (!match) return;

    const scoreDraft = matchScoreEdits[matchId];
    const finalScoreA = scoreDraft
      ? parseInt(scoreDraft.scoreA, 10)
      : match.teamAScore ?? undefined;
    const finalScoreB = scoreDraft
      ? parseInt(scoreDraft.scoreB, 10)
      : match.teamBScore ?? undefined;

    const statsMap = matchStatsEdits[matchId];
    const statsPayload: PlayerMatchStatInput[] = [];
    if (statsMap) {
      for (const slot of match.players) {
        const s = statsMap[slot.playerId];
        if (!s) continue;
        statsPayload.push({
          playerId: slot.playerId,
          kills: Math.max(0, parseInt(s.kills, 10) || 0),
          deaths: Math.max(0, parseInt(s.deaths, 10) || 0),
          assists: Math.max(0, parseInt(s.assists, 10) || 0),
        });
      }
    }

    const mvpPlayerId = matchMvpEdits[matchId] || undefined;
    const res = await verifyMatchResult(
      matchId,
      approved,
      statsPayload.length > 0 ? statsPayload : undefined,
      typeof finalScoreA === 'number' && Number.isFinite(finalScoreA) ? finalScoreA : undefined,
      typeof finalScoreB === 'number' && Number.isFinite(finalScoreB) ? finalScoreB : undefined,
      mvpPlayerId
    );
    if (!res.ok) {
      setAdminError(res.error ?? 'Failed to process match verification.');
    } else {
      setAdminSuccess(
        approved
          ? `${match.matchCode} verified, XP awarded, and dynamic ELO updated.`
          : `${match.matchCode} marked disputed.`
      );
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminSuccess(null);
    if (!tourTitle.trim()) return;
    const res = await createTournament({
      title: tourTitle.trim(),
      format:
        tourFormat.trim() ||
        (tourBracketType === 'double_elimination'
          ? '5v5 Double Elimination'
          : '5v5 Single Elimination'),
      prizePool: tourPrize.trim() || '1,000,000 MNT',
      maxTeams: tourMaxTeams,
      mode: tourMode,
      bracketType: tourBracketType,
      registrationMode: tourRegMode,
      logoUrl: tourLogoUrl,
      rules: tourRules.trim(),
      registrationDeadline: tourDeadline || undefined,
      startsAt: tourStartsAt || undefined,
      requireApproval: tourRequireApproval,
      description: tourDescription.trim(),
    });
    if (!res.ok) {
      setAdminError(res.error ?? 'Failed to publish tournament.');
    } else {
      setTourTitle('');
      setTourDescription('');
      setTourRules('');
      setAdminSuccess(isMn ? 'Шинэ тэмцээн нийтлэгдлээ.' : 'Tournament published.');
    }
  };

  const navGroups: NavGroup[] = [
    {
      groupLabel: isMn ? 'Хяналтын Дараалал' : 'Moderation Queue',
      items: [
        {
          id: 'matches',
          label: isMn ? 'Тоглолтууд' : 'Matches',
          icon: Swords,
          count: urgentMatchCount,
          highlight: urgentMatchCount > 0,
          staff: true,
        },
        {
          id: 'verifications',
          label: isMn ? 'ID Баталгаажуулалт' : 'ID Verify',
          icon: UserCheck,
          count: pendingVerifications.length,
          highlight: pendingVerifications.length > 0,
          staff: true,
        },
        {
          id: 'reports',
          label: isMn ? 'Гомдол' : 'Reports',
          icon: Flag,
          count: openReports.length,
          highlight: openReports.length > 0,
          staff: true,
        },
        {
          id: 'ai_moderator',
          label: isMn ? 'Auto AI Мод' : 'Auto AI Mod',
          icon: Bot,
          count: unreviewedAiCount,
          highlight: unreviewedAiCount > 0,
          staff: true,
        },
      ],
    },
    {
      groupLabel: isMn ? 'Лигийн Удирдлага' : 'League Operations',
      items: [
        {
          id: 'users',
          label: isMn ? 'Тоглогчид & Эрх' : 'Users & Roles',
          icon: Users,
          count: players.length,
          staff: true,
        },
        {
          id: 'tournaments',
          label: isMn ? 'Тэмцээн' : 'Tournaments',
          icon: Trophy,
          count: tournaments.length,
          staff: true,
        },
        {
          id: 'seasons',
          label: isMn ? 'Улирал' : 'Seasons',
          icon: Calendar,
          count: seasons.length,
          staff: false,
        },
      ],
    },
    {
      groupLabel: isMn ? 'Платформ & Систем' : 'Platform & Security',
      items: [
        {
          id: 'premium',
          label: isMn ? 'Premium Зөвшөөрөл' : 'Premium',
          icon: Crown,
          count: pendingCheckouts.length,
          highlight: pendingCheckouts.length > 0,
          staff: false,
        },
        {
          id: 'news',
          label: isMn ? 'Мэдээ, Зарлал' : 'News CMS',
          icon: Newspaper,
          count: news.length,
          staff: false,
        },
        {
          id: 'leaderboard',
          label: isMn ? 'ELO Тохиргоо' : 'ELO Calibration',
          icon: Sliders,
          staff: false,
        },
        {
          id: 'commands',
          label: isMn ? 'Комманд Консол' : 'Commands',
          icon: Terminal,
          staff: false,
        },
        {
          id: 'audit',
          label: isMn ? 'Аудит Бүртгэл' : 'Audit Logs',
          icon: History,
          count: adminAuditLogs.length,
          staff: false,
        },
      ],
    },
  ];

  const visibleNavGroups = navGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => i.staff || isAdmin),
    }))
    .filter((g) => g.items.length > 0);

  const flatNavItems = visibleNavGroups.flatMap((g) => g.items);

  const roleAccentText = isAdmin ? 'text-[#FF5500]' : 'text-[#38bdf8]';
  const roleNavActiveBg = isAdmin
    ? 'bg-[#FF5500] text-white shadow-[0_6px_18px_-6px_rgba(255,85,0,0.5)]'
    : 'bg-[#0284c7] text-white shadow-[0_6px_18px_-6px_rgba(56,189,248,0.45)]';

  return (
    <div className="space-y-5">
      {/* Lightbox Modal for Match & Verification Proof Screenshots */}
      {lightboxProof && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxProof(null)}
        >
          <div
            className="surface-panel relative max-w-4xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#FF5500] truncate">
                {lightboxProof.title}
              </div>
              <button
                type="button"
                onClick={() => setLightboxProof(null)}
                className="p-1.5 rounded-lg bg-[#19191d] border border-[#2a2a30] text-white hover:text-[#FF5500] cursor-pointer"
                aria-label="Close proof preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxProof.url}
              alt={lightboxProof.title}
              className="w-full max-h-[80vh] object-contain rounded-lg bg-[#09090b]"
            />
          </div>
        </div>
      )}

      {/* Executive Console Header */}
      <header className="surface-panel overflow-hidden">
        <div
          className="h-[2px] w-full"
          style={{
            background: isAdmin
              ? 'linear-gradient(90deg, transparent, rgba(255,85,0,0.9) 50%, transparent)'
              : 'linear-gradient(90deg, transparent, rgba(56,189,248,0.9) 50%, transparent)',
          }}
          aria-hidden="true"
        />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wider uppercase">
              <span className={roleAccentText}>
                {isAdmin ? 'OWNER ADMIN CONSOLE' : 'MODERATOR REVIEW CONSOLE'}
              </span>
              <span aria-hidden="true" className="text-[#52525B]">
                ·
              </span>
              <span className="text-[#94a3b8] font-mono-tabular lowercase truncate">
                {currentUser?.username} ({currentUser?.email ?? ''})
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {isAdmin
                ? isMn
                  ? 'Админ & Удирдлагын Төв'
                  : 'Operations & Moderation Console'
                : isMn
                ? 'Модераторын Хяналтын Самбар'
                : 'Moderator Review Console'}
            </h1>

            <p className="text-xs sm:text-sm text-[#94a3b8] max-w-2xl">
              {isAdmin
                ? isMn
                  ? 'Тоглолт баталгаажуулалт, тоглогчийн эрх, тэмцээн, улирал, Premium төлбөр ба системийн бүрэн удирдлага'
                  : 'Match verification, player IDs, brackets, seasonal archives, Premium checkouts, and RBAC'
                : isMn
                ? 'Тоглолтын баталгаажуулалт, цуцлах хүсэлт, маргаан шийдвэрлэлт, Standoff 2 ID шалгалт ба гомдлын хяналт'
                : 'Inspect match proofs, resolve cancel requests & disputes, verify Standoff 2 profiles, and close reports'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {totalUrgentActions > 0 ? (
              <button
                type="button"
                onClick={jumpToNextUrgent}
                className={`h-10 px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                  isAdmin
                    ? 'bg-[#FF5500] hover:bg-[#ff6a1f] cta-primary'
                    : 'bg-[#0284c7] hover:bg-[#0ea5e9]'
                }`}
              >
                <span>
                  {isMn
                    ? `Дараагийн шалгалт (${totalUrgentActions})`
                    : `Next Urgent Review (${totalUrgentActions})`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="h-10 px-3.5 rounded-xl bg-[#0e1b10] border border-[#60d480]/30 text-[#60d480] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{isMn ? 'Шалгах дараалал цэвэр байна' : 'All Queues Clear'}</span>
              </div>
            )}

            <div className="h-10 px-3.5 rounded-xl bg-[#0c0c10] border border-[#26262b] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap">
              {isAdmin ? (
                <ShieldAlert className="w-3.5 h-3.5 text-[#FF5500]" />
              ) : (
                <Shield className="w-3.5 h-3.5 text-[#38bdf8]" />
              )}
              <span className={roleAccentText}>{isAdmin ? 'OWNER ADMIN' : 'MODERATOR'}</span>
              <span aria-hidden="true" className="text-[#52525B]">
                ·
              </span>
              <span className="font-mono-tabular text-[#D4D4D8]">
                {isAdmin
                  ? `${players.length} ${isMn ? 'тоглогч' : 'users'} · ${moderatorCount} ${isMn ? 'мод' : 'mod'}`
                  : `${players.length} ${isMn ? 'тоглогч' : 'users'}`}
              </span>
            </div>
          </div>
        </div>

        {/* Moderator Scope Bar (Shown cleanly to Moderators so responsibilities are immediately clear) */}
        {!isAdmin && (
          <div className="px-5 sm:px-6 py-2.5 border-t border-[#202026] bg-[#0c0d11] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94a3b8]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#38bdf8]">
                {isMn ? 'Модераторын эрх:' : 'Moderator Scope:'}
              </span>
              <span>
                {isMn
                  ? 'Тоглолт батлах & цуцлах · Маргаан шийдэх · ID шалгах · Гомдол хаах · Тэмцээн DQ/MVP · Тоглогч бан'
                  : 'Match Verify & Cancel · Disputes · ID Proofs · Reports · Tournament DQ/MVP · Suspensions'}
              </span>
            </div>
            <span className="font-mono-tabular text-[#71717A]">
              {isMn ? 'Системийн тохиргоо: Owner Only' : 'System Ops: Owner Only'}
            </span>
          </div>
        )}

        {/* Live Platform Telemetry Sub-Row */}
        <div className="px-5 sm:px-6 py-2.5 border-t border-[#202026] bg-[#09090c] flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-[#94a3b8]">
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[#71717A]">{isMn ? 'Нээлттэй лобби:' : 'Open Lobbies:'}</span>
            <span className="font-mono-tabular font-bold text-white">{openLobbiesCount}</span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[#71717A]">{isMn ? 'Шууд тоглолт:' : 'Live Matches:'}</span>
            <span className="font-mono-tabular font-bold text-[#FF5500]">{liveMatches.length}</span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[#71717A]">{isMn ? 'Баталгаажсан тоглогч:' : 'Verified Players:'}</span>
            <span className="font-mono-tabular font-bold text-[#60d480]">
              {verifiedPlayersCount}/{players.length}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[#71717A]">{isMn ? 'Идэвхтэй тэмцээн:' : 'Active Cups:'}</span>
            <span className="font-mono-tabular font-bold text-[#ffcc00]">{activeTournamentsCount}</span>
          </div>
        </div>
      </header>

      {/* Unified 4-Column KPI Command Strip */}
      <section className="surface-panel grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#222229] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setTab('matches');
            setMatchStatusFilter(urgentMatchCount > 0 ? 'action_needed' : 'all');
          }}
          className={`relative p-4 sm:px-5 text-left transition-colors cursor-pointer ${
            effectiveTab === 'matches' ? 'bg-[#18181d]' : 'hover:bg-[#17171c]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline text-[#A1A1AA]">
              {isMn ? 'Тоглолтын Дараалал' : 'Match Queue'}
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#FF5500]/10 border border-[#FF5500]/25 flex items-center justify-center shrink-0">
              <Swords className="w-3.5 h-3.5 text-[#FF5500]" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-bold font-mono-tabular text-white">
              {urgentMatchCount}
            </span>
            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular truncate">
              {cancelRequestedMatches.length > 0 && (
                <span className="text-[#ffcc00] font-semibold">
                  {cancelRequestedMatches.length} {isMn ? 'цуцлах' : 'cancel'}
                </span>
              )}
              {disputedMatches.length > 0 && (
                <span className="text-[#ff8a8a] font-semibold">
                  {disputedMatches.length} {isMn ? 'маргаан' : 'dispute'}
                </span>
              )}
              {cancelRequestedMatches.length === 0 && disputedMatches.length === 0 && (
                <span className="text-[#71717A]">
                  {matches.length} {isMn ? 'нийт' : 'total'}
                </span>
              )}
            </div>
          </div>
          {effectiveTab === 'matches' && (
            <span
              aria-hidden="true"
              className={`absolute bottom-0 inset-x-4 h-[2px] ${
                isAdmin ? 'bg-[#FF5500]' : 'bg-[#38bdf8]'
              }`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('verifications');
            setVerifFilter(pendingVerifications.length > 0 ? 'pending' : 'all');
          }}
          className={`relative p-4 sm:px-5 text-left transition-colors cursor-pointer ${
            effectiveTab === 'verifications' ? 'bg-[#18181d]' : 'hover:bg-[#17171c]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline text-[#A1A1AA]">
              {isMn ? 'ID Шалгах Хүсэлт' : 'ID Verifications'}
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#FF5500]/10 border border-[#FF5500]/25 flex items-center justify-center shrink-0">
              <UserCheck className="w-3.5 h-3.5 text-[#FF5500]" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-bold font-mono-tabular text-[#FF5500]">
              {pendingVerifications.length}
            </span>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {verificationRequests.length} {isMn ? 'нийт' : 'total'}
            </span>
          </div>
          {effectiveTab === 'verifications' && (
            <span
              aria-hidden="true"
              className={`absolute bottom-0 inset-x-4 h-[2px] ${
                isAdmin ? 'bg-[#FF5500]' : 'bg-[#38bdf8]'
              }`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('reports');
            setReportFilter(openReports.length > 0 ? 'open' : 'all');
          }}
          className={`relative p-4 sm:px-5 text-left transition-colors cursor-pointer ${
            effectiveTab === 'reports' ? 'bg-[#18181d]' : 'hover:bg-[#17171c]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline text-[#A1A1AA]">
              {isMn ? 'Нээлттэй Гомдол' : 'Open Reports'}
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#ffcc00]/10 border border-[#ffcc00]/25 flex items-center justify-center shrink-0">
              <Flag className="w-3.5 h-3.5 text-[#ffcc00]" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-bold font-mono-tabular text-[#ffcc00]">
              {openReports.length}
            </span>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {reports.length} {isMn ? 'нийт' : 'logged'}
            </span>
          </div>
          {effectiveTab === 'reports' && (
            <span
              aria-hidden="true"
              className={`absolute bottom-0 inset-x-4 h-[2px] ${
                isAdmin ? 'bg-[#FF5500]' : 'bg-[#38bdf8]'
              }`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab(isAdmin ? 'premium' : 'tournaments')}
          className={`relative p-4 sm:px-5 text-left transition-colors cursor-pointer ${
            (isAdmin && effectiveTab === 'premium') || (!isAdmin && effectiveTab === 'tournaments')
              ? 'bg-[#18181d]'
              : 'hover:bg-[#17171c]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline text-[#A1A1AA]">
              {isAdmin
                ? isMn
                  ? 'Premium Төлбөр'
                  : 'Pending Checkouts'
                : isMn
                ? 'Тэмцээн & Баг'
                : 'Cups & Squads'}
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#60d480]/10 border border-[#60d480]/25 flex items-center justify-center shrink-0">
              {isAdmin ? (
                <Crown className="w-3.5 h-3.5 text-[#60d480]" />
              ) : (
                <Trophy className="w-3.5 h-3.5 text-[#60d480]" />
              )}
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-2xl font-bold font-mono-tabular text-[#60d480]">
              {isAdmin ? pendingCheckouts.length : tournaments.length}
            </span>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {isAdmin
                ? `${subscriptions.filter((s) => s.status === 'active').length} VIP`
                : `${teams.length} ${isMn ? 'баг' : 'squads'}`}
            </span>
          </div>
          {((isAdmin && effectiveTab === 'premium') ||
            (!isAdmin && effectiveTab === 'tournaments')) && (
            <span
              aria-hidden="true"
              className={`absolute bottom-0 inset-x-4 h-[2px] ${
                isAdmin ? 'bg-[#FF5500]' : 'bg-[#38bdf8]'
              }`}
            />
          )}
        </button>
      </section>

      {/* Live Queue Telemetry Pipeline & Role-Adaptive Workbench */}
      {(() => {
        const activeVipCount = players.filter((p) => isPlayerVip(p)).length;
        const pipelineSegments = [
          {
            id: 'cancel',
            label: isMn ? 'Цуцлах хүсэлт' : 'Cancel Req',
            count: cancelRequestedMatches.length,
            color: '#ffcc00',
            onClick: () => {
              setTab('matches');
              setMatchStatusFilter('action_needed');
            },
          },
          {
            id: 'dispute',
            label: isMn ? 'Маргаан' : 'Disputes',
            count: disputedMatches.length,
            color: '#ef4444',
            onClick: () => {
              setTab('matches');
              setMatchStatusFilter('action_needed');
            },
          },
          {
            id: 'verify',
            label: isMn ? 'Тоглолт батлах' : 'Match Verify',
            count: pendingMatches.length,
            color: '#FF5500',
            onClick: () => {
              setTab('matches');
              setMatchStatusFilter('action_needed');
            },
          },
          {
            id: 'id',
            label: isMn ? 'ID шалгалт' : 'ID Checks',
            count: pendingVerifications.length,
            color: '#38bdf8',
            onClick: () => {
              setTab('verifications');
              setVerifFilter('pending');
            },
          },
          {
            id: 'reports',
            label: isMn ? 'Гомдол' : 'Reports',
            count: openReports.length,
            color: '#f59e0b',
            onClick: () => {
              setTab('reports');
              setReportFilter('open');
            },
          },
          ...(isAdmin
            ? [
                {
                  id: 'vip',
                  label: isMn ? 'Premium' : 'Checkouts',
                  count: pendingCheckouts.length,
                  color: '#22c55e',
                  onClick: () => setTab('premium'),
                },
              ]
            : []),
        ];
        const pipelineTotal = pipelineSegments.reduce((sum, s) => sum + s.count, 0);

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Queue Distribution Telemetry */}
            <section className="surface-panel xl:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-overline text-[#A1A1AA]">
                    {isMn ? 'ШУУРХАЙ ДАРААЛЛЫН ТЕЛЕМЕТР' : 'LIVE QUEUE PIPELINE'}
                  </div>
                  <div className="font-display text-sm font-bold text-white mt-0.5">
                    {pipelineTotal > 0
                      ? isMn
                        ? `${pipelineTotal} шийдвэр хүлээгдэж байна`
                        : `${pipelineTotal} pending actions across queues`
                      : isMn
                      ? 'Бүх хяналтын дараалал цэвэр байна'
                      : 'All operational queues are clear'}
                  </div>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-[#94a3b8]">
                  {liveMatches.length} {isMn ? 'шууд' : 'live'}
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-[#09090c] border border-[#222229] overflow-hidden flex">
                {pipelineTotal === 0 ? (
                  <div className="h-full w-full bg-[#22c55e]/45" />
                ) : (
                  pipelineSegments.map((seg) =>
                    seg.count > 0 ? (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={seg.onClick}
                        title={`${seg.label}: ${seg.count}`}
                        style={{
                          width: `${(seg.count / pipelineTotal) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                        className="h-full hover:brightness-125 transition-all cursor-pointer"
                      />
                    ) : null
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px]">
                {pipelineSegments.map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={seg.onClick}
                    className="inline-flex items-center gap-1.5 text-[#D4D4D8] hover:text-white cursor-pointer transition-colors"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <span>{seg.label}</span>
                    <span className="font-mono-tabular font-bold text-white">{seg.count}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Role-Adaptive Workbench Strip */}
            {isAdmin ? (
              <section className="surface-panel xl:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-overline text-[#FF5500]">
                      {isMn ? 'ЭЗЭМШИГЧ АДМИН · СИСТЕМИЙН УДИРДЛАГА' : 'OWNER EXECUTIVE WORKBENCH'}
                    </div>
                    <div className="font-display text-sm font-bold text-white mt-0.5">
                      {isMn
                        ? 'Платформын төлөв ба шуурхай шилжилт'
                        : 'Platform health & rapid system shortcuts'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-[#D4D4D8]">
                    <span>
                      {players.length} <span className="text-[#71717A]">{isMn ? 'тоглогч' : 'players'}</span>
                    </span>
                    <span className="text-[#38bdf8]">
                      {moderatorCount} <span className="text-[#71717A]">{isMn ? 'мод' : 'mods'}</span>
                    </span>
                    <span className="text-[#ffcc00]">
                      {activeVipCount} <span className="text-[#71717A]">VIP</span>
                    </span>
                    <span className="text-[#60d480]">
                      {verifiedMatchesList.length}{' '}
                      <span className="text-[#71717A]">{isMn ? 'баталсан' : 'verified'}</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { id: 'seasons', label: isMn ? 'Улирал' : 'Seasons', icon: Calendar },
                      { id: 'premium', label: isMn ? 'Premium' : 'Premium', icon: Crown },
                      { id: 'news', label: isMn ? 'Мэдээ CMS' : 'News CMS', icon: Newspaper },
                      { id: 'commands', label: isMn ? 'Терминал' : 'Commands', icon: Terminal },
                      { id: 'audit', label: isMn ? 'Аудит' : 'Audit Logs', icon: History },
                    ] as const
                  ).map((shortcut) => {
                    const ShortcutIcon = shortcut.icon;
                    const active = effectiveTab === shortcut.id;
                    return (
                      <button
                        key={shortcut.id}
                        type="button"
                        onClick={() => setTab(shortcut.id)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#FF5500]/15 border-[#FF5500]/50 text-[#FF5500]'
                            : 'bg-[#0c0c10] hover:bg-[#17171d] border-[#25252d] text-[#E4E4E7]'
                        }`}
                      >
                        <ShortcutIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{shortcut.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : (
              <section className="surface-panel xl:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-overline text-[#38bdf8]">
                      {isMn ? 'МОДЕРАТОРЫН ШУУРХАЙ АЖЛЫН ТАЛБАР' : 'MODERATOR TRIAGE DESK'}
                    </div>
                    <div className="font-display text-sm font-bold text-white mt-0.5">
                      {isMn
                        ? 'Хамгийн яаралтай хяналтын ажлууд руу 1 даралтаар шилжих'
                        : 'One-click triage cards for active moderation queues'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    {
                      label: isMn ? 'Цуцлах хүсэлт' : 'Cancel Req',
                      count: cancelRequestedMatches.length,
                      color: 'text-[#ffcc00]',
                      onClick: () => {
                        setTab('matches');
                        setMatchStatusFilter('action_needed');
                      },
                    },
                    {
                      label: isMn ? 'Маргаантай' : 'Disputes',
                      count: disputedMatches.length,
                      color: 'text-[#ef4444]',
                      onClick: () => {
                        setTab('matches');
                        setMatchStatusFilter('action_needed');
                      },
                    },
                    {
                      label: isMn ? 'ID Шалгалт' : 'ID Proofs',
                      count: pendingVerifications.length,
                      color: 'text-[#38bdf8]',
                      onClick: () => {
                        setTab('verifications');
                        setVerifFilter('pending');
                      },
                    },
                    {
                      label: isMn ? 'Гомдол' : 'Reports',
                      count: openReports.length,
                      color: 'text-[#f59e0b]',
                      onClick: () => {
                        setTab('reports');
                        setReportFilter('open');
                      },
                    },
                  ].map((card) => (
                    <button
                      key={card.label}
                      type="button"
                      onClick={card.onClick}
                      className="px-3 py-2 rounded-xl bg-[#0c0d12] hover:bg-[#141720] border border-[#242733] hover:border-[#38bdf8]/45 text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] text-[#94a3b8] truncate">{card.label}</div>
                      <div className={`font-display text-lg font-bold font-mono-tabular ${card.color}`}>
                        {card.count}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {adminError && <ErrorBanner message={adminError} onDismiss={() => setAdminError(null)} />}
      {adminSuccess && (
        <div className="px-4 py-3 rounded-xl bg-[#0e1b10] border border-[#60d480]/30 text-xs text-[#60d480] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{adminSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdminSuccess(null)}
            className="text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Compact Horizontal Nav (< lg) */}
      <div className="lg:hidden overflow-x-auto pb-1">
        <div className="segmented-shell min-w-max flex items-center gap-0.5">
          {flatNavItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? isAdmin
                      ? 'bg-[#FF5500] text-white shadow-sm'
                      : 'bg-[#0284c7] text-white shadow-sm'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono-tabular text-[10px] ${
                      active
                        ? 'text-white/90'
                        : item.highlight
                        ? isAdmin
                          ? 'text-[#FF5500]'
                          : 'text-[#38bdf8]'
                        : 'text-[#71717A]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split SaaS Workspace: Persistent Left Rail + Operational Viewport */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Navigation Rail (Desktop) */}
        <aside className="surface-panel hidden lg:flex lg:flex-col w-64 shrink-0 p-3 space-y-5 sticky top-20">
          {visibleNavGroups.map((group) => (
            <div key={group.groupLabel} className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#71717A]">
                {group.groupLabel}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = effectiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full px-2.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? roleNavActiveBg
                        : 'text-[#A1A1AA] hover:bg-[#19191d] hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-white' : 'text-[#71717A]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span
                        className={`font-mono-tabular text-[11px] shrink-0 ${
                          active
                            ? 'text-white'
                            : item.highlight
                            ? isAdmin
                              ? 'text-[#FF5500] font-bold'
                              : 'text-[#38bdf8] font-bold'
                            : 'text-[#71717A]'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Rail Operator Summary Card */}
          <div className="pt-3 border-t border-[#202026]">
            <div className="surface-sunken p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className={`font-bold ${roleAccentText}`}>
                  {isAdmin ? (isMn ? 'Эзэмшигч Админ' : 'Owner Admin') : isMn ? 'Модератор' : 'Moderator'}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#94a3b8]">
                  {liveMatches.length} {isMn ? 'идэвхтэй' : 'live'}
                </span>
              </div>
              <div className="text-[11px] text-[#94a3b8] truncate">
                {currentUser?.username}
              </div>
              <div className="text-[11px] font-mono-tabular text-[#D4D4D8] pt-0.5">
                {totalUrgentActions > 0 ? (
                  <span className="text-[#ffcc00] font-semibold">
                    {totalUrgentActions} {isMn ? 'шалгах ажил хүлээгдэж байна' : 'items need review'}
                  </span>
                ) : (
                  <span className="text-[#60d480]">
                    {isMn ? 'Бүх дараалал цэвэр' : 'Queue healthy'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Operational Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* 1. MATCHES & DISPUTES TAB */}
          {effectiveTab === 'matches' && (
            <div className="space-y-5">
              {cancelRequestedMatches.length > 0 && (
                <section className="surface-panel border-[#ffcc00]/45 divide-y divide-[#242429] overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#191408] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#ffcc00]" />
                      <span className="font-display text-sm font-bold text-[#ffcc00]">
                        {isMn
                          ? 'Тоглолт цуцлах хүсэлтүүд (Модераторын шийдвэр)'
                          : 'Match Cancel Requests Requiring Moderator Action'}
                      </span>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#ffcc00] font-bold">
                      {cancelRequestedMatches.length}
                    </span>
                  </div>
                  {cancelRequestedMatches.map((m) => (
                    <div key={m.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-[#94a3b8]">
                          <span className="font-mono-tabular text-[#FF5500] font-bold">
                            {m.matchCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getModeMeta(m.mode, language).short}</span>
                          <span aria-hidden="true">·</span>
                          <span>{m.mapName ?? 'TBD'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{m.status.replace('_', ' ')}</span>
                        </div>
                        <span className="text-[#ffcc00] font-semibold">
                          {isMn ? 'Илгээсэн:' : 'Requested by:'}{' '}
                          {m.cancelRequestedByUsername ?? m.cancelRequestedBy}
                        </span>
                      </div>

                      <div className="surface-sunken px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[#FF5500] shrink-0" aria-hidden="true" />
                          <span className="font-display text-sm font-bold text-white truncate">
                            {m.teamAName}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-tabular font-bold text-[#A1A1AA]">VS</span>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {m.teamBName}
                          </span>
                          <span className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0" aria-hidden="true" />
                        </div>
                      </div>

                      {m.cancelRequestReason && (
                        <div className="surface-sunken px-3.5 py-2.5 text-xs text-[#e4e4e7]">
                          <span className="text-[#A1A1AA] mr-1.5">
                            {isMn ? 'Шалтгаан:' : 'Reason:'}
                          </span>
                          {m.cancelRequestReason}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          value={cancelNotes[m.id] ?? ''}
                          onChange={(e) =>
                            setCancelNotes((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder={
                            isMn
                              ? 'Модераторын тайлбар (заавал биш)...'
                              : 'Moderator resolution note (optional)...'
                          }
                          className="input-arena flex-1 px-3 py-1.5 text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={modCancelBusyId === m.id}
                            onClick={async () => {
                              setAdminError(null);
                              setAdminSuccess(null);
                              setModCancelBusyId(m.id);
                              const res = await resolveMatchCancelRequest(
                                m.id,
                                'approve',
                                cancelNotes[m.id] || undefined
                              );
                              setModCancelBusyId(null);
                              if (!res.ok) {
                                setAdminError(res.error ?? 'Could not approve match cancel.');
                              } else {
                                setAdminSuccess(
                                  isMn
                                    ? `${m.matchCode} тоглолтыг модератор цуцаллаа.`
                                    : `${m.matchCode} cancelled by moderator.`
                                );
                              }
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Цуцлахыг зөвшөөрөх' : 'Approve & Cancel'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={modCancelBusyId === m.id}
                            onClick={async () => {
                              setAdminError(null);
                              setAdminSuccess(null);
                              setModCancelBusyId(m.id);
                              const res = await resolveMatchCancelRequest(
                                m.id,
                                'reject',
                                cancelNotes[m.id] || undefined
                              );
                              setModCancelBusyId(null);
                              if (!res.ok) {
                                setAdminError(res.error ?? 'Could not reject cancel request.');
                              } else {
                                setAdminSuccess(
                                  isMn
                                    ? `${m.matchCode} цуцлах хүсэлтийг татгалзлаа.`
                                    : `${m.matchCode} cancel request rejected.`
                                );
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-[#e4e4e7] text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {isMn ? 'Татгалзах' : 'Reject'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {disputedMatches.length > 0 && (
                <section className="surface-panel border-[#ff2b2b]/40 divide-y divide-[#242429] overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#1b0c0c] flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[#ff8a8a]">
                      {isMn
                        ? 'Маргаантай тоглолтууд (Dispute Resolution)'
                        : 'Disputed Matches Requiring Resolution'}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#ff8a8a] font-bold">
                      {disputedMatches.length}
                    </span>
                  </div>
                  {disputedMatches.map((m) => {
                    const scoreDraft = matchScoreEdits[m.id] ?? {
                      scoreA: m.teamAScore !== null ? String(m.teamAScore) : '13',
                      scoreB: m.teamBScore !== null ? String(m.teamBScore) : '9',
                    };
                    return (
                      <div key={m.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-[#94a3b8]">
                            <span className="font-mono-tabular text-[#FF5500] font-bold">
                              {m.matchCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getModeMeta(m.mode, language).short}</span>
                            <span aria-hidden="true">·</span>
                            <span>{m.mapName ?? 'TBD'}</span>
                          </div>
                          <span className="text-[#ff8a8a] font-semibold">
                            {m.disputeReason ?? 'Disputed during verification'}
                          </span>
                        </div>

                        <div className="surface-sunken px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-[#FF5500] shrink-0" aria-hidden="true" />
                            <span className="font-display text-sm font-bold text-white truncate">
                              {m.teamAName}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-xs font-bold text-[#ff8a8a] px-2.5 py-0.5 rounded bg-[#09090c] border border-[#2a2a33]">
                            {m.teamAScore ?? '-'} : {m.teamBScore ?? '-'}
                          </span>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-display text-sm font-bold text-white truncate">
                              {m.teamBName}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0" aria-hidden="true" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                          <div className="lg:col-span-3 flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={30}
                              value={scoreDraft.scoreA}
                              onChange={(e) =>
                                setMatchScoreEdits((prev) => ({
                                  ...prev,
                                  [m.id]: { ...scoreDraft, scoreA: e.target.value },
                                }))
                              }
                              className="input-arena w-16 px-2 py-1.5 text-center text-xs font-mono-tabular"
                            />
                            <span className="text-[#71717A]">:</span>
                            <input
                              type="number"
                              min={0}
                              max={30}
                              value={scoreDraft.scoreB}
                              onChange={(e) =>
                                setMatchScoreEdits((prev) => ({
                                  ...prev,
                                  [m.id]: { ...scoreDraft, scoreB: e.target.value },
                                }))
                              }
                              className="input-arena w-16 px-2 py-1.5 text-center text-xs font-mono-tabular"
                            />
                          </div>

                          <div className="lg:col-span-3">
                            <select
                              value={matchMvpEdits[m.id] ?? ''}
                              onChange={(e) =>
                                setMatchMvpEdits((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                              className="input-arena w-full px-2.5 py-1.5 text-xs"
                            >
                              <option value="">
                                {isMn ? 'MVP сонгох (заавал биш)' : 'Select MVP (optional)'}
                              </option>
                              {m.players.map((p) => (
                                <option key={p.playerId} value={p.playerId}>
                                  [{p.teamSide ?? '-'}] {p.username}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="lg:col-span-3">
                            <input
                              type="text"
                              value={disputeNotes[m.id] ?? ''}
                              onChange={(e) =>
                                setDisputeNotes((prev) => ({ ...prev, [m.id]: e.target.value }))
                              }
                              placeholder={isMn ? 'Шийдвэрийн тайлбар...' : 'Resolution note...'}
                              className="input-arena w-full px-2.5 py-1.5 text-xs"
                            />
                          </div>

                          <div className="lg:col-span-3 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={aiAuditBusyId === m.id}
                              onClick={async () => {
                                setAdminError(null);
                                setAiAuditBusyId(m.id);
                                const res = await analyzeMatchWithAi(m.id);
                                setAiAuditBusyId(null);
                                if (!res.ok) setAdminError(res.error ?? 'AI Audit failed.');
                                else
                                  setAdminSuccess(
                                    isMn
                                      ? `${m.matchCode} AI шинжилгээ хийгдлээ.`
                                      : `${m.matchCode} AI audit complete.`
                                  );
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>{aiAuditBusyId === m.id ? '...' : 'AI'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setAdminError(null);
                                const res = await resolveMatchDispute(m.id, {
                                  action: 'verify',
                                  teamAScore: parseInt(scoreDraft.scoreA, 10),
                                  teamBScore: parseInt(scoreDraft.scoreB, 10),
                                  mvpPlayerId: matchMvpEdits[m.id] || undefined,
                                  note: disputeNotes[m.id] || undefined,
                                });
                                if (!res.ok) setAdminError(res.error ?? 'Failed to resolve dispute.');
                                else
                                  setAdminSuccess(
                                    isMn
                                      ? `${m.matchCode} маргаан шийдэгдэж баталгаажлаа.`
                                      : `${m.matchCode} dispute resolved and verified.`
                                  );
                              }}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-[#0f1f0f] border border-[#60d480]/40 text-[#60d480] text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              {isMn ? 'Шийдвэрлэх & Батлах' : 'Resolve & Verify'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setAdminError(null);
                                const res = await resolveMatchDispute(m.id, {
                                  action: 'cancel',
                                  note: disputeNotes[m.id] || undefined,
                                });
                                if (!res.ok) setAdminError(res.error ?? 'Failed to cancel match.');
                                else setAdminSuccess(`${m.matchCode} cancelled.`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#19191d] border border-[#2a2a30] text-[#ff8a8a] text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              {isMn ? 'Цуцлах' : 'Cancel'}
                            </button>
                          </div>
                        </div>

                        {m.aiAnalysis && (
                          <div className="surface-sunken px-3.5 py-2.5 border-[#38bdf8]/30 text-xs space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular">
                              <span className="inline-flex items-center gap-1.5 font-bold text-[#38bdf8]">
                                <Bot className="w-3.5 h-3.5" />
                                <span>
                                  AI AUDIT · {m.aiAnalysis.verdict.replace(/_/g, ' ').toUpperCase()}
                                </span>
                              </span>
                              <span className="text-[#94a3b8]">
                                {m.aiAnalysis.confidence}% · {m.aiAnalysis.model}
                              </span>
                            </div>
                            <p className="text-[#D4D4D8]">
                              {isMn ? m.aiAnalysis.summaryMn : m.aiAnalysis.summaryEn}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              <section className="surface-panel overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#26262b] bg-[#0e0e11] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[#FF5500]" />
                      <h2 className="font-display text-sm font-bold text-white">
                        {isMn ? 'Тоглолтын Бүртгэл & Баталгаажуулалт' : 'Match Verification Queue'}
                      </h2>
                      <span className="text-xs font-mono-tabular text-[#94a3b8]">
                        ({filteredQueueMatches.length})
                      </span>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={matchSearch}
                        onChange={(e) => setMatchSearch(e.target.value)}
                        placeholder={isMn ? 'Код, баг, тоглогч, мап хайх...' : 'Search code, team, player...'}
                        className="input-arena w-full pl-9 pr-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="segmented-shell flex flex-wrap gap-0.5 w-fit">
                    {[
                      {
                        id: 'all' as const,
                        label: isMn ? `Бүгд (${matches.length})` : `All (${matches.length})`,
                      },
                      {
                        id: 'action_needed' as const,
                        label: isMn
                          ? `Шийдэх (${actionNeededIds.size})`
                          : `Action (${actionNeededIds.size})`,
                      },
                      {
                        id: 'live' as const,
                        label: isMn
                          ? `Идэвхтэй (${liveMatches.length})`
                          : `Live (${liveMatches.length})`,
                      },
                      {
                        id: 'verified' as const,
                        label: isMn
                          ? `Шалгасан (${verifiedMatchesList.length})`
                          : `Verified (${verifiedMatchesList.length})`,
                      },
                      {
                        id: 'cancelled' as const,
                        label: isMn
                          ? `Цуцалсан (${cancelledMatchesList.length})`
                          : `Cancelled (${cancelledMatchesList.length})`,
                      },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMatchStatusFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          matchStatusFilter === opt.id
                            ? 'bg-[#FF5500] text-white'
                            : 'text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredQueueMatches.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title={
                        matches.length === 0
                          ? isMn
                            ? 'Тоглолт бүртгэгдээгүй байна'
                            : 'No Matches Recorded Yet'
                          : isMn
                          ? 'Энэ хайлт эсвэл ангилалд тоглолт алга'
                          : 'No Matches in This View'
                      }
                      description={
                        matches.length === 0
                          ? 'Live and submitted matches from real matchmaking queues and custom lobbies will appear here for verification.'
                          : isMn
                          ? 'Өөр төлөвийн шүүлтүүр эсвэл хайлтын үгээ цэвэрлээд шалгана уу.'
                          : 'Switch filter tabs or clear search above to view other competitive matches.'
                      }
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-[#202026]">
                    {filteredQueueMatches.map((m) => {
                      const scoreDraft = matchScoreEdits[m.id] ?? {
                        scoreA: m.teamAScore !== null ? String(m.teamAScore) : '13',
                        scoreB: m.teamBScore !== null ? String(m.teamBScore) : '9',
                      };
                      const isExpanded = expandedMatchStatsId === m.id;
                      const mapMeta = STANDOFF_MAPS.find((mp) => mp.name === m.mapName);
                      const modeMeta = getModeMeta(m.mode, language);
                      return (
                        <div key={m.id} className="p-5 space-y-4 hover:bg-[#15151a] transition-colors">
                          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                            <div className="space-y-2 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8]">
                                {mapMeta?.imageUrl && (
                                  <div className="w-8 h-5 rounded overflow-hidden border border-[#27272A] shrink-0 hidden sm:block">
                                    <SafeImage
                                      src={mapMeta.imageUrl}
                                      alt={mapMeta.name}
                                      fallbackLabel={mapMeta.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                )}
                                <span className="font-mono-tabular text-[#FF5500] font-bold">
                                  {m.matchCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#D4D4D8] font-semibold">{modeMeta.short}</span>
                                <span aria-hidden="true">·</span>
                                <span>{m.mapName ?? 'TBD'}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`capitalize font-semibold ${
                                    m.status === 'verified'
                                      ? 'text-[#60d480]'
                                      : m.status === 'pending_verification'
                                      ? 'text-[#ffcc00]'
                                      : m.status === 'disputed'
                                      ? 'text-[#ff8a8a]'
                                      : 'text-[#FFFFFF]'
                                  }`}
                                >
                                  {m.status.replace('_', ' ')}
                                </span>
                                {m.opponentConfirmedBy && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#60d480] font-semibold">
                                      {isMn ? 'Эсрэг тал баталсан' : 'Opponent Confirmed'}
                                    </span>
                                  </>
                                )}
                                {m.status !== 'verified' &&
                                  m.status !== 'cancelled' &&
                                  m.cancelRequestedBy && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-[#ffcc00] font-semibold">
                                        {isMn ? 'Цуцлах хүсэлттэй' : 'Cancel Requested'}
                                      </span>
                                    </>
                                  )}
                                {m.mvpPlayerId && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#ffcc00] font-semibold">
                                      MVP:{' '}
                                      {players.find((p) => p.id === m.mvpPlayerId)?.username ??
                                        m.mvpPlayerId}
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="surface-sunken px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full bg-[#FF5500] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                                    {m.teamAName}
                                  </span>
                                </div>

                                <span className="font-mono-tabular text-sm sm:text-base font-bold text-[#FF5500] px-3 py-0.5 rounded-lg bg-[#09090c] border border-[#2a2a33] shrink-0">
                                  {m.teamAScore ?? '-'} : {m.teamBScore ?? '-'}
                                </span>

                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                                    {m.teamBName}
                                  </span>
                                  <span
                                    className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0"
                                    aria-hidden="true"
                                  />
                                </div>
                              </div>

                              <div className="text-xs text-[#94a3b8]">
                                {isMn ? 'Илгээсэн тоглогч:' : 'Submitted by:'}{' '}
                                <span className="text-[#FFFFFF] font-semibold">
                                  {players.find((p) => p.id === m.submittedBy)?.username ??
                                    (m.submittedBy || '—')}
                                </span>
                                {m.proofUrl ? ` · ${m.proofUrl}` : ''}
                              </div>

                              {(m.proofImageUrl || m.standoffIdImageUrl) && (
                                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                                  {m.proofImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightboxProof({
                                          url: m.proofImageUrl!,
                                          title: `${m.matchCode} · Leaderboard Screenshot`,
                                        })
                                      }
                                      className="group inline-flex items-center gap-2.5 p-1.5 rounded-xl bg-[#0b0b0d] border border-[#26262b] hover:border-[#FF5500] cursor-pointer transition-colors"
                                    >
                                      <img
                                        src={m.proofImageUrl}
                                        alt={`${m.matchCode} leaderboard proof`}
                                        className="w-28 h-16 object-cover rounded-lg group-hover:scale-[1.03] transition-transform"
                                      />
                                      <span className="text-xs text-[#FF5500] font-semibold pr-2 inline-flex items-center gap-1 whitespace-nowrap">
                                        <ImageIcon className="w-3.5 h-3.5" />
                                        {isMn ? 'Leaderboard шалгах' : 'Leaderboard'}
                                      </span>
                                    </button>
                                  )}

                                  {m.standoffIdImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightboxProof({
                                          url: m.standoffIdImageUrl!,
                                          title: `${m.matchCode} · Standoff 2 ID Screenshot`,
                                        })
                                      }
                                      className="group inline-flex items-center gap-2.5 p-1.5 rounded-xl bg-[#0b0b0d] border border-[#26262b] hover:border-[#60d480] cursor-pointer transition-colors"
                                    >
                                      <img
                                        src={m.standoffIdImageUrl}
                                        alt={`${m.matchCode} Standoff 2 ID proof`}
                                        className="w-28 h-16 object-cover rounded-lg group-hover:scale-[1.03] transition-transform"
                                      />
                                      <span className="text-xs text-[#60d480] font-semibold pr-2 inline-flex items-center gap-1 whitespace-nowrap">
                                        <ImageIcon className="w-3.5 h-3.5" />
                                        {isMn ? 'Standoff 2 ID шалгах' : 'SO2 ID Proof'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2 shrink-0">
                              {m.status === 'pending_verification' && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min={0}
                                      max={30}
                                      value={scoreDraft.scoreA}
                                      onChange={(e) =>
                                        setMatchScoreEdits((prev) => ({
                                          ...prev,
                                          [m.id]: { ...scoreDraft, scoreA: e.target.value },
                                        }))
                                      }
                                      aria-label="Team A verified score"
                                      className="input-arena w-14 px-2 py-1.5 text-center text-xs font-mono-tabular"
                                    />
                                    <span className="text-[#71717a]">:</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={30}
                                      value={scoreDraft.scoreB}
                                      onChange={(e) =>
                                        setMatchScoreEdits((prev) => ({
                                          ...prev,
                                          [m.id]: { ...scoreDraft, scoreB: e.target.value },
                                        }))
                                      }
                                      aria-label="Team B verified score"
                                      className="input-arena w-14 px-2 py-1.5 text-center text-xs font-mono-tabular"
                                    />
                                  </div>

                                  <select
                                    value={matchMvpEdits[m.id] ?? ''}
                                    onChange={(e) =>
                                      setMatchMvpEdits((prev) => ({
                                        ...prev,
                                        [m.id]: e.target.value,
                                      }))
                                    }
                                    aria-label="Select match MVP"
                                    className="input-arena px-2.5 py-2 text-xs"
                                  >
                                    <option value="">
                                      {isMn ? 'Авто/MVP байхгүй' : 'Auto/None MVP'}
                                    </option>
                                    {m.players.map((slot) => (
                                      <option key={slot.playerId} value={slot.playerId}>
                                        [{slot.teamSide ?? '-'}] {slot.username}
                                      </option>
                                    ))}
                                  </select>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedMatchStatsId((prev) =>
                                        prev === m.id ? null : m.id
                                      )
                                    }
                                    className="btn-secondary px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <span>{isMn ? 'K/D/A засах' : 'Edit K/D/A'}</span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyMatch(m.id, true)}
                                    className="px-3.5 py-2 rounded-lg bg-[#0f1f0f] hover:bg-[#163116] border border-[#60d480]/40 text-[#60d480] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>
                                      {isMn ? 'Баталгаажуулж ELO олгох' : 'Verify & Apply ELO'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyMatch(m.id, false)}
                                    className="btn-danger-soft px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                  >
                                    <X className="w-3.5 h-3.5 text-[#ef4444]" />
                                    <span>{isMn ? 'Маргаан болгох' : 'Dispute'}</span>
                                  </button>
                                    <button
                                      type="button"
                                      disabled={aiAuditBusyId === m.id}
                                      onClick={async () => {
                                        setAdminError(null);
                                        setAiAuditBusyId(m.id);
                                        const res = await analyzeMatchWithAi(m.id);
                                        setAiAuditBusyId(null);
                                        if (!res.ok) {
                                          setAdminError(res.error ?? 'AI match audit failed.');
                                        } else {
                                          setAdminSuccess(
                                            isMn
                                              ? `${m.matchCode} тоглолтын AI аудит дууслаа.`
                                              : `${m.matchCode} AI match audit completed.`
                                          );
                                        }
                                      }}
                                      className="px-3 py-2 rounded-lg bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                                    >
                                      <Sparkles className="w-3.5 h-3.5" />
                                      <span>
                                        {aiAuditBusyId === m.id
                                          ? isMn
                                            ? 'AI Шалгаж...'
                                            : 'Auditing...'
                                          : isMn
                                          ? 'AI Шалгах'
                                          : 'AI Audit'}
                                      </span>
                                    </button>
                                  </div>
                                )}

                              {m.status !== 'verified' && m.status !== 'cancelled' && (
                                <div className="flex items-center gap-2">
                                  {confirmModCancelId === m.id ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={modCancelBusyId === m.id}
                                        onClick={async () => {
                                          setAdminError(null);
                                          setAdminSuccess(null);
                                          setModCancelBusyId(m.id);
                                          const res = await cancelMatch(m.id);
                                          setModCancelBusyId(null);
                                          setConfirmModCancelId(null);
                                          if (!res.ok) {
                                            setAdminError(res.error ?? 'Could not cancel match.');
                                          } else {
                                            setAdminSuccess(
                                              isMn
                                                ? `${m.matchCode} тоглолт цуцлагдлаа.`
                                                : `${m.matchCode} cancelled by Moderator.`
                                            );
                                          }
                                        }}
                                        className="px-3 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>{isMn ? 'Тийм, цуцлах' : 'Confirm Cancel'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmModCancelId(null)}
                                        className="btn-secondary px-2.5 py-2 rounded-lg text-xs cursor-pointer whitespace-nowrap"
                                      >
                                        {isMn ? 'Болих' : 'Back'}
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmModCancelId(m.id)}
                                      className="btn-danger-soft px-3 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>{isMn ? 'Тоглолт цуцлах' : 'Cancel Match'}</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {m.aiAnalysis && (
                            <div className="surface-sunken px-3.5 py-3 border-[#38bdf8]/30 space-y-1.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#38bdf8]">
                                  <Bot className="w-3.5 h-3.5" />
                                  <span>
                                    AI VERDICT: {m.aiAnalysis.verdict.replace(/_/g, ' ').toUpperCase()}
                                  </span>
                                  {m.aiAnalysis.detectedScoreA !== null &&
                                    m.aiAnalysis.detectedScoreB !== null && (
                                      <span className="text-white">
                                        · OCR {m.aiAnalysis.detectedScoreA}:{m.aiAnalysis.detectedScoreB}
                                      </span>
                                    )}
                                </span>
                                <div className="flex items-center gap-2.5">
                                  {m.status === 'pending_verification' &&
                                    m.aiAnalysis.detectedScoreA !== null &&
                                    m.aiAnalysis.detectedScoreB !== null && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setMatchScoreEdits((prev) => ({
                                            ...prev,
                                            [m.id]: {
                                              scoreA: String(m.aiAnalysis!.detectedScoreA),
                                              scoreB: String(m.aiAnalysis!.detectedScoreB),
                                            },
                                          }));
                                          setAdminSuccess(
                                            isMn
                                              ? `${m.matchCode} оноо OCR-оос бөглөгдлөө (${m.aiAnalysis!.detectedScoreA}:${m.aiAnalysis!.detectedScoreB}).`
                                              : `${m.matchCode} score pre-filled from AI OCR (${m.aiAnalysis!.detectedScoreA}:${m.aiAnalysis!.detectedScoreB}).`
                                          );
                                        }}
                                        className="px-2.5 py-1 rounded bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                      >
                                        {isMn ? 'AI Оноо бөглөх' : 'Use AI Score'}
                                      </button>
                                    )}
                                  <span className="text-[#94a3b8]">
                                    {m.aiAnalysis.confidence}% · {m.aiAnalysis.model}
                                  </span>
                                </div>
                              </div>
                              <p className="text-[#E4E4E7]">
                                {isMn ? m.aiAnalysis.summaryMn : m.aiAnalysis.summaryEn}
                              </p>
                              {m.aiAnalysis.anomalies.length > 0 && (
                                <div className="text-[11px] text-[#ffcc00]">
                                  {isMn ? 'Анхааруулга:' : 'Flags:'}{' '}
                                  {m.aiAnalysis.anomalies.join(' · ')}
                                </div>
                              )}
                            </div>
                          )}

                          {isExpanded && m.status === 'pending_verification' && (
                            <div className="rounded-xl bg-[#0b0b0d] border border-[#242429] divide-y divide-[#1d1d22] overflow-hidden">
                              <div className="px-3.5 py-2 bg-[#111114] grid grid-cols-12 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                                <span className="col-span-6">Player</span>
                                <span className="col-span-2 text-center">K</span>
                                <span className="col-span-2 text-center">D</span>
                                <span className="col-span-2 text-center">A</span>
                              </div>
                              {m.players.map((slot) => {
                                const existing = matchStatsEdits[m.id]?.[slot.playerId] ?? {
                                  kills: String(slot.kills),
                                  deaths: String(slot.deaths),
                                  assists: String(slot.assists),
                                };
                                const setSlotStat = (
                                  field: 'kills' | 'deaths' | 'assists',
                                  val: string
                                ) => {
                                  setMatchStatsEdits((prev) => ({
                                    ...prev,
                                    [m.id]: {
                                      ...(prev[m.id] ?? {}),
                                      [slot.playerId]: { ...existing, [field]: val },
                                    },
                                  }));
                                };
                                return (
                                  <div
                                    key={slot.playerId}
                                    className="px-3.5 py-2 grid grid-cols-12 items-center gap-2 text-xs"
                                  >
                                    <span className="col-span-6 font-semibold text-[#FFFFFF] truncate">
                                      <span className="font-mono-tabular text-[#FF5500] mr-1.5">
                                        [{slot.teamSide ?? 'Pool'}]
                                      </span>
                                      {slot.username}
                                    </span>
                                    <div className="col-span-2 flex justify-center">
                                      <input
                                        type="number"
                                        min={0}
                                        max={99}
                                        value={existing.kills}
                                        onChange={(e) => setSlotStat('kills', e.target.value)}
                                        className="input-arena w-14 px-1.5 py-1 text-center font-mono-tabular"
                                      />
                                    </div>
                                    <div className="col-span-2 flex justify-center">
                                      <input
                                        type="number"
                                        min={0}
                                        max={99}
                                        value={existing.deaths}
                                        onChange={(e) => setSlotStat('deaths', e.target.value)}
                                        className="input-arena w-14 px-1.5 py-1 text-center font-mono-tabular"
                                      />
                                    </div>
                                    <div className="col-span-2 flex justify-center">
                                      <input
                                        type="number"
                                        min={0}
                                        max={99}
                                        value={existing.assists}
                                        onChange={(e) => setSlotStat('assists', e.target.value)}
                                        className="input-arena w-14 px-1.5 py-1 text-center font-mono-tabular"
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 2. PLAYER VERIFICATION QUEUE */}
          {effectiveTab === 'verifications' && (
            <section className="surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#FF5500]" />
                    <h2 className="font-display text-sm font-bold text-white">
                      {isMn ? 'Standoff 2 ID Баталгаажуулалт' : 'Standoff 2 Profile Verification Queue'}
                    </h2>
                    <span className="text-xs font-mono-tabular text-[#94a3b8]">
                      ({filteredVerifications.length})
                    </span>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={verifSearch}
                      onChange={(e) => setVerifSearch(e.target.value)}
                      placeholder={isMn ? 'Нэр, SO2 ID, кодоор хайх...' : 'Search user, SO2 ID, code...'}
                      className="input-arena w-full pl-9 pr-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="segmented-shell flex flex-wrap gap-0.5 w-fit">
                  {[
                    {
                      id: 'pending' as const,
                      label: isMn
                        ? `Хүлээгдэж буй (${pendingVerifications.length})`
                        : `Pending (${pendingVerifications.length})`,
                    },
                    {
                      id: 'all' as const,
                      label: isMn
                        ? `Бүгд (${verificationRequests.length})`
                        : `All (${verificationRequests.length})`,
                    },
                    {
                      id: 'approved' as const,
                      label: isMn ? 'Баталгаажсан' : 'Approved',
                    },
                    {
                      id: 'rejected' as const,
                      label: isMn ? 'Татгалзсан' : 'Rejected',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVerifFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        verifFilter === opt.id
                          ? 'bg-[#FF5500] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredVerifications.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={
                      isMn
                        ? 'Бүртгэл баталгаажуулах хүсэлт алга'
                        : 'No Player Verification Requests'
                    }
                    description={
                      isMn
                        ? 'Тоглогчид Standoff 2 профайл зураг илгээхэд энд харагдана.'
                        : 'Submitted Standoff 2 profile verification proofs will appear here for staff review.'
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-[#202025]">
                  {filteredVerifications.map((req) => {
                    const matchedPlayer = players.find((p) => p.id === req.playerId);
                    return (
                      <div
                        key={req.id}
                        className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#15151a] transition-colors"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxProof({
                                url: req.proofImageUrl,
                                title: `${req.username} · SO2 ${req.standoffId} (${req.verificationCode})`,
                              })
                            }
                            className="group relative w-32 h-22 rounded-xl overflow-hidden border border-[#26262b] hover:border-[#FF5500] bg-[#0b0b0d] shrink-0 cursor-pointer transition-colors"
                          >
                            <img
                              src={req.proofImageUrl}
                              alt={`${req.username} verification`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-white inline-flex items-center gap-1">
                              <Eye className="w-2.5 h-2.5" />
                              {isMn ? 'Томруулах' : 'Zoom'}
                            </span>
                          </button>
                          <div className="min-w-0 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2.5">
                              {matchedPlayer && (
                                <AvatarDisplay
                                  src={matchedPlayer.avatarUrl}
                                  alt={req.username}
                                  size="xs"
                                  frameId={matchedPlayer.equippedFrameId}
                                />
                              )}
                              <span className="font-bold text-sm text-white">{req.username}</span>
                              <span aria-hidden="true" className="text-[#52525B]">·</span>
                              <span className="font-mono-tabular text-[#FF5500]">
                                {req.mongolFaceitId}
                              </span>
                              <span aria-hidden="true" className="text-[#52525B]">·</span>
                              <span
                                className={`capitalize font-bold ${
                                  req.status === 'approved'
                                    ? 'text-[#60d480]'
                                    : req.status === 'rejected'
                                    ? 'text-[#ff8a8a]'
                                    : 'text-[#ffcc00]'
                                }`}
                              >
                                {req.status}
                              </span>
                            </div>

                            <div className="surface-sunken px-3 py-1.5 inline-flex flex-wrap items-center gap-3 font-mono-tabular">
                              <span className="text-[#94a3b8]">
                                SO2 ID: <strong className="text-white">{req.standoffId}</strong>
                              </span>
                              <span aria-hidden="true" className="text-[#3f3f46]">|</span>
                              <span className="text-[#94a3b8]">
                                {isMn ? 'Баталгаажих код:' : 'Code:'}{' '}
                                <strong className="text-[#FF5500]">{req.verificationCode}</strong>
                              </span>
                            </div>

                            {req.reviewNote && (
                              <div className="text-[#A1A1AA]">
                                {isMn ? 'Тайлбар:' : 'Note:'} {req.reviewNote}
                              </div>
                            )}
                          </div>
                        </div>

                      {req.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={verifNotes[req.id] ?? ''}
                            onChange={(e) =>
                              setVerifNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder={isMn ? 'Тайлбар (заавал биш)' : 'Review note (optional)'}
                            className="input-arena px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              setAdminError(null);
                              const res = await reviewPlayerVerification(
                                req.id,
                                true,
                                verifNotes[req.id] || undefined
                              );
                              if (!res.ok)
                                setAdminError(res.error ?? 'Failed to approve verification.');
                              else setAdminSuccess(`${req.username} Standoff 2 ID verified!`);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[#0f1f0f] hover:bg-[#163116] border border-[#60d480]/40 text-[#60d480] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Батлах' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setAdminError(null);
                              const res = await reviewPlayerVerification(
                                req.id,
                                false,
                                verifNotes[req.id] || undefined
                              );
                              if (!res.ok)
                                setAdminError(res.error ?? 'Failed to reject verification.');
                              else setAdminSuccess(`${req.username} verification rejected.`);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-[#ff8a8a] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                          >
                            {isMn ? 'Татгалзах' : 'Reject'}
                          </button>
                        </div>
                      )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 3. REPORTS TAB */}
          {effectiveTab === 'reports' && (
            <section className="surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#FF5500]" />
                  <h2 className="font-display text-sm font-bold text-white">
                    {isMn ? 'Тоглогчийн Гомдол & Зөрчил' : 'Player Conduct Reports'}
                  </h2>
                  <span className="text-xs font-mono-tabular text-[#94a3b8]">
                    ({filteredReports.length})
                  </span>
                </div>

                <div className="segmented-shell flex items-center gap-0.5">
                  {[
                    {
                      id: 'open' as const,
                      label: isMn ? `Нээлттэй (${openReports.length})` : `Open (${openReports.length})`,
                    },
                    {
                      id: 'all' as const,
                      label: isMn ? `Бүгд (${reports.length})` : `All (${reports.length})`,
                    },
                    {
                      id: 'closed' as const,
                      label: isMn ? 'Шийдсэн' : 'Closed',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReportFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        reportFilter === opt.id
                          ? 'bg-[#FF5500] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredReports.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={isMn ? 'Гомдол бүртгэгдээгүй байна' : 'No Player Reports'}
                    description={
                      isMn
                        ? 'Тоглогчдын илгээсэн зөрчил, гомдол энд харагдана.'
                        : 'Submitted match conduct or cheating reports will appear here.'
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-[#202025]">
                  {filteredReports.map((rep) => {
                    const target = players.find((p) => p.id === rep.reportedPlayerId);
                    const reporter = players.find((p) => p.id === rep.reporterId);
                    return (
                      <div
                        key={rep.id}
                        className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#15151a] transition-colors"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {target && (
                            <AvatarDisplay
                              src={target.avatarUrl}
                              alt={target.username}
                              size="sm"
                              frameId={target.equippedFrameId}
                              className="shrink-0 mt-0.5"
                            />
                          )}
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                              <span className="font-mono-tabular text-white">{rep.matchCode}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#FF5500] font-semibold">{rep.reason}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`capitalize font-semibold ${
                                  rep.status === 'open' ? 'text-[#ffcc00]' : 'text-[#71717A]'
                                }`}
                              >
                                {rep.status}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-white">
                              {isMn ? 'Гомдол авсан:' : 'Reported:'}{' '}
                              <span className="text-[#ff8a8a]">{target?.username ?? 'Unknown'}</span>{' '}
                              <span className="text-[#71717A] font-normal">·</span>{' '}
                              {isMn ? 'Мэдээлсэн:' : 'Filed by:'}{' '}
                              <span className="text-[#D4D4D8]">{reporter?.username ?? 'Player'}</span>
                            </div>
                            <p className="text-xs text-[#94a3b8]">{rep.details}</p>
                            {rep.aiTriage && (
                              <div className="surface-sunken px-3 py-2 mt-2 border-[#38bdf8]/30 text-xs space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular">
                                  <span className="inline-flex items-center gap-1.5 font-bold text-[#38bdf8]">
                                    <Bot className="w-3.5 h-3.5" />
                                    <span>
                                      AI TRIAGE: {rep.aiTriage.recommendedAction.replace(/_/g, ' ').toUpperCase()}
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-2.5">
                                    {rep.status === 'open' && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          setAdminError(null);
                                          setAdminSuccess(null);
                                          const action = rep.aiTriage!.recommendedAction;
                                          if (action === 'dismiss') {
                                            const res = await resolveReport(rep.id, 'dismissed');
                                            if (!res.ok) setAdminError(res.error ?? 'Could not dismiss report.');
                                            else setAdminSuccess(isMn ? 'AI саналаар хэрэгсэхгүй болголоо.' : 'Report dismissed via AI triage.');
                                          } else if (action === 'warn_player') {
                                            if (target && !isModerator(target)) {
                                              await performAiPlayerAction(target.id, 'mute', 15);
                                            }
                                            const res = await resolveReport(rep.id, 'resolved');
                                            if (!res.ok) setAdminError(res.error ?? 'Could not resolve report.');
                                            else setAdminSuccess(isMn ? 'AI саналаар 15м mute өгч шийдвэрлэлээ.' : 'Applied 15m mute & resolved report.');
                                          } else if (target) {
                                            setUserSearch(target.username);
                                            setRoleFilter('all');
                                            setTab('users');
                                          }
                                        }}
                                        className="px-2.5 py-0.5 rounded bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                      >
                                        {rep.aiTriage.recommendedAction === 'dismiss'
                                          ? isMn
                                            ? 'AI: Хэрэгсэхгүй'
                                            : 'Apply: Dismiss'
                                          : rep.aiTriage.recommendedAction === 'warn_player'
                                          ? isMn
                                            ? 'AI: 15м Mute + Шийдэх'
                                            : 'Apply: 15m Mute'
                                          : isMn
                                          ? 'AI: Хэрэглэгч рүү очих'
                                          : 'Review User'}
                                      </button>
                                    )}
                                    <span className="text-[#ffcc00]">
                                      Risk {rep.aiTriage.riskScore}% · Conf {rep.aiTriage.confidence}%
                                    </span>
                                  </div>
                                </div>
                                <p className="text-[#E4E4E7]">
                                  {isMn ? rep.aiTriage.summaryMn : rep.aiTriage.summaryEn}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={aiTriageBusyId === rep.id}
                            onClick={async () => {
                              setAdminError(null);
                              setAiTriageBusyId(rep.id);
                              const res = await analyzeReportWithAi(rep.id);
                              setAiTriageBusyId(null);
                              if (!res.ok) {
                                setAdminError(res.error ?? 'AI triage failed.');
                              } else {
                                setAdminSuccess(
                                  isMn
                                    ? 'Гомдлын AI шинжилгээ хийгдлээ.'
                                    : 'AI report triage complete.'
                                );
                              }
                            }}
                            className="px-3 py-2 rounded-lg bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {aiTriageBusyId === rep.id
                                ? isMn
                                  ? 'Шинжилж...'
                                  : 'Analyzing...'
                                : isMn
                                ? 'AI Шинжилгээ'
                                : 'AI Triage'}
                            </span>
                          </button>

                          {target && (
                            <button
                              type="button"
                              onClick={() => {
                                setUserSearch(target.username);
                                setRoleFilter('all');
                                setTab('users');
                              }}
                              className="btn-secondary px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {isMn ? 'Тоглогч харах' : 'Inspect User'}
                            </button>
                          )}

                          {rep.status === 'open' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  setAdminError(null);
                                  setAdminSuccess(null);
                                  const res = await resolveReport(rep.id, 'resolved');
                                  if (!res.ok)
                                    setAdminError(res.error ?? 'Could not resolve report.');
                                  else
                                    setAdminSuccess(
                                      isMn ? 'Гомдол шийдвэрлэгдлээ.' : 'Report marked resolved.'
                                    );
                                }}
                                className="cta-primary px-3.5 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                {isMn ? 'Шийдвэрлэх' : 'Mark Resolved'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setAdminError(null);
                                  setAdminSuccess(null);
                                  const res = await resolveReport(rep.id, 'dismissed');
                                  if (!res.ok)
                                    setAdminError(res.error ?? 'Could not dismiss report.');
                                  else
                                    setAdminSuccess(
                                      isMn ? 'Гомдол хэрэгсэхгүй болголоо.' : 'Report dismissed.'
                                    );
                                }}
                                className="px-3.5 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                              >
                                {isMn ? 'Хэрэгсэхгүй' : 'Dismiss'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 4. USERS, ROLES & XP/AWARDS TAB */}
          {effectiveTab === 'users' && (
            <section className="space-y-4">
              {isAdmin && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!awardPlayerId) return;
                    setAdminError(null);
                    setAdminSuccess(null);
                    setAwardBusy(true);
                    const res = await grantAdminXpOrAward({
                      playerId: awardPlayerId,
                      xpAmount: parseInt(awardXp, 10) || 0,
                      itemId: awardItemId || undefined,
                      reason: awardReason.trim() || 'Admin Grant',
                    });
                    setAwardBusy(false);
                    if (!res.ok) setAdminError(res.error ?? 'Failed to grant XP / award.');
                    else setAdminSuccess(isMn ? 'XP болон шагнал амжилттай олгогдлоо.' : 'XP / Award granted.');
                  }}
                  className="surface-panel p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <Gift className="w-4 h-4 text-[#FF5500]" />
                    <span>
                      {isMn ? 'Тоглогчид XP & Шагнал олгох' : 'Grant Player XP & Inventory Award'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Тоглогч' : 'Player'}
                      </label>
                      <select
                        required
                        value={awardPlayerId}
                        onChange={(e) => setAwardPlayerId(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-xs"
                      >
                        <option value="">{isMn ? 'Тоглогч сонгох...' : 'Select player...'}</option>
                        {players.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.username} (Lv.{p.level ?? 1})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'XP Хэмжээ' : 'XP Amount'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        value={awardXp}
                        onChange={(e) => setAwardXp(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-xs font-mono-tabular"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Бараа / Цол' : 'Inventory Item'}
                      </label>
                      <select
                        value={awardItemId}
                        onChange={(e) => setAwardItemId(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-xs"
                      >
                        <option value="">{isMn ? 'Зөвхөн XP' : 'None (XP only)'}</option>
                        {INVENTORY_CATALOG.map((item) => (
                          <option key={item.id} value={item.id}>
                            {isMn ? item.nameMn : item.nameEn} ({item.category})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Шалтгаан' : 'Reason'}
                      </label>
                      <input
                        type="text"
                        value={awardReason}
                        onChange={(e) => setAwardReason(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={awardBusy || !awardPlayerId}
                        className="cta-primary w-full h-9 px-3 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isMn ? 'Шагнал Олгох' : 'Grant Award'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative w-full sm:w-72">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={
                        isMn
                          ? 'Нэр, MF ID, имэйл эсвэл SO2 ID-аар хайх...'
                          : 'Filter users by username, MF ID, email, or SO2 ID...'
                      }
                      className="input-arena w-full pl-9 pr-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="segmented-shell flex items-center gap-0.5">
                    {[
                      {
                        id: 'all' as const,
                        label: isMn ? `Бүгд (${players.length})` : `All (${players.length})`,
                      },
                      {
                        id: 'staff' as const,
                        label: isMn
                          ? `Мод & Админ (${moderatorCount + 1})`
                          : `Staff (${moderatorCount + 1})`,
                      },
                      {
                        id: 'players' as const,
                        label: isMn ? 'Тоглогчид' : 'Players',
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRoleFilter(f.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                          roleFilter === f.id
                            ? 'bg-[#FF5500] text-white'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isAdmin && (
                  <div className="text-xs font-mono-tabular text-[#A1A1AA]">
                    {isMn
                      ? `Идэвхтэй модератор: ${moderatorCount}`
                      : `Active moderators: ${moderatorCount}`}
                  </div>
                )}
              </div>

              <div className="surface-panel overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#242429] bg-[#0e0e11] text-overline">
                      <th className="py-3 px-4">{isMn ? 'Тоглогч' : 'Player'}</th>
                      <th className="py-3 px-4">{isMn ? 'Эрх' : 'Role'}</th>
                      <th className="py-3 px-4 text-right hidden md:table-cell">ELO / FP</th>
                      <th className="py-3 px-4 text-right hidden xl:table-cell">K/D · WR%</th>
                      <th className="py-3 px-4">{isMn ? 'Төлөв' : 'Status'}</th>
                      <th className="py-3 px-4 text-right">{isMn ? 'Үйлдэл' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202025]">
                    {filteredUsers.map((u) => {
                      const isRowOwner = isOwnerAdmin(u);
                      const isRowMod = isModerator(u);
                      const isPrem = isPlayerVip(u);
                      const banDisabled =
                        isRowOwner || (!isAdmin && isRowMod) || u.id === currentUser?.id;
                      return (
                        <tr key={u.id} className="hover:bg-[#19191d] transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <AvatarDisplay
                                src={u.avatarUrl}
                                alt={u.username}
                                size="sm"
                                frameId={u.equippedFrameId}
                                className="shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#FFFFFF] flex items-center gap-1.5">
                                  <span className="truncate">{u.username}</span>
                                  <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                                    Lv.{u.level ?? 1}
                                  </span>
                                  {u.isVerifiedPlayer && (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#60d480] shrink-0" />
                                  )}
                                  {isPrem && <Crown className="w-3.5 h-3.5 text-[#ffcc00] shrink-0" />}
                                </div>
                                <div className="text-xs text-[#94a3b8] font-mono-tabular truncate">
                                  {u.mongolFaceitId ? `${u.mongolFaceitId} · ` : ''}SO2 ID {u.standoffId}
                                  {u.email ? ` · ${u.email}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs font-bold">
                            <span
                              className={
                                isRowOwner
                                  ? 'text-[#FF5500]'
                                  : isRowMod
                                  ? 'text-[#38bdf8]'
                                  : 'text-[#94a3b8] font-normal'
                              }
                            >
                              {isRowOwner
                                ? isMn
                                  ? 'Эзэмшигч Админ'
                                  : 'Admin (Owner)'
                                : isRowMod
                                ? isMn
                                  ? 'Модератор'
                                  : 'Moderator'
                                : isMn
                                ? 'Тоглогч'
                                : 'Player'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#d4d4d4] hidden md:table-cell">
                            <div className="inline-flex items-center justify-end gap-2">
                              <RankBadge elo={u.elo} showLabel={false} size="sm" />
                              <span>{u.elo} ELO</span>
                              <span className="text-[#52525B]">·</span>
                              <span className="text-[#ffcc00]">{u.coins ?? 0} FP</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#A1A1AA] hidden xl:table-cell">
                            <span className="text-white font-semibold">
                              {getKdRatio(u.kills, u.deaths)}
                            </span>{' '}
                            K/D ·{' '}
                            <span className="text-[#60d480] font-semibold">
                              {getWinRate(u.wins, u.matchesPlayed)}%
                            </span>
                            <div className="text-[10px] text-[#71717A]">
                              {u.matchesPlayed} {isMn ? 'тоглолт' : 'matches'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="space-y-0.5">
                              <span
                                className={
                                  u.isBanned
                                    ? 'text-[#ff2b2b] font-bold'
                                    : 'text-[#60d480] font-semibold'
                                }
                              >
                                {u.isBanned
                                  ? isMn
                                    ? 'Түр хаагдсан'
                                    : 'Suspended'
                                  : isMn
                                  ? 'Идэвхтэй'
                                  : 'Active'}
                              </span>
                              <div className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                                <span
                                  className={
                                    (u.trustScore ?? 100) >= 80
                                      ? 'text-[#60d480]'
                                      : (u.trustScore ?? 100) >= 50
                                      ? 'text-[#ffcc00]'
                                      : 'text-[#ff8a8a]'
                                  }
                                >
                                  Trust {u.trustScore ?? 100}
                                </span>
                                {u.aiMutedUntil && Date.parse(u.aiMutedUntil) > Date.now() && (
                                  <>
                                    <span className="text-[#52525B]">·</span>
                                    <span className="text-[#ff8a8a] font-semibold">
                                      {isMn ? 'AI Muted' : 'AI Muted'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(u.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#141418] hover:bg-[#1e1e24] border border-[#2a2a33] text-xs font-semibold text-[#D4D4D8] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                                title={isMn ? 'Профайл харах' : 'Inspect Profile'}
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-[#FF5500]" />
                                <span className="hidden sm:inline">{isMn ? 'Харах' : 'Inspect'}</span>
                              </button>

                              {isAdmin && !isRowOwner && (
                                <button
                                  type="button"
                                  disabled={roleBusyId === u.id}
                                  onClick={async () => {
                                    setAdminError(null);
                                    setAdminSuccess(null);
                                    setRoleBusyId(u.id);
                                    const nextRole = isRowMod ? 'player' : 'moderator';
                                    try {
                                      const res = await updatePlayerRole(u.id, nextRole);
                                      if (!res.ok) {
                                        setAdminError(res.error ?? 'Could not update role.');
                                      } else {
                                        setAdminSuccess(
                                          nextRole === 'moderator'
                                            ? `Promoted ${u.username} to Moderator.`
                                            : `Removed Moderator role from ${u.username}.`
                                        );
                                      }
                                    } finally {
                                      setRoleBusyId(null);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border disabled:opacity-40 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                                    isRowMod
                                      ? 'bg-[#ef4444]/10 hover:bg-[#ef4444]/20 border-[#ef4444]/35 text-[#fca5a5]'
                                      : 'bg-[#0f1f2b] hover:bg-[#152d3f] border-[#38bdf8]/40 text-[#38bdf8]'
                                  }`}
                                >
                                  {isRowMod ? (
                                    <>
                                      <ShieldOff className="w-3.5 h-3.5" />
                                      <span>{isMn ? 'Мод эрх хасах' : 'Remove Mod'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      <span>{isMn ? 'Модератор болгох' : 'Make Moderator'}</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={banDisabled}
                                onClick={async () => {
                                  setAdminError(null);
                                  setAdminSuccess(null);
                                  const res = await togglePlayerBan(u.id);
                                  if (!res.ok) {
                                    setAdminError(res.error ?? 'Could not update ban status.');
                                  }
                                }}
                                className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg disabled:opacity-40 text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>
                                  {u.isBanned
                                    ? isMn
                                      ? 'Сэргээх'
                                      : 'Unban'
                                    : isMn
                                    ? 'Бан хийх'
                                    : 'Suspend'}
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 5. TOURNAMENTS TAB */}
          {effectiveTab === 'tournaments' && (
            <div className="space-y-5">
              {isAdmin && (
                <form
                  onSubmit={(e) => void handleCreateTournament(e)}
                  className="surface-panel p-5 space-y-4"
                >
                  <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <Trophy className="w-4 h-4 text-[#FF5500]" />
                    <span>{isMn ? 'Шинэ Тэмцээн Үүсгэх' : 'Create New Tournament'}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Тэмцээний нэр' : 'Tournament Title'}
                      </label>
                      <input
                        type="text"
                        required
                        value={tourTitle}
                        onChange={(e) => setTourTitle(e.target.value)}
                        placeholder="Darkhan Winter Cup"
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Хасагдах төрөл' : 'Bracket Type'}
                      </label>
                      <select
                        value={tourBracketType}
                        onChange={(e) =>
                          setTourBracketType(
                            e.target.value as 'single_elimination' | 'double_elimination'
                          )
                        }
                        className="input-arena w-full px-3 py-2 text-sm"
                      >
                        <option value="single_elimination">Single Elimination</option>
                        <option value="double_elimination">Double Elimination</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Бүртгэл' : 'Registration'}
                      </label>
                      <select
                        value={tourRegMode}
                        onChange={(e) => setTourRegMode(e.target.value as 'team' | 'solo' | 'both')}
                        className="input-arena w-full px-3 py-2 text-sm"
                      >
                        <option value="team">Team Only</option>
                        <option value="solo">Solo Agents</option>
                        <option value="both">Team + Solo</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Багийн тоо' : 'Bracket Size'}
                      </label>
                      <select
                        value={tourMaxTeams}
                        onChange={(e) => setTourMaxTeams(parseInt(e.target.value, 10))}
                        className="input-arena w-full px-3 py-2 text-sm"
                      >
                        <option value={8}>8 Teams</option>
                        <option value={16}>16 Teams</option>
                        <option value={32}>32 Teams</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Шагналын сан' : 'Prize Pool'}
                      </label>
                      <input
                        type="text"
                        value={tourPrize}
                        onChange={(e) => setTourPrize(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Горим' : 'Mode'}
                      </label>
                      <select
                        value={tourMode}
                        onChange={(e) => setTourMode(e.target.value as MatchMode)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      >
                        <option value="tournament_5v5">Tournament 5v5</option>
                        <option value="competitive_5v5">5x5 Competitive</option>
                        <option value="allies_2v2">2x2 Allies</option>
                        <option value="duels_1v1">1x1 Duels</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Сүлд лого' : 'Logo Preset'}
                      </label>
                      <select
                        value={tourLogoUrl}
                        onChange={(e) => setTourLogoUrl(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      >
                        <option value="svg:ember">Ember Crest</option>
                        <option value="svg:amber">Golden Khan</option>
                        <option value="svg:steel">Steel Shield</option>
                        <option value="svg:obsidian">Obsidian Mark</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Бүртгэл хаах огноо' : 'Registration Deadline'}
                      </label>
                      <input
                        type="date"
                        value={tourDeadline}
                        onChange={(e) => setTourDeadline(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Эхлэх огноо' : 'Start Date'}
                      </label>
                      <input
                        type="date"
                        value={tourStartsAt}
                        onChange={(e) => setTourStartsAt(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-5 text-xs text-[#D4D4D8] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tourRequireApproval}
                        onChange={(e) => setTourRequireApproval(e.target.checked)}
                        className="accent-[#FF5500]"
                      />
                      <span>{isMn ? 'Зөвшөөрөл шаардах' : 'Require Staff Approval'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Формат' : 'Format Label'}
                      </label>
                      <input
                        type="text"
                        value={tourFormat}
                        onChange={(e) => setTourFormat(e.target.value)}
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Тайлбар' : 'Description'}
                      </label>
                      <input
                        type="text"
                        value={tourDescription}
                        onChange={(e) => setTourDescription(e.target.value)}
                        placeholder="Official BO1 cup..."
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                        {isMn ? 'Дүрэм' : 'Rules'}
                      </label>
                      <input
                        type="text"
                        value={tourRules}
                        onChange={(e) => setTourRules(e.target.value)}
                        placeholder="Mobile only, screenshots required after each match..."
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="cta-primary w-full px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold h-10 cursor-pointer whitespace-nowrap"
                      >
                        {isMn ? 'Нийтлэх' : 'Publish'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="space-y-4">
                {tournaments.length === 0 ? (
                  <EmptyState
                    title={isMn ? 'Одоогоор тэмцээн алга' : 'No Tournaments Yet'}
                    description={
                      isMn
                        ? 'Дээрх маягтаар шинэ тэмцээн үүсгэж багуудын бүртгэлийг нээнэ үү.'
                        : 'Publish a tournament above to open team registrations and generate brackets.'
                    }
                  />
                ) : (
                  tournaments.map((t) => {
                    const allRounds = [
                      ...(t.bracketRounds ?? []),
                      ...(t.lowerBracketRounds ?? []),
                    ];
                    const canStart = t.status === 'open' && t.registeredTeamIds.length >= 2;
                    const fillPct = Math.min(
                      100,
                      Math.round((t.registeredTeamIds.length / Math.max(1, t.maxTeams)) * 100)
                    );
                    const dqState = dqInputs[t.id] ?? { teamId: '', reason: '' };
                    return (
                      <div key={t.id} className="surface-panel p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <AvatarDisplay
                              src={t.logoUrl ?? 'svg:ember'}
                              alt={t.title}
                              size="md"
                              className="shrink-0"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="font-display font-bold text-base text-[#FFFFFF] truncate">
                                {t.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] font-mono-tabular">
                                <span>
                                  {t.bracketType === 'double_elimination' ? 'Double Elim' : 'Single Elim'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-white font-semibold">
                                  {t.registeredTeamIds.length}/{t.maxTeams} Teams
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#ffcc00] font-semibold">{t.prizePool}</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize text-[#FF5500] font-bold">{t.status}</span>
                              </div>
                              <div className="max-w-[220px] h-1 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full bg-[#FF5500] transition-all duration-300"
                                  style={{ width: `${fillPct}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {isAdmin && (
                            <div className="flex items-center gap-2 shrink-0">
                              {t.status === 'open' && (
                                <button
                                  type="button"
                                  disabled={!canStart}
                                  onClick={async () => {
                                    setAdminError(null);
                                    const res = await startTournamentBracket(t.id);
                                    if (!res.ok)
                                      setAdminError(res.error ?? 'Could not start bracket.');
                                    else
                                      setAdminSuccess(
                                        `${t.title} bracket generated and matches launched.`
                                      );
                                  }}
                                  className="cta-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  <span>{isMn ? 'Хуваарь Эхлүүлэх' : 'Start Bracket'}</span>
                                </button>
                              )}
                              {confirmDeleteTourId === t.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await deleteTournament(t.id);
                                      setConfirmDeleteTourId(null);
                                      if (!res.ok)
                                        setAdminError(res.error ?? 'Failed to delete tournament.');
                                    }}
                                    className="px-2.5 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                                  >
                                    {isMn ? 'Устгах' : 'Delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTourId(null)}
                                    className="btn-secondary px-2.5 py-2 rounded-lg text-xs cursor-pointer"
                                  >
                                    {isMn ? 'Болих' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTourId(t.id)}
                                  className="btn-danger-soft p-2 rounded-lg text-[#A1A1AA] hover:text-[#ef4444] cursor-pointer"
                                  title="Delete tournament"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {(t.pendingTeamIds?.length ?? 0) > 0 && (
                          <div className="surface-sunken p-3.5 border-[#ffcc00]/35 space-y-2 text-xs">
                            <div className="font-bold text-[#ffcc00]">
                              {isMn
                                ? `Зөвшөөрөл хүлээж буй багууд (${t.pendingTeamIds!.length})`
                                : `Pending Team Approvals (${t.pendingTeamIds!.length})`}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {t.pendingTeamIds!.map((tid) => (
                                <div
                                  key={tid}
                                  className="px-3 py-1.5 rounded-lg bg-[#131316] border border-[#26262b] flex items-center gap-2"
                                >
                                  <span className="text-[#FFFFFF] font-semibold">
                                    {getTeamLabel(tid)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void approveTournamentTeam(t.id, tid, true)}
                                    className="text-[#60d480] font-bold cursor-pointer"
                                  >
                                    {isMn ? 'Зөвшөөрөх' : 'Approve'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void approveTournamentTeam(t.id, tid, false)}
                                    className="text-[#fca5a5] font-bold cursor-pointer"
                                  >
                                    {isMn ? 'Татгалзах' : 'Reject'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#242429] text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={dqState.teamId}
                              onChange={(e) =>
                                setDqInputs((prev) => ({
                                  ...prev,
                                  [t.id]: { ...dqState, teamId: e.target.value },
                                }))
                              }
                              className="input-arena px-2.5 py-1.5 text-xs"
                            >
                              <option value="">
                                {isMn ? 'Хасах баг сонгох...' : 'Select team to DQ...'}
                              </option>
                              {t.registeredTeamIds.map((tid) => (
                                <option key={tid} value={tid}>
                                  {getTeamLabel(tid)}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={dqState.reason}
                              onChange={(e) =>
                                setDqInputs((prev) => ({
                                  ...prev,
                                  [t.id]: { ...dqState, reason: e.target.value },
                                }))
                              }
                              placeholder={isMn ? 'Шалтгаан (4+ тэмдэгт)' : 'Reason (4+ chars)'}
                              className="input-arena flex-1 min-w-[120px] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={!dqState.teamId || dqState.reason.trim().length < 4}
                              onClick={async () => {
                                const res = await disqualifyTournamentTeam(
                                  t.id,
                                  dqState.teamId,
                                  dqState.reason.trim()
                                );
                                if (!res.ok) setAdminError(res.error ?? 'Failed to DQ team.');
                                else {
                                  setDqInputs((prev) => ({
                                    ...prev,
                                    [t.id]: { teamId: '', reason: '' },
                                  }));
                                  setAdminSuccess('Team disqualified with documented reason.');
                                }
                              }}
                              className="btn-danger-soft px-3 py-1.5 rounded-lg font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              {isMn ? 'Хасах (DQ)' : 'Disqualify'}
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={tourMvpInputs[t.id] ?? t.mvpPlayerId ?? ''}
                              onChange={(e) =>
                                setTourMvpInputs((prev) => ({ ...prev, [t.id]: e.target.value }))
                              }
                              className="input-arena flex-1 px-2.5 py-1.5 text-xs"
                            >
                              <option value="">
                                {isMn ? 'Тэмцээний MVP сонгох...' : 'Select Tournament MVP...'}
                              </option>
                              {players.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.username}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!(tourMvpInputs[t.id] ?? t.mvpPlayerId)}
                              onClick={async () => {
                                const pid = tourMvpInputs[t.id] ?? t.mvpPlayerId ?? '';
                                if (!pid) return;
                                const res = await setTournamentMvp(t.id, pid);
                                if (!res.ok) setAdminError(res.error ?? 'Failed to set MVP.');
                                else setAdminSuccess('Tournament MVP medal & XP awarded.');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white font-bold cursor-pointer whitespace-nowrap disabled:opacity-40"
                            >
                              {isMn ? 'MVP Олгох' : 'Set MVP'}
                            </button>
                          </div>
                        </div>

                        {isAdmin && allRounds.length > 0 && (
                          <div className="space-y-3 pt-3 border-t border-[#222222]">
                            {allRounds.map((round, rIdx) => (
                              <div key={`${t.id}-adm-r-${rIdx}`} className="space-y-2">
                                <div className="text-xs font-bold uppercase tracking-wider text-[#FF5500]">
                                  {round.name}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  {round.matchups.map((mu) => {
                                    const scoreDraft = matchupScores[mu.id] ?? {
                                      scoreA: mu.scoreA !== null ? String(mu.scoreA) : '13',
                                      scoreB: mu.scoreB !== null ? String(mu.scoreB) : '9',
                                    };
                                    const canAdvance =
                                      mu.status !== 'completed' &&
                                      Boolean(mu.teamAId && mu.teamBId);
                                    return (
                                      <div
                                        key={mu.id}
                                        className="surface-sunken p-3 space-y-2 text-xs"
                                      >
                                        <div className="flex items-center justify-between gap-2 font-semibold text-[#FFFFFF]">
                                          <span className="truncate">{getTeamLabel(mu.teamAId)}</span>
                                          <span className="text-[#737373]">vs</span>
                                          <span className="truncate">{getTeamLabel(mu.teamBId)}</span>
                                        </div>
                                        {mu.status === 'completed' ? (
                                          <div className="text-[#60d480] font-semibold flex items-center gap-1">
                                            <Trophy className="w-3.5 h-3.5" />
                                            <span>
                                              Winner: {getTeamLabel(mu.winnerTeamId)}
                                              {mu.scoreA !== null && mu.scoreB !== null
                                                ? ` (${mu.scoreA}:${mu.scoreB})`
                                                : ''}
                                            </span>
                                          </div>
                                        ) : canAdvance ? (
                                          <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <input
                                              type="number"
                                              min={0}
                                              max={30}
                                              value={scoreDraft.scoreA}
                                              onChange={(e) =>
                                                setMatchupScores((prev) => ({
                                                  ...prev,
                                                  [mu.id]: {
                                                    ...scoreDraft,
                                                    scoreA: e.target.value,
                                                  },
                                                }))
                                              }
                                              className="input-arena w-12 px-1.5 py-1 text-center font-mono-tabular"
                                            />
                                            <span className="text-[#71717a]">:</span>
                                            <input
                                              type="number"
                                              min={0}
                                              max={30}
                                              value={scoreDraft.scoreB}
                                              onChange={(e) =>
                                                setMatchupScores((prev) => ({
                                                  ...prev,
                                                  [mu.id]: {
                                                    ...scoreDraft,
                                                    scoreB: e.target.value,
                                                  },
                                                }))
                                              }
                                              className="input-arena w-12 px-1.5 py-1 text-center font-mono-tabular"
                                            />
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                setAdminError(null);
                                                const res = await advanceTournamentMatchup(
                                                  t.id,
                                                  mu.id,
                                                  mu.teamAId!,
                                                  parseInt(scoreDraft.scoreA, 10) || 13,
                                                  parseInt(scoreDraft.scoreB, 10) || 9
                                                );
                                                if (!res.ok)
                                                  setAdminError(
                                                    res.error ?? 'Failed to advance team.'
                                                  );
                                              }}
                                              className="btn-secondary hover:bg-[#FF5500] hover:border-[#FF5500] px-2.5 py-1 rounded font-bold cursor-pointer"
                                            >
                                              Advance {getTeamLabel(mu.teamAId)}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                setAdminError(null);
                                                const res = await advanceTournamentMatchup(
                                                  t.id,
                                                  mu.id,
                                                  mu.teamBId!,
                                                  parseInt(scoreDraft.scoreA, 10) || 9,
                                                  parseInt(scoreDraft.scoreB, 10) || 13
                                                );
                                                if (!res.ok)
                                                  setAdminError(
                                                    res.error ?? 'Failed to advance team.'
                                                  );
                                              }}
                                              className="btn-secondary hover:bg-[#FF5500] hover:border-[#FF5500] px-2.5 py-1 rounded font-bold cursor-pointer"
                                            >
                                              Advance {getTeamLabel(mu.teamBId)}
                                            </button>
                                          </div>
                                        ) : (
                                          <div className="text-[#737373]">
                                            {isMn
                                              ? 'Өмнөх шатны ялагчийг хүлээж байна'
                                              : 'Waiting for previous round winners'}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* AUTO AI MODERATOR TAB */}
          {effectiveTab === 'ai_moderator' && (
            <AiModeratorTab
              isAdmin={isAdmin}
              isMn={isMn}
              config={aiModeratorConfig}
              logs={aiModerationLogs}
              players={players}
              pendingUnscannedCount={pendingUnscannedCount}
              setAdminError={setAdminError}
              setAdminSuccess={setAdminSuccess}
              updateConfig={updateAiModeratorConfig}
              scanText={scanTextWithAiModerator}
              runSweep={runAiModeratorSweep}
              resolveLog={resolveAiModerationLog}
              analyzePlayer={analyzePlayerWithAi}
              performPlayerAction={performAiPlayerAction}
              onInspectPlayer={openPlayerProfile}
            />
          )}

          {/* 6-11. OWNER ADMIN SYSTEM TABS */}
          <OwnerSystemTabs
            effectiveTab={effectiveTab}
            isAdmin={isAdmin}
            isMn={isMn}
            currentUser={currentUser}
            players={players}
            seasons={seasons}
            subscriptions={subscriptions}
            news={news}
            adminCommandLogs={adminCommandLogs}
            adminAuditLogs={adminAuditLogs}
            setAdminError={setAdminError}
            setAdminSuccess={setAdminSuccess}
            createSeason={createSeason}
            startSeason={startSeason}
            endSeason={endSeason}
            authorizePremium={authorizePremium}
            publishNews={publishNews}
            deleteNews={deleteNews}
            adjustPlayerElo={adjustPlayerElo}
            runAdminCommand={runAdminCommand}
          />
        </div>
      </div>
    </div>
  );
};
