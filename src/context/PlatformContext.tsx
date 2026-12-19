import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Language } from '../i18n/translations';
import { buildApiUrl, buildWsUrl, isCrossOriginApi } from '../lib/apiBase';
import { consumeFirebaseRedirectResult, signOutFirebaseClient } from '../lib/firebaseAuth';
import {
  ensureAudioUnlockListeners,
  isSoundEnabled,
  playAcceptClickSound,
  playErrorOrKickSound,
  playLobbyJoinSound,
  playMatchFoundSound,
  playMatchStartSound,
  setSoundEnabled as persistSoundEnabled,
  unlockAudioContext,
} from '../lib/soundEffects';
import {
  removeStandoffAccountFromFirestore,
  syncSignedInUserToFirestore,
  testFirestoreConnection,
} from '../lib/firestoreSync';
import {
  AdminAuditLog,
  AdminCommandLog,
  AiAdvisorFocus,
  AiModerationLog,
  AiModeratorConfig,
  AiPlayerRiskAudit,
  AiRecommendation,
  ChatLockAttachment,
  ChatLockMessage,
  ChatLockMode,
  ChatLockThread,
  CompetitiveLobby,
  CompetitiveMatch,
  ConversationRecord,
  FriendRequestRecord,
  MatchAiAudit,
  MatchMode,
  NewsItem,
  PageId,
  PlatformNotification,
  PlayerInventoryEntry,
  PlayerMatchStatInput,
  PlayerMissionProgress,
  PlayerProfile,
  PlayerReport,
  PrivateMessageRecord,
  QueueEntry,
  ReportAiTriage,
  Season,
  SeasonRankResetRule,
  ShopItem,
  ShopOrder,
  StandoffAccount,
  StandoffMapName,
  StandoffProviderStatus,
  SubscriptionRecord,
  Team,
  TeamInvite,
  TeamJoinRequest,
  TeamRole,
  Tournament,
  UserRole,
  VerificationRequest,
  XpTransaction,
} from '../types/platform';

interface ServerStatePayload {
  serverTime?: number;
  players: PlayerProfile[];
  teams: Team[];
  teamInvites?: TeamInvite[];
  teamJoinRequests?: TeamJoinRequest[];
  matches: CompetitiveMatch[];
  tournaments: Tournament[];
  seasons?: Season[];
  reports: PlayerReport[];
  lobbies: CompetitiveLobby[];
  queue?: QueueEntry[];
  news?: NewsItem[];
  shopItems?: ShopItem[];
  shopOrders?: ShopOrder[];
  adminCommandLogs?: AdminCommandLog[];
  adminAuditLogs?: AdminAuditLog[];
  onlinePlayerIds?: string[];
  xpTransactions?: XpTransaction[];
  playerMissions?: PlayerMissionProgress[];
  playerInventory?: PlayerInventoryEntry[];
  subscriptions?: SubscriptionRecord[];
  verificationRequests?: VerificationRequest[];
  standoffAccounts?: StandoffAccount[];
  standoffAccountProvider?: StandoffProviderStatus;
  friendRequests?: FriendRequestRecord[];
  friendIds?: string[];
  blockedIds?: string[];
  conversations?: ConversationRecord[];
  notifications: PlatformNotification[];
  aiModeratorConfig?: AiModeratorConfig | null;
  aiModerationLogs?: AiModerationLog[];
}

interface AdminStatus {
  envConfigured: boolean;
  claimed: boolean;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  matched?: boolean;
  pending?: boolean;
}

interface PlatformContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  preferredPlayMode: MatchMode;
  openPlayWithMode: (mode: MatchMode) => void;
  inspectedPlayerId: string | null;
  openPlayerProfile: (playerId: string) => void;
  loadingInitial: boolean;
  wsConnected: boolean;
  serverOffsetMs: number;

  players: PlayerProfile[];
  teams: Team[];
  teamInvites: TeamInvite[];
  teamJoinRequests: TeamJoinRequest[];
  matches: CompetitiveMatch[];
  tournaments: Tournament[];
  seasons: Season[];
  news: NewsItem[];
  reports: PlayerReport[];
  lobbies: CompetitiveLobby[];
  queue: QueueEntry[];
  shopItems: ShopItem[];
  shopOrders: ShopOrder[];
  adminCommandLogs: AdminCommandLog[];
  adminAuditLogs: AdminAuditLog[];
  onlinePlayerIds: string[];
  xpTransactions: XpTransaction[];
  playerMissions: PlayerMissionProgress[];
  playerInventory: PlayerInventoryEntry[];
  subscriptions: SubscriptionRecord[];
  verificationRequests: VerificationRequest[];
  standoffAccounts: StandoffAccount[];
  standoffAccountProvider: StandoffProviderStatus;
  friendRequests: FriendRequestRecord[];
  friendIds: string[];
  blockedIds: string[];
  conversations: ConversationRecord[];
  notifications: PlatformNotification[];
  aiModeratorConfig: AiModeratorConfig | null;
  aiModerationLogs: AiModerationLog[];
  currentUser: PlayerProfile | null;
  currentLobby: CompetitiveLobby | null;
  currentQueueEntry: QueueEntry | null;
  activeMatch: CompetitiveMatch | null;
  kickedBanner: string | null;
  dismissKickedBanner: () => void;
  adminStatus: AdminStatus;

  // Real Auth & Account actions (Google-only)
  authRedirectError: string | null;
  clearAuthRedirectError: () => void;
  signOut: () => Promise<void>;
  updateProfile: (
    updates: Partial<Pick<PlayerProfile, 'username' | 'standoffId' | 'avatarUrl' | 'region'>>
  ) => Promise<ActionResult>;
  completeOAuthExchange: (oneTimeCode: string) => Promise<ActionResult>;
  signInWithFirebaseGoogle: (idToken: string) => Promise<ActionResult>;
  claimAdminRole: (passcode: string) => Promise<ActionResult>;

  // Standoff 2 Account Linking
  connectStandoffAccount: (input: {
    gameUid: string;
    mode?: 'provider' | 'manual';
    nickname?: string;
    avatarUrl?: string;
  }) => Promise<
    ActionResult & {
      providerAvailable?: boolean;
      code?: string;
      account?: StandoffAccount;
    }
  >;
  refreshStandoffAccount: (updates?: {
    nickname?: string;
    avatarUrl?: string;
  }) => Promise<
    ActionResult & {
      providerAvailable?: boolean;
      code?: string;
      account?: StandoffAccount;
    }
  >;
  disconnectStandoffAccount: () => Promise<ActionResult>;

  // Live Matchmaking Queue
  joinQueue: (mode: MatchMode, region?: string) => Promise<ActionResult>;
  leaveQueue: () => Promise<ActionResult>;

  // Custom Lobby & Ready-Check actions
  createLobby: (input: {
    name: string;
    mode: MatchMode;
    region?: string;
    selectedMap?: StandoffMapName | 'veto';
  }) => Promise<ActionResult>;
  joinLobby: (lobbyId: string) => Promise<ActionResult>;
  joinLobbyByCode: (code: string) => Promise<ActionResult>;
  leaveLobby: (lobbyId: string) => Promise<ActionResult>;
  acceptLobbyReady: (lobbyId: string) => Promise<ActionResult>;
  addLobbyBots: (lobbyId: string, count?: number | 'fill') => Promise<ActionResult>;
  sendLobbyChat: (lobbyId: string, text: string) => Promise<ActionResult>;

  // Match Lobby actions
  draftPlayerInMatch: (matchId: string, playerId: string) => Promise<ActionResult>;
  banMapInMatch: (matchId: string, map: StandoffMapName) => Promise<ActionResult>;
  setMatchInProgress: (matchId: string) => Promise<ActionResult>;
  sendMatchChat: (matchId: string, text: string) => Promise<ActionResult>;
  setMatchStandoffLink: (matchId: string, standoffLink: string) => Promise<ActionResult>;
  submitMatchResult: (
    matchId: string,
    teamAScore: number,
    teamBScore: number,
    proofUrl: string,
    proofImageUrl?: string,
    standoffIdImageUrl?: string
  ) => Promise<ActionResult>;
  scheduleMatch: (matchId: string, scheduledAt: string) => Promise<ActionResult>;
  confirmMatchResult: (matchId: string) => Promise<ActionResult>;
  disputeMatch: (matchId: string, reason: string) => Promise<ActionResult>;
  requestMatchCancel: (matchId: string, reason: string) => Promise<ActionResult>;
  resolveMatchCancelRequest: (
    matchId: string,
    action: 'approve' | 'reject',
    note?: string
  ) => Promise<ActionResult>;
  cancelMatch: (matchId: string, note?: string) => Promise<ActionResult>;
  deleteMatch: (matchId: string) => Promise<ActionResult>;
  clearMatches: (
    filter?:
      | 'all'
      | 'active'
      | 'scheduled'
      | 'pending_verification'
      | 'disputed'
      | 'verified'
      | 'cancelled'
  ) => Promise<ActionResult>;
  resolveMatchDispute: (
    matchId: string,
    input: {
      action: 'verify' | 'cancel';
      teamAScore?: number;
      teamBScore?: number;
      mvpPlayerId?: string;
      note?: string;
    }
  ) => Promise<ActionResult>;
  clearActiveMatch: () => void;
  setActiveMatchById: (matchId: string) => void;

  // Teams & Tournaments
  createTeam: (input: {
    name: string;
    tag: string;
    region: string;
    emblemUrl: string;
    description?: string;
  }) => Promise<ActionResult>;
  updateTeamInfo: (
    teamId: string,
    updates: { description?: string; emblemUrl?: string }
  ) => Promise<ActionResult>;
  updateTeamMemberRole: (
    teamId: string,
    memberId: string,
    role: TeamRole
  ) => Promise<ActionResult>;
  joinTeam: (teamId: string) => Promise<ActionResult>;
  respondToTeamJoinRequest: (requestId: string, approve: boolean) => Promise<ActionResult>;
  cancelTeamJoinRequest: (requestId: string) => Promise<ActionResult>;
  leaveTeam: () => Promise<void>;
  kickTeamMember: (teamId: string, memberId: string) => Promise<ActionResult>;
  transferTeamCaptain: (teamId: string, memberId: string) => Promise<ActionResult>;
  disbandTeam: (teamId: string) => Promise<ActionResult>;
  invitePlayerToTeam: (teamId: string, target: string) => Promise<ActionResult>;
  respondToTeamInvite: (inviteId: string, accept: boolean) => Promise<ActionResult>;
  registerTeamForTournament: (tournamentId: string) => Promise<ActionResult>;
  unregisterTeamFromTournament: (tournamentId: string) => Promise<ActionResult>;
  registerSoloForTournament: (tournamentId: string) => Promise<ActionResult>;
  unregisterSoloFromTournament: (tournamentId: string) => Promise<ActionResult>;
  createTournament: (input: {
    title: string;
    format: string;
    prizePool: string;
    maxTeams?: number;
    mode?: MatchMode;
    description?: string;
    bracketType?: 'single_elimination' | 'double_elimination';
    registrationMode?: 'team' | 'solo' | 'both';
    logoUrl?: string;
    rules?: string;
    registrationDeadline?: string;
    startsAt?: string;
    requireApproval?: boolean;
  }) => Promise<ActionResult>;
  approveTournamentTeam: (
    tournamentId: string,
    teamId: string,
    approve: boolean
  ) => Promise<ActionResult>;
  disqualifyTournamentTeam: (
    tournamentId: string,
    teamId: string,
    reason: string
  ) => Promise<ActionResult>;
  setTournamentMvp: (tournamentId: string, playerId: string) => Promise<ActionResult>;
  startTournamentBracket: (tournamentId: string) => Promise<ActionResult>;
  advanceTournamentMatchup: (
    tournamentId: string,
    matchupId: string,
    winnerTeamId: string,
    scoreA?: number | null,
    scoreB?: number | null
  ) => Promise<ActionResult>;
  deleteTournament: (tournamentId: string) => Promise<ActionResult>;

  // Progression, Inventory, Seasons, Premium & Verification
  claimMission: (missionId: string) => Promise<ActionResult>;
  equipInventoryItem: (input: {
    slot: 'badge' | 'frame' | 'decoration' | 'trophies';
    itemId?: string | null;
    trophyIds?: string[];
  }) => Promise<ActionResult>;
  createSeason: (input: {
    name: string;
    seasonNumber?: number;
    rankResetRule: SeasonRankResetRule;
    startsAt?: string;
    endsAt?: string;
  }) => Promise<ActionResult>;
  startSeason: (seasonId: string) => Promise<ActionResult>;
  endSeason: (
    seasonId: string,
    input?: { rankResetRule?: SeasonRankResetRule; distributeRewards?: boolean }
  ) => Promise<ActionResult>;
  requestPremiumCheckout: (
    planId: string
  ) => Promise<ActionResult & { subscription?: SubscriptionRecord }>;
  cancelPremiumCheckout: () => Promise<ActionResult>;
  authorizePremium: (input: {
    playerId?: string;
    subscriptionId?: string;
    action: 'activate' | 'revoke';
    days?: number;
  }) => Promise<ActionResult>;
  submitPlayerVerification: (input: {
    standoffId?: string;
    proofImageUrl: string;
    verificationCode?: string;
  }) => Promise<ActionResult>;
  reviewPlayerVerification: (
    requestId: string,
    approve: boolean,
    note?: string
  ) => Promise<ActionResult>;
  grantAdminXpOrAward: (input: {
    playerId: string;
    xpAmount?: number;
    itemId?: string;
    reason?: string;
  }) => Promise<ActionResult>;

  // Friends & Private Chat
  sendFriendRequest: (target: string) => Promise<ActionResult>;
  respondFriendRequest: (requestId: string, accept: boolean) => Promise<ActionResult>;
  removeFriend: (friendId: string) => Promise<ActionResult>;
  blockPlayer: (targetId: string) => Promise<ActionResult>;
  unblockPlayer: (targetId: string) => Promise<ActionResult>;
  fetchConversationMessages: (
    conversationId: string
  ) => Promise<{ ok: boolean; messages: PrivateMessageRecord[]; error?: string }>;
  sendPrivateMessage: (
    recipientId: string,
    text: string
  ) => Promise<ActionResult & { conversationId?: string; message?: PrivateMessageRecord }>;
  markConversationRead: (conversationId: string) => Promise<void>;

  // Reports & Admin Moderation & News
  submitReport: (input: {
    reportedPlayerId: string;
    matchCode: string;
    reason: string;
    details: string;
  }) => Promise<ActionResult>;
  verifyMatchResult: (
    matchId: string,
    approved: boolean,
    playerStats?: PlayerMatchStatInput[],
    teamAScore?: number,
    teamBScore?: number,
    mvpPlayerId?: string
  ) => Promise<ActionResult>;
  resolveReport: (reportId: string, status: 'resolved' | 'dismissed') => Promise<ActionResult>;
  togglePlayerBan: (playerId: string) => Promise<ActionResult>;
  updatePlayerRole: (playerId: string, role: UserRole) => Promise<ActionResult>;
  adjustPlayerElo: (playerId: string, newElo: number) => Promise<ActionResult>;
  publishNews: (input: { category: string; title: string; summary: string }) => Promise<ActionResult>;
  deleteNews: (newsId: string) => Promise<ActionResult>;

  // Shop & Admin Command Console
  buyShopItem: (itemId: string) => Promise<ActionResult & { player?: PlayerProfile; order?: ShopOrder }>;
  equipPlayerTitle: (title: string) => Promise<ActionResult>;
  runAdminCommand: (
    command: string
  ) => Promise<{ ok: boolean; output: string; log?: AdminCommandLog }>;

  // AI Tactical & Matchmaking Advisor, Auto AI Moderator & ChatLock Streaming Chat
  requestAiRecommendation: (
    focus: AiAdvisorFocus,
    matchId?: string
  ) => Promise<ActionResult & { recommendation?: AiRecommendation }>;
  updateAiModeratorConfig: (
    updates: Partial<AiModeratorConfig>
  ) => Promise<ActionResult & { config?: AiModeratorConfig }>;
  scanTextWithAiModerator: (text: string) => Promise<
    ActionResult & {
      result?: {
        decision: 'allow' | 'warn' | 'block' | 'auto_mute';
        severity: 'low' | 'medium' | 'high' | 'critical';
        confidence: number;
        category: string;
        reasonMn: string;
        reasonEn: string;
        model: string;
      };
    }
  >;
  analyzeReportWithAi: (reportId: string) => Promise<ActionResult & { triage?: ReportAiTriage }>;
  analyzeMatchWithAi: (matchId: string) => Promise<ActionResult & { analysis?: MatchAiAudit }>;
  runAiModeratorSweep: () => Promise<
    ActionResult & { scannedReports?: number; scannedMatches?: number }
  >;
  resolveAiModerationLog: (
    logId: string,
    action: 'ban_player' | 'dismiss'
  ) => Promise<ActionResult>;
  analyzePlayerWithAi: (
    playerId: string
  ) => Promise<ActionResult & { audit?: AiPlayerRiskAudit }>;
  performAiPlayerAction: (
    playerId: string,
    action: 'unmute' | 'mute' | 'reset_trust',
    durationMinutes?: number
  ) => Promise<ActionResult>;
  chatLockMessages: ChatLockMessage[];
  chatLockThreads: ChatLockThread[];
  activeChatLockThreadId: string | null;
  chatLockMode: ChatLockMode;
  setChatLockMode: (mode: ChatLockMode) => void;
  chatLockStreaming: boolean;
  chatLockError: string | null;
  sendChatLockMessage: (
    text: string,
    options?: string | { matchId?: string; attachments?: ChatLockAttachment[]; mode?: ChatLockMode }
  ) => Promise<void>;
  editAndResendChatLockMessage: (messageId: string, newText: string) => Promise<void>;
  regenerateLastChatLockReply: (matchId?: string) => Promise<void>;
  selectChatLockThread: (threadId: string) => void;
  createNewChatLockThread: () => void;
  deleteChatLockThread: (threadId: string) => void;
  stopChatLockStream: () => void;
  clearChatLockChat: () => void;
  dismissChatLockError: () => void;

  // Shared authenticated transport
  apiRequest: (url: string, init?: RequestInit) => Promise<Response>;
  sendWsMessage: (payload: Record<string, unknown>) => boolean;
  subscribeWsMessage: (handler: (msg: Record<string, unknown>) => void) => () => void;

  // Notifications
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<Language>('mn');
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [activePage, setActivePageState] = useState<PageId>('home');
  const [preferredPlayMode, setPreferredPlayMode] = useState<MatchMode>('competitive_5v5');
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  useEffect(() => {
    ensureAudioUnlockListeners();
  }, []);

  const toggleSound = () => {
    unlockAudioContext();
    setSoundEnabledState((prev) => {
      const next = !prev;
      persistSoundEnabled(next);
      if (next) {
        window.setTimeout(() => playAcceptClickSound(), 0);
      }
      return next;
    });
  };

  // Bearer token held strictly in React memory (never localStorage/sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const currentUserRef = useRef<PlayerProfile | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsListenersRef = useRef<Set<(msg: Record<string, unknown>) => void>>(new Set());
  const [currentUser, setCurrentUser] = useState<PlayerProfile | null>(null);
  currentUserRef.current = currentUser;
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [kickedBanner, setKickedBanner] = useState<string | null>(null);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [chatLockThreads, setChatLockThreads] = useState<ChatLockThread[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('mf_chatlock_threads_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ChatLockThread[];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages) && t.messages.length > 0)
        .slice(0, 15)
        .map((t) => ({
          ...t,
          messages: t.messages.map((m) => ({ ...m, isStreaming: false })),
        }));
    } catch {
      return [];
    }
  });
  const [activeChatLockThreadId, setActiveChatLockThreadId] = useState<string | null>(null);
  const [chatLockMode, setChatLockMode] = useState<ChatLockMode>('general');
  const [chatLockMessages, setChatLockMessages] = useState<ChatLockMessage[]>([]);
  const [chatLockStreaming, setChatLockStreaming] = useState(false);
  const [chatLockError, setChatLockError] = useState<string | null>(null);
  const chatLockAbortRef = useRef<AbortController | null>(null);
  const chatLockMessagesRef = useRef<ChatLockMessage[]>([]);
  chatLockMessagesRef.current = chatLockMessages;
  const activeChatLockThreadIdRef = useRef<string | null>(null);
  activeChatLockThreadIdRef.current = activeChatLockThreadId;
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    envConfigured: false,
    claimed: false,
  });

  const [serverState, setServerState] = useState<ServerStatePayload>({
    players: [],
    teams: [],
    teamInvites: [],
    teamJoinRequests: [],
    matches: [],
    tournaments: [],
    seasons: [],
    reports: [],
    lobbies: [],
    queue: [],
    news: [],
    shopItems: [],
    shopOrders: [],
    adminCommandLogs: [],
    adminAuditLogs: [],
    onlinePlayerIds: [],
    xpTransactions: [],
    playerMissions: [],
    playerInventory: [],
    subscriptions: [],
    verificationRequests: [],
    standoffAccounts: [],
    standoffAccountProvider: {
      providerConfigured: false,
      providerName: null,
      activeProviderId: null,
      activeMode: 'manual_only',
      manualSubmissionAllowed: true,
    },
    friendRequests: [],
    friendIds: [],
    blockedIds: [],
    conversations: [],
    notifications: [],
    aiModeratorConfig: null,
    aiModerationLogs: [],
  });

  const sendWsAuth = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && tokenRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
    }
  }, []);

  const sendWsMessage = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const subscribeWsMessage = useCallback(
    (handler: (msg: Record<string, unknown>) => void) => {
      wsListenersRef.current.add(handler);
      return () => {
        wsListenersRef.current.delete(handler);
      };
    },
    []
  );

  const apiFetch = useCallback(async (url: string, init: RequestInit = {}) => {
    const targetUrl = buildApiUrl(url);
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    headers.set('X-Requested-With', 'Standoff2Faceit');
    if (tokenRef.current) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
    }
    return fetch(targetUrl, {
      ...init,
      headers,
      credentials: isCrossOriginApi() ? 'include' : 'same-origin',
    });
  }, []);

  const applySyncedState = useCallback(
    (
      next: ServerStatePayload,
      userOverride?: PlayerProfile | null,
      options?: { fromWs?: boolean }
    ) => {
      if (typeof next.serverTime === 'number') {
        setServerOffsetMs(next.serverTime - Date.now());
      }
      const keepPrivate = Boolean(options?.fromWs && (tokenRef.current || currentUserRef.current));
      setServerState((prev) => ({
        ...next,
        seasons: next.seasons ?? prev.seasons ?? [],
        playerInventory: next.playerInventory ?? prev.playerInventory ?? [],
        onlinePlayerIds: next.onlinePlayerIds ?? prev.onlinePlayerIds ?? [],
        teamInvites: keepPrivate ? prev.teamInvites ?? [] : next.teamInvites ?? [],
        teamJoinRequests: keepPrivate ? prev.teamJoinRequests ?? [] : next.teamJoinRequests ?? [],
        notifications: keepPrivate ? prev.notifications : next.notifications ?? [],
        reports: keepPrivate ? prev.reports : next.reports ?? [],
        shopOrders: keepPrivate ? prev.shopOrders ?? [] : next.shopOrders ?? [],
        adminCommandLogs: options?.fromWs
          ? prev.adminCommandLogs ?? []
          : next.adminCommandLogs ?? [],
        adminAuditLogs: keepPrivate ? prev.adminAuditLogs ?? [] : next.adminAuditLogs ?? [],
        xpTransactions: keepPrivate ? prev.xpTransactions ?? [] : next.xpTransactions ?? [],
        playerMissions: keepPrivate ? prev.playerMissions ?? [] : next.playerMissions ?? [],
        subscriptions: keepPrivate ? prev.subscriptions ?? [] : next.subscriptions ?? [],
        verificationRequests: keepPrivate
          ? prev.verificationRequests ?? []
          : next.verificationRequests ?? [],
        friendRequests: keepPrivate ? prev.friendRequests ?? [] : next.friendRequests ?? [],
        friendIds: keepPrivate ? prev.friendIds ?? [] : next.friendIds ?? [],
        blockedIds: keepPrivate ? prev.blockedIds ?? [] : next.blockedIds ?? [],
        conversations: keepPrivate ? prev.conversations ?? [] : next.conversations ?? [],
        aiModeratorConfig: keepPrivate
          ? prev.aiModeratorConfig ?? null
          : next.aiModeratorConfig ?? null,
        aiModerationLogs: keepPrivate
          ? prev.aiModerationLogs ?? []
          : next.aiModerationLogs ?? [],
      }));
      setCurrentUser((prevUser) => {
        const targetUser = userOverride !== undefined ? userOverride : prevUser;
        if (!targetUser) return null;
        const fresh = next.players.find((p) => p.id === targetUser.id);
        if (!fresh) return targetUser;
        if (!fresh.email && targetUser.email) {
          return { ...fresh, email: targetUser.email };
        }
        return fresh;
      });
    },
    []
  );

  const refreshState = useCallback(async () => {
    try {
      const [stateRes, adminRes] = await Promise.all([
        apiFetch('/api/state'),
        apiFetch('/api/auth/admin-status'),
      ]);
      if (stateRes.ok) {
        const data = (await stateRes.json()) as {
          user: PlayerProfile | null;
          wsToken?: string | null;
          state: ServerStatePayload;
        };
        if (data.wsToken && !tokenRef.current) {
          tokenRef.current = data.wsToken;
          sendWsAuth();
        }
        applySyncedState(data.state, data.user);
      }
      if (adminRes.ok) {
        const aData = (await adminRes.json()) as AdminStatus;
        setAdminStatus(aData);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingInitial(false);
    }
  }, [apiFetch, applySyncedState, sendWsAuth]);

  const refreshStateRef = useRef(refreshState);
  refreshStateRef.current = refreshState;

  useEffect(() => {
    void refreshState();
    void testFirestoreConnection();
  }, [refreshState]);

  useEffect(() => {
    if (!currentUser) return;
    const mySo2 =
      serverState.standoffAccounts?.find((sa) => sa.userId === currentUser.id) ?? null;
    void syncSignedInUserToFirestore(currentUser, mySo2);
  }, [
    currentUser?.id,
    currentUser?.username,
    currentUser?.avatarUrl,
    currentUser?.equippedFrameId,
    currentUser?.equippedBadgeId,
    currentUser?.standoffId,
    currentUser?.isVerifiedPlayer,
    currentUser?.isPremium,
    serverState.standoffAccounts,
  ]);

  // Real-time WebSocket synchronization for 10-player lobbies & Ready Check
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;
    let reconnectAttempt = 0;

    const connect = () => {
      if (disposed) return;
      ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempt = 0;
        setWsConnected(true);
        sendWsAuth();
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as Record<string, unknown> & {
            type?: string;
            state?: ServerStatePayload;
          };
          if (msg.type === 'state:sync' && msg.state) {
            applySyncedState(msg.state, undefined, { fromWs: true });
            if (tokenRef.current || currentUserRef.current) {
              void refreshStateRef.current();
            }
            return;
          }
          for (const listener of wsListenersRef.current) {
            try {
              listener(msg);
            } catch {
              // Ignore listener errors
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setWsConnected(false);
        if (!disposed) {
          const delayMs = Math.min(30_000, 2000 * Math.pow(2, reconnectAttempt));
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          reconnectTimer = window.setTimeout(connect, delayMs);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [applySyncedState, sendWsAuth]);

  // Detect if current user was auto-kicked from a lobby or transitioned into a started match
  const prevInLobbyRef = useRef<string | null>(null);
  const lobbySoundSnapRef = useRef<{
    lobbyId: string | null;
    status: string | null;
    slotsCount: number;
    readyCount: number;
  }>({
    lobbyId: null,
    status: null,
    slotsCount: 0,
    readyCount: 0,
  });
  const lastMatchSoundKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentUser) {
      prevInLobbyRef.current = null;
      lobbySoundSnapRef.current = { lobbyId: null, status: null, slotsCount: 0, readyCount: 0 };
      return;
    }

    const joinedLobby = serverState.lobbies.find((l) =>
      l.slots.some((s) => s.playerId === currentUser.id)
    );

    if (joinedLobby) {
      const prevSnap = lobbySoundSnapRef.current;
      const readyCount = joinedLobby.slots.filter((s) => s.ready).length;

      if (!loadingInitial) {
        if (
          joinedLobby.status === 'ready_check' &&
          (prevSnap.lobbyId !== joinedLobby.id || prevSnap.status !== 'ready_check')
        ) {
          playMatchFoundSound();
        } else if (
          joinedLobby.status === 'started' &&
          joinedLobby.matchId &&
          (prevSnap.lobbyId !== joinedLobby.id || prevSnap.status !== 'started')
        ) {
          lastMatchSoundKeyRef.current = `${joinedLobby.matchId}:started`;
          playMatchStartSound();
        } else if (prevSnap.lobbyId === joinedLobby.id) {
          if (joinedLobby.status === 'waiting' && joinedLobby.slots.length > prevSnap.slotsCount) {
            playLobbyJoinSound();
          } else if (joinedLobby.status === 'ready_check' && readyCount > prevSnap.readyCount) {
            playAcceptClickSound();
          }
        } else if (joinedLobby.status === 'waiting') {
          playLobbyJoinSound();
        }
      }

      lobbySoundSnapRef.current = {
        lobbyId: joinedLobby.id,
        status: joinedLobby.status,
        slotsCount: joinedLobby.slots.length,
        readyCount,
      };
      prevInLobbyRef.current = joinedLobby.id;
      if (joinedLobby.status === 'started' && joinedLobby.matchId) {
        setActiveMatchId(joinedLobby.matchId);
      }
      return;
    }

    if (prevInLobbyRef.current) {
      const priorLobby = serverState.lobbies.find((l) => l.id === prevInLobbyRef.current);
      if (priorLobby && priorLobby.kickedPlayerIds.includes(currentUser.id)) {
        if (!loadingInitial) {
          playErrorOrKickSound();
        }
        setKickedBanner(
          `You were automatically removed from "${priorLobby.name}" because you did not click Accept before the Ready Check timer expired.`
        );
      }
      prevInLobbyRef.current = null;
    }
    lobbySoundSnapRef.current = { lobbyId: null, status: null, slotsCount: 0, readyCount: 0 };
  }, [serverState.lobbies, currentUser, loadingInitial]);

  const currentLobby =
    currentUser
      ? serverState.lobbies.find(
          (l) => l.status !== 'started' && l.slots.some((s) => s.playerId === currentUser.id)
        ) ?? null
      : null;

  const currentQueueEntry =
    currentUser && Array.isArray(serverState.queue)
      ? serverState.queue.find((q) => q.playerId === currentUser.id) ?? null
      : null;

  const activeMatch =
    serverState.matches.find((m) => m.id === activeMatchId) ?? null;

  const prevActiveMatchPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    if (loadingInitial || !activeMatch) {
      prevActiveMatchPhaseRef.current = activeMatch
        ? `${activeMatch.id}:${activeMatch.status}`
        : null;
      return;
    }
    const nextKey = `${activeMatch.id}:${activeMatch.status}`;
    const prevKey = prevActiveMatchPhaseRef.current;
    prevActiveMatchPhaseRef.current = nextKey;

    if (prevKey === nextKey) return;

    const isStartEvent =
      activeMatch.status === 'ready' ||
      activeMatch.status === 'in_progress' ||
      (!prevKey && ['draft', 'veto', 'ready', 'in_progress'].includes(activeMatch.status));

    const alreadyPlayedFromLobby =
      lastMatchSoundKeyRef.current === `${activeMatch.id}:started` &&
      ['draft', 'veto'].includes(activeMatch.status);

    if (isStartEvent && !alreadyPlayedFromLobby) {
      lastMatchSoundKeyRef.current = nextKey;
      playMatchStartSound();
    }
  }, [activeMatch, loadingInitial]);

  const setActivePage = (page: PageId) => {
    if (page !== 'profile') {
      setInspectedPlayerId(null);
    }
    setActivePageState(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPlayerProfile = (playerId: string) => {
    setInspectedPlayerId(playerId);
    setActivePageState('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const signOut = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    void signOutFirebaseClient();
    tokenRef.current = null;
    setCurrentUser(null);
    setActiveMatchId(null);
    setActivePage('login');
  };

  const updateProfile = async (
    updates: Partial<Pick<PlayerProfile, 'username' | 'standoffId' | 'avatarUrl' | 'region'>>
  ): Promise<ActionResult> => {
    const res = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = (await res.json()) as { user?: PlayerProfile; error?: string };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Could not update profile.' };
    }
    setCurrentUser(data.user);
    return { ok: true };
  };

  const completeOAuthExchange = useCallback(
    async (oneTimeCode: string): Promise<ActionResult> => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await apiFetch('/api/auth/oauth-exchange', {
          method: 'POST',
          body: JSON.stringify({ oneTimeCode }),
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: PlayerProfile;
          token?: string;
          error?: string;
        };
        if (!res.ok || !data.user || !data.token) {
          return { ok: false, error: data.error ?? 'OAuth login verification failed.' };
        }
        tokenRef.current = data.token;
        sendWsAuth();
        setCurrentUser(data.user);
        setAuthRedirectError(null);
        await Promise.race([
          refreshStateRef.current(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
        ]);
        return { ok: true };
      } catch (err: unknown) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        return {
          ok: false,
          error: isTimeout
            ? 'Google sign-in request timed out. Please try again.'
            : 'Network error completing Google sign-in.',
        };
      } finally {
        window.clearTimeout(timeout);
      }
    },
    [apiFetch, sendWsAuth]
  );

  const signInWithFirebaseGoogle = useCallback(
    async (idToken: string): Promise<ActionResult> => {
      const controller = new AbortController();
      // Allow up to 45s for Render free-tier cold starts on first login
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      try {
        const res = await apiFetch('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
          signal: controller.signal,
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isJson = contentType.includes('application/json');
        const data = isJson
          ? ((await res.json().catch(() => ({}))) as {
              user?: PlayerProfile;
              token?: string;
              error?: string;
              code?: string;
            })
          : {};
        if (!res.ok || !isJson || !data.user || !data.token) {
          const target = buildApiUrl('/api/auth/firebase-session');
          const fallbackErr = !isJson
            ? `Backend returned non-JSON response (HTTP ${res.status}) from ${target}. Check VITE_API_BASE_URL / Render server status.`
            : res.status === 404
            ? `Backend API route (${target}) was not found (404).`
            : res.status === 502 || res.status === 503
            ? `Backend server unavailable (HTTP ${res.status}). Wait a moment if Render is waking up.`
            : `Google sign-in verification failed (HTTP ${res.status}).`;
          return { ok: false, error: data.error ?? fallbackErr };
        }
        tokenRef.current = data.token;
        sendWsAuth();
        setCurrentUser(data.user);
        setAuthRedirectError(null);
        await Promise.race([
          refreshStateRef.current(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
        ]);
        return { ok: true };
      } catch (err: unknown) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        const target = buildApiUrl('/api/auth/firebase-session');
        return {
          ok: false,
          error: isTimeout
            ? 'Google verification request timed out (server may be waking up). Please retry.'
            : `Network or CORS error reaching ${target}. Check Render CORS / VITE_API_BASE_URL.`,
        };
      } finally {
        window.clearTimeout(timeout);
      }
    },
    [apiFetch, sendWsAuth]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oc = params.get('oc');
    const authErr = params.get('auth_err');
    if (oc || authErr) {
      params.delete('oc');
      params.delete('auth_err');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);

      if (oc) {
        void completeOAuthExchange(oc).then((res) => {
          if (res.ok) {
            setActivePageState('play');
          } else {
            setAuthRedirectError(res.error ?? 'Google sign-in failed.');
            setActivePageState('login');
          }
        });
      } else if (authErr) {
        setAuthRedirectError(authErr);
        setActivePageState('login');
      }
      return;
    }

    void consumeFirebaseRedirectResult().then((redirectRes) => {
      if (redirectRes.ok === true) {
        void signInWithFirebaseGoogle(redirectRes.idToken).then((sessionRes) => {
          if (sessionRes.ok) {
            setActivePageState('play');
          } else if (sessionRes.error) {
            setAuthRedirectError(sessionRes.error);
            setActivePageState('login');
          }
        });
      } else if (redirectRes.error) {
        setAuthRedirectError(redirectRes.error);
        setActivePageState('login');
      }
    });
  }, [completeOAuthExchange, signInWithFirebaseGoogle]);

  const claimAdminRole = async (passcode: string): Promise<ActionResult> => {
    const res = await apiFetch('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json()) as { user?: PlayerProfile; error?: string };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'Admin verification failed.' };
    }
    setCurrentUser(data.user);
    await refreshState();
    return { ok: true };
  };

  const connectStandoffAccount = async (input: {
    gameUid: string;
    mode?: 'provider' | 'manual';
    nickname?: string;
    avatarUrl?: string;
  }): Promise<
    ActionResult & {
      providerAvailable?: boolean;
      code?: string;
      account?: StandoffAccount;
    }
  > => {
    const res = await apiFetch('/api/standoff-account/connect', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      code?: string;
      providerAvailable?: boolean;
      account?: StandoffAccount;
    };
    if (!res.ok || !data.ok || !data.account) {
      return {
        ok: false,
        error: data.error ?? 'Could not connect Standoff 2 account.',
        code: data.code,
        providerAvailable: data.providerAvailable,
      };
    }
    await refreshState();
    return {
      ok: true,
      providerAvailable: data.providerAvailable,
      account: data.account,
    };
  };

  const refreshStandoffAccount = async (updates?: {
    nickname?: string;
    avatarUrl?: string;
  }): Promise<
    ActionResult & {
      providerAvailable?: boolean;
      code?: string;
      account?: StandoffAccount;
    }
  > => {
    const res = await apiFetch('/api/standoff-account/refresh', {
      method: 'POST',
      body: JSON.stringify(updates ?? {}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      code?: string;
      providerAvailable?: boolean;
      account?: StandoffAccount;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? 'Could not refresh Standoff 2 account.',
        code: data.code,
        providerAvailable: data.providerAvailable,
        account: data.account,
      };
    }
    await refreshState();
    return {
      ok: true,
      providerAvailable: data.providerAvailable,
      account: data.account,
    };
  };

  const disconnectStandoffAccount = async (): Promise<ActionResult> => {
    const res = await apiFetch('/api/standoff-account/disconnect', {
      method: 'DELETE',
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Could not disconnect Standoff 2 account.' };
    }
    if (currentUser?.id) {
      void removeStandoffAccountFromFirestore(currentUser.id).catch(() => {});
    }
    await refreshState();
    return { ok: true };
  };

  const joinQueue = async (mode: MatchMode, region = 'Mongolia'): Promise<ActionResult> => {
    setKickedBanner(null);
    const res = await apiFetch('/api/queue/join', {
      method: 'POST',
      body: JSON.stringify({ mode, region }),
    });
    const data = (await res.json()) as { matched?: boolean; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not join matchmaking queue.' };
    await refreshState();
    return { ok: true, matched: Boolean(data.matched) };
  };

  const leaveQueue = async (): Promise<ActionResult> => {
    const res = await apiFetch('/api/queue/leave', { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not leave queue.' };
    await refreshState();
    return { ok: true };
  };

  const createLobby = async (input: {
    name: string;
    mode: MatchMode;
    region?: string;
    selectedMap?: StandoffMapName | 'veto';
  }): Promise<ActionResult> => {
    setKickedBanner(null);
    const res = await apiFetch('/api/lobbies', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not create lobby.' };
    await refreshState();
    return { ok: true };
  };

  const joinLobby = async (lobbyId: string): Promise<ActionResult> => {
    setKickedBanner(null);
    const res = await apiFetch(`/api/lobbies/${lobbyId}/join`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not join lobby.' };
    await refreshState();
    return { ok: true };
  };

  const joinLobbyByCode = async (code: string): Promise<ActionResult> => {
    setKickedBanner(null);
    const res = await apiFetch('/api/lobbies/join-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not join lobby with that code.' };
    await refreshState();
    return { ok: true };
  };

  const leaveLobby = async (lobbyId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/lobbies/${lobbyId}/leave`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not leave lobby.' };
    await refreshState();
    return { ok: true };
  };

  const acceptLobbyReady = async (lobbyId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/lobbies/${lobbyId}/accept`, { method: 'POST' });
    const data = (await res.json()) as { match?: CompetitiveMatch; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not accept match.' };
    if (data.match) {
      setActiveMatchId(data.match.id);
    }
    await refreshState();
    return { ok: true };
  };

  const addLobbyBots = async (
    lobbyId: string,
    count: number | 'fill' = 1
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/lobbies/${lobbyId}/add-bot`, {
      method: 'POST',
      body: JSON.stringify({ count }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not add bot to lobby.' };
    await refreshState();
    return { ok: true };
  };

  const sendLobbyChat = async (lobbyId: string, text: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/lobbies/${lobbyId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to send message.' };
    await refreshState();
    return { ok: true };
  };

  const draftPlayerInMatch = async (matchId: string, playerId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/draft-pick`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    });
    const data = (await res.json()) as { error?: string; match?: CompetitiveMatch };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not draft player.' };
    if (data.match) {
      setServerState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => (m.id === matchId ? data.match! : m)),
      }));
    } else {
      await refreshState();
    }
    return { ok: true };
  };

  const banMapInMatch = async (matchId: string, mapName: StandoffMapName): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/ban-map`, {
      method: 'POST',
      body: JSON.stringify({ mapName }),
    });
    const data = (await res.json()) as { error?: string; match?: CompetitiveMatch };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not ban map.' };
    if (data.match) {
      setServerState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => (m.id === matchId ? data.match! : m)),
      }));
    } else {
      await refreshState();
    }
    return { ok: true };
  };

  const setMatchInProgress = async (matchId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/start`, { method: 'POST' });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not start match.' };
    await refreshState();
    return { ok: true };
  };

  const sendMatchChat = async (matchId: string, text: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to send message.' };
    await refreshState();
    return { ok: true };
  };

  const setMatchStandoffLink = async (matchId: string, standoffLink: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/standoff-link`, {
      method: 'POST',
      body: JSON.stringify({ standoffLink }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to save Standoff 2 link.' };
    await refreshState();
    return { ok: true };
  };

  const submitMatchResult = async (
    matchId: string,
    teamAScore: number,
    teamBScore: number,
    proofUrl: string,
    proofImageUrl?: string,
    standoffIdImageUrl?: string
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/submit-result`, {
      method: 'POST',
      body: JSON.stringify({
        teamAScore,
        teamBScore,
        proofUrl,
        proofImageUrl,
        standoffIdImageUrl,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Result submission failed.' };
    await refreshState();
    setActiveMatchId(null);
    return { ok: true };
  };

  const scheduleMatch = async (matchId: string, scheduledAt: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduledAt }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not schedule match.' };
    await refreshState();
    return { ok: true };
  };

  const confirmMatchResult = async (matchId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/confirm-result`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not confirm result.' };
    await refreshState();
    return { ok: true };
  };

  const disputeMatch = async (matchId: string, reason: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not submit dispute.' };
    await refreshState();
    return { ok: true };
  };

  const requestMatchCancel = async (matchId: string, reason: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/cancel-request`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not send cancel request.' };
    await refreshState();
    return { ok: true };
  };

  const resolveMatchCancelRequest = async (
    matchId: string,
    action: 'approve' | 'reject',
    note?: string
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/matches/${matchId}/resolve-cancel`, {
      method: 'POST',
      body: JSON.stringify({ action, note }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not resolve cancel request.' };
    await refreshState();
    return { ok: true };
  };

  const cancelMatch = async (matchId: string, note?: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not cancel match.' };
    await refreshState();
    setActiveMatchId(null);
    return { ok: true };
  };

  const deleteMatch = async (matchId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/matches/${matchId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not delete match.' };
    if (activeMatchId === matchId) {
      setActiveMatchId(null);
    }
    setServerState((prev) => ({
      ...prev,
      matches: prev.matches.filter((m) => m.id !== matchId),
    }));
    await refreshState();
    return { ok: true };
  };

  const clearMatches = async (
    filter:
      | 'all'
      | 'active'
      | 'scheduled'
      | 'pending_verification'
      | 'disputed'
      | 'verified'
      | 'cancelled' = 'all'
  ): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/matches/clear', {
      method: 'POST',
      body: JSON.stringify({ filter }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not clear matches.' };
    setActiveMatchId(null);
    await refreshState();
    return { ok: true };
  };

  const resolveMatchDispute = async (
    matchId: string,
    input: {
      action: 'verify' | 'cancel';
      teamAScore?: number;
      teamBScore?: number;
      mvpPlayerId?: string;
      note?: string;
    }
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/matches/${matchId}/resolve-dispute`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not resolve dispute.' };
    await refreshState();
    return { ok: true };
  };

  const clearActiveMatch = () => setActiveMatchId(null);
  const setActiveMatchById = (matchId: string) => setActiveMatchId(matchId);

  const createTeam = async (input: {
    name: string;
    tag: string;
    region: string;
    emblemUrl: string;
    description?: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/teams', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not create team.' };
    await refreshState();
    return { ok: true };
  };

  const updateTeamInfo = async (
    teamId: string,
    updates: { description?: string; emblemUrl?: string }
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not update team info.' };
    await refreshState();
    return { ok: true };
  };

  const updateTeamMemberRole = async (
    teamId: string,
    memberId: string,
    role: TeamRole
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}/role`, {
      method: 'POST',
      body: JSON.stringify({ memberId, role }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not update team role.' };
    await refreshState();
    return { ok: true };
  };

  const joinTeam = async (teamId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}/join`, { method: 'POST' });
    const data = (await res.json()) as { error?: string; pending?: boolean };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not send join request.' };
    await refreshState();
    return { ok: true, pending: Boolean(data.pending) };
  };

  const respondToTeamJoinRequest = async (
    requestId: string,
    approve: boolean
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/join-requests/${requestId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ approve }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not respond to join request.' };
    await refreshState();
    return { ok: true };
  };

  const cancelTeamJoinRequest = async (requestId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/join-requests/${requestId}`, {
      method: 'DELETE',
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not cancel join request.' };
    await refreshState();
    return { ok: true };
  };

  const leaveTeam = async () => {
    await apiFetch('/api/teams/leave', { method: 'POST' });
    await refreshState();
  };

  const kickTeamMember = async (teamId: string, memberId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}/kick`, {
      method: 'POST',
      body: JSON.stringify({ memberId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not kick member.' };
    await refreshState();
    return { ok: true };
  };

  const transferTeamCaptain = async (teamId: string, memberId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}/transfer-captain`, {
      method: 'POST',
      body: JSON.stringify({ memberId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not transfer captaincy.' };
    await refreshState();
    return { ok: true };
  };

  const disbandTeam = async (teamId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not disband team.' };
    await refreshState();
    return { ok: true };
  };

  const invitePlayerToTeam = async (teamId: string, target: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not send team invite.' };
    await refreshState();
    return { ok: true };
  };

  const respondToTeamInvite = async (inviteId: string, accept: boolean): Promise<ActionResult> => {
    const res = await apiFetch(`/api/teams/invites/${inviteId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not respond to invite.' };
    await refreshState();
    return { ok: true };
  };

  const registerTeamForTournament = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/tournaments/${tournamentId}/register`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Registration failed.' };
    await refreshState();
    return { ok: true };
  };

  const unregisterTeamFromTournament = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/tournaments/${tournamentId}/unregister`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Withdrawal failed.' };
    await refreshState();
    return { ok: true };
  };

  const registerSoloForTournament = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/tournaments/${tournamentId}/register-solo`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Solo registration failed.' };
    await refreshState();
    return { ok: true };
  };

  const unregisterSoloFromTournament = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/tournaments/${tournamentId}/unregister-solo`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Withdrawal failed.' };
    await refreshState();
    return { ok: true };
  };

  const createTournament = async (input: {
    title: string;
    format: string;
    prizePool: string;
    maxTeams?: number;
    mode?: MatchMode;
    description?: string;
    bracketType?: 'single_elimination' | 'double_elimination';
    registrationMode?: 'team' | 'solo' | 'both';
    logoUrl?: string;
    rules?: string;
    registrationDeadline?: string;
    startsAt?: string;
    requireApproval?: boolean;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/tournaments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not create tournament.' };
    await refreshState();
    return { ok: true };
  };

  const approveTournamentTeam = async (
    tournamentId: string,
    teamId: string,
    approve: boolean
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}/approve-team`, {
      method: 'POST',
      body: JSON.stringify({ teamId, approve }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not update approval status.' };
    await refreshState();
    return { ok: true };
  };

  const disqualifyTournamentTeam = async (
    tournamentId: string,
    teamId: string,
    reason: string
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}/disqualify`, {
      method: 'POST',
      body: JSON.stringify({ teamId, reason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not disqualify team.' };
    await refreshState();
    return { ok: true };
  };

  const setTournamentMvp = async (tournamentId: string, playerId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}/set-mvp`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not set tournament MVP.' };
    await refreshState();
    return { ok: true };
  };

  const startTournamentBracket = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}/start`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not start bracket.' };
    await refreshState();
    return { ok: true };
  };

  const advanceTournamentMatchup = async (
    tournamentId: string,
    matchupId: string,
    winnerTeamId: string,
    scoreA?: number | null,
    scoreB?: number | null
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}/advance`, {
      method: 'POST',
      body: JSON.stringify({ matchupId, winnerTeamId, scoreA, scoreB }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not advance bracket.' };
    await refreshState();
    return { ok: true };
  };

  const deleteTournament = async (tournamentId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/tournaments/${tournamentId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not delete tournament.' };
    await refreshState();
    return { ok: true };
  };

  const claimMission = async (missionId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/progression/missions/${missionId}/claim`, { method: 'POST' });
    const data = (await res.json()) as { player?: PlayerProfile; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not claim mission reward.' };
    if (data.player) setCurrentUser(data.player);
    await refreshState();
    return { ok: true };
  };

  const equipInventoryItem = async (input: {
    slot: 'badge' | 'frame' | 'decoration' | 'trophies';
    itemId?: string | null;
    trophyIds?: string[];
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/inventory/equip', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { player?: PlayerProfile; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not equip inventory item.' };
    if (data.player) setCurrentUser(data.player);
    await refreshState();
    return { ok: true };
  };

  const createSeason = async (input: {
    name: string;
    seasonNumber?: number;
    rankResetRule: SeasonRankResetRule;
    startsAt?: string;
    endsAt?: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/seasons', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not create season.' };
    await refreshState();
    return { ok: true };
  };

  const startSeason = async (seasonId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/seasons/${seasonId}/start`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not start season.' };
    await refreshState();
    return { ok: true };
  };

  const endSeason = async (
    seasonId: string,
    input?: { rankResetRule?: SeasonRankResetRule; distributeRewards?: boolean }
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/seasons/${seasonId}/end`, {
      method: 'POST',
      body: JSON.stringify(input ?? {}),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not end season.' };
    await refreshState();
    return { ok: true };
  };

  const requestPremiumCheckout = async (
    planId: string
  ): Promise<ActionResult & { subscription?: SubscriptionRecord }> => {
    const res = await apiFetch('/api/premium/request-checkout', {
      method: 'POST',
      body: JSON.stringify({ planId }),
    });
    const data = (await res.json()) as { subscription?: SubscriptionRecord; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Checkout request failed.' };
    await refreshState();
    return { ok: true, subscription: data.subscription };
  };

  const cancelPremiumCheckout = async (): Promise<ActionResult> => {
    const res = await apiFetch('/api/premium/cancel', { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not cancel request.' };
    await refreshState();
    return { ok: true };
  };

  const authorizePremium = async (input: {
    playerId?: string;
    subscriptionId?: string;
    action: 'activate' | 'revoke';
    days?: number;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/premium/authorize', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Authorization failed.' };
    await refreshState();
    return { ok: true };
  };

  const submitPlayerVerification = async (input: {
    standoffId?: string;
    proofImageUrl: string;
    verificationCode?: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/verification/submit', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Verification submission failed.' };
    await refreshState();
    return { ok: true };
  };

  const reviewPlayerVerification = async (
    requestId: string,
    approve: boolean,
    note?: string
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/verification/${requestId}/review`, {
      method: 'POST',
      body: JSON.stringify({ approve, note }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Review failed.' };
    await refreshState();
    return { ok: true };
  };

  const grantAdminXpOrAward = async (input: {
    playerId: string;
    xpAmount?: number;
    itemId?: string;
    reason?: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/xp-award', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Award failed.' };
    await refreshState();
    return { ok: true };
  };

  const requestAiRecommendation = async (
    focus: AiAdvisorFocus,
    matchId?: string
  ): Promise<ActionResult & { recommendation?: AiRecommendation }> => {
    try {
      const res = await apiFetch('/api/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({
          focus,
          language,
          matchId: matchId ?? '',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        recommendation?: AiRecommendation;
        error?: string;
      };
      if (!res.ok || !data.recommendation) {
        return {
          ok: false,
          error:
            data.error ??
            (language === 'mn'
              ? 'AI зөвлөгөө авахад алдаа гарлаа.'
              : 'Could not generate AI recommendation.'),
        };
      }
      return { ok: true, recommendation: data.recommendation };
    } catch {
      return {
        ok: false,
        error:
          language === 'mn'
            ? 'Сервертэй холбогдож чадсангүй.'
            : 'Could not reach server for AI recommendation.',
      };
    }
  };

  const updateAiModeratorConfig = async (
    updates: Partial<AiModeratorConfig>
  ): Promise<ActionResult & { config?: AiModeratorConfig }> => {
    const res = await apiFetch('/api/admin/ai-moderator/config', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    const data = (await res.json().catch(() => ({}))) as {
      config?: AiModeratorConfig;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Failed to update AI Moderator config.' };
    }
    await refreshState();
    return { ok: true, config: data.config };
  };

  const scanTextWithAiModerator = async (
    text: string
  ): Promise<
    ActionResult & {
      result?: {
        decision: 'allow' | 'warn' | 'block' | 'auto_mute';
        severity: 'low' | 'medium' | 'high' | 'critical';
        confidence: number;
        category: string;
        reasonMn: string;
        reasonEn: string;
        model: string;
      };
    }
  > => {
    const res = await apiFetch('/api/admin/ai-moderator/scan-text', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      result?: {
        decision: 'allow' | 'warn' | 'block' | 'auto_mute';
        severity: 'low' | 'medium' | 'high' | 'critical';
        confidence: number;
        category: string;
        reasonMn: string;
        reasonEn: string;
        model: string;
      };
      error?: string;
    };
    if (!res.ok || !data.result) {
      return { ok: false, error: data.error ?? 'AI Moderator scan failed.' };
    }
    await refreshState();
    return { ok: true, result: data.result };
  };

  const analyzeReportWithAi = async (
    reportId: string
  ): Promise<ActionResult & { triage?: ReportAiTriage }> => {
    const res = await apiFetch(`/api/admin/ai-moderator/analyze-report/${reportId}`, {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as {
      triage?: ReportAiTriage;
      error?: string;
    };
    if (!res.ok || !data.triage) {
      return { ok: false, error: data.error ?? 'AI report triage failed.' };
    }
    await refreshState();
    return { ok: true, triage: data.triage };
  };

  const analyzeMatchWithAi = async (
    matchId: string
  ): Promise<ActionResult & { analysis?: MatchAiAudit }> => {
    const res = await apiFetch(`/api/admin/ai-moderator/analyze-match/${matchId}`, {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as {
      analysis?: MatchAiAudit;
      error?: string;
    };
    if (!res.ok || !data.analysis) {
      return { ok: false, error: data.error ?? 'AI match audit failed.' };
    }
    await refreshState();
    return { ok: true, analysis: data.analysis };
  };

  const runAiModeratorSweep = async (): Promise<
    ActionResult & { scannedReports?: number; scannedMatches?: number }
  > => {
    const res = await apiFetch('/api/admin/ai-moderator/run-sweep', {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as {
      scannedReports?: number;
      scannedMatches?: number;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error ?? 'AI Moderator sweep failed.',
        scannedReports: data.scannedReports,
        scannedMatches: data.scannedMatches,
      };
    }
    await refreshState();
    return {
      ok: true,
      scannedReports: data.scannedReports ?? 0,
      scannedMatches: data.scannedMatches ?? 0,
    };
  };

  const resolveAiModerationLog = async (
    logId: string,
    action: 'ban_player' | 'dismiss'
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/ai-moderator/logs/${logId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Failed to resolve AI moderation log.' };
    }
    await refreshState();
    return { ok: true };
  };

  const analyzePlayerWithAi = async (
    playerId: string
  ): Promise<ActionResult & { audit?: AiPlayerRiskAudit }> => {
    const res = await apiFetch(`/api/admin/ai-moderator/analyze-player/${playerId}`, {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as {
      audit?: AiPlayerRiskAudit;
      error?: string;
    };
    if (!res.ok || !data.audit) {
      return { ok: false, error: data.error ?? 'AI player conduct analysis failed.' };
    }
    await refreshState();
    return { ok: true, audit: data.audit };
  };

  const performAiPlayerAction = async (
    playerId: string,
    action: 'unmute' | 'mute' | 'reset_trust',
    durationMinutes?: number
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/ai-moderator/players/${playerId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, durationMinutes }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Failed to perform AI player action.' };
    }
    await refreshState();
    return { ok: true };
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const serializable = chatLockThreads.slice(0, 15).map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({
          ...m,
          isStreaming: false,
          attachments: m.attachments?.map((a) => ({
            id: a.id,
            name: a.name,
            mimeType: a.mimeType,
            size: a.size,
            kind: a.kind,
            previewUrl: a.kind === 'image' && (a.previewUrl?.length ?? 0) < 180000 ? a.previewUrl : undefined,
            textContent: a.kind === 'text' ? a.textContent?.slice(0, 4000) : undefined,
          })),
        })),
      }));
      window.localStorage.setItem('mf_chatlock_threads_v1', JSON.stringify(serializable));
    } catch {
      // ignore quota/storage errors
    }
  }, [chatLockThreads]);

  const syncThreadMessages = useCallback((threadId: string, nextMessages: ChatLockMessage[]) => {
    const cleanMessages = nextMessages.map((m) => ({ ...m, isStreaming: false }));
    const firstUser = cleanMessages.find((m) => m.role === 'user');
    const titleBase =
      firstUser?.text.trim() ||
      (firstUser?.attachments?.[0]?.name ? `📎 ${firstUser.attachments[0].name}` : 'ChatLock');
    const title = titleBase.length > 44 ? `${titleBase.slice(0, 44)}…` : titleBase;
    const nowIso = new Date().toISOString();
    setChatLockThreads((prev) => {
      const existingIdx = prev.findIndex((t) => t.id === threadId);
      const updatedThread: ChatLockThread = {
        id: threadId,
        title,
        updatedAt: nowIso,
        messages: cleanMessages,
      };
      if (existingIdx >= 0) {
        const rest = prev.filter((t) => t.id !== threadId);
        return [updatedThread, ...rest].slice(0, 15);
      }
      return [updatedThread, ...prev].slice(0, 15);
    });
  }, []);

  const stopChatLockStream = () => {
    if (chatLockAbortRef.current) {
      chatLockAbortRef.current.abort();
      chatLockAbortRef.current = null;
    }
    setChatLockStreaming(false);
    setChatLockMessages((prev) => {
      const next = prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m));
      if (activeChatLockThreadIdRef.current && next.length > 0) {
        syncThreadMessages(activeChatLockThreadIdRef.current, next);
      }
      return next;
    });
  };

  const createNewChatLockThread = () => {
    stopChatLockStream();
    setActiveChatLockThreadId(null);
    setChatLockMessages([]);
    setChatLockError(null);
  };

  const selectChatLockThread = (threadId: string) => {
    const target = chatLockThreads.find((t) => t.id === threadId);
    if (!target) return;
    stopChatLockStream();
    setActiveChatLockThreadId(target.id);
    setChatLockMessages(target.messages.map((m) => ({ ...m, isStreaming: false })));
    setChatLockError(null);
  };

  const deleteChatLockThread = (threadId: string) => {
    if (activeChatLockThreadIdRef.current === threadId) {
      stopChatLockStream();
      setActiveChatLockThreadId(null);
      setChatLockMessages([]);
      setChatLockError(null);
    }
    setChatLockThreads((prev) => prev.filter((t) => t.id !== threadId));
  };

  const clearChatLockChat = () => {
    createNewChatLockThread();
  };

  const streamChatLockConversation = async (
    baseMessages: ChatLockMessage[],
    threadId: string,
    matchId?: string,
    modeOverride?: ChatLockMode
  ): Promise<void> => {
    const nowIso = new Date().toISOString();
    const assistantMsgId = `cl-a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assistantPlaceholder: ChatLockMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      createdAt: nowIso,
      isStreaming: true,
    };

    const validHistory = baseMessages
      .filter((m) => !m.isError && (m.text.trim() || (m.attachments && m.attachments.length > 0)))
      .slice(-20);

    const historyToSend = validHistory.map((m, idx) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      text: m.text,
      attachments:
        idx >= validHistory.length - 4 && m.attachments?.length
          ? m.attachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              kind: a.kind,
              dataBase64: a.dataBase64,
              textContent: a.textContent,
            }))
          : undefined,
    }));

    const initialList = [...baseMessages, assistantPlaceholder];
    setChatLockError(null);
    setChatLockStreaming(true);
    setChatLockMessages(initialList);

    const abortController = new AbortController();
    chatLockAbortRef.current = abortController;

    const finishWithError = (errMsg: string) => {
      setChatLockError(errMsg);
      setChatLockMessages((prev) => {
        const next = prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text: m.text.trim() ? m.text : errMsg,
                isStreaming: false,
                isError: !m.text.trim(),
              }
            : m
        );
        syncThreadMessages(threadId, next);
        return next;
      });
    };

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        signal: abortController.signal,
        body: JSON.stringify({
          language,
          mode: modeOverride ?? chatLockMode,
          matchId: matchId ?? activeMatch?.id ?? '',
          messages: historyToSend,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        let errText =
          res.status === 404
            ? language === 'mn'
              ? 'ChatLock AI API (/api/ai/chat) олдсонгүй (404). Backend deployment-ээ шалгана уу.'
              : 'ChatLock AI API (/api/ai/chat) returned 404.'
            : language === 'mn'
            ? 'ChatLock-оос хариу авахад алдаа гарлаа.'
            : 'Could not reach ChatLock right now.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) errText = data.error;
        } catch {
          // ignore JSON parse failure
        }
        finishWithError(errText);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      const processBlock = (block: string) => {
        const lines = block.split('\n');
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) return;
        const dataStr = dataLines.join('\n');
        try {
          const parsed = JSON.parse(dataStr) as { text?: string; error?: string };
          if (eventName === 'chunk' && typeof parsed.text === 'string') {
            setChatLockMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: m.text + parsed.text } : m
              )
            );
          } else if (eventName === 'error' && typeof parsed.error === 'string') {
            finishWithError(parsed.error);
          } else if (eventName === 'done') {
            setChatLockMessages((prev) => {
              const next = prev.map((m) =>
                m.id === assistantMsgId ? { ...m, isStreaming: false } : m
              );
              syncThreadMessages(threadId, next);
              return next;
            });
          }
        } catch {
          // ignore malformed SSE chunk
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let sepIndex = buffer.indexOf('\n\n');
        while (sepIndex !== -1) {
          const block = buffer.slice(0, sepIndex).trim();
          buffer = buffer.slice(sepIndex + 2);
          if (block) processBlock(block);
          sepIndex = buffer.indexOf('\n\n');
        }
      }

      if (buffer.trim()) {
        processBlock(buffer.trim());
      }

      setChatLockMessages((prev) => {
        const next = prev.map((m) =>
          m.id === assistantMsgId ? { ...m, isStreaming: false } : m
        );
        syncThreadMessages(threadId, next);
        return next;
      });
    } catch (err) {
      if (abortController.signal.aborted) {
        setChatLockMessages((prev) => {
          const next = prev.map((m) =>
            m.id === assistantMsgId ? { ...m, isStreaming: false } : m
          );
          syncThreadMessages(threadId, next);
          return next;
        });
      } else {
        const fallback =
          err instanceof Error && err.message
            ? err.message
            : language === 'mn'
            ? 'Сервертэй холбогдож чадсангүй.'
            : 'Connection failed.';
        finishWithError(fallback);
      }
    } finally {
      if (chatLockAbortRef.current === abortController) {
        chatLockAbortRef.current = null;
      }
      setChatLockStreaming(false);
    }
  };

  const sendChatLockMessage = async (
    rawText: string,
    options?: string | { matchId?: string; attachments?: ChatLockAttachment[]; mode?: ChatLockMode }
  ): Promise<void> => {
    const resolvedOpts = typeof options === 'string' ? { matchId: options } : options ?? {};
    const attachments = resolvedOpts.attachments ?? [];
    const trimmed = rawText.trim();
    if ((!trimmed && attachments.length === 0) || chatLockStreaming) return;

    const threadId =
      activeChatLockThreadIdRef.current ??
      `cl-t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!activeChatLockThreadIdRef.current) {
      setActiveChatLockThreadId(threadId);
      activeChatLockThreadIdRef.current = threadId;
    }

    const userMsg: ChatLockMessage = {
      id: `cl-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      attachments: attachments.length > 0 ? attachments : undefined,
      createdAt: new Date().toISOString(),
    };
    const nextBase = [...chatLockMessagesRef.current, userMsg];
    syncThreadMessages(threadId, nextBase);
    await streamChatLockConversation(nextBase, threadId, resolvedOpts.matchId, resolvedOpts.mode);
  };

  const editAndResendChatLockMessage = async (
    messageId: string,
    newText: string
  ): Promise<void> => {
    if (chatLockStreaming) return;
    const current = chatLockMessagesRef.current;
    const targetIdx = current.findIndex((m) => m.id === messageId && m.role === 'user');
    if (targetIdx < 0) return;

    const target = current[targetIdx];
    const trimmed = newText.trim();
    if (!trimmed && (!target.attachments || target.attachments.length === 0)) return;

    const threadId =
      activeChatLockThreadIdRef.current ??
      `cl-t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!activeChatLockThreadIdRef.current) {
      setActiveChatLockThreadId(threadId);
      activeChatLockThreadIdRef.current = threadId;
    }

    const updatedTarget: ChatLockMessage = {
      ...target,
      text: trimmed,
    };
    const nextBase = [...current.slice(0, targetIdx), updatedTarget];
    syncThreadMessages(threadId, nextBase);
    await streamChatLockConversation(nextBase, threadId, activeMatch?.id);
  };

  const regenerateLastChatLockReply = async (matchId?: string): Promise<void> => {
    if (chatLockStreaming) return;
    const current = chatLockMessagesRef.current;
    if (current.length === 0) return;

    let lastUserIdx = -1;
    for (let i = current.length - 1; i >= 0; i -= 1) {
      if (current[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;

    const threadId =
      activeChatLockThreadIdRef.current ??
      `cl-t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!activeChatLockThreadIdRef.current) {
      setActiveChatLockThreadId(threadId);
      activeChatLockThreadIdRef.current = threadId;
    }

    const baseMessages = current.slice(0, lastUserIdx + 1);
    await streamChatLockConversation(baseMessages, threadId, matchId);
  };

  const sendFriendRequest = async (target: string): Promise<ActionResult> => {
    const res = await apiFetch('/api/social/friends/request', {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not send friend request.' };
    await refreshState();
    return { ok: true };
  };

  const respondFriendRequest = async (
    requestId: string,
    accept: boolean
  ): Promise<ActionResult> => {
    const res = await apiFetch('/api/social/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, accept }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not respond to request.' };
    await refreshState();
    return { ok: true };
  };

  const removeFriend = async (friendId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/social/friends/${friendId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not remove friend.' };
    await refreshState();
    return { ok: true };
  };

  const blockPlayer = async (targetId: string): Promise<ActionResult> => {
    const res = await apiFetch('/api/social/block', {
      method: 'POST',
      body: JSON.stringify({ targetId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not block player.' };
    await refreshState();
    return { ok: true };
  };

  const unblockPlayer = async (targetId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/social/block/${targetId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not unblock player.' };
    await refreshState();
    return { ok: true };
  };

  const fetchConversationMessages = useCallback(
    async (
      conversationId: string
    ): Promise<{ ok: boolean; messages: PrivateMessageRecord[]; error?: string }> => {
      const res = await apiFetch(`/api/social/conversations/${conversationId}/messages`);
      const data = (await res.json()) as {
        messages?: PrivateMessageRecord[];
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, messages: [], error: data.error ?? 'Failed to load messages.' };
      }
      return { ok: true, messages: data.messages ?? [] };
    },
    [apiFetch]
  );

  const sendPrivateMessage = async (
    recipientId: string,
    text: string
  ): Promise<ActionResult & { conversationId?: string; message?: PrivateMessageRecord }> => {
    const res = await apiFetch('/api/social/messages', {
      method: 'POST',
      body: JSON.stringify({ recipientId, text }),
    });
    const data = (await res.json()) as {
      conversationId?: string;
      message?: PrivateMessageRecord;
      error?: string;
    };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not send message.' };
    await refreshState();
    return { ok: true, conversationId: data.conversationId, message: data.message };
  };

  const markConversationRead = useCallback(
    async (conversationId: string) => {
      await apiFetch(`/api/social/conversations/${conversationId}/read`, { method: 'POST' });
      await refreshState();
    },
    [apiFetch, refreshState]
  );

  const submitReport = async (input: {
    reportedPlayerId: string;
    matchCode: string;
    reason: string;
    details: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Report failed.' };
    await refreshState();
    return { ok: true };
  };

  const verifyMatchResult = async (
    matchId: string,
    approved: boolean,
    playerStats?: PlayerMatchStatInput[],
    teamAScore?: number,
    teamBScore?: number,
    mvpPlayerId?: string
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/matches/${matchId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ approved, playerStats, teamAScore, teamBScore, mvpPlayerId }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Verification failed.' };
    await refreshState();
    return { ok: true };
  };

  const resolveReport = async (
    reportId: string,
    status: 'resolved' | 'dismissed'
  ): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/reports/${reportId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to resolve report.' };
    await refreshState();
    return { ok: true };
  };

  const togglePlayerBan = async (playerId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/players/${playerId}/ban`, { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to update ban status.' };
    await refreshState();
    return { ok: true };
  };

  const updatePlayerRole = async (playerId: string, role: UserRole): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/players/${playerId}/role`, {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to update player role.' };
    await refreshState();
    return { ok: true };
  };

  const adjustPlayerElo = async (playerId: string, newElo: number): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/players/${playerId}/elo`, {
      method: 'POST',
      body: JSON.stringify({ elo: newElo }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Failed to adjust ELO.' };
    await refreshState();
    return { ok: true };
  };

  const publishNews = async (input: {
    category: string;
    title: string;
    summary: string;
  }): Promise<ActionResult> => {
    const res = await apiFetch('/api/admin/news', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not publish announcement.' };
    await refreshState();
    return { ok: true };
  };

  const deleteNews = async (newsId: string): Promise<ActionResult> => {
    const res = await apiFetch(`/api/admin/news/${newsId}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Could not delete announcement.' };
    await refreshState();
    return { ok: true };
  };

  const buyShopItem = async (
    itemId: string
  ): Promise<ActionResult & { player?: PlayerProfile; order?: ShopOrder }> => {
    const res = await apiFetch('/api/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      player?: PlayerProfile;
      order?: ShopOrder;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error ?? 'Purchase failed.' };
    }
    if (data.player) {
      setCurrentUser(data.player);
    }
    await refreshState();
    return { ok: true, player: data.player, order: data.order };
  };

  const equipPlayerTitle = async (title: string): Promise<ActionResult> => {
    const res = await apiFetch('/api/shop/equip-title', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      player?: PlayerProfile;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error ?? 'Could not equip title.' };
    }
    if (data.player) {
      setCurrentUser(data.player);
    }
    await refreshState();
    return { ok: true };
  };

  const runAdminCommand = async (
    command: string
  ): Promise<{ ok: boolean; output: string; log?: AdminCommandLog }> => {
    const res = await apiFetch('/api/admin/command', {
      method: 'POST',
      body: JSON.stringify({ command }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      output?: string;
      error?: string;
      log?: AdminCommandLog;
    };
    const output = data.output ?? data.error ?? 'Command execution failed.';
    if (data.log) {
      setServerState((prev) => ({
        ...prev,
        adminCommandLogs: [data.log!, ...(prev.adminCommandLogs ?? [])].slice(0, 60),
      }));
    }
    await refreshState();
    return {
      ok: Boolean(res.ok && data.ok),
      output,
      log: data.log,
    };
  };

  const markNotificationRead = async (id: string) => {
    setServerState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    }));
    if (!currentUserRef.current && !tokenRef.current) return;
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    await refreshState();
  };

  const markAllNotificationsRead = async () => {
    setServerState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
    }));
    if (!currentUserRef.current && !tokenRef.current) return;
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await refreshState();
  };

  return (
    <PlatformContext.Provider
      value={{
        language,
        setLanguage,
        soundEnabled,
        toggleSound,
        activePage,
        setActivePage,
        preferredPlayMode,
        openPlayWithMode: (mode: MatchMode) => {
          setPreferredPlayMode(mode);
          setActivePage('play');
        },
        inspectedPlayerId,
        openPlayerProfile,
        loadingInitial,
        wsConnected,
        serverOffsetMs,
        players: serverState.players,
        teams: serverState.teams,
        teamInvites: serverState.teamInvites ?? [],
        teamJoinRequests: serverState.teamJoinRequests ?? [],
        matches: serverState.matches,
        tournaments: serverState.tournaments,
        seasons: serverState.seasons ?? [],
        news: serverState.news ?? [],
        reports: serverState.reports,
        lobbies: serverState.lobbies,
        queue: serverState.queue ?? [],
        shopItems: serverState.shopItems ?? [],
        shopOrders: serverState.shopOrders ?? [],
        adminCommandLogs: serverState.adminCommandLogs ?? [],
        adminAuditLogs: serverState.adminAuditLogs ?? [],
        onlinePlayerIds: serverState.onlinePlayerIds ?? [],
        xpTransactions: serverState.xpTransactions ?? [],
        playerMissions: serverState.playerMissions ?? [],
        playerInventory: serverState.playerInventory ?? [],
        subscriptions: serverState.subscriptions ?? [],
        verificationRequests: serverState.verificationRequests ?? [],
        standoffAccounts: serverState.standoffAccounts ?? [],
        standoffAccountProvider: serverState.standoffAccountProvider ?? {
          providerConfigured: false,
          providerName: null,
          activeProviderId: null,
          activeMode: 'manual_only',
          manualSubmissionAllowed: true,
        },
        friendRequests: serverState.friendRequests ?? [],
        friendIds: serverState.friendIds ?? [],
        blockedIds: serverState.blockedIds ?? [],
        conversations: serverState.conversations ?? [],
        notifications: serverState.notifications,
        aiModeratorConfig: serverState.aiModeratorConfig ?? null,
        aiModerationLogs: serverState.aiModerationLogs ?? [],
        currentUser,
        currentLobby,
        currentQueueEntry,
        activeMatch,
        kickedBanner,
        dismissKickedBanner: () => setKickedBanner(null),
        adminStatus,
        authRedirectError,
        clearAuthRedirectError: () => setAuthRedirectError(null),
        signOut,
        updateProfile,
        completeOAuthExchange,
        signInWithFirebaseGoogle,
        claimAdminRole,
        connectStandoffAccount,
        refreshStandoffAccount,
        disconnectStandoffAccount,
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
        resolveMatchDispute,
        clearActiveMatch,
        setActiveMatchById,
        createTeam,
        updateTeamInfo,
        updateTeamMemberRole,
        joinTeam,
        respondToTeamJoinRequest,
        cancelTeamJoinRequest,
        leaveTeam,
        kickTeamMember,
        transferTeamCaptain,
        disbandTeam,
        invitePlayerToTeam,
        respondToTeamInvite,
        registerTeamForTournament,
        unregisterTeamFromTournament,
        registerSoloForTournament,
        unregisterSoloFromTournament,
        createTournament,
        approveTournamentTeam,
        disqualifyTournamentTeam,
        setTournamentMvp,
        startTournamentBracket,
        advanceTournamentMatchup,
        deleteTournament,
        claimMission,
        equipInventoryItem,
        createSeason,
        startSeason,
        endSeason,
        requestPremiumCheckout,
        cancelPremiumCheckout,
        authorizePremium,
        submitPlayerVerification,
        reviewPlayerVerification,
        grantAdminXpOrAward,
        sendFriendRequest,
        respondFriendRequest,
        removeFriend,
        blockPlayer,
        unblockPlayer,
        fetchConversationMessages,
        sendPrivateMessage,
        markConversationRead,
        submitReport,
        verifyMatchResult,
        resolveReport,
        togglePlayerBan,
        updatePlayerRole,
        adjustPlayerElo,
        publishNews,
        deleteNews,
        buyShopItem,
        equipPlayerTitle,
        runAdminCommand,
        requestAiRecommendation,
        updateAiModeratorConfig,
        scanTextWithAiModerator,
        analyzeReportWithAi,
        analyzeMatchWithAi,
        runAiModeratorSweep,
        resolveAiModerationLog,
        analyzePlayerWithAi,
        performAiPlayerAction,
        chatLockMessages,
        chatLockThreads,
        activeChatLockThreadId,
        chatLockMode,
        setChatLockMode,
        chatLockStreaming,
        chatLockError,
        sendChatLockMessage,
        editAndResendChatLockMessage,
        regenerateLastChatLockReply,
        selectChatLockThread,
        createNewChatLockThread,
        deleteChatLockThread,
        stopChatLockStream,
        clearChatLockChat,
        dismissChatLockError: () => setChatLockError(null),
        apiRequest: apiFetch,
        sendWsMessage,
        subscribeWsMessage,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
