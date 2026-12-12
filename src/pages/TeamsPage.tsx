import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Crown,
  Edit3,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { AVATAR_PRESETS } from '../data/gameAssets';
import { usePlatform } from '../context/PlatformContext';
import { processAvatarFile } from '../lib/avatarUpload';
import { TeamJoinRequest, TeamRole, isOwnerAdmin, isStaffMember } from '../types/platform';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { EmptyState, ErrorBanner } from '../components/StateViews';

export const TeamsPage: React.FC = () => {
  const {
    language,
    currentUser,
    teams,
    teamInvites,
    teamJoinRequests,
    players,
    matches,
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
    openPlayerProfile,
    setActivePage,
    setActiveMatchById,
  } = usePlatform();

  const isMn = language === 'mn';
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [region, setRegion] = useState('Ulaanbaatar');
  const [description, setDescription] = useState('');
  const [emblemUrl, setEmblemUrl] = useState(AVATAR_PRESETS[1].url);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [teamSearch, setTeamSearch] = useState('');
  const [sortBy, setSortBy] = useState<'avgElo' | 'wins'>('avgElo');
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editEmblem, setEditEmblem] = useState('');
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);
  const [inviteInputs, setInviteInputs] = useState<Record<string, string>>({});
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [busyJoinTeamId, setBusyJoinTeamId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const incomingInvites = useMemo(
    () =>
      currentUser
        ? teamInvites.filter(
            (inv) => inv.status === 'pending' && inv.inviteeId === currentUser.id
          )
        : [],
    [teamInvites, currentUser]
  );

  const myPendingRequestByTeamId = useMemo(() => {
    const map = new Map<string, TeamJoinRequest>();
    if (!currentUser) return map;
    for (const jr of teamJoinRequests) {
      if (jr.status === 'pending' && jr.applicantId === currentUser.id) {
        map.set(jr.teamId, jr);
      }
    }
    return map;
  }, [teamJoinRequests, currentUser]);

  const pendingJoinRequestsByTeamId = useMemo(() => {
    const map = new Map<string, TeamJoinRequest[]>();
    for (const jr of teamJoinRequests) {
      if (jr.status !== 'pending') continue;
      const list = map.get(jr.teamId) ?? [];
      list.push(jr);
      map.set(jr.teamId, list);
    }
    return map;
  }, [teamJoinRequests]);

  const incomingLeaderJoinRequests = useMemo(() => {
    if (!currentUser) return [];
    const leaderTeamIds = new Set(
      teams
        .filter((t) => {
          const role = t.memberRoles?.[currentUser.id];
          return (
            t.ownerId === currentUser.id ||
            t.captainId === currentUser.id ||
            role === 'owner' ||
            role === 'captain'
          );
        })
        .map((t) => t.id)
    );
    return teamJoinRequests.filter(
      (jr) => jr.status === 'pending' && leaderTeamIds.has(jr.teamId)
    );
  }, [teamJoinRequests, teams, currentUser]);

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingLogo(true);
    const res = await processAvatarFile(file, isMn);
    setUploadingLogo(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEmblemUrl(res.dataUrl);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosenEmblem = customUrlInput.trim() || emblemUrl;
    const res = await createTeam({
      name,
      tag,
      region,
      emblemUrl: chosenEmblem,
      description: description.trim(),
    });
    if (!res.ok) {
      setError(res.error ?? (isMn ? 'Баг үүсгэж чадсангүй.' : 'Could not create team.'));
      return;
    }
    setName('');
    setTag('');
    setDescription('');
    setCustomUrlInput('');
    setShowCreate(false);
  };

  const teamsWithStats = useMemo(() => {
    const query = teamSearch.trim().toLowerCase();
    return teams
      .map((team) => {
        const members = team.memberIds
          .map((id) => players.find((p) => p.id === id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p));
        const avgElo = members.length
          ? Math.round(members.reduce((sum, m) => sum + m.elo, 0) / members.length)
          : 0;
        return { team, members, avgElo };
      })
      .filter(({ team }) => {
        if (!query) return true;
        return (
          team.name.toLowerCase().includes(query) ||
          team.tag.toLowerCase().includes(query) ||
          team.region.toLowerCase().includes(query)
        );
      })
      .sort((a, b) =>
        sortBy === 'avgElo' ? b.avgElo - a.avgElo : b.team.wins - a.team.wins
      );
  }, [teams, players, teamSearch, sortBy]);

  const squadStats = useMemo(() => {
    const totalRostered = teams.reduce((sum, t) => sum + t.memberIds.length, 0);
    const openSlots = teams.reduce((sum, t) => sum + Math.max(0, 5 - t.memberIds.length), 0);
    return {
      totalTeams: teams.length,
      totalRostered,
      openSlots,
    };
  }, [teams]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-overline text-[#ff5500] mb-1">
            {isMn ? 'КЛАН & БАГУУД' : 'COMPETITIVE SQUADS'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f1f1f1] tracking-tight">
            {isMn ? 'Өрсөлдөөнт Багууд' : 'Competitive Teams'}
          </h1>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
            {isMn
              ? 'Багийн 5v5 тоглолт болон тэмцээнд оролцох Монгол багууд'
              : 'Form 5-player Standoff 2 squads in Mongolia for Team Queue and tournaments'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {currentUser?.teamId && (
            <button
              type="button"
              onClick={() => void leaveTeam()}
              className="btn-danger-soft px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isMn ? 'Багаас гарах' : 'Leave Current Team'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="cta-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isMn ? 'Баг үүсгэх' : 'Create Team'}</span>
          </button>
        </div>
      </header>

      {/* Architectural Squad Summary Ribbon */}
      <section className="surface-panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#222228] overflow-hidden">
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Бүртгэлтэй багууд' : 'Registered Squads'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#FFFFFF] mt-1">
            {squadStats.totalTeams}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Багийн тоглогчид' : 'Rostered Players'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#FF5500] mt-1">
            {squadStats.totalRostered}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-overline text-[#94a3b8]">
            {isMn ? 'Нээлттэй сул орон тоо' : 'Open Roster Slots'}
          </div>
          <div className="font-display text-2xl font-bold font-mono-tabular text-[#60d480] mt-1">
            {squadStats.openSlots}
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {inviteSuccess && (
        <div className="px-4 py-3 rounded-xl bg-[#0e1b10] border border-[#22c55e]/30 flex items-center justify-between gap-3 text-xs text-[#86efac]">
          <span>{inviteSuccess}</span>
          <button
            type="button"
            onClick={() => setInviteSuccess(null)}
            className="text-[#86efac] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {incomingInvites.length > 0 && (
        <section className="surface-panel border-[#38bdf8]/35 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#26262b] bg-[#101822] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#38bdf8]" />
              <h2 className="font-display text-sm font-bold text-[#f8fafc]">
                {isMn ? 'Танд ирсэн багийн урилгууд' : 'Incoming Team Invites'}
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-[#38bdf8] font-bold">
              {incomingInvites.length}
            </span>
          </div>
          <div className="divide-y divide-[#1f1f24]">
            {incomingInvites.map((inv) => {
              const isBusy = busyInviteId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#f8fafc] truncate">
                      [{inv.teamTag}] {inv.teamName}
                    </div>
                    <div className="text-xs text-[#94a3b8]">
                      {isMn
                        ? `${inv.inviterUsername} таныг багтаа урилаа`
                        : `Invited by ${inv.inviterUsername}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setError(null);
                        setBusyInviteId(inv.id);
                        const res = await respondToTeamInvite(inv.id, true);
                        setBusyInviteId(null);
                        if (!res.ok) setError(res.error ?? 'Could not accept invite.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Нэгдэх' : 'Accept'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setError(null);
                        setBusyInviteId(inv.id);
                        const res = await respondToTeamInvite(inv.id, false);
                        setBusyInviteId(null);
                        if (!res.ok) setError(res.error ?? 'Could not decline invite.');
                      }}
                      className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Татгалзах' : 'Decline'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {incomingLeaderJoinRequests.length > 0 && (
        <section className="surface-panel border-[#ff5500]/35 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#26262b] bg-[#1c130d] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#ff5500]" />
              <h2 className="font-display text-sm font-bold text-[#f8fafc]">
                {isMn
                  ? 'Багт нэгдэх хүсэлтүүд (Leader баталгаажуулалт)'
                  : 'Incoming Join Requests (Leader Approval)'}
              </h2>
            </div>
            <span className="text-xs font-mono-tabular text-[#ff5500] font-bold">
              {incomingLeaderJoinRequests.length}
            </span>
          </div>
          <div className="divide-y divide-[#1f1f24]">
            {incomingLeaderJoinRequests.map((jr) => {
              const isBusy = busyRequestId === jr.id;
              return (
                <div
                  key={jr.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => openPlayerProfile(jr.applicantId)}
                    className="flex items-center gap-3 min-w-0 text-left hover:text-[#ff5500] transition-colors cursor-pointer"
                  >
                    <AvatarDisplay src={jr.applicantAvatarUrl} alt={jr.applicantUsername} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#f8fafc] truncate">
                        {jr.applicantUsername}{' '}
                        <span className="text-xs font-mono-tabular text-[#94a3b8] font-normal">
                          · {jr.applicantElo} ELO
                        </span>
                      </div>
                      <div className="text-xs text-[#94a3b8]">
                        {isMn
                          ? `[${jr.teamTag}] ${jr.teamName} багт нэгдэх хүсэлт илгээлээ`
                          : `Requested to join [${jr.teamTag}] ${jr.teamName}`}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setError(null);
                        setInviteSuccess(null);
                        setBusyRequestId(jr.id);
                        const res = await respondToTeamJoinRequest(jr.id, true);
                        setBusyRequestId(null);
                        if (!res.ok) {
                          setError(
                            res.error ??
                              (isMn ? 'Баталгаажуулж чадсангүй.' : 'Could not approve request.')
                          );
                        } else {
                          setInviteSuccess(
                            isMn
                              ? `${jr.applicantUsername} тоглогчийг [${jr.teamTag}] ${jr.teamName} багт зөвшөөрлөө.`
                              : `Approved ${jr.applicantUsername} to join [${jr.teamTag}] ${jr.teamName}.`
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Зөвшөөрөх' : 'Approve'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setError(null);
                        setInviteSuccess(null);
                        setBusyRequestId(jr.id);
                        const res = await respondToTeamJoinRequest(jr.id, false);
                        setBusyRequestId(null);
                        if (!res.ok) {
                          setError(
                            res.error ??
                              (isMn ? 'Татгалзаж чадсангүй.' : 'Could not decline request.')
                          );
                        }
                      }}
                      className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{isMn ? 'Татгалзах' : 'Decline'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="surface-panel p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#f8fafc]">
            {isMn ? 'Шинэ 5v5 баг үүсгэх' : 'Create New 5v5 Squad'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#94a3b8] mb-1.5">
                {isMn ? 'Багийн нэр' : 'Team Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nomad Five"
                className="input-arena w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94a3b8] mb-1.5">
                {isMn ? 'Таг (2–5 тэмдэгт)' : 'Tag (2–5 chars)'}
              </label>
              <input
                type="text"
                required
                maxLength={5}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="NOMD"
                className="input-arena w-full px-3.5 py-2 text-sm font-mono-tabular uppercase"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94a3b8] mb-1.5">
                {isMn ? 'Бүс' : 'Region'}
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="input-arena w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94a3b8] mb-1.5">
              {isMn ? 'Багийн тайлбар' : 'Team Description'}
            </label>
            <input
              type="text"
              maxLength={280}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isMn
                  ? 'Монголын өрсөлдөөнт багийн товч танилцуулга...'
                  : 'Competitive squad bio & schedule...'
              }
              className="input-arena w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs text-[#94a3b8]">
              {isMn
                ? 'Багийн лого сонгох эсвэл зураг оруулах'
                : 'Clan Logo Preset or Custom Upload'}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <AvatarDisplay
                src={customUrlInput.trim() || emblemUrl}
                alt="Team logo preview"
                size="md"
              />
              {AVATAR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setEmblemUrl(p.url);
                    setCustomUrlInput('');
                  }}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    !customUrlInput.trim() && emblemUrl === p.url
                      ? 'border-[#ff5500] bg-[#ff5500]/15'
                      : 'border-[#26262b] bg-[#0b0b0d]'
                  }`}
                >
                  <AvatarDisplay src={p.url} alt={p.label} size="sm" />
                </button>
              ))}
              <label className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#ff5500]" />
                <span>
                  {uploadingLogo
                    ? isMn
                      ? 'Боловсруулж...'
                      : 'Processing...'
                    : isMn
                    ? 'Лого зураг оруулах'
                    : 'Upload Logo'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleLogoFile(e)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="url"
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              placeholder={
                isMn ? 'Эсвэл https:// лого зурагны URL...' : 'Or paste https:// logo image URL...'
              }
              className="input-arena w-full sm:w-96 px-3.5 py-2 text-xs placeholder-[#64748b]"
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={uploadingLogo}
              className="cta-primary px-5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Баталгаажуулах' : 'Confirm Team'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="btn-secondary px-4 py-2 rounded-lg text-xs cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Цуцлах' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Sort Controls */}
      <div className="surface-panel p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={teamSearch}
            onChange={(e) => setTeamSearch(e.target.value)}
            placeholder={
              isMn ? 'Багийн нэр, таг эсвэл бүсээр хайх...' : 'Search by team name, tag, or city...'
            }
            aria-label="Search teams"
            className="input-arena w-full pl-9 pr-3 py-2 text-xs placeholder-[#94a3b8]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'avgElo' | 'wins')}
          aria-label="Sort teams"
          className="input-arena px-3.5 py-2 text-xs font-semibold"
        >
          <option value="avgElo">{isMn ? 'Дундаж ELO-оор' : 'Sort by Avg ELO'}</option>
          <option value="wins">{isMn ? 'Хожлын тоогоор' : 'Sort by Wins'}</option>
        </select>
      </div>

      {teamsWithStats.length === 0 ? (
        <EmptyState
          title={
            teams.length === 0
              ? isMn
                ? 'Одоогоор баг бүртгэгдээгүй байна'
                : 'No Competitive Teams Created Yet'
              : isMn
              ? 'Тохирох баг олдсонгүй'
              : 'No Matching Teams Found'
          }
          description={
            teams.length === 0
              ? isMn
                ? 'Эхний 5v5 багийг үүсгэж тэмцээнд оролцоход бэлтгээрэй.'
                : 'Create the first 5v5 squad to recruit players and register for Mongolia tournaments.'
              : isMn
              ? 'Хайлтын үгээ цэвэрлээд дахин шалгана уу.'
              : 'Try clearing your team search query.'
          }
          actionLabel={
            teams.length === 0
              ? isMn
                ? 'Баг үүсгэх'
                : 'Create First Team'
              : isMn
              ? 'Шүүлтүүр цэвэрлэх'
              : 'Reset Search'
          }
          onAction={() => {
            if (teams.length === 0) setShowCreate(true);
            else setTeamSearch('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {teamsWithStats.map(({ team, members, avgElo }) => {
            const isMember = Boolean(currentUser && team.memberIds.includes(currentUser.id));
            const teamOwnerId = team.ownerId ?? team.captainId;
            const myMemberRole = currentUser ? team.memberRoles?.[currentUser.id] : undefined;
            const isTeamOwner = Boolean(
              currentUser && (currentUser.id === teamOwnerId || isStaffMember(currentUser))
            );
            const isLeader = Boolean(
              currentUser &&
                (currentUser.id === team.captainId ||
                  currentUser.id === teamOwnerId ||
                  myMemberRole === 'owner' ||
                  myMemberRole === 'captain')
            );
            const isCaptain = Boolean(isLeader || (currentUser && isOwnerAdmin(currentUser)));
            const myPendingReq = myPendingRequestByTeamId.get(team.id);
            const teamPendingRequests = isLeader
              ? pendingJoinRequestsByTeamId.get(team.id) ?? []
              : [];
            const isDisbandConfirming = confirmDisbandId === team.id;
            const memberSet = new Set(team.memberIds);
            const teamMatches = matches.filter((m) => {
              if (m.status !== 'verified') return false;
              const aHits = m.players.filter(
                (p) => p.teamSide === 'A' && memberSet.has(p.playerId)
              ).length;
              const bHits = m.players.filter(
                (p) => p.teamSide === 'B' && memberSet.has(p.playerId)
              ).length;
              return aHits >= 2 || bHits >= 2;
            });

            return (
              <section
                key={team.id}
                className="surface-panel surface-panel-hover relative overflow-hidden flex flex-col justify-between"
              >
                {isMember && (
                  <div className="top-accent-line absolute top-0 inset-x-0 h-[2px]" aria-hidden="true" />
                )}
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <AvatarDisplay src={team.emblemUrl} alt={team.name} size="lg" />
                      <div className="min-w-0">
                        <div className="text-xs font-mono-tabular text-[#ff5500] font-bold">
                          [{team.tag}] · {team.region}
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#f8fafc] truncate">
                          {team.name}
                        </h3>
                        <div className="text-xs text-[#94a3b8] font-mono-tabular mt-0.5">
                          Avg {avgElo} ELO · {team.wins}W–{team.losses}L · {members.length}/5{' '}
                          {isMn ? 'Тоглогч' : 'Players'}
                        </div>
                        <div className="w-32 h-1 rounded-full bg-white/10 overflow-hidden mt-2">
                          <div
                            className="h-full bg-[#ff5500]"
                            style={{ width: `${Math.min(100, (members.length / 5) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isCaptain && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTeamId === team.id) {
                              setEditingTeamId(null);
                            } else {
                              setEditingTeamId(team.id);
                              setEditDesc(team.description ?? '');
                              setEditEmblem(team.emblemUrl);
                            }
                          }}
                          title={isMn ? 'Багийн мэдээлэл засах' : 'Edit Team Info'}
                          className="btn-secondary p-2 rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isMember &&
                        members.length < 5 &&
                        currentUser &&
                        (myPendingReq ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#ff5500]/15 border border-[#ff5500]/35 text-[11px] font-bold text-[#ff8547] whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" />
                              <span>
                                {isMn ? 'Баталгаажуулалт хүлээгдэж буй' : 'Pending Leader Approval'}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={busyRequestId === myPendingReq.id}
                              onClick={async () => {
                                setError(null);
                                setInviteSuccess(null);
                                setBusyRequestId(myPendingReq.id);
                                const res = await cancelTeamJoinRequest(myPendingReq.id);
                                setBusyRequestId(null);
                                if (!res.ok) {
                                  setError(
                                    res.error ??
                                      (isMn
                                        ? 'Хүсэлтийг цуцалж чадсангүй.'
                                        : 'Could not cancel request.')
                                  );
                                }
                              }}
                              title={isMn ? 'Хүсэлт цуцлах' : 'Cancel Request'}
                              className="btn-danger-soft p-2 rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyJoinTeamId === team.id}
                            onClick={async () => {
                              setError(null);
                              setInviteSuccess(null);
                              setBusyJoinTeamId(team.id);
                              const res = await joinTeam(team.id);
                              setBusyJoinTeamId(null);
                              if (!res.ok) {
                                setError(
                                  res.error ??
                                    (isMn
                                      ? 'Хүсэлт илгээж чадсангүй.'
                                      : 'Could not send join request.')
                                );
                              } else {
                                setInviteSuccess(
                                  isMn
                                    ? `[${team.tag}] ${team.name} багийн leader рүү нэгдэх хүсэлт илгээлээ. Зөвшөөрсний дараа багт орно.`
                                    : `Join request sent to [${team.tag}] ${team.name} team leader for approval.`
                                );
                              }
                            }}
                            className="btn-secondary px-3.5 py-2 rounded-lg hover:bg-[#ff5500] hover:border-[#ff5500] text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                          >
                            {busyJoinTeamId === team.id
                              ? isMn
                                ? 'Илгээж...'
                                : 'Sending...'
                              : isMn
                              ? 'Нэгдэх хүсэлт илгээх'
                              : 'Request to Join'}
                          </button>
                        ))}
                      {isMember && (
                        <button
                          type="button"
                          onClick={() => setActivePage('play')}
                          className="cta-primary px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          {isMn ? 'Багийн лобби' : 'Team Queue'}
                        </button>
                      )}
                      {isCaptain &&
                        (isDisbandConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                setError(null);
                                const res = await disbandTeam(team.id);
                                setConfirmDisbandId(null);
                                if (!res.ok) setError(res.error ?? 'Could not disband team.');
                              }}
                              className="px-2.5 py-2 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              {isMn ? 'Устгах уу?' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDisbandId(null)}
                              className="btn-secondary px-2 py-2 rounded-lg text-[11px] cursor-pointer"
                            >
                              {isMn ? 'Үгүй' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDisbandId(team.id)}
                            title={isMn ? 'Багийг тараах' : 'Disband Team'}
                            className="btn-danger-soft p-2 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>

                  {team.description && (
                    <p className="text-xs text-[#94a3b8] leading-relaxed">{team.description}</p>
                  )}

                  {team.achievements && team.achievements.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {team.achievements.map((ach, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FF5500]"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{ach}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {editingTeamId === team.id && isCaptain && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const res = await updateTeamInfo(team.id, {
                          description: editDesc,
                          emblemUrl: editEmblem,
                        });
                        if (!res.ok) setError(res.error ?? 'Could not update team.');
                        else setEditingTeamId(null);
                      }}
                      className="pt-3 border-t border-[#26262b] space-y-2.5"
                    >
                      <input
                        type="text"
                        maxLength={280}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder={isMn ? 'Багийн тайлбар...' : 'Team description...'}
                        className="input-arena w-full px-3 py-1.5 text-xs"
                      />
                      <input
                        type="url"
                        value={editEmblem}
                        onChange={(e) => setEditEmblem(e.target.value)}
                        placeholder={
                          isMn ? 'Лого https:// URL эсвэл svg:ember' : 'Logo https:// URL or preset'
                        }
                        className="input-arena w-full px-3 py-1.5 text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTeamId(null)}
                          className="btn-secondary px-3 py-1 rounded text-xs cursor-pointer"
                        >
                          {isMn ? 'Болих' : 'Cancel'}
                        </button>
                        <button
                          type="submit"
                          className="cta-primary px-3 py-1 rounded bg-[#FF5500] text-xs font-bold text-white cursor-pointer"
                        >
                          {isMn ? 'Хадгалах' : 'Save Info'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Hairline Roster Table Inside Card */}
                <div className="border-t border-[#26262b] divide-y divide-[#1d1d22] bg-[#0b0b0d]">
                  {members.map((member) => {
                    const memberRole: TeamRole =
                      member.id === teamOwnerId
                        ? 'owner'
                        : team.memberRoles?.[member.id] ??
                          (member.id === team.captainId ? 'captain' : 'player');
                    const isMemberCaptain = member.id === team.captainId || memberRole === 'owner';
                    return (
                      <div
                        key={member.id}
                        className="py-2.5 px-5 flex items-center justify-between gap-2 hover:bg-[#16161b] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openPlayerProfile(member.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:text-[#ff5500] transition-colors cursor-pointer"
                        >
                          <AvatarDisplay
                            src={member.avatarUrl}
                            alt={member.username}
                            size="xs"
                            frameId={member.equippedFrameId}
                          />
                          <span className="text-sm text-[#f8fafc] font-semibold truncate">
                            {member.username}
                          </span>
                          <span className="text-[10px] font-mono-tabular uppercase text-[#64748b]">
                            {memberRole}
                          </span>
                          {isMemberCaptain && (
                            <Shield className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                          )}
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono-tabular text-[#94a3b8]">
                            {member.elo} ELO
                          </span>
                          {isTeamOwner && member.id !== teamOwnerId && (
                            <select
                              value={memberRole}
                              onChange={async (e) => {
                                const res = await updateTeamMemberRole(
                                  team.id,
                                  member.id,
                                  e.target.value as TeamRole
                                );
                                if (!res.ok) setError(res.error ?? 'Failed to update role.');
                              }}
                              aria-label="Member role"
                              className="input-arena px-1.5 py-1 text-[10px]"
                            >
                              <option value="player">Player</option>
                              <option value="captain">Captain</option>
                              <option value="owner">Owner</option>
                            </select>
                          )}
                          {isCaptain && !isMemberCaptain && (
                            <div className="flex items-center gap-1 pl-1 border-l border-[#26262b]">
                              <button
                                type="button"
                                title={isMn ? 'Ахлагч болгох' : 'Promote to Captain'}
                                onClick={async () => {
                                  setError(null);
                                  const res = await transferTeamCaptain(team.id, member.id);
                                  if (!res.ok)
                                    setError(res.error ?? 'Failed to transfer captaincy.');
                                }}
                                className="p-1.5 rounded bg-[#19191d] hover:bg-[#ff5500]/20 text-[#94a3b8] hover:text-[#ff5500] cursor-pointer"
                              >
                                <Crown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title={isMn ? 'Багаас хасах' : 'Kick Member'}
                                onClick={async () => {
                                  setError(null);
                                  const res = await kickTeamMember(team.id, member.id);
                                  if (!res.ok) setError(res.error ?? 'Failed to kick member.');
                                }}
                                className="p-1.5 rounded bg-[#19191d] hover:bg-[#ef4444]/20 text-[#94a3b8] hover:text-[#ef4444] cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hairline Footer Subsections: Pending Requests, Match History & Invite Bar */}
                {(teamPendingRequests.length > 0 ||
                  teamMatches.length >= 0 ||
                  (isCaptain && members.length < 5)) && (
                  <div className="border-t border-[#222228] px-5 py-3.5 space-y-3 bg-[#131316]">
                    {teamPendingRequests.length > 0 && (
                      <div className="rounded-lg bg-[#19120d] border border-[#ff5500]/35 divide-y divide-[#291e16] overflow-hidden">
                        <div className="px-3.5 py-2 flex items-center justify-between bg-[#20160f]">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff8547]">
                            {isMn ? 'Нэгдэх хүсэлтүүд' : 'Pending Join Requests'}
                          </span>
                          <span className="text-[11px] font-mono-tabular text-[#ff5500] font-bold">
                            {teamPendingRequests.length}
                          </span>
                        </div>
                        {teamPendingRequests.map((jr) => {
                          const isBusy = busyRequestId === jr.id;
                          return (
                            <div
                              key={jr.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onClick={() => openPlayerProfile(jr.applicantId)}
                                className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-[#ff5500] cursor-pointer"
                              >
                                <AvatarDisplay
                                  src={jr.applicantAvatarUrl}
                                  alt={jr.applicantUsername}
                                  size="xs"
                                />
                                <span className="text-xs font-semibold text-[#f1f1f1] truncate">
                                  {jr.applicantUsername}
                                </span>
                                <span className="text-[11px] font-mono-tabular text-[#a3a3a3]">
                                  {jr.applicantElo} ELO
                                </span>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setError(null);
                                    setBusyRequestId(jr.id);
                                    const res = await respondToTeamJoinRequest(jr.id, true);
                                    setBusyRequestId(null);
                                    if (!res.ok)
                                      setError(res.error ?? 'Could not approve request.');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{isMn ? 'Зөвшөөрөх' : 'Approve'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setError(null);
                                    setBusyRequestId(jr.id);
                                    const res = await respondToTeamJoinRequest(jr.id, false);
                                    setBusyRequestId(null);
                                    if (!res.ok)
                                      setError(res.error ?? 'Could not decline request.');
                                  }}
                                  className="btn-secondary inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <X className="w-3 h-3" />
                                  <span>{isMn ? 'Татгалзах' : 'Decline'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => setHistoryOpenId(historyOpenId === team.id ? null : team.id)}
                        className="text-[#94a3b8] hover:text-[#FF5500] font-semibold cursor-pointer"
                      >
                        {historyOpenId === team.id
                          ? isMn
                            ? 'Тоглолтын түүх хаах'
                            : 'Hide Team Match History'
                          : isMn
                          ? `Багийн тоглолтын түүх (${teamMatches.length})`
                          : `Team Match History (${teamMatches.length})`}
                      </button>
                    </div>

                    {historyOpenId === team.id && (
                      <div className="pt-2 border-t border-[#26262b] divide-y divide-[#1d1d22] text-xs">
                        {teamMatches.length === 0 ? (
                          <div className="py-2 text-[#64748b]">
                            {isMn
                              ? 'Баталгаажсан багийн тоглолт алга.'
                              : 'No verified team matches yet.'}
                          </div>
                        ) : (
                          teamMatches.slice(0, 6).map((tm) => (
                            <button
                              key={tm.id}
                              type="button"
                              onClick={() => {
                                setActiveMatchById(tm.id);
                                setActivePage('play');
                              }}
                              className="w-full py-2 flex items-center justify-between hover:text-[#FF5500] text-left cursor-pointer"
                            >
                              <span className="text-white font-mono-tabular">
                                {tm.matchCode} · {tm.mapName ?? 'Custom'}
                              </span>
                              <span className="text-[#FF5500] font-mono-tabular font-bold">
                                {tm.teamAScore}:{tm.teamBScore}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {isCaptain && members.length < 5 && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setError(null);
                          setInviteSuccess(null);
                          const targetVal = (inviteInputs[team.id] ?? '').trim();
                          if (!targetVal) return;
                          const res = await invitePlayerToTeam(team.id, targetVal);
                          if (!res.ok) {
                            setError(
                              res.error ??
                                (isMn ? 'Урилга илгээж чадсангүй.' : 'Could not send invite.')
                            );
                            return;
                          }
                          setInviteInputs((prev) => ({ ...prev, [team.id]: '' }));
                          setInviteSuccess(
                            isMn
                              ? `${targetVal} тоглогч руу багийн урилга илгээлээ.`
                              : `Team invite sent to ${targetVal}.`
                          );
                        }}
                        className="pt-2.5 border-t border-[#26262b] flex items-center gap-2"
                      >
                        <input
                          type="text"
                          list={`invite-candidates-${team.id}`}
                          value={inviteInputs[team.id] ?? ''}
                          onChange={(e) =>
                            setInviteInputs((prev) => ({ ...prev, [team.id]: e.target.value }))
                          }
                          placeholder={
                            isMn
                              ? 'Тоглогчийн нэр эсвэл Standoff 2 ID-аар урих...'
                              : 'Invite by username or Standoff 2 ID...'
                          }
                          className="input-arena flex-1 min-w-0 px-3 py-1.5 text-xs placeholder-[#64748b]"
                        />
                        <datalist id={`invite-candidates-${team.id}`}>
                          {players
                            .filter((p) => !p.isBanned && !team.memberIds.includes(p.id))
                            .map((p) => (
                              <option key={p.id} value={p.username}>
                                {p.standoffId} · {p.elo} ELO
                              </option>
                            ))}
                        </datalist>
                        <button
                          type="submit"
                          className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg hover:bg-[#ff5500] hover:border-[#ff5500] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{isMn ? 'Урих' : 'Invite'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
