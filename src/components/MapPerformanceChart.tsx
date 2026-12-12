import React, { useMemo, useState } from 'react';
import { BarChart3, MapPin } from 'lucide-react';
import { STANDOFF_MAPS } from '../data/gameAssets';
import { CompetitiveMatch, StandoffMapName } from '../types/platform';
import { SafeImage } from './AvatarDisplay';

interface MapPerformanceChartProps {
  playerId: string;
  matches: CompetitiveMatch[];
  isMn: boolean;
}

interface MapStat {
  name: StandoffMapName;
  imageUrl?: string;
  played: number;
  wins: number;
  losses: number;
  winRate: number;
  kills: number;
  deaths: number;
}

export const MapPerformanceChart: React.FC<MapPerformanceChartProps> = ({
  playerId,
  matches,
  isMn,
}) => {
  const [selectedMap, setSelectedMap] = useState<StandoffMapName | null>(null);

  const mapStats = useMemo<MapStat[]>(() => {
    return STANDOFF_MAPS.map((map) => {
      let played = 0;
      let wins = 0;
      let losses = 0;
      let kills = 0;
      let deaths = 0;

      for (const m of matches) {
        if (m.mapName !== map.name) continue;
        if (m.status !== 'verified') continue;
        if (m.teamAScore === null || m.teamBScore === null) continue;
        const slot = m.players.find((p) => p.playerId === playerId);
        if (!slot) continue;

        played += 1;
        kills += slot.kills;
        deaths += slot.deaths;

        const teamAWon = m.teamAScore > m.teamBScore;
        const playerWon =
          (slot.teamSide === 'A' && teamAWon) || (slot.teamSide === 'B' && !teamAWon);
        if (playerWon) {
          wins += 1;
        } else {
          losses += 1;
        }
      }

      const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
      return {
        name: map.name,
        imageUrl: map.imageUrl,
        played,
        wins,
        losses,
        winRate,
        kills,
        deaths,
      };
    });
  }, [matches, playerId]);

  const totalPlayedOnMaps = mapStats.reduce((sum, s) => sum + s.played, 0);

  const bestMap = useMemo(() => {
    const playedMaps = mapStats.filter((s) => s.played > 0);
    if (playedMaps.length === 0) return null;
    return [...playedMaps].sort((a, b) => {
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.played - a.played;
    })[0];
  }, [mapStats]);

  const activeStat = selectedMap
    ? mapStats.find((s) => s.name === selectedMap) ?? null
    : bestMap;

  const yTicks = [100, 75, 50, 25, 0];

  return (
    <section aria-label="Map Performance" className="surface-panel p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#ff5500]" />
            <h3 className="font-display text-lg font-bold text-[#f1f1f1]">
              {isMn ? 'Мап дээрх үзүүлэлт (Map Performance)' : 'Map Performance'}
            </h3>
          </div>
          <p className="text-xs text-[#a3a3a3] mt-0.5">
            {isMn
              ? 'Standoff 2 албан ёсны мап бүр дээрх баталгаажсан хожлын хувь (%)'
              : 'Verified match win rate percentage across each official Standoff 2 map'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
          {bestMap ? (
            <span className="inline-flex items-center gap-1.5 text-[#60d480] font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#ff5500]" />
              <span>
                {isMn ? 'Шилдэг мап:' : 'Top Map:'} {bestMap.name} ({bestMap.winRate}%)
              </span>
            </span>
          ) : (
            <span className="text-[#a3a3a3]">
              {isMn ? 'Баталгаажсан тоглолт: 0' : 'Verified map games: 0'}
            </span>
          )}
        </div>
      </div>

      {/* Bar Chart Canvas */}
      <div className="surface-sunken p-4 sm:p-5">
        <div className="overflow-x-auto">
          <div className="min-w-[540px]">
            <div className="flex gap-3">
              {/* Y-Axis Labels */}
              <div className="flex flex-col justify-between h-44 py-1 text-[10px] font-mono-tabular text-[#64748b] select-none shrink-0 text-right w-8">
                {yTicks.map((tick) => (
                  <span key={tick}>{tick}%</span>
                ))}
              </div>

              {/* Plot Area + Bars */}
              <div className="relative flex-1 h-44">
                {/* Horizontal Reference Gridlines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                  {yTicks.map((tick) => (
                    <div
                      key={tick}
                      className={`w-full border-b ${
                        tick === 0 ? 'border-[#33333d]' : 'border-[#1d1d24] border-dashed'
                      }`}
                    />
                  ))}
                </div>

                {/* Vertical Bars */}
                <div className="relative z-10 grid grid-cols-7 gap-3 h-full items-end px-1">
                  {mapStats.map((stat) => {
                    const isSelected = activeStat?.name === stat.name;
                    const barHeightPct = stat.played > 0 ? Math.max(6, stat.winRate) : 0;
                    const barColorClass =
                      stat.played === 0
                        ? 'bg-[#26262b]'
                        : stat.winRate >= 50
                        ? 'bg-gradient-to-t from-[#2a9d5c] to-[#60d480]'
                        : 'bg-gradient-to-t from-[#cc4400] to-[#ff5500]';

                    return (
                      <button
                        key={stat.name}
                        type="button"
                        onClick={() =>
                          setSelectedMap((prev) => (prev === stat.name ? null : stat.name))
                        }
                        aria-label={`${stat.name}: ${stat.winRate}% win rate (${stat.wins} wins, ${stat.losses} losses)`}
                        className="group h-full flex flex-col justify-end items-center cursor-pointer focus:outline-none"
                      >
                        {/* Value above bar */}
                        <span
                          className={`text-[11px] font-mono-tabular font-bold mb-1.5 transition-colors ${
                            stat.played > 0
                              ? stat.winRate >= 50
                                ? 'text-[#60d480]'
                                : 'text-[#ff5500]'
                              : 'text-[#64748b]'
                          }`}
                        >
                          {stat.winRate}%
                        </span>

                        {/* Full-height Bar Track */}
                        <div
                          className={`w-full max-w-[44px] h-32 rounded-t-md bg-[#131316] border flex items-end overflow-hidden transition-colors ${
                            isSelected
                              ? 'border-[#ff5500]/75'
                              : 'border-[#26262b] group-hover:border-[#3d3d46]'
                          }`}
                        >
                          <div
                            className={`w-full rounded-t-sm transition-all duration-300 ${barColorClass}`}
                            style={{ height: `${barHeightPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* X-Axis Map Thumbnails + Names + W-L */}
            <div className="flex gap-3 mt-2.5">
              <div className="w-8 shrink-0" />
              <div className="flex-1 grid grid-cols-7 gap-3 px-1">
                {mapStats.map((stat) => {
                  const isSelected = activeStat?.name === stat.name;
                  return (
                    <button
                      key={stat.name}
                      type="button"
                      onClick={() =>
                        setSelectedMap((prev) => (prev === stat.name ? null : stat.name))
                      }
                      className={`flex flex-col items-center text-center gap-1 rounded-lg py-1 px-0.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#19191d]' : 'hover:bg-[#131316]'
                      }`}
                    >
                      <div className="w-10 h-6 rounded overflow-hidden border border-[#26262b] bg-[#131316] shrink-0">
                        {stat.imageUrl ? (
                          <SafeImage
                            src={stat.imageUrl}
                            alt={stat.name}
                            fallbackLabel={stat.name.slice(0, 3)}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>
                      <span className="text-[11px] font-semibold text-[#f8fafc] truncate max-w-full">
                        {stat.name}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[#94a3b8]">
                        {stat.wins}W–{stat.losses}L
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Selected / Summary Footer Bar */}
        <div className="mt-4 pt-3 border-t border-[#1f1f24] flex flex-wrap items-center justify-between gap-3 text-xs">
          {activeStat && activeStat.played > 0 ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#d4d4d4]">
              <span className="font-bold text-[#f1f1f1] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#ff5500]" />
                {activeStat.name}
              </span>
              <span className="font-mono-tabular">
                {isMn ? 'Тоглолт:' : 'Played:'}{' '}
                <strong className="text-[#f1f1f1]">{activeStat.played}</strong>
              </span>
              <span className="font-mono-tabular text-[#60d480]">
                {activeStat.wins}W – {activeStat.losses}L ({activeStat.winRate}%)
              </span>
              <span className="font-mono-tabular text-[#a3a3a3]">
                K/D:{' '}
                <strong className="text-[#f1f1f1]">
                  {activeStat.deaths > 0
                    ? (activeStat.kills / activeStat.deaths).toFixed(2)
                    : activeStat.kills.toFixed(2)}
                </strong>
              </span>
            </div>
          ) : (
            <span className="text-[#a3a3a3]">
              {totalPlayedOnMaps === 0
                ? isMn
                  ? 'Одоогоор баталгаажсан тоглолт алга. Тоглолтын дүн баталгаажмагц мап бүрийн хожлын хувь энд харагдана.'
                  : 'No verified map matches yet. Verified match results will update your win rate bars automatically.'
                : isMn
                ? 'Дэлгэрэнгүй статистик харах бол аль нэг мап дээр дарна уу.'
                : 'Click any map bar above to inspect detailed wins, losses, and K/D.'}
            </span>
          )}

          <div className="flex items-center gap-3 text-[11px] text-[#a3a3a3]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#60d480]" />
              <span>≥ 50%</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#ff5500]" />
              <span>&lt; 50%</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
