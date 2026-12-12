import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Crosshair,
  Home,
  Languages,
  LayoutGrid,
  LogIn,
  MessageSquare,
  ShieldAlert,
  ShoppingBag,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { UI_TEXT } from '../i18n/translations';
import { PageId, isOwnerAdmin, isStaffMember } from '../types/platform';
import { BrandLogo } from './BrandLogo';
import { AvatarDisplay } from './AvatarDisplay';
import { RankBadge } from './RankBadge';
import { ChatLockAvatar } from '../pages/ChatLockPage';

const MORE_PAGE_IDS = new Set<PageId>([
  'teams',
  'tournaments',
  'chatlock',
  'social',
  'shop',
  'admin',
  'login',
]);

export const Sidebar: React.FC = () => {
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
    reports,
    matches,
    conversations,
    friendRequests,
  } = usePlatform();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const t = UI_TEXT[language];
  const isMn = language === 'mn';

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  const pendingReviewCount =
    matches.filter(
      (m) =>
        m.status === 'pending_verification' ||
        m.status === 'disputed' ||
        (m.status !== 'verified' && m.status !== 'cancelled' && Boolean(m.cancelRequestedBy))
    ).length + reports.filter((r) => r.status === 'open').length;

  const unreadSocialCount =
    conversations.reduce((s, c) => s + (c.unreadCount || 0), 0) +
    friendRequests.filter(
      (fr) => currentUser && fr.toPlayerId === currentUser.id && fr.status === 'pending'
    ).length;

  const totalAlerts = unreadSocialCount + (isStaffMember(currentUser) ? pendingReviewCount : 0);

  const handleNav = (id: PageId) => {
    setActivePage(id);
    setMobileDrawerOpen(false);
  };

  const canAccessAdmin = isStaffMember(currentUser);

  const playStatusLabel = activeMatch
    ? 'LIVE'
    : currentLobby
    ? currentLobby.status === 'ready_check'
      ? 'ACCEPT'
      : `${currentLobby.slots.length}/${currentLobby.maxPlayers || 10}`
    : currentQueueEntry
    ? 'QUEUE'
    : null;

  const isMoreActive = mobileDrawerOpen || MORE_PAGE_IDS.has(activePage);

  const sheetDestinations: {
    id: PageId;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'teams',
      label: t.navTeams,
      subtitle: isMn ? 'Баг & ростер' : 'Squads & rosters',
      icon: Users,
    },
    {
      id: 'tournaments',
      label: t.navTournaments,
      subtitle: isMn ? 'Цом & хуваарь' : 'Cups & brackets',
      icon: Trophy,
    },
    {
      id: 'social',
      label: t.navSocial,
      subtitle: isMn ? 'Найз & чат' : 'Friends & DMs',
      icon: MessageSquare,
      badge: unreadSocialCount,
    },
    {
      id: 'shop',
      label: t.navShop,
      subtitle: isMn ? 'Хүрээ & цол' : 'Frames & titles',
      icon: ShoppingBag,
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
              : 'Moderator',
            subtitle: isMn ? 'Хяналт & шалгалт' : 'Staff queue',
            icon: ShieldAlert,
            badge: pendingReviewCount,
          },
        ]
      : []),
    ...(currentUser
      ? [
          {
            id: 'login' as PageId,
            label: isMn ? 'Бүртгэл' : 'Account',
            subtitle: isMn ? 'Гарах & холболт' : 'Session & sign out',
            icon: LogIn,
          },
        ]
      : []),
  ];

  return (
    <>
      {/* Mobile Floating Frosted Glass Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 sm:px-4 pb-3.5"
      >
        <div className="tabbar pointer-events-auto relative isolate grid grid-cols-5 h-[66px] items-stretch rounded-[28px] p-1.5 max-w-[440px] mx-auto">
          <span aria-hidden="true" className="tabbar-glass absolute inset-0 rounded-[inherit]" />
          <span aria-hidden="true" className="tabbar-rim absolute inset-0 rounded-[inherit]" />

          {/* 1. Home (Нүүр) */}
          <button
            type="button"
            aria-current={activePage === 'home' ? 'page' : undefined}
            onClick={() => handleNav('home')}
            className={`relative z-10 min-h-[44px] rounded-[21px] flex flex-col items-center justify-center gap-0.5 text-[10px] tracking-tight cursor-pointer transition-all duration-150 active:scale-95 ${
              activePage === 'home'
                ? 'tabbar-active-slot text-white font-bold'
                : 'text-[#94a3b8] hover:text-[#e2e8f0] font-medium'
            }`}
          >
            <Home
              className={`w-[19px] h-[19px] transition-transform duration-150 ${
                activePage === 'home' ? 'text-[#ff6a1f] scale-105' : ''
              }`}
            />
            <span className="truncate max-w-[60px] whitespace-nowrap">{t.navHome}</span>
            {activePage === 'home' && (
              <span
                aria-hidden="true"
                className="w-4 h-[2.5px] rounded-full bg-[#ff5500] shadow-[0_0_10px_rgba(255,85,0,0.95)]"
              />
            )}
          </button>

          {/* 2. Rankings (Чансаа) */}
          <button
            type="button"
            aria-current={activePage === 'rankings' ? 'page' : undefined}
            onClick={() => handleNav('rankings')}
            className={`relative z-10 min-h-[44px] rounded-[21px] flex flex-col items-center justify-center gap-0.5 text-[10px] tracking-tight cursor-pointer transition-all duration-150 active:scale-95 ${
              activePage === 'rankings'
                ? 'tabbar-active-slot text-white font-bold'
                : 'text-[#94a3b8] hover:text-[#e2e8f0] font-medium'
            }`}
          >
            <BarChart3
              className={`w-[19px] h-[19px] transition-transform duration-150 ${
                activePage === 'rankings' ? 'text-[#ff6a1f] scale-105' : ''
              }`}
            />
            <span className="truncate max-w-[60px] whitespace-nowrap">{t.navRankings}</span>
            {activePage === 'rankings' && (
              <span
                aria-hidden="true"
                className="w-4 h-[2.5px] rounded-full bg-[#ff5500] shadow-[0_0_10px_rgba(255,85,0,0.95)]"
              />
            )}
          </button>

          {/* 3. Play (Тоглох) — Center Tactile Esports CTA */}
          <button
            type="button"
            aria-current={activePage === 'play' ? 'page' : undefined}
            onClick={() => handleNav('play')}
            className={`relative z-10 min-h-[48px] mx-0.5 rounded-[21px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-display font-bold uppercase tracking-wider text-white cursor-pointer transition-transform duration-150 active:scale-95 ${
              activePage === 'play' ? 'tabbar-prominent-active' : 'tabbar-prominent'
            }`}
          >
            <Crosshair className="w-[19px] h-[19px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]" />
            <span className="truncate max-w-[64px] whitespace-nowrap leading-none">
              {playStatusLabel ?? t.navPlay}
            </span>
          </button>

          {/* 4. Profile (Профайл) */}
          <button
            type="button"
            aria-current={activePage === 'profile' ? 'page' : undefined}
            onClick={() => handleNav('profile')}
            className={`relative z-10 min-h-[44px] rounded-[21px] flex flex-col items-center justify-center gap-0.5 text-[10px] tracking-tight cursor-pointer transition-all duration-150 active:scale-95 ${
              activePage === 'profile'
                ? 'tabbar-active-slot text-white font-bold'
                : 'text-[#94a3b8] hover:text-[#e2e8f0] font-medium'
            }`}
          >
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className={`w-[20px] h-[20px] rounded-full object-cover transition-all ${
                  activePage === 'profile'
                    ? 'ring-2 ring-[#ff5500] scale-105'
                    : 'ring-1 ring-white/25 opacity-90'
                }`}
              />
            ) : (
              <User
                className={`w-[19px] h-[19px] transition-transform duration-150 ${
                  activePage === 'profile' ? 'text-[#ff6a1f] scale-105' : ''
                }`}
              />
            )}
            <span className="truncate max-w-[60px] whitespace-nowrap">{t.navProfile}</span>
            {activePage === 'profile' && (
              <span
                aria-hidden="true"
                className="w-4 h-[2.5px] rounded-full bg-[#ff5500] shadow-[0_0_10px_rgba(255,85,0,0.95)]"
              />
            )}
          </button>

          {/* 5. More (Бусад) */}
          <button
            type="button"
            aria-expanded={mobileDrawerOpen}
            onClick={() => setMobileDrawerOpen(true)}
            className={`relative z-10 min-h-[44px] rounded-[21px] flex flex-col items-center justify-center gap-0.5 text-[10px] tracking-tight cursor-pointer transition-all duration-150 active:scale-95 ${
              isMoreActive
                ? 'tabbar-active-slot text-white font-bold'
                : 'text-[#94a3b8] hover:text-[#e2e8f0] font-medium'
            }`}
          >
            <span className="relative flex items-center justify-center">
              <LayoutGrid
                className={`w-[19px] h-[19px] transition-transform duration-150 ${
                  isMoreActive ? 'text-[#ff6a1f] scale-105' : ''
                }`}
              />
              {totalAlerts > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ff5500] text-[9px] font-mono-tabular font-bold text-white flex items-center justify-center shadow-[0_0_8px_rgba(255,85,0,0.8)]">
                  {totalAlerts > 9 ? '9+' : totalAlerts}
                </span>
              )}
            </span>
            <span className="truncate max-w-[60px] whitespace-nowrap">
              {isMn ? 'Бусад' : 'More'}
            </span>
            {isMoreActive && (
              <span
                aria-hidden="true"
                className="w-4 h-[2.5px] rounded-full bg-[#ff5500] shadow-[0_0_10px_rgba(255,85,0,0.95)]"
              />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet Command Drawer ("Бусад") */}
      {mobileDrawerOpen && (
        <div
          onClick={() => setMobileDrawerOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sheet-enter w-full max-w-lg rounded-t-[28px] bg-[#101014] border-t border-x border-[#282832] shadow-[0_-20px_60px_rgba(0,0,0,0.85)] max-h-[86vh] flex flex-col overflow-hidden"
          >
            {/* Sheet Grab Handle & Header */}
            <div className="pt-2.5 pb-3 px-5 border-b border-[#202028] shrink-0">
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-white/15 mx-auto mb-3"
              />
              <div className="flex items-center justify-between gap-3">
                <BrandLogo />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 rounded-xl bg-[#18181f] hover:bg-[#22222b] border border-[#2a2a34] flex items-center justify-center text-[#94a3b8] hover:text-white cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Sheet Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Player Card */}
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => handleNav('profile')}
                  className="w-full p-3.5 rounded-2xl bg-[#16161c] hover:bg-[#1c1c24] border border-[#282832] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarDisplay
                      src={currentUser.avatarUrl}
                      alt={currentUser.username}
                      frameId={currentUser.equippedFrameId}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{currentUser.username}</span>
                        <RankBadge elo={currentUser.elo} size="sm" />
                      </div>
                      <div className="text-xs font-mono-tabular text-[#94a3b8] mt-0.5">
                        <span className="text-[#ff6a1f] font-semibold">
                          {currentUser.elo} ELO
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>Lv.{currentUser.level ?? 1}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#ffcc00]">
                          {(currentUser.coins ?? 0).toLocaleString()} FP
                        </span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#64748b] shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNav('login')}
                  className="w-full p-3.5 rounded-2xl bg-[#ff5500]/12 hover:bg-[#ff5500]/18 border border-[#ff5500]/40 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#ff5500] text-white flex items-center justify-center shrink-0">
                      <LogIn className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {isMn ? 'Google-ээр нэвтрэх' : 'Sign In with Google'}
                      </div>
                      <div className="text-xs text-[#cbd5e1] truncate">
                        {isMn
                          ? 'ELO чансаа, баг, тэмцээнд оролцох'
                          : 'Track ELO, join teams & tournaments'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#ff8a4c] shrink-0" />
                </button>
              )}

              {/* Featured ChatLock AI Shortcut */}
              <button
                type="button"
                onClick={() => handleNav('chatlock')}
                className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                  activePage === 'chatlock'
                    ? 'bg-[#ff5500]/16 border-[#ff5500]/65'
                    : 'bg-[#15151b] hover:bg-[#1b1b23] border-[#ff5500]/30 hover:border-[#ff5500]/60'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ChatLockAvatar size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-white truncate">
                      ChatLock AI
                    </div>
                    <div className="text-xs text-[#94a3b8]">
                      {isMn
                        ? 'Зураг, PDF & тактик AI чат'
                        : 'Tactical AI · Images, PDF & files'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#ff8a4c] shrink-0" />
              </button>

              {/* 2-Column Tactile Navigation Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {sheetDestinations.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  const badgeCount = item.badge ?? 0;
                  const isOddLast =
                    sheetDestinations.length % 2 === 1 && idx === sheetDestinations.length - 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`min-h-[58px] px-2.5 py-2.5 rounded-2xl border flex items-center gap-2 text-left cursor-pointer transition-colors active:scale-[0.98] ${
                        isOddLast ? 'col-span-2' : ''
                      } ${
                        isActive
                          ? 'bg-[#ff5500] border-[#ff6a1f] text-white'
                          : 'bg-[#15151b] hover:bg-[#1c1c24] border-[#24242d] text-[#f8fafc]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 relative ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[#1d1d26] text-[#ff6a1f]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {badgeCount > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ff5500] border border-[#101014] text-[9px] font-mono-tabular font-bold text-white flex items-center justify-center">
                            {badgeCount}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-bold leading-tight whitespace-nowrap">
                          {item.label}
                        </div>
                        <div
                          className={`text-[10.5px] leading-tight mt-0.5 ${
                            isActive ? 'text-white/85' : 'text-[#94a3b8]'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Utility Controls: Sound & Language */}
            <div className="px-5 py-3.5 border-t border-[#202028] bg-[#0c0c10] flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={toggleSound}
                className={`h-10 px-3.5 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  soundEnabled
                    ? 'bg-[#16161d] border-[#2c2c36] text-[#f8fafc]'
                    : 'bg-[#131318] border-[#22222a] text-[#64748b]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#ff5500]" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span>
                  {soundEnabled
                    ? isMn
                      ? 'Дуу асаалттай'
                      : 'Sound On'
                    : isMn
                    ? 'Дуу хаалттай'
                    : 'Muted'}
                </span>
              </button>

              <div className="inline-flex items-center gap-2">
                <Languages className="w-3.5 h-3.5 text-[#94a3b8]" />
                <div className="inline-flex rounded-xl bg-[#141419] border border-[#26262e] p-0.5">
                  <button
                    type="button"
                    onClick={() => setLanguage('mn')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                      language === 'mn' ? 'bg-[#ff5500] text-white' : 'text-[#94a3b8]'
                    }`}
                  >
                    MN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                      language === 'en' ? 'bg-[#ff5500] text-white' : 'text-[#94a3b8]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
