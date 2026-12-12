import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Calendar,
  CheckCircle2,
  Crown,
  RefreshCw,
  Search,
  Trophy,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  getKdRatio,
  getRankTier,
  getWinRate,
  isModerator,
  isOwnerAdmin,
  isPlayerVip,
  RankTier,
} from '../types/platform';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { RankBadge } from '../components/RankBadge';
import { EmptyState, LoadingSkeleton } from '../components/StateViews';

type SortField = 'elo' | 'winRate' | 'matches' | 'kd';

const TIERS_ORDER: RankTier[] = [
  'Mongol Challenger',
  'Master',
  'Diamond',
  'Platinum',
  'Gold',
  'Silver',
];

export const RankingsPage: React.FC = () => {
  const { language, currentUser, players, matches, seasons, openPlayerProfile } = usePlatform();
  const [search, setSearch] = useState('');
  const [division, setDivision] = useState<'all' | RankTier>('all');
  const [sortBy, setSortBy] = useState<SortField>('elo');
  const [sortAsc, setSortAsc] = useState(false);
  const [loading, setLoading] = useState(false);
  const isMn = language === 'mn';

  const orderedSeasons = useMemo(
    () => [...seasons].sort((a, b) => b.seasonNumber - a.seasonNumber),
    [seasons]
  );
  const activeSeason = orderedSeasons.find((s) => s.status === 'active') ?? orderedSeasons[0] ?? null;
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(activeSeason?.id ?? 'career');

  const selectedSeason =
    selectedSeasonId === 'career'
      ? null
      : orderedSeasons.find((s) => s.id === selectedSeasonId) ?? null;
  const isArchivedSeason = Boolean(selectedSeason && selectedSeason.status === 'completed');

  const activePlayers = useMemo(() => players.filter((p) => !p.isBanned), [players]);

  const sortedByElo = useMemo(
    () => [...activePlayers].sort((a, b) => b.elo - a.elo),
    [activePlayers]
  );

  const top3Players = useMemo(() => sortedByElo.slice(0, 3), [sortedByElo]);

  const overviewStats = useMemo(() => {
    const relevantMatches = selectedSeason
      ? matches.filter((m) => m.status === 'verified' && m.seasonId === selectedSeason.id).length
      : matches.filter((m) => m.status === 'verified').length;
    const highestElo =
      isArchivedSeason && selectedSeason?.standings?.length
        ? Math.max(...selectedSeason.standings.map((s) => s.finalElo))
        : activePlayers.length
        ? Math.max(...activePlayers.map((p) => p.elo))
        : 0;
    const tierCounts = TIERS_ORDER.map((tier) => ({
      tier,
      count: activePlayers.filter((p) => getRankTier(p.elo) === tier).length,
    })).filter((entry) => entry.count > 0);
    return {
      registeredCount: isArchivedSeason
        ? selectedSeason?.standings?.length ?? 0
        : activePlayers.length,
      verifiedMatches: relevantMatches,
      highestElo,
      tierCounts,
    };
  }, [activePlayers, matches, selectedSeason, isArchivedSeason]);

  const globalPositions = useMemo(() => {
    const map = new Map<string, number>();
    sortedByElo.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [sortedByElo]);

  const filteredPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...activePlayers]
      .filter((p) => {
        if (!query) return true;
        return (
          p.username.toLowerCase().includes(query) ||
          p.standoffId.includes(query) ||
          (p.mongolFaceitId ?? '').toLowerCase().includes(query) ||
          p.region.toLowerCase().includes(query)
        );
      })
      .filter((p) => (division === 'all' ? true : getRankTier(p.elo) === division))
      .sort((a, b) => {
        let diff = 0;
        if (sortBy === 'elo') diff = b.elo - a.elo;
        else if (sortBy === 'matches') diff = b.matchesPlayed - a.matchesPlayed;
        else if (sortBy === 'winRate') {
          diff = getWinRate(b.wins, b.matchesPlayed) - getWinRate(a.wins, a.matchesPlayed);
        } else if (sortBy === 'kd') {
          diff =
            parseFloat(getKdRatio(b.kills, b.deaths)) - parseFloat(getKdRatio(a.kills, a.deaths));
        }
        return sortAsc ? -diff : diff;
      });
  }, [activePlayers, search, division, sortBy, sortAsc]);

  const archivedStandings = useMemo(() => {
    if (!selectedSeason || !isArchivedSeason) return [];
    const q = search.trim().toLowerCase();
    return [...(selectedSeason.standings ?? [])]
      .filter((s) => !q || s.username.toLowerCase().includes(q))
      .sort((a, b) => (a.rankPosition ?? 999) - (b.rankPosition ?? 999) || b.finalElo - a.finalElo);
  }, [selectedSeason, isArchivedSeason, search]);

  const handleRefresh = () => {
    setLoading(true);
    window.setTimeout(() => setLoading(false), 380);
  };

  return (
    <div className="space-y-6">
      {/* Header & Season Controls */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-overline text-[#FF5500] mb-1">
            {isMn ? 'УЛИРЛЫН ЧАНСАА' : 'COMPETITIVE SEASONS & LEADERBOARD'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tracking-tight">
            {isMn ? 'Монголын ELO Чансаа' : 'Mongolia Leaderboard'}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
            {isMn
              ? 'Монгол улсын Standoff 2 улирлын ELO оноо, улирлын архив ба статистик үзүүлэлт'
              : 'Standoff 2 competitive ELO standings, seasonal archives, and player rankings across Mongolia'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <select
            value={selectedSeasonId}
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            aria-label="Select competitive season"
            className="input-arena px-3.5 py-2 text-xs font-semibold"
          >
            <option value="career">
              {isMn ? 'Бүх цагийн үзүүлэлт (All-Time)' : 'All-Time Career Standings'}
            </option>
            {orderedSeasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.status})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#131316] hover:bg-[#19191d] border border-[#26262b] text-xs font-semibold text-[#FFFFFF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#FF5500]' : 'text-[#FF5500]'}`}
            />
            <span>{isMn ? 'Шинэчлэх' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {/* Selected Season Info Strip */}
      {selectedSeason && (
        <div className="surface-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <Award className="w-4 h-4 text-[#FF5500] shrink-0" />
            <span className="font-display font-bold text-sm text-[#FFFFFF]">
              {selectedSeason.name}
            </span>
            <span className="capitalize font-bold text-[#FF5500]">{selectedSeason.status}</span>
            <span className="text-[#52525b]">·</span>
            <span className="text-[#94a3b8] inline-flex items-center gap-1.5 font-mono-tabular">
              <Calendar className="w-3.5 h-3.5" />
              {selectedSeason.startsAt} → {selectedSeason.endsAt}
            </span>
          </div>
          <div className="text-[#94a3b8] font-mono-tabular">
            {isMn ? 'Шинэчлэх дүрэм:' : 'Reset Rule:'}{' '}
            <span className="text-[#FFFFFF] font-semibold uppercase">
              {selectedSeason.rankResetRule}
            </span>
            {selectedSeason.rewardsDistributed && (
              <span className="ml-2 text-[#60d480] font-semibold">
                · {isMn ? 'Шагнал олгогдсон' : 'Rewards Distributed'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Unified Architectural KPI Ribbon */}
      <section className="surface-panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#26262b] overflow-hidden">
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Бүртгэлтэй тоглогч' : 'Ranked Players'}
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#FFFFFF] mt-1">
            {overviewStats.registeredCount}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {selectedSeason
              ? isMn
                ? 'Улирлын баталгаажсан тоглолт'
                : 'Season Verified Matches'
              : isMn
              ? 'Баталгаажсан тоглолт'
              : 'Verified Matches'}
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#FF5500] mt-1">
            {overviewStats.verifiedMatches}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Дээд ELO' : 'Highest Season ELO'}
          </div>
          <div className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular text-[#ffcc00] mt-1">
            {overviewStats.highestElo}
          </div>
        </div>
      </section>

      {/* Archived Completed Season Standings */}
      {isArchivedSeason && selectedSeason ? (
        <section className="space-y-4">
          <div className="surface-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#94a3b8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isMn ? 'Тоглогчийн нэрээр хайх...' : 'Filter archived season player...'}
                className="input-arena w-full pl-10 pr-3.5 py-2 text-sm placeholder-[#94a3b8]"
              />
            </div>
            <div className="text-xs text-[#94a3b8]">
              {isMn
                ? 'Улирал дуусахад тоглогчийн нийт карьерын статистик устгагдахгүй.'
                : 'Permanent career player stats are always preserved across season resets.'}
            </div>
          </div>

          {archivedStandings.length === 0 ? (
            <EmptyState
              title={isMn ? 'Улирлын архив хоосон байна' : 'No Archived Standings Recorded'}
              description={
                isMn
                  ? 'Энэ улиралд бүртгэгдсэн тоглолтын үр дүн алга.'
                  : 'No seasonal leaderboard snapshots were archived for this season.'
              }
            />
          ) : (
            <div className="surface-panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#26262b] bg-[#0e0e11] text-overline">
                      <th className="py-3.5 px-5 w-16">#</th>
                      <th className="py-3.5 px-4">{isMn ? 'Тоглогч' : 'Player'}</th>
                      <th className="py-3.5 px-4 text-right">{isMn ? 'Эхний ELO' : 'Start ELO'}</th>
                      <th className="py-3.5 px-4 text-right">{isMn ? 'Оргил ELO' : 'Peak ELO'}</th>
                      <th className="py-3.5 px-4 text-right">{isMn ? 'Эцсийн ELO' : 'Final ELO'}</th>
                      <th className="py-3.5 px-5 text-right">
                        {isMn ? 'Тоглолт / Хожил' : 'Matches / Wins'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202026] text-sm">
                    {archivedStandings.map((snap, idx) => {
                      const pos = snap.rankPosition ?? idx + 1;
                      const linkedPlayer = players.find((p) => p.id === snap.playerId);
                      return (
                        <tr
                          key={snap.playerId}
                          onClick={() => openPlayerProfile(snap.playerId)}
                          className="hover:bg-[#19191d] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5 font-mono-tabular font-bold text-[#FF5500]">
                            #{pos}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <AvatarDisplay
                                src={linkedPlayer?.avatarUrl ?? 'svg:obsidian'}
                                alt={snap.username}
                                frameId={linkedPlayer?.equippedFrameId}
                                size="sm"
                              />
                              <div>
                                <div className="font-bold text-[#FFFFFF]">{snap.username}</div>
                                <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                                  {linkedPlayer?.mongolFaceitId ?? ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#94a3b8]">
                            {snap.startingElo}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#ffcc00]">
                            {snap.peakElo}
                          </td>
                          <td className="py-3.5 px-4 text-right font-display font-bold font-mono-tabular text-[#FFFFFF]">
                            {snap.finalElo}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-tabular text-[#94a3b8]">
                            {snap.matchesPlayed} /{' '}
                            <span className="text-[#60d480]">{snap.wins}W</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Top 3 Podium Spotlight */}
          {top3Players.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#FFFFFF]">
                  <Trophy className="w-3.5 h-3.5 text-[#ffcc00]" />
                  <span>{isMn ? 'Шилдэг 3 Тоглогч' : 'Top 3 Podium'}</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                  {isMn ? 'Дарж профайл үзэх' : 'Select player to inspect profile'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {top3Players.map((player, idx) => {
                  const wr = getWinRate(player.wins, player.matchesPlayed);
                  const kd = getKdRatio(player.kills, player.deaths);
                  const rankColor =
                    idx === 0
                      ? 'text-[#ffcc00]'
                      : idx === 1
                      ? 'text-[#FF5500]'
                      : 'text-[#cbd5e1]';
                  const topBarColor =
                    idx === 0
                      ? 'bg-gradient-to-r from-[#ffcc00]/20 via-[#ffcc00] to-[#ffcc00]/20'
                      : idx === 1
                      ? 'bg-gradient-to-r from-[#FF5500]/20 via-[#FF5500] to-[#FF5500]/20'
                      : 'bg-gradient-to-r from-[#94a3b8]/20 via-[#94a3b8] to-[#94a3b8]/20';
                  const radialBg =
                    idx === 0
                      ? 'radial-gradient(circle at 88% 12%, rgba(255, 204, 0, 0.12), transparent 58%)'
                      : idx === 1
                      ? 'radial-gradient(circle at 88% 12%, rgba(255, 85, 0, 0.12), transparent 58%)'
                      : 'radial-gradient(circle at 88% 12%, rgba(148, 163, 184, 0.08), transparent 58%)';

                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => openPlayerProfile(player.id)}
                      style={{ backgroundImage: radialBg }}
                      className="surface-panel surface-panel-hover relative overflow-hidden p-5 text-left cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-0 inset-x-0 h-[2px] ${topBarColor}`}
                      />

                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <AvatarDisplay
                            src={player.avatarUrl}
                            alt={player.username}
                            frameId={player.equippedFrameId}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className={`font-mono-tabular text-xs font-bold ${rankColor}`}>
                                #0{idx + 1}
                              </span>
                              <RankBadge elo={player.elo} size="sm" />
                              {player.isVerifiedPlayer && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#60d480] shrink-0" />
                              )}
                              {isPlayerVip(player) && (
                                <Crown className="w-3.5 h-3.5 text-[#ffcc00] shrink-0" />
                              )}
                            </div>
                            <div className="font-display text-lg font-bold text-[#FFFFFF] truncate">
                              {player.username}
                            </div>
                            <div className="text-[11px] text-[#94a3b8] font-mono-tabular truncate">
                              Lv.{player.level ?? 1} · {player.region}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div
                            className={`font-display text-2xl font-bold font-mono-tabular ${rankColor}`}
                          >
                            {player.elo}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">
                            ELO
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#26262b] space-y-2.5">
                        <div className="grid grid-cols-3 text-xs font-mono-tabular">
                          <div>
                            <div className="text-[10px] uppercase text-[#94a3b8]">Win Rate</div>
                            <div className="text-[#60d480] font-semibold mt-0.5">{wr}%</div>
                          </div>
                          <div className="text-center">
                            <div className="text-[10px] uppercase text-[#94a3b8]">K/D Ratio</div>
                            <div className="text-[#FFFFFF] font-semibold mt-0.5">{kd}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#94a3b8]">Matches</div>
                            <div className="text-[#cbd5e1] font-semibold mt-0.5">
                              {player.matchesPlayed}
                            </div>
                          </div>
                        </div>
                        <div className="h-1 w-full rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full bg-[#60d480]/80"
                            style={{ width: `${Math.min(100, wr)}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Unified Division Filter & Search/Sort Panel */}
          <section className="surface-panel overflow-hidden">
            {overviewStats.tierCounts.length > 0 && (
              <div className="px-4 py-3 border-b border-[#26262b] bg-[#0e0e11] flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#94a3b8] font-semibold mr-1">
                  {isMn ? 'Дивиз:' : 'Divisions:'}
                </span>
                <button
                  type="button"
                  onClick={() => setDivision('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    division === 'all'
                      ? 'bg-[#FF5500] text-white'
                      : 'text-[#94a3b8] hover:text-white hover:bg-[#19191d]'
                  }`}
                >
                  {isMn ? 'Бүгд' : 'All'}
                </button>
                {overviewStats.tierCounts.map(({ tier, count }) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setDivision((prev) => (prev === tier ? 'all' : tier))}
                    className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 font-mono-tabular cursor-pointer transition-colors whitespace-nowrap ${
                      division === tier
                        ? 'bg-[#FF5500]/15 border border-[#FF5500]/40 text-[#FF5500] font-bold'
                        : 'text-[#cbd5e1] hover:text-white hover:bg-[#19191d]'
                    }`}
                  >
                    <span>{tier}</span>
                    <span className="text-[#94a3b8]">({count})</span>
                  </button>
                ))}
              </div>
            )}

            <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-[#94a3b8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isMn
                      ? 'Тоглогчийн нэр, MF ID, Standoff 2 ID-аар хайх...'
                      : 'Search username, MF ID, Standoff 2 ID, or city...'
                  }
                  aria-label="Search leaderboard players"
                  className="input-arena w-full pl-10 pr-3.5 py-2 text-sm placeholder-[#94a3b8]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={division}
                  onChange={(e) => setDivision(e.target.value as 'all' | RankTier)}
                  aria-label="Filter by rank tier"
                  className="input-arena w-full px-3.5 py-2 text-sm"
                >
                  <option value="all">{isMn ? 'Бүх дивиз' : 'All Divisions'}</option>
                  <option value="Mongol Challenger">Mongol Challenger (2200+)</option>
                  <option value="Master">Master (1900+)</option>
                  <option value="Diamond">Diamond (1650+)</option>
                  <option value="Platinum">Platinum (1400+)</option>
                  <option value="Gold">Gold (1150+)</option>
                  <option value="Silver">Silver (&lt;1150)</option>
                </select>
              </div>

              <div className="md:col-span-4 flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortField)}
                  aria-label="Sort leaderboard"
                  className="input-arena flex-1 px-3.5 py-2 text-sm"
                >
                  <option value="elo">{isMn ? 'ELO-оор эрэмбэлэх' : 'Sort by ELO'}</option>
                  <option value="winRate">{isMn ? 'Хожлын хувиар' : 'Sort by Win Rate'}</option>
                  <option value="matches">
                    {isMn ? 'Тоглолтын тоогоор' : 'Sort by Matches Played'}
                  </option>
                  <option value="kd">{isMn ? 'K/D харьцаагаар' : 'Sort by K/D Ratio'}</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortAsc((prev) => !prev)}
                  className="px-3.5 py-2 rounded-lg bg-[#0b0b0d] hover:bg-[#19191d] border border-[#26262b] text-xs font-semibold text-[#FFFFFF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#FF5500]" />
                  <span>{sortAsc ? (isMn ? 'Өсөх' : 'Asc') : isMn ? 'Буурах' : 'Desc'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Leaderboard Table */}
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : filteredPlayers.length === 0 ? (
            <EmptyState
              title={isMn ? 'Тохирох тоглогч олдсонгүй' : 'No Matching Players Found'}
              description={
                isMn
                  ? 'Хайлтын үг эсвэл дивизийн шүүлтүүрийг цэвэрлэж дахин шалгана уу.'
                  : 'Try clearing your search filter or choosing a different division.'
              }
              actionLabel={isMn ? 'Шүүлтүүр арилгах' : 'Reset Filters'}
              onAction={() => {
                setSearch('');
                setDivision('all');
              }}
            />
          ) : (
            <div className="surface-panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#26262b] bg-[#0e0e11] text-overline">
                      <th className="py-3.5 px-5 w-16">#</th>
                      <th className="py-3.5 px-4">{isMn ? 'Тоглогч' : 'Player'}</th>
                      <th className="py-3.5 px-4 hidden sm:table-cell">
                        {isMn ? 'Дивиз' : 'Division'}
                      </th>
                      <th className="py-3.5 px-4 text-right">ELO</th>
                      <th className="py-3.5 px-4 text-right">{isMn ? 'Хожил %' : 'Win Rate'}</th>
                      <th className="py-3.5 px-4 text-right hidden md:table-cell">K/D</th>
                      <th className="py-3.5 px-5 text-right">{isMn ? 'Тоглолт' : 'Matches'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202026] text-sm">
                    {filteredPlayers.map((player) => {
                      const pos = globalPositions.get(player.id) ?? 0;
                      const wr = getWinRate(player.wins, player.matchesPlayed);
                      const kd = getKdRatio(player.kills, player.deaths);
                      const isMe = currentUser?.id === player.id;

                      return (
                        <tr
                          key={player.id}
                          onClick={() => openPlayerProfile(player.id)}
                          className={`hover:bg-[#19191f] transition-colors cursor-pointer ${
                            isMe
                              ? 'bg-[#FF5500]/[0.07]'
                              : pos === 1
                              ? 'bg-[#ffcc00]/[0.03]'
                              : ''
                          }`}
                        >
                          <td className="py-3.5 px-5 font-mono-tabular font-bold">
                            <span
                              className={
                                pos === 1
                                  ? 'text-[#ffcc00]'
                                  : pos <= 3
                                  ? 'text-[#FF5500]'
                                  : 'text-[#94a3b8]'
                              }
                            >
                              #{pos}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <AvatarDisplay
                                src={player.avatarUrl}
                                alt={player.username}
                                frameId={player.equippedFrameId}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#FFFFFF] truncate flex items-center gap-1.5">
                                  <span className="truncate">{player.username}</span>
                                  {isMe && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#ff5500]/15 text-[9px] font-bold text-[#ff5500] shrink-0">
                                      {isMn ? 'ТА' : 'YOU'}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-mono-tabular text-[#94a3b8] shrink-0">
                                    Lv.{player.level ?? 1}
                                  </span>
                                  {player.isVerifiedPlayer && (
                                    <CheckCircle2 className="w-3 h-3 text-[#60d480] shrink-0" />
                                  )}
                                  {isOwnerAdmin(player) && (
                                    <span className="text-[10px] font-mono-tabular font-bold text-[#FF5500] shrink-0">
                                      ADMIN
                                    </span>
                                  )}
                                  {isModerator(player) && (
                                    <span className="text-[10px] font-mono-tabular font-bold text-[#38bdf8] shrink-0">
                                      MOD
                                    </span>
                                  )}
                                  {isPlayerVip(player) && (
                                    <span className="text-[10px] font-bold text-[#ffcc00] shrink-0">
                                      VIP
                                    </span>
                                  )}
                                  {player.customTitle && (
                                    <span className="text-[11px] font-mono-tabular font-semibold text-[#FF5500] shrink-0">
                                      [{player.customTitle}]
                                    </span>
                                  )}
                                  <span className="sm:hidden">
                                    <RankBadge elo={player.elo} size="sm" />
                                  </span>
                                </div>
                                <div className="text-xs text-[#94a3b8] font-mono-tabular">
                                  {player.mongolFaceitId ? `${player.mongolFaceitId} · ` : ''}
                                  ID {player.standoffId} · {player.region}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 hidden sm:table-cell">
                            <RankBadge elo={player.elo} showLabel size="sm" />
                          </td>
                          <td className="py-3.5 px-4 text-right font-display font-bold font-mono-tabular text-[#FFFFFF]">
                            {player.elo}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#60d480] font-semibold">
                            <div className="inline-flex flex-col items-end gap-1">
                              <span>{wr}%</span>
                              <span className="w-12 h-1 rounded-full bg-white/10 overflow-hidden">
                                <span
                                  className="block h-full bg-[#60d480]"
                                  style={{ width: `${Math.min(100, wr)}%` }}
                                />
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-tabular text-[#cbd5e1] hidden md:table-cell">
                            {kd}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-tabular text-[#94a3b8]">
                            {player.matchesPlayed}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
