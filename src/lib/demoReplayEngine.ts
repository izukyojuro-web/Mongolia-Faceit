import { CompetitiveMatch, MatchPlayerSlot, StandoffMapName } from '../types/platform';

export interface Vec2 {
  x: number; // 0..100 normalized radar coordinate
  y: number; // 0..100 normalized radar coordinate
}

export interface MapCalloutZone {
  id: string;
  label: string;
  x: number;
  y: number;
  kind?: 'site' | 'spawn' | 'lane';
}

export interface MapRadarBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface MapRadarLayout {
  mapName: StandoffMapName;
  calloutFocus: string;
  ctSpawn: Vec2;
  tSpawn: Vec2;
  siteA: Vec2;
  siteB: Vec2;
  midPoint: Vec2;
  lanes: Vec2[][]; // walkable tactical lane polylines
  blocks: MapRadarBlock[]; // structural buildings / cover blocks
  callouts: MapCalloutZone[];
}

export const MAP_RADAR_LAYOUTS: Record<StandoffMapName, MapRadarLayout> = {
  Sandstone: {
    mapName: 'Sandstone',
    calloutFocus: 'Mid & Palace Control',
    ctSpawn: { x: 50, y: 14 },
    tSpawn: { x: 50, y: 88 },
    siteA: { x: 22, y: 27 },
    siteB: { x: 79, y: 28 },
    midPoint: { x: 50, y: 50 },
    lanes: [
      [{ x: 50, y: 88 }, { x: 28, y: 78 }, { x: 16, y: 54 }, { x: 22, y: 27 }, { x: 38, y: 18 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 50, y: 68 }, { x: 50, y: 50 }, { x: 50, y: 30 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 74, y: 78 }, { x: 84, y: 54 }, { x: 79, y: 28 }, { x: 64, y: 18 }, { x: 50, y: 14 }],
      [{ x: 22, y: 27 }, { x: 36, y: 42 }, { x: 50, y: 50 }, { x: 66, y: 42 }, { x: 79, y: 28 }],
    ],
    blocks: [
      { x: 27, y: 40, w: 14, h: 20 },
      { x: 59, y: 40, w: 14, h: 20 },
      { x: 33, y: 22, w: 10, h: 11 },
      { x: 57, y: 22, w: 10, h: 11 },
      { x: 36, y: 66, w: 9, h: 12 },
      { x: 55, y: 66, w: 9, h: 12 },
    ],
    callouts: [
      { id: 'a-site', label: 'A SITE', x: 22, y: 27, kind: 'site' },
      { id: 'b-site', label: 'B SITE', x: 79, y: 28, kind: 'site' },
      { id: 'ct', label: 'CT SPAWN', x: 50, y: 12, kind: 'spawn' },
      { id: 't', label: 'T SPAWN', x: 50, y: 90, kind: 'spawn' },
      { id: 'mid', label: 'MID', x: 50, y: 50, kind: 'lane' },
      { id: 'palace', label: 'PALACE', x: 15, y: 55, kind: 'lane' },
      { id: 'apts', label: 'APTS', x: 85, y: 55, kind: 'lane' },
      { id: 'short-a', label: 'SHORT A', x: 36, y: 41, kind: 'lane' },
    ],
  },
  Province: {
    mapName: 'Province',
    calloutFocus: 'Long A & Tunnel Splits',
    ctSpawn: { x: 54, y: 14 },
    tSpawn: { x: 46, y: 88 },
    siteA: { x: 20, y: 31 },
    siteB: { x: 78, y: 26 },
    midPoint: { x: 49, y: 49 },
    lanes: [
      [{ x: 46, y: 88 }, { x: 20, y: 74 }, { x: 15, y: 48 }, { x: 20, y: 31 }, { x: 38, y: 17 }, { x: 54, y: 14 }],
      [{ x: 46, y: 88 }, { x: 48, y: 67 }, { x: 49, y: 49 }, { x: 52, y: 29 }, { x: 54, y: 14 }],
      [{ x: 46, y: 88 }, { x: 74, y: 76 }, { x: 82, y: 52 }, { x: 78, y: 26 }, { x: 64, y: 16 }, { x: 54, y: 14 }],
      [{ x: 20, y: 31 }, { x: 35, y: 46 }, { x: 49, y: 49 }, { x: 66, y: 44 }, { x: 78, y: 26 }],
    ],
    blocks: [
      { x: 25, y: 38, w: 15, h: 22 },
      { x: 58, y: 37, w: 15, h: 19 },
      { x: 30, y: 65, w: 11, h: 13 },
      { x: 58, y: 64, w: 12, h: 14 },
      { x: 38, y: 20, w: 9, h: 10 },
    ],
    callouts: [
      { id: 'a-site', label: 'A SITE', x: 20, y: 31, kind: 'site' },
      { id: 'b-site', label: 'B SITE', x: 78, y: 26, kind: 'site' },
      { id: 'ct', label: 'CT', x: 54, y: 12, kind: 'spawn' },
      { id: 't', label: 'T BASE', x: 46, y: 90, kind: 'spawn' },
      { id: 'long-a', label: 'LONG A', x: 14, y: 56, kind: 'lane' },
      { id: 'tunnel', label: 'TUNNEL', x: 83, y: 54, kind: 'lane' },
      { id: 'arch', label: 'ARCH MID', x: 49, y: 49, kind: 'lane' },
    ],
  },
  Rust: {
    mapName: 'Rust',
    calloutFocus: 'Catwalk & Container Crossfires',
    ctSpawn: { x: 48, y: 14 },
    tSpawn: { x: 52, y: 88 },
    siteA: { x: 23, y: 28 },
    siteB: { x: 77, y: 31 },
    midPoint: { x: 50, y: 51 },
    lanes: [
      [{ x: 52, y: 88 }, { x: 25, y: 76 }, { x: 18, y: 51 }, { x: 23, y: 28 }, { x: 36, y: 16 }, { x: 48, y: 14 }],
      [{ x: 52, y: 88 }, { x: 50, y: 66 }, { x: 50, y: 51 }, { x: 48, y: 31 }, { x: 48, y: 14 }],
      [{ x: 52, y: 88 }, { x: 77, y: 74 }, { x: 83, y: 50 }, { x: 77, y: 31 }, { x: 64, y: 18 }, { x: 48, y: 14 }],
      [{ x: 23, y: 28 }, { x: 39, y: 39 }, { x: 50, y: 51 }, { x: 65, y: 42 }, { x: 77, y: 31 }],
    ],
    blocks: [
      { x: 28, y: 42, w: 13, h: 18 },
      { x: 58, y: 42, w: 14, h: 18 },
      { x: 34, y: 22, w: 9, h: 11 },
      { x: 57, y: 21, w: 9, h: 10 },
      { x: 35, y: 67, w: 10, h: 11 },
    ],
    callouts: [
      { id: 'a-site', label: 'A SITE', x: 23, y: 28, kind: 'site' },
      { id: 'b-site', label: 'B SITE', x: 77, y: 31, kind: 'site' },
      { id: 'ct', label: 'CT SPAWN', x: 48, y: 12, kind: 'spawn' },
      { id: 't', label: 'T SPAWN', x: 52, y: 90, kind: 'spawn' },
      { id: 'cat', label: 'CATWALK', x: 36, y: 39, kind: 'lane' },
      { id: 'crates', label: 'CONTAINERS', x: 83, y: 52, kind: 'lane' },
      { id: 'mid', label: 'MID WAREHOUSE', x: 50, y: 51, kind: 'lane' },
    ],
  },
  'Zone 9': {
    mapName: 'Zone 9',
    calloutFocus: 'Reactor & Storage Executes',
    ctSpawn: { x: 50, y: 13 },
    tSpawn: { x: 50, y: 89 },
    siteA: { x: 21, y: 29 },
    siteB: { x: 78, y: 27 },
    midPoint: { x: 50, y: 48 },
    lanes: [
      [{ x: 50, y: 89 }, { x: 24, y: 78 }, { x: 17, y: 53 }, { x: 21, y: 29 }, { x: 35, y: 17 }, { x: 50, y: 13 }],
      [{ x: 50, y: 89 }, { x: 50, y: 67 }, { x: 50, y: 48 }, { x: 50, y: 29 }, { x: 50, y: 13 }],
      [{ x: 50, y: 89 }, { x: 75, y: 77 }, { x: 83, y: 54 }, { x: 78, y: 27 }, { x: 64, y: 17 }, { x: 50, y: 13 }],
      [{ x: 21, y: 29 }, { x: 37, y: 43 }, { x: 50, y: 48 }, { x: 64, y: 43 }, { x: 78, y: 27 }],
    ],
    blocks: [
      { x: 26, y: 40, w: 14, h: 19 },
      { x: 60, y: 39, w: 14, h: 20 },
      { x: 33, y: 21, w: 10, h: 10 },
      { x: 57, y: 21, w: 10, h: 10 },
      { x: 34, y: 66, w: 10, h: 12 },
      { x: 56, y: 66, w: 10, h: 12 },
    ],
    callouts: [
      { id: 'a-site', label: 'A REACTOR', x: 21, y: 29, kind: 'site' },
      { id: 'b-site', label: 'B STORAGE', x: 78, y: 27, kind: 'site' },
      { id: 'ct', label: 'CT SPAWN', x: 50, y: 11, kind: 'spawn' },
      { id: 't', label: 'T SPAWN', x: 50, y: 91, kind: 'spawn' },
      { id: 'pipes', label: 'PIPES', x: 16, y: 54, kind: 'lane' },
      { id: 'vent', label: 'VENT MID', x: 50, y: 48, kind: 'lane' },
      { id: 'hangar', label: 'HANGAR', x: 84, y: 54, kind: 'lane' },
    ],
  },
  Breeze: {
    mapName: 'Breeze',
    calloutFocus: 'B Main & Courtyard Rotations',
    ctSpawn: { x: 50, y: 14 },
    tSpawn: { x: 50, y: 88 },
    siteA: { x: 21, y: 26 },
    siteB: { x: 79, y: 29 },
    midPoint: { x: 50, y: 50 },
    lanes: [
      [{ x: 50, y: 88 }, { x: 23, y: 76 }, { x: 16, y: 50 }, { x: 21, y: 26 }, { x: 37, y: 17 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 50, y: 66 }, { x: 50, y: 50 }, { x: 50, y: 31 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 76, y: 76 }, { x: 84, y: 52 }, { x: 79, y: 29 }, { x: 63, y: 18 }, { x: 50, y: 14 }],
      [{ x: 21, y: 26 }, { x: 36, y: 44 }, { x: 50, y: 50 }, { x: 65, y: 45 }, { x: 79, y: 29 }],
    ],
    blocks: [
      { x: 26, y: 38, w: 14, h: 21 },
      { x: 60, y: 39, w: 14, h: 20 },
      { x: 33, y: 21, w: 10, h: 10 },
      { x: 57, y: 22, w: 10, h: 10 },
      { x: 36, y: 67, w: 9, h: 12 },
    ],
    callouts: [
      { id: 'a-site', label: 'A SITE', x: 21, y: 26, kind: 'site' },
      { id: 'b-site', label: 'B SITE', x: 79, y: 29, kind: 'site' },
      { id: 'ct', label: 'CT GARDEN', x: 50, y: 12, kind: 'spawn' },
      { id: 't', label: 'T COURTYARD', x: 50, y: 90, kind: 'spawn' },
      { id: 'b-main', label: 'B MAIN', x: 84, y: 53, kind: 'lane' },
      { id: 'mid', label: 'CANAL MID', x: 50, y: 50, kind: 'lane' },
    ],
  },
  Dune: {
    mapName: 'Dune',
    calloutFocus: 'Temple & Mid Window Trades',
    ctSpawn: { x: 52, y: 14 },
    tSpawn: { x: 48, y: 88 },
    siteA: { x: 22, y: 28 },
    siteB: { x: 78, y: 26 },
    midPoint: { x: 50, y: 49 },
    lanes: [
      [{ x: 48, y: 88 }, { x: 24, y: 76 }, { x: 17, y: 52 }, { x: 22, y: 28 }, { x: 38, y: 17 }, { x: 52, y: 14 }],
      [{ x: 48, y: 88 }, { x: 50, y: 66 }, { x: 50, y: 49 }, { x: 51, y: 30 }, { x: 52, y: 14 }],
      [{ x: 48, y: 88 }, { x: 75, y: 75 }, { x: 83, y: 52 }, { x: 78, y: 26 }, { x: 64, y: 17 }, { x: 52, y: 14 }],
      [{ x: 22, y: 28 }, { x: 37, y: 41 }, { x: 50, y: 49 }, { x: 64, y: 40 }, { x: 78, y: 26 }],
    ],
    blocks: [
      { x: 26, y: 40, w: 14, h: 19 },
      { x: 59, y: 40, w: 14, h: 19 },
      { x: 33, y: 21, w: 10, h: 10 },
      { x: 58, y: 21, w: 10, h: 10 },
      { x: 55, y: 65, w: 10, h: 12 },
    ],
    callouts: [
      { id: 'a-site', label: 'A TEMPLE', x: 22, y: 28, kind: 'site' },
      { id: 'b-site', label: 'B RUINS', x: 78, y: 26, kind: 'site' },
      { id: 'ct', label: 'CT SPAWN', x: 52, y: 12, kind: 'spawn' },
      { id: 't', label: 'T SPAWN', x: 48, y: 90, kind: 'spawn' },
      { id: 'window', label: 'WINDOW', x: 50, y: 49, kind: 'lane' },
      { id: 'palms', label: 'A LONG', x: 16, y: 53, kind: 'lane' },
    ],
  },
  Hanami: {
    mapName: 'Hanami',
    calloutFocus: 'Bridge & Shrine Retakes',
    ctSpawn: { x: 50, y: 14 },
    tSpawn: { x: 50, y: 88 },
    siteA: { x: 21, y: 29 },
    siteB: { x: 79, y: 29 },
    midPoint: { x: 50, y: 50 },
    lanes: [
      [{ x: 50, y: 88 }, { x: 24, y: 76 }, { x: 16, y: 52 }, { x: 21, y: 29 }, { x: 37, y: 17 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 50, y: 66 }, { x: 50, y: 50 }, { x: 50, y: 31 }, { x: 50, y: 14 }],
      [{ x: 50, y: 88 }, { x: 76, y: 76 }, { x: 84, y: 52 }, { x: 79, y: 29 }, { x: 63, y: 17 }, { x: 50, y: 14 }],
      [{ x: 21, y: 29 }, { x: 36, y: 44 }, { x: 50, y: 50 }, { x: 64, y: 44 }, { x: 79, y: 29 }],
    ],
    blocks: [
      { x: 26, y: 40, w: 14, h: 19 },
      { x: 60, y: 40, w: 14, h: 19 },
      { x: 33, y: 22, w: 10, h: 10 },
      { x: 57, y: 22, w: 10, h: 10 },
      { x: 35, y: 66, w: 9, h: 12 },
      { x: 56, y: 66, w: 9, h: 12 },
    ],
    callouts: [
      { id: 'a-site', label: 'A SHRINE', x: 21, y: 29, kind: 'site' },
      { id: 'b-site', label: 'B PAGODA', x: 79, y: 29, kind: 'site' },
      { id: 'ct', label: 'CT GATE', x: 50, y: 12, kind: 'spawn' },
      { id: 't', label: 'T GARDEN', x: 50, y: 90, kind: 'spawn' },
      { id: 'bridge', label: 'BRIDGE MID', x: 50, y: 50, kind: 'lane' },
      { id: 'sakura', label: 'SAKURA', x: 84, y: 53, kind: 'lane' },
    ],
  },
};

export interface PlayerKeyframe {
  t: number; // seconds from round start
  x: number;
  y: number;
  angle: number; // degrees
}

export interface DemoUtilityEvent {
  id: string;
  type: 'smoke' | 'flash' | 'molly';
  throwerId: string;
  throwerName: string;
  side: 'CT' | 'T';
  x: number;
  y: number;
  startT: number;
  endT: number;
  callout: string;
}

export interface DemoKillEvent {
  id: string;
  t: number;
  killerId: string;
  killerName: string;
  killerSide: 'CT' | 'T';
  killerPos: Vec2;
  victimId: string;
  victimName: string;
  victimSide: 'CT' | 'T';
  victimPos: Vec2;
  weapon: string;
  headshot: boolean;
  callout: string;
}

export interface DemoRoundPlayerState {
  playerId: string;
  username: string;
  teamSide: 'A' | 'B';
  roleSide: 'CT' | 'T';
  weapon: string;
  armor: number;
  money: number;
  hasBomb: boolean;
  deathAt: number | null;
  deathPos: Vec2 | null;
  keyframes: PlayerKeyframe[];
}

export type RoundWinReason = 'elimination' | 'bomb_exploded' | 'bomb_defused';

export interface DemoRoundData {
  roundNumber: number;
  durationSec: number;
  winnerTeamSide: 'A' | 'B';
  winnerRoleSide: 'CT' | 'T';
  winReason: RoundWinReason;
  scoreAAfter: number;
  scoreBAfter: number;
  bombPlantedAt: number | null;
  bombSite: 'A' | 'B' | null;
  bombPos: Vec2 | null;
  bombResolvedAt: number | null;
  strategyLabel: string;
  players: DemoRoundPlayerState[];
  kills: DemoKillEvent[];
  utilities: DemoUtilityEvent[];
}

export interface MatchDemoTimeline {
  matchId: string;
  matchCode: string;
  mapName: StandoffMapName;
  teamAName: string;
  teamBName: string;
  finalScoreA: number;
  finalScoreB: number;
  rounds: DemoRoundData[];
}

export interface DemoBookmark {
  id: string;
  matchId: string;
  roundNumber: number;
  timeSec: number;
  note: string;
  createdAt: string;
}

// Featured official showcase matches so the Demo VOD tab is always rich even before matches finish
export const FEATURED_DEMO_MATCHES: CompetitiveMatch[] = [
  {
    id: 'demo-featured-sandstone',
    matchCode: 'MF-VOD01',
    mode: 'competitive_5v5',
    status: 'verified',
    mapName: 'Sandstone',
    bannedMaps: ['Province', 'Rust', 'Zone 9', 'Breeze', 'Dune', 'Hanami'],
    roomCode: 'VOD-SAND-01',
    roomPassword: '****',
    serverRegion: 'Ulaanbaatar #1',
    hostPlayerId: 'vod-host-1',
    teamAName: 'IHC Steppe',
    teamBName: 'The MongolZ Academy',
    teamAScore: 13,
    teamBScore: 10,
    proofUrl: '',
    submittedBy: 'vod-host-1',
    verifiedBy: 'system',
    createdAt: '2026-12-11T19:30:00Z',
    players: [
      { playerId: 'vod-a1', username: 'bLitz_MN', avatarUrl: '', elo: 2420, teamSide: 'A', kills: 24, deaths: 15, assists: 5, eloDelta: 25 },
      { playerId: 'vod-a2', username: 'Techno4K', avatarUrl: '', elo: 2380, teamSide: 'A', kills: 21, deaths: 16, assists: 6, eloDelta: 24 },
      { playerId: 'vod-a3', username: 'Senzu_UB', avatarUrl: '', elo: 2310, teamSide: 'A', kills: 19, deaths: 17, assists: 4, eloDelta: 22 },
      { playerId: 'vod-a4', username: 'Mzinho', avatarUrl: '', elo: 2240, teamSide: 'A', kills: 17, deaths: 16, assists: 8, eloDelta: 21 },
      { playerId: 'vod-a5', username: '910_Khan', avatarUrl: '', elo: 2295, teamSide: 'A', kills: 16, deaths: 14, assists: 3, eloDelta: 22 },
      { playerId: 'vod-b1', username: 'Kabal_SO2', avatarUrl: '', elo: 2350, teamSide: 'B', kills: 22, deaths: 18, assists: 4, eloDelta: -21 },
      { playerId: 'vod-b2', username: 'Temuulen', avatarUrl: '', elo: 2260, teamSide: 'B', kills: 18, deaths: 19, assists: 5, eloDelta: -22 },
      { playerId: 'vod-b3', username: 'Tuguldur', avatarUrl: '', elo: 2210, teamSide: 'B', kills: 15, deaths: 19, assists: 7, eloDelta: -23 },
      { playerId: 'vod-b4', username: 'Anar_GG', avatarUrl: '', elo: 2190, teamSide: 'B', kills: 14, deaths: 20, assists: 6, eloDelta: -23 },
      { playerId: 'vod-b5', username: 'Naranbaatar', avatarUrl: '', elo: 2165, teamSide: 'B', kills: 11, deaths: 21, assists: 5, eloDelta: -24 },
    ],
  },
  {
    id: 'demo-featured-province',
    matchCode: 'MF-VOD02',
    mode: 'tournament_5v5',
    status: 'verified',
    mapName: 'Province',
    bannedMaps: ['Sandstone', 'Rust', 'Zone 9', 'Breeze', 'Dune', 'Hanami'],
    roomCode: 'VOD-PROV-02',
    roomPassword: '****',
    serverRegion: 'Ulaanbaatar #2',
    hostPlayerId: 'vod-host-2',
    teamAName: 'Altai Wolves',
    teamBName: 'Gobi Raiders',
    teamAScore: 11,
    teamBScore: 13,
    proofUrl: '',
    submittedBy: 'vod-host-2',
    verifiedBy: 'system',
    createdAt: '2026-12-10T20:15:00Z',
    players: [
      { playerId: 'vp-a1', username: 'Batzorig', avatarUrl: '', elo: 2140, teamSide: 'A', kills: 20, deaths: 19, assists: 5, eloDelta: -19 },
      { playerId: 'vp-a2', username: 'Chingis_Aw', avatarUrl: '', elo: 2190, teamSide: 'A', kills: 19, deaths: 18, assists: 4, eloDelta: -20 },
      { playerId: 'vp-a3', username: 'Sukhbat', avatarUrl: '', elo: 2080, teamSide: 'A', kills: 16, deaths: 20, assists: 6, eloDelta: -21 },
      { playerId: 'vp-a4', username: 'Enkhjin', avatarUrl: '', elo: 2040, teamSide: 'A', kills: 14, deaths: 20, assists: 3, eloDelta: -22 },
      { playerId: 'vp-a5', username: 'Ochir', avatarUrl: '', elo: 1995, teamSide: 'A', kills: 13, deaths: 21, assists: 7, eloDelta: -22 },
      { playerId: 'vp-b1', username: 'Munkh_X', avatarUrl: '', elo: 2210, teamSide: 'B', kills: 25, deaths: 15, assists: 4, eloDelta: 25 },
      { playerId: 'vp-b2', username: 'Ganzorig', avatarUrl: '', elo: 2130, teamSide: 'B', kills: 21, deaths: 16, assists: 6, eloDelta: 23 },
      { playerId: 'vp-b3', username: 'Erdene_99', avatarUrl: '', elo: 2090, teamSide: 'B', kills: 18, deaths: 17, assists: 5, eloDelta: 22 },
      { playerId: 'vp-b4', username: 'Bilguun', avatarUrl: '', elo: 2060, teamSide: 'B', kills: 17, deaths: 17, assists: 7, eloDelta: 21 },
      { playerId: 'vp-b5', username: 'Tuvshin', avatarUrl: '', elo: 2010, teamSide: 'B', kills: 17, deaths: 17, assists: 4, eloDelta: 21 },
    ],
  },
];

function createSeededRng(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function angleDeg(from: Vec2, to: Vec2): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

function jitter(pt: Vec2, rand: () => number, amount = 3.2): Vec2 {
  return {
    x: Math.max(6, Math.min(94, pt.x + (rand() - 0.5) * 2 * amount)),
    y: Math.max(6, Math.min(94, pt.y + (rand() - 0.5) * 2 * amount)),
  };
}

function getNearestCallout(layout: MapRadarLayout, pos: Vec2): string {
  let best = layout.callouts[0]?.label ?? 'MID';
  let bestDist = Infinity;
  for (const c of layout.callouts) {
    const d = (c.x - pos.x) ** 2 + (c.y - pos.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = c.label;
    }
  }
  return best;
}

const WEAPONS_T = ['AKR', 'AKR-12', 'M110', 'MP7', 'G22', 'FABM'];
const WEAPONS_CT = ['M4A1', 'M4', 'AWM', 'FAMAS', 'USP', 'P90'];
const PISTOLS_T = ['G22', 'Tec-9', 'Deagle'];
const PISTOLS_CT = ['USP', 'P350', 'Deagle'];

export function buildMatchDemoTimeline(match: CompetitiveMatch): MatchDemoTimeline {
  const mapName: StandoffMapName =
    match.mapName && MAP_RADAR_LAYOUTS[match.mapName] ? match.mapName : 'Sandstone';
  const layout = MAP_RADAR_LAYOUTS[mapName];

  const rawA = typeof match.teamAScore === 'number' && match.teamAScore >= 0 ? match.teamAScore : 13;
  const rawB = typeof match.teamBScore === 'number' && match.teamBScore >= 0 ? match.teamBScore : 9;
  const totalRounds = Math.max(1, Math.min(30, rawA + rawB || 16));
  const finalScoreA = rawA + rawB > 0 ? rawA : 10;
  const finalScoreB = rawA + rawB > 0 ? rawB : 6;

  const rosterA: MatchPlayerSlot[] = match.players.filter((p) => p.teamSide === 'A');
  const rosterB: MatchPlayerSlot[] = match.players.filter((p) => p.teamSide === 'B');
  if (rosterA.length === 0) {
    rosterA.push({
      playerId: 'fallback-a1',
      username: `${match.teamAName} #1`,
      avatarUrl: '',
      elo: 1500,
      teamSide: 'A',
      kills: 12,
      deaths: 10,
      assists: 3,
      eloDelta: 0,
    });
  }
  if (rosterB.length === 0) {
    rosterB.push({
      playerId: 'fallback-b1',
      username: `${match.teamBName} #1`,
      avatarUrl: '',
      elo: 1500,
      teamSide: 'B',
      kills: 10,
      deaths: 12,
      assists: 2,
      eloDelta: 0,
    });
  }

  const rng = createSeededRng(`${match.id}:${match.matchCode}:${mapName}:${finalScoreA}:${finalScoreB}`);

  // Build exact ordered sequence of round winners matching finalScoreA and finalScoreB
  const winnerSequence: ('A' | 'B')[] = [];
  for (let i = 0; i < finalScoreA; i += 1) winnerSequence.push('A');
  for (let i = 0; i < finalScoreB; i += 1) winnerSequence.push('B');
  // Deterministic Fisher-Yates shuffle while keeping final round won by overall match winner
  for (let i = winnerSequence.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [winnerSequence[i], winnerSequence[j]] = [winnerSequence[j], winnerSequence[i]];
  }
  const matchWinner: 'A' | 'B' = finalScoreA >= finalScoreB ? 'A' : 'B';
  if (winnerSequence[winnerSequence.length - 1] !== matchWinner) {
    const swapIdx = winnerSequence.findIndex((s) => s === matchWinner);
    if (swapIdx >= 0) {
      [winnerSequence[swapIdx], winnerSequence[winnerSequence.length - 1]] = [
        winnerSequence[winnerSequence.length - 1],
        winnerSequence[swapIdx],
      ];
    }
  }

  const halfPoint = totalRounds <= 12 ? Math.ceil(totalRounds / 2) : 12;
  let scoreA = 0;
  let scoreB = 0;
  const rounds: DemoRoundData[] = [];

  for (let rIdx = 0; rIdx < winnerSequence.length; rIdx += 1) {
    const roundNumber = rIdx + 1;
    const winnerTeamSide = winnerSequence[rIdx];
    if (winnerTeamSide === 'A') scoreA += 1;
    else scoreB += 1;

    const swapped = roundNumber > halfPoint;
    // First half: Team A is T (or CT), let's make Team A start CT and Team B start T, swapping at halftime
    const teamARole: 'CT' | 'T' = swapped ? 'T' : 'CT';
    const teamBRole: 'CT' | 'T' = swapped ? 'CT' : 'T';
    const winnerRoleSide: 'CT' | 'T' = winnerTeamSide === 'A' ? teamARole : teamBRole;
    const isPistolRound = roundNumber === 1 || roundNumber === halfPoint + 1;

    const targetSite: 'A' | 'B' = rng() < 0.54 ? 'A' : 'B';
    const sitePos = targetSite === 'A' ? layout.siteA : layout.siteB;
    const plantHappened = rng() < 0.62;
    const plantTime = plantHappened ? Math.round(18 + rng() * 14) : null;
    let winReason: RoundWinReason = 'elimination';
    let durationSec = Math.round(28 + rng() * 16);
    let bombResolvedAt: number | null = null;

    if (plantTime !== null) {
      if (winnerRoleSide === 'T' && rng() < 0.58) {
        winReason = 'bomb_exploded';
        bombResolvedAt = plantTime + 22;
        durationSec = bombResolvedAt;
      } else if (winnerRoleSide === 'CT' && rng() < 0.64) {
        winReason = 'bomb_defused';
        bombResolvedAt = plantTime + Math.round(14 + rng() * 6);
        durationSec = bombResolvedAt;
      } else {
        durationSec = Math.max(plantTime + 8, durationSec);
      }
    }

    const strategyListA = [
      `A-Site Execute + Mid Split`,
      `Default Pick -> Late ${targetSite} Hit`,
      `Fast ${targetSite} Rush`,
    ];
    const strategyListB = [
      `${targetSite}-Site Retake Setup`,
      `Mid Aggression -> ${targetSite} Pinch`,
      `2-1-2 Crossfire Hold`,
    ];
    const strategyLabel =
      winnerRoleSide === 'T'
        ? strategyListA[Math.floor(rng() * strategyListA.length)]
        : strategyListB[Math.floor(rng() * strategyListB.length)];

    // Assign lanes & keyframes per player
    const allSlots = [
      ...rosterA.map((s) => ({ slot: s, teamSide: 'A' as const, roleSide: teamARole })),
      ...rosterB.map((s) => ({ slot: s, teamSide: 'B' as const, roleSide: teamBRole })),
    ];

    const bombCarrierPool = allSlots.filter((p) => p.roleSide === 'T');
    const bombCarrierId =
      bombCarrierPool[Math.floor(rng() * bombCarrierPool.length)]?.slot.playerId ?? '';

    const playersState: DemoRoundPlayerState[] = allSlots.map((entry, pIdx) => {
      const isT = entry.roleSide === 'T';
      const spawn = isT ? layout.tSpawn : layout.ctSpawn;
      const laneIdx =
        targetSite === 'A'
          ? rng() < 0.65
            ? 0
            : rng() < 0.5
            ? 1
            : 3
          : rng() < 0.65
          ? 2
          : rng() < 0.5
          ? 1
          : 3;
      const lane = layout.lanes[laneIdx] ?? layout.lanes[0];
      const ordered = isT ? lane : [...lane].reverse();
      const p0 = jitter(spawn, rng, 4.2);
      const p1 = jitter(ordered[1] ?? layout.midPoint, rng, 3.8);
      const p2 = jitter(ordered[2] ?? sitePos, rng, 4.2);
      const p3 = jitter(plantTime !== null ? sitePos : ordered[3] ?? sitePos, rng, 4.5);
      const p4 = jitter(sitePos, rng, 5.0);

      const t1 = 6 + rng() * 3;
      const t2 = 13 + rng() * 4;
      const t3 = plantTime ?? Math.min(durationSec - 4, 23 + rng() * 5);
      const t4 = durationSec;

      const keyframes: PlayerKeyframe[] = [
        { t: 0, x: p0.x, y: p0.y, angle: angleDeg(p0, p1) },
        { t: t1, x: p1.x, y: p1.y, angle: angleDeg(p1, p2) },
        { t: t2, x: p2.x, y: p2.y, angle: angleDeg(p2, p3) },
        { t: t3, x: p3.x, y: p3.y, angle: angleDeg(p3, p4) },
        { t: t4, x: p4.x, y: p4.y, angle: angleDeg(p3, p4) },
      ];

      const weaponPool = isPistolRound
        ? isT
          ? PISTOLS_T
          : PISTOLS_CT
        : isT
        ? WEAPONS_T
        : WEAPONS_CT;

      return {
        playerId: entry.slot.playerId,
        username: entry.slot.username,
        teamSide: entry.teamSide,
        roleSide: entry.roleSide,
        weapon: weaponPool[(pIdx + roundNumber) % weaponPool.length],
        armor: isPistolRound ? 0 : 100,
        money: isPistolRound ? 800 : Math.round((2400 + rng() * 3200) / 50) * 50,
        hasBomb: entry.slot.playerId === bombCarrierId,
        deathAt: null,
        deathPos: null,
        keyframes,
      };
    });

    // Utilities thrown early-to-mid round
    const utilities: DemoUtilityEvent[] = [];
    const utilCount = Math.min(4, Math.max(2, Math.floor(allSlots.length / 2)));
    for (let u = 0; u < utilCount; u += 1) {
      const thrower = playersState[(u * 2 + roundNumber) % playersState.length];
      const uTime = Math.round(5 + u * 3 + rng() * 4);
      const targetPt = jitter(u % 2 === 0 ? sitePos : layout.midPoint, rng, 6);
      const uType: DemoUtilityEvent['type'] = u % 3 === 0 ? 'smoke' : u % 3 === 1 ? 'flash' : 'molly';
      utilities.push({
        id: `util-${roundNumber}-${u}`,
        type: uType,
        throwerId: thrower.playerId,
        throwerName: thrower.username,
        side: thrower.roleSide,
        x: targetPt.x,
        y: targetPt.y,
        startT: uTime,
        endT: uType === 'smoke' ? uTime + 11 : uType === 'molly' ? uTime + 6 : uTime + 2,
        callout: getNearestCallout(layout, targetPt),
      });
    }

    // Generate kills consistent with round winner
    const losers = playersState.filter((p) => p.teamSide !== winnerTeamSide);
    const winners = playersState.filter((p) => p.teamSide === winnerTeamSide);
    const kills: DemoKillEvent[] = [];

    const losersToDie =
      winReason === 'elimination'
        ? losers.length
        : Math.max(1, losers.length - (rng() < 0.5 ? 1 : 0));
    const winnersToDie = Math.min(
      winners.length - 1,
      Math.max(0, Math.floor(rng() * Math.max(1, winners.length - 1)))
    );

    const eventsToSchedule: Array<{ victim: DemoRoundPlayerState; killerPool: DemoRoundPlayerState[]; t: number }> = [];
    for (let i = 0; i < losersToDie; i += 1) {
      eventsToSchedule.push({
        victim: losers[i],
        killerPool: winners,
        t: Math.min(durationSec - 1, Math.round(8 + (i / Math.max(1, losersToDie)) * (durationSec - 11) + rng() * 2)),
      });
    }
    for (let i = 0; i < winnersToDie; i += 1) {
      eventsToSchedule.push({
        victim: winners[winners.length - 1 - i],
        killerPool: losers,
        t: Math.min(durationSec - 3, Math.round(10 + rng() * Math.max(6, durationSec - 15))),
      });
    }
    eventsToSchedule.sort((a, b) => a.t - b.t);

    for (let k = 0; k < eventsToSchedule.length; k += 1) {
      const ev = eventsToSchedule[k];
      const aliveKillers = ev.killerPool.filter((kp) => kp.deathAt === null || kp.deathAt > ev.t);
      const killer =
        aliveKillers[Math.floor(rng() * aliveKillers.length)] ?? ev.killerPool[0];
      const vPos = interpolatePlayerPosition(ev.victim, ev.t);
      const kPos = interpolatePlayerPosition(killer, ev.t);
      ev.victim.deathAt = ev.t;
      ev.victim.deathPos = { x: vPos.x, y: vPos.y };

      kills.push({
        id: `kill-${roundNumber}-${k}`,
        t: ev.t,
        killerId: killer.playerId,
        killerName: killer.username,
        killerSide: killer.roleSide,
        killerPos: { x: kPos.x, y: kPos.y },
        victimId: ev.victim.playerId,
        victimName: ev.victim.username,
        victimSide: ev.victim.roleSide,
        victimPos: { x: vPos.x, y: vPos.y },
        weapon: killer.weapon,
        headshot: rng() < 0.48,
        callout: getNearestCallout(layout, vPos),
      });
    }

    rounds.push({
      roundNumber,
      durationSec,
      winnerTeamSide,
      winnerRoleSide,
      winReason,
      scoreAAfter: scoreA,
      scoreBAfter: scoreB,
      bombPlantedAt: plantTime,
      bombSite: plantTime !== null ? targetSite : null,
      bombPos: plantTime !== null ? { ...sitePos } : null,
      bombResolvedAt,
      strategyLabel,
      players: playersState,
      kills,
      utilities,
    });
  }

  return {
    matchId: match.id,
    matchCode: match.matchCode,
    mapName,
    teamAName: match.teamAName,
    teamBName: match.teamBName,
    finalScoreA,
    finalScoreB,
    rounds,
  };
}

export function interpolatePlayerPosition(
  player: DemoRoundPlayerState,
  timeSec: number
): { x: number; y: number; angle: number; alive: boolean } {
  const alive = player.deathAt === null || timeSec < player.deathAt;
  const effectiveT = player.deathAt !== null ? Math.min(timeSec, player.deathAt) : timeSec;

  const frames = player.keyframes;
  if (frames.length === 0) return { x: 50, y: 50, angle: 0, alive };
  if (effectiveT <= frames[0].t) {
    return { x: frames[0].x, y: frames[0].y, angle: frames[0].angle, alive };
  }
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (effectiveT >= a.t && effectiveT <= b.t) {
      const span = Math.max(0.001, b.t - a.t);
      const ratio = (effectiveT - a.t) / span;
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
        angle: b.angle,
        alive,
      };
    }
  }
  const last = frames[frames.length - 1];
  return { x: last.x, y: last.y, angle: last.angle, alive };
}
