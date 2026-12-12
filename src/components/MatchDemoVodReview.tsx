import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bomb,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  Flame,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Route,
  Skull,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { STANDOFF_MAPS } from '../data/gameAssets';
import {
  DemoBookmark,
  FEATURED_DEMO_MATCHES,
  MAP_RADAR_LAYOUTS,
  buildMatchDemoTimeline,
  interpolatePlayerPosition,
} from '../lib/demoReplayEngine';
import { CompetitiveMatch, getModeMeta } from '../types/platform';

interface MatchDemoVodReviewProps {
  matches: CompetitiveMatch[];
  isMn: boolean;
  language: 'mn' | 'en';
  initialMatchId?: string | null;
  onOpenMatchRoom?: (matchId: string) => void;
}

const BOOKMARKS_STORAGE_KEY = 'mf_demo_vod_bookmarks_v1';

function loadStoredBookmarks(): DemoBookmark[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredBookmarks(items: DemoBookmark[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function formatRoundClock(elapsedSec: number, bombPlantedAt: number | null): { label: string; isBomb: boolean } {
  if (bombPlantedAt !== null && elapsedSec >= bombPlantedAt) {
    const bombRemaining = Math.max(0, 40 - (elapsedSec - bombPlantedAt));
    const secs = Math.floor(bombRemaining);
    const tenths = Math.floor((bombRemaining - secs) * 10);
    return {
      label: `C4 0:${String(secs).padStart(2, '0')}.${tenths}`,
      isBomb: true,
    };
  }
  const roundRemaining = Math.max(0, 105 - elapsedSec);
  const mins = Math.floor(roundRemaining / 60);
  const secs = Math.floor(roundRemaining % 60);
  return {
    label: `${mins}:${String(secs).padStart(2, '0')}`,
    isBomb: false,
  };
}

function formatDemoSec(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const MatchDemoVodReview: React.FC<MatchDemoVodReviewProps> = ({
  matches,
  isMn,
  language,
  initialMatchId,
  onOpenMatchRoom,
}) => {
  // Combine real platform matches (prioritizing verified/disputed/in_progress) with featured demo matches
  const replayableMatches = useMemo(() => {
    const priorityOrder: Record<string, number> = {
      verified: 0,
      pending_verification: 1,
      disputed: 2,
      in_progress: 3,
      ready: 4,
      veto: 5,
      draft: 6,
      scheduled: 7,
      cancelled: 8,
    };
    const real = [...matches]
      .filter((m) => m.status !== 'cancelled')
      .sort((a, b) => (priorityOrder[a.status] ?? 9) - (priorityOrder[b.status] ?? 9));

    const existingIds = new Set(real.map((m) => m.id));
    const extras = FEATURED_DEMO_MATCHES.filter((f) => !existingIds.has(f.id));
    return [...real, ...extras];
  }, [matches]);

  const [selectedMatchId, setSelectedMatchId] = useState<string>(() => {
    if (initialMatchId && replayableMatches.some((m) => m.id === initialMatchId)) {
      return initialMatchId;
    }
    return replayableMatches[0]?.id ?? FEATURED_DEMO_MATCHES[0].id;
  });

  useEffect(() => {
    if (initialMatchId && replayableMatches.some((m) => m.id === initialMatchId)) {
      setSelectedMatchId(initialMatchId);
    }
  }, [initialMatchId, replayableMatches]);

  const selectedMatch = useMemo(
    () =>
      replayableMatches.find((m) => m.id === selectedMatchId) ??
      replayableMatches[0] ??
      FEATURED_DEMO_MATCHES[0],
    [replayableMatches, selectedMatchId]
  );

  const timeline = useMemo(() => buildMatchDemoTimeline(selectedMatch), [selectedMatch]);
  const layout = MAP_RADAR_LAYOUTS[timeline.mapName];
  const mapAsset = STANDOFF_MAPS.find((mp) => mp.name === timeline.mapName);

  const [roundIdx, setRoundIdx] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 2 | 4>(1);

  // Tactical layer toggles
  const [showCallouts, setShowCallouts] = useState(true);
  const [showPaths, setShowPaths] = useState(true);
  const [showCones, setShowCones] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [mapBackdropMode, setMapBackdropMode] = useState<'blueprint' | 'satellite'>('blueprint');
  const [focusedPlayerId, setFocusedPlayerId] = useState<string | null>(null);

  // Bookmarks
  const [bookmarks, setBookmarks] = useState<DemoBookmark[]>(() => loadStoredBookmarks());
  const [bookmarkNote, setBookmarkNote] = useState('');

  // Reset round & time when switching match
  useEffect(() => {
    setRoundIdx(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setFocusedPlayerId(null);
  }, [selectedMatch.id]);

  const currentRound = timeline.rounds[roundIdx] ?? timeline.rounds[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      e.preventDefault();
      setIsPlaying((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Animation loop via requestAnimationFrame
  const lastFrameRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying || !currentRound) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000) * playbackSpeed;
      lastFrameRef.current = now;

      setCurrentTime((prev) => {
        const next = prev + dtSec;
        if (next >= currentRound.durationSec) {
          // Advance to next round automatically or pause at end of final round
          if (roundIdx < timeline.rounds.length - 1) {
            setRoundIdx((r) => Math.min(timeline.rounds.length - 1, r + 1));
            return 0;
          }
          setIsPlaying(false);
          return currentRound.durationSec;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [isPlaying, playbackSpeed, currentRound, roundIdx, timeline.rounds.length]);

  // All-round kill/death hotspots for optional Match Heatmap overlay
  const heatmapPoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; side: 'CT' | 'T' }> = [];
    for (const r of timeline.rounds) {
      for (const k of r.kills) {
        pts.push({ x: k.victimPos.x, y: k.victimPos.y, side: k.victimSide });
      }
    }
    return pts;
  }, [timeline.rounds]);

  const matchBookmarks = useMemo(
    () => bookmarks.filter((b) => b.matchId === selectedMatch.id),
    [bookmarks, selectedMatch.id]
  );

  const handleSelectRound = (idx: number) => {
    const clamped = Math.max(0, Math.min(timeline.rounds.length - 1, idx));
    setRoundIdx(clamped);
    setCurrentTime(0);
  };

  const handleJumpToTime = (targetRound: number, targetSec: number) => {
    const rIdx = Math.max(0, Math.min(timeline.rounds.length - 1, targetRound - 1));
    setRoundIdx(rIdx);
    const rObj = timeline.rounds[rIdx];
    const clampedT = rObj ? Math.max(0, Math.min(rObj.durationSec, targetSec)) : 0;
    setCurrentTime(clampedT);
  };

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRound) return;
    const text =
      bookmarkNote.trim() ||
      (isMn
        ? `R${currentRound.roundNumber} тактикийн агшин`
        : `Round ${currentRound.roundNumber} review moment`);
    const nextItem: DemoBookmark = {
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      matchId: selectedMatch.id,
      roundNumber: currentRound.roundNumber,
      timeSec: Number(currentTime.toFixed(1)),
      note: text,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const updated = [nextItem, ...bookmarks].slice(0, 60);
    setBookmarks(updated);
    saveStoredBookmarks(updated);
    setBookmarkNote('');
  };

  const handleDeleteBookmark = (id: string) => {
    const updated = bookmarks.filter((b) => b.id !== id);
    setBookmarks(updated);
    saveStoredBookmarks(updated);
  };

  const roundClock = currentRound
    ? formatRoundClock(currentTime, currentRound.bombPlantedAt)
    : { label: '1:45', isBomb: false };

  // Synchronized timeline feed items up to end of round, highlighting passed events
  const roundEvents = useMemo(() => {
    if (!currentRound) return [];
    const list: Array<{
      id: string;
      t: number;
      type: 'kill' | 'plant' | 'util' | 'result';
      label: string;
      sublabel: string;
      accent: string;
    }> = [];

    for (const u of currentRound.utilities) {
      list.push({
        id: u.id,
        t: u.startT,
        type: 'util',
        label: `${u.throwerName} · ${u.type.toUpperCase()}`,
        sublabel: u.callout,
        accent: u.type === 'smoke' ? 'text-[#94a3b8]' : u.type === 'molly' ? 'text-[#ff7b33]' : 'text-[#fde68a]',
      });
    }

    for (const k of currentRound.kills) {
      list.push({
        id: k.id,
        t: k.t,
        type: 'kill',
        label: `${k.killerName} -> ${k.victimName}`,
        sublabel: `${k.weapon}${k.headshot ? ' (HS)' : ''} · ${k.callout}`,
        accent: k.killerSide === 'CT' ? 'text-[#38bdf8]' : 'text-[#ff5500]',
      });
    }

    if (currentRound.bombPlantedAt !== null && currentRound.bombSite) {
      list.push({
        id: `plant-${currentRound.roundNumber}`,
        t: currentRound.bombPlantedAt,
        type: 'plant',
        label: isMn
          ? `C4 бөмбөг ${currentRound.bombSite} талбайд тавигдлаа`
          : `Bomb planted on Site ${currentRound.bombSite}`,
        sublabel: currentRound.strategyLabel,
        accent: 'text-[#ffcc00]',
      });
    }

    list.push({
      id: `end-${currentRound.roundNumber}`,
      t: currentRound.durationSec,
      type: 'result',
      label:
        currentRound.winnerTeamSide === 'A'
          ? `${timeline.teamAName} (${currentRound.winnerRoleSide}) ${isMn ? 'хожлоо' : 'won round'}`
          : `${timeline.teamBName} (${currentRound.winnerRoleSide}) ${isMn ? 'хожлоо' : 'won round'}`,
      sublabel:
        currentRound.winReason === 'bomb_defused'
          ? isMn
            ? 'Бөмбөг саармагжуулсан'
            : 'Bomb Defused'
          : currentRound.winReason === 'bomb_exploded'
          ? isMn
            ? 'Бөмбөг дэлбэрсэн'
            : 'Target Bombed'
          : isMn
          ? 'Бүх өрсөлдөгчийг устгасан'
          : 'Elimination',
      accent: currentRound.winnerRoleSide === 'CT' ? 'text-[#38bdf8]' : 'text-[#ff5500]',
    });

    return list.sort((a, b) => a.t - b.t);
  }, [currentRound, isMn, timeline.teamAName, timeline.teamBName]);

  const ctPlayers = useMemo(
    () => (currentRound ? currentRound.players.filter((p) => p.roleSide === 'CT') : []),
    [currentRound]
  );
  const tPlayers = useMemo(
    () => (currentRound ? currentRound.players.filter((p) => p.roleSide === 'T') : []),
    [currentRound]
  );

  const halfPoint = timeline.rounds.length <= 12 ? Math.ceil(timeline.rounds.length / 2) : 12;

  return (
    <div className="space-y-5">
      {/* 1. Demo Match Selector & Telemetry Header */}
      <section className="surface-panel p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] font-mono-tabular">
              <span className="text-[#ff5500] font-bold">{timeline.matchCode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#f8fafc] font-semibold">{timeline.mapName}</span>
              <span aria-hidden="true">·</span>
              <span>{getModeMeta(selectedMatch.mode, language).label}</span>
              <span aria-hidden="true">·</span>
              <span>
                {timeline.rounds.length} {isMn ? 'үе' : 'rounds'}
              </span>
              {selectedMatch.id.startsWith('demo-featured-') && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#ffcc00]">
                    {isMn ? 'Жишиг тоглолтын бичлэг' : 'Featured Demo'}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight flex flex-wrap items-center gap-2.5">
              <span>{timeline.teamAName}</span>
              <span className="font-mono-tabular text-[#ff5500]">
                {timeline.finalScoreA} : {timeline.finalScoreB}
              </span>
              <span>{timeline.teamBName}</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              aria-label={isMn ? 'Demo тоглолт сонгох' : 'Select match demo'}
              value={selectedMatch.id}
              onChange={(e) => setSelectedMatchId(e.target.value)}
              className="input-arena px-3 py-2 text-xs font-semibold min-w-[240px]"
            >
              {replayableMatches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.matchCode} · {m.mapName ?? 'Sandstone'} · {m.teamAName} vs {m.teamBName} (
                  {m.teamAScore ?? '-'}:{m.teamBScore ?? '-'})
                </option>
              ))}
            </select>

            {!selectedMatch.id.startsWith('demo-featured-') && onOpenMatchRoom && (
              <button
                type="button"
                onClick={() => onOpenMatchRoom(selectedMatch.id)}
                className="btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isMn ? 'Тоглолтын өрөө харах' : 'Open Match Room'}
              </button>
            )}
          </div>
        </div>

        {/* Clickable Round Timeline Strip */}
        <div className="space-y-2 pt-3 border-t border-[#222229]">
          <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
            <span>
              {isMn
                ? 'Үеийн жагсаалт (Үе сонгож тактик болон байршлыг ухрааж үзнэ үү)'
                : 'Round Timeline (Select any round to inspect positioning & executes)'}
            </span>
            <span className="font-mono-tabular text-[#cbd5e1]">
              {isMn ? 'Түр завсарлага:' : 'Halftime:'} R{halfPoint}
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {timeline.rounds.map((r, idx) => {
              const isActive = idx === roundIdx;
              const isCtWin = r.winnerRoleSide === 'CT';
              return (
                <React.Fragment key={r.roundNumber}>
                  {idx === halfPoint && (
                    <div
                      className="h-9 w-px bg-[#ff5500]/55 mx-1 shrink-0"
                      title={isMn ? 'Тал солигдох үе' : 'Side Swap (Halftime)'}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectRound(idx)}
                    className={`min-w-[40px] h-10 px-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-[#20140d] border-[#ff5500] text-white'
                        : 'bg-[#0b0b0e] border-[#24242b] text-[#94a3b8] hover:text-white hover:border-[#383842]'
                    }`}
                    title={`R${r.roundNumber} · ${r.scoreAAfter}:${r.scoreBAfter} · ${r.strategyLabel}`}
                  >
                    <span className="text-[10px] font-mono-tabular font-bold leading-none">
                      R{r.roundNumber}
                    </span>
                    <span
                      className={`text-[10px] leading-none inline-flex items-center gap-0.5 ${
                        isCtWin ? 'text-[#38bdf8]' : 'text-[#ff5500]'
                      }`}
                    >
                      {r.winReason === 'bomb_exploded' ? (
                        <Flame className="w-2.5 h-2.5" />
                      ) : r.winReason === 'bomb_defused' ? (
                        <Bomb className="w-2.5 h-2.5" />
                      ) : (
                        <Skull className="w-2.5 h-2.5" />
                      )}
                      <span className="font-mono-tabular font-bold">{r.winnerTeamSide}</span>
                    </span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Interactive 2D Radar Viewport + Live Round Telemetry */}
      {currentRound && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: 2D Tactical Radar + Scrubber + Bookmarks */}
          <section className="lg:col-span-7 surface-panel p-4 sm:p-5 space-y-4">
            {/* Viewport Top Bar: Clock, Layer Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="px-3 py-1.5 rounded-lg bg-[#0b0b0e] border border-[#24242b] font-mono-tabular text-sm font-bold flex items-center gap-2">
                  <span className="text-[#94a3b8]">R{currentRound.roundNumber}</span>
                  <span aria-hidden="true" className="text-[#3f3f4a]">/</span>
                  <span className={roundClock.isBomb ? 'text-[#ff2b2b]' : 'text-white'}>
                    {roundClock.label}
                  </span>
                </div>
                <div className="text-xs text-[#94a3b8] hidden sm:block truncate max-w-[230px]">
                  {currentRound.strategyLabel}
                </div>
              </div>

              {/* Layer Toggle Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMapBackdropMode((m) => (m === 'blueprint' ? 'satellite' : 'blueprint'))
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    mapBackdropMode === 'satellite'
                      ? 'bg-[#20140d] border-[#ff5500] text-[#ff7b33]'
                      : 'bg-[#0b0b0e] border-[#26262b] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{mapBackdropMode === 'satellite' ? (isMn ? 'Газрын зураг' : 'Map Art') : (isMn ? 'Радар' : 'Blueprint')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPaths((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showPaths
                      ? 'bg-[#19191f] border-[#3f3f4a] text-white'
                      : 'bg-[#0b0b0e] border-[#26262b] text-[#64748b]'
                  }`}
                >
                  <Route className="w-3 h-3 text-[#ff5500]" />
                  <span>{isMn ? 'Зам' : 'Paths'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCones((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showCones
                      ? 'bg-[#19191f] border-[#3f3f4a] text-white'
                      : 'bg-[#0b0b0e] border-[#26262b] text-[#64748b]'
                  }`}
                >
                  <Eye className="w-3 h-3 text-[#38bdf8]" />
                  <span>FOV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCallouts((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showCallouts
                      ? 'bg-[#19191f] border-[#3f3f4a] text-white'
                      : 'bg-[#0b0b0e] border-[#26262b] text-[#64748b]'
                  }`}
                >
                  <Compass className="w-3 h-3 text-[#ffcc00]" />
                  <span>{isMn ? 'Цэг' : 'Callouts'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHeatmap((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showHeatmap
                      ? 'bg-[#2a1214] border-[#ef4444]/60 text-[#fca5a5]'
                      : 'bg-[#0b0b0e] border-[#26262b] text-[#64748b]'
                  }`}
                >
                  <Crosshair className="w-3 h-3 text-[#ef4444]" />
                  <span>{isMn ? 'Дулаан цэг' : 'Heatmap'}</span>
                </button>
              </div>
            </div>

            {/* 2D Tactical Radar Canvas */}
            <div className="relative w-full aspect-square max-h-[540px] mx-auto rounded-xl overflow-hidden bg-[#08090c] border border-[#24242b] select-none">
              {mapBackdropMode === 'satellite' && mapAsset?.imageUrl && (
                <img
                  src={mapAsset.imageUrl}
                  alt={timeline.mapName}
                  className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
                />
              )}

              <svg
                viewBox="0 0 100 100"
                className="relative z-10 w-full h-full"
                role="img"
                aria-label={`${timeline.mapName} tactical demo radar for Round ${currentRound.roundNumber}`}
              >
                <defs>
                  <pattern id="radarGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                    <path
                      d="M 10 0 L 0 0 0 10"
                      fill="none"
                      stroke="rgba(255,255,255,0.04)"
                      strokeWidth="0.25"
                    />
                  </pattern>
                </defs>

                {/* Grid backdrop */}
                <rect x="0" y="0" width="100" height="100" fill="url(#radarGrid)" />

                {/* Tactical Lanes */}
                {layout.lanes.map((lane, lIdx) => (
                  <polyline
                    key={lIdx}
                    fill="none"
                    stroke="rgba(148,163,184,0.16)"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={lane.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                  />
                ))}

                {/* Map Structure Blocks */}
                {layout.blocks.map((blk, bIdx) => (
                  <rect
                    key={bIdx}
                    x={blk.x}
                    y={blk.y}
                    width={blk.w}
                    height={blk.h}
                    rx="1.2"
                    fill="#12141a"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth="0.35"
                  />
                ))}

                {/* A & B Bomb Sites */}
                <g>
                  <circle
                    cx={layout.siteA.x}
                    cy={layout.siteA.y}
                    r="6.2"
                    fill="rgba(255,85,0,0.08)"
                    stroke="rgba(255,85,0,0.55)"
                    strokeWidth="0.4"
                    strokeDasharray="1.3 1"
                  />
                  <circle
                    cx={layout.siteB.x}
                    cy={layout.siteB.y}
                    r="6.2"
                    fill="rgba(255,85,0,0.08)"
                    stroke="rgba(255,85,0,0.55)"
                    strokeWidth="0.4"
                    strokeDasharray="1.3 1"
                  />
                </g>

                {/* Match-Wide Duel Heatmap Layer */}
                {showHeatmap &&
                  heatmapPoints.map((pt, hIdx) => (
                    <circle
                      key={`hm-${hIdx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="3.2"
                      fill={pt.side === 'CT' ? 'rgba(56,189,248,0.18)' : 'rgba(255,85,0,0.22)'}
                    />
                  ))}

                {/* Callouts */}
                {showCallouts &&
                  layout.callouts.map((c) => (
                    <text
                      key={c.id}
                      x={c.x}
                      y={c.y + (c.kind === 'site' ? 0.8 : 0)}
                      textAnchor="middle"
                      fontSize={c.kind === 'site' ? '2.5' : '2.0'}
                      fontWeight={c.kind === 'site' ? '700' : '600'}
                      fill={
                        c.kind === 'site'
                          ? '#ff8a4c'
                          : c.kind === 'spawn'
                          ? '#94a3b8'
                          : 'rgba(203,213,225,0.62)'
                      }
                      style={{ letterSpacing: '0.05em' }}
                    >
                      {c.label}
                    </text>
                  ))}

                {/* Active Utility Clouds (Smokes, Flashes, Mollies) */}
                {currentRound.utilities.map((u) => {
                  if (currentTime < u.startT || currentTime > u.endT) return null;
                  if (u.type === 'smoke') {
                    return (
                      <g key={u.id}>
                        <circle
                          cx={u.x}
                          cy={u.y}
                          r="4.6"
                          fill="rgba(148,163,184,0.38)"
                          stroke="rgba(226,232,240,0.65)"
                          strokeWidth="0.35"
                        />
                        <text
                          x={u.x}
                          y={u.y + 0.7}
                          textAnchor="middle"
                          fontSize="1.9"
                          fontWeight="700"
                          fill="#f8fafc"
                        >
                          SMK
                        </text>
                      </g>
                    );
                  }
                  if (u.type === 'molly') {
                    return (
                      <g key={u.id}>
                        <circle
                          cx={u.x}
                          cy={u.y}
                          r="3.8"
                          fill="rgba(255,85,0,0.34)"
                          stroke="#ff5500"
                          strokeWidth="0.4"
                        />
                      </g>
                    );
                  }
                  return (
                    <circle
                      key={u.id}
                      cx={u.x}
                      cy={u.y}
                      r="3.2"
                      fill="rgba(254,240,138,0.45)"
                      stroke="#fde047"
                      strokeWidth="0.4"
                    />
                  );
                })}

                {/* Player Movement Trails up to currentTime */}
                {showPaths &&
                  currentRound.players.map((p) => {
                    if (focusedPlayerId && focusedPlayerId !== p.playerId) return null;
                    const limitT =
                      p.deathAt !== null ? Math.min(currentTime, p.deathAt) : currentTime;
                    if (limitT <= 0.1) return null;
                    const pts: string[] = [];
                    for (const kf of p.keyframes) {
                      if (kf.t <= limitT) {
                        pts.push(`${kf.x},${kf.y}`);
                      }
                    }
                    const cur = interpolatePlayerPosition(p, limitT);
                    pts.push(`${cur.x},${cur.y}`);
                    if (pts.length < 2) return null;
                    return (
                      <polyline
                        key={`path-${p.playerId}`}
                        fill="none"
                        stroke={p.roleSide === 'CT' ? 'rgba(56,189,248,0.5)' : 'rgba(255,85,0,0.5)'}
                        strokeWidth={focusedPlayerId === p.playerId ? '0.65' : '0.38'}
                        strokeDasharray="1.1 0.8"
                        points={pts.join(' ')}
                      />
                    );
                  })}

                {/* Kill Fire Tracers (visible around exact kill timestamp) */}
                {currentRound.kills.map((k) => {
                  if (currentTime < k.t - 0.15 || currentTime > k.t + 1.2) return null;
                  return (
                    <g key={`tracer-${k.id}`}>
                      <line
                        x1={k.killerPos.x}
                        y1={k.killerPos.y}
                        x2={k.victimPos.x}
                        y2={k.victimPos.y}
                        stroke={k.killerSide === 'CT' ? '#7dd3fc' : '#fb923c'}
                        strokeWidth="0.55"
                        strokeDasharray="1.2 0.7"
                      />
                      <circle
                        cx={k.victimPos.x}
                        cy={k.victimPos.y}
                        r="2.4"
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth="0.45"
                      />
                    </g>
                  );
                })}

                {/* Planted C4 Marker */}
                {currentRound.bombPlantedAt !== null &&
                  currentRound.bombPos &&
                  currentTime >= currentRound.bombPlantedAt && (
                    <g>
                      <circle
                        cx={currentRound.bombPos.x}
                        cy={currentRound.bombPos.y}
                        r="3.6"
                        fill="rgba(239,68,68,0.24)"
                        stroke="#ef4444"
                        strokeWidth="0.5"
                      />
                      <circle cx={currentRound.bombPos.x} cy={currentRound.bombPos.y} r="1.5" fill="#ef4444" />
                      <text
                        x={currentRound.bombPos.x}
                        y={currentRound.bombPos.y - 4.3}
                        textAnchor="middle"
                        fontSize="2.1"
                        fontWeight="800"
                        fill="#fca5a5"
                      >
                        C4
                      </text>
                    </g>
                  )}

                {/* Dead Player Markers */}
                {currentRound.players.map((p) => {
                  if (p.deathAt === null || p.deathPos === null || currentTime < p.deathAt) {
                    return null;
                  }
                  const col = p.roleSide === 'CT' ? 'rgba(56,189,248,0.45)' : 'rgba(255,85,0,0.45)';
                  return (
                    <g key={`dead-${p.playerId}`} opacity="0.72">
                      <line
                        x1={p.deathPos.x - 1.2}
                        y1={p.deathPos.y - 1.2}
                        x2={p.deathPos.x + 1.2}
                        y2={p.deathPos.y + 1.2}
                        stroke={col}
                        strokeWidth="0.5"
                      />
                      <line
                        x1={p.deathPos.x + 1.2}
                        y1={p.deathPos.y - 1.2}
                        x2={p.deathPos.x - 1.2}
                        y2={p.deathPos.y + 1.2}
                        stroke={col}
                        strokeWidth="0.5"
                      />
                    </g>
                  );
                })}

                {/* Alive Player Icons & FOV Vision Cones */}
                {currentRound.players.map((p, idx) => {
                  const pos = interpolatePlayerPosition(p, currentTime);
                  if (!pos.alive) return null;
                  const isFocused = focusedPlayerId === p.playerId;
                  const dimmed = focusedPlayerId !== null && !isFocused;
                  const color = p.roleSide === 'CT' ? '#38bdf8' : '#ff5500';
                  const coneColor =
                    p.roleSide === 'CT' ? 'rgba(56,189,248,0.16)' : 'rgba(255,85,0,0.16)';

                  const rad1 = ((pos.angle - 22) * Math.PI) / 180;
                  const rad2 = ((pos.angle + 22) * Math.PI) / 180;
                  const coneLen = 7.5;
                  const cx1 = pos.x + Math.cos(rad1) * coneLen;
                  const cy1 = pos.y + Math.sin(rad1) * coneLen;
                  const cx2 = pos.x + Math.cos(rad2) * coneLen;
                  const cy2 = pos.y + Math.sin(rad2) * coneLen;
                  const showCarrierC4 =
                    p.hasBomb &&
                    (currentRound.bombPlantedAt === null ||
                      currentTime < currentRound.bombPlantedAt);

                  return (
                    <g
                      key={p.playerId}
                      opacity={dimmed ? 0.32 : 1}
                      onClick={() =>
                        setFocusedPlayerId((cur) => (cur === p.playerId ? null : p.playerId))
                      }
                      style={{ cursor: 'pointer' }}
                    >
                      {showCones && (
                        <polygon
                          points={`${pos.x},${pos.y} ${cx1},${cy1} ${cx2},${cy2}`}
                          fill={coneColor}
                        />
                      )}

                      {isFocused && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r="3.2"
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="0.45"
                        />
                      )}

                      {showCarrierC4 && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r="2.75"
                          fill="none"
                          stroke="#ffcc00"
                          strokeWidth="0.4"
                        />
                      )}

                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r="1.9"
                        fill={color}
                        stroke="#09090b"
                        strokeWidth="0.45"
                      />
                      <text
                        x={pos.x}
                        y={pos.y + 0.65}
                        textAnchor="middle"
                        fontSize="1.65"
                        fontWeight="800"
                        fill="#09090b"
                      >
                        {idx + 1}
                      </text>
                      <text
                        x={pos.x}
                        y={pos.y - 2.6}
                        textAnchor="middle"
                        fontSize="2.0"
                        fontWeight="700"
                        fill="#f8fafc"
                        stroke="#09090b"
                        strokeWidth="0.45"
                        paintOrder="stroke"
                      >
                        {p.username.slice(0, 10)}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Radar Legend Overlay */}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#09090b]/85 border border-white/10 text-[10px] font-mono-tabular text-[#cbd5e1] pointer-events-none">
                <span className="inline-flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#38bdf8]" />
                    <span>CT ({ctPlayers.filter((p) => interpolatePlayerPosition(p, currentTime).alive).length})</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#ff5500]" />
                    <span>T ({tPlayers.filter((p) => interpolatePlayerPosition(p, currentTime).alive).length})</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#ffcc00]">
                    <Bomb className="w-2.5 h-2.5" />
                    <span>C4</span>
                  </span>
                </span>
                <span>
                  {focusedPlayerId
                    ? isMn
                      ? 'Сонгосон тоглогчийн зам харагдаж байна'
                      : 'Tracking focused player path'
                    : isMn
                    ? 'Тоглогч дээр дарж дагах боломжтой'
                    : 'Click any player dot to focus path'}
                </span>
              </div>
            </div>

            {/* Scrubber Bar & Event Markers */}
            <div className="space-y-2.5 pt-1">
              <div className="relative h-6 flex items-center">
                {/* Timeline Track Event Markers */}
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-[#0b0b0e] border border-[#24242b] pointer-events-none overflow-hidden">
                  <div
                    className="h-full bg-[#ff5500]"
                    style={{
                      width: `${Math.min(100, (currentTime / Math.max(1, currentRound.durationSec)) * 100)}%`,
                    }}
                  />
                </div>
                {currentRound.kills.map((k) => {
                  const pct = (k.t / Math.max(1, currentRound.durationSec)) * 100;
                  return (
                    <button
                      key={`tick-${k.id}`}
                      type="button"
                      onClick={() => setCurrentTime(Math.max(0, k.t - 1))}
                      style={{ left: `${pct}%` }}
                      title={`${formatDemoSec(k.t)} · ${k.killerName} -> ${k.victimName}`}
                      className={`absolute top-0 -translate-x-1/2 w-1.5 h-2.5 rounded-sm cursor-pointer ${
                        k.killerSide === 'CT' ? 'bg-[#38bdf8]' : 'bg-[#ff7b33]'
                      }`}
                    />
                  );
                })}
                {currentRound.bombPlantedAt !== null && (
                  <button
                    type="button"
                    onClick={() => setCurrentTime(Math.max(0, currentRound.bombPlantedAt! - 1))}
                    style={{
                      left: `${(currentRound.bombPlantedAt / Math.max(1, currentRound.durationSec)) * 100}%`,
                    }}
                    title={`Bomb Plant (${formatDemoSec(currentRound.bombPlantedAt)})`}
                    className="absolute bottom-0 -translate-x-1/2 w-2 h-2.5 rounded-sm bg-[#ef4444] cursor-pointer"
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={currentRound.durationSec}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => setCurrentTime(parseFloat(e.target.value))}
                  aria-label={isMn ? 'Үеийн цаг гүйлгэх' : 'Round playback timeline'}
                  className="relative z-10 w-full opacity-0 cursor-pointer h-6"
                />
              </div>

              {/* Playback Transport Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectRound(roundIdx - 1)}
                    disabled={roundIdx === 0}
                    className="btn-secondary p-2 rounded-lg disabled:opacity-40 cursor-pointer"
                    title={isMn ? 'Өмнөх үе' : 'Previous Round'}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTime >= currentRound.durationSec) {
                        setCurrentTime(0);
                      }
                      setIsPlaying((p) => !p);
                    }}
                    className="cta-primary px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? (isMn ? 'Зогсоох' : 'Pause') : (isMn ? 'Тоглуулах' : 'Play')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentTime(0);
                      setIsPlaying(false);
                    }}
                    className="btn-secondary p-2 rounded-lg cursor-pointer"
                    title={isMn ? 'Эхнээс эхлэх' : 'Restart Round'}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectRound(roundIdx + 1)}
                    disabled={roundIdx >= timeline.rounds.length - 1}
                    className="btn-secondary p-2 rounded-lg disabled:opacity-40 cursor-pointer"
                    title={isMn ? 'Дараагийн үе' : 'Next Round'}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="ml-2 text-xs font-mono-tabular text-[#cbd5e1]">
                    {formatDemoSec(currentTime)} / {formatDemoSec(currentRound.durationSec)}
                  </span>
                </div>

                {/* Speed Control */}
                <div className="segmented-shell flex items-center gap-0.5">
                  {([0.5, 1, 2, 4] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        playbackSpeed === spd
                          ? 'bg-[#ff5500] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Save Tactical Bookmark Row */}
            <form
              onSubmit={handleAddBookmark}
              className="pt-3 border-t border-[#222229] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                value={bookmarkNote}
                onChange={(e) => setBookmarkNote(e.target.value)}
                maxLength={80}
                placeholder={
                  isMn
                    ? `R${currentRound.roundNumber} (${formatDemoSec(currentTime)}) тэмдэглэл бичих...`
                    : `Tag moment at R${currentRound.roundNumber} (${formatDemoSec(currentTime)})...`
                }
                className="input-arena flex-1 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="btn-secondary px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#ffcc00]" />
                <span>{isMn ? 'Агшин хадгалах' : 'Bookmark Moment'}</span>
              </button>
            </form>
          </section>

          {/* Right: Live Squad Positions & Synchronized Round Events */}
          <aside className="lg:col-span-5 space-y-4">
            {/* Round Summary & Team Roster State */}
            <section className="surface-panel p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#222229]">
                <div>
                  <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                    {isMn ? `Үе ${currentRound.roundNumber}` : `Round ${currentRound.roundNumber}`} ·{' '}
                    <span className="text-white font-semibold">
                      {currentRound.scoreAAfter} : {currentRound.scoreBAfter}
                    </span>
                  </div>
                  <div className="font-display text-sm font-bold text-white mt-0.5">
                    {currentRound.winnerTeamSide === 'A' ? timeline.teamAName : timeline.teamBName}{' '}
                    <span
                      className={
                        currentRound.winnerRoleSide === 'CT' ? 'text-[#38bdf8]' : 'text-[#ff5500]'
                      }
                    >
                      ({currentRound.winnerRoleSide})
                    </span>
                  </div>
                </div>
                <div className="text-right text-[11px] text-[#cbd5e1]">
                  {currentRound.winReason === 'bomb_defused'
                    ? isMn
                      ? 'Бөмбөг саармагжуулсан'
                      : 'Bomb Defused'
                    : currentRound.winReason === 'bomb_exploded'
                    ? isMn
                      ? 'Бөмбөг дэлбэрсэн'
                      : 'Bomb Detonated'
                    : isMn
                    ? 'Өрсөлдөгчийг устгасан'
                    : 'Elimination'}
                </div>
              </div>

              {/* CT Side Roster */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#38bdf8]">
                  <span>
                    CT · {ctPlayers[0]?.teamSide === 'A' ? timeline.teamAName : timeline.teamBName}
                  </span>
                  <span className="font-mono-tabular text-[#94a3b8]">
                    {isMn ? 'Зэвсэг / Мөнгө' : 'Loadout'}
                  </span>
                </div>
                <div className="divide-y divide-[#1e1e24] rounded-lg bg-[#0b0b0e] border border-[#222229]">
                  {ctPlayers.map((p) => {
                    const st = interpolatePlayerPosition(p, currentTime);
                    const killsInRound = currentRound.kills.filter(
                      (k) => k.killerId === p.playerId && k.t <= currentTime
                    ).length;
                    const isFocused = focusedPlayerId === p.playerId;
                    return (
                      <button
                        key={p.playerId}
                        type="button"
                        onClick={() =>
                          setFocusedPlayerId((cur) => (cur === p.playerId ? null : p.playerId))
                        }
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors ${
                          isFocused ? 'bg-[#0e1b26]' : 'hover:bg-[#14141a]'
                        } ${!st.alive ? 'opacity-45' : ''}`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              st.alive ? 'bg-[#38bdf8]' : 'bg-[#52525b]'
                            }`}
                          />
                          <span className="font-semibold text-white truncate">{p.username}</span>
                          {killsInRound > 0 && (
                            <span className="font-mono-tabular text-[10px] text-[#60d480]">
                              {killsInRound}K
                            </span>
                          )}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#94a3b8] shrink-0">
                          {p.weapon} · ${p.money}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* T Side Roster */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#ff5500]">
                  <span>
                    T · {tPlayers[0]?.teamSide === 'A' ? timeline.teamAName : timeline.teamBName}
                  </span>
                  <span className="font-mono-tabular text-[#94a3b8]">
                    {isMn ? 'Зэвсэг / Мөнгө' : 'Loadout'}
                  </span>
                </div>
                <div className="divide-y divide-[#1e1e24] rounded-lg bg-[#0b0b0e] border border-[#222229]">
                  {tPlayers.map((p) => {
                    const st = interpolatePlayerPosition(p, currentTime);
                    const killsInRound = currentRound.kills.filter(
                      (k) => k.killerId === p.playerId && k.t <= currentTime
                    ).length;
                    const isFocused = focusedPlayerId === p.playerId;
                    return (
                      <button
                        key={p.playerId}
                        type="button"
                        onClick={() =>
                          setFocusedPlayerId((cur) => (cur === p.playerId ? null : p.playerId))
                        }
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors ${
                          isFocused ? 'bg-[#21150e]' : 'hover:bg-[#14141a]'
                        } ${!st.alive ? 'opacity-45' : ''}`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              st.alive ? 'bg-[#ff5500]' : 'bg-[#52525b]'
                            }`}
                          />
                          <span className="font-semibold text-white truncate">{p.username}</span>
                          {p.hasBomb && st.alive && (
                            <Bomb className="w-3 h-3 text-[#ffcc00] shrink-0" />
                          )}
                          {killsInRound > 0 && (
                            <span className="font-mono-tabular text-[10px] text-[#60d480]">
                              {killsInRound}K
                            </span>
                          )}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#94a3b8] shrink-0">
                          {p.weapon} · ${p.money}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Chronological Round Kill & Utility Feed */}
            <section className="surface-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#ff5500]" />
                  <span>{isMn ? 'Үеийн үйл явдлын хөтөч' : 'Round Event Feed'}</span>
                </h3>
                <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                  {isMn ? 'Дараад үсрэх' : 'Click to jump'}
                </span>
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-[#1e1e24] rounded-lg bg-[#0b0b0e] border border-[#222229]">
                {roundEvents.map((ev) => {
                  const passed = currentTime >= ev.t;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setCurrentTime(Math.max(0, ev.t - 1.2));
                        setIsPlaying(true);
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs cursor-pointer transition-colors hover:bg-[#15151c] ${
                        passed ? 'opacity-100' : 'opacity-55'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`font-semibold truncate ${ev.accent}`}>{ev.label}</div>
                        <div className="text-[11px] text-[#94a3b8] truncate">{ev.sublabel}</div>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#cbd5e1] shrink-0">
                        {formatDemoSec(ev.t)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Saved Tactical Bookmarks */}
            {matchBookmarks.length > 0 && (
              <section className="surface-panel p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[#ffcc00]" />
                    <span>{isMn ? 'Хадгалсан тэмдэглэлүүд' : 'Saved Review Bookmarks'}</span>
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
                    {matchBookmarks.length}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {matchBookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-[#222229] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleJumpToTime(bm.roundNumber, bm.timeSec)}
                        className="flex-1 text-left min-w-0 cursor-pointer hover:text-[#ff7b33]"
                      >
                        <div className="font-semibold text-white truncate">{bm.note}</div>
                        <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                          R{bm.roundNumber} · {formatDemoSec(bm.timeSec)} · {bm.createdAt}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBookmark(bm.id)}
                        aria-label="Delete bookmark"
                        className="p-1.5 text-[#64748b] hover:text-[#ef4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
