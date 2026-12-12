import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bot,
  Calendar,
  Check,
  Clock,
  Copy,
  Crosshair,
  Crown,
  ExternalLink,
  Film,
  Flag,
  Hash,
  ImagePlus,
  Info,
  Link2,
  LogOut,
  MapPin,
  MessageSquare,
  Play,
  Plus,
  Radio,
  Send,
  Shield,
  Shuffle,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ASSETS, STANDOFF_MAPS } from '../data/gameAssets';
import { usePlatform } from '../context/PlatformContext';
import { UI_TEXT } from '../i18n/translations';
import { processProofScreenshotFile } from '../lib/avatarUpload';
import {
  MatchMode,
  StandoffMapName,
  getModeMeta,
  isOwnerAdmin,
  isStaffMember,
} from '../types/platform';
import { AvatarDisplay, SafeImage } from '../components/AvatarDisplay';
import { CaptainDraftBoard } from '../components/CaptainDraftBoard';
import { MatchDemoVodReview } from '../components/MatchDemoVodReview';
import { RankBadge } from '../components/RankBadge';
import { ReadyCheckTimer } from '../components/ReadyCheckTimer';
import { EmptyState, ErrorBanner } from '../components/StateViews';
import { TacticalVoiceWidget } from '../components/TacticalVoiceWidget';

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const LiveCountTicker: React.FC<{ value: number; className?: string }> = ({
  value,
  className = '',
}) => (
  <span key={value} className={`inline-block font-mono-tabular queue-digit-tick ${className}`}>
    {value}
  </span>
);


export const MatchmakingPage: React.FC = () => {
  const {
    language,
    currentUser,
    players,
    matches,
    lobbies,
    queue,
    currentLobby,
    currentQueueEntry,
    activeMatch,
    serverOffsetMs,
    kickedBanner,
    dismissKickedBanner,
    joinQueue,
    leaveQueue,
    createLobby,
    joinLobby,
    joinLobbyByCode,
    leaveLobby,
    acceptLobbyReady,
    addLobbyBots,
    sendLobbyChat,
    draftPlayerInMatch,
    banMapInMatch,
    setMatchInProgress,
    sendMatchChat,
    setMatchStandoffLink,
    submitMatchResult,
    scheduleMatch,
    confirmMatchResult,
    disputeMatch,
    requestMatchCancel,
    resolveMatchCancelRequest,
    cancelMatch,
    deleteMatch,
    clearMatches,
    setActiveMatchById,
    clearActiveMatch,
    submitReport,
    setActivePage,
    preferredPlayMode,
  } = usePlatform();

  const t = UI_TEXT[language];
  const isMn = language === 'mn';

  // Live Matchmaking Queue state
  const [queueMode, setQueueMode] = useState<MatchMode>(preferredPlayMode);
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueStatusMsg, setQueueStatusMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Join by Lobby Code state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinCodeBusy, setJoinCodeBusy] = useState(false);

  // 2-step Create Lobby wizard
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [lobbyName, setLobbyName] = useState('');
  const [lobbyMode, setLobbyMode] = useState<MatchMode>(preferredPlayMode);
  const [selectedMap, setSelectedMap] = useState<StandoffMapName | 'veto'>('veto');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setQueueMode(preferredPlayMode);
    setLobbyMode(preferredPlayMode);
  }, [preferredPlayMode]);

  const [lobbyChatInput, setLobbyChatInput] = useState('');
  const [matchChatInput, setMatchChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftBusyId, setDraftBusyId] = useState<string | null>(null);
  const [botBusyLobbyId, setBotBusyLobbyId] = useState<string | null>(null);
  const [vetoError, setVetoError] = useState<string | null>(null);

  const handleAddLobbyBots = async (lobbyId: string, count: number | 'fill') => {
    if (botBusyLobbyId) return;
    setActionError(null);
    setBotBusyLobbyId(lobbyId);
    try {
      const res = await addLobbyBots(lobbyId, count);
      if (!res.ok) {
        setActionError(res.error ?? (isMn ? 'Лоббид бот нэмж чадсангүй.' : 'Could not add bot.'));
      }
    } finally {
      setBotBusyLobbyId(null);
    }
  };

  const [copiedRoom, setCopiedRoom] = useState(false);
  const [copiedLobbyCode, setCopiedLobbyCode] = useState(false);
  const [copiedHostId, setCopiedHostId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [standoffLinkInput, setStandoffLinkInput] = useState('');
  const [linkStatusMsg, setLinkStatusMsg] = useState<string | null>(null);
  const [linkErrorMsg, setLinkErrorMsg] = useState<string | null>(null);

  const [scoreA, setScoreA] = useState('13');
  const [scoreB, setScoreB] = useState('9');
  const [proofUrl, setProofUrl] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [proofUploading, setProofUploading] = useState(false);
  const [proofUploadError, setProofUploadError] = useState<string | null>(null);
  const [standoffIdImageUrl, setStandoffIdImageUrl] = useState('');
  const [idUploading, setIdUploading] = useState(false);
  const [idUploadError, setIdUploadError] = useState<string | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportTargetId, setReportTargetId] = useState('');
  const [reportReason, setReportReason] = useState('Suspected Cheating / Emulator');
  const [reportDetails, setReportDetails] = useState('');

  // Match Center controls (schedule, confirm, dispute, cancel, filter)
  const [matchCenterFilter, setMatchCenterFilter] = useState<
    'all' | 'active' | 'scheduled' | 'pending_verification' | 'disputed' | 'verified' | 'cancelled'
  >('all');
  const [scheduleInput, setScheduleInput] = useState('');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReasonInput, setDisputeReasonInput] = useState('');
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [cancelRequestOpen, setCancelRequestOpen] = useState(false);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [cancelRequestBusy, setCancelRequestBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [confirmDeleteMatchId, setConfirmDeleteMatchId] = useState<string | null>(null);
  const [deleteMatchBusyId, setDeleteMatchBusyId] = useState<string | null>(null);
  const [confirmClearMatches, setConfirmClearMatches] = useState(false);
  const [clearMatchesBusy, setClearMatchesBusy] = useState(false);
  const [matchCenterMsg, setMatchCenterMsg] = useState<string | null>(null);
  const [matchCenterErr, setMatchCenterErr] = useState<string | null>(null);
  const [playWorkspaceTab, setPlayWorkspaceTab] = useState<'arena' | 'vod_review'>('arena');
  const [vodMatchId, setVodMatchId] = useState<string | null>(null);

  const openMatchVodReview = (matchId: string) => {
    clearActiveMatch();
    setVodMatchId(matchId);
    setPlayWorkspaceTab('vod_review');
  };

  useEffect(() => {
    if (!currentQueueEntry) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [currentQueueEntry]);

  // 1. ACTIVE MATCH LOBBY (Started after Ready Check)
  if (activeMatch) {
    const teamA = activeMatch.players.filter((p) => p.teamSide === 'A');
    const teamB = activeMatch.players.filter((p) => p.teamSide === 'B');
    const draftPool = activeMatch.players.filter((p) => p.teamSide === null);
    const activeModeMeta = getModeMeta(activeMatch.mode, language);
    const activePlayerCount = activeMatch.players.length || activeModeMeta.maxPlayers;

    const hostPlayer = activeMatch.players.find((p) => p.playerId === activeMatch.hostPlayerId);
    const hostProfile = players.find((p) => p.id === activeMatch.hostPlayerId);
    const teamACaptainId = activeMatch.teamACaptainId || teamA[0]?.playerId;
    const teamBCaptainId = activeMatch.teamBCaptainId || teamB[0]?.playerId;
    const teamACaptain = activeMatch.players.find((p) => p.playerId === teamACaptainId) ?? teamA[0];
    const teamBCaptain = activeMatch.players.find((p) => p.playerId === teamBCaptainId) ?? teamB[0];

    const vetoTurnSide = activeMatch.vetoTurnSide ?? 'A';
    const vetoHistory = activeMatch.vetoHistory ?? [];
    const activeTurnCaptain = vetoTurnSide === 'A' ? teamACaptain : teamBCaptain;
    const isCurrentUserTurn = Boolean(
      currentUser &&
        activeMatch.status === 'veto' &&
        ((vetoTurnSide === 'A' && currentUser.id === teamACaptainId) ||
          (vetoTurnSide === 'B' && currentUser.id === teamBCaptainId) ||
          isOwnerAdmin(currentUser))
    );

    const myMatchSlot = currentUser
      ? activeMatch.players.find((p) => p.playerId === currentUser.id) ?? null
      : null;
    const isParticipant = Boolean(
      currentUser &&
        (activeMatch.hostPlayerId === currentUser.id ||
          Boolean(myMatchSlot) ||
          isOwnerAdmin(currentUser))
    );
    const safeStandoffLink =
      activeMatch.standoffLink && activeMatch.standoffLink.startsWith('standoff2://')
        ? activeMatch.standoffLink
        : null;
    const matchChat = activeMatch.chatMessages ?? [];

    const handleCopyRoom = () => {
      const text = `Standoff2 Faceit ${activeMatch.matchCode} | Map: ${activeMatch.mapName ?? 'TBD'} | Room: ${activeMatch.roomCode} | Pass: ${activeMatch.roomPassword}`;
      navigator.clipboard?.writeText(text).catch(() => {});
      setCopiedRoom(true);
      window.setTimeout(() => setCopiedRoom(false), 1800);
    };

    const handleCopyHostId = () => {
      if (!hostProfile?.standoffId) return;
      navigator.clipboard?.writeText(hostProfile.standoffId).catch(() => {});
      setCopiedHostId(true);
      window.setTimeout(() => setCopiedHostId(false), 1800);
    };

    const handleCopyLink = () => {
      if (!safeStandoffLink) return;
      navigator.clipboard?.writeText(safeStandoffLink).catch(() => {});
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    };

    const handleSaveStandoffLink = async (e: React.FormEvent) => {
      e.preventDefault();
      setLinkErrorMsg(null);
      setLinkStatusMsg(null);
      const trimmed = standoffLinkInput.trim();
      if (!trimmed.startsWith('standoff2://')) {
        setLinkErrorMsg(
          isMn
            ? 'Урилгын холбоос нь standoff2:// гэж эхлэх ёстой.'
            : 'Invite link must start with standoff2://'
        );
        return;
      }
      const res = await setMatchStandoffLink(activeMatch.id, trimmed);
      if (!res.ok) {
        setLinkErrorMsg(res.error ?? (isMn ? 'Холбоос хадгалж чадсангүй.' : 'Could not save link.'));
      } else {
        setStandoffLinkInput('');
        setLinkStatusMsg(
          isMn
            ? 'Standoff 2 шууд орох холбоосыг тоглогчдод түгээлээ.'
            : 'Standoff 2 lobby link shared with match players.'
        );
      }
    };

    const handleSendMatchChat = async (e: React.FormEvent) => {
      e.preventDefault();
      setChatError(null);
      const text = matchChatInput.trim();
      if (!text) return;
      const res = await sendMatchChat(activeMatch.id, text);
      if (!res.ok) {
        setChatError(res.error ?? (isMn ? 'Мессеж илгээж чадсангүй.' : 'Failed to send message.'));
      } else {
        setMatchChatInput('');
      }
    };

    const handleDraftPlayer = async (playerId: string) => {
      setDraftError(null);
      setDraftBusyId(playerId);
      const res = await draftPlayerInMatch(activeMatch.id, playerId);
      setDraftBusyId(null);
      if (!res.ok) {
        setDraftError(
          res.error ??
            (isMn
              ? 'Зөвхөн ээлжтэй ахлагч тоглогч сонгох боломжтой.'
              : 'Only the active captain can draft a player right now.')
        );
      }
    };

    const handleBanMap = async (mapName: StandoffMapName) => {
      setVetoError(null);
      const res = await banMapInMatch(activeMatch.id, mapName);
      if (!res.ok) {
        setVetoError(
          res.error ??
            (isMn ? 'Зөвхөн ээлжтэй ахлагч мап хасах боломжтой.' : 'Only the active captain can ban right now.')
        );
      }
    };

    const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setProofUploadError(null);
      setProofUploading(true);
      const processed = await processProofScreenshotFile(file, isMn);
      setProofUploading(false);
      if (!processed.ok) {
        setProofUploadError(processed.error);
        return;
      }
      setProofImageUrl(processed.dataUrl);
    };

    const handleStandoffIdFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setIdUploadError(null);
      setIdUploading(true);
      const processed = await processProofScreenshotFile(file, isMn);
      setIdUploading(false);
      if (!processed.ok) {
        setIdUploadError(processed.error);
        return;
      }
      setStandoffIdImageUrl(processed.dataUrl);
    };

    const handleResultSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitError(null);
      setSubmitFeedback(null);
      if (!proofImageUrl || !standoffIdImageUrl) {
        setSubmitError(
          isMn
            ? 'Тоглолтын сүүлийн Leaderboard (stats) зураг болон Standoff 2 ID зураг хоёуланг нь заавал оруулна уу.'
            : 'Please upload BOTH the end-of-match Leaderboard screenshot and your Standoff 2 ID screenshot.'
        );
        return;
      }

      const res = await submitMatchResult(
        activeMatch.id,
        parseInt(scoreA, 10),
        parseInt(scoreB, 10),
        proofUrl.trim(),
        proofImageUrl,
        standoffIdImageUrl
      );
      if (!res.ok) {
        setSubmitError(res.error ?? (isMn ? 'Үр дүн илгээхэд алдаа гарлаа.' : 'Submission failed.'));
      } else {
        setProofImageUrl('');
        setStandoffIdImageUrl('');
        setProofUrl('');
        setSubmitFeedback(null);
        setQueueStatusMsg(
          isMn
            ? 'Тоглолтын дүн болон зургуудыг Модератор руу илгээж, лобби автоматаар хаагдлаа. Модератор шалгаад баталгаажуулна.'
            : 'Match result and screenshots sent to Moderator. Lobby automatically closed pending verification.'
        );
      }
    };

    const handleReportSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!reportTargetId || !reportDetails.trim()) return;
      await submitReport({
        reportedPlayerId: reportTargetId,
        matchCode: activeMatch.matchCode,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportDetails('');
      setReportOpen(false);
    };

    const deciderMapInfo = activeMatch.mapName
      ? STANDOFF_MAPS.find((m) => m.name === activeMatch.mapName)
      : undefined;

    return (
      <div className="space-y-5">
        <div className="surface-panel relative overflow-hidden p-5 sm:p-6">
          <div className="top-accent-line absolute top-0 inset-x-0 h-[2px] z-20" aria-hidden="true" />
          <SafeImage
            src={deciderMapInfo?.imageUrl ?? ASSETS.heroArena}
            alt={activeMatch.mapName ?? 'Active Match'}
            fallbackLabel=""
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#131316]/92 to-[#131316]/78 pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] mb-1">
                <span className="font-mono-tabular text-[#ff5500] font-bold">
                  {activeMatch.matchCode}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeModeMeta.label}</span>
                {activeMatch.mapName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#f8fafc] font-semibold">{activeMatch.mapName}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="capitalize text-[#ffcc00] font-semibold">
                  {activeMatch.status === 'draft'
                    ? isMn
                      ? 'Ахлагчийн баг сонголт (Draft)'
                      : 'Captain Draft'
                    : activeMatch.status.replace('_', ' ')}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f8fafc] tracking-tight">
                {activeMatch.teamAName}{' '}
                <span className="text-[#94a3b8] font-normal mx-1">vs</span>{' '}
                {activeMatch.teamBName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activeMatch.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => openMatchVodReview(activeMatch.id)}
                  className="px-3.5 py-2 rounded-lg bg-[#20140d] hover:bg-[#ff5500] border border-[#ff5500]/55 text-xs font-bold text-[#ff7b33] hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Demo VOD Шинжилгээ' : 'Demo VOD Review'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setReportTargetId(activeMatch.players[0]?.playerId ?? '');
                  setReportOpen((prev) => !prev);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2d2d34] text-xs font-semibold text-[#f8fafc] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5 text-[#ffcc00]" />
                <span>{isMn ? 'Гомдол гаргах' : 'Report Player'}</span>
              </button>
              <button
                type="button"
                onClick={clearActiveMatch}
                className="px-3.5 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2d2d34] text-xs font-semibold text-[#f8fafc] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isMn ? 'Лобби руу буцах' : 'Back to Lobbies'}</span>
              </button>
            </div>
          </div>
        </div>

        {activeMatch.status === 'cancelled' ? (
          <div className="p-4 sm:p-5 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 text-xs">
              <AlertTriangle className="w-5 h-5 text-[#ef4444] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-display text-sm font-bold text-[#fca5a5]">
                  {isMn
                    ? 'Энэ тоглолтыг Модератор цуцалсан байна'
                    : 'This Match Was Cancelled by a Moderator'}
                </div>
                <p className="text-[#e2e8f0] leading-relaxed">
                  {activeMatch.cancelResolutionNote ||
                    activeMatch.cancelRequestReason ||
                    (isMn
                      ? 'Энэ тоглолтоос ELO оноо болон статистик тооцогдоогүй болно.'
                      : 'No ELO or match statistics were applied from this match.')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearActiveMatch}
              className="btn-secondary px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isMn ? 'Лобби руу буцах' : 'Return to Lobbies'}</span>
            </button>
          </div>
        ) : (
          <div className="p-4 surface-panel flex items-start gap-3 text-xs text-[#cbd5e1]">
            <Info className="w-4 h-4 text-[#ff5500] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[#f8fafc]">
                {activeMatch.status === 'draft'
                  ? isMn
                    ? 'Ахлагчийн баг бүрдүүлэлт (Draft):'
                    : 'Captain Player Draft:'
                  : isMn
                  ? 'Custom өрөөний заавар:'
                  : 'Platform-Managed Custom Room Workflow:'}
              </strong>{' '}
              {activeMatch.status === 'draft'
                ? isMn
                  ? `Бүх ${activePlayerCount} тоглогч бэлэн болж, систем автоматаар ${teamACaptain?.username ?? 'Ахлагч A'} болон ${teamBCaptain?.username ?? 'Ахлагч B'} нарыг 2 багийн ахлагчаар томиллоо. Үлдсэн ${draftPool.length} тоглогчоос ээлжлэн багтаа авснаар мап сонголт эхэлнэ.`
                  : `All ${activePlayerCount} players accepted. ${teamACaptain?.username ?? 'Captain A'} and ${teamBCaptain?.username ?? 'Captain B'} were auto-assigned as Team Captains. Captains take turns drafting the remaining ${draftPool.length} players before Map Veto begins.`
                : isMn
                ? `Бүх ${activePlayerCount} тоглогч зөвшөөрлөө. Мап бэлэн болмогц ахлагчийн үүсгэсэн Standoff 2 custom өрөөний код эсвэл standoff2:// холбоосоор орж тоглоно уу.`
                : `All ${activePlayerCount} players accepted. Confirm the map below, then host and join a Custom Game inside Standoff 2 using the coordinated room code or standoff2:// invite link.`}
            </p>
          </div>
        )}

        {activeMatch.cancelRequestedBy &&
          activeMatch.status !== 'verified' &&
          activeMatch.status !== 'cancelled' && (
            <div className="p-4 rounded-xl bg-[#1a1409] border border-[#ffcc00]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 text-xs">
                <Shield className="w-4 h-4 text-[#ffcc00] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-[#ffcc00]">
                    {isMn
                      ? 'Тоглолт цуцлах хүсэлт модератор руу илгээгдсэн байна'
                      : 'Match Cancel Request Pending Moderator Review'}
                  </div>
                  <div className="text-[#e4e4e7]">
                    {isMn ? 'Хүсэлт илгээсэн:' : 'Requested by:'}{' '}
                    <strong className="text-white">
                      {activeMatch.cancelRequestedByUsername ?? 'Participant'}
                    </strong>
                    {activeMatch.cancelRequestReason ? ` · "${activeMatch.cancelRequestReason}"` : ''}
                  </div>
                </div>
              </div>
              {isStaffMember(currentUser) && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={cancelBusy}
                    onClick={async () => {
                      setMatchCenterErr(null);
                      setCancelBusy(true);
                      const res = await resolveMatchCancelRequest(activeMatch.id, 'approve');
                      setCancelBusy(false);
                      if (!res.ok) setMatchCenterErr(res.error ?? 'Could not approve cancel request.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isMn ? 'Цуцлахыг зөвшөөрөх' : 'Approve & Cancel'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={cancelBusy}
                    onClick={async () => {
                      setMatchCenterErr(null);
                      setCancelBusy(true);
                      const res = await resolveMatchCancelRequest(activeMatch.id, 'reject');
                      setCancelBusy(false);
                      if (!res.ok) setMatchCenterErr(res.error ?? 'Could not reject cancel request.');
                      else {
                        setMatchCenterMsg(
                          isMn ? 'Цуцлах хүсэлтийг татгалзлаа.' : 'Cancel request rejected.'
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2d2d34] text-xs font-semibold text-[#e4e4e7] cursor-pointer whitespace-nowrap"
                  >
                    {isMn ? 'Татгалзах' : 'Reject'}
                  </button>
                </div>
              )}
            </div>
          )}

        {reportOpen && (
          <form
            onSubmit={(e) => void handleReportSubmit(e)}
            className="surface-panel p-5 border-[#ffcc00]/40 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#f8fafc]">
                {isMn ? 'Тоглогчийн гомдол илгээх' : 'Submit Player Report'}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-xs text-[#94a3b8] hover:text-white cursor-pointer"
              >
                {isMn ? 'Хаах' : 'Close'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={reportTargetId}
                onChange={(e) => setReportTargetId(e.target.value)}
                className="input-arena px-3 py-2 text-sm"
              >
                {activeMatch.players.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.username} (
                    {p.teamSide ? `Team ${p.teamSide}` : isMn ? 'Сонгогдоогүй' : 'Draft Pool'})
                  </option>
                ))}
              </select>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="input-arena px-3 py-2 text-sm"
              >
                <option value="Suspected Cheating / Emulator">
                  {isMn ? 'Сэжигтэй Cheat / Эмулятор' : 'Suspected Cheating / Emulator'}
                </option>
                <option value="No-Show in Custom Lobby">
                  {isMn ? 'Custom өрөөнд орж ирээгүй' : 'No-Show in Custom Lobby'}
                </option>
                <option value="Unsportsmanlike Chat">
                  {isMn ? 'Зохисгүй үг хэллэг / Харилцаа' : 'Unsportsmanlike Chat'}
                </option>
                <option value="False Score Submission">
                  {isMn ? 'Хуурамч оноо илгээсэн' : 'False Score Submission'}
                </option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder={
                isMn
                  ? 'Аль үе дээр юу болсон эсвэл нотлох баримтыг бичнэ үү...'
                  : 'Describe round number, behavior, or evidence...'
              }
              className="input-arena w-full px-3 py-2 text-sm placeholder-[#64748b]"
            />
            <button
              type="submit"
              className="cta-primary px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer"
            >
              {isMn ? 'Модерацид илгээх' : 'Send Report to Moderation'}
            </button>
          </form>
        )}

        {/* Animated Captain Draft Arena + Team A vs Team B Rosters */}
        <CaptainDraftBoard
          match={activeMatch}
          language={language}
          currentUserId={currentUser?.id}
          serverOffsetMs={serverOffsetMs}
          draftBusyId={draftBusyId}
          draftError={draftError}
          onDismissError={() => setDraftError(null)}
          onDraftPlayer={handleDraftPlayer}
        />

        {/* Map Veto + Room Details / Score Submission / Match Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            <section className="p-5 surface-panel space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#f1f1f1]">
                    {isMn ? 'Мап сонгох (Captain Veto)' : 'Captain Map Veto'}
                  </h3>
                  <p className="text-xs text-[#a3a3a3] mt-0.5">
                    {activeMatch.status === 'draft'
                      ? isMn
                        ? 'Ахлагчийн баг сонголт дууссаны дараа мап хасах (Veto) эхэлнэ'
                        : 'Map Veto unlocks automatically once Captain Draft finishes'
                      : activeMatch.mapName
                      ? isMn
                        ? `Сонгогдсон мап: ${activeMatch.mapName}`
                        : `Decider map locked: ${activeMatch.mapName}`
                      : isMn
                      ? `Ээлжийн дагуу мап хасна уу (Үлдсэн: ${STANDOFF_MAPS.length - activeMatch.bannedMaps.length})`
                      : `Captains alternate banning maps (${STANDOFF_MAPS.length - activeMatch.bannedMaps.length} remaining)`}
                  </p>
                </div>
                {activeMatch.mapName ? (
                  <span className="px-2.5 py-1 rounded-md bg-[#ff5500]/15 border border-[#ff5500]/40 text-xs font-bold text-[#ff5500]">
                    {activeMatch.mapName}
                  </span>
                ) : activeMatch.status === 'draft' ? (
                  <span className="px-2.5 py-1 rounded-md bg-[#0b0b0d] border border-[#26262b] text-xs font-semibold text-[#94a3b8]">
                    {isMn ? 'Draft хүлээж байна' : 'Waiting for Draft'}
                  </span>
                ) : activeMatch.status === 'veto' ? (
                  <span
                    className={`px-2.5 py-1 rounded-md border text-xs font-bold ${
                      isCurrentUserTurn
                        ? 'bg-[#ff5500] border-[#ff5500] text-white'
                        : 'bg-[#0b0b0d] border-[#26262b] text-[#cbd5e1]'
                    }`}
                  >
                    {isCurrentUserTurn
                      ? isMn
                        ? 'Таны хасах ээлж'
                        : 'Your Turn to Ban'
                      : isMn
                      ? `Team ${vetoTurnSide} (${activeTurnCaptain?.username ?? 'Captain'}) ээлж`
                      : `Team ${vetoTurnSide} (${activeTurnCaptain?.username ?? 'Captain'}) Turn`}
                  </span>
                ) : null}
              </div>

              {/* Captain Turn Bar */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    activeMatch.status === 'veto' && vetoTurnSide === 'A'
                      ? 'bg-[#21150e] border-[#ff5500]'
                      : 'bg-[#0b0b0d] border-[#26262b]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[#f8fafc] font-semibold truncate">
                    <Crown className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                    <span className="truncate">{teamACaptain?.username ?? (isMn ? 'Ахлагч А' : 'Captain A')}</span>
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#94a3b8] shrink-0">
                    {isMn ? 'А тал' : 'Side A'}
                  </span>
                </div>
                <div
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    activeMatch.status === 'veto' && vetoTurnSide === 'B'
                      ? 'bg-[#21150e] border-[#ff5500]'
                      : 'bg-[#0b0b0d] border-[#26262b]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[#f8fafc] font-semibold truncate">
                    <Crown className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                    <span className="truncate">{teamBCaptain?.username ?? (isMn ? 'Ахлагч Б' : 'Captain B')}</span>
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#94a3b8] shrink-0">
                    {isMn ? 'Б тал' : 'Side B'}
                  </span>
                </div>
              </div>

              {vetoError && (
                <ErrorBanner message={vetoError} onDismiss={() => setVetoError(null)} />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {STANDOFF_MAPS.map((m) => {
                  const isBanned = activeMatch.bannedMaps.includes(m.name);
                  const isSelected = activeMatch.mapName === m.name;
                  const canBan = activeMatch.status === 'veto' && !isBanned && isCurrentUserTurn;
                  return (
                    <button
                      key={m.name}
                      type="button"
                      disabled={activeMatch.status !== 'veto' || isBanned}
                      onClick={() => void handleBanMap(m.name)}
                      className={`group relative rounded-xl overflow-hidden border text-left transition-colors ${
                        isSelected
                          ? 'border-[#ff5500] ring-1 ring-[#ff5500]'
                          : isBanned
                          ? 'border-[#26262b] opacity-40 cursor-not-allowed'
                          : canBan
                          ? 'border-[#26262b] hover:border-[#ff5500] cursor-pointer'
                          : activeMatch.status === 'veto'
                          ? 'border-[#26262b] opacity-80 cursor-not-allowed'
                          : 'border-[#26262b]'
                      }`}
                    >
                      <div className="h-24 w-full relative bg-[#0b0b0d]">
                        <SafeImage
                          src={m.imageUrl}
                          alt={m.name}
                          fallbackLabel={m.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between">
                          <span className="text-xs font-bold text-white">{m.name}</span>
                          {isBanned && <Ban className="w-3.5 h-3.5 text-[#ff2b2b]" />}
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#60d480]" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {vetoHistory.length > 0 && (
                <div className="pt-2 border-t border-[#26262b] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#94a3b8]">
                    {isMn ? 'Мап хассан дараалал:' : 'Veto Log:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {vetoHistory.map((entry, idx) => (
                      <span
                        key={`${entry.mapName}-${idx}`}
                        className="px-2 py-1 rounded bg-[#0b0b0d] border border-[#26262b] text-[11px] text-[#cbd5e1] font-mono-tabular"
                      >
                        #{idx + 1} {isMn ? `${entry.side === 'A' ? 'А' : 'Б'} тал` : `Side ${entry.side}`} ({entry.byUsername}){' '}
                        {isMn ? 'хориглосон:' : 'banned'}{' '}
                        <strong className="text-[#ff5500]">{entry.mapName}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[#f8fafc]">
                  <MessageSquare className="w-4 h-4 text-[#ff5500]" />
                  <span>{t.lobbyChat}</span>
                </div>
                <span className="text-xs font-mono-tabular text-[#94a3b8]">
                  {matchChat.length} {isMn ? 'мессеж' : 'msgs'}
                </span>
              </div>

              <div className="h-52 overflow-y-auto p-4 space-y-2.5 bg-[#0b0b0d]">
                {matchChat.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#64748b]">
                    {isMn
                      ? 'Одоогоор мессеж алга. Хост болон тоглогчидтой энд харилцаарай.'
                      : 'No messages yet. Coordinate custom room details here.'}
                  </div>
                ) : (
                  matchChat.map((msg) => (
                    <div key={msg.id} className="text-xs leading-relaxed">
                      <span className="font-mono-tabular text-[#64748b] mr-2">{msg.createdAt}</span>
                      <span className="font-bold text-[#ff5500] mr-1.5">
                        {msg.senderUsername}:
                      </span>
                      <span className="text-[#f8fafc] break-words">{msg.text}</span>
                    </div>
                  ))
                )}
              </div>

              {chatError && (
                <div className="px-4 py-2 bg-[#ef4444]/10 text-xs text-red-200 border-t border-[#ef4444]/25">
                  {chatError}
                </div>
              )}

              <form
                onSubmit={(e) => void handleSendMatchChat(e)}
                className="p-3 border-t border-[#26262b] flex items-center gap-2 bg-[#131316]"
              >
                <input
                  type="text"
                  value={matchChatInput}
                  onChange={(e) => setMatchChatInput(e.target.value)}
                  disabled={!currentUser}
                  maxLength={240}
                  placeholder={
                    currentUser
                      ? t.chatPlaceholder
                      : isMn
                      ? 'Чаат бичихийн тулд нэвтэрнэ үү'
                      : 'Sign in to chat'
                  }
                  className="input-arena flex-1 px-3 py-2 text-xs placeholder-[#64748b]"
                />
                <button
                  type="submit"
                  disabled={!currentUser || !matchChatInput.trim()}
                  className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.sendChat}</span>
                </button>
              </form>
            </section>
          </div>

          <section className="lg:col-span-5 space-y-5">
            {activeMatch.status !== 'verified' && activeMatch.status !== 'cancelled' && (
              <TacticalVoiceWidget
                scopeType="match"
                scopeId={activeMatch.id}
                teamSide={myMatchSlot?.teamSide ?? null}
                teamAName={activeMatch.teamAName}
                teamBName={activeMatch.teamBName}
                compact
              />
            )}

            <div className="p-5 surface-panel space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#f8fafc]">
                  {isMn ? 'Custom өрөөний мэдээлэл' : 'Custom Room Details'}
                </h3>
                <button
                  type="button"
                  onClick={handleCopyRoom}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff5500] hover:text-[#ff6a1f] cursor-pointer"
                >
                  {copiedRoom ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedRoom ? (isMn ? 'Хуулсан' : 'Copied') : isMn ? 'Мэдээлэл хуулах' : 'Copy Lobby'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="surface-sunken p-3">
                  <div className="text-[#94a3b8] mb-0.5">{isMn ? 'Өрөөний код' : 'Room Code'}</div>
                  <div className="font-mono-tabular text-sm font-bold text-[#f8fafc]">
                    {activeMatch.roomCode}
                  </div>
                </div>
                <div className="surface-sunken p-3">
                  <div className="text-[#94a3b8] mb-0.5">{isMn ? 'Нууц үг' : 'Password'}</div>
                  <div className="font-mono-tabular text-sm font-bold text-[#f8fafc]">
                    {activeMatch.roomPassword}
                  </div>
                </div>
                <div className="surface-sunken p-3">
                  <div className="text-[#94a3b8] mb-0.5">{isMn ? 'Хост ахлагч' : 'Host Captain'}</div>
                  <div className="text-sm font-bold text-[#f8fafc] truncate">
                    {hostPlayer?.username ?? 'Team A Captain'}
                  </div>
                  {hostProfile?.standoffId && (
                    <button
                      type="button"
                      onClick={handleCopyHostId}
                      className="mt-1 inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[#ff5500] hover:text-[#ff6a1f] cursor-pointer"
                    >
                      <span>ID: {hostProfile.standoffId}</span>
                      {copiedHostId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#26262b] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#cbd5e1]">
                    <Link2 className="w-3.5 h-3.5 text-[#ff5500]" />
                    <span>
                      {isMn ? 'Standoff 2 шууд урих холбоос' : 'Standoff 2 Direct Lobby Link'}
                    </span>
                  </span>
                </div>

                {safeStandoffLink ? (
                  <div className="surface-sunken p-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-tabular text-[#cbd5e1] truncate">
                      {safeStandoffLink}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="btn-secondary px-2 py-1 rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3 h-3 text-[#60d480]" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedLink ? (isMn ? 'Хуулсан' : 'Copied') : isMn ? 'Хуулах' : 'Copy'}</span>
                      </button>
                      <a
                        href={safeStandoffLink}
                        className="px-2.5 py-1 rounded-md bg-[#ff5500] hover:bg-[#ff6a1f] text-[11px] font-bold text-white inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{isMn ? 'Нээх' : 'Open'}</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#94a3b8]">
                    {isMn
                      ? 'Ахлагч тоглоом дотор өрөөгөө үүсгээд standoff2:// холбоосыг энд оруулна уу.'
                      : 'Host can paste the in-game standoff2:// invite link here for 1-tap joining.'}
                  </div>
                )}

                {isParticipant && (
                  <form onSubmit={(e) => void handleSaveStandoffLink(e)} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={standoffLinkInput}
                      onChange={(e) => setStandoffLinkInput(e.target.value)}
                      placeholder="standoff2://lobby?id=..."
                      className="input-arena flex-1 px-2.5 py-1.5 text-xs font-mono-tabular placeholder-[#64748b]"
                    />
                    <button
                      type="submit"
                      className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isMn ? 'Хадгалах' : 'Set Link'}
                    </button>
                  </form>
                )}

                {linkErrorMsg && <div className="text-[11px] text-[#ff2b2b]">{linkErrorMsg}</div>}
                {linkStatusMsg && <div className="text-[11px] text-[#60d480]">{linkStatusMsg}</div>}
              </div>

              {(activeMatch.status === 'ready' || activeMatch.status === 'scheduled') && (
                <button
                  type="button"
                  onClick={() => void setMatchInProgress(activeMatch.id)}
                  className="cta-primary w-full py-2.5 px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Тоглолт эхэлсэн гэж тэмдэглэх' : 'Mark Custom Room Started'}</span>
                </button>
              )}

              {/* Match Center Actions: Schedule, Opponent Confirm, Dispute, Cancel */}
              <div className="pt-3 border-t border-[#26262b] space-y-3">
                {matchCenterErr && (
                  <ErrorBanner message={matchCenterErr} onDismiss={() => setMatchCenterErr(null)} />
                )}
                {matchCenterMsg && (
                  <div className="p-2.5 rounded-lg bg-[#60d480]/10 border border-[#60d480]/35 text-xs text-[#60d480]">
                    {matchCenterMsg}
                  </div>
                )}

                {activeMatch.scheduledAt && (
                  <div className="surface-sunken p-2.5 flex items-center gap-2 text-xs text-[#cbd5e1]">
                    <Calendar className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                    <span>
                      {isMn ? 'Товлосон цаг:' : 'Scheduled Start:'}{' '}
                      <strong className="font-mono-tabular text-[#f8fafc]">
                        {activeMatch.scheduledAt.replace('T', ' ')}
                      </strong>
                    </span>
                  </div>
                )}

                {activeMatch.status === 'disputed' && (
                  <div className="p-3 rounded-lg bg-[#1a0b0b] border border-[#ff2b2b]/40 text-xs text-[#ff8a8a] space-y-1">
                    <div className="font-bold">
                      {isMn ? 'Маргаантай төлөв (Disputed)' : 'Match Disputed'}
                    </div>
                    {activeMatch.disputeReason && <div>{activeMatch.disputeReason}</div>}
                    {activeMatch.disputeResolutionNote && (
                      <div className="text-[#a3a3a3]">{activeMatch.disputeResolutionNote}</div>
                    )}
                  </div>
                )}

                {activeMatch.status === 'verified' && activeMatch.mvpPlayerId && (
                  <div className="p-2.5 rounded-lg bg-[#1c1108] border border-[#ff5500]/40 flex items-center gap-2 text-xs">
                    <Trophy className="w-3.5 h-3.5 text-[#ffcc00] shrink-0" />
                    <span className="text-[#d4d4d4]">Match MVP:</span>
                    <strong className="text-[#f1f1f1]">
                      {players.find((p) => p.id === activeMatch.mvpPlayerId)?.username ??
                        activeMatch.mvpPlayerId}
                    </strong>
                  </div>
                )}

                {(activeMatch.status === 'ready' || activeMatch.status === 'scheduled') &&
                  currentUser &&
                  (activeMatch.hostPlayerId === currentUser.id ||
                    activeMatch.teamACaptainId === currentUser.id ||
                    activeMatch.teamBCaptainId === currentUser.id ||
                    isStaffMember(currentUser)) && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="datetime-local"
                        value={scheduleInput || activeMatch.scheduledAt || ''}
                        onChange={(e) => setScheduleInput(e.target.value)}
                        aria-label="Schedule match start time"
                        className="input-arena flex-1 px-2.5 py-1.5 text-xs font-mono-tabular"
                      />
                      <button
                        type="button"
                        disabled={scheduleBusy || !(scheduleInput || activeMatch.scheduledAt)}
                        onClick={async () => {
                          setMatchCenterErr(null);
                          setMatchCenterMsg(null);
                          setScheduleBusy(true);
                          const res = await scheduleMatch(
                            activeMatch.id,
                            scheduleInput || activeMatch.scheduledAt || ''
                          );
                          setScheduleBusy(false);
                          if (!res.ok) setMatchCenterErr(res.error ?? 'Failed to schedule.');
                          else setMatchCenterMsg(isMn ? 'Тоглолтын цаг хадгалагдлаа.' : 'Match schedule saved.');
                        }}
                        className="btn-secondary px-3 py-1.5 rounded-lg disabled:opacity-45 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#ff5500]" />
                        <span>{isMn ? 'Цаг товлох' : 'Schedule'}</span>
                      </button>
                    </div>
                  )}

                {activeMatch.status === 'pending_verification' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    {activeMatch.opponentConfirmedBy ? (
                      <span className="text-[#60d480] font-semibold inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        {isMn ? 'Эсрэг баг оноог баталгаажуулсан' : 'Opponent team confirmed score'}
                      </span>
                    ) : isParticipant ? (
                      <button
                        type="button"
                        disabled={confirmBusy}
                        onClick={async () => {
                          setMatchCenterErr(null);
                          setMatchCenterMsg(null);
                          setConfirmBusy(true);
                          const res = await confirmMatchResult(activeMatch.id);
                          setConfirmBusy(false);
                          if (!res.ok) setMatchCenterErr(res.error ?? 'Could not confirm result.');
                          else setMatchCenterMsg(isMn ? 'Үр дүнг зөвшөөрлөө.' : 'Opponent result confirmed.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#60d480]/12 hover:bg-[#60d480]/20 border border-[#60d480]/40 text-[#60d480] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isMn ? 'Оноо зөвшөөрөх' : 'Confirm Score'}</span>
                      </button>
                    ) : null}
                  </div>
                )}

                {currentUser &&
                  ((activeMatch.status !== 'verified' &&
                    activeMatch.status !== 'cancelled') ||
                    isOwnerAdmin(currentUser)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {activeMatch.status !== 'verified' &&
                        activeMatch.status !== 'cancelled' &&
                        isParticipant &&
                        activeMatch.status !== 'disputed' && (
                          <button
                            type="button"
                            onClick={() => setDisputeOpen((prev) => !prev)}
                            className="btn-danger-soft px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Маргаан үүсгэх' : 'Dispute Match'}</span>
                          </button>
                        )}
                      {activeMatch.status !== 'verified' &&
                        activeMatch.status !== 'cancelled' &&
                        (isStaffMember(currentUser) ? (
                          <button
                            type="button"
                            disabled={cancelBusy}
                            onClick={async () => {
                              setMatchCenterErr(null);
                              setCancelBusy(true);
                              const res = await cancelMatch(activeMatch.id);
                              setCancelBusy(false);
                              if (!res.ok) setMatchCenterErr(res.error ?? 'Could not cancel match.');
                            }}
                            className="btn-danger-soft px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Тоглолт цуцлах (Mod)' : 'Cancel Match (Mod)'}</span>
                          </button>
                        ) : isParticipant && !activeMatch.cancelRequestedBy ? (
                          <button
                            type="button"
                            onClick={() => setCancelRequestOpen((prev) => !prev)}
                            className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold text-[#ffcc00] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Цуцлах хүсэлт илгээх' : 'Request Cancel'}</span>
                          </button>
                        ) : null)}
                      {isOwnerAdmin(currentUser) && (
                        confirmDeleteMatchId === activeMatch.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deleteMatchBusyId === activeMatch.id}
                              onClick={async () => {
                                setMatchCenterErr(null);
                                setDeleteMatchBusyId(activeMatch.id);
                                const res = await deleteMatch(activeMatch.id);
                                setDeleteMatchBusyId(null);
                                setConfirmDeleteMatchId(null);
                                if (!res.ok) {
                                  setMatchCenterErr(
                                    res.error ??
                                      (isMn
                                        ? 'Тоглолтыг устгаж чадсангүй.'
                                        : 'Could not delete match.')
                                  );
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{isMn ? 'Тийм, устгах' : 'Confirm Delete'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMatchId(null)}
                              className="btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {isMn ? 'Болих' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMatchId(activeMatch.id)}
                            className="btn-danger-soft px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isMn ? 'Тоглолт устгах' : 'Delete Match'}</span>
                          </button>
                        )
                      )}
                    </div>
                  )}

                {disputeOpen && (
                  <div className="surface-sunken p-3 border-[#ef4444]/40 space-y-2">
                    <textarea
                      rows={2}
                      value={disputeReasonInput}
                      onChange={(e) => setDisputeReasonInput(e.target.value)}
                      placeholder={
                        isMn
                          ? 'Маргааны шалтгааныг дэлгэрэнгүй бичнэ үү (5+ тэмдэгт)...'
                          : 'Explain dispute reason (wrong score, no-show, proof mismatch)...'
                      }
                      className="input-arena w-full px-2.5 py-2 text-xs placeholder-[#64748b]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={disputeBusy || disputeReasonInput.trim().length < 5}
                        onClick={async () => {
                          setMatchCenterErr(null);
                          setDisputeBusy(true);
                          const res = await disputeMatch(
                            activeMatch.id,
                            disputeReasonInput.trim()
                          );
                          setDisputeBusy(false);
                          if (!res.ok) {
                            setMatchCenterErr(res.error ?? 'Failed to file dispute.');
                          } else {
                            setDisputeOpen(false);
                            setDisputeReasonInput('');
                            setMatchCenterMsg(
                              isMn
                                ? 'Маргааныг модератор руу илгээлээ.'
                                : 'Match flagged as disputed for Moderator review.'
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                      >
                        {isMn ? 'Маргаан илгээх' : 'Submit Dispute'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisputeOpen(false)}
                        className="btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      >
                        {isMn ? 'Болих' : 'Close'}
                      </button>
                    </div>
                  </div>
                )}

                {cancelRequestOpen &&
                  !isStaffMember(currentUser) &&
                  !activeMatch.cancelRequestedBy &&
                  activeMatch.status !== 'verified' &&
                  activeMatch.status !== 'cancelled' && (
                    <div className="p-3.5 rounded-xl bg-[#0b0b0d] border border-[#ffcc00]/40 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#ffcc00] inline-flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5" />
                          {isMn
                            ? 'Модератор руу тоглолт цуцлах хүсэлт илгээх'
                            : 'Send Match Cancel Request to Moderator'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {isMn
                          ? 'Зөвхөн модератор шалгасны дараа тоглолтыг цуцална. Шалтгаанаа товч бичнэ үү.'
                          : 'Matches can only be cancelled by a Moderator. Explain why this match should be cancelled.'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(isMn
                          ? [
                              'Тоглогч AFK / Орж ирсэнгүй',
                              'Өрөөний алдаа / Буруу тохиргоо',
                              'Хоёр баг цуцлахаар тохирсон',
                            ]
                          : [
                              'Player AFK / No-Show',
                              'Lobby bug / Wrong settings',
                              'Mutual team cancellation',
                            ]
                        ).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCancelReasonInput(preset)}
                            className="px-2.5 py-1 rounded-md bg-[#19191d] hover:bg-[#232329] border border-[#2d2d34] text-[11px] text-[#d4d4d8] cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={cancelReasonInput}
                        onChange={(e) => setCancelReasonInput(e.target.value)}
                        placeholder={
                          isMn
                            ? 'Цуцлах шалтгаанаа бичнэ үү (3+ тэмдэгт)...'
                            : 'Explain reason for cancellation (3+ characters)...'
                        }
                        className="input-arena w-full px-2.5 py-2 text-xs placeholder-[#94a3b8]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cancelRequestBusy || cancelReasonInput.trim().length < 3}
                          onClick={async () => {
                            setMatchCenterErr(null);
                            setCancelRequestBusy(true);
                            const res = await requestMatchCancel(
                              activeMatch.id,
                              cancelReasonInput.trim()
                            );
                            setCancelRequestBusy(false);
                            if (!res.ok) {
                              setMatchCenterErr(
                                res.error ??
                                  (isMn
                                    ? 'Цуцлах хүсэлт илгээж чадсангүй.'
                                    : 'Failed to submit cancel request.')
                              );
                            } else {
                              setCancelRequestOpen(false);
                              setCancelReasonInput('');
                              setMatchCenterMsg(
                                isMn
                                  ? 'Цуцлах хүсэлтийг модератор руу илгээлээ.'
                                  : 'Cancel request sent to Moderator queue.'
                              );
                            }
                          }}
                          className="cta-primary px-3.5 py-1.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {isMn ? 'Модератор руу илгээх' : 'Send to Moderator'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelRequestOpen(false)}
                          className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          {isMn ? 'Болих' : 'Close'}
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            </div>

            {activeMatch.status !== 'cancelled' && (
              <form
                onSubmit={(e) => void handleResultSubmit(e)}
                className="p-5 surface-panel space-y-4"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-[#f8fafc]">
                    {isMn ? 'Үр дүн & Зураг модератор руу илгээх' : 'Submit Stats & Proofs to Moderator'}
                  </h3>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5">
                    {isMn
                      ? 'Тоглолт дууссаны дараа сүүлийн Leaderboard (stats) зураг болон Standoff 2 ID зургийг хоёуланг нь оруулаад илгээнэ үү.'
                      : 'Upload both the end-of-match Leaderboard stats photo and your Standoff 2 ID photo for moderator approval.'}
                  </p>
                </div>

                {submitError && <ErrorBanner message={submitError} onDismiss={() => setSubmitError(null)} />}
                {submitFeedback && (
                  <div className="p-3 rounded-lg bg-[#60d480]/10 border border-[#60d480]/35 text-xs text-[#60d480]">
                    {submitFeedback}
                  </div>
                )}

                {activeMatch.status === 'pending_verification' && (
                  <div className="p-3 rounded-lg bg-[#ffcc00]/10 border border-[#ffcc00]/35 text-xs text-amber-200 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#ffcc00] shrink-0" />
                    <span>
                      {isMn
                        ? 'Илгээсэн зургууд модераторын шалгалтад очсон байна. Шалгаж баталгаажуулсны дараа ELO орно.'
                        : 'Proofs sent to Moderator queue. ELO updates once verified.'}
                    </span>
                  </div>
                )}

                {(activeMatch.proofImageUrl || activeMatch.standoffIdImageUrl) &&
                  !proofImageUrl &&
                  !standoffIdImageUrl && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeMatch.proofImageUrl && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-[#94a3b8]">
                            {isMn ? '1. Илгээсэн Leaderboard зураг:' : '1. Submitted Leaderboard:'}
                          </div>
                          <img
                            src={activeMatch.proofImageUrl}
                            alt="Match leaderboard proof"
                            className="w-full max-h-40 object-contain rounded-lg bg-[#0b0b0d] border border-[#26262b]"
                          />
                        </div>
                      )}
                      {activeMatch.standoffIdImageUrl && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-[#94a3b8]">
                            {isMn ? '2. Илгээсэн Standoff 2 ID зураг:' : '2. Submitted Standoff 2 ID:'}
                          </div>
                          <img
                            src={activeMatch.standoffIdImageUrl}
                            alt="Standoff 2 ID proof"
                            className="w-full max-h-40 object-contain rounded-lg bg-[#0b0b0d] border border-[#26262b]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                {activeMatch.status === 'verified' ? (
                  <div className="surface-sunken p-3.5 text-xs text-[#cbd5e1]">
                    {isMn ? 'Баталгаажсан оноо:' : 'Final verified score:'}{' '}
                    <strong className="font-mono-tabular text-[#f8fafc]">
                      {activeMatch.teamAScore} : {activeMatch.teamBScore}
                    </strong>
                    . {isMn ? 'Модератор баталгаажуулж ELO оноо шинэчлэгдлээ.' : 'Verified by Moderator and ELO applied.'}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#94a3b8] mb-1 truncate">
                          {activeMatch.teamAName} {isMn ? 'Оноо' : 'Score'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={scoreA}
                          onChange={(e) => setScoreA(e.target.value)}
                          className="input-arena w-full px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#94a3b8] mb-1 truncate">
                          {activeMatch.teamBName} {isMn ? 'Оноо' : 'Score'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={scoreB}
                          onChange={(e) => setScoreB(e.target.value)}
                          className="input-arena w-full px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                    </div>

                    {/* Dual Screenshot Uploads: 1. Leaderboard + 2. Standoff 2 ID */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Slot 1: End-of-Match Leaderboard / Stats Screenshot */}
                      <div className="surface-sunken space-y-2 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-[#f8fafc]">
                            {isMn ? '1. Сүүлийн Leaderboard зураг' : '1. Leaderboard / Stats Photo'}
                          </label>
                          {proofImageUrl && (
                            <span className="text-[10px] font-bold text-[#60d480]">
                              {isMn ? 'Бэлэн' : 'Ready'}
                            </span>
                          )}
                        </div>
                        <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#131316] hover:bg-[#19191d] border border-dashed border-[#34343d] text-xs font-semibold text-[#f8fafc] cursor-pointer transition-colors">
                          <ImagePlus className="w-4 h-4 text-[#ff5500] shrink-0" />
                          <span className="truncate">
                            {proofUploading
                              ? isMn
                                ? 'Боловсруулж байна...'
                                : 'Processing...'
                              : proofImageUrl
                              ? isMn
                                ? 'Зураг солих'
                                : 'Replace Photo'
                              : isMn
                              ? 'Leaderboard зураг оруулах'
                              : 'Upload Leaderboard'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleProofFileChange(e)}
                            className="hidden"
                          />
                        </label>
                        {proofUploadError && (
                          <div className="text-[11px] text-[#ff2b2b]">{proofUploadError}</div>
                        )}
                        {proofImageUrl && (
                          <div className="relative rounded-lg overflow-hidden border border-[#26262b] bg-[#131316]">
                            <img
                              src={proofImageUrl}
                              alt="End-of-match leaderboard preview"
                              className="w-full h-32 object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => setProofImageUrl('')}
                              className="absolute top-1.5 right-1.5 p-1 rounded bg-black/80 text-white hover:text-[#ff5500] cursor-pointer"
                              aria-label="Remove leaderboard screenshot"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Slot 2: Standoff 2 ID Screenshot */}
                      <div className="surface-sunken space-y-2 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-[#f8fafc]">
                            {isMn ? '2. Standoff 2 ID зураг' : '2. Standoff 2 ID Photo'}
                          </label>
                          {standoffIdImageUrl && (
                            <span className="text-[10px] font-bold text-[#60d480]">
                              {isMn ? 'Бэлэн' : 'Ready'}
                            </span>
                          )}
                        </div>
                        <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#131316] hover:bg-[#19191d] border border-dashed border-[#34343d] text-xs font-semibold text-[#f8fafc] cursor-pointer transition-colors">
                          <ImagePlus className="w-4 h-4 text-[#ff5500] shrink-0" />
                          <span className="truncate">
                            {idUploading
                              ? isMn
                                ? 'Боловсруулж байна...'
                                : 'Processing...'
                              : standoffIdImageUrl
                              ? isMn
                                ? 'ID зураг солих'
                                : 'Replace ID Photo'
                              : isMn
                              ? 'Standoff 2 ID зураг оруулах'
                              : 'Upload Standoff 2 ID'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleStandoffIdFileChange(e)}
                            className="hidden"
                          />
                        </label>
                        {idUploadError && (
                          <div className="text-[11px] text-[#ff2b2b]">{idUploadError}</div>
                        )}
                        {standoffIdImageUrl && (
                          <div className="relative rounded-lg overflow-hidden border border-[#26262b] bg-[#131316]">
                            <img
                              src={standoffIdImageUrl}
                              alt="Standoff 2 ID preview"
                              className="w-full h-32 object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => setStandoffIdImageUrl('')}
                              className="absolute top-1.5 right-1.5 p-1 rounded bg-black/80 text-white hover:text-[#ff5500] cursor-pointer"
                              aria-label="Remove Standoff 2 ID screenshot"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-[#94a3b8] mb-1">
                        {isMn
                          ? 'Нэмэлт тэмдэглэл эсвэл холбоос (заавал биш)'
                          : 'Extra Note / Reference URL (optional)'}
                      </label>
                      <input
                        type="text"
                        value={proofUrl}
                        onChange={(e) => setProofUrl(e.target.value)}
                        placeholder={
                          isMn
                            ? 'Standoff 2 ID эсвэл тоглолтын тайлбар'
                            : 'Optional match note or link'
                        }
                        className="input-arena w-full px-3 py-2 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={proofUploading || idUploading || activeMatch.status === 'draft'}
                      className="cta-primary w-full py-2.5 px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {activeMatch.status === 'draft'
                        ? isMn
                          ? 'Эхлээд ахлагчийн баг сонголтоо дуусгана уу'
                          : 'Complete Captain Draft First'
                        : isMn
                        ? 'Модератор руу илгээх'
                        : 'Send to Moderator for Verification'}
                    </button>
                  </>
                )}
              </form>
            )}
          </section>
        </div>
      </div>
    );
  }

  // 2. CURRENTLY INSIDE A LOBBY
  if (currentLobby && currentUser) {
    const isReadyCheck = currentLobby.status === 'ready_check';
    const mySlot = currentLobby.slots.find((s) => s.playerId === currentUser.id);
    const lobbyChat = currentLobby.chatMessages ?? [];
    const modeInfo = getModeMeta(currentLobby.mode, language);
    const maxPlayers = currentLobby.maxPlayers || modeInfo.maxPlayers;
    const selectedMapLabel =
      !currentLobby.selectedMap || currentLobby.selectedMap === 'veto'
        ? isMn
          ? 'Авто мап хориглолт'
          : 'Auto Map Veto'
        : currentLobby.selectedMap;

    const handleSendLobbyChat = async (e: React.FormEvent) => {
      e.preventDefault();
      setChatError(null);
      const text = lobbyChatInput.trim();
      if (!text) return;
      const res = await sendLobbyChat(currentLobby.id, text);
      if (!res.ok) {
        setChatError(res.error ?? (isMn ? 'Мессеж илгээж чадсангүй.' : 'Failed to send message.'));
      } else {
        setLobbyChatInput('');
      }
    };

    const lobbyMapInfo =
      currentLobby.selectedMap && currentLobby.selectedMap !== 'veto'
        ? STANDOFF_MAPS.find((m) => m.name === currentLobby.selectedMap)
        : undefined;
    const lobbyFillPct = Math.min(100, Math.round((currentLobby.slots.length / maxPlayers) * 100));

    return (
      <div className="space-y-5">
        <div className="surface-panel relative overflow-hidden p-5 sm:p-6">
          <div className="top-accent-line absolute top-0 inset-x-0 h-[2px] z-20" aria-hidden="true" />
          <SafeImage
            src={lobbyMapInfo?.imageUrl ?? ASSETS.heroArena}
            alt={selectedMapLabel}
            fallbackLabel=""
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#131316]/92 to-[#131316]/80 pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8]">
                <span className="font-mono-tabular text-[#ff5500] font-bold">
                  {currentLobby.code}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#f8fafc] font-semibold">{modeInfo.label}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedMapLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-[#f8fafc] font-semibold">
                  {currentLobby.slots.length}/{maxPlayers} {isMn ? 'Тоглогч' : 'Players'}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f8fafc] tracking-tight">
                {currentLobby.name}
              </h2>
              <div className="w-52 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#ff5500] shadow-[0_0_10px_rgba(255,85,0,0.65)] transition-all duration-300"
                  style={{ width: `${lobbyFillPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void leaveLobby(currentLobby.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#19191d] hover:bg-[#2a1315] border border-[#2d2d34] hover:border-[#ef4444]/40 text-xs font-semibold text-[#f8fafc] cursor-pointer self-start sm:self-auto whitespace-nowrap transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isMn ? 'Лоббигоос гарах' : 'Leave Lobby'}</span>
            </button>
          </div>
        </div>

        {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}

        {currentLobby.lastEventMessage && (
          <div
            className={`p-4 rounded-xl border text-xs flex items-start gap-2.5 ${
              currentLobby.kickedUsernames.length > 0
                ? 'bg-[#1f160a] border-[#ffcc00]/35 text-amber-200'
                : 'surface-panel text-[#e2e8f0]'
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-[#ff5500] shrink-0 mt-0.5" />
            <span>{currentLobby.lastEventMessage}</span>
          </div>
        )}

        {isReadyCheck && currentLobby.readyCheckEndsAt && (
          <ReadyCheckTimer
            readyCheckEndsAt={currentLobby.readyCheckEndsAt}
            serverOffsetMs={serverOffsetMs}
            slots={currentLobby.slots}
            maxPlayers={maxPlayers}
            hasAccepted={Boolean(mySlot?.ready)}
            onAccept={() => void acceptLobbyReady(currentLobby.id)}
          />
        )}

        {!isReadyCheck && (
          <section className="p-4 surface-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#94a3b8]">
              {isMn
                ? `Бодит тоглогчид нэгдэхийг хүлээж байна (${currentLobby.slots.length}/${maxPlayers}). Лобби код `
                : `Waiting for real players to join (${currentLobby.slots.length}/${maxPlayers}). Share code `}
              <strong className="font-mono-tabular text-[#f8fafc]">{currentLobby.code}</strong>
              {isMn ? '-г найзууддаа хуваалцаарай.' : ' with your friends to fill the room.'}
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {isOwnerAdmin(currentUser) && currentLobby.slots.length < maxPlayers && (
                <>
                  <button
                    type="button"
                    disabled={botBusyLobbyId === currentLobby.id}
                    onClick={() => void handleAddLobbyBots(currentLobby.id, 1)}
                    className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Bot className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {botBusyLobbyId === currentLobby.id
                        ? isMn
                          ? 'Нэмж байна...'
                          : 'Adding...'
                        : isMn
                        ? '+ Бот нэмэх'
                        : '+ Add Bot'}
                    </span>
                  </button>
                  {maxPlayers - currentLobby.slots.length > 1 && (
                    <button
                      type="button"
                      disabled={botBusyLobbyId === currentLobby.id}
                      onClick={() => void handleAddLobbyBots(currentLobby.id, 'fill')}
                      className="px-3.5 py-2 rounded-lg bg-[#1d1d22] hover:bg-[#26262e] border border-[#ff5500]/45 disabled:opacity-55 text-[#f8fafc] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Bot className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                      <span>
                        {isMn
                          ? `Ботоор дүүргэх (${maxPlayers - currentLobby.slots.length})`
                          : `Fill Bots (${maxPlayers - currentLobby.slots.length})`}
                      </span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentLobby.code).catch(() => {});
                  setCopiedLobbyCode(true);
                  window.setTimeout(() => setCopiedLobbyCode(false), 1800);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#1d1d22] hover:bg-[#26262e] border border-[#2d2d34] text-[#f8fafc] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedLobbyCode ? (
                  <Check className="w-3.5 h-3.5 text-[#60d480]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#ff5500]" />
                )}
                <span>
                  {copiedLobbyCode
                    ? isMn
                      ? 'Хуулсан'
                      : 'Copied Code'
                    : isMn
                    ? 'Код хуулах'
                    : 'Copy Lobby Code'}
                </span>
              </button>
            </div>
          </section>
        )}

        <section
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            maxPlayers <= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-5'
          } gap-3`}
        >
          {Array.from({ length: maxPlayers }).map((_, idx) => {
            const slot = currentLobby.slots[idx];
            if (!slot) {
              return (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-[#0b0b0d] border border-dashed border-[#26262b] flex flex-col justify-between min-h-[112px]"
                >
                  <span className="text-xs font-mono-tabular text-[#94a3b8]">
                    {isMn ? `Байр #${idx + 1}` : `Slot #${idx + 1}`}
                  </span>
                  <span className="text-xs text-[#cbd5e1]">
                    {isMn ? 'Хоосон суудал' : 'Open slot'}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={slot.playerId}
                className={`p-4 rounded-xl border flex flex-col justify-between min-h-[112px] transition-colors ${
                  isReadyCheck && slot.ready
                    ? 'bg-[#0e1f12] border-[#60d480]/50'
                    : isReadyCheck && !slot.ready
                    ? 'bg-[#1f140d] border-[#ff5500]/55'
                    : 'bg-[#131316] border-[#26262b]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarDisplay src={slot.avatarUrl} alt={slot.username} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#f8fafc] truncate flex items-center gap-1.5">
                      <span className="truncate">{slot.username}</span>
                      <RankBadge elo={slot.elo} size="sm" />
                      {slot.playerId === currentLobby.hostId && (
                        <Shield className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                      {slot.elo} ELO
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#222228] mt-2">
                  <span className="text-[#94a3b8] font-mono-tabular flex items-center gap-1.5">
                    <span>#{idx + 1}</span>
                    {slot.playerId.startsWith('bot-') && (
                      <span className="px-1.5 py-0.5 rounded bg-[#ff5500]/15 text-[#ff5500] text-[9px] font-bold">
                        BOT
                      </span>
                    )}
                  </span>
                  {isReadyCheck ? (
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        slot.ready ? 'text-[#60d480]' : 'text-[#ff5500]'
                      }`}
                    >
                      {slot.ready ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{isMn ? 'Бэлэн' : 'Ready'}</span>
                        </>
                      ) : (
                        <span>{isMn ? 'Хүлээж байна...' : 'Waiting...'}</span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[#94a3b8]">{isMn ? 'Холбогдсон' : 'Connected'}</span>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        <TacticalVoiceWidget scopeType="lobby" scopeId={currentLobby.id} />

        <section className="surface-panel overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#222228] flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-[#f8fafc]">
              <MessageSquare className="w-4 h-4 text-[#ff5500]" />
              <span>{t.lobbyChat}</span>
            </div>
            <span className="text-xs font-mono-tabular text-[#94a3b8]">
              {lobbyChat.length} {isMn ? 'мессеж' : 'msgs'}
            </span>
          </div>

          <div className="h-44 overflow-y-auto p-4 space-y-2 bg-[#0b0b0d]">
            {lobbyChat.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#94a3b8]">
                {isMn
                  ? 'Лобби чаат хоосон байна. Багийнхантайгаа энд ярилцана уу.'
                  : 'Lobby chat is empty. Say hello to your teammates.'}
              </div>
            ) : (
              lobbyChat.map((msg) => (
                <div key={msg.id} className="text-xs leading-relaxed">
                  <span className="font-mono-tabular text-[#94a3b8] mr-2">{msg.createdAt}</span>
                  <span className="font-bold text-[#ff5500] mr-1.5">
                    {msg.senderUsername}:
                  </span>
                  <span className="text-[#f8fafc] break-words">{msg.text}</span>
                </div>
              ))
            )}
          </div>

          {chatError && (
            <div className="px-4 py-2 bg-[#ef4444]/10 text-xs text-[#fca5a5] border-t border-[#ef4444]/25">
              {chatError}
            </div>
          )}

          <form
            onSubmit={(e) => void handleSendLobbyChat(e)}
            className="p-3 border-t border-[#222228] flex items-center gap-2 bg-[#131316]"
          >
            <input
              type="text"
              value={lobbyChatInput}
              onChange={(e) => setLobbyChatInput(e.target.value)}
              maxLength={240}
              placeholder={t.chatPlaceholder}
              className="input-arena flex-1 px-3 py-2 text-xs placeholder-[#94a3b8]"
            />
            <button
              type="submit"
              disabled={!lobbyChatInput.trim()}
              className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.sendChat}</span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  // 3. LIVE MATCHMAKING QUEUE, LOBBY BROWSER & 2-STEP CREATE LOBBY WIZARD
  const openLobbies = lobbies.filter((l) => l.status !== 'started');
  const liveMatchesCount = matches.filter((m) =>
    ['draft', 'veto', 'ready', 'scheduled', 'in_progress', 'pending_verification', 'disputed'].includes(
      m.status
    )
  ).length;
  const wizardModeMeta = getModeMeta(lobbyMode, language);
  const queueModeMeta = getModeMeta(queueMode, language);
  const queuedInSelectedMode = queue.filter((q) => q.mode === queueMode).length;
  const elapsedMs = currentQueueEntry ? nowTick + serverOffsetMs - currentQueueEntry.joinedAt : 0;

  const modeChoices: Array<{
    mode: MatchMode;
    icon: React.ReactNode;
    badge: string;
  }> = [
    {
      mode: 'duels_1v1',
      icon: <Crosshair className="w-4 h-4 text-[#ff5500]" />,
      badge: isMn ? '1v1 · 2 тоглогч' : '1v1 · 2 Players',
    },
    {
      mode: 'allies_2v2',
      icon: <Users className="w-4 h-4 text-[#ff5500]" />,
      badge: isMn ? '2v2 · 4 тоглогч' : '2v2 · 4 Players',
    },
    {
      mode: 'competitive_5v5',
      icon: <Swords className="w-4 h-4 text-[#ff5500]" />,
      badge: isMn ? '5v5 · 10 тоглогч' : '5v5 · 10 Players',
    },
    {
      mode: 'tournament_5v5',
      icon: <Trophy className="w-4 h-4 text-[#ff5500]" />,
      badge: isMn ? '5v5 · 10 тоглогч' : '5v5 · 10 Players',
    },
  ];

  const handleJoinQueue = async () => {
    setActionError(null);
    setQueueStatusMsg(null);
    if (!currentUser) {
      setActionError(
        isMn ? 'Тоглолт хайхын тулд эхлээд нэвтэрнэ үү.' : 'Sign in first to enter matchmaking queue.'
      );
      return;
    }
    setQueueBusy(true);
    const res = await joinQueue(queueMode);
    setQueueBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? (isMn ? 'Дараалалд орж чадсангүй.' : 'Could not join queue.'));
      return;
    }
    if (res.matched) {
      setQueueStatusMsg(
        isMn ? 'Тоглогчид бүрэлдлээ! Ready Check эхэллээ.' : 'Match found! Ready Check started.'
      );
    }
  };

  const handleLeaveQueue = async () => {
    setActionError(null);
    setQueueBusy(true);
    const res = await leaveQueue();
    setQueueBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? (isMn ? 'Дарааллаас гарч чадсангүй.' : 'Could not leave queue.'));
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!currentUser) {
      setActionError(
        isMn ? 'Кодоор орохын тулд эхлээд нэвтэрнэ үү.' : 'Sign in first to join a lobby by code.'
      );
      return;
    }
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    setJoinCodeBusy(true);
    const res = await joinLobbyByCode(code);
    setJoinCodeBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? (isMn ? 'Лобби код олдсонгүй.' : 'Lobby code not found.'));
    } else {
      setJoinCodeInput('');
    }
  };

  const handleNextToMaps = () => {
    setActionError(null);
    if (!currentUser) {
      setActionError(
        isMn ? 'Лобби үүсгэхийн тулд эхлээд нэвтэрнэ үү.' : 'Sign in first to create a custom lobby.'
      );
      return;
    }
    setCreateStep(2);
  };

  const handleCreateLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!currentUser) {
      setActionError(
        isMn ? 'Лобби үүсгэхийн тулд эхлээд нэвтэрнэ үү.' : 'Sign in first to create a custom lobby.'
      );
      return;
    }
    const defaultTitle = `${currentUser.username}'s ${wizardModeMeta.short} Lobby`;
    const res = await createLobby({
      name: lobbyName.trim() || defaultTitle,
      mode: lobbyMode,
      selectedMap,
    });
    if (!res.ok) {
      setActionError(res.error ?? (isMn ? 'Лобби үүсгэж чадсангүй.' : 'Could not create lobby.'));
    } else {
      setLobbyName('');
      setCreateStep(1);
    }
  };

  const getQueueModeArt = (mode: MatchMode) => {
    if (mode === 'duels_1v1') return ASSETS.charDuelsT;
    if (mode === 'allies_2v2') return ASSETS.charAlliesCt;
    if (mode === 'tournament_5v5') return ASSETS.charTournamentT;
    return ASSETS.charCompetitiveCt;
  };

  const selectedQueuePct = Math.min(
    100,
    Math.round((queuedInSelectedMode / queueModeMeta.maxPlayers) * 100)
  );

  return (
    <div className="space-y-6">
      {/* SECTION 1: Competitive Arena Hero Banner */}
      <header className="surface-panel relative overflow-hidden min-h-[208px] sm:min-h-[236px] flex items-center justify-center">
        <div className="top-accent-line absolute top-0 inset-x-0 h-[2px] z-30" aria-hidden="true" />
        <div className="arena-grid-bg absolute inset-0 opacity-30 pointer-events-none" aria-hidden="true" />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 52% 72% at 50% 45%, rgba(255, 85, 0, 0.18) 0%, rgba(19, 19, 22, 0) 74%)',
          }}
          aria-hidden="true"
        />

        {/* Left Operator (Counter-Terrorist) */}
        <div
          className="absolute inset-y-0 left-0 w-1/2 sm:w-[270px] lg:w-[330px] pointer-events-none select-none"
          aria-hidden="true"
        >
          <SafeImage
            src={ASSETS.charCompetitiveCt}
            alt="Counter-Terrorist faction operator"
            fallbackLabel=""
            className="w-full h-full object-cover object-top opacity-25 sm:opacity-65 md:opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#131316]/55 to-[#131316]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#131316] via-transparent to-[#131316]/35" />
          <span className="hidden md:inline-block absolute bottom-3.5 left-5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#93c5fd]/85">
            Counter-Terrorist
          </span>
        </div>

        {/* Right Operator (Terrorist) */}
        <div
          className="absolute inset-y-0 right-0 w-1/2 sm:w-[270px] lg:w-[330px] pointer-events-none select-none"
          aria-hidden="true"
        >
          <SafeImage
            src={ASSETS.charTournamentT}
            alt="Terrorist faction operator"
            fallbackLabel=""
            className="w-full h-full object-cover object-top opacity-25 sm:opacity-65 md:opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-transparent via-[#131316]/55 to-[#131316]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#131316] via-transparent to-[#131316]/35" />
          <span className="hidden md:inline-block absolute bottom-3.5 right-5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#ff7b33]/90">
            Terrorist
          </span>
        </div>

        <div
          className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-2xl bg-gradient-to-r from-transparent via-[#131316]/94 to-transparent pointer-events-none z-10"
          aria-hidden="true"
        />

        <div className="relative z-20 px-6 sm:px-10 py-7 sm:py-8 max-w-xl mx-auto text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#ff5500] mb-1.5">
            {isMn ? 'ШУУД ТОГЛОЛТ & LOBBY' : 'COMPETITIVE MATCHMAKING'}
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight leading-[1.1] text-balance">
            {isMn ? 'Матч хайх & Custom Лобби' : 'Live Matchmaking & Custom Lobbies'}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-2 leading-relaxed">
            {isMn
              ? 'Шууд дарааллаар ELO тоглолт олох эсвэл горим ба мапаа сонгоод өөрийн лобби нээнэ үү.'
              : 'Enter the live ELO queue for auto-balanced matches, or host a custom lobby with map pick.'}
          </p>

          <div className="mt-4 pt-3.5 border-t border-white/10 inline-flex flex-wrap items-center justify-center divide-x divide-white/10 text-xs font-mono-tabular text-[#cbd5e1]">
            <span className="px-3.5">
              <strong className="text-[#ff5500]">{queue.length}</strong>{' '}
              {isMn ? 'дараалалд' : 'in queue'}
            </span>
            <span className="px-3.5">
              <strong className="text-white">{openLobbies.length}</strong>{' '}
              {isMn ? 'нээлттэй лобби' : 'open lobbies'}
            </span>
            <span className="px-3.5">
              <strong className="text-white">{liveMatchesCount}</strong>{' '}
              {isMn ? 'шууд тоглолт' : 'live matches'}
            </span>
          </div>
        </div>
      </header>

      {kickedBanner && (
        <ErrorBanner
          title={isMn ? 'Лоббигоос хасагдлаа' : 'Removed from Lobby'}
          message={kickedBanner}
          onDismiss={dismissKickedBanner}
        />
      )}

      {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}

      {queueStatusMsg && (
        <div className="p-4 rounded-xl bg-[#0e1f12] border border-[#60d480]/35 text-xs text-[#60d480]">
          {queueStatusMsg}
        </div>
      )}

      {!currentUser && (
        <div className="surface-panel px-5 py-4 border-[#ff5500]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#f8fafc]">
              {isMn
                ? 'Тоглолт хайх ба лобби үүсгэхийн тулд нэвтэрнэ үү'
                : 'Sign In to Enter Queue or Host Lobbies'}
            </h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              {isMn
                ? 'Standoff 2 матч хайх эсвэл нээлттэй өрөөнд орохын тулд Google бүртгэлээрээ нэвтэрнэ үү.'
                : 'Sign in with Google to enter ranked matchmaking or join custom Standoff 2 lobbies.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('login')}
            className="cta-primary px-5 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            {t.navAuthGuest}
          </button>
        </div>
      )}

      {/* Workspace Tab Switcher: Matchmaking & Lobbies vs Demo VOD Review */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="segmented-shell inline-flex items-center gap-1 self-start">
          <button
            type="button"
            onClick={() => setPlayWorkspaceTab('arena')}
            className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              playWorkspaceTab === 'arena'
                ? 'bg-[#ff5500] text-white'
                : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>{isMn ? 'Шууд дараалал & Лобби' : 'Live Queue & Lobbies'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPlayWorkspaceTab('vod_review')}
            className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              playWorkspaceTab === 'vod_review'
                ? 'bg-[#ff5500] text-white'
                : 'text-[#94a3b8] hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>{isMn ? 'Match Demo VOD Шинжилгээ' : 'Match Demo VOD Review'}</span>
          </button>
        </div>

        {playWorkspaceTab === 'vod_review' && (
          <div className="text-xs text-[#94a3b8] font-mono-tabular">
            {isMn
              ? '2D тактикийн радар · Үеийн ухраалт & тоглогчийн байршил'
              : '2D Tactical Radar · Round Timelines & Player Positioning'}
          </div>
        )}
      </div>

      {playWorkspaceTab === 'vod_review' ? (
        <MatchDemoVodReview
          matches={matches}
          isMn={isMn}
          language={language}
          initialMatchId={vodMatchId}
          onOpenMatchRoom={(matchId) => setActiveMatchById(matchId)}
        />
      ) : (
        <>
      {/* SECTION 2: Dual-Column Play Command Deck (Live Queue Console + Custom Lobby Builder) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Live Queue Console */}
        {(() => {
          const activeDisplayMode = currentQueueEntry ? currentQueueEntry.mode : queueMode;
          const activeDisplayMeta = getModeMeta(activeDisplayMode, language);
          const activeDisplayCount = queue.filter((q) => q.mode === activeDisplayMode).length;
          const activeDisplayPct = Math.min(
            100,
            Math.round((activeDisplayCount / activeDisplayMeta.maxPlayers) * 100)
          );
          const hasAnyQueued = queue.length > 0;
          const isSearching = Boolean(currentQueueEntry);

          const tickerModes: MatchMode[] = [
            'duels_1v1',
            'allies_2v2',
            'competitive_5v5',
            'tournament_5v5',
          ];
          const tickerItems = [
            ...tickerModes.map((m) => {
              const info = getModeMeta(m, language);
              const count = queue.filter((q) => q.mode === m).length;
              return {
                key: m,
                label: info.short,
                value: `${count}/${info.maxPlayers}`,
                active: count > 0,
              };
            }),
            {
              key: 'total',
              label: isMn ? 'Нийт дараалал' : 'Total Queued',
              value: `${queue.length}`,
              active: queue.length > 0,
            },
            {
              key: 'lobbies',
              label: isMn ? 'Нээлттэй лобби' : 'Open Lobbies',
              value: `${openLobbies.length}`,
              active: openLobbies.length > 0,
            },
            {
              key: 'live',
              label: isMn ? 'Шууд тоглолт' : 'Live Matches',
              value: `${liveMatchesCount}`,
              active: liveMatchesCount > 0,
            },
          ];

          return (
            <section
              className={`lg:col-span-5 surface-panel relative overflow-hidden flex flex-col justify-between transition-colors ${
                isSearching
                  ? 'border-[#ff5500]/65 shadow-[0_0_32px_-12px_rgba(255,85,0,0.55)]'
                  : hasAnyQueued
                  ? 'border-[#ff5500]/35'
                  : ''
              }`}
            >
              {(isSearching || hasAnyQueued) && (
                <div
                  className="queue-card-aura absolute inset-0 pointer-events-none rounded-2xl border border-[#ff5500]/30 z-10"
                  aria-hidden="true"
                />
              )}
              <div className="top-accent-line h-[2px] w-full relative z-20" aria-hidden="true" />

              {/* Visual Mode Spotlight Card */}
              <div className="relative h-44 bg-[#09090b] overflow-hidden border-b border-[#242429]">
                <SafeImage
                  src={getQueueModeArt(activeDisplayMode)}
                  alt={activeDisplayMeta.label}
                  fallbackLabel=""
                  className="w-full h-full object-cover object-top opacity-75 transition-all duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111114] via-[#111114]/45 to-transparent pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#09090b]/85 via-transparent to-transparent pointer-events-none" />

                {/* Subtle Tactical Radar Scan Beam */}
                <div
                  className={`pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#ff5500]/20 to-transparent queue-scan-line ${
                    isSearching ? 'opacity-90' : hasAnyQueued ? 'opacity-60' : 'opacity-35'
                  }`}
                  aria-hidden="true"
                />

                <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 z-10">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#ff7b33]">
                    <span className="relative inline-flex items-center justify-center w-3 h-3 shrink-0" aria-hidden="true">
                      <span
                        className={`absolute inset-0 rounded-full ${
                          isSearching ? 'bg-[#ff5500]' : 'bg-[#ff7b33]'
                        } queue-radar-ping`}
                      />
                      {(isSearching || hasAnyQueued) && (
                        <span className="absolute inset-0 rounded-full bg-[#ff5500] queue-radar-ping-delayed" />
                      )}
                      <span
                        className={`relative w-1.5 h-1.5 rounded-full ${
                          isSearching ? 'bg-[#ffcc00]' : 'bg-[#ff5500]'
                        }`}
                      />
                    </span>
                    <Radio className="w-3.5 h-3.5" />
                    <span className="tracking-wide">
                      {isSearching
                        ? isMn
                          ? 'ТОГЛОГЧ ХАЙЖ БАЙНА'
                          : 'SEARCHING LIVE'
                        : isMn
                        ? 'ШУУД ДАРААЛАЛ'
                        : 'LIVE QUEUE'}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-bold text-white bg-[#09090b]/85 px-2.5 py-1 rounded-md border border-[#ff5500]/35 backdrop-blur-sm">
                    <LiveCountTicker
                      value={activeDisplayCount}
                      className={activeDisplayCount > 0 ? 'text-[#ff7b33]' : 'text-white'}
                    />
                    <span className="text-[#64748b]">/</span>
                    <span className="text-[#cbd5e1]">{activeDisplayMeta.maxPlayers}</span>
                  </div>
                </div>

                <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 z-10">
                  <div className="min-w-0">
                    <div className="font-display text-xl font-bold text-white leading-tight truncate">
                      {activeDisplayMeta.label}
                    </div>
                    <p className="text-xs text-[#cbd5e1] mt-0.5 truncate">
                      {activeDisplayMeta.description}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-lg font-bold text-white leading-none">
                      <LiveCountTicker
                        value={queue.length}
                        className={queue.length > 0 ? 'text-[#ff5500]' : 'text-white'}
                      />
                    </div>
                    <div className="text-[10px] text-[#94a3b8] uppercase tracking-wider mt-0.5">
                      {isMn ? 'дараалалд' : 'queued'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Player Count Ticker Strip */}
              <div
                className="relative overflow-hidden border-b border-[#242429] bg-[#0b0b0e] py-2 select-none"
                aria-label={isMn ? 'Шууд дарааллын мэдээлэл' : 'Live queue player count ticker'}
              >
                <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[#0b0b0e] to-transparent z-10" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#0b0b0e] to-transparent z-10" />
                <div className="queue-ticker-track">
                  {[0, 1].map((dup) => (
                    <div
                      key={dup}
                      className="flex items-center gap-4 pr-4 whitespace-nowrap text-[11px] font-mono-tabular"
                      aria-hidden={dup === 1}
                    >
                      {tickerItems.map((item) => (
                        <span key={`${dup}-${item.key}`} className="inline-flex items-center gap-1.5">
                          <span className="text-[#94a3b8]">{item.label}</span>
                          <span className={item.active ? 'text-[#ff7b33] font-bold' : 'text-[#e2e8f0] font-semibold'}>
                            {item.value}
                          </span>
                          <span className="text-[#3f3f4a] pl-2" aria-hidden="true">
                            ·
                          </span>
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-5 relative z-20">
                {currentQueueEntry ? (
                  <div className="space-y-4">
                    <div className="relative overflow-hidden p-4 rounded-xl bg-[#20140d] border border-[#ff5500]/65 space-y-3">
                      <div
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#ff5500]/18 to-transparent queue-scan-line"
                        aria-hidden="true"
                      />
                      <div className="relative flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 text-sm font-bold text-white">
                          <span className="relative inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ff5500]/15 border border-[#ff5500]/40 shrink-0">
                            <span className="absolute inset-0 rounded-full border border-[#ff5500]/70 queue-radar-ping" aria-hidden="true" />
                            <Clock className="relative w-3.5 h-3.5 text-[#ff5500]" />
                          </span>
                          <span>{isMn ? 'Тоглогч хайж байна...' : 'Searching Players...'}</span>
                        </div>
                        <span className="font-mono-tabular text-sm font-bold text-[#ff5500]">
                          {formatElapsed(elapsedMs)}
                        </span>
                      </div>

                      {/* Live Segmented Player Slots */}
                      <div className="relative space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#cbd5e1]">
                          <span>{isMn ? 'Бүрдсэн тоглогчид' : 'Slots Filled'}</span>
                          <span>
                            <LiveCountTicker value={activeDisplayCount} className="text-[#ff7b33] font-bold" />
                            <span className="text-[#64748b]">/{activeDisplayMeta.maxPlayers}</span>
                            <span className="text-[#94a3b8] ml-1.5">({activeDisplayPct}%)</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1" role="progressbar" aria-valuenow={activeDisplayPct} aria-valuemin={0} aria-valuemax={100}>
                          {Array.from({ length: activeDisplayMeta.maxPlayers }).map((_, idx) => {
                            const filled = idx < activeDisplayCount;
                            const isNext = idx === activeDisplayCount;
                            return (
                              <span
                                key={idx}
                                className={`h-2 flex-1 rounded-sm transition-colors duration-200 ${
                                  filled
                                    ? 'bg-[#ff5500] shadow-[0_0_8px_rgba(255,85,0,0.65)]'
                                    : isNext
                                    ? 'bg-[#ff5500]/45 queue-slot-pulse'
                                    : 'bg-[#1a1a21]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <p className="relative text-xs text-[#cbd5e1]">
                        {isMn
                          ? 'Сонгосон горим дүүрмэгц автоматаар Ready Check эхэлнэ.'
                          : 'Match Ready Check launches automatically once all slots fill.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={queueBusy}
                      onClick={() => void handleLeaveQueue()}
                      className="w-full py-3 px-4 rounded-xl bg-[#19191d] hover:bg-[#2a1315] border border-[#2d2d34] hover:border-[#ef4444]/45 text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      {isMn ? 'Хайлт зогсоох' : 'Leave Queue'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                        <span>{isMn ? 'Горим сонгох' : 'Select Queue Mode'}</span>
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                          {hasAnyQueued && (
                            <span className="relative inline-flex w-2 h-2" aria-hidden="true">
                              <span className="absolute inset-0 rounded-full bg-[#ff5500] queue-radar-ping" />
                              <span className="relative w-2 h-2 rounded-full bg-[#ff5500]" />
                            </span>
                          )}
                          <span>
                            {isMn ? 'Нийт: ' : 'Total: '}
                            <LiveCountTicker
                              value={queue.length}
                              className={hasAnyQueued ? 'text-[#ff7b33] font-bold' : 'text-[#e2e8f0] font-semibold'}
                            />
                            {isMn ? ' хүн' : ' queued'}
                          </span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {(['duels_1v1', 'allies_2v2', 'competitive_5v5', 'tournament_5v5'] as MatchMode[]).map(
                          (m) => {
                            const info = getModeMeta(m, language);
                            const count = queue.filter((q) => q.mode === m).length;
                            const active = queueMode === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setQueueMode(m)}
                                className={`px-3 py-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                  active
                                    ? 'bg-[#20140d] border-[#ff5500] text-white'
                                    : 'bg-[#0b0b0d] border-[#26262b] text-[#94a3b8] hover:text-white hover:border-[#383842]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  {count > 0 && (
                                    <span className="relative inline-flex w-1.5 h-1.5 shrink-0" aria-hidden="true">
                                      <span className="absolute inset-0 rounded-full bg-[#ff5500] queue-radar-ping" />
                                      <span className="relative w-1.5 h-1.5 rounded-full bg-[#ff5500]" />
                                    </span>
                                  )}
                                  <span className="text-xs font-bold truncate">{info.short}</span>
                                </span>
                                <span className="text-[11px] font-mono-tabular font-semibold text-[#ff5500] shrink-0">
                                  <LiveCountTicker value={count} />
                                  <span className="text-[#64748b]">/{info.maxPlayers}</span>
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>

                      {/* Segmented Tactical Queue Capacity Slots */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] text-[#94a3b8] font-mono-tabular">
                          <span>{isMn ? 'Дарааллын дүүргэлт' : 'Queue Capacity'}</span>
                          <span>
                            <LiveCountTicker
                              value={queuedInSelectedMode}
                              className={queuedInSelectedMode > 0 ? 'text-[#ff7b33] font-bold' : 'text-[#cbd5e1]'}
                            />
                            <span className="text-[#64748b]">/{queueModeMeta.maxPlayers}</span>
                            <span className="ml-1.5 text-[#cbd5e1]">{selectedQueuePct}%</span>
                          </span>
                        </div>
                        <div
                          className="flex items-center gap-1"
                          role="progressbar"
                          aria-valuenow={selectedQueuePct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          {Array.from({ length: queueModeMeta.maxPlayers }).map((_, idx) => {
                            const filled = idx < queuedInSelectedMode;
                            const isNext = idx === queuedInSelectedMode;
                            return (
                              <span
                                key={idx}
                                className={`h-2 flex-1 rounded-sm transition-colors duration-200 ${
                                  filled
                                    ? 'bg-[#ff5500] shadow-[0_0_8px_rgba(255,85,0,0.65)]'
                                    : isNext && queuedInSelectedMode > 0
                                    ? 'bg-[#ff5500]/45 queue-slot-pulse'
                                    : 'bg-[#17171d]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="relative">
                      {queuedInSelectedMode > 0 && !queueBusy && (
                        <span
                          className="pointer-events-none absolute inset-0 rounded-xl border border-[#ff5500]/75 queue-btn-pulse"
                          aria-hidden="true"
                        />
                      )}
                      <button
                        type="button"
                        disabled={queueBusy}
                        onClick={() => void handleJoinQueue()}
                        className="cta-primary relative w-full py-3 px-4 rounded-xl bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white font-display text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-4 h-4" />
                        <span>{isMn ? 'Тоглолт хайх' : 'Find Match'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          );
        })()}


        {/* Right: 2-Step Custom Lobby Builder */}
        <form
          onSubmit={(e) => void handleCreateLobby(e)}
          className="lg:col-span-7 surface-panel p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#242429]">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#ff5500]">
                {isMn ? 'CUSTOM ЛОББИ ҮҮСГЭХ' : 'CUSTOM ROOM BUILDER'}
              </div>
              <h3 className="font-display text-lg font-bold text-white mt-0.5">
                {createStep === 1
                  ? isMn
                    ? 'Алхам 1 · Тоглох горим ба нэр'
                    : 'Step 1 · Game Mode & Room Title'
                  : isMn
                  ? 'Алхам 2 · Мап сонгох'
                  : 'Step 2 · Choose Lobby Map'}
              </h3>
            </div>

            <div className="segmented-shell inline-flex items-center gap-1 text-xs font-semibold shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setCreateStep(1)}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  createStep === 1
                    ? 'bg-[#ff5500] text-white font-bold'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {isMn ? '1. Горим' : '1. Mode'}
              </button>
              <button
                type="button"
                onClick={() => setCreateStep(2)}
                className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  createStep === 2
                    ? 'bg-[#ff5500] text-white font-bold'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                {isMn ? '2. Мап' : '2. Map'}
              </button>
            </div>
          </div>

          {createStep === 1 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {modeChoices.map((choice) => {
                  const meta = getModeMeta(choice.mode, language);
                  const active = lobbyMode === choice.mode;
                  return (
                    <button
                      key={choice.mode}
                      type="button"
                      onClick={() => setLobbyMode(choice.mode)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-[#20140d] border-[#ff5500] ring-1 ring-[#ff5500]/50'
                          : 'bg-[#0b0b0d] border-[#242429] hover:border-[#3a3a44] hover:bg-[#131317]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#16161b] border border-[#26262e] flex items-center justify-center shrink-0">
                            {choice.icon}
                          </span>
                          <span className="font-display text-sm font-bold text-white truncate">
                            {meta.label}
                          </span>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#ff5500] shrink-0" />}
                      </div>
                      <p className="text-xs text-[#94a3b8] leading-relaxed">{meta.description}</p>
                      <div className="text-[11px] font-mono-tabular font-semibold text-[#ff7b33]">
                        {choice.badge}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
                <div className="sm:col-span-8">
                  <label htmlFor="lobby-name" className="block text-xs font-semibold text-[#cbd5e1] mb-1.5">
                    {isMn ? 'Лоббины нэр' : 'Lobby Title'}
                  </label>
                  <input
                    id="lobby-name"
                    type="text"
                    value={lobbyName}
                    onChange={(e) => setLobbyName(e.target.value)}
                    placeholder={
                      currentUser
                        ? `${currentUser.username}'s ${wizardModeMeta.short} Lobby`
                        : `Ulaanbaatar ${wizardModeMeta.short}`
                    }
                    className="input-arena w-full px-3.5 py-2.5 text-sm placeholder-[#64748b]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <button
                    type="button"
                    onClick={handleNextToMaps}
                    className="cta-primary w-full py-2.5 px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white font-display text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>{isMn ? 'Мап сонгох' : 'Choose Map'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="surface-sunken px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a3b8]">
                <div className="flex items-center gap-2 font-mono-tabular">
                  <span className="font-bold text-[#ff5500]">{wizardModeMeta.label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-white">
                    {wizardModeMeta.maxPlayers} {isMn ? 'Тоглогч' : 'Players'}
                  </span>
                </div>
                <span className="text-white font-semibold">
                  {selectedMap === 'veto'
                    ? isMn
                      ? 'Авто мап хориглолт'
                      : 'Auto Map Veto'
                    : selectedMap}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedMap('veto')}
                  className={`rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between p-3 min-h-[112px] ${
                    selectedMap === 'veto'
                      ? 'bg-[#20140d] border-[#ff5500] ring-1 ring-[#ff5500]'
                      : 'bg-[#0b0b0d] border-[#26262b] hover:border-[#3d3d46]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Shuffle className="w-4 h-4 text-[#ff5500]" />
                    {selectedMap === 'veto' && <Check className="w-3.5 h-3.5 text-[#ff5500]" />}
                  </div>
                  <div>
                    <div className="font-display text-xs font-bold text-white">
                      {isMn ? 'Авто Veto' : 'Auto Veto'}
                    </div>
                    <div className="text-[11px] text-[#94a3b8] mt-0.5">
                      {isMn ? '7 мапаас хасах' : 'Ban from 7 maps'}
                    </div>
                  </div>
                </button>

                {STANDOFF_MAPS.map((m) => {
                  const isSelected = selectedMap === m.name;
                  return (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => setSelectedMap(m.name)}
                      className={`group relative rounded-xl overflow-hidden border text-left transition-colors cursor-pointer min-h-[112px] ${
                        isSelected
                          ? 'border-[#ff5500] ring-1 ring-[#ff5500]'
                          : 'border-[#26262b] hover:border-[#ff5500]/70'
                      }`}
                    >
                      <SafeImage
                        src={m.imageUrl}
                        alt={m.name}
                        fallbackLabel={m.name}
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/15" />
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#ff5500] text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3" />
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2.5 right-2.5">
                        <div className="font-display text-xs font-bold text-white flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#ff5500] shrink-0" />
                          <span className="truncate">{m.name}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#242429]">
                <button
                  type="button"
                  onClick={() => setCreateStep(1)}
                  className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Буцах' : 'Back'}</span>
                </button>

                <button
                  type="submit"
                  className="cta-primary px-5 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white font-display text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isMn
                      ? `${wizardModeMeta.short} Лобби үүсгэх`
                      : `Create ${wizardModeMeta.short} Lobby`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* SECTION 3: Open Lobbies Browser */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#f8fafc]">
              {t.openLobbiesTitle} ({openLobbies.length})
            </h3>
            <span className="text-xs text-[#94a3b8]">
              {isMn ? 'Шууд шинэчлэгдэнэ · Кодоор эсвэл жагсаалтаас орно уу' : 'Live sync · Join by room code or open card'}
            </span>
          </div>

          <form onSubmit={(e) => void handleJoinByCode(e)} className="flex items-center gap-2">
            <div className="relative">
              <Hash className="w-3.5 h-3.5 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="SF-XXXX"
                maxLength={12}
                aria-label="Join lobby by code"
                className="input-arena w-36 pl-8 pr-2.5 py-2 text-xs font-mono-tabular uppercase placeholder-[#64748b]"
              />
            </div>
            <button
              type="submit"
              disabled={joinCodeBusy || !joinCodeInput.trim()}
              className="btn-secondary px-3.5 py-2 rounded-lg hover:bg-[#ff5500] hover:border-[#ff5500] disabled:opacity-45 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Кодоор орох' : 'Join Code'}
            </button>
          </form>
        </div>

        {openLobbies.length === 0 ? (
          <div className="surface-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#18181d] border border-[#26262e] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-[#ff5500]" />
              </div>
              <div>
                <div className="font-display text-sm font-bold text-white">
                  {isMn ? 'Одоогоор нээлттэй лобби алга' : 'No Open Lobbies Right Now'}
                </div>
                <div className="text-xs text-[#94a3b8] mt-0.5">
                  {isMn
                    ? 'Дээрх хэсгээс Шууд хайлт эхлүүлэх эсвэл 1x1 / 2v2 / 5v5 лобби нээнэ үү.'
                    : 'Start Live Matchmaking above or create an Allies 2v2 / 5v5 custom room.'}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={queueBusy}
              onClick={() => void handleJoinQueue()}
              className="cta-primary px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isMn ? 'Шууд хайх' : 'Quick Queue'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {openLobbies.map((lobby) => {
              const lobbyModeMeta = getModeMeta(lobby.mode, language);
              const maxP = lobby.maxPlayers || lobbyModeMeta.maxPlayers;
              const mapData =
                lobby.selectedMap && lobby.selectedMap !== 'veto'
                  ? STANDOFF_MAPS.find((m) => m.name === lobby.selectedMap)
                  : undefined;

              return (
                <div
                  key={lobby.id}
                  className="p-5 surface-panel surface-panel-hover space-y-3"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {mapData ? (
                        <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#26262b] shrink-0 bg-[#0b0b0d]">
                          <SafeImage
                            src={mapData.imageUrl}
                            alt={mapData.name}
                            fallbackLabel={mapData.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-12 rounded-lg border border-[#26262b] shrink-0 bg-[#0b0b0d] flex items-center justify-center">
                          <Shuffle className="w-4 h-4 text-[#ff5500]" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#94a3b8] mb-0.5">
                          <span className="font-mono-tabular text-[#ff5500] font-bold">
                            {lobby.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#f8fafc] font-semibold">
                            {lobbyModeMeta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {mapData ? mapData.name : isMn ? 'Мап Veto' : 'Map Veto'}
                          </span>
                        </div>
                        <div className="font-display text-base font-bold text-[#f8fafc] truncate">
                          {lobby.name}
                        </div>
                        <div className="text-xs text-[#94a3b8] mt-0.5 flex items-center gap-2 font-mono-tabular">
                          <Users className="w-3.5 h-3.5 text-[#ff5500]" />
                          <span className="text-[#f8fafc] font-semibold">
                            {lobby.slots.length}/{maxP} {isMn ? 'Тоглогч' : 'Players'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {isMn ? 'Хост:' : 'Host:'} {lobby.hostUsername}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isOwnerAdmin(currentUser) &&
                        lobby.status === 'waiting' &&
                        lobby.slots.length < maxP && (
                          <button
                            type="button"
                            disabled={botBusyLobbyId === lobby.id}
                            onClick={() => void handleAddLobbyBots(lobby.id, 1)}
                            className="px-3 py-2.5 rounded-lg bg-[#1d1d22] hover:bg-[#26262e] border border-[#ff5500]/45 disabled:opacity-55 text-[#f8fafc] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Bot className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                            <span>{isMn ? '+ Бот' : '+ Bot'}</span>
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={lobby.status !== 'waiting' || lobby.slots.length >= maxP}
                        onClick={async () => {
                          const res = await joinLobby(lobby.id);
                          if (!res.ok) setActionError(res.error ?? 'Could not join lobby.');
                        }}
                        className="cta-primary px-4 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:bg-[#1d1d22] disabled:text-[#94a3b8] disabled:shadow-none text-white text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {lobby.status === 'ready_check'
                          ? isMn
                            ? 'Бэлэн шалгалт'
                            : 'Ready Check'
                          : isMn
                          ? 'Лоббид орох'
                          : 'Join Lobby'}
                      </button>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-[#0b0b0d] overflow-hidden border border-[#222228]">
                    <div
                      className="h-full bg-[#ff5500] transition-all duration-200"
                      style={{ width: `${Math.min(100, (lobby.slots.length / maxP) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 4: Match Center */}
      <section className="space-y-3.5 pt-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#f8fafc]">
              {isMn ? 'Тоглолтын Төв' : 'Match Center'} ({matches.length})
            </h3>
            <p className="text-xs text-[#94a3b8]">
              {isMn
                ? 'Товлосон, явагдаж буй, шалгагдаж буй болон дууссан custom тоглолтууд'
                : 'Scheduled, live, disputed, and verified custom-room matches'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="segmented-shell flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: isMn ? 'Бүгд' : 'All', count: matches.length },
                  {
                    id: 'active',
                    label: isMn ? 'Шууд' : 'Live',
                    count: matches.filter((m) =>
                      ['draft', 'veto', 'ready', 'in_progress'].includes(m.status)
                    ).length,
                  },
                  {
                    id: 'scheduled',
                    label: isMn ? 'Товлосон' : 'Scheduled',
                    count: matches.filter((m) => m.status === 'scheduled').length,
                  },
                  {
                    id: 'pending_verification',
                    label: isMn ? 'Хүлээгдэж буй' : 'Awaiting',
                    count: matches.filter((m) => m.status === 'pending_verification').length,
                  },
                  {
                    id: 'disputed',
                    label: isMn ? 'Маргаан' : 'Disputed',
                    count: matches.filter((m) => m.status === 'disputed').length,
                  },
                  {
                    id: 'verified',
                    label: isMn ? 'Дууссан' : 'Completed',
                    count: matches.filter((m) => m.status === 'verified').length,
                  },
                  {
                    id: 'cancelled',
                    label: isMn ? 'Цуцалсан' : 'Cancelled',
                    count: matches.filter((m) => m.status === 'cancelled').length,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setMatchCenterFilter(f.id);
                    setConfirmClearMatches(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                    matchCenterFilter === f.id
                      ? 'bg-[#ff5500] text-white'
                      : 'text-[#94a3b8] hover:text-[#f8fafc]'
                  }`}
                >
                  <span>{f.label}</span>
                  {f.count > 0 && (
                    <span
                      className={`text-[10px] font-mono-tabular ${
                        matchCenterFilter === f.id ? 'text-white/90' : 'text-[#94a3b8]'
                      }`}
                    >
                      {f.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {isOwnerAdmin(currentUser) && matches.length > 0 && (
              confirmClearMatches ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearMatchesBusy}
                    onClick={async () => {
                      setActionError(null);
                      setClearMatchesBusy(true);
                      const res = await clearMatches(matchCenterFilter);
                      setClearMatchesBusy(false);
                      setConfirmClearMatches(false);
                      if (!res.ok) {
                        setActionError(
                          res.error ?? (isMn ? 'Тоглолтуудыг устгаж чадсангүй.' : 'Could not clear matches.')
                        );
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{isMn ? 'Тийм, бүгдийг устгах' : 'Confirm Clear'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMatches(false)}
                    className="px-2.5 py-2 rounded-lg bg-[#1d1d22] border border-[#2d2d34] text-xs font-semibold text-[#e2e8f0] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isMn ? 'Болих' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearMatches(true)}
                  className="px-3 py-2 rounded-lg bg-[#1a0f12] hover:bg-[#2a1216] border border-[#ef4444]/40 text-xs font-bold text-[#fca5a5] hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isMn ? 'Бүгдийг устгах' : 'Clear Matches'}</span>
                </button>
              )
            )}
          </div>
        </div>

        {(() => {
          const filteredMatches = matches.filter((m) => {
            if (matchCenterFilter === 'all') return true;
            if (matchCenterFilter === 'active') {
              return ['draft', 'veto', 'ready', 'in_progress'].includes(m.status);
            }
            return m.status === matchCenterFilter;
          });
          if (filteredMatches.length === 0) {
            return (
              <EmptyState
                title={isMn ? 'Тоглолт олдсонгүй' : 'No Matches in This Status'}
                description={
                  isMn
                    ? 'Сонгосон шүүлтүүрт тохирох тоглолт алга.'
                    : 'No competitive matches currently match the selected filter.'
                }
              />
            );
          }
          return (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredMatches.slice(0, 20).map((m) => {
                const mvpName = m.mvpPlayerId
                  ? players.find((p) => p.id === m.mvpPlayerId)?.username
                  : null;
                const mapInfo = m.mapName ? STANDOFF_MAPS.find((mp) => mp.name === m.mapName) : null;
                const statusBadgeStyle =
                  m.status === 'verified'
                    ? 'bg-[#22c55e]/12 border-[#22c55e]/35 text-[#86efac]'
                    : m.status === 'disputed'
                    ? 'bg-[#ef4444]/15 border-[#ef4444]/35 text-[#fca5a5]'
                    : m.status === 'cancelled'
                    ? 'bg-[#19191d] border-[#26262b] text-[#94a3b8]'
                    : m.status === 'pending_verification'
                    ? 'bg-[#ffcc00]/12 border-[#ffcc00]/35 text-[#fde68a]'
                    : 'bg-[#ff5500]/12 border-[#ff5500]/35 text-[#ff8a4c]';
                return (
                  <div
                    key={m.id}
                    className="p-4 surface-panel surface-panel-hover flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {mapInfo && (
                          <div className="hidden sm:block w-14 h-14 rounded-lg overflow-hidden border border-[#26262b] shrink-0 bg-[#0b0b0d]">
                            <SafeImage
                              src={mapInfo.imageUrl}
                              alt={mapInfo.name}
                              fallbackLabel={mapInfo.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#94a3b8] mb-1.5">
                            <span className="font-mono-tabular text-[#ff5500] font-bold">
                              {m.matchCode}
                            </span>
                            <span>·</span>
                            <span>{getModeMeta(m.mode, language).label}</span>
                            <span>·</span>
                            <span className="text-[#f8fafc] font-semibold">
                              {m.mapName ?? 'TBD'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${statusBadgeStyle}`}
                            >
                              {isMn
                                ? m.status === 'pending_verification'
                                  ? 'Шалгагдаж буй'
                                  : m.status === 'scheduled'
                                  ? 'Товлосон'
                                  : m.status === 'verified'
                                  ? 'Баталгаажсан'
                                  : m.status === 'cancelled'
                                  ? 'Цуцалсан'
                                  : m.status === 'disputed'
                                  ? 'Маргаантай'
                                  : m.status === 'in_progress'
                                  ? 'Явагдаж байна'
                                  : m.status === 'veto'
                                  ? 'Мап хориглолт'
                                  : m.status === 'draft'
                                  ? 'Баг сонголт'
                                  : 'Бэлэн'
                                : m.status === 'pending_verification'
                                ? 'Awaiting'
                                : m.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-[#f8fafc]">
                            <span className="truncate">{m.teamAName}</span>
                            <span className="px-2.5 py-0.5 rounded-md bg-[#0b0b0d] border border-[#26262b] font-mono-tabular text-xs text-[#ff5500]">
                              {m.teamAScore ?? '-'} : {m.teamBScore ?? '-'}
                            </span>
                            <span className="truncate">{m.teamBName}</span>
                          </div>
                          <div className="text-[11px] text-[#94a3b8] mt-1.5 flex flex-wrap items-center gap-2 font-mono-tabular">
                            <span>
                              {m.players.length} {isMn ? 'тоглогч' : 'Players'}
                            </span>
                            {m.scheduledAt && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 text-[#f8fafc]">
                                  <Calendar className="w-3 h-3 text-[#ff5500]" />
                                  {m.scheduledAt.replace('T', ' ')}
                                </span>
                              </>
                            )}
                            {mvpName && (
                              <>
                                <span>·</span>
                                <span className="text-[#ffcc00]">MVP: {mvpName}</span>
                              </>
                            )}
                            {m.status !== 'verified' &&
                              m.status !== 'cancelled' &&
                              m.cancelRequestedBy && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#ffcc00] font-bold">
                                    {isMn ? 'Цуцлах хүсэлт (Mod)' : 'Cancel Req (Mod)'}
                                  </span>
                                </>
                              )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
                        {m.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => openMatchVodReview(m.id)}
                            className="px-3 py-2 rounded-lg bg-[#20140d] hover:bg-[#ff5500] border border-[#ff5500]/45 hover:border-[#ff5500] text-xs font-bold text-[#ff7b33] hover:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                            title={isMn ? 'Тоглолтын Demo VOD үзэх' : 'Watch Match Demo VOD'}
                          >
                            <Film className="w-3.5 h-3.5 shrink-0" />
                            <span>VOD</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveMatchById(m.id)}
                          className="px-3 py-2 rounded-lg bg-[#1d1d22] hover:bg-[#ff5500] border border-[#2d2d34] hover:border-[#ff5500] text-xs font-bold text-[#f8fafc] hover:text-white cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                        >
                          {isMn ? 'Дэлгэрэнгүй' : 'Open Match'}
                        </button>
                        {isOwnerAdmin(currentUser) && (
                          confirmDeleteMatchId === m.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deleteMatchBusyId === m.id}
                                onClick={async () => {
                                  setActionError(null);
                                  setDeleteMatchBusyId(m.id);
                                  const res = await deleteMatch(m.id);
                                  setDeleteMatchBusyId(null);
                                  setConfirmDeleteMatchId(null);
                                  if (!res.ok) {
                                    setActionError(
                                      res.error ??
                                        (isMn
                                          ? 'Тоглолтыг устгаж чадсангүй.'
                                          : 'Could not delete match.')
                                    );
                                  }
                                }}
                                className="px-2.5 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] disabled:opacity-55 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {isMn ? 'Устгах' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMatchId(null)}
                                className="btn-secondary px-2 py-2 rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {isMn ? 'Болих' : 'No'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={isMn ? `${m.matchCode} устгах` : `Delete ${m.matchCode}`}
                              onClick={() => setConfirmDeleteMatchId(m.id)}
                              className="px-2.5 py-2 rounded-lg bg-[#1a0f0f] hover:bg-[#ef4444] border border-[#ef4444]/35 text-xs font-bold text-[#fca5a5] hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{isMn ? 'Устгах' : 'Delete'}</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </section>
        </>
      )}
    </div>
  );
};
