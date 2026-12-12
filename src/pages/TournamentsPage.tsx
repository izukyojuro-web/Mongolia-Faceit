import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  LogOut,
  ShieldAlert,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { getModeMeta, TournamentRound } from '../types/platform';
import { EmptyState, ErrorBanner } from '../components/StateViews';

export const TournamentsPage: React.FC = () => {
  const {
    language,
    tournaments,
    teams,
    players,
    currentUser,
    registerTeamForTournament,
    unregisterTeamFromTournament,
    registerSoloForTournament,
    unregisterSoloFromTournament,
    setActiveMatchById,
    setActivePage,
    openPlayerProfile,
  } = usePlatform();

  const isMn = language === 'mn';
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'live' | 'completed'>('all');
  const [expandedRulesId, setExpandedRulesId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const userTeam = teams.find((t) => t.id === currentUser?.teamId) ?? null;

  const visibleTournaments = tournaments.filter((t) =>
    statusFilter === 'all' ? true : t.status === statusFilter
  );

  const summary = useMemo(() => {
    const activeCount = tournaments.filter(
      (t) => t.status === 'open' || t.status === 'live'
    ).length;
    const totalTeams = tournaments.reduce((sum, t) => sum + t.registeredTeamIds.length, 0);
    return {
      total: tournaments.length,
      activeCount,
      totalTeams,
    };
  }, [tournaments]);

  const handleRegister = async (tourId: string) => {
    setError(null);
    setSuccess(null);
    if (!currentUser) {
      setError(
        isMn
          ? 'Тэмцээнд бүртгүүлэхийн тулд эхлээд нэвтэрнэ үү.'
          : 'Sign in first to register your team for a tournament.'
      );
      return;
    }
    if (!userTeam) {
      setError(
        isMn
          ? 'Баг бүртгүүлэхийн тулд эхлээд Багууд хэсэгт баг үүсгэх эсвэл нэгдэнэ үү.'
          : 'Join or create a team on the Teams page before registering.'
      );
      return;
    }
    const res = await registerTeamForTournament(tourId);
    if (!res.ok) {
      setError(res.error ?? (isMn ? 'Бүртгүүлж чадсангүй.' : 'Could not register team.'));
    } else {
      setSuccess(
        isMn
          ? `${userTeam.name} багийн бүртгэл амжилттай илгээгдлээ.`
          : `${userTeam.name} tournament registration submitted.`
      );
    }
  };

  const handleUnregister = async (tourId: string) => {
    setError(null);
    setSuccess(null);
    const res = await unregisterTeamFromTournament(tourId);
    if (!res.ok) {
      setError(res.error ?? (isMn ? 'Бүртгэл цуцалж чадсангүй.' : 'Could not withdraw team.'));
    } else {
      setSuccess(
        isMn ? 'Багийн тэмцээний бүртгэлийг цуцаллаа.' : 'Team withdrawn from tournament.'
      );
    }
  };

  const handleSoloRegister = async (tourId: string) => {
    setError(null);
    setSuccess(null);
    if (!currentUser) {
      setError(
        isMn
          ? 'Ганцаарчилсан бүртгэл хийхийн тулд эхлээд нэвтэрнэ үү.'
          : 'Sign in first to register solo for this tournament.'
      );
      return;
    }
    const res = await registerSoloFromTournamentSafe(tourId, true);
    if (!res.ok) {
      setError(res.error ?? (isMn ? 'Бүртгэл амжилтгүй.' : 'Could not register solo.'));
    } else {
      setSuccess(
        isMn ? 'Та тэмцээнд чөлөөт тоглогчоор бүртгэгдлээ.' : 'Registered as solo free-agent participant.'
      );
    }
  };

  const handleSoloUnregister = async (tourId: string) => {
    setError(null);
    setSuccess(null);
    const res = await registerSoloFromTournamentSafe(tourId, false);
    if (!res.ok) {
      setError(res.error ?? (isMn ? 'Цуцалж чадсангүй.' : 'Could not withdraw solo entry.'));
    } else {
      setSuccess(isMn ? 'Ганцаарчилсан бүртгэлийг цуцаллаа.' : 'Withdrew solo registration.');
    }
  };

  const registerSoloFromTournamentSafe = (tourId: string, join: boolean) =>
    join ? registerSoloForTournament(tourId) : unregisterSoloFromTournament(tourId);

  const getTeamLabel = (teamId: string | null): string => {
    if (!teamId) return 'TBD';
    const found = teams.find((t) => t.id === teamId);
    return found ? `[${found.tag}] ${found.name}` : 'Unknown Team';
  };

  const renderBracketTree = (tourId: string, label: string, rounds: TournamentRound[]) => {
    if (rounds.length === 0) return null;
    return (
      <div className="pt-4 border-t border-[#26262b] space-y-3">
        <div className="text-xs font-display font-bold uppercase tracking-wider text-[#FFFFFF]">
          {label}
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="flex gap-4 min-w-max">
            {rounds.map((round, rIdx) => (
              <div key={`${tourId}-${label}-r-${rIdx}`} className="w-64 space-y-2.5 shrink-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF5500] px-1">
                  {round.name}
                </div>
                <div className="space-y-2.5">
                  {round.matchups.map((mu) => {
                    const teamAWon = Boolean(
                      mu.winnerTeamId && mu.teamAId && mu.winnerTeamId === mu.teamAId
                    );
                    const teamBWon = Boolean(
                      mu.winnerTeamId && mu.teamBId && mu.winnerTeamId === mu.teamBId
                    );
                    return (
                      <div
                        key={mu.id}
                        className="rounded-xl bg-[#0b0b0d] border border-[#26262b] overflow-hidden text-xs shadow-sm"
                      >
                        <div
                          className={`px-3 py-2 flex items-center justify-between gap-2 border-b border-[#1d1d22] ${
                            teamAWon ? 'bg-[#0e1f12] text-[#60d480] font-bold' : 'text-[#FFFFFF]'
                          }`}
                        >
                          <span className="truncate">{getTeamLabel(mu.teamAId)}</span>
                          <span className="font-mono-tabular shrink-0">
                            {mu.scoreA !== null && mu.scoreA !== undefined ? mu.scoreA : '-'}
                          </span>
                        </div>
                        <div
                          className={`px-3 py-2 flex items-center justify-between gap-2 ${
                            teamBWon ? 'bg-[#0e1f12] text-[#60d480] font-bold' : 'text-[#FFFFFF]'
                          }`}
                        >
                          <span className="truncate">
                            {mu.teamBId
                              ? getTeamLabel(mu.teamBId)
                              : mu.status === 'completed'
                              ? 'BYE'
                              : 'TBD'}
                          </span>
                          <span className="font-mono-tabular shrink-0">
                            {mu.scoreB !== null && mu.scoreB !== undefined ? mu.scoreB : '-'}
                          </span>
                        </div>
                        {mu.matchId && (
                          <div className="px-3 py-1.5 bg-[#131316] border-t border-[#1d1d22] flex items-center justify-between">
                            <span className="text-[11px] capitalize text-[#94a3b8]">
                              {mu.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (!mu.matchId) return;
                                setActiveMatchById(mu.matchId);
                                setActivePage('play');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF5500] hover:text-[#ff6a1f] cursor-pointer whitespace-nowrap"
                            >
                              <span>{isMn ? 'Матч харах' : 'Inspect Match'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-overline text-[#FF5500] mb-1">
            {isMn ? 'ТЭМЦЭЭН & ЦОМ' : 'TOURNAMENT HUB'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] tracking-tight">
            {isMn ? 'Монголын Тэмцээнүүд' : 'Mongolia Tournaments'}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
            {isMn
              ? 'Монголын Standoff 2-ын 8, 16, 32 багийн Single & Double Elimination тэмцээнүүд'
              : "8, 16 & 32-team Single and Double Elimination custom-room brackets for Mongolia's Standoff 2 scene"}
          </p>
        </div>

        <div className="segmented-shell inline-flex items-center gap-1 self-start">
          {(
            [
              { id: 'all', label: isMn ? 'Бүгд' : 'All' },
              { id: 'open', label: isMn ? 'Нээлттэй' : 'Open' },
              { id: 'live', label: isMn ? 'Явагдаж буй' : 'Live' },
              { id: 'completed', label: isMn ? 'Дууссан' : 'Completed' },
            ] as const
          ).map((status) => (
            <button
              key={status.id}
              type="button"
              onClick={() => setStatusFilter(status.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === status.id
                  ? 'bg-[#FF5500] text-white'
                  : 'text-[#94a3b8] hover:text-[#FFFFFF]'
              }`}
            >
              {status.label}
            </button>
          ))}
        </div>
      </header>

      {/* Architectural Tournament Summary Ribbon */}
      <section className="surface-panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#222228] overflow-hidden">
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Нийт тэмцээн' : 'Total Tournaments'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#FFFFFF] mt-1">
            {summary.total}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Нээлттэй & Явагдаж буй' : 'Open & Live Brackets'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#FF5500] mt-1">
            {summary.activeCount}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Бүртгэгдсэн багийн оролцоо' : 'Registered Team Slots'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#60d480] mt-1">
            {summary.totalTeams}
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {success && (
        <div className="px-4 py-3 rounded-xl bg-[#0e1b10] border border-[#60d480]/30 text-xs text-[#60d480] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {visibleTournaments.length === 0 ? (
        <EmptyState
          title={
            tournaments.length === 0
              ? isMn
                ? 'Одоогоор зарлагдсан тэмцээн алга'
                : 'No Tournaments Published Yet'
              : isMn
              ? 'Энэ ангилалд тэмцээн алга'
              : 'No Tournaments Match This Filter'
          }
          description={
            tournaments.length === 0
              ? isMn
                ? 'Админ шинэ улирлын цом эсвэл 5v5 тэмцээн зарлахад энд харагдана.'
                : 'New Mongolia seasonal cups and elimination brackets will appear here once published.'
              : isMn
              ? 'Өөр төлөв сонгож шалгана уу.'
              : 'Try switching the tournament status filter above.'
          }
          actionLabel={statusFilter !== 'all' ? (isMn ? 'Бүгдийг харах' : 'Show All') : undefined}
          onAction={statusFilter !== 'all' ? () => setStatusFilter('all') : undefined}
        />
      ) : (
        <div className="space-y-5">
          {visibleTournaments.map((tour) => {
            const registered = userTeam ? tour.registeredTeamIds.includes(userTeam.id) : false;
            const pendingApproval = userTeam
              ? (tour.pendingTeamIds ?? []).includes(userTeam.id)
              : false;
            const dqEntry = userTeam
              ? (tour.disqualifiedTeams ?? []).find((d) => d.teamId === userTeam.id) ?? null
              : null;
            const soloRegistered = currentUser
              ? (tour.soloPlayerIds ?? []).includes(currentUser.id)
              : false;

            const regMode = tour.registrationMode ?? 'team';
            const allowsTeamReg = regMode === 'team' || regMode === 'both';
            const allowsSoloReg = regMode === 'solo' || regMode === 'both';

            const registeredTeams = tour.registeredTeamIds
              .map((id) => teams.find((t) => t.id === id))
              .filter((t): t is NonNullable<typeof t> => Boolean(t));
            const soloPlayers = (tour.soloPlayerIds ?? [])
              .map((id) => players.find((p) => p.id === id))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));

            const championTeam = tour.championTeamId
              ? teams.find((t) => t.id === tour.championTeamId) ?? null
              : null;
            const mvpPlayer = tour.mvpPlayerId
              ? players.find((p) => p.id === tour.mvpPlayerId) ?? null
              : null;

            const bracketRounds = tour.bracketRounds ?? [];
            const lowerRounds = tour.lowerBracketRounds ?? [];
            const isDoubleElim = tour.bracketType === 'double_elimination';
            const rulesExpanded = expandedRulesId === tour.id;

            return (
              <section
                key={tour.id}
                className="surface-panel relative overflow-hidden p-5 sm:p-6 space-y-5"
              >
                {(tour.status === 'live' || tour.status === 'open') && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 inset-x-0 h-[2px] ${
                      tour.status === 'live' ? 'bg-[#FF5500]' : 'bg-[#60d480]'
                    }`}
                  />
                )}

                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <AvatarDisplay
                      src={tour.logoUrl || 'svg:ember'}
                      alt={tour.title}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94a3b8] mb-1">
                        <span
                          className={`uppercase font-bold ${
                            tour.status === 'live'
                              ? 'text-[#FF5500]'
                              : tour.status === 'open'
                              ? 'text-[#60d480]'
                              : 'text-[#94a3b8]'
                          }`}
                        >
                          {tour.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{isDoubleElim ? 'Double Elimination' : 'Single Elimination'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tour.format}</span>
                        {tour.mode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FFFFFF] font-semibold">
                              {getModeMeta(tour.mode, language).label}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <Calendar className="w-3 h-3" />
                          {new Date(tour.startsAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF]">
                        {tour.title}
                      </h2>
                      {tour.description && (
                        <p className="text-xs sm:text-sm text-[#94a3b8] mt-1 max-w-2xl leading-relaxed">
                          {tour.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#94a3b8] mt-3 font-mono-tabular">
                        <span className="px-2 py-0.5 rounded bg-[#ffcc00]/10 border border-[#ffcc00]/25 text-[#ffcc00] font-bold">
                          {isMn ? 'Шагнал:' : 'Prize:'} {tour.prizePool}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span>
                            {isMn ? 'Багууд:' : 'Squads:'}{' '}
                            <strong className="text-[#FFFFFF]">
                              {tour.registeredTeamIds.length}/{tour.maxTeams}
                            </strong>
                          </span>
                          <span className="w-16 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block align-middle">
                            <span
                              className="block h-full bg-[#FF5500]"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (tour.registeredTeamIds.length / Math.max(1, tour.maxTeams)) * 100
                                  )
                                )}%`,
                              }}
                            />
                          </span>
                        </span>
                        {tour.requireApproval && (tour.pendingTeamIds?.length ?? 0) > 0 && (
                          <>
                            <span className="text-[#40404a]">·</span>
                            <span className="text-[#ffcc00]">
                              {tour.pendingTeamIds!.length}{' '}
                              {isMn ? 'баталгаажуулалт хүлээж буй' : 'pending approval'}
                            </span>
                          </>
                        )}
                        {allowsSoloReg && (
                          <>
                            <span className="text-[#40404a]">·</span>
                            <span>
                              {isMn ? 'Ганцаарчилсан:' : 'Solo Pool:'}{' '}
                              <strong className="text-[#FFFFFF]">{soloPlayers.length}</strong>
                            </span>
                          </>
                        )}
                        {tour.registrationDeadline && (
                          <>
                            <span className="text-[#40404a]">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-[#FF5500]" />
                              {isMn ? 'Бүртгэл хаах:' : 'Deadline:'}{' '}
                              {new Date(tour.registrationDeadline).toLocaleDateString()}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {tour.rules && (
                      <button
                        type="button"
                        onClick={() => setExpandedRulesId(rulesExpanded ? null : tour.id)}
                        className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#FF5500]" />
                        <span>{isMn ? 'Дүрэм' : 'Rules'}</span>
                        {rulesExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {tour.status === 'open' && allowsTeamReg && (
                      <>
                        {!userTeam && (
                          <button
                            type="button"
                            onClick={() => setActivePage('teams')}
                            className="btn-secondary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {isMn ? 'Эхлээд багт орно уу' : 'Join a Team'}
                          </button>
                        )}
                        {userTeam && dqEntry ? (
                          <span className="px-3.5 py-2 rounded-lg bg-[#ef4444]/10 border border-[#ef4444]/35 text-xs font-bold text-[#fca5a5] whitespace-nowrap">
                            {isMn ? 'Хасагдсан (DQ)' : 'Disqualified'}
                          </span>
                        ) : userTeam && pendingApproval ? (
                          <>
                            <span className="px-3.5 py-2 rounded-lg bg-[#1c1507] border border-[#ffcc00]/40 text-xs font-bold text-[#ffcc00] whitespace-nowrap">
                              {isMn ? 'Зөвшөөрөл хүлээж байна' : 'Pending Approval'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleUnregister(tour.id)}
                              className="btn-danger-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>{isMn ? 'Цуцлах' : 'Withdraw'}</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={registered || !userTeam}
                              onClick={() => void handleRegister(tour.id)}
                              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                registered
                                  ? 'bg-[#0f1f0f] border border-[#60d480]/35 text-[#60d480] cursor-default'
                                  : 'cta-primary bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white cursor-pointer'
                              }`}
                            >
                              {registered
                                ? isMn
                                  ? 'Бүртгэгдсэн'
                                  : 'Team Registered'
                                : isMn
                                ? 'Баг бүртгүүлэх'
                                : 'Register Team'}
                            </button>
                            {registered && (
                              <button
                                type="button"
                                onClick={() => void handleUnregister(tour.id)}
                                className="btn-danger-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>{isMn ? 'Бүртгэл цуцлах' : 'Withdraw'}</span>
                              </button>
                            )}
                          </>
                        )}
                      </>
                    )}

                    {tour.status === 'open' && allowsSoloReg && (
                      <button
                        type="button"
                        onClick={() =>
                          void (soloRegistered
                            ? handleSoloUnregister(tour.id)
                            : handleSoloRegister(tour.id))
                        }
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                          soloRegistered
                            ? 'bg-[#0f1f0f] border-[#60d480]/35 text-[#60d480]'
                            : 'bg-[#19191d] hover:bg-[#232329] border-[#26262b] text-[#FFFFFF]'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5 text-[#FF5500]" />
                        <span>
                          {soloRegistered
                            ? isMn
                              ? 'Solo бүртгэл цуцлах'
                              : 'Leave Solo Pool'
                            : isMn
                            ? 'Solo бүртгүүлэх'
                            : 'Register Solo'}
                        </span>
                      </button>
                    )}

                    {tour.status !== 'open' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94a3b8] whitespace-nowrap">
                        <Trophy className="w-4 h-4 text-[#FF5500]" />
                        {tour.status === 'live'
                          ? isMn
                            ? 'Явагдаж байна'
                            : 'Matches Underway'
                          : isMn
                          ? 'Өндөрлөсөн'
                          : 'Bracket Concluded'}
                      </span>
                    )}
                  </div>
                </div>

                {rulesExpanded && tour.rules && (
                  <div className="pt-4 border-t border-[#26262b] text-xs text-[#e2e8f0] whitespace-pre-wrap leading-relaxed">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF5500] mb-1.5">
                      {isMn ? 'Тэмцээний дүрэм' : 'Official Tournament Rules'}
                    </div>
                    {tour.rules}
                  </div>
                )}

                {(championTeam || mvpPlayer) && (
                  <div className="pt-4 border-t border-[#26262b] flex flex-wrap gap-6 text-xs">
                    {championTeam && (
                      <div className="flex items-center gap-2.5">
                        <Award className="w-4 h-4 text-[#ffcc00] shrink-0" />
                        <span className="text-[#94a3b8]">
                          {isMn ? 'Аварга баг:' : 'Champion:'}
                        </span>
                        <strong className="font-display text-sm text-[#ffcc00]">
                          [{championTeam.tag}] {championTeam.name}
                        </strong>
                      </div>
                    )}
                    {mvpPlayer && (
                      <button
                        type="button"
                        onClick={() => openPlayerProfile(mvpPlayer.id)}
                        className="flex items-center gap-2.5 text-left cursor-pointer hover:text-[#FF5500]"
                      >
                        <Trophy className="w-4 h-4 text-[#FF5500] shrink-0" />
                        <span className="text-[#94a3b8]">
                          {isMn ? 'Тэмцээний MVP:' : 'MVP:'}
                        </span>
                        <strong className="font-display text-sm text-[#FFFFFF]">
                          {mvpPlayer.username}
                        </strong>
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-[#26262b] space-y-2 text-xs text-[#94a3b8]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#FF5500]" />
                    <span>{isMn ? 'Бүртгүүлсэн багууд:' : 'Registered Squads:'}</span>
                    {registeredTeams.length === 0 ? (
                      <span className="text-[#94a3b8]">{isMn ? 'Одоогоор алга' : 'None yet'}</span>
                    ) : (
                      registeredTeams.map((t, i) => (
                        <span key={t.id} className="text-[#FFFFFF] font-semibold">
                          [{t.tag}] {t.name}
                          {i < registeredTeams.length - 1 ? ',' : ''}
                        </span>
                      ))
                    )}
                  </div>
                  {soloPlayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#202026]">
                      <UserPlus className="w-3.5 h-3.5 text-[#FF5500]" />
                      <span>{isMn ? 'Solo тоглогчид:' : 'Solo Agents:'}</span>
                      {soloPlayers.map((p, i) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => openPlayerProfile(p.id)}
                          className="text-[#FFFFFF] hover:text-[#FF5500] font-semibold cursor-pointer"
                        >
                          {p.username}
                          {i < soloPlayers.length - 1 ? ',' : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {(tour.disqualifiedTeams?.length ?? 0) > 0 && (
                  <div className="pt-4 border-t border-[#26262b] space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#ff8a8a]">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Тэмцээнээс хасагдсан багууд' : 'Disqualified Teams'}</span>
                    </div>
                    {tour.disqualifiedTeams!.map((dq) => (
                      <div
                        key={dq.teamId}
                        className="text-[#e2e8f0] flex flex-wrap items-center gap-1.5"
                      >
                        <AlertTriangle className="w-3 h-3 text-[#ff2b2b] shrink-0" />
                        <strong className="text-[#FFFFFF]">{getTeamLabel(dq.teamId)}</strong>
                        <span>— {dq.reason}</span>
                        <span className="text-[#94a3b8]">({dq.byUsername})</span>
                      </div>
                    ))}
                  </div>
                )}

                {renderBracketTree(
                  tour.id,
                  isDoubleElim
                    ? isMn
                      ? 'Дээд хүснэгт & Их финал (Upper Bracket & Grand Final)'
                      : 'Upper Bracket & Grand Final'
                    : isMn
                    ? 'Тэмцээний хүснэгт (Single Elimination Bracket)'
                    : 'Tournament Bracket',
                  bracketRounds
                )}

                {isDoubleElim &&
                  renderBracketTree(
                    tour.id,
                    isMn ? 'Доод хүснэгт (Lower Bracket)' : 'Lower Bracket',
                    lowerRounds
                  )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
