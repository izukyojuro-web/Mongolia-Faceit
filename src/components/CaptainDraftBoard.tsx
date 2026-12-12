import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Crown,
  History,
  Lock,
  Shield,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'motion/react';
import { Language } from '../i18n/translations';
import { CompetitiveMatch, MatchPlayerSlot } from '../types/platform';
import { AvatarDisplay } from './AvatarDisplay';
import { RankBadge } from './RankBadge';
import { ErrorBanner } from './StateViews';

interface CaptainDraftBoardProps {
  match: CompetitiveMatch;
  language: Language;
  currentUserId?: string;
  serverOffsetMs?: number;
  draftBusyId: string | null;
  draftError: string | null;
  onDismissError: () => void;
  onDraftPlayer: (playerId: string) => Promise<void>;
}

const CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const CaptainDraftBoard: React.FC<CaptainDraftBoardProps> = ({
  match,
  language,
  currentUserId,
  serverOffsetMs = 0,
  draftBusyId,
  draftError,
  onDismissError,
  onDraftPlayer,
}) => {
  const isMn = language === 'mn';
  const isDraftPhase = match.status === 'draft';

  const teamA = match.players.filter((p) => p.teamSide === 'A');
  const teamB = match.players.filter((p) => p.teamSide === 'B');
  const draftPool = match.players
    .filter((p) => p.teamSide === null)
    .sort((a, b) => b.elo - a.elo);

  const activePlayerCount = match.players.length || 10;
  const teamTargetSize = Math.max(1, Math.floor(activePlayerCount / 2));

  const avgA = teamA.length ? Math.round(teamA.reduce((s, p) => s + p.elo, 0) / teamA.length) : 0;
  const avgB = teamB.length ? Math.round(teamB.reduce((s, p) => s + p.elo, 0) / teamB.length) : 0;

  const teamACaptainId = match.teamACaptainId || teamA[0]?.playerId;
  const teamBCaptainId = match.teamBCaptainId || teamB[0]?.playerId;
  const teamACaptain = match.players.find((p) => p.playerId === teamACaptainId) ?? teamA[0];
  const teamBCaptain = match.players.find((p) => p.playerId === teamBCaptainId) ?? teamB[0];

  const draftTurnSide: 'A' | 'B' = match.draftTurnSide === 'B' ? 'B' : 'A';
  const draftHistory = match.draftHistory ?? [];
  const draftOrder = match.draftOrder ?? [];
  const activeDraftCaptain = draftTurnSide === 'A' ? teamACaptain : teamBCaptain;

  const isCurrentUserDraftTurn = Boolean(
    currentUserId &&
      isDraftPhase &&
      ((draftTurnSide === 'A' && currentUserId === teamACaptainId) ||
        (draftTurnSide === 'B' && currentUserId === teamBCaptainId))
  );

  const isMatchCaptain = Boolean(
    currentUserId && (currentUserId === teamACaptainId || currentUserId === teamBCaptainId)
  );
  const isWaitingForOpponentCaptain = isDraftPhase && isMatchCaptain && !isCurrentUserDraftTurn;

  const turnDurationMs = match.draftTurnDurationMs || 15_000;
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    typeof match.draftTurnEndsAt === 'number'
      ? Math.max(0, match.draftTurnEndsAt - (Date.now() + serverOffsetMs))
      : turnDurationMs
  );

  useEffect(() => {
    if (!isDraftPhase || typeof match.draftTurnEndsAt !== 'number') {
      setRemainingMs(turnDurationMs);
      return;
    }
    const tick = () => {
      setRemainingMs(
        Math.max(0, (match.draftTurnEndsAt as number) - (Date.now() + serverOffsetMs))
      );
    };
    tick();
    const timerId = window.setInterval(tick, 100);
    return () => window.clearInterval(timerId);
  }, [
    isDraftPhase,
    match.draftTurnEndsAt,
    turnDurationMs,
    serverOffsetMs,
    match.draftTurnSide,
    match.draftPickIndex,
  ]);

  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progressRatio = Math.min(1, Math.max(0, remainingMs / turnDurationMs));
  const isUrgent = isDraftPhase && remainingSeconds <= 5;

  // Track players that just transitioned from Pool -> Team A/B so they flash on arrival
  const prevSidesRef = useRef<Record<string, 'A' | 'B' | null>>({});
  const [justDraftedIds, setJustDraftedIds] = useState<Record<string, 'A' | 'B'>>({});

  useEffect(() => {
    const prevSides = prevSidesRef.current;
    const newlyLanded: Record<string, 'A' | 'B'> = {};

    for (const p of match.players) {
      const oldSide = prevSides[p.playerId];
      if (oldSide === null && (p.teamSide === 'A' || p.teamSide === 'B')) {
        newlyLanded[p.playerId] = p.teamSide;
      }
      prevSides[p.playerId] = p.teamSide;
    }

    if (Object.keys(newlyLanded).length > 0) {
      setJustDraftedIds((curr) => ({ ...curr, ...newlyLanded }));
      const timer = window.setTimeout(() => {
        setJustDraftedIds((curr) => {
          const next = { ...curr };
          for (const id of Object.keys(newlyLanded)) {
            delete next[id];
          }
          return next;
        });
      }, 1250);
      return () => window.clearTimeout(timer);
    }
  }, [match.players]);

  const [poolSort, setPoolSort] = useState<'elo' | 'name'>('elo');
  const sortedPool =
    poolSort === 'name'
      ? [...draftPool].sort((a, b) => a.username.localeCompare(b.username))
      : draftPool;

  const totalPicks = Math.max(0, activePlayerCount - 2);
  const completedPicks = draftHistory.length;
  const pickSteps =
    draftOrder.length > 0
      ? draftOrder
      : Array.from({ length: totalPicks }).map((_, idx) => (idx % 2 === 0 ? 'A' : 'B'));

  const renderRosterCard = (
    slot: MatchPlayerSlot,
    side: 'A' | 'B',
    captainId?: string
  ) => {
    const isCap = slot.playerId === captainId;
    const landedSide = justDraftedIds[slot.playerId];
    const isJustLanded = landedSide === side;
    const isSideA = side === 'A';

    return (
      <motion.div
        key={slot.playerId}
        layout
        layoutId={`draft-player-${match.id}-${slot.playerId}`}
        transition={CARD_SPRING}
        className={`h-[56px] px-3.5 sm:px-4 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
          isJustLanded
            ? isSideA
              ? 'bg-[#2a160c] border-[#ff5500] shadow-[0_0_20px_-6px_rgba(255,85,0,0.65)]'
              : 'bg-[#0e202c] border-[#38bdf8] shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)]'
            : isCap
            ? isSideA
              ? 'bg-[#1f130d] border-[#ff5500]/45'
              : 'bg-[#0e1b24] border-[#38bdf8]/45'
            : 'bg-[#0b0b0d] border-[#26262b] hover:bg-[#16161b]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarDisplay src={slot.avatarUrl} alt={slot.username} size="sm" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#f1f1f1] truncate flex items-center gap-1.5">
              <span className="truncate">{slot.username}</span>
              <RankBadge elo={slot.elo} size="sm" />
            </div>
            <div className="text-[11px] text-[#a3a3a3] flex items-center gap-1.5">
              {isCap ? (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'
                  }`}
                >
                  <Crown className="w-3 h-3 shrink-0" />
                  <span>{isMn ? 'Багийн ахлагч' : 'Team Captain'}</span>
                </span>
              ) : isJustLanded ? (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'
                  }`}
                >
                  <Check className="w-3 h-3 shrink-0" />
                  <span>{isMn ? 'Сонгогдлоо' : 'Drafted'}</span>
                </span>
              ) : (
                <span>{isMn ? 'Тоглогч' : 'Roster'}</span>
              )}
            </div>
          </div>
        </div>

        <div className="text-xs font-mono-tabular text-[#d4d4d4] shrink-0 text-right">
          {slot.kills || slot.deaths ? (
            <div>
              {slot.kills}/{slot.deaths}/{slot.assists}
            </div>
          ) : null}
          <div className="text-[#f1f1f1] font-semibold">{slot.elo} ELO</div>
        </div>
      </motion.div>
    );
  };

  const renderTeamColumn = (
    teamBlock: {
      name: string;
      side: 'A' | 'B';
      list: MatchPlayerSlot[];
      avg: number;
      captainId?: string;
    },
    compact: boolean
  ) => {
    const isSideA = teamBlock.side === 'A';
    const isActiveDraftSide = isDraftPhase && draftTurnSide === teamBlock.side;
    const emptySlots = isDraftPhase
      ? Math.max(0, teamTargetSize - teamBlock.list.length)
      : 0;

    return (
      <section
        key={teamBlock.side}
        className={`surface-panel overflow-hidden transition-colors ${
          isActiveDraftSide
            ? isSideA
              ? 'border-[#ff5500] ring-1 ring-[#ff5500]/70'
              : 'border-[#38bdf8] ring-1 ring-[#38bdf8]/70'
            : ''
        }`}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between gap-2 bg-[#16161a]">
          <div className="min-w-0">
            <div className="font-display font-bold text-[#f8fafc] text-base flex items-center gap-2 min-w-0">
              <Shield
                className={`w-4 h-4 shrink-0 ${
                  isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'
                }`}
              />
              <span className="truncate">{teamBlock.name}</span>
            </div>
            <div className="text-[11px] text-[#94a3b8] flex items-center gap-1.5 mt-0.5 font-mono-tabular">
              <span>{isMn ? `Тал ${teamBlock.side}` : `Side ${teamBlock.side}`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {teamBlock.list.length}/{teamTargetSize} {isMn ? 'тоглогч' : 'players'}
              </span>
              {isActiveDraftSide && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-sans font-bold ${
                      isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'
                    }`}
                  >
                    {isMn ? 'Сонгож байна' : 'Picking Now'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div
              className={`text-xs font-mono-tabular font-bold whitespace-nowrap ${
                isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'
              }`}
            >
              {isMn ? 'Дундаж' : 'Avg'} {teamBlock.avg}
            </div>
            <div className="text-[10px] font-mono-tabular text-[#64748b]">ELO</div>
          </div>
        </div>

        <div className={`p-3 space-y-2 bg-[#0b0b0d] ${compact ? '' : 'min-h-[328px]'}`}>
          {teamBlock.list.map((slot) =>
            renderRosterCard(slot, teamBlock.side, teamBlock.captainId)
          )}

          {Array.from({ length: emptySlots }).map((_, idx) => {
            const isNextTargetSlot = isActiveDraftSide && idx === 0;
            return (
              <div
                key={`empty-${teamBlock.side}-${idx}`}
                className={`h-[56px] px-3.5 rounded-xl border border-dashed flex items-center justify-between gap-2 text-xs transition-colors ${
                  isNextTargetSlot
                    ? isSideA
                      ? 'border-[#ff5500]/65 bg-[#ff5500]/[0.06] text-[#f8fafc]'
                      : 'border-[#38bdf8]/65 bg-[#38bdf8]/[0.06] text-[#f8fafc]'
                    : 'border-[#26262b] bg-[#111114] text-[#64748b]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  <UserPlus
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isNextTargetSlot
                        ? isSideA
                          ? 'text-[#ff5500]'
                          : 'text-[#38bdf8]'
                        : 'text-[#404040]'
                    }`}
                  />
                  <span className="truncate">
                    {isNextTargetSlot
                      ? isMn
                        ? 'Дараагийн сонголт энд орно'
                        : 'Next draft pick lands here'
                      : isMn
                      ? `Слот #${teamBlock.list.length + idx + 1} хүлээгдэж байна`
                      : `Open slot #${teamBlock.list.length + idx + 1}`}
                  </span>
                </span>
                <span className="font-mono-tabular text-[11px] shrink-0">
                  #{teamBlock.list.length + idx + 1}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={`captain-draft-${match.id}`}>
        <div className="space-y-4">
          {/* Interactive Draft Turn Header & Snake Order Rail (Only during Draft Phase) */}
          <AnimatePresence initial={false}>
            {isDraftPhase && (
              <motion.section
                key="draft-header-rail"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="p-4 sm:p-5 surface-panel space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[#ff5500]" />
                      <h3 className="font-display text-lg font-bold text-[#f1f1f1]">
                        {isMn ? 'Ахлагчийн Баг Бүрдүүлэлт (Captain Draft)' : 'Captain Draft Stage'}
                      </h3>
                    </div>
                    <p className="text-xs text-[#a3a3a3] mt-0.5">
                      {isMn
                        ? `Үлдсэн ${draftPool.length} тоглогчоос ээлжлэн 1-ээр сонгоно · Ээлж бүрт 15 сек · Сүүлийн 1 тоглогч автоматаар орно`
                        : `${draftPool.length} players left · Alternating 1-by-1 picks · 15s pick clock · Final player auto-assigns`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                    <div
                      className={`px-3 py-2 rounded-xl border text-xs font-mono-tabular font-bold flex items-center gap-2 whitespace-nowrap shrink-0 ${
                        isUrgent
                          ? 'bg-[#ef4444]/15 border-[#ef4444] text-[#ef4444]'
                          : 'bg-[#0b0b0d] border-[#26262b] text-[#f8fafc]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {remainingSeconds}
                        {isMn ? ' сек' : 's'}
                      </span>
                    </div>

                    <div
                      className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 ${
                        isCurrentUserDraftTurn
                          ? draftTurnSide === 'A'
                            ? 'bg-[#ff5500] border-[#ff5500] text-white'
                            : 'bg-[#38bdf8] border-[#38bdf8] text-[#05080a]'
                          : 'bg-[#0b0b0d] border-[#26262b] text-[#cbd5e1]'
                      }`}
                    >
                      {isCurrentUserDraftTurn ? (
                        draftTurnSide === 'A' ? (
                          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        )
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0 text-[#94a3b8]" />
                      )}
                      <span>
                        {isCurrentUserDraftTurn
                          ? isMn
                            ? `Таны сонгох ээлж · Team ${draftTurnSide}`
                            : `Your Turn to Draft · Team ${draftTurnSide}`
                          : isMn
                          ? `Team ${draftTurnSide} (${activeDraftCaptain?.username ?? 'Ахлагч'}) сонгож байна`
                          : `Waiting for Team ${draftTurnSide} (${activeDraftCaptain?.username ?? 'Captain'})`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 15s Pick Timer Progress Bar & Explicit Turn Lock Notice */}
                <div className="space-y-2">
                  <div className="h-1.5 w-full rounded-full bg-[#19191d] overflow-hidden">
                    <div
                      className={`h-full w-full origin-left transition-transform duration-100 ease-linear ${
                        isUrgent
                          ? 'bg-[#ef4444]'
                          : draftTurnSide === 'A'
                          ? 'bg-[#ff5500]'
                          : 'bg-[#38bdf8]'
                      }`}
                      style={{ transform: `scaleX(${progressRatio})` }}
                    />
                  </div>
                  {isWaitingForOpponentCaptain && (
                    <div className="surface-sunken flex items-center gap-2 px-3 py-2 text-xs text-[#cbd5e1]">
                      <Lock className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                      <span>
                        {isMn
                          ? `Нөгөө багийн ахлагч (${activeDraftCaptain?.username ?? `Team ${draftTurnSide}`}) тоглогчоо сонгож дуустал таны сонголт түгжигдсэн байна.`
                          : `Draft locked until opposing captain (${activeDraftCaptain?.username ?? `Team ${draftTurnSide}`}) finishes picking.`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Alternating Pick Order Sequence Visualizer */}
                {pickSteps.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#94a3b8] font-mono-tabular">
                      <span>{isMn ? 'Ээлжийн дараалал (1-1)' : 'Alternating Pick Order (1-by-1)'}</span>
                      <span>
                        {completedPicks}/{totalPicks} {isMn ? 'сонгогдсон' : 'picked'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                      {pickSteps.map((side, idx) => {
                        const historyItem = draftHistory[idx];
                        const isCurrent = idx === completedPicks && isDraftPhase;
                        const isDone = Boolean(historyItem);
                        const isSideA = side === 'A';

                        return (
                          <div
                            key={`pick-step-${idx}`}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono-tabular flex items-center justify-between gap-1 transition-colors ${
                              isCurrent
                                ? isSideA
                                  ? 'bg-[#26140b] border-[#ff5500] text-[#f8fafc] font-bold'
                                  : 'bg-[#0e1f2b] border-[#38bdf8] text-[#f8fafc] font-bold'
                                : isDone
                                ? 'bg-[#19191d] border-[#26262b] text-[#e2e8f0]'
                                : 'bg-[#0b0b0d] border-[#1f1f24] text-[#64748b]'
                            }`}
                          >
                            <span className={isSideA ? 'text-[#ff5500]' : 'text-[#38bdf8]'}>
                              #{idx + 1} {side}
                            </span>
                            <span className="truncate max-w-[48px] text-right">
                              {historyItem ? historyItem.username : isCurrent ? '…' : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {draftError && (
                  <ErrorBanner message={draftError} onDismiss={onDismissError} />
                )}
              </motion.section>
            )}
          </AnimatePresence>

          {/* Main Arena Grid: During Draft -> 3 Columns (Team A | Pool | Team B); After Draft -> 2 Columns (Team A | Team B) */}
          <div
            className={`grid grid-cols-1 gap-5 ${
              isDraftPhase ? 'lg:grid-cols-12 items-start' : 'lg:grid-cols-2'
            }`}
          >
            {/* LEFT: TEAM A */}
            <div className={isDraftPhase ? 'lg:col-span-4 order-2 lg:order-1' : ''}>
              {renderTeamColumn(
                {
                  name: match.teamAName,
                  side: 'A',
                  list: teamA,
                  avg: avgA,
                  captainId: teamACaptainId,
                },
                !isDraftPhase
              )}
            </div>

            {/* CENTER: DRAFT PLAYER POOL (slides cards out into Team A or Team B) */}
            <AnimatePresence initial={false}>
              {isDraftPhase && (
                <motion.section
                  key="draft-pool-column"
                  layout
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                  className="lg:col-span-4 order-1 lg:order-2 surface-panel overflow-hidden"
                >
                  <div className="px-4 sm:px-5 py-3.5 border-b border-[#26262b] flex items-center justify-between gap-2 bg-[#16161a]">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[#f8fafc] text-base flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#ff5500] shrink-0" />
                        <span>{isMn ? 'Тоглогчдын Сан' : 'Player Pool'}</span>
                      </div>
                      <div className="text-[11px] text-[#94a3b8] font-mono-tabular mt-0.5">
                        {draftPool.length} {isMn ? 'сонгогдоогүй' : 'available'}
                      </div>
                    </div>

                    <div className="segmented-shell flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPoolSort('elo')}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          poolSort === 'elo'
                            ? 'bg-[#19191d] text-[#f8fafc]'
                            : 'text-[#64748b] hover:text-[#e2e8f0]'
                        }`}
                      >
                        ELO
                      </button>
                      <button
                        type="button"
                        onClick={() => setPoolSort('name')}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                          poolSort === 'name'
                            ? 'bg-[#19191d] text-[#f8fafc]'
                            : 'text-[#64748b] hover:text-[#e2e8f0]'
                        }`}
                      >
                        A–Z
                      </button>
                    </div>
                  </div>

                  <div className="p-3 space-y-2 bg-[#0b0b0d] min-h-[260px]">
                    {sortedPool.map((slot) => {
                      const isPicking = draftBusyId === slot.playerId;
                      const isSideA = draftTurnSide === 'A';
                      return (
                        <motion.div
                          key={slot.playerId}
                          layout
                          layoutId={`draft-player-${match.id}-${slot.playerId}`}
                          transition={CARD_SPRING}
                          whileHover={
                            isCurrentUserDraftTurn
                              ? { y: -1 }
                              : undefined
                          }
                          className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                            isCurrentUserDraftTurn
                              ? 'bg-[#131316] border-[#2b2b33] hover:border-[#ff5500]/70'
                              : 'bg-[#111114] border-[#26262b]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarDisplay src={slot.avatarUrl} alt={slot.username} size="sm" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#f8fafc] truncate flex items-center gap-1.5">
                                <span className="truncate">{slot.username}</span>
                                <RankBadge elo={slot.elo} size="sm" />
                              </div>
                              <div className="text-[11px] font-mono-tabular text-[#94a3b8]">
                                {slot.elo} ELO
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!isCurrentUserDraftTurn || Boolean(draftBusyId)}
                            onClick={() => void onDraftPlayer(slot.playerId)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                              isCurrentUserDraftTurn
                                ? isSideA
                                  ? 'cta-primary bg-[#ff5500] hover:bg-[#ff6a1f] text-white cursor-pointer disabled:opacity-60'
                                  : 'bg-[#38bdf8] hover:bg-[#5ccbfa] text-[#05080a] cursor-pointer disabled:opacity-60'
                                : 'bg-[#19191d] border border-[#26262b] text-[#64748b] opacity-75 cursor-not-allowed'
                            }`}
                          >
                            {isSideA && isCurrentUserDraftTurn && (
                              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {!isCurrentUserDraftTurn && (
                              <Lock className="w-3 h-3 shrink-0" />
                            )}
                            <span>
                              {isPicking
                                ? isMn
                                  ? 'Сонгож...'
                                  : 'Picking...'
                                : isCurrentUserDraftTurn
                                ? isMn
                                  ? `Баг ${draftTurnSide}`
                                  : `Draft ${draftTurnSide}`
                                : isMn
                                ? 'Хүлээх'
                                : 'Locked'}
                            </span>
                            {!isSideA && isCurrentUserDraftTurn && (
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        </motion.div>
                      );
                    })}
                  </div>

                  {draftHistory.length > 0 && (
                    <div className="px-4 py-3 border-t border-[#26262b] bg-[#16161a] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#94a3b8]">
                        <History className="w-3.5 h-3.5 text-[#ff5500]" />
                        <span>{isMn ? 'Сонголтын түүх' : 'Recent Picks'}</span>
                      </div>
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {[...draftHistory].reverse().map((entry) => (
                          <div
                            key={`${entry.playerId}-${entry.pickNumber}`}
                            className="text-[11px] font-mono-tabular text-[#d4d4d4] flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              #{entry.pickNumber} {entry.byUsername} →{' '}
                              <strong
                                className={
                                  entry.side === 'A' ? 'text-[#ff5500]' : 'text-[#38bdf8]'
                                }
                              >
                                {entry.username}
                              </strong>
                            </span>
                            <span className="text-[#737373] shrink-0">Side {entry.side}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.section>
              )}
            </AnimatePresence>

            {/* RIGHT: TEAM B */}
            <div className={isDraftPhase ? 'lg:col-span-4 order-3' : ''}>
              {renderTeamColumn(
                {
                  name: match.teamBName,
                  side: 'B',
                  list: teamB,
                  avg: avgB,
                  captainId: teamBCaptainId,
                },
                !isDraftPhase
              )}
            </div>
          </div>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
};
