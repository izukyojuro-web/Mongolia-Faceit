import {
  InventoryItemCategory,
  InventoryRarity,
} from '../data/esportsCatalog';

export type PageId =
  | 'home'
  | 'play'
  | 'rankings'
  | 'teams'
  | 'tournaments'
  | 'social'
  | 'shop'
  | 'profile'
  | 'chatlock'
  | 'login'
  | 'admin';

export type UserRole = 'player' | 'moderator' | 'admin';

export const OWNER_ADMIN_EMAIL = 'izukyojuro@gmail.com';

export function isOwnerAdmin(
  user: { email?: string; role?: UserRole; isAdmin?: boolean } | null | undefined
): boolean {
  return Boolean(
    user &&
      user.isAdmin === true &&
      user.role === 'admin' &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL
  );
}

export function isModerator(
  user: { role?: UserRole; isModerator?: boolean } | null | undefined
): boolean {
  return Boolean(user && user.role === 'moderator');
}

export function isStaffMember(
  user: { email?: string; role?: UserRole; isAdmin?: boolean; isModerator?: boolean } | null | undefined
): boolean {
  return isOwnerAdmin(user) || isModerator(user);
}

export function isPlayerVip(
  user: { isVip?: boolean; isPremium?: boolean; vipExpiresAt?: number | null; premiumExpiresAt?: number | null } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!user) return false;
  if (typeof user.premiumExpiresAt === 'number' && user.premiumExpiresAt > nowMs) return true;
  if (typeof user.vipExpiresAt === 'number' && user.vipExpiresAt > nowMs) return true;
  return Boolean((user.isVip && user.vipExpiresAt === undefined) || user.isPremium);
}

export type RankTier =
  | 'Mongol Challenger'
  | 'Master'
  | 'Diamond'
  | 'Platinum'
  | 'Gold'
  | 'Silver';

export interface PlayerProfile {
  id: string;
  mongolFaceitId?: string;
  email: string;
  username: string;
  standoffId: string;
  avatarUrl: string;
  elo: number;
  xp?: number;
  level?: number;
  matchesPlayed: number;
  wins: number;
  kills: number;
  deaths: number;
  role: UserRole;
  isAdmin?: boolean;
  isModerator?: boolean;
  isBanned: boolean;
  teamId: string | null;
  region: string;
  recentEloHistory: number[];
  coins?: number;
  isVip?: boolean;
  vipExpiresAt?: number | null;
  isPremium?: boolean;
  premiumExpiresAt?: number | null;
  doubleEloMatches?: number;
  eloShieldMatches?: number;
  customTitle?: string | null;
  unlockedTitles?: string[];
  isVerifiedPlayer?: boolean;
  equippedBadgeId?: string | null;
  equippedFrameId?: string | null;
  equippedDecorationId?: string | null;
  showcaseTrophyIds?: string[];
  unlockedAchievementIds?: string[];
  isOnline?: boolean;
  lastSeenAt?: string;
  moderationStrikes?: number;
  trustScore?: number;
  aiMutedUntil?: string | null;
  aiRiskAudit?: AiPlayerRiskAudit | null;
}

export type TeamRole = 'owner' | 'captain' | 'player';

export interface Team {
  id: string;
  name: string;
  tag: string;
  ownerId?: string;
  captainId: string;
  emblemUrl: string;
  description?: string;
  achievements?: string[];
  memberIds: string[];
  memberRoles?: Record<string, TeamRole>;
  wins: number;
  losses: number;
  region: string;
}

export type StandoffMapName =
  | 'Sandstone'
  | 'Province'
  | 'Rust'
  | 'Zone 9'
  | 'Breeze'
  | 'Dune'
  | 'Hanami';

export interface MapInfo {
  name: StandoffMapName;
  imageUrl?: string;
  calloutFocus: string;
}

export type MatchMode =
  | 'duels_1v1'
  | 'allies_2v2'
  | 'competitive_5v5'
  | 'tournament_5v5'
  | 'solo'
  | 'team';

export function getModeMeta(
  mode: MatchMode,
  lang: 'mn' | 'en' = 'en'
): {
  label: string;
  short: string;
  maxPlayers: number;
  teamSize: number;
  description: string;
} {
  switch (mode) {
    case 'duels_1v1':
      return {
        label: '1x1 Duels',
        short: '1v1',
        maxPlayers: 2,
        teamSize: 1,
        description:
          lang === 'mn'
            ? '1v1 тулаан · 2 тоглогч'
            : '1v1 Aim Duel · 2 players total',
      };
    case 'allies_2v2':
      return {
        label: '2x2 Allies',
        short: '2v2',
        maxPlayers: 4,
        teamSize: 2,
        description:
          lang === 'mn'
            ? '2v2 хамтрагчийн тоглолт · 4 тоглогч'
            : '2v2 Wingman format · 4 players total',
      };
    case 'tournament_5v5':
      return {
        label: 'Tournament',
        short: '5v5',
        maxPlayers: 10,
        teamSize: 5,
        description:
          lang === 'mn'
            ? 'Тэмцээний дүрмээр 5v5 · 10 тоглогч'
            : 'Official tournament rules 5v5 · 10 players',
      };
    case 'team':
      return {
        label: 'Team 5v5',
        short: '5v5',
        maxPlayers: 10,
        teamSize: 5,
        description:
          lang === 'mn'
            ? 'Багийн 5v5 өрсөлдөөн · 10 тоглогч'
            : '5v5 Team format · 10 players',
      };
    case 'competitive_5v5':
    case 'solo':
    default:
      return {
        label: '5x5 Competitive',
        short: '5v5',
        maxPlayers: 10,
        teamSize: 5,
        description:
          lang === 'mn'
            ? 'Стандарт ELO 5v5 · 10 тоглогч'
            : 'Ranked ELO 5v5 · 10 players total',
      };
  }
}

export type MatchStatus =
  | 'draft'
  | 'veto'
  | 'ready'
  | 'scheduled'
  | 'in_progress'
  | 'pending_verification'
  | 'verified'
  | 'disputed'
  | 'cancelled';

export interface MatchPlayerSlot {
  playerId: string;
  username: string;
  avatarUrl: string;
  elo: number;
  teamSide: 'A' | 'B' | null;
  kills: number;
  deaths: number;
  assists: number;
  eloDelta: number;
}

export interface LobbyChatMessage {
  id: string;
  senderId: string;
  senderUsername: string;
  text: string;
  createdAt: string;
}

export interface VetoLogEntry {
  mapName: StandoffMapName;
  side: 'A' | 'B';
  byUsername: string;
  at: string;
}

export interface DraftPickLogEntry {
  playerId: string;
  username: string;
  side: 'A' | 'B';
  byUsername: string;
  pickNumber: number;
  at: string;
}

export interface QueueEntry {
  playerId: string;
  username: string;
  avatarUrl: string;
  elo: number;
  mode: MatchMode;
  region: string;
  joinedAt: number;
}

export interface PlayerMatchStatInput {
  playerId: string;
  kills: number;
  deaths: number;
  assists: number;
}

export interface CompetitiveMatch {
  id: string;
  matchCode: string;
  seasonId?: string | null;
  mode: MatchMode;
  status: MatchStatus;
  mapName: StandoffMapName | null;
  bannedMaps: StandoffMapName[];
  teamACaptainId?: string;
  teamBCaptainId?: string;
  draftTurnSide?: 'A' | 'B';
  draftOrder?: ('A' | 'B')[];
  draftPickIndex?: number;
  draftTurnEndsAt?: number | null;
  draftTurnDurationMs?: number;
  draftHistory?: DraftPickLogEntry[];
  afterDraftStatus?: 'veto' | 'ready';
  vetoTurnSide?: 'A' | 'B';
  vetoHistory?: VetoLogEntry[];
  roomCode: string;
  roomPassword: string;
  standoffLink?: string;
  serverRegion: string;
  hostPlayerId: string;
  teamAName: string;
  teamBName: string;
  teamAScore: number | null;
  teamBScore: number | null;
  proofUrl: string;
  proofImageUrl?: string;
  standoffIdImageUrl?: string;
  submittedBy: string | null;
  opponentConfirmedBy?: string | null;
  verifiedBy: string | null;
  mvpPlayerId?: string | null;
  scheduledAt?: string | null;
  disputeReason?: string | null;
  disputedBy?: string | null;
  disputeResolutionNote?: string | null;
  cancelRequestedBy?: string | null;
  cancelRequestedByUsername?: string | null;
  cancelRequestReason?: string | null;
  cancelRequestedAt?: string | null;
  cancelledBy?: string | null;
  cancelResolutionNote?: string | null;
  tournamentId?: string | null;
  tournamentMatchupId?: string | null;
  createdAt: string;
  players: MatchPlayerSlot[];
  chatMessages?: LobbyChatMessage[];
  aiAnalysis?: MatchAiAudit | null;
}

export interface LobbySlot {
  playerId: string;
  username: string;
  avatarUrl: string;
  elo: number;
  ready: boolean;
  joinedAt: number;
}

export interface CompetitiveLobby {
  id: string;
  code: string;
  name: string;
  mode: MatchMode;
  selectedMap?: StandoffMapName | 'veto' | null;
  region: string;
  hostId: string;
  hostUsername: string;
  maxPlayers: number;
  status: 'waiting' | 'ready_check' | 'started';
  readyCheckEndsAt: number | null;
  matchId: string | null;
  lastEventMessage: string | null;
  kickedPlayerIds: string[];
  kickedUsernames: string[];
  slots: LobbySlot[];
  chatMessages?: LobbyChatMessage[];
  createdAt: number;
}

export interface TournamentMatchup {
  id: string;
  roundIndex: number;
  slotIndex: number;
  bracketSide?: 'upper' | 'lower' | 'grand_final';
  teamAId: string | null;
  teamBId: string | null;
  winnerTeamId: string | null;
  matchId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  scheduledAt?: string | null;
  status: 'pending' | 'ready' | 'live' | 'completed';
}

export interface TournamentRound {
  name: string;
  matchups: TournamentMatchup[];
}

export interface DisqualifiedTeamEntry {
  teamId: string;
  reason: string;
  disqualifiedAt: string;
  byUsername: string;
}

export interface Tournament {
  id: string;
  title: string;
  format: string;
  bracketType?: 'single_elimination' | 'double_elimination';
  registrationMode?: 'team' | 'solo' | 'both';
  mode?: MatchMode;
  description?: string;
  logoUrl?: string;
  rules?: string;
  prizePool: string;
  maxTeams: number;
  registeredTeamIds: string[];
  pendingTeamIds?: string[];
  soloPlayerIds?: string[];
  disqualifiedTeams?: DisqualifiedTeamEntry[];
  requireApproval?: boolean;
  status: 'open' | 'live' | 'completed';
  registrationDeadline?: string | null;
  startsAt: string;
  region: string;
  championTeamId?: string | null;
  mvpPlayerId?: string | null;
  bracketRounds?: TournamentRound[];
  lowerBracketRounds?: TournamentRound[];
}

export interface NewsItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  publishedAt: string;
}

export interface PlayerReport {
  id: string;
  reporterId: string;
  reportedPlayerId: string;
  matchCode: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  aiTriage?: ReportAiTriage | null;
}

export type NotificationCategory =
  | 'tournament'
  | 'team_invite'
  | 'team_join_request'
  | 'match_result'
  | 'friend_request'
  | 'match_invite'
  | 'mission'
  | 'level_up'
  | 'award'
  | 'verification'
  | 'message'
  | 'system';

export interface PlatformNotification {
  id: string;
  title: string;
  body: string;
  targetPage: PageId;
  category?: NotificationCategory;
  inviteId?: string;
  joinRequestId?: string;
  teamId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface TeamInvite {
  id: string;
  teamId: string;
  teamName: string;
  teamTag: string;
  inviterId: string;
  inviterUsername: string;
  inviteeId: string;
  inviteeUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface TeamJoinRequest {
  id: string;
  teamId: string;
  teamName: string;
  teamTag: string;
  applicantId: string;
  applicantUsername: string;
  applicantAvatarUrl: string;
  applicantElo: number;
  status: 'pending' | 'approved' | 'declined';
  respondedBy?: string;
  respondedAt?: string;
  createdAt: string;
}

export type ShopItemCategory = 'membership' | 'booster' | 'cosmetic';

export interface ShopItem {
  id: string;
  category: ShopItemCategory;
  nameEn: string;
  nameMn: string;
  descEn: string;
  descMn: string;
  price: number;
  imageUrl: string;
  perkSummaryEn: string;
  perkSummaryMn: string;
  badge?: string;
}

export interface ShopOrder {
  id: string;
  playerId: string;
  username: string;
  itemId: string;
  itemTitle: string;
  price: number;
  createdAt: string;
}

export interface AdminCommandLog {
  id: string;
  command: string;
  executedBy: string;
  ok: boolean;
  output: string;
  createdAt: string;
}

export interface XpTransaction {
  id: string;
  playerId: string;
  amount: number;
  reason: string;
  sourceKey: string;
  createdAt: string;
}

export interface PlayerMissionProgress {
  missionId: string;
  periodKey: string;
  progress: number;
  claimedAt: string | null;
}

export interface PlayerInventoryEntry {
  id: string;
  playerId: string;
  itemId: string;
  category: InventoryItemCategory;
  rarity: InventoryRarity;
  source: string;
  acquiredAt: string;
}

export type SeasonRankResetRule = 'soft' | 'percent_50' | 'hard' | 'none';

export interface SeasonPlayerSnapshot {
  playerId: string;
  username: string;
  startingElo: number;
  finalElo: number;
  peakElo: number;
  matchesPlayed: number;
  wins: number;
  rankPosition?: number;
}

export interface Season {
  id: string;
  seasonNumber: number;
  name: string;
  status: 'upcoming' | 'active' | 'completed';
  rankResetRule: SeasonRankResetRule;
  startsAt: string;
  endsAt: string;
  rewardsDistributed: boolean;
  standings?: SeasonPlayerSnapshot[];
}

export type SubscriptionStatus = 'free' | 'pending_payment' | 'active' | 'cancelled' | 'expired';

export interface SubscriptionRecord {
  id: string;
  playerId: string;
  username: string;
  planId: string;
  status: SubscriptionStatus;
  paymentProvider: string;
  paymentReference: string;
  amountMnt: number;
  authorizedBy?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface VerificationRequest {
  id: string;
  playerId: string;
  username: string;
  mongolFaceitId: string;
  standoffId: string;
  verificationCode: string;
  proofImageUrl: string;
  method: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerId?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface FriendRequestRecord {
  id: string;
  fromPlayerId: string;
  fromUsername: string;
  fromAvatarUrl: string;
  toPlayerId: string;
  toUsername: string;
  toAvatarUrl: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface ConversationRecord {
  id: string;
  participantIds: [string, string];
  lastMessageText: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface PrivateMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface StandoffAvailableStats {
  playerLevel?: number;
  rankOrRating?: string;
  matchesPlayed?: number;
  wins?: number;
  winRatePct?: number;
  kdRatio?: number;
  kills?: number;
  deaths?: number;
  headshotPct?: number;
}

export interface StandoffAccount {
  id: string;
  userId: string;
  gameUid: string;
  nickname: string;
  avatarUrl: string | null;
  availableStats: StandoffAvailableStats;
  verifiedStatus: 'verified' | 'unverified';
  sourceType: 'provider' | 'manual';
  providerName: string | null;
  disclaimer?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StandoffProviderStatus {
  providerConfigured: boolean;
  providerName: string | null;
  activeProviderId?: string | null;
  activeMode?: 'authorized_api' | 'manual_only';
  manualSubmissionAllowed?: boolean;
}

export function getRankTier(elo: number): RankTier {
  if (elo >= 2200) return 'Mongol Challenger';
  if (elo >= 1900) return 'Master';
  if (elo >= 1650) return 'Diamond';
  if (elo >= 1400) return 'Platinum';
  if (elo >= 1150) return 'Gold';
  return 'Silver';
}

export function getWinRate(wins: number, matches: number): number {
  if (matches <= 0) return 0;
  return Math.round((wins / matches) * 1000) / 10;
}

export function getKdRatio(kills: number, deaths: number): string {
  if (deaths <= 0) return kills.toFixed(2);
  return (kills / deaths).toFixed(2);
}

export type AiAdvisorFocus = 'matchmaking' | 'veto' | 'training';

export interface AiRecommendation {
  headline: string;
  recommendedMode: string;
  recommendedModeId: 'competitive_5v5' | 'allies_2v2' | 'duels_1v1' | 'tournament';
  recommendedMap: string;
  avoidMap: string;
  summary: string;
  tips: string[];
  confidenceNote: string;
  generatedAt: string;
  model: string;
}

export type ChatLockMode = 'general' | 'tactics' | 'analysis' | 'training';

export interface ChatLockAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  dataBase64?: string;
  previewUrl?: string;
  textContent?: string;
}

export interface ChatLockMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  attachments?: ChatLockAttachment[];
  isStreaming?: boolean;
  isError?: boolean;
}

export interface ChatLockThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatLockMessage[];
}

export type AiModeratorSensitivity = 'lenient' | 'balanced' | 'strict';

export interface AiPlayerRiskAudit {
  riskLevel: 'trusted' | 'watch' | 'elevated' | 'critical';
  smurfRisk: number;
  toxicityRisk: number;
  recommendedAction: 'none' | 'monitor' | 'mute_chat' | 'suspend_review';
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  signals: string[];
  model: string;
  analyzedAt: string;
}

export interface AiModeratorConfig {
  enabled: boolean;
  autoModerateChat: boolean;
  autoTriageReports: boolean;
  autoInspectDisputes: boolean;
  autoEnforceActions: boolean;
  autoMuteOnRepeat: boolean;
  muteDurationMinutes: number;
  confidenceThreshold: number;
  strikeBanThreshold: number;
  sensitivity: AiModeratorSensitivity;
  blockedKeywords: string[];
  customRulesPrompt: string;
}

export interface ReportAiTriage {
  recommendedAction: 'dismiss' | 'warn_player' | 'suspend_player' | 'escalate_staff';
  riskScore: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  reasoningMn: string;
  reasoningEn: string;
  model: string;
  analyzedAt: string;
}

export interface MatchAiAudit {
  verdict: 'approve_score' | 'flag_dispute' | 'cancel_match' | 'needs_human_review';
  detectedScoreA: number | null;
  detectedScoreB: number | null;
  proofMatchesSubmittedScore: boolean | null;
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  anomalies: string[];
  model: string;
  analyzedAt: string;
}

export interface AiModerationLog {
  id: string;
  targetType: 'chat' | 'report' | 'match' | 'sandbox' | 'player_audit';
  targetId: string;
  playerId?: string | null;
  playerUsername?: string | null;
  sourceLabel: string;
  inputPreview: string;
  decision:
    | 'allow'
    | 'warn'
    | 'block'
    | 'auto_mute'
    | 'dismiss'
    | 'warn_player'
    | 'suspend_player'
    | 'escalate_staff'
    | 'approve_score'
    | 'flag_dispute'
    | 'cancel_match'
    | 'needs_human_review'
    | 'none'
    | 'monitor'
    | 'mute_chat'
    | 'suspend_review'
    | 'error';
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  category: string;
  summaryMn: string;
  summaryEn: string;
  autoExecuted: boolean;
  model: string;
  status: 'completed' | 'error';
  errorMessage?: string;
  reviewedByStaff?: boolean;
  createdAt: string;
}


