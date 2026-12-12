import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Coins,
  Crown,
  Eye,
  History,
  Search,
  Shield,
  ShoppingBag,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ASSETS } from '../data/gameAssets';
import { SUBSCRIPTION_PLANS } from '../data/esportsCatalog';
import { isPlayerVip, ShopItem, ShopItemCategory } from '../types/platform';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { EmptyState, ErrorBanner } from '../components/StateViews';

type ShopCategoryFilter = 'all' | ShopItemCategory;
type ShopSectionTab = 'armory' | 'premium' | 'history';

const ShopMediaFrame: React.FC<{
  src: string;
  alt: string;
  category: ShopItemCategory | 'hero';
  className?: string;
}> = ({ src, alt, category, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#1b1510] via-[#131316] to-[#09090b] text-[#a1a1aa] ${className}`}
      >
        {category === 'membership' || category === 'hero' ? (
          <Crown className="w-8 h-8 text-[#ffcc00]" />
        ) : category === 'booster' ? (
          <Zap className="w-8 h-8 text-[#ff5500]" />
        ) : (
          <Tag className="w-8 h-8 text-[#ff5500]" />
        )}
        <span className="text-xs font-semibold text-[#e2e8f0] px-4 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const ShopPage: React.FC = () => {
  const {
    language,
    currentUser,
    shopItems,
    shopOrders,
    subscriptions,
    buyShopItem,
    equipPlayerTitle,
    requestPremiumCheckout,
    cancelPremiumCheckout,
    setActivePage,
  } = usePlatform();

  const [sectionTab, setSectionTab] = useState<ShopSectionTab>('armory');
  const [categoryFilter, setCategoryFilter] = useState<ShopCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<ShopItem | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [shopSuccess, setShopSuccess] = useState<string | null>(null);
  const [customTitleInput, setCustomTitleInput] = useState(currentUser?.customTitle ?? '');
  const [savingTitle, setSavingTitle] = useState(false);
  const catalogRef = useRef<HTMLDivElement | null>(null);

  const isMn = language === 'mn';
  const vipActive = isPlayerVip(currentUser);
  const premiumActive = Boolean(
    currentUser &&
      ((typeof currentUser.premiumExpiresAt === 'number' && currentUser.premiumExpiresAt > Date.now()) ||
        currentUser.isPremium)
  );
  const pendingSub = useMemo(
    () =>
      currentUser
        ? subscriptions.find((s) => s.playerId === currentUser.id && s.status === 'pending_payment') ?? null
        : null,
    [subscriptions, currentUser]
  );
  const userCoins = currentUser?.coins ?? 0;
  const doubleEloLeft = currentUser?.doubleEloMatches ?? 0;
  const shieldLeft = currentUser?.eloShieldMatches ?? 0;
  const unlockedTitles = currentUser?.unlockedTitles ?? [];

  useEffect(() => {
    setCustomTitleInput(currentUser?.customTitle ?? '');
  }, [currentUser?.customTitle]);

  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shopItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameMn.toLowerCase().includes(q) ||
        item.descEn.toLowerCase().includes(q) ||
        item.descMn.toLowerCase().includes(q)
      );
    });
  }, [shopItems, categoryFilter, searchQuery]);

  const userOrders = useMemo(() => {
    if (!currentUser) return [];
    return shopOrders.filter((o) => o.playerId === currentUser.id);
  }, [shopOrders, currentUser]);

  const formatVipExpiry = (expiresAt: number | null | undefined): string => {
    if (!expiresAt || expiresAt <= Date.now()) {
      return isMn ? 'Идэвхгүй' : 'Inactive';
    }
    return new Date(expiresAt).toLocaleDateString(isMn ? 'mn-MN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getCategoryLabel = (cat: ShopItemCategory): string => {
    if (cat === 'membership') return isMn ? 'VIP Гишүүнчлэл' : 'VIP Membership';
    if (cat === 'booster') return isMn ? 'ELO Өсгөгч' : 'ELO Booster';
    return isMn ? 'Профайл Цол' : 'Operator Title';
  };

  const getBadgeLabel = (badge?: string): string | null => {
    if (!badge) return null;
    if (!isMn) {
      if (badge === 'POPULAR') return 'Popular';
      if (badge === 'BEST VALUE') return 'Best Value';
      if (badge === '2X ELO') return '2x ELO';
      return badge;
    }
    if (badge === 'POPULAR') return 'Эрэлттэй';
    if (badge === 'BEST VALUE') return 'Ашигтай багц';
    if (badge === '2X ELO') return '2x ELO';
    return badge;
  };

  const isTitleUnlocked = (item: ShopItem): boolean =>
    (item.id === 'tag_mvp' && unlockedTitles.includes('MVP')) ||
    (item.id === 'tag_clutch' && unlockedTitles.includes('CLUTCH KING'));

  const handleBuy = async (item: ShopItem) => {
    setShopError(null);
    setShopSuccess(null);
    if (!currentUser) {
      setSelectedItem(null);
      setActivePage('login');
      return;
    }
    setBuyingId(item.id);
    try {
      const res = await buyShopItem(item.id);
      if (!res.ok) {
        setShopError(res.error ?? (isMn ? 'Худалдан авалт амжилтгүй.' : 'Purchase failed.'));
      } else {
        const title = isMn ? item.nameMn : item.nameEn;
        setShopSuccess(
          isMn
            ? `${title} амжилттай идэвхжлээ (-${item.price.toLocaleString()} FP).`
            : `${title} activated (-${item.price.toLocaleString()} FP).`
        );
        setSelectedItem(null);
      }
    } finally {
      setBuyingId(null);
    }
  };

  const handleEquipTitle = async (title: string) => {
    setShopError(null);
    setShopSuccess(null);
    setSavingTitle(true);
    try {
      const res = await equipPlayerTitle(title);
      if (!res.ok) {
        setShopError(res.error ?? (isMn ? 'Цол зүүж чадсангүй.' : 'Could not update title.'));
      } else {
        setCustomTitleInput(title);
        setShopSuccess(
          title
            ? isMn
              ? `"${title}" цол профайл дээр идэвхжлээ.`
              : `Equipped "${title}" on your profile.`
            : isMn
            ? 'Профайл цолыг арилгалаа.'
            : 'Cleared equipped title.'
        );
      }
    } finally {
      setSavingTitle(false);
    }
  };

  const livePreviewTitle =
    customTitleInput.trim() || currentUser?.customTitle || (unlockedTitles[0] ?? 'MVP');

  return (
    <div className="space-y-7">
      {/* SECTION 1: Armory Campaign Hero + 4-Column Wallet Strip */}
      <section className="surface-panel overflow-hidden">
        <div className="top-accent-line h-[2px] w-full" aria-hidden="true" />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ff5500]">
                {isMn ? 'MONGOL FACEIT · ӨРСӨЛДӨӨНТ ДЭЛГҮҮР' : 'MONGOL FACEIT · COMPETITIVE ARMORY'}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight leading-[1.08] text-balance">
                {isMn
                  ? 'VIP Эрх, 2x ELO Өсгөгч & Профайл Цол'
                  : 'VIP Access, 2x ELO Boosters & Operator Titles'}
              </h1>
              <p className="text-sm text-[#a1a1aa] leading-relaxed max-w-lg">
                {isMn
                  ? 'Баталгаажсан тоглолт бүрээс Faceit Points (+100 хожил / +40 ялагдал, VIP үед 1.5x) цуглуулж VIP эрх, ELO өсгөгч болон тусгай цол нээгээрэй.'
                  : 'Earn Faceit Points from every verified match (+100 win / +40 loss, 1.5x with VIP) to unlock VIP access, ELO multipliers, and rank shields.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSectionTab('armory');
                  catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="cta-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isMn ? 'Бараа үзэх' : 'Browse Catalog'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSectionTab('premium');
                  catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#18181d] hover:bg-[#222228] border border-[#2a2a32] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Crown className="w-3.5 h-3.5 text-[#ffcc00]" />
                <span>{isMn ? 'Premium Гишүүнчлэл' : 'Premium Membership'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#94a3b8]" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[230px] sm:min-h-[280px] lg:min-h-full bg-[#09090b] border-t lg:border-t-0 lg:border-l border-[#242429] overflow-hidden">
            <ShopMediaFrame
              src={ASSETS.shopArmoryHero}
              alt={isMn ? 'Mongol Faceit Дэлгүүрийн цуглуулга' : 'Mongol Faceit Collector Armory Hardware'}
              category="hero"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09090b]/95 via-[#09090b]/25 to-transparent pointer-events-none" />
            <div className="absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#111114]/70 to-transparent pointer-events-none hidden lg:block" />
            <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-3 text-xs text-[#e2e8f0]">
              <span className="truncate">
                {isMn
                  ? 'Алтан VIP · 2x ELO Өсгөгч · Хамгаалагч Бамбай'
                  : 'Falcon VIP Pass · Twin ELO Boost · Aegis Shield'}
              </span>
              {currentUser && (
                <span className="font-mono-tabular font-bold text-[#ffcc00] whitespace-nowrap shrink-0">
                  {userCoins.toLocaleString()} FP
                </span>
              )}
            </div>
          </div>
        </div>

        {currentUser ? (
          <div className="border-t border-[#242429] bg-[#0d0d10] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#242429]">
            <div className="px-5 py-4">
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>{isMn ? 'Faceit Оноо' : 'Faceit Points'}</span>
                <Coins className="w-3.5 h-3.5 text-[#ffcc00]" />
              </div>
              <div className="font-display text-2xl font-bold font-mono-tabular text-[#ffcc00] mt-1">
                {userCoins.toLocaleString()} FP
              </div>
              <div className="text-xs text-[#94a3b8] mt-0.5">
                {vipActive
                  ? isMn
                    ? 'VIP 1.5x FP идэвхтэй'
                    : 'VIP 1.5x FP active'
                  : isMn
                  ? 'Баталгаажсан тоглолтоос цугларна'
                  : 'Earned per verified match'}
              </div>
            </div>

            <div className={`px-5 py-4 ${vipActive || premiumActive ? 'bg-[#ffcc00]/[0.03]' : ''}`}>
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>{isMn ? 'Гишүүнчлэл' : 'Membership'}</span>
                <Crown
                  className={`w-3.5 h-3.5 ${
                    vipActive || premiumActive ? 'text-[#ffcc00]' : 'text-[#64748b]'
                  }`}
                />
              </div>
              <div
                className={`font-display text-2xl font-bold mt-1 ${
                  premiumActive ? 'text-[#ff5500]' : vipActive ? 'text-[#ffcc00]' : 'text-[#e2e8f0]'
                }`}
              >
                {premiumActive ? 'Premium' : vipActive ? 'VIP' : isMn ? 'Энгийн' : 'Standard'}
              </div>
              <div className="text-xs font-mono-tabular text-[#94a3b8] mt-0.5">
                {premiumActive
                  ? `${isMn ? 'Дуусах:' : 'Until'} ${formatVipExpiry(currentUser.premiumExpiresAt)}`
                  : vipActive
                  ? `${isMn ? 'Дуусах:' : 'Until'} ${formatVipExpiry(currentUser.vipExpiresAt)}`
                  : isMn
                  ? '1.5x FP + Тусгай цол'
                  : '1.5x FP + Custom title'}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>{isMn ? '2x ELO Цэнэг' : '2x ELO Charges'}</span>
                <Zap className="w-3.5 h-3.5 text-[#ff5500]" />
              </div>
              <div className="font-display text-2xl font-bold font-mono-tabular text-[#ff5500] mt-1">
                {doubleEloLeft}
              </div>
              <div className="text-xs text-[#94a3b8] mt-0.5">
                {isMn ? 'Үлдсэн хожлын эрх' : 'Winning matches left'}
              </div>
            </div>

            <div className="px-5 py-4">
              <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                <span>{isMn ? 'ELO Хамгаалалт' : 'ELO Shield'}</span>
                <Shield className="w-3.5 h-3.5 text-[#60d480]" />
              </div>
              <div className="font-display text-2xl font-bold font-mono-tabular text-[#60d480] mt-1">
                {shieldLeft}
              </div>
              <div className="text-xs text-[#94a3b8] mt-0.5">
                {isMn ? 'Ялагдлын хасалтыг -50% бууруулна' : 'Halves ELO loss on defeat'}
              </div>
            </div>
          </div>
        ) : (
          <div className="border-t border-[#242429] bg-[#0d0d10] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs text-[#cbd5e1]">
              <ShoppingBag className="w-4 h-4 text-[#ff5500] shrink-0" />
              <span>
                <strong className="text-white">
                  {isMn ? 'Худалдан авалт хийхийн тулд нэвтэрнэ үү' : 'Sign in to purchase perks'}
                </strong>
                <span className="text-[#94a3b8] mx-2">·</span>
                <span className="text-[#94a3b8]">
                  {isMn
                    ? 'Шинэ бүртгэл бүр 200 FP урамшуулалтай эхэлнэ.'
                    : 'New accounts start with a 200 FP welcome balance.'}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('login')}
              className="cta-primary px-4 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              {isMn ? 'Нэвтрэх' : 'Sign In'}
            </button>
          </div>
        )}
      </section>

      {shopError && <ErrorBanner message={shopError} onDismiss={() => setShopError(null)} />}

      {shopSuccess && (
        <div className="px-4 py-3 rounded-xl bg-[#0f1f0f] border border-[#60d480]/35 text-xs text-[#60d480] flex items-center justify-between gap-3">
          <span>{shopSuccess}</span>
          <button
            type="button"
            onClick={() => setShopSuccess(null)}
            className="text-[#a3a3a3] hover:text-white cursor-pointer"
            aria-label={isMn ? 'Хаах' : 'Close'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION 2: Storefront Toolbar */}
      <div
        ref={catalogRef}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-[#242429]"
      >
        <div className="segmented-shell w-fit overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSectionTab('armory')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              sectionTab === 'armory'
                ? 'bg-[#ff5500] text-white shadow-sm'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{isMn ? 'FP Дэлгүүр' : 'FP Armory'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('premium')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              sectionTab === 'premium'
                ? 'bg-[#ff5500] text-white shadow-sm'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isMn ? 'Premium Эрх' : 'Premium Pass'}</span>
          </button>
          {currentUser && (
            <button
              type="button"
              onClick={() => setSectionTab('history')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                sectionTab === 'history'
                  ? 'bg-[#ff5500] text-white shadow-sm'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>
                {isMn ? 'Захиалга' : 'Orders'} ({userOrders.length})
              </span>
            </button>
          )}
        </div>

        {sectionTab === 'armory' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="segmented-shell overflow-x-auto">
              {[
                { id: 'all' as ShopCategoryFilter, label: isMn ? 'Бүгд' : 'All' },
                { id: 'membership' as ShopCategoryFilter, label: 'VIP' },
                { id: 'booster' as ShopCategoryFilter, label: isMn ? 'ELO Өсгөгч' : 'Boosters' },
                { id: 'cosmetic' as ShopCategoryFilter, label: isMn ? 'Профайл Цол' : 'Titles' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    categoryFilter === tab.id
                      ? 'bg-[#26262b] text-white shadow-sm'
                      : 'text-[#a1a1aa] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isMn ? 'Бараа хайх...' : 'Search perks...'}
                aria-label={isMn ? 'Бараа хайх' : 'Search perks'}
                className="input-arena w-full pl-8 pr-3 py-2 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* VIEW 1: FP ARMORY */}
      {sectionTab === 'armory' && (
        <div className="space-y-6">
          {/* Live Equipped Title Studio (when unlocked or VIP active) */}
          {currentUser && (unlockedTitles.length > 0 || vipActive) && (
            <section className="surface-panel p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                <div className="flex items-center gap-2.5 pr-4 sm:border-r border-[#242429] shrink-0">
                  <AvatarDisplay
                    src={currentUser.avatarUrl}
                    alt={currentUser.username}
                    size="xs"
                    frameId={currentUser.equippedFrameId}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#94a3b8]">
                      {isMn ? 'Чансааны харагдац' : 'Live Nameplate'}
                    </div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                      {livePreviewTitle && (
                        <span className="font-mono-tabular text-[#ffcc00]">[{livePreviewTitle}]</span>
                      )}
                      <span className="truncate">{currentUser.username}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {unlockedTitles.map((title) => {
                    const isSelected = currentUser.customTitle === title;
                    return (
                      <button
                        key={title}
                        type="button"
                        disabled={savingTitle}
                        onClick={() => void handleEquipTitle(isSelected ? '' : title)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#ff5500] border-[#ff5500] text-white'
                            : 'bg-[#0b0b0d] border-[#26262b] text-[#d4d4d8] hover:border-[#ff5500]'
                        }`}
                      >
                        {title}
                      </button>
                    );
                  })}
                  {currentUser.customTitle && (
                    <button
                      type="button"
                      disabled={savingTitle}
                      onClick={() => void handleEquipTitle('')}
                      className="px-3 py-1.5 rounded-lg bg-[#19191d] border border-[#2a2a30] text-xs text-[#a1a1aa] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isMn ? 'Цэвэрлэх' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>

              {vipActive && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleEquipTitle(customTitleInput.trim());
                  }}
                  className="flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    maxLength={24}
                    value={customTitleInput}
                    onChange={(e) => setCustomTitleInput(e.target.value)}
                    placeholder={isMn ? 'VIP тусгай цол...' : 'VIP custom title...'}
                    className="input-arena w-44 sm:w-52 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingTitle || !customTitleInput.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#ffcc00] hover:bg-[#ffd633] disabled:opacity-45 text-[#0e0e0e] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isMn ? 'Хадгалах' : 'Apply'}
                  </button>
                </form>
              )}
            </section>
          )}

          {/* Product Grid */}
          {filteredItems.length === 0 ? (
            <EmptyState
              title={isMn ? 'Бараа олдсонгүй' : 'No Shop Items Found'}
              description={
                isMn
                  ? 'Шүүлтүүр эсвэл хайлтын үгээ цэвэрлээд дахин шалгана уу.'
                  : 'Try clearing your category filter or search query.'
              }
              actionLabel={isMn ? 'Бүх барааг харах' : 'Reset Filters'}
              onAction={() => {
                setCategoryFilter('all');
                setSearchQuery('');
              }}
            />
          ) : (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.map((item) => {
                const title = isMn ? item.nameMn : item.nameEn;
                const desc = isMn ? item.descMn : item.descEn;
                const perk = isMn ? item.perkSummaryMn : item.perkSummaryEn;
                const owned = isTitleUnlocked(item);
                const canAfford = userCoins >= item.price;
                const fpMissing = Math.max(0, item.price - userCoins);
                const isVipCard = item.category === 'membership';
                const badgeText = getBadgeLabel(item.badge);

                return (
                  <article
                    key={item.id}
                    className={`surface-panel group overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 ${
                      isVipCard
                        ? 'border-[#ffcc00]/30 hover:border-[#ffcc00]/65 hover:shadow-[0_14px_34px_-12px_rgba(255,204,0,0.22)]'
                        : 'hover:border-[#ff5500]/55 hover:shadow-[0_14px_34px_-12px_rgba(255,85,0,0.2)]'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="block w-full aspect-[4/3] bg-[#0b0b0d] relative overflow-hidden border-b border-[#242429] text-left cursor-pointer"
                      >
                        <ShopMediaFrame
                          src={item.imageUrl}
                          alt={title}
                          category={item.category}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b]/90 via-transparent to-black/15 pointer-events-none" />
                        {badgeText && (
                          <span
                            className={`absolute top-3 left-3 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ${
                              isVipCard
                                ? 'bg-[#ffcc00] text-[#09090b]'
                                : 'bg-[#ff5500] text-white'
                            }`}
                          >
                            {badgeText}
                          </span>
                        )}
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#e2e8f0]/90 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isMn ? 'Харах' : 'Inspect'}</span>
                        </span>
                      </button>

                      <div className="p-5 space-y-2">
                        <div className="text-[11px] font-medium text-[#94a3b8] flex items-center gap-1.5 flex-wrap">
                          <span className={isVipCard ? 'text-[#ffcc00] font-semibold' : 'text-[#ff7b33] font-semibold'}>
                            {getCategoryLabel(item.category)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#cbd5e1]">{perk}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="block text-left cursor-pointer"
                        >
                          <h3 className="font-display text-lg font-bold text-white leading-snug group-hover:text-[#ff7b33] transition-colors">
                            {title}
                          </h3>
                        </button>

                        <p className="text-xs text-[#94a3b8] leading-relaxed line-clamp-2">{desc}</p>
                      </div>
                    </div>

                    <div className="px-5 py-4 bg-[#0d0d10] border-t border-[#242429] flex items-center justify-between gap-3">
                      <div>
                        <div className="font-display text-lg font-bold font-mono-tabular text-[#ffcc00] leading-none">
                          {item.price.toLocaleString()} FP
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#94a3b8] mt-1">
                          {owned
                            ? isMn
                              ? 'Эзэмшсэн'
                              : 'Owned'
                            : !currentUser
                            ? isMn
                              ? 'Шинэ хэрэглэгч +200 FP'
                              : '200 FP starter bonus'
                            : canAfford
                            ? isMn
                              ? 'Авахад бэлэн'
                              : 'Ready to unlock'
                            : isMn
                            ? `${fpMissing.toLocaleString()} FP дутуу`
                            : `Need ${fpMissing.toLocaleString()} FP`}
                        </div>
                      </div>

                      {owned ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f1f0f] border border-[#60d480]/35 text-[#60d480] text-xs font-bold whitespace-nowrap shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          <span>{isMn ? 'Нээгдсэн' : 'Unlocked'}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={buyingId === item.id || (Boolean(currentUser) && !canAfford)}
                          onClick={() => void handleBuy(item)}
                          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                            isVipCard
                              ? 'bg-[#ffcc00] hover:bg-[#ffd633] text-[#09090b]'
                              : 'cta-primary bg-[#ff5500] hover:bg-[#ff6a1f] text-white'
                          }`}
                        >
                          {buyingId === item.id
                            ? isMn
                              ? 'Шалгаж...'
                              : 'Processing...'
                            : !currentUser
                            ? isMn
                              ? 'Нэвтэрч авах'
                              : 'Sign In to Buy'
                            : !canAfford
                            ? isMn
                              ? 'FP дутуу'
                              : 'Insufficient FP'
                            : isMn
                            ? 'Худалдан авах'
                            : 'Purchase'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* VIEW 2: MONGOL FACEIT PREMIUM */}
      {sectionTab === 'premium' && (
        <section className="space-y-6">
          <div className="surface-panel p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ff5500]">
                  MONGOL FACEIT PREMIUM
                </div>
                <h2 className="font-display text-2xl font-bold text-white mt-1">
                  {isMn ? 'Энгийн vs Premium Гишүүнчлэл' : 'Free vs Premium Membership'}
                </h2>
                <p className="text-xs text-[#a1a1aa] mt-1">
                  {isMn
                    ? 'Төлбөрийн баталгаажуулалт эсвэл админы зөвшөөрлөөр Premium эрх албан ёсоор идэвхжинэ.'
                    : 'Premium activates only after verified payment confirmation or Admin authorization.'}
                </p>
              </div>
              <div className="text-xs font-mono-tabular px-3 py-1.5 rounded-lg bg-[#0b0b0d] border border-[#242429]">
                <span className="text-[#a1a1aa]">{isMn ? 'Одоогийн төлөв: ' : 'Status: '}</span>
                <span
                  className={
                    premiumActive
                      ? 'text-[#60d480] font-bold'
                      : pendingSub
                      ? 'text-[#ffcc00] font-bold'
                      : 'text-white font-bold'
                  }
                >
                  {premiumActive
                    ? isMn
                      ? `Premium Идэвхтэй (${formatVipExpiry(currentUser?.premiumExpiresAt)})`
                      : `Premium Active (${formatVipExpiry(currentUser?.premiumExpiresAt)})`
                    : pendingSub
                    ? isMn
                      ? `Хүлээгдэж буй (${pendingSub.paymentReference})`
                      : `Pending Payment (${pendingSub.paymentReference})`
                    : isMn
                    ? 'Энгийн (Free)'
                    : 'Free Account'}
                </span>
              </div>
            </div>

            {pendingSub && (
              <div className="surface-sunken p-4 border-[#ffcc00]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-1">
                  <div className="font-bold text-[#ffcc00]">
                    {isMn
                      ? `Төлбөрийн нэхэмжлэл үүссэн: ${pendingSub.paymentReference}`
                      : `Checkout Invoice Created: ${pendingSub.paymentReference}`}
                  </div>
                  <p className="text-[#a1a1aa]">
                    {isMn
                      ? `Дүн: ${pendingSub.amountMnt.toLocaleString()} MNT · Төлбөр шалгагдсаны дараа админ идэвхжүүлнэ.`
                      : `Amount: ${pendingSub.amountMnt.toLocaleString()} MNT · Account stays Free until payment is verified by an Admin.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await cancelPremiumCheckout();
                    if (!res.ok) setShopError(res.error ?? 'Failed.');
                    else setShopSuccess(isMn ? 'Хүсэлтийг цуцаллаа.' : 'Pending checkout cancelled.');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#19191d] hover:bg-[#242429] border border-[#2a2a30] text-xs font-semibold text-white shrink-0 cursor-pointer whitespace-nowrap"
                >
                  {isMn ? 'Хүсэлт цуцлах' : 'Cancel Request'}
                </button>
              </div>
            )}

            <div className="overflow-x-auto border-t border-b border-[#242429]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242429] bg-[#0e0e11] text-[#a1a1aa]">
                    <th className="py-3 px-4 font-semibold">{isMn ? 'Боломжууд' : 'Capability'}</th>
                    <th className="py-3 px-4 font-semibold">{isMn ? 'Free Бүртгэл' : 'Free Account'}</th>
                    <th className="py-3 px-4 font-semibold text-[#ff5500]">MONGOL FACEIT Premium</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f24]">
                  <tr>
                    <td className="py-3 px-4 text-white font-medium">
                      {isMn ? '2v2 & 5v5 Мачмейкинг, Чансаа' : '2v2 / 5v5 Matchmaking & Rankings'}
                    </td>
                    <td className="py-3 px-4 text-[#a1a1aa]">{isMn ? 'Хязгааргүй' : 'Full Access'}</td>
                    <td className="py-3 px-4 text-white font-semibold">
                      {isMn ? 'Хязгааргүй + Профайл онцлолт' : 'Full Access + Priority Profile'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-white font-medium">
                      {isMn ? 'Өдөр & 7 хоногийн Даалгавар' : 'Daily & Weekly Missions'}
                    </td>
                    <td className="py-3 px-4 text-[#a1a1aa]">{isMn ? 'Үндсэн даалгаврууд' : 'Standard Missions'}</td>
                    <td className="py-3 px-4 text-[#ff5500] font-semibold">
                      {isMn ? '+2x Premium Тусгай Даалгавар' : '+2 Exclusive Premium Missions'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-white font-medium">
                      {isMn ? 'Профайл Тэмдэг & Хүрээ' : 'Profile Badge & Avatar Frame'}
                    </td>
                    <td className="py-3 px-4 text-[#a1a1aa]">{isMn ? 'Энгийн тэмдэг' : 'Standard Badges'}</td>
                    <td className="py-3 px-4 text-[#ffcc00] font-semibold">
                      {isMn ? 'Premium Тэмдэг & Алтан Хаан Хүрээ' : 'Premium Crest & Golden Khan Frame'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-white font-medium">
                      {isMn ? 'Улирлын төгсгөлийн FP шагнал' : 'Season End FP Bonus'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-[#a1a1aa]">75–300 FP</td>
                    <td className="py-3 px-4 font-mono-tabular text-[#60d480] font-semibold">150–450 FP</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className="surface-sunken p-6 flex flex-col justify-between gap-5 hover:border-[#ff5500]/45 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#ff5500]">
                        {plan.badgeText}
                      </span>
                      <span className="font-display text-xl font-bold font-mono-tabular text-white">
                        {plan.priceMnt.toLocaleString()} MNT
                      </span>
                    </div>
                    <h4 className="font-display text-lg font-bold text-white">
                      {isMn ? plan.nameMn : plan.nameEn}
                    </h4>
                    <ul className="space-y-2 text-xs text-[#a1a1aa]">
                      {(isMn ? plan.perksMn : plan.perksEn).map((perk, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#ff5500] shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={checkoutBusyId === plan.id || Boolean(pendingSub)}
                    onClick={async () => {
                      if (!currentUser) {
                        setActivePage('login');
                        return;
                      }
                      setShopError(null);
                      setShopSuccess(null);
                      setCheckoutBusyId(plan.id);
                      const res = await requestPremiumCheckout(plan.id);
                      setCheckoutBusyId(null);
                      if (!res.ok) {
                        setShopError(res.error ?? 'Failed.');
                      } else {
                        setShopSuccess(
                          isMn
                            ? `Захиалга үүслээ (${res.subscription?.paymentReference}). Админ баталгаажуулалтын дараа Premium идэвхжинэ.`
                            : `Checkout reference created (${res.subscription?.paymentReference}). Awaiting payment verification or Admin authorization.`
                        );
                      }
                    }}
                    className="cta-primary w-full py-2.5 px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:bg-[#1e1e24] disabled:text-[#71717a] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {!currentUser
                      ? isMn
                        ? 'Нэвтэрч захиалах'
                        : 'Sign In to Request'
                      : pendingSub
                      ? isMn
                        ? 'Баталгаажуулалт хүлээгдэж буй'
                        : 'Pending Authorization'
                      : checkoutBusyId === plan.id
                      ? isMn
                        ? 'Үүсгэж байна...'
                        : 'Creating Request...'
                      : isMn
                      ? 'Төлбөрийн хүсэлт үүсгэх'
                      : 'Request Premium Checkout'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* VIEW 3: ORDER HISTORY */}
      {sectionTab === 'history' && currentUser && (
        <section className="surface-panel overflow-hidden">
          <div className="px-6 py-4 border-b border-[#242429] flex items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-white">
              {isMn ? 'Худалдан авалтын түүх' : 'Purchase History'}
            </h3>
            <span className="text-xs font-mono-tabular text-[#a1a1aa]">
              {userOrders.length} {isMn ? 'захиалга' : 'orders'}
            </span>
          </div>

          {userOrders.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title={isMn ? 'Захиалгын түүх хоосон байна' : 'No Orders Yet'}
                description={
                  isMn
                    ? 'FP Дэлгүүрээс VIP, 2x ELO эсвэл тусгай цол авмагц энд бүртгэгдэнэ.'
                    : 'Your VIP, 2x ELO, and profile title purchases will appear here.'
                }
                actionLabel={isMn ? 'Дэлгүүр рүү буцах' : 'Browse Armory'}
                onAction={() => setSectionTab('armory')}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242429] bg-[#0e0e11] text-[#a1a1aa]">
                    <th className="py-3 px-6 font-semibold">{isMn ? 'Бүтээгдэхүүн' : 'Item'}</th>
                    <th className="py-3 px-4 text-right font-semibold">{isMn ? 'Төлсөн' : 'Cost'}</th>
                    <th className="py-3 px-6 text-right font-semibold">{isMn ? 'Огноо' : 'Date'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202025]">
                  {userOrders.slice(0, 25).map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#19191d] transition-colors">
                      <td className="py-3.5 px-6 font-semibold text-white">{ord.itemTitle}</td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-[#ffcc00]">
                        -{ord.price.toLocaleString()} FP
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono-tabular text-[#a1a1aa]">
                        {new Date(ord.createdAt).toLocaleString(isMn ? 'mn-MN' : 'en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Product Quick-View Inspection Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label={isMn ? selectedItem.nameMn : selectedItem.nameEn}
        >
          <div
            className="surface-panel w-full max-w-2xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#09090b] border-b md:border-b-0 md:border-r border-[#242429]">
              <ShopMediaFrame
                src={selectedItem.imageUrl}
                alt={isMn ? selectedItem.nameMn : selectedItem.nameEn}
                category={selectedItem.category}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#ff5500]">
                    {getCategoryLabel(selectedItem.category)}
                    {getBadgeLabel(selectedItem.badge) ? ` · ${getBadgeLabel(selectedItem.badge)}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    aria-label={isMn ? 'Хаах' : 'Close'}
                    className="p-1.5 rounded-lg bg-[#19191d] hover:bg-[#232329] border border-[#2a2a30] text-[#a1a1aa] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h3 className="font-display text-2xl font-bold text-white leading-snug">
                  {isMn ? selectedItem.nameMn : selectedItem.nameEn}
                </h3>

                <p className="text-xs text-[#94a3b8] leading-relaxed">
                  {isMn ? selectedItem.descMn : selectedItem.descEn}
                </p>

                <div className="pt-3 border-t border-[#26262b] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#94a3b8]">{isMn ? 'Үйлчилгээ' : 'Benefit'}</span>
                    <span className="text-[#60d480] font-semibold">
                      {isMn ? selectedItem.perkSummaryMn : selectedItem.perkSummaryEn}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#94a3b8]">{isMn ? 'Үнэ' : 'Price'}</span>
                    <span className="font-mono-tabular font-bold text-[#ffcc00]">
                      {selectedItem.price.toLocaleString()} FP
                    </span>
                  </div>
                  {currentUser && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#94a3b8]">
                        {isMn ? 'Авсны дараах үлдэгдэл' : 'Balance After'}
                      </span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          userCoins >= selectedItem.price ? 'text-[#f8fafc]' : 'text-[#ff5555]'
                        }`}
                      >
                        {(userCoins - selectedItem.price).toLocaleString()} FP
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {isTitleUnlocked(selectedItem) ? (
                <div className="w-full py-2.5 px-4 rounded-lg bg-[#0f1f0f] border border-[#60d480]/35 text-[#60d480] text-xs font-bold text-center">
                  {isMn ? 'Таны бүртгэлд нээгдсэн' : 'Already Unlocked on Account'}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    buyingId === selectedItem.id ||
                    (Boolean(currentUser) && userCoins < selectedItem.price)
                  }
                  onClick={() => void handleBuy(selectedItem)}
                  className="cta-primary w-full py-2.5 px-4 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {buyingId === selectedItem.id
                    ? isMn
                      ? 'Шалгаж байна...'
                      : 'Processing...'
                    : !currentUser
                    ? isMn
                      ? 'Нэвтэрч худалдан авах'
                      : 'Sign In to Purchase'
                    : userCoins < selectedItem.price
                    ? isMn
                      ? 'FP үлдэгдэл хүрэлцэхгүй байна'
                      : 'Insufficient Faceit Points'
                    : isMn
                    ? `${selectedItem.price.toLocaleString()} FP-ээр авах`
                    : `Purchase for ${selectedItem.price.toLocaleString()} FP`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
