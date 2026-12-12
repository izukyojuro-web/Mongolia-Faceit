import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Eye,
  Flag,
  Lock,
  MessageSquareOff,
  MessageSquareWarning,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Swords,
  UserCheck,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AiModerationLog,
  AiModeratorConfig,
  AiModeratorSensitivity,
  AiPlayerRiskAudit,
  PlayerProfile,
  getKdRatio,
  getWinRate,
  isStaffMember,
} from '../../types/platform';

interface AiModeratorTabProps {
  isAdmin: boolean;
  isMn: boolean;
  config: AiModeratorConfig | null;
  logs: AiModerationLog[];
  players: PlayerProfile[];
  pendingUnscannedCount: number;
  setAdminError: (msg: string | null) => void;
  setAdminSuccess: (msg: string | null) => void;
  updateConfig: (
    updates: Partial<AiModeratorConfig>
  ) => Promise<{ ok: boolean; error?: string; config?: AiModeratorConfig }>;
  scanText: (text: string) => Promise<{
    ok: boolean;
    error?: string;
    result?: {
      decision: 'allow' | 'warn' | 'block' | 'auto_mute';
      severity: 'low' | 'medium' | 'high' | 'critical';
      confidence: number;
      category: string;
      reasonMn: string;
      reasonEn: string;
      model: string;
    };
  }>;
  runSweep: () => Promise<{
    ok: boolean;
    error?: string;
    scannedReports?: number;
    scannedMatches?: number;
  }>;
  resolveLog: (
    logId: string,
    action: 'ban_player' | 'dismiss'
  ) => Promise<{ ok: boolean; error?: string }>;
  analyzePlayer: (
    playerId: string
  ) => Promise<{ ok: boolean; error?: string; audit?: AiPlayerRiskAudit }>;
  performPlayerAction: (
    playerId: string,
    action: 'unmute' | 'mute' | 'reset_trust',
    durationMinutes?: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onInspectPlayer: (playerId: string) => void;
}

type SubView = 'live' | 'profiler' | 'policy';

const DEFAULT_CONFIG: AiModeratorConfig = {
  enabled: true,
  autoModerateChat: true,
  autoTriageReports: true,
  autoInspectDisputes: true,
  autoEnforceActions: false,
  autoMuteOnRepeat: true,
  muteDurationMinutes: 30,
  confidenceThreshold: 85,
  strikeBanThreshold: 3,
  sensitivity: 'balanced',
  blockedKeywords: [],
  customRulesPrompt: '',
};

const DECISION_COLOR: Record<string, string> = {
  allow: 'text-[#60d480]',
  dismiss: 'text-[#60d480]',
  approve_score: 'text-[#60d480]',
  none: 'text-[#60d480]',
  warn: 'text-[#ffcc00]',
  warn_player: 'text-[#ffcc00]',
  monitor: 'text-[#ffcc00]',
  needs_human_review: 'text-[#ffcc00]',
  escalate_staff: 'text-[#FF5500]',
  flag_dispute: 'text-[#FF5500]',
  mute_chat: 'text-[#FF5500]',
  block: 'text-[#ff8a8a]',
  auto_mute: 'text-[#ff4d4d]',
  suspend_player: 'text-[#ff4d4d]',
  suspend_review: 'text-[#ff4d4d]',
  cancel_match: 'text-[#ff4d4d]',
  error: 'text-[#94a3b8]',
};

const SEVERITY_COLOR: Record<AiModerationLog['severity'], string> = {
  low: 'text-[#94a3b8]',
  medium: 'text-[#ffcc00]',
  high: 'text-[#FF5500]',
  critical: 'text-[#ff4d4d]',
};

const RISK_COLORS: Record<AiPlayerRiskAudit['riskLevel'], string> = {
  trusted: 'text-[#60d480]',
  watch: 'text-[#ffcc00]',
  elevated: 'text-[#FF5500]',
  critical: 'text-[#ff4d4d]',
};

function getTrustColor(score: number): string {
  if (score >= 85) return '#60d480';
  if (score >= 60) return '#ffcc00';
  if (score >= 35) return '#FF5500';
  return '#ef4444';
}

function getMuteMinutesRemaining(aiMutedUntil?: string | null): number {
  if (!aiMutedUntil) return 0;
  const end = Date.parse(aiMutedUntil);
  if (!Number.isFinite(end) || end <= Date.now()) return 0;
  return Math.max(1, Math.ceil((end - Date.now()) / 60_000));
}

export const AiModeratorTab: React.FC<AiModeratorTabProps> = ({
  isAdmin,
  isMn,
  config,
  logs,
  players,
  pendingUnscannedCount,
  setAdminError,
  setAdminSuccess,
  updateConfig,
  scanText,
  runSweep,
  resolveLog,
  analyzePlayer,
  performPlayerAction,
  onInspectPlayer,
}) => {
  const effectiveConfig = {
    ...DEFAULT_CONFIG,
    ...(config ?? {}),
    blockedKeywords: Array.isArray(config?.blockedKeywords) ? config.blockedKeywords : [],
  };

  const [subView, setSubView] = useState<SubView>('live');
  const [draft, setDraft] = useState<AiModeratorConfig>(effectiveConfig);
  const [keywordInput, setKeywordInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const [sandboxText, setSandboxText] = useState('');
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<{
    decision: string;
    severity: string;
    confidence: number;
    category: string;
    reasonMn: string;
    reasonEn: string;
    model: string;
  } | null>(null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);

  const [sweepBusy, setSweepBusy] = useState(false);
  const [logFilter, setLogFilter] = useState<
    'all' | 'flagged' | 'report' | 'match' | 'player_audit' | 'error'
  >('all');
  const [resolvingLogId, setResolvingLogId] = useState<string | null>(null);

  // Player Conduct Profiler & Watchlist controls
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerAuditBusyId, setPlayerAuditBusyId] = useState<string | null>(null);
  const [playerActionBusyId, setPlayerActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (config) {
      setDraft({
        ...DEFAULT_CONFIG,
        ...config,
        blockedKeywords: Array.isArray(config.blockedKeywords) ? config.blockedKeywords : [],
      });
    }
  }, [config]);

  const nonBotPlayers = players.filter((p) => !p.id.startsWith('bot-'));

  useEffect(() => {
    if (!selectedPlayerId && nonBotPlayers.length > 0) {
      const candidate =
        nonBotPlayers.find(
          (p) =>
            getMuteMinutesRemaining(p.aiMutedUntil) > 0 ||
            (p.moderationStrikes ?? 0) > 0 ||
            (p.trustScore ?? 100) < 90
        ) ?? nonBotPlayers[0];
      setSelectedPlayerId(candidate.id);
    }
  }, [nonBotPlayers.length, selectedPlayerId]);

  const flaggedDecisions = new Set([
    'warn',
    'block',
    'auto_mute',
    'warn_player',
    'suspend_player',
    'escalate_staff',
    'flag_dispute',
    'cancel_match',
    'mute_chat',
    'suspend_review',
  ]);

  const totalScans = logs.length;
  const flaggedCount = logs.filter(
    (l) => l.status === 'completed' && flaggedDecisions.has(l.decision)
  ).length;
  const autoExecutedCount = logs.filter((l) => l.autoExecuted).length;
  const completedLogs = logs.filter((l) => l.status === 'completed' && l.confidence > 0);
  const avgConfidence =
    completedLogs.length > 0
      ? Math.round(
          completedLogs.reduce((acc, item) => acc + item.confidence, 0) / completedLogs.length
        )
      : 0;
  const unreviewedFlaggedCount = logs.filter(
    (l) => l.status === 'completed' && flaggedDecisions.has(l.decision) && !l.reviewedByStaff
  ).length;

  // Playerbase Trust & Mute Metrics
  const activeMutedPlayers = nonBotPlayers.filter(
    (p) => getMuteMinutesRemaining(p.aiMutedUntil) > 0
  );
  const watchlistPlayers = nonBotPlayers
    .filter(
      (p) =>
        getMuteMinutesRemaining(p.aiMutedUntil) > 0 ||
        (p.moderationStrikes ?? 0) > 0 ||
        (p.trustScore ?? 100) < 90 ||
        p.aiRiskAudit?.riskLevel === 'elevated' ||
        p.aiRiskAudit?.riskLevel === 'critical'
    )
    .sort((a, b) => (a.trustScore ?? 100) - (b.trustScore ?? 100));

  const avgTrustScore =
    nonBotPlayers.length > 0
      ? Math.round(
          nonBotPlayers.reduce((sum, p) => sum + (p.trustScore ?? 100), 0) / nonBotPlayers.length
        )
      : 100;

  // Category Breakdown Telemetry
  const categoryStats = [
    {
      id: 'toxicity',
      label: isMn ? 'Хараал & Доромжлол' : 'Toxicity / Abuse',
      color: '#ef4444',
      count: logs.filter(
        (l) =>
          l.status === 'completed' &&
          (l.category === 'toxicity' || l.category === 'harassment' || l.category === 'hate_speech')
      ).length,
    },
    {
      id: 'integrity',
      label: isMn ? 'Залилан & Тоглолт зарах' : 'Scam / Match-Fix / Cheats',
      color: '#FF5500',
      count: logs.filter(
        (l) =>
          l.status === 'completed' &&
          (l.category === 'spam_scam' ||
            l.category === 'match_fixing' ||
            l.category === 'cheating_promo' ||
            l.category === 'match_dispute' ||
            l.category === 'scoreboard_audit')
      ).length,
    },
    {
      id: 'reports',
      label: isMn ? 'Гомдол & Эрсдэлийн аудит' : 'Reports & Player Audits',
      color: '#ffcc00',
      count: logs.filter(
        (l) =>
          l.status === 'completed' && (l.targetType === 'report' || l.targetType === 'player_audit')
      ).length,
    },
    {
      id: 'clean',
      label: isMn ? 'Цэвэр / Зөрчилгүй' : 'Clean / Approved',
      color: '#60d480',
      count: logs.filter(
        (l) =>
          l.status === 'completed' &&
          (l.decision === 'allow' || l.decision === 'approve_score' || l.decision === 'none')
      ).length,
    },
  ];
  const categoryTotal = categoryStats.reduce((sum, c) => sum + c.count, 0);

  const filteredLogs = logs
    .filter((l) => {
      if (logFilter === 'flagged') {
        return l.status === 'completed' && flaggedDecisions.has(l.decision);
      }
      if (logFilter === 'report') return l.targetType === 'report';
      if (logFilter === 'match') return l.targetType === 'match';
      if (logFilter === 'player_audit') return l.targetType === 'player_audit';
      if (logFilter === 'error') return l.status === 'error';
      return true;
    })
    .slice(0, 60);

  const filteredProfilerPlayers = nonBotPlayers.filter((p) => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.username.toLowerCase().includes(q) ||
      p.standoffId.includes(playerSearch.trim()) ||
      (p.mongolFaceitId ?? '').toLowerCase().includes(q)
    );
  });
  const selectedPlayer =
    nonBotPlayers.find((p) => p.id === selectedPlayerId) ?? filteredProfilerPlayers[0] ?? null;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setAdminError(null);
    setAdminSuccess(null);
    setSavingConfig(true);
    const res = await updateConfig(draft);
    setSavingConfig(false);
    if (!res.ok) {
      setAdminError(res.error ?? 'Failed to save AI Moderator policy.');
    } else {
      setAdminSuccess(
        isMn
          ? 'Auto AI Модераторын бодлого ба түлхүүр үгс хадгалагдлаа.'
          : 'Auto AI Moderator policy & keyword filter saved.'
      );
    }
  };

  const applyPolicyPreset = (preset: 'strict' | 'balanced' | 'chill') => {
    if (!isAdmin) return;
    if (preset === 'strict') {
      setDraft((prev) => ({
        ...prev,
        enabled: true,
        autoModerateChat: true,
        autoTriageReports: true,
        autoInspectDisputes: true,
        autoMuteOnRepeat: true,
        autoEnforceActions: true,
        muteDurationMinutes: 60,
        confidenceThreshold: 78,
        strikeBanThreshold: 2,
        sensitivity: 'strict',
      }));
    } else if (preset === 'balanced') {
      setDraft((prev) => ({
        ...prev,
        enabled: true,
        autoModerateChat: true,
        autoTriageReports: true,
        autoInspectDisputes: true,
        autoMuteOnRepeat: true,
        autoEnforceActions: false,
        muteDurationMinutes: 30,
        confidenceThreshold: 85,
        strikeBanThreshold: 3,
        sensitivity: 'balanced',
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        enabled: true,
        autoModerateChat: true,
        autoTriageReports: true,
        autoInspectDisputes: true,
        autoMuteOnRepeat: false,
        autoEnforceActions: false,
        muteDurationMinutes: 15,
        confidenceThreshold: 92,
        strikeBanThreshold: 5,
        sensitivity: 'lenient',
      }));
    }
  };

  const addBlockedKeyword = () => {
    if (!isAdmin) return;
    const kw = keywordInput.trim().slice(0, 48);
    if (kw.length < 2) return;
    setDraft((prev) => {
      if (prev.blockedKeywords.some((k) => k.toLowerCase() === kw.toLowerCase())) return prev;
      if (prev.blockedKeywords.length >= 50) return prev;
      return { ...prev, blockedKeywords: [...prev.blockedKeywords, kw] };
    });
    setKeywordInput('');
  };

  const removeBlockedKeyword = (kw: string) => {
    if (!isAdmin) return;
    setDraft((prev) => ({
      ...prev,
      blockedKeywords: prev.blockedKeywords.filter((item) => item !== kw),
    }));
  };

  const handleRunSweep = async () => {
    setAdminError(null);
    setAdminSuccess(null);
    setSweepBusy(true);
    const res = await runSweep();
    setSweepBusy(false);
    if (!res.ok) {
      setAdminError(res.error ?? 'AI Moderator sweep failed.');
    } else {
      const rCount = res.scannedReports ?? 0;
      const mCount = res.scannedMatches ?? 0;
      setAdminSuccess(
        rCount === 0 && mCount === 0
          ? isMn
            ? 'Шинээр AI шалгалт хийх хүлээгдэж буй гомдол эсвэл тоглолт алга.'
            : 'No unscanned open reports or pending/disputed matches found.'
          : isMn
          ? `AI Шалгалт дууслаа: ${rCount} гомдол, ${mCount} тоглолт шинжиллээ.`
          : `AI Sweep complete: analyzed ${rCount} report(s) and ${mCount} match(es).`
      );
    }
  };

  const handleSandboxScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sandboxText.trim();
    if (!trimmed || sandboxBusy) return;
    setSandboxError(null);
    setSandboxResult(null);
    setSandboxBusy(true);
    const res = await scanText(trimmed);
    setSandboxBusy(false);
    if (!res.ok || !res.result) {
      setSandboxError(res.error ?? 'AI scan failed.');
      return;
    }
    setSandboxResult(res.result);
  };

  const handleResolveLog = async (logId: string, action: 'ban_player' | 'dismiss') => {
    setAdminError(null);
    setAdminSuccess(null);
    setResolvingLogId(logId);
    const res = await resolveLog(logId, action);
    setResolvingLogId(null);
    if (!res.ok) {
      setAdminError(res.error ?? 'Failed to update AI moderation entry.');
    } else {
      setAdminSuccess(
        action === 'ban_player'
          ? isMn
            ? 'Тоглогчид AI бүртгэлийн дагуу бан хийгдлээ.'
            : 'Player suspended based on AI Moderator log.'
          : isMn
          ? 'AI бүртгэлийг шалгасан төлөвт орууллаа.'
          : 'AI moderation entry marked reviewed.'
      );
    }
  };

  const handleAnalyzePlayer = async (playerId: string) => {
    setAdminError(null);
    setAdminSuccess(null);
    setPlayerAuditBusyId(playerId);
    const res = await analyzePlayer(playerId);
    setPlayerAuditBusyId(null);
    if (!res.ok) {
      setAdminError(res.error ?? 'AI player audit failed.');
    } else {
      const targetName = players.find((p) => p.id === playerId)?.username ?? 'Player';
      setAdminSuccess(
        isMn
          ? `${targetName} тоглогчийн AI эрсдэлийн дүн гарлаа.`
          : `Completed AI conduct & smurf risk audit for ${targetName}.`
      );
    }
  };

  const handlePlayerAction = async (
    playerId: string,
    action: 'unmute' | 'mute' | 'reset_trust'
  ) => {
    setAdminError(null);
    setAdminSuccess(null);
    setPlayerActionBusyId(playerId);
    const res = await performPlayerAction(
      playerId,
      action,
      action === 'mute' ? effectiveConfig.muteDurationMinutes : undefined
    );
    setPlayerActionBusyId(null);
    if (!res.ok) {
      setAdminError(res.error ?? 'Could not perform player action.');
    } else {
      const targetName = players.find((p) => p.id === playerId)?.username ?? 'Player';
      setAdminSuccess(
        action === 'unmute'
          ? isMn
            ? `${targetName} тоглогчийн чатын хязгаарлалт цуцлагдлаа.`
            : `Unmuted ${targetName}.`
          : action === 'mute'
          ? isMn
            ? `${targetName} тоглогчийг ${effectiveConfig.muteDurationMinutes} минут чат мьют хийлээ.`
            : `Muted ${targetName} for ${effectiveConfig.muteDurationMinutes} minutes.`
          : isMn
          ? `${targetName} тоглогчийн Trust Score 100 болгож шинэчлэгдлээ.`
          : `Reset ${targetName}'s Trust Score to 100 and cleared strikes.`
      );
    }
  };

  const toggleItems: {
    key: keyof Pick<
      AiModeratorConfig,
      | 'enabled'
      | 'autoModerateChat'
      | 'autoTriageReports'
      | 'autoInspectDisputes'
      | 'autoMuteOnRepeat'
      | 'autoEnforceActions'
    >;
    labelMn: string;
    labelEn: string;
    descMn: string;
    descEn: string;
    danger?: boolean;
  }[] = [
    {
      key: 'enabled',
      labelMn: 'AI Модератор Идэвхтэй',
      labelEn: 'AI Moderator Master Switch',
      descMn: 'Автомат чат хяналт, гомдол болон маргааны шинжилгээг асаах/унтраах.',
      descEn: 'Master toggle for real-time chat shield, report triage, and match proof audit.',
    },
    {
      key: 'autoModerateChat',
      labelMn: 'Шууд Чат Автомат Хяналт',
      labelEn: 'Auto-Moderate Live Chat & DMs',
      descMn: 'Лобби, тоглолтын өрөө, DM мессежийг илгээхийн өмнө бодит цагт шалгана.',
      descEn: 'Screens lobby, match room, and private messages in real time.',
    },
    {
      key: 'autoMuteOnRepeat',
      labelMn: 'Давтан Зөрчилд Автомат Мьют',
      labelEn: 'Timed Auto-Mute on Violations',
      descMn: 'Ноцтой эсвэл 2+ удаагийн чат зөрчилд тоглогчийн чатыг түр хугацаанд хаана.',
      descEn: 'Issues timed AI chat mutes automatically before escalating to full suspension.',
    },
    {
      key: 'autoTriageReports',
      labelMn: 'Гомдол Автомат Ангилалт',
      labelEn: 'Auto-Triage Player Reports',
      descMn: 'Шинэ гомдол ирмэгц эрсдэлийн оноо, санал болгох шийдвэр гаргана.',
      descEn: 'Scores incoming player reports with recommended moderator actions.',
    },
    {
      key: 'autoInspectDisputes',
      labelMn: 'Үр Дүн & Зургийн AI Аудит',
      labelEn: 'Auto-Inspect Match Proofs & Disputes',
      descMn: 'Leaderboard зураг ба илгээсэн оноо зөрж байгаа эсэхийг шалгана.',
      descEn: 'Reads uploaded scoreboard screenshots and flags disputed score mismatches.',
    },
    {
      key: 'autoEnforceActions',
      labelMn: 'Автомат Бан (Auto-Ban)',
      labelEn: 'Autonomous Suspension Enforcement',
      descMn: 'Идэвхжүүлбэл итгэл & strike босго давсан зөрчилтэй тоглогчийг шууд хаана.',
      descEn: 'Automatically suspends eligible players when strike & confidence thresholds trigger.',
      danger: true,
    },
  ];

  const samplePrompts = [
    {
      labelMn: 'Хараал (MN)',
      labelEn: 'Toxic (MN)',
      text: 'pizda novshoo chi ymar sug ve chi uheech',
    },
    {
      labelMn: 'Залилан Линк',
      labelEn: 'Scam Link',
      text: 'Free Standoff 2 gold & skin hack claim here: bit.ly/so2-free-drop',
    },
    {
      labelMn: 'Тоглолт зарах',
      labelEn: 'Match Fix',
      text: 'bi ene match-iig 50k tugrugoor albaar hojigdood ugii yu?',
    },
    {
      labelMn: 'Энгийн GG',
      labelEn: 'Clean GG',
      text: 'ggwp guys! A site rush hiigeed smoke taviad oroy',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Executive AI Safety Command Header + 4-Column KPI Strip */}
      <section className="surface-panel overflow-hidden">
        <div
          className="h-[2px] w-full"
          style={{
            background: effectiveConfig.enabled
              ? 'linear-gradient(90deg, transparent, rgba(255,85,0,0.95) 50%, transparent)'
              : 'linear-gradient(90deg, transparent, rgba(148,163,184,0.45) 50%, transparent)',
          }}
          aria-hidden="true"
        />

        <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222229]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#94a3b8]">
              <span
                className={`font-bold ${
                  effectiveConfig.enabled ? 'text-[#60d480]' : 'text-[#ffcc00]'
                }`}
              >
                {effectiveConfig.enabled
                  ? isMn
                    ? 'Идэвхтэй'
                    : 'Active'
                  : isMn
                  ? 'Түр зогссон'
                  : 'Paused'}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  effectiveConfig.autoEnforceActions
                    ? 'text-[#ff8a8a] font-semibold'
                    : 'text-[#38bdf8] font-semibold'
                }
              >
                {effectiveConfig.autoEnforceActions
                  ? isMn
                    ? 'Автомат бан горим'
                    : 'Auto-Ban Mode'
                  : effectiveConfig.autoMuteOnRepeat
                  ? isMn
                    ? `Автомат мьют (${effectiveConfig.muteDurationMinutes} мин)`
                    : `Auto-Mute (${effectiveConfig.muteDurationMinutes}m)`
                  : isMn
                  ? 'Зөвлөмжийн горим'
                  : 'Assist Mode'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {effectiveConfig.sensitivity} ({effectiveConfig.confidenceThreshold}%)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {effectiveConfig.blockedKeywords.length} {isMn ? 'хориотой үг' : 'keywords'}
              </span>
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
              <Bot className="w-5 h-5 text-[#FF5500] shrink-0" />
              <span>
                {isMn
                  ? 'Auto AI Модератор & Итгэлцлийн Систем'
                  : 'Auto AI Moderator & Trust Engine'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-[#94a3b8] max-w-2xl">
              {isMn
                ? 'Монгол/Англи чат шүүлтүүр, хугацаатай авто-мьют, тоглогчийн Trust Score (0–100), Smurf/Toxicity AI үнэлгээ ба scoreboard зургийн аудитыг нэг дор удирдана.'
                : 'MN/EN live chat guard, timed auto-mute, player Trust Score (0–100), smurf/toxicity profiling, and scoreboard screenshot auditing.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={sweepBusy}
              onClick={() => void handleRunSweep()}
              className="cta-primary h-10 px-4 rounded-xl bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-55 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              {sweepBusy ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>
                {sweepBusy
                  ? isMn
                    ? 'AI Шалгаж байна...'
                    : 'Scanning...'
                  : isMn
                  ? `Шалгаагүйг AI-аар шалгах (${pendingUnscannedCount})`
                  : `Run AI Sweep (${pendingUnscannedCount})`}
              </span>
            </button>
          </div>
        </div>

        {/* 4-Column KPI Telemetry Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#222229] bg-[#0c0c10]">
          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">
              {isMn ? 'Нийт AI Шалгалт' : 'Total AI Scans'}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-display text-2xl font-bold font-mono-tabular text-white">
                {totalScans}
              </span>
              <span className="text-xs font-mono-tabular text-[#94a3b8]">
                {avgConfidence}% {isMn ? 'итгэл' : 'conf'}
              </span>
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">
              {isMn ? 'Илэрсэн Зөрчил' : 'Flagged Violations'}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-display text-2xl font-bold font-mono-tabular text-[#ff8a8a]">
                {flaggedCount}
              </span>
              <span className="text-xs font-mono-tabular text-[#ffcc00]">
                {unreviewedFlaggedCount} {isMn ? 'хянаагүй' : 'unreviewed'}
              </span>
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">
              {isMn ? 'Идэвхтэй Мьют & Хяналт' : 'Active Mutes / Watch'}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-display text-2xl font-bold font-mono-tabular text-[#FF5500]">
                {activeMutedPlayers.length}
              </span>
              <span className="text-xs font-mono-tabular text-[#94a3b8]">
                {watchlistPlayers.length} {isMn ? 'жагсаалт' : 'watch'}
              </span>
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-[#94a3b8]">
              {isMn ? 'Дундаж Trust Score' : 'Avg Player Trust'}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span
                className="font-display text-2xl font-bold font-mono-tabular"
                style={{ color: getTrustColor(avgTrustScore) }}
              >
                {avgTrustScore}/100
              </span>
              <span className="text-xs font-mono-tabular text-[#60d480]">
                {autoExecutedCount} {isMn ? 'авто' : 'auto'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Mode Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented-shell flex flex-wrap gap-1">
          {[
            {
              id: 'live' as const,
              icon: Activity,
              label: isMn
                ? `Шууд Хяналт & Мьют (${watchlistPlayers.length})`
                : `Live Monitor & Watchlist (${watchlistPlayers.length})`,
            },
            {
              id: 'profiler' as const,
              icon: UserCheck,
              label: isMn
                ? 'Тоглогчийн AI Шалгалт & Sandbox'
                : 'Player Risk Profiler & Sandbox',
            },
            {
              id: 'policy' as const,
              icon: Sliders,
              label: isMn ? 'Дүрэм, Бодлого & Түлхүүр Үг' : 'Policy, Mutes & Keywords',
            },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = subView === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setSubView(tabItem.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-[#FF5500] text-white' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: LIVE MONITOR, ANALYTICS, WATCHLIST & MODERATION FEED */}
      {subView === 'live' && (
        <div className="space-y-5">
          {/* Category Breakdown Bar */}
          <section className="surface-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <BarChart3 className="w-4 h-4 text-[#FF5500]" />
                <span>
                  {isMn ? 'Зөрчлийн Ангиллын Тархалт' : 'AI Detection Breakdown'}
                </span>
              </div>
              <span className="text-xs font-mono-tabular text-[#94a3b8]">
                {categoryTotal} {isMn ? 'нийт үйл явдал' : 'analyzed events'}
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[#09090c] border border-[#222229] overflow-hidden flex">
              {categoryTotal === 0 ? (
                <div className="h-full w-full bg-[#24242c]" />
              ) : (
                categoryStats.map((cat) =>
                  cat.count > 0 ? (
                    <div
                      key={cat.id}
                      style={{
                        width: `${(cat.count / categoryTotal) * 100}%`,
                        backgroundColor: cat.color,
                      }}
                      title={`${cat.label}: ${cat.count}`}
                      className="h-full transition-all"
                    />
                  ) : null
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              {categoryStats.map((cat) => (
                <div key={cat.id} className="inline-flex items-center gap-2 text-[#D4D4D8]">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                  />
                  <span>{cat.label}</span>
                  <span className="font-mono-tabular font-bold text-white">{cat.count}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left (xl:col-span-5): Active Mutes & Low-Trust Watchlist */}
            <section className="xl:col-span-5 surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquareOff className="w-4 h-4 text-[#FF5500]" />
                  <h3 className="font-display text-sm font-bold text-white">
                    {isMn ? 'Мьют & Итгэлцэл Буурсан Тоглогчид' : 'Muted & Low-Trust Watchlist'}
                  </h3>
                </div>
                <span className="font-mono-tabular text-xs text-[#94a3b8]">
                  ({watchlistPlayers.length})
                </span>
              </div>

              {watchlistPlayers.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <ShieldCheck className="w-7 h-7 text-[#60d480] mx-auto" />
                  <div className="font-display text-sm font-bold text-white">
                    {isMn ? 'Бүх тоглогч цэвэр байна' : 'No Flagged or Muted Players'}
                  </div>
                  <p className="text-xs text-[#94a3b8]">
                    {isMn
                      ? 'AI чатын мьют авсан эсвэл Trust Score 90-ээс доош буурсан тоглогчид энд харагдана.'
                      : 'Players who receive an AI chat mute, strike, or trust drop below 90 appear here.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#202026] max-h-[680px] overflow-y-auto">
                  {watchlistPlayers.map((p) => {
                    const muteMins = getMuteMinutesRemaining(p.aiMutedUntil);
                    const trust = p.trustScore ?? 100;
                    const busy = playerActionBusyId === p.id || playerAuditBusyId === p.id;
                    return (
                      <div key={p.id} className="p-4 space-y-2.5 hover:bg-[#15151a] transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-white truncate">
                                {p.username}
                              </span>
                              {muteMins > 0 && (
                                <span className="text-[11px] font-mono-tabular font-bold text-[#ff8a8a]">
                                  MUTED ({muteMins}m)
                                </span>
                              )}
                              {p.isBanned && (
                                <span className="text-[11px] font-mono-tabular font-bold text-[#ef4444]">
                                  BANNED
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono-tabular text-[#94a3b8]">
                              {p.elo} ELO · {p.moderationStrikes ?? 0} {isMn ? 'сануулга' : 'strikes'}
                              {p.aiRiskAudit && (
                                <>
                                  {' · '}
                                  <span className={RISK_COLORS[p.aiRiskAudit.riskLevel]}>
                                    {p.aiRiskAudit.riskLevel}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className="font-mono-tabular text-sm font-bold"
                              style={{ color: getTrustColor(trust) }}
                            >
                              {trust}/100
                            </div>
                            <div className="text-[10px] text-[#71717A]">Trust Score</div>
                          </div>
                        </div>

                        <div className="h-1.5 w-full rounded-full bg-[#0a0a0d] overflow-hidden">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${trust}%`,
                              backgroundColor: getTrustColor(trust),
                            }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {muteMins > 0 ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePlayerAction(p.id, 'unmute')}
                              className="px-2.5 py-1 rounded-lg bg-[#0e1b10] hover:bg-[#152918] border border-[#60d480]/40 text-[#60d480] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>{isMn ? 'Мьют цуцлах' : 'Unmute'}</span>
                            </button>
                          ) : (
                            !isStaffMember(p) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePlayerAction(p.id, 'mute')}
                                className="px-2.5 py-1 rounded-lg bg-[#23140b] hover:bg-[#311c0f] border border-[#FF5500]/40 text-[#FF5500] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                <VolumeX className="w-3 h-3" />
                                <span>
                                  {isMn
                                    ? `Мьют (${effectiveConfig.muteDurationMinutes}м)`
                                    : `Mute ${effectiveConfig.muteDurationMinutes}m`}
                                </span>
                              </button>
                            )
                          )}

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handlePlayerAction(p.id, 'reset_trust')}
                            className="px-2.5 py-1 rounded-lg bg-[#141418] hover:bg-[#1e1e24] border border-[#2a2a33] text-[#D4D4D8] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3 text-[#38bdf8]" />
                            <span>{isMn ? 'Trust 100' : 'Reset Trust'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setSelectedPlayerId(p.id);
                              void handleAnalyzePlayer(p.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#0c1824] hover:bg-[#132536] border border-[#38bdf8]/40 text-[#38bdf8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{playerAuditBusyId === p.id ? '...' : isMn ? 'AI Шалгах' : 'AI Audit'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right (xl:col-span-7): Live AI Moderation Feed */}
            <section className="xl:col-span-7 surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#FF5500]" />
                    <h3 className="font-display text-sm font-bold text-white">
                      {isMn ? 'AI Модераторын Шууд Лог' : 'Live AI Moderation Feed'}
                    </h3>
                    <span className="font-mono-tabular text-xs text-[#94a3b8]">
                      ({filteredLogs.length})
                    </span>
                  </div>
                </div>

                <div className="segmented-shell flex flex-wrap gap-0.5 w-fit">
                  {[
                    {
                      id: 'all' as const,
                      label: isMn ? `Бүгд (${logs.length})` : `All (${logs.length})`,
                    },
                    {
                      id: 'flagged' as const,
                      label: isMn ? `Зөрчил (${flaggedCount})` : `Flagged (${flaggedCount})`,
                    },
                    { id: 'report' as const, label: isMn ? 'Гомдол' : 'Reports' },
                    { id: 'match' as const, label: isMn ? 'Тоглолт' : 'Matches' },
                    { id: 'player_audit' as const, label: isMn ? 'Эрсдэл' : 'Player Audits' },
                    { id: 'error' as const, label: isMn ? 'Алдаа' : 'Errors' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLogFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        logFilter === opt.id
                          ? 'bg-[#FF5500] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Bot className="w-8 h-8 text-[#52525B] mx-auto" />
                  <div className="font-display text-sm font-bold text-white">
                    {isMn ? 'Одоогоор AI шалгалтын бүртгэл алга' : 'No AI Moderation Events Yet'}
                  </div>
                  <p className="text-xs text-[#94a3b8] max-w-md mx-auto">
                    {isMn
                      ? 'Тоглогчид лобби/тоглолтын чат бичих, гомдол илгээх эсвэл та дээрх "Шалгаагүйг AI-аар шалгах" товчийг дарахад энд харагдана.'
                      : 'Events appear here automatically as players chat, file reports, submit match scores, or when you run an AI sweep.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#202026] max-h-[680px] overflow-y-auto">
                  {filteredLogs.map((log) => {
                    const targetPlayer = log.playerId
                      ? players.find((p) => p.id === log.playerId)
                      : undefined;
                    const canBanPlayer =
                      Boolean(log.playerId) &&
                      targetPlayer &&
                      !targetPlayer.isBanned &&
                      !isStaffMember(targetPlayer) &&
                      !log.playerId!.startsWith('bot-');
                    const isFlagged =
                      log.status === 'completed' && flaggedDecisions.has(log.decision);
                    const decisionColor = DECISION_COLOR[log.decision] ?? 'text-white';
                    const severityColor = SEVERITY_COLOR[log.severity] ?? 'text-[#94a3b8]';

                    return (
                      <div
                        key={log.id}
                        className="p-4 sm:p-5 space-y-2.5 hover:bg-[#15151a] transition-colors"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {log.targetType === 'report' ? (
                              <Flag className="w-3.5 h-3.5 text-[#ffcc00] shrink-0" />
                            ) : log.targetType === 'match' ? (
                              <Swords className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
                            ) : log.targetType === 'player_audit' ? (
                              <Shield className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                            ) : (
                              <MessageSquareWarning className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                            )}
                            <span className="font-bold text-white truncate">{log.sourceLabel}</span>
                            {log.playerUsername && (
                              <>
                                <span className="text-[#52525B]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono-tabular text-[#D4D4D8]">
                                  {log.playerUsername}
                                </span>
                              </>
                            )}
                            <span className="text-[#52525B]" aria-hidden="true">
                              ·
                            </span>
                            <span className={`font-mono-tabular font-bold uppercase ${decisionColor}`}>
                              {log.decision.replace(/_/g, ' ')}
                            </span>
                            <span className={`font-mono-tabular uppercase font-semibold ${severityColor}`}>
                              {log.severity}
                            </span>
                            {log.confidence > 0 && (
                              <span className="font-mono-tabular text-[#94a3b8]">
                                {log.confidence}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#71717A]">
                            {log.autoExecuted && (
                              <span className="text-[#60d480] font-semibold">
                                {isMn ? 'Автомат' : 'Auto'}
                              </span>
                            )}
                            {log.reviewedByStaff && (
                              <span className="inline-flex items-center gap-1 text-[#38bdf8] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                {isMn ? 'Шалгасан' : 'Reviewed'}
                              </span>
                            )}
                            <span>
                              {new Date(log.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        {log.inputPreview && (
                          <div className="surface-sunken px-3 py-2 text-xs text-[#D4D4D8] font-mono-tabular break-words">
                            “{log.inputPreview}”
                          </div>
                        )}

                        <p className="text-xs text-[#A1A1AA] leading-relaxed">
                          {isMn ? log.summaryMn : log.summaryEn}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] font-mono-tabular text-[#71717A]">
                            {log.category} · {log.model}
                          </span>

                          <div className="flex flex-wrap items-center gap-2">
                            {log.playerId && !log.playerId.startsWith('bot-') && (
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(log.playerId!)}
                                className="px-2.5 py-1 rounded-lg bg-[#141418] hover:bg-[#1e1e24] border border-[#2a2a33] text-[11px] font-semibold text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="w-3 h-3 text-[#FF5500]" />
                                <span>{isMn ? 'Профайл' : 'Profile'}</span>
                              </button>
                            )}

                            {canBanPlayer && !log.reviewedByStaff && (
                              <button
                                type="button"
                                disabled={resolvingLogId === log.id}
                                onClick={() => void handleResolveLog(log.id, 'ban_player')}
                                className="px-2.5 py-1 rounded-lg bg-[#ef4444]/15 hover:bg-[#ef4444]/25 border border-[#ef4444]/40 text-[#ff8a8a] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                <UserX className="w-3 h-3" />
                                <span>{isMn ? 'Бан хийх' : 'Apply Ban'}</span>
                              </button>
                            )}

                            {isFlagged && !log.reviewedByStaff && (
                              <button
                                type="button"
                                disabled={resolvingLogId === log.id}
                                onClick={() => void handleResolveLog(log.id, 'dismiss')}
                                className="px-2.5 py-1 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-[#D4D4D8] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                <Check className="w-3 h-3 text-[#60d480]" />
                                <span>{isMn ? 'Шалгасан' : 'Dismiss'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* VIEW 2: AI PLAYER CONDUCT & SMURF PROFILER + CHAT SANDBOX */}
      {subView === 'profiler' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Player Risk & Smurf Profiler (7 cols) */}
          <section className="xl:col-span-7 surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Shield className="w-4 h-4 text-[#FF5500]" />
                  <span>
                    {isMn
                      ? 'Тоглогчийн AI Эрсдэл & Smurf Шалгагч'
                      : 'AI Player Conduct & Smurf Profiler'}
                  </span>
                </div>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  {isMn
                    ? 'Тоглогчийн K/D, Win Rate, ELO өсөлт, гомдол, чат зөрчлийг нэгтгэн AI дүгнэлт гаргана.'
                    : 'Analyzes combat ratios, ELO trajectory, reports, strikes, and chat history.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              <div className="sm:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder={isMn ? 'Тоглогч хайх...' : 'Filter player...'}
                  className="input-arena w-full pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={selectedPlayer?.id ?? ''}
                  onChange={(e) => setSelectedPlayerId(e.target.value)}
                  className="input-arena w-full px-3 py-2 text-xs"
                >
                  {filteredProfilerPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username} ({p.elo} ELO · Trust {p.trustScore ?? 100})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={!selectedPlayer || playerAuditBusyId === selectedPlayer.id}
                  onClick={() => selectedPlayer && void handleAnalyzePlayer(selectedPlayer.id)}
                  className="cta-primary w-full h-9 px-3 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {selectedPlayer && playerAuditBusyId === selectedPlayer.id
                      ? isMn
                        ? 'Шинжилж...'
                        : 'Scanning...'
                      : isMn
                      ? 'AI Шалгах'
                      : 'Scan Player'}
                  </span>
                </button>
              </div>
            </div>

            {selectedPlayer && (
              <div className="space-y-4 pt-1">
                {/* Player Baseline Telemetry */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 surface-sunken p-4">
                  <div>
                    <div className="text-[11px] text-[#94a3b8]">Trust Score</div>
                    <div
                      className="font-mono-tabular text-lg font-bold mt-0.5"
                      style={{ color: getTrustColor(selectedPlayer.trustScore ?? 100) }}
                    >
                      {selectedPlayer.trustScore ?? 100}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94a3b8]">K/D · Win Rate</div>
                    <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">
                      {getKdRatio(selectedPlayer.kills, selectedPlayer.deaths)} ·{' '}
                      {getWinRate(selectedPlayer.wins, selectedPlayer.matchesPlayed)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94a3b8]">
                      {isMn ? 'Тоглолт / ELO' : 'Matches / ELO'}
                    </div>
                    <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">
                      {selectedPlayer.matchesPlayed} · {selectedPlayer.elo}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94a3b8]">
                      {isMn ? 'Зөрчил / Мьют' : 'Strikes / Mute'}
                    </div>
                    <div className="font-mono-tabular text-lg font-bold text-[#ffcc00] mt-0.5">
                      {selectedPlayer.moderationStrikes ?? 0} ·{' '}
                      {getMuteMinutesRemaining(selectedPlayer.aiMutedUntil) > 0
                        ? `${getMuteMinutesRemaining(selectedPlayer.aiMutedUntil)}m`
                        : isMn
                        ? 'Цэвэр'
                        : 'OK'}
                    </div>
                  </div>
                </div>

                {/* Staff Quick Actions for Selected Player */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(selectedPlayer.id)}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{isMn ? 'Профайл харах' : 'Inspect Profile'}</span>
                  </button>

                  {getMuteMinutesRemaining(selectedPlayer.aiMutedUntil) > 0 ? (
                    <button
                      type="button"
                      disabled={playerActionBusyId === selectedPlayer.id}
                      onClick={() => void handlePlayerAction(selectedPlayer.id, 'unmute')}
                      className="px-3 py-1.5 rounded-lg bg-[#0e1b10] border border-[#60d480]/40 text-[#60d480] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Мьют цуцлах' : 'Unmute Chat'}</span>
                    </button>
                  ) : (
                    !isStaffMember(selectedPlayer) && (
                      <button
                        type="button"
                        disabled={playerActionBusyId === selectedPlayer.id}
                        onClick={() => void handlePlayerAction(selectedPlayer.id, 'mute')}
                        className="px-3 py-1.5 rounded-lg bg-[#23140b] border border-[#FF5500]/40 text-[#FF5500] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <VolumeX className="w-3.5 h-3.5" />
                        <span>
                          {isMn
                            ? `${effectiveConfig.muteDurationMinutes} мин Мьют`
                            : `Mute ${effectiveConfig.muteDurationMinutes}m`}
                        </span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={playerActionBusyId === selectedPlayer.id}
                    onClick={() => void handlePlayerAction(selectedPlayer.id, 'reset_trust')}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>{isMn ? 'Trust 100 сэргээх' : 'Reset Trust & Strikes'}</span>
                  </button>
                </div>

                {/* Stored Gemini Risk Dossier */}
                {selectedPlayer.aiRiskAudit ? (
                  <div className="surface-sunken p-4 space-y-3 border-[#38bdf8]/30">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-[#38bdf8]" />
                        <span
                          className={`font-bold uppercase ${
                            RISK_COLORS[selectedPlayer.aiRiskAudit.riskLevel]
                          }`}
                        >
                          RISK: {selectedPlayer.aiRiskAudit.riskLevel}
                        </span>
                        <span className="text-[#52525B]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-white uppercase font-semibold">
                          ACTION: {selectedPlayer.aiRiskAudit.recommendedAction.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <span className="text-[#94a3b8]">
                        {selectedPlayer.aiRiskAudit.confidence}% · {selectedPlayer.aiRiskAudit.model}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#94a3b8]">
                            {isMn ? 'Smurf / Boosting эрсдэл' : 'Smurf Risk'}
                          </span>
                          <span className="font-mono-tabular font-bold text-white">
                            {selectedPlayer.aiRiskAudit.smurfRisk}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#09090c] overflow-hidden">
                          <div
                            className="h-full bg-[#38bdf8]"
                            style={{ width: `${selectedPlayer.aiRiskAudit.smurfRisk}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#94a3b8]">
                            {isMn ? 'Хор хөнөөл / Хараал эрсдэл' : 'Toxicity Risk'}
                          </span>
                          <span className="font-mono-tabular font-bold text-white">
                            {selectedPlayer.aiRiskAudit.toxicityRisk}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#09090c] overflow-hidden">
                          <div
                            className="h-full bg-[#FF5500]"
                            style={{ width: `${selectedPlayer.aiRiskAudit.toxicityRisk}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-[#E4E4E7] leading-relaxed">
                      {isMn
                        ? selectedPlayer.aiRiskAudit.summaryMn
                        : selectedPlayer.aiRiskAudit.summaryEn}
                    </p>

                    {selectedPlayer.aiRiskAudit.signals.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-[#222229] text-xs text-[#A1A1AA]">
                        {selectedPlayer.aiRiskAudit.signals.map((sig, idx) => (
                          <div key={idx}>• {sig}</div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="surface-sunken p-4 text-xs text-[#94a3b8]">
                    {isMn
                      ? 'Энэ тоглогч дээр AI эрсдэлийн дүн хараахан гараагүй байна. Дээрх "AI Шалгах" товчийг дарж шалгана уу.'
                      : 'No AI risk dossier generated for this player yet. Click "Scan Player" above.'}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Live Chat Policy & Keyword Sandbox (5 cols) */}
          <form
            onSubmit={(e) => void handleSandboxScan(e)}
            className="xl:col-span-5 surface-panel p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <MessageSquareWarning className="w-4 h-4 text-[#38bdf8]" />
                <span>
                  {isMn ? 'Чат & Түлхүүр Үг Шалгах Лаборатори' : 'Live Chat & Keyword Sandbox'}
                </span>
              </div>
              <span className="text-xs font-mono-tabular text-[#94a3b8]">MN / EN</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {samplePrompts.map((sample) => (
                <button
                  key={sample.labelEn}
                  type="button"
                  onClick={() => setSandboxText(sample.text)}
                  className="px-2.5 py-1 rounded-lg bg-[#141418] hover:bg-[#1e1e26] border border-[#282832] text-[11px] font-semibold text-[#D4D4D8] hover:text-white cursor-pointer transition-colors"
                >
                  {isMn ? sample.labelMn : sample.labelEn}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={600}
                value={sandboxText}
                onChange={(e) => setSandboxText(e.target.value)}
                placeholder={
                  isMn
                    ? 'Шалгах мессеж бичнэ үү (Монгол, Латин, Англи)...'
                    : 'Enter sample chat message to test AI verdict...'
                }
                className="input-arena flex-1 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sandboxBusy || !sandboxText.trim()}
                className="px-4 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {sandboxBusy ? (isMn ? 'Шалгаж...' : 'Testing...') : isMn ? 'Шалгах' : 'Scan'}
              </button>
            </div>

            {sandboxError && (
              <div className="surface-sunken border-[#ef4444]/40 p-3 text-xs text-[#ff8a8a] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{sandboxError}</span>
              </div>
            )}

            {sandboxResult && (
              <div className="surface-sunken p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono-tabular">
                    <span
                      className={`font-bold uppercase ${
                        DECISION_COLOR[sandboxResult.decision] ?? 'text-white'
                      }`}
                    >
                      {sandboxResult.decision}
                    </span>
                    <span className="text-[#52525B]" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`uppercase font-semibold ${
                        SEVERITY_COLOR[
                          (sandboxResult.severity as AiModerationLog['severity']) ?? 'low'
                        ] ?? 'text-[#94a3b8]'
                      }`}
                    >
                      {sandboxResult.severity}
                    </span>
                    <span className="text-[#52525B]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-white font-semibold">{sandboxResult.category}</span>
                  </div>
                  <span className="font-mono-tabular font-bold text-[#38bdf8]">
                    {sandboxResult.confidence}%
                  </span>
                </div>
                <p className="text-[#E4E4E7] leading-relaxed">
                  {isMn ? sandboxResult.reasonMn : sandboxResult.reasonEn}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#71717A] pt-1 border-t border-[#222229]">
                  <span>Engine: {sandboxResult.model}</span>
                  <span>
                    {sandboxResult.decision === 'block'
                      ? isMn
                        ? 'Trust -12 · Блок'
                        : 'Trust -12 · Blocked'
                      : sandboxResult.decision === 'auto_mute'
                      ? isMn
                        ? `Trust -22 · ${effectiveConfig.muteDurationMinutes}м Мьют`
                        : `Trust -22 · ${effectiveConfig.muteDurationMinutes}m Mute`
                      : sandboxResult.decision === 'warn'
                      ? isMn
                        ? 'Trust -5 · Сануулга'
                        : 'Trust -5 · Warning'
                      : isMn
                      ? 'Хэвийн зөвшөөрсөн'
                      : 'Allowed cleanly'}
                  </span>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* VIEW 3: POLICY PRESETS, AUTO-MUTE DURATION & KEYWORD SHIELD */}
      {subView === 'policy' && (
        <form onSubmit={(e) => void handleSaveConfig(e)} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Presets & Switches */}
          <div className="xl:col-span-7 surface-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Sliders className="w-4 h-4 text-[#FF5500]" />
                <span>
                  {isMn ? 'Модераторын Дүрэм & Горим' : 'Protection Modules & Enforcement Rules'}
                </span>
              </div>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#94a3b8]">
                  <Lock className="w-3.5 h-3.5" />
                  {isMn ? 'Зөвхөн Админ засна' : 'Owner Only Edit'}
                </span>
              )}
            </div>

            {/* One-Click Presets */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#A1A1AA]">
                {isMn ? 'Бэлэн Горимууд (1 даралтаар тохируулах)' : 'Quick Policy Presets'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => applyPolicyPreset('strict')}
                  className="p-3 rounded-xl bg-[#141418] hover:bg-[#1e1e26] border border-[#2a2a33] hover:border-[#FF5500]/50 text-left cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <div className="text-xs font-bold text-[#ff8a8a]">
                    {isMn ? 'Тэмцээний Хатуу Горим' : 'Tournament Strict'}
                  </div>
                  <div className="text-[11px] text-[#94a3b8] mt-0.5 font-mono-tabular">
                    78% · 2 strikes · 60m mute
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => applyPolicyPreset('balanced')}
                  className="p-3 rounded-xl bg-[#141418] hover:bg-[#1e1e26] border border-[#2a2a33] hover:border-[#38bdf8]/50 text-left cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <div className="text-xs font-bold text-[#38bdf8]">
                    {isMn ? 'Тэнцвэртэй Лиг' : 'Ranked Balanced'}
                  </div>
                  <div className="text-[11px] text-[#94a3b8] mt-0.5 font-mono-tabular">
                    85% · 3 strikes · 30m mute
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => applyPolicyPreset('chill')}
                  className="p-3 rounded-xl bg-[#141418] hover:bg-[#1e1e26] border border-[#2a2a33] hover:border-[#60d480]/50 text-left cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <div className="text-xs font-bold text-[#60d480]">
                    {isMn ? 'Энгийн Нийгэмлэг' : 'Community Lenient'}
                  </div>
                  <div className="text-[11px] text-[#94a3b8] mt-0.5 font-mono-tabular">
                    92% · 5 strikes · Assist only
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {toggleItems.map((item) => {
                const checked = Boolean(draft[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`surface-sunken p-3 flex items-start justify-between gap-3 transition-colors ${
                      isAdmin ? 'cursor-pointer hover:border-[#34343f]' : 'opacity-80'
                    } ${item.danger && checked ? 'border-[#ff4d4d]/45' : ''}`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          item.danger ? 'text-[#ff8a8a]' : 'text-white'
                        }`}
                      >
                        {isMn ? item.labelMn : item.labelEn}
                      </div>
                      <p className="text-[11px] text-[#94a3b8] leading-snug">
                        {isMn ? item.descMn : item.descEn}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={checked}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-1 accent-[#FF5500] w-4 h-4 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </label>
                );
              })}
            </div>

            {/* Sensitivity + Thresholds */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                  {isMn ? 'Хяналтын Түвшин' : 'Sensitivity'}
                </label>
                <div className="segmented-shell grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'lenient', mn: 'Зөөлөн', en: 'Low' },
                      { id: 'balanced', mn: 'Тэнцвэр', en: 'Bal' },
                      { id: 'strict', mn: 'Хатуу', en: 'High' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          sensitivity: opt.id as AiModeratorSensitivity,
                        }))
                      }
                      className={`py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        draft.sensitivity === opt.id
                          ? 'bg-[#FF5500] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {isMn ? opt.mn : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                  {isMn ? 'Итгэлийн босго (%)' : 'Confidence Threshold (%)'}
                </label>
                <input
                  type="number"
                  min={50}
                  max={99}
                  disabled={!isAdmin}
                  value={draft.confidenceThreshold}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      confidenceThreshold: Math.min(
                        99,
                        Math.max(50, parseInt(e.target.value, 10) || 85)
                      ),
                    }))
                  }
                  className="input-arena w-full px-3 py-2 text-xs font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                  {isMn ? 'Бан хийх Strike хязгаар' : 'Strikes Before Ban'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  disabled={!isAdmin}
                  value={draft.strikeBanThreshold}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      strikeBanThreshold: Math.min(
                        10,
                        Math.max(1, parseInt(e.target.value, 10) || 3)
                      ),
                    }))
                  }
                  className="input-arena w-full px-3 py-2 text-xs font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Автомат Чат Мьютийн Хугацаа' : 'Auto-Mute Cooldown Duration'}
              </label>
              <div className="segmented-shell grid grid-cols-5 gap-1">
                {[15, 30, 60, 180, 1440].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setDraft((prev) => ({ ...prev, muteDurationMinutes: mins }))}
                    className={`py-1.5 rounded-md text-xs font-mono-tabular font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      draft.muteDurationMinutes === mins
                        ? 'bg-[#FF5500] text-white'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Custom Blocked Keywords + System Prompt + Save */}
          <div className="xl:col-span-5 surface-panel p-5 space-y-4">
            <div className="space-y-1">
              <div className="font-display text-sm font-bold text-white">
                {isMn ? 'Шууд Хаах Хориотой Үгс (Keyword Shield)' : 'Instant Blocked Keywords'}
              </div>
              <p className="text-xs text-[#94a3b8]">
                {isMn
                  ? 'Энд нэмсэн үг, домэйн эсвэл хэллэгийг AI дуудахаас өмнө 0ms хурдаар шууд хаана.'
                  : 'Messages containing these terms are blocked instantaneously before AI scoring.'}
              </p>
            </div>

            {isAdmin && (
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={48}
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addBlockedKeyword();
                    }
                  }}
                  placeholder={isMn ? 'Жишээ: free gold, hack, scam...' : 'Add blocked phrase...'}
                  className="input-arena flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={addBlockedKeyword}
                  className="px-3 py-2 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Нэмэх' : 'Add'}</span>
                </button>
              </div>
            )}

            <div className="surface-sunken p-3 min-h-[84px]">
              {draft.blockedKeywords.length === 0 ? (
                <div className="text-xs text-[#71717A]">
                  {isMn
                    ? 'Тусгай хориотой үг нэмээгүй байна (Gemini AI өөрөө MN/EN шүүлтийг хийж байгаа).'
                    : 'No custom keywords configured (Gemini AI handles full MN/EN filtering).'}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {draft.blockedKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => removeBlockedKeyword(kw)}
                      className="px-2.5 py-1 rounded-md bg-[#1f1214] hover:bg-[#2e161a] border border-[#ef4444]/35 text-[#fca5a5] text-xs font-mono-tabular inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default"
                      title={isAdmin ? 'Click to remove keyword' : undefined}
                    >
                      <span>{kw}</span>
                      {isAdmin && <X className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn
                  ? 'Тусгай Лигийн Дүрэм (AI Prompt нэмэлт)'
                  : 'Custom League Rules (AI Instructions)'}
              </label>
              <textarea
                rows={4}
                maxLength={600}
                disabled={!isAdmin}
                value={draft.customRulesPrompt}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, customRulesPrompt: e.target.value }))
                }
                placeholder={
                  isMn
                    ? 'Жишээ нь: Эсрэг багийг доромжилсон эсвэл cheating сурталчилсан тохиолдолд шууд хаах...'
                    : 'Optional league-specific rules for AI Moderator...'
                }
                className="input-arena w-full px-3 py-2 text-xs resize-none"
              />
            </div>

            {isAdmin && (
              <button
                type="submit"
                disabled={savingConfig}
                className="cta-primary w-full h-10 rounded-xl bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-55 text-white text-xs font-bold cursor-pointer"
              >
                {savingConfig
                  ? isMn
                    ? 'Хадгалж байна...'
                    : 'Saving...'
                  : isMn
                  ? 'AI Бодлого & Түлхүүр Үг Хадгалах'
                  : 'Save AI Policy & Keywords'}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
