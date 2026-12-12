import React, { useState } from 'react';
import {
  Calendar,
  Crown,
  History,
  Newspaper,
  Search,
  Sliders,
  Terminal,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../StateViews';
import { AvatarDisplay } from '../AvatarDisplay';
import { RankBadge } from '../RankBadge';
import { SUBSCRIPTION_PLANS } from '../../data/esportsCatalog';
import {
  AdminAuditLog,
  AdminCommandLog,
  NewsItem,
  PlayerProfile,
  Season,
  SeasonRankResetRule,
  SubscriptionRecord,
  isPlayerVip,
} from '../../types/platform';

export interface OwnerSystemTabsProps {
  effectiveTab: string;
  isAdmin: boolean;
  isMn: boolean;
  currentUser: PlayerProfile | null;
  players: PlayerProfile[];
  seasons: Season[];
  subscriptions: SubscriptionRecord[];
  news: NewsItem[];
  adminCommandLogs: AdminCommandLog[];
  adminAuditLogs: AdminAuditLog[];
  setAdminError: (msg: string | null) => void;
  setAdminSuccess: (msg: string | null) => void;
  createSeason: (payload: {
    name: string;
    seasonNumber: number;
    rankResetRule: SeasonRankResetRule;
    startsAt?: string;
    endsAt?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  startSeason: (seasonId: string) => Promise<{ ok: boolean; error?: string }>;
  endSeason: (
    seasonId: string,
    options?: { rankResetRule?: SeasonRankResetRule; distributeRewards?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  authorizePremium: (payload: {
    subscriptionId?: string;
    playerId?: string;
    action: 'activate' | 'revoke';
    days?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  publishNews: (payload: {
    category: string;
    title: string;
    summary: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteNews: (newsId: string) => Promise<{ ok: boolean; error?: string }>;
  adjustPlayerElo: (playerId: string, nextElo: number) => Promise<{ ok: boolean; error?: string }>;
  runAdminCommand: (command: string) => Promise<{ ok: boolean; output: string }>;
}

export const OwnerSystemTabs: React.FC<OwnerSystemTabsProps> = ({
  effectiveTab,
  isAdmin,
  isMn,
  currentUser,
  players,
  seasons,
  subscriptions,
  news,
  adminCommandLogs,
  adminAuditLogs,
  setAdminError,
  setAdminSuccess,
  createSeason,
  startSeason,
  endSeason,
  authorizePremium,
  publishNews,
  deleteNews,
  adjustPlayerElo,
  runAdminCommand,
}) => {
  // Seasons state
  const [seasonName, setSeasonName] = useState('');
  const [seasonNumber, setSeasonNumber] = useState(String(seasons.length + 1));
  const [seasonResetRule, setSeasonResetRule] = useState<SeasonRankResetRule>('soft');
  const [seasonStart, setSeasonStart] = useState('');
  const [seasonEnd, setSeasonEnd] = useState('');
  const [endSeasonRuleMap, setEndSeasonRuleMap] = useState<Record<string, SeasonRankResetRule>>({});
  const [endSeasonRewardsMap, setEndSeasonRewardsMap] = useState<Record<string, boolean>>({});

  // Premium state
  const [premPlayerId, setPremPlayerId] = useState('');
  const [premDays, setPremDays] = useState('30');
  const [premFilter, setPremFilter] = useState<'all' | 'pending_payment' | 'active'>('all');

  // News state
  const [newsCategory, setNewsCategory] = useState('Announcement');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');

  // ELO Calibration state
  const [eloSearch, setEloSearch] = useState('');
  const [eloEdits, setEloEdits] = useState<Record<string, string>>({});

  // Admin Command Console state
  const [commandInput, setCommandInput] = useState('/help');
  const [cmdHistoryIdx, setCmdHistoryIdx] = useState<number>(-1);
  const [cmdRunning, setCmdRunning] = useState(false);
  const [cmdLastResult, setCmdLastResult] = useState<{ ok: boolean; output: string } | null>(null);
  const [quickTarget, setQuickTarget] = useState('all');
  const [quickAction, setQuickAction] = useState<'coins' | 'vip' | '2x' | 'shield' | 'elo'>('coins');
  const [quickValue, setQuickValue] = useState('500');

  // Audit filter
  const [auditSearch, setAuditSearch] = useState('');

  if (!isAdmin) return null;

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminSuccess(null);
    if (!seasonName.trim()) return;
    const res = await createSeason({
      name: seasonName.trim(),
      seasonNumber: parseInt(seasonNumber, 10) || seasons.length + 1,
      rankResetRule: seasonResetRule,
      startsAt: seasonStart || undefined,
      endsAt: seasonEnd || undefined,
    });
    if (!res.ok) setAdminError(res.error ?? 'Could not create season.');
    else {
      setSeasonName('');
      setSeasonNumber(String(seasons.length + 2));
      setAdminSuccess(isMn ? 'Шинэ улирал амжилттай үүслээ.' : 'Season created.');
    }
  };

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminSuccess(null);
    const res = await publishNews({
      category: newsCategory,
      title: newsTitle.trim(),
      summary: newsSummary.trim(),
    });
    if (!res.ok) {
      setAdminError(res.error ?? 'Failed to publish news.');
    } else {
      setNewsTitle('');
      setNewsSummary('');
      setAdminSuccess(
        isMn ? 'Зарлал нүүр хуудсанд нийтлэгдлээ.' : 'Announcement published to Home feed.'
      );
    }
  };

  if (effectiveTab === 'seasons') {
    const activeSeason = seasons.find((s) => s.status === 'active') ?? null;
    return (
      <div className="space-y-5">
        {activeSeason && (
          <section className="surface-panel overflow-hidden border-[#60d480]/35">
            <div className="h-[2px] w-full bg-[#60d480]/70" aria-hidden="true" />
            <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-mono-tabular uppercase tracking-wider font-bold text-[#60d480]">
                  {isMn ? 'Одоо идэвхтэй улирал' : 'Live Competitive Season'}
                </div>
                <div className="font-display text-lg font-bold text-white">
                  {activeSeason.name}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-[#D4D4D8]">
                <span>
                  {activeSeason.startsAt} → {activeSeason.endsAt}
                </span>
                <span className="text-[#A1A1AA]">
                  {isMn ? 'Шинэчлэх дүрэм:' : 'Reset:'} {activeSeason.rankResetRule}
                </span>
              </div>
            </div>
          </section>
        )}

        <form onSubmit={(e) => void handleCreateSeason(e)} className="surface-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Calendar className="w-4 h-4 text-[#FF5500]" />
              <span>{isMn ? 'Шинэ Өрсөлдөөнт Улирал Үүсгэх' : 'Create Competitive Season'}</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#71717A]">
              {seasons.length} {isMn ? 'улирал бүртгэлтэй' : 'seasons total'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Улирлын нэр' : 'Season Name'}
              </label>
              <input
                type="text"
                required
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                placeholder="Season 5 · Steppe Rise"
                className="input-arena w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Дугаар' : 'Number'}
              </label>
              <input
                type="number"
                min={1}
                value={seasonNumber}
                onChange={(e) => setSeasonNumber(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'ELO Шинэчлэх Дүрэм' : 'Rank Reset Rule'}
              </label>
              <select
                value={seasonResetRule}
                onChange={(e) => setSeasonResetRule(e.target.value as SeasonRankResetRule)}
                className="input-arena w-full px-3 py-2 text-sm"
              >
                <option value="soft">Soft Reset (50% to 1000)</option>
                <option value="percent_50">50% Compression</option>
                <option value="hard">Hard Reset (1000 ELO)</option>
                <option value="none">No ELO Reset</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Эхлэх огноо' : 'Start Date'}
              </label>
              <input
                type="date"
                value={seasonStart}
                onChange={(e) => setSeasonStart(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Дуусах огноо' : 'End Date'}
              </label>
              <input
                type="date"
                value={seasonEnd}
                onChange={(e) => setSeasonEnd(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-[#94a3b8]">
              {isMn
                ? 'Улирлын шинэчлэл нь зөвхөн тухайн улирлын ELO-г тохируулж архивлана. Нийт карьерын стат устахгүй.'
                : 'Seasonal resets only adjust ELO for the new cycle and archive snapshots. Permanent career stats are preserved.'}
            </p>
            <button
              type="submit"
              className="cta-primary px-5 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Улирал Нэмэх' : 'Add Season'}
            </button>
          </div>
        </form>

        <div className="surface-panel divide-y divide-[#202025]">
          {seasons.map((s) => {
            const ruleChoice = endSeasonRuleMap[s.id] ?? s.rankResetRule;
            const distributeChoice = endSeasonRewardsMap[s.id] ?? true;
            return (
              <div
                key={s.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-white">{s.name}</span>
                    <span aria-hidden="true" className="text-[#52525B]">
                      ·
                    </span>
                    <span
                      className={`text-xs font-bold uppercase ${
                        s.status === 'active'
                          ? 'text-[#60d480]'
                          : s.status === 'upcoming'
                          ? 'text-[#FF5500]'
                          : 'text-[#71717A]'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="text-xs text-[#94a3b8] font-mono-tabular">
                    {s.startsAt} → {s.endsAt} · Rule: {s.rankResetRule} ·{' '}
                    {s.rewardsDistributed
                      ? isMn
                        ? 'Шагнал тараасан'
                        : 'Rewards Distributed'
                      : isMn
                      ? 'Шагнал хүлээгдэж буй'
                      : 'Rewards Pending'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {s.status === 'upcoming' && (
                    <button
                      type="button"
                      onClick={async () => {
                        setAdminError(null);
                        const res = await startSeason(s.id);
                        if (!res.ok) setAdminError(res.error ?? 'Could not start season.');
                        else setAdminSuccess(`${s.name} started!`);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {isMn ? 'Улирал Эхлүүлэх' : 'Start Season'}
                    </button>
                  )}
                  {s.status === 'active' && (
                    <>
                      <select
                        value={ruleChoice}
                        onChange={(e) =>
                          setEndSeasonRuleMap((prev) => ({
                            ...prev,
                            [s.id]: e.target.value as SeasonRankResetRule,
                          }))
                        }
                        className="input-arena px-2.5 py-2 text-xs"
                      >
                        <option value="soft">Soft Reset</option>
                        <option value="percent_50">50% Reset</option>
                        <option value="hard">Hard Reset (1000)</option>
                        <option value="none">No Reset</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#d4d4d4] cursor-pointer px-2">
                        <input
                          type="checkbox"
                          checked={distributeChoice}
                          onChange={(e) =>
                            setEndSeasonRewardsMap((prev) => ({
                              ...prev,
                              [s.id]: e.target.checked,
                            }))
                          }
                          className="accent-[#FF5500]"
                        />
                        <span>{isMn ? 'Шагнал олгох' : 'Distribute Rewards'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          setAdminError(null);
                          const res = await endSeason(s.id, {
                            rankResetRule: ruleChoice,
                            distributeRewards: distributeChoice,
                          });
                          if (!res.ok) setAdminError(res.error ?? 'Could not end season.');
                          else setAdminSuccess(`${s.name} concluded and archived cleanly.`);
                        }}
                        className="btn-secondary hover:bg-[#FF5500] hover:border-[#FF5500] px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isMn ? 'Улирал Дуусгаж Хадгалах' : 'End & Archive Season'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (effectiveTab === 'premium') {
    const filteredSubs = subscriptions.filter((s) =>
      premFilter === 'all' ? true : s.status === premFilter
    );
    const pendingCount = subscriptions.filter((s) => s.status === 'pending_payment').length;
    const activeCount = subscriptions.filter((s) => s.status === 'active').length;
    const vipPlayersCount = players.filter((p) => isPlayerVip(p)).length;
    const activeRevenueMnt = subscriptions
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => sum + (s.amountMnt ?? 0), 0);

    return (
      <div className="space-y-5">
        {/* Unified 3-Column Premium Telemetry Strip */}
        <section className="surface-panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#222229] overflow-hidden">
          <div className="p-4 sm:px-5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A1A1AA]">
              {isMn ? 'Идэвхтэй VIP / Premium' : 'Active VIP / Premium'}
            </div>
            <div className="font-display text-2xl font-bold font-mono-tabular text-[#ffcc00] mt-1">
              {vipPlayersCount}
            </div>
            <div className="text-[11px] text-[#71717A] font-mono-tabular mt-0.5">
              {activeCount} {isMn ? 'баталгаажсан эрх' : 'active subscriptions'}
            </div>
          </div>

          <div className="p-4 sm:px-5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A1A1AA]">
              {isMn ? 'Хүлээгдэж буй төлбөр' : 'Pending Checkouts'}
            </div>
            <div className="font-display text-2xl font-bold font-mono-tabular text-[#FF5500] mt-1">
              {pendingCount}
            </div>
            <div className="text-[11px] text-[#71717A] font-mono-tabular mt-0.5">
              {isMn ? 'Шалгах шаардлагатай' : 'Awaiting verification'}
            </div>
          </div>

          <div className="p-4 sm:px-5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#A1A1AA]">
              {isMn ? 'Батлагдсан орлого' : 'Approved Volume'}
            </div>
            <div className="font-display text-2xl font-bold font-mono-tabular text-[#60d480] mt-1">
              {activeRevenueMnt.toLocaleString()} <span className="text-xs font-semibold">MNT</span>
            </div>
            <div className="text-[11px] text-[#71717A] font-mono-tabular mt-0.5">
              {subscriptions.length} {isMn ? 'нийт хүсэлт' : 'total checkouts'}
            </div>
          </div>
        </section>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!premPlayerId) return;
            setAdminError(null);
            const res = await authorizePremium({
              playerId: premPlayerId,
              action: 'activate',
              days: parseInt(premDays, 10) || 30,
            });
            if (!res.ok) setAdminError(res.error ?? 'Could not authorize Premium.');
            else setAdminSuccess(isMn ? 'Premium эрх амжилттай идэвхжлээ.' : 'Premium authorized.');
          }}
          className="surface-panel p-5 space-y-3"
        >
          <div className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Crown className="w-4 h-4 text-[#ffcc00]" />
            <span>
              {isMn ? 'Тоглогчид Шууд Premium Олгох' : 'Authorize Premium Membership Directly'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Тоглогч' : 'Player'}
              </label>
              <select
                required
                value={premPlayerId}
                onChange={(e) => setPremPlayerId(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm"
              >
                <option value="">{isMn ? 'Тоглогч сонгох...' : 'Select player...'}</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username} {isPlayerVip(p) ? '(Active VIP)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Хугацаа (хоног)' : 'Duration (Days)'}
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={premDays}
                onChange={(e) => setPremDays(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div className="sm:col-span-4 flex items-center gap-2">
              <button
                type="submit"
                disabled={!premPlayerId}
                className="cta-primary flex-1 h-10 px-4 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-45 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {isMn ? 'Premium Идэвхжүүлэх' : 'Activate Premium'}
              </button>
              <button
                type="button"
                disabled={!premPlayerId}
                onClick={async () => {
                  if (!premPlayerId) return;
                  const res = await authorizePremium({
                    playerId: premPlayerId,
                    action: 'revoke',
                  });
                  if (!res.ok) setAdminError(res.error ?? 'Failed to revoke Premium.');
                  else setAdminSuccess(isMn ? 'Premium эрх цуцлагдлаа.' : 'Premium revoked.');
                }}
                className="h-10 px-3 rounded-lg bg-[#19191d] border border-[#2a2a30] disabled:opacity-45 text-xs font-bold text-[#ff8a8a] cursor-pointer whitespace-nowrap"
              >
                {isMn ? 'Цуцлах' : 'Revoke'}
              </button>
            </div>
          </div>
        </form>

        <section className="surface-panel overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#ffcc00]" />
              <span className="font-display text-sm font-bold text-white">
                {isMn ? 'Төлбөрийн Хүсэлт & Бүртгэл' : 'Premium Checkout Ledger'}
              </span>
              <span className="text-xs font-mono-tabular text-[#94a3b8]">
                ({filteredSubs.length})
              </span>
            </div>

            <div className="segmented-shell flex items-center">
              {[
                { id: 'all' as const, label: isMn ? `Бүгд (${subscriptions.length})` : `All (${subscriptions.length})` },
                { id: 'pending_payment' as const, label: isMn ? `Хүлээгдэж буй (${pendingCount})` : `Pending (${pendingCount})` },
                { id: 'active' as const, label: isMn ? `Идэвхтэй (${activeCount})` : `Active (${activeCount})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPremFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    premFilter === opt.id
                      ? 'bg-[#FF5500] text-white'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {filteredSubs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={isMn ? 'Төлбөрийн бүртгэл алга' : 'No Premium Subscriptions or Checkouts'}
                description={
                  isMn
                    ? 'Тоглогчдын MFP-XXXXXX төлбөрийн хүсэлтүүд энд харагдана.'
                    : 'Player checkout requests (MFP-XXXXXX) and active Premium subscriptions will appear here.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-[#202025]">
              {filteredSubs.map((sub) => {
                const plan = SUBSCRIPTION_PLANS.find((p) => p.id === sub.planId);
                const days = plan?.durationDays ?? 30;
                return (
                  <div
                    key={sub.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-[#17171b] transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white">{sub.username}</span>
                        <span aria-hidden="true" className="text-[#52525B]">·</span>
                        <span className="font-mono-tabular text-[#FF5500] font-bold">
                          {sub.paymentReference}
                        </span>
                        <span aria-hidden="true" className="text-[#52525B]">·</span>
                        <span
                          className={`uppercase font-bold ${
                            sub.status === 'active'
                              ? 'text-[#60d480]'
                              : sub.status === 'pending_payment'
                              ? 'text-[#ffcc00]'
                              : 'text-[#A1A1AA]'
                          }`}
                        >
                          {sub.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-[#94a3b8] font-mono-tabular">
                        {plan?.nameEn ?? sub.planId} · {sub.amountMnt.toLocaleString()} MNT
                        {sub.authorizedBy ? ` · Authorized by ${sub.authorizedBy}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {sub.status === 'pending_payment' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authorizePremium({
                              subscriptionId: sub.id,
                              action: 'activate',
                              days,
                            });
                            if (!res.ok)
                              setAdminError(res.error ?? 'Could not activate subscription.');
                            else setAdminSuccess(`Activated Premium for ${sub.username}.`);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#0f1f0f] hover:bg-[#163116] border border-[#60d480]/40 text-[#60d480] font-bold cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {isMn ? 'Төлбөр Батлах & Идэвхжүүлэх' : 'Verify Payment & Activate'}
                        </button>
                      )}
                      {sub.status === 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authorizePremium({
                              playerId: sub.playerId,
                              action: 'revoke',
                            });
                            if (!res.ok)
                              setAdminError(res.error ?? 'Could not revoke subscription.');
                            else setAdminSuccess(`Revoked Premium for ${sub.username}.`);
                          }}
                          className="px-3 py-2 rounded-lg bg-[#19191d] border border-[#2a2a30] text-[#ff8a8a] font-bold cursor-pointer whitespace-nowrap"
                        >
                          {isMn ? 'Цуцлах' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (effectiveTab === 'news') {
    return (
      <div className="space-y-5">
        <form onSubmit={(e) => void handlePublishNews(e)} className="surface-panel p-5 space-y-4">
          <div className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Newspaper className="w-4 h-4 text-[#FF5500]" />
            <span>{isMn ? 'Платформын Зарлал & Мэдээ Нийтлэх' : 'Publish Platform Announcement'}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Ангилал' : 'Category'}
              </label>
              <select
                value={newsCategory}
                onChange={(e) => setNewsCategory(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm"
              >
                <option value="Announcement">Announcement</option>
                <option value="Tournament">Tournament</option>
                <option value="Season Update">Season Update</option>
                <option value="Rules">Rules</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Гарчиг' : 'Headline'}
              </label>
              <input
                type="text"
                required
                value={newsTitle}
                onChange={(e) => setNewsTitle(e.target.value)}
                placeholder={
                  isMn ? 'Улаанбаатар Улирал 4 Сонгон шалгаруулалт эхэллээ' : 'Ulaanbaatar Season 4 Qualifiers Open'
                }
                className="input-arena w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
              {isMn ? 'Товч агуулга' : 'Summary'}
            </label>
            <textarea
              required
              rows={2}
              value={newsSummary}
              onChange={(e) => setNewsSummary(e.target.value)}
              placeholder={
                isMn
                  ? 'Нүүр хуудсанд харагдах зарлалын дэлгэрэнгүй мэдээлэл...'
                  : 'Write concise announcement details for the home feed...'
              }
              className="input-arena w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="cta-primary px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isMn ? 'Зарлал Нийтлэх' : 'Publish Announcement'}
            </button>
          </div>
        </form>

        <div className="surface-panel divide-y divide-[#202025]">
          {news.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={isMn ? 'Мэдээ, зарлал алга' : 'No Announcements Published'}
                description={
                  isMn
                    ? 'Дээрх хэсгээс эхний зарлалаа нийтэлнэ үү.'
                    : 'Create your first platform news post above.'
                }
              />
            </div>
          ) : (
            news.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17171b] transition-colors"
              >
                <div>
                  <div className="text-xs font-mono-tabular text-[#FF5500] font-bold">
                    {item.category} · {item.publishedAt}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">{item.title}</div>
                  <p className="text-xs text-[#94a3b8] mt-0.5">{item.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await deleteNews(item.id);
                    if (!res.ok) setAdminError(res.error ?? 'Could not delete announcement.');
                  }}
                  className="btn-danger-soft p-2 rounded-lg text-[#A1A1AA] hover:text-[#ef4444] cursor-pointer self-start sm:self-center shrink-0"
                  title="Delete announcement"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (effectiveTab === 'leaderboard') {
    const q = eloSearch.trim().toLowerCase();
    const sortedPlayers = [...players]
      .filter((p) => !q || p.username.toLowerCase().includes(q) || p.standoffId.includes(q))
      .sort((a, b) => b.elo - a.elo);

    return (
      <section className="surface-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#FF5500]" />
            <h2 className="font-display text-sm font-bold text-white">
              {isMn ? 'ELO Оноо Гар Аргаар Тохируулах' : 'Manual ELO Calibration'}
            </h2>
            <span className="text-xs font-mono-tabular text-[#94a3b8]">
              ({sortedPlayers.length})
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={eloSearch}
              onChange={(e) => setEloSearch(e.target.value)}
              placeholder={isMn ? 'Тоглогч хайх...' : 'Filter player...'}
              className="input-arena w-full pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="divide-y divide-[#202025]">
          {sortedPlayers.map((p, idx) => {
            const draft = eloEdits[p.id] ?? String(p.elo);
            const parsedDraft = parseInt(draft, 10);
            const diff = Number.isFinite(parsedDraft) ? parsedDraft - p.elo : 0;
            return (
              <div
                key={p.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#17171b] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-xs font-mono-tabular text-[#71717A] font-bold shrink-0">
                    #{idx + 1}
                  </span>
                  <AvatarDisplay
                    src={p.avatarUrl}
                    alt={p.username}
                    size="sm"
                    frameId={p.equippedFrameId}
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{p.username}</span>
                      <RankBadge elo={p.elo} showLabel={false} size="sm" />
                    </div>
                    <div className="text-xs text-[#94a3b8] font-mono-tabular">
                      {p.elo} ELO · {p.matchesPlayed} {isMn ? 'тоглолт' : 'matches'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {diff !== 0 && (
                    <span
                      className={`text-xs font-mono-tabular font-bold ${
                        diff > 0 ? 'text-[#60d480]' : 'text-[#ff8a8a]'
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </span>
                  )}
                  <div className="inline-flex items-center rounded-lg border border-[#24242b] bg-[#0b0b0e] overflow-hidden">
                    {[-25, -10, 10, 25].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => {
                          const base = Number.isFinite(parsedDraft) ? parsedDraft : p.elo;
                          setEloEdits((prev) => ({
                            ...prev,
                            [p.id]: String(Math.max(100, base + delta)),
                          }));
                        }}
                        className={`px-2 py-1.5 text-[11px] font-mono-tabular font-bold hover:bg-[#191920] cursor-pointer transition-colors ${
                          delta > 0 ? 'text-[#60d480]' : 'text-[#ff8a8a]'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    value={draft}
                    onChange={(e) =>
                      setEloEdits((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    className="input-arena w-24 px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      setAdminError(null);
                      setAdminSuccess(null);
                      const nextElo = parseInt(draft, 10) || p.elo;
                      const res = await adjustPlayerElo(p.id, nextElo);
                      if (!res.ok) setAdminError(res.error ?? 'Could not adjust ELO.');
                      else setAdminSuccess(`${p.username} ELO updated to ${nextElo}.`);
                    }}
                    className="cta-primary px-3.5 py-1.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {isMn ? 'Хадгалах' : 'Set ELO'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (effectiveTab === 'commands') {
    return (
      <div className="space-y-5">
        <section className="surface-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Terminal className="w-4 h-4 text-[#FF5500]" />
              <span>{isMn ? 'Админ Комманд Терминал' : 'Owner Admin Command Console'}</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#94a3b8]">
              {isMn ? 'Дээш/Доош сум — коммандын түүх' : 'Up/Down arrows for command history'}
            </span>
          </div>

          <div className="rounded-xl bg-[#070709] border border-[#24242b] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#0c0c10] border-b border-[#202027] flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
              <div className="flex items-center gap-2 text-[#FF5500] font-bold">
                <Terminal className="w-3.5 h-3.5" />
                <span>ADMIN SHELL · RBAC VERIFIED</span>
              </div>
              <span className="text-[#71717A]">{currentUser?.username ?? 'owner'}@arena</span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cmd = commandInput.trim();
                if (!cmd || cmdRunning) return;
                setCmdRunning(true);
                setAdminError(null);
                setAdminSuccess(null);
                try {
                  const res = await runAdminCommand(cmd);
                  setCmdLastResult({ ok: res.ok, output: res.output });
                  setCmdHistoryIdx(-1);
                } finally {
                  setCmdRunning(false);
                }
              }}
              className="p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-[#24242a] focus-within:border-[#FF5500]">
                <span className="font-mono-tabular text-sm font-bold text-[#FF5500] select-none">
                  &gt;
                </span>
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => {
                    setCommandInput(e.target.value);
                    setCmdHistoryIdx(-1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' && adminCommandLogs.length > 0) {
                      e.preventDefault();
                      const nextIdx = Math.min(cmdHistoryIdx + 1, adminCommandLogs.length - 1);
                      setCmdHistoryIdx(nextIdx);
                      setCommandInput(adminCommandLogs[nextIdx].command);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      if (cmdHistoryIdx <= 0) {
                        setCmdHistoryIdx(-1);
                        setCommandInput('');
                      } else {
                        const nextIdx = cmdHistoryIdx - 1;
                        setCmdHistoryIdx(nextIdx);
                        setCommandInput(adminCommandLogs[nextIdx].command);
                      }
                    }
                  }}
                  placeholder="/givecoins <player|all> <amount>"
                  className="flex-1 bg-transparent font-mono-tabular text-xs sm:text-sm text-white placeholder-[#71717A] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={cmdRunning || !commandInput.trim()}
                className="cta-primary px-5 py-2.5 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {cmdRunning
                  ? isMn
                    ? 'Ажиллаж байна...'
                    : 'Running...'
                  : isMn
                  ? 'Гүйцэтгэх'
                  : 'Execute'}
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {[
              {
                group: isMn ? 'Эрх & Мод' : 'Roles & Access',
                accent: 'text-[#38bdf8]',
                cmds: ['/help', '/givemod username', '/removemod username'],
              },
              {
                group: isMn ? 'Шагнал & VIP' : 'Rewards & VIP',
                accent: 'text-[#ffcc00]',
                cmds: [
                  `/givecoins ${currentUser?.username ?? 'all'} 500`,
                  `/givevip ${currentUser?.username ?? 'all'} 30`,
                  `/giveboost ${currentUser?.username ?? 'all'} 2x 3`,
                  `/giveboost ${currentUser?.username ?? 'all'} shield 3`,
                ],
              },
              {
                group: isMn ? 'Тоглолт & Систем' : 'Matches & System',
                accent: 'text-[#FF5500]',
                cmds: [
                  `/giveelo ${currentUser?.username ?? 'player'} +25`,
                  '/announce Season Update | Weekend 2x FP event live now',
                  '/forceverify MN-1234 13:9',
                  '/clearqueue',
                ],
              },
            ].map((cat) => (
              <div key={cat.group} className="surface-sunken p-2.5 space-y-2">
                <div className={`text-[10px] font-bold uppercase tracking-wider ${cat.accent}`}>
                  {cat.group}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cat.cmds.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCommandInput(preset);
                        setCmdHistoryIdx(-1);
                      }}
                      className="px-2 py-1 rounded-md bg-[#0b0b0d] hover:bg-[#19191d] border border-[#242429] hover:border-[#FF5500]/60 text-[11px] font-mono-tabular text-[#D4D4D8] cursor-pointer transition-colors"
                    >
                      {preset.split(' ').slice(0, 2).join(' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {cmdLastResult && (
            <div
              className={`p-3.5 rounded-lg border font-mono-tabular text-xs whitespace-pre-wrap leading-relaxed ${
                cmdLastResult.ok
                  ? 'bg-[#0a140a] border-[#60d480]/35 text-[#60d480]'
                  : 'bg-[#1a0b0b] border-[#ff2b2b]/40 text-[#ff8a8a]'
              }`}
            >
              {cmdLastResult.output}
            </div>
          )}
        </section>

        <section className="surface-panel p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white">
            {isMn ? 'Шуурхай Комманд Угсрагч' : 'Quick Action Builder'}
          </h3>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (cmdRunning) return;
              const val = parseInt(quickValue, 10);
              if (!Number.isInteger(val)) return;
              let cmd = '';
              if (quickAction === 'coins') cmd = `/givecoins ${quickTarget} ${val}`;
              else if (quickAction === 'vip')
                cmd = `/givevip ${quickTarget} ${Math.max(0, val)}`;
              else if (quickAction === '2x')
                cmd = `/giveboost ${quickTarget} 2x ${Math.max(1, val)}`;
              else if (quickAction === 'shield')
                cmd = `/giveboost ${quickTarget} shield ${Math.max(1, val)}`;
              else {
                const target =
                  quickTarget === 'all' ? currentUser?.username ?? '' : quickTarget;
                if (!target) return;
                cmd = `/giveelo ${target} ${val >= 0 ? `+${val}` : val}`;
              }
              setCommandInput(cmd);
              setCmdRunning(true);
              try {
                const res = await runAdminCommand(cmd);
                setCmdLastResult({ ok: res.ok, output: res.output });
              } finally {
                setCmdRunning(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Тоглогч' : 'Target Player'}
              </label>
              <select
                value={quickTarget}
                onChange={(e) => setQuickTarget(e.target.value)}
                className="input-arena w-full px-3 py-2 text-sm"
              >
                {quickAction !== 'elo' && (
                  <option value="all">
                    {isMn ? 'Бүх тоглогчид (all)' : 'All Players (all)'}
                  </option>
                )}
                {players.map((p) => (
                  <option key={p.id} value={p.username}>
                    {p.username} ({p.coins ?? 0} FP · {p.elo} ELO)
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Үйлдэл' : 'Action'}
              </label>
              <select
                value={quickAction}
                onChange={(e) => {
                  const next = e.target.value as 'coins' | 'vip' | '2x' | 'shield' | 'elo';
                  setQuickAction(next);
                  if (next === 'elo' && quickTarget === 'all' && players.length > 0) {
                    setQuickTarget(players[0].username);
                  }
                  if (next === 'coins') setQuickValue('500');
                  else if (next === 'vip') setQuickValue('30');
                  else if (next === '2x' || next === 'shield') setQuickValue('3');
                  else setQuickValue('25');
                }}
                className="input-arena w-full px-3 py-2 text-sm"
              >
                <option value="coins">
                  {isMn ? 'FP Оноо Нэмэх (/givecoins)' : 'Add Coins FP (/givecoins)'}
                </option>
                <option value="vip">
                  {isMn ? 'VIP Хоног Өгөх (/givevip)' : 'Grant VIP Days (/givevip)'}
                </option>
                <option value="2x">
                  {isMn ? '2x ELO Өгөх (/giveboost 2x)' : 'Grant 2x ELO Wins (/giveboost 2x)'}
                </option>
                <option value="shield">
                  {isMn ? 'ELO Хамгаалалт (/giveboost shield)' : 'Grant ELO Shield (/giveboost shield)'}
                </option>
                <option value="elo">
                  {isMn ? 'ELO Өөрчлөх (/giveelo)' : 'Adjust ELO +/- (/giveelo)'}
                </option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
                {isMn ? 'Утга' : 'Value'}
              </label>
              <input
                type="number"
                required
                value={quickValue}
                onChange={(e) => setQuickValue(e.target.value)}
                className="input-arena w-full px-3 py-2 font-mono-tabular text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={cmdRunning}
                className="cta-primary w-full h-10 px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {isMn ? 'Ажиллуулах' : 'Run Command'}
              </button>
            </div>
          </form>
        </section>

        <section className="surface-panel overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white">
              {isMn ? 'Коммандын Түүх' : 'Command Execution Log'}
            </h3>
            <span className="text-xs font-mono-tabular text-[#94a3b8]">
              {adminCommandLogs.length} {isMn ? 'бичлэг' : 'entries'}
            </span>
          </div>

          {adminCommandLogs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={isMn ? 'Комманд ашиглаагүй байна' : 'No Commands Executed Yet'}
                description={
                  isMn
                    ? 'Дээрх терминал дээр /help эсвэл /givecoins командыг ажиллуулж үзнэ үү.'
                    : 'Run /help or any admin command above to inspect live results and audit logs.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-[#202025]">
              {adminCommandLogs.map((log) => (
                <div key={log.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono-tabular">
                      <span
                        className={`font-bold ${log.ok ? 'text-[#60d480]' : 'text-[#ff2b2b]'}`}
                      >
                        {log.ok ? 'OK' : 'ERR'}
                      </span>
                      <span className="text-white font-semibold">{log.command}</span>
                    </div>
                    <span className="font-mono-tabular text-[#94a3b8]">
                      {log.executedBy} · {log.createdAt}
                    </span>
                  </div>
                  <pre className="font-mono-tabular text-[#A1A1AA] whitespace-pre-wrap leading-relaxed pl-6">
                    {log.output}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (effectiveTab === 'audit') {
    const q = auditSearch.trim().toLowerCase();
    const filteredLogs = adminAuditLogs.filter(
      (entry) =>
        !q ||
        entry.action.toLowerCase().includes(q) ||
        entry.actorUsername.toLowerCase().includes(q) ||
        entry.targetId.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q)
    );

    return (
      <section className="surface-panel overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#242429] bg-[#0e0e11] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
            <History className="w-4 h-4 text-[#FF5500]" />
            <span>{isMn ? 'Админ & Модераторын Аудит Бүртгэл' : 'Admin & Moderator Audit Trail'}</span>
            <span className="text-xs font-mono-tabular text-[#94a3b8] font-normal">
              ({filteredLogs.length})
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder={isMn ? 'Үйлдэл, админаар хайх...' : 'Filter audit logs...'}
              className="input-arena w-full pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={isMn ? 'Аудит бүртгэл алга' : 'No Audit Events Found'}
              description={
                isMn
                  ? 'Тоглолт баталгаажуулалт, улирлын шинэчлэл, эрх олголт зэрэг бүх үйлдэл энд бүртгэгдэнэ.'
                  : 'Administrative actions such as match verification, season resets, bans, and Premium authorizations will be logged here.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242429] bg-[#0e0e11] text-overline">
                  <th className="py-3 px-4">{isMn ? 'Үйлдэл' : 'Action'}</th>
                  <th className="py-3 px-4">{isMn ? 'Гүйцэтгэгч & Бай' : 'Actor & Target'}</th>
                  <th className="py-3 px-4">{isMn ? 'Тайлбар' : 'Details'}</th>
                  <th className="py-3 px-4 text-right">{isMn ? 'Огноо' : 'Timestamp'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202025]">
                {filteredLogs.map((entry) => {
                  const act = entry.action.toUpperCase();
                  const actionColor =
                    act.includes('BAN') || act.includes('CANCEL') || act.includes('REJECT') || act.includes('DQ')
                      ? 'text-[#ff8a8a]'
                      : act.includes('VERIFY') || act.includes('APPROVE') || act.includes('RESOLVE')
                      ? 'text-[#60d480]'
                      : act.includes('ROLE') || act.includes('MOD')
                      ? 'text-[#38bdf8]'
                      : act.includes('PREMIUM') || act.includes('VIP')
                      ? 'text-[#ffcc00]'
                      : 'text-[#FF5500]';
                  return (
                    <tr key={entry.id} className="hover:bg-[#17171b] transition-colors">
                      <td className={`py-3 px-4 font-mono-tabular font-bold whitespace-nowrap ${actionColor}`}>
                        {entry.action}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="text-white font-semibold">{entry.actorUsername}</span>
                        <span className="text-[#94a3b8] ml-1.5 font-mono-tabular">
                          → {entry.targetType}:{entry.targetId}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#D4D4D8]">{entry.details}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-[#94a3b8] whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  return null;
};
