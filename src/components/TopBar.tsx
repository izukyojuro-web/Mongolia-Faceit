import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Swords,
  Target,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { UI_TEXT } from '../i18n/translations';
import { NotificationCategory, PageId, isOwnerAdmin, isPlayerVip, isStaffMember } from '../types/platform';
import { AvatarDisplay } from './AvatarDisplay';
import { BrandLogo } from './BrandLogo';

type FilterTab = 'all' | 'tournament' | 'team_invite' | 'match_result' | 'social';

export const TopBar: React.FC = () => {
  const {
    language,
    setLanguage,
    soundEnabled,
    toggleSound,
    activePage,
    setActivePage,
    currentUser,
    currentLobby,
    currentQueueEntry,
    activeMatch,
    matches,
    notifications,
    teamInvites,
    teamJoinRequests,
    conversations,
    friendRequests,
    markNotificationRead,
    markAllNotificationsRead,
    respondToTeamInvite,
    respondToTeamJoinRequest,
  } = usePlatform();

  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const moreDropdownRef = useRef<HTMLDivElement | null>(null);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const t = UI_TEXT[language];
  const isMn = language === 'mn';

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(target)) {
        setMoreOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const canAccessAdmin = isStaffMember(currentUser);
  const pendingStaffQueueCount = canAccessAdmin
    ? matches.filter(
        (m) =>
          m.status === 'disputed' ||
          m.status === 'pending_verification' ||
          (m.status !== 'verified' && m.status !== 'cancelled' && Boolean(m.cancelRequestedBy))
      ).length
    : 0;

  const pendingInviteIds = useMemo(
    () =>
      new Set(
        teamInvites
          .filter((inv) => inv.status === 'pending' && currentUser && inv.inviteeId === currentUser.id)
          .map((inv) => inv.id)
      ),
    [teamInvites, currentUser]
  );

  const pendingJoinRequestIds = useMemo(
    () =>
      new Set(
        teamJoinRequests
          .filter((jr) => jr.status === 'pending' && currentUser && jr.applicantId !== currentUser.id)
          .map((jr) => jr.id)
      ),
    [teamJoinRequests, currentUser]
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === 'all') return notifications;
    if (activeFilter === 'team_invite') {
      return notifications.filter((n) =>
        ['team_invite', 'team_join_request'].includes(n.category ?? 'system')
      );
    }
    if (activeFilter === 'social') {
      return notifications.filter((n) =>
        ['friend_request', 'message', 'mission', 'level_up', 'award', 'verification'].includes(
          n.category ?? 'system'
        )
      );
    }
    return notifications.filter((n) => (n.category ?? 'system') === activeFilter);
  }, [notifications, activeFilter]);

  const filterCounts = useMemo(
    () => ({
      all: notifications.filter((n) => !n.isRead).length,
      tournament: notifications.filter((n) => !n.isRead && (n.category ?? 'system') === 'tournament').length,
      team_invite: notifications.filter(
        (n) => !n.isRead && ['team_invite', 'team_join_request'].includes(n.category ?? 'system')
      ).length,
      match_result: notifications.filter((n) => !n.isRead && (n.category ?? 'system') === 'match_result').length,
      social: notifications.filter(
        (n) =>
          !n.isRead &&
          ['friend_request', 'message', 'mission', 'level_up', 'award', 'verification'].includes(
            n.category ?? 'system'
          )
      ).length,
    }),
    [notifications]
  );

  const unreadSocialCount = useMemo(
    () =>
      conversations.reduce((s, c) => s + (c.unreadCount || 0), 0) +
      friendRequests.filter(
        (fr) => currentUser && fr.toPlayerId === currentUser.id && fr.status === 'pending'
      ).length,
    [conversations, friendRequests, currentUser]
  );

  const renderCategoryIcon = (category?: NotificationCategory) => {
    if (category === 'tournament') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#ff5500]/15 border border-[#ff5500]/30 text-[#ff5500] flex items-center justify-center shrink-0">
          <Trophy className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'team_invite' || category === 'team_join_request' || category === 'match_invite') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-[#38bdf8] flex items-center justify-center shrink-0">
          <Users className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'match_result') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#22c55e]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
          <Swords className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'friend_request') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/30 text-[#38bdf8] flex items-center justify-center shrink-0">
          <UserPlus className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'message') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#ff5500]/15 border border-[#ff5500]/30 text-[#ff5500] flex items-center justify-center shrink-0">
          <MessageSquare className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'mission') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/30 text-[#f59e0b] flex items-center justify-center shrink-0">
          <Target className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'level_up') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#ff5500]/20 border border-[#ff5500]/40 text-[#ff5500] flex items-center justify-center shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'award') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#f59e0b]/20 border border-[#f59e0b]/40 text-[#f59e0b] flex items-center justify-center shrink-0">
          <Award className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (category === 'verification') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[#22c55e]/15 border border-[#22c55e]/30 text-[#22c55e] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5" />
        </span>
      );
    }
    return (
      <span className="w-7 h-7 rounded-lg bg-[#19191d] border border-[#26262b] text-[#94a3b8] flex items-center justify-center shrink-0">
        <Bell className="w-3.5 h-3.5" />
      </span>
    );
  };

  const primaryNavItems: { id: PageId; label: string; badge?: string | null }[] = [
    { id: 'home', label: t.navHome },
    {
      id: 'play',
      label: t.navPlay,
      badge: activeMatch
        ? 'LIVE'
        : currentLobby
        ? currentLobby.status === 'ready_check'
          ? 'ACCEPT'
          : `${currentLobby.slots.length}/${currentLobby.maxPlayers || 10}`
        : currentQueueEntry
        ? 'QUEUE'
        : null,
    },
    { id: 'rankings', label: t.navRankings },
    { id: 'tournaments', label: t.navTournaments },
    { id: 'profile', label: t.navProfile },
  ];

  const moreNavItems: {
    id: PageId;
    label: string;
    subtitle: string;
    badge?: string | null;
    icon: React.ReactNode;
    isMod?: boolean;
  }[] = [
    {
      id: 'teams',
      label: t.navTeams,
      subtitle: isMn ? 'Баг ба ростер' : 'Squads & rosters',
      icon: <Users className="w-4 h-4 text-[#94a3b8]" />,
    },
    {
      id: 'social',
      label: t.navSocial,
      subtitle: isMn ? 'Найз ба чат' : 'Friends & direct chat',
      badge: unreadSocialCount > 0 ? String(unreadSocialCount) : null,
      icon: <MessageSquare className="w-4 h-4 text-[#ff5500]" />,
    },
    {
      id: 'shop',
      label: t.navShop,
      subtitle: isMn ? 'Хүрээ ба цол' : 'Frames, titles & VIP',
      icon: <ShoppingBag className="w-4 h-4 text-[#f59e0b]" />,
    },
    ...(canAccessAdmin
      ? [
          {
            id: 'admin' as PageId,
            label: isOwnerAdmin(currentUser)
              ? isMn
                ? 'Админ'
                : 'Admin'
              : isMn
              ? 'Модератор'
              : 'Mod',
            subtitle: isMn ? 'Шүүх & удирдлага' : 'Moderation & queue',
            badge: pendingStaffQueueCount > 0 ? String(pendingStaffQueueCount) : null,
            icon: (
              <ShieldAlert
                className={`w-4 h-4 ${isOwnerAdmin(currentUser) ? 'text-[#ff5500]' : 'text-[#38bdf8]'}`}
              />
            ),
            isMod: !isOwnerAdmin(currentUser),
          },
        ]
      : []),
  ];

  const isMoreActive = moreNavItems.some((item) => item.id === activePage);
  const isMoreModActive = activePage === 'admin' && !isOwnerAdmin(currentUser);
  const moreBadgeCount = unreadSocialCount + pendingStaffQueueCount;

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#09090b]/92 backdrop-blur-xl border-b border-[#26262b]">
      <div className="top-accent-line h-[1px] w-full opacity-75" aria-hidden="true" />
      <div className="max-w-[1260px] mx-auto h-[calc(100%-1px)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 xl:gap-4">
        {/* Zone 1: Brand */}
        <button
          type="button"
          onClick={() => {
            setMoreOpen(false);
            setActivePage('home');
          }}
          className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5500] rounded-lg shrink-0"
        >
          <BrandLogo />
        </button>

        {/* Zone 2: Horizontal Navigation Links */}
        <nav
          className="hidden lg:flex flex-1 justify-center items-center h-full gap-0.5 min-w-0"
          aria-label="Primary Navigation"
        >
          {primaryNavItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setMoreOpen(false);
                  setActivePage(item.id);
                }}
                className={`relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1.5 font-display text-[12px] xl:text-[12.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#FFFFFF] bg-gradient-to-t from-[#FF5500]/[0.11] to-transparent'
                    : 'text-[#94a3b8] hover:text-[#FFFFFF]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular font-bold leading-none bg-[#FF5500]/15 border-[#FF5500]/30 text-[#FF5500]">
                    {item.badge}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-2 right-2 h-[2px] rounded-t-full bg-[#FF5500] shadow-[0_0_14px_rgba(255,85,0,0.9)]"
                  />
                )}
              </button>
            );
          })}

          {/* Overflow "More" menu for Teams, Social, Shop, Admin/Mod */}
          <div className="relative h-full flex items-center shrink-0" ref={moreDropdownRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => {
                setNotifOpen(false);
                setMoreOpen((prev) => !prev);
              }}
              className={`relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1 font-display text-[12px] xl:text-[12.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isMoreActive || moreOpen
                  ? isMoreModActive
                    ? 'text-[#FFFFFF] bg-gradient-to-t from-[#38bdf8]/[0.12] to-transparent'
                    : 'text-[#FFFFFF] bg-gradient-to-t from-[#FF5500]/[0.11] to-transparent'
                  : 'text-[#94a3b8] hover:text-[#FFFFFF]'
              }`}
            >
              <span>{t.navMore}</span>
              {moreBadgeCount > 0 && (
                <span className="px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular font-bold leading-none bg-[#FF5500]/15 border-[#FF5500]/30 text-[#FF5500]">
                  {moreBadgeCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${moreOpen ? 'rotate-180 text-[#ff5500]' : ''}`}
              />
              {isMoreActive && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-2 right-2 h-[2px] rounded-t-full ${
                    isMoreModActive
                      ? 'bg-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.85)]'
                      : 'bg-[#FF5500] shadow-[0_0_14px_rgba(255,85,0,0.9)]'
                  }`}
                />
              )}
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1.5 w-60 rounded-xl bg-[#111114] border border-[#26262b] shadow-[0_24px_56px_rgba(0,0,0,0.85)] p-1.5 z-50"
              >
                {moreNavItems.map((item) => {
                  const selected = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      aria-current={selected ? 'page' : undefined}
                      onClick={() => {
                        setActivePage(item.id);
                        setMoreOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                        selected
                          ? item.isMod
                            ? 'bg-[#38bdf8]/15 text-white border border-[#38bdf8]/35'
                            : 'bg-[#ff5500]/15 text-white border border-[#ff5500]/35'
                          : 'text-[#cbd5e1] hover:bg-[#19191e] hover:text-white border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#18181d] border border-[#26262e] flex items-center justify-center shrink-0">
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-xs font-bold uppercase tracking-wider truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[#94a3b8] truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      {item.badge && (
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular font-bold leading-none shrink-0 ${
                            item.isMod
                              ? 'bg-[#38bdf8]/15 border-[#38bdf8]/35 text-[#38bdf8]'
                              : 'bg-[#FF5500]/15 border-[#FF5500]/30 text-[#FF5500]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: ChatLock + Sound + Language + Notifications + Auth / Player Card */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setActivePage('chatlock');
            }}
            aria-current={activePage === 'chatlock' ? 'page' : undefined}
            title={isMn ? 'ChatLock AI чат нээх' : 'Open ChatLock AI Chat'}
            aria-label={isMn ? 'ChatLock AI чат нээх' : 'Open ChatLock AI Chat'}
            className={`h-9 px-2 xl:px-3 rounded-lg border inline-flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
              activePage === 'chatlock'
                ? 'bg-[#ff5500] border-[#ff6a1f] text-white shadow-[0_0_16px_rgba(255,85,0,0.45)]'
                : 'bg-[#131316] border-[#ff5500]/35 hover:bg-[#ff5500]/15 hover:border-[#ff5500]/70 text-[#ff8a4c] hover:text-white'
            }`}
          >
            <img
              src="/src/assets/images/chatlock_emblem_1796829317928.jpg"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded object-cover shrink-0"
            />
            <span className="hidden sm:inline lg:hidden xl:inline">ChatLock</span>
          </button>
          <button
            type="button"
            onClick={toggleSound}
            title={
              soundEnabled
                ? isMn
                  ? 'Дуут мэдэгдэл идэвхтэй (унтраах)'
                  : 'Sound effects enabled (mute)'
                : isMn
                ? 'Дуут мэдэгдэл унтарсан (асаах)'
                : 'Sound effects muted (unmute)'
            }
            aria-label={
              soundEnabled
                ? isMn
                  ? 'Дуут мэдэгдэл унтраах'
                  : 'Mute sound effects'
                : isMn
                ? 'Дуут мэдэгдэл асаах'
                : 'Enable sound effects'
            }
            className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              soundEnabled
                ? 'bg-[#131316] border-[#26262b] hover:bg-[#19191d] hover:border-[#36363e] text-[#ff5500]'
                : 'bg-[#131316] border-[#26262b] hover:bg-[#19191d] hover:border-[#36363e] text-[#64748b]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setLanguage(language === 'mn' ? 'en' : 'mn')}
            aria-label={isMn ? 'Switch language to English' : 'Хэл солих (Монгол)'}
            className="h-9 px-2.5 rounded-lg bg-[#131316] border border-[#26262b] hover:bg-[#19191d] hover:border-[#36363e] text-[11px] font-mono-tabular font-bold text-[#cbd5e1] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            {language === 'mn' ? 'MN' : 'EN'}
          </button>
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setInviteError(null);
                setNotifOpen((prev) => !prev);
              }}
              aria-label={`${t.notificationCenter} (${unreadCount})`}
              className="relative w-9 h-9 rounded-lg bg-[#131316] border border-[#26262b] hover:bg-[#19191d] hover:border-[#36363e] flex items-center justify-center text-[#94a3b8] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded bg-[#FF5500] text-[10px] font-mono-tabular font-bold text-white flex items-center justify-center shadow-[0_0_10px_rgba(255,85,0,0.6)]">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2.5 w-[340px] sm:w-[410px] rounded-2xl bg-[#111114] border border-[#26262b] shadow-[0_24px_56px_rgba(0,0,0,0.82)] overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-[#26262b] flex items-center justify-between gap-2 bg-[#16161a]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-display text-sm font-bold text-[#FFFFFF] whitespace-nowrap">
                      {t.notificationCenter}
                    </span>
                    {unreadCount > 0 && (
                      <span className="text-[11px] font-mono-tabular font-semibold text-[#ff5500] whitespace-nowrap">
                        {unreadCount} {isMn ? 'шинэ' : 'unread'}
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="flex items-center gap-1 text-xs text-[#ff5500] hover:text-[#ff6a1f] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>{t.markAllRead}</span>
                    </button>
                  )}
                </div>

                <div className="px-2.5 py-2 border-b border-[#26262b] bg-[#0b0b0d] flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: t.notifFilterAll, count: filterCounts.all },
                      { id: 'tournament', label: t.notifFilterTournaments, count: filterCounts.tournament },
                      { id: 'team_invite', label: t.notifFilterInvites, count: filterCounts.team_invite },
                      { id: 'match_result', label: t.notifFilterResults, count: filterCounts.match_result },
                      { id: 'social', label: isMn ? 'Нийгэм/Шагнал' : 'Social/XP', count: filterCounts.social },
                    ] as const
                  ).map((tab) => {
                    const selected = activeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveFilter(tab.id)}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                          selected
                            ? 'bg-[#ff5500] text-white'
                            : 'text-[#94a3b8] hover:text-[#f1f1f1] hover:bg-[#19191d]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={`text-[10px] font-mono-tabular ${
                              selected ? 'text-white/90' : 'text-[#ff5500]'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {inviteError && (
                  <div className="px-4 py-2 bg-[#ef4444]/10 border-b border-[#ef4444]/25 text-[11px] text-[#fca5a5]">
                    {inviteError}
                  </div>
                )}

                <div className="max-h-96 overflow-y-auto divide-y divide-[#1d1d22]">
                  {filteredNotifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#94a3b8]">
                      {t.noNotifications}
                    </div>
                  ) : (
                    filteredNotifications.map((n) => {
                      const canRespondInvite = Boolean(
                        n.category === 'team_invite' &&
                          n.inviteId &&
                          pendingInviteIds.has(n.inviteId)
                      );
                      const canRespondJoinRequest = Boolean(
                        n.category === 'team_join_request' &&
                          n.joinRequestId &&
                          pendingJoinRequestIds.has(n.joinRequestId)
                      );
                      const isBusy =
                        busyInviteId === n.inviteId || busyInviteId === n.joinRequestId;

                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            void markNotificationRead(n.id);
                            setActivePage(n.targetPage);
                            setNotifOpen(false);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void markNotificationRead(n.id);
                              setActivePage(n.targetPage);
                              setNotifOpen(false);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#18181c] transition-colors cursor-pointer flex items-start gap-3 ${
                            n.isRead
                              ? 'opacity-75 bg-[#0b0b0d]'
                              : 'bg-[#FF5500]/[0.07]'
                          }`}
                        >
                          {renderCategoryIcon(n.category)}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs truncate inline-flex items-center gap-1.5 ${
                                  n.isRead
                                    ? 'font-medium text-[#e2e8f0]'
                                    : 'font-bold text-[#ffffff]'
                                }`}
                              >
                                <span className="truncate">{n.title}</span>
                                {!n.isRead && (
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#ff5500] shrink-0">
                                    {isMn ? 'ШИНЭ' : 'NEW'}
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] font-mono-tabular text-[#94a3b8] shrink-0 whitespace-nowrap">
                                {n.createdAt}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">{n.body}</p>

                            {canRespondInvite && n.inviteId && (
                              <div
                                className="pt-1.5 flex items-center gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setInviteError(null);
                                    setBusyInviteId(n.inviteId!);
                                    const res = await respondToTeamInvite(n.inviteId!, true);
                                    setBusyInviteId(null);
                                    if (!res.ok) {
                                      setInviteError(
                                        res.error ?? (isMn ? 'Урилгыг зөвшөөрч чадсангүй.' : 'Could not accept invite.')
                                      );
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{isMn ? 'Нэгдэх' : 'Accept'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setInviteError(null);
                                    setBusyInviteId(n.inviteId!);
                                    const res = await respondToTeamInvite(n.inviteId!, false);
                                    setBusyInviteId(null);
                                    if (!res.ok) {
                                      setInviteError(
                                        res.error ?? (isMn ? 'Татгалзаж чадсангүй.' : 'Could not decline invite.')
                                      );
                                    }
                                  }}
                                  className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <X className="w-3 h-3" />
                                  <span>{isMn ? 'Татгалзах' : 'Decline'}</span>
                                </button>
                              </div>
                            )}

                            {canRespondJoinRequest && n.joinRequestId && (
                              <div
                                className="pt-1.5 flex items-center gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setInviteError(null);
                                    setBusyInviteId(n.joinRequestId!);
                                    const res = await respondToTeamJoinRequest(n.joinRequestId!, true);
                                    setBusyInviteId(null);
                                    if (!res.ok) {
                                      setInviteError(
                                        res.error ?? (isMn ? 'Хүсэлтийг баталгаажуулж чадсангүй.' : 'Could not approve request.')
                                      );
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{isMn ? 'Зөвшөөрөх' : 'Approve'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setInviteError(null);
                                    setBusyInviteId(n.joinRequestId!);
                                    const res = await respondToTeamJoinRequest(n.joinRequestId!, false);
                                    setBusyInviteId(null);
                                    if (!res.ok) {
                                      setInviteError(
                                        res.error ?? (isMn ? 'Хүсэлтээс татгалзаж чадсангүй.' : 'Could not decline request.')
                                      );
                                    }
                                  }}
                                  className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <X className="w-3 h-3" />
                                  <span>{isMn ? 'Татгалзах' : 'Decline'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {currentUser ? (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setActivePage('profile');
              }}
              className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg bg-[#131316] border border-[#26262b] hover:border-[#ff5500]/55 hover:bg-[#19191d] transition-colors cursor-pointer shrink-0"
            >
              <AvatarDisplay
                src={currentUser.avatarUrl}
                alt={currentUser.username}
                size="xs"
                frameId={currentUser.equippedFrameId}
              />
              {isPlayerVip(currentUser) && (
                <span className="px-1.5 py-0.5 rounded bg-[#ffcc00]/12 border border-[#ffcc00]/30 text-[9px] font-bold tracking-wider text-[#ffcc00] hidden sm:inline lg:hidden xl:inline whitespace-nowrap leading-none">
                  {currentUser.isPremium ? 'PRO' : 'VIP'}
                </span>
              )}
              <span className="text-xs font-semibold text-[#f8fafc] hidden sm:inline lg:hidden xl:inline whitespace-nowrap max-w-[88px] truncate">
                {currentUser.username}
              </span>
              <span className="text-xs font-mono-tabular font-bold text-[#ff5500] whitespace-nowrap">
                {currentUser.elo}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setActivePage('login');
              }}
              className="cta-primary h-9 px-3.5 xl:px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isMn ? 'Нэвтрэх' : 'Sign In'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
