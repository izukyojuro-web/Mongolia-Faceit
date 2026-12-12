import React, { useMemo } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Crosshair,
  Crown,
  Flame,
  Layers,
  Megaphone,
  Radio,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { ASSETS } from '../data/gameAssets';
import { computeLevelInfo } from '../data/esportsCatalog';
import { usePlatform } from '../context/PlatformContext';
import { UI_TEXT } from '../i18n/translations';
import { MatchMode, getRankTier, getWinRate, isPlayerVip } from '../types/platform';
import { AvatarDisplay, SafeImage } from '../components/AvatarDisplay';
import { RankBadge } from '../components/RankBadge';

function getNextDivisionTarget(elo: number): {
  currentMin: number;
  nextTarget: number | null;
  nextName: string | null;
} {
  if (elo < 1150) return { currentMin: 800, nextTarget: 1150, nextName: 'Gold' };
  if (elo < 1400) return { currentMin: 1150, nextTarget: 1400, nextName: 'Platinum' };
  if (elo < 1650) return { currentMin: 1400, nextTarget: 1650, nextName: 'Diamond' };
  if (elo < 1900) return { currentMin: 1650, nextTarget: 1900, nextName: 'Master' };
  if (elo < 2200) return { currentMin: 1900, nextTarget: 2200, nextName: 'Mongol Challenger' };
  return { currentMin: 2200, nextTarget: null, nextName: null };
}

interface ModeShowcaseCard {
  id: string;
  titleTop: string;
  titleBottom: string;
  factionLabel: string;
  sideTag: 'CT' | 'T';
  imageUrl: string;
  roomCount: number;
  activePlayersCount: number;
  onSelect: () => void;
}

export const HomePage: React.FC = () => {
  const {
    language,
    currentUser,
    currentLobby,
    currentQueueEntry,
    activeMatch,
    players,
    matches,
    tournaments,
    seasons,
    news,
    lobbies,
    queue,
    standoffAccounts,
    onlinePlayerIds,
    loadingInitial,
    setActivePage,
    openPlayWithMode,
    openPlayerProfile,
  } = usePlatform();

  const t = UI_TEXT[language];
  const isMn = language === 'mn';

  const activeStatuses = useMemo(
    () =>
      new Set([
        'draft',
        'veto',
        'ready',
        'scheduled',
        'in_progress',
        'pending_verification',
        'disputed',
      ]),
    []
  );

  const openLobbiesCount = useMemo(
    () => lobbies.filter((l) => l.status !== 'started').length,
    [lobbies]
  );

  const liveMatchesCount = useMemo(
    () => matches.filter((m) => activeStatuses.has(m.status)).length,
    [matches, activeStatuses]
  );

  const verifiedMatchesCount = useMemo(
    () => matches.filter((m) => m.status === 'verified').length,
    [matches]
  );

  const activeTournamentsCount = useMemo(
    () => tournaments.filter((tr) => tr.status === 'open' || tr.status === 'live').length,
    [tournaments]
  );

  const spotlightTournaments = useMemo(
    () =>
      [...tournaments]
        .sort((a, b) => {
          const rank = (s: string) => (s === 'live' ? 0 : s === 'open' ? 1 : 2);
          return rank(a.status) - rank(b.status);
        })
        .slice(0, 2),
    [tournaments]
  );

  const topLeaderboard = useMemo(
    () =>
      [...players]
        .filter((p) => !p.isBanned)
        .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
        .slice(0, 5),
    [players]
  );

  const activeSeason = useMemo(
    () => seasons.find((s) => s.status === 'active') ?? seasons[0] ?? null,
    [seasons]
  );

  const myLinkedSo2 = useMemo(
    () =>
      currentUser
        ? standoffAccounts.find((sa) => sa.userId === currentUser.id) ?? null
        : null,
    [currentUser, standoffAccounts]
  );

  const modeStats = useMemo(() => {
    const countForMode = (modeList: MatchMode[]) => {
      const modeSet = new Set(modeList);
      const waitingLobbies = lobbies.filter((l) => l.status !== 'started' && modeSet.has(l.mode));
      const ongoingMatches = matches.filter(
        (m) => activeStatuses.has(m.status) && modeSet.has(m.mode)
      );
      const queued = queue.filter((q) => modeSet.has(q.mode));

      const playerIds = new Set<string>();
      waitingLobbies.forEach((l) => l.slots.forEach((s) => playerIds.add(s.playerId)));
      ongoingMatches.forEach((m) => m.players.forEach((p) => playerIds.add(p.playerId)));
      queued.forEach((q) => playerIds.add(q.playerId));

      return {
        rooms: waitingLobbies.length + ongoingMatches.length,
        players: playerIds.size,
      };
    };

    const comp = countForMode(['competitive_5v5', 'solo', 'team']);
    const allies = countForMode(['allies_2v2']);
    const duels = countForMode(['duels_1v1']);

    const openOrLiveTournaments = tournaments.filter(
      (tr) => tr.status === 'open' || tr.status === 'live'
    );
    const tourneyParticipantCount = openOrLiveTournaments.reduce(
      (acc, tr) => acc + tr.registeredTeamIds.length + (tr.soloPlayerIds?.length ?? 0),
      0
    );

    return {
      comp,
      allies,
      duels,
      tournament: {
        rooms: openOrLiveTournaments.length,
        players: tourneyParticipantCount,
      },
    };
  }, [lobbies, matches, queue, tournaments, activeStatuses]);

  const modeCards: ModeShowcaseCard[] = [
    {
      id: 'competitive_5v5',
      titleTop: '5X5',
      titleBottom: isMn ? 'ӨРСӨЛДӨӨНТ' : 'COMPETITIVE',
      factionLabel: 'Counter-Terrorist',
      sideTag: 'CT',
      imageUrl: ASSETS.charCompetitiveCt,
      roomCount: modeStats.comp.rooms,
      activePlayersCount: modeStats.comp.players,
      onSelect: () => openPlayWithMode('competitive_5v5'),
    },
    {
      id: 'allies_2v2',
      titleTop: '2X2',
      titleBottom: isMn ? 'ХОС ТОГЛОЛТ' : 'ALLIES',
      factionLabel: 'Counter-Terrorist',
      sideTag: 'CT',
      imageUrl: ASSETS.charAlliesCt,
      roomCount: modeStats.allies.rooms,
      activePlayersCount: modeStats.allies.players,
      onSelect: () => openPlayWithMode('allies_2v2'),
    },
    {
      id: 'duels_1v1',
      titleTop: '1X1',
      titleBottom: isMn ? 'ДУЭЛЬ' : 'DUELS',
      factionLabel: 'Terrorist',
      sideTag: 'T',
      imageUrl: ASSETS.charDuelsT,
      roomCount: modeStats.duels.rooms,
      activePlayersCount: modeStats.duels.players,
      onSelect: () => openPlayWithMode('duels_1v1'),
    },
    {
      id: 'tournament',
      titleTop: isMn ? 'ТЭМЦЭЭН' : 'TOURNAMENT',
      titleBottom: '',
      factionLabel: 'Terrorist',
      sideTag: 'T',
      imageUrl: ASSETS.charTournamentT,
      roomCount: modeStats.tournament.rooms,
      activePlayersCount: modeStats.tournament.players,
      onSelect: () => setActivePage('tournaments'),
    },
  ];

  const nextDiv = currentUser ? getNextDivisionTarget(currentUser.elo) : null;
  const divPct =
    currentUser && nextDiv?.nextTarget
      ? Math.max(
          6,
          Math.min(
            100,
            Math.round(
              ((currentUser.elo - nextDiv.currentMin) /
                Math.max(1, nextDiv.nextTarget - nextDiv.currentMin)) *
                100
            )
          )
        )
      : 100;

  const levelInfo = currentUser ? computeLevelInfo(currentUser.xp ?? 0) : null;
  const displayedSo2Uid = myLinkedSo2?.gameUid || currentUser?.standoffId || '';

  return (
    <div className="space-y-5">
      {/* 0. Active Session Shortcut (Live Match / Ready Check Lobby / Queue) */}
      {(activeMatch || currentLobby || currentQueueEntry) && (
        <section className="surface-panel p-4 border-[#ff5500]/55 bg-gradient-to-r from-[#ff5500]/12 via-[#131316] to-[#131316] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#ff5500]/20 border border-[#ff5500]/45 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-[#ff5500]" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ff5500]">
                {activeMatch
                  ? isMn
                    ? 'ИДЭВХТЭЙ ТОГЛОЛТ ЯВАГДАЖ БАЙНА'
                    : 'ACTIVE MATCH IN PROGRESS'
                  : currentLobby
                  ? currentLobby.status === 'ready_check'
                    ? isMn
                      ? 'БЭЛЭН ЭСЭХЭЭ БАТАЛГААЖУУЛНА УУ'
                      : 'READY CHECK ACTIVE'
                    : isMn
                    ? 'ТА ЛОББИ ДУНД БАЙНА'
                    : 'YOU ARE IN A LOBBY'
                  : isMn
                  ? 'ТОГЛОЛТ ХАЙЖ БАЙНА'
                  : 'MATCHMAKING QUEUE ACTIVE'}
              </div>
              <div className="font-display text-base font-bold text-white truncate">
                {activeMatch
                  ? `${activeMatch.matchCode} · ${activeMatch.teamAName} vs ${activeMatch.teamBName}`
                  : currentLobby
                  ? `${currentLobby.name} (${currentLobby.slots.length}/${currentLobby.maxPlayers})`
                  : `${currentQueueEntry?.mode.replace('_', ' ').toUpperCase()} · ${currentQueueEntry?.region}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('play')}
            className="cta-primary px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <span>{isMn ? 'Арена руу орох' : 'Return to Arena'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* 1. Community Discord & Competitive Matchmaking Banners */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <a
          href="https://discord.gg/rnUc5jSzQf"
          target="_blank"
          rel="noopener noreferrer"
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#5865F2] via-[#5e6cf4] to-[#7480ff] border border-[#8f99ff]/40 p-5 sm:p-6 flex items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 shadow-[0_20px_42px_-24px_rgba(88,101,242,0.8)]"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(255,255,255,0.16),transparent_55%)] pointer-events-none"
          />
          <div className="relative z-10 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/85 mb-1">
              {isMn ? 'АЛБАН ЁСНЫ НИЙГЭМЛЭГ' : 'OFFICIAL COMMUNITY'}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-[1.06]">
              {isMn ? 'DISCORD НИЙГЭМЛЭГТ НЭГДЭХ' : 'JOIN US ON DISCORD'}
            </h2>
            <p className="text-xs sm:text-sm text-white/90 font-medium mt-1.5 flex items-center gap-1.5">
              <span>
                {isMn
                  ? 'Мэдээ, тоглолт, тусламж ба шагналууд'
                  : 'News, matches, support and giveaways'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" />
            </p>
          </div>

          <div className="relative z-10 w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border border-white/20 backdrop-blur-sm flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
            <svg
              viewBox="0 0 127.14 96.36"
              aria-hidden="true"
              className="w-8 h-8 sm:w-9 sm:h-9 fill-white"
            >
              <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z" />
            </svg>
          </div>
        </a>

        <button
          type="button"
          onClick={() => openPlayWithMode('competitive_5v5')}
          className="group relative overflow-hidden rounded-2xl bg-[#131316] border border-[#26262b] hover:border-[#FF5500]/75 p-5 sm:p-6 flex items-center justify-between gap-4 text-left transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_18px_38px_-24px_rgba(255,85,0,0.4)]"
        >
          <div
            aria-hidden="true"
            className="top-accent-line absolute top-0 inset-x-0 h-[1px] opacity-60 group-hover:opacity-100 transition-opacity"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 86% 50%, rgba(255, 85, 0, 0.2) 0%, rgba(19, 19, 22, 0) 60%)',
            }}
          />
          <div className="relative z-10 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF5500] mb-1">
              {isMn ? 'ӨРСӨЛДӨӨНТ АРЕНА' : 'RANKED ARENA'}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white leading-[1.06]">
              {isMn ? 'ШУУД ТОГЛОЛТ БА ЛОББИ' : 'COMPETITIVE MATCHMAKING'}
            </h2>
            <p className="text-xs sm:text-sm text-[#94a3b8] font-medium mt-1.5 flex items-center gap-1.5">
              <span>
                {isMn
                  ? '5v5, 2v2, 1v1 дараалал ба custom өрөө'
                  : '5v5, 2v2 & 1v1 ELO queue and custom rooms'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#FF5500] transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" />
            </p>
          </div>

          <div className="relative z-10 w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-[#0b0b0d] border border-[#26262b] group-hover:border-[#FF5500]/65 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
            <Swords className="w-8 h-8 text-[#FF5500]" />
          </div>
        </button>
      </section>

      {/* 2. Real Platform Telemetry Ribbon */}
      {loadingInitial ? (
        <section className="rounded-2xl bg-[#131316] border border-[#26262b] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#222228]">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[92px] p-4 sm:p-5 flex flex-col justify-between">
              <div className="h-3 w-24 rounded bg-[#1f1f26]" />
              <div className="h-7 w-16 rounded bg-[#1f1f26]" />
            </div>
          ))}
        </section>
      ) : (
        <section className="surface-panel overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-[#222228]">
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5 hover:bg-[#17171b] transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94a3b8]">
                {isMn ? 'Бүртгэлтэй тоглогчид' : 'Players'}
              </span>
              <span className="w-7 h-7 rounded-lg bg-[#FF5500]/10 border border-[#FF5500]/25 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 text-[#FF5500]" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#FF5500] leading-none">
                {players.length}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#60d480] font-semibold">
                {onlinePlayerIds.length} {isMn ? 'онлайн' : 'online'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5 hover:bg-[#17171b] transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94a3b8]">
                {isMn ? 'Нээлттэй лобби' : 'Lobbies & Queue'}
              </span>
              <span className="w-7 h-7 rounded-lg bg-[#FF5500]/10 border border-[#FF5500]/25 flex items-center justify-center shrink-0">
                <Radio className="w-3.5 h-3.5 text-[#FF5500]" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#FF5500] leading-none">
                {openLobbiesCount}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                {queue.length} {isMn ? 'дараалалд' : 'in queue'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5 hover:bg-[#17171b] transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94a3b8]">
                {isMn ? 'Шууд тоглолт' : 'Live Matches'}
              </span>
              <span className="w-7 h-7 rounded-lg bg-[#FF5500]/10 border border-[#FF5500]/25 flex items-center justify-center shrink-0">
                <Crosshair className="w-3.5 h-3.5 text-[#FF5500]" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-white leading-none">
                {liveMatchesCount}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                {verifiedMatchesCount} {isMn ? 'баталгаажсан' : 'verified'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2.5 hover:bg-[#17171b] transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94a3b8]">
                {isMn ? 'Тэмцээн' : 'Tournaments'}
              </span>
              <span className="w-7 h-7 rounded-lg bg-[#ffcc00]/10 border border-[#ffcc00]/25 flex items-center justify-center shrink-0">
                <Trophy className="w-3.5 h-3.5 text-[#ffcc00]" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-white leading-none">
                {activeTournamentsCount}
              </span>
              <span className="text-[11px] font-mono-tabular text-[#FF5500] font-semibold truncate">
                {activeSeason ? `S${activeSeason.seasonNumber}` : 'Season 1'}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 3. Competitive Game Mode Cards */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {modeCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onSelect}
              className="group relative aspect-[3/4] min-h-[240px] sm:min-h-[320px] w-full rounded-2xl overflow-hidden bg-[#131316] border border-[#26262b] hover:border-[#FF5500]/80 transition-all duration-200 text-left cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-20px_rgba(255,85,0,0.65)]"
            >
              <SafeImage
                src={card.imageUrl}
                alt={`${card.titleTop} ${card.titleBottom} - ${card.factionLabel}`}
                fallbackLabel={`${card.titleTop} ${card.titleBottom}`}
                className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.05]"
              />

              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-[#09090b]/92 via-[#09090b]/12 to-[#09090b]/88"
              />
              <div
                aria-hidden="true"
                className="top-accent-line absolute top-0 inset-x-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              />

              <div className="relative z-10 h-full p-3.5 sm:p-4 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-tight text-white leading-[0.98]">
                      <span className="block">{card.titleTop}</span>
                      {card.titleBottom && <span className="block">{card.titleBottom}</span>}
                    </h4>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/55 border border-white/10 text-[11px] font-mono-tabular font-bold text-[#e2e8f0] shrink-0">
                      <Layers className="w-3 h-3 text-[#FF5500]" />
                      <span>{card.roomCount}</span>
                    </span>
                  </div>

                  <div className="text-xs font-medium">
                    <span
                      className={`font-mono-tabular font-semibold ${
                        card.activePlayersCount > 0 ? 'text-[#60d480]' : 'text-[#cbd5e1]'
                      }`}
                    >
                      {card.activePlayersCount}{' '}
                      {card.id === 'tournament'
                        ? isMn
                          ? 'бүртгэлтэй'
                          : 'entered'
                        : isMn
                        ? 'тоглож байна'
                        : 'in game'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[11px] font-bold uppercase tracking-wider text-white/80 group-hover:text-[#FF5500] transition-colors">
                  <span>
                    {card.id === 'tournament'
                      ? isMn
                        ? 'Хүснэгт харах'
                        : 'Open Brackets'
                      : isMn
                      ? 'Тоглолт эхлүүлэх'
                      : 'Enter Mode'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4. Player Profile / Sign-In Showcase */}
      <section>
        <div className="surface-panel relative overflow-hidden flex flex-col justify-between">
          <div className="top-accent-line relative z-20 h-[2px] w-full" aria-hidden="true" />
          <SafeImage
            src={ASSETS.heroArena}
            alt="MONGOL FACEIT Standoff 2 competitive arena"
            fallbackLabel="MONGOL FACEIT ARENA"
            className="absolute inset-0 w-full h-full object-cover opacity-28 scale-[1.01]"
          />
          <div className="arena-grid-bg absolute inset-0 opacity-35 pointer-events-none" aria-hidden="true" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#0d0d10]/92 to-[#0d0d10]/60 pointer-events-none" />

          {currentUser ? (
            <div className="relative z-10 p-6 sm:p-7 flex flex-col justify-between h-full gap-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <AvatarDisplay
                    src={currentUser.avatarUrl}
                    alt={currentUser.username}
                    size="lg"
                    frameId={currentUser.equippedFrameId}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF5500] mb-0.5">
                      <span>
                        {isMn ? 'ДИВИЗ' : 'DIVISION'} · {getRankTier(currentUser.elo)}
                      </span>
                      {activeSeason && (
                        <>
                          <span className="text-[#52525b]">·</span>
                          <span className="text-[#cbd5e1]">{activeSeason.name}</span>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-white truncate tracking-tight">
                        {currentUser.username}
                      </h2>
                      {isPlayerVip(currentUser) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ffcc00]/12 border border-[#ffcc00]/30 text-[10px] font-bold text-[#ffcc00]">
                          <Crown className="w-3 h-3" />
                          {currentUser.isPremium ? 'PRO' : 'VIP'}
                        </span>
                      )}
                      {currentUser.customTitle && (
                        <span className="text-xs font-mono-tabular font-bold text-[#FF5500]">
                          [{currentUser.customTitle}]
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#cbd5e1] font-mono-tabular mt-1">
                      {displayedSo2Uid ? (
                        <span className="text-[#f8fafc]">SO2 UID: {displayedSo2Uid}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActivePage('profile')}
                          className="text-[#FF5500] hover:underline font-sans font-semibold cursor-pointer"
                        >
                          {isMn ? '+ Standoff 2 UID холбох' : '+ Link Standoff 2 UID'}
                        </button>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Lv.{levelInfo?.level ?? 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{currentUser.region}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#ffcc00] font-semibold">
                        {(currentUser.coins ?? 0).toLocaleString()} FP
                      </span>
                    </div>
                  </div>
                </div>

                <div className="surface-sunken px-4 py-3 flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0">
                  <RankBadge elo={currentUser.elo} size="md" />
                  <div className="text-right">
                    <div className="font-display text-3xl sm:text-4xl font-bold font-mono-tabular text-[#FF5500] leading-none">
                      {currentUser.elo}
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.16em] text-[#94a3b8] mt-1">
                      {isMn ? 'ELO ЧАНСАА' : 'ELO RATING'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between text-xs gap-3">
                  <span className="text-[#e2e8f0] font-medium">
                    {nextDiv?.nextTarget
                      ? `${nextDiv.nextTarget - currentUser.elo} ELO → ${nextDiv.nextName}`
                      : isMn
                      ? 'Монголын дээд зэрэглэл (Challenger)'
                      : 'Top Division Reached'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-white whitespace-nowrap">
                    {getWinRate(currentUser.wins, currentUser.matchesPlayed)}% WR ·{' '}
                    {currentUser.matchesPlayed} {isMn ? 'тоглолт' : 'matches'}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#FF5500] to-[#ff8533] shadow-[0_0_12px_rgba(255,85,0,0.65)] transition-all duration-300"
                    style={{ width: `${divPct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openPlayWithMode('competitive_5v5')}
                    className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white font-display text-sm font-bold tracking-wide cursor-pointer whitespace-nowrap"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span>{t.playNow}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('tournaments')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-[#f1f1f1] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trophy className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{t.navTournaments}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('profile')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-[#f1f1f1] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{isMn ? 'Профайл' : 'Profile'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(currentUser.doubleEloMatches ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular font-semibold text-[#60d480]">
                    <Zap className="w-3.5 h-3.5" />
                    {currentUser.doubleEloMatches}x 2x ELO {isMn ? 'идэвхтэй' : 'ready'}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="relative z-10 p-6 sm:p-7 flex flex-col justify-between h-full gap-5">
              <div className="max-w-2xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FF5500] mb-1.5">
                  {t.heroKicker}
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white leading-[1.08] text-balance">
                  MONGOL FACEIT · Standoff 2
                </h1>
                <p className="text-sm text-[#cbd5e1] leading-relaxed mt-2.5 max-w-xl">
                  {t.heroDesc}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActivePage('login')}
                  className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white font-display text-sm font-bold tracking-wide cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-4 h-4" />
                  <span>{isMn ? 'Google-ээр нэвтрэх' : 'Sign In with Google'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePage('rankings')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-[#f1f1f1] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{t.viewLeaderboard}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. Live News & Announcements + Top 5 Mongolia Ladder */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* Announcements Feed */}
          <div className="surface-panel overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#FF5500]" />
                <h3 className="font-display text-base font-bold text-[#f8fafc]">
                  {isMn ? 'Платформын мэдээ ба зарлал' : 'Arena News & Announcements'}
                </h3>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                {news.length} {isMn ? 'мэдээ' : 'posts'}
              </span>
            </div>

            {news.length === 0 ? (
              <div className="p-6 text-xs text-[#94a3b8]">
                {isMn
                  ? 'Одоогоор нийтэлсэн зарлал алга. Шинэ тэмцээн болон шинэчлэлтүүд энд харагдана.'
                  : 'No announcements published yet. Upcoming tournament updates and patch notes appear here.'}
              </div>
            ) : (
              <div className="divide-y divide-[#202026]">
                {news.slice(0, 4).map((item) => (
                  <article key={item.id} className="p-4 sm:px-5 hover:bg-[#17171c] transition-colors space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#ff5500]/12 border border-[#ff5500]/30 text-[10px] font-bold uppercase tracking-wider text-[#ff5500]">
                        {item.category}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                        {item.publishedAt}
                      </span>
                    </div>
                    <h4 className="font-display text-sm font-bold text-white leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{item.summary}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Active & Open Tournaments Spotlight */}
          {spotlightTournaments.length > 0 && (
            <div className="surface-panel overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#ffcc00]" />
                  <h3 className="font-display text-base font-bold text-[#f8fafc]">
                    {isMn ? 'Онцлох тэмцээнүүд' : 'Featured Tournaments'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('tournaments')}
                  className="text-xs font-semibold text-[#ff5500] hover:text-[#ff6a1f] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isMn ? 'Бүгдийг харах' : 'View All'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#202026]">
                {spotlightTournaments.map((tr) => (
                  <div
                    key={tr.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17171c] transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            tr.status === 'live'
                              ? 'bg-[#ef4444]/15 border border-[#ef4444]/35 text-[#fca5a5]'
                              : tr.status === 'open'
                              ? 'bg-[#22c55e]/15 border border-[#22c55e]/35 text-[#86efac]'
                              : 'bg-[#19191d] border border-[#26262b] text-[#94a3b8]'
                          }`}
                        >
                          {isMn
                            ? tr.status === 'live'
                              ? 'Шууд'
                              : tr.status === 'open'
                              ? 'Нээлттэй'
                              : tr.status === 'completed'
                              ? 'Дууссан'
                              : tr.status
                            : tr.status}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                          {tr.format}
                        </span>
                      </div>
                      <div className="font-display text-sm font-bold text-white truncate">
                        {tr.title}
                      </div>
                      <div className="text-xs text-[#cbd5e1] font-mono-tabular">
                        {isMn ? 'Шагналын сан:' : 'Prize:'}{' '}
                        <span className="text-[#ffcc00] font-bold">{tr.prizePool}</span>
                        {' · '}
                        {tr.registeredTeamIds.length}/{tr.maxTeams} {isMn ? 'баг' : 'teams'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePage('tournaments')}
                      className="btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <span>{isMn ? 'Тэмцээн нээх' : 'Open Bracket'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Top 5 Mongolia ELO Leaderboard */}
        <div className="lg:col-span-5">
          <div className="surface-panel overflow-hidden h-full flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#ffcc00]" />
                <h3 className="font-display text-base font-bold text-[#f8fafc]">
                  {isMn ? 'Монголын шилдэг 5 тоглогч' : 'Top 5 Mongolia Ladder'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('rankings')}
                className="text-xs font-semibold text-[#ff5500] hover:text-[#ff6a1f] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isMn ? 'Чансаа' : 'Rankings'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {topLeaderboard.length === 0 ? (
              <div className="p-6 text-xs text-[#94a3b8] flex-1">
                {isMn ? 'Одоогоор чансааны тоглогч бүртгэгдээгүй байна.' : 'No ranked players yet.'}
              </div>
            ) : (
              <div className="divide-y divide-[#202026] flex-1">
                {topLeaderboard.map((p, idx) => {
                  const rankColors = [
                    'text-[#ffcc00] bg-[#ffcc00]/12 border-[#ffcc00]/35',
                    'text-[#e2e8f0] bg-[#e2e8f0]/10 border-[#e2e8f0]/25',
                    'text-[#fb923c] bg-[#fb923c]/12 border-[#fb923c]/30',
                  ];
                  const rankClass =
                    rankColors[idx] ?? 'text-[#94a3b8] bg-[#0b0b0d] border-[#26262b]';

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openPlayerProfile(p.id)}
                      className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#17171c] transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border text-xs font-mono-tabular font-bold flex items-center justify-center shrink-0 ${rankClass}`}
                        >
                          #{idx + 1}
                        </span>
                        <AvatarDisplay
                          src={p.avatarUrl}
                          alt={p.username}
                          size="sm"
                          frameId={p.equippedFrameId}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-[#f8fafc] truncate">
                              {p.username}
                            </span>
                            {p.isVerifiedPlayer && (
                              <ShieldCheck className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                            {getWinRate(p.wins, p.matchesPlayed)}% WR · {p.matchesPlayed}{' '}
                            {isMn ? 'тоглолт' : 'matches'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <RankBadge elo={p.elo} size="sm" />
                        <span className="font-display text-lg font-bold font-mono-tabular text-[#ff5500]">
                          {p.elo}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Custom Room Integrity Notice */}
      <section className="p-5 surface-panel space-y-2">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
          <ShieldCheck className="w-4 h-4 text-[#FF5500]" />
          <span>{t.customRoomTitle}</span>
        </div>
        <p className="text-xs text-[#cbd5e1] leading-relaxed">{t.customRoomDesc}</p>
        <p className="text-[11px] text-[#94a3b8] leading-relaxed">{t.disclaimer}</p>
      </section>
    </div>
  );
};
