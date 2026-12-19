import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  getApp as getFirebaseAdminApp,
  getApps as getFirebaseAdminApps,
  initializeApp as initializeFirebaseAdminApp,
} from 'firebase-admin/app';
import {
  getAuth as getFirebaseAdminAuth,
  type Auth as FirebaseAdminAuth,
} from 'firebase-admin/auth';
import {
  ACHIEVEMENTS_CATALOG,
  INVENTORY_CATALOG,
  InventoryItemCategory,
  InventoryRarity,
  MISSIONS_CATALOG,
  SUBSCRIPTION_PLANS,
  computeLevelInfo,
} from './src/data/esportsCatalog';
import {
  fetchStandoff2PlayerProfile,
  getStandoff2ProviderStatus,
  validateStandoff2Uid,
  type Standoff2AvailableStats,
} from './server/standoff2DataProvider';
import {
  AiAdvisorError,
  AiAdvisorFocus,
  ChatLockAttachmentInput,
  ChatLockMode,
  ChatLockTurnInput,
  generateAiRecommendation,
  streamChatLockReply,
} from './server/aiAdvisor';
import {
  AiMatchAuditResult,
  AiModerationLog,
  AiModeratorConfig,
  AiModeratorSensitivity,
  AiPlayerRiskAudit,
  AiReportTriageResult,
  DEFAULT_AI_MODERATOR_CONFIG,
  analyzePlayerConduct,
  auditMatchDisputeOrProof,
  moderateChatText,
  triagePlayerReport,
} from './server/aiModerator';

dotenv.config();

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const SERVER_DIR = (() => {
  try {
    return path.dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
})();

let bundledFirebaseProjectId = '';
try {
  const reqModule = createRequire(import.meta.url);
  const loadedCfg = reqModule('./firebase-applet-config.json') as { projectId?: string };
  if (typeof loadedCfg?.projectId === 'string') {
    bundledFirebaseProjectId = loadedCfg.projectId.trim();
  }
} catch {
  // Fallback to filesystem lookup in getFirebaseAuthVerifier()
}

const OWNER_ADMIN_EMAIL = 'izukyojuro@gmail.com';

function isOwnerAdminEmail(email: string | undefined | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

type UserRole = 'player' | 'moderator' | 'admin';

function resolvePlayerRole(email: string | undefined | null, storedRole?: unknown): UserRole {
  if (isOwnerAdminEmail(email)) return 'admin';
  if (storedRole === 'moderator') return 'moderator';
  return 'player';
}

function isStaffUser(player: { email?: string; role?: UserRole } | null | undefined): boolean {
  if (!player) return false;
  const role = resolvePlayerRole(player.email, player.role);
  return role === 'admin' || role === 'moderator';
}
type StandoffMapName =
  | 'Sandstone'
  | 'Province'
  | 'Rust'
  | 'Zone 9'
  | 'Breeze'
  | 'Dune'
  | 'Hanami';

interface DbPlayer {
  id: string;
  mongolFaceitId?: string;
  email: string;
  passwordHash: string | null;
  passwordSalt: string | null;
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
  isBanned: boolean;
  teamId: string | null;
  region: string;
  recentEloHistory: number[];
  coins?: number;
  vipExpiresAt?: number | null;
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
  lastSeenAt?: string;
  moderationStrikes?: number;
  trustScore?: number;
  aiMutedUntil?: string | null;
  aiRiskAudit?: AiPlayerRiskAudit | null;
}

type ShopItemCategory = 'membership' | 'booster' | 'cosmetic';

interface ShopItem {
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

interface ShopOrder {
  id: string;
  playerId: string;
  username: string;
  itemId: string;
  itemTitle: string;
  price: number;
  createdAt: string;
}

interface AdminCommandLog {
  id: string;
  command: string;
  executedBy: string;
  ok: boolean;
  output: string;
  createdAt: string;
}

function isVipActive(p: DbPlayer, nowMs: number = Date.now()): boolean {
  const hasVip = typeof p.vipExpiresAt === 'number' && p.vipExpiresAt > nowMs;
  const hasPrem = typeof p.premiumExpiresAt === 'number' && p.premiumExpiresAt > nowMs;
  return hasVip || hasPrem;
}

function isPremiumActive(p: DbPlayer, nowMs: number = Date.now()): boolean {
  return typeof p.premiumExpiresAt === 'number' && p.premiumExpiresAt > nowMs;
}

const SHOP_CATALOG: ShopItem[] = [
  {
    id: 'vip_30d',
    category: 'membership',
    nameEn: 'VIP Membership · 30 Days',
    nameMn: 'VIP Эрх · 30 Хоног',
    descEn: 'Gold VIP emblem across Leaderboard & Match rooms, +50% Faceit Points (FP) per match, and custom profile title unlocks.',
    descMn: 'Чансаа болон тоглолтын өрөөнд алтан VIP тэмдэг, тоглолт бүрээс +50% FP оноо, тусгай цол тохируулах эрх.',
    price: 1200,
    imageUrl: '/src/assets/images/shop_vip_card_pro_1797072519769.jpg',
    perkSummaryEn: '30 Days VIP · +50% FP · Custom Title',
    perkSummaryMn: '30 Хоног · +50% FP · Тусгай цол',
    badge: 'POPULAR',
  },
  {
    id: 'vip_7d',
    category: 'membership',
    nameEn: 'VIP Trial Pass · 7 Days',
    nameMn: 'VIP Туршилт · 7 Хоног',
    descEn: 'Full VIP status for 7 days including gold badge, +50% match FP earnings, and custom title access.',
    descMn: '7 хоногийн хугацаанд бүрэн VIP эрх, +50% FP шагнал болон тусгай цол ашиглах боломж.',
    price: 350,
    imageUrl: '/src/assets/images/shop_vip_trial_token_1797072520733.jpg',
    perkSummaryEn: '7 Days VIP · +50% FP Earn',
    perkSummaryMn: '7 Хоног · +50% FP Шагнал',
  },
  {
    id: 'elo_2x_3',
    category: 'booster',
    nameEn: '2x ELO Booster · 3 Wins',
    nameMn: '2x ELO Өсгөгч · 3 Хожил',
    descEn: 'Doubles your ELO gain on your next 3 verified match victories. ELO losses are never doubled.',
    descMn: 'Дараагийн 3 баталгаажсан хожлын тань ELO нэмэгдлийг 2 дахин (2x) өсгөнө. Ялагдлын хасалт үржигдэхгүй.',
    price: 500,
    imageUrl: '/src/assets/images/shop_elo_twin_boost_1797072521255.jpg',
    perkSummaryEn: '3 Wins · 2x ELO Gain',
    perkSummaryMn: '3 Хожилд · 2x ELO',
    badge: '2X ELO',
  },
  {
    id: 'elo_2x_10',
    category: 'booster',
    nameEn: '2x ELO Mega Pack · 10 Wins',
    nameMn: '2x ELO Мега Багц · 10 Хожил',
    descEn: 'Climb to Mongol Challenger faster with 10 verified win charges of doubled ELO rewards.',
    descMn: 'Монгол Чансаа өгсөхөд зориулсан 10 хожлын 2x ELO өсгөгч багц.',
    price: 1400,
    imageUrl: '/src/assets/images/shop_elo_mega_1796325070130.jpg',
    perkSummaryEn: '10 Wins · 2x ELO Gain',
    perkSummaryMn: '10 Хожилд · 2x ELO',
    badge: 'BEST VALUE',
  },
  {
    id: 'elo_shield_3',
    category: 'booster',
    nameEn: 'ELO Loss Shield · 3 Matches',
    nameMn: 'ELO Хамгаалагч Бамбай · 3 Тоглолт',
    descEn: 'Reduces ELO rating loss by 50% on your next 3 verified match defeats.',
    descMn: 'Дараагийн 3 ялагдлын үед хасагдах ELO оноог 50% бууруулж хамгаална.',
    price: 450,
    imageUrl: '/src/assets/images/shop_elo_shield_guard_1797072520297.jpg',
    perkSummaryEn: '3 Defeats · -50% ELO Loss',
    perkSummaryMn: '3 Ялагдалд · -50% ELO хасалт',
  },
  {
    id: 'tag_mvp',
    category: 'cosmetic',
    nameEn: 'Title Tag · MVP Hunter',
    nameMn: 'Тусгай Цол · MVP Hunter',
    descEn: 'Unlocks and equips the "MVP Hunter" competitive title across Rankings and Profile.',
    descMn: 'Чансаа болон Профайл дээр харагдах "MVP Hunter" тусгай цолыг нээнэ.',
    price: 250,
    imageUrl: '/src/assets/images/shop_title_mvp_sniper_1797072522016.jpg',
    perkSummaryEn: 'Title: MVP Hunter',
    perkSummaryMn: 'Цол: MVP Hunter',
  },
  {
    id: 'tag_clutch',
    category: 'cosmetic',
    nameEn: 'Title Tag · Clutch King',
    nameMn: 'Тусгай Цол · Clutch King',
    descEn: 'Unlocks and equips the "Clutch King" competitive title across Rankings and Profile.',
    descMn: 'Чансаа болон Профайл дээр харагдах "Clutch King" тусгай цолыг нээнэ.',
    price: 250,
    imageUrl: '/src/assets/images/shop_title_clutch_1796325070185.jpg',
    perkSummaryEn: 'Title: Clutch King',
    perkSummaryMn: 'Цол: Clutch King',
  },
];

type TeamRole = 'owner' | 'captain' | 'player';

interface DbTeam {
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

interface MatchPlayerSlot {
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

interface DbChatMessage {
  id: string;
  senderId: string;
  senderUsername: string;
  text: string;
  createdAt: string;
}

type LobbyMode = 'duels_1v1' | 'allies_2v2' | 'competitive_5v5' | 'tournament_5v5' | 'solo' | 'team';

interface VetoLogEntry {
  mapName: StandoffMapName;
  side: 'A' | 'B';
  byUsername: string;
  at: string;
}

interface DraftPickLogEntry {
  playerId: string;
  username: string;
  side: 'A' | 'B';
  byUsername: string;
  pickNumber: number;
  at: string;
}

interface QueueEntry {
  playerId: string;
  username: string;
  avatarUrl: string;
  elo: number;
  mode: LobbyMode;
  region: string;
  joinedAt: number;
}

interface PlayerMatchStatInput {
  playerId: string;
  kills: number;
  deaths: number;
  assists: number;
}

interface DbMatch {
  id: string;
  matchCode: string;
  seasonId?: string | null;
  mode: LobbyMode;
  status:
    | 'draft'
    | 'veto'
    | 'ready'
    | 'scheduled'
    | 'in_progress'
    | 'pending_verification'
    | 'verified'
    | 'disputed'
    | 'cancelled';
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
  chatMessages?: DbChatMessage[];
  aiAnalysis?: AiMatchAuditResult | null;
}

interface TournamentMatchup {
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

interface TournamentRound {
  name: string;
  matchups: TournamentMatchup[];
}

interface DisqualifiedTeamEntry {
  teamId: string;
  reason: string;
  disqualifiedAt: string;
  byUsername: string;
}

interface DbTournament {
  id: string;
  title: string;
  format: string;
  bracketType?: 'single_elimination' | 'double_elimination';
  registrationMode?: 'team' | 'solo' | 'both';
  mode?: LobbyMode;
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

interface DbNewsItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  publishedAt: string;
}

interface DbReport {
  id: string;
  reporterId: string;
  reportedPlayerId: string;
  matchCode: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  aiTriage?: AiReportTriageResult | null;
}

type NotificationCategory =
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

interface DbNotification {
  id: string;
  userId: string | null;
  category?: NotificationCategory;
  inviteId?: string;
  joinRequestId?: string;
  teamId?: string;
  title: string;
  body: string;
  targetPage: string;
  isRead: boolean;
  readBy?: string[];
  createdAt: string;
}

interface DbTeamInvite {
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

interface DbTeamJoinRequest {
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

interface LobbySlot {
  playerId: string;
  username: string;
  avatarUrl: string;
  elo: number;
  ready: boolean;
  joinedAt: number;
}

interface DbLobby {
  id: string;
  code: string;
  name: string;
  mode: LobbyMode;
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
  chatMessages?: DbChatMessage[];
  createdAt: number;
}

interface DbXpTransaction {
  id: string;
  playerId: string;
  amount: number;
  reason: string;
  sourceKey: string;
  createdAt: string;
}

interface DbPlayerMissionProgress {
  id: string;
  playerId: string;
  missionId: string;
  periodKey: string;
  progress: number;
  claimedAt: string | null;
  notifiedComplete?: boolean;
}

interface DbPlayerInventoryEntry {
  id: string;
  playerId: string;
  itemId: string;
  category: InventoryItemCategory;
  rarity: InventoryRarity;
  source: string;
  acquiredAt: string;
}

type SeasonRankResetRule = 'soft' | 'percent_50' | 'hard' | 'none';

interface DbSeasonPlayerSnapshot {
  playerId: string;
  username: string;
  startingElo: number;
  finalElo: number;
  peakElo: number;
  matchesPlayed: number;
  wins: number;
  rankPosition?: number;
}

interface DbSeason {
  id: string;
  seasonNumber: number;
  name: string;
  status: 'upcoming' | 'active' | 'completed';
  rankResetRule: SeasonRankResetRule;
  startsAt: string;
  endsAt: string;
  rewardsDistributed: boolean;
  standings?: DbSeasonPlayerSnapshot[];
}

interface DbSubscriptionRecord {
  id: string;
  playerId: string;
  username: string;
  planId: string;
  status: 'free' | 'pending_payment' | 'active' | 'cancelled' | 'expired';
  paymentProvider: string;
  paymentReference: string;
  amountMnt: number;
  authorizedBy?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

interface DbVerificationRequest {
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

interface DbFriendRequest {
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

interface DbFriendship {
  id: string;
  userAId: string;
  userBId: string;
  createdAt: string;
}

interface DbBlockedUser {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

interface DbConversation {
  id: string;
  participantIds: [string, string];
  lastMessageText: string;
  lastMessageAt: string;
}

interface DbPrivateMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  body: string;
  readBy: string[];
  createdAt: string;
}

interface DbAdminAuditLog {
  id: string;
  actorId: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

interface DbStandoffAccount {
  id: string;
  userId: string;
  gameUid: string;
  nickname: string;
  avatarUrl: string | null;
  availableStats: Standoff2AvailableStats;
  verifiedStatus: 'verified' | 'unverified';
  sourceType: 'provider' | 'manual';
  providerName: string | null;
  disclaimer?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PlatformDb {
  adminClaimHash: string | null;
  adminClaimSalt: string | null;
  players: DbPlayer[];
  teams: DbTeam[];
  teamInvites: DbTeamInvite[];
  teamJoinRequests: DbTeamJoinRequest[];
  matches: DbMatch[];
  tournaments: DbTournament[];
  reports: DbReport[];
  notifications: DbNotification[];
  lobbies: DbLobby[];
  queue: QueueEntry[];
  news: DbNewsItem[];
  shopOrders: ShopOrder[];
  adminCommandLogs: AdminCommandLog[];
  xpTransactions: DbXpTransaction[];
  playerMissions: DbPlayerMissionProgress[];
  playerInventory: DbPlayerInventoryEntry[];
  seasons: DbSeason[];
  subscriptions: DbSubscriptionRecord[];
  verificationRequests: DbVerificationRequest[];
  standoffAccounts: DbStandoffAccount[];
  friendRequests: DbFriendRequest[];
  friendships: DbFriendship[];
  blockedUsers: DbBlockedUser[];
  conversations: DbConversation[];
  privateMessages: DbPrivateMessage[];
  adminAuditLogs: DbAdminAuditLog[];
  aiModeratorConfig: AiModeratorConfig;
  aiModerationLogs: AiModerationLog[];
}

const ALL_MAPS: StandoffMapName[] = [
  'Sandstone',
  'Province',
  'Rust',
  'Zone 9',
  'Breeze',
  'Dune',
  'Hanami',
];

const ALLOWED_AVATARS = new Set([
  '/src/assets/images/avatar_operator_one_1795641544372.jpg',
  '/src/assets/images/avatar_operator_two_1795641544790.jpg',
  'svg:ember',
  'svg:steel',
  'svg:amber',
  'svg:obsidian',
]);

const MAX_AVATAR_DATA_URL_LEN = 600_000;
const MAX_PROOF_DATA_URL_LEN = 1_500_000;

function sanitizeAvatarInput(
  raw: unknown
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Avatar must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Avatar cannot be empty.' };
  }
  if (ALLOWED_AVATARS.has(trimmed)) {
    return { ok: true, value: trimmed };
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length > MAX_AVATAR_DATA_URL_LEN) {
      return { ok: false, error: 'Uploaded avatar image is too large (max ~450KB).' };
    }
    return { ok: true, value: trimmed };
  }
  if (/^https:\/\/[^\s"'<>]{4,500}$/i.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return {
    ok: false,
    error: 'Invalid avatar format. Upload a PNG/JPG/WEBP/GIF image or use an https:// image URL.',
  };
}

function sanitizeProofImageInput(
  raw: unknown,
  label = 'Proof screenshot'
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: true, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length > MAX_PROOF_DATA_URL_LEN) {
      return { ok: false, error: `${label} is too large (max ~1.1MB).` };
    }
    return { ok: true, value: trimmed };
  }
  if (/^https:\/\/[^\s"'<>]{4,500}$/i.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return {
    ok: false,
    error: `${label} must be a PNG/JPG/WEBP/GIF file or https:// URL.`,
  };
}

const SOURCE_DATA_DIR = path.resolve(process.cwd(), 'data');
const SOURCE_DB_PATH = path.join(SOURCE_DATA_DIR, 'platform-db.json');
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'mongol-faceit-data')
  : SOURCE_DATA_DIR;
const DB_PATH = path.join(DATA_DIR, 'platform-db.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  (IS_VERCEL
    ? crypto
        .createHash('sha256')
        .update(
          `${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_GIT_REPO_ID || 'mongolia-faceit'}:${bundledFirebaseProjectId || 'firebase'}:mf-session-v1`
        )
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));
const READY_CHECK_DURATION_MS = 15_000;
const DRAFT_PICK_DURATION_MS = 15_000;

interface SessionTokenClaims {
  uid: string;
  exp: number;
  email?: string;
  username?: string;
  avatarUrl?: string;
  role?: UserRole;
}

function signSessionToken(playerOrId: DbPlayer | string): string {
  const player =
    typeof playerOrId === 'string'
      ? db.players.find((p) => p.id === playerOrId) ?? null
      : playerOrId;
  const userId = typeof playerOrId === 'string' ? playerOrId : playerOrId.id;
  const safeAvatar =
    player?.avatarUrl &&
    player.avatarUrl.length <= 256 &&
    !player.avatarUrl.startsWith('data:')
      ? player.avatarUrl
      : undefined;

  const claims: SessionTokenClaims = {
    uid: userId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    ...(player
      ? {
          email: player.email,
          username: player.username,
          avatarUrl: safeAvatar,
          role: resolvePlayerRole(player.email, player.role),
        }
      : {}),
  };

  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionClaims(token: string | undefined | null): SessionTokenClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<SessionTokenClaims>;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return {
      uid: parsed.uid,
      exp: parsed.exp,
      email: typeof parsed.email === 'string' ? parsed.email : undefined,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : undefined,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

function verifySessionToken(token: string | undefined | null): string | null {
  return verifySessionClaims(token)?.uid ?? null;
}

function defaultNewsItems(): DbNewsItem[] {
  return [
    {
      id: 'news-1',
      category: 'Matchmaking',
      title: 'Live Queue, Captain Veto & Tournament Brackets Active',
      summary:
        'Queue directly for Allies 2v2, Competitive 5v5, or Tournament 5v5, pass the 15s Ready Check, run alternating captain map vetoes, and climb seasonal ELO.',
      publishedAt: '2026-11-26',
    },
    {
      id: 'news-2',
      category: 'Competitive Integrity',
      title: 'Verified Custom Rooms & Dynamic ELO Calibration',
      summary:
        'Captains submit real match scores with scoreboard screenshots. Verified results apply dynamic ELO rating adjustments and advance tournament brackets automatically.',
      publishedAt: '2026-11-26',
    },
  ];
}

function createSeedDb(): PlatformDb {
  const seedNotifications: DbNotification[] = [
    {
      id: 'n-1',
      userId: null,
      category: 'system',
      title: 'Real Players Only · Competitive Queue Live',
      body: 'Join the automated matchmaking queue or create a custom lobby with real players.',
      targetPage: 'play',
      isRead: false,
      readBy: [],
      createdAt: 'Just now',
    },
  ];

  return {
    adminClaimHash: null,
    adminClaimSalt: null,
    players: [],
    teams: [],
    teamInvites: [],
    teamJoinRequests: [],
    matches: [],
    tournaments: [],
    reports: [],
    notifications: seedNotifications,
    lobbies: [],
    queue: [],
    news: defaultNewsItems(),
    shopOrders: [],
    adminCommandLogs: [],
    xpTransactions: [],
    playerMissions: [],
    playerInventory: [],
    seasons: [
      {
        id: 'season-1',
        seasonNumber: 1,
        name: 'Season 1 · Steppe Awakening',
        status: 'active',
        rankResetRule: 'soft',
        startsAt: new Date().toISOString().slice(0, 10),
        endsAt: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
        rewardsDistributed: false,
        standings: [],
      },
    ],
    subscriptions: [],
    verificationRequests: [],
    standoffAccounts: [],
    friendRequests: [],
    friendships: [],
    blockedUsers: [],
    conversations: [],
    privateMessages: [],
    adminAuditLogs: [],
    aiModeratorConfig: { ...DEFAULT_AI_MODERATOR_CONFIG },
    aiModerationLogs: [],
  };
}

function generateUniqueMongolFaceitId(existingPlayers: DbPlayer[]): string {
  const existing = new Set(existingPlayers.map((p) => p.mongolFaceitId).filter(Boolean));
  for (let i = 0; i < 30; i++) {
    const code = `MF-${String(Math.floor(100000 + Math.random() * 899999))}`;
    if (!existing.has(code)) return code;
  }
  return `MF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function loadDb(): PlatformDb {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // Ignore read-only filesystem errors in serverless environments
  }
  const candidatePath = fs.existsSync(DB_PATH)
    ? DB_PATH
    : IS_VERCEL && fs.existsSync(SOURCE_DB_PATH)
    ? SOURCE_DB_PATH
    : null;
  if (candidatePath) {
    try {
      const parsed = JSON.parse(fs.readFileSync(candidatePath, 'utf8')) as PlatformDb;
      if (parsed && Array.isArray(parsed.players)) {
        if (!Array.isArray(parsed.lobbies)) parsed.lobbies = [];
        let dirty = false;

        // Purge any legacy demo/bot records while keeping real registered players
        const beforePlayers = parsed.players.length;
        parsed.players = parsed.players.filter((p) => !(p as { isDemo?: boolean }).isDemo);
        if (parsed.players.length !== beforePlayers) dirty = true;

        const realPlayerIds = new Set(parsed.players.map((p) => p.id));

        if (Array.isArray(parsed.teams)) {
          const before = parsed.teams.length;
          parsed.teams = parsed.teams.filter(
            (t) => !(t as { isDemo?: boolean }).isDemo && realPlayerIds.has(t.captainId)
          );
          if (parsed.teams.length !== before) dirty = true;
        } else {
          parsed.teams = [];
        }

        if (!Array.isArray(parsed.teamInvites)) {
          parsed.teamInvites = [];
          dirty = true;
        } else {
          const teamIds = new Set(parsed.teams.map((t) => t.id));
          const beforeInv = parsed.teamInvites.length;
          parsed.teamInvites = parsed.teamInvites.filter(
            (inv) =>
              teamIds.has(inv.teamId) &&
              realPlayerIds.has(inv.inviterId) &&
              realPlayerIds.has(inv.inviteeId)
          );
          if (parsed.teamInvites.length !== beforeInv) dirty = true;
        }

        if (!Array.isArray(parsed.teamJoinRequests)) {
          parsed.teamJoinRequests = [];
          dirty = true;
        } else {
          const teamIds = new Set(parsed.teams.map((t) => t.id));
          const beforeJr = parsed.teamJoinRequests.length;
          parsed.teamJoinRequests = parsed.teamJoinRequests.filter(
            (jr) => teamIds.has(jr.teamId) && realPlayerIds.has(jr.applicantId)
          );
          if (parsed.teamJoinRequests.length !== beforeJr) dirty = true;
        }

        if (Array.isArray(parsed.matches)) {
          const before = parsed.matches.length;
          parsed.matches = parsed.matches
            .filter((m) => !(m as { isDemo?: boolean }).isDemo)
            .filter((m) => m.players.every((pl) => realPlayerIds.has(pl.playerId)));
          if (parsed.matches.length !== before) dirty = true;
        } else {
          parsed.matches = [];
        }

        if (Array.isArray(parsed.tournaments)) {
          const before = parsed.tournaments.length;
          parsed.tournaments = parsed.tournaments.filter((tr) => !(tr as { isDemo?: boolean }).isDemo);
          if (parsed.tournaments.length !== before) dirty = true;
        } else {
          parsed.tournaments = [];
        }

        if (Array.isArray(parsed.reports)) {
          const before = parsed.reports.length;
          parsed.reports = parsed.reports.filter(
            (r) => realPlayerIds.has(r.reporterId) && realPlayerIds.has(r.reportedPlayerId)
          );
          if (parsed.reports.length !== before) dirty = true;
        } else {
          parsed.reports = [];
        }

        if (Array.isArray(parsed.notifications)) {
          parsed.notifications = parsed.notifications.map((n) => {
            const raw = n as DbNotification & { message?: string };
            if (raw.body === undefined || raw.targetPage === undefined || raw.isRead === undefined) {
              dirty = true;
            }
            return {
              id: raw.id,
              userId: raw.userId ?? null,
              category: raw.category ?? 'system',
              inviteId: raw.inviteId,
              teamId: raw.teamId,
              title: raw.title,
              body: raw.body ?? raw.message ?? '',
              targetPage: raw.targetPage ?? 'play',
              isRead: Boolean(raw.isRead),
              readBy: Array.isArray(raw.readBy) ? raw.readBy : [],
              createdAt: raw.createdAt ?? 'Just now',
            };
          });
        } else {
          parsed.notifications = [];
        }

        if (!Array.isArray(parsed.queue)) {
          parsed.queue = [];
          dirty = true;
        } else {
          const beforeQ = parsed.queue.length;
          parsed.queue = parsed.queue.filter((q) => realPlayerIds.has(q.playerId));
          if (parsed.queue.length !== beforeQ) dirty = true;
        }

        if (!Array.isArray(parsed.news)) {
          parsed.news = defaultNewsItems();
          dirty = true;
        }

        if (!Array.isArray(parsed.shopOrders)) {
          parsed.shopOrders = [];
          dirty = true;
        }

        if (!Array.isArray(parsed.adminCommandLogs)) {
          parsed.adminCommandLogs = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.xpTransactions)) {
          parsed.xpTransactions = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.playerMissions)) {
          parsed.playerMissions = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.playerInventory)) {
          parsed.playerInventory = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.seasons) || parsed.seasons.length === 0) {
          parsed.seasons = [
            {
              id: 'season-1',
              seasonNumber: 1,
              name: 'Season 1 · Steppe Awakening',
              status: 'active',
              rankResetRule: 'soft',
              startsAt: new Date().toISOString().slice(0, 10),
              endsAt: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
              rewardsDistributed: false,
              standings: [],
            },
          ];
          dirty = true;
        }
        if (!Array.isArray(parsed.subscriptions)) {
          parsed.subscriptions = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.verificationRequests)) {
          parsed.verificationRequests = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.standoffAccounts)) {
          parsed.standoffAccounts = [];
          dirty = true;
        } else {
          const beforeSa = parsed.standoffAccounts.length;
          parsed.standoffAccounts = parsed.standoffAccounts.filter(
            (sa) =>
              realPlayerIds.has(sa.userId) &&
              !(sa as { isDemo?: boolean }).isDemo &&
              (sa as { sourceType?: string }).sourceType !== 'demo'
          );
          if (parsed.standoffAccounts.length !== beforeSa) dirty = true;
        }
        if (!Array.isArray(parsed.friendRequests)) {
          parsed.friendRequests = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.friendships)) {
          parsed.friendships = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.blockedUsers)) {
          parsed.blockedUsers = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.conversations)) {
          parsed.conversations = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.privateMessages)) {
          parsed.privateMessages = [];
          dirty = true;
        }
        if (!Array.isArray(parsed.adminAuditLogs)) {
          parsed.adminAuditLogs = [];
          dirty = true;
        }
        if (!parsed.aiModeratorConfig || typeof parsed.aiModeratorConfig !== 'object') {
          parsed.aiModeratorConfig = { ...DEFAULT_AI_MODERATOR_CONFIG };
          dirty = true;
        } else {
          parsed.aiModeratorConfig = {
            ...DEFAULT_AI_MODERATOR_CONFIG,
            ...parsed.aiModeratorConfig,
            blockedKeywords: Array.isArray(parsed.aiModeratorConfig.blockedKeywords)
              ? parsed.aiModeratorConfig.blockedKeywords
              : [],
            muteDurationMinutes:
              typeof parsed.aiModeratorConfig.muteDurationMinutes === 'number'
                ? parsed.aiModeratorConfig.muteDurationMinutes
                : DEFAULT_AI_MODERATOR_CONFIG.muteDurationMinutes,
            autoMuteOnRepeat:
              typeof parsed.aiModeratorConfig.autoMuteOnRepeat === 'boolean'
                ? parsed.aiModeratorConfig.autoMuteOnRepeat
                : DEFAULT_AI_MODERATOR_CONFIG.autoMuteOnRepeat,
          };
        }
        if (!Array.isArray(parsed.aiModerationLogs)) {
          parsed.aiModerationLogs = [];
          dirty = true;
        }

        const beforeLobbies = parsed.lobbies.length;
        parsed.lobbies = parsed.lobbies
          .map((l) => ({
            ...l,
            slots: l.slots.filter((s) => realPlayerIds.has(s.playerId)),
          }))
          .filter((l) => l.slots.length > 0);
        if (parsed.lobbies.length !== beforeLobbies) dirty = true;

        for (const t of parsed.teams) {
          if (!t.ownerId) {
            t.ownerId = t.captainId;
            dirty = true;
          }
          if (!t.memberRoles) {
            const roles: Record<string, TeamRole> = {};
            for (const mid of t.memberIds) {
              roles[mid] = mid === t.ownerId ? 'owner' : mid === t.captainId ? 'captain' : 'player';
            }
            t.memberRoles = roles;
            dirty = true;
          }
          if (!Array.isArray(t.achievements)) {
            t.achievements = [];
            dirty = true;
          }
        }

        for (const p of parsed.players) {
          const expectedRole: UserRole = resolvePlayerRole(p.email, p.role);
          if (p.role !== expectedRole) {
            p.role = expectedRole;
            dirty = true;
          }
          if (!p.mongolFaceitId) {
            p.mongolFaceitId = generateUniqueMongolFaceitId(parsed.players);
            dirty = true;
          }
          if (typeof p.xp !== 'number') {
            p.xp = 0;
            dirty = true;
          }
          const levelInfo = computeLevelInfo(p.xp);
          if (p.level !== levelInfo.level) {
            p.level = levelInfo.level;
            dirty = true;
          }
          if (p.teamId && !parsed.teams.some((t) => t.id === p.teamId)) {
            p.teamId = null;
            dirty = true;
          }
          if (typeof p.coins !== 'number') {
            p.coins = 200;
            dirty = true;
          }
          if (p.vipExpiresAt === undefined) {
            p.vipExpiresAt = null;
            dirty = true;
          }
          if (p.premiumExpiresAt === undefined) {
            p.premiumExpiresAt = null;
            dirty = true;
          }
          if (typeof p.doubleEloMatches !== 'number') {
            p.doubleEloMatches = 0;
            dirty = true;
          }
          if (typeof p.eloShieldMatches !== 'number') {
            p.eloShieldMatches = 0;
            dirty = true;
          }
          if (p.customTitle === undefined) {
            p.customTitle = null;
            dirty = true;
          }
          if (!Array.isArray(p.unlockedTitles)) {
            p.unlockedTitles = [];
            dirty = true;
          }
          if (typeof p.isVerifiedPlayer !== 'boolean') {
            p.isVerifiedPlayer = false;
            dirty = true;
          }
          if (typeof p.trustScore !== 'number') {
            p.trustScore = 100;
            dirty = true;
          }
          if (p.aiMutedUntil === undefined) {
            p.aiMutedUntil = null;
            dirty = true;
          }
          if (!Array.isArray(p.showcaseTrophyIds)) {
            p.showcaseTrophyIds = [];
            dirty = true;
          }
          if (!Array.isArray(p.unlockedAchievementIds)) {
            p.unlockedAchievementIds = [];
            dirty = true;
          }
          if (!parsed.playerInventory.some((inv) => inv.playerId === p.id && inv.itemId === 'badge_founder_mn')) {
            parsed.playerInventory.push({
              id: `inv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              playerId: p.id,
              itemId: 'badge_founder_mn',
              category: 'badge',
              rarity: 'common',
              source: 'MONGOL FACEIT Founding Roster',
              acquiredAt: new Date().toISOString(),
            });
            if (!p.equippedBadgeId) p.equippedBadgeId = 'badge_founder_mn';
            dirty = true;
          }
        }
        if (parsed.adminClaimHash || parsed.adminClaimSalt) {
          parsed.adminClaimHash = null;
          parsed.adminClaimSalt = null;
          dirty = true;
        }
        if (dirty) {
          try {
            fs.writeFileSync(DB_PATH, JSON.stringify(parsed, null, 2), 'utf8');
          } catch {
            // Ignore write errors on read-only environments
          }
        }
        return parsed;
      }
    } catch {
      // Re-seed if corrupted
    }
  }
  const initial = createSeedDb();
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
  } catch {
    // Ignore write errors on read-only environments
  }
  return initial;
}

const db: PlatformDb = loadDb();

let dbWriteWarned = false;
function saveDb(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    if (!dbWriteWarned) {
      dbWriteWarned = true;
      console.warn('[saveDb] Non-persistent storage write skipped:', err instanceof Error ? err.message : err);
    }
  }
}

function sanitizePlayer(p: DbPlayer, includeEmail: boolean, includeStaffFields = false) {
  const levelInfo = computeLevelInfo(p.xp ?? 0);
  const lastSeenMs = p.lastSeenAt ? Date.parse(p.lastSeenAt) : 0;
  const socketOnline = (onlineSocketsByUser.get(p.id)?.size ?? 0) > 0;
  const recentActive = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < 90_000;
  const muteEndMs = p.aiMutedUntil ? Date.parse(p.aiMutedUntil) : 0;
  const activeMuteUntil = Number.isFinite(muteEndMs) && muteEndMs > Date.now() ? p.aiMutedUntil! : null;
  return {
    id: p.id,
    mongolFaceitId: p.mongolFaceitId ?? 'MF-000000',
    email: includeEmail ? p.email : '',
    username: p.username,
    standoffId: p.standoffId,
    avatarUrl: p.avatarUrl,
    elo: p.elo,
    xp: levelInfo.xp,
    level: levelInfo.level,
    matchesPlayed: p.matchesPlayed,
    wins: p.wins,
    kills: p.kills,
    deaths: p.deaths,
    role: resolvePlayerRole(p.email, p.role),
    isAdmin: isOwnerAdminEmail(p.email),
    isModerator: resolvePlayerRole(p.email, p.role) === 'moderator',
    isBanned: p.isBanned,
    teamId: p.teamId,
    region: p.region,
    recentEloHistory: p.recentEloHistory,
    coins: typeof p.coins === 'number' ? p.coins : 0,
    isVip: isVipActive(p),
    vipExpiresAt: p.vipExpiresAt ?? null,
    isPremium: isPremiumActive(p),
    premiumExpiresAt: p.premiumExpiresAt ?? null,
    doubleEloMatches: typeof p.doubleEloMatches === 'number' ? p.doubleEloMatches : 0,
    eloShieldMatches: typeof p.eloShieldMatches === 'number' ? p.eloShieldMatches : 0,
    customTitle: p.customTitle ?? null,
    unlockedTitles: Array.isArray(p.unlockedTitles) ? p.unlockedTitles : [],
    isVerifiedPlayer: Boolean(p.isVerifiedPlayer),
    equippedBadgeId: p.equippedBadgeId ?? null,
    equippedFrameId: p.equippedFrameId ?? null,
    equippedDecorationId: p.equippedDecorationId ?? null,
    showcaseTrophyIds: Array.isArray(p.showcaseTrophyIds) ? p.showcaseTrophyIds : [],
    unlockedAchievementIds: Array.isArray(p.unlockedAchievementIds) ? p.unlockedAchievementIds : [],
    isOnline: socketOnline || recentActive,
    lastSeenAt: p.lastSeenAt ?? undefined,
    moderationStrikes: typeof p.moderationStrikes === 'number' ? p.moderationStrikes : 0,
    trustScore: typeof p.trustScore === 'number' ? Math.max(0, Math.min(100, Math.round(p.trustScore))) : 100,
    aiMutedUntil: activeMuteUntil,
    ...(includeStaffFields ? { aiRiskAudit: p.aiRiskAudit ?? null } : {}),
  };
}

function parseCookies(header: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      map[key] = val;
    }
  }
  return map;
}

function getRequestUser(req: Request): DbPlayer | null {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.mf_session) {
      token = cookies.mf_session;
    }
  }
  const claims = verifySessionClaims(token);
  if (!claims) return null;
  const existing = db.players.find((p) => p.id === claims.uid);
  if (existing) return existing;

  // On Vercel serverless functions, different invocations may hit cold instances without /tmp DB.
  // Hydrate the verified user identity from signed session claims so authenticated requests stay valid.
  if (IS_VERCEL && claims.email) {
    const byEmail = db.players.find(
      (p) => p.email.toLowerCase() === claims.email!.toLowerCase()
    );
    if (byEmail) return byEmail;

    const hydrated: DbPlayer = {
      id: claims.uid,
      mongolFaceitId: generateUniqueMongolFaceitId(db.players),
      email: claims.email.toLowerCase(),
      passwordHash: null,
      passwordSalt: null,
      username: claims.username || claims.email.split('@')[0] || 'Player',
      standoffId: '',
      avatarUrl: claims.avatarUrl || 'svg:obsidian',
      elo: 1000,
      xp: 0,
      level: 1,
      matchesPlayed: 0,
      wins: 0,
      kills: 0,
      deaths: 0,
      role: resolvePlayerRole(claims.email, claims.role),
      isBanned: false,
      teamId: null,
      region: 'Ulaanbaatar',
      recentEloHistory: [1000],
      coins: 200,
      vipExpiresAt: null,
      premiumExpiresAt: null,
      doubleEloMatches: 0,
      eloShieldMatches: 0,
      customTitle: null,
      unlockedTitles: [],
      isVerifiedPlayer: false,
      equippedBadgeId: 'badge_founder_mn',
      equippedFrameId: null,
      equippedDecorationId: null,
      showcaseTrophyIds: [],
      unlockedAchievementIds: [],
      lastSeenAt: new Date().toISOString(),
    };
    db.players.push(hydrated);
    saveDb();
    return hydrated;
  }

  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.cookie('mf_session', token, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.clearCookie('mf_session', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
    });
  }
}

interface AuthedRequest extends Request {
  user?: DbPlayer;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  // CSRF check if relying on cookies for mutating methods
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.headers.authorization) {
    const hasCustomHeader =
      req.headers['x-requested-with'] === 'Standoff2Faceit' ||
      req.headers['x-requested-with'] === 'MongolFaceit';
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host;
    const originMatchesHost =
      typeof origin === 'string' &&
      typeof host === 'string' &&
      (() => {
        try {
          return new URL(origin).host === host;
        } catch {
          return false;
        }
      })();
    if (!hasCustomHeader && !originMatchesHost) {
      res.status(403).json({ error: 'Forbidden: missing request verification header.' });
      return;
    }
  }

  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (user.isBanned) {
    res.status(403).json({ error: 'Account suspended by platform moderation.' });
    return;
  }
  user.lastSeenAt = new Date().toISOString();
  req.user = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user || !isOwnerAdminEmail(req.user.email) || req.user.role !== 'admin') {
      res.status(403).json({ error: 'Admin dashboard access is restricted to the platform owner.' });
      return;
    }
    next();
  });
}

function requireModerator(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user || !isStaffUser(req.user)) {
      res.status(403).json({ error: 'Moderator or Owner Admin access is required.' });
      return;
    }
    next();
  });
}

// Active lobby & draft timers keyed by lobbyId / matchId
const lobbyTimers = new Map<string, NodeJS.Timeout>();
const lobbyBotTimers = new Map<string, NodeJS.Timeout>();
const draftTimers = new Map<string, NodeJS.Timeout>();

function clearLobbyTimers(lobbyId: string): void {
  const mainTimer = lobbyTimers.get(lobbyId);
  if (mainTimer) {
    clearTimeout(mainTimer);
    lobbyTimers.delete(lobbyId);
  }
  const botTimer = lobbyBotTimers.get(lobbyId);
  if (botTimer) {
    clearTimeout(botTimer);
    lobbyBotTimers.delete(lobbyId);
  }
}

function clearDraftTimer(matchId: string): void {
  const timer = draftTimers.get(matchId);
  if (timer) {
    clearTimeout(timer);
    draftTimers.delete(matchId);
  }
}

const wsClients = new Set<WebSocket>();
const wsUserMap = new Map<WebSocket, string>();
const onlineSocketsByUser = new Map<string, Set<WebSocket>>();

function getOnlinePlayerIds(): string[] {
  const now = Date.now();
  const ids = new Set<string>();
  for (const [uid, sockets] of onlineSocketsByUser.entries()) {
    if (sockets.size > 0) ids.add(uid);
  }
  for (const p of db.players) {
    if (p.lastSeenAt && now - Date.parse(p.lastSeenAt) < 90_000) {
      ids.add(p.id);
    }
  }
  return Array.from(ids);
}

function getDatePeriodKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getWeekPeriodKey(): string {
  const now = new Date();
  const oneJan = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const days = Math.floor((now.getTime() - oneJan.getTime()) / 86400000);
  const week = Math.ceil((days + oneJan.getUTCDay() + 1) / 7);
  return `${now.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function logAdminAudit(
  actor: DbPlayer,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  db.adminAuditLogs.unshift({
    id: `audit-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    actorId: actor.id,
    actorUsername: actor.username,
    action,
    targetType,
    targetId,
    details: details.slice(0, 400),
    createdAt: new Date().toISOString(),
  });
  if (db.adminAuditLogs.length > 200) {
    db.adminAuditLogs = db.adminAuditLogs.slice(0, 200);
  }
}

function grantInventoryItem(playerId: string, itemId: string, source: string): boolean {
  const def = INVENTORY_CATALOG.find((x) => x.id === itemId);
  if (!def) return false;
  if (db.playerInventory.some((inv) => inv.playerId === playerId && inv.itemId === itemId)) {
    return false;
  }
  db.playerInventory.unshift({
    id: `inv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    playerId,
    itemId: def.id,
    category: def.category,
    rarity: def.rarity,
    source,
    acquiredAt: new Date().toISOString(),
  });
  pushNotification(
    playerId,
    `New Award Unlocked: ${def.nameEn}`,
    `${def.descEn} (Source: ${source})`,
    'profile',
    { category: 'award' }
  );
  return true;
}

function awardXp(playerId: string, amount: number, reason: string, sourceKey: string): boolean {
  const player = db.players.find((p) => p.id === playerId);
  if (!player || amount <= 0) return false;
  if (db.xpTransactions.some((t) => t.playerId === playerId && t.sourceKey === sourceKey)) {
    return false;
  }
  const prevInfo = computeLevelInfo(player.xp ?? 0);
  player.xp = (player.xp ?? 0) + Math.round(amount);
  const nextInfo = computeLevelInfo(player.xp);
  player.level = nextInfo.level;

  db.xpTransactions.unshift({
    id: `xp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    playerId,
    amount: Math.round(amount),
    reason,
    sourceKey,
    createdAt: new Date().toISOString(),
  });
  if (db.xpTransactions.length > 500) {
    db.xpTransactions = db.xpTransactions.slice(0, 500);
  }
  if (nextInfo.level > prevInfo.level) {
    pushNotification(
      player.id,
      `Level Up! Account Level ${nextInfo.level}`,
      `You reached Level ${nextInfo.level} (${nextInfo.xp.toLocaleString()} XP total).`,
      'profile',
      { category: 'level_up' }
    );
  }
  return true;
}

function recordMissionProgress(
  player: DbPlayer,
  metric: 'verified_matches' | 'verified_wins' | 'verified_kills' | 'tournament_matches',
  delta: number
): void {
  if (delta <= 0) return;
  const dayKey = getDatePeriodKey();
  const weekKey = getWeekPeriodKey();
  const hasPrem = isPremiumActive(player);

  for (const m of MISSIONS_CATALOG) {
    if (m.metric !== metric) continue;
    if (m.premiumOnly && !hasPrem) continue;
    const periodKey = m.cadence === 'daily' ? dayKey : weekKey;
    let entry = db.playerMissions.find(
      (pm) => pm.playerId === player.id && pm.missionId === m.id && pm.periodKey === periodKey
    );
    if (!entry) {
      entry = {
        id: `pm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        playerId: player.id,
        missionId: m.id,
        periodKey,
        progress: 0,
        claimedAt: null,
        notifiedComplete: false,
      };
      db.playerMissions.push(entry);
    }
    entry.progress = Math.min(m.targetValue, entry.progress + delta);
    if (entry.progress >= m.targetValue && !entry.claimedAt && !entry.notifiedComplete) {
      entry.notifiedComplete = true;
      pushNotification(
        player.id,
        `Mission Complete: ${m.titleEn}`,
        `Claim +${m.xpReward} XP and +${m.fpReward} FP in your Profile Missions tab.`,
        'profile',
        { category: 'mission' }
      );
    }
  }
}

function syncAchievements(player: DbPlayer): void {
  if (!Array.isArray(player.unlockedAchievementIds)) player.unlockedAchievementIds = [];
  for (const ach of ACHIEVEMENTS_CATALOG) {
    if (player.unlockedAchievementIds.includes(ach.id)) continue;
    let met = false;
    if (ach.metric === 'verified_wins') met = player.wins >= ach.targetValue;
    else if (ach.metric === 'verified_matches') met = player.matchesPlayed >= ach.targetValue;
    else if (ach.metric === 'verified_kills') met = player.kills >= ach.targetValue;
    else if (ach.metric === 'verified_player') met = Boolean(player.isVerifiedPlayer);

    if (met) {
      player.unlockedAchievementIds.push(ach.id);
      awardXp(player.id, ach.xpReward, `Achievement: ${ach.titleEn}`, `ach:${ach.id}:${player.id}`);
      grantInventoryItem(player.id, ach.rewardItemId, `Achievement · ${ach.titleEn}`);
    }
  }
}

function isTeamLeader(team: DbTeam, userId: string): boolean {
  const role = team.memberRoles?.[userId];
  return (
    team.ownerId === userId ||
    team.captainId === userId ||
    role === 'owner' ||
    role === 'captain'
  );
}

function getTeamLeaderIds(team: DbTeam): string[] {
  const ids = new Set<string>();
  if (team.ownerId && team.memberIds.includes(team.ownerId)) ids.add(team.ownerId);
  if (team.captainId && team.memberIds.includes(team.captainId)) ids.add(team.captainId);
  if (team.memberRoles) {
    for (const [uid, role] of Object.entries(team.memberRoles)) {
      if ((role === 'owner' || role === 'captain') && team.memberIds.includes(uid)) {
        ids.add(uid);
      }
    }
  }
  if (ids.size === 0 && team.captainId) ids.add(team.captainId);
  return Array.from(ids);
}

function removePlayerFromAllTeams(playerId: string): void {
  db.teams.forEach((t) => {
    if (!t.memberIds.includes(playerId)) return;
    t.memberIds = t.memberIds.filter((id) => id !== playerId);
    if (t.memberRoles) {
      delete t.memberRoles[playerId];
    }
    if (t.memberIds.length > 0) {
      if (t.captainId === playerId) {
        t.captainId = t.memberIds[0];
      }
      if (t.ownerId === playerId) {
        t.ownerId = t.captainId && t.memberIds.includes(t.captainId) ? t.captainId : t.memberIds[0];
        if (!t.memberRoles) t.memberRoles = {};
        t.memberRoles[t.ownerId] = 'owner';
      }
    }
  });
  const removedTeamIds = new Set(db.teams.filter((t) => t.memberIds.length === 0).map((t) => t.id));
  if (removedTeamIds.size > 0) {
    db.teams = db.teams.filter((t) => t.memberIds.length > 0);
    db.teamInvites = db.teamInvites.filter((inv) => !removedTeamIds.has(inv.teamId));
    db.teamJoinRequests = db.teamJoinRequests.filter((jr) => !removedTeamIds.has(jr.teamId));
  }
}

function buildPublicState(currentUserId: string | null) {
  const currentUser = currentUserId ? db.players.find((p) => p.id === currentUserId) ?? null : null;
  const isOwnerAdmin = Boolean(currentUser && isOwnerAdminEmail(currentUser.email));
  const isStaff = isStaffUser(currentUser);

  const dayKey = getDatePeriodKey();
  const weekKey = getWeekPeriodKey();

  const friendIds = currentUserId
    ? db.friendships
        .filter((f) => f.userAId === currentUserId || f.userBId === currentUserId)
        .map((f) => (f.userAId === currentUserId ? f.userBId : f.userAId))
    : [];

  const blockedIds = currentUserId
    ? db.blockedUsers.filter((b) => b.blockerId === currentUserId).map((b) => b.blockedId)
    : [];

  const userConversations = currentUserId
    ? db.conversations
        .filter((c) => c.participantIds.includes(currentUserId))
        .map((c) => {
          const unreadCount = db.privateMessages.filter(
            (msg) =>
              msg.conversationId === c.id &&
              msg.senderId !== currentUserId &&
              !msg.readBy.includes(currentUserId)
          ).length;
          return {
            id: c.id,
            participantIds: c.participantIds,
            lastMessageText: c.lastMessageText,
            lastMessageAt: c.lastMessageAt,
            unreadCount,
          };
        })
    : [];

  const publicMatches = db.matches.map((m) => ({
    ...m,
    proofImageUrl: isStaff || (currentUserId && m.players.some((p) => p.playerId === currentUserId)) ? m.proofImageUrl : '',
    standoffIdImageUrl: isStaff || (currentUserId && m.players.some((p) => p.playerId === currentUserId)) ? m.standoffIdImageUrl : '',
  }));

  const leaderTeamIds = currentUserId
    ? new Set(db.teams.filter((t) => isTeamLeader(t, currentUserId)).map((t) => t.id))
    : new Set<string>();

  return {
    serverTime: Date.now(),
    players: db.players.map((p) => sanitizePlayer(p, p.id === currentUserId, isStaff)),
    teams: db.teams,
    teamInvites: currentUserId
      ? db.teamInvites.filter(
          (inv) => inv.inviteeId === currentUserId || inv.inviterId === currentUserId
        )
      : [],
    teamJoinRequests: currentUserId
      ? db.teamJoinRequests.filter(
          (jr) => jr.applicantId === currentUserId || leaderTeamIds.has(jr.teamId)
        )
      : [],
    matches: publicMatches,
    tournaments: db.tournaments,
    seasons: db.seasons,
    reports: isStaff ? db.reports : currentUserId ? db.reports.filter((r) => r.reporterId === currentUserId) : [],
    lobbies: db.lobbies,
    queue: db.queue,
    news: db.news,
    shopItems: SHOP_CATALOG,
    shopOrders: currentUserId
      ? isStaff
        ? db.shopOrders
        : db.shopOrders.filter((o) => o.playerId === currentUserId)
      : [],
    adminCommandLogs: isOwnerAdmin ? db.adminCommandLogs : [],
    adminAuditLogs: isStaff ? db.adminAuditLogs : [],
    aiModeratorConfig: isStaff ? db.aiModeratorConfig : undefined,
    aiModerationLogs: isStaff ? db.aiModerationLogs : [],
    onlinePlayerIds: getOnlinePlayerIds(),
    xpTransactions: currentUserId
      ? db.xpTransactions.filter((t) => t.playerId === currentUserId).slice(0, 60)
      : [],
    playerMissions: currentUserId
      ? db.playerMissions
          .filter(
            (pm) =>
              pm.playerId === currentUserId &&
              (pm.periodKey === dayKey || pm.periodKey === weekKey)
          )
          .map((pm) => ({
            missionId: pm.missionId,
            periodKey: pm.periodKey,
            progress: pm.progress,
            claimedAt: pm.claimedAt,
          }))
      : [],
    playerInventory: db.playerInventory,
    subscriptions: currentUserId
      ? isOwnerAdmin
        ? db.subscriptions
        : db.subscriptions.filter((s) => s.playerId === currentUserId)
      : [],
    verificationRequests: currentUserId
      ? isStaff
        ? db.verificationRequests
        : db.verificationRequests.filter((v) => v.playerId === currentUserId)
      : [],
    standoffAccounts: db.standoffAccounts.map((sa) => ({
      ...sa,
      disclaimer: sa.disclaimer ?? null,
    })),
    standoffAccountProvider: getStandoff2ProviderStatus(),
    friendRequests: currentUserId
      ? db.friendRequests.filter(
          (fr) => fr.fromPlayerId === currentUserId || fr.toPlayerId === currentUserId
        )
      : [],
    friendIds,
    blockedIds,
    conversations: userConversations,
    notifications: db.notifications
      .filter(
        (n) =>
          (n.userId === null || n.userId === currentUserId) &&
          (n.targetPage !== 'admin' || isStaff)
      )
      .map((n) => ({
        id: n.id,
        userId: n.userId,
        category: n.category ?? 'system',
        inviteId: n.inviteId,
        teamId: n.teamId,
        title: n.title,
        body: n.body,
        targetPage: n.targetPage,
        isRead:
          n.userId === null
            ? Boolean(currentUserId && Array.isArray(n.readBy) && n.readBy.includes(currentUserId))
            : Boolean(n.isRead),
        createdAt: n.createdAt,
      })),
  };
}

function broadcastState(): void {
  const payload = JSON.stringify({
    type: 'state:sync',
    state: buildPublicState(null),
  });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function pushNotification(
  userId: string | null,
  title: string,
  body: string,
  targetPage: string,
  options?: { category?: NotificationCategory; inviteId?: string; joinRequestId?: string; teamId?: string }
): void {
  db.notifications.unshift({
    id: `n-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    userId,
    category: options?.category ?? 'system',
    inviteId: options?.inviteId,
    joinRequestId: options?.joinRequestId,
    teamId: options?.teamId,
    title,
    body,
    targetPage,
    isRead: false,
    readBy: [],
    createdAt: 'Just now',
  });
  if (db.notifications.length > 80) {
    db.notifications = db.notifications.slice(0, 80);
  }
}

function getLobbyMaxPlayers(lobby: { mode: LobbyMode; maxPlayers?: number }): number {
  if (lobby.mode === 'duels_1v1') return 2;
  if (lobby.mode === 'allies_2v2') return 4;
  return lobby.maxPlayers && lobby.maxPlayers > 0 ? lobby.maxPlayers : 10;
}

function buildAlternatingDraftOrder(poolCount: number): ('A' | 'B')[] {
  if (poolCount <= 0) return [];
  return Array.from({ length: poolCount }, (_, idx) => (idx % 2 === 0 ? 'A' : 'B'));
}

function enforceDraftTurnTimeout(matchId: string, expectedPickIndex?: number): void {
  const match = db.matches.find((m) => m.id === matchId);
  if (!match || match.status !== 'draft') {
    clearDraftTimer(matchId);
    return;
  }

  const currentPickIndex = match.draftPickIndex ?? (match.draftHistory?.length ?? 0);
  if (expectedPickIndex !== undefined && currentPickIndex !== expectedPickIndex) {
    return;
  }

  const pool = match.players
    .filter((p) => p.teamSide === null)
    .sort((a, b) => b.elo - a.elo);

  if (pool.length === 0) {
    advanceDraftTurn(match);
    saveDb();
    broadcastState();
    return;
  }

  const turnSide: 'A' | 'B' = match.draftTurnSide === 'B' ? 'B' : 'A';
  const activeCaptainId = turnSide === 'A' ? match.teamACaptainId : match.teamBCaptainId;
  const capSlot = match.players.find((p) => p.playerId === activeCaptainId);
  const autoTarget = pool[0];

  if (!Array.isArray(match.draftHistory)) match.draftHistory = [];
  autoTarget.teamSide = turnSide;
  match.draftHistory.push({
    playerId: autoTarget.playerId,
    username: autoTarget.username,
    side: turnSide,
    byUsername: capSlot ? `${capSlot.username} (Auto)` : `Team ${turnSide} (Auto)`,
    pickNumber: match.draftHistory.length + 1,
    at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  });
  match.draftPickIndex = currentPickIndex + 1;

  advanceDraftTurn(match);
  saveDb();
  broadcastState();
}

function scheduleDraftTurnTimer(match: DbMatch): void {
  clearDraftTimer(match.id);
  if (match.status !== 'draft') {
    match.draftTurnEndsAt = null;
    return;
  }

  const remainingMs =
    typeof match.draftTurnEndsAt === 'number'
      ? Math.max(0, match.draftTurnEndsAt - Date.now())
      : DRAFT_PICK_DURATION_MS;

  const turnSide: 'A' | 'B' = match.draftTurnSide === 'B' ? 'B' : 'A';
  const activeCaptainId = turnSide === 'A' ? match.teamACaptainId : match.teamBCaptainId;
  const isBotCaptain = Boolean(activeCaptainId && activeCaptainId.startsWith('bot-'));
  const delayMs = isBotCaptain ? Math.min(remainingMs, 2200) : remainingMs + 150;
  const expectedPickIdx = match.draftPickIndex ?? (match.draftHistory?.length ?? 0);

  const timeoutHandle = setTimeout(() => {
    enforceDraftTurnTimeout(match.id, expectedPickIdx);
  }, delayMs);
  draftTimers.set(match.id, timeoutHandle);
}

function advanceDraftTurn(match: DbMatch): void {
  if (match.status !== 'draft') {
    clearDraftTimer(match.id);
    match.draftTurnEndsAt = null;
    return;
  }
  if (!Array.isArray(match.draftHistory)) match.draftHistory = [];

  const finalizeDraftIfReady = (): boolean => {
    const pool = match.players.filter((p) => p.teamSide === null);
    if (pool.length === 1) {
      const lastPlayer = pool[0];
      const countA = match.players.filter((p) => p.teamSide === 'A').length;
      const countB = match.players.filter((p) => p.teamSide === 'B').length;
      const targetSide: 'A' | 'B' = countA <= countB ? 'A' : 'B';
      lastPlayer.teamSide = targetSide;
      const capId = targetSide === 'A' ? match.teamACaptainId : match.teamBCaptainId;
      const capSlot = match.players.find((p) => p.playerId === capId);
      match.draftHistory!.push({
        playerId: lastPlayer.playerId,
        username: lastPlayer.username,
        side: targetSide,
        byUsername: capSlot?.username ?? `Team ${targetSide}`,
        pickNumber: match.draftHistory!.length + 1,
        at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      });
    }

    const remainingPool = match.players.filter((p) => p.teamSide === null);
    if (remainingPool.length === 0) {
      match.status = match.afterDraftStatus === 'ready' ? 'ready' : 'veto';
      match.draftTurnSide = undefined;
      match.draftTurnEndsAt = null;
      match.vetoTurnSide = 'A';
      clearDraftTimer(match.id);
      if (match.status === 'veto') {
        scheduleBotVetoIfNeeded(match);
      }
      return true;
    }
    return false;
  };

  if (finalizeDraftIfReady()) return;

  if (match.status === 'draft') {
    const order = match.draftOrder ?? [];
    const nextIdx = match.draftPickIndex ?? match.draftHistory.length;
    const countA = match.players.filter((p) => p.teamSide === 'A').length;
    const countB = match.players.filter((p) => p.teamSide === 'B').length;
    match.draftTurnSide = order[nextIdx] ?? (countA <= countB ? 'A' : 'B');
    match.draftTurnDurationMs = DRAFT_PICK_DURATION_MS;
    match.draftTurnEndsAt = Date.now() + DRAFT_PICK_DURATION_MS;
    scheduleDraftTurnTimer(match);
  }
}

function startMatchFromLobby(lobby: DbLobby): DbMatch {
  clearLobbyTimers(lobby.id);
  const maxPlayers = getLobbyMaxPlayers(lobby);

  // Pick 2 captains automatically by highest ELO
  const sorted = [...lobby.slots].sort((a, b) => b.elo - a.elo);

  const captainA = sorted[0];
  const captainB = sorted[1];
  const poolSlots = sorted.slice(2);
  const hasDraftPool = poolSlots.length > 0;

  const hasFixedMap = Boolean(
    lobby.selectedMap && lobby.selectedMap !== 'veto' && ALL_MAPS.includes(lobby.selectedMap)
  );
  const lockedMap = hasFixedMap ? (lobby.selectedMap as StandoffMapName) : null;
  const afterDraftStatus: 'veto' | 'ready' = lockedMap ? 'ready' : 'veto';

  const codeSuffix = String(Math.floor(1000 + Math.random() * 8999));
  const teamACaptainId = captainA?.playerId ?? lobby.hostId;
  const teamBCaptainId = captainB?.playerId ?? lobby.hostId;
  const draftOrder = buildAlternatingDraftOrder(poolSlots.length);

  const newMatch: DbMatch = {
    id: `m-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    matchCode: `MN-${codeSuffix}`,
    mode: lobby.mode,
    status: hasDraftPool ? 'draft' : afterDraftStatus,
    mapName: lockedMap,
    bannedMaps: lockedMap ? ALL_MAPS.filter((m) => m !== lockedMap) : [],
    teamACaptainId,
    teamBCaptainId,
    draftTurnSide: hasDraftPool ? draftOrder[0] ?? 'A' : undefined,
    draftOrder: hasDraftPool ? draftOrder : undefined,
    draftPickIndex: 0,
    draftTurnEndsAt: hasDraftPool ? Date.now() + DRAFT_PICK_DURATION_MS : null,
    draftTurnDurationMs: DRAFT_PICK_DURATION_MS,
    draftHistory: [],
    afterDraftStatus,
    vetoTurnSide: 'A',
    vetoHistory: [],
    roomCode: `SO2-${codeSuffix}`,
    roomPassword: `MF${codeSuffix.slice(0, 2)}`,
    serverRegion: lobby.region || 'Mongolia',
    hostPlayerId: teamACaptainId,
    teamAName: `Team ${captainA?.username ?? 'Alpha'}`,
    teamBName: `Team ${captainB?.username ?? 'Bravo'}`,
    teamAScore: null,
    teamBScore: null,
    proofUrl: '',
    proofImageUrl: '',
    standoffIdImageUrl: '',
    submittedBy: null,
    verifiedBy: null,
    tournamentId: null,
    tournamentMatchupId: null,
    createdAt: new Date().toISOString(),
    players: [
      ...(captainA
        ? [
            {
              playerId: captainA.playerId,
              username: captainA.username,
              avatarUrl: captainA.avatarUrl,
              elo: captainA.elo,
              teamSide: 'A' as const,
              kills: 0,
              deaths: 0,
              assists: 0,
              eloDelta: 0,
            },
          ]
        : []),
      ...(captainB
        ? [
            {
              playerId: captainB.playerId,
              username: captainB.username,
              avatarUrl: captainB.avatarUrl,
              elo: captainB.elo,
              teamSide: 'B' as const,
              kills: 0,
              deaths: 0,
              assists: 0,
              eloDelta: 0,
            },
          ]
        : []),
      ...poolSlots.map((s) => ({
        playerId: s.playerId,
        username: s.username,
        avatarUrl: s.avatarUrl,
        elo: s.elo,
        teamSide: null,
        kills: 0,
        deaths: 0,
        assists: 0,
        eloDelta: 0,
      })),
    ],
  };

  db.matches.unshift(newMatch);
  if (newMatch.status === 'draft') {
    advanceDraftTurn(newMatch);
  }
  lobby.status = 'started';
  lobby.readyCheckEndsAt = null;
  lobby.matchId = newMatch.id;
  lobby.lastEventMessage = `${maxPlayers}/${maxPlayers} Ready! Captain Draft started for ${newMatch.matchCode}.`;

  pushNotification(
    null,
    `Captain Draft Started (${maxPlayers}/${maxPlayers} Ready)`,
    `${lobby.name}: ${captainA?.username ?? 'Captain A'} & ${captainB?.username ?? 'Captain B'} selected as captains. Draft remaining ${poolSlots.length} players in ${newMatch.matchCode}.`,
    'play'
  );
  saveDb();
  broadcastState();
  return newMatch;
}

function enforceReadyCheckTimeout(lobbyId: string): void {
  const lobby = db.lobbies.find((l) => l.id === lobbyId);
  if (!lobby || lobby.status !== 'ready_check') return;

  const maxPlayers = getLobbyMaxPlayers(lobby);
  const readySlots = lobby.slots.filter((s) => s.ready);
  const unreadySlots = lobby.slots.filter((s) => !s.ready);

  if (readySlots.length === maxPlayers && lobby.slots.length === maxPlayers) {
    startMatchFromLobby(lobby);
    return;
  }

  // Less than maxPlayers ready: DO NOT start; auto-kick unready players!
  clearLobbyTimers(lobby.id);
  const kickedNames = unreadySlots.map((u) => u.username);
  const kickedIds = unreadySlots.map((u) => u.playerId);

  lobby.slots = readySlots.map((s) => ({ ...s, ready: false }));
  lobby.status = 'waiting';
  lobby.readyCheckEndsAt = null;
  lobby.kickedPlayerIds = kickedIds;
  lobby.kickedUsernames = kickedNames;
  lobby.lastEventMessage = `Match did not start (${readySlots.length}/${maxPlayers} Ready). Auto-kicked unready players: ${kickedNames.join(', ')}`;

  // Reassign host if host was kicked for not readying up
  if (lobby.slots.length > 0 && !lobby.slots.some((s) => s.playerId === lobby.hostId)) {
    const nextHost = lobby.slots[0];
    lobby.hostId = nextHost.playerId;
    lobby.hostUsername = nextHost.username;
  }

  // Remove lobby if empty
  if (lobby.slots.length === 0) {
    db.lobbies = db.lobbies.filter((l) => l.id !== lobby.id);
  }

  pushNotification(
    null,
    'Ready Check Failed — Unready Players Kicked',
    `${lobby.name}: Only ${readySlots.length}/${maxPlayers} accepted. Removed from lobby: ${kickedNames.join(', ')}.`,
    'play'
  );

  saveDb();
  broadcastState();
}

function scheduleBotVetoIfNeeded(match: DbMatch): void {
  if (match.status !== 'veto') return;
  const turnSide: 'A' | 'B' = match.vetoTurnSide === 'B' ? 'B' : 'A';
  const captainA = match.teamACaptainId || match.players.find((p) => p.teamSide === 'A')?.playerId;
  const captainB = match.teamBCaptainId || match.players.find((p) => p.teamSide === 'B')?.playerId;
  const activeCaptainId = turnSide === 'A' ? captainA : captainB;
  if (!activeCaptainId || !activeCaptainId.startsWith('bot-')) return;

  setTimeout(() => {
    const liveMatch = db.matches.find((m) => m.id === match.id);
    if (!liveMatch || liveMatch.status !== 'veto') return;
    const liveTurn: 'A' | 'B' = liveMatch.vetoTurnSide === 'B' ? 'B' : 'A';
    const liveCapA = liveMatch.teamACaptainId || liveMatch.players.find((p) => p.teamSide === 'A')?.playerId;
    const liveCapB = liveMatch.teamBCaptainId || liveMatch.players.find((p) => p.teamSide === 'B')?.playerId;
    const liveCapId = liveTurn === 'A' ? liveCapA : liveCapB;
    if (!liveCapId || !liveCapId.startsWith('bot-')) return;

    const remaining = ALL_MAPS.filter((m) => !liveMatch.bannedMaps.includes(m));
    if (remaining.length <= 1) {
      if (remaining.length === 1) {
        liveMatch.mapName = remaining[0];
        liveMatch.status = 'ready';
        saveDb();
        broadcastState();
      }
      return;
    }

    const botPick = remaining[Math.floor(Math.random() * remaining.length)];
    const botSlot = liveMatch.players.find((p) => p.playerId === liveCapId);
    liveMatch.bannedMaps.push(botPick);
    if (!Array.isArray(liveMatch.vetoHistory)) liveMatch.vetoHistory = [];
    liveMatch.vetoHistory.push({
      mapName: botPick,
      side: liveTurn,
      byUsername: botSlot?.username ?? 'Bot',
      at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    });

    const afterRemaining = ALL_MAPS.filter((m) => !liveMatch.bannedMaps.includes(m));
    if (afterRemaining.length === 1) {
      liveMatch.mapName = afterRemaining[0];
      liveMatch.status = 'ready';
    } else {
      liveMatch.vetoTurnSide = liveTurn === 'A' ? 'B' : 'A';
      scheduleBotVetoIfNeeded(liveMatch);
    }
    saveDb();
    broadcastState();
  }, 1200);
}

function beginReadyCheck(lobby: DbLobby): void {
  const maxPlayers = getLobbyMaxPlayers(lobby);
  clearLobbyTimers(lobby.id);
  lobby.status = 'ready_check';
  lobby.readyCheckEndsAt = Date.now() + READY_CHECK_DURATION_MS;
  lobby.kickedPlayerIds = [];
  lobby.kickedUsernames = [];
  lobby.lastEventMessage = `${maxPlayers}/${maxPlayers} players joined! Everyone must click Accept before the timer expires.`;
  lobby.slots = lobby.slots.map((s) => ({ ...s, ready: false }));

  const timeoutHandle = setTimeout(() => {
    enforceReadyCheckTimeout(lobby.id);
  }, READY_CHECK_DURATION_MS + 150);
  lobbyTimers.set(lobby.id, timeoutHandle);

  if (lobby.slots.some((s) => s.playerId.startsWith('bot-'))) {
    const botHandle = setTimeout(() => {
      const liveLobby = db.lobbies.find((l) => l.id === lobby.id);
      if (!liveLobby || liveLobby.status !== 'ready_check') return;
      let changed = false;
      liveLobby.slots.forEach((s) => {
        if (s.playerId.startsWith('bot-') && !s.ready) {
          s.ready = true;
          changed = true;
        }
      });
      if (!changed) return;
      const liveMax = getLobbyMaxPlayers(liveLobby);
      const readyCount = liveLobby.slots.filter((s) => s.ready).length;
      liveLobby.lastEventMessage = `${readyCount}/${liveMax} players accepted.`;
      if (liveLobby.slots.length === liveMax && readyCount === liveMax) {
        startMatchFromLobby(liveLobby);
      } else {
        saveDb();
        broadcastState();
      }
    }, 700);
    lobbyBotTimers.set(lobby.id, botHandle);
  }

  saveDb();
  broadcastState();
}

function tryMatchmakeQueue(mode: LobbyMode): DbLobby | null {
  const maxPlayers = mode === 'duels_1v1' ? 2 : mode === 'allies_2v2' ? 4 : 10;
  const modeQueue = db.queue.filter((q) => q.mode === mode);
  if (modeQueue.length < maxPlayers) {
    return null;
  }

  const picked = modeQueue.slice(0, maxPlayers);
  const pickedIds = new Set(picked.map((q) => q.playerId));
  db.queue = db.queue.filter((q) => !pickedIds.has(q.playerId));

  // Ensure popped players are not sitting in another waiting lobby
  db.lobbies.forEach((l) => {
    if (l.status === 'waiting') {
      l.slots = l.slots.filter((s) => !pickedIds.has(s.playerId));
    }
  });
  db.lobbies = db.lobbies.filter((l) => l.slots.length > 0);

  const label =
    mode === 'duels_1v1'
      ? '1x1 Duels'
      : mode === 'allies_2v2'
      ? '2x2 Allies'
      : mode === 'tournament_5v5'
      ? 'Tournament 5v5'
      : '5x5 Competitive';
  const code = `QM-${String(Math.floor(1000 + Math.random() * 8999))}`;
  const host = picked[0];

  const queueLobby: DbLobby = {
    id: `lobby-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    code,
    name: `Ranked Queue · ${label}`,
    mode,
    selectedMap: 'veto',
    region: host.region || 'Mongolia',
    hostId: host.playerId,
    hostUsername: host.username,
    maxPlayers,
    status: 'waiting',
    readyCheckEndsAt: null,
    matchId: null,
    lastEventMessage: `Match found from Queue (${maxPlayers}/${maxPlayers}). Click Accept!`,
    kickedPlayerIds: [],
    kickedUsernames: [],
    slots: picked.map((entry) => ({
      playerId: entry.playerId,
      username: entry.username,
      avatarUrl: entry.avatarUrl,
      elo: entry.elo,
      ready: false,
      joinedAt: Date.now(),
    })),
    createdAt: Date.now(),
  };

  db.lobbies.unshift(queueLobby);
  beginReadyCheck(queueLobby);
  return queueLobby;
}

function createTournamentMatchRecord(
  tour: DbTournament,
  matchup: TournamentMatchup,
  teamA: DbTeam,
  teamB: DbTeam
): DbMatch {
  const codeSuffix = String(Math.floor(1000 + Math.random() * 8999));
  const mode: LobbyMode = tour.mode || 'tournament_5v5';
  const teamASlots = teamA.memberIds
    .map((id) => db.players.find((p) => p.id === id))
    .filter((p): p is DbPlayer => Boolean(p))
    .map((p) => ({
      playerId: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      elo: p.elo,
      teamSide: 'A' as const,
      kills: 0,
      deaths: 0,
      assists: 0,
      eloDelta: 0,
    }));
  const teamBSlots = teamB.memberIds
    .map((id) => db.players.find((p) => p.id === id))
    .filter((p): p is DbPlayer => Boolean(p))
    .map((p) => ({
      playerId: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      elo: p.elo,
      teamSide: 'B' as const,
      kills: 0,
      deaths: 0,
      assists: 0,
      eloDelta: 0,
    }));

  const match: DbMatch = {
    id: `m-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    matchCode: `TR-${codeSuffix}`,
    mode,
    status: 'veto',
    mapName: null,
    bannedMaps: [],
    teamACaptainId: teamA.captainId,
    teamBCaptainId: teamB.captainId,
    vetoTurnSide: 'A',
    vetoHistory: [],
    roomCode: `SO2-${codeSuffix}`,
    roomPassword: `TR${codeSuffix.slice(0, 2)}`,
    serverRegion: 'Mongolia',
    hostPlayerId: teamA.captainId,
    teamAName: `[${teamA.tag}] ${teamA.name}`,
    teamBName: `[${teamB.tag}] ${teamB.name}`,
    teamAScore: null,
    teamBScore: null,
    proofUrl: '',
    proofImageUrl: '',
    standoffIdImageUrl: '',
    submittedBy: null,
    verifiedBy: null,
    tournamentId: tour.id,
    tournamentMatchupId: matchup.id,
    createdAt: new Date().toISOString(),
    players: [...teamASlots, ...teamBSlots],
  };
  db.matches.unshift(match);
  matchup.matchId = match.id;
  matchup.status = 'live';

  const participantIds = new Set([...teamA.memberIds, ...teamB.memberIds]);
  for (const pid of participantIds) {
    pushNotification(
      pid,
      `Tournament Match Live: [${teamA.tag}] vs [${teamB.tag}]`,
      `${tour.title}: Match ${match.matchCode} is ready for Map Veto.`,
      'tournaments',
      { category: 'tournament' }
    );
  }
  return match;
}

function advanceTournamentBracketMatchup(
  tour: DbTournament,
  matchupId: string,
  winnerTeamId: string,
  scoreA: number | null,
  scoreB: number | null
): boolean {
  const allRounds = [...(tour.bracketRounds ?? []), ...(tour.lowerBracketRounds ?? [])];
  if (allRounds.length === 0) return false;

  let targetMatchup: TournamentMatchup | null = null;
  let inUpperIdx = -1;
  let inUpperSlot = -1;
  let inLowerIdx = -1;
  let inLowerSlot = -1;

  if (tour.bracketRounds) {
    for (let r = 0; r < tour.bracketRounds.length; r++) {
      const idx = tour.bracketRounds[r].matchups.findIndex((m) => m.id === matchupId);
      if (idx >= 0) {
        inUpperIdx = r;
        inUpperSlot = idx;
        targetMatchup = tour.bracketRounds[r].matchups[idx];
        break;
      }
    }
  }

  if (!targetMatchup && tour.lowerBracketRounds) {
    for (let r = 0; r < tour.lowerBracketRounds.length; r++) {
      const idx = tour.lowerBracketRounds[r].matchups.findIndex((m) => m.id === matchupId);
      if (idx >= 0) {
        inLowerIdx = r;
        inLowerSlot = idx;
        targetMatchup = tour.lowerBracketRounds[r].matchups[idx];
        break;
      }
    }
  }

  if (!targetMatchup) return false;
  if (winnerTeamId !== targetMatchup.teamAId && winnerTeamId !== targetMatchup.teamBId) {
    return false;
  }

  const loserTeamId =
    targetMatchup.teamAId && targetMatchup.teamBId
      ? winnerTeamId === targetMatchup.teamAId
        ? targetMatchup.teamBId
        : targetMatchup.teamAId
      : null;

  targetMatchup.winnerTeamId = winnerTeamId;
  targetMatchup.scoreA = scoreA;
  targetMatchup.scoreB = scoreB;
  targetMatchup.status = 'completed';

  const assignSlotAndStartIfReady = (nextMu: TournamentMatchup | undefined, preferSideA: boolean, teamId: string) => {
    if (!nextMu || !teamId) return;
    if (preferSideA) {
      if (!nextMu.teamAId) nextMu.teamAId = teamId;
      else if (!nextMu.teamBId) nextMu.teamBId = teamId;
    } else {
      if (!nextMu.teamBId) nextMu.teamBId = teamId;
      else if (!nextMu.teamAId) nextMu.teamAId = teamId;
    }
    if (nextMu.teamAId && nextMu.teamBId && !nextMu.matchId && nextMu.status !== 'completed') {
      const tA = db.teams.find((t) => t.id === nextMu.teamAId);
      const tB = db.teams.find((t) => t.id === nextMu.teamBId);
      if (tA && tB) {
        createTournamentMatchRecord(tour, nextMu, tA, tB);
      } else {
        nextMu.status = 'ready';
      }
    }
  };

  const awardChampionRoster = (champTeamId: string) => {
    tour.championTeamId = champTeamId;
    tour.status = 'completed';
    const champ = db.teams.find((t) => t.id === champTeamId);
    if (champ) {
      if (!Array.isArray(champ.achievements)) champ.achievements = [];
      champ.achievements.unshift(`Champion · ${tour.title}`);
      for (const pid of champ.memberIds) {
        grantInventoryItem(pid, 'medal_tourney_champ', `Champion · ${tour.title}`);
        awardXp(pid, 200, `Tournament Champion (${tour.title})`, `tour_champ:${tour.id}:${pid}`);
      }
    }
    pushNotification(
      null,
      `Tournament Champion Crowned`,
      `${champ ? `[${champ.tag}] ${champ.name}` : 'Winner'} won ${tour.title}!`,
      'tournaments',
      { category: 'tournament' }
    );
  };

  if (inUpperIdx >= 0 && tour.bracketRounds) {
    const nextUpper = tour.bracketRounds[inUpperIdx + 1];
    if (nextUpper) {
      const nextSlotIdx = Math.floor(inUpperSlot / 2);
      assignSlotAndStartIfReady(nextUpper.matchups[nextSlotIdx], inUpperSlot % 2 === 0, winnerTeamId);

      // Drop loser to lower bracket in Double Elimination
      if (tour.bracketType === 'double_elimination' && loserTeamId && tour.lowerBracketRounds?.length) {
        const lowerRound = tour.lowerBracketRounds[Math.min(inUpperIdx, tour.lowerBracketRounds.length - 1)];
        if (lowerRound && lowerRound.matchups.length > 0) {
          const targetLowerIdx = Math.min(Math.floor(inUpperSlot / (inUpperIdx === 0 ? 2 : 1)), lowerRound.matchups.length - 1);
          assignSlotAndStartIfReady(lowerRound.matchups[targetLowerIdx], inUpperSlot % 2 === 0, loserTeamId);
        }
      }
    } else {
      awardChampionRoster(winnerTeamId);
    }
  } else if (inLowerIdx >= 0 && tour.lowerBracketRounds) {
    const nextLower = tour.lowerBracketRounds[inLowerIdx + 1];
    if (nextLower) {
      const nextSlotIdx = Math.floor(inLowerSlot / 2);
      assignSlotAndStartIfReady(nextLower.matchups[nextSlotIdx], inLowerSlot % 2 === 0, winnerTeamId);
    } else if (tour.bracketRounds && tour.bracketRounds.length > 0) {
      // Lower Bracket champion feeds into Grand Final Team B slot in Upper Rounds last round
      const grandFinalRound = tour.bracketRounds[tour.bracketRounds.length - 1];
      const grandFinal = grandFinalRound.matchups[0];
      if (grandFinal && grandFinal.status !== 'completed') {
        assignSlotAndStartIfReady(grandFinal, false, winnerTeamId);
      }
    }
  }
  return true;
}

async function createExpressApp(): Promise<Express> {
  const app = express();
  app.set('trust proxy', 1);

  const extraAllowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  const isAllowedOrigin = (origin: string): boolean => {
    const clean = origin.trim().replace(/\/+$/, '');
    if (extraAllowedOrigins.has(clean)) return true;
    try {
      const parsed = new URL(clean);
      if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return true;
      }
      if (parsed.protocol === 'https:') {
        if (
          parsed.hostname === 'mongolia-faceit-red.vercel.app' ||
          parsed.hostname.endsWith('.vercel.app') ||
          parsed.hostname.endsWith('.onrender.com') ||
          parsed.hostname.endsWith('.run.app')
        ) {
          return true;
        }
      }
    } catch {
      return false;
    }
    return false;
  };

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  // Health & State
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      firebaseConfigured: Boolean(getFirebaseAuthVerifier()),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.get('/api/state', (req, res) => {
    const user = getRequestUser(req);
    res.json({
      user: user ? sanitizePlayer(user, true) : null,
      wsToken: user ? signSessionToken(user) : null,
      state: buildPublicState(user?.id ?? null),
    });
  });

  // AUTH ROUTES
  app.get('/api/auth/me', (req, res) => {
    const user = getRequestUser(req);
    res.json({
      user: user ? sanitizePlayer(user, true) : null,
      wsToken: user ? signSessionToken(user) : null,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;

    if (typeof body.username === 'string') {
      const clean = body.username.trim();
      if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(clean)) {
        res.status(400).json({ error: 'Username must be 3–20 characters (letters, numbers, _, ., -).' });
        return;
      }
      if (db.players.some((p) => p.id !== user.id && p.username.toLowerCase() === clean.toLowerCase())) {
        res.status(409).json({ error: 'Username already taken.' });
        return;
      }
      user.username = clean;
    }
    if (typeof body.standoffId === 'string') {
      const cleanId = body.standoffId.trim();
      if (!/^\d{5,15}$/.test(cleanId)) {
        res.status(400).json({ error: 'Standoff 2 ID must be 5–15 digits.' });
        return;
      }
      user.standoffId = cleanId;
    }
    if (typeof body.region === 'string' && body.region.trim()) {
      user.region = body.region.trim().slice(0, 40);
    }
    if (typeof body.avatarUrl === 'string') {
      const avatarCheck = sanitizeAvatarInput(body.avatarUrl);
      if (avatarCheck.ok === false) {
        res.status(400).json({ error: avatarCheck.error });
        return;
      }
      user.avatarUrl = avatarCheck.value;
      for (const lobby of db.lobbies) {
        if (lobby.status !== 'started') {
          for (const slot of lobby.slots) {
            if (slot.playerId === user.id) {
              slot.avatarUrl = user.avatarUrl;
            }
          }
        }
      }
      for (const match of db.matches) {
        if (match.status !== 'verified') {
          for (const slot of match.players) {
            if (slot.playerId === user.id) {
              slot.avatarUrl = user.avatarUrl;
            }
          }
        }
      }
    }

    saveDb();
    broadcastState();
    res.json({ user: sanitizePlayer(user, true) });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    res.json({ envConfigured: false, claimed: true, ownerOnly: true });
  });

  app.post('/api/auth/claim-admin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!isOwnerAdminEmail(user.email)) {
      res.status(403).json({
        error: 'Admin dashboard access is assigned exclusively to the platform owner account.',
      });
      return;
    }
    user.role = 'admin';
    saveDb();
    broadcastState();
    res.json({ user: sanitizePlayer(user, true) });
  });

  // GOOGLE OAUTH 2.0 + PKCE HELPERS + ROUTES
  const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
  const OAUTH_POLL_TTL_MS = 2 * 60 * 1000;
  const OAUTH_CODE_TTL_MS = 2 * 60 * 1000;
  const OAUTH_MAX_ENTRIES = 1000;
  const OAUTH_NONCE_COOKIE = 'oauth_state_nonce';

  const oauthGlobal = globalThis as typeof globalThis & {
    __mfOauthOneTimeCodes?: Map<string, { userId: string; expiresAt: number }>;
    __mfOauthPendingStates?: Map<
      string,
      {
        nonceHash: string;
        codeVerifier: string;
        flow: 'popup' | 'redirect';
        pollToken: string;
        returnOrigin: string;
        expiresAt: number;
      }
    >;
    __mfOauthCompletedByPollToken?: Map<
      string,
      { oneTimeCode?: string; error?: string; expiresAt: number }
    >;
  };

  const oauthOneTimeCodes = (oauthGlobal.__mfOauthOneTimeCodes ??= new Map());
  const oauthPendingStates = (oauthGlobal.__mfOauthPendingStates ??= new Map());
  const oauthCompletedByPollToken = (oauthGlobal.__mfOauthCompletedByPollToken ??= new Map());

  const pruneBoundedMap = <T extends { expiresAt: number }>(map: Map<string, T>) => {
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      if (now > v.expiresAt) map.delete(k);
    }
    while (map.size >= OAUTH_MAX_ENTRIES) {
      const oldest = map.keys().next().value;
      if (!oldest) break;
      map.delete(oldest);
    }
  };

  const sha256Hex = (val: string): string =>
    crypto.createHash('sha256').update(val, 'utf8').digest('hex');

  const isSecureOAuthRequest = (req: Request): boolean => {
    const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
    return req.secure || proto === 'https';
  };

  const setOAuthNonceCookie = (req: Request, res: Response, nonce: string): void => {
    if (isSecureOAuthRequest(req)) {
      res.cookie(OAUTH_NONCE_COOKIE, nonce, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: OAUTH_STATE_TTL_MS,
        path: '/auth/callback',
      });
    } else {
      res.cookie(OAUTH_NONCE_COOKIE, nonce, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: OAUTH_STATE_TTL_MS,
        path: '/auth/callback',
      });
    }
  };

  const clearOAuthNonceCookie = (req: Request, res: Response): void => {
    if (isSecureOAuthRequest(req)) {
      res.clearCookie(OAUTH_NONCE_COOKIE, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/auth/callback',
      });
    } else {
      res.clearCookie(OAUTH_NONCE_COOKIE, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/auth/callback',
      });
    }
  };

  function syncLocalDotEnv(): void {
    const envFile = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envFile)) {
      dotenv.config({ path: envFile, override: false, quiet: true });
    }
  }

  function cleanEnvValue(raw: string | undefined): string {
    const val = (raw ?? '').trim();
    if (!val || /^MY_|^YOUR_|^REPLACE_/i.test(val)) return '';
    return val;
  }

  function getPublicAppUrl(req: Request): string {
    const envUrl = cleanEnvValue(process.env.APP_URL);
    if (envUrl) {
      try {
        const parsed = new URL(envUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Fallback below if APP_URL is malformed
      }
    }
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
      req.protocol ||
      'http';
    const host =
      (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
      req.get('host') ||
      'localhost:3000';
    return `${proto}://${host}`;
  }

  function getFirebaseProjectId(): string {
    const envProjectId =
      cleanEnvValue(process.env.FIREBASE_PROJECT_ID) ||
      cleanEnvValue(process.env.VITE_FIREBASE_PROJECT_ID) ||
      cleanEnvValue(process.env.GOOGLE_CLOUD_PROJECT);
    if (envProjectId && envProjectId !== 'remixed-project-id') {
      return envProjectId;
    }
    if (bundledFirebaseProjectId && bundledFirebaseProjectId !== 'remixed-project-id') {
      return bundledFirebaseProjectId;
    }
    const candidatePaths = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      path.resolve(SERVER_DIR, 'firebase-applet-config.json'),
      path.resolve(SERVER_DIR, '..', 'firebase-applet-config.json'),
    ];
    for (const cfgPath of candidatePaths) {
      if (!fs.existsSync(cfgPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
        const projectId = typeof parsed?.projectId === 'string' ? parsed.projectId.trim() : '';
        if (projectId && projectId !== 'remixed-project-id') {
          return projectId;
        }
      } catch {
        // try next candidate path
      }
    }
    return '';
  }

  function getFirebaseAuthVerifier(): FirebaseAdminAuth | null {
    const projectId = getFirebaseProjectId();
    if (!projectId) return null;
    try {
      const app = getFirebaseAdminApps().length
        ? getFirebaseAdminApp()
        : initializeFirebaseAdminApp({ projectId });
      return getFirebaseAdminAuth(app);
    } catch {
      return null;
    }
  }

  function getGoogleOAuthConfig(req: Request): {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    configured: boolean;
  } {
    syncLocalDotEnv();
    const clientId =
      cleanEnvValue(process.env.GOOGLE_CLIENT_ID) ||
      cleanEnvValue(process.env.GOOGLE_OAUTH_CLIENT_ID) ||
      cleanEnvValue(process.env.OAUTH_CLIENT_ID);
    const clientSecret =
      cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET) ||
      cleanEnvValue(process.env.GOOGLE_OAUTH_CLIENT_SECRET) ||
      cleanEnvValue(process.env.OAUTH_CLIENT_SECRET);
    const explicitRedirect =
      cleanEnvValue(process.env.GOOGLE_REDIRECT_URI) ||
      cleanEnvValue(process.env.OAUTH_REDIRECT_URI);
    const redirectUri = explicitRedirect || `${getPublicAppUrl(req)}/auth/callback`;
    return {
      clientId,
      clientSecret,
      redirectUri,
      configured: Boolean(clientId && clientSecret),
    };
  }

  function createOAuthStateWithPkce(
    flow: 'popup' | 'redirect' = 'popup',
    returnOrigin: string = ''
  ): {
    state: string;
    nonce: string;
    codeChallenge: string;
    pollToken: string;
  } {
    pruneBoundedMap(oauthPendingStates);
    pruneBoundedMap(oauthCompletedByPollToken);
    const now = Date.now();
    const nonce = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const pollToken = crypto.randomBytes(24).toString('hex');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const state = crypto.randomBytes(32).toString('hex');
    oauthPendingStates.set(state, {
      nonceHash: sha256Hex(nonce),
      codeVerifier,
      flow,
      pollToken,
      returnOrigin,
      expiresAt: now + OAUTH_STATE_TTL_MS,
    });
    return { state, nonce, codeChallenge, pollToken };
  }

  function consumeOAuthState(
    state: string | undefined,
    cookieNonce: string | undefined
  ): {
    codeVerifier: string;
    flow: 'popup' | 'redirect';
    pollToken: string;
    returnOrigin: string;
  } | null {
    if (!state || typeof state !== 'string') return null;
    const entry = oauthPendingStates.get(state);
    oauthPendingStates.delete(state);
    if (!entry || Date.now() > entry.expiresAt) return null;

    if (!cookieNonce || typeof cookieNonce !== 'string') return null;
    const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
    const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return null;
    }

    return {
      codeVerifier: entry.codeVerifier,
      flow: entry.flow,
      pollToken: entry.pollToken,
      returnOrigin: entry.returnOrigin,
    };
  }

  function upsertOAuthPlayer(
    email: string,
    displayName: string,
    pictureUrl?: string | null
  ): DbPlayer | null {
    const normalizedEmail = email.trim().toLowerCase();
    const pictureCheck = pictureUrl ? sanitizeAvatarInput(pictureUrl) : null;
    const safePicture = pictureCheck && pictureCheck.ok ? pictureCheck.value : null;

    const existing = db.players.find((p) => p.email.toLowerCase() === normalizedEmail);
    if (existing) {
      if (existing.isBanned) return null;
      let changed = false;
      const expectedRole: UserRole = resolvePlayerRole(existing.email, existing.role);
      if (existing.role !== expectedRole) {
        existing.role = expectedRole;
        changed = true;
      }
      if (
        safePicture &&
        (existing.avatarUrl === 'svg:obsidian' || existing.avatarUrl.startsWith('/src/assets/'))
      ) {
        existing.avatarUrl = safePicture;
        changed = true;
      }
      if (changed) {
        saveDb();
        broadcastState();
      }
      return existing;
    }

    const baseRaw = (displayName || normalizedEmail.split('@')[0] || 'Player')
      .replace(/[^a-zA-Z0-9_.-]/g, '')
      .slice(0, 16);
    const baseName = baseRaw.length >= 3 ? baseRaw : `MN_${baseRaw || 'Player'}`;
    let candidate = baseName;
    let suffix = 1;
    while (db.players.some((p) => p.username.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${baseName.slice(0, 15)}_${suffix}`;
      suffix += 1;
    }

    const newPlayer: DbPlayer = {
      id: `u-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      mongolFaceitId: generateUniqueMongolFaceitId(db.players),
      email: normalizedEmail,
      passwordHash: null,
      passwordSalt: null,
      username: candidate,
      standoffId: '',
      avatarUrl: safePicture ?? 'svg:obsidian',
      elo: 1000,
      xp: 0,
      level: 1,
      matchesPlayed: 0,
      wins: 0,
      kills: 0,
      deaths: 0,
      role: isOwnerAdminEmail(normalizedEmail) ? 'admin' : 'player',
      isBanned: false,
      teamId: null,
      region: 'Ulaanbaatar',
      recentEloHistory: [1000],
      coins: 200,
      vipExpiresAt: null,
      premiumExpiresAt: null,
      doubleEloMatches: 0,
      eloShieldMatches: 0,
      customTitle: null,
      unlockedTitles: [],
      isVerifiedPlayer: false,
      equippedBadgeId: 'badge_founder_mn',
      equippedFrameId: null,
      equippedDecorationId: null,
      showcaseTrophyIds: [],
      unlockedAchievementIds: [],
      lastSeenAt: new Date().toISOString(),
    };

    db.players.push(newPlayer);
    grantInventoryItem(newPlayer.id, 'badge_founder_mn', 'MONGOL FACEIT Founding Roster');
    pushNotification(
      newPlayer.id,
      'Google Account Connected',
      `Welcome ${candidate}! Update your Standoff 2 ID or request verification in Profile.`,
      'profile'
    );
    saveDb();
    broadcastState();
    return newPlayer;
  }

  function issueOneTimeOAuthCode(userId: string): string {
    pruneBoundedMap(oauthOneTimeCodes);
    const code = crypto.randomBytes(32).toString('hex');
    oauthOneTimeCodes.set(code, { userId, expiresAt: Date.now() + OAUTH_CODE_TTL_MS });
    return code;
  }

  app.post('/api/auth/firebase-session', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    const authVerifier = getFirebaseAuthVerifier();
    if (!authVerifier) {
      console.error('[firebase-session] Firebase project ID missing; verifier unavailable.');
      res.status(503).json({
        error:
          'Firebase Authentication is not configured on the server. Set FIREBASE_PROJECT_ID or include firebase-applet-config.json.',
      });
      return;
    }

    try {
      const decoded = await authVerifier.verifyIdToken(idToken);
      if (!decoded.email || decoded.email_verified === false) {
        res.status(400).json({ error: 'Google account must have a verified email address.' });
        return;
      }

      const player = upsertOAuthPlayer(
        decoded.email,
        typeof decoded.name === 'string' ? decoded.name : '',
        typeof decoded.picture === 'string' ? decoded.picture : null
      );
      if (!player) {
        res.status(403).json({ error: 'This account is suspended by moderation.' });
        return;
      }

      const token = signSessionToken(player);
      setSessionCookie(req, res, token);
      res.json({
        user: sanitizePlayer(player, true),
        token,
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : 'invalid_token';
      const detail = err instanceof Error ? err.message : String(err);
      console.error(`[firebase-session] verifyIdToken failed (${code}): ${detail}`);
      res.status(401).json({
        error: `Invalid or expired Google sign-in token (${code}).`,
        code,
      });
    }
  });

  app.get('/api/auth/google/status', (req, res) => {
    const google = getGoogleOAuthConfig(req);

    res.json({
      firebaseConfigured: false,
      directGoogleConfigured: google.configured,
      ready: google.configured,
      mode: google.configured ? 'direct' : 'unconfigured',
      directCallbackUrl: google.redirectUri,
    });
  });

  app.get('/api/auth/google/url', (req, res) => {
    const google = getGoogleOAuthConfig(req);
    const flow = req.query.flow === 'redirect' ? 'redirect' : 'popup';
    const rawReturnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo.trim() : '';
    let returnOrigin = '';
    if (rawReturnTo) {
      try {
        const parsed = new URL(rawReturnTo);
        if (isAllowedOrigin(parsed.origin) || parsed.origin === getPublicAppUrl(req)) {
          returnOrigin = parsed.origin;
        }
      } catch {
        // Ignore invalid returnTo
      }
    }

    if (google.configured) {
      const { state, nonce, codeChallenge, pollToken } = createOAuthStateWithPkce(
        flow,
        returnOrigin
      );
      setOAuthNonceCookie(req, res, nonce);
      const params = new URLSearchParams({
        client_id: google.clientId,
        redirect_uri: google.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      });
      res.json({
        ok: true,
        mode: 'direct',
        flow,
        pollToken,
        redirectUri: google.redirectUri,
        url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      });
      return;
    }

    res.status(400).json({
      ok: false,
      code: 'not_configured',
      error:
        'Google OAuth 2.0 is not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      directCallbackUrl: google.redirectUri,
    });
  });

  app.get('/api/auth/google/poll', (req, res) => {
    const pollToken = typeof req.query.pollToken === 'string' ? req.query.pollToken.trim() : '';
    if (!pollToken) {
      res.status(400).json({ ready: false, error: 'Missing pollToken' });
      return;
    }
    const record = oauthCompletedByPollToken.get(pollToken);
    if (!record) {
      res.json({ ready: false });
      return;
    }
    oauthCompletedByPollToken.delete(pollToken);
    if (Date.now() > record.expiresAt) {
      res.json({ ready: true, error: 'oauth_expired' });
      return;
    }
    res.json({
      ready: true,
      oneTimeCode: record.oneTimeCode,
      error: record.error,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthErr = typeof req.query.error === 'string' ? req.query.error : '';
    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies[OAUTH_NONCE_COOKIE];

    const consumed = consumeOAuthState(state, cookieNonce);
    clearOAuthNonceCookie(req, res);

    const flow = consumed?.flow ?? 'popup';
    const pollToken = consumed?.pollToken ?? '';
    const returnOrigin = consumed?.returnOrigin ?? '';

    const completeWithError = (errTag: string) => {
      if (pollToken) {
        pruneBoundedMap(oauthCompletedByPollToken);
        oauthCompletedByPollToken.set(pollToken, {
          error: errTag,
          expiresAt: Date.now() + OAUTH_POLL_TTL_MS,
        });
      }
      if (flow === 'redirect') {
        const base = returnOrigin || '';
        res.redirect(`${base}/?auth_err=${encodeURIComponent(errTag)}`);
      } else {
        const originParam = returnOrigin ? `&origin=${encodeURIComponent(returnOrigin)}` : '';
        res.redirect(`/auth/popup-complete?provider=google&err=${encodeURIComponent(errTag)}${originParam}`);
      }
    };

    if (oauthErr) {
      completeWithError('oauth_denied');
      return;
    }
    if (!code || !consumed) {
      completeWithError(!cookieNonce ? 'csrf_cookie_missing' : 'oauth_state_invalid');
      return;
    }

    const google = getGoogleOAuthConfig(req);
    if (!google.configured) {
      completeWithError('missing_config');
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(15_000),
        body: new URLSearchParams({
          code,
          client_id: google.clientId,
          client_secret: google.clientSecret,
          redirect_uri: google.redirectUri,
          code_verifier: consumed.codeVerifier,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        let errTag = 'token_exchange';
        try {
          const errJson = (await tokenRes.json()) as { error?: string };
          if (errJson?.error && /^[a-z0-9_]{2,40}$/i.test(errJson.error)) {
            errTag = `token_exchange_${errJson.error.toLowerCase()}`;
          }
        } catch {
          // Ignore non-JSON error bodies
        }
        console.error(`[oauth/callback] Google token exchange failed: ${errTag} (redirect_uri=${google.redirectUri})`);
        completeWithError(errTag);
        return;
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        completeWithError('token_missing');
        return;
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!profileRes.ok) {
        completeWithError('userinfo_failed');
        return;
      }
      const profile = (await profileRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      if (!profile.email || !profile.email_verified) {
        completeWithError('email_unverified');
        return;
      }

      const player = upsertOAuthPlayer(profile.email, profile.name ?? '', profile.picture);
      if (!player) {
        completeWithError('account_banned');
        return;
      }

      const oneTimeCode = issueOneTimeOAuthCode(player.id);
      if (pollToken) {
        pruneBoundedMap(oauthCompletedByPollToken);
        oauthCompletedByPollToken.set(pollToken, {
          oneTimeCode,
          expiresAt: Date.now() + OAUTH_POLL_TTL_MS,
        });
      }

      if (flow === 'redirect') {
        const sessionToken = signSessionToken(player);
        setSessionCookie(req, res, sessionToken);
        const base = returnOrigin || '';
        res.redirect(`${base}/?oc=${encodeURIComponent(oneTimeCode)}`);
      } else {
        const originParam = returnOrigin ? `&origin=${encodeURIComponent(returnOrigin)}` : '';
        res.redirect(`/auth/popup-complete?oc=${encodeURIComponent(oneTimeCode)}${originParam}`);
      }
    } catch (err) {
      console.error('[oauth/callback] unexpected error:', err instanceof Error ? err.message : err);
      completeWithError('server_error');
    }
  });

  app.get(['/auth/popup-complete', '/auth/popup-complete/'], (req, res) => {
    const oc = typeof req.query.oc === 'string' ? req.query.oc : '';
    const err = typeof req.query.err === 'string' ? req.query.err : '';
    const provider = typeof req.query.provider === 'string' ? req.query.provider : 'google';
    const rawOrigin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
    let targetOrigin = '';
    if (rawOrigin) {
      try {
        const parsed = new URL(rawOrigin);
        if (isAllowedOrigin(parsed.origin) || parsed.origin === getPublicAppUrl(req)) {
          targetOrigin = parsed.origin;
        }
      } catch {
        // Ignore invalid origin
      }
    }

    const payload = oc
      ? { type: 'OAUTH_AUTH_SUCCESS', oneTimeCode: oc, provider }
      : { type: 'OAUTH_AUTH_ERROR', error: err || 'Authentication failed.', provider };
    const safePayloadJson = JSON.stringify(payload).replace(/</g, '\\u003c');
    const safeTargetOriginJson = JSON.stringify(targetOrigin).replace(/</g, '\\u003c');
    const msgText = oc ? 'Google нэвтрэлт амжилттай.' : 'Google нэвтрэлт амжилтгүй боллоо.';
    const subText = oc
      ? 'Signed in. You may close this window and return to MONGOL FACEIT.'
      : 'Authentication failed. You may close this window.';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MONGOL FACEIT Auth</title></head>
  <body style="background:#09090b;color:#e4e4e7;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;text-align:center;">
    <div>
      <p style="font-size:15px;font-weight:600;margin:0 0 8px;">${msgText}</p>
      <p style="font-size:12px;color:#a1a1aa;margin:0;">${subText}</p>
    </div>
    <script>
      (function () {
        var payload = ${safePayloadJson};
        var explicitOrigin = ${safeTargetOriginJson};
        var targetOrigin = explicitOrigin || window.location.origin;
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var bc = new BroadcastChannel('mf_oauth_channel');
            bc.postMessage(payload);
            bc.close();
          }
        } catch (e) {}
        if (window.opener) {
          try {
            window.opener.postMessage(payload, targetOrigin);
          } catch (e) {}
          try { window.close(); } catch (e) {}
        }
      })();
    </script>
  </body>
</html>`);
  });

  app.post('/api/auth/oauth-exchange', (req, res) => {
    const code =
      typeof (req.body as Record<string, unknown>).oneTimeCode === 'string'
        ? ((req.body as Record<string, unknown>).oneTimeCode as string).trim()
        : '';
    const record = oauthOneTimeCodes.get(code);
    if (!record || Date.now() > record.expiresAt) {
      oauthOneTimeCodes.delete(code);
      res.status(401).json({ error: 'Invalid or expired OAuth exchange code.' });
      return;
    }
    oauthOneTimeCodes.delete(code);

    const player = db.players.find((p) => p.id === record.userId);
    if (!player || player.isBanned) {
      res.status(403).json({ error: 'Account unavailable.' });
      return;
    }

    const token = signSessionToken(player);
    setSessionCookie(req, res, token);
    res.json({
      user: sanitizePlayer(player, true),
      token,
    });
  });

  // LIVE MATCHMAKING QUEUE ROUTES
  app.post('/api/queue/join', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const allowedQueueModes: LobbyMode[] = [
      'duels_1v1',
      'allies_2v2',
      'competitive_5v5',
      'tournament_5v5',
    ];
    const rawMode = typeof body.mode === 'string' ? body.mode.trim() : 'competitive_5v5';
    const mode: LobbyMode = allowedQueueModes.includes(rawMode as LobbyMode)
      ? (rawMode as LobbyMode)
      : 'competitive_5v5';
    const region =
      typeof body.region === 'string' && body.region.trim()
        ? body.region.trim().slice(0, 40)
        : 'Mongolia';

    const inActiveReadyCheck = db.lobbies.find(
      (l) => l.status === 'ready_check' && l.slots.some((s) => s.playerId === user.id)
    );
    if (inActiveReadyCheck) {
      res.status(400).json({ error: 'Respond to your active Ready Check before queuing again.' });
      return;
    }

    // Leave waiting lobbies and prior queue entries cleanly
    db.queue = db.queue.filter((q) => q.playerId !== user.id);
    db.lobbies.forEach((l) => {
      if (l.status === 'waiting') {
        l.slots = l.slots.filter((s) => s.playerId !== user.id);
      }
    });
    db.lobbies = db.lobbies.filter((l) => l.slots.length > 0);

    db.queue.push({
      playerId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      elo: user.elo,
      mode,
      region,
      joinedAt: Date.now(),
    });

    const spawnedLobby = tryMatchmakeQueue(mode);
    if (spawnedLobby) {
      res.json({ ok: true, matched: true, lobby: spawnedLobby, queue: db.queue });
      return;
    }

    saveDb();
    broadcastState();
    res.json({ ok: true, matched: false, queue: db.queue });
  });

  app.post('/api/queue/leave', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const before = db.queue.length;
    db.queue = db.queue.filter((q) => q.playerId !== user.id);
    if (db.queue.length !== before) {
      saveDb();
      broadcastState();
    }
    res.json({ ok: true, queue: db.queue });
  });

  // CUSTOM LOBBY & ACCEPT/READY-CHECK ROUTES
  app.post('/api/lobbies', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const allowedModes: LobbyMode[] = [
      'duels_1v1',
      'allies_2v2',
      'competitive_5v5',
      'tournament_5v5',
      'solo',
      'team',
    ];
    const rawMode = typeof body.mode === 'string' ? body.mode.trim() : 'competitive_5v5';
    const mode: LobbyMode = allowedModes.includes(rawMode as LobbyMode)
      ? (rawMode as LobbyMode)
      : 'competitive_5v5';
    const maxPlayers = mode === 'duels_1v1' ? 2 : mode === 'allies_2v2' ? 4 : 10;
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';
    const defaultLabel =
      mode === 'duels_1v1'
        ? '1x1 Duels'
        : mode === 'allies_2v2'
        ? '2x2 Allies'
        : mode === 'tournament_5v5'
        ? 'Tournament 5v5'
        : '5x5 Competitive';
    const name = rawName.length >= 3 ? rawName.slice(0, 36) : `${user.username} · ${defaultLabel}`;
    const region =
      typeof body.region === 'string' && body.region.trim()
        ? body.region.trim().slice(0, 40)
        : 'Mongolia';
    const rawSelectedMap = typeof body.selectedMap === 'string' ? body.selectedMap.trim() : 'veto';
    const selectedMap: StandoffMapName | 'veto' = ALL_MAPS.includes(rawSelectedMap as StandoffMapName)
      ? (rawSelectedMap as StandoffMapName)
      : 'veto';

    // Remove user from queue & any prior waiting lobby
    db.queue = db.queue.filter((q) => q.playerId !== user.id);
    db.lobbies.forEach((l) => {
      if (l.status === 'waiting') {
        l.slots = l.slots.filter((s) => s.playerId !== user.id);
      }
    });
    db.lobbies = db.lobbies.filter((l) => l.slots.length > 0);

    const code = `LB-${String(Math.floor(1000 + Math.random() * 8999))}`;
    const newLobby: DbLobby = {
      id: `lobby-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      code,
      name,
      mode,
      selectedMap,
      region,
      hostId: user.id,
      hostUsername: user.username,
      maxPlayers,
      status: 'waiting',
      readyCheckEndsAt: null,
      matchId: null,
      lastEventMessage: `${user.username} created ${defaultLabel} (${
        selectedMap === 'veto' ? 'Map Veto' : selectedMap
      }). Waiting for ${maxPlayers} players.`,
      kickedPlayerIds: [],
      kickedUsernames: [],
      slots: [
        {
          playerId: user.id,
          username: user.username,
          avatarUrl: user.avatarUrl,
          elo: user.elo,
          ready: false,
          joinedAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
    };

    db.lobbies.unshift(newLobby);
    saveDb();
    broadcastState();
    res.status(201).json({ lobby: newLobby });
  });

  app.post('/api/lobbies/join-code', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawCode =
      typeof (req.body as Record<string, unknown>).code === 'string'
        ? ((req.body as Record<string, unknown>).code as string).trim().toUpperCase()
        : '';
    if (!rawCode) {
      res.status(400).json({ error: 'Enter a lobby code (e.g. LB-1234).' });
      return;
    }
    const lobby = db.lobbies.find((l) => l.code.toUpperCase() === rawCode && l.status !== 'started');
    if (!lobby) {
      res.status(404).json({ error: `No active lobby found with code "${rawCode}".` });
      return;
    }
    if (lobby.status !== 'waiting') {
      res.status(400).json({ error: 'This lobby is already in Ready Check.' });
      return;
    }
    if (lobby.slots.some((s) => s.playerId === user.id)) {
      res.json({ lobby });
      return;
    }
    const maxPlayers = getLobbyMaxPlayers(lobby);
    if (lobby.slots.length >= maxPlayers) {
      res.status(400).json({ error: `Lobby is already full (${maxPlayers}/${maxPlayers}).` });
      return;
    }

    db.queue = db.queue.filter((q) => q.playerId !== user.id);
    db.lobbies.forEach((l) => {
      if (l.id !== lobby.id && l.status === 'waiting') {
        l.slots = l.slots.filter((s) => s.playerId !== user.id);
      }
    });
    db.lobbies = db.lobbies.filter((l) => l.slots.length > 0 || l.id === lobby.id);

    lobby.slots.push({
      playerId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      elo: user.elo,
      ready: false,
      joinedAt: Date.now(),
    });
    lobby.lastEventMessage = `${user.username} joined via invite code (${lobby.slots.length}/${maxPlayers}).`;

    if (lobby.slots.length === maxPlayers) {
      beginReadyCheck(lobby);
    } else {
      saveDb();
      broadcastState();
    }
    res.json({ lobby });
  });

  app.post('/api/lobbies/:id/join', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const lobby = db.lobbies.find((l) => l.id === req.params.id);
    if (!lobby) {
      res.status(404).json({ error: 'Lobby not found.' });
      return;
    }
    if (lobby.status !== 'waiting') {
      res.status(400).json({ error: 'This lobby is already in Ready Check or Started.' });
      return;
    }
    if (lobby.slots.some((s) => s.playerId === user.id)) {
      res.json({ lobby });
      return;
    }
    const maxPlayers = getLobbyMaxPlayers(lobby);
    if (lobby.slots.length >= maxPlayers) {
      res.status(400).json({ error: `Lobby is already full (${maxPlayers}/${maxPlayers}).` });
      return;
    }

    // Leave queue & any other waiting lobby first
    db.queue = db.queue.filter((q) => q.playerId !== user.id);
    db.lobbies.forEach((l) => {
      if (l.id !== lobby.id && l.status === 'waiting') {
        l.slots = l.slots.filter((s) => s.playerId !== user.id);
      }
    });
    db.lobbies = db.lobbies.filter((l) => l.slots.length > 0 || l.id === lobby.id);

    lobby.slots.push({
      playerId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      elo: user.elo,
      ready: false,
      joinedAt: Date.now(),
    });
    lobby.lastEventMessage = `${user.username} joined (${lobby.slots.length}/${maxPlayers}).`;

    if (lobby.slots.length === maxPlayers) {
      beginReadyCheck(lobby);
    } else {
      saveDb();
      broadcastState();
    }

    res.json({ lobby });
  });

  app.post('/api/lobbies/:id/leave', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const lobby = db.lobbies.find((l) => l.id === req.params.id);
    if (!lobby) {
      res.status(404).json({ error: 'Lobby not found.' });
      return;
    }
    const maxPlayers = getLobbyMaxPlayers(lobby);

    lobby.slots = lobby.slots.filter((s) => s.playerId !== user.id);
    if (lobby.status === 'ready_check') {
      clearLobbyTimers(lobby.id);
      lobby.status = 'waiting';
      lobby.readyCheckEndsAt = null;
      lobby.slots = lobby.slots.map((s) => ({ ...s, ready: false }));
      lobby.lastEventMessage = `${user.username} left during Ready Check. Waiting for ${maxPlayers} players.`;
    } else {
      lobby.lastEventMessage = `${user.username} left the lobby.`;
    }

    if (lobby.slots.length === 0) {
      clearLobbyTimers(lobby.id);
      db.lobbies = db.lobbies.filter((l) => l.id !== lobby.id);
    } else if (lobby.hostId === user.id) {
      const nextHost = lobby.slots[0];
      lobby.hostId = nextHost.playerId;
      lobby.hostUsername = nextHost.username;
    }

    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/lobbies/:id/accept', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const lobby = db.lobbies.find((l) => l.id === req.params.id);
    if (!lobby) {
      res.status(404).json({ error: 'Lobby not found.' });
      return;
    }
    if (lobby.status !== 'ready_check') {
      res.status(400).json({ error: 'Ready Check is not currently active.' });
      return;
    }
    const slot = lobby.slots.find((s) => s.playerId === user.id);
    if (!slot) {
      res.status(403).json({ error: 'You are not in this lobby.' });
      return;
    }

    const maxPlayers = getLobbyMaxPlayers(lobby);
    slot.ready = true;
    const readyCount = lobby.slots.filter((s) => s.ready).length;
    lobby.lastEventMessage = `${readyCount}/${maxPlayers} players accepted.`;

    if (lobby.slots.length === maxPlayers && readyCount === maxPlayers) {
      const match = startMatchFromLobby(lobby);
      res.json({ lobby, match });
      return;
    }

    saveDb();
    broadcastState();
    res.json({ lobby });
  });

  app.post('/api/lobbies/:id/add-bot', requireAdmin, (req: AuthedRequest, res) => {
    const lobby = db.lobbies.find((l) => l.id === req.params.id);
    if (!lobby) {
      res.status(404).json({ error: 'Lobby not found.' });
      return;
    }
    if (lobby.status !== 'waiting') {
      res.status(400).json({ error: 'Bots can only be added while the lobby is waiting.' });
      return;
    }

    const maxPlayers = getLobbyMaxPlayers(lobby);
    const openSlots = maxPlayers - lobby.slots.length;
    if (openSlots <= 0) {
      res.status(400).json({ error: `Lobby is already full (${maxPlayers}/${maxPlayers}).` });
      return;
    }

    const rawCount = (req.body as Record<string, unknown>)?.count;
    const requestedCount =
      rawCount === 'fill'
        ? openSlots
        : typeof rawCount === 'number' && Number.isFinite(rawCount)
        ? Math.floor(rawCount)
        : 1;
    const addCount = Math.max(1, Math.min(openSlots, requestedCount));

    const BOT_NAMES = [
      'Bot_Tenger',
      'Bot_Batu',
      'Bot_Nomad',
      'Bot_Khan',
      'Bot_Steppe',
      'Bot_Altai',
      'Bot_Sukh',
      'Bot_Eagle',
      'Bot_Wolf',
      'Bot_Storm',
      'Bot_Gobi',
      'Bot_Iron',
    ];

    const hostSlot = lobby.slots.find((s) => s.playerId === lobby.hostId) ?? lobby.slots[0];
    const baseElo = hostSlot?.elo ?? 1100;
    const usedNames = new Set(lobby.slots.map((s) => s.username.toLowerCase()));
    const addedNames: string[] = [];

    for (let i = 0; i < addCount; i += 1) {
      let botName = BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase()));
      if (!botName) {
        let suffix = lobby.slots.length + 1;
        while (usedNames.has(`bot_${suffix}`)) suffix += 1;
        botName = `Bot_${suffix}`;
      }
      usedNames.add(botName.toLowerCase());
      addedNames.push(botName);

      const botElo = Math.max(800, Math.min(2400, baseElo - 25 - i * 20));
      lobby.slots.push({
        playerId: `bot-${crypto.randomBytes(4).toString('hex')}`,
        username: botName,
        avatarUrl: '',
        elo: botElo,
        ready: false,
        joinedAt: Date.now() + i,
      });
    }

    lobby.lastEventMessage =
      addCount === 1
        ? `Owner added ${addedNames[0]} to lobby (${lobby.slots.length}/${maxPlayers}).`
        : `Owner added ${addCount} bots (${lobby.slots.length}/${maxPlayers}).`;

    if (lobby.slots.length >= maxPlayers) {
      beginReadyCheck(lobby);
    } else {
      saveDb();
      broadcastState();
    }

    res.json({ lobby, addedCount: addCount });
  });

  app.post('/api/lobbies/:id/chat', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const lobby = db.lobbies.find((l) => l.id === req.params.id);
    if (!lobby) {
      res.status(404).json({ error: 'Lobby not found.' });
      return;
    }
    if (!lobby.slots.some((s) => s.playerId === user.id)) {
      res.status(403).json({ error: 'Join the lobby to send messages.' });
      return;
    }
    const text =
      typeof (req.body as Record<string, unknown>).text === 'string'
        ? ((req.body as Record<string, unknown>).text as string).trim()
        : '';
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const recentMsgs = (lobby.chatMessages ?? []).slice(-4).map((m) => `${m.senderUsername}: ${m.text}`);
    const modCheck = await runAutoChatModeration(
      user,
      'lobby',
      text,
      recentMsgs,
      `Lobby ${lobby.code}`
    );
    if (!modCheck.allowed) {
      res.status(403).json({ error: modCheck.error });
      return;
    }
    if (!Array.isArray(lobby.chatMessages)) lobby.chatMessages = [];
    const msg: DbChatMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      senderId: user.id,
      senderUsername: user.username,
      text: text.slice(0, 240),
      createdAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    };
    lobby.chatMessages = [...lobby.chatMessages.slice(-49), msg];
    saveDb();
    broadcastState();
    res.json({ message: msg, aiWarning: modCheck.warning ?? null });
  });

  // MATCH WORKFLOW ROUTES
  app.post('/api/matches/:id/chat', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const text =
      typeof (req.body as Record<string, unknown>).text === 'string'
        ? ((req.body as Record<string, unknown>).text as string).trim()
        : '';
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const recentMsgs = (match.chatMessages ?? []).slice(-4).map((m) => `${m.senderUsername}: ${m.text}`);
    const modCheck = await runAutoChatModeration(
      user,
      'match',
      text,
      recentMsgs,
      `Match ${match.matchCode}`
    );
    if (!modCheck.allowed) {
      res.status(403).json({ error: modCheck.error });
      return;
    }
    if (!Array.isArray(match.chatMessages)) match.chatMessages = [];
    const msg: DbChatMessage = {
      id: `mmsg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      senderId: user.id,
      senderUsername: user.username,
      text: text.slice(0, 240),
      createdAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    };
    match.chatMessages = [...match.chatMessages.slice(-49), msg];
    saveDb();
    broadcastState();
    res.json({ message: msg, aiWarning: modCheck.warning ?? null });
  });

  app.post('/api/matches/:id/standoff-link', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const isParticipant =
      match.hostPlayerId === user.id ||
      match.players.some((p) => p.playerId === user.id) ||
      isOwnerAdminEmail(user.email);
    if (!isParticipant) {
      res.status(403).json({ error: 'Only match participants can update the custom lobby link.' });
      return;
    }
    const link =
      typeof (req.body as Record<string, unknown>).standoffLink === 'string'
        ? ((req.body as Record<string, unknown>).standoffLink as string).trim()
        : '';
    if (!link.startsWith('standoff2://') || link.length > 240) {
      res.status(400).json({ error: 'Link must start with standoff2://' });
      return;
    }
    match.standoffLink = link;
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/draft-pick', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match || match.status !== 'draft') {
      res.status(400).json({ error: 'Match is not currently in Captain Draft phase.' });
      return;
    }

    const targetPlayerId =
      typeof (req.body as Record<string, unknown>).playerId === 'string'
        ? ((req.body as Record<string, unknown>).playerId as string).trim()
        : '';
    const targetSlot = match.players.find(
      (p) => p.playerId === targetPlayerId && p.teamSide === null
    );
    if (!targetSlot) {
      res.status(400).json({ error: 'Selected player is not available in the draft pool.' });
      return;
    }

    const turnSide: 'A' | 'B' = match.draftTurnSide === 'B' ? 'B' : 'A';
    const activeCaptainId = turnSide === 'A' ? match.teamACaptainId : match.teamBCaptainId;

    if (activeCaptainId && user.id !== activeCaptainId) {
      const capSlot = match.players.find((p) => p.playerId === activeCaptainId);
      res.status(403).json({
        error: `It is Team ${turnSide} Captain (${capSlot?.username ?? 'Captain'})'s turn to draft.`,
      });
      return;
    }

    clearDraftTimer(match.id);
    if (!Array.isArray(match.draftHistory)) match.draftHistory = [];
    targetSlot.teamSide = turnSide;
    match.draftHistory.push({
      playerId: targetSlot.playerId,
      username: targetSlot.username,
      side: turnSide,
      byUsername: user.username,
      pickNumber: match.draftHistory.length + 1,
      at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    });
    match.draftPickIndex = (match.draftPickIndex ?? match.draftHistory.length - 1) + 1;

    advanceDraftTurn(match);
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/ban-map', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    const mapName = (req.body as Record<string, unknown>).mapName as StandoffMapName;
    if (!match || match.status !== 'veto') {
      res.status(400).json({ error: 'Match is not in veto phase.' });
      return;
    }
    if (!ALL_MAPS.includes(mapName) || match.bannedMaps.includes(mapName)) {
      res.status(400).json({ error: 'Invalid or already banned map.' });
      return;
    }

    const turnSide: 'A' | 'B' = match.vetoTurnSide === 'B' ? 'B' : 'A';
    const captainA = match.teamACaptainId || match.players.find((p) => p.teamSide === 'A')?.playerId;
    const captainB = match.teamBCaptainId || match.players.find((p) => p.teamSide === 'B')?.playerId;
    const activeCaptainId = turnSide === 'A' ? captainA : captainB;
    const isAdminUser = isOwnerAdminEmail(user.email);

    if (activeCaptainId && user.id !== activeCaptainId && !isAdminUser) {
      const capUser = db.players.find((p) => p.id === activeCaptainId);
      res.status(403).json({
        error: `It is Team ${turnSide} Captain (${capUser?.username ?? 'Captain'})'s turn to ban a map.`,
      });
      return;
    }

    match.bannedMaps.push(mapName);
    if (!Array.isArray(match.vetoHistory)) match.vetoHistory = [];
    match.vetoHistory.push({
      mapName,
      side: turnSide,
      byUsername: user.username,
      at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    });

    const remaining = ALL_MAPS.filter((m) => !match.bannedMaps.includes(m));
    if (remaining.length === 1) {
      match.mapName = remaining[0];
      match.status = 'ready';
    } else {
      const nextSide: 'A' | 'B' = turnSide === 'A' ? 'B' : 'A';
      const nextCaptainId = nextSide === 'A' ? captainA : captainB;
      if (nextCaptainId && nextCaptainId.startsWith('bot-') && remaining.length > 1) {
        const botPick = remaining[Math.floor(Math.random() * remaining.length)];
        const botSlot = match.players.find((p) => p.playerId === nextCaptainId);
        match.bannedMaps.push(botPick);
        match.vetoHistory.push({
          mapName: botPick,
          side: nextSide,
          byUsername: botSlot?.username ?? 'Bot',
          at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        });
        const afterBotRemaining = ALL_MAPS.filter((m) => !match.bannedMaps.includes(m));
        if (afterBotRemaining.length === 1) {
          match.mapName = afterBotRemaining[0];
          match.status = 'ready';
        } else {
          match.vetoTurnSide = turnSide;
        }
      } else {
        match.vetoTurnSide = nextSide;
      }
    }
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match || (match.status !== 'ready' && match.status !== 'scheduled')) {
      res.status(400).json({ error: 'Match is not ready to start.' });
      return;
    }
    const isParticipant =
      match.hostPlayerId === user.id ||
      match.players.some((p) => p.playerId === user.id) ||
      isStaffUser(user);
    if (!isParticipant) {
      res.status(403).json({ error: 'Only match participants can start the custom room.' });
      return;
    }
    match.status = 'in_progress';
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/schedule', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const canSchedule =
      match.hostPlayerId === user.id ||
      match.teamACaptainId === user.id ||
      match.teamBCaptainId === user.id ||
      isStaffUser(user);
    if (!canSchedule) {
      res.status(403).json({ error: 'Only captains or staff can schedule this match.' });
      return;
    }
    if (!['ready', 'scheduled'].includes(match.status)) {
      res.status(400).json({ error: 'Match can only be scheduled when Ready or Scheduled.' });
      return;
    }
    const scheduledAt =
      typeof (req.body as Record<string, unknown>).scheduledAt === 'string'
        ? ((req.body as Record<string, unknown>).scheduledAt as string).trim()
        : '';
    if (!scheduledAt) {
      res.status(400).json({ error: 'Schedule date/time is required.' });
      return;
    }
    match.scheduledAt = scheduledAt.slice(0, 64);
    match.status = 'scheduled';
    for (const slot of match.players) {
      pushNotification(
        slot.playerId,
        `Match Scheduled · ${match.matchCode}`,
        `${match.teamAName} vs ${match.teamBName} scheduled for ${match.scheduledAt}.`,
        'play',
        { category: 'match_invite' }
      );
    }
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/confirm-result', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match || match.status !== 'pending_verification') {
      res.status(400).json({ error: 'Match is not awaiting verification.' });
      return;
    }
    const userSlot = match.players.find((p) => p.playerId === user.id);
    const submitterSlot = match.submittedBy ? match.players.find((p) => p.playerId === match.submittedBy) : null;
    if (!userSlot && !isStaffUser(user)) {
      res.status(403).json({ error: 'Only match participants can confirm submitted scores.' });
      return;
    }
    if (submitterSlot && userSlot && submitterSlot.teamSide === userSlot.teamSide && !isStaffUser(user)) {
      res.status(400).json({ error: 'Opponent team member must confirm the score.' });
      return;
    }
    match.opponentConfirmedBy = user.id;
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/dispute', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (match.status === 'verified' || match.status === 'cancelled') {
      res.status(400).json({ error: 'Cannot dispute a finalized match.' });
      return;
    }
    const isParticipant = match.players.some((p) => p.playerId === user.id) || isStaffUser(user);
    if (!isParticipant) {
      res.status(403).json({ error: 'Only match participants or staff can file a dispute.' });
      return;
    }
    const reason =
      typeof (req.body as Record<string, unknown>).reason === 'string'
        ? ((req.body as Record<string, unknown>).reason as string).trim()
        : '';
    if (!reason || reason.length < 5) {
      res.status(400).json({ error: 'Provide a clear dispute reason (at least 5 characters).' });
      return;
    }
    match.status = 'disputed';
    match.disputeReason = reason.slice(0, 300);
    match.disputedBy = user.id;
    for (const staff of db.players.filter((p) => !p.isBanned && isStaffUser(p))) {
      pushNotification(
        staff.id,
        `Match Disputed · ${match.matchCode}`,
        `${user.username} disputed ${match.matchCode}: ${match.disputeReason}`,
        'admin',
        { category: 'match_result' }
      );
    }
    saveDb();
    broadcastState();
    if (db.aiModeratorConfig.enabled && db.aiModeratorConfig.autoInspectDisputes) {
      void runMatchAiAuditInternal(match).catch(() => {});
    }
    res.json({ match });
  });

  function cancelMatchByStaff(match: DbMatch, actor: DbPlayer, note?: string): void {
    match.status = 'cancelled';
    match.draftTurnEndsAt = null;
    clearDraftTimer(match.id);
    for (const linkedLobby of db.lobbies) {
      if (linkedLobby.matchId === match.id) clearLobbyTimers(linkedLobby.id);
    }
    db.lobbies = db.lobbies.filter((l) => l.matchId !== match.id);
    match.cancelledBy = actor.id;
    match.cancelResolutionNote = note || match.cancelResolutionNote || 'Cancelled by Moderator';
    for (const slot of match.players) {
      if (slot.playerId.startsWith('bot-')) continue;
      pushNotification(
        slot.playerId,
        `Match Cancelled · ${match.matchCode}`,
        `${match.matchCode} (${match.teamAName} vs ${match.teamBName}) was cancelled by Moderator ${actor.username}.`,
        'play',
        { category: 'match_result' }
      );
    }
  }

  app.post('/api/matches/:id/cancel-request', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (match.status === 'verified' || match.status === 'cancelled') {
      res.status(400).json({ error: 'Finalized matches cannot be cancelled.' });
      return;
    }
    const isParticipant =
      match.hostPlayerId === user.id ||
      match.players.some((p) => p.playerId === user.id) ||
      isStaffUser(user);
    if (!isParticipant) {
      res.status(403).json({ error: 'Only match participants can request match cancellation.' });
      return;
    }
    if (match.cancelRequestedBy) {
      res.status(400).json({ error: 'A cancel request for this match is already awaiting moderator review.' });
      return;
    }
    const rawReason = (req.body as Record<string, unknown> | undefined)?.reason;
    const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 300) : '';
    if (reason.length < 3) {
      res.status(400).json({ error: 'Provide a short reason to send the cancel request to a moderator (min 3 characters).' });
      return;
    }

    match.cancelRequestedBy = user.id;
    match.cancelRequestedByUsername = user.username;
    match.cancelRequestReason = reason;
    match.cancelRequestedAt = new Date().toISOString();

    for (const staff of db.players.filter((p) => !p.isBanned && isStaffUser(p))) {
      pushNotification(
        staff.id,
        `Match Cancel Request · ${match.matchCode}`,
        `${user.username} requested cancellation for ${match.matchCode}: ${reason}`,
        'admin',
        { category: 'match_result' }
      );
    }
    for (const slot of match.players) {
      if (slot.playerId === user.id || slot.playerId.startsWith('bot-')) continue;
      pushNotification(
        slot.playerId,
        `Cancel Request Sent · ${match.matchCode}`,
        `${user.username} sent a match cancel request to moderators (${reason}).`,
        'play',
        { category: 'match_result' }
      );
    }
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/matches/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!isStaffUser(user)) {
      res.status(403).json({
        error: 'Only moderators or admins can cancel a match. Submit a cancel request for moderator review.',
      });
      return;
    }
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (match.status === 'verified') {
      res.status(400).json({ error: 'Verified matches cannot be cancelled.' });
      return;
    }
    if (match.status === 'cancelled') {
      res.status(400).json({ error: 'Match is already cancelled.' });
      return;
    }
    const rawNote = (req.body as Record<string, unknown> | undefined)?.note;
    const note = typeof rawNote === 'string' ? rawNote.trim().slice(0, 300) : '';
    cancelMatchByStaff(match, user, note || undefined);
    logAdminAudit(user, 'match_cancelled', 'match', match.id, `Cancelled ${match.matchCode}${note ? `: ${note}` : ''}`);
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/admin/matches/:id/resolve-cancel', requireModerator, (req: AuthedRequest, res) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (match.status === 'verified' || match.status === 'cancelled') {
      res.status(400).json({ error: 'Finalized matches cannot be modified.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.action !== 'approve' && body.action !== 'reject') {
      res.status(400).json({ error: 'Invalid action. Expected "approve" or "reject".' });
      return;
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

    if (body.action === 'approve') {
      cancelMatchByStaff(match, req.user!, note || 'Cancel request approved by Moderator');
      logAdminAudit(
        req.user!,
        'match_cancel_approved',
        'match',
        match.id,
        `Approved cancel request for ${match.matchCode}${note ? `: ${note}` : ''}`
      );
      saveDb();
      broadcastState();
      res.json({ match });
      return;
    }

    const requesterId = match.cancelRequestedBy;
    match.cancelRequestedBy = null;
    match.cancelRequestedByUsername = null;
    match.cancelRequestReason = null;
    match.cancelRequestedAt = null;
    match.cancelResolutionNote = note || 'Cancel request rejected by Moderator';
    if (requesterId && !requesterId.startsWith('bot-')) {
      pushNotification(
        requesterId,
        `Cancel Request Declined · ${match.matchCode}`,
        `Moderator ${req.user!.username} declined the cancel request for ${match.matchCode}.${note ? ` (${note})` : ''}`,
        'play',
        { category: 'match_result' }
      );
    }
    logAdminAudit(
      req.user!,
      'match_cancel_rejected',
      'match',
      match.id,
      `Rejected cancel request for ${match.matchCode}${note ? `: ${note}` : ''}`
    );
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.delete('/api/matches/:id', requireAdmin, (req: AuthedRequest, res) => {
    const idx = db.matches.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const [removed] = db.matches.splice(idx, 1);
    clearDraftTimer(removed.id);
    for (const linkedLobby of db.lobbies) {
      if (linkedLobby.matchId === removed.id) clearLobbyTimers(linkedLobby.id);
    }
    db.lobbies = db.lobbies.filter((l) => l.matchId !== removed.id);
    logAdminAudit(req.user!, 'match_deleted', 'match', removed.id, `Deleted ${removed.matchCode}`);
    saveDb();
    broadcastState();
    res.json({ ok: true, deletedId: removed.id });
  });

  app.post('/api/admin/matches/clear', requireAdmin, (req: AuthedRequest, res) => {
    const rawFilter =
      typeof (req.body as Record<string, unknown>)?.filter === 'string'
        ? ((req.body as Record<string, unknown>).filter as string).trim()
        : 'all';
    const allowed = new Set([
      'all',
      'active',
      'scheduled',
      'pending_verification',
      'disputed',
      'verified',
      'cancelled',
    ]);
    const filter = allowed.has(rawFilter) ? rawFilter : 'all';

    const shouldRemove = (m: DbMatch): boolean => {
      if (filter === 'all') return true;
      if (filter === 'active') {
        return ['draft', 'veto', 'ready', 'in_progress'].includes(m.status);
      }
      return m.status === filter;
    };

    const toRemove = db.matches.filter(shouldRemove);
    const removeIds = new Set(toRemove.map((m) => m.id));

    for (const m of toRemove) {
      clearDraftTimer(m.id);
    }
    for (const linkedLobby of db.lobbies) {
      if (linkedLobby.matchId && removeIds.has(linkedLobby.matchId)) {
        clearLobbyTimers(linkedLobby.id);
      }
    }
    db.lobbies = db.lobbies.filter((l) => !l.matchId || !removeIds.has(l.matchId));
    db.matches = db.matches.filter((m) => !removeIds.has(m.id));

    if (toRemove.length > 0) {
      logAdminAudit(
        req.user!,
        'matches_cleared',
        'match',
        filter,
        `Cleared ${toRemove.length} match(es) (${filter})`
      );
      saveDb();
      broadcastState();
    }

    res.json({ ok: true, removedCount: toRemove.length });
  });

  app.post('/api/matches/:id/submit-result', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    if (match.status === 'draft') {
      res.status(400).json({ error: 'Complete Captain Draft before submitting match results.' });
      return;
    }
    if (match.status === 'verified') {
      res.status(400).json({ error: 'This match has already been verified.' });
      return;
    }
    const isParticipant =
      match.hostPlayerId === user.id ||
      match.players.some((p) => p.playerId === user.id) ||
      isOwnerAdminEmail(user.email);
    if (!isParticipant) {
      res.status(403).json({ error: 'Only match participants or owner admin can submit scores.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const scoreA = Number(body.teamAScore);
    const scoreB = Number(body.teamBScore);
    const proofUrl = typeof body.proofUrl === 'string' ? body.proofUrl.trim() : '';
    const proofImgCheck = sanitizeProofImageInput(
      body.proofImageUrl,
      'End-of-match leaderboard screenshot'
    );
    if (proofImgCheck.ok === false) {
      res.status(400).json({ error: proofImgCheck.error });
      return;
    }
    const idImgCheck = sanitizeProofImageInput(
      body.standoffIdImageUrl,
      'Standoff 2 ID screenshot'
    );
    if (idImgCheck.ok === false) {
      res.status(400).json({ error: idImgCheck.error });
      return;
    }

    if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0 || scoreA > 30 || scoreB > 30) {
      res.status(400).json({ error: 'Scores must be integers between 0 and 30.' });
      return;
    }
    if (scoreA === scoreB) {
      res.status(400).json({ error: 'Competitive matches must have a winner.' });
      return;
    }
    if (!proofImgCheck.value || !idImgCheck.value) {
      res.status(400).json({
        error:
          'Both the end-of-match leaderboard screenshot and Standoff 2 ID screenshot are required for moderator review.',
      });
      return;
    }

    match.teamAScore = scoreA;
    match.teamBScore = scoreB;
    match.proofUrl =
      proofUrl.slice(0, 300) || 'Leaderboard + Standoff 2 ID Screenshots';
    match.proofImageUrl = proofImgCheck.value;
    match.standoffIdImageUrl = idImgCheck.value;
    match.submittedBy = user.id;
    match.status = 'pending_verification';

    // Automatically delete the associated lobby once result is submitted to moderation
    for (const linkedLobby of db.lobbies) {
      if (linkedLobby.matchId === match.id) {
        clearLobbyTimers(linkedLobby.id);
      }
    }
    db.lobbies = db.lobbies.filter((l) => l.matchId !== match.id);

    const staffMembers = db.players.filter(
      (p) => !p.isBanned && isStaffUser(p) && p.id !== user.id
    );
    const staffIds = new Set(staffMembers.map((p) => p.id));
    for (const staff of staffMembers) {
      pushNotification(
        staff.id,
        'Moderator Review Needed',
        `${user.username} submitted ${match.matchCode} (${scoreA}:${scoreB}) with Leaderboard + Standoff 2 ID screenshots.`,
        'admin',
        { category: 'match_result' }
      );
    }
    for (const slot of match.players) {
      if (staffIds.has(slot.playerId)) continue;
      pushNotification(
        slot.playerId,
        `Match ${match.matchCode} Sent to Moderator`,
        `Score ${scoreA}:${scoreB} and both proof screenshots were submitted for moderator verification.`,
        'play',
        { category: 'match_result' }
      );
    }
    saveDb();
    broadcastState();
    if (db.aiModeratorConfig.enabled && db.aiModeratorConfig.autoInspectDisputes) {
      void runMatchAiAuditInternal(match).catch(() => {});
    }
    res.json({ match });
  });

  // TEAMS & CLANS ROUTES
  app.post('/api/teams', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const tag = typeof body.tag === 'string' ? body.tag.trim().toUpperCase() : '';
    const region = typeof body.region === 'string' ? body.region.trim() : 'Ulaanbaatar';
    const rawEmblem = typeof body.emblemUrl === 'string' ? body.emblemUrl.trim() : '';
    const emblemCheck = rawEmblem ? sanitizeAvatarInput(rawEmblem) : null;
    if (emblemCheck && emblemCheck.ok === false) {
      res.status(400).json({ error: emblemCheck.error });
      return;
    }
    const emblemUrl = emblemCheck && emblemCheck.ok ? emblemCheck.value : 'svg:ember';

    if (name.length < 3 || name.length > 28) {
      res.status(400).json({ error: 'Team name must be 3–28 characters.' });
      return;
    }
    if (tag.length < 2 || tag.length > 5) {
      res.status(400).json({ error: 'Team tag must be 2–5 characters.' });
      return;
    }
    if (db.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'Team name already exists.' });
      return;
    }

    // Remove from old team cleanly
    removePlayerFromAllTeams(user.id);

    const team: DbTeam = {
      id: `t-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      tag,
      ownerId: user.id,
      captainId: user.id,
      emblemUrl,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 280) : '',
      achievements: [],
      memberIds: [user.id],
      memberRoles: { [user.id]: 'owner' },
      wins: 0,
      losses: 0,
      region: region || 'Ulaanbaatar',
    };

    db.teams.unshift(team);
    user.teamId = team.id;
    saveDb();
    broadcastState();
    res.status(201).json({ team });
  });

  app.patch('/api/teams/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    const isTeamStaff = team.ownerId === user.id || team.captainId === user.id || isStaffUser(user);
    if (!isTeamStaff) {
      res.status(403).json({ error: 'Only team owner, captain, or platform staff can edit team info.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (typeof body.description === 'string') {
      team.description = body.description.trim().slice(0, 280);
    }
    if (typeof body.emblemUrl === 'string' && body.emblemUrl.trim()) {
      const check = sanitizeAvatarInput(body.emblemUrl.trim());
      if (check.ok === false) {
        res.status(400).json({ error: check.error });
        return;
      }
      team.emblemUrl = check.value;
    }
    saveDb();
    broadcastState();
    res.json({ team });
  });

  app.post('/api/teams/:id/role', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if ((team.ownerId ?? team.captainId) !== user.id && !isStaffUser(user)) {
      res.status(403).json({ error: 'Only the Team Owner can manage team roles.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
    const role = body.role;
    if (!memberId || !team.memberIds.includes(memberId)) {
      res.status(400).json({ error: 'Member not found in team roster.' });
      return;
    }
    if (role !== 'owner' && role !== 'captain' && role !== 'player') {
      res.status(400).json({ error: 'Role must be owner, captain, or player.' });
      return;
    }
    if (!team.memberRoles) team.memberRoles = {};
    if (role === 'owner') {
      const prevOwner = team.ownerId ?? team.captainId;
      if (prevOwner && prevOwner !== memberId) {
        team.memberRoles[prevOwner] = 'captain';
      }
      team.ownerId = memberId;
      team.captainId = memberId;
    } else if (role === 'captain') {
      team.captainId = memberId;
    }
    team.memberRoles[memberId] = role;
    saveDb();
    broadcastState();
    res.json({ team });
  });

  app.post('/api/teams/:id/join', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (user.isBanned) {
      res.status(403).json({ error: 'Suspended accounts cannot join teams.' });
      return;
    }
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (team.memberIds.includes(user.id)) {
      res.status(400).json({ error: 'You are already a member of this team.' });
      return;
    }
    if (team.memberIds.length >= 5) {
      res.status(400).json({ error: 'Team roster is full (5/5).' });
      return;
    }
    const existingPending = db.teamJoinRequests.find(
      (jr) => jr.teamId === team.id && jr.applicantId === user.id && jr.status === 'pending'
    );
    if (existingPending) {
      res.status(409).json({ error: 'Join request already pending leader approval.' });
      return;
    }

    const request: DbTeamJoinRequest = {
      id: `jr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      teamId: team.id,
      teamName: team.name,
      teamTag: team.tag,
      applicantId: user.id,
      applicantUsername: user.username,
      applicantAvatarUrl: user.avatarUrl,
      applicantElo: user.elo,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.teamJoinRequests.unshift(request);
    if (db.teamJoinRequests.length > 200) {
      db.teamJoinRequests = db.teamJoinRequests.slice(0, 200);
    }

    for (const leaderId of getTeamLeaderIds(team)) {
      pushNotification(
        leaderId,
        `Join Request · [${team.tag}] ${team.name}`,
        `${user.username} (${user.elo} ELO) requested to join [${team.tag}] ${team.name}.`,
        'teams',
        { category: 'team_join_request', joinRequestId: request.id, teamId: team.id }
      );
    }

    saveDb();
    broadcastState();
    res.status(201).json({ ok: true, pending: true, request });
  });

  app.post('/api/teams/join-requests/:requestId/respond', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const joinReq = db.teamJoinRequests.find((jr) => jr.id === req.params.requestId);
    if (!joinReq) {
      res.status(404).json({ error: 'Join request not found.' });
      return;
    }
    const team = db.teams.find((t) => t.id === joinReq.teamId);
    if (!team) {
      joinReq.status = 'declined';
      saveDb();
      broadcastState();
      res.status(404).json({ error: 'This team no longer exists.' });
      return;
    }
    if (!isTeamLeader(team, user.id)) {
      res.status(403).json({ error: 'Only the team leader can approve or decline join requests.' });
      return;
    }
    if (joinReq.status !== 'pending') {
      res.status(400).json({ error: `Join request has already been ${joinReq.status}.` });
      return;
    }

    const approve = Boolean((req.body as Record<string, unknown>).approve);
    if (approve) {
      const applicant = db.players.find((p) => p.id === joinReq.applicantId);
      if (!applicant) {
        joinReq.status = 'declined';
        saveDb();
        broadcastState();
        res.status(404).json({ error: 'Applicant account not found.' });
        return;
      }
      if (applicant.isBanned) {
        res.status(400).json({ error: 'Cannot approve a suspended player.' });
        return;
      }
      if (!team.memberIds.includes(applicant.id)) {
        if (team.memberIds.length >= 5) {
          res.status(400).json({ error: 'Team roster is already full (5/5).' });
          return;
        }
        removePlayerFromAllTeams(applicant.id);
        team.memberIds.push(applicant.id);
      }
      if (!team.memberRoles) team.memberRoles = {};
      if (!team.memberRoles[applicant.id]) {
        team.memberRoles[applicant.id] = 'player';
      }
      applicant.teamId = team.id;
      joinReq.status = 'approved';
      joinReq.respondedBy = user.id;
      joinReq.respondedAt = new Date().toISOString();

      pushNotification(
        applicant.id,
        `Joined [${team.tag}] ${team.name}`,
        `${user.username} approved your request to join [${team.tag}] ${team.name}.`,
        'teams',
        { category: 'team_join_request', teamId: team.id }
      );
    } else {
      joinReq.status = 'declined';
      joinReq.respondedBy = user.id;
      joinReq.respondedAt = new Date().toISOString();
      pushNotification(
        joinReq.applicantId,
        `Join Request Declined`,
        `${user.username} declined your request to join [${team.tag}] ${team.name}.`,
        'teams',
        { category: 'team_join_request', teamId: team.id }
      );
    }

    db.notifications.forEach((n) => {
      if (n.joinRequestId === joinReq.id) {
        n.isRead = true;
      }
    });

    saveDb();
    broadcastState();
    res.json({ ok: true, request: joinReq, team });
  });

  app.delete('/api/teams/join-requests/:requestId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const joinReq = db.teamJoinRequests.find((jr) => jr.id === req.params.requestId);
    if (!joinReq) {
      res.status(404).json({ error: 'Join request not found.' });
      return;
    }
    if (joinReq.applicantId !== user.id) {
      res.status(403).json({ error: 'Only the applicant can cancel this join request.' });
      return;
    }
    if (joinReq.status !== 'pending') {
      res.status(400).json({ error: `Cannot cancel a request that is already ${joinReq.status}.` });
      return;
    }
    db.teamJoinRequests = db.teamJoinRequests.filter((jr) => jr.id !== joinReq.id);
    db.notifications = db.notifications.filter((n) => n.joinRequestId !== joinReq.id);
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/teams/leave', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    removePlayerFromAllTeams(user.id);
    user.teamId = null;
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/teams/:id/kick', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (!isTeamLeader(team, user.id) && !isOwnerAdminEmail(user.email)) {
      res.status(403).json({ error: 'Only team leadership can kick roster members.' });
      return;
    }
    const memberId = typeof (req.body as Record<string, unknown>).memberId === 'string'
      ? ((req.body as Record<string, unknown>).memberId as string).trim()
      : '';
    if (
      !memberId ||
      memberId === user.id ||
      memberId === team.ownerId ||
      memberId === team.captainId ||
      !team.memberIds.includes(memberId)
    ) {
      res.status(400).json({ error: 'Select a non-leader team member to remove.' });
      return;
    }
    team.memberIds = team.memberIds.filter((id) => id !== memberId);
    if (team.memberRoles) {
      delete team.memberRoles[memberId];
    }
    const kickedPlayer = db.players.find((p) => p.id === memberId);
    if (kickedPlayer && kickedPlayer.teamId === team.id) {
      kickedPlayer.teamId = null;
      pushNotification(
        kickedPlayer.id,
        'Removed from Team Roster',
        `You were removed from [${team.tag}] ${team.name}.`,
        'teams'
      );
    }
    saveDb();
    broadcastState();
    res.json({ team });
  });

  app.post('/api/teams/:id/transfer-captain', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (!isTeamLeader(team, user.id) && !isOwnerAdminEmail(user.email)) {
      res.status(403).json({ error: 'Only team leadership can transfer captaincy.' });
      return;
    }
    const memberId = typeof (req.body as Record<string, unknown>).memberId === 'string'
      ? ((req.body as Record<string, unknown>).memberId as string).trim()
      : '';
    if (!memberId || !team.memberIds.includes(memberId)) {
      res.status(400).json({ error: 'Target must be a member of the team.' });
      return;
    }
    const prevCaptainId = team.captainId;
    team.captainId = memberId;
    if (!team.memberRoles) team.memberRoles = {};
    if (prevCaptainId && prevCaptainId !== memberId && prevCaptainId !== team.ownerId && team.memberRoles[prevCaptainId] === 'captain') {
      team.memberRoles[prevCaptainId] = 'player';
    }
    if (team.memberRoles[memberId] !== 'owner') {
      team.memberRoles[memberId] = 'captain';
    }
    saveDb();
    broadcastState();
    res.json({ team });
  });

  app.delete('/api/teams/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    const canDisband =
      isOwnerAdminEmail(user.email) ||
      (team.ownerId ? team.ownerId === user.id : isTeamLeader(team, user.id));
    if (!canDisband) {
      res.status(403).json({ error: 'Only the team owner or admin can disband this team.' });
      return;
    }
    for (const memberId of team.memberIds) {
      const p = db.players.find((pl) => pl.id === memberId);
      if (p && p.teamId === team.id) p.teamId = null;
    }
    db.tournaments.forEach((tr) => {
      if (tr.status === 'open') {
        tr.registeredTeamIds = tr.registeredTeamIds.filter((tid) => tid !== team.id);
      }
    });
    db.teams = db.teams.filter((t) => t.id !== team.id);
    db.teamInvites = db.teamInvites.filter((inv) => inv.teamId !== team.id);
    db.teamJoinRequests = db.teamJoinRequests.filter((jr) => jr.teamId !== team.id);
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/teams/:id/invite', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const team = db.teams.find((t) => t.id === req.params.id);
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    if (!isTeamLeader(team, user.id) && !isOwnerAdminEmail(user.email)) {
      res.status(403).json({ error: 'Only team leadership can invite players.' });
      return;
    }
    if (team.memberIds.length >= 5) {
      res.status(400).json({ error: 'Team roster is already full (5/5).' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawTarget =
      typeof body.target === 'string'
        ? body.target.trim()
        : typeof body.username === 'string'
        ? body.username.trim()
        : typeof body.playerId === 'string'
        ? body.playerId.trim()
        : '';
    if (!rawTarget) {
      res.status(400).json({ error: 'Enter a player username or Standoff 2 ID.' });
      return;
    }

    const needle = rawTarget.toLowerCase();
    const targetPlayer = db.players.find(
      (p) =>
        p.id.toLowerCase() === needle ||
        p.username.toLowerCase() === needle ||
        p.standoffId === rawTarget
    );
    if (!targetPlayer) {
      res.status(404).json({ error: `Player "${rawTarget}" not found.` });
      return;
    }
    if (targetPlayer.isBanned) {
      res.status(400).json({ error: 'Cannot invite a suspended player.' });
      return;
    }
    if (targetPlayer.id === user.id || team.memberIds.includes(targetPlayer.id)) {
      res.status(400).json({ error: `${targetPlayer.username} is already on this team.` });
      return;
    }
    const existingPending = db.teamInvites.find(
      (inv) =>
        inv.teamId === team.id &&
        inv.inviteeId === targetPlayer.id &&
        inv.status === 'pending'
    );
    if (existingPending) {
      res.status(409).json({ error: `${targetPlayer.username} already has a pending invite to this team.` });
      return;
    }

    const invite: DbTeamInvite = {
      id: `inv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      teamId: team.id,
      teamName: team.name,
      teamTag: team.tag,
      inviterId: user.id,
      inviterUsername: user.username,
      inviteeId: targetPlayer.id,
      inviteeUsername: targetPlayer.username,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.teamInvites.unshift(invite);
    if (db.teamInvites.length > 100) {
      db.teamInvites = db.teamInvites.slice(0, 100);
    }

    pushNotification(
      targetPlayer.id,
      `Team Invite · [${team.tag}] ${team.name}`,
      `${user.username} invited you to join [${team.tag}] ${team.name}.`,
      'teams',
      { category: 'team_invite', inviteId: invite.id, teamId: team.id }
    );
    saveDb();
    broadcastState();
    res.status(201).json({ invite });
  });

  app.post('/api/teams/invites/:inviteId/respond', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const invite = db.teamInvites.find((inv) => inv.id === req.params.inviteId);
    if (!invite) {
      res.status(404).json({ error: 'Team invite not found.' });
      return;
    }
    if (invite.inviteeId !== user.id) {
      res.status(403).json({ error: 'Only the invited player can respond to this invite.' });
      return;
    }
    if (invite.status !== 'pending') {
      res.status(400).json({ error: `Invite has already been ${invite.status}.` });
      return;
    }

    const accept = Boolean((req.body as Record<string, unknown>).accept);
    if (accept) {
      const team = db.teams.find((t) => t.id === invite.teamId);
      if (!team) {
        invite.status = 'declined';
        saveDb();
        broadcastState();
        res.status(404).json({ error: 'This team no longer exists.' });
        return;
      }
      if (team.memberIds.length >= 5) {
        res.status(400).json({ error: 'Team roster is already full (5/5).' });
        return;
      }
      removePlayerFromAllTeams(user.id);
      team.memberIds.push(user.id);
      if (!team.memberRoles) team.memberRoles = {};
      if (!team.memberRoles[user.id]) {
        team.memberRoles[user.id] = 'player';
      }
      user.teamId = team.id;
      invite.status = 'accepted';

      pushNotification(
        team.captainId,
        `${user.username} Joined [${team.tag}] ${team.name}`,
        `${user.username} accepted your team invite.`,
        'teams',
        { category: 'team_invite', teamId: team.id }
      );
    } else {
      invite.status = 'declined';
      const team = db.teams.find((t) => t.id === invite.teamId);
      if (team) {
        pushNotification(
          team.captainId,
          `Team Invite Declined`,
          `${user.username} declined your invite to [${team.tag}] ${team.name}.`,
          'teams',
          { category: 'team_invite', teamId: team.id }
        );
      }
    }

    db.notifications.forEach((n) => {
      if (n.userId === user.id && n.inviteId === invite.id) {
        n.isRead = true;
      }
    });

    saveDb();
    broadcastState();
    res.json({ ok: true, invite });
  });

  // TOURNAMENT REGISTRATION & REPORTS
  app.post('/api/tournaments/:id/register', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (!user.teamId) {
      res.status(400).json({ error: 'Join or create a team before registering.' });
      return;
    }
    if (tour.status !== 'open') {
      res.status(400).json({ error: 'Registration is closed.' });
      return;
    }
    if (tour.registrationDeadline && Date.now() > Date.parse(tour.registrationDeadline)) {
      res.status(400).json({ error: 'Tournament registration deadline has passed.' });
      return;
    }
    if (tour.disqualifiedTeams?.some((d) => d.teamId === user.teamId)) {
      res.status(403).json({ error: 'This team was disqualified from this tournament.' });
      return;
    }
    if (
      tour.registeredTeamIds.includes(user.teamId) ||
      tour.pendingTeamIds?.includes(user.teamId)
    ) {
      res.status(400).json({ error: 'Your team is already registered or pending approval.' });
      return;
    }
    if (tour.registeredTeamIds.length >= tour.maxTeams) {
      res.status(400).json({ error: 'Tournament bracket is full.' });
      return;
    }

    if (tour.requireApproval) {
      if (!Array.isArray(tour.pendingTeamIds)) tour.pendingTeamIds = [];
      tour.pendingTeamIds.push(user.teamId);
    } else {
      tour.registeredTeamIds.push(user.teamId);
    }
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/tournaments/:id/unregister', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    const isReg = user.teamId && tour.registeredTeamIds.includes(user.teamId);
    const isPending = user.teamId && tour.pendingTeamIds?.includes(user.teamId);
    if (!user.teamId || (!isReg && !isPending)) {
      res.status(400).json({ error: 'Your team is not registered in this tournament.' });
      return;
    }
    if (tour.status !== 'open') {
      res.status(400).json({ error: 'Cannot withdraw after bracket has started.' });
      return;
    }
    tour.registeredTeamIds = tour.registeredTeamIds.filter((tid) => tid !== user.teamId);
    if (Array.isArray(tour.pendingTeamIds)) {
      tour.pendingTeamIds = tour.pendingTeamIds.filter((tid) => tid !== user.teamId);
    }
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/tournaments/:id/register-solo', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tour.status !== 'open') {
      res.status(400).json({ error: 'Registration is closed.' });
      return;
    }
    if (tour.registrationMode !== 'solo' && tour.registrationMode !== 'both') {
      res.status(400).json({ error: 'This tournament only accepts full team rosters.' });
      return;
    }
    if (!Array.isArray(tour.soloPlayerIds)) tour.soloPlayerIds = [];
    if (tour.soloPlayerIds.includes(user.id)) {
      res.status(400).json({ error: 'You are already registered as a solo free-agent.' });
      return;
    }
    tour.soloPlayerIds.push(user.id);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/tournaments/:id/unregister-solo', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tour.status !== 'open') {
      res.status(400).json({ error: 'Cannot withdraw after bracket has started.' });
      return;
    }
    tour.soloPlayerIds = (tour.soloPlayerIds ?? []).filter((pid) => pid !== user.id);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const reportedPlayerId = typeof body.reportedPlayerId === 'string' ? body.reportedPlayerId : '';
    const matchCode = typeof body.matchCode === 'string' ? body.matchCode : '';
    const reason = typeof body.reason === 'string' ? body.reason : 'Match Issue';
    const details = typeof body.details === 'string' ? body.details.trim() : '';

    if (!reportedPlayerId || !details) {
      res.status(400).json({ error: 'Target player and report details are required.' });
      return;
    }

    const report: DbReport = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      reporterId: user.id,
      reportedPlayerId,
      matchCode,
      reason: reason.slice(0, 80),
      details: details.slice(0, 500),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    saveDb();
    broadcastState();
    if (db.aiModeratorConfig.enabled && db.aiModeratorConfig.autoTriageReports) {
      void runReportAiTriageInternal(report).catch(() => {});
    }
    res.status(201).json({ report });
  });

  function applyMatchVerification(match: DbMatch, adminId: string, mvpPlayerId?: string): void {
    const teamAWon = (match.teamAScore ?? 0) > (match.teamBScore ?? 0);
    match.status = 'verified';
    match.verifiedBy = adminId;
    const activeSeason = db.seasons.find((s) => s.status === 'active') ?? null;
    if (activeSeason) {
      match.seasonId = activeSeason.id;
    }
    if (mvpPlayerId && match.players.some((p) => p.playerId === mvpPlayerId)) {
      match.mvpPlayerId = mvpPlayerId;
    }

    // Dynamic ELO rating computation based on team average ELOs + Shop Boosters/VIP FP + Server-Side XP
    const teamASlots = match.players.filter((s) => s.teamSide === 'A');
    const teamBSlots = match.players.filter((s) => s.teamSide === 'B');
    const avgA = teamASlots.length
      ? teamASlots.reduce((sum, s) => sum + s.elo, 0) / teamASlots.length
      : 1000;
    const avgB = teamBSlots.length
      ? teamBSlots.reduce((sum, s) => sum + s.elo, 0) / teamBSlots.length
      : 1000;
    const expectedA = 1 / (1 + Math.pow(10, (avgB - avgA) / 400));
    const expectedB = 1 - expectedA;
    const kFactor = match.mode === 'tournament_5v5' ? 40 : 32;
    const baseDeltaA = teamAWon
      ? Math.max(8, Math.round(kFactor * (1 - expectedA)))
      : -Math.max(8, Math.round(kFactor * expectedA));
    const baseDeltaB = !teamAWon
      ? Math.max(8, Math.round(kFactor * (1 - expectedB)))
      : -Math.max(8, Math.round(kFactor * expectedB));

    match.players.forEach((slot) => {
      const won = (slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon);
      let delta = slot.teamSide === 'A' ? baseDeltaA : baseDeltaB;
      const player = db.players.find((p) => p.id === slot.playerId);

      if (player) {
        if (won && (player.doubleEloMatches ?? 0) > 0) {
          delta = delta * 2;
          player.doubleEloMatches = Math.max(0, (player.doubleEloMatches ?? 0) - 1);
        } else if (!won && (player.eloShieldMatches ?? 0) > 0) {
          delta = Math.min(-4, Math.round(delta * 0.5));
          player.eloShieldMatches = Math.max(0, (player.eloShieldMatches ?? 0) - 1);
        }

        slot.eloDelta = delta;
        player.elo = Math.max(100, player.elo + delta);
        player.matchesPlayed += 1;
        player.wins += won ? 1 : 0;
        if (slot.kills > 0) player.kills += slot.kills;
        if (slot.deaths > 0) player.deaths += slot.deaths;
        player.recentEloHistory = [...player.recentEloHistory.slice(-9), player.elo];
        if (!player.isBanned) {
          const curTrust = typeof player.trustScore === 'number' ? player.trustScore : 100;
          player.trustScore = Math.min(100, curTrust + 2);
        }

        const baseFp = won ? 100 : 40;
        const fpReward = isVipActive(player) ? Math.round(baseFp * 1.5) : baseFp;
        player.coins = (player.coins ?? 0) + fpReward;

        // Server-side duplicate-safe XP & Missions & Achievements
        const isTourneyMatch = Boolean(match.tournamentId || match.mode === 'tournament_5v5');
        const xpReward = isTourneyMatch ? 150 : won ? 100 : 35;
        awardXp(
          player.id,
          xpReward,
          isTourneyMatch
            ? `Verified Tournament Match (${match.matchCode})`
            : won
            ? `Verified Match Win (${match.matchCode})`
            : `Verified Match Participation (${match.matchCode})`,
          `match:${match.id}:${player.id}`
        );
        recordMissionProgress(player, 'verified_matches', 1);
        if (won) recordMissionProgress(player, 'verified_wins', 1);
        if (slot.kills > 0) recordMissionProgress(player, 'verified_kills', slot.kills);
        if (isTourneyMatch) recordMissionProgress(player, 'tournament_matches', 1);
        syncAchievements(player);

        if (activeSeason) {
          if (!Array.isArray(activeSeason.standings)) activeSeason.standings = [];
          let snap = activeSeason.standings.find((s) => s.playerId === player.id);
          if (!snap) {
            snap = {
              playerId: player.id,
              username: player.username,
              startingElo: player.elo - delta,
              finalElo: player.elo,
              peakElo: player.elo,
              matchesPlayed: 0,
              wins: 0,
            };
            activeSeason.standings.push(snap);
          }
          snap.username = player.username;
          snap.finalElo = player.elo;
          snap.peakElo = Math.max(snap.peakElo, player.elo);
          snap.matchesPlayed += 1;
          snap.wins += won ? 1 : 0;
        }

        const scoreLine = `${match.teamAScore ?? 0}:${match.teamBScore ?? 0}`;
        const deltaText = delta >= 0 ? `+${delta}` : `${delta}`;
        pushNotification(
          slot.playerId,
          `${won ? 'Victory' : 'Defeat'} · ${match.matchCode} (${scoreLine})`,
          `${won ? 'WIN' : 'LOSS'} on ${match.mapName || 'Competitive'} · ${deltaText} ELO · +${fpReward} FP · +${xpReward} XP.`,
          'profile',
          { category: 'match_result' }
        );
      } else {
        slot.eloDelta = delta;
      }
    });

    // Update registered Team win/loss records & auto-advance tournament bracket if linked
    if (match.tournamentId && match.tournamentMatchupId) {
      const tour = db.tournaments.find((t) => t.id === match.tournamentId);
      if (tour) {
        const allRounds = [...(tour.bracketRounds ?? []), ...(tour.lowerBracketRounds ?? [])];
        for (const round of allRounds) {
          const mu = round.matchups.find((x) => x.id === match.tournamentMatchupId);
          if (mu && mu.teamAId && mu.teamBId) {
            const winTeamId = teamAWon ? mu.teamAId : mu.teamBId;
            const loseTeamId = teamAWon ? mu.teamBId : mu.teamAId;
            const winTeam = db.teams.find((t) => t.id === winTeamId);
            const loseTeam = db.teams.find((t) => t.id === loseTeamId);
            if (winTeam) winTeam.wins += 1;
            if (loseTeam) loseTeam.losses += 1;
            advanceTournamentBracketMatchup(tour, mu.id, winTeamId, match.teamAScore, match.teamBScore);
            break;
          }
        }
      }
    } else {
      const countSideTeam = (slots: MatchPlayerSlot[]) => {
        const counts = new Map<string, number>();
        for (const s of slots) {
          const p = db.players.find((pl) => pl.id === s.playerId);
          if (p?.teamId) counts.set(p.teamId, (counts.get(p.teamId) ?? 0) + 1);
        }
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        return top && top[1] >= Math.max(2, Math.ceil(slots.length / 2)) ? top[0] : null;
      };
      const teamAId = countSideTeam(teamASlots);
      const teamBId = countSideTeam(teamBSlots);
      if (teamAId && teamAId !== teamBId) {
        const tA = db.teams.find((t) => t.id === teamAId);
        if (tA) {
          if (teamAWon) tA.wins += 1;
          else tA.losses += 1;
        }
      }
      if (teamBId && teamBId !== teamAId) {
        const tB = db.teams.find((t) => t.id === teamBId);
        if (tB) {
          if (!teamAWon) tB.wins += 1;
          else tB.losses += 1;
        }
      }
    }
  }

  // SHOP ROUTES
  app.post('/api/shop/buy', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const itemId =
      typeof (req.body as Record<string, unknown>).itemId === 'string'
        ? ((req.body as Record<string, unknown>).itemId as string).trim()
        : '';
    const item = SHOP_CATALOG.find((x) => x.id === itemId);
    if (!item) {
      res.status(404).json({ error: 'Shop item not found.' });
      return;
    }

    const currentCoins = typeof user.coins === 'number' ? user.coins : 0;
    if (currentCoins < item.price) {
      res.status(400).json({
        error: `Insufficient Faceit Points. Need ${item.price} FP (you have ${currentCoins} FP).`,
      });
      return;
    }

    if (!Array.isArray(user.unlockedTitles)) user.unlockedTitles = [];

    if (item.id === 'tag_mvp') {
      if (user.unlockedTitles.includes('MVP Hunter')) {
        res.status(400).json({ error: 'You already own the MVP Hunter title.' });
        return;
      }
      user.unlockedTitles.push('MVP Hunter');
      user.customTitle = 'MVP Hunter';
    } else if (item.id === 'tag_clutch') {
      if (user.unlockedTitles.includes('Clutch King')) {
        res.status(400).json({ error: 'You already own the Clutch King title.' });
        return;
      }
      user.unlockedTitles.push('Clutch King');
      user.customTitle = 'Clutch King';
    } else if (item.id === 'vip_30d') {
      const baseTime = Math.max(Date.now(), user.vipExpiresAt ?? 0);
      user.vipExpiresAt = baseTime + 30 * 24 * 60 * 60 * 1000;
    } else if (item.id === 'vip_7d') {
      const baseTime = Math.max(Date.now(), user.vipExpiresAt ?? 0);
      user.vipExpiresAt = baseTime + 7 * 24 * 60 * 60 * 1000;
    } else if (item.id === 'elo_2x_3') {
      user.doubleEloMatches = (user.doubleEloMatches ?? 0) + 3;
    } else if (item.id === 'elo_2x_10') {
      user.doubleEloMatches = (user.doubleEloMatches ?? 0) + 10;
    } else if (item.id === 'elo_shield_3') {
      user.eloShieldMatches = (user.eloShieldMatches ?? 0) + 3;
    }

    user.coins = currentCoins - item.price;

    const order: ShopOrder = {
      id: `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      playerId: user.id,
      username: user.username,
      itemId: item.id,
      itemTitle: item.nameEn,
      price: item.price,
      createdAt: new Date().toISOString(),
    };
    db.shopOrders.unshift(order);
    if (db.shopOrders.length > 100) db.shopOrders = db.shopOrders.slice(0, 100);

    pushNotification(
      user.id,
      'Shop Purchase Complete',
      `Activated ${item.nameEn} for ${item.price} FP.`,
      'shop'
    );
    saveDb();
    broadcastState();
    res.json({ ok: true, order, player: sanitizePlayer(user, true) });
  });

  app.post('/api/shop/equip-title', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawTitle =
      typeof (req.body as Record<string, unknown>).title === 'string'
        ? ((req.body as Record<string, unknown>).title as string).trim()
        : '';

    if (!rawTitle) {
      user.customTitle = null;
      saveDb();
      broadcastState();
      res.json({ ok: true, player: sanitizePlayer(user, true) });
      return;
    }

    const owned = Array.isArray(user.unlockedTitles) && user.unlockedTitles.includes(rawTitle);
    const vipCustom = isVipActive(user);
    if (!owned && !vipCustom) {
      res.status(403).json({
        error: 'Unlock this title in the Shop or activate VIP Membership to set a custom title.',
      });
      return;
    }
    if (rawTitle.length > 24 || /[<>]/.test(rawTitle)) {
      res.status(400).json({ error: 'Title must be 1–24 plain text characters.' });
      return;
    }
    user.customTitle = rawTitle;
    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(user, true) });
  });

  app.post('/api/ai/recommend', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawFocus = typeof body.focus === 'string' ? body.focus.trim() : 'matchmaking';
      const focus: AiAdvisorFocus =
        rawFocus === 'veto' || rawFocus === 'training' ? rawFocus : 'matchmaking';
      const language = body.language === 'en' ? 'en' : 'mn';
      const matchId = typeof body.matchId === 'string' ? body.matchId.trim().slice(0, 64) : '';

      const user = getRequestUser(req);
      const userTeam = user?.teamId ? db.teams.find((t) => t.id === user.teamId) ?? null : null;

      const resolveTier = (elo: number): string => {
        if (elo >= 2200) return 'Mongol Challenger';
        if (elo >= 1900) return 'Master';
        if (elo >= 1650) return 'Diamond';
        if (elo >= 1400) return 'Platinum';
        if (elo >= 1150) return 'Gold';
        return 'Silver';
      };

      const mapStats = ALL_MAPS.map((mapName) => {
        let played = 0;
        let wins = 0;
        let kills = 0;
        let deaths = 0;
        for (const m of db.matches) {
          if (m.status !== 'verified' || m.mapName !== mapName) continue;
          if (m.teamAScore === null || m.teamBScore === null) continue;
          if (user) {
            const slot = m.players.find((p) => p.playerId === user.id);
            if (!slot) continue;
            played += 1;
            kills += slot.kills;
            deaths += slot.deaths;
            const teamAWon = m.teamAScore > m.teamBScore;
            if ((slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon)) {
              wins += 1;
            }
          } else {
            played += 1;
          }
        }
        return {
          mapName,
          played,
          wins,
          winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
          kd: deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2),
        };
      });

      const openLobbies = db.lobbies
        .filter((l) => l.status !== 'started')
        .slice(0, 6)
        .map((l) => ({
          code: l.code,
          name: l.name,
          mode: l.mode,
          playersCount: l.slots.length,
          maxPlayers: l.maxPlayers,
          selectedMap: l.selectedMap ?? 'veto',
        }));

      const activeTournaments = db.tournaments
        .filter((tr) => tr.status === 'open' || tr.status === 'live')
        .slice(0, 4)
        .map((tr) => ({
          title: tr.title,
          format: tr.format,
          status: tr.status,
          prizePool: tr.prizePool,
        }));

      const targetMatch = matchId ? db.matches.find((m) => m.id === matchId) ?? null : null;
      const activeMatchContext = targetMatch
        ? {
            matchCode: targetMatch.matchCode,
            mode: targetMatch.mode,
            bannedMaps: targetMatch.bannedMaps,
            remainingMaps: ALL_MAPS.filter((m) => !targetMatch.bannedMaps.includes(m)),
            teamAName: targetMatch.teamAName,
            teamBName: targetMatch.teamBName,
          }
        : null;

      const recommendation = await generateAiRecommendation({
        focus,
        language,
        player: user
          ? {
              username: user.username,
              elo: user.elo,
              rankTier: resolveTier(user.elo),
              matchesPlayed: user.matchesPlayed,
              wins: user.wins,
              winRate:
                user.matchesPlayed > 0
                  ? Math.round((user.wins / user.matchesPlayed) * 100)
                  : 0,
              kd: user.deaths > 0 ? (user.kills / user.deaths).toFixed(2) : user.kills.toFixed(2),
              region: user.region,
              hasTeam: Boolean(userTeam),
              teamName: userTeam?.name ?? null,
            }
          : null,
        mapStats,
        openLobbies,
        activeTournaments,
        activeMatchContext,
      });

      res.json({ ok: true, recommendation });
    } catch (err) {
      if (err instanceof AiAdvisorError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : 'AI recommendation failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const language = body.language === 'en' ? 'en' : 'mn';
    const isMn = language === 'mn';
    const rawMode = typeof body.mode === 'string' ? body.mode.trim() : 'general';
    const mode: ChatLockMode =
      rawMode === 'tactics' || rawMode === 'analysis' || rawMode === 'training'
        ? rawMode
        : 'general';
    const matchId = typeof body.matchId === 'string' ? body.matchId.trim().slice(0, 64) : '';
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];

    const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    const sanitizeAttachments = (rawList: unknown): ChatLockAttachmentInput[] => {
      if (!Array.isArray(rawList)) return [];
      const out: ChatLockAttachmentInput[] = [];
      for (const item of rawList.slice(0, 5)) {
        if (!item || typeof item !== 'object') continue;
        const a = item as Record<string, unknown>;
        const name = typeof a.name === 'string' ? a.name.trim().slice(0, 120) : 'file';
        const mimeType = typeof a.mimeType === 'string' ? a.mimeType.trim().toLowerCase() : '';
        const kind = a.kind === 'image' || a.kind === 'pdf' || a.kind === 'text' ? a.kind : null;
        if (!kind) continue;

        if (kind === 'image') {
          if (!ALLOWED_IMAGE_MIMES.has(mimeType)) continue;
          const b64 = typeof a.dataBase64 === 'string' ? a.dataBase64.trim() : '';
          if (!b64 || b64.length > 6 * 1024 * 1024) continue;
          out.push({ name, mimeType, kind: 'image', dataBase64: b64 });
        } else if (kind === 'pdf') {
          if (mimeType !== 'application/pdf') continue;
          const b64 = typeof a.dataBase64 === 'string' ? a.dataBase64.trim() : '';
          if (!b64 || b64.length > 8 * 1024 * 1024) continue;
          out.push({ name, mimeType, kind: 'pdf', dataBase64: b64 });
        } else if (kind === 'text') {
          const textContent =
            typeof a.textContent === 'string' ? a.textContent.slice(0, 32000) : '';
          if (!textContent.trim()) continue;
          out.push({
            name,
            mimeType: mimeType || 'text/plain',
            kind: 'text',
            textContent,
          });
        }
      }
      return out;
    };

    const messages: ChatLockTurnInput[] = rawMessages
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item): ChatLockTurnInput => ({
        role: item.role === 'model' || item.role === 'assistant' ? 'model' : 'user',
        text: typeof item.text === 'string' ? item.text.trim().slice(0, 4000) : '',
        attachments: sanitizeAttachments(item.attachments),
      }))
      .filter((m) => m.text.length > 0 || (m.attachments && m.attachments.length > 0))
      .slice(-20);

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({
        error: isMn ? 'Чат мессеж хоосон байна.' : 'Please provide a valid user message.',
      });
      return;
    }

    const user = getRequestUser(req);
    const userTeam = user?.teamId ? db.teams.find((t) => t.id === user.teamId) ?? null : null;

    const resolveTier = (elo: number): string => {
      if (elo >= 2200) return 'Mongol Challenger';
      if (elo >= 1900) return 'Master';
      if (elo >= 1650) return 'Diamond';
      if (elo >= 1400) return 'Platinum';
      if (elo >= 1150) return 'Gold';
      return 'Silver';
    };

    const mapStats = ALL_MAPS.map((mapName) => {
      let played = 0;
      let wins = 0;
      let kills = 0;
      let deaths = 0;
      for (const m of db.matches) {
        if (m.status !== 'verified' || m.mapName !== mapName) continue;
        if (m.teamAScore === null || m.teamBScore === null) continue;
        if (user) {
          const slot = m.players.find((p) => p.playerId === user.id);
          if (!slot) continue;
          played += 1;
          kills += slot.kills;
          deaths += slot.deaths;
          const teamAWon = m.teamAScore > m.teamBScore;
          if ((slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon)) {
            wins += 1;
          }
        } else {
          played += 1;
        }
      }
      return {
        mapName,
        played,
        wins,
        winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
        kd: deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2),
      };
    });

    const openLobbies = db.lobbies
      .filter((l) => l.status !== 'started')
      .slice(0, 6)
      .map((l) => ({
        code: l.code,
        name: l.name,
        mode: l.mode,
        playersCount: l.slots.length,
        maxPlayers: l.maxPlayers,
        selectedMap: l.selectedMap ?? 'veto',
      }));

    const activeTournaments = db.tournaments
      .filter((tr) => tr.status === 'open' || tr.status === 'live')
      .slice(0, 4)
      .map((tr) => ({
        title: tr.title,
        format: tr.format,
        status: tr.status,
        prizePool: tr.prizePool,
      }));

    const targetMatch = matchId ? db.matches.find((m) => m.id === matchId) ?? null : null;
    const activeMatchContext = targetMatch
      ? {
          matchCode: targetMatch.matchCode,
          mode: targetMatch.mode,
          bannedMaps: targetMatch.bannedMaps,
          remainingMaps: ALL_MAPS.filter((m) => !targetMatch.bannedMaps.includes(m)),
          teamAName: targetMatch.teamAName,
          teamBName: targetMatch.teamBName,
        }
      : null;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const writeSse = (event: string, payload: unknown) => {
      if (res.writableEnded || abortController.signal.aborted) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const result = await streamChatLockReply(
        {
          language,
          mode,
          messages,
          player: user
            ? {
                username: user.username,
                elo: user.elo,
                rankTier: resolveTier(user.elo),
                matchesPlayed: user.matchesPlayed,
                wins: user.wins,
                winRate:
                  user.matchesPlayed > 0
                    ? Math.round((user.wins / user.matchesPlayed) * 100)
                    : 0,
                kd: user.deaths > 0 ? (user.kills / user.deaths).toFixed(2) : user.kills.toFixed(2),
                region: user.region,
                hasTeam: Boolean(userTeam),
                teamName: userTeam?.name ?? null,
              }
            : null,
          mapStats,
          openLobbies,
          activeTournaments,
          activeMatchContext,
        },
        {
          signal: abortController.signal,
          onDelta: (delta) => {
            writeSse('chunk', { text: delta });
          },
        }
      );
      writeSse('done', { model: result.model });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const message =
        err instanceof AiAdvisorError
          ? err.message
          : isMn
          ? 'ChatLock-оос хариу авахад алдаа гарлаа.'
          : 'ChatLock encountered an error.';
      writeSse('error', { error: message });
      if (!res.writableEnded) res.end();
    }
  });

  // MODERATOR & ADMIN ROUTES
  app.post('/api/admin/matches/:id/verify', requireModerator, (req: AuthedRequest, res) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (body.teamAScore !== undefined && body.teamBScore !== undefined) {
      const sA = Number(body.teamAScore);
      const sB = Number(body.teamBScore);
      if (Number.isInteger(sA) && Number.isInteger(sB) && sA >= 0 && sB >= 0 && sA !== sB && sA <= 30 && sB <= 30) {
        match.teamAScore = sA;
        match.teamBScore = sB;
      }
    }
    if (match.teamAScore === null || match.teamBScore === null) {
      res.status(400).json({ error: 'Pending match scores are missing.' });
      return;
    }

    const approved = Boolean(body.approved);
    if (!approved) {
      match.status = 'disputed';
      match.verifiedBy = req.user!.id;
      for (const slot of match.players) {
        pushNotification(
          slot.playerId,
          `Match Disputed · ${match.matchCode}`,
          `Admin marked match ${match.matchCode} (${match.teamAScore}:${match.teamBScore}) as disputed.`,
          'play',
          { category: 'match_result' }
        );
      }
      saveDb();
      broadcastState();
      res.json({ match });
      return;
    }
    if (match.status === 'verified') {
      res.status(400).json({ error: 'Match is already verified.' });
      return;
    }

    if (Array.isArray(body.playerStats)) {
      for (const rawStat of body.playerStats as PlayerMatchStatInput[]) {
        const slot = match.players.find((p) => p.playerId === rawStat?.playerId);
        if (slot) {
          const k = Number(rawStat.kills);
          const d = Number(rawStat.deaths);
          const a = Number(rawStat.assists);
          if (Number.isFinite(k) && k >= 0 && k <= 99) slot.kills = Math.round(k);
          if (Number.isFinite(d) && d >= 0 && d <= 99) slot.deaths = Math.round(d);
          if (Number.isFinite(a) && a >= 0 && a <= 99) slot.assists = Math.round(a);
        }
      }
    }

    const mvpPlayerId = typeof body.mvpPlayerId === 'string' ? body.mvpPlayerId.trim() : undefined;
    applyMatchVerification(match, req.user!.id, mvpPlayerId);
    logAdminAudit(
      req.user!,
      'match_verified',
      'match',
      match.id,
      `Verified ${match.matchCode} (${match.teamAScore}:${match.teamBScore})`
    );

    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/admin/matches/:id/resolve-dispute', requireModerator, (req: AuthedRequest, res) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const action = body.action === 'cancel' ? 'cancel' : 'verify';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
    match.disputeResolutionNote = note || (action === 'cancel' ? 'Cancelled by Moderator' : 'Resolved by Moderator');

    if (action === 'cancel') {
      cancelMatchByStaff(match, req.user!, match.disputeResolutionNote);
      logAdminAudit(req.user!, 'dispute_cancelled', 'match', match.id, `${match.matchCode}: ${match.disputeResolutionNote}`);
      saveDb();
      broadcastState();
      res.json({ match });
      return;
    }

    const sA = body.teamAScore !== undefined ? Number(body.teamAScore) : match.teamAScore;
    const sB = body.teamBScore !== undefined ? Number(body.teamBScore) : match.teamBScore;
    if (sA === null || sB === null || !Number.isInteger(sA) || !Number.isInteger(sB) || sA === sB || sA < 0 || sB < 0 || sA > 30 || sB > 30) {
      res.status(400).json({ error: 'Valid winning final scores are required to verify a disputed match.' });
      return;
    }
    match.teamAScore = sA;
    match.teamBScore = sB;
    const mvpPlayerId = typeof body.mvpPlayerId === 'string' ? body.mvpPlayerId.trim() : undefined;
    applyMatchVerification(match, req.user!.id, mvpPlayerId);
    logAdminAudit(req.user!, 'dispute_resolved_verified', 'match', match.id, `${match.matchCode} (${sA}:${sB}): ${match.disputeResolutionNote}`);
    saveDb();
    broadcastState();
    res.json({ match });
  });

  app.post('/api/admin/reports/:id/resolve', requireModerator, (req: AuthedRequest, res) => {
    const rep = db.reports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const status = (req.body as Record<string, unknown>).status === 'dismissed' ? 'dismissed' : 'resolved';
    rep.status = status;
    logAdminAudit(req.user!, `report_${status}`, 'report', rep.id, `${rep.reason} (${rep.matchCode})`);
    saveDb();
    broadcastState();
    res.json({ report: rep });
  });

  app.post('/api/admin/players/:id/ban', requireModerator, (req: AuthedRequest, res) => {
    const actor = req.user!;
    const target = db.players.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (isOwnerAdminEmail(target.email)) {
      res.status(403).json({ error: 'Cannot suspend the owner admin account.' });
      return;
    }
    if (target.id === actor.id) {
      res.status(403).json({ error: 'You cannot suspend your own account.' });
      return;
    }
    const actorIsOwner = isOwnerAdminEmail(actor.email);
    const targetRole = resolvePlayerRole(target.email, target.role);
    if (!actorIsOwner && targetRole === 'moderator') {
      res.status(403).json({ error: 'Only the Owner Admin can suspend or unban a moderator.' });
      return;
    }
    target.isBanned = !target.isBanned;
    if (target.isBanned) {
      db.queue = db.queue.filter((q) => q.playerId !== target.id);
    }
    logAdminAudit(actor, target.isBanned ? 'player_banned' : 'player_unbanned', 'player', target.id, target.username);
    saveDb();
    broadcastState();
    res.json({ player: sanitizePlayer(target, false) });
  });

  app.post('/api/admin/players/:id/role', requireAdmin, (req: AuthedRequest, res) => {
    const target = db.players.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (target.id.startsWith('bot-')) {
      res.status(400).json({ error: 'Cannot assign moderator role to a bot.' });
      return;
    }
    if (isOwnerAdminEmail(target.email)) {
      res.status(403).json({ error: 'Owner Admin role cannot be modified.' });
      return;
    }

    const requestedRole = (req.body as Record<string, unknown>).role;
    if (requestedRole === 'admin') {
      res.status(403).json({
        error: 'Admin role is permanently locked to izukyojuro@gmail.com and cannot be assigned to other accounts.',
      });
      return;
    }
    if (requestedRole !== 'moderator' && requestedRole !== 'player') {
      res.status(400).json({ error: 'Role must be "moderator" or "player".' });
      return;
    }

    target.role = requestedRole;
    pushNotification(
      target.id,
      requestedRole === 'moderator' ? 'Moderator Role Granted' : 'Moderator Role Revoked',
      requestedRole === 'moderator'
        ? `Owner Admin ${req.user!.username} promoted you to Platform Moderator. You can now verify match screenshots and resolve reports.`
        : `Owner Admin ${req.user!.username} changed your role back to Player.`,
      requestedRole === 'moderator' ? 'admin' : 'home'
    );
    logAdminAudit(req.user!, 'player_role_updated', 'player', target.id, `${target.username} -> ${requestedRole}`);
    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(target, false) });
  });

  app.post('/api/admin/players/:id/elo', requireAdmin, (req: AuthedRequest, res) => {
    const target = db.players.find((p) => p.id === req.params.id);
    const rawElo = Number((req.body as Record<string, unknown>).elo);
    if (!target || Number.isNaN(rawElo)) {
      res.status(400).json({ error: 'Invalid ELO value.' });
      return;
    }
    const clamped = Math.max(100, Math.min(4000, Math.round(rawElo)));
    target.elo = clamped;
    target.recentEloHistory = [...target.recentEloHistory.slice(-9), clamped];
    logAdminAudit(req.user!, 'player_elo_adjusted', 'player', target.id, `${target.username} ELO -> ${clamped}`);
    saveDb();
    broadcastState();
    res.json({ player: sanitizePlayer(target, false) });
  });

  app.post('/api/admin/tournaments', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const format = typeof body.format === 'string' ? body.format.trim() : '5v5 Single Elimination';
    const prizePool = typeof body.prizePool === 'string' ? body.prizePool.trim() : '1,000,000 MNT';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const rules = typeof body.rules === 'string' ? body.rules.trim() : '';
    const logoCheck = typeof body.logoUrl === 'string' && body.logoUrl.trim() ? sanitizeAvatarInput(body.logoUrl.trim()) : null;
    if (logoCheck && logoCheck.ok === false) {
      res.status(400).json({ error: logoCheck.error });
      return;
    }
    const rawMaxTeams = Number(body.maxTeams);
    const maxTeams = [4, 8, 16, 32].includes(rawMaxTeams) ? rawMaxTeams : 8;
    const rawMode = typeof body.mode === 'string' ? body.mode.trim() : 'tournament_5v5';
    const mode: LobbyMode =
      rawMode === 'duels_1v1' ||
      rawMode === 'allies_2v2' ||
      rawMode === 'competitive_5v5' ||
      rawMode === 'tournament_5v5'
        ? rawMode
        : 'tournament_5v5';
    const bracketType =
      body.bracketType === 'double_elimination' ? 'double_elimination' : 'single_elimination';
    const registrationMode =
      body.registrationMode === 'solo' || body.registrationMode === 'both'
        ? body.registrationMode
        : 'team';
    const requireApproval = Boolean(body.requireApproval);
    const startsAt =
      typeof body.startsAt === 'string' && body.startsAt.trim()
        ? body.startsAt.trim().slice(0, 64)
        : new Date(Date.now() + 7 * 86400000).toISOString();
    const registrationDeadline =
      typeof body.registrationDeadline === 'string' && body.registrationDeadline.trim()
        ? body.registrationDeadline.trim().slice(0, 64)
        : null;

    if (!title) {
      res.status(400).json({ error: 'Tournament title required.' });
      return;
    }
    const tour: DbTournament = {
      id: `tour-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title: title.slice(0, 80),
      format: format.slice(0, 80),
      bracketType,
      registrationMode,
      mode,
      description: description.slice(0, 400),
      logoUrl: logoCheck && logoCheck.ok ? logoCheck.value : 'svg:ember',
      rules: rules.slice(0, 1200),
      prizePool: prizePool.slice(0, 40),
      maxTeams,
      registeredTeamIds: [],
      pendingTeamIds: [],
      soloPlayerIds: [],
      disqualifiedTeams: [],
      requireApproval,
      status: 'open',
      registrationDeadline,
      startsAt,
      region: 'Mongolia',
      championTeamId: null,
      mvpPlayerId: null,
      bracketRounds: [],
      lowerBracketRounds: [],
    };
    db.tournaments.unshift(tour);
    logAdminAudit(req.user!, 'tournament_created', 'tournament', tour.id, `${tour.title} (${bracketType}, max ${maxTeams})`);
    pushNotification(
      null,
      'New Tournament Published',
      `${tour.title} (${tour.prizePool}) is open for registration.`,
      'tournaments',
      { category: 'tournament' }
    );
    saveDb();
    broadcastState();
    res.status(201).json({ tournament: tour });
  });

  app.post('/api/admin/tournaments/:id/approve-team', requireModerator, (req: AuthedRequest, res) => {
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const teamId = typeof body.teamId === 'string' ? body.teamId.trim() : '';
    const approve = Boolean(body.approve);
    if (!teamId || !tour.pendingTeamIds?.includes(teamId)) {
      res.status(400).json({ error: 'Team is not in the pending approval queue.' });
      return;
    }
    tour.pendingTeamIds = tour.pendingTeamIds.filter((tid) => tid !== teamId);
    const team = db.teams.find((t) => t.id === teamId);
    if (approve) {
      if (tour.registeredTeamIds.length >= tour.maxTeams) {
        res.status(400).json({ error: 'Tournament bracket is already full.' });
        return;
      }
      if (!tour.registeredTeamIds.includes(teamId)) {
        tour.registeredTeamIds.push(teamId);
      }
      if (team) {
        pushNotification(team.captainId, `Approved: ${tour.title}`, `[${team.tag}] ${team.name} was approved for ${tour.title}.`, 'tournaments', { category: 'tournament' });
      }
    } else if (team) {
      pushNotification(team.captainId, `Registration Declined: ${tour.title}`, `[${team.tag}] ${team.name} registration was declined.`, 'tournaments', { category: 'tournament' });
    }
    logAdminAudit(req.user!, approve ? 'tournament_team_approved' : 'tournament_team_rejected', 'tournament', tour.id, teamId);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/admin/tournaments/:id/disqualify', requireModerator, (req: AuthedRequest, res) => {
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const teamId = typeof body.teamId === 'string' ? body.teamId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!teamId || reason.length < 4) {
      res.status(400).json({ error: 'Team ID and documented disqualification reason (4+ chars) required.' });
      return;
    }
    if (!Array.isArray(tour.disqualifiedTeams)) tour.disqualifiedTeams = [];
    if (!tour.disqualifiedTeams.some((d) => d.teamId === teamId)) {
      tour.disqualifiedTeams.push({
        teamId,
        reason: reason.slice(0, 300),
        disqualifiedAt: new Date().toISOString(),
        byUsername: req.user!.username,
      });
    }
    tour.registeredTeamIds = tour.registeredTeamIds.filter((tid) => tid !== teamId);
    tour.pendingTeamIds = (tour.pendingTeamIds ?? []).filter((tid) => tid !== teamId);

    // Auto-forfeit any non-completed matchups involving this disqualified team
    for (const round of [...(tour.bracketRounds ?? []), ...(tour.lowerBracketRounds ?? [])]) {
      for (const mu of round.matchups) {
        if (mu.status !== 'completed' && (mu.teamAId === teamId || mu.teamBId === teamId)) {
          const opp = mu.teamAId === teamId ? mu.teamBId : mu.teamAId;
          if (opp) {
            advanceTournamentBracketMatchup(tour, mu.id, opp, null, null);
          } else {
            mu.status = 'completed';
          }
        }
      }
    }
    const team = db.teams.find((t) => t.id === teamId);
    if (team) {
      pushNotification(team.captainId, `Team Disqualified · ${tour.title}`, `Reason: ${reason}`, 'tournaments', { category: 'tournament' });
    }
    logAdminAudit(req.user!, 'tournament_team_disqualified', 'tournament', tour.id, `${teamId}: ${reason}`);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/admin/tournaments/:id/set-mvp', requireModerator, (req: AuthedRequest, res) => {
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    const playerId = typeof (req.body as Record<string, unknown>).playerId === 'string'
      ? ((req.body as Record<string, unknown>).playerId as string).trim()
      : '';
    const player = db.players.find((p) => p.id === playerId);
    if (!tour || !player) {
      res.status(404).json({ error: 'Tournament or player not found.' });
      return;
    }
    tour.mvpPlayerId = player.id;
    grantInventoryItem(player.id, 'medal_tourney_mvp', `Tournament MVP · ${tour.title}`);
    awardXp(player.id, 150, `Tournament MVP (${tour.title})`, `tour_mvp:${tour.id}:${player.id}`);
    logAdminAudit(req.user!, 'tournament_mvp_awarded', 'tournament', tour.id, `MVP: ${player.username}`);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/admin/tournaments/:id/start', requireAdmin, (req: AuthedRequest, res) => {
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tour.status !== 'open') {
      res.status(400).json({ error: 'Tournament bracket has already started.' });
      return;
    }
    const teamsInTour = tour.registeredTeamIds.filter((tid) => db.teams.some((t) => t.id === tid));
    if (teamsInTour.length < 2) {
      res.status(400).json({ error: 'At least 2 registered teams are required to generate a bracket.' });
      return;
    }

    // Seed by team average ELO descending
    const seeded = [...teamsInTour].sort((aId, bId) => {
      const avg = (tid: string) => {
        const team = db.teams.find((t) => t.id === tid);
        if (!team || team.memberIds.length === 0) return 1000;
        const sum = team.memberIds.reduce((s, pid) => s + (db.players.find((p) => p.id === pid)?.elo ?? 1000), 0);
        return sum / team.memberIds.length;
      };
      return avg(bId) - avg(aId);
    });

    let bracketSize = 2;
    while (bracketSize < seeded.length) bracketSize *= 2;
    const totalRounds = Math.round(Math.log2(bracketSize));

    const roundLabel = (rIdx: number, count: number) => {
      if (count === 1) return tour.bracketType === 'double_elimination' ? 'Upper Final' : 'Grand Final';
      if (count === 2) return 'Semifinals';
      if (count === 4) return 'Quarterfinals';
      return `Round ${rIdx + 1}`;
    };

    const rounds: TournamentRound[] = [];
    for (let r = 0; r < totalRounds; r++) {
      const matchupCount = bracketSize / Math.pow(2, r + 1);
      const matchups: TournamentMatchup[] = [];
      for (let s = 0; s < matchupCount; s++) {
        matchups.push({
          id: `mu-${tour.id}-${r}-${s}`,
          roundIndex: r,
          slotIndex: s,
          bracketSide: 'upper',
          teamAId: null,
          teamBId: null,
          winnerTeamId: null,
          matchId: null,
          scoreA: null,
          scoreB: null,
          status: 'pending',
        });
      }
      rounds.push({
        name: roundLabel(r, matchupCount),
        matchups,
      });
    }

    // Add Grand Final + Lower Bracket structure if Double Elimination
    const lowerRounds: TournamentRound[] = [];
    if (tour.bracketType === 'double_elimination') {
      rounds.push({
        name: 'Grand Final',
        matchups: [
          {
            id: `mu-${tour.id}-gf-0`,
            roundIndex: rounds.length,
            slotIndex: 0,
            bracketSide: 'grand_final',
            teamAId: null,
            teamBId: null,
            winnerTeamId: null,
            matchId: null,
            scoreA: null,
            scoreB: null,
            status: 'pending',
          },
        ],
      });
      const lowerRoundCount = Math.max(1, totalRounds);
      for (let lr = 0; lr < lowerRoundCount; lr++) {
        const count = Math.max(1, Math.floor(bracketSize / Math.pow(2, Math.min(lr + 2, totalRounds))));
        const matchups: TournamentMatchup[] = [];
        for (let s = 0; s < count; s++) {
          matchups.push({
            id: `mu-${tour.id}-lb-${lr}-${s}`,
            roundIndex: lr,
            slotIndex: s,
            bracketSide: 'lower',
            teamAId: null,
            teamBId: null,
            winnerTeamId: null,
            matchId: null,
            scoreA: null,
            scoreB: null,
            status: 'pending',
          });
        }
        lowerRounds.push({
          name: lr === lowerRoundCount - 1 ? 'Lower Bracket Final' : `Lower Round ${lr + 1}`,
          matchups,
        });
      }
    }

    // Populate Round 1 pairings (1 vs N, 2 vs N-1 style seeding)
    const round1 = rounds[0];
    for (let i = 0; i < round1.matchups.length; i++) {
      const teamAId = seeded[i] ?? null;
      const oppIdx = bracketSize - 1 - i;
      const teamBId = oppIdx < seeded.length ? seeded[oppIdx] : null;
      round1.matchups[i].teamAId = teamAId;
      round1.matchups[i].teamBId = teamBId;
    }

    tour.bracketRounds = rounds;
    tour.lowerBracketRounds = lowerRounds;
    tour.status = 'live';

    // Handle Round 1 real matches vs automatic BYEs
    for (const mu of round1.matchups) {
      if (mu.teamAId && mu.teamBId) {
        const teamA = db.teams.find((t) => t.id === mu.teamAId);
        const teamB = db.teams.find((t) => t.id === mu.teamBId);
        if (teamA && teamB) {
          createTournamentMatchRecord(tour, mu, teamA, teamB);
        } else {
          mu.status = 'ready';
        }
      } else if (mu.teamAId && !mu.teamBId) {
        advanceTournamentBracketMatchup(tour, mu.id, mu.teamAId, null, null);
      } else if (mu.teamBId && !mu.teamAId) {
        advanceTournamentBracketMatchup(tour, mu.id, mu.teamBId, null, null);
      }
    }

    logAdminAudit(req.user!, 'tournament_started', 'tournament', tour.id, `${tour.title} (${seeded.length} teams)`);
    pushNotification(
      null,
      'Tournament Bracket Live',
      `${tour.title} bracket started with ${seeded.length} teams!`,
      'tournaments',
      { category: 'tournament' }
    );
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.post('/api/admin/tournaments/:id/advance', requireAdmin, (req: AuthedRequest, res) => {
    const tour = db.tournaments.find((t) => t.id === req.params.id);
    if (!tour) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const matchupId = typeof body.matchupId === 'string' ? body.matchupId.trim() : '';
    const winnerTeamId = typeof body.winnerTeamId === 'string' ? body.winnerTeamId.trim() : '';
    const scoreA = body.scoreA !== undefined && body.scoreA !== null ? Number(body.scoreA) : null;
    const scoreB = body.scoreB !== undefined && body.scoreB !== null ? Number(body.scoreB) : null;

    if (!advanceTournamentBracketMatchup(tour, matchupId, winnerTeamId, scoreA, scoreB)) {
      res.status(400).json({ error: 'Invalid matchup or winner team for bracket advancement.' });
      return;
    }

    logAdminAudit(req.user!, 'tournament_matchup_advanced', 'tournament', tour.id, `${matchupId} -> ${winnerTeamId}`);
    saveDb();
    broadcastState();
    res.json({ tournament: tour });
  });

  app.delete('/api/admin/tournaments/:id', requireAdmin, (req: AuthedRequest, res) => {
    const before = db.tournaments.length;
    db.tournaments = db.tournaments.filter((t) => t.id !== req.params.id);
    if (db.tournaments.length === before) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    logAdminAudit(req.user!, 'tournament_deleted', 'tournament', req.params.id, 'Tournament deleted');
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  // PLAYER PROGRESSION & INVENTORY ROUTES
  app.post('/api/progression/missions/:missionId/claim', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const mission = MISSIONS_CATALOG.find((m) => m.id === req.params.missionId);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    if (mission.premiumOnly && !isPremiumActive(user)) {
      res.status(403).json({ error: 'Premium membership is required to claim Premium missions.' });
      return;
    }
    const periodKey = mission.cadence === 'daily' ? getDatePeriodKey() : getWeekPeriodKey();
    const entry = db.playerMissions.find(
      (pm) => pm.playerId === user.id && pm.missionId === mission.id && pm.periodKey === periodKey
    );
    if (!entry || entry.progress < mission.targetValue) {
      res.status(400).json({ error: 'Mission target has not been completed yet.' });
      return;
    }
    if (entry.claimedAt) {
      res.status(400).json({ error: 'Mission reward has already been claimed for this period.' });
      return;
    }
    entry.claimedAt = new Date().toISOString();
    awardXp(user.id, mission.xpReward, `Mission: ${mission.titleEn}`, `mission:${mission.id}:${periodKey}:${user.id}`);
    user.coins = (user.coins ?? 0) + mission.fpReward;
    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(user, true) });
  });

  app.post('/api/inventory/equip', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const slot = body.slot;
    if (slot === 'badge' || slot === 'frame' || slot === 'decoration') {
      const itemId = typeof body.itemId === 'string' && body.itemId.trim() ? body.itemId.trim() : null;
      if (itemId) {
        const owns = db.playerInventory.some((inv) => inv.playerId === user.id && inv.itemId === itemId);
        const def = INVENTORY_CATALOG.find((x) => x.id === itemId && x.category === slot);
        if (!owns || !def) {
          res.status(403).json({ error: 'You do not own this inventory item for the requested slot.' });
          return;
        }
      }
      if (slot === 'badge') user.equippedBadgeId = itemId;
      else if (slot === 'frame') user.equippedFrameId = itemId;
      else user.equippedDecorationId = itemId;
    } else if (slot === 'trophies') {
      const rawIds = Array.isArray(body.trophyIds) ? body.trophyIds : [];
      const validIds: string[] = [];
      for (const raw of rawIds.slice(0, 3)) {
        if (typeof raw !== 'string') continue;
        const owns = db.playerInventory.some((inv) => inv.playerId === user.id && inv.itemId === raw);
        const def = INVENTORY_CATALOG.find(
          (x) => x.id === raw && (x.category === 'trophy' || x.category === 'medal' || x.category === 'seasonal')
        );
        if (owns && def && !validIds.includes(raw)) {
          validIds.push(raw);
        }
      }
      user.showcaseTrophyIds = validIds;
    } else {
      res.status(400).json({ error: 'Invalid equipment slot.' });
      return;
    }
    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(user, true) });
  });

  // SEASONS ROUTES
  app.post('/api/admin/seasons', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const seasonNumber = Number(body.seasonNumber) || db.seasons.length + 1;
    const rule = body.rankResetRule;
    const rankResetRule: SeasonRankResetRule =
      rule === 'soft' || rule === 'percent_50' || rule === 'hard' || rule === 'none' ? rule : 'soft';
    if (!name) {
      res.status(400).json({ error: 'Season name is required.' });
      return;
    }
    const season: DbSeason = {
      id: `season-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      seasonNumber,
      name: name.slice(0, 64),
      status: 'upcoming',
      rankResetRule,
      startsAt: typeof body.startsAt === 'string' && body.startsAt ? body.startsAt.slice(0, 32) : new Date().toISOString().slice(0, 10),
      endsAt: typeof body.endsAt === 'string' && body.endsAt ? body.endsAt.slice(0, 32) : new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      rewardsDistributed: false,
      standings: [],
    };
    db.seasons.unshift(season);
    logAdminAudit(req.user!, 'season_created', 'season', season.id, `${season.name} (${rankResetRule})`);
    saveDb();
    broadcastState();
    res.status(201).json({ season });
  });

  app.post('/api/admin/seasons/:id/start', requireAdmin, (req: AuthedRequest, res) => {
    const season = db.seasons.find((s) => s.id === req.params.id);
    if (!season) {
      res.status(404).json({ error: 'Season not found.' });
      return;
    }
    if (db.seasons.some((s) => s.status === 'active' && s.id !== season.id)) {
      res.status(400).json({ error: 'End the currently active season before starting a new season.' });
      return;
    }
    season.status = 'active';
    season.startsAt = new Date().toISOString().slice(0, 10);
    season.standings = db.players.map((p) => ({
      playerId: p.id,
      username: p.username,
      startingElo: p.elo,
      finalElo: p.elo,
      peakElo: p.elo,
      matchesPlayed: 0,
      wins: 0,
    }));
    logAdminAudit(req.user!, 'season_started', 'season', season.id, season.name);
    pushNotification(null, `${season.name} Started`, 'Competitive seasonal standings are now live!', 'rankings', { category: 'tournament' });
    saveDb();
    broadcastState();
    res.json({ season });
  });

  app.post('/api/admin/seasons/:id/end', requireAdmin, (req: AuthedRequest, res) => {
    const season = db.seasons.find((s) => s.id === req.params.id);
    if (!season || season.status !== 'active') {
      res.status(400).json({ error: 'Only an active season can be ended.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const distributeRewards = body.distributeRewards !== false;
    const rule = body.rankResetRule;
    const resetRule: SeasonRankResetRule =
      rule === 'soft' || rule === 'percent_50' || rule === 'hard' || rule === 'none'
        ? rule
        : season.rankResetRule;
    season.rankResetRule = resetRule;

    // Archive standings from current standings or live player ELO without touching permanent career stats!
    const existingMap = new Map((season.standings ?? []).map((s) => [s.playerId, s]));
    const archived = [...db.players]
      .sort((a, b) => b.elo - a.elo)
      .map((p, idx) => {
        const snap = existingMap.get(p.id);
        return {
          playerId: p.id,
          username: p.username,
          startingElo: snap?.startingElo ?? p.elo,
          finalElo: p.elo,
          peakElo: Math.max(snap?.peakElo ?? p.elo, p.elo),
          matchesPlayed: snap?.matchesPlayed ?? 0,
          wins: snap?.wins ?? 0,
          rankPosition: idx + 1,
        };
      });
    season.standings = archived;
    season.endsAt = new Date().toISOString().slice(0, 10);
    season.status = 'completed';

    if (distributeRewards && !season.rewardsDistributed) {
      season.rewardsDistributed = true;
      for (const snap of archived) {
        const p = db.players.find((pl) => pl.id === snap.playerId);
        if (!p) continue;
        if (snap.matchesPlayed > 0 || (snap.rankPosition ?? 99) <= 10) {
          grantInventoryItem(p.id, 'seasonal_s1_contender', season.name);
        }
        const bonusFp = (snap.rankPosition ?? 99) <= 3 ? (isPremiumActive(p) ? 450 : 300) : isPremiumActive(p) ? 150 : 75;
        p.coins = (p.coins ?? 0) + bonusFp;
        if ((snap.rankPosition ?? 99) === 1) {
          grantInventoryItem(p.id, 'frame_challenger', `${season.name} #1 Leader`);
        }
      }
    }

    // Apply seasonal ELO reset ONLY — permanent player career stats (matchesPlayed, wins, kills, deaths, xp) stay untouched!
    if (resetRule !== 'none') {
      for (const p of db.players) {
        let nextElo = p.elo;
        if (resetRule === 'hard') nextElo = 1000;
        else if (resetRule === 'soft' || resetRule === 'percent_50') {
          nextElo = Math.max(100, Math.round(1000 + (p.elo - 1000) * 0.5));
        }
        p.elo = nextElo;
        p.recentEloHistory = [...p.recentEloHistory.slice(-9), nextElo];
      }
    }

    logAdminAudit(req.user!, 'season_ended', 'season', season.id, `${season.name} ended (reset: ${resetRule})`);
    pushNotification(null, `${season.name} Concluded`, `Final standings archived (${resetRule} ELO reset applied).`, 'rankings', { category: 'award' });
    saveDb();
    broadcastState();
    res.json({ season });
  });

  // PREMIUM SUBSCRIPTION ARCHITECTURE (NO FAKE AUTO-ACTIVATION)
  app.post('/api/premium/request-checkout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Selected Premium plan not found.' });
      return;
    }
    const existingPending = db.subscriptions.find(
      (s) => s.playerId === user.id && s.status === 'pending_payment'
    );
    if (existingPending) {
      res.json({ subscription: existingPending });
      return;
    }
    const record: DbSubscriptionRecord = {
      id: `sub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      playerId: user.id,
      username: user.username,
      planId: plan.id,
      status: 'pending_payment',
      paymentProvider: 'manual_admin_or_gateway',
      paymentReference: `MFP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      amountMnt: plan.priceMnt,
      authorizedBy: null,
      startsAt: null,
      expiresAt: null,
      createdAt: new Date().toISOString(),
    };
    db.subscriptions.unshift(record);
    for (const admin of db.players.filter((p) => isOwnerAdminEmail(p.email))) {
      pushNotification(
        admin.id,
        `Premium Checkout Pending · ${user.username}`,
        `Ref ${record.paymentReference} (${plan.nameEn} · ${plan.priceMnt.toLocaleString()} MNT) awaiting payment verification.`,
        'admin',
        { category: 'verification' }
      );
    }
    saveDb();
    broadcastState();
    res.status(201).json({ subscription: record });
  });

  app.post('/api/premium/cancel', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const pending = db.subscriptions.filter(
      (s) => s.playerId === user.id && s.status === 'pending_payment'
    );
    for (const s of pending) s.status = 'cancelled';
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/admin/premium/authorize', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const subscriptionId = typeof body.subscriptionId === 'string' ? body.subscriptionId.trim() : '';
    const action = body.action === 'revoke' ? 'revoke' : 'activate';
    const days = Math.max(1, Math.min(365, Number(body.days) || 30));

    let targetPlayer = db.players.find((p) => p.id === playerId);
    const subRecord = subscriptionId ? db.subscriptions.find((s) => s.id === subscriptionId) : undefined;
    if (!targetPlayer && subRecord) {
      targetPlayer = db.players.find((p) => p.id === subRecord.playerId);
    }
    if (!targetPlayer) {
      res.status(404).json({ error: 'Target player not found.' });
      return;
    }

    if (action === 'revoke') {
      targetPlayer.premiumExpiresAt = null;
      for (const s of db.subscriptions) {
        if (s.playerId === targetPlayer.id && s.status === 'active') s.status = 'cancelled';
      }
      logAdminAudit(req.user!, 'premium_revoked', 'player', targetPlayer.id, targetPlayer.username);
    } else {
      const baseMs = Math.max(Date.now(), targetPlayer.premiumExpiresAt ?? 0);
      const nextExpMs = baseMs + days * 24 * 60 * 60 * 1000;
      targetPlayer.premiumExpiresAt = nextExpMs;
      grantInventoryItem(targetPlayer.id, 'badge_premium_crown', 'MONGOL FACEIT Premium');
      grantInventoryItem(targetPlayer.id, 'frame_gold_premium', 'MONGOL FACEIT Premium');

      if (subRecord) {
        subRecord.status = 'active';
        subRecord.authorizedBy = req.user!.username;
        subRecord.startsAt = new Date().toISOString();
        subRecord.expiresAt = new Date(nextExpMs).toISOString();
      } else {
        db.subscriptions.unshift({
          id: `sub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          playerId: targetPlayer.id,
          username: targetPlayer.username,
          planId: days >= 90 ? 'premium_quarterly' : 'premium_monthly',
          status: 'active',
          paymentProvider: 'admin_authorized',
          paymentReference: `ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          amountMnt: 0,
          authorizedBy: req.user!.username,
          startsAt: new Date().toISOString(),
          expiresAt: new Date(nextExpMs).toISOString(),
          createdAt: new Date().toISOString(),
        });
      }
      pushNotification(
        targetPlayer.id,
        'Premium Membership Activated',
        `Admin ${req.user!.username} authorized ${days} days of MONGOL FACEIT Premium on your account.`,
        'shop',
        { category: 'award' }
      );
      logAdminAudit(req.user!, 'premium_authorized', 'player', targetPlayer.id, `${targetPlayer.username} (${days}d)`);
    }

    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(targetPlayer, false) });
  });

  // PLAYER VERIFICATION ROUTES
  app.post('/api/verification/submit', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (user.isVerifiedPlayer) {
      res.status(400).json({ error: 'Your Standoff 2 account is already verified.' });
      return;
    }
    if (db.verificationRequests.some((v) => v.playerId === user.id && v.status === 'pending')) {
      res.status(409).json({ error: 'You already have a pending verification request under review.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const standoffId = typeof body.standoffId === 'string' && body.standoffId.trim() ? body.standoffId.trim() : user.standoffId;
    if (!/^\d{5,15}$/.test(standoffId)) {
      res.status(400).json({ error: 'Valid 5–15 digit Standoff 2 ID is required.' });
      return;
    }
    const proofCheck = sanitizeProofImageInput(body.proofImageUrl, 'Standoff 2 Profile Screenshot');
    if (proofCheck.ok === false || !proofCheck.value) {
      res.status(400).json({ error: proofCheck.ok ? 'Profile screenshot proof is required.' : proofCheck.error });
      return;
    }
    const verificationCode =
      typeof body.verificationCode === 'string' && body.verificationCode.trim()
        ? body.verificationCode.trim().slice(0, 24)
        : `SO2-${user.mongolFaceitId ?? 'MN'}`;

    const reqRecord: DbVerificationRequest = {
      id: `ver-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      playerId: user.id,
      username: user.username,
      mongolFaceitId: user.mongolFaceitId ?? 'MF-000000',
      standoffId,
      verificationCode,
      proofImageUrl: proofCheck.value,
      method: 'profile_screenshot',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.verificationRequests.unshift(reqRecord);
    for (const staff of db.players.filter((p) => !p.isBanned && isStaffUser(p))) {
      pushNotification(
        staff.id,
        `Verification Request · ${user.username}`,
        `${user.username} (${standoffId}) submitted Standoff 2 verification proof.`,
        'admin',
        { category: 'verification' }
      );
    }
    saveDb();
    broadcastState();
    res.status(201).json({ request: reqRecord });
  });

  app.post('/api/admin/verification/:id/review', requireModerator, (req: AuthedRequest, res) => {
    const reqRecord = db.verificationRequests.find((v) => v.id === req.params.id);
    if (!reqRecord) {
      res.status(404).json({ error: 'Verification request not found.' });
      return;
    }
    if (reqRecord.status !== 'pending') {
      res.status(400).json({ error: 'This verification request has already been reviewed.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const approve = Boolean(body.approve);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 250) : '';
    reqRecord.status = approve ? 'approved' : 'rejected';
    reqRecord.reviewerId = req.user!.id;
    reqRecord.reviewNote = note || (approve ? 'Standoff 2 account verified.' : 'Proof did not match.');
    reqRecord.reviewedAt = new Date().toISOString();

    const target = db.players.find((p) => p.id === reqRecord.playerId);
    if (target) {
      if (approve) {
        target.isVerifiedPlayer = true;
        target.standoffId = reqRecord.standoffId;
        const linked = db.standoffAccounts.find(
          (sa) => sa.userId === target.id && sa.gameUid === reqRecord.standoffId
        );
        if (linked) {
          linked.verifiedStatus = 'verified';
          linked.updatedAt = new Date().toISOString();
        }
        grantInventoryItem(target.id, 'badge_verified_op', 'Standoff 2 Identity Verification');
        syncAchievements(target);
        pushNotification(
          target.id,
          'Standoff 2 Account Verified!',
          `Moderators verified your Standoff 2 ID (${reqRecord.standoffId}) and unlocked your Verified Operator badge.`,
          'profile',
          { category: 'verification' }
        );
      } else {
        pushNotification(
          target.id,
          'Verification Rejected',
          `Review note: ${reqRecord.reviewNote}`,
          'profile',
          { category: 'verification' }
        );
      }
    }
    logAdminAudit(req.user!, approve ? 'verification_approved' : 'verification_rejected', 'player', reqRecord.playerId, reqRecord.reviewNote ?? '');
    saveDb();
    broadcastState();
    res.json({ request: reqRecord });
  });

  // STANDOFF 2 ACCOUNT LINKING ROUTES (Authorized API Provider + Real User-Submitted Manual UID)
  app.get('/api/standoff-account/provider-status', (_req, res) => {
    syncLocalDotEnv();
    res.json(getStandoff2ProviderStatus());
  });

  app.get('/api/standoff-account/me', requireAuth, (req: AuthedRequest, res) => {
    syncLocalDotEnv();
    const user = req.user!;
    const account = db.standoffAccounts.find((a) => a.userId === user.id) ?? null;
    res.json({
      account: account
        ? {
            ...account,
            disclaimer: account.disclaimer ?? null,
          }
        : null,
      provider: getStandoff2ProviderStatus(),
    });
  });

  app.post('/api/standoff-account/connect', requireAuth, async (req: AuthedRequest, res) => {
    syncLocalDotEnv();
    const user = req.user!;
    const body = (req.body ?? {}) as Record<string, unknown>;

    // Never accept game passwords, email passwords, verification codes, or game session tokens
    if (
      'password' in body ||
      'gamePassword' in body ||
      'emailPassword' in body ||
      'sessionToken' in body ||
      'authToken' in body
    ) {
      res.status(400).json({
        error:
          'Do not submit Standoff 2 passwords or authentication tokens. Only your Standoff 2 player UID is required.',
      });
      return;
    }

    const uidCheck = validateStandoff2Uid(body.gameUid);
    if (uidCheck.ok === false) {
      res.status(400).json({ ok: false, code: 'invalid_uid', error: uidCheck.error });
      return;
    }
    const gameUid = uidCheck.value;

    const duplicate = db.standoffAccounts.find(
      (a) => a.gameUid === gameUid && a.userId !== user.id
    );
    if (duplicate) {
      res.status(409).json({
        ok: false,
        code: 'uid_already_linked',
        error:
          'This Standoff 2 UID is already linked to another MONGOL FACEIT account. Verification by moderation is required to transfer UID ownership.',
      });
      return;
    }

    const mode = body.mode === 'manual' ? 'manual' : 'provider';
    const nowIso = new Date().toISOString();

    if (mode === 'manual') {
      // User-submitted real player UID & nickname (strictly unverified until moderator approval; never invents stats)
      const rawNick = typeof body.nickname === 'string' ? body.nickname.trim() : '';
      if (rawNick.length < 2 || rawNick.length > 32) {
        res.status(400).json({
          ok: false,
          code: 'invalid_nickname',
          error: 'Standoff 2 nickname must be 2–32 characters.',
        });
        return;
      }

      let safeAvatarUrl: string | null = null;
      if (typeof body.avatarUrl === 'string' && body.avatarUrl.trim()) {
        const avatarCheck = sanitizeAvatarInput(body.avatarUrl);
        if (avatarCheck.ok === false) {
          res.status(400).json({ ok: false, error: avatarCheck.error });
          return;
        }
        safeAvatarUrl = avatarCheck.value;
      }

      const existing = db.standoffAccounts.find((a) => a.userId === user.id);
      const manualRecord: DbStandoffAccount = {
        id: existing?.id ?? `so2-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        gameUid,
        nickname: rawNick,
        avatarUrl: safeAvatarUrl,
        availableStats: {},
        verifiedStatus: 'unverified',
        sourceType: 'manual',
        providerName: null,
        disclaimer: null,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      if (existing) {
        Object.assign(existing, manualRecord);
      } else {
        db.standoffAccounts.unshift(manualRecord);
      }
      user.standoffId = manualRecord.gameUid;
      saveDb();
      broadcastState();
      res.json({
        ok: true,
        account: manualRecord,
        providerAvailable: getStandoff2ProviderStatus().providerConfigured,
      });
      return;
    }

    // Authorized API lookup only (no fake/demo fallback)
    const lookup = await fetchStandoff2PlayerProfile(gameUid);
    if (lookup.ok === true) {
      const existing = db.standoffAccounts.find((a) => a.userId === user.id);
      const record: DbStandoffAccount = {
        id: existing?.id ?? `so2-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        gameUid: lookup.profile.gameUid,
        nickname: lookup.profile.nickname,
        avatarUrl: lookup.profile.avatarUrl,
        availableStats: lookup.profile.availableStats,
        verifiedStatus: lookup.profile.verifiedStatus,
        sourceType: lookup.profile.sourceType,
        providerName: lookup.profile.providerName,
        disclaimer: lookup.profile.disclaimer,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: lookup.profile.fetchedAt,
      };
      if (existing) {
        Object.assign(existing, record);
      } else {
        db.standoffAccounts.unshift(record);
      }
      user.standoffId = record.gameUid;
      saveDb();
      broadcastState();
      res.json({
        ok: true,
        account: record,
        providerAvailable: lookup.providerAvailable,
      });
      return;
    }

    res.status(lookup.code === 'provider_unavailable' ? 503 : 400).json({
      ok: false,
      providerAvailable: lookup.providerAvailable,
      code: lookup.code,
      error: lookup.message,
    });
  });

  app.post('/api/standoff-account/refresh', requireAuth, async (req: AuthedRequest, res) => {
    syncLocalDotEnv();
    const user = req.user!;
    const existing = db.standoffAccounts.find((a) => a.userId === user.id);
    if (!existing) {
      res.status(404).json({ error: 'No Standoff 2 account is currently linked.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (
      'password' in body ||
      'gamePassword' in body ||
      'emailPassword' in body ||
      'sessionToken' in body ||
      'authToken' in body
    ) {
      res.status(400).json({
        error: 'Do not submit Standoff 2 passwords or authentication tokens.',
      });
      return;
    }

    // Manual profile edit update (strictly remains user-submitted / unverified)
    if (typeof body.nickname === 'string' && body.nickname.trim()) {
      const cleanNick = body.nickname.trim();
      if (cleanNick.length < 2 || cleanNick.length > 32) {
        res.status(400).json({ ok: false, error: 'Nickname must be 2–32 characters.' });
        return;
      }
      let nextAvatar = existing.avatarUrl;
      if (typeof body.avatarUrl === 'string') {
        if (!body.avatarUrl.trim()) {
          nextAvatar = null;
        } else {
          const check = sanitizeAvatarInput(body.avatarUrl);
          if (check.ok === false) {
            res.status(400).json({ ok: false, error: check.error });
            return;
          }
          nextAvatar = check.value;
        }
      }
      existing.nickname = cleanNick;
      existing.avatarUrl = nextAvatar;
      existing.availableStats = {};
      existing.verifiedStatus = 'unverified';
      existing.sourceType = 'manual';
      existing.providerName = null;
      existing.disclaimer = null;
      existing.updatedAt = new Date().toISOString();
      saveDb();
      broadcastState();
      res.json({
        ok: true,
        account: existing,
        providerAvailable: getStandoff2ProviderStatus().providerConfigured,
      });
      return;
    }

    const lookup = await fetchStandoff2PlayerProfile(existing.gameUid);
    if (lookup.ok === true) {
      existing.nickname = lookup.profile.nickname;
      existing.avatarUrl = lookup.profile.avatarUrl;
      existing.availableStats = lookup.profile.availableStats;
      existing.verifiedStatus = lookup.profile.verifiedStatus;
      existing.sourceType = lookup.profile.sourceType;
      existing.providerName = lookup.profile.providerName;
      existing.disclaimer = lookup.profile.disclaimer;
      existing.updatedAt = lookup.profile.fetchedAt;
      saveDb();
      broadcastState();
      res.json({
        ok: true,
        account: existing,
        providerAvailable: lookup.providerAvailable,
      });
      return;
    }

    res.status(lookup.code === 'provider_unavailable' ? 503 : 400).json({
      ok: false,
      providerAvailable: lookup.providerAvailable,
      code: lookup.code,
      error: lookup.message,
      account: existing,
    });
  });

  app.delete('/api/standoff-account/disconnect', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const before = db.standoffAccounts.length;
    db.standoffAccounts = db.standoffAccounts.filter((a) => a.userId !== user.id);
    if (db.standoffAccounts.length !== before) {
      saveDb();
      broadcastState();
    }
    res.json({ ok: true });
  });

  // ADMIN XP & INVENTORY AWARD ENDPOINT
  app.post('/api/admin/xp-award', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const xpAmount = Number(body.xpAmount) || 0;
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 100) : 'Admin Grant';

    const target = db.players.find((p) => p.id === playerId);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (xpAmount > 0 && xpAmount <= 10000) {
      awardXp(target.id, xpAmount, reason, `admin:${Date.now()}:${crypto.randomBytes(2).toString('hex')}`);
    }
    if (itemId) {
      grantInventoryItem(target.id, itemId, reason);
    }
    logAdminAudit(req.user!, 'xp_or_award_granted', 'player', target.id, `${target.username} (+${xpAmount} XP${itemId ? `, ${itemId}` : ''})`);
    saveDb();
    broadcastState();
    res.json({ ok: true, player: sanitizePlayer(target, false) });
  });

  // FRIENDS & PRIVATE MESSAGING ROUTES
  app.post('/api/social/friends/request', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const rawTarget = typeof (req.body as Record<string, unknown>).target === 'string'
      ? ((req.body as Record<string, unknown>).target as string).trim()
      : '';
    const needle = rawTarget.toLowerCase();
    const target = db.players.find(
      (p) =>
        p.id === rawTarget ||
        p.username.toLowerCase() === needle ||
        p.mongolFaceitId?.toLowerCase() === needle ||
        p.standoffId === rawTarget
    );
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    if (target.id === user.id) {
      res.status(400).json({ error: 'You cannot send a friend request to yourself.' });
      return;
    }
    const isBlocked = db.blockedUsers.some(
      (b) => (b.blockerId === user.id && b.blockedId === target.id) || (b.blockerId === target.id && b.blockedId === user.id)
    );
    if (isBlocked) {
      res.status(403).json({ error: 'Cannot send friend request due to block settings.' });
      return;
    }
    const alreadyFriends = db.friendships.some(
      (f) => (f.userAId === user.id && f.userBId === target.id) || (f.userAId === target.id && f.userBId === user.id)
    );
    if (alreadyFriends) {
      res.status(409).json({ error: `You are already friends with ${target.username}.` });
      return;
    }
    const pendingExists = db.friendRequests.some(
      (fr) =>
        fr.status === 'pending' &&
        ((fr.fromPlayerId === user.id && fr.toPlayerId === target.id) ||
          (fr.fromPlayerId === target.id && fr.toPlayerId === user.id))
    );
    if (pendingExists) {
      res.status(409).json({ error: 'A friend request between you is already pending.' });
      return;
    }
    const fr: DbFriendRequest = {
      id: `fr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      fromPlayerId: user.id,
      fromUsername: user.username,
      fromAvatarUrl: user.avatarUrl,
      toPlayerId: target.id,
      toUsername: target.username,
      toAvatarUrl: target.avatarUrl,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.friendRequests.unshift(fr);
    pushNotification(target.id, `Friend Request from ${user.username}`, `${user.username} wants to add you as a friend.`, 'social', { category: 'friend_request' });
    saveDb();
    broadcastState();
    res.status(201).json({ request: fr });
  });

  app.post('/api/social/friends/respond', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    const accept = Boolean(body.accept);
    const fr = db.friendRequests.find((x) => x.id === requestId);
    if (!fr) {
      res.status(404).json({ error: 'Friend request not found.' });
      return;
    }
    if (fr.toPlayerId !== user.id) {
      res.status(403).json({ error: 'Only the recipient can respond to this request.' });
      return;
    }
    if (fr.status !== 'pending') {
      res.status(400).json({ error: 'Friend request already handled.' });
      return;
    }
    fr.status = accept ? 'accepted' : 'declined';
    if (accept) {
      const exists = db.friendships.some(
        (f) =>
          (f.userAId === fr.fromPlayerId && f.userBId === fr.toPlayerId) ||
          (f.userAId === fr.toPlayerId && f.userBId === fr.fromPlayerId)
      );
      if (!exists) {
        const [a, b] = [fr.fromPlayerId, fr.toPlayerId].sort();
        db.friendships.push({
          id: `fs-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          userAId: a,
          userBId: b,
          createdAt: new Date().toISOString(),
        });
      }
      pushNotification(
        fr.fromPlayerId,
        `${user.username} Accepted Your Friend Request`,
        `You can now chat with ${user.username} in Friends & Chat.`,
        'social',
        { category: 'friend_request' }
      );
    }
    saveDb();
    broadcastState();
    res.json({ ok: true, request: fr });
  });

  app.delete('/api/social/friends/:friendId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const friendId = req.params.friendId;
    db.friendships = db.friendships.filter(
      (f) => !((f.userAId === user.id && f.userBId === friendId) || (f.userAId === friendId && f.userBId === user.id))
    );
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/social/block', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const targetId = typeof (req.body as Record<string, unknown>).targetId === 'string'
      ? ((req.body as Record<string, unknown>).targetId as string).trim()
      : '';
    if (!targetId || targetId === user.id) {
      res.status(400).json({ error: 'Valid target user required.' });
      return;
    }
    if (!db.blockedUsers.some((b) => b.blockerId === user.id && b.blockedId === targetId)) {
      db.blockedUsers.push({
        id: `blk-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        blockerId: user.id,
        blockedId: targetId,
        createdAt: new Date().toISOString(),
      });
    }
    db.friendships = db.friendships.filter(
      (f) => !((f.userAId === user.id && f.userBId === targetId) || (f.userAId === targetId && f.userBId === user.id))
    );
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.delete('/api/social/block/:targetId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    db.blockedUsers = db.blockedUsers.filter(
      (b) => !(b.blockerId === user.id && b.blockedId === req.params.targetId)
    );
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.get('/api/social/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (!conv.participantIds.includes(user.id)) {
      res.status(403).json({ error: 'Access denied: you are not a participant of this conversation.' });
      return;
    }
    const messages = db.privateMessages
      .filter((m) => m.conversationId === conv.id)
      .map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        senderId: m.senderId,
        senderUsername: m.senderUsername,
        body: m.body,
        isRead: m.readBy.includes(user.id) || m.senderId === user.id,
        createdAt: m.createdAt,
      }));
    res.json({ messages });
  });

  app.post('/api/social/messages', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const recipientId = typeof body.recipientId === 'string' ? body.recipientId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!recipientId || !text) {
      res.status(400).json({ error: 'Recipient and message text are required.' });
      return;
    }
    if (recipientId === user.id) {
      res.status(400).json({ error: 'Cannot message yourself.' });
      return;
    }
    const recipient = db.players.find((p) => p.id === recipientId);
    if (!recipient) {
      res.status(404).json({ error: 'Recipient player not found.' });
      return;
    }
    const isBlocked = db.blockedUsers.some(
      (b) => (b.blockerId === user.id && b.blockedId === recipientId) || (b.blockerId === recipientId && b.blockedId === user.id)
    );
    if (isBlocked) {
      res.status(403).json({ error: 'Messaging disabled due to block settings.' });
      return;
    }
    const modCheck = await runAutoChatModeration(
      user,
      'dm',
      text,
      [],
      `DM to ${recipient.username}`
    );
    if (!modCheck.allowed) {
      res.status(403).json({ error: modCheck.error });
      return;
    }
    const sortedPair = [user.id, recipientId].sort() as [string, string];
    let conv = db.conversations.find(
      (c) => c.participantIds[0] === sortedPair[0] && c.participantIds[1] === sortedPair[1]
    );
    if (!conv) {
      conv = {
        id: `conv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        participantIds: sortedPair,
        lastMessageText: '',
        lastMessageAt: new Date().toISOString(),
      };
      db.conversations.unshift(conv);
    }
    const msg: DbPrivateMessage = {
      id: `pm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      conversationId: conv.id,
      senderId: user.id,
      senderUsername: user.username,
      body: text.slice(0, 600),
      readBy: [user.id],
      createdAt: new Date().toISOString(),
    };
    conv.lastMessageText = msg.body.slice(0, 100);
    conv.lastMessageAt = msg.createdAt;
    db.privateMessages.push(msg);
    if (db.privateMessages.length > 2000) {
      db.privateMessages = db.privateMessages.slice(-2000);
    }
    pushNotification(
      recipient.id,
      `Message from ${user.username}`,
      msg.body.slice(0, 120),
      'social',
      { category: 'message' }
    );
    saveDb();
    broadcastState();
    res.status(201).json({
      conversationId: conv.id,
      message: {
        id: msg.id,
        conversationId: msg.conversationId,
        senderId: msg.senderId,
        senderUsername: msg.senderUsername,
        body: msg.body,
        isRead: true,
        createdAt: msg.createdAt,
      },
    });
  });

  app.post('/api/social/conversations/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(user.id)) {
      res.status(403).json({ error: 'Conversation not accessible.' });
      return;
    }
    for (const msg of db.privateMessages) {
      if (msg.conversationId === conv.id && !msg.readBy.includes(user.id)) {
        msg.readBy.push(user.id);
      }
    }
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/admin/news', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const category = typeof body.category === 'string' ? body.category.trim() : 'Announcement';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
    if (!title || !summary) {
      res.status(400).json({ error: 'News title and summary are required.' });
      return;
    }
    const item: DbNewsItem = {
      id: `news-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      category: category.slice(0, 32) || 'Announcement',
      title: title.slice(0, 120),
      summary: summary.slice(0, 500),
      publishedAt: new Date().toISOString().slice(0, 10),
    };
    db.news.unshift(item);
    pushNotification(null, item.title, item.summary.slice(0, 140), 'home');
    saveDb();
    broadcastState();
    res.status(201).json({ newsItem: item });
  });

  app.delete('/api/admin/news/:id', requireAdmin, (req: AuthedRequest, res) => {
    const before = db.news.length;
    db.news = db.news.filter((n) => n.id !== req.params.id);
    if (db.news.length === before) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/admin/command', requireAdmin, (req: AuthedRequest, res) => {
    const raw =
      typeof (req.body as Record<string, unknown>).command === 'string'
        ? ((req.body as Record<string, unknown>).command as string).trim()
        : '';
    if (!raw || raw.length > 300) {
      res.status(400).json({ error: 'Command string is required (1–300 chars).' });
      return;
    }

    const normalized = raw.startsWith('/') ? raw : `/${raw}`;
    const tokens = normalized.split(/\s+/);
    const cmd = tokens[0].toLowerCase();
    const args = tokens.slice(1);

    const resolvePlayers = (target: string | undefined): DbPlayer[] => {
      if (!target) return [];
      const key = target.trim().toLowerCase();
      if (key === 'all' || key === '*') return [...db.players];
      const exact = db.players.find(
        (p) =>
          p.username.toLowerCase() === key ||
          p.email.toLowerCase() === key ||
          p.id.toLowerCase() === key ||
          p.standoffId === key
      );
      return exact ? [exact] : [];
    };

    let ok = true;
    let output = '';

    if (cmd === '/help') {
      output = [
        '/givemod <player> | /removemod <player> — Grant or revoke Moderator role',
        '/givecoins <player|all> <amount> — Add/deduct Faceit Points (FP)',
        '/givevip <player|all> <days> — Grant VIP days (0 revokes)',
        '/giveboost <player|all> <2x|shield> <matches> — Grant 2x ELO or ELO Shield',
        '/giveelo <player> <delta> — Adjust ELO (+50 / -25)',
        '/setelo <player> <value> — Set exact ELO (100–4000)',
        '/settitle <player> <title|clear> — Set or clear custom player title',
        '/ban <player> | /unban <player> — Suspend or unban player',
        '/forceverify <matchCode> <scoreA>:<scoreB> — Verify match & apply ELO + boosters',
        '/announce <title> | <summary> — Publish News & Notification',
        '/clearqueue — Clear live matchmaking queue',
        '/resetstats <player> — Reset player ELO to 1000 & W/L/K/D stats',
      ].join('\n');
    } else if (cmd === '/givemod' || cmd === '/removemod') {
      const targets = resolvePlayers(args[0]);
      if (targets.length !== 1) {
        ok = false;
        output = `Usage: ${cmd} <username|email|id>`;
      } else if (isOwnerAdminEmail(targets[0].email)) {
        ok = false;
        output = 'Cannot change the role of the owner admin account.';
      } else {
        const nextRole: UserRole = cmd === '/givemod' ? 'moderator' : 'player';
        targets[0].role = nextRole;
        pushNotification(
          targets[0].id,
          nextRole === 'moderator' ? 'Moderator Role Granted' : 'Moderator Role Revoked',
          nextRole === 'moderator'
            ? `Owner Admin ${req.user!.username} promoted you to Platform Moderator.`
            : `Owner Admin ${req.user!.username} changed your role back to Player.`,
          nextRole === 'moderator' ? 'admin' : 'home'
        );
        output = `${targets[0].username} is now ${nextRole === 'moderator' ? 'Moderator' : 'Player'}.`;
      }
    } else if (cmd === '/givecoins') {
      const targets = resolvePlayers(args[0]);
      const amount = Number(args[1]);
      if (targets.length === 0 || !Number.isInteger(amount) || amount < -100000 || amount > 100000) {
        ok = false;
        output = 'Usage: /givecoins <username|id|all> <integer -100000..100000>';
      } else {
        for (const p of targets) {
          p.coins = Math.max(0, (p.coins ?? 0) + amount);
        }
        output = `${amount >= 0 ? 'Added' : 'Removed'} ${Math.abs(amount)} FP ${amount >= 0 ? 'to' : 'from'} ${targets.length === 1 ? targets[0].username : `${targets.length} players`}.`;
      }
    } else if (cmd === '/givevip') {
      const targets = resolvePlayers(args[0]);
      const days = Number(args[1]);
      if (targets.length === 0 || !Number.isInteger(days) || days < 0 || days > 365) {
        ok = false;
        output = 'Usage: /givevip <username|id|all> <days 0..365>';
      } else {
        for (const p of targets) {
          if (days === 0) {
            p.vipExpiresAt = null;
          } else {
            const base = Math.max(Date.now(), p.vipExpiresAt ?? 0);
            p.vipExpiresAt = base + days * 24 * 60 * 60 * 1000;
          }
        }
        output =
          days === 0
            ? `Revoked VIP from ${targets.length === 1 ? targets[0].username : `${targets.length} players`}.`
            : `Granted ${days} VIP days to ${targets.length === 1 ? targets[0].username : `${targets.length} players`}.`;
      }
    } else if (cmd === '/giveboost') {
      const targets = resolvePlayers(args[0]);
      const kind = (args[1] ?? '').toLowerCase();
      const count = Number(args[2]);
      if (
        targets.length === 0 ||
        (kind !== '2x' && kind !== 'shield') ||
        !Number.isInteger(count) ||
        count < 1 ||
        count > 50
      ) {
        ok = false;
        output = 'Usage: /giveboost <username|id|all> <2x|shield> <1..50>';
      } else {
        for (const p of targets) {
          if (kind === '2x') {
            p.doubleEloMatches = (p.doubleEloMatches ?? 0) + count;
          } else {
            p.eloShieldMatches = (p.eloShieldMatches ?? 0) + count;
          }
        }
        output = `Granted ${count} ${kind === '2x' ? '2x ELO' : 'ELO Shield'} charges to ${targets.length === 1 ? targets[0].username : `${targets.length} players`}.`;
      }
    } else if (cmd === '/giveelo' || cmd === '/setelo') {
      const targets = resolvePlayers(args[0]);
      const val = Number(args[1]);
      if (targets.length !== 1 || !Number.isInteger(val)) {
        ok = false;
        output = `Usage: ${cmd} <username|id> <integer>`;
      } else {
        const target = targets[0];
        const nextElo =
          cmd === '/setelo'
            ? Math.max(100, Math.min(4000, val))
            : Math.max(100, Math.min(4000, target.elo + val));
        target.elo = nextElo;
        target.recentEloHistory = [...target.recentEloHistory.slice(-9), nextElo];
        output = `${target.username} ELO updated to ${nextElo}.`;
      }
    } else if (cmd === '/settitle') {
      const targets = resolvePlayers(args[0]);
      const titleText = args.slice(1).join(' ').trim();
      if (targets.length !== 1 || !titleText) {
        ok = false;
        output = 'Usage: /settitle <username|id> <title|clear>';
      } else {
        const target = targets[0];
        if (titleText.toLowerCase() === 'clear') {
          target.customTitle = null;
          output = `Cleared custom title for ${target.username}.`;
        } else {
          target.customTitle = titleText.slice(0, 24);
          if (!Array.isArray(target.unlockedTitles)) target.unlockedTitles = [];
          if (!target.unlockedTitles.includes(target.customTitle)) {
            target.unlockedTitles.push(target.customTitle);
          }
          output = `Set title "${target.customTitle}" for ${target.username}.`;
        }
      }
    } else if (cmd === '/ban' || cmd === '/unban') {
      const targets = resolvePlayers(args[0]);
      if (targets.length !== 1) {
        ok = false;
        output = `Usage: ${cmd} <username|id>`;
      } else if (isOwnerAdminEmail(targets[0].email)) {
        ok = false;
        output = 'Cannot ban the owner admin account.';
      } else {
        targets[0].isBanned = cmd === '/ban';
        if (targets[0].isBanned) {
          db.queue = db.queue.filter((q) => q.playerId !== targets[0].id);
        }
        output = `${targets[0].username} is now ${targets[0].isBanned ? 'Suspended' : 'Active'}.`;
      }
    } else if (cmd === '/announce') {
      const payload = normalized.slice('/announce'.length).trim();
      const [titlePart, ...rest] = payload.split('|');
      const title = (titlePart ?? '').trim();
      const summary = rest.join('|').trim() || title;
      if (!title) {
        ok = false;
        output = 'Usage: /announce <Title> | <Summary>';
      } else {
        const item: DbNewsItem = {
          id: `news-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          category: 'Announcement',
          title: title.slice(0, 120),
          summary: summary.slice(0, 500),
          publishedAt: new Date().toISOString().slice(0, 10),
        };
        db.news.unshift(item);
        pushNotification(null, item.title, item.summary.slice(0, 140), 'home');
        output = `Published announcement "${item.title}".`;
      }
    } else if (cmd === '/clearqueue') {
      const cleared = db.queue.length;
      db.queue = [];
      output = `Cleared ${cleared} player(s) from live matchmaking queue.`;
    } else if (cmd === '/forceverify') {
      const code = (args[0] ?? '').trim().toUpperCase();
      const scoreParts = (args[1] ?? '').split(':');
      const sA = Number(scoreParts[0]);
      const sB = Number(scoreParts[1]);
      const match = db.matches.find((m) => m.matchCode.toUpperCase() === code || m.id === args[0]);
      if (
        !match ||
        !Number.isInteger(sA) ||
        !Number.isInteger(sB) ||
        sA < 0 ||
        sB < 0 ||
        sA === sB ||
        sA > 30 ||
        sB > 30
      ) {
        ok = false;
        output = 'Usage: /forceverify <matchCode> <scoreA>:<scoreB> (e.g. /forceverify MN-1234 13:9)';
      } else if (match.status === 'verified') {
        ok = false;
        output = `Match ${match.matchCode} is already verified.`;
      } else {
        match.teamAScore = sA;
        match.teamBScore = sB;
        applyMatchVerification(match, req.user!.id);
        output = `Force-verified ${match.matchCode} (${sA}:${sB}) and applied ELO + boosters.`;
      }
    } else if (cmd === '/resetstats') {
      const targets = resolvePlayers(args[0]);
      if (targets.length !== 1) {
        ok = false;
        output = 'Usage: /resetstats <username|id>';
      } else {
        const target = targets[0];
        target.elo = 1000;
        target.matchesPlayed = 0;
        target.wins = 0;
        target.kills = 0;
        target.deaths = 0;
        target.recentEloHistory = [1000];
        output = `Reset competitive stats for ${target.username} back to 1000 ELO.`;
      }
    } else {
      ok = false;
      output = `Unknown command "${cmd}". Type /help to see all supported commands.`;
    }

    const logEntry: AdminCommandLog = {
      id: `cmd-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      command: normalized,
      executedBy: req.user!.username,
      ok,
      output,
      createdAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
    db.adminCommandLogs.unshift(logEntry);
    if (db.adminCommandLogs.length > 60) {
      db.adminCommandLogs = db.adminCommandLogs.slice(0, 60);
    }

    if (ok) {
      saveDb();
      broadcastState();
      res.json({ ok: true, output, log: logEntry });
    } else {
      saveDb();
      broadcastState();
      res.status(400).json({ ok: false, error: output, log: logEntry });
    }
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const n = db.notifications.find((item) => item.id === req.params.id);
    if (!n) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    if (n.userId !== null && n.userId !== user.id) {
      res.status(403).json({ error: 'Cannot modify another player notification.' });
      return;
    }
    if (n.userId === null) {
      if (!Array.isArray(n.readBy)) n.readBy = [];
      if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
    } else {
      n.isRead = true;
    }
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    db.notifications.forEach((n) => {
      if (n.userId === null) {
        if (!Array.isArray(n.readBy)) n.readBy = [];
        if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
      } else if (n.userId === user.id) {
        n.isRead = true;
      }
    });
    saveDb();
    broadcastState();
    res.json({ ok: true });
  });

  // AUTO AI MODERATOR ENGINE & STAFF ROUTES
  function pushAiModerationLog(entry: AiModerationLog): void {
    db.aiModerationLogs.unshift(entry);
    if (db.aiModerationLogs.length > 250) {
      db.aiModerationLogs = db.aiModerationLogs.slice(0, 250);
    }
  }

  function applyAutoBanIfEligible(player: DbPlayer, reasonText: string): boolean {
    if (isOwnerAdminEmail(player.email) || isStaffUser(player) || player.id.startsWith('bot-')) {
      return false;
    }
    if (player.isBanned) return false;
    player.isBanned = true;
    db.queue = db.queue.filter((q) => q.playerId !== player.id);
    db.adminAuditLogs.unshift({
      id: `audit-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      actorId: 'ai-moderator',
      actorUsername: 'Auto AI Moderator',
      action: 'ai_auto_ban',
      targetType: 'player',
      targetId: player.id,
      details: `${player.username}: ${reasonText.slice(0, 260)}`,
      createdAt: new Date().toISOString(),
    });
    if (db.adminAuditLogs.length > 200) {
      db.adminAuditLogs = db.adminAuditLogs.slice(0, 200);
    }
    pushNotification(
      player.id,
      'Account Suspended by Auto AI Moderator',
      reasonText.slice(0, 240),
      'home',
      { category: 'system' }
    );
    for (const staff of db.players.filter((p) => !p.isBanned && isStaffUser(p))) {
      pushNotification(
        staff.id,
        `AI Auto-Ban · ${player.username}`,
        reasonText.slice(0, 200),
        'admin',
        { category: 'system' }
      );
    }
    return true;
  }

  function adjustPlayerTrustScore(player: DbPlayer, delta: number): number {
    const cur = typeof player.trustScore === 'number' ? player.trustScore : 100;
    const next = Math.max(0, Math.min(100, Math.round(cur + delta)));
    player.trustScore = next;
    return next;
  }

  async function runAutoChatModeration(
    user: DbPlayer,
    channel: 'lobby' | 'match' | 'dm',
    text: string,
    recentMessages: string[],
    sourceLabel: string
  ): Promise<{ allowed: boolean; error?: string; warning?: string }> {
    if (!isStaffUser(user) && user.aiMutedUntil) {
      const muteUntilMs = Date.parse(user.aiMutedUntil);
      if (Number.isFinite(muteUntilMs) && muteUntilMs > Date.now()) {
        const minsLeft = Math.max(1, Math.ceil((muteUntilMs - Date.now()) / 60_000));
        return {
          allowed: false,
          error: `AI Модератор: Таны чат ${minsLeft} минутын хугацаатай хязгаарлагдсан байна (AI Chat Mute).`,
        };
      }
      user.aiMutedUntil = null;
    }

    if (!db.aiModeratorConfig.enabled || !db.aiModeratorConfig.autoModerateChat) {
      return { allowed: true };
    }
    try {
      const verdict = await moderateChatText({
        text,
        senderUsername: user.username,
        channel,
        recentMessages,
        config: db.aiModeratorConfig,
      });

      if (verdict.decision === 'allow') {
        return { allowed: true };
      }

      user.moderationStrikes = (user.moderationStrikes ?? 0) + 1;
      let autoExecuted = false;

      if (verdict.decision === 'block' || verdict.decision === 'auto_mute') {
        adjustPlayerTrustScore(user, verdict.decision === 'auto_mute' ? -22 : -12);

        const shouldAutoBan =
          db.aiModeratorConfig.autoEnforceActions &&
          !isStaffUser(user) &&
          (user.moderationStrikes >= db.aiModeratorConfig.strikeBanThreshold ||
            (verdict.decision === 'auto_mute' &&
              verdict.confidence >= db.aiModeratorConfig.confidenceThreshold));
        if (shouldAutoBan) {
          autoExecuted = applyAutoBanIfEligible(
            user,
            `${verdict.reasonMn} (${verdict.category}, ${verdict.confidence}%)`
          );
        } else {
          if (
            db.aiModeratorConfig.autoMuteOnRepeat &&
            !isStaffUser(user) &&
            (verdict.decision === 'auto_mute' || user.moderationStrikes >= 2)
          ) {
            const muteMins = Math.max(5, db.aiModeratorConfig.muteDurationMinutes || 30);
            user.aiMutedUntil = new Date(Date.now() + muteMins * 60_000).toISOString();
            pushNotification(
              user.id,
              `AI Chat Mute · ${muteMins} мин`,
              `${verdict.reasonMn} (${muteMins} минут чат хязгаарлагдлаа)`,
              'play',
              { category: 'system' }
            );
          }
          autoExecuted = true; // Message block / mute enforced automatically
        }

        pushAiModerationLog({
          id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          targetType: 'chat',
          targetId: `${channel}:${user.id}`,
          playerId: user.id,
          playerUsername: user.username,
          sourceLabel,
          inputPreview: text.slice(0, 140),
          decision: verdict.decision,
          severity: verdict.severity,
          confidence: verdict.confidence,
          category: verdict.category,
          summaryMn: verdict.reasonMn,
          summaryEn: verdict.reasonEn,
          autoExecuted,
          model: verdict.model,
          status: 'completed',
          createdAt: new Date().toISOString(),
        });

        saveDb();
        broadcastState();

        return {
          allowed: false,
          error: `AI Модератор: ${verdict.reasonMn} (${verdict.reasonEn})`,
        };
      }

      // Decision: warn
      const remainingTrust = adjustPlayerTrustScore(user, -5);
      pushNotification(
        user.id,
        'AI Модератор Анхааруулга',
        `${verdict.reasonMn} (Trust Score: ${remainingTrust}/100)`,
        'play',
        { category: 'system' }
      );
      pushAiModerationLog({
        id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'chat',
        targetId: `${channel}:${user.id}`,
        playerId: user.id,
        playerUsername: user.username,
        sourceLabel,
        inputPreview: text.slice(0, 140),
        decision: 'warn',
        severity: verdict.severity,
        confidence: verdict.confidence,
        category: verdict.category,
        summaryMn: verdict.reasonMn,
        summaryEn: verdict.reasonEn,
        autoExecuted: true,
        model: verdict.model,
        status: 'completed',
        createdAt: new Date().toISOString(),
      });
      saveDb();
      broadcastState();
      return { allowed: true, warning: verdict.reasonMn };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI moderation check failed';
      pushAiModerationLog({
        id: `aimod-err-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'chat',
        targetId: `${channel}:${user.id}`,
        playerId: user.id,
        playerUsername: user.username,
        sourceLabel,
        inputPreview: text.slice(0, 140),
        decision: 'error',
        severity: 'low',
        confidence: 0,
        category: 'api_error',
        summaryMn: errMsg,
        summaryEn: errMsg,
        autoExecuted: false,
        model: 'gemini-4-hydrogen',
        status: 'error',
        errorMessage: errMsg,
        createdAt: new Date().toISOString(),
      });
      saveDb();
      broadcastState();
      return { allowed: true };
    }
  }

  async function runReportAiTriageInternal(rep: DbReport): Promise<AiReportTriageResult> {
    const target = db.players.find((p) => p.id === rep.reportedPlayerId);
    const reporter = db.players.find((p) => p.id === rep.reporterId);
    const linkedMatch = rep.matchCode
      ? db.matches.find((m) => m.matchCode.toLowerCase() === rep.matchCode.toLowerCase()) ?? null
      : null;
    const priorReportsCount = db.reports.filter(
      (r) => r.reportedPlayerId === rep.reportedPlayerId && r.id !== rep.id
    ).length;

    try {
      const triage = await triagePlayerReport({
        report: {
          id: rep.id,
          matchCode: rep.matchCode || 'N/A',
          reason: rep.reason,
          details: rep.details,
          createdAt: rep.createdAt,
        },
        reportedPlayer: {
          username: target?.username ?? 'Unknown',
          elo: target?.elo ?? 1000,
          matchesPlayed: target?.matchesPlayed ?? 0,
          wins: target?.wins ?? 0,
          kills: target?.kills ?? 0,
          deaths: target?.deaths ?? 0,
          isVerifiedPlayer: Boolean(target?.isVerifiedPlayer),
          priorReportsCount,
          moderationStrikes: target?.moderationStrikes ?? 0,
          isBanned: Boolean(target?.isBanned),
        },
        reporterUsername: reporter?.username ?? 'Player',
        matchSummary: linkedMatch
          ? {
              status: linkedMatch.status,
              mapName: linkedMatch.mapName,
              teamAScore: linkedMatch.teamAScore,
              teamBScore: linkedMatch.teamBScore,
              disputeReason: linkedMatch.disputeReason ?? null,
            }
          : null,
        config: db.aiModeratorConfig,
      });

      rep.aiTriage = triage;
      let autoExecuted = false;
      if (
        db.aiModeratorConfig.autoEnforceActions &&
        triage.confidence >= db.aiModeratorConfig.confidenceThreshold &&
        target
      ) {
        if (triage.recommendedAction === 'suspend_player') {
          adjustPlayerTrustScore(target, -35);
          autoExecuted = applyAutoBanIfEligible(target, triage.summaryMn);
          if (autoExecuted) rep.status = 'resolved';
        } else if (triage.recommendedAction === 'dismiss' && triage.riskScore <= 15) {
          rep.status = 'dismissed';
          autoExecuted = true;
        } else if (triage.recommendedAction === 'warn_player') {
          target.moderationStrikes = (target.moderationStrikes ?? 0) + 1;
          adjustPlayerTrustScore(target, -8);
          pushNotification(
            target.id,
            'AI Модератор Сануулга',
            triage.summaryMn,
            'play',
            { category: 'system' }
          );
          autoExecuted = true;
        }
      }

      if (triage.severity === 'high' || triage.severity === 'critical') {
        for (const staff of db.players.filter((p) => !p.isBanned && isStaffUser(p))) {
          pushNotification(
            staff.id,
            `AI Report Alert · ${target?.username ?? rep.matchCode}`,
            `${triage.summaryMn} (Risk: ${triage.riskScore}%, Conf: ${triage.confidence}%)`,
            'admin',
            { category: 'system' }
          );
        }
      }

      pushAiModerationLog({
        id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'report',
        targetId: rep.id,
        playerId: target?.id ?? null,
        playerUsername: target?.username ?? null,
        sourceLabel: `${rep.matchCode || 'General'} · ${rep.reason}`,
        inputPreview: rep.details.slice(0, 140),
        decision: triage.recommendedAction,
        severity: triage.severity,
        confidence: triage.confidence,
        category: rep.reason,
        summaryMn: triage.summaryMn,
        summaryEn: triage.summaryEn,
        autoExecuted,
        model: triage.model,
        status: 'completed',
        createdAt: new Date().toISOString(),
      });

      saveDb();
      broadcastState();
      return triage;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI report triage failed';
      pushAiModerationLog({
        id: `aimod-err-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'report',
        targetId: rep.id,
        playerId: target?.id ?? null,
        playerUsername: target?.username ?? null,
        sourceLabel: `${rep.matchCode || 'General'} · ${rep.reason}`,
        inputPreview: rep.details.slice(0, 140),
        decision: 'error',
        severity: 'low',
        confidence: 0,
        category: 'api_error',
        summaryMn: errMsg,
        summaryEn: errMsg,
        autoExecuted: false,
        model: 'gemini-4-hydrogen',
        status: 'error',
        errorMessage: errMsg,
        createdAt: new Date().toISOString(),
      });
      saveDb();
      broadcastState();
      throw err;
    }
  }

  async function runMatchAiAuditInternal(match: DbMatch): Promise<AiMatchAuditResult> {
    try {
      const audit = await auditMatchDisputeOrProof({
        matchCode: match.matchCode,
        mode: match.mode,
        mapName: match.mapName,
        status: match.status,
        teamAName: match.teamAName,
        teamBName: match.teamBName,
        teamAScore: match.teamAScore,
        teamBScore: match.teamBScore,
        disputeReason: match.disputeReason ?? null,
        proofUrl: match.proofUrl,
        proofImageUrl: match.proofImageUrl ?? null,
        players: match.players.map((p) => ({
          username: p.username,
          teamSide: p.teamSide,
          elo: p.elo,
        })),
        recentChat: (match.chatMessages ?? []).slice(-6).map((m) => `${m.senderUsername}: ${m.text}`),
        config: db.aiModeratorConfig,
      });

      match.aiAnalysis = audit;
      const sev: AiModerationLog['severity'] =
        audit.verdict === 'cancel_match'
          ? 'high'
          : audit.verdict === 'flag_dispute'
          ? 'medium'
          : 'low';

      pushAiModerationLog({
        id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'match',
        targetId: match.id,
        playerId: match.submittedBy ?? match.disputedBy ?? null,
        playerUsername:
          db.players.find((p) => p.id === (match.submittedBy ?? match.disputedBy))?.username ?? null,
        sourceLabel: `${match.matchCode} (${match.mapName ?? 'TBD'})`,
        inputPreview:
          match.disputeReason ||
          `Score ${match.teamAScore ?? '-'}:${match.teamBScore ?? '-'} · ${match.teamAName} vs ${match.teamBName}`,
        decision: audit.verdict,
        severity: sev,
        confidence: audit.confidence,
        category: match.status === 'disputed' ? 'match_dispute' : 'scoreboard_audit',
        summaryMn: audit.summaryMn,
        summaryEn: audit.summaryEn,
        autoExecuted: false,
        model: audit.model,
        status: 'completed',
        createdAt: new Date().toISOString(),
      });

      saveDb();
      broadcastState();
      return audit;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI match audit failed';
      pushAiModerationLog({
        id: `aimod-err-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'match',
        targetId: match.id,
        sourceLabel: `${match.matchCode} (${match.mapName ?? 'TBD'})`,
        inputPreview: match.disputeReason || `${match.teamAName} vs ${match.teamBName}`,
        decision: 'error',
        severity: 'low',
        confidence: 0,
        category: 'api_error',
        summaryMn: errMsg,
        summaryEn: errMsg,
        autoExecuted: false,
        model: 'gemini-4-hydrogen',
        status: 'error',
        errorMessage: errMsg,
        createdAt: new Date().toISOString(),
      });
      saveDb();
      broadcastState();
      throw err;
    }
  }

  app.patch('/api/admin/ai-moderator/config', requireAdmin, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const next = { ...db.aiModeratorConfig };
    if (typeof body.enabled === 'boolean') next.enabled = body.enabled;
    if (typeof body.autoModerateChat === 'boolean') next.autoModerateChat = body.autoModerateChat;
    if (typeof body.autoTriageReports === 'boolean') next.autoTriageReports = body.autoTriageReports;
    if (typeof body.autoInspectDisputes === 'boolean')
      next.autoInspectDisputes = body.autoInspectDisputes;
    if (typeof body.autoEnforceActions === 'boolean')
      next.autoEnforceActions = body.autoEnforceActions;
    if (typeof body.autoMuteOnRepeat === 'boolean') next.autoMuteOnRepeat = body.autoMuteOnRepeat;
    if (body.muteDurationMinutes !== undefined) {
      const m = Number(body.muteDurationMinutes);
      if (Number.isFinite(m) && m >= 5 && m <= 1440) next.muteDurationMinutes = Math.round(m);
    }
    if (body.confidenceThreshold !== undefined) {
      const c = Number(body.confidenceThreshold);
      if (Number.isFinite(c) && c >= 50 && c <= 99) next.confidenceThreshold = Math.round(c);
    }
    if (body.strikeBanThreshold !== undefined) {
      const s = Number(body.strikeBanThreshold);
      if (Number.isFinite(s) && s >= 1 && s <= 10) next.strikeBanThreshold = Math.round(s);
    }
    if (
      body.sensitivity === 'lenient' ||
      body.sensitivity === 'balanced' ||
      body.sensitivity === 'strict'
    ) {
      next.sensitivity = body.sensitivity as AiModeratorSensitivity;
    }
    if (Array.isArray(body.blockedKeywords)) {
      next.blockedKeywords = body.blockedKeywords
        .map((k) => String(k ?? '').trim().slice(0, 48))
        .filter((k) => k.length >= 2)
        .slice(0, 50);
    }
    if (typeof body.customRulesPrompt === 'string') {
      next.customRulesPrompt = body.customRulesPrompt.trim().slice(0, 600);
    }

    db.aiModeratorConfig = next;
    logAdminAudit(
      req.user!,
      'ai_moderator_config_updated',
      'system',
      'ai-moderator',
      `enabled=${next.enabled}, chat=${next.autoModerateChat}, mute=${next.muteDurationMinutes}m, keywords=${next.blockedKeywords.length}, sensitivity=${next.sensitivity}`
    );
    saveDb();
    broadcastState();
    res.json({ config: db.aiModeratorConfig });
  });

  app.post('/api/admin/ai-moderator/scan-text', requireModerator, async (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 600) {
      res.status(400).json({ error: 'Provide sample chat text (1–600 characters) to analyze.' });
      return;
    }
    try {
      const result = await moderateChatText({
        text,
        senderUsername: req.user!.username,
        channel: 'sandbox',
        config: db.aiModeratorConfig,
      });
      pushAiModerationLog({
        id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'sandbox',
        targetId: `sandbox:${req.user!.id}`,
        playerId: req.user!.id,
        playerUsername: req.user!.username,
        sourceLabel: 'Staff Policy Sandbox',
        inputPreview: text.slice(0, 140),
        decision: result.decision,
        severity: result.severity,
        confidence: result.confidence,
        category: result.category,
        summaryMn: result.reasonMn,
        summaryEn: result.reasonEn,
        autoExecuted: false,
        model: result.model,
        status: 'completed',
        reviewedByStaff: true,
        createdAt: new Date().toISOString(),
      });
      saveDb();
      broadcastState();
      res.json({ result });
    } catch (err) {
      const status = err instanceof AiAdvisorError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'AI Moderator test scan failed.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/admin/ai-moderator/analyze-report/:id', requireModerator, async (req: AuthedRequest, res) => {
    const rep = db.reports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    try {
      const triage = await runReportAiTriageInternal(rep);
      res.json({ report: rep, triage });
    } catch (err) {
      const status = err instanceof AiAdvisorError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'AI report triage failed.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/admin/ai-moderator/analyze-match/:id', requireModerator, async (req: AuthedRequest, res) => {
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    try {
      const analysis = await runMatchAiAuditInternal(match);
      res.json({ match, analysis });
    } catch (err) {
      const status = err instanceof AiAdvisorError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'AI match audit failed.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/admin/ai-moderator/run-sweep', requireModerator, async (req: AuthedRequest, res) => {
    const openReps = db.reports.filter((r) => r.status === 'open' && !r.aiTriage).slice(0, 4);
    const pendingDisputedMatches = db.matches
      .filter(
        (m) =>
          (m.status === 'pending_verification' || m.status === 'disputed') &&
          !m.aiAnalysis
      )
      .slice(0, 4);

    if (openReps.length === 0 && pendingDisputedMatches.length === 0) {
      res.json({ scannedReports: 0, scannedMatches: 0 });
      return;
    }

    let scannedReports = 0;
    let scannedMatches = 0;
    try {
      for (const rep of openReps) {
        await runReportAiTriageInternal(rep);
        scannedReports += 1;
      }
      for (const m of pendingDisputedMatches) {
        await runMatchAiAuditInternal(m);
        scannedMatches += 1;
      }
      logAdminAudit(
        req.user!,
        'ai_moderator_sweep',
        'system',
        'ai-moderator',
        `Scanned ${scannedReports} reports and ${scannedMatches} matches`
      );
      saveDb();
      broadcastState();
      res.json({ scannedReports, scannedMatches });
    } catch (err) {
      const status = err instanceof AiAdvisorError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'AI Moderator sweep failed.';
      res.status(status).json({ error: message, scannedReports, scannedMatches });
    }
  });

  app.post('/api/admin/ai-moderator/logs/:id/resolve', requireModerator, (req: AuthedRequest, res) => {
    const log = db.aiModerationLogs.find((l) => l.id === req.params.id);
    if (!log) {
      res.status(404).json({ error: 'AI moderation log entry not found.' });
      return;
    }
    const action = (req.body as Record<string, unknown>).action;
    if (action === 'ban_player' && log.playerId) {
      const target = db.players.find((p) => p.id === log.playerId);
      if (!target) {
        res.status(404).json({ error: 'Target player not found.' });
        return;
      }
      if (isOwnerAdminEmail(target.email) || isStaffUser(target)) {
        res.status(403).json({ error: 'Cannot ban staff or owner admin via AI log action.' });
        return;
      }
      target.isBanned = true;
      db.queue = db.queue.filter((q) => q.playerId !== target.id);
      logAdminAudit(
        req.user!,
        'ai_log_ban_applied',
        'player',
        target.id,
        `${target.username}: ${log.summaryEn}`
      );
    }
    log.reviewedByStaff = true;
    saveDb();
    broadcastState();
    res.json({ log });
  });

  app.post('/api/admin/ai-moderator/analyze-player/:id', requireModerator, async (req: AuthedRequest, res) => {
    const target = db.players.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const reportsAgainst = db.reports
      .filter((r) => r.reportedPlayerId === target.id)
      .slice(0, 8)
      .map((r) => ({
        reason: r.reason,
        details: r.details,
        status: r.status,
        createdAt: r.createdAt,
      }));
    const recentAiLogs = db.aiModerationLogs
      .filter((l) => l.playerId === target.id)
      .slice(0, 10)
      .map((l) => ({
        targetType: l.targetType,
        decision: l.decision,
        category: l.category,
        severity: l.severity,
        inputPreview: l.inputPreview,
        createdAt: l.createdAt,
      }));

    try {
      const audit = await analyzePlayerConduct({
        player: {
          id: target.id,
          username: target.username,
          elo: target.elo,
          matchesPlayed: target.matchesPlayed,
          wins: target.wins,
          kills: target.kills,
          deaths: target.deaths,
          isVerifiedPlayer: Boolean(target.isVerifiedPlayer),
          trustScore: typeof target.trustScore === 'number' ? target.trustScore : 100,
          moderationStrikes: target.moderationStrikes ?? 0,
          isMuted: Boolean(target.aiMutedUntil && Date.parse(target.aiMutedUntil) > Date.now()),
          isBanned: target.isBanned,
          recentEloHistory: target.recentEloHistory ?? [],
        },
        reportsAgainst,
        recentAiLogs,
        config: db.aiModeratorConfig,
      });

      target.aiRiskAudit = audit;
      const sev: AiModerationLog['severity'] =
        audit.riskLevel === 'critical'
          ? 'critical'
          : audit.riskLevel === 'elevated'
          ? 'high'
          : audit.riskLevel === 'watch'
          ? 'medium'
          : 'low';

      pushAiModerationLog({
        id: `aimod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        targetType: 'player_audit',
        targetId: target.id,
        playerId: target.id,
        playerUsername: target.username,
        sourceLabel: `Player Risk Audit · ${target.username}`,
        inputPreview: `ELO ${target.elo} · Matches ${target.matchesPlayed} · Trust ${target.trustScore ?? 100}/100 · Strikes ${target.moderationStrikes ?? 0}`,
        decision: audit.recommendedAction,
        severity: sev,
        confidence: audit.confidence,
        category: `smurf:${audit.smurfRisk}% · tox:${audit.toxicityRisk}%`,
        summaryMn: audit.summaryMn,
        summaryEn: audit.summaryEn,
        autoExecuted: false,
        model: audit.model,
        status: 'completed',
        reviewedByStaff: true,
        createdAt: new Date().toISOString(),
      });

      saveDb();
      broadcastState();
      res.json({ player: sanitizePlayer(target, false, true), audit });
    } catch (err) {
      const status = err instanceof AiAdvisorError ? err.status : 502;
      const message = err instanceof Error ? err.message : 'AI player conduct analysis failed.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/admin/ai-moderator/players/:id/action', requireModerator, (req: AuthedRequest, res) => {
    const target = db.players.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const action = body.action;

    if (action === 'unmute') {
      target.aiMutedUntil = null;
      adjustPlayerTrustScore(target, 5);
      pushNotification(
        target.id,
        'AI Chat Mute Цуцлагдлаа',
        'Модератор таны чатын хязгаарлалтыг цуцаллаа.',
        'play',
        { category: 'system' }
      );
      logAdminAudit(req.user!, 'ai_player_unmuted', 'player', target.id, `${target.username} unmuted`);
    } else if (action === 'mute') {
      if (isOwnerAdminEmail(target.email) || isStaffUser(target)) {
        res.status(403).json({ error: 'Cannot mute staff or owner admin.' });
        return;
      }
      const mins =
        typeof body.durationMinutes === 'number' && Number.isFinite(body.durationMinutes)
          ? Math.max(5, Math.min(1440, Math.round(body.durationMinutes)))
          : db.aiModeratorConfig.muteDurationMinutes || 30;
      target.aiMutedUntil = new Date(Date.now() + mins * 60_000).toISOString();
      adjustPlayerTrustScore(target, -10);
      pushNotification(
        target.id,
        `AI Chat Mute · ${mins} мин`,
        `Модератор таны чатыг ${mins} минутаар хязгаарлалаа.`,
        'play',
        { category: 'system' }
      );
      logAdminAudit(req.user!, 'ai_player_muted', 'player', target.id, `${target.username} muted ${mins}m`);
    } else if (action === 'reset_trust') {
      target.aiMutedUntil = null;
      target.moderationStrikes = 0;
      target.trustScore = 100;
      target.aiRiskAudit = null;
      logAdminAudit(
        req.user!,
        'ai_player_trust_reset',
        'player',
        target.id,
        `${target.username} trust score & strikes reset to 100`
      );
    } else {
      res.status(400).json({ error: 'Invalid AI player action.' });
      return;
    }

    saveDb();
    broadcastState();
    res.json({ player: sanitizePlayer(target, false, true) });
  });


  return app;
}

let cachedExpressAppPromise: Promise<Express> | null = null;

export function getExpressApp(): Promise<Express> {
  if (!cachedExpressAppPromise) {
    cachedExpressAppPromise = createExpressApp();
  }
  return cachedExpressAppPromise;
}

async function startStandaloneServer() {
  const app = await getExpressApp();

  // Create HTTP server & attach WebSocket server on port 3000
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  interface VoicePeerState {
    userId: string;
    username: string;
    avatarUrl: string;
    teamSide: 'A' | 'B' | null;
    muted: boolean;
    deafened: boolean;
    speaking: boolean;
    listenOnly: boolean;
  }

  const voiceRooms = new Map<string, Map<WebSocket, VoicePeerState>>();
  const socketVoiceRoom = new Map<WebSocket, string>();

  const resolveVoiceRoomAccess = (
    userId: string,
    roomId: string
  ): { allowed: boolean; teamSide: 'A' | 'B' | null; error?: string } => {
    const player = db.players.find((p) => p.id === userId);
    if (!player || player.isBanned) {
      return { allowed: false, teamSide: null, error: 'Account unavailable for voice chat.' };
    }
    const staff = isStaffUser(player);

    if (roomId.startsWith('lobby:')) {
      const lobbyId = roomId.slice('lobby:'.length);
      const lobby = db.lobbies.find((l) => l.id === lobbyId && l.status !== 'started');
      if (!lobby) {
        return { allowed: false, teamSide: null, error: 'Lobby is no longer active.' };
      }
      const inLobby = lobby.slots.some((s) => s.playerId === userId);
      if (!inLobby && !staff) {
        return { allowed: false, teamSide: null, error: 'Join the lobby to use its voice channel.' };
      }
      return { allowed: true, teamSide: null };
    }

    if (roomId.startsWith('match:')) {
      const parts = roomId.split(':');
      const matchId = parts[1];
      const scope = parts[2] ?? 'all';
      const match = db.matches.find((m) => m.id === matchId);
      if (!match || match.status === 'cancelled' || match.status === 'verified') {
        return { allowed: false, teamSide: null, error: 'Match voice room is closed.' };
      }
      const slot = match.players.find((p) => p.playerId === userId) ?? null;
      if (!slot && !staff) {
        return { allowed: false, teamSide: null, error: 'Only match participants can join this voice channel.' };
      }
      if (scope === 'teamA') {
        if (slot?.teamSide !== 'A' && !staff) {
          return { allowed: false, teamSide: null, error: 'Restricted to Team A members.' };
        }
        return { allowed: true, teamSide: 'A' };
      }
      if (scope === 'teamB') {
        if (slot?.teamSide !== 'B' && !staff) {
          return { allowed: false, teamSide: null, error: 'Restricted to Team B members.' };
        }
        return { allowed: true, teamSide: 'B' };
      }
      return { allowed: true, teamSide: slot?.teamSide ?? null };
    }

    return { allowed: false, teamSide: null, error: 'Invalid voice channel ID.' };
  };

  const broadcastVoicePeers = (roomId: string) => {
    const room = voiceRooms.get(roomId);
    if (!room) return;
    // Deduplicate by userId in case user has multiple tabs open
    const byUser = new Map<string, VoicePeerState>();
    for (const peer of room.values()) {
      byUser.set(peer.userId, peer);
    }
    const payload = JSON.stringify({
      type: 'voice:peers',
      roomId,
      peers: Array.from(byUser.values()),
    });
    for (const sock of room.keys()) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(payload);
      }
    }
  };

  const leaveVoiceRoom = (ws: WebSocket) => {
    const roomId = socketVoiceRoom.get(ws);
    if (!roomId) return;
    socketVoiceRoom.delete(ws);
    const room = voiceRooms.get(roomId);
    if (!room) return;
    const leaving = room.get(ws);
    room.delete(ws);
    if (room.size === 0) {
      voiceRooms.delete(roomId);
      return;
    }
    if (leaving) {
      const leftMsg = JSON.stringify({
        type: 'voice:peer-left',
        roomId,
        userId: leaving.userId,
      });
      for (const sock of room.keys()) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(leftMsg);
        }
      }
    }
    broadcastVoicePeers(roomId);
  };

  wss.on('connection', (ws) => {
    wsClients.add(ws);
    ws.send(JSON.stringify({ type: 'state:sync', state: buildPublicState(null) }));
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          token?: string;
          roomId?: string;
          muted?: boolean;
          deafened?: boolean;
          speaking?: boolean;
          listenOnly?: boolean;
          targetUserId?: string;
          signalType?: 'offer' | 'answer' | 'ice';
          payload?: unknown;
        };

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const userId = verifySessionToken(msg.token);
          if (userId) {
            wsUserMap.set(ws, userId);
            if (!onlineSocketsByUser.has(userId)) {
              onlineSocketsByUser.set(userId, new Set());
            }
            onlineSocketsByUser.get(userId)!.add(ws);
            const player = db.players.find((p) => p.id === userId);
            if (player) player.lastSeenAt = new Date().toISOString();
            broadcastState();
          }
          return;
        }

        const userId = wsUserMap.get(ws);
        if (!userId) return;

        if (msg.type === 'voice:join' && typeof msg.roomId === 'string') {
          const roomId = msg.roomId.trim().slice(0, 120);
          const access = resolveVoiceRoomAccess(userId, roomId);
          if (!access.allowed) {
            ws.send(
              JSON.stringify({
                type: 'voice:error',
                roomId,
                error: access.error ?? 'Unable to join voice channel.',
              })
            );
            return;
          }

          const player = db.players.find((p) => p.id === userId);
          if (!player) return;

          const prevRoomId = socketVoiceRoom.get(ws);
          if (prevRoomId && prevRoomId !== roomId) {
            leaveVoiceRoom(ws);
          }

          if (!voiceRooms.has(roomId)) {
            voiceRooms.set(roomId, new Map());
          }
          const room = voiceRooms.get(roomId)!;
          room.set(ws, {
            userId: player.id,
            username: player.username,
            avatarUrl: player.avatarUrl,
            teamSide: access.teamSide,
            muted: Boolean(msg.muted),
            deafened: Boolean(msg.deafened),
            speaking: false,
            listenOnly: Boolean(msg.listenOnly),
          });
          socketVoiceRoom.set(ws, roomId);
          broadcastVoicePeers(roomId);
          return;
        }

        if (msg.type === 'voice:leave') {
          leaveVoiceRoom(ws);
          return;
        }

        if (msg.type === 'voice:state' && typeof msg.roomId === 'string') {
          const activeRoomId = socketVoiceRoom.get(ws);
          if (!activeRoomId || activeRoomId !== msg.roomId) return;
          const room = voiceRooms.get(activeRoomId);
          const existing = room?.get(ws);
          if (!room || !existing) return;
          if (typeof msg.muted === 'boolean') existing.muted = msg.muted;
          if (typeof msg.deafened === 'boolean') existing.deafened = msg.deafened;
          if (typeof msg.speaking === 'boolean') existing.speaking = msg.speaking;
          if (typeof msg.listenOnly === 'boolean') existing.listenOnly = msg.listenOnly;
          broadcastVoicePeers(activeRoomId);
          return;
        }

        if (
          msg.type === 'voice:signal' &&
          typeof msg.roomId === 'string' &&
          typeof msg.targetUserId === 'string' &&
          (msg.signalType === 'offer' || msg.signalType === 'answer' || msg.signalType === 'ice')
        ) {
          const activeRoomId = socketVoiceRoom.get(ws);
          if (!activeRoomId || activeRoomId !== msg.roomId) return;
          const room = voiceRooms.get(activeRoomId);
          if (!room) return;
          const out = JSON.stringify({
            type: 'voice:signal',
            roomId: activeRoomId,
            fromUserId: userId,
            signalType: msg.signalType,
            payload: msg.payload,
          });
          for (const [peerSocket, peer] of room.entries()) {
            if (peer.userId === msg.targetUserId && peerSocket.readyState === WebSocket.OPEN) {
              peerSocket.send(out);
            }
          }
        }
      } catch {
        // Ignore invalid WS messages
      }
    });
    ws.on('close', () => {
      leaveVoiceRoom(ws);
      wsClients.delete(ws);
      const userId = wsUserMap.get(ws);
      if (userId) {
        wsUserMap.delete(ws);
        const set = onlineSocketsByUser.get(userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) onlineSocketsByUser.delete(userId);
        }
        const player = db.players.find((p) => p.id === userId);
        if (player) player.lastSeenAt = new Date().toISOString();
        broadcastState();
      }
    });
  });

  if (process.env.NODE_ENV !== 'production' && !IS_VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Re-arm any active draft turn timers from persisted matches
  for (const m of db.matches) {
    if (m.status === 'draft') {
      if (typeof m.draftTurnEndsAt !== 'number' || m.draftTurnEndsAt <= Date.now()) {
        enforceDraftTurnTimeout(m.id, m.draftPickIndex ?? (m.draftHistory?.length ?? 0));
      } else {
        scheduleDraftTurnTimer(m);
      }
    }
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Standoff2 Faceit server listening on port ${PORT}`);
  });
}

if (!IS_VERCEL) {
  startStandaloneServer().catch((err) => {
    console.error('Failed to start Standoff2 Faceit server:', err);
    process.exit(1);
  });
}
